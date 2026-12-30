// Web push, as phones and browsers expect it: the message is encrypted for one device (RFC 8291) and signed by this app (RFC 8292).
// Plain web standards, so the same file runs in the edge function and in the tests.
const enc = new TextEncoder();
export const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const join = (...l) => { const o = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
const EC = { name: 'ECDH', namedCurve: 'P-256' }, SIGN = { name: 'ECDSA', namedCurve: 'P-256' };

/** The pair of keys this app signs with. Phones are given the public one. */
export async function makeKeys() {
  const pair = await crypto.subtle.generateKey(SIGN, true, ['sign', 'verify']);
  return { publicKey: b64(await crypto.subtle.exportKey('raw', pair.publicKey)), privateKey: await crypto.subtle.exportKey('jwk', pair.privateKey) };
}

async function hkdf(salt, secret, info, size) {
  const k = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, size * 8));
}
/** @param own the one-time keys and salt, given only by tests */
export async function encrypt(text, p256dh, auth, own) {
  const theirs = unb64(p256dh), pair = own?.pair ?? await crypto.subtle.generateKey(EC, true, ['deriveBits']), salt = own?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, EC, false, []) }, pair.privateKey, 256));
  const secret = await hkdf(unb64(auth), shared, join(enc.encode('WebPush: info\0'), theirs, ours), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, secret, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: await hkdf(salt, secret, enc.encode('Content-Encoding: nonce\0'), 12) }, key, join(enc.encode(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, sealed);
}
export async function sign(endpoint, keys, contact, now = Date.now()) {
  const part = (o) => b64(enc.encode(JSON.stringify(o))), body = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: contact })}`;
  const key = await crypto.subtle.importKey('jwk', keys.privateKey, SIGN, false, ['sign']);
  return `vapid t=${body}.${b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(body)))}, k=${keys.publicKey}`;
}
/** Send one message to one device. @returns 'sent', 'gone' if that device doesn't want any more, or 'failed' */
export async function send(job, keys, contact, get = fetch) {
  try {
    const r = await get(job.endpoint, {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10_000), body: await encrypt(JSON.stringify(job.message), job.p256dh, job.auth),
      headers: { Authorization: await sign(job.endpoint, keys, contact), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '43200', Urgency: 'high' },
    });
    await r.body?.cancel();
    if (r.status >= 200 && r.status < 300) return 'sent';
    console.warn(`${new URL(job.endpoint).host} answered ${r.status}`);
    return r.status === 404 || r.status === 410 ? 'gone' : 'failed';
  } catch (e) { console.warn(`Sending failed: ${e.message}`); return 'failed'; }
}
/** Send everything that's waiting. `rpc` calls one of the database's functions. */
export async function deliver(rpc, contact, get = fetch) {
  let sent = 0;
  for (let round = 0; round < 10; round++) {
    let { keys, jobs } = await rpc('push_take', {});
    if (!keys) { const made = await makeKeys(); await rpc('push_setup', { public_key: made.publicKey, private_key: made.privateKey }); if (!jobs.length) return sent; keys = (await rpc('push_take', {})).keys; }
    if (!jobs.length) return sent;
    const how = await Promise.all(jobs.map((j) => send(j, keys, contact, get)));
    await rpc('push_done', { sent: [...new Set(jobs.filter((_, i) => how[i] !== 'failed').map((j) => j.id))], gone: jobs.filter((_, i) => how[i] === 'gone').map((j) => j.endpoint) });
    sent += how.filter((h) => h === 'sent').length;
  }
  return sent;
}
