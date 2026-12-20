// What moving some cards, or putting them on a deck's list, would do. Said beforehand.
import type { Card, Printing } from './cards.ts';
import { copyLimit, ruleFor } from './formats.ts';
import type { Binder, Deck, Entry } from '../store/types.ts';
import { binderLabel } from './binders.ts';

const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;
/** Where the cards are now, and how many would leave a place. Cards already in the binder don't move. */
export function moveNote(cards: Entry[], binders: Binder[], none: string, to?: string | null): { moving: number; text: string } {
  const going = to === undefined ? cards : cards.filter((e) => e.binder !== to), sum = (l: Entry[]) => l.reduce((n, e) => n + e.qty, 0), moving = sum(going), stay = sum(cards) - moving;
  const from = new Map<string | null, number>(); for (const e of going) from.set(e.binder, (from.get(e.binder) ?? 0) + e.qty);
  const name = (id: string | null) => { const b = binders.find((x) => x.id === id); return b ? binderLabel(b, binders) : none.toLowerCase(); };
  const list = [...from].sort((a, b) => b[1] - a[1]), shown = list.slice(0, 3).map(([id, n]) => `${n.toLocaleString('en-US')} from ${name(id)}`), rest = list.length - shown.length, placed = sum(going.filter((e) => e.place));
  return { moving, text: [moving > 0 && `${[...shown, ...(rest ? [`the others from ${many(rest, 'more place')}`] : [])].join(', ').replace(/, ([^,]*)$/, ' and $1')}.`, placed > 0 && `${many(placed, 'card')} will leave ${placed === 1 ? 'its' : 'their'} page or divider.`, stay > 0 && `${many(stay, 'card')} ${stay === 1 ? 'is' : 'are'} there already.`].filter(Boolean).join(' ') };
}

/** A card, with the copies it stands for if it's one of the user's own. */
export interface Held { card: Card; print: Printing; entry?: Entry }

/** How many of each would go on the list: as many as were picked, up to what the format allows in one deck. */
export function forList(deck: Deck, held: Held[]): { card: Card; print: Printing; qty: number }[] {
  const out = new Map<string, { card: Card; print: Printing; qty: number }>(), rule = ruleFor(deck.format), had = new Map<string, number>();
  for (const c of deck.cards) if (c.board !== 'maybe') had.set(c.oid, (had.get(c.oid) ?? 0) + c.qty);
  for (const h of held) {
    const key = h.print.id, want = h.entry?.qty ?? 1, room = copyLimit(h.card, rule) - (had.get(h.card.oid) ?? 0), qty = Math.max(0, Math.min(want, room));
    if (!qty) continue;
    had.set(h.card.oid, (had.get(h.card.oid) ?? 0) + qty);
    const at = out.get(key); if (at) at.qty += qty; else out.set(key, { card: h.card, print: h.print, qty });
  }
  return [...out.values()];
}
