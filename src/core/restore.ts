// Reads a backup file and works out exactly what restoring it would change, before anything is written.
import { FINISHES } from './cards.ts';
import { BOARDS, CONDITIONS, type Binder, type Clash, type Counted, type Deck, type DeckCard, type Entry, type Goal, type Item, type Saved } from '../store/types.ts';
import { cleanPlace, placeText, POCKETS } from './places.ts';
import { ASK, askedAbout, lineId, lineKey, noteParts, openClashes, otherCount, PRINTING, same } from '../store/merge.ts';
import { binderLabel, nameKey, pairUp } from './binders.ts';
import type { Backup } from './exporters.ts';
import type { CardDB } from './cards.ts';
import { moveDeck, readRule } from './rule.ts';

type Data = { entries: Entry[]; binders: Binder[]; decks: Deck[]; goals?: Goal[]; searches?: Saved[];
  /** In a backup: stacks that more copies were moved out of than they had, still waiting for an answer. */
  owed?: Entry[];
  /** On this device: the same, along with stacks that were emptied by moving their copies. */
  emptied?: Entry[] };
const owing = (d: Data) => (d.owed ?? d.emptied ?? []).filter((e) => e.qty < 0);
export interface ReadBackup extends Data { made: string; skipped: string[] }

const id = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x);
const text = (x: unknown): x is string => typeof x === 'string' && x.length > 0;
const count = (x: unknown): x is number => Number.isInteger(x) && (x as number) > 0 && (x as number) < 1e6;
const time = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : Date.now());

const whole = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < 1e6;
const token = (x: unknown): x is string => typeof x === 'string' && /^[\w-]{0,40}$/.test(x);
const counted = (x: any): { counted?: Counted } => (token(x?.counted?.id) && x.counted.id && whole(x.counted.qty) ? { counted: { id: x.counted.id, qty: x.counted.qty } } : {});

