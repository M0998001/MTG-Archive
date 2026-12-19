// Reads a backup file and works out exactly what restoring it would change, before anything is written.
import { FINISHES } from './cards.ts';
import { BOARDS, CONDITIONS, type Binder, type Deck, type DeckCard, type Entry, type Goal, type Item, type Saved } from '../store/types.ts';
import { cleanPlace, placeText, POCKETS } from './places.ts';
import { lineKey, same } from '../store/merge.ts';
import type { Backup } from './exporters.ts';
import { readRule } from './rule.ts';

type Data = { entries: Entry[]; binders: Binder[]; decks: Deck[]; goals?: Goal[]; searches?: Saved[] };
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
    .map((x): Binder => ({ id: x.id, kind: 'binder', name: x.name.slice(0, 60), color: /^#[0-9a-f]{6}$/i.test(x.color) ? x.color : '#5b6470', order: Number.isFinite(x.order) ? x.order : 0, added: time(x.added),
      ...(text(x.cover) && /^(\w{1,20}|print:[0-9a-f-]{36})$/i.test(x.cover) ? { cover: x.cover } : {}), ...(text(x.label) ? { label: x.label.slice(0, 20) } : {}), ...(x.pinned === true ? { pinned: true } : {}), ...(x.box === true ? { box: true } : {}), ...(POCKETS.includes(x.pockets as 9) ? { pockets: x.pockets } : {}) }));
  const inBackup = new Set(binders.map((x) => x.id));
  const entries = b.entries.filter((x) => {
    const what = `${x?.qty ?? '?'} ${x?.name ?? 'card'}`;
    if (!id(x?.print) || !id(x?.oid) || !count(x?.qty) || !FINISHES.includes(x.finish) || !CONDITIONS.includes(x.condition) || !text(x.lang)) { skipped.push(what); return false; }
    return fresh(x, what);
  }).map((x): Entry => { const place = x.binder && inBackup.has(x.binder) ? cleanPlace(x.place) : undefined; return {
    id: x.id, kind: 'entry', print: x.print, oid: x.oid, qty: x.qty, finish: x.finish, condition: x.condition, lang: x.lang,
    binder: x.binder && inBackup.has(x.binder) ? x.binder : null, added: time(x.added),
    ...(text(x.note) ? { note: x.note } : {}), ...(text(x.name) ? { name: x.name } : {}), ...(text(x.set) ? { set: x.set } : {}), ...(text(x.num) ? { num: x.num } : {}), ...(place ? { place } : {}),
  }; });
  const decks = b.decks.filter((x) => (text(x?.name) && Array.isArray(x.cards) ? fresh(x, `Deck “${x.name}”`) : (skipped.push('A damaged deck'), false))).map((x): Deck => {
    const cards = x.cards.filter((c) => { const ok = id(c?.oid) && count(c.qty) && BOARDS.includes(c.board) && (c.print === undefined || id(c.print)); if (!ok) skipped.push(`${c?.name ?? 'A card'} in “${x.name}”`); return ok; });
    return { id: x.id, kind: 'deck', name: x.name, format: text(x.format) ? x.format : 'casual', cards, added: time(x.added), edited: time(x.edited), ...(text(x.notes) ? { notes: x.notes } : {}) };
  });
  if (b.goals !== undefined && !Array.isArray(b.goals)) fail('This backup file is damaged.');
  const goals = b.goals?.filter((x) => (text(x?.name) && (text(x.set) || Array.isArray(x.list)) ? fresh(x, `Goal “${x.name}”`) : (skipped.push('A damaged goal'), false))).map((x): Goal => ({
    id: x.id, kind: 'goal', name: x.name.slice(0, 60), ...(text(x.set) ? { set: x.set } : { list: x.list!.filter((c) => { const ok = id(c?.oid) && (c.print === undefined || id(c.print)); if (!ok) skipped.push(`${c?.name ?? 'A card'} in “${x.name}”`); return ok; }) }),
    count: x.count === 'prints' ? 'prints' : 'cards', variants: x.variants === true, finish: x.finish === 'foil' || x.finish === 'both' ? x.finish : 'any', ...(x.pinned === true ? { pinned: true } : {}), added: time(x.added),
  }));
  if (b.searches !== undefined && !Array.isArray(b.searches)) fail('This backup file is damaged.');
  const searches = b.searches?.flatMap((x): Saved[] => {
    const rule = readRule(x?.rule);
    if (!text(x?.name) || !rule) { skipped.push(text(x?.name) ? `Saved search “${x.name}”` : 'A damaged saved search'); return []; }
    if (!fresh(x, `Saved search “${x.name}”`)) return [];
    return [{ id: x.id, kind: 'search', name: x.name.slice(0, 60), rule, ...(x.pinned === true ? { pinned: true } : {}), ...(x.shelf === true ? { shelf: true } : {}), ...(text(x.cover) && /^(\w{1,20}|print:[0-9a-f-]{36})$/i.test(x.cover) ? { cover: x.cover } : {}), added: time(x.added) }];
  });
  return { entries, binders, decks, ...(goals ? { goals } : {}), ...(searches ? { searches } : {}), made: text(b.made) ? b.made : '', skipped };
}
function fail(why: string): never { throw new Error(why); }

