// The user's data. Kept in memory for speed, saved to the device on every change, and synced when signed in.
import { useSyncExternalStore } from 'react';
import { idb } from './idb.ts';
import { lineKey, merge, same } from './merge.ts';
import type { Binder, Deck, DeckCard, Entry, Item, Kind } from './types.ts';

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
  owned: Map<string, number>;
  ownedPrints: Map<string, number>;
  inDecks: Map<string, number>;
}

const items = new Map<string, Stored>();
const listeners = new Set<() => void>();
let ready = false, problem: Snapshot['problem'], full = false, epoch = 0;
let snapshot: Snapshot = build();
let onLocalChange = () => {};
export const setChangeHook = (f: () => void) => { onLocalChange = f; };
export const getEpoch = () => epoch;

const live = (s: Stored | undefined): Item | null => (s && !s.deleted ? s.data : null);

function build(): Snapshot {
  const entries: Entry[] = [], binders: Binder[] = [], decks: Deck[] = [];
  const owned = new Map<string, number>(), ownedPrints = new Map<string, number>(), inDecks = new Map<string, number>();
  const bump = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n);
  for (const s of items.values()) {
    const d = live(s);
    if (!d) continue;
    if (d.kind === 'entry') { entries.push(d); bump(owned, d.oid, d.qty); bump(ownedPrints, d.print, d.qty); }
    else if (d.kind === 'binder') binders.push(d);
    else { decks.push(d); for (const c of d.cards) if (c.board !== 'maybe') bump(inDecks, c.oid, c.qty); }
  }
  // An entry whose binder was deleted on another device falls back to "not in a binder".
  const known = new Set(binders.map((b) => b.id));
  for (let i = 0; i < entries.length; i++) if (entries[i].binder && !known.has(entries[i].binder!)) entries[i] = { ...entries[i], binder: null };
  binders.sort((a, b) => a.order - b.order || a.added - b.added);
  decks.sort((a, b) => b.edited - a.edited);
  return { ready, problem, full, epoch, entries, binders, decks, owned, ownedPrints, inDecks };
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
    for (const s of await idb.all<Stored>('items')) items.set(s.id, s);
    ready = true;
    problem = undefined;
  } catch { problem = 'load'; }
  publish();
}

// Other open tabs ------------------------------------------------------------------------------------------------

type TabMessage = { put: Stored[] } | { clear: true };
const tabs = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel('mtg-archive');
(tabs as { unref?: () => void } | undefined)?.unref?.();
tabs?.addEventListener('message', (e: MessageEvent<TabMessage>) => {
  if ('clear' in e.data) { items.clear(); unsaved.clear(); epoch++; }
  else for (const s of e.data.put) { const mine = items.get(s.id); if (!mine || s.modified >= mine.modified || (s.rev ?? 0) > (mine.rev ?? 0)) items.set(s.id, s); }
  publish();
});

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
      const batch = [...unsaved].flatMap((id) => items.get(id) ?? []);
      if (!batch.length) return;
      try {
        await idb.putAll('items', batch);
        if (at !== epoch) return;
        for (const s of batch) if (items.get(s.id) === s) unsaved.delete(s.id);
        if (problem === 'save' && !unsaved.size) { problem = undefined; full = false; publish(); }
        tabs?.postMessage({ put: batch });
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
  await writing;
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

function changed(id: string, kind: Kind, data: Item | null): Stored {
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
      const next = merge(s.after, s.before, now);
      return same(next, now) ? [] : [changed(s.id, s.kind, next)];
    });
    void commit(back);
  };
}

export const newId = (): string => crypto.randomUUID();

const sameStack = (a: Omit<Entry, 'id' | 'kind' | 'added' | 'qty'>, b: Entry) =>
  a.print === b.print && a.finish === b.finish && a.condition === b.condition && a.lang === b.lang && a.binder === b.binder && (a.note ?? '') === (b.note ?? '');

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
  return updateEntries(snapshot.entries.filter((e) => set.has(e.id)).map((e) => ({ ...e, binder })));
}

/** Delete a binder. Its cards either stay in the collection, outside any binder, or go with it. */
export function deleteBinder(id: string, withCards: boolean): () => void {
  const inside = snapshot.entries.filter((e) => e.binder === id);
  if (withCards) return save([], [id, ...inside.map((e) => e.id)]);
  const undoMove = updateEntries(inside.map((e) => ({ ...e, binder: null })));
  const undoDelete = save([], [id]);
  return () => { undoDelete(); undoMove(); };
}

export function editDeck(id: string, f: (d: Deck) => Deck): () => void {
  const d = snapshot.decks.find((x) => x.id === id);
  if (!d) return () => {};
  return save([{ ...f(d), edited: Date.now() }]);
}

type Line = Pick<DeckCard, 'oid' | 'board' | 'print' | 'name'>;
/** Set how many copies of one printing a board has. Each printing has its own line. */
export function setDeckCard(cards: DeckCard[], line: Line & { qty: number }): DeckCard[] {
  const k = lineKey(line);
  const i = cards.findIndex((c) => lineKey(c) === k);
  if (line.qty <= 0) return cards.filter((_, n) => n !== i);
  if (i >= 0) return cards.map((c, n) => (n === i ? { ...c, qty: line.qty } : c));
  return [...cards, { oid: line.oid, board: line.board, qty: line.qty, ...(line.print ? { print: line.print } : {}), ...(line.name ? { name: line.name } : {}) }];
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

export async function clearStore() {
  epoch++;
  items.clear();
  unsaved.clear();
  if (problem === 'save') problem = undefined;
  publish();
  tabs?.postMessage({ clear: true });
  await idb.clear('items');
}
