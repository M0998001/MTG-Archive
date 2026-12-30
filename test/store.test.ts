// Saving, undo, combining changes from two phones, accounts and restoring. The cloud here is a few lines that follow the rules in schema.sql.
import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { setInterval as repeat } from 'node:timers';
import { sampleDB, uuid } from './sample.ts';
import { idb } from '../src/store/idb.ts';
import type { Deck, Entry, Item } from '../src/store/types.ts';

// A phone's storage, in memory.
const disk = { items: new Map<string, any>(), meta: new Map<string, any>(), files: new Map<string, any>() };
let failWrites = 0;
Object.assign(idb, {
  get: async (s: keyof typeof disk, k: string) => disk[s].get(k), load: async () => structuredClone({ rows: [...disk.items.values()], mark: disk.meta.get('store') }),
  set: async (s: keyof typeof disk, k: string, v: unknown) => { disk[s].set(k, v); },
  // Like a real transaction: reads and writes together, and only if nobody has cleared the store.
  range: async (s: keyof typeof disk, p: string) => structuredClone([...disk[s]].filter(([k]) => k.startsWith(p)).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, v]) => v)), rangeKeys: async (s: keyof typeof disk, p: string) => [...disk[s].keys()].filter((k) => k.startsWith(p)).sort(),
  update: async (ids: string[], token: unknown, f: (id: string, cur: any) => any, also: [string, unknown][] = []) => {
    await new Promise((r) => setTimeout(r, 1));
    if (failWrites > 0) { failWrites--; throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); }
    if (disk.meta.get('store') !== token) return null;
    for (const [k, v] of also) if (v === null) disk.meta.delete(k); else disk.meta.set(k, structuredClone(v));
    return ids.map((id) => { const next = f(id, structuredClone(disk.items.get(id))); disk.items.set(id, structuredClone(next)); return next; });
  },
  clearItems: async (also: string[] = []) => { disk.items.clear(); for (const k of [...also, 'pick', 'art']) disk.meta.delete(k); for (const k of [...disk.meta.keys()]) if (/^[jvr]:/.test(k)) disk.meta.delete(k); const t = crypto.randomUUID(); disk.meta.set('store', t); return t; },
  del: async (s: keyof typeof disk, ks: string[]) => { for (const k of ks) disk[s].delete(k); }, clear: async (s: keyof typeof disk) => { disk[s].clear(); },
});
const kept = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) },
  location: { origin: 'https://app.test', pathname: '/', hash: '' }, history: { replaceState: () => { (globalThis as any).location.hash = ''; } },
  addEventListener: () => {}, document: { addEventListener: () => {}, visibilityState: 'hidden' },
});

// A cloud with two users and the same rules as push_records.
type Row = { id: string; kind: string; data: any; deleted: boolean; modified: number; rev: number; seen: Record<string, number> };
const cloud = { rows: new Map<string, Map<string, Row>>(), rev: 0, hold: null as Promise<void> | null, loseAnswer: false, holdRenewal: null as Promise<void> | null, failRenewal: false, onPush: null as (() => void) | null, offline: false, calls: [] as string[] };
const who = (init: any) => String(init.headers.Authorization ?? '').replace('Bearer ', '').split('/')[0];
const table = (u: string) => cloud.rows.get(u) ?? cloud.rows.set(u, new Map()).get(u)!;
function pushRows(u: string, device: string, items: any[]) {
  return items.map((it) => {
    const cur = table(u).get(it.id), got = cur?.seen[device] ?? 0;
    if (cur && got >= it.seq && JSON.stringify(cur.data) === JSON.stringify(it.data)) return { id: it.id, ok: true, rev: cur.rev };
    if (cur && (cur.rev !== it.rev || got >= it.seq)) return { ok: false, ...cur };
    const { seq, ...r } = it;
    table(u).set(it.id, { ...r, rev: ++cloud.rev, seen: { ...cur?.seen, [device]: seq } });
    return { id: it.id, ok: true, rev: cloud.rev };
  });
}
(globalThis as any).fetch = async (url: string, init: any = {}) => {
  const path = url.replace('https://cloud.test', '');
  if (url === 'config.json') return Response.json({ supabaseUrl: 'https://cloud.test', supabaseKey: 'k' });
  cloud.calls.push(path);
  if (cloud.offline) throw new TypeError('offline');
  const body = init.body ? JSON.parse(init.body) : undefined;
  const reply = (d: unknown) => Response.json(structuredClone(d));
  if (path.includes('grant_type=refresh_token')) { await cloud.holdRenewal; return cloud.failRenewal ? Response.json({ error_code: 'refresh_token_not_found' }, { status: 400 }) : reply({ access_token: 'al/t', refresh_token: 'r', expires_in: 9999, user: { id: 'al', email: 'al' } }); }
  if (path.startsWith('/auth/v1/token')) return reply({ access_token: `${body.email}/t`, refresh_token: 'r', expires_in: 9999, user: { id: body.email, email: body.email } });
  if (path.startsWith('/auth/v1/user')) return reply({ id: who(init), email: who(init) });
  if (path.startsWith('/auth')) return reply({});
  if (path.startsWith('/rest/v1/records')) {
    const after = Number(/rev=gt\.(\d+)/.exec(path)![1]);
    const answer = [...table(who(init)).values()].filter((r) => r.rev > after).sort((a, b) => a.rev - b.rev);
    const out = structuredClone(answer);
    if (cloud.hold) await cloud.hold;
    if (init.signal?.aborted) throw new DOMException('', 'AbortError');
    return reply(out);
  }
  if (path.endsWith('push_records')) { cloud.onPush?.(); const r = pushRows(who(init), body.device, body.items); if (cloud.loseAnswer) { cloud.loseAnswer = false; throw new TypeError('lost'); } return reply(r); }
  return reply([]);
};

const S = await import('../src/store/store.ts');
const C = await import('../src/store/cloud.ts');
const { merge, otherCount, setFits } = await import('../src/store/merge.ts');
const { compareBackup, planMissing, planReplace, readBackup } = await import('../src/core/restore.ts');
const { keepSafety, listSafety } = await import('../src/store/safety.ts') as any;
const { backup } = await import('../src/core/exporters.ts');
const { addScan, loadTray, returnScans, saveTray, takeScans } = await import('../src/scan/tray.ts');
await S.loadStore();
// Keep the real sync timer, but let the test worker flush results and exit naturally.
mock.method(globalThis, 'setInterval', (fn: () => void, ms: number) => repeat(fn, ms).unref());
await C.startCloud();

const db = sampleDB();
const bolt = db.printBySetNumber('2xm', '129')!;
const E = (qty: number, more: Partial<Entry> = {}): any => ({ print: bolt.id, oid: bolt.card.oid, qty, finish: 'nonfoil', condition: 'NM', lang: 'en', binder: null, ...more });
const total = () => S.getData().entries.reduce((n, e) => n + e.qty, 0);
const cloudTotal = (u: string) => [...table(u).values()].filter((r) => !r.deleted && r.kind === 'entry').reduce((n, r) => n + r.data.qty, 0);
const fromOtherPhone = (u: string, id: string, change: (d: any) => any) => { const r = table(u).get(id)!; return pushRows(u, 'other', [{ id, kind: r.kind, data: change(r.data), deleted: false, modified: Date.now(), rev: r.rev, seq: (r.seen.other ?? 0) + 1 }]); };

beforeEach(async () => { failWrites = 0; cloud.hold = null; cloud.loseAnswer = false; cloud.offline = false; cloud.onPush = null; disk.files.clear(); await C.forget(); await S.saved(); cloud.rows.clear(); });

test('a change is only reported saved once it is on the device', async () => {
  failWrites = 2; // the first try and its retry
  S.addEntries([E(4)]);
  await assert.rejects(S.saved(), /out of storage/);
  assert.equal(S.getData().problem, 'save', 'and the app keeps saying so');
  assert.equal(disk.items.size, 0);
  await S.retrySave(); await S.saved();
  assert.equal(S.getData().problem, undefined);
  assert.equal([...disk.items.values()][0].data.qty, 4, 'nothing was lost in between');
});

test('two tabs that each add a copy keep both', async () => {
  const T = await import(`../src/store/store.ts?tab=${Math.random()}`) as typeof S;
  S.addEntries([E(1)]); await S.saved(); await T.loadStore();
  const there = () => T.getData().entries.reduce((n, e) => n + e.qty, 0), onDisk = () => [...disk.items.values()].filter((x) => !x.deleted).reduce((n, x) => n + x.data.qty, 0);
  S.addEntries([E(1)]); const undo = T.addEntries([E(1)]);
  await Promise.all([S.saved(), T.saved()]); await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual([total(), there(), onDisk()], [3, 3, 3]);
  undo(); S.updateEntries([{ ...S.getData().entries[0], condition: 'LP' }]);
  await Promise.all([S.saved(), T.saved()]); await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual([total(), there(), onDisk(), T.getData().entries[0].condition], [2, 2, 2, 'LP']);
  // One tab signs out while the other is still saving.
  T.addEntries([E(5)]); const cleared = S.clearStore(); await Promise.all([cleared, T.saved()]); await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual([onDisk(), there()], [0, 0]);
});

test('two tabs adding, undoing and syncing at random always agree', async () => {
  const T = await import(`../src/store/store.ts?tab=${Math.random()}`) as typeof S;
  let r = 5; const rnd = (n: number) => (r = (r * 16807) % 2147483647) % n;
  for (let round = 0; round < 40; round++) {
    await C.forget(); await new Promise((z) => setTimeout(z, 5)); await T.loadStore(); await T.catchUp();
    await C.signIn(round % 2 ? 'al' : 'bo', 'x'); let want = cloudTotal(round % 2 ? 'al' : 'bo'); await C.sync(); const undos: [() => void, number][] = [];
    for (let k = 0; k < 25; k++) { const X = rnd(2) ? S : T, n = 1 + rnd(3), a = rnd(10);
      if (a < 6) { undos.push([X.addEntries([E(n, rnd(2) ? {} : { finish: 'foil' })]), n]); want += n; }
      else if (a < 8 && undos.length) { const [u, m] = undos.pop()!; u(); want -= m; }
      else if (a === 8) void C.sync(); else await new Promise((z) => setTimeout(z, rnd(4))); }
    await Promise.all([S.saved(), T.saved()]); await new Promise((z) => setTimeout(z, 15)); await C.sync(); await C.sync(); await new Promise((z) => setTimeout(z, 10));
    const disk_ = [...disk.items.values()].filter((x) => !x.deleted).reduce((n, x) => n + x.data.qty, 0);
    assert.deepEqual([total(), T.getData().entries.reduce((n, e) => n + e.qty, 0), disk_, cloudTotal(round % 2 ? 'al' : 'bo'), S.pendingItems().length], [want, want, want, want, 0], `round ${round}`);
  }
});

test('undo takes back only its own change', () => {
  S.addEntries([E(1)]);
  const undo = S.addEntries([E(1)]);
  S.addEntries([E(3)]);
  undo(); undo();
  assert.equal(total(), 4, 'copies added after it stay, and a second tap does nothing');
});
test('undo keeps copies that arrived from another phone', async () => {
  S.addEntries([E(1)]); await C.signIn('al', 'x'); await C.sync();
  const [e] = S.getData().entries;
  const undo = S.updateEntries([{ ...e, qty: 2 }]); await C.sync();
  fromOtherPhone('al', e.id, (d) => ({ ...d, qty: 5 })); await C.sync();
  assert.equal(total(), 5);
  undo();
  assert.equal(total(), 4);
});
test('undo after signing out does nothing', async () => {
  const undo = S.addEntries([E(1)]); S.addEntries([E(1)]);
  await C.forget(); undo();
  assert.equal(total(), 0);
});

test('two phones that each add a copy end up with both', async () => {
  S.addEntries([E(1)]); await C.signIn('al', 'x'); await C.sync();
  const id = S.getData().entries[0].id;
  S.addEntries([E(1)]);
  fromOtherPhone('al', id, (d) => ({ ...d, qty: d.qty + 1 }));
  await C.sync();
  assert.deepEqual([total(), cloudTotal('al')], [3, 3]);
});
test('a lost answer does not double a change, even if the other phone builds on it', async () => {
  S.addEntries([E(1)]); await C.signIn('al', 'x'); await C.sync();
  const id = S.getData().entries[0].id;
  S.addEntries([E(1)]); cloud.loseAnswer = true; await C.sync();
  assert.equal(cloudTotal('al'), 2, 'the cloud has it, but this phone never heard');
  S.addEntries([E(1)]);
  fromOtherPhone('al', id, (d) => ({ ...d, qty: d.qty + 1 }));
  await C.sync();
  assert.deepEqual([total(), cloudTotal('al')], [4, 4]);
});
test('moves, edits and removals from two phones combine', () => {
  const base = { ...E(4), id: 'e', kind: 'entry', added: 1 } as Entry;
  assert.deepEqual(merge(base, { ...base, binder: 'b' }, { ...base, qty: 6, condition: 'LP' }), { ...base, binder: 'b', qty: 6, condition: 'LP' });
  assert.equal((merge(base, null, { ...base, qty: 6 }) as Entry).qty, 2, 'removing four leaves the two added elsewhere');
  assert.equal(merge(base, null, base), null);
  const d = { id: 'd', kind: 'deck', name: 'Elves', format: 'modern', added: 1, edited: 1, cards: [{ oid: 'x', board: 'main', qty: 4 }, { oid: 'y', board: 'main', qty: 2 }] } as Deck;
  const out = merge(d, { ...d, name: 'Elf Ball', cards: [{ oid: 'x', board: 'main', qty: 3 }, d.cards[1]], edited: 5 }, { ...d, cards: [...d.cards, { oid: 'z', board: 'side', qty: 1 }], edited: 3 }) as Deck;
  assert.equal(out.name, 'Elf Ball');
  assert.deepEqual(out.cards.map((c) => [c.oid, c.qty]).sort(), [['x', 3], ['y', 2], ['z', 1]]);
});

test('when two people change the same thing differently, neither version is lost', async () => {
  S.addEntries([E(1, { note: 'old' })]); await C.signIn('al', 'x'); await C.sync();
  const id = S.getData().entries[0].id;
  S.updateEntries([{ ...S.getData().entries[0], note: 'from A', condition: 'LP' }]);
  fromOtherPhone('al', id, (d) => ({ ...d, note: 'from B', condition: 'HP', finish: 'foil' })); await C.sync();
  const [e] = S.getData().entries;
  assert.match(e.note!, /from A/); assert.match(e.note!, /from B/);
  assert.deepEqual([e.condition, e.finish, e.clash], ['LP', 'foil', [{ field: 'condition', other: { condition: 'HP' } }]]);
  S.settle(id, S.getData().entries[0].clash!.find((c) => c.field === 'condition')!, true); await C.sync();
  assert.deepEqual([S.getData().entries[0].condition, S.getData().entries[0].clash, table('al').get(id)!.data.condition], ['HP', undefined, 'HP']);
});
test('undo prefers a newer edit to the same field, without asking', () => {
  S.addEntries([E(1)]); const [e] = S.getData().entries; const undo = S.updateEntries([{ ...e, condition: 'LP' }]);
  S.updateEntries([{ ...S.getData().entries[0], condition: 'HP' }]); undo();
  assert.deepEqual([S.getData().entries[0].condition, S.getData().entries[0].clash], ['HP', undefined]);
});
test('moving a deck line on one phone and choosing its printing on another is still one card', () => {
  const d = (cards: any[]) => ({ id: 'd', kind: 'deck', name: 'D', format: 'modern', added: 1, edited: 1, cards }) as Deck;
  const line = { oid: 'x', board: 'main' as const, qty: 1 };
  const out = merge(d([line]), d(S.changeDeckLine([line], line, 1, { board: 'side' })), d(S.changeDeckLine([line], line, 1, { print: 'p' }))) as Deck;
  assert.deepEqual(out.cards.map(({ board, print, qty }) => ({ board, print, qty })), [{ board: 'side', print: 'p', qty: 1 }]);
  // Adding the card back where it used to be makes a second, separate line.
  const again = S.addDeckCard(S.changeDeckLine([line], line, 1, { board: 'side' }), line);
  assert.deepEqual(again.map((c) => [c.board, c.qty]), [['side', 1], ['main', 1]]);
  assert.equal((merge(d([line]), d(again), d([line])) as Deck).cards.length, 2);
});
test('unfinished scans stay with whoever scanned them', async () => {
  await C.signIn('al', 'x'); await C.sync();
  saveTray([{ key: '1', print: bolt.id, qty: 2, finish: 'foil', sure: true }], 'al');
  localStorage.removeItem('mtg-archive-session'); await C.signIn('bo', 'x'); await C.sync();
  assert.deepEqual([loadTray('bo').length, loadTray(null).length, loadTray('al').length], [0, 0, 1]);
  await C.signIn('al', 'x'); await C.signOut(); assert.equal(loadTray('al').length, 0);
});

