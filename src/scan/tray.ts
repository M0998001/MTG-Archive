// Scanned cards waiting to be added. Kept on the device so closing the app mid-stack loses nothing.
import type { Finish } from '../core/cards.ts';
import type { Condition } from '../store/types.ts';

export interface Scanned { key: string; print: string; qty: number; finish: Finish; sure: boolean; /** The user chose the printing themselves. */ picked?: boolean; name?: string;
  /** Where it goes. A stack scanned before binders were kept with each card goes wherever new scans go. */
  binder?: string | null;
  /** The deck it goes in instead, if it was scanned for one. */
  deck?: string;
  /** Log it in the collection too. Only for a deck, since everything else is logged anyway. */
  log?: boolean;
  /** As chosen when it was scanned, so changing them later doesn't change cards already in the tray. */
  condition?: Condition;
  lang?: string;
  /** The one set it was matched against, if the user chose one. Look-alikes from other sets don't count then. */
  only?: string }
/** Unfinished scans belong to the account in use, or to this device if there is none. */
const OLD_KEY = 'mtg-archive-scan-tray';
const keyOf = (owner: string | null | undefined) => `${OLD_KEY}:${owner ?? 'device'}`;
const NONE: Scanned[] = [];
/** Trays that couldn't be written down, so they last only as long as the app stays open. */
const unsafe = new Set<string>();
export const trayUnsafe = (owner?: string | null) => unsafe.has(keyOf(owner));
const open = new Map<string, Scanned[]>();
const listeners = new Set<() => void>();
export const subscribeTray = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

const stored = (key: string): Scanned[] | null => { try { const t = JSON.parse(localStorage.getItem(key) ?? 'null'); return Array.isArray(t) && t.length ? t : null; } catch { return null; } };
export function loadTray(owner?: string | null): Scanned[] {
  const key = keyOf(owner);
  let t = open.get(key);
  if (!t) {
    // Before trays had owners there was a single one, from when nobody could sign in.
    t = stored(key) ?? (owner ? null : stored(OLD_KEY)) ?? NONE;
    open.set(key, t);
  }
  return t;
}
export function saveTray(t: Scanned[], owner?: string | null) {
  const key = keyOf(owner);
  open.set(key, t.length ? t : NONE);
  try {
    if (t.length) localStorage.setItem(key, JSON.stringify(t)); else localStorage.removeItem(key);
    if (!owner) localStorage.removeItem(OLD_KEY);
    unsafe.delete(key);
  } catch { unsafe.add(key); }
  for (const f of listeners) f();
}
/** Scans that left because they joined the collection. If another device added them as well, the user should hear of it. */
const ADDED = 'mtg-archive-added-scans';
let went: Set<string> | undefined;
export const addedScans = (): Set<string> => {
  if (!went) { try { went = new Set(JSON.parse(localStorage.getItem(ADDED) ?? '[]')); } catch { went = new Set(); } const out = went.delete.bind(went); went.delete = (k) => { const x = out(k); keepAdded(); return x; }; }
  return went;
};
const keepAdded = () => { try { if (went!.size) localStorage.setItem(ADDED, JSON.stringify([...went!].slice(-3000))); else localStorage.removeItem(ADDED); } catch { /* only a courtesy */ } };
export const noteAdded = (keys: string[], back = false) => { const s = addedScans(); for (const k of keys) if (back) s.delete(k); else s.add(k); keepAdded(); };
export const clearTray = (owner?: string | null) => saveTray([], owner);
/** Cards logged without an account joined one, so their unfinished scans go along. */
export function moveTray(from: string | null, to: string | null) {
  const t = loadTray(from);
  if (t.length) { saveTray(returnScans(loadTray(to), t), to); clearTray(from); }
}
// Another tab changed a tray.
if (typeof window !== 'undefined') addEventListener('storage', (e) => { if (e.key?.startsWith(OLD_KEY)) { open.delete(e.key); for (const f of listeners) f(); } });

