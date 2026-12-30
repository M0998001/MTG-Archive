// What a mouse and a keyboard can do that a finger can't: a look at whatever is pointed at, a menu on the other button, a way to jump
// anywhere, and files dropped on the window. None of it is the only way to do something, so nothing is lost without it.
import { useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import { binderLabel } from '../core/binders.ts';
import { COLOR_NAME, mainType, TYPES } from '../core/cards.ts';
import { changeTitle } from '../core/changes.ts';
import { suggestCards } from '../core/complete.ts';
import { resolve } from '../core/formats.ts';
import type { Held } from '../core/moves.ts';
import { printOf } from '../core/resolve.ts';
import { collectionStats } from '../core/stats.ts';
import { analyze } from '../core/suggest.ts';
import { useOps } from '../store/ops.ts';
import { lineKey } from '../store/merge.ts';
import { countDeckCard, editDeck, stepEntry, useData } from '../store/store.ts';
import type { Deck, Entry } from '../store/types.ts';
import { NO_BINDER, useDB } from './app-context.ts';
import { AddSheet } from './cards-ui.tsx';
import { Bars, Columns } from './charts.tsx';
import { Icon, type IconName } from './icons.tsx';
import { ListSheet, MoveSheet } from './move.tsx';
import { CardImage, copyText, cx, Mana, plural, say, Sheet } from './parts.tsx';
import { go, useRoute } from './router.ts';
import { TagSheet } from './tags.tsx';

// Pointing at a card -----------------------------------------------------------------------------------------

let pointed = '';
const listeners = new Set<() => void>();
const point = (id: string) => { if (id === pointed) return; pointed = id; for (const l of listeners) l(); };
const usePointed = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => pointed);
/** Follows the mouse over anything that says which printing it shows. A finger never lingers, so touch is left out. */
function useFollow() {
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const over = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.buttons) return;
      const id = (e.target as Element).closest?.<HTMLElement>('.page [data-print]')?.dataset.print;
      clearTimeout(t);
      // A short wait on the way in, so crossing the page doesn't set off a flicker, and a longer one on the way out.
      t = setTimeout(() => point(id ?? ''), id ? (pointed ? 30 : 90) : 350);
    };
    const out = () => { clearTimeout(t); t = setTimeout(() => point(''), 350); };
    document.addEventListener('pointerover', over); document.documentElement.addEventListener('pointerleave', out);
    return () => { clearTimeout(t); document.removeEventListener('pointerover', over); document.documentElement.removeEventListener('pointerleave', out); point(''); };
  }, []);
}

/** The column beside the page while no card is open: the card under the mouse, or else what the page adds up to. */
export function SideRest() {
  useFollow(); const key = useRoute().key; useEffect(() => point(''), [key]);
  const db = useDB(), id = usePointed(), print = id ? db.printById(id) : undefined, data = useData();
  if (print) {
    const mine = data.entries.filter((e) => e.oid === print.card.oid), n = mine.reduce((k, e) => k + e.qty, 0), names = [...new Set(mine.map((e) => e.binder))].map((b) => { const at = data.binders.find((x) => x.id === b); return at ? binderLabel(at, data.binders) : NO_BINDER; });
    return (
      <div className="side-look" aria-hidden="true">
        <CardImage print={print} size="large" eager named />
        <p><b>{print.card.name}</b><Mana cost={print.card.mana} /></p>
        <p className="muted">{print.set.name} #{print.number}</p>
        <p className="muted">{n ? `You have ${n}, ${names.length > 2 ? `in ${names.length} places` : names.map((x) => (x === NO_BINDER ? 'not in a binder' : `in ${x}`)).join(' and ')}` : 'Not owned'}</p>
      </div>
    );
  }
  return <Glance />;
}

