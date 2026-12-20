// Review 9: the parts that don't need storage. Each test is one finding, written before the fix.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { builds, missingList } from '../src/core/build.ts';
import { compareRows } from '../src/core/compare.ts';
import { importAny } from '../src/core/importers.ts';
import { forList } from '../src/core/moves.ts';
import { compileQuery, searchCards } from '../src/core/query.ts';
import { planReplace } from '../src/core/restore.ts';
import type { Deck, DeckCard, Entry, Tag } from '../src/store/types.ts';
import { sampleDB, uuid } from './sample.ts';

const db = sampleDB(), card = (n: string) => db.byName(n)!, print = (set: string, n: string) => db.printBySetNumber(set, n)!;
const bolt = card('Lightning Bolt'), forest = card('Forest'), lotus = card('Black Lotus');
let n = 0;
const entry = (p: { id: string; card: { oid: string } }, qty: number, more: Partial<Entry> = {}): Entry => ({ id: uuid(`e9-${n++}`), kind: 'entry', print: p.id, oid: p.card.oid, qty, finish: 'nonfoil', condition: 'NM', lang: 'en', binder: null, added: 1, ...more });
const line = (oid: string, qty: number, more: Partial<DeckCard> = {}): DeckCard => ({ oid, qty, board: 'main', ...more });
const deck = (name: string, format: string, cards: DeckCard[]): Deck => ({ id: uuid(`d9-${name}`), kind: 'deck', name, format, cards, added: 1, edited: 1 });

test('finding 2: a foil, French, played copy asked for by name is not the English regular one already here', () => {
  const here = [entry(print('2xm', '129'), 1)], cmp = (text: string) => { const rows = importAny(db, text).rows.filter((r) => r.print); return compareRows(rows, here, { where: () => null, anywhere: true, loose: false }); };
  const asked = cmp('Name,Quantity,Foil,Condition,Language\nLightning Bolt,1,foil,LP,fr');
  assert.deepEqual([asked.here, asked.near.length, asked.near[0]?.why], [0, 1, 'details'], 'it’s a question, not already here');
  const bare = cmp('Name,Quantity\nLightning Bolt,1');
  assert.deepEqual([bare.here, bare.near.length, bare.add.length], [1, 0, 0], 'a bare name is happy with any copy');
  const foilOnly = cmp('1 Lightning Bolt *F*');
  assert.deepEqual([foilOnly.here, foilOnly.near.length], [0, 1], 'a list line marked foil asks for a foil');
  const named = cmp('Name,Set,Collector Number,Quantity,Foil\nLightning Bolt,2xm,129,1,foil');
  assert.deepEqual([named.here, named.near.length], [0, 1], 'a named printing already asked');
  // The exact match is used first, so a guessed row doesn't take the copy an exact row needs.
  const two = [entry(print('2xm', '129'), 1), entry(print('2xm', '129'), 1, { finish: 'foil' })];
  const rows = importAny(db, 'Name,Set,Collector Number,Quantity,Foil\nLightning Bolt,2xm,129,1,foil\nLightning Bolt,,,1,').rows;
  const c = compareRows(rows, two, { where: () => null, anywhere: true, loose: false });
  assert.deepEqual([c.here, c.near.length, c.add.length], [2, 0, 0]);
});

test('finding 3: three lists that can all be built are all ready, whatever order the copies were logged in', () => {
  const A = print('lea', '161'), B = print('leb', '162'), F = db.defaultPrinting(forest);
  const lists = [deck('Any', 'legacy', [line(forest.oid, 59), line(bolt.oid, 1)]), deck('A', 'legacy', [line(forest.oid, 59), line(bolt.oid, 1, { print: A.id })]), deck('B', 'legacy', [line(forest.oid, 59), line(bolt.oid, 1, { print: B.id })])];
  const stacks = [entry(F, 177), entry(A, 1), entry(B, 2)];
  for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    const r = builds(db, lists, order.map((i) => stacks[i]), { together: true, strict: true });
    assert.deepEqual(r.map((b) => b.gaps.length), [0, 0, 0], `order ${order}`);
  }
  // When there truly aren't enough, the list chosen first still comes first.
  const short = builds(db, lists, [entry(F, 177), entry(A, 1)], { together: true, strict: true });
  assert.deepEqual(short.map((b) => b.gaps.length), [0, 1, 1]);
  const first = builds(db, [lists[1], lists[0]], [entry(F, 177), entry(A, 1)], { together: true, strict: true });
  assert.deepEqual(first.map((b) => b.gaps.length), [0, 1]);
});

