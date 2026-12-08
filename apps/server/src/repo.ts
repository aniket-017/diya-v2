/**
 * Data access for the Diya API. Routes talk only to this interface, so the database
 * can be swapped. Production: MongoRepo (repo-mongo.ts). Tests / quick dev: MemoryRepo.
 *
 * Privacy rule: no diary text or plans ever reach these collections, only
 * "who lit which day" (+ optional mood), buddy links, push tokens and counters.
 */

export interface User {
  id: string;
  name: string;
}
export interface Pair {
  id: string;
  members: [string, string];
}
export interface Invite {
  code: string;
  inviter: string;
  usedBy: string | null;
  expired: boolean;
}

export interface SiteRequest {
  type: 'delete' | 'support';
  email: string;
  accountId: string | null;
  message: string | null;
}

export interface Repo {
  init(): Promise<void>; // create indexes etc.
  ping(): Promise<void>;
  close(): Promise<void>;

  createUser(name: string): Promise<User>;
  getUser(id: string): Promise<User | null>;
  setName(id: string, name: string): Promise<void>;
  touch(id: string): Promise<void>;
  /** delete the user and everything linked to them (lit days, tokens, invites, pair) */
  deleteUser(id: string): Promise<void>;

  upsertLitDay(userId: string, day: string, mood: number | null): Promise<void>;
  /** most recent `limit` lit days, returned oldest → newest */
  litDays(userId: string, limit: number): Promise<{ day: string; mood: number | null }[]>;

  pairOf(userId: string): Promise<Pair | null>;
  /** returns null if either user already has a pair */
  createPair(a: string, b: string): Promise<Pair | null>;
  deletePair(pairId: string): Promise<void>;

  openInviteOf(userId: string): Promise<string | null>;
  /** false if the code already exists */
  createInvite(code: string, inviter: string, ttlDays: number): Promise<boolean>;
  getInvite(code: string): Promise<Invite | null>;
  /** atomically marks an unused invite as used; false if it was already used */
  useInvite(code: string, userId: string): Promise<boolean>;
  releaseInvite(code: string): Promise<void>;

  refills(pairId: string): Promise<string[]>;
  /** false if this pair already used its refill for that ISO week */
  addRefill(pairId: string, day: string, week: string, userId: string): Promise<boolean>;

  countNudges(pairId: string, fromUser: string, sinceMs: number): Promise<number>;
  addNudge(pairId: string, fromUser: string): Promise<void>;

  pushTokens(userId: string): Promise<string[]>;
  savePushToken(token: string, userId: string): Promise<void>;

  /** increments and returns today's AI call count */
  incAiUsage(userId: string, day: string): Promise<number>;

  /** website support / account-deletion requests; returns a short reference */
  addRequest(r: SiteRequest): Promise<string>;
}

