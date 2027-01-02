import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Compactor } from '../scripts/compact.mjs';
import { resolveTags } from '../scripts/tags.mjs';
import { CardDB, type Card } from '../src/core/cards.ts';
import { checkDeck } from '../src/core/formats.ts';
import { applySwaps, spare, upgradable, upgrades } from '../src/core/upgrade.ts';
import { mentions } from '../src/core/suggest.ts';
import type { Deck, DeckCard } from '../src/store/types.ts';
import { sampleSets, sampleTags, scryfallCards } from './sample.ts';

/** The sample cards, 70 plain creatures nobody plays, and 12 Elves that make mana and everybody plays. The last one is a Game Changer. */
function bigger(): CardDB {
  const all = scryfallCards(), elf = all.find((c) => c.name === 'Llanowar Elves'), id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const like = (name: string, n: number, more: object) => ({ ...elf, name, id: id(n), oracle_id: id(n + 500), illustration_id: id(n + 900), collector_number: String(600 + n), ...more });
  const dull = Array.from({ length: 70 }, (_, i) => like(`Dull Beast ${i}`, i, { type_line: 'Creature — Beast', oracle_text: '', produced_mana: undefined, mana_cost: '{3}{G}', cmc: 4, edhrec_rank: 25000 + i }));
  const good = Array.from({ length: 12 }, (_, i) => like(`Good Elf ${i}`, 100 + i, { edhrec_rank: 40 + i, ...(i === 11 ? { game_changer: true } : {}) }));
  const tags = sampleTags().map((t) => (t.taggings.some((x) => x.oracle_id === elf.oracle_id) ? { ...t, taggings: [...t.taggings, ...good.map((g) => ({ oracle_id: g.oracle_id }))] } : t));
  const c = new Compactor(); for (const x of [...all, ...dull, ...good]) c.add(x);
  const r = c.finish(sampleSets() as never, resolveTags(tags) as never);
  return new CardDB(JSON.parse(JSON.stringify(r.cards)), JSON.parse(JSON.stringify(r.prints)));
}
const db = bigger(), line = (name: string, qty = 1, board: DeckCard['board'] = 'main'): DeckCard => { const c = db.byName(name)!; assert.ok(c, name); return { oid: c.oid, name: c.name, board, qty }; };
const deck = { format: 'commander', cards: [line('Lathril, Blade of the Elves', 1, 'command'), ...Array.from({ length: 62 }, (_, i) => line(`Dull Beast ${i}`)), line('Forest', 37)] };
const price = (c: Card) => (c.name.startsWith('Good Elf') ? 500 : undefined), none = new Map<string, number>(), good = (l: { in: Card }[]) => l.filter((s) => s.in.name.startsWith('Good Elf')).length;

test('a plan stays within its budget, and the deck stays whole and legal', () => {
  assert.ok(upgradable(db, deck));
  const s = upgrades(db, deck, { free: none, price, budget: 2100 }), next = applySwaps(deck, s);
  assert.equal(good(s), 4, 'four at $5 each'); assert.ok(s.reduce((n, x) => n + x.cents, 0) <= 2100);
  assert.ok(s.every((x) => x.out.name.startsWith('Dull Beast') && x.why && x.brings));
  assert.deepEqual([checkDeck(db, next.cards, 'commander').legal, next.cards.reduce((n, c) => n + c.qty, 0), next.cards.find((c) => c.name === 'Forest')!.qty], [true, 100, 37]);
  assert.equal(deck.cards.filter((c) => c.name!.startsWith('Good')).length, 0, 'the deck itself isn’t touched');
});
test('cards at hand come first and cost nothing, and without a budget nothing else is offered', () => {
  const mine = new Map([line('Good Elf 3'), line('Good Elf 5')].map((c) => [c.oid, 1]));
  const free = upgrades(db, deck, { free: mine, price, budget: 0 });
  assert.deepEqual(free.map((s) => [s.in.name, s.owned, s.cents]).sort(), [['Good Elf 3', true, 0], ['Good Elf 5', true, 0]]);
  const both = upgrades(db, deck, { free: mine, price, budget: 500 });
  assert.deepEqual([both.filter((s) => s.owned).length, both.filter((s) => !s.owned).length], [2, 1]);
});
test('a card without a price isn’t offered, and a Game Changer only when asked for', () => {
  assert.equal(upgrades(db, deck, { free: none, price: () => undefined, budget: 99999 }).length, 0);
  const names = (changers: boolean) => upgrades(db, deck, { free: none, price, budget: 99999, changers, limit: 12 }).map((s) => s.in.name);
  assert.ok(!names(false).includes('Good Elf 11')); assert.ok(names(true).includes('Good Elf 11'));
});
test('a deck that can’t be swapped one for one is left alone', () => {
  assert.ok(!upgradable(db, { ...deck, format: 'casual' })); assert.ok(!upgradable(db, { ...deck, cards: deck.cards.slice(1) })); assert.ok(!upgradable(db, { ...deck, cards: deck.cards.slice(0, 5) }));
});
test('copies in other decks aren’t spare', () => {
  const other = { id: 'b', cards: [line('Good Elf 1'), line('Good Elf 2', 1, 'maybe')] } as unknown as Deck;
  assert.deepEqual([...spare(new Map([[line('Good Elf 1').oid, 1], [line('Good Elf 2').oid, 1]]), [other], 'a').keys()], [line('Good Elf 2').oid]);
});
test('a creature that only names itself isn’t about its own type', () => {
  const c = { ...db.byName('Dull Beast 1')!, name: 'Questing Beast', text: 'Questing Beast can’t be blocked.' } as Card, d = { ...c, text: 'Other Beasts you control get +1/+1.' } as Card;
  assert.deepEqual([mentions(c, 'Beast'), mentions(d, 'Beast')], [false, true]);
});
