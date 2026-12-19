import { createContext, useContext, useMemo } from 'react';
import type { CardDB } from '../core/cards.ts';
import type { Meta } from '../core/loader.ts';
import type { QueryEnv } from '../core/query.ts';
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
    return { db, owned: d.owned, ownedPrints: d.ownedPrints, inDecks: d.inDecks, binderName: (id) => (id ? names.get(id) ?? NO_BINDER : NO_BINDER) };
  }, [db, d]);
}

export const BINDER_COLORS: [string, string][] = [
  ['#c2452d', 'Red'], ['#d98324', 'Orange'], ['#d9b02c', 'Yellow'], ['#4f8f3a', 'Green'],
  ['#23858a', 'Teal'], ['#2f68b4', 'Blue'], ['#75519c', 'Purple'], ['#5b6470', 'Gray'],
];
