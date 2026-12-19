// Saving a full backup, and remembering when that last happened, separately for each account on this device.
import { backup } from '../core/exporters.ts';
import { readBackup } from '../core/restore.ts';
import { getCloud } from '../store/cloud.ts';
import { getData } from '../store/store.ts';
import { giveFile, plural } from './parts.tsx';

interface Record { made?: number; checked?: number }
const key = () => `mtg-archive-backup-${getCloud().ownerId ?? 'device'}`;
export const backupRecord = (): Record => {
  try { return JSON.parse(localStorage.getItem(key()) ?? '{}'); } catch { return {}; }
};
const note = (r: Record) => { try { localStorage.setItem(key(), JSON.stringify({ ...backupRecord(), ...r })); } catch { /* the file still went out */ } };

/** Hands over the file. Whether it was then kept is out of our sight, so this only notes that it was made. */
export async function saveBackup() {
  const d = getData();
  if (await giveFile(`mtg-archive-backup-${new Date().toISOString().slice(0, 10)}.json`, backup(d.entries, d.binders, d.decks), 'application/json')) note({ made: Date.now() });
}

/** Read a saved backup and compare it with what's here, without changing anything. */
export function checkBackup(text: string): { ok: boolean; text: string } {
  let b;
  try { b = readBackup(text); } catch (e) { return { ok: false, text: (e as Error).message }; }
  if (!b) return { ok: false, text: 'That isn’t a backup from this app.' };
  if (b.skipped.length) return { ok: false, text: `${plural(b.skipped.length, 'item')} in that file can’t be read. Save a new backup.` };
  const d = getData();
  const count = (x: { entries: { qty: number }[]; binders: unknown[]; decks: unknown[] }) => [x.entries.reduce((n, e) => n + e.qty, 0), x.binders.length, x.decks.length] as const;
  const [file, here] = [count(b), count(d)];
  const say = ([c, n, k]: readonly [number, number, number]) => `${plural(c, 'card')}, ${plural(n, 'binder')} and ${plural(k, 'deck')}`;
  if (file.every((n, i) => n === here[i])) { note({ checked: Date.now() }); return { ok: true, text: `That backup is good. It holds ${say(file)}, the same as this device.` }; }
  return { ok: false, text: `That file can be read, but it holds ${say(file)}. This device has ${say(here)}. Save a new backup if it’s out of date.` };
}
