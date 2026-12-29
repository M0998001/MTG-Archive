// What a deck is missing, and what could be played instead.
import { WantMissing } from './missing.tsx';
import { useMemo, useState } from 'react';
import { missingList, builds, byCloseness, gapText, gapWhy, type Build, type Gap } from '../core/build.ts';
import { goalRows } from '../core/goals.ts';
import { NEW_RULE } from '../core/rule.ts';
import { ruleFor } from '../core/formats.ts';
import { replaceable, replacements } from '../core/replace.ts';
import { lineKey } from '../store/merge.ts';
import { addDeckCard, editDeck, setDeckCard, useData } from '../store/store.ts';
import type { Deck, DeckCard } from '../store/types.ts';
import { useDB } from './app-context.ts';
import { CardRow } from './cards-ui.tsx';
import { Button, copyText, Empty, keepFor, MenuItem, plural, say, Segmented, Sheet, usePref } from './parts.tsx';
import { PickSheet } from './pick.tsx';
import { Icon } from './icons.tsx';
import { go } from './router.ts';

export interface Rules { strict: boolean; basics: boolean }
/** How strict to be, as the user last left it. */
export function useBuildRules() {
  const [strict, setStrict] = usePref<boolean>('build-strict', false), [basics, setBasics] = usePref<boolean>('build-basics', false);
  return { strict, setStrict, basics, setBasics };
}
/** Every deck, checked on its own. */
export function useBuilds({ strict, basics }: Rules): Build[] {
  const db = useDB(), { decks, entries } = useData();
  return useMemo(() => builds(db, decks, entries, { strict, basics }), [db, decks, entries, strict, basics]);
}

const short = (b: Build) => b.gaps.reduce((n, g) => n + g.need, 0);

/** @param free copies of each card this deck may use, when other decks are being built too */
/** @param exact only the printings the list names will do, so the copied list names them too */
export function GapsSheet({ build: b, together, free, exact = false, onClose }: { build: Build; together?: boolean; free?: Map<string, number>; exact?: boolean; onClose: () => void }) {
  const db = useDB();
  const [swap, setSwap] = useState<Gap>();
  const [pick, setPick] = useState(false);
  if (swap) return <ReplaceSheet deck={b.deck} line={swap.line} need={swap.need} free={free} onClose={onClose} onBack={() => setSwap(undefined)} />;
  if (pick) return <PickSheet title={b.deck.name} from={b.deck} onClose={onClose} />;
  const issues = b.standing === 'ready' || b.standing === 'short' ? [] : b.check.issues;
  return (
    <Sheet title={b.deck.name} onClose={onClose} footer={<Button kind="main" wide onClick={() => go(`deck/${b.deck.id}`)}>Open deck</Button>}>
      <p>{b.total ? `${together ? 'With the decks before it built, you have' : 'You have'} ${b.have - b.assumed} of ${plural(b.total, 'card')}${b.assumed ? `, and ${plural(b.assumed, 'basic land')} are taken as given` : ''}.` : 'There are no cards on this list yet.'}</p>
      {issues.length > 0 && <section><h3>{b.standing === 'draft' ? 'To finish the list' : 'To sort out first'}</h3><ul className="change-lines">{issues.slice(0, 6).map((i) => <li key={i.text}>{i.text}</li>)}</ul>{issues.length > 6 && <p className="hint">And {plural(issues.length - 6, 'more thing')}, under Legal in the deck.</p>}</section>}
      {b.gaps.length > 0 && <section><h3>Missing {plural(short(b), 'card')}</h3>
        {b.gaps.map((g) => {
          const card = db.card(g.line.oid), p = card && ((g.line.print && db.printById(g.line.print)) || db.defaultPrinting(card));
          return card && p ? <div key={lineKey(g.line)} className="gap"><CardRow card={card} print={p} onClick={() => go(`card/${card.oid}${g.line.print ? `?p=${g.line.print}` : ''}`)} sub={<><span>Need {g.need}{g.line.board === 'side' ? ' in the sideboard' : ''}</span><span>{gapWhy(g)}</span></>}
            end={replaceable(db, g.line) ? <Button label={`Find a replacement for ${g.name}`} onClick={() => setSwap(g)}>Replace</Button> : null} /></div>
            : <p key={lineKey(g.line)}>{g.need} {g.name}</p>;
        })}</section>}
      {b.swaps.length > 0 && <section><h3>In another printing</h3><p className="hint">These count because the rules don’t care about the printing.</p><ul className="change-lines">{b.swaps.map((s) => <li key={lineKey(s.line)}>{s.qty} {s.name}</li>)}</ul></section>}
      <WantMissing lacking={b.gaps.map((g) => ({ oid: g.line.oid, name: g.name, n: g.need }))} />
      <div>
        {b.gaps.length > 0 && <MenuItem icon="list" detail={gapText(db, b.gaps)} onClick={() => void copyText(missingList(db, [b], exact), `Copied ${plural(short(b), 'missing card')}`)}>Copy the missing cards</MenuItem>}
        {b.have - b.assumed > 0 && !together && <MenuItem icon="pin" detail="Where your copies are, in the order of your shelf" onClick={() => setPick(true)}>Pick list</MenuItem>}
      </div>
    </Sheet>
  );
}

