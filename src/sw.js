// Keeps the app working with no connection. The card database itself lives in IndexedDB, not here.
const VERSION = '%VERSION%';
const SHELL = `shell-${VERSION}`;
const IMAGES = 'card-images-1';
// Pictures of decks the user asked to keep. Unlike the ones above, these never make way for newer ones. The app fills and empties this.
const KEPT = 'deck-art-1';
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

// Notifications. Anything already open is told as well, so what it shows is up to date.
const pages = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true });
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data.json(); } catch { /* shown plainly below, since something has to be shown */ }
  e.waitUntil(Promise.all([
    self.registration.showNotification(String(m.title || 'MTG Archive'), { body: String(m.body || ''), tag: String(m.tag || 'news'), renotify: true, icon: 'icons/icon-192.png', data: { url: String(m.url || '') } }),
    pages().then((l) => { for (const c of l) c.postMessage({ news: true }); }),
  ]));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = String(e.notification.data?.url ?? '');
  e.waitUntil((async () => {
    const page = (await pages())[0];
    if (!page) { await self.clients.openWindow(`${self.registration.scope}#/${url}`); return; }
    page.postMessage({ open: url });
    await page.focus();
  })());
});

let saved = 0;
async function image(req) {
  const cache = await caches.open(IMAGES), kept = await caches.open(KEPT);
  // Image addresses are the same whether a page or the scanner asks, so ignore how it was asked.
  const hit = (await kept.match(req.url)) ?? (await cache.match(req.url));
  if (hit) return hit;
  // The same picture in the ordinary size does for a smaller or larger one when there's no connection, or a very slow one.
  // It also stands in for the art behind a deck's name, which is placed so that the same part of the card shows.
  const usual = req.url.replace(/(scryfall\.io\/)(?:small|large|art_crop)\//, '$1normal/');
  const spare = usual === req.url ? undefined : (await kept.match(usual)) ?? (await cache.match(usual));
  const asked = download(req, cache);
  if (!spare) return asked;
  return Promise.race([asked.then((r) => (r.ok ? r : spare), () => spare), new Promise((r) => setTimeout(() => r(spare), 4000))]);
}
async function download(req, cache) {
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
  // The app is fetching artwork to keep, and puts it away itself.
  if (request.cache === 'no-store') return;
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
