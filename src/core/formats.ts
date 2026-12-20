// Deck construction rules for paper formats.
import { CARD, colorsOf, COLOR_NAME, frontType, type Card, type CardDB } from './cards.ts';
import type { Deck, DeckCard } from '../store/types.ts';

export interface FormatRule {
  name: string;
  /** Minimum (or exact, for commander formats) deck size including the command zone. */
  size: number;
  exact?: boolean;
  copies: number;
  side: number;
  command?: 'commander' | 'oathbreaker';
}

export const RULES: Record<string, FormatRule> = {
  standard: { name: 'Standard', size: 60, copies: 4, side: 15 },
  pioneer: { name: 'Pioneer', size: 60, copies: 4, side: 15 },
  modern: { name: 'Modern', size: 60, copies: 4, side: 15 },
  legacy: { name: 'Legacy', size: 60, copies: 4, side: 15 },
  vintage: { name: 'Vintage', size: 60, copies: 4, side: 15 },
  pauper: { name: 'Pauper', size: 60, copies: 4, side: 15 },
  commander: { name: 'Commander', size: 100, exact: true, copies: 1, side: 0, command: 'commander' },
  standardbrawl: { name: 'Standard Brawl', size: 60, exact: true, copies: 1, side: 0, command: 'commander' },
  oathbreaker: { name: 'Oathbreaker', size: 60, exact: true, copies: 1, side: 0, command: 'oathbreaker' },
  paupercommander: { name: 'Pauper Commander', size: 100, exact: true, copies: 1, side: 0, command: 'commander' },
  duel: { name: 'Duel Commander', size: 100, exact: true, copies: 1, side: 0, command: 'commander' },
  predh: { name: 'PreDH', size: 100, exact: true, copies: 1, side: 0, command: 'commander' },
  premodern: { name: 'Premodern', size: 60, copies: 4, side: 15 },
  oldschool: { name: 'Old School 93/94', size: 60, copies: 4, side: 15 },
};
export const CASUAL: FormatRule = { name: 'Casual', size: 60, copies: 4, side: 15 };
export const ruleFor = (format: string): FormatRule => RULES[format] ?? CASUAL;
export const formatName = (format: string) => ruleFor(format).name;

export const isBasic = (c: Card) => /\bBasic\b/.test(c.type);

/** How many copies of this card a deck may run. Some cards set their own limit in their text. */
export function copyLimit(c: Card, rule: FormatRule, restricted = false): number {
  if (isBasic(c) || /A deck can have any number of cards named/i.test(c.text)) return Infinity;
  const own = /A deck can have up to (\w+) cards named/i.exec(c.text);
  if (own) return { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }[own[1].toLowerCase()] ?? rule.copies;
  return restricted ? 1 : rule.copies;
}

export function canBeCommander(c: Card, format: string): boolean {
  if (c.flags & CARD.extra) return false;
  const t = frontType(c);
  // Pauper Commander wants an uncommon creature and doesn't care about legends.
  if (format === 'paupercommander') return !!(c.flags & CARD.uncommon) && (/Creature/.test(t) || (/\b(Vehicle|Spacecraft)\b/.test(t) && c.power != null));
  if (/can be your commander/i.test(c.text)) return true;
  if (!/Legendary/.test(t)) return false;
  if (/Creature/.test(t)) return true;
  if (/\b(Vehicle|Spacecraft)\b/.test(t) && c.power != null) return true;
  if (/Background/.test(t)) return true;
  return format === 'standardbrawl' && /Planeswalker/.test(t);
}

