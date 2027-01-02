// The search language. It follows Scryfall's syntax where the two overlap, and adds terms for the user's own cards.
import {
  mainType,
  CARD, COLOR_BIT, COLOR_NAME, FINISH_BIT, PRINT, RARITIES, isExtra, plain, subtypes,
  type Card, type CardDB, type Printing,
} from './cards.ts';
import type { Board, Deck, Entry } from '../store/types.ts';
import { canBeCommander } from './formats.ts';
import { purpose, purposeName } from './purposes.ts';
import { printOf } from './resolve.ts';
import { tagNames, tagsCalled } from './tags.ts';

export interface QueryEnv {
  db: CardDB;
  /** Copies owned, by oracle id. */
  owned?: Map<string, number>;
  /** Copies owned, by printing id. */
  ownedPrints?: Map<string, number>;
  /** Copies of each card used across decks, by oracle id. */
  inDecks?: Map<string, number>;
  /** Where the owner keeps a card, such as "Commander · Page 7 · Pocket 5". With a printing id, only that printing. */
  placeOf?: (oid: string, print?: string) => string | undefined;
  binderName?: (id: string | null) => string;
  /** The user's own copies, binders and decks, for searches that look through them. */
  entries?: Entry[];
  binders?: { id: string; name: string }[];
  decks?: Deck[];
  tags?: { id: string; name: string }[];
}
/** Things of the user's that a search can be built on, and that can be deleted from under it. */
export type Used = 'deck' | 'binder' | 'tag';

type Test = (c: Card, p: Printing, e?: Entry) => boolean;
interface Node { test: Test; print: boolean; /** Only true of a copy the user owns. */ mine?: boolean }
export interface Compiled {
  test: Test;
  /** True when the query asks about a specific printing, not just the card. */
  print: boolean;
  /** Plain-language notes about parts of the query that were not understood. */
  problems: string[];
  includeExtras: boolean;
  empty: boolean;
  /** Sorting and layout asked for inside the query, such as order:cmc or unique:prints. */
  view: View;
  /** Every match has to be a copy the user owns, so finish, condition and place are read from the copy itself. */
  mine: boolean;
  /** Decks, binders and tags the query names that don't exist any more. */
  missing: Used[];
}
interface View { printings?: boolean; sort?: SortKey; desc?: boolean;
  /** Each printing is its own result right now, so owning a card means owning that printing. */
  each?: boolean;
  /** How many of the matching copies there have to be, worked out once they've all been found. */
  copies?: { op: string; n: number }[];
  missing?: Used[] }

const COLOR_SETS: Record<string, string> = {
  white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G', colorless: '', colourless: '',
  azorius: 'WU', dimir: 'UB', rakdos: 'BR', gruul: 'RG', selesnya: 'GW', orzhov: 'WB', izzet: 'UR', golgari: 'BG', boros: 'RW', simic: 'GU',
  bant: 'GWU', esper: 'WUB', grixis: 'UBR', jund: 'BRG', naya: 'RGW',
  abzan: 'WBG', jeskai: 'URW', sultai: 'BGU', mardu: 'RWB', temur: 'GUR',
};

export function parseColors(v: string): number | 'multi' | null {
  const s = v.toLowerCase();
  if (s === 'm' || s === 'multi' || s === 'multicolor' || s === 'multicolour') return 'multi';
  if (s in COLOR_SETS) return maskOf(COLOR_SETS[s]);
  if (s === 'c') return 0;
  if (/^[wubrg]+$/.test(s)) return maskOf(s.toUpperCase());
  return null;
}
const maskOf = (s: string) => [...s].reduce((m, c) => m | COLOR_BIT[c], 0);
export const bitCount = (n: number) => { let k = 0; for (let m = n; m; m &= m - 1) k++; return k; };

function cmp(a: number, op: string, b: number): boolean {
  switch (op) {
    case '>': return a > b;
    case '<': return a < b;
    case '>=': return a >= b;
    case '<=': return a <= b;
    case '!=': return a !== b;
    default: return a === b;
  }
}
function cmpMask(a: number, op: string, b: number): boolean {
  switch (op) {
    case '>': return (a & b) === b && a !== b;
    case '<': return (a & ~b) === 0 && a !== b;
    case '>=': return (a & b) === b;
    case '<=': return (a & ~b) === 0;
    case '!=': return a !== b;
    default: return a === b;
  }
}

/** Power and toughness can be "*", "1+*" or "X". Those count as their fixed part. */
export function statValue(s?: string): number | null {
  if (s == null || s === '') return null;
  const n = parseFloat(s);
  return Number.isNaN(n) ? 0 : n;
}

export function manaSymbols(cost: string): string[] {
  return [...cost.matchAll(/\{([^}]+)\}/g)].map((m) => m[1].toUpperCase());
}
function parseManaValue(v: string): string[] {
  if (v.includes('{')) return manaSymbols(v);
  return (v.toUpperCase().match(/\d+|[WUBRGCXYZS]/g) ?? []);
}
function manaCounts(list: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of list) {
    if (/^\d+$/.test(s)) m.set('#', (m.get('#') ?? 0) + +s);
    else m.set(s, (m.get(s) ?? 0) + 1);
  }
  return m;
}

const lowerText = new WeakMap<Card, string>();
const lowerName = new WeakMap<Card, string>();
const lowerType = new WeakMap<Card, string>();
const memo = (w: WeakMap<Card, string>, c: Card, f: () => string) => {
  let v = w.get(c);
  if (v === undefined) w.set(c, (v = f()));
  return v;
};
export const textOf = (c: Card) => memo(lowerText, c, () => plain(c.text));
export const nameOf = (c: Card) => memo(lowerName, c, () => plain(c.name));
export const typeOf = (c: Card) => memo(lowerType, c, () => plain(c.type));

