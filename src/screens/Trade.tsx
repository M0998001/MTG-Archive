// Trading with a friend: choosing the cards, and answering what they offer.
import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react';
import { money } from '../core/prices.ts';
import { cardsIn, lineOf, setLine, stacks, summary, worth, type Line, type Stack } from '../core/trade.ts';
import { useCloud } from '../store/cloud.ts';
import { loadPeople, openFromFriend, usePeople, type FromFriend } from '../store/people.ts';
import { useData } from '../store/store.ts';
import { answerTrade, loadTrades, offerTrade, upForTrade, useTrades, withdrawTrade, type Trade } from '../store/trades.ts';
import type { Entry } from '../store/types.ts';
import { useDB } from '../ui/app-context.ts';
import { CardRow, entryLine, PrintLine } from '../ui/cards-ui.tsx';
import { Icon } from '../ui/icons.tsx';
import { Button, Empty, Field, Header, keepFor, MenuItem, plural, say, Segmented, Sheet, Stepper, useKept } from '../ui/parts.tsx';
import { usePrices } from '../ui/prices.ts';
import { go } from '../ui/router.ts';

interface Draft { gives: Line[]; gets: Line[]; note: string; /** The offer this one is an answer to. */ instead?: string }
const EMPTY: Draft = { gives: [], gets: [], note: '' }, keyOf = (friend: string) => `trade-${friend.toLowerCase()}`;
const start = (friend: string, d: Draft) => { keepFor(keyOf(friend), d); go(`trade/${friend}`); };
const dayOf = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** One card of a trade. */
function LineRow({ line, sub, end }: { line: Line; sub?: string; end?: ReactNode }) {
  const db = useDB(), p = db.printById(line.print), about = [entryLine(line as unknown as Entry), sub].filter(Boolean).join(', ');
  if (!p) return <div className="row lost-row"><span><b>{line.name}</b><br /><span className="hint">{about}</span></span>{end}</div>;
  return <CardRow card={p.card} print={p} onClick={() => go(`card/${p.card.oid}?p=${p.id}`)} sub={<><PrintLine print={p} />{about && <span>{about}</span>}</>} end={end} />;
}
const Side = ({ title, lines }: { title: string; lines: Line[] }) => <section><h3>{title}</h3>{lines.length ? lines.map((l) => <LineRow key={lineOf(l)} line={l} end={<span className="qty">{l.qty}×</span>} />) : <p className="hint">Nothing.</p>}</section>;

/** What each side sells for. Prices are fetched only once someone asks. */
function Worth({ gives, gets }: { gives: Line[]; gets: Line[] }) {
  const [show, setShow] = useState(false);
  return show ? <Totals gives={gives} gets={gets} /> : <Button icon="value" onClick={() => setShow(true)}>Compare prices</Button>;
}
function Totals({ gives, gets }: { gives: Line[]; gets: Line[] }) {
  const db = useDB(), { prices, busy } = usePrices();
  if (!prices) return <p className="hint" role="status">{busy ? 'Getting prices' : 'Prices couldn’t be loaded. They need a connection the first time.'}</p>;
  const a = worth(db, prices, gives), b = worth(db, prices, gets), out = a.unpriced + b.unpriced;
  return <><dl className="facts"><div><dt>You give</dt><dd>{money(a.total)}</dd></div><div><dt>You get</dt><dd>{money(b.total)}</dd></div></dl><p className="hint">TCGplayer market prices for near mint cards in English.{out > 0 && ` ${plural(out, 'card')} without a price ${out === 1 ? 'isn’t' : 'aren’t'} counted.`}</p></>;
}

// Making an offer ------------------------------------------------------------------------------------------------

/** What a friend lets this person see, put together. */
function useTheirs(friend: string | undefined, shared: FromFriend[]) {
  const db = useDB(), items = shared.filter((x) => x.owner === friend && x.kind !== 'deck'), key = items.map((x) => `${x.kind}${x.target}${x.trade}`).join();
  const [got, setGot] = useState<Stack[]>(), [bad, setBad] = useState(''), [again, setAgain] = useState(0);
  useEffect(() => {
    let on = true;
    setGot(undefined); setBad('');
    if (friend) void Promise.all(items.map((x) => openFromFriend(friend, x.kind, x.target))).then((l) => {
      const trade = new Set(items.filter((x) => x.trade).map((x) => x.target)), by = new Map(l.flatMap((s) => s?.entries ?? []).map((e) => [e.id, e]));
      if (on) setGot(stacks(db, [...by.values()], (e) => trade.has(e.binder)));
    }).catch((e) => { if (on) setBad((e as Error).message); });
    return () => { on = false; };
  }, [friend, key, again]);
  return { theirs: got, bad, retry: () => setAgain(again + 1) };
}

