import { useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type DragEvent, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { COLOR_NAME, colorsOf, hasBack, imageUrl, PRINT, type Card, type Printing, type SetInfo } from '../core/cards.ts';
import { Icon, type IconName } from './icons.tsx';
import { back, closeCard } from './router.ts';
import { Beside } from './wide.ts';
import { getEpoch, saved } from '../store/store.ts';
import { choosePref, onPref, readPref } from '../store/prefs.ts';

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

// Page frame -------------------------------------------------------------------------------------------------

export function Header({ title, sub, backTo, actions, children, top, over, brand }: { /** The app's name above the title, on the screen it opens to. */ brand?: boolean; /** One of the main places, with its name in large type. */ top?: boolean; /** Floats over a picture. The page shows its own title there, and the bar takes it over once that has scrolled away. */ over?: boolean; title: string; sub?: ReactNode; backTo?: string; actions?: ReactNode; children?: ReactNode }) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    if (!over) return;
    const look = () => setPast(scrollY > 120);
    look(); addEventListener('scroll', look, { passive: true });
    return () => removeEventListener('scroll', look);
  }, [over]);
  // Beside another page it's a heading with a close button. The keyboard lands on it when a card is opened that way.
  if (useContext(Beside)) return <div className="side-head"><h2 tabIndex={-1}>{title}</h2><IconButton icon="close" label="Close this card" onClick={closeCard} /></div>;
  return (
    <header className={cx('header', top && 'header-top', over && 'header-over', past && 'header-past')}>
      {brand && <img className="header-brand" src="brand/wordmark-on-dark.svg" width={601} height={100} alt="MTG Archive" />}
      <div className="header-row">
        {backTo !== undefined && <IconButton icon="back" label="Back" onClick={() => back(backTo)} />}
        <div className="header-text">
          {over ? <p className="header-name" aria-hidden="true">{title}</p> : <><h1>{title}</h1>{sub && <p>{sub}</p>}</>}
        </div>
        <div className="header-actions">{actions}</div>
      </div>
      {children}
    </header>
  );
}

/** The body of a page that can also be shown beside another one, which already has the main part of the screen. */
export const Main = ({ className, children }: { className?: string; children: ReactNode }) => <main className={className} role={useContext(Beside) ? 'group' : undefined}>{children}</main>;

export function IconButton({ icon, label, onClick, active, badge, disabled }: { icon: IconName; label: string; onClick: () => void; active?: boolean; badge?: number; disabled?: boolean }) {
  return (
    <button type="button" className={cx('icon-btn', active && 'on')} aria-label={badge ? `${label}, ${badge} active` : label} title={label} aria-pressed={active} onClick={onClick} disabled={disabled}>
      <Icon name={icon} />
      {!!badge && <span className="badge">{badge}</span>}
    </button>
  );
}

export function Button({ children, onClick, kind = 'plain', icon, disabled, type = 'button', wide, label }: { children: ReactNode; /** Says more than the visible text, for screen readers. */ label?: string; onClick?: () => void; kind?: 'main' | 'plain' | 'quiet' | 'danger'; icon?: IconName; disabled?: boolean; type?: 'button' | 'submit'; wide?: boolean }) {
  return (
    <button type={type} aria-label={label} className={cx('btn', `btn-${kind}`, wide && 'btn-wide')} onClick={onClick} disabled={disabled}>
      {icon && <Icon name={icon} size={20} />}
      <span>{children}</span>
    </button>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action && <div className="empty-actions">{action}</div>}
    </div>
  );
}

// Choices ----------------------------------------------------------------------------------------------------

export function Segmented<T extends string>({ value, options, onChange, label, text }: { /** Words on a line, for the parts of a page. */ text?: boolean; value: T; /** What's kept, the words on the button, and more for a screen reader if they need it. */ options: readonly (readonly [T, string, string?])[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className={text ? 'text-tabs' : 'segmented'} role="group" aria-label={label}>
      {options.map(([v, words, more]) => (
        <button type="button" key={v} aria-label={more} aria-pressed={v === value} onClick={() => onChange(v)}>{words}</button>
      ))}
    </div>
  );
}

export function Chip({ on, onClick, children, label }: { on?: boolean; onClick: () => void; children: ReactNode; label?: string }) {
  return <button type="button" className="chip" aria-pressed={!!on} aria-label={label} onClick={onClick}>{children}</button>;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

export function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <Field label={label}>
      {(id) => (
        <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)}>
          {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      )}
    </Field>
  );
}

