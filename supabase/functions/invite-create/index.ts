import { admin, caller, cors, json } from '../_shared/client.ts';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I confusion
const makeCode = () =>
  'DIYA-' + Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => ALPHABET[b % ALPHABET.length]).join('');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const user = await caller(req);
    const { name } = await req.json().catch(() => ({ name: '' }));
    const db = admin();

    await db.from('profiles').upsert({ id: user.id, name: String(name || 'Friend').slice(0, 24) });

    // reuse an open invite if there is one
    const { data: open } = await db
      .from('invites')
      .select('code')
      .eq('inviter', user.id)
      .is('used_by', null)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle();
    if (open) return json({ code: open.code });

    for (let i = 0; i < 5; i++) {
      const code = makeCode();
      const { error } = await db.from('invites').insert({ code, inviter: user.id });
      if (!error) return json({ code });
    }
    return json({ error: 'could not create code' }, 500);
  } catch (e) {
    return json({ error: (e as Error).message }, 401);
  }
});
