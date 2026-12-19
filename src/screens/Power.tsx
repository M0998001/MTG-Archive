import { useEffect, useMemo, useState } from 'react';
import type { Card } from '../core/cards.ts';
import { ComboDB, type Combo, type RawCombos } from '../core/combos.ts';
import { loadExtra } from '../core/extras.ts';
import { formatName, ruleFor } from '../core/formats.ts';
import { blindSpots, bracket, BRACKETS, changerKind, powerOf, RULES_FROM, TYPICAL, type Ask } from '../core/power.ts';
import type { Deck } from '../store/types.ts';
import { useApp } from '../ui/app-context.ts';
import { CardRow } from '../ui/cards-ui.tsx';
import { Button, Chip, Empty, plural } from '../ui/parts.tsx';
import { editDeck, useData } from '../store/store.ts';
import { go } from '../ui/router.ts';

let book: { file: string; db: ComboDB } | undefined;
/** The combo list, or what's wrong with getting it. */
function useCombos(): { combos?: ComboDB; failed: boolean; retry: () => void } {
  const { db, meta } = useApp();
  const [tries, setTries] = useState(0);
  const [got, setGot] = useState(() => (book?.file === meta.files.cards.file ? book!.db : undefined));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (got) return;
    let gone = false;
    setFailed(false);
    void loadExtra<RawCombos>('combos', meta).then(({ data }) => {
      if (data) book = { file: meta.files.cards.file, db: new ComboDB(data, db) };
      if (!gone) { if (data) setGot(book!.db); else setFailed(true); }
    });
    return () => { gone = true; };
  }, [db, meta, got, tries]);
  return { combos: got, failed, retry: () => setTries((n) => n + 1) };
}

const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
const front = (c: Card) => c.name.split(' // ')[0];

