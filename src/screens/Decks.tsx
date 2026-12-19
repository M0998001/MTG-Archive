import { useMemo, useState } from 'react';
import { canBeCommander, checkDeck, formatName, resolve, RULES, ruleFor } from '../core/formats.ts';
import type { Printing } from '../core/cards.ts';
import { deckColors } from '../core/suggest.ts';
import { newId, save, useData } from '../store/store.ts';
import type { Deck } from '../store/types.ts';
import { useDB } from '../ui/app-context.ts';
import { Button, CardImage, Colors, Empty, Field, Header, IconButton, Select, Sheet } from '../ui/parts.tsx';
import { Icon } from '../ui/icons.tsx';
import { go } from '../ui/router.ts';

export const FORMAT_OPTIONS = [...Object.keys(RULES).map((f) => [f, formatName(f)] as const), ['casual', 'Casual, no rules'] as const];

export function NewDeckSheet({ first, onClose }: { first?: Printing; onClose: () => void }) {
  const [name, setName] = useState('');
  const [format, setFormat] = useState('commander');
  const asCommander = !!first && !!ruleFor(format).command && canBeCommander(first.card, format);
  const create = () => {
    const id = newId();
    const deck: Deck = {
      id, kind: 'deck', name: name.trim() || (first ? first.card.name.split(/,| \/\/ /)[0] : `New ${formatName(format)} deck`), format, added: Date.now(), edited: Date.now(),
      cards: first ? [{ oid: first.card.oid, name: first.card.name, print: first.id, qty: 1, board: asCommander ? 'command' : 'main' }] : [],
    };
    save([deck]);
    onClose();
    go(`deck/${id}`);
  };
  return (
    <Sheet title="New deck" onClose={onClose} footer={<Button kind="main" wide onClick={create}>Create deck</Button>}>
      <form onSubmit={(e) => { e.preventDefault(); create(); }}>
        <Field label="Name">{(id) => <input id={id} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder={first ? first.card.name.split(',')[0] : 'Optional'} />}</Field>
      </form>
      <Select label="Format" value={format} onChange={setFormat} options={FORMAT_OPTIONS} />
      {first && <p className="hint">{asCommander ? `${first.card.name} will be the commander.` : `Starts with ${first.card.name}.`}</p>}
    </Sheet>
  );
}

function DeckCardTile({ deck }: { deck: Deck }) {
  const db = useDB();
  const { owned } = useData();
  const info = useMemo(() => {
    const list = resolve(db, deck);
    const lead = list.find((d) => d.board === 'command') ?? [...list].filter((d) => !/Land/.test(d.card.type)).sort((a, b) => (a.card.rank ?? 1e9) - (b.card.rank ?? 1e9))[0] ?? list[0];
    const playing = list.filter((d) => d.board !== 'maybe');
    return {
      print: lead && ((lead.print && db.printById(lead.print)) || db.defaultPrinting(lead.card)),
      check: checkDeck(db, deck.cards, deck.format), colors: deckColors(list, deck.format),
      total: playing.reduce((n, d) => n + d.qty, 0),
      have: playing.reduce((n, d) => n + Math.min(d.qty, owned.get(d.oid) ?? 0), 0),
    };
  }, [db, deck, owned]);
  return (
    <button type="button" className="deck-tile" onClick={() => go(`deck/${deck.id}`)}>
      <span className="deck-stack">{info.print ? <CardImage print={info.print} size="small" /> : <span className="card-img card-blank" />}</span>
      <span className="deck-text">
        <b>{deck.name}</b>
        <span>{formatName(deck.format)} {info.total > 0 && <Colors mask={info.colors} />}</span>
        <span className={info.check.legal ? 'ok' : 'muted'}>{info.check.legal ? <><Icon name="check" size={16} />Legal, {info.check.count} cards</> : `${info.check.count} of ${ruleFor(deck.format).size} cards`}</span>
        {info.total > 0 && <span className="muted">You own {info.have} of {info.total}</span>}
      </span>
    </button>
  );
}

export function Decks() {
  const { decks } = useData();
  const [sheet, setSheet] = useState(false);
  return (
    <>
      <Header title="Decks" actions={<><IconButton icon="upload" label="Import a deck" onClick={() => go('import?to=deck')} /><IconButton icon="plus" label="New deck" onClick={() => setSheet(true)} /></>} />
      <main>
        {decks.length ? <div className="deck-list">{decks.map((d) => <DeckCardTile key={d.id} deck={d} />)}</div>
          : <Empty title="No decks yet" action={<><Button kind="main" icon="plus" onClick={() => setSheet(true)}>New deck</Button><Button icon="upload" onClick={() => go('import?to=deck')}>Import a deck list</Button></>}>Build a deck and the app checks it against the format’s rules and suggests cards, including ones you already own.</Empty>}
      </main>
      {sheet && <NewDeckSheet onClose={() => setSheet(false)} />}
    </>
  );
}
