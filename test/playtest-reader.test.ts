import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Card } from '../src/core/cards.ts';
import { gap, piece, random, shuffle, type Piece, type Seat } from '../src/playtest/decks.ts';
import { simulate } from '../src/playtest/game.ts';
import { filterOf, read } from '../src/playtest/reader.ts';

// Made-up cards, so that nothing here can be handled by name.
const card = (name: string, mana: string, type: string, text: string, size = '', more: object = {}) => ({
  name, oid: name, layout: 'normal', mana, type, text, colors: 0, identity: 0, keywords: [], tags: [], flags: 0, produces: 0, prints: [], defaultPrint: 0, legal: '', index: 0,
  mv: [...mana.matchAll(/\{([^}]+)\}/g)].reduce((n, [, x]) => n + (/^\d+$/.test(x) ? +x : x === 'X' ? 0 : 1), 0), ...(size ? { power: size.split('/')[0], toughness: size.split('/')[1] } : {}), ...more,
}) as unknown as Card;
const make = (...a: Parameters<typeof card>) => { const p = piece(card(...a)); assert.equal(p.proxy, false, `${p.name}: ${p.prog?.unread.join(' | ')}`); return p; };
const land = piece(card('Prism', '', 'Land', '{T}: Add one mana of any color.')), blankLand = piece(card('Nothing Land', '', 'Land', '{T}: Add {C}.'));
const idle = { ...land, kind: 'idle', cost: 20, needs: [], name: 'Unused' } as Piece;
/** The opening hand is these cards and lands. Everything after is land, or what's given in `then`. */
function seat(index: number, hand: Piece[], then: Piece[] = [], fill = land, commander?: Piece): Seat {
  const order = shuffle(Array.from({ length: 99 }, (_, i) => i), random(42 + (index + 1) * 104729)), library: Piece[] = Array(99).fill(fill);
  for (let i = 0; i < 3; i++) library[order[i]] = hand[i] ?? idle;
  then.forEach((c, i) => { library[order[7 + i]] = c; });
  return { name: `Seat ${index}`, identity: 31, library, command: commander ? [{ ...commander, cmd: true }] : [], gaps: [] };
}
const quiet = (i = 1) => seat(i, [], [], blankLand);
const play = (hand: Piece[], turns: number, foe = quiet(), then: Piece[] = [], commander?: Piece) => simulate([seat(0, hand, then, land, commander), foe], 42, 0, true, turns);
const end = (g: ReturnType<typeof simulate>, i = 0) => g.frames.at(-1)!.table[i];
const said = (g: ReturnType<typeof simulate>, s: string) => g.frames.filter((f) => f.event.includes(s)).length;
const bear = make('Test Bear', '{1}{G}', 'Creature — Bear', '', '2/2'), wall = make('Test Wall', '{1}{W}', 'Creature — Wall', 'Defender', '0/9');