export function TradePage({ name }: { name: string }) {
  const cloud = useCloud(), db = useDB(), { people, shared, matches, error } = usePeople(), { entries, binders } = useData(), friend = people?.friends.find((n) => n.toLowerCase() === name.toLowerCase());
  const [d, setD] = useKept<Draft>(keyOf(name), EMPTY), [pick, setPick] = useState<'' | 'gives' | 'gets'>(''), [busy, setBusy] = useState(false), [bad, setBad] = useState('');
  useEffect(() => { if (cloud.session) void loadPeople(); }, [cloud.session?.userId, name]);
  const { theirs, bad: theirsBad, retry } = useTheirs(friend, shared), ours = useMemo(() => stacks(db, entries, upForTrade), [db, entries, binders]);
  if (!friend) return <><Header title="Trade" backTo="account" /><main>{cloud.session && !people && !error ? <p className="hint" role="status">Loading.</p> : <Empty title={!cloud.session ? 'Sign in to trade with friends' : people ? `${name} isn’t on your friends list` : 'This couldn’t be loaded'} action={<Button onClick={() => go('account')}>Go to your account</Button>}>{people ? undefined : error}</Empty>}</main></>;
  const wanted = (way: 'have' | 'want') => new Set(matches.filter((m) => m.friend === friend && m.way === way).map((m) => m.oid)), n = cardsIn(d.gives) + cardsIn(d.gets);
  const change = (side: 'gives' | 'gets', l: Line, qty: number) => { setBad(''); setD((x) => ({ ...x, [side]: setLine(x[side], l, qty) })); };
  const send = async () => {
    setBusy(true); setBad('');
    try { await offerTrade(friend, d.gives, d.gets, d.note.trim(), d.instead); setD(EMPTY); go('trades', { replace: true }); say(`Offer sent to ${friend}`); }
    catch (e) { setBad((e as Error).message); setBusy(false); }
  };
  const side = (which: 'gives' | 'gets') => {
    const have = which === 'gives' ? ours : theirs, most = new Map(have?.map((s) => [lineOf(s), s.qty]));
    return <>{d[which].map((l) => { const max = most.get(lineOf(l)); return <LineRow key={lineOf(l)} line={l} sub={have && l.qty > (max ?? 0) ? which === 'gives' ? `you have ${max ?? 0}` : max ? `you can see ${max}` : 'not in what you can see' : undefined} end={<Stepper label={`Copies of ${l.name}`} value={l.qty} max={Math.max(max ?? 0, l.qty)} onChange={(q) => change(which, l, q)} />} />; })}</>;
  };
  const nothing = theirs && !theirs.length;
  return (
    <>
      <Header title={`Trade with ${friend}`} sub={d.instead ? 'Changing their offer' : undefined} backTo={`friend/${friend}`} />
      <main className="trade">
        <div className="trade-sides">
        <section><h2>You give</h2>{side('gives')}<Button icon="plus" onClick={() => setPick('gives')}>Add your cards</Button></section>
        <section><h2>You get</h2>{side('gets')}
          {theirsBad ? <div className="notice"><p>{friend}’s cards couldn’t be loaded. {theirsBad}</p><Button onClick={retry}>Try again</Button></div>
            : nothing ? <p className="hint">{friend} isn’t showing you any cards right now. They can open a trade binder or their collection to friends, or send you an offer instead.</p>
            : <Button icon="plus" disabled={!theirs} onClick={() => setPick('gets')}>{theirs ? `Add ${friend}’s cards` : `Loading ${friend}’s cards`}</Button>}
        </section>
        </div>
        {n > 0 && <Worth gives={d.gives} gets={d.gets} />}
        <Field label="Note">{(id) => <textarea id={id} rows={2} maxLength={500} placeholder="Optional" value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} />}</Field>
        {bad && <p className="problem" role="alert">{bad}</p>}
        <Button kind="main" wide disabled={busy || !n} onClick={() => void send()}>{busy ? 'One moment' : 'Send offer'}</Button>
        <p className="hint">Nothing moves until {friend} accepts. Then both collections are updated together, and wanted cards come off your wants. If you’ve already swapped the cards, this puts it on record.</p>
      </main>
      {pick && <Picker title={pick === 'gives' ? 'Your cards' : `${friend}’s cards`} from={(pick === 'gives' ? ours : theirs) ?? []} chosen={d[pick]} wanted={wanted(pick === 'gives' ? 'want' : 'have')} says={pick === 'gives' ? `${friend} wants it` : 'on your wants'} onChange={(l, q) => change(pick, l, q)} onClose={() => setPick('')} />}
    </>
  );
}

