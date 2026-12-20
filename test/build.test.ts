// Which decks can be built, and what could stand in for what's missing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allocate } from '../src/core/allocate.ts';
import { builds, byCloseness, gapText, gapWhy, standingText } from '../src/core/build.ts';
import { checkDeck } from '../src/core/formats.ts';
import { reach, replaceable, replacements } from '../src/core/replace.ts';
import type { Board, Deck, DeckCard, Entry } from '../src/store/types.ts';
import { sampleDB, uuid } from './sample.ts';

const db = sampleDB(), card = (n: string) => db.byName(n)!;
const line = (name: string, qty: number, board: Board = 'main', i?: number): DeckCard => ({ oid: card(name).oid, name, qty, board, ...(i !== undefined ? { print: db.printing(card(name).prints[i]).id } : {}) });
const deck = (name: string, format: string, cards: DeckCard[]): Deck => ({ id: uuid(name), kind: 'deck', name, format, added: 1, edited: 1, cards });
let n = 0;
const own = (name: string, qty: number, i = 0): Entry => ({ id: `e${n++}`, kind: 'entry', print: db.printing(card(name).prints[i]).id, oid: card(name).oid, name, qty, finish: 'nonfoil', condition: 'NM', lang: 'en', binder: null, added: 1 });
const bolts = (name: string, forests = 56, print?: number) => deck(name, 'modern', [line('Lightning Bolt', 4, 'main', print), line('Forest', forests)]);

test('a finished legal list and an unfinished one are different things, even with every card owned', () => {
  const elf = deck('Elves', 'commander', [line('Ezuri, Renegade Leader', 1, 'command'), line('Sol Ring', 1), line('Forest', 98)]), draft = deck('Merfolk', 'commander', [line('Ezuri, Renegade Leader', 1, 'command'), line('Forest', 85)]);
  const all = [own('Ezuri, Renegade Leader', 1), own('Sol Ring', 1), own('Forest', 200)], [a, b] = builds(db, [draft, elf], all).sort(byCloseness);
  assert.deepEqual([a.deck.name, a.standing, a.have, a.total], ['Elves', 'ready', 100, 100]); assert.deepEqual([b.deck.name, b.standing, b.have, b.total], ['Merfolk', 'draft', 86, 86]);
  assert.equal(standingText(db, b), 'Still a draft. Needs 14 more cards on the list'); assert.equal(standingText(db, a), 'Complete, and you own every card');
});
test('an unknown card, a banned one or too many copies is never called ready', () => {
  const all = [own('Forest', 99), own('Lightning Bolt', 9), own('Black Lotus', 1)], stand = (d: Deck) => builds(db, [d], all)[0];
  const lost = stand(deck('X', 'modern', [line('Forest', 59), { oid: uuid('nobody knows'), name: 'New Card', qty: 1, board: 'main' }])); assert.equal(lost.standing, 'check'); assert.match(standingText(db, lost), /doesn’t know 1 card/);
  for (const c of [line('Black Lotus', 1), line('Lightning Bolt', 5)]) { const b = stand(deck('X', 'modern', [c, line('Forest', 60)])); assert.equal(b.standing, 'fix'); assert.equal(b.gaps.length, 0); assert.ok(standingText(db, b).length); }
  assert.equal(stand(deck('X', 'commander', [line('Forest', 99), line('Sol Ring', 1)])).standing, 'fix', 'no commander'); assert.equal(stand(deck('X', 'modern', [])).standing, 'draft');
  assert.equal(stand(deck('X', 'modern', [line('Forest', 60), line('Black Lotus', 1, 'maybe')])).standing, 'ready', 'a maybe isn’t part of the deck');
});
test('two decks that need the same copies can each be built, but not both at once', () => {
  const l = [bolts('One'), bolts('Two')], all = [own('Lightning Bolt', 4), own('Forest', 112)], before = JSON.stringify([l, all]);
  assert.deepEqual(builds(db, l, all).map((b) => b.standing), ['ready', 'ready']);
  for (const order of [l, [...l].reverse()]) {
    const [a, b] = builds(db, order, all, { together: true }); assert.deepEqual([a.standing, b.standing, b.have], ['ready', 'short', 56]);
    assert.deepEqual(b.gaps.map((g) => [g.name, g.need, gapWhy(g)]), [['Lightning Bolt', 4, `${order[0].name} uses 4. You own 4 in all`]]); assert.equal(standingText(db, b), 'Needs 4 spells');
  }
  assert.equal(JSON.stringify([l, all]), before, 'looking changes nothing');
});
test('another printing counts, and says so, unless only the named one will do', () => {
  const d = bolts('One', 56, 0), all = [own('Lightning Bolt', 1, 0), own('Lightning Bolt', 3, 1), own('Forest', 56)], [loose] = builds(db, [d], all), [strict] = builds(db, [d], all, { strict: true });
  assert.equal(loose.standing, 'ready'); assert.deepEqual(loose.swaps.map((s) => [s.name, s.qty]), [['Lightning Bolt', 3]]);
  assert.deepEqual([strict.standing, strict.have], ['short', 57]); assert.equal(gapWhy(strict.gaps[0]), 'You have 3 in another printing'); assert.deepEqual(strict.swaps, []);
  // A list that doesn't care leaves alone the printing that another one asks for.
  const any = deck('Any', 'modern', [line('Lightning Bolt', 3), line('Forest', 57)]), pick = deck('Picky', 'modern', [line('Lightning Bolt', 1, 'main', 0), line('Forest', 59)]);
  assert.deepEqual(builds(db, [any, pick], [...all, own('Forest', 99)], { together: true, strict: true }).map((b) => b.standing), ['ready', 'ready']);
});
test('basic lands can be taken as given, and the count says so', () => {
  const d = bolts('One'), all = [own('Lightning Bolt', 3), own('Forest', 6)], [a] = builds(db, [d], all), [b] = builds(db, [d], all, { basics: true });
  assert.equal(gapText(db, a.gaps), '1 spell and 50 basic lands'); assert.deepEqual([b.have, b.assumed, gapText(db, b.gaps)], [59, 50, '1 spell']);
  const [c] = builds(db, [bolts('Two', 56, 1)], [own('Lightning Bolt', 4)], { basics: true }); assert.equal(standingText(db, c), 'Complete, with 4 in another printing and 56 basic lands taken as given');
  assert.equal(allocate(d.cards, all).have, 9, 'the deck page still counts what’s there');
});

