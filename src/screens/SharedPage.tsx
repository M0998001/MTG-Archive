import { useEffect, useMemo, useState } from 'react';
import { resolve } from '../core/formats.ts';
import { lineKey } from '../store/merge.ts';
import { openShare, type Shared } from '../store/cloud.ts';
import { newId, save, useData } from '../store/store.ts';
import type { Deck } from '../store/types.ts';
import { NO_BINDER, useDB } from '../ui/app-context.ts';
import { Browse } from '../ui/browse.tsx';
import { CardRow } from '../ui/cards-ui.tsx';
import { Button, Empty, Header as PlainHeader, plural, say, Segmented, Select } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';

import { DeckLegality, DeckStats, groupDeck } from './DeckPage.tsx';
import { CollectionStatsView } from './Stats.tsx';

/** A shared page is often the first thing someone sees of the app, so its name comes first. */
function Header(p: Parameters<typeof PlainHeader>[0]) {
  return <><div className="shared-brand"><img className="wordmark" src="brand/wordmark-on-dark.svg" width={601} height={100} alt="MTG Archive" /></div><PlainHeader {...p} /></>;
}

export function SharedPage({ token }: { token: string }) {
  const [data, setData] = useState<Shared | null>();
  const [bad, setBad] = useState('');
  const load = () => { setBad(''); openShare(token).then(setData).catch((e) => setBad(e.message)); };
  useEffect(load, [token]);
  if (bad) return <><Header title="Shared cards" /><main><Empty title="This couldn’t be loaded" action={<Button onClick={load}>Try again</Button>}>{bad}</Empty></main></>;
  if (data === undefined) return <><Header title="Shared cards" /><main><p className="hint">Loading.</p></main></>;
  if (!data || (data.kind === 'deck' && !data.deck) || (data.kind === 'binder' && !data.binders?.length)) return <><Header title="Shared cards" /><main><Empty title="This link no longer works" action={<Button onClick={() => go('')}>Open MTG Archive</Button>}>The owner may have turned it off.</Empty></main></>;
  return data.kind === 'deck' ? <SharedDeck deck={data.deck!} owner={data.owner} /> : <SharedCards data={data} />;
}

function SharedCards({ data }: { data: Shared }) {
  const db = useDB();
  const mine = useData();
  const [tab, setTab] = useState<'cards' | 'stats'>('cards');
  const [binder, setBinder] = useState('');
  const binders = data.binders ?? [];
  const env = useMemo(() => {
    const names = new Map(binders.map((b) => [b.id, b.name]));
    return { db, owned: mine.owned, ownedPrints: mine.ownedPrints, inDecks: mine.inDecks, binderName: (id: string | null) => (id ? names.get(id) ?? NO_BINDER : NO_BINDER) };
  }, [db, mine, binders]);
  const entries = useMemo(() => (data.entries ?? []).filter((e) => !binder || (binder === 'none' ? !e.binder : e.binder === binder)), [data, binder]);
  const title = data.kind === 'binder' ? binders[0].name : data.owner ? `${data.owner}’s collection` : 'Shared collection';
  return (
    <>
      <Header title={title} sub={`${plural(entries.reduce((n, e) => n + e.qty, 0), 'card')}${data.kind === 'binder' && data.owner ? `, shared by ${data.owner}` : ''}${data.updated ? `, updated ${new Date(data.updated).toLocaleDateString()}` : ''}`}>
        <Segmented label="View" value={tab} onChange={setTab} options={[['cards', 'Cards'], ['stats', 'Stats']]} />
      </Header>
      <main>
        {data.kind === 'collection' && binders.length > 0 && <Select label="Binder" value={binder} onChange={setBinder} options={[['', 'All cards'], ...binders.map((b) => [b.id, b.name] as const), ['none', NO_BINDER]]} />}
        {tab === 'cards' ? <Browse id={`shared-${data.kind}`} env={env} entries={entries} placeholder="Search these cards" onOpen={(r) => go(`card/${r.card.oid}?p=${r.print.id}`)} empty={<Empty title="Nothing here yet" />} /> : <CollectionStatsView entries={entries} />}
      </main>
    </>
  );
}

function SharedDeck({ deck, owner }: { deck: Deck; owner: string }) {
  const db = useDB();
  const { owned } = useData();
  const [tab, setTab] = useState<'cards' | 'stats' | 'legal'>('cards');
  const groups = groupDeck(resolve(db, deck));
  return (
    <>
      <Header title={deck.name} sub={owner ? `Shared by ${owner}` : 'Shared deck'}><Segmented label="View" value={tab} onChange={setTab} options={[['cards', 'Cards'], ['stats', 'Stats'], ['legal', 'Legality']]} /></Header>
      <main>
        {tab === 'cards' && <>
          <Button icon="plus" onClick={() => { const id = newId(); save([{ ...deck, id, kind: 'deck', added: Date.now(), edited: Date.now() }]); go(`deck/${id}`); say('Saved to your decks'); }}>Save a copy to my decks</Button>
          {groups.map((g) => <section key={g.title} className="deck-group"><h2>{g.title} <span>{g.n}</span></h2>{g.cards.map((d) => <CardRow key={lineKey(d)} card={d.card} print={(d.print && db.printById(d.print)) || db.defaultPrinting(d.card)} onClick={() => go(`card/${d.oid}`)} sub={<span>{owned.get(d.oid) ? `You own ${owned.get(d.oid)}` : d.card.type}</span>} end={<span className="qty">{d.qty}×</span>} />)}</section>)}
        </>}
        {tab === 'stats' && <DeckStats deck={deck} />}
        {tab === 'legal' && <DeckLegality deck={deck} />}
      </main>
    </>
  );
}
