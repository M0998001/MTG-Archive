// Search 2.0: purposes, everyday wording, suggestions, and one rule behind every way of searching.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backNamed, suggestCards } from '../src/core/complete.ts';
import { completions, interpret, without } from '../src/core/phrase.ts';
import { parentOf, purpose, PURPOSES } from '../src/core/purposes.ts';
import { compileQuery, copiesIn, NO_FILTERS, searchIn, type QueryEnv } from '../src/core/query.ts';
import { describe, dropPart, isBlank, NEW_RULE, openRule, readRule, ruleName, splitQuery, type Rule } from '../src/core/rule.ts';
import type { Deck, Entry } from '../src/store/types.ts';
import { sampleDB, uuid } from './sample.ts';

const db = sampleDB();
const card = (n: string) => db.byName(n)!;
const TRADES = uuid('trades'), FOILS = uuid('foils');
let n = 0;
const copy = (set: string, cn: string, qty: number, more: Partial<Entry> = {}): Entry => { const p = db.printBySetNumber(set, cn)!; return { id: uuid(`e${n++}`), kind: 'entry', print: p.id, oid: p.card.oid, qty, finish: 'nonfoil', condition: 'NM', lang: 'en', binder: null, added: n, ...more }; };
const deck: Deck = { id: uuid('deck'), kind: 'deck', name: 'Elf Ball', format: 'commander', added: 1, edited: 1, cards: [
  { oid: card('Lathril, Blade of the Elves').oid, qty: 1, board: 'command' }, { oid: card('Lightning Bolt').oid, qty: 1, board: 'main' },
  { oid: card('Beast Within').oid, qty: 1, board: 'main' }, { oid: card('Harmonize').oid, qty: 1, board: 'maybe' }, { oid: card('Putrefy').oid, qty: 1, board: 'side' }] };
// Two regular Magic 2010 Bolts, one foil Bolt from another set, no Alpha Bolt, and some removal, owned and not.
const entries = [
  copy('m10', '146', 2, { binder: TRADES }), copy('2xm', '129', 1, { finish: 'foil', binder: FOILS }), copy('2xm', '87', 1), copy('cmr', '289', 1), copy('cmr', '219', 1),
  copy('m10', '176', 1), copy('cmr', '236', 1), copy('m10', '111', 1), copy('isd', '51', 1), copy('eld', '141', 1), copy('m10', '140', 1),
];
const add = (k: 'oid' | 'print') => { const m = new Map<string, number>(); for (const e of entries) m.set(e[k], (m.get(e[k]) ?? 0) + e.qty); return m; };
const env: QueryEnv = { db, entries, owned: add('oid'), ownedPrints: add('print'), inDecks: new Map([[card('Lightning Bolt').oid, 1], [card('Beast Within').oid, 1], [card('Putrefy').oid, 1]]), decks: [deck], binders: [{ id: TRADES, name: 'Trades' }, { id: FOILS, name: 'Foils' }], binderName: (id) => (id === TRADES ? 'Trades' : id === FOILS ? 'Foils' : 'none') };
const rule = (r: Partial<Rule>): Rule => ({ ...NEW_RULE, ...r });
const run = (r: Partial<Rule>) => { const o = openRule(rule(r), env); assert.deepEqual(o.compiled.problems, []); assert.ok(!o.stopped, o.query); return searchIn(rule(r).scope, o.compiled, env, { printings: rule(r).printings }); };
const names = (r: Partial<Rule> | string) => run(typeof r === 'string' ? { text: r } : r).map((x) => x.card.name).sort();

test('suggestions: a prefix beats words in any order, and both beat a guess', () => {
  const s = (t: string) => suggestCards(db, t).map((x) => x.card.name);
  assert.equal(s('light')[0], 'Lightning Bolt');
  assert.equal(s('bolt lightning')[0], 'Lightning Bolt');
  assert.equal(s('LIGHTNING bolt')[0], 'Lightning Bolt', 'the real card comes before one with that name on its other half');
  const guess = suggestCards(db, 'lightnig bolt')[0];
  assert.ok(guess.card === card('Lightning Bolt') && guess.guess);
  assert.equal(s('aether vial')[0], 'Æther Vial');
  assert.ok(s('e').length === 0 && s('el').length <= 5);
  assert.deepEqual(s('t:elf'), [], 'advanced terms are left alone');
});

