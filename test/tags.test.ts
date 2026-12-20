// Finding copies by private tags, and fetching them in the order of the shelf.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changeLines, changeTitle } from '../src/core/changes.ts';
import { allocate } from '../src/core/allocate.ts';
import { collectionCsv, collectionText } from '../src/core/exporters.ts';
import { picksFor, picksOf, stops } from '../src/core/picks.ts';
import { nextFree } from '../src/core/places.ts';
import { compileQuery, filterParts, NO_FILTERS, searchOwned, type QueryEnv } from '../src/core/query.ts';
import { NEW_RULE, openRule, readRule, ruleName, sameRule, pinTags, type Rule } from '../src/core/rule.ts';
import { tagLabel, tagNames } from '../src/core/tags.ts';
import type { Binder, DeckCard, Entry, Place, Tag } from '../src/store/types.ts';
import { sampleDB, uuid } from './sample.ts';

const db = sampleDB(), card = (n: string) => db.byName(n)!;
const tag = (name: string): Tag => ({ id: uuid(`t ${name}`), kind: 'tag', name, added: 1 });
const trade = tag('Available for trade'), signed = tag('Signed'), draw = tag('Draw');
const binder = (name: string, more: Partial<Binder> = {}): Binder => ({ id: uuid(`b ${name}${more.color ?? ''}`), kind: 'binder', name, color: '#23858a', order: 0, added: 1, ...more });
let n = 0;
const e = (name: string, more: Partial<Entry> = {}, i = 0): Entry => ({ id: uuid(`e${n++}`), kind: 'entry', print: db.printing(card(name).prints[i]).id, oid: card(name).oid, name, qty: 1, finish: 'nonfoil', condition: 'NM', lang: 'en', binder: null, added: 1, ...more });
const own = [e('Sol Ring', { tags: [trade.id] }), e('Sol Ring', { qty: 2 }), e('Lightning Bolt', { tags: [signed.id, trade.id].sort() }), e('Serra Angel', { tags: [signed.id] }), e('Harmonize')];
const env: QueryEnv = { db, entries: own, tags: [trade, signed, draw], binders: [], decks: [], owned: new Map(own.map((x) => [x.oid, 1])) };
const find = (q: string, v = env) => { const c = compileQuery(q, v); return { names: searchOwned(c, v).map((r) => `${r.entries!.reduce((k, x) => k + x.qty, 0)} ${r.card.name}`).sort(), c }; };

