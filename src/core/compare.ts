// Comparing a list with the cards already logged, so that importing the same file twice doesn't add everything twice.
import type { Entry } from '../store/types.ts';
import { same } from '../store/merge.ts';
import type { ImportRow } from './importers.ts';

export interface Near { row: ImportRow; qty: number; entry: Entry; /** What's different about the copies here. */ why: 'details' | 'binder' }
export interface Compared {
  /** Rows with only the copies that aren't here. */
  add: ImportRow[];
  /** Copies that could be the same cards, logged a little differently. The user says whether they are. */
  near: Near[];
  /** Copies in the file that are already here. */
  here: number;
  /** Stacks with more copies than the file says. They're only shown, and nothing is ever taken away. */
  more: { entry: Entry; qty: number }[];
}
/**
 * Each copy here is matched with one copy in the file at most. Repeated rows therefore add up before they're compared.
 * @param where the binder each row is for: null for none, or undefined for one that isn't here yet
 * @param anywhere the file doesn't say which binder cards are in, so a copy in any binder counts
 * @param loose the file doesn't say condition or language, so those aren't compared
 */
export function compareRows(rows: ImportRow[], entries: Entry[], { where, anywhere, loose }: { where: (r: ImportRow) => string | null | undefined; anywhere: boolean; loose: boolean }): Compared {
  const left = new Map(entries.map((e) => [e.id, e.qty])), need = new Map(rows.map((r) => [r, r.qty])), byPrint = new Map<string, Entry[]>(), byCard = new Map<string, Entry[]>();
  const put = (m: Map<string, Entry[]>, k: string, e: Entry) => { const l = m.get(k); if (l) l.push(e); else m.set(k, [e]); };
  for (const e of entries) { put(byPrint, e.print, e); put(byCard, e.oid, e); }
  const near: Near[] = [];
  let here = 0;
  const take = (r: ImportRow, e: Entry) => { const n = Math.min(need.get(r)!, left.get(e.id)!); if (n > 0) { need.set(r, need.get(r)! - n); left.set(e.id, left.get(e.id)! - n); } return n; };
  const inPlace = (r: ImportRow, e: Entry) => anywhere || e.binder === where(r);
  const alike = (r: ImportRow, e: Entry) => r.finish === e.finish && (loose || (r.condition === e.condition && r.lang === e.lang));
  // A row that doesn't name its printing is compared on the details it does give. A bare name is happy with any copy.
  const fits = (r: ImportRow, e: Entry) => (r.given ?? []).every((k) => (loose && k !== 'finish') || r[k] === e[k]);
  const exact = rows.filter((r) => r.match === 'exact'), guessed = rows.filter((r) => r.match !== 'exact');
  // The same pocket first, so the copy that's missing is the one whose place is empty.
  for (const spot of [true, false]) for (const r of exact) for (const e of byPrint.get(r.print!.id) ?? []) if (inPlace(r, e) && alike(r, e) && same(r.place, e.place) === spot) here += take(r, e);
  // A row that doesn't say which printing can only be compared by card, and by what it says about finish, condition and language.
  for (const r of guessed) for (const e of byCard.get(r.print!.card.oid) ?? []) if (inPlace(r, e) && fits(r, e)) here += take(r, e);
  for (const r of rows) for (const why of ['details', 'binder'] as const) for (const e of (r.match === 'exact' ? byPrint.get(r.print!.id) : byCard.get(r.print!.card.oid)) ?? []) {
    const fine = r.match === 'exact' ? alike(r, e) : fits(r, e);
    if (why === 'details' ? !inPlace(r, e) || fine : inPlace(r, e) || !fine) continue;
    const n = take(r, e);
    if (n) near.push({ row: r, qty: n, entry: e, why });
  }
  const named = new Set(exact.map((r) => `${r.print!.id}/${anywhere ? '' : where(r)}`));
  return {
    near, here, add: rows.flatMap((r) => (need.get(r)! > 0 ? [{ ...r, qty: need.get(r)! }] : [])),
    more: entries.flatMap((e) => (left.get(e.id)! > 0 && named.has(`${e.print}/${anywhere ? '' : e.binder}`) ? [{ entry: e, qty: left.get(e.id)! }] : [])),
  };
}
/** What to add once the user has said whether near matches are the same cards. */
export const toAdd = (c: Compared, nearIsSame: boolean): ImportRow[] => (nearIsSame ? c.add : [...c.add, ...c.near.map((n) => ({ ...n.row, qty: n.qty }))]);
