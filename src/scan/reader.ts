// Reads a card from a picture: name, then small print, then artwork if the printing is still unclear.
import { imageUrl, type CardDB, type Printing } from '../core/cards.ts';
import { likelyFirst, lookOf, readName, readPrinting } from './identify.ts';
import { cleanText, fingerprint, liftText, PRINT_H, PRINT_W, sharpness, similarity, toGray } from './image.ts';

interface Worker { recognize(img: unknown, opts?: unknown): Promise<{ data: { text: string; confidence: number } }>; setParameters(p: Record<string, string>): Promise<unknown>; terminate(): Promise<unknown> }

declare const __READER__: string;
const NOT_LOADED = 'The card reader could not be loaded. Check your connection, then try again.';
let workers: Promise<{ name: Worker; small: Worker }> | undefined;

/** The text reader is about 5 MB, so it is only loaded when the scanner first opens. It runs entirely on the phone. */
export function startReader(): Promise<{ name: Worker; small: Worker }> {
  return (workers ??= (async () => {
    const base = new URL(`vendor/${__READER__}/`, document.baseURI).href;
    if (!('Tesseract' in window)) {
      await new Promise<void>((resolve, reject) => {
        const s = document.createElement('script');
        s.src = `${base}tesseract.min.js`;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error(NOT_LOADED));
        document.head.append(s);
      });
    }
    const T = (window as any).Tesseract;
    const make = async (params: Record<string, string>): Promise<Worker> => {
      // If its language file can't be fetched, the library neither finishes nor fails. It only tells this handler.
      const w = await new Promise<Worker>((resolve, reject) => { const failed = () => reject(new Error(NOT_LOADED)); T.createWorker('eng', 1, { workerPath: `${base}worker.min.js`, corePath: `${base}core`, langPath: `${base}lang`, workerBlobURL: false, errorHandler: failed }).then(resolve, failed); });
      await w.setParameters(params);
      return w;
    };
    const [name, small] = await Promise.all([make({ tessedit_pageseg_mode: '6' }), make({ tessedit_pageseg_mode: '6' })]);
    return { name, small };
  })().catch((e) => { workers = undefined; throw e; }));
}
let idle: ReturnType<typeof setTimeout> | undefined;
/** The readers hold a lot of memory, so let them go a minute after the scanner closes. */
export const keepReader = () => clearTimeout(idle);
export const releaseReader = () => { clearTimeout(idle); idle = setTimeout(() => void stopReader(), 60_000); };
export async function stopReader() {
  const w = await workers?.catch(() => undefined);
  workers = undefined;
  await Promise.all([w?.name.terminate(), w?.small.terminate()]);
}

export interface Box { x: number; y: number; w: number; h: number }
type Source = HTMLVideoElement | HTMLCanvasElement | ImageBitmap;

function grab(src: Source, b: Box, w: number, h: number): ImageData {
  const c = document.createElement('canvas');
  c.width = Math.round(w); c.height = Math.round(h);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, b.x, b.y, b.w, b.h, 0, 0, c.width, c.height);
  return g.getImageData(0, 0, c.width, c.height);
}
/** A strip of the card, given as shares of its width and height, enlarged and cleaned for reading. */
type Prep = 'plain' | 'light' | 'dark';
function strip(src: Source, card: Box, x: number, y: number, w: number, h: number, outWidth: number, prep: Prep = 'plain') {
  const b = { x: card.x + card.w * x, y: card.y + card.h * y, w: card.w * w, h: card.h * h };
  const img = grab(src, b, outWidth, (outWidth * b.h) / b.w);
  const gray = toGray(img.data, img.width, img.height);
  const clean = prep === 'plain' ? cleanText(gray) : liftText(img.data, img.width, img.height, prep === 'light');
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const out = new ImageData(img.width, img.height);
  for (let i = 0; i < clean.data.length; i++) { out.data[i * 4] = out.data[i * 4 + 1] = out.data[i * 4 + 2] = clean.data[i]; out.data[i * 4 + 3] = 255; }
  c.getContext('2d')!.putImageData(out, 0, 0);
  return { canvas: c, sharp: sharpness(gray) };
}

const prints = new Map<string, Promise<Float32Array | null>>();
function pictureOf(p: Printing): Promise<Float32Array | null> {
  let f = prints.get(p.id);
  if (!f) {
    f = (async () => {
      try {
        const res = await fetch(imageUrl(p, 'small'), { mode: 'cors' });
        if (!res.ok) return null;
        const bmp = await createImageBitmap(await res.blob());
        const d = grab(bmp, { x: 0, y: 0, w: bmp.width, h: bmp.height }, PRINT_W, PRINT_H);
        bmp.close();
        return fingerprint(d.data);
      } catch { return null; }
    })();
    prints.set(p.id, f);
    // Try again next time if it didn't load, and don't let the list grow without end.
    void f.then((x) => { if (!x) prints.delete(p.id); else if (prints.size > 600) prints.delete(prints.keys().next().value!); });
  }
  return f;
}

/**
 * Compare the photo with pictures of the candidates: first one picture per artwork and frame, then the printings that share the winner's.
 * Basic lands have hundreds of artworks, so any that the small print hints at go first.
 */
