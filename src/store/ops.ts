import { useEffect, useState } from 'react';
import type { Op } from './history.ts';
import { listOps, useData } from './store.ts';

/** Everything kept in the history, read again whenever something changes. */
export function useOps() {
  const data = useData(), [ops, setOps] = useState<Op[]>();
  useEffect(() => { let on = true; const t = setTimeout(() => void listOps().then((l) => { if (on) setOps(l); }).catch(() => { if (on) setOps([]); }), ops ? 250 : 0); return () => { on = false; clearTimeout(t); }; }, [data]);
  return ops;
}
