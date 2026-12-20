import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { useWide } from '../ui/wide.ts';
import { placeText } from '../core/places.ts';
import { printOf } from '../core/resolve.ts';
import { stops, type PickList } from '../core/picks.ts';
import { tagNames } from '../core/tags.ts';
import { setPick, usePick } from '../store/pick.ts';
import { moveCopies, useData } from '../store/store.ts';
import type { Entry } from '../store/types.ts';
import { NO_BINDER, useDB } from '../ui/app-context.ts';
import { BinderSelect, CardRow, entryLine, PrintLine } from '../ui/cards-ui.tsx';
import { Icon } from '../ui/icons.tsx';
import { LocateSheet } from '../ui/locate.tsx';
import { Button, copyText, cx, Empty, Header, IconButton, plural, say, Sheet } from '../ui/parts.tsx';
import { progress } from '../ui/pick.tsx';
import { go } from '../ui/router.ts';

export function PickPage() {
  const list = usePick();
  if (!list) return <><Header title="Pick list" backTo="" /><main><Empty title="No pick list" action={<Button onClick={() => go('')}>Go to your collection</Button>}>Select cards in a binder, search your collection or open a deck’s options, then choose Pick list. It shows where each card is, in the order of your shelf.</Empty></main></>;
  return <Picking list={list} />;
}

const STEP = 60;
function Picking({ list }: { list: PickList }) {
  const db = useDB(), { entries, binders, tags } = useData();
  const [locating, setLocating] = useState<Entry>();
  const [moving, setMoving] = useState(false);
  // Ticking a card changes neither which cards are on the list nor where they are, so the order is only worked out again when those do.
  const order = useMemo(() => stops(list.picks, entries, binders, NO_BINDER), [list.made, list.picks.length, entries, binders]), now = useMemo(() => new Map(list.picks.map((p) => [p.id, p])), [list]);
  const gone = order.gone, at = useMemo(() => order.stops.map((s) => ({ ...s, rows: s.rows.map((r) => ({ ...r, pick: now.get(r.pick.id) ?? r.pick })) })), [order, now]);
  // A long list is drawn a screenful or two at a time, as it's walked through.
  const [drawn, setDrawn] = useState(STEP), total = order.stops.reduce((k, s) => k + s.rows.length, 0), end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (drawn >= total) return;
    const o = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setDrawn((k) => k + STEP); }, { rootMargin: '1200px' });
    o.observe(end.current!); return () => o.disconnect();
  }, [drawn, total]);
  const wide = useWide() > 0, [printing, setPrinting] = useState(false);
  // Printing from the browser's own menu needs the whole list too, not only the part on screen.
  useEffect(() => {
    const ready = () => flushSync(() => setPrinting(true)), done = () => setPrinting(false);
    addEventListener('beforeprint', ready); addEventListener('afterprint', done);
    return () => { removeEventListener('beforeprint', ready); removeEventListener('afterprint', done); };
  }, []);
  useEffect(() => { if (!printing) return; const t = setTimeout(() => { if (wide && !matchMedia('print').matches) print(); }, 50); return () => clearTimeout(t); }, [printing]);
  let before = 0;
  const rows = at.flatMap((s) => s.rows), found = rows.filter((r) => r.pick.found), n = (l: typeof rows) => l.reduce((k, r) => k + Math.min(r.pick.qty, r.entry.qty), 0);
  const toggle = (id: string) => setPick({ ...list, picks: list.picks.map((p) => { if (p.id !== id) return p; const { found: was, ...rest } = p; return was ? rest : { ...rest, found: true }; }) });
  const finish = () => { setPick(null); go('', { replace: true }); say('Pick list finished. Your cards are unchanged', 'Undo', () => { setPick(list); go('pick'); }); };
  const text = () => [...at.flatMap((s) => [`${s.title}${s.binder?.shelf ? ` (${s.binder.shelf})` : ''}`, ...s.rows.map((r) => `${r.pick.found ? '[x]' : '[ ]'} ${r.pick.qty} ${r.pick.name}${r.entry.place ? `, ${placeText(r.entry.place).replace(' · ', ', ').toLowerCase()}` : ''}`), '']), ...(list.short.length ? ['Not in my collection', ...list.short.map((s) => `${s.qty} ${s.name}`)] : [])].join('\n').trim();
  const done = list.picks.filter((p) => p.found).reduce((k, p) => k + p.qty, 0), all = list.picks.reduce((k, p) => k + p.qty, 0);
  return (
    <>
      <Header title="Pick list" sub={list.title} backTo="" actions={<>{wide && <IconButton icon="print" label="Print the list" onClick={() => setPrinting(true)} />}<IconButton icon="list" label="Copy the list as text" onClick={() => void copyText(text(), 'List copied')} /></>} />
      <main>
        <div className="pick-progress"><p role="status"><b>{progress(list)}</b></p><span className="bar-track"><span className="bar" style={{ width: `${all ? (done / all) * 100 : 0}%`, minWidth: 0 }} /></span></div>
        {at.map((s) => { const from = before; before += s.rows.length; return from >= drawn ? null : (
          <section key={s.key}>
            <div className="pick-stop"><h2>{s.title}</h2>{s.binder?.shelf && <p>{s.binder.shelf}</p>}</div>
            {s.rows.slice(0, drawn - from).map(({ pick, entry: e }) => {
              const p = printOf(db, e), more = [entryLine(e), ...tagNames(e, tags)].filter(Boolean).join(', '), short = pick.qty > e.qty;
              const where = e.place ? placeText(e.place) : e.binder ? (s.binder?.box ? 'No divider chosen' : 'No pocket chosen') : 'No place chosen';
              return p ? <div key={e.id} className={cx('pick', pick.found && 'pick-found')}><CardRow card={p.card} print={p} selected={!!pick.found} onClick={() => toggle(e.id)}
                sub={<><span className={e.place ? 'row-where' : undefined}>{where}</span><PrintLine print={p} />{more && <span>{more}</span>}{short && <span className="check-me">Only {e.qty} here now</span>}</>}
                end={<span className="row-ends"><span className="qty">{pick.qty}×</span><IconButton icon="pin" label={`Show where ${pick.name} is`} onClick={() => setLocating(e)} /><span className="tick" aria-hidden="true">{pick.found && <Icon name="check" size={18} />}</span></span>} /></div>
                : <label key={e.id} className="check"><input type="checkbox" checked={!!pick.found} onChange={() => toggle(e.id)} /><span>{pick.qty} {pick.name}<small>{where}</small></span></label>;
            })}
          </section>
        ); })}
        {drawn < total && <div ref={end} className="hint">{(total - drawn).toLocaleString()} more below</div>}
        {gone.length > 0 && <section><h2>Moved or removed since</h2><p className="hint">These were put somewhere else, or taken out of your collection, after you made the list.</p><ul className="change-lines">{gone.map((p) => <li key={p.id}>{p.qty} {p.name}</li>)}</ul></section>}
        {list.short.length > 0 && <section><h2>Not in your collection</h2><ul className="change-lines">{list.short.map((x) => <li key={x.name}>{x.qty} {x.name}</li>)}</ul></section>}
        <section>
          <p className="hint">Ticking cards off doesn’t change your collection. If you’re keeping them somewhere new, move them here too.</p>
          <div className="action-row"><Button disabled={!found.length} onClick={() => setMoving(true)}>Move the ticked cards</Button><Button kind="main" onClick={finish}>Finish</Button></div>
        </section>
      </main>
      {printing && createPortal(<PaperList list={list} at={at} />, document.body)}
      {locating && <LocateSheet entry={locating} onClose={() => setLocating(undefined)} />}
      {moving && <MoveFound list={list} found={found.map((r) => ({ id: r.entry.id, copies: Math.min(r.pick.qty, r.entry.qty), from: r.entry.binder }))} total={n(found)} onClose={() => setMoving(false)} />}
    </>
  );
}

