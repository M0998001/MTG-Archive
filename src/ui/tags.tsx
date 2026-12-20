// Private tags: putting them on copies, and making new ones.
import { useEffect, useRef, useState } from 'react';
import { TAG_LENGTH, tagLabel } from '../core/tags.ts';
import { whereText } from '../core/places.ts';
import { tagCopies, tagNamed, useData } from '../store/store.ts';
import type { Entry, Tag } from '../store/types.ts';
import { useDB, useEnv } from './app-context.ts';
import { Button, Chip, Field, plural, say, Sheet, Stepper } from './parts.tsx';

const and = (l: string[]) => l.join(', ').replace(/, ([^,]*)$/, ' and $1');

/** Makes a tag, or finds the one that already has that name. */
export function NewTag({ onMade }: { onMade: (t: Tag) => void }) {
  const [name, setName] = useState('');
  return (
    <form className="new-tag" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { onMade(tagNamed(name)); setName(''); } }}>
      <Field label="New tag">{(id) => <input id={id} value={name} maxLength={TAG_LENGTH} placeholder="Signed, To trade" onChange={(e) => setName(e.target.value)} />}</Field>
      <Button type="submit" icon="plus" disabled={!name.trim()}>Add tag</Button>
    </form>
  );
}

/** The tags on one stack, as part of a form. */
export function TagChips({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const { tags } = useData();
  const [making, setMaking] = useState(false);
  return (
    <div className="filter-group"><h3>Tags</h3>
      <div className="chips">{tags.map((t) => <Chip key={t.id} on={value.includes(t.id)} onClick={() => onChange(value.includes(t.id) ? value.filter((x) => x !== t.id) : [...value, t.id])}>{tagLabel(t, tags)}</Chip>)}{!making && <Chip onClick={() => setMaking(true)}>New tag</Chip>}</div>
      {making && <NewTag onMade={(t) => { onChange([...new Set([...value, t.id])]); setMaking(false); }} />}
    </div>
  );
}

function Tick({ state, label, detail, onClick }: { state: 'all' | 'some' | 'none'; label: string; detail?: string; onClick: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current!.indeterminate = state === 'some'; }, [state]);
  return <label className="check"><input ref={ref} type="checkbox" checked={state === 'all'} onChange={onClick} /><span>{label}{detail && <small>{detail}</small>}</span></label>;
}

/** Put tags on some copies, or take them off. Says how many copies that changes before it happens. */
export function TagSheet({ ids, onClose }: { ids: string[]; onClose: (done?: boolean) => void }) {
  const db = useDB(), env = useEnv();
  const { entries, tags, searches } = useData();
  const [want, setWant] = useState<Map<string, boolean>>(new Map());
  const [some, setSome] = useState<number>();
  const set = new Set(ids), list = entries.filter((e) => set.has(e.id)), one: Entry | undefined = ids.length === 1 ? list[0] : undefined;
  const n = one ? Math.min(some ?? one.qty, one.qty) : list.reduce((k, e) => k + e.qty, 0);
  const on = (t: string) => (one ? (one.tags?.includes(t) ? n : 0) : list.reduce((k, e) => k + (e.tags?.includes(t) ? e.qty : 0), 0));
  const add = tags.filter((t) => want.get(t.id) === true && on(t.id) < n), remove = tags.filter((t) => want.get(t.id) === false && on(t.id) > 0);
  const tap = (t: Tag) => setWant((old) => {
    const next = new Map(old), has = on(t.id), now = old.get(t.id);
    if (now === undefined) next.set(t.id, has < n); else if (now && has > 0 && has < n) next.set(t.id, false); else next.delete(t.id);
    return next;
  });
  const name = one ? (db.card(one.oid)?.name ?? one.name ?? 'Unknown card').split(' // ')[0] : '';
  if (!list.length) return <Sheet title="Tags" onClose={() => onClose()} footer={<Button kind="main" wide onClick={() => onClose()}>Close</Button>}><p role="alert">These copies were moved or removed since you opened this, so nothing was tagged.</p></Sheet>;
  const save = () => {
    const { copies, undo } = tagCopies(one ? [{ id: one.id, copies: n }] : list.map((e) => ({ id: e.id })), add.map((t) => t.id), remove.map((t) => t.id));
    say(`${remove.length && !add.length ? 'Took tags off' : add.length && !remove.length ? 'Tagged' : 'Changed tags on'} ${one ? `${copies} ${name}` : plural(copies, 'card')}`, 'Undo', undo);
    onClose(true);
  };
  const label = (t: Tag) => tagLabel(t, tags), uses = searches.filter((s) => s.shelf && add.some((t) => JSON.stringify(s.rule).includes(t.id))).map((s) => s.name);
  return (
    <Sheet title={one ? `Tag ${name}` : `Tag ${plural(n, 'card')}`} onClose={() => onClose()} footer={<Button kind="main" wide disabled={!add.length && !remove.length} onClick={save}>{remove.length ? 'Save tags' : one && one.qty > 1 ? `Tag ${n === one.qty ? `all ${n}` : n} ${n === 1 ? 'copy' : 'copies'}` : `Tag ${plural(n, one ? 'copy' : 'card', one ? 'copies' : undefined)}`}</Button>}>
      {one && <div className="where-line"><span>{whereText(env.binderName!(one.binder), one.place) || env.binderName!(one.binder)}{one.qty > 1 && <span className="hint where-more">{n} of {one.qty} copies here</span>}</span>{one.qty > 1 && <Stepper label="Copies to tag" value={n} min={1} max={one.qty} onChange={setSome} />}</div>}
      {tags.length > 0 && <div className="tag-list">{tags.map((t) => {
        const has = on(t.id), now = want.get(t.id);
        return <Tick key={t.id} label={label(t)} state={now === undefined ? (has === n ? 'all' : has ? 'some' : 'none') : now ? 'all' : 'none'} detail={has && has < n ? `On ${has} of ${n} now` : undefined} onClick={() => tap(t)} />;
      })}</div>}
      <NewTag onMade={(t) => setWant((old) => new Map(old).set(t.id, true))} />
      <p role="status">{[...add.map((t) => `Adds “${label(t)}” to ${plural(n - on(t.id), 'copy', 'copies')}.`), ...remove.map((t) => `Takes “${label(t)}” off ${plural(on(t.id), 'copy', 'copies')}.`)].join(' ')}{uses.length > 0 && ` Your Smart ${uses.length === 1 ? 'Binder' : 'Binders'} ${and(uses)} ${uses.length === 1 ? 'looks' : 'look'} for this.`}</p>
      <p className="hint">Only you can see tags. Cards stay in the same place, and a tag never shares or offers them to anyone.</p>
    </Sheet>
  );
}
