// Turns the text read from a card into a card and, where possible, its exact printing.
import { isExtra, type Card, type CardDB, type Printing } from '../core/cards.ts';
import { nameIndex } from '../core/names.ts';

export interface NameRead { card: Card; score: number; sure: boolean }

/** Pick the card named in a block of text from the top of the card. */
export function readName(db: CardDB, text: string): NameRead | null {
  const tries: { text: string; cost: number }[] = [];
  for (const line of text.split('\n')) {
    if (line.replace(/[^a-z]/gi, '').length >= 3) tries.push({ text: line, cost: 0 });
    // Frame texture often reads as stray symbols around a clean word, so try the clean stretches alone too.
    const parts = line.split(/[^A-Za-z',.\- ]+|\s[-.,']+\s|\s(?=[A-Za-z]{1,2}(?:\s|$))/).map((x) => x.trim()).filter((x) => x.replace(/[^a-z]/gi, '').length >= 4);
    for (const part of parts) if (part !== line.trim()) tries.push({ text: part, cost: 0.03 });
  }
  // A long name read almost perfectly is far better evidence than a short word that happens to match exactly.
  const weigh = (m: { card: Card; score: number }) => m.score - 1.2 / m.card.name.split(' // ')[0].length;
  const found = new Map<Card, { card: Card; score: number }>();
  for (const t of tries) for (const m of nameIndex(db).match(t.text, 3)) {
    const score = m.score - t.cost;
    if (score > (found.get(m.card)?.score ?? 0)) found.set(m.card, { card: m.card, score });
  }
  const [best, next] = [...found.values()].sort((x, y) => weigh(y) - weigh(x));
  if (!best || best.score < 0.66) return null;
  const letters = best.card.name.split(' // ')[0].replace(/[^a-z]/gi, '').length;
  // Short names match noise easily, so they must be read almost perfectly.
  const bar = letters <= 4 ? 0.97 : letters <= 7 ? 0.84 : 0.74;
  const lead = next ? weigh(best) - weigh(next) : 1;
  return { ...best, sure: best.score >= bar && lead >= (best.score > 0.93 ? 0.02 : 0.07) };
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
    let s = 0, code = false;
    if (codes.has(loosen(p.set.code)) || (p.set.code.length === 4 && /^[pt]/.test(p.set.code) && codes.has(loosen(p.set.code.slice(1))))) { s += 2; code = true; }
    if (nums.has(loosen(p.number.replace(/[^0-9a-z]/gi, '')).replace(/^0+/, ''))) s += 2;
    if (year && p.released.startsWith(year)) s += 1;
    return { p, s, code };
  });
  const top = Math.max(...scored.map((x) => x.s));
  if (top < 1) return { prints: all, certain: false };
  const best = scored.filter((x) => x.s === top);
  // Without a set code, a number or year could belong to several sets, or be a misreading. Let the artwork decide, unless there are too many to compare.
  if (!best.some((x) => x.code) && all.length <= 48) return { prints: all, certain: false };
  return { prints: best.map((x) => x.p), certain: best.length === 1 && best[0].code };
}

export const likelyFirst = (db: CardDB, card: Card, prints: Printing[]): Printing =>
  prints.find((p) => p.index === card.defaultPrint) ?? prints[0] ?? db.defaultPrinting(card);
export { isExtra };
