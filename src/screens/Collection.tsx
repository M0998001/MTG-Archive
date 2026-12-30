import { useEffect, useMemo, useState } from 'react';
import { collectionCsv, collectionText } from '../core/exporters.ts';
import { printOf } from '../core/resolve.ts';
import { pendingCount, useCloud } from '../store/cloud.ts';
import { deleteBinder, removeEntries, save, useData } from '../store/store.ts';
import type { Entry, Saved } from '../store/types.ts';
import { NO_BINDER, useDB, useEnv } from '../ui/app-context.ts';
import { Browse, type BrowseProps } from '../ui/browse.tsx';
import { BinderSheet, EditEntrySheet, FINISH_NAME } from '../ui/cards-ui.tsx';
import { FINISH_BIT } from '../core/cards.ts';
import { Decisions } from '../ui/decisions.tsx';
import { Dividers } from '../ui/dividers.tsx';
import { Album, ArrangeSheet, artUrl, Shelf, useCover, type ShelfView } from '../ui/shelf.tsx';
import { BinderPages } from '../ui/locate.tsx';
import { AddCardsSheet } from '../ui/add.tsx';
import { GoalLink, GoalSheet } from './Goals.tsx';
import { useSmartCount } from './Search.tsx';
import { Icon } from '../ui/icons.tsx';
import { Button, Confirm, copyText, Empty, giveFile, Header, IconButton, MenuItem, plural, say, Segmented, Sheet, useKept, usePref } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';
import { backupRecord, saveBackup } from '../ui/backup.ts';
import { usePeople } from '../store/people.ts';
import { matchCount } from './Wants.tsx';
import { SHOW_NAME, ShowSelect, useShown, VisibilitySheet, withShow } from '../ui/visibility.tsx';
import { ShareSheet } from '../ui/share-sheet.tsx';
import { usePick } from '../store/pick.ts';
import { PickSheet, progress } from '../ui/pick.tsx';
import { TagSheet } from '../ui/tags.tsx';
import { EntryActions } from '../ui/entry.tsx';
import { ListSheet, MoveSheet, useHeld } from '../ui/move.tsx';
import { useWide } from '../ui/wide.ts';

const today = () => new Date().toISOString().slice(0, 10);
const safeName = (s: string) => s.replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, '-') || 'cards';

export function ExportSheet({ entries, name, onClose, all }: { entries: Entry[]; name: string; onClose: () => void; all?: boolean }) {
  const db = useDB();
  const data = useData();
  const file = `${safeName(name)}-${today()}`, hidden = entries.some((e) => e.tags) || data.binders.some((b) => b.shelf);
  const give = (style: 'full' | 'manabox' | 'moxfield') => { void giveFile(`${file}${style === 'full' ? '' : `-${style}`}.csv`, collectionCsv(db, entries, data.binders, style), 'text/csv'); onClose(); };
  return (
    <Sheet title="Export" onClose={onClose}>
      <p className="hint">{plural(entries.reduce((n, e) => n + e.qty, 0), 'card')} from {name}.{hidden && ' Your tags and where binders are kept go only into a full backup.'}</p>
      <MenuItem icon="download" detail="Every detail, for Excel, Numbers or Google Sheets" onClick={() => give('full')}>Spreadsheet (CSV)</MenuItem>
      <MenuItem icon="download" detail="CSV that ManaBox can import" onClick={() => give('manabox')}>For ManaBox</MenuItem>
      <MenuItem icon="download" detail="CSV that Moxfield and Archidekt can import" onClick={() => give('moxfield')}>For Moxfield</MenuItem>
      <MenuItem icon="download" detail="One line per card, with set and number" onClick={() => { void giveFile(`${file}.txt`, collectionText(db, entries), 'text/plain'); onClose(); }}>Plain text file</MenuItem>
      <MenuItem icon="list" detail="Paste it anywhere" onClick={() => { void copyText(collectionText(db, entries), 'List copied'); onClose(); }}>Copy as text</MenuItem>
      {all && <MenuItem icon="download" detail="Cards, binders and decks in one file you can restore from" onClick={() => { void saveBackup(); onClose(); }}>Full backup</MenuItem>}
    </Sheet>
  );
}

