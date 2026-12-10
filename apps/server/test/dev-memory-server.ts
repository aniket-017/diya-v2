/** Dev helper: run the real API with an in-memory database (no MongoDB needed). npx tsx test/dev-memory-server.ts */
import { buildApp } from '../src/app.js';
import { memoryRepo } from '../src/repo.js';
import { parsePlanText } from '../../../packages/core/src/parse.ts';

const app = await buildApp({
  repo: memoryRepo(),
  config: { JWT_SECRET: 'dev-'.repeat(12), CORS_ORIGINS: 'http://127.0.0.1:8099,http://localhost:8081', PUBLIC_URL: 'http://localhost:3000', AI_DAILY_LIMIT: 80, NODE_ENV: 'development' },
  push: async (m) => console.log('push →', m.map((x) => x.title).join(' | ')),
  // fake AI so the flow can be tried without a Gemini key
  ai: async (action, p) =>
    action === 'plan'
      ? { tasks: parsePlanText(String(p.text ?? '')) }
      : action === 'reply'
        ? { reply: `(dev AI) Thanks for showing up tonight, ${p.name}.`, question: 'What made today worth it?' }
        : action === 'tidy'
          ? { text: String(p.text).trim(), mood: 4 }
          : action === 'suggest'
            ? {
                suggestions: ((p.goals as { id: string; title: string }[]) ?? []).slice(0, 2).map((g, i) => ({
                  title: `(dev AI) ${g.title}`.slice(0, 40),
                  startMinute: 1080 + i * 60,
                  durationMin: 30,
                  goalId: g.id,
                  reason: 'Keeps this goal moving',
                })),
              }
            : action === 'fix'
              ? { text: String(p.text ?? '') }
              : action === 'hear'
              ? { text: '(dev AI) Heard you: finished the proposal and went for a walk.' }
              : action === 'steps'
              ? { steps: ['(dev AI) Define the finish line', '(dev AI) 30 min first session', '(dev AI) Book a weekly check-in'] }
              : { insight: '(dev AI) Solid week. Mornings are your strongest. Plan the hard task before 11.' },
});
await app.listen({ port: Number(process.env.PORT ?? 7412), host: '127.0.0.1' });