const mouse = matchMedia('(hover: hover) and (pointer: fine)');
function Glance() {
  const { path } = useRoute(), data = useData(), db = useDB(), ops = useOps(), [at = '', id = ''] = path, names = { db, binders: data.binders, tags: data.tags };
  const deck = at === 'deck' ? data.decks.find((d) => d.id === id) : undefined;
  const cards = useDeferredValue(useMemo(() => (at === '' ? data.entries : at === 'binder' ? data.entries.filter((e) => e.binder === (id === 'none' ? null : id)) : undefined), [at, id, data.entries]));
  return (
    <div className="side-empty">
      <p>Pick a card to see it here, with where your copies are and what you can do with them.{mouse.matches && ' Point at one for a quick look.'}</p>
      {deck && deck.cards.length > 0 && <DeckGlance deck={deck} />}
      {!!cards?.length && <CardsGlance entries={cards} />}
      {!deck && !!ops?.length && <section><h2>Lately</h2><ul className="change-lines">{ops.slice(0, 6).map((o) => <li key={o.id}>{changeTitle(o, names)}</li>)}</ul><button type="button" className="link" onClick={() => go('history')}>All changes</button></section>}
    </div>
  );
}
function CardsGlance({ entries }: { entries: Entry[] }) {
  const db = useDB(), s = useMemo(() => collectionStats(db, entries), [db, entries]);
  return (
    <>
      <section><h2>Colors</h2><Bars title="Cards by color, not counting lands" bars={s.byColor.filter((x) => x.n).map((x) => ({ ...x, label: x.key === 'multi' ? 'Multicolor' : COLOR_NAME[x.key], color: `bar-${x.key}` }))} /></section>
      <section><h2>Types</h2><Bars title="Cards by type" bars={s.byType.filter((x) => x.n).map((x) => ({ ...x, label: x.key }))} /></section>
    </>
  );
}
function DeckGlance({ deck }: { deck: Deck }) {
  const db = useDB(), a = useMemo(() => analyze(db, deck), [db, deck]);
  const types = useMemo(() => { const list = resolve(db, deck).filter((d) => d.board === 'main' || d.board === 'command'); return [...TYPES, 'Other'].map((t) => ({ key: t, label: t, n: list.filter((d) => mainType(d.card) === t).reduce((n, d) => n + d.qty, 0) })).filter((x) => x.n); }, [db, deck]);
  return (
    <>
      <section><h2>Mana curve</h2><Columns title="Cards at each mana value" values={a.curve} labels={['0', '1', '2', '3', '4', '5', '6', '7+']} /><p>Average {a.averageMv.toFixed(2)}, not counting lands</p></section>
      <section><h2>Card types</h2><Bars title="Cards by type" bars={types} /></section>
    </>
  );
}

// The menu on the other mouse button -------------------------------------------------------------------------

