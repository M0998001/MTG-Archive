// A change, in words: what it did to which cards, binders and decks.
import { BOARD_NAME, CONDITION_NAME, LANGS, type Binder, type Deck, type DeckCard, type Entry, type Item } from '../store/types.ts';
import type { Op, Step } from '../store/history.ts';
import type { CardDB } from './cards.ts';
import { placeText } from './places.ts';

type Names = { db: CardDB; binders: Binder[] };
const FINISH = { nonfoil: 'Nonfoil', foil: 'Foil', etched: 'Etched' };
const KIND = { binder: 'binder', deck: 'deck', goal: 'goal', search: 'saved search' };
const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;
const short = (name: string) => name.split(' // ')[0];
const cardName = (x: { oid: string; name?: string }, { db }: Names) => short(db.card(x.oid)?.name ?? x.name ?? 'Unknown card');
const printName = (e: { print?: string }, { db }: Names) => { const p = e.print && db.printById(e.print); return p ? `${p.set.name} #${p.number}` : ''; };
const binderName = (id: string | null, { binders }: Names) => (id ? binders.find((b) => b.id === id)?.name ?? 'a deleted binder' : 'no binder');
const eq = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const sign = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n)}`;
const quoted = (s: string | undefined) => (s ? `“${s.length > 80 ? `${s.slice(0, 80)}…` : s}”` : 'none');

/** What's different about a deck's cards: how many more or fewer of each, by board. */
export function cardChanges(from: DeckCard[], to: DeckCard[], x: Names): { name: string; board: DeckCard['board']; by: number }[] {
  const out = new Map<string, { name: string; board: DeckCard['board']; by: number }>();
  for (const [list, k] of [[from, -1], [to, 1]] as const) for (const c of list) {
    const key = `${c.oid}/${c.board}`, had = out.get(key) ?? { name: cardName(c, x), board: c.board, by: 0 };
    had.by += k * c.qty;
    out.set(key, had);
  }
  return [...out.values()].filter((c) => c.by).sort((a, b) => Math.sign(b.by) - Math.sign(a.by) || a.name.localeCompare(b.name));
}

function deckLines(a: Deck, b: Deck, x: Names): string[] {
  const out = cardChanges(a.cards, b.cards, x).map((c) => `${sign(c.by)} ${c.name}${c.board === 'main' ? '' : `, ${BOARD_NAME[c.board].toLowerCase()}`}`);
  const prints = (l: DeckCard[]) => l.map((c) => `${c.oid}/${c.print ?? ''}/${c.qty}`).sort();
  if (!out.length && !eq(prints(a.cards), prints(b.cards))) out.push('Different printings chosen');
  if (a.name !== b.name) out.push(`Name: ${a.name} to ${b.name}`);
  if (a.format !== b.format) out.push(`Format: ${a.format} to ${b.format}`);
  if (!eq(a.notes, b.notes)) out.push(`Notes: ${quoted(a.notes)} to ${quoted(b.notes)}`);
  if (!eq(a.meant, b.meant)) out.push('Answers about its power');
  return out;
}
function entryLines(a: Entry, b: Entry, x: Names): string[] {
  const card = cardName(b, x), n = b.qty - a.qty, out: string[] = [];
  if (n) out.push(`${sign(n)} ${card}, ${binderName(b.binder, x)}`);
  if (a.binder !== b.binder) out.push(`${card}: ${binderName(a.binder, x)} to ${binderName(b.binder, x)}`);
  else if (!eq(a.place, b.place)) out.push(`${card}: ${a.place ? placeText(a.place) : 'no place'} to ${b.place ? placeText(b.place) : 'no place'}`);
  if (a.print !== b.print) out.push(`${card}: ${printName(a, x) || 'unknown printing'} to ${printName(b, x) || 'unknown printing'}`);
  if (a.finish !== b.finish) out.push(`${card}: ${FINISH[a.finish]} to ${FINISH[b.finish]}`);
  if (a.condition !== b.condition) out.push(`${card}: ${CONDITION_NAME[a.condition]} to ${CONDITION_NAME[b.condition]}`);
  if (a.lang !== b.lang) out.push(`${card}: ${LANGS[a.lang] ?? a.lang} to ${LANGS[b.lang] ?? b.lang}`);
  if (!eq(a.note, b.note)) out.push(`${card}, note: ${quoted(a.note)} to ${quoted(b.note)}`);
  return out;
}
/** A stack emptied by a move is kept without copies, which is the same as not there. */
const there = (d: Item | null) => (d?.kind === 'entry' && d.qty <= 0 ? null : d);

/** Each thing a change did, one line apiece. */
export function changeLines(steps: Step[], x: Names): string[] {
  return steps.flatMap((s) => {
    const a = there(s.before), b = there(s.after), d = (b ?? a)!;
    if (!a && !b) return [];
    if (d.kind === 'entry') return a && b ? entryLines(a as Entry, b as Entry, x) : [`${sign(b ? d.qty : -d.qty)} ${cardName(d, x)}, ${[printName(d, x), binderName(d.binder, x)].filter(Boolean).join(', ')}`];
    const what = KIND[d.kind];
    if (!a) return [`New ${what}: ${d.name}${d.kind === 'deck' ? `, ${many(d.cards.reduce((n, c) => n + c.qty, 0), 'card')}` : ''}`];
    if (!b) return [`Deleted ${what}: ${d.name}`];
    if (b.kind === 'deck') return deckLines(a as Deck, b, x).map((l) => `${b.name}: ${l}`);
    return [a.kind === b.kind && 'name' in a && a.name !== d.name ? `Renamed ${what}: ${(a as Binder).name} to ${d.name}` : `Changed ${what}: ${d.name}`];
  });
}

/** One line that says what a change was. */
export function changeTitle(op: Op, x: Names): string {
  const steps = op.steps.map((s) => ({ a: there(s.before), b: there(s.after) })), parts: string[] = [];
  const cards = steps.filter((s) => (s.a ?? s.b)?.kind === 'entry') as { a: Entry | null; b: Entry | null }[];
  const net = cards.reduce((n, s) => n + (s.b?.qty ?? 0) - (s.a?.qty ?? 0), 0), places = [...new Set(cards.filter((s) => s.b && s.b.qty > (s.a?.qty ?? 0)).map((s) => s.b!.binder))];
  const only = new Set(cards.map((s) => (s.a ?? s.b)!.oid)).size === 1 ? cardName((cards[0].a ?? cards[0].b)!, x) : '';
  if (net > 0) parts.push(`Added ${only ? `${net} ${only}` : many(net, 'card')}${places.length === 1 && places[0] ? ` to ${binderName(places[0], x)}` : ''}`);
  else if (net < 0) parts.push(`Removed ${only ? `${-net} ${only}` : many(-net, 'card')}`);
  else if (cards.length) {
    const moved = cards.reduce((n, s) => n + (!s.b ? 0 : !s.a ? s.b.qty : s.a.binder !== s.b.binder || !eq(s.a.place, s.b.place) ? s.b.qty : Math.max(0, s.b.qty - s.a.qty)), 0);
    parts.push(moved ? `Moved ${only ? `${moved} ${only}` : many(moved, 'card')}` : `Edited ${only || many(cards.length, 'stack')}`);
  }
  for (const s of steps) {
    const d = s.b ?? s.a;
    if (!d || d.kind === 'entry') continue;
    const what = `${!s.a ? 'made' : !s.b ? 'deleted' : 'changed'} ${d.kind === 'deck' ? 'deck ' : d.kind === 'binder' ? 'binder ' : d.kind === 'goal' ? 'goal ' : 'search '}${d.name}`;
    parts.push(parts.length ? what : what[0].toUpperCase() + what.slice(1));
  }
  const text = parts.length > 3 ? `${parts.slice(0, 2).join(', ')} and ${parts.length - 2} more` : parts.join(', ') || 'A small change';
  return op.why === 'undo' ? `Undo: ${text[0].toLowerCase()}${text.slice(1)}` : op.why === 'scan' ? `Scan: ${text[0].toLowerCase()}${text.slice(1)}` : op.why === 'import' ? `Import: ${text[0].toLowerCase()}${text.slice(1)}` : op.why === 'restore' || op.why === 'replace' ? `Restore: ${text[0].toLowerCase()}${text.slice(1)}` : text;
}

/** Changes that deleted something that still isn't here. */
export function deletions(ops: Op[], here: (id: string) => boolean): { op: Op; gone: Item[] }[] {
  const seen = new Set<string>();
  return ops.flatMap((op) => {
    const gone = op.steps.filter((s) => s.before && there(s.before) && !there(s.after) && !here(s.id) && !seen.has(s.id)).map((s) => s.before!);
    // A stack that was only moved has its copies somewhere else.
    const net = op.steps.reduce((n, s) => n + (s.after?.kind === 'entry' ? Math.max(0, s.after.qty) : 0) - (s.before?.kind === 'entry' ? Math.max(0, s.before.qty) : 0), 0);
    const list = gone.filter((d) => d.kind !== 'entry' || net < 0);
    for (const d of list) seen.add(d.id);
    return list.length ? [{ op, gone: list }] : [];
  });
}

/** A deck at each moment it changed, newest first. The last is how it was before the oldest change still kept. */
export function deckVersions(ops: Op[], id: string): { at: number; deck: Deck; first?: boolean }[] {
  const steps = ops.flatMap((op) => op.steps.filter((s) => s.id === id).map((s) => ({ at: op.at, s })));
  const out: { at: number; deck: Deck; first?: boolean }[] = steps.flatMap(({ at, s }) => (s.after?.kind === 'deck' ? [{ at, deck: s.after }] : []));
  const oldest = steps.at(-1);
  if (oldest?.s.before?.kind === 'deck') out.push({ at: oldest.at, deck: oldest.s.before, first: true });
  return out;
}

export type Keep = 'now' | 'then' | 'both';
/**
 * A deck with the cards it had then. Its name, format and notes may have been changed since for other reasons, so each is the user's choice.
 * @param count says how many copies a line has, as a correction rather than as copies added or removed
 */
export function deckAsItWas(now: Deck | undefined, then: Deck, keep: { name: Keep; format: Keep; notes: Keep }, count: (c: DeckCard, qty: number) => DeckCard, idOf: (c: DeckCard) => string): Deck {
  if (!now) { const { clash: _, ...rest } = then; return { ...rest, edited: Date.now() }; }
  const here = new Map(now.cards.map((c) => [idOf(c), c]));
  const cards = then.cards.map((c) => { const h = here.get(idOf(c)); return h && h.qty === c.qty && h.print === c.print && h.board === c.board ? h : count({ ...c, ...(h?.out ? { out: h.out } : {}) }, c.qty); });
  const { notes: _, ...rest } = now, notes = keep.notes === 'now' ? now.notes : keep.notes === 'then' ? then.notes : [now.notes, then.notes].filter(Boolean).join('\n\n');
  return { ...rest, cards, name: keep.name === 'then' ? then.name : now.name, format: keep.format === 'then' ? then.format : now.format, ...(notes ? { notes } : {}), edited: Date.now() };
}
