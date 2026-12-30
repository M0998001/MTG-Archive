import { tagNames } from '../core/tags.ts';
import { useContext, useMemo, useState } from 'react';
import { CARD, hasBack, type Card } from '../core/cards.ts';
import { formatName, RULES } from '../core/formats.ts';
import { printOf } from '../core/resolve.ts';
import { usePeople } from '../store/people.ts';
import { useData, wantMore } from '../store/store.ts';
import { Who } from './Wants.tsx';
import type { Deck, Entry, Item } from '../store/types.ts';
import { useOps } from '../store/ops.ts';
import { changeLines } from '../core/changes.ts';
import { EntryPanel } from '../ui/entry.tsx';
import { Beside } from '../ui/wide.ts';
import { DeckLinePanel } from './DeckPage.tsx';
import { useDB, useEnv } from '../ui/app-context.ts';
import { AddSheet, AddToDeckSheet, CardLinks, CardRow, EditEntrySheet, entryLine, PrintLine, PrintPicker } from '../ui/cards-ui.tsx';
import { addOne, destName, readDest } from '../ui/add.tsx';
import { Button, CardImage, Empty, Header, Main, Mana, plural, RulesText, say } from '../ui/parts.tsx';
import { whereText } from '../core/places.ts';
import { LocateSheet } from '../ui/locate.tsx';
import { Decisions } from '../ui/decisions.tsx';
import { back as goBack, closeCard, go } from '../ui/router.ts';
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