function Picker({ title, from, chosen, wanted, says, onChange, onClose }: { title: string; from: Stack[]; chosen: Line[]; wanted: Set<string>; says: string; onChange: (l: Line, qty: number) => void; onClose: () => void }) {
  const [text, setText] = useState(''), [most, setMost] = useState(40), typed = useDeferredValue(text).trim().toLowerCase(), n = cardsIn(chosen), anyTrade = from.some((s) => s.trade), [only, setOnly] = useState<'trade' | 'all'>(anyTrade ? 'trade' : 'all');
  const has = new Map(chosen.map((l) => [lineOf(l), l.qty]));
  const list = useMemo(() => from.filter((s) => (only === 'all' || typed || s.trade || wanted.has(s.oid)) && s.name.toLowerCase().includes(typed)).sort((a, b) => Number(wanted.has(b.oid)) - Number(wanted.has(a.oid))), [from, typed, only, [...wanted].join()]);
  return (
    <Sheet title={title} onClose={onClose} footer={<Button kind="main" wide onClick={onClose}>{n ? `Done, ${plural(n, 'card')} chosen` : 'Done'}</Button>}>
      <Field label="Find a card">{(id) => <input id={id} type="search" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={text} onChange={(e) => { setText(e.target.value); setMost(40); }} />}</Field>
      {anyTrade && !typed && <Segmented label="Show" value={only} onChange={(v) => { setOnly(v); setMost(40); }} options={[['trade', 'Up for trade'], ['all', 'All cards']]} />}
      {list.length ? <div className="pick-cards">{list.slice(0, most).map((s) => <LineRow key={lineOf(s)} line={s} sub={[wanted.has(s.oid) && says, `${s.qty} there`].filter(Boolean).join(', ')} end={<Stepper label={`Copies of ${s.name}`} value={has.get(lineOf(s)) ?? 0} max={s.qty} onChange={(q) => onChange(s, q)} />} />)}</div> : <p className="hint">{typed ? 'No card by that name here.' : 'No cards here.'}</p>}
      {list.length > most && <Button wide onClick={() => setMost(most + 80)}>Show more</Button>}
    </Sheet>
  );
}

// Offers, and how they went ----------------------------------------------------------------------------------------

