// Reads a backup file and works out exactly what restoring it would change, before anything is written.
import { FINISHES } from './cards.ts';
import { BOARDS, CONDITIONS, type Binder, type Deck, type DeckCard, type Entry, type Item } from '../store/types.ts';
import { lineKey, same } from '../store/merge.ts';
import type { Backup } from './exporters.ts';

type Data = { entries: Entry[]; binders: Binder[]; decks: Deck[] };
export interface ReadBackup extends Data { made: string; skipped: string[] }

const id = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x);
const text = (x: unknown): x is string => typeof x === 'string' && x.length > 0;
const count = (x: unknown): x is number => Number.isInteger(x) && (x as number) > 0 && (x as number) < 1e6;
const time = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : Date.now());

/** @returns null if this isn't one of our backups. Throws if it is, but can't be used. */
export function readBackup(raw: string): ReadBackup | null {
  if (!/^\s*\{/.test(raw)) return null;
  let b: Backup;
  try { b = JSON.parse(raw); } catch { return /"app"\s*:\s*"mtg-archive"/.test(raw) ? fail('This backup file is damaged or was cut short.') : null; }
  if (b?.app !== 'mtg-archive') return null;
  if (b.version !== 1) fail('This backup was made by a newer version of the app. Reload the app and try again.');
  if (![b.entries, b.binders, b.decks].every(Array.isArray)) fail('This backup file is damaged.');
  const skipped: string[] = [];
  const seen = new Set<string>();
  const fresh = (x: any, what: string) => { if (!id(x?.id) || seen.has(x.id)) { skipped.push(what); return false; } seen.add(x.id); return true; };

  const binders = b.binders.filter((x) => (text(x?.name) ? fresh(x, `Binder “${x.name}”`) : (skipped.push('A binder with no name'), false)))
    .map((x): Binder => ({ id: x.id, kind: 'binder', name: x.name.slice(0, 60), color: /^#[0-9a-f]{6}$/i.test(x.color) ? x.color : '#5b6470', order: Number.isFinite(x.order) ? x.order : 0, added: time(x.added) }));
  const inBackup = new Set(binders.map((x) => x.id));
  const entries = b.entries.filter((x) => {
    const what = `${x?.qty ?? '?'} ${x?.name ?? 'card'}`;
    if (!id(x?.print) || !id(x?.oid) || !count(x?.qty) || !FINISHES.includes(x.finish) || !CONDITIONS.includes(x.condition) || !text(x.lang)) { skipped.push(what); return false; }
    return fresh(x, what);
  }).map((x): Entry => ({
    id: x.id, kind: 'entry', print: x.print, oid: x.oid, qty: x.qty, finish: x.finish, condition: x.condition, lang: x.lang,
    binder: x.binder && inBackup.has(x.binder) ? x.binder : null, added: time(x.added),
    ...(text(x.note) ? { note: x.note } : {}), ...(text(x.name) ? { name: x.name } : {}), ...(text(x.set) ? { set: x.set } : {}), ...(text(x.num) ? { num: x.num } : {}),
  }));
  const decks = b.decks.filter((x) => (text(x?.name) && Array.isArray(x.cards) ? fresh(x, `Deck “${x.name}”`) : (skipped.push('A damaged deck'), false))).map((x): Deck => {
    const cards = x.cards.filter((c) => { const ok = id(c?.oid) && count(c.qty) && BOARDS.includes(c.board) && (c.print === undefined || id(c.print)); if (!ok) skipped.push(`${c?.name ?? 'A card'} in “${x.name}”`); return ok; });
    return { id: x.id, kind: 'deck', name: x.name, format: text(x.format) ? x.format : 'casual', cards, added: time(x.added), edited: time(x.edited), ...(text(x.notes) ? { notes: x.notes } : {}) };
  });
  return { entries, binders, decks, made: text(b.made) ? b.made : '', skipped };
}
function fail(why: string): never { throw new Error(why); }

export interface Plan { put: Item[]; remove: string[]; cards: [before: number, after: number]; binders: [number, number]; decks: [number, number]; newDecks: string[]; lostDecks: string[] }
const total = (l: Entry[]) => l.reduce((n, e) => n + e.qty, 0);

/** Make everything match the backup. */
export function planReplace(now: Data, b: Data): Plan {
  const keep = new Set([...b.entries, ...b.binders, ...b.decks].map((x) => x.id));
  const remove = [...now.entries, ...now.binders, ...now.decks].filter((x) => !keep.has(x.id)).map((x) => x.id);
  return {
    put: [...b.binders, ...b.entries, ...b.decks], remove, cards: [total(now.entries), total(b.entries)], binders: [now.binders.length, b.binders.length], decks: [now.decks.length, b.decks.length],
    newDecks: b.decks.filter((d) => !now.decks.some((x) => x.id === d.id)).map((d) => d.name), lostDecks: now.decks.filter((d) => !keep.has(d.id)).map((d) => d.name),
  };
}

/** Bring back only what's missing. Never lowers a count or changes a deck, and doing it twice adds nothing more. */
export function planMissing(now: Data, b: Data, newId: () => string): Plan {
  const put: Item[] = [];
  const used = new Set([...now.entries, ...now.binders, ...now.decks].map((x) => x.id));
  const binder = new Map<string, string>();
  for (const x of b.binders) {
    const mine = now.binders.find((y) => y.id === x.id) ?? now.binders.find((y) => y.name.trim().toLowerCase() === x.name.trim().toLowerCase());
    binder.set(x.id, mine?.id ?? x.id);
    if (!mine) put.push(x);
  }
  const stack = (e: Entry) => [e.print, e.finish, e.condition, e.lang, e.binder ?? '', e.note ?? ''].join('|');
  const have = new Map<string, { n: number; first: Entry }>();
  for (const e of now.entries) { const s = have.get(stack(e)); if (s) s.n += e.qty; else have.set(stack(e), { n: e.qty, first: e }); }
  const want = new Map<string, { n: number; first: Entry }>();
  for (const raw of b.entries) {
    const e = { ...raw, binder: raw.binder && (binder.get(raw.binder) ?? null) };
    const s = want.get(stack(e));
    if (s) s.n += e.qty; else want.set(stack(e), { n: e.qty, first: e });
  }
  let added = 0;
  for (const [k, w] of want) {
    const h = have.get(k);
    const short = w.n - (h?.n ?? 0);
    if (short <= 0) continue;
    added += short;
    put.push(h ? { ...h.first, qty: h.first.qty + short } : { ...w.first, qty: short, id: used.has(w.first.id) ? newId() : w.first.id });
  }
  const sameCards = (x: DeckCard[], y: DeckCard[]) => same(Object.fromEntries(x.map((c) => [lineKey(c), c.qty])), Object.fromEntries(y.map((c) => [lineKey(c), c.qty])));
  const newDecks: string[] = [];
  for (const d of b.decks) {
    const mine = now.decks.find((x) => x.id === d.id);
    if (now.decks.some((x) => (x.id === d.id || x.name === `${d.name} (backup)`) && x.format === d.format && sameCards(x.cards, d.cards))) continue;
    const back = mine ? { ...d, id: newId(), name: `${d.name} (backup)` } : d;
    put.push(back);
    newDecks.push(back.name);
  }
  const newBinders = put.filter((x) => x.kind === 'binder').length;
  return { put, remove: [], cards: [total(now.entries), total(now.entries) + added], binders: [now.binders.length, now.binders.length + newBinders], decks: [now.decks.length, now.decks.length + newDecks.length], newDecks, lostDecks: [] };
}