export interface Plan { put: Item[]; remove: string[]; cards: [before: number, after: number]; binders: [number, number]; decks: [number, number]; newDecks: string[]; lostDecks: string[];
  /** Cards whose details differ from the backup. They stay as they are now. */
  kept: number;
  /** Printings in the backup that aren't here, though there are as many copies of the card. They may have been corrected since, so the user decides. */
  unsure: Entry[];
  /** Decks whose notes are different now, so only a separate copy could bring the old ones back. */
  unsureDecks: string[];
  /** Decks that get back notes they no longer have. */
  notes: string[];
  /** Goals to bring back, and goals that would be removed. */
  newGoals: string[]; lostGoals: string[];
  /** The same for saved searches. */
  newSearches: string[]; lostSearches: string[] }
const total = (l: Entry[]) => l.reduce((n, e) => n + e.qty, 0);

/** Make everything match the backup. */
export function planReplace(now: Data, b: Data): Plan {
  const keep = new Set([...b.entries, ...b.binders, ...b.decks, ...(b.goals ?? []), ...(b.searches ?? [])].map((x) => x.id));
  // A backup from before goals or saved searches existed says nothing about them, so they stay.
  const goals = b.goals ? now.goals ?? [] : [];
  const searches = b.searches ? now.searches ?? [] : [];
  const remove = [...now.entries, ...now.binders, ...now.decks, ...goals, ...searches].filter((x) => !keep.has(x.id)).map((x) => x.id);
  return {
    put: [...b.binders, ...b.entries, ...b.decks, ...(b.goals ?? []), ...(b.searches ?? [])], remove, cards: [total(now.entries), total(b.entries)], binders: [now.binders.length, b.binders.length], decks: [now.decks.length, b.decks.length],
    newDecks: b.decks.filter((d) => !now.decks.some((x) => x.id === d.id)).map((d) => d.name), lostDecks: now.decks.filter((d) => !keep.has(d.id)).map((d) => d.name), kept: 0, unsure: [], unsureDecks: [], notes: [],
    newGoals: (b.goals ?? []).filter((g) => !now.goals?.some((x) => x.id === g.id)).map((g) => g.name), lostGoals: goals.filter((g) => !keep.has(g.id)).map((g) => g.name),
    newSearches: (b.searches ?? []).filter((s) => !now.searches?.some((x) => x.id === s.id)).map((s) => s.name), lostSearches: searches.filter((s) => !keep.has(s.id)).map((s) => s.name),
  };
}

/**
 * Bring back only what's missing. Never lowers a count or changes a card, and doing it twice adds nothing more.
 * Every copy here answers for one copy in the backup: first its own stack, then one with the same details, then one that was only
 * moved or regraded. Copies in the backup with nothing left to answer for them come back.
 * @param addUnsure also bring back what may have been changed on purpose
 */
