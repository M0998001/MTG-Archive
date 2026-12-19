// Things two devices changed differently. One version is in use; the other waits here until the user chooses.
import { useState } from 'react';
import { formatName } from '../core/formats.ts';
import { placeText } from '../core/places.ts';
import { openClashes } from '../store/merge.ts';
import { settle, useData } from '../store/store.ts';
import { CONDITION_NAME, LANGS, type Clash, type Condition, type Item, type Place } from '../store/types.ts';
import type { Finish } from '../core/cards.ts';
import { ruleName, type Rule } from '../core/rule.ts';
import { NO_BINDER, useDB, useEnv } from './app-context.ts';
import { FINISH_NAME } from './cards-ui.tsx';
import { Button, plural, say, Sheet } from './parts.tsx';

const FIELD: Record<string, string> = { print: 'Printing', finish: 'Finish', condition: 'Condition', lang: 'Language', binder: 'Binder', name: 'Name', format: 'Format', rule: 'What it looks for' };

export function Decisions() {
  const db = useDB();
  const env = useEnv();
  const { entries, binders, decks, goals, searches } = useData();
  const [open, setOpen] = useState(false);
  const list = [...entries, ...binders, ...decks, ...goals, ...searches].filter((d) => d.clash?.length).flatMap((d) => openClashes(d).map((c) => ({ d, c })));
  if (!list.length) return null;
  const title = (d: Item) => (d.kind === 'entry' ? db.card(d.oid)?.name ?? d.name ?? 'Unknown card' : d.name);
  const word = (field: string, v: unknown): string => {
    if (field === 'print') { const p = db.printById(String(v)); return p ? `${p.set.name} #${p.number}` : 'Unknown printing'; }
    if (field === 'finish') return FINISH_NAME[v as Finish];
    if (field === 'condition') return CONDITION_NAME[v as Condition];
    if (field === 'lang') return LANGS[String(v)] ?? String(v);
    if (field === 'binder') return v ? binders.find((b) => b.id === v)?.name ?? 'A binder that’s gone' : NO_BINDER;
    if (field === 'format') return formatName(String(v));
    if (field === 'rule') return ruleName(v as Rule, env) || 'Every card';
    return String(v);
  };
  /** A binder and the pocket in it are one answer. */
  const value = (c: Clash, x: Record<string, unknown>) => [word(c.field, x[c.field]), c.field === 'binder' && x.place ? placeText(x.place as Place) : ''].filter(Boolean).join(' · ');
  const choose = (d: Item, c: Clash, other: boolean) => { const undo = settle(d.id, c.field, other); say(`${FIELD[c.field]}: ${value(c, other ? c.other : d as unknown as Record<string, unknown>)}`, 'Undo', undo); };
  return (
    <>
      <div className="notice"><p>{plural(list.length, 'detail')} {list.length === 1 ? 'was' : 'were'} changed differently on two devices. Both versions are kept until you choose.</p><Button onClick={() => setOpen(true)}>Choose</Button></div>
      {open && (
        <Sheet title="Which is right?" onClose={() => setOpen(false)}>
          {list.map(({ d, c }, i) => (
            <div key={`${d.id}${c.field}${i}`} className="filter-group" role="group" aria-label={`${title(d)}, ${FIELD[c.field]}`}>
              <h3>{title(d)}: {FIELD[c.field].toLowerCase()}</h3>
              <div className="action-row"><Button onClick={() => choose(d, c, false)}>{value(c, d as unknown as Record<string, unknown>)}</Button><Button onClick={() => choose(d, c, true)}>{value(c, c.other)}</Button></div>
            </div>
          ))}
        </Sheet>
      )}
    </>
  );
}