/** Your cards as a gallery: a search, the binders as albums, the way to everything else, then every card. */
export function Collection() {
  const data = useData(), wide = useWide() > 0, cloud = useCloud(), env = useEnv(), pick = usePick(), shown = useShown(), { matches } = usePeople(), found = matchCount(matches, 'have') + matchCount(matches, 'want');
  const [view, setView] = usePref<ShelfView>('shelf', 'covers');
  const [sheet, setSheet] = useState<'' | 'menu' | 'binder' | 'export' | 'share' | 'arrange' | 'goal' | 'add' | 'who'>('');
  const total = data.entries.reduce((n, e) => n + e.qty, 0);
  const smart = data.searches.filter((s) => s.shelf);
  const used = total > 0 || smart.length > 0 || data.binders.length > 0 || data.goals.length > 0 || data.decks.length > 0;
  const welcome = (
    <Empty title="Every card has a place." action={<><Button kind="main" icon="scan" onClick={() => go('scan')}>Scan cards</Button><Button icon="search" onClick={() => go('search?to=collection')}>Search by name</Button><Button icon="upload" onClick={() => go('import')}>Import a list</Button><Button icon="decks" onClick={() => go('decks')}>Build a deck</Button></>}>
      Scan your first card, search by name or import a collection.
    </Empty>
  );
  // Questions about the cards themselves stay in sight, even during a search.
  const urgent = <><Decisions /><LostCards entries={data.entries} /></>;
  const open = (id: string) => go(`binder/${id}`), fresh = <Album name="New binder" icon="plus" onClick={() => setSheet('binder')} />;
  const lead = (
    <>
      {pick && <button type="button" className="loose" onClick={() => go('pick')}><span>Pick list: {pick.title}<small>{progress(pick)}</small></span><span><Icon name="chevron" size={18} /></span></button>}
      <BackupReminder total={total} />
      {view === 'compact'
        ? <>{(data.binders.length > 0 || smart.length > 0) && <div className="binder-list"><Dividers binders={data.binders} entries={data.entries} onOpen={open} />{smart.map((s) => <SmartRow key={s.id} saved={s} />)}</div>}<Button icon="plus" onClick={() => setSheet('binder')}>New binder</Button></>
        : <Shelf all={view === 'all'} binders={data.binders} entries={data.entries} onOpen={open}>{smart.map((s) => <SmartAlbum key={s.id} saved={s} />)}{fresh}</Shelf>}
      <div className="links" role="group" aria-label="More of your collection">
        <button type="button" onClick={() => go('wants')}><Icon name="heart" size={18} />Wants{found > 0 && `, ${plural(found, 'match', 'matches')}`}</button>
        {cloud.configured && <button type="button" onClick={() => setSheet('who')}><Icon name="eye" size={18} />{shown === 'public' ? 'Public' : shown === 'some' ? 'Some friends' : 'Private'}<span className="sr">. Who can see your cards</span></button>}
        {data.goals.filter((g) => g.pinned).map((g) => <GoalLink key={g.id} goal={g} />)}
        {data.goals.length > 0 ? <button type="button" onClick={() => go('goals')}><Icon name="star" size={18} />Goals</button> : <button type="button" onClick={() => setSheet('goal')}><Icon name="star" size={18} />New goal</button>}
        <button type="button" onClick={() => go('value')}><Icon name="value" size={18} />Value</button>
        <button type="button" onClick={() => go('tags')}><Icon name="tag" size={18} />Tags</button>
        <button type="button" onClick={() => go('history')}><Icon name="history" size={18} />History</button>
      </div>
    </>
  );
  return (
    <>
      <Header brand top title="Collection" sub={cloud.session && pendingCount() > 0 ? 'Saved here, sync pending' : undefined} actions={<><IconButton icon="more" label="Import, export and share" onClick={() => setSheet('menu')} />{!wide && <><IconButton icon="stats" label="Stats" onClick={() => go('stats')} /><IconButton icon="gear" label="Settings" onClick={() => go('settings')} /></>}</>} />
      <main>
        {used && urgent}
        {!used ? <><div className="welcome-art" style={{ backgroundImage: artUrl('meridian') }} />{urgent}{welcome}</>
          : !data.entries.length ? <>{lead}{welcome}</>
          : <EntryBrowser id="collection" title="All cards" placeholder={`Search your ${plural(total, 'card')}`} entries={data.entries} lead={lead} tools={<IconButton icon="plus" label="Add cards" onClick={() => setSheet('add')} />} empty={welcome} env={env} />}
      </main>
      {sheet === 'menu' && (
        <Sheet title="Your collection" onClose={() => setSheet('')}>
          <MenuItem icon="plus" detail="Scan, search by name or import a list" onClick={() => setSheet('add')}>Add cards</MenuItem>
          <MenuItem icon="upload" detail="From ManaBox, Moxfield, a spreadsheet or a list" onClick={() => go('import')}>Import cards</MenuItem>
          <MenuItem icon="download" detail="Spreadsheet, text, or a full backup" onClick={() => setSheet('export')}>Export</MenuItem>
          <MenuItem icon="eye" detail="Private or public to friends, for everything or one binder at a time" onClick={() => setSheet('who')}>Who can see your cards</MenuItem>
          <MenuItem icon="share" detail="With certain friends, or anyone with a link" onClick={() => setSheet('share')}>Share collection</MenuItem>
          {data.binders.length > 0 && <MenuItem icon="arrange" detail="Their order, and whether they show as covers or a list" onClick={() => setSheet('arrange')}>Arrange binders</MenuItem>}
        </Sheet>
      )}
      {sheet === 'who' && <VisibilitySheet onClose={() => setSheet('')} />}
      {sheet === 'add' && <AddCardsSheet to={{ in: 'collection' }} onClose={() => setSheet('')} />}
      {sheet === 'arrange' && <ArrangeSheet view={view} onView={setView} onClose={() => setSheet('')} />}
      {sheet === 'goal' && <GoalSheet onClose={(id) => { setSheet(''); if (id) go(`goal/${id}`); }} />}
      {sheet === 'binder' && <BinderSheet onClose={(id) => { setSheet(''); if (id) go(`binder/${id}`); }} />}
      {sheet === 'export' && <ExportSheet entries={data.entries} name="your collection" all onClose={() => setSheet('')} />}
      {sheet === 'share' && <ShareSheet kind="collection" target={null} name="your collection" onClose={() => setSheet('')} />}
    </>
  );
}

