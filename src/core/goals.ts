// What a goal asks for, and which of it the collection already has. Progress always comes from owned copies.
import { FINISH_BIT, PRINT, type Card, type CardDB, type Printing } from './cards.ts';
import { printOf } from './resolve.ts';
import type { Entry, Goal } from '../store/types.ts';

export interface GoalRow { key: string; card: Card; print: Printing; /** When regular and foil are counted separately. */ finish?: 'nonfoil' | 'foil'; /** Copies that count toward this row. One is enough, and spares don't fill other rows. */ have: number }

const VARIANT = PRINT.promo | PRINT.fullArt | PRINT.borderless | PRINT.showcase | PRINT.extended | PRINT.textless;
/** Old frames are ordinary in old sets, and a special treatment in sets since 2003. */
const isVariant = (p: Printing) => !!(p.flags & VARIANT) || (!!(p.flags & PRINT.oldFrame) && p.released >= '2003-07-28');

const bySet = new WeakMap<CardDB, Map<string, number[]>>();
function setPrints(db: CardDB, code: string): Printing[] {
  let m = bySet.get(db);
  if (!m) {
    m = new Map();
    for (let i = 0; i < db.printCount; i++) { const c = db.setCodeOf(i), l = m.get(c); if (l) l.push(i); else m.set(c, [i]); }
    bySet.set(db, m);
  }
  const num = (p: Printing) => parseInt(p.number.replace(/^\D+/, ''), 10) || 0;
  return (m.get(code) ?? []).map((i) => db.printing(i)).sort((a, b) => num(a) - num(b) || a.number.localeCompare(b.number));
}

type Want = Pick<Goal, 'set' | 'list' | 'count' | 'variants' | 'finish'>;

export function goalRows(db: CardDB, g: Want, entries: Entry[]): GoalRow[] {
  const perCard = g.count === 'cards';
  let wanted: Printing[];
  if (g.set) {
    const all = setPrints(db, g.set);
    const plain = new Set(all.filter((p) => !isVariant(p)).map((p) => p.card.oid));
    const seen = new Set<string>();
    const first = (p: Printing) => !seen.has(p.card.oid) && !!seen.add(p.card.oid);
    // A card that only comes in a special treatment still counts once.
    wanted = !perCard && g.variants ? all : perCard ? [...all.filter((p) => !isVariant(p)), ...all].filter(first) : all.filter((p) => (plain.has(p.card.oid) ? !isVariant(p) : first(p)));
  } else {
    const seen = new Set<string>();
    wanted = (g.list ?? []).flatMap((x) => {
      const card = db.card(x.oid), p = (x.print ? db.printById(x.print) : undefined) ?? (card && db.defaultPrinting(card));
      const key = perCard ? x.oid : p?.id;
      return p && key && !seen.has(key) && seen.add(key) ? [p] : [];
    });
  }

  const have = new Map<string, { nonfoil: number; foil: number }>();
  for (const e of entries) {
    const p = printOf(db, e);
    if (!p || (g.set && p.set.code !== g.set)) continue;
    const k = perCard ? p.card.oid : p.id, h = have.get(k) ?? { nonfoil: 0, foil: 0 };
    h[e.finish === 'nonfoil' ? 'nonfoil' : 'foil'] += e.qty;
    have.set(k, h);
  }
  const comes = (p: Printing) => {
    const bits = perCard ? (g.set ? setPrints(db, g.set).filter((x) => x.card === p.card) : p.card.prints.map((i) => db.printing(i))).reduce((n, x) => n | x.finishes, 0) : p.finishes;
    return { nonfoil: !!(bits & FINISH_BIT.nonfoil), foil: !!(bits & (FINISH_BIT.foil | FINISH_BIT.etched)) };
  };
  return wanted.flatMap((print): GoalRow[] => {
    const card = print.card, k = perCard ? card.oid : print.id, h = have.get(k) ?? { nonfoil: 0, foil: 0 };
    if (g.finish === 'any') return [{ key: k, card, print, have: h.nonfoil + h.foil }];
    const c = comes(print);
    return (g.finish === 'foil' ? (['foil'] as const) : (['nonfoil', 'foil'] as const)).filter((f) => c[f]).map((finish) => ({ key: `${k}/${finish}`, card, print, finish, have: h[finish] }));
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