export function PowerTab({ deck }: { deck: Deck }) {
  const { db } = useApp();
  const { owned } = useData();
  const { combos, failed, retry } = useCombos();
  const size = deck.cards.filter((c) => c.board === 'main' || c.board === 'command').reduce((n, c) => n + c.qty, 0);
  const led = deck.cards.some((c) => c.board === 'command');
  const ready = size >= 60 && led && (!!combos || failed);
  const p = useMemo(() => (ready ? powerOf(db, deck, combos) : undefined), [db, deck, combos, ready]);
  const full = ruleFor(deck.format).size;
  if (!led || size < 60) return <Empty title={led ? 'A few more cards first' : 'Choose a commander first'}>{led ? `The deck has ${size} of ${full} cards. The power check starts at 60, when there’s enough to play with.` : 'The power check plays practice games with your deck, so it needs to know who leads it.'}</Empty>;
  if (!p) return <p className="hint" role="status">Looking up known combos</p>;
  const official = deck.format === 'commander', { floor } = p;
  const open = floor.asks.filter((a) => a.meant === undefined), blind = blindSpots(db);
  const answer = (a: Ask, yes: boolean) => editDeck(deck.id, (d) => ({ ...d, meant: { ...d.meant, [a.id]: a.meant === yes ? undefined : yes } }));
  const mine = p.almost.filter((a) => owned.has(a.missing.oid) && db.legality(a.missing, deck.format) === 'legal').slice(0, 5);
  return (
    <>
      <section className="power-top">
        <div className="power-score"><b>{p.score % 1 ? p.score.toFixed(1) : p.score}</b><span>out of 10</span></div>
        <div>
          <h2>{official ? `Plays like Bracket ${p.like}` : 'Estimated power'}</h2>
          <p>{official && <>{bracket(p.like).name}. {bracket(p.like).about} </>}Most preconstructed decks land between {TYPICAL.low} and {TYPICAL.high}.</p>
        </div>
      </section>
      <p className="hint">This is an estimate from 300 practice games with nobody getting in the way, so use it to start a conversation. It can’t see clever plays, politics or how well you pilot, and a card it doesn’t understand counts as an ordinary one.{size !== full && ` The deck has ${size} of ${full} cards, so this will change.`}</p>
      {failed && !combos && <div className="notice"><p>The list of known combos couldn’t be downloaded, so this score leaves combos out.</p><Button onClick={retry}>Try again</Button></div>}

      {blind.length > 0 && <p className="hint">The card data came without its lists of {blind.join(', ')}, so those aren’t counted.</p>}
      {p.otherWins.length > 0 && <div><p className="hint">The practice games only win by damage or a known combo. They can’t play out these, so the deck may be stronger than its score:</p><CardLinks cards={p.otherWins} /></div>}

      {official && (
        <section>
          <h2>{floor.bracket === 1 ? 'Nothing listed rules out any bracket' : floor.bracket === 5 ? 'Its cards put it in Bracket 5' : `Its cards put it in Bracket ${floor.bracket} or higher`}</h2>
          {!p.checked && <p className="check-me"><b>Combo check unavailable.</b> A two-card combo could put it in Bracket 4, and this can’t tell.</p>}
          {open.length > 0 && floor.most > floor.bracket && <p>It depends on what you mean to do. It could be Bracket {floor.most}.</p>}
          {floor.asks.length > 0 && <ul className="rule-list asks">{floor.asks.map((a) => (
            <li key={a.id}><b>{a.text}</b><CardLinks cards={a.cards} /><span>{a.question}</span>
              <div className="chips" role="group" aria-label={a.question}><Chip on={a.meant === true} onClick={() => answer(a, true)}>Yes, Bracket {a.at} or higher</Chip><Chip on={a.meant === false} onClick={() => answer(a, false)}>No, it’s incidental</Chip></div></li>
          ))}</ul>}
          {floor.rules.length ? <ul className="rule-list">{floor.rules.map((r) => (
            <li key={r.text}><b>{r.text}</b><span>Allowed from Bracket {r.at}, {bracket(r.at).name}</span><CardLinks cards={r.cards} /></li>
          ))}</ul> : <p className="hint">No Game Changers{floor.asks.length ? '' : `,${p.checked ? ' known two-card combos,' : ''} extra-turn chains`} or mass land denial found.</p>}
          {floor.bracket > p.like && <p className="hint">The rules put it higher than it plays. If those cards are only here for fun, say so before the game. The brackets are about what you mean to do.</p>}
          {p.like > Math.max(2, floor.bracket) && <p className="hint">It plays faster than its cards suggest, so a Bracket {floor.bracket === 1 ? '1 or 2' : floor.bracket} table may find it strong.</p>}
          <details><summary>What the brackets mean</summary>
            <ul className="bracket-list">{BRACKETS.map((b) => <li key={b.n}><b>{b.n}. {b.name}</b><span>{b.about}{b.turns > 0 && ` Expect about ${b.turns} turns before anyone loses.`}</span></li>)}</ul>
            <p className="hint">Wizards of the Coast’s rules of {day(RULES_FROM)}. They’re still in beta, and your table can agree to something else.</p>
          </details>
        </section>
      )}

      <section>
        <h2>What’s behind it</h2>
        {p.parts.map((x) => (
          <div key={x.id} className="power-part">
            <div className="power-name"><h3>{x.name}</h3><span className="power-bar" role="img" aria-label={`${Math.round(x.level)} out of 10`}><i style={{ width: `${x.level * 10}%` }} /></span></div>
            <p>{x.text}{x.id === 'speed' && ` A preconstructed deck takes until about turn ${TYPICAL.turn} and has ${TYPICAL.mana4}.`}</p>
            {x.cards.length > 0 && (x.id === 'cards'
              ? <ul className="changers">{x.cards.map((c) => <li key={c.oid}><button type="button" className="link" onClick={() => go(`card/${c.oid}`)}>{front(c)}</button><small>{changerKind(c) ?? 'Newly listed'}</small></li>)}</ul>
              : <details><summary>{plural(x.cards.length, 'card')}</summary><CardLinks cards={x.cards} /></details>)}
          </div>
        ))}
      </section>

      {combos && (
        <section>
          <h2>Combos in the deck</h2>
          {p.combos.length ? p.combos.slice(0, 12).map((c) => <ComboItem key={c.id} combo={c} />) : <p className="hint">None that this list knows.</p>}
          {p.combos.length > 12 && <p className="hint">And {p.combos.length - 12} more.</p>}
        </section>
      )}
      {mine.length > 0 && (
        <section>
          <h2>One card away, and you own it</h2>
          {mine.map((a) => <div key={a.combo.id}><CardRow card={a.missing} print={db.defaultPrinting(a.missing)} onClick={() => go(`card/${a.missing.oid}`)} sub={<span>With {a.combo.cards.filter((c) => c !== a.missing).map(front).join(' and ')}: {a.combo.makes.slice(0, 2).join(', ').toLowerCase()}</span>} /></div>)}
          <p className="hint">Adding a two-card combo moves a deck to Bracket 4 or higher if it’s part of the plan.</p>
        </section>
      )}
      {combos && <p className="hint">Combos come from <a href="https://commanderspellbook.com" target="_blank" rel="noreferrer">Commander Spellbook</a>, {combos.count.toLocaleString()} of the best known.</p>}
      {!official && <p className="hint">Wizards’ brackets are only for Commander, so {formatName(deck.format)} decks get the estimate alone.</p>}
    </>
  );
}

function CardLinks({ cards }: { cards: Card[] }) {
  return <p className="card-links">{cards.map((c, i) => <span key={c.oid}>{i > 0 && ', '}<button type="button" className="link" onClick={() => go(`card/${c.oid}`)}>{front(c)}</button></span>)}</p>;
}
function ComboItem({ combo: c }: { combo: Combo }) {
  return (
    <div className="combo">
      <b>{c.cards.map(front).join(' + ')}</b>
      {c.needs.length > 0 && <span>Also needs: {c.needs.join(', ').toLowerCase()}</span>}
      <span>{c.makes.join(', ')}</span>
      <a href={`https://commanderspellbook.com/combo/${encodeURIComponent(c.id)}/`} target="_blank" rel="noreferrer">How it works</a>
    </div>
  );
}
