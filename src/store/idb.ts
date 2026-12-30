// A thin promise layer over IndexedDB.
import { ART, EXTRAS, OP, PICK, RECEIPT, VERSION } from './history.ts';

const NAME = 'mtg-archive';
const startingWith = (s: string) => IDBKeyRange.bound(s, `${s}\uffff`);
export type StoreName = 'items' | 'meta' | 'files';

let opening: Promise<IDBDatabase> | undefined;
function open(): Promise<IDBDatabase> {
  return (opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('items', { keyPath: 'id' });
      db.createObjectStore('meta');
      db.createObjectStore('files');
    };
    req.onsuccess = () => {
      // iOS can drop the connection while the app is in the background. Reopen next time.
      req.result.onclose = () => { opening = undefined; };
      req.result.onversionchange = () => { req.result.close(); opening = undefined; };
      resolve(req.result);
    };
    req.onerror = () => { opening = undefined; reject(req.error); };
  }));
}

async function run<T>(store: StoreName, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | void, retry = true): Promise<T> {
  const db = await open();
  let tx: IDBTransaction;
  try { tx = db.transaction(store, mode); }
  catch (e) {
    if (!retry) throw e;
    opening = undefined;
    return run(store, mode, f, false);
  }
  return new Promise((resolve, reject) => {
    const req = f(tx.objectStore(store));
    tx.oncomplete = () => resolve((req ? req.result : undefined) as T);
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}

async function both(f: (items: IDBObjectStore, meta: IDBObjectStore, fail: (e: unknown) => void) => void, mode: IDBTransactionMode, retry = true): Promise<void> {
  const db = await open();
  let tx: IDBTransaction;
  try { tx = db.transaction(['items', 'meta'], mode); }
  catch (e) {
    if (!retry) throw e;
    opening = undefined;
    return both(f, mode, false);
  }
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('That couldn’t be saved.'));
    f(tx.objectStore('items'), tx.objectStore('meta'), (e) => { reject(e); try { tx.abort(); } catch { /* already over */ } });
  });
}

export const idb = {
  get: <T>(s: StoreName, key: string) => run<T | undefined>(s, 'readonly', (o) => o.get(key) as IDBRequest<T | undefined>),
  all: <T>(s: StoreName) => run<T[]>(s, 'readonly', (o) => o.getAll() as IDBRequest<T[]>),
  keys: (s: StoreName) => run<IDBValidKey[]>(s, 'readonly', (o) => o.getAllKeys()),
  /** Every item, and the mark that says which clearing of the store they belong to, read together. */
  load: async <T>(): Promise<{ rows: T[]; mark: unknown }> => {
    let rows!: IDBRequest<T[]>, mark!: IDBRequest;
    await both((i, m) => { rows = i.getAll() as IDBRequest<T[]>; mark = m.get('store'); }, 'readonly');
    return { rows: rows.result, mark: mark.result };
  },
  /**
   * Read some items and write what `next` makes of them, as one step no other tab can get in between. `alsoMeta` is written in that step too.
   * @returns what was written, or null if another tab has cleared the store since `mark`.
   */
  update: async <T>(ids: string[], mark: unknown, next: (id: string, current: T | undefined) => T, alsoMeta: [string, unknown][] = []): Promise<T[] | null> => {
    const out: T[] = [];
    let cleared = false;
    await both((i, m, fail) => {
      const check = m.get('store');
      check.onsuccess = () => {
        if (check.result !== mark) { cleared = true; return; }
        // Null takes a setting out.
        try { for (const [k, v] of alsoMeta) if (v === null) m.delete(k); else m.put(v, k); } catch (e) { fail(e); return; }
        for (const id of ids) {
          const r = i.get(id);
          r.onsuccess = () => { try { const v = next(id, r.result as T | undefined); out.push(v); i.put(v); } catch (e) { fail(e); } };
        }
      };
    }, 'readwrite');
    return cleared ? null : out;
  },
  /** Remove every item, and these settings and the items' history with them. @returns the store's new mark. */
  clearItems: async (alsoMeta: string[] = []): Promise<string> => {
    const mark = crypto.randomUUID();
    await both((i, m) => { i.clear(); for (const k of [...alsoMeta, PICK, ART, EXTRAS]) m.delete(k); for (const p of [OP, VERSION, RECEIPT]) m.delete(startingWith(p)); m.put(mark, 'store'); }, 'readwrite');
    return mark;
  },
  /** Everything kept under keys that start this way, in order of key. */
  range: <T>(s: StoreName, start: string) => run<T[]>(s, 'readonly', (o) => o.getAll(startingWith(start)) as IDBRequest<T[]>),
  rangeKeys: (s: StoreName, start: string) => run<IDBValidKey[]>(s, 'readonly', (o) => o.getAllKeys(startingWith(start))) as Promise<string[]>,
  set: (s: StoreName, key: string, value: unknown) => run<unknown>(s, 'readwrite', (o) => { o.put(value, key); }),
  del: (s: StoreName, keys: string[]) => run<unknown>(s, 'readwrite', (o) => { for (const k of keys) o.delete(k); }),
  clear: (s: StoreName) => run<unknown>(s, 'readwrite', (o) => { o.clear(); }),
};
