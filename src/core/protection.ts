// Where the user's cards are safe, and since when. Being saved on this phone, being in the account, and having a checked file are three different things.
export interface Facts {
  /** Changes that aren't safely on this device. */
  problem?: 'load' | 'save'; full?: boolean;
  configured: boolean; signedIn: boolean; sync: 'off' | 'idle' | 'syncing' | 'waiting' | 'offline' | 'error';
  /** Changes the account hasn't confirmed. */
  pending: number;
  lastSync?: number; lastTry?: number;
  /** When a backup file was made, and when one was last checked to match exactly. */
  made?: number; checked?: number;
  /** Things changed since that check. */
  since: number;
}
export interface Line { ok: boolean; text: string; /** Not there, or behind, but nothing to worry about, because the account has everything. */ fine?: boolean }
export interface Protection { /** For a small space. */ short: string; here: Line; account: Line | null; file: Line }

const many = (n: number, one: string) => `${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`;
/** @param ago says how long ago a moment was */
export function protection(f: Facts, ago: (t: number) => string): Protection {
  const here: Line = f.problem ? { ok: false, text: f.full ? 'Your latest changes aren’t saved. This device is out of storage.' : 'Your latest changes aren’t saved on this device yet.' } : { ok: true, text: 'Everything is saved on this device.' };
  const was = f.lastSync ? `The last complete sync was ${ago(f.lastSync)}.` : 'Nothing has synced yet.', tried = f.lastTry && f.lastTry > (f.lastSync ?? 0) ? ` Last tried ${ago(f.lastTry)}.` : '';
  const left = f.pending ? `${many(f.pending, 'change')} still to send. ` : '';
  const account: Line | null = !f.configured || !f.signedIn ? null
    : f.sync === 'error' ? { ok: false, text: `The last sync didn’t go through. ${left}${was}${tried}` }
    : f.sync === 'offline' ? { ok: !f.pending, text: `Offline. ${left}${was}${tried}` }
    : f.pending ? { ok: false, text: `${left}${was}${tried}` }
    : f.lastSync ? { ok: true, text: `Everything here is in your account. ${was}` } : { ok: false, text: `${was}${tried}` };
  const file: Line = f.checked ? { ok: f.since === 0, text: `A backup file matched exactly ${ago(f.checked)}. ${f.since ? `${many(f.since, 'thing')} ${f.since === 1 ? 'has' : 'have'} changed since.` : 'Nothing has changed since.'}${f.made && f.made > f.checked ? ` A newer file was made ${ago(f.made)}, and hasn’t been checked.` : ''}` }
    : f.made ? { ok: false, text: `A backup file was made ${ago(f.made)}, but hasn’t been checked.` } : { ok: false, text: 'No backup file yet.' };
  if (!file.ok && account?.ok) { file.fine = true; if (!f.made) file.text = 'No backup file. Your account already keeps a copy, so this is only an extra.'; }
  return { here, account, file, short: `${here.ok ? 'Saved here' : 'Not saved here yet'}${!account ? '' : account.ok ? ', and in your account' : f.pending || f.sync !== 'idle' ? ', sync pending' : ''}` };
}

export const ago = (t?: number) => { if (!t) return 'not yet'; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${many(m, 'minute')} ago` : m < 1440 ? `${many(Math.round(m / 60), 'hour')} ago` : new Date(t).toLocaleDateString(); };
/** Where syncing stands, in a few words. Looking for news every few seconds isn't worth mentioning. */
export const syncLine = (c: { sync: 'off' | 'idle' | 'syncing' | 'waiting' | 'offline' | 'error'; error?: string; lastSync?: number }, pending: number): string =>
  ({ off: '', idle: `Synced ${ago(c.lastSync)}`, syncing: c.lastSync && !pending ? `Synced ${ago(c.lastSync)}` : 'Syncing', waiting: `${many(pending, 'change')} still to send`, offline: 'Offline. Changes are saved here and will sync later.', error: c.error ?? 'Couldn’t sync' })[c.sync];
