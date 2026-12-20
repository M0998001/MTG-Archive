import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forList, moveNote } from '../src/core/moves.ts';
import { versus } from '../src/core/versus.ts';
import type { Binder, Deck, DeckCard, Entry } from '../src/store/types.ts';

const entry = (id: string, qty: number, binder: string | null, more = {}) => ({ id, kind: 'entry', oid: id, print: id, qty, binder, finish: 'nonfoil', condition: 'NM', lang: 'en', added: 1, ...more }) as unknown as Entry;
const binder = (id: string, name: string) => ({ id, kind: 'binder', name, color: '#c2452d', order: 0, added: 1 }) as Binder;
const deck = (format: string, cards: DeckCard[]) => ({ id: 'd', kind: 'deck', name: 'D', format, cards, added: 1, edited: 1 }) as unknown as Deck;
const line = (oid: string, qty: number, board: DeckCard['board'] = 'main', print?: string) => ({ oid, qty, board, ...(print ? { print } : {}) }) as DeckCard;

test('a move says where cards come from, what loses its place, and what is there already', () => {
  const all = [binder('a', 'Trades'), binder('b', 'Elves')], cards = [entry('1', 3, 'a', { place: { page: 1, pocket: 1 } }), entry('2', 2, 'b'), entry('3', 1, null)];
  assert.deepEqual(moveNote(cards, all, 'Not in a binder', 'b'), { moving: 4, text: '3 from Trades and 1 from not in a binder. 3 cards will leave their page or divider. 2 cards are there already.' });
  assert.equal(moveNote(cards.slice(1, 2), all, 'Not in a binder', 'b').moving, 0);
  assert.equal(moveNote(cards, all, 'Not in a binder', null).moving, 5);
});

test('putting copies on a deck’s list stops at what the format allows', () => {
  const card = (oid: string, type = 'Artifact', text = '') => ({ oid, name: oid, type, text }) as never, held = (oid: string, qty: number, print = oid, type?: string, text?: string) => ({ card: card(oid, type, text), print: { id: print } as never, entry: entry(oid, qty, null) });
  const n = (d: Deck, h: ReturnType<typeof held>[]) => forList(d, h).add.map((x) => [x.print.id, x.qty]);
  assert.deepEqual(n(deck('commander', []), [held('ring', 3), held('forest', 20, 'f', 'Basic Land — Forest')]), [['ring', 1], ['f', 20]]);
  assert.deepEqual(n(deck('commander', [line('ring', 1)]), [held('ring', 3)]), [], 'one is on the list already');
  assert.deepEqual(n(deck('modern', [line('bolt', 1), line('bolt', 2, 'side')]), [held('bolt', 4)]), [['bolt', 1]], 'the sideboard counts');
  assert.deepEqual(n(deck('modern', [line('bolt', 4, 'maybe')]), [held('bolt', 2, 'x'), held('bolt', 4, 'y')]), [['x', 2], ['y', 2]], 'two printings share the limit');
});

test('two lists are compared by card, whatever the printing, and the commander counts', () => {
  const a = deck('commander', [line('lathril', 1, 'command'), line('forest', 10), line('forest', 5, 'main', 'p2'), line('ring', 1), line('maybe', 1, 'maybe')]), b = deck('commander', [line('lathril', 1), line('forest', 12), line('ring', 1, 'side')]);
  assert.deepEqual(versus(a, b, (c) => c.oid).map((v) => [v.oid, v.side, v.a, v.b]), [['forest', false, 15, 12], ['lathril', false, 1, 1], ['ring', false, 1, 0], ['ring', true, 0, 1]]);
});
