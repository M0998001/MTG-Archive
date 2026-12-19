// Combines two sets of changes to the same item. Used when another phone changed it too, and by Undo.
import type { Clash, Counted, Deck, DeckCard, Entry, Goal, Item } from './types.ts';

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

type Count = { qty: number; counted?: Counted };
/**
 * How many copies there are once both sides' changes are in. Copies added or removed on each side all count. A number someone set
 * replaces the old one, so two people setting the same number leave that number, and two different numbers need an answer.
 * @returns the number to use, and the other one if the user has to choose
 */
function mixCounts(base: Count | undefined, ours: Count, theirs: Count, ask: boolean): Count & { other?: number } {
  const set = (x: Count) => !same(x.counted, base?.counted);
  const to = (x: Count) => x.counted?.qty ?? x.qty;
  const both = set(ours) && set(theirs), q = (x: Count, qty: number): Count => ({ qty, ...(x.counted ? { counted: x.counted } : {}) });
  if (both) {
    const a = to(ours), b = to(theirs), since = ours.qty - a + theirs.qty - b;
    if (a === b) return q(theirs, a + since);
    if (!ask) return theirs;
    return a + since > 0 && b + since > 0 ? { ...q(ours, a + since), other: b + since } : { ...q(ours, ours.qty), ...(ours.qty !== theirs.qty ? { other: theirs.qty } : {}) };
  }
  const qty = ours.qty + theirs.qty - (base?.qty ?? 0), from = set(ours) ? ours : theirs;
  if (qty > 0 || !ask) return q(from, qty);
  // Neither side got rid of the card, so adding up two changes must never do it for them.
  return { ...q(ours, ours.qty), ...(ours.qty !== theirs.qty ? { other: theirs.qty } : {}) };
}
const question = (x: Count, other: number, line?: string): Clash => ({ field: 'qty', other: { qty: other }, at: x.qty, over: x.counted?.id ?? '', ...(line ? { line } : {}) });

function mergeCards(base: DeckCard[], ours: DeckCard[], theirs: DeckCard[], ask: boolean): { cards: DeckCard[]; asked: Clash[] } {
  const asked = new Map<string, number>();
  const at = (l: DeckCard[]) => new Map(l.map((c) => [lineId(c), c]));
  const b = at(base), o = at(ours), t = at(theirs);
  const out = new Map<string, DeckCard>();
  for (const k of new Set([...o.keys(), ...t.keys()])) {
    const x = o.get(k), y = t.get(k), z = b.get(k);
    let n: Count & { other?: number };
    if (x && y) n = x.qty === y.qty ? { ...(same(y.counted, z?.counted) ? x : y) } : mixCounts(z, x, y, ask);
    else {
      // One side took the line off. If the other set a new number for it, someone has to choose. Copies added there stay.
      const kept = (x ?? y)!;
      n = z && !same(kept.counted, z.counted) && ask ? { ...kept, other: 0 } : { ...kept, qty: kept.qty - (z?.qty ?? 0) };
    }
    const { qty } = n;
    if (qty <= 0) continue;
    // One side may have moved the line while the other chose its printing. Keep both changes.
    const line: DeckCard = { ...(y ?? x)!, qty };
    if (n.counted) line.counted = n.counted; else delete line.counted;
    if (x && y) for (const p of ['board', 'print', 'name'] as const) if (!z || x[p] !== z[p]) Object.assign(line, { [p]: x[p] });
    if (!line.print) delete line.print;
    if (x?.id ?? y?.id) line.id = x?.id ?? y?.id;
    // Lines that ended up as the same card in the same place become one.
    const twin = out.get(lineKey(line));
    out.set(lineKey(line), twin ? { ...twin, qty: twin.qty + qty } : line);
    if (n.other !== undefined) asked.set(lineKey(line), n.other - qty);
  }
  // Asked once every line is settled, because two of them may have become one.
  return { cards: [...out.values()], asked: [...asked].map(([k, more]) => { const line = out.get(k)!; return question(line, line.qty + more, lineId(line)); }) };
}

