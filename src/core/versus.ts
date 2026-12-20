// Two deck lists side by side.
import type { Deck, DeckCard } from '../store/types.ts';

export interface Versus { oid: string; name: string; side: boolean; a: number; b: number }
/** Every card in either list with how many each has. The command zone counts as the main deck, and cards someone is only considering are left out. */
export function versus(a: Deck, b: Deck, nameOf: (c: DeckCard) => string): Versus[] {
  const out = new Map<string, Versus>();
  for (const [deck, k] of [[a, 'a'], [b, 'b']] as const) for (const c of deck.cards) {
    if (c.board === 'maybe') continue;
    const side = c.board === 'side', key = `${c.oid}/${side}`, v = out.get(key) ?? { oid: c.oid, name: nameOf(c), side, a: 0, b: 0 };
    v[k] += c.qty; out.set(key, v);
  }
  return [...out.values()].sort((x, y) => +x.side - +y.side || x.name.localeCompare(y.name));
}