/** A question two devices left open, if every part of it can be used. */
function readClash(kind: Item['kind'], x: any): Clash | null {
  const f = x?.field, o = x?.other;
  if (!o || typeof o !== 'object') return null;
  if (f === 'qty' && (kind === 'entry' || kind === 'deck')) return whole(o.qty) && whole(x.at) && token(x.over) && (kind === 'entry' || text(x.line)) ? { field: f, other: { qty: o.qty }, at: x.at, over: x.over, ...(kind === 'deck' ? { line: x.line } : {}) } : null;
  if (!ASK[kind].includes(f)) return null;
  const v = o[f], one = (ok: boolean): Clash | null => (ok ? { field: f, other: { [f]: v } } : null);
  if (f === 'print') return id(v) && id(o.oid) && (o.finish === undefined || FINISHES.includes(o.finish)) ? { field: f, other: Object.fromEntries([...PRINTING, 'finish'].filter((k) => text(o[k])).map((k) => [k, o[k]])) } : null;
  if (f === 'binder') { const place = cleanPlace(o.place); return v === null || id(v) ? { field: f, other: { binder: v, ...(place ? { place } : o.place === null ? { place: null } : {}) } } : null; }
  if (f === 'rule') { const rule = readRule(v); return rule && { field: f, other: { rule } }; }
  return one(f === 'finish' ? FINISHES.includes(v) : f === 'condition' ? CONDITIONS.includes(v) : text(v) && v.length <= 200);
}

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

  /** Questions still open on an item. One that can't be read is reported, because leaving it out would quietly drop someone's change. */
  const asked = (kind: Item['kind'], x: any, what: string): { clash?: Clash[] } => {
    if (x.clash === undefined) return {};
    const l: unknown[] = Array.isArray(x.clash) ? x.clash : [null], good = l.flatMap((c) => readClash(kind, c) ?? []);
    if (good.length < l.length) skipped.push(`A question about ${what}`);
    return good.length ? { clash: good } : {};
  };

  const binders = b.binders.filter((x) => (text(x?.name) ? fresh(x, `Binder “${x.name}”`) : (skipped.push('A binder with no name'), false)))
    .map((x): Binder => ({ id: x.id, kind: 'binder', name: x.name.slice(0, 60), color: /^#[0-9a-f]{6}$/i.test(x.color) ? x.color : '#5b6470', order: Number.isFinite(x.order) ? x.order : 0, added: time(x.added),
      ...(text(x.cover) && /^(\w{1,20}|print:[0-9a-f-]{36})$/i.test(x.cover) ? { cover: x.cover } : {}), ...(text(x.label) ? { label: x.label.slice(0, 20) } : {}), ...(x.pinned === true ? { pinned: true } : {}), ...(x.box === true ? { box: true } : {}), ...(POCKETS.includes(x.pockets as 9) ? { pockets: x.pockets } : {}), ...asked('binder', x, `binder “${x.name}”`) }));
  const inBackup = new Set(binders.map((x) => x.id));
  const readEntries = (l: Entry[], fine: (n: unknown) => boolean) => l.filter((x) => {
    const what = `${x?.qty ?? '?'} ${x?.name ?? 'card'}`;
    if (!id(x?.print) || !id(x?.oid) || !fine(x?.qty) || !FINISHES.includes(x.finish) || !CONDITIONS.includes(x.condition) || !text(x.lang)) { skipped.push(what); return false; }
    return fresh(x, what);
  }).map((x): Entry => { const place = x.binder && inBackup.has(x.binder) ? cleanPlace(x.place) : undefined; return {
    id: x.id, kind: 'entry', print: x.print, oid: x.oid, qty: x.qty, finish: x.finish, condition: x.condition, lang: x.lang,
    binder: x.binder && inBackup.has(x.binder) ? x.binder : null, added: time(x.added),
    ...(text(x.note) ? { note: x.note } : {}), ...(text(x.name) ? { name: x.name } : {}), ...(text(x.set) ? { set: x.set } : {}), ...(text(x.num) ? { num: x.num } : {}), ...(place ? { place } : {}), ...counted(x), ...asked('entry', x, x.name ?? 'a card'),
  }; });
  const entries = readEntries(b.entries, count), owed = Array.isArray(b.owed) ? readEntries(b.owed, (n) => Number.isInteger(n) && (n as number) < 0 && (n as number) > -1e6) : [];
  const decks = b.decks.filter((x) => (text(x?.name) && Array.isArray(x.cards) ? fresh(x, `Deck “${x.name}”`) : (skipped.push('A damaged deck'), false))).map((x): Deck => {
    const cards = x.cards.filter((c) => { const ok = id(c?.oid) && count(c.qty) && BOARDS.includes(c.board) && (c.print === undefined || id(c.print)); if (!ok) skipped.push(`${c?.name ?? 'A card'} in “${x.name}”`); return ok; })
      .map((c): DeckCard => ({ ...(text(c.id) ? { id: c.id } : {}), oid: c.oid, ...(c.print ? { print: c.print } : {}), qty: c.qty, board: c.board, ...(text(c.name) ? { name: c.name } : {}), ...counted(c) }));
    return { id: x.id, kind: 'deck', name: x.name, format: text(x.format) ? x.format : 'casual', cards, added: time(x.added), edited: time(x.edited), ...(text(x.notes) ? { notes: x.notes } : {}), ...(x.meant && typeof x.meant === 'object' ? { meant: { ...(typeof x.meant.loops === 'boolean' ? { loops: x.meant.loops } : {}), ...(typeof x.meant.turns === 'boolean' ? { turns: x.meant.turns } : {}) } } : {}), ...asked('deck', x, `deck “${x.name}”`) };
  });
  if (b.goals !== undefined && !Array.isArray(b.goals)) fail('This backup file is damaged.');
  const goals = b.goals?.filter((x) => (text(x?.name) && (text(x.set) || Array.isArray(x.list)) ? fresh(x, `Goal “${x.name}”`) : (skipped.push('A damaged goal'), false))).map((x): Goal => ({
    id: x.id, kind: 'goal', name: x.name.slice(0, 60), ...(text(x.set) ? { set: x.set } : { list: x.list!.filter((c) => { const ok = id(c?.oid) && (c.print === undefined || id(c.print)); if (!ok) skipped.push(`${c?.name ?? 'A card'} in “${x.name}”`); return ok; }) }),
    count: x.count === 'prints' ? 'prints' : 'cards', variants: x.variants === true, finish: x.finish === 'foil' || x.finish === 'both' ? x.finish : 'any', ...(x.pinned === true ? { pinned: true } : {}), added: time(x.added), ...asked('goal', x, `goal “${x.name}”`),
  }));
  if (b.searches !== undefined && !Array.isArray(b.searches)) fail('This backup file is damaged.');
  const searches = b.searches?.flatMap((x): Saved[] => {
    const rule = readRule(x?.rule);
    if (!text(x?.name) || !rule) { skipped.push(text(x?.name) ? `Saved search “${x.name}”` : 'A damaged saved search'); return []; }
    if (!fresh(x, `Saved search “${x.name}”`)) return [];
    return [{ id: x.id, kind: 'search', name: x.name.slice(0, 60), rule, ...(x.pinned === true ? { pinned: true } : {}), ...(x.shelf === true ? { shelf: true } : {}), ...(text(x.cover) && /^(\w{1,20}|print:[0-9a-f-]{36})$/i.test(x.cover) ? { cover: x.cover } : {}), added: time(x.added), ...asked('search', x, `saved search “${x.name}”`) }];
  });
  return { entries, binders, decks, ...(owed.length ? { owed } : {}), ...(goals ? { goals } : {}), ...(searches ? { searches } : {}), made: text(b.made) ? b.made : '', skipped };
}
function fail(why: string): never { throw new Error(why); }

