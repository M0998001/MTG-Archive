// Accounts, syncing and share links, over Supabase's web API.
import { useSyncExternalStore } from 'react';
import { idb } from './idb.ts';
import { applyRemote, beforeSend, clearStore, getData, getEpoch, markAllDirty, markSynced, newId, pendingItems, setChangeHook, retrySave, saved, setDevice, Stale, subscribe, type Remote } from './store.ts';
import { keepSafety, dropSafety } from './safety.ts';
import { clearTray, moveTray } from '../scan/tray.ts';
import { forgetRecent } from './recent.ts';
import type { Binder, Deck, Entry } from './types.ts';

interface Config { supabaseUrl: string; supabaseKey: string }
interface Session { access: string; refresh: string; expires: number; userId: string; email: string }
/** 'waiting': reached the cloud, but some changes are still to be sent. */
export type SyncState = 'off' | 'idle' | 'syncing' | 'waiting' | 'offline' | 'error';
export interface CloudState {
  /** The settings have been looked up, so `configured` can be believed. */
  ready?: boolean;
  configured: boolean;
  session: Session | null;
  sync: SyncState;
  error?: string;
  notice?: string;
  /** The last time everything went through, and the last time it was tried. */
  lastSync?: number;
  lastTry?: number;
  /** The user followed a password reset link and must choose a new password for this address. */
  resetting?: string;
  /** Whose cards are on this device, even while signed out because the session ran out. */
  owner?: string;
  ownerId?: string;
}

const KEY = 'mtg-archive-session';
let config: Config | null = null;
/** Settles once the cloud settings are loaded. A shared link can open a screen before that. */
let settle = () => {};
const started = new Promise<void>((r) => { settle = r; });
let state: CloudState = { configured: false, session: null, sync: 'off' };
/** Cancels everything in flight when the user signs out. */
let abort = new AbortController();
const listeners = new Set<() => void>();
const set = (p: Partial<CloudState>) => { state = { ...state, ...p }; for (const l of listeners) l(); };
export const getCloud = () => state;
export const onCloud = (f: () => void) => { listeners.add(f); };
export const useCloud = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, getCloud);

export class CloudError extends Error {
  status: number; code: string;
  constructor(message: string, status: number, code = '') { super(message); this.status = status; this.code = code; }
}

function friendly(status: number, code: string, message: string): string {
  if (code === 'invalid_credentials' || /invalid login/i.test(message)) return 'That email and password don’t match an account.';
  if (code === 'user_already_exists' || code === 'email_exists' || /already registered/i.test(message)) return 'That email already has an account. Sign in instead.';
  if (code === 'weak_password') return 'Choose a longer password, at least 8 characters.';
  if (code === 'email_not_confirmed') return 'Open the confirmation link in your email first, then sign in.';
  if (code === 'email_address_invalid' || code === 'validation_failed') return 'That email address doesn’t look right.';
  if (code === 'email_address_not_authorized' || code === 'over_email_send_rate_limit') return 'This app can’t send email right now. The person running it needs to finish the email setup in Supabase.';
  if (code === 'signup_disabled') return 'New accounts are turned off for this app.';
  if (code === 'same_password') return 'That’s already your password. Choose a different one.';
  if (status === 429) return 'Too many tries. Wait a minute and try again.';
  if (status === 404 || code === 'PGRST202' || code === 'PGRST205') return 'The cloud database isn’t set up yet. Run supabase/schema.sql first.';
  if (status >= 500) return 'The cloud service is having trouble. Your changes are saved on this device.';
  return message || 'Something went wrong. Try again.';
}

export async function call(path: string, init: { method?: string; body?: unknown; token?: string | null; headers?: Record<string, string>; signal?: AbortSignal } = {}): Promise<any> {
  await started;
  if (!config) throw new CloudError('Cloud features aren’t set up for this copy of the app.', 0, 'not_configured');
  let res: Response;
  try {
    res = await fetch(config.supabaseUrl + path, {
      method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
      headers: {
        apikey: config.supabaseKey,
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
        ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...init.headers,
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: 'no-store',
      signal: init.signal,
    });
  } catch (e) {
    if (init.signal?.aborted) throw new Stale();
    throw new CloudError('You’re offline.', 0, 'offline');
  }
  const text = await res.text().catch(() => '');
  // Whatever this was for has been called off, so the answer must not be acted on.
  if (init.signal?.aborted) throw new Stale();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!res.ok) {
    const code = String(data?.error_code ?? data?.code ?? '');
    throw new CloudError(friendly(res.status, code, data?.msg ?? data?.message ?? data?.error_description ?? ''), res.status, code);
  }
  return data;
}