async function byArtwork(src: Source, card: Box, list: Printing[], hints: Map<number, number>): Promise<{ print: Printing; sure: boolean } | null> {
  const mine = fingerprint(grab(src, card, PRINT_W, PRINT_H).data);
  const hint = (p: Printing) => hints.get(p.index) ?? 0;
  let missing = 0;
  const rank = async (pool: Printing[], weight: number) => {
    const out: { p: Printing; s: number }[] = [];
    const queue = [...pool];
    // A few at a time, to stay light on a phone's memory and connection.
    await Promise.all(Array.from({ length: 8 }, async () => {
      for (let p = queue.shift(); p; p = queue.shift()) {
        const f = await pictureOf(p);
        if (f) out.push({ p, s: similarity(mine, f) + weight * hint(p) }); else missing++;
      }
    }));
    return out.sort((a, b) => b.s - a.s);
  };
  const groups = new Map<string, Printing[]>();
  for (const p of list) { const k = lookOf(p); const g = groups.get(k); if (g) g.push(p); else groups.set(k, [p]); }
  const best = (g: Printing[]) => Math.max(...g.map(hint));
  const all = [...groups.values()].sort((a, b) => best(b) - best(a));
  const first = await rank(all.slice(0, 60).map((g) => g.find((p) => hint(p) === best(g))!), 0.01);
  if (!first.length || first[0].s < 0.35) return null;
  const clear = all.length <= 60 && (first.length === 1 || first[0].s - first[1].s > 0.05);
  const group = groups.get(lookOf(first[0].p))!;
  if (group.length === 1) return { print: group[0], sure: clear && !missing };
  const second = await rank([...group].sort((a, b) => hint(b) - hint(a)).slice(0, 30), 0.04);
  return { print: second[0].p, sure: clear && !missing && second.length > 1 && second[0].s - second[1].s > 0.05 };
}

export interface ReadResult { print: Printing; score: number; sure: boolean; printSure: boolean; text: string }
export type ReadProblem = 'blurry' | 'unreadable';
/** Read fine, but it isn't in the set the user chose. */
export interface Outside { outside: Printing }

/**
 * Ways of reading a name, best first. Modern cards print it in black on a plain bar, which the first handles.
 * Older ones print it in white on a textured frame, which needs the others. Measured on real cards in test/real.mjs.
 */
const PASSES: { prep: Prep; at: [number, number, number, number] }[] = [
  { prep: 'plain', at: [0.03, 0.025, 0.84, 0.1] },
  { prep: 'light', at: [0.05, 0.036, 0.8, 0.062] },
  { prep: 'light', at: [0.05, 0.03, 0.8, 0.08] },
  { prep: 'dark', at: [0.03, 0.025, 0.84, 0.1] },
];
// People usually scan cards of a kind together, so start with whatever worked last.
let lastPass = 0;

/** Look only at the name. Quick enough to run over and over on live video. */
export async function glance(db: CardDB, src: Source, card: Box): Promise<{ name: NonNullable<ReturnType<typeof readName>>; text: string } | ReadProblem> {
  const { name } = await startReader();
  let best: { name: NonNullable<ReturnType<typeof readName>>; text: string } | null = null;
  for (const i of [lastPass, ...PASSES.keys()].filter((x, k, l) => l.indexOf(x) === k)) {
    const { prep, at } = PASSES[i];
    const s = strip(src, card, ...at, 1000, prep);
    if (s.sharp < 3) return 'blurry';
    const { data } = await name.recognize(s.canvas);
    const found = readName(db, data.text);
    if (found && (!best || (found.sure && !best.name.sure) || (found.sure === best.name.sure && found.score > best.name.score))) best = { name: found, text: data.text };
    if (found?.sure) { lastPass = i; break; }
  }
  return best ?? 'unreadable';
}

/** @param lock a set code, when the user has said every card is from one set. */
export async function read(db: CardDB, src: Source, card: Box, known?: Awaited<ReturnType<typeof glance>>, lock?: string): Promise<ReadResult | ReadProblem | Outside> {
  const first = known ?? (await glance(db, src, card));
  if (typeof first === 'string') return first;
  const { small } = await startReader();
  const c = first.name.card;
  const bottom = strip(src, card, 0.02, 0.915, 0.6, 0.075, 1100);
  const { data } = await small.recognize(bottom.canvas);
  const narrowed = readPrinting(db, c, data.text, lock);
  if (narrowed.outside) return { outside: db.defaultPrinting(c) };
  let print = likelyFirst(db, c, narrowed.prints);
  let printSure = narrowed.certain;
  if (!printSure) {
    // A chosen set holds at every step.
    const pool = c.prints.map((i) => db.printing(i)).filter((p) => !lock || p.set.code === lock);
    const art = await byArtwork(src, card, pool, narrowed.hints);
    // The small print named a set, and the artwork is the one that set used: two independent signs.
    const agreed = art && narrowed.code ? narrowed.prints.filter((p) => p.art === art.print.art) : [];
    if (agreed.length === 1) { print = agreed[0]; printSure = true; }
    else if (art) { print = art.print; printSure = art.sure && !narrowed.code; }
  }
  return { print, score: first.name.score, sure: first.name.sure, printSure, text: `${first.text.trim()}\n${data.text.trim()}` };
}

/** A quick impression of what's in the frame, to tell when a card has been taken away. */
export const impression = (src: Source, b: Box) => fingerprint(grab(src, b, PRINT_W, PRINT_H).data);
export { similarity };

export const CARD_RATIO = 63 / 88;
/** The largest card-shaped box centered in a picture, for photos that were not lined up with the guide. */
export function centeredBox(w: number, h: number, fill = 1): Box {
  const bw = Math.min(w, h * CARD_RATIO) * fill, bh = bw / CARD_RATIO;
  return { x: (w - bw) / 2, y: (h - bh) / 2, w: bw, h: bh };
}
