// The life counter: lay the phone in the middle of the table. When the game is over, it fills in the report.
import { useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { imageUrl } from '../core/cards.ts';
import { lifeFor, outWhy, passTurn, seating, seatName, strike, type Place, type Spot, type Table } from '../core/pod.ts';
import { getGroups, loadGroup, setTable, useGroups, useMe, useTable, type OpenGroup } from '../store/groups.ts';
import { usePeople } from '../store/people.ts';
import { useDB } from '../ui/app-context.ts';
import { Icon } from '../ui/icons.tsx';
import { Button, Chip, cx, Empty, Field, Header, MenuItem, plural, say, Segmented, Select, Sheet, Stepper } from '../ui/parts.tsx';
import { back, go } from '../ui/router.ts';
import { sit, SeatPicker, useDeckName, type Sat } from '../ui/seats.tsx';
import { PLAYED, playedName } from './Report.tsx';

const TOUCH = matchMedia('(pointer: coarse)'), SIDEWAYS = matchMedia('(orientation: landscape)');
const useSideways = () => useSyncExternalStore((f) => { SIDEWAYS.addEventListener('change', f); return () => SIDEWAYS.removeEventListener('change', f); }, () => SIDEWAYS.matches);

export function TablePage({ id }: { id: string }) {
  const { open, error } = useGroups(), group = open[id], table = useTable(), { sure } = useMe();
  useEffect(() => { if (id !== 'quick') void loadGroup(id); }, [id]);
  if (table && (table.group || 'quick') === id) return <Counter table={table} />;
  if (id === 'quick') return <Quick busy={!!table} />;
  if (group && !sure) return <><Header title="Start a game" backTo={`group/${id}`} /><main><p className="hint" role="status">Loading.</p></main></>;
  if (!group) return <><Header title="Start a game" backTo={`group/${id}`} /><main>{group === undefined && !error ? <p className="hint" role="status">Loading.</p> : <Empty title="This playgroup couldn’t be opened" action={<Button onClick={() => go('account')}>Go to your account</Button>}>{error}</Empty>}</main></>;
  return <Setup group={group} busy={!!table} />;
}

function Setup({ group, busy }: { group: OpenGroup; busy: boolean }) {
  const { me } = useMe(), last = group.games[0];
  const [seats, setSeats] = useState<Sat[]>(() => (me && group.members.includes(me) ? [sit({ player: me })] : []));
  const [format, setFormat] = useState(last?.format ?? 'commander'), [life, setLife] = useState(lifeFor(format));
  const start = () => {
    setTable({ group: group.id, format, start: life, began: Date.now(), round: 1, active: 0, places: seats.map((s) => ({ player: s.player, guest: s.guest, deck: s.deck, cards: s.cards, life, poison: 0, hurt: {} })) });
    scrollTo(0, 0);
  };
  const mix = () => { const n = [...seats]; for (let i = n.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [n[i], n[k]] = [n[k], n[i]]; } setSeats(n); say(`${seatName(n[0])} goes first`); };
  return (
    <>
      <Header title="Start a game" sub={group.name} backTo={`group/${group.id}`} />
      <main className="report">
        {busy && <p className="notice">There’s a game open in another playgroup on this device. Starting this one clears it.</p>}
        <section><h2>Who’s playing</h2>
          {last && seats.length < 2 && <Button icon="history" onClick={() => setSeats(last.seats.filter((s) => s.guest || (s.player && group.members.includes(s.player))).map((s) => sit({ player: s.player, guest: s.guest, deck: s.deck, cards: s.cards })))}>Same table as last time</Button>}
          <SeatPicker group={group} seats={seats} onChange={setSeats} />
          {seats.length > 1 && <div className="action-row"><Button icon="swap" onClick={mix}>Shuffle the seats</Button></div>}
        </section>
        <section className="two">
          <Select label="Format" value={format} options={PLAYED} onChange={(f) => { setFormat(f); setLife(lifeFor(f)); }} />
          <Field label="Starting life">{(id) => <input id={id} type="number" inputMode="numeric" min={1} max={999} value={life || ''} onChange={(e) => setLife(Math.min(999, Math.max(0, Math.round(Number(e.target.value)) || 0)))} />}</Field>
        </section>
        <Button kind="main" wide disabled={seats.length < 2 || !life} onClick={start}>{seats.length < 2 ? 'Choose at least two players' : 'Start'}</Button>
        <p className="hint">Lay your phone in the middle of the table. It counts life, commander damage and poison, and fills in the report at the end. It works without a connection.</p>
      </main>
    </>
  );
}

/** A table for whoever is there: how many, and off you go. Names are optional, and so is an account. */
function Quick({ busy }: { busy: boolean }) {
  const { me } = useMe(), friends = usePeople().people?.friends ?? [], names = useId();
  const [n, setN] = useState(4), [who, setWho] = useState<string[]>([]), [format, setFormat] = useState('commander'), [life, setLife] = useState(lifeFor(format));
  const nameOf = (i: number) => (who[i] ?? (i ? '' : me ?? '')).trim() || `Player ${i + 1}`;
  const start = () => { setTable({ group: '', format, start: life, began: Date.now(), round: 1, active: 0, places: Array.from({ length: n }, (_, i) => ({ guest: nameOf(i), cards: [], life, poison: 0, hurt: {} })) }); scrollTo(0, 0); };
  return (
    <>
      <Header title="Life counter" backTo="play" />
      <main className="report">
        {busy && <p className="notice">There’s a playgroup game open on this device. Starting this one clears it.</p>}
        <section><h2>Players</h2><Segmented label="How many players" value={`${n}`} onChange={(v) => setN(Number(v))} options={['2', '3', '4', '5', '6', '7', '8'].map((v) => [v, v] as const)} /></section>
        <section className="two">
          <Select label="Format" value={format} options={PLAYED} onChange={(f) => { setFormat(f); setLife(lifeFor(f)); }} />
          <Field label="Starting life">{(id) => <input id={id} type="number" inputMode="numeric" min={1} max={999} value={life || ''} onChange={(e) => setLife(Math.min(999, Math.max(0, Math.round(Number(e.target.value)) || 0)))} />}</Field>
        </section>
        <Button kind="main" wide disabled={!life} onClick={start}>Start</Button>
        <details><summary>Names</summary>
          <p className="hint">In turn order. {friends.length > 0 ? 'Use a friend’s username to count the game for them, if you report it to a playgroup later.' : 'Leave them empty to go by Player 1, Player 2 and so on.'}</p>
          <div className="two">{Array.from({ length: n }, (_, i) => <Field key={i} label={`Player ${i + 1}`}>{(id) => <input id={id} autoComplete="off" maxLength={30} list={names} value={who[i] ?? (i ? '' : me ?? '')} onChange={(e) => { const l = [...who]; l[i] = e.target.value; setWho(l); }} />}</Field>)}</div>
          <datalist id={names}>{friends.map((f) => <option key={f} value={f} />)}</datalist>
        </details>
        <p className="hint">Lay your phone in the middle of the table. It counts life, commander damage and poison, and works without a connection. Afterward you can report the game to a playgroup.</p>
      </main>
    </>
  );
}

/** Keeps the screen lit, where the browser can. */
function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined, off = false;
    const ask = () => { if (document.visibilityState === 'visible') void navigator.wakeLock?.request('screen').then((l) => { if (off) void l.release(); else lock = l; }).catch(() => {}); };
    ask(); document.addEventListener('visibilitychange', ask);
    return () => { off = true; document.removeEventListener('visibilitychange', ask); void lock?.release().catch(() => {}); };
  }, []);
}

