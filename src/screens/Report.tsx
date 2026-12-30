// Writing down how a game went, or correcting it.
import { useEffect, useState } from 'react';
import { RULES } from '../core/formats.ts';
import { ENDINGS, outcome, seatName, type Ending, type Game } from '../core/pod.ts';
import { dropWaiting, getTable, loadGroup, reportGame, setTable, useGroups, useMe, type OpenGroup } from '../store/groups.ts';
import { newId } from '../store/store.ts';
import { Button, Chip, Empty, Field, Header, say, Select, useKept } from '../ui/parts.tsx';
import { back, go } from '../ui/router.ts';
import { sit, SeatPicker, type Sat } from '../ui/seats.tsx';

export const PLAYED: [string, string][] = [['commander', 'Commander'], ...Object.entries(RULES).filter(([k]) => k !== 'commander').map(([k, r]) => [k, r.name] as [string, string]), ['draft', 'Draft or sealed'], ['casual', 'Casual']];
export const playedName = (f: string) => PLAYED.find(([k]) => k === f)?.[1] ?? 'Casual';
/** Today where the person is, as it's written in a game. */
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

interface Draft { id: string; played: string; format: string; minutes: string; turns: string; ending: '' | Ending; note: string; seats: Sat[] }
const fromGame = (g: Game): Draft => ({ id: g.id, played: g.played, format: g.format, minutes: `${g.minutes ?? ''}`, turns: `${g.turns ?? ''}`, ending: g.ending ?? '', note: g.note ?? '', seats: g.seats.map((s) => sit({ player: s.player, guest: s.guest, deck: s.deck, cards: s.cards, won: s.won, outBy: s.outBy })) });
function fresh(g: OpenGroup, me: string | null | undefined): Draft {
  return { id: newId(), played: today(), format: g.games[0]?.format ?? 'commander', minutes: '', turns: '', ending: '', note: '', seats: me && g.members.includes(me) ? [sit({ player: me })] : [] };
}
function fromTable(g: OpenGroup, me: string | null | undefined): Draft {
  const t = getTable();
  if (!t || t.group !== g.id) return fresh(g, me);
  const o = outcome(t, Date.now());
  return { ...fresh(g, me), played: today(new Date(t.began)), format: t.format, minutes: `${o.minutes}`, turns: `${o.turns}`, ending: o.ending ?? '', seats: o.seats.map((s) => sit(s)) };
}

export function ReportPage({ id, game, table, waiting }: { id: string; /** A game to correct. */ game?: string; /** Fill it in from the game on this device. */ table?: boolean; /** A report that hasn't been sent, or was turned down. */ waiting?: string }) {
  const { open, waiting: box, error } = useGroups(), group = open[id], { me, sure } = useMe();
  useEffect(() => { void loadGroup(id); }, [id]);
  const old = game ? group?.games.find((g) => g.id === game) : undefined, kept = waiting ? box.find((w) => w.report.id === waiting)?.report : undefined;
  if (group && !sure) return <><Header title="Report a game" backTo={`group/${id}`} /><main><p className="hint" role="status">Loading.</p></main></>;
  if (!group || (game && !old)) return <><Header title="Report a game" backTo={`group/${id}`} /><main>{group === undefined && !error ? <p className="hint" role="status">Loading.</p> : <Empty title={group ? 'That game isn’t here anymore' : 'This playgroup couldn’t be opened'} action={<Button onClick={() => go('account')}>Go to your account</Button>}>{error}</Empty>}</main></>;
  return <Form key={game ?? waiting ?? ''} group={group} edit={!!old} from={() => (old ? fromGame(old) : kept ? fromGame({ ...kept, mine: true, seats: kept.seats.map((s, i) => ({ cards: [], won: false, ...s, seat: i + 1 })) } as Game) : table ? fromTable(group, me) : fresh(group, me))} table={table} keep={`report-${id}-${game ?? waiting ?? (table ? `table-${getTable()?.began}` : 'new')}`} />;
}

