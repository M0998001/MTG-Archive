import assert from 'node:assert/strict';
import { test } from 'node:test';
import { packPrecons } from '../scripts/precons.mjs';
import { asCopies, asDeck, faceOf, findPrecons, preconCards, preconList, type RawPrecons } from '../src/core/precons.ts';
import { sampleDB, samplePrecons } from './sample.ts';

const db = sampleDB(), raw = packPrecons(samplePrecons()) as unknown as RawPrecons, list = preconList(raw);

test('precons are packed newest first, without boxes that aren’t decks', () => {
  assert.deepEqual(list.map((p) => [p.name, p.format, p.size, p.leads]), [['Elven Sample', 'commander', 100, ['Lathril, Blade of the Elves']], ['Burning Sample', 'casual', 60, []]]);
});
test('a precon is found by name, commander, set or year, in any order', () => {
  for (const [q, n] of [['', 2], ['elven', 1], ['lathril', 1], ['2009 magic', 1], ['blade sample', 1], ['theme burn', 1], ['nothing like it', 0]] as const) assert.equal(findPrecons(list, q).length, n, q);
});
test('its cards come in the printings it was sold with, and a card that isn’t known is said so', () => {
  const l = preconCards(db, raw, 0), by = (n: string) => l.find((x) => x.name === n)!;
  assert.deepEqual([by('Lathril, Blade of the Elves').board, by('Lightning Bolt').print!.set.code, by('Forest').qty], ['command', 'm10', 96]);
  assert.equal(by('Sol Ring').print!.set.code, 'lcc', 'a wrong number still finds the card in that set');
  assert.equal(by('No Such Card').card, undefined);
  const d = asDeck(l); assert.deepEqual([d.length, d.reduce((n, c) => n + c.qty, 0), d.filter((c) => c.board === 'command').length], [4, 99, 1]);
  assert.equal(faceOf(l)!.card.name, 'Lathril, Blade of the Elves');
  assert.deepEqual(asCopies(l, 'b').map((c) => [c.qty, c.binder]), [[1, 'b'], [1, 'b'], [1, 'b'], [96, 'b']]);
  assert.deepEqual(asDeck(preconCards(db, raw, 1)).map((c) => [c.name, c.board, c.qty]), [['Lightning Bolt', 'main', 4], ['Mountain', 'main', 56], ['Fireball', 'side', 2]]);
});
test('a card in two parts goes by its own number', () => {
  const raw = packPrecons([{ ...samplePrecons()[0], cards: [{ name: 'One // Two', set_code: 'HOB', number: '71a', count: 1 }, { name: 'Three', set_code: 'HOB', number: '72a', count: 99 }] }]);
  assert.deepEqual(raw.cards.slice(1), ['hob 71 One // Two', 'hob 72a Three']);
});
