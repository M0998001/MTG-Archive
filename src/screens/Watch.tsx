// Watch a simulated game: real cards on a table, moving as they're drawn, cast, tapped, attacked with and lost.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { CARD, hasBack, imageUrl, type Card, type CardDB, type Printing } from '../core/cards.ts';
import type { Beat, Shown, Side, Thing } from '../playtest/film.ts';
import type { Seat } from '../playtest/decks.ts';
import { letter, type Game } from '../playtest/game.ts';
import { useDB } from '../ui/app-context.ts';
import { Icon } from '../ui/icons.tsx';
import { sound, wakeSound } from '../ui/sounds.ts';
import { CardImage } from '../ui/parts.tsx';

type Face = { print: Printing; side: 'front' | 'back' };
const COLORS = ['w', 'u', 'b', 'r', 'g'];
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Finds the picture for a name: the printing chosen in the deck, then the usual one, then a matching token. */
function gallery(db: CardDB, seats: Seat[]) {
  const chosen = new Map<string, Printing>(), backs = new Map<string, Card>(), tokens = new Map<string, Card[]>(), done = new Map<string, Face | undefined>();
  for (const s of seats) for (const [name, id] of Object.entries(s.prints ?? {})) { const p = db.printById(id); if (p && !chosen.has(name)) chosen.set(name, p); }
  for (const c of db.cards) {
    if (c.faces?.[1] && !(c.flags & CARD.extra)) backs.set(c.faces[1].name, c);
    if (/\bToken\b/.test(c.type)) for (const n of new Set([c.name, ...(c.faces ?? []).map((f) => f.name)])) tokens.set(n, [...(tokens.get(n) ?? []), c]);
  }
  return (x: Shown): Face | undefined => {
    const key = x.token ? `${x.name}/${x.p}/${x.t}/${x.colors}` : x.name;
    if (done.has(key)) return done.get(key);
    let face: Face | undefined;
    if (x.token) {
      const word = new RegExp(`\\b${x.name.replace(/[^\w ]/g, '.')}\\b`), all = tokens.get(x.name) ?? [...tokens].flatMap(([n, l]) => (word.test(n) ? l : [])), size = (c: Card) => Number(c.power === String(x.p) && c.toughness === String(x.t)), best = all.filter((c) => c.colors === ((x.colors ?? 0) & 31)).sort((a, b) => size(b) - size(a))[0] ?? all[0];
      if (best) face = { print: db.defaultPrinting(best), side: best.name !== x.name && best.faces?.[1]?.name === x.name && hasBack(db.defaultPrinting(best)) ? 'back' : 'front' };
    }
    if (!face) {
      const c = db.byName(x.name), back = c && !(c.flags & CARD.extra) ? undefined : backs.get(x.name), card = back ?? c;
      if (card) { const print = chosen.get(x.name) ?? chosen.get(card.name) ?? db.defaultPrinting(card); face = { print, side: back && hasBack(print) ? 'back' : 'front' }; }
    }
    done.set(key, face); return face;
  };
}

const Picture = memo(function Picture({ x, find, big }: { x: Shown; find: (x: Shown) => Face | undefined; big?: boolean }) {
  const f = find(x);
  if (f) return <CardImage print={f.print} face={f.side} size={big ? 'normal' : 'small'} eager named />;
  return <span className={`pw-token t-${COLORS.filter((_, i) => (x.colors ?? 0) & (1 << i)).join('') || 'c'}`}><b>{x.name}</b><i>Token</i></span>;
});
const Back = () => <span className="pw-back" />;

/** One card on the table, with whatever is attached to it tucked behind. */
const Tile = memo(function Tile({ x, find, w, lit, paid, lost, open }: { x: Thing; find: (x: Shown) => Face | undefined; w: number; lit: boolean; paid: boolean; lost: number; open: (x: Shown) => void }) {
  const grown = !!x.plus || !!x.hurt, words = [x.name, x.n ? `${x.n} of them` : '', x.p === undefined ? '' : `${x.p}/${x.t}`, x.tapped ? 'tapped' : '', x.attacking ? 'attacking' : '', x.blocking ? 'blocking' : '', x.sick ? 'just arrived' : '', x.loyalty === undefined ? '' : `${x.loyalty} loyalty`].filter(Boolean).join(', ');
  return <div className={`pw-tile${x.p !== undefined ? ' body' : ''}${x.tapped ? ' tapped' : ''}${x.attacking ? ' attacking' : ''}${x.blocking ? ' blocking' : ''}${x.sick ? ' sick' : ''}${lit ? ' lit' : ''}${paid ? ' paid' : ''}`} style={{ width: w }} data-c={x.id}>
    {x.on?.slice(0, 4).map((y, i) => <button key={y.id} className="pw-on" style={{ top: -(i + 1) * w * 0.17, zIndex: -1 - i }} data-c={y.id} aria-label={`${y.name}, attached to ${x.name}`} onClick={() => open(y)}><Picture x={y} find={find} big={w > 90} /></button>)}
    <button className="pw-card" aria-label={words} onClick={() => open(x)}><Picture x={x} find={find} big={w > 90} />
      {x.p !== undefined && <span className={`pw-pt${grown ? ' grown' : ''}${x.hurt ? ' hurt' : ''}${`${x.p}${x.t}`.length > 2 ? ' long' : ''}`}>{x.p}/{x.t! - (x.hurt ?? 0)}</span>}
      {x.loyalty !== undefined && <span className="pw-pt loyal">{x.loyalty}</span>}
      {!!x.n && <span className="pw-n">×{x.n}</span>}
      {!!lost && <em className="pw-ouch">−{lost}</em>}
    </button>
  </div>;
});

