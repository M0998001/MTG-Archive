// Who sat at a table and what they played. Used to report a game and to start one.
import { useMemo, useState } from 'react';
import type { Card } from '../core/cards.ts';
import { broughtBefore, seatName, whoIs, type Seat } from '../core/pod.ts';
import type { OpenGroup } from '../store/groups.ts';
import { usePeople } from '../store/people.ts';
import { useData } from '../store/store.ts';
import type { Deck } from '../store/types.ts';
import { useDB, useEnv } from './app-context.ts';
import { SearchField } from './find.tsx';
import { Button, CardImage, Chip, cx, Field, IconButton, MenuItem, Sheet } from './parts.tsx';

export type Sat = Pick<Seat, 'player' | 'guest' | 'deck' | 'cards' | 'outBy'> & { /** Tells rows apart while they move. */ key: string; won: boolean };
export type Brought = Pick<Sat, 'deck' | 'cards'>;
let made = 0;
export const sit = (s: Partial<Sat>): Sat => ({ cards: [], won: false, ...s, key: `s${++made}` });

/** What to call a deck: its own name, or its commanders. */
export function useDeckName() {
  const db = useDB();
  return (d: Brought) => d.deck || d.cards.map((c) => db.card(c)?.name.split(' // ')[0]).filter(Boolean).join(' and ') || undefined;
}
/** The commander's picture, or the first letter of a name. */
export function Face({ cards, name }: { cards: string[]; name: string }) {
  const db = useDB(), card = cards.map((c) => db.card(c)).find(Boolean);
  return card ? <CardImage print={db.defaultPrinting(card)} size="small" named /> : <i aria-hidden="true">{name[0]?.toUpperCase()}</i>;
}
export const commandersOf = (d: Deck) => [...new Set(d.cards.filter((c) => c.board === 'command' && c.qty > 0).map((c) => c.oid))].slice(0, 2);

export function SeatPicker({ group, seats, onChange }: { group: OpenGroup; seats: Sat[]; onChange: (s: Sat[]) => void }) {
  const me = usePeople().people?.username, deckName = useDeckName();
  const [adding, setAdding] = useState(false), [name, setName] = useState(''), [deckFor, setDeckFor] = useState<string>();
  const here = new Set(seats.map(whoIs)), full = seats.length >= 8;
  // Guests from earlier games are one tap away too.
  const guests = useMemo(() => { const m = new Map<string, string>(); for (const g of group.games) for (const s of g.seats) if (s.guest && !m.has(whoIs(s)!)) m.set(whoIs(s)!, s.guest); return [...m.values()].slice(0, 8); }, [group.games]);
  const everyone = [...group.members].sort((a, b) => Number(b === me) - Number(a === me)).map((player) => ({ player })), known = [...everyone, ...guests.map((guest) => ({ guest }))];
  const change = (key: string, c: Partial<Sat>) => onChange(seats.map((s) => (s.key === key ? { ...s, ...c } : s)));
  // Who knocked out whom is kept by place, so it follows when places change.
  const reseat = (next: Sat[]) => onChange(next.map((s) => { const by = s.outBy ? seats[s.outBy - 1]?.key : undefined, at = next.findIndex((x) => x.key === by) + 1; return { ...s, outBy: at || undefined }; }));
  const toggle = (p: { player?: string; guest?: string }) => { const who = whoIs(p); if (here.has(who)) reseat(seats.filter((s) => whoIs(s) !== who)); else if (!full) onChange([...seats, sit(p)]); };
  const guest = name.trim(), open = seats.find((s) => s.key === deckFor);
  const addGuest = () => { if (guest && !here.has(whoIs({ guest })) && !full) onChange([...seats, sit({ guest })]); setAdding(false); setName(''); };
  return (
    <>
      <div className="chips" role="group" aria-label="Who played">
        {known.map((p) => <Chip key={whoIs(p)} on={here.has(whoIs(p))} onClick={() => toggle(p)}>{seatName(p)}</Chip>)}
        <Chip onClick={() => setAdding(true)}>Add a guest</Chip>
      </div>
      {seats.length > 0 && <p className="hint">{full ? 'That’s a full table. ' : ''}In turn order. Whoever goes first is at the top.</p>}
      {seats.length > 0 && (
        <ol className="seats">
          {seats.map((s, i) => (
            <li key={s.key}>
              <button type="button" className="seat-main" aria-label={`Deck for ${seatName(s)}${deckName(s) ? `: ${deckName(s)}` : ''}`} onClick={() => setDeckFor(s.key)}><Face cards={s.cards} name={seatName(s)} /><span><b className={cx(!s.player && 'guest')}>{seatName(s)}</b><small>{deckName(s) ?? 'Choose a deck'}</small></span></button>
              <IconButton icon="up" label={`Move ${seatName(s)} up`} disabled={i === 0} onClick={() => { const n = [...seats]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; reseat(n); }} />
              <IconButton icon="close" label={`Take ${seatName(s)} out`} onClick={() => reseat(seats.filter((x) => x !== s))} />
            </li>
          ))}
        </ol>
      )}
      {adding && (
        <Sheet title="Add a guest" onClose={() => setAdding(false)} footer={<Button kind="main" wide disabled={!guest} onClick={addGuest}>Add {guest || 'guest'}</Button>}>
          <form onSubmit={(e) => { e.preventDefault(); addGuest(); }}><Field label="Name" hint="For someone without an account. Use the same name next time, and their games add up.">{(id) => <input id={id} autoComplete="off" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} />}</Field></form>
        </Sheet>
      )}
      {open && <DeckSheet group={group} seat={open} mine={!!me && open.player === me} onPick={(d) => { change(open.key, { deck: d.deck, cards: d.cards }); setDeckFor(undefined); }} onClose={() => setDeckFor(undefined)} />}
    </>
  );
}