export function Stepper({ value, onChange, min = 0, max = 99999, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label: string }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" aria-label="One fewer" disabled={value <= min} onClick={() => onChange(value - 1)}><Icon name="minus" size={18} /></button>
      <output aria-live="polite">{value}</output>
      <button type="button" aria-label="One more" disabled={value >= max} onClick={() => onChange(value + 1)}><Icon name="plus" size={18} /></button>
    </div>
  );
}

// Sheets and messages ----------------------------------------------------------------------------------------

export function Sheet({ title, onClose, children, footer, aside }: { /** On a wide screen it stands to one side, so what it changes can be seen. */ aside?: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const closing = useRef(onClose);
  closing.current = onClose;
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    sheets = [...sheets, d];
    toastListeners.forEach((l) => l());
    const root = document.documentElement;
    root.classList.add('locked');
    // iOS slides the keyboard over the page instead of shrinking it, so lift the sheet by hand.
    const vv = window.visualViewport;
    const lift = () => d.style.setProperty('--kb', `${Math.max(0, Math.round(innerHeight - (vv?.height ?? innerHeight) - (vv?.offsetTop ?? 0)))}px`);
    vv?.addEventListener('resize', lift);
    vv?.addEventListener('scroll', lift);
    // A card chosen here opens beside the page, so this is done.
    const onOpened = () => closing.current();
    addEventListener('card-opened', onOpened);
    return () => {
      vv?.removeEventListener('resize', lift);
      vv?.removeEventListener('scroll', lift);
      removeEventListener('card-opened', onOpened);
      sheets = sheets.filter((x) => x !== d);
      toastListeners.forEach((l) => l());
      d.close(); if (!document.querySelector('dialog[open]')) root.classList.remove('locked'); };
  }, []);
  // Drawn outside the page, so it stays up when the window is made narrower and something else takes the page's place.
  return createPortal(
    <dialog ref={ref} className={cx('sheet', aside && 'sheet-aside')} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="sheet-box">
        <div className="sheet-head">
          <h2>{title}</h2>
          <IconButton icon="close" label="Close" onClick={onClose} />
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </dialog>, document.body
  );
}

export function MenuItem({ icon, children, onClick, danger, detail }: { icon?: IconName; children: ReactNode; onClick: () => void; danger?: boolean; detail?: string }) {
  return (
    <button type="button" className={cx('menu-item', danger && 'danger')} onClick={onClick}>
      {icon && <Icon name={icon} size={22} />}
      <span><span>{children}</span>{detail && <small>{detail}</small>}</span>
    </button>
  );
}

export function Confirm({ title, children, action, onConfirm, onClose, danger }: { title: string; children: ReactNode; action: string; onConfirm: () => void; onClose: () => void; danger?: boolean }) {
  return (
    <Sheet title={title} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button kind={danger ? 'danger' : 'main'} onClick={() => { onConfirm(); onClose(); }}>{action}</Button></>}>
      <p>{children}</p>
    </Sheet>
  );
}

interface Toast { id: number; text: string; action?: string; run?: () => void }
let toast: Toast | null = null;
const toastListeners = new Set<() => void>();
/** Open sheets, the top one last. Nothing outside the top one can be seen properly or tapped, so messages are shown in it. */
let sheets: HTMLDialogElement[] = [];
let toastTimer: ReturnType<typeof setTimeout>;
/** A short message. One that offers Undo reports a change, so it waits until that change is really on the device. */
export function say(text: string, action?: string, run?: () => void) {
  if (action === 'Undo') void saved().then(() => show(text, action, run), () => {});
  else show(text, action, run);
}
function show(text: string, action?: string, run?: () => void) {
  toast = { id: Date.now(), text, action, run };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast = null; toastListeners.forEach((l) => l()); }, action ? 7000 : 4000);
  toastListeners.forEach((l) => l());
}
export function Toasts() {
  const listen = (f: () => void) => { toastListeners.add(f); return () => { toastListeners.delete(f); }; };
  const t = useSyncExternalStore(listen, () => toast), over = useSyncExternalStore(listen, () => sheets.at(-1));
  const messages = (
    <div className="toasts" role="status">
      {t && (
        <div className="toast" key={t.id}>
          <span>{t.text}</span>
          {t.action && <button type="button" onClick={() => { t.run?.(); toast = null; toastListeners.forEach((l) => l()); }}>{t.action}</button>}
        </div>
      )}
    </div>
  );
  return over ? createPortal(messages, over) : messages;
}

