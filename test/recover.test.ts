// From pasted text to a deck, a backup, a recovery and a search: every line accounted for, and every card where it was.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backup, deckText } from '../src/core/exporters.ts';
import { importAny } from '../src/core/importers.ts';
import { analyze } from '../src/core/suggest.ts';
import { playsAsLand } from '../src/core/cards.ts';
import { compareRows, toAdd } from '../src/core/compare.ts';
import { NO_FILTERS, searchIn, type Row } from '../src/core/query.ts';
import { compareBackup, planMissing, readBackup } from '../src/core/restore.ts';
import { NEW_RULE, openRule, type Rule } from '../src/core/rule.ts';
import type { Binder, Deck, DeckCard, Entry, Goal, Item, Saved } from '../src/store/types.ts';
import { sampleDB, uuid } from './sample.ts';

const db = sampleDB(), card = (n: string) => db.byName(n)!;
type All = { entries: Entry[]; binders: Binder[]; decks: Deck[]; goals: Goal[]; searches: Saved[] };
const ALL: All = { entries: [], binders: [], decks: [], goals: [], searches: [] };
let n = 0; const newId = () => uuid(`made ${n++}`);
const put = (d: All, items: Item[]): All => { const of = (k: string, l: Item[]) => [...new Map([...l, ...items.filter((x) => x.kind === k)].map((x) => [x.id, x])).values()] as any; return { entries: of('entry', d.entries), binders: of('binder', d.binders), decks: of('deck', d.decks), goals: of('goal', d.goals), searches: of('search', d.searches) }; };
const file = (d: All) => readBackup(backup(d.entries, d.binders, d.decks, d.goals, d.searches))!;
const line = (name: string, qty = 1, more: Partial<DeckCard> = {}): DeckCard => ({ oid: card(name).oid, qty, board: 'main', ...more });
const deck = (name: string, cards: DeckCard[], more: Partial<Deck> = {}): Deck => ({ id: uuid(name), kind: 'deck', name, format: 'modern', added: 1, edited: 1, cards, ...more });
const saved = (name: string, rule: Partial<Rule>): Saved => ({ id: uuid(`s ${name}`), kind: 'search', name, rule: { ...NEW_RULE, ...rule }, added: 1 });
const run = (d: All, rule: Partial<Rule>): Row[] => { const r = { ...NEW_RULE, ...rule }, env = { db, decks: d.decks, binders: d.binders, entries: d.entries }, o = openRule(r, env); assert.ok(!o.stopped, o.query); return searchIn(r.scope, o.compiled, env, { printings: r.printings }); };
const names = (rows: Row[]) => rows.map((r) => r.card.name).sort();

// Every line counts ------------------------------------------------------------------------------------------------

