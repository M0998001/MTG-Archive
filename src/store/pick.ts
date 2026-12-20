// The pick list in use. It stays on this device, survives the app closing, and is cleared with the cards. It never changes a card.
import { useSyncExternalStore } from 'react';
import type { PickList } from '../core/picks.ts';
import { PICK } from './history.ts';
import { idb } from './idb.ts';
import { getEpoch, subscribe } from './store.ts';

let list: PickList | null = null, from = -1;
const listeners = new Set<() => void>();
const tell = () => { for (const l of listeners) l(); };
function current(): PickList | null {
  if (from !== getEpoch()) {
    const at = from = getEpoch();
    list = null;
    void idb.get<PickList>('meta', PICK).then((l) => { if (from === at && !list && l?.v === 1) { list = l; tell(); } }).catch(() => {});
  }
  return list;
}
export const getPick = current;
export const usePick = () => useSyncExternalStore((f) => { listeners.add(f); const off = subscribe(f); return () => { listeners.delete(f); off(); }; }, current);
/** Keep this list, or none. If it can't be written only the ticks are at risk, so nothing is said. */
export function setPick(l: PickList | null) {
  current();
  list = l;
  tell();
  void (l ? idb.set('meta', PICK, l) : idb.del('meta', [PICK])).catch(() => {});
}