type Item = [icon: IconName, says: string, run: () => void, danger?: boolean];
interface On { x: number; y: number; print: string; entry?: string; line?: string; from: HTMLElement | null }
/** Also opens from the menu key, or Shift and F10, on whichever card the keyboard is on. */
export function CardMenu() {
  const db = useDB(), data = useData(), route = useRoute(), [on, setOn] = useState<On>(), [doing, setDoing] = useState<{ what: 'move' | 'list' | 'tag' | 'add'; on: On }>();
  useEffect(() => {
    const open = (e: MouseEvent) => {
      const el = (e.target as Element).closest?.<HTMLElement>('.page [data-print]');
      // While cards are being selected, a menu for only one of them would be misleading.
      if (!el || e.shiftKey && e.button === 2 || document.querySelector('.select-bar')) return;
      e.preventDefault();
      const r = el.getBoundingClientRect(), key = !e.clientX && !e.clientY || e.button !== 2 && !e.ctrlKey;
      setOn({ x: key ? r.left + 24 : e.clientX, y: key ? r.top + 24 : e.clientY, print: el.dataset.print!, entry: el.dataset.entry, line: el.dataset.line, from: document.activeElement as HTMLElement | null });
    };
    document.addEventListener('contextmenu', open); return () => document.removeEventListener('contextmenu', open);
  }, []);
  useEffect(() => setOn(undefined), [route.key]);
  const about = (o?: On) => { const print = o && db.printById(o.print), entry = o?.entry ? data.entries.find((e) => e.id === o.entry) : undefined; return { print, entry }; };
  const close = (back = true) => { if (back) on?.from?.focus?.({ preventScroll: true }); setOn(undefined); };
  const list = (o: On): Item[] => {
    const { print, entry } = about(o); if (!print) return [];
    const name = print.card.name.split(' // ')[0], deck = o.line && route.path[0] === 'deck' ? data.decks.find((d) => d.id === route.path[1]) : undefined, line = deck?.cards.find((c) => lineKey(c) === o.line);
    const step = (by: number) => { const r = stepEntry(entry!.id, by); if (r) say(r.qty ? `Now ${plural(r.qty, 'copy', 'copies')} of ${name}` : `Removed ${name} from your collection`, 'Undo', r.undo); };
    const count = (qty: number) => { const undo = editDeck(deck!.id, (d) => ({ ...d, cards: countDeckCard(d.cards, { oid: line!.oid, board: line!.board, print: line!.print, qty }) })); say(qty ? `Now ${qty} ${name}` : `Removed ${name}`, 'Undo', undo); };
    const copy: Item = ['list', 'Copy name', () => void copyText(name, 'Name copied')];
    if (line) return [['search', 'Open', () => go(`card/${line.oid}?p=${line.print ?? ''}&d=${deck!.id}&l=${encodeURIComponent(o.line!)}`)], ['plus', 'One more', () => count(line.qty + 1)], ...(line.qty > 1 ? [['minus', 'One fewer', () => count(line.qty - 1)] as Item] : []), copy, ['trash', 'Remove from deck', () => count(0), true]];
    if (entry) return [['search', 'Open', () => go(`card/${entry.oid}?p=${print.id}&e=${entry.id}`)], ['collection', 'Move to a binder', () => setDoing({ what: 'move', on: o })], ['decks', 'Add to a deck', () => setDoing({ what: 'list', on: o })], ['tag', 'Tags', () => setDoing({ what: 'tag', on: o })], ['plus', 'Add one copy', () => step(1)], copy, ['minus', entry.qty === 1 ? 'Remove from collection' : 'Remove one copy', () => step(-1), entry.qty === 1]];
    return [['search', 'Open', () => go(`card/${print.card.oid}?p=${print.id}`)], ['plus', 'Add to collection', () => setDoing({ what: 'add', on: o })], ['decks', 'Add to a deck', () => setDoing({ what: 'list', on: o })], copy];
  };
  const { print, entry } = about(doing?.on), done = () => setDoing(undefined), items = on ? list(on) : [];
  return (
    <>
      {on && items.length > 0 && <PointMenu key={`${on.x} ${on.y}`} at={on} title={about(on).print!.card.name} items={items} onClose={close} />}
      {doing?.what === 'move' && entry && <MoveSheet cards={[entry]} onClose={done} />}
      {doing?.what === 'tag' && entry && <TagSheet ids={[entry.id]} onClose={done} />}
      {doing?.what === 'list' && print && <ListSheet held={[{ card: print.card, print, ...(entry ? { entry } : {}) } as Held]} onClose={done} />}
      {doing?.what === 'add' && print && <AddSheet print={print} onClose={done} />}
    </>
  );
}
function PointMenu({ at, title, items, onClose }: { at: { x: number; y: number }; title: string; items: Item[]; onClose: (back?: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null), [spot, setSpot] = useState({ left: at.x, top: at.y });
  useLayoutEffect(() => { const r = ref.current!.getBoundingClientRect(); setSpot({ left: Math.max(8, Math.min(at.x, innerWidth - r.width - 8)), top: Math.max(8, at.y + r.height > innerHeight - 8 ? at.y - r.height : at.y) }); ref.current!.querySelector('button')!.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) onClose(false); }, gone = () => onClose(false);
    addEventListener('pointerdown', away, true); addEventListener('scroll', gone, { passive: true, once: true }); addEventListener('resize', gone); addEventListener('blur', gone);
    return () => { removeEventListener('pointerdown', away, true); removeEventListener('scroll', gone); removeEventListener('resize', gone); removeEventListener('blur', gone); };
  }, []);
  const key = (e: KeyboardEvent) => {
    const all = [...ref.current!.querySelectorAll('button')], i = all.indexOf(document.activeElement as HTMLButtonElement);
    const to = e.key === 'ArrowDown' ? (i + 1) % all.length : e.key === 'ArrowUp' ? (i - 1 + all.length) % all.length : e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : -1;
    if (to >= 0) { e.preventDefault(); all[to].focus(); } else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); onClose(); }
  };
  return (
    <div ref={ref} className="point-menu" role="menu" aria-label={title} style={spot} onKeyDown={key} onContextMenu={(e) => e.preventDefault()}>
      <p>{title}</p>
      {items.map(([icon, says, run, danger]) => <button type="button" role="menuitem" tabIndex={-1} key={says} className={cx(danger && 'danger')} onClick={() => { onClose(); run(); }}><Icon name={icon} size={18} />{says}</button>)}
    </div>
  );
}

// Going anywhere ---------------------------------------------------------------------------------------------

