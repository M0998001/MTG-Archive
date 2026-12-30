// What follows an account besides the cards: scans that haven't been added yet, the pick list in use, named versions of decks, and a few choices.
// Each is kept where it always was. This compares that with what the cloud last said, sends what's different, and takes in what changed elsewhere.
import { changes, keyOf, settle, type Known, type Row, type Sort, type Thing } from '../core/follow.ts';
import type { PickList } from '../core/picks.ts';
import { addedScans, loadTray, saveTray, subscribeTray, type Scanned } from '../scan/tray.ts';
import { authed, getCloud, onCloud } from './cloud.ts';
import { EXTRAS, VERSION, type Version } from './history.ts';
import { idb } from './idb.ts';
import { getPick, pickReady, setPick, watchPick } from './pick.ts';
import { PREFS, readPref, watchPrefs, writePref } from './prefs.ts';
import { getEpoch, newId, saved, watchVersions } from './store.ts';

/** @prop mark also kept in the other kind of storage. If a browser clears one and not the other, what's missing here wasn't deleted by anybody. */
interface Kept { mark: string; after: number; known: Record<string, Known> }
const MARK = 'mtg-archive-extras';
const fresh = (): Kept => ({ mark: newId(), after: 0, known: {} });
async function kept(): Promise<Kept> {
  const k = await idb.get<Kept>('meta', EXTRAS); let seen: string | null = null;
  try { seen = localStorage.getItem(MARK); } catch { /* private mode */ }
  return k && k.mark === seen ? k : fresh();
}

async function readAll(owner: string): Promise<{ now: Thing[]; read: Set<Sort> }> {
  const now: Thing[] = [], read = new Set<Sort>(['scan', 'pref']);
  for (const { key, ...data } of loadTray(owner)) now.push({ kind: 'scan', id: key, data });
  for (const id of PREFS) { const v = readPref(id); if (v !== undefined) now.push({ kind: 'pref', id, data: v }); }
  if (await pickReady()) { read.add('pick'); const l = getPick(); if (l) now.push({ kind: 'pick', id: 'now', data: l }); }
  try { for (const v of await idb.range<Version>('meta', VERSION)) now.push({ kind: 'version', id: `${v.deck.id}:${v.at}`, data: v }); read.add('version'); } catch { /* not taken for there being none */ }
  return { now, read };
}
const okScan = (d: any): d is Omit<Scanned, 'key'> => typeof d?.print === 'string' && Number(d.qty) > 0 && typeof d.finish === 'string';
const versionKey = (id: string) => { const [deck, at] = id.split(':'); return `${VERSION}${deck}:${at.padStart(14, '0')}`; };

async function once(): Promise<void> {
  const owner = getCloud().session?.userId, at = getEpoch();
  if (!owner || getCloud().ownerId !== owner) return;
  const still = () => getEpoch() === at && getCloud().session?.userId === owner;
  await saved();
  const device = await idb.get<string>('meta', 'device');
  if (!device) return;
  let k = await kept();
  const start = await readAll(owner), added = addedScans(), send = changes(start.now, k.known, start.read, added);
  let i = 0, more = true, twice = 0;
  while (more || i < send.length) {
    // A deck can be large, so only so much goes at once.
    const part: typeof send = []; let size = 0;
    while (i < send.length && part.length < 200 && size < 800_000) { size += JSON.stringify(send[i]).length; part.push(send[i++]); }
    const before = part.length || i ? (await readAll(owner)).now : start.now;
    const got: { echo: Row[]; rows: Row[]; after: number; more: boolean } = await authed('/rest/v1/rpc/sync_extras', { method: 'POST', body: { device, items: part, after: k.after } });
    if (!still()) return;
    const now = (await readAll(owner)).now;
    if (!still()) return;
    const s = settle([...got.rows, ...got.echo], part, before, now, k.known);
    // The device first and the note about it second. If the app closes in between, the worst is that the same thing is looked at again.
    const scans = (x: Thing[]) => x.filter((y) => y.kind === 'scan' && okScan(y.data)), gone = new Set(s.drop.filter((x) => x.kind === 'scan').map((x) => x.id)), put = new Map(scans(s.put).map((x) => [x.id, x.data as Omit<Scanned, 'key'>]));
    if (gone.size || put.size || s.more.length) {
      const tray = loadTray(owner), have = new Set(tray.map((x) => x.key));
      saveTray([...s.more.map((m) => ({ ...(m.from.data as Scanned), key: newId(), qty: m.qty })), ...[...put].filter(([key]) => !have.has(key)).map(([key, d]) => ({ ...d, key })).reverse(), ...tray.filter((x) => !gone.has(x.key)).map((x) => (put.has(x.key) ? { ...put.get(x.key)!, key: x.key } : x))], owner);
    }
    for (const x of s.put) if (x.kind === 'pref') writePref(x.id, x.data); else if (x.kind === 'pick' && (x.data as PickList)?.v === 1) setPick(x.data as PickList);
    if (s.drop.some((x) => x.kind === 'pick')) setPick(null);
    const v = s.put.filter((x) => x.kind === 'version' && (x.data as Version)?.deck?.cards), vGone = s.drop.filter((x) => x.kind === 'version');
    for (const x of v) await idb.set('meta', versionKey(x.id), x.data);
    if (vGone.length) await idb.del('meta', vGone.map((x) => versionKey(x.id)));
    if (v.length || vGone.length) dispatchEvent(new Event('versions-changed'));
    if (!still()) return;
    k = { ...k, after: Math.max(k.after, got.after), known: s.known }; more = got.more; twice += s.twice;
    try { localStorage.setItem(MARK, k.mark); } catch { return; }
    await idb.set('meta', EXTRAS, k);
    for (const c of part) if (c.how) added.delete(c.id);
  }
  known = k.known;
  if (twice) dispatchEvent(new CustomEvent('added-twice', { detail: twice }));
}
let known: Record<string, Known> = {};
/** Scans here that the account doesn't have yet. */
export const scansUnsent = (owner?: string | null) => loadTray(owner).filter((s) => known[keyOf({ kind: 'scan', id: s.key })]?.q !== s.qty).length;

let running: Promise<void> | null = null, again = false, timer: ReturnType<typeof setTimeout> | undefined;
export function syncExtras(): Promise<void> {
  if (!getCloud().session) return Promise.resolve();
  if (running) { again = true; return running; }
  const f = () => once().catch(() => { /* no connection, or a cloud that doesn't do this yet. The cards say if anything's wrong. */ });
  return running = (navigator.locks ? navigator.locks.request('mtg-archive-extras', f) as Promise<void> : f()).finally(() => { running = null; if (again) { again = false; soon(); } });
}
const soon = () => { if (!getCloud().session) return; clearTimeout(timer); timer = setTimeout(() => void syncExtras(), 1200); };
subscribeTray(soon); watchPick(soon); watchPrefs(soon); watchVersions(soon);
// Whenever the cards have synced, this goes along.
let last: number | undefined, who: string | undefined;
onCloud(() => { const { session, lastSync, sync } = getCloud(); if (session?.userId !== who) { who = session?.userId; last = undefined; known = {}; } if (session && sync === 'idle' && lastSync !== last) { last = lastSync; void syncExtras(); } });