// Card pieces ------------------------------------------------------------------------------------------------

const SYMBOL_TEXT: Record<string, string> = { T: '↷', Q: '↶', E: 'ϟ', S: '❄', P: 'ϕ', CHAOS: '✺', A: 'A', TK: '★', '½': '½', '∞': '∞', PW: '◆' };
const SYMBOL_NAME: Record<string, string> = { T: 'tap', Q: 'untap', E: 'energy', S: 'snow', X: 'X', C: 'colorless' };
function Pip({ s }: { s: string }) {
  const parts = s.split('/');
  const colored = parts.filter((p) => /^[WUBRGC]$/.test(p));
  const name = COLOR_NAME[s]?.toLowerCase() ?? SYMBOL_NAME[s] ?? parts.map((p) => COLOR_NAME[p]?.toLowerCase() ?? (p === 'P' ? 'Phyrexian' : p)).join(' or ');
  const cls = colored.length === 2 ? `pip pip-two a-${colored[0]} b-${colored[1]}` : `pip pip-${colored[0] ?? 'N'}`;
  return <span className={cls} role="img" aria-label={name}>{colored.length === 2 ? '' : parts.includes('P') ? 'ϕ' : colored.length === 1 && parts.length > 1 ? parts.find((p) => !/[WUBRG]/.test(p)) : SYMBOL_TEXT[s] ?? s}</span>;
}
export function Mana({ cost }: { cost: string }) {
  if (!cost) return null;
  return <span className="mana">{cost.split(/(\{[^}]+\}|\s*\/\/\s*)/).filter(Boolean).map((t, i) => (t[0] === '{' ? <Pip key={i} s={t.slice(1, -1).toUpperCase()} /> : <span key={i} className="mana-split">/</span>))}</span>;
}
export function RulesText({ text }: { text: string }) {
  return (
    <div className="rules">
      {text.split('\n').map((line, i) => (
        <p key={i}>{line.split(/(\{[^}]+\}|\([^)]*\))/).map((t, j) => (t[0] === '{' ? <Pip key={j} s={t.slice(1, -1).toUpperCase()} /> : t[0] === '(' ? <i key={j}>{t.split(/(\{[^}]+\})/).map((u, k) => (u[0] === '{' ? <Pip key={k} s={u.slice(1, -1).toUpperCase()} /> : u))}</i> : t))}</p>
      ))}
    </div>
  );
}
export function Colors({ mask }: { mask: number }) {
  const l = colorsOf(mask);
  return <span className="mana">{l.length ? l.map((c) => <Pip key={c} s={c} />) : <Pip s="C" />}</span>;
}

export function SetIcon({ set, rarity }: { set: SetInfo; rarity?: string }) {
  const url = `url("https://svgs.scryfall.io/sets/${set.icon}.svg")`;
  return <span className={cx('set-icon', rarity && `r-${rarity}`)} style={{ maskImage: url, WebkitMaskImage: url }} aria-hidden="true" />;
}

const frameClass = (c: Card) => { const l = colorsOf(c.colors); return /\bLand\b/.test(c.type) ? 'L' : l.length > 1 ? 'M' : l[0] ?? 'C'; };

