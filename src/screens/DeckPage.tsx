import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { COLOR_NAME, colorsOf, frontType, isExtra, landOnBack, mainType, playsAsLand, TYPES, type Card, type CardDB } from '../core/cards.ts';
import { deckText } from '../core/exporters.ts';
import { canBeCommander, cardLegalityByFormat, checkDeck, copyLimit, formatName, resolve, ruleFor, type Resolved } from '../core/formats.ts';
import { nameOf } from '../core/query.ts';
import { plain } from '../core/cards.ts';
import { allocate } from '../core/allocate.ts';
import { analyze, ROLES, suggest, themeName, weakest, type Analysis, type Role } from '../core/suggest.ts';
import { drawChance } from '../core/stats.ts';
import { addDeckCard, changeDeckLine, countDeckCard, editDeck, newId, save, saveEdited, setDeckCard, useData } from '../store/store.ts';
import { lineKey } from '../store/merge.ts';
import { BOARD_NAME, BOARDS, type Board, type Deck, type DeckCard } from '../store/types.ts';
import { useDB } from '../ui/app-context.ts';
import { AddCardsSheet, homeFor } from '../ui/add.tsx';
import { CardLinks, CardRow, CardTile, PrintPicker } from '../ui/cards-ui.tsx';
import { Bars, Columns, Meter } from '../ui/charts.tsx';
import { Icon } from '../ui/icons.tsx';
import { Button, CardImage, Chip, Confirm, copyText, Empty, Field, giveFile, Header, IconButton, MenuItem, plural, say, Segmented, Select, Sheet, Stepper, useKept, usePref } from '../ui/parts.tsx';
import { go, useRoute } from '../ui/router.ts';
import { useWide } from '../ui/wide.ts';
import { useArt } from '../store/artwork.ts';
import { ArtSheet, artLine, artOf } from '../ui/artwork.tsx';
import { MissingSheet } from '../ui/missing.tsx';
import { PickSheet } from '../ui/pick.tsx';
import { ReplaceSheet } from '../ui/build.tsx';
import { replaceable } from '../core/replace.ts';
import { ShareSheet } from '../ui/share-sheet.tsx';
import { deckArt, FORMAT_OPTIONS, leadOf } from './Decks.tsx';
import { PowerTab } from './Power.tsx';
import { upgradable } from '../core/upgrade.ts';
import { ageText, money, priceInDeck } from '../core/prices.ts';
import { usePrices } from '../ui/prices.ts';

const printOf = (db: CardDB, d: { print?: string; card: Card }) => (d.print && db.printById(d.print)) || db.defaultPrinting(d.card);
type Tab = 'cards' | 'suggest' | 'power' | 'stats' | 'legal';
/** Brackets and the practice games are about 100-card decks with a commander. */
const rated = (format: string) => { const r = ruleFor(format); return r.command === 'commander' && r.size === 100; };

export function groupDeck(list: Resolved[], by?: (a: Resolved, b: Resolved) => number): { title: string; n: number; cards: Resolved[]; also?: string }[] {
  const sort = (l: Resolved[]) => l.sort((a, b) => by?.(a, b) || a.card.mv - b.card.mv || a.card.index - b.card.index);
  const sum = (l: Resolved[]) => l.reduce((n, d) => n + d.qty, 0);
  const out: { title: string; n: number; cards: Resolved[]; also?: string }[] = [];
  const push = (title: string, cards: Resolved[]) => { if (cards.length) out.push({ title, cards: sort(cards), n: sum(cards) }); };
  push('Command zone', list.filter((d) => d.board === 'command'));
  const name: Record<string, string> = { Sorcery: 'Sorceries' };
  for (const t of [...TYPES, 'Other']) push(t === 'Other' ? t : name[t] ?? `${t}s`, list.filter((d) => d.board === 'main' && mainType(d.card) === t));
  // A spell with a land on its back is listed as the spell, and counted here.
  const backs = sum(list.filter((d) => d.board === 'main' && landOnBack(d.card))), lands = out.find((g) => g.title === 'Lands');
  if (backs && lands) lands.also = `+ ${backs} double-faced`;
  push('Sideboard', list.filter((d) => d.board === 'side'));
  push('Maybeboard', list.filter((d) => d.board === 'maybe'));
  return out;
}

