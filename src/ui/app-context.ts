import { createContext, useContext, useMemo } from 'react';
import type { CardDB } from '../core/cards.ts';
import type { Meta } from '../core/loader.ts';
import type { QueryEnv } from '../core/query.ts';
import { whereText } from '../core/places.ts';
import { useData } from '../store/store.ts';

export interface App { db: CardDB; meta: Meta }
export const AppContext = createContext<App>(null as never);
export const useApp = () => useContext(AppContext);
export const useDB = () => useContext(AppContext).db;

export const NO_BINDER = 'Not in a binder';
export function useEnv(): QueryEnv {
  const db = useDB();
  const d = useData();
  return useMemo(() => {
    const names = new Map(d.binders.map((b) => [b.id, b.name]));
    let places: Map<string, string> | undefined;
    const placeOf = (oid: string, print?: string) => {
      if (!places) {
        places = new Map();
        for (const e of d.entries) if (e.place && e.binder) for (const k of [e.oid, e.print]) if (!places.has(k)) places.set(k, whereText(names.get(e.binder) ?? '', e.place));
      }
      return places.get(print ?? oid);
    };
    return { db, placeOf, owned: d.owned, ownedPrints: d.ownedPrints, inDecks: d.inDecks, entries: d.entries, binders: d.binders, decks: d.decks, tags: d.tags, binderName: (id) => (id ? names.get(id) ?? NO_BINDER : NO_BINDER) };
  }, [db, d]);
}

export { BINDER_COLORS } from '../core/binders.ts';
