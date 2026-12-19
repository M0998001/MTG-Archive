// Combines two sets of changes to the same item. Used when another phone changed it too, and by Undo.
import type { Deck, DeckCard, Entry, Item } from './types.ts';

/** Same content, whatever order the fields are in. Missing and undefined count as the same. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (!same(x[k], y[k])) return false;
  return true;
}

export const lineKey = (c: Pick<DeckCard, 'oid' | 'board' | 'print'>) => `${c.oid}/${c.board}/${c.print ?? ''}`;

function mergeCards(base: DeckCard[], ours: DeckCard[], theirs: DeckCard[]): DeckCard[] {
  const at = (l: DeckCard[]) => new Map(l.map((c) => [lineKey(c), c]));
  const b = at(base), o = at(ours), t = at(theirs);
  const out: DeckCard[] = [];
  for (const k of new Set([...o.keys(), ...t.keys()])) {
    const x = o.get(k)?.qty ?? 0, y = t.get(k)?.qty ?? 0, z = b.get(k)?.qty ?? 0;
    // Two people setting a deck to the same number mean the same thing. Different numbers are two changes.
    const qty = x === y ? x : x + y - z;
    if (qty > 0) out.push({ ...(o.get(k) ?? t.get(k)!), qty });
  }
  return out;
}

/**
 * @param base what both sides started from, or null if there was nothing
 * @param ours our version, or null if we deleted it
 * @param theirs the other version, or null if they deleted it
 * @returns the combined version, or null if it should be gone
 */
export function merge(base: Item | null, ours: Item | null, theirs: Item | null): Item | null {
  if (same(ours, theirs) && (ours?.kind !== 'entry' || same(base, ours) || !base)) return ours;
  if (same(base, theirs)) return ours;
  if (same(base, ours)) return theirs;

  if (!ours || !theirs) {
    const kept = (ours ?? theirs)!;
    if (!base) return kept;
    // Copies added on one side survive the other side removing the ones it knew about.
    if (kept.kind === 'entry') { const extra = kept.qty - (base as Entry).qty; return extra > 0 ? { ...kept, qty: extra } : null; }
    return kept;
  }

  const out: Record<string, unknown> = { ...theirs };
  const b = (base ?? {}) as Record<string, unknown>, o = ours as unknown as Record<string, unknown>;
  for (const k of new Set([...Object.keys(o), ...Object.keys(b)])) if (!same(o[k], b[k])) out[k] = o[k];
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  out.added = Math.max(ours.added, theirs.added);

  if (ours.kind === 'entry' && theirs.kind === 'entry') {
    const qty = base ? theirs.qty + ours.qty - (base as Entry).qty : Math.max(ours.qty, theirs.qty);
    if (qty <= 0) return null;
    out.qty = qty;
  }
  if (ours.kind === 'deck' && theirs.kind === 'deck') {
    out.cards = base ? mergeCards((base as Deck).cards, ours.cards, theirs.cards) : mergeCards([], ours.cards, theirs.cards.filter((c) => !ours.cards.some((x) => lineKey(x) === lineKey(c))));
    out.edited = Math.max(ours.edited, theirs.edited);
  }
  return out as unknown as Item;
}