/** Lands and other permanents that are exactly alike are one pile. */
function piles(things: Thing[]): Thing[] {
  const seen = new Map<string, Thing>();
  for (const x of things) { const key = x.on || x.loyalty !== undefined ? `#${x.id}` : `${x.name}/${!!x.tapped}`, old = seen.get(key); if (old) seen.set(key, { ...old, n: (old.n ?? 1) + (x.n ?? 1) }); else seen.set(key, x); }
  return [...seen.values()];
}
/** Creatures with the same name stand next to each other. */
function together(things: Thing[]): Thing[] { const first = new Map<string, number>(); things.forEach((x, i) => { if (!first.has(x.name)) first.set(x.name, i); }); return things.map((x, i) => ({ x, i })).sort((a, b) => first.get(a.x.name)! - first.get(b.x.name)! || a.i - b.i).map((r) => r.x); }
function Row({ things, high, wide, find, lit, open, name }: { things: Thing[]; high: number; wide: number; find: (x: Shown) => Face | undefined; lit: (x: Thing) => { lit: boolean; paid: boolean; lost: number }; open: (x: Shown) => void; name: string }) {
  const n = things.length, full = Math.max(24, high * 63 / 88), gap = 7;
  // Cards overlap before they shrink, and shrink before the names are lost.
  const w = n > 1 ? Math.max(24, Math.min(full, wide / (1 + (n - 1) * 0.42))) : Math.min(full, wide), step = n > 1 ? Math.min(w + gap, (wide - w) / (n - 1)) : 0;
  return <div className={`pw-row${step < w ? ' crowd' : ''}${step < 38 && n > 1 ? ' tight' : ''}`} role="group" aria-label={name} style={{ height: high }}>{things.map((x, i) => <div key={x.id} style={{ marginLeft: i ? step - w : 0, zIndex: step < w ? i : x.attacking || x.blocking ? 40 : i }}><Tile x={x} find={find} w={w} {...lit(x)} open={open} /></div>)}</div>;
}

/** A desk has room for what's happened so far, and a card to read, beside the table. */
const ROOM = typeof matchMedia === 'function' ? matchMedia('(min-width: 1180px) and (min-height: 620px)') : undefined;
const useRoom = () => useSyncExternalStore((f) => { ROOM?.addEventListener('change', f); return () => ROOM?.removeEventListener('change', f); }, () => !!ROOM?.matches);
const ON_LOG = 70;
/** What has happened, newest at the bottom, with whatever card is pointed at above it. It never gives away what's still to come. */
function Log({ film, at, card, find, onGo }: { film: Beat[]; at: number; card?: Shown; find: (x: Shown) => Face | undefined; onGo: (i: number) => void }) {
  const end = useRef<HTMLLIElement>(null), from = Math.max(0, at - ON_LOG);
  useEffect(() => { const l = end.current?.closest('ol'); if (l) l.scrollTop = l.scrollHeight; }, [at, card]);
  return <aside className="pw-log" aria-label="What’s happened">
    <div className="pw-look">{card ? <Picture x={card} find={find} big /> : <p>Point at a card to read it here.</p>}</div>
    <ol>{film.slice(from, at + 1).map((x, i) => { const n = from + i, now = n === at; return !x.text ? null : <li key={n} ref={now ? end : undefined} className={x.kind === 'turn' ? 'turn' : undefined}><button type="button" aria-current={now ? 'step' : undefined} onClick={() => onGo(n)}><Say text={x.text} /></button></li>; })}</ol>
  </aside>;
}