/** The card picture, with a readable stand-in while it loads or when there is no connection. */
export function CardImage({ print, size = 'normal', face = 'front', eager, named }: { print: Printing; size?: 'small' | 'normal' | 'large'; face?: 'front' | 'back'; eager?: boolean; /** The card's name is written beside it, so a screen reader needn't say it twice. */ named?: boolean }) {
  const url = imageUrl(print, size, face);
  const [state, setState] = useState<'loading' | 'ok' | 'bad'>('loading');
  useEffect(() => setState('loading'), [url]);
  const c = print.card;
  const f = (c.faces && hasBack(print) ? c.faces[face === 'back' ? 1 : 0] : undefined) ?? { name: c.name, mana: c.mana, type: c.type, text: c.text, power: c.power, toughness: c.toughness, loyalty: c.loyalty };
  return (
    <span className={cx('card-img', `card-${size}`)}>
      {state !== 'ok' && (
        <span className={`card-proxy f-${frameClass(c)}`} aria-hidden={named || state === 'loading'}>
          <span className="proxy-top"><b>{f.name}</b><Mana cost={f.mana} /></span>
          <span className="proxy-type">{f.type}</span>
          <span className="proxy-text">{f.text}</span>
          <span className="proxy-foot"><span>{print.set.code.toUpperCase()} {print.number}</span>{f.power != null && <span className="proxy-pt">{f.power}/{f.toughness}</span>}</span>
        </span>
      )}
      {state !== 'bad' && !(print.flags & PRINT.noImage && size === 'small') && (
        <img src={url} alt={named ? '' : f.name} loading={eager ? 'eager' : 'lazy'} decoding="async" className={state === 'ok' ? 'in' : ''} onLoad={() => setState('ok')} onError={() => setState('bad')} />
      )}
    </span>
  );
}

/** How much larger than usual the reader's text is, for rows whose height has to be known ahead of time. */
export const remScale = () => (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16;

// Long lists -------------------------------------------------------------------------------------------------

/** Renders only the rows near the screen, so a list of 30,000 cards scrolls smoothly. The arrow keys move between them. */
export function Virtual<T>({ items, rowHeight, minWidth, gap = 0, render, keyOf, onStep, onSpace, onDrag }: { items: T[]; rowHeight: number | ((colWidth: number) => number); minWidth?: number; gap?: number; render: (item: T, i: number) => ReactNode; keyOf: (item: T, i: number) => string; /** The keyboard moved from one to another. */ onStep?: (to: number, from: number, shift: boolean) => void; /** Space was pressed on one. Without this it opens it, as Enter does. */ onSpace?: (i: number) => void; onDrag?: (item: T, e: DragEvent) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ width: 0, top: 0, from: 0, to: 12 });
  const cols = minWidth && view.width ? Math.max(2, Math.floor((view.width + gap) / (minWidth + gap))) : 1;
  const colWidth = (view.width - gap * (cols - 1)) / cols;
  const h = (typeof rowHeight === 'number' ? rowHeight : rowHeight(colWidth || 160)) + gap;
  const rows = Math.ceil(items.length / cols);
  // When the width changes, so does which row a card is in. Keep looking at the same card: the one in use if it's in sight, or else the first one.
  const seenWidth = useRef(0), spot = useRef<{ i: number; y: number; cols: number; h: number; scroll: number }>(undefined);
  const look = (on?: Element) => {
    const el = ref.current!, top = el.getBoundingClientRect().top, used = (on ?? el.querySelector('[aria-current="true"]') ?? document.activeElement)?.closest<HTMLElement>('.cell');
    const y = (i: number) => top + Math.floor(i / cols) * h, at = used && el.contains(used) ? Number(used.dataset.i) : -1;
    const i = at >= 0 && y(at) > 0 && y(at) < innerHeight ? at : top < 0 ? Math.ceil(-top / h) * cols : -1;
    spot.current = { i, y: i < 0 ? 0 : y(i), cols, h, scroll: scrollY };
  };
  useLayoutEffect(() => {
    const was = spot.current;
    if (!view.width || !was || (was.cols === cols && was.h === h)) return;
    if (was.i >= 0) scrollBy(0, ref.current!.getBoundingClientRect().top + Math.floor(was.i / cols) * h - Math.min(was.y, innerHeight / 2));
    spot.current = { ...was, cols, h, scroll: scrollY };
  }, [cols, h, view.width]);
  useLayoutEffect(() => {
    const el = ref.current!;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      // The page is out of sight behind an open card, and will be back as it was.
      if (!r.width) return;
      const from = Math.max(0, Math.floor((-r.top - 600) / h));
      const to = Math.max(from + 4, Math.ceil((innerHeight - r.top + 600) / h));
      // A new width is dealt with before the place is noted again.
      if (r.width === seenWidth.current && scrollY !== spot.current?.scroll) look();
      seenWidth.current = r.width;
      setView((v) => (v.from === from && v.to === to && v.width === r.width ? v : { width: r.width, top: r.top, from, to }));
    };
    const later = () => { raf ||= requestAnimationFrame(measure); };
    measure();
    addEventListener('scroll', later, { passive: true });
    const ro = new ResizeObserver(later);
    ro.observe(el);
    return () => { removeEventListener('scroll', later); ro.disconnect(); cancelAnimationFrame(raf); };
  }, [h, rows]);
  const from = Math.min(view.from, Math.max(0, rows - 1));
  const shown = items.slice(from * cols, Math.min(rows, view.to) * cols);
  /** Which one the keyboard is on, if it's on the card itself rather than a button at its end. */
  const atOf = (e: { target: EventTarget }) => { const cell = (e.target as Element).closest<HTMLElement>('.cell'); return cell && cell.querySelector('button') === e.target ? Number(cell.dataset.i) : -1; };
  const onKeyDown = (e: KeyboardEvent) => {
    const i = atOf(e);
    if (i < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === ' ' && onSpace) { e.preventDefault(); if (!e.repeat) onSpace(i); return; }
    const by = e.key === 'ArrowDown' ? cols : e.key === 'ArrowUp' ? -cols : cols > 1 && e.key === 'ArrowRight' ? 1 : cols > 1 && e.key === 'ArrowLeft' ? -1 : 0, to = i + by;
    if (!by) return;
    e.preventDefault();
    const next = ref.current!.querySelector<HTMLElement>(`[data-i="${to}"] button`);
    if (to < 0 || to >= items.length || !next) return;
    next.focus();
    onStep?.(to, i, e.shiftKey);
  };
  return (
    <div ref={ref} className="virtual" style={{ height: Math.max(0, rows * h - gap) }} onFocus={(e) => look(e.target as Element)} onPointerDown={(e) => look(e.target as Element)} onKeyDown={onKeyDown} onKeyUp={(e) => { if (e.key === ' ' && onSpace && atOf(e) >= 0) e.preventDefault(); }}>
      <div className="virtual-in" style={{ transform: `translateY(${from * h}px)`, gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: h - gap, gap }}>
        {view.width > 0 && shown.map((x, i) => <div key={keyOf(x, from * cols + i)} className="cell" data-i={from * cols + i} draggable={onDrag ? true : undefined} onDragStart={onDrag && ((e) => onDrag(x, e))}>{render(x, from * cols + i)}</div>)}
      </div>
    </div>
  );
}

