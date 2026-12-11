import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

import type { AiAction, AiGenerate } from './ai.js';
import { makeAuth, requireUser } from './auth.js';
import type { Config } from './config.js';
import type { SendPush } from './push.js';
import { isoWeek, type Repo } from './repo.js';

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Name = z.string().trim().min(1).max(24);
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
const makeCode = () => 'DIYA-' + Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => ALPHABET[b % ALPHABET.length]).join('');
const INVITE_TTL_DAYS = 14;

export interface Deps {
  repo: Repo;
  config: Pick<Config, 'JWT_SECRET' | 'CORS_ORIGINS' | 'PUBLIC_URL' | 'AI_DAILY_LIMIT' | 'NODE_ENV' | 'FRONTEND_DIR'> & Partial<Pick<Config, 'APP_VERSION_FILE'>>;
  ai?: AiGenerate; // undefined → AI disabled
  push: SendPush;
}

export async function buildApp({ repo, config, ai, push }: Deps) {
  const app = Fastify({
    logger: config.NODE_ENV === 'test' ? false : { level: 'info', redact: ['req.headers.authorization'] },
    bodyLimit: 64 * 1024,
    trustProxy: true,
  });
  const auth = makeAuth(config.JWT_SECRET);
  const authed = { preHandler: requireUser(auth) };

  // Helmet's defaults include `upgrade-insecure-requests` + HSTS, which break CSS/JS/images
  // when the site is opened over plain HTTP (e.g. http://IP:7412). TLS/HSTS belong on the
  // reverse proxy (Caddy/nginx) in front of https://diya.jasdigitaltechnologies.com.
  await app.register(helmet, {
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        upgradeInsecureRequests: null,
      },
    },
    hsts: false,
    crossOriginEmbedderPolicy: false,
  });
  await app.register(cors, {
    origin: config.CORS_ORIGINS.split(',').map((s) => s.trim()),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    maxAge: 86400,
  });
  await app.register(rateLimit, { max: 120, timeWindow: '1 minute' });

  // zod errors → 400
  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof z.ZodError) return reply.code(400).send({ error: 'invalid input', issues: err.issues.map((i) => i.message) });
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    if (status >= 500) app.log.error(err);
    return reply.code(status).send({ error: status >= 500 ? 'server error' : (err as Error).message });
  });

  const partnerOf = (members: [string, string], uid: string) => members.find((m) => m !== uid) ?? null;
  const nameOf = async (uid: string) => (await repo.getUser(uid))?.name ?? 'Friend';

  /* ---------- health ---------- */
  app.get('/health', async () => {
    await repo.ping();
    return { ok: true, ai: !!ai };
  });

  /* ---------- auth ---------- */
  app.post('/v1/auth/anonymous', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const body = z.object({ name: Name.optional() }).parse(req.body ?? {});
    const user = await repo.createUser(body.name ?? 'Friend');
    return { token: await auth.sign(user.id), user };
  });

  app.post('/v1/auth/refresh', authed, async (req, reply) => {
    if (!(await repo.getUser(req.userId))) return reply.code(401).send({ error: 'unauthorized' });
    await repo.touch(req.userId);
    return { token: await auth.sign(req.userId) };
  });

  /* ---------- me ---------- */
  app.get('/v1/me', authed, async (req, reply) => {
    const u = await repo.getUser(req.userId);
    if (!u) return reply.code(404).send({ error: 'not found' });
    return u;
  });

  app.patch('/v1/me', authed, async (req) => {
    const { name } = z.object({ name: Name }).parse(req.body);
    await repo.setName(req.userId, name);
    return { ok: true };
  });

  /** Delete account and everything linked to it (store requirement). */
  app.delete('/v1/me', authed, async (req) => {
    await repo.deleteUser(req.userId);
    return { ok: true };
  });

  /* ---------- lit days (the ONLY diary-related data on the server) ---------- */
  app.put('/v1/lit-days/:day', authed, async (req) => {
    const { day } = z.object({ day: Day }).parse(req.params);
    const { mood } = z.object({ mood: z.number().int().min(1).max(5).nullable().optional() }).parse(req.body ?? {});
    await repo.upsertLitDay(req.userId, day, mood ?? null);
    return { ok: true };
  });

  /* ---------- buddy (optional) ---------- */
  app.get('/v1/pair', authed, async (req) => {
    const pair = await repo.pairOf(req.userId);
    const friendId = pair && partnerOf(pair.members, req.userId);
    if (!pair || !friendId) return { pair: null };
    const [days, refills, name] = await Promise.all([repo.litDays(friendId, 120), repo.refills(pair.id), nameOf(friendId)]);
    return { pair: { id: pair.id, friend: { id: friendId, name }, friendDays: days.map((d) => d.day), refills } };
  });

  app.delete('/v1/pair', authed, async (req) => {
    const pair = await repo.pairOf(req.userId);
    if (pair) await repo.deletePair(pair.id);
    return { ok: true };
  });

  app.post('/v1/invites', authed, async (req) => {
    const { name } = z.object({ name: Name.optional() }).parse(req.body ?? {});
    if (name) await repo.setName(req.userId, name);
    let code = await repo.openInviteOf(req.userId);
    for (let i = 0; !code && i < 5; i++) {
      const c = makeCode();
      if (await repo.createInvite(c, req.userId, INVITE_TTL_DAYS)) code = c;
    }
    if (!code) throw Object.assign(new Error('could not create code'), { statusCode: 500 });
    return { code, url: `${config.PUBLIC_URL}/i/${code}` };
  });

  app.post('/v1/invites/accept', { ...authed, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const body = z.object({ code: z.string().trim().toUpperCase().max(16), name: Name.optional() }).parse(req.body);
    const inv = await repo.getInvite(body.code);
    if (!inv || inv.usedBy || inv.expired) return reply.code(400).send({ error: 'invalid code' });
    if (inv.inviter === req.userId) return reply.code(400).send({ error: 'that is your own code' });
    if ((await repo.pairOf(req.userId)) || (await repo.pairOf(inv.inviter))) return reply.code(409).send({ error: 'one of you already has a buddy' });
    if (!(await repo.useInvite(inv.code, req.userId))) return reply.code(400).send({ error: 'invalid code' });
    const pair = await repo.createPair(inv.inviter, req.userId);
    if (!pair) {
      await repo.releaseInvite(inv.code);
      return reply.code(409).send({ error: 'one of you already has a buddy' });
    }
    if (body.name) await repo.setName(req.userId, body.name);

    const me = await nameOf(req.userId);
    const tokens = await repo.pushTokens(inv.inviter);
    if (tokens.length) push(tokens.map((to) => ({ to, title: '🪔 Your buddy is here!', body: `${me} joined. Keep the diya lit together.` }))).catch(() => {});
    return { pairId: pair.id, friendId: inv.inviter, friendName: await nameOf(inv.inviter) };
  });

  app.post('/v1/pair/nudge', authed, async (req, reply) => {
    const pair = await repo.pairOf(req.userId);
    const partner = pair && partnerOf(pair.members, req.userId);
    if (!pair || !partner) return reply.code(400).send({ error: 'no buddy' });
    if ((await repo.countNudges(pair.id, req.userId, Date.now() - 86400000)) >= 2) return { ok: false, reason: 'rate_limited' };
    await repo.addNudge(pair.id, req.userId);
    const [tokens, me] = await Promise.all([repo.pushTokens(partner), nameOf(req.userId)]);
    if (tokens.length)
      push(tokens.map((to) => ({ to, title: `🪔 ${me} lit their diya`, body: 'Your turn! One line keeps your flame alive.', data: { url: 'diya://ritual' } }))).catch(() => {});
    return { ok: true };
  });

  app.post('/v1/pair/refill', authed, async (req, reply) => {
    const { day } = z.object({ day: Day }).parse(req.body);
    const pair = await repo.pairOf(req.userId);
    if (!pair) return reply.code(400).send({ error: 'no buddy' });
    const t = Date.parse(`${day}T00:00:00Z`);
    const now = Date.now();
    if (Number.isNaN(t) || t < now - 4 * 86400000 || t > now + 2 * 86400000) return reply.code(400).send({ error: 'day out of range' });
    if (!(await repo.addRefill(pair.id, day, isoWeek(day), req.userId))) return reply.code(409).send({ error: 'refill already used this week' });
    return { ok: true };
  });

  /* ---------- push tokens ---------- */
  app.post('/v1/push-tokens', authed, async (req) => {
    const { token } = z.object({ token: z.string().min(10).max(200) }).parse(req.body);
    await repo.savePushToken(token, req.userId);
    return { ok: true };
  });

  /* ---------- AI assist ---------- */
  app.post('/v1/ai', { ...authed, config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    if (!ai) return reply.code(503).send({ error: 'AI is not configured' });
    const { action, payload } = z
      .object({ action: z.enum(['plan', 'tidy', 'reply', 'week', 'suggest', 'steps', 'fix', 'shape']), payload: z.record(z.string(), z.unknown()).default({}) })
      .parse(req.body);
    const count = await repo.incAiUsage(req.userId, new Date().toISOString().slice(0, 10));
    if (count > config.AI_DAILY_LIMIT) return reply.code(429).send({ error: 'daily AI limit reached' });
    try {
      return await ai(action as AiAction, payload);
    } catch {
      return reply.code(502).send({ error: 'AI is busy, try again' });
    }
  });

  /**
   * Voice typing fallback: phones with no speech-recognition service send a short recording (≤ 2 min, base64).
   * Transcribed in memory by Gemini; the audio is never stored or logged.
   */
  app.post('/v1/hear', { ...authed, bodyLimit: 4 * 1024 * 1024, config: { rateLimit: { max: 12, timeWindow: '1 minute' } } }, async (req, reply) => {
    if (!ai) return reply.code(503).send({ error: 'AI is not configured' });
    const body = z
      .object({
        audio: z.string().min(200).max(3_500_000).regex(/^[A-Za-z0-9+/=]+$/),
        mime: z.enum(['audio/aac', 'audio/mp4', 'audio/m4a', 'audio/mpeg', 'audio/wav', 'audio/webm', 'audio/ogg', 'audio/3gpp']),
        lang: z.string().max(12).default('en-IN'),
        hints: z.array(z.string().max(60)).max(90).default([]),
      })
      .parse(req.body);
    const count = await repo.incAiUsage(req.userId, new Date().toISOString().slice(0, 10));
    if (count > config.AI_DAILY_LIMIT) return reply.code(429).send({ error: 'daily AI limit reached' });
    try {
      const r = (await ai('hear', body)) as { text?: string };
      return { text: String(r?.text ?? '').trim() };
    } catch {
      return reply.code(502).send({ error: 'Could not hear that, try again' });
    }
  });

  /* ---------- website support & invite preview (used by apps/frontend) ---------- */
  /**
   * Latest app version (from app-version.json, re-read every minute: no restart needed).
   * The app compares it with its own build number and shows an "Update" popup.
   */
  let versionCache: { at: number; body: unknown } | null = null;
  app.get('/v1/app/version', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (_req, reply) => {
    if (!versionCache || Date.now() - versionCache.at > 60_000) {
      let body: unknown = { android: null, ios: null };
      try {
        const file = config.APP_VERSION_FILE || fileURLToPath(new URL('../app-version.json', import.meta.url));
        const j = JSON.parse(await readFile(file, 'utf8'));
        const clean = (x: any) =>
          x && Number.isFinite(Number(x.latestBuild))
            ? {
                latestVersion: String(x.latestVersion ?? ''),
                latestBuild: Number(x.latestBuild),
                minBuild: Number(x.minBuild ?? 0),
                storeUrl: String(x.storeUrl ?? ''),
                notes: Array.isArray(x.notes) ? x.notes.map(String).slice(0, 6) : [],
              }
            : null;
        body = { android: clean(j.android), ios: clean(j.ios) };
      } catch {
        // no file / bad JSON → nothing to announce
      }
      versionCache = { at: Date.now(), body };
    }
    return reply.header('Cache-Control', 'public, max-age=300').send(versionCache.body);
  });

  app.get('/v1/invites/:code/preview', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req) => {
    const { code } = z.object({ code: z.string().trim().toUpperCase().max(16) }).parse(req.params);
    const inv = await repo.getInvite(code);
    if (!inv || inv.usedBy || inv.expired) return { valid: false, inviterName: null };
    return { valid: true, inviterName: await nameOf(inv.inviter) };
  });

  app.post('/v1/requests', { config: { rateLimit: { max: 5, timeWindow: '10 minutes' } } }, async (req) => {
    const body = z
      .object({
        type: z.enum(['delete', 'support']),
        email: z.string().trim().toLowerCase().email().max(200),
        accountId: z.string().trim().max(64).optional(),
        message: z.string().trim().max(2000).optional(),
      })
      .refine((b) => b.type === 'delete' || !!b.message, { message: 'message is required' })
      .parse(req.body);
    const ref = await repo.addRequest({ type: body.type, email: body.email, accountId: body.accountId || null, message: body.message || null });
    app.log.info({ ref, type: body.type }, 'website request');
    return { ok: true, ref };
  });

  /* ---------- website: static files from apps/frontend/public ---------- */
  const siteDir = frontendDir(config.FRONTEND_DIR);
  if (siteDir) {
    const noCache = 'public, max-age=0, must-revalidate';
    await app.register(fastifyStatic, {
      root: siteDir,
      prefix: '/',
      index: ['index.html'],
      extensions: ['html'], // /privacy → privacy.html
      redirect: false,
      setHeaders: (res, path) => {
        res.header('Cache-Control', path.endsWith('.html') ? noCache : path.includes('/assets/') ? 'public, max-age=604800' : 'public, max-age=3600');
      },
    });
    // dotfile folders are never served by the static handler, so expose exactly these two (Android / iOS app links)
    for (const f of ['assetlinks.json', 'apple-app-site-association']) {
      const file = join(siteDir, '.well-known', f);
      if (!existsSync(file)) continue;
      const body = readFileSync(file);
      app.get(`/.well-known/${f}`, async (_req, reply) => reply.type('application/json').header('Cache-Control', 'public, max-age=3600').send(body));
    }
    app.get('/i/:code', async (_req, reply) => reply.header('Cache-Control', noCache).sendFile('invite.html'));

    app.setNotFoundHandler((req, reply) => {
      const wantsHtml = req.method === 'GET' && !req.url.startsWith('/v1/') && (req.headers.accept ?? '').includes('text/html');
      if (wantsHtml) return reply.code(404).type('text/html').header('Cache-Control', noCache).sendFile('404.html');
      return reply.code(404).send({ error: 'not found' });
    });
  } else {
    app.log.warn('website folder not found, serving the API only');
  }

  return app;
}

/** FRONTEND_DIR, or apps/frontend/public next to this server (works from src/ and dist/). '' disables. */
function frontendDir(configured?: string): string | null {
  if (configured === '') return null;
  const here = dirname(fileURLToPath(import.meta.url));
  const dir = configured ? resolve(configured) : join(here, '..', '..', 'frontend', 'public');
  return existsSync(join(dir, 'index.html')) ? dir : null;
}
