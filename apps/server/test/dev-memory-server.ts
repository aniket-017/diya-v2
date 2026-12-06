/** Dev helper: run the real API on an in-memory Postgres (no install needed). npx tsx test/dev-memory-server.ts */
import { PGlite } from '@electric-sql/pglite';
import { buildApp } from '../src/app.js';
import { migrate, type Db } from '../src/db.js';
import { parsePlanText } from '../../../packages/core/src/parse.ts';

const pg = new PGlite();
const db: Db = {
  query: async (sql, params) => ({ rows: (await pg.query(sql, params as unknown[])).rows as never[] }),
  exec: async (sql) => void (await pg.exec(sql)),
  close: () => pg.close(),
};
await migrate(db);
const app = await buildApp({
  db,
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
          : { insight: '(dev AI) Solid week. Mornings are your strongest. Plan the hard task before 11.' },
});
await app.listen({ port: Number(process.env.PORT ?? 8090), host: '127.0.0.1' });
