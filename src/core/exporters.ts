import type { CardDB } from './cards.ts';
import { resolve } from './formats.ts';
import { CONDITION_NAME, LANGS, type Binder, type Board, type Deck, type Entry } from '../store/types.ts';

const cell = (v: string | number | undefined) => {
  let s = String(v ?? '');
  // Keep spreadsheet apps from running text that looks like a formula. Numbers are left alone.
  if (/^[=@\t\r]|^[+-](?!\d+(\.\d+)?$)/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (rows: (string | number | undefined)[][]) => rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
const MANABOX_COND = { NM: 'near_mint', LP: 'light_played', MP: 'played', HP: 'poor', DMG: 'damaged' } as const;

export type CsvStyle = 'full' | 'manabox' | 'moxfield';
export function collectionCsv(db: CardDB, entries: Entry[], binders: Binder[], style: CsvStyle): string {
  const name = new Map(binders.map((b) => [b.id, b.name]));
  const rows = entries.flatMap((e) => { const p = db.printById(e.print); return p ? [{ e, p, binder: e.binder ? name.get(e.binder) ?? '' : '' }] : []; });
  if (style === 'manabox') {
    return csv([['Binder Name', 'Binder Type', 'Name', 'Set code', 'Set name', 'Collector number', 'Foil', 'Rarity', 'Quantity', 'Scryfall ID', 'Misprint', 'Altered', 'Condition', 'Language'],
      ...rows.map(({ e, p, binder }) => [binder, binder ? 'binder' : '', p.card.name, p.set.code.toUpperCase(), p.set.name, p.number, e.finish === 'nonfoil' ? 'normal' : e.finish, p.rarity, e.qty, p.id, 'false', 'false', MANABOX_COND[e.condition], e.lang])]);
  }
  if (style === 'moxfield') {
    return csv([['Count', 'Tradelist Count', 'Name', 'Edition', 'Condition', 'Language', 'Foil', 'Tags', 'Collector Number', 'Alter', 'Proxy'],
      ...rows.map(({ e, p, binder }) => [e.qty, 0, p.card.name, p.set.code, CONDITION_NAME[e.condition].replace(/ (\w)/, (x) => x.toUpperCase()), LANGS[e.lang] ?? e.lang, e.finish === 'nonfoil' ? '' : e.finish, binder, p.number, 'False', 'False'])]);
  }
  return csv([['Quantity', 'Name', 'Set code', 'Set name', 'Collector number', 'Finish', 'Condition', 'Language', 'Binder', 'Rarity', 'Mana cost', 'Mana value', 'Type', 'Note', 'Scryfall ID'],
    ...rows.map(({ e, p, binder }) => [e.qty, p.card.name, p.set.code.toUpperCase(), p.set.name, p.number, e.finish, e.condition, LANGS[e.lang] ?? e.lang, binder, p.rarity, p.card.mana, p.card.mv, p.card.type, e.note, p.id])]);
}

export function collectionText(db: CardDB, entries: Entry[]): string {
  return entries.flatMap((e) => {
    const p = db.printById(e.print);
    return p ? [`${e.qty} ${p.card.name} (${p.set.code.toUpperCase()}) ${p.number}${e.finish === 'foil' ? ' *F*' : e.finish === 'etched' ? ' *E*' : ''}`] : [];
  }).join('\n') + '\n';
}

export function deckText(db: CardDB, deck: Deck, opts: { printings?: boolean; maybe?: boolean } = {}): string {
  const list = resolve(db, deck).sort((a, b) => a.card.mv - b.card.mv || a.card.index - b.card.index);
  const line = (d: (typeof list)[number]) => {
    const p = d.print && db.printById(d.print);
    // Apps that read deck lists expect only the front name of a two-sided card, but both halves of a split card.
    const name = d.card.layout === 'split' ? d.card.name : d.card.name.split(' // ')[0];
    return `${d.qty} ${name}${opts.printings && p ? ` (${p.set.code.toUpperCase()}) ${p.number}` : ''}`;
  };
  const part = (title: string, b: Board) => { const l = list.filter((d) => d.board === b); return l.length ? [`${title}\n${l.map(line).join('\n')}`] : []; };
  return [...part('Commander', 'command'), ...part('Deck', 'main'), ...part('Sideboard', 'side'), ...(opts.maybe ? part('Maybeboard', 'maybe') : [])].join('\n\n') + '\n';
}

export interface Backup { app: 'mtg-archive'; version: 1; made: string; entries: Entry[]; binders: Binder[]; decks: Deck[] }
export const backup = (entries: Entry[], binders: Binder[], decks: Deck[]): string =>
  JSON.stringify({ app: 'mtg-archive', version: 1, made: new Date().toISOString(), entries, binders, decks } satisfies Backup, null, 1);

export function readBackup(text: string): Backup | null {
  if (!/^\s*\{/.test(text)) return null;
  try {
    const b = JSON.parse(text);
    if (b?.app !== 'mtg-archive' || !Array.isArray(b.entries) || !Array.isArray(b.binders) || !Array.isArray(b.decks)) return null;
    return b;
  } catch { return null; }
}
