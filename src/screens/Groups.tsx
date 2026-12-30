// Playgroups: people who play together, and what their games add up to.
import { useEffect, useMemo, useState } from 'react';
import { addUp, ALL, ENDINGS, isDraw, losses, narrowed, nemesis, rate, record, seatName, whoIs, type DeckTally, type Game, type Narrow, type Player, type Pod, type Seat } from '../core/pod.ts';
import { useCloud } from '../store/cloud.ts';
import { answerGroup, deleteGroup, dropGame, dropWaiting, groupUrl, handOver, inviteTo, joinGroup, leaveGroup, loadGroup, loadGroups, makeGroup, peekGroup, removeMember, renameGroup, renewCode, useGroups, useMe, useTable, type OpenGroup } from '../store/groups.ts';
import { usePeople } from '../store/people.ts';
import { useDB } from '../ui/app-context.ts';
import { Bars } from '../ui/charts.tsx';
import { Icon } from '../ui/icons.tsx';
import { Button, Confirm, cx, Empty, Field, Header, IconButton, MenuItem, plural, say, Segmented, Select, shareLink, Sheet, useKept } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';
import { Face, useDeckName } from '../ui/seats.tsx';
import { whenOf } from '../core/nights.ts';
import { Nights } from './Nights.tsx';
import { playedName, today } from './Report.tsx';

