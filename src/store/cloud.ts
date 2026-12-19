// Accounts, syncing and share links, over Supabase's web API.
import { useSyncExternalStore } from 'react';
import { idb } from './idb.ts';
import { applyRemote, clearStore, getData, markAllDirty, markSynced, newId, pendingItems, setChangeHook, type Stored } from './store.ts';
import type { Binder, Deck, Entry } from './types.ts';

interface Config { supabaseUrl: string; supabaseKey: string }
interface Session { access: string; refresh: string; expires: number; userId: string; email: string }
export type SyncState = 'off' | 'idle' | 'syncing' | 'offline' | 'error';
export interface CloudState {
  configured: boolean;
  session: Session | null;
  sync: SyncState;
  error?: string;
  lastSync?: number;
  /** The user followed a password reset link and must choose a new password. */
  resetting: boolean;
}

const KEY = 'mtg-archive-session';
let config: Config | null = null;
/** Settles once the cloud settings are loaded. A shared link can open a screen before that. */
let settle = () => {};
const started = new Promise<void>((r) => { settle = r; });
let state: CloudState = { configured: false, session: null, sync: 'off', resetting: false };
const listeners = new Set<() => void>();
const set = (p: Partial<CloudState>) => { state = { ...state, ...p }; for (const l of listeners) l(); };
export const getCloud = () => state;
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

