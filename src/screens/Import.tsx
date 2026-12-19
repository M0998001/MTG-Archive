import { useMemo, useRef, useState } from 'react';
import { readBackup, type Backup } from '../core/exporters.ts';
import { importAny, type ImportResult } from '../core/importers.ts';
import { addEntries, newId, save, useData, type NewEntry } from '../store/store.ts';
import type { Binder, DeckCard, Item } from '../store/types.ts';
import { BINDER_COLORS, useDB } from '../ui/app-context.ts';
import { BinderSelect } from '../ui/cards-ui.tsx';
import { Button, Field, Header, plural, say, Segmented } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';

/** A backup file is only trusted as far as its shape checks out. */
function cleanBackup(b: Backup): Item[] {
  const ok = (x: any) => x && typeof x.id === 'string' && /^[0-9a-f-]{36}$/i.test(x.id);
  return [
    ...b.binders.filter((x) => ok(x) && x.kind === 'binder' && typeof x.name === 'string'),
    ...b.entries.filter((x) => ok(x) && x.kind === 'entry' && typeof x.print === 'string' && typeof x.oid === 'string' && Number.isInteger(x.qty) && x.qty > 0),
    ...b.decks.filter((x) => ok(x) && x.kind === 'deck' && typeof x.name === 'string' && Array.isArray(x.cards) && x.cards.every((c: any) => typeof c?.oid === 'string' && Number.isInteger(c.qty))),
  ];
}

