// Connects logged cards to the card database, including ones whose Scryfall id has since changed.
import type { CardDB, Printing } from './cards.ts';
import type { Entry } from '../store/types.ts';

/** What to store about a printing so it can be found, or at least named, later. */
export const refOf = (p: Printing) => ({ print: p.id, oid: p.card.oid, name: p.card.name, set: p.set.code, num: p.number });

/** The exact printing an entry is about, or undefined if it can't be told. Never a guess. */
export function printOf(db: CardDB, e: Pick<Entry, 'print' | 'oid' | 'set' | 'num'>): Printing | undefined {
  const direct = db.printById(e.print);
  if (direct) return direct;
  const moved = e.set && e.num ? db.printBySetNumber(e.set, e.num) : undefined;
  return moved?.card.oid === e.oid ? moved : undefined;
}
