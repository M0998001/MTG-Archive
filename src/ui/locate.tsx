// Where a card physically is, and moving it: pockets on a page, or dividers in a box.
import { useMemo, useState } from 'react';
import { ACROSS, cleanPlace, lastPage, nextFree, onPage, placeText, pocketsOf } from '../core/places.ts';
import { printOf } from '../core/resolve.ts';
import { same } from '../store/merge.ts';
import { placeEntry, sameSpot, useData } from '../store/store.ts';
import type { Binder, Entry, Place } from '../store/types.ts';
import { useDB } from './app-context.ts';
import { BinderSelect, CardRow, entryLine, GoneSheet, PrintLine } from './cards-ui.tsx';
import { Icon } from './icons.tsx';
import { Button, CardImage, Chip, cx, Field, IconButton, plural, say, Segmented, Sheet, useKept } from './parts.tsx';

const nameOf = (db: ReturnType<typeof useDB>, e: Entry) => (db.card(e.oid)?.name ?? e.name ?? 'Unknown card').split(' // ')[0];

function Pager({ page, onPage: set, side, onSide }: { page: number; onPage: (n: number) => void; side?: 'back'; onSide: (s?: 'back') => void }) {
  const [typing, setTyping] = useState<string>();
  return (
    <div className="pager">
      <IconButton icon="back" label="Page before" disabled={page <= 1} onClick={() => set(page - 1)} />
      <label>Page <input inputMode="numeric" value={typing ?? String(page)} onChange={(e) => { const t = e.target.value.replace(/\D/g, '').slice(0, 3); setTyping(t); if (+t >= 1) set(+t); }} onBlur={() => setTyping(undefined)} /></label>
      <IconButton icon="chevron" label="Page after" disabled={page >= 999} onClick={() => set(page + 1)} />
      <Segmented label="Side of the page" value={side ?? 'front'} onChange={(s) => onSide(s === 'back' ? 'back' : undefined)} options={[['front', 'Front'], ['back', 'Back']]} />
    </div>
  );
}

