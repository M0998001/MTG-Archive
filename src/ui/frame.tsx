// What's around the page on a wide screen: the rail on its left and the open card on its right.
import { Component, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { binderLabel } from '../core/binders.ts';
import { changeTitle } from '../core/changes.ts';
import { pendingCount, useCloud } from '../store/cloud.ts';
import { useOps } from '../store/ops.ts';
import { useData } from '../store/store.ts';
import type { Binder } from '../store/types.ts';
import { NO_BINDER, useDB } from './app-context.ts';
import { Icon, type IconName } from './icons.tsx';
import { addToList, dropHeld, moveTo, useHeld } from './move.tsx';
import { cx, Sheet } from './parts.tsx';
import { closeCard, go, useRoute } from './router.ts';
import { useWide } from './wide.ts';

export type Area = [to: string, label: string, icon: IconName, has: string[]];

/** A place in the rail. While cards are being dragged, the ones that can take them say what dropping would do. */
function Place({ to, at, name, count, color, drop }: { to: string; at: string; name: string; count?: number; color?: string; drop?: { says: string; run: () => void } }) {
  const [over, setOver] = useState(false), on = at === to;
  const take = drop && { onDragOver: (e: DragEvent) => { e.preventDefault(); setOver(true); }, onDragLeave: () => setOver(false), onDrop: (e: DragEvent) => { e.preventDefault(); setOver(false); drop.run(); } };
  return (
    <button type="button" className={cx('place', drop && 'place-open', over && drop && 'place-over')} aria-current={on ? 'page' : undefined} onClick={() => go(to)} {...take}>
      {color && <span className="place-dot" style={{ background: color }} aria-hidden="true" />}
      <span className="place-name">{name}</span>{over && drop ? <small>{drop.says}</small> : count !== undefined && <small>{count.toLocaleString()}</small>}
    </button>
  );
}

/** Every binder, Smart Binder and deck. */
function Places() {
  const { binders, decks, searches, entries } = useData(), db = useDB(), at = useRoute().path.join('/'), held = useHeld();
  const count = useMemo(() => { const m = new Map<string | null, number>(); for (const e of entries) m.set(e.binder, (m.get(e.binder) ?? 0) + e.qty); return m; }, [entries]);
  const smart = searches.filter((s) => s.shelf), loose = count.get(null) ?? 0;
  const mine = held?.every((h) => h.entry) ? held.map((h) => h.entry!) : undefined;
  const into = (b: Binder | null) => (mine ? { says: 'Move here', run: () => { dropHeld(); moveTo(mine, b?.id ?? null, binders); } } : undefined);
  return (
    <>
      <nav aria-label="Binders"><h2>Binders</h2>
        {binders.map((b) => <Place key={b.id} to={`binder/${b.id}`} at={at} name={binderLabel(b, binders)} count={count.get(b.id) ?? 0} color={b.color} drop={into(b)} />)}
        {loose > 0 && binders.length > 0 && <Place to="binder/none" at={at} name={NO_BINDER} count={loose} drop={into(null)} />}
        {!binders.length && <p>None yet</p>}
      </nav>
      {smart.length > 0 && <nav aria-label="Smart Binders"><h2>Smart Binders</h2>{smart.map((s) => <Place key={s.id} to={`search/${s.id}`} at={at} name={s.name} />)}</nav>}
      <nav aria-label="Decks"><h2>Decks</h2>
        {decks.map((d) => <Place key={d.id} to={`deck/${d.id}`} at={at} name={d.name} count={d.cards.reduce((n, c) => (c.board === 'maybe' ? n : n + c.qty), 0)} drop={held ? { says: 'Add to list', run: () => addToList(db, d, dropHeld()) } : undefined} />)}
        {!decks.length && <p>None yet</p>}
      </nav>
    </>
  );
}

function Kept() {
  const cloud = useCloud(), { problem, entries } = useData(), n = pendingCount();
  if (!entries.length || problem) return null;
  return <p className="rail-kept">Saved on this device{cloud.session ? (n ? `. ${n.toLocaleString()} ${n === 1 ? 'change' : 'changes'} still to send` : '') : ' only'}</p>;
}

export function Rail({ areas }: { areas: Area[] }) {
  const full = useWide() === 2, r = useRoute(), at = r.path[0] ?? '', [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [r.key, full]);
  return (
    <div className="rail">
      <nav aria-label="Main" className="rail-main">
        <img src={full ? 'brand/wordmark-on-dark.svg' : 'icons/icon-192.png'} alt="MTG Archive" />
        {areas.map(([to, label, icon, has]) => <button type="button" key={label} aria-current={has.includes(at) ? 'page' : undefined} onClick={() => go(to)}><Icon name={icon} /><span>{label}</span></button>)}
        {!full && <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}><Icon name="list" /><span>Binders & decks</span></button>}
      </nav>
      {full && <div className="rail-places"><Places /></div>}
      <div className="rail-foot">
        <button type="button" aria-current={at === 'settings' ? 'page' : undefined} onClick={() => go('settings')}><Icon name="gear" /><span>Settings</span></button>
        {full && <Kept />}
      </div>
      {open && !full && <Sheet title="Binders and decks" onClose={() => setOpen(false)}><div className="rail-places rail-sheet"><Places /></div></Sheet>}
    </div>
  );
}

/** The card that's open, next to the page it was opened from. On a phone it takes the whole screen instead. */
export function Side({ children, wide }: { children: ReactNode; wide: boolean }) {
  const ref = useRef<HTMLElement>(null), { seen } = useRoute(), open = useDB().card(/^card\/([^?]+)/.exec(seen ?? '')?.[1] ?? '');
  useEffect(() => {
    if (!wide) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]') && !(e.target as Element).matches?.('input, textarea, select')) closeCard(); };
    // Someone using the keyboard asked for the card, so that's where they go next. Escape brings them back.
    const opened = () => { if (document.activeElement?.matches(':focus-visible') && !ref.current?.contains(document.activeElement)) requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>('h2')?.focus()); };
    addEventListener('keydown', esc); addEventListener('card-opened', opened);
    return () => { removeEventListener('keydown', esc); removeEventListener('card-opened', opened); };
  }, [wide]);
  useEffect(() => { if (wide) ref.current?.scrollTo(0, 0); }, [seen, wide]);
  return <aside ref={ref} className={cx(wide ? 'side' : 'side-full')} aria-label={wide ? 'Open card' : undefined}>{wide && <p className="sr" role="status">{open ? `${open.name.split(' // ')[0]} is open beside the page` : ''}</p>}{children}</aside>;
}

/** What's in the card column before a card is picked. */
export function SideEmpty() {
  const db = useDB(), data = useData(), ops = useOps(), names = { db, binders: data.binders, tags: data.tags };
  return (
    <div className="side-empty">
      <p>Pick a card to see it here, with where your copies are and what you can do with them.</p>
      {!!ops?.length && <section><h2>Lately</h2><ul className="change-lines">{ops.slice(0, 6).map((o) => <li key={o.id}>{changeTitle(o, names)}</li>)}</ul><button type="button" className="link" onClick={() => go('history')}>All changes</button></section>}
    </div>
  );
}

/** If something around the page breaks, go back to the simple layout, where everything still works. */
export class FrameGuard extends Component<{ children: ReactNode; onFail: () => void }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError = () => ({ bad: true });
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.bad ? null : this.props.children; }
}