test('a set and number means that printing, with the copies owned', () => {
  const [s] = suggestCards(db, 'M10 146');
  assert.equal(s.print, db.printBySetNumber('m10', '146'));
  for (const t of ['M10 146', 'm10 #146', 'm10/146']) {
    const [r, ...more] = run({ text: t });
    assert.equal(r.print, db.printBySetNumber('m10', '146'));
    assert.equal(more.length, 0);
    assert.equal(env.ownedPrints!.get(r.print.id), 2);
  }
});

test('the other side of a card finds the whole card once, and opens on that side', () => {
  const [s, ...more] = suggestCards(db, 'insectile');
  assert.ok(s.card === card('Delver of Secrets') && s.back && !more.length);
  assert.ok(backNamed(s.card, 'Insectile Aberration') && !backNamed(s.card, 'delver'));
  assert.deepEqual(names('Insectile Aberration'), ['Delver of Secrets // Insectile Aberration']);
  assert.equal(suggestCards(db, 'stomp')[0].back, undefined, 'an adventure has nothing on its back');
});

test('black removal I own', () => {
  assert.deepEqual(names('Black removal I own'), ['Putrefy']);
  assert.ok(!names('Black removal').includes('Damnation'), 'a board wipe is its own purpose');
  assert.ok(names('black board wipes').includes('Damnation'));
});

test('under leaves the number out and up to includes it', () => {
  const under = names('Red creatures under 3 mana'), upTo = names('Up to 3 mana red creatures');
  assert.ok(under.includes('Emeritus of Conflict // Lightning Bolt') && !under.includes('Seven Dwarves'));
  assert.ok(upTo.includes('Emeritus of Conflict // Lightning Bolt') && upTo.includes('Seven Dwarves'));
  assert.deepEqual(names('red creatures up to 3 mana'), upTo);
  assert.deepEqual(names('red creatures 3 mana or less'), upTo);
  assert.deepEqual(names('red creatures between 3 and 4 mana'), names('c:r t:creature mv>=3 mv<=4'));
});

test('duplicates are counted among the copies that match', () => {
  assert.deepEqual(names('Foils I have duplicates of'), [], 'one foil and two regular copies');
  assert.deepEqual(names('duplicates'), ['Lightning Bolt']);
  const [foil] = run({ text: 'foils I own' });
  assert.ok(foil.card === card('Lightning Bolt') && copiesIn(foil) === 1, 'the regular copies of a foil card are not foils');
  assert.match(compileQuery('-copies>=2', env).problems[0], /copies/);
});

test('looking in the collection only counts copies that match, and keeps where they are', () => {
  const [r] = run({ text: 'lightning bolt', scope: { in: 'mine' } });
  assert.equal(copiesIn(r), 3);
  assert.deepEqual(r.entries!.map((e) => env.binderName!(e.binder)), ['Trades', 'Foils']);
  assert.equal(run({ text: 'lightning bolt', scope: { in: 'mine' }, printings: true }).length, 2);
  assert.equal(copiesIn(run({ filters: { ...NO_FILTERS, finish: 'foil' }, scope: { in: 'mine' } })[0]), 1);
  assert.equal(copiesIn(run({ text: 'cards in trades' })[0]), 2);
});

test('a deck shows where its cards are, and never says you own them', () => {
  const at = (n: string) => run({ scope: { in: 'decks', deck: deck.id } }).find((r) => r.card === card(n))!;
  assert.deepEqual(at('Harmonize').inDecks!.map((x) => x.board), ['maybe']);
  assert.equal(at('Lathril, Blade of the Elves').entries, undefined);
  assert.deepEqual(names({ text: 'is:owned', scope: { in: 'decks' } }), ['Beast Within', 'Lightning Bolt', 'Putrefy']);
  assert.deepEqual(names(`deck:"elf ball" c:r`), ['Lightning Bolt']);
  assert.ok(!names('deck:"elf ball"').includes('Harmonize'), 'a card being considered is not in the deck');
});

test('advanced searches still mean what they say', () => {
  const missing = run({ text: 's:lea -is:owned unique:prints' });
  assert.ok(missing.some((r) => r.print === db.printBySetNumber('lea', '161')));
  assert.deepEqual(splitQuery('s:lea -is:owned unique:prints').map((p) => p.q), ['s:lea', '-is:owned', 'unique:prints']);
  assert.deepEqual(names('!"Lightning Bolt" mana>{R}'), []);
  assert.deepEqual(names('!"Lightning Bolt" mana>={R}'), ['Lightning Bolt']);
  assert.equal(splitQuery('t:elf or (t:goblin c:r)').length, 1);
  assert.deepEqual(splitQuery('o:"draw a card" (c:g or c:u)').map((p) => p.q), ['o:"draw a card"', '(c:g or c:u)']);
});

