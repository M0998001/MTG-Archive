// What a goal asks for, and which of it the collection already has. Progress always comes from owned copies.
import { FINISH_BIT, PRINT, type Card, type CardDB, type Printing } from './cards.ts';
import { printOf } from './resolve.ts';
import type { Entry, Goal } from '../store/types.ts';

export type Target = NonNullable<Goal['list']>[number];
export interface GoalRow { key: string; name: string; /** When regular and foil are counted separately. */ finish?: 'nonfoil' | 'foil';
  /** Copies that count toward this row. One is enough, and spares don't fill other rows. */ have: number;
  card?: Card; print?: Printing;
  /** A card on the list whose printing, or the card itself, isn't in the card database now. It still counts, and nothing stands in for it. */
  lost?: Target }

const VARIANT = PRINT.promo | PRINT.fullArt | PRINT.borderless | PRINT.showcase | PRINT.extended | PRINT.textless;
/** Old frames are ordinary in old sets, and a special treatment in sets since 2003. */
const isVariant = (p: Printing) => !!(p.flags & VARIANT) || (!!(p.flags & PRINT.oldFrame) && p.released >= '2003-07-28');

interface SetCards { prints: Printing[]; /** Every finish each card comes in, within the set. */ finishes: Map<string, number> }
interface Shelf { ids: Map<string, number[]>; sets: Map<string, SetCards>; cards: Map<string, number>; owned: WeakMap<Entry[], Owned> }
/** Worked out once for each card database, because a large set is asked about on every screen that shows a goal. */
const shelves = new WeakMap<CardDB, Shelf>();
function shelf(db: CardDB): Shelf {
  let s = shelves.get(db);
  if (!s) {
    s = { ids: new Map(), sets: new Map(), cards: new Map(), owned: new WeakMap() };
    for (let i = 0; i < db.printCount; i++) { const c = db.setCodeOf(i), l = s.ids.get(c); if (l) l.push(i); else s.ids.set(c, [i]); }
    shelves.set(db, s);
  }
  return s;
}
function setCards(db: CardDB, code: string): SetCards {
  const s = shelf(db);
  let c = s.sets.get(code);
  if (!c) {
    const num = (p: Printing) => parseInt(p.number.replace(/^\D+/, ''), 10) || 0;
    const prints = (s.ids.get(code) ?? []).map((i) => db.printing(i)).sort((a, b) => num(a) - num(b) || a.number.localeCompare(b.number));
    const finishes = new Map<string, number>();
    for (const p of prints) finishes.set(p.card.oid, (finishes.get(p.card.oid) ?? 0) | p.finishes);
    s.sets.set(code, (c = { prints, finishes }));
  }
  return c;
}
function cardFinishes(db: CardDB, card: Card): number {
  const { cards } = shelf(db);
  let bits = cards.get(card.oid);
  if (bits === undefined) cards.set(card.oid, (bits = card.prints.reduce((n, i) => n | db.printing(i).finishes, 0)));
  return bits;
}

type Copies = { nonfoil: number; foil: number };
/** Copies owned of each printing, each card, and each card within a set. `raw` goes by the id that was logged, for printings the database has lost. */
interface Owned { print: Map<string, Copies>; card: Map<string, Copies>; inSet: Map<string, Copies>; raw: Map<string, Copies> }
const NONE: Copies = { nonfoil: 0, foil: 0 };
function ownedOf(db: CardDB, entries: Entry[]): Owned {
  const { owned } = shelf(db);
  let o = owned.get(entries);
  if (!o) {
    o = { print: new Map(), card: new Map(), inSet: new Map(), raw: new Map() };
    const add = (m: Map<string, Copies>, k: string, e: Entry) => { const h = m.get(k) ?? { nonfoil: 0, foil: 0 }; h[e.finish === 'nonfoil' ? 'nonfoil' : 'foil'] += e.qty; m.set(k, h); };
    for (const e of entries) {
      const p = printOf(db, e);
      if (!p) { add(o.raw, e.print, e); continue; }
      add(o.print, p.id, e); add(o.card, p.card.oid, e); add(o.inSet, `${p.set.code}/${p.card.oid}`, e);
    }
    owned.set(entries, o);
  }
  return o;
}

