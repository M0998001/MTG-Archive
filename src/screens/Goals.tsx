// Checklists for a set or a list. What's collected is worked out from the cards you own, so ticking one off means logging the card.
import { useMemo, useState } from 'react';
import { goalCsv, goalText } from '../core/exporters.ts';
import { goalRows, goalRule, type GoalRow } from '../core/goals.ts';
import { importAny } from '../core/importers.ts';
import { refOf } from '../core/resolve.ts';
import { newId, save, saveEdited, useData } from '../store/store.ts';
import type { Goal } from '../store/types.ts';
import { useDB } from '../ui/app-context.ts';
import { SetPicker } from '../ui/browse.tsx';
import { CardRow, PrintLine, PrintPicker } from '../ui/cards-ui.tsx';
import { Icon } from '../ui/icons.tsx';
import { Button, Confirm, copyText, cx, Empty, Field, giveFile, Header, IconButton, MenuItem, plural, remScale, say, Segmented, Select, Sheet, useKept, Virtual } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';
import { artUrl } from '../ui/shelf.tsx';
import { WorthALook } from '../ui/build.tsx';

export const GOAL_LIMIT = 2000;

export function Steps({ have, want }: { have: number; want: number }) {
  if (want <= 12) return <span className="steps" aria-hidden="true">{Array.from({ length: want }, (_, i) => <i key={i} className={i < have ? 'yes' : ''} />)}</span>;
  return <span className="steps-long" aria-hidden="true"><i style={{ width: `${(have / want) * 100}%` }} /></span>;
}
function useProgress(goal: Goal) {
  const db = useDB();
  const { entries } = useData();
  return useMemo(() => { const rows = goalRows(db, goal, entries); return { rows, have: rows.filter((r) => r.have).length }; }, [db, goal, entries]);
}

export function GoalCard({ goal }: { goal: Goal }) {
  const { rows, have } = useProgress(goal);
  const left = rows.filter((r) => !r.have), done = rows.length > 0 && !left.length;
  const names = left.slice(0, 2).map((r) => r.name.split(' // ')[0]);
  return (
    <button type="button" className="goal-card" onClick={() => go(`goal/${goal.id}`)}>
      <span className="goal-top"><b>{goal.name}</b><b>{have} / {rows.length}</b></span>
      <Steps have={have} want={rows.length} />
      {done ? <span className="goal-tag"><Icon name="star" size={16} />Complete</span> : <small>{left.length <= 2 ? `${names.join(' and ')} left to find` : `${left.length.toLocaleString()} left to find`}</small>}
    </button>
  );
}

/** A pinned goal, small enough to sit on the first screen. */
export function GoalLink({ goal }: { goal: Goal }) {
  const { rows, have } = useProgress(goal);
  return <button type="button" onClick={() => go(`goal/${goal.id}`)}><Icon name="star" size={18} />{goal.name}<small>{have} / {rows.length}</small></button>;
}

export function Goals() {
  const { goals } = useData();
  const [making, setMaking] = useState(false);
  return (
    <>
      <Header title="Goals" backTo="" actions={<IconButton icon="plus" label="New goal" onClick={() => setMaking(true)} />} />
      <main>
        {goals.length ? goals.map((g) => <GoalCard key={g.id} goal={g} />) : <Empty title="What are you still looking for?" action={<Button kind="main" icon="plus" onClick={() => setMaking(true)}>New goal</Button>}>Choose a set or paste a list. The app works out what you have from your collection and shows what’s left.</Empty>}
        <WorthALook />
      </main>
      {making && <GoalSheet onClose={(id) => { setMaking(false); if (id) go(`goal/${id}`); }} />}
    </>
  );
}

export function GoalPage({ id }: { id: string }) {
  const { goals } = useData();
  const goal = goals.find((g) => g.id === id);
  if (!goal) return <><Header title="Goal" backTo="goals" /><main><Empty title="This goal was deleted" action={<Button onClick={() => go('goals')}>See your goals</Button>} /></main></>;
  return <OneGoal goal={goal} />;
}

