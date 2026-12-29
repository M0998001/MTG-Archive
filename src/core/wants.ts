// Turning what a deck is missing into wants.
import type { CardDB } from './cards.ts';
import { isBasic } from './formats.ts';

export interface Lack { oid: string; name: string; n: number }
export interface ToWant {
  /** What to add, so that each card is wanted at least as many times as it's missing. */
  add: { oid: string; name: string; by: number }[];
  copies: number;
  /** Cards already wanted often enough. */
  already: number;
  /** Basic lands, which nobody needs to trade for. */
  basics: number;
}

/** Adding the same deck twice changes nothing the second time. */
export function toWant(db: CardDB, lacking: Lack[], wants: { id: string; qty: number }[]): ToWant {
  const need = new Map<string, Lack>(), had = new Map(wants.map((w) => [w.id, w.qty])), out: ToWant = { add: [], copies: 0, already: 0, basics: 0 };
  for (const l of lacking) { const k = need.get(l.oid); need.set(l.oid, { ...l, n: l.n + (k?.n ?? 0) }); }
  for (const { oid, name, n } of need.values()) {
    const card = db.card(oid), by = n - (had.get(oid) ?? 0);
    // A card the database doesn't know can't be matched with anyone's.
    if (!card || n < 1) continue;
    if (isBasic(card)) out.basics += n;
    else if (by > 0) { out.add.push({ oid, name: card.name || name, by }); out.copies += by; } else out.already++;
  }
  return out;
}
