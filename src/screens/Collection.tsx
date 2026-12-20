import { useEffect, useMemo, useState } from 'react';
import { collectionCsv, collectionText } from '../core/exporters.ts';
import { printOf } from '../core/resolve.ts';
import { pendingCount, useCloud } from '../store/cloud.ts';
import { deleteBinder, moveEntries, removeEntries, save, stepEntry, useData } from '../store/store.ts';
import type { Entry, Saved } from '../store/types.ts';
import { NO_BINDER, useDB, useEnv } from '../ui/app-context.ts';
import { Browse } from '../ui/browse.tsx';
import { BinderSheet, EditEntrySheet, FINISH_NAME, GoneSheet } from '../ui/cards-ui.tsx';
import { FINISH_BIT } from '../core/cards.ts';
import { Decisions } from '../ui/decisions.tsx';
import { Dividers } from '../ui/dividers.tsx';
import { ArrangeSheet, artUrl, Shelf, useCover, type ShelfView } from '../ui/shelf.tsx';
import { BinderPages, LocateSheet } from '../ui/locate.tsx';
import { placeText } from '../core/places.ts';
import { AddCardsSheet } from '../ui/add.tsx';
import { DeckList } from './Decks.tsx';
import { GoalCard, GoalSheet } from './Goals.tsx';
import { useSmartCount } from './Search.tsx';
import { Icon } from '../ui/icons.tsx';
import { Button, Confirm, copyText, cx, Empty, giveFile, Header, IconButton, keepFor, MenuItem, plural, say, Segmented, Sheet, useKept, usePref } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';
import { backupRecord, saveBackup } from '../ui/backup.ts';
import { ShareSheet } from '../ui/share-sheet.tsx';
import { tagNames } from '../core/tags.ts';
import { usePick } from '../store/pick.ts';
import { PickSheet, progress } from '../ui/pick.tsx';
import { WorthALook } from '../ui/build.tsx';
import { TagSheet } from '../ui/tags.tsx';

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

