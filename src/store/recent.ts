// Searches made lately. They stay on this device, apart for each account, and never go into a backup, a shared link or the cloud.
import { useSyncExternalStore } from 'react';
import { isBlank, readRule, type Rule } from '../core/rule.ts';
import { getCloud } from './cloud.ts';

const KEY = 'mtg-archive-recent-searches', KEEP = 12;
const keyOf = (owner: string | null | undefined) => `${KEY}:${owner ?? 'device'}`;
interface Stored { off?: boolean; list: Rule[] }
const NONE: Stored = { list: [] };
const open = new Map<string, Stored>();
const listeners = new Set<() => void>();
const tell = () => { for (const l of listeners) l(); };

function load(owner?: string | null): Stored {
  const key = keyOf(owner);
  let s = open.get(key);
  if (!s) {
    try { const raw = JSON.parse(localStorage.getItem(key) ?? 'null') as Stored | null; s = raw ? { ...(raw.off ? { off: true } : {}), list: (raw.list ?? []).flatMap((r) => readRule(r) ?? []) } : NONE; } catch { s = NONE; }
    open.set(key, s);
  }
  return s;
}
function keep(s: Stored, owner?: string | null) {
  const key = keyOf(owner);
  open.set(key, s);
  try { if (s.off || s.list.length) localStorage.setItem(key, JSON.stringify(s)); else localStorage.removeItem(key); } catch { /* only a convenience */ }
  tell();
}
const me = () => getCloud().ownerId ?? null;
const same = (a: Rule, b: Rule) => JSON.stringify([a.text.trim().toLowerCase(), a.filters, a.any, a.not, a.scope]) === JSON.stringify([b.text.trim().toLowerCase(), b.filters, b.any, b.not, b.scope]);

export function remember(r: Rule) {
  const s = load(me());
  if (s.off || isBlank(r)) return;
  keep({ list: [r, ...s.list.filter((x) => !same(x, r))].slice(0, KEEP) }, me());
}
export const clearRecent = () => keep(load(me()).off ? { off: true, list: [] } : NONE, me());
/** Turning it off also forgets what's there. */
export const keepRecent = (on: boolean) => keep(on ? NONE : { off: true, list: [] }, me());
export const forgetRecent = (owner: string | null) => { const key = keyOf(owner); open.delete(key); try { localStorage.removeItem(key); } catch { /* nothing to remove */ } tell(); };
export const useRecent = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => load(me()));
if (typeof window !== 'undefined') addEventListener('storage', (e) => { if (e.key?.startsWith(KEY)) { open.delete(e.key); tell(); } });
