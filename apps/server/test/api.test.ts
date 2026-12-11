import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { buildApp } from '../src/app.js';
import type { PushMessage } from '../src/push.js';
import { isoWeek, memoryRepo, type Repo } from '../src/repo.js';
import { mongoRepo } from '../src/repo-mongo.js';

/**
 * Same suite, two databases:
 *   npm test -w server                                         → in-memory repo
 *   TEST_MONGODB_URI=mongodb://localhost:27017 npm test -w server → real MongoDB (uses a throwaway db)
 */
const MONGO = process.env.TEST_MONGODB_URI;
const pushes: PushMessage[] = [];
let app: Awaited<ReturnType<typeof buildApp>>;
let repo: Repo;
let dbName = '';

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
  if (MONGO) {
    dbName = `diya_test_${Date.now()}`;
    repo = await mongoRepo(MONGO, dbName);
  } else repo = memoryRepo();
  await repo.init();
  app = await buildApp({
    repo,
    config: { JWT_SECRET: 'x'.repeat(40), CORS_ORIGINS: 'https://diya.jasdigitaltechnologies.com', PUBLIC_URL: 'https://diya.jasdigitaltechnologies.com', AI_DAILY_LIMIT: 2, NODE_ENV: 'test' },
    push: async (m) => {
      pushes.push(...m);
    },
    ai: async (action, payload) => (action === 'plan' ? { tasks: [{ title: 'Gym', startMinute: 420, durationMin: 60 }] } : { echo: payload }),
  });
});

after(async () => {
  await app.close();
  if (MONGO) {
    const { MongoClient } = await import('mongodb');
    const c = await MongoClient.connect(MONGO);
    await c.db(dbName).dropDatabase();
    await c.close();
  }
  await repo.close();
});