test('a search finds only the tagged copies, by id, name or part of a name', () => {
  for (const q of [`tag:${trade.id}`, 'tag:"available for trade"', 'tag:TRADE', 'tag:trade']) assert.deepEqual(find(q).names, ['1 Lightning Bolt', '1 Sol Ring'], q);
  assert.deepEqual(find('tag:trade tag:signed').names, ['1 Lightning Bolt']); assert.deepEqual(find('tag:trade -tag:signed').names, ['1 Sol Ring']); assert.deepEqual(find('-is:tagged').names, ['1 Harmonize', '2 Sol Ring']); assert.deepEqual(find('tag:any').names, find('is:tagged').names);
  assert.equal(find('tag:trade').c.mine, true);
});
test('a tag called Draw is not the purpose called draw', () => {
  assert.deepEqual(find('role:draw').names, ['1 Harmonize']); assert.deepEqual(find('otag:draw').names, ['1 Harmonize']); assert.deepEqual(find('tag:draw').names, []);
});
test('a tag that was deleted stops the search rather than matching everything', () => {
  const gone = { ...env, tags: [signed] };
  for (const q of [`tag:${trade.id}`, `-tag:${trade.id}`, `t:artifact or tag:${trade.id}`, 'tag:trade']) { const c = compileQuery(q, gone); assert.deepEqual(c.missing, ['tag'], q); assert.ok(openRule({ ...NEW_RULE, text: q }, gone).stopped, q); }
  assert.ok(openRule({ ...NEW_RULE, filters: { ...NO_FILTERS, tags: [trade.id] } }, gone).stopped); assert.ok(openRule({ ...NEW_RULE, not: [`tag:${trade.id}`] }, gone).stopped);
});
test('saving a search keeps its tags by id, so a new name changes nothing', () => {
  const said = (r: Partial<Rule>) => pinTags({ ...NEW_RULE, scope: { in: 'mine' }, ...r }, env), rename = (v: QueryEnv): QueryEnv => ({ ...v, tags: v.tags!.map((t) => (t.id === trade.id ? { ...t, name: 'Swaps' } : t)) });
  const cases: Partial<Rule>[] = [{ text: 'tag:trade t:artifact' }, { text: 'artifacts tagged available for trade' }, { text: 't:artifact', filters: { ...NO_FILTERS, tags: [trade.id] } }, { text: 't:artifact -tag:signed tag:trade' }, { text: '(tag:trade or t:land) t:artifact' }, { text: 't:artifact', any: ['tag:trade'] }];
  for (const c of cases) {
    const r = said(c), json = JSON.stringify(r); assert.equal(r.v, 2); assert.ok(!/trade/i.test(json), json);
    for (const v of [env, rename(env)]) { const o = openRule(readRule(JSON.parse(json))!, v); assert.ok(!o.stopped, o.query); assert.deepEqual(searchOwned(o.compiled, v).map((x) => x.card.name), ['Sol Ring'], o.query); }
  }
  assert.deepEqual(said({ text: 'tag:trade t:artifact' }).filters.tags, [trade.id]); assert.deepEqual(said({ text: '-tag:signed' }).not, [`tag:${signed.id}`]);
  assert.match(ruleName(said({ text: 'tag:trade' }), env), /^Tagged Available for trade$/); assert.equal(said({ text: 'elf' }).v, 1);
  assert.equal(readRule({ ...NEW_RULE, v: 3 }), null);
});
test('a rule saved before tags existed is the same as one without any', () => {
  const { tags: _, ...old } = NO_FILTERS; assert.ok(sameRule({ ...NEW_RULE, filters: old as never }, NEW_RULE)); assert.ok(!sameRule(NEW_RULE, { ...NEW_RULE, filters: { ...NO_FILTERS, tags: [trade.id] } }));
  assert.deepEqual(filterParts({ ...NO_FILTERS, tags: [trade.id, signed.id] }, { tag: (t) => tagNames({ tags: [t] }, env.tags!)[0] }).map((p) => p.label), ['Tagged Available for trade', 'Tagged Signed']);
});
test('everyday wording finds tags only when it says so', () => {
  const read = (text: string) => openRule({ ...NEW_RULE, text }, env);
  assert.match(read('red cards tagged signed').query, new RegExp(`c>=r tag:${signed.id}`)); assert.match(read('not tagged signed').query, new RegExp(`-tag:${signed.id}`)); assert.equal(read('tagged').query, '(is:tagged)');
  assert.ok(!read('signed').query.includes('tag:')); assert.equal(read('tagged nonsense').stopped, true);
});
test('tags with one name are told apart, and spreadsheets and lists never mention them', () => {
  const twin = { ...trade, id: uuid('zz') }, all = [trade, twin]; assert.equal(new Set(all.map((t) => tagLabel(t, all))).size, 2);
  const b = binder('Main', { shelf: 'Secret shelf' }), l = [e('Sol Ring', { tags: [trade.id], binder: b.id })];
  for (const s of ['full', 'manabox', 'moxfield'] as const) assert.ok(!/Available|Secret|[0-9a-f-]{36}.*trade/i.test(collectionCsv(db, l, [b], s)) && !collectionCsv(db, l, [b], s).includes(trade.id)); assert.ok(!/trade/i.test(collectionText(db, l)));
});
test('history says what was tagged, not that cards moved', () => {
  const a = e('Sol Ring', { qty: 3, binder: null }), x = { db, binders: [], tags: env.tags as Tag[] };
  const steps = [{ id: a.id, kind: 'entry' as const, before: a, after: { ...a, qty: 2, out: 1 } }, { id: 'n', kind: 'entry' as const, before: null, after: { ...a, id: 'n', qty: 1, tags: [trade.id] } }];
  assert.equal(changeTitle({ id: 'o', at: 1, steps }, x), 'Tagged 1 Sol Ring, Available for trade');
  assert.equal(changeTitle({ id: 'o', at: 1, steps: steps.map((s) => ({ ...s, before: s.after, after: s.before })) }, x), 'Took a tag off 1 Sol Ring, Available for trade');
  assert.equal(changeTitle({ id: 'o', at: 1, steps: [{ id: a.id, kind: 'entry', before: { ...a, tags: ['q'] }, after: a }, { id: 'q', kind: 'tag', before: { id: 'q', kind: 'tag', name: 'Old', added: 1 }, after: null }] }, x), 'Deleted tag Old');
  assert.deepEqual(changeLines([{ id: a.id, kind: 'entry', before: a, after: { ...a, tags: [signed.id] } }], x), ['Sol Ring: tagged Signed']);
  assert.equal(changeTitle({ id: 'o', at: 1, steps: [{ id: a.id, kind: 'entry', before: a, after: { ...a, binder: 'b' } }] }, x), 'Moved 3 Sol Ring');
});

// The shelf -------------------------------------------------------------------------------------------------------

