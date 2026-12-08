import { MongoClient, MongoServerError, type Db } from 'mongodb';

import { makeRef, type Pair, type Repo, type SiteRequest } from './repo.js';

/**
 * MongoDB implementation (MongoDB 6+ / Atlas).
 * Collections and the rules their indexes enforce:
 *   users        { _id: uuid, name, createdAt, lastSeen }
 *   litDays      { _id: "user|day", userId, day "YYYY-MM-DD", mood, createdAt }    idx userId+day
 *   pairs        { _id: uuid, members: [a, b], createdAt }                          UNIQUE members → one buddy per user
 *   invites      { _id: code, inviter, usedBy, createdAt, expiresAt }               TTL: removed 30 days after expiry
 *   refills      { _id: "pair|isoWeek", pairId, day, usedBy, createdAt }           _id → one refill per pair per week
 *   pushTokens   { _id: token, userId }
 *   nudges       { pairId, fromUser, createdAt }                                     TTL 2 days
 *   aiUsage      { _id: "user|day", count, createdAt }                               TTL 3 days (counts only, never text)
 *   requests     { _id: ref, type, email, accountId, message, createdAt }            TTL 365 days (website support/deletion forms)
 */

type UserDoc = { _id: string; name: string; createdAt: Date; lastSeen: Date };
type LitDoc = { _id: string; userId: string; day: string; mood: number | null; createdAt: Date };
type PairDoc = { _id: string; members: [string, string]; createdAt: Date };
type InviteDoc = { _id: string; inviter: string; usedBy: string | null; createdAt: Date; expiresAt: Date };
type RefillDoc = { _id: string; pairId: string; day: string; usedBy: string; createdAt: Date };
type TokenDoc = { _id: string; userId: string; createdAt: Date };
type NudgeDoc = { pairId: string; fromUser: string; createdAt: Date };
type AiDoc = { _id: string; count: number; createdAt: Date };
type RequestDoc = SiteRequest & { _id: string; createdAt: Date };

const isDup = (e: unknown) => e instanceof MongoServerError && e.code === 11000;