/** Where a scan is going. 'gone' means it was meant for a binder or deck that has been deleted, so the user has to say where it goes now. */
export type Goes = { deck: string } | { binder: string | null } | 'gone';
/** @param rest where scans go that were made before each kept its own place */
export function goesTo(s: Pick<Scanned, 'deck' | 'binder'>, here: { binders: { id: string }[]; decks: { id: string }[] }, rest: string | null = null): Goes {
  if (s.deck) return here.decks.some((d) => d.id === s.deck) ? { deck: s.deck } : 'gone';
  const binder = s.binder === undefined ? rest : s.binder;
  return !binder || here.binders.some((b) => b.id === binder) ? { binder: binder || null } : 'gone';
}

/** What adding these scans does to the collection, and to each deck. */
export function effect(scans: Scanned[], goes: (s: Scanned) => Goes): { owned: number; decks: Map<string, number> } {
  const decks = new Map<string, number>();
  let owned = 0;
  for (const s of scans) {
    const g = goes(s);
    if (g === 'gone') continue;
    if ('deck' in g) decks.set(g.deck, (decks.get(g.deck) ?? 0) + s.qty);
    if (!('deck' in g) || s.log) owned += s.qty;
  }
  return { owned, decks };
}
/** Take out scans that were added just before the app closed. */
export const takeReceipts = (tray: Scanned[], receipts: Record<string, number>[]): Scanned[] => receipts.reduce((t, r) => takeScans(t, Object.entries(r).map(([key, qty]) => ({ key, qty }) as Scanned)), tray);

/** A card needs a look before it's added if its set is in doubt, or another printing looks the same. */
export const needsLook = (s: Scanned, twins: number) => !s.picked && (!s.sure || twins > 0);

/**
 * Put a newly read card on top. The same card again raises its count, and a doubtful reading is never hidden by a confident one.
 * Choosing a printing only ever speaks for the copies already read, so a later doubtful one gets a row of its own.
 * @param doubt the new reading needs a look
 */
export function addScan(tray: Scanned[], s: Omit<Scanned, 'key' | 'qty'>, key: string, doubt = !s.sure): Scanned[] {
  const [top, ...rest] = tray;
  if (top && !(top.picked && doubt) && top.print === s.print && top.finish === s.finish && top.only === s.only && top.binder === s.binder && top.deck === s.deck && !top.log === !s.log && top.condition === s.condition && top.lang === s.lang) return [{ ...top, qty: top.qty + 1, sure: top.sure && s.sure }, ...rest];
  return [{ ...s, key, qty: 1 }, ...tray];
}
/** Divide one scanned stack between binders. Asking for more copies than were scanned adds them. */
export function splitScan(tray: Scanned[], key: string, parts: { binder: string | null; qty: number }[], newKey: () => string): Scanned[] {
  const real = parts.filter((p) => p.qty > 0);
  return tray.flatMap((s) => (s.key !== key ? [s] : real.map((p, i) => ({ ...s, key: i ? newKey() : s.key, binder: p.binder, deck: undefined, log: undefined, qty: p.qty }))));
}
/** Send several scans to a binder, or a copy of each to every one of several binders. */
export function sendScans(tray: Scanned[], keys: Set<string>, binders: (string | null)[], newKey: () => string): Scanned[] {
  if (!binders.length) return tray;
  return tray.flatMap((s) => (!keys.has(s.key) ? [s] : binders.map((binder, i) => ({ ...s, key: i ? newKey() : s.key, binder, deck: undefined, log: undefined }))));
}
/** Take out the scans that were added to the collection, leaving any read since. */
export function takeScans(tray: Scanned[], taken: Scanned[]): Scanned[] {
  return tray.flatMap((s) => { const t = taken.find((x) => x.key === s.key); const qty = s.qty - (t?.qty ?? 0); return qty > 0 ? [{ ...s, qty }] : []; });
}
/** Put cards back, such as after Undo, without losing any scanned since. */
export function returnScans(tray: Scanned[], back: Scanned[]): Scanned[] {
  const here = new Set(tray.map((s) => s.key));
  return [...tray.map((s) => { const b = back.find((x) => x.key === s.key); return b ? { ...s, qty: s.qty + b.qty, sure: s.sure && b.sure } : s; }), ...back.filter((s) => !here.has(s.key))];
}
