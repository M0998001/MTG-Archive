// Adding cards. The same three ways, scanning, searching by name and bringing in a list, work for the collection, one binder or one deck.
import type { Card, Printing } from '../core/cards.ts';
import { canBeCommander, ruleFor } from '../core/formats.ts';
import { realFinish } from '../core/importers.ts';
import { refOf } from '../core/resolve.ts';
import { addDeckCard, addEntries, editDeck, useData, wantsText } from '../store/store.ts';
import type { Binder, Board, Deck, Entry } from '../store/types.ts';
import { binderLabels } from '../core/binders.ts';
import { MenuItem, Select, Sheet } from './parts.tsx';
import { go } from './router.ts';

/** Where cards are going: the collection with no binder, one binder, or one deck. */
export type Dest = { in: 'collection' } | { in: 'binder' | 'deck'; id: string; /** It was deleted since, so nothing can be added until another place is chosen. */ gone?: true };
type Lists = { binders: Binder[]; decks: Deck[] };
const COLLECTION: Dest = { in: 'collection' };

export const destText = (d: Dest) => (d.in === 'collection' ? 'collection' : `${d.in}:${d.id}`);
/** Read a destination from an address. One that was deleted since is still the one that was asked for, never somewhere else. */
export function readDest(text: string | undefined, { binders, decks }: Lists): Dest | undefined {
  const m = /^(binder|deck):(.+)$/.exec(text ?? '');
  if (!m) return text === 'collection' ? COLLECTION : undefined;
  return (m[1] === 'deck' ? decks : binders).some((x) => x.id === m[2]) ? { in: m[1] as 'binder' | 'deck', id: m[2] } : { in: m[1] as 'binder' | 'deck', id: m[2], gone: true };
}
export const destName = (d: Dest, { binders, decks }: Lists) => (d.in === 'collection' ? 'your collection' : d.gone ? `a ${d.in} that was deleted` : (d.in === 'deck' ? decks : binders).find((x) => x.id === d.id)?.name ?? 'your collection');

/** Where a newly added card belongs: the command zone if the deck still needs a commander and this card can be one. */
export function homeFor(deck: Deck, card: Card): Board {
  return ruleFor(deck.format).command === 'commander' && !deck.cards.length && canBeCommander(card, deck.format) ? 'command' : 'main';
}

/** Add one copy. Does nothing for a place that was deleted. @param named the user chose this very printing, rather than only the card */
export function addOne(d: Dest, print: Printing, named: boolean): { undo: () => void; /** What it did to the wants list, to finish a message with. */ wants: string } {
  const { card } = print;
  if (d.in !== 'collection' && d.gone) return { undo: () => {}, wants: '' };
  if (d.in === 'deck') return { undo: editDeck(d.id, (x) => ({ ...x, cards: addDeckCard(x.cards, { oid: card.oid, name: card.name, board: homeFor(x, card), qty: 1, ...(named ? { print: print.id } : {}) }) })), wants: '' };
  const list = [{ ...refOf(print), qty: 1, finish: realFinish(print, 'nonfoil'), condition: 'NM' as const, lang: print.lang, binder: d.in === 'binder' ? d.id : null }], wants = wantsText(list);
  return { undo: addEntries(list), wants };
}
/** Copies already there. */
export function countIn(d: Dest, print: Printing, named: boolean, { entries, decks }: { entries: Entry[]; decks: Deck[] }): number {
  if (d.in === 'deck') return decks.find((x) => x.id === d.id)?.cards.reduce((n, c) => (c.oid === print.card.oid && (!named || c.print === print.id) ? n + c.qty : n), 0) ?? 0;
  return entries.reduce((n, e) => (e.oid === print.card.oid && (!named || e.print === print.id) && (d.in === 'collection' || e.binder === d.id) ? n + e.qty : n), 0);
}

/** @param lost nothing is chosen yet */
export function DestSelect({ value, onChange, label, lost = false }: { value: Dest; onChange: (d: Dest) => void; label: string; lost?: boolean }) {
  const data = useData(), names = binderLabels(data.binders);
  const gone = value.in !== 'collection' && value.gone;
  return <Select label={gone ? `That ${value.in} was deleted. Where should cards go now?` : label} value={gone || lost ? '' : destText(value)} onChange={(t) => { const d = readDest(t, data); if (d) onChange(d); }}
    options={[...(gone || lost ? [['', 'Choose a place'] as const] : []), ['collection', 'My collection'], ...data.binders.map((b) => [`binder:${b.id}`, `Binder: ${names.get(b.id) ?? b.name}`] as const), ...data.decks.map((d) => [`deck:${d.id}`, `Deck: ${d.name}`] as const)]} />;
}

/** The ways to add cards, opened from wherever the cards should go. */
export function AddCardsSheet({ to, onClose }: { to: Dest; onClose: () => void }) {
  const data = useData(), q = encodeURIComponent(destText(to));
  return (
    <Sheet title={`Add cards to ${destName(to, data)}`} onClose={onClose}>
      <MenuItem icon="scan" detail="Hold them up one at a time" onClick={() => go(`scan?to=${q}`)}>Scan with the camera</MenuItem>
      <MenuItem icon="search" detail="Find each card and tap Add" onClick={() => go(`search?to=${q}`)}>Search by name</MenuItem>
      <MenuItem icon="upload" detail="From another app, a spreadsheet or pasted text" onClick={() => go(`import?to=${q}`)}>Import a list</MenuItem>
    </Sheet>
  );
}
