// Files only some screens need: known combos, prices and precons. Each is fetched the first time it's wanted, then kept on the device.
import { idb } from '../store/idb.ts';
import type { Meta } from './loader.ts';

type Kind = 'combos' | 'prices' | 'precons';
interface Kept { file: string; buf: ArrayBuffer; /** For prices: the printing list they line up with. */ prints?: string }
export interface Extra<T> { data?: T; /** Set when the newest couldn't be fetched, so this is an earlier copy or nothing. */ problem?: 'offline' | 'cards' }

const unpack = async (buf: ArrayBuffer) => new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).json();

/** @param current the card list in use. Prices only fit the list they were made for. */
export async function loadExtra<T>(kind: Kind, current: Meta): Promise<Extra<T>> {
  const kept = await idb.get<Kept>('files', kind).catch(() => undefined);
  const fits = (k?: Kept) => !!k && (kind !== 'prices' || k.prints === current.files.prints.file);
  const old = async (problem: Extra<T>['problem']): Promise<Extra<T>> => {
    try { return fits(kept) ? { data: await unpack(kept!.buf), problem } : { problem }; } catch { return { problem }; }
  };
  try {
    const meta = (await (await fetch('data/meta.json', { cache: 'no-cache' })).json()) as Meta, want = meta[kind];
    if (!want) return await old('offline');
    if (kind === 'prices' && meta.files.prints.file !== current.files.prints.file) return await old('cards');
    if (kept?.file === want.file && fits(kept)) return { data: await unpack(kept.buf) };
    const res = await fetch(`data/${want.file}`);
    const buf = await res.arrayBuffer();
    if (!res.ok || buf.byteLength !== want.bytes) return await old('offline');
    const data = await unpack(buf);
    await idb.set('files', kind, { file: want.file, buf, ...(kind === 'prices' ? { prints: meta.files.prints.file } : {}) } satisfies Kept).catch(() => { /* no room: it's fetched again next time */ });
    return { data };
  } catch { return old('offline'); }
}