function Counter({ table }: { table: Table }) {
  const { places } = table, sideways = useSideways(), { spots, cols, rows } = seating(places.length, sideways);
  const [menu, setMenu] = useState(false), [about, setAbout] = useState<number>();
  useAwake();
  const change = (i: number, f: (p: Place) => Place) => setTable({ ...table, places: places.map((p, k) => (k === i ? f(p) : p)) });
  const [over, setOver] = useState(false), left = places.filter((p) => !outWhy(p)), report = () => (table.group ? go(`report/${table.group}?table=1`) : setOver(true));
  return (
    <main className="tabletop" aria-label="Life counter">
      <h1 className="sr">Life counter</h1>
      <div className="table-seats" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
        {places.map((p, i) => <SeatPanel key={i} place={p} spot={spots[i]} active={i === table.active && left.length > 1} onLife={(n) => change(i, (x) => ({ ...x, life: Math.max(-999, Math.min(9999, x.life + n)) }))} onAbout={() => setAbout(i)} />)}
      </div>
      <div className="table-bar">
        <button type="button" className="icon-btn" aria-label="Game menu" onClick={() => setMenu(true)}><Icon name="more" /></button>
        <p role="status">{left.length === 1 ? <><b>{seatName(left[0])}</b> is the last one standing</> : left.length === 0 ? 'Nobody is left standing' : <>Round {table.round}, <b>{seatName(places[table.active])}</b>’s turn</>}</p>
        {left.length > 1 ? <Button onClick={() => setTable(passTurn(table))}>Pass turn</Button> : <Button kind="main" onClick={report}>{table.group ? 'Report' : 'Finish'}</Button>}
      </div>
      {about !== undefined && <SeatSheet table={table} at={about} onChange={(f) => change(about, f)} onClose={() => setAbout(undefined)} />}
      {over && <Finish table={table} onClose={() => setOver(false)} />}
      {menu && <GameMenu table={table} report={() => { setMenu(false); report(); }} onClose={() => setMenu(false)} />}
    </main>
  );
}