test('a slow download cannot bring cards back after signing out', async () => {
  S.addEntries([E(7)]); await C.signIn('al', 'x'); await C.sync();
  fromOtherPhone('al', S.getData().entries[0].id, (d) => ({ ...d, qty: 8 }));
  let release = () => {}; cloud.hold = new Promise((r) => { release = r; });
  const late = C.sync(); await new Promise((r) => setTimeout(r, 5));
  await C.signOut(); release(); await late; await S.saved();
  assert.deepEqual([total(), disk.items.size, disk.meta.get('cursor'), C.getCloud().session], [0, 0, undefined, null]);
});
test('switching accounts never throws away unsent changes or mixes them up', async () => {
  await C.signIn('al', 'x'); await C.sync();
  cloud.offline = true; S.addEntries([E(3)]); cloud.offline = false;
  localStorage.removeItem('mtg-archive-session'); // the session ran out
  await assert.rejects(C.signIn('bo', 'x'), /unsent change.*al/);
  assert.equal(total(), 3); assert.equal(cloudTotal('bo'), 0);
  await C.signIn('al', 'x'); await C.sync(); assert.equal(cloudTotal('al'), 3);
  await C.signIn('bo', 'x'); await C.sync();
  assert.deepEqual([total(), cloudTotal('bo'), cloudTotal('al')], [0, 0, 3]);
});
test('cards logged without an account join one only when asked', async () => {
  S.addEntries([E(2)]); await C.signIn('al', 'x', 'aside'); await C.sync();
  assert.deepEqual([total(), cloudTotal('al')], [0, 0]);
  const [copy] = await listSafety('al');
  assert.equal(readBackup(copy.text)!.entries[0].qty, 2, 'they are set aside, not deleted');
});
test('an email link never signs this device in', async () => {
  S.addEntries([E(2)]);
  (globalThis as any).location.hash = '#access_token=stranger/t&refresh_token=r&type=signup';
  await C.startCloud(); await C.sync();
  assert.deepEqual([C.getCloud().session, total(), cloudTotal('stranger')], [null, 2, 0]);
});
test('a share link is not made from out-of-date cards', async () => {
  await C.signIn('al', 'x'); await C.sync(); S.addEntries([E(1)]); cloud.offline = true;
  await assert.rejects(C.createShare('collection', null, ''), /offline/);
});

test('setting cards aside never risks the only copy', async () => {
  S.addEntries([E(5)]); await S.saved();
  const set = idb.set; idb.set = async (s: any, k: string, v: unknown) => { if (s === 'files') throw new Error('full'); return set(s, k, v); };
  try { await assert.rejects(C.signIn('al', 'x', 'aside')); } finally { idb.set = set; }
  assert.deepEqual([total(), C.getCloud().session], [5, null], 'the switch is called off');
  await C.signIn('al', 'x', 'aside'); await C.sync(); assert.equal(total(), 0);
  await C.signOut();
  const copies = await listSafety(null);
  assert.equal(readBackup(copies[0].text)!.entries[0].qty, 5, 'still here after signing out');
});
test("one account never sees another's saved copies", async () => {
  await C.signIn('al', 'x'); await C.sync(); S.addEntries([E(1, { note: 'secret' })]); await C.sync();
  await keepSafety('Before restoring a backup', S.getData(), 'al');
  await C.signIn('bo', 'x'); await C.sync();
  assert.deepEqual([await listSafety('bo'), await listSafety(null)], [[], []]);
  assert.equal((await listSafety('al')).length, 1);
});
test('a slow renewal cannot sign someone back in', async () => {
  for (const fail of [false, true]) {
    await C.signIn('al', 'x'); await C.sync();
    const s = JSON.parse(localStorage.getItem('mtg-archive-session')!); localStorage.setItem('mtg-archive-session', JSON.stringify({ ...s, expires: 0 })); C.getCloud().session!.expires = 0;
    let release = () => {}; cloud.holdRenewal = new Promise((r) => { release = r; }); cloud.failRenewal = fail;
    const late = C.sync(); await new Promise((r) => setTimeout(r, 5));
    await C.signOut(); cloud.holdRenewal = null;
    await C.signIn('bo', 'x');
    release(); await late.catch(() => {}); await C.sync(); cloud.failRenewal = false;
    assert.equal(C.getCloud().session?.userId, 'bo'); assert.equal(JSON.parse(localStorage.getItem('mtg-archive-session')!).userId, 'bo');
    await C.signOut();
  }
});
test('an edit made while a large collection uploads is not lost', async () => {
  for (const n of [399, 400, 401, 801]) {
    await C.forget(); cloud.rows.clear();
    S.addEntries(Array.from({ length: n }, (_, i) => E(1, { note: `n${i}` })));
    let edited = false;
    cloud.onPush = () => { if (!edited) { edited = true; const e = S.getData().entries.find((x) => x.note === `n${n - 1}`)!; S.updateEntries([{ ...e, qty: 2 }]); } };
    await C.signIn('al', 'x'); await C.sync(); await C.sync(); cloud.onPush = null;
    assert.deepEqual([total(), cloudTotal('al'), S.pendingItems().length], [n + 1, n + 1, 0], String(n));
  }
});
test('cards that could not be stored are downloaded again', async () => {
  await C.signIn('al', 'x'); await C.sync();
  pushRows('al', 'other', [{ id: uuid('far'), kind: 'entry', data: { ...E(3), id: uuid('far'), kind: 'entry', added: 1 }, deleted: false, modified: 1, rev: 0, seq: 1 }]);
  failWrites = 99; await C.sync(); const said = C.getCloud().sync; failWrites = 0;
  assert.equal(said, 'error', 'and it does not claim to be synced');
  assert.ok((disk.meta.get('cursor') ?? 0) < cloud.rev);
  await C.sync(); assert.equal([...disk.items.values()].find((x) => x.id === uuid('far'))?.data.qty, 3);
});
test('a lost answer is remembered however much happens afterwards', async () => {
  S.addEntries([E(1)]); await C.signIn('al', 'x'); await C.sync();
  const id = S.getData().entries[0].id;
  S.addEntries([E(1)]); cloud.loseAnswer = true; await C.sync();
  for (let i = 0; i < 40; i++) fromOtherPhone('al', id, (d) => ({ ...d, qty: d.qty + 1 }));
  await C.sync(); assert.deepEqual([total(), cloudTotal('al')], [42, 42]);
});
test('changes that keep colliding are reported, not called synced', async () => {
  S.addEntries([E(1)]); await C.signIn('al', 'x'); await C.sync();
  const id = S.getData().entries[0].id; S.addEntries([E(1)]);
  cloud.onPush = () => { fromOtherPhone('al', id, (d) => ({ ...d, qty: d.qty + 1 })); };
  await C.sync();
  assert.notEqual(C.getCloud().sync, 'idle'); await assert.rejects(C.createShare('collection', null, ''));
  cloud.onPush = null; await C.sync(); assert.equal(C.getCloud().sync, 'idle'); assert.equal(total(), cloudTotal('al'));
});

const snap = () => { const { entries, binders, decks } = S.getData(); return { entries, binders, decks }; };
const apply = (p: { put: Item[]; remove: string[] }) => S.save(p.put, p.remove);
test('restoring what is missing never lowers a count, and twice is the same as once', () => {
  S.addEntries([E(1)]);
  const old = readBackup(backup(snap().entries, [], []))!;
  S.addEntries([E(1)]);
  apply(planMissing(snap(), old, S.newId)); assert.equal(total(), 2);
  S.updateEntries([{ ...S.getData().entries[0], qty: 0 }]);
  apply(planMissing(snap(), old, S.newId)); apply(planMissing(snap(), old, S.newId)); assert.equal(total(), 1);
});
test('a card whose details changed since the backup is not added again', () => {
  for (const change of [{ condition: 'LP' }, { note: 'signed' }, { finish: 'foil' }, { binder: uuid('b') }] as Partial<Entry>[]) {
    S.save([], S.getData().entries.map((e) => e.id)); S.save([{ id: uuid('b'), kind: 'binder', name: 'B', color: '#ffffff', order: 0, added: 1 }]);
    S.addEntries([E(1)]); const old = readBackup(backup(snap().entries, snap().binders, []))!;
    S.updateEntries([{ ...S.getData().entries[0], ...change }]);
    const p = planMissing(snap(), old, S.newId); assert.deepEqual(p.cards, [1, 1], JSON.stringify(change));
  }
  // Two stacks merged into one since the backup.
  S.save([], S.getData().entries.map((e) => e.id)); S.addEntries([E(1), E(2, { condition: 'LP' })]); const old = readBackup(backup(snap().entries, [], []))!;
  S.updateEntries([{ ...S.getData().entries.find((e) => e.condition === 'LP')!, condition: 'NM' }]);
  assert.deepEqual(planMissing(snap(), old, S.newId).cards, [3, 3]);
  S.updateEntries([{ ...S.getData().entries[0], qty: 1 }]); assert.deepEqual(planMissing(snap(), old, S.newId).cards, [1, 3]);
});
test('restoring counts each surviving copy once', () => {
  const twin = (n: string): Entry => ({ ...E(1), id: uuid(n), kind: 'entry', added: 1 });
  S.save([twin('1'), twin('2')]); const old = readBackup(backup(snap().entries, [], []))!;
  S.save([], [uuid('2')]);
  const p = planMissing(snap(), old, S.newId); assert.deepEqual(p.cards, [1, 2]);
  apply(p); assert.deepEqual(planMissing(snap(), old, S.newId).cards, [2, 2]);
});
test('a missing foil hidden by other copies is pointed out, and added only if asked', () => {
  S.addEntries([E(1), E(1, { finish: 'foil' })]); const old = readBackup(backup(snap().entries, [], []))!;
  S.save([], [S.getData().entries.find((e) => e.finish === 'foil')!.id]); S.addEntries([E(1)]);
  const p = planMissing(snap(), old, S.newId); assert.deepEqual([p.cards, p.unsure.map((e) => [e.finish, e.qty])], [[2, 2], [['foil', 1]]]);
  assert.deepEqual(planMissing(snap(), old, S.newId, true).cards, [2, 3]);
});
test('deck notes come back when they are missing', () => {
  const d: Deck = { id: uuid('d'), kind: 'deck', name: 'Elves', format: 'modern', cards: [], notes: 'keep two Forests', added: 1, edited: 1 };
  S.save([d]); const old = readBackup(backup([], [], [d]))!;
  S.editDeck(d.id, (x) => ({ ...x, notes: undefined }));
  const p = planMissing(snap(), old, S.newId); assert.deepEqual(p.notes, ['Elves']); apply(p);
  assert.equal(S.getData().decks[0].notes, 'keep two Forests'); assert.equal(planMissing(snap(), old, S.newId).put.length, 0);
  S.editDeck(d.id, (x) => ({ ...x, notes: 'new plan' })); assert.equal(planMissing(snap(), old, S.newId).put.length, 0, 'never replaces newer notes');
});
test('checking a backup compares the cards, not just how many there are', () => {
  S.save([{ ...E(1, { note: 'n', name: 'Lightning Bolt' }), id: uuid('1'), kind: 'entry', added: 1 }]); const now = snap();
  const same = readBackup(backup(now.entries, [], []))!;
  assert.equal(compareBackup(now, same).exact, true);
  const other = { ...same, entries: [{ ...same.entries[0], print: uuid('isl'), oid: uuid('isl'), name: 'Island' }] };
  const r = compareBackup(now, other); assert.deepEqual([r.exact, r.onlyInFile, r.onlyHere], [false, ['1 Island'], ['1 Lightning Bolt']]);
  assert.equal(compareBackup(now, { ...same, entries: [{ ...same.entries[0], note: 'changed' }] }).exact, false);
});
test('restoring keeps a newer deck and adds the old one beside it', () => {
  const d: Deck = { id: uuid('d'), kind: 'deck', name: 'Elves', format: 'modern', cards: [{ oid: bolt.card.oid, qty: 4, board: 'main' }], added: 1, edited: 1 };
  S.save([d]); const old = readBackup(backup([], [], [d]))!;
  S.editDeck(d.id, (x) => ({ ...x, cards: [{ ...x.cards[0], qty: 2 }] }));
  apply(planMissing(snap(), old, S.newId)); apply(planMissing(snap(), old, S.newId));
  assert.deepEqual(S.getData().decks.map((x) => [x.name, x.cards[0].qty]).sort(), [['Elves (backup)', 4], ['Elves', 2]]);
});
test('replacing matches the backup exactly and can be undone', () => {
  S.addEntries([E(1)]); const old = readBackup(backup(snap().entries, [], []))!;
  S.addEntries([E(4), E(2, { finish: 'foil' })]);
  const p = planReplace(snap(), old); assert.deepEqual(p.cards, [7, 1]);
  const undo = apply(p); assert.equal(total(), 1); undo(); assert.equal(total(), 7);
});
test('a damaged or newer backup is refused, and bad rows are named', () => {
  const good = JSON.parse(backup([{ ...E(1), id: uuid('1'), kind: 'entry', added: 1 }], [], []));
  assert.throws(() => readBackup(JSON.stringify({ ...good, version: 4 })), /newer version/);
  assert.throws(() => readBackup(JSON.stringify(good).slice(0, 200)), /damaged/);
  assert.equal(readBackup('1 Lightning Bolt'), null);
  const r = readBackup(JSON.stringify({ ...good, entries: [...good.entries, { ...good.entries[0], id: uuid('2'), qty: 2.5, name: 'Bolt' }, good.entries[0]] }))!;
  assert.deepEqual([r.entries.length, r.skipped.length, r.skipped[0]], [1, 2, '2.5 Bolt']);
});

test('the scan tray keeps doubts, and undo does not replace newer scans', () => {
  let t = addScan([], { print: 'a', finish: 'nonfoil', sure: true }, '1');
  t = addScan(t, { print: 'a', finish: 'nonfoil', sure: false }, '2');
  assert.deepEqual([t.length, t[0].qty, t[0].sure], [1, 2, false]);
  // One more copy and another card were read while the batch was being saved.
  const during = addScan(addScan(t, { print: 'a', finish: 'nonfoil', sure: true }, '3'), { print: 'c', finish: 'nonfoil', sure: true }, '4');
  assert.deepEqual(takeScans(during, t).map((s) => [s.print, s.qty]), [['c', 1], ['a', 1]]);
  assert.deepEqual(returnScans([{ ...t[0], key: '9', print: 'b' }], t).map((s) => s.print), ['b', 'a']);
});
test('each printing has its own line in a deck', () => {
  let c = S.addDeckCard([], { oid: 'x', board: 'main', print: 'lea', qty: 1 });
  c = S.addDeckCard(c, { oid: 'x', board: 'main', print: 'leb', qty: 1 });
  assert.equal(c.length, 2);
  c = S.addDeckCard(c, { oid: 'x', board: 'main', qty: 1 });
  assert.deepEqual(c.map((l) => l.qty), [2, 1], 'without a choice it joins the first line');
  assert.equal(S.setDeckCard(c, { oid: 'x', board: 'main', print: 'leb', qty: 0 }).length, 1);
});

// Places, covers and goals --------------------------------------------------------------------------------------

const { whereText, onPage, cleanPlace } = await import('../src/core/places.ts');
const { goalRows, goalRule } = await import('../src/core/goals.ts');
const at = (page: number, pocket: number, side?: 'back') => ({ page, pocket, ...(side ? { side } : {}) });
const bind = (n: string, more = {}): any => ({ id: uuid(n), kind: 'binder', name: n, color: '#5b6470', order: 0, added: 1, ...more });
const goal = (more = {}): any => ({ id: uuid('g'), kind: 'goal', name: 'G', set: '2xm', count: 'prints', variants: true, finish: 'any', added: 1, ...more });

