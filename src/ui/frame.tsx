// What's around the page on a wide screen: the rail on its left and the open card on its right.
import { Component, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { binderLabel } from '../core/binders.ts';
import { syncLine } from '../core/protection.ts';
import { pendingCount, sync, useCloud } from '../store/cloud.ts';
import { useAsked, useGroups } from '../store/groups.ts';
import { usePeople } from '../store/people.ts';
import { useData } from '../store/store.ts';
import type { Binder } from '../store/types.ts';
import { NO_BINDER, useDB } from './app-context.ts';
import { BinderSheet } from './cards-ui.tsx';
import { JUMP_KEYS, openJump, openKeys } from './desk.tsx';
import { NewDeckSheet } from '../screens/Decks.tsx';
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
  const { binders, decks, searches, entries } = useData(), groups = useGroups().groups?.filter((g) => g.joined) ?? [], db = useDB(), at = useRoute().path.join('/'), held = useHeld(), [fresh, setFresh] = useState<'' | 'binder' | 'deck'>('');
  const plus = (what: 'binder' | 'deck') => <button type="button" className="place-new" aria-label={`New ${what}`} title={`New ${what}`} onClick={() => setFresh(what)}><Icon name="plus" size={18} /></button>;
  const count = useMemo(() => { const m = new Map<string | null, number>(); for (const e of entries) m.set(e.binder, (m.get(e.binder) ?? 0) + e.qty); return m; }, [entries]);
  const smart = searches.filter((s) => s.shelf), loose = count.get(null) ?? 0;
  const mine = held?.every((h) => h.entry) ? held.map((h) => h.entry!) : undefined;
  const into = (b: Binder | null) => (mine ? { says: 'Move here', run: () => { dropHeld(); moveTo(mine, b?.id ?? null, binders); } } : undefined);
  return (
    <>
      <nav aria-label="Binders"><h2>Binders{plus('binder')}</h2>
        {binders.map((b) => <Place key={b.id} to={`binder/${b.id}`} at={at} name={binderLabel(b, binders)} count={count.get(b.id) ?? 0} color={b.color} drop={into(b)} />)}
        {loose > 0 && binders.length > 0 && <Place to="binder/none" at={at} name={NO_BINDER} count={loose} drop={into(null)} />}
        {!binders.length && <p>None yet</p>}
      </nav>
      {smart.length > 0 && <nav aria-label="Smart Binders"><h2>Smart Binders</h2>{smart.map((s) => <Place key={s.id} to={`search/${s.id}`} at={at} name={s.name} />)}</nav>}
      <nav aria-label="Decks"><h2>Decks{plus('deck')}</h2>
        {decks.map((d) => <Place key={d.id} to={`deck/${d.id}`} at={at} name={d.name} count={d.cards.reduce((n, c) => (c.board === 'maybe' ? n : n + c.qty), 0)} drop={held ? { says: 'Add to list', run: () => addToList(db, d, dropHeld()) } : undefined} />)}
        {!decks.length && <p>None yet</p>}
      </nav>
      {groups.length > 0 && <nav aria-label="Playgroups"><h2>Playgroups</h2>{groups.map((g) => <Place key={g.id} to={`group/${g.id}`} at={at} name={g.name} count={g.games ?? 0} />)}</nav>}
      {fresh === 'binder' && <BinderSheet onClose={(id) => { setFresh(''); if (id) go(`binder/${id}`); }} />}
      {fresh === 'deck' && <NewDeckSheet onClose={() => setFresh('')} />}
    </>
  );
}

function Kept() {
  const cloud = useCloud(), { problem, entries } = useData(), n = pendingCount(), { people } = usePeople();
  if (problem) return null;
  if (cloud.session) return <button type="button" className="rail-kept" title="Sync now" onClick={() => void sync()}>{people?.username ? `${people.username}. ` : ''}{syncLine(cloud, n)}</button>;
  if (!entries.length) return null;
  return <p className="rail-kept">Saved on this device only</p>;
}

export function Rail({ areas }: { areas: Area[] }) {
  const full = useWide() === 2, r = useRoute(), at = r.path[0] ?? '', [open, setOpen] = useState(false), waits: Record<string, number> = { account: usePeople().people?.incoming.length ?? 0, play: useAsked() };
  useEffect(() => setOpen(false), [r.key, full]);
  return (
    <div className="rail">
      <nav aria-label="Main" className="rail-main">
        <img src={full ? 'brand/wordmark-on-dark.svg' : 'icons/icon-192.png'} alt="MTG Archive" />
        <button type="button" className="rail-jump" aria-haspopup="dialog" onClick={openJump}><Icon name="search" /><span>Go to</span>{full && <kbd>{JUMP_KEYS}</kbd>}</button>
        {areas.map(([to, label, icon, has]) => <button type="button" key={label} aria-label={waits[to] ? `${label}, ${waits[to]} waiting` : undefined} aria-current={has.includes(at) && at !== 'settings' ? 'page' : undefined} onClick={() => go(to)}><Icon name={icon} /><span>{label}</span>{waits[to] > 0 && <span className="badge" aria-hidden="true">{waits[to]}</span>}</button>)}
        {!full && <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}><Icon name="list" /><span>Binders & decks</span></button>}
      </nav>
      {full && <div className="rail-places"><Places /></div>}
      <div className="rail-foot">
        <button type="button" aria-current={at === 'settings' ? 'page' : undefined} onClick={() => go('settings')}><Icon name="gear" /><span>Settings</span></button>
        {full && <button type="button" className="rail-keys" aria-label="Keyboard and mouse" title="Keyboard and mouse" onClick={openKeys}>?</button>}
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

/** If something around the page breaks, go back to the simple layout, where everything still works. */
export class FrameGuard extends Component<{ children: ReactNode; onFail: () => void }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError = () => ({ bad: true });
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.bad ? null : this.props.children; }
}
