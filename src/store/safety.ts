// Copies set aside automatically before anything replaces the user's cards. Each belongs to one account, or to this device if none was signed in.
import { backup } from '../core/exporters.ts';
import { idb } from './idb.ts';
import type { Binder, Deck, Entry, Goal, Saved, Tag, Want } from './types.ts';

export interface SafetyCopy {
  made: string; why: string; cards: number; text: string;
  /** The account the cards were in, or null for cards logged without one. */
  owner: string | null;
  /** For cards without an account: who set them aside while signing in, so they can still reach them. */
  by?: string;
}
const KEY = 'safety-copies', KEEP = 3;

async function all(): Promise<SafetyCopy[]> {
  const l = await idb.get<SafetyCopy[]>('files', KEY);
  return (l ?? []).map((c) => ({ ...c, owner: c.owner ?? null }));
}
const mayOpen = (c: SafetyCopy, who: string | null) => (c.owner !== null ? c.owner === who : who === null || c.by === who);

/** @param who the account in use on this device, or null */
export const listSafety = async (who: string | null): Promise<SafetyCopy[]> => (await all().catch(() => [])).filter((c) => mayOpen(c, who));

/** Returns only once the copy has been written and read back. Throws if it couldn't be, so nothing is replaced without it. */
export async function keepSafety(why: string, d: { entries: Entry[]; binders: Binder[]; decks: Deck[]; goals?: Goal[]; searches?: Saved[]; tags?: Tag[]; wants?: Want[]; emptied?: Entry[] }, owner: string | null, by?: string) {
  const copy: SafetyCopy = { made: new Date().toISOString(), why, cards: d.entries.reduce((n, e) => n + e.qty, 0), text: backup(d.entries, d.binders, d.decks, d.goals, d.searches, d.emptied, d.tags, d.wants ?? []), owner, ...(by ? { by } : {}) };
  const others = await all();
  const mine = others.filter((c) => c.owner === owner).slice(0, KEEP - 1);
  await idb.set('files', KEY, [copy, ...mine, ...others.filter((c) => c.owner !== owner)]);
  if ((await all())[0]?.text !== copy.text) throw new Error('A copy of these cards couldn’t be kept on this device, so nothing was changed. Save a full backup first.');
}
/** Remove an account's copies when it leaves this device. Cards that were never in an account stay. */
export async function dropSafety(owner: string | null) {
  if (owner === null) return;
  await idb.set('files', KEY, (await all()).filter((c) => c.owner !== owner));
}
