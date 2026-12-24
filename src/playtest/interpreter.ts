// Plays abilities that reader.ts took from a card's own text. The game hands over its own functions, so a script's removal can be
// answered, its tokens double and its draws count, exactly as they do for cards with handling of their own.
import { creatureToken } from './tokens.ts';
import type { Place, Take } from './quests.ts';
import { delirium } from './copies.ts';
import type { Piece } from './decks.ts';
import type { ObjectRef, Player, Unit } from './game.ts';
import type { Active, Addition, Amount, Condition, Cost, Effect, Event, Filter, On, Script, Static, Trigger, Who } from './reader.ts';
import { belongs } from './tribal.ts';
import type { Extra, Yield } from './phrases.ts';

export type Own = { card: Piece; unit?: Unit; spent?: boolean };
/** Every permanent a player has, with the creature it is if it's one. */
export function* own(p: Player): Generator<Own> {
  for (const unit of p.board) { yield { card: unit.card, unit }; for (const card of unit.equipment) yield { card }; for (const card of unit.auras) if (card.hexer === undefined) yield { card }; }
  // Auras on somebody else's creature still belong to whoever cast them.
  if (p.hexes) for (const q of p.table) if (q !== p) for (const u of q.board) for (const card of u.auras) if (card.hexer === p.index) yield { card };
  for (const card of p.enchantments) yield { card }; for (const card of p.artifacts) yield { card }; for (const card of p.loose) yield { card };
  for (const s of p.sources) yield { card: s.card, spent: s.spent }; for (const w of p.walkers) yield { card: w.card }; for (const card of p.emblems) yield { card };
}
/** The card type chosen as each permanent came in. */
const kinds = new WeakMap<Piece, string>();
/** What a card is, wherever it is. */
/** Whether a spell is pointed at something on the battlefield, to hurt it. */
export function aimed(c: Piece): boolean {
  if (!c.prog?.spell.length) return ['destroy', 'exile', 'path', 'bounce', 'duel', 'answer', 'rift', 'aura'].includes(c.kind);
  const look = (es: Effect[]): boolean => es.some((e) => { const on = 'on' in e ? e.on : e.do === 'damage' ? e.to : undefined; if (typeof on === 'object' && 'target' in on && on.target.who !== 'you') return true; if (e.do === 'damage' && e.to === 'any') return true; return e.do === 'choose' ? e.modes.some(look) : e.do === 'if' || e.do === 'later' ? look(e.then) : false; });
  return look(c.prog.spell);
}
const tints = new WeakMap<Piece, number>();
/** The color chosen for something: whichever its player has the most of. */
function tintOf(p: Player, c: Piece): number { let t = tints.get(c); if (!t) { const all = p.library.concat(p.hand, p.board.map((u) => u.card), p.command), count = (b: number) => all.filter((k) => (k.printedColors ?? 0) & b).length; t = [1, 2, 4, 8, 16].sort((a, b) => count(b) - count(a))[0]; tints.set(c, t); } return t; }
export function fits(f: Filter, c: Piece, p: Player, source?: Piece): boolean {
  const type = (t: string) => { switch (t) { case 'creature': return c.kind === 'body'; case 'artifact': return !!c.artifact; case 'enchantment': return !!c.enchantment; case 'planeswalker': return c.kind === 'walker'; case 'land': return c.kind === 'land'; case 'instant': return !!c.instant; case 'sorcery': return !!c.spell && !c.instant; case 'permanent': return !c.spell; case 'battle': return false; case 'historic': return !!c.artifact || !!c.legendary || c.subtypes.includes('Saga'); default: return /^[A-Z]/.test(t) ? belongs(p, c, t) : true; } };
  const colors = (c.printedColors ?? 0) & 31; if ((f.aims && !aimed(c)) || (f.tale && !c.tale) || (f.tint && !(source && colors & tintOf(p, source)))) return false;
  if (f.multi !== undefined && (colors & (colors - 1)) !== 0 !== f.multi || (f.multi === false && !colors) || (f.every && (colors & f.every) !== f.every) || (f.xful && !c.prog?.x)) return false;
  if ((f.even && c.cost % 2) || (f.even === false && c.cost % 2 === 0)) return false; if ((f.snow && !c.snow) || (f.nocmd && c.cmd) || (f.fresh && !p.did.arrived.includes(c)) || (f.named && c.name !== f.named) || (f.unnamed && c.name === f.unnamed)) return false;
  if (f.lucky !== undefined && c.cost !== f.lucky && !(c.kind === 'body' && (c.p === f.lucky || c.t === f.lucky))) return false;
  return f.types.some(type) && (f.all ?? []).every(type) && !(f.not ?? []).some(type) && (!f.subs || f.subs.some((t) => belongs(p, c, t) || c.name === t)) &&
    (f.legendary === undefined || !!c.legendary === f.legendary) && (f.basic === undefined || c.basic === f.basic) && (!f.colors || !!(colors & f.colors)) && (!f.notColors || !(colors & f.notColors)) && (!f.colorless || !colors) &&
    (!f.loch || c.cost <= p.graveyard.length) && (!f.cmd || c.cmd) && (!f.chosen || (!!source && belongs(p, c, p.chosen.get(source)))) && (!f.kind || (!!source && kinds.get(source) !== undefined && fits({ types: [kinds.get(source)!] }, c, p))) && (!f.historic || !!c.artifact || !!c.legendary || c.subtypes.includes('Saga')) &&
    (f.maxMv === undefined || c.cost <= f.maxMv) && (f.minMv === undefined || c.cost >= f.minMv);
}
/** The same for a card in a hand, library or graveyard, where only what's printed counts. */
export const suits = (f: Filter, c: Piece, p: Player, source?: Piece) => fits(f, c, p, source) && (f.maxPow === undefined || (c.kind === 'body' && c.p <= f.maxPow)) && (f.minPow === undefined || (c.kind === 'body' && c.p >= f.minPow)) &&
  (f.maxTough === undefined || (c.kind === 'body' && c.t <= f.maxTough)) && (f.minTough === undefined || (c.kind === 'body' && c.t >= f.minTough)) && (!f.has || c.text.split('|').includes(f.has)) && (!f.lacks || !c.text.split('|').includes(f.lacks));
/** "Artifact, enchantment, or creature with flying" asks only the creature to fly. */
const loose = (f: Filter) => f.types.length > 1 && f.types.includes('artifact');
/** The parts of a filter that only something on the battlefield has. `printed` looks only at the card, so that abilities granting abilities can't chase each other. */
function stands(f: Filter, u: Unit | undefined, printed: boolean, power: (u: Unit) => number, has: (u: Unit, k: string) => boolean, tough: (u: Unit) => number) {
  if (!u) return !f.apex && f.maxSum === undefined && f.eitherMax === undefined && f.eitherMin === undefined && !f.goaded && !f.withered && !f.modified && !f.unworn && !f.dressed && !f.fighting && !f.blocking && !f.hurt && !f.token && f.minPow === undefined && f.maxPow === undefined && f.maxTough === undefined && f.minTough === undefined && (!f.has || loose(f)) && !f.countered && !f.attacking && !f.charged && !f.bare;
  const pow = printed ? (x: Unit) => x.card.p + x.plus : power, key = printed ? (x: Unit, k: string) => x.card.text.split('|').includes(k) : has;
  if (f.apex) { const v = (x: Unit) => (f.apex === 'mv' ? x.card.cost : f.apex === 'p' ? pow(x) : printed ? x.card.t + x.plus : tough(x)); if (u.controller?.board.some((x) => v(x) > v(u))) return false; }
  if ((f.goaded && !u.goaded) || (f.withered && u.plus >= 0)) return false; if (f.maxSum !== undefined || f.eitherMax !== undefined || f.eitherMin !== undefined) { const a = pow(u), b = printed ? u.card.t + u.plus : tough(u); if ((f.maxSum !== undefined && a + b > f.maxSum) || (f.eitherMax !== undefined && Math.min(a, b) > f.eitherMax) || (f.eitherMin !== undefined && Math.max(a, b) < f.eitherMin)) return false; }
  return (f.minTough === undefined || (printed ? u.card.t + u.plus : tough(u)) >= f.minTough) && (f.token === undefined || u.token === f.token) && (f.minPow === undefined || pow(u) >= f.minPow) && (f.maxPow === undefined || pow(u) <= f.maxPow) && (f.maxTough === undefined || (printed ? u.card.t + u.plus : tough(u)) <= f.maxTough) &&
    (!f.has || key(u, f.has) || (loose(f) && !!u.card.artifact)) && (!f.lacks || !key(u, f.lacks)) && (!f.unworn || !u.auras.length) && (!f.modified || !!u.plus || !!u.auras.length || !!u.equipment.length) && (!f.dressed || (f.dressed !== 'aura' && u.equipment.length > 0) || (f.dressed !== 'gear' && u.auras.length > 0)) && (!f.countered || u.plus > 0) && (!f.bare || (u.plus <= 0 && !u.marks?.length)) && (!f.charged || !!u.charged) && (f.tapped === undefined || u.tapped === f.tapped) && (!f.attacking || !!u.attacking) && (!f.fighting || !!u.attacking || !!u.blocking) && (!f.blocking || !!u.blocking) && (!f.hurt || !!u.hurtBy?.length || u.damage > 0);
}
const never = () => 0, no = () => false;

/** How many of something a player has. For abilities that are always on, so it only reads what's printed. */
/** Counters with a name of their own, on whatever permanent has them. Each game starts with none. */
let tallies = new WeakMap<Piece, number>();
const tallied = (c?: Piece) => (c ? tallies.get(c) ?? 0 : 0);
/** Something is being put onto the battlefield by an ability that mustn't set itself off. */
let dropping = false;
function tally(p: Player, f: Filter, self?: Piece): number {
  let n = 0;
  for (const { card, unit, spent } of own(p)) if ((!f.other || card !== self) && fits(f, card, p, self) && (unit ? stands(f, unit, true, never, no, never) : stands(f, undefined, true, never, no, never) && (f.tapped === undefined || f.tapped === !!spent))) n++;
  if (p.treasures && f.token !== false && (f.subs ? f.subs.includes('Treasure') : f.types.some((t) => t === 'artifact' || t === 'permanent') && !f.not?.includes('artifact')) && f.minMv === undefined) n += p.treasures;
  return n;
}
const sorts = (cards: Piece[]) => ['creature', 'artifact', 'enchantment', 'planeswalker', 'land', 'instant', 'sorcery'].filter((t) => cards.some((c) => fits({ types: [t] }, c, {} as Player))).length;
export function fixed(p: Player, a: Amount, self: Piece, u?: Unit): number {
  if (typeof a === 'number') return a;
  const rivals = p.table.filter((q) => q !== p && !q.out);
  const n = a.of === 'count' ? (a.filter.who === 'opp' ? rivals : a.filter.who === 'you' ? [p] : [p, ...rivals]).reduce((k, q) => k + tally(q, a.filter, self), 0)
    : a.of === 'foeHands' ? rivals.reduce((k, q) => k + q.hand.length, 0) : a.of === 'graveTop' ? Math.max(0, ...p.graveyard.filter((c) => suits(a.filter, c, p, self)).map((c) => (a.stat === 'mv' ? c.cost : c[a.stat]))) : a.of === 'tossed' ? p.did.tosses : a.of === 'graves' ? (a.foes ? rivals : p.table).reduce((k, q) => k + q.graveyard.filter((c) => suits(a.filter, c, q, self)).length, 0) : a.of === 'sorts' ? sorts((a.who === 'you' ? [p] : a.who === 'opps' ? rivals : p.table).flatMap((q) => q.graveyard)) : a.of === 'foes' ? rivals.filter((q) => (a.how === 'lost' ? q.did.lost : a.how === 'richer' ? q.hand.length > p.hand.length : q.board.length < p.board.length)).length : a.of === 'zeal' ? Math.max(...[1, 2, 4, 8, 16].map((colors) => fixed(p, { of: 'devotion', colors, times: 1 }, self, u))) : a.of === 'held' ? p.hand.filter((c) => c !== self && suits(a.filter, c, p, self)).length : a.of === 'grave' ? p.graveyard.filter((c) => suits(a.filter, c, p, self)).length : a.of === 'hand' ? p.hand.length : a.of === 'opponents' ? rivals.length : a.of === 'domain' ? [1, 2, 4, 8, 16].filter((b) => (p.types | p.sources.reduce((n, s) => n | (s.card.kind === 'land' ? s.card.typed : 0), 0)) & b).length : a.of === 'selfCounters' ? Math.max(0, u?.plus ?? 0)
    : a.of === 'myDead' ? p.did.deaths : a.of === 'life' ? Math.max(0, p.life) : a.of === 'mostFoe' ? Math.max(0, ...rivals.map((q) => tally(q, a.filter, self))) : a.of === 'names' ? new Set([...own(p)].filter((o) => fits(a.filter, o.card, p, self)).map((o) => o.card.name)).size : a.of === 'foesHit' ? p.did.foes.length : a.of === 'itsHues' ? [1, 2, 4, 8, 16].filter((b) => ((u?.card.printedColors ?? 0) & b)).length : a.of === 'venom' ? rivals.reduce((k, q) => k + q.poison, 0) : a.of === 'given' ? p.did.offered.filter((o) => fits(a.filter, o, p, self)).length : a.of === 'values' ? new Set((a.grave ? p.graveyard : [...own(p)].map((o) => o.card)).filter((o) => suits(a.filter, o, p, self)).map((o) => o.cost)).size : a.of === 'youLost' ? p.did.drained : a.of === 'theirDraws' ? rivals.reduce((k, q) => k + q.drawsThisTurn, 0) : a.of === 'library' ? p.library.length : a.of === 'drawn' ? p.drawsThisTurn : a.of === 'spellings' ? p.did.spellings : a.of === 'castings' ? p.spellsThisTurn : a.of === 'theirLoss' ? Math.max(0, ...p.table.filter((q) => q !== p).map((q) => q.did.drained)) : a.of === 'colors' ? [1, 2, 4, 8, 16].filter((b) => [...own(p)].some(({ card }) => ((card.printedColors ?? 0) & b) && fits(a.filter, card, p, self) && !(a.filter.other && card === self))).length : a.of === 'minted' ? Math.max(0, p.stats.tokens - p.startingTokens) : a.of === 'sum' ? [...own(p)].reduce((k, { card, unit }) => k + ((!a.filter.other || card !== self) && fits(a.filter, card, p, self) && stands(a.filter, unit, true, never, no, never) ? (a.stat === 'mv' ? card.cost : unit ? (a.stat === 'p' ? card.p : card.t) + unit.plus : 0) : 0), 0)
    : a.of === 'kin' ? (u ? p.table.reduce((k, q) => k + (q.out ? 0 : q.board.filter((b) => b !== u && b.card.subtypes.some((s) => belongs(p, u.card, s))).length), 0) : 0)
    : a.of === 'hues' ? (self.spell && !paid.has(self) ? Math.min(self.cost, [1, 2, 4, 8, 16].filter((b) => p.sources.some((s) => (s.colors | s.card.colors) & b)).length) : hues(self)) : a.of === 'party' ? party(p) : a.of === 'charged' ? p.board.filter((x) => x.charged).length : a.of === 'auras' ? u?.auras.length ?? 0 : a.of === 'gear' ? u?.equipment.length ?? 0 : a.of === 'worn' ? (u?.auras.length ?? 0) + (u?.equipment.length ?? 0) : a.of === 'tally' ? tallied(self) : a.of === 'xp' ? p.xp : a.of === 'kicks' ? kicks.get(self) ?? 0 : a.of === 'selfTough' ? (u ? u.card.t + u.plus : self.t) : a.of === 'died' ? p.table.reduce((k, q) => k + q.did.deaths, 0) : a.of === 'gainedLife' ? p.did.gain : a.of === 'devotion' ? [...own(p)].reduce((k, { card }) => k + card.needs.filter((s) => s & a.colors).length, 0) : 0;
  return n * a.times;
}
/** Whether something stops this player casting it. */
export const gagged = (p: Player, c: Piece): boolean => p.table.some((q) => q !== p && !q.out && standing(q).some(({ card }) => card.prog!.statics.some((s) => s.gag && suits(s.gag, c, p, card) && holds(q, s.cond, card))));
/** Whether something lets this be cast from the hand for nothing. */
export function freed(p: Player, c: Piece): { card: Piece; once: boolean } | undefined {
  if (c.prog?.freeIf && holds(p, c.prog.freeIf, c)) return { card: c, once: false };
  if (p.scripted) for (const { card } of standing(p)) for (const s of card.prog!.statics) if (s.freeOf && card !== c && !(s.freeOnce && (p.did.risen.includes(card) || !p.turn)) && suits(s.freeOf, c, p, card) && holds(p, s.cond, card)) return { card, once: !!s.freeOnce };
  return;
}
/** Whether something lets this be cast from the graveyard, and whether that's been used already this turn. */
export function raised(p: Player, c: Piece): Piece | undefined {
  if (p.scripted) for (const { card } of standing(p)) if (!p.did.risen.includes(card)) for (const s of card.prog!.statics) if (s.raise && suits(s.raise, c, p, card) && holds(p, s.cond, card)) return card;
  return;
}
/** Spells that are exiled instead of going to the graveyard. */
export const vanishing = new WeakSet<Piece>();
/** What was paid for each card as it was cast: the colors each mana could be, and the colors its cost asked for. */
export const paid = new WeakMap<Piece, { masks: number[]; needs: number[]; /** Some of it came from a Treasure. */ gold?: boolean }>();
/** How many different colors that was, at most. */
function hues(c?: Piece): number {
  const was = c && paid.get(c); if (!was) return 0; const by = new Map<number, number>();
  const give = (i: number, seen: Set<number>): boolean => { for (const b of [1, 2, 4, 8, 16]) if (was.masks[i] & b && !seen.has(b)) { seen.add(b); const o = by.get(b); if (o === undefined || give(o, seen)) { by.set(b, i); return true; } } return false; };
  let n = 0; for (let i = 0; i < was.masks.length && n < 5; i++) if (give(i, new Set())) n++; return n;
}
const ROLES = ['Cleric', 'Rogue', 'Warrior', 'Wizard'];
/** The most different party roles its creatures can fill. */
function party(p: Player): number {
  const all = p.board.map((u) => ROLES.filter((r) => belongs(p, u.card, r))).filter((x) => x.length), by = new Map<string, number>();
  const give = (i: number, seen: Set<string>): boolean => { for (const r of all[i]) if (!seen.has(r)) { seen.add(r); const o = by.get(r); if (o === undefined || give(o, seen)) { by.set(r, i); return true; } } return false; };
  let n = 0; for (let i = 0; i < all.length && n < 4; i++) if (give(i, new Set())) n++; return n;
}
/** The creature this Aura or Equipment is on, whoever controls it. */
export function hostOf(p: Player, c: Piece): Unit | undefined { for (const q of p.table) for (const u of q.board) if ((u.auras.length && u.auras.includes(c)) || (u.equipment.length && u.equipment.includes(c))) return u; return; }
export function holds(p: Player, c: Condition | undefined, self?: Piece): boolean {
  if (!c) return true;
  const body = () => (self ? p.board.find((u) => u.card === self) : undefined), pow = (u: Unit) => size(p, u, 'p').add + u.card.p + u.plus + u.boost;
  switch (c.is) {
    case 'and': return c.of.every((x) => holds(p, x, self)); case 'or': return c.of.some((x) => holds(p, x, self));
    case 'revolt': return p.did.revolt; case 'void': return p.table.some((q) => q.did.voided); case 'untapped': { const u = body(); return u ? !u.tapped : !p.sources.some((s) => s.card === self && s.spent); } case 'tapped': { const u = body(); return u ? u.tapped : p.sources.some((s) => s.card === self && s.spent); }
    case 'equipped': return !!body()?.equipment.length; case 'enchanted': return !!body()?.auras.length; case 'attacking': return !!body()?.attacking; case 'charged': return !!body()?.charged; case 'modified': { const u = body(); return !!u && (u.plus !== 0 || !!u.auras.length || !!u.equipment.length); }
    case 'monstrous': return !!body()?.monstrous; case 'renowned': return !!body()?.renowned; case 'newcomer': return !!self && p.did.arrived.includes(self); case 'fromHand': return !self || castFrom.get(self) === 'hand'; case 'fromGrave': return !!self && castFrom.get(self) === 'graveyard';
    case 'fullest': return p.table.every((q) => q === p || q.out || q.hand.length < p.hand.length); case 'fewerCards': return p.table.some((q) => q !== p && !q.out && q.hand.length > p.hand.length); case 'poorer': return p.table.some((q) => q !== p && !q.out && q.life > p.life); case 'monarch': return p.crowned; case 'initiative': return p.lead; case 'descended': return p.did.descended; case 'noncreature': return p.noncreatureCast; case 'spellcast': return p.did.spellcast;
    case 'speed': return p.speed >= c.min; case 'lostN': return p.table.some((q) => q.did.drained >= c.min); case 'theirMonarch': return p.table.some((q) => q !== p && !q.out && q.crowned); case 'castIs': return p.spellsThisTurn === c.min; case 'chargedN': return p.board.filter((u) => u.charged).length >= c.min; case 'drainedN': return p.table.some((q) => q !== p && q.did.drained >= c.min);
    case 'spent': { const was = self && paid.get(self); return !!was && was.masks.filter((m) => m & c.colors).length >= c.min && was.masks.length - was.needs.filter((m) => !(m & c.colors)).length >= c.min; }
    case 'nomana': return false; case 'itsPower': { const u = body(); return !!u && pow(u) >= c.min; } case 'atLeast': return !!self && fixed(p, c.n, self) >= c.min; case 'tookMine': case 'tookIs': return true; case 'allTotal': return p.table.reduce((k, q) => k + (q.out ? 0 : tally(q, c.filter, self)), 0) >= c.min; case 'allGraves': return p.table.reduce((k, q) => k + q.graveyard.filter((x) => suits(c.filter, x, q, self)).length, 0) >= c.min; case 'casted': return p.did.casts.filter((x) => !(c.filter.other && x === self) && suits(c.filter, x, p, self)).length >= c.min;
    case 'names': case 'namesake': { const all = [...own(p)].filter(({ card }) => fits(c.filter, card, p, self)).map(({ card }) => card.name); return c.is === 'names' ? new Set(all).size >= c.min : all.some((n) => all.filter((k) => k === n).length >= c.min); }
    case 'anyHand': return p.table.some((q) => !q.out && q.hand.length <= c.min); case 'allLife': return p.table.every((q) => q.out || q.life <= c.min);
    case 'saddled': return !!body()?.saddled; case 'fitted': return !!self && !!hostOf(p, self); case 'solo': return !!body()?.attacking && p.board.filter((u) => u.attacking).length === 1; case 'paired': return !!self && !!mateOf(p, self); case 'lavish': return false; case 'storied': if (!storied.has(p) && [...own(p)].filter(({ card }) => card.artifact || card.legendary || card.subtypes.includes('Saga')).length + p.treasures >= 3) storied.add(p); return storied.has(p);
    case 'atop': return true; case 'firstBody': return p.did.bodies === 0; case 'gone': return true;
    case 'party': return party(p) >= c.min; case 'delved': return p.delved > 0; case 'empty': return p.library.length === 0;
    case 'aimable': return p.table.some((q) => !q.out && (c.filter.who === 'you' ? q === p : c.filter.who !== 'opp' || q !== p) && [...own(q)].some(({ card, unit }) => fits(c.filter, card, q, self) && (unit ? stands(c.filter, unit, true, never, no, never) && !/hexproof|shroud/.test(card.text) : stands(c.filter, undefined, true, never, no, never) && c.filter.tapped === undefined)));
    case 'piece': return !!self && fits(c.filter, self, p, self); case 'inHand': return p.hand.some((x) => x !== self && suits(c.filter, x, p, self)); case 'allHave': return p.table.every((q) => q === p || q.out || tally(q, c.filter, self) > 0);
    case 'criminal': return p.did.crimes > 0; case 'lifeMoved': return p.did.gained || p.did.lost; case 'exhumed': return p.did.exhumed; case 'handMost': return p.hand.length <= c.min; case 'grown': return (body()?.plus ?? 0) >= c.min;
    case 'theirHand': return p.table.some((q) => q !== p && !q.out && q.hand.length <= c.min); case 'theirGrave': return p.table.some((q) => q !== p && !q.out && q.graveyard.length >= c.min); case 'poisoned': return p.table.some((q) => q !== p && !q.out && q.poison >= c.min);
    case 'deaths': return p.table.reduce((k, q) => k + q.did.deaths, 0) >= c.min; case 'assault': return p.board.reduce((k, u) => k + (u.attacking ? pow(u) : 0), 0) >= c.min; case 'totalPower': return p.board.reduce((k, u) => k + pow(u), 0) >= c.min; case 'power': { const u = body(); return !!u && pow(u) >= c.min; }
    case 'manaValues': return new Set(p.graveyard.map((x) => x.cost)).size >= c.min; case 'coven': return new Set(p.board.map(pow)).size >= c.min; case 'buried': return p.graveyard.filter((x) => x !== self && suits(c.filter, x, p, self)).length >= c.min;
    case 'arrived': return p.did.arrived.filter((x) => !(c.filter.other && x === self) && fits(c.filter, x, p, self)).length >= c.min; case 'controlExact': return tally(p, c.filter, self) === c.min; case 'host': { const u = self && hostOf(p, self); return !!u && fits(c.filter, u.card, p, self); }
    case 'not': return !holds(p, c.of, self); case 'handIs': return p.hand.length === c.min; case 'x': case 'fewer': return true; case 'tally': return tallied(self) >= c.min; case 'fresh': return !dropping; case 'times': case 'theirs': case 'theirOff': return true;
    case 'delirium': return delirium(p.graveyard);
    case 'most': { const top = (q: Player) => Math.max(-1, ...[...own(q)].filter(({ card }) => fits(c.filter, card, q, self)).map(({ card, unit }) => (c.stat === 'mv' ? card.cost : unit ? unit.card.p + unit.plus : -1))); const mine = top(p); return mine >= 0 && p.table.every((q) => q.out || top(q) <= mine); }
    case 'control': if (c.all) return p.table.every((q) => q.out || tally(q, c.filter, self) < c.min); return (c.opp ? p.table.filter((q) => q !== p && !q.out) : [p]).some((q) => tally(q, c.filter, self) >= c.min) !== !!c.none;
    case 'gainedN': return p.did.gain >= c.min; case 'madeToken': return p.stats.tokens > p.startingTokens; case 'firstCombat': return p.did.combats <= 1; case 'behind': return p.table.some((q) => q !== p && !q.out && q.lands > p.lands);
    case 'blessing': if (!p.blessed && [...own(p)].length + p.treasures >= 10) p.blessed = true; return p.blessed;
    case 'quiet': return p.lastCasts.every((n) => !n); case 'busy': return p.lastCasts.some((n) => n >= 2); case 'crownless': return false;
    case 'anyLife': return p.table.some((q) => !q.out && q.life <= c.min); case 'oppLands': return p.table.reduce((n, q) => n + (q === p || q.out ? 0 : q.lands), 0) >= c.min;
    case 'life': return p.life >= c.min; case 'lifeAtMost': return p.life <= c.min; case 'hand': return p.hand.length >= c.min; case 'graveyard': return p.graveyard.length >= c.min;
    case 'drawn': return p.drawsThisTurn >= c.min; case 'cast': return p.spellsThisTurn >= c.min; case 'yourTurn': return p.turn; case 'firstOf': return !p.did.casts.some((o) => suits(c.filter, o, p, self)); case 'tossed': return p.did.tossed; case 'anyTossed': return p.table.some((q) => q.did.tossed); case 'offered': return p.did.offered.some((o) => fits(c.filter, o, p)); case 'castNon': return p.did.noncreatures >= c.min; case 'outmanned': return p.table.some((q) => q !== p && !q.out && q.board.length > p.board.length); case 'gilded': return !!self && !!paid.get(self)?.gold; case 'wasAttacking': return false; case 'inGrave': return !!self && p.graveyard.includes(self); case 'lostLife': return p.did.drained > 0; case 'anyGrave': return p.table.some((q) => q.graveyard.length >= c.min); case 'notYourTurn': return !p.turn; case 'commander': return p.board.some((u) => u.card.cmd);
    case 'oppLife': return p.table.some((q) => q !== p && !q.out && q.life <= c.min); case 'wasCast': case 'selfNontoken': return true;
    case 'gained': return p.did.gained; case 'opponentLost': return p.table.some((q) => q !== p && q.did.lost); case 'died': return p.table.some((q) => q.did.died); case 'attacked': return p.did.attacked; case 'landfell': return p.did.landfell; case 'kicked': return !!self && (kicks.get(self) ?? 0) > 0;
  }
}
/** Abilities something has only because something else says so: for a turn, or for as long as a permanent gives them. */
/** Whether what a loan depends on is still around. */
const here = (p: Player | undefined, by?: Piece): boolean => !by || !!p?.table.some((q) => !q.out && [...own(q)].some((o) => o.card === by));
export function lentTo(p: Player, o: Own): Script[] {
  const out: Script[] = o.unit?.lent ? o.unit.lent.filter((l) => here(p, l.by)).map((l) => l.prog) : [];
  if (p.scripted) for (const q of p.table) if (!q.out) for (const { card, unit, s } of granting(q)) if (s.self ? card === o.card && q === p && holds(q, s.cond, card) : s.host ? !!o.unit && wears(o.unit, card) && holds(q, s.cond, card) : (s.filter!.who === undefined || (s.filter!.who === 'you') === (q === p)) && !(s.filter!.other && card === o.card && (!unit || unit === o.unit)) && fits(s.filter!, o.card, p, card) && stands(s.filter!, o.unit, true, never, no, never) && holds(q, s.cond, card)) out.push(s.grants!);
  return out;
}
const grants = new WeakMap<Own[], { card: Piece; unit?: Unit; s: Static }[]>();
function granting(p: Player): { card: Piece; unit?: Unit; s: Static }[] { const list = standing(p), had = grants.get(list); if (had) return had; const out = list.flatMap(({ card, unit }) => card.prog!.statics.filter((s) => s.grants).map((s) => ({ card, unit, s }))); grants.set(list, out); return out; }
/** Whether anything could have been given abilities at all, which is seldom. */
const lending = (p: Player) => p.board.some((u) => u.lent) || (p.scripted && p.table.some((q) => !q.out && granting(q).length > 0));
/** The permanents with abilities that are always on. Kept until something comes or goes, because size and keywords are asked for constantly. */
const kept = new WeakMap<Player, { key: unknown[]; list: Own[] }>();
const haunting = (c?: Condition): boolean => c?.is === 'inGrave' || (c?.is === 'and' && c.of.some(haunting));
export const haunts = (c: Piece) => !!c.prog?.statics.some((s) => haunting(s.cond));
export function standing(p: Player): Own[] {
  const was = kept.get(p), k = was?.key;
  if (k && pileSame(p.board, k, 0) && pileSame(p.enchantments, k, 3) && pileSame(p.artifacts, k, 6) && pileSame(p.loose, k, 9) && pileSame(p.sources, k, 12) && pileSame(p.walkers, k, 15) && pileSame(p.emblems, k, 18)) return was.list;
  // A few creatures do something for the rest from the graveyard.
  if (p.haunts) return [...own(p), ...p.graveyard.filter((c) => c.prog?.statics.some((s) => haunting(s.cond))).map((card) => ({ card }))].filter((o) => o.card.prog?.statics.length);
  const key = [p.board, p.enchantments, p.artifacts, p.loose, p.sources, p.walkers, p.emblems].flatMap((x: unknown[]) => [x.length, x[x.length - 1], x[0]]);
  const list = [...own(p)].filter((o) => o.card.prog?.statics.length); kept.set(p, { key, list }); return list;
}
/** Asked for constantly, so it compares in place. */
const pileSame = (x: unknown[], k: unknown[], at: number) => k[at] === x.length && k[at + 1] === x[x.length - 1] && k[at + 2] === x[0];
const wears = (u: Unit, c: Piece) => u.auras.includes(c) || u.equipment.includes(c);
/** Creatures bound together, by the card each one is. */
const mates = new WeakMap<Piece, Unit>();
/** The creature this is paired with, while both are there. */
export function mateOf(p: Player, c: Piece): Unit | undefined { const m = mates.get(c); return m && p.board.includes(m) && mates.get(m.card)?.card === c ? m : undefined; }
/** Who each curse is on. */
const prey = new WeakMap<Piece, Player>();
/** Cards that can be cast from exile for less. */
const windborne = new WeakMap<Piece, number>();
/** Whoever has an enduring story keeps it. */
const storied = new WeakSet<Player>();
const applies = (s: Static, p: Player, card: Piece, u: Unit) => (s.mate ? (u.card === card || mates.get(card) === u) && !!mateOf(p, card) : s.host ? wears(u, card) : s.self ? u.card === card : !!s.filter && s.filter.who !== 'opp' && !(s.filter.other && u.card === card) && fits(s.filter, u.card, p, card) && stands(s.filter, u, true, never, no, never)) && holds(p, s.cond, card);

