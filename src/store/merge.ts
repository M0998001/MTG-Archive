// Combines two sets of changes to the same item. Used when another phone changed it too, and by Undo.
import type { Clash, Deck, DeckCard, Entry, Goal, Item } from './types.ts';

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

export const lineId = (c: DeckCard) => c.id ?? lineKey(c);

function mergeCards(base: DeckCard[], ours: DeckCard[], theirs: DeckCard[]): DeckCard[] {
  const at = (l: DeckCard[]) => new Map(l.map((c) => [lineId(c), c]));
  const b = at(base), o = at(ours), t = at(theirs);
  const out = new Map<string, DeckCard>();
  for (const k of new Set([...o.keys(), ...t.keys()])) {
    const x = o.get(k), y = t.get(k), z = b.get(k);
    const n = [x?.qty ?? 0, y?.qty ?? 0, z?.qty ?? 0];
    // Two people setting a deck to the same number mean the same thing. Different numbers are two changes.
    const qty = n[0] === n[1] ? n[0] : n[0] + n[1] - n[2];
    if (qty <= 0) continue;
    // One side may have moved the line while the other chose its printing. Keep both changes.
    const line: DeckCard = { ...(y ?? x)!, qty };
    if (x && y) for (const p of ['board', 'print', 'name'] as const) if (!z || x[p] !== z[p]) Object.assign(line, { [p]: x[p] });
    if (!line.print) delete line.print;
    if (x?.id ?? y?.id) line.id = x?.id ?? y?.id;
    // Lines that ended up as the same card in the same place become one.
    const twin = out.get(lineKey(line));
    out.set(lineKey(line), twin ? { ...twin, qty: twin.qty + qty } : line);
  }
  return [...out.values()];
}

const PRINTING = ['print', 'oid', 'name', 'set', 'num'];
/** A pocket only means something in its own binder, so the two always change together. */
const WHERE = ['binder', 'place'];
/** Choices that can't be combined. If both sides made a different one, the user is asked. */
const ASK: Record<Item['kind'], string[]> = { entry: ['print', 'finish', 'condition', 'lang', 'binder'], binder: ['name'], deck: ['name', 'format'], goal: ['name'], search: ['name', 'rule'] };
const NOTE: Record<Item['kind'], string | undefined> = { entry: 'note', binder: undefined, deck: 'notes', goal: undefined, search: undefined };
const pick = (o: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
const bothNotes = (a: string, b: string, between: string) => (a.includes(b) ? a : b.includes(a) ? b : `${a}${between}${b}`);

/** Questions still open. One whose other version is now in use has answered itself. */
export const openClashes = (d: Item): Clash[] => (d.clash ?? []).filter((c) => Object.entries(c.other).some(([k, v]) => !same((d as unknown as Record<string, unknown>)[k] ?? null, v)));

/**
 * @param base what both sides started from, or null if there was nothing
 * @param ours our version, or null if we deleted it
 * @param theirs the other version, or null if they deleted it
 * @param ask when both sides changed the same thing differently: keep both and ask the user, or (for Undo) just keep theirs
 * @returns the combined version, or null if it should be gone
 */
export function merge(base: Item | null, ours: Item | null, theirs: Item | null, ask = true): Item | null {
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
  const t = theirs as unknown as Record<string, unknown>;
  const note = NOTE[ours.kind], clashes: Clash[] = [];
  for (const k of new Set([...Object.keys(o), ...Object.keys(b)])) {
    const fields = k === 'print' ? PRINTING : k === 'binder' ? WHERE : [k];
    const eq = (x: Record<string, unknown>, y: Record<string, unknown>) => (k === 'print' ? same(x.print, y.print) : fields.every((f) => same(x[f], y[f])));
    if (k === 'clash' || k === 'place' || eq(o, b) || eq(o, t)) continue;
    // A printing's set and number go with it, never with the other side's printing.
    if (PRINTING.includes(k) && k !== 'print' && ours.kind === 'entry' && !(same(o.print, b.print) && same(t.print, b.print))) continue;
    const keepOurs = () => { for (const f of fields) if (f in o || f in out) out[f] = o[f]; };
    const bothChanged = !eq(t, b);
    if (!bothChanged) keepOurs();
    else if (!ask) continue;
    else if (k === note) out[k] = o[k] && t[k] ? bothNotes(String(o[k]), String(t[k]), k === 'notes' ? '\n\n' : ' / ') : o[k] || t[k];
    else {
      if (ASK[ours.kind].includes(k)) clashes.push({ field: k, other: k === 'print' ? pick(t, PRINTING) : { [k]: t[k] ?? null, ...(k === 'binder' && (o.place || t.place) ? { place: t.place ?? null } : {}) } });
      keepOurs();
    }
  }
  // Earlier questions stay until either side has answered them.
  const asked = (x: Record<string, unknown>) => (x.clash as Clash[] | undefined) ?? [];
  const has = (l: Clash[], c: Clash) => l.some((x) => same(x, c));
  for (const c of [...asked(o), ...asked(t)]) if (!has(clashes, c) && (!has(asked(b), c) || (has(asked(o), c) && has(asked(t), c)))) clashes.push(c);
  if (clashes.length) out.clash = clashes; else delete out.clash;
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  out.added = Math.max(ours.added, theirs.added);

  if (ours.kind === 'entry' && theirs.kind === 'entry') {
    const qty = base ? theirs.qty + ours.qty - (base as Entry).qty : Math.max(ours.qty, theirs.qty);
    if (qty <= 0) return null;
    out.qty = qty;
  }
  if (ours.kind === 'deck' && theirs.kind === 'deck') {
    out.cards = base ? mergeCards((base as Deck).cards, ours.cards, theirs.cards) : mergeCards([], ours.cards, theirs.cards.filter((c) => !ours.cards.some((x) => lineKey(x) === lineKey(c) || lineId(x) === lineId(c))));
    out.edited = Math.max(ours.edited, theirs.edited);
  }
  if (ours.kind === 'goal' && theirs.kind === 'goal' && ours.list && theirs.list) {
    // Cards either side added stay, and cards either side took off go.
    const id = (x: { oid: string; print?: string }) => `${x.oid}/${x.print ?? ''}`;
    const was = new Set((base as Goal | null)?.list?.map(id)), mine = new Set(ours.list.map(id)), other = new Set(theirs.list.map(id));
    out.list = [...theirs.list, ...ours.list.filter((x) => !other.has(id(x)))].filter((x) => !was.has(id(x)) || (mine.has(id(x)) && other.has(id(x))));
  }
  return out as unknown as Item;
}
