import assert from 'node:assert/strict';
import { test } from 'node:test';
import { colorsOf, imageUrl } from '../src/core/cards.ts';
import { closestFirst, comparator, compileQuery, filtersToQuery, NO_FILTERS, searchCards, type QueryEnv } from '../src/core/query.ts';
import { canBeCommander, canPair, checkDeck } from '../src/core/formats.ts';
import { importAny, parseCsv } from '../src/core/importers.ts';
import { collectionCsv, collectionText, deckText } from '../src/core/exporters.ts';
import { allocate } from '../src/core/allocate.ts';
import { printOf } from '../src/core/resolve.ts';
import { nameIndex } from '../src/core/names.ts';
import { analyze, suggest, weakest } from '../src/core/suggest.ts';
import { collectionStats, drawChance } from '../src/core/stats.ts';
import type { Board, Deck, DeckCard, Entry } from '../src/store/types.ts';
import { sampleDB, uuid } from './sample.ts';

const db = sampleDB();
const card = (n: string) => { const c = db.byName(n); assert.ok(c, `sample has ${n}`); return c; };
const env: QueryEnv = { db, owned: new Map([[uuid('Lightning Bolt'), 5], [uuid('Sol Ring'), 1]]), inDecks: new Map([[uuid('Sol Ring'), 1]]), ownedPrints: new Map(), binderName: (id) => (id === 'b1' ? 'Trades' : 'none') };
const find = (q: string, o = {}) => { const c = compileQuery(q, env); assert.deepEqual(c.problems, [], q); return searchCards(c, env, o).map((r) => r.card.name).sort(); };
const dc = (n: string, qty = 1, board: Board = 'main'): DeckCard => ({ oid: card(n).oid, qty, board });
const entry = (id: string, set: string, cn: string, qty: number, more: Partial<Entry> = {}): Entry => { const p = db.printBySetNumber(set, cn)!; return { id: uuid(id), kind: 'entry', print: p.id, oid: p.card.oid, qty, finish: 'nonfoil', condition: 'NM', lang: 'en', binder: null, added: 1, ...more }; };

test('digital-only printings are left out, paper printings of the same card stay', () => {
  assert.deepEqual(card('Black Lotus').prints.map((i) => db.printing(i).set.code), ['lea']);
  assert.equal(db.set('vma'), undefined);
});

test('a ban or restriction is not lost when printings are combined', () => {
  assert.equal(db.legality(card('Black Lotus'), 'vintage'), 'restricted');
  assert.equal(db.legality(card('Black Lotus'), 'commander'), 'banned');
  assert.equal(db.legality(card('Lightning Bolt'), 'standard'), 'not_legal');
});

test('name search ignores accents, case and punctuation', () => {
  assert.deepEqual(find('lightning bolt'), ['Emeritus of Conflict // Lightning Bolt', 'Lightning Bolt']);
  assert.deepEqual(find('aether'), ['Æther Vial']);
  assert.deepEqual(find('nights whisper'), ["Night's Whisper"]);
  assert.deepEqual(find('night’s'), ["Night's Whisper"]);
  assert.deepEqual(find('insectile'), ['Delver of Secrets // Insectile Aberration']);
  assert.deepEqual(find('!"Lightning Bolt"'), ['Lightning Bolt']);
});

