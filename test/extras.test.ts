// The deck power check, prices, and sending scans to several binders.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Combos, variants } from '../scripts/combos.mjs';
import { pack, unpack } from '../scripts/prices.mjs';
import { ComboDB, twoCard, wins } from '../src/core/combos.ts';
import { blindSpots, bracketFloor, LISTED, paceScore, powerOf, practice } from '../src/core/power.ts';
import { ageText, deckPrice, money, Prices, usualFinish, valueOf } from '../src/core/prices.ts';
import { resolve } from '../src/core/formats.ts';
import { printOf } from '../src/core/resolve.ts';
import { addScan, goesTo, sendScans, splitScan, type Scanned } from '../src/scan/tray.ts';
import type { DeckCard, Entry } from '../src/store/types.ts';
import { product, sampleCombos, sampleParts, samplePrices, uuid } from './sample.ts';

const { db, tcg } = sampleParts();
const card = (n: string) => db.byName(n)!;
const made = new Combos(); for (const v of sampleCombos()) made.add(v);
const book = new ComboDB(JSON.parse(JSON.stringify(made.finish('2026-12-19'))), db);
const line = (n: string, qty = 1, board: DeckCard['board'] = 'main'): DeckCard => ({ oid: card(n).oid, qty, board });
const deckOf = (...more: DeckCard[]) => ({ format: 'commander', cards: [line('Lathril, Blade of the Elves', 1, 'command'), line('Forest', 25), line('Swamp', 12), ...more] });

