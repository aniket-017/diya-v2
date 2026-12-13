import { addDays } from './dates.ts';
import type { DayKey } from './types.ts';

/* ───────────────────────── expenses ───────────────────────── */

export type ExpenseCategory = 'food' | 'transport' | 'shopping' | 'bills' | 'home' | 'health' | 'fun' | 'learning' | 'gifts' | 'other';

export interface Expense {
  id: string;
  day: DayKey;
  /** in the user's currency, e.g. 250 or 99.5 */
  amount: number;
  category: ExpenseCategory;
  note: string;
  createdAt: number;
  updatedAt: number;
}

export const EXPENSE_CATEGORIES: ExpenseCategory[] = ['food', 'transport', 'shopping', 'bills', 'home', 'health', 'fun', 'learning', 'gifts', 'other'];

export const CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  food: 'Food',
  transport: 'Travel',
  shopping: 'Shopping',
  bills: 'Bills',
  home: 'Home',
  health: 'Health',
  fun: 'Fun',
  learning: 'Learning',
  gifts: 'Gifts',
  other: 'Other',
};

const CATEGORY_WORDS: [ExpenseCategory, RegExp][] = [
  ['food', /\b(food|lunch|dinner|breakfast|snacks?|chai|tea|coffee|cafe|restaurant|zomato|swiggy|pizza|biryani|groceries|grocery|vegetables?|sabzi|milk|fruits?|bakery|meal|dhaba|juice)\b/i],
  ['transport', /\b(uber|ola|rapido|auto|rickshaw|cab|taxi|bus|metro|train|petrol|diesel|fuel|parking|toll|flight|travel|ticket)\b/i],
  ['bills', /\b(bill|bills|electricity|recharge|mobile|internet|wifi|broadband|rent|emi|insurance|gas|water|dth|subscription|netflix|spotify|prime)\b/i],
  ['shopping', /\b(shopping|clothes|shirt|shoes|amazon|flipkart|myntra|meesho|dress|bag|watch|phone case|mall)\b/i],
  ['health', /\b(medicine|medicines|doctor|pharmacy|chemist|hospital|clinic|gym|test|lab|dentist|medical)\b/i],
  ['home', /\b(home|household|cleaning|repair|furniture|maid|plumber|electrician|kitchen)\b/i],
  ['fun', /\b(movie|movies|cinema|party|game|games|concert|outing|drinks|beer|trip|bowling)\b/i],
  ['learning', /\b(book|books|course|class|classes|tuition|fees|udemy|exam|stationery)\b/i],
  ['gifts', /\b(gift|gifts|donation|charity|birthday|wedding|shagun)\b/i],
];

/** Guess a category from what was said/written ("lunch with Riya" → food). */
export function guessCategory(text: string): ExpenseCategory {
  return CATEGORY_WORDS.find(([, re]) => re.test(text))?.[0] ?? 'other';
}

export function expensesOn(list: Expense[], day: DayKey) {
  return list.filter((e) => e.day === day);
}
export function sumAmount(list: Pick<Expense, 'amount'>[]) {
  return Math.round(list.reduce((s, e) => s + e.amount, 0) * 100) / 100;
}
/** `YYYY-MM` of a day */
export const monthOf = (day: DayKey) => day.slice(0, 7);

/** Totals per category for a set of expenses, biggest first. */
export function byCategory(list: Expense[]): { category: ExpenseCategory; total: number; share: number }[] {
  const total = sumAmount(list) || 1;
  const m = new Map<ExpenseCategory, number>();
  for (const e of list) m.set(e.category, (m.get(e.category) ?? 0) + e.amount);
  return [...m.entries()]
    .map(([category, t]) => ({ category, total: Math.round(t * 100) / 100, share: t / total }))
    .sort((a, b) => b.total - a.total);
}

/** Last `n` days ending at `day`, with that day's total (for a little bar chart). */
export function dailyTotals(list: Expense[], day: DayKey, n = 7): { day: DayKey; total: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const d = addDays(day, i - (n - 1));
    return { day: d, total: sumAmount(expensesOn(list, d)) };
  });
}

/* ───────────────────────── notes & reminders ───────────────────────── */

/** Something jotted during the day: a thought, or a reminder with a time. */
export interface Note {
  id: string;
  day: DayKey;
  text: string;
  kind: 'note' | 'reminder';
  /** reminders: minute of the day it should ping */
  remindMinute?: number;
  done?: boolean;
  createdAt: number;
  updatedAt: number;
}