test('one copy or the whole stack can be put in a pocket, and undone', () => {
  S.save([bind('Commander')]); S.addEntries([E(4)]);
  const { undo } = S.placeEntry(S.getData().entries[0], 'one', uuid('Commander'), at(7, 5)) as any;
  const placed = S.getData().entries.find((e) => e.place)!;
  assert.deepEqual([total(), placed.qty, whereText('Commander', placed.place)], [4, 1, 'Commander · Page 7 · Pocket 5']);
  assert.equal(S.getData().entries.find((e) => !e.place)!.binder, null, 'the other three stay where they were');
  undo(); assert.deepEqual(S.getData().entries.map((e) => [e.qty, e.place, e.binder]), [[4, undefined, null]]);
  S.placeEntry(S.getData().entries[0], 'all', uuid('Commander'), at(7, 5)); S.addEntries([E(1, { binder: uuid('Commander') })]);
  assert.deepEqual(S.getData().entries.map((e) => [e.qty, !!e.place]).sort(), [[1, false], [4, true]], 'a new copy has no pocket yet, so it is not filed with the rest');
  assert.equal(onPage(S.getData().entries, uuid('Commander'), 7).get(5)!.length, 1); assert.equal(onPage(S.getData().entries, uuid('Commander'), 7, 'back').size, 0);
});
test('a pocket does not follow a card to another binder', () => {
  S.save([bind('A'), bind('B')]); S.addEntries([E(1)]); S.placeEntry(S.getData().entries[0], 'one', uuid('A'), at(2, 3));
  const undo = S.moveEntries([S.getData().entries[0].id], uuid('B')); assert.equal(S.getData().entries[0].place, undefined);
  undo(); assert.deepEqual(S.getData().entries[0].place, at(2, 3));
  S.deleteBinder(uuid('A'), false); assert.deepEqual([S.getData().entries[0].binder, S.getData().entries[0].place], [null, undefined]);
});
test('two phones filing one card in different pockets are asked, and binder and pocket stay together', async () => {
  S.save([bind('A'), bind('B')]); S.addEntries([E(1)]); await C.signIn('al', 'x'); await C.sync();
  const id = S.getData().entries[0].id;
  S.placeEntry(S.getData().entries[0], 'one', uuid('A'), at(1, 1)); fromOtherPhone('al', id, (d) => ({ ...d, binder: uuid('B'), place: at(9, 9) })); await C.sync();
  let [e] = S.getData().entries; assert.deepEqual([e.binder, e.place, e.clash], [uuid('A'), at(1, 1), [{ field: 'binder', other: { binder: uuid('B'), place: at(9, 9) } }]]);
  S.settle(id, S.getData().entries[0].clash!.find((c) => c.field === 'binder')!, true); [e] = S.getData().entries; assert.deepEqual([e.binder, e.place, e.clash], [uuid('B'), at(9, 9), undefined]);
  // One phone files it, the other only regrades it.
  await C.sync(); S.updateEntries([{ ...S.getData().entries[0], condition: 'LP' }]); fromOtherPhone('al', id, (d) => ({ ...d, place: at(2, 2) })); await C.sync();
  [e] = S.getData().entries; assert.deepEqual([e.condition, e.place, e.clash], ['LP', at(2, 2), undefined]);
});
test('places, covers and goals survive a backup, and older backups leave goals alone', () => {
  S.save([bind('Commander', { cover: 'ember', label: 'Trade', pinned: true, pockets: 12 }), goal(), goal({ id: uuid('g2'), name: 'L', set: undefined, list: [{ oid: bolt.card.oid }], count: 'cards' })]);
  S.addEntries([E(2)]); S.placeEntry(S.getData().entries[0], 'all', uuid('Commander'), at(3, 11, 'back'));
  const all = { ...snap(), goals: structuredClone(S.getData().goals) }, file = readBackup(backup(all.entries, all.binders, all.decks, all.goals))!;
  assert.deepEqual([compareBackup(all, file).exact, file.skipped], [true, []]);
  assert.deepEqual(compareBackup(all, { ...file, entries: file.entries.map((e) => ({ ...e, place: at(3, 12, 'back') })) }).different, ['2 Lightning Bolt: location'].map((x) => x.replace('Lightning Bolt', file.entries[0].name ?? 'card')));
  S.save([], [uuid('g2')]); const p = planMissing({ ...snap(), goals: S.getData().goals }, file, S.newId); assert.deepEqual([p.newGoals, p.put.length], [['L'], 1]);
  const old = readBackup(JSON.stringify({ ...JSON.parse(backup(all.entries, all.binders, all.decks)), goals: undefined }))!;
  assert.equal(old.goals, undefined); assert.deepEqual(planReplace({ ...snap(), goals: S.getData().goals }, old).remove, []);
  assert.deepEqual(planReplace({ ...snap(), goals: S.getData().goals }, { ...file, goals: [] }).lostGoals, ['G']);
  assert.deepEqual([cleanPlace({ page: 0, pocket: 1 }), cleanPlace({ page: 1, pocket: 13 }), cleanPlace({ divider: ' Red ' })], [undefined, undefined, { divider: 'Red' }]);
});
test('a goal counts owned copies only, and spares do not fill other gaps', () => {
  const rows = (g: any) => goalRows(db, g, S.getData().entries), got = (g: any) => rows(g).filter((r) => r.have).length;
  S.save([goal()]); assert.equal(S.getData().entries.length, 0, 'making a goal adds no cards');
  assert.equal(got(goal()), 0); S.addEntries([E(4)]); assert.equal(got(goal()), 1);
  const all = rows(goal()).length; assert.ok(all > 1);
  S.addEntries([E(1, { finish: 'foil' })]); assert.equal(got(goal()), 1, 'a foil of the same printing is the same slot unless foils count separately');
  assert.ok(rows(goal({ finish: 'both' })).length > all); assert.equal(got(goal({ finish: 'both' })), 2); assert.equal(got(goal({ finish: 'foil' })), 1);
  const m10 = db.printBySetNumber('m10', '146')!, list = { set: undefined, list: [{ oid: bolt.card.oid, print: m10.id }, { oid: bolt.card.oid, print: bolt.id }, { oid: bolt.card.oid, print: bolt.id }] };
  assert.deepEqual([rows(goal({ ...list, count: 'cards' })).length, got(goal({ ...list, count: 'cards' }))], [1, 1], 'any edition fills a card');
  assert.deepEqual([rows(goal(list)).length, got(goal(list))], [2, 1], 'the same printing listed twice is one slot');
  assert.equal(goalRule(db, goal({ variants: false })), 'One of each printing in Double Masters. Showcase, borderless, promo and other variants are left out. Any finish counts.');
});
test('cards added to a goal on two phones are all kept', () => {
  const L = (...l: string[]) => goal({ set: undefined, list: l.map((oid) => ({ oid })) });
  assert.deepEqual((merge(L('a', 'b'), L('a', 'b', 'c'), L('b', 'd')) as any).list.map((x: any) => x.oid).sort(), ['b', 'c', 'd']);
});

// Saved searches -----------------------------------------------------------------------------------------------

const { NEW_RULE, readRule } = await import('../src/core/rule.ts');
const look = (n: string, more = {}): any => ({ id: uuid(`s-${n}`), kind: 'search', name: n, rule: { ...NEW_RULE, text: n }, added: 1, ...more });
test('saved searches survive a backup, and older backups leave them alone', () => {
  S.save([bind('A'), look('elves', { shelf: true, cover: 'ember', pinned: true }), look('in a', { rule: { ...NEW_RULE, not: [`binder:${uuid('A')}`] } })]); S.addEntries([E(2)]);
  const all = { ...snap(), goals: [], searches: structuredClone(S.getData().searches) }, text = backup(all.entries, all.binders, all.decks, [], all.searches), file = readBackup(text)!;
  assert.deepEqual([compareBackup(all, file).exact, file.skipped, file.searches!.length], [true, [], 2]);
  assert.deepEqual(compareBackup(all, { ...file, searches: file.searches!.map((s) => (s.name === 'elves' ? { ...s, rule: { ...s.rule, text: 'goblins' } } : s)) }).different, ['Saved search “elves”: what it looks for']);
  // Into a collection whose binder has the same name but another id, the search follows the binder.
  const p = planMissing({ entries: [], binders: [bind('other', { name: 'A' })], decks: [], searches: [] }, file, S.newId);
  assert.deepEqual([p.newSearches.sort(), (p.put.find((x: any) => x.name === 'in a') as any).rule.not], [['elves', 'in a'], [`binder:${uuid('other')}`]]);
  const old = readBackup(JSON.stringify({ ...JSON.parse(text), searches: undefined }))!;
  assert.deepEqual(planReplace({ ...snap(), searches: S.getData().searches }, old).remove, []);
  assert.deepEqual(planReplace({ ...snap(), searches: S.getData().searches }, { ...file, searches: [] }).lostSearches.sort(), ['elves', 'in a']);
  const odd = readBackup(JSON.stringify({ ...JSON.parse(text), searches: [{ ...look('new'), rule: { v: 9, text: 'x' } }, { id: 'x' }] }))!;
  assert.deepEqual([odd.searches, odd.skipped], [[], ['Saved search “new”', 'A damaged saved search']]);
});
test('a search changed on two phones asks which to keep, and deleting one changes no card', async () => {
  S.save([look('elves')]); S.addEntries([E(3)]); await C.signIn('al', 'x'); await C.sync();
  const id = S.getData().searches[0].id, cards = JSON.stringify(S.getData().entries);
  S.save([{ ...S.getData().searches[0], rule: { ...NEW_RULE, text: 'goblins' } }]); fromOtherPhone('al', id, (d) => ({ ...d, pinned: true, rule: { ...NEW_RULE, text: 'angels' } })); await C.sync();
  const [s] = S.getData().searches; assert.deepEqual([s.rule.text, s.pinned, s.clash!.map((c) => c.field)], ['goblins', true, ['rule']]);
  S.settle(id, S.getData().searches[0].clash!.find((c) => c.field === 'rule')!, true); assert.equal(S.getData().searches[0].rule.text, 'angels'); assert.ok(readRule(S.getData().searches[0].rule));
  S.save([], [id]); await C.sync(); assert.equal(S.getData().searches.length, 0); assert.equal(JSON.stringify(S.getData().entries), cards);
});
test('recent searches belong to one person, and go when they sign out', async () => {
  const R = await import('../src/store/recent.ts'), lists = () => [...kept.keys()].filter((k) => k.includes('recent-searches'));
  await C.forget();
  R.remember({ ...NEW_RULE, text: 'elves' }); R.remember({ ...NEW_RULE, text: ' Elves' }); R.remember(NEW_RULE);
  const read = (who: string) => JSON.parse(localStorage.getItem(`mtg-archive-recent-searches:${who}`) ?? '{"list":[]}').list.map((r: any) => r.text);
  assert.deepEqual(read('device'), [' Elves'], 'the same search is kept once, and an empty one not at all');
  await C.signIn('al', 'x'); R.remember({ ...NEW_RULE, text: 'goblins' }); assert.equal(lists().length, 2);
  await C.signOut(); assert.deepEqual([lists().length, read('device')], [1, [' Elves']]);
  await S.saved(); await new Promise((r) => setTimeout(r, 5)); assert.equal(C.getCloud().ownerId, undefined, 'nothing more is kept under the account that left');
  R.keepRecent(false); R.remember({ ...NEW_RULE, text: 'angels' }); assert.deepEqual(read('device'), []); R.keepRecent(true);
});

// Corrections ------------------------------------------------------------------------------------------------------

const settled = async (...s: (typeof S)[]) => { await Promise.all(s.map((x) => x.saved())); await new Promise((r) => setTimeout(r, 30)); };
const onDisk = () => [...disk.items.values()].filter((x) => !x.deleted && x.kind === 'entry').map((x) => x.data.qty);
const tab = async () => { const T = await import(`../src/store/store.ts?tab=${Math.random()}`) as typeof S; await T.loadStore(); return T; };
const correct = (s: typeof S, qty: number) => s.editEntry(s.getData().entries[0], { qty });

test('two tabs that both correct four copies to two leave two, on the device too', async () => {
  S.addEntries([E(4)]); await S.saved();
  const T = await tab();
  correct(S, 2); correct(T, 2); await settled(S, T);
  const again = await tab();
  assert.deepEqual([total(), T.getData().entries[0].qty, again.getData().entries[0].qty, onDisk()], [2, 2, 2, [2]]);
  assert.equal(S.getData().entries[0].clash, undefined);
  const { undo } = correct(S, 1)!; await settled(S, T); T.addEntries([E(1)]); await settled(S, T); undo(); await settled(S, T);
  assert.deepEqual([total(), onDisk()], [3, [3]], 'undoing a correction keeps the copy added since');
});
test('two tabs that correct a count differently keep both numbers and ask', async () => {
  for (const other of [true, false]) {
    await S.clearStore(); S.addEntries([E(4)]); await S.saved();
    const T = await tab();
    correct(S, 1); correct(T, 3); await settled(S, T);
    const again = await tab(), [e] = again.getData().entries;
    assert.equal(e.clash?.length, 1); assert.deepEqual([e.qty, otherCount(e, e.clash![0])].sort(), [1, 3]);
    assert.deepEqual([S.getData().entries[0], T.getData().entries[0]], [e, e]);
    // A copy added while the question waits counts toward either answer.
    again.updateEntries([{ ...e, qty: e.qty + 1 }]); await settled(S, T, again);
    const [now] = S.getData().entries, want = other ? otherCount(now, now.clash![0]) : now.qty; assert.deepEqual([now.qty, otherCount(now, now.clash![0])].sort(), [2, 4]);
    S.settle(now.id, now.clash![0], other); await settled(S, T, again);
    assert.deepEqual([onDisk(), T.getData().entries[0].clash], [[want], undefined]);
  }
});
test('correcting a count again answers the question', async () => {
  S.addEntries([E(4)]); await S.saved(); const T = await tab();
  correct(S, 1); correct(T, 3); await settled(S, T); correct(S, 2); await settled(S, T);
  assert.deepEqual([onDisk(), T.getData().entries[0].clash], [[2], undefined]);
});
test('a sheet left open saves only what was changed on it', () => {
  S.addEntries([E(1)]); const [opened] = S.getData().entries;
  S.addEntries([E(2)]); S.editEntry(opened, { qty: 1, condition: 'LP' });
  assert.deepEqual([total(), S.getData().entries[0].condition], [3, 'LP'], 'the two copies added meanwhile stay');
});
test('phones that correct a count while offline agree when they are back', async () => {
  const set = (n: number) => (d: any) => ({ ...d, qty: n, counted: { id: `other-${n}`, qty: n } });
  for (const [mine, theirs, added, want, asks] of [[2, 2, 0, 2, false], [2, 2, 1, 3, false], [1, 3, 0, 1, true], [2, 4, 0, 2, true], [6, 5, 0, 6, true]] as const) {
    await C.forget(); cloud.rows.clear();
    S.addEntries([E(4)]); await C.signIn('al', 'x'); await C.sync(); const id = S.getData().entries[0].id;
    cloud.offline = true; correct(S, mine); if (added) S.addEntries([E(added)]); await C.sync(); await S.saved();
    fromOtherPhone('al', id, set(theirs)); cloud.offline = false; await C.sync(); await C.sync();
    const [e] = S.getData().entries;
    assert.deepEqual([e.qty, !!e.clash, cloudTotal('al'), onDisk()], [want, asks, want, [want]], `${mine} and ${theirs}`);
    if (asks) { assert.equal(otherCount(e, e.clash![0]), theirs); S.settle(id, e.clash![0], true); await C.sync(); assert.deepEqual([cloudTotal('al'), table('al').get(id)!.data.clash], [theirs, undefined]); }
  }
});
test('a lost answer after a correction does not apply it twice', async () => {
  S.addEntries([E(4)]); await C.signIn('al', 'x'); await C.sync(); const id = S.getData().entries[0].id;
  correct(S, 2); cloud.loseAnswer = true; await C.sync(); fromOtherPhone('al', id, (d) => ({ ...d, qty: d.qty + 1 })); await C.sync(); await C.sync();
  assert.deepEqual([total(), cloudTotal('al'), S.getData().entries[0].clash], [3, 3, undefined]);
});
test('removing a card another phone has just recounted asks before it goes', async () => {
  S.addEntries([E(4)]); await C.signIn('al', 'x'); await C.sync(); const id = S.getData().entries[0].id;
  S.updateEntries([{ ...S.getData().entries[0], qty: 0 }]); fromOtherPhone('al', id, (d) => ({ ...d, qty: 2, counted: { id: 'o', qty: 2 } })); await C.sync();
  const [e] = S.getData().entries; assert.deepEqual([e.qty, otherCount(e, e.clash![0])], [2, 0]);
  S.settle(id, e.clash![0], true); await C.sync(); assert.deepEqual([total(), cloudTotal('al')], [0, 0]);
});
test('deck counts set differently are asked about, on every board', async () => {
  for (const board of ['main', 'side', 'command'] as const) for (const [a, b, want, other] of [[1, 3, 1, 3], [2, 2, 2, null], [5, 6, 5, 6], [0, 3, 3, 0]] as const) {
    await S.clearStore(); const line = { oid: bolt.card.oid, board, name: 'Lightning Bolt' };
    S.save([{ id: uuid('d'), kind: 'deck', name: 'D', format: 'modern', cards: [{ ...line, qty: 4 }, { oid: uuid('z'), board: 'main', qty: 1 }], added: 1, edited: 1 }]); await S.saved();
    const T = await tab(), set = (s: typeof S, qty: number) => s.editDeck(uuid('d'), (d) => ({ ...d, cards: S.countDeckCard(d.cards, { ...line, qty }) }));
    set(S, a); await S.saved(); set(T, b); await settled(S, T);
    const [d] = (await tab()).getData().decks, l = d.cards.find((c) => c.oid === line.oid)!;
    assert.equal(d.cards.length, 2); assert.deepEqual([l.board, d.clash?.length ?? 0], [board, other === null ? 0 : 1], `${a} and ${b}`);
    const both = d.clash ? [l.qty, otherCount(d, d.clash[0])].sort() : [l.qty]; assert.deepEqual(both, [want, other].filter((x) => x !== null).sort());
    if (d.clash) {
      const most = Math.max(...both); S.settle(d.id, d.clash[0], l.qty !== most); await settled(S, T);
      assert.deepEqual([T.getData().decks[0].clash, T.getData().decks[0].cards.find((c) => c.oid === line.oid)!.qty], [undefined, most]);
    }
  }
});
test('two changes to a deck never leave an empty line, even from an older version of the app', () => {
  const d = (qty: number) => ({ id: 'd', kind: 'deck', name: 'D', format: 'modern', added: 1, edited: 1, cards: [{ oid: 'x', board: 'main', qty }] }) as Deck;
  const out = merge(d(4), d(1), d(3)) as Deck; assert.deepEqual([out.cards[0].qty, otherCount(out, out.clash![0])], [1, 3]);
});

// Backups of unfinished questions ----------------------------------------------------------------------------------

