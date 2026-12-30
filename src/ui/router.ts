import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
const scrolls = new Map<string, number>();
let depth = 0;
/**
 * `seen` is the card open beside the page, as the address it would have on its own. It's part of the address, so that Back closes it and a
 * reload brings it back. `key` is the page without it.
 */
export interface Route { path: string[]; params: URLSearchParams; key: string; seen?: string }
let current = parse();
/** Whether there's room for a card beside the page. Set by ui/wide.ts. */
let roomy = false;

function parse(): Route {
  const raw = location.hash.replace(/^#\/?/, '');
  const [p, q] = raw.split('?'), params = new URLSearchParams(q ?? ''), seen = params.get('i') ?? undefined;
  return { path: p.split('/').filter(Boolean).map(decodeURIComponent), params, key: raw.replace(/([?&])i=[^&]*/, '$1').replace(/[?&]$/, ''), ...(seen && /^card\//.test(seen) ? { seen } : {}) };
}
function change() {
  current = parse();
  for (const l of listeners) l();
}
/** On a narrow screen the open card takes the page's place, and has its own place to scroll to. */
const scrollKey = () => (current.seen && !roomy ? `${current.key}|${current.seen}` : current.key);
const restore = () => { const y = scrolls.get(scrollKey()) ?? 0; requestAnimationFrame(() => scrollTo(0, y)); };
history.scrollRestoration = 'manual';
addEventListener('popstate', () => {
  depth = Math.max(0, depth - 1);
  change();
  restore();
});
addEventListener('scroll', () => scrolls.set(scrollKey(), scrollY), { passive: true });

export const useRoute = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => current);

export function setRoomy(v: boolean) {
  if (v === roomy) return;
  roomy = v;
  if (current.seen) restore();
}
/** Where the keyboard was when a card was opened beside the page. */
let opener: Element | null = null, shownAt = 0;
function look(to: string, quiet?: boolean) {
  const url = `#/${current.key}${current.key.includes('?') ? '&' : '?'}i=${encodeURIComponent(to)}`;
  // Choosing the open card again puts it away. Two quick clicks are only a double click.
  if (url === location.hash) { if (!quiet && Date.now() - shownAt > 450) closeCard(); return; }
  shownAt = Date.now();
  // One step back closes the card, however many were looked at.
  if (current.seen) history.replaceState(history.state, '', url);
  else { opener = document.activeElement; history.pushState({ beside: true }, '', url); depth++; }
  change();
  if (!quiet) dispatchEvent(new Event('card-opened'));
}
export function closeCard() {
  if (!current.seen) return;
  if ((history.state as { beside?: boolean } | null)?.beside && depth > 0) history.back();
  else { history.replaceState(null, '', `#/${current.key}`); change(); }
  if (opener?.isConnected) (opener as HTMLElement).focus?.({ preventScroll: true });
  opener = null;
}

export function go(to: string, opts: { replace?: boolean; /** The keyboard stays where it is when a card opens beside the page. */ quiet?: boolean } = {}) {
  const path = to.replace(/^\//, '');
  if (/^card\//.test(path) && (current.seen || (roomy && current.path[0] !== 'card'))) { look(path, opts.quiet); return; }
  const url = `#/${path}`;
  if (url === location.hash) return;
  if (opts.replace) history.replaceState(null, '', url);
  else { history.pushState(null, '', url); depth++; }
  change();
  scrollTo(0, 0);
}
/** Go back if there is somewhere to go back to, otherwise to the parent screen. */
export function back(fallback = '') {
  if (depth > 0) history.back(); else if (current.seen) closeCard(); else go(fallback, { replace: true });
}
