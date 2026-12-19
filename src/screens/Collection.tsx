import { useMemo, useState } from 'react';
import { collectionCsv, collectionText } from '../core/exporters.ts';
import { printOf } from '../core/resolve.ts';
import { useCloud } from '../store/cloud.ts';
import { deleteBinder, moveEntries, save, updateEntries, useData } from '../store/store.ts';
import type { Entry } from '../store/types.ts';
import { NO_BINDER, useDB, useEnv } from '../ui/app-context.ts';
import { Browse } from '../ui/browse.tsx';
import { BinderSheet, EditEntrySheet } from '../ui/cards-ui.tsx';
import { Decisions } from '../ui/decisions.tsx';
import { Dividers } from '../ui/dividers.tsx';
import { Button, Confirm, copyText, Empty, giveFile, Header, IconButton, MenuItem, plural, say, Segmented, Sheet, useKept } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';
import { backupRecord, saveBackup } from '../ui/backup.ts';
import { ShareSheet } from '../ui/share-sheet.tsx';

const today = () => new Date().toISOString().slice(0, 10);
const safeName = (s: string) => s.replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, '-') || 'cards';

export function ExportSheet({ entries, name, onClose, all }: { entries: Entry[]; name: string; onClose: () => void; all?: boolean }) {
  const db = useDB();
  const data = useData();
  const file = `${safeName(name)}-${today()}`;
  const give = (style: 'full' | 'manabox' | 'moxfield') => { void giveFile(`${file}${style === 'full' ? '' : `-${style}`}.csv`, collectionCsv(db, entries, data.binders, style), 'text/csv'); onClose(); };
  return (
    <Sheet title="Export" onClose={onClose}>
      <p className="hint">{plural(entries.reduce((n, e) => n + e.qty, 0), 'card')} from {name}.</p>
      <MenuItem icon="download" detail="Every detail, for Excel, Numbers or Google Sheets" onClick={() => give('full')}>Spreadsheet (CSV)</MenuItem>
      <MenuItem icon="download" detail="CSV that ManaBox can import" onClick={() => give('manabox')}>For ManaBox</MenuItem>
      <MenuItem icon="download" detail="CSV that Moxfield and Archidekt can import" onClick={() => give('moxfield')}>For Moxfield</MenuItem>
      <MenuItem icon="download" detail="One line per card, with set and number" onClick={() => { void giveFile(`${file}.txt`, collectionText(db, entries), 'text/plain'); onClose(); }}>Plain text file</MenuItem>
      <MenuItem icon="list" detail="Paste it anywhere" onClick={() => { void copyText(collectionText(db, entries), 'List copied'); onClose(); }}>Copy as text</MenuItem>
      {all && <MenuItem icon="download" detail="Cards, binders and decks in one file you can restore from" onClick={() => { void saveBackup(); onClose(); }}>Full backup</MenuItem>}
    </Sheet>
  );
}

