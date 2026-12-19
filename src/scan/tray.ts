// Scanned cards waiting to be added. Kept on the device so closing the app mid-stack loses nothing.
import type { Finish } from '../core/cards.ts';

export interface Scanned { key: string; print: string; qty: number; finish: Finish; sure: boolean; /** The user chose the printing themselves. */ picked?: boolean; name?: string }
const KEY = 'mtg-archive-scan-tray';
export const loadTray = (): Scanned[] => { try { const t = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(t) ? t : []; } catch { return []; } };
export const saveTray = (t: Scanned[]) => { try { if (t.length) localStorage.setItem(KEY, JSON.stringify(t)); else localStorage.removeItem(KEY); } catch { /* storage full: the tray still works until closed */ } };
export const clearTray = () => localStorage.removeItem(KEY);

/** Put a newly read card on top. The same card again raises its count, and a doubtful reading is never hidden by a confident one. */
export function addScan(tray: Scanned[], s: Omit<Scanned, 'key' | 'qty'>, key: string): Scanned[] {
  const [top, ...rest] = tray;
  if (top && top.print === s.print && top.finish === s.finish) return [{ ...top, qty: top.qty + 1, sure: top.sure && s.sure }, ...rest];
  return [{ ...s, key, qty: 1 }, ...tray];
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
