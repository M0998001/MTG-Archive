// A large made-up collection, the same every time for the same card database: 10,000 stacks, many cards in several places, 40 binders and
// boxes with some names used twice, and 100 deck lists that want the same cards.
import { backup } from '../src/core/exporters.ts';
import { CARD, frontType, isExtra, type Card, type CardDB } from '../src/core/cards.ts';
import type { Binder, Deck, Entry, Goal, Tag } from '../src/store/types.ts';

export interface Big { entries: Entry[]; binders: Binder[]; decks: Deck[]; goals: Goal[]; tags: Tag[] }
export function bigCollection(db: CardDB, { stacks = 10_000, lists = 100, seed = 20261220 } = {}): Big {
  let s = seed % 2147483647; const rnd = (n: number) => { s = (s * 16807) % 2147483647; return s % n; }, pick = <T,>(l: T[]) => l[rnd(l.length)];
  let n = 0; const id = () => `${(++n).toString(16).padStart(8, '0')}-b16c-4000-8000-000000000000`;
  const playable = db.cards.filter((c) => !isExtra(c) && !(c.flags & CARD.funny)), known = [...playable].sort((a, b) => (a.rank ?? 1e6) - (b.rank ?? 1e6)), liked = known.slice(0, Math.ceil(known.length / 6));
  const binders: Binder[] = Array.from({ length: 40 }, (_, i) => ({ id: id(), kind: 'binder', name: i % 4 === 3 ? 'Trades' : i % 5 ? `Binder ${i}` : `Long box ${i}`, color: ['#c2452d', '#4f8f3a', '#23858a'][i % 3], order: i, added: 1, ...(i % 5 ? {} : { box: true }), ...(i % 7 ? {} : { shelf: `Shelf ${i / 7}` }) }));
  const tags: Tag[] = ['Signed', 'To trade', 'Lent', 'Keep', 'Sort later'].map((name) => ({ id: id(), kind: 'tag', name, added: 1 }));
  const entries: Entry[] = Array.from({ length: stacks }, (_, i) => {
    // Half are well-known cards, so plenty of names turn up in several places and printings.
    const c = i % 2 ? pick(liked) : pick(playable), p = db.printing(pick([...c.prints])), b = i % 9 ? pick(binders) : undefined;
    return { id: id(), kind: 'entry', print: p.id, oid: c.oid, name: c.name, set: p.set.code, num: p.number, qty: 1 + (i % 3 ? 0 : rnd(4)), finish: p.finishes & 1 ? 'nonfoil' : p.finishes & 2 ? 'foil' : 'etched', condition: pick(['NM', 'NM', 'LP', 'MP'] as const), lang: 'en', binder: b?.id ?? null, added: 1.7e12 + i * 1e5,
      ...(b && i % 5 ? { place: b.box ? { divider: pick(['White', 'Blue', 'Black', 'Red', 'Green', 'Lands']) } : { page: 1 + rnd(40), ...(rnd(2) ? { side: 'back' as const } : {}), pocket: 1 + rnd(9) } } : {}), ...(i % 17 ? {} : { tags: [pick(tags).id] }), ...(i % 23 ? {} : { note: `Note ${i}` }) };
  });
  const lead = known.filter((c) => /Legendary.*Creature/.test(frontType(c))).slice(0, 60), forests = db.byName('Forest')!;
  const line = (c: Card, qty: number, board: 'main' | 'command' = 'main') => ({ oid: c.oid, name: c.name, qty, board });
  const decks: Deck[] = Array.from({ length: lists }, (_, i) => {
    const big = i % 3 > 0, used = new Set<Card>([forests]), cards = [...(big && lead.length ? [line(pick(lead), 1, 'command')] : [])], want = big ? 63 : 9;
    for (let k = 0; used.size <= Math.min(want, liked.length - 1) && k < want * 4; k++) { const c = pick(liked); if (!used.has(c)) { used.add(c); cards.push(line(c, big ? 1 : 4)); } }
    const size = cards.reduce((k, c) => k + c.qty, 0); cards.push(line(forests, Math.max(1, (big ? 100 : 60) - size)));
    return { id: id(), kind: 'deck', name: `List ${i + 1}`, format: big ? 'commander' : 'modern', added: 1, edited: i, cards };
  });
  const goals: Goal[] = Array.from({ length: 4 }, (_, i) => ({ id: id(), kind: 'goal', name: `Goal ${i + 1}`, list: Array.from({ length: 300 }, () => { const c = pick(liked); return { oid: c.oid, name: c.name }; }), count: 'cards', variants: false, finish: 'any', pinned: i < 2, added: 1 }));
  return { entries, binders, decks, goals, tags };
}
export const bigBackup = (db: CardDB, o?: Parameters<typeof bigCollection>[1]) => { const b = bigCollection(db, o); return backup(b.entries, b.binders, b.decks, b.goals, [], [], b.tags); };