/** The whole list for paper: no pictures, a box to tick, and the stops in the order of the shelf. */
function PaperList({ list, at }: { list: PickList; at: ReturnType<typeof stops>['stops'] }) {
  const db = useDB(), { tags } = useData();
  return (
    <div className="paper">
      <h1>{list.title}</h1><p>{progress(list)}. {new Date().toLocaleDateString(undefined, { dateStyle: 'long' })}</p>
      {at.map((s) => (
        <table key={s.key}>
          <thead><tr><th colSpan={4}>{s.title}{s.binder?.shelf && `, ${s.binder.shelf}`}</th></tr></thead>
          <tbody>{s.rows.map(({ pick, entry: e }) => { const p = printOf(db, e); return (
            <tr key={e.id}><td className="paper-box">{pick.found ? '☑' : '☐'}</td><td>{pick.qty}</td><td><b>{pick.name}</b> {[p && `${p.set.code.toUpperCase()} #${p.number}`, entryLine(e), ...tagNames(e, tags)].filter(Boolean).join(', ')}</td><td>{e.place ? placeText(e.place) : ''}</td></tr>
          ); })}</tbody>
        </table>
      ))}
      {list.short.length > 0 && <><h2>Not in your collection</h2><ul>{list.short.map((x) => <li key={x.name}>{x.qty} {x.name}</li>)}</ul></>}
    </div>
  );
}

function MoveFound({ list, found, total, onClose }: { list: PickList; found: { id: string; copies: number; from: string | null }[]; total: number; onClose: () => void }) {
  const { binders } = useData();
  const [to, setTo] = useState<string | null>(null);
  const there = found.filter((f) => f.from === to).reduce((n, f) => n + f.copies, 0), n = total - there, name = to ? binders.find((b) => b.id === to)?.name ?? 'that binder' : 'no binder';
  const move = () => {
    const { copies, undo } = moveCopies(found, to), ids = new Set(found.filter((f) => f.from !== to).map((f) => f.id)), left = { ...list, picks: list.picks.filter((p) => !ids.has(p.id)) };
    setPick(left.picks.length ? left : null);
    if (!left.picks.length) go('', { replace: true });
    say(`Moved ${plural(copies, 'card')} to ${name}`, 'Undo', () => { undo(); setPick(list); });
    onClose();
  };
  return (
    <Sheet title="Move the ticked cards" onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button kind="main" wide disabled={!n} onClick={move}>{n ? `Move ${plural(n, 'card')}` : 'Already there'}</Button></>}>
      <BinderSelect value={to} onChange={setTo} />
      <p>{n ? `This moves ${plural(n, 'card')} to ${name} in the app. Any pocket ${n === 1 ? 'it leaves' : 'they leave'} is free for other cards.` : 'Choose a different binder to move them.'}{there > 0 && n > 0 && ` ${plural(there, 'card')} ${there === 1 ? 'is' : 'are'} there already.`}</p>
    </Sheet>
  );
}