/** Tap for one. Hold for ten at a time. */
function useHold(f: (n: number) => void) {
  const t = useRef<ReturnType<typeof setInterval>>(undefined), held = useRef(false), run = useRef(f);
  run.current = f;
  const stop = () => clearInterval(t.current);
  useEffect(() => stop, []);
  return (by: number) => ({
    onPointerDown: () => { held.current = false; stop(); t.current = setInterval(() => { held.current = true; run.current(by * 10); }, 550); },
    onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop, onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    onClick: () => { stop(); if (!held.current) run.current(by); held.current = false; },
  });
}

function SeatPanel({ place: p, spot, active, onLife, onAbout }: { place: Place; spot: Spot; active: boolean; onLife: (n: number) => void; onAbout: () => void }) {
  const db = useDB(), deckName = useDeckName(), name = seatName(p), why = outWhy(p), card = p.cards.map((c) => db.card(c)).find(Boolean), turn = TOUCH.matches ? spot.turn : 0;
  // How much it just moved, until it's been still for a moment.
  const [moved, setMoved] = useState(0), settle = useRef<ReturnType<typeof setTimeout>>(undefined), was = useRef(p.life);
  useEffect(() => { const by = p.life - was.current; was.current = p.life; if (!by) return; setMoved((m) => m + by); clearTimeout(settle.current); settle.current = setTimeout(() => setMoved(0), 1800); }, [p.life]);
  useEffect(() => () => clearTimeout(settle.current), []);
  const hold = useHold(onLife), worst = Math.max(0, ...Object.values(p.hurt));
  const art: Record<string, string> = card ? { '--art': `url("${imageUrl(db.defaultPrinting(card), 'art_crop')}")` } : {};
  return (
    <section className={cx('seat', active && 'seat-active', why && 'seat-out', turn % 180 !== 0 && 'seat-side')} aria-label={name} style={{ gridColumn: `${spot.col} / span ${spot.across}`, gridRow: spot.row, '--turn': `${turn}deg`, ...art } as unknown as CSSProperties}>
      <div className="seat-in">
        <div className="seat-art" aria-hidden="true" />
        <button type="button" className="seat-half" aria-label={`${name} loses 1 life`} {...hold(-1)}><Icon name="minus" size={26} /></button>
        <button type="button" className="seat-half seat-up" aria-label={`${name} gains 1 life`} {...hold(1)}><Icon name="plus" size={26} /></button>
        <p className="seat-name"><b>{name}</b>{deckName(p) && <small>{deckName(p)}</small>}</p>
        <p className="seat-life"><output className={Math.abs(p.life) > 99 ? 'long' : undefined} aria-label={`${name}’s life`}>{p.life}</output>{moved !== 0 && <small aria-hidden="true">{moved > 0 ? `+${moved}` : `−${-moved}`}</small>}</p>
        <button type="button" className="seat-more" aria-label={`Damage and poison for ${name}`} onClick={onAbout}>{why ? { life: 'Out', commander: 'Out: commander damage', poison: 'Out: poison', conceded: 'Out' }[why] : [worst > 0 && `Commander ${worst}`, p.poison > 0 && `Poison ${p.poison}`].filter(Boolean).join(', ') || 'Damage'}</button>
      </div>
    </section>
  );
}

function SeatSheet({ table, at, onChange, onClose }: { table: Table; at: number; onChange: (f: (p: Place) => Place) => void; onClose: () => void }) {
  const db = useDB(), p = table.places[at], name = seatName(p), why = outWhy(p), others = table.places.map((x, i) => ({ x, i })).filter(({ i }) => i !== at), killer = Object.values(p.hurt).some((n) => n >= 21);
  return (
    <Sheet title={name} onClose={onClose}>
      <section className="counts"><h3>Commander damage from</h3><p className="hint">This takes life too. At 21 from one commander, {name} is out.</p>
        {others.flatMap(({ x, i }) => (x.cards.length ? x.cards : ['']).map((c, k) => { const from = `${i}.${k}`, who = seatName(x), card = c && db.card(c)?.name.split(' // ')[0]; return <div key={from}><span><b>{who}</b>{card && <small>{card}</small>}</span><Stepper label={`Commander damage from ${x.cards.length > 1 && card ? card : who}`} value={p.hurt[from] ?? 0} max={99} onChange={(n) => onChange((y) => strike(y, from, n))} /></div>; }))}
      </section>
      <section className="counts"><div><span><b>Poison</b><small>Out at 10</small></span><Stepper label="Poison" value={p.poison} max={99} onChange={(poison) => onChange((y) => ({ ...y, poison }))} /></div></section>
      <label className="check"><input type="checkbox" checked={!!p.gone} onChange={(e) => onChange((y) => ({ ...y, gone: e.target.checked || undefined }))} /><span>Out of the game<small>For conceding, running out of cards, or losing to a card.</small></span></label>
      {why && !killer && <Select label={`Who knocked out ${name}`} value={`${p.outBy ?? ''}`} options={[['', 'Not noted'], ...others.map(({ x, i }) => [`${i + 1}`, seatName(x)] as [string, string])]} onChange={(v) => onChange((y) => ({ ...y, outBy: Number(v) || undefined }))} />}
    </Sheet>
  );
}

