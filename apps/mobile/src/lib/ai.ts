import {
  activeGoals,
  addDays,
  dayKey,
  GOAL_ICONS,
  goalProgress,
  goalStepIdeas,
  guessGoalIcon,
  parsePlanText,
  suggestPlan,
  type DayKey,
  type DayPart,
  type Goal,
  type GoalIcon,
  type GoalStep,
  type Mood,
  type ParsedTask,
  type PlanSuggestion,
  type WeekReport,
} from '@diya/core';

import { api } from './api';
import { useStore } from './store';

/**
 * AI assist. Runs through the Diya Node server (POST /v1/ai → Gemini),
 * so no API key ever ships inside the app.
 * - Only used when the user switched "AI assist" on.
 * - Text is processed and returned. The server doesn't store it, and it isn't used for training.
 * - Every feature has an offline fallback, so the app never breaks without AI.
 */

export const aiOnline = () => api.enabled() && useStore.getState().aiEnabled;

async function call<T>(action: string, payload: unknown): Promise<T | null> {
  if (!aiOnline()) return null;
  try {
    return (await api.ai(action, payload)) as T;
  } catch {
    return null;
  }
}

/** "gym at 7, call client at 11 for an hour…" → timed tasks. */
export async function planFromSpeech(text: string, dayStart = 9 * 60): Promise<{ tasks: ParsedTask[]; ai: boolean }> {
  const r = await call<{ tasks: ParsedTask[] }>('plan', { text, dayStart });
  if (r?.tasks?.length) {
    return {
      ai: true,
      tasks: r.tasks
        .filter((t) => t.title?.trim())
        .map((t) => ({
          title: t.title.trim().slice(0, 60),
          startMinute: Math.max(0, Math.min(1430, Math.round(t.startMinute))),
          durationMin: Math.max(15, Math.min(240, Math.round(t.durationMin))),
        }))
        .slice(0, 12),
    };
  }
  return { ai: false, tasks: parsePlanText(text, dayStart) };
}

/** Rambling voice note → one clean diary paragraph (keeps your words and language) + a suggested mood. */
/**
 * Fix speech-recognition mistakes in one spoken sentence (AI assist on).
 * Falls back to the raw text instantly if AI is off, slow or unsure.
 */
export async function fixSpoken(text: string, before: string, lang: string): Promise<string> {
  if (!aiOnline() || text.trim().split(/\s+/).length < 3) return text;
  const s = useStore.getState();
  const hints = [s.name, ...s.goals.map((g) => g.title), ...s.tasks.slice(-30).map((t) => t.title)].filter(Boolean);
  const r = await Promise.race([call<{ text: string }>('fix', { text, before, lang, hints }), new Promise<null>((res) => setTimeout(() => res(null), 4000))]);
  const fixed = r?.text?.trim();
  // guard against rewrites: accept only small corrections
  if (!fixed || fixed.length > text.length * 1.4 + 10 || fixed.length < text.length * 0.6) return text;
  return fixed;
}

export async function tidyReflection(text: string): Promise<{ text: string; mood?: Mood } | null> {
  const r = await call<{ text: string; mood?: number }>('tidy', { text });
  if (!r?.text) return null;
  const mood = r.mood && r.mood >= 1 && r.mood <= 5 ? (Math.round(r.mood) as Mood) : undefined;
  return { text: r.text, mood };
}

export interface ReplyInput {
  name: string;
  entry: string;
  mood: Mood;
  done: number;
  planned: number;
  tomorrow: string[];
}

/** Lau's warm reply after the ritual + one question for tomorrow night. */
export async function lauReply(input: ReplyInput): Promise<{ reply: string; question: string; ai: boolean }> {
  const r = await call<{ reply: string; question: string }>('reply', input);
  if (r?.reply) return { ...r, ai: true };
  return { ...localReply(input), ai: false };
}

const clampTask = (t: { title: string; startMinute: number; durationMin: number }) => ({
  title: String(t.title ?? '').trim().slice(0, 60),
  startMinute: Math.max(5 * 60, Math.min(23 * 60, Math.round(Number(t.startMinute) / 15) * 15 || 9 * 60)),
  durationMin: Math.max(15, Math.min(240, Math.round(Number(t.durationMin)) || 30)),
});

/** Numbers only (no diary text) about each active goal, for the AI. */
function goalSummary(goals: Goal[], today: DayKey) {
  const tasks = useStore.getState().tasks;
  return activeGoals(goals).map((g) => {
    const p = goalProgress(g, tasks, today);
    return { id: g.id, title: g.title, horizon: g.horizon, daysLeft: p.daysLeft, doneThisWeek: p.done7, daysSinceDone: p.daysSinceDone, status: p.status };
  });
}

/**
 * "Plan my tomorrow": up to 3 suggestions from goals, habits and recent days.
 * AI when it's on, otherwise Diya's on-phone rules. Nothing is added until the user taps.
 */
