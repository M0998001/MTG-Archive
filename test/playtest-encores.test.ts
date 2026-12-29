import assert from 'node:assert/strict';
import test from 'node:test';
import { piece } from '../src/playtest/decks.ts';
import { simulate } from '../src/playtest/game.ts';

// Rules many older cards share, played with the cards' printed wording.
const made = (name: string, mana: string, mv: number, type: string, text: string, more = {}) => piece({ name, mana, mv, type, layout: 'normal', identity: 31, colors: 0, keywords: [], flags: 0, text, ...more } as never);
type Maker = () => ReturnType<typeof made>;
const LANDS: Maker[] = [['Plains', 'W', 1], ['Island', 'U', 2], ['Mountain', 'R', 8]].map(([n, m, b]) => () => made(String(n), '', 0, `Basic Land — ${n}`, `({T}: Add {${m}}.)`, { produces: b, flags: 2 }));
const body = (name: string, mana: string, mv: number, size: number, colors: number, text = '', type = 'Beast', keywords: string[] = []): Maker => () => made(name, mana, mv, `Creature — ${type}`, text, { power: String(size), toughness: String(size), colors, keywords });
const seat = (name: string, lands: Maker[], ...cards: Maker[]) => ({ name, identity: 31, gaps: [], command: [], library: Array.from({ length: 99 }, (_, i) => (i % 5 < 2 ? lands[(i >> 2) % lands.length]() : cards[i % cards.length]())) });
const heard = (seats: unknown[], line: RegExp, rounds = 10, seeds = 6): string[] => { const out: string[] = []; for (let s = 1; s <= seeds; s++) for (const f of simulate(seats as never, s, 0, true, rounds, true, false).frames) if (line.test(f.event)) out.push(f.event); return out; };
const [plains, island, mountain] = LANDS;
const ox = body('Ox', '{2}{W}', 3, 3, 1);

test('Creatures with banding attack together with one that has none', () => {
  const hero = body('Benalish Hero', '{W}', 1, 1, 1, "Banding (Any creatures with banding, and up to one without, can attack in a band. Bands are blocked as a group. If any creatures with banding you control are blocking or being blocked by a creature, you divide that creature's combat damage, not its controller, among any of the creatures it's being blocked by or is blocking.)", 'Human Soldier', ['Banding']);
  const pup = body('Pup', '{W}', 1, 2, 1), cub = body('Cub', '{1}{W}', 2, 2, 1);
  assert.ok(heard([seat('A', [plains], hero, pup, ox), seat('B', [plains], cub)], /^A attacks with a band/, 14, 12).length > 0);
  assert.equal(heard([seat('A', [plains], ox), seat('B', [plains], ox)], /band/).length, 0);
});

test('A spell aimed at one creature is copied for another', () => {
  const mage = body('Beamsplitter Mage', '{U}{R}', 2, 2, 10, 'Whenever you cast an instant or sorcery spell that targets only this creature, if you control one or more other creatures that spell could target, choose one of those creatures. Copy that spell. The copy targets the chosen creature.', 'Vedalken Wizard');
  const grow: Maker = () => made('Surge', '{R}', 1, 'Instant', 'Target creature gets +3/+3 until end of turn.', { colors: 8 });
  assert.ok(heard([seat('A', [island, mountain], mage, grow), seat('B', [plains], ox)], /Beamsplitter Mage copies Surge for/, 12, 10).length > 0);
});

test('A tax on attacking is paid before the attack', () => {
  const tax: Maker = () => made('War Tax', '{2}{U}', 3, 'Enchantment', "{X}{U}: This turn, creatures can't attack unless their controller pays {X} for each attacking creature they control.", { colors: 2 });
  const lines = heard([seat('A', [island], tax, body('Fish', '{1}{U}', 2, 2, 2)), seat('B', [plains], ox)], /War Tax/, 12);
  assert.ok(lines.some((l) => /^A pays for War Tax/.test(l)));
  assert.ok(lines.some((l) => /^B pays \d+ mana to attack/.test(l)));
});

test('A creature can be stopped from regenerating', () => {
  const jackal = body('Hurr Jackal', '{R}', 1, 1, 8, "{T}: Target creature can't be regenerated this turn.", 'Jackal'), skeleton = body('Bones', '{W}', 1, 1, 1, '{W}: Regenerate Bones.', 'Skeleton');
  assert.ok(heard([seat('A', [mountain], jackal, body('Ogre', '{1}{R}', 2, 2, 8)), seat('B', [plains], skeleton)], /Hurr Jackal/, 16, 12).length > 0);
});

test('The turn order can be turned around', () => {
  const engine: Maker = () => made('Aeon Engine', '{5}', 5, 'Artifact', "This artifact enters tapped.\n{T}, Exile this artifact: Reverse the game's turn order. (For example, if play had proceeded clockwise around the table, it now goes counterclockwise.)");
  let turned = 0;
  for (let s = 1; s <= 12 && !turned; s++) {
    const g = simulate([seat('A', [plains], engine, ox), seat('B', [plains], ox), seat('C', [plains], ox)] as never, s, 0, true, 10, true, false);
    const at = g.frames.findIndex((f) => /Aeon Engine.*order|order.*Aeon Engine/.test(f.event)); if (at < 0) continue;
    const after = g.frames.slice(at + 1).map((f) => /^([ABC]) (?:plays|casts|attacks|misses)/.exec(f.event)?.[1]).filter(Boolean).filter((q, i, all) => q !== all[i - 1]);
    if (after.indexOf('C') >= 0 && after.indexOf('B') > after.indexOf('C')) turned++;
  }
  assert.ok(turned > 0);
});

test('Damage from a spell can be turned back on whoever cast it', () => {
  const aegis: Maker = () => made('Aegis of Honor', '{W}', 1, 'Enchantment', '{1}: The next time an instant or sorcery spell would deal damage to you this turn, that spell deals that damage to its controller instead.', { colors: 1 });
  const zap: Maker = () => made('Zap', '{1}{R}', 2, 'Sorcery', 'Zap deals 5 damage to target player.', { colors: 8 });
  assert.ok(heard([seat('A', [plains], aegis, ox), seat('B', [mountain], zap)], /Aegis of Honor/, 12).some((l) => !/casts/.test(l)));
});
