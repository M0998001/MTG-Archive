// Deck analysis and card suggestions.
import { CARD, COLOR_BIT, COLORS, colorsOf, frontType, isExtra, landOnBack, subtypes, type Card, type CardDB } from './cards.ts';
import { allowedInDeck, copyLimit, deckIdentity, resolve, RULES, ruleFor, type Resolved } from './formats.ts';
import { bitCount, manaSymbols, textOf } from './query.ts';
import { purpose } from './purposes.ts';
import type { Deck } from '../store/types.ts';

export const ROLES = {
  land: { name: 'Lands', one: 'land' },
  ramp: { name: 'Ramp', one: 'ramp' },
  draw: { name: 'Card draw', one: 'card draw' },
  removal: { name: 'Removal', one: 'removal' },
  wipe: { name: 'Board wipes', one: 'board wipe' },
  counter: { name: 'Counterspells', one: 'counterspell' },
  tutor: { name: 'Tutors', one: 'tutor' },
  protection: { name: 'Protection', one: 'protection' },
  recursion: { name: 'Recursion', one: 'recursion' },
} as const;
export type Role = keyof typeof ROLES;

const THEME_NAME: Record<string, string> = {
  tokens: 'Tokens', counters: '+1/+1 counters', sacrifice: 'Sacrifice', lifegain: 'Life gain', graveyard: 'Graveyard', reanimator: 'Reanimator',
  artifacts: 'Artifacts', enchantments: 'Enchantments', equipment: 'Equipment', auras: 'Auras', spells: 'Instants and sorceries', lands: 'Lands',
  blink: 'Blink', mill: 'Mill', discard: 'Discard', draw: 'Drawing cards', burn: 'Direct damage', attacking: 'Attacking', energy: 'Energy',
  poison: 'Poison', vehicles: 'Vehicles', legends: 'Legendary cards', planeswalkers: 'Planeswalkers', theft: 'Stealing cards', copying: 'Copying creatures',
  power: 'High power', flying: 'Flying', treasure: 'Treasure', grouphug: 'Group hug',
};
export const themeName = (t: string) => THEME_NAME[t] ?? t;

/** What a deck of this size usually wants. These are rules of thumb, not requirements. */
function targets(format: string): Partial<Record<Role, number>> {
  const r = ruleFor(format);
  if (r.size === 100) return { land: 37, ramp: 10, draw: 10, removal: 9, wipe: 3 };
  if (r.command) return { land: 24, ramp: 5, draw: 6, removal: 6, wipe: 2 };
  return { land: 24, removal: 8 };
}

const SPELL_ROLES: Role[] = ['ramp', 'draw', 'removal', 'wipe', 'counter', 'tutor', 'protection', 'recursion'];
export function rolesOf(db: CardDB, c: Card): Role[] {
  const out: Role[] = [];
  if (/\bLand\b/.test(frontType(c))) out.push('land');
  // A land that taps for mana, or a land with a spell-like ability, still fills a land slot first.
  if (c.tags.length) for (const r of SPELL_ROLES) if (!(out[0] === 'land' && r === 'ramp') && purpose(r)!.why(db, c) !== undefined) out.push(r);
  // It counts toward the deck's lands, but it's a spell first.
  if (landOnBack(c)) out.push('land');
  return out;
}
export function themesOf(db: CardDB, c: Card): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of c.tags) {
    const [kind, name] = db.tags[t].split(':');
    if (kind === 'pays') m.set(name, (m.get(name) ?? 0) + 1);
    else if (kind === 'makes') m.set(name, (m.get(name) ?? 0) + 0.6);
  }
  const type = c.type;
  const add = (n: string, w: number) => m.set(n, (m.get(n) ?? 0) + w);
  if (/\bEquipment\b/.test(type)) add('equipment', 0.6);
  if (/\bAura\b/.test(type)) add('auras', 0.5);
  if (/\bVehicle\b/.test(type)) add('vehicles', 0.6);
  if (/\bPlaneswalker\b/.test(type)) add('planeswalkers', 0.5);
  if (/\bEnchantment\b/.test(type)) add('enchantments', 0.3);
  if (/\bArtifact\b/.test(type) && !/\bLand\b/.test(type)) add('artifacts', 0.3);
  if (/\b(Instant|Sorcery)\b/.test(type)) add('spells', 0.25);
  return m;
}

