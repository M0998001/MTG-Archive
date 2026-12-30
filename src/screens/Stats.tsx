import { useMemo, useState } from 'react';
import { COLOR_NAME } from '../core/cards.ts';
import { NO_FILTERS } from '../core/query.ts';
import { collectionStats } from '../core/stats.ts';
import { checkDeck, formatName } from '../core/formats.ts';
import { useData } from '../store/store.ts';
import { CONDITION_NAME, type Condition, type Entry } from '../store/types.ts';
import { useDB } from '../ui/app-context.ts';
import { FINISH_NAME } from '../ui/cards-ui.tsx';
import { Bars, Columns } from '../ui/charts.tsx';
import { Button, Empty, Header, keepFor, plural, Segmented, SetIcon } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';
import { NEW_RULE } from '../core/rule.ts';
import { GoalSheet } from './Goals.tsx';
import type { Finish } from '../core/cards.ts';

function byDecade(years: { key: string; n: number }[]) {
  const m = new Map<string, number>();
  for (const y of years) { const d = `${y.key.slice(0, 3)}0s`; m.set(d, (m.get(d) ?? 0) + y.n); }
  return [...m].map(([key, n]) => ({ key, n }));
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function CollectionStatsView({ entries, mine }: { entries: Entry[]; /** These are the user's own cards, so the missing ones can be listed. */ mine?: boolean }) {
  const db = useDB();
  const s = useMemo(() => collectionStats(db, entries), [db, entries]);
  const { goals } = useData();
  const [goal, setGoal] = useState('');
  const [allSets, setAllSets] = useState(false);
  const sets = allSets ? s.sets : s.sets.slice(0, 8);
  const missing = (code: string) => { keepFor('search-rule', { ...NEW_RULE, text: `s:${code} -is:owned unique:prints include:extras order:set` }); go('search'); };
  const open = mine ? (q: string) => { keepFor('collection-text', q); keepFor('collection-filters', NO_FILTERS); go(''); } : undefined;
  const on = (q: (key: string) => string) => open && ((key: string) => open(q(key)));
  const decade = s.byYear.length > 12;
  const years = decade ? byDecade(s.byYear) : s.byYear;
  return (
    <>
      <dl className="facts">
        <div><dt>Cards</dt><dd>{s.copies.toLocaleString()}</dd></div>
        <div><dt>Different cards</dt><dd>{s.cards.toLocaleString()}</dd></div>
        <div><dt>Foil or etched</dt><dd>{s.foils.toLocaleString()}</dd></div>
        <div><dt>Sets</dt><dd>{s.sets.length.toLocaleString()}</dd></div>
      </dl>
      {s.unknown > 0 && <p className="problem">{plural(s.unknown, 'card')} can’t be found in the current card database, so {s.unknown === 1 ? 'it isn’t' : 'they aren’t'} counted below.</p>}
      <section><h2>Colors</h2><p className="hint">Not counting lands</p><Bars title="Cards by color" total={s.byColor.reduce((n, x) => n + x.n, 0)} bars={s.byColor.map((x) => ({ ...x, label: x.key === 'multi' ? 'Multicolor' : COLOR_NAME[x.key], color: `bar-${x.key}` }))} onOpen={on((k) => `${k === 'multi' ? 'is:multicolor' : k === 'C' ? 'is:colorless' : `c=${k.toLowerCase()}`} -kind:land`)} /></section>
      <section><h2>Types</h2><Bars title="Cards by type" total={s.copies - s.unknown} bars={s.byType.map((x) => ({ ...x, label: x.key }))} onOpen={on((k) => `kind:${k.toLowerCase()}`)} /></section>
      <section><h2>Rarity</h2><Bars title="Cards by rarity" total={s.copies - s.unknown} bars={s.byRarity.map((x) => ({ ...x, label: cap(x.key) }))} onOpen={on((k) => `r:${k}`)} /></section>
      <section><h2>Mana value</h2><p className="hint">Not counting lands</p><Columns title="Cards at each mana value" values={s.curve} labels={['0', '1', '2', '3', '4', '5', '6', '7+']} onOpen={open && ((i) => open(`${i < 7 ? `mv>=${i} mv<${i + 1}` : 'mv>=7'} -kind:land -is:extra`))} /></section>
      <section><h2>Set progress</h2><p className="hint">Different printings you own out of every paper printing in the set</p>
        <ul className="set-progress">{sets.map((x) => (
          <li key={x.code}><span className="set-name"><SetIcon set={db.set(x.code)!} /><span>{x.name}</span></span>
            <span className="bar-track"><span className="bar" style={{ width: `${(x.owned / x.total) * 100}%` }} /></span><span className="bar-value">{x.owned} of {x.total}</span>{mine && <span className="set-do">{x.owned < x.total && <button type="button" className="link" aria-label={`Show what’s missing from ${x.name}`} onClick={() => missing(x.code)}>See missing</button>}{!goals.some((g) => g.set === x.code) && <button type="button" className="link" aria-label={`Set a goal for ${x.name}`} onClick={() => setGoal(x.code)}>Set goal</button>}</span>}</li>
        ))}</ul>
        {goal && <GoalSheet start={{ set: goal, count: 'prints', variants: true }} onClose={(id) => { setGoal(''); if (id) go(`goal/${id}`); }} />}
        {s.sets.length > 8 && <Button kind="quiet" onClick={() => setAllSets(!allSets)}>{allSets ? 'Show fewer' : `Show all ${s.sets.length} sets`}</Button>}
      </section>
      <section><h2>{decade ? 'Decade printed' : 'Year printed'}</h2><Columns title="Cards by when they were printed" values={years.map((y) => y.n)} labels={years.map((y) => y.key)} onOpen={open && ((i) => { const y = parseInt(years[i].key, 10); open(decade ? `year>=${y} year<${y + 10}` : `year=${y}`); })} /></section>
      <section><h2>Finish</h2><Bars title="Cards by finish" bars={s.byFinish.map((x) => ({ ...x, label: FINISH_NAME[x.key as Finish] }))} onOpen={on((k) => `finish:${k}`)} /></section>
      {s.byCondition.length > 1 && <section><h2>Condition</h2><Bars title="Cards by condition" bars={s.byCondition.map((x) => ({ ...x, label: CONDITION_NAME[x.key as Condition] }))} onOpen={on((k) => `cond:${k.toLowerCase()}`)} /></section>}
    </>
  );
}

/** Two sides of one page: what the collection is made of, and what it sells for. */
export function StatsHeader({ at }: { at: 'stats' | 'value' }) {
  return <Header title="Stats" backTo=""><Segmented text label="Stats" value={at} onChange={(to) => go(to, { replace: true })} options={[['stats', 'Overview'], ['value', 'Value']]} /></Header>;
}

export function Stats() {
  const db = useDB();
  const data = useData();
  return (
    <>
      <StatsHeader at="stats" />
      <main className="stats">
        {data.entries.length ? <CollectionStatsView mine entries={data.entries} /> : <Empty title="No numbers yet" action={<Button kind="main" icon="scan" onClick={() => go('scan')}>Scan cards</Button>}>Log some cards and this page shows what your collection is made of.</Empty>}
        {data.decks.length > 0 && (
          <section><h2>Decks</h2>
            <ul className="format-list">{data.decks.map((d) => { const c = checkDeck(db, d.cards, d.format); return <li key={d.id}><button type="button" className="link" onClick={() => go(`deck/${d.id}`)}>{d.name}</button><span className={c.legal ? 'ok' : 'muted'}>{c.legal ? `Legal in ${formatName(d.format)}` : `${formatName(d.format)}, not legal yet`}</span></li>; })}</ul>
          </section>
        )}
      </main>
    </>
  );
}