const p = (page: number, pocket: number, side?: 'back'): Place => ({ page, pocket, ...(side ? { side } : {}) });
test('picks come in the order of the shelf, with unplaced cards in sight at the end', () => {
  const box1 = binder('Long box', { box: true, color: '#c2452d' }), box2 = binder('Long box', { box: true, color: '#4f8f3a' }), main = binder('Main'), all = [main, box1, box2];
  const l = [e('Sol Ring'), e('Harmonize', { binder: box2.id, place: { divider: 'A' } }), e('Harmonize', { binder: box1.id, place: { divider: '10' } }), e('Harmonize', { binder: box1.id, place: { divider: '2' } }), e('Sol Ring', { binder: main.id }),
    e('Sol Ring', { binder: main.id, place: p(2, 1) }), e('Sol Ring', { binder: main.id, place: p(1, 3, 'back') }), e('Sol Ring', { binder: main.id, place: p(1, 9) }), e('Sol Ring', { binder: main.id, place: p(1, 2) })];
  const want = [8, 7, 6, 5, 4, 3, 2, 1, 0].map((i) => l[i].id);
  for (let k = 0; k < 6; k++) {
    const mixed = [...l].sort(() => Math.random() - .5), picks = picksOf(mixed, all, (x) => x.name!), s = stops([...picks].reverse(), mixed, all, 'Not in a binder');
    assert.deepEqual(picks.map((x) => x.id), want); assert.deepEqual(s.stops.flatMap((x) => x.rows.map((r) => r.entry.id)), want);
    assert.deepEqual(s.stops.map((x) => x.title), ['Main', 'Long box (red)', 'Long box (green)', 'Not in a binder']); assert.deepEqual(s.gone, []);
  }
  assert.deepEqual(stops([{ id: 'x', qty: 1, name: 'Gone' }], l, all, '').gone.map((x) => x.name), ['Gone']); assert.equal(picksOf(l, all, (x) => x.name!, true).length, 2);
});
test('picks for a deck take each copy once, its own printing first, and say what isn’t owned', () => {
  const b = binder('Main'), l = [e('Sol Ring', { qty: 1 }, 0), e('Sol Ring', { qty: 2, binder: b.id, place: p(1, 1) }, 1), e('Lightning Bolt', { qty: 2 })], line = (name: string, qty: number, more: Partial<DeckCard> = {}): DeckCard => ({ oid: card(name).oid, name, qty, board: 'main', ...more });
  const deck = [line('Sol Ring', 2), line('Sol Ring', 1, { board: 'side', print: l[0].print }), line('Lightning Bolt', 4), line('Harmonize', 1, { board: 'maybe' })], r = picksFor(deck, l, [b], (x) => x.name!);
  assert.deepEqual(r.picks.map((x) => [x.name, x.qty]), [['Sol Ring', 2], ['Lightning Bolt', 2], ['Sol Ring', 1]]); assert.deepEqual(r.short, [{ name: 'Lightning Bolt', qty: 2 }]); assert.equal(r.picks.reduce((k, x) => k + x.qty, 0), allocate(deck, l).have);
});
test('the next free pocket goes by what’s there, and uses backs only if the binder does', () => {
  const b = binder('Main'), at = (...l: Place[]) => l.map((place) => e('Sol Ring', { binder: b.id, place }));
  assert.deepEqual(nextFree([], b), p(1, 1)); assert.deepEqual(nextFree(at(p(1, 1), p(1, 2), p(1, 4)), b), p(1, 3));
  const full = Array.from({ length: 9 }, (_, i) => p(1, i + 1)); assert.deepEqual(nextFree(at(...full), b), p(2, 1)); assert.deepEqual(nextFree(at(...full, p(3, 1, 'back')), b), p(1, 1, 'back')); assert.deepEqual(nextFree(at(...full, p(3, 1)), b, { page: 3 }), p(3, 2));
  assert.deepEqual(nextFree(at(...full.slice(0, 4)), { ...b, pockets: 4 }), p(2, 1)); assert.deepEqual(nextFree(at(p(1, 1)), b, { page: 7 }), p(7, 1)); assert.deepEqual(nextFree(at(p(1, 1, 'back')), b, { page: 1, side: 'back' }), p(1, 2, 'back'));
  assert.deepEqual(nextFree([...at(p(1, 1)), e('Sol Ring', { binder: 'other', place: p(1, 2) })], b), p(1, 2), 'another binder’s cards don’t count');
});

test('the large collection used for timing is the same every time, and a full backup of it restores exactly', async () => {
  const { bigCollection, bigBackup } = await import('./big.ts'), { compareBackup, planReplace, readBackup } = await import('../src/core/restore.ts');
  const small = { stacks: 600, lists: 12 }, a = bigCollection(db, small); assert.deepEqual(a, bigCollection(db, small)); assert.equal(a.entries.length, 600); assert.equal(a.decks.length, 12);
  const b = readBackup(bigBackup(db, small))!, none = { entries: [], binders: [], decks: [], goals: [], searches: [], tags: [], emptied: [] }, put = planReplace(none, b).put; assert.deepEqual(b.skipped, []); assert.equal(put.length, 600 + 40 + 12 + 4 + 5);
  assert.equal(compareBackup({ ...a, searches: [], emptied: [] }, b).exact, true);
  // Every copy is on a pick list of everything, once, however long the list.
  const s = stops(picksOf(a.entries, a.binders, (x) => x.name!), a.entries, a.binders, 'None'); assert.equal(new Set(s.stops.flatMap((x) => x.rows.map((r) => r.entry.id))).size, 600);
});
