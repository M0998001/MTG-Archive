// Notifications on this device. The database decides who hears about what; supabase/functions/notify sends it.
import { useSyncExternalStore } from 'react';
import { CloudError, authed, getCloud, onCloud } from './cloud.ts';
import { loadGroups } from './groups.ts';
import { loadPeople } from './people.ts';
import { loadTrades } from './trades.ts';

export type NoticeKind = 'friends' | 'trades' | 'groups' | 'nights';
/** 'install': an iPhone or iPad only allows this for an app on the Home Screen. 'blocked': turned off in the phone's or browser's settings. */
export type NoticeState = 'install' | 'unsupported' | 'blocked' | 'off' | 'on';
interface Notices { /** Nothing until it has been fetched. */ muted?: NoticeKind[]; key?: string | null; on: boolean; error?: string }

const FLAG = 'mtg-archive-notices';
let state: Notices = { on: false }, who: string | undefined;
const listeners = new Set<() => void>();
const set = (s: Partial<Notices>) => { state = { ...state, ...s }; for (const l of listeners) l(); };
export const useNotices = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => state);

const flag = { get: () => { try { return localStorage.getItem(FLAG); } catch { return null; } }, set: (v: string | null) => { try { if (v) localStorage.setItem(FLAG, v); else localStorage.removeItem(FLAG); } catch { /* private mode */ } } };
const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const home = () => matchMedia('(display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone;
export function noticeState(on: boolean): NoticeState {
  if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) return ios() && !home() ? 'install' : 'unsupported';
  return Notification.permission === 'denied' ? 'blocked' : on && Notification.permission === 'granted' ? 'on' : 'off';
}

const rpc = (name: string, body: object = {}) => authed(`/rest/v1/rpc/${name}`, { method: 'POST', body });
const worker = () => Promise.race([navigator.serviceWorker.ready, new Promise<never>((_, no) => setTimeout(() => no(new CloudError('The app isn’t fully installed yet. Close it, open it again and try once more.', 0, 'no_worker')), 8000))]);
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const text = (b: ArrayBuffer | null) => (b ? btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : '');

export async function loadNotices(): Promise<void> {
  const id = who;
  if (!id) return;
  try { const { key, muted } = await rpc('notice_settings'); if (id === who) set({ key, muted, error: undefined }); }
  catch (e) { if (id === who) set({ error: (e as Error).message }); }
}
let last: Promise<unknown> = Promise.resolve();
/** One at a time, so switching off is never overtaken by a registration that began before it. */
const inTurn = <T,>(f: () => Promise<T>): Promise<T> => { const p = last.then(f, f); last = p.catch(() => {}); return p; };
/** Tell the server how to reach this device. */
async function register(id: string | undefined) {
  if (id !== who) return;
  if (!state.key) await loadNotices();
  if (!state.key) throw new CloudError(state.error ?? 'Notifications aren’t ready yet. Try again in a few minutes.', 0, 'no_key');
  const push = (await worker()).pushManager;
  let sub = await push.getSubscription();
  if (sub && text(sub.options.applicationServerKey) !== state.key) { await sub.unsubscribe(); sub = null; }
  sub ??= await push.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(state.key) });
  await rpc('save_device', { endpoint: sub.endpoint, p256dh: text(sub.getKey('p256dh')), auth: text(sub.getKey('auth')), zone: Intl.DateTimeFormat().resolvedOptions().timeZone });
}
/** Has to be called straight from a tap, or the phone won't ask. */
export async function turnOn(): Promise<void> {
  const id = who, answer = await Notification.requestPermission();
  set({});
  if (answer !== 'granted') throw new CloudError(answer === 'denied' ? 'Notifications are turned off for this app. You can allow them in your device’s settings.' : 'Notifications stay off until you allow them.', 0, 'not_allowed');
  await inTurn(() => register(id));
  if (id && id === who) { flag.set(id); set({ on: true }); }
}
async function unsubscribe(): Promise<string | undefined> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  await sub?.unsubscribe();
  return sub?.endpoint;
}
export async function turnOff(): Promise<void> {
  flag.set(null); set({ on: false });
  const endpoint = await inTurn(unsubscribe);
  // Without this the server finds out by itself, the next time it tries.
  if (endpoint) await rpc('drop_device', { endpoint }).catch(() => {});
}
export async function mute(kind: NoticeKind, off: boolean): Promise<void> {
  const was = state.muted ?? [], muted = off ? [...was.filter((k) => k !== kind), kind] : was.filter((k) => k !== kind);
  set({ muted });
  try { await rpc('mute_notices', { kinds: muted }); } catch (e) { set({ muted: was }); throw e; }
}
export const testNotice = () => rpc('test_notice');

/** Something happened, so what's on screen may be old. */
const fresh = () => { void loadPeople(); void loadGroups(); void loadTrades(); };
export function listenForNotices(open: (url: string) => void) {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.news) fresh(); if (typeof e.data?.open === 'string') { fresh(); open(e.data.open); } });
}

onCloud(() => {
  const { session, ready } = getCloud(), id = session?.userId;
  if (!ready || id === who) return;
  who = id;
  set({ muted: undefined, key: undefined, error: undefined, on: !!id && flag.get() === id });
  // Nobody else using this device should see them. If the same person signs in again, they come back.
  if (state.on && noticeState(true) === 'on') void inTurn(async () => { if (state.on) await register(id); }).catch(() => {}); else if (flag.get()) void inTurn(unsubscribe).catch(() => {});
});
