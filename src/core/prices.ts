// What cards sell for, and how old each price is.
import { FINISH_BIT, type CardDB, type Finish, type Printing } from './cards.ts';
import type { DeckCard, Entry } from '../store/types.ts';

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

/** The finish a printing is bought in when none was asked for: regular if it comes in one, or whatever it does come in. */
export const usualFinish = (p: Printing): Finish => (['nonfoil', 'foil', 'etched'] as Finish[]).find((f) => p.finishes & FINISH_BIT[f]) ?? 'nonfoil';

export interface Tag { cents: number; /** It's the cheapest of several, rather than this one's own price. */ from?: boolean }
/** What a card in a deck costs: the printing chosen for it, or the cheapest there is if none was chosen or that one has no price. */
export function priceInDeck(db: CardDB, prices: Prices, c: Pick<DeckCard, 'oid' | 'print'>): Tag | undefined {
  const chosen = c.print ? db.printById(c.print) : undefined, own = chosen && prices.of(chosen, usualFinish(chosen)).market;
  if (own) return { cents: own };
  const card = db.card(c.oid), cheap = card && prices.cheapest(card.prints.map((i) => db.printing(i)))?.market;
  return cheap ? { cents: cheap, from: true } : undefined;
}

export interface DeckPrice {
  /** Cards at the printing chosen for them, or at their cheapest one if none was chosen. */
  total: number; counted: number;
  /** Cards whose chosen printing has no price, and what their cheapest editions would come to instead. Never part of the total. */
  standIn: number; standInCards: number;
  /** Cards with no price in any printing. */
  unpriced: number;
  /** Cards not owned: what their cheapest printings come to, and how many of them have no price at all. */
  gap: number; gapUnpriced: number; short: number;
}
export function deckPrice(db: CardDB, prices: Prices, cards: DeckCard[], missing: Map<string, number>): DeckPrice {
  const out: DeckPrice = { total: 0, counted: 0, standIn: 0, standInCards: 0, unpriced: 0, gap: 0, gapUnpriced: 0, short: 0 };
  const least = (oid: string) => { const c = db.card(oid); return c && prices.cheapest(c.prints.map((i) => db.printing(i)))?.market; };
  for (const c of cards) {
    if (c.board === 'maybe') continue;
    const chosen = c.print ? db.printById(c.print) : undefined, cheap = least(c.oid);
    const n = c.print ? chosen && prices.of(chosen, usualFinish(chosen)).market : cheap;
    if (n) { out.total += n * c.qty; out.counted += c.qty; } else if (cheap) { out.standIn += cheap * c.qty; out.standInCards += c.qty; } else out.unpriced += c.qty;
  }
  for (const [oid, n] of missing) { const cheap = least(oid); out.short += n; if (cheap) out.gap += cheap * n; else out.gapUnpriced += n; }
  return out;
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
