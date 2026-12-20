// A list for fetching cards from the shelf: where each one is, in the order you'd reach them. Ticking one off is only progress.
import type { Binder, DeckCard, Entry } from '../store/types.ts';
import { binderLabel } from './binders.ts';

/** Copies to fetch from one stack. The name is kept in case the stack is gone by the time anyone looks. */
export interface Pick { id: string; qty: number; name: string; found?: true }
export interface PickList { v: 1; title: string; made: number; picks: Pick[]; /** Cards that were wanted and aren't owned. */ short: { name: string; qty: number }[] }

/** Kept, because making one for every comparison takes far longer than comparing. */
const order = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
/** In the order of the shelf: by binder as they're arranged, then page, front before back, and pocket, or divider. Cards with no place come last. */
export function shelfOrder(binders: Binder[]): (a: Entry, b: Entry) => number {
  const place = new Map(binders.map((b, i) => [b.id, i])), n = (e: Entry) => (e.binder === null ? Infinity : place.get(e.binder) ?? Infinity);
  const text = (a = '', b = '') => (a === b ? 0 : order.compare(a, b));
  return (a, b) => {
    const x = n(a), y = n(b), p = a.place, q = b.place;
    if (x !== y) return x < y ? -1 : 1;
    return +!p - +!q || text(p?.divider, q?.divider) || (p?.page ?? 0) - (q?.page ?? 0) || +(p?.side === 'back') - +(q?.side === 'back') || (p?.pocket ?? 0) - (q?.pocket ?? 0)
      || text(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  };
}

export interface Stop { key: string; /** Undefined for cards in no binder. */ binder?: Binder; title: string; rows: { pick: Pick; entry: Entry }[] }
/** The list by binder, as things are now. `gone` are stacks that have been moved or removed since it was made. */
export function stops(list: Pick[], entries: Entry[], binders: Binder[], none: string): { stops: Stop[]; gone: Pick[] } {
  const here = new Map(entries.map((e) => [e.id, e])), by = shelfOrder(binders), out = new Map<string, Stop>(), named = new Map(binders.map((b) => [b.id, b]));
  const rows = list.flatMap((pick) => { const entry = here.get(pick.id); return entry ? [{ pick, entry }] : []; }).sort((a, b) => by(a.entry, b.entry));
  for (const r of rows) {
    const binder = r.entry.binder === null ? undefined : named.get(r.entry.binder), key = binder?.id ?? '';
    if (!out.has(key)) out.set(key, { key, binder, title: binder ? binderLabel(binder, binders) : none, rows: [] });
    out.get(key)!.rows.push(r);
  }
  return { stops: [...out.values()], gone: list.filter((p) => !here.has(p.id)) };
}

/** Which copies to fetch for a deck: the printing each line names if it's there, then any other. A copy is never counted for two lines. */
export function picksFor(cards: DeckCard[], entries: Entry[], binders: Binder[], nameOf: (x: { oid: string; name?: string }) => string): { picks: Pick[]; short: PickList['short'] } {
  const playing = cards.filter((c) => c.board !== 'maybe'), wanted = new Set(playing.map((c) => c.oid)), left = new Map<string, number>(), by = shelfOrder(binders);
  const stacks = entries.filter((e) => wanted.has(e.oid)).sort(by), taken = new Map<string, number>(), short = new Map<string, { name: string; qty: number }>();
  for (const e of stacks) left.set(e.id, e.qty);
  const take = (c: DeckCard, n: number, fits: (e: Entry) => boolean) => {
    for (const e of stacks) {
      const k = e.oid === c.oid && fits(e) ? Math.min(n, left.get(e.id)!) : 0;
      if (k > 0) { left.set(e.id, left.get(e.id)! - k); taken.set(e.id, (taken.get(e.id) ?? 0) + k); n -= k; }
    }
    return n;
  };
  const need = playing.map((c) => ({ c, n: c.print ? take(c, c.qty, (e) => e.print === c.print) : c.qty }));
  for (const { c, n } of need) { const k = take(c, n, () => true); if (k) short.set(c.oid, { name: nameOf(c), qty: (short.get(c.oid)?.qty ?? 0) + k }); }
  return { picks: stacks.flatMap((e) => (taken.has(e.id) ? [{ id: e.id, qty: taken.get(e.id)!, name: nameOf(e) }] : [])), short: [...short.values()].sort((a, b) => a.name.localeCompare(b.name)) };
}
/** Every copy in these stacks, or one of each card. */
export function picksOf(entries: Entry[], binders: Binder[], nameOf: (x: { oid: string; name?: string }) => string, each = false): Pick[] {
  const seen = new Set<string>();
  return [...entries].sort(shelfOrder(binders)).flatMap((e) => (each && (seen.has(e.oid) || !seen.add(e.oid)) ? [] : [{ id: e.id, qty: each ? 1 : e.qty, name: nameOf(e) }]));
}