/** How much room one player's side has. */
interface Room { field: number; wide: number; /** The height of the strip with their name and life. */ bar: number; /** Only what matters most fits on that strip. */ narrow?: boolean }
const SPEEDS = [0.5, 1, 2];
const TIME: Record<Beat['kind'], number> = { start: 900, turn: 1100, draw: 650, land: 850, cast: 2250, attack: 1300, block: 1400, damage: 1200, note: 1000, end: 0 };
const timeOf = (b: Beat) => (b.kind === 'note' ? Math.min(2400, 800 + b.text.length * 13) : b.kind === 'block' && !b.pairs?.length ? 500 : TIME[b.kind]);

/** Which two players are on screen at each moment. The first seat stays at the bottom unless the others are fighting each other. */
function follow(film: Beat[], seats: number): [number, number][] {
  let upper = 1;
  return film.map((b) => {
    if (seats < 3) return [1, 0];
    const to = b.to ?? b.by;
    if (b.by !== 0 && b.to !== undefined && to !== 0 && to !== b.by) { upper = b.by; return [b.by, to]; }
    if (b.by !== 0) upper = b.by; else if (to !== 0) upper = to; else if (b.sides[upper].out) upper = b.sides.findIndex((s, i) => i > 0 && !s.out);
    if (upper < 1) upper = 1;
    return [upper, 0];
  });
}

/** Seat letters in a line of text, shown as that player's badge. */
const Say = ({ text }: { text: string }) => <>{text.split(/(^[A-D](?=[ ’])| [A-D](?=[ .,’]|$))/).map((t, i) => (i % 2 ? <span key={i}>{t[0] === ' ' ? ' ' : ''}<b className={`pw-seat s${'ABCD'.indexOf(t.trim())}`}>{t.trim()}</b></span> : t))}</>;

