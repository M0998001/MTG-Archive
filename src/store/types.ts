import type { Finish } from '../core/cards.ts';
import type { Filters, Scope, SortKey } from '../core/query.ts';

export const CONDITIONS = ['NM', 'LP', 'MP', 'HP', 'DMG'] as const;
export type Condition = (typeof CONDITIONS)[number];
export const CONDITION_NAME: Record<Condition, string> = {
  NM: 'Near mint', LP: 'Lightly played', MP: 'Moderately played', HP: 'Heavily played', DMG: 'Damaged',
};
export const LANGS: Record<string, string> = {
  en: 'English', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', pt: 'Portuguese', ja: 'Japanese',
  ko: 'Korean', ru: 'Russian', zhs: 'Simplified Chinese', zht: 'Traditional Chinese', ph: 'Phyrexian',
  he: 'Hebrew', la: 'Latin', grc: 'Ancient Greek', ar: 'Arabic', sa: 'Sanskrit',
};

/** One line of the collection: some number of identical copies in one place. */
export interface Entry {
  id: string;
  kind: 'entry';
  /** Scryfall printing id. */
  print: string;
  /** Scryfall oracle id, so a card is still known if its printing id is ever retired. */
  oid: string;
  qty: number;
  finish: Finish;
  condition: Condition;
  lang: string;
  /** Binder id, or null when the card is not in a binder. */
  binder: string | null;
  /** Where in that binder or box. Only ever shown to the owner. */
  place?: Place;
  note?: string;
  /** Ids of the owner's private tags, sorted. Only ever shown to the owner. */
  tags?: string[];
  added: number;
  counted?: Counted;
  /**
   * How many copies have ever gone from this stack to another one. It tells copies that went somewhere else from copies that were removed.
   * A stack that emptied this way is kept, with no copies, so that a move made somewhere else at the same time can be told it came second.
   * Below zero, more copies were moved than it had, and the user is asked about them.
   */
  out?: number;
  /** How many copies have ever been taken out one at a time. Two of those are two copies gone, unlike two people setting the same number. */
  cut?: number;
  /**
   * Answers to questions about copies moved twice, each under the question's own name ("stack id>number"), so the same answer given on two
   * devices counts once. `gave`: this stack turned out to be short of the copy. `got`: kept with the question, and which stack was named.
   */
  gave?: string[];
  got?: string[];
  /** What the card was when it was logged, so it can still be listed and repaired if the database loses track of it. */
  name?: string;
  set?: string;
  num?: string;
  clash?: Clash[];
}

/** A pocket on a page, numbered across each row from the top left, or a named divider in a box. */
export interface Place { page?: number; side?: 'back'; pocket?: number; divider?: string }

/**
 * The last time someone set how many copies there are, rather than adding or removing some: the number they set, and an id for that one
 * correction. Copies added or removed since aren't in it. Without this, two people correcting 4 to 2 looks like two people taking 2 away.
 */
export interface Counted { id: string; qty: number }

/** Something two devices changed differently. One version is in use, and this is the other, kept until the user chooses. */
export interface Clash { field: string; other: Record<string, unknown>;
  /** For a number of copies: the number in use when this was asked, so copies added since count toward either answer. */
  at?: number;
  /** For a number of copies: the correction in use when this was asked. A newer one answers the question. */
  over?: string;
  /** For a number of copies in a deck: which line. */
  line?: string }

/** 'private' stays out of a public collection. 'trade' is open to friends whatever the collection is, as cards on offer. */
export const SHOWS = ['private', 'public', 'trade'] as const;
export type Show = (typeof SHOWS)[number];

export interface Binder {
  id: string;
  kind: 'binder';
  name: string;
  color: string;
  /** One of the illustrated covers, "print:" and a printing id for a card's art, or "color". A binder without one gets an illustration. */
  cover?: string;
  /** A short label above the name, such as Trade. */
  label?: string;
  pinned?: boolean;
  /** A box with dividers, rather than a binder with pages. */
  box?: boolean;
  /** Pockets on each side of a page. 9 unless it says otherwise. */
  pockets?: 4 | 9 | 12;
  /** Where the binder or box itself is kept, such as "Office, top shelf". Only ever shown to the owner. */
  shelf?: string;
  /** Who may see it. Without this it goes along with the rest of the collection. */
  show?: Show;
  order: number;
  added: number;
  clash?: Clash[];
}

export const BOARDS = ['command', 'main', 'side', 'maybe'] as const;
export type Board = (typeof BOARDS)[number];
export const BOARD_NAME: Record<Board, string> = { command: 'Command zone', main: 'Main deck', side: 'Sideboard', maybe: 'Maybeboard' };

export interface DeckCard {
  /** Keeps a line recognizable after it moves or changes printing. A line that never has goes by its card, board and printing. */
  id?: string;
  oid: string;
  /** Chosen printing, or undefined to use the default one. */
  print?: string;
  qty: number;
  board: Board;
  counted?: Counted;
  /** How many copies have gone from this line to another one, as for a stack. */
  out?: number;
  /** The card's name, in case the database loses track of it. */
  name?: string;
}

export interface Deck {
  id: string;
  kind: 'deck';
  name: string;
  format: string;
  cards: DeckCard[];
  notes?: string;
  /** What the player has said about the deck, for rules that depend on it: whether its loops, and its extra turns, are the plan. */
  meant?: { loops?: boolean; turns?: boolean };
  added: number;
  edited: number;
  clash?: Clash[];
}

/** A checklist. Progress is worked out from the collection and never stored, so nothing here can add a card. */
export interface Goal {
  id: string;
  kind: 'goal';
  name: string;
  /** A set's code, or else a list. */
  set?: string;
  list?: { oid: string; print?: string; name?: string;
    /** What was asked for, so it can still be named if the database loses track of it. */ set?: string; num?: string }[];
  /** One of each card name, or one of each printing. */
  count: 'cards' | 'prints';
  variants: boolean;
  finish: 'any' | 'foil' | 'both';
  pinned?: boolean;
  added: number;
  clash?: Clash[];
}

/** A search kept for later. It holds the question, never the answer, so opening or deleting one can't change a card. */
export interface Rule {
  /** 2 if it uses tags. An app from before tags stops at that, rather than leave the tag out and find everything. */
  v: 1 | 2;
  /** What was typed, kept as it was. */
  text: string;
  /** Read the text as a card name, or as a description, whatever it looks like. */
  as?: 'name' | 'phrase';
  filters: Filters;
  /** Conditions in the app's search terms: at least one of these, and none of those. */
  any: string[];
  not: string[];
  scope: Scope;
  sort: SortKey;
  desc: boolean;
  printings: boolean;
}
export interface Saved {
  id: string;
  kind: 'search';
  name: string;
  rule: Rule;
  pinned?: boolean;
  /** Shown on the shelf like a binder. The cards stay where they are. */
  shelf?: boolean;
  cover?: string;
  added: number;
  clash?: Clash[];
}

/** A label only the owner sees. Stacks point to it by id. */
export interface Tag { id: string; kind: 'tag'; name: string; added: number; clash?: Clash[] }

/** A card the owner is looking for. Its id is the card's own, so the same card can't be on the list twice, even from two phones. */
export interface Want { id: string; kind: 'want'; name: string; qty: number; added: number; clash?: Clash[] }

export type Item = Entry | Binder | Deck | Goal | Saved | Tag | Want;
export type Kind = Item['kind'];
