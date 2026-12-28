import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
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
