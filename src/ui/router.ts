import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
const scrolls = new Map<string, number>();
let depth = 0;
export interface Route { path: string[]; params: URLSearchParams; key: string }
let current = parse();

function parse(): Route {
  const raw = location.hash.replace(/^#\/?/, '');
  const [p, q] = raw.split('?');
  return { path: p.split('/').filter(Boolean).map(decodeURIComponent), params: new URLSearchParams(q ?? ''), key: raw };
}
function change() {
  current = parse();
  for (const l of listeners) l();
}
history.scrollRestoration = 'manual';
addEventListener('popstate', () => {
  depth = Math.max(0, depth - 1);
  change();
  const y = scrolls.get(current.key) ?? 0;
  requestAnimationFrame(() => scrollTo(0, y));
});
addEventListener('scroll', () => scrolls.set(current.key, scrollY), { passive: true });

export const useRoute = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => current);

export function go(to: string, opts: { replace?: boolean } = {}) {
  const url = `#/${to.replace(/^\//, '')}`;
  if (url === location.hash) return;
  if (opts.replace) history.replaceState(null, '', url);
  else { history.pushState(null, '', url); depth++; }
  change();
  scrollTo(0, 0);
}
/** Go back if there is somewhere to go back to, otherwise to the parent screen. */
export function back(fallback = '') {
  if (depth > 0) history.back(); else go(fallback, { replace: true });
}
