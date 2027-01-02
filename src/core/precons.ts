// Decks sold ready to play, and turning one into a deck here.
import { frontType, type Card, type CardDB, type Finish, type Printing } from './cards.ts';
import { realFinish } from './importers.ts';
import { addDeckCard, type NewEntry } from '../store/store.ts';
import type { Board, DeckCard } from '../store/types.ts';

export interface RawPrecons { v: number; kinds: string[]; sets: string[]; cards: string[]; decks: [name: string, kind: number, set: number, date: string, format: string, command: number[], main: number[], side: number[]][] }
export interface Precon { at: number; name: string; kind: string; set: string; date: string; format: string; /** Names of its commanders. */ leads: string[]; size: number; /** Everything it can be found by, in small letters. */ text: string }
export interface PreconLine { name: string; qty: number; board: Board; finish: Finish; card?: Card; print?: Printing }

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’']/g, '').toLowerCase();
const nameOf = (ref: string) => ref.split(' ').slice(2).join(' ');

export function preconList(raw: RawPrecons): Precon[] {
  return raw.decks.map(([name, kind, set, date, format, command, main], at) => {
    const leads = command.filter((_, i) => !(i % 2)).map((c) => nameOf(raw.cards[c >> 1]).split(' // ')[0]);
    const size = [command, main].flatMap((l) => l.filter((_, i) => i % 2)).reduce((a, b) => a + b, 0);
    return { at, name, kind: raw.kinds[kind], set: raw.sets[set], date, format, leads, size, text: plain(`${name} ${raw.sets[set]} ${leads.join(' ')} ${date.slice(0, 4)} ${raw.kinds[kind]}`) };
  });
}
/** Every word has to be somewhere in its name, set, commander, kind or year. */
export function findPrecons(list: Precon[], words: string): Precon[] {
  const w = plain(words).split(/\s+/).filter(Boolean);
  return w.length ? list.filter((p) => w.every((x) => p.text.includes(x))) : list;
}

/** The cards in one, in the printings it was sold with. A card this app doesn't know has no `card`. */
export function preconCards(db: CardDB, raw: RawPrecons, at: number): PreconLine[] {
  const [, , , , , command, main, side] = raw.decks[at], out: PreconLine[] = [];
  const same = (a: string, b: string) => plain(a).split(' // ')[0] === plain(b).split(' // ')[0];
  for (const [board, list] of [['command', command], ['main', main], ['side', side]] as [Board, number[]][]) for (let i = 0; i < list.length; i += 2) {
    const [set, number] = raw.cards[list[i] >> 1].split(' '), name = nameOf(raw.cards[list[i] >> 1]), foil = list[i] & 1 ? 'foil' : 'nonfoil';
    // The set and number say which printing. If they lead to something else, the name decides, in the same set if it's there.
    let print = db.printBySetNumber(set, number);
    if (!print || !same(print.card.name, name)) { const card = db.byName(name); print = card && (card.prints.map((p) => db.printing(p)).find((p) => p.set.code === set) ?? db.defaultPrinting(card)); }
    out.push({ name, qty: list[i + 1], board, finish: realFinish(print, foil), ...(print ? { card: print.card, print } : {}) });
  }
  return out;
}
export const asDeck = (lines: PreconLine[]): DeckCard[] => lines.reduce<DeckCard[]>((l, c) => (c.print ? addDeckCard(l, { oid: c.card!.oid, name: c.card!.name, print: c.print.id, board: c.board, qty: c.qty }) : l), []);
export const asCopies = (lines: PreconLine[], binder: string | null): NewEntry[] => lines.flatMap((c) => (c.print ? [{ print: c.print.id, oid: c.card!.oid, qty: c.qty, finish: c.finish, condition: 'NM' as const, lang: c.print.lang, binder }] : []));
/** The card whose art stands for it. */
export const faceOf = (lines: PreconLine[]) => (lines.find((l) => l.board === 'command' && l.print) ?? lines.find((l) => l.print && l.finish === 'foil' && /Legendary|Planeswalker/.test(l.card!.type)) ?? lines.find((l) => l.card && !/Land/.test(frontType(l.card))))?.print;