export function Watch({ game, seats, close }: { game: Game; seats: Seat[]; close: () => void }) {
  const db = useDB(), film = game.film, last = film.length - 1;
  const find = useMemo(() => gallery(db, seats), [db, seats]), views = useMemo(() => follow(film, seats.length), [film, seats]);
  const [at, seek] = useState(0), [playing, play] = useState(() => !still()), [speed, setSpeed] = useState(() => { try { const n = Number(localStorage.getItem('table-speed')); return SPEEDS.includes(n) ? n : 1; } catch { return 1; } }), [hands, setHands] = useState(false), [all, setAll] = useState(() => { try { return localStorage.getItem('table-view') !== 'pair'; } catch { return true; } }), [pin, setPin] = useState<number>();
  const [peek, setPeek] = useState<{ x?: Shown; pile?: { title: string; cards: Shown[] }; /** The pile a card was picked from, to go back to. */ from?: { title: string; cards: Shown[] } }>();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const room = useRoom(), [look, setLook] = useState<Shown>();
  const box = useRef<HTMLDialogElement>(null), table = useRef<HTMLDivElement>(null), places = useRef(new Map<string, DOMRect>()), shown = useRef({ at: -1, view: '' });
  const [loud, setLoud] = useState(() => { try { return localStorage.getItem('table-sound') === 'on'; } catch { return false; } });
  const [ghosts, setGhosts] = useState<{ x: Shown; at: number; style: CSSProperties }[]>([]);
  const [lines, setLines] = useState<{ x1: number; y1: number; x2: number; y2: number; kind: string }[]>([]);
  /** Everybody's side at once. With two players that's what there is anyway. */
  const whole = seats.length > 2 && all;
  const b = film[at], before = film[at - 1], [up, low] = pin && views[at][1] === 0 && !b.sides[pin].out ? [pin, 0] : views[at];

  useEffect(() => {
    const d = box.current!, root = document.documentElement; d.showModal(); root.classList.add('locked');
    return () => { d.close(); root.classList.remove('locked'); };
  }, []);
  useLayoutEffect(() => {
    const el = table.current!, measure = () => { const c = getComputedStyle(el); setSize({ w: el.clientWidth - parseFloat(c.paddingLeft), h: el.clientHeight - parseFloat(c.paddingBottom) }); }, o = new ResizeObserver(measure); measure(); o.observe(el); return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (!playing || at >= last || peek) return;
    const t = setTimeout(() => seek(at + 1), timeOf(b) / speed); return () => clearTimeout(t);
  }, [at, playing, speed, last, peek, b]);
  // Nobody touches the screen while watching, so ask the phone not to dim it.
  useEffect(() => {
    if (!playing || at >= last || !navigator.wakeLock) return;
    let off = false, lock: WakeLockSentinel | undefined; navigator.wakeLock.request('screen').then((l) => { if (off) void l.release(); else lock = l; }, () => {});
    return () => { off = true; void lock?.release(); };
  }, [playing, at >= last]);
  // Pictures for the next few moments, so that a card isn't blank when it's cast.
  useEffect(() => {
    const urls = new Set<string>();
    for (const x of film.slice(at, at + 14)) for (const c of [x.card, ...x.sides[0].hand, ...(hands ? x.sides.flatMap((s) => s.hand) : [])]) { const f = c && find(c); if (f) { urls.add(imageUrl(f.print, 'small', f.side)); if (c === x.card) urls.add(imageUrl(f.print, 'normal', f.side)); } }
    for (const u of urls) { const i = new Image(); i.src = u; }
  }, [at, film, find, hands]);
  // Every card slides from where it was to where it is. Then the arrows can be drawn.
  useLayoutEffect(() => {
    const root = table.current!, old = places.current, now = new Map<string, DOMRect>(), view = whole ? 'all' : `${up}/${low}`, next = shown.current.at === at - 1 && !still(), stay = shown.current.view === view, ms = Math.max(120, Math.min(460, timeOf(b) * 0.4) / speed);
    const base = root.getBoundingClientRect();
    // The lands tap first. Then the spell comes out.
    const wait = (el: HTMLElement): KeyframeAnimationOptions => (b.kind === 'cast' && el.closest('.pw-stack') ? { delay: 380 / speed, fill: 'backwards' } : {});
    // Whatever left the battlefield flares where it stood, then goes to its pile.
    const gone: typeof ghosts = [];
    if (next && stay && before) for (const i of whole ? seats.keys() : [up, low]) {
      const here = new Map(b.sides[i].field.map((x) => [x.id, x])), pile = (title: string) => root.querySelector(`[data-pile="${i}${title}"]`)?.getBoundingClientRect();
      for (const x of before.sides[i].field) {
        const r = old.get(String(x.id)); if (here.has(x.id) || !r || x.row === 'land' && !b.sides[i].grave.some((y) => y.id === x.id) || b.sides.some((s) => s.field.some((y) => y.id === x.id) || s.hand.some((y) => y.id === x.id)) || x.token && b.sides[i].field.some((y) => y.name === x.name && y.token)) continue;
        const to = x.token ? undefined : pile(b.sides[i].exile.some((y) => y.id === x.id) ? 'Exile' : 'Graveyard');
        gone.push({ x, at, style: { left: r.x - base.x, top: r.y - base.y, width: r.width, '--dx': `${to ? to.x + to.width / 2 - r.x - r.width / 2 : 0}px`, '--dy': `${to ? to.y + to.height / 2 - r.y - r.height / 2 : 0}px`, '--k': to ? to.width / r.width : 0.7, animationDuration: `${1000 / speed}ms` } as CSSProperties });
      }
    }
    for (const el of root.querySelectorAll<HTMLElement>('[data-c]')) {
      for (const a of el.getAnimations()) a.cancel();
      const r = el.getBoundingClientRect(), id = el.dataset.c!, was = old.get(id); now.set(id, r);
      if (!next || !r.width || (el.dataset.pile && gone.some((g) => String(g.x.id) === id))) continue;
      if (was) { const dx = was.x + was.width / 2 - r.x - r.width / 2, dy = was.y + was.height / 2 - r.y - r.height / 2, k = was.width / r.width; if (Math.abs(dx) + Math.abs(dy) > 3 || Math.abs(k - 1) > 0.05) el.animate([{ transform: `translate(${dx}px,${dy}px) scale(${k})`, zIndex: 90 }, { transform: 'none', zIndex: 90 }], { duration: ms, easing: 'cubic-bezier(.2,.8,.3,1)', ...wait(el) }); }
      else if (stay) el.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: ms, easing: 'ease-out', ...wait(el) });
    }
    setGhosts(gone.slice(0, 24));
    // Attackers strike whatever is in front of them.
    if (next && b.kind === 'damage') {
      const pairs = film.slice(Math.max(0, at - 40), at).findLast((x) => x.kind === 'block')?.pairs ?? [];
      for (const x of b.sides[b.by].field) if (x.attacking) {
        const el = root.querySelector<HTMLElement>(`.pw-tile[data-c="${x.id}"]`), from = now.get(String(x.id)), foe = pairs.find((p) => p[1] === x.id)?.[0], to = old.get(String(foe ?? `seat${b.to}`)) ?? now.get(`seat${b.to}`);
        if (!el || !from || !to) continue;
        const dx = to.x + to.width / 2 - from.x - from.width / 2, dy = to.y + to.height / 2 - from.y - from.height / 2, k = foe === undefined ? 0.4 : 0.6;
        el.animate([{ transform: 'none', zIndex: 60 }, { transform: `translate(${dx * k}px,${dy * k}px) scale(1.06)`, zIndex: 60, offset: 0.4 }, { transform: 'none', zIndex: 60 }], { duration: 520 / speed, easing: 'ease-in-out' });
      }
    }
    places.current = now; shown.current = { at, view };
    const mid = (id: string) => { const r = now.get(id); return r && { x: r.x + r.width / 2 - base.x, y: r.y + r.height / 2 - base.y }; }, out: typeof lines = [];
    const add = (from: string, to: string, kind: string) => { const p = mid(from), q = mid(to); if (p && q) out.push({ x1: p.x, y1: p.y, x2: q.x, y2: q.y, kind }); };
    for (const [x, y] of b.pairs ?? []) add(String(x), String(y), 'block');
    if (b.kind === 'cast' && b.card) for (const t of b.targets ?? []) add(String(b.card.id), String(t), 'aim');
    if (b.kind === 'attack') for (const x of b.sides[b.by].field) if (x.attacking && (!b.who || b.who.includes(x.id))) add(String(x.id), b.targets?.length ? String(b.targets[0]) : `seat${b.to}`, 'hit');
    setLines(out);
  }, [at, up, low, size, hands, whole]);

  useEffect(() => {
    if (!loud || (!playing && shown.current.at !== at)) return;
    const hurt = before && b.sides.some((s, i) => s.life < before.sides[i].life), lost = before && b.sides.some((s, i) => s.grave.length > before.sides[i].grave.length && s.field.length < before.sides[i].field.length);
    if (b.kind === 'cast' || b.kind === 'attack' || b.kind === 'draw' || b.kind === 'land' || b.kind === 'turn' || b.kind === 'end') sound(b.kind);
    if (hurt || b.kind === 'damage') sound('hit'); if (lost) sound('die');
  }, [at, loud]);
  const go = (i: number) => { play(false); setPeek(undefined); seek(Math.max(0, Math.min(last, i))); };
  const turn = (by: number) => { let i = at + by; while (i > 0 && i < last && film[i].kind !== 'turn') i += by; go(i); };
  const toggle = () => { if (at >= last) { seek(0); play(true); } else play(!playing); };
  const open = useMemo(() => (x: Shown) => { play(false); setPeek({ x }); }, []);
  const was = useMemo(() => new Map((before?.sides ?? []).flatMap((s) => s.field.map((x) => [x.id, x] as const))), [before]);
  const spent = useMemo(() => b.sides.map((s) => new Set(s.field.filter((x) => { const o = was.get(x.id); return x.tapped && !x.attacking && o && !o.tapped; }).map((x) => x.name))), [b, was]);
  const lit = (i: number) => (x: Thing) => { const o = was.get(x.id), step = b.active === film[at - 1]?.active; return {
    lit: (b.kind === 'note' && b.text.includes(x.name)) || !!b.targets?.includes(x.id),
    // Tapped just now, and not to attack: that's mana, or an ability.
    paid: !!step && !!x.tapped && !x.attacking && (x.n ? spent[i].has(x.name) : !!o && !o.tapped),
    lost: step && !x.n ? Math.max(0, (x.hurt ?? 0) - (o?.hurt ?? 0)) : 0
  }; };

  // A hand that stays empty or nearly so for the whole round gives its room to the table. Decided once a round, so that nothing jumps about.
  const fullest = useMemo(() => { const m = new Map<number, number[]>(); for (const x of film) { const l = m.get(x.round) ?? []; x.sides.forEach((s, i) => { l[i] = Math.max(l[i] ?? 0, s.hand.length); }); m.set(x.round, l); } return m; }, [film]);
  const spread = (i: number) => { const n = fullest.get(b.round)?.[i] ?? 7; return n === 0 ? 0.12 : n < 3 ? 0.7 : 1; };
  const short = size.h < 420, handH = (short ? 50 : Math.max(64, Math.min(150, size.h * 0.15))) * spread(low), upperH = short ? 22 : hands ? handH * 0.75 : 30, bar = short ? 34 : 46;
  const field = Math.max(80, (size.h - handH - upperH - bar * 2 - (short ? 12 : 26)) / 2), wide = Math.max(200, size.w - 20), pair: Room = { field, wide, bar };
  // The whole table: two sides across and two down. With three players, the first has the bottom to themselves.
  const cell = (i: number): Room & { hand: number } => { const w = seats.length === 3 && !i ? size.w : size.w / 2, h = size.h / 2, narrow = w < 330, bar = short || narrow ? 32 : Math.min(46, h * 0.13), hand = hands || !i ? Math.max(short ? 26 : 34, Math.min(110, h * 0.17)) : 0; return { field: Math.max(60, h - bar - hand - 10), wide: Math.max(120, w - (narrow ? 12 : 24)), bar, narrow, hand }; };
  const half = (s: Side, i: number, flipped: boolean, { field, wide }: Room) => {
    if (s.out && !s.field.length) return <div className={`pw-field${flipped ? ' upper' : ''} pw-gone`} style={{ height: field }} key={`f${i}`}><p><b>{letter(i)} is out</b>Everything they owned left the game.</p></div>;
    const bodies = field * 0.54, rest = field * 0.42;
    const lands = piles(s.field.filter((x) => x.row === 'land')), others = piles(s.field.filter((x) => x.row === 'other')), all = lands.length + others.length;
    const share = !others.length ? 1 : !lands.length ? 0 : Math.min(0.62, Math.max(0.34, lands.length / all)), lane = wide - 10;
    const back = <div className="pw-back-row">{!!lands.length && <Row name="Lands" things={lands} high={rest} wide={lane * share} find={find} lit={lit(i)} open={open} />}{!!others.length && <Row name="Other permanents" things={others} high={rest} wide={lane * (1 - share)} find={find} lit={lit(i)} open={open} />}</div>;
    const front = <Row name="Creatures" things={together(s.field.filter((x) => x.row === 'body'))} high={bodies} wide={wide} find={find} lit={lit(i)} open={open} />;
    return <div className={`pw-field${flipped ? ' upper' : ''}`} style={{ height: field }} key={`f${i}`}>{flipped ? <>{back}{front}</> : <>{front}{back}</>}</div>;
  };
  const hand = (s: Side, i: number, high: number, upper: boolean, { wide }: Room) => {
    const face = hands || (!upper && i === 0), w = high * 63 / 88, n = s.hand.length, step = n > 1 ? Math.min(w * (face ? 0.86 : 0.5), (wide * (upper ? 0.9 : 0.95) - w) / (n - 1)) : 0;
    return <div className={`pw-hand${upper ? ' upper' : ''}`} style={{ height: high }} role="group" aria-label={`${letter(i)}’s hand, ${n} ${n === 1 ? 'card' : 'cards'}`}>{s.hand.map((x, j) => { const style: CSSProperties = { width: w, marginLeft: j ? step - w : 0, rotate: face && !upper ? `${(j - (n - 1) / 2) * Math.min(2.5, 16 / n)}deg` : undefined }; return face ? <button key={x.id} className="pw-held" data-c={x.id} style={style} aria-label={x.name} onClick={() => open(x)}><Picture x={x} find={find} /></button> : <span key={x.id} className="pw-held" data-c={x.id} style={style}><Back /></span>; })}</div>;
  };
  const plate = (s: Side, i: number, { bar, narrow }: Room) => {
    const chief = seats[i].command[0], art = chief && find({ id: 0, name: chief.name }), delta = before ? s.life - before.sides[i].life : 0;
    return <div className={`pw-plate${delta < 0 ? ' hit' : ''}${b.active === i ? ' active' : ''}${s.out ? ' out' : ''}${narrow ? ' slim' : ''}`} style={{ height: bar, '--bar': `${bar}px` } as CSSProperties} data-seat={i}>
      <span className="pw-who" data-c={`seat${i}`}><span className={`pw-art s${i}`} style={art ? { backgroundImage: `url("${imageUrl(art.print, 'art_crop')}")` } : undefined}><i>{letter(i)}</i></span></span>
      <strong className="pw-life" aria-label={`${s.life} life`}>{s.out ? 'Out' : s.life}{!!delta && <em key={at} className={delta < 0 ? 'down' : 'up'}>{delta > 0 ? `+${delta}` : `−${-delta}`}</em>}</strong>
      <span className="pw-name">{!narrow && seats[i].name}<small>{!s.out && [narrow ? `${s.hand.length} held` : `${s.hand.length} in hand`, s.poison ? `${s.poison} poison` : '', s.treasures ? `${s.treasures} Treasure` : ''].filter(Boolean).join(' · ')}</small></span>
      {!s.out && <span className="pw-piles">
        {s.command.map((x) => <button key={x.id} className="pw-pile" data-c={x.id} aria-label={`${x.name}, in the command zone`} onClick={() => open(x)}><Picture x={x} find={find} /></button>)}
        <span className="pw-pile" role="img" aria-label={`${s.left} cards in the library`}><Back /><i>{s.left}</i></span>
        {([['Graveyard', s.grave], ['Exile', s.exile]] as const).map(([title, cards]) => { const top = cards.at(-1); return (title === 'Graveyard' || top) && <button key={title} className={`pw-pile${top ? '' : ' empty'}${title === 'Exile' ? ' gone' : ''}`} data-c={top?.id} data-pile={`${i}${title}`} disabled={!top} aria-label={`${title}, ${cards.length} ${cards.length === 1 ? 'card' : 'cards'}`} onClick={() => { play(false); setPeek({ pile: { title: `${letter(i)} · ${title}`, cards: cards.slice().reverse() } }); }}>{top && <Picture x={top} find={find} />}<i>{cards.length}</i></button>; })}
      </span>}
    </div>;
  };
  /** The card under the pointer, if it's one that can be seen from here. */
  const point = (e: { target: EventTarget; pointerType: string }) => {
    const el = (e.target as Element).closest?.('[data-c]'), id = e.pointerType !== 'touch' && el && !el.matches('span.pw-held') && el.getAttribute('data-c');
    if (!id || look && String(look.id) === id) return;
    const x = [...b.stack, ...b.sides.flatMap((s) => [...s.field, ...s.command, ...s.grave.slice(-1), ...s.exile.slice(-1), ...s.hand])].find((y) => String(y.id) === id);
    if (x) setLook(x);
  };
  const top = b.stack.at(-1), wideStack = Math.min(size.w * 0.44, size.h * 0.26, 250), done = at >= last;

  return <dialog ref={box} className={room ? 'pw pw-roomy' : 'pw'} aria-label="Watch the game" onPointerDown={() => { if (loud) wakeSound(); }} onCancel={(e) => { e.preventDefault(); if (peek) setPeek(undefined); else close(); }} onKeyDown={(e) => { if ((e.target as HTMLElement).tagName === 'INPUT') return; if (e.key === 'ArrowRight') go(at + 1); else if (e.key === 'ArrowLeft') go(at - 1); else if (e.key === ' ' && (e.target as HTMLElement).tagName !== 'BUTTON') { e.preventDefault(); toggle(); } }}>
    <header className="pw-top">
      <button className="pw-btn" aria-label="Leave the table" onClick={close}><Icon name="close" /></button>
      <p><b>Turn {b.round}</b> <span><Say text={`${letter(b.active)}’s ${b.phase.toLowerCase()}`} /></span></p>
      {seats.length > 2 && !whole && <span className="pw-others">{seats.map((s, i) => i !== up && i !== low && <button key={i} className={`pw-chip${b.sides[i].out ? ' out' : ''}`} aria-label={`Look at ${letter(i)}, ${s.name}, ${b.sides[i].life} life`} onClick={() => setPin(pin === i ? undefined : i || undefined)}><b className={`pw-seat s${i}`}>{letter(i)}</b>{b.sides[i].out ? 'Out' : b.sides[i].life}</button>)}{pin !== undefined && <button className="pw-chip" onClick={() => setPin(undefined)}>Follow</button>}</span>}
      {seats.length > 2 && <button className="pw-btn" aria-pressed={whole} aria-label="Show the whole table" onClick={() => { setPin(undefined); setAll(!all); try { localStorage.setItem('table-view', all ? 'pair' : 'all'); } catch { /* It lasts until the app closes. */ } }}><Icon name="grid" /></button>}
      <button className="pw-btn" aria-pressed={loud} aria-label="Sound" onClick={() => { wakeSound(); setLoud(!loud); try { localStorage.setItem('table-sound', loud ? 'off' : 'on'); } catch { /* It lasts until the app closes. */ } }}><Icon name={loud ? 'sound' : 'mute'} /></button>
      <button className="pw-btn" aria-pressed={hands} aria-label="Show every hand" onClick={() => setHands(!hands)}><Icon name="eye" /></button>
    </header>
    <div className="pw-table" ref={table} onPointerOver={room ? point : undefined}>
      {size.h > 0 && <>
        {whole ? <div className={`pw-whole n${seats.length}`}>{seats.map((_, i) => {
          // Turns go around the table: the first player sits at the bottom left, and the next is across from them.
          const room = cell(i), s = b.sides[i], far = i === 1 || i === 2;
          return <div key={i} role="group" className={`pw-cell c${i}${b.active === i ? ' active' : ''}`} aria-label={`${letter(i)}, ${seats[i].name}`}>{far ? <>{plate(s, i, room)}{room.hand > 0 && hand(s, i, room.hand, true, room)}{half(s, i, true, room)}</> : <>{half(s, i, false, room)}{room.hand > 0 && hand(s, i, room.hand, false, room)}{plate(s, i, room)}</>}</div>;
        })}</div> : <>
          {plate(b.sides[up], up, pair)}{hand(b.sides[up], up, upperH, true, pair)}{half(b.sides[up], up, true, pair)}
          <div className="pw-mid" />
          {half(b.sides[low], low, false, pair)}{hand(b.sides[low], low, handH, false, pair)}{plate(b.sides[low], low, pair)}
        </>}
        {top && <div className="pw-stack" style={{ width: wideStack }}>{b.stack.slice(-3, -1).map((x, i, l) => <span key={x.id} data-c={x.id} className="pw-under" style={{ left: -(l.length - i) * 22, top: -(l.length - i) * 14 }}><Picture x={x} find={find} big /></span>)}<button data-c={top.id} aria-label={top.name} onClick={() => open(top)}><Picture x={top} find={find} big /></button></div>}
        {ghosts.map((g) => g.at === at && <span key={`${g.at}/${g.x.id}`} className="pw-ghost" aria-hidden="true" style={g.style}><Picture x={g.x} find={find} /></span>)}
        {b.kind === 'turn' && <div className="pw-turn" key={at}><Say text={b.text} /></div>}
        <svg className="pw-lines" aria-hidden="true" width={size.w} height={size.h}><defs>{['block', 'aim', 'hit'].map((k) => <marker key={k} id={`pw-${k}`} viewBox="0 0 8 8" refX="6" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L8 4L0 8z" className={k} /></marker>)}</defs>
          {lines.map((l, i) => { const cx = (l.x1 + l.x2) / 2 + (l.y2 - l.y1) * 0.12, cy = (l.y1 + l.y2) / 2 - (l.x2 - l.x1) * 0.12; return <path key={`${at}/${i}`} className={l.kind} d={`M${l.x1} ${l.y1}Q${cx} ${cy} ${l.x2} ${l.y2}`} markerEnd={`url(#pw-${l.kind})`} />; })}</svg>
        {done && !peek && <div className="pw-done"><h2>{game.winner === null ? 'No winner' : `${letter(game.winner)} wins`}</h2><p>{game.winner === null ? game.reason : `${seats[game.winner].name} · ${game.reason}`}</p><button className="btn btn-main" onClick={close}>Game report</button><button className="btn pw-again" onClick={() => { seek(0); play(true); }}>Watch again</button></div>}
        {peek && <div className="pw-peek" role="group" aria-label={peek.x?.name ?? peek.pile?.title}>
          <button className="pw-btn" autoFocus aria-label="Back to the table" onClick={() => setPeek(undefined)}><Icon name="close" /></button>
          {peek.x && <button className="pw-one" aria-label={`${peek.x.name}. Tap to put it back`} onClick={() => setPeek(peek.from && { pile: peek.from })}><Picture x={peek.x} find={find} big /></button>}
          {peek.pile && <><h2>{peek.pile.title}</h2><div className="pw-grid">{peek.pile.cards.map((x) => <button key={x.id} aria-label={x.name} onClick={() => setPeek({ x, from: peek.pile })}><Picture x={x} find={find} /></button>)}</div></>}
        </div>}
      </>}
    </div>
    {room && <Log film={film} at={at} card={b.kind === 'cast' && playing ? b.card ?? look : look} find={find} onGo={go} />}
    <footer className="pw-foot">
      <p aria-live={playing ? 'off' : 'polite'}><span><Say text={b.text} /></span></p>
      <div className="pw-time"><input type="range" min={0} max={last} value={at} aria-label="Game timeline" aria-valuetext={`Turn ${b.round}, ${b.text}`} onChange={(e) => go(+e.target.value)} />
        <div className="pw-speeds" role="group" aria-label="Game speed">{SPEEDS.map((n) => <button key={n} aria-pressed={speed === n} aria-label={n === 0.5 ? 'Half speed' : n === 1 ? 'Normal speed' : 'Double speed'} onClick={() => { setSpeed(n); try { localStorage.setItem('table-speed', String(n)); } catch { /* It lasts until the app closes. */ } }}>{n === 0.5 ? '½' : n}×</button>)}</div></div>
      <div className="pw-controls">
        <button className="pw-btn" aria-label="Previous turn" disabled={!at} onClick={() => turn(-1)}><Icon name="skipBack" /></button>
        <button className="pw-btn" aria-label="Step back" disabled={!at} onClick={() => go(at - 1)}><Icon name="stepBack" /></button>
        <button className="pw-btn pw-play" aria-label={done ? 'Watch again' : playing ? 'Pause' : 'Play'} onClick={toggle}><Icon name={playing && !done ? 'pause' : 'play'} size={30} /></button>
        <button className="pw-btn" aria-label="Step forward" disabled={done} onClick={() => go(at + 1)}><Icon name="step" /></button>
        <button className="pw-btn" aria-label="Next turn" disabled={done} onClick={() => turn(1)}><Icon name="skip" /></button>
      </div>
    </footer>
  </dialog>;
}
