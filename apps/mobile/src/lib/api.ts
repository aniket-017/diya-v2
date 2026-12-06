import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DayKey, Mood } from '@diya/core';

/**
 * Thin client for the Diya backend (Supabase).
 * If EXPO_PUBLIC_SUPABASE_URL / _ANON_KEY are not set, every call is a no-op, so the app
 * works fully offline (solo + demo mode) during development.
 *
 * The server only ever receives: who lit, which day, optional mood. Never diary text.
 */

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

let client: SupabaseClient | null = null;
function sb(): SupabaseClient | null {
  if (!url || !key) return null;
  if (!client) {
    client = createClient(url, key, {
      auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
  }
  return client;
}

async function ensureSession(c: SupabaseClient) {
  const { data } = await c.auth.getSession();
  if (data.session) return data.session.user.id;
  // No sign-up wall: anonymous account first, upgrade to phone/Google/Apple later.
  const { data: d, error } = await c.auth.signInAnonymously();
  if (error) throw error;
  return d.user!.id;
}

export const api = {
  enabled: () => !!sb(),

  async markLit(day: DayKey, mood?: Mood) {
    const c = sb();
    if (!c) return;
    const userId = await ensureSession(c);
    await c.from('lit_days').upsert({ user_id: userId, day, mood: mood ?? null }, { onConflict: 'user_id,day' });
  },

  async createInvite(name: string): Promise<string | null> {
    const c = sb();
    if (!c) return null;
    await ensureSession(c);
    const { data, error } = await c.functions.invoke('invite-create', { body: { name } });
    if (error) throw error;
    return data.code as string;
  },

  async acceptInvite(code: string, name: string) {
    const c = sb();
    if (!c) throw new Error('Backend not configured');
    await ensureSession(c);
    const { data, error } = await c.functions.invoke('invite-accept', { body: { code, name } });
    if (error) throw error;
    return data as { pairId: string; friendName: string; friendId: string };
  },

  async fetchPair() {
    const c = sb();
    if (!c) return null;
    const { data } = await c.rpc('my_pair');
    return data as { pair_id: string; friend_id: string; friend_name: string; friend_days: DayKey[]; refills: DayKey[] } | null;
  },

  async nudge(pairId: string) {
    const c = sb();
    if (!c) return;
    await c.functions.invoke('nudge', { body: { pairId } });
  },

  async useRefill(pairId: string, day: DayKey) {
    const c = sb();
    if (!c) return;
    await c.rpc('use_refill', { p_pair: pairId, p_day: day });
  },

  /** AI assist via the `ai` edge function (Gemini). The API key lives only on the server. */
  async ai(action: string, payload: unknown) {
    const c = sb();
    if (!c) throw new Error('Backend not configured');
    await ensureSession(c);
    const { data, error } = await c.functions.invoke('ai', { body: { action, payload } });
    if (error) throw error;
    return data;
  },

  async savePushToken(token: string) {
    const c = sb();
    if (!c) return;
    const userId = await ensureSession(c);
    await c.from('push_tokens').upsert({ user_id: userId, token }, { onConflict: 'token' });
  },
};
