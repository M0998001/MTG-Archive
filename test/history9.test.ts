// Review 9: taking a change back twice, and backups checked before cards arrive from another device.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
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


const S = await import('../src/store/store.ts');
const db = sampleDB(), bolt = db.printBySetNumber('2xm', '129')!;
const E = (qty: number, more: Partial<Entry> = {}): any => ({ print: bolt.id, oid: bolt.card.oid, qty, finish: 'nonfoil', condition: 'NM', lang: 'en', binder: null, ...more });
const total = (s = S) => s.getData().entries.reduce((n, e) => n + e.qty, 0);
const tab = async () => { const T = await import(`../src/store/store.ts?tab=${Math.random()}`) as typeof S; await T.loadStore(); return T; };
const settled = async (...s: (typeof S)[]) => { await Promise.all(s.map((x) => x.saved())); await new Promise((r) => setTimeout(r, 30)); };
await S.loadStore();
beforeEach(async () => { await S.clearStore(); await S.saved(); });

test('finding 1: taking back the same import twice takes it back once', async () => {
  S.addEntries([E(4)]); await S.saved();
  S.because('import', () => S.addEntries([E(1)])); await S.saved(); assert.equal(total(), 5);
  const imported = (await S.listOps())[0];
  const undo = await S.takeBack(imported); await S.saved(); assert.equal(total(), 4);
  // Reopened from the list, the same change has nothing left to take back.
  const again = (await S.listOps()).find((o) => o.id === imported.id)!;
  assert.equal(await S.takeBack(again), null); await S.saved(); assert.equal(total(), 4);
  assert.equal(S.takenBack(again, await S.listOps())?.why, 'restore', 'and the app can say why');
  // Undoing the take-back brings the copy back, and then it can be taken back again, once.
  undo!(); await S.saved(); assert.equal(total(), 5);
  assert.equal(S.takenBack(imported, await S.listOps()), undefined);
  await S.takeBack(imported); await S.saved(); assert.equal(total(), 4);
  await S.takeBack(imported); await S.saved(); assert.equal(total(), 4);
});

test('finding 1: an Undo straight after the import counts as taking it back', async () => {
  S.addEntries([E(4)]); await S.saved();
  const undo = S.because('import', () => S.addEntries([E(1)])); await S.saved();
  const imported = (await S.listOps())[0];
  undo(); await S.saved(); assert.equal(total(), 4);
  assert.equal(await S.takeBack(imported), null); await S.saved(); assert.equal(total(), 4);
});

test('finding 1: two tabs taking back the same change take it back once', async () => {
  S.addEntries([E(4)]); await S.saved();
  S.because('import', () => S.addEntries([E(1)])); await S.saved();
  const T = await tab(), seenHere = (await S.listOps())[0], seenThere = (await T.listOps())[0];
  await T.takeBack(seenThere); await settled(S, T);
  assert.equal(await S.takeBack(seenHere), null); await settled(S, T);
  assert.deepEqual([total(), total(T)], [4, 4]);
});

test('finding 4: cards arriving late from another device make a checked backup out of date', async () => {
  const gen = S.generation();
  const id = crypto.randomUUID(), hourAgo = Date.now() - 3_600_000;
  await S.applyRemote([{ id, kind: 'entry', data: { ...E(1), id, kind: 'entry', added: hourAgo }, deleted: false, modified: hourAgo, rev: 1, seen: {} }], S.getData().epoch);
  assert.equal(total(), 1);
  assert.equal(S.changedSince(gen), 1);
  // So does one being removed there.
  const gen2 = S.generation();
  await S.applyRemote([{ id, kind: 'entry', data: null, deleted: true, modified: hourAgo + 1, rev: 2, seen: {} }], S.getData().epoch);
  assert.deepEqual([total(), S.changedSince(gen2)], [0, 1]);
  // The same version arriving again changes nothing.
  const gen3 = S.generation();
  await S.applyRemote([{ id, kind: 'entry', data: null, deleted: true, modified: hourAgo + 1, rev: 2, seen: {} }], S.getData().epoch);
  assert.equal(S.changedSince(gen3), 0);
});

test('finding 1: two taps joined into one entry, one undone, then the entry taken back, returns to the start', async () => {
  S.addEntries([E(4)]); await S.saved(); const id = S.getData().entries[0].id;
  S.stepEntry(id, 1); await S.saved(); const second = S.stepEntry(id, 1)!; await S.saved(); assert.equal(total(), 6);
  const joined = (await S.listOps())[0]; assert.equal(joined.steps[0].after && (joined.steps[0].after as Entry).qty, 6, 'the taps are one entry');
  second.undo(); await S.saved(); assert.equal(total(), 5);
  await S.takeBack(joined); await S.saved(); assert.equal(total(), 4);
  assert.equal(await S.takeBack(joined), null); await S.saved(); assert.equal(total(), 4);
});

test('finding 1: in any order of changes, undos and take-backs, taking the same change back twice does nothing the second time', async () => {
  let r = 7; const rnd = (n: number) => (r = (r * 16807) % 2147483647) % n;
  for (let round = 0; round < 30; round++) {
    await S.clearStore(); await S.saved();
    const undos: (() => void)[] = [];
    for (let k = 0; k < 10; k++) {
      const all = S.getData().entries, e = all[rnd(Math.max(1, all.length))], a = rnd(6);
      if (a < 2 || !e) undos.push(S.because('import', () => S.addEntries([E(1 + rnd(3), { finish: rnd(2) ? 'foil' : 'nonfoil' })])));
      else if (a === 2) { const s = S.stepEntry(e.id, rnd(2) ? 1 : -1); if (s) undos.push(s.undo); }
      else if (a === 3 && undos.length) undos.splice(rnd(undos.length), 1)[0]();
      else if (a === 4) { const ops = await S.listOps(); if (ops.length) { const u = await S.takeBack(ops[rnd(ops.length)]); if (u) undos.push(u); } }
      else undos.push(S.removeEntries([e.id]));
      await S.saved();
    }
    const ops = await S.listOps(), op = ops[rnd(ops.length)];
    await S.takeBack(op); await S.saved(); const once = total();
    assert.equal(await S.takeBack(op), null, `round ${round}`); await S.saved();
    assert.equal(total(), once, `round ${round}`);
  }
});
