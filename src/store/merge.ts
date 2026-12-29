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

type Count = { qty: number; counted?: Counted; out?: number; cut?: number };
/** Copies that went to another stack since `base`, on one side. */
const movedSince = (base: Count | null | undefined, x: Count | null | undefined) => Math.max(0, (x?.out ?? 0) - (base?.out ?? 0));
const cutSince = (base: Count | null | undefined, x: Count) => Math.max(0, (x.cut ?? 0) - (base?.cut ?? 0));
/** A count without the answers about copies moved twice. They're combined by name instead, and put back afterwards. */
const unanswered = (e: Entry): Entry => ({ ...e, qty: e.qty + (e.gave?.length ?? 0) - (e.got?.length ?? 0) });
/** Names either side added, without any that either side took away. */
const mixNames = (b: string[] = [], o: string[] = [], t: string[] = []) => [...new Set([...o, ...t])].filter((k) => !b.includes(k) || (o.includes(k) && t.includes(k))).sort();

/**
 * How many copies there are once both sides' changes are in. Copies added or removed on each side all count. A number someone set
 * replaces the old one, so two people setting the same number leave that number, and two different numbers need an answer.
 * Copies moved elsewhere on both sides may leave none. More moved than there were leaves less than none, so the total stays right.
 * @returns the number to use, and the other one if the user has to choose
 */
function mixCounts(base: Count | undefined, ours: Count, theirs: Count, ask: boolean): Count & { other?: number } {
  const set = (x: Count) => !same(x.counted, base?.counted);
  const to = (x: Count) => x.counted?.qty ?? x.qty;
  const both = set(ours) && set(theirs), moved = movedSince(base, ours) + movedSince(base, theirs), q = (x: Count, qty: number): Count => ({ qty, ...(x.counted ? { counted: x.counted } : {}) });
  if (both) {
    const a = to(ours), b = to(theirs), since = ours.qty - a + theirs.qty - b;
    if (a === b) return q(theirs, a + since);
    if (!ask) return theirs;
    return moved || (a + since > 0 && b + since > 0) ? { ...q(ours, a + since), other: b + since } : { ...q(ours, ours.qty), ...(ours.qty !== theirs.qty ? { other: theirs.qty } : {}) };
  }
  const qty = ours.qty + theirs.qty - (base?.qty ?? 0), from = set(ours) ? ours : theirs;
  if (qty > 0 || !ask) return q(from, qty);
  // A stack that already owes copies can come to owe more. The limit below is only for one that had some.
  if (base && base.qty <= 0) return q(from, qty);
  if (moved) return q(from, Math.max(qty, -moved));
  if (base && cutSince(base, ours) + cutSince(base, theirs)) {
    // Copies taken out one at a time on each side are different copies, so two of two leaves none. Any other mix that comes to nothing is a question.
    if (qty === 0 && [ours, theirs].every((x) => base.qty - x.qty <= cutSince(base, x))) return q(from, 0);
    const least = ours.qty <= theirs.qty ? ours : theirs;
    return { ...q(least, least.qty), other: 0 };
  }
  // Neither side got rid of the card, so adding up two changes must never do it for them.
  return { ...q(ours, ours.qty), ...(ours.qty !== theirs.qty ? { other: theirs.qty } : {}) };
}
const question = (x: Count, other: number, line?: string): Clash => ({ field: 'qty', other: { qty: other }, at: x.qty, over: x.counted?.id ?? '', ...(line ? { line } : {}) });

