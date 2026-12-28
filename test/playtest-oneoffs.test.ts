import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { piece } from '../src/playtest/decks.ts';
import { simulate } from '../src/playtest/game.ts';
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
