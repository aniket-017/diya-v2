import { addDays, dayKey } from './dates.ts';
import type { DayKey } from './types.ts';

/**
 * The lock schedule. This exact logic is mirrored in Kotlin
 * (apps/mobile/modules/diya-lock/android/.../LockRules.kt): keep them in sync.
 *
 * NIGHT  (from `nightMinute` until `dayStartMinute` next morning):
 *        chosen apps are locked until tonight's ritual is done.
 * MORNING (from `dayStartMinute` until `nightMinute`):
 *        if you made a plan for today, apps stay locked until you open
 *        "the note from last night's you" and tap "I'm on it".
 * An emergency unlock / skip sets `bypassUntil`.
 * TEST: `testUntil` locks the chosen apps immediately (setup screen's test button).
 */
export interface LockConfig {
  enabled: boolean;
  blocked: string[]; // Android package names
  nightMinute: number; // e.g. 22*60 = 10:00 pm
  dayStartMinute: number; // e.g. 4*60 = 4:00 am, when "today" begins
  morningGate: boolean;
  ritualDays: DayKey[]; // ritual-days completed (last ~3 are enough)
  plannedDays: DayKey[]; // days that have a plan (last ~3)
  morningAck: DayKey | null;
  bypassUntil: number; // epoch ms
  /** "Test the lock" button: locks the chosen apps right now until this time (epoch ms). */
  testUntil?: number;
}

export type LockReason = 'night' | 'morning' | 'test' | null;

export const DEFAULT_LOCK: LockConfig = {
  enabled: false,
  blocked: [],
  nightMinute: 22 * 60,
  dayStartMinute: 4 * 60,
  morningGate: true,
  ritualDays: [],
  plannedDays: [],
  morningAck: null,
  bypassUntil: 0,
};

/** The "ritual day": before 4 am it still counts as yesterday. */
export function ritualDay(now: Date, dayStartMinute: number): DayKey {
  const m = now.getHours() * 60 + now.getMinutes();
  return m < dayStartMinute ? addDays(dayKey(now), -1) : dayKey(now);
}

export function lockReason(now: Date, c: LockConfig): LockReason {
  if (c.blocked.length === 0) return null;
  if (now.getTime() < (c.testUntil ?? 0)) return 'test';
  if (!c.enabled) return null;
  if (now.getTime() < c.bypassUntil) return null;
  const m = now.getHours() * 60 + now.getMinutes();
  const rd = ritualDay(now, c.dayStartMinute);
  const isNight = m >= c.nightMinute || m < c.dayStartMinute;
  if (isNight) return c.ritualDays.includes(rd) ? null : 'night';
  if (c.morningGate && c.plannedDays.includes(rd) && c.morningAck !== rd) return 'morning';
  return null;
}

/** Minutes → "10:00 pm" style label. */
export function minuteLabel(min: number): string {
  const d = new Date(2000, 0, 1, Math.floor(min / 60), min % 60);
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export const EMERGENCY_PER_WEEK = 3;
export const EMERGENCY_MINUTES = 15;
