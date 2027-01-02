import { useMemo, useState } from 'react';
import { canBeCommander, checkDeck, formatName, resolve, RULES, ruleFor } from '../core/formats.ts';
import { imageUrl, type CardDB, type Printing } from '../core/cards.ts';
import { allocate } from '../core/allocate.ts';
import { deckColors } from '../core/suggest.ts';
import { newId, save, useData } from '../store/store.ts';
import type { Deck } from '../store/types.ts';
import { useDB } from '../ui/app-context.ts';
import { Button, Colors, Empty, Field, Header, IconButton, MenuItem, plural, Select, Sheet } from '../ui/parts.tsx';
import { BuildLink } from '../ui/build.tsx';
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
      {!first && <div><MenuItem icon="decks" detail="Any deck Wizards has sold ready to play" onClick={() => go('precons')}>Start from a precon</MenuItem></div>}
      {first && <p className="hint">{asCommander ? `${first.card.name} will be the commander.` : `Starts with ${first.card.name}.`}</p>}
    </Sheet>
  );
}

/** The card that stands for a deck: its commander, or else the best known card in it that isn't a land. */
export function leadOf(db: CardDB, deck: Deck, list = resolve(db, deck)): Printing | undefined {
  const lead = list.find((d) => d.board === 'command') ?? [...list].filter((d) => !/Land/.test(d.card.type)).sort((a, b) => (a.card.rank ?? 1e9) - (b.card.rank ?? 1e9))[0] ?? list[0];
  return lead && ((lead.print && db.printById(lead.print)) || db.defaultPrinting(lead.card));
}
/** Its art, for behind the deck's name. */
export const deckArt = (print?: Printing) => (print ? { '--art': `url("${imageUrl(print, 'art_crop')}")` } as React.CSSProperties : undefined);

function DeckTile({ deck }: { deck: Deck }) {
  const db = useDB();
  const { entries } = useData();
  const info = useMemo(() => {
    const list = resolve(db, deck);
    return { print: leadOf(db, deck, list), check: checkDeck(db, deck.cards, deck.format), colors: deckColors(list, deck.format), ...allocate(deck.cards, entries) };
  }, [db, deck, entries]), { check } = info;
  return (
    <button type="button" className="deck-tile" onClick={() => go(`deck/${deck.id}`)}>
      <i style={deckArt(info.print)}>{!info.print && <Icon name="decks" />}{info.total > 0 && <Colors mask={info.colors} />}{info.print && <span className="art-credit">{info.print.artist}</span>}</i>
      <span className="deck-text">
        <b>{deck.name}</b>
        <span className="muted">{formatName(deck.format)}, {check.legal ? plural(check.count, 'card') : `${check.count} of ${ruleFor(deck.format).size} cards`}</span>
        {info.total > 0 && <span className="muted">You own {info.have} of {info.total}</span>}
        {check.legal && <span><Icon name="check" size={15} /> Legal</span>}
      </span>
    </button>
  );
}

export function Decks() {
  const { decks } = useData();
  const [sheet, setSheet] = useState(false);
  const make = <><Button kind="main" icon="plus" onClick={() => setSheet(true)}>New deck</Button><Button icon="upload" onClick={() => go('import?to=deck')}>Import a deck list</Button><Button icon="decks" onClick={() => go('precons')}>Add a precon</Button></>;
  return (
    <>
      <Header top title="Decks" actions={decks.length > 0 && <><IconButton icon="upload" label="Import a deck list" onClick={() => go('import?to=deck')} /><IconButton icon="plus" label="New deck" onClick={() => setSheet(true)} /></>} />
      <main>
        {decks.length ? <><div className="deck-list">{decks.map((d) => <DeckTile key={d.id} deck={d} />)}</div><BuildLink /><button type="button" className="loose" onClick={() => go('precons')}><span>Add a precon<small>Any deck Wizards has sold ready to play</small></span><span><Icon name="chevron" size={18} /></span></button></>
          : <Empty title="No decks yet" action={make}>Build a deck and the app checks it against the format’s rules and suggests cards, including ones you already own.</Empty>}
      </main>
      {sheet && <NewDeckSheet onClose={() => setSheet(false)} />}
    </>
  );
}
