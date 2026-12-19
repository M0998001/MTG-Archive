// Turns the text read from a card into a card and, where possible, its exact printing.
import { isExtra, PRINT, type Card, type CardDB, type Printing } from '../core/cards.ts';
import { nameIndex, type NameMatch } from '../core/names.ts';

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
  const weigh = (m: NameMatch) => m.score - 1.2 / m.letters;
  const found = new Map<Card, NameMatch>();
  for (const t of tries) for (const m of nameIndex(db).match(t.text, 3)) {
    const score = m.score - t.cost;
    if (score > (found.get(m.card)?.score ?? 0)) found.set(m.card, { ...m, score });
  }
  const [best, next] = [...found.values()].sort((x, y) => weigh(y) - weigh(x));
  if (!best || best.score < 0.66) return null;
  // Short names match noise easily, so they must be read almost perfectly.
  const bar = best.letters <= 4 ? 0.97 : best.letters <= 7 ? 0.84 : 0.74;
  const lead = next ? weigh(best) - weigh(next) : 1;
  return { card: best.card, score: best.score, sure: best.score >= bar && lead >= (best.score > 0.93 ? 0.02 : 0.07) };
}

const loosen = (s: string) => s.toUpperCase().replace(/[OQD]/g, '0').replace(/[IL|]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2').replace(/G/g, '6');

export interface PrintRead { prints: Printing[]; certain: boolean; /** The set is known, from its code or because the user said so. */ code: boolean; hints: Map<number, number>;
  /** The card isn't in the set the user chose. */
  outside?: boolean }
/** Narrow a card's printings using the small print at the bottom. Returns the best group, or all of them if it said nothing useful. */
export function readPrinting(db: CardDB, card: Card, text: string, lock?: string): PrintRead {
  const every = card.prints.map((i) => db.printing(i));
  const inSet = lock ? every.filter((p) => p.set.code === lock) : [];
  const all = lock ? inSet : every;
  // The user said which set they're scanning, and this card was never in it.
  if (!all.length) return { prints: [], certain: false, code: false, hints: new Map(), outside: true };
  if (all.length === 1) return { prints: all, certain: true, code: true, hints: new Map() };
  const words = text.toUpperCase().split(/[^A-Z0-9/★†]+/).filter(Boolean);
  const codes = new Set(words.filter((w) => w.length >= 3 && w.length <= 5).map(loosen));
  // Numbers come as "0123", "123/280" or "R 0123".
  const nums = new Set(words.flatMap((w) => w.split('/').slice(0, 1)).map((w) => w.replace(/^[CURMTSL](?=\d)/, '')).filter((w) => /\d/.test(w)).map((w) => loosen(w).replace(/^0+/, '')));
  const year = /(?:©|\(C\)|™|&)?\s*(?:1993-)?((?:19|20)\d\d)\b/.exec(text)?.[1];
  const scored = all.map((p) => {
    let s = 0, code = !!lock, number = false;
    if (codes.has(loosen(p.set.code)) || (p.set.code.length === 4 && /^[pt]/.test(p.set.code) && codes.has(loosen(p.set.code.slice(1))))) { s += 2; code = true; }
    if (nums.has(loosen(p.number.replace(/[^0-9a-z]/gi, '')).replace(/^0+/, ''))) { s += 2; number = true; }
    if (year && p.released.startsWith(year)) s += 1;
    return { p, s, code, number };
  });
  const hints = new Map(scored.filter((x) => x.s).map((x) => [x.p.index, x.s]));
  const top = Math.max(...scored.map((x) => x.s));
  if (top < 1) return { prints: all, certain: false, code: false, hints };
  const best = scored.filter((x) => x.s === top);
  // Without a set code, a number or year could belong to several sets, or be a misreading. Pass it on as a hint and let the artwork decide.
  if (!best.some((x) => x.code)) return { prints: all, certain: false, code: false, hints };
  // Both the set code and the number have to agree. A set code alone can be a misreading, so the artwork has to back it up.
  return { prints: best.map((x) => x.p), certain: best.length === 1 && best[0].number, code: true, hints };
}

export const likelyFirst = (db: CardDB, card: Card, prints: Printing[]): Printing =>
  prints.find((p) => p.index === card.defaultPrint) ?? prints[0] ?? db.defaultPrinting(card);
export { isExtra };

/** The same set and number with a promo stamp, or reprinted in The List: "MH3-45" for MH3 45, or "45p" in PMH3. */
function stampedCopy(a: Printing, b: Printing): boolean {
  const root = (p: Printing): string => {
    const list = /^([A-Z0-9]{3,5})-(\d+[a-z]?)$/.exec(p.number);
    if (list) return `${list[1].toLowerCase()}/${list[2]}`;
    const promo = /^(\d+)[ps]$/.exec(p.number);
    return promo && p.set.code[0] === 'p' ? `${p.set.code.slice(1)}/${promo[1]}` : `${p.set.code}/${p.number}`;
  };
  return root(a) === root(b);
}
const LOOK = PRINT.oldFrame | PRINT.borderless | PRINT.showcase | PRINT.fullArt | PRINT.extended | PRINT.whiteBorder;
export const lookOf = (p: Printing) => `${p.art}/${p.flags & LOOK}`;
/**
 * Other printings a camera can't tell from this one: same artwork, same frame, and the same small print apart from a stamp.
 * The user has the card in hand and can see the stamp, so these are offered rather than guessed at.
 */
export const lookalikes = (db: CardDB, p: Printing): Printing[] =>
  p.card.prints.map((i) => db.printing(i)).filter((x) => x.index !== p.index && (stampedCopy(x, p) || (lookOf(x) === lookOf(p) && x.set.code === p.set.code)));
