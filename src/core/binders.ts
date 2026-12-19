// Telling binders apart, including ones that share a name.
import type { Binder } from '../store/types.ts';

export const BINDER_COLORS: [string, string][] = [
  ['#c2452d', 'Red'], ['#d98324', 'Orange'], ['#d9b02c', 'Yellow'], ['#4f8f3a', 'Green'],
  ['#23858a', 'Teal'], ['#2f68b4', 'Blue'], ['#75519c', 'Purple'], ['#5b6470', 'Gray'],
];
export const nameKey = (b: { name: string }) => b.name.trim().toLowerCase();

/** A binder's name, with its label or color after it if another one has the same name. */
export function binderLabel(b: Binder, all: Binder[]): string {
  const twins = all.filter((x) => nameKey(x) === nameKey(b));
  if (twins.length < 2) return b.name;
  const told = (x: Binder) => [x.label, BINDER_COLORS.find(([c]) => c === x.color)?.[1].toLowerCase()].filter(Boolean).join(', ');
  const alike = twins.filter((x) => told(x) === told(b));
  return `${b.name} (${[told(b), ...(alike.length > 1 ? [`number ${alike.findIndex((x) => x.id === b.id) + 1}`] : [])].filter(Boolean).join(', ')})`;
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