const read = (text: string) => { const r = importAny(db, text); return { cards: r.rows.filter((x) => x.print).map((x) => `${x.qty} ${x.print!.card.name}`), lost: r.rows.filter((x) => !x.print).map((x) => x.raw), bad: r.badQty.map((x) => x.raw), aside: r.aside.map((x) => x.raw) }; };
test('a card whose name starts like a heading is still a card', () => {
  assert.deepEqual(read('Island\nAbout Face\nLightning Bolt').cards, ['1 Island', '1 About Face', '1 Lightning Bolt']);
  assert.deepEqual(read('Island\n1 About Face\nLightning Bolt').cards, ['1 Island', '1 About Face', '1 Lightning Bolt']);
  assert.deepEqual(read('about face (USG) 907').cards, ['1 About Face']);
  assert.deepEqual(read('1996 World Champion\n2 1996 World Champion\n1996 World Champion (USG) 908').cards, ['1 1996 World Champion', '2 1996 World Champion', '1 1996 World Champion']);
});
test('a name means the real card, not the art card or token with the same name', () => {
  for (const t of ['Delver of Secrets', '1 Delver of Secrets', '1 Delver of Secrets (ISD) 51', 'Delver of Secrets // Insectile Aberration']) assert.deepEqual(read(t).cards, ['1 Delver of Secrets // Insectile Aberration'], t);
  assert.deepEqual(read('1 Delver of Secrets (TFDN) 51').cards, ['1 Delver of Secrets // Delver of Secrets'], 'unless the set and number say so');
  const d = deck('Blue', [line('Delver of Secrets // Insectile Aberration', 4)]); assert.deepEqual(importAny(db, deckText(db, d)).rows.map((r) => r.print!.card.oid), [d.cards[0].oid]);
  assert.deepEqual(read('Summon: Choco/Mog\n2 summon: choco/mog (USG) 909').cards, ['1 Summon: Choco/Mog', '2 Summon: Choco/Mog']);
});
test('every line is a card, a heading, or shown as something else', () => {
  const arena = importAny(db, 'About\nName Burn & friends\n\nDeck\n4 Lightning Bolt');
  assert.deepEqual([arena.deckName, arena.rows.length, arena.aside.length], ['Burn & friends', 1, 0]);
  assert.deepEqual(read('About this deck\n1 Island'), { cards: ['1 Island'], lost: ['About this deck'], bad: [], aside: [] });
  assert.deepEqual(read('// Sideboard\n1 Island\n# 2 Fireball\n// sold\nSB:\n0 Lightning Bolt'), { cards: ['1 Island'], lost: ['SB:'], bad: ['0 Lightning Bolt'], aside: ['# 2 Fireball', '// sold'] });
  // Nothing may go missing, whatever is typed.
  const odd = ['About', 'About:', 'about face', 'Name', 'Name x', '//', '# x', 'SB: ', 'SB: Island', '4', '4x', '(LEA)', '*F*', 'Deck (60)', 'Sideboard:', 'Tokens', '0 Island', '99999999 Island', '1 Island [x]', '—', '1996 World Champion'];
  for (const a of odd) for (const b of odd) {
    const r = importAny(db, `1 Forest\n${a}\n${b}`), heading = (s: string) => /^(about:?|deck \(60\)|sideboard:)$/i.test(s.trim());
    assert.equal(r.rows.length + r.badQty.length + r.aside.length + [a, b].filter(heading).length, 3, `${a} / ${b}`);
  }
});
test('ManaBox writes its headings in square brackets', () => {
  const r = importAny(db, '[COMMANDER]\n1 Lathril, Blade of the Elves\n\n[CREATURES]\n1 Llanowar Elves\n\n[INSTANTS]\n1 Sample Rebirth // Sample Mire\n\n[LANDS]\n30 Forest\n\n[SIDEBOARD]\n1 Fireball\n[MAYBEBOARD] (1)\n1 Island');
  assert.deepEqual(r.rows.map((x) => [x.print?.card.name.split(' // ')[0], x.board]), [['Lathril, Blade of the Elves', 'command'], ['Llanowar Elves', 'main'], ['Sample Rebirth', 'main'], ['Forest', 'main'], ['Fireball', 'side'], ['Island', 'maybe']]);
  assert.deepEqual([r.aside, r.badQty, r.split], [[], [], undefined]);
  // Someone's own heading is never a card. It's shown, and it ends the command zone.
  const own = importAny(db, '[Commander]\n1 Lathril, Blade of the Elves\n[Ramp]\n1 Llanowar Elves');
  assert.deepEqual([own.rows.map((x) => x.board), own.aside.map((x) => x.raw)], [['command', 'main'], ['[Ramp]']]);
});
test('a spell with a land on its back counts toward a deck’s lands', () => {
  const d = deck('Rebirth', [line('Forest', 30), line('Sample Rebirth // Sample Mire', 3), line('Sample Beast // Sample Roar', 2), line('Sample Scholar // Sample, the Awakened', 1)]), a = analyze(db, d);
  assert.deepEqual([a.roles.find((r) => r.role === 'land')!.have, a.curve[1]], [33, 3]);
  assert.deepEqual(['Forest', 'Sample Rebirth // Sample Mire', 'Sample Beast // Sample Roar', 'Lightning Bolt'].map((n) => playsAsLand(db.byName(n)!)), [true, true, false, false]);
});
test('a spreadsheet row with nothing in it to add is shown too', () => {
  const r = importAny(db, 'Name,Quantity,Set code\nIsland,0,lea\n,3,lea\nForest,1,lea\n,,');
  assert.deepEqual([r.rows.length, r.aside.map((x) => x.line)], [1, [2, 3]]);
});

