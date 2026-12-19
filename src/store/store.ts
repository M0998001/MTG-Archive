// The user's data. Kept in memory for speed, saved to the device on every change, and synced when signed in.
import { useSyncExternalStore } from 'react';
import { idb } from './idb.ts';
import { askedAbout, lineId, lineKey, merge, otherCount, same, tidy } from './merge.ts';
import type { Binder, Board, Clash, Deck, DeckCard, Entry, Goal, Item, Kind, Place, Saved } from './types.ts';

/** How an item is stored: the item plus what syncing needs to know about it. */
export interface Stored {
  id: string;
  kind: Kind;
  data: Item | null;
  modified: number;
  deleted: boolean;
  /** Has changes the cloud hasn't accepted yet. */
  dirty: boolean;
  /** The cloud's number for the version our changes started from. 0 if the cloud has never seen it. */
  rev?: number;
  /** That version's content, kept while there are unsent changes so they can be combined with someone else's. */
  base?: Item | null;
  /** Versions sent without hearing back. The cloud may or may not have them. */
  sent?: { seq: number; data: Item | null }[];
  /** Number of the last version this device sent. Never goes back, so the cloud can say how far it got. */
  seq?: number;
  /** How many times this has been written on this device, so a tab can tell whether another has written it since. */
  n?: number;
}
export interface Remote { id: string; kind: Kind; data: Item | null; deleted: boolean; modified: number; rev: number;
  /** For each device, the number of its last version that this one includes. */
  seen: Record<string, number> }

export interface Snapshot {
  ready: boolean;
  /** 'load': saved cards couldn't be opened. 'save': recent changes aren't on this device yet. */
  problem?: 'load' | 'save';
  full?: boolean;
  /** Goes up when the device's data is cleared, such as on sign-out. Anything started before that is out of date. */
  epoch: number;
  entries: Entry[];
  binders: Binder[];
  decks: Deck[];
  goals: Goal[];
  searches: Saved[];
  owned: Map<string, number>;
  ownedPrints: Map<string, number>;
  inDecks: Map<string, number>;
}

const items = new Map<string, Stored>();
/** What this tab last saw on the device for each item. A change made here started from that. */
const onDevice = new Map<string, Stored>();
/** Which clearing of the store this tab's items belong to. */
let mark: unknown;
const listeners = new Set<() => void>();
let ready = false, problem: Snapshot['problem'], full = false, epoch = 0;
let snapshot: Snapshot = build();
let onLocalChange = () => {};
export const setChangeHook = (f: () => void) => { onLocalChange = f; };
export const getEpoch = () => epoch;

const live = (s: Stored | undefined): Item | null => (s && !s.deleted ? s.data : null);

/** The same copies in another binder. Their old pocket doesn't go with them. */
function inBinder(e: Entry, binder: string | null): Entry {
  if (e.binder === binder) return e;
  const { place: _, ...rest } = e;
  return { ...rest, binder };
}

function build(): Snapshot {
  const entries: Entry[] = [], binders: Binder[] = [], decks: Deck[] = [], goals: Goal[] = [], searches: Saved[] = [];
  const owned = new Map<string, number>(), ownedPrints = new Map<string, number>(), inDecks = new Map<string, number>();
  const bump = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n);
  for (const s of items.values()) {
    const d = live(s);
    if (!d) continue;
    if (d.kind === 'entry') { entries.push(d); bump(owned, d.oid, d.qty); bump(ownedPrints, d.print, d.qty); }
    else if (d.kind === 'binder') binders.push(d);
    else if (d.kind === 'goal') goals.push(d);
    else if (d.kind === 'search') searches.push(d);
    else if (d.kind === 'deck') { decks.push(d); for (const c of d.cards) if (c.board !== 'maybe') bump(inDecks, c.oid, c.qty); }
  }
  // An entry whose binder was deleted on another device falls back to "not in a binder".
  const known = new Set(binders.map((b) => b.id));
  for (let i = 0; i < entries.length; i++) if (entries[i].binder && !known.has(entries[i].binder!)) entries[i] = inBinder(entries[i], null);
  const pinned = (x: { pinned?: boolean }) => (x.pinned ? 0 : 1);
  binders.sort((a, b) => pinned(a) - pinned(b) || a.order - b.order || a.added - b.added);
  decks.sort((a, b) => b.edited - a.edited);
  goals.sort((a, b) => pinned(a) - pinned(b) || b.added - a.added);
  searches.sort((a, b) => pinned(a) - pinned(b) || b.added - a.added);
  return { ready, problem, full, epoch, entries, binders, decks, goals, searches, owned, ownedPrints, inDecks };
}
function publish() {
  snapshot = build();
  for (const l of listeners) l();
}