const PLURAL: Record<string, string> = { elf: 'elves', dwarf: 'dwarves', wolf: 'wolves', werewolf: 'werewolves', merfolk: 'merfolk', mouse: 'mice', ox: 'oxen', sphinx: 'sphinxes', faerie: 'faeries', ally: 'allies', mercenary: 'mercenaries', harpy: 'harpies' };
const typeWord = (t: string) => new RegExp(`\\b(${t}|${PLURAL[t] ?? `${t}s`})\\b`, 'i');
const TYPE_RE = new Map<string, RegExp>();
export function mentions(c: Card, type: string): boolean {
  const t = type.toLowerCase();
  let re = TYPE_RE.get(t);
  if (!re) TYPE_RE.set(t, (re = typeWord(t)));
  // Questing Beast talking about itself isn't about Beasts.
  const text = textOf(c), name = (c.faces?.[0].name ?? c.name).split(' // ')[0].toLowerCase();
  return re.test(text) && re.test(text.replace(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), ''));
}

export interface RoleCount { role: Role; have: number; want?: number }
export interface Analysis {
  size: number;
  identity: number;
  roles: RoleCount[];
  themes: { id: string; weight: number; count: number }[];
  /** Creature type the deck is built around, if any. */
  tribe?: string;
  /** Mana symbols in costs, and lands and other cards that produce each color. */
  pips: Record<string, number>;
  sources: Record<string, number>;
  curve: number[];
  averageMv: number;
  basics: { name: string; qty: number }[];
  landsShort: number;
}

const baseCache = new WeakMap<CardDB, Map<string, number>>();
function themeBase(db: CardDB): Map<string, number> {
  let m = baseCache.get(db);
  if (!m) {
    m = new Map();
    let n = 0;
    for (const c of db.cards) {
      if (c.flags & (CARD.extra | CARD.funny)) continue;
      n++;
      for (const [t, w] of themesOf(db, c)) m.set(t, (m.get(t) ?? 0) + w);
    }
    for (const [t, w] of m) m.set(t, w / Math.max(n, 1));
    baseCache.set(db, m);
  }
  return m;
}

export function deckColors(list: Resolved[], format: string): number {
  if (ruleFor(format).command && list.some((d) => d.board === 'command')) return deckIdentity(list, format);
  return list.filter((d) => d.board !== 'maybe').reduce((m, d) => m | d.card.identity, 0);
}

export function analyze(db: CardDB, deck: Pick<Deck, 'cards' | 'format'>): Analysis {
  const list = resolve(db, deck).filter((d) => d.board === 'main' || d.board === 'command');
  const identity = deckColors(list, deck.format);
  const size = list.reduce((n, d) => n + d.qty, 0);
  const want = targets(deck.format);
  const have: Partial<Record<Role, number>> = {};
  const pips: Record<string, number> = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
  const sources: Record<string, number> = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
  const curve = new Array(8).fill(0);
  let mvSum = 0;
  let spells = 0;
  const themes = new Map<string, { w: number; n: number }>();
  const types = new Map<string, number>();
  let creatures = 0;

  for (const d of list) {
    const c = d.card;
    for (const r of rolesOf(db, c)) have[r] = (have[r] ?? 0) + d.qty;
    const isLand = /\bLand\b/.test(frontType(c));
    for (const k of [...COLORS, 'C']) if (c.produces & COLOR_BIT[k]) sources[k] += d.qty;
    if (!isLand) {
      spells += d.qty;
      mvSum += c.mv * d.qty;
      curve[Math.min(7, Math.floor(c.mv))] += d.qty;
      for (const s of manaSymbols(c.mana)) for (const k of [...COLORS, 'C']) if (s.split('/').includes(k)) pips[k] += d.qty;
    }
    const boost = d.board === 'command' ? 4 : 1;
    for (const [t, w] of themesOf(db, c)) {
      const e = themes.get(t) ?? { w: 0, n: 0 };
      e.w += w * boost * Math.min(d.qty, 4);
      e.n += d.qty;
      themes.set(t, e);
    }
    if (/Creature/.test(frontType(c))) {
      creatures += d.qty;
      for (const s of subtypes(frontType(c))) types.set(s, (types.get(s) ?? 0) + d.qty);
    }
  }

  const base = themeBase(db);
  const nonland = Math.max(8, spells);
  const ranked = [...themes]
    .map(([id, { w, n }]) => {
      const expected = (base.get(id) ?? 0.01) * nonland;
      return { id, count: n, weight: (w - expected) / Math.sqrt(expected + 1) };
    })
    // A theme needs a commander that rewards it, or several cards that share it.
    .filter((t) => t.weight > 1 && (t.count >= 3 || list.some((d) => d.board === 'command' && (themesOf(db, d.card).get(t.id) ?? 0) >= (t.count >= 2 ? 0.6 : 1))))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 4);

  // A creature type counts as the deck's tribe when the commander or several cards name it.
  let tribe: string | undefined;
  let tribeScore = 0;
  for (const [t, n] of types) {
    const named = list.filter((d) => mentions(d.card, t)).reduce((k, d) => k + (d.board === 'command' ? 6 : 1), 0);
    const share = n / Math.max(creatures, 1);
    const s = named * 2 + share * 10;
    // A few cards that make Beasts don't make a Beast deck. The commander has to care, or a fair share of the creatures have to be some.
    const led = list.some((d) => d.board === 'command' && mentions(d.card, t));
    if (((named >= 3 && (led || share >= 0.25)) || (share >= 0.5 && n >= 8)) && s > tribeScore) { tribe = t; tribeScore = s; }
  }

  // Share the missing lands between colors by how often each color appears in costs.
  const landWant = want.land ?? 0;
  const landsShort = Math.max(0, landWant - (have.land ?? 0));
  const cols = colorsOf(identity);
  const basics: { name: string; qty: number }[] = [];
  const BASIC: Record<string, string> = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
  if (landsShort && cols.length) {
    const total = cols.reduce((n, c) => n + pips[c], 0);
    let left = landsShort;
    cols.map((c) => ({ c, share: total ? pips[c] / total : 1 / cols.length })).sort((a, b) => b.share - a.share).forEach((x, i, all) => {
      const qty = i === all.length - 1 ? left : Math.min(left, Math.round(landsShort * x.share));
      left -= qty;
      if (qty) basics.push({ name: BASIC[x.c], qty });
    });
  } else if (landsShort && size) basics.push({ name: 'Wastes', qty: landsShort });

  const shown: Role[] = ['land', 'ramp', 'draw', 'removal', 'wipe', 'counter', 'tutor', 'protection', 'recursion'];
  return {
    size, identity, tribe, pips, sources, curve, basics, landsShort,
    themes: ranked,
    averageMv: spells ? mvSum / spells : 0,
    roles: shown.map((role) => ({ role, have: have[role] ?? 0, want: want[role] })),
  };
}