export function DeckPage({ id }: { id: string }) {
  const db = useDB();
  const data = useData();
  const deck = data.decks.find((d) => d.id === id);
  const [tab, setTab] = useKept<Tab>(`deck-tab-${id}`, 'cards');
  const [sheet, setSheet] = useState<'' | 'add' | 'menu' | 'edit' | 'share' | 'delete' | 'export' | 'pick' | 'art' | 'missing'>('');
  const art = useArt(), kept = art.decks;
  const check = useMemo(() => deck && checkDeck(db, deck.cards, deck.format), [db, deck]);
  if (!deck || !check) return <><Header title="Deck" backTo="decks" /><main><Empty title="This deck was deleted" action={<Button onClick={() => go('decks')}>Go to your decks</Button>} /></main></>;
  const rule = ruleFor(deck.format), list = resolve(db, deck), lead = leadOf(db, deck, list), stock = allocate(deck.cards, data.entries);
  const leaders = list.filter((d) => d.board === 'command').map((d) => d.card.name.split(' // ')[0]);
  const file = (deck.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, '-') || 'deck') + '.txt';
  return (
    <>
      <Header over title={deck.name} backTo="decks" actions={<IconButton icon="more" label="Deck options" onClick={() => setSheet('menu')} />} />
      <div className="hero">
        <div className="hero-art" style={deckArt(lead)} aria-hidden="true" />
        <div className="hero-in">
          <div><h1>{deck.name}</h1><p>{leaders.length ? `${deck.format === 'commander' ? 'Commander' : formatName(deck.format)}: ${leaders.join(' and ')}` : formatName(deck.format)}{check.side ? `, ${check.side} in sideboard` : ''}</p></div>
          <div className="hero-do">
            {deck.format === 'commander' && deck.cards.length > 0 ? <><Button kind="main" icon="play" onClick={() => go(`playtest?deck=${deck.id}`)}>Playtest this deck</Button><IconButton icon="plus" label="Add cards" onClick={() => setSheet('add')} /></> : <Button kind="main" icon="plus" onClick={() => setSheet('add')}>Add cards</Button>}
            <IconButton icon="share" label="Share deck" onClick={() => setSheet('share')} />
          </div>
          {deck.cards.length > 0 && <div className="standing">
            <span><b>{check.count}</b>{check.count < rule.size || (rule.exact && check.count !== rule.size) ? ` of ${rule.size}` : ''} cards</span><span><b>{stock.have}</b> owned</span>{stock.total > stock.have && <button type="button" className="link" onClick={() => setSheet('missing')}>{stock.total - stock.have} to find</button>}
            {check.legal ? <span className="ok"><Icon name="check" size={17} />Legal</span> : <button type="button" className="link" onClick={() => setTab('legal')}>{plural(check.issues.length, 'thing')} to fix</button>}
          </div>}
          <Segmented text label="Deck view" value={tab} onChange={setTab} options={[['cards', 'Cards'], ['suggest', 'Suggest'], ...(rated(deck.format) ? [['power', 'Power'] as const] : []), ['stats', 'Stats'], ['legal', 'Legality']]} />
        </div>
      </div>
      <main>
        {tab === 'cards' && <CardsTab deck={deck} />}
        {tab === 'suggest' && <SuggestTab deck={deck} />}
        {tab === 'power' && rated(deck.format) && <PowerTab deck={deck} />}
        {tab === 'stats' && <StatsTab deck={deck} />}
        {tab === 'legal' && <LegalTab deck={deck} />}
      </main>
      {sheet === 'menu' && (
        <Sheet title={deck.name} onClose={() => setSheet('')}>
          <MenuItem icon="plus" detail="Scan, search by name or import a list" onClick={() => setSheet('add')}>Add cards</MenuItem>
          <MenuItem icon="edit" onClick={() => setSheet('edit')}>Name, format and notes</MenuItem>
          <MenuItem icon="pin" detail="Where your copies are, in the order of your shelf" onClick={() => setSheet('pick')}>Pick list</MenuItem>
          <MenuItem icon="history" detail="See earlier versions and go back to one" onClick={() => go(`history?deck=${deck.id}`)}>History</MenuItem>
          <MenuItem icon="share" detail="With friends, or anyone with a link" onClick={() => setSheet('share')}>Share deck</MenuItem>
          <MenuItem icon="download" onClick={() => setSheet('export')}>Export</MenuItem>
          <MenuItem icon="photo" detail={kept.includes(deck.id) ? artLine(artOf(db, art, deck)) : 'Keep its pictures for when there’s no connection'} onClick={() => setSheet('art')}>Artwork for offline</MenuItem>
          {data.decks.length > 1 && <MenuItem icon="arrange" detail="See what two lists share and where they differ" onClick={() => go(`compare?a=${deck.id}`)}>Compare with another deck</MenuItem>}
          <MenuItem icon="heart" detail={stock.total > stock.have ? `${plural(stock.total - stock.have, 'card')} you don’t own. Add them to your wants, or copy the list` : 'You own every card in this deck'} onClick={() => setSheet('missing')}>Missing cards</MenuItem>
          <MenuItem icon="decks" onClick={() => { const nid = newId(); save([{ ...deck, id: nid, name: `${deck.name} copy`, added: Date.now(), edited: Date.now() }]); setSheet(''); go(`deck/${nid}`, { replace: true }); say('Deck duplicated'); }}>Duplicate</MenuItem>
          <MenuItem icon="trash" danger onClick={() => setSheet('delete')}>Delete deck</MenuItem>
        </Sheet>
      )}
      {sheet === 'add' && <AddCardsSheet to={{ in: 'deck', id: deck.id }} onClose={() => setSheet('')} />}
      {sheet === 'missing' && <MissingSheet deck={deck} onClose={() => setSheet('')} />}
      {sheet === 'art' && <ArtSheet deck={deck} onClose={() => setSheet('')} />}
      {sheet === 'pick' && <PickSheet title={deck.name} from={deck} onClose={() => setSheet('')} />}
      {sheet === 'edit' && <DeckSheet deck={deck} onClose={() => setSheet('')} />}
      {sheet === 'share' && <ShareSheet kind="deck" target={deck.id} name={deck.name} onClose={() => setSheet('')} />}
      {sheet === 'export' && (
        <Sheet title="Export deck" onClose={() => setSheet('')}>
          <MenuItem icon="list" detail="Works in Arena, MTGO, Moxfield, Archidekt and ManaBox" onClick={() => { void copyText(deckText(db, deck), 'Deck list copied'); setSheet(''); }}>Copy deck list</MenuItem>
          <MenuItem icon="list" detail="Includes the set and number you chose for each card" onClick={() => { void copyText(deckText(db, deck, { printings: true, maybe: true }), 'Deck list copied'); setSheet(''); }}>Copy with printings</MenuItem>
          <MenuItem icon="download" onClick={() => { void giveFile(file, deckText(db, deck, { printings: true, maybe: true }), 'text/plain'); setSheet(''); }}>Text file</MenuItem>
        </Sheet>
      )}
      {sheet === 'delete' && <Confirm title={`Delete ${deck.name}?`} danger action="Delete deck" onClose={() => setSheet('')} onConfirm={() => { const undo = save([], [deck.id]); go('decks', { replace: true }); say(`Deleted ${deck.name}`, 'Undo', undo); }}>The cards stay in your collection.</Confirm>}
    </>
  );
}