export interface Plan { put: Item[]; remove: string[]; cards: [before: number, after: number]; binders: [number, number]; decks: [number, number]; newDecks: string[]; lostDecks: string[];
  /** Copies the backup was still asking about, because they'd been moved in two places at once. */
  disputed: number;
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
  newSearches: string[]; lostSearches: string[];
  /** Decks that are here in a newer version, with the old one on a separate copy, and the searches coming back that look in them. */
  moved: { deck: string; to: string; searches: string[] }[] }
const total = (l: Entry[]) => l.reduce((n, e) => n + e.qty, 0);

/** A count coming back from a backup replaces the one here, so it counts as a correction, and two devices restoring the same file agree. */
function recount<T extends Entry | DeckCard>(then: T, now: T | undefined): { item: T; was?: string; is?: string } {
  if (!now || now.qty === then.qty || !same(now.counted, then.counted)) return { item: then };
  const is = crypto.randomUUID();
  return { item: { ...then, counted: { id: is, qty: then.qty } }, was: then.counted?.id ?? '', is };
}
function putBack(now: Data, b: Data): Item[] {
  const here = new Map([...now.entries, ...(now.emptied ?? [])].map((e) => [e.id, e])), decks = new Map(now.decks.map((d) => [d.id, d]));
  const moveOn = (l: Clash[] | undefined, was: string | undefined, is: string | undefined, line?: string) => l?.map((c) => (c.field === 'qty' && is && c.over === was && c.line === line ? { ...c, over: is } : c));
  const entries = [...b.entries, ...owing(b)].map((e) => { const r = recount(e, here.get(e.id)); return r.is && e.clash ? { ...r.item, clash: moveOn(e.clash, r.was, r.is) } : r.item; });
  return [...b.binders, ...entries, ...b.decks.map((d) => {
    const mine = new Map(decks.get(d.id)?.cards.map((c) => [lineId(c), c]));
    let clash = d.clash;
    const cards = d.cards.map((c) => { const r = recount(c, mine.get(lineId(c))); clash = moveOn(clash, r.was, r.is, lineId(c)); return r.item; });
    return { ...d, cards, ...(clash ? { clash } : {}) };
  }), ...(b.goals ?? []), ...(b.searches ?? [])];
}

