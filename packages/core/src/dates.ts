import type { DayKey } from './types.ts';

const pad = (n: number) => String(n).padStart(2, '0');

/** Local-time day key for a Date. */
export function dayKey(d: Date = new Date()): DayKey {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDay(k: DayKey): Date {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(k: DayKey, n: number): DayKey {
  const d = parseDay(k);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

/** Monday-based week id, e.g. `2026-W49`: used for the 1 refill / week rule. */
export function weekKey(k: DayKey): string {
  const d = parseDay(k);
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dow = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dow);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const wk = Math.ceil(((t.getTime() - y0.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${pad(wk)}`;
}

/** Days of a month as day keys, with leading nulls so day 1 lands on its weekday (Mon-first). */
export function monthGrid(year: number, month0: number): (DayKey | null)[] {
  const first = new Date(year, month0, 1);
  const lead = (first.getDay() + 6) % 7;
  const n = new Date(year, month0 + 1, 0).getDate();
  const cells: (DayKey | null)[] = Array(lead).fill(null);
  for (let i = 1; i <= n; i++) cells.push(dayKey(new Date(year, month0, i)));
  return cells;
}

export function greeting(d: Date = new Date()): string {
  const h = d.getHours();
  if (h < 5) return 'Still awake';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}