const everything = () => { const { entries, binders, decks, goals, searches } = S.getData(); return { entries, binders, decks, goals, searches }; };
test('a backup keeps every unanswered question, and a missing one is not an exact match', async () => {
  const rule = (text: string) => readRule({ v: 1, text });
  const it = (x: any) => ({ id: uuid(x.kind), added: 1, ...x });
  const list = [
    it({ kind: 'binder', name: 'A', color: '#5b6470', order: 0, clash: [{ field: 'name', other: { name: 'B' } }] }),
    { ...E(1), ...it({ kind: 'entry' }), name: 'Lightning Bolt', binder: uuid('binder'), counted: { id: 'c1', qty: 1 }, clash: [{ field: 'condition', other: { condition: 'HP' } }, { field: 'qty', other: { qty: 3 }, at: 1, over: 'c1' }, { field: 'binder', other: { binder: null, place: null } }, { field: 'print', other: { print: uuid('p'), oid: bolt.card.oid, name: 'Lightning Bolt', set: 'lea', num: '1' } }] },
    it({ kind: 'deck', name: 'D', format: 'modern', edited: 1, cards: [{ oid: bolt.card.oid, qty: 1, board: 'main' }], clash: [{ field: 'format', other: { format: 'legacy' } }, { field: 'qty', other: { qty: 3 }, at: 1, over: '', line: `${bolt.card.oid}/main/` }] }),
    it({ kind: 'goal', name: 'G', set: 'lea', count: 'cards', variants: false, finish: 'any', clash: [{ field: 'name', other: { name: 'H' } }] }),
    it({ kind: 'search', name: 'S', rule: rule('elves'), clash: [{ field: 'rule', other: { rule: rule('goblins') } }] }),
  ] as Item[];
  S.save(list); await S.saved(); const now = everything();
  const text = backup(now.entries, now.binders, now.decks, now.goals, now.searches), file = readBackup(text)!;
  assert.deepEqual(file.skipped, []); assert.equal(compareBackup(now, file).exact, true);
  for (const k of ['entries', 'binders', 'decks', 'goals', 'searches'] as const) {
    const r = compareBackup(now, { ...file, [k]: (file[k] as any[]).map(({ clash, ...x }) => x) });
    assert.deepEqual([r.exact, r.different.length], [false, 1], k); assert.match(r.different[0], /unanswered question/);
  }
  // Both the file and the copy set aside automatically bring them back, after closing and reopening too.
  await keepSafety('test', now, null);
  for (const from of [text, (await listSafety(null))[0].text]) for (const plan of [planReplace, (n: any, b: any) => planMissing(n, b, S.newId)]) {
    await S.clearStore(); const p = plan(everything(), readBackup(from)!); S.save(p.put, p.remove); await S.saved();
    const back = (await tab()).getData(); assert.equal(compareBackup(back, file).exact, true);
    assert.deepEqual(back.entries[0].clash, now.entries[0].clash); assert.deepEqual(back.decks[0].clash, now.decks[0].clash);
  }
  const bad = JSON.parse(text); bad.entries[0].clash[0].other = { condition: 'nonsense' };
  assert.deepEqual(readBackup(JSON.stringify(bad))!.skipped, ['A question about Lightning Bolt']);
});
test('two phones that put back the same backup end up with its numbers', async () => {
  S.addEntries([E(1)]); S.save([{ id: uuid('d'), kind: 'deck', name: 'D', format: 'modern', cards: [{ oid: bolt.card.oid, qty: 1, board: 'main' }], added: 1, edited: 1 }]);
  const old = readBackup(backup(snap().entries, [], snap().decks))!;
  S.addEntries([E(6)]); S.editDeck(uuid('d'), (d) => ({ ...d, cards: S.addDeckCard(d.cards, { ...d.cards[0], qty: 3 }) })); await S.saved(); const T = await tab();
  for (const s of [S, T]) { const p = planReplace(s.getData(), old); s.save(p.put, p.remove); }
  await settled(S, T); assert.deepEqual([onDisk(), T.getData().decks[0].cards[0].qty, T.getData().entries[0].clash], [[1], 1, undefined]);
});
test('two binders with one name are never taken for each other', () => {
  const bind = (id: string, more = {}): any => ({ id: uuid(id), kind: 'binder', name: 'Blue', color: '#2f68b4', order: 0, added: 1, ...more }), red = bind('b2', { color: '#c2452d' });
  const at = (b: string, binders = [bind('b1'), red]) => ({ entries: [{ ...E(1, { binder: uuid(b), name: 'Lightning Bolt', place: { page: 7, pocket: 5 } }), id: uuid('e'), kind: 'entry', added: 1 } as Entry], binders, decks: [] });
  assert.deepEqual(compareBackup(at('b1'), at('b2')).different, ['1 Lightning Bolt: binder']);
  assert.equal(compareBackup(at('b1'), at('b1')).exact, true);
  // With new ids there's nothing to tell them apart by, and the check says so.
  const r = compareBackup(at('b3', [bind('b3'), bind('b4')]), at('b1')); assert.equal(r.exact, false); assert.deepEqual(r.unclear, ['Binder “Blue”: 2 in the file, 2 here']);
  assert.equal(compareBackup(at('b3', [bind('b3')]), at('b1', [bind('b1')])).exact, true, 'one on each side is clear');
  const p = planMissing({ ...at('b3', [bind('b3'), bind('b4')]), entries: [] }, at('b2'), S.newId);
  assert.deepEqual([p.put.filter((x) => x.kind === 'binder').length, (p.put.find((x) => x.kind === 'entry') as Entry).binder], [2, uuid('b2')], 'so it comes back as its own binder');
});

// Goals and spreadsheets that outlive the card database ------------------------------------------------------------

const { collectionCsv, goalCsv, goalText } = await import('../src/core/exporters.ts');
const { importAny } = await import('../src/core/importers.ts');
const { layoutFor, readPlace, wrongPlace } = await import('../src/core/places.ts');
const { refOf } = await import('../src/core/resolve.ts');
test('a goal keeps cards the database has lost, and picks them up again when they return', () => {
  const m10 = db.printBySetNumber('m10', '146')!, ref = (p: any) => refOf(p);
  const gone = { oid: bolt.card.oid, print: uuid('gone'), name: 'Lightning Bolt', set: 'xyz', num: '9' }, card = { oid: uuid('no card'), print: uuid('no print'), name: 'Lost Card', set: 'xyz', num: '10' };
  const g = (list: any[], more = {}) => goal({ set: undefined, list, ...more }), mine = [E(1)];
  const rows = goalRows(db, g([ref(bolt), gone, card]), mine);
  assert.deepEqual(rows.map((r) => [r.name, r.print?.set.code, r.lost?.num, r.have]), [['Lightning Bolt', '2xm', undefined, 1], ['Lightning Bolt', undefined, '9', 0], ['Lost Card', undefined, '10', 0]]);
  assert.equal(goalText(rows.slice(1)), '1 Lightning Bolt (XYZ) 9\n1 Lost Card (XYZ) 10\n');
  // Its copies still count while it's away, and the goal is whole again once the printing can be found.
  assert.equal(goalRows(db, g([gone]), [E(2, { print: gone.print, set: 'xyz', num: '9' })])[0].have, 2);
  const moved = goalRows(db, g([{ ...ref(m10), print: uuid('old id') }]), [E(1, { print: m10.id })])[0]; assert.deepEqual([moved.print?.id, moved.have, moved.lost], [m10.id, 1, undefined]);
  // When any printing will do, a lost printing changes nothing.
  const any = goalRows(db, g([gone, card], { count: 'cards' }), mine); assert.deepEqual(any.map((r) => [!!r.lost, r.have]), [[false, 1], [true, 0]]);
  // It survives being saved and backed up as it was.
  S.save([g([gone, card])]); const now = everything(); assert.deepEqual((readBackup(backup([], [], [], now.goals))!.goals as any)[0].list, [gone, card]);
});
test('a goal’s missing list says which finish is needed', () => {
  const m10 = db.printBySetNumber('m10', '146')!, etched = db.printBySetNumber('mh3', '303');
  const rows = goalRows(db, goal({ set: undefined, list: [refOf(m10)], finish: 'both' }), []);
  assert.equal(goalText(rows), '1 Lightning Bolt (M10) 146\n1 Lightning Bolt (M10) 146 *F*\n');
  const back = importAny(db, goalCsv(rows)).rows; assert.deepEqual(back.map((r) => [r.print?.id, r.finish, r.changed]), [[m10.id, 'nonfoil', undefined], [m10.id, 'foil', undefined]]);
  assert.doesNotMatch(goalText(goalRows(db, goal({ set: undefined, list: [refOf(m10)] }), [])), /\*/, 'any finish says nothing');
  if (etched) assert.ok(goalRows(db, goal({ set: undefined, list: [refOf(etched)], finish: 'foil' }), []).length);
  // A foil goal for a card never points at a printing that has no foil.
  const alpha = db.printBySetNumber('lea', '161')!, foil = goalRows(db, goal({ set: undefined, list: [refOf(alpha)], count: 'cards', finish: 'foil' }), []); assert.ok(foil[0].print!.finishes & 2);
});
test('pages, pockets and dividers survive a spreadsheet', () => {
  const binders = [bind('A', { pockets: 12 }), bind('B', { box: true }), bind('C', { name: 'A', color: '#c2452d' })];
  const list = [E(1, { binder: uuid('A'), place: at(7, 12, 'back') }), E(2, { binder: uuid('B'), place: { divider: 'Red, rares' } }), E(3, { binder: uuid('A') }), E(4)].map((e, i) => ({ ...e, id: uuid(`e${i}`), kind: 'entry' as const, added: 1 }));
  const csv = collectionCsv(db, list, binders, 'full'), rows = importAny(db, csv).rows;
  assert.deepEqual(rows.map((r) => [r.qty, r.binder, r.place, r.layout, r.changed]), [[1, 'A (gray)', at(7, 12, 'back'), '12 pockets', undefined], [2, 'B', { divider: 'Red, rares' }, 'Box', undefined], [3, 'A (gray)', undefined, '12 pockets', undefined], [4, undefined, undefined, undefined, undefined]]);
  assert.match(csv, /Page 7 back · Pocket 12/, 'and can still be read by eye');
  for (const p of [at(7, 5), at(1, 1, 'back'), { divider: 'A to F' }]) assert.deepEqual(readPlace(whereText('x', p).slice(4)), p);
  assert.equal(importAny(db, 'Name,Binder,Page,Pocket\nLightning Bolt,A,7,40').rows[0].changed?.includes('can’t be used'), true);
  assert.deepEqual([wrongPlace({ pockets: 9 }, at(1, 12)), wrongPlace({ box: true }, at(1, 1)), wrongPlace({}, at(1, 9))].map(Boolean), [true, true, false]);
  assert.deepEqual([layoutFor([at(1, 12)]), layoutFor([{ divider: 'x' }]), layoutFor([at(1, 2)]), layoutFor([at(1, 2)], '4 pockets'), layoutFor([], 'Box')], [{ pockets: 12 }, { box: true }, {}, { pockets: 4 }, { box: true }]);
});
test('a confirmed printing doesn’t vouch for a doubtful scan that comes later', () => {
  const s = { print: 'p', finish: 'nonfoil' as const, sure: true };
  const t = [{ ...s, key: 'a', qty: 1, picked: true }];
  assert.deepEqual(addScan(t, { ...s, sure: false }, 'b').map((x) => [x.key, x.qty, !!x.picked]), [['b', 1, false], ['a', 1, true]]);
  assert.deepEqual(addScan(t, s, 'b', true).length, 2, 'or one that looks like another printing');
  assert.deepEqual(addScan(t, s, 'b').map((x) => x.qty), [2], 'a certain one needs no look, so it joins');
});
const alpha = db.printBySetNumber('lea', '161')!, m10 = db.printBySetNumber('m10', '146')!, comes = (print: string, finish: string) => { const p = db.printById(print); return p && !!(p.finishes & { nonfoil: 1, foil: 2, etched: 4 }[finish]!); }, pair = (e: any) => [db.printById(e.print)!.set.code, e.finish];
test('corrections, added copies and answers at random always agree, and never lose the card', async () => {
  const T = await import(`../src/store/store.ts?tab=${Math.random()}`) as typeof S, oid = bolt.card.oid;
  setFits(comes);
  let r = 11; const rnd = (n: number) => (r = (r * 16807) % 2147483647) % n;
  for (let round = 0; round < 40; round++) {
    await C.forget(); cloud.rows.clear(); await new Promise((z) => setTimeout(z, 5)); await T.loadStore(); await T.catchUp();
    S.addEntries([E(4)]); S.save([{ id: uuid('d'), kind: 'deck', name: 'D', format: 'modern', cards: [{ oid, qty: 4, board: 'side' }], added: 1, edited: 1 }]);
    await C.signIn('al', 'x'); await C.sync(); await new Promise((z) => setTimeout(z, 15)); const id = S.getData().entries[0].id;
    // Taking copies out one at a time in two places can rightly leave none. In every other round the card has to stay.
    const takes = round % 4 === 0;
    for (let k = 0; k < 20; k++) {
      const X = rnd(2) ? S : T, n = 1 + rnd(4), a = rnd(12), [e] = X.getData().entries, [d] = X.getData().decks;
      if (!e) { await new Promise((z) => setTimeout(z, rnd(4))); continue; }
      if (a < 2) X.editEntry(e, { qty: n });
      else if (a < 4) X.editEntry(e, [{ condition: (['NM', 'LP', 'HP'] as const)[rnd(3)] }, { note: ['signed', 'unsigned', 'paid'][rnd(3)] }, { finish: comes(e.print, 'foil') && rnd(2) ? 'foil' as const : 'nonfoil' as const }, ((p) => ({ ...refOf(p), finish: comes(p.id, e.finish) ? e.finish : 'nonfoil' as const }))(rnd(2) ? alpha : m10)][rnd(4)]);
      else if (a < 6) X.editDeck(d.id, (x) => ({ ...x, cards: X.countDeckCard(x.cards, { oid, board: 'side', qty: n }) }));
      else if (a < 7) X.stepEntry(e.id, takes && rnd(2) ? -1 : 1);
      else if (a < 8 && !table('al').get(id)!.deleted) fromOtherPhone('al', id, (x) => ({ ...x, qty: n, counted: { id: `o${round}-${k}`, qty: n } }));
      else if (a < 9) { const q = e.clash?.[0]; if (q) X.settle(id, q, !!rnd(2) && (q.field !== 'qty' || otherCount(e, q) > 0)); }
      else if (a < 10) void C.sync(); else await new Promise((z) => setTimeout(z, rnd(4)));
    }
    for (let i = 0; i < 3; i++) { await settled(S, T); await C.sync(); } await new Promise((z) => setTimeout(z, 10));
    const all = [S.getData(), T.getData(), { entries: [disk.items.get(id).data].filter(Boolean), decks: [disk.items.get(uuid('d')).data] }, { entries: [table('al').get(id)!.data].filter(Boolean), decks: [table('al').get(uuid('d'))!.data] }];
    for (const x of all) assert.deepEqual([x.entries, x.decks], [all[0].entries, all[0].decks], `round ${round}`);
    assert.equal(S.pendingItems().length, 0); if (takes && !all[0].entries.length) continue;
    assert.ok(all[0].entries.length === 1 && all[0].entries[0].qty > 0 && all[0].decks[0].cards.length === 1 && all[0].decks[0].cards[0].qty > 0, `round ${round}`);
    // Whatever was chosen, the card in use is one that was made, and so is the one in any open question about it.
    const now = all[0].entries[0], real = (x: any) => comes(x.print, x.finish); assert.ok(real(now) && (now.clash ?? []).every((c: any) => c.field !== 'print' || real({ ...now, ...c.other }) || !('finish' in c.other)), `round ${round}: ${JSON.stringify(now)}`);
  }
  setFits(() => undefined);
});

// Two tabs filing, removing and adding -------------------------------------------------------------------------------

const X = uuid('X'), loose = (s = S) => s.getData().entries.find((e) => !e.place)!, rowsOnDisk = () => [...disk.items.values()].filter((x) => !x.deleted && x.kind === 'entry').map((x) => x.data as Entry);
const shown = () => rowsOnDisk().filter((e) => e.qty > 0).map((e) => [e.qty, e.place?.pocket ?? 0]).sort();
const owedOnDisk = () => rowsOnDisk().reduce((n, e) => n + Math.min(0, e.qty), 0);
const filed = async (n: number) => { await S.clearStore(); S.save([bind('X')]); S.addEntries([E(n, { binder: X })]); await S.saved(); return tab(); };
const put = (s: typeof S, which: 'one' | 'all', pocket: number, opened = loose(s)) => s.placeEntry(opened, which, X, at(1, pocket)) as any;

