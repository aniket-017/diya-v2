import type { DayKey } from './types.ts';

export interface WaterSettings {
  /** reminders on */
  on: boolean;
  /** glasses a day */
  goal: number;
  /** minutes between reminders */
  every: number;
  /** first and last reminder, minutes after midnight */
  from: number;
  to: number;
  /** ml per glass */
  glassMl: number;
}

export const DEFAULT_WATER: WaterSettings = { on: true, goal: 8, every: 120, from: 9 * 60, to: 20 * 60, glassMl: 250 };

/** Glasses logged: day → times (ms) each glass was logged. */
export type WaterLog = Record<DayKey, number[]>;

/** Reminder times in a day (minutes after midnight). */
export function waterSlots(w: WaterSettings): number[] {
  const out: number[] = [];
  const every = Math.max(30, w.every);
  for (let m = w.from; m <= w.to; m += every) out.push(m);
  return out;
}

const minuteOf = (ms: number) => {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
};

/** Don't nag within this many minutes of the last glass. */
export const WATER_QUIET_AFTER = 45;

/**
 * Which of today's reminder slots should still fire: none once the goal is met,
 * none that already passed, none right after a glass.
 */
export function waterSlotsLeft(w: WaterSettings, glasses: number[], nowMs: number): number[] {
  if (!w.on || glasses.length >= w.goal) return [];
  const now = minuteOf(nowMs);
  const last = glasses.length ? minuteOf(Math.max(...glasses)) : -1e9;
  return waterSlots(w).filter((m) => m > now && m - last >= WATER_QUIET_AFTER);
}

/** Glasses you'd "expect" by now if spread evenly from the first to the last reminder. */
export function waterExpected(w: WaterSettings, nowMs: number): number {
  const now = minuteOf(nowMs);
  if (now <= w.from) return 0;
  if (now >= w.to) return w.goal;
  return Math.floor(((now - w.from) / Math.max(1, w.to - w.from)) * w.goal);
}

/** Next suggested sip (minute of the day), or null when done for today. */
export function nextSip(w: WaterSettings, glasses: number[], nowMs: number): number | null {
  if (glasses.length >= w.goal) return null;
  const left = waterSlotsLeft({ ...w, on: true }, glasses, nowMs);
  return left[0] ?? null;
}

const TITLES = ['Sip break 💧', 'Water time 💧', 'A glass of water?', 'Hydrate, then carry on 💧', 'Your body says thanks 💧'];
const BODIES = [
  'One glass now keeps the afternoon slump away.',
  'Small sips, clear head. Tap “Drank a glass” when done.',
  'Stand up, stretch, drink a glass. 30 seconds.',
  'Tired or hungry? It might just be thirst.',
  'A glass now, and you’re ahead of the day.',
];

/** Friendly reminder text; uses today's progress when known. */
export function waterMessage(w: WaterSettings, i: number, count?: number): { title: string; body: string } {
  const title = TITLES[i % TITLES.length];
  if (count === undefined) return { title, body: BODIES[i % BODIES.length] };
  const left = Math.max(0, w.goal - count);
  const body =
    count === 0
      ? `No water logged yet today. Start with one glass. ${w.goal} is the goal.`
      : left === 1
        ? `${count} of ${w.goal} glasses. Just one more to hit today’s goal!`
        : `${count} of ${w.goal} glasses so far. One glass now?`;
  return { title, body };
}