const squash = (s: string) => s.replace(/[^a-z0-9/ ]/g, '');
const squashed = new WeakMap<Card, string>();

/** Card-level tests give the same answer for every printing, so remember the last one. */
function cardNode(f: (c: Card) => boolean): Node {
  let last: Card | undefined;
  let result = false;
  return { print: false, test: (c) => (c === last ? result : ((last = c), (result = f(c)))) };
}
const printNode = (test: Test): Node => ({ print: true, test });
/** About a copy the user owns, so never true of a card on its own. */
const copyNode = (f: (e: Entry) => boolean): Node => ({ print: true, mine: true, test: (_c, _p, e) => !!e && f(e) });
/** An id from a saved search, as opposed to a name someone typed. */
const ID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;
/** What's in a deck. Cards only being considered aren't. */
export const inDeck = (d: Deck): Set<string> => new Set(d.cards.filter((c) => c.board !== 'maybe').map((c) => c.oid));
export const commandersOf = (d: Deck) => d.cards.filter((c) => c.board === 'command');

function matcher(value: string): (s: string) => boolean {
  const re = value.match(/^\/(.+)\/$/);
  if (re) {
    const r = new RegExp(re[1], 'im');
    return (s) => r.test(s);
  }
  const v = plain(value);
  return (s) => s.includes(v);
}

const PERMANENT = /creature|artifact|enchantment|land|planeswalker|battle/;

/** Copies owned: of this printing when each one is its own result, otherwise of the card in any printing. */
const copiesOf = (env: QueryEnv, view: View) => (c: Card, p?: Printing) => (view.each && p ? env.ownedPrints?.get(p.id) : env.owned?.get(c.oid)) ?? 0;

function isTest(v: string, env: QueryEnv, view: View): Node | null {
  const copies = copiesOf(env, view);
  const own = (test: Test): Node => ({ print: false, mine: true, test });
  const flag = (bit: number) => printNode((_, p) => !!(p.flags & bit));
  switch (v) {
    case 'foil': return printNode((_, p, e) => (e ? e.finish === 'foil' : !!(p.finishes & FINISH_BIT.foil)));
    case 'nonfoil': return printNode((_, p, e) => (e ? e.finish === 'nonfoil' : !!(p.finishes & FINISH_BIT.nonfoil)));
    case 'etched': return printNode((_, p, e) => (e ? e.finish === 'etched' : !!(p.finishes & FINISH_BIT.etched)));
    case 'promo': return flag(PRINT.promo);
    case 'fullart': case 'full': return flag(PRINT.fullArt);
    case 'borderless': return flag(PRINT.borderless);
    case 'showcase': return flag(PRINT.showcase);
    case 'extended': case 'extendedart': return flag(PRINT.extended);
    case 'oversized': return flag(PRINT.oversized);
    case 'textless': return flag(PRINT.textless);
    case 'old': case 'oldframe': case 'retro': return flag(PRINT.oldFrame);
    case 'reprint': return printNode((c, p) => c.prints[c.prints.length - 1] !== p.index);
    case 'firstprint': case 'firstprinting': return printNode((c, p) => c.prints[c.prints.length - 1] === p.index);
    case 'reserved': return cardNode((c) => !!(c.flags & CARD.reserved));
    case 'gamechanger': return cardNode((c) => !!(c.flags & CARD.gameChanger));
    case 'funny': return cardNode((c) => !!(c.flags & CARD.funny));
    case 'token': return cardNode((c) => /\btoken\b/.test(typeOf(c)));
    case 'extra': return cardNode(isExtra);
    case 'commander': return cardNode((c) => canBeCommander(c, 'commander'));
    case 'legendary': return cardNode((c) => typeOf(c).includes('legendary'));
    case 'permanent': return cardNode((c) => PERMANENT.test(typeOf(c)));
    case 'spell': return cardNode((c) => !/\bland\b/.test(typeOf(c).split(' // ')[0]) && !isExtra(c));
    case 'historic': return cardNode((c) => /legendary|artifact|saga/.test(typeOf(c)));
    case 'vanilla': return cardNode((c) => typeOf(c).includes('creature') && c.text === '');
    case 'dfc': case 'transform': case 'mdfc':
      return cardNode((c) => (v === 'dfc' ? ['transform', 'modal_dfc', 'meld', 'double_faced_token'].includes(c.layout) : v === 'mdfc' ? c.layout === 'modal_dfc' : c.layout === 'transform'));
    // A Saga is a card type, so a Saga on either face counts, as it does for t:saga.
    case 'saga': return cardNode((c) => /\bsaga\b/.test(typeOf(c)));
    case 'split': case 'adventure': case 'flip': case 'meld': case 'leveler':
      return cardNode((c) => c.layout === v);
    case 'multicolor': case 'multicolour': return cardNode((c) => bitCount(c.colors) > 1);
    case 'colorless': return cardNode((c) => c.colors === 0);
    case 'owned': return own((c, p) => copies(c, p) > 0);
    case 'ownedany': return cardNode((c) => (env.owned?.get(c.oid) ?? 0) > 0);
    case 'indeck': return cardNode((c) => (env.inDecks?.get(c.oid) ?? 0) > 0);
    case 'spare': return own((c, p) => copies(c, p) > 0 && (env.owned?.get(c.oid) ?? 0) > (env.inDecks?.get(c.oid) ?? 0));
    case 'placed': return copyNode((e) => !!e.place);
    case 'unsorted': return copyNode((e) => e.binder === null);
    case 'tagged': return copyNode((e) => tagNames(e, env.tags ?? []).length > 0);
    default: return null;
  }
}