/** ISO week id (Mon-based), e.g. 2026-W49: for the 1-refill-per-week rule. */
export function isoWeek(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  const dow = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dow);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const wk = Math.ceil(((t.getTime() - y0.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(wk).padStart(2, '0')}`;
}

/* ------------------------------------------------------------------ */
/* In-memory implementation: tests, demos, `dev-memory-server.ts`.     */
/* ------------------------------------------------------------------ */

export function memoryRepo(): Repo {
  const users = new Map<string, { name: string; lastSeen: number }>();
  const lit = new Map<string, Map<string, number | null>>(); // user → day → mood
  const pairs = new Map<string, [string, string]>();
  const invites = new Map<string, { inviter: string; usedBy: string | null; expiresAt: number }>();
  const refills = new Map<string, { pairId: string; day: string }>(); // key pair|week
  const nudges: { pairId: string; from: string; at: number }[] = [];
  const tokens = new Map<string, string>(); // token → user
  const ai = new Map<string, number>();
  const requests: (SiteRequest & { ref: string; at: number })[] = [];

  const pairOfSync = (uid: string) => {
    for (const [id, m] of pairs) if (m.includes(uid)) return { id, members: m };
    return null;
  };
  const deletePairSync = (pairId: string) => {
    pairs.delete(pairId);
    for (const [k, r] of refills) if (r.pairId === pairId) refills.delete(k);
    for (let i = nudges.length - 1; i >= 0; i--) if (nudges[i].pairId === pairId) nudges.splice(i, 1);
  };

  return {
    init: async () => {},
    ping: async () => {},
    close: async () => {},

    createUser: async (name) => {
      const id = crypto.randomUUID();
      users.set(id, { name, lastSeen: Date.now() });
      return { id, name };
    },
    getUser: async (id) => (users.has(id) ? { id, name: users.get(id)!.name } : null),
    setName: async (id, name) => {
      const u = users.get(id);
      if (u) u.name = name;
    },
    touch: async (id) => {
      const u = users.get(id);
      if (u) u.lastSeen = Date.now();
    },
    deleteUser: async (id) => {
      users.delete(id);
      lit.delete(id);
      for (const [t, u] of tokens) if (u === id) tokens.delete(t);
      for (const [c, inv] of invites) if (inv.inviter === id) invites.delete(c);
      const p = pairOfSync(id);
      if (p) deletePairSync(p.id);
    },

    upsertLitDay: async (uid, day, mood) => {
      if (!lit.has(uid)) lit.set(uid, new Map());
      lit.get(uid)!.set(day, mood);
    },
    litDays: async (uid, limit) =>
      [...(lit.get(uid) ?? new Map<string, number | null>()).entries()]
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .slice(-limit)
        .map(([day, mood]) => ({ day, mood })),

    pairOf: async (uid) => pairOfSync(uid),
    createPair: async (a, b) => {
      if (pairOfSync(a) || pairOfSync(b)) return null;
      const id = crypto.randomUUID();
      pairs.set(id, [a, b]);
      return { id, members: [a, b] };
    },
    deletePair: async (id) => deletePairSync(id),

    openInviteOf: async (uid) => {
      for (const [c, i] of invites) if (i.inviter === uid && !i.usedBy && i.expiresAt > Date.now()) return c;
      return null;
    },
    createInvite: async (code, inviter, ttlDays) => {
      if (invites.has(code)) return false;
      invites.set(code, { inviter, usedBy: null, expiresAt: Date.now() + ttlDays * 86400000 });
      return true;
    },
    getInvite: async (code) => {
      const i = invites.get(code);
      return i ? { code, inviter: i.inviter, usedBy: i.usedBy, expired: i.expiresAt < Date.now() } : null;
    },
    useInvite: async (code, uid) => {
      const i = invites.get(code);
      if (!i || i.usedBy) return false;
      i.usedBy = uid;
      return true;
    },
    releaseInvite: async (code) => {
      const i = invites.get(code);
      if (i) i.usedBy = null;
    },

    refills: async (pairId) => [...refills.values()].filter((r) => r.pairId === pairId).map((r) => r.day).sort(),
    addRefill: async (pairId, day, week) => {
      const k = `${pairId}|${week}`;
      if (refills.has(k)) return false;
      refills.set(k, { pairId, day });
      return true;
    },

    countNudges: async (pairId, from, since) => nudges.filter((n) => n.pairId === pairId && n.from === from && n.at > since).length,
    addNudge: async (pairId, from) => {
      nudges.push({ pairId, from, at: Date.now() });
    },

    pushTokens: async (uid) => [...tokens.entries()].filter(([, u]) => u === uid).map(([t]) => t),
    savePushToken: async (token, uid) => {
      tokens.set(token, uid);
    },

    incAiUsage: async (uid, day) => {
      const k = `${uid}|${day}`;
      const n = (ai.get(k) ?? 0) + 1;
      ai.set(k, n);
      return n;
    },

    addRequest: async (r) => {
      const ref = makeRef();
      requests.push({ ...r, ref, at: Date.now() });
      return ref;
    },
  };
}

/** short human reference for support requests, e.g. R-7K2F9Q */
export function makeRef(): string {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return 'R-' + Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => A[b % A.length]).join('');
}
