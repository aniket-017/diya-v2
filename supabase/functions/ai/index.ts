import { admin, caller, cors, json } from '../_shared/client.ts';

/**
 * Diya AI assist → Gemini (generateContent with JSON-schema structured output).
 * Secrets: GEMINI_API_KEY (required), GEMINI_MODEL (optional, default gemini-3.8-flash).
 * Privacy: request text is processed in memory and never written to the database or logs.
 * Abuse guard: 80 AI calls per user per day.
 */

const MODEL = Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.8-flash';
const KEY = Deno.env.get('GEMINI_API_KEY');
const DAILY_LIMIT = 80;

const SYSTEM = `You are Lau, the warm little diya (clay lamp) inside the Diya app: a private nightly diary and next-day planner.
Voice: kind, short, real. Like a caring friend who is also a sharp coach. Never preachy, never clinical, no therapy-speak.
Mirror the user's language: if they write Hinglish or Hindi, answer the same way. Never invent facts about the user.
If the text suggests the person may hurt themselves or is in crisis, respond with care and suggest talking to someone they trust or a local helpline; do not give advice beyond that.`;

type Spec = { prompt: (p: any) => string; schema: Record<string, unknown> };

const SPECS: Record<string, Spec> = {
  plan: {
    prompt: (p) => `Turn this spoken plan for tomorrow into tasks.
Rules: one task per action; short clear titles (max 6 words, keep the user's language); times as minutes after midnight (e.g. 7 pm = 1140).
If no time is said, place tasks sensibly after ${p.dayStart ?? 540} without overlaps. "Morning"≈540, "afternoon"≈900, "evening"≈1080, "night"≈1260.
Hours 1–6 without am/pm usually mean pm. Default duration 60 (calls/quick things 30). Max 12 tasks. Order by start time.
Spoken plan: """${String(p.text).slice(0, 2000)}"""`,
    schema: {
      type: 'object',
      properties: {
        tasks: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              startMinute: { type: 'integer', minimum: 0, maximum: 1439 },
              durationMin: { type: 'integer', minimum: 10, maximum: 240 },
            },
            required: ['title', 'startMinute', 'durationMin'],
          },
        },
      },
      required: ['tasks'],
    },
  },
  tidy: {
    prompt: (p) => `This is a diary entry spoken aloud. Clean it into a natural first-person diary paragraph:
fix grammar and filler words, keep the user's own words, meaning and language (Hinglish stays Hinglish), do not add anything new, keep it about the same length or shorter.
Also rate the mood 1 (awful) to 5 (amazing).
Entry: """${String(p.text).slice(0, 3000)}"""`,
    schema: {
      type: 'object',
      properties: { text: { type: 'string' }, mood: { type: 'integer', minimum: 1, maximum: 5 } },
      required: ['text', 'mood'],
    },
  },
  reply: {
    prompt: (p) => `${p.name} just finished tonight's ritual.
Tonight's line (mood ${p.mood}/5): """${String(p.entry).slice(0, 1500)}"""
Today's plan: ${p.done} of ${p.planned} tasks done. Tomorrow's plan: ${(p.tomorrow ?? []).slice(0, 12).join('; ') || 'nothing yet'}.
Write "reply": 2 short sentences that respond to what they actually wrote (acknowledge, encourage; mention progress only if it helps).
Write "question": ONE gentle question they'll answer tomorrow night, connected to what they wrote or planned.`,
    schema: {
      type: 'object',
      properties: { reply: { type: 'string' }, question: { type: 'string' } },
      required: ['reply', 'question'],
    },
  },
  week: {
    prompt: (p) => `Weekly "CEO report" for a Diya user. Data: ${JSON.stringify(p).slice(0, 4000)}
Write "insight": 3 short sentences, like a supportive coach: one honest observation from the numbers, one pattern (days, moods or slipping tasks), one concrete suggestion for next week.`,
    schema: { type: 'object', properties: { insight: { type: 'string' } }, required: ['insight'] },
  },
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    if (!KEY) return json({ error: 'AI is not configured' }, 503);
    const user = await caller(req);
    const { action, payload } = await req.json();
    const spec = SPECS[action];
    if (!spec) return json({ error: 'unknown action' }, 400);

    // daily limit (counts only, never content)
    const db = admin();
    const today = new Date().toISOString().slice(0, 10);
    const { data: usage } = await db.from('ai_usage').select('count').eq('user_id', user.id).eq('day', today).maybeSingle();
    if ((usage?.count ?? 0) >= DAILY_LIMIT) return json({ error: 'daily AI limit reached' }, 429);
    await db.from('ai_usage').upsert({ user_id: user.id, day: today, count: (usage?.count ?? 0) + 1 });

    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: 'user', parts: [{ text: spec.prompt(payload ?? {}) }] }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: spec.schema, temperature: action === 'plan' ? 0.2 : 0.8 },
      }),
    });
    if (!res.ok) return json({ error: `model error ${res.status}` }, 502);
    const out = await res.json();
    const text = out?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
    return json(JSON.parse(text));
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
});
