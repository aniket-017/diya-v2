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
  /** optional: why this goal matters (shown on the card, used by the AI) */
  why?: string;
  /** next steps Lau suggested, kept until used or dismissed */
  steps?: GoalStep[];
  createdAt: number;
  /** set when the user marks the goal achieved */
  doneAt: number | null;
}

export const MAX_ACTIVE_GOALS = 3;

export type DayPart = 'morning' | 'afternoon' | 'evening' | 'any';
/** One concrete next action for a goal: fits a single planned task. */
export interface GoalStep {
  id: string;
  title: string;
  durationMin: number;
  /** best time of day for it */
  part: DayPart;
}
/** Where a step lands in a day if nothing's planned there. */
export const PART_START: Record<DayPart, number> = { morning: 7 * 60, afternoon: 13 * 60, evening: 18 * 60, any: 18 * 60 };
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
/** @deprecated titles only; use goalStepIdeas */
export function defaultGoalSteps(goal: Goal): string[] {
  return goalStepIdeas(goal).map((x) => x.title);
}

/* ───────── icon guess + step ideas (offline) ───────── */

const ICON_WORDS: [GoalIcon, RegExp][] = [
  ['run', /\b(run|running|marathon|5k|10k|half.?marathon|jog|jogging|walk|steps|cycle|cycling|swim)\b/i],
  ['strength', /\b(gym|fit|fitness|weight|kg|lose|muscle|workout|push.?ups?|abs|yoga|diet|health|healthy|sleep)\b/i],
  ['talk', /\b(spanish|french|german|english|hindi|japanese|korean|language|speak|speaking|fluent|ielts|toefl)\b/i],
  ['study', /\b(learn|study|exam|course|read|book|books|degree|certif\w*|upsc|jee|neet|cat|gate|coding|python|class)\b/i],
  ['money', /\b(save|saving|savings|money|invest|investing|debt|loan|budget|₹|rs\.?|\$|lakh|salary|earn|income|sip)\b/i],
  ['work', /\b(job|work|promotion|client|business|startup|launch|career|project|interview|resume|app|ship|sales)\b/i],
  ['write', /\b(write|writing|blog|novel|journal|post|newsletter|thesis|essay)\b/i],
  ['mind', /\b(meditat\w*|calm|stress|anxiety|mindful\w*|screen.?time|phone|detox|peace)\b/i],
  ['heart', /\b(family|mom|dad|parents|wife|husband|partner|kids|friend\w*|love|relationship|date)\b/i],
  ['art', /\b(draw|drawing|paint|painting|music|guitar|piano|sing|photo\w*|design|dance|art)\b/i],
  ['grow', /\b(habit|grow|better|confidence|wake|early|morning routine|discipline)\b/i],
];

/** Pick a picture for a goal from its words ("Run a 10K" → run). */
export function guessGoalIcon(title: string): GoalIcon {
  return ICON_WORDS.find(([, re]) => re.test(title))?.[0] ?? 'target';
}

type Idea = [string, number, DayPart];
const IDEAS: Record<GoalIcon, Idea[]> = {
  run: [['Easy 20-minute run', 25, 'morning'], ['Plan this week’s runs', 15, 'evening'], ['Stretch and foam roll', 15, 'evening'], ['Longer run at easy pace', 45, 'morning'], ['Check shoes and route', 15, 'evening']],
  strength: [['30-minute workout', 30, 'morning'], ['Prep healthy lunch', 30, 'evening'], ['Write this week’s workout plan', 15, 'evening'], ['Walk 20 minutes after dinner', 20, 'evening'], ['In bed by 10:30', 15, 'evening']],
  study: [['Study one chapter', 60, 'morning'], ['Revise yesterday’s notes', 20, 'evening'], ['Practice 10 questions', 40, 'afternoon'], ['Make a study timetable', 20, 'evening'], ['Teach one topic out loud', 20, 'evening']],
  talk: [['15 minutes on a language app', 15, 'morning'], ['Learn 10 new words', 15, 'evening'], ['Watch a show with subtitles', 30, 'evening'], ['Speak 5 minutes out loud', 10, 'evening'], ['Write 5 sentences', 15, 'evening']],
  money: [['List this month’s spending', 30, 'evening'], ['Set up an automatic saving', 20, 'evening'], ['Cancel one unused subscription', 15, 'evening'], ['Set a weekly spending limit', 15, 'evening'], ['Read about one investment option', 30, 'evening']],
  work: [['Define this week’s top outcome', 20, 'morning'], ['90 minutes of deep work', 90, 'morning'], ['Send one important follow-up', 15, 'morning'], ['Update resume or portfolio', 45, 'evening'], ['Ask one person for feedback', 15, 'afternoon']],
  write: [['Write 300 words', 30, 'morning'], ['Outline the next piece', 20, 'evening'], ['Edit yesterday’s draft', 30, 'evening'], ['Read one great example', 20, 'evening']],
  mind: [['10-minute meditation', 10, 'morning'], ['Phone out of bedroom tonight', 10, 'evening'], ['Walk without your phone', 20, 'afternoon'], ['Write 3 things you’re grateful for', 10, 'evening']],
  heart: [['Call someone you love', 20, 'evening'], ['Plan a small outing together', 15, 'evening'], ['Dinner without phones', 45, 'evening'], ['Send a thank-you message', 10, 'afternoon']],
  art: [['Practice for 30 minutes', 30, 'evening'], ['Copy one piece you admire', 40, 'evening'], ['Learn one new technique', 30, 'evening'], ['Share one piece with a friend', 10, 'evening']],
  grow: [['Do it for just 10 minutes', 10, 'morning'], ['Write why it matters to you', 10, 'evening'], ['Remove one thing in the way', 20, 'evening'], ['Tell a friend your plan', 10, 'evening']],
  target: [['Write what “done” looks like', 15, 'evening'], ['Break it into 3 milestones', 20, 'evening'], ['30 focused minutes on it', 30, 'morning'], ['Do the smallest first step', 15, 'morning']],
};

/**
 * Offline next steps for a goal: ideas for its kind of goal, skipping ones already done/shown.
 * `round` rotates through the list for "More ideas".
 */
export function goalStepIdeas(goal: Pick<Goal, 'title' | 'icon' | 'emoji'>, exclude: string[] = [], round = 0, n = 3): Omit<GoalStep, 'id'>[] {
  const kind = goal.icon && goal.icon !== 'target' ? goalIcon(goal) : guessGoalIcon(goal.title);
  const pool = [...IDEAS[kind], ...(kind === 'target' ? [] : IDEAS.target)];
  const skip = new Set(exclude.map((x) => x.toLowerCase()));
  const fresh = pool.filter(([t]) => !skip.has(t.toLowerCase()));
  const list = fresh.length ? fresh : pool;
  const start = (round * n) % list.length;
  return [...list.slice(start), ...list.slice(0, start)].slice(0, n).map(([title, durationMin, part]) => ({ title, durationMin, part }));
}

/** Where a goal step stands: planned for a day, done, or not used yet (matched by linked task title). */
export function stepStatus(step: Pick<GoalStep, 'title'>, goalId: string, tasks: Task[]): { state: 'new' | 'planned' | 'done'; day?: DayKey } {
  const t = [...tasks].reverse().find((x) => x.goalId === goalId && x.title.trim().toLowerCase() === step.title.trim().toLowerCase());
  if (!t) return { state: 'new' };
  return { state: t.done ? 'done' : 'planned', day: t.day };
}
