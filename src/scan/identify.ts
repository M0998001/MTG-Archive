// Turns the text read from a card into a card and, where possible, its exact printing.
import { isExtra, type Card, type CardDB, type Printing } from '../core/cards.ts';
import { nameIndex } from '../core/names.ts';

export interface NameRead { card: Card; score: number; sure: boolean }

/** Pick the card named in a block of text from the top of the card. */
export function readName(db: CardDB, text: string): NameRead | null {
  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l.replace(/[^a-z]/gi, '').length >= 3);
  // A long name read almost perfectly is far better evidence than a short word that happens to match exactly.
  const weigh = (m: { card: Card; score: number }) => m.score - 0.6 / m.card.name.length;
  let best: { card: Card; score: number } | null = null, second = 0;
  for (const line of lines) {
    for (const m of nameIndex(db).match(line, 3)) {
      if (!best || weigh(m) > weigh(best)) { if (best && best.card !== m.card) second = Math.max(second, best.score - 0.1); best = m; }
      else if (m.card !== best.card) second = Math.max(second, weigh(m));
    }
  }
  if (!best || best.score < 0.66) return null;
  const letters = best.card.name.replace(/[^a-z]/gi, '').length;
  // Short names match noise easily, so they must be read almost perfectly.
  const bar = letters <= 4 ? 0.97 : letters <= 7 ? 0.84 : 0.74;
  return { ...best, sure: best.score >= bar && best.score - second >= (best.score > 0.93 ? 0.02 : 0.07) };
}

const loosen = (s: string) => s.toUpperCase().replace(/[OQD]/g, '0').replace(/[IL|]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2').replace(/G/g, '6');

/** Narrow a card's printings using the small print at the bottom. Returns the best group, or all of them if it said nothing useful. */
export function readPrinting(db: CardDB, card: Card, text: string): { prints: Printing[]; certain: boolean } {
  const all = card.prints.map((i) => db.printing(i));
  if (all.length === 1) return { prints: all, certain: true };
  const words = text.toUpperCase().split(/[^A-Z0-9/★†]+/).filter(Boolean);
  const codes = new Set(words.filter((w) => w.length >= 3 && w.length <= 5).map(loosen));
  // Numbers come as "0123", "123/280" or "R 0123".
  const nums = new Set(words.flatMap((w) => w.split('/').slice(0, 1)).map((w) => w.replace(/^[CURMTSL](?=\d)/, '')).filter((w) => /\d/.test(w)).map((w) => loosen(w).replace(/^0+/, '')));
  const year = /(?:©|\(C\)|™|&)?\s*(?:1993-)?((?:19|20)\d\d)\b/.exec(text)?.[1];
  const scored = all.map((p) => {
    let s = 0;
    if (codes.has(loosen(p.set.code)) || (p.set.code.length === 4 && /^[pt]/.test(p.set.code) && codes.has(loosen(p.set.code.slice(1))))) s += 2;
    if (nums.has(loosen(p.number.replace(/[^0-9a-z]/gi, '')).replace(/^0+/, ''))) s += 2;
    if (year && p.released.startsWith(year)) s += 1;
    return { p, s };
  });
  const top = Math.max(...scored.map((x) => x.s));
  if (top < 1) return { prints: all, certain: false };
  const prints = scored.filter((x) => x.s === top).map((x) => x.p);
  return { prints, certain: prints.length === 1 && top >= 2 };
}

export const likelyFirst = (db: CardDB, card: Card, prints: Printing[]): Printing =>
  prints.find((p) => p.index === card.defaultPrint) ?? prints[0] ?? db.defaultPrinting(card);
export { isExtra };