/** Whether two cards may share the command zone. */
export function canPair(a: Card, b: Card): boolean {
  const kw = (c: Card, k: string) => c.keywords.includes(k);
  const line = (c: Card, re: RegExp) => re.test(c.text);
  if (a.oid === b.oid) return false;
  const named = (x: Card, y: Card) => new RegExp(`Partner with ${y.name.split(' // ')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(x.text);
  if (named(a, b) || named(b, a)) return true;
  const plainPartner = (c: Card) => line(c, /^Partner(?: \(|$)/m) && !line(c, /^Partner with/m);
  if (plainPartner(a) && plainPartner(b)) return true;
  // "Partner—Survivors" style abilities pair only with the same group.
  const group = (c: Card) => /^Partner[—-]([^(\n]+)/m.exec(c.text)?.[1].trim();
  if (group(a) && group(a) === group(b)) return true;
  if (line(a, /^Friends forever/m) && line(b, /^Friends forever/m)) return true;
  const bg = (x: Card, y: Card) => line(x, /Choose a Background/i) && /Background/.test(y.type);
  if (bg(a, b) || bg(b, a)) return true;
  const doctor = (x: Card, y: Card) => kw(x, "Doctor's companion") && /Time Lord Doctor/.test(y.type);
  return doctor(a, b) || doctor(b, a);
}

export interface Issue {
  level: 'error' | 'warning';
  text: string;
  oid?: string;
}
export interface DeckCheck { legal: boolean; issues: Issue[]; count: number; side: number;
  /** Cards the database doesn't know, so nobody can say whether they're allowed. */
  unknown: number }

export interface Resolved extends DeckCard { card: Card }
export function resolve(db: CardDB, deck: Pick<Deck, 'cards'>): Resolved[] {
  return deck.cards.flatMap((d) => { const card = db.card(d.oid); return card ? [{ ...d, card }] : []; });
}
/** The colors a deck may use. In Oathbreaker only the planeswalker sets them: its signature spell has to fit, like everything else. */
export function deckIdentity(list: Resolved[], format = ''): number {
  const lead = list.filter((d) => d.board === 'command' && (ruleFor(format).command !== 'oathbreaker' || /Planeswalker/.test(frontType(d.card))));
  return lead.reduce((m, d) => m | d.card.identity, 0);
}
/** Whether a card may go in the main deck of a format. Some formats allow a card only as the commander. */
export function allowedInDeck(db: CardDB, c: Card, format: string): boolean {
  if (!RULES[format]) return true;
  const l = db.legality(c, format);
  return l === 'legal' || (l === 'restricted' && format !== 'paupercommander');
}

export function checkDeck(db: CardDB, cards: DeckCard[], format: string): DeckCheck {
  const rule = ruleFor(format);
  const list = resolve(db, { cards }).filter((d) => d.board !== 'maybe');
  const issues: Issue[] = [];
  const err = (text: string, oid?: string) => issues.push({ level: 'error', text, oid });
  const lost = cards.filter((d) => d.board !== 'maybe' && !db.card(d.oid));
  const sum = (b: string[]) => [...list, ...lost].filter((d) => b.includes(d.board)).reduce((n, d) => n + d.qty, 0);
  const side = sum(['side']);
  const command = list.filter((d) => d.board === 'command');
  const count = sum(['main', 'command']);

  for (const d of lost) err(`${d.name ?? 'One card'} isn't in the card database, so this deck can't be fully checked.`);

  if (rule.command) {
    if (!command.length && !lost.some((d) => d.board === 'command')) err(rule.command === 'oathbreaker' ? 'Choose an oathbreaker and a signature spell.' : 'Choose a commander.');
    const n = command.reduce((k, d) => k + d.qty, 0);
    if (rule.command === 'commander') {
      for (const d of command) if (!canBeCommander(d.card, format)) err(`${d.card.name} can't be a commander.`, d.oid);
      if (n > 2) err('A deck can have at most two commanders.');
      else if (command.length === 2 && !canPair(command[0].card, command[1].card)) err(`${command[0].card.name} and ${command[1].card.name} can't be commanders together.`);
      else if (n === 1 && /Background/.test(command[0].card.type) && !/Creature/.test(command[0].card.type)) err(`${command[0].card.name} needs a commander that can choose a Background.`);
    } else if (command.length) {
      // Outside the game a two-sided card is only its front face.
      const pw = command.filter((d) => /Planeswalker/.test(frontType(d.card))).length;
      const sp = command.filter((d) => /Instant|Sorcery/.test(frontType(d.card))).length;
      if (pw !== 1 || sp !== 1 || n !== 2) err('The command zone needs one planeswalker and one instant or sorcery.');
    }
    if (command.length) {
      const id = deckIdentity(list, format);
      const name = id ? colorsOf(id).map((c) => COLOR_NAME[c].toLowerCase()).join(', ') : 'colorless';
      for (const d of list) {
        if ((d.board !== 'command' || rule.command === 'oathbreaker') && d.card.identity & ~id) err(`${d.card.name} is outside your ${rule.command}'s colors (${name}).`, d.oid);
      }
    }
  } else if (command.length) {
    err(`${rule.name} decks don't use a command zone.`);
  }

  if (rule.exact ? count !== rule.size : count < rule.size) {
    const diff = rule.size - count;
    err(diff > 0 ? `Add ${diff} more card${diff === 1 ? '' : 's'} to reach ${rule.size}.` : `Remove ${-diff} card${diff === -1 ? '' : 's'} to get down to ${rule.size}.`);
  }
  if (side > rule.side) err(rule.side ? `The sideboard has ${side} cards. The limit is ${rule.side}.` : `${rule.name} decks don't use a sideboard.`);

  const copies = new Map<string, { card: Card; n: number }>();
  for (const d of list) {
    const e = copies.get(d.oid) ?? { card: d.card, n: 0 };
    e.n += d.qty;
    copies.set(d.oid, e);
  }
  for (const { card, n } of copies.values()) {
    if (RULES[format]) {
      const l = db.legality(card, format);
      // In Pauper Commander "restricted" marks cards that are only allowed as the commander.
      if (format === 'paupercommander' && l === 'restricted') {
        if (!command.some((d) => d.oid === card.oid)) err(`${card.name} can only be a commander in ${rule.name}.`, card.oid);
      } else if (l === 'banned') err(`${card.name} is banned in ${rule.name}.`, card.oid);
      else if (l === 'not_legal') err(`${card.name} isn't legal in ${rule.name}.`, card.oid);
      else if (l === 'restricted' && n > 1) { err(`${card.name} is restricted to one copy in ${rule.name}. You have ${n}.`, card.oid); continue; }
    }
    const max = copyLimit(card, rule);
    if (n > max) err(`You have ${n} copies of ${card.name}. The limit is ${max}.`, card.oid);
  }
  return { legal: !issues.some((i) => i.level === 'error'), issues, count, side, unknown: lost.length };
}

/** For each format, the cards that keep this list from being legal there, ignoring deck size. */
export function cardLegalityByFormat(db: CardDB, cards: DeckCard[]) {
  const list = resolve(db, { cards }).filter((d) => d.board !== 'maybe');
  return db.formats.filter((f) => RULES[f]).map((format) => ({ format, ...checkDeck(db, cards, format), cardsNotAllowed: [...new Set(list.filter((d) => {
    const l = db.legality(d.card, format);
    return l === 'banned' || l === 'not_legal';
  }).map((d) => d.card.name))] }));
}