function mergeCards(base: DeckCard[], ours: DeckCard[], theirs: DeckCard[], ask: boolean): { cards: DeckCard[]; asked: Clash[] } {
  const asked = new Map<string, number>();
  const at = (l: DeckCard[]) => new Map(l.map((c) => [lineId(c), c]));
  const b = at(base), o = at(ours), t = at(theirs);
  const out = new Map<string, DeckCard>();
  const settledAlone = new Set<string>();
  for (const k of new Set([...o.keys(), ...t.keys()])) {
    const x = o.get(k), y = t.get(k), z = b.get(k);
    let n: Count & { other?: number };
    // Adding a card on each side is two cards. Setting the same number on each side is that number.
    if (x && y) n = mixCounts(z, x, y, ask);
    else {
      // One side took the line off. If the other set a new number for it, someone has to choose. Copies added there stay.
      const kept = (x ?? y)!;
      n = z && !same(kept.counted, z.counted) && ask ? { ...kept, other: 0 } : { ...kept, qty: kept.qty - (z?.qty ?? 0) };
    }
    const { qty } = n;
    // A number someone set stands on its own, so it isn't weighed against the other lines below.
    for (const l of [x, y]) if (l && !same(l.counted, z?.counted)) settledAlone.add(l.oid);
    if (n.other !== undefined) settledAlone.add((x ?? y)!.oid);
    if (qty <= 0) continue;
    // One side may have moved the line while the other chose its printing. Keep both changes.
    const line: DeckCard = { ...(y ?? x)!, qty };
    if (n.counted) line.counted = n.counted; else delete line.counted;
    const gone = (z?.out ?? 0) + movedSince(z, x) + movedSince(z, y);
    if (gone) line.out = gone; else delete line.out;
    if (x && y) for (const p of ['board', 'print', 'name'] as const) if (!z || x[p] !== z[p]) Object.assign(line, { [p]: x[p] });
    if (!line.print) delete line.print;
    if (x?.id ?? y?.id) line.id = x?.id ?? y?.id;
    // Lines that ended up as the same card in the same place become one.
    const twin = out.get(lineKey(line));
    out.set(lineKey(line), twin ? { ...twin, qty: twin.qty + qty } : line);
    if (n.other !== undefined) asked.set(lineKey(line), n.other - qty);
  }
  // Moving the same copies on both sides puts them in the new place twice. A move never changes how many there are, so the extra ones come off.
  const sum = (l: Iterable<DeckCard>, oid: string) => { let n = 0; for (const c of l) if (c.oid === oid) n += c.qty; return n; };
  for (const oid of new Set([...out.values()].map((c) => c.oid))) {
    if (settledAlone.has(oid)) continue;
    let extra = sum(out.values(), oid) - Math.max(0, sum(ours, oid) + sum(theirs, oid) - sum(base, oid));
    const rose = (m: Map<string, DeckCard>, c: DeckCard) => Math.max(0, (m.get(lineId(c))?.qty ?? 0) - (b.get(lineId(c))?.qty ?? 0));
    for (const by of [(c: DeckCard) => Math.min(rose(o, c), rose(t, c)), (c: DeckCard) => rose(t, c)]) for (const [k, c] of out) {
      const n = c.oid === oid ? Math.min(extra, by(c), c.qty) : 0;
      if (n <= 0) continue;
      extra -= n;
      if (c.qty > n) out.set(k, { ...c, qty: c.qty - n }); else out.delete(k);
    }
  }
  // Asked once every line is settled, because two of them may have become one.
  return { cards: [...out.values()], asked: [...asked].flatMap(([k, more]) => { const line = out.get(k); return line ? [question(line, line.qty + more, lineId(line))] : []; }) };
}

