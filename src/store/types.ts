import type { Finish } from '../core/cards.ts';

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
  note?: string;
  added: number;
  /** What the card was when it was logged, so it can still be listed and repaired if the database loses track of it. */
  name?: string;
  set?: string;
  num?: string;
  clash?: Clash[];
}

/** Something two devices changed differently. One version is in use, and this is the other, kept until the user chooses. */
export interface Clash { field: string; other: Record<string, unknown> }

export interface Binder {
  id: string;
  kind: 'binder';
  name: string;
  color: string;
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
  added: number;
  edited: number;
  clash?: Clash[];
}

export type Item = Entry | Binder | Deck;
export type Kind = Item['kind'];
