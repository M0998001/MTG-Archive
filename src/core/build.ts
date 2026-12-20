// Which saved decks the user's cards can make, one at a time or all at once. Nothing here changes a card or sets one aside.
import type { Deck, DeckCard, Entry } from '../store/types.ts';
import { lineKey } from '../store/merge.ts';
import { fill, poolOf } from './allocate.ts';
import { frontType, type CardDB } from './cards.ts';
import { checkDeck, isBasic, RULES, ruleFor, type DeckCheck } from './formats.ts';

/** Cards a line still needs, and why. */
export interface Gap {
  line: DeckCard;
  name: string;
  need: number;
  /** Copies of the card the user has, whatever the printing and wherever they're used. */
  owned: number;
  /** Copies left over that don't count because the list wants another printing. */
  otherPrint: number;
  /** Decks ahead of this one that took copies. */
  taken: { deck: string; qty: number }[];
}
/**
 * draft: the list itself isn't finished. check: it has cards the app doesn't know, so nobody can say. fix: it breaks a rule.
 * short: a finished, legal list with cards missing. ready: every card is here.
 */
export type Standing = 'ready' | 'short' | 'fix' | 'check' | 'draft';
export interface Build {
  deck: Deck;
  check: DeckCheck;
  standing: Standing;
  total: number;
  have: number;
  gaps: Gap[];
  /** Lines filled by a printing the list doesn't name. */
  swaps: { line: DeckCard; name: string; qty: number }[];
  /** Basic lands counted as there without being logged. */
  assumed: number;
}
export interface BuildOptions {
  /** Share one set of cards between the decks, in the order given. */
  together?: boolean;
  /** Accept only the printings a list names. */
  strict?: boolean;
  /** Take it that there are always enough basic lands. */
  basics?: boolean;
}

export function builds(db: CardDB, decks: Deck[], entries: Entry[], { together = false, strict = false, basics = false }: BuildOptions = {}): Build[] {
  const owned = new Map<string, number>();
  for (const e of entries) owned.set(e.oid, (owned.get(e.oid) ?? 0) + e.qty);
  const pool = together ? poolOf(entries) : undefined, named = (d: Deck) => d.cards.filter((c) => c.board !== 'maybe' && c.print);
  // Copies of each printing that lists further down still name. Each list takes its own off before it's filled.
  const wanted = together ? new Map<string, number>() : undefined;
  if (wanted) for (const d of decks) for (const c of named(d)) wanted.set(c.print!, (wanted.get(c.print!) ?? 0) + c.qty);
  const used = new Map<string, { deck: string; qty: number }[]>();
  return decks.map((deck) => {
    const cards = deck.cards, free = pool ?? poolOf(entries, new Set(cards.map((c) => c.oid)));
    if (wanted) for (const c of named(deck)) wanted.set(c.print!, wanted.get(c.print!)! - c.qty);
    const a = fill(cards, free, { strict, wanted }), check = checkDeck(db, cards, deck.format), rule = ruleFor(deck.format);
    const nameOf = (c: DeckCard) => (db.card(c.oid)?.name ?? c.name ?? 'Unknown card').split(' // ')[0];
    const gaps: Gap[] = [], swaps: Build['swaps'] = [], took = new Map<string, number>();
    let assumed = 0;
    for (const line of cards) {
      if (line.board === 'maybe') continue;
      const { exact, other } = a.lines.get(lineKey(line))!, need = line.qty - exact - other, card = db.card(line.oid);
      took.set(line.oid, (took.get(line.oid) ?? 0) + exact + other);
      if (other) swaps.push({ line, name: nameOf(line), qty: other });
      if (need < 1) continue;
      if (basics && card && isBasic(card)) { assumed += need; continue; }
      gaps.push({ line, name: nameOf(line), need, owned: owned.get(line.oid) ?? 0, otherPrint: strict && line.print ? [...free.get(line.oid)?.values() ?? []].reduce((n, k) => n + k, 0) : 0, taken: [...used.get(line.oid) ?? []] });
    }
    if (together) for (const [oid, qty] of took) if (qty) used.set(oid, [...used.get(oid) ?? [], { deck: deck.name, qty }]);
    const standing: Standing = !check.count || check.count < rule.size ? 'draft' : check.unknown || (RULES[deck.format] && !db.formats.includes(deck.format)) ? 'check' : !check.legal ? 'fix' : gaps.length ? 'short' : 'ready';
    return { deck, check, standing, total: a.total, have: a.have + assumed, gaps, swaps, assumed };
  });
}

