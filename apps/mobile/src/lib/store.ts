import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  addDays,
  dayKey,
  EMERGENCY_MINUTES,
  entryPhotos,
  MAX_PHOTOS,
  ritualDay,
  type DayKey,
  type Entry,
  type EntryTag,
  type Goal,
  type GoalHorizon,
  type GoalIcon,
  type Mood,
  type Pair,
  type Task,
} from '@diya/core';

import { api } from './api';

/**
 * Local-first app state. Diary text and plans live only on this device.
 * (Before store release: move entries/tasks into encrypted SQLite, see docs/ARCHITECTURE.md.)
 */

export interface Reminder {
  hour: number;
  minute: number;
}

export interface LockedApp {
  package: string;
  label: string;
  icon?: string;
}

export interface LockSettings {
  enabled: boolean;
  apps: LockedApp[];
  nightMinute: number;
  dayStartMinute: number;
  morningGate: boolean;
}

export interface PlanInput {
  /** set when editing an existing task, so its done-state survives edits */
  id?: string;
  title: string;
  startMinute: number;
  durationMin: number;
  carriedFrom?: DayKey;
  goalId?: string;
}

interface State {
  name: string;
  onboarded: boolean;
  appLock: boolean; // biometric lock of Diya itself
  reminder: Reminder | null;
  taskAlerts: boolean;
  /** user agreed to AI assist (text is sent for processing, never stored) */
  aiEnabled: boolean;
  /** Lau's replies, by ritual day */
  replies: Record<DayKey, { reply: string; question: string }>;
  entries: Entry[];
  tasks: Task[];
  ritualDays: DayKey[];
  morningAck: DayKey | null;
  lock: LockSettings;
  emergencyUses: number[]; // timestamps
  bypassUntil: number;
  /** "Test the lock" (not persisted) */
  lockTestUntil: number;
  startLockTest: (minutes?: number) => void;
  endLockTest: () => void;
  // optional accountability buddy (off the main path)
  pair: Pair | null;
  inviteCode: string | null;
  demo: boolean;
  goals: Goal[];
  /** speech recognition language (BCP-47); null = follow the phone's language */
  voiceLang: string | null;
  /** when the "finish Diya Lock" sheet was last dismissed */
  lockNudgeAt: number;
  /** ok'd sending voice recordings to the Diya server on phones without a speech service */
  voiceCloudOk: boolean;
  /** confirmed the phone maker's battery page (Xiaomi/Oppo/Vivo…: can't be read back) */
  makerBatteryOk: boolean;
  /** "Later" on the update popup: hidden for this build until `until` */
  updateSnooze: { build: number; until: number } | null;
  setUpdateSnooze: (v: { build: number; until: number } | null) => void;
  setMakerBatteryOk: (v: boolean) => void;
  setVoiceCloudOk: (v: boolean) => void;
  snoozeLockNudge: () => void;

  addGoal: (g: { title: string; horizon: GoalHorizon; icon: GoalIcon; targetDay: DayKey | null; why?: string }) => Goal;
  updateGoal: (id: string, patch: Partial<Omit<Goal, 'id' | 'createdAt'>>) => void;
  deleteGoal: (id: string) => void;
  /** add tasks to an existing day plan (e.g. AI next steps → tomorrow) */
  addTasks: (day: DayKey, items: PlanInput[]) => void;
  /** add photos to a day (capped at MAX_PHOTOS) */
  addEntryPhotos: (id: string, uris: string[]) => void;
  removeEntryPhoto: (id: string, uri: string) => void;
  setVoiceLang: (lang: string | null) => void;
  finishOnboarding: (name: string) => void;
  setName: (name: string) => void;
  setAppLock: (on: boolean) => void;
  setReminder: (r: Reminder | null) => void;
  setTaskAlerts: (on: boolean) => void;
  setAiEnabled: (on: boolean) => void;
  setReply: (day: DayKey, r: { reply: string; question: string }) => void;
  addEntry: (input: { text: string; mood: Mood; tags: EntryTag[]; day?: DayKey }) => Entry;
  deleteEntry: (id: string) => void;
  toggleTask: (id: string) => void;
  /** Finish tonight's ritual: reflection + today's review + tomorrow's plan. */
  completeRitual: (p: { text: string; mood: Mood; tags: EntryTag[]; plan: PlanInput[]; photos?: string[] }) => void;
  ackMorning: () => void;
  savePlan: (day: DayKey, plan: PlanInput[]) => void;
  setLock: (patch: Partial<LockSettings>) => void;
  useEmergency: (minutes?: number) => void;
  // buddy
  setPair: (p: Pair | null) => void;
  setInviteCode: (c: string | null) => void;
  friendLitToday: () => void;
  useRefill: (day: DayKey) => void;
  startDemo: () => void;
  loadSample: () => void;
  reset: () => void;
}

