// The user's data. Kept in memory for speed, saved to the device on every change, and synced when signed in.
import { useSyncExternalStore } from 'react';
import { idb } from './idb.ts';
import { cancelled, MOST_OP, OP, opKey, RECEIPT, takenBack, tooOld, VERSION, type Op, type Step, type Version, type Why } from './history.ts';
export { takenBack } from './history.ts';
import { askedAbout, finishFits, lineId, lineKey, merge, otherCount, same, tidy } from './merge.ts';
import { cleanTags, TAG_LENGTH, tagKey } from '../core/tags.ts';
import type { Binder, Board, Clash, Deck, DeckCard, Entry, Goal, Item, Kind, Place, Saved, Tag, Want } from './types.ts';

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
  /** When its content last changed on this device, whoever changed it. `modified` is when it was edited, which for a change from another device can be long before it got here. */
  got?: number;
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
  tags: Tag[];
  wants: Want[];
  /** Stacks that were emptied by moving their copies. Below zero, more were moved than there were, and the user is asked. */
  emptied: Entry[];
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
  const entries: Entry[] = [], binders: Binder[] = [], decks: Deck[] = [], goals: Goal[] = [], searches: Saved[] = [], tags: Tag[] = [], wants: Want[] = [], emptied: Entry[] = [];
  const owned = new Map<string, number>(), ownedPrints = new Map<string, number>(), inDecks = new Map<string, number>();
  const bump = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n);
  for (const s of items.values()) {
    const d = live(s);
    if (!d) continue;
    if (d.kind === 'entry' && d.qty <= 0) emptied.push(d);
    else if (d.kind === 'entry') { entries.push(d); bump(owned, d.oid, d.qty); bump(ownedPrints, d.print, d.qty); }
    else if (d.kind === 'binder') binders.push(d);
    else if (d.kind === 'goal') goals.push(d);
    else if (d.kind === 'search') searches.push(d);
    else if (d.kind === 'tag') tags.push(d);
    else if (d.kind === 'want') wants.push(d);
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
  tags.sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
  wants.sort((a, b) => a.name.localeCompare(b.name));
  return { ready, problem, full, epoch, entries, binders, decks, goals, searches, tags, wants, emptied, owned, ownedPrints, inDecks };
}
let checking = false;
function publish() {
  snapshot = build();
  if (!checking && [...items.values()].some((s) => s.kind === 'entry' && ((live(s) as Entry | null)?.got?.length ?? 0) > 1)) { checking = true; queueMicrotask(() => { checking = false; reopen(); }); }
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
    void trim().catch(() => {});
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
  lastGot = Math.max(lastGot, gotOf(s));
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
  const both = { ...sync, data, deleted: data === null, modified: Math.max(stamp(), mine.modified + 1, other.modified + 1), got: same(data, live(mine)) || same(data, live(other)) ? Math.max(gotOf(mine), gotOf(other)) : landed() };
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
  if (got.mark !== mark) { mark = got.mark; items.clear(); onDevice.clear(); unsaved.clear(); tick = last = null; notes.clear(); receipts.clear(); epoch++; }
  for (const s of got.rows) takeIn(s);
  publish();
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void catchUp(); });

// Saving -----------------------------------------------------------------------------------------------------------

/** Ids whose newest version isn't safely on this device. */
const unsaved = new Set<string>();
let writing: Promise<void> = Promise.resolve();
let writes = 0;

