// Trades between friends: which cards, and which of somebody's own stacks they come from. The swap itself happens in supabase/schema.sql.
import type { CardDB, Finish } from './cards.ts';
import type { Prices } from './prices.ts';
import { printOf, refOf } from './resolve.ts';
import type { Condition, Entry } from '../store/types.ts';

/** Copies of one card in a trade, never saying where they're kept. */
export interface Line { oid: string; print: string; name: string; set?: string; num?: string; finish: Finish; condition: Condition; lang: string; qty: number }
/** Copies somebody has, and whether any are up for trade. */
export interface Stack extends Line { trade: boolean }
export interface From { id: string; qty: number }

export const lineOf = (l: { print: string; finish: string; condition: string; lang: string }) => [l.print, l.finish, l.condition, l.lang].join('/');

/** What somebody could trade: the same copies in different places count together. What's in a trade binder comes first. */
export function stacks(db: CardDB, entries: Entry[], isTrade: (e: Entry) => boolean): Stack[] {
  const by = new Map<string, Stack>();
  for (const e of entries) {
    if (e.qty < 1) continue;
    const k = lineOf(e), had = by.get(k), trade = isTrade(e);
    if (had) { had.qty += e.qty; had.trade ||= trade; continue; }
    const p = printOf(db, e), r = p ? refOf(p) : undefined;
    by.set(k, { oid: r?.oid ?? e.oid, print: e.print, name: r?.name ?? e.name ?? 'Unknown card', set: r?.set ?? e.set, num: r?.num ?? e.num, finish: e.finish, condition: e.condition, lang: e.lang, qty: e.qty, trade });
  }
  return [...by.values()].sort((a, b) => Number(b.trade) - Number(a.trade) || a.name.localeCompare(b.name) || lineOf(a).localeCompare(lineOf(b)));
}

/** Set how many of a card are in one side of a trade. None takes it out. */
export function setLine(list: Line[], l: Line, qty: number): Line[] {
  const { oid, print, name, set, num, finish, condition, lang } = l, k = lineOf(l), next: Line = { oid, print, name, set, num, finish, condition, lang, qty }, i = list.findIndex((x) => lineOf(x) === k);
  if (qty < 1) return list.filter((x) => lineOf(x) !== k);
  return i < 0 ? [...list, next] : list.map((x, j) => (j === i ? next : x));
}

/**
 * Which stacks to hand cards over from: trade binders first, then cards in no binder, then the rest, leaving cards in marked pockets for last.
 * @returns what's missing in `short`. Nothing should be traded unless that's empty.
 */
export function pickFor(lines: Line[], entries: Entry[], isTrade: (e: Entry) => boolean): { picks: From[]; short: Line[] } {
  const rank = (e: Entry) => (isTrade(e) ? 0 : e.binder ? 2 : 1) + (e.place ? 0.5 : 0), picks: From[] = [], short: Line[] = [];
  for (const l of lines) {
    let need = l.qty;
    for (const e of entries.filter((x) => x.qty > 0 && lineOf(x) === lineOf(l)).sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id))) {
      if (!need) break;
      const qty = Math.min(need, e.qty);
      picks.push({ id: e.id, qty }); need -= qty;
    }
    if (need) short.push({ ...l, qty: need });
  }
  return { picks, short };
}

export const cardsIn = (l: Line[]) => l.reduce((n, x) => n + x.qty, 0);
/** Two Sol Ring, Lightning Bolt and 3 more. */
export function summary(l: Line[], most = 3): string {
  if (!l.length) return 'nothing';
  const say = l.slice(0, most).map((x) => `${x.qty > 1 ? `${x.qty} ` : ''}${x.name.split(' // ')[0]}`), more = cardsIn(l.slice(most));
  return more ? `${say.join(', ')} and ${more} more` : say.length > 1 ? `${say.slice(0, -1).join(', ')} and ${say.at(-1)}` : say[0];
}
/** Market value of one side in cents, and how many copies had no market price. */
export function worth(db: CardDB, prices: Prices, l: Line[]): { total: number; unpriced: number } {
  let total = 0, unpriced = 0;
  for (const x of l) { const p = db.printById(x.print), m = p && prices.of(p, x.finish).market; if (m) total += m * x.qty; else unpriced += x.qty; }
  return { total, unpriced };
}
