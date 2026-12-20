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

/** Read a place back from the words placeText makes, for spreadsheets saved before the parts had columns of their own. */
export function readPlace(s: string): Place | undefined {
  const d = /^behind\s+[“"](.+)[”"]$/i.exec(s.trim()), p = /^page\s+(\d+)(\s+back)?\s*[·,]?\s*pocket\s+(\d+)$/i.exec(s.trim());
  return d ? cleanPlace({ divider: d[1] }) : p ? cleanPlace({ page: +p[1], side: p[2] ? 'back' : undefined, pocket: +p[3] }) : undefined;
}
/** Why a place can't be in this binder, or undefined if it can. */
export function wrongPlace(b: Pick<Binder, 'box' | 'pockets'>, p: Place): string | undefined {
  if (b.box) return p.divider ? undefined : 'it’s a box, which has dividers instead of pages';
  if (p.divider) return 'it has pages, not dividers';
  return p.pocket! > pocketsOf(b) ? `its pages have ${pocketsOf(b)} pockets` : undefined;
}
/** The kind of binder that could hold all of these places. */
export function layoutFor(places: Place[], said?: string): Pick<Binder, 'box' | 'pockets'> {
  if (/^box$/i.test(said ?? '') || (places.length && places.every((p) => p.divider))) return { box: true };
  const n = Math.max(POCKETS.find((k) => k === parseInt(said ?? '', 10)) ?? 0, ...places.map((p) => p.pocket ?? 0)) || 9;
  const pockets = said && POCKETS.includes(n as 9) ? n : n > 9 ? 12 : 9;
  return pockets === 9 ? {} : { pockets: pockets as 4 | 12 };
}

const at = (p: Place) => `${p.page}/${p.side ?? ''}/${p.pocket}`;
/** The first pocket with nothing in it, going by the cards that are there now, from this page on. Backs count only in a binder that uses them. */
export function nextFree(entries: Entry[], b: Binder, from: Pick<Place, 'page' | 'side'> = {}): Place {
  const held = entries.filter((e) => e.binder === b.id && e.place?.pocket), full = new Set(held.map((e) => at(e.place!)));
  const last = held.reduce((n, e) => Math.max(n, e.place!.page!), 0), sides = from.side || held.some((e) => e.place!.side) ? [undefined, 'back' as const] : [undefined];
  const start = Math.max(1, from.page ?? 1);
  for (let page = start; page <= last; page++) for (const side of sides) {
    if (page === start && from.side && !side) continue;
    for (let pocket = 1; pocket <= pocketsOf(b); pocket++) { const p: Place = { page, ...(side ? { side } : {}), pocket }; if (!full.has(at(p))) return p; }
  }
  return { page: Math.min(999, Math.max(start, last + 1)), ...(from.side && start > last ? { side: from.side } : {}), pocket: 1 };
}