/** Abilities on other players' side of the table that reach this one. */
function* wide(p: Player): Generator<{ q: Player; card: Piece; unit?: Unit; s: Static }> { for (const q of p.table) if (q !== p && !q.out) for (const { card, unit } of standing(q)) for (const s of card.prog!.statics) if ((s.host ? card.hexer !== undefined : s.filter && s.filter.who !== 'you') && holds(q, s.cond, card)) yield { q, card, unit, s }; }
const reaches = (s: Static, q: Player, p: Player, card: Piece, u: Unit) => s.prey && prey.get(card) !== p ? false : s.host ? wears(u, card) : fits(s.filter!, u.card, p, card) && stands(s.filter!, u, true, never, no, never);
/** More counters a creature enters with because of what's already there. */
export function grown(p: Player, u: Unit): number {
  let n = 0; for (const { card } of standing(p)) for (const s of card.prog!.statics) if (s.grow && !(s.grow.filter.other && card === u.card) && fits(s.grow.filter, u.card, p, card) && holds(p, s.cond, card)) n += fixed(p, s.grow.n, card);
  return n;
}
/** How much less an ability of this permanent costs, and the colors a creature is protected from. */
export function abated(p: Player, c: Piece): number { let n = 0; if (p.scripted) for (const { card } of standing(p)) for (const s of card.prog!.statics) if (s.abate && fits(s.abate.filter, c, p, card) && holds(p, s.cond, card)) n += s.abate.n; return n; }
/** Ward given by something else. */
export function warded(p: Player, u: Unit): number { let n = 0; for (const { card } of standing(p)) for (const s of card.prog!.statics) if (s.ward && applies(s, p, card, u)) n += s.ward; return n; }
/** Kinds of things something in play protects a creature from. */
export function banned(p: Player, u: Unit): string[] { const out: string[] = []; for (const { card } of standing(p)) for (const s of card.prog!.statics) if (s.bans && applies(s, p, card, u)) out.push(...s.bans); return out; }
export function sheltered(p: Player, u: Unit): number { let m = 0; for (const { card } of standing(p)) for (const s of card.prog!.statics) if (s.shelter && applies(s, p, card, u)) m |= s.shelter; return m; }
/** What abilities that are always on do to a creature's size. */
export function size(p: Player, u: Unit, stat: 'p' | 't'): { add: number; base?: number } {
  let add = 0, base: number | undefined;
  for (const { card, unit } of standing(p)) for (const s of card.prog!.statics) {
    if (stat === 'p' && s.rule === 'swings') add += u.swings ?? 0;
    const a = stat === 'p' ? s.p : s.t, b = stat === 'p' ? s.base : s.baseT;
    if ((a || b !== undefined) && applies(s, p, card, u)) { const kin = (y?: Amount) => typeof y === 'object' && y.of === 'kin', on = s.host || kin(a) || kin(b) ? u : unit; if (a) add += fixed(p, a, card, on); if (b !== undefined) base = fixed(p, b, card, on); }
  }
  for (const { q, card, unit, s } of wide(p)) { const a = stat === 'p' ? s.p : s.t; if (a && reaches(s, q, p, card, u)) add += fixed(q, a, card, s.host || (typeof a === 'object' && a.of === 'kin') ? u : unit); const b = stat === 't' ? s.baseT : s.base; if (typeof b === 'number' && reaches(s, q, p, card, u)) base = b; }
  return { add, ...(base === undefined ? {} : { base }) };
}
export function given(p: Player, u: Unit, key: string): boolean {
  if (u.lent?.some((l) => here(u.controller, l.by) && (l.prog.keywords.includes(key) || l.prog.statics.some((s) => s.self && s.keys?.includes(key))))) return true;
  for (const { card } of standing(p)) for (const s of card.prog!.statics) if (s.keys?.includes(key) && applies(s, p, card, u)) return true;
  for (const { q, card, s } of wide(p)) if (s.keys?.includes(key) && reaches(s, q, p, card, u)) return true;
  return false;
}
/** Whether creatures can help pay for this because of something in play. */
export const aided = (p: Player, c: Piece): boolean => standing(p).some(({ card }) => card.prog!.statics.some((s) => s.helpOf && suits(s.helpOf, c, p, card) && holds(p, s.cond, card)));
/** Damage after everything that doubles or adds to it. */
export function dealt(p: Player, c: Piece, n: number, to: Player, combat: boolean, permanent = false): number {
  if (n <= 0 || !p.scripted) return n; if (!permanent && to.scripted && ruled(to, 'spared')) return 0;
  for (const q of p.table) if (!q.out) for (const { card } of standing(q)) for (const { dmg: d, cond } of card.prog!.statics) {
    if (d?.half) { if (q === to) n = Math.floor(n / 2); continue; }
    if (!d || (!d.any && q !== p) || (to === q && !d.creature) || (permanent && !d.perm) || (d.combat !== undefined && d.combat !== combat) || (d.colors && !((c.printedColors ?? 0) & d.colors)) || (d.creature && c.kind !== 'body') || (d.prey && prey.get(card) !== to) || (d.host && hostOf(q, card)?.card !== c) || (d.of && !(fits(d.of, c, q, card) && (d.of.countered === undefined || !!q.board.find((u) => u.card === c && u.plus > 0)))) || !holds(q, cond, card)) continue;
    n = n * (d.times ?? 1) + (d.plus ?? 0);
  }
  return n;
}
/** Whether something says this creature can't be blocked by that one. */
export function barred(p: Player, u: Unit, q: Player, b: Unit): boolean {
  if (!p.scripted) return false; if (u.card.prog?.statics.some((s) => s.outclass && holds(p, s.cond, u.card))) { const pow = (o: Player, v: Unit) => size(o, v, 'p').add + v.card.p + v.plus + v.boost; if (pow(q, b) > pow(p, u)) return true; }
  const like = (f: Filter, card: Piece) => fits(f, b.card, q, card) && stands(f, b, true, never, no, never);
  for (const { card } of standing(p)) for (const s of card.prog!.statics) if ((s.bar || s.only) && applies(s, p, card, u) && ((s.bar && like(s.bar, card)) || (s.only && !s.only.some((f) => like(f, card))))) return true;
  return false;
}
/** Whether something says this spell can't be countered. */
export const sureOf = (p: Player, c: Piece) => p.scripted && standing(p).some(({ card }) => card.prog!.statics.some((s) => s.sureOf && suits(s.sureOf, c, p, card) && holds(p, s.cond, card)));
/** Nothing makes a trigger that doesn't happen happen again. */
const extra = (n: number, more: number) => (n > 0 ? n + more : 0);
/** How many more times a permanent's triggers happen. */
export function echoes(p: Player, c: Piece): number {
  let n = 0; if (p.scripted) for (const { card } of standing(p)) for (const s of card.prog!.statics) if (s.againOf && !(s.againOf.other && card === c) && fits(s.againOf, c, p, card) && (s.againOf.maxPow === undefined || c.p <= s.againOf.maxPow) && holds(p, s.cond, card)) n++;
  return n;
}
/** The mana a creature can tap for because something else says so, and what its kind of land adds. */
export function lent(p: Player, u: Unit): number { let m = 0; for (const { card } of standing(p)) for (const s of card.prog!.statics) if (s.tapFor && applies(s, p, card, u)) m |= s.tapFor; return m; }
export function lentLand(p: Player, c: Piece): number { let m = 0; for (const { card } of standing(p)) for (const s of card.prog!.statics) if (s.tapFor && s.filter?.types.join() === 'land' && fits(s.filter, c, p, card) && holds(p, s.cond, card)) m |= s.tapFor; return m; }
export function rich(p: Player): { type: number; color: number }[] { return standing(p).flatMap(({ card }) => card.prog!.statics.flatMap((s) => (s.rich && holds(p, s.cond, card) ? [s.rich] : []))); }
export function tagalongs(p: Player): { token?: Piece; each: boolean; of?: string }[] { return p.scripted ? standing(p).flatMap(({ card }) => card.prog!.statics.flatMap((s) => (s.extraTokens && holds(p, s.cond, card) ? [s.extraTokens] : []))) : []; }
/** The first card on top of the library, if something lets it be cast from there. */
export function onTop(p: Player, c: Piece): boolean {
  if (p.scripted) for (const { card } of standing(p)) for (const s of card.prog!.statics) if (s.topCast && suits(s.topCast, c, p, card) && holds(p, s.cond, card)) return true;
  return false;
}
/** Whether an opponent has this come in tapped. */
export function slowed(p: Player, c: Piece): boolean {
  if (p.scripted) for (const q of p.table) if (q !== p && !q.out) for (const { card } of standing(q)) for (const s of card.prog!.statics) if (s.arrive && fits(s.arrive, c, p, card)) return true;
  return false;
}
export function ruled(p: Player, rule: NonNullable<Static['rule']>): number {
  if (!p.scripted) return 0; let n = 0;
  for (const { card } of standing(p)) for (const s of card.prog!.statics) if (s.rule === rule && holds(p, s.cond, card)) n++;
  return n;
}
/** How much less a spell costs because of what's already there, and what it says of itself. */
export function cheaper(p: Player, c: Piece): number {
  let n = 0;
  if (p.scripted) for (const q of p.command) for (const s of q.prog?.statics ?? []) if (s.eminent && s.cheaper && c !== q && suits(s.cheaper.filter, c, p, q)) n += fixed(p, s.cheaper.n, q);
  if (p.scripted) for (const { card } of standing(p)) for (const s of card.prog!.statics) if (s.cheaper && !(s.eminent && c === card) && (!s.cheaper.from || (s.cheaper.from === 'grave' ? p.graveyard.includes(c) : s.cheaper.from === 'exile' ? p.exile.includes(c) : !p.hand.includes(c))) && suits(s.cheaper.filter, c, p, card) && holds(p, s.cond, card)) n += fixed(p, s.cheaper.n, card);
  if (p.scripted) for (const q of p.table) if (!q.out) for (const { card } of standing(q)) for (const s of card.prog!.statics) if (s.dearer && (q !== p || s.dearer.all) && !(s.dearer.away && p.turn) && suits(s.dearer.filter, c, p, card) && holds(q, s.cond, card)) n -= s.dearer.n;
  if (windborne.has(c) && p.exile.includes(c)) n += Math.max(0, c.cost - windborne.get(c)!);
  for (const s of c.prog?.statics ?? []) if (s.selfCheaper !== undefined && holds(p, s.cond, c)) n += fixed(p, s.selfCheaper, c);
  return n;
}

export interface Context { /** What was removed, and whose it was. */ took?: { q: Player; card?: Piece }[]; /** Cards that were just milled. */ milled?: Piece[]; /** What the last sentence was about. */ last?: Piece; /** Only this player's things, or this creature. */ side?: Player; just?: Unit; running?: boolean; /** What it's attached to. */ host?: Unit; /** It pointed at an opponent, or at something of theirs. */ guilty?: boolean; /** Its targets have been announced already. */ told?: boolean; /** Already targeted by this. */ struck?: Set<object>; /** Which time this turn the ability is resolving. */ nth?: number; card: Piece; /** Tokens it has just created. */ made?: Unit[]; unit?: Unit; x?: number; /** What was sacrificed to pay for it. */ gone?: Unit; /** Whoever or whatever set it off, and how much of it. */ player?: Player; that?: Unit; piece?: Piece; amount?: number }
export interface Game {
  /** Whether this player will pay so much mana for something. */ tax(q: Player, n: number): boolean; /** A spell on its way is countered. */ quash(c: Piece, why: string): void;
  /** Part of a player's next turn that won't happen. */ skip(q: Player, what: 'combat' | 'untap' | 'turn'): void; /** A Vehicle becomes a creature for the turn. */ launch(p: Player, c: Piece): void;
  all: Player[]; alive(): Player[]; rivals(p: Player): Player[]; active(): Player; stopped(): boolean; loop(): void;
  log(s: string): void; draw(p: Player, n: number): void; drain(p: Player, n: number, why: string): void; gainLife(p: Player, n: number): void; safe(p: Player): boolean;
  power(p: Player, u: Unit): number; tough(p: Player, u: Unit): number; has(u: Unit, k: string): boolean; ready(p: Player, u: Unit): boolean; protectedFrom(u: Unit, c: Piece): boolean;
  faceDown(p: Player, c: Piece): Unit | undefined; mirrorLand(p: Player, c: Piece, model: Piece): void; gadget(p: Player, n: number, card: Piece, tapped: boolean, why: string): void; borrow(p: Player, r: ObjectRef): void; afterCombat(p: Player, then: () => void): void; scatter(q: Player, units: Unit[]): void; sleep(c: Piece): void; earthbend(p: Player, n: number, why: string): void; venture(p: Player, under: boolean): void; seize(p: Player): void; respond(p: Player, c: Piece, rival?: Player): boolean;
  bind(p: Player, r: ObjectRef, by: Piece): void; role(p: Player, q: Player, u: Unit, card: Piece): void; hush(): void; still(p: Player): void; phase(q: Player, u: Unit): void; owner(p: Player, u: Unit): Player; toss(p: Player, n: number): void; team(p: Player, n: number, o: Own): Unit[]; withers(p: Player, n: number): Unit | undefined;
  bodies(p: Player, n: number, token: Piece, tapped: boolean): void; treasure(p: Player, n: number, why: string): void; food(p: Player, why: string): void; clue(p: Player, n: number, why: string): void;
  objects(p: Player, owners: Player[]): ObjectRef[]; hidden(r: ObjectRef): boolean; firm(r: ObjectRef): boolean; guard(p: Player, r: ObjectRef, destroy: boolean): void; ward(p: Player, q: Player, c: Piece, u: Unit): boolean; shield(q: Player, u: Unit, p: Player, c: Piece): void;
  remove(p: Player, u: Unit, to: 'hand' | 'exile'): void; destroy(batch: { p: Player; u: Unit }[]): void; casualties(): void; sacrifice(p: Player, u: Unit, why: string): void; fodder(p: Player): Unit | undefined;
  join(p: Player, units: Unit[]): void; later(p: Player, then: () => void): void; again(p: Player, what: 'combat' | 'turn', fresh?: boolean): void; tempt(p: Player, why: string): void; free(p: Player, q: Player, c: Piece): void; permit(p: Player, c: Piece, turns?: number): void; flip(p: Player, c: Piece, again: boolean, dead: boolean, tapped: boolean): void; crown(p: Player): void; arm(p: Player, c: Piece, token?: Piece, onto?: Unit): void; amass(p: Player, n: number, type: string, why: string): void; wasCast(c: Piece): boolean; giveUp(p: Player, r: ObjectRef, why: string): void; counters(p: Player, u: Unit, n: number): number; mill(p: Player, n: number): Piece[]; soon(p: Player, then: () => void): void; look(p: Player, how: 'scry' | 'surveil' | 'order', n: number): number; discard(p: Player, n: number): number; proliferate(p: Player, why: string): void; poison(p: Player, q: Player, n: number): void;
  pay(p: Player, cost: Cost, without: Own): Unit | boolean; most(p: Player, cost: Cost, without: Own): number; canPay(p: Player, cost: Cost, without: Own): boolean; mana(p: Player, colors: number, n: number): void; xOf(c: Piece): number; adopt(p: Player, owner: Player, c: Piece): void;
  field(p: Player, c: Piece, tapped: boolean): boolean; shuffle(p: Player): void; graveLeft(p: Player, cards: Piece[]): void; exileGrave(q: Player, n: number): number; bury(p: Player, cards: Piece[]): void; untapLands(p: Player, n: number): string; keep(p: Player, source: Piece, cards: { owner: Player; card: Piece }[]): void; cascade(p: Player, c: Piece, upTo?: number): void; echo(c: Piece): void; win(p: Player, why: string): void; beat(q: Player, why: string): void; gift(p: Player, owner: Player, cards: Piece[], why: string, only?: boolean): Piece | undefined; relearn(p: Player, why: string): void; dawn(p: Player): void; recite(p: Player, c: Piece, why: string): boolean; isMonarch(p: Player): boolean; crowd(p: Player, cost: Cost, o: Own): Unit[]; impulse(p: Player, n: number, why: string): void;
  steal(p: Player, r: ObjectRef): void; blink(p: Player, u: Unit, why: string): void; repeats(p: Player, c: Piece, entry: boolean): number; leave(p: Player, own: Own): void; worth(p: Player, c: Piece): number;
}

