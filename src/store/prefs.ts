// Small choices. Most belong to the device they were made on. A few say how someone likes to work, and follow their account.
/** These follow an account. How pages are laid out doesn't, since what suits a phone rarely suits a desk. */
export const PREFS = ['build-basics', 'build-strict', 'suggest-from', 'replace-from', 'shelf'];
const at = (key: string) => `mtg-archive-pref-${key}`, listeners = new Set<(key: string, own: boolean) => void>();
export const readPref = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(at(key)) ?? 'null') ?? undefined; } catch { return undefined; } };
const write = (key: string, v: unknown, own: boolean) => { try { localStorage.setItem(at(key), JSON.stringify(v)); } catch { /* private mode */ } for (const l of listeners) l(key, own); };
/** Chosen on this device. */
export const choosePref = (key: string, v: unknown) => write(key, v, true);
/** It came with the account. */
export const writePref = (key: string, v: unknown) => { if (PREFS.includes(key) && ['string', 'boolean'].includes(typeof v)) write(key, v, false); };
export const onPref = (f: (key: string, own: boolean) => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const watchPrefs = (f: () => void) => onPref((key, own) => { if (own && PREFS.includes(key)) f(); });