test('card searches', () => {
  assert.deepEqual(find('c=bg'), ['Lathril, Blade of the Elves', 'Putrefy']);
  assert.deepEqual(find('t:elf mv=1'), ['Elvish Mystic', 'Llanowar Elves']);
  assert.deepEqual(find('t:legendary t:creature id<=bg'), ['Ezuri, Renegade Leader', 'Lathril, Blade of the Elves']);
  assert.deepEqual(find('o:"destroy all creatures"'), ['Damnation', 'Wrath of God']);
  assert.deepEqual(find('pow>=4 c:g'), ['Craterhoof Behemoth']);
  assert.deepEqual(find('kw:flying'), ['Delver of Secrets // Insectile Aberration', 'Serra Angel']);
  assert.deepEqual(find('banned:commander'), ['Black Lotus']);
  assert.deepEqual(find('(t:dwarf or t:rat) -c:b'), ['Seven Dwarves']);
  assert.deepEqual(find('is:reserved'), ['Black Lotus']);
  assert.deepEqual(find('is:commander c:m id:esper'), ['Tymna the Weaver']);
  assert.deepEqual(find('m:{G/W}'), ['Kitchen Finks']);
  assert.deepEqual(find('m>=uu'), ['Counterspell', 'Jace, the Mind Sculptor']);
  assert.deepEqual(find('is:dfc'), ['Delver of Secrets // Insectile Aberration', 'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', 'Sample Beast // Sample Roar', 'Sample Rebirth // Sample Mire', 'Sample Scholar // Sample, the Awakened']);
  assert.deepEqual(find('tou>pow t:wizard'), ['Thrasios, Triton Hero']);
  assert.deepEqual(find('c:c t:artifact mv=0'), ['Black Lotus']);
});

test('searches about printings and owned copies', () => {
  assert.deepEqual(find('s:isd'), ['Delver of Secrets // Insectile Aberration', 'Sample Scholar // Sample, the Awakened', 'Woodland Cemetery']);
  assert.deepEqual(find('year<1994 c:r'), ['Fireball', 'Lightning Bolt']);
  assert.equal(find('!"lightning bolt"', { printings: true }).length, 4);
  assert.deepEqual(find('is:owned'), ['Lightning Bolt', 'Sol Ring']);
  assert.deepEqual(find('is:spare'), ['Lightning Bolt']);
  assert.deepEqual(find('own>=4'), ['Lightning Bolt']);
  // The printing that matched is the one shown.
  const r = searchCards(compileQuery('sol ring s:lea', env), env);
  assert.equal(r[0].print.set.code, 'lea');
});

test('looking at printings, ownership means that printing', () => {
  const mine: QueryEnv = { ...env, ownedPrints: new Map([[db.printBySetNumber('2xm', '129')!.id, 5]]) };
  const sets = (q: string, o = {}) => searchCards(compileQuery(q, mine), mine, o).map((r) => r.print.set.code).sort();
  assert.deepEqual(sets('!"Lightning Bolt" is:owned unique:prints'), ['2xm']);
  assert.deepEqual(sets('!"Lightning Bolt" -is:owned', { printings: true }), ['lea', 'leb', 'm10']);
  assert.deepEqual(sets('!"Lightning Bolt" own>=4 unique:prints'), ['2xm']);
  assert.equal(sets('!"Lightning Bolt" is:ownedany unique:prints').length, 4);
  assert.equal(sets('!"Lightning Bolt" is:owned').length, 1, 'looking at cards, any printing counts');
});

test('tokens stay out of results unless asked for', () => {
  assert.ok(!find('t:warrior').includes('Elf Warrior'));
  assert.deepEqual(find('is:token'), ['Elf Warrior']);
});