/** @param need how many copies to find something else for */
export function ReplaceSheet({ deck, line, need, free, onClose, onBack }: { deck: Deck; line: DeckCard; need: number; free?: Map<string, number>; onClose: () => void; onBack?: () => void }) {
  const db = useDB(), { owned } = useData();
  const [from, setFrom] = usePref<'owned' | 'missing' | 'all'>('replace-from', 'owned');
  const list = useMemo(() => replacements(db, deck, line, need, { free: free ?? owned, from }), [db, deck, line, need, free, owned, from]);
  const name = (db.card(line.oid)?.name ?? line.name ?? 'this card').split(' // ')[0];
  const use = (card: { oid: string; name: string }, n: number) => {
    let done = 0;
    const undo = editDeck(deck.id, (d) => {
      const now = d.cards.find((c) => lineKey(c) === lineKey(line));
      done = Math.min(n, now?.qty ?? 0);
      return now && done ? { ...d, cards: addDeckCard(setDeckCard(d.cards, { ...now, qty: now.qty - done }), { oid: card.oid, name: card.name, board: now.board, qty: done }) } : d;
    });
    if (done) say(`Swapped ${done > 1 ? `${done} ` : ''}${name} for ${card.name.split(' // ')[0]}`, 'Undo', undo); else say(`${name} isn’t in that deck any more`);
    onClose();
  };
  return (
    <Sheet title={`Replace ${name}`} onClose={onClose} footer={onBack && <Button wide onClick={onBack}>Back to what’s missing</Button>}>
      <p>For {need === 1 ? 'the copy' : `the ${need} copies`} you don’t have in {deck.name}. Nothing changes until you choose one.</p>
      <Segmented label="Replace from" value={from} onChange={setFrom} options={[['owned', 'Cards I own'], ['missing', 'Cards I don’t'], ['all', 'All legal']]} />
      <div>{list.map((r) => (
        <div key={r.card.oid} className="gap"><CardRow card={r.card} print={db.defaultPrinting(r.card)} onClick={() => go(`card/${r.card.oid}`)}
          sub={<>{r.keeps.length > 0 && <span className="keeps">{r.keeps.join(', ')}</span>}{r.loses.length > 0 && <span>{r.loses.join('. ')}</span>}<span>{r.spare ? `${r.spare} to spare${r.n < need ? `, so ${need - r.n} would still be missing` : ''}` : 'You don’t have one to spare'}</span></>}
          end={<Button label={`Use ${r.n === 1 ? '' : `${r.n} `}${r.card.name} instead of ${name}`} onClick={() => use(r.card, r.n)}>Use{r.n > 1 ? ` ${r.n}` : ''}</Button>} /></div>
      ))}</div>
      {!list.length && <Empty title={from === 'owned' ? 'Nothing you own does the same job' : 'Nothing close enough'} action={from === 'owned' ? <Button onClick={() => setFrom('all')}>Look at all legal cards</Button> : <Button onClick={() => go(`deck/${deck.id}`)}>Open deck</Button>}>Only cards that are legal in this {ruleFor(deck.format).name} deck and do something {name} does are shown. Suggest, in the deck, looks more widely.</Empty>}
      {list.length > 0 && <p className="hint">The app compares cost, type, job and what a card can target. Read the card for the rest.</p>}
    </Sheet>
  );
}

/** The way in from the decks. */
export function BuildLink() {
  const list = useBuilds(useBuildRules()), ready = list.filter((b) => b.standing === 'ready').length, near = list.filter((b) => b.standing === 'short').sort(byCloseness)[0];
  return <button type="button" className="loose" onClick={() => go('build')}><span>What can I build?<small>{[ready && `${plural(ready, 'deck')} ready`, near && `${near.deck.name} is ${plural(short(near), 'card')} short`].filter(Boolean).join(', ') || 'See what each list still needs'}</small></span><span><Icon name="chevron" size={18} /></span></button>;
}

/** Things in the collection that are nearly there, each leading to the page that shows them. Nothing appears if there's nothing to say. */
export function WorthALook() {
  const db = useDB(), { entries, goals, decks } = useData(), list = useBuilds(useBuildRules());
  const ready = list.filter((b) => b.standing === 'ready').length, near = [...list].sort(byCloseness).find((b) => b.standing === 'short' && short(b) <= 10);
  const close = useMemo(() => goals.flatMap((g) => { const rows = goalRows(db, g, entries), left = rows.filter((r) => !r.have).length; return left && left <= Math.max(3, rows.length / 10) && left < rows.length ? [{ g, left }] : []; }).sort((a, b) => a.left - b.left), [db, goals, entries]);
  // Only for someone who records where cards are. Otherwise it would be every card.
  const loose = entries.some((e) => e.place) ? entries.reduce((n, e) => n + (e.place ? 0 : e.qty), 0) : 0;
  if (!(decks.length && (ready || near)) && !close.length && !loose) return null;
  return (
    <section><h2>Worth a look</h2>
      {ready > 0 ? <MenuItem icon="decks" detail="One at a time, from the cards you own" onClick={() => go('build')}>{plural(ready, 'deck')} you can build</MenuItem> : near && <MenuItem icon="decks" detail={gapText(db, near.gaps)} onClick={() => go('build')}>{near.deck.name} is {plural(short(near), 'card')} short</MenuItem>}
      {close.slice(0, 2).map(({ g, left }) => <MenuItem key={g.id} icon="star" detail={`${left} left to find`} onClick={() => go(`goal/${g.id}`)}>{g.name} is nearly complete</MenuItem>)}
      {loose > 0 && <MenuItem icon="pin" detail="No page, pocket or divider yet" onClick={() => { keepFor('search-rule', { ...NEW_RULE, scope: { in: 'mine' }, text: '-is:placed' }); go('search'); }}>{plural(loose, 'card')} without a place</MenuItem>}
    </section>
  );
}
