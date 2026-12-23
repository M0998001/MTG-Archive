import { useEffect, useState } from 'react';
import { ComboDB, type RawCombos } from '../core/combos.ts';
import { loadExtra } from '../core/extras.ts';
import { useApp } from './app-context.ts';

let book: { file: string; db: ComboDB } | undefined;
/** The combo list, or what's wrong with getting it. */
export function useCombos(wanted = true): { combos?: ComboDB; failed: boolean; retry: () => void } {
  const { db, meta } = useApp();
  const [tries, setTries] = useState(0);
  const [got, setGot] = useState(() => (book?.file === meta.files.cards.file ? book!.db : undefined));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (got || !wanted) return;
    let gone = false;
    setFailed(false);
    void loadExtra<RawCombos>('combos', meta).then(({ data }) => {
      if (data) book = { file: meta.files.cards.file, db: new ComboDB(data, db) };
      if (!gone) { if (data) setGot(book!.db); else setFailed(true); }
    });
    return () => { gone = true; };
  }, [db, meta, got, tries, wanted]);
  return { combos: got, failed, retry: () => setTries((n) => n + 1) };
}
