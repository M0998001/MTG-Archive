// Binders as albums on the first screen, and the sheet that arranges them.
import { useMemo, useState, type ReactNode } from 'react';
import { imageUrl, type Printing } from '../core/cards.ts';
import { printOf } from '../core/resolve.ts';
import { save, useData } from '../store/store.ts';
import type { Binder, Entry } from '../store/types.ts';
import { NO_BINDER, useDB } from './app-context.ts';
import { Icon, type IconName } from './icons.tsx';
import { Button, CardImage, cx, IconButton, plural, Segmented, Sheet } from './parts.tsx';

export const ART = [['meridian', 'Meridian', 'Green and gold'], ['ember', 'Ember', 'Sunset'], ['vesper', 'Vesper', 'Moonlight']] as const;
/** Spelled out in full, because an address inside a style variable would otherwise be looked up next to the stylesheet. */
export const artUrl = (name: string) => `url("${new URL(`art/${name}.webp`, document.baseURI).href}")`;
export type ShelfView = 'covers' | 'all' | 'compact';

/** The cover a binder shows. One that never had a cover chosen gets an illustration, by the order binders were made. */
export function coverOf(b: Binder, all: Binder[]): string {
  if (b.cover) return b.cover;
  const age = all.filter((x) => x.added < b.added || (x.added === b.added && x.id < b.id)).length;
  return ART[age % ART.length][0];
}
export function useCover() {
  const db = useDB();
  return (cover: string, color: string): { style: React.CSSProperties; print?: Printing } => {
    const print = cover.startsWith('print:') ? db.printById(cover.slice(6)) : undefined;
    const image = ART.some(([k]) => k === cover) ? artUrl(cover) : print ? `url("${imageUrl(print, 'art_crop')}")` : 'none';
    // Behind the picture is a plain color, for when it can't be loaded.
    return { print, style: { '--cover': image, backgroundColor: image === 'none' ? color : '#272a32' } as React.CSSProperties };
  };
}

/** One binder on the shelf: its picture, its name and how much is in it. */
export function Album({ name, note, art, icon, mark, says, onClick }: { name: string; note?: string; art?: React.CSSProperties; /** Drawn when there's no picture. */ icon?: IconName; /** A small sign on the picture. */ mark?: IconName; /** Read out before the name. */ says?: string; onClick: () => void }) {
  return (
    <button type="button" className="album" onClick={onClick}>
      <i style={art}>{icon && <Icon name={icon} />}{mark && <span className="icon-mark"><Icon name={mark} size={14} /></span>}</i>
      {says && <span className="sr">{says} </span>}<b>{name}</b>{note && <small>{note}</small>}
    </button>
  );
}

/** Every binder as an album, in a row that scrolls sideways. */
export function Shelf({ binders, entries, onOpen, all, children }: { binders: Binder[]; entries: Entry[]; onOpen: (id: string) => void; /** In rows, so all of them show at once. */ all?: boolean; /** More albums after the binders. */ children?: ReactNode }) {
  const cover = useCover();
  const counts = useMemo(() => { const m = new Map<string | null, number>(); for (const e of entries) m.set(e.binder, (m.get(e.binder) ?? 0) + e.qty); return m; }, [entries]);
  const loose = counts.get(null) ?? 0;
  return (
    <div className={cx('shelf', all && 'shelf-all')} role="group" aria-label="Binders">
      {binders.map((b) => { const n = counts.get(b.id) ?? 0; return <Album key={b.id} name={b.name} note={[b.label, n ? plural(n, 'card') : 'Empty'].filter(Boolean).join(', ')} art={cover(coverOf(b, binders), b.color).style} mark={b.pinned ? 'star' : undefined} says={b.pinned ? 'Pinned.' : undefined} onClick={() => onOpen(b.id)} />; })}
      {loose > 0 && <Album name={NO_BINDER} note={plural(loose, 'card')} icon="collection" onClick={() => onOpen('none')} />}
      {children}
    </div>
  );
}

