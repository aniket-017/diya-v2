import { Platform } from 'react-native';
import { addDays, EMERGENCY_PER_WEEK, lockReason, ritualDay, type LockConfig } from '@diya/core';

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
      s.bypassUntil !== p.bypassUntil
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
