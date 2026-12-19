// Things two devices changed differently. One version is in use; the other waits here until the user chooses.
import { useState } from 'react';
import { binderLabel } from '../core/binders.ts';
import { formatName } from '../core/formats.ts';
import { placeText } from '../core/places.ts';
import { askedAbout, lineId, openClashes, otherCount } from '../store/merge.ts';
import { settle, useData } from '../store/store.ts';
import { CONDITION_NAME, LANGS, BOARD_NAME, type Clash, type Condition, type Deck, type Item, type Place } from '../store/types.ts';
import type { Finish } from '../core/cards.ts';
import { ruleName, type Rule } from '../core/rule.ts';
import { NO_BINDER, useDB, useEnv } from './app-context.ts';
import { FINISH_NAME } from './cards-ui.tsx';
import { Button, plural, say, Sheet } from './parts.tsx';

const FIELD: Record<string, string> = { print: 'Printing', finish: 'Finish', condition: 'Condition', lang: 'Language', binder: 'Binder', qty: 'Copies', name: 'Name', format: 'Format', rule: 'What it looks for' };
const copies = (n: number) => (n ? plural(n, 'copy', 'copies') : 'None, remove it');

export function Decisions() {
  const db = useDB();
  const env = useEnv();
  const { entries, binders, decks, goals, searches } = useData();
  const [open, setOpen] = useState(false);
  const list = [...entries, ...binders, ...decks, ...goals, ...searches].filter((d) => d.clash?.length).flatMap((d) => openClashes(d).map((c) => ({ d, c })));
  if (!list.length) return null;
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
  const choose = (d: Item, c: Clash, other: boolean) => { if (list.length === 1) setOpen(false); const undo = settle(d.id, c, other); say(`${FIELD[c.field]}: ${answer(d, c, other)}`, 'Undo', undo); };
  return (
    <>
      <div className="notice"><p>{plural(list.length, 'detail')} {list.length === 1 ? 'was' : 'were'} changed differently on two devices. Both versions are kept until you choose.</p><Button onClick={() => setOpen(true)}>Choose</Button></div>
      {open && (
        <Sheet title="Which is right?" onClose={() => setOpen(false)}>
          {list.map(({ d, c }, i) => (
            <div key={`${d.id}${c.field}${i}`} className="filter-group" role="group" aria-label={`${title(d, c)}, ${FIELD[c.field]}`}>
              <h3>{title(d, c)}: {FIELD[c.field].toLowerCase()}</h3>
              <div className="action-row"><Button onClick={() => choose(d, c, false)}>{answer(d, c, false)}</Button><Button onClick={() => choose(d, c, true)}>{answer(d, c, true)}</Button></div>
            </div>
          ))}
        </Sheet>
      )}
    </>
  );
}
