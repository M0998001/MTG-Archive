// Evenings a playgroup has planned, and who's coming.
import { useState } from 'react';
import { calendarFile, partsOf, startsAt, usualNight, whenOf, whoSaid } from '../core/nights.ts';
import { answerNight, dropNight, planNight, type Coming, type Night, type OpenGroup } from '../store/groups.ts';
import { newId } from '../store/store.ts';
import { Button, Confirm, Field, giveFile, plural, say, Segmented, Sheet } from '../ui/parts.tsx';

const names = (l: string[], me?: string) => l.map((n) => (n === me ? 'you' : n)).sort((a, b) => Number(b === 'you') - Number(a === 'you')).join(', ');

export function Nights({ group, nights, me }: { group: OpenGroup; nights: Night[]; me?: string }) {
  const [all, setAll] = useState(false), [plan, setPlan] = useState<Night | 'new'>();
  return (
    <section className="nights">
      {(all ? nights : nights.slice(0, 1)).map((n) => <NightCard key={n.id} n={n} group={group} me={me} onChange={() => setPlan(n)} />)}
      <div className="action-row">
        {nights.length > 1 && !all && <Button onClick={() => setAll(true)}>{plural(nights.length - 1, 'more night')}</Button>}
        <Button icon="calendar" onClick={() => setPlan('new')}>{nights.length ? 'Plan another night' : 'Plan a game night'}</Button>
      </div>
      {plan && <Planner group={group} old={plan === 'new' ? undefined : nights.find((n) => n.id === plan.id) ?? plan} onClose={() => setPlan(undefined)} />}
    </section>
  );
}

function NightCard({ n, group, me, onChange }: { n: Night; group: OpenGroup; me?: string; onChange: () => void }) {
  const [busy, setBusy] = useState(false), [bad, setBad] = useState(''), who = whoSaid(group.members, n.answers), over = Date.parse(n.starts) < Date.now();
  const answer = async (a: Coming) => { setBusy(true); setBad(''); try { if (!(await answerNight(group.id, n.id, a))) say('That night was called off'); } catch (e) { setBad((e as Error).message); } setBusy(false); };
  return (
    <div className="panel night">
      <div><h2>{whenOf(n.starts)}</h2>{n.place && <p>{n.place}</p>}{n.note && <p className="hint">{n.note}</p>}</div>
      {!over && <Segmented label="Are you coming?" value={(n.my ?? '') as Coming} onChange={(a) => { if (!busy) void answer(a); }} options={[['yes', 'I’m coming'], ['maybe', 'Maybe'], ['no', 'Can’t']]} />}
      <dl className="answers">
        {([['Coming', who.yes], ['Maybe', who.maybe], ['Can’t', who.no], ['No answer', who.quiet]] as const).map(([k, l]) => l.length > 0 && <div key={k}><dt>{k}</dt><dd>{names(l, me)}</dd></div>)}
      </dl>
      {bad && <p className="problem" role="alert">{bad}</p>}
      <div className="action-row"><Button onClick={() => void giveFile('game-night.ics', calendarFile(n, group.name), 'text/calendar')}>Add to calendar</Button>{n.mine && <Button onClick={onChange}>Change</Button>}</div>
    </div>
  );
}

function Planner({ group, old, onClose }: { group: OpenGroup; old?: Night; onClose: () => void }) {
  const [d, setD] = useState(() => ({ ...(old ? partsOf(old.starts) : usualNight()), place: old?.place ?? '', note: old?.note ?? '' })), [id] = useState(() => old?.id ?? newId()), [busy, setBusy] = useState(false), [bad, setBad] = useState(''), [sure, setSure] = useState(false);
  const starts = startsAt(d.date, d.time), moved = !!old && !!starts && Date.parse(starts) !== Date.parse(old.starts);
  const save = async () => {
    if (!starts || Date.parse(starts) < Date.now()) { setBad('Choose a day and time that’s still to come.'); return; }
    setBusy(true); setBad('');
    try { await planNight(group.id, id, { starts, place: d.place, note: d.note }); onClose(); say(old ? 'Game night changed' : `Planned for ${whenOf(starts)}`); } catch (e) { setBad((e as Error).message); setBusy(false); }
  };
  if (sure) return <Confirm title="Call off this game night?" danger action="Call it off" onClose={onClose} onConfirm={() => { dropNight(group.id, id).then(() => say('Game night called off')).catch((e) => say((e as Error).message)); }}>It disappears for everyone in {group.name}. Only people with notifications turned on are told, so let the others know. Anyone who added it to their calendar has to take it out there.</Confirm>;
  return (
    <Sheet title={old ? 'Change game night' : 'Plan a game night'} onClose={onClose} footer={<Button kind="main" wide disabled={busy} onClick={() => void save()}>{busy ? 'One moment' : old ? 'Save changes' : 'Plan it'}</Button>}>
      <div className="two">
        <Field label="Day">{(f) => <input id={f} type="date" required value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} />}</Field>
        <Field label="Time">{(f) => <input id={f} type="time" required value={d.time} onChange={(e) => setD({ ...d, time: e.target.value })} />}</Field>
      </div>
      <Field label="Where">{(f) => <input id={f} autoComplete="off" maxLength={120} placeholder="Optional" value={d.place} onChange={(e) => setD({ ...d, place: e.target.value })} />}</Field>
      <Field label="Note">{(f) => <textarea id={f} rows={2} maxLength={500} placeholder="Optional, such as what to bring" value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} />}</Field>
      <p className="hint">{moved ? 'At a new time, everyone else is asked again.' : 'Everyone in the playgroup sees it and can say if they’re coming. People with notifications turned on are told right away.'}</p>
      {bad && <p className="problem" role="alert">{bad}</p>}
      {old && <Button kind="danger" onClick={() => setSure(true)}>Call it off</Button>}
    </Sheet>
  );
}
