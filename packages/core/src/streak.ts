import { addDays, weekKey } from './dates.ts';
import type { DayKey, DiyaState, FlameLevel } from './types.ts';

/**
 * Streak rules (the heart of Diya):
 * - Your diya is LIT today once you write one line.
 * - A streak stays alive until the end of the next day, so "not yet today" never breaks it.
 * - Missing a day makes the flame DIM (not dead) for one day; it breaks after that.
 * - Jodi streak: a day counts only when BOTH friends lit it, or it was rescued with an oil refill.
 * - One oil refill per pair per week.
 */

/** Count consecutive counted days ending at `today` (or yesterday if today isn't counted yet). */
function run(counts: (d: DayKey) => boolean, today: DayKey): number {
  let d = counts(today) ? today : addDays(today, -1);
  let n = 0;
  while (counts(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export function soloStreak(lit: Set<DayKey>, today: DayKey): number {
  return run((d) => lit.has(d), today);
}

export function pairStreak(
  mine: Set<DayKey>,
  theirs: Set<DayKey>,
  refills: Set<DayKey>,
  today: DayKey,
): number {
  return run((d) => (mine.has(d) && theirs.has(d)) || refills.has(d), today);
}

export type TodayStatus = 'both' | 'you' | 'friend' | 'none';

export function todayStatus(mine: Set<DayKey>, theirs: Set<DayKey>, today: DayKey): TodayStatus {
  const a = mine.has(today);
  const b = theirs.has(today);
  return a && b ? 'both' : a ? 'you' : b ? 'friend' : 'none';
}

/** State of one person's diya for the home screen. */
export function diyaState(lit: Set<DayKey>, today: DayKey): DiyaState {
  if (lit.has(today)) return 'lit';
  if (!lit.has(addDays(today, -1)) && lit.has(addDays(today, -2))) return 'dim';
  return 'unlit';
}

export function flameLevel(streak: number): FlameLevel {
  if (streak <= 0) return 0;
  if (streak < 7) return 1;
  if (streak < 30) return 2;
  return 3;
}

export const MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365] as const;

export function nextMilestone(streak: number): number {
  return MILESTONES.find((m) => m > streak) ?? streak + 100;
}

/** A refill can rescue yesterday if: yesterday wasn't a joint day, the streak before it exists, and no refill this week. */
export function canUseRefill(
  mine: Set<DayKey>,
  theirs: Set<DayKey>,
  refills: Set<DayKey>,
  today: DayKey,
): { ok: boolean; day: DayKey; reason?: string } {
  const y = addDays(today, -1);
  if ((mine.has(y) && theirs.has(y)) || refills.has(y)) return { ok: false, day: y, reason: 'Yesterday is already lit.' };
  const before = pairStreak(mine, theirs, refills, addDays(today, -2));
  if (before === 0) return { ok: false, day: y, reason: 'No streak to save yet.' };
  const wk = weekKey(y);
  for (const r of refills) if (weekKey(r) === wk) return { ok: false, day: y, reason: 'Refill already used this week.' };
  return { ok: true, day: y };
}
