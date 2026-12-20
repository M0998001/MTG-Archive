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

/** Owned copies that nothing has taken yet, by card and then printing. */
export type Pool = Map<string, Map<string, number>>;
export function poolOf(entries: Entry[], wanted?: Set<string>): Pool {
  const pool: Pool = new Map();
  for (const e of entries) {
    if (e.qty < 1 || (wanted && !wanted.has(e.oid))) continue;
    const m = pool.get(e.oid) ?? pool.set(e.oid, new Map()).get(e.oid)!;
    m.set(e.print, (m.get(e.print) ?? 0) + e.qty);
  }
  return pool;
}

const ORDER: Board[] = ['command', 'main', 'side'];
export const allocate = (cards: DeckCard[], entries: Entry[]): Allocation => fill(cards, poolOf(entries, new Set(cards.map((c) => c.oid))));

/**
 * Fill a deck from a pool, taking what it uses out of the pool.
 * @param strict a line that names a printing accepts no other
 * @param wanted for each printing, how many copies lists still to come name. A line happy with any printing takes spare copies first.
 */
export function fill(cards: DeckCard[], free: Pool, { strict = false, wanted }: { strict?: boolean; wanted?: Map<string, number> } = {}): Allocation {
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
    const m = free.get(c.oid), spare = (p: string) => (m?.get(p) ?? 0) - (wanted?.get(p) ?? 0);
    // The most spare first, and the order of the printings as a tie-break, so the answer doesn't depend on the order cards were logged in.
    const prints = strict && c.print ? [] : [...m?.keys() ?? []].sort((a, b) => spare(b) - spare(a) || (a < b ? -1 : 1));
    // First only copies nobody else has asked for. Then, if that wasn't enough, the list that comes first gets them.
    for (const pass of [true, false]) for (const print of prints) if (l.exact + l.other < c.qty) l.other += take(c.oid, print, Math.min(c.qty - l.exact - l.other, pass ? Math.max(0, spare(print)) : Infinity));
    // A line that doesn't name a printing is happy with any.
    if (!c.print) { l.exact += l.other; l.other = 0; }
    const got = l.exact + l.other;
    total += c.qty;
    have += got;
    if (got < c.qty) missing.set(c.oid, (missing.get(c.oid) ?? 0) + c.qty - got);
  }
  return { total, have, lines, missing };
}
