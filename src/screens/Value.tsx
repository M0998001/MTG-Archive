// A part of the app all its own. Nothing here is loaded or shown anywhere else, and every price says how old it is.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { allocate } from '../core/allocate.ts';
import { FINISH_BIT, FINISHES, type Card, type Finish } from '../core/cards.ts';
import { loadExtra } from '../core/extras.ts';
import { updateCards } from '../core/loader.ts';
import { ageText, deckPrice, hoursOld, money, Prices, STALE_HOURS, valueOf, type Price, type RawPrices } from '../core/prices.ts';
import { printOf } from '../core/resolve.ts';
import { useData } from '../store/store.ts';
import { NO_BINDER, useApp, useDB, useEnv } from '../ui/app-context.ts';
import { CardRow, FINISH_NAME, PrintLine } from '../ui/cards-ui.tsx';
import { SearchField } from '../ui/find.tsx';
import { StatsHeader } from './Stats.tsx';
import { Icon } from '../ui/icons.tsx';
import { Button, Empty, plural, remScale, say, Segmented, useKept, Virtual } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';

let held: Prices | undefined, heldFor = '';
type State = { prices?: Prices; problem?: 'offline' | 'cards'; busy: boolean };
function usePrices(): State & { refresh: (tell?: boolean) => void } {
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
  useEffect(() => { refresh(); }, [refresh]);
  return { ...s, refresh };
}

const when = (d: Date) => d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const dayOf = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
const moved = (p: Price) => (p.since ? `${p.atLeast ? 'unchanged since' : 'moved'} ${dayOf(p.since)}` : '');
const none = (p: Price) => (p.low ? `No recent sales. Cheapest listing ${money(p.low)}, not counted` : 'No price');

export function Value({ card }: { card?: string }) {
  const { prices, problem, busy, refresh } = usePrices();
  const { db, meta } = useApp();
  const [tab, setTab] = useKept<'mine' | 'decks' | 'find'>('value-tab', 'mine');
  const [oid, setOid] = useKept<string>('value-card', '');
  useEffect(() => { if (card && db.card(card)) { setOid(card); setTab('find'); } }, [card, db, setOid, setTab]);
  const old = prices && hoursOld(prices.taken) > STALE_HOURS;
  return (
    <>
      <StatsHeader at="value" />
      <main>
        {prices ? (
          <section className={old ? 'notice' : 'price-date'}>
            <p>{old && <><b>These prices are behind.</b> </>}TCGplayer market prices, copied <b>{when(prices.taken)}</b>, {ageText(prices.taken)}.</p>
            <Button disabled={busy} onClick={() => refresh(true)}>{busy ? 'Checking' : 'Check for newer'}</Button>
          </section>
        ) : busy ? <p className="hint" role="status">Getting prices</p> : problem === 'cards'
          ? <Empty title="Update the card list first" action={<Button kind="main" onClick={() => void updateCards(meta).catch(() => {}).then(() => location.reload())}>Update and reload</Button>}>The newest prices go with a newer card list than the one on this device.</Empty>
          : <Empty title="No prices on this device yet" action={<Button kind="main" onClick={() => refresh(true)}>Try again</Button>}>They’re downloaded when you open this page, so it needs a connection the first time.</Empty>}
        {prices && (
          <>
            <Segmented label="Show" value={tab} onChange={setTab} options={[['mine', 'My cards'], ['decks', 'My decks'], ['find', 'Look up']]} />
            {tab === 'mine' ? <Mine prices={prices} /> : tab === 'decks' ? <Decks prices={prices} /> : <LookUp prices={prices} card={db.card(oid)} onCard={(c) => setOid(c.oid)} />}
            <details><summary>About these prices</summary>
              <p className="hint">Market price is what copies have really been selling for on TCGplayer. It’s for near mint cards in English, so played copies and other languages usually sell for less or more. A shop or another player will offer less than this.</p>
              <p className="hint">They’re copied once a day, in the afternoon US time, by way of <a href="https://tcgcsv.com" target="_blank" rel="noreferrer">TCGCSV</a>. TCGplayer may take longer to notice that a price has changed. The date beside each price says when it last moved, so you can tell a quiet card from a fresh number.</p>
            </details>
          </>
        )}
      </main>
    </>
  );
}

