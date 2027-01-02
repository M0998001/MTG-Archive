import { useEffect, useMemo, useRef, useState } from 'react';
import { goalRule } from '../core/goals.ts';
import { importAny, type ImportResult } from '../core/importers.ts';
import { refOf } from '../core/resolve.ts';
import { planMissing, planReplace, readBackup, type ReadBackup } from '../core/restore.ts';
import { getCloud } from '../store/cloud.ts';
import { keepSafety } from '../store/safety.ts';
import { addDeckCard, addEntries, wantsText, because, editDeck, newId, save, saved, useData, type NewEntry } from '../store/store.ts';
import { compareRows, toAdd, type Compared } from '../core/compare.ts';
import type { Finish } from '../core/cards.ts';
import { BOARD_NAME, BOARDS, CONDITION_NAME, LANGS, type Condition, type Binder, type DeckCard, type Goal } from '../store/types.ts';
import { binderLabel, nameKey, routeKey, routes } from '../core/binders.ts';
import { layoutFor, onPage, placeText, wrongPlace } from '../core/places.ts';
import { BINDER_COLORS, useDB } from '../ui/app-context.ts';
import { readDest } from '../ui/add.tsx';
import { BinderSelect, FINISH_NAME } from '../ui/cards-ui.tsx';
import { Button, Field, Header, plural, say, Segmented, Select } from '../ui/parts.tsx';
import { takeFile } from '../ui/desk.tsx';
import { go } from '../ui/router.ts';

const RECENT = 'mtg-archive-recent-imports';
/** A short fingerprint of a list, to notice when the same one is imported twice. */
async function fingerprint(text: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text.replace(/\s+/g, ' ').trim()));
  return [...new Uint8Array(h)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}
const recent = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(RECENT) ?? '{}'); } catch { return {}; } };
const remember = (key: string, when?: number) => { const r = recent(); if (when) r[key] = when; else delete r[key]; try { localStorage.setItem(RECENT, JSON.stringify(Object.fromEntries(Object.entries(r).slice(-20)))); } catch { /* only a convenience */ } };

const inBinders = (n: number) => n.toLocaleString();

