import { COLORS, CARD, FINISHES, mainType, RARITIES, TYPES, type CardDB } from './cards.ts';
import { bitCount } from './query.ts';
import { printOf } from './resolve.ts';
import type { Entry } from '../store/types.ts';

export interface SetProgress { code: string; name: string; released: string; owned: number; total: number }
export interface CollectionStats {
  copies: number;
  cards: number;
  printings: number;
  foils: number;
  byColor: { key: string; n: number }[];
  byType: { key: string; n: number }[];
  byRarity: { key: string; n: number }[];
  byFinish: { key: string; n: number }[];
  byCondition: { key: string; n: number }[];
  byYear: { key: string; n: number }[];
  curve: number[];
  sets: SetProgress[];
  unknown: number;
}

const tally = () => new Map<string, number>();
const bump = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n);
const pick = (m: Map<string, number>, keys: readonly string[]) => keys.map((key) => ({ key, n: m.get(key) ?? 0 }));

export function collectionStats(db: CardDB, entries: Entry[]): CollectionStats {
  const color = tally(), type = tally(), rarity = tally(), finish = tally(), condition = tally(), year = tally();
  const cards = new Set<string>(), prints = new Set<string>();
  const curve = new Array(8).fill(0);
  const setOwned = new Map<string, Set<number>>();
  let copies = 0, foils = 0, unknown = 0;
  for (const e of entries) {
    copies += e.qty;
    const p = printOf(db, e);
    if (!p) { unknown += e.qty; continue; }
    const c = p.card;
    cards.add(c.oid);
    prints.add(p.id);
    if (e.finish !== 'nonfoil') foils += e.qty;
    bump(finish, e.finish, e.qty);
    bump(condition, e.condition, e.qty);
    bump(rarity, p.rarity, e.qty);
    bump(year, p.released.slice(0, 4), e.qty);
    const t = mainType(c);
    bump(type, t, e.qty);
    if (t !== 'Land' && !(c.flags & CARD.extra)) curve[Math.min(7, Math.floor(c.mv))] += e.qty;
    if (t !== 'Land') bump(color, bitCount(c.colors) > 1 ? 'multi' : c.colors === 0 ? 'C' : COLORS.find((_, i) => c.colors & (1 << i))!, e.qty);
    const s = setOwned.get(p.set.code) ?? new Set();
    s.add(p.index);
    setOwned.set(p.set.code, s);
  }
  const years = [...year.keys()].sort();
  const span = years.length ? Array.from({ length: +years[years.length - 1] - +years[0] + 1 }, (_, i) => String(+years[0] + i)) : [];
  return {
    copies, cards: cards.size, printings: prints.size, foils, unknown, curve,
    byColor: pick(color, [...COLORS, 'multi', 'C']),
    byType: pick(type, [...TYPES, 'Other']).filter((x) => x.n),
    byRarity: pick(rarity, RARITIES).filter((x) => x.n),
    byFinish: pick(finish, FINISHES).filter((x) => x.n),
    byCondition: pick(condition, ['NM', 'LP', 'MP', 'HP', 'DMG']).filter((x) => x.n),
    byYear: pick(year, span),
    sets: setProgress(db, setOwned),
  };
}

function setProgress(db: CardDB, owned: Map<string, Set<number>>): SetProgress[] {
  const totals = new Map<string, number>();
  for (let i = 0; i < db.printCount; i++) {
    const code = db.setCodeOf(i);
    if (owned.has(code)) bump(totals, code, 1);
  }
  return [...owned].map(([code, s]) => {
    const info = db.set(code)!;
    return { code, name: info.name, released: info.released, owned: s.size, total: totals.get(code) ?? s.size };
  }).sort((a, b) => b.owned - a.owned || a.name.localeCompare(b.name));
}

/** Chance of drawing between lo and hi copies when drawing `draws` from `size` cards with `hits` copies in it. */
export function drawChance(size: number, hits: number, draws: number, lo: number, hi = draws): number {
  const lf = (n: number) => { let s = 0; for (let i = 2; i <= n; i++) s += Math.log(i); return s; };
  const lc = (n: number, k: number) => (k < 0 || k > n ? -Infinity : lf(n) - lf(k) - lf(n - k));
  if (draws > size) draws = size;
  let p = 0;
  for (let k = lo; k <= Math.min(hi, hits, draws); k++) p += Math.exp(lc(hits, k) + lc(size - hits, draws - k) - lc(size, draws));
  return Math.min(1, p);
}
