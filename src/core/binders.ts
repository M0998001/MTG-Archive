// Telling binders apart, including ones that share a name.
import type { Binder } from '../store/types.ts';

export const BINDER_COLORS: [string, string][] = [
  ['#c2452d', 'Red'], ['#d98324', 'Orange'], ['#d9b02c', 'Yellow'], ['#4f8f3a', 'Green'],
  ['#23858a', 'Teal'], ['#2f68b4', 'Blue'], ['#75519c', 'Purple'], ['#5b6470', 'Gray'],
];
export const nameKey = (b: { name: string }) => b.name.trim().toLowerCase();

const labels = new WeakMap<Binder[], Map<string, string>>();
/**
 * A name for every binder that no other one answers to. A binder that shares its name gets its label or color after it, and a number
 * if that still isn't enough, or if another binder is really called that.
 */
export function binderLabels(all: Binder[]): Map<string, string> {
  let out = labels.get(all);
  if (out) return out;
  out = new Map();
  const count = new Map<string, number>();
  for (const b of all) count.set(nameKey(b), (count.get(nameKey(b)) ?? 0) + 1);
  // Every name in use is taken, so a made-up one never lands on it.
  const taken = new Set(count.keys());
  for (const b of all) {
    if (count.get(nameKey(b)) === 1) { out.set(b.id, b.name); continue; }
    const told = [b.label, BINDER_COLORS.find(([c]) => c === b.color)?.[1].toLowerCase()].filter(Boolean).join(', ');
    let name = `${b.name.trim()} (${told || 'number 1'})`;
    for (let n = 2; taken.has(name.trim().toLowerCase()); n++) name = `${b.name.trim()} (${told ? `${told}, ` : ''}number ${n})`;
    taken.add(name.trim().toLowerCase());
    out.set(b.id, name);
  }
  labels.set(all, out);
  return out;
}
export const binderLabel = (b: Binder, all: Binder[]): string => binderLabels(all).get(b.id) ?? b.name;

/** Where the cards a file puts in a binder will go. */
export interface Route { /** What the rows for this binder share: its id if the file gives one, or else its name. */ key: string; name: string; to?: Binder; /** More than one binder here has the name, and nothing says which. */ unclear?: boolean; /** Another binder in the file goes to the same place. */ shared?: boolean }
export const routeKey = (r: { binder?: string; binderId?: string }) => r.binderId ?? r.binder!.trim().toLowerCase();
/** Work out which binder here each binder in a file is. Two binders that the file tells apart never end up as one. */
export function routes(rows: { binder?: string; binderId?: string }[], here: Binder[]): Map<string, Route> {
  const out = new Map<string, Route>();
  for (const r of rows) if (r.binder && !out.has(routeKey(r))) out.set(routeKey(r), { key: routeKey(r), name: r.binder.trim() });
  const names = binderLabels(here), used = new Set<string>();
  for (const r of out.values()) { r.to = here.find((b) => b.id === r.key); if (r.to) used.add(r.to.id); }
  for (const r of out.values()) {
    if (r.to) continue;
    const k = r.name.toLowerCase(), to = here.find((b) => !used.has(b.id) && names.get(b.id)!.trim().toLowerCase() === k);
    if (to) { r.to = to; used.add(to.id); } else if (here.filter((b) => nameKey(b) === k).length > 1) r.unclear = true;
  }
  return out;
}

/**
 * Which item in one list is which in the other. The same id is the same item. A name only counts when nothing else left on either side
 * has it, because two binders can share a name.
 */
export function pairUp<T extends { id: string; name: string }>(from: T[], to: T[]): { pairs: Map<string, T>; unclear: string[] } {
  const pairs = new Map<string, T>(), byId = new Map(to.map((x) => [x.id, x]));
  for (const x of from) { const y = byId.get(x.id); if (y) pairs.set(x.id, y); }
  const taken = new Set([...pairs.values()].map((x) => x.id)), unclear = new Set<string>();
  const group = (l: T[]) => { const m = new Map<string, T[]>(); for (const x of l) m.set(nameKey(x), [...(m.get(nameKey(x)) ?? []), x]); return m; };
  const a = group(from.filter((x) => !pairs.has(x.id))), b = group(to.filter((x) => !taken.has(x.id)));
  const all = [group(from), group(to)];
  for (const [k, l] of a) {
    const m = b.get(k);
    if (!m) continue;
    if (all.every((g) => g.get(k)!.length === 1)) pairs.set(l[0].id, m[0]); else unclear.add(l[0].name);
  }
  return { pairs, unclear: [...unclear] };
}
