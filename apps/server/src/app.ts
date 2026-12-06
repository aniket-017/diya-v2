import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import { z } from 'zod';

import type { AiAction, AiGenerate } from './ai.js';
import { makeAuth, requireUser } from './auth.js';
import type { Config } from './config.js';
import type { Db } from './db.js';
import type { SendPush } from './push.js';

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Name = z.string().trim().min(1).max(24);
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
const makeCode = () => 'DIYA-' + Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => ALPHABET[b % ALPHABET.length]).join('');

export interface Deps {
  db: Db;
  config: Pick<Config, 'JWT_SECRET' | 'CORS_ORIGINS' | 'PUBLIC_URL' | 'AI_DAILY_LIMIT' | 'NODE_ENV'>;
  ai?: AiGenerate; // undefined → AI disabled
  push: SendPush;
}

export async function buildApp({ db, config, ai, push }: Deps) {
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

  const myPairId = async (uid: string) =>
    (await db.query<{ pair_id: string }>('select pair_id from pair_members where user_id = $1', [uid])).rows[0]?.pair_id ?? null;
  const partnerOf = async (pairId: string, uid: string) =>
    (await db.query<{ user_id: string }>('select user_id from pair_members where pair_id = $1 and user_id <> $2', [pairId, uid])).rows[0]?.user_id ?? null;
  const tokensOf = async (uid: string) => (await db.query<{ token: string }>('select token from push_tokens where user_id = $1', [uid])).rows.map((r) => r.token);
  const nameOf = async (uid: string) => (await db.query<{ name: string }>('select name from users where id = $1', [uid])).rows[0]?.name ?? 'Friend';

  /* ---------- health ---------- */
  app.get('/health', async () => {
    await db.query('select 1');
    return { ok: true, ai: !!ai };
  });

  /* ---------- auth ---------- */
  app.post('/v1/auth/anonymous', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const body = z.object({ name: Name.optional() }).parse(req.body ?? {});
    const { rows } = await db.query<{ id: string }>('insert into users (name) values ($1) returning id', [body.name ?? 'Friend']);
    const id = rows[0].id;
    return { token: await auth.sign(id), user: { id, name: body.name ?? 'Friend' } };
  });

  app.post('/v1/auth/refresh', authed, async (req) => {
    await db.query('update users set last_seen = now() where id = $1', [req.userId]);
    return { token: await auth.sign(req.userId) };
  });

  /* ---------- me ---------- */
  app.get('/v1/me', authed, async (req, reply) => {
    const { rows } = await db.query<{ id: string; name: string }>('select id, name from users where id = $1', [req.userId]);
    if (!rows[0]) return reply.code(404).send({ error: 'not found' });
    return rows[0];
  });

  app.patch('/v1/me', authed, async (req) => {
    const { name } = z.object({ name: Name }).parse(req.body);
    await db.query('update users set name = $2 where id = $1', [req.userId, name]);
    return { ok: true };
  });

  /** Delete account and everything linked to it (store requirement). */
  app.delete('/v1/me', authed, async (req) => {
    await db.query('delete from users where id = $1', [req.userId]);
    return { ok: true };
  });

  /* ---------- lit days (the ONLY diary-related data on the server) ---------- */
  app.put('/v1/lit-days/:day', authed, async (req) => {
    const { day } = z.object({ day: Day }).parse(req.params);
    const { mood } = z.object({ mood: z.number().int().min(1).max(5).nullable().optional() }).parse(req.body ?? {});
    await db.query(
      `insert into lit_days (user_id, day, mood) values ($1, $2, $3)
       on conflict (user_id, day) do update set mood = excluded.mood`,
      [req.userId, day, mood ?? null],
    );
    return { ok: true };
  });

  /* ---------- buddy (optional) ---------- */
  app.get('/v1/pair', authed, async (req) => {
    const pairId = await myPairId(req.userId);
    if (!pairId) return { pair: null };
    const friendId = await partnerOf(pairId, req.userId);
    if (!friendId) return { pair: null };
    const days = await db.query<{ day: string }>(
      `select day from lit_days where user_id = $1 order by day desc limit 120`,
      [friendId],
    );
    const refills = await db.query<{ day: string }>('select day from refills where pair_id = $1 order by day', [pairId]);
    return {
      pair: {
        id: pairId,
        friend: { id: friendId, name: await nameOf(friendId) },
        friendDays: days.rows.map((r) => r.day).reverse(),
        refills: refills.rows.map((r) => r.day),
      },
    };
  });

  app.delete('/v1/pair', authed, async (req) => {
    const pairId = await myPairId(req.userId);
    if (pairId) await db.query('delete from pairs where id = $1', [pairId]);
    return { ok: true };
  });

  app.post('/v1/invites', authed, async (req) => {
    const { name } = z.object({ name: Name.optional() }).parse(req.body ?? {});
    if (name) await db.query('update users set name = $2 where id = $1', [req.userId, name]);
    const open = await db.query<{ code: string }>(
      'select code from invites where inviter = $1 and used_by is null and expires_at > now() limit 1',
      [req.userId],
    );
    let code = open.rows[0]?.code;
    for (let i = 0; !code && i < 5; i++) {
      const c = makeCode();
      const r = await db.query<{ code: string }>('insert into invites (code, inviter) values ($1, $2) on conflict do nothing returning code', [c, req.userId]);
      code = r.rows[0]?.code;
    }
    if (!code) throw Object.assign(new Error('could not create code'), { statusCode: 500 });
    return { code, url: `${config.PUBLIC_URL}/i/${code}` };
  });

  app.post('/v1/invites/accept', { ...authed, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const body = z.object({ code: z.string().trim().toUpperCase().max(16), name: Name.optional() }).parse(req.body);
    const inv = (
      await db.query<{ code: string; inviter: string; used_by: string | null; expired: boolean }>(
        'select code, inviter, used_by, expires_at < now() as expired from invites where code = $1',
        [body.code],
      )
    ).rows[0];
    if (!inv || inv.used_by || inv.expired) return reply.code(400).send({ error: 'invalid code' });
    if (inv.inviter === req.userId) return reply.code(400).send({ error: 'that is your own code' });
    const busy = await db.query('select 1 from pair_members where user_id = any($1::uuid[])', [[req.userId, inv.inviter]]);
    if (busy.rows.length) return reply.code(409).send({ error: 'one of you already has a buddy' });
    if (body.name) await db.query('update users set name = $2 where id = $1', [req.userId, body.name]);

    const pairId = (await db.query<{ id: string }>('insert into pairs default values returning id')).rows[0].id;
    await db.query('insert into pair_members (pair_id, user_id) values ($1, $2), ($1, $3)', [pairId, inv.inviter, req.userId]);
    await db.query('update invites set used_by = $2, used_at = now() where code = $1', [inv.code, req.userId]);

    const me = await nameOf(req.userId);
    const tokens = await tokensOf(inv.inviter);
    if (tokens.length) push(tokens.map((to) => ({ to, title: '🪔 Your buddy is here!', body: `${me} joined. Keep the diya lit together.` }))).catch(() => {});
    return { pairId, friendId: inv.inviter, friendName: await nameOf(inv.inviter) };
  });

  app.post('/v1/pair/nudge', authed, async (req, reply) => {
    const pairId = await myPairId(req.userId);
    if (!pairId) return reply.code(400).send({ error: 'no buddy' });
    const partner = await partnerOf(pairId, req.userId);
    if (!partner) return reply.code(400).send({ error: 'no buddy' });
    const recent = await db.query<{ n: string }>(
      `select count(*)::text as n from nudges where pair_id = $1 and from_user = $2 and created_at > now() - interval '24 hours'`,
      [pairId, req.userId],
    );
    if (Number(recent.rows[0].n) >= 2) return { ok: false, reason: 'rate_limited' };
    await db.query('insert into nudges (pair_id, from_user) values ($1, $2)', [pairId, req.userId]);
    const tokens = await tokensOf(partner);
    const me = await nameOf(req.userId);
    if (tokens.length)
      push(tokens.map((to) => ({ to, title: `🪔 ${me} lit their diya`, body: 'Your turn! One line keeps your flame alive.', data: { url: 'diya://ritual' } }))).catch(() => {});
    return { ok: true };
  });

  app.post('/v1/pair/refill', authed, async (req, reply) => {
    const { day } = z.object({ day: Day }).parse(req.body);
    const pairId = await myPairId(req.userId);
    if (!pairId) return reply.code(400).send({ error: 'no buddy' });
    const recentEnough = await db.query<{ ok: boolean }>(
      `select ($1::date between current_date - 3 and current_date + 1) as ok`,
      [day],
    );
    if (!recentEnough.rows[0].ok) return reply.code(400).send({ error: 'day out of range' });
    const used = await db.query(
      `select 1 from refills where pair_id = $1 and date_trunc('week', day::date) = date_trunc('week', $2::date)`,
      [pairId, day],
    );
    if (used.rows.length) return reply.code(409).send({ error: 'refill already used this week' });
    await db.query('insert into refills (pair_id, day, used_by) values ($1, $2, $3)', [pairId, day, req.userId]);
    return { ok: true };
  });

  /* ---------- push tokens ---------- */
  app.post('/v1/push-tokens', authed, async (req) => {
    const { token } = z.object({ token: z.string().min(10).max(200) }).parse(req.body);
    await db.query(
      `insert into push_tokens (token, user_id) values ($1, $2)
       on conflict (token) do update set user_id = excluded.user_id`,
      [token, req.userId],
    );
    return { ok: true };
  });

  /* ---------- AI assist ---------- */
  app.post('/v1/ai', { ...authed, config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    if (!ai) return reply.code(503).send({ error: 'AI is not configured' });
    const { action, payload } = z
      .object({ action: z.enum(['plan', 'tidy', 'reply', 'week']), payload: z.record(z.string(), z.unknown()).default({}) })
      .parse(req.body);
    const today = new Date().toISOString().slice(0, 10);
    const { rows } = await db.query<{ count: number }>(
      `insert into ai_usage (user_id, day, count) values ($1, $2, 1)
       on conflict (user_id, day) do update set count = ai_usage.count + 1 returning count`,
      [req.userId, today],
    );
    if (rows[0].count > config.AI_DAILY_LIMIT) return reply.code(429).send({ error: 'daily AI limit reached' });
    try {
      return await ai(action as AiAction, payload);
    } catch {
      return reply.code(502).send({ error: 'AI is busy, try again' });
    }
  });

  return app;
}