export const getData = () => snapshot;
export const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const useData = () => useSyncExternalStore(subscribe, getData);

export async function loadStore() {
  try {
    const got = await idb.load<Stored>();
    mark = got.mark;
    for (const s of got.rows) takeIn(s);
    ready = true;
    if (missed) void catchUp();
    problem = undefined;
  } catch { problem = 'load'; }
  publish();
}

// Other open tabs ------------------------------------------------------------------------------------------------

type TabMessage = { mark: unknown; put: Stored[] };
const tabs = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel('mtg-archive');
(tabs as { unref?: () => void } | undefined)?.unref?.();
tabs?.addEventListener('message', (e: MessageEvent<TabMessage>) => {
  if (e.data.mark !== mark) { void catchUp(); return; }
  for (const s of e.data.put ?? []) takeIn(s);
  publish();
});

let missed = false;
/** Another tab wrote this. Combine it with anything not saved here yet. */
function takeIn(s: Stored) {
  const was = onDevice.get(s.id);
  if (was && (s.n ?? 0) <= (was.n ?? 0)) return;
  const mine = items.get(s.id);
  onDevice.set(s.id, s);
  items.set(s.id, mine && unsaved.has(s.id) ? combine(was, mine, s) : s);
}

/** One item changed in two tabs, starting from the same version. */
function combine(was: Stored | undefined, mine: Stored, other: Stored): Stored {
  const data = merge(live(was), live(mine), live(other));
  // Whichever tab has heard from the cloud most recently knows where syncing stands.
  const ahead = (a: Stored, b: Stored) => (a.rev ?? 0) - (b.rev ?? 0) || (a.seq ?? 0) - (b.seq ?? 0) || +a.dirty - +b.dirty;
  const sync = ahead(mine, other) > 0 ? mine : other;
  const both = { ...sync, data, deleted: data === null, modified: Math.max(stamp(), mine.modified + 1, other.modified + 1) };
  if (same(data, live(sync))) return { ...both, modified: sync.modified };
  return sync.dirty ? both : { ...both, dirty: true, base: live(sync) };
}

/** Read everything again. Messages between tabs can be missed while one is asleep, or after another tab signs out. */
export async function catchUp(): Promise<void> {
  if (!ready) { missed = true; return; }
  const at = epoch, then = mark;
  const got = await idb.load<Stored>().catch(() => null);
  if (!got) return;
  // This tab cleared the store itself in the meantime, so what was read is already out of date.
  if (at !== epoch || then !== mark) return catchUp();
  if (got.mark !== mark) { mark = got.mark; items.clear(); onDevice.clear(); unsaved.clear(); epoch++; }
  for (const s of got.rows) takeIn(s);
  publish();
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void catchUp(); });

// Saving -----------------------------------------------------------------------------------------------------------

/** Ids whose newest version isn't safely on this device. */
const unsaved = new Set<string>();
let writing: Promise<void> = Promise.resolve();

