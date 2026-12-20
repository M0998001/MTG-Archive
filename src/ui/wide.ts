// The layout for computers and tablets. It's the same app and the same pages, arranged side by side, and can be turned off in Settings.
import { createContext, useSyncExternalStore } from 'react';
import { setRoomy } from './router.ts';

// A phone on its side is wide enough, but not tall enough to be better off.
const FITS = matchMedia('(min-width: 800px) and (min-height: 480px)'), ROOMY = matchMedia('(min-width: 1120px) and (min-height: 480px)');
const KEY = 'mtg-archive-pref-wide', listeners = new Set<() => void>();
const wanted = () => { try { return localStorage.getItem(KEY) !== 'false'; } catch { return true; } };
/** 0: a phone. 1: a page with a card beside it, and a slim rail. 2: a full rail as well. */
export type Width = 0 | 1 | 2;
let now: Width = 0, broken = false;
/** Something went wrong around the page. Use the simple layout until the app is opened again. */
export function giveUpWide() { broken = true; look(); }
function look() {
  now = broken || !wanted() || !FITS.matches ? 0 : ROOMY.matches ? 2 : 1;
  document.documentElement.classList.toggle('wide', now > 0);
  document.documentElement.classList.toggle('wider', now > 1);
  setRoomy(now > 0);
  for (const l of listeners) l();
}
look();
for (const q of [FITS, ROOMY]) q.addEventListener('change', look);
export const useWide = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => now);
/** Whether this screen has room for it, whatever the setting says. */
export const useMediaFits = () => useSyncExternalStore((f) => { FITS.addEventListener('change', f); return () => FITS.removeEventListener('change', f); }, () => FITS.matches);
export const wantsWide = wanted;
export function setWide(on: boolean) { try { localStorage.setItem(KEY, String(on)); } catch { /* private mode */ } broken = !on; look(); }

/** True for what's drawn in the column beside the page. */
export const Beside = createContext(false);