async function call(path: string, init: { method?: string; body?: unknown; token?: string | null; headers?: Record<string, string> } = {}): Promise<any> {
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
    });
  } catch { throw new CloudError('You’re offline.', 0, 'offline'); }
  const text = await res.text();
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
/** A token that is good for at least another minute. */
async function token(): Promise<string> {
  const s = state.session;
  if (!s) throw new CloudError('Sign in first.', 401, 'signed_out');
  if (s.expires - Date.now() > 60_000) return s.access;
  // Refresh tokens work once, so two open tabs must not both use the same one.
  return (refreshing ??= locked('mtg-archive-refresh', async () => {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null;
    if (saved && saved.expires - Date.now() > 60_000) { set({ session: saved }); return saved.access; }
    try {
      const next = toSession(await call('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: (saved ?? s).refresh } }));
      keep({ ...next, userId: next.userId || s.userId, email: next.email || s.email });
      return next.access;
    } catch (e) {
      if (e instanceof CloudError && e.status >= 400 && e.status < 500 && e.status !== 429) {
        keep(null);
        set({ sync: 'off', error: 'You were signed out. Sign in again to keep syncing.' });
      }
      throw e;
    }
  }).finally(() => { refreshing = null; }));
}
const authed = async (path: string, init: Parameters<typeof call>[1] = {}) => call(path, { ...init, token: await token() });

// Accounts ---------------------------------------------------------------------------------------------------

/** Data on this device joins the account, unless it belongs to someone else's account. */
async function adopt(s: Session) {
  const owner = await idb.get<string>('meta', 'owner');
  if (owner && owner !== s.userId) await clearStore();
  else if (!owner) await markAllDirty();
  if (owner !== s.userId) await idb.set('meta', 'cursor', 0);
  await idb.set('meta', 'owner', s.userId);
  keep(s);
  set({ error: undefined });
  void sync();
}

export async function signIn(email: string, password: string) {
  await adopt(toSession(await call('/auth/v1/token?grant_type=password', { body: { email: email.trim(), password } })));
}
/** @returns true if signed in, false if the address must be confirmed by email first. */
export async function signUp(email: string, password: string): Promise<boolean> {
  const d = await call(`/auth/v1/signup?redirect_to=${encodeURIComponent(home())}`, { body: { email: email.trim(), password } });
  if (!d.access_token) return false;
  await adopt(toSession(d));
  return true;
}
const home = () => location.origin + location.pathname;
export const sendReset = (email: string) => call(`/auth/v1/recover?redirect_to=${encodeURIComponent(home())}`, { body: { email: email.trim() } });
export async function setPassword(password: string) {
  await authed('/auth/v1/user', { method: 'PUT', body: { password } });
  set({ resetting: false });
}
export const pendingCount = () => pendingItems().length;
export async function signOut() {
  try { await authed('/auth/v1/logout?scope=local', { method: 'POST' }); } catch { /* the local sign-out still counts */ }
  await forget();
}
async function forget() {
  keep(null);
  await clearStore();
  await idb.del('meta', ['owner', 'cursor', 'lastSync']);
  set({ sync: 'off', error: undefined, lastSync: undefined, resetting: false });
}
export async function deleteAccount() {
  await authed('/rest/v1/rpc/delete_account', { method: 'POST', body: {} });
  await forget();
}

// Syncing ----------------------------------------------------------------------------------------------------

const PAGE = 1000, CHUNK = 400;
let running: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;

export function sync(): Promise<void> {
  if (!state.session || !config) return Promise.resolve();
  if (running) { again = true; return running; }
  running = locked('mtg-archive-sync', syncOnce).finally(() => {
    running = null;
    if (again) { again = false; void sync(); }
  });
  return running;
}

async function pull() {
  let cursor = (await idb.get<number>('meta', 'cursor')) ?? 0;
  for (;;) {
    const rows: any[] = await authed(`/rest/v1/records?select=id,kind,data,modified,deleted,rev&rev=gt.${cursor}&order=rev.asc&limit=${PAGE}`);
    if (rows.length) {
      await applyRemote(rows.map(({ id, kind, data, modified, deleted }) => ({ id, kind, data, modified: Number(modified), deleted })));
      cursor = Number(rows[rows.length - 1].rev);
      await idb.set('meta', 'cursor', cursor);
    }
    // The server may cap pages below what was asked for, so only an empty page means "done".
    if (!rows.length) return;
  }
}
async function push() {
  const all = pendingItems();
  for (let i = 0; i < all.length; i += CHUNK) {
    const part: Stored[] = all.slice(i, i + CHUNK);
    await authed('/rest/v1/records?on_conflict=user_id,id', {
      body: part.map(({ id, kind, data, modified, deleted }) => ({ id, kind, data, modified, deleted })),
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    });
    await markSynced(part);
  }
}
async function syncOnce() {
  set({ sync: 'syncing' });
  try {
    await pull();
    await push();
    const t = Date.now();
    await idb.set('meta', 'lastSync', t);
    set({ sync: 'idle', error: undefined, lastSync: t });
  } catch (e) {
    const err = e as CloudError;
    if (!state.session) return;
    set(err.code === 'offline' ? { sync: 'offline' } : { sync: 'error', error: err.message });
  }
}

// Share links ------------------------------------------------------------------------------------------------

export interface Share { token: string; kind: 'collection' | 'binder' | 'deck'; target: string | null; owner_name: string; created_at: string }
export interface Shared { kind: Share['kind']; owner: string; deck?: Deck | null; binders?: Binder[]; entries?: Entry[] }

export const listShares = (): Promise<Share[]> => authed('/rest/v1/shares?select=token,kind,target,owner_name,created_at&order=created_at.desc');
export async function createShare(kind: Share['kind'], target: string | null, owner: string): Promise<Share> {
  // The link shows what's in the cloud, so send recent changes there first.
  await sync();
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  const tok = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_');
  const rows = await authed('/rest/v1/shares', { body: { token: tok, kind, target, owner_name: owner.slice(0, 40) }, headers: { Prefer: 'return=representation' } });
  return rows[0];
}
export const deleteShare = (tok: string) => authed(`/rest/v1/shares?token=eq.${encodeURIComponent(tok)}`, { method: 'DELETE' });
export const openShare = (tok: string): Promise<Shared | null> => call('/rest/v1/rpc/get_share', { body: { share_token: tok } });
export const shareUrl = (tok: string) => `${home()}#/shared/${tok}`;

// Start-up ---------------------------------------------------------------------------------------------------

/** Email links come back with the session in the address. Take it out before the router sees it. */
async function readEmailLink() {
  const h = new URLSearchParams(location.hash.replace(/^#\/?/, ''));
  if (h.get('error_description')) {
    history.replaceState(null, '', home());
    set({ error: /expired|invalid/i.test(h.get('error_description')!) ? 'That email link has expired. Ask for a new one.' : h.get('error_description')! });
    return;
  }
  const access = h.get('access_token'), refresh = h.get('refresh_token');
  if (!access || !refresh) return;
  history.replaceState(null, '', home());
  const user = await call('/auth/v1/user', { token: access });
  await adopt({ access, refresh, userId: user.id, email: user.email, expires: Date.now() + Number(h.get('expires_in') ?? 3600) * 1000 });
  if (h.get('type') === 'recovery') set({ resetting: true });
}

export async function startCloud() {
  try {
    const c = await (await fetch('config.json')).json();
    if (/^https?:\/\/\S+$/.test(c.supabaseUrl ?? '') && c.supabaseKey) config = { supabaseUrl: c.supabaseUrl.replace(/\/+$/, '').replace(/\/rest\/v1$/, ''), supabaseKey: c.supabaseKey.trim() };
  } catch { /* offline on first open, or no config: the app still works on this device */ }
  let session: Session | null = null;
  try { session = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { /* damaged: sign in again */ }
  set({ configured: !!config, session, lastSync: await idb.get<number>('meta', 'lastSync'), sync: session ? 'idle' : 'off' });
  settle();
  if (!config) return;
  try { await readEmailLink(); } catch (e) { set({ error: (e as Error).message }); }
  setChangeHook(() => { clearTimeout(timer); timer = setTimeout(() => void sync(), 1500); });
  addEventListener('online', () => void sync());
  document.addEventListener('visibilitychange', () => {
    // Send pending changes when the app is put away, and fetch new ones when it comes back.
    if (document.visibilityState === 'visible' || pendingItems().length) void sync();
  });
  setInterval(() => { if (document.visibilityState === 'visible') void sync(); }, 60_000);
  void sync();
}
export { getData, newId };