/** A saved search among the binders. It shows what matches now, and holds nothing itself. */
function SmartAlbum({ saved }: { saved: Saved }) {
  const n = useSmartCount(saved);
  return <Album name={saved.name} note={smartCount(n)} art={useCover()(saved.cover ?? 'vesper', '#343842').style} mark="search" says="Smart Binder." onClick={() => go(`search/${saved.id}`)} />;
}
function SmartRow({ saved }: { saved: Saved }) {
  const n = useSmartCount(saved);
  return <button type="button" className="loose" onClick={() => go(`search/${saved.id}`)}><span>{saved.name}<span className="sr">, Smart Binder</span></span><span>{smartCount(n)}<Icon name="chevron" size={18} /></span></button>;
}
const smartCount = (n: number | undefined) => (n === undefined ? 'Paused' : n ? `${plural(n, 'card')} now` : 'No matches');

/** Cards whose printing the database can't find, or that are logged in a finish it doesn't come in. They're still counted and exported, and can be fixed here. */
function LostCards({ entries }: { entries: Entry[] }) {
  const db = useDB();
  const odd = (e: Entry) => { const p = printOf(db, e); return !!p && !(p.finishes & FINISH_BIT[e.finish]); };
  const lost = useMemo(() => entries.filter((e) => !printOf(db, e) || odd(e)), [entries, db]);
  const count = (l: Entry[]) => plural(l.reduce((n, e) => n + e.qty, 0), 'card'), strange = lost.filter(odd), unknown = lost.filter((e) => !odd(e));
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Entry>();
  if (!lost.length) return null;
  return (
    <>
      <div className="notice"><p>{[unknown.length > 0 && `${count(unknown)} can’t be matched to a printing.`, strange.length > 0 && `${count(strange)} ${strange.length === 1 && strange[0].qty === 1 ? 'is' : 'are'} logged in a finish that printing doesn’t come in.`, 'They’re still counted and exported.'].filter(Boolean).join(' ')}</p><Button onClick={() => setOpen(true)}>Review</Button></div>
      {open && !editing && <Sheet title="Cards to review" onClose={() => setOpen(false)}>{lost.map((e) => <MenuItem key={e.id} icon="warn" detail={[e.set && `${e.set.toUpperCase()} #${e.num}`, odd(e) ? `This printing doesn’t come in ${FINISH_NAME[e.finish].toLowerCase()}. Choose its printing or finish` : db.card(e.oid) ? 'Choose its printing' : 'Not in the card database'].filter(Boolean).join('. ')} onClick={() => setEditing(e)}>{e.qty} {db.card(e.oid)?.name ?? e.name ?? 'Unknown card'}</MenuItem>)}</Sheet>}
      {editing && <EditEntrySheet entry={editing} onClose={() => setEditing(undefined)} />}
    </>
  );
}

