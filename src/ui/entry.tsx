// What can be done with one stack of copies, in a sheet or beside the page.
import { useState } from 'react';
import { placeText } from '../core/places.ts';
import { printOf } from '../core/resolve.ts';
import { tagNames } from '../core/tags.ts';
import { stepEntry, useData } from '../store/store.ts';
import type { Entry } from '../store/types.ts';
import { useDB } from './app-context.ts';
import { CardLinks, EditEntrySheet, GoneSheet } from './cards-ui.tsx';
import { LocateSheet } from './locate.tsx';
import { MoveSheet } from './move.tsx';
import { MenuItem, plural, say, Sheet } from './parts.tsx';
import { go } from './router.ts';
import { TagSheet } from './tags.tsx';

type Doing = '' | 'edit' | 'locate' | 'tag' | 'move';
function Menu({ entry, onDo, onStep, view }: { entry: Entry; onDo: (d: Doing) => void; onStep?: () => void; view?: boolean }) {
  const db = useDB(), { tags } = useData(), p = printOf(db, entry);
  const step = (d: number) => { const r = stepEntry(entry.id, d); if (!r) return; say(r.qty ? `Now ${plural(r.qty, 'copy', 'copies')}` : 'Removed from your collection', 'Undo', r.undo); onStep?.(); };
  return (
    <>
      {view && <MenuItem icon="search" onClick={() => go(`card/${entry.oid}?p=${p?.id ?? ''}`)}>View card</MenuItem>}
      <MenuItem icon="pin" detail={entry.place ? placeText(entry.place) : 'Page and pocket, or a divider in a box'} onClick={() => onDo('locate')}>{entry.place ? 'Find or move it' : 'Choose its place'}</MenuItem>
      {!view && <MenuItem icon="collection" onClick={() => onDo('move')}>Move to another binder</MenuItem>}
      <MenuItem icon="tag" detail={tagNames(entry, tags).join(', ') || 'Private labels, such as Signed or Available for trade'} onClick={() => onDo('tag')}>Tags</MenuItem>
      <MenuItem icon="edit" detail="Printing, finish, condition, language, binder, note" onClick={() => onDo('edit')}>Edit copies</MenuItem>
      <MenuItem icon="plus" onClick={() => step(1)}>Add one copy</MenuItem>
      <MenuItem icon="minus" danger={entry.qty === 1} onClick={() => step(-1)}>{entry.qty === 1 ? 'Remove from collection' : 'Remove one copy'}</MenuItem>
    </>
  );
}

export function EntryActions({ entry: opened, onClose }: { entry: Entry; onClose: () => void }) {
  const db = useDB(), now = useData().entries.find((e) => e.id === opened.id), entry = now ?? opened;
  const [doing, setDoing] = useState<Doing>('');
  if (doing === 'tag') return <TagSheet ids={[opened.id]} onClose={() => onClose()} />;
  if (!now && !doing) return <GoneSheet entry={opened} onClose={onClose} />;
  if (doing === 'edit') return <EditEntrySheet entry={entry} onClose={onClose} />;
  if (doing === 'locate') return <LocateSheet entry={entry} onClose={onClose} />;
  const card = db.card(entry.oid), shown = printOf(db, entry) ?? (card && db.defaultPrinting(card));
  return <Sheet title={printOf(db, entry)?.card.name ?? db.card(entry.oid)?.name ?? entry.name ?? 'Card'} onClose={onClose}>{shown && <CardLinks print={shown} />}<Menu entry={entry} view onDo={setDoing} onStep={onClose} /></Sheet>;
}

/** The same, for the stack that was picked in the list beside it. */
export function EntryPanel({ entry }: { entry: Entry }) {
  const [doing, setDoing] = useState<Doing>(''), close = () => setDoing('');
  return (
    <div className="menu-panel">
      <Menu entry={entry} onDo={setDoing} />
      {doing === 'tag' && <TagSheet ids={[entry.id]} onClose={close} />}
      {doing === 'edit' && <EditEntrySheet entry={entry} onClose={close} />}
      {doing === 'locate' && <LocateSheet entry={entry} onClose={close} />}
      {doing === 'move' && <MoveSheet cards={[entry]} onClose={close} />}
    </div>
  );
}
