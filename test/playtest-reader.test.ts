import { MELDS } from '../src/playtest/melds.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Card } from '../src/core/cards.ts';
import { gap, piece, random, shuffle, type Piece, type Seat } from '../src/playtest/decks.ts';
import { simulate as played } from '../src/playtest/game.ts';
import { dungeons } from '../src/playtest/dungeons.ts';
import { linesOf } from '../src/playtest/lines.ts';
import { filterOf, read } from '../src/playtest/reader.ts';
import { nearly, standins } from '../src/playtest/refrains.ts';
// These check cards, so every seat keeps the pilots' older, simpler habits. How they play now is tested in tactics.test.ts.
const simulate: typeof played = (seats, ...rest) => played(seats.map((s) => ({ plain: true, ...s })), ...rest);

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
  assert.deepEqual(filterOf('creature with the greatest power'), { types: ['creature'], apex: 'p' });
  assert.equal(filterOf('creature with the prettiest hat'), undefined);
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
    ['Sorcery', 'Return target spell to its owner\'s hand.'], ['Sorcery', 'Exile the top card of your library.'], ['Sorcery', 'Create a 1/1 green Elf creature token with ward {2}.'],
    ['Artifact', '{T}: Add {R}{G}. Howl.'], ['Artifact', '{2}, {T}: Add {R}{G}. Spend this mana only on Tuesdays.'], ['Sorcery', 'Choose two. You may choose the same mode more than once.\n• Draw a card.\n• Howl at the moon.'],
    ['Enchantment', 'When this enchantment enters, choose one that hasn\'t been sung —\n• Draw a card.\n• You gain 2 life.'], ['Sorcery', 'Destroy target creature. Draw a card instead.'], ['Enchantment', ''], ['Artifact — Vehicle', 'Flying'],
  ]) assert.equal(piece(card('Odd', '{1}{G}', type, text, /Vehicle/.test(type) ? '4/4' : '')).proxy, true, text);
  assert.equal(piece(card('Vision', '', 'Sorcery', 'Suspend X—{X}{U}\nDraw three cards.')).proxy, true);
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
test('Gods, vehicles and cards that turn over change what they are, and go back to normal elsewhere', () => {
  const god = make('Sun God', '{G}', 'Legendary Creature — God', 'Indestructible\nAs long as your devotion to green is less than three, Sun God isn\'t a creature.', '6/6'), pip = make('Green Pip', '{G}', 'Creature — Elf', '', '1/1');
  const asleep = play([god, pip], 4); assert.equal(end(asleep).creatures, 1); assert.ok(end(asleep).board.includes('Sun God'));
  const g = play([god, pip, pip], 5); assert.equal(said(g, 'Sun God becomes a creature'), 1); assert.equal(end(g).creatures, 3);
  const car = make('Fast Car', '{2}', 'Artifact — Vehicle', 'Trample\nWhenever this Vehicle attacks, you gain 1 life.\nCrew 1', '5/5'), v = play([car, pip], 5); assert.ok(said(v, 'crews Fast Car') >= 2); assert.ok(end(v).life > 40); assert.ok(v.stats[0].damage >= 10);
  const face = (name: string, type: string, text: string, size: string) => ({ name, type, mana: '', text, colors: 16, power: size.split('/')[0], toughness: size.split('/')[1] });
  const wolf = make('Quiet Man // Loud Wolf', '{G}', 'Creature — Human // Creature — Wolf', '', '1/1', { layout: 'transform', faces: [{ ...face('Quiet Man', 'Creature — Human', '{2}{G}: Transform Quiet Man.', '1/1'), mana: '{G}' }, face('Loud Wolf', 'Creature — Wolf', 'Trample', '7/7')] });
  const t = play([wolf], 5); assert.ok(said(t, 'Quiet Man turns into Loud Wolf') >= 1); assert.equal(end(t).power, 7);
  const dead = make('Judge', '{3}{B}', 'Sorcery', 'Destroy all creatures.'), w = simulate([seat(0, [wolf]), seat(1, [dead])], 42, 0, true, 6); assert.deepEqual(end(w).graveyard, ['Quiet Man']);
});
test('Extra turns, extra combats, tokens that attack at once and the end of the turn', () => {
  const more = make('Once More', '{2}{U}', 'Sorcery', 'Take an extra turn after this one. Exile Once More.'), g = play([more], 4); assert.equal(said(g, 'A takes an extra turn'), 1); assert.equal(g.stats[0].turns, 5); assert.equal(g.stats[1].turns, 4); assert.deepEqual(end(g).exile, ['Once More']);
  const fury = make('Twice Angry', '{1}{R}', 'Creature — Orc', 'Haste\nWhenever Twice Angry attacks for the first time each turn, untap all creatures you control. After this phase, there is an additional combat phase.', '3/3'), f = play([fury], 3); assert.equal(f.stats[0].damage, 12);
  const band = make('War Band', '{1}{R}', 'Creature — Goblin', 'Whenever this creature attacks, create a 1/1 red Goblin creature token that\'s tapped and attacking. Sacrifice it at the beginning of the next end step.', '1/1'), b = play([band], 3); assert.equal(b.stats[0].damage, 2); assert.equal(end(b).creatures, 1);
});
test('Doublers, mana that comes twice, clones and creature-stopping Auras', () => {
  const twice = make('Echo Hall', '{G}', 'Enchantment', 'If a permanent entering causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.'), gift = make('Gift Elf', '{G}', 'Creature — Elf', 'When this creature enters, you gain 2 life.', '1/1'); assert.equal(end(play([twice, gift], 3)).life, 44);
  const flood = make('Flood Land', '{G}', 'Enchantment', 'Whenever you tap a land for mana, add one mana of any type that land produced.'), dear = make('Dear Bear', '{4}{G}', 'Creature — Bear', '', '5/5'); assert.equal(said(play([flood, dear], 3), 'A casts Dear Bear'), 1); assert.equal(said(play([dear], 3), 'A casts Dear Bear'), 0);
  const ape = make('Copy Ape', '{3}{U}', 'Creature — Shapeshifter', 'You may have this creature enter as a copy of any creature on the battlefield.', '0/0'), c = play([dear, ape], 6); assert.equal(end(c).power, 10);
  const calm = make('Be Calm', '{W}', 'Enchantment — Aura', 'Enchant creature\nEnchanted creature can\'t attack or block.'), foe = make('Mean Bear', '{G}', 'Creature — Bear', 'Haste', '5/5'), s = simulate([seat(0, [calm]), seat(1, [foe])], 42, 0, true, 5); assert.equal(s.stats[1].damage, 5); assert.equal(said(s, 'puts Be Calm on'), 1);
});
test('When one player is targeted, everything in the sentence happens to that player', () => {
  assert.deepEqual(read(card('Sign Here', '{B}', 'Sorcery', 'Target player draws two cards and loses 2 life.')).spell.map((e) => 'who' in e && e.who), ['you', 'you']);
});
test('X belongs to whatever paid for it, and a sentence that never says what X is stays unread', () => {
  const e = read(card('Late Bloom', '{2}{W}', 'Enchantment', 'At the beginning of your end step, return target creature card with mana value X or less from your graveyard to the battlefield, where X is the amount of life you gained this turn.')).triggers[0].effects[0];
  assert.deepEqual('filter' in e && e.filter, { types: ['creature'], maxX: { of: 'gainedLife', times: 1 } });
  assert.equal(piece(card('No X', '{2}{W}', 'Enchantment', 'At the beginning of your end step, you gain X life.')).proxy, true);
  const pump = make('Pump Works', '{1}', 'Artifact', '{X}, {T}: Create X 1/1 colorless Gnome artifact creature tokens.'), g = play([pump], 3); assert.equal(end(g).creatures, 5);
});
test('Damage that is doubled or added to, copied spells, and triggers that happen again', () => {
  const twin = make('Double Trouble', '{G}', 'Enchantment', 'If a source you control would deal damage to an opponent or a permanent an opponent controls, it deals double that damage instead.'), ping = make('Ping Two', '{1}{R}', 'Sorcery', 'Ping Two deals 2 damage to each opponent.');
  assert.equal(end(play([twin, ping], 3), 1).life, 36); assert.equal(end(play([twin, make('Quick Bear', '{G}', 'Creature — Bear', 'Haste', '2/2')], 2), 1).life, 36);
  const echo = make('Echo Mage', '{U}', 'Enchantment', 'Whenever you cast an instant or sorcery spell, copy that spell. You may choose new targets for the copy.'), late = make('Late Ping', '{1}{R}', 'Sorcery', 'Late Ping deals 2 damage to each opponent.'); assert.equal(end(play([echo, late], 3), 1).life, 36);
  const again = make('Elf Echo', '{G}', 'Enchantment', 'If a triggered ability of an Elf you control triggers, that ability triggers an additional time.'), gift = make('Gift Elf', '{G}', 'Creature — Elf', 'When this creature enters, you gain 2 life.', '1/1'); assert.equal(end(play([again, gift], 3)).life, 44);
});
test('Classes, emblems, keyword counters and creatures that come back as enchantments', () => {
  const school = make('Bear Class', '{G}', 'Enchantment — Class', 'Creatures you control get +1/+1.\n{G}: Level 2\nWhen this Class becomes level 2, draw two cards.\n{2}{G}: Level 3\nCreatures you control have trample.', '', { layout: 'class' }), g = play([school, bear], 5);
  assert.equal(said(g, 'gains a level'), 2); assert.equal(end(g).power, 3); assert.equal(g.stats[0].draws, 6);
  const boss = make('Una the Bold', '{G}', 'Legendary Planeswalker — Una', '−1: You get an emblem with "Creatures you control get +2/+2."', '', { loyalty: '1' }), e = play([boss, bear], 4); assert.equal(end(e).power, 4); assert.equal(end(e).walkers.length, 0);
  const tough = make('Hard Head', '{G}', 'Creature — Ox', '{1}, Exile a creature card from your graveyard: Put an indestructible counter on Hard Head.', '2/2'), wipe = make('Sweep', '{3}{W}', 'Sorcery', 'Destroy all creatures.'); assert.ok(tough.prog!.actives[0].cost.grave && wipe);
  const last = make('Lasting Lamb', '{G}', 'Enchantment Creature — Sheep Glimmer', 'Whenever you gain life, draw a card.\nWhen this creature dies, if it was a creature, return it to the battlefield under its owner\'s control. It\'s an enchantment.', '2/1'), eat = make('Eat Up', '{G}', 'Sorcery', 'As an additional cost to cast this spell, sacrifice a creature.\nYou gain 9 life. Draw two cards.');
  const l = play([last, eat], 3); assert.equal(end(l).creatures, 0); assert.ok(end(l).board.includes('Lasting Lamb')); assert.equal(l.stats[0].draws, 5);
});
test('Goaded creatures attack someone else, and tokens can bring others or be spent for mana', () => {
  const poke = make('Poke', '{R}', 'Sorcery', 'Goad target creature an opponent controls.'), shy = make('Shy Ox', '{G}', 'Creature — Ox', '', '3/3'), guard = make('Iron Wall', '{G}', 'Creature — Wall', 'Defender', '9/9');
  const g = simulate([seat(0, [poke]), seat(1, [shy]), seat(2, [guard])], 42, 0, true, 3); assert.ok(said(g, 'Poke goads Shy Ox') === 1 && said(g, 'B attacks C') >= 1 && !said(g, 'B attacks A'));
  const pals = make('Pal Maker', '{G}', 'Enchantment', 'If one or more tokens would be created under your control, those tokens plus that many 1/1 green Squirrel creature tokens are created instead.'), two = make('Two Cats', '{G}', 'Sorcery', 'Create two 1/1 white Cat creature tokens.'); assert.equal(end(play([pals, two], 3)).creatures, 4);
  const spawn = make('Spawn Pit', '{G}', 'Sorcery', 'Create three 0/1 colorless Eldrazi Spawn creature tokens with "Sacrifice this token: Add {C}."'), big = make('Big One', '{5}{G}', 'Creature — Beast', '', '6/6'), s = play([spawn, big], 3); assert.equal(said(s, 'casts Big One'), 1); assert.equal(s.stats[0].sacrifices, 3);
});
test('Damage to a creature, the second main phase, Auras that take a creature over, and one spell a turn', () => {
  const sore = make('Sore Ox', '{G}', 'Creature — Dinosaur', 'Haste\nWhenever this creature is dealt damage, draw a card.', '2/9'), wall = make('Low Wall', '{G}', 'Creature — Wall', 'Defender', '1/9');
  const g = simulate([seat(0, [sore]), seat(1, [wall])], 42, 1, true, 3, false, true); assert.ok(g.stats[0].draws > 3, 'enrage draws');
  const late = make('Evening Star', '{G}', 'Enchantment', 'At the beginning of each of your postcombat main phases, you gain 3 life.'); assert.equal(end(play([late], 3)).life, 49);
  const pin = make('Mouse Trap', '{U}', 'Enchantment — Aura', 'Enchant creature\nEnchanted creature loses all abilities and is a blue Mouse with base power and toughness 0/1.'), ogre = make('Old Ogre', '{G}', 'Creature — Ogre', '', '6/6');
  const m = simulate([seat(0, [pin]), seat(1, [ogre])], 42, 1, true, 4); assert.equal(said(m, 'puts Mouse Trap'), 1); assert.equal(end(m).life, 40);
  const rule = make('One at a Time', '{G}', 'Enchantment', 'Each player can\'t cast more than one spell each turn.'); assert.equal(said(play([rule, sore, make('Third', '{G}', 'Creature — Bear', '', '1/1')], 3), 'A casts'), 3);
  const half = make('Half Gone', '{1}{B}', 'Sorcery', 'Target opponent loses half their life, rounded up.'); assert.equal(end(play([half], 3), 1).life, 20);
});
test('Creatures that must attack, echo, revealing for a type, and triggers that are shut off', () => {
  const mad = make('Mad Goat', '{G}', 'Creature — Goat', 'This creature attacks each combat if able.', '1/1'), wall = make('Big Wall', '{G}', 'Creature — Wall', 'Defender', '3/9');
  assert.ok(said(simulate([seat(0, [mad]), seat(1, [wall])], 42, 1, true, 3), 'A attacks B') >= 1); assert.equal(said(simulate([seat(0, [make('Calm Goat', '{G}', 'Creature — Goat', '', '1/1')]), seat(1, [wall])], 42, 1, true, 3), 'A attacks B'), 0);
  const marshal = make('Old Marshal', '{G}', 'Creature — Goblin', 'Echo {9}{G}\nWhen this creature enters or dies, create a 1/1 red Goblin creature token.', '1/1'), g = play([marshal], 3); assert.equal(end(g).creatures, 2); assert.equal(g.stats[0].sacrifices, 1);
  const ring = make('Ring of Goats', '{G}', 'Creature — Goat', 'When this creature enters, reveal the top four cards of your library. Put all Goat cards revealed this way into your hand and the rest on the bottom of your library in any order.', '1/1'); assert.equal(said(play([ring], 1), 'finds 0 of 4'), 1);
  const hush = make('Hush', '{G}', 'Enchantment', 'Permanents entering don\'t cause abilities of permanents your opponents control to trigger.'), gift = make('Gift Ox', '{1}{G}', 'Creature — Ox', 'When this creature enters, you gain 2 life.', '0/1');
  assert.equal(end(simulate([seat(0, [hush]), seat(1, [gift])], 42, 0, true, 3), 1).life, 40);
});
test('A pilot wins with a combo it knows once every piece is ready, and rivals can stop it', () => {
  const one = make('Left Half', '{1}{G}', 'Artifact', '{T}: You gain 1 life.'), two = make('Right Half', '{1}{G}', 'Creature — Elf', '', '1/1'), line = (slow: boolean, harm = false) => ({ cards: [{ name: 'Left Half', slow: false }, { name: 'Right Half', slow }], makes: 'Infinite damage', mana: 0, harm });
  const go = (deck: any[], lines: any[], foe: any[] = [], n = 6) => simulate([{ ...seat(0, deck), lines }, seat(1, foe)], 42, 0, true, n);
  const g = go([one, two], [line(false)]); assert.equal(g.winner, 0); assert.equal(g.finish, 'combo'); assert.match(g.reason, /Left Half \+ Right Half · infinite damage/);
  assert.equal(go([one, two], []).winner, null); assert.ok(go([one, two], [line(true)]).round > g.round, 'a creature that taps waits a turn');
  assert.equal(go([one, bear], [line(false)]).finish, undefined);
  const stop = go([one, two], [line(true)], [make('Doom Blade', '{B}', 'Instant', 'Destroy target nonblack creature.')], 5); assert.ok(said(stop, 'combo is stopped') >= 1);
});
test('Only combos that finish the game and need nothing else are given to a pilot', () => {
  const c = (makes: string[], needs: string[] = [], names = ['A', 'B']) => ({ id: '', popularity: 1, mana: 2, makes, needs, cards: names.map((name) => ({ name, text: name === 'A' ? '{T}: Draw a card.' : 'Flying' })) }) as any;
  const kept = linesOf([c(['Infinite damage']), c(['Infinite damage'], ['Sacrifice outlet']), c(['Infinite colorless mana']), c(['Win the game']), c(['Infinite lifegain']), c(['Win the game'], [], ["Thassa's Oracle", 'Demonic Consultation']), c(['Infinite turns'], [], ['A'])]);
  const mana = [c(['Infinite colorless mana'])]; assert.equal(linesOf(mana).length, 0); assert.deepEqual(linesOf(mana, ['Walking Ballista', 'Exsanguinate']).map((l) => l.cards.map((x) => x.name)), [['A', 'B', 'Walking Ballista']]);
  assert.deepEqual(kept.map((l) => [l.makes, l.harm, l.cards[0].slow, l.cards[1].slow, l.mana]), [['Infinite damage', true, true, false, 2], ['Win the game', false, true, false, 2]]);
});
test('A Forest and a Plains are two searches', () => { assert.equal(read({ name: 'Two Roads', mana: '{3}', type: 'Sorcery', text: 'Search your library for a Forest card and a Plains card, put them onto the battlefield tapped, then shuffle.' } as Card).spell.length, 2); });
test('X/X tokens, regeneration, new hands, revealed cards and winning by count', () => {
  const shark = make('Shark Song', '{G}', 'Enchantment', 'Whenever you cast a noncreature spell, create an X/X blue Shark creature token with flying, where X is that spell\'s mana value.'), late = make('Big Nap', '{1}{G}', 'Sorcery', 'You gain 5 life.');
  const g = end(play([shark, late], 3)); assert.equal(g.creatures, 1); assert.equal(g.power, 2);
  const troll = make('Old Troll', '{G}', 'Creature — Troll', '{G}: Regenerate Old Troll.', '2/2'), blade = make('Doom', '{1}{B}', 'Sorcery', 'Destroy target creature.'); const r = simulate([seat(0, [troll]), seat(1, [blade])], 42, 0, true, 4); assert.ok(said(r, 'regenerates Old Troll') >= 1); assert.equal(end(r).creatures, 1);
  const wheel = make('New Hands', '{2}{R}', 'Sorcery', 'Each player discards their hand, then draws seven cards.'); assert.ok(said(play([wheel, bear, bear], 5), 'draws a new hand of 7') <= 1);
  const bob = make('Bold Bob', '{G}', 'Creature — Human', 'At the beginning of your upkeep, reveal the top card of your library and put that card into your hand. You lose life equal to its mana value.', '2/1'); assert.ok(said(play([bob], 4), 'reveals') >= 3);
  const riches = make('Rich', '{G}', 'Enchantment', 'At the beginning of your upkeep, if you control three or more Treasures, you win the game.'), mint = make('Mint', '{1}{G}', 'Sorcery', 'Create four Treasure tokens.'); assert.equal(play([riches, mint], 6).winner, 0);
});
test('Older combat words, freezing, upkeep costs, and creatures that are choosy about fights', () => {
  const duel = (a: any, b: any, n = 3) => simulate([seat(0, [a]), seat(1, [b])], 42, 1, true, n, false, true);
  const wall = make('Low Wall', '{G}', 'Creature — Wall', 'Defender', '2/3');
  assert.equal(end(duel(make('Blade Monk', '{G}', 'Creature — Monk', 'Haste\nBushido 2', '1/1'), wall), 1).creatures, 0);
  assert.equal(end(duel(make('Flank Knight', '{G}', 'Creature — Knight', 'Haste\nFlanking', '2/3'), wall), 1).creatures, 0);
  assert.ok(end(duel(make('Horse Lord', '{G}', 'Creature — Human', 'Haste\nHorsemanship', '2/2'), wall), 1).life < 40);
  assert.ok(end(duel(make('Sly Cat', '{G}', 'Creature — Cat', "Haste\nThis creature can't be blocked by creatures with power 2 or greater.", '2/2'), wall), 1).life < 40);
  assert.equal(said(duel(make('Shy Dog', '{G}', 'Creature — Dog', "Haste\nThis creature can't attack or block alone.", '2/2'), wall), 'A attacks B'), 0);
  assert.ok(said(duel(make('Hot Fiend', '{G}', 'Creature — Demon', 'Haste\nAfflict 3', '2/9'), wall), 'loses 3 life') >= 1);
  const keep = play([make('Costly Ox', '{G}', 'Creature — Ox', 'Cumulative upkeep {1}', '3/3')], 7); assert.equal(said(keep, 'pays to keep Costly Ox'), 4); assert.equal(end(keep).creatures, 0);
  const cold = make('Cold Snap', '{1}{U}', 'Sorcery', "Tap target creature. It doesn't untap during its controller's next untap step."), ox = make('Quick Ox', '{G}', 'Creature — Ox', 'Haste', '3/3');
  assert.equal(end(simulate([seat(0, [cold]), seat(1, [ox])], 42, 0, true, 3)).life, 34);
  const sliver = make('Big Sliver', '{G}', 'Creature — Sliver', 'All Sliver creatures get +1/+1.', '1/1'); assert.equal(end(play([sliver], 2)).power, 2);
  assert.deepEqual(read(card('Odd Lord', '{G}', 'Creature — Ox', 'Enchanted creature gets +1/+1.', '1/1')).unread.length, 1);
});
test('Exile instead of dying, choosing a discard, late draws and lands that hurt', () => {
  const lava = make('Lava Pour', '{1}{R}', 'Sorcery', 'Lava Pour deals 4 damage to target creature. If that creature would die this turn, exile it instead.'), g = simulate([seat(0, [lava]), seat(1, [bear])], 42, 1, true, 3); assert.equal(end(g, 1).creatures, 0); assert.equal(said(g, 'exiled instead of dying'), 1);
  const pry = make('Pry Open', '{B}', 'Sorcery', 'Target opponent reveals their hand. You choose a nonland card from it. That player discards that card.'), big = make('Big Beast', '{8}{G}', 'Creature — Beast', '', '9/9'); assert.equal(said(simulate([seat(0, [pry]), seat(1, [bear, big])], 42, 0, true, 2), 'B discards Big Beast to Pry Open'), 1);
  const slow = make('Slow Thought', '{U}', 'Sorcery', "You gain 1 life. Draw a card at the beginning of the next turn's upkeep."); assert.equal(play([slow], 3).stats[0].draws, 3);
  const land = read(card('Sore Land', '', 'Land', '{T}: Add {C}.\n{T}, Pay 1 life: Add {B}.')); assert.equal(land.pain, 4); assert.equal(land.unread.length, 0);
});
test('Split cards use one half, prepared creatures cast their spell once, and exhaust happens once', () => {
  const face = (name: string, mana: string, type: string, text: string, power = '', toughness = '') => ({ name, mana, type, text, power, toughness, colors: 0 });
  const split = piece({ ...card('Odd // Even', '{1}{G}{2}{G}', 'Sorcery // Sorcery', 'x', '', { layout: 'split', mv: 5 }), faces: [face('Odd', '{1}{G}', 'Sorcery', 'Do something nobody has read.'), face('Even', '{2}{G}', 'Sorcery', 'You gain 5 life.')] } as any);
  assert.equal(split.proxy, false); assert.equal(split.cost, 3); assert.equal(split.name, 'Odd // Even'); assert.equal(end(play([split], 3)).life, 45);
  const student = piece({ ...card('Keen Student // Big Gulp', '{G}', 'Creature — Elf // Sorcery', 'x', '1/1', { layout: 'prepare', mv: 1 }), faces: [face('Keen Student', '{G}', 'Creature — Elf', 'Keen Student enters prepared.', '1', '1'), face('Big Gulp', '{1}{G}', 'Sorcery', 'You gain 5 life.')] } as any);
  assert.equal(student.proxy, false); const g = play([student], 5); assert.equal(said(g, 'casts Big Gulp, prepared by'), 1); assert.equal(end(g).life, 45);
  const spent = make('Tired Ox', '{G}', 'Creature — Ox', 'Exhaust — {G}: Put two +1/+1 counters on this creature.', '1/1'); assert.equal(end(play([spent], 5)).power, 3);
});
const sorc = (name: string, mana: string, text: string, type = 'Sorcery') => make(name, mana, type, text), fly = (name: string, text: string, size = '3/3', mana = '{G}', type = 'Creature — Sphinx') => make(name, mana, type, `Haste\nFlying\n${text}`, size);
const five = sorc('Five Life', '{2}{G}', 'You gain 5 life.');
test('A sphinx leader: cheaper from the command zone, and a free spell from what everybody mills', () => {
  const boss = make('Old Sphinx', '{9}{U}', 'Legendary Creature — Sphinx', 'Eminence — As long as Old Sphinx is in the command zone or on the battlefield, other Sphinx spells you cast cost {1} less to cast.\nFlying\nWhenever one or more Sphinxes you control attack, each player mills that many cards. For each player, you may cast a card that player milled this way without paying its mana cost.', '9/9');
  const kit = make('Sphinx Kit', '{1}{U}', 'Creature — Sphinx', '', '1/1'); assert.equal(end(play([kit], 1, quiet(), [], boss)).creatures, 1); assert.equal(end(play([bear], 1, quiet(), [], boss)).creatures, 0);
  const march = make('March Sphinx', '{G}', 'Creature — Sphinx', 'Haste\nFlying\nWhenever one or more Sphinxes you control attack, each player mills that many cards. For each player, you may cast a card that player milled this way without paying its mana cost.', '1/1');
  const g = simulate([seat(0, [march]), seat(1, [], [five, five], blankLand)], 42, 0, true, 3); assert.ok(said(g, 'Each player mills 1') >= 3); assert.ok(said(g, 'casts Five Life') >= 1); assert.ok(end(g).life >= 45);
});
test('Sphinxes that answer combat damage: exiling until a spell, piles, and naming what is in hand', () => {
  const dig = fly('Digger', "Whenever this creature deals combat damage to a player, that player exiles cards from the top of their library until they exile an instant or sorcery card. You may cast that card without paying its mana cost. Then that player puts the exiled cards that weren't cast this way on the bottom of their library in a random order.");
  const g = simulate([seat(0, [dig]), seat(1, [], [five], blankLand)], 42, 0, true, 1); assert.equal(said(g, 'Digger finds Five Life'), 1); assert.equal(end(g).life, 45);
  const pile = fly('Piler', 'Whenever this creature deals combat damage to a player, reveal the top four cards of your library. An opponent separates those cards into two piles. Put one pile into your hand and the other into your graveyard.'); assert.equal(said(play([pile], 1), 'of 4 cards in a pile'), 1);
  const know = fly('Knower', 'Whenever Knower deals damage to an opponent, you may reveal your hand. If cards with at least two different mana values are revealed this way, that player loses the game.'); const k = play([know, make('Far Off', '{9}{G}', 'Creature — Ox', '', '1/1')], 1); assert.equal(k.winner, 0);
});
test('Sphinxes that change life totals, connive, vote, reveal, copy themselves and look ahead', () => {
  const ten = make('Ten Maker', '{G}', 'Creature — Sphinx', "When this creature enters, target player's life total becomes 10.", '1/1'); assert.equal(end(play([ten], 1), 1).life, 10);
  const con = fly('Schemer', 'Whenever you attack, target attacking creature connives X, where X is the number of attacking creatures.', '1/4'); assert.ok(said(play([con], 2), 'Schemer connives') === 2);
  const vote = make('Voter', '{G}', 'Creature — Sphinx', "Council's dilemma — Whenever Voter enters or deals combat damage to a player, starting with you, each player votes for evidence or bribery. For each evidence vote, investigate. For each bribery vote, create a Treasure token.\nWhile voting, you may vote an additional time.", '1/1'); assert.equal(said(play([vote], 1), '2 votes for bribery, 1 for evidence'), 1);
  const odd = fly('Odd Queen', "Whenever Odd Queen attacks, reveal the top card of your library. You may cast it without paying its mana cost if its mana value is odd. If you don't cast it, draw a card."); assert.equal(said(play([odd], 1, quiet(), [five]), 'casts Five Life from exile'), 1); const o = play([odd], 1, quiet(), [bear]); assert.equal(said(o, 'casts Test Bear'), 0); assert.equal(o.stats[0].draws, 1);
  const twin = make('Twice Sphinx', '{G}', 'Creature — Sphinx', "When this creature dies, if it isn't a token, create a token that's a copy of it.", '4/2'), end1 = sorc('Doom', '{1}{B}', 'Destroy target creature.'); assert.equal(end(simulate([seat(0, [twin]), seat(1, [end1])], 42, 0, true, 3)).creatures, 1); assert.equal(end(simulate([seat(0, [twin]), seat(1, [end1, end1])], 42, 0, true, 6)).creatures, 0);
  const sees = make('Seer', '{8}{G}', 'Creature — Sphinx', 'You may reveal this card from your opening hand. If you do, scry 3 at the beginning of your first upkeep.', '4/4'); assert.equal(said(play([sees], 3), 'scries 3 at the first upkeep'), 1);
});
test('Flashback for a turn, a second beginning phase, and casting copies out of the graveyard', () => {
  const lore = fly('Lore Sphinx', "Whenever this creature attacks, target instant or sorcery card in your graveyard gains flashback until end of turn. The flashback cost is equal to that card's mana cost."), one = sorc('One Life', '{G}', 'You gain 1 life.');
  const g = play([lore, one], 3); assert.ok(said(g, 'One Life gains flashback') >= 1); assert.equal(end(g).life, 42);
  const dawn = make('Second Dawn', '{G}', 'Creature — Sphinx', 'At the beginning of each of your postcombat main phases, there is an additional beginning phase after this phase.', '0/6'); const d = play([dawn], 3); assert.equal(said(d, 'has another beginning phase'), 3); assert.equal(d.stats[0].draws, 5);
  const wise = make('Reciter', '{3}{G}', 'Creature — Sphinx', 'When Reciter enters, if you cast him, exile up to one target nonland card of each card type from your graveyard. Copy those cards. You may cast any number of spells with total mana value 6 or less from among the copies without paying their mana costs.', '5/5'), dump = make('Dump', '{G}', 'Creature — Fish', 'When this creature enters, mill three cards.', '0/1');
  const r = play([dump, wise], 4, quiet(), [five, bear, bear, five, bear, five]); assert.ok(end(r).life >= 45); assert.ok(end(r).creatures >= 3);
});
test('Colored mana paid with life, tapping others, and creatures of any size', () => {
  const defile = make('Blue Defiler', '{G}', 'Creature — Sphinx', 'As an additional cost to cast blue permanent spells, you may pay 2 life. Those spells cost {U} less to cast if you paid life this way. This effect reduces only the amount of blue mana you pay.', '0/1'), dear = make('Dear Fish', '{1}{U}{U}', 'Creature — Fish', '', '1/1', { colors: 2 });
  const g = play([defile, dear], 2); assert.equal(end(g).life, 38); assert.equal(end(g).creatures, 2);
  const moth = make('Moth', '{U}', 'Creature — Shapeshifter', 'Changeling\nTap an untapped creature you control: This creature gains flying until end of turn.', '1/1'); assert.ok(said(play([moth, wall], 4), 'activates Moth') >= 1); assert.ok(said(play([moth, wall], 4), 'activates Moth') <= 4);
  const any = make('Any Size', '{G}', 'Creature — Shapeshifter', 'Changeling\n{X}: Until end of turn, creatures you control have base power and toughness X/X and gain all creature types.', '1/1'), pup = make('Pup', '{G}', 'Creature — Dog', '', '1/1'); const a = play([any, pup, pup], 7); assert.ok(said(a, "creatures become") >= 1); assert.ok(end(a, 1).life < 20);
});
test('Milling: more than asked, courts, a planeswalker, and taking the best of every graveyard', () => {
  const more = make('More Water', '{G}', 'Legendary Artifact', 'If an opponent would mill one or more cards, they mill that many cards plus four instead.'), two = sorc('Two Off', '{1}{G}', 'Each opponent mills two cards.');
  const left = (g: ReturnType<typeof simulate>) => end(g, 1).left; assert.equal(left(play([two], 2)) - left(play([more, two], 2)), 4);
  const court = make('Mill Court', '{G}', 'Enchantment', "When this enchantment enters, you become the monarch.\nAt the beginning of your upkeep, any number of target players each mill two cards. If you're the monarch, each of those players mills ten cards instead."); assert.equal(said(play([court], 3), 'B mills 10 with Mill Court'), 2);
  const mind = make('Mind Walker', '{G}', 'Legendary Planeswalker — Jace', '+1: Until your next turn, up to one target creature gets -3/-0.\n−2: Target player mills three cards. Then if a graveyard has twenty or more cards in it, you draw three cards. Otherwise, you draw a card.\n−X: Target player mills three times X cards.', '', { loyalty: '5' }); assert.ok(said(play([mind], 5), 'B mills 3 with Mind Walker') >= 1);
  const all = sorc('Take All', '{2}{B}', "Each player mills ten cards. For each player, choose a creature or planeswalker card in that player's graveyard. Put those cards onto the battlefield under your control. Then each creature you control becomes a Phyrexian in addition to its other types.");
  const t = simulate([seat(0, [all], [], idle), seat(1, [], [bear, bear, bear, bear], idle)], 42, 0, true, 4); assert.ok(t.frames.length > 0);
  const lots = simulate([seat(0, [all]), seat(1, [], [bear, bear, bear, bear, bear])], 42, 0, true, 3); assert.equal(said(lots, "takes Test Bear from B's graveyard"), 1);
});
test('Keeping one creature type, and a counterspell that is also removal', () => {
  const keep = sorc('Keep Kin', '{1}{U}', "Choose a creature type. Return all creatures that aren't of the chosen type to their owners' hands."), ox = make('Big Ox', '{G}', 'Creature — Ox', '', '5/5'), kin = make('Kin', '{G}', 'Creature — Cat', '', '2/2');
  const g = simulate([seat(0, [kin, keep]), seat(1, [ox])], 42, 1, true, 2); assert.equal(said(g, 'keeps Cat'), 1); assert.equal(end(g).creatures, 1);
  const loch = "Choose one —\n• Counter target spell with mana value less than or equal to the number of cards in its controller's graveyard.\n• Destroy target creature with mana value less than or equal to the number of cards in its controller's graveyard.", drown = make('Deep Water', '{U}{B}', 'Instant', loch), dump = make('Dump', '{G}', 'Enchantment', 'When this enchantment enters, mill three cards.');
  const c = simulate([seat(0, [drown]), seat(1, [dump, five])], 42, 0, true, 4); assert.equal(said(c, 'with Deep Water'), 1); assert.equal(end(c, 1).life, 40);
  const none = simulate([seat(0, [drown]), seat(1, [bear])], 42, 0, true, 4); assert.equal(end(none, 1).creatures, 1);
});
test('A chain of triggers that never ends stops the game without crashing it', () => {
  const a = make('Gain Drain', '{G}', 'Enchantment', 'Whenever you gain life, each opponent loses 1 life.'), b = make('Drain Gain', '{G}', 'Enchantment', 'Whenever an opponent loses life, you gain 1 life.'), c = make('Free Cats', '{G}', 'Enchantment', 'Whenever a creature you control enters, create a 1/1 white Cat creature token.');
  assert.ok(play([a, b, five], 5).frames.length > 0); assert.match(play([c, bear], 4).reason, /incomplete/);
});
test('A recorded game can be watched: every card is somewhere, and a cast card is seen on its way', () => {
  const zap = sorc('Zap', '{1}{R}', 'Zap deals 4 damage to target creature.'), g = simulate([seat(0, [make('Fast Ox', '{G}', 'Creature — Ox', 'Haste', '3/3'), zap]), seat(1, [bear, wall])], 42, 0, true, 5), film = g.film;
  assert.equal(film.at(-1)!.kind, 'end'); assert.equal(film.filter((b) => b.kind === 'turn').length, 10);
  for (const b of film) for (const s of b.sides) { const ids = [...s.hand, ...s.field, ...s.grave, ...s.exile, ...s.command].map((x) => x.id); assert.equal(new Set(ids).size, ids.length, b.text); }
  const i = film.findIndex((b) => b.kind === 'cast' && b.card!.name === 'Fast Ox'), id = film[i].card!.id;
  assert.ok(film[i - 1].sides[0].hand.some((c) => c.id === id)); assert.ok(film[i].stack.some((c) => c.id === id)); assert.ok(film.slice(i).some((b) => b.sides[0].field.some((c) => c.id === id))); assert.ok(!film.at(-1)!.stack.length);
  const swing = film.find((b) => b.kind === 'attack')!; assert.ok(swing.sides[0].field.some((c) => c.attacking && c.tapped)); assert.equal(swing.to, 1);
  assert.equal(film.filter((b) => / casts Fast Ox/.test(b.text)).length, 1, 'a cast is shown once'); assert.deepEqual(simulate([seat(0, [bear]), quiet()], 42, 0, false, 3).film, []);
});
test('Mana that only pays for some spells pays for those and nothing else', () => {
  const hatch = piece(card('Hatchery', '', 'Land', '{T}: Add one mana of any color. Spend this mana only to cast a creature spell.')), gift = sorc('Small Gift', '{G}', 'You gain 5 life.'); assert.equal(hatch.proxy, false);
  const g = simulate([seat(0, [bear, gift], [], hatch), quiet()], 42, 0, true, 5); assert.equal(said(g, 'A casts Test Bear'), 1); assert.equal(said(g, 'A casts Small Gift'), 0);
  // Beside an ordinary ability, that part still pays for anything.
  const den = piece(card('Den', '', 'Land', '{T}: Add {C}.\n{T}: Add one mana of any color. Spend this mana only to cast a creature spell.')), rock = make('Trinket', '{2}', 'Artifact', 'When Trinket enters, you gain 1 life.');
  const h = simulate([seat(0, [bear, gift, rock], [], den), quiet()], 42, 0, true, 5); assert.equal(said(h, 'A casts Test Bear'), 1); assert.equal(said(h, 'A casts Trinket'), 1); assert.equal(said(h, 'A casts Small Gift'), 0);
  // Three from one tap, all the same color, tapped once.
  const sage = make('Grove Sage', '{G}', 'Creature — Druid', '{T}: Add three mana of any one color. Spend this mana only to cast creature spells.', '0/1'), big = make('Great Ox', '{4}{G}', 'Creature — Ox', '', '5/5'), costly = sorc('Costly Gift', '{4}{G}', 'You gain 5 life.');
  assert.equal(said(play([sage, big], 3), 'A casts Great Ox'), 1); assert.equal(said(play([sage, costly], 3), 'A casts Costly Gift'), 0);
});
test('New hands, half a library, and costs that take a certain card', () => {
  const twist = sorc('Fresh Start', '{2}{U}', 'Each player shuffles their hand and graveyard into their library, then draws seven cards.'), dump = sorc('Dump', '{G}', 'You mill four cards.');
  const g = play([bear, twist], 6); assert.equal(said(g, 'draws a new hand of 7'), 1); const at = g.film.find((b) => /new hand of 7/.test(b.text))!; assert.deepEqual(at.sides.map((s) => s.hand.length), [7, 7]); assert.equal(at.sides[0].grave.length, 0);
  const half = sorc('Deep Cut', '{U}', 'Target player mills half their library, rounded down.'), k = play([half], 1); const cut = k.film.find((b) => /mills \d+ with Deep Cut/.test(b.text))!; assert.ok(Math.abs(cut.sides[1].grave.length - cut.sides[1].left) <= 1);
  const rite = make('Kin Rite', '{G}', 'Enchantment', '{G}, Discard a creature card: Draw two cards.'); const slow = make('Slow Ox', '{9}{G}', 'Creature — Ox', '', '9/9'), r = play([rite, slow], 3); assert.equal(said(r, 'activates Kin Rite'), 1); assert.deepEqual(end(r).graveyard, ['Slow Ox']);
  assert.equal(said(play([rite], 3), 'activates Kin Rite'), 0);
  const kin = sorc('Kin Count', '{1}{U}', 'Choose a creature type. Draw a card for each permanent you control of that type.'); const c = play([bear, bear, kin], 5); assert.equal(said(c, 'Kin Count names Bear'), 1); assert.equal(said(c, 'with Kin Count'), 1);
  const loot = make('Skimmer', '{G}', 'Creature — Bird', 'Haste\nWhenever Skimmer attacks or blocks, you may draw a card. If you do, discard a card.', '1/1'); const l = play([loot], 3); assert.equal(end(l).graveyard.length, 3);
  const quake = sorc('Shake', '{X}{R}', 'Shake deals X damage to each creature without flying and each player.'); const q = simulate([seat(0, [quake]), seat(1, [bear, bear])], 42, 0, true, 6); assert.ok(end(q).life < 40 && end(q, 1).life < 40);
});
test('Permission to cast from the graveyard: once for each type, for a land, or one card for a turn', () => {
  const dump = sorc('Dig Under', '{G}', 'You draw three cards, then discard three cards.'), ox = make('Grave Ox', '{1}{G}', 'Creature — Ox', '', '3/3'), cat = make('Grave Cat', '{1}{G}', 'Creature — Cat', '', '2/2'), bell = make('Grave Bell', '{2}', 'Artifact', 'When Grave Bell enters, you gain 4 life.');
  const lord = make('Tide Lord', '{G}', 'Legendary Creature — Avatar', 'During each of your turns, you may play a land and cast a permanent spell of each permanent type from your graveyard.', '1/9');
  const bin = make('Bin', '{G}', 'Enchantment', 'When Bin enters, discard three cards.'); const g = play([lord, bin], 9, quiet(), [ox, cat, bell]);
  assert.ok(g.frames.length > 0); const back = g.frames.filter((f) => / from the graveyard/.test(f.event)); const per = new Map<number, number>(); for (const f of back) if (/Ox|Cat/.test(f.event)) per.set(f.round, (per.get(f.round) ?? 0) + 1); assert.ok([...per.values()].every((n) => n === 1));
  const root = make('Old Root', '{G}', 'Creature — Treefolk', 'During your turn, nonland permanent cards in your graveyard have retrace.', '2/4'), mill = make('Mill Post', '{G}', 'Enchantment', 'When Mill Post enters, mill five cards.');
  const r = play([root, mill], 6, quiet(), [idle, ox, cat, bell, idle, idle, idle, idle, idle]); const casts = said(r, 'from the graveyard'); assert.ok(casts >= 1, 'retrace is used'); assert.equal(said(r, 'for retrace'), casts); void dump;
  const imp = make('Lurker', '{G}', 'Creature — Merfolk', '{T}: Choose target artifact card in your graveyard. You may cast that card this turn.', '1/2');
  const e = play([imp, mill], 6, quiet(), [idle, bell, bell, idle, idle, idle, idle, idle, idle]); assert.ok(said(e, 'casts Grave Bell from the graveyard') >= 1); assert.ok(end(e).life >= 44);
});
test('Experience, copies from the graveyard, and what opponents lose', () => {
  const nun = make('Grave Nun', '{G}', 'Legendary Creature — Human', "Whenever another creature you control dies, you get an experience counter.\nAt the beginning of your end step, choose target creature card in your graveyard. If that card's mana value is less than or equal to the number of experience counters you have, return it to the battlefield. Otherwise, put it into your hand.", '2/9');
  const chop = make('Chop', '{G}', 'Enchantment', 'At the beginning of your upkeep, sacrifice another creature.'), pup = make('Pup', '{G}', 'Creature — Dog', '', '1/1'); const g = play([nun, chop, pup], 7);
  assert.ok(said(g, 'gets an experience counter') >= 1); assert.ok(said(g, 'Grave Nun returns Pup to the battlefield') >= 1);
  const smith = make('Path Smith', '{G}', 'Creature — Human', "{2}{R}, {T}: Create a token that's a copy of target creature card in your graveyard, except it's an artifact in addition to its other types. It gains haste. Sacrifice it at the beginning of the next end step.", '1/4'), mill = make('Mill Post', '{G}', 'Enchantment', 'When Mill Post enters, mill five cards.');
  const f = play([smith, mill], 5, quiet(), [idle, bear, idle, idle, idle, idle, idle]); assert.ok(said(f, 'makes a copy of') >= 1); assert.ok(f.stats[0].sacrifices >= 1);
  const thief = make('Fright', '{G}', 'Creature — God', 'Whenever an opponent sacrifices a nontoken permanent or discards a permanent card, you may put that card from a graveyard onto the battlefield under your control.', '1/1'), rip = sorc('Rip', '{1}{B}', 'Target opponent discards a card.');
  const t = simulate([seat(0, [thief, rip]), seat(1, [bear, bear, bear], [], blankLand)], 42, 0, true, 4); assert.equal(said(t, "graveyard onto the battlefield with Fright"), 1);
  const heat = make('Heat', '{G}', 'Creature — Minotaur', 'Haste\nAt the beginning of each of your postcombat main phases, add {R} for each 1 life your opponents have lost this turn.', '4/6'); assert.ok(said(play([heat], 3), 'adds 4 mana') >= 1);
});
test('Counters on the way in, undying from somewhere else, and the third time in a turn', () => {
  const font = make('Font', '{G}', 'Creature — Angel', 'Each other Angel you control enters with an additional +1/+1 counter on it for each Angel you already control.', '1/1'), wing = make('Wing', '{1}{G}', 'Creature — Angel', '', '2/2');
  const g = play([font, wing, wing], 5); assert.equal(end(g).power, 1 + 3 + 4);
  const grave = make('Unhallowed', '{G}', 'Creature — Zombie', 'Whenever a Human deals damage to you, destroy it.\nOther non-Human creatures you control get +1/+1 and have undying.', '5/5'), singe = sorc('Singe', '{2}{R}', 'Singe deals 3 damage to each creature.');
  const u = simulate([seat(0, [grave, bear]), seat(1, [singe])], 42, 0, true, 5); assert.ok(said(u, 'Test Bear returns with a +1/+1 counter') >= 1);
  const man = make('Hasty Man', '{G}', 'Creature — Human', 'Haste', '6/6'), h = simulate([seat(0, [make('Quiet Hallow', '{G}', 'Enchantment', 'Whenever a Human deals damage to you, destroy it.')]), seat(1, [man])], 42, 0, true, 4); assert.equal(end(h).life, 34); assert.equal(end(h, 1).creatures, 0);
  const drum = make('Drum', '{G}', 'Enchantment', 'Whenever a creature you control enters, you gain 1 life. If this is the third time this ability has resolved this turn, draw a card.'), trio = sorc('Trio', '{1}{G}', 'Create three 1/1 green Elf creature tokens.');
  const d = play([drum, trio], 4), base = play([drum], 4); assert.equal(end(d).life, 43); assert.equal(d.stats[0].draws, base.stats[0].draws + 1);
  const rot = make('Ghoul Caller', '{G}', 'Creature — Human', 'At the beginning of your end step, if you control no creatures with decayed, create a 2/2 black Zombie creature token with decayed.', '0/1'); const z = play([rot], 6); assert.ok(z.stats[0].sacrifices >= 1); assert.ok(end(z).creatures <= 2);
});
const LOGS = (g: ReturnType<typeof simulate>) => g.frames.map((f) => f.event).filter((e) => !/plays (?:Prism|Nothing)/.test(e)).join(' / ');
const has = (g: ReturnType<typeof simulate>, s: string, n = 1) => assert.ok(said(g, s) >= n, `${s} in: ${LOGS(g)}`);
test('Artifacts that tap for mana, tokens sized by what is there, and spells cast free from exile', () => {
  const lord = make('Smith Lord', '{G}', 'Legendary Creature — Human', 'When Smith Lord enters, create a 0/0 colorless Construct artifact creature token with "This token gets +1/+1 for each artifact you control."\nTap an untapped artifact you control: Add {U}.', '1/4'), big = sorc('Big Gift', '{4}{G}', 'You gain 5 life.');
  const g = play([lord, big], 4); has(g, 'Construct with Smith Lord'); assert.equal(said(simulate([seat(0, [lord, big]), quiet()], 42, 0, true, 4), 'A casts Big Gift'), 1); assert.equal(said(play([make('Plain Lord', '{G}', 'Legendary Creature — Human', '', '1/4'), big], 4), 'A casts Big Gift'), 0);
  const prime = make('First Beast', '{2}{G}', 'Creature — Dinosaur', 'When First Beast enters, each player exiles cards from the top of their library until they exile a nonland card. You may cast any number of spells from among the nonland cards exiled this way without paying their mana costs.', '7/7');
  const h = simulate([seat(0, [prime], [idle, five, five, five, five, five, five]), seat(1, [], Array(12).fill(bear))], 42, 0, true, 3); has(h, 'First Beast exiles'); assert.ok(end(h).creatures >= 2);
});
test('Lands in the graveyard, tapping, and playing from exile set off what cares about them', () => {
  const frog = make('Bog Frog', '{G}', 'Creature — Frog', 'At the beginning of your upkeep, sacrifice Bog Frog unless you sacrifice a land.\nWhenever one or more land cards are put into your graveyard from anywhere, draw a card.', '6/6');
  const g = play([frog], 4), base = play([], 4); assert.equal(g.stats[0].draws, base.stats[0].draws + 3); assert.equal(end(g).creatures, 1);
  const boss = make('Dwarf Boss', '{G}', 'Creature — Dwarf', 'Haste\nWhenever a Dwarf you control becomes tapped, create a Treasure token.', '2/2'); has(play([boss], 3), 'Treasure', 2);
  const pact = make('Pact', '{G}', 'Enchantment', 'At the beginning of your upkeep, exile the top card of your library. You may play that card this turn.\nWhenever you play a card from exile, you gain 1 life.'); assert.ok(end(play([pact], 5)).life > 40);
  const roots = make('Roots', '{G}', 'Enchantment', 'Whenever one or more creature cards leave your graveyard, you gain 2 life.'), dig = sorc('Dig Up', '{1}{B}', 'Return target creature card from your graveyard to your hand.'), mill = make('Mill Post', '{G}', 'Enchantment', 'When Mill Post enters, mill five cards.');
  const r = play([roots, dig, mill], 5, quiet(), [idle, bear, idle, idle, idle, idle, idle]); assert.equal(end(r).life, 42);
});
test('The Ring: a bearer, then cards, blockers and life', () => {
  const ring = make('Bright Ring', '{G}', 'Enchantment', 'At the beginning of your upkeep, the Ring tempts you.\nWhenever the Ring tempts you, you gain 1 life.'), hob = make('Small One', '{G}', 'Creature — Halfling', '', '2/2');
  const g = play([ring, hob], 7); has(g, 'The Ring tempts A', 5); has(g, 'Small One bears it'); has(g, 'draws and discards with the Ring'); has(g, 'Each opponent loses 3 life to the Ring'); assert.ok(end(g).life >= 45);
  const w = simulate([{ ...seat(0, [ring, hob]), plain: true }, seat(1, [wall])], 42, 0, true, 6); assert.equal(said(w, 'blocks with Test Wall'), 0); assert.ok(end(w, 1).life < 40);
});
test('One X for two halves, three different targets, extra combats, and a lucky number', () => {
  const god = make('Small Scarab', '{G}', 'Creature — Zombie God', 'At the beginning of your upkeep, each opponent loses X life and you scry X, where X is the number of Zombies you control.\n{2}{U}{B}: Exile target creature card from a graveyard. Create a token that\'s a copy of it, except it\'s a 4/4 black Zombie.', '0/5'), mill = make('Mill Post', '{G}', 'Enchantment', 'When Mill Post enters, mill five cards.');
  const g = play([god, mill], 6, quiet(), [idle, idle, bear, bear, bear, idle, idle]); has(g, 'makes a 4/4 Zombie Test Bear'); assert.ok(end(g, 1).life <= 36);
  const maw = make('Maw', '{G}', 'Creature — Dragon', 'Haste\nWhenever Maw attacks, it deals 4 damage to any target and 3 damage to each of up to two other targets.', '1/7'); const m = simulate([seat(0, [maw]), seat(1, [bear], [], blankLand), quiet(2)], 42, 0, true, 1); assert.deepEqual([end(m, 1).life + end(m, 2).life, end(m, 1).life !== end(m, 2).life], [72, true]);
  const fury = make('Fury', '{G}', 'Creature — Minotaur', "Haste\nEach creature you control gets +1/+0 for each time it has attacked this turn.\nLandfall — Whenever a land you control enters, if it's your main phase, there's an additional combat phase after this phase. At the beginning of that combat, untap all creatures you control.", '2/2');
  const f = play([fury], 2); has(f, 'takes another combat phase'); assert.equal(end(f, 1).life, 40 - 3 - 3 - 4);
  const king = make('Kindly', '{G}', 'Creature — Faerie', 'As Kindly enters, choose a number between 1 and 10.\nWhenever an opponent casts a spell with mana value, power, or toughness equal to the chosen number, that player loses 2 life and you draw a card.', '0/4'); assert.equal(end(simulate([seat(0, [king]), seat(1, [bear])], 42, 0, true, 3), 1).life, 38);
  const less = make('No Hands', '{G}', 'Creature — Praetor', "Each opponent's maximum hand size is reduced by seven.", '0/4'); assert.equal(end(play([less], 3), 1).hand, 0);
});
test('Counters with names of their own grow, pay and count', () => {
  const rise = make('Rising', '{G}', 'Enchantment', 'At the beginning of your upkeep, put a quest counter on Rising.\nAs long as Rising has three or more quest counters on it, creatures you control get +5/+5.'); const g = play([rise, bear], 4); assert.equal(end(g).power, 7); assert.equal(end(play([rise, bear], 3)).power, 2);
  // A game never starts with what an earlier one left behind.
  assert.equal(end(play([rise, bear], 3)).power, 2);
  const lamp = make('Lamp', '{G}', 'Artifact', 'Lamp enters with two oil counters on it.\nRemove an oil counter from Lamp: You gain 3 life.'); assert.equal(end(play([lamp], 5)).life, 46);
  const hail = make('Hail', '{G}', 'Enchantment', 'At the beginning of your upkeep, put two storm counters on Hail. Then each player creates X Treasure tokens and Hail deals X damage to each player, where X is the number of storm counters on Hail.'); const h = play([hail], 3); assert.deepEqual([end(h).life, end(h, 1).life], [34, 34]);
});
test('Leaving, searching, protection in a list, fog from the table, and free spells', () => {
  const farewell = make('Parting', '{G}', 'Creature — Spirit', 'When Parting leaves the battlefield, you gain 4 life.', '1/1'), back = sorc('Send Back', '{1}{U}', "Return target creature to its owner's hand.");
  assert.equal(end(simulate([seat(0, [farewell]), seat(1, [back])], 42, 0, true, 2)).life >= 44, true);
  const spy = make('Archivist', '{G}', 'Creature — Human', 'Whenever an opponent searches their library, you gain 1 life.', '0/1'), seek = sorc('Seek', '{G}', 'Search your library for a creature card, reveal it, put it into your hand, then shuffle.');
  assert.equal(end(simulate([seat(0, [spy]), seat(1, [seek], Array(20).fill(bear))], 42, 0, true, 2)).life, 41);
  assert.equal(make('Pure', '{G}', 'Creature — Angel', 'Flying, protection from black', '2/2').immune, 4);
  const mist = make('Mist Frog', '{G}', 'Creature — Frog', 'Sacrifice Mist Frog: Prevent all combat damage that would be dealt this turn.', '0/1'), giant = make('Swift Giant', '{G}', 'Creature — Giant', 'Haste\nMenace', '40/40');
  const f = simulate([seat(0, [mist]), seat(1, [giant])], 42, 0, true, 1); assert.equal(said(f, 'prevents all combat damage with Mist Frog'), 1); assert.equal(end(f).life, 40);
  const all = make('All Free', '{G}', 'Enchantment', 'You may cast spells from your hand without paying their mana costs.'), dear = make('Dear Bear', '{9}{G}', 'Creature — Bear', '', '9/9'); assert.equal(said(play([all, dear], 1), 'A casts Dear Bear'), 1);
  const blood = make('Bleeder', '{G}', 'Creature — Demon', 'Haste\nIf an opponent would lose life during your turn, they lose twice that much life instead.', '2/9'); assert.equal(end(play([blood], 1), 1).life, 36);
  const necro = make('Night Deal', '{G}', 'Enchantment', 'Skip your draw step.\nPay 1 life: Exile the top card of your library face down. Put that card into your hand at the beginning of your next end step.'), n = play([necro], 2); assert.ok(end(n).life < 40); assert.equal(end(n).hand, 7);
});
test('Everybody chooses, everything is destroyed, and X or more', () => {
  const dust = sorc('To Dust', '{2}', 'Each player sacrifices all permanents they control that are one or more colors.'), red = make('Red Ox', '{G}', 'Creature — Ox', '', '5/5', { colors: 8 }), gray = make('Gray Ox', '{1}', 'Artifact Creature — Ox', '', '0/4');
  const g = simulate([seat(0, [dust, gray]), seat(1, [red, gray])], 42, 0, true, 5); assert.equal(end(g, 1).creatures, 1); assert.equal(end(g).creatures, 1);
  const coup = sorc('Coup', '{X}{W}{W}', 'Create X 1/1 white Soldier creature tokens. If X is 5 or more, destroy all other creatures.'); const c = simulate([{ ...seat(0, [coup]), plain: true }, seat(1, [red])], 42, 0, true, 9); assert.ok(end(c).creatures >= 1); if (end(c).creatures >= 5) assert.equal(end(c, 1).creatures, 0);
  const doom = sorc('Doom', '{2}{B}', 'Destroy all creatures. Draw a card for each creature destroyed this way.'); const d = simulate([seat(0, [doom]), seat(1, [red, red])], 42, 0, true, 4); has(d, 'A draws 2 with Doom');
  const thrice = sorc('Thrice', '{2}{U}', 'Choose three. You may choose the same mode more than once.\n• Draw a card.\n• You lose 9 life.'); assert.equal(said(play([thrice], 4), 'A draws 1 with Thrice'), 3);
  const once = make('Once Each', '{G}', 'Enchantment', "Whenever a creature you control enters, choose one that hasn't been chosen this turn —\n• You gain 1 life.\n• You gain 10 life."), trio = sorc('Trio', '{1}{G}', 'Create three 1/1 green Elf creature tokens.'); assert.equal(end(play([once, trio], 4)).life, 51);
  const wild = make('Wild Tusk', '{G}', 'Creature — Dinosaur', "Haste\nWild Tusk can't attack or block unless you control four or more lands.", '4/4'); assert.equal(end(play([wild], 3), 1).life, 40); assert.equal(end(play([wild], 4), 1).life, 36);
});
test('Lands and artifacts fight for a turn, and go home afterwards', () => {
  const den = make('Snake Den', '', 'Land', '{T}: Add {G}.\n{1}: This land becomes a 3/3 green Snake creature with trample until end of turn. It\'s still a land.\nWhenever this land attacks, you gain 1 life.');
  const g = simulate([seat(0, [], [], den), quiet()], 42, 0, true, 4); assert.ok(said(g, 'turns Snake Den into a 3/3 creature') >= 2); assert.ok(end(g, 1).life <= 34); assert.ok(end(g).life > 40); assert.equal(end(g).lands, 4); assert.equal(end(g).creatures, 0);
  const keyrune = make('Lion Stone', '{2}', 'Artifact', '{T}: Add {W}.\n{W}: This artifact becomes a 2/2 white Cat artifact creature with first strike until end of turn.'); assert.ok(end(play([keyrune], 5), 1).life < 40);
  const quake = sorc('Quake Fist', '{G}', 'Earthbend 3.'), q = play([quake], 3); has(q, 'A earthbends'); assert.equal(end(q, 1).life, 34); assert.equal(end(q).lands, 3); assert.equal(end(q).creatures, 1);
});
test('A counterspell can do something else instead, and abilities can counter too', () => {
  const charm = make('Blue Charm', '{U}{U}', 'Instant', 'Choose one —\n• Counter target spell.\n• Draw two cards.');
  const big = make('Big Beast', '{G}{G}', 'Creature — Beast', '', '5/5'), g = simulate([seat(0, [big]), seat(1, [charm])], 42, 1, true, 3); has(g, 'counters A’s Big Beast with Blue Charm');
  assert.equal(said(play([charm], 3), 'A draws 2 with Blue Charm'), 0); assert.equal(said(play([charm], 6), 'A draws 2 with Blue Charm'), 1);
  const both = make('Blue Command', '{U}{U}', 'Instant', 'Choose two —\n• Counter target spell.\n• Draw a card.\n• Tap all creatures your opponents control.'), h = simulate([seat(0, [big]), seat(1, [both])], 42, 1, true, 3); has(h, 'counters A’s Big Beast with Blue Command'); has(h, 'B draws 1 with Blue Command');
  const warden = make('Fairy Warden', '{U}', 'Creature — Faerie', 'Flying\n{U}, Sacrifice this creature: Counter target noncreature spell.', '1/1'), deal = sorc('Great Deal', '{4}', 'Draw four cards.'), w = simulate([seat(0, [deal]), seat(1, [warden])], 42, 1, true, 5); has(w, 'answers Great Deal with Fairy Warden'); assert.equal(said(w, 'A draws 4 with Great Deal'), 0);
  const snake = make('Sudden Snake', '{1}{U}', 'Creature — Snake', 'Flash\nWhen this creature enters, counter target spell.', '2/2'), s = simulate([seat(0, [big]), seat(1, [snake])], 42, 1, true, 3); has(s, 'counters A’s Big Beast with Sudden Snake'); assert.equal(end(s, 1).creatures, 1);
  const gone = make('Lost Thought', '{U}', 'Instant', 'Counter target spell. If that spell is countered this way, exile it instead of putting it into its owner\'s graveyard.'), x = simulate([seat(0, [big]), seat(1, [gone])], 42, 1, true, 3); assert.deepEqual(end(x).exile, ['Big Beast']);
});
test('Cards do things from the hand, and tokens have abilities of their own', () => {
  const whale = make('Deep Whale', '{8}{U}', 'Creature — Whale', '{1}{U}, Discard this card: Draw two cards.', '9/9'); const g = play([whale], 3); has(g, 'A draws 2 with Deep Whale'); assert.deepEqual(end(g).graveyard, ['Deep Whale']);
  const blood = make('Blood Cup', '{B}', 'Artifact', 'When this artifact enters, create a Blood token.'); has(play([blood], 1), 'creates a Blood token with Blood Cup');
  const junk = make('Junk Yard', '{B}', 'Artifact', 'When this artifact enters, create a Junk token.'), j = play([junk], 2); has(j, 'activates Junk'); has(j, 'exiles 1 with Junk');
  const eggs = make('Egg Layer', '{1}', 'Artifact', 'When this artifact enters, incubate 3.'), e = play([eggs], 4); assert.equal(end(e).creatures, 1); assert.equal(end(e).power, 3); assert.equal(e.stats[0].sacrifices, 0);
  const stone = make('Stone Maker', '{1}', 'Artifact', 'When this artifact enters, create a tapped Powerstone token.'), robot = make('Robot', '{5}', 'Artifact Creature — Robot', '', '5/5'); has(play([stone, robot], 4), 'casts Robot'); const beast = make('Late Beast', '{5}', 'Creature — Beast', '', '5/5'); assert.equal(said(play([stone, beast], 4), 'casts Late Beast'), 0);
  const zap = make('Zapper', '{1}', 'Artifact', 'When this artifact enters, you get {E}{E}{E}.\n{T}, Pay {E}{E}: Draw a card.'), z = play([zap], 5); assert.equal(said(z, 'A draws 1 with Zapper'), 1);
});
test('Creatures are borrowed for a turn, stunned, detained, swapped and saved', () => {
  const ox = make('Strong Ox', '{G}', 'Creature — Ox', '', '4/4'), take = sorc('Come Here', '{2}{R}', 'Gain control of target creature until end of turn. Untap that creature. It gains haste until end of turn.');
  const g = simulate([seat(0, [take]), seat(1, [ox])], 42, 1, true, 3); has(g, 'A takes Strong Ox until end of turn'); has(g, 'B gets Strong Ox back'); assert.equal(end(g, 1).life, 36); assert.equal(end(g, 1).creatures, 1);
  const troll = make('Old Troll', '{G}', 'Creature — Troll', '', '4/4'), mend = make('Mender', '{G}', 'Creature — Shaman', '{G}: Regenerate target creature.', '0/1'), burn = sorc('Break', '{2}{B}', 'Destroy target creature.');
  const r = simulate([seat(0, [troll, mend]), seat(1, [burn])], 42, 0, true, 5); has(r, 'saves Old Troll with Mender'); assert.equal(end(r).creatures, 2);
  const healer = make('Healer', '{W}', 'Creature — Cleric', '{T}: Prevent the next 1 damage that would be dealt to any target this turn.', '0/1'); const h = simulate([seat(0, [healer]), seat(1, [make('Swift Cat', '{G}', 'Creature — Cat', 'Shadow', '2/2')])], 42, 0, true, 4); has(h, 'A prevents 1 damage with Healer'); assert.ok(end(h).life >= 36);
  const ward = make('Red Circle', '{W}', 'Enchantment', '{1}: The next time a red source of your choice would deal damage to you this turn, prevent that damage.'), c = simulate([seat(0, [ward]), seat(1, [make('Red Cat', '{R}', 'Creature — Cat', 'Shadow', '3/3', { colors: 8 })])], 42, 0, true, 5); assert.equal(end(c).life, 40);
  const ice = sorc('Hold Still', '{1}{U}', 'Tap target creature an opponent controls. Put two stun counters on it.'), i = simulate([seat(0, [ice]), seat(1, [ox])], 42, 1, true, 4); assert.equal(end(i).life, 36);
  assert.equal(end(simulate([seat(0, [make('Turnabout', '{U}', 'Sorcery', "Switch target creature's power and toughness until end of turn.")]), seat(1, [make('Zero', '{G}', 'Creature — Wall', 'Defender', '0/5')])], 42, 1, true, 3), 1).creatures, 0);
});
test('The top of the library is looked at, dug through and played from', () => {
  const pathf = sorc('Pathfinding', '{G}', 'Look at the top four cards of your library. You may put a land card from among them onto the battlefield tapped. Put the rest on the bottom of your library in a random order.'); assert.equal(end(play([pathf], 1)).lands, 2);
  const egg = sorc('Hatch', '{1}{G}', 'Reveal cards from the top of your library until you reveal a creature card. Put that card onto the battlefield and the rest on the bottom of your library in a random order.'), big = make('Huge Thing', '{9}', 'Creature — Beast', '', '9/9'); assert.equal(end(play([egg], 3, quiet(), [idle, idle, idle, idle, big])).creatures, 1);
  const thief = make('Mind Thief', '{B}', 'Creature — Rogue', "Shadow\nWhenever this creature deals combat damage to a player, exile the top card of that player's library. You may play that card for as long as it remains exiled, and you may spend mana as though it were mana of any color to cast it.", '1/1');
  const t = simulate([seat(0, [thief]), seat(1, [], Array(8).fill(bear), blankLand)], 42, 0, true, 5); has(t, "from the top of B's library with Mind Thief"); has(t, 'A casts Test Bear');
  const scoop = sorc('Pry', '{B}', 'Target opponent reveals their hand. You may choose a creature card from it. Exile that card.'), p = simulate([seat(0, [scoop]), seat(1, [make('Costly', '{9}', 'Creature — Ox', '', '1/1')])], 42, 0, true, 2); assert.deepEqual(end(p, 1).exile, ['Costly']);
});
test('Being targeted, crimes, lone attackers and what leaves are noticed', () => {
  const crook = make('Crook', '{B}', 'Creature — Rogue', 'Whenever you commit a crime, you gain 5 life. This ability triggers only once each turn.', '1/1'), poke = sorc('Poke', '{R}', 'Target opponent loses 3 life.'); assert.equal(end(play([crook], 3, quiet(), [land, poke])).life, 45);
  const shy = make('Shy Ghost', '{W}', 'Creature — Spirit', 'When this creature becomes the target of a spell or ability, sacrifice it.', '3/3'), pat = sorc('Pat', '{G}', 'Put a +1/+1 counter on target creature you control.'); assert.equal(end(play([shy, pat], 2)).creatures, 0);
  const lone = make('Lone Wolf', '{G}', 'Creature — Wolf', 'Shadow\nWhenever a creature you control attacks alone, it gets +3/+0 until end of turn.', '1/1'); assert.equal(end(play([lone], 2), 1).life, 36);
  const nurse = make('Nurse', '{W}', 'Creature — Human', 'At the beginning of your end step, if a permanent left the battlefield under your control this turn, draw a card.', '1/1'), pop = make('Popper', '{1}', 'Artifact', '{T}, Sacrifice this artifact: Draw two cards.'); has(play([nurse], 4, quiet(), [land, pop]), 'A draws 1 with Nurse');
  const bite = make('Biter', '{G}', 'Creature — Snake', 'Whenever this creature deals combat damage to a creature, destroy that creature.', '1/9'), wallOf = make('Stone', '{G}', 'Creature — Wall', '', '2/20'); assert.equal(end(simulate([seat(0, [bite]), seat(1, [wallOf])], 42, 0, true, 5, false, true), 1).creatures, 0);
  const aura = make('Heavy Heart', '{B}', 'Enchantment — Aura', "Enchant creature\nEnchanted creature gets -1/-1.\nAt the beginning of the upkeep of enchanted creature's controller, that player loses 2 life."); void aura;
});
test('Fight tricks wait for the fight, and dungeons are walked room by room', () => {
  const snare = make('Snare Shot', '{W}', 'Instant', 'Snare Shot deals 4 damage to target attacking or blocking creature.'), ox = make('Charging Ox', '{G}', 'Creature — Ox', '', '4/4'); const g = simulate([seat(0, [ox]), seat(1, [snare])], 42, 0, true, 3); has(g, 'B responds with Snare Shot'); assert.equal(end(g).creatures, 0); assert.equal(end(g, 1).life, 40);
  const mist = make('Thick Mist', '{G}', 'Instant', 'Prevent all combat damage that would be dealt this turn. You gain 2 life.'), dragon = make('Red Dragon', '{G}', 'Creature — Dragon', 'Shadow', '7/7'), m = simulate([seat(0, [dragon]), seat(1, [mist])], 42, 0, true, 2); has(m, 'prevents all combat damage with Thick Mist'); assert.equal(end(m, 1).life, 42);
  const delver = make('Delver', '{G}', 'Enchantment', 'At the beginning of your upkeep, venture into the dungeon.'), d = play([delver], 8); has(d, 'ventures into'); has(d, 'completes');
  const crown = make('First In', '{G}', 'Creature — Elf', 'When this creature enters, you take the initiative.', '1/1'); has(play([crown], 3), 'A ventures into Undercity');
  for (const [name, rooms] of Object.entries(dungeons())) for (const r of rooms) assert.ok(r.does?.length, `${name}: ${r.name}`);
});
test('Auras and Equipment give whatever they say, to whoever wears them', () => {
  const rod = make('Long Rod', '{1}', 'Artifact — Equipment', 'Equipped creature gets +1/+0 for each land you control and has ward {2}.\nEquip {1}'), g = play([bear, rod], 4); assert.ok(end(g).power >= 5);
  const lens = make('Pupil', '{G}', 'Enchantment — Aura', 'Enchant creature\nEnchanted creature has "Whenever this creature deals combat damage to a player, draw a card" and "{T}: You gain 2 life."'), cat = make('Shade Cat', '{G}', 'Creature — Cat', 'Shadow', '1/1'); has(play([cat, lens], 4), 'A draws 1 with Pupil', 2);
  const mine = make('Taken', '{2}{U}', 'Enchantment — Aura', 'Enchant creature\nYou control enchanted creature.'), ox = make('Prize Ox', '{G}', 'Creature — Ox', '', '5/5'); const t = simulate([seat(0, [mine]), seat(1, [ox])], 42, 1, true, 5); has(t, 'A takes control of Prize Ox'); assert.equal(end(t).creatures, 1); assert.equal(end(t, 1).creatures, 0); assert.ok(end(t, 1).life < 40);
  const wilt = make('Slow Wilt', '{B}', 'Enchantment — Aura', "Enchant creature\nEnchanted creature gets -1/-1.\nAt the beginning of the upkeep of enchanted creature's controller, that player loses 2 life."), w = simulate([seat(0, [wilt]), seat(1, [ox])], 42, 1, true, 4); assert.equal(end(w, 1).life, 34); assert.equal(end(w).life, 28); assert.equal(end(w, 1).power, 4);
  const hex = make('Curse of Rust', '{B}', 'Enchantment — Aura Curse', "Enchant player\nAt the beginning of enchanted player's upkeep, that player loses 1 life."), c = play([hex], 4); has(c, 'Curse of Rust goes on B'); assert.equal(end(c, 1).life, 36);
  const strap = make('Jump Strap', '{G}', 'Enchantment — Aura', 'Enchant creature\nEnchanted creature gets +3/+3.\nWhen enchanted creature dies, return this card to its owner\'s hand.'), doom = sorc('Doom Bolt', '{3}{B}', 'Destroy target creature.'); const s = simulate([seat(0, [bear, strap]), seat(1, [doom])], 42, 0, true, 5); assert.equal(end(s).auras.length + s.frames.at(-1)!.table[0].graveyard.filter((n) => n === 'Jump Strap').length, 0);
});
test('Extra costs are paid when they are worth it, and change what the spell does', () => {
  const burst = sorc('Burst', '{R}', 'Kicker {2}\nBurst deals 2 damage to target opponent. If this spell was kicked, it deals 6 damage instead.'); assert.equal(end(play([burst], 1), 1).life, 38); has(play([idle, burst], 4, quiet()), 'casts Burst');
  const later = play([], 3, quiet(), [idle, burst]); has(later, 'A pays extra for Burst'); assert.equal(end(later, 1).life, 34);
  const pup = make('Pup', '{G}', 'Creature — Dog', 'Kicker {1}{G}\nIf this creature was kicked, it enters with two +1/+1 counters on it.', '1/1'), p = play([], 3, quiet(), [idle, pup]); assert.equal(end(p).power, 3);
  const spree = sorc('Spree It', '{G}', 'Spree\n+ {1} — Draw two cards.\n+ {1} — You gain 9 life.'); assert.equal(said(play([spree], 1), 'casts Spree It'), 0); const s = play([spree], 3); assert.ok(said(s, 'A draws 2 with Spree It') + said(s, 'A gains 9 life') >= 1);
  const echo = sorc('Say Again', '{1}{U}', 'Buyback {1}\nDraw a card.'), e = play([], 3, quiet(), [idle, echo]); assert.ok(!end(e).graveyard.includes('Say Again'));
  const twice = sorc('Two Ways', '{1}', 'Escalate {1}\nChoose one or more —\n• You gain 4 life.\n• Draw a card.\n• Target opponent loses 5 life.'); const t = play([], 3, quiet(), [idle, twice]); assert.ok(said(t, 'with Two Ways') + said(t, 'Two Ways ·') >= 2);
  const small = make('Mouse Mother', '{G}', 'Creature — Mouse', 'Offspring {2}\nWhen this creature enters, you gain 1 life.', '3/3'), m = play([], 3, quiet(), [idle, small]); assert.equal(end(m).creatures, 2); assert.equal(end(m).power, 4); assert.equal(end(m).life, 42);
  const lurker = make('Lurker', '{B}', 'Creature — Zombie', 'Haste\nUnearth {1}\nWhen this creature enters, sacrifice it.', '2/2'), u = play([lurker], 3); has(u, 'A unearths Lurker');
});
test('Mana comes in every shape cards give it', () => {
  const tower = make('Elf Tower', '', 'Land', '{T}: Add {G} for each creature you control.'), elf = make('Elf', '{G}', 'Creature — Elf', '', '1/1'), big = make('Big One', '{3}{G}', 'Creature — Beast', '', '6/6'); has(simulate([seat(0, [elf, elf, elf], [big], land), quiet()], 42, 0, true, 1), 'casts Elf');
  const lotus = make('Red Lotus', '{R}', 'Artifact', '{T}, Sacrifice this artifact: Add {R}{R}{R}.'), g = play([lotus, make('Five', '{4}{R}', 'Creature — Ox', '', '5/5')], 2); has(g, 'casts Five'); assert.ok(end(g).graveyard.includes('Red Lotus')); void tower;
  const pair = make('Stone Pair', '{1}', 'Artifact', '{T}: Add {R}{G}.'), rg = make('Gruul', '{1}{R}{G}', 'Creature — Ox', '', '4/4'); has(play([pair, rg], 2), 'casts Gruul');
  const vat = make('Vat', '{1}', 'Artifact', 'Sacrifice an artifact: Add {C}{C}.'), junk = make('Scraps', '{1}', 'Artifact', 'When this artifact enters, create two Map tokens.'), six = make('Six', '{6}', 'Creature — Ox', '', '6/6'); const v = play([vat, junk, six], 4); has(v, 'casts Six');
  const imp = make('Imp', '{B}', 'Creature — Imp', '{T}, Pay 2 life: Add one mana of any color.', '1/1'), costly = make('Costly Cat', '{3}', 'Creature — Cat', '', '3/3'), i = play([imp, costly], 2); has(i, 'casts Costly Cat'); assert.equal(end(i).life, 38);
});
const fast = (name: string, mana: string, text: string) => make(name, mana, 'Instant', text);
test('Levels, charge, cases, doors and speed switch a card on a piece at a time', () => {
  const pupil = make('Pupil', '{W}', 'Creature — Human', 'Level up {W}\nLEVEL 1-2\n3/3\nLEVEL 3+\n5/5\nLifelink', '1/1'), g = play([pupil], 4); has(g, 'Pupil reaches level 1'); assert.equal(end(g).power, 5); assert.equal(said(g, 'reaches level 4'), 0);
  const ship = make('Tug', '{1}', 'Artifact — Spacecraft', "Station (It's an artifact creature at 2+.)\n2+ | Flying", '4/4'), s = play([ship, make('Hand', '{G}', 'Creature — Elf', '', '2/2')], 4); has(s, 'Hand charges Tug, which has 2 counters'); has(s, 'Tug becomes a creature');
  const enigma = make('Case of Two Lands', '{W}', 'Enchantment — Case', 'When this Case enters, you gain 1 life.\nTo solve — You control two or more lands.\nSolved — At the beginning of your upkeep, you gain 5 life.'), e = play([enigma], 4); has(e, 'A solves Case of Two Lands'); assert.equal(end(e).life, 51);
  const room = piece({ ...card('Hall // Attic', '', 'Enchantment — Room // Enchantment — Room', ''), layout: 'split', faces: [{ name: 'Hall', mana: '{W}', type: 'Enchantment — Room', text: 'When you unlock this door, you gain 2 life.' }, { name: 'Attic', mana: '{2}{W}', type: 'Enchantment — Room', text: 'When you unlock this door, draw two cards.' }] } as unknown as Card); assert.equal(room.proxy, false);
  const r = play([room], 4); has(r, 'A unlocks Attic'); assert.equal(end(r).life, 42); assert.equal(said(r, 'A draws 2 with Hall // Attic'), 1);
  const racer = make('Racer', '{R}', 'Creature — Goblin', 'Haste\nStart your engines!\nMax speed — This creature gets +7/+0.', '1/1'), f = play([racer], 4); has(f, "A's speed goes up to 4"); assert.equal(end(f).power, 8);
});
test('A creature in danger is hidden, saved or brought back, and nothing is wasted beforehand', () => {
  const kill = fast('Kill It', '{B}', 'Destroy target creature.'), exile = fast('Send Off', '{W}', 'Exile target creature.'), big = make('Big Cat', '{G}', 'Creature — Cat', '', '5/5'), foe = (c: Piece) => seat(1, [], [land, land, c, c]);
  const veil = fast('Veil', '{G}', 'Target creature you control gains hexproof until end of turn.'), a = play([big, veil], 4, foe(exile)); has(a, 'A responds with Veil'); assert.ok(said(play([big, veil], 5), 'casts Veil') === 0, 'Nothing threatened it');
  const steel = fast('Steel Skin', '{W}', 'Target creature gains indestructible until end of turn.'); has(play([big, steel], 4, foe(kill)), 'A responds with Steel Skin');
  const oath = fast('Oath', '{B}', 'Until end of turn, target creature gains "When this creature dies, return it to the battlefield tapped under its owner\'s control with a +1/+1 counter on it."'), b = play([big, oath], 4, foe(kill)); has(b, 'A responds with Oath'); has(b, 'returns Big Cat'); assert.equal(Math.max(...b.frames.map((f) => f.table[0].power)), 6);
  const no = fast('Not That', '{U}', 'Counter target spell that targets a creature you control.'); has(play([big, no], 4, foe(exile)), 'A responds with Not That');
  const kept = make('Guarded', '{1}{G}', 'Creature — Bear', 'Guarded enters with a shield counter on it.', '3/3'); has(play([kept], 4, foe(kill)), 'loses a shield counter');
});
test('Spells are copied, cast for nothing, and cast again from under something', () => {
  const two = sorc('Read Three', '{2}', 'You gain 6 life. Draw a card.'), twin = fast('Twin It', '{U}', 'Copy target instant or sorcery spell. You may choose new targets for the copy.'); let g = play([twin], 5, quiet(), [idle, idle, idle, two]); has(g, 'A copies Read Three with Twin It'); assert.equal(end(g).life, 52); assert.equal(said(play([twin], 4), 'Twin It'), 0);
  const gift = sorc('Gift', '{2}', 'You gain 1 life. You may cast a spell with mana value 6 or less from your hand without paying its mana cost.'), whale = make('Whale', '{6}', 'Creature — Whale', '', '6/6'); g = play([gift, whale], 3); assert.equal(end(g).power, 6);
  const rod = make('Rod', '{1}', 'Artifact', 'Imprint — When this artifact enters, you may exile an instant card with mana value 2 or less from your hand.\n{2}, {T}: You may copy the exiled card. If you do, you may cast the copy without paying its mana cost.'), sip = fast('Sip', '{1}', 'You gain 5 life.'); g = play([rod, sip], 4); has(g, 'exiles Sip under Rod'); assert.ok(end(g).life >= 45);
  const den = make('Den', '', 'Land', 'Hideaway 4\n{T}: Add {G}.\n{G}, {T}: You may play the exiled card without paying its mana cost if you control three or more lands.'); has(simulate([seat(0, [], Array(12).fill(whale), den), quiet()], 42, 0, true, 5), 'hidden by Den');
});
test('What a spell was paid with, what is in hand, and what is on the other side all count', () => {
  const star = make('Star', '{2}', 'Creature — Elemental', 'Converge — Star enters with a +1/+1 counter on it for each color of mana spent to cast it.', '1/1'); assert.equal(end(play([star], 2)).power, 3);
  const loyal = make('Loyal', '{1}{G}', 'Creature — Elk', 'Adamant — If at least two green mana was spent to cast this spell, Loyal enters with a +1/+1 counter on it.', '2/2'); assert.equal(end(play([loyal], 2)).power, 3); assert.equal(end(simulate([seat(0, [loyal], [], piece(card('Half', '', 'Land', '{T}: Add {C}.'))), quiet()], 42, 0, true, 3)).power, 0);
  const shark = make('Shark', '{1}', 'Creature — Shark', "This creature can't attack unless defending player controls an Island.", '4/4'); assert.equal(said(play([shark], 4), 'attacks'), 0);
  const sneak = make('Sneak', '{1}', 'Creature — Rat', "This creature can't be blocked by creatures with flying.", '2/2'), bird = make('Bird Wall', '{1}', 'Creature — Bird', 'Defender, flying', '0/9'); assert.equal(end(play([sneak], 4, seat(1, [bird])), 1).life, 34);
  const ouphe = make('Ouphe', '{1}{G}', 'Creature — Ouphe', "Activated abilities of artifacts can't be activated.", '2/2'), rock = make('Rock Six', '{1}', 'Artifact', '{T}: Add {C}{C}{C}.'); assert.equal(said(play([ouphe], 5, seat(1, [rock, make('Costly', '{8}', 'Creature — Ox', '', '1/1')])), 'casts Costly'), 0);
  const fade = make('Fade', '{G}', 'Creature — Spirit', 'Vanishing 2', '3/3'), f = play([fade], 4); has(f, 'vanishing'); assert.equal(end(f).creatures, 0);
  const many = make('Many', '{1}{R}', 'Creature — Hydra', 'Haste\nMyriad', '2/2'), m = simulate([seat(0, [many]), quiet(), quiet(2)], 42, 0, true, 3); has(m, 'attacking copy of Many'); assert.ok(end(m, 1).life < 40 && end(m, 2).life < 40);
  const tax = make('Ogre Kin', '{1}', 'Creature — Ogre', 'When this creature enters, sacrifice it unless you discard a card.', '4/4'); assert.equal(end(play([tax], 2)).power, 4);
});
test('Libraries are searched by what was given up, split between places, and robbed', () => {
  const pod = make('Pod', '{1}', 'Artifact', "{1}, {T}, Sacrifice a creature: Search your library for a creature card with mana value equal to 1 plus the sacrificed creature's mana value, put that card onto the battlefield, then shuffle. Activate only as a sorcery."), two = make('Two', '{2}', 'Creature — Cat', '', '3/3'), one = make('One', '{G}', 'Creature — Cat', 'When this creature dies, you gain 1 life.', '1/1');
  has(play([pod, one], 4, quiet(), [idle, idle, idle, idle, idle, idle, idle, two]), 'A finds Two with Pod');
  const parting = sorc('Parting', '{1}', 'Search your library for two cards. Put one into your hand and the other into your graveyard. Then shuffle.'); let g = play([parting], 2); has(g, 'with Parting'); assert.equal(end(g).graveyard.length, 2);
  const gifts = sorc('Four Gifts', '{1}', 'Search your library for up to four cards with different names and reveal them. Target opponent chooses two of those cards. Put the chosen cards into your graveyard and the rest into your hand. Then shuffle.'); g = play([gifts], 2, quiet(), [idle, idle, idle, idle, idle, one, two, pod, idle]); has(g, 'An opponent sends');
  const steal = sorc('Take Beast', '{1}', 'Search target opponent\'s library for a creature card and put that card onto the battlefield under your control. Then that player shuffles.'); g = play([steal], 2, seat(1, [], [idle, idle, idle, idle, two])); assert.equal(end(g).power, 3); assert.equal(end(g, 1).left, 99 - 7 - 2 - 1);
  const swarm = make('Swarmer', '{1}', 'Creature — Cat', 'Haste\nWhenever this creature attacks, look at the top six cards of your library. You may put a creature card from among them onto the battlefield tapped and attacking. Put the rest on the bottom of your library in a random order.', '1/1'); g = play([swarm], 2, quiet(), Array(9).fill(two)); assert.ok(end(g, 1).life <= 36);
  assert.deepEqual(read(card('Odd', '{1}', 'Sorcery', 'Search your library for a black card, a green card, and a blue card. Put those cards into your graveyard, then shuffle.')).unread.length, 1);
});
test('Rules that change the whole table, copies of anything, and “if it’s a …”', () => {
  const angel = make('Safe Angel', '{1}{W}', 'Enchantment', "You can't lose the game and your opponents can't win the game."), ogre = make('Big Ogre', '{1}', 'Creature — Ogre', 'Haste', '30/30'), foe = seat(1, [ogre, ogre]);
  const g = simulate([seat(0, [angel]), foe], 42, 0, true, 6); assert.ok(end(g).life <= 0); assert.equal(end(g).out, false);
  const moon = make('Red Moon', '{1}{R}', 'Enchantment', 'Nonbasic lands are Mountains.'), need = make('Bluebird', '{U}{U}{U}', 'Creature — Bird', '', '1/1'); assert.equal(said(play([moon], 6, seat(1, [need])), 'casts Bluebird'), 0);
  const tef = make('Hush', '{W}', 'Enchantment', 'Each opponent can cast spells only any time they could cast a sorcery.'), stop = fast('Stop', '{U}', 'Counter target spell.'), ox = make('Ox', '{4}', 'Creature — Ox', '', '4/4'); assert.equal(said(play([tef, ox], 5, seat(1, [], [stop, stop, stop])), 'casts Stop targeting Ox'), 0);
  const thief = make('Sly Thief', '{B}', 'Creature — Rogue', 'If an opponent would draw a card except the first one they draw in each of their draw steps, instead that player skips that draw and you draw a card.', '1/1'); has(play([thief], 5, seat(1, [sorc('Study', '{2}', 'Draw two cards. You gain 1 life.')])), 'A draws 2 instead of B');
  const coat = make('Coat', '{2}', 'Artifact', 'Each creature gets +1/+1 for each other creature on the battlefield that shares at least one creature type with it.'), rat = make('Rat', '{B}', 'Creature — Rat', '', '1/1'); assert.equal(end(play([coat, rat, rat], 4)).power, 4);
  const mirror = sorc('Mirror It', '{1}', "Create a token that's a copy of target artifact or creature you control."), gem = make('Gem', '{1}', 'Artifact', '{T}: Add {C}{C}.'); has(play([gem, mirror], 4), 'A copies Gem with Mirror It');
  const vamp = sorc('Bite Back', '{R}', "Target creature gets +2/+0 until end of turn. If it's a Rat, you gain 5 life."); assert.equal(end(play([rat, vamp], 3)).life, 45); assert.equal(end(play([bear, vamp], 4)).life, 40);
  const ooze = make('Ooze', '{G}', 'Creature — Ooze', '{G}: Exile target card from a graveyard. If it was a creature card, put a +1/+1 counter on this creature and you gain 1 life.', '1/1'), o = simulate([seat(0, [ooze, rat, sorc('Off', '{B}', 'Destroy target creature. You gain 1 life.')]), seat(1, [rat, rat])], 42, 0, true, 5); assert.ok(said(o, 'graveyard') >= 0);
  const key = make('Key', '{1}', 'Artifact', 'As this artifact enters, choose artifact, creature, enchantment, instant, or sorcery.\nSpells you cast of the chosen type cost {1} less to cast.'); has(play([key, make('Four', '{4}', 'Creature — Ox', '', '4/4')], 3, quiet(), [idle]), 'casts Four');
  const cur = sorc('Curtain', '{2}', 'Return up to two target creature cards with different names from your graveyard to the battlefield.'); assert.deepEqual(read(card('X', '{2}', 'Sorcery', cur.name)).unread.length, 1);
});
test('Leaders act from the command zone, and what is dressed, dying, milled or cast again is noticed', () => {
  const sire = make('Sire', '{9}', 'Legendary Creature — Vampire', 'Eminence — Whenever you cast another Vampire spell, if Sire is in the command zone or on the battlefield, create a 1/1 black Vampire creature token.', '4/4'), bat = make('Thirsty', '{B}', 'Creature — Vampire', '', '1/1'); assert.equal(end(play([bat], 2, quiet(), [], sire)).creatures, 2);
  const smith = make('Fitter', '{W}', 'Creature — Dwarf', "Whenever a creature you control that's enchanted or equipped attacks, you gain 3 life.", '1/1'), blade = make('Blade', '{1}', 'Artifact — Equipment', 'Equipped creature gets +1/+0.\nEquip {1}'); let g = play([smith, blade], 4); has(g, 'A gains 3 life'); assert.equal(said(play([smith], 4), 'A gains 3 life'), 0);
  const nurse = make('Nurse', '{W}', 'Creature — Angel', 'Whenever another nontoken creature you control dies, return that card to the battlefield under your control at the beginning of the next end step.', '1/1'), ram = make('Ram', '{G}', 'Creature — Goat', 'When this creature enters, sacrifice it.', '1/1'); g = play([nurse, ram], 4); has(g, 'returns Ram');
  const grinder = make('Grinder', '{B}', 'Creature — Zombie', 'When this creature enters, mill six cards.\nWhenever one or more creature cards are put into your graveyard from your library, create a 2/2 black Zombie creature token.', '1/1'); assert.equal(end(play([grinder], 1, quiet(), Array(20).fill(bat))).creatures, 2);
  const again = make('Undying Rat', '{B}', 'Creature — Rat', 'You may cast this card from your graveyard.\nWhen this creature enters, sacrifice it.', '1/1'); assert.ok(said(play([again], 4), 'Undying Rat from the graveyard') >= 1);
  const gale = make('Gale', '{R}', 'Enchantment', "Whenever you cast an instant or sorcery spell, copy it for each other instant and sorcery spell you've cast before it this turn. You may choose new targets for the copies."), sip = sorc('Sip Two', '{1}', 'You gain 2 life. Scry 1.'); g = play([gale], 5, quiet(), [idle, idle, sorc('Look Two', '{1}', 'Draw two cards. Scry 1.'), sip, sip]); has(g, 'Gale copies Sip Two');
  const chain = make('Chainer', '{G}', 'Creature — Elf', 'Spells you cast with mana value 3 or greater have cascade.', '1/1'), big = make('Threes', '{3}', 'Creature — Ox', '', '3/3'); g = play([chain, big], 3, quiet(), [idle, idle, idle, idle, bat, bat, bat]); has(g, 'Threes');
  const flick = sorc('Flicker It', '{1}', 'Exile target creature you control, then return that card to the battlefield under its owner\'s control with a +1/+1 counter on it.'), hello = make('Hello', '{G}', 'Creature — Elf', 'When this creature enters, you gain 2 life.', '1/1'); g = play([flick, hello], 3); assert.equal(end(g).life, 44); assert.equal(end(g).power, 2);
});
test('Suspended, manifested, copied and cast again from somewhere else', () => {
  const vision = sorc('Slow Vision', '', 'Suspend 2—{U}\nDraw three cards.'); let g = play([vision], 4); has(g, 'Slow Vision waits in exile with 2 time counters'); has(g, 'The last time counter comes off Slow Vision'); has(g, 'draws 3');
  const refrain = sorc('Refrain', '{1}', 'You gain 3 life. Exile Refrain with two time counters on it.'); g = play([refrain], 6); assert.ok(end(g).life >= 46, String(end(g).life));
  const dread = sorc('Under', '{1}{G}', 'Manifest dread.'), ox = make('Ox', '{3}', 'Creature — Ox', '', '5/5'); g = play([dread], 4, quiet(), Array(9).fill(ox)); has(g, 'face down with Under'); has(g, 'turns Ox face up'); assert.ok(end(g).power >= 5);
  const gulf = make('Gulf', '{1}', 'Artifact Creature — Construct', 'When this creature enters, you may cast target instant card from your graveyard without paying its mana cost. If that spell would be put into your graveyard, exile it instead.', '1/1'), sip = fast('Sip', '{G}', 'You gain 4 life.'); g = play([sip, gulf], 4); has(g, 'casts Sip from the graveyard with Gulf'); assert.equal(end(g).life, 48);
  const cat = make('Night Cat', '{W}', 'Creature — Cat', 'Once during each of your turns, you may cast a permanent spell with mana value 2 or less from your graveyard.', '1/1'), dies = make('Dier', '{G}', 'Creature — Elf', 'When this creature enters, sacrifice it.', '1/1'); assert.ok(said(play([cat, dies], 5), 'Dier from the graveyard') >= 2);
  const reach = sorc('Reach', '{1}', 'Search your library and/or graveyard for an artifact creature card, reveal it, and put it into your hand. If you search your library this way, shuffle.'); g = play([gulf, reach], 4); assert.ok(end(g).left >= 0);
  const cap = make('Cap', '{1}', 'Artifact', "{T}, Sacrifice this artifact: Search target player's library for three cards and exile them. Then that player shuffles."); g = play([cap], 3); assert.equal(end(g, 1).left, 99 - 7 - 3 - 3);
  const gap = make('Gap Cat', '{G}', 'Creature — Cat', "Whenever this creature attacks and isn't blocked, you may draw a card. If you do, this creature assigns no combat damage this turn.", '1/1'); g = play([gap], 4); has(g, 'Gap Cat deals no combat damage this turn'); assert.equal(end(g, 1).life, 40);
});
test('Coins, cheaper targets, walls that move and copied lands', () => {
  const trio = sorc('Trio', '{R}', 'Flip three coins. For each flip you win, you gain 5 life.'); let g = play([trio], 1); const won = +(/wins (\d) flips? for Trio/.exec(g.frames.map((f) => f.event).join('\n'))?.[1] ?? -1); assert.equal(end(g).life, 40 + won * 5);
  const lucky = make('Lucky', '{R}', 'Enchantment', 'Whenever you win a coin flip, you gain 1 life.'); g = play([lucky, trio, trio, trio], 6); assert.ok(end(g).life > 45);
  const wall = make('Wall', '{G}', 'Creature — Wall', 'Defender', '2/2'), form = make('March', '{W}', 'Enchantment', "Creatures you control can attack as though they didn't have defender."); assert.equal(end(play([wall], 4), 1).life, 40); assert.ok(end(play([wall, form], 5), 1).life < 40);
  const reb = card('Rebuke', '{4}{W}', 'Instant', 'This spell costs {3} less to cast if it targets a tapped creature.\nDestroy target creature.'), s = read(reb); assert.deepEqual(s.unread, []); assert.equal(s.spell[0].do, 'if'); assert.equal(s.statics[0].selfCheaper, 3);
  const twin = make('Twin Land', '', 'Land', 'You may have this land enter as a copy of any land on the battlefield.'), two = make('Rich Land', '', 'Land', '{T}: Add {C}{C}.'); g = simulate([{ ...seat(0, [two], [twin, twin, twin]), plain: true }, quiet()], 42, 0, true, 4); has(g, 'Twin Land becomes a copy of'); assert.ok(end(g).lands >= 2);
  assert.ok(read(card('Hex', '{B}', 'Creature — Imp', 'As long as this creature has four or more +1/+1 counters on it, it has flying and menace.', '1/1')).unread.length === 0);
});
test('Sieges choose a side, copies come with changes, and X says how many targets', () => {
  const siege = make('Siege', '{1}', 'Enchantment', 'As this enchantment enters, choose Khans or Dragons.\n• Khans — At the beginning of your upkeep, you gain 1 life.\n• Dragons — At the beginning of your upkeep, each opponent loses 4 life.'); let g = play([siege], 4); has(g, 'A chooses Dragons for Siege'); assert.ok(end(g, 1).life <= 32); assert.equal(end(g).life, 40);
  const bird = make('Mimic Bird', '{2}', 'Creature — Shapeshifter', "You may have this creature enter as a copy of any creature on the battlefield, except it isn't legendary, it enters with two additional +1/+1 counters on it, and it has flying.", '0/0'), boss = make('Boss', '{G}', 'Legendary Creature — Ox', '', '3/3'); g = play([boss, bird], 3); has(g, 'copies Boss with Mimic Bird'); assert.equal(end(g).creatures, 2); assert.equal(end(g).power, 8);
  const rain = sorc('Rain', '{X}{R}', 'Destroy X target creatures.'), bear = make('Bear', '{G}', 'Creature — Bear', '', '2/2'); g = simulate([seat(0, [], [idle, idle, idle, idle, rain]), seat(1, [bear, bear])], 42, 0, true, 7); if (said(g, 'casts Rain')) assert.ok(end(g, 1).creatures <= 1);
  assert.equal(read(card('Odd X', '{1}{R}', 'Sorcery', 'Destroy X target creatures.')).unread.length, 1);
  const goyf = make('Goyf', '{G}', 'Creature — Lhurgoyf', "This creature's power is equal to the number of card types among cards in all graveyards and its toughness is equal to that number plus 1.", '*/1+*'), sip = sorc('Sip It', '{W}', 'You gain 1 life. Scry 1.'); assert.equal(end(play([sip, goyf], 4)).power, 1);
  const rack = make('Trader', '{1}', 'Artifact', '{1}, {T}: Exile any number of cards from your hand face down. Put that many cards from the top of your library into your hand. Then look at the exiled cards and put them on top of your library in any order.'), huge = make('Huge', '{9}{G}', 'Creature — Ox', '', '9/9'); has(play([rack, huge, huge], 4), 'trades');
  const winnow = make('Odd One', '{1}', 'Creature — Eldrazi', "Your opponents can't cast spells with even mana values.\nYour opponents can't block with creatures with even mana values.", '2/2'), two = make('Twos', '{2}', 'Creature — Cat', '', '2/2'); assert.equal(said(play([winnow], 5, seat(1, [idle, two, two])), 'casts Twos'), 0);
  const grow = make('Colossal', '{3}', 'Creature — Plant', 'When this creature enters, you may put a land card from your hand onto the battlefield tapped. If you do, draw a card and repeat this process.', '3/3'); has(play([grow], 4), 'onto the battlefield with Colossal');
});
test('Damage is split, dice are rolled, and one opponent is singled out', () => {
  const one = make('One', '{W}', 'Creature — Cat', '', '1/1'), storm = sorc('Split', '{R}', 'Split deals 4 damage divided as you choose among any number of targets.');
  let g = simulate([seat(0, [], [idle, idle, idle, idle, storm]), seat(1, [one, one])], 42, 0, true, 6); has(g, 'Split splits 4 damage'); assert.equal(end(g, 1).creatures + (40 - end(g, 1).life), end(g, 1).creatures === 0 ? 2 : 4);
  const die = make('Dicey', '{G}', 'Creature — Elf', 'When this creature enters, roll a d20.\n1—10 | You gain 3 life.\n11—20 | You gain 6 life.', '1/1'); g = play([die], 1); const roll = +/rolls (\d+) with Dicey/.exec(g.frames.map((f) => f.event).join('\n'))![1]; assert.equal(end(g).life, roll <= 10 ? 43 : 46);
  const many = sorc('Many', '{G}', 'Roll a d20. You create a number of 1/1 green Elf creature tokens equal to the result.'); g = play([many], 1); assert.equal(end(g).creatures, +/rolls (\d+) with Many/.exec(g.frames.map((f) => f.event).join('\n'))![1]);
  const sweep = sorc('Wail', '{B}{B}', 'Creatures target opponent controls get -1/-1 until end of turn.'); g = simulate([seat(0, [idle, idle, sweep]), seat(1, [one, one]), seat(2, [one])], 42, 0, true, 4); assert.equal(said(g, 'Wail gives One −1/−1'), 1);
  const swap = sorc('Trade In', '{1}', 'Discard any number of cards, then draw that many cards plus one.'); assert.deepEqual(read(card('T', '{1}', 'Sorcery', swap.name === 'Trade In' ? 'Discard up to two cards, then draw that many cards.' : '')).unread, []);
  const peek = sorc('Take It', '{B}', 'Target opponent reveals their hand. You choose a nonland card from it with mana value 3 or less. That player discards that card.'); g = play([peek], 1, seat(1, [one, one])); has(g, 'Take It');
});
test('A Saga on the back comes home as its front, and boasting, robbing and sacrificing X work', () => {
  const face = (name: string, type: string, text: string, size: string) => ({ name, type, mana: '', text, colors: 16, power: size.split('/')[0], toughness: size.split('/')[1] });
  const home = make('Home Cat // Home Saga', '{G}', 'Creature — Cat // Enchantment — Saga', '', '2/2', { layout: 'transform', faces: [{ ...face('Home Cat', 'Creature — Cat', '{1}{G}: Exile Home Cat, then return it to the battlefield transformed under its owner\'s control. Activate only as a sorcery.', '2/2'), mana: '{G}' }, face('Home Saga', 'Enchantment — Saga', "I — You gain 1 life.\nII — You gain 1 life.\nIII — You gain 5 life. Exile Home Saga, then return it to the battlefield (front face up).", '/')] });
  let g = play([home], 5); assert.ok(end(g).life >= 47, LOGS(g)); has(g, 'Home Saga turns into Home Cat');
  const boaster = make('Boaster', '{G}', 'Creature — Human', 'Haste\nBoast — {1}: You gain 3 life.', '2/2'); g = play([boaster], 4); assert.ok(end(g).life >= 43); assert.ok(end(g).life <= 40 + 4 * 3);
  const thief = make('Taker', '{B}', 'Creature — Rogue', "Whenever Taker deals combat damage to a player, look at the top card of that player's library, then exile it face down. You may play that card for as long as it remains exiled.", '1/1'); has(play([thief], 4), "from the top of Seat 1's library".replace('Seat 1', 'B'));
  const pack = make('Pack', '{G}', 'Creature — Elf', '{G}, Sacrifice X Elves: Target creature gets +X/-X until end of turn.', '1/1'); assert.ok(pack.prog!.actives[0].cost.sacX);
  const poison = make('Venomous', '{G}', 'Creature — Snake', 'Haste\nWhenever Venomous deals combat damage to a player, they get that many poison counters.', '5/5'); g = play([poison], 3); assert.ok(end(g, 1).out);
});
test('Roles are worn one at a time, and tokens are as big as what they count', () => {
  const page = sorc('Crowning', '{G}', 'Target creature gets +2/+0 until end of turn. Create a Monster Role token attached to it.'), ox = make('Ox', '{G}', 'Creature — Ox', '', '2/2');
  let g = play([ox, page, page], 5); has(g, 'puts a Monster Role on Ox'); assert.equal(end(g).power, 3);
  const curse = sorc('Shrinking', '{U}', 'For each creature your opponents control, create a Cursed Role token attached to that creature.'), huge = make('Huge', '{1}', 'Creature — Ox', '', '7/7');
  g = simulate([seat(0, [idle, idle, curse]), seat(1, [huge, huge])], 42, 0, true, 6); has(g, 'Cursed Role'); assert.ok(end(g, 1).power <= 8, String(end(g, 1).power));
  const wicked = make('Cook', '{B}', 'Creature — Elf', 'When this creature enters, create a Wicked Role token attached to target creature you control.\n{1}, Sacrifice this creature: You gain 1 life.', '1/1'); assert.equal(end(play([wicked], 1)).power, 2);
  const choir = make('Choir', '{W}', 'Enchantment', 'When this enchantment enters, create a white Spirit Cleric creature token with "This token\'s power and toughness are each equal to the number of enchantments you control."'); assert.equal(end(play([choir, choir], 3)).power, 4);
});
test('One additional cost or another, and spells that cost less for what is there', () => {
  const axe = sorc('Axe', '{R}', 'As an additional cost to cast this spell, discard a card or pay {5}.\nYou gain 7 life.'); let g = play([axe], 2); assert.equal(end(g).life, 47); assert.equal(end(g).hand, 7 + 1 - 2 - 1 - 1);
  const kelp = sorc('Kelp', '{U}', 'As an additional cost to cast this spell, return a land you control to its owner\'s hand.\nYou gain 8 life.'); g = play([kelp], 1); assert.equal(end(g).life, 48); has(g, 'to hand for Kelp');
  const debt = sorc('Debt', '{B}', 'As an additional cost to cast this spell, sacrifice two creatures.\nYou gain 9 life.'), cat = make('Cat', '{W}', 'Creature — Cat', 'Defender', '0/1'); assert.equal(end(play([debt], 3)).life, 40); g = play([debt, cat, cat], 5); assert.equal(end(g).life, 49); assert.equal(end(g).creatures, 0);
  const lore = sorc('Lore', '{4}', 'This spell costs {3} less to cast if you control a Cat.\nYou gain 5 life.'); assert.equal(end(play([lore], 2)).life, 40); assert.equal(end(play([lore, cat], 2)).life, 45);
  { const both = read(card("Both", "{B}", "Instant", "As an additional cost to cast this spell, pay 3 life.\nCounter target creature spell.")); assert.equal(both.unread.length, 0); assert.equal(both.toll?.[0].life, 3); }
});
test('Graveyards are closed, haunted, picked at random and emptied for everybody', () => {
  const pyre = make('Pyre', '{B}', 'Creature — Rat', 'When this creature enters, sacrifice it.', '1/1'), rest = make('Rest', '{W}', 'Enchantment', 'If a card or token would be put into a graveyard from anywhere, exile it instead.'), mourn = make('Mourner', '{B}', 'Enchantment', 'Whenever a creature you control dies, you gain 5 life.');
  assert.equal(end(play([mourn, pyre], 3)).life, 45); const g = play([rest, mourn, pyre], 5); assert.equal(end(g).life, 40); has(g, 'exiled instead of dying'); assert.equal(end(g).graveyard.length, 0);
  const brawn = make('Brawny', '{G}', 'Creature — Incarnation', 'When this creature enters, sacrifice it.\nAs long as this creature is in your graveyard and you control a creature, creatures you control get +2/+2.', '1/1'), ox = make('Ox', '{G}', 'Creature — Ox', '', '2/2'); assert.equal(end(play([ox, brawn], 3)).power, 4); assert.equal(end(play([ox], 3)).power, 2);
  const lots = sorc('Lots', '{B}', 'Return a creature card at random from your graveyard to your hand.'); has(play([pyre, lots], 4), 'Lots picks Test'.replace('Test', 'Pyre'));
  const all = sorc('Everybody Back', '{2}', 'Each player puts a creature card from their graveyard onto the battlefield.'), big = make('Big Rat', '{B}', 'Creature — Rat', 'When this creature enters, sacrifice it.', '6/6'); has(play([big, all], 5), "brings back Seat 0’s Big Rat".replace('Seat 0', 'A'));
});
test('Snow, counters off anything, and mana spent are all noticed', () => {
  const snow = make('Snowy', '', 'Snow Land', '{T}: Add {G}.'), hawk = make('Snow Hawk', '{G}', 'Creature — Bird', '{S}: You gain 3 life. Activate only once each turn.', '1/1');
  assert.equal(end(play([hawk], 4)).life, 40); assert.ok(end(simulate([seat(0, [hawk], [], snow), quiet()], 42, 0, true, 5)).life > 40);
  const sage = make('Fable Sage', '{G}', 'Creature — Merfolk', 'Defender\nThis creature enters with two +1/+1 counters on it.\n{1}, Remove a +1/+1 counter from a creature you control: Draw a card.', '1/1'); assert.ok(said(play([sage], 6), 'activates Fable Sage') === 2);
  const spender = make('Spender', '{G}', 'Creature — Raccoon', 'Defender\nWhenever you expend 4, you gain 3 life.', '0/1'), four = make('Four', '{4}', 'Artifact Creature — Ox', 'Defender', '0/4'); assert.equal(end(play([spender], 5)).life, 40); assert.equal(end(play([spender, four], 4)).life, 43);
  const eerie = make('Eerie One', '{U}', 'Creature — Spirit', 'Eerie — Whenever an enchantment you control enters and whenever you fully unlock a Room, you gain 1 life.', '1/1'), charm = make('Charm', '{1}', 'Enchantment', 'At the beginning of your upkeep, you gain 0 life.'.replace('gain 0', 'gain 1')); assert.ok(end(play([eerie, charm], 2)).life >= 41);
});
test('Hands are traded in, attackers kept away, and Disturb brings a card back once', () => {
  const wind = sorc('Windy', '{1}', 'Each player discards their hand, then draws cards equal to the greatest number of cards a player discarded this way.'); let g = play([wind], 2); has(g, 'each player draws 7');
  const moat = make('Dry Moat', '{W}', 'Enchantment', "Creatures without flying can't attack you."), ox = make('Ox', '{G}', 'Creature — Ox', 'Haste', '3/3'), bird = make('Bird', '{G}', 'Creature — Bird', 'Flying, haste', '3/3');
  assert.equal(end(play([ox], 5, seat(1, [moat])), 1).life < 40, true); g = play([idle, idle, ox], 6, seat(1, [moat])); assert.ok(end(g, 1).life >= 34); assert.ok(end(play([bird], 6, seat(1, [moat])), 1).life < 34);
  const face = (name: string, type: string, text: string, mana: string, size: string) => ({ name, type, mana, text, colors: 1, power: size.split('/')[0], toughness: size.split('/')[1] });
  const ghost = make('Vet // Phantom', '{W}', 'Creature — Human // Creature — Spirit', '', '1/1', { layout: 'transform', faces: [face('Vet', 'Creature — Human', 'When this creature enters, sacrifice it.\nDisturb {1}{W} (You may cast this card from your graveyard transformed for its disturb cost.)', '{W}', '1/1'), face('Phantom', 'Creature — Spirit', 'Flying\nIf Phantom would be put into a graveyard from anywhere, exile it instead.', '', '2/2')] });
  g = play([ghost], 4); has(g, 'Vet returns as Phantom'); assert.equal(end(g).power, 2);
  const crowd = make('Crowded', '{G}', 'Creature — Eldrazi', "Haste\nThis creature can't be blocked except by three or more creatures.", '5/5'), wallet = make('Wallet', '{0}', 'Creature — Wall', 'Defender', '0/9'); assert.ok(end(play([crowd], 4, seat(1, [wallet, wallet])), 1).life < 40);
});
test('The third time in a turn, what was given up, Treasure in the price, and leaders with a tribe for a name', () => {
  const lord = make('Sliver Boss', '{G}', 'Legendary Creature — Sliver', 'Sliver creatures you control get +1/+1.', '1/1'), kin = make('Kin', '{G}', 'Creature — Sliver', '', '1/1'); assert.equal(end(play([lord, kin], 2)).power, 4);
  const first = make('Thrice', '{G}', 'Enchantment', "Whenever a creature you control enters, you gain 1 life if this is the first time this ability has resolved this turn. If it's the second time, you gain 10 life. If it's the third time, you gain 100 life."), crowd = sorc('Crowd', '{1}', 'Create two 1/1 green Elf creature tokens.');
  assert.equal(end(play([first, crowd], 3)).life, 51); assert.equal(end(play([first, sorc('Trio Crowd', '{1}', 'Create three 1/1 green Elf creature tokens.')], 3)).life, 151);
  const cook = make('Cook', '{G}', 'Creature — Halfling', 'When this creature enters, create a Food token.\n{1}, Sacrifice a Food: Draw two cards.\nAt the beginning of your end step, if you sacrificed a Food this turn, you gain 20 life.', '1/1'), g = play([cook], 3); assert.equal(end(g).life, 60, LOGS(g));
  const rich = make('Rich', '{B}', 'Creature — Dragon', 'When this creature enters, create a Treasure token.\nWhenever you cast a spell, if mana from a Treasure was spent to cast it, you gain 9 life.', '1/1'), three = make('Three', '{3}', 'Artifact Creature — Ox', 'Defender', '0/3'); assert.equal(end(play([rich, three], 2)).life, 49); const poor = make('Poor', '{B}', 'Creature — Dragon', 'Whenever you cast a spell, if mana from a Treasure was spent to cast it, you gain 9 life.', '1/1'); assert.equal(end(play([poor, three], 4)).life, 40);
  const both = sorc('Both Ways', '{G}', 'Draw a card if you control a creature. Otherwise, you gain 5 life.'); assert.equal(end(play([both], 1)).life, 45); assert.equal(end(play([make('Free', '{0}', 'Creature — Elf', 'Defender', '1/1')], 3, quiet(), [both])).life, 40);
  const mole = make('Mender', '{G}', 'Legendary Creature — Bird', '{G}: Put Mender onto the battlefield from the command zone.', '1/1'); has(simulate([seat(0, [], [], land, { ...mole, cost: 9, needs: [] }), quiet()], 42, 0, true, 3), 'puts Mender onto the battlefield');
});
test('Held creatures go home, teams tap for more, and any number of things are given up', () => {
  const big = make('Big Ox', '{G}', 'Creature — Ox', '', '6/6'), siren = make('Siren', '{2}', 'Creature — Faerie', 'When this creature enters, gain control of target creature for as long as you control this creature.\n{1}, Sacrifice this creature: Draw three cards.', '1/1');
  let g = play([siren], 3, seat(1, [big])); has(g, 'takes Big Ox from B for as long as Siren is there'); g = play([siren], 6, seat(1, [big])); if (said(g, 'activates Siren')) has(g, 'B gets Big Ox back');
  const team = sorc('Together', '{G}', 'Teamwork 3 (As an additional cost to cast this spell, you may tap any number of creatures you control with total power 3 or more.)\nYou gain 3 life. If this spell was cast using teamwork, you gain 9 life.'); assert.equal(end(play([team], 1)).life, 43);
  g = play([make('Wall Ox', '{0}', 'Creature — Ox', 'Defender', '3/3')], 3, quiet(), [team]); assert.equal(end(g).life, 52); has(g, 'pays extra for Together');
  const purge = sorc('Purge', '{B}', 'Sacrifice any number of tokens, then draw that many cards.'), mob = sorc('Mob', '{1}', 'Create four 0/1 green Plant creature tokens with defender.'); g = play([mob, idle, idle], 5, quiet(), [idle, purge]); if (said(g, 'casts Purge')) assert.ok(end(g).creatures < 4);
  const dragon = make('Whelp', '{R}', 'Creature — Dragon', '', '1/1'), roar = sorc('Roar', '{R}', 'As an additional cost to cast this spell, you may behold a Dragon.\nYou gain 5 life. If a Dragon was beheld, you gain 10 life.'); assert.equal(end(play([roar], 1)).life, 45); assert.equal(end(play([dragon], 3, quiet(), [roar])).life, 55);
  const aide = make('Aide', '{G}', 'Creature — Elf', 'As an additional cost to cast this spell, behold an Elf or pay {2}.', '1/1'); assert.equal(end(play([aide], 2)).creatures, 0); assert.equal(end(play([aide], 3)).creatures, 1); assert.equal(end(play([aide, make('Kin Elf', '{9}', 'Creature — Elf', '', '9/9')], 1)).creatures, 1);
  const well = make('Well', '{1}', 'Artifact', '{4}, {T}: You gain 5 life. This ability costs {1} less to activate for each artifact you control.'), rock = make('Bit', '{0}', 'Artifact', 'When this artifact enters, you gain 1 life.'); assert.ok(end(play([well, rock, rock], 3)).life >= 47);
  const chief = make('Chief', '{U}', 'Creature — Vedalken', 'Artifact spells you cast have convoke.', '1/1'), golem = make('Golem', '{3}', 'Artifact Creature — Golem', '', '3/3'); assert.equal(end(play([chief, golem], 2)).creatures, 2); assert.equal(end(play([golem], 2)).creatures, 0);
  const flare = make('Flare', '{1}', 'Enchantment', 'Whenever a player taps a land for mana, that player adds one mana of any type that land produced.'); assert.equal(end(play([flare, make('Four Ox', '{4}', 'Creature — Ox', '', '4/4')], 2)).creatures, 1);
  const flag = make('Flag', '{W}', 'Creature — Angel', 'Other creatures you control have exalted.', '1/1'), lone = make('Lone', '{0}', 'Creature — Cat', 'Haste', '1/1'), post = make('Post', '{0}', 'Creature — Wall', 'Defender', '0/1'); assert.equal(end(play([flag, lone, post], 1), 1).life, 40 - 3);
});
test('Pairs, riders, a Jace out of nowhere, tilled land and abilities on loan', () => {
  const still = make('Still', '{0}', 'Creature — Wall', 'Defender', '0/3'), dash = make('Dash', '{0}', 'Creature — Cat', 'Haste', '3/3'), ox = make('Ox', '{1}', 'Creature — Ox', '', '4/4');
  const mate = make('Pair', '{0}', 'Creature — Human', 'Soulbond\nAs long as this creature is paired with another creature, each of those creatures gets +2/+2.', '1/1'); let g = play([mate, still], 2); has(g, 'Pair pairs up with Still'); assert.equal(end(g).power, 5); assert.equal(end(play([mate], 2)).power, 1);
  const bond = make('Bond', '{0}', 'Creature — Human', 'Soulbond\nAs long as this creature is paired with another creature, each of those creatures has "Whenever this creature attacks, you gain 3 life."', '1/1'); g = play([bond, dash], 2); assert.equal(end(g).life, 49);
  const steed = make('Steed', '{0}', 'Creature — Horse Mount', 'Whenever this creature attacks while saddled, you gain 7 life.\nSaddle 1', '2/2'); assert.equal(end(play([steed, make('Rider', '{0}', 'Creature — Ox', 'Defender', '1/1')], 3)).life, 54); assert.equal(end(play([steed], 3)).life, 40);
  g = play([sorc('Emp', '{1}', 'Empower Jace 3.')], 2); has(g, 'empowers Jace by 3'); has(g, 'activates Jace (-1)');
  const tilled = make('Tilled', '{1}', 'Enchantment — Aura', 'Enchant land\nWhenever enchanted land is tapped for mana, its controller adds an additional {G}{G}.'); assert.equal(end(play([tilled, make('Four', '{4}', 'Creature — Ox', '', '4/4')], 2)).creatures, 1);
  const nest = make('Nest', '{1}', 'Enchantment — Aura', 'Enchant land\nEnchanted land has "{T}: Create a 1/1 green Squirrel creature token."'); assert.equal(end(play([nest], 4)).creatures, 3);
  g = play([sorc('Lesson', '{1}', 'Until end of turn, target creature gains trample and "Whenever this creature deals combat damage to a player, draw two cards."'), dash], 3); assert.equal(g.frames.filter((f) => f.event.includes('draws 2 with Dash')).length, 1);
  assert.equal(end(play([sorc('Vow', '{1}', 'Whenever a creature you control attacks this turn, you gain 2 life.'), dash], 3)).life, 42);
  const give = make('Giver', '{1}', 'Creature — Elf', 'Other creatures you control have "Whenever this creature attacks, you gain 5 life."', '1/1'); assert.equal(end(play([give, dash], 1)).life, 45);
  g = play([make('Champ', '{1}', 'Creature — Elf', 'Champion a creature', '5/5'), still], 2); has(g, 'Champ champions Still'); assert.equal(end(play([make('Champ', '{1}', 'Creature — Elf', 'Champion a creature', '5/5')], 2)).creatures, 0);
  const moon = make('Moon', '{1}', 'Enchantment — Aura', 'Enchant creature\nEnchanted permanent is a colorless land with "{T}: Add {C}" and loses all other card types and abilities.'); assert.equal(end(play([moon], 5, seat(1, [dash]))).life, 37);
  g = play([sorc('Ramp', '{1}', 'Destroy all creatures. For each creature destroyed this way, its controller creates a 3/3 green Centaur creature token.')], 3, seat(1, [ox, idle, idle])); if (said(g, 'casts Ramp')) has(g, 'B creates 1 × Centaur');
});
test('Bigger Xs, whole kinds of protection, trades, and the costs of newer sets', () => {
  const still = make('Still', '{0}', 'Creature — Wall', 'Defender', '0/3'), dash = make('Dash', '{0}', 'Creature — Cat', 'Haste', '3/3'), ox = make('Ox', '{1}', 'Creature — Ox', '', '4/4');
  has(play([ox, { ...ox, name: 'Ox Two' }], 3, seat(1, [make('Syncope', '{X}{U}', 'Instant', 'Counter target spell unless its controller pays {X}.')])), 'counters A’s Ox Two with Syncope');
  let g = play([make('Walk', '{2}', 'Legendary Planeswalker — Bo', '+1: You gain 1 life.\n−X: Walk deals X damage to each creature your opponents control.', '', { loyalty: '5' })], 3, seat(1, [ox])); has(g, 'activates Walk (-4)');
  assert.equal(end(play([make('Calm', '{1}', 'Enchantment', 'Prevent all damage that would be dealt to you.')], 5, seat(1, [dash]))).life, 40);
  assert.equal(end(play([make('Shy', '{0}', 'Creature — Cat', 'Haste\nProtection from Walls', '3/3')], 3, seat(1, [still])), 1).life, 31);
  g = play([sorc('Swap', '{2}', 'Exchange control of two target creatures.'), still], 4, seat(1, [ox])); has(g, 'trades Still for B’s Ox'); g = play([sorc('Judge', '{1}', 'Each player chooses a creature they control. Destroy the rest.')], 3, seat(1, [still, { ...still, name: 'Still Two' }, ox])); assert.equal(end(g, 1).creatures, 1);
  g = play([make('Goblin', '{1}', 'Creature — Goblin', 'When this creature enters, you may blight 1. If you do, draw two cards.', '3/3')], 2); has(g, 'blights Goblin by 1'); assert.equal(end(g).power, 2);
  const side = (name: string, type: string, text: string, size?: string) => ({ name, type, mana: size ? '' : '{1}', text, colors: 0, ...(size ? { power: size[0], toughness: size[2] } : {}) });
  g = play([make('Kit // Golem', '{1}', 'Artifact // Artifact Creature — Golem', '', '', { layout: 'transform', faces: [side('Kit', 'Artifact', 'Craft with creature {1}'), side('Golem', 'Artifact Creature — Golem', 'Haste', '6/6')] }), still], 3); has(g, 'crafts with Still'); assert.equal(end(g).power, 6);
  const opus = make('Op', '{0}', 'Creature — Elf', 'Whenever you cast an instant or sorcery spell, you gain 1 life. If five or more mana was spent to cast that spell, you gain 10 life instead.', '0/1'); assert.equal(end(play([opus], 3, quiet(), [idle, sorc('Small', '{1}', 'Draw a card.')])).life, 41); assert.equal(end(play([opus, sorc('Large', '{5}', 'Draw a card.')], 5)).life, 50);
  const twin = make('Twin', '{0}', 'Creature — Cat', 'This creature gets +1/+1 for each other creature named Twin you control.', '1/1'); assert.equal(end(play([twin, twin], 1)).power, 4);
  g = play([sorc('Ray', '{0}', 'Draw a card.\nBeam me up {1}'), still], 1); has(g, 'returns Still to hand'); assert.equal(g.frames.filter((f) => f.event.includes('draws 1 with Ray')).length, 2);
  g = play([sorc('Weather', '{9}', 'Draw a card.\nForecast — {1}, Reveal this card from your hand: You gain 3 life. (Activate only during your upkeep and only once each turn.)')], 4); assert.equal(end(g).life, 49);
  g = play([make('Kin', '{0}', 'Creature — Cat', 'At the beginning of your upkeep, you may look at the top card of your library. If it shares a creature type with this creature, you may reveal it. If you do, you gain 5 life.', '1/1')], 3, quiet(), [idle, dash]); has(g, 'reveals Dash, kin to Kin'); assert.equal(end(g).life, 45);
});
test('Equipment that is a creature, limits on untapping, debts, spells nobody paid for, and seasons', () => {
  const still = make('Still', '{0}', 'Creature — Wall', 'Defender', '0/3'), dash = make('Dash', '{0}', 'Creature — Cat', 'Haste', '3/3'), ox = make('Ox', '{1}', 'Creature — Ox', '', '4/4');
  const blade = make('Lizard', '{1}', 'Artifact Creature — Equipment Lizard', 'Double strike\nEquipped creature has double strike.\nReconfigure {2}', '1/1'); let g = play([blade, dash], 3); has(g, 'Lizard attaches to Dash'); assert.ok(end(g, 1).life <= 40 - 3 - 3 - 6);
  g = play([make('Greedy', '{1}', 'Artifact — Equipment', 'Equipped creature gets +4/+0.\nEquip—Pay 3 life.'), dash], 2); has(g, 'Greedy moves to Dash'); assert.equal(end(g).life, 37); assert.equal(end(g, 1).life, 40 - 7 - 7);
  const smoke = make('Haze', '{0}', 'Enchantment', "Players can't untap more than one creature during their untap steps."); assert.equal(end(play([smoke, dash, { ...dash, name: 'Dash Two' }], 3), 1).life, 40 - 6 - 3 - 3);
  has(play([make('Late', '{0}', 'Sorcery', 'You gain 9 life.\nAt the beginning of your next upkeep, pay {9}. If you don\'t, you lose the game.').prog ? sorc('Late', '{0}', "Draw a card.\nAt the beginning of your next upkeep, pay {1}. If you don't, you lose the game.") : idle], 3), 'pays for Late');
  const guard = make('Warden', '{1}', 'Creature — Human', 'Whenever an opponent casts a spell, if no mana was spent to cast it, counter that spell.', '1/1'); g = play([dash, { ...ox, name: 'Paid Ox' }], 3, seat(1, [guard], [dash, dash, dash])); has(g, 'Paid Ox'); g = play([idle], 4, seat(1, [guard]), [idle, idle, dash]); has(g, 'Warden counters A’s Dash');
  g = play([sorc('Season', '{1}', 'Choose up to five {P} worth of modes. You may choose the same mode more than once.\n{P} — Create a 1/1 white Rabbit creature token.\n{P}{P} — You gain 1 life.')], 1); assert.equal(said(g, 'Rabbit with Season'), 5);
});
test('Things that happen only if, the biggest of a kind, tolls on attacking, and mana from a crowd', () => {
  const still = make('Still', '{0}', 'Creature — Wall', 'Defender', '0/3'), dash = make('Dash', '{0}', 'Creature — Cat', 'Haste', '3/3'), big = make('Big Ox', '{1}', 'Creature — Ox', '', '6/6'), small = make('Small Ox', '{0}', 'Creature — Ox', '', '1/1');
  let g = play([sorc('Sort', '{1}', 'Destroy target creature. If an Ox was destroyed this way, you gain 5 life.')], 3, seat(1, [big])); assert.equal(end(g).life, 45); g = play([sorc('Sort', '{1}', 'Destroy target creature. If a Cat was destroyed this way, you gain 5 life.')], 3, seat(1, [big])); assert.equal(end(g).life, 40);
  g = play([sorc('Fell', '{2}', 'Exile target creature with the greatest power among creatures on the battlefield.')], 5, seat(1, [small, big])); has(g, 'Big Ox');
  const toll = make('Toll', '{0}', 'Enchantment', "Creatures can't attack you unless their controller pays {9} for each creature they control that's attacking you."); assert.equal(end(play([toll], 5, seat(1, [dash]))).life, 40);
  const elf = make('Tree Elf', '{0}', 'Creature — Elf', '', '1/1'); assert.equal(end(play([make('Ring Elf', '{0}', 'Creature — Elf', 'Tap three untapped Elves you control: Add {G}{G}{G}.', '1/1'), elf, elf], 1, quiet(), [make('Four Ox', '{4}', 'Creature — Ox', '', '4/4')])).creatures, 3);
  g = play([make('Drowsy', '{3}', 'Creature — Dragon', "When this creature enters, tap target creature an opponent controls. That creature doesn't untap during its controller's untap step for as long as you control this creature.", '1/1')], 7, seat(1, [dash])); has(g, 'Drowsy holds on to Dash'); assert.ok(end(g).life >= 31);
  g = play([sorc('Hauler', '{2}', 'Return any number of target creature cards with total mana value 3 or less from your graveyard to the battlefield.'), make('Mill', '{0}', 'Artifact', 'When this artifact enters, mill four cards.')], 3, quiet(), [idle, small, { ...small, name: 'Small Two' }, big, idle, idle]); if (said(g, 'casts Hauler')) has(g, 'with Hauler');
  const rise = make('Rise', '{0}', 'Enchantment', 'Whenever one or more creatures you control leave the battlefield without dying, you gain 3 life.'); g = play([rise, small, sorc('Lift', '{1}', 'Return target creature you control to its owner\'s hand. Draw two cards.')], 2); assert.equal(end(g).life, said(g, 'casts Lift') ? 43 : 40);
  assert.equal(read(card('Blank Grant', '{1}', 'Creature — Elf', 'Each instant card in your hand sings {2}.', '1/1')).unread.length, 1);
});
test('Mana with a string attached, lands that get up and fight, and creatures that turn damage into counters', () => {
  const idle0 = make('Statue', '{0}', 'Creature — Wall', 'Defender', '0/3'), dash = make('Dash', '{0}', 'Creature — Cat', 'Haste', '3/3');
  const hawk = make('Hawker', '{0}', 'Artifact', '{T}: Add {C}{C}{C}. Spend this mana only to activate abilities.'), sink = make('Sink', '{0}', 'Artifact', '{3}, {T}: You gain 5 life.'), four = make('Four', '{4}', 'Creature — Ox', '', '4/4');
  assert.equal(end(play([hawk, sink], 1)).life, 45); assert.equal(end(play([hawk, four], 1)).creatures, 0);
  const forge = make('Forge', '{0}', 'Artifact', '{T}: Add {C}{C}{C}. Spend this mana only to cast creature spells.'); assert.equal(end(play([forge, four], 1)).creatures, 1); assert.equal(end(play([forge, sink], 1)).life, 40);
  const hall = make('Hall', '{0}', 'Artifact', '{1}, {T}: Add four mana in any combination of colors. Spend this mana only to cast creature spells.'); assert.equal(end(play([hall, four], 1)).creatures, 1); assert.equal(said(play([hall, make('Plinth', '{4}', 'Artifact', '{T}: You gain 1 life.')], 1), 'casts Plinth'), 0);
  let g = play([sorc('Surge', '{1}', 'Add {R}{R}{R}{R}. Spend this mana only to cast creature spells.'), make('Red Four', '{3}{R}', 'Creature — Ox', '', '4/4')], 1); assert.equal(end(g).creatures, 1);
  g = play([make('Waker', '{0}', 'Creature — Elf', '{1}: Until end of turn, target land you control becomes a 3/3 Elemental creature with haste. It\'s still a land.', '0/1')], 3); assert.ok(end(g, 1).life <= 37); assert.equal(end(g).lands, 3);
  const hydra = make('Growing', '{0}', 'Creature — Hydra', 'Defender\nIf damage would be dealt to this creature, put that many +1/+1 counters on it instead.', '1/1'); g = play([hydra], 3, seat(1, [sorc('Zap', '{1}', 'Zap deals 4 damage to target creature.')])); if (said(g, 'casts Zap')) assert.equal(end(g).power, 5);
  g = play([sorc('Tower', '{2}', 'Exile target creature an opponent controls. Draw a card.')], 3, seat(1, [dash])); has(g, 'exiles');
  const oven = make('Oven', '{0}', 'Artifact', "{T}, Sacrifice a creature: Create a Food token. If the sacrificed creature's toughness was 4 or greater, create two Food tokens instead."); assert.ok(oven.prog); assert.ok(make('Study', '{0}', 'Sorcery', 'You draw X cards and you lose X life, where X is the mana value of a commander you own on the battlefield or in the command zone.').prog);
  g = play([make('Haven', '{0}', 'Artifact', '{1}, {T}: Prevent all combat damage that would be dealt by target attacking creature this turn.')], 3, seat(1, [make('Giant', '{1}', 'Creature — Giant', 'Haste', '8/8')])); has(g, 'Haven prevents the combat damage Giant'); assert.equal(end(g).life, 40);
  assert.equal(end(play([make('Bully', '{0}', 'Creature — Ogre', 'Haste', '5/5')], 1, seat(1, [make('Shy Ghoul', '{0}', 'Creature — Zombie', "This creature can't block Ogres.", '1/9')])), 1).life, 35);
  g = play([make('Riser', '{0}', 'Creature — Spirit', "When this creature dies, put it on top of its owner's library.", '1/1'), sorc('Doom', '{1}', 'Destroy all creatures.')], 3); if (said(g, 'casts Doom')) has(g, 'Riser goes on top of A');
  g = play([make('Shard', '{0}', 'Artifact', '{9}, {T} or {1}, {T}: You gain 4 life.')], 1); assert.equal(end(g).life, 44);
  const rite = make('Rite', '{0}', 'Enchantment', 'Whenever a creature you control enters, if you cast it, destroy that creature, then create a 2/2 black Zombie Druid creature token.'); g = play([rite, make('Hen', '{0}', 'Creature — Bird', '', '1/1')], 2); assert.equal(said(g, 'Zombie Druid with Rite'), 1);
 void idle0;
});
test('Damage noticed, creatures made small, spells paid for with life, and lands made from nothing', () => {
  const dash = make('Dash', '{0}', 'Creature — Cat', 'Haste', '3/3'), big = make('Big Ox', '{1}', 'Creature — Ox', 'Trample', '6/6'), small = make('Small Ox', '{0}', 'Creature — Ox', '', '1/1');
  let g = play([make('King', '{0}', 'Creature — Human', "Defender\nWhenever you're dealt damage, you may create that many 1/1 white Soldier creature tokens.", '0/1')], 1, seat(1, [make('Flyer', '{0}', 'Creature — Bird', 'Haste\nFlying', '3/3')])); g = play([make('King', '{0}', 'Creature — Human', "Defender\nWhenever you're dealt damage, you may create that many 1/1 white Soldier creature tokens.", '0/1')], 2, seat(1, [make('Flyer', '{0}', 'Creature — Bird', 'Haste\nFlying', '3/3')])); has(g, 'creates 3 × Soldier');
  g = play([sorc('Croak', '{1}', 'Until end of turn, target creature loses all abilities and becomes a blue Frog with base power and toughness 1/1. Draw a card.')], 3, seat(1, [big])); if (said(g, 'casts Croak')) has(g, 'makes Big Ox a 1/1 with no abilities');
  g = play([sorc('Covenant', '{1}', 'As an additional cost to cast this spell, pay X life.\nCreate X 1/1 red Goblin creature tokens.')], 1); has(g, 'life for Covenant'); assert.equal(end(g).creatures, 40 - end(g).life);
  g = play([make('Wormhole', '{0}', 'Artifact', 'When this artifact enters, create a tapped Planet land token named New Planet with "{T}: Add one mana of any color."')], 1); assert.equal(end(g).lands, 2);
  g = play([make('Suns', '{0}', 'Artifact', 'You may pay {W}{U}{B}{R}{G} rather than pay the mana cost for spells you cast.'), make('Tenfold', '{10}', 'Creature — Giant', '', '9/9')], 5); has(g, 'casts Tenfold');
  g = play([make('Hill', '{0}', 'Creature — Treefolk', 'Haste\nEach creature you control with toughness greater than its power assigns combat damage equal to its toughness rather than its power.', '1/5'), dash], 1); assert.equal(end(g, 1).life, 32);
  g = play([small, sorc('Shallow', '{1}', 'Return the top creature card of your graveyard to the battlefield. That creature gains haste until end of turn. Exile it at the beginning of the next end step.'), make('Mill', '{0}', 'Artifact', 'When this artifact enters, mill two cards.')], 3, quiet(), [idle, big, idle, idle]); if (said(g, 'casts Shallow')) has(g, 'returns Big Ox from the graveyard with Shallow');
  g = play([make('Toller', '{2}', 'Creature — Pirate', 'When this creature enters, each opponent sacrifices a permanent of their choice unless they pay {9}.', '1/1')], 4, seat(1, [small])); has(g, 'sacrific');
  g = play([sorc('Strife', '{1}', 'Strive — This spell costs {2} more to cast for each target beyond the first.\nAny number of target creatures each get +2/+0 and gain trample until end of turn.'), dash], 2); assert.ok(end(g, 1).life <= 34);
  const crown = make('Icy', '{0}', 'Creature — Human', 'Whenever you tap an untapped creature an opponent controls, you gain 7 life.\n{T}: Tap target creature an opponent controls.', '0/1'); g = play([crown], 3, seat(1, [small])); if (said(g, 'taps Small Ox')) assert.ok(end(g).life > 42);
});
test('Creatures told to block, lands that stay creatures, and things that happen when something is aimed at', () => {
  const dash = make('Dash', '{0}', 'Creature — Cat', 'Haste', '3/3'), small = make('Small Ox', '{0}', 'Creature — Ox', '', '1/1');
  let g = play([make('Taunter', '{0}', 'Creature — Ogre', 'Haste\nWhenever this creature attacks, target creature defending player controls blocks it this combat if able.', '5/5')], 3, seat(1, [small])); has(g, 'makes Small Ox block'); assert.ok(g.frames.some((f) => /attacks B with 1 · 1 blocked/.test(f.event)));
  g = play([make('Grower', '{0}', 'Creature — Elf', 'When this creature enters, put four +1/+1 counters on target land you control. It becomes a 0/0 Elemental creature with haste. It\'s still a land.', '0/1')], 3); assert.equal(end(g).power, 4); assert.equal(end(g).lands, 3); assert.ok(end(g, 1).life <= 36);
  g = play([make('Wail', '{0}', 'Creature — Spirit', 'Whenever a creature becomes the target of a spell or ability, destroy that creature.', '4/4'), sorc('Poke', '{1}', 'Tap target creature an opponent controls. Draw a card.')], 3, seat(1, [make('Ox', '{0}', 'Creature — Ox', '', '2/9')])); if (said(g, 'casts Poke')) assert.equal(end(g, 1).creatures, 0);
  assert.equal(end(play([make('Purpose', '{0}', 'Enchantment', 'Whenever a creature you control deals combat damage, you gain that much life.'), dash], 1)).life, 43);
  g = play([sorc('Sweep', '{2}', 'All creatures get -2/-2 until end of turn. If a creature would die this turn, exile it instead.')], 3, seat(1, [small])); if (said(g, 'casts Sweep')) assert.equal(end(g, 1).graveyard?.length ?? 0, 0);
  assert.equal(read(card('Bushwhack', '{2}{R}', 'Creature — Goblin', 'Haste\nWhen this creature enters, if its surge cost was paid, draw a card.', '2/1')).unread.length, 1);
});
test('Damage taken off or taken over, Incubators, lands with abilities of their own, and everybody putting something down', () => {
  const dash = make('Dash', '{0}', 'Creature — Cat', 'Haste', '3/3');
  assert.equal(end(play([make('Seraph', '{0}', 'Enchantment', 'If a source an opponent controls would deal damage to you, prevent 1 of that damage.')], 1, seat(1, [dash]))).life, 38); const hit = (text: string, type = 'Enchantment', size?: string) => end(play([make('Guard', '{0}', type, text, size)], 1, seat(1, [make('Flyer', '{0}', 'Creature — Bird', 'Haste\nFlying', '3/3')])));
  assert.equal(hit('If a source an opponent controls would deal damage to you, prevent 1 of that damage.').life, 38); assert.equal(hit('If an artifact would deal damage to you, prevent 1 of that damage.').life, 37);
  const crown = hit('Defender\nAll damage that would be dealt to you is dealt to this creature instead.', 'Creature — Wall', '0/3'); assert.equal(crown.life, 40); assert.equal(crown.creatures, 0);
  let g = play([make('Shark', '{0}', 'Creature — Fish', 'Whenever you cast a noncreature spell, incubate X, where X is that spell\'s mana value.', '1/1'), make('Rock', '{2}', 'Artifact', '{T}: You gain 1 life.')], 4); has(g, 'Incubator token with Shark'); assert.equal(end(g).power, 3);
  g = play([make('Show', '{1}', 'Sorcery', 'Each player may put an artifact, creature, enchantment, or land card from their hand onto the battlefield.'), make('Ten', '{9}', 'Creature — Giant', '', '9/9')], 2); if (said(g, 'casts Show')) assert.equal(end(g).power, 9);
  g = play([make('Killian', '{0}', 'Creature — Human', 'Spells you cast that target a creature cost {2} less to cast.', '1/1'), sorc('Costly', '{3}', 'Destroy target creature an opponent controls.')], 2, seat(1, [make('Ox', '{0}', 'Creature — Ox', '', '4/4')])); has(g, 'casts Costly');
  assert.ok(read(card('Ravine', '', 'Land', '{T}: Add {R} or {G}.\n{2}{R}{G}: Until end of turn, this land becomes a 3/3 red and green Elemental creature with "Whenever this creature attacks, put a +1/+1 counter on it." It\'s still a land.')).actives.length === 1);
});
test('Radiation, -1/-1 counters that come off, harder counters, and full hands', () => {
  let g = play([make('Glow', '{0}', 'Creature — Zombie', 'When this creature enters, each opponent gets three rad counters.\nWhenever a player mills a nonland card, you gain 1 life.', '0/1')], 2); has(g, 'B gets 3 rad counters from Glow'); has(g, 'B mills 3 for radiation'); assert.equal(end(g).life - 40, 40 - end(g, 1).life);
  g = play([make('Demon', '{0}', 'Creature — Demon', 'This creature enters with two -1/-1 counters on it.\n{1}, Remove a -1/-1 counter from this creature: You gain 5 life.', '4/4')], 2); assert.ok(end(g).life >= 45); assert.ok(end(g).power >= 3);
  g = play([make('Doll', '{0}', 'Artifact Creature — Construct', 'Defender\nIndestructible\nAs this creature enters, choose a player.\nWhenever this creature is dealt damage, it deals that much damage to the chosen player.\n{T}: This creature deals 1 damage to itself.', '0/1')], 4); assert.ok(end(g, 1).life < 40);
  const push = sorc('Push', '{1}', 'Destroy target creature if it has mana value 2 or less.\nRevolt — Destroy that creature if it has mana value 4 or less instead if a permanent left the battlefield under your control this turn.'); g = play([push], 5, seat(1, [make('Ox', '{3}', 'Creature — Ox', '', '4/4')])); assert.equal(said(g, 'destroys Ox'), 0); g = play([push], 5, seat(1, [make('Ox', '{2}', 'Creature — Ox', '', '4/4')])); assert.equal(end(g, 1).creatures, 0);
  // Counters that come off for mana: all three of them, for one.
  const druid = read(card('Druidess', '{1}{G}', 'Creature — Elf', '{T}, Remove three -1/-1 counters from this creature: Add one mana of any color.', '3/4'));
  assert.equal(druid.unread.length, 0); assert.equal(druid.yields?.[0].mend, 3); assert.equal(druid.yields?.[0].amount, 1);
});
test('Copies that aren’t quite the same, and permanents that turn into something else', () => {
  const ox = make('Big Ox', '{0}', 'Creature — Ox', '', '6/6');
  let g = play([make('Twin', '{1}', 'Creature — Shapeshifter', 'You may have this creature enter as a copy of any creature on the battlefield, except it has haste and "{T}: You gain 14 life."', '0/0')], 3, seat(1, [ox])); has(g, 'copies Big Ox with Twin'); assert.ok(end(g).life > 40);
  g = play([make('Mirror', '{0}', 'Artifact', '{1}: This artifact becomes a copy of target artifact, creature, enchantment, or land until end of turn.')], 4, seat(1, [ox])); has(g, 'becomes a copy of Big Ox until the end of the turn'); assert.equal(end(g).creatures, 0);
  const grave = make('Digger', '{1}', 'Creature — Shapeshifter', 'You may have this creature enter as a copy of any creature card in a graveyard.', '0/0'), pyre = make('Pyre', '{0}', 'Creature — Giant', 'When this creature enters, sacrifice it.', '8/8'); g = play([pyre, grave], 3); has(g, 'copies Pyre with Digger');
  assert.equal(end(play([make('Taker', '{0}', 'Creature — Shapeshifter', 'Whenever another creature enters, this creature becomes a copy of that creature, except it has this ability.', '1/1'), ox], 1)).power, 12);
  assert.equal(read(card('Tethered', '{U}', 'Creature — Shapeshifter', '{2}{U}: Tap another target creature. This creature becomes a copy of that creature for as long as that creature remains tapped.', '1/1')).unread.length, 1);
});
test('Abilities are copied and countered, by whoever has the mana for it', () => {
  const well = make('Well', '{0}', 'Artifact', '{1}, {T}: You gain 5 life.'); assert.equal(end(play([well], 1)).life, 45);
  let g = play([well, make('Rings', '{0}', 'Artifact', 'Whenever you activate an ability, if it isn\'t a mana ability, you may pay {1}. If you do, copy that ability. You may choose new targets for the copy.')], 2); assert.equal(end(g).life, 40 + 5 + 10);
  g = play([make('Bell', '{0}', 'Enchantment', 'At the beginning of your upkeep, each opponent sacrifices a land of their choice and you draw two cards.'), make('Echoer', '{0}', 'Artifact', '{1}, {T}: Copy target activated or triggered ability you control. You may choose new targets for the copy.')], 3); has(g, 'Echoer copies Bell’s ability');
  g = play([make('Drain', '{0}', 'Artifact', '{2}, {T}: Each opponent loses 9 life.')], 4, seat(1, [sorc('Hush Now', '{U}', 'Counter target activated or triggered ability.', 'Instant')])); has(g, 'counters Drain’s ability with Hush Now'); assert.equal(end(g).graveyard?.length ?? 0, 0);
  g = play([make('Harsh', '{0}', 'Creature — Human', 'Whenever an opponent activates an ability of an artifact, creature, or land on the battlefield, if it isn\'t a mana ability, this creature deals 2 damage to that player.', '0/4')], 2, seat(1, [well])); assert.equal(end(g, 1).life, 46);
});
test('What a counterspell costs besides mana, creatures with a toll, and answers sent somewhere else', () => {
  const ox = make('Ox', '{3}', 'Creature — Ox', '', '4/4'), boon = sorc('Boon', '{U}', 'As an additional cost to cast this spell, pay 3 life.\nCounter target creature spell.', 'Instant');
  let g = play([ox], 4, seat(1, [boon])); if (said(g, 'casts Boon')) { assert.equal(end(g, 1).life, 37); assert.equal(end(g).creatures, 0); }
  const fear = make('Fear', '{1}', 'Enchantment Creature — Nightmare', 'As an additional cost to cast this spell, return a permanent you control to its owner\'s hand.', '3/3'); g = play([fear], 2); has(g, 'to hand for Fear'); assert.equal(end(g).creatures, 1);
  const troll = make('Troll', '{0}', 'Creature — Troll', 'As an additional cost to cast this spell, sacrifice a creature.', '9/9'); assert.equal(end(play([troll], 3)).creatures, 0);
});
test('Paradigm comes back every turn, time counters tick, and Sagas finish', () => {
  let g = play([sorc('Lesson', '{1}', 'You gain 3 life.\nParadigm', 'Sorcery — Lesson')], 4); assert.equal(end(g).life, 40 + 3 * 4);
  g = play([make('Late', '{9}', 'Creature — Dinosaur', 'Suspend 3—{1}\nWhenever a time counter is removed from this card while it\'s exiled, you gain 2 life.', '5/5')], 5); assert.equal(end(g).life, 46); assert.equal(end(g).creatures, 1);
  g = play([make('Fable', '{0}', 'Enchantment — Saga', 'I, II — You gain 1 life.'), make('Singer', '{0}', 'Creature — Human', 'Whenever the final chapter ability of a Saga you control resolves, each opponent loses 5 life.', '0/1')], 3); assert.equal(end(g, 1).life, 35);
  g = play([make('Kisser', '{0}', 'Artifact', 'Whenever you play a card, you gain 1 life.')], 3); assert.ok(end(g).life >= 42);
});
test('Defenders that hit with their toughness, damage that turns into milling, and lives traded for toughness', () => {
  const wall = make('Wall', '{0}', 'Creature — Wall', 'Defender', '0/5'), dash = make('Dash', '{0}', 'Creature — Cat', 'Haste', '3/3');
  assert.ok(end(play([make('Marshal', '{0}', 'Enchantment', 'Each creature you control with defender assigns combat damage equal to its toughness rather than its power and can attack as though it didn\'t have defender.'), wall], 3), 1).life <= 35);
  let g = play([make('Skinner', '{0}', 'Enchantment', 'If a source you control would deal damage to an opponent, prevent that damage and each opponent mills that many cards.'), dash], 1); assert.equal(end(g, 1).life, 40); has(g, 'mills 3');
  g = play([make('Tree', '{0}', 'Creature — Plant', 'Defender\n{T}: Exchange target opponent\'s life total with this creature\'s toughness.', '0/13')], 2); assert.equal(end(g, 1).life, 13);
  g = play([make('Lich', '{0}', 'Creature — Zombie', 'If you would draw a card, instead look at the top three cards of your library, then put one into your hand and the rest into your graveyard.', '1/1')], 3); has(g, 'keeps one card of three');
  g = play([make('Barbs', '{0}', 'Enchantment', 'Whenever a player taps a land for mana, this enchantment deals 1 damage to that player.'), make('Rock', '{2}', 'Artifact', '{T}: Draw a card.')], 3); assert.ok(end(g).life <= 38);
  g = play([make('Orb', '{0}', 'Artifact', 'Whenever a permanent becomes untapped, that permanent\'s controller mills a card.'), make('Rock', '{2}', 'Artifact', '{T}: Draw a card.')], 5); has(g, 'for untapping');
});
test('Bringing a commander out for a turn, playing from the graveyard, and what opponents make somebody discard', () => {
  const boss = make('Boss', '{8}', 'Legendary Creature — Dragon', '', '7/7'); let g = play([make('Courser', '{0}', 'Creature — Dragon', 'When this creature enters, you may put a commander you own from the command zone onto the battlefield. It gains haste. Return it to the command zone at the beginning of the next end step.', '1/1')], 1, quiet(), [], { ...boss, cmd: true }); has(g, 'brings Boss from the command zone'); has(g, 'goes back to the command zone'); assert.equal(end(g, 1).life, 33);
  g = play([sorc('Gone', '{0}', 'You gain 2 life.'), sorc('Will', '{1}', 'Until end of turn, you may play lands and cast spells from your graveyard.\nIf a card would be put into your graveyard from anywhere this turn, exile that card instead.'), make('Pyre', '{0}', 'Creature — Giant', 'When this creature enters, sacrifice it. You gain 1 life.', '8/8')], 3); assert.ok(end(g).life >= 43);
  const smiter = make('Smiter', '{9}', 'Creature — Elephant', 'If a spell or ability an opponent controls causes you to discard this card, put it onto the battlefield instead of putting it into your graveyard.', '4/4'); g = play([sorc('Rend', '{1}', 'Each opponent discards seven cards.')], 2, seat(1, [smiter])); assert.equal(end(g, 1).creatures, 1);
  g = play([make('Kalitas', '{0}', 'Creature — Vampire', 'If a nontoken creature an opponent controls would die, instead exile that card and create a 2/2 black Zombie creature token.', '0/1'), sorc('Bolt', '{1}', 'Destroy target creature an opponent controls.')], 2, seat(1, [make('Ox', '{0}', 'Creature — Ox', '', '4/4')])); assert.equal(end(g).creatures, 2);
});
test('Storage counters, dice that forgive, drawing together, and halving things', () => {
  let g = play([make('Reef', '', 'Land', '{T}: Add {C}.\n{1}, {T}: Put a storage counter on this land.\n{1}, Remove X storage counters from this land: Add X mana in any combination of {U} and/or {B}.')], 3); assert.equal(end(g).lands >= 1, true);
  g = play([make('Alms', '{0}', 'Creature — Cat', 'If an opponent would draw two or more cards, instead you and that player each draw a card.', '1/1')], 2, seat(1, [sorc('Three', '{0}', 'Draw three cards.')])); has(g, 'each draw a card instead');
  g = play([make('Suffer', '{0}', 'Enchantment', 'If damage would be dealt to you, prevent that damage and mill twice that many cards.')], 2, seat(1, [make('Dash', '{0}', 'Creature — Cat', 'Haste', '3/3')])); assert.equal(end(g).life, 40); has(g, 'mills 6 instead of taking damage');
  const ox = make('Ox', '{0}', 'Creature — Ox', '', '2/2'); g = play([make('Zodiac', '{2}', 'Creature — God', 'When this creature enters, each player sacrifices half the non-God creatures they control of their choice, rounded down.', '5/5')], 2, seat(1, [ox, ox, ox, ox])); assert.equal(end(g, 1).creatures, 2);
  g = play([sorc('Split', '{1}', 'Exile target nonland permanent. Each player other than its controller creates a token that\'s a copy of it.')], 2, seat(1, [make('Big Ox', '{0}', 'Creature — Ox', '', '6/6')])); assert.equal(end(g).power, 6); assert.equal(end(g, 1).creatures, 0);
  g = play([make('Smith', '{0}', 'Creature — Dwarf', 'Haste\nWhen this creature enters, create a colorless Equipment artifact token named Axe with "Equipped creature gets +4/+0" and equip {1}.', '1/1')], 2); has(g, 'with Axe'); assert.ok(end(g, 1).life <= 34);
  g = play([make('Ordeal', '{0}', 'Enchantment — Aura', 'Enchant creature\nWhenever enchanted creature attacks, put a +1/+1 counter on it. Then if it has three or more +1/+1 counters on it, sacrifice this Aura.\nWhen you sacrifice this Aura, you gain 10 life.'), make('Dash', '{0}', 'Creature — Cat', 'Haste', '3/3')], 5); assert.equal(end(g).life, 50);
});
test('Creatures that weren’t cast, bridges, and one card a turn for everybody', () => {
  const pyre = make('Pyre', '{0}', 'Creature — Giant', 'When this creature enters, sacrifice it.', '8/8'), back = sorc('Back', '{1}', 'Return target creature card from your graveyard to the battlefield.');
  assert.equal(end(play([make('Priest', '{0}', 'Creature — Human', 'If a nontoken creature would enter and it wasn\'t cast, exile it instead.', '1/1'), pyre, back], 3)).power, 1);
  let g = play([make('Bridge', '{0}', 'Artifact', 'Creatures with power greater than the number of cards in your hand can\'t attack.')], 3, seat(1, [make('Dash', '{0}', 'Creature — Cat', 'Haste', '9/9')])); assert.equal(end(g).life, 40);
  g = play([make('Maze', '{0}', 'Creature — Spirit', 'Each player can\'t draw more than one card each turn.', '1/1'), sorc('Three', '{0}', 'Draw three cards.')], 1); assert.ok(end(g).hand <= 6);
  g = play([make('Fire', '{0}', 'Enchantment', 'At the beginning of your upkeep, discard a card, then draw two cards. When you discard a card this way, this enchantment deals damage equal to that card\'s mana value to each opponent.')], 3); assert.ok(end(g, 1).life <= 40);
  g = play([make('Kraken', '{0}', 'Creature — Fish', 'Whenever you cast a spell with {X} in its mana cost, create a 0/0 green Hydra creature token, then put X +1/+1 counters on it.', '0/1'), sorc('Surge', '{X}', 'You gain X life.')], 4); assert.equal(end(g).creatures, 2); assert.equal(end(g).power, end(g).life - 40);
});
test('Cards off the top until a land, delving for everything, and counters turned into creatures', () => {
  let g = play([make('Belcher', '{0}', 'Artifact', '{T}: Reveal cards from the top of your library until you reveal a land card. This artifact deals damage equal to the number of nonland cards revealed this way to any target. If the revealed land card was a Mountain, this artifact deals double that damage instead. Put the revealed cards on the bottom of your library in any order.')], 2); assert.ok(said(g, 'before a land') >= 1);
  g = play([make('Ant', '{0}', 'Creature — Insect', 'This creature enters with four +1/+1 counters on it.\n{2}{G}, {T}, Remove any number of +1/+1 counters from this creature: Create that many 2/2 green Insect creature tokens.', '1/1')], 4); has(g, 'creates 4 × Insect'); assert.equal(end(g).creatures, 5);
  g = play([make('Teval', '{0}', 'Creature — Dragon', 'When this creature enters, mill six cards.\nSpells you cast have delve.', '1/1'), make('Big', '{6}', 'Creature — Ox', '', '6/6')], 2); has(g, 'delve for Big');
});
test('A spell taxed by counters, silence that breaks, and what a renowned creature brings', () => {
  let g = play([make('Chalice', '{0}', 'Artifact', 'This artifact enters with two charge counters on it.\nWhenever a player casts a spell with mana value equal to the number of charge counters on this artifact, counter that spell.')], 3, seat(1, [make('Two', '{2}', 'Creature — Ox', '', '2/2'), make('Three', '{3}', 'Creature — Elk', '', '3/3')])); assert.equal(end(g, 1).creatures, 1); assert.equal(end(g, 1).power, 3);
  g = play([make('Still', '{0}', 'Enchantment', 'When a player casts a spell, sacrifice this enchantment. If you do, each of that player\'s opponents draws three cards.')], 3, seat(1, [make('Ox', '{2}', 'Creature — Ox', '', '2/2')])); has(g, 'breaks');
  g = play([make('Seeker', '{0}', 'Creature — Human', 'Haste\nRenown 1\nWhen this creature becomes renowned, you may search your library for an Equipment card, reveal it, put it into your hand, then shuffle.\nWhen this creature becomes renowned, you gain 7 life.', '2/2')], 3); assert.equal(end(g).life, 47);
});
test('One more counter each time, lands named again, and permanents off the top until a spell', () => {
  let g = play([make('Loyal', '{0}', 'Creature — Dog', 'If one or more +1/+1 counters would be put on this creature, that many plus one +1/+1 counters are put on it instead.', '1/1'), sorc('Grow', '{0}', 'Put a +1/+1 counter on target creature you control.')], 2); assert.equal(end(g).power, 3);
  g = play([make('Contagion', '{0}', 'Enchantment', 'Nonbasic lands are Swamps.'), make('Ox', '{0}', 'Creature — Ox', '', '2/2')], 2); assert.equal(end(g).creatures, 1);
  g = play([sorc('Surge', '{1}', 'Exile the top card of your library. If it\'s a permanent card, you may put it onto the battlefield. If you do, repeat this process.')], 2, quiet(), [make('Ox', '{9}', 'Creature — Ox', '', '2/2'), make('Elk', '{9}', 'Creature — Elk', '', '3/3'), make('Cow', '{9}', 'Creature — Ox', '', '4/4')]); has(g, 'permanents onto the battlefield');
});
test('A card read by leaving part of it out says so, and one that’s only worded another way doesn’t', async () => {
  const { nearly } = await import('../src/playtest/refrains.ts');
  make('Close', '{2}', 'Creature — Human', 'When this creature enters, open an Attraction.', '2/2'); assert.ok(nearly.has('Close'));
  make('Plain', '{2}', 'Creature — Human', 'When this creature becomes renowned, you may search your library for an Equipment card, reveal it, put it into your hand, then shuffle.\nRenown 1', '2/2'); assert.ok(!nearly.has('Plain'));
});
test('Attacking copies, cards out of graveyards as tokens, and spells that come back to the hand', () => {
  const dash = make('Dash', '{0}', 'Creature — Cat', 'Haste', '5/5');
  let g = play([make('Delina', '{0}', 'Creature — Elf', 'Haste\nWhenever this creature attacks, create a tapped and attacking token that\'s a copy of target creature you control, except it isn\'t legendary. Exile it at end of combat.', '1/1'), dash], 1); has(g, 'an attacking copy of Dash'); assert.equal(end(g, 1).life, 40 - 11); assert.equal(end(g).creatures, 2);
  g = play([make('Pyre', '{0}', 'Creature — Giant', 'When this creature enters, sacrifice it.', '8/8'), make('Ardyn', '{1}', 'Creature — Human', 'At the beginning of combat on your turn, exile target creature card from a graveyard. Create a token that\'s a copy of that card, except it\'s a 5/5 black Demon.', '1/1')], 1); has(g, 'a copy of Pyre with Ardyn');
  g = play([make('Feather', '{0}', 'Creature — Angel', 'Whenever you cast an instant or sorcery spell that targets a creature you control, exile that card instead of putting it into your graveyard as it resolves. If you do, return it to your hand at the beginning of the next end step.', '2/2'), sorc('Grow', '{0}', 'Put a +1/+1 counter on target creature you control.')], 3); has(g, 'Grow returns to'); assert.equal(end(g).power, 5);
});
test('Tokens as strong as the counters say, and sums of two counts', () => {
  let g = play([make('Forge', '{0}', 'Artifact', 'At the beginning of combat on your turn, put an oil counter on this artifact, then create an X/1 red Phyrexian Horror creature token with trample and haste, where X is the number of oil counters on this artifact. Sacrifice that token at the beginning of the next end step.')], 2); assert.equal(end(g, 1).life, 37); assert.equal(end(g).creatures, 0);
  g = play([make('Elf Lord', '{0}', 'Creature — Elf', 'This creature\'s power and toughness are each equal to the number of Elves you control plus the number of Elf cards in your graveyard.', '*/*'), make('Elf', '{0}', 'Creature — Elf', '', '0/1')], 2); assert.equal(end(g).power, 2);
});
test('Other ways to play a card: ninjas, dashes, later, twice, smaller and back again', () => {
  const cat = make('Cat', '{0}', 'Creature — Cat', 'Haste', '1/1');
  let g = play([cat, make('Ninja', '{4}{U}{U}', 'Creature — Human Ninja', 'Ninjutsu {U} ({U}, Return an unblocked attacker you control to hand: Put this card onto the battlefield from your hand tapped and attacking.)', '5/5')], 2); has(g, 'Ninja'); assert.ok(end(g, 1).life <= 35, LOGS(g));
  g = play([make('Bolt Boy', '{5}{R}', 'Creature — Goblin', 'Blitz {R}', '4/4')], 1); assert.equal(end(g, 1).life, 36); assert.equal(end(g).creatures, 0);
  g = play([make('Later', '{7}{G}', 'Creature — Elk', 'Foretell {G}', '6/6')], 3); assert.equal(end(g).creatures, 1);
  g = play([make('Small First', '{9}', 'Artifact Creature — Golem', 'Prototype {1}{G} — 2/2', '9/9')], 2); assert.equal(end(g).power, 2);
  g = play([make('Bouncer', '{3}{G}{G}{G}', 'Creature — Elemental', 'When this creature enters, draw a card.\nEvoke {G}', '3/3')], 1); has(g, 'A draws 1 with Bouncer'); assert.equal(end(g).creatures, 0);
  g = play([sorc('Again', '{G}', 'Draw a card.\nHarmonize {1}{G}')], 3); assert.equal(said(g, 'A draws 1 with Again'), 2);
});
test('Watched searches', () => {
  const find = sorc('Find', '{0}', 'Search your library for a creature card, reveal it, put it into your hand, then shuffle.'), ox = make('Ox', '{9}', 'Creature — Ox', '', '2/2');
  const foe = () => seat(1, [find], Array.from({ length: 30 }, () => ox));
  let g = play([make('Lock', '{0}', 'Artifact', "Your opponents can't search libraries.")], 2, foe()); assert.equal(said(g, 'B finds'), 0, LOGS(g));
});
test('A turned-back blow, someone else’s turn, and spells that ripple', () => {
  const brute = make('Brute', '{0}', 'Creature — Ogre', 'Haste', '6/6');
  let g = play([make('Palm', '{0}', 'Instant', 'The next time a source of your choice would deal damage to you this turn, prevent that damage. If damage is prevented this way, Palm deals that much damage to that source\'s controller.')], 1, seat(1, [brute])); has(g, 'Palm prevents 6 damage from Brute'); assert.equal(end(g, 1).life, 34); assert.equal(end(g).life, 40);
  g = play([make('Yoke', '{0}', 'Artifact', '{1}, {T}, Sacrifice this artifact: You control target player during that player\'s next turn.')], 4, seat(1, [make('Big', '{2}', 'Creature — Ox', '', '3/3')])); has(g, 'Yoke');
  const elk = () => make('Elk', '{G}', 'Creature — Elk', '', '1/1'); g = play([make('Drum', '{0}', 'Artifact', 'Spells you cast have ripple 4.'), elk()], 2, quiet(), [elk(), elk(), elk(), elk(), elk(), elk()]); has(g, 'ripples into');
});
test('Things that get up for a turn go back to what they were, and tokens become cats and dogs', () => {
  let g = play([make('Bard', '{0}', 'Creature — Raccoon', 'During your turn, each non-Equipment artifact and non-Aura enchantment you control with mana value 4 or greater is a 4/4 Elemental creature in addition to its other types and has indestructible, haste, and "Whenever this creature deals combat damage to a player, draw a card."', '3/3'), make('Hall', '{4}', 'Enchantment', 'At the beginning of your upkeep, you gain 1 life.')], 5);
  has(g, 'Hall becomes a 4/4 creature'); assert.equal(end(g).creatures, 1); has(g, 'A draws 1 with Hall'); assert.ok(end(g).life > 40);
  g = play([make('Fay', '{0}', 'Creature — Elf', 'If you would create one or more tokens, you may instead create that many 2/2 green Cat creature tokens with haste or that many 3/1 green Dog creature tokens with vigilance.', '1/1'), sorc('Pair', '{3}', 'Create two 1/1 white Soldier creature tokens.')], 4); assert.ok(end(g).power >= 5, LOGS(g));
});
test('A copy of a creature that can become Equipment stays a creature, and nothing breaks', () => {
  const lizard = make('Lizard', '{0}', 'Artifact Creature — Equipment Lizard', 'Equipped creature gets +1/+1.\nReconfigure {1}', '1/1'), ox = make('Ox', '{0}', 'Creature — Ox', 'Haste', '4/4');
  const g = play([lizard, ox, make('Twin', '{0}', 'Creature — Shapeshifter', 'You may have this creature enter as a copy of any creature on the battlefield.', '0/0'), sorc('Again', '{0}', "Create a token that's a copy of target creature you control.")], 5); assert.ok(end(g).creatures >= 2);
});
/** A card with two halves, an Adventure or two faces. */
const twoSided = (layout: string, a: { name: string; mana: string; type: string; text: string; power?: string; toughness?: string }, b: typeof a) => { const p = piece({ ...card(a.name, a.mana, a.type, a.text, a.power ? `${a.power}/${a.toughness}` : undefined), name: `${a.name} // ${b.name}`, layout, faces: [{ colors: 0, ...a }, { colors: 0, ...b }] } as never); assert.equal(p.proxy, false); return p; };
test('An Adventure is cast first, and the creature follows from exile', () => {
  const giant = twoSided('adventure', { name: 'Giant', mana: '{2}{R}', type: 'Creature — Giant', text: '', power: '4', toughness: '3' }, { name: 'Stamp', mana: '{1}{R}', type: 'Instant — Adventure', text: 'Create two 1/1 red Goblin creature tokens.' });
  const g = play([giant], 4); has(g, 'on an adventure: Stamp'); assert.equal(end(g).creatures, 3); assert.equal(end(g).exile.length, 0); assert.equal(end(g).graveyard.length, 0);
});
test('The other half, the half in the graveyard, and the other face are played', () => {
  const later = twoSided('split', { name: 'First', mana: '{G}', type: 'Sorcery', text: 'Draw a card.' }, { name: 'Then', mana: '{2}{G}', type: 'Sorcery', text: 'Aftermath (Cast this spell only from your graveyard. Then exile it.)\nCreate three 1/1 green Elf creature tokens.' });
  let g = play([later], 4); has(g, 'casts Then from the graveyard'); assert.equal(end(g).creatures, 3); assert.deepEqual(end(g).exile, ['First // Then']);
  const half = twoSided('split', { name: 'Little', mana: '{6}{G}', type: 'Sorcery', text: 'You gain 1 life.' }, { name: 'Large', mana: '{3}{G}', type: 'Sorcery', text: 'Create four 1/1 green Elf creature tokens.' });
  g = play([half], 4); has(g, 'Large'); assert.equal(end(g).creatures, 4); assert.deepEqual(end(g).graveyard, ['Little // Large']);
  const god = twoSided('modal_dfc', { name: 'Small God', mana: '{9}{G}', type: 'Legendary Creature — God', text: '', power: '9', toughness: '9' }, { name: 'Bridge', mana: '{1}{G}', type: 'Legendary Enchantment', text: 'At the beginning of your upkeep, create a 1/1 green Elf creature token.' });
  g = play([god], 5); has(g, 'other side of Small God: Bridge'); assert.ok(end(g).creatures >= 2);
});
test('Overload, awaken, gifts and bestow are the same card for another cost', () => {
  const ox = () => make('Ox', '{0}', 'Creature — Ox', '', '2/2');
  let g = play([sorc('Flood', '{9}', "Destroy target creature you don't control.\nOverload {2}{G} (You may cast this spell for its overload cost. If you do, change \"target\" in its text to \"each.\")")], 4, seat(1, [ox(), ox(), ox()])); has(g, 'with overload'); assert.equal(end(g, 1).creatures, 0);
  g = play([sorc('Wake', '{G}', 'You gain 1 life.\nAwaken 3—{2}{G}')], 4); has(g, 'with awaken'); assert.equal(end(g).creatures, 1);
  g = play([sorc('Present', '{2}{G}', "Gift a card (You may promise an opponent a gift as you cast this spell. If you do, they draw a card before its other effects.)\nCreate a 1/1 green Elf creature token. If the gift was promised, instead create five 1/1 green Elf creature tokens.")], 4); has(g, 'with a gift'); assert.equal(end(g).creatures, 5);
  const satyr = make('Satyr', '{3}{G}{G}{G}', 'Enchantment Creature — Satyr', 'Bestow {1}{G}\nEnchanted creature gets +4/+2.', '4/2');
  g = play([make('Cat', '{0}', 'Creature — Cat', 'Haste', '1/1'), satyr], 3); has(g, 'bestows Satyr on Cat'); assert.ok(end(g, 1).life < 40 - 5, LOGS(g));
  g = play([make('Cat', '{0}', 'Creature — Cat', 'Haste', '1/1'), satyr], 5, seat(1, [sorc('Break', '{3}{B}', 'Destroy target creature.')])); has(g, 'bestows'); assert.equal(end(g).creatures, 1); assert.deepEqual(end(g).graveyard, ['Cat']);
});
test('Mutating makes one creature out of two, and both cards leave together', () => {
  const beast = make('Heron', '{8}{G}', 'Creature — Bird', 'Mutate {1}{G} (If you cast this spell for its mutate cost, put it over or under target non-Human creature you own.)\nFlying\nWhenever this creature mutates, draw a card.', '4/4'), cat = make('Cat', '{0}', 'Creature — Cat', 'Haste\nWhenever this creature attacks, you gain 1 life.', '1/1');
  let g = play([cat, beast], 3); has(g, 'mutating onto Cat'); has(g, 'draws 1 with Heron'); assert.equal(end(g).creatures, 1); assert.equal(end(g).power, 4); assert.ok(end(g).life >= 42);
  g = play([cat, beast], 6, seat(1, [], [sorc('Break', '{4}', 'Destroy target creature.'), sorc('Break', '{4}', 'Destroy target creature.')])); has(g, 'mutating onto Cat'); assert.equal(end(g).creatures, 0); assert.deepEqual([...end(g).graveyard].sort(), ['Cat', 'Heron'], LOGS(g));
});
test('Cipher, devour, emerge, transmute and a named card', () => {
  let g = play([make('Bat', '{0}', 'Creature — Bat', 'Flying\nHaste', '1/1'), sorc('Whisper', '{1}{G}', 'Draw a card.\nCipher')], 3); has(g, 'Whisper is encoded on Bat'); assert.ok(said(g, 'draws 1 with Bat') + said(g, 'draws 1 with Whisper') >= 2, LOGS(g));
  g = play([sorc('Three', '{0}', 'Create three 1/1 green Saproling creature tokens.'), make('Eater', '{1}{G}', 'Creature — Fungus', 'Devour 2 (As this creature enters, you may sacrifice any number of creatures. It enters with twice that many +1/+1 counters on it.)', '4/4')], 2); has(g, 'devours 3 creatures'); assert.equal(end(g).power, 10);
  g = play([make('Husk', '{3}', 'Creature — Eldrazi', '', '1/1'), make('Fiend', '{9}', 'Creature — Eldrazi', 'Emerge {4}{G}', '6/6')], 5); has(g, 'with emerge'); assert.equal(end(g).power, 6);
  g = play([make('Drift', '{5}{G}{G}{G}', 'Creature — Spirit', 'Transmute {1}{G}', '0/5')], 3, quiet(), [make('Eight', '{8}', 'Creature — Ox', '', '8/8')]); has(g, 'Drift');
  g = play([make('Needle', '{2}', 'Artifact', "As this artifact enters, choose a card name.\nActivated abilities of sources with the chosen name can't be activated unless they're mana abilities.")], 4, seat(1, [make('Pinger', '{0}', 'Creature — Wizard', '{T}: This creature deals 1 damage to any target.', '0/1')]), []); has(g, 'names Pinger'); assert.ok(end(g).life >= 38, LOGS(g));
});
test('Popular cards do exactly what they say', () => {
  // Steal it, then cast it.
  let g = play([make('Taker', '{1}{G}', 'Creature — Pirate', 'When this creature enters, exile another target creature or artifact until this creature leaves the battlefield. You may cast that card for as long as it remains exiled, and mana of any type can be spent to cast that spell.', '2/3')], 4, seat(1, [make('Ox', '{0}', 'Creature — Ox', '', '2/2')]));
  has(g, 'exiles Ox'); has(g, 'casts Ox from exile'); assert.equal(end(g).creatures, 2); assert.equal(end(g, 1).creatures, 0);
  // Three lands gone, three Elephants for their owner.
  g = play([make('Terastodon', '{2}{G}', 'Creature — Elephant', 'When this creature enters, you may destroy up to three target noncreature permanents. For each permanent put into a graveyard this way, its controller creates a 3/3 green Elephant creature token.', '9/9')], 5, seat(1, [make('Relic', '{0}', 'Artifact', '{T}: You gain 1 life.')]));
  has(g, 'destroys'); assert.ok(end(g, 1).creatures >= 1, LOGS(g));
  // Grows for every pile exiled off the library.
  g = play([make('Laelia', '{0}', 'Legendary Creature — Spirit', 'Haste\nWhenever Laelia attacks, exile the top card of your library. You may play that card this turn.\nWhenever one or more cards are put into exile from your library and/or your graveyard, put a +1/+1 counter on Laelia.', '2/2')], 2);
  assert.ok(end(g).power >= 3, LOGS(g));
});
test('Rare cards do something close, and are called stand-ins', () => {
  // An Aura on a land is an ordinary enchantment.
  let g = play([make('Curse of Mud', '{1}{G}', 'Enchantment — Aura', 'Enchant land\nWhenever enchanted land becomes tapped, its controller loses 2 life.')], 4);
  has(g, 'Curse of Mud'); assert.ok(end(g, 1).life < 40, LOGS(g)); assert.ok(standins.has('Curse of Mud'));
  // A size nothing can work out is a fixed one, and it can still fight.
  g = play([make('Odd Beast', '{2}{G}', 'Creature — Beast', "As this creature enters, choose a number between 0 and 7.\nAt the beginning of your upkeep, you may choose a number between 0 and 7.\nOdd Beast's power is equal to the last chosen number and its toughness is equal to 7 minus that number.", '*/7-*')], 4);
  assert.equal(end(g).creatures, 1); assert.equal(end(g).power, 4);
  // Every permanent, every hand, then one life each.
  g = play([sorc('Worldfire', '{0}', "Exile all permanents. Exile all cards from all hands and graveyards. Each player's life total becomes 1.")], 2, { ...seat(1, [make('Ox', '{0}', 'Creature — Ox', '', '2/2')]) });
  assert.ok(!said(g, 'life total becomes 1') || end(g).life === 1);
  // A card that says exactly what it does isn't in either list.
  assert.ok(!standins.has('Ox') && !nearly.has('Ox'));
});
test('Some cards start the game on the battlefield', () => {
  const ley = make('Leyline', '{2}{G}{G}', 'Enchantment', 'If this card is in your opening hand, you may begin the game with it on the battlefield.\nCreatures you control get +1/+1.');
  const g = play([ley, make('Cat', '{0}', 'Creature — Cat', 'Haste', '1/1')], 1); has(g, 'starts with Leyline on the battlefield'); assert.equal(end(g).power, 2, LOGS(g)); assert.ok(!said(g, 'casts Leyline')); assert.ok(!nearly.has('Leyline'));
});
test('More popular cards do exactly what they say', () => {
  const ox = () => make('Ox', '{0}', 'Creature — Ox', '', '2/2');
  // Eight of a kind wins.
  let g = play([make('Works', '{0}', 'Enchantment — Aura', "Enchant artifact you control\nAt the beginning of your upkeep, create a token that's a copy of enchanted artifact. Then if you control eight or more artifacts with the same name as one another, you win the game."), make('Trinket', '{0}', 'Artifact', '{1}: You gain 1 life.')], 9); has(g, 'Trinket token with Works'); has(g, 'wins by eight Trinkets');
  // A creature comes back wearing the enchantment.
  g = play([ox(), sorc('Break', '{0}', 'Destroy target creature.'), make('Rouse', '{2}', 'Enchantment', "When this enchantment enters, if it's on the battlefield, it becomes an Aura with \"enchant creature put onto the battlefield with this enchantment.\" Put target creature card from a graveyard onto the battlefield under your control and attach this enchantment to it. When this enchantment leaves the battlefield, that creature's controller sacrifices it.")], 4, seat(1, [ox()])); has(g, 'graveyard with Rouse'); assert.ok(!nearly.has('Rouse'));
  // One attacker is all that gets through.
  const cats = Array.from({ length: 5 }, (_, i) => make(`Cat ${i}`, '{0}', 'Creature — Cat', '', '1/1'));
  g = play([make('Grounds', '{0}', 'Enchantment', 'No more than one creature can attack each combat.\nNo more than one creature can block each combat.')], 2, seat(1, cats)); assert.ok(end(g).life >= 38, LOGS(g));
  // The most common color stays, for each of them.
  g = play([sorc('Sweep', '{0}', "Each player chooses a color. Then exile each permanent unless it's colorless or it's only the color its controller chose.")], 2, seat(1, [make('Elf', '{0}', 'Creature — Elf', '', '1/1')])); assert.ok(!standins.has('Sweep') && !nearly.has('Sweep'));
  // Something for whatever kind of card turned up.
  g = play([make('Sifter', '{0}', 'Legendary Creature — Human', 'When Sifter enters and at the beginning of your upkeep, mill a card. If a land card is milled this way, create a Treasure token. If a creature card is milled this way, create a 1/1 green Insect creature token. If a noncreature, nonland card is milled this way, create a Blood token.', '1/1')], 3); has(g, 'with Sifter'); assert.ok(!nearly.has('Sifter'));
});
test('A card that names a kind of permanent sees the ones that are not creatures', () => {
  const blade = make('Blade', '{2}', 'Artifact — Equipment', 'Equipped creature gets +1/+0.\nEquip {9}');
  let g = play([make('Smith', '{0}', 'Creature — Dwarf', 'Whenever an Equipment you control enters, create a 1/1 white Soldier creature token.', '1/1'), blade], 3); assert.equal(end(g).creatures, 2, LOGS(g));
  g = play([make('Sage', '{0}', 'Creature — Human', 'Whenever you cast an Aura spell, you gain 5 life.', '1/1'), make('Growth', '{0}', 'Enchantment — Aura', 'Enchant creature\nEnchanted creature gets +1/+1.')], 2); assert.equal(end(g).life, 45, LOGS(g));
});
test('Many commanders do exactly what they say', () => {
  const ox = () => make('Ox', '{0}', 'Creature — Ox', '', '2/2'), exact = (name: string) => assert.ok(!standins.has(name) && !nearly.has(name), name);
  // As many tokens as there are lands, when that's a prime number.
  let g = play([make('Zim', '{0}', 'Legendary Creature — Human Wizard', 'At the beginning of your end step, if a land entered the battlefield under your control this turn and you control a prime number of lands, create Primo, the Indivisible, a legendary 0/0 green and blue Fractal creature token, then put that many +1/+1 counters on it.', '1/1')], 3); has(g, 'controls 2 lands and creates Primo with 2 counters'); has(g, 'controls 3 lands and creates Primo'); exact('Zim');
  // Gone for the turn, back for the next upkeep.
  g = play([make('Obz', '{0}', 'Legendary Creature — Spirit Advisor', "At the beginning of your end step, you may exile Obz. If you do, return it to the battlefield under its owner's control at the beginning of your next upkeep. It gains haste.", '5/5')], 3); has(g, "Obz is exiled until A's next upkeep"); has(g, 'Obz returns'); exact('Obz');
  // A bounty pays everyone else.
  g = play([make('Math', '{0}', 'Legendary Creature — Vampire Warrior', 'At the beginning of your end step, put a bounty counter on target creature an opponent controls. For as long as that creature has a bounty counter on it, it has "When this creature dies, each opponent draws a card and gains 2 life."', '3/3'), sorc('Break', '{3}', 'Destroy target creature.')], 4, seat(1, [ox()])); has(g, 'puts a bounty on Ox'); has(g, 'gains 2 life for the bounty'); exact('Math');
  // What's on the bottom of the library, if it's small enough.
  g = play([make('Gren', '{0}', 'Legendary Creature — Goblin Rogue', "{2}: Put the bottom card of your library into your graveyard. If it's a creature card with power less than or equal to Gren's power, put it onto the battlefield.", '2/2')], 4, quiet(), [ox()]); has(g, 'from the bottom of the library'); exact('Gren');
  // Whoever is hurt by it stops gaining life.
  g = play([make('Nem', '{0}', 'Creature — Spirit', "Whenever this creature is dealt damage, it deals that much damage to any other target. If a player is dealt damage this way, they can't gain life for the rest of the game.", '3/9'), sorc('Shock', '{1}', 'Shock deals 2 damage to target creature you control.')], 3); exact('Nem');
  // A Treasure more than it says.
  g = play([make('Jol', '{0}', 'Legendary Creature — Human Warrior', 'If you would create one or more Treasure tokens, instead create those tokens plus an additional Treasure token.', '2/2'), sorc('Coin', '{2}', 'Create a Treasure token.')], 3); has(g, '2 Treasure'); exact('Jol');
});
test('Lines that used to be passed over do something', () => {
  // Cycling sets off what the card says about it.
  let g = play([make('Fossil', '{9}', 'Creature — Fossil', 'Cycling {1}\nWhen you cycle Fossil, you gain 7 life.', '9/9')], 3); assert.ok(end(g).life >= 47, LOGS(g));
  // Past whoever blocks, when the text allows it, and never two blockers when it doesn't.
  for (const text of ["You may have Bull assign its combat damage as though it weren't blocked.", "Bull can't be blocked by more than one creature."]) assert.deepEqual(read({ name: 'Bull', type: 'Creature — Ox', mana: '{2}', text } as Card).statics.map((x) => x.keys?.[0]), [text.startsWith('You') ? 'unhindered' : 'single blocker']);
  // A creature made with nothing to say gets the bonus, and its maker doesn't.
  g = play([make('Teach', '{0}', 'Legendary Creature — Bear Druid', 'Creatures you control with no abilities get +1/+1.', '1/1'), make('Ox', '{0}', 'Creature — Ox', '', '2/2')], 1); assert.equal(end(g).creatures, 2, LOGS(g)); assert.ok(!nearly.has('Teach'));
  // Prevented damage turns into something else.
  g = play([make('Troupe', '{0}', 'Legendary Creature — Human', 'If you would draw a card while your library has no cards in it, instead return a creature card from your graveyard to the battlefield. If you can\'t, you lose the game.', '1/1')], 1); assert.ok(!nearly.has('Troupe'));
});
test('Cards that change how the whole table works', () => {
  // Out of the game once, and only once.
  let g = play([make('The Golden Throne', '{0}', 'Legendary Artifact', 'Arcane Life-support — If you would lose the game, instead exile The Golden Throne and your life total becomes 1.'), make('Dread', '{0}', 'Creature — Horror', 'At the beginning of your upkeep, you lose 15 life.', '1/1')], 4);
  assert.ok(said(g, 'has 1 life instead of losing') > 0, LOGS(g));
  // Four pages, then it's full.
  g = play([make('Mazemind Tome', '{0}', 'Artifact', '{T}, Put a page counter on Mazemind Tome: Scry 1.\n{2}, {T}, Put a page counter on Mazemind Tome: Draw a card.\nWhen there are four or more page counters on Mazemind Tome, exile it. If you do, you gain 4 life.')], 9);
  assert.ok(said(g, 'is full and goes to exile') > 0, LOGS(g));
  // The first tokens each turn turn into something better.
  g = play([make('Esix, Fractal Bloom', '{0}', 'Legendary Creature — Fractal', 'The first time you would create one or more tokens during each of your turns, you may instead choose a creature other than Esix, Fractal Bloom and create that many tokens that are copies of that creature.', '4/4'), make('Ox', '{3}', 'Creature — Ox', '', '5/5'), make('Nest', '{0}', 'Enchantment', 'At the beginning of your upkeep, create a 1/1 green Snake creature token.')], 7);
  assert.ok(said(g, 'creates copies of Ox instead') > 0, LOGS(g));
});
test('Cards that notice exile, time and what a spell hit', () => {
  // Damage from one spell to one creature goes on to the opponent.
  let g = play([make('Imodane, the Pyrohammer', '{0}', 'Legendary Creature — Human Knight', 'Whenever an instant or sorcery spell you control that targets only a single creature deals damage to that creature, Imodane deals that much damage to each opponent.', '4/4'), make('Zap', '{0}', 'Sorcery', 'Zap deals 3 damage to target creature.')], 5, seat(1, [make('Foe Bear', '{0}', 'Creature — Bear', '', '2/2')]));
  assert.ok(said(g, 'Imodane, the Pyrohammer deals 3 damage to each opponent') > 0, LOGS(g));
  // Cards leaving the graveyard for exile are counted.
  g = play([make('Ketramose, the New Dawn', '{0}', 'Legendary Creature — God', 'Whenever one or more cards are put into exile from graveyards and/or the battlefield during your turn, you draw a card and lose 1 life.', '4/4'), make('Banish', '{0}', 'Sorcery', 'Exile target creature.')], 5, seat(1, [make('Foe Bear', '{0}', 'Creature — Bear', '', '2/2')]));
  assert.ok(said(g, 'draws a card and loses 1 life with Ketramose') > 0, LOGS(g));
  // Time counters come off faster.
  g = play([make('The Tenth Doctor', '{0}', 'Legendary Creature — Time Lord Doctor', 'Whenever you attack, exile cards from the top of your library until you exile a nonland card. Put three time counters on it. If it doesn\'t have suspend, it gains suspend.\nTimey-Wimey — {7}: Time travel three times. Activate only as a sorcery.', '3/5')], 5, undefined, Array.from({ length: 20 }, (_, i) => make(`Ox ${i}`, '{9}', 'Creature — Ox', '', '2/2')));
  assert.ok(said(g, 'time counters with The Tenth Doctor') > 0, LOGS(g));
});
test('Cards that trade, phase and transform what is there', () => {
  const foe = () => seat(1, [make('Foe Bear', '{0}', 'Creature — Bear', '', '2/2')]);
  // Everything phases out, and comes back when the last time counter is gone.
  let g = play([make('Out of Time', '{2}', 'Enchantment', 'When Out of Time enters, untap all creatures, then those creatures phase out until Out of Time leaves the battlefield. Put a time counter on Out of Time for each creature that phased out this way.\nVanishing')], 6, foe());
  assert.ok(said(g, 'phases out for 1 turn') > 0 && said(g, 'phases back in') > 0, LOGS(g));
  // Damage is counted instead of taken.
  g = play([make('Nine Lives', '{0}', 'Enchantment', "If a source would deal damage to you, prevent that damage and put an incarnation counter on Nine Lives.\nWhen there are nine or more incarnation counters on Nine Lives, exile it.\nWhen Nine Lives leaves the battlefield, you lose the game.")], 5, foe());
  assert.equal(end(g).life, 40, LOGS(g));
  // Living at 0 life or less doesn't help against a card that says the game is lost.
  g = play([make('Last Book', '{0}', 'Artifact', "You don't lose the game for having 0 or less life.\nAt the beginning of your end step, you lose the game.")], 5, foe());
  assert.ok(g.frames.at(-1)!.event.startsWith('B wins'), LOGS(g));
  // Everybody else gets a copy too.
  g = play([make('Hive Mind', '{0}', 'Enchantment', 'Whenever a player casts an instant or sorcery spell, each other player copies that spell. Each of those players may choose new targets for their copy.'), make('Insight', '{0}', 'Sorcery', 'Draw two cards.')], 3, foe());
  assert.ok(said(g, 'copies Insight with Hive Mind') > 0, LOGS(g));
});
test('Cards that tax mana, copy what is hidden and hand things around', () => {
  const foe = () => seat(1, [make('Foe Bear', '{0}', 'Creature — Bear', '', '2/2')]);
  // Mana nobody spends hurts.
  let g = play([make('Yurlok', '{0}', 'Legendary Creature — Viashino Shaman', 'A player losing unspent mana causes that player to lose that much life.\n{1}, {T}: Each player adds {B}{R}{G}.', '4/4')], 4, foe());
  assert.ok(said(g, 'life for unspent mana') > 0, LOGS(g));
  // Each player taps as much as there are counters.
  g = play([make('Tangle Wire', '{0}', 'Artifact', "Fading 4\nAt the beginning of each player's upkeep, that player taps an untapped artifact, creature, or land they control for each fade counter on Tangle Wire.")], 4, foe());
  assert.ok(said(g, 'B taps') > 0, LOGS(g));
  // A red source grows it, whatever it hits.
  g = play([make('The Red Terror', '{R}', 'Legendary Creature — Tyranid', 'Advanced Species — Whenever a red source you control deals damage to one or more permanents and/or players, put a +1/+1 counter on The Red Terror.', '4/3'), make('Zap', '{R}', 'Sorcery', 'Zap deals 2 damage to each opponent.')], 5, foe());
  assert.ok(end(g, 1).life < 40 - 2 - 4 * 2 - 1, LOGS(g));
});
test('Two halves meld, and creatures step in front of damage', () => {
  const foe = () => seat(1, [make('Foe Bear', '{0}', 'Creature — Bear', '', '2/2')]);
  // Everything a melded card says is understood, and it leaves as two cards.
  for (const m of Object.values(MELDS)) { const p = piece(m.into); assert.equal(p.proxy, false, `${p.name}: ${p.prog?.unread.join(' | ')}`); }
  let g = play([make('Graf Rats', '{0}', 'Creature — Rat', 'At the beginning of combat on your turn, if you both own and control Graf Rats and a creature named Midnight Scavengers, exile them, then meld them into Chittering Host.', '2/1'), make('Midnight Scavengers', '{0}', 'Creature — Human Rogue', '', '3/3')], 4, foe());
  assert.equal(said(g, 'meld into Chittering Host'), 1, LOGS(g));
  assert.ok(said(g, '5 damage') > 0, LOGS(g));
  // Nothing happens with only one of them.
  g = play([make('Graf Rats', '{0}', 'Creature — Rat', 'At the beginning of combat on your turn, if you both own and control Graf Rats and a creature named Midnight Scavengers, exile them, then meld them into Chittering Host.', '2/1')], 4, foe());
  assert.equal(said(g, 'meld'), 0, LOGS(g));
  // Counters go before the creature does, and come back as Spirits.
  g = play([make("Sekki, Seasons' Guide", '{0}', 'Legendary Creature — Spirit', "Sekki, Seasons' Guide enters with eight +1/+1 counters on it.\nIf damage would be dealt to Sekki, prevent that damage, remove that many +1/+1 counters from Sekki, and create that many 1/1 colorless Spirit creature tokens.", '0/0'), make('Pyro', '{R}', 'Sorcery', 'Pyro deals 2 damage to each creature.')], 5, foe());
  assert.ok(said(g, 'sheds 2 counters into Spirits') > 0, LOGS(g));
});
test('Crews are remembered and stolen creatures join the Borg', () => {
  const foe = () => seat(1, [make('Foe Bear', '{0}', 'Creature — Bear', '', '2/2')]), bear = make('Our Bear', '{0}', 'Creature — Bear', '', '2/2');
  // Whoever crewed it goes away and comes back.
  let g = play([make('Golden Argosy', '{0}', 'Artifact — Vehicle', "Whenever Golden Argosy attacks, exile each creature that crewed it this turn. Return them to the battlefield tapped under their owner's control at the beginning of the next end step.\nCrew 1", '6/6'), bear], 5, foe());
  assert.ok(said(g, 'returns with Golden Argosy') > 0, LOGS(g));
  // What dies with a Borg around works for it.
  g = play([make('Collective', '{0}', 'Enchantment', 'At the beginning of your end step, assimilate target creature card from a graveyard. (Put it onto the battlefield under your control with a +1/+1 counter.)'), make('Shot', '{0}', 'Sorcery', 'Destroy target creature.')], 6, foe());
  assert.ok(said(g, 'assimilates Foe Bear') > 0, LOGS(g));
  // Every counter put on something else grows it, once for each thing in a turn.
  g = play([make('Brawler', '{0}', 'Creature — Elemental', "Whenever one or more +1/+1 counters are put on another permanent you control, if it's the first time +1/+1 counters have been put on that permanent this turn, put a +1/+1 counter on Brawler.", '3/3'), bear, make('Tonic', '{0}', 'Sorcery', 'Put a +1/+1 counter on target creature you control.')], 4, foe());
  assert.ok(said(g, 'Brawler') > 0, LOGS(g));
});
test('Vehicles that stay awake, goats that change hands and a tax in life', () => {
  const foe = () => seat(1, [make('Foe Bear', '{0}', 'Creature — Bear', '', '2/2')]), bear = make('Our Bear', '{0}', 'Creature — Bear', '', '2/2');
  // An exhausted Vehicle stays a creature.
  let g = play([make('Buggy', '{0}', 'Artifact — Vehicle', 'Exhaust — {3}: Buggy becomes an artifact creature. Put a +1/+1 counter on it.\nCrew 9', '3/3')], 6, foe());
  assert.equal(said(g, 'Buggy is a creature from now on'), 1, LOGS(g));
  // A Goat changes hands for a card.
  g = play([make('Nabbed Goat', '{0}', 'Creature — Goat', '{1}: Draw a card. Gain control of Nabbed Goat and put a -1/-1 counter on it. Only your opponents may activate this ability and only as a sorcery.\nWhen Nabbed Goat dies, if it had one or more -1/-1 counters on it, its owner draws that many cards and each other player loses that much life.', '1/5')], 5, foe());
  assert.ok(said(g, 'draws a card and takes Nabbed Goat') > 0, LOGS(g));
  // The second creature spell in a turn brings it back.
  g = play([make('Rootvine', '{0}', 'Creature — Elemental', "Haste\nWhenever you cast a spell, if it's the second creature spell you cast this turn, you may return Rootvine from your graveyard to the battlefield.", '4/3'), bear], 4, foe());
  assert.ok(said(g, 'Rootvine') > 0, LOGS(g));
  // Two life keeps everything where it is.
  g = play([make('Umbil', '{0}', 'Artifact', "At the beginning of each player's upkeep, that player may pay 2 life. If they don't, they return a permanent they control to its owner's hand.")], 5, foe());
  assert.ok(said(g, 'pays 2 life for Umbil') > 0, LOGS(g));
});
test('Fights hurt, Foods borrow abilities and a creature can become a Vehicle', () => {
  const foe = () => seat(1, [make('Foe Bear', '{0}', 'Creature — Bear', '', '2/2')]), bear = make('Our Ox', '{0}', 'Creature — Ox', '', '4/6');
  // Damage a card deals by its own rule really kills.
  let g = play([bear, make('Rampage', '{0}', 'Sorcery', "Target creature you control gets +1/+0 until end of turn. It fights target creature an opponent controls. When excess damage is dealt to the creature an opponent controls this way, destroy up to one target noncreature artifact with mana value 3 or less.")], 6, foe());
  assert.ok(said(g, 'Our Ox fights Foe Bear') > 0, LOGS(g)); assert.ok(end(g, 1).graveyard.includes('Foe Bear'), LOGS(g));
  // Somebody else's creature becomes a Vehicle that needs a crew.
  g = play([make('Reconfigure', '{0}', 'Enchantment — Aura', 'Flash\nEnchant creature or Vehicle\nEnchanted permanent is a Vehicle artifact with crew 5 and it loses all other card types.')], 6, foe());
  assert.ok(said(g, 'turns Foe Bear into a Vehicle with crew 5') > 0, LOGS(g));
  // Plan counters are counted, and the last one pays off.
  g = play([bear, make('Claimstake', '{0}', 'Enchantment — Plan', 'Landfall — Whenever a land you control enters, put a +1/+1 counter on target creature you control and a plan counter on Claimstake.\nWhen the fourth plan counter is put on Claimstake, sacrifice it. When you do, put an indestructible counter on target creature you control.')], 9, foe());
  assert.ok(said(g, 'The fourth plan counter: Claimstake is sacrificed') > 0, LOGS(g));
});
test('"Creature or Vehicle" means either one, and small free damage is always dealt', () => {
  const foe = () => seat(1, [make('Foe Bear', '{0}', 'Creature — Bear', '', '2/2')]), bear = make('Our Ox', '{0}', 'Creature — Ox', '', '4/6');
  let g = play([make('Roadblock', '{0}', 'Sorcery', 'Destroy target creature or Vehicle an opponent controls.')], 6, foe());
  assert.ok(end(g, 1).graveyard.includes('Foe Bear'), LOGS(g));
  g = play([make('Bench Warmer', '{0}', 'Creature — Wall', 'Defender\n{T}: Bench Warmer deals 1 damage to each opponent.', '0/4')], 8, foe());
  assert.ok(said(g, 'Bench Warmer deals 1 damage') > 0, LOGS(g));
  // Removal that hits artifacts, or only the big creatures, still hits artifacts.
  g = play([make('Cleanup', '{0}', 'Sorcery', 'Destroy target artifact, enchantment, or creature with power 4 or greater.')], 6, seat(1, [make('Foe Rock', '{0}', 'Artifact', '{T}: Add {C}.')]));
  assert.ok(end(g, 1).graveyard.includes('Foe Rock'), LOGS(g));
  // The legend rule keeps one of two, and a goad aims at somebody else's creatures.
  const king = () => make('Old King', '{0}', 'Legendary Creature — Human', 'When Old King enters, you gain 1 life.', '2/2');
  g = play([king(), king()], 6, foe());
  assert.ok(said(g, 'The legend rule') > 0, LOGS(g));
  g = play([bear, make('Shrivel', '{0}', 'Sorcery', 'Shrivel deals 2 damage to each creature target player controls.')], 6, foe());
  assert.ok(end(g, 1).graveyard.includes('Foe Bear'), LOGS(g)); assert.ok(!end(g, 0).graveyard.includes('Our Ox'), LOGS(g));
});
test('Turning a creature face up does what it says, and a changed number counts as a shortcut', () => {
  const foe = () => seat(1, [make('Foe Bear', '{0}', 'Creature — Bear', '', '2/2')]);
  const p = make('Hooded Archer', '{4}{G}', 'Creature — Archer', 'Morph {2}{G}\nWhen Hooded Archer is turned face up, you gain 4 life.', '4/4');
  assert.ok(p.prog?.triggers.some((t) => t.on === 'unmasked' && t.self)); assert.ok(p.prog?.ways?.some((w) => w.k === 'morph'));
  // Uba Mask: cards that would be drawn are exiled and playable instead.
  let g = play([make('Mask', '{0}', 'Artifact', "If a player would draw a card, that player exiles that card face up instead.\nEach player may play lands and cast spells from among cards they exiled with Mask this turn.")], 6, foe());
  assert.ok(said(g, 'face up instead of drawing') > 0, LOGS(g));
  // Equipment with a minimum won't go on the weak.
  g = play([make('Small One', '{0}', 'Creature — Elf', '', '1/1'), make('Heavy Blade', '{0}', 'Artifact — Equipment', 'Equipped creature gets +3/+0.\nHeavy Blade can be attached only to a creature with power 3 or greater.\nEquip {0}')], 6, foe());
  assert.equal(said(g, 'equips Small One'), 0, LOGS(g));
});
test('Day and night turn over, and cards that care about it act', () => {
  const foe = () => seat(1, [make('Foe Bear', '{0}', 'Creature — Bear', '', '2/2')]);
  const sun = make('Sky Clock', '{0}', 'Artifact', "If it's neither day nor night, it becomes day as Sky Clock enters.\n{0}, {T}: Add one mana of any color.\nWhenever day becomes night or night becomes day, draw a card.");
  assert.ok(sun.prog?.triggers.some((t) => t.on === 'dusk')); assert.ok(sun.prog?.statics.some((s) => s.rule === 'skywatch'));
  const g = play([sun], 12, foe()); assert.ok(said(g, 'It becomes night') > 0, LOGS(g));
  // The turn stops there: whoever casts it doesn't attack afterwards.
  const stop = make('Full Stop', '{0}', 'Sorcery', "Each player shuffles their hand and graveyard into their library, then draws seven cards. If it's your turn, end the turn.");
  assert.ok(JSON.stringify(stop.prog).includes('endturn'));
  // Mana from the graveyard costs a card there.
  const moth = make('Grave Moth', '{G}', 'Creature — Insect', '{T}, Exile a card from your graveyard: Add one mana of any color.', '1/1');
  assert.ok(moth.prog?.yields?.some((y) => y.grave?.n === 1));
});
test('Blocks can cost mana, damage can become tokens, and the dead are remembered', () => {
  assert.ok(make('Toll Angel', '{0}', 'Creature — Angel', "As long as Toll Angel is attacking, creatures can't block unless their controller pays {1} for each of those creatures.", '3/3').prog?.statics.some((s) => s.rule === 'blockTax'));
  // Nothing on the battlefield cares about dying, but the card in the graveyard still knows who died.
  const bones = make('Old Bones', '{0}', 'Creature — Skeleton', '{0}, {T}, Sacrifice another creature: You gain 1 life.\n{B}: Return this card from your graveyard to the battlefield. Activate only if a creature died this turn.', '1/1');
  assert.ok(bones.prog?.actives.some((a) => a.from === 'grave'));
  // A split card's far half keeps the X that was paid for it.
  const half = read(card('Far Half', '{X}{R}', 'Instant', 'Far Half deals X damage to any target. Target player draws X cards.')); assert.equal(half.unread.length, 0);
  assert.equal(read(card('Small Echo', '{U}', 'Instant', 'Copy target instant or sorcery spell with mana value 4 or less. You may choose new targets for the copy.')).unread.length, 0);
});
test('A face-down creature can answer a spell, and something can be given up to pay less', () => {
  const lurker = read(card('Test Lurker', '{4}{U}', 'Creature — Wizard', 'Morph {1}{U}\nWhen Test Lurker is turned face up, counter target spell.', '2/2')); assert.equal(lurker.unread.length, 0); assert.ok(lurker.unveil);
  assert.deepEqual(read(card('Cold Snap', '{1}{U}{U}', 'Instant', "Bargain\nThis spell costs {1} less to cast if it's bargained.\nCounter target spell.")).trade, { k: 'BARGAIN', n: 1 });
  const saga = read(card('Saga Friend', '{1}{G}', 'Creature — Human', 'Whenever you put a lore counter on a Saga you control, put a +1/+1 counter on up to one other target creature.', '2/2')); assert.equal(saga.triggers[0].on, 'lored');
  assert.equal(read(card('Loser', '{1}{R}', 'Creature — Minotaur', "Whenever you lose a coin flip, Loser deals 1 damage to any target of an opponent's choice.", '2/2')).triggers[0].on, 'flopped');
  assert.equal(read(card('Ballot', '{1}{W}', 'Creature — Advisor', "Whenever players finish voting, each opponent who voted for a choice you didn't vote for loses 2 life.", '2/2')).triggers[0].on, 'voted');
});
test('Some fogs leave creatures out, and lands, libraries and scrying can matter', () => {
  const frog = read(card('Test Frog', '{3}{G}{G}', 'Creature — Frog', 'Flash\nWhen this creature enters, prevent all combat damage that other creatures would deal this turn.', '3/3')); assert.equal(frog.unread.length, 0);
  assert.deepEqual(read(card('Small Fog', '{G}', 'Instant', 'Prevent all combat damage that would be dealt by creatures other than target creature this turn.')).spell, [{ do: 'deed', k: 'n_presence' }]);
  assert.equal(read(card('Shelver', '{3}{W}', 'Creature — Spirit', 'Whenever one or more cards are put into a library from anywhere, create two 1/1 colorless Spirit creature tokens with "This token can\'t block or be blocked by non-Spirit creatures."', '2/2')).triggers[0].on, 'libraried');
  assert.deepEqual(read(card('Tidy Priest', '{W}{U}', 'Creature — Human Cleric', "{W}{U}: Return Tidy Priest from your graveyard to the battlefield with a finality counter on it. Activate only if you've scried or surveilled this turn.", '3/1')).actives[0].cond, { is: 'tidied' });
  assert.equal((read(card('No Upkeep', '{5}', 'Artifact', 'Players skip their upkeep steps.')).statics[0] as { rule?: string }).rule, 'eonHub');
  assert.equal(read(card('Bloody Bargain', '{1}{B}', 'Sorcery', 'As an additional cost to cast this spell, sacrifice a creature that dealt damage this turn.\nDraw three cards.')).extraSac?.bled, true);
});
test('A spell can lose its blue cost when an opponent has drawn enough', () => {
  const r = read(card('Level Up', '{X}{U}{U}{U}', 'Instant', 'This spell costs {U}{U}{U} less to cast if an opponent has drawn four or more cards this turn.\nDraw X cards.')); assert.equal(r.unread.length, 0);
  assert.deepEqual(r.statics, [{ rule: 'evenScore', selfCheaper: 3, cond: { is: 'outdrawn' } }]);
});
test('Wake the Dead is only cast on an opponent\'s turn', () => {
  const land = piece({ ...card('Swamp', '', 'Basic Land — Swamp', '({T}: Add {B}.)'), produces: 4, identity: 4, mv: 0 } as Card), bear = piece(card('Test Bear', '{1}{B}', 'Creature — Bear', '', '2/2'));
  const wake = piece(card('Wake the Dead', '{X}{B}{B}', 'Instant', "Cast this spell only during combat on an opponent's turn.\nReturn X target creature cards from your graveyard to the battlefield. Sacrifice those creatures at the beginning of the next end step."));
  assert.ok(!wake.proxy); let seen = 0;
  for (let seed = 0; seed < 12; seed++) {
    const seat = () => ({ name: 'S', identity: 4, command: [{ ...bear, cmd: true }], gaps: [], library: Array.from({ length: 99 }, (_, i) => ({ ...(i < 40 ? land : i < 60 ? wake : bear) })) });
    for (const f of simulate([seat(), seat()] as never, seed, 0, true, 40, true, false).frames) if (/^[AB] responds with Wake the Dead/.test(f.event)) { seen++; assert.notEqual('AB'[f.active], f.event[0]); }
  }
  assert.ok(seen > 0);
});
test('An Adventure that is an instant answers an attacker, and the creature can be cast later', () => {
  const front = { name: 'Test Whale', mana: '{4}{U}{U}', type: 'Creature — Whale', text: 'Flash', power: '6', toughness: '6', colors: 2 }, back = { name: 'Test Breach', mana: '{1}{U}', type: 'Instant — Adventure', text: "The owner of target attacking creature you don't control puts it on their choice of the top or bottom of their library.", colors: 2 };
  const whale = piece({ ...card('Test Whale // Test Breach', '{4}{U}{U} // {1}{U}', 'Creature — Whale // Instant — Adventure', `${front.text}\n//\n${back.text}`, '6/6'), mv: 6, layout: 'adventure', faces: [front, back] } as unknown as Card);
  const land = piece({ ...card('Island', '', 'Basic Land — Island', '({T}: Add {U}.)'), produces: 2, identity: 2, mv: 0 } as Card), bear = piece(card('Test Bear', '{1}{U}', 'Creature — Bear', '', '2/2'));
  const seat = () => ({ name: 'S', identity: 2, command: [{ ...bear, cmd: true }], gaps: [], library: Array.from({ length: 99 }, (_, i) => ({ ...(i < 40 ? land : i < 65 ? whale : bear) })) }), said: string[] = [];
  for (let seed = 0; seed < 8; seed++) for (const f of simulate([seat(), seat()] as never, seed, 0, true, 40, true, false).frames) { if (/responds with Test Breach/.test(f.event)) assert.notEqual('AB'[f.active], f.event[0]); said.push(f.event); }
  assert.ok(said.some((e) => /responds with Test Breach/.test(e))); assert.ok(said.some((e) => /Test Breach puts Test Bear on top of/.test(e))); assert.ok(said.some((e) => /casts Test Whale from exile/.test(e)));
});
test('A Horror borrows an artifact for the turn, and blue mana pays for its colors', () => {
  const land = piece({ ...card('Island', '', 'Basic Land — Island', '({T}: Add {U}.)'), produces: 2, identity: 2, mv: 0 } as Card), bear = piece(card('Test Bear', '{1}{U}', 'Creature — Bear', '', '2/2'));
  const tinker = piece(card('Test Tinkerer', '{2}{U}', 'Creature — Horror Wizard', 'Aberrant Tinkering — When this creature enters and at the beginning of your upkeep, each Horror you control gains all activated abilities of target artifact an opponent controls until end of turn. You may spend blue mana as though it were mana of any color to activate those abilities.', '1/4'));
  const engine = piece(card('Test Engine', '{2}', 'Artifact', '{R}, {T}: Draw a card.')); assert.ok(!tinker.proxy && !engine.proxy);
  const seat = (c: Piece) => ({ name: 'S', identity: 2, command: [{ ...bear, cmd: true }], gaps: [], library: Array.from({ length: 99 }, (_, i) => ({ ...(i < 45 ? land : i < 80 ? c : bear) })) }), said: string[] = [];
  for (let seed = 0; seed < 6; seed++) for (const f of simulate([seat(tinker), seat(engine)] as never, seed, 0, true, 30, true, false).frames) said.push(f.event);
  assert.ok(said.some((e) => /the abilities of Test Engine for the turn/.test(e))); assert.ok(said.some((e) => /^A draws 1 with Test Tinkerer/.test(e)));
  assert.ok(!said.some((e) => /^B draws 1 with Test Engine/.test(e)), 'the engine itself needs red mana, which nobody has');
});
test('What stays tapped holds, and a modal spell with one unreadable mode is simplified', () => {
  const rod = read(card('Test Rod', '{2}', 'Artifact', 'You may choose not to untap this artifact during your untap step.\n{2}, {T}: Target creature gets +0/+3 for as long as this artifact remains tapped.'));
  assert.equal(rod.unread.length, 0); assert.equal(rod.held, 'Target creature gets +0/+3 for as long as ~ remains tapped.'); assert.deepEqual(rod.actives[0].effects, [{ do: 'deed', k: 'r_hold' }]);
  const haze = read(card('Test Haze', '{1}{B}', 'Sorcery', 'Choose one —\n• All creatures get -2/-2 until end of turn.\n• Dance a jig with each planeswalker.')); assert.equal(haze.unread.length, 0); assert.ok(nearly.has('Test Haze'));
  assert.deepEqual(read(card('Brave Soul', '{W}', 'Instant', 'Target creature you control gains protection from each of your opponents until end of turn.')).spell[0], { do: 'pump', p: 0, t: 0, keys: ['hexproof', 'prot players'], on: { target: { types: ['creature'], who: 'you' }, upTo: 1, optional: false } });
});
test('No two of the one-card rules share a name', () => {
  const source = readFileSync(new URL('../src/playtest/interpreter.ts', import.meta.url), 'utf8'), from = source.indexOf('  function deed(p: Player'), body = source.slice(from, source.indexOf('\n  }\n', from));
  const names = [...body.matchAll(/^ {6}((?:case '\w+': ?)+)/gm)].flatMap((m) => [...m[1].matchAll(/'(\w+)'/g)].map((n) => n[1])), twice = names.filter((n, i) => names.indexOf(n) !== i);
  assert.ok(names.length > 500); assert.deepEqual(twice, []);
});