/** How many times each card was kicked as it was cast. */
export const kicks = new WeakMap<Piece, number>();
/** Where each spell was cast from, for permanents that ask. */
const castFrom = new WeakMap<Piece, string>();
export function interpreter(g: Game) {
  tallies = new WeakMap();
  let depth = 0, spent = 0, turn = -1; const once = new WeakMap<object, number>(), waves = new WeakMap<object, number>(); let wave = 0;
  const adjust = (n: number, a: Exclude<Amount, number>) => (a.half === 'up' ? Math.ceil(n / 2) : a.half === 'down' ? Math.floor(n / 2) : n) + (a.plus ?? 0);
  const amount = (p: Player, a: Amount, x: Context): number => (typeof a === 'number' ? a : adjust(raw(p, a, x), a));
  const raw = (p: Player, a: Exclude<Amount, number>, x: Context): number => {
    switch (a.of) {
      case 'life': return Math.max(0, p.life) * a.times; case 'xp': return p.xp * a.times; case 'speed': return p.speed * a.times; case 'tally': return tallied(x.card) * a.times; case 'oppLost': return p.table.reduce((n, q) => n + (q === p ? 0 : q.did.drained), 0) * a.times;
      case 'milledMv': return (x.milled ?? []).reduce((k, c) => k + c.cost, 0) * a.times; case 'tossed': return p.did.tosses * a.times; case 'foeHands': return g.rivals(p).reduce((k, q) => k + q.hand.length, 0) * a.times; case 'lore': return (x.nth ?? 1) * a.times; case 'powers': return new Set(p.board.map((u) => g.power(p, u))).size * a.times; case 'milledN': return (x.milled ?? []).filter((c) => suits(a.filter, c, p, x.card)).length * a.times; case 'took': return (x.took ?? []).filter((r) => !r.card || fits(a.filter, r.card, r.q, x.card)).length * a.times; case 'theirs': return x.player && !x.player.out ? tally(x.player, a.filter, x.card) * a.times : 0;
      case 'youLost': return p.did.drained * a.times; case 'venom': case 'given': case 'values': return fixed(p, a, x.card);
      case 'theirDraws': return p.table.reduce((k, q) => k + (q === p ? 0 : q.drawsThisTurn), 0) * a.times; case 'youDrew': return p.drawsThisTurn * a.times;
      case 'pips': { const c = (x.piece ?? x.last)?.printedColors ?? 0; return [1, 2, 4, 8, 16].filter((b) => c & b).length * a.times; }
      case 'top': return Math.max(0, ...[...own(p)].filter((o) => fits(a.filter, o.card, p, x.card) && !(a.filter.other && o.card === x.card) && (!a.filter.attacking || !!o.unit?.attacking)).map((o) => (a.stat === 'mv' ? o.card.cost : o.unit ? (a.stat === 'p' ? g.power(p, o.unit) : g.tough(p, o.unit)) : 0))) * a.times;
      case 'lastPower': return ((x.last ?? x.piece)?.p ?? 0) * a.times; case 'lastMv': return ((x.last ?? x.piece)?.cost ?? 0) * a.times; case 'theirCards': return ((x.player && x.player !== p ? x.player : strongest(p))?.hand.length ?? 0) * a.times; case 'x': return (x.x ?? 0) * a.times; case 'that': return (x.amount ?? 0) * a.times;
      case 'selfPower': return (x.unit && p.board.includes(x.unit) ? g.power(p, x.unit) : x.unit?.last ?? x.card.p) * a.times;
      case 'thatPower': return (x.that ? (x.that.controller?.board.includes(x.that) ? g.power(x.that.controller, x.that) : x.that.last ?? x.that.card.p) : x.piece ? x.piece.p : x.unit ? (p.board.includes(x.unit) ? g.power(p, x.unit) : x.unit.last ?? x.unit.card.p) : 0) * a.times;
      case 'gonePower': return (x.gone?.last ?? x.gone?.card.p ?? 0) * a.times; case 'goneTough': return (x.gone?.card.t ?? 0) * a.times; case 'goneMv': return (x.gone?.card.cost ?? 0) * a.times;
      case 'thatTough': return (x.that ? (x.that.controller?.board.includes(x.that) ? g.tough(x.that.controller, x.that) : x.that.card.t) : x.unit && !x.piece ? (p.board.includes(x.unit) ? g.tough(p, x.unit) : x.unit.card.t) : 0) * a.times;
      case 'thatMv': return (x.that?.card.cost ?? x.piece?.cost ?? 0) * a.times; case 'greatest': return Math.max(0, ...p.board.map((u) => g.power(p, u))) * a.times;
      case 'attackers': return g.alive().reduce((n, q) => n + q.board.filter((u) => u.attacking).length, 0) * a.times;
      default: return fixed(p, a, x.card, x.unit);
    }
  };
  const table = (p: Player) => { const i = g.all.indexOf(p); return [...g.all.slice(i), ...g.all.slice(0, i)].filter((q) => !q.out); };
  const weakest = (p: Player) => g.rivals(p).filter((q) => g.safe(q)).sort((a, b) => a.life - b.life)[0];
  const strongest = (p: Player) => g.rivals(p).sort((a, b) => b.hand.length - a.hand.length || b.life - a.life)[0];
  const people = (p: Player, who: Who, x: Context, hurt = true): Player[] => (who === 'you' ? [p] : who === 'opps' ? table(p).filter((q) => q !== p) : who === 'others' ? table(p).filter((q) => q !== p && q !== x.player) : who === 'each' ? table(p) : who === 'opp' ? [hurt ? weakest(p) : strongest(p)].filter(Boolean) : who === 'prey' ? [prey.get(x.card)].filter((q): q is Player => !!q) : who === 'controller' ? [x.that?.controller ?? x.player].filter((q): q is Player => !!q) : [x.player].filter((q): q is Player => !!q)).filter((q) => !q.out);
  const matches = (f: Filter, r: ObjectRef, p: Player, x: Context) => !(f.other && r.card === x.card) && (f.who !== 'you' || r.q === p) && (f.who !== 'opp' || r.q !== p) &&
    (r.card ? fits(f, r.card, r.q, x.card) : (f.types.some((t) => t === 'artifact' || t === 'permanent') || f.subs?.includes('Treasure')) && !f.not?.includes('artifact') && !f.subs?.some((t) => t !== 'Treasure') && (f.minMv ?? 0) <= 0 && f.legendary !== true) &&
    (f.tapped === undefined || r.unit ? stands(f, r.unit, false, (u) => g.power(r.q, u), g.has, (u) => g.tough(r.q, u)) : false);
  /** The things an effect lands on. Harm looks to opponents, help to the pilot's own side. */
  /** As many things as it pays to give up for what they buy. */
  function offered(p: Player, e: Extract<Effect, { do: 'offering' }>, x: Context): { give: ObjectRef[]; v: number } {
    const all = fuel(p, { needs: [], mana: 0, sac: e.filter, sacN: 30 }, { card: x.card, unit: x.unit }); let best = 0, n = 0, lost = 0;
    for (let k = 1; k <= all.length; k++) { const r = all[k - 1]; lost += r.unit?.token || !r.card || r.card.kind === 'resource' ? 1 : r.card.kind === 'land' ? 4 : 2 + r.score; const v = total(e.then, p, { ...x, x: k }) - lost; if (v > best) { best = v; n = k; } }
    return { give: all.slice(0, n), v: best };
  }
  /** An Equipment that would do more on somebody else. */
  function swap(p: Player): { card: Piece; from?: Unit; to: Unit } | undefined {
    const to = p.board.filter((u) => !g.has(u, 'shroud') && !g.has(u, 'defender')).sort((a, b) => Number(!!b.card.cmd) - Number(!!a.card.cmd) || Number(g.ready(p, b)) - Number(g.ready(p, a)) || g.power(p, b) - g.power(p, a))[0]; if (!to) return;
    const loose = p.loose.find((c) => c.artifact && !g.protectedFrom(to, c)); if (loose) return { card: loose, to };
    for (const from of p.board) if (from !== to && !g.ready(p, from)) for (const card of from.equipment) if (!g.protectedFrom(to, card)) return { card, from, to };
    return;
  }
  function pick(p: Player, on: On, x: Context, harm: boolean, better?: (r: ObjectRef) => number): ObjectRef[] {
    if (on === 'made') return (x.made ?? []).filter((u) => u.controller?.board.includes(u)).map((u) => ({ q: u.controller!, unit: u, card: u.card, name: u.card.name, score: 0 }));
    if (on === 'self') { const u = x.unit; return u && p.board.includes(u) ? [{ q: p, unit: u, card: u.card, name: u.card.name, score: 0 }] : g.objects(p, [p]).filter((r) => r.card === x.card); }
    if (on === 'host') { const u = hostOf(p, x.card) ?? x.host; return u?.controller?.board.includes(u) ? [{ q: u.controller, unit: u, card: u.card, name: u.card.name, score: 0 }] : []; }
    if (on === 'that') { const u = x.that; return u?.controller?.board.includes(u) ? [{ q: u.controller, unit: u, card: u.card, name: u.card.name, score: 0 }] : []; }
    const f = 'target' in on ? on.target : on.every, sides = x.side ? [x.side] : f.who === 'you' ? [p] : f.who === 'opp' ? g.rivals(p) : 'every' in on ? g.alive() : harm ? g.rivals(p) : [p];
    const found = g.objects(p, sides).filter((r) => matches(f, r, p, x)); if ('every' in on) return found;
    if (x.just) { const r = found.filter((r) => r.unit === x.just); if (r.length) return r; }
    return found.filter((r) => (r.unit ? !g.has(r.unit, 'shroud') && !(r.q !== p && g.has(r.unit, 'hexproof')) && !g.protectedFrom(r.unit, x.card) : r.q === p || !g.hidden(r))).sort((a, b) => (better ? better(b) - better(a) : 0) || (harm ? Number(a.q === p) - Number(b.q === p) : 0) || (harm && a.q === p ? a.score - b.score : b.score - a.score)).slice(0, on.byX ? Math.max(0, x.x ?? 0) : on.upTo);
  }
  /** One targeted or sweeping removal, with whatever answers it. */
  function take(p: Player, refs: ObjectRef[], how: 'destroy' | 'exile' | 'bounce', x: Context, targeted: boolean) {
    const gone: string[] = [], dying: { p: Player; u: Unit }[] = [], kept: { owner: Player; card: Piece }[] = [], took: { q: Player; card?: Piece }[] = x.took = [];
    for (const r of refs) {
      if (r.q.out || p.out) continue; const threat = { ...x.card, kind: how };
      if (r.unit) {
        if (targeted && r.q !== p) { if (!g.ward(p, r.q, x.card, r.unit)) continue; g.shield(r.q, r.unit, p, threat); if (!r.q.board.includes(r.unit) || g.has(r.unit, 'hexproof') || g.has(r.unit, 'shroud')) continue; }
        if (!r.q.board.includes(r.unit) || (how === 'destroy' && g.has(r.unit, 'indestructible'))) continue;
        r.unit.last = g.power(r.q, r.unit); x.that = r.unit; x.piece = r.unit.card; x.player = r.q; gone.push(r.name); took.push({ q: r.q, card: r.card }); if (r.q !== p) p.stats.kills++;
        if (how === 'destroy') dying.push({ p: r.q, u: r.unit }); else { kept.push({ owner: r.q, card: r.unit.card }); g.remove(r.q, r.unit, how === 'bounce' ? 'hand' : 'exile'); }
      } else { if (targeted && r.q !== p) { g.guard(p, r, how === 'destroy'); if (g.hidden(r)) continue; } if (how === 'destroy' && g.firm(r)) continue; if (r.card) x.piece = r.card; x.player = r.q; if (r.take?.(how === 'bounce' ? 'hand' : how === 'exile' ? 'exile' : 'graveyard')) { gone.push(r.name); took.push({ q: r.q, card: r.card }); if (r.card) kept.push({ owner: r.q, card: r.card }); } }
    }
    if (dying.length) g.destroy(dying); else g.casualties();
    if (gone.length) g.log(`${x.card.name} ${how === 'bounce' ? 'returns' : how === 'exile' ? 'exiles' : 'destroys'} ${gone.length > 4 ? `${gone.length} permanents` : gone.join(', ')}.`);
    return kept;
  }
  /** What a permanent does by coming in again. */
  /** How often a permanent's upkeep has been paid. */
  const ages = new WeakMap<Piece, number>();
  /** The rival with the fewest cards left to draw. */
  const shallow = (p: Player) => g.rivals(p).slice().sort((a, b) => a.library.length - b.library.length)[0];
  /** The creature type a pilot would keep: whichever leaves the most of its own and the least of everyone else's. */
  function tribeFor(p: Player): string {
    let best = 'Human', top = -Infinity;
    for (const t of new Set([...p.leaders, ...p.board.map((u) => u.card)].flatMap((c) => c.subtypes))) { let v = 0; for (const q of g.alive()) for (const u of q.board) if (belongs(q, u.card, t)) v += (q === p ? 2 : -1) * (1 + g.power(q, u)); if (v > top) { top = v; best = t; } }
    return best;
  }
  /** Cards in hand worth having. A fistful of lands isn't. */
  const worthy = (p: Player) => { const lands = p.hand.filter((c) => c.kind === 'land').length; return p.hand.length - Math.max(0, lands - 2); };
  /** The biggest family of creature cards in the graveyard. */
  function raised(p: Player): Piece[] { let best: Piece[] = []; for (const t of new Set(p.graveyard.flatMap((c) => (c.kind === 'body' ? c.subtypes : [])))) { const l = p.graveyard.filter((c) => belongs(p, c, t)); if (l.length > best.length) best = l; } return best; }
  /** What a pilot would cast from the graveyard: the best thing its lands could pay for. */
  const salvageable = (p: Player, f: Filter, self: Piece) => p.graveyard.filter((c) => c.kind !== 'land' && !c.proxy && !p.did.lifted.includes(c) && c.cost <= p.sources.length && suits(f, c, p, self)).sort((a, b) => g.worth(p, b) - g.worth(p, a))[0];
  const fresh = (r: ObjectRef) => (!r.unit || r.unit.token || r.unit.plus > 0 || r.unit.auras.length || r.unit.equipment.length ? -5 : r.card?.prog?.triggers.some((t) => t.on === 'enters' && t.self) || r.card?.drawOnEntry || r.card?.benefit?.when === 'entry' || r.card?.creates?.when === 'entry' ? 3 + r.score * 0.1 : -1);
  const worth = (e: Effect, p: Player, x: Context): number => {
    const n = 'n' in e ? amount(p, e.n as Amount, x) : 1;
    switch (e.do) {
      case 'draw': return e.who === 'you' || e.who === 'each' ? (n && p.library.length > n + 4 ? 3 * n : -1) : e.who === 'opps' || e.who === 'opp' ? -2 * n : 0;
      case 'gain': return e.who === 'you' ? n * (p.life < 15 ? 0.6 : 0.2) : 0; case 'lose': if (e.half) return e.who === 'you' ? -p.life / 3 : e.who === 'each' ? 0 : Math.max(0, ...g.rivals(p).map((q) => q.life)) / 3; return e.who === 'you' ? (n >= p.life ? -99 : n * -0.3) : e.who === 'each' ? (n >= p.life ? -99 : 0) : n * (g.rivals(p).some((q) => q.life <= n) ? 20 : e.who === 'opps' ? 0.8 : 0.4);
      case 'damage': { if (e.to === 'opps' || e.to === 'opp') return n * (g.rivals(p).some((q) => q.life <= n) ? 20 : p.plain ? 0.6 : 0.6 * sting(p)); if (e.to === 'any') { const t = aim(p, n, x); return !t ? 0 : p.plain || t.unit || t.q.life <= n ? Math.max(1, n) : n * sting(p); } if (typeof e.to === 'object') { const hit = pick(p, e.to, x, true).filter((r) => r.unit && g.tough(r.q, r.unit) - r.unit.damage <= n && !g.has(r.unit, 'indestructible')); return hit.reduce((k, r) => k + (r.q === p ? -r.score : r.score), 0); } return 0; }
      case 'destroy': case 'exile': case 'bounce': case 'until': case 'steal': { if (e.on === 'self' || e.on === 'that') return 0; const refs = pick(p, e.on, x, true).filter((r) => e.do !== 'destroy' || !r.unit || !g.has(r.unit, 'indestructible')), v = refs.reduce((k, r) => k + (r.q === p ? -1.2 * r.score : r.score), 0); return refs.length ? (e.do === 'bounce' ? v * 0.6 : v) : 0; }
      case 'double': return pick(p, e.on, x, false).reduce((k, r) => k + (r.unit ? (e.size ? (g.ready(p, r.unit) ? g.power(p, r.unit) * 0.6 : 0) : r.unit.plus) : 0), 0); case 'reveal': return p.library.length > 8 ? 3 : 0;
      case 'goad': return pick(p, e.on, x, true).length ? (g.rivals(p).length > 1 ? 2 : 0.3) : 0; case 'emblem': return 8; case 'copySpell': return 4; case 'level': return 4; case 'mark': return pick(p, e.on, x, false).some((r) => r.unit && !g.has(r.unit, e.key)) ? 2.5 : -1;
      case 'discover': return n; case 'explore': return p.library.length > 5 ? 2 : 0; case 'populate': return p.board.some((u) => u.token) ? 2 * e.n : 0; case 'bolster': return p.board.length ? n : 0; case 'harvest': return p.board.filter((u) => u.token).length * 2 + p.treasures * 2; case 'torment': return n >= 3 ? 3 * n : 0; case 'exileTop': return 0.05 * n;
      case 'turn': return 12; case 'combat': return p.board.some((u) => u.tapped || g.ready(p, u)) ? Math.min(12, p.board.reduce((k, u) => k + g.power(p, u), 0) * 0.5) : 0; case 'flip': return 4; case 'later': return total(e.then, p, x) > -2 ? 0.1 : -1; case 'sacOn': return e.on === 'made' ? 0 : -2; case 'adapt': return x.unit && x.unit.plus <= 0 && !(e.once && grown.has(x.unit)) ? 1.2 * n : 0;
      case 'monarch': return 5; case 'arm': return 3; case 'attach': return 1; case 'amass': return 1.5 * n; case 'drop': { const c = p.hand.filter((c) => suits(sized(e.filter, x, p), c, p, x.card) && !c.spell); return c.length ? 1 + Math.max(...c.map((c) => c.cost)) : 0; } case 'bite': return p.board.length && pick(p, e.on, x, true).length ? 3.5 : 0;
      case 'blink': { const r = pick(p, e.on, x, false, (t) => fresh(t))[0]; return r ? fresh(r) : 0; } case 'copy': return p.board.length ? 4 : 0; case 'connive': return 2; case 'evolve': return 1; case 'untapLands': return p.sources.some((s) => s.spent && s.card.kind === 'land') ? 1.5 : 0; case 'fight': return p.board.length && pick(p, e.on, x, true).length ? 3 : 0;
      case 'tap': return pick(p, e.on, x, true).length ? 1 : 0; case 'untap': return typeof e.on === 'object' && 'every' in e.on && e.on.every.charged ? (p.board.some((u) => u.charged) ? 6 : -30) : 0.5;
      case 'win': return 99; case 'confide': return e.drain ? 5 : p.life > 12 ? 2.5 : -5; case 'wheel': { const k = e.n === 'same' ? p.hand.length + (e.plus ?? 0) : e.n; if (p.library.length <= k + 3) return -4; return e.n === 'same' ? (e.plus ? 1 : 0) + p.hand.filter((c) => c.cost > p.sources.length + 2 || (c.kind === 'land' && p.sources.length > 6)).length - 1.5 : worthy(p) < e.n - 1 ? 2 * (e.n - worthy(p)) : -4; } case 'xp': return 2; case 'cull': case 'solace': return -0.5; case 'flames': { const l = p.graveyard.filter((c) => c.spell && !c.proxy && c.cost + 1 <= p.sources.filter((s) => !s.spent).length); return l.length ? 2 + l.length : -9; } case 'nauseam': return p.life > 20 ? 14 : -9; case 'wave': return 2.5 * (x.x ?? 0); case 'banishThat': case 'tire': return 0; case 'sneak': { const c = Math.max(0, ...p.hand.filter((c) => c.kind === 'body').map((c) => c.p + c.cost / 2)); return p.turn && !p.did.attacked && c > 4 ? c * 0.6 : -1; } case 'compost': return 0.5; case 'roll': return 10; case 'bigHand': return 0.2; case 'tally': return 1; case 'fog': return -1; case 'dust': return 0.6 * g.alive().flatMap((q) => g.objects(p, [q]).filter((r) => matches({ ...e.filter, who: undefined }, r, p, x)).map((r) => (q === p ? -1.2 : 1) * r.score)).reduce((a, b) => a + b, 0); case 'rekindle': return 3; case 'putBack': return -1; case 'necro': return p.life > 8 && p.hand.length + p.did.aside < 7 ? 3 : -9; case 'handOver': return -3; case 'swine': return 3 * Math.min(x.x ?? 0, pick(p, { target: { types: ['creature'], who: 'opp' }, upTo: 9, optional: true }, x, true).length); case 'fit': return 2; case 'exert': return 8; case 'tempt': return 1.5; case 'primal': return 12; case 'urza': return 3.5; case 'strip': return 1; case 'flit': return pick(p, e.on, x, true).length ? 2 : -1; case 'armAll': return p.loose.length; case 'scarab': return g.alive().some((q) => q.graveyard.some((c) => c.kind === 'body')) ? 5 : -1; case 'mirror': return p.board.some((u) => u !== x.unit && !u.card.legendary) ? 3.5 : -1; case 'parley': return 4; case 'meren': case 'feldon': return p.graveyard.some((c) => c.kind === 'body') ? 5 : -1; case 'snatch': return 6; case 'share': return 1; case 'sift': return 1.2; case 'salvage': return salvageable(p, e.filter, x.card) ? 3 : -1; case 'kin': { const t = tribeFor(p); return e.what === 'draw' ? 3 * Math.min(p.library.length - 4, [...own(p)].filter((o) => o.card.subtypes.includes(t)).length) : 5 * raised(p).length; } case 'orDiscard': return 2;
      case 'token': if (e.size !== undefined) return e.who === 'you' ? n * amount(p, e.size, x) * 1.3 : -n; return e.who === 'you' ? n * Math.max(1, (e.token.p + e.token.t) / 1.5) : -n; case 'make': return e.who === 'you' ? 2 * n : -2 * n;
      case 'counters': { const t = pick(p, e.on, x, n < 0); return n < 0 ? t.filter((r) => r.unit && g.tough(r.q, r.unit) <= -n).reduce((k, r) => k + r.score, 0) : t.filter((r) => r.unit).length * n; }
      case 'pump': { if (e.keys.length === 1 && e.keys[0] === 'bold') return p.turn && !p.did.attacked ? pick(p, e.on, x, false).reduce((k, r) => k + (r.unit && r.q === p && g.ready(p, r.unit) && g.has(r.unit, 'defender') ? g.power(p, r.unit) * 0.6 : 0), 0) || -1 : -1; if (typeof e.t === 'number' && e.t < 0) { const u = x.unit; return u && p.turn && g.ready(p, u) && g.tough(p, u) - u.damage + e.t > 0 ? 0.7 : -9; } const down = !!e.minus, t = pick(p, e.on, x, down); if (down) return t.filter((r) => r.unit && g.tough(r.q, r.unit) - r.unit.damage <= amount(p, e.t, x)).reduce((k, r) => k + (r.q === p ? -r.score : r.score), 0); const able = t.filter((r) => r.unit && (g.ready(p, r.unit) || e.keys.includes('haste'))).length; return p.turn ? able * (amount(p, e.p, x) * 0.7 + e.keys.filter((k) => !SAFE.has(k)).length * 0.6) : 0; }
      case 'scry': case 'surveil': return 0.7 * Math.min(3, n); case 'mill': return e.who === 'you' ? 0.3 : e.who === 'each' ? 0.1 * n : g.rivals(p).some((q) => q.library.length <= n) ? 40 : 0.6 + 0.25 * n; case 'discard': return e.who === 'you' ? -1.5 * n : g.rivals(p).some((q) => q.hand.length) ? 1.5 * n : 0;
      case 'search': return 4 * Math.min(e.n, p.library.filter((c) => suits(sized(e.filter, x, p), c, p, x.card)).length) + (e.to === 'field' ? 1 : 0); case 'regrow': return best(p, e, x).reduce((k, c) => k + (e.to === 'field' ? c.card.cost + 1 : 2.5), 0);
      case 'edict': return e.who === 'you' ? -3 * n : g.rivals(p).some((q) => g.objects(p, [q]).some((r) => matches({ ...e.filter, who: undefined, other: undefined }, r, p, x))) ? 3 * n : 0;
      case 'mana': return n * Math.max(1, e.colors.length) * 1.2; case 'proliferate': return 1.5; case 'cascade': return 4; case 'impulse': return 2 * n; case 'landDrop': return p.hand.some((c) => c.kind === 'land') ? 2 : 0; case 'poison': return e.who === 'you' ? -9 : n * 1.5; case 'look': return 3; case 'graveExile': return 0.5;
      case 'choose': return (e.again ? e.n : 1) * modes(p, e.again ? { ...e, n: 1 } : e, x).reduce((k, m) => k + total(m, p, x), 0); case 'if': return holds(p, e.cond, x.card) ? total(e.then, p, x) : e.or ? total(e.or, p, x) : 0.1; case 'pay': return total(e.then, p, x) * 0.5; case 'echo': return 0;
      case 'parade': case 'mindRead': case 'dig': case 'relearn': case 'dawn': case 'council': case 'recite': case 'oddity': case 'copySelf': case 'court': return 3; case 'piles': return 1.2 * n; case 'erode': return 2.5; case 'breach': return 12;
      case 'setLife': return Math.max(0, ...g.rivals(p).map((q) => q.life - e.n)) / 3;
      case 'sap': { const r = pick(p, e.on, x, true).find((r) => r.unit && r.q !== p); return r ? Math.min(e.n, g.power(r.q, r.unit!)) * 0.5 : 0.2; }
      case 'mindMill': { const q = shallow(p); return !q ? 0 : (x.x ?? 0) * e.times >= q.library.length ? 60 : 0.1 * (x.x ?? 0); }
      case 'resize': return p.turn && !p.did.attacked ? p.board.filter((u) => g.ready(p, u) && !g.has(u, 'defender')).reduce((k, u) => k + n - (u.based ?? u.card).p, 0) - 5 : -1;
      case 'raze': case 'palisade': { const keep = tribeFor(p); return (e.do === 'raze' ? 1.2 : 0.7) * g.alive().flatMap((q) => q.board.filter((u) => !belongs(q, u.card, keep)).map((u) => (q === p ? -1 : 1) * (u.token ? 1 : 0.6) * (1 + g.power(q, u) * 0.6))).reduce((a, b) => a + b, 0); } case 'freeze': { const hit = pick(p, e.on, x, true).filter((r) => r.unit && r.q !== p); return hit.length ? hit.reduce((k, r) => k + 1 + g.power(r.q, r.unit!) * 0.5, 0) : -1; } case 'soon': return total(e.then, p, x) * 0.8; case 'order': return 0.5; case 'renown': case 'mentor': case 'training': return 1; case 'duress': return g.rivals(p).some((q) => q.hand.length) ? 2.5 : -1; case 'tuck': { const r = pick(p, e.on, x, true).find((r) => r.q !== p); return r ? r.score * 0.8 : -1; }
      case 'gadget': return e.who === 'you' ? 1.8 * n : -1.5 * n; case 'peek': return Math.min(6, 1.5 + n * 0.4 + (e.take.some((t) => t.to === 'field') ? 1.5 : 0)); case 'coin': return (total(e.won, p, x) + total(e.lost, p, x)) / 2; case 'clash': return total(e.then, p, x) * 0.5; case 'after': return total(e.then, p, x) > -3 ? 0.1 : -1;
      case 'borrow': { if (!p.turn || p.did.attacked) return -1; return pick(p, e.on, x, true).reduce((k, r) => k + (r.unit && r.q !== p ? 0.6 + g.power(r.q, r.unit) * 0.9 : 0), 0) || -1; }
      case 'swap': { const r = pick(p, e.on, x, true, (t) => (t.unit && g.power(t.q, t.unit) <= 0 ? 50 : 0))[0]; return r?.unit && r.q !== p && g.power(r.q, r.unit) <= r.unit.damage ? r.score : -1; }
      case 'rebase': { if (typeof e.on === 'object' && 'every' in e.on) return p.turn && !p.did.attacked ? pick(p, e.on, x, false).reduce((k, r) => k + (r.unit ? (r.q === p ? 1 : -0.6) * (e.p - g.power(r.q, r.unit)) : 0), 0) * 0.6 : -1; const r = pick(p, e.on, x, false, (t) => (t.unit && g.ready(p, t.unit) ? e.p - g.power(p, t.unit) : -9))[0]; return r?.unit && p.turn && g.ready(p, r.unit) ? (e.p - g.power(p, r.unit)) * 0.7 : -1; }
      case 'skew': { if (e.t < 0) { const kill = pick(p, e.on, x, true).filter((r) => r.unit && r.q !== p && g.tough(r.q, r.unit) - r.unit.damage <= -e.t); if (kill.length) return kill[0].score; } const mine = pick(p, e.on, x, false).find((r) => r.unit && r.q === p && g.ready(p, r.unit) && g.tough(p, r.unit) - r.unit.damage + e.t > 0); return p.turn && !p.did.attacked && e.p > 0 && mine ? e.p * 0.7 : -1; }
      case 'unkey': return pick(p, e.on, x, true).some((r) => r.unit && r.q !== p) ? 0.5 : -1; case 'stun': case 'ice': return pick(p, e.on, x, true).some((r) => r.unit && r.q !== p) ? 1.5 : 0; case 'pin': return pick(p, e.on, x, true).length ? 2.5 : -1; case 'aim': return pick(p, e.on, x, aimsHarm(e.on)).length ? 0.1 : -5;
      case 'selfHurt': return pick(p, e.on, x, true).reduce((k, r) => k + (r.unit && g.power(r.q, r.unit) >= g.tough(r.q, r.unit) - r.unit.damage && !g.has(r.unit, 'indestructible') ? (r.q === p ? -1.2 : 1) * r.score : 0), 0); case 'shelterFrom': return p.turn && !p.did.attacked && p.board.some((u) => g.ready(p, u) && g.power(p, u) > 1) && g.rivals(p).some((q) => q.board.some((b) => !b.tapped)) ? 1 : -1;
      case 'never': return 0; case 'brace': case 'fend': case 'circle': return -1; case 'away': { const r = pick(p, e.on, x, false, (t) => fresh(t))[0]; return r && fresh(r) > 0 ? fresh(r) : pick(p, e.on, x, true).some((r) => r.q !== p && r.unit?.token) ? 3 : -1; }
      case 'recycle': return p.library.length < 15 ? 3 : e.n ? 0.1 : -0.5; case 'nameType': return 0.1; case 'energy': return 0.9 * n; case 'build': return e.how === 'station' ? (crews(p, x.card) ? 2 : -1) : 3; case 'rev': return p.speed ? 2 : 0;
      case 'twin': return e.next && p.hand.some((c) => c !== x.card && c.kind === 'text' && !c.proxy && c.cost <= p.lands - x.card.cost && !meta(c) && total(c.prog!.spell, p, { card: c }) > 2) ? 3 : -1; case 'plunder': return 8; case 'hide': return 1; case 'unhide': return stash.has(x.card) ? 6 : -1; case 'freebie': return p.hand.some((c) => c !== x.card && c.kind !== 'land' && suits(e.filter, c, p, x.card)) ? 5 : 0;
      case 'mimic': return Math.max(-1, ...models(p, e.on, x).map((r) => copyable(p, r))); case 'scour': return g.rivals(p).concat(p).some((q) => q.graveyard.some((c) => suits(e.filter, c, q))) ? 1 : 0; case 'thirst': return 3; case 'razed': return 12; case 'predation': return g.rivals(p).reduce((k, q) => k + q.board.length * 4, 0); case 'halve': return Math.max(...pick(p, { target: { types: ['creature'] }, upTo: 1 }, x, true).map((r) => r.score * 0.5), -1); case 'nameKind': case 'sink': return 0; case 'revive': return 3; case 'arrive': return g.worth(p, x.card);
      case 'role': { const bad = e.card.name === 'Cursed Role', r = pick(p, e.on, x, bad).filter((r) => r.unit); return typeof e.on === 'object' && 'every' in e.on ? r.reduce((k, r) => k + Math.max(-1, g.power(r.q, r.unit!) - 1), 0) : e.on === 'that' ? 1.5 : r.length ? bad ? (r[0].q === p ? -1 : g.power(r[0].q, r[0].unit!) - 1) : 2 : 0; }
      case 'lots': { const k = p.graveyard.filter((c) => c !== x.card && suits(e.filter, c, p, x.card)); return k.length ? e.to === 'hand' ? 3 : 1 + k.reduce((t, c) => t + c.cost, 0) / k.length : 0; }
      case 'tax': { const owe = (q: Player) => (e.grave ? q.graveyard.filter((c) => suits(e.filter, c, q)).length : tally(q, e.filter, x.card)) * e.times; return g.rivals(p).reduce((k, q) => k + (owe(q) >= q.life ? 60 : owe(q) * 0.5), 0) - (e.all ? (owe(p) >= p.life ? 200 : owe(p) * 0.5) : 0); }
      case 'disturb': { const o = x.card.other; return !o ? -1 : o.kind === 'body' ? 2 + o.p : p.board.length ? 2.5 : -1; }
      case 'revel': { const top = (q: Player) => Math.max(0, ...q.graveyard.filter((c) => c.kind === 'body').map((c) => 1 + c.cost)); return top(p) * 1.2 - Math.max(0, ...g.rivals(p).map(top)); }
      case 'churn': return e.who === 'you' ? p.hand.length * 0.3 : 0.1;
      case 'windfall': { const most = Math.max(...g.alive().map((q) => q.hand.length)); return p.library.length <= most ? -20 : (most - p.hand.length) * 1.4 + (x.card.spell && p.hand.includes(x.card) ? 1 : 0) - g.rivals(p).reduce((k, q) => k + Math.max(0, most - q.hand.length), 0) * 0.4; }
      case 'charm': { const r = pick(p, e.on, x, true).find((r) => r.unit && r.q !== p); return r ? 2 + g.power(r.q, r.unit!) * 1.3 + r.unit!.card.cost * 0.4 : 0; }
      case 'offering': return offered(p, e, x).v;
      case 'rearm': { const r = swap(p); return r ? 1.5 : 0; }
      case 'muster': { const c = p.command[0]; return c ? c.cost + 2 : 0; }
      case 'lend': { const r = pick(p, e.on, x, false), acts = e.prog.actives.length > 0, dies = e.prog.triggers.every((t) => t.on === 'dies') && e.prog.triggers.length > 0; if (e.on === 'self' || e.on === 'that') return 1; if (!r.length) return 0; if (e.ever || acts) return 2; return dies ? 0.3 : p.turn && !p.did.attacked ? Math.min(6, r.filter((r) => r.unit && r.q === p && g.ready(p, r.unit)).length * 2) || -1 : -1; }
      case 'vigil': return p.turn && !p.did.attacked ? 3 : 1; case 'amends': return 0; case 'rally': return p.board.filter((u) => !u.tapped && u !== x.unit && !u.attacking && fits(e.filter, u.card, p, x.card)).length; case 'homecoming': return g.rivals(p).reduce((k, q) => k + q.board.filter((u) => g.owner(q, u) === p).length * 4, 0) - p.board.filter((u) => g.owner(p, u) !== p).length * 4 || -1; case 'pact': return 4; case 'litter': return p.board.filter((u) => u.token && p.did.arrived.includes(u.card)).length * 2; case 'glean': return 2; case 'stasis': return -1;
      case 'doom': { const mine = p.board.map((u) => g.power(p, u) + 1).sort((a, b) => b - a).slice(e.n).reduce((a, b) => a + b, 0); return g.rivals(p).reduce((k, q) => k + q.board.reduce((k, u) => k + g.power(q, u) + 1, 0), 0) - mine * 1.2; } case 'fell': return felled(p)?.v ?? -1;
      case 'namesakes': return pick(p, e.on, x, true).reduce((k, r) => k + (r.q === p ? -1.2 : 1.2) * r.score, 0); case 'trade': return trade(p, x, !!e.self)?.v ?? -1; case 'lifeSwap': return Math.max(...g.rivals(p).map((q) => q.life - p.life)) * 0.5 || -1; case 'smite': return 90; case 'refill': return worthy(p) < e.n - 1 ? (e.n - worthy(p)) * 1.4 : -1;
      case 'echoes': return pick(p, e.on, x, e.t < 0).slice(0, 1).reduce((k, r) => k + (e.t < 0 ? (r.q === p ? -1 : 1) * (r.unit && g.tough(r.q, r.unit) - r.unit.damage + e.t <= 0 ? r.score : 0.5) : r.q === p && p.turn && !p.did.attacked ? 2 : -0.5), 0);
      case 'ante': return g.objects(p, [p]).some((r) => r.card !== x.card && matches({ ...e.filter, who: undefined, other: undefined }, r, p, x)) ? -1 : total(e.or, p, x); case 'skip': return e.who === 'you' ? -5 : 3; case 'launch': return p.turn && !p.did.attacked && p.artifacts.some((c) => (e.self ? c === x.card : c.prog?.crew && !c.proxy)) ? 2.5 : -1;
      case 'donate': { const r = given2(p, e, x); return r ? 0.8 - r.score : -1; } case 'debt': return p.sources.filter((s) => s.card.kind === 'land').length >= e.cost.mana && e.cost.needs.every((b) => p.sources.some((s) => (s.colors | s.card.colors) & b)) ? -0.5 : -60; case 'finale': return g.rivals(p).length === 1 && p.board.reduce((k, u) => k + g.power(p, u), 0) >= g.rivals(p)[0].life ? 20 : -90;
      case 'pinch': return g.rivals(p).length * 1.3; case 'sever': return severed(p, e).v; case 'outfit': return e.one ? (p.loose.length || p.board.some((u) => u.equipment.length) ? 1.5 : -1) : p.loose.length * 2; case 'charge': return 0.5; case 'forfeit': return e.who === 'each' ? 0.2 * e.n : 1.4 * e.n; case 'rejoin': return 0; case 'inspect': return Math.max(0, ...g.rivals(p).map((q) => q.hand.length * 0.8)); case 'levy': return total(e.then, p, x) * 0.6; case 'exodus': return g.alive().reduce((k, q) => k + (q === p ? 1 : -1) * q.graveyard.filter((c) => suits(e.filter, c, q, x.card)).reduce((j, c) => j + (e.to === 'hand' ? 1.5 : 1 + c.cost), 0), 0); case 'quash': return x.player && x.player !== p ? 5 : -3; case 'season': { let left = e.points, k = 0; for (let i = 0; i < e.points; i++) { const m = e.modes.filter((m) => m.cost <= left).map((m) => ({ c: m.cost, v: total(m.then, p, x) })).sort((a, b) => b.v / b.c - a.v / a.c)[0]; if (!m || m.v <= 0) break; left -= m.c; k += m.v; } return k; } case 'tether': return e.on === 'that' || e.on === 'self' ? 0.5 : pick(p, e.on, x, e.keys.some((k) => /can't|stuck/.test(k))).length ? 2 : -1; case 'haul': { let left = amount(p, e.sum, x), k = 0; for (const c of p.graveyard.filter((c) => suits(e.filter, c, p, x.card)).sort((a, b) => b.cost - a.cost)) { const w = e.by === 'p' ? Math.max(0, c.p) : c.cost; if (w <= left) { left -= w; k += c.cost + 1; } } return k; } case 'lest': return total(e.or, p, x) * 0.6; case 'purge': return 0.3 + (e.who === 'all' ? 0.1 : 0.2) * g.rivals(p).reduce((k, q) => Math.max(k, q.graveyard.filter((c) => suits(e.filter, c, q, x.card)).length), 0);
      case 'strap': return strapped(p, e, x) ? 2.5 : -1; case 'refit': return refitted(p, x) ? 2.5 : -1; case 'decree': return e.next || (p.turn && !p.did.attacked) ? 1.5 : 0.5; case 'fortune': return e.modes.reduce((k, m) => k + total(m, p, x), 0) / e.modes.length;
      case 'tolls': return 1; case 'spare': return g.rivals(p).reduce((k, q) => k + Math.max(0, q.board.length - e.n) * 2, 0) - Math.max(0, p.board.length - e.n) * 2.5; case 'encore': return total(e.then, p, x) * Math.min(n, 5); case 'levelLife': { const min = Math.min(...g.alive().map((q) => q.life)), to = (q: Player) => (e.to === 'lowest' ? min : e.to === 'highest' ? Math.max(...g.alive().map((o) => o.life)) : q.board.length); return g.rivals(p).reduce((k, q) => k + (to(q) <= 0 ? 60 : (q.life - to(q)) * 0.3), 0) - (to(p) <= 0 ? 200 : (p.life - to(p)) * 0.4); }
      case 'sweepUnder': return pick(p, e.on, x, true).reduce((k, r) => k + (r.q === p ? -1.2 : 1) * r.score, 0); case 'phase': return mild(e.on, p, x) ? -1 : pick(p, e.on, x, true).filter((r) => r.q !== p).reduce((k, r) => k + r.score * 0.25, 0); case 'bare': return 0.2; case 'annexAll': return pick(p, { every: e.filter }, x, true).filter((r) => r.q !== p).reduce((k, r) => k + r.score * 1.5, 0);
      case 'alike': return total(e.then, p, x); case 'pair': case 'graft': return 0.5; case 'saddle': return x.unit && p.turn && !p.did.attacked && !x.unit.saddled && g.ready(p, x.unit) ? 4 : -1; case 'jace': return n * 1.1; case 'champion': return 0; case 'tribute': return Math.min(e.n, total(e.then, p, x)); case 'recruit': return 2.5; case 'kinship': return total(e.then, p, x) * 0.3; case 'aging': return 0.1; case 'haunt': return total(e.then, p, x) * 0.5; case 'parley2': return 2;
      case 'suspect': return pick(p, e.on, x, true).some((r) => r.unit && !r.unit.marks?.includes('suspected')) ? 1.5 : 0;
      case 'airbend': { const own = typeof e.on === 'object' && 'target' in e.on && e.on.target.who === 'you', r = pick(p, e.on, x, !own, own ? fresh : undefined); return r.reduce((k, r) => k + (r.q === p ? (own ? fresh(r) - 1 : -1) : r.unit?.token ? r.score : r.score * 0.45), 0); }
      case 'hush': return p.turn && !p.did.attacked && p.board.length > 1 && g.rivals(p).some((q) => q.hand.length > 2) ? 1.2 : 0;
      case 'pledge': return p.walkers.length ? e.n * (e.one || e.self ? 1 : p.walkers.length) : 0;
      case 'reflect': return g.rivals(p).reduce((k, q) => k + (q.did.drained >= q.life ? 60 : q.did.drained * 0.4), 0); case 'topple': return g.rivals(p).reduce((k, q) => k + Math.max(0, ...q.board.map((u) => g.power(q, u) + 1)), 0); case 'reap': return g.rivals(p).reduce((k, q) => k + Math.max(0, ...q.graveyard.map((c) => (c.kind === 'body' ? c.cost + 1 : 0))), 0);
      case 'volley': { const h = volley(p, n, e, x); return h.bodies.reduce((k, r) => k + r.score, 0) + h.faces.reduce((k, q) => k + (q.life <= n ? 40 : n * sting(p)), 0) || -1; }
      case 'humble': return g.alive().reduce((k, q) => k + (q === p ? -1 : 1) * spared(q, e.n).reduce((a, u) => a + g.power(q, u) + 1, 0), 0) * 0.8; case 'spurn': { const keep = tribeFor(p); return g.alive().flatMap((q) => q.board.filter((u) => !belongs(q, u.card, keep) && g.tough(q, u) - u.damage <= e.n).map((u) => (q === p ? -1.2 : 1) * (g.power(q, u) + 1))).reduce((a, b) => a + b, 0) || -1; }
      case 'exhume': return g.rivals(p).reduce((k, q) => k + q.graveyard.filter((c) => c.kind === 'body').length * 3, 0);
      case 'spread': { const plan = split(p, n, e, x); return plan.hits.reduce((k, h) => k + h.r.score, 0) + (plan.face && weakest(p) ? (weakest(p).life <= plan.face ? 40 : plan.face * 0.5) : 0) || -1; }
      case 'focus': return Math.max(-9, ...g.rivals(p).map((q) => total(e.then, p, { ...x, side: q }))); case 'reroll': return dregs(p, x.card).length * 0.8 + e.plus * 2; case 'die': return e.then ? total(e.then, p, { ...x, x: (e.sides + 1) / 2 | 0 }) : e.table!.reduce((k, t) => k + total(t.e, p, x), 0) / e.table!.length;
      case 'path': return 1; case 'embers': return 2.2 * e.n; case 'rack': return spare(p, x.card).length ? 2.5 : -1; case 'bidding': return raised(p).length * 3 - g.rivals(p).reduce((k, q) => k + raised(q).length, 0) * 2; case 'cultivate': return p.hand.some((c) => c.kind === 'land') ? 5 : 0; case 'skate': return p.board.reduce((k, u) => k + Math.max(0, u.plus), 0) + p.walkers.reduce((k, w) => k + w.loyalty, 0) * 0.7;
      case 'ransack': return plunderable(p, e, x).length ? 5 : 0; case 'extract': return e.like === 'grave' ? 0.8 : 1.5; case 'manifest': return e.who === 'you' ? 2.5 * n : -1.5; case 'idle': return total(e.then, p, x); case 'coins': return 1 + total(e.each, p, x) * (e.n === 'until' ? 1 : e.n / 2); case 'delay': return x.card.prog?.castWhen ? 5 : 1.5; case 'wide': return total(e.then, p, x) || 3; case 'mirrorLand': return bestLand(p, x.card) ? 3 : -1;
      case 'cheat': case 'spoil': return -1; case 'apiece': return g.rivals(p).reduce((k, q) => k + Math.max(0, worth({ do: e.how, on: { target: e.filter, upTo: 1, optional: true } } as Effect, p, { ...x, side: q })), 0); case 'iterate': return 3.5; case 'shed': return -1; case 'recall': return (e.from === 'imprint' ? stash.has(x.card) && !meta(stash.get(x.card)!) && (stash.get(x.card)!.kind !== 'text' || total(stash.get(x.card)!.prog!.spell, p, { card: stash.get(x.card)! }) > 0.5) : p.graveyard.some((c) => c.spell && !c.proxy && c.kind === 'text' && !meta(c) && total(c.prog!.spell, p, { card: c }) > 1.5)) ? 5 : -1; case 'imprint': return 1; case 'wane': case 'spark': return 0; case 'quest': return e.take.reduce((k, t) => k + Math.min(3, typeof t.n === 'number' ? t.n : 2) * ({ hand: 2.5, field: 4, grave: 1, top: 1.5, cast: 4, play: 2.2 })[t.to], 0) * (e.by === 'top' && e.take[0].filter.types[0] !== 'card' ? 0.7 : 1) * (p.library.length ? 1 : 0); case 'myriad': return 3; case 'reshuffle': return 0; case 'prep': return 3; case 'earthbend': return 1.4 * n; case 'namesake': return p.library.some((c) => c.name === x.card.name) ? 3 : 0;
      case 'rob': return (e.who === 'you' && p.library.length <= n + 2 ? -3 : 1.6) * n * (e.free ? 1.8 : 1) * (e.who === 'opps' || e.who === 'each' ? 2 : 1); case 'wake': return -1; case 'venture': return 3; case 'initiative': return 5; case 'blight': return -1 * n; case 'likeness': return x.card.kind === 'body' ? 2 + (e.small ? 0 : x.card.p) : 0; case 'unearth': return p.turn && !p.did.attacked ? 1 + x.card.p * 0.8 : x.card.kind === 'body' ? -1 : 2; case 'scald': return g.rivals(p).some((q) => q.walkers.length) ? 1 : 0;
      default: return 0.5;
    }
  };
  /** The creature whose power everything stronger is measured against, for the most good. */
  const felled = (p: Player): { refs: ObjectRef[]; v: number } | undefined => { const all = g.objects(p, g.alive()).filter((r) => r.unit); let best: { refs: ObjectRef[]; v: number } | undefined; for (const n of new Set(all.map((r) => g.power(r.q, r.unit!)))) { const refs = all.filter((r) => g.power(r.q, r.unit!) > n), v = refs.reduce((k, r) => k + (r.q === p ? -1.2 : 1) * r.score, 0); if (!best || v > best.v) best = { refs, v }; } return best; };
  /** Whether an effect that could go either way is meant for the pilot's own. */
  const mild = (on: On, p: Player, x: Context) => on === 'self' || (on === 'that' && x.that?.controller === p) || (typeof on === 'object' && ('target' in on ? on.target : on.every).who === 'you');
  /** The creature this side would miss least, for the one it would like best. */
  const trade = (p: Player, x: Context, self: boolean): { a: ObjectRef; b: ObjectRef; v: number } | undefined => { const a = self ? pick(p, 'self', x, false)[0] : g.objects(p, [p]).filter((r) => r.unit && !r.card?.cmd).sort((a, b) => a.score - b.score)[0], b = pick(p, { target: { types: ['creature'], who: 'opp' }, upTo: 1 }, x, true)[0]; return a?.unit && b?.unit && b.score > a.score + 1 ? { a, b, v: (b.score - a.score) * 1.5 } : undefined; };
  /** Whether something just removed or discarded is like this. */
  const took = (f: Filter, x: Context) => !!x.took?.some((r) => r.card && suits(f, r.card, r.q, x.card)) || !!x.milled?.some((c) => suits(f, c, x.side ?? g.active(), x.card));
  /** What this player would miss the least. */
  const given2 = (p: Player, e: Extract<Extra, { do: 'donate' }>, x: Context) => g.objects(p, [p]).filter((r) => !r.card?.cmd && r.card !== x.card && r.card?.kind !== 'land' && matches({ ...e.filter, other: undefined }, r, p, x)).sort((a, b) => (a.unit?.token ? a.score - 3 : a.score) - (b.unit?.token ? b.score - 3 : b.score))[0];
  /** The best number to pick, and what it's worth. */
  const severed = (p: Player, e: Extract<Extra, { do: 'sever' }>): { n: number; v: number } => { let best = { n: e.how === 'power' ? e.most : 0, v: -99 }; for (let n = 0; n <= e.most; n++) { const v = g.alive().reduce((k, q) => { const all = q.board.map((u) => g.power(q, u) + 1).sort((a, b) => a - b), lost = e.how === 'power' ? q.board.filter((u) => g.power(q, u) >= n && !g.has(u, 'indestructible')).reduce((j, u) => j + g.power(q, u) + 1, 0) : all.slice(0, n).reduce((j, w) => j + w, 0); return k + (q === p ? -1.2 : 1) * lost; }, 0); if (v > best.v) best = { n, v }; } return best; };
  /** Where an Equipment or Aura would go, if that's better than where it is. */
  const strapped = (p: Player, e: Extract<Extra, { do: 'strap' }>, x: Context): Unit | undefined => { const from = hostOf(p, x.card), bad = !!x.card.prog?.curse, v = (u: Unit) => g.power(u.controller ?? p, u) + Number(!!u.card.cmd) * 3 + Number(g.ready(u.controller ?? p, u)); const free = (u: Unit) => u !== from && !!u.controller?.board.includes(u) && (u.controller === p) !== bad && !g.has(u, 'shroud') && !g.protectedFrom(u, x.card); const to = e.that ? (x.that && free(x.that) ? x.that : undefined) : (bad ? g.rivals(p) : [p]).flatMap((q) => q.board.filter((u) => free(u) && (!e.filter || fits(e.filter, u.card, q, x.card)))).sort((a, b) => v(b) - v(a))[0]; return to && (!from || v(to) > v(from)) ? to : undefined; };
  /** Who would carry a creature that can be an Equipment: somebody who can attack when it can't, or who's better at it. */
  const refitted = (p: Player, x: Context): Unit | undefined => { const u = x.unit; if (!u || !p.turn || p.did.attacked) return; const to = p.board.filter((b) => b !== u && g.ready(p, b) && !g.has(b, 'defender') && !g.has(b, 'shroud')).sort((a, b) => Number(!!b.card.cmd) - Number(!!a.card.cmd) || g.power(p, b) - g.power(p, a))[0]; return to && (!g.ready(p, u) || g.power(p, u) <= Math.max(1, u.card.prog?.wear?.p ?? 0) + 1) ? to : undefined; };
  const luck = (p: Player) => p.rnd() < (ruled(p, 'luck') ? 0.75 : 0.5);
  /** Everything a player would have to give up to get down to this much power, keeping what's worth the most. */
  const spared = (q: Player, most: number) => { let left = most; const keep = new Set<Unit>(); for (const u of q.board.slice().sort((a, b) => g.power(q, b) + b.card.cost * 0.5 - g.power(q, a) - a.card.cost * 0.5)) { const k = Math.max(0, g.power(q, u)); if (k <= left) { keep.add(u); left -= k; } } return q.board.filter((u) => !keep.has(u)); };
  /** Where the same damage to several targets goes. */
  function volley(p: Player, n: number, e: Extract<Extra, { do: 'volley' }>, x: Context): { bodies: ObjectRef[]; faces: Player[] } {
    const most = Math.max(0, amount(p, e.most, x)), faces = e.face ? g.rivals(p).filter((q) => g.safe(q)).sort((a, b) => a.life - b.life) : [], out = { bodies: [] as ObjectRef[], faces: faces.filter((q) => q.life <= n).slice(0, most) };
    for (const r of pick(p, { target: { types: ['creature'], who: 'opp' }, upTo: 99 }, x, true)) { if (out.bodies.length + out.faces.length >= most) break; if (r.unit && !g.has(r.unit, 'indestructible') && g.tough(r.q, r.unit) - r.unit.damage <= n) out.bodies.push(r); }
    for (const q of faces) if (out.bodies.length + out.faces.length < most && !out.faces.includes(q)) out.faces.push(q); return out;
  }
  /** Who divided damage goes to: whatever it can kill, the best first, and what's left to an opponent. */
  function split(p: Player, n: number, e: Extract<Extra, { do: 'spread' }>, x: Context): { hits: { r: ObjectRef; n: number }[]; face: number } {
    let left = n, spots = e.most; const hits: { r: ObjectRef; n: number }[] = [], low = weakest(p); if (e.face && low && low.life <= n) return { hits, face: n };
    for (const r of pick(p, { target: { types: ['creature'], ...(e.filter ?? {}), who: 'opp' }, upTo: 99 }, x, true)) { if (!spots || left <= 0) break; if (!r.unit || g.has(r.unit, 'indestructible')) continue; const need = Math.max(1, g.tough(r.q, r.unit) - r.unit.damage); if (need <= left) { hits.push({ r, n: need }); left -= need; spots--; } }
    if (!hits.length && !e.face) return { hits, face: 0 }; if (left > 0 && !(e.face && spots) && hits.length) { hits[0].n += left; left = 0; } return { hits, face: e.face && low ? left : 0 };
  }
  const dregs = (p: Player, self: Piece) => { const extra = p.hand.filter((c) => c.kind === 'land').slice(p.lands < 4 ? 2 : 0); return [...extra, ...p.hand.filter((c) => c !== self && c.kind !== 'land' && c.cost > p.lands + 4)].slice(0, Math.max(0, p.library.length - 4)); };
  /** Cards in hand that aren't doing any good: too many lands, or too expensive for now. */
  const spare = (p: Player, self: Piece) => { const lands = p.hand.filter((c) => c.kind === 'land'), keep = p.lands < 5 ? 2 : 0; return [...lands.slice(keep), ...p.hand.filter((c) => c !== self && c.kind !== 'land' && c.cost > p.lands + 3)].slice(0, Math.max(0, p.library.length - 4)); };
  /** Instants and sorceries in graveyards that this could cast. */
  const plunderable = (p: Player, e: Extract<Extra, { do: 'ransack' }>, x: Context) => (e.who === 'any' ? g.alive() : people(p, e.who, x, false)).flatMap((q) => q.graveyard.filter((c) => c !== x.card && (c.spell || !e.filter.types.some((t) => t === 'instant' || t === 'sorcery')) && c.kind !== 'land' && !c.proxy && c.kind !== 'counter' && !meta(c) && !c.prog?.spell.some((s) => s.do === 'ransack') && suits(sized(e.filter, x, p), c, p, x.card) && (e.free || c.cost <= p.sources.filter((s) => !s.spent).length)).map((c) => ({ q, c })))
    .map((r) => ({ ...r, v: r.c.kind === 'text' ? total(r.c.prog!.spell, p, { card: r.c }) : r.c.cost * 1.2 })).filter((r) => r.v > 0.5).sort((a, b) => b.v - a.v);
  /** The land worth having another of: one that makes more, or more colors, than this one does. */
  const landWorth = (c: Piece) => (c.kind !== 'land' || c.legendary || c.proxy ? -1 : (c.prog?.mana?.amount ?? 1) * 6 + [1, 2, 4, 8, 16].filter((b) => c.colors & b).length + (c.basic ? -0.5 : 0));
  const bestLand = (p: Player, self: Piece): Piece | undefined => { const all = g.alive().flatMap((q) => q.sources.map((s) => s.card)).filter((c) => c !== self && !c.prog?.triggers.some((t) => t.effects.some((e) => e.do === 'mirrorLand' || e.do === 'sacSelf'))).sort((a, b) => landWorth(b) - landWorth(a)); return all[0] && landWorth(all[0]) > (self.prog?.mana ? landWorth(self) : 0) ? all[0] : undefined; };
  /** How much a point of damage to somebody's face is worth. Not a card, until they're low. */
  const sting = (p: Player) => { const low = weakest(p)?.life ?? 40; return low > 25 ? 0.16 : low > 14 ? 0.35 : low > 7 ? 0.6 : 1; };
  /** Whether what's chosen is there to be hurt: true unless it has to be the pilot's own. */
  const aimsHarm = (on: On) => typeof on === 'object' && 'target' in on && on.target.who !== 'you';
  /** Keywords that only matter when something is aimed at a creature. Pointless ahead of time. */
  /** What a copy of this would be worth. A second legendary one is worth nothing. */
  const copyable = (p: Player, r: ObjectRef) => (!r.card || r.card.legendary || r.card.proxy || r.card.kind === 'land' ? -1 : r.unit ? g.power(p, r.unit) + 1 + r.card.cost / 2 : r.card.cost + 1);
  const models = (p: Player, on: On, x: Context) => [...pick(p, on, x, false, (r) => copyable(p, r)), ...(typeof on === 'object' && 'target' in on && on.target.who !== 'you' ? pick(p, on, x, true, (r) => copyable(p, r)) : [])].sort((a, b) => copyable(p, b) - copyable(p, a));
  const SAFE = new Set(['hexproof', 'shroud', 'indestructible']);
  /** Spells about other spells, which would otherwise weigh each other up forever. */
  const meta = (c: Piece) => !!c.prog?.spell.some((e) => e.do === 'twin' || e.do === 'recall');
  /** Cards put away under a permanent, to be used later. */
  const stash = new WeakMap<Piece, Piece>();
  /** "If it's a Human": whatever was just chosen, moved or set this off. */
  const isLast = (p: Player, f: Filter, x: Context) => { const c = x.last ?? x.that?.card ?? x.piece; return !!c && suits(f, c, p, x.card); };
  /** Who can charge a station: whoever isn't about to attack, but not the last one standing guard. */
  const crews = (p: Player, c: Piece) => { const free = p.board.filter((u) => !u.tapped && u.card !== c && g.power(p, u) > 0).sort((a, b) => g.power(p, b) - g.power(p, a)), idle = free.filter((u) => !g.ready(p, u)); return idle[0] ?? (p.did.combats > 0 || p.did.attacked ? free[g.rivals(p).some((q) => q.board.length) ? 1 : 0] : undefined); };
  const HARM = new Set(['destroy', 'exile', 'bounce', 'until', 'steal', 'fight', 'bite', 'tap', 'damage', 'goad', 'freeze', 'tuck', 'borrow', 'stun', 'ice', 'pin', 'swap', 'selfHurt', 'unkey']);
  /** Whether everything it has to target is there, on the side the pilot would point it at. */
  const aimed = (es: Effect[], p: Player, x: Context) => es.every((e) => { const on = 'on' in e ? e.on : e.do === 'damage' ? e.to : undefined; return typeof on !== 'object' || !('target' in on) || on.optional || pick(p, on, x, HARM.has(e.do) || (e.do === 'pump' && !!e.minus) || (e.do === 'counters' && typeof e.n === 'number' && e.n < 0)).length > 0; });
  const total = (es: Effect[], p: Player, x: Context) => (aimed(es, p, x) ? es.reduce((k, e) => k + worth(e, p, x), 0) : -1);
  /** X is known by the time the search happens. */
  const sized = (f0: Filter, x: Context, p: Player): Filter => { const f = f0.maxXp === undefined && f0.maxXt === undefined ? f0 : { ...f0, ...(f0.maxXp !== undefined ? { maxPow: f0.maxXp === true ? x.x ?? 0 : amount(p, f0.maxXp, x) } : {}), ...(f0.maxXt !== undefined ? { maxTough: f0.maxXt === true ? x.x ?? 0 : amount(p, f0.maxXt, x) } : {}) }; return f.maxX === undefined ? f : { ...f, ...(f.exact ? { minMv: f.maxX === true ? x.x ?? 0 : amount(p, f.maxX, x) } : {}), maxMv: f.maxX === true ? x.x ?? 0 : amount(p, f.maxX, x) }; };
  const modes = (p: Player, e: Extract<Effect, { do: 'choose' }>, x: Context) => { const ranked = e.modes.map((m) => ({ m, v: total(m, p, x) })).sort((a, b) => b.v - a.v).slice(0, e.n), chosen = e.upTo ? ranked.filter((r) => r.v > 0) : ranked; return e.modes.filter((m) => chosen.some((r) => r.m === m)); };
  const best = (p: Player, e: Extract<Effect, { do: 'regrow' }>, x: Context) => (e.anyone ? g.alive() : [p]).flatMap((owner) => owner.graveyard.filter((c) => c !== x.card && suits(sized(e.filter, x, p), c, p, x.card) && !(e.to === 'field' && c.spell)).map((card) => ({ owner, card }))).sort((a, b) => g.worth(p, b.card) - g.worth(p, a.card)).slice(0, e.n);
  /** Where damage to "any target" goes: a win first, then a creature worth killing, then the weakest opponent. */
  function aim(p: Player, n: number, x: Context, not?: Set<object>): { q: Player; unit?: Unit } | undefined {
    const all = weakest(p), face = not?.size && all && not.has(all) ? g.rivals(p).filter((q) => !not.has(q) && g.safe(q)).sort((a, b) => a.life - b.life)[0] : all; if (face && face.life <= n) return { q: face };
    const kill = pick(p, { target: { types: ['creature'] }, upTo: 99 }, x, true).filter((r) => r.unit && !not?.has(r.unit) && !g.has(r.unit, 'indestructible') && g.tough(r.q, r.unit) - r.unit.damage <= n).sort((a, b) => b.score - a.score)[0];
    return kill && kill.score >= Math.min(3, n) ? { q: kill.q, unit: kill.unit } : face ? { q: face } : undefined;
  }
  function hurt(p: Player, q: Player, u: Unit, n: number, x: Context) { if (g.protectedFrom(u, x.card) || g.has(u, 'untouched')) return; n = dealt(p, x.card, n, q, false, true); u.damage += n; if (n > 0) (u.hurtBy ??= []).push(x.card); if (n > 0) fire('hurt', { p: q, unit: u, amount: n }); if (x.unit && g.has(x.unit, 'deathtouch')) u.fatal = true; }

  function run(p: Player, effects: Effect[], x: Context) {
    const first = !x.running; x.running = true;
    for (const e of effects) { if (p.out || g.stopped() || g.alive().length < 2) break; if (('who' in e && e.who === 'opp') || (e.do === 'damage' && e.to === 'opp')) x.guilty = true; step(p, e, x); }
    if (!first) return; x.running = false;
    if (x.guilty) { x.guilty = false; if (!p.out && !g.stopped() && g.alive().length > 1) fire('crime', { p }); }
  }
  /** Effects only a few cards have. Apart from the rest, so that a long chain of triggers takes less memory. */
  const RARE = new Set<string>(['parade', 'mindRead', 'dig', 'setLife', 'piles', 'copySelf', 'relearn', 'dawn', 'council', 'recite', 'oddity', 'resize', 'palisade', 'court', 'sap', 'erode', 'mindMill', 'breach', 'tempt', 'primal', 'urza', 'strip', 'flit', 'armAll', 'scarab', 'mirror', 'parley', 'tally', 'fog', 'dust', 'rekindle', 'putBack', 'necro', 'handOver', 'swine', 'fit', 'exert', 'cull', 'solace', 'flames', 'nauseam', 'wave', 'banishThat', 'tire', 'sneak', 'compost', 'roll', 'bigHand']);
  function rare(p: Player, e: Effect, x: Context, n: number, name: string) {
    switch (e.do) {
      case 'tempt': g.tempt(p, name); return;
      case 'tally': if (n < 0) tallies.set(x.card, Math.max(0, tallied(x.card) + n)); else if (n) { tallies.set(x.card, tallied(x.card) + n * 2 ** ruled(p, 'tally2')); g.log(`${name} has ${tallied(x.card)} ${tallied(x.card) === 1 ? 'counter' : 'counters'}.`); } return;
      case 'fog': return;
      case 'cull': { const q = x.player; if (!q || q.out) return; for (const u of q.board.slice().sort((a, b) => g.power(q, b) + b.card.cost - g.power(q, a) - a.card.cost).slice(e.n)) if (q.board.includes(u)) g.sacrifice(q, u, name); return; }
      case 'solace': { const q = x.player; if (!q || q.out) return; const c = q.library.find((c) => c.basic); if (!c) return; q.library.splice(q.library.indexOf(c), 1); g.shuffle(q); g.field(q, c, true); g.log(`${q.id} searches for ${c.name}.`); return; }
      case 'flames': p.did.flash = true; g.log(`${p.id} can cast spells from the graveyard this turn.`); return;
      case 'nauseam': { let k = 0; while (p.library.length > 3 && k < 40 && p.life > 12) { const c = p.library.shift()!; p.hand.push(c); k++; if (c.cost) g.drain(p, c.cost, name); if (p.out) return; } g.log(`${p.id} takes ${k} cards with ${name}.`); return; }
      case 'wave': { const k = x.x ?? 0, seen = p.library.splice(0, k), mine = seen.filter((c) => !c.spell && c.cost <= k), rest = seen.filter((c) => !mine.includes(c)); g.bury(p, rest); g.log(`${name} finds ${mine.length} of ${seen.length} cards.`); for (const c of mine) if (!g.field(p, c, false)) g.bury(p, [c]); return; }
      case 'banishThat': { const c = x.piece, i = c ? p.graveyard.indexOf(c) : -1; if (c && i >= 0) { p.graveyard.splice(i, 1); p.exile.push(c); g.graveLeft(p, [c]); } return; }
      case 'tire': if (x.unit) x.unit.iced = true; return;
      case 'sneak': { const c = p.hand.filter((c) => c.kind === 'body').sort((a, b) => b.p + b.cost - a.p - a.cost)[0]; if (!c) return; p.hand.splice(p.hand.indexOf(c), 1); g.log(`${p.id} puts ${c.name} onto the battlefield with ${name}.`); if (!g.field(p, c, false)) { p.hand.push(c); return; } const u = p.board.find((u) => u.card === c); if (u) { u.gained = (u.gained ?? []).concat('haste'); g.later(p, () => { if (p.board.includes(u)) g.sacrifice(p, u, name); }); } return; }
      case 'compost': { const q = g.rivals(p).sort((a, b) => b.graveyard.length - a.graveyard.length)[0]; if (q?.graveyard.length) { const gone = q.graveyard.splice(0); q.library.push(...gone.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)); g.graveLeft(q, gone); g.log(`${name} puts ${q.id}'s graveyard under the library.`); } return; }
      case 'roll': { const k = 1 + Math.floor(p.rnd() * 20); g.log(`${p.id} rolls ${k} with ${name}.`); g.draw(p, Math.min(k, Math.max(0, p.library.length - 3))); return; }
      case 'bigHand': if (!p.emblems.some((c) => c.name === 'No maximum hand size')) p.emblems.push({ ...x.card, name: 'No maximum hand size', kind: 'emblem', cmd: false, front: undefined, prog: { triggers: [], actives: [], statics: [{ rule: 'hand' }], spell: [], loyalty: [], keywords: [], x: 0, unread: [] } }); p.scripted = true; return;
      case 'dust': for (const q of g.alive()) for (const r of g.objects(p, [q]).filter((r) => matches({ ...e.filter, who: undefined }, r, p, x))) if (!q.out && !g.stopped()) { if (r.unit) { if (q.board.includes(r.unit)) g.sacrifice(q, r.unit, name); } else g.giveUp(q, r, name); } g.log(`${name} makes each player sacrifice.`); return;
      case 'rekindle': { const c = x.that?.card, q = c && !x.that!.token ? g.all.find((q) => q.graveyard.includes(c)) : undefined; if (!c || !q || q.out) return; q.graveyard.splice(q.graveyard.indexOf(c), 1); g.graveLeft(q, [c]); g.log(`${c.name} returns with a ${e.key} counter.`); if (!g.field(q, c, false)) { q.graveyard.push(c); return; } const u = q.board.find((u) => u.card === c); if (u) (u.marks ??= []).push(e.key); return; }
      case 'putBack': { const back = p.hand.slice().sort((a, b) => Number(a.kind === 'land' && p.lands > 4) * -5 + g.worth(p, a) - g.worth(p, b) - Number(b.kind === 'land' && p.lands > 4) * -5).slice(0, e.n); for (const c of back) { p.hand.splice(p.hand.indexOf(c), 1); if (e.under) p.library.push(c); else p.library.unshift(c); } g.log(`${p.id} puts ${back.length} ${e.under ? 'on the bottom' : 'back on top'}.`); return; }
      case 'necro': { const c = p.library.shift(); if (!c) return; p.exile.push(c); p.did.aside++; g.log(`${p.id} sets a card aside with ${name}.`); g.later(p, () => { const i = p.exile.indexOf(c); if (i >= 0) { p.exile.splice(i, 1); p.hand.push(c); } }); return; }
      case 'handOver': { const q = g.rivals(p).sort((a, b) => a.board.length - b.board.length)[0], i = p.artifacts.indexOf(x.card); if (q && i < 0) { const r = pick(p, 'self', x, false)[0]; if (r) { g.steal(q, r); g.log(`${q.id} gains control of ${name}.`); } return; } if (!q || i < 0) return; p.artifacts.splice(i, 1); q.artifacts.push(x.card); g.adopt(p, q, x.card); g.log(`${q.id} gains control of ${name}.`); return; }
      case 'swine': { const foes = pick(p, { target: { types: ['creature'], who: 'opp' }, upTo: Math.max(0, x.x ?? 0), optional: true }, x, true); const owners = foes.map((r) => r.q); const gone = take(p, foes, 'exile', x, true); for (const q of owners.slice(0, gone.length)) g.bodies(q, 1, { ...e.token }, false); return; }
      case 'fit': if (x.piece && p.loose.includes(x.piece)) g.arm(p, x.piece); return;
      case 'exert': if (x.unit) { for (const u of p.board) if (u !== x.unit) u.tapped = false; x.unit.iced = true; g.again(p, 'combat'); g.log(`${name} is exerted.`); } return;
      case 'primal': {
        const hits: { q: Player; c: Piece }[] = [];
        for (const q of g.alive()) { let c: Piece | undefined; while (q.library.length && !c) { const top = q.library.shift()!; q.exile.push(top); if (top.kind !== 'land') c = top; } if (c) hits.push({ q, c }); }
        g.log(`${name} exiles ${hits.map((h) => h.c.name).join(', ')}.`); for (const { q, c } of hits.sort((a, b) => b.c.cost - a.c.cost)) if (!p.out && !g.stopped()) g.free(p, q, c); return;
      }
      case 'urza': { g.shuffle(p); const c = p.library.shift(); if (!c) return; p.exile.push(c); g.log(`${name} exiles ${c.name}.`); if (c.kind === 'land') g.permit(p, c); else g.free(p, p, c); return; }
      case 'strip': { const u = point(p, e.on, x, true).filter((r) => r.unit && r.unit.plus > 0).sort((a, b) => b.unit!.plus - a.unit!.plus)[0]?.unit; if (u) { const k = Math.min(e.n, u.plus); u.plus -= k; g.log(`${name} removes ${k} counters from ${u.card.name}.`); g.casualties(); return; } const w = g.rivals(p).flatMap((q) => q.walkers).sort((a, b) => b.loyalty - a.loyalty)[0]; if (w && w.loyalty > e.n) { w.loyalty -= e.n; g.log(`${name} removes ${e.n} counters from ${w.card.name}.`); } return; }
      case 'flit': { const gone = take(p, point(p, e.on, x, true).slice(0, 1), 'exile', x, true); if (gone.length) g.later(p, () => { for (const { owner, card } of gone) { const i = owner.exile.indexOf(card); if (i < 0 || owner.out) continue; owner.exile.splice(i, 1); g.log(`${card.name} returns.`); if (!g.field(owner, card, false)) owner.exile.push(card); } }); return; }
      case 'armAll': { for (const c of p.loose.slice()) if (p.loose.includes(c)) g.arm(p, c); return; }
      case 'scarab': {
        const all = g.alive().flatMap((q) => q.graveyard.filter((c) => c.kind === 'body').map((c) => ({ q, c }))).sort((a, b) => g.worth(p, b.c) - g.worth(p, a.c))[0]; if (!all) return; const { q, c } = all;
        q.graveyard.splice(q.graveyard.indexOf(c), 1); q.exile.push(c); g.graveLeft(q, [c]); g.bodies(p, 1, { ...c, cmd: false, front: undefined, p: 4, t: 4, printedColors: 4, black: true, subtypes: ['Zombie'] }, false); g.log(`${p.id} makes a 4/4 Zombie ${c.name} with ${name}.`); return;
      }
      case 'mirror': {
        const u = p.board.filter((u) => u !== x.unit && !u.card.legendary).sort((a, b) => fresh({ unit: b, card: b.card } as ObjectRef) + g.power(p, b) - fresh({ unit: a, card: a.card } as ObjectRef) - g.power(p, a))[0]; if (!u) return; const at = p.board.length, prog = u.card.prog;
        g.bodies(p, 1, { ...u.card, cmd: false, front: undefined, prog: { ...(prog ?? { triggers: [], actives: [], statics: [], spell: [], loyalty: [], keywords: [], x: 0, unread: [] }), triggers: [...(prog?.triggers ?? []), { on: 'dies', self: true, effects: [{ do: 'draw', n: 1, who: 'you' }] }] } }, false);
        const made = p.board.slice(at); for (const v of made) v.gained = (v.gained ?? []).concat('haste'); g.log(`${p.id} copies ${u.card.name} for the turn with ${name}.`); g.later(p, () => { for (const v of made) if (p.board.includes(v)) g.sacrifice(p, v, name); }); return;
      }
      case 'parley': { const k = g.alive().filter((q) => q.library[0] && q.library[0].kind !== 'land').length; g.log(`${name} reveals ${k} nonland ${k === 1 ? 'card' : 'cards'}.`); if (k) { g.mana(p, 16, k); g.gainLife(p, k); } for (const q of g.alive()) if (q.library.length > 1) g.draw(q, 1); return; }
      case 'parade': {
        const count = x.amount ?? 0; if (!count) return; const seen: { q: Player; cards: Piece[] }[] = [];
        for (const q of g.alive()) { const cards = g.mill(q, count); seen.push({ q, cards }); } g.log(`Each player mills ${count} with ${name}.`);
        for (const { q, cards } of seen) if (!p.out && !g.stopped()) g.gift(p, q, cards, name); return;
      }
      case 'mindRead': { const q = x.player; if (!q || q === p || q.out) return; const kinds = new Set(p.hand.map((c) => c.cost)).size; if (kinds < e.n) return; g.log(`${p.id} reveals ${kinds} different mana values with ${name}.`); g.beat(q, name); return; }
      case 'dig': { const q = x.player; if (!q || q.out) return; const seen: Piece[] = []; let hit: Piece | undefined; while (!hit && q.library.length) { const c = q.library.shift()!; if (c.spell) hit = c; else seen.push(c); } if (hit) { g.log(`${name} finds ${hit.name} in ${q.id}'s library.`); q.graveyard.push(hit); if (!g.gift(p, q, [hit], name, true)) { q.graveyard.splice(q.graveyard.indexOf(hit), 1); seen.push(hit); } } q.library.push(...seen.sort(() => p.rnd() - 0.5)); return; }
      case 'setLife': { const q = g.rivals(p).filter((q) => q.life > e.n).sort((a, b) => b.life - a.life)[0]; if (q) { const k = q.life - e.n; p.stats.drained += k; g.drain(q, k, name); g.log(`${q.id}'s life total becomes ${q.life} with ${name}.`); } else if (p.life < e.n) g.gainLife(p, e.n - p.life); return; }
      case 'piles': {
        const cards = p.library.splice(0, Math.min(n, 12)); if (!cards.length) return;
        // The opponent makes the better pile as poor as it can be. The pilot takes the better one.
        const value = cards.map((c) => (c.kind === 'land' ? 1.5 : Math.max(0.5, g.worth(p, c)))), all = value.reduce((a, b) => a + b, 0); let mine = 0, gap = Infinity;
        for (let bits = 0; bits < 1 << cards.length; bits++) { const v = value.reduce((k, w, i) => k + (bits & (1 << i) ? w : 0), 0); if (v * 2 >= all && v < gap) { gap = v; mine = bits; } }
        const kept = cards.filter((_, i) => mine & (1 << i)); p.hand.push(...kept); g.bury(p, cards.filter((c) => !kept.includes(c))); g.log(`${p.id} takes ${kept.length} of ${cards.length} cards in a pile with ${name}.`); return;
      }
      case 'copySelf': g.bodies(p, 1, { ...x.card, cmd: false, front: undefined }, false); g.log(`${p.id} creates a copy of ${name}.`); return;
      case 'relearn': g.relearn(p, name); return;
      case 'dawn': g.dawn(p); g.log(`${name} adds another beginning phase.`); return;
      case 'council': { const mine = 1 + ruled(p, 'extraVote'), theirs = g.rivals(p).length; g.log(`${name}: ${mine} ${mine === 1 ? 'vote' : 'votes'} for bribery, ${theirs} for evidence.`); g.treasure(p, mine, name); if (theirs) g.clue(p, theirs, name); return; }
      case 'recite': {
        const kinds: ((c: Piece) => boolean)[] = [(c) => c.kind === 'body', (c) => !!c.spell && !!c.instant, (c) => !!c.spell && !c.instant, (c) => !!c.artifact && c.kind !== 'body', (c) => !!c.enchantment && c.kind !== 'body', (c) => c.kind === 'walker'];
        let left = e.max; for (const kind of kinds.map((k) => p.graveyard.filter((c) => c.kind !== 'land' && k(c)).sort((a, b) => g.worth(p, b) - g.worth(p, a)))) { const c = kind.find((c) => c.cost <= left && c.cost > 0); if (c && !p.out && !g.stopped() && g.recite(p, c, name)) left -= c.cost; } return;
      }
      case 'oddity': { const c = p.library[0]; if (!c) return; g.log(`${p.id} reveals ${c.name} with ${name}.`); if (c.kind !== 'land' && c.cost % 2) { p.library.shift(); p.graveyard.push(c); if (g.gift(p, p, [c], name, true)) return; p.graveyard.splice(p.graveyard.indexOf(c), 1); p.library.unshift(c); } g.draw(p, 1); return; }
      case 'resize': for (const u of p.board) { const was = u.based ?? u.card; u.boost += n - was.p; u.defense += n - was.t; u.based = { p: n, t: n }; } g.log(`${p.id}'s creatures become ${n}/${n} with ${name}.`); return;
      case 'raze': { const keep = tribeFor(p); g.log(`${name} spares ${keep}.`); g.destroy(g.alive().flatMap((q) => q.board.filter((u) => !belongs(q, u.card, keep) && !g.has(u, 'indestructible')).map((u) => ({ p: q, u })))); return; }
      case 'palisade': { const keep = tribeFor(p); g.log(`${name} keeps ${keep}.`); take(p, g.objects(p, g.alive()).filter((r) => r.unit && !belongs(r.q, r.unit.card, keep)), 'bounce', x, false); return; }
      case 'court': { const k = g.isMonarch(p) ? e.more : e.n; for (const q of g.rivals(p)) { g.mill(q, k); g.log(`${q.id} mills ${k} with ${name}.`); } return; }
      case 'sap': { const r = point(p, e.on, x, true).find((r) => r.unit && r.q !== p); if (r) { r.unit!.sap = { n: e.n, by: p }; g.log(`${name} gives ${r.name} -${e.n}/-0.`); } return; }
      case 'erode': { const q = shallow(p); if (q) { g.mill(q, e.n); g.log(`${q.id} mills ${e.n} with ${name}.`); } g.draw(p, g.alive().some((q) => q.graveyard.length >= e.min) ? e.hi : e.lo); return; }
      case 'mindMill': { const q = shallow(p), k = (x.x ?? 0) * e.times; if (q) { g.mill(q, k); g.log(`${q.id} mills ${k} with ${name}.`); } return; }
      case 'breach': {
        for (const q of g.alive()) g.mill(q, e.n); g.log(`Each player mills ${e.n} with ${name}.`);
        for (const q of g.alive()) { if (p.out || g.stopped()) return; const c = q.graveyard.filter((c) => c.kind === 'body' || c.kind === 'walker').sort((a, b) => g.worth(p, b) - g.worth(p, a))[0]; if (!c) continue; q.graveyard.splice(q.graveyard.indexOf(c), 1); g.graveLeft(q, [c]); g.adopt(p, q, c); if (g.field(p, c, false)) { p.stats.recovered++; g.log(`${p.id} takes ${c.name} from ${q.id}'s graveyard.`); } else q.graveyard.push(c); }
        return;
      }
    }
  }
  /** "If its power is 2 or less": the number, whichever way round it's put. */
  const strong = (c?: Condition): { min: number } | undefined => { const k = c?.is === 'not' ? c.of : c; return k?.is === 'itsPower' ? k : undefined; };
  const ODD = new Set<string>(['forfeit', 'rejoin', 'inspect', 'levy', 'exodus', 'quash', 'season', 'tether', 'haul', 'charge', 'lest', 'purge', 'echoes', 'ante', 'skip', 'launch', 'donate', 'debt', 'finale', 'pinch', 'sever', 'outfit', 'strap', 'refit', 'decree', 'fortune', 'namesakes', 'trade', 'lifeSwap', 'smite', 'refill', 'tolls', 'spare', 'encore', 'levelLife', 'sweepUnder', 'phase', 'bare', 'annexAll', 'lend', 'vigil', 'amends', 'rally', 'homecoming', 'doom', 'fell', 'pact', 'litter', 'glean', 'stasis', 'alike', 'pair', 'saddle', 'jace', 'graft', 'champion', 'tribute', 'recruit', 'kinship', 'suspect', 'aging', 'haunt', 'airbend', 'parley2', 'raze', 'charm', 'offering', 'rearm', 'revel', 'churn', 'windfall', 'muster', 'disturb', 'hush', 'role', 'lots', 'tax', 'pledge', 'reflect', 'volley', 'topple', 'reap', 'humble', 'spurn', 'exhume', 'spread', 'focus', 'reroll', 'die', 'path', 'embers', 'rack', 'bidding', 'cultivate', 'skate', 'ransack', 'extract', 'manifest', 'idle', 'coins', 'delay', 'wide', 'mirrorLand', 'gadget', 'borrow', 'peek', 'coin', 'clash', 'after', 'swap', 'selfHurt', 'ice', 'pin', 'aim', 'shelterFrom', 'brace', 'away', 'rebase', 'skew', 'unkey', 'stun', 'recycle', 'nameType', 'energy', 'reshuffle', 'prep', 'earthbend', 'namesake', 'rob', 'wake', 'fend', 'circle', 'never', 'venture', 'initiative', 'blight', 'scald', 'attachMade', 'likeness', 'unearth', 'build', 'rev', 'twin', 'plunder', 'hide', 'unhide', 'freebie', 'cheat', 'apiece', 'iterate', 'shed', 'recall', 'imprint', 'wane', 'spark', 'myriad', 'spoil', 'quest', 'mimic', 'scour', 'thirst', 'razed', 'predation', 'halve', 'nameKind', 'sink', 'arrive', 'revive', 'gale']);
  const said = (refs: ObjectRef[]) => (refs.length > 3 ? `${refs.length} creatures` : refs.map((r) => r.name).join(', '));
  /** The rest of what cards do, one short piece each. */
  function odd(p: Player, e: Extra, x: Context, n: number, name: string) {
    switch (e.do) {
      case 'gadget': for (const q of people(p, e.who, x, false)) if (n) g.gadget(q, Math.min(n, 50), e.card, !!e.tapped, name); return;
      case 'borrow': { const refs = point(p, e.on, x, true).filter((r) => r.unit && r.q !== p), one = typeof e.on === 'object' && 'target' in e.on; for (const r of refs) if (r.q.board.includes(r.unit!) && (!one || g.ward(p, r.q, x.card, r.unit!))) { const from = r.q; g.borrow(p, r); if (!p.board.includes(r.unit!)) continue; r.unit!.gained = (r.unit!.gained ?? []).concat(e.keys); r.unit!.boost += e.p ?? 0; x.that = r.unit; x.player = from; } if (refs.length) g.log(`${p.id} takes ${said(refs)} until end of turn with ${name}.`); return; }
      case 'peek': {
        const seen: Piece[] = [], taken: { c: Piece; to: 'hand' | 'field'; tapped?: boolean }[] = [];
        if (e.until) { const t = e.take[0], want = amount(p, t.n, x); while (p.library.length && taken.length < want) { const c = p.library.shift()!; if (suits(sized(t.filter, x, p), c, p, x.card)) taken.push({ c, to: t.to, tapped: t.tapped }); else seen.push(c); } }
        else {
          seen.push(...p.library.splice(0, n)); for (const t of e.take) { const want = amount(p, t.n, x); for (let i = 0; i < want; i++) { const c = seen.filter((c) => suits(sized(t.filter, x, p), c, p, x.card) && !(t.to === 'field' && c.spell)).sort((a, b) => g.worth(p, b) - g.worth(p, a))[0]; if (!c) break; seen.splice(seen.indexOf(c), 1); taken.push({ c, to: t.to, tapped: t.tapped }); } }
        }
        if (e.rest === 'grave') g.bury(p, seen); else if (e.rest === 'bottom') p.library.push(...seen.sort(() => p.rnd() - 0.5)); else if (e.rest === 'top') p.library.unshift(...seen); else if (e.rest === 'hand') p.hand.push(...seen); else { p.library.push(...seen); g.shuffle(p); }
        g.log(`${p.id} ${e.mill ? 'mills' : 'sees'} ${seen.length + taken.length} with ${name} and takes ${taken.map((t) => t.c.name).join(', ') || (e.rest === 'hand' ? 'the rest' : 'nothing')}.`); x.piece = taken[0]?.c ?? seen[0]; const at = p.board.length;
        for (const t of taken) if (t.to === 'hand' || p.out || !g.field(p, t.c, !!t.tapped)) p.hand.push(t.c); x.made = p.board.slice(at).filter((u) => taken.some((t) => t.c === u.card)); x.amount = taken.length; return;
      }
      case 'coin': { const won = luck(p); g.log(`${p.id} ${won ? 'wins' : 'loses'} the flip for ${name}.`); if (won) fire('flipped', { p }); run(p, won ? e.won : e.lost, x); return; }
      case 'coins': { let won = 0; if (e.n === 'until') while (won < 12 && luck(p)) won++; else for (let i = 0; i < e.n; i++) if (luck(p)) won++; g.log(`${p.id} wins ${won} ${won === 1 ? 'flip' : 'flips'} for ${name}.`); for (let i = 0; i < won && !p.out && !g.stopped(); i++) { fire('flipped', { p }); run(p, e.each, x); } return; }
      case 'role': { const bad = e.card.name === 'Cursed Role'; for (const r of e.on === 'that' && !x.that && x.made?.length ? x.made.map((unit) => ({ unit, q: p })) : point(p, e.on, x, bad)) if (r.unit && r.q.board.includes(r.unit)) g.role(p, r.q, r.unit, e.card); return; }
      case 'lots': { const k = p.graveyard.filter((c) => c !== x.card && !c.phantom && suits(e.filter, c, p, x.card)), c = k[Math.floor(p.rnd() * k.length)]; if (!c) return; g.log(`${name} picks ${c.name} out of ${p.id}’s graveyard.`); p.graveyard.splice(p.graveyard.indexOf(c), 1); if (e.to === 'hand') p.hand.push(c); else if (e.to === 'either' && c.kind !== 'body') p.hand.push(c); else if (!g.field(p, c, false)) p.graveyard.push(c); g.graveLeft(p, [c]); return; }
      case 'tax': for (const q of e.all ? g.alive() : g.rivals(p)) { const k = (e.grave ? q.graveyard.filter((c) => suits(e.filter, c, q)).length : tally(q, e.filter, x.card)) * e.times; if (k > 0 && !q.out && !g.stopped()) { g.log(`${q.id} loses ${k} life to ${name}.`); g.drain(q, k, name); } } return;
      case 'disturb': g.flip(p, x.card, false, true, false); return;
      case 'hush': g.hush(); return;
      case 'namesakes': { const r = point(p, e.on, x, true)[0]; if (!r?.card) return; const name2 = r.card.name; take(p, g.objects(p, g.alive()).filter((o) => o.card?.name === name2), e.how, x, false); return; }
      case 'trade': { const t = trade(p, x, !!e.self); if (!t) return; if (!g.ward(p, t.b.q, x.card, t.b.unit!)) return; const q = t.b.q; g.steal(p, t.b); g.steal(q, t.a); g.log(`${p.id} trades ${t.a.name} for ${q.id}’s ${t.b.name} with ${name}.`); return; }
      case 'lifeSwap': { const q = g.rivals(p).sort((a, b) => b.life - a.life)[0]; if (!q || q.life <= p.life) return; const a = p.life, b = q.life; g.log(`${p.id} and ${q.id} trade life totals with ${name}.`); g.gainLife(p, b - a); g.drain(q, b - a, name); return; }
      case 'smite': for (const q of people(p, e.who, x)) if (q !== p) g.beat(q, name); return;
      case 'refill': for (const q of g.alive()) if (worthy(q) < e.n - 1 && q.library.length > e.n + 3 && !g.stopped()) { g.toss(q, 99); g.draw(q, e.n); g.log(`${q.id} takes ${e.n} new cards with ${name}.`); } return;
      case 'echoes': { const r = point(p, e.on, x, e.t < 0, (t) => (t.card ? g.objects(p, g.alive()).filter((o) => o.unit && o.card?.name === t.card!.name).reduce((k, o) => k + ((o.q === p) === (e.t < 0) ? -1 : 1) * (1 + g.power(o.q, o.unit!)), 0) : -9))[0]; if (!r?.unit) return; const all = g.alive().flatMap((q) => q.board.filter((u) => u.card.name === r.unit!.card.name)); for (const u of all) if (e.hit) { hurt(p, u.controller ?? p, u, e.hit, x); } else { u.boost += e.p; u.defense += e.t; } g.log(e.hit ? `${name} deals ${e.hit} damage to ${all.length} × ${r.name}.` : `${name} gives ${e.p >= 0 ? '+' : ''}${e.p}/${e.t >= 0 ? '+' : ''}${e.t} to ${all.length} × ${r.name}.`); g.casualties(); return; }
      case 'ante': { const has = g.objects(p, [p]).some((r) => r.card !== x.card && matches({ ...e.filter, who: undefined, other: undefined }, r, p, x)); if (has) run(p, [{ do: 'edict', filter: e.filter, n: 1, who: 'you' }], x); else { g.log(`${p.id} has nothing to give ${name}.`); run(p, e.or, x); } return; }
      case 'skip': for (const q of e.who === 'that' && !x.player ? people(p, 'opp', x) : people(p, e.who, x)) { g.skip(q, e.what); g.log(`${q.id} skips their next ${e.what === 'untap' ? 'untap step' : e.what === 'turn' ? 'turn' : 'combat phase'}.`); } return;
      case 'launch': { const all = e.self ? p.artifacts.filter((c) => c === x.card) : p.artifacts.filter((c) => c.prog?.crew && !c.proxy).sort((a, b) => b.p - a.p).slice(0, e.all ? 99 : 1); for (const c of all) g.launch(p, c); return; }
      case 'donate': { const r = given2(p, e, x); if (!r) return; const q = g.rivals(p).sort((a, b) => a.board.length - b.board.length)[0]; if (!q) return; g.steal(q, r); g.log(`${q.id} gains control of ${r.name} from ${p.id} with ${name}.`); return; }
      case 'debt': { const due = () => g.soon(p, () => { if (p.out) return; if (!p.turn) { due(); return; } const o = { card: x.card }; if (g.canPay(p, e.cost, o) && g.pay(p, e.cost, o)) g.log(`${p.id} pays for ${name}.`); else { g.log(`${p.id} can’t pay for ${name}.`); g.beat(p, name); } }); due(); return; }
      case 'finale': g.again(p, 'turn'); g.later(p, () => { const over = () => g.soon(p, () => { if (p.out) return; if (!p.turn) { over(); return; } g.later(p, () => { if (!p.out) g.beat(p, name); }); }); over(); }); return;
      case 'pinch': { let short = 0; for (const q of g.rivals(p)) { const k = g.discard(q, 1); if (k) g.log(`${q.id} discards a card for ${name}.`); else { short++; if (e.lose) { p.stats.drained += e.lose; g.drain(q, e.lose, name); g.log(`${q.id} can’t discard and loses ${e.lose} life.`); } } } if (e.then.length) for (let i = 0; i < short; i++) run(p, e.then, x); return; }
      case 'sever': { const { n: k } = severed(p, e); if (e.how === 'power') { const all = g.alive().flatMap((q) => q.board.filter((u) => g.power(q, u) >= k).map((u) => ({ p: q, u }))); g.log(`${p.id} chooses ${k} for ${name}.`); g.destroy(all); g.casualties(); } else { g.log(`${p.id} chooses ${k} for ${name}.`); if (k) run(p, [{ do: 'edict', filter: { types: ['creature'] }, n: k, who: 'each' }], x); } return; }
      case 'forfeit': for (const q of people(p, e.who, x)) { const all = q.hand.slice().sort((a, b) => g.worth(q, a) - g.worth(q, b)).slice(0, e.n); for (const c of all) { q.hand.splice(q.hand.indexOf(c), 1); q.exile.push(c); } if (all.length) g.log(`${q.id} exiles ${all.length} ${all.length === 1 ? 'card' : 'cards'} from hand for ${name}.`); } return;
      case 'rejoin': { const i = p.graveyard.indexOf(x.card); if (i < 0) return; p.graveyard.splice(i, 1); p.library.push(x.card); g.graveLeft(p, [x.card]); g.shuffle(p); g.log(`${name} is shuffled back into ${p.id}’s library.`); return; }
      case 'inspect': { const count = (q: Player) => q.hand.filter((c) => fits({ types: ['card'], colors: e.filter.colors }, c, q) || fits({ types: ['card'], subs: e.filter.types }, c, q)).length, q = g.rivals(p).sort((a, b) => count(b) - count(a))[0]; if (q) { g.log(`${q.id} reveals their hand to ${name}.`); g.draw(p, count(q)); } return; }
      case 'levy': { const on = (e.then[0] as { on?: On }).on, r = on && pick(p, on, x, true)[0]; if (r && r.q !== p && g.tax(r.q, e.tax)) { g.log(`${r.q.id} pays ${e.tax} for ${name}.`); return; } run(p, e.then, x); return; }
      case 'exodus': for (const q of g.alive()) { const got = q.graveyard.filter((c) => suits(e.filter, c, q, x.card) && !(e.to === 'field' && (c.spell || c.proxy))); if (!got.length) continue; for (const c of got) { q.graveyard.splice(q.graveyard.indexOf(c), 1); if (e.to === 'hand' || !g.field(q, c, false)) q.hand.push(c); } g.graveLeft(q, got); g.log(`${q.id} returns ${got.length} ${got.length === 1 ? 'card' : 'cards'} with ${name}.`); } return;
      case 'quash': { const c = x.piece, q = x.player; if (!c || !q) return; if (e.tax && g.tax(q, e.tax)) { g.log(`${q.id} pays ${e.tax} for ${name}.`); return; } g.quash(c, name); return; }
      case 'season': { let left = e.points; for (let i = 0; i < e.points; i++) { const m = e.modes.filter((m) => m.cost <= left).map((m) => ({ m, v: total(m.then, p, x) / m.cost })).sort((a, b) => b.v - a.v)[0]; if (!m || m.v <= 0) break; left -= m.m.cost; run(p, m.m.then, x); if (p.out || g.stopped()) return; } return; }
      case 'tether': { const bad = e.keys.some((k) => /can't|stuck/.test(k)); for (const r of point(p, e.on, x, bad)) if (r.unit && !(bad && e.on === 'that' && r.unit === x.unit)) { (r.unit.lent ??= []).push({ prog: { triggers: [], actives: [], statics: [{ self: true, keys: e.keys }], spell: [], loyalty: [], keywords: [], x: 0, unread: [] }, ever: true, by: x.card }); x.that = r.unit; g.log(`${name} holds on to ${r.name}.`); } return; }
      case 'haul': { let left = amount(p, e.sum, x); const v = (c: Piece) => (e.by === 'p' ? Math.max(0, c.p) : c.cost), got: Piece[] = []; for (const c of p.graveyard.filter((c) => c !== x.card && suits(e.filter, c, p, x.card) && !c.proxy).sort((a, b) => g.worth(p, b) - g.worth(p, a))) { if (v(c) > left || got.length >= (e.most ?? 99)) continue; left -= v(c); got.push(c); } for (const c of got) { p.graveyard.splice(p.graveyard.indexOf(c), 1); p.stats.recovered++; if (e.to === 'hand') p.hand.push(c); else if (!g.field(p, c, false)) p.hand.push(c); } if (got.length) { g.graveLeft(p, got); x.made = p.board.filter((u) => got.includes(u.card)); g.log(`${p.id} returns ${got.map((c) => c.name).join(', ')} with ${name}.`); } return; }
      case 'charge': if (x.made?.length) g.join(p, x.made.filter((u) => p.board.includes(u))); return;
      case 'lest': { const o = { card: x.card, unit: x.unit }, price = (e.cost.discard ?? 0) * 2 + (e.cost.sac ? 2 : 0) + e.cost.mana * 0.6 + (e.cost.lift ? 2 : 0) + (e.cost.life ?? 0) * 0.4; if (total(e.or, p, x) < -price && g.canPay(p, e.cost, o) && g.pay(p, e.cost, o)) { g.log(`${p.id} pays for ${name}.`); return; } run(p, e.or, x); return; }
      case 'purge': { x.took = []; const from = e.who === 'all' ? g.alive() : e.who === 'you' ? [p] : e.who === 'opps' ? g.rivals(p) : g.rivals(p).sort((a, b) => b.graveyard.filter((c) => suits(e.filter, c, b, x.card)).length - a.graveyard.filter((c) => suits(e.filter, c, a, x.card)).length).slice(0, 1); for (const q of from) { const gone = q.graveyard.filter((c) => suits(e.filter, c, q, x.card)); if (!gone.length) continue; for (const c of gone) q.graveyard.splice(q.graveyard.indexOf(c), 1); q.exile.push(...gone); g.graveLeft(q, gone); x.took.push(...gone.map((card) => ({ q, card }))); g.log(`${name} exiles ${gone.length} ${gone.length === 1 ? 'card' : 'cards'} from ${q.id}’s graveyard.`); } return; }
      case 'outfit': { const u = e.to === 'that' ? x.that : e.to === 'best' ? p.board.filter((u) => g.ready(p, u) && !g.has(u, 'defender')).sort((a, b) => g.power(p, b) - g.power(p, a))[0] : x.host ?? x.unit ?? x.that; if (e.one) { if (!u || !p.board.includes(u)) return; const size2 = (c: Piece) => (c.kit?.power ?? 0) * 2 + (c.kit?.toughness ?? 0) + c.cost, free = p.loose.filter((c) => c.kind === 'equipment').sort((a, b) => size2(b) - size2(a))[0]; if (free) { g.arm(p, free, undefined, u); return; } const from = p.board.filter((b) => b !== u && b.equipment.length && (!g.ready(p, b) || g.power(p, b) < g.power(p, u))).sort((a, b) => size2(b.equipment[0]) - size2(a.equipment[0]))[0], c = from?.equipment.find((c) => c.kind === 'equipment'); if (from && c && !g.protectedFrom(u, c)) { from.equipment.splice(from.equipment.indexOf(c), 1); u.equipment.push(c); g.log(`${c.name} moves to ${u.card.name}.`); g.casualties(); } return; } if (u && p.board.includes(u)) for (const c of p.loose.slice()) if (p.loose.includes(c) && c.kind === 'equipment') g.arm(p, c, undefined, u); return; }
      case 'strap': { const to = strapped(p, e, x); if (!to) return; const c = x.card, from = hostOf(p, c), aura = c.kind === 'aura'; if (from) { const pile = aura ? from.auras : from.equipment; pile.splice(pile.indexOf(c), 1); if (aura && c.hexer !== undefined) { p.hexes--; c.hexer = undefined; } } else { const i = p.loose.indexOf(c); if (i < 0) return; p.loose.splice(i, 1); } (aura ? to.auras : to.equipment).push(c); if (aura && to.controller !== p) { c.hexer = p.index; p.hexes++; } g.log(`${name} moves to ${to.card.name}.`); g.casualties(); return; }
      case 'refit': { const u = x.unit, to = refitted(p, x); if (!u || !to || !p.board.includes(u)) return; if (u.plus > 0) tallies.set(u.card, u.plus); p.board.splice(p.board.indexOf(u), 1); p.loose.push(...u.equipment.splice(0)); for (const c of u.auras.splice(0)) p.graveyard.push(c); to.equipment.push(u.card); g.log(`${name} attaches to ${to.card.name}.`); g.casualties(); return; }
      case 'decree': { const card: Piece = { ...x.card, kind: 'emblem', cmd: false, front: undefined, phantom: true, prog: e.prog }; p.emblems.push(card); const end = () => { const i = p.emblems.indexOf(card); if (i >= 0) p.emblems.splice(i, 1); }; if (e.next) { const tick = () => g.soon(p, () => { if (p.turn || p.out) end(); else tick(); }); tick(); } else g.later(p, end); g.log(`What ${name} says holds until ${e.next ? `${p.id}’s next turn` : 'the end of the turn'}.`); return; }
      case 'fortune': run(p, e.modes[Math.floor(p.rnd() * e.modes.length)], x); return;
      case 'tolls': for (const r of (x.took ?? []).slice()) if (!p.out && !g.stopped() && (!r.card || fits(e.filter, r.card, r.q, x.card)) && !(e.filter.token === false && !r.card)) run(p, e.then, { card: x.card, unit: x.unit }); return;
      case 'spare': { const lost = g.alive().flatMap((q) => q.board.slice().sort((a, b) => g.power(q, b) + b.card.cost - g.power(q, a) - a.card.cost).slice(e.n).map((u) => ({ q, u }))); g.log(`${name} leaves everybody ${e.n === 1 ? 'one creature' : `${e.n} creatures`}.`); if (e.how === 'destroy') g.destroy(lost.map(({ q, u }) => ({ p: q, u })).filter(({ u }) => !g.has(u, 'indestructible'))); else for (const { q, u } of lost) if (q.board.includes(u) && !g.stopped()) g.sacrifice(q, u, name); return; }
      case 'encore': for (let i = 0; i < Math.min(n, 30) && !p.out && !g.stopped(); i++) run(p, e.then, x); return;
      case 'levelLife': { const all = g.alive(), min = Math.min(...all.map((q) => q.life)); g.log(`${name} changes everybody’s life total.`); for (const q of all) { const k = (e.to === 'lowest' ? min : e.to === 'highest' ? Math.max(...all.map((o) => o.life)) : q.board.length) - q.life; if (k < 0) g.drain(q, -k, name); else if (k > 0) g.gainLife(q, k); } return; }
      case 'sweepUnder': { const refs = point(p, e.on, x, true).filter((r) => r.unit); for (const r of refs) { if (r.q !== p && typeof e.on === 'object' && 'target' in e.on && !g.ward(p, r.q, x.card, r.unit!)) continue; const card = r.unit!.card.front ?? r.unit!.card, away = r.unit!.token || card.cmd; g.remove(r.q, r.unit!, away ? 'exile' : 'hand'); if (away) continue; const o = g.all.find((q) => q.hand.includes(card)); if (o) { o.hand.splice(o.hand.indexOf(card), 1); o.library.push(card); } } if (refs.length) g.log(`${name} puts ${said(refs)} on the bottom of the library.`); g.casualties(); return; }
      case 'phase': { const refs = point(p, e.on, x, !mild(e.on, p, x)).filter((r) => r.unit); for (const r of refs) g.phase(r.q, r.unit!); if (refs.length) g.log(`${said(refs)} ${refs.length > 1 ? 'phase' : 'phases'} out with ${name}.`); return; }
      case 'bare': for (const r of point(p, e.on, x, true)) if (r.unit) { r.unit.plus = 0; r.unit.marks = r.unit.marks?.filter((k) => k === 'suspected' || k === 'menace' || k === "can't block"); } g.casualties(); return;
      case 'annexAll': { const refs = pick(p, { every: e.filter }, x, true).filter((r) => r.q !== p); for (const r of refs) g.steal(p, r); if (refs.length) g.log(`${p.id} takes ${said(refs)} with ${name}.`); return; }
      case 'lend': { const refs = point(p, e.on, x, false, (r) => (r.unit && g.ready(p, r.unit) ? g.power(p, r.unit) + 1 : 0)); for (const r of refs) if (r.unit) { (r.unit.lent ??= []).push({ prog: e.prog, ever: !!e.ever }); x.that = r.unit; } if (refs.length) g.log(`${name} gives ${refs.length > 3 ? `${refs.length} creatures` : said(refs)} an ability${e.ever ? '' : ' for the turn'}.`); return; }
      case 'vigil': { const v = vigils.get(p), o = { card: x.card, unit: x.unit }; if (v?.turn === turn) v.all.push({ o, triggers: e.triggers }); else vigils.set(p, { turn, all: [{ o, triggers: e.triggers }] }); return; }
      case 'amends': for (const { q } of (x.took ?? []).slice()) if (!q.out && !g.stopped()) run(q, e.then, { card: x.card }); return;
      case 'rally': { const all = p.board.filter((u) => !u.tapped && u !== x.unit && !u.attacking && fits(e.filter, u.card, p, x.card)); for (const u of all) { u.tapped = true; fire('tapped', { p, unit: u }); } if (!all.length) return; g.log(`${p.id} taps ${all.length} for ${name}.`); const was = x.x; x.x = all.length; run(p, e.then, x); x.x = was; return; }
      case 'homecoming': for (const q of g.alive()) for (const u of q.board.slice()) { const o = g.owner(q, u); if (o !== q && !o.out && !u.token) { g.steal(o, { q, unit: u, card: u.card, name: u.card.name, score: 0 }); g.log(`${o.id} gets ${u.card.name} back.`); } } return;
      case 'doom': { const all = g.objects(p, g.alive()).filter((r) => r.unit), keep = new Set(all.filter((r) => r.q === p).sort((a, b) => b.score - a.score).slice(0, e.n)); take(p, all.filter((r) => !keep.has(r)), 'destroy', x, false); return; }
      case 'fell': { const k = felled(p); if (k) take(p, k.refs, 'destroy', x, false); return; }
      case 'pact': { const names = new Set<string>(); let best = -1, top = -1, n = 0; for (; n < Math.min(p.library.length, 14); n++) { const c = p.library[n]; if (names.has(c.name)) break; names.add(c.name); const v = g.worth(p, c); if (v > top) { top = v; best = n; } } if (best < 0) return; const gone = p.library.splice(0, best + 1), c = gone.pop()!; p.exile.push(...gone); p.hand.push(c); g.log(`${p.id} exiles ${gone.length} cards and takes ${c.name} with ${name}.`); return; }
      case 'litter': { const all = p.board.filter((u) => u.token && p.did.arrived.includes(u.card)).slice(0, 40); for (const u of all) g.bodies(p, 1, { ...u.card, cmd: false }, false); return; }
      case 'glean': { const c = (x.milled ?? p.graveyard.slice(-e.n)).filter((c) => p.graveyard.includes(c) && suits(e.filter, c, p, x.card)).sort((a, b) => g.worth(p, b) - g.worth(p, a)); for (const k of c.slice(0, e.take ?? 1)) { p.graveyard.splice(p.graveyard.indexOf(k), 1); g.graveLeft(p, [k]); p.hand.push(k); g.log(`${p.id} takes ${k.name} with ${name}.`); } return; }
      case 'stasis': g.still(p); g.log(`${p.id}’s life total can’t change this turn.`); return;
      case 'alike': { run(p, e.then, x); const a = g.active(); if (a !== p && a !== prey.get(x.card) && !a.out && !g.stopped()) run(a, e.then, { ...x, unit: undefined }); return; }
      case 'pair': { const u = x.unit, that = x.that && x.that !== u ? x.that : undefined; if (!u || !p.board.includes(u) || mateOf(p, u.card)) return; const v = that ? (mateOf(p, that.card) || !p.board.includes(that) ? undefined : that) : p.board.filter((b) => b !== u && !mateOf(p, b.card)).sort((a, b) => Number(!!b.card.cmd) - Number(!!a.card.cmd) || g.power(p, b) - g.power(p, a))[0]; if (!v) return; mates.set(u.card, v); mates.set(v.card, u); g.log(`${name} pairs up with ${v.card.name}.`); return; }
      case 'saddle': if (x.unit) { x.unit.saddled = true; g.log(`${name} is saddled.`); } return;
      case 'jace': { if (n < 1) return; const w = p.walkers.find((w) => w.card.phantom && w.card.name === 'Jace'); if (w) w.loyalty += n; else g.field(p, { ...e.card, loyalty: n }, false); g.log(`${name} empowers Jace by ${n}.`); return; }
      case 'graft': { const u = x.unit, v = x.that; if (!u || !v || u === v || u.plus < 2 || v.plus > 0 || !p.board.includes(u) || !p.board.includes(v)) return; u.plus--; g.counters(p, v, 1); g.log(`${name} gives ${v.card.name} a +1/+1 counter.`); return; }
      case 'champion': { const r = pick(p, { target: e.filter, upTo: 99 }, x, false).filter((r) => r.unit && !r.unit.token && !r.card?.cmd).sort((a, b) => a.score - b.score)[0] ?? pick(p, { target: e.filter, upTo: 1 }, x, false)[0]; if (!r?.unit) { const o = [...own(p)].find((o) => o.unit === x.unit && o.card === x.card); if (o) g.leave(p, o); return; } const gone = take(p, [r], 'exile', x, false); if (gone.length) g.keep(p, x.card, gone); g.log(`${name} champions ${r.name}.`); return; }
      case 'tribute': { const foe = strongest(p); if (!foe || !x.unit) return; if (total(e.then, p, x) > e.n * 1.4) { g.counters(p, x.unit, e.n); g.log(`${foe.id} pays tribute: ${name} gets ${e.n} +1/+1 counters.`); } else { g.log(`${foe.id} pays no tribute to ${name}.`); run(p, e.then, x); } return; }
      case 'recruit': { g.draw(p, 1); if (p.out || !p.hand.length) return; g.toss(p, 1); const c = p.graveyard[p.graveyard.length - 1]; g.log(`${p.id} recruits with ${name}.`); if (c && c.kind !== 'land') g.bodies(p, 1, { ...creatureToken('Soldier', 1, ''), subtypes: ['Human', 'Soldier'], printedColors: 1, white: true }, false); return; }
      case 'kinship': { const c = p.library[0]; if (!c || !x.card.subtypes.some((s) => belongs(p, c, s))) return; g.log(`${p.id} reveals ${c.name}, kin to ${name}.`); run(p, e.then, x); return; }
      case 'suspect': for (const r of point(p, e.on, x, true)) if (r.unit && !r.unit.marks?.includes('suspected')) { r.unit.marks = (r.unit.marks ?? []).concat('suspected', 'menace', "can't block"); x.that = r.unit; g.log(`${name} suspects ${r.name}.`); } return;
      case 'aging': { const age = (ages.get(x.card) ?? 0) + 1, v = total(e.then, p, x), ref = g.objects(p, [p]).find((r) => (x.unit ? r.unit === x.unit : r.card === x.card)); if (!ref) return; ages.set(x.card, age); if (p.library.length > age + 6 && (v > 0 || age <= 4)) { for (let i = 0; i < age && !p.out && !g.stopped(); i++) run(p, e.then, x); return; } ages.delete(x.card); g.giveUp(p, ref, 'its upkeep'); return; }
      case 'haunt': { const r = pick(p, { target: { types: ['creature'] }, upTo: 99 }, x, true).filter((r) => r.unit && r.q !== p).sort((a, b) => g.tough(a.q, a.unit!) - g.tough(b.q, b.unit!))[0]; if (!r?.unit) return; const i = p.graveyard.indexOf(x.card); if (i >= 0) { p.graveyard.splice(i, 1); p.exile.push(x.card); g.graveLeft(p, [x.card]); } else if (!x.card.spell) return; (r.unit.ghosts ??= []).push({ p, card: x.card, then: e.then }); g.log(`${name} haunts ${r.name}.`); return; }
      case 'airbend': { const own = typeof e.on === 'object' && 'target' in e.on && e.on.target.who === 'you', gone = take(p, point(p, e.on, x, !own, own ? fresh : undefined), 'exile', x, !own); for (const { owner, card } of gone) if (owner.exile.includes(card) && !card.cmd) { windborne.set(card, 2); g.permit(owner, card, 99); } return; }
      case 'parley2': { const seen = g.alive().map((q) => q.library[0]).filter(Boolean), lands = seen.filter((c) => c.kind === 'land').length, a = e.land ? lands : seen.length - lands; g.log(`${name} reveals ${seen.map((c) => c.name).join(', ')}.`); for (let i = 0; i < a && !p.out && !g.stopped(); i++) run(p, e.then, x); if (e.other) for (let i = 0; i < seen.length - lands; i++) run(p, e.other, x); for (const q of g.alive()) if (q.library.length > 1) g.draw(q, 1); return; }
      case 'revel': for (let all = e.all ? 60 : 1; all > 0 && g.alive().some((q) => q.graveyard.some((c) => c.kind === 'body' && !c.phantom)); all--) for (const q of g.alive()) { if (g.stopped()) return; const c = q.graveyard.filter((c) => c.kind === 'body').sort((a, b) => g.worth(q, b) - g.worth(q, a))[0]; if (!c) continue; q.graveyard.splice(q.graveyard.indexOf(c), 1); g.log(`${name} brings back ${q.id}’s ${c.name}.`); if (!g.field(q, c, false)) q.graveyard.push(c); g.graveLeft(q, [c]); } return;
      case 'churn': for (const q of people(p, e.who, x)) { const k = q.hand.length; if (!k || q.out) continue; q.library.push(...q.hand.splice(0)); g.log(`${q.id} trades ${k} ${k === 1 ? 'card' : 'cards'} in for new ones with ${name}.`); g.draw(q, k); } return;
      case 'windfall': { const all = g.alive(), most = Math.max(...all.map((q) => q.hand.length)); g.log(`Everybody trades in their hand for ${most} cards with ${name}.`); for (const q of all) g.toss(q, 99); for (const q of all) if (!q.out && !g.stopped()) g.draw(q, most); return; }
      case 'charm': { const r = point(p, e.on, x, true).find((r) => r.unit && r.q !== p); if (r && g.ward(p, r.q, x.card, r.unit!)) { g.bind(p, r, x.card); x.that = r.unit; g.log(`${p.id} takes ${r.name} from ${r.q.id} for as long as ${name} is there.`); } return; }
      case 'offering': { const { give } = offered(p, e, x); if (!give.length) return; for (const r of give) g.giveUp(p, r, name); const was = x.x; x.x = give.length; run(p, e.then, x); x.x = was; return; }
      case 'rearm': { const r = swap(p); if (!r) return; if (r.from) { r.from.equipment.splice(r.from.equipment.indexOf(r.card), 1); p.loose.push(r.card); } g.arm(p, r.card, undefined, r.to); return; }
      case 'muster': { const c = p.command[0]; if (!c) return; p.command.splice(0, 1); g.log(`${p.id} casts ${c.name} for nothing with ${name}.`); g.free(p, p, c); return; }
      case 'pledge': { const w = p.walkers.filter((w) => (e.self ? w.card === x.card : !e.rest || w.card !== x.card)).sort((a, b) => b.card.cost - a.card.cost).slice(0, e.one ? 1 : undefined); for (const k of w) k.loyalty += e.n; if (w.length) g.log(`${name} adds loyalty to ${w.length === 1 ? w[0].card.name : `${w.length} planeswalkers`}.`); return; }
      case 'reflect': for (const q of g.rivals(p)) { const k = q.did.drained; if (k > 0 && !q.out && !g.stopped()) { p.stats.drained += k; g.log(`${q.id} loses another ${k} life to ${name}.`); g.drain(q, k, name); } } return;
      case 'topple': for (const q of g.rivals(p)) { const u = q.board.slice().sort((a, b) => g.power(q, b) - g.power(q, a) || a.card.cost - b.card.cost)[0]; if (u && !g.stopped()) g.sacrifice(q, u, name); } return;
      case 'reap': for (const q of g.rivals(p)) { const c = q.graveyard.filter((c) => c.kind === 'body' && !c.proxy).sort((a, b) => g.worth(p, b) - g.worth(p, a))[0]; if (!c || p.out || g.stopped()) continue; q.graveyard.splice(q.graveyard.indexOf(c), 1); g.graveLeft(q, [c]); g.adopt(p, q, c); p.stats.recovered++; if (!g.field(p, c, !!e.tapped)) q.graveyard.push(c); else g.log(`${p.id} takes ${c.name} from ${q.id}'s graveyard.`); } return;
      case 'humble': { const gone = g.alive().map((q) => ({ q, units: spared(q, e.n) })); g.log(`${name} leaves everybody ${e.n} power.`); for (const { q, units } of gone) for (const u of units) if (q.board.includes(u) && !g.stopped()) g.sacrifice(q, u, name); return; }
      case 'spurn': { const keep = tribeFor(p); g.log(`${name} spares ${keep}.`); for (const q of g.alive()) for (const u of q.board) if (!belongs(q, u.card, keep)) { u.boost -= e.n; u.defense -= e.n; } g.casualties(); return; }
      case 'volley': { const h = volley(p, n, e, x); g.log(`${name} deals ${n} damage to ${[...h.bodies.map((r) => r.name), ...h.faces.map((q) => q.id)].join(', ') || 'nothing'}.`); for (const r of h.bodies) if (g.ward(p, r.q, x.card, r.unit!)) hurt(p, r.q, r.unit!, n, x); for (const q of h.faces) if (!q.out && !g.stopped()) step(p, { do: 'damage', n, to: 'that' }, { ...x, player: q }); g.casualties(); return; }
      case 'exhume': for (const q of g.rivals(p)) for (const c of q.graveyard.filter((c) => c.kind === 'body' && !c.proxy)) { if (p.out || g.stopped()) return; q.graveyard.splice(q.graveyard.indexOf(c), 1); g.graveLeft(q, [c]); g.adopt(p, q, c); p.stats.recovered++; if (!g.field(p, c, false)) q.graveyard.push(c); else g.log(`${p.id} takes ${c.name} from ${q.id}'s graveyard.`); } return;
      case 'spread': { const plan = split(p, n, e, x); g.log(`${name} splits ${n} damage${plan.hits.length ? ` between ${said(plan.hits.map((h) => h.r))}` : ''}${plan.face ? `${plan.hits.length ? ' and' : ' on'} ${weakest(p).id}` : ''}.`); for (const h of plan.hits) if (h.r.q === p || g.ward(p, h.r.q, x.card, h.r.unit!)) hurt(p, h.r.q, h.r.unit!, h.n, x); if (plan.face) { const q = weakest(p); step(p, { do: 'damage', n: plan.face, to: 'that' }, { ...x, player: q }); } g.casualties(); return; }
      case 'focus': { const q = g.rivals(p).map((q) => ({ q, v: total(e.then, p, { ...x, side: q }) })).sort((a, b) => b.v - a.v)[0]?.q; if (!q) return; const was = x.side; x.side = q; run(p, e.then, x); x.side = was; return; }
      case 'reroll': { const gone = dregs(p, x.card).slice(0, e.n); for (const c of gone) p.hand.splice(p.hand.indexOf(c), 1); if (gone.length) { g.bury(p, gone); g.log(`${p.id} discards ${gone.map((c) => c.name).slice(0, 4).join(', ')} to ${name}.`); for (const c of gone) fire('discard', { p, piece: c }); } const k = Math.min(gone.length + e.plus, Math.max(0, p.library.length - 1)); if (k) g.draw(p, k); return; }
      case 'die': { let roll = 0; for (let i = 0; i < e.dice; i++) roll = Math.max(roll, 1 + Math.floor(p.rnd() * e.sides)); g.log(`${p.id} rolls ${roll} with ${name}.`); fire('rolled', { p, amount: roll }); if (e.then) { const was = x.x; x.x = roll; run(p, e.then, x); x.x = was; } else { const t = e.table!.find((t) => roll >= t.lo && roll <= t.hi); if (t) run(p, t.e, x); } return; }
      case 'path': { const paths = x.card.prog?.paths; if (!paths) return; const best = paths.map((k) => ({ k, v: k.prog.statics.length * 2.5 + k.prog.actives.length * 2 + k.prog.triggers.reduce((n, t) => n + total(t.effects, p, x), 0) })).sort((a, b) => b.v - a.v)[0].k; x.card.first ??= x.card.prog; x.card.prog = best.prog; kept.delete(p); g.log(`${p.id} chooses ${best.name} for ${name}.`); return; }
      case 'embers': {
        const cards = p.library.splice(0, e.n); if (!cards.length) return; p.exile.push(...cards); g.log(`${name} exiles ${cards.map((c) => c.name).join(' and ')}.`); let missed = 0;
        for (const c of cards) if (e.miss && (c.kind === 'land' || c.cost > p.sources.filter((s) => !s.spent).length || !p.turn)) missed++; else g.permit(p, c);
        if (missed && e.miss) run(p, e.miss, x); if (e.land && cards.some((c) => c.kind === 'land')) run(p, e.land, x); if (e.spell && cards.some((c) => c.kind !== 'land')) run(p, e.spell, x); return;
      }
      case 'rack': { const back = spare(p, x.card); if (!back.length) return; for (const c of back) p.hand.splice(p.hand.indexOf(c), 1); p.hand.push(...p.library.splice(0, back.length)); p.library.unshift(...back.sort((a, b) => g.worth(p, b) - g.worth(p, a))); g.log(`${p.id} trades ${back.length} ${back.length === 1 ? 'card' : 'cards'} from hand for the top of the library with ${name}.`); return; }
      case 'bidding': { const all = table(p).map((q) => ({ q, cards: raised(q) })); for (const { q, cards } of all) { for (const c of cards) { if (q.out || g.stopped() || !q.graveyard.includes(c)) continue; q.graveyard.splice(q.graveyard.indexOf(c), 1); g.graveLeft(q, [c]); q.stats.recovered++; if (!g.field(q, c, false)) q.graveyard.push(c); } if (cards.length) g.log(`${q.id} returns ${cards.length} creatures with ${name}.`); } return; }
      case 'cultivate': { let k = 0; for (; k < 30; k++) { const c = p.hand.find((c) => c.kind === 'land'); if (!c || p.out || g.stopped() || p.library.length < 4) break; p.hand.splice(p.hand.indexOf(c), 1); if (!g.field(p, c, true)) { p.hand.push(c); break; } g.draw(p, 1); } if (k) g.log(`${p.id} puts ${k} ${k === 1 ? 'land' : 'lands'} onto the battlefield with ${name}.`); return; }
      case 'skate': { let k = 0; for (const u of p.board) if (u.plus > 0) { k++; g.counters(p, u, u.plus); } for (const w of p.walkers) if (w.loyalty > 0) { k++; w.loyalty *= 2; } for (const { card } of own(p)) if (tallied(card) > 0) { k++; tallies.set(card, tallied(card) * 2); } g.log(`${name} doubles the counters on ${k} ${k === 1 ? 'permanent' : 'permanents'}.`); return; }
      case 'ransack': { const r = plunderable(p, e, x)[0]; if (!r) return; const { q, c } = r; if (q !== p) x.guilty = true; g.log(`${p.id} casts ${c.name} from ${q === p ? 'the graveyard' : `${q.id}'s graveyard`} with ${name}.`); q.graveyard.splice(q.graveyard.indexOf(c), 1); g.graveLeft(q, [c]); if (q !== p) g.adopt(p, q, c); p.exile.push(c); if (c.spell) vanishing.add(c); if (e.free) g.free(p, p, c); else { if (q !== p) c.needs = c.needs.map(() => 63); g.permit(p, c); } return; }
      case 'extract': {
        const q = e.who === 'controller' ? x.player : people(p, e.who, x, false)[0]; if (!q || q.out) return; let same: string | undefined, want: Piece[] = [], fromHand = 0;
        if (e.like === 'that') same = x.piece?.name; else if (e.like) { const pool = (e.like === 'grave' ? q.graveyard : [...q.hand, ...q.library]).filter((c) => !c.basic && suits(e.filter, c, q)).sort((a, b) => b.cost - a.cost || (a.name < b.name ? -1 : 1)); same = pool[0]?.name; }
        if (e.like) { if (!same) return; for (const pile of [q.graveyard, q.hand, q.library]) for (const c of pile.filter((c) => c.name === same)) { pile.splice(pile.indexOf(c), 1); if (pile === q.hand) fromHand++; if (pile === q.graveyard) g.graveLeft(q, [c]); want.push(c); } }
        else { want = q.library.filter((c) => suits(sized(e.filter, x, p), c, q, x.card)).sort((a, b) => g.worth(q, b) - g.worth(q, a) || (a.name < b.name ? -1 : 1)).slice(0, Math.max(0, n)); for (const c of want) q.library.splice(q.library.indexOf(c), 1); }
        q.exile.push(...want); g.shuffle(q); g.log(`${name} exiles ${want.slice(0, 4).map((c) => c.name).join(', ') || 'nothing'}${want.length > 4 ? ` and ${want.length - 4} more` : ''} from ${q.id}'s ${e.like ? 'cards' : 'library'}.`); if (e.draws && fromHand) g.draw(q, fromHand); return;
      }
      case 'manifest': { const q = e.who === 'you' ? p : x.player; if (!q || q.out) return; x.made = []; for (let i = 0; i < Math.min(n, 12); i++) { const seen = q.library.splice(0, e.dread ? 2 : 1); if (!seen.length) break; const c = seen.slice().sort((a, b) => Number(b.kind === 'body') - Number(a.kind === 'body') || b.cost - a.cost)[0]; const u = g.faceDown(q, c); if (seen.length > 1) g.bury(q, seen.filter((s) => s !== c)); if (u) x.made.push(u); } g.log(`${q.id} puts ${n === 1 ? 'a card' : `${n} cards`} onto the battlefield face down with ${name}.`); return; }
      case 'idle': { const u = x.unit; if (!u) return; const worthIt = total(e.then, p, x), face = g.power(p, u); if (worthIt <= face * 0.7 || (weakest(p) && weakest(p).life <= face)) return; u.idle = true; g.log(`${name} deals no combat damage this turn.`); run(p, e.then, x); return; }
      case 'delay': {
        const c = x.card, tick = (k: number) => g.soon(p, () => { if (p.out) return; if (!p.turn) { tick(k); return; } if (!p.exile.includes(c)) return; if (k > 1) { g.log(`${c.name} has ${k - 1} time ${k === 2 ? 'counter' : 'counters'} left.`); tick(k - 1); return; } g.log(`The last time counter comes off ${c.name}.`); g.free(p, p, c); const u = p.board.find((u) => u.card === c); if (u) u.gained = (u.gained ?? []).concat('haste'); });
        g.log(`${c.name} waits in exile with ${e.n} time counters.`); tick(e.n); return;
      }
      case 'wide': { const mine = p.graveyard.filter((c) => c !== x.card && !c.phantom && suits(sized(e.filter, x, p), c, p, x.card)); for (const c of mine) p.graveyard.splice(p.graveyard.indexOf(c), 1); p.library.push(...mine); run(p, e.then, x); const back = mine.filter((c) => p.library.includes(c)); for (const c of back) p.library.splice(p.library.indexOf(c), 1); p.graveyard.push(...back); const gone = mine.filter((c) => !back.includes(c)); if (gone.length) g.graveLeft(p, gone); return; }
      case 'mirrorLand': { const c = bestLand(p, x.card); if (c) { g.mirrorLand(p, x.card, c); g.log(`${name} becomes a copy of ${c.name}.`); } return; }
      case 'clash': { const q = g.rivals(p).filter((q) => q.library.length)[0], a = p.library[0], b = q?.library[0]; if (!a || !b) return; const won = a.cost > b.cost; g.log(`${p.id} clashes with ${q.id}: ${a.name} against ${b.name}.`); if (a.kind === 'land' ? p.lands > 5 : a.cost > p.lands + 2) { p.library.shift(); p.library.push(a); } if (won) run(p, e.then, x); return; }
      case 'after': g.afterCombat(p, () => run(p, e.then, x)); return;
      case 'swap': for (const r of point(p, e.on, x, true, (t) => (t.unit && g.power(t.q, t.unit) <= 0 ? 50 : 0))) if (r.unit) { const a = g.power(r.q, r.unit), b = g.tough(r.q, r.unit); r.unit.boost += b - a; r.unit.defense += a - b; g.log(`${name} switches ${r.name}'s power and toughness.`); } g.casualties(); return;
      case 'selfHurt': { const refs = point(p, e.on, x, true).filter((r) => r.unit); for (const r of refs) hurt(p, r.q, r.unit!, g.power(r.q, r.unit!), x); if (refs.length) g.log(`${name} turns the power of ${said(refs)} on themselves.`); g.casualties(); return; }
      case 'ice': for (const r of point(p, e.on, x, true)) if (r.unit) { r.unit.iced = true; x.that = r.unit; } else { const s = r.q.sources.find((s) => s.card === r.card); if (s) g.sleep(s.card); } return;
      case 'stun': for (const r of point(p, e.on, x, true)) if (r.unit) { r.unit.stuns = (r.unit.stuns ?? 0) + n; x.that = r.unit; g.log(`${name} puts ${n === 1 ? 'a stun counter' : `${n} stun counters`} on ${r.name}.`); } return;
      case 'pin': for (const r of point(p, e.on, x, true)) if (r.unit) { r.unit.pinned = p; g.log(`${name} detains ${r.name}.`); } return;
      case 'aim': { const r = point(p, e.on, x, aimsHarm(e.on))[0]; x.that = r?.unit; x.player = r?.q ?? x.player; x.piece = r?.card; return; }
      case 'shelterFrom': for (const r of point(p, e.on, x, false, (t) => (t.unit && g.ready(p, t.unit) ? g.power(p, t.unit) + 1 : 0))) if (r.unit) { const count = (bit: number) => g.rivals(p).reduce((k, q) => k + q.board.filter((b) => !b.tapped && ((b.card.printedColors ?? 0) & bit)).length, 0), bit = [1, 2, 4, 8, 16].sort((a, b) => count(b) - count(a))[0]; r.unit.immunity = (r.unit.immunity ?? 0) | bit; g.log(`${name} gives ${r.name} protection from ${['white', 'blue', 'black', 'red', 'green'][Math.log2(bit)]}.`); } return;
      case 'brace': for (const r of point(p, e.on, x, false)) if (r.unit) r.unit.braced = true; return;
      case 'away': { const mine = pick(p, e.on, x, false, (t) => fresh(t))[0], own = e.on === 'self' || (mine && fresh(mine) > 0), refs = own ? point(p, e.on, x, false, (t) => fresh(t)) : point(p, e.on, x, true); const gone = take(p, refs, 'exile', x, e.on !== 'self' && !own); if (gone.length) g.later(p, () => { for (const { owner, card } of gone) { const pile = [owner, p].find((q) => q.exile.includes(card)); if (!pile || owner.out) continue; pile.exile.splice(pile.exile.indexOf(card), 1); g.log(`${card.name} returns.`); if (!g.field(owner, card, false)) owner.exile.push(card); else if (e.plus) { const u = owner.board.find((u) => u.card === card); if (u) g.counters(owner, u, e.plus); } } }); return; }
      case 'rebase': { const refs = point(p, e.on, x, false, (t) => (t.unit && g.ready(p, t.unit) ? e.p - g.power(p, t.unit) : -9)).filter((r) => r.unit); for (const r of refs) { const u = r.unit!, was = u.based ?? u.card; u.boost += e.p - was.p; u.defense += e.t - was.t; u.based = { p: e.p, t: e.t }; x.that = u; } if (refs.length) g.log(`${name} makes ${said(refs)} ${e.p}/${e.t} this turn.`); g.casualties(); return; }
      case 'skew': { const kill = e.t < 0 && pick(p, e.on, x, true).some((r) => r.unit && r.q !== p && g.tough(r.q, r.unit) - r.unit.damage <= -e.t); for (const r of point(p, e.on, x, kill, (t) => (t.unit ? (kill ? Number(g.tough(t.q, t.unit) - t.unit.damage <= -e.t) * 50 : Number(g.ready(p, t.unit)) * 5) : 0))) if (r.unit) { r.unit.boost += e.p; r.unit.defense += e.t; if (e.keys.length) r.unit.gained = (r.unit.gained ?? []).concat(e.keys); x.that = r.unit; g.log(`${name} gives ${r.name} ${e.p < 0 ? '−' : '+'}${Math.abs(e.p)}/${e.t < 0 ? '−' : '+'}${Math.abs(e.t)} this turn.`); } g.casualties(); return; }
      case 'unkey': for (const r of point(p, e.on, x, true)) if (r.unit) { r.unit.lost = (r.unit.lost ?? []).concat(e.keys); x.that = r.unit; } return;
      case 'recycle': { if (!p.graveyard.length) return; const back = p.graveyard.slice().sort((a, b) => g.worth(p, b) - g.worth(p, a)).slice(0, e.n ?? 999); for (const c of back) p.graveyard.splice(p.graveyard.indexOf(c), 1); p.library.push(...back); if (!e.n) g.shuffle(p); g.graveLeft(p, back); g.log(`${p.id} puts ${back.length === 1 ? back[0].name : `${back.length} cards`} from the graveyard back with ${name}.`); return; }
      case 'nameType': { const t = tribeFor(p); p.chosen.set(x.card, t); g.log(`${p.id} names ${t} for ${name}.`); return; }
      case 'build': {
        if (e.how === 'harness') { tallies.set(x.card, 1); g.log(`${p.id} harnesses ${name}.`); return; }
        if (e.how === 'solve') { tallies.set(x.card, 1); g.log(`${p.id} solves ${name}.`); return; }
        if (e.how === 'level') { tallies.set(x.card, tallied(x.card) + 1); g.log(`${name} reaches level ${tallied(x.card)}.`); return; }
        const u = crews(p, x.card); if (!u) return; const k = g.power(p, u); u.tapped = true; tallies.set(x.card, tallied(x.card) + k); g.log(`${u.card.name} charges ${name}, which has ${tallied(x.card)} counters.`); fire('tapped', { p, unit: u }); return;
      }
      case 'twin': if (e.next) p.did.echo++; return;
      case 'plunder': { const q = x.player; if (!q || q === p) return; const all = g.objects(p, [q]).filter((r) => matches({ ...e.filter, who: 'opp' }, r, p, x)); for (const r of all) g.steal(p, r); if (all.length) g.log(`${p.id} takes ${all.length > 3 ? `${all.length} permanents` : all.map((r) => r.name).join(', ')} from ${q.id} with ${name}.`); return; }
      case 'hide': { const top = p.library.splice(0, e.n); if (!top.length) return; const best = top.slice().sort((a, b) => (b.kind === 'land' ? 0 : b.proxy ? 0.5 : b.cost) - (a.kind === 'land' ? 0 : a.proxy ? 0.5 : a.cost))[0]; p.library.push(...top.filter((c) => c !== best)); p.exile.push(best); stash.set(x.card, best); g.log(`${p.id} hides a card with ${name}.`); return; }
      case 'unhide': { const c = stash.get(x.card); if (!c || !p.exile.includes(c)) return; stash.delete(x.card); g.log(`${p.id} plays ${c.name}, hidden by ${name}.`); if (c.kind === 'land') g.permit(p, c); else g.free(p, p, c); return; }
      case 'freebie': { const c = p.hand.filter((c) => c.kind !== 'land' && !c.proxy && suits(e.filter, c, p, x.card)).sort((a, b) => g.worth(p, b) - g.worth(p, a))[0]; if (!c) return; p.hand.splice(p.hand.indexOf(c), 1); p.exile.push(c); g.free(p, p, c); if (p.exile.includes(c) && !p.out) { p.exile.splice(p.exile.indexOf(c), 1); p.hand.push(c); } return; }
      case 'cheat': { const refs = point(p, e.on, x, false).filter((r) => r.unit); for (const r of refs) { r.unit!.reborn = true; r.unit!.comeback = { why: name, plus: e.plus, tapped: e.tapped, gold: e.gold }; x.that = r.unit; } if (refs.length) g.log(`${refs.length > 3 ? `${refs.length} creatures` : refs.map((r) => r.name).join(', ')} will return if they die this turn.`); return; }
      case 'apiece': for (const q of g.rivals(p)) if (!p.out && !q.out) run(p, [{ do: e.how, on: { target: e.filter, upTo: 1, optional: true }, ...(e.how === 'borrow' ? { keys: [] } : e.how === 'copy' ? { n: 1, plain: false } : {}) } as Effect], { ...x, side: q }); return;
      case 'iterate': { const top = p.library.splice(0, 3).sort((a, b) => g.worth(p, b) - g.worth(p, a)); if (!top.length) return; const cheap = top.filter((c, i) => i > 0 && !c.proxy).sort((a, b) => Number(b.kind === 'land' && !p.did.landfell) - Number(a.kind === 'land' && !p.did.landfell) || a.cost - b.cost)[0] ?? top[1]; p.hand.push(top[0]); g.log(`${p.id} puts ${top[0].name === cheap?.name ? 'a card' : 'one card'} in hand with ${name}${cheap ? ` and exiles ${cheap.name}, which it may play this turn` : ''}.`); p.library.push(...top.filter((c) => c !== top[0] && c !== cheap)); if (cheap) { p.exile.push(cheap); g.permit(p, cheap, 0); } return; }
      case 'shed': { const c = p.hand.filter((c) => suits(e.filter, c, p, x.card)).sort((a, b) => g.worth(p, a) - g.worth(p, b))[0]; if (c && (p.hand.length <= e.n || g.worth(p, c) < 5)) { p.hand.splice(p.hand.indexOf(c), 1); g.bury(p, [c]); g.log(`${p.id} discards ${c.name}.`); fire('discard', { p, piece: c }); } else if (p.hand.length) { const k = Math.min(p.hand.length, e.n); g.discard(p, k); g.log(`${p.id} discards ${k} ${k === 1 ? 'card' : 'cards'}.`); } return; }
      case 'recall': { const c = e.from === 'imprint' ? stash.get(x.card) : p.graveyard.filter((c) => c !== x.card && c.spell && !c.proxy && c.kind !== 'counter' && !meta(c)).sort((a, b) => (b.kind === 'text' ? total(b.prog!.spell, p, { card: b }) : b.cost) - (a.kind === 'text' ? total(a.prog!.spell, p, { card: a }) : a.cost))[0]; if (c) g.recite(p, c, name); return; }
      case 'imprint': { const c = p.hand.filter((c) => suits(e.filter, c, p, x.card) && !c.proxy && c.kind !== 'counter' && !meta(c)).sort((a, b) => (b.kind === 'text' ? total(b.prog!.spell, p, { card: b }) : 1) - (a.kind === 'text' ? total(a.prog!.spell, p, { card: a }) : 1))[0]; if (!c) return; p.hand.splice(p.hand.indexOf(c), 1); p.exile.push(c); stash.set(x.card, c); g.log(`${p.id} exiles ${c.name} under ${name}.`); return; }
      case 'wane': { const left = tallied(x.card); if (e.fade ? !left : left <= 1) { if (!e.fade) tallies.set(x.card, 0); const r = g.objects(p, [p]).find((r) => (x.unit ? r.unit === x.unit : r.card === x.card)); if (r) g.giveUp(p, r, e.fade ? 'fading' : 'vanishing'); } else tallies.set(x.card, left - 1); return; }
      case 'spark': g.log(`${name} adds ${e.n} red mana for this combat.`); return;
      case 'myriad': { const u = e.on === 'self' ? x.unit : x.that, foes = g.rivals(p).filter((q) => q !== x.player); if (!u || !foes.length) return; const made: Unit[] = []; for (const q of foes) { const at = p.board.length; g.bodies(p, 1, { ...(u.card.front ?? u.card), front: undefined, cmd: false }, true); const more = p.board.slice(at); made.push(...more); g.scatter(q, more); } g.log(`${p.id} creates ${made.length} attacking ${made.length === 1 ? 'copy' : 'copies'} of ${u.card.name}.`); g.afterCombat(p, () => { for (const v of made) if (p.board.includes(v)) g.remove(p, v, 'exile'); }); return; }
      case 'spoil': return;
      case 'gale': { const c = x.piece, k = Math.min(20, n); if (!c?.spell || k < 1) return; for (let i = 0; i < k; i++) g.echo(c); g.log(`${name} copies ${c.name}${k > 1 ? ` ${k} times` : ''}.`); return; }
      case 'revive': { const c = x.that?.card.front ?? x.that?.card ?? x.piece; if (!c || x.that?.token) return; const owner = g.all.find((q) => q.graveyard.includes(c)) ?? g.all.find((q) => q.exile.includes(c)); if (!owner) return; if (owner.graveyard.includes(c)) { owner.graveyard.splice(owner.graveyard.indexOf(c), 1); g.graveLeft(owner, [c]); } else owner.exile.splice(owner.exile.indexOf(c), 1); p.stats.recovered++; g.log(`${p.id} returns ${c.name} with ${name}.`); if (e.to === 'hand') { owner.hand.push(c); return; } g.adopt(p, owner, c); const at = p.board.length; if (!g.field(p, c, !!e.tapped)) owner.hand.push(c); x.made = p.board.slice(at).filter((u) => u.card === c); if (e.plus) for (const u of x.made) g.counters(p, u, e.plus); return; }
      case 'mimic': { const r = models(p, e.on, x)[0]; if (!r?.card || copyable(p, r) < 0) return; const at = p.board.length, base = r.unit ? r.unit.card.front ?? r.unit.card : r.card; if (r.unit) g.bodies(p, 1, { ...base, front: undefined, masked: undefined, cmd: false }, false); else g.field(p, { ...base, phantom: true, cmd: false }, false); x.made = p.board.slice(at); g.log(`${p.id} copies ${base.name} with ${name}.`); return; }
      case 'scour': { const all = g.rivals(p).concat(p).flatMap((q) => q.graveyard.map((c) => ({ q, c }))).filter(({ q, c }) => q !== p || !c.prog?.flashback).sort((a, b) => Number(suits(e.filter, b.c, b.q)) - Number(suits(e.filter, a.c, a.q)) || Number(b.q !== p) - Number(a.q !== p) || b.c.cost - a.c.cost)[0]; if (!all) return; all.q.graveyard.splice(all.q.graveyard.indexOf(all.c), 1); all.q.exile.push(all.c); g.graveLeft(all.q, [all.c]); if (all.q !== p) x.guilty = true; g.log(`${name} exiles ${all.c.name} from ${all.q.id}’s graveyard.`); if (suits(e.filter, all.c, all.q)) run(p, e.then, x); return; }
      case 'thirst': { let k = Math.min(x.amount ?? 0, Math.max(0, p.library.length - 3)); while (k > 0 && !g.canPay(p, { needs: [], mana: k }, { card: x.card, unit: x.unit })) k--; if (k > 0 && g.pay(p, { needs: [], mana: k }, { card: x.card, unit: x.unit })) { g.log(`${p.id} pays ${k} with ${name}.`); g.draw(p, k); } return; }
      case 'razed': for (const q of g.rivals(p)) { const kept = new Set<string>(), all = g.objects(p, [q]).sort((a, b) => b.score - a.score), gone: ObjectRef[] = []; for (const r of all) { const t = r.unit ? 'creature' : r.card?.kind === 'land' ? 'land' : r.card?.kind === 'walker' ? 'walker' : r.card?.enchantment ? 'enchantment' : 'artifact'; if (kept.has(t)) gone.push(r); else kept.add(t); } for (const r of gone) if (!q.out) { if (r.unit) { if (q.board.includes(r.unit)) g.sacrifice(q, r.unit, name); } else g.giveUp(q, r, name); } g.log(`${q.id} sacrifices ${gone.length} permanents to ${name}.`); } return;
      case 'predation': { const foes = g.rivals(p).flatMap((q) => q.board.map((u) => ({ q, u }))).sort((a, b) => g.power(b.q, b.u) - g.power(a.q, a.u)).slice(0, 60), at = p.board.length; g.bodies(p, foes.length, { ...creatureToken('Beast', 4, ''), subtypes: ['Phyrexian', 'Beast'], printedColors: 16 }, false); const made = p.board.slice(at); g.log(`${p.id} creates ${made.length} Beasts, which fight with ${name}.`); foes.forEach(({ q, u }, i) => { const b = made[i]; if (!b || !q.board.includes(u)) return; const n = g.power(q, u); u.damage += g.power(p, b); b.damage += n; if (g.has(u, 'deathtouch') && n) b.fatal = true; }); g.casualties(); return; }
      case 'halve': { const r = point(p, { target: { types: ['creature'] }, upTo: 1 }, x, true)[0]; if (!r?.unit) return; const u = r.unit, q = r.q, base = u.card.front ?? u.card, pw = Math.ceil(g.power(q, u) / 2), tf = Math.ceil(g.tough(q, u) / 2); take(p, [r], 'destroy', x, true); if (!q.board.includes(u) && !q.out) { g.bodies(q, 2, { ...base, front: undefined, cmd: false, p: pw, t: Math.max(1, tf) }, false); g.log(`${q.id} creates two halves of ${base.name}.`); } return; }
      case 'nameKind': { const all = p.library.concat(p.hand).filter((c) => c.kind !== 'land'), count = (t: string) => all.filter((c) => fits({ types: [t] }, c, p)).length, best = ['creature', 'artifact', 'enchantment', 'instant', 'sorcery'].sort((a, b) => count(b) - count(a))[0]; kinds.set(x.card, best); kept.delete(p); g.log(`${p.id} chooses ${best} for ${name}.`); return; }
      case 'sink': for (const q of g.all) { const i = q.graveyard.indexOf(x.card); if (i >= 0) { q.graveyard.splice(i, 1); q.library.push(x.card); g.log(`${name} goes to the bottom of the library.`); } } return;
      case 'arrive': { for (const zone of [p.exile, p.command]) { const i = zone.indexOf(x.card); if (i >= 0) zone.splice(i, 1); } if (g.field(p, x.card, false)) g.log(`${p.id} puts ${name} onto the battlefield.`); else p.hand.push(x.card); return; }
      case 'quest': {
        const q = e.who ? people(p, e.who, x, false)[0] : p; if (!q || (e.by !== 'grave' && !q.library.length)) return; const taken: { c: Piece; t: Take | { to: Place; tapped?: boolean } }[] = [], names = new Set<string>(); let left = e.total ?? Infinity;
        const near = (c: Piece, how: Take['kin']) => { const to = how === 'gone' ? x.gone?.card : how === 'self' ? x.card : how === 'that' ? x.that?.card ?? x.piece : undefined; return how === 'mine' ? p.board.some((u) => u.card.subtypes.some((s) => belongs(p, c, s))) : !!to && to.subtypes.some((s) => belongs(p, c, s)); };
        const fit = (t: Take, c: Piece) => (suits(sized(t.filter, x, p), c, p, x.card) || (!!t.alt && suits(t.alt, c, p, x.card))) && (!t.kin || near(c, t.kin)) && !(t.to === 'field' && c.spell) && !(t.to === 'cast' && (c.kind === 'land' || c.proxy)) && c.cost <= left && !(e.apart && names.has(c.name));
        const value = (t: Take, c: Piece) => (t.to === 'grave' ? (c.kind === 'body' ? c.p + c.t : 0) : q !== p && t.to === 'field' ? c.cost + c.p / 2 : g.worth(p, c)) - (e.total !== undefined ? c.cost * 0.4 : 0);
        let seen: Piece[] = [];
        if (e.by === 'grave') { seen = p.graveyard.filter((c) => c !== x.card && !c.phantom); const t = e.take[0], want = Math.min(20, amount(p, t.n, x)); for (let i = 0; i < want; i++) { const c = seen.filter((c) => fit(t, c)).sort((a, b) => value(t, b) - value(t, a))[0]; if (!c) break; seen.splice(seen.indexOf(c), 1); names.add(c.name); left -= c.cost; taken.push({ c, t }); } for (const { c } of taken) p.graveyard.splice(p.graveyard.indexOf(c), 1); g.graveLeft(p, taken.map((r) => r.c)); p.stats.recovered += taken.length; }
        else if (e.by === 'until') { const t = e.take[0], want = Math.min(20, amount(p, t.n, x)); while (q.library.length && taken.length < want) { const c = q.library.shift()!; if (fit(t, c)) taken.push({ c, t }); else seen.push(c); } }
        else {
          seen = e.by === 'top' ? q.library.splice(0, amount(p, e.n ?? 0, x)) : q.library.splice(0);
          const grab = (t: Take) => { const want = Math.min(20, amount(p, t.n, x)); for (let i = 0; i < want; i++) { const c = seen.filter((c) => fit(t, c)).sort((a, b) => value(t, b) - value(t, a) || (e.by === 'search' ? a.name.localeCompare(b.name, 'en') : 0))[0]; if (!c) break; seen.splice(seen.indexOf(c), 1); names.add(c.name); left -= c.cost; taken.push({ c, t }); } };
          for (const t of e.take) grab(t); if (e.or && !taken.length) grab(e.or); if (e.by === 'search') p.stats.searched += taken.length;
        }
        if (e.by === 'grave') { /* they stay where they are */ } else if (e.rest === 'bottom') q.library.push(...seen.sort(() => p.rnd() - 0.5)); else if (e.rest === 'grave') g.bury(q, seen); else if (e.rest === 'exile') q.exile.push(...seen); else q.library.unshift(...seen); if (e.rest === 'shuffle') g.shuffle(q);
        const bin = e.foe ? taken.sort((a, b) => g.worth(p, b.c) - g.worth(p, a.c)).splice(0, Math.min(e.foe, taken.length)) : [];
        if (e.split) taken.sort((a, b) => (e.split!.to === 'field' ? 1 : -1) * (g.worth(p, a.c) - g.worth(p, b.c))).slice(0, e.split.keep).forEach((r) => { r.t = { to: e.split!.to, tapped: e.split!.tapped }; });
        g.log(`${p.id} ${e.by === 'search' ? 'finds' : 'takes'} ${taken.map((r) => r.c.name).join(', ') || 'nothing'} with ${name}${q === p ? '' : `, from ${q.id}`}.`); if (bin.length) { g.bury(p, bin.map((r) => r.c)); g.log(`An opponent sends ${bin.map((r) => r.c.name).join(', ')} to the graveyard.`); }
        x.last = x.piece = taken[0]?.c ?? seen[0]; x.amount = taken.length; const at = p.board.length;
        for (const { c, t } of taken) {
          if (p.out) { q.library.push(c); continue; }
          if (t.to === 'hand') p.hand.push(c); else if (t.to === 'grave') g.bury(q, [c]); else if (t.to === 'top') q.library.unshift(c);
          else if (t.to === 'field') { if (q !== p) g.adopt(p, q, c); if (!g.field(p, c, !!t.tapped || !!(t as Take).attacking)) p.hand.push(c); }
          else { q.exile.push(c); if (t.to === 'cast') { if (e.under === undefined || c.cost <= e.under) g.free(p, q, c); if (e.keep && q === p) { if (q.exile.includes(c)) { q.exile.splice(q.exile.indexOf(c), 1); q.hand.push(c); } continue; } if (e.rest === 'exile') continue; if (q.exile.includes(c) && q === p) { q.exile.splice(q.exile.indexOf(c), 1); q.library.push(c); } } else if (q === p) g.permit(p, c, (t as Take).long ? 99 : (t as Take).next ? 1 : 0); else { g.adopt(p, q, c); c.needs = c.needs.map(() => 63); q.exile.splice(q.exile.indexOf(c), 1); p.exile.push(c); g.permit(p, c, (t as Take).long ? 99 : (t as Take).next ? 1 : 0); } }
        }
        x.made = p.board.slice(at).filter((u) => taken.some((r) => r.c === u.card)); for (const r of taken) { const t = r.t as Take, u = x.made.find((u) => u.card === r.c); if (u && t.plus) g.counters(p, u, t.plus); } const rush = x.made.filter((u) => taken.some((r) => r.c === u.card && (r.t as Take).attacking)); if (rush.length) g.join(p, rush); return;
      }
      case 'rev': if (p.speed && p.speed < 4) { p.speed++; g.log(`${p.id}'s speed goes up to ${p.speed}.`); } return;
      case 'energy': if (n) { p.energy += n; g.log(`${p.id} gets ${n} energy with ${name}, ${p.energy} now.`); } return;
      case 'reshuffle': g.shuffle(p); return;
      case 'prep': { const on = x.unit ?? x.card, had = done.get(on); if (had) for (const a of x.card.prog?.actives ?? []) if (a.spell) had.delete(a); return; }
      case 'earthbend': g.earthbend(p, n, name); return;
      case 'namesake': { const found = p.library.filter((c) => c.name === x.card.name).slice(0, e.n); for (const c of found) p.library.splice(p.library.indexOf(c), 1); p.hand.push(...found); p.stats.searched += found.length; g.shuffle(p); g.log(`${p.id} finds ${found.length} more ${name}.`); return; }
      case 'rob': for (const q of people(p, e.who, x, false)) {
        const cards = q.library.splice(0, n); if (!cards.length) continue; p.exile.push(...cards); for (const c of cards) if (q !== p) g.adopt(p, q, c); g.log(`${p.id} exiles ${cards.map((c) => c.name).slice(0, 4).join(', ')} from the top of ${q === p ? 'the library' : `${q.id}'s library`} with ${name}.`);
        for (const c of cards) { if (p.out || g.stopped()) return; if (e.spells && c.kind === 'land') continue; if (e.free && c.kind !== 'land') { g.free(p, p, c); if (p.exile.includes(c)) g.permit(p, c, 0); } else { if (q !== p) c.needs = c.needs.map(() => 63); g.permit(p, c, e.until === 'ever' ? 99 : e.until === 'next' ? 1 : 0); } }
      } return;
      case 'wake': { const u = x.unit; if (!u || !p.board.includes(u)) return; const was = u.based ?? u.card; u.boost += e.p - was.p; u.defense += e.t - was.t; u.based = { p: e.p, t: e.t }; u.gained = (u.gained ?? []).concat(e.keys); g.log(`${name} becomes ${e.p}/${e.t} this turn.`); return; }
      case 'venture': g.venture(p, !!e.under); return; case 'initiative': g.seize(p); return;
      case 'blight': if (e.who === 'opps') { for (const q of g.rivals(p)) { const u = q.board.slice().sort((a, b) => Number(g.tough(q, b) > n) - Number(g.tough(q, a) > n) || g.power(q, a) - g.power(q, b))[0]; if (u) { u.plus -= n; g.log(`${q.id} blights ${u.card.name} by ${n}.`); fire('withered', { p: q, unit: u, piece: u.card, amount: n }); } } g.casualties(); return; } { const u = p.board.slice().sort((a, b) => Number(g.tough(p, b) > n) - Number(g.tough(p, a) > n) || g.power(p, a) - g.power(p, b))[0]; if (u) { u.plus -= n; g.log(`${p.id} blights ${u.card.name} by ${n}.`); g.casualties(); } return; }
      case 'fend': case 'circle': case 'never': return;
      case 'likeness': { const base = x.card.front ?? x.card, card = { ...base, cmd: false, front: undefined, ...(e.small ? { p: 1, t: 1 } : e.size ? { p: e.size, t: e.size, black: true, printedColors: 4 } : {}) }; const at = p.board.length; g.bodies(p, e.brief ? g.rivals(p).length : 1, card, false); const made = p.board.slice(at); g.log(`${p.id} creates a copy of ${name}.`); if (e.brief) { for (const u of made) u.gained = (u.gained ?? []).concat('haste', 'must attack'); g.later(p, () => { for (const u of made) if (p.board.includes(u)) g.sacrifice(p, u, name); }); } return; }
      case 'unearth': { const i = p.graveyard.indexOf(x.card); if (i < 0) return; p.graveyard.splice(i, 1); g.graveLeft(p, [x.card]); g.log(`${p.id} unearths ${name}.`); if (!g.field(p, x.card, false)) { p.graveyard.push(x.card); return; } const u = p.board.find((u) => u.card === x.card); if (u) { u.gained = (u.gained ?? []).concat('haste'); u.doomed = true; } g.later(p, () => { const r = g.objects(p, [p]).find((r) => r.card === x.card); if (r) take(p, [r], 'exile', x, false); }); return; }
      case 'attachMade': g.arm(p, x.card, undefined, x.made?.find((u) => p.board.includes(u)) ?? (x.that && p.board.includes(x.that) ? x.that : undefined)); return;
      case 'scald': for (const q of g.alive()) for (const r of g.objects(p, [q]).filter((r) => r.card?.kind === 'walker')) { const w = q.walkers.find((w) => w.card === r.card); if (!w) continue; w.loyalty -= n; if (w.loyalty <= 0) { w.loyalty = 0; r.take?.('graveyard'); } } return;
    }
  }
  function step(p: Player, e: Effect, x: Context) {
    const name = x.card.name, n = 'n' in e ? Math.max(e.do === 'counters' || e.do === 'tally' ? -99 : 0, Math.min(400, amount(p, e.n as Amount, x))) : 1;
    if (RARE.has(e.do)) return rare(p, e, x, n, name); if (ODD.has(e.do)) return odd(p, e as Extra, x, n, name);
    switch (e.do) {
      case 'draw': for (const q of people(p, e.who, x, false)) { const k = q === p ? Math.min(n, q.library.length > 1 ? q.library.length - 1 : n) : n; if (k) { g.log(`${q.id} draws ${k} with ${name}.`); g.draw(q, k); } } return;
      case 'gain': for (const q of people(p, e.who, x)) if (n) { g.gainLife(q, n); g.log(`${q.id} gains ${n} life with ${name}.`); } return;
      case 'lose': { let k = 0; const flat = n; for (const q of people(p, e.who, x)) if (flat) { const n = e.half ? (e.half === 'up' ? Math.ceil(Math.max(0, q.life) / 2) : Math.floor(Math.max(0, q.life) / 2)) : flat; if (q !== p) p.stats.drained += n; k += n; g.drain(q, n, name); } if (k) g.log(`${name} · ${e.who === 'opps' ? 'each opponent loses' : e.who === 'each' ? 'each player loses' : `${people(p, e.who, x)[0]?.id ?? 'a player'} loses`} ${e.half ? 'half their' : n} life.`); x.amount = k; return; }
      case 'mill': for (const q of people(p, e.who, x)) { const k = e.half ? Math[e.half === 'up' ? 'ceil' : 'floor'](q.library.length / 2) : n; const got = g.mill(q, k); x.milled = q === people(p, e.who, x)[0] ? got : [...(x.milled ?? []), ...got]; g.log(`${q.id} mills ${k} with ${name}.`); } return;
      case 'discard': { let lost = 0; x.took = []; for (const q of people(p, e.who, x, false)) { const was = q.graveyard.slice(), k = g.discard(q, n); x.took.push(...q.graveyard.filter((c) => !was.includes(c)).map((card) => ({ q, card }))); lost += k; if (k) g.log(`${q.id} discards ${k} for ${name}.`); } x.amount = lost; return; }
      case 'poison': for (const q of people(p, e.who, x)) g.poison(p, q, n); return;
      case 'damage': {
        if (!n) return;
        if (e.to === 'any') { if (!e.other) x.struck = new Set(); const t = aim(p, n, x, x.struck); if (!t) return; if (t.q !== p) x.guilty = true; (x.struck ??= new Set()).add(t.unit ?? t.q); x.player = t.q; if (t.unit) { if (!g.ward(p, t.q, x.card, t.unit)) return; x.that = t.unit; if (g.has(t.unit, 'untouched')) { g.log(`${t.unit.card.name} takes no damage.`); return; } if (e.exile) t.unit.doomed = true; hurt(p, t.q, t.unit, n, x); g.log(`${name} deals ${n} damage to ${t.unit.card.name}.`); g.casualties(); if (!t.q.board.includes(t.unit)) p.stats.kills++; } else { const k = dealt(p, x.card, n, t.q, false); p.stats.drained += k; g.drain(t.q, k, name); g.log(`${name} deals ${k} damage to ${t.q.id}.`); if (k && t.q !== p) fire('burnt', { p, to: t.q, amount: k }); } }
        else if (typeof e.to === 'string' && e.to !== 'self' && e.to !== 'that' && e.to !== 'made' && e.to !== 'host') { const hit = people(p, e.to, x).filter((q) => g.safe(q) || q === p); for (const q of hit) { const k = dealt(p, x.card, n, q, false); if (q !== p) p.stats.drained += k; g.drain(q, k, name); if (k && q !== p) fire('burnt', { p, to: q, amount: k }); } if (hit.length) g.log(`${name} deals ${n} damage to ${hit.length > 1 ? (e.to === 'each' ? 'each player' : e.to === 'others' ? 'each other opponent' : 'each opponent') : hit[0].id}.`); }
        else if (e.to === 'that' && !x.that) { if (x.player && !x.player.out) { g.drain(x.player, n, name); g.log(`${name} deals ${n} damage to ${x.player.id}.`); } }
        else { const on = e.to as On, refs = pick(p, on, x, true, (r) => (r.unit && g.tough(r.q, r.unit) - r.unit.damage <= n ? 50 : 0)).filter((r) => r.unit), aimed = typeof on === 'object' && 'target' in on; for (const r of refs) if (r.q.board.includes(r.unit!) && (!aimed || r.q === p || g.ward(p, r.q, x.card, r.unit!))) { x.that = r.unit; x.player = r.q; if (e.exile) r.unit!.doomed = true; hurt(p, r.q, r.unit!, n, x); } if (refs.length) g.log(`${name} deals ${n} damage to ${refs.length > 3 ? `${refs.length} creatures` : refs.map((r) => r.name).join(', ')}.`); g.casualties(); }
        if (x.unit && g.has(x.unit, 'lifelink')) g.gainLife(p, n); return;
      }
      case 'token': for (const q of people(p, e.who, x, false)) if (n) { const at = q.board.length, big = e.size === undefined ? 0 : amount(p, e.size, x); if (e.size !== undefined && big < 1) continue; g.bodies(q, n, e.size === undefined ? e.token : { ...e.token, p: big, t: big }, e.tapped); x.made = q.board.slice(at); if (e.attacking) g.join(q, x.made); g.log(`${q.id} creates ${n} × ${e.token.name} with ${name}.`); } return;
      case 'make': for (const q of people(p, e.who, x, false)) if (n) { if (e.what === 'Treasure') g.treasure(q, n, name); else if (e.what === 'Clue') g.clue(q, n, name); else for (let i = 0; i < n; i++) g.food(q, name); } return;
      case 'destroy': case 'exile': case 'bounce': { const wide = typeof e.on === 'object' && 'every' in e.on, count = () => g.alive().reduce((k, q) => k + [...own(q)].length, 0), had = wide ? count() : 0; take(p, point(p, e.on, x, true).filter((r) => typeof e.on !== 'object' || 'every' in e.on || r.q !== p || e.on.target.who === 'you'), e.do, x, typeof e.on === 'object' && 'target' in e.on); if (wide) x.amount = Math.max(0, had - count()); return; }
      case 'until': { const kept = take(p, point(p, e.on, x, true), 'exile', x, true); if (kept.length) g.keep(p, x.card, kept); return; }
      case 'steal': { const r = point(p, e.on, x, true)[0]; if (r && r.q !== p && (!r.unit || g.ward(p, r.q, x.card, r.unit))) { g.steal(p, r); g.log(`${p.id} takes ${r.name} from ${r.q.id} with ${name}.`); } return; }
      case 'blink': x.took = []; for (const r of point(p, e.on, x, false, (t) => fresh(t))) if (r.unit && fresh(r) > 0) { const c = r.unit.card; x.took.push({ q: p, card: c }); g.blink(p, r.unit, name); x.made = (x.made ?? []).concat(p.board.filter((u) => u.card === c)); } return;
      case 'fight': { const mine = x.unit && p.board.includes(x.unit) ? x.unit : x.that && p.board.includes(x.that) ? x.that : p.board.slice().sort((a, b) => g.power(p, b) - g.power(p, a))[0], r = mine && point(p, e.on, x, true, (t) => (t.unit && g.tough(t.q, t.unit) - t.unit.damage <= g.power(p, mine) ? 20 : 0))[0]; if (!mine || !r?.unit) return; const a = g.power(p, mine), b = g.power(r.q, r.unit); r.unit.damage += a; mine.damage += b; if (a) (r.unit.hurtBy ??= []).push(mine.card); if (b) (mine.hurtBy ??= []).push(r.unit.card); if (a && g.has(mine, 'deathtouch')) r.unit.fatal = true; if (b && g.has(r.unit, 'deathtouch')) mine.fatal = true; g.log(`${mine.card.name} fights ${r.name}.`); g.casualties(); return; }
      case 'tap': { const refs = point(p, e.on, x, true).filter((r) => r.unit); for (const r of refs) { r.unit!.tapped = true; x.that = r.unit; x.player = r.q; } if (refs.length) g.log(`${name} taps ${refs.map((r) => r.name).slice(0, 3).join(', ')}.`); return; }
      case 'untap': for (const r of point(p, e.on, x, false, (t) => Number(!!t.unit?.tapped))) { if (r.unit) { r.unit.tapped = false; x.that = r.unit; } else { const s = r.q.sources.find((s) => s.card === r.card); if (s) s.spent = false; } } return;
      case 'counters': { if (!n) return; const refs = point(p, e.on, x, n < 0, n < 0 ? (r) => (r.unit && g.tough(r.q, r.unit) <= -n ? 50 : 0) : (r) => Number(!!r.unit?.card.cmd) * 4 + Number(!!r.unit && g.ready(p, r.unit)) * 2).filter((r) => r.unit); for (const r of refs) { if (n > 0) g.counters(r.q, r.unit!, n); else { r.unit!.plus += n; fire('withered', { p, unit: r.unit!, piece: r.unit!.card, amount: -n }); } x.that = r.unit; } if (refs.length) g.log(`${name} puts ${Math.abs(n)} ${n > 0 ? '+1/+1' : '−1/−1'} on ${refs.length > 3 ? `${refs.length} creatures` : refs.map((r) => r.name).join(', ')}.`); g.casualties(); if (n > 0) for (const r of refs) if (r.unit && r.q.board.includes(r.unit)) fire('counted', { p: r.q, unit: r.unit, amount: n }); return; }
      case 'pump': { const a = amount(p, e.p, x), b = amount(p, e.t, x), refs = point(p, e.on, x, !!e.minus, e.minus ? (r) => (r.unit && g.tough(r.q, r.unit) - r.unit.damage <= b ? 50 : 0) : (r) => Number(!!r.unit && g.ready(p, r.unit)) * 5).filter((r) => r.unit); for (const r of refs) { const u = r.unit!; u.boost += e.minus ? -a : a; u.defense += e.minus ? -b : b; if (e.keys.length) u.gained = (u.gained ?? []).concat(e.keys); x.that = u; } if (refs.length) g.log(`${name} gives ${refs.length > 3 ? `${refs.length} creatures` : refs.map((r) => r.name).join(', ')} ${[a || b ? `${e.minus ? '−' : '+'}${a}/${e.minus ? '−' : '+'}${b}` : '', e.keys.join(', ')].filter(Boolean).join(' and ')} this turn.`); if (e.minus) g.casualties(); return; }
      case 'scry': case 'surveil': if (n) { const k = g.look(p, e.do, n); g.log(`${p.id} ${e.do === 'scry' ? 'scries' : 'surveils'} ${n} with ${name} and moves ${k}.`); fire(e.do === 'scry' ? 'scryed' : 'surveiled', { p, amount: n }); } return;
      case 'search': {
        const found = p.library.filter((c) => suits(sized(e.filter, x, p), c, p, x.card) && !(e.to === 'field' && c.spell)).sort((a, b) => g.worth(p, b) - g.worth(p, a) || a.name.localeCompare(b.name, 'en')).slice(0, e.n); p.stats.searched += found.length;
        for (const c of found) p.library.splice(p.library.indexOf(c), 1); g.shuffle(p); g.log(`${p.id} finds ${found.map((c) => c.name).join(', ') || 'nothing'} with ${name}.`);
        if (e.to === 'hand') p.hand.push(...found); else if (e.to === 'top') p.library.unshift(...found); else if (e.to === 'grave') p.graveyard.push(...found); else for (const c of found) if (!g.field(p, c, e.tapped)) p.hand.push(c); return;
      }
      case 'edict': x.took = []; for (const q of people(p, e.who, x)) for (let i = 0; i < n && !q.out; i++) {
        const f = { ...e.filter, who: undefined, other: undefined }, refs = g.objects(p, [q]).filter((r) => matches(f, r, p, x) && !(e.filter.other && r.card === x.card)).sort((a, b) => (e.top ? (b.card?.cost ?? 0) - (a.card?.cost ?? 0) : 0) || a.score + (a.unit?.token ? -5 : 0) - b.score - (b.unit?.token ? -5 : 0)); const r = refs[0]; if (!r) break;
        if (r.card) x.took!.push({ q, card: r.card });
        x.that = r.unit; if (r.unit) { r.unit.last = g.power(q, r.unit); g.sacrifice(q, r.unit, name); } else g.giveUp(q, r, name);
      } return;
      case 'goad': { const refs = point(p, e.on, x, true, (r) => (!r.unit || g.has(r.unit, 'defender') ? 0 : g.power(r.q, r.unit) + 1)).filter((r) => r.unit && r.q !== p); for (const r of refs) r.unit!.goaded = p; if (refs.length) g.log(`${name} goads ${refs.length > 3 ? `${refs.length} creatures` : refs.map((r) => r.name).join(', ')}.`); return; }
      case 'win': g.win(p, name); return;
      case 'confide': { const c = p.library.shift(); if (!c) return; p.hand.push(c); g.log(`${p.id} reveals ${c.name} with ${name}.`); if (c.cost) { if (e.drain) { for (const q of g.rivals(p)) { p.stats.drained += c.cost; g.drain(q, c.cost, name); } if (!p.out) g.gainLife(p, c.cost); } else g.drain(p, c.cost, name); } return; }
      case 'wheel': {
        const who = people(p, e.who, x), had = new Map(who.map((q) => [q, q.hand.length]));
        for (const q of who) if (e.back) { q.library.push(...q.hand.splice(0)); if (e.back === 'all') { const gone = q.graveyard.splice(0); q.library.push(...gone); g.graveLeft(q, gone); } g.shuffle(q); } else if (q.hand.length) g.discard(q, q.hand.length);
        for (const q of who) if (!q.out) g.draw(q, e.n === 'same' ? had.get(q)! + (e.plus ?? 0) : e.n);
        g.log(`${name}: ${e.who === 'you' ? p.id : 'each player'} draws ${e.n === 'same' ? 'as many new cards' : `a new hand of ${e.n}`}.`); return;
      }
      case 'xp': p.xp++; g.log(`${p.id} gets an experience counter, ${p.xp} now.`); return;
      case 'meren': case 'feldon': {
        const c = p.graveyard.filter((c) => c.kind === 'body' && (e.do === 'feldon' || c.cost <= p.xp)).sort((a, b) => g.worth(p, b) - g.worth(p, a))[0] ?? p.graveyard.filter((c) => c.kind === 'body').sort((a, b) => g.worth(p, b) - g.worth(p, a))[0]; if (!c) return;
        if (e.do === 'feldon') { const at = p.board.length; g.bodies(p, 1, { ...c, cmd: false, front: undefined, artifact: true }, false); const made = p.board.slice(at); for (const u of made) u.gained = (u.gained ?? []).concat('haste'); g.log(`${name} makes a copy of ${c.name} for the turn.`); g.later(p, () => { for (const u of made) if (p.board.includes(u)) g.sacrifice(p, u, name); }); return; }
        p.graveyard.splice(p.graveyard.indexOf(c), 1); g.graveLeft(p, [c]); const back = c.cost <= p.xp && g.field(p, c, false); if (!back) p.hand.push(c); p.stats.recovered++; g.log(`${name} returns ${c.name} to ${back ? 'the battlefield' : 'hand'}.`); return;
      }
      case 'snatch': { const c = x.that?.card ?? x.piece, q = c && g.all.find((q) => q.graveyard.includes(c)); if (!c || !q || c.spell) return; q.graveyard.splice(q.graveyard.indexOf(c), 1); g.graveLeft(q, [c]); g.log(`${p.id} puts ${c.name} from ${q.id}'s graveyard onto the battlefield with ${name}.`); if (!g.field(p, c, false)) q.graveyard.push(c); return; }
      case 'share': { const keys = e.keys.filter((k) => p.board.some((u) => g.has(u, k))); if (keys.length) { for (const u of p.board) u.gained = (u.gained ?? []).concat(keys); g.log(`${name} shares ${keys.join(', ')}.`); } return; }
      case 'sift': { const hit = g.mill(p, e.n).filter((c) => suits(e.filter, c, p, x.card)).sort((a, b) => g.worth(p, b) - g.worth(p, a))[0]; if (hit && p.graveyard.includes(hit)) { p.graveyard.splice(p.graveyard.indexOf(hit), 1); g.graveLeft(p, [hit]); p.hand.push(hit); } g.log(`${p.id} mills ${e.n} with ${name} and takes ${hit?.name ?? 'nothing'}.`); return; }
      case 'salvage': { const c = salvageable(p, e.filter, x.card); if (c) { p.did.lifted.push(c); g.log(`${name} lets ${p.id} cast ${c.name} from the graveyard this turn.`); } return; }
      case 'kin': {
        if (e.what === 'draw') { const t = tribeFor(p), k = [...own(p)].filter((o) => o.card.subtypes.includes(t)).length; g.log(`${name} names ${t}.`); if (k) { g.draw(p, k); g.log(`${p.id} draws ${k} with ${name}.`); } return; }
        const back = raised(p); for (const c of back) p.graveyard.splice(p.graveyard.indexOf(c), 1); if (back.length) g.graveLeft(p, back); for (const c of back) if (!g.field(p, c, false)) p.graveyard.push(c); g.log(`${name} returns ${back.length} ${back.length === 1 ? 'creature' : 'creatures'}.`); return;
      }
      case 'orDiscard': for (const q of people(p, e.who, x)) { if (q.hand.length > 1 && g.discard(q, 1)) g.log(`${q.id} discards a card to ${name}.`); else { p.stats.drained += e.n; g.drain(q, e.n, name); g.log(`${q.id} loses ${e.n} life to ${name}.`); } } return;
      case 'emblem': p.emblems.push({ ...e.card, name: `${name} emblem` }); g.log(`${p.id} gets an emblem from ${name}.`); return;
      case 'copySpell': if (x.piece && (x.piece.spell || x.piece.kind === 'body')) { if (x.piece.spell) g.echo(x.piece); else g.bodies(p, 1, { ...x.piece, cmd: false }, false); g.log(`${name} copies ${x.piece.name}.`); } return;
      case 'level': { const next = x.card.prog?.next; if (!next) return; x.card.first ??= x.card.prog; x.card.prog = next.prog; kept.delete(p); g.log(next.door ? `${p.id} unlocks ${next.door}.` : `${name} gains a level.`); run(p, next.gain, x); if (next.door) fire('unlocked', { p, piece: x.card }); return; }
      case 'mark': for (const r of point(p, e.on, x, false, (r) => (r.unit && !g.has(r.unit, e.key) ? g.power(r.q, r.unit) + 1 : 0))) if (r.unit) { r.unit.marks = (r.unit.marks ?? []).concat(e.key); g.log(`${name} puts ${/^[aeiou]/.test(e.key) ? 'an' : 'a'} ${e.key} counter on ${r.name}.`); } return;
      case 'discover': g.cascade(p, x.card, n); return;
      case 'explore': { const u = point(p, e.on, x, false)[0]?.unit, c = p.library[0]; if (!u || !c) return; p.library.shift(); if (c.kind === 'land') p.hand.push(c); else { if (g.worth(p, c) >= 3) p.library.unshift(c); else g.bury(p, [c]); if (p.board.includes(u)) g.counters(p, u, 1); } g.log(`${u.card.name} explores and finds ${c.name}.`); fire('explored', { p, unit: u }); return; }
      case 'populate': for (let i = 0; i < e.n; i++) { const u = p.board.filter((u) => u.token).sort((a, b) => b.card.p + b.card.t - a.card.p - a.card.t)[0]; if (!u) return; g.bodies(p, 1, { ...(u.card.masked ? u.card.front ?? u.card : u.card), masked: undefined }, false); g.log(`${p.id} populates ${u.card.name}.`); } return;
      case 'bolster': { const u = p.board.slice().sort((a, b) => g.tough(p, a) - g.tough(p, b))[0]; if (u && n) { g.counters(p, u, n); g.log(`${p.id} bolsters ${u.card.name} by ${n}.`); } return; }
      case 'harvest': { const now = p.board.filter((u) => u.token), coins = p.treasures; for (const u of now) if (!g.stopped()) g.bodies(p, 1, { ...(u.card.masked ? u.card.front ?? u.card : u.card), masked: undefined }, false); if (coins) g.treasure(p, coins, name); g.log(`${name} copies ${now.length} tokens.`); return; }
      case 'torment': for (let i = 0; i < Math.min(n, 40); i++) for (const q of g.rivals(p)) {
        if (q.hand.length > 2 && g.discard(q, 1)) continue;
        const r = g.objects(p, [q]).filter((r) => r.card?.kind !== 'land' && !r.card?.cmd).sort((a, b) => a.score - b.score)[0];
        if (r && (r.score < 3 || q.life <= 3)) g.giveUp(q, r, name); else if (q.hand.length && g.discard(q, 1)) continue; else { p.stats.drained += 3; g.drain(q, 3, name); }
      } g.log(`${name} repeats ${n} times.`); return;
      case 'exileTop': for (const q of people(p, e.who, x)) { const cards = q.library.splice(0, n); q.exile.push(...cards); g.log(`${q.id} exiles ${cards.length} from the library to ${name}.`); } return;
      case 'regrow': for (const { owner, card } of best(p, e, x)) { owner.graveyard.splice(owner.graveyard.indexOf(card), 1); x.last = card; p.stats.recovered++; g.graveLeft(owner, [card]); g.log(`${p.id} returns ${card.name} ${e.to === 'hand' ? 'to hand' : e.to === 'top' ? 'to the top of the library' : 'to the battlefield'} with ${name}.`); if (e.to === 'hand') owner.hand.push(card); else if (e.to === 'top') owner.library.unshift(card); else { const at = p.board.length;  g.adopt(p, owner, card); if (!g.field(p, card, e.tapped)) owner.hand.push(card); x.made = (x.made ?? []).concat(p.board.slice(at).filter((u) => u.card === card)); } } return;
      case 'mana': if (e.any) g.mana(p, 31, n); else for (const c of new Set(e.colors)) g.mana(p, c, n * e.colors.filter((k) => k === c).length); return;
      case 'proliferate': g.proliferate(p, name); return;
      case 'sacSelf': { const o = [...own(p)].find((o) => o.card === x.card); if (o) g.leave(p, o); return; }
      case 'selfHand': case 'selfField': { const i = p.graveyard.indexOf(x.card); if (i < 0) return; p.graveyard.splice(i, 1); g.graveLeft(p, [x.card]); p.stats.recovered++; g.log(`${p.id} returns ${name} from the graveyard.`); if (e.do === 'selfHand' || !g.field(p, x.card, true)) p.hand.push(x.card); else x.made = p.board.filter((u) => u.card === x.card); return; }
      case 'cascade': g.cascade(p, e.of === 'that' && x.piece ? x.piece : x.card); return; case 'impulse': if (n) g.impulse(p, n, name); return; case 'landDrop': p.extraPlays++; return; case 'shuffleGrave': return;
      case 'look': {
        if (e.all) { const seen = p.library.splice(0, e.n), mine = seen.filter((c) => suits(e.filter, c, p, x.card)), rest = seen.filter((c) => !mine.includes(c)); if (e.bin) g.bury(p, rest); else p.library.push(...rest); g.log(`${p.id} finds ${mine.length} of ${seen.length} cards with ${name}.`); for (const c of mine) if (e.to === 'hand' || !g.field(p, c, false)) p.hand.push(c); return; }
        if (e.take) { const seen = p.library.splice(0, e.n).sort((a, b) => g.worth(p, b) - g.worth(p, a)), mine = seen.splice(0, e.take); if (e.bin) g.bury(p, seen); else p.library.push(...seen); p.hand.push(...mine); g.log(`${p.id} takes ${mine.length} of ${mine.length + seen.length} cards with ${name}.`); return; }
        const seen = p.library.splice(0, e.n), hit = seen.filter((c) => suits(sized(e.filter, x, p), c, p, x.card) && !(e.to === 'field' && c.spell)).sort((a, b) => g.worth(p, b) - g.worth(p, a))[0];
        if (hit) seen.splice(seen.indexOf(hit), 1);
        if (e.bin) g.bury(p, seen); else p.library.push(...seen);
        g.log(`${p.id} looks at ${seen.length + Number(!!hit)} cards with ${name} and takes ${hit?.name ?? 'nothing'}.`); if (hit && (e.to === 'hand' || !g.field(p, hit, false))) p.hand.push(hit); return;
      }
      case 'evolve': { const u = x.unit, v = x.that; if (u && v && p.board.includes(u) && (g.power(p, v) > g.power(p, u) || g.tough(p, v) > g.tough(p, u))) { g.counters(p, u, 1); g.log(`${name} evolves.`); } return; }
      case 'connive': { const u = point(p, e.on, x, false)[0]?.unit; if (!u) return; const k = e.n === undefined ? 1 : amount(p, e.n, x); if (!k) return; if (p.library.length > k) g.draw(p, k); const before = p.graveyard.length; g.discard(p, k); const lost = p.graveyard.slice(before).filter((c) => c.kind !== 'land').length; if (lost && p.board.includes(u)) g.counters(p, u, lost); g.log(`${u.card.name} connives${k > 1 ? ` ${k}` : ''}.`); return; }
      case 'untapLands': g.log(`${p.id} ${g.untapLands(p, e.n)} with ${name}.`); return;
      case 'copy': { const u = point(p, e.on, x, false, (r) => (r.unit ? r.score - (r.unit.card.legendary && !e.plain ? 99 : 0) : -99))[0]?.unit ?? (e.on === 'that' ? x.that : undefined); if (!u || (u.card.legendary && !e.plain && p.board.some((b) => b.card.name === u.card.name))) return; const at = p.board.length; g.bodies(p, n, { ...(u.card.masked ? u.card.front ?? u.card : u.card), masked: undefined, front: undefined, cmd: false, ...(e.plain ? { legendary: false } : {}), ...(e.cut ?? {}) }, false); x.made = p.board.slice(at); if (e.keys) for (const v of x.made) v.gained = (v.gained ?? []).concat(e.keys); g.log(`${p.id} copies ${u.card.name} with ${name}.`); return; }
      case 'monarch': g.crown(p); return;
      case 'attach': case 'arm': g.arm(p, x.card, e.do === 'arm' ? e.token : undefined); return;
      case 'amass': g.amass(p, n, e.type, name); return;
      case 'drop': { const at = p.board.length; if (e.all) { for (const c of p.hand.filter((c) => suits(sized(e.filter, x, p), c, p, x.card) && !c.spell)) { if (!p.hand.includes(c)) continue; p.hand.splice(p.hand.indexOf(c), 1); g.log(`${p.id} puts ${c.name} onto the battlefield with ${name}.`); if (!g.field(p, c, e.tapped)) p.hand.push(c); } return; } const c = p.hand.filter((c) => suits(sized(e.filter, x, p), c, p, x.card) && !c.spell).sort((a, b) => b.cost - a.cost)[0]; if (!c) return; p.hand.splice(p.hand.indexOf(c), 1); g.log(`${p.id} puts ${c.name} onto the battlefield with ${name}.`); const was = dropping; dropping ||= typeof e.filter.maxX === 'object' && e.filter.maxX.of === 'thatMv'; try { if (!g.field(p, c, e.tapped)) p.hand.push(c); } finally { dropping = was; } x.made = p.board.slice(at).filter((u) => u.card === c); if (e.charging && x.made.length) g.join(p, x.made); return; }
      case 'bite': { const mine = x.unit && p.board.includes(x.unit) ? x.unit : p.board.slice().sort((a, b) => g.power(p, b) - g.power(p, a))[0]; if (!mine) return; const k = g.power(p, mine), r = point(p, e.on, x, true, (t) => (t.unit && g.tough(t.q, t.unit) - t.unit.damage <= k ? 20 : 0))[0]; if (!r?.unit || !g.ward(p, r.q, x.card, r.unit)) return; r.unit.damage += k; if (k) (r.unit.hurtBy ??= []).push(mine.card); if (k && g.has(mine, 'deathtouch')) r.unit.fatal = true; g.log(`${mine.card.name} deals ${k} damage to ${r.name}.`); g.casualties(); return; }
      case 'storm': return;
      case 'choose': { if (e.fresh) { const was = taken.get(x.card), seen = was?.[0] === turn ? was[1] : new Set<Effect[]>(), left = e.modes.filter((m) => !seen.has(m)); if (!left.length) return; const pickd = modes(p, { ...e, modes: left }, x)[0]; if (!pickd) return; seen.add(pickd); taken.set(x.card, [turn, seen]); run(p, pickd, x); return; } if (e.again) { for (let i = 0; i < e.n && !p.out; i++) { const m = modes(p, { ...e, n: 1 }, x)[0]; if (m) run(p, m, x); } return; } const chosen = modes(p, e, x); for (const m of chosen) run(p, m, x); return; }
      case 'double': for (const r of point(p, e.on, x, false, (r) => (r.unit ? (e.size ? g.power(r.q, r.unit) * Number(g.ready(r.q, r.unit)) : r.unit.plus) : 0))) { const u = r.unit; if (!u) continue; if (!e.size) { if (u.plus > 0) g.counters(r.q, u, u.plus); } else { const a = g.power(r.q, u), b = g.tough(r.q, u); u.boost += a; if (e.size === 'pt') u.defense += b; } } g.log(`${name} doubles ${e.size ? 'power' : 'counters'}.`); return;
      case 'reveal': { const c = p.library[0]; if (!c) return; if (c.kind === 'land') { p.library.shift(); g.log(`${p.id} reveals ${c.name} with ${name}.`); g.field(p, c, true); } else g.draw(p, 1); return; }
      case 'sacOn': { if (e.on === 'that' && !x.that) { const o = [...own(p)].find((o) => o.card === x.card); if (o) g.leave(p, o); return; } for (const r of point(p, e.on, x, false)) if (r.unit && r.q.board.includes(r.unit)) g.sacrifice(r.q, r.unit, name); return; }
      case 'later': g.later(p, () => run(p, e.then, x)); return;
      case 'combat': g.again(p, 'combat', e.fresh); return; case 'turn': g.again(p, 'turn'); return;
      case 'flip': g.flip(p, x.card, !!e.again, !!e.dead, !!e.tapped); return;
      case 'adapt': { const u = x.unit; if (!u || !p.board.includes(u) || (e.once ? grown.has(u) : u.plus > 0)) return; grown.add(u); g.counters(p, u, n); g.log(`${name} gets ${n} +1/+1 counters.`); if (e.once) { u.monstrous = true; fire('monstrous', { p, unit: u, amount: n }); } return; }
      case 'if': run(p, (strong(e.cond) ? (g.power(p, (x.that ?? x.unit)!) >= strong(e.cond)!.min) === (e.cond.is !== 'not') && !!(x.that ?? x.unit) : e.cond.is === 'tookMine' ? !!x.took?.some((r) => r.q === p) : e.cond.is === 'tookIs' ? took(e.cond.filter, x) : e.cond.is === 'not' && e.cond.of.is === 'tookIs' ? !took(e.cond.of.filter, x) : e.cond.is === 'gone' ? !!x.gone && suits(e.cond.filter, x.gone.card, p, x.card) : e.cond.is === 'lavish' ? (paid.get(x.piece ?? x.card)?.masks.length ?? 0) >= e.cond.min : e.cond.is === 'piece' ? isLast(p, e.cond.filter, x) : e.cond.is === 'x' ? (x.x ?? 0) >= e.cond.min : e.cond.is === 'times' ? x.nth === e.cond.min : e.cond.is === 'wasAttacking' ? !!(x.that?.attacking || x.that?.charged) : e.cond.is === 'crownless' ? !!x.player && g.alive().every((q) => q.life <= x.player!.life) : holds(p, e.cond, x.card)) ? e.then : e.or ?? [], x); return;
      case 'echo': {
        const ref = g.objects(p, [p]).find((r) => (x.unit ? r.unit === x.unit : r.card === x.card)), o = { card: x.card, unit: x.unit }; if (!ref) return;
        if (!e.every) { if (!x.unit || x.unit.echoed) return; x.unit.echoed = true; }
        const age = e.age ? (ages.get(x.card) ?? 0) + 1 : 1; ages.set(x.card, age);
        const cost = age === 1 ? e.cost : { ...e.cost, ...(e.cost.sac ? { sacN: (e.cost.sacN ?? 1) * age } : {}), ...(e.cost.life ? { life: e.cost.life * age } : {}), ...(e.cost.discard ? { discard: e.cost.discard * age } : {}), ...(e.cost.mill ? { mill: e.cost.mill * age } : {}), mana: e.cost.mana * age, needs: Array.from({ length: age }, () => e.cost.needs).flat() };
        if (age <= 4 && (x.card.kind === 'land' || g.worth(p, x.card) >= 2) && g.canPay(p, cost, o) && g.pay(p, cost, o)) { g.log(`${p.id} pays to keep ${name}.`); return; }
        ages.delete(x.card); g.giveUp(p, ref, 'its upkeep'); return;
      }
      case 'freeze': { const refs = point(p, e.on, x, true).filter((r) => r.unit); for (const r of refs) { r.unit!.tapped = r.unit!.iced = true; x.that = r.unit; } if (refs.length) g.log(`${name} freezes ${refs.length > 3 ? `${refs.length} creatures` : refs.map((r) => r.name).join(', ')}.`); return; }
      case 'soon': g.soon(p, () => run(p, e.then, x)); return;
      case 'order': g.look(p, 'order', e.n); g.log(`${p.id} arranges the top ${e.n} cards with ${name}.`); return;
      case 'renown': if (x.unit && !x.unit.renowned) { x.unit.renowned = true; g.counters(p, x.unit, e.n); g.log(`${name} becomes renowned.`); } return;
      case 'mentor': { const u = x.unit && p.board.filter((v) => v.attacking && g.power(p, v) < g.power(p, x.unit!)).sort((a, b) => g.power(p, b) - g.power(p, a))[0]; if (u) { g.counters(p, u, 1); g.log(`${name} mentors ${u.card.name}.`); } return; }
      case 'training': if (x.unit && p.board.some((v) => v !== x.unit && v.attacking && g.power(p, v) > g.power(p, x.unit!))) { g.counters(p, x.unit, 1); g.log(`${name} trains.`); } return;
      case 'duress': { if (e.who === 'opps' || e.who === 'that') { for (const q of people(p, e.who, x)) { const c = q.hand.filter((c) => fits(e.filter, c, q)).sort((a, b) => g.worth(q, b) - g.worth(q, a))[0]; if (!c) continue; q.hand.splice(q.hand.indexOf(c), 1); if (e.away) q.exile.push(c); else { g.bury(q, [c]); fire('discard', { p: q, piece: c }); } g.log(`${q.id} ${e.away ? 'loses' : 'discards'} ${c.name} to ${name}.`); } return; } const q = g.rivals(p).filter((q) => q.hand.some((c) => fits(e.filter, c, q))).sort((a, b) => b.hand.length - a.hand.length)[0]; if (!q) return; const c = q.hand.filter((c) => fits(e.filter, c, q)).sort((a, b) => g.worth(q, b) - g.worth(q, a))[0]; q.hand.splice(q.hand.indexOf(c), 1); if (e.away) q.exile.push(c); else { g.bury(q, [c]); fire('discard', { p: q, piece: c }); } g.log(`${q.id} ${e.away ? 'loses' : 'discards'} ${c.name} to ${name}.`); return; }
      case 'tuck': { const r = point(p, e.on, x, true).find((r) => r.q !== p); if (!r) return; if (r.unit) { if (g.ward(p, r.q, x.card, r.unit) === false) return; const card = r.unit.card, token = r.unit.token, cmd = card.cmd; g.remove(r.q, r.unit, cmd || token ? 'exile' : 'hand'); if (!cmd && !token) { const owner = g.all.find((o) => o.hand.includes(card.front ?? card)); if (owner) { owner.hand.splice(owner.hand.indexOf(card.front ?? card), 1); owner.library.unshift(card.front ?? card); } } g.casualties(); g.log(`${name} puts ${r.name} on top of its owner's library.`); } return; }
      case 'pay': { let gone: Unit | boolean; const o = { card: x.card, unit: x.unit }; if (e.cost.sac) { const gone = fuel(p, e.cost, o)[0]; if (!gone || (gone.unit?.token || !gone.card ? 1 : gone.score * 0.8) > total(e.then, p, x)) return; } if (total(e.then, p, x) > 0 && g.canPay(p, e.cost, o) && (gone = g.pay(p, e.cost, o))) run(p, e.then, { ...x, ...(gone === true ? {} : { gone, that: gone }) }); return; }
      case 'graveExile': x.took = []; if (e.filter) { const all = g.rivals(p).concat(p).flatMap((q) => q.graveyard.filter((c) => suits(e.filter!, c, q, x.card)).map((c) => ({ q, c })))[0]; if (all) { all.q.graveyard.splice(all.q.graveyard.indexOf(all.c), 1); all.q.exile.push(all.c); g.graveLeft(all.q, [all.c]); x.took.push({ q: all.q, card: all.c }); g.log(`${name} exiles ${all.c.name} from ${all.q.id}’s graveyard.`); } return; } for (const q of e.who === 'opps' ? g.rivals(p) : g.rivals(p).sort((a, b) => b.graveyard.length - a.graveyard.length).slice(0, 1)) { const was = q.graveyard.slice(), k = g.exileGrave(q, e.one ? 1 : e.many ?? 999); x.took.push(...was.filter((c) => !q.graveyard.includes(c)).map((card) => ({ q, card }))); if (k) g.log(`${name} exiles ${k} cards from ${q.id}’s graveyard.`); } return;
    }
  }

  interface Happening { /** One of several at once, whatever happens in between. */ lot?: number; /** On the other side of a block or a hit. */ foe?: Unit; alone?: boolean; pack?: number; zone?: string; p: Player; unit?: Unit; piece?: Piece; amount?: number; /** Whoever it was done to. */ to?: Player; nth?: number; units?: Unit[] }
  /** Something happened. Everything on the table that cares about it gets its say, starting with whoever's turn it is. */
  function fire(on: Event, h: Happening, seen?: { q: Player; o: Own }[], selfOnly = false) {
    if (on === 'enters') { const c = h.piece ?? h.unit?.card; if (c?.prog?.tally !== undefined) tallies.set(c, amount(h.p, c.prog.tally, { card: c, x: g.xOf(c) })); else if (c) tallies.delete(c); if (c?.prog?.racer && !h.p.speed) { h.p.speed = 1; g.log(`${h.p.id} starts their engines.`); } }
    if (!selfOnly) {
      const c = h.piece ?? h.unit?.card, d = h.p.did;
      if (on === 'enters') { if (c) d.arrived.push(c); } else if (on === 'left') { d.revolt = true; if (c?.kind !== 'land') d.voided = true; } else if (on === 'unburied') d.exhumed = true; else if (on === 'interred') { if (c && !c.spell) d.descended = true; } else if (on === 'crime') d.crimes++; else if (on === 'discard') { d.tossed = true; d.tosses++; } else if (on === 'sacrifice') { if (c) d.offered.push(c); }
      else if (on === 'cast' && c) { if (c.spell) { d.spellcast = true; d.spellings++; } else if (c.kind === 'body') d.bodies++; if (!c.artifact) d.others = true; if (c.kind !== 'body') d.noncreatures++; d.casts.push(c); castFrom.set(c, h.zone ?? 'hand'); }
    }
    if (on === 'enters' && h.piece?.prog?.prey) { const v = g.rivals(h.p).slice().sort((a, b) => b.life + b.board.length * 2 - a.life - a.board.length * 2)[0]; if (v) { prey.set(h.piece, v); g.log(`${h.piece.name} goes on ${v.id}.`); } }
    if ((on === 'attacks' || on === 'youAttack') && h.to && !h.p.did.foes.includes(h.to.index)) h.p.did.foes.push(h.to.index);
    if (g.stopped() || !g.all.some((q) => q.watching)) return;
    if (on === 'dies' && h.unit?.ghosts) { const all = h.unit.ghosts; h.unit.ghosts = undefined; for (const k of all) if (!k.p.out && !g.stopped()) { g.log(`${h.unit.card.name} was haunted by ${k.card.name}.`); run(k.p, k.then, { card: k.card }); } }
    if (!selfOnly && on !== 'expended') for (const q of g.all) for (const n of [4, 8]) if (q.did.expended >= n && q.did.expendedTo < n) { q.did.expendedTo = n; fire('expended', { p: q, nth: n }); }
    if (depth > 80) { g.loop(); return; } if (on === 'dies' && g.all.some((q) => !q.out && ruled(q, 'hushed'))) return;
    if (turn !== g.active().stats.turns * 8 + g.all.indexOf(g.active())) { turn = g.active().stats.turns * 8 + g.all.indexOf(g.active()); spent = 0; }
    const due: { q: Player; o: Own; t: Trigger; times: number }[] = [];
    const given = new Map(g.all.map((q) => [q, !seen && !selfOnly ? q.watching && lending(q) : lending(q)])), watch = vigils.get(g.active())?.turn === turn ? vigils : undefined;
    const look = (q: Player, o: Own, buried = false, far = false, only?: Trigger[]) => { for (const t of only ?? (!buried && !far && (given.get(q) || o.unit?.lent) ? [...(o.card.prog?.triggers ?? []), ...lentTo(q, o).flatMap((l) => l.triggers)] : o.card.prog?.triggers ?? [])) { if ((far && !t.eminent) || t.on !== on || !!t.grave !== buried || (selfOnly && !t.self) || (!selfOnly && on === 'cast' && t.self)) continue; let as = o; if (t.mate) { const m = mates.get(o.card), back = m && mates.get(m.card)?.card === o.card; if (!m || !back || !(q.board.includes(m) || (on === 'dies' && h.unit === m))) continue; as = { card: m.card, unit: m }; } const n = times(t, q, as, h, on); if (n) due.push({ q, o: as, t, times: n }); } };
    if (seen) for (const s of seen) look(s.q, s.o); else for (const q of table(g.active())) if (q.watching) { for (const o of own(q)) look(q, o); for (const card of q.command) if (card.prog?.triggers.some((t) => t.eminent)) look(q, { card }, false, true); for (const card of q.graveyard) if (card.prog) look(q, { card }, true); }
    if (!selfOnly) for (const q of table(g.active())) { const v = vigils.get(q); if (v && v.turn === turn && !q.out) for (const k of v.all) look(q, k.o, false, false, k.triggers); }
    if (!due.length) return;
    depth++;
    try {
      for (const { q, o, t, times: n } of due) for (let i = n * (on === 'cast' && t.self ? 1 : extra(g.repeats(q, o.card, on === 'enters'), (on === 'dies' && h.unit ? ruled(q, 'again dies') : on === 'attacks' || on === 'youAttack' ? ruled(q, 'again attacks') : on === 'enters' && h.piece?.kind === 'land' ? ruled(q, 'again lands') : on === 'cast' && h.piece?.spell ? ruled(q, 'again casts') : 0))); i > 0; i--) {
        if (q.out || g.stopped() || g.alive().length < 2) break;
        if (++spent > 4000) { g.loop(); return; }
        if (t.once) { if (once.get(t) === turn && onceBy.get(o.card) === turn) continue; once.set(t, turn); onceBy.set(o.card, turn); }
        if (t.cond?.is === 'fewer' && (h.p === q || tally(h.p, t.cond.filter) <= tally(q, t.cond.filter))) continue;
        if (t.cond?.is === 'piece' && !((h.unit?.card ?? h.piece) && suits(t.cond.filter, (h.unit?.card ?? h.piece)!, h.p, o.card))) continue;
        if (t.cond?.is === 'gilded' && on === 'cast') { if (!(h.piece && paid.get(h.piece)?.gold)) continue; }
        else if (t.cond?.is === 'atop' && !(h.to && table(q).every((r) => r === q || r.life <= h.to!.life))) continue;
        if ((t.cond?.is === 'theirOff' && h.p.turn) || (t.cond?.is === 'theirs' && !h.p.turn)) continue;
        if (t.cond?.is === 'theirHand' ? h.p.hand.length > t.cond.min : !(t.cond?.is === 'gilded' && on === 'cast') && !(strong(t.cond) || t.cond?.is === 'nomana' || (t.cond?.is === 'lavish' && (h.piece ?? h.unit)) ? true : holds(q, t.cond, o.card)) || (t.cond?.is === 'wasCast' && !g.wasCast(o.card)) || (t.cond?.is === 'selfNontoken' && !!(h.unit === o.unit ? h.unit : o.unit)?.token)) continue;
        if (t.cond?.is === 'nomana') { const w = h.piece && paid.get(h.piece); if (w?.masks.length && !(t.cond.colored && w.masks.every((k) => !(k & 31)))) continue; }
        else if (t.cond?.is === 'lavish' && (h.piece ?? h.unit?.card)) { if ((paid.get((h.piece ?? h.unit!.card))?.masks.length ?? 0) < t.cond.min) continue; }
        if (strong(t.cond)) { const u = h.unit ?? o.unit; if ((!!u && g.power(u.controller ?? q, u) >= strong(t.cond)!.min) !== (t.cond!.is !== 'not')) continue; }
        const who = o.unit ?? o.card, runs = resolved.get(who) ?? new Map<Trigger, [number, number]>(), had = runs.get(t), nth = had?.[0] === turn ? had[1] + 1 : 1; runs.set(t, [turn, nth]); resolved.set(who, runs);
        run(q, t.effects, { nth, card: o.card, unit: o.unit, player: h.to ?? h.p, that: h.foe ?? h.unit ?? (t.host ? hostOf(q, o.card) : t.self ? o.unit : undefined), host: t.host ? h.unit ?? hostOf(q, o.card) : undefined, piece: h.piece, amount: h.units && t.filter ? h.units.filter((u) => fits(t.filter!, u.card, h.p, o.card)).length : h.amount, x: g.xOf(o.card) });
      }
    } finally { depth--; if (on === 'enters') { const c = h.piece ?? h.unit?.card; if (c) paid.delete(c); } }
  }
  /** What each player is watching out for until the turn is over. */
  const vigils = new WeakMap<Player, { turn: number; all: { o: Own; triggers: Trigger[] }[] }>();
  /** Modes already chosen this turn, where each can be only once. */
  const taken = new WeakMap<Piece, [number, Set<Effect[]>]>();
  const resolved = new WeakMap<object, Map<Trigger, [number, number]>>();
  const grown = new WeakSet<Unit>();
  const onceBy = new WeakMap<Piece, number>();
  function times(t: Trigger, q: Player, o: Own, h: Happening, on: Event): number {
    if (t.nth !== undefined && t.nth !== h.nth) return 0;
    if (on === 'struck' && h.to !== q) return 0;
    if ((t.alone && !h.alone) || (t.pack !== undefined && (h.pack ?? 0) < t.pack) || (t.toward && !t.prey && h.to !== q) || (t.foes && (h.to === q || !h.to))) return 0;
    if (t.bent && !(h.unit ? h.unit.tapped : h.p.sources.some((s) => s.card === h.piece && s.spent))) return 0;
    if (t.dear === 'under') return Number(!!h.piece && !!o.unit && h.p !== q && fits(t.filter!, h.piece, h.p, o.card) && h.piece.cost + g.xOf(h.piece) < g.power(q, o.unit));
    if (t.dear && !(h.piece && o.unit && h.piece.cost + g.xOf(h.piece) > (t.dear === 'power' ? g.power(q, o.unit) : Math.min(g.power(q, o.unit), g.tough(q, o.unit))))) return 0;
    if (t.zone && (t.zone === 'notHand' ? !h.zone || h.zone === 'hand' : t.zone === 'away' ? h.zone === 'graveyard' : h.zone !== t.zone)) return 0;
    if (t.aims && !aimsAt(h.piece, t.aims === 'own')) return 0;
    if (on === 'meets' && ((t.side && h.zone !== t.side) || (t.foe && (!h.foe || !fits(t.foe, h.foe.card, h.foe.controller ?? q, o.card) || !stands(t.foe, h.foe, false, (u) => g.power(u.controller ?? q, u), g.has, (u) => g.tough(u.controller ?? q, u)))))) return 0;
    if (t.victim && !h.unit?.hurtBy?.includes(t.host ? hostOf(q, o.card)?.card ?? o.card : o.card)) return 0;
    if (t.prey) { const v = prey.get(o.card); if (!v || (t.toward ? h.to !== v : h.p !== v)) return 0; if (t.toward && !t.filter) return Number((h.units?.length ?? 0) > 0); if (!t.filter) return 1; return Number(on === 'attacks' ? h.unit?.card.kind === 'body' : !!h.piece && suits(t.filter, h.piece, h.p, o.card)); }
    if (t.host && !t.victim) { const u = hostOf(q, o.card); return Number(!!u && (h.unit ? h.unit === u : u.controller === h.p) && (t.who !== 'opp' || h.p !== q) && (t.who !== 'you' || h.p === q)); }
    if (t.who === 'you' && h.p !== q) return 0; if (t.who === 'opp' && h.p === q) return 0;
    if (t.min !== undefined && (h.units?.length ?? 0) < t.min) return 0;
    if (t.self) return Number((h.unit ? h.unit === o.unit : false) || (!!h.piece && h.piece === o.card));
    if (on === 'wearerAttacks' || on === 'wearerHits' || on === 'wearerDies') return Number(o.card === h.piece);
    if (!t.filter) return 1;
    const f = t.filter, test = (c: Piece | undefined, u: Unit | undefined) => {
      if (!c) return false; if (c === o.card && (!u || u === o.unit)) { if (t.also) return true; if (f.other) return false; }
      if (t.also && f.who === undefined && on !== 'cast') { /* "~ or another creature": anyone's */ }
      const side = on === 'targeted' ? u?.controller ?? h.p : h.p;
      return (f.who !== 'you' || side === q) && (f.who !== 'opp' || side !== q) && fits(f, c, side, o.card) && (u ? stands(f, u, on === 'dies', (v) => g.power(h.p, v), g.has, (v) => g.tough(h.p, v)) : on === 'cast' ? f.token !== true && suits(f, c, h.p, o.card) : on === 'sacrifice' ? f.token !== true : stands(f, undefined, true, never, no, never));
    };
    if (h.units) { const k = h.units.filter((u) => test(u.card, u)).length; return t.batch ? Number(k >= Math.max(1, t.min ?? 1)) : k; }
    if (!test(h.piece ?? h.unit?.card, h.unit)) return 0;
    if (t.batch) { const w = h.lot ?? wave; if (waves.get(t) === w && onceWave.get(o.card) === w) return 0; waves.set(t, w); onceWave.set(o.card, w); }
    return 1;
  }
  const onceWave = new WeakMap<Piece, number>();
  /** Whether a spell targets a creature, and one the caster would want helped. */
  function aimsAt(c: Piece | undefined, own: boolean): boolean {
    if (!c) return false; if (!c.prog?.spell.length) return own ? !!c.pump || c.kind === 'aura' : !!c.pump || c.kind === 'aura' || ['destroy', 'exile', 'path', 'bounce', 'duel', 'answer', 'rift'].includes(c.kind);
    const look = (es: Effect[]): boolean => es.some((e) => { const on = 'on' in e ? e.on : e.do === 'damage' ? e.to : undefined; if (typeof on === 'object' && 'target' in on && on.target.types.some((t) => t === 'creature' || t === 'permanent')) return !own || (on.target.who !== 'opp' && !HARM.has(e.do) && !(e.do === 'pump' && !!e.minus)); return e.do === 'choose' ? e.modes.some(look) : e.do === 'if' || e.do === 'later' ? look(e.then) : false; });
    return look(c.prog.spell);
  }
  /** An effect lands on something: whoever cares about being targeted hears of it, and pointing at an opponent is a crime. */
  function point(p: Player, on: On, x: Context, harm: boolean, better?: (r: ObjectRef) => number): ObjectRef[] {
    const refs = pick(p, on, x, harm, better); if (!refs.length && typeof on === 'object' && 'target' in on) x.that = undefined; if (refs[0]?.card) x.last = refs[0].card; if (typeof on !== 'object' || !('target' in on)) return refs;
    for (const r of refs) { if (r.q !== p) x.guilty = true; if (r.unit && !x.told) fire('targeted', { p, unit: r.unit, piece: r.card }); }
    return refs.filter((r) => !r.unit || r.q.board.includes(r.unit));
  }

  /** Whether an ability is worth using now, and for whom. */
  function useful(p: Player, a: Active, o: Own): number {
    const x: Context = { card: o.card, unit: o.unit, x: a.cost.x ? Math.max(1, g.most(p, a.cost, o)) : 0, gone: a.cost.sac ? fuel(p, a.cost, o)[0]?.unit : undefined }, v = total(a.effects, p, x);
    let cost = (a.cost.sacSelf ? Math.max(1, o.card.cost * 0.8 + (o.unit ? g.power(p, o.unit) * 0.5 : 0)) : 0) + (a.cost.discard ?? 0) * 1.8 + (a.cost.life ?? 0) * 0.3 + (a.cost.counters ?? 0) + (a.cost.spread ?? 0) + (a.cost.wound ? (o.unit && g.tough(p, o.unit) <= 1 ? 9 : 1.2) : 0) + (a.cost.crowd ? g.crowd(p, a.cost, o).reduce((k, u) => k + (p.turn && g.ready(p, u) ? 0.3 + g.power(p, u) * 0.6 : 0.1), 0) : 0);
    if (a.cost.team && o.unit) cost += g.team(p, a.cost.team, o).reduce((k, u) => k + (p.turn && g.ready(p, u) ? 0.4 + g.power(p, u) * 0.8 : 0.1), 0);
    if (a.cost.blight) { const u = g.withers(p, a.cost.blight); cost += !u ? 9 : g.tough(p, u) <= a.cost.blight ? (u.token ? 1 : 1 + g.power(p, u) + u.card.cost * 0.4) : a.cost.blight * 0.9; } if (a.cost.evidence || a.cost.forage) cost += 0.3; if (a.cost.craft) cost += 1;
    if (a.cost.sac) { const gone = fuel(p, a.cost, o); if (gone.length < (a.cost.sacN ?? 1)) return -1; for (const r of gone) cost += r.unit?.token || !r.card ? 1 : r.card.kind === 'land' ? (p.lands > 7 ? 2 : 5) : Math.max(2, r.score * 0.8); }
    if ((a.cost.life ?? 0) >= p.life) return -1;
    if (o.card.cmd && a.cost.sacSelf) return -1;
    // A creature that taps for an ability doesn't attack.
    if (a.cost.tap && o.unit) cost += g.power(p, o.unit) * 0.35;
    return v - cost;
  }
  const uses = new WeakMap<Active, [number, number]>(), used = new WeakMap<Active, number>(), done = new WeakMap<object, Set<Active>>();
  /** Use the best ability there's mana for. False when nothing is worth it. */
  function act(p: Player): boolean {
    if (!p.watching || g.stopped()) return false;
    const options: { a: Active; o: Own; v: number; xs?: number }[] = [], inert = p.table.some((q) => !q.out && ruled(q, 'inert'));
    const loan = lending(p); for (const o0 of own(p)) for (const a of o0.card.artifact && inert ? [] : loan ? [...(o0.card.prog?.actives ?? []), ...lentTo(p, o0).flatMap((l) => l.actives)] : o0.card.prog?.actives ?? []) { const u0 = a.host ? hostOf(p, o0.card) : a.mate ? mateOf(p, o0.card) : undefined, o: Own = a.host || a.mate ? { card: u0?.card ?? o0.card, unit: u0 } : o0; if ((a.host || a.mate) && (!u0 || u0.controller !== p)) continue; if (a.from || a.timing || (typeof a.once === 'number' ? uses.get(a)?.[0] === turn && uses.get(a)![1] >= a.once : a.once && used.get(a) === turn) || (a.ever && done.get(o.unit ?? o.card)?.has(a))) continue; if (a.cost.tally && tallied(o.card) < a.cost.tally) continue; if (a.cost.sacX) { const all = fuel(p, { ...a.cost, sac: a.cost.sacX, sacN: 99 }, o).length, foe = g.rivals(p).flatMap((q) => q.board.filter((u) => !g.has(u, 'hexproof') && !g.has(u, 'shroud') && g.tough(q, u) - u.damage <= all).map((u) => ({ q, u }))).sort((a, b) => g.power(b.q, b.u) - g.power(a.q, a.u))[0]; if (foe) { const xs = Math.max(1, g.tough(foe.q, foe.u) - foe.u.damage), v = 1 + g.power(foe.q, foe.u) * 1.2 - xs; if (v > 0.4) options.push({ a: { ...a, cost: { ...a.cost, sac: a.cost.sacX, sacN: xs, sacX: undefined } }, o, v, xs }); } continue; } if (a.cost.tap && (o.unit ? !(g.ready(p, o.unit) || (o.unit.sick && !o.unit.tapped && ruled(p, 'quickTap'))) : o.spent || tapped.get(o.card) === key(p))) continue; if (a.cost.untap && !(o.unit?.tapped && !o.unit.sick)) continue; if (!holds(p, a.cond, o.card)) continue; if (a.effects.every((e) => e.do === 'mana') && !(a.once && p.hand.some((c) => c.kind !== 'land' && c.cost > 1))) continue; if (a.cost.crowd && a.effects.every((e) => e.do === 'pump' && e.on === 'self' && !e.p && !e.t && e.keys.every((k) => o.unit && g.has(o.unit, k)))) continue; const v = useful(p, a, o); if (v > 0.4) options.push({ a, o, v }); }
    for (const o of own(p)) if (o.card.prog?.next) options.push({ a: { cost: o.card.prog.next.cost, effects: [{ do: 'level' }] }, o, v: 4 });
    if (p.table.some((q) => !q.out && ((q !== p && ruled(q, 'stillBodies')) || ruled(q, 'stillAll')))) for (let i = options.length - 1; i >= 0; i--) if (options[i].o.unit) options.splice(i, 1);
    for (const card of p.graveyard) for (const a of card.prog?.actives ?? []) if (a.from === 'grave' && !a.timing && holds(p, a.cond, card)) { const v = a.effects.every((e) => e.do === 'selfHand' || e.do === 'selfField') ? 2 : total(a.effects, p, { card }) - (a.cost.lift ? 2 : 0); if (v > 0.4) options.push({ a, o: { card }, v }); }
    if (p.turn) for (const card of p.command) for (const a of card.prog?.actives ?? []) if (a.from === 'command') options.push({ a, o: { card }, v: 3 + card.cost * 0.3 });
    if (p.turn) for (const card of p.hand) for (const a of card.prog?.actives ?? []) if (a.from === 'hand' && !a.timing && holds(p, a.cond, card)) { const v = useful(p, a, { card }) - (card.kind === 'land' ? (p.lands < 5 ? 9 : 0) : card.cost <= p.lands + 1 ? g.worth(p, card) * 0.7 : 0.5); if (v > 0.4) options.push({ a, o: { card }, v }); }
    for (const { a: a0, o, xs } of options.sort((x, y) => y.v - x.v)) {
      const a = a0.less === undefined ? a0 : { ...a0, cost: { ...a0.cost, mana: Math.max(a0.cost.needs.length, a0.cost.mana - fixed(p, a0.less, o.card)) } };
      if (!g.canPay(p, a.cost, o)) continue;
      if (++spent > 1500) { g.loop(); return false; }
      const size = a.cost.x ? g.most(p, a.cost, o) : 0; if (a.cost.x && !size) continue;
      const unit = o.unit, last = unit && g.power(p, unit); const gone = g.pay(p, a.cost.x ? { ...a.cost, mana: a.cost.mana + size * a.cost.x } : a.cost, o); if (!gone) continue; if (unit) unit.last = last;
      if (a.cost.tap && !unit) tapped.set(o.card, key(p)); used.set(a0, turn); if (typeof a.once === 'number') { const had = uses.get(a0); uses.set(a0, [turn, had?.[0] === turn ? had[1] + 1 : 1]); } if (a.ever) { const on = unit ?? o.card; (done.get(on) ?? done.set(on, new Set()).get(on)!).add(a0); }
      g.log(a.spell ? `${p.id} casts ${a.spell}, prepared by ${o.card.name}.` : a.from === 'grave' && o.card.spell ? `${p.id} casts ${o.card.name} from the graveyard.` : `${p.id} activates ${o.card.name}.`); if (a.cost.tally) tallies.set(o.card, tallied(o.card) - a.cost.tally); run(p, a.effects, { card: o.card, unit, x: xs ?? size, gone: gone === true ? undefined : gone }); g.casualties(); return true;
    }
    return false;
  }
  /** What a permanent's more particular mana abilities would give right now, best first. */
  function yielded(p: Player, card: Piece, unit: Unit | undefined, tap: boolean): { y: Yield; n: number; fuel?: ObjectRef }[] {
    return (card.prog?.yields ?? []).flatMap((y) => { if (y.tap !== tap || !holds(p, y.cond, card) || (y.life ?? 0) >= p.life - 3 || (y.tally && tallied(card) < y.tally) || (y.plus && (unit?.plus ?? 0) < y.plus) || (y.energy && p.energy < y.energy) || (y.mill && p.library.length < 12) || (y.discard && !p.hand.some((c) => c.kind === 'land' ? p.lands > 5 : c.cost > p.lands + 3)) || (!tap && y.crowd && crowded(p, y).length < y.crowd)) return []; const fuel = tap && y.sac && y.sac !== 'self' ? spares(p, y, card)[0] : undefined; if (tap && y.sac && y.sac !== 'self' && !fuel) return []; const n = amount(p, y.amount, { card, unit, gone: fuel?.unit }); return n > 0 ? [{ y, n: Math.min(n, 60), ...(fuel ? { fuel } : {}) }] : []; }).sort((a, b) => Number(!!a.y.sac) - Number(!!b.y.sac) || Number(!!a.y.life) - Number(!!b.y.life) || (b.n - b.y.cost) - (a.n - a.y.cost));
  }
  /** Untapped creatures that could be tapped for one, the least useful first. */
  const crowded = (p: Player, y: Yield) => p.board.filter((u) => !u.tapped && (!y.crowdOf || (fits(y.crowdOf, u.card, p) && (y.crowdOf.token === undefined || !!u.token === y.crowdOf.token))) && (u.sick || g.has(u, 'defender') || g.power(p, u) < 2)).sort((a, b) => Number(!!a.card.colors) - Number(!!b.card.colors) || g.power(p, a) - g.power(p, b));
  /** Everything about using one that isn't the mana. */
  function harvest(p: Player, y: Yield, card: Piece, unit?: Unit, fuel?: ObjectRef) {
    if (y.tally) tallies.set(card, tallied(card) - y.tally); if (y.plus && unit) unit.plus -= y.plus; if (y.energy) p.energy -= y.energy; if (y.discard) g.discard(p, 1); if (!y.tap && y.crowd) for (const u of crowded(p, y).slice(0, y.crowd)) u.tapped = true; if (y.mill) g.mill(p, y.mill);
    if (y.also) run(p, y.also, { card, unit }); if (y.sac === 'self') { const o = [...own(p)].find((o) => (unit ? o.unit === unit : o.card === card)); if (o) g.leave(p, o); } else if (fuel) g.giveUp(p, fuel, card.name);
  }
  /** Things this would give up for mana: only what the pilot won't miss. */
  const spares = (p: Player, y: Yield, card: Piece): ObjectRef[] => (y.sac && y.sac !== 'self' ? fuel(p, { needs: [], mana: 0, sac: y.sac, sacN: 6 }, { card }).filter((r) => (r.unit ? r.unit.token && !r.unit.card.colors && g.power(p, r.unit) <= 2 : r.card?.kind === 'resource' || r.card?.phantom)) : []);
  /** The extra costs worth paying as this is cast, on top of what it costs already. */
  function additions(p: Player, c: Piece, x: number, payable: (needs: number[], mana: number) => boolean): { list: { a: Addition; n: number }[]; needs: number[]; mana: number; v: number } {
    const out = { list: [] as { a: Addition; n: number }[], needs: [] as number[], mana: 0, v: 0 }, s = c.prog!, ctx = (): Context => ({ card: c, x }), base = total(s.spell, p, ctx());
    const gain = (a: Addition): number => {
      if (a.effects) return total(a.effects, p, ctx()); if (a.copy) return base; if (a.buy) return 2.5; if (a.modes) { const e = s.spell[0] as Extract<Effect, { do: 'choose' }>; return total([{ ...e, n: a.modes === 'all' ? e.modes.length : e.n + 1, upTo: true }], p, ctx()) - base; }
      const was = kicks.get(c); kicks.set(c, 1); try { return (c.spell ? total(s.spell, p, ctx()) - base : s.triggers.filter((t) => t.cond?.is === 'kicked' || JSON.stringify(t.effects).includes('kicked')).reduce((k, t) => k + total(t.effects, p, { ...ctx(), nth: 1 }), 0) || 2); } finally { if (was === undefined) kicks.delete(c); else kicks.set(c, was); }
    };
    for (const { a, v } of s.extras!.map((a) => ({ a, v: gain(a) })).sort((x, y) => y.v - x.v)) {
      if (v <= 0.3 || (s.spree === 'one' && out.list.length)) continue; let n = 0;
      if (!a.many && !g.canPay(p, { ...a.cost, needs: [], mana: 0 }, { card: c })) continue;
      if (a.cost.sac) { const f = fuel(p, a.cost, { card: c })[0]; if (!f || (f.unit?.token || !f.card ? 1 : f.score * 0.9) > v) continue; } if ((a.cost.life ?? 0) >= p.life - 5 || (a.cost.discard ?? 0) >= p.hand.length) continue;
      const most = a.many ? Math.min(20, a.modes ? (s.spell[0] as Extract<Effect, { do: 'choose' }>).modes.length - 1 : 20) : 1;
      while (n < most && (!a.modes || !n || gainMore(s, n + 1, p, ctx())) && payable([...out.needs, ...a.cost.needs], out.mana + a.cost.mana)) { out.needs.push(...a.cost.needs); out.mana += a.cost.mana; n++; if (!a.cost.mana && !a.cost.sac) break; }
      if (n) { out.list.push({ a, n }); out.v += v * n; }
    }
    return out;
  }
  const gainMore = (s: NonNullable<Piece['prog']>, n: number, p: Player, x: Context) => { const e = s.spell[0] as Extract<Effect, { do: 'choose' }>; return e.modes.filter((m) => total(m, p, x) > 0).length > n; };
  /** What a spell does, with what was paid for on top. */
  function spelled(c: Piece, list: { a: Addition; n: number }[]): Effect[] {
    const s = c.prog!; if (s.spree) return s.extras!.filter((a) => list.some((l) => l.a === a)).flatMap((a) => a.effects!); const m = list.find((l) => l.a.modes); if (!m) return s.spell;
    const [e, ...rest] = s.spell as [Extract<Effect, { do: 'choose' }>, ...Effect[]]; return [{ ...e, n: m.a.modes === 'all' ? e.modes.length : e.n + m.n, upTo: true }, ...rest];
  }
  const tapped = new WeakMap<Piece, number>(), key = (p: Player) => p.stats.turns * 8 + g.all.indexOf(p);
  /** Whether casting it now does anything for the pilot. */
  function spellWorth(p: Player, c: Piece, x: number): number {
    const e = c.prog!.spell[0], v = hope(p, c, x); if (p.plain || v <= 0) return v;
    // Mana is only worth a card when it pays for something that couldn't be cast otherwise.
    if (e?.do === 'mana' && c.prog!.spell.length === 1) { const n = amount(p, e.n, { card: c, x }) * Math.max(1, e.colors.length) - c.cost, now = p.sources.filter((s) => !s.spent).length; return n > 0 && p.hand.concat(p.command).some((d) => d !== c && d.kind !== 'land' && !d.instant && d.cost > now && d.cost <= now + n) ? v : -1; }
    // A full hand is a reason to use what there is.
    if (p.hand.length >= 7) return Math.max(v, (e?.do === 'damage' ? 0.6 : 0)); return v;
  }
  function hope(p: Player, c: Piece, x: number): number { return total(c.prog!.spell, p, { card: c, x, gone: c.prog!.extraSac && fuel(p, { needs: [], mana: 0, sac: c.prog!.extraSac, sacN: 1 }, { card: c })[0]?.unit }); }
  /** What would be given up for a cost, cheapest first. */
  function fuel(p: Player, cost: Cost, o: Own): ObjectRef[] {
    if (!cost.sac) return [];
    const f = cost.sac, value = (r: ObjectRef) => (r.unit?.token ? -20 : 0) + (r.card?.kind === 'land' ? 3 : 0) + (r.card?.prog?.triggers.some((t) => t.on === 'dies' && t.self) ? -4 : 0) + r.score;
    return g.objects(p, [p]).filter((r) => !r.card?.cmd && r.card !== (f.other || cost.tap || cost.sacSelf ? o.card : undefined) && matches({ ...f, other: undefined }, r, p, { card: o.card })).sort((a, b) => value(a) - value(b)).slice(0, cost.sacN ?? 1);
  }
  /** Cards in the graveyard that can pay for something, least useful first. */
  const buried = (p: Player, cost: Cost, o: Own) => (cost.grave ? p.graveyard.filter((c) => c !== o.card && suits(cost.grave!.filter, c, p, o.card)).sort((a, b) => g.worth(p, a) - g.worth(p, b)).slice(0, cost.grave.n) : []);
  /** Whether an ability of this permanent can be used right now, apart from its cost. */
  const able = (p: Player, a: Active, o: Own) => !a.mate && !(a.cost.tap && (o.unit ? !g.ready(p, o.unit) : o.spent || tapped.get(o.card) === key(p))) && holds(p, a.cond, o.card) && !(typeof a.once === 'number' ? uses.get(a)?.[0] === turn && uses.get(a)![1] >= a.once : a.once && used.get(a) === turn);
  function settle(p: Player, a: Active, o: Own): boolean {
    if (!g.canPay(p, a.cost, o) || ++spent > 3000 || !g.pay(p, a.cost, o)) return false;
    if (a.cost.tap && !o.unit) tapped.set(o.card, key(p)); used.set(a, turn); if (typeof a.once === 'number') { const had = uses.get(a); uses.set(a, [turn, had?.[0] === turn ? had[1] + 1 : 1]); } if (a.cost.tally) tallies.set(o.card, tallied(o.card) - a.cost.tally); return true;
  }
  /** Something that can stop all combat damage: an ability on the table, or an instant from the hand. */
  function fog(p: Player): string | undefined {
    for (const o of own(p)) for (const a of o.card.prog?.actives ?? []) if (a.effects[0]?.do === 'fog' && !a.from && able(p, a, o) && settle(p, a, o)) { run(p, a.effects.slice(1), { card: o.card, unit: o.unit }); return o.card.name; }
    for (const c of p.hand) if (c.instant && c.kind === 'text' && !c.proxy && c.prog!.spell.some((e) => e.do === 'fog') && g.respond(p, c)) { run(p, c.prog!.spell.filter((e) => e.do !== 'fog'), { card: c }); return c.name; }
    return;
  }
  const fights = (es: Effect[]): boolean => es.some((e) => { const on = 'on' in e ? e.on : e.do === 'damage' ? e.to : undefined, f = typeof on === 'object' ? ('target' in on ? on.target : on.every) : undefined; return !!f && !!(f.attacking || f.fighting || f.blocking) || (e.do === 'choose' && e.modes.some(fights)) || (e.do === 'if' && fights(e.then)); });
  /** Instants and abilities that only mean something in the middle of a fight. One at a time, while there's something worth doing. */
  function ambush(p: Player, rival: Player): boolean {
    if (!p.watching || p.out || g.stopped()) return false; let best: { v: number; go: () => boolean } | undefined;
    const offer = (v: number, go: () => boolean) => { if (v > (best?.v ?? 1.2)) best = { v, go }; };
    for (const c of p.hand) {
      if (c.instant && c.kind === 'text' && !c.proxy && !c.prog!.x && !c.prog!.extraSac && !c.prog!.extraDiscard && fights(c.prog!.spell)) offer(total(c.prog!.spell, p, { card: c }), () => g.respond(p, c, rival) && (run(p, c.prog!.spell, { card: c }), true));
      for (const a of c.prog?.actives ?? []) if (a.from === 'hand' && fights(a.effects)) offer(total(a.effects, p, { card: c }) - 1, () => settle(p, a, { card: c }) && (g.log(`${p.id} uses ${c.name} from the hand.`), run(p, a.effects, { card: c }), true));
    }
    for (const o of own(p)) for (const a of o.card.prog?.actives ?? []) if (!a.from && !a.cost.x && fights(a.effects) && able(p, a, o) && g.canPay(p, a.cost, o)) offer(total(a.effects, p, { card: o.card, unit: o.unit }) - (a.cost.sacSelf ? 2 : 0), () => settle(p, a, o) && (g.log(`${p.id} activates ${o.card.name}.`), run(p, a.effects, { card: o.card, unit: o.unit }), true));
    if (!best || !best.go()) return false; g.casualties(); return true;
  }
  /** Something that saves a creature about to be destroyed, or that would take the damage off it. */
  function rescue(p: Player, u: Unit): string | undefined {
    if (!p.watching || p.out) return; const over = u.damage - g.tough(p, u) + 1;
    const helps = (e: Effect | undefined, x: Context): boolean => { if (!e) return false; if (e.do === 'brace') return pick(p, e.on === 'that' ? 'self' : e.on, x, false).some((r) => r.unit === u) || (typeof e.on === 'object' && 'target' in e.on && pick(p, { every: { ...e.on.target, who: 'you' } }, x, false).some((r) => r.unit === u)); if (e.do === 'cheat') return !u.token && !u.reborn && !!pick(p, typeof e.on === 'object' && 'target' in e.on ? { every: { ...e.on.target, who: 'you' } } : e.on, x, false).some((r) => r.unit === u); if (e.do === 'pump' && e.keys.includes('indestructible') && !e.minus) return pick(p, typeof e.on === 'object' && 'target' in e.on ? { every: { ...e.on.target, who: 'you' } } : e.on, x, false).some((r) => r.unit === u); if (e.do === 'fend') return !u.fatal && over > 0 && amount(p, e.n, x) >= over && (e.to === 'any' || e.to === 'creature' || (e.to === 'self' && x.unit === u)); return e.do === 'choose' && e.n === 1 && e.modes.some((m) => m.length === 1 && helps(m[0], x)); };
    for (const o of own(p)) for (const a of o.card.prog?.actives ?? []) if (!a.from && !a.cost.x && helps(a.effects[0], { card: o.card, unit: o.unit }) && !(a.cost.sacSelf && o.unit === u) && able(p, a, o) && !(a.cost.sac && fuel(p, a.cost, o).some((r) => r.unit === u || (r.unit && !r.unit.token && r.score >= g.power(p, u) + 1))) && settle(p, a, o)) { const e = a.effects[0]; if (e.do === 'pump' || e.do === 'cheat') run(p, a.effects, { card: o.card, unit: o.unit, just: u }); if (e.do === 'cheat') return; return o.card.name; }
    if (g.power(p, u) + u.card.cost >= 3) for (const c of p.hand) if (c.instant && c.kind === 'text' && !c.proxy && !c.prog!.x && !c.prog!.extraSac && helps(c.prog!.spell[0], { card: c }) && g.respond(p, c)) { const e = c.prog!.spell[0]; run(p, e.do === 'pump' || e.do === 'cheat' ? c.prog!.spell : c.prog!.spell.slice(1), { card: c, just: u }); if (e.do === 'cheat') { p.stats.saves++; return; } return c.name; }
    return;
  }
  /** An instant or ability that gets a creature out of the way of something aimed at it, or stops that altogether. */
  function dodge(p: Player, u: Unit, rival: Player, dies: boolean): boolean {
    if (!p.watching || p.out || g.power(p, u) + u.card.cost < 3) return false;
    const mine = (on: On, x: Context) => on === 'self' ? x.unit === u : on === 'host' ? hostOf(p, x.card) === u : typeof on === 'object' && pick(p, 'target' in on ? { every: { ...on.target, who: 'you' } } : on, x, false).some((r) => r.unit === u) && !('target' in on && (on.target.who === 'opp' || g.has(u, 'shroud')));
    const helps = (e: Effect | undefined, x: Context): boolean => !!e && ((e.do === 'pump' && !e.minus && (e.keys.includes('hexproof') || e.keys.includes('shroud') || (dies && e.keys.includes('indestructible'))) && mine(e.on, x)) || ((e.do === 'blink' || e.do === 'away') && !u.token && mine(e.on, x)) || (e.do === 'phase' && mine(e.on, x)) || (dies && e.do === 'cheat' && !u.token && mine(e.on, x)) || (e.do === 'spoil' && fits(e.filter, u.card, p)) || (e.do === 'choose' && e.n === 1 && e.modes.some((m) => helps(m[0], x))));
    const go = (es: Effect[], x: Context) => { const e = es[0]; x.just = u; if (e.do === 'spoil') u.hex = true; else run(p, e.do === 'choose' ? [...e.modes.find((m) => helps(m[0], x))!, ...es.slice(1)] : es, x); p.stats.saves++; return true; };
    for (const o of own(p)) for (const a of o.card.prog?.actives ?? []) if (!a.from && !a.cost.x && !a.timing && helps(a.effects[0], { card: o.card, unit: o.unit }) && !(a.cost.sacSelf && (o.unit === u || o.card.cmd)) && able(p, a, o) && !(a.cost.sac && fuel(p, a.cost, o).some((r) => r.unit === u)) && settle(p, a, o)) { g.log(`${p.id} answers with ${o.card.name}.`); return go(a.effects, { card: o.card, unit: o.unit }); }
    for (const c of p.hand) if (c.instant && c.kind === 'text' && !c.proxy && !c.prog!.x && !c.prog!.extraSac && helps(c.prog!.spell[0], { card: c })) return g.respond(p, c, rival) ? go(c.prog!.spell, { card: c }) : false;
    return false;
  }
  /** Something that copies the spell its controller is casting. */
  function double(p: Player, c: Piece): { n: number; back: boolean } {
    const out = { n: p.did.echo, back: false }; p.did.echo = 0; if (!p.watching || (c.kind === 'text' ? total(c.prog!.spell, p, { card: c, x: g.xOf(c) }) < 3 : c.cost < 2)) return out;
    for (const o of own(p)) for (const a of o.card.prog?.actives ?? []) { const e = a.effects[0]; if (e?.do === 'twin' && !e.next && !a.from && !a.cost.x && able(p, a, o) && !(a.cost.sacSelf && c.cost < 4) && settle(p, a, o)) { out.n++; g.log(`${p.id} copies ${c.name} with ${o.card.name}.`); } }
    for (const t of p.hand.slice()) { const e = t.prog?.spell[0]; if (t !== c && t.instant && t.kind === 'text' && !t.proxy && e?.do === 'twin' && !e.next && g.respond(p, t)) { out.n++; if (e.back) out.back = true; run(p, t.prog!.spell.slice(1), { card: t }); g.log(`${p.id} copies ${c.name} with ${t.name}.`); break; } }
    return out;
  }
  /** Damage on its way to a player, less whatever abilities can prevent. */
  function fend(p: Player, n: number, from: Piece): number {
    if (!p.watching || n <= 0) return n;
    for (const o of own(p)) for (const a of o.card.prog?.actives ?? []) { const e = a.effects[0]; if (n <= 0) return 0; if (a.from || a.effects.length > 1 || a.cost.x || !e) continue; if (e.do === 'circle' ? n < 2 || (e.colors ? !((from.printedColors ?? 0) & e.colors) : false) || (e.artifact && !from.artifact) : e.do !== 'fend' || (e.to !== 'any' && e.to !== 'you') || (!!(a.cost.mana || a.cost.sacSelf || a.cost.sac || a.cost.discard) && n < Math.min(4, p.life))) continue; if (!able(p, a, o) || !settle(p, a, o)) continue; const k = e.do === 'circle' ? n : Math.min(n, amount(p, (e as { n: Amount }).n, { card: o.card, unit: o.unit })); n -= k; g.log(`${p.id} prevents ${k} damage with ${o.card.name}.`); }
    return n;
  }
  /** An ability on the table that counters a spell. */
  function foil(p: Player, top: Piece, owner: Player): { card: Piece; tax?: number; then: Effect[] } | undefined {
    if (!p.watching) return;
    for (const o of own(p)) for (const a of o.card.prog?.actives ?? []) if (a.counter && fits(a.counter.filter, top, owner) && !(a.cost.sacSelf && (top.cost < 3 || o.card.cmd)) && able(p, a, o) && settle(p, a, o)) return { card: o.card, tax: a.counter.tax, then: a.effects };
    return;
  }
  /** What a land or artifact could become this turn, if the pilot can pay for it. */
  function wakes(p: Player): { o: Own; a: Active; e: Extract<Extra, { do: 'wake' }>; go: () => boolean }[] {
    return [...own(p)].flatMap((o) => (o.unit ? [] : (o.card.prog?.actives ?? []).flatMap((a) => { const e = a.effects[0]; return e?.do === 'wake' && !a.from && !o.spent && !a.cost.tap && !a.cost.x && able(p, a, o) && g.canPay(p, a.cost, o) ? [{ o, a, e, go: () => settle(p, a, o) }] : []; })));
  }
  /** Abilities for one moment only. */
  function moment(p: Player, when: NonNullable<Active['timing']>): void {
    if (!p.watching) return;
    for (const o of own(p)) for (const a of o.card.prog?.actives ?? []) if (a.timing === when && !a.from && able(p, a, o) && useful(p, a, o) > 0.4 && settle(p, a, o)) { g.log(`${p.id} activates ${o.card.name}.`); run(p, a.effects, { card: o.card, unit: o.unit }); g.casualties(); if (p.out) return; }
    for (const card of p.hand.slice()) for (const a of card.prog?.actives ?? []) if (a.timing === when && a.from === 'hand' && used.get(a) !== turn && total(a.effects, p, { card }) > 0.4 && g.canPay(p, a.cost, { card }) && g.pay(p, a.cost, { card })) { used.set(a, turn); g.log(`${p.id} forecasts ${card.name}.`); run(p, a.effects, { card }); g.casualties(); if (p.out) return; }
    for (const card of p.graveyard.slice()) for (const a of card.prog?.actives ?? []) if (a.timing === when && a.from === 'grave' && holds(p, a.cond, card) && g.canPay(p, a.cost, { card }) && g.pay(p, a.cost, { card })) { run(p, a.effects, { card }); break; }
  }
  return { counted: (c: Piece) => { const n = tallied(c); tallies.delete(c); return n; }, yielded, harvest, spares, additions, spelled, annex: (p: Player, r: ObjectRef) => g.steal(p, r), ambush, rescue, dodge, double, fend, foil, wakes, moment, fog, run, fire, act, buried, fuel, amount, spellWorth, total, newWave: () => ++wave, isTapped: (p: Player, c: Piece) => tapped.get(c) === key(p) };
}
