// A plan for making a Commander deck better: what to take out, what to put in for it, and what that costs.
import type { Deck } from '../store/types.ts';
import { CARD, frontType, type Card, type CardDB } from './cards.ts';
import { checkDeck, resolve, ruleFor } from './formats.ts';
import { analyze, ranked, rolesOf, weakest, type Suggestion } from './suggest.ts';

type List = Pick<Deck, 'cards' | 'format'>;
export interface Swap {
  out: Card; in: Card;
  /** Why the one is leaving, and what the other brings. */
  why: string; brings: string;
  /** What it costs to buy, in cents. 0 if the user has one free. */
  cents: number; owned: boolean;
}
export interface UpgradeOptions {
  /** Copies of each card that are free for this deck. */
  free: Map<string, number>;
  /** What buying one costs. Undefined if there's no price, and then it's never suggested. */
  price: (c: Card) => number | undefined;
  /** The most to spend in all, in cents. At 0, only cards the user has. */
  budget: number;
  /** Cards on Wizards' Game Changers list can move a deck up a bracket, so they're asked for. */
  changers?: boolean;
  limit?: number;
}
/** Swapping makes sense where a deck is one of each card around a commander, and full. */
export const upgradable = (db: CardDB, deck: List) => { const r = ruleFor(deck.format); return r.command === 'commander' && r.exact === true && resolve(db, deck).some((d) => d.board === 'command') && resolve(db, deck).filter((d) => d.board === 'main').length >= 20; };

const isLand = (c: Card) => /\bLand\b/.test(frontType(c));
/** A swap has to be worth this much, or the deck is as well off as it was. */
const WORTH = 0.9;

export function upgrades(db: CardDB, deck: List, { free, price, budget, changers = false, limit = 10 }: UpgradeOptions): Swap[] {
  if (!upgradable(db, deck)) return [];
  const was = new Set(checkDeck(db, deck.cards, deck.format).issues.map((i) => i.text)), why = new Map(weakest(db, deck, analyze(db, deck), 999).map((w) => [w.card.oid, w.reason]));
  const ok = (c: Card) => !isLand(c) && (changers || !(c.flags & CARD.gameChanger));
  const has = (c: Card) => (free.get(c.oid) ?? 0) > 0;
  let now: List = { cards: deck.cards, format: deck.format };
  // Looking through every card once is enough. After that, only the best of them are weighed again as the deck changes.
  const start = analyze(db, now), all = ranked(db, now, start, { owned: free, ownedOnly: budget <= 0 }).filter((s) => ok(s.card) && (has(s.card) || (price(s.card) ?? Infinity) <= budget));
  const pool = new Map([...all.slice(0, 250), ...all.filter((s) => has(s.card)).slice(0, 150)].map((s) => [s.card.oid, 1]));
  const added = new Set<string>(), out: Swap[] = [];
  let left = budget;
  while (out.length < limit) {
    const a = analyze(db, now), room = new Map(a.roles.map((r) => [r.role, r.want ? r.have - r.want : 1]));
    const score = (l: List, of: Map<string, number>) => ranked(db, l, analyze(db, l), { owned: of, ownedOnly: true });
    // Each card in the deck is judged the way a card outside it is: by what it would bring to the deck without it.
    const old = resolve(db, now).filter((d) => d.board === 'main' && d.qty === 1 && !isLand(d.card) && !added.has(d.oid))
      .map((d) => ({ card: d.card, roles: rolesOf(db, d.card), s: score({ ...now, cards: now.cards.filter((c) => c.oid !== d.oid || c.board !== 'main') }, new Map([[d.oid, 1]]))[0]?.score ?? 0 })).sort((x, y) => x.s - y.s);
    const fresh: Suggestion[] = ranked(db, now, a, { owned: pool, ownedOnly: true });
    let best: { swap: Swap; v: number } | undefined;
    for (const s of fresh) {
      const mine = has(s.card), cents = mine ? 0 : price(s.card);
      if (cents === undefined || cents > left) continue;
      if (best && s.score - (old[0]?.s ?? 0) < best.v) continue;
      for (const o of old) {
        // Nothing the deck is short of leaves, unless what comes in does the same job.
        if (o.roles.some((r) => r !== 'land' && (room.get(r) ?? 1) <= 0 && !s.roles.includes(r))) continue;
        const gain = s.score - o.s - 0.25 * Math.max(0, s.card.mv - o.card.mv);
        // Money is best spent where it does the most, and a card at hand beats one to buy.
        const v = gain - (budget ? 1.4 * (cents / budget) : 0) + (mine ? 0.5 : 0);
        if (gain >= WORTH && (!best || v > best.v)) best = { v, swap: { out: o.card, in: s.card, why: why.get(o.card.oid) ?? 'Does less for this deck', brings: s.reasons.slice(0, 2).join('. '), cents, owned: mine } };
      }
    }
    if (!best || best.v <= 0) break;
    const { swap } = best, next = applySwaps(now, [swap]);
    pool.delete(swap.in.oid);
    // The list that comes out of it has the last word.
    if (checkDeck(db, next.cards, next.format).issues.some((i) => !was.has(i.text))) continue;
    now = next; added.add(swap.in.oid); left -= swap.cents; out.push(swap);
  }
  return out;
}
export const applySwaps = <T extends List>(deck: T, swaps: Pick<Swap, 'out' | 'in'>[]): T => {
  const by = new Map(swaps.map((s) => [s.out.oid, s.in]));
  return { ...deck, cards: deck.cards.map((c) => { const n = c.board === 'main' ? by.get(c.oid) : undefined; return n ? { oid: n.oid, name: n.name, board: 'main', qty: c.qty } : c; }) };
};
/** Copies that aren't in another of the user's decks. */
export function spare(owned: Map<string, number>, decks: Deck[], id: string): Map<string, number> {
  const out = new Map(owned);
  for (const d of decks) if (d.id !== id) for (const c of d.cards) if (c.board !== 'maybe' && out.has(c.oid)) out.set(c.oid, out.get(c.oid)! - c.qty);
  return new Map([...out].filter(([, n]) => n > 0));
}