export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/** State that survives leaving a screen and coming back, but not closing the app. */
const kept = new Map<string, unknown>();
let keptFor = 0;
export function useKept<T>(key: string, initial: T): [T, (v: T | ((old: T) => T)) => void] {
  // What was typed belongs to whoever was using the app then.
  if (getEpoch() !== keptFor) { kept.clear(); keptFor = getEpoch(); }
  const [v, setV] = useState<T>(() => (kept.has(key) ? (kept.get(key) as T) : initial));
  const set = useMemo(() => (n: T | ((old: T) => T)) => setV((old) => { const next = typeof n === 'function' ? (n as (o: T) => T)(old) : n; kept.set(key, next); return next; }), [key]);
  return [v, set];
}
/** Set what a screen will show when it opens next. */
export function keepFor(key: string, value: unknown) {
  if (getEpoch() !== keptFor) { kept.clear(); keptFor = getEpoch(); }
  kept.set(key, value);
}
/** A small preference remembered on this device. */
export function usePref<T extends string | boolean>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => (readPref(key) as T) ?? initial);
  // The account may bring a choice made elsewhere while this is on screen.
  useEffect(() => onPref((k, own) => { if (k === key && !own) setV((readPref(key) as T) ?? initial); }), [key]);
  return [v, (n) => { setV(n); choosePref(key, n); }];
}

/** Hand a file to the iOS share sheet, or download it where there is none. @returns false if the user backed out. */
export async function giveFile(name: string, text: string, type: string): Promise<boolean> {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [file], title: name }); return true; }
    catch (e) { if ((e as Error).name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return true;
}
export async function copyText(text: string, done: string) {
  try { await navigator.clipboard.writeText(text); say(done); }
  catch { say('Copying was blocked. Select the text and copy it yourself.'); }
}
export async function shareLink(title: string, url: string) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title, url }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  await copyText(url, 'Link copied');
}