function Mine({ prices }: { prices: Prices }) {
  const db = useDB();
  const { entries, binders } = useData();
  const v = useMemo(() => valueOf(prices, entries, (e) => printOf(db, e)), [prices, entries, db]);
  const by = useMemo(() => { const m = new Map<string | null, number>(); for (const r of v.rows) m.set(r.entry.binder, (m.get(r.entry.binder) ?? 0) + r.total); return [...m].sort((a, b) => b[1] - a[1]); }, [v]);
  const priced = v.rows.filter((r) => r.price.market), rest = v.rows.filter((r) => !r.price.market), some = rest.length > 300 ? rest.slice(0, 300) : rest;
  if (!entries.length) return <Empty title="Nothing logged yet" action={<Button kind="main" icon="scan" onClick={() => go('scan')}>Scan cards</Button>}>Once you’ve logged some cards, what they sell for shows here.</Empty>;
  return (
    <>
      <section className="value-total"><h2>{money(v.total)}</h2><p>{plural(v.priced, 'card')} at market price{v.unpriced > 0 && `. ${plural(v.unpriced, 'card')} ${v.unpriced === 1 ? 'has' : 'have'} none and ${v.unpriced === 1 ? 'isn’t' : 'aren’t'} counted`}.</p></section>
      {binders.length > 0 && <section><h2>By binder</h2><ul className="format-list binder-values">{by.map(([id, n]) => <li key={id ?? ''}><span>{id ? binders.find((b) => b.id === id)?.name ?? NO_BINDER : NO_BINDER}</span><b>{money(n)}</b></li>)}</ul></section>}
      {priced.length > 0 && <section className="tall-rows"><h2>Most valuable first</h2>
        <Virtual items={priced} rowHeight={92 * remScale()} keyOf={(r) => r.entry.id} render={(r) => {
          const { entry: e, price: p } = r, c = r.print?.card ?? db.card(e.oid);
          if (!c) return <div className="row"><span>{e.name ?? 'Unknown card'}</span></div>;
          return <CardRow card={c} print={r.print ?? db.defaultPrinting(c)} onClick={() => go(`card/${c.oid}?p=${r.print?.id ?? ''}`)}
            sub={<>{r.print ? <PrintLine print={r.print} /> : <span className="check-me">Printing unknown</span>}<span>{p.market ? `${[e.qty > 1 && `${e.qty} at ${money(p.market)}`, e.finish !== 'nonfoil' && FINISH_NAME[e.finish], moved(p)].filter(Boolean).join(', ').replace(/^./, (x) => x.toUpperCase())}` : none(p)}</span></>}
            end={<b className="price">{p.market ? money(r.total) : '–'}</b>} />;
        }} />
      </section>}
      {rest.length > 0 && <details className="unpriced"><summary>{plural(rest.reduce((n, r) => n + r.entry.qty, 0), 'card')} with no market price</summary><ul className="format-list">{some.map((r) => { const c = r.print?.card ?? db.card(r.entry.oid); return <li key={r.entry.id}>{c ? <button type="button" className="link" onClick={() => go(`card/${c.oid}?p=${r.print?.id ?? ''}`)}>{r.entry.qty > 1 && `${r.entry.qty} `}{c.name}</button> : <span>{r.entry.name ?? 'Unknown card'}</span>}<span>{r.print ? `${r.print.set.code.toUpperCase()} ${r.print.number}` : ''}{r.price.low ? `, listed from ${money(r.price.low)}` : ''}</span></li>; })}</ul>{rest.length > some.length && <p className="hint">And {rest.length - some.length} more.</p>}</details>}
    </>
  );
}

function Decks({ prices }: { prices: Prices }) {
  const db = useDB();
  const { decks, entries } = useData();
  const rows = useMemo(() => decks.map((d) => ({ d, ...deckPrice(db, prices, d.cards, allocate(d.cards, entries).missing) })), [decks, entries, prices, db]);
  if (!decks.length) return <Empty title="No decks yet" action={<Button kind="main" icon="decks" onClick={() => go('decks')}>Go to decks</Button>}>Build a deck to see what it would cost.</Empty>;
  return (
    <section>
      <div className="plain-list">{rows.map(({ d, ...p }) => {
        const gap = p.short - p.gapUnpriced, notes = [
          !p.short ? 'You own every card' : gap ? `${money(p.gap)} to buy ${p.gapUnpriced ? `${gap} of the ${p.short} cards` : p.short === 1 ? 'the card' : `the ${p.short} cards`} you don’t own${p.gapUnpriced ? `. No price for the other ${p.gapUnpriced}` : ''}` : `No price for the ${plural(p.short, 'card')} you don’t own`,
          p.standInCards > 0 && `Not counted: ${plural(p.standInCards, 'card')} whose chosen printing has no price. The cheapest editions would add ${money(p.standIn)}`,
          p.unpriced > 0 && `Not counted: ${plural(p.unpriced, 'card')} with no price in any printing`,
        ].filter((x): x is string => !!x);
        return <button type="button" key={d.id} className="plain-row deck-price" onClick={() => go(`deck/${d.id}`)}><span>{d.name}{notes.map((x) => <small key={x}>{x}.</small>)}</span><b>{p.counted ? money(p.total) : '–'}</b><Icon name="chevron" size={18} /></button>;
      })}</div>
      <p className="hint">The total counts each card at the printing you chose for it, or its cheapest one if you didn’t choose. What you’d still need to buy is always the cheapest printing.</p>
    </section>
  );
}

function LookUp({ prices, card, onCard }: { prices: Prices; card?: Card; onCard: (c: Card) => void }) {
  const db = useDB(), env = useEnv();
  const { ownedPrints } = useData();
  const [text, setText] = useState('');
  const rows = useMemo(() => {
    if (!card) return [];
    const best = (i: number) => { const p = db.printing(i); return Math.min(...FINISHES.map((f) => prices.of(p, f).market ?? Infinity)); };
    return card.prints.map((i) => ({ p: db.printing(i), best: best(i) })).sort((a, b) => a.best - b.best || a.p.index - b.p.index);
  }, [card, db, prices]);
  return (
    <>
      <div className="look-up"><SearchField value={text} onChange={setText} placeholder="Card name, or set and number" env={env} onPick={(s) => { onCard(s.card); setText(''); }} /></div>
      {card ? (
        <section><h2>{card.name}</h2><p className="hint">{plural(rows.length, 'printing')}, cheapest first</p>
          <ul className="price-list">{rows.map(({ p }) => (
            <li key={p.id}><PrintLine print={p} />{!!ownedPrints.get(p.id) && <small className="ok">You own {ownedPrints.get(p.id)}</small>}
              {FINISHES.filter((f: Finish) => p.finishes & FINISH_BIT[f]).map((f) => { const x = prices.of(p, f); return <div key={f}><span>{FINISH_NAME[f]}</span><b>{x.market ? money(x.market) : '–'}</b><small>{x.market ? moved(x).replace(/^./, (a) => a.toUpperCase()) : none(x)}</small></div>; })}</li>
          ))}</ul>
        </section>
      ) : <p className="hint">Look up any card to see what each of its printings sells for.</p>}
    </>
  );
}