type Want = Pick<Goal, 'set' | 'list' | 'count' | 'variants' | 'finish'>;

export function goalRows(db: CardDB, g: Want, entries: Entry[]): GoalRow[] {
  const perCard = g.count === 'cards';
  const wanted: (Printing | Target)[] = [];
  if (g.set) {
    const all = setCards(db, g.set).prints;
    const plain = new Set(all.filter((p) => !isVariant(p)).map((p) => p.card.oid));
    const seen = new Set<string>();
    const first = (p: Printing) => !seen.has(p.card.oid) && !!seen.add(p.card.oid);
    // A card that only comes in a special treatment still counts once.
    wanted.push(...(!perCard && g.variants ? all : perCard ? [...all.filter((p) => !isVariant(p)), ...all].filter(first) : all.filter((p) => (plain.has(p.card.oid) ? !isVariant(p) : first(p)))));
  } else {
    const seen = new Set<string>();
    for (const x of g.list ?? []) {
      const named = x.print ? printOf(db, { print: x.print, oid: x.oid, set: x.set, num: x.num }) : undefined, card = named?.card ?? db.card(x.oid);
      // Any printing fills a card, so any will do to show it. A printing that was asked for has no stand-in.
      const p = named ?? (card && (perCard || !x.print) ? db.defaultPrinting(card) : undefined);
      const key = p ? (perCard ? p.card.oid : p.id) : perCard ? x.oid : x.print ?? x.oid;
      if (!seen.has(key)) { seen.add(key); wanted.push(p ?? x); }
    }
  }

  const own = ownedOf(db, entries);
  const pool = (card: Card) => (g.set ? setCards(db, g.set).prints.filter((x) => x.card === card) : card.prints.map((i) => db.printing(i)));
  return wanted.flatMap((w): GoalRow[] => {
    if (!('card' in w)) {
      const h = (w.print && own.raw.get(w.print)) || NONE;
      return [{ key: `${w.oid}/${w.print ?? ''}`, name: db.card(w.oid)?.name ?? w.name ?? 'Unknown card', card: db.card(w.oid), lost: w, have: g.finish === 'foil' ? h.foil : h.nonfoil + h.foil }];
    }
    const { card } = w, name = card.name, k = perCard ? card.oid : w.id;
    const h = (perCard ? (g.set ? own.inSet.get(`${g.set}/${card.oid}`) : own.card.get(card.oid)) : own.print.get(w.id)) ?? NONE;
    if (g.finish === 'any') return [{ key: k, name, card, print: w, have: h.nonfoil + h.foil }];
    const bits = !perCard ? w.finishes : g.set ? setCards(db, g.set).finishes.get(card.oid) ?? 0 : cardFinishes(db, card);
    const comes = { nonfoil: FINISH_BIT.nonfoil, foil: FINISH_BIT.foil | FINISH_BIT.etched };
    return (g.finish === 'foil' ? (['foil'] as const) : (['nonfoil', 'foil'] as const)).filter((f) => bits & comes[f])
      .map((finish) => ({ key: `${k}/${finish}`, name, card, finish, have: h[finish],
        // Show a printing that comes in the finish asked for.
        print: w.finishes & comes[finish] ? w : pool(card).find((x) => x.finishes & comes[finish]) ?? w }));
  });
}

/** The rule in words, to show beside the progress. */
export function goalRule(db: CardDB, g: Want): string {
  const from = g.set ? `in ${db.set(g.set)?.name ?? g.set.toUpperCase()}` : 'on your list';
  return [
    g.count === 'cards' ? `One of each card ${from}${g.set ? '' : ', from any set'}.` : `One of each printing ${from}.`,
    g.set && g.count === 'prints' ? (g.variants ? 'Showcase, borderless, promo and other variants count too.' : 'Showcase, borderless, promo and other variants are left out.') : '',
    { any: 'Any finish counts.', foil: 'Only foils count.', both: 'Regular and foil copies count separately.' }[g.finish],
  ].filter(Boolean).join(' ');
}