export async function mongoRepo(uri: string, dbName = 'diya'): Promise<Repo> {
  const client = new MongoClient(uri, { maxPoolSize: 20, serverSelectionTimeoutMS: 10000 });
  await client.connect();
  const db: Db = client.db(dbName);

  const users = db.collection<UserDoc>('users');
  const litDays = db.collection<LitDoc>('litDays');
  const pairs = db.collection<PairDoc>('pairs');
  const invites = db.collection<InviteDoc>('invites');
  const refills = db.collection<RefillDoc>('refills');
  const tokens = db.collection<TokenDoc>('pushTokens');
  const nudges = db.collection<NudgeDoc>('nudges');
  const aiUsage = db.collection<AiDoc>('aiUsage');
  const requests = db.collection<RequestDoc>('requests');

  const toPair = (p: PairDoc | null): Pair | null => (p ? { id: p._id, members: p.members } : null);
  const deletePair = async (pairId: string) => {
    await Promise.all([pairs.deleteOne({ _id: pairId }), refills.deleteMany({ pairId }), nudges.deleteMany({ pairId })]);
  };

  return {
    async init() {
      await Promise.all([
        litDays.createIndex({ userId: 1, day: -1 }),
        pairs.createIndex({ members: 1 }, { unique: true }),
        invites.createIndex({ inviter: 1 }),
        invites.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 30 * 86400 }),
        refills.createIndex({ pairId: 1 }),
        tokens.createIndex({ userId: 1 }),
        nudges.createIndex({ pairId: 1, fromUser: 1, createdAt: -1 }),
        nudges.createIndex({ createdAt: 1 }, { expireAfterSeconds: 2 * 86400 }),
        aiUsage.createIndex({ createdAt: 1 }, { expireAfterSeconds: 3 * 86400 }),
        requests.createIndex({ createdAt: 1 }, { expireAfterSeconds: 365 * 86400 }),
      ]);
    },
    async ping() {
      await db.command({ ping: 1 });
    },
    close: () => client.close(),

    async createUser(name) {
      const id = crypto.randomUUID();
      const now = new Date();
      await users.insertOne({ _id: id, name, createdAt: now, lastSeen: now });
      return { id, name };
    },
    async getUser(id) {
      const u = await users.findOne({ _id: id });
      return u ? { id: u._id, name: u.name } : null;
    },
    async setName(id, name) {
      await users.updateOne({ _id: id }, { $set: { name } });
    },
    async touch(id) {
      await users.updateOne({ _id: id }, { $set: { lastSeen: new Date() } });
    },
    async deleteUser(id) {
      const p = await pairs.findOne({ members: id });
      await Promise.all([
        users.deleteOne({ _id: id }),
        litDays.deleteMany({ userId: id }),
        tokens.deleteMany({ userId: id }),
        invites.deleteMany({ inviter: id }),
        p ? deletePair(p._id) : Promise.resolve(),
      ]);
    },

    async upsertLitDay(userId, day, mood) {
      await litDays.updateOne(
        { _id: `${userId}|${day}` },
        { $set: { mood }, $setOnInsert: { userId, day, createdAt: new Date() } },
        { upsert: true },
      );
    },
    async litDays(userId, limit) {
      const docs = await litDays.find({ userId }, { projection: { day: 1, mood: 1 } }).sort({ day: -1 }).limit(limit).toArray();
      return docs.reverse().map((d) => ({ day: d.day, mood: d.mood ?? null }));
    },

    pairOf: async (userId) => toPair(await pairs.findOne({ members: userId })),
    async createPair(a, b) {
      const doc: PairDoc = { _id: crypto.randomUUID(), members: [a, b], createdAt: new Date() };
      try {
        await pairs.insertOne(doc);
        return toPair(doc);
      } catch (e) {
        if (isDup(e)) return null; // one of them already has a buddy
        throw e;
      }
    },
    deletePair,

    async openInviteOf(userId) {
      const i = await invites.findOne({ inviter: userId, usedBy: null, expiresAt: { $gt: new Date() } });
      return i?._id ?? null;
    },
    async createInvite(code, inviter, ttlDays) {
      const now = new Date();
      try {
        await invites.insertOne({ _id: code, inviter, usedBy: null, createdAt: now, expiresAt: new Date(now.getTime() + ttlDays * 86400000) });
        return true;
      } catch (e) {
        if (isDup(e)) return false;
        throw e;
      }
    },
    async getInvite(code) {
      const i = await invites.findOne({ _id: code });
      return i ? { code: i._id, inviter: i.inviter, usedBy: i.usedBy, expired: i.expiresAt < new Date() } : null;
    },
    async useInvite(code, userId) {
      const r = await invites.updateOne({ _id: code, usedBy: null }, { $set: { usedBy: userId } });
      return r.modifiedCount === 1;
    },
    async releaseInvite(code) {
      await invites.updateOne({ _id: code }, { $set: { usedBy: null } });
    },

    async refills(pairId) {
      const docs = await refills.find({ pairId }).sort({ day: 1 }).toArray();
      return docs.map((d) => d.day);
    },
    async addRefill(pairId, day, week, userId) {
      try {
        await refills.insertOne({ _id: `${pairId}|${week}`, pairId, day, usedBy: userId, createdAt: new Date() });
        return true;
      } catch (e) {
        if (isDup(e)) return false;
        throw e;
      }
    },

    countNudges: (pairId, fromUser, sinceMs) => nudges.countDocuments({ pairId, fromUser, createdAt: { $gt: new Date(sinceMs) } }),
    async addNudge(pairId, fromUser) {
      await nudges.insertOne({ pairId, fromUser, createdAt: new Date() });
    },

    async pushTokens(userId) {
      const docs = await tokens.find({ userId }).toArray();
      return docs.map((d) => d._id);
    },
    async savePushToken(token, userId) {
      await tokens.updateOne({ _id: token }, { $set: { userId }, $setOnInsert: { createdAt: new Date() } }, { upsert: true });
    },

    async incAiUsage(userId, day) {
      const r = await aiUsage.findOneAndUpdate(
        { _id: `${userId}|${day}` },
        { $inc: { count: 1 }, $setOnInsert: { createdAt: new Date() } },
        { upsert: true, returnDocument: 'after' },
      );
      return r?.count ?? 1;
    },

    async addRequest(r) {
      for (let i = 0; i < 5; i++) {
        const ref = makeRef();
        try {
          await requests.insertOne({ _id: ref, ...r, createdAt: new Date() });
          return ref;
        } catch (e) {
          if (!isDup(e)) throw e;
        }
      }
      throw new Error('could not create request ref');
    },
  };
}
