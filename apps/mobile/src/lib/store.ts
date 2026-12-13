import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  addDays,
  dayKey,
  DEFAULT_WATER,
  EMERGENCY_MINUTES,
  entryPhotos,
  MAX_PHOTOS,
  ritualDay,
  type DayKey,
  type Entry,
  type Expense,
  type ExpenseCategory,
  type Note,
  type EntryTag,
  type Goal,
  type GoalHorizon,
  type GoalIcon,
  type Mood,
  type Pair,
  type Task,
  type WaterLog,
  type WaterSettings,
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
  /** thoughts & reminders jotted during the day */
  notes: Note[];
  expenses: Expense[];
  /** ISO currency code; null = from the phone's region */
  currency: string | null;
  /** monthly spending budget (0 = none) */
  budget: number;
  water: WaterSettings;
  /** day → times each glass was logged */
  waterLog: WaterLog;
  /** "Not now" on the turn-on-notifications card */
  notifySnooze: { until: number; count: number };
  drinkWater: (day: DayKey) => void;
  undoWater: (day: DayKey) => void;
  setWater: (patch: Partial<WaterSettings>) => void;
  snoozeNotifyCard: () => void;
  /** when the user tapped "Agree" on the Accessibility disclosure (0 = never) */
  a11yConsentAt: number;
  setA11yConsent: (at: number) => void;
  addNote: (n: { text: string; day: DayKey; kind?: Note['kind']; remindMinute?: number }) => Note;
  updateNote: (id: string, patch: Partial<Omit<Note, 'id' | 'createdAt'>>) => void;
  deleteNote: (id: string) => void;
  addExpense: (x: { amount: number; category: ExpenseCategory; note: string; day: DayKey }) => Expense;
  updateExpense: (id: string, patch: Partial<Omit<Expense, 'id' | 'createdAt'>>) => void;
  deleteExpense: (id: string) => void;
  setCurrency: (c: string | null) => void;
  setBudget: (n: number) => void;
  /** write or change the diary page of any day (past days too) */
  saveEntry: (day: DayKey, patch: { text?: string; mood?: Mood }) => void;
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

/** A believable week of spending for the sample diary. */
function sampleExpenses(t: DayKey): Expense[] {
  const rows: [number, number, ExpenseCategory, string][] = [
    [0, 40, 'food', 'Chai'],
    [0, 180, 'transport', 'Auto to office'],
    [0, 320, 'food', 'Lunch with Riya'],
    [-1, 1240, 'bills', 'Electricity bill'],
    [-1, 60, 'food', 'Coffee'],
    [-2, 899, 'shopping', 'Running shoes sale'],
    [-2, 150, 'transport', 'Metro card top-up'],
    [-3, 450, 'fun', 'Movie'],
    [-4, 230, 'food', 'Groceries'],
    [-5, 299, 'learning', 'Book'],
    [-6, 120, 'health', 'Medicines'],
  ];
  return rows.map(([d, amount, category, note], i) => {
    const ts = Date.now() + d * 86400000 - i * 60000;
    return { id: Math.random().toString(36).slice(2) + i, day: addDays(t, d), amount, category, note, createdAt: ts, updatedAt: ts };
  });
}

export const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

