// Moving copies, and putting cards on a deck's list. Dragging, the Move button and the keyboard all end up here.
import { useSyncExternalStore } from 'react';
import { binderLabel } from '../core/binders.ts';
import { formatName } from '../core/formats.ts';
import { forList, moveNote, type Held } from '../core/moves.ts';
import { addDeckCard, editDeck, moveEntries, useData } from '../store/store.ts';
import type { Binder, Deck, Entry } from '../store/types.ts';
import { homeFor } from './add.tsx';
import { NO_BINDER } from './app-context.ts';
import { MenuItem, plural, say, Sheet } from './parts.tsx';

const sum = (l: Entry[]) => l.reduce((n, e) => n + e.qty, 0);

export function moveTo(cards: Entry[], to: string | null, binders: Binder[]) {
  const { moving } = moveNote(cards, binders, NO_BINDER, to), b = binders.find((x) => x.id === to), name = b ? binderLabel(b, binders) : 'no binder';
  if (to && !b) { say('That binder was deleted, so nothing moved'); return; }
  if (!moving) { say(`${cards.length === 1 && cards[0].qty === 1 ? 'It’s' : 'They’re'} there already`); return; }
  const undo = moveEntries(cards.filter((e) => e.binder !== to).map((e) => e.id), to);
  say(`Moved ${plural(moving, 'card')} to ${name}`, 'Undo', undo);
}

export function addToList(deck: Deck, held: Held[]) {
  const add = forList(deck, held), n = add.reduce((k, a) => k + a.qty, 0), left = held.reduce((k, h) => k + (h.entry?.qty ?? 1), 0) - n;
  if (!n) { say(`${deck.name} already has as many as it can`); return; }
  const undo = editDeck(deck.id, (d) => ({ ...d, cards: add.reduce((cards, { card, print, qty }) => addDeckCard(cards, { oid: card.oid, name: card.name, print: print.id, board: homeFor({ ...d, cards }, card), qty }), d.cards) }));
  say(`Added ${plural(n, 'card')} to the list for ${deck.name}${left ? `. ${left.toLocaleString()} more than it can have ${left === 1 ? 'was' : 'were'} left out` : ''}`, 'Undo', undo);
}

export function MoveSheet({ cards, onClose }: { cards: Entry[]; onClose: (done?: boolean) => void }) {
  const { binders } = useData(), from = new Set(cards.map((e) => e.binder)), only = from.size === 1 ? [...from][0] : undefined;
  const item = (id: string | null, name: string) => id === only ? null : <MenuItem key={id} icon={id ? 'collection' : 'close'} detail={moveNote(cards, binders, NO_BINDER, id).moving < sum(cards) ? moveNote(cards.filter((e) => e.binder === id), binders, NO_BINDER, id).text : undefined} onClick={() => { moveTo(cards, id, binders); onClose(true); }}>{name}</MenuItem>;
  return (
    <Sheet title={`Move ${plural(sum(cards), 'card')}`} onClose={() => onClose()}>
      <p className="hint">{moveNote(cards, binders, NO_BINDER).text}</p>
      {binders.map((b) => item(b.id, binderLabel(b, binders)))}
      {item(null, NO_BINDER)}
    </Sheet>
  );
}

export function ListSheet({ held, onClose }: { held: Held[]; onClose: (done?: boolean) => void }) {
  const { decks } = useData();
  return (
    <Sheet title="Add to a deck’s list" onClose={() => onClose()}>
      <p className="hint">This only writes the cards on the list. Your copies stay where they are, and other decks can still count on them.</p>
      {!decks.length && <p>You haven’t made a deck yet.</p>}
      {decks.map((d) => { const n = forList(d, held).reduce((k, a) => k + a.qty, 0); return <MenuItem key={d.id} icon="decks" detail={`${formatName(d.format)}. ${n ? `Adds ${plural(n, 'card')}` : 'It already has as many as it can'}`} onClick={() => { addToList(d, held); onClose(true); }}>{d.name}</MenuItem>; })}
    </Sheet>
  );
}

// Dragging ---------------------------------------------------------------------------------------------------

let held: Held[] | null = null;
const listeners = new Set<() => void>();
const setHeld = (h: Held[] | null) => { held = h; for (const l of listeners) l(); };
/** What's being dragged right now. */
export const useHeld = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => held);
export function startDrag(e: React.DragEvent, cards: Held[]) {
  const n = cards.reduce((k, h) => k + (h.entry?.qty ?? 1), 0), label = document.createElement('div');
  label.className = 'drag-label'; label.textContent = cards.length === 1 ? cards[0].card.name.split(' // ')[0] : plural(n, 'card');
  document.body.append(label);
  e.dataTransfer.setData('text/plain', cards.slice(0, 500).map((h) => h.card.name).join('\n'));
  e.dataTransfer.effectAllowed = 'copyMove';
  e.dataTransfer.setDragImage(label, 12, 12);
  const end = () => { setHeld(null); removeEventListener('dragend', end); };
  addEventListener('dragend', end);
  // Changing the page at the very start of a drag makes some browsers drop it.
  setTimeout(() => { label.remove(); if (e.dataTransfer) setHeld(cards); }, 0);
}
export const dropHeld = (): Held[] => { const h = held ?? []; setHeld(null); return h; };