test('lands that make two colors, or either one', () => {
  const both = names('Lands producing black and green'), r = interpret('Lands producing black and green', env);
  assert.deepEqual(both, ['Command Tower', 'Overgrown Tomb', 'Woodland Cemetery']);
  assert.match(r.offers[0].label, /either/i);
  const either = names(r.offers[0].text!);
  assert.ok(either.includes('Swamp') && either.includes('Forest') && both.every((x) => either.includes(x)));
});

test('match all, match any and leave out work together', () => {
  const r: Partial<Rule> = { filters: { ...NO_FILTERS, format: 'commander', colors: ['G'], colorMode: 'all', colorIn: 'identity', mvMax: '3', owned: 'yes' }, any: ['role:tokens', 'role:ramp', 'role:draw'], not: ['t:land', `deck:${deck.id}`] };
  assert.deepEqual(names(r), ['Elvish Archdruid', 'Imperious Perfect']);
  assert.deepEqual(names({ text: openRule(rule(r), env).query }), names(r), 'the same search typed out');
  assert.deepEqual(names(readRule(JSON.parse(JSON.stringify(rule(r))))!), names(r), 'the same search saved and opened');
  assert.deepEqual(names({ ...r, not: ['t:land'] }), ['Elvish Archdruid', 'Imperious Perfect']);
});

test('fitting a commander uses its whole color identity', () => {
  for (const text of [`fits:${deck.id}`, 'fits:"Lathril, Blade of the Elves"']) {
    const l = names(text);
    assert.ok(l.includes('Putrefy') && l.includes('Sol Ring') && !l.includes('Lightning Bolt') && !l.includes('Boros Charm'));
  }
  assert.ok(interpret('green cards for my elf ball', env).query.includes(`fits:${deck.id}`));
  assert.ok(interpret('green cards', env).query.includes('c>=g'), 'green is the card’s color unless identity is asked for');
  assert.ok(interpret('green identity creatures', env).query.includes('id<=g'));
});

test('a card’s exact name wins over the words it is made of', () => {
  const r = interpret('Counterspell', env);
  assert.equal(r.kind, 'name');
  assert.match(r.offers[0].label, /browse counterspells/i);
  assert.equal(interpret('Counterspell', env, r.offers[0].as).query, 'role:counter');
  assert.equal(interpret('goblin', env).kind, 'name');
  assert.equal(interpret('tutor', env).kind, 'phrase', 'no card’s name starts with it, so the purpose is the likelier meaning');
  assert.equal(interpret('elves', env).query, 'sub:elf');
  assert.equal(interpret('goblins', env).kind, 'phrase');
  assert.equal(interpret('goblin grenade', env).kind, 'name');
  assert.equal(interpret('angel serra', env).kind, 'name', 'part of it is a creature type, but together they find a card');
});

test('words nobody taught it are pointed out, never dropped', () => {
  const r = interpret('black removel I own', env), o = openRule(rule({ text: 'black removel I own' }), env);
  assert.deepEqual(r.unknown.map((u) => [u.word, u.near]), [['removel', 'removal']]);
  assert.ok(o.stopped);
  assert.deepEqual(r.parts.map((p) => p.label), ['Black', 'Owned']);
  assert.equal(without('black removel I own', r.unknown[0]), 'black I own');
  assert.ok(interpret('zorbling', env).kind === 'name');
});

test('other everyday wording', () => {
  const q = (t: string) => { const r = interpret(t, env); assert.deepEqual(r.unknown, [], t); return r.query; };
  assert.equal(q('green or blue instants and sorceries'), '(c>=g or c>=u) (t:instant or t:sorcery)');
  assert.equal(q('red, white and blue creatures'), 'c>=rwu t:creature');
  assert.equal(q('red, white or blue creatures'), '(c>=r or c>=w or c>=u) t:creature');
  assert.equal(q('commander legal elves without flying'), 'f:commander sub:elf -kw:flying');
  assert.equal(q('nonland cards from alpha'), 'is:spell s:lea');
  assert.equal(q('creatures with power 4 or more'), 't:creature pow>=4');
  assert.equal(q('3 drop elves I don’t own'), 'mv=3 sub:elf -is:owned');
  assert.equal(q('red creatures or white elves'), '(c>=r t:creature or c>=w sub:elf)');
  assert.equal(q('mana rocks not in a deck'), 'role:ramp-artifact is:spare');
  assert.deepEqual(completions('black rem', env), ['black removal']);
  assert.equal(without('red creatures and elves', { from: 18, to: 23 }), 'red creatures');
});