export function RestorePanel({ backup: b, onDone }: { backup: ReadBackup; onDone: () => void }) {
  const data = useData();
  const has = data.entries.length + data.binders.length + data.decks.length + data.goals.length + data.searches.length + data.tags.length + data.wants.length > 0;
  const [mode, setMode] = useState<'missing' | 'replace'>('missing');
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState('');
  const [both, setBoth] = useState<boolean>();
  const [live, setLive] = useState(false);
  const db = useDB();
  const plan = useMemo(() => (mode === 'replace' ? planReplace(data, b) : planMissing(data, b, newId, both, { live, db })), [mode, data, b, both, live, db]);
  const goals = plan.put.filter((x): x is Goal => x.kind === 'goal' && !data.goals.some((g) => g.id === x.id));
  // Tags this backup can't put back, because it's from before tags. Restoring is still fine, once the user has seen that.
  const [untagOk, setUntagOk] = useState(false), untagged = mode === 'replace' ? plan.untagged ?? 0 : 0;
  const unsure = plan.unsure.length + plan.unsureDecks.length > 0, undecided = (unsure && both === undefined) || (untagged > 0 && !untagOk);
  const nothing = !plan.put.length && !plan.remove.length;
  const restore = async () => {
    setBusy(true); setBad('');
    try {
      if (has) await keepSafety('Before restoring a backup', data, getCloud().ownerId ?? null);
      const undo = because('replace', () => save(plan.put, plan.remove));
      try { await saved(); } catch (e) { undo(); throw e; }
      onDone();
      say('Backup restored', 'Undo', undo);
    } catch (e) { setBad((e as Error).message); setBusy(false); }
  };
  return (
    <section className="panel">
      <h2>Backup{b.made && ` from ${new Date(b.made).toLocaleDateString()}`}</h2>
      {has && <Segmented label="How to restore" value={mode} onChange={setMode} options={[['missing', 'Add what’s missing'], ['replace', 'Replace everything']]} />}
      {has && <p className="hint">{mode === 'missing' ? 'Brings back cards and decks you no longer have. It never lowers a count or changes a card you still have.' : 'Makes everything match the backup. Anything you’ve added or changed since is removed.'}</p>}
      <table className="change-table"><thead><tr><th /><th>Now</th><th>After</th></tr></thead><tbody>
        {([['Cards', plan.cards], ['Binders', plan.binders], ['Decks', plan.decks]] as const).map(([n, [x, y]]) => <tr key={n}><th>{n}</th><td>{inBinders(x)}</td><td>{x === y ? inBinders(y) : <b>{inBinders(y)}</b>}</td></tr>)}
      </tbody></table>
      {plan.disputed > 0 && <p className="notice">{plural(plan.disputed, 'copy', 'copies')} in this backup {plan.disputed === 1 ? 'was' : 'were'} moved in two places at once, and the app was still asking which place is wrong. The question comes back with {plan.disputed === 1 ? 'it' : 'them'}, so the total may be {plan.disputed} too high until you answer.</p>}
      {plan.kept > 0 && <p className="hint">{plural(plan.kept, 'stack')} {plan.kept === 1 ? 'has' : 'have'} different details now than in the backup, such as condition, binder, pocket or tags. {plan.kept === 1 ? 'It stays' : 'They stay'} as {plan.kept === 1 ? 'it is' : 'they are'} now.</p>}
      {plan.lostDecks.length > 0 && <p className="problem">These decks will be removed: {plan.lostDecks.join(', ')}.</p>}
      {plan.newDecks.length > 0 && <p className="hint">Decks to bring back: {plan.newDecks.join(', ')}.</p>}
      {plan.lostGoals.length > 0 && <p className="problem">These goals will be removed: {plan.lostGoals.join(', ')}.</p>}
      {goals.length > 0 && <div className="hint"><p>Goals to bring back:</p><ul>{goals.slice(0, 100).map((g) => {
        const twin = data.goals.find((x) => nameKey(x) === nameKey(g));
        return <li key={g.id}><b>{g.name}</b>: {goalRule(db, g)}{twin && mode === 'missing' && <> You also have one called {twin.name} that counts differently, and it stays: {goalRule(db, twin)}</>}</li>;
      })}</ul></div>}
      {plan.lostSearches.length > 0 && <p className="problem">These saved searches will be removed: {plan.lostSearches.join(', ')}.</p>}
      {plan.newSearches.length > 0 && <p className="hint">Saved searches to bring back: {plan.newSearches.join(', ')}.</p>}
      {untagged > 0 && <div className="notice"><p>{plural(untagged, 'tagged copy', 'tagged copies')} will lose {untagged === 1 ? 'its tags' : 'their tags'}. This backup is from before tags, and {untagged === 1 ? 'that copy doesn’t' : 'those copies don’t'} match a stack in it. The tags themselves stay, and a copy of everything now is kept first.</p>
        <label className="check"><input type="checkbox" checked={untagOk} onChange={(e) => setUntagOk(e.target.checked)} /><span>Restore anyway</span></label></div>}
      {plan.lostTags.length > 0 && <p className="problem">These tags will be removed: {plan.lostTags.join(', ')}.</p>}
      {plan.lostWants.length > 0 && <p className="problem">These will come off your wants: {plan.lostWants.join(', ')}.</p>}
      {plan.newWants.length > 0 && <p className="hint">Wanted cards to bring back: {plan.newWants.join(', ')}.</p>}
      {plan.newTags.length > 0 && <p className="hint">Tags to bring back: {plan.newTags.join(', ')}.</p>}
      {plan.notes.length > 0 && <p className="hint">Deck notes to bring back: {plan.notes.join(', ')}.</p>}
      {plan.moved.map((m) => <p key={m.to} className="hint">{m.searches.join(', ')} {m.searches.length === 1 ? 'was' : 'were'} made for {m.deck} as it was in the backup, which is now a separate deck, {m.to}. {m.searches.length === 1 ? 'It' : 'They'} will look in <b>{live ? m.deck : m.to}</b>.</p>)}
      {plan.moved.length > 0 && <div className="action-row" role="group" aria-label="Which deck those searches look in"><button type="button" className="chip" aria-pressed={!live} onClick={() => setLive(false)}>The deck from the backup</button><button type="button" className="chip" aria-pressed={live} onClick={() => setLive(true)}>The deck as it is now</button></div>}
      {unsure && (
        <div className="filter-group">
          {plan.unsure.length > 0 && <details open><summary>{plural(plan.unsure.reduce((n, e) => n + e.qty, 0), 'card')} in the backup {plan.unsure.length === 1 && plan.unsure[0].qty === 1 ? 'is' : 'are'} a printing or finish you don’t have now</summary><p className="hint">You have as many copies of the card as you did then, so you may have corrected it since.</p>
            <ul>{plan.unsure.slice(0, 100).map((e) => { const p = db.printById(e.print); return <li key={e.id}>{e.qty} {p?.card.name ?? e.name ?? 'Unknown card'}{p && `, ${p.set.name} #${p.number}`}{e.finish !== 'nonfoil' && `, ${e.finish}`}</li>; })}</ul></details>}
          {plan.unsureDecks.length > 0 && <p>These decks have different notes now: {plan.unsureDecks.join(', ')}. The old notes can come back on a separate copy of the deck.</p>}
          <div className="action-row" role="group" aria-label="Cards and notes that may have been changed on purpose"><button type="button" className="chip" aria-pressed={both === false} onClick={() => setBoth(false)}>Leave as they are</button><button type="button" className="chip" aria-pressed={both === true} onClick={() => setBoth(true)}>Bring them back too</button></div>
        </div>
      )}
      {b.skipped.length > 0 && <details open><summary>{plural(b.skipped.length, 'item')} in the file can’t be read and will be left out</summary><ul>{b.skipped.slice(0, 100).map((x, i) => <li key={i}>{x}</li>)}</ul></details>}
      {has && <p className="hint">A copy of what you have now is kept on this device first. You’ll find it in Settings.</p>}
      {bad && <p className="problem" role="alert">{bad}</p>}
      <Button kind="main" wide disabled={busy || nothing || undecided} onClick={() => void restore()}>{undecided ? 'Choose above first' : nothing ? 'Nothing to restore' : busy ? 'Restoring' : mode === 'replace' && has ? 'Replace everything' : 'Restore'}</Button>
    </section>
  );
}