export function planMissing(now: Data, b: Data, newId: () => string, addUnsure = false): Plan {
  const put: Item[] = [];
  const used = new Set([...now.entries, ...now.binders, ...now.decks, ...(now.goals ?? []), ...(now.searches ?? [])].map((x) => x.id));
  const binder = new Map<string, string>();
  for (const x of b.binders) {
    const mine = now.binders.find((y) => y.id === x.id) ?? now.binders.find((y) => y.name.trim().toLowerCase() === x.name.trim().toLowerCase());
    binder.set(x.id, mine?.id ?? x.id);
    if (!mine) put.push(x);
  }
  const details = (e: Entry) => [e.print, e.finish, e.condition, e.lang, e.binder ?? '', e.note ?? '', placeText(e.place)].join('|');
  const printing = (e: Entry) => [e.print, e.finish, e.lang].join('|');
  const byCard = new Map<string, { want: { e: Entry; left: number }[]; here: { e: Entry; left: number }[] }>();
  const card = (oid: string) => byCard.get(oid) ?? byCard.set(oid, { want: [], here: [] }).get(oid)!;
  for (const e of b.entries) card(e.oid).want.push({ e: { ...e, binder: e.binder && (binder.get(e.binder) ?? null) }, left: e.qty });
  for (const e of now.entries) card(e.oid).here.push({ e, left: e.qty });

  const raised = new Map<string, Entry>(), kept = new Set<string>();
  const unsure: Entry[] = [];
  let added = 0;
  for (const { want, here } of byCard.values()) {
    const answer = (same: (x: Entry, y: Entry) => boolean) => {
      for (const w of want) for (const h of here) {
        if (!w.left) break;
        if (!h.left || !same(w.e, h.e)) continue;
        const n = Math.min(w.left, h.left);
        w.left -= n; h.left -= n;
        if (details(w.e) !== details(h.e)) kept.add(w.e.id);
      }
    };
    answer((x, y) => x.id === y.id);
    answer((x, y) => details(x) === details(y));
    answer((x, y) => printing(x) === printing(y));
    let spare = here.reduce((n, h) => n + h.left, 0);
    const missing = want.reduce((n, w) => n + w.left, 0);
    // Other printings of the card that the backup doesn't account for might be these copies, corrected. The rest are certainly gone.
    let sure = missing - Math.min(spare, missing);
    const bring = (e: Entry, n: number) => {
      added += n;
      const twin = now.entries.find((x) => x.oid === e.oid && details(x) === details(e));
      if (twin) { const t = raised.get(twin.id) ?? twin; raised.set(twin.id, { ...t, qty: t.qty + n }); return; }
      const id = used.has(e.id) ? newId() : e.id;
      used.add(id);
      put.push({ ...e, qty: n, id });
    };
    for (const w of want) {
      if (!w.left) continue;
      const certain = Math.min(sure, w.left), doubtful = w.left - certain;
      sure -= certain;
      if (certain) bring(w.e, certain);
      if (doubtful) { unsure.push({ ...w.e, qty: doubtful }); if (addUnsure) bring(w.e, doubtful); }
    }
  }
  put.push(...raised.values());

  const newDecks: string[] = [], unsureDecks: string[] = [], notes: string[] = [];
  for (const d of b.decks) {
    const alike = (x: Deck) => x.format === d.format && sameCards(x.cards, d.cards);
    const mine = now.decks.find((x) => x.id === d.id), copy = now.decks.some((x) => x.name === `${d.name} (backup)` && alike(x) && (!d.notes || x.notes === d.notes));
    const separate = () => { const back = { ...d, id: newId(), name: `${d.name} (backup)` }; put.push(back); newDecks.push(back.name); };
    if (copy) continue;
    if (!mine) { put.push(d); newDecks.push(d.name); continue; }
    if (!alike(mine)) { separate(); continue; }
    if (!d.notes || d.notes === mine.notes || mine.notes?.includes(d.notes)) continue;
    if (!mine.notes) { put.push({ ...mine, notes: d.notes }); notes.push(mine.name); continue; }
    unsureDecks.push(mine.name);
    if (addUnsure) separate();
  }
  const alikeGoal = (x: Goal, y: Goal) => x.id === y.id || (x.name === y.name && x.set === y.set && same(x.list, y.list));
  const goals = (b.goals ?? []).filter((g) => !now.goals?.some((x) => alikeGoal(x, g)));
  const searches = (b.searches ?? []).filter((s) => !now.searches?.some((x) => x.id === s.id || (x.name === s.name && same(x.rule, s.rule))))
    // A binder that was matched by name has another id here.
    .map((s) => ({ ...s, rule: pointTo(s.rule, binder) }));
  put.push(...goals, ...searches);
  const newBinders = put.filter((x) => x.kind === 'binder').length;
  return { put, remove: [], cards: [total(now.entries), total(now.entries) + added], binders: [now.binders.length, now.binders.length + newBinders], decks: [now.decks.length, now.decks.length + newDecks.length], newDecks, lostDecks: [], kept: kept.size, unsure, unsureDecks, notes, newGoals: goals.map((g) => g.name), lostGoals: [], newSearches: searches.map((s) => s.name), lostSearches: [] };
}
/** The same rule with binder ids swapped for the ones in use here. */
function pointTo(rule: Saved['rule'], ids: Map<string, string>): Saved['rule'] {
  const fix = (q: string) => q.replace(/(binder:)([0-9a-f-]{36})/gi, (_, k, id) => k + (ids.get(id) ?? id));
  return { ...rule, text: fix(rule.text), any: rule.any.map(fix), not: rule.not.map(fix) };
}
const sameCards = (x: DeckCard[], y: DeckCard[]) => same(Object.fromEntries(x.map((c) => [lineKey(c), c.qty])), Object.fromEntries(y.map((c) => [lineKey(c), c.qty])));

export interface Compared {
  /** Every card, binder and deck is the same, down to notes. */
  exact: boolean;
  onlyInFile: string[]; onlyHere: string[];
  /** In both, but with something different about them. */
  different: string[];
}
const FIELD = { print: 'printing', finish: 'finish', condition: 'condition', lang: 'language', binder: 'binder', place: 'location', note: 'note' } as const;

