// Binders as a list, each with the latest cards put in it.
import { useMemo } from 'react';
import type { Binder, Entry } from '../store/types.ts';
import { printOf } from '../core/resolve.ts';
import { NO_BINDER, useDB } from './app-context.ts';
import { CardImage, plural } from './parts.tsx';

const NONE = 'none';
export function Dividers({ binders, entries, onOpen }: { binders: Binder[]; entries: Entry[]; onOpen: (id: string) => void }) {
  const db = useDB();
  const groups = useMemo(() => {
    const m = new Map<string, { qty: number; recent: Entry[] }>();
    for (const b of binders) m.set(b.id, { qty: 0, recent: [] });
    m.set(NONE, { qty: 0, recent: [] });
    for (const e of entries) { const g = m.get(e.binder ?? NONE) ?? m.get(NONE)!; g.qty += e.qty; g.recent.push(e); }
    for (const g of m.values()) g.recent = g.recent.sort((a, b) => b.added - a.added).slice(0, 6);
    return m;
  }, [binders, entries]);
  const loose = groups.get(NONE)!;
  const list = [...binders.map((b) => ({ id: b.id, name: b.name })), ...(loose.qty || !binders.length ? [{ id: NONE, name: NO_BINDER }] : [])];
  return (
    <div className="box">
      {list.map((b) => {
        const g = groups.get(b.id)!;
        return (
          <button type="button" key={b.id} className="divider" onClick={() => onOpen(b.id)}>
            <span className="divider-top"><b>{b.name}</b><span className="divider-count">{g.qty ? plural(g.qty, 'card') : 'Empty'}</span></span>
            <span className="divider-cards">{g.recent.map((e) => { const p = printOf(db, e); return p && <CardImage key={e.id} print={p} size="small" />; })}</span>
          </button>
        );
      })}
    </div>
  );
}