function term(key: string, op: string, value: string, env: QueryEnv, problems: string[], view: View): Node | null {
  const { db } = env;
  const num = (get: (c: Card) => number | null): Node | null => {
    const other: Record<string, (c: Card) => number | null> = {
      pow: (c) => statValue(c.power), power: (c) => statValue(c.power),
      tou: (c) => statValue(c.toughness), toughness: (c) => statValue(c.toughness),
      mv: (c) => c.mv, cmc: (c) => c.mv,
    };
    const rhs = other[value.toLowerCase()];
    if (rhs) return cardNode((c) => { const a = get(c), b = rhs(c); return a !== null && b !== null && cmp(a, op, b); });
    const n = parseFloat(value);
    if (Number.isNaN(n)) { problems.push(`“${key}” needs a number, not “${value}”.`); return null; }
    return cardNode((c) => { const a = get(c); return a !== null && cmp(a, op, n); });
  };

  switch (key) {
    case 'name': case 'n': { const m = matcher(value); return cardNode((c) => m(nameOf(c))); }
    case 't': case 'type': {
      const words = value.startsWith('/') ? [value] : plain(value).split(/\s+/);
      const ms = words.map(matcher);
      return cardNode((c) => ms.every((m) => m(typeOf(c))));
    }
    case 'o': case 'oracle': case 'text': case 'fo': case 'fulloracle': {
      // "~" stands for the card's own name.
      if (value.includes('~')) {
        return cardNode((c) => textOf(c).includes(plain(value).replaceAll('~', plain(c.name.split(' // ')[0]))) || textOf(c).includes(plain(value).replaceAll('~', 'this creature')));
      }
      const m = matcher(value);
      return cardNode((c) => m(textOf(c)));
    }
    case 'kw': case 'keyword': case 'k': {
      const v = plain(value);
      return cardNode((c) => c.keywords.some((k) => plain(k) === v));
    }
    case 'c': case 'color': case 'colors': case 'id': case 'identity': case 'ci': {
      const identity = key[0] === 'i' || key === 'ci';
      const get = identity ? (c: Card) => c.identity : (c: Card) => c.colors;
      if (/^\d$/.test(value)) return cardNode((c) => cmp(bitCount(get(c)), op, +value));
      const mask = parseColors(value);
      if (mask === null) { problems.push(`“${value}” isn't a color. Use letters such as wub, or a name such as dimir.`); return null; }
      if (mask === 'multi') return cardNode((c) => bitCount(get(c)) > 1);
      // "c:r" means red and maybe more. "id:r" means it fits in a red deck.
      const real = op === ':' ? (mask === 0 ? '=' : identity ? '<=' : '>=') : op;
      return cardNode((c) => cmpMask(get(c), real, mask));
    }
    case 'mv': case 'cmc': case 'manavalue':
      if (value === 'even' || value === 'odd') return cardNode((c) => c.mv % 2 === (value === 'odd' ? 1 : 0));
      return num((c) => c.mv);
    case 'pow': case 'power': return num((c) => statValue(c.power));
    case 'tou': case 'toughness': return num((c) => statValue(c.toughness));
    case 'loy': case 'loyalty': return num((c) => statValue(c.loyalty));
    case 'def': case 'defense': return num((c) => statValue(c.defense));
    case 'own': case 'owned': {
      const n = parseInt(value, 10), copies = copiesOf(env, view);
      if (Number.isNaN(n)) { problems.push(`“${key}” needs a number, not “${value}”.`); return null; }
      return { print: false, mine: !cmp(0, op, n), test: (c, p) => cmp(copies(c, p), op, n) };
    }
    case 'qty': case 'quantity': {
      const n = parseInt(value, 10);
      return Number.isNaN(n) ? null : copyNode((e) => cmp(e.qty, op, n));
    }
    // Copies that match everything else in the search, added up. "is:foil copies>=2" wants two foils, not one foil and one regular.
    case 'copies': {
      const n = parseInt(value, 10);
      if (Number.isNaN(n)) { problems.push(`“${key}” needs a number, not “${value}”.`); return null; }
      (view.copies ??= []).push({ op, n });
      return { print: false, mine: true, test: (c) => (env.owned?.get(c.oid) ?? 0) > 0 };
    }
    case 'role': case 'for': case 'purpose': case 'function': case 'otag': {
      const k = purpose(value);
      if (!k) { problems.push(`“${value}” isn't a purpose this app knows. Try draw, ramp, removal, wipe, tokens or tutor.`); return null; }
      return cardNode((c) => k.why(db, c) !== undefined);
    }
    case 'deck': {
      if (value.toLowerCase() === 'any') return cardNode((c) => (env.inDecks?.get(c.oid) ?? 0) > 0);
      const v = plain(value), list = (env.decks ?? []).filter((d) => (ID.test(value) ? d.id === value : plain(d.name).includes(v)));
      if (!list.length) { (view.missing ??= []).push('deck'); problems.push(ID.test(value) ? 'This search uses a deck that was deleted.' : `You don't have a deck called “${value}”.`); return NOTHING; }
      const sets = list.map(inDeck);
      return cardNode((c) => sets.some((s) => s.has(c.oid)));
    }
    // Everything a commander may have in its deck, by its full color identity.
    case 'commander': case 'fits': {
      const colors = parseColors(value);
      if (typeof colors === 'number') return cardNode((c) => cmpMask(c.identity, '<=', colors));
      const deck = env.decks?.find((d) => (ID.test(value) ? d.id === value : plain(d.name) === plain(value)));
      const lead = deck ? commandersOf(deck).flatMap((x) => db.card(x.oid) ?? []) : [db.byName(value)].flatMap((c) => (c && canBeCommander(c, 'commander') ? c : []));
      if (!lead.length) {
        if (ID.test(value) && !deck) (view.missing ??= []).push('deck');
        problems.push(deck ? `“${deck.name}” has no commander to match.` : ID.test(value) ? 'This search uses a deck that was deleted.' : `“${value}” isn't a commander or one of your decks.`);
        return NOTHING;
      }
      const mask = lead.reduce((m, c) => m | c.identity, 0);
      return cardNode((c) => cmpMask(c.identity, '<=', mask));
    }
    case 'm': case 'mana': {
      const want = manaCounts(parseManaValue(value));
      return cardNode((c) => {
        const have = manaCounts(manaSymbols(c.mana));
        if (op === '=') return have.size === want.size && [...want].every(([k, n]) => have.get(k) === n);
        const equal = have.size === want.size && [...want].every(([k, n]) => have.get(k) === n);
        if (op === '!=') return c.mana !== '' && !equal;
        if (op[0] === '<') return c.mana !== '' && [...have].every(([k, n]) => n <= (want.get(k) ?? 0)) && (op === '<=' || !equal);
        return [...want].every(([k, n]) => (have.get(k) ?? 0) >= n) && (op !== '>' || !equal);
      });
    }
    case 'produces': {
      const mask = value.toLowerCase() === 'c' ? COLOR_BIT.C : parseColors(value);
      if (mask === null) return null;
      if (mask === 'multi') return cardNode((c) => bitCount(c.produces) > 1);
      return cardNode((c) => c.produces !== 0 && (c.produces & mask) === mask);
    }
    case 'r': case 'rarity': {
      const v = value.toLowerCase();
      const want = RARITIES.findIndex((x) => x === v || x[0] === v);
      if (want < 0) { problems.push(`“${value}” isn't a rarity.`); return null; }
      return printNode((_, p) => cmp(RARITIES.indexOf(p.rarity), op, want));
    }
    case 's': case 'e': case 'set': case 'edition': {
      const v = plain(value);
      if (db.set(v)) return printNode((_, p) => p.set.code === v);
      return printNode((_, p) => plain(p.set.name).includes(v));
    }
    case 'st': case 'settype': return printNode((_, p) => p.set.type === value.toLowerCase().replace(/ /g, '_'));
    case 'cn': case 'number': {
      const n = parseInt(value, 10);
      if (op === ':' || op === '=') return printNode((_, p) => p.number.toLowerCase() === value.toLowerCase());
      return printNode((_, p) => cmp(parseInt(p.number, 10) || 0, op, n));
    }
    case 'year': { const n = parseInt(value, 10); return printNode((_, p) => cmp(parseInt(p.released, 10), op, n)); }
    case 'date': { const d = value; return printNode((_, p) => (op === '>' ? p.released > d : op === '<' ? p.released < d : op === '>=' ? p.released >= d : op === '<=' ? p.released <= d : p.released === d)); }
    case 'a': case 'artist': { const m = matcher(value); return printNode((_, p) => m(plain(p.artist))); }
    case 'f': case 'format': case 'legal': case 'banned': case 'restricted': {
      const fmt = FORMAT_ALIAS[value.toLowerCase()] ?? value.toLowerCase().replace(/ /g, '');
      if (!db.formats.includes(fmt)) { problems.push(`“${value}” isn't a paper format this app tracks.`); return null; }
      if (key === 'banned' || key === 'restricted') return cardNode((c) => db.legality(c, fmt) === key);
      return cardNode((c) => { const l = db.legality(c, fmt); return l === 'legal' || l === 'restricted'; });
    }
    case 'is': case 'not': case 'has': {
      const node = isTest(value.toLowerCase().replace(/[-_ ]/g, ''), env, view);
      if (!node) { problems.push(`“${key}:${value}” isn't a filter this app knows.`); return null; }
      return key === 'not' ? { print: node.print, test: (c, p, e) => !node.test(c, p, e) } : node;
    }
    case 'game':
      if (value.toLowerCase() !== 'paper') problems.push('This app only has paper cards, so “game:” was ignored.');
      return null;
    case 'include': return null;
    case 'unique': case 'order': case 'sort': case 'direction': case 'dir': {
      const v = value.toLowerCase();
      if (key === 'unique' && (v === 'prints' || v === 'cards')) view.printings = v === 'prints';
      else if (key[0] === 'd' && (v === 'asc' || v === 'desc')) view.desc = v === 'desc';
      else if (key !== 'unique' && ORDER[v]) view.sort = ORDER[v];
      else problems.push(`“${key}:${value}” isn't supported, so it was ignored. Use the sort button instead.`);
      return null;
    }
    // The user's own copies
    case 'lang': case 'language': { const v = value.toLowerCase(); return printNode((_, p, e) => (e ? e.lang : p.lang) === v); }
    case 'cond': case 'condition': { const v = value.toUpperCase(); return copyNode((e) => e.condition === v); }
    case 'finish': return isTest(value.toLowerCase(), env, view);
    case 'binder': {
      if (ID.test(value)) {
        if (env.binders && !env.binders.some((b) => b.id === value)) { (view.missing ??= []).push('binder'); problems.push('This search uses a binder that was deleted.'); return NOTHING; }
        return copyNode((e) => e.binder === value);
      }
      const v = plain(value);
      return copyNode((e) => plain(env.binderName?.(e.binder) ?? '').includes(v));
    }
    // A label the user gave the copy. What a card does is "role:", and Scryfall's own tags are "otag:".
    case 'tag': {
      if (value.toLowerCase() === 'any') return isTest('tagged', env, view);
      const list = tagsCalled(value, env.tags ?? []);
      if (!list.length) { (view.missing ??= []).push('tag'); problems.push(ID.test(value) ? 'This search uses a tag that was deleted.' : `You don't have a tag called “${value}”.`); return NOTHING; }
      const ids = new Set(list.map((t) => t.id));
      return copyNode((e) => !!e.tags?.some((t) => ids.has(t)));
    }
    case 'page': { const n = parseInt(value, 10); return copyNode((e) => !!e.place?.page && cmp(e.place.page, op, n)); }
    // The one heading a card is filed under in Stats, so an artifact creature is only a creature.
    case 'kind': { const v = plain(value); return cardNode((c) => mainType(c).toLowerCase() === v); }
    case 'note': { const v = plain(value); return copyNode((e) => plain(e.note ?? '').includes(v)); }
    case 'sub': case 'subtype': { const v = plain(value); return cardNode((c) => subtypes(c.type).some((s) => plain(s) === v)); }
    default:
      problems.push(`“${key}” isn't a search term. Put quotes around it to search card names for it.`);
      return null;
  }
}

