// Sends waiting notifications. The database calls this when there are some, with a secret only the two of them know.
// Nothing here can read anybody's cards: it can only pick up messages already written, and say how sending them went.
import { deliver } from './push.js';

const CONTACT = 'https://m0998001.github.io/MTG-Archive/';
Deno.serve(async (req: Request) => {
  const { hook, key } = await req.json().catch(() => ({}));
  if (req.method !== 'POST' || typeof hook !== 'string' || typeof key !== 'string') return new Response('Not for visitors', { status: 401 });
  const rpc = async (name: string, body: object) => {
    const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify({ hook, ...body }) });
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    return r.status === 204 ? undefined : r.json();
  };
  try { return Response.json({ sent: await deliver(rpc, CONTACT) }); }
  catch (e) { console.error((e as Error).message); return new Response('Not now', { status: 400 }); }
});