/** Make everything match the backup. */
export function planReplace(now: Data, b: Data): Plan {
  const keep = new Set([...b.entries, ...owing(b), ...b.binders, ...b.decks, ...(b.goals ?? []), ...(b.searches ?? [])].map((x) => x.id));
  // A backup from before goals or saved searches existed says nothing about them, so they stay.
  const goals = b.goals ? now.goals ?? [] : [];
  const searches = b.searches ? now.searches ?? [] : [];
  const remove = [...now.entries, ...owing(now), ...now.binders, ...now.decks, ...goals, ...searches].filter((x) => !keep.has(x.id)).map((x) => x.id);
  return {
    put: putBack(now, b), remove, cards: [total(now.entries), total(b.entries)], binders: [now.binders.length, b.binders.length], decks: [now.decks.length, b.decks.length],
    newDecks: b.decks.filter((d) => !now.decks.some((x) => x.id === d.id)).map((d) => d.name), lostDecks: now.decks.filter((d) => !keep.has(d.id)).map((d) => d.name), disputed: owing(b).reduce((n, e) => n - e.qty, 0), kept: 0, unsure: [], unsureDecks: [], notes: [],
    newGoals: (b.goals ?? []).filter((g) => !now.goals?.some((x) => x.id === g.id)).map((g) => g.name), lostGoals: goals.filter((g) => !keep.has(g.id)).map((g) => g.name),
    newSearches: (b.searches ?? []).filter((s) => !now.searches?.some((x) => x.id === s.id)).map((s) => s.name), lostSearches: searches.filter((s) => !keep.has(s.id)).map((s) => s.name), moved: [],
  };
}

/**
 * Bring back only what's missing. Never lowers a count or changes a card, and doing it twice adds nothing more.
 * Every copy here answers for one copy in the backup: first its own stack, then one with the same details, then one that was only
 * moved or regraded. Copies in the backup with nothing left to answer for them come back.
 * @param addUnsure also bring back what may have been changed on purpose
 * @param opts.live searches coming back look in a deck as it is now, rather than in the old version that comes back beside it
 * @param opts.db for finding decks named in a search's own words
 */
