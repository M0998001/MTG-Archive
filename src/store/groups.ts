// Playgroups: who's in them, and the games they report. The rules about who may see and change what live in supabase/schema.sql.
import { useSyncExternalStore } from 'react';
import type { Game, Seat, Table } from '../core/pod.ts';
import { CloudError, authed, call, getCloud, onCloud } from './cloud.ts';
import { getPeople, onPeople, usePeople } from './people.ts';
import { Stale } from './store.ts';

export interface Group { id: string; name: string; joined: boolean; /** Who sent the invitation. */ by: string | null; members: number; games: number | null; last: string | null }
export interface OpenGroup { id: string; name: string; code: string; owner: string | null; /** This person runs it. */ mine: boolean; members: string[]; invited: string[]; games: Game[] }
export type Coming = 'yes' | 'maybe' | 'no';
/** A planned evening. `mine` if this person may change it, `my` is their own answer. */
export interface Night { id: string; starts: string; place?: string; note?: string; host?: string; mine: boolean; my?: Coming; answers: Record<string, Coming> }
/** The next evening of a group, for the list of groups. */
export interface NextNight { id: string; group: string; starts: string; place?: string; my?: Coming }
/** A game as it's sent. */
export interface Report { id: string; played: string; format: string; minutes?: number; turns?: number; ending?: string; note?: string; seats: (Partial<Seat> & { gone?: boolean })[] }
/** A report that hasn't reached the group yet. It's kept on this device until it has. */
interface Waiting { group: string; report: Report; /** Why the group turned it down, if it did. */ bad?: string }
export interface GroupsState { groups?: Group[]; open: Record<string, OpenGroup | null>; nights: Record<string, Night[]>; next: NextNight[]; waiting: Waiting[]; error?: string; /** This person's username, known even where there's no connection. */ me?: string }

const EMPTY: GroupsState = { open: {}, nights: {}, next: [], waiting: [] };
let state = EMPTY, who: string | undefined;
const listeners = new Set<() => void>();
const set = (s: Partial<GroupsState>) => { state = { ...state, ...s }; for (const l of listeners) l(); };
export const getGroups = () => state;
export const useGroups = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, getGroups);
/** Their username, or undefined until it's known. `sure` once there's no point waiting for it. */
export function useMe(): { me?: string; sure: boolean } { const { me } = useGroups(), { people, error } = usePeople(), name = people?.username ?? me; return { me: name, sure: !!name || !!people || !!error }; }
/** Invitations to answer, to a group or to an evening. */
export function useAsked(): number { const { groups, next } = useGroups(); return (groups?.filter((g) => !g.joined).length ?? 0) + next.filter((n) => !n.my && Date.parse(n.starts) > Date.now()).length; }

