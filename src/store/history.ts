// What has been changed on this device lately, so a change can be taken back after its message has gone.
// It's kept beside the cards and cleared with them. It is never synced or put in a backup, and it doesn't survive losing the phone.
import type { Deck, Item, Kind } from './types.ts';

export type Why = 'scan' | 'import' | 'undo' | 'restore' | 'replace';
/** One thing before and after a change. Null means it wasn't there. */
export interface Step { id: string; kind: Kind; before: Item | null; after: Item | null }
/** Everything that one action changed. */
export interface Op { id: string; at: number; why?: Why; steps: Step[];
  /** The change this one takes back. With `part`, it took back only some of it, such as the last of a run of taps on +. */
  undoes?: string; part?: true }

/** Changes that a later change, still in effect, took back whole. Newest first, so taking back a take-back brings the original back. */
export function cancelled(ops: Op[]): Set<string> {
  const out = new Set<string>();
  for (const o of [...ops].sort((a, b) => b.at - a.at)) if (o.undoes && !o.part && !out.has(o.id)) out.add(o.undoes);
  return out;
}
/** The change, still in effect, that took this one back. */
export const takenBack = (op: Op, ops: Op[]): Op | undefined => { const gone = cancelled(ops); return gone.has(op.id) ? ops.filter((o) => o.undoes === op.id && !o.part && !gone.has(o.id)).sort((a, b) => b.at - a.at)[0] : undefined; };

/** A deck as it was when the user gave that moment a name. */
export interface Version { name: string; at: number; deck: Deck }

export const OP = 'j:', VERSION = 'v:', RECEIPT = 'r:';
/** The pick list in use. */
export const PICK = 'pick';
/** Which decks' artwork is kept for use offline. */
export const ART = 'art';
/** What the cloud last said about whatever follows the account besides cards. */
export const EXTRAS = 'extras';
export const DAYS = 30;
/** In characters, for the whole history and for any one change. */
export const MOST = 16_000_000, MOST_OP = 8_000_000;
/** Keys sort by time, and carry the size so that old ones can be cleared without reading them. */
export const opKey = (op: Op, size: number) => `${OP}${String(op.at).padStart(14, '0')}:${size}:${op.id}`;

/** Which to let go of: anything older than 30 days, then the oldest until the rest fits. */
export function tooOld(keys: string[], now: number, most = MOST): string[] {
  let room = most;
  return [...keys].sort().reverse().filter((k) => {
    const [, at, size] = k.split(':');
    room -= Number(size);
    return Number(at) < now - DAYS * 86_400_000 || room < 0;
  });
}
