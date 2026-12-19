// A thin promise layer over IndexedDB.
const NAME = 'mtg-archive';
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

export const idb = {
  get: <T>(s: StoreName, key: string) => run<T | undefined>(s, 'readonly', (o) => o.get(key) as IDBRequest<T | undefined>),
  all: <T>(s: StoreName) => run<T[]>(s, 'readonly', (o) => o.getAll() as IDBRequest<T[]>),
  keys: (s: StoreName) => run<IDBValidKey[]>(s, 'readonly', (o) => o.getAllKeys()),
  set: (s: StoreName, key: string, value: unknown) => run<unknown>(s, 'readwrite', (o) => { o.put(value, key); }),
  putAll: (s: StoreName, values: unknown[]) => run<unknown>(s, 'readwrite', (o) => { for (const v of values) o.put(v); }),
  del: (s: StoreName, keys: string[]) => run<unknown>(s, 'readwrite', (o) => { for (const k of keys) o.delete(k); }),
  clear: (s: StoreName) => run<unknown>(s, 'readwrite', (o) => { o.clear(); }),
};