const rpc = (name: string, body: object = {}) => authed(`/rest/v1/rpc/${name}`, { method: 'POST', body });
const read = <T,>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
const write = (key: string, v: unknown) => { try { if (v == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch { /* full, or private mode */ } };
// What was last seen, so a game can be played and reported where there's no signal. Signing out clears it.
const SEEN = 'mtg-archive-groups', boxOf = (id: string) => `mtg-archive-reports:${id}`;
const remember = () => { if (who) write(SEEN, { who, me: state.me, groups: state.groups, nights: state.nights, next: state.next, open: Object.fromEntries(Object.entries(state.open).map(([k, g]) => [k, g && { ...g, games: g.games.slice(0, 200) }])) }); };
const box = (waiting: Waiting[]) => { set({ waiting }); if (who) write(boxOf(who), waiting.length ? waiting : null); };

const asks = new Map<string, number>();
/** Runs for one account only. An answer for an account that has since signed out is dropped, and so is one that a newer request overtook. */
async function mine<T>(what: string, f: () => Promise<T>, then: (x: T) => void): Promise<void> {
  const id = who, turn = (asks.get(what) ?? 0) + 1;
  asks.set(what, turn);
  try { const x = await f(); if (id && id === who && asks.get(what) === turn) { then(x); if (state.error) set({ error: undefined }); } }
  catch (e) { if (!(e instanceof Stale) && id === who) set({ error: (e as Error).message }); }
}
export const loadGroups = () => (who ? mine<[Group[], NextNight[]]>('all', () => Promise.all([rpc('my_groups'), rpc('my_nights')]), ([groups, next]) => { set({ groups, next }); remember(); }) : Promise.resolve());
export const loadGroup = (id: string) => (who ? mine<[OpenGroup | null, Night[]]>(id, async () => { await sendReports(); return Promise.all([rpc('open_group', { grp: id }), rpc('group_nights', { grp: id })]); }, ([g, nights]) => { set({ open: { ...state.open, [id]: g }, nights: { ...state.nights, [id]: nights } }); remember(); }) : Promise.resolve());

const after = async <T,>(f: Promise<T>, id?: string): Promise<T> => { const x = await f; await Promise.all([loadGroups(), id && loadGroup(id)]); return x; };
export const makeGroup = async (title: string, names: string[]): Promise<string> => { const id: string = await rpc('make_group', { title }); if (names.length) await rpc('invite_to_group', { grp: id, names }); return after(Promise.resolve(id), id); };
export const renameGroup = (id: string, title: string) => after(rpc('rename_group', { grp: id, title }), id);
export const inviteTo = (id: string, names: string[]): Promise<number> => after(rpc('invite_to_group', { grp: id, names }), id);
export const answerGroup = (id: string, yes: boolean): Promise<boolean> => after(rpc('answer_group', { grp: id, yes }));
export const renewCode = (id: string) => after(rpc('renew_code', { grp: id }), id);
export const leaveGroup = (id: string) => after(rpc('leave_group', { grp: id })).then(() => forgetGroup(id));
export const deleteGroup = (id: string) => after(rpc('delete_group', { grp: id })).then(() => forgetGroup(id));
export const removeMember = (id: string, name: string) => after(rpc('remove_member', { grp: id, name }), id);
export const handOver = (id: string, name: string) => after(rpc('hand_over_group', { grp: id, name }), id);
export const dropGame = (group: string, game: string) => after(rpc('drop_game', { game }), group);
export const planNight = (group: string, night: string, body: { starts: string; place: string; note: string }) => after(rpc('plan_night', { grp: group, night, body }), group);
/** @returns false if it was called off meanwhile */
export const answerNight = (group: string, night: string, reply: Coming): Promise<boolean> => after(rpc('answer_night', { night, reply }), group);
export const dropNight = (group: string, night: string) => after(rpc('drop_night', { night }), group);
const forgetGroup = (id: string) => { const open = { ...state.open }; delete open[id]; set({ open }); box(state.waiting.filter((w) => w.group !== id)); if (getTable()?.group === id) setTable(null); remember(); };

export const groupUrl = (code: string) => `${location.origin + location.pathname}#/join/${code}`;
export const peekGroup = (code: string): Promise<{ name: string; members: number } | null> => call('/rest/v1/rpc/peek_group', { body: { invite: code } });
export async function joinGroup(code: string): Promise<string> {
  const id: string | null = await after(rpc('join_group', { invite: code }));
  if (!id) throw new CloudError('This invite link doesn’t work anymore. Ask for a new one.', 0, 'gone');
  return id;
}

// Reports ----------------------------------------------------------------------------------------------------

/** No connection, or the server is having a moment. Trying again later can work. */
const later = (e: unknown) => e instanceof Stale || !(e instanceof CloudError) || e.status === 0 || e.status === 401 || e.status === 404 || e.status === 429 || e.status >= 500;
let sending: Promise<void> | null = null;
/** Sends whatever is still waiting. One at a time, and a report that arrives twice is still one game. */
function sendReports(): Promise<void> {
  return sending ??= (async () => {
    const id = who;
    for (const w of state.waiting.filter((x) => !x.bad)) {
      if (id !== who) return;
      try { await rpc('report_game', { grp: w.group, game: w.report.id, body: w.report }); if (id === who) box(state.waiting.filter((x) => x.report !== w.report)); }
      catch (e) { if (id !== who || later(e)) return; const bad = (e as Error).message; box(state.waiting.map((x) => (x.report === w.report ? { ...x, bad } : x))); }
    }
  })().finally(() => { sending = null; });
}
/**
 * Report a game, or correct one.
 * @returns 'sent', or 'kept' when there's no connection and it will be sent later. Throws if the group turns it down.
 */
export async function reportGame(group: string, report: Report): Promise<'sent' | 'kept'> {
  box([...state.waiting.filter((w) => w.report.id !== report.id), { group, report }]);
  await sending; await sendReports();
  const left = state.waiting.find((w) => w.report.id === report.id);
  if (left?.bad) { box(state.waiting.filter((w) => w !== left)); throw new CloudError(left.bad, 400, 'turned_down'); }
  if (left) return 'kept';
  void loadGroups(); await loadGroup(group);
  return 'sent';
}
export const dropWaiting = (id: string) => box(state.waiting.filter((w) => w.report.id !== id));

// The table being played on this device ------------------------------------------------------------------------

const TABLE = 'mtg-archive-table';
let table: Table | null = null;
export const getTable = () => table;
export const useTable = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, getTable);
export function setTable(t: Table | null) { table = t; write(TABLE, t ? { who: who ?? 'device', table: t } : null); for (const l of listeners) l(); }

// A life counter needs no account.
{ const t = read<{ who: string; table: Table }>(TABLE); if (t?.who === 'device') table = t.table; }
/** The address of the table in use. */
export const tableAt = (t: Table) => `table/${t.group || 'quick'}`;

let asked = 0;
const look = () => { asked = Date.now(); void loadGroups(); void sendReports(); };
onCloud(() => {
  const id = getCloud().session?.userId;
  if (id === who) return;
  const before = who;
  who = id;
  if (before) { write(SEEN, null); write(TABLE, null); }
  if (!id) { table = null; state = EMPTY; set({}); return; }
  const seen = read<{ who: string } & GroupsState>(SEEN), t = read<{ who: string; table: Table }>(TABLE);
  table = t?.who === id || t?.who === 'device' ? t.table : null;
  state = { ...EMPTY, ...(seen?.who === id ? { me: seen.me, groups: seen.groups, open: seen.open ?? {}, nights: seen.nights ?? {}, next: seen.next ?? [] } : {}), waiting: read<Waiting[]>(boxOf(id)) ?? [] };
  set({});
  look();
});
// A new username shows up in every group.
let name: string | null | undefined;
onPeople(() => { const now = getPeople().people?.username; if (now && now !== state.me) { set({ me: now }); remember(); } if (now && name && now !== name) { void loadGroups(); for (const id of Object.keys(state.open)) void loadGroup(id); } name = now; });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - asked > 60_000) look(); });
addEventListener('online', look);
