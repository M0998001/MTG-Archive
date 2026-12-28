import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { piece } from '../src/playtest/decks.ts';
import { simulate } from '../src/playtest/game.ts';
import { plain } from '../src/playtest/film.ts';
import { VERSED, check, versed } from '../src/playtest/swaps.ts';

const table = readFileSync(new URL('../src/playtest/oneoffs.ts', import.meta.url), 'utf8');

test('Every one-off line names an entry that exists', () => {
  const missing = new Set<string>();
  for (const parts of Object.values(VERSED)) for (const [, , , text] of parts) for (const [, key] of text.matchAll(/DEED (\w+)/g)) if (!new RegExp(`^\\s+${key}: \\[`, 'm').test(table)) missing.add(key);
  assert.deepEqual([...missing], []);
});

test('No one-off entry is defined twice', () => {
  const keys = [...table.matchAll(/^\s+(\w+): \[(?:\(|-?[\d.]+,)/gm)].map((m) => m[1]);
  assert.deepEqual(keys.filter((k, i) => keys.indexOf(k) !== i), []);
});

test('A card whose text has changed keeps its older reading', () => {
  const [name, [[from]]] = Object.entries(VERSED).find(([, parts]) => parts[0][0] === 1 && parts[0][1] === 1)!;
  assert.equal(from, 1);
  assert.equal(versed(name, 'Something else entirely.'), 'Something else entirely.');
  assert.equal(versed('Not a card', 'Flying'), 'Flying');
  assert.notEqual(check('Draw a card.'), check('Draw two cards.'));
});

test('Finding a basic land with a ramp spell counts as searching the library', () => {
  const card = (name: string, mana: string, mv: number, type: string, text: string, more = {}) => ({ ...piece({ name, mana, mv, type, layout: 'normal', identity: 16, colors: 0, keywords: [], flags: 0, text, ...more } as never) });
  const land = () => card('Forest', '', 0, 'Basic Land — Forest', '({T}: Add {G}.)', { produces: 16, flags: 2 });
  const seat = (name: string, other: () => ReturnType<typeof card>) => ({ name, identity: 16, gaps: [], command: [], library: Array.from({ length: 99 }, (_, i) => (i % 2 ? land() : other())) });
  const probe = () => card('Watching Test', '{1}', 1, 'Artifact', 'Whenever an opponent searches their library, you gain 1 life.');
  const ramp = () => card('Rampant Growth', '{1}{G}', 2, 'Sorcery', 'Search your library for a basic land card, put that card onto the battlefield tapped, then shuffle.', { colors: 16 });
  const g = simulate([seat('A', probe), seat('B', ramp)] as never, 5, 0, true, 6, true, false);
  assert.ok(g.stats[1].searched > 0);
  assert.ok(g.frames.some((f) => /gains 1 life with Watching Test/.test(f.event)));
});

// Small decks of real wording, for the things a pilot decides.
const made = (name: string, mana: string, mv: number, type: string, text: string, more = {}) => piece({ name, mana, mv, type, layout: 'normal', identity: 31, colors: 0, keywords: [], flags: 0, text, ...more } as never);
const forest = () => made('Forest', '', 0, 'Basic Land — Forest', '({T}: Add {G}.)', { produces: 16, flags: 2 });
const seated = (name: string, ...cards: (() => ReturnType<typeof made>)[]) => ({ name, identity: 31, gaps: [], command: [], library: Array.from({ length: 99 }, (_, i) => (i % 5 < 2 ? forest() : cards[i % cards.length]())) });
const play = (seats: unknown[], seed: number, rounds: number) => simulate(seats as never, seed, 0, true, rounds, true, false);

test('A card exiled until the end of your next turn can still be played then', () => {
  const later = () => made('Late Bloomer', '{2}', 2, 'Artifact', 'At the beginning of your end step, exile the top card of your library. Until the end of your next turn, you may play that card.');
  const now = () => made('Early Bird', '{2}', 2, 'Artifact', 'At the beginning of your end step, exile the top card of your library. You may play that card this turn.');
  const from = (c: typeof later) => play([seated('A', c), seated('B', forest)], 3, 9).frames.filter((f) => /^A .* from exile/.test(f.event)).length;
  assert.ok(from(later) > 2);
  assert.equal(from(now), 0);
});

test('"Mana value X or less" is minded by something that hits everything', () => {
  const sweep = () => made('Small Sweep', '{X}', 0, 'Sorcery', 'Destroy each creature with mana value X or less.');
  const small = () => made('Pup', '{G}', 1, 'Creature — Dog', '', { power: '3', toughness: '1', colors: 16 }), big = () => made('Oak', '{3}{G}', 4, 'Creature — Treefolk', '', { power: '3', toughness: '6', colors: 16 });
  let swept = 0;
  for (let seed = 1; seed < 30; seed++) {
    const g = play([seated('A', sweep), seated('B', small, big)], seed, 8), oaks = (f: (typeof g.frames)[number]) => f.table[1].board.reduce((n, x) => n + (Number(/^(\d+) × Oak/.exec(x)?.[1] ?? 0)), 0);
    for (const [i, f] of g.frames.entries()) { const x = /^A casts Small Sweep · X = (\d+)/.exec(f.event); if (!x || +x[1] > 3) continue; const from = g.frames.slice(0, i).findLast((b) => !/Small Sweep/.test(b.event))!; if (!oaks(from)) continue; swept++; assert.equal(oaks(f), oaks(from)); }
  }
  assert.ok(swept > 0);
});

test('Attackers who aren’t needed to finish somebody go for somebody else', () => {
  const bear = () => made('Bear', '{1}', 1, 'Creature — Bear', 'Haste', { power: '6', toughness: '2', keywords: ['Haste'] });
  let split = 0; for (let seed = 1; seed < 20 && !split; seed++) split += play([seated('A', bear), seated('B', forest), seated('C', forest)], seed, 20).frames.filter((f) => /^A also sends .* at [BC]\.$/.test(f.event)).length;
  assert.ok(split > 0);
});

test('What is shown on the table reads like a sentence', () => {
  assert.equal(plain('Bear puts 1 +1/+1 on Bear.'), 'Bear gets a +1/+1 counter.');
  assert.equal(plain('Ajani puts 2 +1/+1 on Bear.'), 'Ajani puts 2 +1/+1 counters on Bear.');
  assert.equal(plain('A creates 1 × Elf with Lathril.'), 'A creates an Elf with Lathril.');
  assert.equal(plain('A creates 3 × Elf with Lathril.'), 'A creates 3 Elf tokens with Lathril.');
  assert.equal(plain('Atarka splits 5 damage between Bear.'), 'Atarka deals 5 damage to Bear.');
  assert.equal(plain('Atarka splits 5 damage between Bear and Elf.'), 'Atarka splits 5 damage between Bear and Elf.');
  assert.equal(plain('A draws 1 with Opt.'), 'A draws a card with Opt.');
});

test('A generic cost leaves the only Forest for the green card in hand', () => {
  const plains = () => made('Plains', '', 0, 'Basic Land — Plains', '({T}: Add {W}.)', { produces: 1, flags: 2 });
  const rock = () => made('Plain Stone', '{1}', 1, 'Artifact', '{2}, {T}: You gain 1 life.'), elf = () => made('Green Friend', '{G}', 1, 'Creature — Elf', '', { power: '1', toughness: '1', colors: 16 });
  let both = 0; const seat = { name: 'A', identity: 31, gaps: [], command: [], library: Array.from({ length: 99 }, (_, i) => (i % 2 ? (i % 6 === 1 ? forest() : plains()) : i % 4 ? rock() : elf())) };
  for (let seed = 1; seed < 15; seed++) for (const [, b, film] of play([seat, seated('B', forest)], seed, 6).film.map((b, i, all) => [i, b, all] as const)) {
    const me = b.sides[0]; if (b.active !== 1 || b.kind !== 'turn') continue; both++;
    // At the end of its turn nobody sits on a green card with a Plains untapped and the Forest tapped for nothing green.
    const open = (n: string) => me.field.filter((x) => x.name === n && !x.tapped).length;
    if (me.hand.some((c) => c.name === 'Green Friend') && me.field.some((x) => x.name === 'Forest') && !film.some((o) => o.round === b.round && o.text === 'A casts Green Friend.')) assert.ok(!(open('Plains') && !open('Forest')) || b.round < 2);
  }
  assert.ok(both > 20);
});