const ORDER: Record<string, SortKey> = { name: 'name', cmc: 'mv', mv: 'mv', color: 'color', rarity: 'rarity', released: 'released', set: 'set', power: 'power', edhrec: 'popular', popular: 'popular', usd: 'price', price: 'price' };
const FORMAT_ALIAS: Record<string, string> = { edh: 'commander', cedh: 'commander', pdh: 'paupercommander', brawl: 'standardbrawl', os: 'oldschool', pm: 'premodern' };

type Tok = { k: '(' | ')' | 'or' | 'not' } | { k: 'term'; key?: string; op?: string; value: string; exact?: boolean };

/** Stands in for a condition that can't be met, so the rest of the search doesn't pass for the whole of it. */
const NOTHING: Node = { print: false, test: () => false };

function tokenize(q: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  const quoted = (): string => {
    const end = q.indexOf('"', i + 1);
    const v = q.slice(i + 1, end < 0 ? undefined : end);
    i = end < 0 ? q.length : end + 1;
    return v;
  };
  q = q.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  while (i < q.length) {
    const ch = q[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '(' || ch === ')') { out.push({ k: ch }); i++; continue; }
    if (ch === '-' && i + 1 < q.length && !/\s/.test(q[i + 1])) { out.push({ k: 'not' }); i++; continue; }
    if (ch === '!') {
      i++;
      let v: string;
      if (q[i] === '"') v = quoted();
      else { v = q.slice(i).trim(); i = q.length; }
      out.push({ k: 'term', value: v, exact: true });
      continue;
    }
    if (ch === '"') { out.push({ k: 'term', value: quoted() }); continue; }
    const m = /^([a-z]+)(>=|<=|!=|[:=<>])/i.exec(q.slice(i));
    if (m) {
      i += m[0].length;
      let v: string;
      if (q[i] === '"') v = quoted();
      else if (q[i] === '/' && q.indexOf('/', i + 1) > 0) { const e = q.indexOf('/', i + 1); v = q.slice(i, e + 1); i = e + 1; }
      else { const e = /^[^\s()]*/.exec(q.slice(i))![0]; v = e; i += e.length; }
      if (v) out.push({ k: 'term', key: m[1].toLowerCase(), op: m[2], value: v });
      continue;
    }
    const w = /^[^\s()]+/.exec(q.slice(i))![0];
    i += w.length;
    if (/^or$/i.test(w)) out.push({ k: 'or' });
    else out.push({ k: 'term', value: w });
  }
  return out;
}

