import type { CardDB, Printing } from './cards.ts';
import { placeText } from './places.ts';
import { printOf } from './resolve.ts';
import { CONDITION_NAME, LANGS, type Binder, type Board, type Deck, type Entry, type Goal, type Saved } from '../store/types.ts';

const cell = (v: string | number | undefined) => {
  let s = String(v ?? '');
  // Keep spreadsheet apps from running text that looks like a formula. Numbers are left alone.
  if (/^[=@\t\r]|^[+-](?!\d+(\.\d+)?$)/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (rows: (string | number | undefined)[][]) => rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
// ManaBox grades on the European scale: excellent, good, light played, played, poor.
const MANABOX_COND = { NM: 'near_mint', LP: 'excellent', MP: 'good', HP: 'played', DMG: 'poor' } as const;

export type CsvStyle = 'full' | 'manabox' | 'moxfield';
export function collectionCsv(db: CardDB, entries: Entry[], binders: Binder[], style: CsvStyle): string {
  const name = new Map(binders.map((b) => [b.id, b.name]));
  // Every entry gets a row, even if the card database has lost track of it, so the totals always match the app.
  const rows = entries.map((e) => {
    const p = printOf(db, e), card = p?.card ?? db.card(e.oid);
    return { e, binder: e.binder ? name.get(e.binder) ?? '' : '', p: {
      id: p?.id ?? e.print, number: p?.number ?? e.num ?? '', rarity: p?.rarity ?? '', set: { code: p?.set.code ?? e.set ?? '', name: p?.set.name ?? '' },
      card: { name: card?.name ?? e.name ?? 'Unknown card', mana: card?.mana ?? '', mv: card?.mv ?? '', type: card?.type ?? '' },
    } };
  });
  if (style === 'manabox') {
    return csv([['Binder Name', 'Binder Type', 'Name', 'Set code', 'Set name', 'Collector number', 'Foil', 'Rarity', 'Quantity', 'Scryfall ID', 'Misprint', 'Altered', 'Condition', 'Language'],
      ...rows.map(({ e, p, binder }) => [binder, binder ? 'binder' : '', p.card.name, p.set.code.toUpperCase(), p.set.name, p.number, e.finish === 'nonfoil' ? 'normal' : e.finish, p.rarity, e.qty, p.id, 'false', 'false', MANABOX_COND[e.condition], e.lang])]);
  }
  if (style === 'moxfield') {
    return csv([['Count', 'Tradelist Count', 'Name', 'Edition', 'Condition', 'Language', 'Foil', 'Tags', 'Collector Number', 'Alter', 'Proxy'],
      ...rows.map(({ e, p, binder }) => [e.qty, 0, p.card.name, p.set.code, CONDITION_NAME[e.condition].replace(/ (\w)/, (x) => x.toUpperCase()), LANGS[e.lang] ?? e.lang, e.finish === 'nonfoil' ? '' : e.finish, binder, p.number, 'False', 'False'])]);
  }
  return csv([['Quantity', 'Name', 'Set code', 'Set name', 'Collector number', 'Finish', 'Condition', 'Language', 'Binder', 'Location', 'Rarity', 'Mana cost', 'Mana value', 'Type', 'Note', 'Scryfall ID'],
    ...rows.map(({ e, p, binder }) => [e.qty, p.card.name, p.set.code.toUpperCase(), p.set.name, p.number, e.finish, e.condition, LANGS[e.lang] ?? e.lang, binder, placeText(e.place), p.rarity, p.card.mana, p.card.mv, p.card.type, e.note, p.id])]);
}

export function collectionText(db: CardDB, entries: Entry[]): string {
  return entries.map((e) => {
    const p = printOf(db, e), set = p?.set.code ?? e.set, num = p?.number ?? e.num;
    return `${e.qty} ${p?.card.name ?? db.card(e.oid)?.name ?? e.name ?? `Unknown card ${e.print}`}${set ? ` (${set.toUpperCase()}) ${num ?? ''}`.trimEnd() : ''}${e.finish === 'foil' ? ' *F*' : e.finish === 'etched' ? ' *E*' : ''}`;
  }).join('\n') + '\n';
}

/** A plain list of printings, such as the ones missing from a set. */
export const printingsText = (list: Printing[]): string => list.map((p) => `1 ${p.card.name} (${p.set.code.toUpperCase()}) ${p.number}`).join('\n') + '\n';
export const printingsCsv = (list: Printing[], owned?: Map<string, number>): string =>
  csv([['Name', 'Set code', 'Set name', 'Collector number', 'Rarity', 'Type', 'Copies owned', 'Scryfall ID'], ...list.map((p) => [p.card.name, p.set.code.toUpperCase(), p.set.name, p.number, p.rarity, p.card.type, owned?.get(p.id) ?? 0, p.id])]);

export function deckText(db: CardDB, deck: Deck, opts: { printings?: boolean; maybe?: boolean } = {}): string {
  const list = deck.cards.map((d) => ({ ...d, card: db.card(d.oid) })).sort((a, b) => (a.card?.mv ?? 99) - (b.card?.mv ?? 99) || (a.card?.index ?? 0) - (b.card?.index ?? 0));
  // Apps that read deck lists expect only the front name of a two-sided card, but both halves of a split card.
  const nameOf = (d: (typeof list)[number]) => (d.card ? (d.card.layout === 'split' ? d.card.name : d.card.name.split(' // ')[0]) : d.name ?? `Unknown card ${d.oid}`);
  const part = (title: string, b: Board) => {
    const here = list.filter((d) => d.board === b);
    if (!here.length) return [];
    const lines = new Map<string, number>();
    for (const d of here) {
      const p = opts.printings && d.print ? db.printById(d.print) : undefined;
      const text = `${nameOf(d)}${p ? ` (${p.set.code.toUpperCase()}) ${p.number}` : ''}`;
      lines.set(text, (lines.get(text) ?? 0) + d.qty);
    }
    return [`${title}\n${[...lines].map(([t, n]) => `${n} ${t}`).join('\n')}`];
  };
  return [...part('Commander', 'command'), ...part('Deck', 'main'), ...part('Sideboard', 'side'), ...(opts.maybe ? part('Maybeboard', 'maybe') : [])].join('\n\n') + '\n';
}

export interface Backup { app: 'mtg-archive'; version: 1; made: string; entries: Entry[]; binders: Binder[]; decks: Deck[]; /** Missing in files from before goals existed. */ goals?: Goal[]; /** Missing in files from before searches could be saved. */ searches?: Saved[] }
export const backup = (entries: Entry[], binders: Binder[], decks: Deck[], goals: Goal[] = [], searches: Saved[] = []): string =>
  JSON.stringify({ app: 'mtg-archive', version: 1, made: new Date().toISOString(), entries, binders, decks, goals, searches } satisfies Backup, null, 1);