const FORTNIGHT = 14 * 864e5;
/** Without an account this device holds the only copy, so ask for a backup now and then. */
function BackupReminder({ total }: { total: number }) {
  const { session, lastSync } = useCloud();
  const [hidden, setHidden] = useKept('backup-hidden', false);
  const last = backupRecord().made;
  if ((session && lastSync) || hidden || total < 25 || (last && Date.now() - last < FORTNIGHT)) return null;
  return (
    <div className="notice notice-line"><p>{last ? `You last made a backup on ${new Date(last).toLocaleDateString()}.` : 'These cards are only on this device.'} Save a backup somewhere safe, such as iCloud Drive.</p>
      <div className="action-row"><Button kind="main" onClick={() => void saveBackup().then(() => setHidden(true))}>Save backup</Button><Button onClick={() => setHidden(true)}>Not now</Button></div></div>
  );
}

/** A browsable list of entries with select, move and remove. */
function EntryBrowser({ id, entries, env, empty, placeholder = 'Search these cards', title, lead, tools }: { id: string; entries: Entry[]; env: ReturnType<typeof useEnv>; empty: React.ReactNode } & Partial<Pick<BrowseProps, 'placeholder' | 'title' | 'lead' | 'tools'>>) {
  const [editing, setEditing] = useState<Entry>();
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [use, setUse] = useState<'' | 'tag' | 'pick' | 'move' | 'list'>('');
  const db = useDB(), wide = useWide() > 0, dragged = useHeld();
  const chosen = picked ? entries.filter((e) => picked.has(e.id)) : [];
  const n = chosen.reduce((k, e) => k + e.qty, 0);
  const remove = () => { const undo = removeEntries(chosen.map((e) => e.id)); say(`Removed ${plural(n, 'card')}`, 'Undo', undo); setPicked(null); };
  const done = (d?: boolean) => { setUse(''); if (d) setPicked(null); };
  // Escape stops selecting, unless it has something nearer to close.
  useEffect(() => {
    if (!picked || !wide) return;
    const esc = (e: KeyboardEvent) => { if (e.key !== 'Escape' || dragged || document.querySelector('dialog[open]') || (e.target as Element).matches?.('input, textarea, select')) return; e.preventDefault(); setPicked(null); };
    document.addEventListener('keydown', esc); return () => document.removeEventListener('keydown', esc);
  }, [!picked, wide, !dragged]);
  return (
    <>
      <Browse id={id} env={env} entries={entries} placeholder={placeholder} title={title} defaultSort="added" empty={empty} lead={!picked && lead}
        onOpen={(r) => (wide ? go(`card/${r.card.oid}?p=${r.print.id}&e=${r.entry!.id}`) : setEditing(r.entry))}
        pick={{ ids: picked, set: setPicked }}
        tools={<><Button kind="quiet" onClick={() => setPicked(new Set())}>Select</Button>{tools}</>}
        selecting={picked && (
          <div className="select-bar selecting">
                <span role="status">{n ? `${plural(n, 'card')} selected` : wide ? 'Pick cards to select them. Hold Shift for a range' : 'Tap cards to select them'}</span>
                <Button kind="quiet" disabled={!n} onClick={() => setUse('tag')}>Tag</Button>
                <Button kind="quiet" disabled={!n} onClick={() => setUse('move')}>Move</Button>
                {wide && <Button kind="quiet" disabled={!n} onClick={() => setUse('list')}>Add to deck</Button>}
                <Button kind="quiet" disabled={!n} onClick={() => setUse('pick')}>Pick list</Button>
                <Button kind="quiet" disabled={!n} onClick={remove}>Remove</Button>
                <Button kind="quiet" onClick={() => setPicked(null)}>Done</Button>
          </div>
        )} />
      {editing && <EntryActions entry={editing} onClose={() => setEditing(undefined)} />}
      {use === 'tag' && <TagSheet ids={chosen.map((e) => e.id)} onClose={done} />}
      {use === 'pick' && <PickSheet title="your selection" from={chosen} onClose={() => setUse('')} />}
      {use === 'move' && <MoveSheet cards={chosen} onClose={done} />}
      {use === 'list' && <ListSheet held={chosen.flatMap((entry) => { const print = printOf(db, entry), card = print?.card ?? db.card(entry.oid); return card ? [{ card, print: print ?? db.defaultPrinting(card), entry }] : []; })} onClose={done} />}
    </>
  );
}

