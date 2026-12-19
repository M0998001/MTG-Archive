// The user's data. Kept in memory for speed, saved to the device on every change, and synced when signed in.
import { useSyncExternalStore } from 'react';
import { idb } from './idb.ts';
import type { Binder, Deck, DeckCard, Entry, Item, Kind } from './types.ts';

/** How an item is stored: the item plus what syncing needs to know about it. */
export interface Stored {
  id: string;
  kind: Kind;
  data: Item | null;
  modified: number;
  deleted: boolean;
  dirty: boolean;
}

export interface Snapshot {
  ready: boolean;
  entries: Entry[];
  binders: Binder[];
  decks: Deck[];
  owned: Map<string, number>;
  ownedPrints: Map<string, number>;
  inDecks: Map<string, number>;
}

const items = new Map<string, Stored>();
const listeners = new Set<() => void>();
let snapshot: Snapshot = build(false);
let onLocalChange = () => {};
export const setChangeHook = (f: () => void) => { onLocalChange = f; };

function build(ready: boolean): Snapshot {
  const entries: Entry[] = [], binders: Binder[] = [], decks: Deck[] = [];
  const owned = new Map<string, number>(), ownedPrints = new Map<string, number>(), inDecks = new Map<string, number>();
  const bump = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n);
  for (const s of items.values()) {
    const d = s.data;
    if (!d || s.deleted) continue;
    if (d.kind === 'entry') { entries.push(d); bump(owned, d.oid, d.qty); bump(ownedPrints, d.print, d.qty); }
    else if (d.kind === 'binder') binders.push(d);
    else { decks.push(d); for (const c of d.cards) if (c.board !== 'maybe') bump(inDecks, c.oid, c.qty); }
  }
  // An entry whose binder was deleted on another device falls back to "not in a binder".
  const known = new Set(binders.map((b) => b.id));
  for (let i = 0; i < entries.length; i++) if (entries[i].binder && !known.has(entries[i].binder!)) entries[i] = { ...entries[i], binder: null };
  binders.sort((a, b) => a.order - b.order || a.added - b.added);
  decks.sort((a, b) => b.edited - a.edited);
  return { ready, entries, binders, decks, owned, ownedPrints, inDecks };
}
function publish() {
  snapshot = build(true);
  for (const l of listeners) l();
}

export const getData = () => snapshot;
export const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const useData = () => useSyncExternalStore(subscribe, getData);

export async function loadStore() {
  try { for (const s of await idb.all<Stored>('items')) items.set(s.id, s); }
  finally { publish(); }
}

let saveError: ((e: unknown) => void) | undefined;
export const setSaveErrorHook = (f: (e: unknown) => void) => { saveError = f; };

function commit(changes: Stored[], fromCloud = false) {
  if (!changes.length) return;
  for (const c of changes) items.set(c.id, c);
  idb.putAll('items', changes).catch((e) => saveError?.(e));
  publish();
  if (!fromCloud) onLocalChange();
}

let lastStamp = 0;
/** Always increases, so two edits in the same millisecond still have an order. */
const stamp = () => (lastStamp = Math.max(Date.now(), lastStamp + 1));

const toStored = (d: Item): Stored => {
  const old = items.get(d.id);
  return { id: d.id, kind: d.kind, data: d, deleted: false, dirty: true, modified: Math.max(stamp(), (old?.modified ?? 0) + 1) };
};

/** Save items, and return a function that puts everything back as it was. */
export function save(list: Item[], removeIds: string[] = []): () => void {
  const before = [...list.map((d) => d.id), ...removeIds].map((id) => [id, items.get(id)] as const);
  const changes = list.map(toStored);
  for (const id of removeIds) {
    const old = items.get(id);
    if (old) changes.push({ ...old, data: null, deleted: true, dirty: true, modified: Math.max(stamp(), old.modified + 1) });
  }
  commit(changes);
  return () => {
    const back: Item[] = [], gone: string[] = [];
    for (const [id, old] of before) { if (old?.data && !old.deleted) back.push(old.data); else gone.push(id); }
    save(back, gone);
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

/** Change how many copies of a card a board has. Keeps one line per card and board. */
export function setDeckCard(cards: DeckCard[], change: Pick<DeckCard, 'oid' | 'board'> & { qty: number; print?: string }): DeckCard[] {
  const i = cards.findIndex((c) => c.oid === change.oid && c.board === change.board);
  if (change.qty <= 0) return cards.filter((_, k) => k !== i);
  if (i < 0) return [...cards, { oid: change.oid, board: change.board, qty: change.qty, ...(change.print ? { print: change.print } : {}) }];
  return cards.map((c, k) => (k === i ? { ...c, qty: change.qty, ...(change.print ? { print: change.print } : {}) } : c));
}

// Used by sync ---------------------------------------------------------------------------------------------

export const pendingItems = () => [...items.values()].filter((s) => s.dirty);

export function markSynced(sent: Stored[]) {
  const clean: Stored[] = [];
  for (const s of sent) {
    const now = items.get(s.id);
    if (now && now.modified === s.modified) { const c = { ...now, dirty: false }; items.set(s.id, c); clean.push(c); }
  }
  return idb.putAll('items', clean);
}

export function applyRemote(list: Omit<Stored, 'dirty'>[]): Promise<unknown> {
  const changes: Stored[] = [];
  for (const r of list) {
    const local = items.get(r.id);
    if (local && (local.dirty ? r.modified <= local.modified : r.modified === local.modified && r.deleted === local.deleted)) continue;
    const c = { ...r, dirty: false };
    items.set(r.id, c);
    changes.push(c);
  }
  if (!changes.length) return Promise.resolve();
  publish();
  return idb.putAll('items', changes);
}

export async function markAllDirty() {
  const all = [...items.values()].map((s) => ({ ...s, dirty: true }));
  for (const s of all) items.set(s.id, s);
  await idb.putAll('items', all);
}

export async function clearStore() {
  items.clear();
  await idb.clear('items');
  publish();
}