const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const and = (l: string[]) => l.join(', ').replace(/, ([^,]*)$/, ' and $1');
/** What's missing, by kind: "2 lands and 1 spell". */
export function gapText(db: CardDB, gaps: Gap[]): string {
  const n = { basic: 0, land: 0, spell: 0, card: 0 };
  for (const g of gaps) { const c = db.card(g.line.oid); n[!c ? 'card' : isBasic(c) ? 'basic' : /\bLand\b/.test(frontType(c)) ? 'land' : 'spell'] += g.need; }
  return and([n.spell && many(n.spell, 'spell'), n.land && many(n.land, 'land'), n.basic && many(n.basic, 'basic land'), n.card && many(n.card, 'unknown card')].filter(Boolean) as string[]);
}
/** One line on where a deck stands. */
export function standingText(db: CardDB, b: Build): string {
  const { check, deck } = b, rule = ruleFor(deck.format), gaps = gapText(db, b.gaps);
  if (b.standing === 'draft') return check.count ? `Still a draft. Needs ${many(rule.size - check.count, 'more card', 'more cards')} on the list` : 'An empty list';
  if (b.standing === 'check') return check.unknown ? `Check the rules yourself. The app doesn’t know ${many(check.unknown, 'card')} on this list` : `Check the rules yourself. The app has no ${rule.name} list`;
  if (b.standing === 'fix') return `${check.issues[0].text.replace(/\.$/, '')}${check.issues.length > 1 ? `, and ${many(check.issues.length - 1, 'more thing')} to fix` : ''}`;
  if (gaps) return `Needs ${gaps}`;
  const swapped = b.swaps.reduce((n, s) => n + s.qty, 0), but = [swapped && `${swapped} in another printing`, b.assumed && `${many(b.assumed, 'basic land')} taken as given`].filter(Boolean) as string[];
  return but.length ? `Complete, with ${and(but)}` : 'Complete, and you own every card';
}
/** Why a card is missing. */
export function gapWhy(g: Gap): string {
  if (!g.owned) return 'You don’t own this card';
  const taken = g.taken.length ? `${and(g.taken.map((t) => `${t.deck} uses ${t.qty}`))}. ` : '';
  if (g.otherPrint) return `${taken}You have ${g.otherPrint} in another printing`;
  return `${taken}You own ${g.owned}${taken ? ' in all' : ''}`;
}
/** Decks ready first, then the ones that are closest. Lists that aren't finished or legal come after, however many of their cards are owned. */
export const ORDER: Standing[] = ['ready', 'short', 'fix', 'check', 'draft'];
const short = (b: Build) => b.gaps.reduce((n, g) => n + g.need, 0);
export const byCloseness = (a: Build, b: Build) => ORDER.indexOf(a.standing) - ORDER.indexOf(b.standing) || short(a) - short(b) || a.deck.name.localeCompare(b.deck.name);

/**
 * What's missing across the lists, ready to paste or import. When only the named printing will do, each is given by set and number in the
 * form a deck list uses, and a line that takes any printing stays on its own.
 */
export function missingList(db: CardDB, list: Build[], exact: boolean): string {
  const m = new Map<string, { name: string; n: number; print?: string }>();
  for (const b of list) for (const g of b.gaps) {
    const p = exact && g.line.print ? db.printById(g.line.print) : undefined, key = p ? `${g.line.oid}/${p.id}` : g.line.oid;
    const name = (db.card(g.line.oid)?.name ?? g.name), had = m.get(key);
    m.set(key, { name, n: (had?.n ?? 0) + g.need, ...(p ? { print: `(${p.set.code.toUpperCase()}) ${p.number}` } : {}) });
  }
  return [...m.values()].map((x) => `${x.n} ${x.name}${x.print ? ` ${x.print}` : ''}`).join('\n');
}