function keep(s: Session | null) {
  if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY);
  set({ session: s });
}
const toSession = (d: any): Session => ({
  access: d.access_token, refresh: d.refresh_token,
  expires: d.expires_at ? d.expires_at * 1000 : Date.now() + (d.expires_in ?? 3600) * 1000,
  userId: d.user?.id ?? '', email: d.user?.email ?? '',
});

const locked = <T,>(name: string, f: () => Promise<T>): Promise<T> =>
  navigator.locks ? (navigator.locks.request(name, f) as Promise<T>) : f();

let refreshing: Promise<string> | null = null;
/** Cancel everything in flight. Nothing started before this may change the session or the cards afterwards. */
function callOff() {
  abort.abort();
  abort = new AbortController();
  refreshing = null;
}
/** A token that is good for at least another minute. */
async function token(): Promise<string> {
  const s = state.session;
  if (!s) throw new CloudError('Sign in first.', 401, 'signed_out');
  if (s.expires - Date.now() > 60_000) return s.access;
  if (refreshing) return refreshing;
  const { signal } = abort;
  const current = () => { if (signal.aborted || state.session?.userId !== s.userId) throw new Stale(); };
  // Refresh tokens work once, so two open tabs must not both use the same one.
  const mine = locked('mtg-archive-refresh', async () => {
    current();
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null;
    const saved = kept?.userId === s.userId ? kept : null;
    if (saved && saved.expires - Date.now() > 60_000) { set({ session: saved }); return saved.access; }
    try {
      const next = toSession(await call('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: (saved ?? s).refresh }, signal }));
      current();
      if (next.userId && next.userId !== s.userId) throw new CloudError('You were signed out. Sign in again to keep syncing.', 401, 'other_account');
      keep({ ...next, userId: s.userId, email: next.email || s.email });
      return next.access;
    } catch (e) {
      current();
      if (e instanceof CloudError && e.status >= 400 && e.status < 500 && e.status !== 429) {
        keep(null);
        set({ sync: 'off', error: 'You were signed out. Sign in again to keep syncing.' });
      }
      throw e;
    }
  }).finally(() => { if (refreshing === mine) refreshing = null; });
  refreshing = mine;
  return mine;
}
export async function authed(path: string, init: Parameters<typeof call>[1] = {}) {
  const { signal } = abort;
  const t = await token();
  if (signal.aborted) throw new Stale();
  return call(path, { ...init, token: t, signal });
}

// Accounts ---------------------------------------------------------------------------------------------------

interface Owner { id: string; email: string }
const getOwner = async (): Promise<Owner | undefined> => { const o = await idb.get<Owner | string>('meta', 'owner'); return typeof o === 'string' ? { id: o, email: '' } : o; };
const hasCards = () => { const d = getData(); return d.entries.length + d.binders.length + d.decks.length + d.goals.length + d.searches.length + d.tags.length + d.wants.length > 0; };

/**
 * Start using an account on this device.
 * Another account's unsent changes are never thrown away, and cards logged without an account only join this one if the user said so.
 */
async function adopt(s: Session, guest: 'add' | 'aside') {
  const refuse = () => void call('/auth/v1/logout?scope=local', { method: 'POST', token: s.access }).catch(() => {});
  const owner = await getOwner();
  if (owner && owner.id !== s.userId) {
    const n = pendingItems().length;
    if (n) {
      refuse();
      throw new CloudError(`This device still has ${n} unsent change${n === 1 ? '' : 's'} from ${owner.email || 'another account'}. Sign in to that account first so they can sync, or remove its cards from this device below.`, 0, 'other_account');
    }
    callOff();
    await clearStore();
  } else if (!owner && hasCards()) {
    if (guest === 'add') { await markAllDirty(); moveTray(null, s.userId); }
    else {
      // Only let go of the cards once the copy is known to be good.
      try { await keepSafety('Cards logged here before signing in', getData(), null, s.userId); } catch (e) { refuse(); throw e; }
      await clearStore();
    }
  }
  callOff();
  if (owner?.id !== s.userId) { await idb.set('meta', 'cursor', 0); await idb.set('meta', 'device', newId()); }
  setDevice((await idb.get<string>('meta', 'device')) ?? '');
  await idb.set('meta', 'owner', { id: s.userId, email: s.email } satisfies Owner);
  keep(s);
  set({ error: undefined, notice: undefined, owner: s.email, ownerId: s.userId });
  void sync();
}

export async function signIn(email: string, password: string, guest: 'add' | 'aside' = 'add') {
  await adopt(toSession(await call('/auth/v1/token?grant_type=password', { body: { email: email.trim(), password } })), guest);
}
/** @returns true if signed in, false if the address must be confirmed by email first. */
export async function signUp(email: string, password: string, guest: 'add' | 'aside' = 'add'): Promise<boolean> {
  const d = await call(`/auth/v1/signup?redirect_to=${encodeURIComponent(home())}`, { body: { email: email.trim(), password } });
  if (!d.access_token) return false;
  await adopt(toSession(d), guest);
  return true;
}
const home = () => location.origin + location.pathname;
export const sendReset = (email: string) => call(`/auth/v1/recover?redirect_to=${encodeURIComponent(home())}`, { body: { email: email.trim() } });
/** From a reset link. Changes the password only: it never signs this device in or touches its cards. */
let resetToken = '';
export async function setPassword(password: string) {
  await call('/auth/v1/user', { method: 'PUT', body: { password }, token: resetToken });
  void call('/auth/v1/logout?scope=local', { method: 'POST', token: resetToken }).catch(() => {});
  resetToken = '';
  set({ resetting: undefined });
}
export const pendingCount = () => pendingItems().length;
export async function signOut() {
  const access = state.session?.access;
  await forget();
  // The device is already clean. Telling the server is a courtesy that may fail offline.
  if (access) await call('/auth/v1/logout?scope=local', { method: 'POST', token: access }).catch(() => {});
}
/** Remove an account and its cards from this device. Anything still loading or sending is dropped. */
export async function forget() {
  const owner = await getOwner().catch(() => undefined);
  callOff();
  clearTimeout(timer);
  keep(null);
  set({ sync: 'off', error: undefined, lastSync: undefined, lastTry: undefined, owner: undefined, ownerId: undefined });
  clearTray(owner?.id ?? null);
  forgetRecent(owner?.id ?? null);
  // The cards and the note of whose they were go together, so another tab never sees one without the other.
  await clearStore(['owner', 'cursor', 'lastSync', 'device']);
  await dropSafety(owner?.id ?? null);
  setDevice('');
}
export async function deleteAccount() {
  await authed('/rest/v1/rpc/delete_account', { method: 'POST', body: {} });
  await forget();
}

// Syncing ----------------------------------------------------------------------------------------------------

const PAGE = 1000, CHUNK = 400;
let running: Promise<void> | null = null;
let queued: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Resolves once everything changed before this call has been sent, or the attempt has failed. */
export function sync(): Promise<void> {
  if (!state.session || !config) return Promise.resolve();
  // A run already under way may have missed the latest changes, so wait for one more after it.
  if (running) return (queued ??= running.then(() => { queued = null; return sync(); }));
  running = locked('mtg-archive-sync', syncOnce).finally(() => { running = null; });
  return running;
}

async function pull(at: number) {
  let cursor = (await idb.get<number>('meta', 'cursor')) ?? 0;
  for (;;) {
    const rows: any[] = await authed(`/rest/v1/records?select=id,kind,data,modified,deleted,rev,seen&rev=gt.${cursor}&order=rev.asc&limit=${PAGE}`);
    // The server may cap pages below what was asked for, so only an empty page means "done".
    if (!rows.length) return;
    void applyRemote(rows.map(toRemote), at);
    // Remember how far we got only once these cards are really on the device. Otherwise they'd never be asked for again.
    await saved();
    cursor = Number(rows[rows.length - 1].rev);
    if (at !== getEpoch()) throw new Stale();
    await idb.set('meta', 'cursor', cursor);
  }
}
const toRemote = ({ id, kind, data, modified, deleted, rev, seen }: any): Remote => ({ id, kind, data, modified: Number(modified), deleted, rev: Number(rev), seen: seen ?? {} });

async function push(at: number) {
  const device = (await idb.get<string>('meta', 'device')) ?? '';
  // Changes the cloud turns down are combined with its version and sent again. If that keeps happening, the rest waits for the next run.
  for (let round = 0; round < 6; round++) {
    const ids = pendingItems().map((s) => s.id);
    if (!ids.length) return;
    for (let i = 0; i < ids.length; i += CHUNK) {
      const part = await beforeSend(ids.slice(i, i + CHUNK), at);
      if (!part.length) continue;
      const answers: any[] = await authed('/rest/v1/rpc/push_records', {
        body: { device, items: part.map(({ stored: s, seq }) => ({ id: s.id, kind: s.kind, data: s.deleted ? null : s.data, deleted: s.deleted, modified: s.modified, rev: s.rev ?? 0, seq })) },
      });
      const byId = new Map(part.map((p) => [p.stored.id, p.stored]));
      await markSynced(answers.filter((a) => a.ok).map((a) => ({ stored: byId.get(a.id)!, rev: Number(a.rev) })), at);
      await applyRemote(answers.filter((a) => !a.ok).map(toRemote), at);
    }
  }
}
async function syncOnce() {
  const at = getEpoch();
  set({ sync: 'syncing', lastTry: Date.now() });
  try {
    await retrySave();
    await pull(at);
    await push(at);
    if (at !== getEpoch()) return;
    if (pendingItems().length) {
      set({ sync: 'waiting', error: undefined });
      clearTimeout(timer);
      timer = setTimeout(() => void sync(), 4000);
      return;
    }
    const t = Date.now();
    await idb.set('meta', 'lastSync', t);
    if (at === getEpoch()) set({ sync: 'idle', error: undefined, lastSync: t });
  } catch (e) {
    if (e instanceof Stale || at !== getEpoch() || !state.session) return;
    const err = e as CloudError;
    set(err.code === 'offline' ? { sync: 'offline' } : { sync: 'error', error: err.message });
  }
}

// Share links ------------------------------------------------------------------------------------------------

export interface Share { token: string; kind: 'collection' | 'binder' | 'deck'; target: string | null; owner_name: string; created_at: string }
export interface Shared { kind: Share['kind']; owner: string; updated?: string; deck?: Deck | null; binders?: Binder[]; entries?: Entry[] }

export const listShares = (): Promise<Share[]> => authed('/rest/v1/shares?select=token,kind,target,owner_name,created_at&order=created_at.desc');
/** Other people see what's in the cloud, so send recent changes there first. */
export async function uploadFirst(then: string) {
  await sync();
  if (state.sync !== 'idle' || pendingItems().length) throw new CloudError(state.sync === 'offline' ? `You’re offline. Connect so your latest cards can be uploaded, then ${then}.` : `Your latest cards haven’t uploaded, so others would see an old version. ${state.error ?? ''}`, 0, 'not_synced');
}
export async function createShare(kind: Share['kind'], target: string | null, owner: string): Promise<Share> {
  await uploadFirst('create the link');
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  const tok = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_');
  const rows = await authed('/rest/v1/shares', { body: { token: tok, kind, target, owner_name: owner.slice(0, 40) }, headers: { Prefer: 'return=representation' } });
  return rows[0];
}
export const deleteShare = (tok: string) => authed(`/rest/v1/shares?token=eq.${encodeURIComponent(tok)}`, { method: 'DELETE' });
export const openShare = (tok: string): Promise<Shared | null> => openAll((next) => call('/rest/v1/rpc/get_share', { body: { share_token: tok, ...(next ? { after: next } : {}) } }));
/** Large collections come in pages. */
export async function openAll(get: (next?: string) => Promise<any>): Promise<Shared | null> {
  const first = await get();
  if (!first) return null;
  const entries: Entry[] = first.entries ?? [];
  for (let next = first.next; next;) {
    const page = await get(next);
    if (!page) return null;
    entries.push(...page.entries);
    next = page.next;
  }
  return { ...first, entries };
}
export const shareUrl = (tok: string) => `${home()}#/shared/${tok}`;

// Start-up ---------------------------------------------------------------------------------------------------

/**
 * Email links come back with a session in the address. Take it out before the router sees it.
 * It is never used to sign in: someone could send a link holding their own session, and this device's cards would end up in their account.
 */
async function readEmailLink() {
  const h = new URLSearchParams(location.hash.replace(/^#\/?/, ''));
  const problem = h.get('error_description'), access = h.get('access_token');
  if (!problem && !access) return;
  history.replaceState(null, '', home());
  if (problem) { set({ error: /expired|invalid/i.test(problem) ? 'That email link has expired. Ask for a new one.' : problem }); return; }
  const user = await call('/auth/v1/user', { token: access });
  if (h.get('type') === 'recovery') { resetToken = access!; set({ resetting: user.email }); }
  else set({ notice: `${user.email} is confirmed. You can sign in now.` });
}

export async function startCloud() {
  try {
    const c = await (await fetch('config.json')).json();
    if (/^https?:\/\/\S+$/.test(c.supabaseUrl ?? '') && c.supabaseKey) config = { supabaseUrl: c.supabaseUrl.replace(/\/+$/, '').replace(/\/rest\/v1$/, ''), supabaseKey: c.supabaseKey.trim() };
  } catch { /* offline on first open, or no config: the app still works on this device */ }
  let session: Session | null = null;
  try { session = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { /* damaged: sign in again */ }
  const owner = await getOwner().catch(() => undefined);
  setDevice((await idb.get<string>('meta', 'device').catch(() => undefined)) ?? '');
  set({ ready: true, configured: !!config, session, owner: owner?.email, ownerId: owner?.id, lastSync: await idb.get<number>('meta', 'lastSync'), sync: session ? 'idle' : 'off' });
  settle();
  if (!config) return;
  try { await readEmailLink(); } catch (e) { set({ error: (e as Error).message }); }
  setChangeHook(() => { clearTimeout(timer); timer = setTimeout(() => void sync(), 1500); });
  // Signing in or out in another tab applies here too.
  addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    const next = e.newValue ? (JSON.parse(e.newValue) as Session) : null;
    if (next?.userId !== state.session?.userId) callOff();
    void Promise.all([getOwner(), idb.get<string>('meta', 'device')]).then(([o, d]) => { setDevice(d ?? ''); set({ session: next, owner: next?.email ?? o?.email, ownerId: next?.userId ?? o?.id, sync: next ? 'idle' : 'off' }); });
  });
  // So does another tab emptying this device.
  let cleared = getEpoch();
  subscribe(() => {
    if (getEpoch() === cleared) return;
    cleared = getEpoch();
    // When it was this tab, the old owner is still on the device until the clearing is done.
    void saved().catch(() => {}).then(getOwner).then((o) => { if (o?.id !== state.ownerId && getEpoch() === cleared) { callOff(); set({ owner: o?.email, ownerId: o?.id }); } }).catch(() => {});
  });
  addEventListener('online', () => void sync());
  document.addEventListener('visibilitychange', () => {
    // Send pending changes when the app is put away, and fetch new ones when it comes back.
    if (document.visibilityState === 'visible' || pendingItems().length) void sync();
  });
  // Going from one window to another on a computer doesn't count as the page being hidden, so coming back is noticed here.
  addEventListener('focus', () => { if (Date.now() - (state.lastTry ?? 0) > 4000) void sync(); });
  // Something logged on a phone should turn up on the computer beside it without being asked for.
  setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - (state.lastTry ?? 0) > (document.hasFocus() ? 14_000 : 55_000)) void sync(); }, 5000);
  void sync();
}
