// Where a physical card is: a pocket on a page of a binder, or behind a divider in a box.
import type { Binder, Entry, Place } from '../store/types.ts';

export const POCKETS = [4, 9, 12] as const;
/** Pockets across each row of a page. */
export const ACROSS: Record<number, number> = { 4: 2, 9: 3, 12: 4 };
export const pocketsOf = (b?: Pick<Binder, 'pockets'>) => b?.pockets ?? 9;

const whole = (x: unknown, most: number): x is number => Number.isInteger(x) && (x as number) >= 1 && (x as number) <= most;
/** A place with only the parts that make sense, or undefined if nothing is left. */
export function cleanPlace(x: unknown): Place | undefined {
  const p = (x ?? {}) as Record<string, unknown>;
  if (typeof p.divider === 'string' && p.divider.trim()) return { divider: p.divider.trim().slice(0, 40) };
  if (!whole(p.page, 999) || !whole(p.pocket, 12)) return undefined;
  return { page: p.page, ...(p.side === 'back' ? { side: 'back' as const } : {}), pocket: p.pocket };
}

export function placeText(p?: Place): string {
  if (!p) return '';
  return p.divider ? `Behind “${p.divider}”` : `Page ${p.page}${p.side === 'back' ? ' back' : ''} · Pocket ${p.pocket}`;
}
/** "Commander · Page 7 · Pocket 5". Empty if the card has no place yet. */
export const whereText = (binder: string, p?: Place) => (p ? `${binder} · ${placeText(p)}` : '');

/** What's in each pocket of one side of a page. */
export function onPage(entries: Entry[], binder: string, page: number, side?: 'back'): Map<number, Entry[]> {
  const m = new Map<number, Entry[]>();
  for (const e of entries) {
    const p = e.place;
    if (e.binder !== binder || p?.page !== page || p.side !== side || !p.pocket) continue;
    const l = m.get(p.pocket);
    if (l) l.push(e); else m.set(p.pocket, [e]);
  }
  return m;
}
export const lastPage = (entries: Entry[], binder: string) => entries.reduce((n, e) => (e.binder === binder ? Math.max(n, e.place?.page ?? 0) : n), 0);
