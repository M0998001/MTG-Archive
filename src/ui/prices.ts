// Today's prices, fetched only by the screens that show them.
import { useCallback, useEffect, useState } from 'react';
import { loadExtra } from '../core/extras.ts';
import { Prices, type RawPrices } from '../core/prices.ts';
import { useApp } from './app-context.ts';
import { say } from './parts.tsx';

let held: Prices | undefined, heldFor = '';
type State = { prices?: Prices; problem?: 'offline' | 'cards'; busy: boolean };
/** @param wanted false until they're needed, so a screen that may never show one doesn't fetch them. */
export function usePrices(wanted = true): State & { refresh: (tell?: boolean) => void } {
  const { meta } = useApp(), file = meta.files.prints.file;
  const [s, setS] = useState<State>({ prices: heldFor === file ? held : undefined, busy: true });
  const refresh = useCallback((tell?: boolean) => {
    setS((x) => ({ ...x, busy: true }));
    const was = held?.taken.getTime();
    void loadExtra<RawPrices>('prices', meta).then(({ data, problem }) => {
      if (data) { held = new Prices(data); heldFor = file; }
      setS({ prices: data ? held : heldFor === file ? held : undefined, problem, busy: false });
      if (tell) say(problem === 'offline' ? 'Couldn’t check for newer prices. Are you online?' : data && held!.taken.getTime() !== was ? 'Prices updated' : 'These are the newest there are');
    });
  }, [meta, file]);
  useEffect(() => { if (wanted) refresh(); }, [refresh, wanted]);
  return { ...s, refresh };
}
