import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

import { buildApp } from '../src/app.js';
import { migrate, type Db } from '../src/db.js';
import type { PushMessage } from '../src/push.js';

/** Real Postgres (WASM, in memory): same SQL as production, no server needed. */
function pgliteDb(): Db {
  const pg = new PGlite();
  return {
    query: async (sql, params) => ({ rows: (await pg.query(sql, params as unknown[])).rows as never[] }),
    exec: async (sql) => {
      await pg.exec(sql);
    },
    close: () => pg.close(),
  };
}

const pushes: PushMessage[] = [];
let app: Awaited<ReturnType<typeof buildApp>>;
let db: Db;

const call = async (method: string, url: string, token?: string, payload?: unknown) => {
  const r = await app.inject({
    method: method as 'GET',
    url,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    payload: payload as never,
  });
  return { status: r.statusCode, body: r.body ? r.json() : null };
};

before(async () => {
  db = pgliteDb();
  await migrate(db);
  app = await buildApp({
    db,
    config: { JWT_SECRET: 'x'.repeat(40), CORS_ORIGINS: 'https://diya.app', PUBLIC_URL: 'https://diya.app', AI_DAILY_LIMIT: 2, NODE_ENV: 'test' },
    push: async (m) => {
      pushes.push(...m);
    },
    ai: async (action, payload) => (action === 'plan' ? { tasks: [{ title: 'Gym', startMinute: 420, durationMin: 60 }] } : { echo: payload }),
  });
});
after(async () => {
  await app.close();
  await db.close();
});

describe('Diya API', () => {
  let riya = '';
  let neha = '';

  it('health', async () => {
    const r = await call('GET', '/health');
    assert.equal(r.status, 200);
    assert.equal(r.body.ok, true);
  });

  it('CORS preflight allows the methods the web app uses', async () => {
    const r = await app.inject({
      method: 'OPTIONS',
      url: '/v1/lit-days/2026-12-06',
      headers: { origin: 'https://diya.app', 'access-control-request-method': 'PUT', 'access-control-request-headers': 'authorization,content-type' },
    });
    assert.equal(r.statusCode, 204);
    assert.match(String(r.headers['access-control-allow-methods']), /PUT/);
    assert.match(String(r.headers['access-control-allow-methods']), /DELETE/);
  });

  it('migrations are idempotent', async () => {
    assert.deepEqual(await migrate(db), []);
  });

  it('anonymous sign-in returns a working token', async () => {
    const a = await call('POST', '/v1/auth/anonymous', undefined, { name: 'Riya' });
    const b = await call('POST', '/v1/auth/anonymous', undefined, { name: 'Neha' });
    assert.equal(a.status, 200);
    riya = a.body.token;
    neha = b.body.token;
    const me = await call('GET', '/v1/me', riya);
    assert.equal(me.body.name, 'Riya');
  });

  it('rejects missing / bad tokens', async () => {
    assert.equal((await call('GET', '/v1/me')).status, 401);
    assert.equal((await call('GET', '/v1/me', 'nope')).status, 401);
  });

  it('validates input', async () => {
    assert.equal((await call('PUT', '/v1/lit-days/2026-13', riya, { mood: 4 })).status, 400);
    assert.equal((await call('PUT', '/v1/lit-days/2026-12-06', riya, { mood: 9 })).status, 400);
  });

  it('lit days upsert', async () => {
    assert.equal((await call('PUT', '/v1/lit-days/2026-12-05', riya, { mood: 4 })).status, 200);
    assert.equal((await call('PUT', '/v1/lit-days/2026-12-05', riya, { mood: 5 })).status, 200);
    const r = await db.query<{ mood: number }>("select mood from lit_days where day = '2026-12-05'");
    assert.equal(r.rows.length, 1);
    assert.equal(r.rows[0].mood, 5);
  });

  it('invite → accept → pair, with push to the inviter', async () => {
    await call('POST', '/v1/push-tokens', riya, { token: 'ExponentPushToken[riya-123456]' });
    const inv = await call('POST', '/v1/invites', riya, {});
    assert.match(inv.body.code, /^DIYA-[A-Z2-9]{4}$/);
    const again = await call('POST', '/v1/invites', riya, {});
    assert.equal(again.body.code, inv.body.code, 'reuses the open invite');

    assert.equal((await call('POST', '/v1/invites/accept', riya, { code: inv.body.code })).status, 400, 'own code');
    const acc = await call('POST', '/v1/invites/accept', neha, { code: inv.body.code.toLowerCase() });
    assert.equal(acc.status, 200);
    assert.equal(acc.body.friendName, 'Riya');
    assert.equal(pushes.at(-1)?.to, 'ExponentPushToken[riya-123456]');
    assert.equal((await call('POST', '/v1/invites/accept', neha, { code: inv.body.code })).status, 400, 'code used');
  });

  it('pair shows the friend’s lit days, never anything else', async () => {
    await call('PUT', '/v1/lit-days/2026-12-06', neha, { mood: 3 });
    const p = await call('GET', '/v1/pair', riya);
    assert.equal(p.body.pair.friend.name, 'Neha');
    assert.deepEqual(p.body.pair.friendDays, ['2026-12-06']);
  });

  it('nudge is rate-limited to 2 per day', async () => {
    assert.equal((await call('POST', '/v1/pair/nudge', neha)).body.ok, true);
    assert.equal((await call('POST', '/v1/pair/nudge', neha)).body.ok, true);
    assert.equal((await call('POST', '/v1/pair/nudge', neha)).body.reason, 'rate_limited');
  });

  it('one refill per week', async () => {
    const d = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    assert.equal((await call('POST', '/v1/pair/refill', riya, { day: d })).status, 200);
    assert.equal((await call('POST', '/v1/pair/refill', neha, { day: d })).status, 409);
    assert.equal((await call('POST', '/v1/pair/refill', riya, { day: '2020-01-01' })).status, 400);
  });

  it('AI proxy works and enforces the daily limit', async () => {
    const a = await call('POST', '/v1/ai', riya, { action: 'plan', payload: { text: 'gym at 7' } });
    assert.equal(a.body.tasks[0].title, 'Gym');
    assert.equal((await call('POST', '/v1/ai', riya, { action: 'tidy', payload: { text: 'x' } })).status, 200);
    assert.equal((await call('POST', '/v1/ai', riya, { action: 'tidy', payload: { text: 'x' } })).status, 429);
    assert.equal((await call('POST', '/v1/ai', riya, { action: 'hack', payload: {} })).status, 400);
    const stored = await db.query('select * from ai_usage');
    assert.ok(!JSON.stringify(stored.rows).includes('gym'), 'AI text is never stored');
  });

  it('deleting the account removes the pair and data', async () => {
    assert.equal((await call('DELETE', '/v1/me', neha)).status, 200);
    const p = await call('GET', '/v1/pair', riya);
    assert.equal(p.body.pair, null);
    const left = await db.query("select * from lit_days where day = '2026-12-06'");
    assert.equal(left.rows.length, 0);
  });
});