/** @param decks open on the decks */
export function Collection({ decks = false }: { decks?: boolean }) {
  const data = useData();
  const cloud = useCloud();
  const env = useEnv();
  const [kept, setKept] = useKept<'binders' | 'decks' | 'all'>('collection-tab', 'binders');
  const tab = decks ? 'decks' : kept;
  // Coming back here opens the section that was open last, decks included.
  useEffect(() => { if (decks) setKept('decks'); }, [decks]);
  const setTab = (t: typeof kept) => { setKept(t); if (decks && t !== 'decks') { keepFor('collection-tab', t); go('', { replace: true }); } };
  const pick = usePick();
  const [view, setView] = usePref<ShelfView>('shelf', 'covers');
  const [sheet, setSheet] = useState<'' | 'menu' | 'binder' | 'export' | 'share' | 'arrange' | 'goal' | 'add'>('');
  const total = data.entries.reduce((n, e) => n + e.qty, 0);
  const smart = data.searches.filter((s) => s.shelf);
  const used = total > 0 || smart.length > 0 || data.binders.length > 0 || data.goals.length > 0 || data.decks.length > 0 || decks;
  const value = <section><button type="button" className="loose" onClick={() => go('value')}><span>Value</span><span>What your cards sell for<Icon name="chevron" size={18} /></span></button></section>;
  const welcome = (
    <Empty title="Every card has a place." action={<><Button kind="main" icon="scan" onClick={() => go('scan')}>Scan cards</Button><Button icon="search" onClick={() => go('search?to=collection')}>Search by name</Button><Button icon="upload" onClick={() => go('import')}>Import a list</Button><Button icon="decks" onClick={() => go('decks')}>Build a deck</Button></>}>
      Scan your first card, search by name or import a collection.
    </Empty>
  );
  return (
    <>
      <Header brand title="Collection" actions={<><IconButton icon="more" label="Import, export and share" onClick={() => setSheet('menu')} /><IconButton icon="gear" label="Settings" onClick={() => go('settings')} /></>} />
      <main>
        {used ? (
          <>
            <div className="page-title"><h1>My collection</h1><p>{plural(total, 'card')}{data.binders.length > 0 && `, ${plural(data.binders.length, 'binder')}`}{data.decks.length > 0 && `, ${plural(data.decks.length, 'deck')}`}</p>{cloud.session && pendingCount() > 0 && <p className="hint">Saved here, sync pending</p>}</div>
            <Button kind="main" wide icon="plus" onClick={() => setSheet('add')}>Add cards</Button>
            {pick && <button type="button" className="loose" onClick={() => go('pick')}><span>Pick list: {pick.title}<small>{progress(pick)}</small></span><span><Icon name="chevron" size={18} /></span></button>}
            <Segmented label="View" value={tab} onChange={setTab} options={[['binders', 'Binders'], ['decks', 'Decks'], ['all', 'All cards']]} />
          </>
        ) : <div className="welcome-art" style={{ backgroundImage: artUrl('meridian') }} />}
        <Decisions />
        <LostCards entries={data.entries} />
        <BackupReminder total={total} />
        {!used ? welcome : tab === 'decks' ? <><DeckList />{value}</> : tab === 'binders' ? (
          <>
            <section>
              <div className="section-head"><h2>Binders</h2>{data.binders.length > 0 && <Button kind="quiet" icon="arrange" onClick={() => setSheet('arrange')}>Arrange</Button>}</div>
              {view === 'compact' ? <Dividers binders={data.binders} entries={data.entries} onOpen={(id) => go(`binder/${id}`)} /> : <Shelf binders={data.binders} entries={data.entries} onOpen={(id) => go(`binder/${id}`)} />}
              {smart.length > 0 && <div className="shelf">{smart.map((s) => (view === 'compact' ? <SmartRow key={s.id} saved={s} /> : <SmartCover key={s.id} saved={s} />))}</div>}
              <div className="after-list"><Button icon="plus" onClick={() => setSheet('binder')}>New binder</Button></div>
            </section>
            <section>
              <div className="section-head"><h2>Goals</h2>{data.goals.length > 0 && <Button kind="quiet" onClick={() => go('goals')}>See all</Button>}</div>
              {data.goals.filter((g) => g.pinned).map((g) => <GoalCard key={g.id} goal={g} />)}
              {!data.goals.length && <p className="hint">Pick a set or paste a list, and see what you have and what’s left to find.</p>}
              <div className="after-list"><Button icon="star" onClick={() => setSheet('goal')}>New goal</Button></div>
            </section>
            <WorthALook />
            {value}
          </>
        ) : <EntryBrowser id="collection" entries={data.entries} empty={welcome} env={env} binder={undefined} />}
      </main>
      {sheet === 'menu' && (
        <Sheet title="Your collection" onClose={() => setSheet('')}>
          <MenuItem icon="upload" detail="From ManaBox, Moxfield, a spreadsheet or a list" onClick={() => go('import')}>Import cards</MenuItem>
          <MenuItem icon="download" detail="Spreadsheet, text, or a full backup" onClick={() => setSheet('export')}>Export</MenuItem>
          <MenuItem icon="share" detail="Give someone a link to look through it" onClick={() => setSheet('share')}>Share collection</MenuItem>
          <MenuItem icon="tag" detail="Your own private labels for copies" onClick={() => go('tags')}>Tags</MenuItem>
          <MenuItem icon="plus" onClick={() => setSheet('binder')}>New binder</MenuItem>
        </Sheet>
      )}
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
function SmartCover({ saved }: { saved: Saved }) {
  const c = useCover()(saved.cover ?? 'vesper', '#23858a'), n = useSmartCount(saved);
  return (
    <button type="button" className={cx('cover', 'cover-smart', saved.name.length > 26 && 'cover-wide')} style={c.style} onClick={() => go(`search/${saved.id}`)}>
      <span className="cover-tag"><Icon name="search" size={14} />Smart Binder</span><b>{saved.name}</b><span className="cover-count">{smartCount(n)}</span>
      {c.print && <span className="cover-credit">Art: {c.print.artist || 'unknown'}</span>}
    </button>
  );
}
function SmartRow({ saved }: { saved: Saved }) {
  const n = useSmartCount(saved);
  return <button type="button" className="loose" onClick={() => go(`search/${saved.id}`)}><span>{saved.name}<span className="sr">, Smart Binder</span></span><span>{smartCount(n)}<Icon name="chevron" size={18} /></span></button>;
}
const smartCount = (n: number | undefined) => (n === undefined ? 'Paused. Open it to see why' : n ? `${plural(n, 'card')} right now` : 'Nothing matches right now');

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
    <div className="notice"><p>{last ? `You last made a backup on ${new Date(last).toLocaleDateString()}.` : 'These cards are only on this device.'} Save a backup somewhere safe, such as iCloud Drive.</p>
      <div className="action-row"><Button kind="main" onClick={() => void saveBackup().then(() => setHidden(true))}>Save backup</Button><Button onClick={() => setHidden(true)}>Not now</Button></div></div>
  );
}

