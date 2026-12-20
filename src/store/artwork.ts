// Pictures of chosen decks, kept on this device for when there's no connection. Which ones are here is always read from what's stored,
// never from a note of what was downloaded, because the system can clear files without saying so.
import { useSyncExternalStore } from 'react';
import { beside } from './beside.ts';
import { ART } from './history.ts';
import { getData, getEpoch, subscribe } from './store.ts';

/** Both names are used by the service worker too. */
const KEPT = 'deck-art-1', RECENT = 'card-images-1';
/** Room to leave for the cards themselves. */
const SPARE = 60e6;
const AT_ONCE = 4;

export interface Job { deck: string; done: number; total: number }
/** stopped: by the user. full: no room. offline: the connection went. some: a few pictures wouldn't come. */
export interface Ended { deck: string; why: 'done' | 'stopped' | 'full' | 'offline' | 'some' }
export interface Art { /** Files here and their sizes. Undefined until they've been looked at. */ files?: Map<string, number>; /** False where a browser keeps no files, such as in Private Browsing. */ able: boolean; decks: string[]; job?: Job; ended?: Ended }

const list = beside<{ v: 1; decks: string[] }>(ART, (l) => l.v === 1 && Array.isArray(l.decks));
let files: Map<string, number> | undefined, able = true, job: Job | undefined, ended: Ended | undefined, stop: AbortController | undefined;
let state: Art = { able, decks: [] };
const listeners = new Set<() => void>();
const tell = () => { state = { files: files && new Map(files), able, decks: list.get()?.decks ?? [], job, ended }; for (const l of listeners) l(); };
export const getArt = () => state;
export const useArt = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, getArt);

/** See which pictures are really here. */
export async function lookAtArt(): Promise<void> {
  const at = getEpoch();
  const read = await list.ready();
  try {
    const cache = await caches.open(KEPT), here = new Map<string, number>();
    for (const r of await cache.matchAll()) here.set(r.headers.get('x-url')!, Number(r.headers.get('x-size')) || 0);
    if (at !== getEpoch()) return;
    // Nobody here asked for these. They're from before the cards on this device were removed.
    if (read && here.size && !job && !list.get()?.decks.length) { await caches.delete(KEPT); here.clear(); }
    files = here; able = true;
  } catch { files = new Map(); able = false; }
  tell();
}
/** Keep up with the cards: wiping them wipes the artwork too. */
export function watchArt(): void {
  let epoch = getEpoch();
  void lookAtArt();
  subscribe(() => { if (epoch === getEpoch()) return; epoch = getEpoch(); stop?.abort(); job = ended = undefined; files = undefined; tell(); void lookAtArt(); });
}

const roomFor = async (bytes: number) => { try { const { quota, usage } = await navigator.storage.estimate(); return !quota || quota - (usage ?? 0) > bytes + SPARE; } catch { return true; } };
class Full extends Error {}

/** Fetch what's missing for a deck. What arrives is kept, however it ends, so asking again only fetches the rest. */
export async function saveArt(deck: string, urls: string[], size: number): Promise<void> {
  if (job) return;
  const ctl = stop = new AbortController(), at = getEpoch();
  job = { deck, done: 0, total: urls.length }; ended = undefined;
  list.set({ v: 1, decks: [...new Set([...list.get()?.decks ?? [], deck])] });
  tell();
  await lookAtArt();
  const left = urls.filter((u) => !files?.has(u));
  let why: Ended['why'] = 'done', misses = 0;
  const mine = () => !ctl.signal.aborted && at === getEpoch();
  const end = (w: Ended['why']) => { if (mine()) { why = w; ctl.abort(); } };
  if (mine()) { job = { ...job, done: urls.length - left.length }; tell(); }
  try {
    if (!able || !(await roomFor(left.length * size))) end('full');
    const cache = await caches.open(KEPT), recent = await caches.open(RECENT);
    const one = async (u: string) => {
      const here = await recent.match(u).catch(() => undefined), res = here ?? (await fetch(u, { mode: 'cors', credentials: 'omit', cache: 'no-store', signal: ctl.signal }));
      misses = 0;
      if (!res.ok) { why = 'some'; return; }
      const blob = await res.blob();
      if (!/^image\//.test(blob.type) || !blob.size) { why = 'some'; return; }
      // Saving cards always comes first.
      if (!mine()) return;
      if (getData().problem === 'save' || (files!.size % 20 === 19 && !(await roomFor(0)))) throw new Full();
      try { await cache.put(u, new Response(blob, { headers: { 'content-type': blob.type, 'x-size': `${blob.size}`, 'x-url': u } })); } catch { throw new Full(); }
      if (at !== getEpoch()) { await cache.delete(u); return; }
      files!.set(u, blob.size);
      if (job) job = { ...job, done: job.done + 1 };
      tell();
    };
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      for (let u = left.shift(); u && mine(); u = left.shift()) {
        try { await one(u); } catch (e) {
          if (e instanceof Full) end('full');
          else if (mine()) { why = 'some'; if (++misses >= AT_ONCE) end('offline'); }
        }
      }
    }));
  } catch { end('full'); }
  if (at !== getEpoch()) return;
  ended = { deck, why: why === 'done' && ctl.signal.aborted ? 'stopped' : why };
  job = stop = undefined;
  await lookAtArt();
}
export const stopArt = () => stop?.abort();

/** Keep only what these decks need. @param needed every picture file the decks that stay use */
export async function keepArt(decks: string[], needed: Set<string>): Promise<void> {
  if (job && !decks.includes(job.deck)) stopArt();
  list.set(decks.length ? { v: 1, decks } : null);
  ended = undefined;
  try {
    if (!decks.length) await caches.delete(KEPT);
    else { const cache = await caches.open(KEPT); for (const u of [...files?.keys() ?? []]) if (!needed.has(u)) await cache.delete(u); }
  } catch { /* nothing was kept */ }
  await lookAtArt();
}