const HOW: Record<Trade['state'], string> = { open: 'Waiting', done: 'Traded', declined: 'Declined', withdrawn: 'Taken back' };
export function TradesPage() {
  const cloud = useCloud(), { trades, error } = useTrades(), { people } = usePeople(), [open, setOpen] = useState<string>(), [choosing, setChoosing] = useState(false), [most, setMost] = useState(20);
  useEffect(() => { void loadTrades(); }, [cloud.session?.userId]);
  useEffect(() => { if (cloud.session && !people) void loadPeople(); }, [cloud.session?.userId]);
  const at = trades?.find((t) => t.id === open), asked = trades?.filter((t) => t.state === 'open' && !t.sentByMe) ?? [], sent = trades?.filter((t) => t.state === 'open' && t.sentByMe) ?? [], past = trades?.filter((t) => t.state !== 'open') ?? [], friends = people?.friends ?? [];
  const row = (t: Trade) => <li key={t.id}><button type="button" className="friend-row" onClick={() => setOpen(t.id)}><i aria-hidden="true">{t.friend[0].toUpperCase()}</i><span><b>{t.friend}</b><small>You get {summary(t.gets)}</small><small>You give {summary(t.gives)}</small>{t.state !== 'open' && <small>{HOW[t.state]} {dayOf(t.settled ?? t.sent)}</small>}</span><Icon name="chevron" size={20} /></button></li>;
  return (
    <>
      <Header title="Trades" backTo="account" />
      <main className="trade">
        {!cloud.session ? <Empty title="Sign in to trade with friends" action={<Button onClick={() => go('account')}>Go to your account</Button>} />
          : !trades ? error ? <div className="notice"><p>Your trades couldn’t be loaded. {error}</p><Button onClick={() => void loadTrades()}>Try again</Button></div> : <p className="hint" role="status">Loading.</p>
          : <>
            {error && <p className="hint">Showing what was here last time. {error}</p>}
            {friends.length > 0 && <Button kind={asked.length ? 'plain' : 'main'} icon="swap" wide onClick={() => (friends.length === 1 ? go(`trade/${friends[0]}`) : setChoosing(true))}>New trade</Button>}
            {!trades.length && <Empty title="No trades yet" action={!friends.length ? <Button icon="friends" onClick={() => go('account')}>Add friends</Button> : undefined}>Offer a friend some of your cards for some of theirs. When they accept, both collections are updated.</Empty>}
            {asked.length > 0 && <section><h2>Waiting for your answer</h2><ul className="friend-list">{asked.map(row)}</ul></section>}
            {sent.length > 0 && <section><h2>Waiting for them</h2><ul className="friend-list">{sent.map(row)}</ul></section>}
            {past.length > 0 && <section><h2>Earlier</h2><ul className="friend-list">{past.slice(0, most).map(row)}</ul>{past.length > most && <Button wide onClick={() => setMost(most + 40)}>Show more</Button>}</section>}
          </>}
      </main>
      {at && <TradeSheet key={at.id} t={at} onClose={() => setOpen(undefined)} />}
      {choosing && <Sheet title="Trade with" onClose={() => setChoosing(false)}>{friends.map((n) => <MenuItem key={n} icon="friends" onClick={() => go(`trade/${n}`)}>{n}</MenuItem>)}</Sheet>}
    </>
  );
}

function TradeSheet({ t, onClose }: { t: Trade; onClose: () => void }) {
  const [busy, setBusy] = useState(false), [bad, setBad] = useState(''), waiting = t.state === 'open' && !t.sentByMe;
  const run = async (f: () => Promise<string>, want: string, done: string) => {
    setBusy(true); setBad('');
    try { const how = await f(); onClose(); say(how === want ? done : how === 'withdrawn' || how === 'gone' ? `${t.friend} took this offer back` : how === 'done' ? 'This trade already went through' : how === 'declined' ? 'This offer was already declined' : done); }
    catch (e) { setBad((e as Error).message); setBusy(false); }
  };
  return (
    <Sheet title={t.state === 'open' ? t.sentByMe ? `Your offer to ${t.friend}` : `${t.friend}’s offer` : `${t.state === 'done' ? 'Trade' : 'Offer'} with ${t.friend}`} onClose={onClose} footer={waiting
      ? <><Button disabled={busy} onClick={() => void run(() => answerTrade(t, false), 'declined', 'Offer declined')}>Decline</Button><Button kind="main" disabled={busy} onClick={() => void run(() => answerTrade(t, true), 'done', `Traded with ${t.friend}. Your collection is updated`)}>{busy ? 'One moment' : 'Accept trade'}</Button></>
      : t.state === 'open' ? <Button wide disabled={busy} onClick={() => void run(() => withdrawTrade(t.id), 'withdrawn', 'Offer taken back')}>Take this offer back</Button> : undefined}>
      {bad && <p className="problem" role="alert">{bad}</p>}
      <p className="hint">{t.sentByMe ? 'Sent' : 'Received'} {dayOf(t.sent)}.{t.state !== 'open' && ` ${HOW[t.state]} ${dayOf(t.settled ?? t.sent)}.`}</p>
      {t.note && <p className="note-of">{t.note}</p>}
      <Side title={t.state === 'done' ? 'You got' : 'You get'} lines={t.gets} />
      <Side title={t.state === 'done' ? 'You gave' : 'You give'} lines={t.gives} />
      <Worth gives={t.gives} gets={t.gets} />
      {waiting && <><Button icon="edit" disabled={busy} onClick={() => start(t.friend, { gives: t.gives, gets: t.gets, note: '', instead: t.id })}>Suggest something else</Button><p className="hint">Accepting updates both collections. Your cards come out of a trade binder first, and new ones go in without a binder. It can’t be undone here, but either of you can offer to trade back.</p></>}
      {t.state === 'done' && <Button icon="swap" onClick={() => start(t.friend, { gives: t.gets, gets: t.gives, note: '' })}>Offer to trade back</Button>}
    </Sheet>
  );
}