function OneGoal({ goal }: { goal: Goal }) {
  const db = useDB();
  const { rows, have } = useProgress(goal);
  const [show, setShow] = useKept<'left' | 'have' | 'all'>(`goal-${goal.id}`, 'left');
  const [sheet, setSheet] = useState<'' | 'menu' | 'edit' | 'export' | 'delete'>('');
  const left = rows.filter((r) => !r.have), done = rows.length > 0 && !left.length;
  const list = show === 'all' ? rows : show === 'have' ? rows.filter((r) => r.have) : left;
  const lost = rows.filter((r) => r.lost);
  const [fix, setFix] = useState<GoalRow>();
  const pin = () => { save([{ ...goal, pinned: goal.pinned ? undefined : true }]); say(goal.pinned ? 'Unpinned' : 'Pinned to your collection'); setSheet(''); };
  return (
    <>
      <Header title={goal.name} backTo="goals" actions={<IconButton icon="more" label="Goal options" onClick={() => setSheet('menu')} />} />
      <main>
        <div className="goal-art" style={{ backgroundImage: artUrl('vesper') }} />
        <div className="goal-sum">
          <span className="goal-top"><b>{have.toLocaleString()} of {rows.length.toLocaleString()} collected</b><span>{rows.length ? Math.floor((have / rows.length) * 100) : 0}%</span></span>
          <Steps have={have} want={rows.length} />
          <small>{goalRule(db, goal)}</small>
        </div>
        {done && <p className="goal-tag"><Icon name="star" size={18} />Complete. You have every card on this goal.</p>}
        {lost.length > 0 && <p className="hint">{plural(lost.length, 'card')} on this goal {lost.length === 1 ? 'isn’t' : 'aren’t'} in the card database right now. {lost.length === 1 ? 'It still counts' : 'They still count'}, and nothing has been swapped in. Tap one to choose another printing.</p>}
        {goal.set && !rows.length && <p className="hint">This set isn’t in the card database right now. The goal picks up where it was if the set comes back.</p>}
        <Segmented label="Show" value={show} onChange={setShow} options={[['left', 'Missing'], ['have', 'Owned'], ['all', 'All']]} />
        {left.length > 0 && show !== 'have' && <Button icon="download" onClick={() => setSheet('export')}>Export the missing list</Button>}
        {list.length ? (
          <Virtual items={list} keyOf={(r) => r.key} rowHeight={76 * remScale()} render={(r) => (r.lost || !r.card || !r.print
            ? <button type="button" className="row lost-row" onClick={() => setFix(r)}><span><b>{r.name}</b><br /><span className="check-me">{[r.lost?.set && `${r.lost.set.toUpperCase()} ${r.lost.num ?? ''}`.trim(), r.card ? 'This printing isn’t in the database' : 'This card isn’t in the database', r.have ? `You own ${r.have}` : 'Still needed'].filter(Boolean).join('. ')}</span></span></button>
            : <CardRow card={r.card} print={r.print} onClick={() => go(`card/${r.card!.oid}?p=${r.print!.id}`)}
              sub={<><PrintLine print={r.print} /><span className={cx(r.have > 0 && 'goal-row-ok')}>{[r.finish && (r.finish === 'foil' ? 'Foil' : 'Regular'), r.have ? `You own ${r.have}` : 'Still needed'].filter(Boolean).join(', ')}</span></>}
              end={r.have ? <span className="tick-yes"><Icon name="check" size={16} /></span> : <span className="tick-none" />} />
          )} />
        ) : <p className="hint">{show === 'have' ? 'None of these are in your collection yet.' : rows.length ? 'Nothing is missing.' : 'This goal has no cards on it.'}</p>}
      </main>
      {sheet === 'menu' && (
        <Sheet title={goal.name} onClose={() => setSheet('')}>
          <MenuItem icon="star" detail={goal.pinned ? undefined : 'Shows its progress on the Collection screen'} onClick={pin}>{goal.pinned ? 'Unpin' : 'Pin'}</MenuItem>
          <MenuItem icon="edit" detail="Name, cards, and what counts" onClick={() => setSheet('edit')}>Edit goal</MenuItem>
          {left.length > 0 && <MenuItem icon="download" onClick={() => setSheet('export')}>Export the missing list</MenuItem>}
          <MenuItem icon="trash" danger onClick={() => setSheet('delete')}>Delete goal</MenuItem>
        </Sheet>
      )}
      {sheet === 'export' && (
        <Sheet title="Export the missing list" onClose={() => setSheet('')}>
          <p className="hint">Only the {plural(left.length, 'card')} you still need.</p>
          <MenuItem icon="list" detail={goal.finish === 'any' ? 'One line per card, with set and number' : 'One line per card, with set, number and foil'} onClick={() => { void copyText(goalText(left), 'List copied'); setSheet(''); }}>Copy as text</MenuItem>
          <MenuItem icon="download" detail="For Excel, Numbers or Google Sheets" onClick={() => { void giveFile(`missing-${new Date().toISOString().slice(0, 10)}.csv`, goalCsv(left), 'text/csv'); setSheet(''); }}>Spreadsheet (CSV)</MenuItem>
        </Sheet>
      )}
      {fix && <RepairSheet goal={goal} row={fix} onClose={() => setFix(undefined)} />}
      {sheet === 'edit' && <GoalSheet goal={goal} onClose={() => setSheet('')} />}
      {sheet === 'delete' && <Confirm title="Delete this goal?" danger action="Delete goal" onClose={() => setSheet('')} onConfirm={() => { const undo = save([], [goal.id]); go('goals', { replace: true }); say(`Deleted ${goal.name}`, 'Undo', undo); }}>Only the checklist goes. Your cards stay as they are.</Confirm>}
    </>
  );
}

