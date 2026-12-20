import { useState } from 'react';
import { NO_FILTERS } from '../core/query.ts';
import { NEW_RULE } from '../core/rule.ts';
import { TAG_LENGTH, tagKey, tagLabel } from '../core/tags.ts';
import { deleteTag, saveEdited, useData } from '../store/store.ts';
import type { Tag } from '../store/types.ts';
import { Button, Confirm, Empty, Field, Header, keepFor, MenuItem, plural, say, Sheet } from '../ui/parts.tsx';
import { Decisions } from '../ui/decisions.tsx';
import { NewTag } from '../ui/tags.tsx';
import { go } from '../ui/router.ts';

export function Tags() {
  const { tags, entries } = useData();
  const [open, setOpen] = useState<Tag>();
  const count = (t: Tag) => entries.reduce((n, e) => n + (e.tags?.includes(t.id) ? e.qty : 0), 0);
  return (
    <>
      <Header title="Tags" backTo="" />
      <main>
        <Decisions />
        {tags.length ? <div className="plain-list">{tags.map((t) => <MenuItem key={t.id} icon="tag" detail={count(t) ? plural(count(t), 'card') : 'Not on any card'} onClick={() => setOpen(t)}>{tagLabel(t, tags)}</MenuItem>)}</div>
          : <Empty title="No tags yet">Make your own labels, such as Signed or Available for trade, and put them on the copies they’re true of.</Empty>}
        <NewTag onMade={(t) => say(`Tag ready: ${t.name}`)} />
        <p className="hint">To tag cards, open one in a binder, or tap Select to tag several. Only you can see tags. They’re part of a full backup, but not of shared links, spreadsheets or lists.</p>
      </main>
      {open && <TagMenu tag={open} count={count(open)} onClose={() => setOpen(undefined)} />}
    </>
  );
}

function TagMenu({ tag, count, onClose }: { tag: Tag; count: number; onClose: () => void }) {
  const { tags, searches } = useData();
  const [sheet, setSheet] = useState<'' | 'name' | 'delete'>('');
  const [name, setName] = useState(tag.name);
  const twin = tags.find((t) => t.id !== tag.id && tagKey(t.name) === tagKey(name)), label = tagLabel(tag, tags);
  const uses = searches.filter((s) => JSON.stringify(s.rule).includes(tag.id));
  if (sheet === 'name') {
    const save = () => { if (!name.trim() || (twin && tagKey(name) !== tagKey(tag.name))) return; say(saveEdited(tag, { ...tag, name: name.trim() }) ? 'Tag renamed' : 'That tag was deleted in another tab or on another phone, so nothing was saved'); onClose(); };
    return (
      <Sheet title="Rename tag" onClose={onClose} footer={<Button kind="main" wide disabled={!name.trim() || (!!twin && tagKey(name) !== tagKey(tag.name))} onClick={save}>Save name</Button>}>
        <form onSubmit={(e) => { e.preventDefault(); save(); }}><Field label="Name" hint={twin ? `You already have a tag called ${twin.name}.` : 'Cards and saved searches keep it under the new name.'}>{(id) => <input id={id} value={name} maxLength={TAG_LENGTH} autoFocus onChange={(e) => setName(e.target.value)} />}</Field></form>
      </Sheet>
    );
  }
  if (sheet === 'delete') return (
    <Confirm title={`Delete ${label}?`} danger action="Delete tag" onClose={onClose} onConfirm={() => say(`Deleted ${label}`, 'Undo', deleteTag(tag.id))}>
      {count ? `It comes off ${plural(count, 'card')}. ${count === 1 ? 'The card stays where it is' : 'The cards stay where they are'}.` : 'It isn’t on any card.'}{uses.length > 0 && ` ${uses.map((s) => s.name).join(', ')} will be paused, because ${uses.length === 1 ? 'it looks' : 'they look'} for this tag.`}
    </Confirm>
  );
  return (
    <Sheet title={label} onClose={onClose}>
      <MenuItem icon="search" detail="Save that search to make a Smart Binder" onClick={() => { keepFor('search-rule', { ...NEW_RULE, scope: { in: 'mine' }, filters: { ...NO_FILTERS, tags: [tag.id] } }); go('search'); }}>See its cards</MenuItem>
      <MenuItem icon="edit" onClick={() => setSheet('name')}>Rename</MenuItem>
      <MenuItem icon="trash" danger onClick={() => setSheet('delete')}>Delete tag</MenuItem>
    </Sheet>
  );
}
