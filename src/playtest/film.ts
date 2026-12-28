// What a game looks like at each moment, for watching it: every card, where it is, and what just happened.
import type { Piece } from './decks.ts';

export type BeatKind = 'start' | 'turn' | 'draw' | 'land' | 'cast' | 'attack' | 'block' | 'damage' | 'note' | 'end';
/** A card somewhere on the table. The id follows it from place to place. */
export type Shown = { id: number; name: string; token?: boolean; p?: number; t?: number; colors?: number };
export type Thing = Shown & { row: 'land' | 'body' | 'other'; tapped?: boolean; sick?: boolean; hurt?: number; plus?: number; loyalty?: number; attacking?: boolean; blocking?: boolean; on?: Shown[]; /** Tokens exactly alike are one of these. */ n?: number };
export type Side = { life: number; poison: number; left: number; out: boolean; treasures: number; hand: Shown[]; field: Thing[]; grave: Shown[]; exile: Shown[]; command: Shown[] };
export type Beat = {
  kind: BeatKind; text: string; round: number; active: number; phase: string;
  /** Who did it, and to whom. */ by: number; to?: number;
  /** The card this is about, and what it points at. */ card?: Shown; targets?: number[];
  /** Which of the attackers this is about, when they split up. */ who?: number[];
  /** Who blocks whom: blocker, then attacker. */ pairs?: [number, number][];
  /** Cards cast and not resolved yet. */ stack: (Shown & { by: number })[];
  sides: Side[];
};

type Body = { /** What it is when it isn't a creature. */ woken?: Piece; card: Piece; token: boolean; tapped: boolean; sick: boolean; damage: number; plus: number; equipment: Piece[]; auras: Piece[] };
type Seat = {
  index: number; life: number; poison: number; out: boolean; treasures: number; library: Piece[]; hand: Piece[]; graveyard: Piece[]; exile: Piece[]; command: Piece[];
  board: Body[]; sources: { card: Piece; spent: boolean }[]; artifacts: Piece[]; enchantments: Piece[]; loose: Piece[]; walkers: { card: Piece; loyalty: number }[];
};
type Look = { round: number; active: number; power(p: any, u: any): number; tough(p: any, u: any): number; ready(p: any, u: any): boolean; tapped(c: Piece): boolean };

