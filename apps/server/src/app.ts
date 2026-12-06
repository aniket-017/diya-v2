import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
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
  config: Pick<Config, 'JWT_SECRET' | 'CORS_ORIGINS' | 'PUBLIC_URL' | 'AI_DAILY_LIMIT' | 'NODE_ENV'>;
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

  await app.register(helmet);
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
      .object({ action: z.enum(['plan', 'tidy', 'reply', 'week']), payload: z.record(z.string(), z.unknown()).default({}) })
      .parse(req.body);
    const count = await repo.incAiUsage(req.userId, new Date().toISOString().slice(0, 10));
    if (count > config.AI_DAILY_LIMIT) return reply.code(429).send({ error: 'daily AI limit reached' });
    try {
      return await ai(action as AiAction, payload);
    } catch {
      return reply.code(502).send({ error: 'AI is busy, try again' });
    }
  });

  return app;
}
