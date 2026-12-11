/**
 * AI assist → Google Gemini (generateContent + JSON-schema structured output).
 * Request text is processed in memory and never written to the database or logs.
 */

export type AiAction = 'plan' | 'tidy' | 'reply' | 'week' | 'suggest' | 'steps' | 'fix' | 'hear' | 'shape';
export type AiGenerate = (action: AiAction, payload: Record<string, unknown>) => Promise<unknown>;

const SYSTEM = `You are Lau, the warm little diya (clay lamp) inside the Diya app: a private nightly diary and next-day planner.
Voice: kind, short, real. Like a caring friend who is also a sharp coach. Never preachy, never clinical, no therapy-speak.
Mirror the user's language: if they write Hinglish or Hindi, answer the same way. Never invent facts about the user.
If the text suggests the person may hurt themselves or is in crisis, respond with care and suggest talking to someone they trust or a local helpline; give no other advice.`;

type Spec = { prompt: (p: any) => string; schema: Record<string, unknown>; temperature: number };

export const SPECS: Record<AiAction, Spec> = {
  plan: {
    temperature: 0.2,
    prompt: (p) => `Turn this spoken plan into tasks.
Rules: one task per action; short clear titles (max 6 words, keep the user's language); times as minutes after midnight (7 pm = 1140).
If no time is said, place tasks sensibly after ${Number(p.dayStart) || 540} without overlaps. "Morning"≈540, "afternoon"≈900, "evening"≈1080, "night"≈1260.
Hours 1–6 without am/pm usually mean pm. "In the evening, X, Y" puts X and Y in the evening, one after another.
Respect said durations ("for 3 hours" = 180, "for 2 hour" = 120). Default duration 60 (calls/quick things 30). Max 12 tasks. Order by start time.
This text comes from speech recognition, so it can be messy: fix obvious mishearings from context ("job ping" → "Jogging", "jim" → "Gym"),
drop filler ("I want to", "there is a", "then"), merge repeated words, and write clean titles ("Meeting with boss", not "there is an meeting with my boss").
Spoken plan: """${String(p.text ?? '').slice(0, 2000)}"""`,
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
  fix: {
    temperature: 0.1,
    prompt: (p) => `This sentence came from phone speech recognition (language ${String(p.lang ?? 'en-IN').slice(0, 10)}) and may contain misheard words.
Fix ONLY clear recognition mistakes: words that sound alike but make no sense here, names, split or joined words, missing punctuation and capitals.
Keep the speaker's exact words, meaning, tone and language. Hinglish stays Hinglish in Latin letters. Never add, remove or rephrase anything else.
Words this person often uses: ${JSON.stringify((p.hints ?? []) as string[]).slice(0, 800)}
Context before it: """${String(p.before ?? '').slice(-300)}"""
Heard: """${String(p.text ?? '').slice(0, 800)}"""`,
    schema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
  },
  // Voice typing for phones without a speech service: the app sends a short recording (payload.audio, base64).
  hear: {
    temperature: 0,
    prompt: (p) => `Transcribe this voice note for the speaker's private diary or day plan, exactly as spoken.
Expected language: ${String(p.lang ?? 'en-IN').slice(0, 10)} (people often mix Hindi and English: write Hinglish in Latin letters, Hindi/Marathi etc. in their own script if spoken that way).
Add normal punctuation and capitals. Drop "um"/"uh". Do not summarise, translate, answer or add anything. If nothing is said, return an empty string.
Words this person often uses: ${JSON.stringify((p.hints ?? []) as string[]).slice(0, 800)}`,
    schema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
  },
  tidy: {
    temperature: 0.4,
    prompt: (p) => `This is a diary entry spoken aloud. Clean it into a natural first-person diary paragraph:
fix grammar and filler words, keep the user's own words, meaning and language (Hinglish stays Hinglish), add nothing new, same length or shorter.
Also rate the mood 1 (awful) to 5 (amazing).
Entry: """${String(p.text ?? '').slice(0, 3000)}"""`,
    schema: { type: 'object', properties: { text: { type: 'string' }, mood: { type: 'integer', minimum: 1, maximum: 5 } }, required: ['text', 'mood'] },
  },
  reply: {
    temperature: 0.8,
    prompt: (p) => `${String(p.name ?? 'The user').slice(0, 24)} just finished tonight's ritual.
Tonight's line (mood ${Number(p.mood) || 3}/5): """${String(p.entry ?? '').slice(0, 1500)}"""
Today's plan: ${Number(p.done) || 0} of ${Number(p.planned) || 0} tasks done. Tomorrow's plan: ${(Array.isArray(p.tomorrow) ? p.tomorrow : []).slice(0, 12).join('; ') || 'nothing yet'}.
Write "reply": 2 short sentences that respond to what they actually wrote (acknowledge, encourage; mention progress only if it helps).
Write "question": ONE gentle question they'll answer tomorrow night, connected to what they wrote or planned.`,
    schema: { type: 'object', properties: { reply: { type: 'string' }, question: { type: 'string' } }, required: ['reply', 'question'] },
  },
  week: {
    temperature: 0.7,
    prompt: (p) => `Weekly "CEO report" for a Diya user. Data: ${JSON.stringify(p).slice(0, 4000)}
Write "insight": 3 short sentences, like a supportive coach: one honest observation from the numbers, one pattern (days, moods or slipping tasks), one concrete suggestion for next week.
If goals are listed, connect the advice to them (name the goal that moved most, or the one that is slipping).`,
    schema: { type: 'object', properties: { insight: { type: 'string' } }, required: ['insight'] },
  },
  suggest: {
    temperature: 0.5,
    prompt: (p) => `The user is planning TOMORROW in the Diya app. Suggest up to 3 extra tasks they are likely to want.
Their goals (id, title, how it's going): ${JSON.stringify(p.goals ?? []).slice(0, 1500)}
Last 7 days of tasks (done or not; start/dur in minutes after midnight): ${JSON.stringify(p.recent ?? []).slice(0, 3500)}
Already planned for tomorrow: ${JSON.stringify(p.planned ?? []).slice(0, 1200)}
Tonight's diary line (mood ${p.mood ?? '?'}/5): """${String(p.entry ?? '').slice(0, 600)}"""
Rules: prefer goals with nothing planned or that are slipping; reuse the user's own task names and usual times when possible;
never duplicate or overlap already-planned tasks; small, doable tasks (15–90 min); if the mood is low, suggest lighter tasks.
Each suggestion: title (max 6 words, in the user's language), startMinute, durationMin, goalId (one of the goal ids, or "" if none),
reason (max 10 words, why; e.g. "10K goal hasn't moved in 4 days").`,
    schema: {
      type: 'object',
      properties: {
        suggestions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              startMinute: { type: 'integer', minimum: 300, maximum: 1380 },
              durationMin: { type: 'integer', minimum: 15, maximum: 180 },
              goalId: { type: 'string' },
              reason: { type: 'string' },
            },
            required: ['title', 'startMinute', 'durationMin', 'goalId', 'reason'],
          },
        },
      },
      required: ['suggestions'],
    },
  },
  steps: {
    temperature: 0.6,
    prompt: (p) => `Goal: """${String(p.goal ?? '').slice(0, 200)}""" (${p.horizon === 'short' ? 'short-term' : 'long-term'}${p.targetDay ? `, target date ${String(p.targetDay).slice(0, 10)}` : ''}).
${p.why ? `Why it matters to them: """${String(p.why).slice(0, 200)}"""\n` : ''}Already done towards it: ${JSON.stringify(p.done ?? []).slice(0, 800)}
Already suggested (don't repeat): ${JSON.stringify(p.exclude ?? []).slice(0, 600)}
Give 3 concrete next actions, easiest first, that move this goal forward this week. Each must fit one planned task of 10–90 minutes
and be specific and doable ("Run 3 km at easy pace", not "work on fitness"). Max 7 words each, in the language the goal is written in.
For each: minutes (realistic) and the best part of the day: morning, afternoon, evening or any.`,
    schema: {
      type: 'object',
      properties: {
        steps: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              minutes: { type: 'integer', minimum: 5, maximum: 180 },
              part: { type: 'string', enum: ['morning', 'afternoon', 'evening', 'any'] },
            },
            required: ['title', 'minutes', 'part'],
          },
        },
      },
      required: ['steps'],
    },
  },
  // "Make it clear": turn a vague wish into a goal you can track
  shape: {
    temperature: 0.4,
    prompt: (p) => `Someone wrote (maybe by voice, maybe messy) a goal: """${String(p.text ?? '').slice(0, 300)}"""
${p.why ? `Why: """${String(p.why).slice(0, 200)}"""\n` : ''}Today is ${String(p.today ?? '').slice(0, 10)}.
Rewrite it as one clear, specific, measurable goal title (max 7 words, same language, keep their numbers/currency, no full stop),
e.g. "get fit" → "Work out 3 times a week", "learn spanish" → "Hold a 5-minute Spanish chat".
Pick a realistic deadline in days from today (7, 30, 91, 182 or 365) and the best icon from:
target, run, strength, study, work, money, mind, heart, write, grow, talk, art.
Also one short, warm sentence about why it could matter (max 14 words), unless they already said why.`,
    schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        days: { type: 'integer', enum: [7, 30, 91, 182, 365] },
        icon: { type: 'string', enum: ['target', 'run', 'strength', 'study', 'work', 'money', 'mind', 'heart', 'write', 'grow', 'talk', 'art'] },
        why: { type: 'string' },
      },
      required: ['title', 'days', 'icon'],
    },
  },
};

export function geminiGenerate(apiKey: string, model: string): AiGenerate {
  return async (action, payload) => {
    const spec = SPECS[action];
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [
          {
            role: 'user',
            parts:
              typeof payload.audio === 'string'
                ? [{ inlineData: { mimeType: String(payload.mime), data: payload.audio } }, { text: spec.prompt(payload) }]
                : [{ text: spec.prompt(payload) }],
          },
        ],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: spec.schema, temperature: spec.temperature },
      }),
      signal: AbortSignal.timeout(action === 'hear' ? 40000 : 20000),
    });
    if (!res.ok) throw new Error(`model error ${res.status}`);
    const out = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = out.candidates?.[0]?.content?.parts?.map((x) => x.text ?? '').join('') ?? '';
    return JSON.parse(text);
  };
}