test('unknown terms are explained, not silently ignored', () => {
  assert.match(compileQuery('colour:purple', env).problems[0], /isn't a search term/);
  assert.match(compileQuery('c:purple', env).problems[0], /isn't a color/);
  assert.match(compileQuery('f:arena', env).problems[0], /isn't a paper format/);
  for (const odd of ['(', ')', '((', '-', '"', 'or', 'or or', ')(', 'o:/[/', 'c:', '- -', '!']) assert.doesNotThrow(() => searchCards(compileQuery(odd, env), env), odd);
});

test('the filter sheet and typed searches agree', () => {
  const f = (p: object) => find(filtersToQuery({ ...NO_FILTERS, ...p }));
  assert.deepEqual(f({ colors: ['B', 'G'], colorMode: 'exact' }), find('c=bg'));
  assert.deepEqual(f({ colors: ['R', 'W'], colorMode: 'any', types: ['instant'] }), ['About Face', 'Bonecrusher Giant // Stomp', 'Boros Charm', 'Emeritus of Conflict // Lightning Bolt', 'Lightning Bolt', 'Swords to Plowshares']);
  assert.deepEqual(f({ colors: ['C'], colorMode: 'any', types: ['artifact'], mvMax: '0' }), ['Black Lotus']);
  assert.deepEqual(f({ colors: ['B', 'G'], colorMode: 'within', colorIn: 'identity', types: ['instant'] }), ['Beast Within', 'Putrefy', 'Sample Rebirth // Sample Mire']);
  assert.deepEqual(f({ mvMin: '8', mvMax: '8' }), ['Craterhoof Behemoth']);
  assert.deepEqual(f({ sets: ['isd', 'eld'], rarities: ['common'], types: ['creature'] }), ['Delver of Secrets // Insectile Aberration', 'Seven Dwarves']);
});

test('sorting', () => {
  const named = searchCards(compileQuery('lightning bolt', env), env).sort(closestFirst('lightning bolt', comparator('name', false)));
  assert.equal(named[0].card.name, 'Lightning Bolt', 'the card with exactly that name comes first');
  const rows = searchCards(compileQuery('t:elf', env), env).sort(comparator('mv', true));
  assert.equal(rows[0].card.mv, 4);
  assert.equal(searchCards(compileQuery('f:commander', env), env).sort(comparator('popular', false))[0].card.name, 'Sol Ring');
});

test('commander rules', () => {
  assert.ok(canBeCommander(card('Lathril, Blade of the Elves'), 'commander'));
  assert.ok(!canBeCommander(card('Llanowar Elves'), 'commander'));
  assert.ok(!canBeCommander(card('Jace, the Mind Sculptor'), 'commander'));
  assert.ok(canPair(card('Tymna the Weaver'), card('Thrasios, Triton Hero')));
  assert.ok(!canPair(card('Tymna the Weaver'), card('Lathril, Blade of the Elves')));
  const ok = [dc('Lathril, Blade of the Elves', 1, 'command'), dc('Forest', 50), dc('Swamp', 49)];
  assert.deepEqual(checkDeck(db, ok, 'commander').issues, []);
  const bad = checkDeck(db, [dc('Lathril, Blade of the Elves', 1, 'command'), dc('Forest', 45), dc('Swamp', 50), dc('Lightning Bolt'), dc('Cultivate', 2), dc('Black Lotus')], 'commander').issues.map((i) => i.text).join('\n');
  assert.match(bad, /Lightning Bolt is outside your commander's colors \(black, green\)/);
  assert.match(bad, /2 copies of Cultivate/);
  assert.match(bad, /Black Lotus is banned in Commander/);
  assert.doesNotMatch(bad, /Forest|reach 100|Remove/);
});

test('sixty-card rules', () => {
  const t = (cards: DeckCard[], f: string) => checkDeck(db, cards, f).issues.map((i) => i.text);
  assert.deepEqual(t([dc('Lightning Bolt', 4), dc('Mountain', 56)], 'modern'), []);
  assert.match(t([dc('Lightning Bolt', 3), dc('Lightning Bolt', 2, 'side'), dc('Mountain', 57)], 'modern')[0], /5 copies of Lightning Bolt/);
  assert.deepEqual(t([dc('Relentless Rats', 40), dc('Swamp', 20)], 'modern'), []);
  assert.deepEqual(t([dc('Seven Dwarves', 7), dc('Mountain', 53)], 'modern'), []);
  assert.match(t([dc('Seven Dwarves', 8), dc('Mountain', 52)], 'modern')[0], /limit is 7/);
  assert.match(t([dc('Sol Ring', 2), dc('Mountain', 58)], 'vintage')[0], /restricted to one copy/);
  assert.match(t([dc('Mountain', 60), dc('Fireball', 4, 'side'), dc('Mountain', 12, 'side')], 'modern')[0], /sideboard has 16/);
  assert.match(t([dc('Mountain', 59)], 'modern')[0], /Add 1 more card to reach 60/);
  assert.deepEqual(t([dc('Mountain', 60), dc('Black Lotus', 9, 'maybe')], 'modern'), []);
});

test('CSV parsing handles quotes, commas and line breaks', () => {
  assert.deepEqual(parseCsv('a,"b, c","d ""e"""\r\n1,"two\nlines",3'), [['a', 'b, c', 'd "e"'], ['1', 'two\nlines', '3']]);
});

test('imports from other apps', () => {
  const mana = importAny(db, `Binder Name,Binder Type,Name,Set code,Set name,Collector number,Foil,Rarity,Quantity,ManaBox ID,Scryfall ID,Purchase price,Misprint,Altered,Condition,Language,Purchase price currency\nTrades,binder,Lightning Bolt,2XM,Double Masters,129,foil,common,3,1,${db.printBySetNumber('2xm', '129')!.id},1.0,false,false,light_played,ja,USD`);
  assert.equal(mana.format, 'ManaBox');
  assert.deepEqual([mana.rows[0].qty, mana.rows[0].finish, mana.rows[0].condition, mana.rows[0].lang, mana.rows[0].binder, mana.rows[0].print!.set.code, mana.rows[0].match], [3, 'foil', 'LP', 'ja', 'Trades', '2xm', 'exact']);
  const mox = importAny(db, '"Count","Tradelist Count","Name","Edition","Condition","Language","Foil","Tags","Last Modified","Collector Number","Alter","Proxy","Purchase Price"\n"2","0","Delver of Secrets // Insectile Aberration","isd","Near Mint","English","","","","51","False","False",""');
  assert.deepEqual([mox.format, mox.rows[0].qty, mox.rows[0].print!.set.code, mox.rows[0].lang], ['Moxfield', 2, 'isd', 'en']);
  const deckbox = importAny(db, 'Count,Tradelist Count,Name,Edition,Card Number,Condition,Language,Foil\n1,0,Serra Angel,Limited Edition Alpha,39,Good (Lightly Played),English,foil');
  assert.deepEqual([deckbox.rows[0].print!.set.code, deckbox.rows[0].condition, deckbox.rows[0].finish], ['lea', 'LP', 'nonfoil'], 'Alpha has no foils');
  const dragon = importAny(db, 'sep=,\nFolder Name,Quantity,Trade Quantity,Card Name,Set Code,Set Name,Card Number,Condition,Printing,Language\nRares,1,0,Damnation,2XM,Double Masters,87,NearMint,Foil,English');
  assert.deepEqual([dragon.format, dragon.rows[0].binder, dragon.rows[0].finish], ['Dragon Shield', 'Rares', 'foil']);
});

test('imports deck lists in the usual text styles', () => {
  const r = importAny(db, 'Commander\n1 Lathril, Blade of the Elves (FDN) 242\n\nDeck\n4x Llanowar Elves\n1 Delver of Secrets\n12 Forest (M10) 240 *F*\nLightnin Bolt\n\nSideboard\nSB: 2 Putrefy\n1 Fireball [LEA]');
  assert.deepEqual(r.rows.map((x) => [x.qty, x.print?.card.name.split(' //')[0], x.board, x.finish]), [
    [1, 'Lathril, Blade of the Elves', 'command', 'nonfoil'], [4, 'Llanowar Elves', 'main', 'nonfoil'], [1, 'Delver of Secrets', 'main', 'nonfoil'], [12, 'Forest', 'main', 'foil'],
    [1, undefined, 'main', 'nonfoil'], [2, 'Putrefy', 'side', 'nonfoil'], [1, 'Fireball', 'side', 'nonfoil']]);
  assert.equal(r.rows[4].hint, 'Lightning Bolt');
  assert.equal(r.rows[6].print!.set.code, 'lea');
});

test('what is exported can be imported again unchanged', () => {
  const entries = [entry('a', '2xm', '129', 3, { finish: 'foil', condition: 'MP', lang: 'de', binder: uuid('b'), note: 'signed, "nice"' }), entry('b', 'isd', '51', 1), entry('c', 'cmr', '297', 2, { note: '=HYPERLINK("x")' })];
  const binders = [{ id: uuid('b'), kind: 'binder' as const, name: 'Trades, 2024', color: '#fff', order: 0, added: 1 }];
  for (const style of ['full', 'manabox', 'moxfield'] as const) {
    const back = importAny(db, collectionCsv(db, entries, binders, style)).rows;
    assert.deepEqual(back.map((r) => [r.print!.id, r.qty, r.finish, r.condition, r.lang, r.binder]), [[entries[0].print, 3, 'foil', 'MP', 'de', 'Trades, 2024'], [entries[1].print, 1, 'nonfoil', 'NM', 'en', undefined], [entries[2].print, 2, 'nonfoil', 'NM', 'en', undefined]], style);
  }
  assert.match(collectionCsv(db, entries, binders, 'full'), /"'=HYPERLINK/, 'formulas are defused');
  assert.deepEqual(importAny(db, collectionText(db, entries)).rows.map((r) => [r.print!.id, r.qty, r.finish]), entries.map((e) => [e.print, e.qty, e.finish]));
  const deck: Deck = { id: uuid('d'), kind: 'deck', name: 'Elves', format: 'commander', added: 1, edited: 1, cards: [dc('Lathril, Blade of the Elves', 1, 'command'), dc('Forest', 30), dc('Delver of Secrets'), dc('Fireball', 1, 'side')] };
  assert.deepEqual(importAny(db, deckText(db, deck)).rows.map((r) => [r.print!.card.oid, r.qty, r.board]).sort(), deck.cards.map((c) => [c.oid, c.qty, c.board]).sort());
});

test('every grade survives a trip through each export', () => {
  for (const style of ['full', 'manabox', 'moxfield'] as const) for (const condition of ['NM', 'LP', 'MP', 'HP', 'DMG'] as const) {
    assert.equal(importAny(db, collectionCsv(db, [entry('a', '2xm', '129', 1, { condition })], [], style)).rows[0].condition, condition, `${style} ${condition}`);
  }
});

test('unusable quantities are listed, not quietly changed', () => {
  const r = importAny(db, 'Name,Quantity,Condition,Set code,Collector number,Foil\nLightning Bolt,2.5,NM,,,\nLightning Bolt,?,NM,,,\nLightning Bolt,4x,Sparkly,,,\nSerra Angel,1,NM,lea,39,foil');
  assert.deepEqual(r.badQty.map((b) => [b.line, b.qty]), [[2, '2.5'], [3, '?']]);
  assert.deepEqual(r.rows.map((x) => x.qty), [4, 1]);
  assert.match(r.rows[0].changed!, /Sparkly/); assert.match(r.rows[1].changed!, /doesn’t come in foil/);
});

test('a foil column counts only foils, and every quantity is checked', () => {
  const rows = (t: string) => { const r = importAny(db, t); return [r.rows.map((x) => [x.qty, x.finish]), r.badQty.map((b) => b.qty)]; };
  assert.deepEqual(rows('Name,Foil Quantity\nLightning Bolt,2'), [[[2, 'foil']], []]);
  assert.deepEqual(rows('Name,Quantity,Foil Quantity\nLightning Bolt,3,2.5'), [[[3, 'nonfoil']], ['2.5']]);
  assert.deepEqual(rows('Name,Quantity,Foil Quantity\nLightning Bolt,,2'), [[[2, 'foil']], []]);
  assert.deepEqual(rows('10000 Lightning Bolt'), [[[10000, 'nonfoil']], []]);
  assert.deepEqual(rows('1234567 Lightning Bolt'), [[], ['1234567']]);
});

test('finish and language are never changed without saying so', () => {
  const rows = (t: string) => importAny(db, t).rows.map((r) => [r.qty, r.finish, r.lang, !!r.changed]);
  assert.deepEqual(rows('Name,Set code,Collector number,Foil Quantity\nLightning Bolt,LEA,161,2'), [[2, 'nonfoil', 'en', true]]);
  assert.deepEqual(rows('2 Lightning Bolt (LEA) 161 *F*'), [[2, 'nonfoil', 'en', true]]);
  assert.deepEqual(rows('Name,Set code,Collector number,Foil,Language\nLightning Bolt,M10,146,non foil,JPN\nLightning Bolt,M10,146,Non-Foil,Klingon\nLightning Bolt,M10,146,Shiny,German'), [[1, 'nonfoil', 'ja', false], [1, 'nonfoil', 'en', true], [1, 'nonfoil', 'de', true]]);
  assert.deepEqual(rows('Name,Set code,Collector number,Quantity,Foil Quantity\nLightning Bolt,LEA,161,1,2').map((r) => r[3]), [false, true], 'only the foil row is in doubt');
});

test('an import never hides that something did not match', () => {
  const one = (t: string) => importAny(db, t).rows[0];
  const wrongNumber = one('Name,Set code,Collector number,Quantity\nLightning Bolt,M10,999,1');
  assert.equal(wrongNumber.match, 'guess'); assert.match(wrongNumber.changed!, /999/);
  const wrongName = one('Name,Set code,Collector number,Quantity\nSomething Else Entirely,M10,146,1');
  assert.equal(wrongName.print, undefined); assert.equal(wrongName.hint, 'Lightning Bolt');
  assert.equal(one('Name,Set code,Collector number,Quantity\nLightnin Bolt,M10,146,1').match, 'exact', 'a typo is fine when set and number agree');
  assert.match(one('Name,Set code,Quantity\nLightning Bolt,ISD,1').changed!, /ISD/);
  assert.match(one(`Name,Scryfall ID,Quantity\nSerra Angel,${db.printBySetNumber('m10', '146')!.id},1`).changed!, /Serra Angel/);
});

test('cards the database lost track of stay in exports and are never called legal', () => {
  const gone = { ...entry('a', '2xm', '129', 3), print: uuid('gone'), name: 'Lightning Bolt', set: 'zzz', num: '9' };
  const alien = { ...gone, id: uuid('z'), oid: uuid('alien'), name: 'Mystery Card', qty: 2 };
  const csv = parseCsv(collectionCsv(db, [gone, alien], [], 'full'));
  assert.deepEqual(csv.slice(1).map((r) => [r[0], r[1], r[2]]), [['3', 'Lightning Bolt', 'ZZZ'], ['2', 'Mystery Card', 'ZZZ']]);
  assert.match(collectionText(db, [alien]), /2 Mystery Card \(ZZZ\) 9/);
  // The same printing under a new id is recognized by its set and number.
  assert.equal(printOf(db, { ...gone, set: '2xm', num: '129' })?.set.code, '2xm');
  const c = checkDeck(db, [dc('Mountain', 60), { oid: uuid('alien'), name: 'Mystery Card', qty: 1, board: 'side' }], 'modern');
  assert.deepEqual([c.legal, c.unknown, c.side], [false, 1, 1]);
  assert.match(deckText(db, { cards: [{ oid: uuid('alien'), name: 'Mystery Card', qty: 1, board: 'main' }] } as never), /1 Mystery Card/);
});

test('special command zones', () => {
  const t = (cards: DeckCard[], f: string) => checkDeck(db, cards, f).issues.map((i) => i.text).join('\n');
  const jace = dc('Jace, the Mind Sculptor', 1, 'command');
  assert.match(t([jace, dc('Lightning Bolt', 1, 'command'), dc('Island', 58)], 'oathbreaker'), /Lightning Bolt is outside your oathbreaker's colors \(blue\)/);
  assert.equal(t([jace, dc('Counterspell', 1, 'command'), dc('Island', 58)], 'oathbreaker'), '');
  assert.ok(!canBeCommander(card('Llanowar Elves'), 'paupercommander'), 'only ever a common');
  assert.ok(canBeCommander(card('Imperious Perfect'), 'paupercommander'), 'uncommon, and need not be legendary');
});

test('the front face decides what a two-sided card is', () => {
  const t = (cards: DeckCard[]) => checkDeck(db, cards, 'oathbreaker').issues.map((i) => i.text).join('\n');
  assert.match(t([dc('Sample Scholar', 1, 'command'), dc('Counterspell', 1, 'command'), dc('Island', 58)]), /one planeswalker and one instant or sorcery/);
  assert.match(t([dc('Jace, the Mind Sculptor', 1, 'command'), dc('Sample Beast', 1, 'command'), dc('Island', 58)]), /one planeswalker and one instant or sorcery/);
});

test('one owned copy fills one slot in a deck', () => {
  const lea = db.printBySetNumber('lea', '161')!, leb = db.printBySetNumber('leb', '162')!;
  const line = (p: typeof lea, qty: number, board: Board): DeckCard => ({ oid: p.card.oid, print: p.id, qty, board });
  const a = allocate([line(lea, 1, 'main'), line(leb, 1, 'main'), line(lea, 1, 'side'), line(lea, 4, 'maybe')], [{ ...entry('a', 'leb', '162', 1) }, { ...entry('b', 'm10', '146', 1) }]);
  assert.deepEqual([a.total, a.have], [3, 2]);
  assert.deepEqual([...a.lines.values()].slice(0, 3).map((l) => [l.exact, l.other]), [[0, 1], [1, 0], [0, 0]]);
  assert.deepEqual([...a.missing], [[lea.card.oid, 1]]);
});

test('strict mana comparisons and options typed into a search', () => {
  assert.deepEqual(find('!"Lightning Bolt" mana>{R}'), []);
  assert.deepEqual(find('!"Lightning Bolt" mana<{R}'), []);
  assert.deepEqual(find('!"Lightning Bolt" mana>={R}'), ['Lightning Bolt']);
  assert.deepEqual(find('t:wizard mana>{U}'), ['Sample Scholar // Sample, the Awakened', 'Thrasios, Triton Hero']);
  assert.equal(find('!"Lightning Bolt" unique:prints').length, 4);
  assert.deepEqual(compileQuery('t:elf order:cmc direction:desc', env).view, { sort: 'mv', desc: true });
  assert.match(compileQuery('elf prefer:oldest', env).problems[0], /isn't a search term/);
  assert.match(compileQuery('elf unique:art', env).problems[0], /ignored/);
});

test('camera readings with mistakes still find the card', () => {
  const ix = nameIndex(db);
  const top = (s: string) => ix.match(s)[0]?.card.name;
  assert.equal(top('Lightnlng Bo1t ®'), 'Lightning Bolt');
  assert.equal(top('| Lathril, Blade of the Eives 2®@'), 'Lathril, Blade of the Elves');
  assert.equal(top('Swords t0 Plowsbares'), 'Swords to Plowshares');
  assert.equal(top('Insectile Aberration'), 'Delver of Secrets // Insectile Aberration');
  assert.ok((ix.match('Creature — Human Wizard')[0]?.score ?? 0) < 0.66);
});

test('deck analysis and suggestions', () => {
  const deck = { format: 'commander', cards: [dc('Lathril, Blade of the Elves', 1, 'command'), dc('Llanowar Elves'), dc('Elvish Archdruid'), dc('Elvish Visionary'), dc('Forest', 10)] };
  const a = analyze(db, deck);
  assert.equal(a.tribe, 'Elf');
  assert.deepEqual(colorsOf(a.identity), ['B', 'G']);
  assert.equal(a.roles.find((r) => r.role === 'land')!.have, 10);
  assert.equal(a.landsShort, 27);
  assert.equal(a.basics.reduce((n, b) => n + b.qty, 0), 27);
  const all = suggest(db, deck, a, { owned: new Map(), ownedOnly: false });
  const names = all.map((s) => s.card.name);
  for (const good of ['Imperious Perfect', 'Beast Whisperer', 'Sol Ring', 'Overgrown Tomb']) assert.ok(names.includes(good), good);
  for (const bad of ['Lightning Bolt', 'Black Lotus', 'Llanowar Elves', 'Forest', 'Elf Warrior']) assert.ok(!names.includes(bad), bad);
  assert.ok(all.every((s) => s.reasons.length > 0));
  const mine = suggest(db, deck, a, { owned: new Map([[card('Putrefy').oid, 1], [card('Lightning Bolt').oid, 4]]), ownedOnly: true });
  assert.deepEqual(mine.map((s) => s.card.name), ['Putrefy']);
  assert.ok(suggest(db, deck, a, { owned: new Map(), ownedOnly: false, role: 'removal' }).every((s) => s.roles.includes('removal')));
  // More copies of a card already in a 60-card deck, as far as the user owns them.
  const burn = { format: 'modern', cards: [dc('Lightning Bolt', 1), dc('Fireball', 4)] };
  assert.ok(!suggest(db, deck, a, { owned: new Map([[card('Putrefy').oid, 9]]), ownedOnly: false, unownedOnly: true }).some((s) => s.card === card('Putrefy')), 'a shopping list leaves out what you have');
  const more = suggest(db, burn, analyze(db, burn), { owned: new Map([[card('Lightning Bolt').oid, 4], [card('Fireball').oid, 9]]), ownedOnly: true });
  assert.deepEqual(more.map((s) => s.card.name), ['Lightning Bolt']);
  assert.match(more[0].reasons[0], /1 in the deck, room for 3 more/);
  // A card that costs a Goblin is only offered to a deck with Goblins.
  const all60 = (cards: DeckCard[]) => { const d = { format: 'modern', cards }; return suggest(db, d, analyze(db, d), { owned: new Map(), ownedOnly: false, limit: 99 }).map((s) => s.card.name); };
  assert.ok(!all60([dc('Lightning Bolt', 4), dc('Fireball', 4)]).includes('Goblin Grenade'));
  assert.ok(all60([dc('Lightning Bolt', 4), dc('Sample Goblin', 8)]).includes('Goblin Grenade'));
  assert.equal(weakest(db, deck, a, 3).length, 3);
});

test('statistics', () => {
  const s = collectionStats(db, [entry('a', '2xm', '129', 3, { finish: 'foil' }), entry('b', 'lea', '161', 1), entry('c', 'm10', '240', 10), { ...entry('d', 'lea', '39', 1), print: uuid('gone') }]);
  assert.deepEqual([s.copies, s.cards, s.printings, s.foils, s.unknown], [15, 2, 3, 3, 1]);
  assert.equal(s.byColor.find((c) => c.key === 'R')!.n, 4);
  assert.equal(s.curve[1], 4);
  assert.ok(Math.abs(drawChance(60, 24, 7, 0) - 1) < 1e-9);
  assert.ok(Math.abs(drawChance(60, 24, 7, 3, 3) - 0.3087) < 0.001);
});

test('image addresses', () => {
  const p = db.defaultPrinting(card('Sol Ring'));
  assert.equal(imageUrl(p, 'small', 'back'), `https://cards.scryfall.io/small/back/${p.id[0]}/${p.id[1]}/${p.id}.jpg`);
});

test('sorting by price puts cards without one last, whichever way it goes', () => {
  const cents: Record<string, number> = { 'Llanowar Elves': 50, 'Elvish Mystic': 900 }, of = (desc: boolean) => searchCards(compileQuery('t:elf', env), env).sort(comparator('price', desc, (r) => cents[r.card.name])).map((r) => r.card.name);
  assert.deepEqual([of(true).slice(0, 2), of(false).slice(0, 2)], [['Elvish Mystic', 'Llanowar Elves'], ['Llanowar Elves', 'Elvish Mystic']]);
  assert.deepEqual(of(true).slice(2), of(false).slice(2));
});