/* ───────────────────────── quick capture ───────────────────────── */

export type Capture =
  | { kind: 'expense'; amount: number; category: ExpenseCategory; note: string; day: DayKey }
  | { kind: 'reminder'; text: string; minute: number; day: DayKey }
  | { kind: 'note'; text: string; day: DayKey };

const AMOUNT_RE = /(?:₹|rs\.?|inr|\$|€|£|usd)\s*(\d[\d,]*(?:\.\d{1,2})?)|(\d[\d,]*(?:\.\d{1,2})?)\s*(?:₹|rs\.?|rupees?|rupaye|bucks|dollars?|inr|\/-)/i;
const SPEND_RE = /\b(spent|spend|paid|pay|bought|buy|cost|costed|kharch|kharcha|kharche|expense|expenses)\b/i;

function cleanup(s: string) {
  return s
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '')
    .replace(/^(and|on|for|to|at|the|a|an|of|in)\s+/i, '')
    .trim();
}
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/**
 * Turn one quick line (typed or spoken) into the right kind of thing:
 *  "spent 250 on lunch" / "₹40 chai" / "uber 180 rs" → expense
 *  "remind me to call the bank at 4" / "pay rent tomorrow 10am reminder" → reminder
 *  anything else → a note for today's page
 * `nowMinute` decides whether a bare "at 4" means 4 pm (if 4 am has passed).
 */
export function parseCapture(text: string, today: DayKey, nowMinute = 12 * 60): Capture {
  const t = text.trim();
  let day = today;
  let body = ` ${t} `;
  if (/\btomorrow\b|\bkal\b/i.test(body)) {
    day = addDays(today, 1);
    body = body.replace(/\btomorrow\b|\bkal\b/gi, ' ');
  } else if (/\byesterday\b/i.test(body)) {
    day = addDays(today, -1);
    body = body.replace(/\byesterday\b/gi, ' ');
  }
  body = body.replace(/\btoday\b|\baaj\b/gi, ' ');

  // reminder: "remind me (to) …" with a time
  const isReminder = /\b(remind(?:\s+me)?|reminder|don'?t forget|yaad dila)\b/i.test(body);
  const tm = body.match(/\b(?:at|@|by|around)?\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.?|p\.m\.?)?(?=\s|$|[,.])/i);
  if (isReminder && tm && (tm[3] || tm[2] || /\b(at|@|by|around)\b/i.test(tm[0]))) {
    let h = parseInt(tm[1], 10);
    const m = tm[2] ? parseInt(tm[2], 10) : 0;
    const ap = tm[3]?.toLowerCase().replace(/\./g, '');
    if (h <= 23 && m <= 59) {
      if (ap === 'pm' && h < 12) h += 12;
      else if (ap === 'am' && h === 12) h = 0;
      else if (!ap && h < 12 && (h <= 7 || (day === today && h * 60 + m <= nowMinute))) h += 12;
      const text2 = cap(
        cleanup(
          body
            .replace(tm[0], ' ')
            .replace(/\b(please\s+)?(remind(?:\s+me)?(?:\s+to)?|reminder|don'?t forget(?:\s+to)?|yaad dila(?:na)?)\b/gi, ' '),
        ),
      );
      if (text2) return { kind: 'reminder', text: text2, minute: h * 60 + m, day };
    }
  }

  // expense: an amount with a currency word, or a number with a spend verb
  const am = body.match(AMOUNT_RE);
  const bare = !am && SPEND_RE.test(body) ? body.match(/\b(\d[\d,]*(?:\.\d{1,2})?)\b/) : null;
  const raw = am ? (am[1] ?? am[2]) : bare?.[1];
  if (raw) {
    const amount = parseFloat(raw.replace(/,/g, ''));
    if (amount > 0 && amount < 10_000_000) {
      const note = cap(
        cleanup(
          body
            .replace(am ? am[0] : raw, ' ')
            .replace(/\b(i\s+)?(spent|spend|paid|pay|bought|cost|costed|kharch[ae]?|expense|expenses|rupees?|rupaye|rs|bucks)\b/gi, ' ')
            .replace(/\bon\b/i, ' '),
        ),
      );
      return { kind: 'expense', amount, category: guessCategory(note || body), note: note.slice(0, 60), day };
    }
  }
  return { kind: 'note', text: t, day: today };
}