export function ArrangeSheet({ view, onView, onClose }: { view: ShelfView; onView: (v: ShelfView) => void; onClose: () => void }) {
  const { binders } = useData();
  const move = (i: number, to: number) => {
    const l = [...binders], [b] = l.splice(i, 1);
    l.splice(to, 0, b);
    save(l.map((x, order) => ({ ...x, order })).filter((x) => x.order !== binders.find((y) => y.id === x.id)!.order));
  };
  // Pinned binders stay in front, so each group is ordered on its own.
  const can = (i: number, to: number) => to >= 0 && to < binders.length && !binders[i].pinned === !binders[to].pinned;
  return (
    <Sheet title="Arrange binders" onClose={onClose} footer={<Button kind="main" wide onClick={onClose}>Done</Button>}>
      <Segmented label="Show binders as" value={view} onChange={onView} options={[['covers', 'One row'], ['all', 'Every cover'], ['compact', 'List']]} />
      <ul className="arrange">{binders.map((b, i) => (
        <li key={b.id}><span>{b.name}</span>
          <IconButton icon="star" label={`Pin ${b.name}`} active={!!b.pinned} onClick={() => save([{ ...b, pinned: b.pinned ? undefined : true }])} />
          <IconButton icon="up" label={`Move ${b.name} up`} disabled={!can(i, i - 1)} onClick={() => move(i, i - 1)} />
          <IconButton icon="down" label={`Move ${b.name} down`} disabled={!can(i, i + 1)} onClick={() => move(i, i + 1)} />
        </li>
      ))}</ul>
      <p className="hint">Pinned binders come first.</p>
    </Sheet>
  );
}

/** Choose an illustration, the art of a card you own, or a plain color. */
export function CoverPicker({ value, color, binder, onChange }: { value: string; color: string; binder?: string; onChange: (cover: string) => void }) {
  const db = useDB();
  const { entries } = useData();
  const cover = useCover();
  const [cards, setCards] = useState(value.startsWith('print:'));
  const [q, setQ] = useState('');
  const owned = useMemo(() => {
    const seen = new Set<string>();
    // Cards from this binder first.
    return [...entries].sort((a, b) => +(b.binder === binder) - +(a.binder === binder) || b.added - a.added).flatMap((e) => { const p = printOf(db, e); return p && !seen.has(p.id) && seen.add(p.id) ? [p] : []; });
  }, [entries, db, binder]);
  const t = q.trim().toLowerCase();
  const list = (t ? owned.filter((p) => p.card.name.toLowerCase().includes(t)) : owned).slice(0, 60);
  const print = value.startsWith('print:') ? db.printById(value.slice(6)) : undefined;
  return (
    <div className="filter-group" role="group" aria-label="Cover">
      <h3>Cover</h3>
      <div className="cover-picks">
        {ART.map(([k, name, hint]) => <button type="button" key={k} className="cover-pick" aria-pressed={value === k} onClick={() => { onChange(k); setCards(false); }}><i style={cover(k, color).style} /><span>{name}<span className="sr">, {hint}</span></span></button>)}
        {owned.length > 0 && <button type="button" className="cover-pick" aria-pressed={!!print} onClick={() => setCards(true)}><i style={print ? cover(value, color).style : undefined}>{!print && <Icon name="photo" />}</i><span>{print ? print.card.name.split(' // ')[0] : 'A card you own'}</span></button>}
        <button type="button" className="cover-pick" aria-pressed={value === 'color'} onClick={() => { onChange('color'); setCards(false); }}><i style={{ backgroundColor: color }} /><span>Plain color</span></button>
      </div>
      {print && <p className="hint">Art by {print.artist || 'an unknown artist'}</p>}
      {cards && (
        <div className="print-picker">
          {owned.length > 12 && <input type="search" aria-label="Find a card you own" placeholder="Card name" value={q} onChange={(e) => setQ(e.target.value)} />}
          <div className="print-scroll">{list.map((p) => <button type="button" key={p.id} className={cx('print-opt', value === `print:${p.id}` && 'on')} aria-pressed={value === `print:${p.id}`} onClick={() => onChange(`print:${p.id}`)}><CardImage print={p} size="small" /><span>{p.card.name.split(' // ')[0]}</span><small>{p.set.code.toUpperCase()} #{p.number}</small></button>)}{!list.length && <p className="hint">You don’t own a card by that name.</p>}</div>
        </div>
      )}
    </div>
  );
}
