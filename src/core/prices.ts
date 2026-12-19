// What cards sell for, and how old each price is.
import type { Finish, Printing } from './cards.ts';
import type { Entry } from '../store/types.ts';

export interface RawPrices { taken: string; prints: string; from: number; market: number[][]; low: number[][]; since: number[][] }
const SLOT: Record<Finish, number> = { nonfoil: 0, foil: 1, etched: 2 };
export interface Price {
  /** TCGplayer's market price in cents: what copies have really been selling for. */
  market?: number;
  /** The cheapest listing, given only when there's no market price. Anyone can ask any price, so it never counts toward a total. */
  low?: number;
  /** The day the market price last moved, or the first day it was watched. */
  since?: Date;
  /** True when it hasn't moved since it was first watched, so the real date may be earlier. */
  atLeast?: boolean;
}

export class Prices {
  /** When they were copied from TCGplayer. */
  readonly taken: Date;
  private r: RawPrices;
  constructor(r: RawPrices) { this.r = r; this.taken = new Date(r.taken); }
  of(p: Printing, finish: Finish): Price {
    const k = SLOT[finish], i = p.index, market = this.r.market[k][i], low = this.r.low[k][i], since = this.r.since[k][i];
    // Days are counted in UTC, so read them back at midday to land on the same date everywhere.
    return { ...(market ? { market, since: new Date((since + 0.5) * 864e5), atLeast: since <= this.r.from } : {}), ...(low ? { low } : {}) };
  }
  /** The cheapest way to buy a card, in any printing and finish. */
  cheapest(prints: Printing[]): { print: Printing; finish: Finish; market: number } | undefined {
    let best: { print: Printing; finish: Finish; market: number } | undefined;
    for (const print of prints) for (const finish of ['nonfoil', 'foil', 'etched'] as Finish[]) { const { market } = this.of(print, finish); if (market && (!best || market < best.market)) best = { print, finish, market }; }
    return best;
  }
}

/** Older than this and something has gone wrong, since new prices come every day. */
export const STALE_HOURS = 40;
export const hoursOld = (taken: Date, now = Date.now()) => Math.max(0, (now - taken.getTime()) / 36e5);
export function ageText(taken: Date, now = Date.now()): string {
  const h = hoursOld(taken, now);
  if (h < 1) return 'less than an hour ago';
  if (h < 48) { const n = Math.round(h); return `${n} hour${n === 1 ? '' : 's'} ago`; }
  return `${Math.floor(h / 24)} days ago`;
}
export const money = (cents: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);

export interface Valued { entry: Entry; print?: Printing; price: Price; /** Copies times market price, or 0 if there isn't one. */ total: number }
export function valueOf(prices: Prices, entries: Entry[], printOf: (e: Entry) => Printing | undefined) {
  const rows = entries.map((entry): Valued => { const print = printOf(entry), price = print ? prices.of(print, entry.finish) : {}; return { entry, print, price, total: (price.market ?? 0) * entry.qty }; })
    .sort((a, b) => b.total - a.total || (b.price.low ?? 0) - (a.price.low ?? 0) || a.entry.added - b.entry.added);
  const count = (l: Valued[]) => l.reduce((n, r) => n + r.entry.qty, 0);
  return { rows, total: rows.reduce((n, r) => n + r.total, 0), priced: count(rows.filter((r) => r.price.market)), unpriced: count(rows.filter((r) => !r.price.market)) };
}
