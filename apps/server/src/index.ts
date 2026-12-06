import { geminiGenerate } from './ai.js';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { migrate, pgDb } from './db.js';
import { expoPush } from './push.js';

const config = loadConfig();
const db = pgDb(config.DATABASE_URL, config.DB_SSL === 'true');

const applied = await migrate(db);
if (applied.length) console.log(`migrations applied: ${applied.join(', ')}`);

const app = await buildApp({
  db,
  config,
  ai: config.GEMINI_API_KEY ? geminiGenerate(config.GEMINI_API_KEY, config.GEMINI_MODEL) : undefined,
  push: expoPush,
});

const shutdown = async () => {
  await app.close();
  await db.close();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

await app.listen({ port: config.PORT, host: config.HOST });
