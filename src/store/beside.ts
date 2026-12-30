// One thing kept on this device beside the cards, and wiped with them, such as a pick list. It isn't in backups, and only syncs where store/extras.ts says so.
import { useSyncExternalStore } from 'react';
import { idb } from './idb.ts';
import { getEpoch, saved, subscribe } from './store.ts';

export interface Beside<T> { get: () => T | null; set: (v: T | null) => void; use: () => T | null; /** Settles once the stored one has been read. False if it couldn't be, so nobody takes that for there being none. */ ready: () => Promise<boolean>; watch: (f: () => void) => void }
/** @param key one of the keys that wiping the cards also removes */
export function beside<T>(key: string, good: (v: T) => boolean): Beside<T> {
  let value: T | null = null, from = -1, touched = false, reading: Promise<boolean> = Promise.resolve(true);
  const listeners = new Set<() => void>();
  const tell = () => { for (const l of listeners) l(); };
  const get = (): T | null => {
    if (from !== getEpoch()) {
      const at = from = getEpoch();
      value = null;
      touched = false;
      // After a wipe, what's stored is only right once the wipe has finished. Until then it's still the last person's.
      reading = saved().catch(() => {}).then(() => idb.get<T>('meta', key)).then((v) => { if (from === at && !touched && v && good(v)) { value = v; tell(); } return true; }).catch(() => false);
    }
    return value;
  };
  return {
    get,
    /** If it can't be written it still works until the app closes, so nothing is said. */
    set: (v) => { get(); touched = true; value = v; tell(); const at = from; void saved().catch(() => {}).then(() => (from === at && at === getEpoch() ? (v ? idb.set('meta', key, v) : idb.del('meta', [key])) : undefined)).catch(() => {}); },
    use: () => useSyncExternalStore((f) => { listeners.add(f); const off = subscribe(f); return () => { listeners.delete(f); off(); }; }, get),
    watch: (f) => { listeners.add(f); },
    ready: () => { get(); return reading; },
  };
}
