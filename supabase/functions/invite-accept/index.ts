import { admin, caller, cors, json } from '../_shared/client.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const user = await caller(req);
    const { code, name } = await req.json();
    const db = admin();

    const { data: inv } = await db.from('invites').select('*').eq('code', String(code).toUpperCase()).maybeSingle();
    if (!inv || inv.used_by || new Date(inv.expires_at) < new Date()) return json({ error: 'invalid code' }, 400);
    if (inv.inviter === user.id) return json({ error: 'that is your own code' }, 400);

    const { data: already } = await db.from('pair_members').select('pair_id').in('user_id', [user.id, inv.inviter]);
    if (already && already.length) return json({ error: 'one of you already has a jodi' }, 409);

    await db.from('profiles').upsert({ id: user.id, name: String(name || 'Friend').slice(0, 24) });

    const { data: pair, error } = await db.from('pairs').insert({}).select('id').single();
    if (error) throw error;
    await db.from('pair_members').insert([
      { pair_id: pair.id, user_id: inv.inviter },
      { pair_id: pair.id, user_id: user.id },
    ]);
    await db.from('invites').update({ used_by: user.id, used_at: new Date().toISOString() }).eq('code', inv.code);

    const { data: friend } = await db.from('profiles').select('name').eq('id', inv.inviter).single();

    // let the inviter know
    const { data: tokens } = await db.from('push_tokens').select('token').eq('user_id', inv.inviter);
    if (tokens?.length) {
      await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          tokens.map((t) => ({ to: t.token, title: '🪔 Your jodi is here!', body: `${name || 'Your friend'} joined. Keep the diya lit together.` })),
        ),
      });
    }

    return json({ pairId: pair.id, friendId: inv.inviter, friendName: friend?.name ?? 'Friend' });
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
});