function Pockets({ binder, held, on, was, onPick, dim, icon }: { binder: Binder; held: Map<number, Entry[]>; on?: number; was?: number; onPick: (n: number) => void; dim?: boolean; icon?: boolean }) {
  const db = useDB();
  const n = pocketsOf(binder);
  return (
    <div className="pockets" style={{ '--across': ACROSS[n] } as React.CSSProperties}>
      {Array.from({ length: n }, (_, i) => i + 1).map((k) => {
        const here = held.get(k) ?? [], print = here.length ? printOf(db, here[0]) : undefined, qty = here.reduce((x, e) => x + e.qty, 0);
        const what = here.length ? `holds ${here.map((e) => `${e.qty} ${nameOf(db, e)}`).join(', ')}` : 'empty';
        return (
          <button type="button" key={k} className={cx('pocket', dim && 'pocket-dim', k === on && 'pocket-on', k === was && k !== on && 'pocket-was', !!print && k !== on && 'pocket-full')} aria-pressed={on === undefined && !icon ? undefined : k === on} aria-label={`Pocket ${k}, ${k === on ? (was === on ? 'this card is here' : 'chosen') : what}`} onClick={() => onPick(k)}>
            {k === on ? <><Icon name="star" size={28} /><span>{was === on ? 'Here' : 'Move here'}</span></> : print ? <CardImage print={print} size="small" /> : here.length ? <span>{nameOf(db, here[0])}</span> : k === was ? <span>Here now</span> : null}
            <b aria-hidden="true">{k}</b>
            {k !== on && qty > 1 && <span className="pocket-n">{qty}×</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Shows where copies are. Choosing somewhere else turns it into a move. */
export function LocateSheet({ entry: opened, to, onClose }: { entry: Entry; to?: { binder: string; place: Place }; onClose: () => void }) {
  const { entries } = useData();
  const now = entries.find((e) => e.id === opened.id);
  /** The stack as this sheet last showed it. If it's put somewhere else meanwhile, the user looks again before choosing. */
  const [seen, setSeen] = useState(opened);
  if (!now) return <GoneSheet entry={seen} onClose={onClose} />;
  if (!sameSpot(seen, now)) return (
    <Sheet title="This has changed" onClose={onClose} footer={<><Button onClick={onClose}>Close</Button><Button kind="main" wide onClick={() => setSeen(now)}>See where it is</Button></>}>
      <p role="alert">Another tab or phone has moved or edited these copies since you opened this, so nothing was moved.</p>
    </Sheet>
  );
  return <Locate key={JSON.stringify([seen.binder, seen.place])} entry={now} to={seen === opened ? to : undefined} onClose={onClose} />;
}
function Locate({ entry, to, onClose }: { entry: Entry; to?: { binder: string; place: Place }; onClose: () => void }) {
  const db = useDB();
  const { entries, binders } = useData();
  const was = entry.place;
  const [binderId, setBinderId] = useState<string | null>(to?.binder ?? entry.binder);
  const binder = binders.find((b) => b.id === binderId);
  const [page, setPage] = useState(to?.place.page ?? was?.page ?? Math.max(1, lastPage(entries, to?.binder ?? entry.binder ?? '')));
  const [side, setSide] = useState(to ? to.place.side : was?.side);
  const [pocket, setPocket] = useState(to?.place.pocket ?? was?.pocket);
  const [divider, setDivider] = useState(was?.divider ?? '');
  const [just, setJust] = useState<'all' | 'one'>('all');
  const [share, setShare] = useState<number>();
  const print = printOf(db, entry);

  const place = binder ? cleanPlace(binder.box ? { divider } : { page, side, pocket }) : undefined;
  const home = binderId === entry.binder;
  const changed = !home || !same(place, was);
  const held = useMemo(() => (binder && !binder.box ? onPage(entries.filter((e) => e.id !== entry.id), binder.id, page, side) : new Map<number, Entry[]>()), [entries, binder, page, side, entry.id]);
  const others = changed && pocket ? held.get(pocket) ?? [] : [];
  const blocked = others.length > 0 && share !== pocket;
  const onThisPage = home && was?.page === page && was.side === side;
  const tooFar = !!binder && !binder.box && !!was?.pocket && home && was.pocket > pocketsOf(binder);
  const dividers = useMemo(() => [...new Set(entries.flatMap((e) => (e.binder === binderId && e.place?.divider ? [e.place.divider] : [])))].sort(), [entries, binderId]);
  const free = useMemo(() => (binder && !binder.box ? nextFree(entries.filter((e) => e.id !== entry.id), binder, { page, side }) : undefined), [entries, binder, page, side, entry.id]);
  const go = (next?: Place) => {
    const r = placeEntry(entry, just, binderId, next, share !== next?.pocket);
    if ('problem' in r && r.problem === 'taken') { say('Another card was just put in that pocket. Choose another one'); setPocket(undefined); return; }
    // The sheet above has already noticed, and says so.
    if ('problem' in r) return;
    const { undo, copies: n } = r;
    say(next ? `${n > 1 ? `${n} copies` : nameOf(db, entry)}: ${binder!.name}, ${placeText(next).replace(' · ', ', ').toLowerCase()}` : binderId === entry.binder ? 'Location cleared' : `Moved to ${binder?.name ?? 'no binder'}`, 'Undo', undo);
    onClose();
  };
  const look = (n: number) => { setPage(n); setPocket(home && was?.page === n && was.side === side ? was.pocket : undefined); };
  const flip = (s?: 'back') => { setSide(s); setPocket(home && was?.page === page && was.side === s ? was.pocket : undefined); };

  return (
    <Sheet title={nameOf(db, entry)} onClose={onClose} footer={
      changed && (place || !binder || !home) ? <><Button onClick={onClose}>Cancel</Button><Button kind="main" wide disabled={blocked} onClick={() => go(place)}>{place ? (was ? 'Move here' : 'Save this place') : `Move to ${binder?.name ?? 'no binder'}`}</Button></>
        : <>{was && <Button onClick={() => go(undefined)}>Clear location</Button>}<Button kind="main" wide onClick={onClose}>Done</Button></>}>
      <div className="where-line"><span>{print ? <PrintLine print={print} /> : entry.name}{(entry.qty > 1 || entryLine(entry)) && <span className="hint where-more">{[entry.qty > 1 && plural(entry.qty, 'copy', 'copies'), entryLine(entry)].filter(Boolean).join(', ')}</span>}</span>
        <span className="pill">{was ? placeText(was) : 'No place yet'}</span></div>
      <BinderSelect value={binderId} onChange={(b) => { setBinderId(b); setPocket(b === entry.binder ? was?.pocket : undefined); setPage(b === entry.binder && was?.page ? was.page : Math.max(1, lastPage(entries, b ?? ''))); setSide(b === entry.binder ? was?.side : undefined); setDivider(b === entry.binder ? was?.divider ?? '' : ''); }} />
      {!binder ? <p className="hint">{binders.length ? 'Choose a binder or box, then a pocket or divider in it.' : 'Make a binder on the Collection screen first, then come back to choose a pocket.'}</p> : binder.box ? (
        <>
          <Field label="Behind which divider" hint={dividers.length ? undefined : 'Use whatever is written on the divider in the box.'}>{(id) => <input id={id} value={divider} maxLength={40} placeholder="Red, A to F, Rares" onChange={(e) => setDivider(e.target.value)} />}</Field>
          {dividers.length > 0 && <div className="chips">{dividers.map((d) => <Chip key={d} on={d === divider} onClick={() => setDivider(d)}>{d}</Chip>)}</div>}
        </>
      ) : (
        <>
          <Pager page={page} onPage={look} side={side} onSide={flip} />
          <Pockets binder={binder} held={held} on={pocket} was={onThisPage ? was?.pocket : undefined} onPick={setPocket} dim icon />
          {free && <Button onClick={() => { setPage(free.page!); setSide(free.side); setPocket(free.pocket); }}>Next free: {placeText(free).replace(' · ', ', ').toLowerCase()}</Button>}
          {tooFar && <p className="problem">This was in pocket {was!.pocket}, but pages in {binder.name} now have {pocketsOf(binder)} pockets. Choose a new one.</p>}
          {others.length > 0 ? (
            <div className="notice" role="status"><p>Pocket {pocket} already holds {others.map((e) => `${e.qty} ${nameOf(db, e)}`).join(' and ')}.</p>
              {blocked && <div className="action-row"><Button onClick={() => setShare(pocket)}>Share this pocket</Button><Button onClick={() => setPocket(onThisPage ? was?.pocket : undefined)}>Choose another</Button></div>}</div>
          ) : <p className="hint">Count from the top left, across each row. Tap a pocket to {was ? 'move this card' : 'put this card there'}.</p>}
        </>
      )}
      {entry.qty > 1 && changed && (place || !home) && <Segmented label="How many to move" value={just} onChange={setJust} options={[['all', `All ${entry.qty} copies`], ['one', 'Just one copy']]} />}
    </Sheet>
  );
}

/** A binder page by page, the way it looks when it's open on the table. */
export function BinderPages({ binder, entries, onCard, onUnplaced }: { binder: Binder; entries: Entry[]; onCard: (e: Entry) => void; onUnplaced: () => void }) {
  const db = useDB();
  const [page, setPage] = useKept(`page-${binder.id}`, 1);
  const [side, setSide] = useKept<'back' | undefined>(`side-${binder.id}`, undefined);
  const [open, setOpen] = useState<number>();
  const [filling, setFilling] = useState(false);
  const [q, setQ] = useState('');
  const [placing, setPlacing] = useState<Entry>();
  const held = useMemo(() => onPage(entries, binder.id, page, side), [entries, binder.id, page, side]);
  const loose = useMemo(() => entries.filter((e) => !e.place).sort((a, b) => nameOf(db, a).localeCompare(nameOf(db, b))), [entries, db]);
  const left = loose.reduce((n, e) => n + e.qty, 0);
  const here = open ? held.get(open) ?? [] : [];
  const spot = { page, ...(side ? { side } : {}), pocket: open };
  const close = () => { setOpen(undefined); setFilling(false); setQ(''); };
  const t = q.trim().toLowerCase();
  const found = t ? loose.filter((e) => nameOf(db, e).toLowerCase().includes(t)) : loose;
  const choose = (e: Entry) => {
    if (e.qty > 1) { setPlacing(e); setFilling(false); return; }
    const r = placeEntry(e, 'all', binder.id, spot, !here.length);
    if ('problem' in r && r.problem === 'taken') { say('Another card was just put in that pocket'); setFilling(false); return; }
    if ('problem' in r) { say(`${nameOf(db, e)} was just moved or removed somewhere else`); return; }
    say(`${nameOf(db, e)}: page ${page}, pocket ${open}`, 'Undo', r.undo); close();
  };
  const row = (e: Entry, act: () => void) => { const p = printOf(db, e); return p ? <CardRow key={e.id} card={p.card} print={p} onClick={act} sub={<><PrintLine print={p} />{entryLine(e) && <span>{entryLine(e)}</span>}</>} end={<span className="qty">{e.qty}×</span>} /> : null; };
  return (
    <>
      <Pager page={page} onPage={setPage} side={side} onSide={setSide} />
      <Pockets binder={binder} held={held} onPick={(k) => { setOpen(k); setFilling(!held.get(k)); }} />
      {left > 0 ? <button type="button" className="loose" onClick={onUnplaced}><span>{plural(left, 'card')} without a pocket</span><span>Show<Icon name="chevron" size={18} /></span></button> : entries.length > 0 && <p className="ok"><Icon name="check" size={18} />Every card in this binder has a place.</p>}
      {open && !filling && !placing && (
        <Sheet title={`Page ${page}${side ? ' back' : ''}, pocket ${open}`} onClose={close}>
          {here.map((e) => row(e, () => { close(); onCard(e); }))}
          <Button icon="plus" onClick={() => setFilling(true)}>Put another card here</Button>
        </Sheet>
      )}
      {open && filling && (
        <Sheet title={`Fill pocket ${open}`} onClose={close}>
          {loose.length ? (
            <>
              <input type="search" aria-label="Find a card without a pocket" placeholder="Card name" value={q} onChange={(e) => setQ(e.target.value)} />
              <div>{found.slice(0, 80).map((e) => row(e, () => choose(e)))}{!found.length && <p className="hint">Nothing in {binder.name} without a pocket matches that.</p>}</div>
            </>
          ) : <p>Every card in {binder.name} already has a pocket. To move one, open it and choose a new pocket. To add cards, scan them or move them into this binder first.</p>}
        </Sheet>
      )}
      {placing && open && <LocateSheet entry={placing} to={{ binder: binder.id, place: spot }} onClose={() => { setPlacing(undefined); close(); }} />}
    </>
  );
}