export function BinderPage({ id }: { id: string }) {
  const data = useData();
  const env = useEnv();
  const binder = data.binders.find((b) => b.id === id);
  const key = id === 'none' ? null : id;
  const entries = useMemo(() => data.entries.filter((e) => e.binder === key), [data.entries, key]);
  const [view, setView] = useKept<'cards' | 'pages'>(`view-${id}`, 'cards');
  const [, setText] = useKept(`binder-${id}-text`, '');
  const [card, setCard] = useState<Entry>(), wide = useWide() > 0;
  const paged = !!binder && !binder.box;
  const [sheet, setSheet] = useState<'' | 'add' | 'menu' | 'edit' | 'export' | 'share' | 'pick' | 'delete' | 'deleteAll' | 'who'>('');
  if (!binder && key) return <><Header title="Binder" backTo="" /><main><Empty title="This binder was deleted" action={<Button onClick={() => go('')}>Go to your collection</Button>} /></main></>;
  const name = binder?.name ?? NO_BINDER;
  const total = entries.reduce((n, e) => n + e.qty, 0);
  const remove = (withCards: boolean) => { const undo = deleteBinder(id, withCards); go('', { replace: true }); say(`Deleted ${name}`, 'Undo', undo); };
  return (
    <>
      <Header title={name} sub={[total && plural(total, 'card'), binder?.show && SHOW_NAME[binder.show], binder?.shelf].filter(Boolean).join(', ') || undefined} backTo="" actions={<><IconButton icon="plus" label="Add cards" onClick={() => setSheet('add')} /><IconButton icon="more" label="Binder options" onClick={() => setSheet('menu')} /></>}>
        {paged && <Segmented label="View" value={view} onChange={setView} options={[['cards', 'Cards'], ['pages', 'Pages']]} />}
      </Header>
      <main>
        {paged && view === 'pages' ? <BinderPages binder={binder} entries={entries} onCard={(e) => (wide ? go(`card/${e.oid}?p=${e.print ?? ''}&e=${e.id}`) : setCard(e))} onUnplaced={() => { setText('-is:placed'); setView('cards'); }} /> : <EntryBrowser key={id} id={`binder-${id}`} entries={entries} env={env} empty={
          <Empty title="Nothing in this binder yet" action={<><Button kind="main" icon="scan" onClick={() => go(`scan?to=binder:${id}`)}>Scan into this binder</Button><Button icon="search" onClick={() => go(`search?to=binder:${id}`)}>Search by name</Button><Button icon="upload" onClick={() => go(`import?to=binder:${id}`)}>Import a list</Button></>}>Add new cards, or select cards in your collection and move them here.</Empty>
        } />}
        {card && <EntryActions entry={card} onClose={() => setCard(undefined)} />}
      </main>
      {sheet === 'menu' && (
        <Sheet title={name} onClose={() => setSheet('')}>
          <MenuItem icon="plus" detail="Scan, search by name or import a list" onClick={() => setSheet('add')}>Add cards</MenuItem>
          {total > 0 && <MenuItem icon="pin" detail="Fetch these cards in page order" onClick={() => setSheet('pick')}>Pick list</MenuItem>}
          <MenuItem icon="download" onClick={() => setSheet('export')}>Export</MenuItem>
          {binder && <>
            <MenuItem icon="share" detail="With friends, or anyone with a link" onClick={() => setSheet('share')}>Share binder</MenuItem>
            <MenuItem icon={binder.show === 'trade' ? 'swap' : 'eye'} detail={binder.show ? SHOW_NAME[binder.show] : 'Same as your collection. Make it private, public or a trade binder'} onClick={() => setSheet('who')}>Who can see it</MenuItem>
            <MenuItem icon="edit" detail="Name, cover, pockets, and where it’s kept" onClick={() => setSheet('edit')}>Edit binder</MenuItem>
            <MenuItem icon="star" detail={binder.pinned ? undefined : 'Keeps it first on the shelf'} onClick={() => { save([{ ...binder, pinned: binder.pinned ? undefined : true }]); say(binder.pinned ? 'Unpinned' : 'Pinned'); setSheet(''); }}>{binder.pinned ? 'Unpin' : 'Pin'}</MenuItem>
            <MenuItem icon="trash" danger onClick={() => setSheet('delete')}>Delete binder</MenuItem>
          </>}
        </Sheet>
      )}
      {sheet === 'add' && <AddCardsSheet to={key ? { in: 'binder', id: key } : { in: 'collection' }} onClose={() => setSheet('')} />}
      {sheet === 'pick' && <PickSheet title={name} from={entries} onClose={() => setSheet('')} />}
      {sheet === 'who' && binder && <Sheet title={name} onClose={() => setSheet('')}><ShowSelect value={binder.show} onChange={(show) => { save([withShow(binder, show)]); say(show ? `${name}: ${SHOW_NAME[show].toLowerCase()}` : `${name} goes along with your collection`); }} /></Sheet>}
      {sheet === 'edit' && <BinderSheet id={id} onClose={() => setSheet('')} />}
      {sheet === 'export' && <ExportSheet entries={entries} name={name} onClose={() => setSheet('')} />}
      {sheet === 'share' && <ShareSheet kind="binder" target={id} name={name} onClose={() => setSheet('')} />}
      {sheet === 'delete' && (
        <Sheet title={`Delete ${name}?`} onClose={() => setSheet('')}>
          <MenuItem icon="collection" detail={total ? `${plural(total, 'card')} will move to “${NO_BINDER}”` : undefined} onClick={() => remove(false)}>Delete the binder{total ? ', keep the cards' : ''}</MenuItem>
          {total > 0 && <MenuItem icon="trash" danger onClick={() => setSheet('deleteAll')}>Delete the binder and its cards</MenuItem>}
        </Sheet>
      )}
      {sheet === 'deleteAll' && <Confirm title="Delete cards too?" danger action={`Delete ${plural(total, 'card')}`} onClose={() => setSheet('')} onConfirm={() => remove(true)}>This removes {plural(total, 'card')} from your collection along with the binder.</Confirm>}
    </>
  );
}
