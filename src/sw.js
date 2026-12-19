// Keeps the app working with no connection. The card database itself lives in IndexedDB, not here.
const VERSION = '%VERSION%';
const SHELL = `shell-${VERSION}`;
const IMAGES = 'card-images-1';
// The scanner's files are big and rarely change, so they outlive app updates.
const READER = 'reader-%READER%';
const FILES = %FILES%;
const MAX_IMAGES = 1500;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if ((k.startsWith('shell-') && k !== SHELL) || (k.startsWith('reader-') && k !== READER)) await caches.delete(k);
    await self.clients.claim();
  })());
});

let saved = 0;
async function image(req) {
  const cache = await caches.open(IMAGES);
  // Image addresses are the same whether a page or the scanner asks, so ignore how it was asked.
  const hit = await cache.match(req.url);
  if (hit) return hit;
  // Ask in a way that returns a readable copy. Hidden copies count for far more storage than their real size.
  const res = await fetch(req.url, { mode: 'cors', credentials: 'omit' });
  if (res.ok) {
    cache.put(req.url, res.clone()).catch(() => {});
    if (++saved % 50 === 0) cache.keys().then((k) => Promise.all(k.slice(0, Math.max(0, k.length - MAX_IMAGES)).map((x) => cache.delete(x))));
  }
  return res;
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.hostname === 'cards.scryfall.io' || url.hostname === 'svgs.scryfall.io') { e.respondWith(image(request)); return; }
  if (url.origin !== location.origin || url.pathname.includes('/data/')) return;
  if (request.mode === 'navigate' || url.pathname.endsWith('/config.json')) {
    // Newest page when online, saved page when not.
    const name = url.pathname.endsWith('/config.json') ? 'config.json' : './';
    e.respondWith((async () => {
      const cache = await caches.open(SHELL);
      try {
        const res = await Promise.race([fetch(request), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 4000))]);
        if (res.ok) { cache.put(name, res.clone()); return res; }
        return (await cache.match(name)) ?? res;
      } catch { return (await cache.match(name)) ?? Response.error(); }
    })());
    return;
  }
  e.respondWith((async () => {
    const reader = url.pathname.includes('/vendor/');
    const cache = await caches.open(reader ? READER : SHELL);
    const hit = await cache.match(request);
    if (hit) return hit;
    const res = await fetch(request);
    // Saved the first time the scanner is used, or when the user asks for it in Settings.
    if (res.ok && reader) cache.put(request, res.clone()).catch(() => {});
    return res;
  })());
});