const creatureTypes = new WeakMap<CardDB, Set<string>>();
function typesOfCreature(db: CardDB): Set<string> {
  let s = creatureTypes.get(db);
  if (!s) {
    s = new Set();
    for (const c of db.cards) for (const line of c.type.split(' // ')) if (/Creature/.test(line)) for (const t of subtypes(line)) s.add(t);
    creatureTypes.set(db, s);
  }
  return s;
}
/** Creature types a card can't do without: ones it must sacrifice, tap or reveal to be cast, and doesn't make itself. */
export function requires(db: CardDB, c: Card): string[] {
  const cost = /As an additional cost to cast (?:this spell|[^,]+), ([^.]+)\./i.exec(c.text)?.[1];
  if (!cost) return [];
  return [...new Set(cost.match(/\b[A-Z][a-z]+/g) ?? [])].filter((w) => typesOfCreature(db).has(w) && !new RegExp(`create[^.]*\\b${w}\\b`, 'i').test(c.text.replace(cost, '')));
}

export interface Suggestion {
  card: Card;
  score: number;
  reasons: string[];
  roles: Role[];
  themes: string[];
  owned: number;
}
export interface SuggestOptions {
  owned: Map<string, number>;
  /** Only cards in the user's collection. */
  ownedOnly: boolean;
  /** Only cards there's no spare copy of, for a shopping or trading list. */
  unownedOnly?: boolean;
  role?: Role;
  theme?: string;
  limit?: number;
}

export const suggest = (db: CardDB, deck: Pick<Deck, 'cards' | 'format'>, a: Analysis, opts: SuggestOptions): Suggestion[] => mixed(ranked(db, deck, a, opts), opts.limit ?? 60);