export function planMissing(now: Data, b: Data, newId: () => string, addUnsure = false, { live, db }: { live?: boolean; db?: CardDB } = {}): Plan {
  const put: Item[] = [];
  const used = new Set([...now.entries, ...(now.emptied ?? []), ...now.binders, ...now.decks, ...(now.goals ?? []), ...(now.searches ?? [])].map((x) => x.id));
  const binder = new Map<string, string>();
  const { pairs } = pairUp(b.binders, now.binders);
  for (const x of b.binders) {
    const mine = pairs.get(x.id);
    binder.set(x.id, mine?.id ?? x.id);
    if (!mine) put.push(x);
  }
  const details = (e: Entry) => [e.print, e.finish, e.condition, e.lang, e.binder ?? '', e.note ?? '', placeText(e.place)].join('|');
  const printing = (e: Entry) => [e.print, e.finish, e.lang].join('|');
  const byCard = new Map<string, { want: { e: Entry; left: number }[]; here: { e: Entry; left: number }[] }>();
  const card = (oid: string) => byCard.get(oid) ?? byCard.set(oid, { want: [], here: [] }).get(oid)!;
  for (const e of b.entries) card(e.oid).want.push({ e: { ...e, binder: e.binder && (binder.get(e.binder) ?? null),
    ...(e.clash ? { clash: e.clash.map((c) => (c.field === 'binder' && c.other.binder ? { ...c, other: { ...c.other, binder: binder.get(String(c.other.binder)) ?? c.other.binder } } : c)) } : {}) }, left: e.qty });
  for (const e of now.entries) card(e.oid).here.push({ e, left: e.qty });

  const raised = new Map<string, Entry>(), kept = new Set<string>();
  const unsure: Entry[] = [];
  let added = 0;
  /** For each printing and finish: copies in the backup, how many of those will be here afterwards, and how many are being brought back. */
  const kind = (e: Entry) => `${e.oid}|${e.print}|${e.finish}`, tally = new Map<string, { file: number; here: number; brought: number }>();
  const of = (e: Entry) => tally.get(kind(e)) ?? tally.set(kind(e), { file: 0, here: 0, brought: 0 }).get(kind(e))!;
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
      added += n; of(e).here += n; of(e).brought += n;
      const twin = e.clash?.length ? undefined : now.entries.find((x) => x.oid === e.oid && details(x) === details(e));
      if (twin) { const t = raised.get(twin.id) ?? twin; raised.set(twin.id, { ...t, qty: t.qty + n }); return; }
      const id = used.has(e.id) ? newId() : e.id;
      used.add(id);
      // A question about how many there were makes no sense for only some of them.
      const clash = n === e.qty ? e.clash : e.clash?.filter((c) => c.field !== 'qty'), { clash: _, ...rest } = e;
      put.push({ ...rest, qty: n, id, ...(clash?.length ? { clash } : {}) });
    };
    for (const w of want) { const t = of(w.e); t.file += w.e.qty; t.here += w.e.qty - w.left; }
    for (const w of want) {
      if (!w.left) continue;
      const certain = Math.min(sure, w.left), doubtful = w.left - certain;
      sure -= certain;
      if (certain) bring(w.e, certain);
      if (doubtful) { unsure.push({ ...w.e, qty: doubtful }); if (addUnsure) bring(w.e, doubtful); }
    }
  }
  put.push(...raised.values());
  // Copies that were moved twice are too many by some number, which only the user can settle. Bringing any of them back brings the question too.
  let disputed = 0;
  for (const [k, t] of tally) {
    const asked = owing(b).filter((e) => kind(e) === k), debt = asked.reduce((n, e) => n - e.qty, 0);
    if (!debt || !t.brought) continue;
    let left = Math.max(0, t.here - (t.file - debt)) - owing(now).filter((e) => kind(e) === k).reduce((n, e) => n - e.qty, 0);
    for (const e of asked) {
      const mine = now.emptied?.find((x) => x.id === e.id), n = Math.min(left, -e.qty);
      if (n <= 0 || mine?.got?.some((x) => x.endsWith('>'))) continue;
      left -= n; disputed += n;
      const { got: _, ...rest } = e;
      put.push(mine ? { ...mine, qty: mine.qty - n } : { ...rest, qty: -n, id: used.has(e.id) ? newId() : e.id, binder: e.binder && (binder.get(e.binder) ?? null) });
    }
  }

  const newDecks: string[] = [], unsureDecks: string[] = [], notes: string[] = [];
  /** Where the old version of a deck is, when that isn't the deck itself. */
  const copies: { deck: Deck; to: Deck; live: boolean }[] = [];
  for (const d of b.decks) {
    const alike = (x: Deck) => x.format === d.format && sameCards(x.cards, d.cards);
    const mine = now.decks.find((x) => x.id === d.id), copy = now.decks.find((x) => x.name === `${d.name} (backup)` && alike(x) && (!d.notes || x.notes === d.notes));
    const separate = () => { const back = { ...d, id: newId(), name: `${d.name} (backup)` }; put.push(back); newDecks.push(back.name); copies.push({ deck: d, to: back, live: true }); };
    if (copy) { if (copy.id !== d.id && !(mine && alike(mine))) copies.push({ deck: d, to: copy, live: !!mine }); continue; }
    if (!mine) { put.push(d); newDecks.push(d.name); continue; }
    if (!alike(mine)) { separate(); continue; }
    const here = noteParts(mine.notes);
    if (noteParts(d.notes).every((p) => here.includes(p))) continue;
    if (!here.length) { put.push({ ...mine, notes: d.notes }); notes.push(mine.name); continue; }
    unsureDecks.push(mine.name);
    if (addUnsure) separate();
  }
  const alikeGoal = (x: Goal, y: Goal) => x.id === y.id || (x.name === y.name && x.set === y.set && same(x.list, y.list) && x.count === y.count && x.finish === y.finish && !x.variants === !y.variants);
  const goals = (b.goals ?? []).filter((g) => !now.goals?.some((x) => alikeGoal(x, g)));
  // A binder that was matched by name has another id here. A deck with a newer version here has its old one on a copy, and that's what the search was made for.
  const moved = new Map<Deck, string[]>();
  const searches = (b.searches ?? []).flatMap((s): Saved[] => {
    let rule = pointTo(s.rule, binder);
    const uses: Deck[] = [];
    for (const c of copies) {
      const to = moveDeck(rule, c.deck, c.to, db && { db, decks: b.decks, binders: b.binders });
      if (same(to, rule)) continue;
      if (c.live) uses.push(c.deck);
      if (!live || !c.live) rule = to;
    }
    if (now.searches?.some((x) => x.id === s.id || (x.name === s.name && (same(x.rule, s.rule) || same(x.rule, rule))))) return [];
    for (const d of uses) moved.set(d, [...(moved.get(d) ?? []), s.name]);
    return [{ ...s, rule }];
  });
  put.push(...goals, ...searches);
  const newBinders = put.filter((x) => x.kind === 'binder').length;
  return { put, remove: [], cards: [total(now.entries), total(now.entries) + added], binders: [now.binders.length, now.binders.length + newBinders], decks: [now.decks.length, now.decks.length + newDecks.length], newDecks, lostDecks: [], disputed, kept: kept.size, unsure, unsureDecks, notes, newGoals: goals.map((g) => g.name), lostGoals: [], newSearches: searches.map((s) => s.name), lostSearches: [],
    moved: copies.flatMap((c) => (moved.has(c.deck) ? [{ deck: now.decks.find((x) => x.id === c.deck.id)!.name, to: c.to.name, searches: moved.get(c.deck)! }] : [])) };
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
  /** Names shared by more than one binder, deck or goal, where nothing says which is which. */
  unclear: string[];
  /** In both, but with something different about them. */
  different: string[];
}
const FIELD = { print: 'printing', finish: 'finish', condition: 'condition', lang: 'language', binder: 'binder', place: 'location', note: 'note', clash: 'unanswered question' } as const;