function write(ids: string[]): Promise<void> {
  const at = epoch;
  for (const id of ids) unsaved.add(id);
  writing = writing.then(async () => {
    for (let attempt = 0; ; attempt++) {
      if (at !== epoch) return;
      // Include anything that failed earlier, and always the newest version.
      const batch = [...unsaved].filter((id) => items.has(id));
      if (!batch.length) return;
      try {
        // Each item is read and written in one step. If another tab changed it since, both changes are kept.
        const from = new Map<string, Stored>();
        const wrote = await idb.update<Stored>(batch, mark, (id, now) => {
          const mine = items.get(id)!, was = onDevice.get(id);
          from.set(id, mine);
          return { ...(now && now.n !== was?.n ? combine(was, mine, now) : mine), n: (now?.n ?? 0) + 1 };
        });
        if (at !== epoch) return;
        // Another tab signed out or switched accounts, so these cards are no longer this device's to keep.
        if (!wrote) { await catchUp(); return; }
        let news = false;
        for (const s of wrote) {
          const used = from.get(s.id)!, mine = items.get(s.id)!, plain = s.modified === used.modified && same(s.data, used.data);
          onDevice.set(s.id, s);
          if (mine === used) { items.set(s.id, s); unsaved.delete(s.id); news ||= !plain; }
          else if (!plain) { items.set(s.id, combine(used, mine, s)); news = true; }
        }
        if (problem === 'save' && !unsaved.size) { problem = undefined; full = false; news = true; }
        if (news) publish();
        tabs?.postMessage({ mark, put: wrote });
        return;
      } catch (e) {
        if (attempt === 0) { await new Promise((r) => setTimeout(r, 300)); continue; }
        problem = 'save';
        full = (e as Error)?.name === 'QuotaExceededError';
        publish();
        return;
      }
    }
  });
  return writing;
}

/** Resolves once every change so far is on this device. Rejects if some couldn't be saved. */
export async function saved(): Promise<void> {
  // More may be queued while waiting.
  for (let w; w !== writing;) { w = writing; await w; }
  if (unsaved.size) throw new Error(full ? 'This device is out of storage, so that wasn’t saved. Free some space and try again.' : 'That couldn’t be saved on this device. Try again, or save a backup first.');
}
export const retrySave = () => write([]);

function commit(changes: Stored[], fromCloud = false): Promise<void> {
  if (!changes.length) return Promise.resolve();
  for (const c of changes) items.set(c.id, c);
  const done = write(changes.map((c) => c.id));
  publish();
  if (!fromCloud) onLocalChange();
  return done;
}

let lastStamp = 0;
/** Always increases, so two edits in the same millisecond still have an order. */
const stamp = () => (lastStamp = Math.max(Date.now(), lastStamp + 1));

function changed(id: string, kind: Kind, d: Item | null): Stored {
  const data = d && tidy(d);
  const old = items.get(id);
  return {
    id, kind, data, deleted: data === null, dirty: true, modified: Math.max(stamp(), (old?.modified ?? 0) + 1),
    rev: old?.rev ?? 0, base: old?.dirty ? old.base ?? null : live(old), ...(old?.sent ? { sent: old.sent } : {}), ...(old?.seq ? { seq: old.seq } : {}),
  };
}

/**
 * Save items, and return a function that takes back just this change.
 * If the item has changed again since, such as from another phone, that newer change is kept.
 */
export function save(list: Item[], removeIds: string[] = []): () => void {
  const at = epoch;
  const steps: { id: string; kind: Kind; before: Item | null; after: Item | null }[] = [];
  for (const d of list) steps.push({ id: d.id, kind: d.kind, before: live(items.get(d.id)), after: d });
  for (const id of removeIds) { const old = items.get(id); if (live(old)) steps.push({ id, kind: old!.kind, before: live(old), after: null }); }
  void commit(steps.map((s) => changed(s.id, s.kind, s.after)));
  let used = false;
  return () => {
    if (used || at !== epoch) return;
    used = true;
    const back = steps.flatMap((s) => {
      const now = live(items.get(s.id));
      const next = merge(s.after, s.before, now, false);
      return same(next, now) ? [] : [changed(s.id, s.kind, next)];
    });
    void commit(back);
  };
}

export const newId = (): string => crypto.randomUUID();

const sameStack = (a: Omit<Entry, 'id' | 'kind' | 'added' | 'qty'>, b: Entry) =>
  !a.clash && !b.clash && a.print === b.print && a.finish === b.finish && a.condition === b.condition && a.lang === b.lang && a.binder === b.binder && (a.note ?? '') === (b.note ?? '') && same(a.place, b.place);

