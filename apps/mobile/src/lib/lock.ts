import { Platform } from 'react-native';
import { addDays, EMERGENCY_PER_WEEK, lockReason, minuteLabel, ritualDay, type LockConfig } from '@diya/core';

import DiyaLock from '../../modules/diya-lock/src/DiyaLockModule';
import { useStore } from './store';

/** Native lock is available only in a dev/store build on Android. */
export const lockSupported = Platform.OS === 'android' && !!DiyaLock;
export const native = DiyaLock;

/** Build the config the native service enforces from current app state. */
export function buildLockConfig(): LockConfig {
  const s = useStore.getState();
  const rd = ritualDay(new Date(), s.lock.dayStartMinute);
  const recent = (days: string[]) => days.filter((d) => d >= addDays(rd, -3));
  return {
    enabled: s.lock.enabled,
    blocked: s.lock.apps.map((a) => a.package),
    nightMinute: s.lock.nightMinute,
    dayStartMinute: s.lock.dayStartMinute,
    morningGate: s.lock.morningGate,
    ritualDays: recent(s.ritualDays),
    plannedDays: recent([...new Set(s.tasks.map((t) => t.day))]),
    morningAck: s.morningAck,
    bypassUntil: s.bypassUntil,
    testUntil: s.lockTestUntil,
  };
}

/** Push the latest config to the native service (no-op where unsupported). */
export function syncLock() {
  if (!lockSupported) return;
  try {
    native!.setConfig(JSON.stringify(buildLockConfig()));
  } catch {}
}

/** Keep the native lock in sync whenever relevant state changes. Call once at app start. */
export function startLockSync() {
  syncLock();
  return useStore.subscribe((s, p) => {
    if (
      s.lock !== p.lock ||
      s.ritualDays !== p.ritualDays ||
      s.tasks !== p.tasks ||
      s.morningAck !== p.morningAck ||
      s.bypassUntil !== p.bypassUntil ||
      s.lockTestUntil !== p.lockTestUntil
    )
      syncLock();
  });
}

export function emergencyLeft(): number {
  const now = Date.now();
  return Math.max(0, EMERGENCY_PER_WEEK - useStore.getState().emergencyUses.filter((t) => now - t < 7 * 86400000).length);
}

export function currentLockReason() {
  return lockReason(new Date(), buildLockConfig());
}

/** Plain-language status for the setup screen, so it's obvious why apps are (not) locked right now. */
export function lockStatus(serviceOn: boolean): { ok: boolean; text: string } {
  const s = useStore.getState();
  if (!lockSupported) return { ok: false, text: 'This is Expo Go or the web. The lock only works in the installed Android app build (APK/AAB).' };
  if (!serviceOn) return { ok: false, text: 'Diya Lock is off in Android Accessibility settings. Tap “Agree & open settings” and follow the 4 steps.' };
  if (!s.lock.apps.length) return { ok: false, text: 'No apps chosen yet. Pick at least one app below.' };
  if (!s.lock.enabled) return { ok: false, text: 'The main switch at the bottom is off.' };
  const c = buildLockConfig();
  const r = lockReason(new Date(), c);
  if (r === 'test') return { ok: true, text: 'Test running: open one of your chosen apps now.' };
  if (r === 'night') return { ok: true, text: 'Locked now (night). Your chosen apps open Diya first.' };
  if (r === 'morning') return { ok: true, text: 'Locked now until you read this morning’s note.' };
  if (Date.now() < s.bypassUntil) return { ok: true, text: 'Ready. Unlocked for a few minutes by an emergency unlock.' };
  const rd = ritualDay(new Date(), s.lock.dayStartMinute);
  const m = new Date().getHours() * 60 + new Date().getMinutes();
  const night = m >= s.lock.nightMinute || m < s.lock.dayStartMinute;
  if (night && s.ritualDays.includes(rd)) return { ok: true, text: 'Ready. Apps are unlocked because you already lit tonight’s diya. They lock again tomorrow night.' };
  return { ok: true, text: `Ready. Apps lock tonight at ${minuteLabel(s.lock.nightMinute)}. Use “Test the lock” to try it now.` };
}

export type LockStepKey = 'permission' | 'apps' | 'on';
export interface LockHealth {
  /** the real lock can run here (Android app build) */
  supported: boolean;
  serviceOn: boolean;
  steps: { key: LockStepKey; title: string; sub: string; done: boolean }[];
  doneCount: number;
  /** everything needed for apps to actually lock */
  ready: boolean;
}

/** Which of the 3 setup steps are done. `serviceOn` comes from the native check (see useLockHealth). */
export function lockHealth(serviceOn: boolean): LockHealth {
  const s = useStore.getState();
  const apps = s.lock.apps;
  const names = apps.slice(0, 2).map((a) => a.label).join(', ') + (apps.length > 2 ? ` +${apps.length - 2}` : '');
  const steps = [
    {
      key: 'permission' as const,
      title: 'Allow Diya Lock',
      sub: serviceOn ? 'Allowed in Accessibility settings' : 'One switch in Accessibility settings',
      done: serviceOn,
    },
    { key: 'apps' as const, title: 'Pick the apps to lock', sub: apps.length ? names : 'Instagram, YouTube, games…', done: apps.length > 0 },
    {
      key: 'on' as const,
      title: 'Turn the lock on',
      sub: s.lock.enabled ? `Locks every night at ${minuteLabel(s.lock.nightMinute)}` : 'The main switch at the bottom',
      done: s.lock.enabled,
    },
  ];
  const doneCount = steps.filter((x) => x.done).length;
  return { supported: lockSupported, serviceOn, steps, doneCount, ready: doneCount === 3 };
}