/** The last few things that happened to copies of this card, or to it in a deck. */
function Lately({ oid }: { oid: string }) {
  const db = useDB(), data = useData(), ops = useOps(), names = { db, binders: data.binders, tags: data.tags };
  const about = useMemo(() => {
    const has = (d: Item | null) => (d?.kind === 'entry' ? d.oid === oid : d?.kind === 'deck' ? d.cards.some((c) => c.oid === oid) : false);
    const copies = (d: Item | null) => (d?.kind === 'deck' ? JSON.stringify(d.cards.filter((c) => c.oid === oid)) : '');
    const out: { id: string; lines: string[]; at: number }[] = [];
    for (const o of ops ?? []) {
      const steps = o.steps.filter((s) => (has(s.before) || has(s.after)) && (s.kind !== 'deck' || copies(s.before) !== copies(s.after)));
      if (steps.length) out.push({ id: o.id, at: o.at, lines: changeLines(steps.flatMap((s) => (s.kind === 'deck' ? [{ ...s, before: s.before && { ...(s.before as Deck), cards: (s.before as Deck).cards.filter((c) => c.oid === oid) }, after: s.after && { ...(s.after as Deck), cards: (s.after as Deck).cards.filter((c) => c.oid === oid) } }] : [s])), names) });
      if (out.length === 5) break;
    }
    return out;
  }, [ops, oid]);
  if (!about.length) return null;
  return <section><h2>Lately</h2><ul className="change-lines">{about.map((o) => <li key={o.id}>{o.lines.slice(0, 2).join('; ')}<small>{new Date(o.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small></li>)}</ul></section>;
}

export function CardPage({ oid, printId, side, to, entry, line }: { /** The stack it was opened from. */ entry?: string; /** The line of a deck it was opened from. */ line?: { deck: string; at: string }; oid: string; printId?: string; side?: string; /** Where cards were being added when this was opened. */ to?: string }) {
  const db = useDB();
  const env = useEnv();
  const data = useData();
  const card = db.card(oid);
  const [back, setBack] = useState(side === 'back');
  const [sheet, setSheet] = useState<'' | 'add' | 'deck' | 'newdeck'>('');
  const [editing, setEditing] = useState<Entry>();
  const [locating, setLocating] = useState<Entry>();
  const about = usePeople().matches.filter((m) => m.oid === oid), theyHave = about.filter((m) => m.way === 'have'), theyWant = about.filter((m) => m.way === 'want'), want = data.wants.find((w) => w.id === oid);
  if (!card) return <><Header title="Card" backTo="search" /><Main><Empty title="This card isn’t in the database">It may have been added to Scryfall recently. New cards arrive every week.</Empty></Main></>;
  const asked = printId ? db.printById(printId) : undefined;
  const print = asked?.card === card ? asked : db.defaultPrinting(card);
  const mine = data.entries.filter((e) => e.oid === oid);
  const dest = readDest(to, data);
  const stack = mine.find((e) => e.id === entry), beside = useContext(Beside);
  const inDecks = data.decks.filter((d) => d.cards.some((c) => c.oid === oid));
  const faces = card.faces ?? [card];
  const flags = [card.flags & CARD.reserved && 'On the Reserved List', card.flags & CARD.gameChanger && 'Commander game changer'].filter(Boolean);
  return (
    <>
      <Header title={card.name.split(' // ')[0]} backTo="search" />
      <Main className="card-page">
        <div className="card-hero">
          <button type="button" className="card-close" aria-label={`Close ${card.name.split(' // ')[0]}`} title="Close" onClick={() => (beside ? closeCard() : goBack('search'))}><CardImage print={print} size="large" face={back ? 'back' : 'front'} eager /></button>
          {hasBack(print) && <Button icon="flip" onClick={() => setBack(!back)}>{back ? 'Show front' : 'Show back'}</Button>}
        </div>
        {stack && (
          <section>
            <dl className="stack-facts">
              <div><dt>Where</dt><dd>{whereText(env.binderName!(stack.binder), stack.place) || env.binderName!(stack.binder)}</dd></div>
              <div><dt>This stack</dt><dd>{[plural(stack.qty, 'copy', 'copies'), entryLine(stack)].filter(Boolean).join(', ')}</dd></div>
              <div><dt>All you own</dt><dd>{plural(mine.reduce((n, e) => n + e.qty, 0), 'copy', 'copies')}{mine.length > 1 && ` in ${mine.length} stacks`}</dd></div>
            </dl>
            <EntryPanel entry={stack} />
          </section>
        )}
        {line && <DeckLinePanel deckId={line.deck} at={line.at} />}
        <div className="action-row">
          {dest && dest.in === 'deck' && !dest.gone && <Button kind="main" wide icon="plus" onClick={() => { const { undo } = addOne(dest, print, true); say(`Added to ${destName(dest, data)}`, 'Undo', undo); }}>Add this printing to {destName(dest, data)}</Button>}
          <Button kind={dest?.in === 'deck' ? 'plain' : 'main'} icon="plus" onClick={() => setSheet('add')}>Add to collection</Button>
          <Button icon="decks" onClick={() => setSheet('deck')}>Add to deck</Button>
          <Button icon="heart" onClick={() => { if (want) { go('wants'); return; } const undo = wantMore([{ oid, name: card.name, by: 1 }]); say('On your wants', 'Undo', undo); }}>{want ? `Wanted: ${want.qty}` : 'Add to wants'}</Button>
        </div>
        {theyHave.length > 0 && <Who list={theyHave} />}
        {theyWant.length > 0 && <p className="hint">{theyWant.map((m) => `${m.friend} wants ${m.qty}`).join(', ')}.</p>}
        <CardLinks print={print} />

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

        {card.prints.length > 1 && <section><h2>{plural(card.prints.length, 'printing')}</h2><PrintPicker card={card} value={print.index} onPick={(p) => { setBack(false); go(`card/${oid}?p=${p.id}${to ? `&to=${to}` : ''}${entry ? `&e=${entry}` : ''}`, { replace: true }); }} /></section>}
        {beside && <Lately oid={oid} />}
      </Main>
      {sheet === 'add' && <AddSheet print={print} binder={dest?.in === 'binder' && !dest.gone ? dest.id : undefined} onClose={() => setSheet('')} />}
      {sheet === 'deck' && <AddToDeckSheet print={print} onClose={() => setSheet('')} onNew={() => setSheet('newdeck')} />}
      {sheet === 'newdeck' && <NewDeckSheet first={print} onClose={() => setSheet('')} />}
      {locating && <LocateSheet entry={locating} onClose={() => setLocating(undefined)} />}
      {editing && <EditEntrySheet entry={editing} onClose={() => setEditing(undefined)} />}
    </>
  );
}
