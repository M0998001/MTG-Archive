// Saving a full backup, and remembering when that last happened on this device.
import { backup } from '../core/exporters.ts';
import { getData } from '../store/store.ts';
import { giveFile } from './parts.tsx';

const KEY = 'mtg-archive-last-backup';
export const lastBackup = (): number | undefined => { const n = Number(localStorage.getItem(KEY)); return n || undefined; };
export async function saveBackup() {
  const d = getData();
  if (await giveFile(`mtg-archive-backup-${new Date().toISOString().slice(0, 10)}.json`, backup(d.entries, d.binders, d.decks), 'application/json')) {
    try { localStorage.setItem(KEY, String(Date.now())); } catch { /* the file still went out */ }
  }
}