export function Collection() {
  const data = useData();
  const env = useEnv();
  const [tab, setTab] = useKept<'binders' | 'all'>('collection-tab', 'binders');
  const [sheet, setSheet] = useState<'' | 'menu' | 'binder' | 'export' | 'share'>('');
  const total = data.entries.reduce((n, e) => n + e.qty, 0);
  const welcome = (
    <Empty title="Start your archive" action={<><Button kind="main" icon="scan" onClick={() => go('scan')}>Scan cards</Button><Button icon="search" onClick={() => go('search')}>Search for a card</Button><Button icon="upload" onClick={() => go('import')}>Import a list</Button></>}>
      Log your first card with the camera, by searching, or by bringing in a list from another app.
    </Empty>
  );
  return (
    <>
      <Header title="Collection" sub={total ? plural(total, 'card') : undefined} actions={<><IconButton icon="more" label="Import, export and share" onClick={() => setSheet('menu')} /><IconButton icon="gear" label="Settings" onClick={() => go('settings')} /></>}>
        {(total > 0 || data.binders.length > 0) && <Segmented label="View" value={tab} onChange={setTab} options={[['binders', 'Binders'], ['all', 'All cards']]} />}
      </Header>
      <main>
        <Decisions />
        <LostCards entries={data.entries} />
        <BackupReminder total={total} />
        {!total && !data.binders.length ? welcome : tab === 'binders' ? (
          <>
            <Dividers binders={data.binders} entries={data.entries} onOpen={(id) => go(`binder/${id}`)} />
            <div className="after-list"><Button icon="plus" onClick={() => setSheet('binder')}>New binder</Button></div>
          </>
        ) : <EntryBrowser id="collection" entries={data.entries} empty={welcome} env={env} binder={undefined} />}
      </main>
      {sheet === 'menu' && (
        <Sheet title="Your collection" onClose={() => setSheet('')}>
          <MenuItem icon="upload" detail="From ManaBox, Moxfield, a spreadsheet or a list" onClick={() => go('import')}>Import cards</MenuItem>
          <MenuItem icon="download" detail="Spreadsheet, text, or a full backup" onClick={() => setSheet('export')}>Export</MenuItem>
          <MenuItem icon="share" detail="Give someone a link to look through it" onClick={() => setSheet('share')}>Share collection</MenuItem>
          <MenuItem icon="plus" onClick={() => setSheet('binder')}>New binder</MenuItem>
        </Sheet>
      )}
      {sheet === 'binder' && <BinderSheet onClose={(id) => { setSheet(''); if (id) go(`binder/${id}`); }} />}
      {sheet === 'export' && <ExportSheet entries={data.entries} name="your collection" all onClose={() => setSheet('')} />}
      {sheet === 'share' && <ShareSheet kind="collection" target={null} name="your collection" onClose={() => setSheet('')} />}
    </>
  );
}

