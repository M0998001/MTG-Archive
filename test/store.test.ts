// Saving, undo, combining changes from two phones, accounts and restoring. The cloud here is a few lines that follow the rules in schema.sql.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { sampleDB, uuid } from './sample.ts';
import { idb } from '../src/store/idb.ts';
import type { Deck, Entry, Item } from '../src/store/types.ts';

// A phone's storage, in memory.
const disk = { items: new Map<string, any>(), meta: new Map<string, any>(), files: new Map<string, any>() };
let failWrites = 0;
Object.assign(idb, {
  get: async (s: keyof typeof disk, k: string) => disk[s].get(k), all: async (s: keyof typeof disk) => [...disk[s].values()],
  set: async (s: keyof typeof disk, k: string, v: unknown) => { disk[s].set(k, v); },
  putAll: async (s: keyof typeof disk, l: any[]) => { if (failWrites > 0) { failWrites--; throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); } for (const v of l) disk[s].set(v.id, structuredClone(v)); },
  del: async (s: keyof typeof disk, ks: string[]) => { for (const k of ks) disk[s].delete(k); }, clear: async (s: keyof typeof disk) => { disk[s].clear(); },
});
const kept = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) },
  location: { origin: 'https://app.test', pathname: '/', hash: '' }, history: { replaceState: () => { (globalThis as any).location.hash = ''; } },
  addEventListener: () => {}, document: { addEventListener: () => {}, visibilityState: 'hidden' },
});

// A cloud with two users and the same rules as push_records.
type Row = { id: string; kind: string; data: any; deleted: boolean; modified: number; rev: number; changes: string[] };
const cloud = { rows: new Map<string, Map<string, Row>>(), rev: 0, hold: null as Promise<void> | null, loseAnswer: false, offline: false, calls: [] as string[] };
const who = (init: any) => String(init.headers.Authorization ?? '').replace('Bearer ', '').split('/')[0];
const table = (u: string) => cloud.rows.get(u) ?? cloud.rows.set(u, new Map()).get(u)!;
function pushRows(u: string, items: any[]) {
  return items.map((it) => {
    const cur = table(u).get(it.id);
    if (cur && cur.changes.at(-1) === it.change) return { id: it.id, ok: true, rev: cur.rev };
    if (cur && cur.rev !== it.rev) return { ok: false, ...cur };
    const { change, ...r } = it;
    table(u).set(it.id, { ...r, rev: ++cloud.rev, changes: [...(cur?.changes ?? []), change] });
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
  if (path.endsWith('push_records')) { const r = pushRows(who(init), body.items); if (cloud.loseAnswer) { cloud.loseAnswer = false; throw new TypeError('lost'); } return reply(r); }
  return reply([]);
};

const S = await import('../src/store/store.ts');
const C = await import('../src/store/cloud.ts');
const { merge } = await import('../src/store/merge.ts');
const { planMissing, planReplace, readBackup } = await import('../src/core/restore.ts');
const { backup } = await import('../src/core/exporters.ts');
const { addScan, returnScans } = await import('../src/scan/tray.ts');
await S.loadStore();
await C.startCloud();

const db = sampleDB();
const bolt = db.printBySetNumber('2xm', '129')!;
const E = (qty: number, more: Partial<Entry> = {}): any => ({ print: bolt.id, oid: bolt.card.oid, qty, finish: 'nonfoil', condition: 'NM', lang: 'en', binder: null, ...more });
const total = () => S.getData().entries.reduce((n, e) => n + e.qty, 0);
const cloudTotal = (u: string) => [...table(u).values()].filter((r) => !r.deleted && r.kind === 'entry').reduce((n, r) => n + r.data.qty, 0);
const fromOtherPhone = (u: string, id: string, change: (d: any) => any) => { const r = table(u).get(id)!; return pushRows(u, [{ id, kind: r.kind, data: change(r.data), deleted: false, modified: Date.now(), rev: r.rev, change: crypto.randomUUID() }]); };

beforeEach(async () => { failWrites = 0; cloud.hold = null; cloud.loseAnswer = false; cloud.offline = false; await C.forget(); await S.saved(); cloud.rows.clear(); });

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
  const [copy] = disk.files.get('safety-copies');
  assert.equal(readBackup(copy.text)!.entries[0].qty, 2, 'they are set aside, not deleted');
  await C.forget(); assert.equal(disk.files.get('safety-copies'), undefined, 'and leave with the account');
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
  assert.throws(() => readBackup(JSON.stringify({ ...good, version: 2 })), /newer version/);
  assert.throws(() => readBackup(JSON.stringify(good).slice(0, 200)), /damaged/);
  assert.equal(readBackup('1 Lightning Bolt'), null);
  const r = readBackup(JSON.stringify({ ...good, entries: [...good.entries, { ...good.entries[0], id: uuid('2'), qty: 2.5, name: 'Bolt' }, good.entries[0]] }))!;
  assert.deepEqual([r.entries.length, r.skipped.length, r.skipped[0]], [1, 2, '2.5 Bolt']);
});

test('the scan tray keeps doubts, and undo does not replace newer scans', () => {
  let t = addScan([], { print: 'a', finish: 'nonfoil', sure: true }, '1');
  t = addScan(t, { print: 'a', finish: 'nonfoil', sure: false }, '2');
  assert.deepEqual([t.length, t[0].qty, t[0].sure], [1, 2, false]);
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
