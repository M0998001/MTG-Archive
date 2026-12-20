// Things two devices changed differently. One version is in use; the other waits here until the user chooses.
import { useState } from 'react';
import { binderLabel } from '../core/binders.ts';
import { formatName } from '../core/formats.ts';
import { placeText } from '../core/places.ts';
import { askedAbout, lineId, openClashes, otherCount } from '../store/merge.ts';
import { candidates, settle, settleOwed, useData } from '../store/store.ts';
import { CONDITION_NAME, LANGS, BOARD_NAME, type Clash, type Condition, type Deck, type Entry, type Item, type Place } from '../store/types.ts';
import { FINISH_BIT, FINISHES, type Finish } from '../core/cards.ts';
import { ruleName, type Rule } from '../core/rule.ts';
import { NO_BINDER, useDB, useEnv } from './app-context.ts';
import { FINISH_NAME } from './cards-ui.tsx';
import { Button, plural, say, Sheet } from './parts.tsx';

const FIELD: Record<string, string> = { print: 'Printing', finish: 'Finish', condition: 'Condition', lang: 'Language', binder: 'Binder', qty: 'Copies', name: 'Name', format: 'Format', rule: 'What it looks for' };
const copies = (n: number) => (n ? plural(n, 'copy', 'copies') : 'None, remove it');