test('taking out a condition leaves the rest of the words alone', () => {
  const t = 'Black removal I own', r = interpret(t, env);
  assert.equal(without(t, r.parts[0]), 'removal I own');
  assert.equal(without(t, r.parts[2]), 'Black removal');
});

test('each purpose finds what it says and not its neighbors', () => {
  const why = (id: string, n: string) => purpose(id)!.why(db, card(n));
  assert.equal(PURPOSES.length, 10);
  assert.equal(why('removal', 'Putrefy'), 'Destroy');
  assert.equal(why('removal', 'Swords to Plowshares'), 'Exile');
  assert.equal(why('removal', 'Lightning Bolt'), 'Damage');
  assert.equal(why('draw', 'Harmonize'), 'Draws cards');
  assert.equal(why('ramp', 'Cultivate'), 'Finds lands');
  assert.equal(why('ramp', 'Command Tower'), undefined, 'a land that fixes colors is not ramp');
  assert.equal(why('tutor', 'Cultivate'), undefined, 'land searches are kept apart');
  assert.equal(why('tutor-land', 'Cultivate'), 'Finds lands');
  assert.equal(why('tutor', 'Demonic Tutor'), 'Finds any card');
  assert.equal(why('tokens', 'Beast Within'), undefined, 'the token goes to someone else');
  assert.equal(why('tokens', 'Imperious Perfect'), 'Creature tokens');
  assert.equal(why('wipe', 'Damnation'), 'All creatures');
  assert.equal(why('interaction', 'Counterspell'), 'Counter');
  assert.equal(parentOf('removal-exile')!.id, 'removal');
  assert.equal(interpret('bounce spells', env).query, 'role:removal-temporary');
});

test('a saved search says what it lost instead of showing everything', () => {
  const gone = openRule(rule({ not: [`deck:${uuid('gone')}`] }), env);
  assert.ok(gone.stopped && /deck that was deleted/.test(gone.compiled.problems[0]));
  assert.ok(openRule(rule({ text: 'elf', scope: { in: 'decks', deck: uuid('gone') } }), env).stopped);
  assert.ok(openRule(rule({ filters: { ...NO_FILTERS, deck: uuid('gone') } }), env).stopped);
});

test('rules from files are checked, and ones from a newer app are refused', () => {
  assert.equal(readRule({ ...NEW_RULE, v: 3 }), null);
  assert.equal(readRule('x'), null);
  const r = readRule({ v: 1, text: 'elf', filters: { types: 'creature', colors: ['G'], nope: 1 }, any: [1, 'c:g'], scope: { in: 'moon' }, sort: 'sideways' })!;
  assert.deepEqual([r.filters.types, r.filters.colors, r.any, r.not, r.scope, r.sort], [[], ['G'], ['c:g'], [], { in: 'all' }, 'name']);
  assert.ok(isBlank(NEW_RULE) && !isBlank(r));
  assert.equal(ruleName(rule({ text: 'elves', filters: { ...NO_FILTERS, purposes: ['draw'] }, not: ['t:land'] }), env), 'elves, Card draw, not land');
  assert.equal(describe(`-deck:${deck.id}`, env), 'Not in Elf Ball');
  assert.equal(describe('id>=g', env), 'Green in identity');
  assert.equal(describe('(t:elf or t:goblin)', env), '(t:elf or t:goblin)');
});

test('taking a condition away leaves the rest a description, even when a card has those words in its name', () => {
  const read = (r: Rule) => openRule(r, env).reading;
  const asked = { ...NEW_RULE, text: 'black removal I own' }, own = read(asked).parts.find((p) => p.query === 'is:owned')!;
  const rest = dropPart(asked, own); assert.deepEqual([rest.text, rest.as, read(rest).kind, read(rest).query.includes('role:removal')], ['black removal', 'phrase', 'phrase', true]);
  assert.equal(read(readRule(JSON.parse(JSON.stringify(rest)))!).kind, 'phrase', 'and still after it’s saved and reopened');
  assert.equal(read({ ...NEW_RULE, text: 'Common Black Removal' }).kind, 'name', 'a whole name still wins');
  const fresh = read({ ...NEW_RULE, text: 'black removal' }); assert.equal(fresh.kind, 'phrase'); assert.ok(fresh.offers.some((o) => o.as === 'name'), 'with the name offered');
  assert.equal(dropPart({ ...NEW_RULE, text: 'I own' }, { from: 0, to: 5 }).as, undefined);
});
