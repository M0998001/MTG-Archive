import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toWant } from '../src/core/wants.ts';
import { sampleDB } from './sample.ts';

const db = sampleDB(), id = (name: string) => db.cards.find((c) => c.name === name)!.oid;
const lack = (name: string, n: number) => ({ oid: id(name), name, n });
test('what a deck is missing becomes wants, topped up rather than added again', () => {
  const lacking = [lack('Lightning Bolt', 3), lack('Sol Ring', 1), lack('Lightning Bolt', 1), lack('Forest', 20), { oid: 'nobody-knows', name: 'Lost', n: 2 }];
  const first = toWant(db, lacking, []);
  assert.deepEqual([first.add.map((a) => [a.name, a.by]), first.copies, first.already, first.basics], [[['Lightning Bolt', 4], ['Sol Ring', 1]], 5, 0, 20], 'the same card in two places adds up, and basics stay off');
  const half = toWant(db, lacking, [{ id: id('Lightning Bolt'), qty: 1 }, { id: id('Sol Ring'), qty: 3 }]);
  assert.deepEqual([half.add.map((a) => [a.name, a.by]), half.copies, half.already], [[['Lightning Bolt', 3]], 3, 1]);
  const again = toWant(db, lacking, first.add.map((a) => ({ id: a.oid, qty: a.by }))); assert.deepEqual([again.copies, again.already], [0, 2], 'a second time changes nothing');
});