/** @param only show just the questions about one card, on its own page */
export function Decisions({ only }: { only?: string } = {}) {
  const db = useDB();
  const env = useEnv();
  const { entries, binders, decks, goals, searches, tags, emptied } = useData();
  const [open, setOpen] = useState(false);
  const about = (d: Item) => !only || (d.kind === 'entry' && d.oid === only);
  const owed = emptied.filter((e) => e.qty < 0 && about(e));
  const list = [...entries, ...emptied, ...binders, ...decks, ...goals, ...searches, ...tags].filter((d) => d.clash?.length && about(d)).flatMap((d) => openClashes(d).map((c) => ({ d, c })));
  const all = list.length + owed.length;
  if (!all) return null;
  const title = (d: Item, c: Clash) => {
    const line = d.kind === 'deck' && c.field === 'qty' ? d.cards.find((x) => lineId(x) === c.line) : undefined;
    if (line) return `${db.card(line.oid)?.name ?? line.name ?? 'Unknown card'} in ${(d as Deck).name}${line.board === 'main' ? '' : `, ${BOARD_NAME[line.board].toLowerCase()}`}`;
    return d.kind === 'entry' ? db.card(d.oid)?.name ?? d.name ?? 'Unknown card' : d.name;
  };
  const word = (field: string, v: unknown): string => {
    if (field === 'print') { const p = db.printById(String(v)); return p ? `${p.set.name} #${p.number}` : 'Unknown printing'; }
    if (field === 'finish') return FINISH_NAME[v as Finish];
    if (field === 'condition') return CONDITION_NAME[v as Condition];
    if (field === 'lang') return LANGS[String(v)] ?? String(v);
    if (field === 'binder') return v ? binders.filter((b) => b.id === v).map((b) => binderLabel(b, binders))[0] ?? 'A binder that’s gone' : NO_BINDER;
    if (field === 'format') return formatName(String(v));
    if (field === 'rule') return ruleName(v as Rule, env) || 'Every card';
    return String(v);
  };
  /** A binder and the pocket in it are one answer. */
  const value = (c: Clash, x: Record<string, unknown>) => [word(c.field, x[c.field]), c.field === 'binder' && x.place ? placeText(x.place as Place) : ''].filter(Boolean).join(' · ');
  const answer = (d: Item, c: Clash, other: boolean) => (c.field === 'qty' ? copies(other ? otherCount(d, c) : askedAbout(d, c)!.qty) : value(c, other ? c.other : d as unknown as Record<string, unknown>));
  const choose = (d: Item, c: Clash, other: boolean, label: string, finish?: Finish) => { if (all === 1) setOpen(false); const undo = settle(d.id, c, other, finish); say(`${FIELD[c.field]}: ${label}`, 'Undo', undo); };
  /** The answers that are possible. A printing that doesn't come in the finish logged is offered in each one it does come in, so nobody's finish is changed without asking. */
  const choices = (d: Item, c: Clash): { label: string; other: boolean; finish?: Finish }[] => {
    if (d.kind !== 'entry' || (c.field !== 'print' && c.field !== 'finish')) return [false, true].map((other) => ({ label: answer(d, c, other), other }));
    const p = db.printById(String(c.field === 'print' ? c.other.print : d.print)), want = (c.other.finish ?? d.finish) as Finish, made = !p || !!(p.finishes & FINISH_BIT[want]);
    if (c.field === 'finish') return [{ label: answer(d, c, false), other: false }, ...(made ? [{ label: answer(d, c, true), other: true }] : [])];
    const each = made ? [want] : FINISHES.filter((f) => p!.finishes & FINISH_BIT[f]), named = !made || c.other.finish !== undefined, full = (x: string, f: Finish) => (named ? `${x}, ${FINISH_NAME[f].toLowerCase()}` : x);
    return [{ label: full(answer(d, c, false), d.finish), other: false }, ...each.map((f) => ({ label: full(answer(d, c, true), f), other: true, ...(f !== d.finish || named ? { finish: f } : {}) }))];
  };
  return (
    <>
      <div className="notice"><p>{list.length > 0 && `${plural(list.length, 'detail')} ${list.length === 1 ? 'was' : 'were'} changed differently on two devices. Both versions are kept until you choose. `}{owed.length > 0 && `${plural(owed.length, 'card')} ${owed.length === 1 ? 'was' : 'were'} moved in two places at once, and there weren’t enough copies for both.`}</p><Button onClick={() => setOpen(true)}>Choose</Button></div>
      {open && (
        <Sheet title="Which is right?" onClose={() => setOpen(false)}>
          {owed.map((e) => { const there = candidates(e), k = -e.qty; return (
            <div key={e.id} className="filter-group owed" role="group" aria-label={`${db.card(e.oid)?.name ?? e.name ?? 'Unknown card'}, copies moved twice`}>
              <h3>{db.card(e.oid)?.name ?? e.name ?? 'Unknown card'}: {plural(k, 'copy', 'copies')} too many</h3>
              <p>{word('print', e.print)}</p>
              <p className="hint">More copies were moved than there were to move. Look in your binders, then choose the place that has fewer than the app shows.</p>
              {there.map((x) => <Button key={x.id} wide onClick={() => { if (all === 1 && k === 1) setOpen(false); say('Took 1 copy off', 'Undo', settleOwed(e.id, x.id)); }}>{x.binder ? word('binder', x.binder) : 'Loose cards'}{x.place ? `, ${placeText(x.place).replace(' · ', ', ').toLowerCase()}` : ''}: {x.qty > 1 ? `${x.qty - 1}, not ${x.qty}` : 'none there'} <small>{[FINISH_NAME[x.finish], CONDITION_NAME[x.condition], LANGS[x.lang] ?? x.lang].join(', ')}</small></Button>)}
              <Button kind="quiet" onClick={() => { if (all === 1) setOpen(false); say('Kept every copy', 'Undo', settleOwed(e.id, null)); }}>They’re all there</Button>
            </div>); })}
          {list.map(({ d, c }, i) => (
            <div key={`${d.id}${c.field}${i}`} className="filter-group" role="group" aria-label={`${title(d, c)}, ${FIELD[c.field]}`}>
              <h3>{title(d, c)}: {FIELD[c.field].toLowerCase()}</h3>
              {(() => { const l = choices(d, c); return <>
                <div className="action-row">{l.map((x) => <Button key={x.label} onClick={() => choose(d, c, x.other, x.label, x.finish)}>{x.label}</Button>)}</div>
                {l.length < 2 && <p className="hint">The other version says {answer(d, c, true).toLowerCase()}, but {word('print', (d as Entry).print)} doesn’t come in it. If yours is, choose its printing under Edit copies first.</p>}
              </>; })()}
            </div>
          ))}
        </Sheet>
      )}
    </>
  );
}
