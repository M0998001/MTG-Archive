// The cards someone is looking for, and the friends who have them.
import { useEffect, useMemo, useState } from 'react';
import { FINISH_NAME, CardRow } from '../ui/cards-ui.tsx';
import { importAny } from '../core/importers.ts';
import { useCloud } from '../store/cloud.ts';
import { loadPeople, usePeople, type Match, type Spot } from '../store/people.ts';
import { useData, wantMore } from '../store/store.ts';
import { CONDITION_NAME, type Condition } from '../store/types.ts';
import { useDB, useEnv } from '../ui/app-context.ts';
import { SearchField } from '../ui/find.tsx';
import { Button, Empty, Field, Header, IconButton, plural, say, Segmented, Sheet, Stepper, useKept } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';
import { spotText } from '../ui/visibility.tsx';

export const matchCount = (l: Match[], way: Match['way']) => new Set(l.filter((m) => m.way === way).map((m) => m.oid)).size;

export function Wants() {
  const { matches } = usePeople(), cloud = useCloud();
  const [tab, setTab] = useKept<'mine' | 'theirs'>('wants-tab', 'mine');
  useEffect(() => { void loadPeople(); }, [cloud.session?.userId]);
  const n = matchCount(matches, 'want');
  return (
    <>
      <Header title="Wants" backTo=""><Segmented label="Whose wants" value={tab} onChange={setTab} options={[['mine', 'Cards I want'], ['theirs', n ? `Friends want (${n})` : 'Friends want']]} /></Header>
      <main>{tab === 'mine' ? <Mine /> : <Theirs />}</main>
    </>
  );
}

function Mine() {
  const db = useDB(), env = useEnv(), { wants, owned } = useData(), { matches } = usePeople(), cloud = useCloud();
  const [text, setText] = useState('');
  const [pasting, setPasting] = useState(false);
  const have = useMemo(() => { const m = new Map<string, Match[]>(); for (const x of matches) if (x.way === 'have') m.set(x.oid, [...(m.get(x.oid) ?? []), x]); return m; }, [matches]);
  const add = (oid: string, name: string) => { const undo = wantMore([{ oid, name, by: 1 }]); say(`${name} is on your wants`, 'Undo', undo); setText(''); };
  // What a friend has comes first, because that's what can be acted on.
  const list = [...wants].sort((a, b) => Number(have.has(b.id)) - Number(have.has(a.id)) || a.name.localeCompare(b.name));
  return (
    <>
      <div className="want-add"><SearchField value={text} onChange={setText} placeholder="Add a card you want" env={env} onPick={(s) => add(s.card.oid, s.card.name)} /><IconButton icon="list" label="Paste a list" onClick={() => setPasting(true)} /></div>
      {!wants.length ? <Empty title="What are you looking for?" action={<Button icon="list" onClick={() => setPasting(true)}>Paste a list</Button>}>Add the cards you want. When a friend has one in a trade binder or a collection you can see, you’ll both see it here.</Empty>
        : <>
          {!cloud.session && cloud.configured && <div className="notice"><p>Sign in to find out which friends have these.</p><Button onClick={() => go('account')}>Go to Account</Button></div>}
          <p className="hint" role="status">{plural(wants.length, 'card')} wanted{cloud.session ? have.size ? `. Friends have ${have.size} of them.` : '. No friend is showing any of them yet.' : '.'}</p>
          {list.map((w) => {
            const card = db.card(w.id), had = have.get(w.id) ?? [], own = owned.get(w.id);
            const step = <Stepper label={`How many ${w.name}`} value={w.qty} max={999} onChange={(n) => { const undo = wantMore([{ oid: w.id, name: w.name, by: n - w.qty }]); if (n <= 0) say(`${w.name} is off your wants`, 'Undo', undo); }} />;
            return (
              <div key={w.id} className="want">
                {card ? <CardRow card={card} print={db.defaultPrinting(card)} onClick={() => go(`card/${w.id}`)} sub={<span>{own ? `You own ${own}` : card.type}</span>} end={null} /> : <p><b>{w.name}</b></p>}
                <div className="want-foot">{had.length ? <Who list={had} /> : <span />}{step}</div>
              </div>
            );
          })}
        </>}
      {pasting && <PasteSheet onClose={() => setPasting(false)} />}
    </>
  );
}

