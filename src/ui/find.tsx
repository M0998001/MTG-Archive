// The search box with its suggestions, and the conditions a search is made of.
import { useDeferredValue, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { tagLabel } from '../core/tags.ts';
import { suggestCards, type Suggestion } from '../core/complete.ts';
import { completions, interpret, type Offer } from '../core/phrase.ts';
import { describe, dropPart, splitQuery, type ReadRule, type Rule } from '../core/rule.ts';
import { filterParts, type QueryEnv } from '../core/query.ts';
import { formatName } from '../core/formats.ts';
import { CONDITION_NAME, LANGS, type Condition } from '../store/types.ts';
import { Button, CardImage, Mana } from './parts.tsx';
import { Icon } from './icons.tsx';

export function SearchField({ value, onChange, placeholder, env, onPick, onSubmit, children }: {
  value: string; onChange: (v: string) => void; placeholder: string; env: QueryEnv;
  /** Offers cards while typing, and opens the one chosen. */
  onPick?: (s: Suggestion) => void; onSubmit?: () => void; children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  // Suggestions are worked out when there's time, so a slow one never shows up after newer typing.
  const typed = useDeferredValue(value);
  const show = !!onPick && open && typed.trim().length > 1;
  const words = useMemo(() => (show ? completions(typed, env) : []), [show, typed, env]);
  const cards = useMemo(() => (show ? suggestCards(env.db, typed, 5 - words.length).filter((s) => !s.guess || interpret(typed, env).kind === 'name') : []), [show, typed, env.db, words]);
  const own = (s: Suggestion) => (s.print === env.db.defaultPrinting(s.card) ? env.owned?.get(s.card.oid) : env.ownedPrints?.get(s.print.id)) ?? 0;
  const done = () => { setOpen(false); input.current?.blur(); };
  return (
    <div className="finder" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false); }}>
      <div className="search-bar">
        <label className="search-box">
          <Icon name="search" size={20} />
          <input ref={input} type="search" enterKeyHint="search" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label={placeholder} placeholder={placeholder} aria-describedby={show ? id : undefined} value={value}
            onFocus={() => setOpen(!!value)} onChange={(e) => { onChange(e.target.value); setOpen(true); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { done(); onSubmit?.(); } else if (e.key === 'Escape') setOpen(false); }} />
        </label>
        {value && <button type="button" className="icon-btn clear-text" aria-label="Clear search" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(''); setOpen(false); input.current?.focus(); }}><Icon name="close" size={20} /></button>}
        {children}
      </div>
      {onPick && <p className="sr" role="status" id={id}>{show && cards.length + words.length > 0 ? `${cards.length + words.length} suggestions` : ''}</p>}
      {show && cards.length + words.length > 0 && (
        // Keeping the focus in the box keeps the keyboard up, so nothing moves under the finger.
        <div className="suggest" onMouseDown={(e) => e.preventDefault()}>
          {words.map((w) => <button type="button" key={w} className="suggest-row" onClick={() => { onChange(w); done(); onSubmit?.(); }}><span className="suggest-icon"><Icon name="search" size={18} /></span><span className="suggest-text"><b>{w}</b><small>Cards that do this</small></span></button>)}
          {cards.map((s) => {
            const n = own(s), face = s.back ? s.card.faces?.[1] : undefined, name = face?.name ?? s.card.name;
            return (
              <button type="button" key={`${s.card.oid}${s.print.id}`} className="suggest-row" onClick={() => { done(); onPick(s); }}>
                <CardImage print={s.print} size="small" face={s.back ? 'back' : 'front'} named />
                <span className="suggest-text"><b>{name}</b><small>{s.guess ? 'Did you mean this? ' : ''}{s.print !== env.db.defaultPrinting(s.card) ? `${s.print.set.name} #${s.print.number}` : face ? `Other side of ${s.card.faces![0].name}` : s.card.type.split(' // ')[0]}</small></span>
                <span className="suggest-end"><Mana cost={face ? face.mana : s.card.mana} />{n > 0 && <small>Own {n}</small>}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface Chipped { label: string; take: () => void }
const names = (env: QueryEnv) => ({ set: (c: string) => env.db.set(c)?.name ?? c, format: formatName, lang: (l: string) => LANGS[l] ?? l, condition: (c: string) => CONDITION_NAME[c as Condition] ?? c, deck: (d: string) => env.decks?.find((x) => x.id === d)?.name ?? (d.length === 36 ? 'a deleted deck' : d), tag: (t: string) => { const x = env.tags?.find((y) => y.id === t); return x ? tagLabel(x, env.tags!) : 'with a deleted tag'; } });

/** Every condition in the rule, with how to take it out. Ownership that only says where to look is left to the scope buttons. */
export function conditionsOf(r: Rule, read: ReadRule, env: QueryEnv, onChange: (r: Rule) => void): { all: Chipped[]; any: Chipped[]; not: Chipped[] } {
  const { reading } = read;
  const cut = (p: { from: number; to: number }) => () => onChange(dropPart(r, p, reading.kind === 'phrase' ? 'phrase' : undefined));
  const typed = reading.kind === 'phrase' ? reading.parts.filter((p) => !(p.query === 'is:owned' && r.scope.in !== 'decks')).map((p) => ({ label: p.label, take: cut(p) }))
    : reading.kind === 'print' ? reading.parts.map((p) => ({ label: p.label, take: cut(p) }))
    : reading.kind === 'syntax' ? splitQuery(r.text).filter((p) => !/^(unique|order|sort|dir|direction|include):/i.test(p.q)).map((p) => ({ label: describe(p.q, env), take: cut(p) })) : [];
  return {
    all: [...typed, ...filterParts(r.filters, names(env)).map((p) => ({ label: p.label, take: () => onChange({ ...r, filters: { ...r.filters, ...p.clear } }) }))],
    any: r.any.map((q) => ({ label: describe(q, env), take: () => onChange({ ...r, any: r.any.filter((x) => x !== q) }) })),
    not: r.not.map((q) => ({ label: describe(q, env), take: () => onChange({ ...r, not: r.not.filter((x) => x !== q) }) })),
  };
}
function Chips({ list, not }: { list: Chipped[]; not?: boolean }) {
  return <div className="chips">{list.map((c, i) => <button type="button" key={i} className="chip chip-remove" aria-label={`Remove ${not ? 'left-out ' : ''}filter ${c.label}`} onClick={c.take}><span>{c.label}</span><Icon name="close" size={14} /></button>)}</div>;
}
export function Conditions({ groups, onEdit }: { groups: ReturnType<typeof conditionsOf>; onEdit?: () => void }) {
  const rows = ([['Match all', groups.all], ['Match any', groups.any], ['Leave out', groups.not]] as const).filter(([, l]) => l.length);
  if (!rows.length) return null;
  // On their own, the conditions a card must match need no heading.
  const plain = rows.length === 1 && rows[0][0] === 'Match all';
  return <div className="conditions">{rows.map(([name, l], i) => <div key={name} role="group" aria-label={name}>{!plain && <div className="section-head"><h3>{name}</h3>{!i && onEdit && <Button kind="quiet" onClick={onEdit}>Edit filters</Button>}</div>}<Chips list={l} not={name === 'Leave out'} /></div>)}</div>;
}

/** Other ways to read what was typed. */
export function Offers({ offers, onTake }: { offers: Offer[]; onTake: (o: Offer) => void }) {
  if (!offers.length) return null;
  return <div className="chips">{offers.map((o) => <button type="button" key={o.label} className="chip" onClick={() => onTake(o)}>{o.label}</button>)}</div>;
}

/** Words the search doesn't know. Nothing is searched until each is settled, so a part never passes for the whole. */
export function UnknownWords({ rule: r, read, onChange }: { rule: Rule; read: ReadRule; onChange: (r: Rule) => void }) {
  const { unknown, parts } = read.reading, [u] = unknown;
  if (!u) return null;
  const swap = (word: string) => onChange({ ...r, text: `${r.text.slice(0, u.from)}${word}${r.text.slice(u.to)}` });
  return (
    <div className="notice" role="group" aria-label={`About ${u.word}`}>
      <p>This search doesn’t know {unknown.length > 1 ? <>the words {unknown.map((x) => `“${x.word}”`).join(', ')}</> : <>the word “{u.word}”</>}, so it hasn’t run yet.{unknown.length > 1 && ` What should it do with “${u.word}”?`}</p>
      <div className="action-row">
        {u.near && <Button kind="main" onClick={() => swap(u.near!)}>Use “{u.near}”</Button>}
        {!r.filters.text && <Button onClick={() => onChange({ ...dropPart(r, u), filters: { ...r.filters, text: u.word } })}>Find it in rules text</Button>}
        {unknown.length === 1 && <Button onClick={() => onChange({ ...r, text: `${parts.map((p) => p.query).join(' ')} name:${/\s/.test(u.word) ? `"${u.word}"` : u.word}` })}>Find it in card names</Button>}
        <Button onClick={() => onChange(dropPart(r, u))}>Leave it out</Button>
      </div>
    </div>
  );
}
