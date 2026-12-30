// Telling what changed on this device from what changed elsewhere, for the things that follow an account without being cards.
/** The same words for the same thing, whatever order its parts are in. The cloud gives them back in an order of its own. */
export function canon(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map((y) => canon(y ?? null)).join()}]`;
  if (x && typeof x === 'object') return `{${Object.keys(x).sort().filter((k) => (x as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canon((x as Record<string, unknown>)[k])}`).join()}}`;
  return JSON.stringify(x) ?? 'null';
}
/** Short enough to keep for thousands of things. */
export function mark(x: unknown): string {
  const s = canon(x); let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${(b >>> 0).toString(36)}${(a >>> 0).toString(36)}${s.length.toString(36)}`;
}
export type Sort = 'scan' | 'pick' | 'version' | 'pref';
export interface Thing { kind: Sort; id: string; data: unknown }
/** What the cloud last said about one thing: its version, and what it held, or that it was gone. */
export interface Known { r: number; h?: string; /** How many copies, for a scan. */ q?: number }
export interface Change { kind: Sort; id: string; data?: unknown; gone?: boolean; how?: 'added'; rev: number }
export interface Row { kind: Sort; id: string; data: unknown; gone: boolean; how?: string | null; here?: boolean; rev: number }
export const keyOf = (x: { kind: string; id: string }) => `${x.kind}:${x.id}`;
export const copies = (x: unknown) => { const n = Number((x as { qty?: unknown } | null)?.qty); return n > 0 ? n : 0; };

/** @param read the kinds that could be read. One that couldn't isn't taken for being empty. */
export function changes(now: Thing[], known: Record<string, Known>, read: Set<Sort>, added: Set<string>): Change[] {
  const here = new Set(now.map(keyOf)), out: Change[] = [];
  for (const x of now) { const k = known[keyOf(x)]; if (!k || k.h !== mark(x.data)) out.push({ ...x, rev: k?.r ?? 0 }); }
  for (const [key, k] of Object.entries(known)) {
    const kind = key.slice(0, key.indexOf(':')) as Sort, id = key.slice(kind.length + 1);
    if (k.h !== undefined && !here.has(key) && read.has(kind)) out.push({ kind, id, gone: true, ...(kind === 'scan' && added.has(id) ? { how: 'added' as const } : {}), rev: k.r });
  }
  return out;
}

export interface Settled { known: Record<string, Known>; /** What to put on this device, or take off it. */ put: Thing[]; drop: { kind: Sort; id: string }[]; /** Copies read here since, of a scan that was dealt with elsewhere. They're still to be added. */ more: { from: Thing; qty: number }[]; /** Copies added to the collection on two devices. */ twice: number }
/**
 * @param sent what this device just sent, so it's known what the answer is about
 * @param before what was here when it was sent. Anything changed since is left alone, and goes next time.
 */
export function settle(rows: Row[], sent: Change[], before: Thing[], now: Thing[], was: Record<string, Known>): Settled {
  const out: Settled = { known: { ...was }, put: [], drop: [], more: [], twice: 0 }, then = new Map(before.map((x) => [keyOf(x), x])), here = new Map(now.map((x) => [keyOf(x), x])), mine = new Map(sent.map((x) => [keyOf(x), x]));
  for (const row of [...rows].sort((a, b) => a.rev - b.rev)) {
    const key = keyOf(row), x = here.get(key), old = then.get(key), k = was[key], asked = mine.get(key);
    if ((out.known[key]?.r ?? -1) > row.rev) continue;
    out.known[key] = row.gone ? { r: row.rev } : { r: row.rev, h: mark(row.data), ...(row.kind === 'scan' ? { q: copies(row.data) } : {}) };
    if (asked?.gone && asked.how === 'added' && row.gone && row.how === 'added' && row.here === false) out.twice += k?.q ?? 0;
    // Changed again while this was under way.
    if ((x && mark(x.data)) !== (old && mark(old.data))) continue;
    if (row.gone) {
      if (!x) continue;
      out.drop.push(row);
      if (row.kind === 'scan' && k && copies(x.data) > (k.q ?? 0)) out.more.push({ from: x, qty: copies(x.data) - (k.q ?? 0) });
    } else if (!x || mark(x.data) !== mark(row.data)) out.put.push({ kind: row.kind, id: row.id, data: row.data });
  }
  return out;
}
