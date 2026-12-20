// Turning cards into a pick list.
import { useMemo, useState } from 'react';
import { picksFor, picksOf, stops, type Pick, type PickList } from '../core/picks.ts';
import { setPick, usePick } from '../store/pick.ts';
import { useData } from '../store/store.ts';
import type { Deck, Entry } from '../store/types.ts';
import { NO_BINDER, useDB } from './app-context.ts';
import { Button, plural, Segmented, Sheet } from './parts.tsx';
import { go } from './router.ts';

const sum = (l: { qty: number }[]) => l.reduce((n, p) => n + p.qty, 0);
export const progress = (l: PickList) => `${sum(l.picks.filter((p) => p.found))} of ${sum(l.picks)} found`;

/** @param from a deck, or the stacks to fetch from */
export function PickSheet({ title, from, onClose }: { title: string; from: Deck | Entry[]; onClose: () => void }) {
  const db = useDB(), data = useData(), now = usePick();
  const [each, setEach] = useState(false);
  const nameOf = (x: { oid: string; name?: string }) => (db.card(x.oid)?.name ?? x.name ?? 'Unknown card').split(' // ')[0];
  const made = useMemo((): { picks: Pick[]; short: PickList['short'] } => (Array.isArray(from) ? { picks: picksOf(from, data.binders, nameOf, each), short: [] } : picksFor(from.cards, data.entries, data.binders, nameOf)), [from, data, each]);
  const where = stops(made.picks, data.entries, data.binders, NO_BINDER).stops, dupes = Array.isArray(from) && new Set(from.map((e) => e.oid)).size < sum(from);
  const loose = sum(where.flatMap((s) => s.rows.filter((r) => !r.entry.place).map((r) => r.pick)));
  return (
    <Sheet title="Make a pick list" onClose={onClose} footer={<Button kind="main" wide disabled={!made.picks.length} onClick={() => { setPick({ v: 1, title: title[0].toUpperCase() + title.slice(1), made: Date.now(), ...made }); go('pick'); }}>Make the list</Button>}>
      <p>{made.picks.length ? <>{plural(sum(made.picks), 'card')} from {title}, in the order you’d reach {sum(made.picks) === 1 ? 'it' : 'them'}: {where.map((s) => (s.binder ? s.title : 'cards that aren’t in a binder')).join(', then ')}.</> : 'You don’t have any of these cards yet, so there’s nothing to fetch.'}</p>
      {dupes && <Segmented label="How many" value={each ? 'one' : 'all'} onChange={(v) => setEach(v === 'one')} options={[['all', 'Every copy'], ['one', 'One of each card']]} />}
      {loose > 0 && <p className="hint">{plural(loose, 'card')} {loose === 1 ? 'has' : 'have'} no page or pocket yet, so {loose === 1 ? 'it comes' : 'they come'} after the ones that do.</p>}
      {made.short.length > 0 && <p className="hint">{plural(sum(made.short), 'card')} {sum(made.short) === 1 ? 'isn’t' : 'aren’t'} in your collection. The list names {sum(made.short) === 1 ? 'it' : 'them'} too.</p>}
      {now && <p className="problem">This replaces the list for {now.title}, with {progress(now)}.</p>}
      <p className="hint">Ticking cards off doesn’t change your collection.</p>
    </Sheet>
  );
}