/** The separate notes in one that was put together from several. */
export const noteParts = (x: unknown, between = '\n\n') => String(x ?? '').split(between).map((p) => p.trim()).filter(Boolean);
export const PRINTING = ['print', 'oid', 'name', 'set', 'num'];
/** A pocket only means something in its own binder, so the two always change together. */
const WHERE = ['binder', 'place'];
/** Choices that can't be combined. If both sides made a different one, the user is asked. */
export const ASK: Record<Item['kind'], string[]> = { entry: ['print', 'finish', 'condition', 'lang', 'binder'], binder: ['name'], deck: ['name', 'format'], goal: ['name'], search: ['name', 'rule'], tag: ['name'], want: [] };
const NOTE: Record<Item['kind'], string | undefined> = { entry: 'note', binder: undefined, deck: 'notes', goal: undefined, search: undefined, tag: undefined, want: undefined };
const pick = (o: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
/**
 * Two versions of a note, one after the other. Only a whole note that's already there is left out: "signed" and "unsigned" are different
 * notes, however alike they look. Anything either version says is kept, because words that come back are easier to fix than words that are lost.
 */
function bothNotes(ours: unknown, theirs: unknown, between: string): string | undefined {
  const mine = noteParts(ours, between);
  return [...mine, ...noteParts(theirs, between).filter((p) => !mine.includes(p))].join(between) || undefined;
}

type Fits = (print: string, finish: string) => boolean | undefined;
let fits: Fits = () => undefined;
/** Tell this whether a printing comes in a finish, once the card database is open. Until then, and for a printing it doesn't have, it's unknown. */
export const setFits = (f: Fits) => { fits = f; };
export const finishFits = (print: string, finish: string) => fits(print, finish);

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
  if (same(ours, theirs) && ((ours?.kind !== 'entry' && ours?.kind !== 'deck') || same(base, ours) || !base)) return ours;
  if (same(base, theirs)) return ours;
  if (same(base, ours)) return theirs;

  if (!ours || !theirs) {
    const kept = (ours ?? theirs)!;
    if (!base) return kept;
    // Copies added on one side survive the other side removing the ones it knew about.
    if (kept.kind === 'entry') {
      // If that side set a new number instead, the two disagree about whether the card is still here.
      if (ask && !same(kept.counted, (base as Entry).counted)) return { ...kept, clash: [...(kept.clash ?? []).filter((c) => c.field !== 'qty'), question(kept, 0)] };
      const extra = unanswered(kept).qty - unanswered(base as Entry).qty;
      // Removed on one side, and moved somewhere else on the other: the copies that moved are still counted there, so they're owed here.
      const owed = Math.min(movedSince(base as Entry, kept), -extra);
      return extra > 0 || owed > 0 ? { ...kept, qty: extra > 0 ? extra : -owed } : null;
    }
    return kept;
  }

  const out: Record<string, unknown> = { ...theirs };
  const b = (base ?? {}) as Record<string, unknown>, o = ours as unknown as Record<string, unknown>;
  const t = theirs as unknown as Record<string, unknown>;
  const note = NOTE[ours.kind], clashes: Clash[] = [];
  const asked = (x: Record<string, unknown>) => (x.clash as Clash[] | undefined) ?? [];
  const has = (l: Clash[], c: Clash) => l.some((x) => same(x, c));
  // Keeping what's in use is as much an answer as taking the other, so someone who answered a question has said what they want there.
  const said = (x: Record<string, unknown>, k: string) => ask && asked(b).some((c) => c.field === k && !has(asked(x), c));
  if (ours.kind === 'entry') {
    // A printing and its finish are checked together, because not every printing comes in every finish.
    const moved = (x: Record<string, unknown>, k: string) => !same(x[k], b[k]) || said(x, k), use = (x: Record<string, unknown>) => { for (const f of [...PRINTING, 'finish']) if (f in x) out[f] = x[f]; else delete out[f]; };
    const [oP, oF, tP, tF] = [moved(o, 'print'), moved(o, 'finish'), moved(t, 'print'), moved(t, 'finish')], alike = same(o.print, t.print) && same(o.finish, t.finish);
    if ((oP || oF) && !alike) {
      const split = (oP && tP && !same(o.print, t.print)) || (oF && tF && !same(o.finish, t.finish)), p = oP ? o : t, f = oF ? o : t;
      const whole = (x: Record<string, unknown>) => same(p.print, x.print) && same(f.finish, x.finish);
      if (!tP && !tF) use(o);
      else if (!split && (whole(o) || whole(t) || fits(String(p.print), String(f.finish)))) { use(p); out.finish = f.finish; }
      else if (ask) {
        use(o);
        clashes.push(same(o.print, t.print) ? { field: 'finish', other: { finish: t.finish } } : { field: 'print', other: { ...pick(t, PRINTING), ...(same(o.finish, t.finish) ? {} : { finish: t.finish }) } });
      }
    }
  }
  for (const k of new Set([...Object.keys(o), ...Object.keys(b)])) {
    if (ours.kind === 'entry' && (k === 'print' || k === 'finish')) continue;
    const fields = k === 'binder' ? WHERE : [k];
    const eq = (x: Record<string, unknown>, y: Record<string, unknown>) => fields.every((f) => same(x[f], y[f]));
    if (k === 'clash' || k === 'tags' || k === 'place' || k === 'counted' || k === 'qty' || k === 'out' || k === 'cut' || k === 'gave' || k === 'got' || (eq(o, b) && !said(o, k)) || eq(o, t)) continue;
    // A printing's set and number go with it, never with the other side's printing.
    if (PRINTING.includes(k) && ours.kind === 'entry' && !(same(o.print, b.print) && same(t.print, b.print))) continue;
    const keepOurs = () => { for (const f of fields) if (f in o || f in out) out[f] = o[f]; };
    const bothChanged = !eq(t, b) || said(t, k);
    if (!bothChanged) keepOurs();
    else if (!ask) continue;
    else if (k === note) out[k] = bothNotes(o[k], t[k], k === 'notes' ? '\n\n' : ' / ');
    else {
      if (ASK[ours.kind].includes(k)) clashes.push({ field: k, other: { [k]: t[k] ?? null, ...(k === 'binder' && (o.place || t.place) ? { place: t.place ?? null } : {}) } });
      keepOurs();
    }
  }
  // Earlier questions stay until either side has answered them.
  for (const c of [...asked(o), ...asked(t)]) if (!has(clashes, c) && (!has(asked(b), c) || (has(asked(o), c) && has(asked(t), c)))) clashes.push(c);
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  out.added = Math.max(ours.added, theirs.added);

  if (ours.kind === 'entry' && theirs.kind === 'entry') {
    const was = base as Entry | null, gave = mixNames(was?.gave, ours.gave, theirs.gave), got = mixNames(was?.got, ours.got, theirs.got);
    const m = was ? mixCounts(unanswered(was), unanswered(ours), unanswered(theirs), ask) : unanswered(ours.qty > theirs.qty ? ours : theirs);
    const n = { ...m, qty: m.qty - gave.length + got.length, ...('other' in m && m.other !== undefined ? { other: Math.max(0, m.other - gave.length + got.length) } : {}) };
    const cut = was ? (was.cut ?? 0) + cutSince(was, ours) + cutSince(was, theirs) : Math.max(ours.cut ?? 0, theirs.cut ?? 0);
    const gone = base ? ((base as Entry).out ?? 0) + movedSince(base as Entry, ours) + movedSince(base as Entry, theirs) : Math.max(ours.out ?? 0, theirs.out ?? 0);
    if (n.qty <= 0 && !gone && !gave.length && !got.length) return null;
    out.qty = n.qty;
    for (const [k, v] of [['out', gone], ['cut', cut], ['gave', gave.length && gave], ['got', got.length && got]] as const) if (v) out[k] = v; else delete out[k];
    if (n.counted) out.counted = n.counted; else delete out.counted;
    // Each tag is its own change, so one put on here and another taken off there are both kept.
    const tags = mixNames(was?.tags, ours.tags, theirs.tags);
    if (tags.length) out.tags = tags; else delete out.tags;
    if ('other' in n && n.other !== undefined) clashes.push(question(n, n.other as number));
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