/** Cards whose printing the database can't find. They're still counted and exported, and can be fixed here. */
function LostCards({ entries }: { entries: Entry[] }) {
  const db = useDB();
  const lost = useMemo(() => entries.filter((e) => !printOf(db, e)), [entries, db]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Entry>();
  if (!lost.length) return null;
  return (
    <>
      <div className="notice"><p>{plural(lost.reduce((n, e) => n + e.qty, 0), 'card')} can’t be matched to a printing. They’re still counted and exported.</p><Button onClick={() => setOpen(true)}>Review</Button></div>
      {open && !editing && <Sheet title="Cards to review" onClose={() => setOpen(false)}>{lost.map((e) => <MenuItem key={e.id} icon="warn" detail={[e.set && `${e.set.toUpperCase()} #${e.num}`, db.card(e.oid) ? 'Choose its printing' : 'Not in the card database'].filter(Boolean).join('. ')} onClick={() => setEditing(e)}>{e.qty} {db.card(e.oid)?.name ?? e.name ?? 'Unknown card'}</MenuItem>)}</Sheet>}
      {editing && <EditEntrySheet entry={editing} onClose={() => setEditing(undefined)} />}
    </>
  );
}

const FORTNIGHT = 14 * 864e5;
/** Without an account this device holds the only copy, so ask for a backup now and then. */
function BackupReminder({ total }: { total: number }) {
  const { session } = useCloud();
  const [hidden, setHidden] = useKept('backup-hidden', false);
  const last = backupRecord().made;
  if (session || hidden || total < 25 || (last && Date.now() - last < FORTNIGHT)) return null;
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
  const { binders } = useData();
  const chosen = picked ? entries.filter((e) => picked.has(e.id)) : [];
  const n = chosen.reduce((k, e) => k + e.qty, 0);
  const move = (to: string | null, name: string) => { const undo = moveEntries(chosen.map((e) => e.id), to); say(`Moved ${plural(n, 'card')} to ${name}`, 'Undo', undo); setMoving(false); setPicked(null); };
  return (
    <>
      <Browse id={id} env={env} entries={entries} placeholder="Search these cards" defaultSort="added" empty={empty}
        onOpen={(r) => setEditing(r.entry)}
        selecting={picked ? { ids: picked, toggle: (x) => setPicked((s) => { const t = new Set(s); if (!t.delete(x)) t.add(x); return t; }) } : undefined}
        top={entries.length > 0 && (
          <div className="select-bar">
            {picked ? (
              <>
                <span>{n ? `${plural(n, 'card')} selected` : 'Tap cards to select them'}</span>
                <Button kind="quiet" disabled={!n} onClick={() => setMoving(true)}>Move</Button>
                <Button kind="quiet" disabled={!n} onClick={() => { const undo = updateEntries(chosen.map((e) => ({ ...e, qty: 0 }))); say(`Removed ${plural(n, 'card')}`, 'Undo', undo); setPicked(null); }}>Remove</Button>
                <Button kind="quiet" onClick={() => setPicked(null)}>Done</Button>
              </>
            ) : <Button kind="quiet" onClick={() => setPicked(new Set())}>Select</Button>}
          </div>
        )} />
      {editing && <EntryActions entry={editing} onClose={() => setEditing(undefined)} />}
      {moving && (
        <Sheet title={`Move ${plural(n, 'card')}`} onClose={() => setMoving(false)}>
          {binders.filter((b) => b.id !== binder).map((b) => <MenuItem key={b.id} icon="collection" onClick={() => move(b.id, b.name)}>{b.name}</MenuItem>)}
          {binder !== null && <MenuItem icon="close" onClick={() => move(null, 'no binder')}>{NO_BINDER}</MenuItem>}
        </Sheet>
      )}
    </>
  );
}

function EntryActions({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const db = useDB();
  const [edit, setEdit] = useState(false);
  const p = printOf(db, entry);
  if (edit) return <EditEntrySheet entry={entry} onClose={onClose} />;
  const step = (d: number) => { const undo = updateEntries([{ ...entry, qty: entry.qty + d }]); say(entry.qty + d ? `Now ${plural(entry.qty + d, 'copy', 'copies')}` : 'Removed from your collection', 'Undo', undo); onClose(); };
  return (
    <Sheet title={p?.card.name ?? db.card(entry.oid)?.name ?? entry.name ?? 'Card'} onClose={onClose}>
      <MenuItem icon="search" onClick={() => go(`card/${entry.oid}?p=${p?.id ?? ''}`)}>View card</MenuItem>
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
  const [sheet, setSheet] = useState<'' | 'menu' | 'edit' | 'export' | 'share' | 'delete' | 'deleteAll'>('');
  if (!binder && key) return <><Header title="Binder" backTo="" /><main><Empty title="This binder was deleted" action={<Button onClick={() => go('')}>Go to your collection</Button>} /></main></>;
  const name = binder?.name ?? NO_BINDER;
  const total = entries.reduce((n, e) => n + e.qty, 0);
  const shift = (d: number) => {
    const l = [...data.binders]; const i = l.findIndex((b) => b.id === id); const [b] = l.splice(i, 1); l.splice(Math.max(0, i + d), 0, b);
    save(l.map((x, order) => ({ ...x, order })).filter((x) => x.order !== data.binders.find((y) => y.id === x.id)!.order));
  };
  const remove = (withCards: boolean) => { const undo = deleteBinder(id, withCards); go('', { replace: true }); say(`Deleted ${name}`, 'Undo', undo); };
  return (
    <>
      <Header title={name} sub={total ? plural(total, 'card') : undefined} backTo="" actions={<IconButton icon="more" label="Binder options" onClick={() => setSheet('menu')} />} />
      <main>
        <EntryBrowser key={id} id={`binder-${id}`} entries={entries} env={env} binder={key} empty={
          <Empty title="Nothing in this binder yet" action={<><Button kind="main" icon="scan" onClick={() => go(`scan?b=${id}`)}>Scan into this binder</Button><Button icon="search" onClick={() => go('search')}>Search for a card</Button></>}>Add new cards, or select cards in your collection and move them here.</Empty>
        } />
      </main>
      {sheet === 'menu' && (
        <Sheet title={name} onClose={() => setSheet('')}>
          <MenuItem icon="scan" onClick={() => go(key ? `scan?b=${id}` : 'scan')}>Scan cards into it</MenuItem>
          <MenuItem icon="download" onClick={() => setSheet('export')}>Export</MenuItem>
          {binder && <>
            <MenuItem icon="share" detail="Give someone a link to just this binder" onClick={() => setSheet('share')}>Share binder</MenuItem>
            <MenuItem icon="edit" onClick={() => setSheet('edit')}>Name and color</MenuItem>
            {data.binders[0]?.id !== id && <MenuItem icon="sort" onClick={() => { shift(-1); setSheet(''); }}>Move earlier in the box</MenuItem>}
            <MenuItem icon="trash" danger onClick={() => setSheet('delete')}>Delete binder</MenuItem>
          </>}
        </Sheet>
      )}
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