export function Import({ mode: first }: { mode?: string }) {
  const db = useDB();
  const data = useData();
  const [mode, setMode] = useState<'collection' | 'deck'>(first === 'deck' ? 'deck' : 'collection');
  const [text, setText] = useState('');
  const [binder, setBinder] = useState<string | null>(null);
  const [useFileBinders, setUseFileBinders] = useState(true);
  const [deckName, setDeckName] = useState('');
  const [fileName, setFileName] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const restored = useMemo(() => (text ? readBackup(text) : null), [text]);
  const result: ImportResult | null = useMemo(() => (text.trim() && !restored ? importAny(db, text) : null), [text, restored, db]);
  const good = result?.rows.filter((r) => r.print) ?? [];
  const bad = result?.rows.filter((r) => !r.print) ?? [];
  const guessed = good.filter((r) => r.match === 'guess');
  const copies = good.reduce((n, r) => n + r.qty, 0);
  const named = [...new Set(good.map((r) => r.binder).filter((b): b is string => !!b))];

  const toCollection = () => {
    const ids = new Map(data.binders.map((b) => [b.name.toLowerCase(), b.id]));
    const fresh: Binder[] = [];
    if (useFileBinders) for (const n of named) if (!ids.has(n.toLowerCase())) {
      const b: Binder = { id: newId(), kind: 'binder', name: n.slice(0, 60), color: BINDER_COLORS[(data.binders.length + fresh.length) % BINDER_COLORS.length][0], order: data.binders.length + fresh.length, added: Date.now() };
      fresh.push(b); ids.set(n.toLowerCase(), b.id);
    }
    const undoBinders = save(fresh);
    const undo = addEntries(good.map((r): NewEntry => ({
      print: r.print!.id, oid: r.print!.card.oid, qty: r.qty, finish: r.finish, condition: r.condition, lang: r.lang,
      binder: (useFileBinders && r.binder ? ids.get(r.binder.toLowerCase()) : undefined) ?? binder, ...(r.note ? { note: r.note.slice(0, 200) } : {}),
    })));
    go('', { replace: true });
    say(`Imported ${plural(copies, 'card')}`, 'Undo', () => { undo(); undoBinders(); });
  };
  const toDeck = () => {
    const cards: DeckCard[] = [];
    for (const r of good) {
      const board = r.board ?? 'main', oid = r.print!.card.oid;
      const old = cards.find((c) => c.oid === oid && c.board === board);
      if (old) old.qty += r.qty; else cards.push({ oid, board, qty: r.qty, ...(r.match === 'exact' ? { print: r.print!.id } : {}) });
    }
    const size = cards.filter((c) => c.board !== 'maybe' && c.board !== 'side').reduce((n, c) => n + c.qty, 0);
    const id = newId();
    const undo = save([{ id, kind: 'deck', name: deckName.trim() || result?.deckName || 'Imported deck', format: cards.some((c) => c.board === 'command') || size >= 95 ? 'commander' : 'casual', cards, added: Date.now(), edited: Date.now() }]);
    go(`deck/${id}`, { replace: true });
    say(`Imported ${plural(copies, 'card')}`, 'Undo', undo);
  };

  return (
    <>
      <Header title="Import" backTo="" />
      <main>
        <Segmented label="Import into" value={mode} onChange={setMode} options={[['collection', 'Into collection'], ['deck', 'As a deck']]} />
        <p>Choose a file exported from ManaBox, Moxfield, Archidekt, Deckbox, Dragon Shield or TCGplayer, a backup from this app, or paste a list.</p>
        <input ref={file} type="file" accept=".csv,.txt,.tsv,.json,.dek,text/csv,text/plain,application/json" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setText(await f.text()); setFileName(f.name); setDeckName(f.name.replace(/\.\w+$/, '')); } e.target.value = ''; }} />
        <Button icon="upload" wide onClick={() => file.current!.click()}>Choose a file</Button>
        {fileName ? <p className="picked-file"><b>{fileName}</b><Button kind="quiet" onClick={() => { setFileName(''); setText(''); }}>Clear</Button></p> : <Field label="Or paste a list" hint={text ? undefined : 'One card per line, such as 4 Lightning Bolt (2XM) 129'}>
          {(id) => <textarea id={id} rows={text ? 5 : 8} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} autoCapitalize="none" />}
        </Field>}

        {restored && (
          <section className="panel">
            <h2>Backup from {restored.made?.slice(0, 10)}</h2>
            <p>{plural(restored.entries.length, 'stack')} of cards, {plural(restored.binders.length, 'binder')} and {plural(restored.decks.length, 'deck')}. Restoring brings these back as they were in the backup. Anything you added since then stays.</p>
            <Button kind="main" wide onClick={() => { const undo = save(cleanBackup(restored)); go('', { replace: true }); say('Backup restored', 'Undo', undo); }}>Restore backup</Button>
          </section>
        )}
        {result && (
          <section className="panel">
            <h2>{copies ? `Found ${plural(copies, 'card')}` : 'No cards found'}</h2>
            <p className="hint">{copies ? `Read as a ${result.format}${result.format === 'card list' || result.format === 'spreadsheet' ? '' : ' export'}.` : 'Check that each line has a card name, or that the file has a column called Name.'}</p>
            {guessed.length > 0 && <details><summary>{plural(guessed.length, 'line')} didn’t say which printing</summary><p className="hint">{mode === 'deck' ? 'These will use the usual printing.' : 'These get the newest regular printing. You can change it later.'}</p><ul>{guessed.slice(0, 100).map((r) => <li key={`${r.line}-${r.finish}`}>{r.print!.card.name}, {r.print!.set.name}</li>)}</ul></details>}
            {bad.length > 0 && <details open><summary>{plural(bad.length, 'line')} didn’t match a card and will be skipped</summary><ul>{bad.slice(0, 200).map((r) => <li key={r.line}>Line {r.line}: {r.raw}{r.hint && <small> Did you mean {r.hint}?</small>}</li>)}</ul></details>}
            {copies > 0 && mode === 'collection' && (
              <>
                {named.length > 0 && <label className="check"><input type="checkbox" checked={useFileBinders} onChange={(e) => setUseFileBinders(e.target.checked)} /><span>Use the {plural(named.length, 'binder')} named in the file</span></label>}
                <BinderSelect value={binder} onChange={setBinder} />
                <Button kind="main" wide onClick={toCollection}>Import {plural(copies, 'card')}</Button>
              </>
            )}
            {copies > 0 && mode === 'deck' && (
              <>
                <Field label="Deck name">{(id) => <input id={id} value={deckName} placeholder={result.deckName ?? 'Imported deck'} onChange={(e) => setDeckName(e.target.value)} />}</Field>
                <Button kind="main" wide onClick={toDeck}>Create deck with {plural(copies, 'card')}</Button>
              </>
            )}
          </section>
        )}
      </main>
    </>
  );
}
