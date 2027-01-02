// Downloads the card database once, keeps it on the device, and checks for a newer one.
import { CardDB } from './cards.ts';
import { idb } from '../store/idb.ts';

interface Meta { schema: number; updated: string; counts: { cards: number; prints: number; sets: number }; files: Record<'cards' | 'prints', { file: string; bytes: number }>;
  /** Files for some screens only. See extras.ts. */
  combos?: { file: string; bytes: number }; precons?: { file: string; bytes: number }; prices?: { file: string; bytes: number; taken: string } }
export interface LoadedDB { db: CardDB; meta: Meta }

const SCHEMA = 1;

async function unpack(buf: ArrayBuffer): Promise<any> {
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}

async function download(meta: Meta, progress: (done: number, total: number) => void): Promise<Record<'cards' | 'prints', ArrayBuffer>> {
  const total = meta.files.cards.bytes + meta.files.prints.bytes;
  let done = 0;
  const get = async (f: { file: string; bytes: number }) => {
    const res = await fetch(`data/${f.file}`);
    if (!res.ok || !res.body) throw new Error(`The card database could not be downloaded (${res.status}).`);
    const parts: Uint8Array<ArrayBuffer>[] = [];
    const reader = res.body.getReader();
    for (;;) {
      const { value, done: end } = await reader.read();
      if (end) break;
      parts.push(value as Uint8Array<ArrayBuffer>);
      done += value.length;
      progress(Math.min(done, total), total);
    }
    const buf = await new Blob(parts).arrayBuffer();
    if (buf.byteLength !== f.bytes) throw new Error('The card database download was cut short. Try again.');
    return buf;
  };
  const [cards, prints] = await Promise.all([get(meta.files.cards), get(meta.files.prints)]);
  return { cards, prints };
}

async function fetchMeta(): Promise<Meta> {
  const res = await fetch('data/meta.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error('The card database could not be reached.');
  return res.json();
}
async function keep(meta: Meta, files: Record<'cards' | 'prints', ArrayBuffer>) {
  await idb.set('files', 'carddb', { meta, ...files });
}

/** Try again to keep the card database on this device. Throws if it still can't be stored. */
export async function storeCards(): Promise<void> {
  const meta = await fetchMeta();
  await keep(meta, await download(meta, () => {}));
}

export async function loadCards(progress: (done: number, total: number) => void): Promise<LoadedDB> {
  const saved = await idb.get<{ meta: Meta; cards: ArrayBuffer; prints: ArrayBuffer }>('files', 'carddb').catch(() => undefined);
  if (saved && saved.meta.schema === SCHEMA) {
    try {
      const [c, p] = await Promise.all([unpack(saved.cards), unpack(saved.prints)]);
      return { db: new CardDB(c, p), meta: saved.meta };
    } catch { /* damaged copy: download it again */ }
  }
  const meta = await fetchMeta();
  const files = await download(meta, progress);
  const [c, p] = await Promise.all([unpack(files.cards), unpack(files.prints)]);
  await keep(meta, files).catch(() => { /* no room to keep it: it will download again next time */ });
  return { db: new CardDB(c, p), meta };
}

/** @returns true when a newer database was downloaded and will be used after a reload. */
export async function updateCards(current: Meta): Promise<boolean> {
  const meta = await fetchMeta();
  if (meta.schema !== SCHEMA || (meta.files.cards.file === current.files.cards.file && meta.files.prints.file === current.files.prints.file)) return false;
  await keep(meta, await download(meta, () => {}));
  return true;
}
export type { Meta };
