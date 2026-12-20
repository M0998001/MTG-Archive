import { useMemo, useRef, useState } from 'react';
import { goalRule } from '../core/goals.ts';
import { importAny, type ImportResult } from '../core/importers.ts';
import { refOf } from '../core/resolve.ts';
import { planMissing, planReplace, readBackup, type ReadBackup } from '../core/restore.ts';
import { getCloud } from '../store/cloud.ts';
import { keepSafety } from '../store/safety.ts';
import { addDeckCard, addEntries, because, editDeck, newId, save, saved, useData, type NewEntry } from '../store/store.ts';
import { BOARD_NAME, BOARDS, LANGS, type Binder, type DeckCard, type Goal } from '../store/types.ts';
import { binderLabel, nameKey, routeKey, routes } from '../core/binders.ts';
import { layoutFor, onPage, placeText, wrongPlace } from '../core/places.ts';
import { BINDER_COLORS, useDB } from '../ui/app-context.ts';
import { readDest } from '../ui/add.tsx';
import { BinderSelect, FINISH_NAME } from '../ui/cards-ui.tsx';
import { Button, Field, Header, plural, say, Segmented, Select } from '../ui/parts.tsx';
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
  const has = data.entries.length + data.binders.length + data.decks.length + data.goals.length + data.searches.length > 0;
  const [mode, setMode] = useState<'missing' | 'replace'>('missing');
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState('');
  const [both, setBoth] = useState<boolean>();
  const [live, setLive] = useState(false);
  const db = useDB();
  const plan = useMemo(() => (mode === 'replace' ? planReplace(data, b) : planMissing(data, b, newId, both, { live, db })), [mode, data, b, both, live, db]);
  const goals = plan.put.filter((x): x is Goal => x.kind === 'goal' && !data.goals.some((g) => g.id === x.id));
  const unsure = plan.unsure.length + plan.unsureDecks.length > 0, undecided = unsure && both === undefined;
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
      {plan.kept > 0 && <p className="hint">{plural(plan.kept, 'stack')} {plan.kept === 1 ? 'has' : 'have'} different details now than in the backup, such as condition, binder or pocket. {plan.kept === 1 ? 'It stays' : 'They stay'} as {plan.kept === 1 ? 'it is' : 'they are'} now.</p>}
      {plan.lostDecks.length > 0 && <p className="problem">These decks will be removed: {plan.lostDecks.join(', ')}.</p>}
      {plan.newDecks.length > 0 && <p className="hint">Decks to bring back: {plan.newDecks.join(', ')}.</p>}
      {plan.lostGoals.length > 0 && <p className="problem">These goals will be removed: {plan.lostGoals.join(', ')}.</p>}
      {goals.length > 0 && <div className="hint"><p>Goals to bring back:</p><ul>{goals.slice(0, 100).map((g) => {
        const twin = data.goals.find((x) => nameKey(x) === nameKey(g));
        return <li key={g.id}><b>{g.name}</b>: {goalRule(db, g)}{twin && mode === 'missing' && <> You also have one called {twin.name} that counts differently, and it stays: {goalRule(db, twin)}</>}</li>;
      })}</ul></div>}
      {plan.lostSearches.length > 0 && <p className="problem">These saved searches will be removed: {plan.lostSearches.join(', ')}.</p>}
      {plan.newSearches.length > 0 && <p className="hint">Saved searches to bring back: {plan.newSearches.join(', ')}.</p>}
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
  const good = skipChanged ? found.filter((r) => !odd(r)) : found;
  /** Rows that don't quite match what the file says need a decision before anything is added. */
  const unsure = changed.length > 0 && skipChanged === undefined;
  const lost = result?.rows.filter((r) => !r.print) ?? [];
  const guessed = good.filter((r) => r.match === 'guess');
  const copies = good.reduce((n, r) => n + r.qty, 0);
  const have = data.entries.reduce((n, e) => n + e.qty, 0);
  /** Where each binder in the file will end up here, decided once and shown before anything is added. */
  const route = useMemo(() => routes(good, data.binders), [result, skipChanged, data.binders]);
  const named = [...route.values()], to = (r: ImportResult['rows'][number]) => (r.binder ? route.get(routeKey(r)) : undefined);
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
  }, [result, skipChanged, useFileBinders, mode, data.binders, data.entries]);

  const change = (t: string) => {
    setText(t); setBad(''); setSeen(undefined); setSkipChanged(undefined); setShare(undefined); setSplit(undefined);
    if (t.trim()) void fingerprint(t).then((key) => setSeen({ key, when: recent()[key] }));
  };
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
  const undecided = gone || unsure || (placing.full.length > 0 && share === undefined);
  const toCollection = () => {
    const ids = new Map(named.flatMap((n) => (n.to ? [[n.key, n.to.id] as const] : [])));
    const fresh: Binder[] = [];
    if (useFileBinders) for (const { key, name: n } of named) if (!ids.has(key)) {
      const b: Binder = { id: newId(), kind: 'binder', name: n.slice(0, 60), color: BINDER_COLORS[(data.binders.length + fresh.length) % BINDER_COLORS.length][0], order: data.binders.length + fresh.length, added: Date.now(),
        ...layoutFor(good.flatMap((r) => (r.binder && routeKey(r) === key && r.place ? [r.place] : [])), good.find((r) => r.binder && routeKey(r) === key && r.layout)?.layout) };
      fresh.push(b); ids.set(key, b.id);
    }
    const undoBinders = because('import', () => save(fresh)), made = new Map(fresh.map((b) => [b.id, b]));
    const placeOf = (r: ImportResult['rows'][number], id: string | undefined) => (r.place && id && !placing.drop.has(r) && !(placing.taken.has(r) && !share) && !(made.get(id) && wrongPlace(made.get(id)!, r.place)) ? { place: r.place } : {});
    const undo = because('import', () => addEntries(good.map((r): NewEntry => { const id = useFileBinders && r.binder ? ids.get(routeKey(r)) : undefined; return {
      ...refOf(r.print!), qty: r.qty, finish: r.finish, condition: r.condition, lang: r.lang,
      binder: id ?? binder, ...placeOf(r, id), ...(r.note ? { note: r.note.slice(0, 200) } : {}),
    }; })));
    void finish(() => { undo(); undoBinders(); }, '', `Imported ${plural(copies, 'card')}`);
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
        <input ref={file} type="file" accept=".csv,.txt,.tsv,.json,.dek,text/csv,text/plain,application/json" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { change(await f.text()); setFileName(f.name); setDeckName(f.name.replace(/\.\w+$/, '')); } }} />
        <Button icon="upload" wide onClick={() => file.current!.click()}>Choose a file</Button>
        {fileName ? <p className="picked-file"><b>{fileName}</b><Button kind="quiet" onClick={() => { setFileName(''); change(''); }}>Clear</Button></p> : <Field label="Or paste a list" hint={text ? undefined : 'One card per line, such as 4 Lightning Bolt (2XM) 129'}>
          {(id) => <textarea id={id} rows={text ? 5 : 8} value={text} onChange={(e) => change(e.target.value)} spellCheck={false} autoCapitalize="none" />}
        </Field>}

        {damaged && <p className="problem" role="alert">{damaged}</p>}
        {restored && <RestorePanel backup={restored} onDone={() => go('', { replace: true })} />}
        {result && (
          <section className="panel">
            <h2>{copies ? `Found ${plural(copies, 'card')}` : 'No cards found'}</h2>
            <p className="hint">{copies ? `Read as a ${result.format}${result.format === 'card list' || result.format === 'spreadsheet' ? '' : ' export'}.${mode === 'collection' ? ` Your collection will go from ${have.toLocaleString()} to ${(have + copies).toLocaleString()} cards.` : ''}` : 'Check that each line has a card name, or that the file has a column called Name.'}</p>
            {mode === 'collection' && seen?.when && copies > 0 && <p className="problem" role="alert">You already imported this same list on {new Date(seen.when).toLocaleDateString()}. Importing it again adds every card a second time.</p>}
            {result.badQty.length > 0 && <details open><summary>{plural(result.badQty.length, 'line')} {result.badQty.length === 1 ? 'has' : 'have'} no usable quantity and will be skipped</summary><ul>{result.badQty.slice(0, 200).map((r) => <li key={r.line}>Line {r.line}: {r.raw}, quantity “{r.qty}”</li>)}</ul></details>}
            {result.aside.length > 0 && <details><summary>{plural(result.aside.length, 'line')} {result.aside.length === 1 ? 'isn’t a card' : 'aren’t cards'} and will be skipped</summary><ul>{result.aside.slice(0, 200).map((r) => <li key={r.line}>Line {r.line}: {r.raw} <small>({r.why})</small></li>)}</ul></details>}
            {lost.length > 0 && <details open><summary>{plural(lost.length, 'line')} didn’t match a card and will be skipped</summary><ul>{lost.slice(0, 200).map((r) => <li key={r.line}>Line {r.line}: {r.raw}{r.hint && <small> Did you mean {r.hint}?</small>}</li>)}</ul></details>}
            {changed.length > 0 && (
              <div className="filter-group"><details open><summary>{plural(changed.length, 'line')} {changed.length === 1 ? 'doesn’t' : 'don’t'} quite match. Choose what to do.</summary><ul>{changed.slice(0, 200).map((r) => <li key={`${r.line}-${r.said}`}>Line {r.line}: {r.said}<br />Read as: {r.qty} {r.print!.card.name}, {r.print!.set.name} #{r.print!.number}, {FINISH_NAME[r.finish].toLowerCase()}, {LANGS[r.lang] ?? r.lang}<br /><small>{r.changed![0].toUpperCase() + r.changed!.slice(1)}.</small></li>)}</ul></details>
                <div className="action-row" role="group" aria-label="Lines that don’t quite match"><button type="button" className="chip" aria-pressed={skipChanged === false} onClick={() => setSkipChanged(false)}>Add them as shown</button><button type="button" className="chip" aria-pressed={skipChanged === true} onClick={() => setSkipChanged(true)}>Leave them out</button></div>
              </div>
            )}
            {guessed.length > 0 && <details><summary>{plural(guessed.length, 'line')} didn’t say which printing</summary><p className="hint">{mode === 'deck' ? 'These will use the usual printing.' : 'These get the newest regular printing. You can change it later.'}</p><ul>{guessed.slice(0, 100).map((r) => <li key={`${r.line}-${r.finish}`}>{r.print!.card.name}, {r.print!.set.name}</li>)}</ul></details>}
            {bad && <p className="problem" role="alert">{bad}</p>}
            {copies > 0 && mode === 'collection' && (
              <>
                {named.length > 0 && <label className="check"><input type="checkbox" checked={useFileBinders} onChange={(e) => setUseFileBinders(e.target.checked)} /><span>Use the {plural(named.length, 'binder')} named in the file</span></label>}
                {useFileBinders && named.length > 0 && <details open={named.some((n) => n.unclear)}><summary>Where the cards will go</summary><ul className="routes">{named.slice(0, 100).map((n) => { const k = good.reduce((m, r) => (to(r) === n ? m + r.qty : m), 0); return <li key={n.key}><b>{n.name}</b>: {plural(k, 'card')}, {n.to ? `into your binder ${binderLabel(n.to, data.binders)}` : 'into a new binder'}{n.unclear && <small className="check-me"> You have more than one binder with this name, and the file doesn’t say which, so these get their own.</small>}</li>; })}</ul></details>}
                {placing.wrong.length > 0 && <details open><summary>{plural(placing.wrong.length, 'location')} {placing.wrong.length === 1 ? 'doesn’t' : 'don’t'} fit the binder here. Those cards go in without one.</summary><ul>{placing.wrong.slice(0, 100).map((x, i) => <li key={i}>{x}</li>)}</ul></details>}
                {placing.full.length > 0 && <div className="filter-group"><details open><summary>{plural(placing.full.length, 'pocket')} in the file already {placing.full.length === 1 ? 'holds' : 'hold'} another card. Choose what to do.</summary><ul>{placing.full.slice(0, 100).map((x, i) => <li key={i}>{x}</li>)}</ul></details>
                  <div className="action-row" role="group" aria-label="Pockets that already hold a card"><button type="button" className="chip" aria-pressed={share === true} onClick={() => setShare(true)}>Share those pockets</button><button type="button" className="chip" aria-pressed={share === false} onClick={() => setShare(false)}>Leave the location off</button></div></div>}
                {gone && <div className="notice" role="alert"><p>The binder you chose has been deleted. Choose where these cards go.</p><Button onClick={() => setBinder(null)}>No binder</Button></div>}
                {(!gone || data.binders.length > 0) && <BinderSelect value={binder} onChange={setBinder} />}
                <Button kind="main" wide disabled={busy || undecided} onClick={toCollection}>{seen?.when ? `Import ${plural(copies, 'card')} again` : `Import ${plural(copies, 'card')}`}</Button>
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
