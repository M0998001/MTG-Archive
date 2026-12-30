import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { cardChanges, changeLines, changeTitle, deckAsItWas, deckVersions, deletions, type Keep } from '../core/changes.ts';
import { ruleFor } from '../core/formats.ts';
import { useCloud } from '../store/cloud.ts';
import { because, countAs, dropVersion, getData, historyGap, keepVersion, listVersions, reversal, save, stillDone, takeBack, takenBack, useData } from '../store/store.ts';
import { useOps } from '../store/ops.ts';
import { cancelled, DAYS, type Op, type Version } from '../store/history.ts';
import { lineId } from '../store/merge.ts';
import type { Deck } from '../store/types.ts';
import { useDB } from '../ui/app-context.ts';
import { Icon } from '../ui/icons.tsx';
import { Button, Empty, Field, Header, IconButton, plural, say, Segmented, Sheet } from '../ui/parts.tsx';

const time = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
function day(t: number) {
  const d = new Date(t), today = new Date(), back = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  return back === 0 ? 'Today' : back === 1 ? 'Yesterday' : d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}
const when = (t: number) => `${day(t)}, ${time(t)}`;
/** The same, partway through a sentence. */
const whenIn = (t: number) => when(t).replace(/^(Today|Yesterday)/, (d) => d.toLowerCase());
/** How far back it goes, which can be less than it sets out to keep. */
function Coverage({ ops }: { ops: Op[] }) {
  return <p className="hint">{ops.length ? `This goes back to ${whenIn(ops.at(-1)!.at)}. ` : ''}Changes are kept for {DAYS} days, or less if space runs short. This list stays on this device and isn’t part of a backup, so save one of those too.{historyGap() && ' Some recent changes couldn’t be kept, because there was no room or there were too many at once.'}</p>;
}
const Lines = ({ lines }: { lines: string[] }) => <ul className="change-lines">{lines.slice(0, 200).map((l, i) => <li key={i}>{l}</li>)}{lines.length > 200 && <li>and {(lines.length - 200).toLocaleString()} more</li>}</ul>;

export function History() {
  const db = useDB(), data = useData(), ops = useOps(), names = { db, binders: data.binders, tags: data.tags };
  const [tab, setTab] = useState<'all' | 'deleted'>('all');
  const [open, setOpen] = useState<Op>();
  const [most, setMost] = useState(60);
  const gone = useMemo(() => { const here = new Set([...data.entries, ...data.binders, ...data.decks, ...data.goals, ...data.searches, ...data.tags, ...data.wants].map((x) => x.id)); return new Map(deletions(ops ?? [], (id) => here.has(id)).map((d) => [d.op, d.gone])); }, [ops, data]);
  const list = (ops ?? []).filter((o) => tab === 'all' || gone.has(o)), shown = list.slice(0, most), back = useMemo(() => cancelled(ops ?? []), [ops]);
  return (
    <>
      <Header title="History" backTo="settings" />
      <main>
        <Segmented label="Show" value={tab} onChange={(t) => { setTab(t); setMost(60); }} options={[['all', 'Every change'], ['deleted', 'Recently deleted']]} />
        {ops && !list.length && <Empty title={tab === 'all' ? 'No changes yet' : 'Nothing deleted'}>{tab === 'all' ? 'What you add, move, edit or delete from now on shows up here, and you can take it back.' : 'Cards, binders and decks you delete can be brought back from here.'}</Empty>}
        {shown.map((o, i) => {
          const lines = tab === 'deleted' ? (() => { const l = gone.get(o)!, cards = l.reduce((n, d) => n + (d.kind === 'entry' ? d.qty : 0), 0); return [...l.filter((d) => d.kind !== 'entry').map((d) => (d as { name: string }).name), ...(cards ? [plural(cards, 'card')] : [])]; })() : changeLines(o.steps, names).map((l) => (o.steps.length === 1 && o.steps[0].after && 'name' in o.steps[0].after && l.startsWith(`${o.steps[0].after.name}: `) ? l.slice(`${o.steps[0].after.name}: `.length) : l));
          return (
            <div key={o.id} className="history-item">
              {(!i || day(shown[i - 1].at) !== day(o.at)) && <h2>{day(o.at)}</h2>}
              <button type="button" className="loose" onClick={() => setOpen(o)}><span><b>{changeTitle(o, names)}</b><small>{time(o.at)}{back.has(o.id) ? '. Taken back' : ''}{lines.length > 1 || tab === 'deleted' || o.steps.some((s) => s.kind === 'deck' && s.before && s.after) ? `. ${lines.slice(0, 2).join('; ')}${lines.length > 2 ? ` and ${lines.length - 2} more` : ''}` : ''}</small></span><Icon name="chevron" size={18} /></button>
            </div>
          );
        })}
        {list.length > most && <Button onClick={() => setMost(most + 100)}>Show older changes</Button>}
        {ops && <Coverage ops={ops} />}
      </main>
      {open && ops && <TakeBack op={open} ops={ops} onClose={() => setOpen(undefined)} />}
    </>
  );
}

