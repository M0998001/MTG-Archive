// The cards a deck still needs, and putting them on the wants list.
import { useMemo } from 'react';
import { allocate } from '../core/allocate.ts';
import { toWant, type Lack } from '../core/wants.ts';
import { usePeople } from '../store/people.ts';
import { useData, wantMore } from '../store/store.ts';
import type { Deck } from '../store/types.ts';
import { Who } from '../screens/Wants.tsx';
import { useDB } from './app-context.ts';
import { CardRow } from './cards-ui.tsx';
import { Button, copyText, MenuItem, plural, say, Sheet } from './parts.tsx';
import { go } from './router.ts';

export function WantMissing({ lacking, main }: { lacking: Lack[]; main?: boolean }) {
  const db = useDB(), { wants } = useData();
  const t = useMemo(() => toWant(db, lacking, wants), [db, lacking, wants]);
  if (!t.copies) return t.already ? <Button icon="heart" wide={main} onClick={() => go('wants')}>All on your wants</Button> : null;
  return <Button kind={main ? 'main' : undefined} icon="heart" wide={main} onClick={() => { const undo = wantMore(t.add); say(`Added ${plural(t.copies, 'card')} to your wants`, 'Undo', undo); }}>Add {plural(t.copies, 'card')} to wants</Button>;
}

/** What a deck has that its owner doesn't, leaving out the maybeboard. */
export function MissingSheet({ deck, onClose }: { deck: Deck; onClose: () => void }) {
  const db = useDB(), { entries, wants } = useData(), { matches } = usePeople();
  const lacking = useMemo(() => [...allocate(deck.cards, entries).missing].map(([oid, n]): Lack => ({ oid, n, name: db.card(oid)?.name ?? deck.cards.find((c) => c.oid === oid)?.name ?? 'Unknown card' })), [db, deck, entries]);
  const total = lacking.reduce((n, l) => n + l.n, 0), { basics } = toWant(db, lacking, []), wanted = new Map(wants.map((w) => [w.id, w.qty]));
  const one = basics === 1, basicsLine = !basics ? '' : ` ${basics === total ? (one ? 'It’s a basic land' : 'They’re all basic lands') : one ? '1 is a basic land' : `${basics} are basic lands`}, which ${one ? 'stays' : 'stay'} off your wants.`;
  const list = [...lacking].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Sheet title="Missing cards" onClose={onClose} footer={total ? <WantMissing main lacking={lacking} /> : undefined}>
      <p>{total ? `${deck.name} needs ${plural(total, 'card')} you don’t own.${basicsLine}` : `You own every card in ${deck.name}.`}</p>
      {total > 0 && <MenuItem icon="list" onClick={() => void copyText(list.map((l) => `${l.n} ${l.name.split(' // ')[0]}`).join('\n'), `Copied ${plural(total, 'missing card')}`)}>Copy the list</MenuItem>}
      <div>{list.map((l) => {
        const card = db.card(l.oid), line = deck.cards.find((c) => c.oid === l.oid), who = matches.filter((m) => m.way === 'have' && m.oid === l.oid);
        return card ? <div key={l.oid}><CardRow card={card} print={(line?.print && db.printById(line.print)) || db.defaultPrinting(card)} onClick={() => go(`card/${l.oid}`)} sub={<span>Need {l.n}{wanted.has(l.oid) ? `, ${wanted.get(l.oid)} on your wants` : ''}</span>} end={null} />{who.length > 0 && <Who list={who} />}</div> : <p key={l.oid}>{l.n} {l.name}</p>;
      })}</div>
    </Sheet>
  );
}