const day = (d: string, year = d.slice(0, 4) !== today().slice(0, 4)) => new Date(`${d}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}) });
/** Names in a sentence: Ann, Ben and Cat. */
const list = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);

// On the Play page ----------------------------------------------------------------------------------------

export function GroupList() {
  const { groups, next, error } = useGroups(), [making, setMaking] = useState(false), [busy, setBusy] = useState(false), [bad, setBad] = useState('');
  useEffect(() => { void loadGroups(); }, []);
  const asked = groups?.filter((g) => !g.joined) ?? [], mine = groups?.filter((g) => g.joined) ?? [];
  const answer = async (id: string, name: string, yes: boolean) => { setBusy(true); setBad(''); try { const ok = await answerGroup(id, yes); say(!ok ? 'That invitation was taken back' : yes ? `You’re in ${name}` : 'Invitation declined'); if (ok && yes) go(`group/${id}`); } catch (e) { setBad((e as Error).message); } setBusy(false); };
  return (
    <section>
      <h2>Playgroups</h2>
      {asked.map((g) => <div key={g.id} className="panel asked"><p><b>{g.by ?? 'Someone'}</b> invited you to <b>{g.name}</b>, a playgroup with {plural(g.members, 'person', 'people')} so far.</p><div className="action-row"><Button disabled={busy} label={`Decline ${g.name}`} onClick={() => void answer(g.id, g.name, false)}>Decline</Button><Button kind="main" disabled={busy} label={`Join ${g.name}`} onClick={() => void answer(g.id, g.name, true)}>Join</Button></div></div>)}
      {mine.length > 0 && <div className="friend-list">{mine.map((g) => (
        <button key={g.id} type="button" className="friend-row group-row" onClick={() => go(`group/${g.id}`)}><i aria-hidden="true"><Icon name="friends" size={22} /></i><span><b>{g.name}</b><small>{[plural(g.members, 'person', 'people'), g.games ? plural(g.games, 'game') : 'no games yet', g.last && `last played ${day(g.last)}`].filter(Boolean).join(', ')}</small>{next.filter((n) => n.group === g.id).map((n) => <small key={n.id} className="next-night"><Icon name="calendar" size={15} /> {whenOf(n.starts)}{n.my ? n.my === 'no' ? ', you’re not coming' : '' : ', are you coming?'}</small>)}</span><Icon name="chevron" size={20} /></button>
      ))}</div>}
      {!mine.length && !asked.length && <p className="hint">{groups || error ? 'Put the people you play with in a group. Everyone can report games, and it keeps the standings, win rates and stats for each deck.' : 'Loading your playgroups.'}</p>}
      {(bad || (!groups && error)) && <p className="problem" role="alert">{bad || error}</p>}
      <div className="action-row"><Button icon="plus" onClick={() => setMaking(true)}>New playgroup</Button></div>
      {making && <NewGroup onClose={() => setMaking(false)} />}
    </section>
  );
}

function PickFriends({ from, picked, onChange }: { from: string[]; picked: string[]; onChange: (l: string[]) => void }) {
  return <div role="group" aria-label="Friends to invite">{from.map((n) => <label key={n} className="check"><input type="checkbox" checked={picked.includes(n)} onChange={(e) => onChange(e.target.checked ? [...picked, n] : picked.filter((x) => x !== n))} /><span>{n}</span></label>)}</div>;
}

function NewGroup({ onClose }: { onClose: () => void }) {
  const friends = usePeople().people?.friends ?? [], [name, setName] = useState(''), [who, setWho] = useState<string[]>([]), [busy, setBusy] = useState(false), [bad, setBad] = useState('');
  const make = async () => { if (!name.trim()) return; setBusy(true); setBad(''); try { const id = await makeGroup(name.trim(), who); onClose(); go(`group/${id}`); say(who.length ? `${name.trim()} is ready, and ${plural(who.length, 'invitation')} sent` : `${name.trim()} is ready`); } catch (e) { setBad((e as Error).message); setBusy(false); } };
  return (
    <Sheet title="New playgroup" onClose={onClose} footer={<Button kind="main" wide disabled={busy || !name.trim()} onClick={() => void make()}>{busy ? 'One moment' : 'Create playgroup'}</Button>}>
      <form onSubmit={(e) => { e.preventDefault(); void make(); }}><Field label="Name">{(id) => <input id={id} autoComplete="off" maxLength={60} placeholder="Friday night Magic" value={name} onChange={(e) => setName(e.target.value)} />}</Field></form>
      {friends.length > 0 ? <section><h3>Invite friends</h3><PickFriends from={friends} picked={who} onChange={setWho} /></section> : null}
      <p className="hint">You can also send an invite link afterward, to anyone.</p>
      {bad && <p className="problem" role="alert">{bad}</p>}
    </Sheet>
  );
}

/** What an invite link opens: a look at the group's name, and a button to join it. */
export function JoinCard({ code }: { code: string }) {
  const [g, setG] = useState<{ name: string; members: number } | null>(), [bad, setBad] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { peekGroup(code).then(setG).catch((e) => setBad(e.message)); }, [code]);
  const join = async () => { setBusy(true); setBad(''); try { const id = await joinGroup(code); go(`group/${id}`, { replace: true }); say(`You’re in ${g!.name}`); } catch (e) { setBad((e as Error).message); setBusy(false); } };
  return (
    <div className="panel asked">
      {g ? <><p>You’ve been invited to <b>{g.name}</b>, a playgroup with {plural(g.members, 'person', 'people')} so far.</p><Button kind="main" wide disabled={busy} onClick={() => void join()}>Join {g.name}</Button></> : g === null ? <p>This invite link doesn’t work anymore. Ask for a new one.</p> : !bad && <p className="hint" role="status">Opening your invitation.</p>}
      {bad && <p className="problem" role="alert">{bad}</p>}
    </div>
  );
}
export const useInvitedTo = (code?: string) => { const [name, setName] = useState<string>(); useEffect(() => { if (code) peekGroup(code).then((g) => setName(g?.name)).catch(() => {}); }, [code]); return name; };

// One playgroup ----------------------------------------------------------------------------------------------

type Tab = 'standings' | 'games' | 'stats' | 'people';
const WHEN: [string, string][] = [['', 'All time'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['year', 'This year']];

export function GroupPage({ id }: { id: string }) {
  const cloud = useCloud(), { open, nights, waiting, error } = useGroups(), group = open[id], table = useTable(), { me } = useMe();
  const [tab, setTab] = useKept<Tab>(`group-tab-${id}`, 'standings'), [by, setBy] = useKept<Narrow>(`group-by-${id}`, ALL), [sheet, setSheet] = useState<'' | 'menu' | 'filter' | 'invite'>('');
  useEffect(() => { if (cloud.session) void loadGroup(id); }, [cloud.session?.userId, id]);
  useEffect(() => { const look = () => { if (document.visibilityState === 'visible') void loadGroup(id); }; document.addEventListener('visibilitychange', look); return () => document.removeEventListener('visibilitychange', look); }, [id]);
  const games = useMemo(() => narrowed(group?.games ?? [], by, today()), [group?.games, by]), pod = useMemo(() => addUp(games), [games]);
  if (!group) return <><Header title="Playgroup" backTo="play" /><main>{cloud.session && group === undefined && !error ? <p className="hint" role="status">Loading.</p> : <Empty title={!cloud.session ? 'Sign in to see your playgroups' : group === null ? 'You’re not in this playgroup' : 'This couldn’t be loaded'} action={<Button onClick={() => go('account')}>Go to your account</Button>}>{group === null ? 'It may have been deleted, or someone may have taken you out of it.' : error}</Empty>}</main></>;
  const held = waiting.filter((w) => w.group === id), narrow = [by.format, by.size, by.since].filter(Boolean).length, playing = table?.group === id, none = !group.games.length;
  return (
    <>
      <Header title={group.name} sub={`${plural(group.members.length, 'person', 'people')}, ${plural(group.games.length, 'game')}`} backTo="play" actions={<>{group.games.length > 0 && <IconButton icon="filter" label="Choose which games count" badge={narrow || undefined} active={narrow > 0} onClick={() => setSheet('filter')} />}<IconButton icon="more" label="Playgroup options" onClick={() => setSheet('menu')} /></>}>
        <Segmented text label="Playgroup" value={tab} onChange={setTab} options={[['standings', 'Standings'], ['games', 'Games'], ['stats', 'Stats'], ['people', 'People']]} />
      </Header>
      <main className="group">
        {tab !== 'people' && <div className="action-row"><Button kind="main" icon={playing ? 'play' : 'heart'} onClick={() => go(`table/${id}`)}>{playing ? 'Back to the game' : 'Start a game'}</Button><Button icon="edit" onClick={() => go(`report/${id}`)}>Report a game</Button></div>}
        {tab !== 'people' && <Nights group={group} me={me} nights={nights[id] ?? []} />}
        {held.map((w) => <div key={w.report.id} className={cx('notice', w.bad && 'notice-bad')}><p>{w.bad ? `The game of ${day(w.report.played)} was turned down. ${w.bad}` : `The game of ${day(w.report.played)} is saved here, and will be sent when you’re online.`}</p>{w.bad && <div className="action-row"><Button onClick={() => dropWaiting(w.report.id)}>Discard</Button><Button kind="main" onClick={() => go(`report/${id}?waiting=${w.report.id}`)}>Fix it</Button></div>}</div>)}
        {error && <p className="hint">Showing what was here last time. {error}</p>}
        {narrow > 0 && tab !== 'people' && <div className="notice"><p>{plural(games.length, 'game')}: {[by.format && playedName(by.format), by.size && plural(Number(by.size), 'player'), WHEN.find(([k]) => k === by.since && k)?.[1]].filter(Boolean).join(', ')}.</p><Button kind="quiet" onClick={() => setBy(ALL)}>Show all games</Button></div>}
        {tab === 'people' ? <People group={group} me={me} onInvite={() => setSheet('invite')} />
          : none ? <Empty title="No games yet">Start one here and count life as you play, or report one that’s already over. Anyone in the group can.</Empty>
          : !games.length ? <Empty title="No games match" action={<Button onClick={() => setBy(ALL)}>Show all games</Button>} />
          : tab === 'standings' ? <Standings pod={pod} me={me} /> : tab === 'games' ? <Games games={games} group={group} /> : <Stats pod={pod} me={me} />}
      </main>
      {sheet === 'filter' && <Sheet aside title="Which games count" onClose={() => setSheet('')} footer={<Button kind="main" wide onClick={() => setSheet('')}>Show {plural(games.length, 'game')}</Button>}>
        <Select label="When" value={by.since} options={WHEN} onChange={(since) => setBy({ ...by, since })} />
        <Select label="Format" value={by.format} options={[['', 'Any format'], ...[...new Set(group.games.map((g) => g.format))].map((f) => [f, playedName(f)] as [string, string])]} onChange={(format) => setBy({ ...by, format })} />
        <Select label="Players at the table" value={by.size} options={[['', 'Any number'], ...[...new Set(group.games.map((g) => g.seats.length))].sort().map((n) => [`${n}`, `${n} players`] as [string, string])]} onChange={(size) => setBy({ ...by, size })} />
      </Sheet>}
      {sheet === 'menu' && <GroupMenu group={group} onInvite={() => setSheet('invite')} onClose={() => setSheet('')} />}
      {sheet === 'invite' && <InviteSheet group={group} onClose={() => setSheet('')} />}
    </>
  );
}

const streakOf = (p: Player) => (p.streak > 1 ? `, ${p.streak} in a row` : '');
function Standings({ pod, me }: { pod: Pod; me?: string | null }) {
  const [open, setOpen] = useState<string>(), at = pod.players.find((p) => p.who === open);
  return (
    <>
      <ol className="standings">
        {pod.players.map((p, i) => (
          <li key={p.who}><button type="button" onClick={() => setOpen(p.who)}>
            <span className="rank">{i + 1}</span>
            <span className="who-is"><b className={cx(p.guest && 'guest')}>{p.name}</b><small>{p.guest ? 'Guest, ' : p.name === me ? 'You, ' : ''}{record(p)}{streakOf(p)}</small></span>
            <span className="score"><b>{rate(p)}%</b><small>{p.rating}</small></span>
          </button></li>
        ))}
      </ol>
      <p className="hint">In order of rating, the smaller number. Everyone starts at 1,000. A win takes points from everyone it beat, and more from someone rated higher. The percentage is games won.</p>
      {at && <PlayerSheet p={at} onClose={() => setOpen(undefined)} />}
    </>
  );
}

function PlayerSheet({ p, onClose }: { p: Player; onClose: () => void }) {
  const foe = nemesis(p);
  return (
    <Sheet title={p.name} onClose={onClose}>
      <dl className="facts"><div><dt>Games won</dt><dd>{p.wins} of {p.games}</dd></div><div><dt>Win rate</dt><dd>{rate(p)}%</dd></div><div><dt>Rating</dt><dd>{p.rating}</dd></div><div><dt>Longest streak</dt><dd>{p.best}</dd></div></dl>
      <p className="hint">{[`Last played ${day(p.last)}.`, p.knocked > 0 && `Knocked out ${plural(p.knocked, 'player')}.`, foe && `${foe.name} is their nemesis, with ${plural(foe.theirs, 'win')} over them.`].filter(Boolean).join(' ')}</p>
      {p.decks.length > 0 && <section><h3>Decks</h3><DeckRows decks={p.decks} /></section>}
      {p.rivals.length > 0 && <section><h3>Against</h3><ul className="versus">{p.rivals.map((r) => <li key={r.who}><b>{r.name}</b><span>{plural(r.wins, 'win')} to their {r.theirs}, in {plural(r.games, 'game')}</span></li>)}</ul></section>}
    </Sheet>
  );
}

function DeckRows({ decks, named }: { decks: (Pick<DeckTally, 'key' | 'deck' | 'cards' | 'games' | 'wins' | 'draws'> & { name?: string })[]; named?: boolean }) {
  const deckName = useDeckName(), [all, setAll] = useState(false), most = 8;
  return (
    <>
      <ul className="deck-rows">{(all ? decks : decks.slice(0, most)).map((d) => { const n = deckName(d) ?? 'A deck'; return <li key={d.key}><Face cards={d.cards} name={n} /><span className="who-is"><b className="guest">{n}</b><small>{[named && d.name, d.deck && d.cards.length > 0 && deckName({ cards: d.cards })].filter(Boolean).join(', ') || record(d)}</small></span><span className="score"><b>{rate(d)}%</b><small>{d.wins} of {d.games}</small></span></li>; })}</ul>
      {decks.length > most && !all && <Button kind="quiet" onClick={() => setAll(true)}>Show all {decks.length}</Button>}
    </>
  );
}

function Stats({ pod, me }: { pod: Pod; me?: string | null }) {
  const db = useDB(), mine = pod.players.find((p) => p.name === me && !p.guest), foe = mine && nemesis(mine), run = [...pod.players].sort((a, b) => b.best - a.best)[0], killer = [...pod.players].sort((a, b) => b.knocked - a.knocked)[0];
  const name = (c: string) => db.card(c)?.name.split(' // ')[0], known = pod.commanders.filter((c) => name(c.card)), top = known[0], place = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'];
  const said: [string, string][] = [
    ...(run?.best > 1 ? [['Longest winning streak', `${run.name}, ${run.best} in a row`] as [string, string]] : []), ...(killer?.knocked > 1 ? [['Most knockouts', `${killer.name}, ${killer.knocked}`] as [string, string]] : []),
    ...(foe ? [['Your nemesis', `${foe.name}, with ${plural(foe.theirs, 'win')} over you`] as [string, string]] : []), ...(top && top.games > 1 ? [['Most played commander', `${name(top.card)}, ${plural(top.games, 'game')}`] as [string, string]] : []),
    ...(pod.longest ? [['Longest game', `${pod.longest.minutes} minutes, ${day(pod.longest.played)}`] as [string, string]] : []),
  ];
  return (
    <div className="stats-of">
      <dl className="facts"><div><dt>Games</dt><dd>{pod.games}</dd></div><div><dt>Draws</dt><dd>{pod.draws}</dd></div><div><dt>Average length</dt><dd>{pod.minutes ? `${pod.minutes} min` : '–'}</dd></div><div><dt>Average turns</dt><dd>{pod.turns ?? '–'}</dd></div></dl>
      {said.length > 0 && <section><h2>Highlights</h2><dl className="said">{said.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>}
      {pod.decks.length > 0 && <section><h2>Decks</h2><DeckRows named decks={pod.decks} /></section>}
      {known.length > 0 && <section><h2>Commanders</h2><DeckRows named decks={known.map((c) => ({ ...c, key: c.card, cards: [c.card], name: list(c.players) }))} /></section>}
      <section><h2>Does going first help?</h2><Bars title="Win rate by turn order" bars={pod.seats.map((s, i) => ({ key: `${i}`, label: place[i], n: rate(s), says: `${rate(s)}%`, note: `${s.wins} of ${s.games}` }))} />{pod.games < 20 && <p className="hint">With {plural(pod.games, 'game')}, this is still mostly luck.</p>}</section>
      {pod.endings.length > 0 && <section><h2>How games are won</h2><Bars title="How games are won" total={pod.endings.reduce((n, e) => n + e.n, 0)} bars={pod.endings.map((e) => ({ key: e.ending, label: ENDINGS[e.ending] ?? 'Something else', n: e.n }))} /></section>}
    </div>
  );
}

function Games({ games, group }: { games: Game[]; group: OpenGroup }) {
  const deckName = useDeckName(), [open, setOpen] = useState<string>(), [show, setShow] = useState(40), at = games.find((g) => g.id === open);
  const line = (g: Game) => { const won = g.seats.filter((s) => s.won), deck = won.length === 1 && deckName(won[0]); return isDraw(g) ? 'A draw' : <><span className="u">{list(won.map(seatName))}</span> won{deck && ` with ${deck}`}</>; };
  return (
    <>
      <ul className="games">{games.slice(0, show).map((g) => { const rest = g.seats.filter((s) => !s.won), best = g.seats.find((s) => s.won) ?? g.seats[0]; return <li key={g.id}><button type="button" onClick={() => setOpen(g.id)}><Face cards={best.cards} name={seatName(best)} /><span className="who-is"><b className="guest">{line(g)}</b><small>{isDraw(g) ? 'Between' : 'Against'} {list(rest.map(seatName))}</small><small>{[day(g.played), playedName(g.format), g.turns && plural(g.turns, 'turn')].filter(Boolean).join(', ')}</small></span><Icon name="chevron" size={20} /></button></li>; })}</ul>
      {games.length > show && <Button wide onClick={() => setShow(show + 60)}>Show more games</Button>}
      {at && <GameSheet g={at} group={group} onClose={() => setOpen(undefined)} />}
    </>
  );
}

function GameSheet({ g, group, onClose }: { g: Game; group: OpenGroup; onClose: () => void }) {
  const deckName = useDeckName(), [sure, setSure] = useState(false), [bad, setBad] = useState('');
  const by = (s: Seat) => (s.outBy && g.seats[s.outBy - 1] ? `${deckName(s) ? 'k' : 'K'}nocked out by ${seatName(g.seats[s.outBy - 1])}` : '');
  if (sure) return <Confirm title="Delete this game?" danger action="Delete game" onClose={onClose} onConfirm={() => { dropGame(group.id, g.id).then(() => say('Game deleted')).catch((e) => say((e as Error).message)); }}>It disappears for everyone in {group.name}, and no longer counts in the standings. This can’t be undone.</Confirm>;
  return (
    <Sheet title={day(g.played, true)} onClose={onClose} footer={g.mine ? <><Button kind="danger" onClick={() => setSure(true)}>Delete</Button><Button onClick={() => { onClose(); go(`report/${group.id}?game=${g.id}`); }}>Correct it</Button></> : undefined}>
      <p>{[playedName(g.format), g.turns && plural(g.turns, 'turn'), g.minutes && plural(g.minutes, 'minute'), g.ending && ENDINGS[g.ending]?.toLowerCase()].filter(Boolean).join(', ')}.{isDraw(g) && ' It was a draw.'}</p>
      <ol className="deck-rows">{g.seats.map((s) => <li key={s.seat}><Face cards={s.cards} name={seatName(s)} /><span className="who-is"><b className={cx(!s.player && 'guest')}>{seatName(s)}</b><small>{[deckName(s), by(s)].filter(Boolean).join(', ') || (s.guest ? 'Guest' : 'No deck noted')}</small></span>{s.won && <span className="score won"><Icon name="check" size={20} /> Won</span>}</li>)}</ol>
      {g.note && <p className="note-of">{g.note}</p>}
      <p className="hint">Reported by {g.by ?? 'someone who left'}.{!g.mine && ' Only they and the playgroup’s owner can change it.'}</p>
      {bad && <p className="problem" role="alert">{bad}</p>}
    </Sheet>
  );
}

function People({ group, me, onInvite }: { group: OpenGroup; me?: string | null; onInvite: () => void }) {
  const [open, setOpen] = useState<string>(), [bad, setBad] = useState(''), { people } = usePeople();
  const run = (f: () => Promise<unknown>, done: string) => { setBad(''); f().then(() => say(done)).catch((e) => setBad((e as Error).message)); };
  const pal = open && people?.friends.includes(open);
  return (
    <>
      <div className="action-row"><Button kind="main" icon="friends" onClick={onInvite}>Invite people</Button></div>
      {bad && <p className="problem" role="alert">{bad}</p>}
      <ul className="friend-list">{group.members.map((n) => { const row = <><i aria-hidden="true">{n[0].toUpperCase()}</i><span><b>{n}</b><small>{[n === me && 'You', n === group.owner && 'Owner', people?.friends.includes(n) && 'Friend'].filter(Boolean).join(', ')}</small></span></>, can = n !== me && (group.mine || people?.friends.includes(n)); return <li key={n}>{can ? <button type="button" className="friend-row" onClick={() => setOpen(n)}>{row}<Icon name="more" size={20} /></button> : <div className="friend-row">{row}</div>}</li>; })}</ul>
      {group.invited.length > 0 && <section><h2>Invited</h2><ul className="format-list">{group.invited.map((n) => <li key={n}><span>{n}</span><Button kind="quiet" label={`Take back ${n}’s invitation`} onClick={() => run(() => removeMember(group.id, n), 'Invitation taken back')}>Take back</Button></li>)}</ul></section>}
      <p className="hint">People here see each other’s usernames, and every game with the decks written down for it. They don’t see your collection or decks unless you share those as a friend.</p>
      {open && <Sheet title={open} onClose={() => setOpen(undefined)}>
        {pal && <MenuItem icon="friends" onClick={() => go(`friend/${open}`)}>See what they share</MenuItem>}
        {group.mine && <MenuItem icon="star" detail="They can then rename the group, and change any game" onClick={() => { setOpen(undefined); run(() => handOver(group.id, open), `${open} owns the playgroup now`); }}>Make owner</MenuItem>}
        {group.mine && <MenuItem icon="close" danger detail="The games they played stay" onClick={() => { setOpen(undefined); run(() => removeMember(group.id, open), `${open} was taken out`); }}>Take out of the playgroup</MenuItem>}
      </Sheet>}
    </>
  );
}

function InviteSheet({ group, onClose }: { group: OpenGroup; onClose: () => void }) {
  const friends = (usePeople().people?.friends ?? []).filter((n) => !group.members.includes(n) && !group.invited.includes(n)), [who, setWho] = useState<string[]>([]), [busy, setBusy] = useState(false), [bad, setBad] = useState('');
  const send = async () => { setBusy(true); setBad(''); try { const n = await inviteTo(group.id, who); say(`${plural(n, 'invitation')} sent`); onClose(); } catch (e) { setBad((e as Error).message); setBusy(false); } };
  return (
    <Sheet title="Invite people" onClose={onClose} footer={friends.length ? <Button kind="main" wide disabled={busy || !who.length} onClick={() => void send()}>{who.length ? `Invite ${plural(who.length, 'friend')}` : 'Invite friends'}</Button> : undefined}>
      {friends.length > 0 ? <PickFriends from={friends} picked={who} onChange={setWho} /> : <p className="hint">Everyone on your friends list is already here or invited.</p>}
      <section className="share-part"><h3>Invite link</h3><p className="hint">Anyone with this link can join and see the group’s games, so send it only to people you play with.</p><Button icon="share" onClick={() => void shareLink(`Join ${group.name} on MTG Archive`, groupUrl(group.code))}>Send the link</Button></section>
      {bad && <p className="problem" role="alert">{bad}</p>}
    </Sheet>
  );
}

function GroupMenu({ group, onInvite, onClose }: { group: OpenGroup; onInvite: () => void; onClose: () => void }) {
  const [part, setPart] = useState<'' | 'name' | 'leave' | 'delete' | 'link'>(''), [name, setName] = useState(group.name), [bad, setBad] = useState(''), alone = group.members.length === 1;
  const run = (f: () => Promise<unknown>, done: string, away?: boolean) => f().then(() => { onClose(); if (away) go('play', { replace: true }); say(done); }).catch((e) => setBad((e as Error).message));
  if (part === 'name') return <Sheet title="Rename playgroup" onClose={onClose} footer={<Button kind="main" wide disabled={!name.trim() || name.trim() === group.name} onClick={() => void run(() => renameGroup(group.id, name.trim()), 'Renamed')}>Save name</Button>}><Field label="Name">{(id) => <input id={id} autoComplete="off" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />}</Field>{bad && <p className="problem" role="alert">{bad}</p>}</Sheet>;
  if (part) return (
    <Sheet title={part === 'link' ? 'Make a new invite link?' : part === 'delete' || alone ? `Delete ${group.name}?` : `Leave ${group.name}?`} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button kind={part === 'link' ? 'main' : 'danger'} onClick={() => void (part === 'link' ? run(() => renewCode(group.id), 'The old link no longer works') : part === 'delete' ? run(() => deleteGroup(group.id), 'Playgroup deleted', true) : run(() => leaveGroup(group.id), alone ? 'Playgroup deleted' : `You left ${group.name}`, true))}>{part === 'link' ? 'Make a new link' : part === 'delete' || alone ? 'Delete playgroup' : 'Leave'}</Button></>}>
      <p>{part === 'link' ? 'The link you’ve sent so far stops working. People already in the group stay in it.' : part === 'delete' || alone ? `Its ${plural(group.games.length, 'game')} and all the stats are deleted${alone ? '' : ' for everyone'}. You can’t undo this. A backup copy may be kept for up to five weeks.` : `The games you played stay, with your username. ${group.mine ? 'Whoever has been here longest becomes the owner. ' : ''}You’ll need a new invitation to come back.`}</p>
      {bad && <p className="problem" role="alert">{bad}</p>}
    </Sheet>
  );
  return (
    <Sheet title={group.name} onClose={onClose}>
      <MenuItem icon="friends" onClick={onInvite}>Invite people</MenuItem>
      {group.mine && <MenuItem icon="edit" onClick={() => setPart('name')}>Rename</MenuItem>}
      {group.mine && <MenuItem icon="history" detail="If the old one ended up with someone it shouldn’t have" onClick={() => setPart('link')}>Make a new invite link</MenuItem>}
      {!alone && <MenuItem icon="close" onClick={() => setPart('leave')}>Leave</MenuItem>}
      {group.mine && <MenuItem icon="trash" danger onClick={() => setPart('delete')}>Delete playgroup</MenuItem>}
    </Sheet>
  );
}
