import { addDays, parseDay } from './dates.ts';
import type { Task } from './plan.ts';
import type { DayKey } from './types.ts';

/**
 * Goals: the "why" behind the daily plan.
 * Kept deliberately small: at most 3 active goals, and tasks link to a goal with one tap.
 */
export type GoalHorizon = 'short' | 'long';

export interface Goal {
  id: string;
  title: string;
  /** short = this week / month, long = months / a year */
  horizon: GoalHorizon;
  /** picture for the goal (one of GOAL_ICONS) */
  icon: GoalIcon;
  /** @deprecated goals saved before icons existed; mapped by goalIcon() */
  emoji?: string;
  /** optional deadline */
  targetDay: DayKey | null;
  createdAt: number;
  /** set when the user marks the goal achieved */
  doneAt: number | null;
}

export const MAX_ACTIVE_GOALS = 3;
export const GOAL_ICONS = ['target', 'run', 'strength', 'study', 'work', 'money', 'mind', 'heart', 'write', 'grow', 'talk', 'art'] as const;
export type GoalIcon = (typeof GOAL_ICONS)[number];
export const GOAL_ICON_LABEL: Record<GoalIcon, string> = {
  target: 'Any goal',
  run: 'Running',
  strength: 'Fitness',
  study: 'Learning',
  work: 'Work',
  money: 'Money',
  mind: 'Calm',
  heart: 'Love & family',
  write: 'Writing',
  grow: 'Growth',
  talk: 'Language',
  art: 'Creative',
};
const EMOJI_ICON: Record<string, GoalIcon> = { '🎯': 'target', '💪': 'strength', '🏃': 'run', '📚': 'study', '💼': 'work', '💰': 'money', '🧘': 'mind', '❤️': 'heart', '✍️': 'write', '🌱': 'grow', '🗣️': 'talk', '🎨': 'art' };
/** The goal's icon (older goals stored an emoji instead). */
export const goalIcon = (g: Pick<Goal, 'icon' | 'emoji'>): GoalIcon => g.icon ?? (g.emoji && EMOJI_ICON[g.emoji]) ?? 'target';

/** Quick deadlines offered when creating a goal (days from today). */
export const GOAL_TARGETS: { label: string; days: number | null; horizon: GoalHorizon }[] = [
  { label: '1 week', days: 7, horizon: 'short' },
  { label: '1 month', days: 30, horizon: 'short' },
  { label: '3 months', days: 91, horizon: 'long' },
  { label: '6 months', days: 182, horizon: 'long' },
  { label: '1 year', days: 365, horizon: 'long' },
  { label: 'No date', days: null, horizon: 'long' },
];

export const activeGoals = (goals: Goal[]) => goals.filter((g) => !g.doneAt);

export interface GoalProgress {
  goal: Goal;
  /** all linked tasks done so far */
  done: number;
  /** linked tasks planned in the last 7 / 30 days (up to today) */
  planned7: number;
  done7: number;
  done30: number;
  /** last day a linked task was done */
  lastDone: DayKey | null;
  daysSinceDone: number | null;
  /** days left until targetDay (negative = overdue) */
  daysLeft: number | null;
  status: 'new' | 'on-track' | 'slipping';
}

const daysBetween = (a: DayKey, b: DayKey) => Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86400000);

export function goalProgress(goal: Goal, tasks: Task[], today: DayKey): GoalProgress {
  const linked = tasks.filter((t) => t.goalId === goal.id && t.day <= today);
  const since = (n: number) => addDays(today, -(n - 1));
  const in7 = linked.filter((t) => t.day >= since(7));
  const doneDays = linked.filter((t) => t.done).map((t) => t.day).sort();
  const lastDone = doneDays.at(-1) ?? null;
  const daysSinceDone = lastDone ? daysBetween(lastDone, today) : null;
  const ageDays = Math.floor((Date.now() - goal.createdAt) / 86400000);
  const done7 = in7.filter((t) => t.done).length;
  const status: GoalProgress['status'] =
    linked.length === 0 && ageDays < 3 ? 'new' : done7 > 0 || (daysSinceDone !== null && daysSinceDone <= 3) ? 'on-track' : 'slipping';
  return {
    goal,
    done: doneDays.length,
    planned7: in7.length,
    done7,
    done30: linked.filter((t) => t.done && t.day >= since(30)).length,
    lastDone,
    daysSinceDone,
    daysLeft: goal.targetDay ? daysBetween(today, goal.targetDay) : null,
    status,
  };
}

