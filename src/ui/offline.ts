// What will still work with no connection, checked rather than assumed.
import { idb } from '../store/idb.ts';

declare const __READER__: string;
export interface Offline { app: boolean; cards: boolean; scanner: boolean }
export async function checkOffline(): Promise<Offline> {
  const has = async (name: RegExp, wanted: RegExp[]) => {
    try {
      for (const n of await caches.keys()) if (name.test(n)) { const urls = (await (await caches.open(n)).keys()).map((r) => r.url); if (wanted.every((w) => urls.some((u) => w.test(u)))) return true; }
    } catch { /* no cache storage, such as in Private Browsing */ }
    return false;
  };
  const [app, stored, scanner] = await Promise.all([
    navigator.serviceWorker?.controller ? has(/^shell-/, [/\/$/, /app-[^/]+\.js$/, /style-[^/]+\.css$/]) : Promise.resolve(false),
    idb.keys('files').then((k) => k.includes('carddb')).catch(() => false),
    has(new RegExp(`^reader-${__READER__.replace(/\./g, '\\.')}$`), [/tesseract\.min\.js$/, /worker\.min\.js$/, /\/core\//, /traineddata/]),
  ]);
  return { app, cards: stored, scanner };
}
