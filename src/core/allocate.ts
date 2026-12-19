// Works out which owned copies fill which places in a deck, so one copy is never counted twice.
import { lineKey } from '../store/merge.ts';
import type { Board, DeckCard, Entry } from '../store/types.ts';

export interface Allocation {
  /** Cards the deck needs and how many of them the user has, across the command zone, main deck and sideboard. */
  total: number;
  have: number;
  /** For each line of the deck: owned copies of that very printing, and owned copies of another printing standing in. */
  lines: Map<string, { exact: number; other: number }>;
  /** Copies still needed, by card. */
  missing: Map<string, number>;
}

const ORDER: Board[] = ['command', 'main', 'side'];
export function allocate(cards: DeckCard[], entries: Entry[]): Allocation {
  const wanted = new Set(cards.map((c) => c.oid));
  const free = new Map<string, Map<string, number>>();
  for (const e of entries) {
    if (!wanted.has(e.oid)) continue;
    const m = free.get(e.oid) ?? free.set(e.oid, new Map()).get(e.oid)!;
    m.set(e.print, (m.get(e.print) ?? 0) + e.qty);
  }
  const lines = new Map(cards.map((c) => [lineKey(c), { exact: 0, other: 0 }]));
  const playing = ORDER.flatMap((b) => cards.filter((c) => c.board === b));
  const take = (oid: string, print: string, n: number) => {
    const m = free.get(oid), got = Math.min(n, m?.get(print) ?? 0);
    if (got) m!.set(print, m!.get(print)! - got);
    return got;
  };
  // Every line first gets the printing it names. What's left over then fills the gaps.
  for (const c of playing) if (c.print) lines.get(lineKey(c))!.exact = take(c.oid, c.print, c.qty);
  let total = 0, have = 0;
  const missing = new Map<string, number>();
  for (const c of playing) {
    const l = lines.get(lineKey(c))!;
    for (const print of free.get(c.oid)?.keys() ?? []) if (l.exact + l.other < c.qty) l.other += take(c.oid, print, c.qty - l.exact - l.other);
    // A line that doesn't name a printing is happy with any.
    if (!c.print) { l.exact += l.other; l.other = 0; }
    const got = l.exact + l.other;
    total += c.qty;
    have += got;
    if (got < c.qty) missing.set(c.oid, (missing.get(c.oid) ?? 0) + c.qty - got);
  }
  return { total, have, lines, missing };
}