const free = (o: Record<string, number>) => new Map(Object.entries(o).map(([k, v]) => [card(k).oid, v]));
test('a replacement is legal, does the same job, and says what it gives up', () => {
  const d = deck('Burn', 'modern', [line('Lightning Bolt', 4), line('Goblin Grenade', 2), line('Sample Goblin', 4), line('Forest', 50)]), all = replacements(db, d, d.cards[0], 4, { free: new Map(), from: 'all' });
  assert.ok(all.length); assert.ok(!all.some((r) => r.card === card('Lightning Bolt') || r.card === card('Black Lotus')));
  for (const r of all) { const cards = [line('Lightning Bolt', 4 - r.n), ...d.cards.slice(1), { oid: r.card.oid, qty: r.n, board: 'main' as const }].filter((c) => c.qty); assert.deepEqual(checkDeck(db, cards, 'modern').issues, []); assert.ok(r.keeps.length, r.card.name); }
  const grenade = all.find((r) => r.card === card('Goblin Grenade')); if (grenade) assert.equal(grenade.n, 2, 'there are two already, and four is the most');
  assert.deepEqual(replacements(db, d, d.cards[0], 4, { free: free({ 'Fireball': 1 }), from: 'owned' }).map((r) => [r.card.name, r.n, r.spare]), [['Fireball', 1, 1]].filter(([x]) => db.legality(card(x as string), 'modern') === 'legal'));
});
test('no fifth copy, no card already used up, and nothing outside a commander’s colors', () => {
  const full = deck('Burn', 'modern', [line('Goblin Grenade', 4), line('Lightning Bolt', 4), line('Sample Goblin', 8), line('Forest', 44)]);
  assert.ok(!replacements(db, full, full.cards[1], 4, { free: free({ 'Goblin Grenade': 20 }), from: 'owned' }).some((r) => r.card === card('Goblin Grenade')), 'four is the most');
  const three = { ...full, cards: [line('Goblin Grenade', 3), ...full.cards.slice(1)] };
  assert.ok(!replacements(db, three, three.cards[1], 4, { free: free({ 'Goblin Grenade': 3 }), from: 'owned' }).some((r) => r.card === card('Goblin Grenade')), 'all three are in the deck');
  const green = deck('Elves', 'commander', [line('Ezuri, Renegade Leader', 1, 'command'), line('Beast Within', 1), line('Forest', 98)]);
  for (const from of ['all', 'missing'] as const) for (const r of replacements(db, green, green.cards[1], 1, { free: new Map(), from })) assert.equal(r.card.identity & ~card('Ezuri, Renegade Leader').identity, 0, r.card.name);
  assert.equal(replaceable(db, green.cards[0]), false); assert.equal(replaceable(db, green.cards[2]), false); assert.equal(replaceable(db, green.cards[1]), true);
});
test('a weaker stand-in says how it is weaker', () => {
  const d = deck('Burn', 'legacy', [line('Lightning Bolt', 4), line('Forest', 56)]), say = (_name: string, text: string, more = {}) => {
    // A real card stands in with other words on it, and gets its own back.
    const was = { ...card('Fireball') }, x = card('Fireball'); Object.assign(x, { text, mana: '{R}', type: 'Instant', ...more });
    try { return replacements(db, d, d.cards[0], 1, { free: new Map(), from: 'all' }).find((r) => r.card === x)?.loses; } finally { Object.assign(x, was); }
  };
  assert.deepEqual(say('Shock', 'Shock deals 2 damage to any target.'), ['Deals 2 damage, not 3']);
  assert.ok(say('Edict', 'Target player sacrifices a creature.')!.includes('They choose what to give up')); assert.ok(say('Unsummon', "Return target creature to its owner's hand.")!.includes('Only returns it to hand'));
  assert.deepEqual(say('Collateral Damage', 'As an additional cost to cast this spell, sacrifice a creature.\nCollateral Damage deals 3 damage to any target.'), ['You also have to sacrifice a creature']);
  assert.ok(say('Prey', 'Target creature you control fights target creature you don’t control.')!.includes('Needs a creature of yours to fight')); assert.ok(say('Wound', 'Put a -1/-1 counter on target creature.')!.some((x) => /planeswalkers or players/.test(x)));
  assert.equal(say('Claim', 'Destroy target artifact or enchantment.'), undefined, 'nothing in common');
  assert.ok(say('Push', 'Destroy target creature if it has mana value 2 or less.')!.includes('Only works under a condition, so read the card')); assert.ok(say('Odd', 'It vanishes.')!.some((x) => /can’t tell what it hits/.test(x))); assert.ok(say('Twist', 'Target creature gets +3/-3 until end of turn.')!.some((x) => /^Can’t hit/.test(x)));
  assert.ok(say('Slow', 'Slow deals 3 damage to any target.', { type: 'Sorcery' })!.includes('Only on your own turn'));
});
test('what a card can be pointed at is read from its words', () => {
  const r = (text: string) => { const x = reach({ text } as never); return x && [[...x.can].sort().join(), x.only]; };
  assert.deepEqual(r('Destroy target creature or planeswalker.'), ['creature,planeswalker', undefined]);
  assert.deepEqual(r('Destroy target nonblack creature.'), ['creature', 'nonblack creature']);
  assert.deepEqual(r('Destroy target creature with flying.'), ['creature', 'creature with flying']);
  assert.deepEqual(r('Destroy target nonland permanent an opponent controls.'), ['artifact,creature,enchantment,planeswalker', undefined]);
  assert.deepEqual(r('Lightning Bolt deals 3 damage to any target.'), ['creature,planeswalker,player', undefined]);
  assert.deepEqual(r('Destroy target artifact, enchantment, or creature with flying.'), ['artifact,creature,enchantment', 'artifact, enchantment, or creature with flying']);
  assert.deepEqual(r('Destroy target multicolored permanent.')?.[1], 'multicolored permanent'); assert.deepEqual(r('Destroy up to one other target artifact or enchantment.'), ['artifact,enchantment', undefined]); assert.equal(r('Target creature you control fights target creature an opponent controls.')?.[0], 'creature');
  assert.equal(r('Counter target creature spell.'), undefined); assert.equal(r('Target creature you control gets +1/+1.'), undefined); assert.equal(r('Draw a card.'), undefined);
  assert.deepEqual(r('Choose one —\n• Untap target permanent.\n• Destroy target non-Aura enchantment.\n• Target creature loses flying until end of turn.'), ['enchantment', 'non-aura enchantment']);
  assert.deepEqual(r('Destroy target Equipment. Add {R} equal to its mana value.'), ['', 'Equipment']);
});