/** A browsable list of entries with select, move and remove. */
function EntryBrowser({ id, entries, env, empty, binder }: { id: string; entries: Entry[]; env: ReturnType<typeof useEnv>; empty: React.ReactNode; binder: string | null | undefined }) {
  const [editing, setEditing] = useState<Entry>();
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [moving, setMoving] = useState(false);
  const [use, setUse] = useState<'' | 'tag' | 'pick'>('');
  const { binders } = useData();
  const chosen = picked ? entries.filter((e) => picked.has(e.id)) : [];
  const n = chosen.reduce((k, e) => k + e.qty, 0);
  const move = (to: string | null, name: string) => { const undo = moveEntries(chosen.map((e) => e.id), to); say(`Moved ${plural(n, 'card')} to ${name}`, 'Undo', undo); setMoving(false); setPicked(null); };
  return (
    <>
      <Browse id={id} env={env} entries={entries} placeholder="Search these cards" defaultSort="added" empty={empty}
        onOpen={(r) => setEditing(r.entry)}
        selecting={picked ? { ids: picked, toggle: (x) => setPicked((s) => { const t = new Set(s); if (!t.delete(x)) t.add(x); return t; }), all: (ids) => setPicked(new Set(ids)) } : undefined}
        top={entries.length > 0 && (
          <div className={cx('select-bar', picked && 'selecting')}>
            {picked ? (
              <>
                <span>{n ? `${plural(n, 'card')} selected` : 'Tap cards to select them'}</span>
                <Button kind="quiet" disabled={!n} onClick={() => setUse('tag')}>Tag</Button>
                <Button kind="quiet" disabled={!n} onClick={() => setMoving(true)}>Move</Button>
                <Button kind="quiet" disabled={!n} onClick={() => setUse('pick')}>Pick list</Button>
                <Button kind="quiet" disabled={!n} onClick={() => { const undo = removeEntries(chosen.map((e) => e.id)); say(`Removed ${plural(n, 'card')}`, 'Undo', undo); setPicked(null); }}>Remove</Button>
                <Button kind="quiet" onClick={() => setPicked(null)}>Done</Button>
              </>
            ) : <Button kind="quiet" onClick={() => setPicked(new Set())}>Select</Button>}
          </div>
        )} />
      {editing && <EntryActions entry={editing} onClose={() => setEditing(undefined)} />}
      {use === 'tag' && <TagSheet ids={chosen.map((e) => e.id)} onClose={(done) => { setUse(''); if (done) setPicked(null); }} />}
      {use === 'pick' && <PickSheet title="your selection" from={chosen} onClose={() => setUse('')} />}
      {moving && (
        <Sheet title={`Move ${plural(n, 'card')}`} onClose={() => setMoving(false)}>
          {binders.filter((b) => b.id !== binder).map((b) => <MenuItem key={b.id} icon="collection" onClick={() => move(b.id, b.name)}>{b.name}</MenuItem>)}
          {binder !== null && <MenuItem icon="close" onClick={() => move(null, 'no binder')}>{NO_BINDER}</MenuItem>}
        </Sheet>
      )}
    </>
  );
}

