import { parsePlanText, type Mood, type ParsedTask, type WeekReport } from '@diya/core';

import { api } from './api';
import { useStore } from './store';

/**
 * AI assist. Runs through the Diya server (Supabase edge function `ai` → Gemini),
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

/** A short coach-style read of the week. */
export async function weekInsight(report: WeekReport, lines: string[]): Promise<string | null> {
  const r = await call<{ insight: string }>('week', {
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