test('finding 6: adding three Black Lotus to a Vintage list adds one, and says why', () => {
  const v = deck('Vintage', 'vintage', [line(forest.oid, 60)]), P = db.defaultPrinting(lotus), held = [{ card: lotus, print: P, entry: entry(P, 3) }];
  const r = forList(v, held, db);
  assert.deepEqual(r.add.map((x) => x.qty), [1]);
  assert.deepEqual(r.left, [{ name: 'Black Lotus', qty: 2, why: 'restricted to one copy in Vintage' }]);
  // A copy in the sideboard counts too.
  assert.deepEqual(forList({ ...v, cards: [...v.cards, line(lotus.oid, 1, { board: 'side' })] }, held, db).add, []);
  // A banned card is left out, and the deck can still have it by hand.
  const legacy = forList(deck('Legacy', 'legacy', [line(forest.oid, 60)]), held, db);
  assert.deepEqual([legacy.add, legacy.left[0]?.why], [[], 'banned in Legacy']);
});

test('finding 7: copying what’s missing keeps the printing each list asks for, and reads back in', () => {
  const A = print('lea', '161'), B = print('leb', '162'), F = db.defaultPrinting(forest);
  const lists = [deck('A', 'legacy', [line(forest.oid, 59), line(bolt.oid, 1, { print: A.id })]), deck('B', 'legacy', [line(forest.oid, 59), line(bolt.oid, 1, { print: B.id })]), deck('Any', 'legacy', [line(forest.oid, 59), line(bolt.oid, 2)])];
  const r = builds(db, lists, [entry(F, 177)], { together: true, strict: true });
  const text = missingList(db, r, true);
  assert.deepEqual(text.split('\n').sort(), ['1 Lightning Bolt (LEA) 161', '1 Lightning Bolt (LEB) 162', '2 Lightning Bolt'].sort());
  const back = importAny(db, text).rows;
  assert.deepEqual(back.map((x) => [x.qty, x.match === 'exact' ? `${x.print!.set.code} ${x.print!.number}` : 'any']).sort(), [[1, 'lea 161'], [1, 'leb 162'], [2, 'any']].sort());
  assert.equal(missingList(db, r, false), '4 Lightning Bolt', 'when any printing will do, by card');
  assert.equal(missingList(db, [r[0]], true), '1 Lightning Bolt (LEA) 161');
});

test('finding 8: is:saga and t:saga find the same cards, both faces included', () => {
  const names = (q: string) => searchCards(compileQuery(q, { db }), { db }).map((x) => x.card.name).sort();
  assert.deepEqual(names('is:saga'), names('t:saga'));
  assert.ok(names('is:saga').includes('Fable of the Mirror-Breaker // Reflection of Kiki-Jiki'));
  assert.ok(!names('is:saga').includes('Delver of Secrets // Insectile Aberration'));
});

test('finding 5: replacing from a backup made before tags keeps a tag on the copy it was on', () => {
  const signed: Tag = { id: uuid('t9 signed'), kind: 'tag', name: 'Signed', added: 1 }, P = print('2xm', '129');
  const old = entry(P, 3), now = { entries: [{ ...old, qty: 2 }, entry(P, 1, { tags: [signed.id] })], binders: [], decks: [], tags: [signed] };
  const plan = planReplace(now, { entries: [old], binders: [], decks: [] });
  const after = new Map(now.entries.map((e) => [e.id, e])); for (const x of plan.put) if (x.kind === 'entry') after.set(x.id, x); for (const id of plan.remove) after.delete(id);
  const left = [...after.values()];
  assert.deepEqual([left.reduce((k, e) => k + e.qty, 0), left.filter((e) => e.tags?.length).reduce((k, e) => k + e.qty, 0), plan.untagged], [3, 1, 0]);
  // A tagged copy that can't be matched to the backup is counted, so the preview can say so.
  const moved = { ...now, entries: [{ ...old, qty: 2 }, entry(P, 1, { tags: [signed.id], condition: 'LP' })] };
  assert.equal(planReplace(moved, { entries: [old], binders: [], decks: [] }).untagged, 1);
  // A newer backup has its own tags, so nothing is counted.
  assert.equal(planReplace(moved, { entries: [old], binders: [], decks: [], tags: [signed] }).untagged, 0);
});