const initial = {
  name: '',
  onboarded: false,
  appLock: false,
  reminder: { hour: 21, minute: 45 } as Reminder | null,
  taskAlerts: true,
  // AI assist is on by default (can be switched off in Me)
  aiEnabled: true,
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
  notes: [] as Note[],
  expenses: [] as Expense[],
  currency: null as string | null,
  budget: 0,
  water: DEFAULT_WATER,
  waterLog: {} as WaterLog,
  notifySnooze: { until: 0, count: 0 },
  a11yConsentAt: 0,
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
      saveEntry: (day, patch) => {
        const now = Date.now();
        const ex = get().entries.find((e) => e.day === day);
        if (ex) {
          set({ entries: get().entries.map((e) => (e.id === ex.id ? { ...e, ...(patch.text !== undefined ? { text: patch.text.trim() } : {}), ...(patch.mood ? { mood: patch.mood } : {}), updatedAt: now } : e)) });
        } else {
          const e: Entry = { id: uid(), day, text: (patch.text ?? '').trim(), mood: patch.mood ?? 3, tags: [], createdAt: now, updatedAt: now };
          set({ entries: [e, ...get().entries] });
        }
      },
      addNote: ({ text, day, kind = 'note', remindMinute }) => {
        const now = Date.now();
        const n: Note = { id: uid(), day, text: text.trim().slice(0, 500), kind, ...(remindMinute !== undefined ? { remindMinute } : {}), createdAt: now, updatedAt: now };
        set({ notes: [...get().notes, n] });
        return n;
      },
      updateNote: (id, patch) => set({ notes: get().notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n)) }),
      deleteNote: (id) => set({ notes: get().notes.filter((n) => n.id !== id) }),
      addExpense: ({ amount, category, note, day }) => {
        const now = Date.now();
        const x: Expense = { id: uid(), day, amount: Math.round(amount * 100) / 100, category, note: note.trim().slice(0, 60), createdAt: now, updatedAt: now };
        set({ expenses: [...get().expenses, x] });
        return x;
      },
      updateExpense: (id, patch) => set({ expenses: get().expenses.map((x) => (x.id === id ? { ...x, ...patch, updatedAt: Date.now() } : x)) }),
      deleteExpense: (id) => set({ expenses: get().expenses.filter((x) => x.id !== id) }),
      setCurrency: (currency) => set({ currency }),
      setBudget: (budget) => set({ budget: Math.max(0, Math.round(budget)) }),
      drinkWater: (day) => {
        const log = get().waterLog;
        // keep ~2 months
        const keep = Object.keys(log).sort().slice(-60);
        const next: WaterLog = {};
        keep.forEach((k) => (next[k] = log[k]));
        next[day] = [...(log[day] ?? []), Date.now()].slice(-40);
        set({ waterLog: next });
      },
      undoWater: (day) => {
        const log = get().waterLog;
        if (!log[day]?.length) return;
        set({ waterLog: { ...log, [day]: log[day].slice(0, -1) } });
      },
      setWater: (patch) => {
        const w = { ...get().water, ...patch };
        w.goal = Math.min(20, Math.max(1, Math.round(w.goal)));
        if (w.to < w.from) w.to = w.from;
        set({ water: w });
      },
      setA11yConsent: (a11yConsentAt) => set({ a11yConsentAt }),
      snoozeNotifyCard: () => {
        const n = get().notifySnooze.count + 1;
        // 3 days, then 3 days, then 10 days from the third "Not now"
        set({ notifySnooze: { count: n, until: Date.now() + (n >= 3 ? 10 : 3) * 86400000 } });
      },

      toggleTask: (id) =>
        set({
          tasks: get().tasks.map((t) => (t.id === id ? { ...t, done: !t.done, doneAt: !t.done ? Date.now() : undefined } : t)),
        }),

      completeRitual: ({ text, mood, tags, plan, photos }) => {
        const s = get();
        const rd = ritualDay(new Date(), s.lock.dayStartMinute);
        const tomorrow = addDays(rd, 1);
        const now = Date.now();
        // a page already written earlier today (or on a re-light) is updated, not duplicated
        const prev = s.entries.find((e) => e.day === rd);
        const allPhotos = [...(prev ? entryPhotos(prev) : []), ...(photos ?? [])].filter((u, i, a) => a.indexOf(u) === i).slice(0, MAX_PHOTOS);
        const entry: Entry = {
          id: prev?.id ?? uid(),
          day: rd,
          text: text.trim(),
          mood,
          tags,
          ...(allPhotos.length ? { photos: allPhotos } : {}),
          createdAt: prev?.createdAt ?? now,
          updatedAt: now,
        };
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
          entries: [entry, ...s.entries.filter((e) => e.id !== entry.id)],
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
          expenses: s.expenses.length ? s.expenses : sampleExpenses(t),
          notes: s.notes.length
            ? s.notes
            : [
                { id: uid(), day: t, text: 'Idea: send the client a 1-page summary first', kind: 'note', createdAt: Date.now() - 4 * 3600000, updatedAt: Date.now() - 4 * 3600000 },
                { id: uid(), day: t, text: 'Pay electricity bill', kind: 'reminder', remindMinute: 18 * 60, createdAt: Date.now() - 2 * 3600000, updatedAt: Date.now() - 2 * 3600000 },
              ],
          budget: s.budget || 20000,
          waterLog: s.waterLog[t]?.length ? s.waterLog : { ...s.waterLog, [t]: [3, 2.2, 1].map((h) => Date.now() - h * 3600000) },
        });
      },
      reset: () => set({ ...initial }),
    }),
    {
      name: 'diya-store-v2',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ name, onboarded, appLock, reminder, taskAlerts, aiEnabled, replies, entries, tasks, ritualDays, morningAck, lock, emergencyUses, bypassUntil, pair, inviteCode, demo, goals, voiceLang, lockNudgeAt, voiceCloudOk, makerBatteryOk, updateSnooze, notes, expenses, currency, budget, water, waterLog, notifySnooze, a11yConsentAt }) => ({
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
        notes,
        expenses,
        currency,
        budget,
        water,
        waterLog,
        notifySnooze,
        a11yConsentAt,
      }),
      // v1: AI assist became on by default (Dec 2026) → switch it on once for existing diaries
      version: 1,
      migrate: (persisted: any, from) => {
        const s = persisted ?? {};
        if (from < 1) s.aiEnabled = true;
        return s;
      },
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