test('filing from a form opened earlier counts from the copies there are now', async () => {
  let T = await filed(2), opened = loose(); T.addEntries([E(1, { binder: X })]); await settled(S, T);
  put(S, 'one', 2, opened); await settled(S, T); assert.deepEqual(shown(), [[1, 2], [2, 0]]);
  T = await filed(2); opened = loose(); T.stepEntry(opened.id, -1); await settled(S, T);
  put(S, 'one', 2, opened); await settled(S, T); assert.deepEqual(shown(), [[1, 2]]);
  T = await filed(2); opened = loose(); T.stepEntry(opened.id, 1); await settled(S, T);
  put(S, 'all', 2, opened); await settled(S, T); assert.deepEqual(shown(), [[3, 2]], 'all of them means all there are');
  // Gone, or somewhere else: nothing is moved until the user has seen that.
  T = await filed(2); opened = loose(); put(T, 'all', 5); await settled(S, T);
  assert.deepEqual([put(S, 'one', 2, opened), shown()], [{ problem: 'changed' }, [[2, 5]]]);
  T.removeEntries([opened.id]); await settled(S, T); assert.deepEqual([put(S, 'one', 2, opened), shown()], [{ problem: 'gone' }, []]);
});
test('two tabs filing copies at the same moment never add any', async () => {
  for (const second of [1, 2]) for (const first of [0, 1]) {
    const T = await filed(2), [a, b] = first ? [T, S] : [S, T];
    const undo = put(a, 'one', 1).undo; put(b, 'one', second); await settled(S, T);
    assert.deepEqual([shown(), owedOnDisk()], [[[1, 1], [1, second]], 0], `pocket ${second}`);
    const again = await tab(); assert.equal(again.getData().entries.reduce((n, e) => n + e.qty, 0), 2, 'after opening again');
    undo(); await settled(S, T); assert.deepEqual(shown(), [[1, 0], [1, second]], 'undo puts one back'); undo(); await settled(S, T); assert.equal(shown().length, 2);
  }
});
test('moving more copies than there were is asked about, and the answer sets it right', async () => {
  for (const answer of ['take', 'keep'] as const) {
    const T = await filed(3); for (const s of [S, T]) { put(s, 'one', s === S ? 1 : 2); put(s, 'one', s === S ? 1 : 2); } await settled(S, T);
    assert.deepEqual([shown(), owedOnDisk()], [[[2, 1], [2, 2]], -1]);
    const [owed] = T.getData().emptied; assert.equal(owed.qty, -1); const l = T.candidates(owed); assert.equal(l.length, 2);
    // It's kept by a backup, and a file without it isn't a match.
    const now = { ...S.getData() }, file = readBackup(backup(now.entries, now.binders, now.decks, [], [], now.emptied))!; assert.deepEqual([file.skipped, file.owed!.length, compareBackup(now, file).exact, compareBackup(now, { ...file, owed: [] }).exact], [[], 1, true, false]);
    const undo = T.settleOwed(owed.id, answer === 'take' ? l.find((e) => e.place!.pocket === 2)!.id : null); await settled(S, T);
    assert.deepEqual([shown(), owedOnDisk()], answer === 'take' ? [[[1, 2], [2, 1]], 0] : [[[2, 1], [2, 2]], 0]);
    undo(); await settled(S, T); assert.deepEqual([shown(), owedOnDisk()], [[[2, 1], [2, 2]], -1]);
    await S.clearStore(); const p = planReplace(S.getData(), file); S.save(p.put, p.remove); await S.saved(); assert.equal(owedOnDisk(), -1, 'and comes back from it');
  }
  // Removed in one tab while the other files a copy of it.
  const T = await filed(2); S.removeEntries([loose().id]); put(T, 'one', 1); await settled(S, T); assert.deepEqual([shown(), owedOnDisk()], [[[1, 1]], -1]);
});
test('joining the same stack from two tabs is not two lots of cards', async () => {
  const T = await filed(2); S.addEntries([E(1, { binder: X, condition: 'LP' })]); await settled(S, T);
  for (const s of [S, T]) s.editEntry(s.getData().entries.find((e) => e.condition === 'LP')!, { condition: 'NM' });
  await settled(S, T); assert.equal(rowsOnDisk().reduce((n, e) => n + e.qty, 0), 3); assert.equal(owedOnDisk(), -1);
});
test('a form left open on removed cards brings nothing back', async () => {
  const T = await filed(2), opened = loose(); T.removeEntries([opened.id]); await settled(S, T);
  assert.deepEqual([S.editEntry(opened, { condition: 'LP' }), S.stepEntry(opened.id, 1), S.fateOf(opened.id)], [null, null, 'removed']);
  await settled(S, T); assert.deepEqual(shown(), []); assert.equal((await tab()).getData().entries.length, 0);
  // The same goes for a binder, goal or search.
  const b = S.getData().binders[0]; T.save([], [b.id]); await settled(S, T); assert.equal(S.saveEdited(b, { ...b, name: 'Z' }), null); assert.equal(S.getData().binders.length, 0);
  S.save([b]); await settled(S, T); T.save([{ ...b, label: 'Trade' }]); await settled(S, T); S.saveEdited(b, { ...b, name: 'Z' }); assert.deepEqual([S.getData().binders[0].name, S.getData().binders[0].label], ['Z', 'Trade']);
});
test('undoing a move leaves alone copies that were removed since', async () => {
  const T = await filed(2), { undo } = put(S, 'one', 1); await settled(S, T);
  T.removeEntries([T.getData().entries.find((e) => e.place)!.id]); await settled(S, T); undo(); await settled(S, T); assert.deepEqual(shown(), [[1, 0]]);
});
const TAGS = [uuid('t1'), uuid('t2')];
test('copies filed, tagged and added at random in two tabs and on a phone always add up', async () => {
  const T = await import(`../src/store/store.ts?tab=${Math.random()}`) as typeof S; let r = 23; const rnd = (n: number) => (r = (r * 16807) % 2147483647) % n;
  for (let round = 0; round < 60; round++) {
    await C.forget(); cloud.rows.clear(); await new Promise((z) => setTimeout(z, 5)); await T.loadStore(); await T.catchUp();
    S.save([bind('X')]); S.addEntries([E(3, { binder: X })]); await C.signIn('al', 'x'); await C.sync(); await settled(S, T); let want = 3; const later: (() => void)[] = [];
    for (let k = 0; k < 18; k++) {
      const s = rnd(2) ? S : T, a = rnd(13), l = s.getData().entries, e = l[rnd(l.length)];
      if (a < 5 && e) { const m = s.placeEntry(e, rnd(3) ? 'one' : 'all', X, rnd(5) ? at(1, 1 + rnd(3)) : undefined) as any; if (m.undo) later.push(m.undo); }
      else if (a === 9 && later.length) later.splice(rnd(later.length), 1)[0]();
      else if (a === 5) { s.addEntries([E(1, { binder: X })]); want++; }
      else if (a === 8 && s.getData().emptied.some((x) => x.qty < 0)) { const q = s.getData().emptied.find((x) => x.qty < 0)!, c = s.candidates(q); if (c.length) { const undo = s.settleOwed(q.id, c[rnd(c.length)].id); if (!rnd(4)) undo(); } }
      else if (a === 6 && e && table('al').get(e.id)?.data) { const on = table('al').get(e.id)!; if (on.data.qty > 0) { const id = crypto.randomUUID(); fromOtherPhone('al', e.id, (d) => ({ ...d, qty: d.qty - 1, out: (d.out ?? 0) + 1 })); pushRows('al', 'other', [{ id, kind: 'entry', data: { ...on.data, id, qty: 1, out: undefined, gave: undefined, got: undefined, cut: undefined, place: at(2, 1) }, deleted: false, modified: Date.now(), rev: 0, seq: 1 }]); } }
      else if (a > 10 && e) later.push(s.tagCopies([{ id: e.id, copies: 1 + rnd(2) }], rnd(3) ? [TAGS[rnd(2)]] : [], TAGS.slice(rnd(3))).undo);
      else if (a === 7) void C.sync(); else await new Promise((z) => setTimeout(z, rnd(4)));
    }
    for (let i = 0; i < 3; i++) { await settled(S, T); await C.sync(); } await new Promise((z) => setTimeout(z, 10));
    const sum = (l: { qty: number }[]) => l.reduce((n, e) => n + e.qty, 0), online = [...table('al').values()].filter((x) => x.kind === 'entry' && !x.deleted).map((x) => x.data), both = (d: any) => sum(d.entries) + sum(d.emptied);
    assert.deepEqual([both(S.getData()), both(T.getData()), sum(rowsOnDisk()), sum(online), S.pendingItems().length], [want, want, want, want, 0], `round ${round}`);
  }
});

const add = (s: typeof S, board: 'main' | 'side', qty = 1) => s.editDeck(uuid('d'), (d) => ({ ...d, cards: s.addDeckCard(d.cards, { oid: bolt.card.oid, board, name: 'Lightning Bolt', qty }) }));
const deckOf = async (...cards: any[]) => { await S.clearStore(); S.save([{ id: uuid('d'), kind: 'deck', name: 'D', format: 'modern', cards, added: 1, edited: 1 }]); await S.saved(); return tab(); };
const deckRows = () => disk.items.get(uuid('d')).data.cards.map((c: any) => [c.board, c.qty]).sort();
test('adding a card to a deck in two tabs adds two, whatever the clock says', async () => {
  const now = Date.now;
  try {
    for (const board of ['main', 'side'] as const) for (const same of [true, false]) {
      const T = await deckOf({ oid: bolt.card.oid, board, qty: 1 }); if (same) { const t = now(); Date.now = () => t; }
      const undo = add(S, board); add(T, board); Date.now = now; await settled(S, T); assert.deepEqual(deckRows(), [[board, 3]]);
      undo(); await settled(S, T); assert.deepEqual(deckRows(), [[board, 2]]); assert.equal((await tab()).getData().decks[0].cards[0].qty, 2);
    }
  } finally { Date.now = now; }
  const T = await deckOf(); add(S, 'main'); add(T, 'main'); await settled(S, T); assert.deepEqual(deckRows(), [['main', 2]], 'also when neither had it yet');
});
test('moving the same deck cards in two tabs moves them once', async () => {
  const line = (board: string, qty: number, more = {}) => ({ oid: bolt.card.oid, board, qty, ...more }), go = (s: typeof S, n: number, to: any) => s.editDeck(uuid('d'), (d) => ({ ...d, cards: s.changeDeckLine(d.cards, d.cards.find((c) => c.board === 'main')!, n, to) }));
  let T = await deckOf(line('main', 2)); go(S, 1, { board: 'side' }); go(T, 1, { board: 'side' }); await settled(S, T); assert.deepEqual(deckRows(), [['side', 2]], 'one each is two');
  T = await deckOf(line('main', 2), line('side', 1)); go(S, 2, { board: 'side' }); go(T, 2, { board: 'side' }); await settled(S, T); assert.deepEqual(deckRows(), [['side', 3]], 'both moved the same two');
  T = await deckOf(line('main', 3)); go(S, 2, { board: 'side' }); go(T, 2, { board: 'maybe' }); await settled(S, T); assert.equal(deckRows().reduce((n: number, x: any) => n + x[1], 0), 3);
  T = await deckOf(line('main', 4), line('side', 1)); add(S, 'main'); go(T, 2, { board: 'side' }); await settled(S, T); assert.deepEqual(deckRows(), [['main', 3], ['side', 3]]);
});

const { binderLabels, routes } = await import('../src/core/binders.ts');
test('binders with one name, and one really named like a label, keep their cards apart in a spreadsheet', () => {
  const l = [bind('1', { name: 'Trades', color: '#2f68b4' }), bind('2', { name: 'Trades', color: '#c2452d' }), bind('3', { name: 'Trades (blue)' })];
  for (const order of [l, [...l].reverse()]) { const names = [...binderLabels(order).values()].map((n) => n.toLowerCase()); assert.equal(new Set(names).size, 3); assert.equal(binderLabels(order).get(l[2].id), 'Trades (blue)'); }
  const csv = (style: any) => importAny(db, collectionCsv(db, l.map((b, i) => ({ ...E(i + 1, { binder: b.id }), id: uuid(`r${i}`), kind: 'entry' as const, added: 1 })), l, style)).rows;
  for (const style of ['full', 'manabox', 'moxfield']) {
    const rows = csv(style), into = (here: any[]) => { const r = routes(rows, here); return rows.map((x) => r.get(x.binderId ?? x.binder!.trim().toLowerCase())!); };
    assert.deepEqual(into(l).map((x) => x.to?.id), l.map((b) => b.id), `${style}: back where they were`);
    assert.equal(new Set(into([])).size, 3, `${style}: three new binders`); assert.ok(into([]).every((x) => !x.to));
  }
  assert.deepEqual(csv('full').map((r) => [r.binderId, r.qty]), l.map((b, i) => [b.id, i + 1]));
  // A file that only says "Trades" can't say which, so its cards wait in one of their own.
  const [r] = routes([{ binder: 'Trades' }], l).values(); assert.deepEqual([r.to, r.unclear], [undefined, true]);
});

// Forms, removals and answers at the same time -----------------------------------------------------------------------