// Blank lines ------------------------------------------------------------------------------------------------------

const TWENTY = ['Lightning Bolt', 'Counterspell', 'Serra Angel', 'Llanowar Elves', 'Elvish Mystic', 'Elvish Archdruid', 'Imperious Perfect', 'Elvish Visionary', 'Beast Whisperer', 'Harmonize', 'Cultivate', 'Beast Within', 'Putrefy', 'Damnation', 'Wrath of God', "Night's Whisper", 'Goblin Grenade', 'Tarmogoyf', 'Fireball', 'Kitchen Finks'];
const list = (qty: number, ...gaps: number[]) => TWENTY.map((c, i) => `${qty} ${c}${gaps.includes(i + 1) ? '\n' : ''}`).join('\n');
const boards = (text: string, split?: boolean) => { const b = { main: 0, side: 0, command: 0, maybe: 0 }; for (const r of importAny(db, text, split).rows) b[r.board!] += r.qty; return [b.main, b.side, b.command, b.maybe]; };
test('a blank line only splits off a sideboard where the blank line is', () => {
  for (const gaps of [[], [1], [8], [15], [1, 8], [5, 10, 15], [20]]) assert.deepEqual(boards(list(3, ...gaps)), [60, 0, 0, 0], `gaps after ${gaps}`);
  // A full deck, then up to 15 more: that's how Magic Online writes a sideboard. A gap before it changes nothing.
  for (const gaps of [[15], [1, 15], [8, 15]]) assert.deepEqual(boards(`${list(4, ...gaps)}`.replace(/4 (Night's Whisper|Goblin Grenade|Tarmogoyf|Fireball|Kitchen Finks)/g, '3 $1')), [60, 15, 0, 0], `gaps after ${gaps}`);
  const r = importAny(db, list(3, 8, 15)); assert.deepEqual([r.split, boards(list(3, 8, 15), true)], [{ line: 18, copies: 15, taken: false }, [45, 15, 0, 0]], 'the user can still say it is one');
  assert.equal(importAny(db, list(3, 8)).split, undefined, 'more than a sideboard holds is not offered');
  const both = `${list(4, 15)}`.replace(/4 (Night's Whisper|Goblin Grenade|Tarmogoyf|Fireball|Kitchen Finks)/g, '3 $1');
  assert.deepEqual([importAny(db, both).split, boards(both, false)], [{ line: 17, copies: 15, taken: true }, [75, 0, 0, 0]], 'and can undo it');
  assert.deepEqual(boards(`${list(4)}\n5 Forest\n\n15 Island`), [100, 0, 0, 0], 'a hundred cards is a commander deck');
});
test('headings decide the boards when there are any', () => {
  assert.deepEqual(boards(`Deck\n${list(3, 8, 15)}`), [60, 0, 0, 0]);
  assert.deepEqual(boards(`${list(4, 8, 15)}\n\nSideboard\n2 Forest\n\n1 Island`), [80, 3, 0, 0]);
  assert.deepEqual(boards(`${list(4, 15)}\nSB: 2 Forest`), [80, 2, 0, 0]);
  assert.deepEqual(boards('Commander\n1 Lathril, Blade of the Elves\n\n1 Sol Ring\n30 Forest'), [31, 0, 1, 0], 'the rest of the deck is not all commanders');
  assert.deepEqual(boards('Commander\n1 Tymna the Weaver\n\n1 Thrasios, Triton Hero\n\nDeck\n1 Sol Ring'), [1, 0, 2, 0]);
  assert.deepEqual(boards('Maybeboard\n1 Sol Ring\n\n1 Forest'), [0, 0, 0, 2]);
});
test('a pasted list, the deck made from it, its export and its backup all agree', () => {
  for (const text of [list(3), list(3, 1), list(3, 8), list(3, 15), `${list(3, 8)}\n\nSideboard\n2 About Face\n\n1 Island`, `Commander\n1 Lathril, Blade of the Elves\n\n${list(1, 4)}`]) {
    const of = (t: string) => importAny(db, t).rows.map((r) => [r.print!.card.name, r.qty, r.board]).sort();
    const d = deck('Pasted', importAny(db, text).rows.map((r) => line(r.print!.card.name, r.qty, { board: r.board }))), back = file({ ...ALL, decks: [d] });
    assert.deepEqual(of(deckText(db, d)), of(text)); assert.deepEqual(of(deckText(db, back.decks[0])), of(text));
    const now = put(ALL, planMissing(ALL, back, newId).put); assert.ok(compareBackup(now, back).exact); assert.deepEqual(names(run(now, { scope: { in: 'decks', deck: d.id } })), [...new Set(of(text).map((x) => x[0]))].sort());
  }
});

// Adding what's missing from a backup --------------------------------------------------------------------------------

test('an old note is only there already if the whole of it is', () => {
  const d = deck('Trade', [line('Lightning Bolt')], { notes: 'paid' }), back = file({ ...ALL, decks: [d] });
  const now = (notes?: string): All => ({ ...ALL, decks: [{ ...d, notes }] });
  for (const other of ['unpaid', 'paid in full', 'PAID', 'not paid\npaid']) {
    const ask = planMissing(now(other), back, newId); assert.deepEqual([ask.unsureDecks, ask.put.length], [['Trade'], 0], other);
    const yes = planMissing(now(other), back, newId, true), after = put(now(other), yes.put);
    assert.deepEqual(after.decks.map((x) => [x.name, x.notes]), [['Trade', other], ['Trade (backup)', 'paid']]);
    for (const again of [undefined, true, false]) { const p = planMissing(after, back, newId, again); assert.deepEqual([p.put.length, p.unsureDecks], [0, []]); }
  }
  for (const other of ['paid', ' paid ', 'paid\n\nunpaid', 'unpaid\n\npaid']) { const p = planMissing(now(other), back, newId); assert.deepEqual([p.put.length, p.unsureDecks], [0, []], other); }
});
test('a recovered search looks in the recovered deck', () => {
  const burn = deck('Burn', [line('Lightning Bolt', 4)]), here = { ...ALL, decks: [{ ...burn, cards: [line('Island', 4)] }] };
  const rules: Record<string, Partial<Rule>> = {
    scope: { text: 'lightning bolt', scope: { in: 'decks', deck: burn.id } }, filter: { filters: { ...NO_FILTERS, deck: burn.id } }, typed: { text: `deck:${burn.id}` }, quoted: { text: `c:r deck="${burn.id}"` }, named: { text: 'c:r deck:burn' },
    words: { text: 'red cards in burn' }, any: { any: [`deck:${burn.id}`, 'deck:"Burn"'] }, not: { text: 't:instant c:r', scope: { in: 'decks', deck: burn.id }, not: ['deck:nothing'.replace('nothing', uuid('Other'))] } };
  const other = deck('Other', [line('Forest')]), back = file({ ...ALL, decks: [burn, other], searches: Object.entries(rules).map(([k, r]) => saved(k, r)) });
  const p = planMissing(here, back, newId, undefined, { db }), now = put(here, p.put), copy = now.decks.find((d) => d.name === 'Burn (backup)')!;
  assert.deepEqual(p.moved.map((m) => [m.deck, m.to]), [['Burn', 'Burn (backup)']]); assert.deepEqual([...p.moved[0].searches].sort(), Object.keys(rules).sort());
  for (const s of now.searches) { assert.ok(names(run(now, s.rule)).includes('Lightning Bolt'), `${s.name}: ${s.rule.text}`); assert.ok(!names(run(now, s.rule)).includes('Island'), s.name); }
  assert.equal(now.searches.find((s) => s.name === 'scope')!.rule.scope.deck, copy.id);
  // Doing it again adds nothing, and a search brought back later finds the copy that's already here.
  assert.equal(planMissing(now, back, newId, undefined, { db }).put.length, 0);
  const later = planMissing({ ...now, searches: [] }, back, newId, undefined, { db }); assert.equal(later.newDecks.length, 0); for (const x of later.put as Saved[]) assert.ok(names(run(now, x.rule)).includes('Lightning Bolt'), x.name);
  // Or it can go on looking in the deck as it is now.
  const live = planMissing(here, back, newId, undefined, { db, live: true }), kept = put(here, live.put); assert.deepEqual(live.moved, p.moved);
  assert.equal(kept.searches.find((s) => s.name === 'scope')!.rule.scope.deck, burn.id); assert.deepEqual(names(run(kept, kept.searches.find((s) => s.name === 'filter')!.rule)), ['Island']);
  // A deck that isn't copied keeps its searches.
  assert.deepEqual(planMissing({ ...ALL, decks: [burn] }, back, newId, undefined, { db }).moved, []);
});
test('a search for what fits a commander follows the recovered deck', () => {
  const elves = deck('Elves', [line('Lathril, Blade of the Elves', 1, { board: 'command' })], { format: 'commander' }), here = { ...ALL, decks: [{ ...elves, cards: [line('Jace, the Mind Sculptor')] }] };
  const back = file({ ...ALL, decks: [elves], searches: [saved('filter', { filters: { ...NO_FILTERS, fits: elves.id } }), saved('typed', { text: 'fits:elves t:instant' }), saved('words', { text: 'instants for elves' })] });
  const now = put(here, planMissing(here, back, newId, undefined, { db }).put);
  for (const s of now.searches) { const got = names(run(now, s.rule)); assert.ok(got.includes('Putrefy') && !got.includes('Counterspell'), s.name); }
});
test('a foil goal is not the same goal as one for any finish', () => {
  const g = (id: string, more: Partial<Goal> = {}): Goal => ({ id: uuid(id), kind: 'goal', name: 'Alpha', set: 'lea', count: 'cards', variants: false, finish: 'any', added: 1, ...more });
  const here = { ...ALL, goals: [g('a')] };
  for (const more of [{ finish: 'foil' }, { finish: 'both' }, { count: 'prints' }, { count: 'prints', variants: true }] as Partial<Goal>[]) {
    const back = file({ ...ALL, goals: [g('a'), g('b', more)] }), now = put(here, planMissing(here, back, newId).put);
    assert.deepEqual(now.goals.map((x) => x.id), [uuid('a'), uuid('b')]); assert.equal(planMissing(now, back, newId).put.length, 0);
  }
  assert.equal(planMissing(here, file({ ...ALL, goals: [g('b')] }), newId).put.length, 0, 'the same goal made twice is still one');
});

// Which printing a deck uses -------------------------------------------------------------------------------------------

test('a set filter says when the deck uses another printing', () => {
  const bolt = (set: string, cn: string) => line('Lightning Bolt', 1, { print: db.printBySetNumber(set, cn)!.id });
  const at = (text: string, ...decks: Deck[]) => run({ ...ALL, decks }, { text, scope: { in: 'decks' } }).map((r) => [r.print.set.code, r.match?.set.code]);
  const a = deck('A', [bolt('2xm', '129')]), b = deck('B', [bolt('lea', '161')]), open = deck('C', [line('Lightning Bolt')]);
  assert.deepEqual([at('s:2xm', a), at('s:lea', a), at('s:lea unique:prints', a), at('s:2xm unique:prints', a)], [[['2xm', undefined]], [['2xm', 'lea']], [], [['2xm', undefined]]]);
  assert.deepEqual(at('s:lea', a, b), [['lea', undefined]], 'another deck has that very printing');
  assert.deepEqual(run({ ...ALL, decks: [open] }, { text: 's:lea', scope: { in: 'decks' } })[0].inDecks!.map((x) => x.picked), [false]);
  assert.deepEqual(at('lightning bolt', a), [['2xm', undefined]]);
});

// Comparing a list with what's here ------------------------------------------------------------------------------------

const held = (id: string, name: string, qty: number, more: Partial<Entry> = {}): Entry => { const p = db.printBySetNumber('2xm', '129')!; const q = name === 'Lightning Bolt' ? p : db.defaultPrinting(card(name)); return { id, kind: 'entry', print: q.id, oid: q.card.oid, qty, finish: 'nonfoil', condition: 'NM', lang: 'en', binder: null, added: 1, ...more }; };
const compare = (text: string, entries: Entry[], where: (r: any) => string | null | undefined = (r) => r.binder ?? null) => { const r = importAny(db, text), rows = r.rows.filter((x) => x.print); return compareRows(rows, entries, { where, anywhere: !rows.some((x) => x.binder), loose: r.format === 'card list' }); };
const sum = (l: { qty: number }[]) => l.reduce((n, x) => n + x.qty, 0);
test('comparing the same file twice adds its cards once', () => {
  const csv = 'Name,Set code,Collector number,Quantity,Binder\nLightning Bolt,2xm,129,2,Trades\nLightning Bolt,2xm,129,2,Trades', first = compare(csv, [held('a', 'Lightning Bolt', 3, { binder: 'Trades' })]);
  assert.deepEqual([first.here, sum(first.add), first.near.length, first.more.length], [3, 1, 0, 0], 'repeated rows are added up first');
  const second = compare(csv, [held('a', 'Lightning Bolt', 4, { binder: 'Trades' })]); assert.deepEqual([second.here, sum(second.add)], [4, 0]);
  const third = compare(csv, [held('a', 'Lightning Bolt', 6, { binder: 'Trades' })]); assert.deepEqual([sum(third.add), sum(third.more)], [0, 2], 'and more here than in the file is only mentioned');
  assert.equal(sum(compare(csv, [held('a', 'Lightning Bolt', 4, { binder: 'Trades', finish: 'foil' })]).near), 4, 'a foil may or may not be the same card');
});
test('cards that could be the same are asked about, not guessed', () => {
  const csv = 'Name,Set code,Collector number,Quantity,Condition,Binder\nLightning Bolt,2xm,129,2,NM,Trades', c = compare(csv, [held('a', 'Lightning Bolt', 1, { binder: 'Trades', condition: 'LP' }), held('b', 'Lightning Bolt', 1, { binder: 'Box' })]);
  assert.deepEqual([c.here, sum(c.add), c.near.map((n) => [n.entry.id, n.why])], [0, 0, [['a', 'details'], ['b', 'binder']]]); assert.deepEqual([sum(toAdd(c, true)), sum(toAdd(c, false))], [0, 2]);
  // A plain list says neither condition nor binder, so those aren't held against it.
  assert.deepEqual([compare('2 Lightning Bolt (2XM) 129', [held('a', 'Lightning Bolt', 1, { condition: 'LP', binder: 'Trades' }), held('b', 'Lightning Bolt', 1)])].map((x) => [x.here, sum(x.add), x.near.length]), [[2, 0, 0]]);
  // Nor a printing, when it doesn't name one. One copy here is never counted for two lines.
  const both = compare('1 Lightning Bolt (2XM) 129\n1 Lightning Bolt', [held('a', 'Lightning Bolt', 1)]); assert.deepEqual([both.here, sum(both.add)], [1, 1]);
  assert.deepEqual(compare('Name,Set code,Collector number,Quantity,Binder\nLightning Bolt,2xm,129,1,New one', [held('a', 'Lightning Bolt', 1, { binder: 'Trades' })], () => undefined).near.map((n) => n.why), ['binder']);
});