/** A game that wasn't started from a playgroup is over. It can still be reported to one. */
function Finish({ table, onClose }: { table: Table; onClose: () => void }) {
  const mine = useGroups().groups?.filter((g) => g.joined) ?? [], [busy, setBusy] = useState(''), [bad, setBad] = useState('');
  const send = async (id: string) => {
    setBusy(id); setBad(''); await loadGroup(id);
    const g = getGroups().open[id];
    if (!g) { setBad(getGroups().error ?? 'That playgroup couldn’t be opened.'); setBusy(''); return; }
    // Anyone who goes by a member's username is that member.
    setTable({ ...table, group: id, places: table.places.map((p) => { const m = g.members.find((x) => x.toLowerCase() === p.guest?.toLowerCase()); return m ? { ...p, player: m, guest: undefined } : p; }) });
    go(`report/${id}?table=1`, { replace: true });
  };
  return (
    <Sheet title="Finish this game" onClose={onClose} footer={<Button kind={mine.length ? 'plain' : 'main'} wide onClick={() => { setTable(null); go('play', { replace: true }); say('Good game'); }}>Finish without reporting</Button>}>
      {mine.length > 0 ? <><p>Report it to a playgroup and it counts in the standings.</p>{mine.map((g) => <MenuItem key={g.id} icon="friends" detail={busy === g.id ? 'Opening' : undefined} onClick={() => void send(g.id)}>{g.name}</MenuItem>)}</> : <p>With a playgroup you can report games like this one, and see standings and stats for everyone in it.</p>}
      {bad && <p className="problem" role="alert">{bad}</p>}
    </Sheet>
  );
}

function GameMenu({ table, report, onClose }: { table: Table; report: () => void; onClose: () => void }) {
  const [sure, setSure] = useState<'' | 'again' | 'end'>(''), [roll, setRoll] = useState(''), minutes = Math.max(0, Math.round((Date.now() - table.began) / 60_000));
  const again = () => { setTable({ ...table, began: Date.now(), round: 1, active: 0, places: table.places.map((p) => ({ player: p.player, guest: p.guest, deck: p.deck, cards: p.cards, life: table.start, poison: 0, hurt: {} })) }); onClose(); };
  const dice = (n: number) => setRoll(n === 2 ? (Math.random() < .5 ? 'Heads' : 'Tails') : `${n}-sided die: ${1 + Math.floor(Math.random() * n)}`);
  if (sure) return (
    <Sheet title={sure === 'again' ? 'Start over?' : table.group ? 'End without reporting?' : 'Clear this game?'} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button kind="danger" onClick={() => { if (sure === 'again') again(); else { const g = table.group; setTable(null); go(g ? `group/${g}` : 'play', { replace: true }); } }}>{sure === 'again' ? 'Start over' : 'End game'}</Button></>}>
      <p>{sure === 'again' ? `Everyone goes back to ${table.start} life, with the same players and decks.` : table.group ? 'This game won’t count in the playgroup’s stats.' : 'The life totals are cleared.'}</p>
    </Sheet>
  );
  return (
    <Sheet title={playedName(table.format)} onClose={onClose}>
      <p className="hint">Round {table.round}, {plural(minutes, 'minute')} so far.</p>
      <div className="chips" role="group" aria-label="Dice"><Chip onClick={() => dice(2)}>Flip a coin</Chip><Chip onClick={() => dice(6)}>Roll 6</Chip><Chip onClick={() => dice(20)}>Roll 20</Chip></div>
      <p className="rolled" role="status">{roll}</p>
      <MenuItem icon="check" onClick={report}>{table.group ? 'End and report this game' : 'Finish this game'}</MenuItem>
      <MenuItem icon="back" detail="The game stays open on this device" onClick={() => { onClose(); back(table.group ? `group/${table.group}` : 'play'); }}>{table.group ? 'Go to the playgroup' : 'Leave the table'}</MenuItem>
      <MenuItem icon="history" onClick={() => setSure('again')}>Start over</MenuItem>
      <MenuItem icon="trash" danger onClick={() => setSure('end')}>{table.group ? 'End without reporting' : 'Clear this game'}</MenuItem>
    </Sheet>
  );
}