export type NewEntry = Omit<Entry, 'id' | 'kind' | 'added'>;

/** Add copies to the collection, joining identical stacks. Returns an undo function. */
export function addEntries(list: NewEntry[]): () => void {
  const byPrint = new Map<string, Entry[]>();
  for (const e of snapshot.entries) { const l = byPrint.get(e.print); if (l) l.push(e); else byPrint.set(e.print, [e]); }
  const out = new Map<string, Entry>();
  const now = Date.now();
  for (const n of list) {
    const stack = byPrint.get(n.print) ?? [];
    const i = stack.findIndex((e) => sameStack(n, e));
    const next: Entry = i >= 0 ? { ...stack[i], qty: stack[i].qty + n.qty, added: now } : { ...n, id: newId(), kind: 'entry', added: now };
    if (i >= 0) stack[i] = next; else { stack.push(next); byPrint.set(n.print, stack); }
    out.set(next.id, next);
  }
  return save([...out.values()]);
}

/** Say how many copies there are, as opposed to adding or removing some. Someone else saying the same number at the same time means the same thing. */
export const countAs = <T extends Entry | DeckCard>(e: T, qty: number): T => ({ ...e, qty, counted: { id: newId(), qty } });

/** Save what was edited on a card's sheet. Anything left alone there stays as it is now, even if it has changed since the sheet was opened. */
export function editEntry(opened: Entry, change: Partial<Entry>): () => void {
  const now = snapshot.entries.find((e) => e.id === opened.id) ?? opened;
  const mine = Object.fromEntries(Object.entries(change).filter(([k, v]) => !same(v || undefined, opened[k as keyof Entry] || undefined)));
  const next: Entry = { ...now, ...mine };
  if (mine.qty !== undefined) Object.assign(next, countAs(next, next.qty));
  if (next.binder !== now.binder) delete next.place;
  if (!next.note) delete next.note;
  return updateEntries([next]);
}

/** Change entries. If a change makes two stacks identical they become one. Zero copies removes the entry. */
export function updateEntries(list: Entry[]): () => void {
  const changing = new Set(list.map((e) => e.id));
  const others = snapshot.entries.filter((e) => !changing.has(e.id));
  const byPrint = new Map<string, Entry[]>();
  for (const e of others) { const l = byPrint.get(e.print); if (l) l.push(e); else byPrint.set(e.print, [e]); }
  const out = new Map<string, Entry>();
  const remove: string[] = [];
  for (const e of list) {
    if (e.qty <= 0) { remove.push(e.id); continue; }
    const stack = byPrint.get(e.print) ?? [];
    const i = stack.findIndex((x) => sameStack(e, x));
    if (i >= 0) {
      stack[i] = { ...stack[i], qty: stack[i].qty + e.qty };
      out.set(stack[i].id, stack[i]);
      remove.push(e.id);
    } else { stack.push(e); byPrint.set(e.print, stack); out.set(e.id, e); }
  }
  return save([...out.values()], remove);
}

export function moveEntries(ids: string[], binder: string | null): () => void {
  const set = new Set(ids);
  return updateEntries(snapshot.entries.filter((e) => set.has(e.id))  .map((e) => inBinder(e, binder)));
}

/** Put some or all copies of a stack in a pocket or behind a divider. Copies left behind stay where they were. */
export function placeEntry(e: Entry, copies: number, binder: string | null, place?: Place): () => void {
  const { place: _, ...rest } = e;
  const there: Entry = { ...rest, binder, ...(place ? { place } : {}) };
  return updateEntries(copies >= e.qty ? [there] : [{ ...e, qty: e.qty - copies }, { ...there, id: newId(), qty: copies }]);
}