test('combos are found in a deck, along with ones a single card short', () => {
  const oids = (...l: string[]) => new Set(l.map((n) => card(n).oid));
  const { complete, almost } = book.find(oids('Kitchen Finks', 'Elvish Archdruid', 'Llanowar Elves', 'Imperious Perfect'));
  assert.deepEqual(complete.map((c) => c.cards.map((x) => x.name)), [['Kitchen Finks', 'Elvish Archdruid']]);
  assert.ok(twoCard(complete[0]) && wins(complete[0]));
  assert.deepEqual(almost.map((a) => a.missing.name), ['Æther Vial']);
  const [plain] = book.find(oids('Lightning Bolt', 'Counterspell')).complete;
  assert.ok(!twoCard(plain), 'two cards that do something nice are not a combo the rules care about');
});
test('a long combo file is read piece by piece, wherever it is cut', async () => {
  const list = [{ id: 'a', note: 'a "quoted" } brace \\' }, { id: 'b', deep: { x: [{ y: 1 }] } }, { id: 'ü' }];
  const bytes = new TextEncoder().encode(JSON.stringify({ timestamp: 'x', version: { a: 1 }, variants: list, aliases: [{ id: 'no' }] }));
  for (const size of [1, 7, 4096]) { const out = []; for await (const v of variants((async function* () { for (let i = 0; i < bytes.length; i += size) yield bytes.slice(i, i + size); })())) out.push(v); assert.deepEqual(out, list); }
});
test('the bracket floor follows the rules of December 2026', () => {
  assert.equal(LISTED.length, 59);
  const at = (...l: string[]) => bracketFloor(db, resolve(db, deckOf(...l.map((n) => line(n)))), book.find(new Set(l.map((n) => card(n).oid))).complete);
  assert.deepEqual([at('Cultivate').bracket, at('Cultivate').rules.length], [1, 0]);
  assert.equal(at('Demonic Tutor').bracket, 3, 'one Game Changer');
  // Whether a combo or a run of extra turns is the plan is for the player to say.
  const loop = at('Kitchen Finks', 'Elvish Archdruid'); assert.deepEqual([loop.bracket, loop.most, loop.asks.map((a) => a.id)], [1, 4, ['loops']], 'a two-card combo');
  const turns = (meant?: any) => bracketFloor(db, resolve(db, deckOf(line('Sample Hourglass'), line('Sample Sundial'))), [], meant);
  assert.deepEqual([turns(), turns({ turns: true }), turns({ turns: false }), turns({ loops: true })].map((f) => [f.bracket, f.most]), [[1, 4], [4, 4], [1, 1], [1, 4]]);
  assert.equal(at('Sample Hourglass').asks.length, 0, 'one extra turn is no chain');
  assert.equal(at('Llanowar Elves', 'Æther Vial', 'Imperious Perfect').bracket, 1, 'three cards and something else');
  // Four Game Changers is Bracket 4, and seven is Bracket 5.
  const list = resolve(db, deckOf()), many = (n: number) => bracketFloor(db, Array.from({ length: n }, () => ({ ...list[0], card: { ...card('Demonic Tutor') } })), []).bracket;
  assert.deepEqual([3, 4, 6, 7].map(many), [3, 4, 4, 5]);
  const fast = { ...card('Sol Ring'), name: 'Mana Vault', flags: 2 };
  assert.equal(bracketFloor(db, [{ ...list[0], card: fast }], []).bracket, 4, 'one piece of listed fast mana');
});
test('a deck with nothing that deals damage is never said to win', () => {
  const run = (...l: DeckCard[]) => powerOf(db, { format: 'commander', cards: [line('Sample Sentry', 1, 'command'), ...l] }, book);
  for (const p of [run(line('Island', 99)), run(line('Island', 60), line('Sample Relic', 39)), run(line('Island', 60), line('Counterspell', 39))]) {
    assert.deepEqual([p.plays.finished, p.plays.comboShare], [0, 0]); assert.match(p.parts[0].text, /^No win by turn 16 in any of the practice games/); assert.ok(p.score <= 2.5, String(p.score));
  }
  // One attacker changes that, and other ways to win are named rather than guessed at.
  assert.ok(run(line('Island', 60), line('Sample Beast // Sample Roar', 39)).plays.finished > 0.9);
  const odd = run(line('Island', 60), line('Sample Triumph', 39)); assert.deepEqual([odd.plays.finished, odd.otherWins.map((c) => c.name)], [0, ['Sample Triumph']]);
  assert.equal(powerOf(db, deckOf()).checked, false, 'no combo list is not the same as no combos');
});
test('extra combats count, from the words on the card', () => {
  const run = (n: string) => powerOf(db, { format: 'commander', cards: [line('Lathril, Blade of the Elves', 1, 'command'), line('Forest', 25), line('Mountain', 15), line('Tarmogoyf', 39), line(n, 20)] }, book).plays.turn;
  assert.ok(run('Sample Assault') < run('Fireball') - 0.3, `${run('Sample Assault')} and ${run('Fireball')}`);
  assert.deepEqual(blindSpots(db), ['mass land denial']);
});
test('practice games are repeatable, and reward mana, combos and bigger threats', () => {
  const run = (...l: DeckCard[]) => powerOf(db, deckOf(...l), book);
  const slow = run(line('Relentless Rats', 62)), same = run(line('Relentless Rats', 62));
  assert.deepEqual(slow.plays, same.plays);
  const fast = run(line('Relentless Rats', 40), line('Llanowar Elves', 11), line('Elvish Mystic', 11));
  assert.ok(fast.plays.mana[3] > slow.plays.mana[3] + 0.5);
  const combo = run(line('Relentless Rats', 42), line('Kitchen Finks', 10), line('Elvish Archdruid', 10));
  assert.ok(combo.plays.comboShare > 0.5 && combo.plays.turn < slow.plays.turn && combo.score > slow.score);
  assert.ok(slow.score >= 1 && combo.score <= 10 && slow.parts.length === 4);
  assert.ok(paceScore(4) > paceScore(7) && paceScore(7) > paceScore(11) && paceScore(30) === 2);
  const flooded = practice(db, resolve(db, { cards: [line('Lathril, Blade of the Elves', 1, 'command'), line('Forest', 90), line('Llanowar Elves', 9)] }), []);
  assert.ok(flooded.keeps < 0.2);
});

