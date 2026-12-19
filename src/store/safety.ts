// Copies set aside automatically before anything replaces the user's cards. They stay on the device and go away on sign-out.
import { backup } from '../core/exporters.ts';
import { idb } from './idb.ts';
import type { Binder, Deck, Entry } from './types.ts';

export interface SafetyCopy { made: string; why: string; cards: number; text: string }
const KEY = 'safety-copies', KEEP = 3;

export const listSafety = async (): Promise<SafetyCopy[]> => (await idb.get<SafetyCopy[]>('files', KEY).catch(() => undefined)) ?? [];
export async function keepSafety(why: string, d: { entries: Entry[]; binders: Binder[]; decks: Deck[] }) {
  const copy = { made: new Date().toISOString(), why, cards: d.entries.reduce((n, e) => n + e.qty, 0), text: backup(d.entries, d.binders, d.decks) };
  await idb.set('files', KEY, [copy, ...(await listSafety())].slice(0, KEEP));
}
export const dropSafety = () => idb.del('files', [KEY]);
