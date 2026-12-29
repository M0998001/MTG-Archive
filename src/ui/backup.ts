// Saving a full backup, and remembering when that last happened, separately for each account on this device.
import { backup } from '../core/exporters.ts';
import { compareBackup, readBackup } from '../core/restore.ts';
import { getCloud } from '../store/cloud.ts';
import { generation, getData } from '../store/store.ts';
import { giveFile, plural } from './parts.tsx';

/** `gen` is where this device's cards were up to when the file was checked, so anything arriving later, even an older edit, counts as since. */
interface Record { made?: number; checked?: number; gen?: number }
const key = () => `mtg-archive-backup-${getCloud().ownerId ?? 'device'}`;
export const backupRecord = (): Record => {
  try { return JSON.parse(localStorage.getItem(key()) ?? '{}'); } catch { return {}; }
};
const note = (r: Record) => { try { localStorage.setItem(key(), JSON.stringify({ ...backupRecord(), ...r })); } catch { /* the file still went out */ } };

/** Hands over the file. Whether it was then kept is out of our sight, so this only notes that it was made. */
export async function saveBackup() {
  const d = getData();
  if (await giveFile(`mtg-archive-backup-${new Date().toISOString().slice(0, 10)}.json`, backup(d.entries, d.binders, d.decks, d.goals, d.searches, d.emptied, d.tags, d.wants), 'application/json')) note({ made: Date.now() });
}

export interface Checked { ok: boolean; text: string; lists: { title: string; items: string[] }[] }
/** Read a saved backup and compare every record in it with what's here, without changing anything. Only an exact match counts as checked. */
export function checkBackup(text: string): Checked {
  const no = (why: string): Checked => ({ ok: false, text: why, lists: [] });
  let b;
  try { b = readBackup(text); } catch (e) { return no((e as Error).message); }
  if (!b) return no('That isn’t a backup from this app.');
  if (b.skipped.length) return { ok: false, text: `${plural(b.skipped.length, 'item')} in that file can’t be read. Save a new backup.`, lists: [{ title: 'Can’t be read', items: b.skipped }] };
  const d = getData();
  const count = (x: { entries: { qty: number }[]; binders: unknown[]; decks: unknown[]; goals?: unknown[]; searches?: unknown[]; tags?: unknown[]; wants?: unknown[] }) => [x.entries.reduce((n, e) => n + e.qty, 0), x.binders.length, x.decks.length, x.goals?.length ?? 0, x.searches?.length ?? 0, x.tags?.length ?? 0, x.wants?.length ?? 0] as const;
  const [file, here] = [count(b), count(d)];
  const say = ([c, n, k, g, s, t, w]: readonly [number, number, number, number, number, number, number]) => {
    const l = [plural(c, 'card'), plural(n, 'binder'), plural(k, 'deck'), ...(g ? [plural(g, 'goal')] : []), ...(s ? [plural(s, 'saved search', 'saved searches')] : []), ...(t ? [plural(t, 'tag')] : []), ...(w ? [plural(w, 'wanted card')] : [])];
    return `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`;
  };
  const r = compareBackup(d, b);
  if (r.exact) { note({ checked: Date.now(), gen: generation() }); return { ok: true, text: `Exact match. All ${say(file)} in that file are the same as on this device, including printings, locations, notes, tags and questions you haven’t answered.`, lists: [] }; }
  const sameTotals = file.every((n, i) => n === here[i]);
  return {
    ok: false,
    text: `${sameTotals ? `That file can be read and the totals are the same, ${say(file)}, but the contents aren’t.` : `That file can be read, but it holds ${say(file)}. This device has ${say(here)}.`} If you’ve made changes since you saved it, save a new backup and keep the old one too.`,
    lists: [{ title: 'Only in the file', items: r.onlyInFile }, { title: 'Only on this device', items: r.onlyHere }, { title: 'Different', items: r.different }, { title: 'Same name, so it isn’t clear which is which', items: r.unclear }].filter((l) => l.items.length),
  };
}