export async function suggestTomorrow(input: {
  today: DayKey;
  planned: { title: string; startMinute: number; durationMin: number; goalId?: string }[];
  entry?: string;
  mood?: Mood | null;
}): Promise<{ items: PlanSuggestion[]; ai: boolean }> {
  const s = useStore.getState();
  const goals = activeGoals(s.goals);
  const offline = () => suggestPlan({ goals, tasks: s.tasks, today: input.today, planned: input.planned });
  if (!aiOnline()) return { items: offline(), ai: false };
  const recent = s.tasks
    .filter((t) => t.day > addDays(input.today, -7) && t.day <= input.today)
    .map((t) => ({ day: t.day, title: t.title, done: t.done, start: t.startMinute, dur: t.durationMin, goalId: t.goalId ?? null }))
    .slice(-40);
  const r = await call<{ suggestions: (PlanSuggestion & { goalId?: string | null })[] }>('suggest', {
    goals: goalSummary(goals, input.today),
    recent,
    planned: input.planned.map((p) => ({ title: p.title, start: p.startMinute, dur: p.durationMin })),
    entry: input.entry?.slice(0, 600),
    mood: input.mood ?? null,
  });
  if (r?.suggestions?.length) {
    const known = new Set(goals.map((g) => g.id));
    const taken = new Set(input.planned.map((p) => p.title.trim().toLowerCase()));
    const items = r.suggestions
      .map((x) => ({ ...clampTask(x), goalId: x.goalId && known.has(x.goalId) ? x.goalId : undefined, reason: String(x.reason ?? '').slice(0, 90) }))
      .filter((x) => x.title && !taken.has(x.title.toLowerCase()))
      .slice(0, 3);
    if (items.length) return { items, ai: true };
  }
  return { items: offline(), ai: false };
}

/** Break a goal into 3–5 small, concrete next actions (each fits in one planned task). */
/**
 * 3 next steps for a goal, each with minutes and best time of day.
 * AI when on (knows what's done and why it matters), else ideas for this kind of goal.
 * `exclude` = steps already shown, so "More ideas" gives new ones.
 */
export async function goalSteps(goal: Goal, exclude: string[] = [], round = 0): Promise<{ steps: Omit<GoalStep, 'id'>[]; ai: boolean }> {
  const s = useStore.getState();
  const done = s.tasks
    .filter((t) => t.goalId === goal.id && t.done)
    .slice(-10)
    .map((t) => t.title);
  const r = await call<{ steps: (string | { title?: string; minutes?: number; part?: string })[] }>('steps', {
    goal: goal.title,
    why: goal.why,
    horizon: goal.horizon,
    targetDay: goal.targetDay,
    done,
    exclude,
  });
  const parts: DayPart[] = ['morning', 'afternoon', 'evening', 'any'];
  const steps = (r?.steps ?? [])
    .map((x) =>
      typeof x === 'string'
        ? { title: x, durationMin: 30, part: 'any' as DayPart } // older server: titles only
        : {
            title: String(x.title ?? ''),
            durationMin: Math.max(5, Math.min(180, Math.round(Number(x.minutes) || 30))),
            part: (parts.includes(x.part as DayPart) ? x.part : 'any') as DayPart,
          },
    )
    .map((x) => ({ ...x, title: x.title.trim().replace(/[.]+$/, '').slice(0, 60) }))
    .filter((x) => x.title && !exclude.some((e) => e.toLowerCase() === x.title.toLowerCase()))
    .slice(0, 3);
  return steps.length ? { steps, ai: true } : { steps: goalStepIdeas(goal, [...exclude, ...done], round), ai: false };
}

/** "Make it clear": a vague wish → a specific goal title, deadline, icon (and a why). Null when AI is off. */
export async function shapeGoal(text: string, why?: string): Promise<{ title: string; days: number; icon: GoalIcon; why?: string } | null> {
  if (!text.trim()) return null;
  const r = await call<{ title?: string; days?: number; icon?: string; why?: string }>('shape', { text, why, today: dayKey() });
  if (!r?.title) return null;
  const icon = (GOAL_ICONS as readonly string[]).includes(String(r.icon)) ? (r.icon as GoalIcon) : guessGoalIcon(r.title);
  const days = [7, 30, 91, 182, 365].includes(Number(r.days)) ? Number(r.days) : 30;
  return { title: r.title.trim().replace(/[.]+$/, '').slice(0, 60), days, icon, why: r.why?.trim().slice(0, 120) || undefined };
}

/** A short coach-style read of the week. */
export async function weekInsight(report: WeekReport, lines: string[]): Promise<string | null> {
  const r = await call<{ insight: string }>('week', {
    goals: goalSummary(useStore.getState().goals, report.end),
    rate: Math.round(report.rate * 100),
    planned: report.planned,
    done: report.done,
    onTime: report.onTime,
    rituals: report.rituals,
    avgMood: report.avgMood,
    slipping: report.slipping,
    days: report.days.map((d) => ({ day: d.day, planned: d.planned, done: d.done, mood: d.mood ?? null })),
    lines: lines.slice(0, 7),
  });
  return r?.insight ?? null;
}

/* ---------- offline fallback ---------- */

const pick = <T,>(arr: T[], seed: string) => arr[[...seed].reduce((a, c) => a + c.charCodeAt(0), 0) % arr.length];

function localReply({ name, mood, done, planned, tomorrow, entry }: ReplyInput) {
  const seed = entry + name;
  const progress =
    planned === 0
      ? ''
      : done === planned
        ? `All ${planned} done today, ${name}. That’s a CEO day. `
        : done === 0
          ? 'Nothing on the list moved today, and that’s okay. Tomorrow is already planned. '
          : `${done} of ${planned} done. Progress counts. `;
  const feel =
    mood <= 2
      ? pick(['It sounds like a heavy day. Thank you for still showing up here.', 'Rough days pass. You wrote anyway, and that matters.'], seed)
      : mood === 3
        ? pick(['A steady day. Steady days build big weeks.', 'Not every day has to shine. You kept the flame going.'], seed)
        : pick(['I love the energy in this one. Keep that glow!', 'Days like this are worth remembering. 🪔'], seed);
  const first = tomorrow[0];
  const question = first
    ? pick([`What will make “${first}” easier to start tomorrow?`, `How do you want to feel after “${first}”?`], seed)
    : pick(['What is one thing you want to feel tomorrow?', 'What would make tomorrow a good day?'], seed);
  return { reply: progress + feel, question };
}