function write(ids: string[]): Promise<void> {
  const at = epoch;
  for (const id of ids) unsaved.add(id);
  writing = writing.then(async () => {
    closeTick();
    for (let attempt = 0; ; attempt++) {
      if (at !== epoch) return;
      // Include anything that failed earlier, and always the newest version.
      const batch = [...unsaved].filter((id) => items.has(id));
      if (!batch.length) return;
      try {
        // Each item is read and written in one step. If another tab changed it since, both changes are kept.
        const from = new Map<string, Stored>();
        // What changed goes into the history in the same step, so one is never there without the other. If that's what doesn't fit, the cards matter more.
        if (attempt && notes.size) { notes = new Map(); last = null; gap = true; }
        const writtenNotes = [...notes], writtenReceipts = [...receipts];
        const wrote = await idb.update<Stored>(batch, mark, (id, now) => {
          const mine = items.get(id)!, was = onDevice.get(id);
          from.set(id, mine);
          return { ...(now && now.n !== was?.n ? combine(was, mine, now) : mine), n: (now?.n ?? 0) + 1 };
        }, [...writtenNotes, ...writtenReceipts]);
        if (at !== epoch) return;
        // Another tab signed out or switched accounts, so these cards are no longer this device's to keep.
        if (!wrote) { await catchUp(); return; }
        for (const [k, v] of writtenNotes) if (notes.get(k) === v) notes.delete(k);
        for (const [k] of writtenReceipts) receipts.delete(k);
        if (++writes % 40 === 0) void trim().catch(() => {});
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
  for (const c of changes) {
    const old = items.get(c.id);
    c.got = !old || old.deleted !== c.deleted || !same(old.data, c.data) ? landed() : old.got;
    items.set(c.id, c);
  }
  const done = write(changes.map((c) => c.id));
  publish();
  if (!fromCloud) onLocalChange();
  return done;
}

let lastStamp = 0, lastGot = 0;
const landed = () => (lastGot = Math.max(Date.now(), lastGot + 1));
const gotOf = (s: Stored) => s.got ?? s.modified;
/** Where this device's cards are up to. Anything that arrives or changes afterwards, from here or anywhere else, is after it. */
export const generation = () => lastGot;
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
export function save(list: Item[], removeIds: string[] = [], quiet = false): () => void {
  const steps: Step[] = [];
  for (const d of list) steps.push({ id: d.id, kind: d.kind, before: live(items.get(d.id)), after: d });
  for (const id of removeIds) { const old = items.get(id); if (live(old)) steps.push({ id, kind: old!.kind, before: live(old), after: null }); }
  return apply(steps, quiet);
}

function apply(steps: Step[], quiet = false): () => void {
  const at = epoch;
  if (!quiet) record(steps);
  const mine = quiet ? undefined : tick?.id;
  void commit(steps.map((s) => changed(s.id, s.kind, s.after)));
  let used = false;
  return () => {
    if (used || at !== epoch) return;
    used = true;
    // Say which change this takes back, so the history doesn't offer to take it back a second time.
    const was = mine ? entryOf.get(mine) : undefined;
    linked(was && { id: was.id, ...(was.whole ? {} : { part: true as const }) }, () => because('undo', () => apply(reversal(steps))));
  };
}

/** What taking a change back would do now: only that change, with anything done to the same things since kept. */
export function reversal(steps: Step[]): Step[] {
  const back = steps.map((s) => {
    const now = live(items.get(s.id));
    let next = merge(s.after, s.before, now, false);
    // Copies that have moved on since can't be taken back from here.
    const least = Math.min(0, s.before?.kind === 'entry' ? s.before.qty : 0, now?.kind === 'entry' ? now.qty : 0);
    if (next?.kind === 'entry' && next.qty < least) next = now || least ? { ...next, qty: least } : null;
    return { s, now, next };
  });
  // Taking back a move returns only the copies that are still where it put them. Any others were removed or moved since, and stay that way.
  const n = (d: Item | null) => (d?.kind === 'entry' ? d.qty : 0);
  let extra = back.reduce((k, x) => k + n(x.next) - n(x.now) - n(x.s.before) + n(x.s.after), 0);
  for (const x of back) {
    const k = Math.min(extra, n(x.next) - n(x.now));
    if (k <= 0) continue;
    extra -= k;
    x.next = n(x.next) - k > 0 || x.now ? { ...x.next as Entry, qty: n(x.next) - k } : null;
  }
  // Copies going back where they came from have moved, and any others were taken out. Saying which lets two people undo at once.
  const real = (d: Item | null) => (d?.kind === 'entry' ? d.qty + (d.gave?.length ?? 0) - (d.got?.length ?? 0) : 0);
  let returned = back.reduce((k, x) => k + Math.max(0, real(x.next) - real(x.now)), 0);
  for (const x of back) {
    const less = real(x.now) - real(x.next);
    if (less <= 0 || x.now?.kind !== 'entry' || (x.next && !same((x.next as Entry).counted, x.now.counted))) continue;
    const moved = Math.min(returned, less), cut = less - moved;
    returned -= moved;
    if (!x.next && !moved) continue;
    x.next = { ...(x.next ?? { ...x.now, qty: 0 }) as Entry, ...(moved ? { out: (x.now.out ?? 0) + moved } : {}), ...(cut ? { cut: (x.now.cut ?? 0) + cut } : {}) };
  }
  // What has left a stack stays on its record, even if the move is taken back or turns out to be too late to take back.
  for (const x of back) if (x.next?.kind === 'entry' && x.now?.kind === 'entry') for (const k of ['out', 'cut'] as const) if ((x.now[k] ?? 0) > (x.next[k] ?? 0)) x.next = { ...x.next, [k]: x.now[k] };
  return back.flatMap(({ s, now, next }) => (same(next, now) ? [] : [{ id: s.id, kind: s.kind, before: now, after: next }]));
}

// History ----------------------------------------------------------------------------------------------------------

let tick: Op | null = null, last: { op: Op; key: string } | null = null, why: Why | undefined;
/** The change being taken back, while that happens. */
let undoing: { id: string; part?: true } | undefined;
const linked = <T>(to: typeof undoing, f: () => T): T => { const was = undoing; undoing = to; try { return f(); } finally { undoing = was; } };
/** How many separate saves went into the change being gathered, and for each one gathered, the entry in the history it ended up in and whether it was all of it. */
let calls = 0;
const entryOf = new Map<string, { id: string; whole: boolean }>();
/** History, and receipts for scans, waiting to be written together with the items they are about. Null takes one out. */
let notes = new Map<string, Op | null>();
const receipts = new Map<string, Record<string, number>>();
/** Say what the changes made by `f` are for, as it can't be seen from the changes themselves. */
export function because<T>(reason: Why, f: () => T): T {
  const was = why;
  why = reason;
  try { return f(); } finally { why = was; }
}
/** Everything changed in one go, such as a scan going to a deck and a binder, is one entry in the history. */
function record(steps: Step[]) {
  if (!steps.length) return;
  if (!tick) { tick = { id: newId(), at: stamp(), steps: [], ...(why ? { why } : {}), ...(undoing ? { undoes: undoing.id, ...(undoing.part ? { part: true as const } : {}) } : {}) }; calls = 0; queueMicrotask(closeTick); }
  calls++;
  for (const s of steps) {
    const had = tick.steps.find((x) => x.id === s.id);
    if (had) had.after = s.after; else tick.steps.push({ ...s });
  }
}
function closeTick() {
  if (!tick) return;
  let op: Op = { ...tick, steps: tick.steps.filter((s) => !same(s.before, s.after)) };
  const gathered = tick.id, whole = calls === 1;
  tick = null;
  if (!op.steps.length) return;
  // A run of small edits to one thing, such as tapping + on a deck's cards, reads as one change.
  const [s] = op.steps, [p] = last?.op.steps ?? [];
  if (last && !op.why && !last.op.why && op.steps.length === 1 && last.op.steps.length === 1 && p.id === s.id && op.at - last.op.at < 120_000 && p.before && p.after && s.before && s.after && same(p.after, s.before)) {
    notes.set(last.key, null);
    op = { ...last.op, at: op.at, steps: [{ ...p, after: s.after }] };
  }
  // Undo from the message straight after a change takes back all of it, unless it was one of several joined into one entry.
  entryOf.set(gathered, { id: op.id, whole: whole && op.id === gathered });
  if (entryOf.size > 200) entryOf.delete(entryOf.keys().next().value!);
  const size = JSON.stringify(op).length, key = opKey(op, size);
  if (size > MOST_OP) { gap = true; last = null; return; }
  last = { op, key };
  notes.set(key, op);
}
/** Some changes couldn't be kept in the history, because this device was short of space or there were too many at once. */
let gap = false;
export const historyGap = () => gap;

/** Every change kept, newest first. */
export async function listOps(): Promise<Op[]> {
  await saved().catch(() => {});
  return (await idb.range<Op>('meta', OP)).reverse();
}
/**
 * What of a change is still in effect: none of it if it was taken back, or what's left after part of it was undone straight away.
 * @param ops the whole history, newest first
 */
export function stillDone(op: Op, ops: Op[]): Step[] {
  if (takenBack(op, ops)) return [];
  const gone = cancelled(ops), parts = ops.filter((o) => o.undoes === op.id && o.part && !gone.has(o.id)).sort((a, b) => a.at - b.at);
  return op.steps.map((s) => {
    let after = s.after;
    for (const p of parts) for (const x of p.steps) if (x.id === s.id && same(x.before, after)) after = x.after;
    return { ...s, after };
  }).filter((s) => !same(s.before, s.after));
}
/**
 * Take back something from the history as a new change, which can itself be taken back. The history is read again first, so a change
 * already taken back, here or in another tab, isn't taken back twice.
 * @returns how to undo it, or null if there was nothing left to take back
 */
export async function takeBack(op: Op): Promise<(() => void) | null> {
  const plan = reversal(stillDone(op, await listOps()));
  if (!plan.length) return null;
  return linked({ id: op.id }, () => because('restore', () => apply(plan)));
}
async function trim() {
  const old = tooOld((await idb.rangeKeys('meta', OP)), Date.now());
  if (old.length) await idb.del('meta', old);
}

const versionKey = (v: Version) => `${VERSION}${v.deck.id}:${String(v.at).padStart(14, '0')}`;
export const listVersions = (deck: string) => idb.range<Version>('meta', `${VERSION}${deck}:`);
const versionWatchers = new Set<() => void>(), told = <T,>(x: T): T => { for (const f of versionWatchers) f(); return x; };
export const watchVersions = (f: () => void) => { versionWatchers.add(f); };
export const keepVersion = (deck: Deck, name: string): Promise<unknown> => { const v: Version = { name, at: Date.now(), deck }; return idb.set('meta', versionKey(v), v).then(told); };
export const dropVersion = (v: Version): Promise<unknown> => idb.del('meta', [versionKey(v)]).then(told);

/** Note that these scans are being added, so that if the app closes before they leave the tray they aren't added twice. */
export function withReceipt(id: string, scans: Record<string, number>) { receipts.set(`${RECEIPT}${id}`, scans); }
/** The cards weren't added after all. */
export const noReceipt = (id: string) => { receipts.delete(`${RECEIPT}${id}`); };
export const listReceipts = () => idb.range<Record<string, number>>('meta', RECEIPT);
export async function dropReceipts(id?: string) { await idb.del('meta', id ? [`${RECEIPT}${id}`] : await idb.rangeKeys('meta', RECEIPT)); }

export const newId = (): string => crypto.randomUUID();

const sameStack = (a: Omit<Entry, 'id' | 'kind' | 'added' | 'qty'>, b: Entry) =>
  !a.clash && !b.clash && a.print === b.print && a.finish === b.finish && a.condition === b.condition && a.lang === b.lang && a.binder === b.binder && (a.note ?? '') === (b.note ?? '') && same(a.place, b.place) && same(a.tags ?? [], b.tags ?? []);

export type NewEntry = Omit<Entry, 'id' | 'kind' | 'added'>;

/** What adding these copies takes off the wants list: each wanted card among them, and how many of it would still be wanted. */
function wantsMet(list: NewEntry[]): { want: Want; left: number }[] {
  const n = new Map<string, number>();
  for (const e of list) n.set(e.oid, (n.get(e.oid) ?? 0) + e.qty);
  return snapshot.wants.flatMap((want) => { const got = n.get(want.id) ?? 0; return got > 0 ? [{ want, left: Math.max(0, want.qty - got) }] : []; });
}
/** The same in words, to finish a message about adding them. Ask before adding. */
export function wantsText(list: NewEntry[]): string {
  const met = wantsMet(list), off = met.filter((m) => !m.left).length;
  if (!met.length) return '';
  if (list.length === 1) return off ? ', and took it off your wants' : `. You still want ${met[0].left} more`;
  return off ? `, and took ${off} off your wants` : '';
}
/**
 * Add copies to the collection, joining identical stacks. Wanted cards come off the wants list in the same change, so undoing puts both back.
 * @param back they were here before and are only being put back, which says nothing about what's wanted
 */
export function addEntries(list: NewEntry[], back = false): () => void {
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
  const met = back ? [] : wantsMet(list);
  return save([...out.values(), ...met.flatMap(({ want, left }) => (left ? [{ ...want, qty: left }] : []))], met.flatMap(({ want, left }) => (left ? [] : [want.id])));
}

/** Say how many copies there are, as opposed to adding or removing some. Someone else saying the same number at the same time means the same thing. */
export function countAs<T extends Entry | DeckCard>(e: T, qty: number): T {
  // Whoever counts them has seen what's there, so earlier answers about copies moved twice are already in the number.
  const { gave: _a, got: _b, ...rest } = e as Entry;
  return { ...rest as unknown as T, qty, counted: { id: newId(), qty } };
}

/** What became of a stack that was on screen: still here, emptied into another place, or removed. */
export const fateOf = (id: string): 'here' | 'moved' | 'removed' => (snapshot.entries.some((e) => e.id === id) ? 'here' : live(items.get(id)) ? 'moved' : 'removed');

/**
 * Save what was edited on a card's sheet. Anything left alone there stays as it is now, even if it has changed since the sheet was opened.
 * Something changed both there and here is treated like a change on two devices: notes are joined, and the rest is asked about.
 * @param seen the stack as it was when the number of copies was set, if that was later than when the sheet opened
 * @returns null, with nothing saved, if the stack is no longer there. Saving it again would bring back cards someone removed.
 */
export function editEntry(opened: Entry, change: Partial<Entry>, seen: Entry = opened): { undo: () => void; /** Details that now need a choice. */ asks: string[] } | null {
  const now = snapshot.entries.find((e) => e.id === opened.id);
  if (!now) return null;
  const mine = Object.fromEntries(Object.entries(change).filter(([k, v]) => !same(v || undefined, opened[k as keyof Entry] || undefined)));
  if (change.qty === 0) return { undo: updateEntries([{ ...now, qty: 0 }]), asks: [] };
  const { qty, counted, out, cut, gave, got } = seen;
  // Both sides start from what was on the sheet.
  const from = { ...opened, qty, counted, out, cut, gave, got };
  let draft: Entry = { ...from, ...mine, qty };
  if (change.qty !== undefined && change.qty !== qty) draft = countAs(draft, change.qty);
  if (draft.binder !== from.binder) delete draft.place;
  if (!draft.note) delete draft.note;
  if (!draft.tags?.length) delete draft.tags;
  for (const k of Object.keys(draft) as (keyof Entry)[]) if (draft[k] === undefined) delete draft[k];
  const next = merge(from, draft, now) as Entry, had = now.clash ?? [];
  return { undo: updateEntries([next]), asks: (next.clash ?? []).filter((c) => !had.some((x) => same(x, c))).map((c) => c.field) };
}

/** Add or take away copies of a stack, counting from however many it has now. @returns null if it's no longer there */
export function stepEntry(id: string, by: number): { qty: number; undo: () => void } | null {
  const now = snapshot.entries.find((e) => e.id === id);
  if (!now) return null;
  const qty = Math.max(0, now.qty + by);
  return { qty, undo: updateEntries([{ ...now, qty, ...(by < 0 ? { cut: (now.cut ?? 0) + now.qty - qty } : {}) }]) };
}
export const removeEntries = (ids: string[]): (() => void) => save([], ids);

/** Save what was changed in a form for a binder, deck, goal or search, combined with anything changed since it opened. @returns null if it was deleted */
export function saveEdited(opened: Item, next: Item): (() => void) | null {
  const now = live(items.get(opened.id));
  const both = now && merge(opened, next, now);
  return both && save([both]);
}

/** Change entries, given as they are now. If a change makes two stacks identical they become one. Zero copies removes the entry. */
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
      // Its copies went to that stack, which isn't the same as being removed.
      const was = live(items.get(e.id)) as Entry | null;
      if (was) out.set(e.id, { ...was, qty: 0, out: (was.out ?? 0) + was.qty });
    } else { stack.push(e); byPrint.set(e.print, stack); out.set(e.id, e); }
  }
  return save([...out.values()], remove);
}

export function moveEntries(ids: string[], binder: string | null): () => void {
  const set = new Set(ids);
  return updateEntries(snapshot.entries.filter((e) => set.has(e.id))  .map((e) => inBinder(e, binder)));
}

/** Whether a stack is still the cards it was when a form opened, in the same place. How many there are may change. */
export const sameSpot = (a: Entry, b: Entry) => a.binder === b.binder && same(a.place, b.place) && a.print === b.print && a.finish === b.finish && a.condition === b.condition && a.lang === b.lang;
/**
 * Change some copies of a stack and leave the rest as they were, in a stack of their own. The history of the count, and any question about
 * it, stay with the stack the copies came from, which records how many left so that two phones doing this at once still add up.
 */
function split(e: Entry, copies: number, change: (e: Entry) => Entry): Entry[] {
  const next = change(e);
  if (copies >= e.qty) return [next];
  const { counted: _c, out: _o, cut: _t, gave: _g, got: _h, clash, ...copy } = next, asked = clash?.filter((c) => c.field !== 'qty');
  return [{ ...e, qty: e.qty - copies, out: (e.out ?? 0) + copies }, { ...copy, id: newId(), qty: copies, ...(asked?.length ? { clash: asked } : {}) }];
}
/** Copies of a stack to do something with: all of them, unless it says how many. */
export interface Some { id: string; copies?: number }
function eachOf(picks: Some[], change: (e: Entry) => Entry): { copies: number; undo: () => void } {
  const here = new Map(snapshot.entries.map((e) => [e.id, e]));
  let copies = 0;
  const list = picks.flatMap((p) => {
    const e = here.get(p.id), n = Math.min(p.copies ?? Infinity, e?.qty ?? 0);
    if (!e || n < 1 || same(change(e), e)) return [];
    copies += n;
    return split(e, n, change);
  });
  return { copies, undo: list.length ? updateEntries(list) : () => {} };
}

/** Move copies to another binder, or out of any. They leave their pockets. @returns how many moved */
export const moveCopies = (picks: Some[], binder: string | null) => eachOf(picks, (e) => inBinder(e, binder));

/** Put tags on copies and take others off. They stay in the same pocket. @returns how many copies that changed */
export const tagCopies = (picks: Some[], add: string[], remove: string[] = []) => eachOf(picks, (e) => {
  const { tags: was = [], ...rest } = e, tags = cleanTags([...was.filter((t) => !remove.includes(t)), ...add]);
  return same(tags, was) ? e : { ...rest, ...(tags.length ? { tags } : {}) };
});

/** The tag with this name, made if there isn't one. */
export function tagNamed(name: string): Tag {
  const n = name.replace(/\s+/g, ' ').trim().slice(0, TAG_LENGTH), have = snapshot.tags.find((t) => tagKey(t.name) === tagKey(n));
  if (have) return have;
  const t: Tag = { id: newId(), kind: 'tag', name: n, added: Date.now() };
  save([t]);
  return t;
}
/** Look for more of a card, or fewer. None left takes it off the list. @returns how to undo it */
export function wantMore(cards: { oid: string; name: string; by: number }[]): () => void {
  const by = new Map<string, { name: string; n: number }>();
  for (const c of cards) by.set(c.oid, { name: c.name, n: (by.get(c.oid)?.n ?? snapshot.wants.find((w) => w.id === c.oid)?.qty ?? 0) + c.by });
  const put: Want[] = [], gone: string[] = [];
  for (const [id, { name, n }] of by) { const old = snapshot.wants.find((w) => w.id === id); if (n > 0) put.push({ ...(old ?? { id, kind: 'want', added: Date.now() }), name, qty: Math.min(n, 999) }); else if (old) gone.push(id); }
  return save(put, gone);
}
/** Delete a tag and take it off every copy. The copies stay where they are. */
export function deleteTag(id: string): () => void {
  const { undo } = tagCopies(snapshot.entries.filter((e) => e.tags?.includes(id)).map((e) => ({ id: e.id })), [], [id]), undoDelete = save([], [id]);
  return () => { undoDelete(); undo(); };
}

export type Placed = { undo: () => void; copies: number } | { problem: 'gone' | 'changed' | 'taken' };
/**
 * Put one copy, or every copy there is now, in a pocket or behind a divider. Copies left behind stay where they were.
 * Taking them out of one place and putting them in the other is saved as one step.
 * @param opened the stack as the form showed it. Nothing moves if it has gone, or is somewhere else now.
 * @param ifFree only if no other card is in that pocket now, whatever the form showed
 */
export function placeEntry(opened: Entry, which: 'one' | 'all', binder: string | null, place?: Place, ifFree = false): Placed {
  const e = snapshot.entries.find((x) => x.id === opened.id);
  if (!e) return { problem: 'gone' };
  if (!sameSpot(opened, e)) return { problem: 'changed' };
  if (ifFree && place?.pocket && snapshot.entries.some((x) => x.id !== e.id && x.binder === binder && same(x.place, place))) return { problem: 'taken' };
  const copies = which === 'one' ? 1 : e.qty, { place: _, ...rest } = e;
  const there: Entry = { ...rest, binder, ...(place ? { place } : {}) };
  return { copies, undo: updateEntries(split(e, copies, () => there)) };
}

/** Stacks a copy could be taken back from, when more were moved out of `owed` than it had. */
export const candidates = (owed: Entry): Entry[] => snapshot.entries.filter((e) => e.id !== owed.id && e.print === owed.print && e.finish === owed.finish)
  .sort((a, b) => +(b.condition === owed.condition && b.lang === owed.lang) - +(a.condition === owed.condition && a.lang === owed.lang));
/** An answer is kept as "number>stack", or "number>" for a copy that's really there. */
const part = (name: string) => { const i = name.indexOf('>'); return [name.slice(0, i), name.slice(i + 1)] as const; };
/**
 * Answer what happened to copies that were moved in two places at once: one stack doesn't have its copy, or they're all really there.
 * Each extra copy is its own question with its own name. The same answer from two devices is one answer, and two different ones reopen it.
 */
export function settleOwed(id: string, from: string | null): () => void {
  const owed = snapshot.emptied.find((e) => e.id === id);
  if (!owed || owed.qty >= 0) return () => {};
  const used = new Set((owed.got ?? []).map((k) => part(k)[0])), free: string[] = [];
  for (let n = 1; free.length < -owed.qty; n++) if (!used.has(String(n))) free.push(String(n));
  if (from === null) return save([{ ...owed, qty: 0, got: [...(owed.got ?? []), ...free.map((n) => `${n}>`)].sort() }]);
  const e = snapshot.entries.find((x) => x.id === from), [n] = free;
  return e ? save([{ ...owed, qty: owed.qty + 1, got: [...(owed.got ?? []), `${n}>${e.id}`].sort() }, { ...e, qty: e.qty - 1, gave: [...(e.gave ?? []), `${owed.id}>${n}`].sort() }]) : () => {};
}

/** Questions answered differently in two places go back to being open, with every stack as it was before either answer. */
function reopen() {
  const out = new Map<string, Entry>(), at = (id: string) => out.get(id) ?? live(items.get(id)) as Entry | null;
  for (const s of items.values()) {
    const e = live(s);
    if (e?.kind !== 'entry' || (e.got?.length ?? 0) < 2) continue;
    const by = new Map<string, string[]>();
    for (const k of e.got!) by.set(part(k)[0], [...(by.get(part(k)[0]) ?? []), k]);
    for (const [n, l] of by) {
      if (l.length < 2) continue;
      const name = `${e.id}>${n}`, named = l.map((k) => part(k)[1]).filter(Boolean);
      // An answer and the stack it names can arrive apart. Until both are here, taking it back would lose or double a copy.
      if (!named.every((id) => items.get(id)?.deleted || at(id)?.gave?.includes(name))) continue;
      const q = at(e.id)!, got = q.got!.filter((k) => !l.includes(k));
      out.set(e.id, { ...q, qty: q.qty - l.length, got });
      for (const id of named) { const x = at(id); if (x) out.set(id, { ...x, qty: x.qty + 1, gave: x.gave!.filter((k) => k !== name) }); }
    }
  }
  if (out.size) void commit([...out.values()].map((e) => changed(e.id, 'entry', bare(e))));
}
const bare = (e: Entry): Entry => { const x = { ...e }; if (!x.gave?.length) delete x.gave; if (!x.got?.length) delete x.got; return x; };

/**
 * Answer one question left by two devices changing the same thing: keep the version in use, or take the other.
 * @param finish for a printing that doesn't come in the finish logged, the finish the user says it is
 */
export function settle(id: string, asked: Clash, takeOther: boolean, finish?: Entry['finish']): () => void {
  const now = live(items.get(id));
  const c = now?.clash?.find((x) => same(x, asked));
  if (!now || !c) return () => {};
  const left = now.clash!.filter((x) => x !== c);
  let next = { ...now, ...(takeOther && c.field !== 'qty' ? c.other : {}), ...(finish ? { finish } : {}), clash: left.length ? left : undefined } as Item;
  // Keeping the number in use is saying what it is, just like taking the other. Nothing impossible is ever saved as an answer.
  if (next.kind === 'entry' && c.field !== 'qty' && finishFits(next.print, next.finish) === false && takeOther) return () => {};
  if (c.field === 'qty') {
    const line = askedAbout(now, c), qty = takeOther ? otherCount(now, c) : line?.qty ?? 0;
    if (next.kind === 'entry') next = countAs(next, qty);
    if (next.kind === 'deck') next = { ...next, cards: next.cards.flatMap((x) => (x !== line ? [x] : qty ? [countAs(x, qty)] : [])), edited: Date.now() };
  }
  if (!left.length) delete next.clash;
  if (next.kind === 'entry' && !next.place) delete next.place;
  // It keeps its own place in the collection even if it's now just like another stack, so a different answer given elsewhere can still be compared.
  return next.kind === 'entry' && next.qty <= 0 ? save([], [id]) : save([next]);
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
  const left = setDeckCard(cards, { ...was, qty: was.qty - qty }).map((c) => (lineKey(c) === lineKey(was) ? { ...c, out: (c.out ?? 0) + qty } : c));
  return addDeckCard(left, { ...next, qty: Math.min(qty, was.qty) });
}
/** Add copies. Without a chosen printing they join whichever line of that card the board already has. */
export function addDeckCard(cards: DeckCard[], line: Line & { qty: number }): DeckCard[] {
  const there = cards.find((c) => (line.print ? lineKey(c) === lineKey(line) : c.oid === line.oid && c.board === line.board));
  return setDeckCard(cards, { ...line, print: there?.print ?? line.print, qty: (there?.qty ?? 0) + line.qty });
}

// Used by sync ---------------------------------------------------------------------------------------------

export class Stale extends Error {}

/** How many things have changed on this device since a moment, however they changed. */
/** How many things changed here since a generation, or since a moment for a record from before generations. */
export const changedSince = (t: number) => [...items.values()].filter((s) => gotOf(s) > t).length;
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
  tick = last = null; notes.clear(); receipts.clear(); gap = false;
  if (problem === 'save') problem = undefined;
  // Anything saved or read from now on waits for this, so it lands in the emptied store. That includes whatever redraws because of publish().
  const clearing = writing.then(async () => { mark = await idb.clearItems(alsoMeta); tabs?.postMessage({ mark, put: [] }); });
  writing = clearing.catch(() => {});
  publish();
  await clearing;
}