/** Compare what a backup holds with what's here, card by card. */
export function compareBackup(now: Data, file: Data): Compared {
  const out: Compared = { exact: false, onlyInFile: [], onlyHere: [], different: [], unclear: [] };
  const { pairs } = pairUp(file.binders, now.binders);
  /** The file's binder as it's known here. One brought back from a backup may have a new id. */
  const known = (d: Data, b: unknown) => (!b || !d.binders.some((x) => x.id === b) ? '' : d === file ? pairs.get(String(b))?.id ?? String(b) : String(b));
  /** Questions still open, with the answer in use and the other one. */
  const asked = (d: Data, x: Item) => openClashes(x).map((c) => JSON.stringify(c.field === 'qty' ? [c.line ?? '', askedAbout(x, c)!.qty, otherCount(x, c)]
    : [c.field, Object.entries(c.other).map(([k, v]) => (k === 'binder' ? [k, known(d, v) || v] : k === 'rule' && d === file ? [k, pointTo(v as Saved['rule'], ids)] : [k, v])).sort()])).sort().join();
  const ids = new Map([...pairs].map(([k, v]) => [k, v.id]));
  const side = (d: Data) => {
    const stacks = new Map<string, { e: Entry; binder: string; clash: string; qty: number }>();
    for (const e of d.entries) {
      const name = known(d, e.binder), clash = asked(d, e), k = [e.oid, e.print, e.finish, e.condition, e.lang, name, e.note ?? '', placeText(e.place), clash, clash && e.qty].join('|');
      const s = stacks.get(k);
      if (s) s.qty += e.qty; else stacks.set(k, { e, binder: name, clash, qty: e.qty });
    }
    return stacks;
  };
  const a = side(file), z = side(now);
  for (const [k, s] of a) { const t = z.get(k); if (!t) continue; const n = Math.min(s.qty, t.qty); s.qty -= n; t.qty -= n; }
  const left = (m: typeof a) => { const by = new Map<string, { e: Entry; binder: string; clash: string; qty: number }[]>(); for (const s of m.values()) if (s.qty) by.set(s.e.oid, [...(by.get(s.e.oid) ?? []), s]); return by; };
  const inFile = left(a), here = left(z);
  const label = (s: { e: Entry }) => s.e.name ?? 'card';
  for (const [oid, list] of inFile) for (const s of list) for (const t of here.get(oid) ?? []) {
    const n = Math.min(s.qty, t.qty);
    if (!n) continue;
    s.qty -= n; t.qty -= n;
    const fields = (Object.keys(FIELD) as (keyof typeof FIELD)[]).filter((f) => (f === 'binder' || f === 'clash' ? s[f] !== t[f] : f === 'place' ? !same(s.e.place, t.e.place) : (s.e[f] ?? '') !== (t.e[f] ?? '')));
    out.different.push(`${n} ${label(s)}: ${fields.map((f) => FIELD[f]).join(', ')}`);
  }
  const rest = (by: typeof inFile) => [...by.values()].flat().filter((s) => s.qty).map((s) => `${s.qty} ${label(s)}`);
  out.onlyInFile.push(...rest(inFile)); out.onlyHere.push(...rest(here));

  // Every detail counts, because it decides which stacks the copy could be taken from.
  const debts = (d: Data) => { const m = new Map<string, { name: string; n: number }>(); for (const e of owing(d)) { const k = [e.oid, e.print, e.finish, e.condition, e.lang, known(d, e.binder), e.note ?? '', placeText(e.place), e.qty].join('|'); m.set(k, { name: e.name ?? 'card', n: (m.get(k)?.n ?? 0) + 1 }); } return m; };
  const [inBackup, open] = [debts(file), debts(now)];
  // Two questions can look the same, so they're counted rather than only looked for.
  for (const k of new Set([...inBackup.keys(), ...open.keys()])) {
    const a = inBackup.get(k)?.n ?? 0, z = open.get(k)?.n ?? 0;
    if (a !== z) out.different.push(`${(inBackup.get(k) ?? open.get(k))!.name}: questions about copies moved in two places at once, ${a} in the file and ${z} here`);
  }

  const pair = <T extends Binder | Deck | Goal | Saved>(f: T[], h: T[], what: string, differs: (x: T, y: T) => string[]) => {
    const { pairs, unclear } = pairUp<T>(f, h), taken = new Set([...pairs.values()].map((y) => y.id));
    const title = (x: T, all: T[]) => (x.kind === 'binder' ? binderLabel(x, all as Binder[]) : x.name);
    for (const x of f) {
      const y = pairs.get(x.id);
      if (!y) { out.onlyInFile.push(`${what} “${title(x, f)}”`); continue; }
      const d = [...(x.name !== y.name ? ['name'] : []), ...differs(x, y), ...(asked(file, x) !== asked(now, y) ? ['unanswered question'] : [])];
      if (d.length) out.different.push(`${what} “${title(y, h)}”: ${d.join(', ')}`);
    }
    for (const y of h) if (!taken.has(y.id)) out.onlyHere.push(`${what} “${title(y, h)}”`);
    for (const n of unclear) out.unclear.push(`${what} “${n}”: ${f.filter((x) => nameKey(x) === nameKey({ name: n })).length} in the file, ${h.filter((x) => nameKey(x) === nameKey({ name: n })).length} here`);
  };
  pair(file.binders, now.binders, 'Binder', (x, y) => [...(x.color !== y.color ? ['color'] : []), ...(x.cover !== y.cover ? ['cover'] : []), ...((x.label ?? '') !== (y.label ?? '') ? ['label'] : []), ...(!x.pinned !== !y.pinned ? ['pin'] : []), ...(!x.box !== !y.box || (x.pockets ?? 9) !== (y.pockets ?? 9) ? ['page layout'] : [])]);
  pair(file.decks, now.decks, 'Deck', (x, y) => [...(x.format !== y.format ? ['format'] : []), ...(sameCards(x.cards, y.cards) ? [] : ['cards']), ...((x.notes ?? '') !== (y.notes ?? '') ? ['notes'] : []), ...(same(x.meant ?? {}, y.meant ?? {}) ? [] : ['answers about its power'])]);
  pair(file.goals ?? [], now.goals ?? [], 'Goal', (x, y) => [...(x.set !== y.set || !same(x.list, y.list) ? ['cards'] : []), ...(x.count !== y.count || x.variants !== y.variants || x.finish !== y.finish ? ['what counts'] : []), ...(!x.pinned !== !y.pinned ? ['pin'] : [])]);
  pair(file.searches ?? [], now.searches ?? [], 'Saved search', (x, y) => [...(same(pointTo(x.rule, ids), y.rule) ? [] : ['what it looks for']), ...(!x.pinned !== !y.pinned || !x.shelf !== !y.shelf ? ['pin'] : []), ...(x.cover !== y.cover ? ['cover'] : [])]);
  out.exact = !out.onlyInFile.length && !out.onlyHere.length && !out.different.length;
  return out;
}