const PLACES: [to: string, name: string, icon: IconName, also?: string][] = [
  ['', 'Collection', 'grid', 'home cards'], ['decks', 'Decks', 'decks'], ['search', 'Search all cards', 'search', 'find'], ['play', 'Play', 'playtest', 'playgroups games'], ['table/quick', 'Life counter', 'heart', 'commander damage poison'], ['playtest', 'Playtest', 'playtest', 'simulate watch'], ['stats', 'Stats', 'stats', 'numbers charts'], ['value', 'Value', 'value', 'prices worth money'], ['wants', 'Wants', 'heart', 'wishlist trade'],
  ['build', 'What can I build?', 'decks'], ['goals', 'Goals', 'star', 'sets'], ['tags', 'Tags', 'tag'], ['history', 'History', 'history', 'undo deleted changes'], ['import', 'Import', 'upload', 'file list backup restore'], ['compare', 'Compare decks', 'arrange'], ['scan', 'Scan cards', 'scan', 'camera'], ['account', 'Account and friends', 'account', 'sign in'], ['sharing', 'Sharing', 'eye', 'private public links who can see'], ['settings', 'Settings', 'gear', 'backup layout'],
];
interface Hit { key: string; to: string; name: string; note?: string; icon?: IconName; image?: ReactNode }
export function JumpSheet({ onClose }: { onClose: () => void }) {
  const db = useDB(), { binders, decks, searches, owned } = useData(), [text, setText] = useState(''), [at, setAt] = useState(0), id = useId(), typed = useDeferredValue(text.trim().toLowerCase()), box = useRef<HTMLDivElement>(null);
  const find = (typed: string): Hit[] => {
    const words = typed.split(/\s+/).filter(Boolean), fits = (s: string) => { const l = s.toLowerCase(); return words.every((w) => l.includes(w)); };
    const mine: Hit[] = [
      ...binders.map((b) => ({ key: b.id, to: `binder/${b.id}`, name: binderLabel(b, binders), note: 'Binder', icon: 'collection' as const })), ...decks.map((d) => ({ key: d.id, to: `deck/${d.id}`, name: d.name, note: 'Deck', icon: 'decks' as const })), ...searches.map((s) => ({ key: s.id, to: `search/${s.id}`, name: s.name, note: s.shelf ? 'Smart Binder' : 'Saved search', icon: 'search' as const })),
    ].filter((h) => fits(h.name));
    const pages = PLACES.filter(([, name, , also]) => fits(`${name} ${also ?? ''}`)).map(([to, name, icon]) => ({ key: `/${to}`, to, name, icon }));
    if (!words.length) return [...pages, ...mine].slice(0, 60);
    const cards = suggestCards(db, typed, 7).filter((s) => !s.guess || !(mine.length + pages.length)).map((s) => ({ key: s.print.id, to: `card/${s.card.oid}?p=${s.print.id}`, name: s.back ? s.card.faces![1].name : s.card.name, note: [s.card.type.split(' // ')[0], owned.get(s.card.oid) && `own ${owned.get(s.card.oid)}`].filter(Boolean).join(', '), image: <CardImage print={s.print} size="small" named /> }));
    return [...mine.slice(0, 8), ...pages.slice(0, 5), ...cards];
  };
  const hits = useMemo(() => find(typed), [typed, binders, decks, searches, db, owned]);
  const now = Math.min(at, Math.max(0, hits.length - 1));
  useEffect(() => { box.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [now, hits]);
  const take = (h: Hit) => { onClose(); go(h.to); };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (hits.length) setAt((now + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length); }
    // Someone quick can press Enter before the list has caught up, and means what they typed rather than what's still showing.
    else if (e.key === 'Enter') { e.preventDefault(); const said = text.trim().toLowerCase(), h = said === typed ? hits[now] : find(said)[0]; if (h) take(h); }
  };
  return (
    <Sheet title="Go to" onClose={onClose}>
      <div className="search-bar"><label className="search-box"><Icon name="search" size={20} /><input ref={(x) => x?.setAttribute('autofocus', '')} type="text" role="combobox" aria-expanded="true" aria-controls={id} aria-activedescendant={hits.length ? `${id}-${now}` : undefined} aria-label="A card, deck, binder or page" placeholder="A card, deck, binder or page" autoComplete="off" spellCheck={false} value={text} onChange={(e) => { setText(e.target.value); setAt(0); }} onKeyDown={key} /></label></div>
      <div ref={box} className="jump" role="listbox" id={id} aria-label="Places">
        {hits.map((h, i) => <button type="button" role="option" tabIndex={-1} id={`${id}-${i}`} aria-selected={i === now} key={h.key} onPointerMove={() => setAt(i)} onClick={() => take(h)}><span className="jump-icon">{h.image ?? <Icon name={h.icon!} size={20} />}</span><b>{h.name}</b>{h.note && <small>{h.note}</small>}</button>)}
        {!hits.length && <p className="hint">Nothing goes by that name.</p>}
      </div>
    </Sheet>
  );
}