const from = samplePrices(), raw = pack(tcg, new Map(Object.entries(from.found)), new Map(Object.entries(from.before)), from.taken, 'prints-x.bin', from.from).data;
const prices = new Prices(JSON.parse(JSON.stringify(raw)));
test('each price knows when it last moved', () => {
  const of = (set: string, n: string, f: 'nonfoil' | 'foil' = 'nonfoil') => prices.of(db.printBySetNumber(set, n)!, f);
  assert.equal(of('m10', '146').market, 173); assert.equal(of('m10', '146', 'foil').market, 1250);
  const day = (p: { since?: Date }) => p.since!.toISOString().slice(0, 10);
  assert.deepEqual([day(of('m10', '146')), of('m10', '146').atLeast], ['2026-12-18', false], 'it changed today');
  assert.deepEqual([day(of('cmr', '472')), of('cmr', '472').atLeast], ['2026-12-11', false], 'it has been the same for a week');
  assert.equal(of('cmr', '289').atLeast, true, 'the same since prices were first watched');
  assert.deepEqual(of('lea', '39'), { low: 79900 }, 'a listing is never passed off as a market price');
  assert.deepEqual(of('lea', '161'), {});
});
test('prices line up by product when the card list changes', () => {
  const back = unpack(raw, tcg);
  assert.deepEqual(back.get(`${product('Sol Ring', 'cmr 472')}/n`), [150, 0, raw.since[0][db.printBySetNumber('cmr', '472')!.index]]);
  const moved = { ids: [...tcg.ids].reverse(), etched: [...tcg.etched].reverse() };
  const again = pack(moved, back, back, from.taken, 'prints-y.bin', raw.from).data;
  assert.deepEqual([...again.market[0]].reverse(), raw.market[0]); assert.deepEqual([...again.since[0]].reverse(), raw.since[0]);
});
test('a total counts market prices only, and says how many cards have none', () => {
  const e = (set: string, n: string, qty: number, finish: Entry['finish'] = 'nonfoil'): Entry => { const p = db.printBySetNumber(set, n)!; return { id: uuid(`${set}${n}${finish}`), kind: 'entry', print: p.id, oid: p.card.oid, qty, finish, condition: 'NM', lang: 'en', binder: null, added: 1 }; };
  const v = valueOf(prices, [e('m10', '146', 2), e('m10', '146', 1, 'foil'), e('lea', '39', 1), e('lea', '161', 3)], (x) => printOf(db, x));
  assert.deepEqual([v.total, v.priced, v.unpriced, v.rows[0].total], [173 * 2 + 1250, 3, 4, 1250]);
  assert.deepEqual(prices.cheapest(card('Lightning Bolt').prints.map((i) => db.printing(i)))!.market, 173);
  assert.equal(money(123456), '$1,234.56');
  const t = new Date('2026-12-18T20:00:00Z'), after = (h: number) => ageText(t, t.getTime() + h * 36e5);
  assert.deepEqual([0.2, 1, 5, 47, 73].map(after), ['less than an hour ago', '1 hour ago', '5 hours ago', '47 hours ago', '3 days ago']);
});

test('a deck’s total never borrows another edition’s price', () => {
  const at = (set: string, n: string) => db.printBySetNumber(set, n)!, d = (set: string, n: string, qty = 1): DeckCard => ({ oid: at(set, n).card.oid, print: at(set, n).id, qty, board: 'main' });
  const none = new Map<string, number>();
  assert.deepEqual(deckPrice(db, prices, [d('m10', '146', 2)], none), { total: 346, counted: 2, standIn: 0, standInCards: 0, unpriced: 0, gap: 0, gapUnpriced: 0, short: 0 });
  const p = deckPrice(db, prices, [d('lea', '161'), d('lea', '39', 3)], new Map([[card('Lightning Bolt').oid, 1], [card('Serra Angel').oid, 3]]));
  assert.deepEqual(p, { total: 0, counted: 0, standIn: 173, standInCards: 1, unpriced: 3, gap: 173, gapUnpriced: 3, short: 4 });
  assert.equal(deckPrice(db, prices, [{ oid: card('Lightning Bolt').oid, print: uuid('gone'), qty: 1, board: 'main' }], none).standInCards, 1, 'nor when the chosen printing has left the database');
  assert.equal(deckPrice(db, prices, [{ oid: card('Lightning Bolt').oid, qty: 1, board: 'main' }], none).total, 173, 'with none chosen, the cheapest is the answer');
  const only = (finishes: number) => usualFinish({ finishes } as any); assert.deepEqual([only(1), only(3), only(2), only(4), only(6)], ['nonfoil', 'nonfoil', 'foil', 'etched', 'foil']);
});