/** What a change did, what taking it back would do now, and the button that does it. */
function TakeBack({ op, ops, onClose }: { op: Op; ops: Op[]; onClose: () => void }) {
  const db = useDB(), data = useData(), names = { db, binders: data.binders, tags: data.tags };
  const by = takenBack(op, ops), left = useMemo(() => stillDone(op, ops), [op, ops]);
  const did = changeLines(op.steps, names), plan = useMemo(() => reversal(left), [left, data]), will = changeLines(plan, names);
  const simple = changeLines(left.map((s) => ({ ...s, before: s.after, after: s.before })), names);
  const asBefore = [...simple].sort().join('\n') === [...will].sort().join('\n');
  const run = async (o: Op, done: string) => { const undo = await takeBack(o); if (undo) say(done, 'Undo', undo); else say('That was already taken back'); onClose(); };
  return (
    <Sheet title={changeTitle(op, names)} onClose={onClose} footer={by ? <Button kind="main" wide onClick={() => void run(by, 'Change brought back')}>Bring it back</Button> : <Button kind="main" wide disabled={!will.length} onClick={() => void run(op, 'Change taken back')}>Take this back</Button>}>
      <p className="hint">{when(op.at)}</p>
      <h3>What changed</h3><Lines lines={did} />
      {by ? <><h3>Already taken back</h3><p>This was taken back {whenIn(by.at)}, so taking it back again would change nothing. Bringing it back undoes that.</p></> : <>
      <h3>Taking it back now</h3>
      {will.length ? <><Lines lines={will} />{!asBefore && <p className="hint">Some of these cards have changed since. Those later changes stay, so this isn’t an exact return to how it was.</p>}</> : <p>There’s nothing left to take back. What it changed has been changed again since.</p>}</>}
    </Sheet>
  );
}

/** The versions of one deck, whether or not it's still here. */
export function DeckHistory({ id }: { id: string }) {
  const db = useDB(), data = useData(), ops = useOps(), names = { db, binders: data.binders, tags: data.tags };
  const deck = data.decks.find((d) => d.id === id);
  const [kept, setKept] = useState<Version[]>([]);
  const [name, setName] = useState('');
  const [naming, setNaming] = useState(false), signedIn = !!useCloud().session;
  const [open, setOpen] = useState<{ deck: Deck; title: string; version?: Version }>();
  const load = () => void listVersions(id).then((l) => setKept(l.reverse())).catch(() => {});
  useEffect(() => { load(); addEventListener('versions-changed', load); return () => removeEventListener('versions-changed', load); }, [id]);
  const versions = useMemo(() => deckVersions(ops ?? [], id), [ops, id]);
  const size = (d: Deck) => plural(d.cards.reduce((n, c) => (c.board === 'maybe' ? n : n + c.qty), 0), 'card');
  /** What going back to it would do, in a few words. */
  const gist = (d: Deck) => {
    if (!deck) return size(d);
    const c = cardChanges(deck.cards, d.cards, names), more = c.reduce((n, x) => n + Math.max(0, x.by), 0), less = c.reduce((n, x) => n - Math.min(0, x.by), 0);
    return `${size(d)}. ${more || less ? `Going back ${[more && `returns ${more}`, less && `removes ${less}`].filter(Boolean).join(' and ')}` : 'The same cards as now'}`;
  };
  // The newest version is the deck as it is.
  const older = versions.filter((v, i) => i > 0 || !deck);
  const row = (key: string, title: ReactNode, d: Deck, onOpen: () => void) => <button type="button" key={key} className="loose" onClick={onOpen}><span><b>{title}</b><small>{gist(d)}</small></span><Icon name="chevron" size={18} /></button>;
  return (
    <>
      <Header title="Deck history" sub={deck?.name ?? versions[0]?.deck.name} backTo={deck ? `deck/${id}` : 'history'} />
      <main>
        {(deck || kept.length > 0) && <section><h2>Named versions</h2>
          {kept.map((v) => row(`k${v.at}`, v.name, v.deck, () => setOpen({ deck: v.deck, title: v.name, version: v })))}
          {!kept.length && <p className="hint">Give the deck as it is now a name, such as “Before the tournament”, and it stays here until you remove it.</p>}
          {deck && <div className="after-list"><Button icon="plus" onClick={() => setNaming(true)}>Name this version</Button></div>}</section>}
        <section><h2>Earlier versions</h2>
          {older.map((v) => row(`${v.at}${v.first ?? ''}`, v.first ? `Before ${whenIn(v.at)}` : when(v.at), v.deck, () => setOpen({ deck: v.deck, title: v.first ? `Before ${whenIn(v.at)}` : when(v.at) })))}
          {ops && !older.length && <p className="hint">No earlier versions yet. Each change you make to this deck from now on is kept here.</p>}
          {ops && <Coverage ops={ops} />}
        </section>
      </main>
      {naming && deck && <Sheet title="Name this version" onClose={() => setNaming(false)} footer={<Button kind="main" wide disabled={!name.trim()} onClick={() => { void keepVersion(deck, name.trim().slice(0, 60)).then(() => { load(); say('Version kept'); }).catch(() => say('That couldn’t be kept. This device may be out of space.')); setNaming(false); setName(''); }}>Keep it</Button>}>
        <p>{deck.name}, {size(deck)}. {signedIn ? 'It’s kept with your account, on every device.' : 'It’s kept on this device only.'}</p>
        <Field label="Name">{(fid) => <input id={fid} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />}</Field>
      </Sheet>}
      {open && <RestoreDeck id={id} then={open.deck} title={open.title} onClose={() => setOpen(undefined)} onRemove={open.version && (() => { void dropVersion(open.version!).then(load); setOpen(undefined); say('Version removed'); })} />}
    </>
  );
}