function EntryActions({ entry: opened, onClose }: { entry: Entry; onClose: () => void }) {
  const db = useDB();
  const now = useData().entries.find((e) => e.id === opened.id), entry = now ?? opened;
  const [edit, setEdit] = useState(false);
  const [locate, setLocate] = useState(false);
  const [tag, setTag] = useState(false);
  const { tags } = useData();
  const p = printOf(db, entry);
  if (tag) return <TagSheet ids={[opened.id]} onClose={() => onClose()} />;
  if (!now && !edit && !locate) return <GoneSheet entry={opened} onClose={onClose} />;
  if (edit) return <EditEntrySheet entry={entry} onClose={onClose} />;
  if (locate) return <LocateSheet entry={entry} onClose={onClose} />;
  const step = (d: number) => { const r = stepEntry(entry.id, d); if (!r) return; say(r.qty ? `Now ${plural(r.qty, 'copy', 'copies')}` : 'Removed from your collection', 'Undo', r.undo); onClose(); };
  return (
    <Sheet title={p?.card.name ?? db.card(entry.oid)?.name ?? entry.name ?? 'Card'} onClose={onClose}>
      <MenuItem icon="search" onClick={() => go(`card/${entry.oid}?p=${p?.id ?? ''}`)}>View card</MenuItem>
      <MenuItem icon="pin" detail={entry.place ? placeText(entry.place) : 'Page and pocket, or a divider in a box'} onClick={() => setLocate(true)}>{entry.place ? 'Find or move it' : 'Choose its place'}</MenuItem>
      <MenuItem icon="tag" detail={tagNames(entry, tags).join(', ') || 'Private labels, such as Signed or Available for trade'} onClick={() => setTag(true)}>Tags</MenuItem>
      <MenuItem icon="edit" detail="Printing, finish, condition, language, binder, note" onClick={() => setEdit(true)}>Edit copies</MenuItem>
      <MenuItem icon="plus" onClick={() => step(1)}>Add one copy</MenuItem>
      <MenuItem icon="minus" danger={entry.qty === 1} onClick={() => step(-1)}>{entry.qty === 1 ? 'Remove from collection' : 'Remove one copy'}</MenuItem>
    </Sheet>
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
  const [card, setCard] = useState<Entry>();
  const paged = !!binder && !binder.box;
  const [sheet, setSheet] = useState<'' | 'add' | 'menu' | 'edit' | 'export' | 'share' | 'pick' | 'delete' | 'deleteAll'>('');
  if (!binder && key) return <><Header title="Binder" backTo="" /><main><Empty title="This binder was deleted" action={<Button onClick={() => go('')}>Go to your collection</Button>} /></main></>;
  const name = binder?.name ?? NO_BINDER;
  const total = entries.reduce((n, e) => n + e.qty, 0);
  const remove = (withCards: boolean) => { const undo = deleteBinder(id, withCards); go('', { replace: true }); say(`Deleted ${name}`, 'Undo', undo); };
  return (
    <>
      <Header title={name} sub={[total && plural(total, 'card'), binder?.shelf].filter(Boolean).join(', ') || undefined} backTo="" actions={<><IconButton icon="plus" label="Add cards" onClick={() => setSheet('add')} /><IconButton icon="more" label="Binder options" onClick={() => setSheet('menu')} /></>}>
        {paged && <Segmented label="View" value={view} onChange={setView} options={[['cards', 'Cards'], ['pages', 'Pages']]} />}
      </Header>
      <main>
        {paged && view === 'pages' ? <BinderPages binder={binder} entries={entries} onCard={setCard} onUnplaced={() => { setText('-is:placed'); setView('cards'); }} /> : <EntryBrowser key={id} id={`binder-${id}`} entries={entries} env={env} binder={key} empty={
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
            <MenuItem icon="share" detail="Give someone a link to just this binder" onClick={() => setSheet('share')}>Share binder</MenuItem>
            <MenuItem icon="edit" detail="Name, cover, pockets, and where it’s kept" onClick={() => setSheet('edit')}>Edit binder</MenuItem>
            <MenuItem icon="star" detail={binder.pinned ? undefined : 'Keeps it first on the shelf'} onClick={() => { save([{ ...binder, pinned: binder.pinned ? undefined : true }]); say(binder.pinned ? 'Unpinned' : 'Pinned'); setSheet(''); }}>{binder.pinned ? 'Unpin' : 'Pin'}</MenuItem>
            <MenuItem icon="trash" danger onClick={() => setSheet('delete')}>Delete binder</MenuItem>
          </>}
        </Sheet>
      )}
      {sheet === 'add' && <AddCardsSheet to={key ? { in: 'binder', id: key } : { in: 'collection' }} onClose={() => setSheet('')} />}
      {sheet === 'pick' && <PickSheet title={name} from={entries} onClose={() => setSheet('')} />}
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