/** Records a game as it's played. Whatever didn't change since the last moment is the same object, which keeps a long game small. */
export function camera(all: Seat[], look: () => Look) {
  const beats: Beat[] = [], ids = new WeakMap<object, number>(), kept = new Map<string, { key: string; value: unknown }>();
  let next = 1, phase = 'Opening hands', stack: { card: Piece; by: number }[] = [], fighting = new Set<object>(), blocking = new Set<object>();
  const said = new Set<string>();
  const idOf = (x: object) => { let n = ids.get(x); if (!n) ids.set(x, n = next++); return n; };
  /** A card is the same card whichever side is up. A token is whatever body it is. */
  const cardId = (c: Piece) => idOf((!c.phantom && c.front) || c), leader = new WeakMap<Body, number>(), bodyId = (u: Body) => leader.get(u) ?? (u.token ? idOf(u) : cardId(u.card));
  function same<T>(slot: string, value: T): T { const key = JSON.stringify(value), old = kept.get(slot); if (old?.key === key) return old.value as T; kept.set(slot, { key, value }); return value; }
  const show = (c: Piece): Shown => ({ id: cardId(c), name: c.name });
  const pile = (slot: string, cards: Piece[]) => same(slot, cards.map(show));
  function side(p: Seat, on: Look): Side {
    const field: Thing[] = [];
    const alike = new Map<string, Body[]>();
    for (const u of p.board) {
      const key = u.token && !u.equipment.length && !u.auras.length ? [u.card.name, u.card.p, u.card.t, u.tapped, u.sick, u.damage, u.plus, fighting.has(u), blocking.has(u)].join() : `#${alike.size}`, group = alike.get(key);
      if (group) group.push(u); else alike.set(key, [u]);
    }
    for (const group of alike.values()) {
      const u = group[0];
      // Whichever was shown for the group before still is, so that it stays put.
      const seen = group.find((x) => leader.get(x) === idOf(x)); leader.delete(u); const lead = u.token ? idOf(seen ?? u) : cardId(u.card); if (u.token) for (const x of group) leader.set(x, lead);
      const own = [...u.equipment, ...u.auras].map(show), id = lead, n = group.length;
      field.push(same(`u${id}`, { id, name: u.card.name, row: 'body', p: on.power(p, u), t: on.tough(p, u), ...(u.token ? { token: true, colors: u.card.printedColors ?? 0 } : {}), ...(u.tapped ? { tapped: true } : {}), ...(!u.tapped && p.index === on.active && !on.ready(p, u) ? { sick: true } : {}), ...(u.damage ? { hurt: u.damage } : {}), ...(u.plus ? { plus: u.plus } : {}), ...(fighting.has(u) ? { attacking: true } : {}), ...(blocking.has(u) ? { blocking: true } : {}), ...(own.length ? { on: own } : {}), ...(n > 1 ? { n } : {}) } satisfies Thing));
    }
    const other = (c: Piece, more: Partial<Thing> = {}) => { if (c.kind === 'resource') return field.push(same(`r${idOf(c)}`, { id: idOf(c), name: c.name, row: 'other', token: true, colors: 0, ...more } satisfies Thing)); return field.push(same(`o${cardId(c)}`, { ...show(c), ...(c.phantom ? { token: true, colors: c.printedColors ?? 0 } : {}), row: c.kind === 'land' ? 'land' : 'other', ...more } satisfies Thing)); };
    // Something that's a creature for now is shown once, with the creatures.
    const up = new Set(p.board.flatMap((u) => u.woken ?? []));
    for (const s of p.sources) if (!up.has(s.card)) other(s.card, s.spent ? { tapped: true } : {});
    for (const c of p.artifacts) if (!up.has(c)) other(c, on.tapped(c) ? { tapped: true } : {});
    for (const c of p.enchantments) if (!up.has(c)) other(c);
    for (const c of p.loose) other(c);
    for (const w of p.walkers) if (!up.has(w.card)) other(w.card, { loyalty: w.loyalty });
    const s = p.index;
    return same(`s${s}`, { life: p.life, poison: p.poison, left: p.library.length, out: p.out, treasures: p.treasures, hand: pile(`h${s}`, p.hand), field: same(`f${s}`, field), grave: pile(`g${s}`, p.graveyard), exile: pile(`e${s}`, p.exile), command: pile(`c${s}`, p.command) });
  }
  function shoot(kind: BeatKind, text: string, more: Partial<Beat> | (() => Partial<Beat>) = {}) {
    // Nobody watches this long, and a loop could go on for ever.
    if (beats.length >= 6000 && kind !== 'end') return;
    const on = look(), sides = all.map((p) => side(p, on)), landed = new Set(sides.flatMap((s) => [s.hand, s.field, s.grave, s.exile, s.command].flatMap((l) => l.flatMap((x) => [x.id, ...((x as Thing).on ?? []).map((y) => y.id)]))));
    stack = stack.filter((x) => !landed.has(cardId(x.card)));
    // Two things that keep setting each other off are shown a few times, and then only where they end up.
    if (kind === 'note') { const like = (i: number) => { const b = beats.at(-i); return !!b && b.kind === 'note' && b.round === on.round && b.active === on.active && b.text.replace(/\d+/g, '#') === key; }, key = text.replace(/\d+/g, '#'); if (like(1) && like(2) && like(3)) beats.splice(-2, 1); else if (like(2) && like(4) && like(6)) beats.splice(-4, 2); }
    beats.push({ kind, text, round: on.round, active: on.active, phase, by: on.active, stack: same('stack', stack.map((x) => ({ ...show(x.card), by: x.by }))), sides, ...(typeof more === 'function' ? more() : more) });
  }
  const letterOf = (s: string) => 'ABCD'.indexOf(s);
  return {
    beats,
    phase(name: string) { phase = name; },
    turn(p: Seat, text: string) { phase = 'Beginning'; stack = []; said.clear(); fighting.clear(); blocking.clear(); shoot('turn', text, { by: p.index }); },
    draw(p: Seat, n: number) {
      // "Draws two with something" has just said so.
      const last = beats.at(-1); if (last?.kind === 'note' && last.by === p.index && last.text.startsWith(`${'ABCD'[p.index]} draws `)) { beats.pop(); shoot('draw', last.text, { by: p.index }); return; }
      shoot('draw', `${'ABCD'[p.index]} draws ${n === 1 ? 'a card' : `${n} cards`}.`, { by: p.index });
    },
    cast(p: Seat, c: Piece, targets: (object | undefined)[] = [], to?: number) {
      stack.push({ card: c, by: p.index }); said.add(c.name);
      shoot('cast', `${'ABCD'[p.index]} casts ${c.name}.`, () => { const at = targets.flatMap((x) => (!x ? [] : [bodyLike(x) ? bodyId(x) : cardId(x as Piece)])); return { by: p.index, card: show(c), ...(to === undefined ? {} : { to }), ...(at.length ? { targets: at } : {}) }; });
    },
    attack(p: Seat, units: Body[], q: Seat, walker?: Piece, more = false) { phase = 'Combat'; fighting = new Set(more ? [...fighting, ...units] : units); blocking.clear(); shoot('attack', `${'ABCD'[p.index]} attacks ${walker ? walker.name : 'ABCD'[q.index]} with ${units.length === 1 ? units[0].card.name : `${units.length} creatures`}.`, () => ({ by: p.index, to: q.index, ...(more || walker ? { who: units.map(bodyId) } : {}), ...(walker ? { targets: [cardId(walker)] } : {}) })); },
    block(p: Seat, q: Seat, fights: { u: Body; defenders: Body[] }[]) {
      blocking = new Set(fights.flatMap((f) => f.defenders));
      shoot('block', blocking.size ? `${'ABCD'[q.index]} blocks with ${blocking.size === 1 ? fights.find((f) => f.defenders.length)!.defenders[0].card.name : `${blocking.size} creatures`}.` : `${'ABCD'[q.index]} doesn’t block.`, () => ({ by: q.index, to: p.index, pairs: fights.flatMap(({ u, defenders }) => defenders.map((b): [number, number] => [bodyId(b), bodyId(u)])) }));
    },
    peace() { fighting.clear(); blocking.clear(); },
    note(text: string) {
      const m = /^([A-D]) casts (.+?)(?:\.$| targeting | from | with |$)/.exec(text);
      // The cast itself has already been shown, with the card on its way.
      if (m && [...said].some((n) => text.slice(8).startsWith(n))) return;
      // The attack itself has just been shown, with its arrows.
      if (/^[A-D] also sends .* at [A-D]\.$/.test(text) && beats.at(-1)?.kind === 'attack') return;
      // Nothing happened, so there's nothing to see. The log still says so.
      if (/^[A-D] misses a land drop/.test(text)) return;
      // What's in a hand, and what came to nothing, stays off the screen too.
      if (/^[A-D] lacks the right mana for /.test(text) || / · 0 counters added\.$/.test(text)) return;
      { const land = /^[A-D] puts into play with an ability · (.+?)(?: · tapped)?\.$/.exec(text); if (land) { if (beats.slice(-3).some((b) => b.text.includes(` puts ${land[1]} onto the battlefield`))) return; text = `${text[0]} puts ${land[1]} onto the battlefield.`; } }
      if (/ · 0 damage\.$/.test(text) && beats.at(-1)?.kind === 'damage') return;
      { const d = /^([A-D]) draws /.exec(text), last = beats.at(-1); if (d && last?.kind === 'draw' && last.by === letterOf(d[1]) && / draws (?:a card|\d+ cards)\.$/.test(last.text)) { beats.pop(); shoot('draw', plain(text), { by: letterOf(d[1]) }); return; } }
      text = plain(text);
      const by = /^([A-D])(?= |’)/.exec(text), hit = /^([A-D]) attacks ([A-D])\b/.exec(text);
      if (hit) {
        const a = letterOf(hit[1]), b = letterOf(hit[2]), n = Number(/(\d+) (?:first-strike )?damage/.exec(text)?.[1] ?? 0), from = beats.findLast((x) => x.kind === 'block') ?? beats.at(-1), named = /^[A-D] attacks [A-D] with /.test(text);
        if (from && named) return shoot('damage', text, () => ({ by: a, to: b, text: [n ? `${hit[2]} takes ${n} damage.` : 'No damage gets through.', fell(from.sides, all.map((p) => side(p, look())))].filter(Boolean).join(' ') }));
      }
      shoot(hit ? 'damage' : /^[A-D] plays /.test(text) ? 'land' : 'note', text, { ...(by ? { by: letterOf(by[1]) } : {}), ...(hit ? { to: letterOf(hit[2]) } : {}) });
    },
    end(text: string) { stack = []; shoot('end', text); },
  };
}
/** Says which creatures left the battlefield since then. */
function fell(before: Side[], now: Side[]): string {
  const count = (s: Side) => { const m = new Map<string, number>(); for (const x of s.field) if (x.row === 'body') m.set(x.name, (m.get(x.name) ?? 0) + (x.n ?? 1)); return m; };
  const all = new Map<string, number>(), gone: string[] = []; let n = 0;
  for (const [i, s] of before.entries()) { const left = count(now[i]); for (const [name, had] of count(s)) { const lost = had - (left.get(name) ?? 0); if (lost > 0) all.set(name, (all.get(name) ?? 0) + lost); } }
  for (const [name, lost] of all) { const short = name.split(',')[0]; gone.push(lost > 1 ? `${lost} × ${short}` : short); n += lost; }
  if (!n) return '';
  return gone.length > 3 ? `${n} creatures are lost.` : `${gone.length > 1 ? `${gone.slice(0, -1).join(', ')} and ${gone.at(-1)}` : gone[0]} ${n === 1 ? 'is' : 'are'} lost.`;
}
/** The log keeps score. This says the same thing the way a person would. */
export function plain(text: string): string {
  const many = (n: string, one: string, more: string) => (n === '1' ? one : `${n} ${more}`);
  return text
    .replace(/^(.+?) puts (\d+) \+1\/\+1 on (.+)\.$/, (_, by, n, on) => (by === on ? `${by} gets ${many(n, 'a +1/+1 counter', '+1/+1 counters')}.` : `${by} puts ${many(n, 'a +1/+1 counter', '+1/+1 counters')} on ${on}.`))
    .replace(/ creates (\d+) × ([^·]+?)( with |\.$)/, (_, n, what, end) => ` creates ${n === '1' ? `${/^[AEIOU]/.test(what) ? 'an' : 'a'} ${what}` : `${n} ${what} tokens`}${end}`)
    .replace(/ splits (\d+) damage between (?!.* and )(.+)\.$/, ' deals $1 damage to $2.')
    .replace(/ 1 cards\b/g, ' a card')
    .replace(/^([A-D]) draws (\d+) with /, (_, p, n) => `${p} draws ${many(n, 'a card', 'cards')} with `);
}
const bodyLike = (x: object): x is Body => 'equipment' in x && 'auras' in x;