function Theirs() {
  const db = useDB(), { matches, people } = usePeople(), cloud = useCloud();
  const cards = useMemo(() => { const m = new Map<string, Match[]>(); for (const x of matches) if (x.way === 'want') m.set(x.oid, [...(m.get(x.oid) ?? []), x]); return [...m]; }, [matches]);
  if (!cards.length) return <Empty title="Nothing to trade yet" action={!cloud.session ? <Button onClick={() => go('account')}>Go to Account</Button> : !people?.friends.length ? <Button icon="friends" onClick={() => go('account')}>Add friends</Button> : undefined}>When a friend wants a card you have in a trade binder or a public collection, it shows up here and on their wants. Private cards are never mentioned to them.</Empty>;
  return <>{cards.map(([oid, l]) => {
    const card = db.card(oid);
    return <div key={oid} className="want">{card ? <CardRow card={card} print={db.defaultPrinting(card)} onClick={() => go(`card/${oid}`)} sub={<span>{l.map((m) => `${m.friend} wants ${m.qty}`).join(', ')}</span>} end={null} /> : <p><b>{l[0].name}</b></p>}<p className="hint">You have {l[0].spots.reduce((n, s) => n + s.qty, 0)} they can see: {[...new Set(l[0].spots.map((s) => spotText(s).replace('their', 'your')))].join(', ')}.</p></div>;
  })}</>;
}

const spotLine = (s: Spot) => `${[s.qty, s.finish !== 'nonfoil' && FINISH_NAME[s.finish as 'foil']?.toLowerCase(), CONDITION_NAME[s.condition as Condition]?.toLowerCase()].filter(Boolean).join(' ')}, ${spotText(s)}`;
/** Which friends have a card, and where. */
export function Who({ list }: { list: Match[] }) {
  return <ul className="who">{list.map((m) => <li key={m.friend}><b>{m.friend}</b> has {m.spots.slice(0, 3).map(spotLine).join('; ')}{m.spots.length > 3 && ` and ${m.spots.length - 3} more`}</li>)}</ul>;
}

function PasteSheet({ onClose }: { onClose: () => void }) {
  const db = useDB();
  const [text, setText] = useState('');
  const read = useMemo(() => { const r = text.trim() ? importAny(db, text) : undefined; return { ok: (r?.rows ?? []).filter((x) => x.print), lost: [...(r?.rows ?? []).filter((x) => !x.print), ...(r?.badQty ?? []), ...(r?.aside ?? [])] }; }, [text, db]);
  const n = read.ok.reduce((k, r) => k + r.qty, 0);
  const add = () => { const undo = wantMore(read.ok.map((r) => ({ oid: r.print!.card.oid, name: r.print!.card.name, by: r.qty }))); say(`Added ${plural(n, 'card')} to your wants`, 'Undo', undo); onClose(); };
  return (
    <Sheet title="Paste a list" onClose={onClose} footer={<Button kind="main" wide disabled={!n} onClick={add}>{n ? `Add ${plural(n, 'card')}` : 'Add cards'}</Button>}>
      <Field label="Cards you want" hint="One on each line, with a number in front if you want more than one.">{(id) => <textarea id={id} rows={8} autoCapitalize="none" spellCheck={false} placeholder={'2 Lightning Bolt\nSol Ring'} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
      {read.lost.length > 0 && <p className="problem">Not recognized, so not added: {read.lost.slice(0, 8).map((x) => x.raw).join(', ')}{read.lost.length > 8 && ` and ${read.lost.length - 8} more`}.</p>}
    </Sheet>
  );
}