/* ------------------------------------------------------------------ suggestions */

export interface PlanSuggestion {
  title: string;
  startMinute: number;
  durationMin: number;
  goalId?: string;
  /** one short line: why Diya suggests it */
  reason: string;
}

type Slot = { startMinute: number; durationMin: number };

/** First free start time at or after `from` (30-min steps) that doesn't overlap `taken`. */
export function freeSlot(taken: Slot[], from: number, duration: number, until = 22 * 60): number {
  for (let m = Math.ceil(from / 30) * 30; m + duration <= until; m += 30) {
    if (!taken.some((t) => m < t.startMinute + t.durationMin && t.startMinute < m + duration)) return m;
  }
  return from;
}

/** Most common value (ties → earliest). */
function usual(nums: number[]): number | null {
  if (!nums.length) return null;
  const c = new Map<number, number>();
  nums.forEach((n) => c.set(n, (c.get(n) ?? 0) + 1));
  return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
}

const norm = (s: string) => s.trim().toLowerCase();

/**
 * Offline "plan my tomorrow" suggestions (used when AI assist is off or unreachable).
 * Rules, in priority order:
 *  1. each active goal with nothing planned for tomorrow → its usual task at its usual time
 *  2. habits: a task done on 3+ of the last 7 days that isn't planned yet
 */
export function suggestPlan(input: {
  goals: Goal[];
  tasks: Task[];
  /** the ritual day (tomorrow's plan is being made) */
  today: DayKey;
  /** what is already in tomorrow's plan */
  planned: (Slot & { title: string; goalId?: string })[];
  max?: number;
}): PlanSuggestion[] {
  const { goals, tasks, today, planned, max = 3 } = input;
  const out: PlanSuggestion[] = [];
  const taken: Slot[] = [...planned];
  const plannedTitles = new Set(planned.map((p) => norm(p.title)));
  const plannedGoals = new Set(planned.map((p) => p.goalId).filter(Boolean));
  const add = (s: PlanSuggestion) => {
    if (out.length >= max || plannedTitles.has(norm(s.title)) || out.some((o) => norm(o.title) === norm(s.title))) return;
    const start = freeSlot(taken, s.startMinute, s.durationMin);
    out.push({ ...s, startMinute: start });
    taken.push({ startMinute: start, durationMin: s.durationMin });
  };

  for (const g of activeGoals(goals)) {
    if (plannedGoals.has(g.id)) continue;
    const linked = tasks.filter((t) => t.goalId === g.id).sort((a, b) => (a.day < b.day ? 1 : -1));
    const p = goalProgress(g, tasks, today);
    const last = linked[0];
    const reason =
      p.daysSinceDone === null
        ? `First step for “${g.title}”`
        : p.daysSinceDone >= 3
          ? `“${g.title}” hasn’t moved in ${p.daysSinceDone} days`
          : `Keep “${g.title}” moving`;
    add({
      title: last?.title ?? `Work on: ${g.title}`.slice(0, 60),
      startMinute: usual(linked.map((t) => t.startMinute)) ?? 18 * 60,
      durationMin: usual(linked.map((t) => t.durationMin)) ?? 30,
      goalId: g.id,
      reason,
    });
  }

  const week = tasks.filter((t) => t.day > addDays(today, -7) && t.day <= today && t.done);
  const byTitle = new Map<string, Task[]>();
  week.forEach((t) => byTitle.set(norm(t.title), [...(byTitle.get(norm(t.title)) ?? []), t]));
  [...byTitle.values()]
    .map((ts) => ({ ts, days: new Set(ts.map((t) => t.day)).size }))
    .filter((x) => x.days >= 3)
    .sort((a, b) => b.days - a.days)
    .forEach(({ ts, days }) =>
      add({
        title: ts[0].title,
        startMinute: usual(ts.map((t) => t.startMinute)) ?? ts[0].startMinute,
        durationMin: usual(ts.map((t) => t.durationMin)) ?? ts[0].durationMin,
        goalId: ts.find((t) => t.goalId)?.goalId,
        reason: `You did this ${days} days this week`,
      }),
    );

  return out;
}

/** Offline fallback when AI can't break a goal into steps. */
export function defaultGoalSteps(goal: Goal): string[] {
  const t = goal.title.replace(/[.!]+$/, '');
  return [`Write what “done” looks like for ${t}`, `30 minutes on ${t}`, `Pick one small next step for ${t}`].map((s) => s.slice(0, 60));
}