export function compileQuery(q: string, env: QueryEnv): Compiled {
  const problems: string[] = [];
  const view: View = {};
  const toks = tokenize(q);
  let i = 0;
  const nameNode = (value: string, exact?: boolean): Node => {
    const v = plain(value);
    if (exact) return cardNode((c) => nameOf(c) === v || nameOf(c).split(' // ')[0] === v);
    const loose = squash(v);
    return cardNode((c) => nameOf(c).includes(v) || (loose.length > 1 && memo(squashed, c, () => squash(nameOf(c))).includes(loose)));
  };
  const and = (list: Node[]): Node | null => {
    if (!list.length) return null;
    if (list.length === 1) return list[0];
    // Cheap whole-card tests first, so most cards are ruled out before looking at printings.
    const s = [...list].sort((a, b) => +a.print - +b.print);
    return { print: s.some((n) => n.print), mine: s.some((n) => n.mine), test: (c, p, e) => { for (const n of s) if (!n.test(c, p, e)) return false; return true; } };
  };
  function parseOr(): Node | null {
    const alts: Node[] = [];
    let cur: Node[] = [];
    const flush = () => { const n = and(cur); if (n) alts.push(n); cur = []; };
    while (i < toks.length && toks[i].k !== ')') {
      if (toks[i].k === 'or') { i++; flush(); continue; }
      const n = parseOne();
      if (n) cur.push(n);
    }
    flush();
    if (alts.length < 2) return alts[0] ?? null;
    return { print: alts.some((n) => n.print), mine: alts.every((n) => n.mine), test: (c, p, e) => alts.some((n) => n.test(c, p, e)) };
  }
  function parseOne(): Node | null {
    const t = toks[i++];
    if (t.k === 'not') {
      if (i >= toks.length) return null;
      const before = view.copies?.length ?? 0;
      const n = parseOne();
      if ((view.copies?.length ?? 0) > before) { view.copies!.length = before; problems.push('“copies” can’t be left out or turned around. Try “own” instead.'); }
      return n && { print: n.print, test: (c, p, e) => !n.test(c, p, e) };
    }
    if (t.k === '(') { const n = parseOr(); i++; return n; }
    if (t.k !== 'term') return null;
    if (t.key) {
      try { return term(t.key, t.op!, t.value, env, problems, view); }
      catch { problems.push(`“${t.value}” isn't a valid pattern.`); return null; }
    }
    return nameNode(t.value, t.exact);
  }
  const nodes: Node[] = [];
  while (i < toks.length) {
    const before = i;
    const n = parseOr();
    if (n) nodes.push(n);
    if (i === before || toks[i]?.k === ')') i++;
  }
  const root = and(nodes);
  return {
    test: root?.test ?? (() => true),
    print: root?.print ?? false,
    problems, view, mine: !!root?.mine, missing: view.missing ?? [],
    includeExtras: /\b(is:(token|extra|funny)|include:extras|st:|settype:|t(ype)?:("?)(token|emblem|plane\b|scheme|vanguard|dungeon|phenomenon))/i.test(q) || /!/.test(q),
    empty: !root,
  };
}

export const SORTS = {
  name: 'Name', mv: 'Mana value', color: 'Color', rarity: 'Rarity', released: 'Release date', popular: 'Popularity',
  set: 'Set and number', power: 'Power', added: 'Date added', qty: 'Quantity', price: 'Price',
} as const;
export type SortKey = keyof typeof SORTS;

const COLOR_ORDER = (c: Card) => {
  const n = bitCount(c.colors);
  if (n === 0) return /\bLand\b/.test(c.type) ? 900 : 800;
  if (n > 1) return 100 * n + c.colors;
  return c.colors;
};
const cnNum = (p: Printing) => parseInt(p.number.replace(/^\D+/, ''), 10) || 0;

export interface Row {
  card: Card; print: Printing; entry?: Entry;
  /** The copies behind this result, when the search looked through the user's own. */
  entries?: Entry[];
  /** Where it sits in the user's decks, when the search looked through those. */
  inDecks?: { deck: Deck; board: Board; qty: number; /** The deck names this printing, rather than leaving it open. */ picked: boolean }[];
  /** The printing that matched, when the decks with this card use another one. */
  match?: Printing;
}

/** Where to look: every card, the user's own copies, or their decks. */
export interface Scope { in: 'all' | 'mine' | 'decks'; /** One deck, rather than all of them. */ deck?: string }

export const copiesIn = (r: Row) => r.entry?.qty ?? r.entries?.reduce((n, e) => n + e.qty, 0) ?? 0;
const lastAdded = (r: Row) => r.entry?.added ?? r.entries?.reduce((n, e) => Math.max(n, e.added), 0) ?? 0;

/** @param price what one copy sells for, for putting them in that order. Cards without a price come last either way. */
export function comparator(key: SortKey, desc: boolean, price: (r: Row) => number | undefined = () => undefined): (a: Row, b: Row) => number {
  if (key === 'price') {
    const at = new Map<Row, number>(), of = (r: Row) => { let n = at.get(r); if (n === undefined) at.set(r, (n = price(r) ?? 0)); return n; };
    return (a, b) => +!of(a) - +!of(b) || (desc ? of(b) - of(a) : of(a) - of(b)) || a.card.index - b.card.index || a.print.index - b.print.index;
  }
  const by: Record<Exclude<SortKey, 'price'>, (a: Row, b: Row) => number> = {
    name: () => 0,
    mv: (a, b) => a.card.mv - b.card.mv,
    color: (a, b) => COLOR_ORDER(a.card) - COLOR_ORDER(b.card),
    rarity: (a, b) => RARITIES.indexOf(a.print.rarity) - RARITIES.indexOf(b.print.rarity),
    released: (a, b) => (a.print.released < b.print.released ? -1 : a.print.released > b.print.released ? 1 : 0),
    popular: (a, b) => (a.card.rank ?? 1e9) - (b.card.rank ?? 1e9),
    set: (a, b) => a.print.set.name.localeCompare(b.print.set.name) || cnNum(a.print) - cnNum(b.print),
    power: (a, b) => (statValue(a.card.power) ?? -99) - (statValue(b.card.power) ?? -99),
    added: (a, b) => lastAdded(a) - lastAdded(b),
    qty: (a, b) => copiesIn(a) - copiesIn(b),
  };
  const f = by[key];
  const s = desc ? -1 : 1;
  // The card list is already alphabetical, so a card's index is its place by name.
  return (a, b) => s * (key === 'name' ? a.card.index - b.card.index : f(a, b)) || a.card.index - b.card.index || a.print.index - b.print.index;
}

/** With a plain name typed in, the card called exactly that comes first, then names that start with it. */
export function closestFirst(text: string, then: (a: Row, b: Row) => number): (a: Row, b: Row) => number {
  const v = plain(text.trim());
  if (!v || /[:<>="()!]/.test(v)) return then;
  const place = (r: Row) => { const n = nameOf(r.card); return n === v || n.split(' // ')[0] === v ? 0 : n.startsWith(v) ? 1 : 2; };
  return (a, b) => place(a) - place(b) || then(a, b);
}

const enough = (q: Compiled, n: number) => (q.view.copies ?? []).every((x) => cmp(n, x.op, x.n));

/** Search the user's own copies. Only the copies that match count, and they're gathered into one result per card or printing. */
export function searchOwned(q: Compiled, env: QueryEnv, opts: { printings?: boolean } = {}): Row[] {
  const printings = q.view.printings ?? opts.printings;
  q.view.each = !!printings;
  const out = new Map<string, Row>();
  for (const e of env.entries ?? []) {
    const known = printOf(env.db, e), card = known?.card ?? env.db.card(e.oid);
    if (!card) continue;
    const print = known ?? env.db.defaultPrinting(card);
    if (!q.test(card, print, e)) continue;
    const key = printings ? `${e.print}` : card.oid, row = out.get(key);
    if (row) row.entries!.push(e); else out.set(key, { card, print, entries: [e] });
  }
  return [...out.values()].filter((r) => enough(q, copiesIn(r)));
}

/** Stacks that match, for lists that show each stack on its own. */
export function searchStacks(q: Compiled, env: QueryEnv, entries: Entry[]): Row[] {
  const out: Row[] = [];
  for (const e of entries) {
    const known = printOf(env.db, e), card = known?.card ?? env.db.card(e.oid);
    if (card) { const print = known ?? env.db.defaultPrinting(card); if (q.test(card, print, e)) out.push({ card, print, entry: e }); }
  }
  if (!q.view.copies) return out;
  const sum = new Map<string, number>();
  for (const r of out) sum.set(r.card.oid, (sum.get(r.card.oid) ?? 0) + r.entry!.qty);
  return out.filter((r) => enough(q, sum.get(r.card.oid)!));
}

/** Search the cards in one deck or all of them. Being in a deck says nothing about owning the card. */
export function searchDecks(q: Compiled, env: QueryEnv, opts: { printings?: boolean; deck?: string } = {}): Row[] {
  const printings = q.view.printings ?? opts.printings;
  q.view.each = !!printings;
  const at = new Map<string, Row>(), prints = new Map<string, Set<Printing>>();
  for (const deck of env.decks ?? []) {
    if (opts.deck && deck.id !== opts.deck) continue;
    for (const x of deck.cards) {
      const card = env.db.card(x.oid);
      if (!card) continue;
      const chosen = x.print ? env.db.printById(x.print) : undefined, print = chosen?.card === card ? chosen : env.db.defaultPrinting(card);
      const key = printings ? `${print.index}` : card.oid, row = at.get(key);
      const line = { deck, board: x.board, qty: x.qty, picked: print === chosen };
      if (row) row.inDecks!.push(line); else at.set(key, { card, print, inDecks: [line] });
      prints.set(card.oid, (prints.get(card.oid) ?? new Set()).add(print));
    }
  }
  const own = new Map<string, Entry[]>();
  for (const e of env.entries ?? []) { const l = own.get(e.oid); if (l) l.push(e); else own.set(e.oid, [e]); }
  return [...at.values()].flatMap((r) => {
    if (!q.mine) {
      if (q.test(r.card, r.print)) return [r];
      if (!q.print || printings) return [];
      // Cards are found by any of their printings. One that a deck uses comes first, and otherwise the result says that it's another.
      const used = [...prints.get(r.card.oid)!].find((p) => q.test(r.card, p));
      if (used) return [{ ...r, print: used }];
      const match = r.card.prints.map((i) => env.db.printing(i)).find((p) => q.test(r.card, p));
      return match ? [{ ...r, match }] : [];
    }
    const entries = (own.get(r.card.oid) ?? []).filter((e) => (!printings || e.print === r.print.id) && q.test(r.card, printOf(env.db, e) ?? r.print, e));
    return entries.length && enough(q, entries.reduce((n, e) => n + e.qty, 0)) ? [{ ...r, entries }] : [];
  });
}

export function searchIn(scope: Scope, q: Compiled, env: QueryEnv, opts: { printings?: boolean } = {}): Row[] {
  if (scope.in === 'decks') return searchDecks(q, env, { ...opts, deck: scope.deck });
  return scope.in === 'mine' ? searchOwned(q, env, opts) : searchCards(q, env, opts);
}

/** Search every card. With `printings`, each matching printing is its own result. */
export function searchCards(q: Compiled, env: QueryEnv, opts: { printings?: boolean; extras?: boolean } = {}): Row[] {
  // Asking for cards you own is asking about your copies, so that's where to look.
  if (q.mine && env.entries) return searchOwned(q, env, opts);
  const out: Row[] = [];
  opts = { ...opts, printings: q.view.printings ?? opts.printings };
  q.view.each = !!opts.printings;
  const extras = opts.extras || q.includeExtras;
  for (const card of env.db.cards) {
    if (!extras && card.flags & (CARD.extra | CARD.funny)) continue;
    if (!q.print && !opts.printings) {
      if (q.test(card, undefined as never)) out.push({ card, print: env.db.defaultPrinting(card) });
      continue;
    }
    if (opts.printings) {
      for (const i of card.prints) { const print = env.db.printing(i); if (q.test(card, print)) out.push({ card, print }); }
    } else {
      const d = env.db.defaultPrinting(card);
      if (q.test(card, d)) { out.push({ card, print: d }); continue; }
      for (const i of card.prints) { const print = env.db.printing(i); if (q.test(card, print)) { out.push({ card, print }); break; } }
    }
  }
  return out;
}

/** What the filter sheet edits. It is turned into query text, so both ways of searching behave the same. */
export interface Filters {
  colors: string[];
  colorMode: 'any' | 'exact' | 'within' | 'all';
  colorIn: 'color' | 'identity';
  types: string[];
  rarities: string[];
  sets: string[];
  format: string;
  mvMin: string; mvMax: string;
  powMin: string; powMax: string;
  touMin: string; touMax: string;
  text: string;
  subtype: string;
  keywords: string[];
  artist: string;
  finish: string;
  /** 'any' and 'none' ask about the card in every printing, whatever is being shown. */
  owned: '' | 'yes' | 'no' | 'spare' | 'any' | 'none';
  traits: string[];
  conditions: string[];
  langs: string[];
  /** What the card is for. With several, it has to do all of them. */
  purposes: string[];
  /** A deck or a commander whose colors it has to fit. */
  fits: string;
  /** The deck it's in, or "any". */
  deck: string;
  /** Ids of the user's tags. With several, a copy has to have all of them. */
  tags: string[];
}
export const NO_FILTERS: Filters = {
  colors: [], colorMode: 'any', colorIn: 'color', types: [], rarities: [], sets: [], format: '', mvMin: '', mvMax: '',
  powMin: '', powMax: '', touMin: '', touMax: '', text: '', subtype: '', keywords: [], artist: '', finish: '', owned: '', traits: [], conditions: [], langs: [], purposes: [], fits: '', deck: '', tags: [],
};

const q = (s: string) => (/[^\w/*+-]/.test(s) ? `"${s.replace(/"/g, '')}"` : s);
const any = (key: string, list: string[]) => (list.length === 1 ? `${key}:${q(list[0])}` : `(${list.map((v) => `${key}:${q(v)}`).join(' or ')})`);

export interface FilterPart { key: keyof Filters; query: string; label: string; clear: Partial<Filters> }
/** Each active filter as a piece of query text and a label, so the UI can show and remove them one at a time. */
export function filterParts(f: Filters, name: { set?: (code: string) => string; format?: (f: string) => string; lang?: (l: string) => string; condition?: (c: string) => string; deck?: (id: string) => string; tag?: (id: string) => string } = {}): FilterPart[] {
  const out: FilterPart[] = [];
  const add = (key: keyof Filters, query: string, label: string, clear?: Partial<Filters>) => out.push({ key, query, label, clear: clear ?? { [key]: NO_FILTERS[key] } });
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  const list = (l: string[]) => cap(l.join(' or '));
  for (const p of f.purposes) add('purposes', `role:${p}`, purposeName(p), { purposes: f.purposes.filter((x) => x !== p) });
  if (f.colors.length) {
    const k = f.colorIn === 'identity' ? 'id' : 'c';
    const wubrg = f.colors.filter((c) => c !== 'C').join('').toLowerCase();
    const hasC = f.colors.includes('C');
    const names = f.colors.map((c) => COLOR_NAME[c].toLowerCase());
    const label = { any: list(names), all: cap(names.join(' and ')), exact: `Only ${names.join(' and ')}`, within: `Within ${names.join(' and ')}` }[f.colorMode] + (k === 'id' ? ' identity' : '');
    if (f.colorMode === 'any') add('colors', `(${[...wubrg].map((c) => `${k}>=${c}`).concat(hasC ? [`${k}=c`] : []).join(' or ')})`, label);
    else if (!wubrg) add('colors', `${k}=c`, label);
    else add('colors', `${k}${{ exact: '=', within: '<=', all: '>=' }[f.colorMode]}${wubrg}`, label);
  }
  if (f.types.length) add('types', any('t', f.types), list(f.types));
  if (f.subtype.trim()) add('subtype', `t:${q(f.subtype.trim())}`, cap(f.subtype.trim()));
  if (f.rarities.length) add('rarities', any('r', f.rarities), list(f.rarities));
  if (f.sets.length) add('sets', any('s', f.sets), f.sets.map((s) => name.set?.(s) ?? s.toUpperCase()).join(' or '));
  if (f.fits) add('fits', `fits:${q(f.fits)}`, `Fits ${name.deck?.(f.fits) ?? f.fits}`);
  if (f.deck) add('deck', `deck:${q(f.deck)}`, f.deck === 'any' ? 'In a deck' : `In ${name.deck?.(f.deck) ?? f.deck}`);
  for (const t of f.tags) add('tags', `tag:${q(t)}`, `Tagged ${name.tag?.(t) ?? t}`, { tags: f.tags.filter((x) => x !== t) });
  if (f.format) add('format', `f:${f.format}`, `Legal in ${name.format?.(f.format) ?? f.format}`);
  const range = (a: 'mvMin' | 'powMin' | 'touMin', b: 'mvMax' | 'powMax' | 'touMax', k: string, word: string) => {
    if (f[a] !== '' && f[a] === f[b]) add(a, `${k}=${f[a]}`, `${word} ${f[a]}`, { [a]: '', [b]: '' });
    else {
      if (f[a] !== '') add(a, `${k}>=${f[a]}`, `${word} ${f[a]} or more`);
      if (f[b] !== '') add(b, `${k}<=${f[b]}`, `${word} ${f[b]} or less`);
    }
  };
  range('mvMin', 'mvMax', 'mv', 'Mana value');
  range('powMin', 'powMax', 'pow', 'Power');
  range('touMin', 'touMax', 'tou', 'Toughness');
  if (f.text.trim()) add('text', `o:${q(f.text.trim())}`, `“${f.text.trim()}”`);
  for (const k of f.keywords) add('keywords', `kw:${q(k)}`, k, { keywords: f.keywords.filter((x) => x !== k) });
  if (f.artist.trim()) add('artist', `a:${q(f.artist.trim())}`, `Art by ${f.artist.trim()}`);
  if (f.finish) add('finish', `is:${f.finish}`, cap(f.finish));
  if (f.owned) add('owned', { yes: 'is:owned', no: '-is:owned', spare: 'is:spare', any: 'is:ownedany', none: '-is:ownedany' }[f.owned], { no: 'Not owned', spare: 'Not in a deck', yes: 'Owned', any: 'Owned in any printing', none: 'Not owned in any printing' }[f.owned]);
  for (const t of f.traits) add('traits', `is:${t}`, TRAITS[t] ?? t, { traits: f.traits.filter((x) => x !== t) });
  if (f.conditions.length) add('conditions', any('cond', f.conditions), f.conditions.map((c) => name.condition?.(c) ?? c).join(' or '));
  if (f.langs.length) add('langs', any('lang', f.langs), f.langs.map((l) => name.lang?.(l) ?? l).join(' or '));
  return out;
}
export const TRAITS: Record<string, string> = {
  legendary: 'Legendary', commander: 'Can be a commander', reserved: 'Reserved List', gamechanger: 'Game changer', dfc: 'Double-faced',
  fullart: 'Full art', borderless: 'Borderless', showcase: 'Showcase', extended: 'Extended art', oldframe: 'Old frame', promo: 'Promo', reprint: 'Reprint', token: 'Token',
};
export const filtersToQuery = (f: Filters) => filterParts(f).map((p) => p.query).join(' ');
