// Finds the card whose name best matches some imperfect text, such as a camera reading or a typo.
import { CARD, plain, type Card, type CardDB } from './cards.ts';

const letters = (s: string) => plain(s).replace(/[^a-z0-9]/g, '');

interface Entry { key: string; card: Card; penalty: number }
export interface NameMatch { card: Card; score: number; /** Letters in the name that matched, which may be one face of the card. */ letters: number }

/** Layouts whose second name is printed at the top of the card's other side. */
const TWO_SIDED = new Set(['transform', 'modal_dfc', 'double_faced_token', 'reversible_card', 'meld']);

/**
 * Edit distance between `name` and the closest stretch of `text`, with where that stretch ends.
 * Text before and after the stretch is free, since camera readings pick up mana symbols and borders.
 */
export function closestStretch(name: string, text: string): { dist: number; start: number; end: number } {
  const n = name.length, m = text.length;
  let prev = new Array<number>(m + 1).fill(0);
  let from = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) {
    const cur = new Array<number>(m + 1);
    const f = new Array<number>(m + 1);
    cur[0] = i; f[0] = 0;
    for (let j = 1; j <= m; j++) {
      const sub = prev[j - 1] + (name[i - 1] === text[j - 1] ? 0 : 1);
      const del = prev[j] + 1, ins = cur[j - 1] + 1;
      if (sub <= del && sub <= ins) { cur[j] = sub; f[j] = from[j - 1]; }
      else if (del <= ins) { cur[j] = del; f[j] = from[j]; }
      else { cur[j] = ins; f[j] = f[j - 1]; }
    }
    prev = cur; from = f;
  }
  let end = 0;
  for (let j = 1; j <= m; j++) if (prev[j] < prev[end]) end = j;
  return { dist: prev[end], start: from[end], end };
}

export class NameIndex {
  private entries: Entry[] = [];
  private grams = new Map<string, number[]>();

  constructor(db: CardDB) {
    const add = (name: string, card: Card, penalty = 0) => {
      const key = letters(name);
      if (!key) return;
      const i = this.entries.push({ key, card, penalty: penalty + (card.flags & (CARD.extra | CARD.funny) ? 0.03 : 0) }) - 1;
      const padded = `^${key}$`;
      const seen = new Set<string>();
      for (let j = 0; j + 3 <= padded.length; j++) seen.add(padded.slice(j, j + 3));
      for (const g of seen) { const l = this.grams.get(g); if (l) l.push(i); else this.grams.set(g, [i]); }
    };
    for (const c of db.cards) {
      if (c.layout === 'art_series') continue;
      add(c.faces?.[0].name ?? c.name, c);
      // An adventure or split half can share its name with a real card, so only count names that head a side.
      if (c.faces?.[1] && TWO_SIDED.has(c.layout)) add(c.faces[1].name, c, 0.02);
    }
    for (const [name, card] of db.flavorNames()) add(name, card);
  }

  match(text: string, limit = 5): NameMatch[] {
    const t = letters(text);
    if (t.length < 2) return [];
    const hits = new Map<number, number>();
    const padded = `^${t}$`;
    const seen = new Set<string>();
    for (let j = 0; j + 3 <= padded.length; j++) seen.add(padded.slice(j, j + 3));
    for (const g of seen) for (const i of this.grams.get(g) ?? []) hits.set(i, (hits.get(i) ?? 0) + 1);
    const short = [...hits]
      .map(([i, n]) => ({ i, s: n / (this.entries[i].key.length + 1) + n / (seen.size + 4) }))
      .sort((a, b) => b.s - a.s)
      .slice(0, 80);
    const best = new Map<Card, NameMatch>();
    for (const { i } of short) {
      const e = this.entries[i];
      const { dist, start, end } = closestStretch(e.key, t);
      const spare = t.length - (end - start);
      const score = 1 - dist / e.key.length - Math.min(0.35, (0.5 * spare) / (e.key.length + 4)) - e.penalty;
      const old = best.get(e.card);
      if (!old || score > old.score) best.set(e.card, { card: e.card, score, letters: e.key.length });
    }
    return [...best.values()].sort((a, b) => b.score - a.score).slice(0, limit);
  }
}

const cache = new WeakMap<CardDB, NameIndex>();
export function nameIndex(db: CardDB): NameIndex {
  let n = cache.get(db);
  if (!n) cache.set(db, (n = new NameIndex(db)));
  return n;
}