test('What an object has to be is read from plain words, or not at all', () => {
  assert.deepEqual(filterOf('nontoken creature you control'), { types: ['creature'], who: 'you', token: false });
  assert.deepEqual(filterOf('another Goblin you control'), { types: ['permanent'], who: 'you', other: true, subs: ['Goblin'] });
  assert.deepEqual(filterOf('noncreature spell'), { types: ['card'], not: ['creature'] });
  assert.deepEqual(filterOf('creature an opponent controls with power 3 or less'), { types: ['creature'], who: 'opp', maxPow: 3 });
  assert.equal(filterOf('creature that attacked this turn'), undefined);
  assert.equal(filterOf('creature with the greatest power'), undefined);
});
test('A card is only called understood when every line of it is', () => {
  const c = card('Half Known', '{2}{B}', 'Creature — Rat', 'Menace\nWhen this creature enters, draw a card.\nWhenever the moon is full, howl.', '2/2'), p = piece(c);
  assert.equal(p.proxy, true); assert.deepEqual(read(c).unread, ['Whenever the moon is full, howl.']);
  assert.equal(gap(p), 'Plays without “Whenever the moon is full, howl.”');
  // The rest of it still works, and the list still needs the player's agreement.
  assert.throws(() => simulate([{ ...seat(0, [p]), gaps: ['x'] }, quiet()], 42));
  assert.ok(simulate([{ ...seat(0, [p]), gaps: ['x'] }, quiet()], 42, 0, true, 4, true).stats[0].draws > 3);
});
test('Lines that would be played wrongly are left unread', () => {
  for (const [type, text] of [
    ['Sorcery', 'Search your library for a Forest card and a Plains card, put them onto the battlefield tapped, then shuffle.'],
    ['Sorcery', 'Return target spell to its owner\'s hand.'], ['Sorcery', 'Exile the top card of your library.'], ['Sorcery', 'Create a 1/1 green Elf creature token with ward {2}.'],
    ['Artifact', '{T}: Add {R}{G}.'], ['Artifact', '{2}, {T}: Add {R}{G}.'], ['Sorcery', 'Choose two. You may choose the same mode more than once.\n• Draw a card.\n• You gain 2 life.'],
    ['Enchantment', 'When this enchantment enters, choose one that hasn\'t been chosen —\n• Draw a card.\n• You gain 2 life.'], ['Sorcery', 'Destroy target creature. Draw a card instead.'], ['Enchantment', ''], ['Artifact — Vehicle', 'Crew 2'],
  ]) assert.equal(piece(card('Odd', '{1}{G}', type, text, /Vehicle/.test(type) ? '4/4' : '')).proxy, true, text);
  // A subject carries over to the second verb, and never to the pilot by mistake.
  assert.deepEqual(read(card('Tithe', '{B}', 'Sorcery', 'Each player loses 1 life and draws a card.')).spell.map((e) => 'who' in e && e.who), ['each', 'each']);
});
test('Entering, dying and drawing set off exactly what the text says', () => {
  const spirit = make('Parting Gift', '{1}{W}', 'Creature — Spirit', 'When Parting Gift dies, create two 1/1 white Spirit creature tokens with flying.', '1/1');
  const kill = make('Snap Off', '{B}', 'Sorcery', 'As an additional cost to cast this spell, sacrifice a creature.\nDraw two cards.');
  const g = play([spirit, kill], 4); assert.equal(said(g, 'creates 2 × Spirit with Parting Gift'), 1); assert.equal(g.stats[0].sacrifices, 1);
  const herald = make('Herald of Bears', '{G}', 'Creature — Elf', 'Whenever another creature you control enters, you gain 3 life.', '1/1');
  assert.equal(end(play([herald, bear], 3)).life, 43);
  const scholar = make('Second Thoughts', '{U}', 'Enchantment', 'Whenever you draw your second card each turn, this enchantment deals 2 damage to each opponent.'), sift = make('Sift Twice', '{U}', 'Sorcery', 'Draw a card.');
  assert.equal(end(play([scholar, sift], 3), 1).life, 38);
});
test('Abilities that are always on change size, keywords and costs, and stop when they leave', () => {
  const lord = make('Bear Lord', '{1}{G}', 'Creature — Bear', 'Other Bears you control get +1/+1 and have trample.', '2/2');
  const g = play([lord, bear], 4); assert.equal(end(g).power, 5);
  const crowd = make('Crowd Pleaser', '{G}', 'Creature — Human', 'Crowd Pleaser\'s power and toughness are each equal to the number of lands you control.', '*/*');
  const h = play([crowd], 5); assert.equal(end(h).power, end(h).lands);
  const cheap = make('Bear Market', '{G}', 'Enchantment', 'Creature spells you cast cost {2} less to cast.'), dear = make('Dear Bear', '{4}{G}', 'Creature — Bear', '', '5/5');
  assert.equal(said(play([cheap, dear], 3), 'A casts Dear Bear'), 1); assert.equal(said(play([dear], 3), 'A casts Dear Bear'), 0);
});
test('Removal answers what it names: targets, sweeps, exile until it leaves', () => {
  const foe = () => seat(1, [wall, wall]), bolt = make('Clean Cut', '{1}{B}', 'Sorcery', 'Destroy target creature an opponent controls. Its controller loses 3 life.');
  const g = play([bolt], 4, foe()); assert.equal(g.stats[0].kills, 1); assert.equal(end(g, 1).life, 37); assert.equal(end(g, 1).creatures, 1);
  const small = make('Small Print', '{1}{W}', 'Sorcery', 'Destroy target creature with toughness 4 or less.'); assert.equal(play([small], 4, foe()).stats[0].spells, 0);
  const jail = make('Paper Jail', '{1}{W}', 'Enchantment', 'When this enchantment enters, exile target creature an opponent controls until this enchantment leaves the battlefield.'), free = make('Shredder', '{2}', 'Sorcery', 'Destroy target enchantment.');
  const kept = play([jail], 4, seat(1, [wall])); assert.equal(end(kept, 1).creatures, 0); assert.deepEqual(end(kept, 1).exile, ['Test Wall']);
  const back = simulate([seat(0, [jail]), seat(1, [wall, free])], 42, 0, true, 5); assert.equal(end(back, 1).creatures, 1); assert.deepEqual(end(back, 1).exile, []);
});
test('Activated abilities are paid for, once each, and only when they help', () => {
  const seer = make('Tap Reader', '{1}', 'Artifact', '{2}, {T}: Draw a card.'), g = play([seer], 5); assert.equal(said(g, 'A activates Tap Reader'), 4);
  const fire = make('Fuel Fire', '{R}', 'Creature — Goblin', 'Sacrifice another creature: Fuel Fire deals 1 damage to any target.', '1/1');
  assert.equal(play([fire, bear], 4).stats[0].sacrifices, 0, 'a bear is worth more than one damage');
});
test('X, modes, flashback, delve and counters on entry', () => {
  const rush = make('Bear Rush', '{X}{G}', 'Sorcery', 'Create X 2/2 green Bear creature tokens.'); const g = play([rush], 4); assert.equal(said(g, 'X = '), 1);
  const hydra = make('Tall Hydra', '{X}{G}', 'Creature — Hydra', 'This creature enters with X +1/+1 counters on it.\nTrample', '0/0'); assert.ok(end(play([hydra], 5)).power >= 1);
  const pick = make('Fork', '{B}', 'Sorcery', 'Choose one —\n• Destroy target artifact.\n• You draw two cards and you lose 2 life.'), h = play([pick], 3); assert.equal(end(h).life, 38); assert.equal(h.stats[0].draws, 4);
  const again = make('Twice Told', '{U}', 'Sorcery', 'Draw a card.\nFlashback {2}{U}'), f = play([again], 6); assert.equal(f.stats[0].spells, 2); assert.deepEqual(end(f).exile, ['Twice Told']);
  const deep = make('Deep Dig', '{4}{U}', 'Sorcery', 'Delve\nDraw three cards.'), mill = make('Spill', '{U}', 'Sorcery', 'Mill four cards.\nDraw a card.'); assert.ok(said(play([mill, deep], 3), 'to delve for Deep Dig') >= 1);
});
test('Planeswalkers, Sagas, Auras and Equipment', () => {
  const walker = make('Maren the Kind', '{1}{G}', 'Legendary Planeswalker — Maren', '+1: Create a 1/1 green Saproling creature token.\n−3: Destroy target creature an opponent controls.', '', { loyalty: '3' });
  const g = play([walker], 5); assert.equal(g.stats[0].loyaltyUses, 4); assert.ok(end(g).walkers[0].endsWith('7 loyalty'));
  const story = make('Tale of Bears', '{1}{G}', 'Enchantment — Saga', 'I, II — You gain 2 life.\nIII — Create a 2/2 green Bear creature token.', '', { layout: 'saga' });
  const s = play([story], 5); assert.equal(end(s).life, 44); assert.equal(end(s).creatures, 1); assert.deepEqual(end(s).graveyard, ['Tale of Bears']);
  const blade = make('Long Knife', '{1}', 'Artifact — Equipment', 'Equipped creature gets +2/+0.\nWhenever equipped creature deals combat damage to a player, draw a card.\nEquip {1}'); assert.ok(said(play([bear, blade], 5), 'draws 1 with Long Knife') >= 1);
});
test('Counterspells read from text stop only what they name', () => {
  const no = make('Not Today', '{1}{U}', 'Instant', 'Counter target creature spell unless its controller pays {8}.\nDraw a card.'), foe = seat(1, [no]);
  const g = simulate([seat(0, [idle, idle, make('Late Bear', '{4}{G}', 'Creature — Bear', '', '4/4')]), foe], 42, 0, true, 6); assert.equal(said(g, 'B counters A’s Late Bear'), 1); assert.ok(g.stats[1].draws >= 6);
});
test('A loop between two cards ends the game instead of hanging it', () => {
  const blood = make('Blood Echo', '{B}', 'Enchantment', 'Whenever an opponent loses life, you gain that much life.'), bond = make('Bond Echo', '{B}', 'Enchantment', 'Whenever you gain life, each opponent loses that much life.'), ping = make('Ping', '{B}', 'Sorcery', 'Each opponent loses 1 life.');
  assert.equal(play([blood, bond, ping], 6).winner, 0);
  const churn = make('Churn', '{G}', 'Creature — Ooze', 'Whenever a creature enters, create a 1/1 green Ooze creature token.', '1/1'), t = performance.now(), g = play([churn, bear], 6); assert.equal(g.winner, null); assert.match(g.reason, /incomplete/); assert.ok(performance.now() - t < 5000);
});
test('The same seed always gives the same game, and lists are never changed', () => {
  const hand = [make('Growing Bear', '{G}', 'Creature — Bear', 'Whenever this creature attacks, put a +1/+1 counter on it.', '1/1'), bear], seats = [seat(0, hand), quiet()], before = JSON.stringify(seats);
  assert.deepEqual(simulate(seats, 42), simulate(seats, 42)); assert.equal(JSON.stringify(seats), before);
});
test('Pilots keep creatures home when attacking only loses them, and go when it wins', () => {
  const big = make('Big Wall', '{G}', 'Creature — Wall', '', '5/5'), guard = make('Big Guard', '{G}', 'Creature — Wall', 'Defender', '5/5'), small = make('Small Bear', '{G}', 'Creature — Bear', '', '2/2');
  const wary = play([small], 6, seat(1, [guard])); assert.equal(wary.stats[0].deaths, 0); assert.equal(said(wary, 'A attacks B'), 0);
  assert.ok(said(play([small], 6), 'A attacks B') >= 4, 'nothing in the way');
  // A block that only loses the blocker isn't made while there's life to spare.
  const chump = simulate([seat(0, [big]), seat(1, [small])], 42, 0, true, 5); assert.equal(chump.stats[1].deaths, 0); assert.ok(chump.stats[0].damage >= 15);
});