const MAC = /Mac|iP(hone|ad)/.test(navigator.platform);
export const JUMP_KEYS = MAC ? '⌘K' : 'Ctrl K';
const KEYS: [string, string][] = [
  [JUMP_KEYS, 'Go to any card, deck, binder or page'], ['/', 'Search this page'], ['Arrow keys', 'Move between cards. An open card follows along'], ['Enter', 'Open the card'], ['Space', 'Select the card'], ['Shift and arrows, or Shift and click', 'Select a range'],
  [`${MAC ? '⌘' : 'Ctrl'} and click`, 'Select one more'], ['Right-click', 'What you can do with a card'], ['Esc', 'Close the card, or stop selecting'], ['?', 'Show these'],
];
export function KeysSheet({ onClose }: { onClose: () => void }) {
  return <Sheet title="Keyboard and mouse" onClose={onClose}><dl className="keys">{KEYS.map(([k, what]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{what}</dd></div>)}</dl><p className="hint">Drag cards onto a binder to move them, or onto a deck to add them to its list. Drop a file from another app anywhere to import it.</p></Sheet>;
}

// Everything that listens to the whole window ----------------------------------------------------------------

let handed: { name: string; text: string } | undefined;
/** A file that was dropped on the window, for the import page to open. It's given once. */
export const takeFile = () => { const f = handed; handed = undefined; return f; };
const openers = new Set<(what: 'jump' | 'keys') => void>();
export const openJump = () => { for (const f of openers) f('jump'); };
export const openKeys = () => { for (const f of openers) f('keys'); };

export function DeskKeys() {
  const [open, setOpen] = useState<'' | 'jump' | 'keys'>(''), [drop, setDrop] = useState(false);
  useEffect(() => { openers.add(setOpen); return () => { openers.delete(setOpen); }; }, []);
  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      const busy = !!document.querySelector('dialog[open]'), typing = !!(e.target as Element).closest?.('input, textarea, select, [contenteditable]');
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!busy) setOpen('jump'); return; }
      if (busy || typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '/') { e.preventDefault(); const box = document.querySelector<HTMLInputElement>('.page input[type=search]'); if (box) { box.focus(); box.select(); box.scrollIntoView({ block: 'nearest' }); } else setOpen('jump'); }
      else if (e.key === '?') { e.preventDefault(); setOpen('keys'); }
    };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, []);
  useEffect(() => {
    const files = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files') && !document.querySelector('dialog[open]');
    const over = (e: DragEvent) => { if (!files(e)) return; e.preventDefault(); e.dataTransfer!.dropEffect = 'copy'; setDrop(true); };
    const leave = (e: DragEvent) => { if (!e.relatedTarget) setDrop(false); };
    const take = async (e: DragEvent) => {
      if (!files(e)) return; e.preventDefault(); setDrop(false);
      const f = e.dataTransfer!.files[0]; if (!f) return;
      if (/^(image|video|audio)\//.test(f.type) || /\.(pdf|zip|xlsx?|docx?)$/i.test(f.name)) { say('That kind of file can’t be read. Drop a CSV, a text list or a backup'); return; }
      if (f.size > 60e6) { say('That file is too big to be a card list'); return; }
      handed = { name: f.name, text: await f.text() };
      go('import'); dispatchEvent(new Event('file-handed'));
    };
    addEventListener('dragover', over); addEventListener('dragleave', leave); addEventListener('drop', take);
    return () => { removeEventListener('dragover', over); removeEventListener('dragleave', leave); removeEventListener('drop', take); };
  }, []);
  return (
    <>
      <CardMenu />
      {open === 'jump' && <JumpSheet onClose={() => setOpen('')} />}
      {open === 'keys' && <KeysSheet onClose={() => setOpen('')} />}
      {drop && <div className="drop-here" aria-hidden="true"><p><Icon name="upload" size={32} />Drop to import<small>A CSV, a text list or a backup. You’ll see what’s in it first.</small></p></div>}
    </>
  );
}
