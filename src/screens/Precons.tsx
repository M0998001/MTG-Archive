import { useEffect, useMemo, useState } from 'react';
import { loadExtra } from '../core/extras.ts';
import { asCopies, asDeck, faceOf, findPrecons, preconCards, preconList, type Precon, type RawPrecons } from '../core/precons.ts';
import { allocate } from '../core/allocate.ts';
import { addEntries, because, newId, save, useData, wantsText } from '../store/store.ts';
import { useApp, useDB } from '../ui/app-context.ts';
import { BinderSelect, CardRow } from '../ui/cards-ui.tsx';
import { Icon } from '../ui/icons.tsx';
import { Button, Empty, Header, plural, say, Segmented, Sheet, useKept } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';
import { deckArt } from './Decks.tsx';

let kept: { file: string; raw: RawPrecons; list: Precon[] } | undefined;
function usePrecons() {
  const { meta } = useApp(), file = meta.files.cards.file;
  const [got, setGot] = useState(() => (kept?.file === file ? kept : undefined)), [failed, setFailed] = useState(false), [tries, setTries] = useState(0);
  useEffect(() => {
    if (got) return;
    let gone = false;
    setFailed(false);
    void loadExtra<RawPrecons>('precons', meta).then(({ data }) => {
      if (data) kept = { file, raw: data, list: preconList(data) };
      if (!gone) { if (data) setGot(kept); else setFailed(true); }
    });
    return () => { gone = true; };
  }, [meta, file, got, tries]);
  return { got, failed, retry: () => setTries((n) => n + 1) };
}
const when = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
const STEP = 60;

export function PreconsPage() {
  const { got, failed, retry } = usePrecons(), { decks } = useData();
  const [q, setQ] = useKept('precons-q', ''), [kind, setKind] = useKept<'commander' | 'other'>('precons-kind', 'commander'), [most, setMost] = useKept('precons-most', STEP);
  const [open, setOpen] = useState<Precon>();
  const hits = useMemo(() => findPrecons(got?.list ?? [], q), [got, q]), isLead = (p: Precon) => p.format === 'commander', list = hits.filter((p) => isLead(p) === (kind === 'commander')), other = hits.length - list.length;
  const mine = useMemo(() => new Set(decks.map((d) => d.name)), [decks]), shown = list.slice(0, most), years = [...new Set(shown.map((p) => p.date.slice(0, 4)))];
  return (
    <>
      <Header title="Precons" backTo="decks"><Segmented label="Kind of deck" value={kind} onChange={(k) => { setKind(k); setMost(STEP); }} options={[['commander', 'Commander'], ['other', '60 cards and other']]} /></Header>
      <main>
        {!got ? (failed ? <Empty title="The list of precons couldn’t be fetched" action={<Button onClick={retry}>Try again</Button>}>It needs a connection the first time. After that it’s kept on this device.</Empty> : <p className="hint" role="status">Getting the list…</p>) : <>
          <input type="search" aria-label="Find a precon" placeholder="Name, commander, set or year" autoComplete="off" value={q} onChange={(e) => { setQ(e.target.value); setMost(STEP); }} />
          {years.map((y) => <section key={y}><h2>{y}</h2><div className="plain-list">{shown.filter((p) => p.date.startsWith(y)).map((p) => (
            <button type="button" key={p.at} className="build-row" onClick={() => setOpen(p)}><b>{p.name}</b>{mine.has(p.name) && <b className="ok"><Icon name="check" size={16} />Added</b>}<small>{[p.leads.join(' and '), p.kind !== 'Commander Deck' && p.kind, p.set].filter(Boolean).join('. ')}</small></button>
          ))}</div></section>)}
          {list.length > most && <Button wide onClick={() => setMost(most + STEP)}>Show more</Button>}
          {!list.length && <Empty title="No precon matches that" action={other > 0 ? <Button onClick={() => setKind(kind === 'commander' ? 'other' : 'commander')}>{`See ${plural(other, 'match', 'matches')} under ${kind === 'commander' ? '60 cards and other' : 'Commander'}`}</Button> : undefined}>Try part of its name, its commander or the set it came with.</Empty>}
          <p className="hint">Lists come from <a href="https://github.com/taw/magic-preconstructed-decks-data" target="_blank" rel="noreferrer">a public record of precons</a> and refresh every week.</p>
        </>}
      </main>
      {open && got && <PreconSheet key={open.at} precon={open} raw={got.raw} had={mine.has(open.name)} onClose={() => setOpen(undefined)} />}
    </>
  );
}

function PreconSheet({ precon: p, raw, had, onClose }: { precon: Precon; raw: RawPrecons; had: boolean; onClose: () => void }) {
  const db = useDB(), { entries, binders } = useData();
  const lines = useMemo(() => preconCards(db, raw, p.at), [db, raw, p]), cards = useMemo(() => asDeck(lines), [lines]), stock = useMemo(() => allocate(cards, entries), [cards, entries]);
  const [own, setOwn] = useState(false), [binder, setBinder] = useState<string | null>(null);
  const lost = lines.filter((l) => !l.card), copies = cards.reduce((n, c) => n + c.qty, 0), to = binders.some((b) => b.id === binder) ? binder : null;
  const add = () => {
    const id = newId(), list = own ? asCopies(lines, to) : [], wants = own ? wantsText(list) : '';
    const undo = because('import', () => { const a = save([{ id, kind: 'deck', name: p.name.slice(0, 80), format: p.format, cards, added: Date.now(), edited: Date.now() }]), b = own ? addEntries(list) : undefined; return () => { b?.(); a(); }; });
    onClose();
    go(`deck/${id}`);
    say(own ? `Added ${p.name}, and ${plural(copies, 'card')} to your collection${wants}` : `Added ${p.name}`, 'Undo', () => { undo(); go('precons'); });
  };
  return (
    <Sheet title={p.name} onClose={onClose} footer={<Button kind="main" wide disabled={!copies} onClick={add}>{own ? 'Add deck and cards' : 'Add to my decks'}</Button>}>
      <div className="precon-art" style={deckArt(faceOf(lines))} aria-hidden="true" />
      <p>{p.kind}, {p.set}, {when(p.date)}. {plural(copies, 'card')}, and you own {stock.have} of them.</p>
      {had && <p className="notice">You already have a deck with this name. This adds a second one.</p>}
      {lost.length > 0 && <p className="problem" role="alert">{lost.map((l) => `${l.qty} ${l.name}`).join(', ')} {lost.length === 1 ? 'isn’t' : 'aren’t'} in this app’s card list, so {lost.length === 1 ? 'it’s' : 'they’re'} left out.</p>}
      <label className="check"><input type="checkbox" checked={own} onChange={(e) => setOwn(e.target.checked)} /><span>I have this deck<small>Adds its {copies} cards to your collection too, as near mint. Leave it off if they’re already there.</small></span></label>
      {own && <BinderSelect value={to} onChange={setBinder} />}
      <details><summary>See the cards</summary>{lines.filter((l) => l.print).map((l, i) => <CardRow key={i} card={l.card!} print={l.print!} onClick={() => go(`card/${l.card!.oid}?p=${l.print!.id}`)} sub={l.board === 'command' ? <span>Commander</span> : l.board === 'side' ? <span>Sideboard</span> : undefined} end={<span className="qty">{l.qty}×</span>} />)}</details>
    </Sheet>
  );
}