/** Compare what a backup holds with what's here, card by card. */
export function compareBackup(now: Data, file: Data): Compared {
  const out: Compared = { exact: false, onlyInFile: [], onlyHere: [], different: [] };
  // Binders are compared by name, because one brought back from a backup may have a new id.
  const side = (d: Data) => {
    const names = new Map(d.binders.map((x) => [x.id, x.name]));
    const stacks = new Map<string, { e: Entry; binder: string; qty: number }>();
    for (const e of d.entries) {
      const name = e.binder ? names.get(e.binder) ?? '' : '', k = [e.oid, e.print, e.finish, e.condition, e.lang, name, e.note ?? '', placeText(e.place)].join('|');
      const s = stacks.get(k);
      if (s) s.qty += e.qty; else stacks.set(k, { e, binder: name, qty: e.qty });
    }
    return stacks;
  };
  const a = side(file), z = side(now);
  for (const [k, s] of a) { const t = z.get(k); if (!t) continue; const n = Math.min(s.qty, t.qty); s.qty -= n; t.qty -= n; }
  const left = (m: typeof a) => { const by = new Map<string, { e: Entry; binder: string; qty: number }[]>(); for (const s of m.values()) if (s.qty) by.set(s.e.oid, [...(by.get(s.e.oid) ?? []), s]); return by; };
  const inFile = left(a), here = left(z);
  const label = (s: { e: Entry }) => s.e.name ?? 'card';
  for (const [oid, list] of inFile) for (const s of list) for (const t of here.get(oid) ?? []) {
    const n = Math.min(s.qty, t.qty);
    if (!n) continue;
    s.qty -= n; t.qty -= n;
    const fields = (Object.keys(FIELD) as (keyof typeof FIELD)[]).filter((f) => (f === 'binder' ? s.binder !== t.binder : f === 'place' ? !same(s.e.place, t.e.place) : (s.e[f] ?? '') !== (t.e[f] ?? '')));
    out.different.push(`${n} ${label(s)}: ${fields.map((f) => FIELD[f]).join(', ')}`);
  }
  const rest = (by: typeof inFile) => [...by.values()].flat().filter((s) => s.qty).map((s) => `${s.qty} ${label(s)}`);
  out.onlyInFile.push(...rest(inFile)); out.onlyHere.push(...rest(here));

  const pair = <T extends Binder | Deck | Goal | Saved>(f: T[], h: T[], what: string, differs: (x: T, y: T) => string[]) => {
    const free = [...h];
    for (const x of f) {
      let i = free.findIndex((y) => y.id === x.id);
      if (i < 0) i = free.findIndex((y) => y.name === x.name);
      if (i < 0) { out.onlyInFile.push(`${what} “${x.name}”`); continue; }
      const [y] = free.splice(i, 1), d = [...(x.name !== y.name ? ['name'] : []), ...differs(x, y)];
      if (d.length) out.different.push(`${what} “${y.name}”: ${d.join(', ')}`);
    }
    for (const y of free) out.onlyHere.push(`${what} “${y.name}”`);
  };
  pair(file.binders, now.binders, 'Binder', (x, y) => [...(x.color !== y.color ? ['color'] : []), ...(x.cover !== y.cover ? ['cover'] : []), ...((x.label ?? '') !== (y.label ?? '') ? ['label'] : []), ...(!x.pinned !== !y.pinned ? ['pin'] : []), ...(!x.box !== !y.box || (x.pockets ?? 9) !== (y.pockets ?? 9) ? ['page layout'] : [])]);
  pair(file.decks, now.decks, 'Deck', (x, y) => [...(x.format !== y.format ? ['format'] : []), ...(sameCards(x.cards, y.cards) ? [] : ['cards']), ...((x.notes ?? '') !== (y.notes ?? '') ? ['notes'] : [])]);
  pair(file.goals ?? [], now.goals ?? [], 'Goal', (x, y) => [...(x.set !== y.set || !same(x.list, y.list) ? ['cards'] : []), ...(x.count !== y.count || x.variants !== y.variants || x.finish !== y.finish ? ['what counts'] : []), ...(!x.pinned !== !y.pinned ? ['pin'] : [])]);
  pair(file.searches ?? [], now.searches ?? [], 'Saved search', (x, y) => [...(same(x.rule, y.rule) ? [] : ['what it looks for']), ...(!x.pinned !== !y.pinned || !x.shelf !== !y.shelf ? ['pin'] : []), ...(x.cover !== y.cover ? ['cover'] : [])]);
  out.exact = !out.onlyInFile.length && !out.onlyHere.length && !out.different.length;
  return out;
}