test('a form opened before someone else saved keeps both of their changes', async () => {
  for (const order of [0, 1]) {
    const T = await filed(2), opened = loose(), [a, b] = order ? [T, S] : [S, T];
    b.editEntry(opened, { note: 'traded', condition: 'HP', lang: 'de' }); await settled(S, T);
    const r = a.editEntry(opened, { note: 'signed', condition: 'LP' })!; assert.deepEqual(r.asks, ['condition']); await settled(S, T);
    const [e] = (await tab()).getData().entries; assert.deepEqual([e.note, e.condition, e.lang, e.qty, e.clash], ['signed / traded', 'LP', 'de', 2, [{ field: 'condition', other: { condition: 'HP' } }]]);
    r.undo(); await settled(S, T); assert.deepEqual([S.getData().entries[0].note, S.getData().entries[0].condition, S.getData().entries[0].clash], ['traded', 'HP', undefined], 'undo takes back only this form');
  }
  // Counts set in both places are a question, and the same one isn't.
  for (const [other, mine, asks] of [[4, 3, ['qty']], [3, 3, []]] as const) {
    const T = await filed(2), opened = loose(); T.editEntry(opened, { qty: other }); await settled(S, T);
    assert.deepEqual(S.editEntry(opened, { qty: mine })!.asks, asks); await settled(S, T); const [e] = S.getData().entries; assert.equal(e.qty, 3); if (asks.length) assert.equal(otherCount(e, e.clash![0]), 4);
    // Setting it after seeing the new number is an answer, not a disagreement.
    const now = S.getData().entries[0]; assert.deepEqual([S.editEntry(opened, { qty: 5 }, now)!.asks, S.getData().entries[0].qty], [[], 5]);
  }
  // Moved elsewhere and moved here: one place is in use and the other is kept.
  const T = await filed(2), opened = loose(); S.save([bind('Y')]); await settled(S, T); put(T, 'all', 4); await settled(S, T);
  assert.deepEqual(S.editEntry(opened, { binder: uuid('Y') })!.asks, ['binder']); assert.deepEqual(S.getData().entries[0].clash![0].other, { binder: X, place: at(1, 4) });
  // Left alone, it stays where it was put.
  const U = await filed(2), was = loose(); put(U, 'all', 4); await settled(S, U); S.editEntry(was, { note: 'x' }); assert.deepEqual([S.getData().entries[0].place, S.getData().entries[0].note], [at(1, 4), 'x']);
  // The same goes for a deck's name and notes.
  S.save([{ id: uuid('d'), kind: 'deck', name: 'D', format: 'modern', cards: [], added: 1, edited: 1 }]); await settled(S, U); const d = S.getData().decks[0];
  U.saveEdited(d, { ...d, name: 'Theirs', notes: 'fast' }); U.editDeck(d.id, (y) => ({ ...y, cards: [{ oid: bolt.card.oid, qty: 1, board: 'main' }] })); await settled(S, U); S.saveEdited(d, { ...d, name: 'Mine', notes: 'slow' });
  const x = S.getData().decks[0]; assert.deepEqual([x.name, x.clash![0].other, x.notes!.split('\n\n').sort(), x.cards.length], ['Mine', { name: 'Theirs' }, ['fast', 'slow'], 1]);
});
test('copies taken out one at a time in two tabs are all gone', async () => {
  const run = async (n: number, a: number, b: number) => { const T = await filed(n); for (const [s, k] of [[S, a], [T, b]] as const) for (let i = 0; i < k; i++) s.stepEntry(s.getData().entries[0].id, -1); await settled(S, T); const l = (await tab()).getData().entries; return l.map((e) => [e.qty, e.clash ? otherCount(e, e.clash[0]) : undefined]); };
  assert.deepEqual(await run(2, 1, 1), []); assert.deepEqual(await run(3, 1, 1), [[1, undefined]]); assert.deepEqual(await run(4, 2, 2), []); assert.deepEqual(await run(3, 3, 1), []);
  assert.deepEqual(await run(3, 2, 2), [[1, 0]], 'four taken from three is a question');
  // Setting the number to one in both is still one, and adding on one side still counts.
  let T = await filed(2); for (const s of [S, T]) correct(s, 1); await settled(S, T); assert.deepEqual(shown(), [[1, 0]]);
  T = await filed(2); S.stepEntry(loose().id, -1); T.stepEntry(loose(T).id, 1); await settled(S, T); assert.deepEqual(shown(), [[2, 0]]);
  T = await filed(2); const { undo } = S.stepEntry(loose().id, -1)!; T.stepEntry(loose(T).id, -1); await settled(S, T); undo(); await settled(S, T); assert.deepEqual(shown(), [[1, 0]], 'undo brings back its own copy only');
  // The same through the cloud, with the other phone offline.
  await C.forget(); cloud.rows.clear(); S.addEntries([E(2)]); await C.signIn('al', 'x'); await C.sync(); const id = S.getData().entries[0].id;
  cloud.offline = true; S.stepEntry(id, -1); await C.sync(); fromOtherPhone('al', id, (d) => ({ ...d, qty: 1, cut: 1 })); cloud.offline = false; await C.sync(); await C.sync(); assert.deepEqual([total(), cloudTotal('al')], [0, 0]);
});
const twice = async () => { const T = await filed(3); for (const s of [S, T]) { put(s, 'one', s === S ? 1 : 2); put(s, 'one', s === S ? 1 : 2); } await settled(S, T); return { T, q: S.getData().emptied[0].id, at: (n: number) => S.getData().entries.find((e) => e.place?.pocket === n)! }; };
test('the same answer given in two tabs counts once, and two different ones leave the question open', async () => {
  for (const order of [0, 1]) {
    let { T, q, at: pocket } = await twice(); const p1 = pocket(1).id, p2 = pocket(2).id, both = () => (order ? [T, S] : [S, T]);
    const [undo] = both().map((s) => s.settleOwed(q, p1)); await settled(S, T);
    assert.deepEqual([shown(), owedOnDisk()], [[[1, 1], [2, 2]], 0]); assert.deepEqual((await tab()).getData().entries.map((e) => [e.qty, e.place?.pocket]).sort(), [[1, 1], [2, 2]]);
    undo(); await settled(S, T); assert.deepEqual([shown(), owedOnDisk()], [[[2, 1], [2, 2]], -1], 'undo opens it again');
    both().forEach((s, i) => s.settleOwed(q, i ? p2 : p1)); await settled(S, T); await settled(S, T);
    assert.deepEqual([shown(), owedOnDisk()], [[[2, 1], [2, 2]], -1], 'two different answers');
    S.settleOwed(q, p2); await settled(S, T); assert.deepEqual([shown(), owedOnDisk()], [[[1, 2], [2, 1]], 0]);
    ({ T, q, at: pocket } = await twice()); both().forEach((s) => s.settleOwed(q, null)); await settled(S, T); assert.deepEqual([shown(), owedOnDisk()], [[[2, 1], [2, 2]], 0], 'all really there');
    ({ T, q, at: pocket } = await twice()); both().forEach((s, i) => s.settleOwed(q, i ? null : pocket(1).id)); await settled(S, T); await settled(S, T); assert.deepEqual([shown(), owedOnDisk()], [[[2, 1], [2, 2]], -1]);
  }
  // On two phones, with the answers arriving separately.
  await C.forget(); cloud.rows.clear(); const { T, q, at: pocket } = await twice(), p1 = pocket(1).id, p2 = pocket(2).id; void T; await C.signIn('al', 'x'); await C.sync();
  cloud.offline = true; S.settleOwed(q, p1); await C.sync(); await S.saved(); fromOtherPhone('al', q, (d) => ({ ...d, qty: 0, got: [`1>${p1}`] })); fromOtherPhone('al', p1, (d) => ({ ...d, qty: 1, gave: [`${q}>1`] })); cloud.offline = false; await C.sync(); await C.sync();
  assert.deepEqual([shown(), owedOnDisk(), cloudTotal('al')], [[[1, 1], [2, 2]], 0, 3]); void p2;
});
test('a partial restore brings the question back with the copies, once', async () => {
  const { at: pocket, T } = await twice(); await settled(S, T); const d = { ...S.getData() }, one = pocket(1), file = readBackup(backup(d.entries, d.binders, [], [], [], d.emptied))!;
  const restore = () => { const p = planMissing(S.getData(), file, S.newId); S.save(p.put, p.remove); return p; };
  await S.clearStore(); S.save([bind('X'), one]); const p = restore(); assert.equal(p.disputed, 1); await S.saved(); assert.deepEqual([shown(), owedOnDisk()], [[[2, 1], [2, 2]], -1]); assert.equal(compareBackup(S.getData(), file).exact, true);
  assert.deepEqual([restore().put.length, shown(), owedOnDisk()], [0, [[2, 1], [2, 2]], -1], 'a second time changes nothing');
  // Answered since, then a copy went missing: bringing it back asks again only for what's in doubt.
  const q = S.getData().emptied[0].id; S.settleOwed(q, one.id); await S.saved(); assert.deepEqual(shown(), [[1, 1], [2, 2]]); restore(); await S.saved(); assert.deepEqual([shown(), owedOnDisk()], [[[2, 1], [2, 2]], -1]);
  S.settleOwed(q, null); S.removeEntries([pocket(2).id]); restore(); await S.saved(); assert.deepEqual([shown(), owedOnDisk()], [[[2, 1], [2, 2]], 0], 'and not at all if they were all found');
  // Nothing of it is here, or everything is.
  await S.clearStore(); restore(); await S.saved(); assert.equal(owedOnDisk(), -1);
  // Any detail of the question that differs is a difference.
  for (const x of [{ finish: 'foil' }, { condition: 'LP' }, { qty: -2 }, { print: uuid('other') }, { lang: 'de' }, { place: at(9, 9) }]) assert.equal(compareBackup(S.getData(), { ...file, owed: file.owed!.map((e) => ({ ...e, ...x })) as any }).exact, false, JSON.stringify(x));
});
test('a question about a grade comes back with its own stack, not lost in a twin', () => {
  const e = { ...E(2), id: uuid('e'), kind: 'entry', added: 1, name: 'Lightning Bolt', clash: [{ field: 'condition', other: { condition: 'HP' } }] } as any;
  const p = planMissing({ entries: [{ ...E(1), id: uuid('f'), kind: 'entry', added: 1 } as any], binders: [], decks: [] }, { entries: [e], binders: [], decks: [] }, S.newId);
  assert.ok(p.put.some((x) => x.kind === 'entry' && x.clash?.length));
});
test('two undos into the same stack at once take back both copies', async () => {
  for (const how of ['add', 'move'] as const) {
    const T = await filed(how === 'move' ? 2 : 1); if (how === 'add') { S.removeEntries([loose().id]); await settled(S, T); }
    const undo: (() => void)[] = []; for (const s of [S, T]) { undo.push(how === 'add' ? s.addEntries([E(1, { binder: X, place: at(1, 1) })]) : put(s, 'one', 1).undo); await settled(S, T); }
    undo.forEach((u) => u()); await settled(S, T); assert.deepEqual([shown(), owedOnDisk()], [how === 'add' ? [] : [[2, 0]], 0], how);
  }
});
test('a stack that already owes a copy keeps count when more is owed', () => {
  const e = (qty: number, more = {}): any => ({ ...E(1), id: 'q', kind: 'entry', added: 1, qty, ...more }), named = (id: string) => [`1>${id}`];
  const q = (a: any, b: any) => { const r = merge(e(-1, { out: 4 }), a, b) as Entry; return r.qty; };
  for (const flip of [false, true]) { const m = (a: any, b: any) => (flip ? q(b, a) : q(a, b));
    assert.equal(m(e(-2, { out: 5 }), e(-2, { out: 5 })), -3); assert.equal(m(e(0, { out: 4, got: named('a') }), e(-3, { out: 6 })), -2); assert.equal(m(e(0, { out: 4, got: named('a') }), e(0, { out: 4, got: named('a') })), 0); }
});
test('a disagreement waits until every stack it’s about has arrived', async () => {
  await C.forget(); cloud.rows.clear(); const { q, at: pocket } = await twice(), p1 = pocket(1).id, late = uuid('late'); await C.signIn('al', 'x'); await C.sync();
  S.settleOwed(q, p1); await C.sync(); const on = table('al').get(p1)!.data;
  // The other phone named a stack this one hasn't heard of. Its answer arrives first, and the stack afterwards.
  fromOtherPhone('al', q, (d) => ({ ...d, qty: d.qty + 1, got: [...d.got, `1>${late}`].sort() })); await C.sync(); await S.saved(); await new Promise((r) => setTimeout(r, 10)); assert.equal(S.getData().entries.find((e) => e.id === p1)!.qty, 1, 'not taken back yet');
  pushRows('al', 'other', [{ id: late, kind: 'entry', data: { ...on, id: late, qty: 1, gave: [`${q}>1`], place: at(3, 3) }, deleted: false, modified: Date.now(), rev: 0, seq: 1 }]); await C.sync(); await settled(S); await C.sync();
  assert.deepEqual([S.getData().entries.find((e) => e.id === p1)!.qty, S.getData().entries.find((e) => e.id === late)!.qty, owedOnDisk()], [2, 2, -1], 'then both are put back and the question is open');
});
test('a move that’s too late to undo is still remembered as a move', async () => {
  const T = await filed(1); S.addEntries([E(1, { binder: X, place: at(1, 1) })]); await settled(S, T);
  const one = loose(), before = one.id, { undo } = put(S, 'all', 1); T.placeEntry(loose(T), 'all', X, at(1, 3)); // T moves it at the same moment, without having heard
  S.placeEntry(S.getData().entries.find((e) => e.place?.pocket === 1)!, 'all', X, at(1, 2)); S.removeEntries([S.getData().entries[0].id]); undo(); await settled(S, T);
  const row = rowsOnDisk().find((e) => e.id === before)!; assert.ok((row.out ?? 0) >= 1, JSON.stringify(row));
});

// Notes, printings and opposite answers ----------------------------------------------------------------------------

/** Both tabs save from a form opened on the same copies, one after hearing from the other or neither having heard. Returns the copies as a fresh tab reads them. */
const saveBoth = async (first: Partial<Entry>, then: Partial<Entry>, heard: boolean, start: Partial<Entry> = {}) => {
  await S.clearStore(); S.save([bind('X'), bind('Y'), bind('Z')]); S.addEntries([E(2, { binder: X, ...start })]); await S.saved(); const T = await tab(), opened = loose();
  T.editEntry(opened, first); if (heard) await settled(S, T); S.editEntry(opened, then); await settled(S, T);
  const fresh = (await tab()).getData().entries; assert.deepEqual(fresh, S.getData().entries); assert.deepEqual(fresh, T.getData().entries); assert.equal(fresh.length, 1); return fresh[0];
};
test('two notes are both kept unless they are the same note', async () => {
  for (const heard of [true, false]) for (const [a, b] of [['unsigned', 'signed'], ['signed', 'unsigned'], ['unpaid', 'paid'], ['paid', 'unpaid'], ['signed by Sam', 'signed']]) {
    const { note } = await saveBoth({ note: a }, { note: b }, heard); assert.deepEqual(note!.split(' / ').sort(), [a, b].sort());
  }
  assert.equal((await saveBoth({ note: 'signed' }, { note: 'signed' }, true)).note, 'signed', 'the same note is one note');
  assert.deepEqual((await saveBoth({ note: 'b' }, { note: 'c' }, true, { note: 'a' })).note!.split(' / ').sort(), ['b', 'c'], 'the note both replaced is gone');
  assert.equal((await saveBoth({ note: 'a / b / c' }, { note: 'a' }, false, { note: 'a / b' })).note, 'a / b / c', 'shortening it on one side never loses what the other still says');
  assert.deepEqual((await saveBoth({ note: 'unsigned' }, { note: 'signed' }, true, { note: 'signed / traded' })).note, 'signed / unsigned');
  // Hearing the same change again adds nothing.
  const e = (note?: string): any => ({ ...E(1), id: 'n', kind: 'entry', added: 1, ...(note ? { note } : {}) }), once = merge(e(), e('signed'), e('unsigned')) as Entry;
  assert.equal((merge(e(), once, e('unsigned')) as Entry).note, once.note); assert.equal((merge(e('unsigned'), once, e('unsigned')) as Entry).note, once.note);
  const d = (notes?: string): any => ({ id: 'd', kind: 'deck', name: 'D', format: 'modern', cards: [], added: 1, edited: 1, notes }), own = 'fast\n\nfast\n\nslow';
  assert.equal((merge(d('x'), d(own), d('x')) as Deck).notes, own); assert.equal((merge(d(), d('unpaid'), d('paid')) as Deck).notes, 'unpaid\n\npaid');
});
test('two edits never make a finish the printing doesn’t come in', async () => {
  const made = comes, ref = (p: any) => refOf(p);
  for (const known of [true, false]) { setFits(known ? made : () => undefined); try {
    for (const heard of [true, false]) for (const flip of [true, false]) {
      const bad = [{ finish: 'foil' as const }, ref(alpha)], e = await saveBoth(bad[+flip], bad[+!flip], heard);
      // One real card is in use, the other is kept, and nothing in between exists.
      assert.equal(e.clash?.length, 1); const other = { ...e, ...e.clash![0].other }; assert.deepEqual([pair(e), pair(other)].sort(), [['2xm', 'foil'], ['lea', 'nonfoil']]); assert.ok(made(e.print, e.finish) && made(other.print as string, other.finish));
      S.settle(e.id, e.clash![0], true); assert.deepEqual([pair(S.getData().entries[0]), S.getData().entries[0].clash], [pair(other), undefined]);
      const file = readBackup(backup([e], [bind('X')], []))!; assert.deepEqual([file.skipped, file.entries[0].clash], [[], e.clash]);
    }
    // Magic 2010 has foils, so there both edits can stand, if the card database is there to say so.
    const ok = await saveBoth({ finish: 'foil' }, ref(m10), true); assert.deepEqual([pair(ok), ok.clash?.length ?? 0], known ? [['m10', 'foil'], 0] : [['m10', 'nonfoil'], 1]);
    // Two printings and two finishes are one question about which card it is.
    const two = await saveBoth({ ...ref(m10), finish: 'foil' }, ref(alpha), true); assert.deepEqual([two.clash!.length, two.clash![0].field, two.clash![0].other.finish], [1, 'print', 'foil']);
    const same = await saveBoth(ref(m10), { ...ref(m10), finish: 'foil' }, true); assert.deepEqual([pair(same), same.clash], [['m10', 'foil'], undefined]);
    // An undo doesn't make one either.
    await filed(1); const [e] = S.getData().entries, r = S.editEntry(e, ref(m10))!; S.editEntry(S.getData().entries[0], { ...ref(alpha), finish: 'nonfoil' }); r.undo(); assert.deepEqual(pair(S.getData().entries[0]), ['lea', 'nonfoil']);
    // Answering an older question can't make one: the user names a finish it does come in.
    if (known) { const q = { field: 'print', other: ref(alpha) }; S.save([{ ...E(1, { finish: 'foil' }), id: uuid('old'), kind: 'entry', added: 1, clash: [q] } as any]); S.settle(uuid('old'), q, true); const at0 = () => S.getData().entries.find((x) => x.id === uuid('old'))!; assert.deepEqual([pair(at0()), at0().clash?.length], [['2xm', 'foil'], 1]); S.settle(uuid('old'), q, true, 'nonfoil'); assert.deepEqual([pair(at0()), at0().clash], [['lea', 'nonfoil'], undefined]); }
  } finally { setFits(() => undefined); } }
});
test('opposite answers to the same question open it again, and the same answer closes it', async () => {
  const kinds: [string, Partial<Entry>, Partial<Entry>, (e: Entry) => unknown][] = [['count', { qty: 3 }, { qty: 4 }, (e) => e.qty], ['condition', { condition: 'LP' }, { condition: 'HP' }, (e) => e.condition], ['binder', { binder: uuid('Y') }, { binder: uuid('Z') }, (e) => e.binder], ['printing', refOf(m10), refOf(alpha), (e) => e.print]];
  for (const [what, a, b, value] of kinds) for (const flip of [true, false]) for (const answers of [[true, false], [false, true], [true, true], [false, false]]) {
    const e = await saveBoth(a, b, false), T = await tab(), all = [value(e), value({ ...e, ...e.clash![0].other } as Entry)].sort(), q = e.clash![0];
    const tabs = flip ? [T, S] : [S, T]; answers.forEach((x, i) => tabs[i].settle(e.id, q, x)); await settled(S, T);
    const [now] = (await tab()).getData().entries, same = answers[0] === answers[1]; assert.deepEqual(S.getData().entries, [now]);
    assert.equal(now.clash?.length ?? 0, same ? 0 : 1, `${what} ${answers}`);
    if (same) assert.deepEqual(value(now), answers[0] ? (what === 'count' ? otherCount(e, q) : value({ ...e, ...q.other } as Entry)) : value(e));
    else { const c = now.clash![0]; assert.deepEqual([value(now), what === 'count' ? otherCount(now, c) : value({ ...now, ...c.other } as Entry)].sort(), all); S.settle(now.id, c, true); await settled(S, T); assert.equal(T.getData().entries[0].clash, undefined, 'and can be answered for good'); }
  }
  // The same in a deck, for its name and for a count.
  const T = await deckOf({ oid: bolt.card.oid, board: 'main', qty: 1 }), set = (s: typeof S, n: number) => s.editDeck(uuid('d'), (d) => ({ ...d, name: `D${n}`, cards: s.countDeckCard(d.cards, { oid: bolt.card.oid, board: 'main', qty: n }) }));
  set(S, 3); set(T, 4); await settled(S, T); const qs = S.getData().decks[0].clash!; assert.equal(qs.length, 2); for (const q of qs) { S.settle(uuid('d'), q, true); T.settle(uuid('d'), q, false); } await settled(S, T); assert.equal((await tab()).getData().decks[0].clash!.length, 2);
  // A phone that answered while offline, and one that answers the same or the opposite.
  for (const [mine, theirs] of [[false, 'HP'], [false, 'LP'], [true, 'LP'], [true, 'HP']] as const) {
    await C.forget(); cloud.rows.clear(); S.addEntries([E(1, { condition: 'LP' })]); const id = S.getData().entries[0].id, q = { field: 'condition', other: { condition: 'HP' } }; S.save([{ ...S.getData().entries[0], clash: [q] }]); await C.signIn('al', 'x'); await C.sync();
    cloud.offline = true; S.settle(id, q, mine); await C.sync(); await S.saved(); fromOtherPhone('al', id, ({ clash: _, ...d }) => ({ ...d, condition: theirs })); cloud.offline = false; await C.sync(); await C.sync();
    const [e] = S.getData().entries, agree = (mine ? 'HP' : 'LP') === theirs; assert.deepEqual([e.clash?.length ?? 0, table('al').get(id)!.data.clash?.length ?? 0], agree ? [0, 0] : [1, 1], `${mine} ${theirs}`);
  }
});
test('a backup missing one of two identical questions is not an exact match', async () => {
  const { T } = await twice(); S.addEntries([E(3, { binder: X })]); await settled(S, T);
  for (const s of [S, T]) for (let i = 0; i < 2; i++) put(s, 'one', s === S ? 5 : 6); await settled(S, T);
  const d = S.getData(), file = readBackup(backup(d.entries, d.binders, [], [], [], d.emptied))!; assert.equal(file.owed!.length, 2);
  assert.equal(compareBackup(d, file).exact, true); assert.equal(compareBackup(d, { ...file, owed: [...file.owed!].reverse(), entries: [...file.entries].reverse() }).exact, true, 'whatever the order');
  for (const i of [0, 1]) { const r = compareBackup(d, { ...file, owed: [file.owed![i]] }); assert.equal(r.exact, false); assert.match(r.different[0], /1 in the file and 2 here/); }
  // The same for two stacks with the same question, against one stack of two.
  const c = [{ field: 'condition', other: { condition: 'HP' } }], e = (id: string, qty: number): any => ({ ...E(qty), id: uuid(id), kind: 'entry', added: 1, clash: c }), of = (...entries: any[]) => ({ entries, binders: [], decks: [] });
  assert.equal(compareBackup(of(e('1', 1), e('2', 1)), of(e('1', 2))).exact, false); assert.equal(compareBackup(of(e('1', 1), e('2', 1)), of(e('2', 1), e('1', 1))).exact, true);
});