function DeckSheet({ deck, onClose }: { deck: Deck; onClose: () => void }) {
  const [opened] = useState(deck);
  const [name, setName] = useState(deck.name);
  const [format, setFormat] = useState(deck.format);
  const [notes, setNotes] = useState(deck.notes ?? '');
  return (
    <Sheet title="Edit deck" onClose={onClose} footer={<Button kind="main" wide disabled={!name.trim()} onClick={() => { if (!saveEdited(opened, { ...opened, name: name.trim(), format, notes: notes.trim() || undefined, edited: Date.now() })) say('That deck was deleted in another tab or on another phone, so nothing was saved'); onClose(); }}>Save deck</Button>}>
      <Field label="Name">{(id) => <input id={id} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />}</Field>
      <Select label="Format" value={format} onChange={setFormat} options={FORMAT_OPTIONS} />
      <Field label="Notes" hint="Only you can see these.">{(id) => <textarea id={id} rows={5} maxLength={4000} value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
    </Sheet>
  );
}

function QuickAdd({ deck, children }: { deck: Deck; children?: ReactNode }) {
  const db = useDB();
  const { owned } = useData();
  const [text, setText] = useState('');
  const q = useDeferredValue(plain(text.trim()));
  const fi = db.formats.indexOf(deck.format);
  const found = useMemo(() => {
    if (q.length < 2) return [];
    const words = q.split(/\s+/);
    return db.cards
      .filter((c) => !isExtra(c) && words.every((w) => nameOf(c).includes(w)))
      .map((c) => ({ c, s: (nameOf(c) === q ? 4e6 : nameOf(c).startsWith(q) ? 2e6 : 0) + (owned.has(c.oid) ? 1e6 : 0) + (fi >= 0 && c.legal[fi] === 'n' ? -3e6 : 0) - (c.rank ?? 40000) }))
      .sort((a, b) => b.s - a.s).slice(0, 8).map((x) => x.c);
  }, [q, db, owned, fi]);
  return (
    <div className="quick-add">
      <div className="search-bar"><label className="search-box"><Icon name="plus" size={20} /><input type="search" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label="Add a card by name" placeholder="Add a card by name" value={text} onChange={(e) => setText(e.target.value)} /></label>{children}</div>
      {found.length > 0 && (
        <div className="quick-list">
          {found.map((c) => {
            const board = homeFor(deck, c);
            const have = deck.cards.filter((x) => x.oid === c.oid && x.board === board).reduce((n, x) => n + x.qty, 0);
            const l = fi >= 0 ? db.legality(c, deck.format) : 'legal';
            return <CardRow key={c.oid} card={c} print={db.defaultPrinting(c)} onClick={() => go(`card/${c.oid}`)}
              sub={<span>{[frontType(c), owned.get(c.oid) ? `own ${owned.get(c.oid)}` : '', l === 'banned' ? 'banned' : l === 'not_legal' ? 'not legal here' : ''].filter(Boolean).join(', ')}</span>}
              end={<Button icon="plus" label={`Add ${c.name} to ${deck.name}${have ? `, ${have} in deck` : ''}`} onClick={() => { const undo = editDeck(deck.id, (d) => ({ ...d, cards: addDeckCard(d.cards, { oid: c.oid, name: c.name, board, qty: 1 }) })); say(board === 'command' ? `${c.name} is your commander` : `Added ${c.name}`, 'Undo', undo); }}>{have ? `${have} in deck` : 'Add'}</Button>} />;
          })}
        </div>
      )}
    </div>
  );
}

function CardsTab({ deck }: { deck: Deck }) {
  const db = useDB();
  const { entries } = useData();
  const has = useMemo(() => allocate(deck.cards, entries), [deck, entries]);
  const [layout, setLayout] = usePref<'stacks' | 'grid' | 'list'>('deck-show', 'stacks');
  const [open, setOpen] = useState<string>(), [choose, setChoose] = useState(false);
  const [order, setOrder] = useKept<'cost' | 'name' | 'price'>('deck-order', 'cost'), { prices, busy: pricing } = usePrices(order === 'price');
  const costs = useMemo(() => new Map(order === 'price' && prices ? deck.cards.map((c) => [lineKey(c), priceInDeck(db, prices, c)]) : []), [order, prices, deck, db]);
  const groups = useMemo(() => { const at = (d: Resolved) => costs.get(lineKey(d))?.cents ?? 0; return groupDeck(resolve(db, deck), order === 'name' ? (a, b) => a.card.index - b.card.index : costs.size ? (a, b) => at(b) - at(a) : undefined); }, [db, deck, order, costs]);
  const costOf = (d: Resolved) => { const c = costs.get(lineKey(d)); return order !== 'price' || !prices ? undefined : c ? `${c.from && !d.print ? 'from ' : ''}${money(c.cents)}` : 'No price'; };
  const costIn = (l: Resolved[]) => { const n = l.reduce((t, d) => t + (costs.get(lineKey(d))?.cents ?? 0) * d.qty, 0); return n ? `, ${money(n)}` : ''; };
  const lost = deck.cards.filter((c) => !db.card(c.oid));
  const wide = useWide() > 0, at = new URLSearchParams(useRoute().seen?.split('?')[1]), seen = at.get('d') === deck.id ? at.get('l') : undefined;
  const pick = (d: Resolved) => (wide ? go(lineLink(deck.id, d)) : setOpen(lineKey(d)));
  const sel = wide ? undefined : deck.cards.find((c) => lineKey(c) === open);
  return (
    <>
      <QuickAdd deck={deck}>{deck.cards.length > 0 && <IconButton icon={layout === 'stacks' ? 'columns' : layout} label="Show the cards another way" onClick={() => setChoose(true)} />}</QuickAdd>
      {choose && <Sheet title="Show the cards as" onClose={() => setChoose(false)}>{([['stacks', 'columns', 'Columns', 'Each kind side by side, laid over one another'], ['grid', 'grid', 'Pictures', 'Every card in full'], ['list', 'list', 'List', 'With what you own, and how many to play']] as const).map(([k, icon, name, detail]) => <MenuItem key={k} icon={k === layout ? 'check' : icon} detail={detail} onClick={() => { setLayout(k); setChoose(false); }}>{name}</MenuItem>)}
        <Segmented label="Order of the cards" value={order} onChange={setOrder} options={[['cost', 'By mana'], ['name', 'By name'], ['price', 'By price']]} /></Sheet>}
      {order === 'price' && deck.cards.length > 0 && <p className="hint" role={prices ? undefined : 'status'}>{prices ? `TCGplayer market prices, from ${ageText(prices.taken)}. Where no printing is chosen, it’s the cheapest one.` : pricing ? 'Getting prices…' : 'Prices couldn’t be fetched. Try again when you’re online.'}</p>}
      {!deck.cards.length ? <Empty title="An empty deck">{ruleFor(deck.format).command ? 'Start by adding your commander above. Suggestions will follow its colors and abilities.' : 'Add a few cards above. Once the deck has a direction, suggestions will build on it.'}</Empty> : null}
      {lost.length > 0 && (
        <section className="panel"><h2>Can’t be found</h2><p className="hint">The card database doesn’t have {lost.length === 1 ? 'this card' : 'these cards'}. {lost.length === 1 ? 'It stays' : 'They stay'} in the deck and in exports, but can’t be checked. Remove a card here and add it again by name to repair it.</p>
          <ul className="format-list">{lost.map((c) => <li key={lineKey(c)}><span>{c.qty} {c.name ?? 'Unknown card'}</span><Button kind="quiet" label={`Remove ${c.name ?? 'unknown card'}`} onClick={() => { const undo = editDeck(deck.id, (x) => ({ ...x, cards: setDeckCard(x.cards, { ...c, qty: 0 }) })); say('Removed', 'Undo', undo); }}>Remove</Button></li>)}</ul>
        </section>
      )}
      {layout === 'stacks' ? <div className="stacks" style={{ '--n': groups.length } as React.CSSProperties}>{groups.map((g) => (
        <section key={g.title}>
          <h2>{g.title} <span className="muted">{g.n}{g.also && ` ${g.also}`}{costIn(g.cards)}</span></h2>
          <div>{g.cards.map((d) => (
            <button type="button" key={lineKey(d)} className="stack-card" data-print={printOf(db, d).id} data-line={lineKey(d)} aria-current={seen === lineKey(d) || undefined} aria-label={`${d.card.name}${d.qty > 1 ? `, ${d.qty} copies` : ''}${costOf(d) ? `, ${costOf(d)}` : ''}`} onClick={() => pick(d)}><CardImage print={printOf(db, d)} />{costs.get(lineKey(d)) && <span className="stack-price">{costOf(d)}</span>}{d.qty > 1 && <span className="pill-n">{d.qty}</span>}</button>
          ))}</div>
        </section>
      ))}</div> : groups.map((g) => (
        <section key={g.title} className="deck-group">
          <h2>{g.title} <span>{g.n}{g.also && ` ${g.also}`}{costIn(g.cards)}</span></h2>
          <div className={layout === 'grid' ? 'tile-grid' : ''}>
            {g.cards.map((d) => {
              const { exact, other } = has.lines.get(lineKey(d)) ?? { exact: 0, other: 0 }, have = exact + other;
              return layout === 'grid'
                ? <CardTile key={lineKey(d)} row={{ card: d.card, print: printOf(db, d) }} price={costOf(d)} count={d.qty} line={lineKey(d)} open={seen === lineKey(d)} onClick={() => pick(d)} />
                : <CardRow key={lineKey(d)} line={lineKey(d)} card={d.card} print={printOf(db, d)} open={seen === lineKey(d)} onClick={() => pick(d)}
                    sub={d.board === 'maybe' ? <span>{frontType(d.card)}</span> : <span className={have >= d.qty ? 'ok' : ''}>{have >= d.qty ? <><Icon name="check" size={14} />{other ? `Owned${exact ? `, ${other}` : ''} in another printing` : 'Owned'}</> : have ? `Own ${have} of ${d.qty}${other ? `, ${other} in another printing` : ''}` : 'Not owned'}{costOf(d) && <>, <span className="row-price">{costOf(d)}</span></>}</span>}
                    end={copyLimit(d.card, ruleFor(deck.format)) === 1 && d.qty === 1 ? null : <Stepper label={`Copies of ${d.card.name}`} value={d.qty} onChange={(n) => { const undo = editDeck(deck.id, (x) => ({ ...x, cards: countDeckCard(x.cards, { oid: d.oid, board: d.board, print: d.print, qty: n }) })); if (!n) say(`Removed ${d.card.name}`, 'Undo', undo); }} />} />;
            })}
          </div>
        </section>
      ))}
      {sel && db.card(sel.oid) && <DeckCardSheet deck={deck} line={sel} missing={missingOf(has, sel)} onClose={() => setOpen(undefined)} onMove={setOpen} />}
    </>
  );
}

const missingOf = (has: ReturnType<typeof allocate>, d: DeckCard) => { const l = has.lines.get(lineKey(d)); return d.qty - (l?.exact ?? 0) - (l?.other ?? 0); };
/** The address of a deck's card shown beside the deck. */
const lineLink = (deck: string, d: { oid: string; board: Board; print?: string }) => `card/${d.oid}?p=${d.print ?? ''}&d=${deck}&l=${encodeURIComponent(lineKey(d))}`;

/** The same choices beside the page, for the line of the deck that's open there. */
export function DeckLinePanel({ deckId, at }: { deckId: string; at: string }) {
  const { decks, entries } = useData(), deck = decks.find((d) => d.id === deckId), line = deck?.cards.find((c) => lineKey(c) === at);
  const has = useMemo(() => deck && allocate(deck.cards, entries), [deck, entries]);
  if (!deck || !line || !has) return null;
  return <section><h3>In {deck.name}</h3><div className="menu-panel"><DeckCardSheet key={at} beside deck={deck} line={line} missing={missingOf(has, line)} onClose={() => {}} onMove={() => {}} onLine={(l) => go(lineLink(deck.id, l))} /></div></section>;
}

function DeckCardSheet({ deck, line, missing, onClose, onMove, beside, onLine }: { deck: Deck; line: DeckCard; /** Copies the user doesn't have. */ missing: number; onClose: () => void; onMove: (key: string) => void; /** Shown next to the deck rather than over it. */ beside?: boolean; /** It's a different line now, on another board or with another printing. */ onLine?: (l: DeckCard) => void }) {
  const { oid, board, print } = line;
  const db = useDB();
  const [pick, setPick] = useState(false), [swap, setSwap] = useState(false);
  const card = db.card(oid)!;
  const set = (qty: number) => editDeck(deck.id, (d) => ({ ...d, cards: countDeckCard(d.cards, { oid, board, print, qty }) }));
  const [split, setSplit] = useState(line.qty);
  const moveTo = (to: Board) => {
    const undo = editDeck(deck.id, (d) => ({ ...d, cards: changeDeckLine(d.cards, line, line.qty, { board: to }) }));
    say(`Moved to ${BOARD_NAME[to].toLowerCase()}`, 'Undo', undo); onLine?.({ ...line, board: to }); onClose();
  };
  if (swap && !beside) return <ReplaceSheet deck={deck} line={line} need={missing} onClose={onClose} />;
  const body = (
    <>
      {swap && <ReplaceSheet deck={deck} line={line} need={missing} onClose={() => setSwap(false)} />}
      {pick ? (
        <>
          {line.qty > 1 && <div className="sheet-lead split"><span>How many to change</span><Stepper label="Copies to change" value={split} min={1} max={line.qty} onChange={setSplit} /></div>}
          <PrintPicker card={card} value={printOf(db, { print, card }).index} onPick={(p) => {
            const n = Math.min(split, line.qty);
            editDeck(deck.id, (d) => ({ ...d, cards: changeDeckLine(d.cards, line, n, { print: p.id }) }));
            setPick(false); onLine?.({ ...line, print: p.id }); onMove(''); onClose();
          }} />
        </>
      ) : (
        <>
          <div className="sheet-lead split"><span>Copies in {BOARD_NAME[board].toLowerCase()}</span><Stepper label="Copies" value={line.qty} min={1} onChange={set} /></div>
          {!beside && <CardLinks print={printOf(db, { print: line.print, card })} />}
          {!beside && <MenuItem icon="search" onClick={() => go(`card/${oid}${line.print ? `?p=${line.print}` : ''}`)}>View card</MenuItem>}
          {missing > 0 && replaceable(db, line) && <MenuItem icon="decks" detail={missing < line.qty ? `You’re missing ${missing} of ${line.qty}` : 'You don’t have it'} onClick={() => setSwap(true)}>Find a replacement</MenuItem>}
          {card.prints.length > 1 && <MenuItem icon="photo" detail={plural(card.prints.length, 'printing')} onClick={() => setPick(true)}>Choose the printing</MenuItem>}
          {BOARDS.filter((b) => b !== board && (b !== 'command' || (ruleFor(deck.format).command && (canBeCommander(card, deck.format) || deck.format === 'oathbreaker'))) && (b !== 'side' || ruleFor(deck.format).side > 0)).map((b) => <MenuItem key={b} icon="decks" onClick={() => moveTo(b)}>{b === 'command' ? 'Make this your commander' : `Move to ${BOARD_NAME[b].toLowerCase()}`}</MenuItem>)}
          <MenuItem icon="trash" danger onClick={() => { const undo = set(0); say(`Removed ${card.name}`, 'Undo', undo); onClose(); }}>Remove from deck</MenuItem>
        </>
      )}
    </>
  );
  return beside ? body : <Sheet title={card.name} onClose={onClose}>{body}</Sheet>;
}

function SuggestTab({ deck }: { deck: Deck }) {
  const db = useDB();
  const data = useData();
  const [from, setFrom] = usePref<'owned' | 'missing' | 'all'>('suggest-from', 'owned');
  const [focus, setFocus] = useKept<string>(`suggest-focus-${deck.id}`, '');
  const a = useMemo(() => analyze(db, deck), [db, deck]);
  const list = useMemo(() => {
    const [kind, v] = focus.split(':');
    return suggest(db, deck, a, { owned: data.owned, ownedOnly: from === 'owned', unownedOnly: from === 'missing', role: kind === 'role' ? (v as Role) : undefined, theme: kind === 'theme' ? v : undefined, limit: 50 });
  }, [db, deck, a, data.owned, from, focus]);
  const rule = ruleFor(deck.format);
  const over = a.size - rule.size;
  const cuts = useMemo(() => (rule.exact && over >= 0 ? weakest(db, deck, a, over ? Math.min(12, over + 4) : 3) : []), [db, deck, a, over, rule]);
  if (!deck.cards.length) return <Empty title="Suggestions start with a card">{rule.command ? 'Add your commander first. Its colors and abilities decide what fits.' : 'Add a few cards first, so there is something to build on.'}</Empty>;
  const short = a.roles.filter((r) => r.want && r.have < r.want);
  const add = (oid: string, name: string, qty = 1) => {
    const undo = editDeck(deck.id, (d) => ({ ...d, cards: addDeckCard(d.cards, { oid, name, board: 'main', qty }) }));
    say(`Added ${qty > 1 ? `${qty} ` : ''}${name}`, 'Undo', undo);
  };
  return (
    <>
      <Segmented label="Suggest from" value={from} onChange={setFrom} options={[['owned', 'Cards I own'], ['missing', 'Cards I don’t'], ['all', 'All legal']]} />
      {upgradable(db, deck) && <div><MenuItem icon="arrange" detail="A plan of swaps within a budget, using cards you have first" onClick={() => go(`upgrade/${deck.id}`)}>Upgrade this deck</MenuItem></div>}
      <section>
        <h2>What the deck needs</h2>
        <ul className="needs">
          {a.roles.filter((r) => r.want).map((r) => (
            <li key={r.role}><button type="button" aria-pressed={focus === `role:${r.role}`} onClick={() => setFocus(focus === `role:${r.role}` ? '' : `role:${r.role}`)}>
              <span>{ROLES[r.role].name}</span><Meter have={r.have} want={r.want!} /><span className={r.have >= r.want! ? 'ok' : ''}>{r.have} of {r.want}</span>
            </button></li>
          ))}
        </ul>
        <p className="hint">{short.length ? 'Targets are common starting points, not rules. Tap one to see only cards that help with it.' : 'The basics are covered. Tap one to see more of that kind.'}</p>
        {a.basics.length > 0 && a.size + a.landsShort <= rule.size + 5 && (() => {
          const list = a.basics.map((b) => {
            const card = db.byName(b.name);
            const used = card ? deck.cards.filter((c) => c.oid === card.oid && c.board !== 'maybe').reduce((n, c) => n + c.qty, 0) : 0;
            return { ...b, card, spare: card ? Math.min(b.qty, Math.max(0, (data.owned.get(card.oid) ?? 0) - used)) : 0 };
          });
          const spare = list.reduce((n, b) => n + b.spare, 0);
          const addLands = (key: 'qty' | 'spare') => {
            const n = list.reduce((k, b) => k + b[key], 0);
            const undo = editDeck(deck.id, (d) => ({ ...d, cards: list.reduce((cards, b) => (b.card && b[key] ? addDeckCard(cards, { oid: b.card.oid, name: b.card.name, board: 'main', qty: b[key] }) : cards), d.cards) }));
            say(`Added ${plural(n, 'basic land')}`, 'Undo', undo);
          };
          const short = from === 'owned' && spare < a.landsShort;
          return (
            <div className="basics"><span>Lands for your costs: {list.map((b) => `${b.qty} ${b.name}`).join(', ')}{short && <small>You have {list.map((b) => `${b.spare} ${b.name}`).join(', ')} to spare.</small>}</span>
              <span className="basics-do">{short && spare > 0 && <Button onClick={() => addLands('spare')}>Add {spare} I own</Button>}<Button onClick={() => addLands('qty')}>{short ? 'Add all anyway' : 'Add them'}</Button></span></div>
          );
        })()}
      </section>
      {(a.themes.length > 0 || a.tribe) && (
        <section><h2>What it’s about</h2>
          <div className="chips">
            {a.tribe && <Chip on={focus === 'theme:tribe'} onClick={() => setFocus(focus === 'theme:tribe' ? '' : 'theme:tribe')}>{a.tribe} creatures</Chip>}
            {a.themes.map((t) => <Chip key={t.id} on={focus === `theme:${t.id}`} onClick={() => setFocus(focus === `theme:${t.id}` ? '' : `theme:${t.id}`)}>{themeName(t.id)}</Chip>)}
          </div>
        </section>
      )}
      {cuts.length > 0 && (
        <section><h2>{over ? 'Cards to cut' : 'To make room'}</h2><p className="hint">{over ? `The deck is ${plural(over, 'card')} over.` : 'The deck is full, so adding a card means cutting one.'} These do the least for its plan.</p>
          {cuts.map(({ card, reason }) => <CardRow key={card.oid} card={card} print={db.defaultPrinting(card)} onClick={() => go(`card/${card.oid}`)} sub={<span>{reason}</span>} end={<Button icon="minus" label={`Cut ${card.name}`} onClick={() => { const undo = editDeck(deck.id, (d) => ({ ...d, cards: d.cards.filter((c) => c.oid !== card.oid || c.board !== 'main') })); say(`Removed ${card.name}`, 'Undo', undo); }}>Cut</Button>} />)}
        </section>
      )}
      <section>
        <h2>{focus ? `${focus.startsWith('role') ? ROLES[focus.slice(5) as Role].name : focus === 'theme:tribe' ? `${a.tribe} cards` : themeName(focus.slice(6))} to add` : 'Cards to add'}</h2>
        {list.map((s) => (
          <CardRow key={s.card.oid} card={s.card} print={db.defaultPrinting(s.card)} onClick={() => go(`card/${s.card.oid}`)}
            sub={<><span>{s.reasons.slice(0, 2).join('. ')}</span>{from === 'all' && s.owned > 0 && <span className="ok"><Icon name="check" size={14} />You own {s.owned}</span>}</>}
            end={<Button icon="plus" label={`Add ${s.card.name} to ${deck.name}`} onClick={() => add(s.card.oid, s.card.name)}>Add</Button>} />
        ))}
        {!list.length && <Empty title={from === 'owned' ? 'Nothing you own fits here' : 'Nothing more to suggest'} action={from === 'owned' ? <Button onClick={() => setFrom('all')}>Look at all legal cards</Button> : undefined}>{from === 'owned' ? `No other cards in your collection are legal in ${formatName(deck.format)}, in these colors${focus ? ' and of this kind' : ''}.` : 'Try another need or theme above.'}</Empty>}
      </section>
    </>
  );
}

/** The cards a hand can be drawn from, as one string that changes whenever they do. */
export const handFrom = (library: DeckCard[]) => library.map((d) => `${lineKey(d)}=${d.qty}`).sort().join();

export function DeckStats({ deck }: { deck: Deck }) {
  const db = useDB();
  const a = useMemo(() => analyze(db, deck), [db, deck]);
  const list = useMemo(() => resolve(db, deck).filter((d) => d.board === 'main' || d.board === 'command'), [db, deck]);
  const library = list.filter((d) => d.board === 'main');
  const size = library.reduce((n, d) => n + d.qty, 0);
  const backs = library.filter((d) => landOnBack(d.card)).reduce((n, d) => n + d.qty, 0), lands = library.filter((d) => playsAsLand(d.card)).reduce((n, d) => n + d.qty, 0);
  const types = [...TYPES, 'Other'].map((t) => ({ key: t, label: t, n: list.filter((d) => mainType(d.card) === t).reduce((n, d) => n + d.qty, 0) })).filter((x) => x.n);
  const cols = [...colorsOf(a.identity) as string[], ...(a.pips.C ? ['C'] : [])];
  // Kept while the app is open, so looking at one of the cards and coming back shows the same hand.
  // A hand belongs to the exact list it was drawn from, so changing the cards puts it away.
  const from = handFrom(library), [drawn, setDrawn] = useKept<{ from: string; cards: string[] }>(`hand-${deck.id}`, { from: '', cards: [] });
  const hand = drawn.from === from ? drawn.cards.flatMap((k) => library.find((d) => lineKey(d) === k) ?? []) : [];
  if (!list.length) return <Empty title="Nothing to measure yet">Add some cards and their numbers appear here.</Empty>;
  const pct = (p: number) => `${Math.round(p * 100)}%`;
  const drawHand = () => {
    const cards = library.flatMap((d) => Array<Resolved>(d.qty).fill(d));
    for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
    setDrawn({ from, cards: cards.slice(0, 7).map(lineKey) });
  };
  return (
    <>
      <section><h2>Mana curve</h2><p className="hint">Average mana value {a.averageMv.toFixed(2)}, not counting lands</p><Columns title="Cards at each mana value" values={a.curve} labels={['0', '1', '2', '3', '4', '5', '6', '7+']} /></section>
      <section><h2>Card types</h2>{backs > 0 && <p className="hint">{plural(backs, 'card')} listed by {backs === 1 ? 'its' : 'their'} front {backs === 1 ? 'side' : 'sides'} can be played as {backs === 1 ? 'a land' : 'lands'} instead, so you have {lands} lands in all.</p>}<Bars title="Cards by type" bars={types} /></section>
      {cols.length > 0 && (
        <section><h2>Colors</h2>
          <table className="color-table"><thead><tr><th>Color</th><th>In costs</th><th>Cards that make it</th></tr></thead>
            <tbody>{cols.map((c) => <tr key={c}><th><span className={`dot pip-${c}`} />{COLOR_NAME[c]}</th><td>{a.pips[c]}</td><td>{a.sources[c]}</td></tr>)}</tbody></table>
          <p className="hint">If a color is common in costs but few cards make it, add lands or ramp for it.</p>
        </section>
      )}
      <section><h2>What the cards do</h2><Bars title="Cards by role" bars={a.roles.filter((r) => r.have).map((r) => ({ key: r.role, label: ROLES[r.role].name, n: r.have }))} /></section>
      {size >= 7 && (
        <section><h2>Opening hand</h2>
          <dl className="odds">
            <div><dt>2 to 4 lands in your first 7 cards</dt><dd>{pct(drawChance(size, lands, 7, 2, 4))}</dd></div>
            <div><dt>At least 3 lands by turn 3, on the draw</dt><dd>{pct(drawChance(size, lands, 10, 3))}</dd></div>
            <div><dt>Lands you’ll see by turn 5, on average</dt><dd>{((lands / size) * Math.min(size, 12)).toFixed(1)}</dd></div>
          </dl>
          <Button icon="decks" onClick={drawHand}>{hand.length ? 'Draw another hand' : 'Draw a test hand'}</Button>
          {hand.length > 0 && <div className="hand">{hand.map((d, i) => <CardTile key={i} row={{ card: d.card, print: printOf(db, d) }} onClick={() => go(`card/${d.oid}`)} />)}</div>}
        </section>
      )}
    </>
  );
}
const StatsTab = DeckStats;

export function DeckLegality({ deck }: { deck: Pick<Deck, 'cards' | 'format'> }) {
  const db = useDB();
  const check = useMemo(() => checkDeck(db, deck.cards, deck.format), [db, deck]);
  const all = useMemo(() => cardLegalityByFormat(db, deck.cards).filter((f) => f.format !== deck.format), [db, deck]);
  return (
    <>
      <section><h2>{check.legal ? `Legal in ${formatName(deck.format)}` : `Not legal in ${formatName(deck.format)} yet`}</h2>
        {check.issues.length ? <ul className="issues">{check.issues.map((i) => <li key={i.text}><Icon name="warn" size={20} />{i.oid ? <button type="button" className="link" onClick={() => go(`card/${i.oid}`)}>{i.text}</button> : <span>{i.text}</span>}</li>)}</ul> : <p className="ok"><Icon name="check" size={18} />Size, copies, colors and every card check out.</p>}
      </section>
      <section><h2>In other formats</h2><p className="hint">“Every card allowed” means no card is banned or left out, but the deck would need a different size or makeup.</p>
        <ul className="format-list">{all.map((f) => (
          <li key={f.format}><span>{formatName(f.format)}</span>
            <span className={f.legal ? 'ok' : f.cardsNotAllowed.length ? 'muted' : ''}>{f.unknown ? 'Can’t be checked' : f.legal ? <><Icon name="check" size={16} />Legal as built</> : f.cardsNotAllowed.length ? (f.cardsNotAllowed.length <= 2 ? `Not allowed: ${f.cardsNotAllowed.join(', ')}` : `${f.cardsNotAllowed.length} cards not allowed`) : 'Every card allowed'}</span></li>
        ))}</ul>
      </section>
    </>
  );
}
const LegalTab = DeckLegality;
export type { Analysis };
