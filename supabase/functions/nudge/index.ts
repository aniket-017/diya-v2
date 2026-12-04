import { admin, caller, cors, json } from '../_shared/client.ts';

/** Send one gentle push to your jodi. Max 2 nudges per pair-member per day. */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const user = await caller(req);
    const { pairId } = await req.json();
    const db = admin();

    const { data: members } = await db.from('pair_members').select('user_id').eq('pair_id', pairId);
    if (!members?.some((m) => m.user_id === user.id)) return json({ error: 'not your pair' }, 403);
    const partner = members.find((m) => m.user_id !== user.id)?.user_id;
    if (!partner) return json({ error: 'no partner' }, 400);

    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count } = await db.from('nudges').select('*', { count: 'exact', head: true })
      .eq('pair_id', pairId).eq('from_user', user.id).gt('created_at', since);
    if ((count ?? 0) >= 2) return json({ ok: false, reason: 'rate_limited' });

    await db.from('nudges').insert({ pair_id: pairId, from_user: user.id });
    const { data: me } = await db.from('profiles').select('name').eq('id', user.id).single();
    const { data: tokens } = await db.from('push_tokens').select('token').eq('user_id', partner);

    if (tokens?.length) {
      await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          tokens.map((t) => ({
            to: t.token,
            title: `🪔 ${me?.name ?? 'Your jodi'} lit their diya`,
            body: 'Your turn! One line keeps your flame alive.',
            data: { url: 'diya://write' },
          })),
        ),
      });
    }
    return json({ ok: true });
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
});
