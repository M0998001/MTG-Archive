import assert from 'node:assert/strict';
import test from 'node:test';
import { piece } from '../src/playtest/decks.ts';
import { simulate } from '../src/playtest/game.ts';

// Choices a careful player makes, over many shuffles of the same two decks.
const made = (name: string, mana: string, mv: number, type: string, text: string, more = {}) => piece({ name, mana, mv, type, layout: 'normal', identity: 31, colors: 0, keywords: [], flags: 0, text, ...more } as never);
type Maker = () => ReturnType<typeof made>;
const island: Maker = () => made('Island', '', 0, 'Basic Land — Island', '({T}: Add {U}.)', { produces: 2, flags: 2 });
const gate: Maker = () => made('Slow Harbor', '', 0, 'Land', 'This land enters tapped.\n{T}: Add {U}.', { produces: 2 });
const body = (name: string, mana: string, mv: number, size: number): Maker => () => made(name, mana, mv, 'Creature — Beast', '', { power: String(size), toughness: String(size), colors: 2 });
const seat = (name: string, lands: Maker[], ...cards: Maker[]) => ({ name, identity: 31, gaps: [], command: [], library: Array.from({ length: 99 }, (_, i) => (i % 5 < 2 ? lands[(i >> 2) % lands.length]() : cards[i % cards.length]())) });
const games = (a: object, b: object, seeds = 30, rounds = 8) => Array.from({ length: seeds }, (_, s) => simulate([a, b] as never, s + 1, 0, true, rounds, true, false).frames.map((f) => f.event));

test('A creature is cast before something that only sits there', () => {
  const shrine: Maker = () => made('Quiet Shrine', '{2}{U}', 3, 'Enchantment', 'At the beginning of your upkeep, you gain 1 life.', { colors: 2 }), a = seat('A', [island], body('Ox', '{2}{U}', 3, 3), shrine), b = seat('B', [island], body('Cub', '{1}{U}', 2, 2));
  const early = (plain: boolean) => games({ ...a, plain }, b).filter((all) => { const ox = all.indexOf('A casts Ox.'), at = all.indexOf('A casts Quiet Shrine.'); return at >= 0 && (ox < 0 || at < ox); }).length;
  assert.ok(early(false) <= 3, `${early(false)} of 30`);
});

test('A counterspell is kept for something that matters', () => {
  const no: Maker = () => made('Counterspell', '{U}{U}', 2, 'Instant', 'Counter target spell.', { colors: 2 });
  const lines = games(seat('A', [island], no, body('Whale', '{4}{U}', 5, 5)), seat('B', [island], body('Shrimp', '{U}', 1, 1), body('Shark', '{3}{U}', 4, 4))).flat();
  assert.ok(lines.some((l) => l === 'A casts Counterspell targeting Shark.'));
  assert.ok(!lines.some((l) => l === 'A casts Counterspell targeting Shrimp.'));
});

test('A land that enters tapped is played when the mana is not needed', () => {
  const first = games(seat('A', [island, gate], body('Ox', '{2}{U}', 3, 3)), seat('B', [island], body('Cub', '{1}{U}', 2, 2)), 40, 2).map((all) => all.find((l) => /^A plays/.test(l)));
  const slow = first.filter((l) => l?.includes('Slow Harbor')).length;
  assert.ok(slow >= 28, `${slow} of 40`);
});