// History ------------------------------------------------------------------------------------------------------------

const { changeLines, changeTitle, cardChanges, deckAsItWas, deckVersions, deletions } = await import('../src/core/changes.ts');
const { DAYS, MOST_OP, tooOld } = await import('../src/store/history.ts');
const named = () => ({ db, binders: S.getData().binders }), line1 = (n: string, qty: number, more = {}) => ({ oid: db.byName(n)!.oid, name: n, qty, board: 'main' as const, ...more });
const aDeck = (id: string, cards: any[], more = {}): Deck => ({ id, kind: 'deck', name: id, format: 'modern', cards, added: 1, edited: 1, ...more });
const tickOver = () => new Promise((r) => setTimeout(r, 5));

test('what is done in one go is one entry in the history, and survives closing the app', async () => {
  S.save([{ id: 'trades', kind: 'binder', name: 'Trades', color: 'teal', order: 0, added: 1 }, aDeck('Burn', [])]); await tickOver();
  S.because('scan', () => { S.editDeck('Burn', (d) => ({ ...d, cards: S.addDeckCard(d.cards, line1('Lightning Bolt', 2)) })); S.addEntries([E(2, { binder: 'trades' })]); }); await tickOver();
  S.deleteBinder('trades', false); await S.saved();
  const T = await tab(), ops = await T.listOps(); // a new start reads it from the disk
  assert.deepEqual(ops.map((o) => changeTitle(o, named())), ['Moved 2 Lightning Bolt, deleted binder Trades', 'Scan: added 2 Lightning Bolt to a deleted binder, changed deck Burn', 'Made binder Trades, made deck Burn']);
  assert.deepEqual(deletions(ops, (id) => T.getData().binders.some((b) => b.id === id)).map((d) => d.gone.map((g: any) => g.name)), [['Trades']], 'cards that only moved were not deleted');
  await T.takeBack(ops[0]); await T.saved(); assert.deepEqual([T.getData().binders.length, T.getData().entries[0].binder, T.getData().entries[0].qty], [1, 'trades', 2]);
  const again = await T.listOps(); assert.equal(again.length, 4); await T.takeBack(again[0]); await T.saved(); assert.deepEqual([T.getData().binders.length, T.getData().entries[0].binder, T.getData().entries[0].qty], [0, null, 2], 'and that can be taken back as well');
});
test('taking back an old change keeps what was done since', async () => {
  S.save([aDeck('Elves', [line1('Llanowar Elves', 4), line1('Elvish Mystic', 4)], { notes: 'v1' })]); await tickOver();
  S.because('import', () => S.editDeck('Elves', (d) => ({ ...d, cards: S.setDeckCard(d.cards, line1('Elvish Mystic', 0)) }))); await tickOver();
  S.because('import', () => S.editDeck('Elves', (d) => ({ ...d, notes: 'today', cards: S.addDeckCard(d.cards, line1('Forest', 3)) }))); await tickOver();
  const ops = await S.listOps(), removed = ops[1]; assert.deepEqual(changeLines(S.reversal(removed.steps), named()), ['Elves: +4 Elvish Mystic']);
  const undo = (await S.takeBack(removed))!, now = () => { const d = S.getData().decks[0]; return [d.notes, d.cards.map((c) => `${c.qty} ${c.name}`).sort()]; };
  assert.deepEqual(now(), ['today', ['3 Forest', '4 Elvish Mystic', '4 Llanowar Elves']]); undo(); assert.deepEqual(now(), ['today', ['3 Forest', '4 Llanowar Elves']]);
});
test('a deck can go back to how it was, with its notes as the user chooses', async () => {
  S.save([aDeck('Elves', [line1('Llanowar Elves', 4), line1('Elvish Mystic', 1)], { notes: 'paid' })]); await tickOver();
  S.because('import', () => S.editDeck('Elves', (d) => ({ ...d, cards: S.setDeckCard(S.setDeckCard(d.cards, line1('Elvish Mystic', 0)), line1('Llanowar Elves', 5)) }))); await tickOver();
  S.because('import', () => S.editDeck('Elves', (d) => ({ ...d, notes: 'unpaid' }))); await tickOver();
  const v = deckVersions(await S.listOps(), 'Elves'); assert.deepEqual(v.map((x) => [x.deck.cards.length, x.deck.notes]), [[1, 'unpaid'], [1, 'paid'], [2, 'paid']]);
  const now = S.getData().decks[0], then = v[2].deck; assert.deepEqual(cardChanges(now.cards, then.cards, named()).map((c) => [c.name, c.by]), [['Elvish Mystic', 1], ['Llanowar Elves', -1]]);
  const { lineId } = await import('../src/store/merge.ts'), keep = (notes: any) => deckAsItWas(now, then, { name: 'now', format: 'now', notes }, S.countAs, lineId);
  assert.deepEqual([keep('now').notes, keep('then').notes, keep('both').notes], ['unpaid', 'paid', 'unpaid\n\npaid']);
  const undo = S.because('restore', () => S.save([keep('now')])); await S.saved(); const T = await tab(), d = T.getData().decks[0]; assert.deepEqual([d.notes, d.cards.map((c) => c.qty).sort()], ['unpaid', [1, 4]]);
  undo(); await S.saved(); const back = S.getData().decks[0]; assert.deepEqual([back.notes, back.cards.map((c) => c.qty)], ['unpaid', [5]]);
  // Named, and still there after the deck is deleted.
  await S.keepVersion(then, 'Friday'); S.save([], ['Elves']); await S.saved(); const [kept1] = await S.listVersions('Elves'); assert.equal(kept1.name, 'Friday'); S.save([deckAsItWas(undefined, kept1.deck, { name: 'then', format: 'then', notes: 'then' }, S.countAs, lineId)]); assert.equal(S.getData().decks[0].cards.length, 2);
});
test('small edits in a row read as one, and another account never sees them', async () => {
  S.save([aDeck('Elves', [line1('Forest', 1)])]); await S.saved();
  for (let i = 2; i < 8; i++) { S.editDeck('Elves', (d) => ({ ...d, cards: S.setDeckCard(d.cards, line1('Forest', i)) })); await tickOver(); }
  const ops = await S.listOps(); assert.deepEqual([ops.length, changeLines(ops[0].steps, named())], [2, ['Elves: +6 Forest']]);
  await C.signIn('al', 'x', 'add'); await C.sync(); assert.equal((await S.listOps()).length, 2); assert.ok(!JSON.stringify([...table('al').values()]).includes('"steps"'), 'and none of it is sent');
  await C.signOut(); assert.deepEqual([await S.listOps(), [...disk.meta.keys()].filter((k) => /^[jvr]:/.test(k))], [[], []]);
});
test('when there is no room the cards come first, and nothing is half written', async () => {
  S.addEntries([E(1)]); await S.saved(); failWrites = 1; S.addEntries([E(1, { finish: 'foil' })]); await S.saved();
  assert.deepEqual([total(), S.historyGap(), (await S.listOps()).length], [2, true, 1], 'the change was saved without its history, and the app says so');
  failWrites = 2; S.addEntries([E(1, { lang: 'ja' })]); await assert.rejects(S.saved()); const before = [...disk.items.values()].length; assert.deepEqual([before, (await S.listOps()).length], [2, 1]);
  assert.equal(JSON.parse(backup(S.getData().entries, [], [])).entries.length, 3, 'and it can still be exported'); await S.retrySave(); await S.saved(); assert.equal(disk.items.size, 3);
  const day = 86_400_000, key = (ago: number, size: number) => `j:${String(100 * day - ago * day).padStart(14, '0')}:${size}:x`;
  assert.deepEqual(tooOld([key(DAYS + 1, 1), key(5, 1), key(0, 1)], 100 * day), [key(DAYS + 1, 1)]); assert.deepEqual(tooOld([key(3, 50), key(2, 50), key(1, 50)], 100 * day, 100), [key(3, 50)]); assert.ok(MOST_OP > 1e6);
});
test('taking back any change, and taking that back, never makes or loses a card', async () => {
  let r = Number(process.env.SEED ?? 41); const rnd = (n: number) => (r = (r * 16807) % 2147483647) % n;
  for (let round = 0; round < 60; round++) {
    await C.forget(); await S.saved(); S.save(['a', 'b'].map((id, i) => ({ id, kind: 'binder' as const, name: id, color: 'teal', order: i, added: 1 }))); await tickOver();
    const net = (ops: any[]) => ops.reduce((n, o) => n + o.steps.reduce((k: number, s: any) => k + (s.after?.qty ?? 0) - (s.before?.qty ?? 0), 0), 0);
    for (let k = 0; k < 14; k++) {
      const all = S.getData().entries, e = all[rnd(Math.max(1, all.length))], a = rnd(8);
      if (a < 2 || !e) S.addEntries([E(1 + rnd(3), { binder: ['a', 'b', null][rnd(3)], finish: rnd(2) ? 'foil' : 'nonfoil' })]);
      else if (a === 2) S.moveEntries([e.id], ['a', 'b', null][rnd(3)]); else if (a === 3) S.stepEntry(e.id, rnd(2) ? 1 : -1); else if (a === 4) S.placeEntry(e, 'one', ['a', 'b'][rnd(2)]); else if (a > 5) S.tagCopies([{ id: e.id, copies: 1 + rnd(2) }], rnd(3) ? [['t1', 't2'][rnd(2)]] : [], ['t1', 't2'].slice(rnd(3))); else S.removeEntries([e.id]);
      await Promise.resolve();
    }
    await S.saved(); const had = total(), ops = await S.listOps(); assert.equal(net(ops.filter((o) => o.steps.every((s) => s.kind === 'entry'))), had, `the history adds up, round ${round}`);
    const op = ops[rnd(ops.length)], plan = S.reversal(op.steps), by = plan.reduce((n, s) => n + ((s.after as any)?.qty ?? 0) - ((s.before as any)?.qty ?? 0), 0);
    await S.takeBack(op); const then = total(); assert.ok(S.getData().entries.every((e) => e.qty > 0) && !S.getData().emptied.some((e) => e.qty < 0), `round ${round}`); assert.equal(then, had + by, `the preview was right, round ${round}`);
    const first = op.steps.reduce((n, s) => n + ((s.before as any)?.qty ?? 0) - ((s.after as any)?.qty ?? 0), 0); assert.ok(Math.abs(by) <= Math.abs(first), `no more than it changed, round ${round}: ${by} of ${first}`);
    await S.saved(); const [latest] = await S.listOps(); if (plan.length) { await S.takeBack(latest); assert.equal(total(), had, `and back again, round ${round}`); }
  }
});
test('scans that were added just before the app closed are known to have been', async () => {
  S.withReceipt('x', { k1: 2 }); S.addEntries([E(2)]); await S.saved(); assert.deepEqual(await S.listReceipts(), [{ k1: 2 }]); await S.dropReceipts('x'); assert.deepEqual(await S.listReceipts(), []);
  S.withReceipt('y', { k2: 1 }); failWrites = 2; S.addEntries([E(1)]); await assert.rejects(S.saved()); assert.deepEqual(await S.listReceipts(), [], 'never without the cards'); await S.retrySave(); assert.deepEqual(await S.listReceipts(), [{ k2: 1 }]);
});
test('signed in is not the same as saved in the account', async () => {
  const { protection } = await import('../src/core/protection.ts');
  await C.signIn('al', 'x'); S.addEntries([E(1)]); await C.sync(); cloud.offline = true; S.addEntries([E(1, { finish: 'foil' })]); await C.sync();
  const c = () => ({ ...S.getData(), configured: true, signedIn: true, sync: C.getCloud().sync, pending: C.pendingCount(), lastSync: C.getCloud().lastSync, lastTry: C.getCloud().lastTry, since: 1 }) as any, p = () => protection(c(), () => 'just now');
  assert.deepEqual([p().short, p().here.ok, p().account!.ok], ['Saved here, sync pending', true, false]); assert.match(p().account!.text, /1 change still to send/); assert.ok(C.getCloud().lastTry! >= C.getCloud().lastSync!);
  cloud.offline = false; await C.sync(); assert.deepEqual([p().short, p().account!.ok], ['Saved here, and in your account', true]);
  assert.equal(protection({ ...c(), checked: 5, since: 0 }, () => 'x').file.ok, true); assert.equal(protection({ ...c(), checked: 5, since: 2 }, () => 'x').file.ok, false); assert.equal(protection({ ...c(), made: 5 }, () => 'x').file.ok, false);
});

// Tags ------------------------------------------------------------------------------------------------------------