export const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

const initial = {
  name: '',
  onboarded: false,
  appLock: false,
  reminder: { hour: 21, minute: 45 } as Reminder | null,
  taskAlerts: true,
  aiEnabled: false,
  replies: {} as Record<DayKey, { reply: string; question: string }>,
  entries: [] as Entry[],
  tasks: [] as Task[],
  ritualDays: [] as DayKey[],
  morningAck: null as DayKey | null,
  lock: { enabled: false, apps: [], nightMinute: 22 * 60, dayStartMinute: 4 * 60, morningGate: true } as LockSettings,
  emergencyUses: [] as number[],
  bypassUntil: 0,
  lockTestUntil: 0,
  pair: null as Pair | null,
  inviteCode: null as string | null,
  demo: false,
  goals: [] as Goal[],
  voiceLang: null as string | null,
  lockNudgeAt: 0,
  voiceCloudOk: false,
  makerBatteryOk: false,
  updateSnooze: null as { build: number; until: number } | null,
};

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ...initial,
      finishOnboarding: (name) => set({ name: name.trim() || 'Friend', onboarded: true }),
      setName: (name) => set({ name }),
      setAppLock: (appLock) => set({ appLock }),
      setReminder: (reminder) => set({ reminder }),
      setTaskAlerts: (taskAlerts) => set({ taskAlerts }),
      setAiEnabled: (aiEnabled) => set({ aiEnabled }),
      setReply: (day, reply) => set({ replies: { ...get().replies, [day]: reply } }),

      addEntry: ({ text, mood, tags, day }) => {
        const now = Date.now();
        const e: Entry = { id: uid(), day: day ?? dayKey(), text: text.trim(), mood, tags, createdAt: now, updatedAt: now };
        set({ entries: [e, ...get().entries] });
        api.markLit(e.day, mood).catch(() => {});
        return e;
      },
      deleteEntry: (id) => set({ entries: get().entries.filter((e) => e.id !== id) }),

      toggleTask: (id) =>
        set({
          tasks: get().tasks.map((t) => (t.id === id ? { ...t, done: !t.done, doneAt: !t.done ? Date.now() : undefined } : t)),
        }),

      completeRitual: ({ text, mood, tags, plan, photos }) => {
        const s = get();
        const rd = ritualDay(new Date(), s.lock.dayStartMinute);
        const tomorrow = addDays(rd, 1);
        const now = Date.now();
        const entry: Entry = { id: uid(), day: rd, text: text.trim(), mood, tags, ...(photos?.length ? { photos: photos.slice(0, MAX_PHOTOS) } : {}), createdAt: now, updatedAt: now };
        const newTasks: Task[] = plan
          .filter((p) => p.title.trim())
          .map((p) => ({
            id: uid(),
            day: tomorrow,
            title: p.title.trim(),
            startMinute: p.startMinute,
            durationMin: p.durationMin,
            done: false,
            carriedFrom: p.carriedFrom,
            ...(p.goalId ? { goalId: p.goalId } : {}),
            createdAt: now,
          }));
        set({
          entries: [entry, ...s.entries],
          tasks: [...s.tasks.filter((t) => t.day !== tomorrow), ...newTasks],
          ritualDays: s.ritualDays.includes(rd) ? s.ritualDays : [...s.ritualDays, rd],
        });
        api.markLit(rd, mood).catch(() => {});
      },

      savePlan: (day, plan) => {
        const now = Date.now();
        const old = get().tasks.filter((t) => t.day === day);
        const next: Task[] = plan
          .filter((p) => p.title.trim())
          .map((p) => {
            const prev = old.find((o) => (p.id ? o.id === p.id : o.title === p.title.trim()));
            return {
              id: prev?.id ?? uid(),
              day,
              title: p.title.trim(),
              startMinute: p.startMinute,
              durationMin: p.durationMin,
              done: prev?.done ?? false,
              doneAt: prev?.doneAt,
              carriedFrom: p.carriedFrom ?? prev?.carriedFrom,
              ...(p.goalId ? { goalId: p.goalId } : {}),
              createdAt: prev?.createdAt ?? now,
            };
          });
        set({ tasks: [...get().tasks.filter((t) => t.day !== day), ...next] });
      },

      addGoal: ({ title, horizon, icon, targetDay, why }) => {
        const g: Goal = {
          id: uid(),
          title: title.trim().slice(0, 60),
          horizon,
          icon,
          targetDay,
          ...(why?.trim() ? { why: why.trim().slice(0, 140) } : {}),
          createdAt: Date.now(),
          doneAt: null,
        };
        set({ goals: [...get().goals, g] });
        return g;
      },
      updateGoal: (id, patch) => set({ goals: get().goals.map((g) => (g.id === id ? { ...g, ...patch } : g)) }),
      deleteGoal: (id) =>
        set({
          goals: get().goals.filter((g) => g.id !== id),
          tasks: get().tasks.map((t) => (t.goalId === id ? { ...t, goalId: undefined } : t)),
        }),
      addTasks: (day, items) => {
        const now = Date.now();
        const existing = get().tasks.filter((t) => t.day === day);
        const fresh: Task[] = items
          .filter((p) => p.title.trim() && !existing.some((e) => e.title.toLowerCase() === p.title.trim().toLowerCase()))
          .map((p) => ({
            id: uid(),
            day,
            title: p.title.trim().slice(0, 60),
            startMinute: p.startMinute,
            durationMin: p.durationMin,
            done: false,
            ...(p.goalId ? { goalId: p.goalId } : {}),
            createdAt: now,
          }));
        set({ tasks: [...get().tasks, ...fresh] });
      },
      addEntryPhotos: (id, uris) =>
        set({
          entries: get().entries.map((e) =>
            e.id === id ? { ...e, photo: undefined, photos: [...entryPhotos(e), ...uris].slice(0, MAX_PHOTOS), updatedAt: Date.now() } : e,
          ),
        }),
      removeEntryPhoto: (id, uri) =>
        set({
          entries: get().entries.map((e) => (e.id === id ? { ...e, photo: undefined, photos: entryPhotos(e).filter((u) => u !== uri), updatedAt: Date.now() } : e)),
        }),
      setVoiceLang: (voiceLang) => set({ voiceLang }),

      startLockTest: (minutes = 2) => set({ lockTestUntil: Date.now() + minutes * 60000 }),
      endLockTest: () => set({ lockTestUntil: 0 }),
      ackMorning: () => set({ morningAck: ritualDay(new Date(), get().lock.dayStartMinute) }),

      setLock: (patch) => set({ lock: { ...get().lock, ...patch } }),
      snoozeLockNudge: () => set({ lockNudgeAt: Date.now() }),
      setVoiceCloudOk: (v) => set({ voiceCloudOk: v }),
      setMakerBatteryOk: (v) => set({ makerBatteryOk: v }),
      setUpdateSnooze: (v) => set({ updateSnooze: v }),

      useEmergency: (minutes = EMERGENCY_MINUTES) => {
        const now = Date.now();
        set({ emergencyUses: [...get().emergencyUses.filter((t) => now - t < 7 * 86400000), now], bypassUntil: now + minutes * 60000 });
      },

      setPair: (pair) => set({ pair }),
      setInviteCode: (inviteCode) => set({ inviteCode }),
      friendLitToday: () => {
        const p = get().pair;
        if (!p) return;
        const t = dayKey();
        if (p.friend.litDays.includes(t)) return;
        set({ pair: { ...p, friend: { ...p.friend, litDays: [...p.friend.litDays, t] } } });
      },
      useRefill: (day) => {
        const p = get().pair;
        if (p) set({ pair: { ...p, refills: [...p.refills, day] } });
      },
      startDemo: () => {
        const t = dayKey();
        const friendDays = Array.from({ length: 12 }, (_, i) => addDays(t, -(i + 1)));
        set({ demo: true, pair: { id: 'demo', friend: { id: 'neha', name: 'Neha', litDays: friendDays }, refills: [], createdAt: Date.now() } });
      },

      /** Sample week so every screen can be explored on day one. */
      loadSample: () => {
        const t = ritualDay(new Date(), get().lock.dayStartMinute);
        const lines = [
          'Client call went better than I feared. Stayed calm.',
          'Skipped the walk again. Tomorrow, first thing.',
          'Finished the proposal draft. Proud of this one.',
          'Chai with Mom on the terrace. Simple and perfect.',
          'Too much scrolling tonight. Locked in for tomorrow.',
          'Gym + deep work. Best day this week.',
        ];
        const moods: Mood[] = [4, 2, 5, 4, 3, 5];
        const plans = [
          ['Morning walk', 420, 30],
          ['Proposal: final review', 600, 90],
          ['Call Mom', 1200, 30],
        ] as const;
        const entries: Entry[] = [];
        const tasks: Task[] = [];
        const ritualDays: DayKey[] = [];
        const s0 = get();
        const sampleGoals: Goal[] = s0.goals.length
          ? s0.goals
          : [
              { id: uid(), title: 'Get fit: walk every morning', horizon: 'long', icon: 'run', targetDay: addDays(t, 90), createdAt: Date.now() - 10 * 86400000, doneAt: null },
              { id: uid(), title: 'Win the new client', horizon: 'short', icon: 'work', targetDay: addDays(t, 14), createdAt: Date.now() - 8 * 86400000, doneAt: null },
            ];
        const goalFor = (title: string) => (s0.goals.length ? undefined : title.startsWith('Morning walk') ? sampleGoals[0].id : title.startsWith('Proposal') || title.startsWith('Send the proposal') ? sampleGoals[1].id : undefined);
        for (let i = 1; i <= 6; i++) {
          const day = addDays(t, -i);
          const ts = Date.now() - i * 86400000;
          entries.push({ id: uid(), day, text: lines[i - 1], mood: moods[i - 1], tags: [], createdAt: ts, updatedAt: ts });
          ritualDays.push(day);
          plans.forEach(([title, start, dur], k) => {
            const done = (i + k) % 3 !== 0;
            const d = new Date(ts);
            d.setHours(Math.floor(start / 60), (start % 60) + dur - (k === 1 && i % 2 ? -40 : 10), 0, 0);
            tasks.push({ id: uid(), day, title, startMinute: start, durationMin: dur, done, doneAt: done ? d.getTime() : undefined, goalId: goalFor(title), createdAt: ts });
          });
        }
        // today's plan (made "last night")
        ritualDays.push(addDays(t, -1));
        tasks.push(
          { id: uid(), day: t, title: 'Morning walk', startMinute: 420, durationMin: 30, done: true, doneAt: Date.now(), goalId: goalFor('Morning walk'), createdAt: Date.now() },
          { id: uid(), day: t, title: 'Send the proposal to client', startMinute: 600, durationMin: 90, done: false, goalId: goalFor('Send the proposal'), createdAt: Date.now() },
          { id: uid(), day: t, title: 'Call Mom', startMinute: 1200, durationMin: 30, done: false, createdAt: Date.now() },
        );
        const s = get();
        set({
          entries: [...s.entries, ...entries],
          tasks: [...s.tasks.filter((x) => x.day !== t), ...tasks],
          ritualDays: [...new Set([...s.ritualDays, ...ritualDays])],
          goals: sampleGoals,
          demo: true,
        });
      },
      reset: () => set({ ...initial }),
    }),
    {
      name: 'diya-store-v2',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ name, onboarded, appLock, reminder, taskAlerts, aiEnabled, replies, entries, tasks, ritualDays, morningAck, lock, emergencyUses, bypassUntil, pair, inviteCode, demo, goals, voiceLang, lockNudgeAt, voiceCloudOk, makerBatteryOk, updateSnooze }) => ({
        name,
        onboarded,
        appLock,
        reminder,
        taskAlerts,
        aiEnabled,
        replies,
        entries,
        tasks,
        ritualDays,
        morningAck,
        lock,
        emergencyUses,
        bypassUntil,
        pair,
        inviteCode,
        demo,
        goals,
        voiceLang,
        lockNudgeAt,
        voiceCloudOk,
        makerBatteryOk,
        updateSnooze,
      }),
    },
  ),
);

export function useHydrated() {
  const [h, setH] = useState(useStore.persist.hasHydrated());
  useEffect(() => {
    const un = useStore.persist.onFinishHydration(() => setH(true));
    setH(useStore.persist.hasHydrated());
    return un;
  }, []);
  return h;
}