/** Answer one question left by two devices changing the same thing: keep the version in use, or take the other. */
export function settle(id: string, asked: Clash, takeOther: boolean): () => void {
  const now = live(items.get(id));
  const c = now?.clash?.find((x) => same(x, asked));
  if (!now || !c) return () => {};
  const left = now.clash!.filter((x) => x !== c);
  let next = { ...now, ...(takeOther && c.field !== 'qty' ? c.other : {}), clash: left.length ? left : undefined } as Item;
  if (takeOther && c.field === 'qty') {
    const qty = otherCount(now, c), line = askedAbout(now, c);
    if (next.kind === 'entry') next = countAs(next, qty);
    if (next.kind === 'deck') next = { ...next, cards: next.cards.flatMap((x) => (x !== line ? [x] : qty ? [countAs(x, qty)] : [])), edited: Date.now() };
  }
  if (!left.length) delete next.clash;
  if (next.kind === 'entry' && !next.place) delete next.place;
  return next.kind === 'entry' ? updateEntries([next]) : save([next]);
}

/** Delete a binder. Its cards either stay in the collection, outside any binder, or go with it. */
export function deleteBinder(id: string, withCards: boolean): () => void {
  const inside = snapshot.entries.filter((e) => e.binder === id);
  if (withCards) return save([], [id, ...inside.map((e) => e.id)]);
  const undoMove = updateEntries(inside.map((e) => inBinder(e, null)));
  const undoDelete = save([], [id]);
  return () => { undoDelete(); undoMove(); };
}

export function editDeck(id: string, f: (d: Deck) => Deck): () => void {
  const d = snapshot.decks.find((x) => x.id === id);
  if (!d) return () => {};
  return save([{ ...f(d), edited: Date.now() }]);
}

type Line = Pick<DeckCard, 'oid' | 'board' | 'print' | 'name'>;
/** Say how many copies of a line a board has. */
export const countDeckCard = (cards: DeckCard[], line: Line & { qty: number }): DeckCard[] =>
  setDeckCard(cards, line).map((c) => (lineKey(c) === lineKey(line) ? countAs(c, c.qty) : c));
/** Put this many copies of one printing on a board. Each printing has its own line. */
export function setDeckCard(cards: DeckCard[], line: Line & { qty: number }): DeckCard[] {
  const k = lineKey(line);
  const i = cards.findIndex((c) => lineKey(c) === k);
  if (line.qty <= 0) return cards.filter((_, n) => n !== i);
  if (i >= 0) return cards.map((c, n) => (n === i ? { ...c, qty: line.qty } : c));
  // A line that moved away from here may still go by this place's name, so a new one needs its own.
  return [...cards, { ...(cards.some((c) => lineId(c) === k) ? { id: newId() } : {}), oid: line.oid, board: line.board, qty: line.qty, ...(line.print ? { print: line.print } : {}), ...(line.name ? { name: line.name } : {}) }];
}
/** Move copies of a line to another board, or give them another printing. A line changed as a whole stays the same line. */
export function changeDeckLine(cards: DeckCard[], line: DeckCard, qty: number, to: { board?: Board; print?: string }): DeckCard[] {
  const i = cards.findIndex((c) => lineKey(c) === lineKey(line));
  if (i < 0) return cards;
  const was = cards[i], next = { ...was, ...to };
  if (lineKey(next) === lineKey(was)) return cards;
  const there = cards.some((c, n) => n !== i && lineKey(c) === lineKey(next));
  if (qty >= was.qty && !there) return cards.map((c, n) => (n === i ? { ...next, id: lineId(was) } : c));
  return addDeckCard(setDeckCard(cards, { ...was, qty: was.qty - qty }), { ...next, qty: Math.min(qty, was.qty) });
}
/** Add copies. Without a chosen printing they join whichever line of that card the board already has. */
export function addDeckCard(cards: DeckCard[], line: Line & { qty: number }): DeckCard[] {
  const there = cards.find((c) => (line.print ? lineKey(c) === lineKey(line) : c.oid === line.oid && c.board === line.board));
  return setDeckCard(cards, { ...line, print: there?.print ?? line.print, qty: (there?.qty ?? 0) + line.qty });
}

// Used by sync ---------------------------------------------------------------------------------------------

export class Stale extends Error {}

