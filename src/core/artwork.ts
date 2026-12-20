// Which picture files a deck needs. Copies, and cards shared with another deck, share one file.
import { hasBack, imageUrl, PRINT, type CardDB } from './cards.ts';
import type { DeckCard } from '../store/types.ts';

export interface Pictures { urls: string[]; /** Cards whose picture Scryfall doesn't have yet. */ none: number }
export function picturesFor(db: CardDB, cards: DeckCard[]): Pictures {
  const urls = new Set<string>(), none = new Set<string>();
  for (const c of cards) {
    const card = c.board === 'maybe' ? undefined : db.card(c.oid), p = card && ((c.print && db.printById(c.print)) || db.defaultPrinting(card));
    if (!p) continue;
    if (p.flags & PRINT.noImage) { none.add(p.id); continue; }
    urls.add(imageUrl(p, 'normal'));
    if (hasBack(p)) urls.add(imageUrl(p, 'normal', 'back'));
  }
  return { urls: [...urls], none: none.size };
}
/** About how big a picture is, until there are some here to go by. Measured in test/real.mjs. */
export const USUAL = 80_000;
export const megabytes = (n: number) => (n < 1e6 ? 'less than 1 MB' : `${n < 9.5e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') : Math.round(n / 1e6)} MB`);
