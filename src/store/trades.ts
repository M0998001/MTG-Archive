// Trades with friends. The server moves the cards in both collections at once; this only asks for it and shows how it went.
import { useSyncExternalStore } from 'react';
import { pickFor, summary, type Line } from '../core/trade.ts';
import { CloudError, authed, getCloud, onCloud, sync, uploadFirst } from './cloud.ts';
import { loadPeople } from './people.ts';
import { getData, newId, Stale } from './store.ts';
import type { Entry } from './types.ts';

/** `gives` is what this person hands over, whoever sent it. */
export interface Trade { id: string; friend: string; sentByMe: boolean; gives: Line[]; gets: Line[]; note?: string; state: 'open' | 'done' | 'declined' | 'withdrawn'; sent: string; settled?: string }
interface TradesState { trades?: Trade[]; error?: string }

let state: TradesState = {}, who: string | undefined, looked = 0, turn = 0;
const listeners = new Set<() => void>();
const set = (s: TradesState) => { state = s; for (const l of listeners) l(); };
export const useTrades = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => state);
/** Offers this person hasn't answered. */
export const useOffered = () => useTrades().trades?.filter((t) => t.state === 'open' && !t.sentByMe).length ?? 0;

const rpc = (name: string, body: object = {}) => authed(`/rest/v1/rpc/${name}`, { method: 'POST', body });
export async function loadTrades(): Promise<void> {
  const id = who, mine = ++turn;
  if (!id) return;
  looked = Date.now();
  try {
    const trades: Trade[] = await rpc('my_trades');
    if (id !== who || mine !== turn) return;
    // A friend said yes since the last look, so the cards have changed hands.
    const went = trades.some((t) => t.state === 'done' && state.trades?.some((x) => x.id === t.id && x.state === 'open'));
    set({ trades });
    if (went) void sync();
  } catch (e) { if (!(e instanceof Stale) && id === who && mine === turn) set({ ...state, error: (e as Error).message }); }
}

/** Whether a card is in a binder that's up for trade. */
export const upForTrade = (e: Entry) => getData().binders.some((b) => b.id === e.binder && b.show === 'trade');
/** Which of this person's stacks the cards come from. Throws if there aren't enough. */
export function mine(lines: Line[]) {
  const { picks, short } = pickFor(lines, getData().entries, upForTrade);
  if (short.length) throw new CloudError(`Your collection doesn’t have ${summary(short)} in that printing and condition.`, 0, 'short');
  return picks;
}
/** @param instead an offer this one answers, which is then declined */
export async function offerTrade(friend: string, gives: Line[], gets: Line[], note: string, instead?: string): Promise<void> {
  mine(gives);
  await uploadFirst('send this offer');
  await rpc('offer_trade', { trade: newId(), friend, gives, gets, picks: mine(gives), note });
  if (instead) await rpc('answer_trade', { trade: instead, yes: false }).catch(() => {});
  await loadTrades();
}
/** @returns how it stands now: 'done' if the cards have changed hands, or what the friend did meanwhile */
export async function answerTrade(t: Trade, yes: boolean): Promise<Trade['state'] | 'gone'> {
  if (yes) { mine(t.gives); await uploadFirst('accept this trade'); }
  try { return await rpc('answer_trade', { trade: t.id, yes, picks: yes ? mine(t.gives) : [] }); }
  finally { if (yes) { await sync(); void loadPeople(); } await loadTrades(); }
}
export async function withdrawTrade(id: string): Promise<Trade['state'] | 'gone'> { try { return await rpc('withdraw_trade', { trade: id }); } finally { await loadTrades(); } }

onCloud(() => {
  const id = getCloud().session?.userId;
  if (id === who) return;
  who = id; turn++;
  set({});
  if (id) void loadTrades();
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - looked > 60_000) void loadTrades(); });
