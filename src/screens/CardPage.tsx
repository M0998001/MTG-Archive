import { tagNames } from '../core/tags.ts';
import { useState } from 'react';
import { CARD, hasBack, type Card } from '../core/cards.ts';
import { formatName, RULES } from '../core/formats.ts';
import { printOf } from '../core/resolve.ts';
import { useData } from '../store/store.ts';
import type { Entry } from '../store/types.ts';
import { useDB, useEnv } from '../ui/app-context.ts';
import { AddSheet, AddToDeckSheet, CardRow, EditEntrySheet, entryLine, PrintLine, PrintPicker } from '../ui/cards-ui.tsx';
import { addOne, destName, readDest } from '../ui/add.tsx';
import { Button, CardImage, Empty, Header, Mana, plural, RulesText, say } from '../ui/parts.tsx';
import { whereText } from '../core/places.ts';
import { LocateSheet } from '../ui/locate.tsx';
import { Decisions } from '../ui/decisions.tsx';
import { go } from '../ui/router.ts';
import { NewDeckSheet } from './Decks.tsx';

const STATE = { legal: 'Legal', not_legal: 'Not legal', banned: 'Banned', restricted: 'Restricted' } as const;

export function Legality({ card }: { card: Card }) {
  const db = useDB();
  return (
    <ul className="legality">
      {db.formats.filter((f) => RULES[f]).map((f) => {
        const l = db.legality(card, f);
        const text = f === 'paupercommander' && l === 'restricted' ? 'Commander only' : STATE[l];
        return <li key={f} className={`l-${l}`}><span>{formatName(f)}</span><b>{text}</b></li>;
      })}
    </ul>
  );
}

export function CardPage({ oid, printId, side, to }: { oid: string; printId?: string; side?: string; /** Where cards were being added when this was opened. */ to?: string }) {
  const db = useDB();
  const env = useEnv();
  const data = useData();
  const card = db.card(oid);
  const [back, setBack] = useState(side === 'back');
  const [sheet, setSheet] = useState<'' | 'add' | 'deck' | 'newdeck'>('');
  const [editing, setEditing] = useState<Entry>();
  const [locating, setLocating] = useState<Entry>();
  if (!card) return <><Header title="Card" backTo="search" /><main><Empty title="This card isn’t in the database">It may have been added to Scryfall recently. New cards arrive every week.</Empty></main></>;
  const asked = printId ? db.printById(printId) : undefined;
  const print = asked?.card === card ? asked : db.defaultPrinting(card);
  const mine = data.entries.filter((e) => e.oid === oid);
  const dest = readDest(to, data);
  const inDecks = data.decks.filter((d) => d.cards.some((c) => c.oid === oid));
  const faces = card.faces ?? [card];
  const flags = [card.flags & CARD.reserved && 'On the Reserved List', card.flags & CARD.gameChanger && 'Commander game changer'].filter(Boolean);
  return (
    <>
      <Header title={card.name.split(' // ')[0]} backTo="search" />
      <main className="card-page">
        <div className="card-hero">
          <CardImage print={print} size="large" face={back ? 'back' : 'front'} eager />
          {hasBack(print) && <Button icon="flip" onClick={() => setBack(!back)}>{back ? 'Show front' : 'Show back'}</Button>}
        </div>
        <div className="action-row">
          {dest && dest.in === 'deck' && !dest.gone && <Button kind="main" wide icon="plus" onClick={() => { const undo = addOne(dest, print, true); say(`Added to ${destName(dest, data)}`, 'Undo', undo); }}>Add this printing to {destName(dest, data)}</Button>}
          <Button kind={dest?.in === 'deck' ? 'plain' : 'main'} icon="plus" onClick={() => setSheet('add')}>Add to collection</Button>
          <Button icon="decks" onClick={() => setSheet('deck')}>Add to deck</Button>
        </div>

        {faces.map((f, i) => (
          <section key={i} className="card-text">
            <h2>{f.name}<Mana cost={f.mana} /></h2>
            <p className="type">{f.type}</p>
            {f.text && <RulesText text={f.text} />}
            {f.power != null && <p className="pt">{f.power}/{f.toughness}</p>}
            {f.loyalty != null && <p className="pt">Loyalty {f.loyalty}</p>}
            {f.defense != null && <p className="pt">Defense {f.defense}</p>}
          </section>
        ))}
        <p className="print-facts"><PrintLine print={print} /><span>Illustrated by {print.artist || 'an unknown artist'}, {print.released.slice(0, 4)}</span>{flags.map((x) => <span key={String(x)}>{x}</span>)}</p>

        <section>
          <h2>Your copies</h2>
          <Decisions only={oid} />
          {mine.length ? mine.map((e) => {
            const p = printOf(db, e) ?? print;
            return <CardRow key={e.id} card={card} print={p} onClick={() => setEditing(e)} sub={<><PrintLine print={p} /><span className={e.place && 'row-where'}>{whereText(env.binderName!(e.binder), e.place) || env.binderName!(e.binder)}</span>{entryLine(e) && <span>{entryLine(e)}</span>}{tagNames(e, env.tags!).length > 0 && <span>{tagNames(e, env.tags!).join(', ')}</span>}</>} end={<span className="row-ends"><span className="qty">{e.qty}×</span><Button label={e.place ? `Show where these are: ${whereText(env.binderName!(e.binder), e.place)}` : 'Choose where these are kept'} icon="pin" onClick={() => setLocating(e)}>{e.place ? 'Find' : 'Place'}</Button></span>} />;
          }) : <p className="hint">You haven’t logged this card yet.</p>}
          {inDecks.length > 0 && <p className="deck-links">In {inDecks.map((d, i) => <span key={d.id}>{i > 0 && ', '}<button type="button" className="link" onClick={() => go(`deck/${d.id}`)}>{d.name}</button></span>)}</p>}
        </section>

        <section><h2>Where it’s legal</h2><Legality card={card} /></section>

        {card.prints.length > 1 && <section><h2>{plural(card.prints.length, 'printing')}</h2><PrintPicker card={card} value={print.index} onPick={(p) => { setBack(false); go(`card/${oid}?p=${p.id}${to ? `&to=${to}` : ''}`, { replace: true }); }} /></section>}
        <p className="hint"><a href={`https://scryfall.com/card/${print.set.code}/${encodeURIComponent(print.number)}`} target="_blank" rel="noreferrer">Rulings on Scryfall</a> <button type="button" className="link card-prices" onClick={() => go(`value?card=${oid}`)}>Prices</button></p>
      </main>
      {sheet === 'add' && <AddSheet print={print} binder={dest?.in === 'binder' && !dest.gone ? dest.id : undefined} onClose={() => setSheet('')} />}
      {sheet === 'deck' && <AddToDeckSheet print={print} onClose={() => setSheet('')} onNew={() => setSheet('newdeck')} />}
      {sheet === 'newdeck' && <NewDeckSheet first={print} onClose={() => setSheet('')} />}
      {locating && <LocateSheet entry={locating} onClose={() => setLocating(undefined)} />}
      {editing && <EditEntrySheet entry={editing} onClose={() => setEditing(undefined)} />}
    </>
  );
}
