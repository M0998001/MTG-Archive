// Usernames, friends, and what friends show each other. The rules about who may see what live in supabase/schema.sql.
import { useSyncExternalStore } from 'react';
import { CloudError, authed, call, getCloud, onCloud, openAll, uploadFirst, type Share, type Shared } from './cloud.ts';
import { getData, Stale } from './store.ts';

export type Kind = Share['kind'];
export interface People { username: string | null; friends: string[]; incoming: string[]; outgoing: string[]; blocked: string[] }
/** Something a friend lets this person see. */
export interface FromFriend { owner: string; kind: Kind; target: string | null; name: string; trade: boolean }
/** Copies of a card where a friend may see them. */
export interface Spot { binder: string | null; trade: boolean; print: string; finish: string; condition: string; lang: string; qty: number }
/** A card one of two friends wants and the other has. 'have': the friend has it. 'want': the friend wants it. */
export interface Match { friend: string; way: 'have' | 'want'; oid: string; name: string; qty: number; spots: Spot[] }
/** Who may see one of this person's things. */
export interface Grant { kind: Kind; target: string | null; everyone: boolean; names: string[] }
export interface PeopleState { people?: People; shared: FromFriend[]; grants: Grant[]; matches: Match[]; error?: string }

export const NAME_RULE = /^[A-Za-z][A-Za-z0-9_]{2,19}$/;
export const NAME_HINT = '3 to 20 letters, numbers or underscores, starting with a letter.';
const TAKEN = 'That username is taken. Try another.';

const EMPTY: PeopleState = { shared: [], grants: [], matches: [] };
let state = EMPTY, who: string | undefined, looked = 0, synced: number | undefined;
const listeners = new Set<() => void>();
const set = (s: PeopleState) => { state = s; for (const l of listeners) l(); };
export const getPeople = () => state;
export const onPeople = (f: () => void) => { listeners.add(f); };
export const usePeople = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => state);

const rpc = (name: string, body: object = {}) => authed(`/rest/v1/rpc/${name}`, { method: 'POST', body });

// The username asked for while signing up, until the account can take it. That may only be after an email is confirmed.
const WANTED = 'mtg-archive-username';
const wanted = (): { email: string; name: string } | null => { try { return JSON.parse(localStorage.getItem(WANTED) ?? 'null'); } catch { return null; } };
/** Checks a username before the account is made, and remembers it. */
export async function wantUsername(email: string, name: string) {
  if (!NAME_RULE.test(name)) throw new CloudError(`Choose a username with ${NAME_HINT}`, 0, 'bad_name');
  if (!(await call('/rest/v1/rpc/username_free', { body: { wanted: name } }))) throw new CloudError(TAKEN, 0, 'taken');
  localStorage.setItem(WANTED, JSON.stringify({ email: email.trim().toLowerCase(), name }));
}

export async function setUsername(name: string) {
  const answer = NAME_RULE.test(name) ? await rpc('claim_username', { wanted: name }) : 'bad';
  if (answer === 'taken') throw new CloudError(TAKEN, 0, 'taken');
  if (answer !== 'ok') throw new CloudError(`Choose a username with ${NAME_HINT}`, 0, 'bad_name');
  await loadPeople();
}

const num = (x: unknown) => Math.max(1, Math.round(Number(x)) || 1);
/** What decides who sees which of this person's cards, and which cards they're looking for. */
const offer = () => { const d = getData(); return JSON.stringify([d.wants.map((w) => [w.id, w.qty]), d.binders.map((b) => [b.id, b.show])]); };
let asOf = '';
let loading: Promise<void> | null = null, next: Promise<void> | null = null;
/**
 * Fetch everything about friends again. One at a time, so an older answer never replaces a newer one: a new account's username is claimed by
 * the first look, and a second that began alongside it wouldn't know. Asking during one runs another after it.
 */
export function loadPeople(): Promise<void> {
  if (loading) return next ??= loading.then(() => { next = null; return loadPeople(); });
  return loading = fetchPeople().finally(() => { loading = null; });
}
/** An answer for an account that has since signed out is dropped. */
async function fetchPeople(): Promise<void> {
  const s = getCloud().session;
  if (!s) return;
  looked = Date.now();
  asOf = offer();
  try {
    let people: People = await rpc('my_people');
    const w = wanted();
    if (w && w.email === s.email.toLowerCase()) {
      if (!people.username && (await rpc('claim_username', { wanted: w.name })) === 'ok') people = { ...people, username: w.name };
      localStorage.removeItem(WANTED);
    }
    const [shared, grants, found] = await Promise.all([rpc('shared_with_me'), rpc('my_grants'), rpc('trade_matches')]);
    if (getCloud().session?.userId === s.userId) set({ people, shared, grants, matches: (found as any[]).map((m) => ({ ...m, qty: num(m.qty), spots: m.spots.map((s: any) => ({ ...s, qty: num(s.qty) })) })) });
  } catch (e) {
    if (!(e instanceof Stale) && getCloud().session?.userId === s.userId) set({ ...state, error: (e as Error).message });
  }
}
const after = async <T,>(f: Promise<T>): Promise<T> => { const x = await f; await loadPeople(); return x; };

const ASKED: Record<string, string> = {
  none: 'Nobody can be added by that username. Check the spelling with them.',
  self: 'That’s your own username.',
  nameless: 'Choose your own username first.',
  blocked: 'You blocked this person. Unblock them first.',
  already: 'You’re already friends.',
  many: 'You have a lot of requests waiting. Cancel some first.',
};
/** @returns true if you're friends now, because they had already asked you. */
export async function askFriend(name: string): Promise<boolean> {
  const answer: string = await after(rpc('ask_friend', { name }));
  if (ASKED[answer]) throw new CloudError(ASKED[answer], 0, answer);
  return answer === 'friends';
}
export const acceptFriend = (name: string): Promise<boolean> => after(rpc('accept_friend', { name }));
export const dropFriend = (name: string) => after(rpc('drop_friend', { name }));
export const blockPerson = (name: string, blocking: boolean) => after(rpc('block_person', { name, blocking }));
export async function shareWith(kind: Kind, target: string | null, everyone: boolean, names: string[]) {
  // Taking something back must work even when newer changes can't be sent.
  if (everyone || names.length) await uploadFirst('share this');
  await after(rpc('share_with', { what: kind, item: target, everyone, names }));
}
export const openFromFriend = (owner: string, kind: string, target: string | null): Promise<Shared | null> =>
  openAll((next) => rpc('open_shared', { owner_name: owner, what: kind, item: target, ...(next ? { after: next } : {}) }));

export const inviteUrl = (name: string) => `${location.origin + location.pathname}#/add/${name}`;
export const friendPath = (x: FromFriend) => `with/${x.owner}/${x.kind}${x.target ? `/${x.target}` : ''}`;

onCloud(() => {
  const id = getCloud().session?.userId, { sync, lastSync } = getCloud();
  if (id === who) {
    // Once new wants or binder settings are in the cloud, friends' cards are matched against them. Otherwise now and then is enough.
    if (id && sync === 'idle' && lastSync !== synced) { synced = lastSync; if (offer() !== asOf || Date.now() - looked > 50_000) void loadPeople(); }
    return;
  }
  who = id;
  set(EMPTY);
  if (id) void loadPeople();
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - looked > 60_000) void loadPeople(); });
