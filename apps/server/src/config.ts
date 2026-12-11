import { z } from 'zod';

const Env = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(7412),
  HOST: z.string().default('0.0.0.0'),
  /** e.g. mongodb://localhost:27017 or mongodb+srv://user:pass@cluster.mongodb.net */
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  MONGODB_DB: z.string().default('diya'),
  /** at least 32 random characters: `openssl rand -base64 48` */
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  /** comma-separated web origins allowed to call the API (the app itself needs no CORS) */
  CORS_ORIGINS: z.string().default('https://diya.jasdigitaltechnologies.com'),
  PUBLIC_URL: z.string().default('https://diya.jasdigitaltechnologies.com'),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-3.8-flash'),
  AI_DAILY_LIMIT: z.coerce.number().default(80),
  /** folder with the website's static files (apps/frontend/public). Empty string disables the site. */
  FRONTEND_DIR: z.string().optional(),
  /** path to app-version.json (default: apps/server/app-version.json) */
  APP_VERSION_FILE: z.string().optional(),
});

export type Config = z.infer<typeof Env>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const r = Env.safeParse(env);
  if (!r.success) {
    const msg = r.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment:\n${msg}`);
  }
  return r.data;
}