test('scans keep the binder they were scanned into, and can be divided or copied', () => {
  let k = 0; const key = () => `k${++k}`;
  const s = (print: string, binder: string | null): Omit<Scanned, 'key' | 'qty'> => ({ print, finish: 'nonfoil', sure: true, binder });
  let t = addScan([], s('bolt', 'A'), key()); t = addScan(t, s('bolt', 'A'), key()); t = addScan(t, s('bolt', 'B'), key()); t = addScan(t, s('ring', 'B'), key());
  assert.deepEqual(t.map((x) => [x.print, x.binder, x.qty]), [['ring', 'B', 1], ['bolt', 'B', 1], ['bolt', 'A', 2]], 'switching binders starts a new row');
  const split = splitScan(t, t[2].key, [{ binder: 'A', qty: 1 }, { binder: 'C', qty: 1 }, { binder: null, qty: 0 }], key);
  assert.deepEqual(split.slice(2).map((x) => [x.binder, x.qty]), [['A', 1], ['C', 1]]);
  assert.equal(new Set(split.map((x) => x.key)).size, split.length);
  assert.deepEqual(sendScans(t, new Set([t[0].key, t[1].key]), ['C'], key).map((x) => x.binder), ['C', 'C', 'A']);
  assert.deepEqual(sendScans(t, new Set([t[0].key]), ['A', 'B'], key).map((x) => [x.print, x.binder]), [['ring', 'A'], ['ring', 'B'], ['bolt', 'B'], ['bolt', 'A']], 'a copy in each');
  assert.equal(sendScans(t, new Set([t[0].key]), [], key), t);
});

test('cards scanned for a deck stay apart from ones for a binder, until they are sent to one', () => {
  const s = { print: 'p', finish: 'nonfoil' as const, sure: true, binder: null }, of = (t: Scanned[]) => t.map((x) => [x.qty, x.binder, x.deck]);
  const t = addScan(addScan(addScan([], { ...s, deck: 'd' }, '1'), { ...s, deck: 'd' }, '2'), s, '3'); assert.deepEqual(of(t), [[1, null, undefined], [2, null, 'd']]);
  assert.deepEqual(of(sendScans(t, new Set(['1']), ['b'], () => 'n')), [[1, null, undefined], [2, 'b', undefined]]); assert.deepEqual(of(splitScan(t, '1', [{ binder: 'b', qty: 1 }, { binder: 'c', qty: 1 }], () => 'n')), [[1, null, undefined], [1, 'b', undefined], [1, 'c', undefined]]);
});

test('a scan meant for a deleted binder or deck never goes somewhere else by itself', () => {
  const here = { binders: [{ id: 'b' }], decks: [{ id: 'd' }] };
  assert.deepEqual([goesTo({ deck: 'd', binder: null }, here), goesTo({ deck: 'x', binder: null }, here), goesTo({ deck: 'x', binder: 'b' }, here)], [{ deck: 'd' }, 'gone', 'gone']);
  assert.deepEqual([goesTo({ binder: 'b' }, here), goesTo({ binder: 'x' }, here), goesTo({ binder: null }, here), goesTo({}, here, 'b'), goesTo({}, here)], [{ binder: 'b' }, 'gone', { binder: null }, { binder: 'b' }, { binder: null }]);
});