const { backup: toFile } = await import('../src/core/exporters.ts');
const asFile = (d = S.getData()) => toFile(d.entries, d.binders, d.decks, d.goals, d.searches, d.emptied, d.tags);
test('tagging one of three copies in a pocket leaves two untagged there, and owned stays three', async () => {
  S.save([bind('C')]); S.addEntries([E(3, { binder: uuid('C'), place: at(14, 6), finish: 'foil', note: 'Signed' })]);
  const t = S.tagNamed('Available for trade'), { copies, undo } = S.tagCopies([{ id: S.getData().entries[0].id, copies: 1 }], [t.id]), d = S.getData();
  assert.equal(copies, 1); assert.equal(d.owned.get(bolt.card.oid), 3);
  assert.deepEqual(d.entries.map((e) => [e.qty, e.tags ?? [], e.place, e.finish, e.note, e.binder]).sort((a: any, b: any) => a[0] - b[0]), [[1, [t.id], at(14, 6), 'foil', 'Signed', uuid('C')], [2, [], at(14, 6), 'foil', 'Signed', uuid('C')]]);
  undo(); assert.deepEqual(S.getData().entries.map((e) => [e.qty, e.tags]), [[3, undefined]]);
  // Taking the tag off again joins them back up, and adding a copy never hands it someone else's tag.
  S.tagCopies([{ id: S.getData().entries[0].id, copies: 1 }], [t.id]); S.addEntries([E(1, { binder: uuid('C'), place: at(14, 6), finish: 'foil', note: 'Signed' })]);
  assert.deepEqual(S.getData().entries.map((e) => [e.qty, !!e.tags]).sort(), [[1, true], [3, false]]);
  assert.equal(S.tagCopies(S.getData().entries.map((e) => ({ id: e.id })), [], [t.id]).copies, 1, 'only what changes is counted'); assert.deepEqual(S.getData().entries.map((e) => e.qty), [4]);
  assert.equal(S.tagNamed('  available  FOR trade ').id, t.id, 'the same name is the same tag');
});
test('deleting a tag takes it off every copy, and undo puts it back', async () => {
  const [a, b] = ['A', 'B'].map((x) => S.tagNamed(x)); S.addEntries([E(2, { tags: [a.id, b.id].sort() }), E(1, { lang: 'ja', tags: [a.id] })]);
  const undo = S.deleteTag(a.id); assert.deepEqual([S.getData().tags.map((t) => t.name), S.getData().entries.map((e) => e.tags)], [['B'], [[b.id], undefined]]);
  undo(); assert.deepEqual([S.getData().tags.map((t) => t.name), S.getData().entries.map((e) => e.tags?.length)], [['A', 'B'], [2, 1]]);
});
test('tags put on and taken off on two phones are combined, and two new names for one are asked about', async () => {
  const [a, b, c] = ['A', 'B', 'C'].map((x) => S.tagNamed(x)); S.addEntries([E(3, { tags: [a.id] })]); await C.signIn('al', 'x'); await C.sync(); const id = S.getData().entries[0].id;
  fromOtherPhone('al', id, (d) => ({ ...d, tags: [a.id, b.id].sort() })); S.tagCopies([{ id }], [c.id], [a.id]); await C.sync();
  assert.deepEqual(S.getData().entries.map((e) => [e.qty, e.tags]), [[3, [b.id, c.id].sort()]]); assert.equal(S.getData().entries[0].clash, undefined);
  // One copy tagged on each: two copies with a tag, and still three in all.
  fromOtherPhone('al', id, (d) => ({ ...d, qty: 2, out: 1 })); pushRows('al', 'other', [{ id: uuid('n1'), kind: 'entry', data: { ...S.getData().entries[0], id: uuid('n1'), qty: 1, tags: [a.id] }, deleted: false, modified: 5, rev: 0, seq: 1 }]);
  S.tagCopies([{ id, copies: 1 }], [a.id]); await C.sync(); await C.sync(); assert.equal(total(), 3); assert.equal(cloudTotal('al'), 3); assert.equal(S.getData().emptied.filter((e) => e.qty < 0).length, 0);
  fromOtherPhone('al', b.id, (d) => ({ ...d, name: 'Borrowed' })); S.saveEdited(b, { ...b, name: 'Lent' }); await C.sync();
  const t = S.getData().tags.find((x) => x.id === b.id)!; assert.deepEqual([t.name, t.clash], ['Lent', [{ field: 'name', other: { name: 'Borrowed' } }]]);
  S.settle(t.id, t.clash![0], true); assert.equal(S.getData().tags.find((x) => x.id === b.id)!.name, 'Borrowed');
});
test('moving some copies out leaves the rest in their pocket', () => {
  S.save([bind('A'), bind('B')]); S.addEntries([E(3, { binder: uuid('A'), place: at(1, 1) }), E(2, { finish: 'foil', binder: uuid('B') })]); const [x, y] = S.getData().entries;
  const { copies, undo } = S.moveCopies([{ id: x.id, copies: 1 }, { id: y.id }, { id: 'gone' }], uuid('B')); assert.equal(copies, 1, 'the ones there already didn’t move');
  assert.deepEqual(S.getData().entries.map((e) => [e.qty, e.binder, e.place?.pocket]).sort(), [[1, uuid('B'), undefined], [2, uuid('A'), 1], [2, uuid('B'), undefined]].sort()); undo(); assert.deepEqual(S.getData().entries.map((e) => e.qty).sort(), [2, 3]);
});
test('a pocket offered as free is checked again before the card goes in', () => {
  S.save([bind('A')]); S.addEntries([E(1, { binder: uuid('A') }), E(1, { finish: 'foil', binder: uuid('A') })]); const [x, y] = S.getData().entries;
  S.placeEntry(x, 'all', uuid('A'), at(1, 1)); assert.deepEqual(S.placeEntry(y, 'all', uuid('A'), at(1, 1), true), { problem: 'taken' }); assert.equal(S.getData().entries.find((e) => e.id === y.id)!.place, undefined);
  assert.ok('undo' in S.placeEntry(y, 'all', uuid('A'), at(1, 1)), 'and they can still share it on purpose');
});
test('tags and shelf labels come back from a backup, and an older app turns that file away', async () => {
  const t = S.tagNamed('Trade'); S.save([bind('A', { shelf: 'Office' })]); S.addEntries([E(2, { binder: uuid('A'), tags: [t.id] })]);
  const text = asFile(), d = structuredClone(S.getData()); assert.equal(JSON.parse(text).version, 2); assert.equal(JSON.parse(toFile([], [], [])).version, 1);
  await S.clearStore(); const b = readBackup(text)!; assert.deepEqual(b.skipped, []);
  for (const plan of [planReplace(S.getData(), b), planMissing(S.getData(), b, () => crypto.randomUUID())]) { assert.deepEqual(plan.newTags, ['Trade']); const undo = S.save(plan.put, plan.remove); assert.equal(compareBackup(S.getData(), b).exact, true); undo(); }
  // A tag of that name made since is the same tag.
  const mine = S.tagNamed('trade'), p = planMissing(S.getData(), b, () => crypto.randomUUID()); assert.deepEqual([p.newTags, (p.put.find((x) => x.kind === 'entry') as Entry).tags], [[], [mine.id]]); S.save(p.put); assert.equal(compareBackup(S.getData(), b).different.length, 1, 'only its capital letter differs');
  assert.deepEqual(compareBackup({ ...d, tags: [...d.tags] }, { ...b, entries: b.entries.map((e) => ({ ...e, tags: undefined })) }).different, ['2 Lightning Bolt: tags'].map((x) => x.replace('Lightning Bolt', 'card')));
  const bad = JSON.parse(text); bad.entries[0].tags = ['x', t.id]; bad.tags.push({ id: 'no', name: 'Bad' }, {}); const r = readBackup(JSON.stringify(bad))!; assert.equal(r.skipped.length, 3); assert.deepEqual(r.entries[0].tags, [t.id]);
});
test('adding a wanted card takes it off the wants in the same change', () => {
  S.wantMore([{ oid: bolt.card.oid, name: 'Bolt', by: 3 }]); assert.equal(S.wantsText([E(1)]), '. You still want 2 more');
  const undo = S.addEntries([E(1), E(1, { finish: 'foil' })]); assert.equal(S.getData().wants[0].qty, 1); undo(); assert.equal(S.getData().wants[0].qty, 3); assert.equal(S.getData().entries.length, 0);
  S.addEntries([E(1)], true); assert.equal(S.getData().wants[0].qty, 3, 'putting back what was here changes nothing');
  assert.equal(S.wantsText([E(4)]), ', and took it off your wants'); const back = S.addEntries([E(4)]); assert.deepEqual(S.getData().wants, []); assert.equal(S.wantsText([E(1)]), ''); back(); assert.equal(S.getData().wants[0].qty, 3); assert.equal(S.getData().entries[0].qty, 1);
});
test('wants add up, come off at none, and are one line per card on every phone', async () => {
  const X = uuid('w1'), Y = uuid('w2'); S.wantMore([{ oid: X, name: 'Bolt', by: 1 }, { oid: X, name: 'Bolt', by: 2 }]); assert.deepEqual(S.getData().wants.map((w) => [w.id, w.name, w.qty]), [[X, 'Bolt', 3]]);
  const undo = S.wantMore([{ oid: X, name: 'Bolt', by: -3 }]); assert.deepEqual(S.getData().wants, []); undo(); assert.equal(S.getData().wants[0].qty, 3);
  // The same card wanted on two phones that haven't met is still one card.
  await C.signIn('al', 'x'); await C.sync(); pushRows('al', 'other', [{ id: Y, kind: 'want', data: { id: Y, kind: 'want', name: 'Ring', qty: 1, added: 1 }, deleted: false, modified: 5, rev: 0, seq: 1 }]); S.wantMore([{ oid: Y, name: 'Ring', by: 2 }]); await C.sync(); await C.sync();
  assert.deepEqual(S.getData().wants.map((w) => w.name), ['Bolt', 'Ring']); assert.equal(table('al').get(Y)!.data.qty, S.getData().wants[1].qty);
  S.wantMore([{ oid: X, name: 'Bolt', by: -9 }]); await C.sync(); assert.equal(table('al').get(X)!.deleted, true); S.wantMore([{ oid: X, name: 'Bolt', by: 1 }]); await C.sync(); assert.equal(table('al').get(X)!.deleted, false, 'and it can be wanted again');
});
test('wants and private binders are in a backup, and an older backup can’t make a private binder public', () => {
  S.save([bind('A', { show: 'private' }), bind('B', { show: 'trade' })]); S.wantMore([{ oid: uuid('w1'), name: 'Bolt', by: 2 }]);
  const all = () => { const d = S.getData(); return toFile(d.entries, d.binders, d.decks, d.goals, d.searches, d.emptied, d.tags, d.wants); }, text = all(), b = readBackup(text)!; assert.equal(JSON.parse(text).version, 3); assert.deepEqual([b.skipped, b.binders.map((x) => x.show), b.wants!.map((w) => w.qty)], [[], ['private', 'trade'], [2]]); assert.equal(compareBackup(S.getData(), b).exact, true);
  const d = S.getData(), old = readBackup(toFile(d.entries, d.binders.map(({ show: _, ...x }) => x), [], [], [], [], []))!; const plan = planReplace(S.getData(), old); assert.deepEqual(plan.lostWants, []); S.save(plan.put, plan.remove);
  assert.deepEqual([S.getData().binders.map((x) => x.show), S.getData().wants.length], [['private', 'trade'], 1]);
  S.wantMore([{ oid: uuid('w1'), name: 'Bolt', by: -2 }]); assert.deepEqual(planMissing(S.getData(), b, () => crypto.randomUUID()).newWants, ['Bolt']);
  const bad = JSON.parse(text); bad.binders[0].show = 'everyone'; bad.wants.push({ id: uuid('w3'), name: 'X', qty: -1 }, null); const r = readBackup(JSON.stringify(bad))!; assert.deepEqual([r.binders[0].show, r.skipped.length], [undefined, 2]);
});
test('a backup from before tags still restores in full, and leaves the tags here alone', async () => {
  const { readFileSync } = await import('node:fs'), b = readBackup(readFileSync(new URL('./fixtures/backup-v1.json', import.meta.url), 'utf8'))!; assert.deepEqual(b.skipped, []); assert.equal(b.tags, undefined);
  S.save(planReplace(S.getData(), b).put); assert.equal(compareBackup(S.getData(), b).exact, true); assert.deepEqual(compareBackup(S.getData(), readBackup(asFile())!).different, []); assert.equal(compareBackup(S.getData(), readBackup(asFile())!).exact, true, 'and goes into a new backup the same');
  assert.deepEqual([total(), S.getData().binders.length, S.getData().decks.length, S.getData().goals.length, S.getData().searches.length, S.getData().emptied[0].qty], [8, 3, 1, 1, 1, -1]);
  const t = S.tagNamed('Trade'), sol = S.getData().entries.find((e) => e.qty === 2)!, red = S.getData().binders.find((x) => x.label)!; S.tagCopies([{ id: sol.id }], [t.id]); S.save([{ ...red, shelf: 'Office' }]);
  const plan = planReplace(S.getData(), b); S.save(plan.put, plan.remove); assert.deepEqual([plan.lostTags, S.getData().tags.length, S.getData().entries.find((e) => e.id === sol.id)!.tags, S.getData().binders.find((x) => x.id === red.id)!.shelf], [[], 1, [t.id], 'Office']);
  assert.deepEqual(planMissing(S.getData(), b, () => crypto.randomUUID()).put, [], 'nothing is missing');
});

// Beside the cards ------------------------------------------------------------------------------------------------

const P = await import('../src/store/pick.ts'), A = await import('../src/store/artwork.ts');
const settle = async () => { for (let i = 0; i < 8; i++) { await S.saved(); await new Promise((r) => setTimeout(r, 2)); } };
test('a pick list never survives the cards it was for', async () => {
  const l = { v: 1 as const, title: 'Mine', made: 1, picks: [], short: [] }; P.setPick(l); await settle(); assert.deepEqual(disk.meta.get('pick'), l);
  // The wipe takes a while, and the next person's screen is drawn straight away.
  const real = idb.clearItems; idb.clearItems = (async (...a: [string[]?]) => { await new Promise((r) => setTimeout(r, 5)); return real(...a); }) as typeof real;
  const off = S.subscribe(() => { P.getPick(); });
  const wiping = S.clearStore(); assert.equal(P.getPick(), null); await wiping; idb.clearItems = real; await settle(); assert.equal(P.getPick(), null); assert.equal(disk.meta.get('pick'), undefined); off();
  // One made meanwhile belongs to the new cards, and stays.
  const w = S.clearStore(); P.setPick({ ...l, title: 'New' }); await w; await settle(); assert.equal((disk.meta.get('pick') as typeof l).title, 'New');
});

const shelf = new Map<string, Map<string, Response>>(), net = { asked: [] as string[], fail: (_: string): 'no' | 'gone' | 'bad' | undefined => undefined, put: () => {} };
const art = (n: number, from = 0) => Array.from({ length: n }, (_, i) => `https://cards.scryfall.io/normal/front/a/b/${from + i}.jpg`);
Object.assign(globalThis, { caches: {
  open: async (n: string) => { const m = shelf.get(n) ?? shelf.set(n, new Map()).get(n)!; return { match: async (u: string) => m.get(u)?.clone(), matchAll: async () => [...m.values()].map((r) => r.clone()), put: async (u: string, r: Response) => { net.put(); m.set(u, r); }, delete: async (u: string) => m.delete(u) }; },
  delete: async (n: string) => shelf.delete(n) } });
const cloudFetch = globalThis.fetch;
(globalThis as any).fetch = async (u: string, init: any) => {
  if (!u.startsWith('https://cards.scryfall.io')) return cloudFetch(u, init);
  net.asked.push(u); await new Promise((r) => setTimeout(r, 1)); if (init.signal?.aborted) throw new DOMException('', 'AbortError');
  assert.equal(init.cache, 'no-store', 'so the rolling cache doesn’t keep a second copy');
  const f = net.fail(u); if (f === 'no') throw new TypeError('offline'); if (f === 'gone') return new Response('', { status: 404 });
  return new Response(new Uint8Array(1000), { headers: { 'content-type': f === 'bad' ? 'text/html' : 'image/jpeg' } });
};
const fresh = async () => { shelf.clear(); net.asked = []; net.fail = () => undefined; net.put = () => {}; await S.clearStore(); await settle(); await A.lookAtArt(); };
const files = () => A.getArt().files!.size;
test('artwork that was interrupted only fetches what’s still missing, and counts what’s really there', async () => {
  await fresh(); net.fail = (u) => (+/(\d+)\.jpg/.exec(u)![1] >= 94 ? 'no' : undefined); await A.saveArt('elves', art(100), 1000);
  assert.deepEqual([files(), A.getArt().ended!.why, A.getArt().job], [94, 'offline', undefined]);
  // Opened again later, in what could be another run of the app.
  net.asked = []; net.fail = () => undefined; await A.lookAtArt(); await A.saveArt('elves', art(100), 1000); assert.equal(net.asked.length, 6); assert.deepEqual([files(), A.getArt().ended!.why], [100, 'done']);
  shelf.get('deck-art-1')!.delete(art(1)[0]); await A.lookAtArt(); assert.equal(files(), 99, 'one the system cleared is missed');
});
test('artwork is shared between decks, and removing one deck keeps what the other uses', async () => {
  await fresh(); await A.saveArt('a', art(10), 1000); net.asked = []; await A.saveArt('b', art(10, 5), 1000); assert.equal(net.asked.length, 5); assert.equal(files(), 15);
  await A.keepArt(['b'], new Set(art(10, 5))); assert.deepEqual([files(), A.getArt().decks], [10, ['b']]); await A.keepArt([], new Set()); assert.equal(files(), 0); assert.equal(shelf.get('deck-art-1')?.size ?? 0, 0); await settle(); assert.equal(disk.meta.get('art'), undefined);
  // A picture seen lately is already on the device.
  shelf.set('card-images-1', new Map([[art(1)[0], new Response(new Uint8Array(5), { headers: { 'content-type': 'image/jpeg' } })]])); net.asked = []; await A.saveArt('a', art(3), 1000); assert.equal(net.asked.length, 2); assert.equal(files(), 3);
});
test('artwork stops when asked or when room runs out, and never at the cost of a card', async () => {
  await fresh(); net.fail = (u) => { if (u.endsWith('/20.jpg')) A.stopArt(); return undefined; }; await A.saveArt('a', art(60), 1000); assert.equal(A.getArt().ended!.why, 'stopped'); assert.ok(files() >= 15 && files() < 30, `${files()}`);
  await fresh(); let n = 0; net.put = () => { if (++n > 12) throw new DOMException('', 'QuotaExceededError'); }; await A.saveArt('a', art(60), 1000); assert.deepEqual([A.getArt().ended!.why, files()], ['full', 12]);
  S.addEntries([E(1)]); await S.saved(); assert.equal(total(), 1);
  await fresh(); Object.defineProperty(navigator, 'storage', { configurable: true, value: { estimate: async () => ({ quota: 70e6, usage: 5e6 }) } }); net.asked = []; await A.saveArt('a', art(60), 1e5); assert.deepEqual([A.getArt().ended!.why, net.asked.length], ['full', 0], 'it doesn’t even start'); Object.defineProperty(navigator, 'storage', { configurable: true, value: undefined });
});
test('artwork is never cleared because the note of who wants it couldn’t be read', async () => {
  await fresh(); await A.saveArt('a', art(5), 1000); await settle(); const real = idb.get, note = disk.meta.get('art');
  // Another start of the app, on a bad day.
  idb.get = (async (s: never, k: string) => { if (k === 'art') throw new Error('blocked'); return real(s, k); }) as typeof real; const m = await S.clearStore(); void m; disk.meta.set('art', note); shelf.set('deck-art-1', new Map(art(5).map((u) => [u, new Response(new Uint8Array(9), { headers: { 'content-type': 'image/jpeg', 'x-size': '9', 'x-url': u } })])));
  await settle(); await A.lookAtArt(); assert.equal(files(), 5); idb.get = real;
});
test('a page that isn’t a picture is never kept as one', async () => {
  await fresh(); net.fail = (u) => (u.endsWith('/1.jpg') ? 'bad' : u.endsWith('/2.jpg') ? 'gone' : undefined); await A.saveArt('a', art(5), 1000); assert.deepEqual([files(), A.getArt().ended!.why], [3, 'some']);
});
test('artwork goes when the cards do, even halfway through saving it', async () => {
  await fresh(); A.watchArt(); await A.saveArt('a', art(5), 1000); assert.equal(files(), 5); await S.clearStore(); await settle(); assert.deepEqual([A.getArt().files?.size, A.getArt().decks], [0, []]);
  assert.equal(shelf.get('deck-art-1')?.size ?? 0, 0);
  const going = A.saveArt('a', art(200), 1000); await new Promise((r) => setTimeout(r, 12)); assert.ok(A.getArt().job); await S.clearStore(); await going; await settle(); await A.lookAtArt(); assert.deepEqual([A.getArt().job, A.getArt().decks, shelf.get('deck-art-1')?.size ?? 0], [undefined, [], 0]);
});
