import { addDays, parseDay, weekKey } from './dates.ts';
import type { DayKey, Entry, Mood } from './types.ts';

/** A planned task. The first 3 of a day are the "top 3" priorities. `day` = the day it is planned FOR. */
export interface Task {
  id: string;
  day: DayKey;
  title: string;
  /** planned start, minutes after midnight (e.g. 600 = 10:00 am) */
  startMinute: number;
  /** planned length in minutes */
  durationMin: number;
  done: boolean;
  doneAt?: number;
  carriedFrom?: DayKey;
  /** optional link to a Goal */
  goalId?: string;
  createdAt: number;
}

/** How many tasks count as the day's priorities. */
export const MAX_TOP = 3;
/** Hard cap per day, so a plan stays a plan and not a to-do dump. */
export const MAX_TASKS = 12;

/** Monday of the week containing `k`. */
export function weekStart(k: DayKey): DayKey {
  const dow = (parseDay(k).getDay() + 6) % 7; // Mon = 0
  return addDays(k, -dow);
}

export interface DayStat {
  day: DayKey;
  planned: number;
  done: number;
  onTime: number;
  mood?: Mood;
}

/** Finished before its planned end time (on the planned day). */
export function finishedOnTime(t: Task): boolean {
  if (!t.done || !t.doneAt) return false;
  const end = parseDay(t.day);
  end.setMinutes(t.startMinute + t.durationMin);
  return t.doneAt <= end.getTime();
}

/** Sort a day's tasks by start time. */
export const byTime = (a: Task, b: Task) => a.startMinute - b.startMinute;

export const DURATIONS = [30, 60, 90, 120] as const;

export function durationLabel(min: number): string {
  if (min < 60) return `${min} min`;
  const h = min / 60;
  return Number.isInteger(h) ? `${h} hr` : `${h.toFixed(1)} hr`;
}

export interface WeekReport {
  start: DayKey;
  end: DayKey;
  week: string;
  planned: number;
  done: number;
  onTime: number;
  rate: number; // 0..1
  days: DayStat[];
  bestDay: DayStat | null;
  avgMood: number | null;
  rituals: number;
  /** Titles that were carried over or left undone more than once: a gentle pattern. */
  slipping: string[];
}

export function weekReport(tasks: Task[], entries: Entry[], ritualDays: DayKey[], anyDay: DayKey): WeekReport {
  const start = weekStart(anyDay);
  const end = addDays(start, 6);
  const inWeek = (d: DayKey) => d >= start && d <= end;
  const days: DayStat[] = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(start, i);
    const ts = tasks.filter((t) => t.day === day);
    const es = entries.filter((e) => e.day === day);
    return { day, planned: ts.length, done: ts.filter((t) => t.done).length, onTime: ts.filter(finishedOnTime).length, mood: es[0]?.mood };
  });
  const planned = days.reduce((s, d) => s + d.planned, 0);
  const done = days.reduce((s, d) => s + d.done, 0);
  const onTime = days.reduce((s, d) => s + d.onTime, 0);
  const withPlans = days.filter((d) => d.planned > 0);
  const bestDay = withPlans.length
    ? withPlans.reduce((b, d) => (d.done / d.planned > b.done / b.planned || (d.done / d.planned === b.done / b.planned && d.done > b.done) ? d : b))
    : null;
  const moods = days.map((d) => d.mood).filter((m): m is Mood => !!m);
  const missCount = new Map<string, number>();
  for (const t of tasks) {
    if (!inWeek(t.day)) continue;
    if (!t.done || t.carriedFrom) {
      const key = t.title.trim().toLowerCase();
      missCount.set(key, (missCount.get(key) ?? 0) + 1);
    }
  }
  const slipping = [...missCount.entries()].filter(([, n]) => n >= 2).map(([k]) => k);
  return {
    start,
    end,
    week: weekKey(start),
    planned,
    done,
    onTime,
    rate: planned ? done / planned : 0,
    days,
    bestDay,
    avgMood: moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : null,
    rituals: ritualDays.filter(inWeek).length,
    slipping,
  };
}