/** What a list has that isn't here, and what could be the same cards logged differently. */
function Comparison({ c, adding, same, onSame, binders, anywhere }: { c: Compared; adding: number; same?: boolean; onSame: (v: boolean) => void; binders: Binder[]; anywhere: boolean }) {
  const db = useDB(), near = c.near.reduce((n, x) => n + x.qty, 0), more = c.more.reduce((n, x) => n + x.qty, 0);
  const spot = (id: string | null) => binders.find((b) => b.id === id)?.name ?? 'no binder', what = (e: { print: string; name?: string; finish: Finish; condition: Condition; lang: string }) => { const p = db.printById(e.print); return `${p?.card.name.split(' // ')[0] ?? e.name ?? 'Unknown card'}${p ? `, ${p.set.name} #${p.number}` : ''}`; };
  /** Only what differs, so the eye doesn't have to compare two lists. */
  const unlike = ({ entry: e, row: r }: Compared['near'][number]) => { const d = ([['finish', FINISH_NAME[e.finish], FINISH_NAME[r.finish]], ['condition', CONDITION_NAME[e.condition], CONDITION_NAME[r.condition]], ['lang', LANGS[e.lang] ?? e.lang, LANGS[r.lang] ?? r.lang]] as const).filter(([k, a, b]) => a !== b && (r.match === 'exact' || !!r.given?.includes(k))).map(([, a, b]) => [a, b] as const); return `Here it’s logged as ${d.map(([a]) => a).join(', ')}. The file says ${d.map(([, b]) => b).join(', ')}`; };
  return (
    <div className="filter-group">
      <dl className="boards"><div><dt>Already here</dt><dd>{(c.here + (same ? near : 0)).toLocaleString()}</dd></div><div><dt>To add</dt><dd>{(near && same === undefined ? c.add.reduce((n, r) => n + r.qty, 0) : adding).toLocaleString()}</dd></div>{near > 0 && same === undefined && <div><dt>Not sure</dt><dd>{near.toLocaleString()}</dd></div>}</dl>
      <p className="hint">{anywhere ? 'The list doesn’t say which binder cards are in, so a copy in any binder counts as here.' : 'A card counts as here if the same printing, finish, condition and language is in the same binder.'} Nothing is ever taken away.</p>
      {near > 0 && <><details open><summary>{plural(near, 'card')} {near === 1 ? 'is' : 'are'} here, but logged differently</summary><ul>{c.near.slice(0, 100).map((n, i) => <li key={i}>{n.qty} {what(n.entry)}<br /><small>{n.why === 'binder' ? `Here it’s in ${spot(n.entry.binder)}` : unlike(n)}.</small></li>)}</ul></details>
        <div className="action-row" role="group" aria-label="Cards logged differently"><button type="button" className="chip" aria-pressed={same === true} onClick={() => onSame(true)}>They’re the same cards</button><button type="button" className="chip" aria-pressed={same === false} onClick={() => onSame(false)}>They’re extra, add them</button></div></>}
      {more > 0 && <details><summary>You have {plural(more, 'copy', 'copies')} more than the list says</summary><p className="hint">These stay as they are.</p><ul>{c.more.slice(0, 100).map((m) => <li key={m.entry.id}>{m.qty} {what(m.entry)}, {spot(m.entry.binder)}</li>)}</ul></details>}
    </div>
  );
}

/** @param to where the cards should go: "deck" for a new one, or a binder or deck that's already here */
export function Import({ to: asked }: { to?: string }) {
  const db = useDB();
  const data = useData();
  const [first] = useState(() => readDest(asked, data));
  const [mode, setMode] = useState<'collection' | 'deck'>(asked === 'deck' || first?.in === 'deck' ? 'deck' : 'collection');
  /** The deck to add to, or none for a new one. */
  const [into, setInto] = useState(first?.in === 'deck' ? first.id : '');
  const target = data.decks.find((d) => d.id === into);
  const [text, setText] = useState('');
  const [binder, setBinder] = useState<string | null>(first?.in === 'binder' ? first.id : null);
  const [useFileBinders, setUseFileBinders] = useState(true);
  const [deckName, setDeckName] = useState('');
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState('');
  const [seen, setSeen] = useState<{ key: string; when?: number }>();
  const file = useRef<HTMLInputElement>(null);
  const [restored, damaged] = useMemo((): [ReadBackup | null, string] => { try { return [text ? readBackup(text) : null, '']; } catch (e) { return [null, (e as Error).message]; } }, [text]);
  /** Whether the cards after a blank line are the sideboard, once the user has said. */
  const [split, setSplit] = useState<boolean>();
  const result: ImportResult | null = useMemo(() => (text.trim() && !restored && !damaged ? importAny(db, text, split) : null), [text, restored, damaged, db, split]);
  const [skipChanged, setSkipChanged] = useState<boolean>();
  const found = result?.rows.filter((r) => r.print) ?? [];
  // A deck doesn't record finish, language or condition, so only the printing matters there.
  const odd = (r: ImportResult['rows'][number]) => !!r.changed && (mode === 'collection' || !!r.otherPrint);
  const changed = found.filter(odd);
  const base = skipChanged ? found.filter((r) => !odd(r)) : found;
  /** Rows that don't quite match what the file says need a decision before anything is added. */
  const unsure = changed.length > 0 && skipChanged === undefined;
  const lost = result?.rows.filter((r) => !r.print) ?? [];
  const have = data.entries.reduce((n, e) => n + e.qty, 0);
  /** Where each binder in the file will end up here, decided once and shown before anything is added. */
  const route = useMemo(() => routes(base, data.binders), [result, skipChanged, data.binders]);
  const named = [...route.values()], to = (r: ImportResult['rows'][number]) => (r.binder ? route.get(routeKey(r)) : undefined);
  /** Add every card in the file, or only the ones that aren't here yet. */
  const [way, setWay] = useState<'add' | 'compare'>('add');
  const [nearSame, setNearSame] = useState<boolean>();
  const compared = useMemo(() => (way === 'compare' && mode === 'collection' ? compareRows(base, data.entries, { anywhere: !named.length, loose: result?.format === 'card list', where: (r) => (useFileBinders && r.binder ? to(r)?.to?.id : binder) }) : null), [way, mode, result, skipChanged, data.entries, route, useFileBinders, binder]);
  const good = useMemo(() => (compared ? toAdd(compared, nearSame !== false) : base), [compared, nearSame, result, skipChanged]);
  const guessed = good.filter((r) => r.match === 'guess');
  const copies = good.reduce((n, r) => n + r.qty, 0), inFile = base.reduce((n, r) => n + r.qty, 0);
  /** Locations from the file that can't be used as they are, and pockets that already hold something else. */
  const [share, setShare] = useState<boolean>();
  const placing = useMemo(() => {
    const wrong: string[] = [], full: string[] = [], drop = new Set<ImportResult['rows'][number]>(), taken = new Set<ImportResult['rows'][number]>();
    if (useFileBinders && mode === 'collection') for (const r of good) if (r.place && r.binder) {
      const b = to(r)?.to;
      if (!b) continue;
      const what = `${r.print!.card.name}: ${r.binder}, ${placeText(r.place)}`, why = wrongPlace(b, r.place);
      if (why) { wrong.push(`${what}. In ${b.name} ${why}.`); drop.add(r); continue; }
      const others = r.place.pocket ? (onPage(data.entries, b.id, r.place.page!, r.place.side).get(r.place.pocket) ?? []).filter((e) => e.print !== r.print!.id) : [];
      if (others.length) { full.push(`${what} already holds ${others.map((e) => `${e.qty} ${e.name ?? db.card(e.oid)?.name ?? 'card'}`).join(' and ')}`); taken.add(r); }
    }
    return { wrong, full, drop, taken };
  }, [good, useFileBinders, mode, data.binders, data.entries]);

  const change = (t: string) => {
    setText(t); setBad(''); setSeen(undefined); setSkipChanged(undefined); setShare(undefined); setSplit(undefined); setNearSame(undefined);
    if (t.trim()) void fingerprint(t).then((key) => setSeen({ key, when: recent()[key] }));
  };
  const open = (name: string, t: string) => { change(t); setFileName(name); setDeckName(name.replace(/\.\w+$/, '')); };
  // A file dropped anywhere on the window ends up here.
  useEffect(() => { const take = () => { const f = takeFile(); if (f) open(f.name, f.text); }; take(); addEventListener('file-handed', take); return () => removeEventListener('file-handed', take); }, []);
  /** Save, and only say so once it's really on the device. */
  const finish = async (undo: () => void, to: string, message: string) => {
    setBusy(true); setBad('');
    try { await saved(); } catch (e) { undo(); setBad((e as Error).message); setBusy(false); return; }
    const key = mode === 'collection' ? seen?.key : undefined;
    if (key) remember(key, Date.now());
    go(to, { replace: true });
    say(message, 'Undo', () => { undo(); if (key) remember(key); });
  };
  /** The binder or deck these were meant for was deleted, so there's nowhere to put them until the user says. */
  const gone = mode === 'deck' ? !!into && !target : !!binder && !data.binders.some((b) => b.id === binder);
  const undecided = gone || unsure || (!!compared?.near.length && nearSame === undefined) || (placing.full.length > 0 && share === undefined);
  const toCollection = () => {
    const ids = new Map(named.flatMap((n) => (n.to ? [[n.key, n.to.id] as const] : [])));
    const fresh: Binder[] = [];
    if (useFileBinders) for (const { key, name: n } of named) if (!ids.has(key) && good.some((r) => r.binder && routeKey(r) === key)) {
      const b: Binder = { id: newId(), kind: 'binder', name: n.slice(0, 60), color: BINDER_COLORS[(data.binders.length + fresh.length) % BINDER_COLORS.length][0], order: data.binders.length + fresh.length, added: Date.now(),
        ...layoutFor(good.flatMap((r) => (r.binder && routeKey(r) === key && r.place ? [r.place] : [])), good.find((r) => r.binder && routeKey(r) === key && r.layout)?.layout) };
      fresh.push(b); ids.set(key, b.id);
    }
    const undoBinders = because('import', () => save(fresh)), made = new Map(fresh.map((b) => [b.id, b]));
    const placeOf = (r: ImportResult['rows'][number], id: string | undefined) => (r.place && id && !placing.drop.has(r) && !(placing.taken.has(r) && !share) && !(made.get(id) && wrongPlace(made.get(id)!, r.place)) ? { place: r.place } : {});
    const list = good.map((r): NewEntry => { const id = useFileBinders && r.binder ? ids.get(routeKey(r)) : undefined; return {
      ...refOf(r.print!), qty: r.qty, finish: r.finish, condition: r.condition, lang: r.lang,
      binder: id ?? binder, ...placeOf(r, id), ...(r.note ? { note: r.note.slice(0, 200) } : {}),
    }; }), wants = wantsText(list), undo = because('import', () => addEntries(list));
    void finish(() => { undo(); undoBinders(); }, '', `Imported ${plural(copies, 'card')}${wants}`);
  };
  const toDeck = () => {
    let cards: DeckCard[] = [];
    for (const r of good) cards = addDeckCard(cards, { oid: r.print!.card.oid, name: r.print!.card.name, board: r.board ?? 'main', qty: r.qty, ...(r.match === 'exact' ? { print: r.print!.id } : {}) });
    if (target) {
      const undo = because('import', () => editDeck(target.id, (d) => ({ ...d, cards: cards.reduce((l, c) => addDeckCard(l, c), d.cards) })));
      void finish(undo, `deck/${target.id}`, `Added ${plural(copies, 'card')} to ${target.name}`);
      return;
    }
    const size = cards.filter((c) => c.board !== 'maybe' && c.board !== 'side').reduce((n, c) => n + c.qty, 0);
    const id = newId();
    const undo = because('import', () => save([{ id, kind: 'deck', name: deckName.trim() || result?.deckName || 'Imported deck', format: cards.some((c) => c.board === 'command') || size >= 95 ? 'commander' : 'casual', cards, added: Date.now(), edited: Date.now() }]));
    void finish(undo, `deck/${id}`, `Imported ${plural(copies, 'card')}`);
  };

  return (
    <>
      <Header title="Import" backTo="" />
      <main>
        <Segmented label="Import into" value={mode} onChange={(m) => { setMode(m); setSkipChanged(undefined); }} options={[['collection', 'Into collection'], ['deck', 'As a deck']]} />
        <p>Choose a file exported from ManaBox, Moxfield, Archidekt, Deckbox, Dragon Shield or TCGplayer, a backup from this app, or paste a list.</p>
        <input ref={file} type="file" accept=".csv,.txt,.tsv,.json,.dek,.cod,.dck,text/xml,application/xml,text/csv,text/plain,application/json" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) open(f.name, await f.text()); }} />
        <Button icon="upload" wide onClick={() => file.current!.click()}>Choose a file</Button>
        {fileName ? <p className="picked-file"><b>{fileName}</b><Button kind="quiet" onClick={() => { setFileName(''); change(''); }}>Clear</Button></p> : <Field label="Or paste a list" hint={text ? undefined : 'One card per line, such as 4 Lightning Bolt (2XM) 129'}>
          {(id) => <textarea id={id} rows={text ? 5 : 8} value={text} onChange={(e) => change(e.target.value)} spellCheck={false} autoCapitalize="none" />}
        </Field>}

        {damaged && <p className="problem" role="alert">{damaged}</p>}
        {restored && <RestorePanel backup={restored} onDone={() => go('', { replace: true })} />}
        {result && (
          <section className="panel">
            <h2>{inFile ? `Found ${plural(inFile, 'card')}` : 'No cards found'}</h2>
            <p className="hint">{inFile ? `Read as a ${result.format}${result.format === 'card list' || result.format === 'spreadsheet' ? '' : ' export'}.${mode === 'collection' ? (copies && !(compared?.near.length && nearSame === undefined) ? ` Your collection will go from ${have.toLocaleString()} to ${(have + copies).toLocaleString()} cards.` : ` Your collection has ${plural(have, 'card')}.`) : ''}` : 'Check that each line has a card name, or that the file has a column called Name.'}</p>
            {mode === 'collection' && inFile > 0 && data.entries.length > 0 && <Segmented label="What to do with the list" value={way} onChange={(w) => { setWay(w); setNearSame(undefined); setShare(undefined); }} options={[['add', 'Add all of it'], ['compare', 'Add what’s missing']]} />}
            {mode === 'collection' && way === 'add' && seen?.when && inFile > 0 && <p className="problem" role="alert">You already imported this same list on {new Date(seen.when).toLocaleDateString()}. Adding all of it again adds every card a second time. “Add what’s missing” compares it with your cards first.</p>}
            {compared && <Comparison c={compared} adding={copies} same={nearSame} onSame={setNearSame} binders={data.binders} anywhere={!named.length} />}
            {result.badQty.length > 0 && <details open><summary>{plural(result.badQty.length, 'line')} {result.badQty.length === 1 ? 'has' : 'have'} no usable quantity and will be skipped</summary><ul>{result.badQty.slice(0, 200).map((r) => <li key={r.line}>Line {r.line}: {r.raw}, quantity “{r.qty}”</li>)}</ul></details>}
            {mode === 'deck' && result.lead && <p className="hint">{result.lead} {/ and /.test(result.lead) ? 'are' : 'is'} read as the commander, from {/ and /.test(result.lead) ? 'their' : 'its'} place in the list and its colors. You can change that in the deck.</p>}
            {result.aside.length > 0 && <details><summary>{plural(result.aside.length, 'line')} {result.aside.length === 1 ? 'isn’t a card' : 'aren’t cards'} and will be skipped</summary><ul>{result.aside.slice(0, 200).map((r) => <li key={r.line}>Line {r.line}: {r.raw} <small>({r.why})</small></li>)}</ul></details>}
            {lost.length > 0 && <details open><summary>{plural(lost.length, 'line')} didn’t match a card and will be skipped</summary><ul>{lost.slice(0, 200).map((r) => <li key={r.line}>Line {r.line}: {r.raw}{r.hint && <small> Did you mean {r.hint}?</small>}</li>)}</ul></details>}
            {changed.length > 0 && (
              <div className="filter-group"><details open><summary>{plural(changed.length, 'line')} {changed.length === 1 ? 'doesn’t' : 'don’t'} quite match. Choose what to do.</summary><ul>{changed.slice(0, 200).map((r) => <li key={`${r.line}-${r.said}`}>Line {r.line}: {r.said}<br />Read as: {r.qty} {r.print!.card.name}, {r.print!.set.name} #{r.print!.number}, {FINISH_NAME[r.finish].toLowerCase()}, {LANGS[r.lang] ?? r.lang}<br /><small>{r.changed![0].toUpperCase() + r.changed!.slice(1)}.</small></li>)}</ul></details>
                <div className="action-row" role="group" aria-label="Lines that don’t quite match"><button type="button" className="chip" aria-pressed={skipChanged === false} onClick={() => setSkipChanged(false)}>Add them as shown</button><button type="button" className="chip" aria-pressed={skipChanged === true} onClick={() => setSkipChanged(true)}>Leave them out</button></div>
              </div>
            )}
            {guessed.length > 0 && <details><summary>{plural(guessed.length, 'line')} didn’t say which printing</summary><p className="hint">{mode === 'deck' ? 'These will use the usual printing.' : 'These get the newest regular printing. You can change it later.'}</p><ul>{guessed.slice(0, 100).map((r) => <li key={`${r.line}-${r.finish}`}>{r.print!.card.name}, {r.print!.set.name}</li>)}</ul></details>}
            {bad && <p className="problem" role="alert">{bad}</p>}
            {inFile > 0 && mode === 'collection' && (
              <>
                {named.length > 0 && <label className="check"><input type="checkbox" checked={useFileBinders} onChange={(e) => setUseFileBinders(e.target.checked)} /><span>Use the {plural(named.length, 'binder')} named in the file</span></label>}
                {useFileBinders && named.length > 0 && <details open={named.some((n) => n.unclear)}><summary>Where the cards will go</summary><ul className="routes">{named.slice(0, 100).map((n) => { const k = good.reduce((m, r) => (to(r) === n ? m + r.qty : m), 0); return <li key={n.key}><b>{n.name}</b>: {plural(k, 'card')}, {n.to ? `into your binder ${binderLabel(n.to, data.binders)}` : 'into a new binder'}{n.unclear && <small className="check-me"> You have more than one binder with this name, and the file doesn’t say which, so these get their own.</small>}</li>; })}</ul></details>}
                {placing.wrong.length > 0 && <details open><summary>{plural(placing.wrong.length, 'location')} {placing.wrong.length === 1 ? 'doesn’t' : 'don’t'} fit the binder here. Those cards go in without one.</summary><ul>{placing.wrong.slice(0, 100).map((x, i) => <li key={i}>{x}</li>)}</ul></details>}
                {placing.full.length > 0 && <div className="filter-group"><details open><summary>{plural(placing.full.length, 'pocket')} in the file already {placing.full.length === 1 ? 'holds' : 'hold'} another card. Choose what to do.</summary><ul>{placing.full.slice(0, 100).map((x, i) => <li key={i}>{x}</li>)}</ul></details>
                  <div className="action-row" role="group" aria-label="Pockets that already hold a card"><button type="button" className="chip" aria-pressed={share === true} onClick={() => setShare(true)}>Share those pockets</button><button type="button" className="chip" aria-pressed={share === false} onClick={() => setShare(false)}>Leave the location off</button></div></div>}
                {gone && <div className="notice" role="alert"><p>The binder you chose has been deleted. Choose where these cards go.</p><Button onClick={() => setBinder(null)}>No binder</Button></div>}
                {(!gone || data.binders.length > 0) && <BinderSelect value={binder} onChange={setBinder} />}
                <Button kind="main" wide disabled={busy || undecided || !copies} onClick={toCollection}>{compared ? (copies ? `Add ${plural(copies, 'card')}` : 'Nothing to add') : seen?.when ? `Import ${plural(copies, 'card')} again` : `Import ${plural(copies, 'card')}`}</Button>
              </>
            )}
            {copies > 0 && mode === 'deck' && (
              <>
                <dl className="boards">{BOARDS.map((b) => [b, good.reduce((n, r) => ((r.board ?? 'main') === b ? n + r.qty : n), 0)] as const).filter(([b, n]) => n || b === 'main').map(([b, n]) => <div key={b}><dt>{BOARD_NAME[b]}</dt><dd>{n.toLocaleString()}</dd></div>)}</dl>
                {result.split && <div className="filter-group"><p>{result.split.taken ? `The ${plural(result.split.copies, 'card')} after the last blank line, from line ${result.split.line} on, ${split === undefined ? 'look like' : 'are'} the sideboard.` : `There’s a blank line before line ${result.split.line}. Is what follows the sideboard?`}</p>
                  <div className="action-row" role="group" aria-label="Cards after the blank line"><button type="button" className="chip" aria-pressed={!result.split.taken} onClick={() => setSplit(false)}>Keep them in the main deck</button><button type="button" className="chip" aria-pressed={result.split.taken} onClick={() => setSplit(true)}>Put {plural(result.split.copies, 'card')} in the sideboard</button></div></div>}
                {gone && <p className="problem" role="alert">The deck you chose has been deleted. Choose where these cards go.</p>}
                {(gone || data.decks.length > 0) && <Select label="Put them in" value={target ? into : gone ? 'gone' : ''} onChange={setInto} options={[...(gone ? [['gone', 'Choose a place'] as const] : []), ['', 'A new deck'], ...data.decks.map((d) => [d.id, d.name] as const)]} />}
                {!target && !gone && <Field label="Deck name">{(id) => <input id={id} value={deckName} placeholder={result.deckName ?? 'Imported deck'} onChange={(e) => setDeckName(e.target.value)} />}</Field>}
                <Button kind="main" wide disabled={busy || undecided} onClick={toDeck}>{target ? `Add ${plural(copies, 'card')} to ${target.name}` : `Create deck with ${plural(copies, 'card')}`}</Button>
              </>
            )}
          </section>
        )}
      </main>
    </>
  );
}
