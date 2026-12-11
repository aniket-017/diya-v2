import { Platform } from 'react-native';
import type { DayKey, Mood } from '@diya/core';

/**
 * Client for the Diya Node server (apps/server).
 * Set EXPO_PUBLIC_API_URL (e.g. https://diya.jasdigitaltechnologies.com). If it's empty, every call is a no-op,
 * so the app works fully offline during development.
 *
 * The server only ever receives: your name, which days you lit your diya (+ optional mood),
 * buddy data, and (only if AI assist is on) the text you send to an AI feature.
 */

const BASE = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/$/, '');
/** Website with privacy policy, terms, support and account deletion (apps/frontend). */
export const SITE_URL = (process.env.EXPO_PUBLIC_SITE_URL || 'https://diya.jasdigitaltechnologies.com').replace(/\/$/, '');
const TOKEN_KEY = 'diya.token';

export interface StoreVersion {
  latestVersion: string;
  latestBuild: number;
  minBuild: number;
  storeUrl: string;
  notes: string[];
}

/* ---------- token storage: Keychain / Keystore on phones, localStorage on web ---------- */
async function getToken(): Promise<string | null> {
  if (Platform.OS === 'web') return globalThis.localStorage?.getItem(TOKEN_KEY) ?? null;
  const SS = await import('expo-secure-store');
  return SS.getItemAsync(TOKEN_KEY);
}
async function setToken(t: string | null) {
  if (Platform.OS === 'web') {
    if (t) globalThis.localStorage?.setItem(TOKEN_KEY, t);
    else globalThis.localStorage?.removeItem(TOKEN_KEY);
    return;
  }
  const SS = await import('expo-secure-store');
  if (t) await SS.setItemAsync(TOKEN_KEY, t);
  else await SS.deleteItemAsync(TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let signingIn: Promise<string> | null = null;

/** No sign-up wall: create an anonymous account the first time the server is needed. */
async function ensureToken(name?: string): Promise<string> {
  const t = await getToken();
  if (t) return t;
  signingIn ??= (async () => {
    const r = await raw('POST', '/v1/auth/anonymous', undefined, name ? { name } : {});
    await setToken(r.token);
    return r.token as string;
  })().finally(() => (signingIn = null));
  return signingIn;
}

async function raw(method: string, path: string, token?: string, body?: unknown) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `HTTP ${res.status}`);
  return data;
}

/** Authenticated request; if the token was rejected (e.g. server reset), sign in again once. */
async function req(method: string, path: string, body?: unknown, name?: string) {
  if (!BASE) throw new ApiError(0, 'Server not configured');
  const token = await ensureToken(name);
  try {
    return await raw(method, path, token, body);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      await setToken(null);
      return raw(method, path, await ensureToken(name), body);
    }
    throw e;
  }
}

export interface ServerPair {
  id: string;
  friend: { id: string; name: string };
  friendDays: DayKey[];
  refills: DayKey[];
}

export const api = {
  enabled: () => !!BASE,

  async markLit(day: DayKey, mood?: Mood) {
    if (!BASE) return;
    await req('PUT', `/v1/lit-days/${day}`, { mood: mood ?? null });
  },

  async setName(name: string) {
    if (!BASE) return;
    await req('PATCH', '/v1/me', { name });
  },

  async createInvite(name: string): Promise<string | null> {
    if (!BASE) return null;
    const r = await req('POST', '/v1/invites', { name }, name);
    return r.code as string;
  },

  async acceptInvite(code: string, name: string) {
    const r = await req('POST', '/v1/invites/accept', { code, name }, name);
    return r as { pairId: string; friendName: string; friendId: string };
  },

  async fetchPair(): Promise<ServerPair | null> {
    if (!BASE) return null;
    const r = await req('GET', '/v1/pair');
    return r.pair as ServerPair | null;
  },

  async leavePair() {
    if (!BASE) return;
    await req('DELETE', '/v1/pair');
  },

  async nudge(_pairId: string) {
    if (!BASE) return;
    await req('POST', '/v1/pair/nudge');
  },

  async useRefill(_pairId: string, day: DayKey) {
    if (!BASE) return;
    await req('POST', '/v1/pair/refill', { day });
  },

  async savePushToken(token: string) {
    if (!BASE) return;
    await req('POST', '/v1/push-tokens', { token });
  },

  /** AI assist (Gemini) through the Diya server. The API key lives only on the server. */
  async ai(action: string, payload: unknown) {
    return req('POST', '/v1/ai', { action, payload });
  },

  /** Latest app version per platform (public, no account needed). */
  async appVersion(): Promise<{ android: StoreVersion | null; ios: StoreVersion | null } | null> {
    if (!BASE) return null;
    try {
      const r = await fetch(`${BASE}/v1/app/version`, { headers: { accept: 'application/json' } });
      return r.ok ? await r.json() : null;
    } catch {
      return null;
    }
  },

  /** Voice typing fallback: a short recording (base64) → text. Audio is transcribed in memory, never stored. */
  async hear(audio: string, mime: string, lang: string, hints: string[]): Promise<{ text: string }> {
    return req('POST', '/v1/hear', { audio, mime, lang, hints });
  },

  /** The anonymous account id (from the stored token, no network). Shown in Me so support/deletion requests can find the account. */
  async accountId(): Promise<string | null> {
    const t = await getToken();
    if (!t) return null;
    try {
      const b64 = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return (JSON.parse(atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '='))).sub as string) ?? null;
    } catch {
      return null;
    }
  },

  /** Delete the server account (buddy link, lit days). Diary text was never on the server. */
  async deleteAccount() {
    if (!BASE) return;
    try {
      await req('DELETE', '/v1/me');
    } finally {
      await setToken(null);
    }
  },
};
