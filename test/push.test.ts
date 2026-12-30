import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore plain JavaScript shared with the edge function
import { b64, deliver, encrypt, makeKeys, send, unb64 } from '../supabase/functions/notify/push.js';

const EC = { name: 'ECDH', namedCurve: 'P-256' };
test('a message is sealed exactly as the standard’s own example', async () => {
  const pub = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', raw = unb64(pub), jwk = { kty: 'EC', crv: 'P-256', x: b64(raw.slice(1, 33)), y: b64(raw.slice(33)), d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', ext: true };
  const pair = { privateKey: await crypto.subtle.importKey('jwk', jwk, EC, true, ['deriveBits']), publicKey: await crypto.subtle.importKey('raw', raw, EC, true, []) };
  const out = await encrypt('When I grow up, I want to be a watermelon', 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', 'BTBZMqHH6r4Tts7J_aSIgg', { pair, salt: unb64('DGv6ra1nlYgDCS1FRnbzlw') });
  assert.equal(b64(out), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});
test('waiting messages are signed, sent once, tried again if they fail, and dead devices are dropped', async () => {
  const phone = await crypto.subtle.generateKey(EC, true, ['deriveBits']) as CryptoKeyPair, p256dh = b64(await crypto.subtle.exportKey('raw', phone.publicKey)), auth = b64(crypto.getRandomValues(new Uint8Array(16)));
  let keys: any = null, jobs = ['good', 'dead', 'busy'].map((n, i) => ({ id: i + 1, endpoint: `https://web.push.apple.com/${n}`, p256dh, auth, message: { title: 'Hello', body: 'é' } })), done: any; const asked: any[] = [];
  const rpc = async (name: string, b: any) => { if (name === 'push_setup') { keys ??= { publicKey: b.public_key, privateKey: b.private_key }; return; } if (name === 'push_done') { done = b; jobs = []; return; } return { keys, jobs }; };
  const get: any = async (url: string, o: any) => { asked.push([url, o]); return new Response(null, { status: url.endsWith('good') ? 201 : url.endsWith('dead') ? 410 : 500 }); };
  assert.equal(await deliver(rpc, 'https://example.org/', get), 1); assert.deepEqual(done, { sent: [1, 2], gone: ['https://web.push.apple.com/dead'] });
  const [, t, k] = /^vapid t=([^,]+), k=(.+)$/.exec(asked[0][1].headers.Authorization)!, [h, c, s] = t.split('.'); assert.equal(k, keys.publicKey);
  const claims = JSON.parse(new TextDecoder().decode(unb64(c))); assert.equal(claims.aud, 'https://web.push.apple.com'); assert.ok(claims.exp * 1000 < Date.now() + 24 * 36e5);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await crypto.subtle.importKey('raw', unb64(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']), unb64(s), new TextEncoder().encode(`${h}.${c}`)));
  assert.equal(asked[0][1].redirect, 'manual'); assert.equal(await send({ endpoint: 'https://web.push.apple.com/x', p256dh, auth, message: {} }, await makeKeys(), 'https://example.org/', async () => { throw new Error('offline'); }), 'failed');
});