/** Every card that could go in the deck, best first, without thinning out cards of one kind. */
export function ranked(db: CardDB, deck: Pick<Deck, 'cards' | 'format'>, a: Analysis, opts: SuggestOptions): Suggestion[] {
  const format = deck.format;
  const rule = ruleFor(format);
  const inDeck = new Map<string, number>();
  for (const d of deck.cards) if (d.board !== 'maybe') inDeck.set(d.oid, (inDeck.get(d.oid) ?? 0) + d.qty);
  const typesHere = new Map<string, number>();
  for (const d of resolve(db, deck)) if (d.board === 'main' || d.board === 'command') for (const t of subtypes(frontType(d.card))) typesHere.set(t, (typesHere.get(t) ?? 0) + d.qty);
  const needs = new Map(a.roles.map((r) => [r.role, r.want ? Math.max(0, r.want - r.have) / r.want : 0]));
  const themeW = new Map(a.themes.map((t) => [t.id, Math.min(3, t.weight / 2)]));
  const bigRank = 30000;
  const out: Suggestion[] = [];

  const pool: Iterable<Card> = opts.ownedOnly
    ? [...opts.owned.keys()].flatMap((oid) => db.card(oid) ?? [])
    : db.cards;

  for (const card of pool) {
    if (isExtra(card) || card.flags & CARD.funny ) continue;
    if (card.identity & ~a.identity) continue;
    if (!allowedInDeck(db, card, format)) continue;
    // Command Tower and its like make nothing without a commander.
    if (!rule.command && /commander['’]s color identity/i.test(card.text)) continue;
    if (copyLimit(card, rule) === Infinity && /Basic/.test(card.type)) continue;
    const owned = opts.owned.get(card.oid) ?? 0;
    // Another copy of something already in the deck is worth suggesting, up to the limit and what the user has.
    const using = inDeck.get(card.oid) ?? 0;
    const limit = copyLimit(card, rule, !!RULES[format] && db.legality(card, format) === 'restricted');
    if (using >= limit || (opts.ownedOnly && owned <= using) || (opts.unownedOnly && owned > using)) continue;

    // Not much use if the deck can't pay for it.
    if (requires(db, card).some((t) => (typesHere.get(t) ?? 0) < 4)) continue;

    const roles = rolesOf(db, card);
    if (opts.role && !roles.includes(opts.role)) continue;
    const themes = themesOf(db, card);
    if (opts.theme && !(opts.theme === 'tribe' ? a.tribe && (subtypes(card.type).includes(a.tribe) || mentions(card, a.tribe)) : (themes.get(opts.theme) ?? 0) >= 0.5)) continue;

    const reasons: string[] = [];
    let s = 0;
    if (using) {
      s += 0.6;
      const more = Math.min(limit - using, opts.ownedOnly ? owned - using : limit - using);
      reasons.push(`${using} in the deck, room for ${more}${owned > using ? ` more. You have ${owned - using} to spare` : ' more'}`);
    }
    const isLand = /\bLand\b/.test(frontType(card));
    if (isLand) {
      const makes = bitCount(card.produces & a.identity);
      const colors = bitCount(a.identity);
      if (!opts.role && a.landsShort === 0) continue;
      s += 0.5 + (colors > 1 && makes > 1 ? makes * 0.8 : 0);
      if (makes > 1) reasons.push(makes >= colors && colors > 1 ? 'Makes all your colors' : `Makes ${makes} of your colors`);
      if (/enters tapped\.|enters the battlefield tapped\./i.test(card.text)) s -= 0.8;
    }
    // Count the job the deck needs most, plus a little for versatility. Adding jobs up would favor cards that do a bit of everything.
    const jobs = roles.filter((r) => r !== 'land').map((r) => ({ r, need: needs.get(r) ?? 0 })).sort((x, y) => y.need - x.need);
    if (jobs.length) {
      const top = jobs[0];
      if (top.need > 0) {
        const info = a.roles.find((x) => x.role === top.r)!;
        // Commander decks need a mix of jobs done. A 60-card deck mostly wants more of its own plan.
        s += rule.command ? 0.8 + top.need * 1.4 : 0.3 + top.need * 0.5;
        reasons.push(`Adds ${ROLES[top.r].one} (you have ${info.have}, aim for ${info.want})`);
      }
      s += 0.15 * (jobs.length - 1);
    }
    // In 60-card formats, more of what the deck already does matters more than cards that reward it.
    if (!rule.command) for (const t of card.tags) { const n = db.tags[t]; if (n.startsWith('makes:')) themes.set(n.slice(6), 1.3); }
    if (!rule.command && /\b(Instant|Sorcery)\b/.test(card.type)) themes.set('spells', Math.max(1, themes.get('spells') ?? 0));
    const fits = [...themes].map(([t, w]) => ({ t, w, s: Math.min(2, (themeW.get(t) ?? 0) * Math.min(w, 1.6)) })).filter((x) => x.s > 0).sort((x, y) => y.s - x.s);
    const hitThemes = fits.filter((x) => x.w >= 0.5).map((x) => x.t);
    if (fits.length) s += fits[0].s + 0.35 * (fits[1]?.s ?? 0);
    if (hitThemes.length) reasons.push(`Fits your ${hitThemes.slice(0, 2).map((t) => themeName(t).replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase())).join(' and ')} theme`);
    if (a.tribe) {
      const is = subtypes(frontType(card)).includes(a.tribe);
      const names = mentions(card, a.tribe);
      if (names) { s += 2.2 + (is ? 0.6 : 0); reasons.unshift(`Supports ${pluralType(a.tribe)}`); }
      else if (is) { s += 1.3; reasons.unshift(`Is a${/^[AEIOU]/.test(a.tribe) ? 'n' : ''} ${a.tribe}`); }
    }
    // How widely a card is played in Commander. It says less about other formats, so it counts for less there.
    const rank = card.rank ?? bigRank;
    const fame = Math.max(0, 1 - Math.log10(rank + 25) / Math.log10(bigRank));
    s += (rule.command ? 5.5 : 1.5) * fame;
    if (!rule.command) {
      // Cards worth playing in fast formats tend to be reprinted, and burn is judged by damage for its mana.
      s += 0.45 * Math.min(4, Math.log2(card.prints.length));
      const dmg = themeW.has('burn') ? /deals (\d+) damage to (?:any target|target player|each opponent|target opponent)/i.exec(card.text) : null;
      if (dmg) s += Math.min(1.8, (0.6 * +dmg[1]) / Math.max(1, card.mv));
    }
    if (!reasons.length && rank <= 600) reasons.push('Widely played in these colors');
    // Cards much pricier than the rest of the deck are harder to use, above all in fast 60-card formats.
    if (!isLand && a.averageMv) s -= Math.max(0, card.mv - a.averageMv - (rule.command ? 2 : 0.5)) * (rule.command ? 0.3 : 0.9);
    if (!opts.ownedOnly && owned) s += 0.15;
    if (!reasons.length && !opts.role && !opts.theme && !opts.ownedOnly) continue;
    if (!reasons.length) reasons.push(roles.length ? ROLES[roles[0]].name : 'Legal in your deck');
    out.push({ card, score: s, reasons, roles, themes: hitThemes, owned });
  }
  return out.sort((x, y) => y.score - x.score || x.card.index - y.card.index);
}

/** Take the best cards, but ease off a kind of card each time one is chosen, so the list isn't ten of the same thing. */
function mixed(list: Suggestion[], limit: number): Suggestion[] {
  const pool = list.slice(0, limit * 4);
  const seen = new Map<string, number>();
  const kind = (s: Suggestion) => s.roles[0] ?? s.themes[0] ?? '';
  const out: Suggestion[] = [];
  while (out.length < limit && pool.length) {
    let best = 0, top = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const v = pool[i].score - 0.12 * (seen.get(kind(pool[i])) ?? 0);
      if (v > top) { top = v; best = i; }
    }
    const [pick] = pool.splice(best, 1);
    seen.set(kind(pick), (seen.get(kind(pick)) ?? 0) + 1);
    out.push(pick);
  }
  return out;
}
const pluralType = (t: string) => { const p = PLURAL[t.toLowerCase()]; return p ? p[0].toUpperCase() + p.slice(1) : `${t}s`; };

/** Cards that do the least for the deck's plan, worst first. Used when a deck is over its size. */
export function weakest(db: CardDB, deck: Pick<Deck, 'cards' | 'format'>, a: Analysis, limit = 8): { card: Card; reason: string }[] {
  const themeW = new Map(a.themes.map((t) => [t.id, t.weight]));
  return resolve(db, deck)
    .filter((d) => d.board === 'main' && !/\bLand\b/.test(frontType(d.card)))
    .map(({ card }) => {
      const roles = rolesOf(db, card);
      let s = roles.length * 1.2;
      for (const [t, w] of themesOf(db, card)) s += Math.min(3, (themeW.get(t) ?? 0) / 2) * w;
      if (a.tribe && (subtypes(card.type).includes(a.tribe) || mentions(card, a.tribe))) s += 1.5;
      s += 2.5 * Math.max(0, 1 - Math.log10((card.rank ?? 30000) + 10) / Math.log10(30000));
      s -= Math.max(0, card.mv - 4) * 0.35;
      const reason = card.mv >= 6 ? `Costs ${card.mv} mana` : !roles.length && !(a.tribe && (subtypes(card.type).includes(a.tribe) || mentions(card, a.tribe))) && ![...themesOf(db, card).keys()].some((t) => themeW.has(t)) ? 'Outside your main themes' : 'Less widely played';
      return { card, reason, s };
    })
    .sort((x, y) => x.s - y.s)
    .slice(0, limit);
}
