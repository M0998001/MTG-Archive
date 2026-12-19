// Suggestions while a name is being typed.
import { CARD, hasBack, plain, type Card, type CardDB, type Printing } from './cards.ts';
import { nameIndex } from './names.ts';
import { isSyntax, printTyped, simple } from './phrase.ts';

export interface Suggestion { card: Card; print: Printing; /** The other side is what was asked for. */ back?: boolean; /** A guess at a misspelled name. */ guess?: boolean }

interface Named { key: string; words: string; card: Card; face: number }
const cache = new WeakMap<CardDB, Named[]>();
function named(db: CardDB): Named[] {
  let l = cache.get(db);
  if (!l) {
    l = [];
    const add = (name: string, card: Card, face: number) => { const key = simple(name); if (key) l!.push({ key, words: ` ${key}`, card, face }); };
    for (const c of db.cards) {
      if (c.layout === 'art_series') continue;
      if (c.faces?.length) { c.faces.forEach((f, i) => add(f.name, c, i)); add(c.name, c, 0); } else add(c.name, c, 0);
    }
    for (const [n, c] of db.flavorNames()) add(n, c, 0);
    cache.set(db, l);
  }
  return l;
}

/** Exact names first, then a set and number, names that start this way, names with these words in any order, and guesses at spelling last. */
export function suggestCards(db: CardDB, text: string, limit = 5): Suggestion[] {
  const t = simple(text);
  if (t.length < 2 || isSyntax(text)) return [];
  const out: (Suggestion & { place: number })[] = [], seen = new Set<string>();
  const put = (card: Card, place: number, face = 0, print?: Printing) => {
    const key = `${card.oid}${print?.id ?? ''}`;
    if (seen.has(card.oid) || seen.has(key)) return;
    seen.add(key); if (!print) seen.add(card.oid);
    const p = print ?? db.defaultPrinting(card);
    out.push({ card, print: p, place, ...(face === 1 && hasBack(p) ? { back: true } : {}) });
  };
  const typed = printTyped(db, text);
  const list = named(db), words = t.split(' ').map((w) => ` ${w}`);
  const extra = (c: Card) => (c.flags & (CARD.extra | CARD.funny) ? 1 : 0);
  const hits: { n: Named; place: number }[] = [];
  for (const n of list) {
    // A token called just "Dragon" waits behind the cards people play.
    const place = n.key === t ? (extra(n.card) ? 2.5 : 0) : n.key.startsWith(t) ? 2 : words.every((w) => n.words.includes(w)) ? 3 : 9;
    if (place < 9) hits.push({ n, place });
  }
  hits.sort((a, b) => a.place - b.place || extra(a.n.card) - extra(b.n.card) || (a.place === 0 ? a.n.face - b.n.face : 0) || (a.n.card.rank ?? 1e9) - (b.n.card.rank ?? 1e9) || a.n.card.index - b.n.card.index);
  let i = 0;
  for (; i < hits.length && hits[i].place === 0; i++) put(hits[i].n.card, 0, hits[i].n.face);
  if (typed) put(typed.card, 1, 0, typed);
  for (; i < hits.length && out.length < limit; i++) put(hits[i].n.card, hits[i].place, hits[i].n.face);
  if (!out.length && plain(text).trim().length > 3) for (const m of nameIndex(db).match(text, limit)) if (m.score > 0.6 && !seen.has(m.card.oid)) { seen.add(m.card.oid); out.push({ card: m.card, print: db.defaultPrinting(m.card), place: 4, guess: true }); }
  return out.slice(0, limit).map(({ place: _, ...s }) => s);
}

/** Which side of a two-sided card a search was about, if it named the back. */
export function backNamed(card: Card, text: string): boolean {
  const t = simple(text), b = card.faces?.[1];
  return t.length > 2 && !!b && simple(b.name).includes(t) && !simple(card.faces![0].name).includes(t);
}
