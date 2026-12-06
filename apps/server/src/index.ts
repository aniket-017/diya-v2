import { geminiGenerate } from './ai.js';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { expoPush } from './push.js';
import { mongoRepo } from './repo-mongo.js';

const config = loadConfig();
const repo = await mongoRepo(config.MONGODB_URI, config.MONGODB_DB);
await repo.init(); // creates indexes (safe to run on every start)

const app = await buildApp({
  repo,
  config,
  ai: config.GEMINI_API_KEY ? geminiGenerate(config.GEMINI_API_KEY, config.GEMINI_MODEL) : undefined,
  push: expoPush,
});

const shutdown = async () => {
  await app.close();
  await repo.close();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

await app.listen({ port: config.PORT, host: config.HOST });