export const pendingItems = () => [...items.values()].filter((s) => s.dirty);
let device = '';
/** This device's name for itself within an account. A new one is made each time an account is added. */
export const setDevice = (id: string) => { device = id; };

/**
 * Note what is about to be sent, before sending it, in case the answer never arrives.
 * Takes ids and reads each item now, because it may have been edited while earlier ones were being sent.
 */
export async function beforeSend(ids: string[], at: number): Promise<{ stored: Stored; seq: number }[]> {
  if (at !== epoch) throw new Stale();
  const out = ids.flatMap((id) => {
    const s = items.get(id);
    if (!s?.dirty) return [];
    const data = live(s);
    const last = s.sent?.[s.sent.length - 1];
    if (last && same(last.data, data)) return [{ stored: s, seq: last.seq }];
    const seq = (s.seq ?? 0) + 1;
    const stored = { ...s, seq, sent: [...(s.sent ?? []), { seq, data }] };
    items.set(id, stored);
    return [{ stored, seq }];
  });
  void write(out.map((o) => o.stored.id));
  await saved();
  if (at !== epoch) throw new Stale();
  return out;
}

/** The cloud accepted these versions. Anything edited since stays marked as changed. */
export function markSynced(list: { stored: Stored; rev: number }[], at: number): Promise<void> {
  if (at !== epoch) throw new Stale();
  return commit(list.flatMap(({ stored, rev }): Stored[] => {
    const now = items.get(stored.id);
    if (!now) return [];
    const { base: _b, sent: _s, ...rest } = now;
    if (now.modified === stored.modified) return [{ ...rest, dirty: false, rev }];
    return [{ ...rest, dirty: true, rev, base: live(stored) }];
  }), true);
}

/** Take in versions from the cloud, combining them with changes made here. */
export function applyRemote(list: Remote[], at: number): Promise<void> {
  if (at !== epoch) throw new Stale();
  const out: Stored[] = [];
  for (const r of list) {
    const mine = items.get(r.id);
    if (mine && (mine.rev ?? 0) >= r.rev) {
      // If this device's count ever fell behind the cloud's record of it, catch up so the change can go through.
      const got = r.seen[device] ?? 0;
      if (mine.dirty && got > (mine.seq ?? 0)) { const { sent: _s, ...rest } = mine; out.push({ ...rest, seq: got }); }
      continue;
    }
    const theirs = r.deleted ? null : r.data;
    const clean: Stored = { id: r.id, kind: r.kind, data: theirs, deleted: theirs === null, modified: r.modified, dirty: false, rev: r.rev, ...(mine?.seq ? { seq: mine.seq } : {}) };
    if (!mine?.dirty) { out.push(clean); continue; }
    // If the cloud's version already includes something we sent, only what we changed after that is new.
    const got = r.seen[device] ?? 0;
    const included = mine.sent?.findLast((x) => x.seq <= got);
    const next = merge(included ? included.data : mine.base ?? null, live(mine), theirs);
    out.push(same(next, theirs) ? clean : { ...clean, data: next, deleted: next === null, dirty: true, modified: Math.max(stamp(), mine.modified + 1), base: theirs });
  }
  return commit(out, true);
}

/** Treat everything here as new to the cloud. Used when cards logged without an account join one. */
export function markAllDirty(): Promise<void> {
  return commit([...items.values()].filter((s) => !s.deleted).map(({ id, kind, data, modified }) => ({ id, kind, data, modified, deleted: false, dirty: true, rev: 0, base: null })), true);
}

/** Empty the device, along with any settings that only made sense for those cards. */
export async function clearStore(alsoMeta: string[] = []) {
  epoch++;
  items.clear();
  onDevice.clear();
  unsaved.clear();
  if (problem === 'save') problem = undefined;
  publish();
  // Anything saved from now on waits for this, so it lands in the emptied store.
  const clearing = writing.then(async () => { mark = await idb.clearItems(alsoMeta); tabs?.postMessage({ mark, put: [] }); });
  writing = clearing.catch(() => {});
  await clearing;
}