function DeckSheet({ group, seat, mine, onPick, onClose }: { group: OpenGroup; seat: Sat; mine: boolean; onPick: (d: Brought) => void; onClose: () => void }) {
  const db = useDB(), env = useEnv(), { decks } = useData(), { shared } = usePeople(), deckName = useDeckName();
  const [text, setText] = useState(''), [name, setName] = useState(seat.deck ?? ''), [cards, setCards] = useState<string[]>(seat.cards);
  const offers = useMemo(() => {
    const before = broughtBefore(group.games, whoIs(seat)), seen = new Set<string>(), key = (d: Brought) => (d.deck ?? d.cards.join()).toLowerCase();
    // A deck of this person's own knows its commanders, so it comes ahead of what was written down before.
    const own = mine ? [...decks].sort((a, b) => b.edited - a.edited).map((d) => ({ deck: d.name.slice(0, 80), cards: commandersOf(d) })) : shared.filter((x) => x.kind === 'deck' && x.owner === seat.player).map((x) => ({ deck: x.name.slice(0, 80), cards: [] as string[] }));
    const latest = before.map((d) => own.find((o) => key(o) === key(d) && o.cards.length) ?? d);
    return [...latest, ...own].filter((d) => d.deck || d.cards.length).filter((d) => !seen.has(key(d)) && seen.add(key(d)));
  }, [group.games, seat.key, decks, shared, mine]);
  const add = (c: Card) => { setCards((l) => (l.includes(c.oid) ? l : [...l, c.oid].slice(-2))); setText(''); };
  const typed = { deck: name.trim() || undefined, cards }, who = seatName(seat);
  return (
    <Sheet title={mine ? 'Your deck' : `${who}’s deck`} onClose={onClose} footer={<Button kind="main" wide disabled={!typed.deck && !cards.length} onClick={() => onPick(typed)}>Use {deckName(typed) ?? 'this deck'}</Button>}>
      {offers.length > 0 && <div className="deck-offers">{offers.slice(0, 40).map((d) => <button type="button" key={`${d.deck}${d.cards}`} className="seat-main" onClick={() => onPick(d)}><Face cards={d.cards} name={deckName(d) ?? '?'} /><span><b className="guest">{deckName(d)}</b>{d.deck && d.cards.length > 0 && <small>{deckName({ cards: d.cards })}</small>}</span></button>)}</div>}
      <section className="deck-typed"><h3>{offers.length ? 'Another deck' : 'What did they play?'.replace('they', mine ? 'you' : 'they')}</h3>
        <SearchField value={text} onChange={setText} placeholder="Find a commander" env={env} onPick={(s) => add(s.card)} />
        {cards.map((c) => <div key={c} className="chosen"><Face cards={[c]} name="?" /><b>{db.card(c)?.name ?? 'A card this app doesn’t know'}</b><IconButton icon="close" label={`Remove ${db.card(c)?.name ?? 'card'}`} onClick={() => setCards(cards.filter((x) => x !== c))} /></div>)}
        <Field label="Deck name" hint={cards.length ? 'Leave it empty to go by the commander.' : undefined}>{(id) => <input id={id} autoComplete="off" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      </section>
      {(seat.deck || seat.cards.length > 0) && <MenuItem icon="close" onClick={() => onPick({ deck: undefined, cards: [] })}>No deck</MenuItem>}
    </Sheet>
  );
}