/** Compare a version with the deck as it is, choose what to do about anything else that differs, and go back to it. */
function RestoreDeck({ id, then, title, onClose, onRemove }: { id: string; then: Deck; title: string; onClose: () => void; onRemove?: () => void }) {
  const db = useDB(), data = useData(), now = data.decks.find((d) => d.id === id);
  const [keep, setKeep] = useState<{ name: Keep; format: Keep; notes: Keep }>({ name: 'now', format: 'now', notes: 'now' });
  const changes = cardChanges(now?.cards ?? [], then.cards, { db, binders: data.binders });
  const [back, off] = [changes.filter((c) => c.by > 0), changes.filter((c) => c.by < 0)];
  const other = now ? ([['name', 'name', now.name, then.name], ['format', 'format', ruleFor(now.format).name, ruleFor(then.format).name], ['notes', 'notes', now.notes ?? '', then.notes ?? '']] as const).filter(([, , a, b]) => a !== b) : [];
  const next = deckAsItWas(now, then, keep, (c, qty) => countAs(c, qty), lineId);
  const nothing = !!now && !changes.length && JSON.stringify([next.name, next.format, next.notes, next.cards.map(lineId)]) === JSON.stringify([now.name, now.format, now.notes, now.cards.map(lineId)]);
  const list = (title: string, l: typeof changes) => l.length > 0 && <><h3>{title}</h3><Lines lines={l.map((c) => `${c.by > 0 ? '+' : '−'}${Math.abs(c.by)} ${c.name}${c.board === 'main' ? '' : `, ${{ command: 'command zone', side: 'sideboard', maybe: 'maybeboard', main: '' }[c.board]}`}`)} /></>;
  const restore = () => {
    // Another tab or phone may have changed the deck while this was open, so it's worked out again from what's here now.
    const latest = getData().decks.find((d) => d.id === id);
    if (latest !== now) { say('The deck just changed. Check the differences again.'); return; }
    const undo = because('restore', () => save([next]));
    say(now ? 'Earlier version restored' : `${then.name} is back`, 'Undo', undo); onClose();
  };
  return (
    <Sheet title={title} onClose={onClose} footer={<>{onRemove && <IconButton icon="trash" label="Remove this named version" onClick={onRemove} />}<Button kind="main" wide disabled={nothing} onClick={restore}>{now ? 'Restore this version' : 'Bring this deck back'}</Button></>}>
      <p className="hint">{now ? 'This only changes the list. The cards in your collection stay as they are, and it’s saved as a new change you can take back.' : 'This deck was deleted. Bringing it back doesn’t change your collection.'}</p>
      {list('Returns', back)}{list('Removes', off)}
      {now && !changes.length && <p>It has the same cards as now.</p>}
      {other.map(([key, what, a, b]) => (
        <div key={key} className="filter-group"><h3>The {what} {key === 'notes' ? 'are' : 'is'} different now</h3>
          <dl className="then-now"><div><dt>Now</dt><dd>{a || 'None'}</dd></div><div><dt>Then</dt><dd>{b || 'None'}</dd></div></dl>
          <div className="action-row" role="group" aria-label={`Which ${what} to use`}><button type="button" className="chip" aria-pressed={keep[key] === 'now'} onClick={() => setKeep({ ...keep, [key]: 'now' })}>Keep what’s there now</button><button type="button" className="chip" aria-pressed={keep[key] === 'then'} onClick={() => setKeep({ ...keep, [key]: 'then' })}>Use the old {what}</button>{key === 'notes' && a && b && <button type="button" className="chip" aria-pressed={keep.notes === 'both'} onClick={() => setKeep({ ...keep, notes: 'both' })}>Keep both</button>}</div></div>
      ))}
    </Sheet>
  );
}
