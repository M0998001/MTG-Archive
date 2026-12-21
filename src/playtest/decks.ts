import type { Card, CardDB } from '../core/cards.ts';
import { checkDeck, resolve } from '../core/formats.ts';
import { bracketFloor } from '../core/power.ts';
import type { DeckCard } from '../store/types.ts';

export type List = { name: string; cards: DeckCard[] };
export type Piece = {
  name: string; pips: number; cost: number; p: number; t: number; kind: string;
  text: string; rat: boolean; black: boolean; spell?: boolean; cmd: boolean; proxy: boolean;
};
export type Seat = { name: string; library: Piece[]; command: Piece[]; gaps: string[] };
export type Setup = { seat?: Seat; error?: string };

export function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = (t + Math.imul(t ^ t >>> 7, 61 | t)) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export function shuffle<T>(cards: T[], rnd: () => number) {
  const a = cards.slice();
  for (let i = a.length - 1; i > 0; --i) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// A positive allowlist. Never infer full rules support from a tag or a partial text match.
const effects = new Map<string, string>();
function register(kind: string, names: string) {
  for (const name of names.split('|')) effects.set(name, kind);
}
register('land', 'Plains|Swamp|Island|Forest|Mountain|Command Tower');
register('body', 'Isamaru, Hound of Konda|Yargle, Glutton of Urborg|Hare Apparent|Rat Colony|Persistent Petitioners|Talrand, Sky Summoner');
register('rock', 'Arcane Signet');
register('ring', 'Sol Ring');
register('draw2', 'Divination|Counsel of the Soratami|Inspiration|Weave Fate');
register('blood', "Night's Whisper|Sign in Blood");
register('destroy', 'Murder|Hero\'s Downfall');
register('exile', 'Swords to Plowshares');
register('wipe', 'Wrath of God|Damnation|Day of Judgment');
register('counter', 'Counterspell|Cancel');
register('anthem', 'Glorious Anthem');
register('boost', 'Inspired Charge|Fortify');
register('token', 'Raise the Alarm');
register('duel', 'Doom Blade');
register('draw3', 'Concentrate');

export function piece(c: Card, cmd = false): Piece {
  const creature = /\bCreature\b/.test(c.type);
  const numeric = /^\d+$/.test(c.power ?? '') && /^\d+$/.test(c.toughness ?? '');
  const text = c.text.trim().toLowerCase();
  const basicBody = creature && numeric && c.layout === 'normal' && !/artifact|enchantment|land/i.test(c.type)
    && !text.replace(/\([^()]*\)/g, '').replace(/\b(flying|reach|vigilance|trample|haste|lifelink)\b|[,\s.]/g, '');
  const known = effects.get(c.name) ?? (basicBody ? 'body' : undefined);
  const cost = Math.max(0, Math.ceil(c.mv));
  const fallback = /\bLand\b/.test(c.type) ? 'land' : creature ? 'body'
    : /destroy all creatures/.test(text) ? 'wipe' : /destroy target creature/.test(text) ? 'destroy'
    : /draw (two|three) cards/.test(text) ? 'draw2' : /add \{/.test(text) ? 'rock' : 'idle';
  return { name: c.name, rat: c.type.split(' ').includes('Rat'), black: !!(c.colors & 4), spell: /Instant|Sorcery/.test(c.type), pips: (c.mana.match(/[WUBRG]/g) ?? []).length, cost, kind: known ?? fallback, cmd, proxy: !known,
    p: numeric ? Number(c.power) : Math.max(1, cost - 1), t: numeric ? Number(c.toughness) : Math.max(1, cost),
    text: basicBody || !known && creature ? c.keywords.join(' ').toLowerCase() : '' };
}

export function prepare(db: CardDB, list: List): Setup {
  const cards = list.cards.filter(c => c.board !== 'maybe');
  if (cards.some(c => c.board === 'side' || !Number.isSafeInteger(c.qty) || c.qty < 1 || c.qty > 100))
    return { error: 'Remove the sideboard or correct the quantities first.' };
  const check = checkDeck(db, cards, 'commander');
  if (!check.legal || check.count !== 100 || check.unknown)
    return { error: check.issues.filter(i => i.level === 'error').map(i => i.text).slice(0, 3).join(' ') || 'Choose a legal 100-card Commander list.' };
  const seat: Seat = { name: list.name, library: [], command: [], gaps: [] };
  let colors = 0;
  for (const { card, qty, board } of resolve(db, { cards })) {
    const item = piece(card, board === 'command');
    if (item.cmd) colors |= card.identity;
    if (item.proxy) seat.gaps.push(item.name + ' → ' + item.kind);
    for (let i = 0; i < qty; i++) (item.cmd ? seat.command : seat.library).push(item);
  }
  if ((colors & (colors - 1)) !== 0) seat.gaps.push('Multiple colours → pooled mana');
  return { seat };
}

export const plans = [
  { name: 'Rabbit swarm', leader: 'Isamaru, Hound of Konda', land: 'Plains', core: 'Hare Apparent',
    support: ['Swords to Plowshares', 'Glorious Anthem', 'Inspired Charge', 'Raise the Alarm', 'Day of Judgment', 'Fortify', 'Wrath of God'] },
  { name: 'Rat pack', leader: 'Yargle, Glutton of Urborg', land: 'Swamp', core: 'Rat Colony',
    support: ['Murder', "Night's Whisper", 'Sign in Blood', 'Doom Blade', "Hero's Downfall", 'Damnation'] },
  { name: 'Empty libraries', leader: 'Talrand, Sky Summoner', land: 'Island', core: 'Persistent Petitioners',
    support: ['Counterspell', 'Divination', 'Cancel', 'Concentrate', 'Inspiration', 'Weave Fate', 'Counsel of the Soratami'] },
];

// Brackets are requested construction limits, never a damage bonus or a strength prediction.
export function generate(db: CardDB, bracket: number, seed: number, strategy: number): Setup {
  const plan = plans[strategy];
  if (!plan || !Number.isInteger(bracket) || bracket < 1 || bracket > 5) return { error: 'Unknown strategy or bracket.' };
  const rnd = random(seed);
  const cards: DeckCard[] = [];
  function add(name: string, qty = 1, board: 'main' | 'command' = 'main') {
    const c = db.byName(name);
    if (!c || db.legality(c, 'commander') !== 'legal') return false;
    cards.push({ oid: c.oid, qty, board });
    return true;
  }
  const lands = 43 - 2 * bracket + Math.floor(rnd() * 3);
  if (!add(plan.leader, 1, 'command') || !add(plan.land, lands)) return { error: 'Missing commander or lands. Try a different strategy.' };
  const identity = db.byName(plan.leader)!.identity;
  const fillers = db.cards.filter(c => c.identity === identity &&
    c.layout === 'normal' && /^Creature /.test(c.type) && !c.text && c.mv >= 2 && c.mv <= 7 &&
    c.name !== plan.core && db.legality(c, 'commander') === 'legal' && piece(c).kind === 'body');
  for (const c of shuffle(fillers, rnd).slice(0, (5 - bracket) * 5)) add(c.name);
  if (bracket >= 3) add('Sol Ring');
  if (bracket >= 2) add('Arcane Signet');
  for (const n of shuffle(plan.support, rnd).slice(0, bracket + 1)) add(n);
  if (!add(plan.core, 100 - cards.reduce((n, d) => n + d.qty, 0))) return { error: 'The strategy card is unavailable.' };
  if (bracketFloor(db, resolve(db, { cards }), []).most > bracket) return { error: 'List exceeds the requested bracket. Reroll this seat.' };
  return prepare(db, { name: plan.name + ' · B' + bracket, cards });
}