export const PRINTING = ['print', 'oid', 'name', 'set', 'num'];
/** A pocket only means something in its own binder, so the two always change together. */
const WHERE = ['binder', 'place'];
/** Choices that can't be combined. If both sides made a different one, the user is asked. */
export const ASK: Record<Item['kind'], string[]> = { entry: ['print', 'finish', 'condition', 'lang', 'binder'], binder: ['name'], deck: ['name', 'format'], goal: ['name'], search: ['name', 'rule'] };
const NOTE: Record<Item['kind'], string | undefined> = { entry: 'note', binder: undefined, deck: 'notes', goal: undefined, search: undefined };
const pick = (o: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
const bothNotes = (a: string, b: string, between: string) => (a.includes(b) ? a : b.includes(a) ? b : `${a}${between}${b}`);

/** The stack or deck line a question about copies is for. */
export const askedAbout = (d: Item, c: Clash): (Count & { oid: string }) | undefined => (d.kind === 'entry' ? d : d.kind === 'deck' ? d.cards.find((x) => lineId(x) === c.line) : undefined);
/** The other number of copies, with any added or removed since the question came up. */
export const otherCount = (d: Item, c: Clash): number => Math.max(0, Number(c.other.qty) + (askedAbout(d, c)?.qty ?? 0) - (c.at ?? 0));

/** Questions still open. One whose other version is now in use, or whose number has been set again, has answered itself. */
export const openClashes = (d: Item): Clash[] => (d.clash ?? []).filter((c) => (c.field === 'qty' ? askedAbout(d, c) && (askedAbout(d, c)!.counted?.id ?? '') === c.over : Object.entries(c.other).some(([k, v]) => !same((d as unknown as Record<string, unknown>)[k] ?? null, v))));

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
    if (kept.kind === 'entry') {
      // If that side set a new number instead, the two disagree about whether the card is still here.
      if (ask && !same(kept.counted, (base as Entry).counted)) return { ...kept, clash: [...(kept.clash ?? []).filter((c) => c.field !== 'qty'), question(kept, 0)] };
      const extra = kept.qty - (base as Entry).qty;
      return extra > 0 ? { ...kept, qty: extra } : null;
    }
    return kept;
  }

  const out: Record<string, unknown> = { ...theirs };
  const b = (base ?? {}) as Record<string, unknown>, o = ours as unknown as Record<string, unknown>;
  const t = theirs as unknown as Record<string, unknown>;
  const note = NOTE[ours.kind], clashes: Clash[] = [];
  for (const k of new Set([...Object.keys(o), ...Object.keys(b)])) {
    const fields = k === 'print' ? PRINTING : k === 'binder' ? WHERE : [k];
    const eq = (x: Record<string, unknown>, y: Record<string, unknown>) => (k === 'print' ? same(x.print, y.print) : fields.every((f) => same(x[f], y[f])));
    if (k === 'clash' || k === 'place' || k === 'counted' || k === 'qty' || eq(o, b) || eq(o, t)) continue;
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
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  out.added = Math.max(ours.added, theirs.added);

  if (ours.kind === 'entry' && theirs.kind === 'entry') {
    const n = base ? mixCounts(base as Entry, ours, theirs, ask) : ours.qty > theirs.qty ? ours : theirs;
    if (n.qty <= 0) return null;
    out.qty = n.qty;
    if (n.counted) out.counted = n.counted; else delete out.counted;
    if ('other' in n) clashes.push(question(n, n.other!));
  }
  if (ours.kind === 'deck' && theirs.kind === 'deck') {
    const mixed = base ? mergeCards((base as Deck).cards, ours.cards, theirs.cards, ask) : mergeCards([], ours.cards, theirs.cards.filter((c) => !ours.cards.some((x) => lineKey(x) === lineKey(c) || lineId(x) === lineId(c))), ask);
    out.cards = mixed.cards;
    clashes.push(...mixed.asked);
    out.edited = Math.max(ours.edited, theirs.edited);
  }
  if (ours.kind === 'goal' && theirs.kind === 'goal' && ours.list && theirs.list) {
    // Cards either side added stay, and cards either side took off go.
    const id = (x: { oid: string; print?: string }) => `${x.oid}/${x.print ?? ''}`;
    const was = new Set((base as Goal | null)?.list?.map(id)), mine = new Set(ours.list.map(id)), other = new Set(theirs.list.map(id));
    out.list = [...theirs.list, ...ours.list.filter((x) => !other.has(id(x)))].filter((x) => !was.has(id(x)) || (mine.has(id(x)) && other.has(id(x))));
  }
  if (clashes.length) out.clash = clashes; else delete out.clash;
  return tidy(out as unknown as Item);
}
/** Without questions that have since been answered. */
export function tidy<T extends Item>(d: T): T {
  if (!d.clash) return d;
  const left = openClashes(d), { clash: _, ...rest } = d;
  return left.length === d.clash.length ? d : left.length ? { ...d, clash: left } : rest as T;
}