describe(`Diya API (${MONGO ? 'MongoDB' : 'in-memory repo'})`, () => {
  let riya = '';
  let neha = '';
  let riyaId = '';
  let nehaId = '';

  it('health', async () => {
    const r = await call('GET', '/health');
    assert.equal(r.status, 200);
    assert.equal(r.body.ok, true);
  });

  it('CORS preflight allows the methods the web app uses', async () => {
    const r = await app.inject({
      method: 'OPTIONS',
      url: '/v1/lit-days/2026-12-06',
      headers: { origin: 'https://diya.jasdigitaltechnologies.com', 'access-control-request-method': 'PUT', 'access-control-request-headers': 'authorization,content-type' },
    });
    assert.equal(r.statusCode, 204);
    assert.match(String(r.headers['access-control-allow-methods']), /PUT/);
    assert.match(String(r.headers['access-control-allow-methods']), /DELETE/);
  });

  it('isoWeek', () => {
    assert.equal(isoWeek('2026-12-07'), '2026-W50'); // Monday
    assert.equal(isoWeek('2026-12-13'), '2026-W50'); // Sunday, same week
    assert.equal(isoWeek('2027-01-01'), '2026-W53');
  });

  it('anonymous sign-in returns a working token', async () => {
    const a = await call('POST', '/v1/auth/anonymous', undefined, { name: 'Riya' });
    const b = await call('POST', '/v1/auth/anonymous', undefined, { name: 'Neha' });
    assert.equal(a.status, 200);
    riya = a.body.token;
    neha = b.body.token;
    riyaId = a.body.user.id;
    nehaId = b.body.user.id;
    const me = await call('GET', '/v1/me', riya);
    assert.equal(me.body.name, 'Riya');
    assert.equal((await call('POST', '/v1/auth/refresh', riya)).status, 200);
  });

  it('rejects missing / bad tokens', async () => {
    assert.equal((await call('GET', '/v1/me')).status, 401);
    assert.equal((await call('GET', '/v1/me', 'nope')).status, 401);
  });

  it('validates input', async () => {
    assert.equal((await call('PUT', '/v1/lit-days/2026-13', riya, { mood: 4 })).status, 400);
    assert.equal((await call('PUT', '/v1/lit-days/2026-12-06', riya, { mood: 9 })).status, 400);
    assert.equal((await call('PATCH', '/v1/me', riya, { name: '' })).status, 400);
  });

  it('lit days upsert (one per day, mood updates)', async () => {
    assert.equal((await call('PUT', '/v1/lit-days/2026-12-05', riya, { mood: 4 })).status, 200);
    assert.equal((await call('PUT', '/v1/lit-days/2026-12-05', riya, { mood: 5 })).status, 200);
    assert.deepEqual(await repo.litDays(riyaId, 10), [{ day: '2026-12-05', mood: 5 }]);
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

  it('a user can only have one buddy', async () => {
    const c = await call('POST', '/v1/auth/anonymous', undefined, { name: 'Kabir' });
    const inv = await call('POST', '/v1/invites', c.body.token, {});
    assert.equal((await call('POST', '/v1/invites/accept', neha, { code: inv.body.code })).status, 409);
    assert.equal(await repo.createPair(riyaId, c.body.user.id), null, 'database refuses a second pair');
  });

  it('pair shows the friend’s lit days, never anything else', async () => {
    await call('PUT', '/v1/lit-days/2026-12-06', neha, { mood: 3 });
    const p = await call('GET', '/v1/pair', riya);
    assert.equal(p.body.pair.friend.name, 'Neha');
    assert.deepEqual(p.body.pair.friendDays, ['2026-12-06']);
    assert.deepEqual(Object.keys(p.body.pair).sort(), ['friend', 'friendDays', 'id', 'refills']);
  });

  it('nudge is limited to 2 per day', async () => {
    assert.equal((await call('POST', '/v1/pair/nudge', neha)).body.ok, true);
    assert.equal((await call('POST', '/v1/pair/nudge', neha)).body.ok, true);
    assert.equal((await call('POST', '/v1/pair/nudge', neha)).body.reason, 'rate_limited');
  });

  it('one refill per pair per week', async () => {
    const d = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    assert.equal((await call('POST', '/v1/pair/refill', riya, { day: d })).status, 200);
    assert.equal((await call('POST', '/v1/pair/refill', neha, { day: d })).status, 409);
    assert.equal((await call('POST', '/v1/pair/refill', riya, { day: '2020-01-01' })).status, 400);
    const p = await call('GET', '/v1/pair', neha);
    assert.deepEqual(p.body.pair.refills, [d]);
  });

  it('AI proxy works and enforces the daily limit', async () => {
    const a = await call('POST', '/v1/ai', riya, { action: 'plan', payload: { text: 'gym at 7' } });
    assert.equal(a.body.tasks[0].title, 'Gym');
    assert.equal((await call('POST', '/v1/ai', riya, { action: 'tidy', payload: { text: 'x' } })).status, 200);
    assert.equal((await call('POST', '/v1/ai', riya, { action: 'tidy', payload: { text: 'x' } })).status, 429);
    assert.equal((await call('POST', '/v1/ai', riya, { action: 'hack', payload: {} })).status, 400);
  });

  it('AI accepts the goal actions (suggest, steps) and builds their prompts', async () => {
    assert.equal((await call('POST', '/v1/ai', neha, { action: 'suggest', payload: { goals: [{ id: 'g1', title: 'Run a 10K' }], recent: [], planned: [] } })).status, 200);
    assert.equal((await call('POST', '/v1/ai', neha, { action: 'steps', payload: { goal: 'Run a 10K', horizon: 'long' } })).status, 200);
    const { SPECS } = await import('../src/ai.js');
    assert.match(SPECS.suggest.prompt({ goals: [{ id: 'g1', title: 'Run a 10K' }], entry: 'tired', mood: 2 }), /Run a 10K[\s\S]*tired/);
    assert.match(SPECS.steps.prompt({ goal: 'Learn Spanish', horizon: 'short', targetDay: '2027-01-31' }), /short-term, target date 2027-01-31/);
    assert.match(SPECS.week.prompt({ goals: [] }), /goals/);
  });

  it('deleting the account removes the pair and data', async () => {
    assert.equal((await call('DELETE', '/v1/me', neha)).status, 200);
    assert.equal((await call('GET', '/v1/pair', riya)).body.pair, null);
    assert.deepEqual(await repo.litDays(nehaId, 10), []);
    assert.equal(await repo.getUser(nehaId), null);
  });
});

describe('Website (apps/frontend served by the API)', () => {
  const get = (url: string, accept = 'text/html') => app.inject({ method: 'GET', url, headers: { accept } });

  it('serves the landing page and clean URLs', async () => {
    const home = await get('/');
    assert.equal(home.statusCode, 200);
    assert.match(home.headers['content-type'] as string, /text\/html/);
    assert.match(home.body, /light your diya/);
    for (const page of ['/privacy', '/terms', '/support', '/delete-account']) {
      const r = await get(page);
      assert.equal(r.statusCode, 200, page);
      assert.match(r.body, /<h1>/, page);
    }
    assert.equal((await get('/assets/css/site.css', '*/*')).statusCode, 200);
    assert.match((await get('/privacy')).headers['content-security-policy'] as string, /default-src 'self'/);
  });

  it('serves invite links, app-link files and a 404 page', async () => {
    const inv = await get('/i/DIYA-ABCD');
    assert.equal(inv.statusCode, 200);
    assert.match(inv.body, /data-invite/);
    const aasa = await get('/.well-known/apple-app-site-association', '*/*');
    assert.equal(aasa.statusCode, 200);
    assert.match(aasa.headers['content-type'] as string, /application\/json/);
    assert.equal((await get('/.well-known/assetlinks.json', '*/*')).statusCode, 200);
    const nf = await get('/nope');
    assert.equal(nf.statusCode, 404);
    assert.match(nf.body, /went out/);
    const api404 = await get('/v1/nope', 'application/json');
    assert.equal(api404.statusCode, 404);
    assert.equal(api404.json().error, 'not found');
  });

  it('invite preview shows only validity and the inviter name', async () => {
    const r = await call('POST', '/v1/auth/anonymous', undefined, { name: 'Asha' });
    const code = (await call('POST', '/v1/invites', r.body.token)).body.code;
    assert.deepEqual((await call('GET', `/v1/invites/${code}/preview`)).body, { valid: true, inviterName: 'Asha' });
    assert.deepEqual((await call('GET', '/v1/invites/DIYA-ZZZZ/preview')).body, { valid: false, inviterName: null });
  });

  it('accepts support and deletion requests, validates input', async () => {
    const d = await call('POST', '/v1/requests', undefined, { type: 'delete', email: 'a@b.co', accountId: 'abc' });
    assert.equal(d.status, 200);
    assert.match(d.body.ref, /^R-[A-Z2-9]{6}$/);
    assert.equal((await call('POST', '/v1/requests', undefined, { type: 'support', email: 'a@b.co' })).status, 400);
    assert.equal((await call('POST', '/v1/requests', undefined, { type: 'delete', email: 'not-an-email' })).status, 400);
    assert.equal((await call('POST', '/v1/requests', undefined, { type: 'support', email: 'a@b.co', message: 'Lock not working' })).status, 200);
  });

  it('transcribes a short recording for phones without a speech service', async () => {
    const r = await call('POST', '/v1/auth/anonymous', undefined, { name: 'Asha' });
    const audio = Buffer.alloc(600, 7).toString('base64');
    const ok = await call('POST', '/v1/hear', r.body.token, { audio, mime: 'audio/aac', lang: 'en-IN' });
    assert.equal(ok.status, 200);
    assert.equal(typeof ok.body.text, 'string');
    assert.equal((await call('POST', '/v1/hear', r.body.token, { audio, mime: 'text/html' })).status, 400);
    assert.equal((await call('POST', '/v1/hear', undefined, { audio, mime: 'audio/aac' })).status, 401);
  });

  it('tells the app the latest version (from app-version.json)', async () => {
    const r = await call('GET', '/v1/app/version');
    assert.equal(r.status, 200);
    assert.equal(typeof r.body.android.latestBuild, 'number');
    assert.ok(Array.isArray(r.body.android.notes));
  });
});