/** A card on a list whose printing has left the database. Only the user can put another in its place. */
function RepairSheet({ goal, row, onClose }: { goal: Goal; row: GoalRow; onClose: () => void }) {
  const was = row.lost!;
  const swap = (next: NonNullable<Goal['list']>, what: string) => { const undo = save([{ ...goal, list: next }]); say(what, 'Undo', undo); onClose(); };
  const mine = (x: NonNullable<Goal['list']>[number]) => x.oid === was.oid && x.print === was.print;
  return (
    <Sheet title={row.name} onClose={onClose}>
      <p>{row.card ? 'The printing on this goal isn’t in the card database right now. It may come back with a later update, and your progress with it.' : 'This card isn’t in the card database right now. It may come back with a later update, and your progress with it.'}</p>
      {row.card && <><h3>Use another printing instead</h3><PrintPicker card={row.card} onPick={(p) => swap(goal.list!.map((x) => (mine(x) ? refOf(p) : x)), `Now looking for ${p.set.name} #${p.number}`)} /></>}
      <MenuItem icon="trash" danger onClick={() => swap(goal.list!.filter((x) => !mine(x)), `${row.name} is off the goal`)}>Take it off the goal</MenuItem>
    </Sheet>
  );
}

/** Make or change a goal. `start` fills in a set or list chosen elsewhere. */
export function GoalSheet({ goal: given, start, onClose }: { goal?: Goal; start?: Partial<Goal>; onClose: (id?: string) => void }) {
  const db = useDB();
  const { entries, goals } = useData();
  const [goal] = useState(given), first = goal ?? start;
  const [from, setFrom] = useState<'set' | 'list'>(first?.list ? 'list' : 'set');
  const [set, setSet] = useState(first?.set ?? '');
  const [text, setText] = useState('');
  const [list, setList] = useState(first?.list);
  const [name, setName] = useState(first?.name ?? '');
  const [count, setCount] = useState<Goal['count']>(first?.count ?? 'cards');
  const [variants, setVariants] = useState(first?.variants ?? false);
  const [finish, setFinish] = useState<Goal['finish']>(first?.finish ?? 'any');
  const typed = useMemo(() => { const r = text.trim() ? importAny(db, text) : undefined; return { rows: r?.rows ?? [], left: [...(r?.badQty ?? []), ...(r?.aside ?? [])] }; }, [text, db]);
  const items = list ?? typed.rows.flatMap((r) => (r.print ? [refOf(r.print)] : []));
  const want = { ...(from === 'set' ? { set } : { list: items.slice(0, GOAL_LIMIT) }), count, variants, finish };
  const rows = useMemo(() => (from === 'set' ? set : items.length) ? goalRows(db, want, entries) : [], [db, entries, from, set, text, list, count, variants, finish]);
  const lost = [...typed.rows.filter((r) => !r.print).map((r) => ({ line: r.line, raw: r.raw, hint: r.hint })), ...typed.left.map((r) => ({ line: r.line, raw: r.raw, hint: undefined }))].sort((a, b) => a.line - b.line);
  const title = name.trim() || (from === 'set' ? db.set(set)?.name ?? '' : '');
  const submit = () => {
    const g: Goal = { id: goal?.id ?? newId(), kind: 'goal', name: title, ...want, ...(goal ? (goal.pinned ? { pinned: true } : {}) : { pinned: true }), added: goal?.added ?? Date.now() };
    if (goal && !saveEdited(goal, g)) { say(`${goal.name} was deleted in another tab or on another phone, so nothing was saved`); onClose(); return; }
    if (!goal) save([g]);
    say(goal ? 'Goal saved' : 'Goal pinned to your collection'); onClose(g.id);
  };
  return (
    <Sheet title={goal ? 'Edit goal' : 'New goal'} onClose={() => onClose()} footer={<Button kind="main" wide disabled={!rows.length || !title} onClick={submit}>{goal ? 'Save goal' : 'Create goal'}</Button>}>
      <Segmented label="Cards from" value={from} onChange={setFrom} options={[['set', 'A set'], ['list', 'My own list']]} />
      {from === 'set' ? <SetPicker value={set ? [set] : []} onChange={(v) => setSet(v[v.length - 1] ?? '')} />
        : list ? <p className="where-line"><span>{plural(list.length, 'card')} on the list</span><Button onClick={() => setList(undefined)}>Replace the list</Button></p>
        : <Field label="Cards" hint="One per line. Add a set and number, such as Sol Ring (C21) 263, if the printing matters.">{(id) => <textarea id={id} rows={6} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} autoCapitalize="none" placeholder={'Sol Ring\nCounterspell'} />}</Field>}
      {lost.length > 0 && from === 'list' && <details open><summary>{plural(lost.length, 'line')} didn’t match a card and will be left out</summary><ul>{lost.slice(0, 50).map((r) => <li key={r.line}>{r.raw}{r.hint && <small> Did you mean {r.hint}?</small>}</li>)}</ul></details>}
      <div className="filter-group"><h3>What counts</h3>
        <Segmented label="Count" value={count} onChange={setCount} options={[['cards', 'One of each card'], ['prints', 'One of each printing']]} />
        {from === 'set' && count === 'prints' && <label className="check"><input type="checkbox" checked={variants} onChange={(e) => setVariants(e.target.checked)} /><span>Include showcase, borderless, promo and other variants</span></label>}
        <Select label="Foils" value={finish} onChange={setFinish} options={[['any', 'Any finish counts'], ['foil', 'Only foils count'], ['both', 'Collect regular and foil separately']]} />
      </div>
      <Field label="Name">{(id) => <input id={id} value={name} maxLength={60} placeholder={from === 'set' ? db.set(set)?.name ?? 'Named after the set' : 'Cube staples'} onChange={(e) => setName(e.target.value)} />}</Field>
      {rows.length > 0 && <p role="status"><b>{rows.filter((r) => r.have).length.toLocaleString()} of {rows.length.toLocaleString()}</b> already in your collection. {goalRule(db, want)}</p>}
      {items.length > GOAL_LIMIT && from === 'list' && <p className="problem">A goal holds up to {GOAL_LIMIT.toLocaleString()} cards, so the rest will be left out.</p>}
      {!goal && goals.some((g) => from === 'set' && g.set === set && set) && <p className="hint">You already have a goal for this set. This makes another.</p>}
    </Sheet>
  );
}