function Form({ group, edit, from, table, keep }: { group: OpenGroup; edit: boolean; from: () => Draft; table?: boolean; keep: string }) {
  const [start] = useState(from), [kept, setKept] = useKept<Draft | null>(keep, null), d = kept ?? start;
  const [busy, setBusy] = useState(false), [bad, setBad] = useState('');
  const set = (c: Partial<Draft>) => { setBad(''); setKept({ ...d, ...c }); };
  const last = group.games[0], same = !edit && !table && last && d.seats.length < 2, winners = d.seats.filter((s) => s.won), [drawn, setDrawn] = useState(edit && !start.seats.some((s) => s.won));
  const win = (key: string) => { setDrawn(false); set({ seats: d.seats.map((s) => (s.key === key ? { ...s, won: !s.won, outBy: undefined } : s)) }); };
  const whole = (t: string) => { const n = Math.round(Number(t)); return t.trim() && n > 0 ? n : undefined; };
  const problem = d.seats.length < 2 ? 'Choose at least two players.' : !winners.length && !drawn ? 'Choose who won, or a draw.' : winners.length === d.seats.length ? 'Somebody has to have lost. For a draw, choose Draw.' : '';
  const save = async () => {
    if (problem) { setBad(problem); return; }
    setBusy(true); setBad('');
    try {
      const how = await reportGame(group.id, { id: d.id, played: d.played, format: d.format, minutes: whole(d.minutes), turns: whole(d.turns), ending: drawn ? undefined : d.ending || undefined, note: d.note.trim() || undefined,
        seats: d.seats.map((s) => ({ player: s.player, guest: s.guest, gone: !s.player && !s.guest, deck: s.deck, cards: s.cards, won: s.won, outBy: s.won ? undefined : s.outBy })) });
      setKept(null);
      if (table) setTable(null);
      say(how === 'kept' ? 'Saved here. It’ll be sent when you’re online.' : edit ? 'Game corrected' : 'Game reported');
      go(`group/${group.id}`, { replace: true });
    } catch (e) { setBad((e as Error).message); setBusy(false); }
  };
  return (
    <>
      <Header title={edit ? 'Correct a game' : 'Report a game'} sub={group.name} backTo={`group/${group.id}`} />
      <main className="report">
        <section><h2>Who played</h2>
          {same && <Button icon="history" onClick={() => set({ seats: last.seats.filter((s) => s.guest || (s.player && group.members.includes(s.player))).map((s) => sit({ player: s.player, guest: s.guest, deck: s.deck, cards: s.cards })), format: last.format })}>Same table as last time</Button>}
          <SeatPicker group={group} seats={d.seats} onChange={(seats) => set({ seats })} />
        </section>
        {d.seats.length > 1 && <section><h2>Who won</h2>
          <div className="chips" role="group" aria-label="Who won">{d.seats.map((s) => <Chip key={s.key} on={s.won} onClick={() => win(s.key)}>{seatName(s)}</Chip>)}<Chip on={drawn} onClick={() => { setDrawn(!drawn); set({ seats: d.seats.map((s) => ({ ...s, won: false })) }); }}>Draw</Chip></div>
          <p className="hint">If a team won, choose everyone on it.</p>
        </section>}
        <section><h2>Details</h2><p className="hint">All optional. Whatever you fill in shows up in the stats.</p>
          <div className="two">
            <Field label="Date">{(id) => <input id={id} type="date" required max={today()} value={d.played} onChange={(e) => e.target.value && set({ played: e.target.value })} />}</Field>
            <Select label="Format" value={d.format} options={PLAYED} onChange={(format) => set({ format })} />
            <Field label="Turns">{(id) => <input id={id} type="number" inputMode="numeric" min={1} max={200} value={d.turns} onChange={(e) => set({ turns: e.target.value })} />}</Field>
            <Field label="Minutes">{(id) => <input id={id} type="number" inputMode="numeric" min={1} max={1440} value={d.minutes} onChange={(e) => set({ minutes: e.target.value })} />}</Field>
          </div>
          {!drawn && <Select label="How it was won" value={d.ending} options={[['', 'Not noted'], ...Object.entries(ENDINGS) as [Ending, string][]]} onChange={(ending) => set({ ending })} />}
          {winners.length > 0 && d.seats.length > 2 && <div className="two">{d.seats.map((s, i) => !s.won && <Select key={s.key} label={`Who knocked out ${seatName(s)}`} value={`${s.outBy ?? ''}`} options={[['', 'Not noted'], ...d.seats.flatMap((x, k) => (k === i ? [] : [[`${k + 1}`, seatName(x)] as [string, string]]))]} onChange={(v) => set({ seats: d.seats.map((x) => (x === s ? { ...x, outBy: Number(v) || undefined } : x)) })} />)}</div>}
          <Field label="Note">{(id) => <textarea id={id} rows={3} maxLength={500} placeholder="The play everyone will bring up next time" value={d.note} onChange={(e) => set({ note: e.target.value })} />}</Field>
        </section>
        {bad && <p className="problem" role="alert">{bad}</p>}
        <Button kind="main" wide disabled={busy} onClick={() => void save()}>{busy ? 'One moment' : edit ? 'Save correction' : 'Report game'}</Button>
        {edit ? null : <Button kind="quiet" onClick={() => { setKept(null); if (keep.includes(d.id)) dropWaiting(d.id); back(`group/${group.id}`); }}>Discard</Button>}
      </main>
    </>
  );
}
