// Pieces that show cards in lists and let the user add or edit copies.
import { useMemo, useState, type ReactNode } from 'react';
import { FINISH_BIT, FINISHES, frontType, type Card, type Finish, type Printing } from '../core/cards.ts';
import type { Row } from '../core/query.ts';
import { realFinish } from '../core/importers.ts';
import { printOf, refOf } from '../core/resolve.ts';
import { addDeckCard, addEntries, getData, newId, save, updateEntries, useData, editDeck } from '../store/store.ts';
import { CONDITION_NAME, CONDITIONS, LANGS, type Binder, type Board, type Condition, type Entry } from '../store/types.ts';
import { canBeCommander, ruleFor, formatName } from '../core/formats.ts';
import { BINDER_COLORS, NO_BINDER, useDB } from './app-context.ts';
import { POCKETS, pocketsOf } from '../core/places.ts';
import { ART, coverOf, CoverPicker } from './shelf.tsx';
import { Button, CardImage, cx, Field, Mana, MenuItem, plural, say, Segmented, Select, SetIcon, Sheet, Stepper, usePref } from './parts.tsx';
import { Icon } from './icons.tsx';

export const FINISH_NAME: Record<Finish, string> = { nonfoil: 'Nonfoil', foil: 'Foil', etched: 'Etched foil' };
export type Layout = 'grid' | 'list';

export function PrintLine({ print }: { print: Printing }) {
  return <span className="print-line"><SetIcon set={print.set} rarity={print.rarity} /><span>{print.set.name} #{print.number}</span></span>;
}

export function CardRow({ card, print, onClick, sub, end, selected }: { card: Card; print: Printing; onClick: () => void; sub?: ReactNode; end?: ReactNode; selected?: boolean }) {
  return (
    <div className={cx('row', selected && 'row-on')}>
      <button type="button" className="row-main" onClick={onClick} aria-pressed={selected}>
        <CardImage print={print} size="small" />
        <span className="row-text">
          <span className="row-name"><b>{card.name}</b><Mana cost={card.mana} /></span>
          <span className="row-sub">{sub ?? <PrintLine print={print} />}</span>
        </span>
      </button>
      {end && <div className="row-end">{end}</div>}
    </div>
  );
}

export function entryLine(e: Entry): string {
  return [e.finish !== 'nonfoil' && FINISH_NAME[e.finish], e.condition !== 'NM' && CONDITION_NAME[e.condition], e.lang !== 'en' && (LANGS[e.lang] ?? e.lang)].filter(Boolean).join(', ');
}

export function CardTile({ row, onClick, count, selected, showSet }: { row: Row; onClick: () => void; count?: number; selected?: boolean; /** Tell printings of the same card apart. */ showSet?: boolean }) {
  return (
    <button type="button" className={cx('tile', selected && 'tile-on')} onClick={onClick} aria-pressed={selected} aria-label={`${row.card.name}${showSet || row.entry ? `, ${row.print.set.name} ${row.print.number}` : ''}${count ? `, ${plural(count, 'copy', 'copies')}` : ''}`}>
      <CardImage print={row.print} size="normal" />
      <span className="tile-cap">
        {count ? <b>{count}×</b> : null}
        <span>{row.entry && row.entry.finish !== 'nonfoil' ? FINISH_NAME[row.entry.finish] : showSet ? `${row.print.set.code.toUpperCase()} #${row.print.number}` : row.card.name}</span>
      </span>
    </button>
  );
}

// Where copies go --------------------------------------------------------------------------------------------

export function BinderSelect({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const { binders } = useData();
  return <Select label="Binder" value={value ?? ''} onChange={(v) => onChange(v || null)} options={[['', NO_BINDER], ...binders.map((b) => [b.id, b.name] as const)]} />;
}

export interface CopyDetails { finish: Finish; condition: Condition; lang: string; binder: string | null }
export function CopyFields({ value, onChange, print }: { value: CopyDetails; onChange: (v: CopyDetails) => void; print?: Printing }) {
  const finishes = print ? FINISHES.filter((f) => print.finishes & FINISH_BIT[f]) : FINISHES;
  return (
    <div className="fields-2">
      <Select label="Finish" value={value.finish} onChange={(finish) => onChange({ ...value, finish })} options={finishes.map((f) => [f, FINISH_NAME[f]])} />
      <Select label="Condition" value={value.condition} onChange={(condition) => onChange({ ...value, condition })} options={CONDITIONS.map((c) => [c, CONDITION_NAME[c]])} />
      <Select label="Language" value={value.lang} onChange={(lang) => onChange({ ...value, lang })} options={Object.entries(LANGS)} />
      <BinderSelect value={value.binder} onChange={(binder) => onChange({ ...value, binder })} />
    </div>
  );
}

export function PrintPicker({ card, value, onPick }: { card: Card; value?: number; onPick: (p: Printing) => void }) {
  const db = useDB();
  const { ownedPrints } = useData();
  const [filter, setFilter] = useState('');
  const all = useMemo(() => card.prints.map((i) => db.printing(i)), [card, db]);
  const q = filter.trim().toLowerCase();
  const list = q ? all.filter((p) => p.set.name.toLowerCase().includes(q) || p.set.code === q || p.number === q) : all;
  return (
    <div className="print-picker">
      {all.length > 12 && <input type="search" placeholder="Set name, code or number" aria-label="Filter printings" value={filter} onChange={(e) => setFilter(e.target.value)} />}
      <div className="print-scroll">
        {list.slice(0, 150).map((p) => (
          <button type="button" key={p.index} className={cx('print-opt', p.index === value && 'on')} aria-pressed={p.index === value} onClick={() => onPick(p)}>
            <CardImage print={p} size="small" />
            <span>{p.set.code.toUpperCase()} #{p.number}</span>
            <small>{p.released.slice(0, 4)}{ownedPrints.get(p.id) ? `, own ${ownedPrints.get(p.id)}` : ''}</small>
          </button>
        ))}
        {!list.length && <p className="hint">No printing matches that.</p>}
      </div>
    </div>
  );
}

export function AddSheet({ print: first, onClose, binder = null }: { print: Printing; onClose: () => void; binder?: string | null }) {
  const [print, setPrint] = useState(first);
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  const [lastBinder, setLastBinder] = usePref<string>('last-binder', '');
  const [d, setD] = useState<CopyDetails>(() => ({
    finish: realFinish(first, 'nonfoil'), condition: 'NM', lang: first.lang,
    binder: binder ?? (getData().binders.some((b) => b.id === lastBinder) ? lastBinder : null),
  }));
  const add = () => {
    const undo = addEntries([{ ...refOf(print), qty, ...d, ...(note.trim() ? { note: note.trim() } : {}) }]);
    setLastBinder(d.binder ?? '');
    say(`Added ${qty} ${print.card.name.split(' // ')[0]}`, 'Undo', undo);
    onClose();
  };
  return (
    <Sheet title="Add to collection" onClose={onClose} footer={<><Stepper label="Copies" value={qty} min={1} onChange={setQty} /><Button kind="main" wide onClick={add}>Add {plural(qty, 'copy', 'copies')}</Button></>}>
      <p className="sheet-lead"><b>{print.card.name}</b><PrintLine print={print} /></p>
      {print.card.prints.length > 1 && <PrintPicker card={print.card} value={print.index} onPick={(p) => { setPrint(p); setD({ ...d, finish: realFinish(p, d.finish), lang: p.lang !== 'en' ? p.lang : d.lang }); }} />}
      <CopyFields value={d} onChange={setD} print={print} />
      <Field label="Note">{(id) => <input id={id} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Signed, trade, from Grandpa" />}</Field>
    </Sheet>
  );
}

export function EditEntrySheet({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const db = useDB();
  const [print, setPrint] = useState(() => printOf(db, entry));
  const known = print?.card ?? db.card(entry.oid);
  const [qty, setQty] = useState(entry.qty);
  const [note, setNote] = useState(entry.note ?? '');
  const [d, setD] = useState<CopyDetails>({ finish: entry.finish, condition: entry.condition, lang: entry.lang, binder: entry.binder });
  const commit = (n: number) => {
    const { note: _old, place, ...rest } = entry;
    const undo = updateEntries([{ ...rest, ...d, qty: n, ...(place && d.binder === entry.binder ? { place } : {}), ...(print ? refOf(print) : {}), ...(note.trim() ? { note: note.trim() } : {}) }]);
    say(n ? 'Saved' : 'Removed from your collection', 'Undo', undo);
    onClose();
  };
  return (
    <Sheet title="Edit copies" onClose={onClose} footer={<><Button kind="danger" icon="trash" onClick={() => commit(0)}>Remove</Button><Button kind="main" wide onClick={() => commit(qty)}>Save</Button></>}>
      <div className="sheet-lead split"><span><b>{known?.name ?? entry.name ?? 'Unknown card'}</b>{print ? <PrintLine print={print} /> : <span className="check-me">{known ? 'Choose which printing this is' : 'This card isn’t in the database any more'}</span>}</span><Stepper label="Copies" value={qty} min={1} onChange={setQty} /></div>
      {known && (!print || known.prints.length > 1) && <PrintPicker card={known} value={print?.index} onPick={(p) => { setPrint(p); setD({ ...d, finish: realFinish(p, d.finish) }); }} />}
      <CopyFields value={d} onChange={setD} print={print} />
      <Field label="Note">{(id) => <input id={id} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />}</Field>
    </Sheet>
  );
}

export function AddToDeckSheet({ print, onClose, onNew }: { print: Printing; onClose: () => void; onNew: () => void }) {
  const { decks } = useData();
  const card = print.card;
  const [qty, setQty] = useState(1);
  const [board, setBoard] = useState<Board>('main');
  return (
    <Sheet title="Add to a deck" onClose={onClose}>
      <div className="sheet-lead split"><b>{card.name}</b><Stepper label="Copies" value={qty} min={1} onChange={setQty} /></div>
      <Select label="Place in" value={board} onChange={setBoard} options={[['main', 'Main deck'], ['side', 'Sideboard'], ['maybe', 'Maybeboard'], ...(canBeCommander(card, 'commander') ? [['command', 'Command zone'] as const] : [])]} />
      {decks.map((d) => {
        const have = d.cards.filter((c) => c.oid === card.oid).reduce((n, c) => n + c.qty, 0);
        return (
          <MenuItem key={d.id} icon="decks" detail={`${formatName(d.format)}${have ? `, has ${have}` : ''}`} onClick={() => {
            const undo = editDeck(d.id, (x) => ({ ...x, cards: addDeckCard(x.cards, { oid: card.oid, name: card.name, board, qty, print: print.id }) }));
            say(`Added to ${d.name}`, 'Undo', undo);
            onClose();
          }}>{d.name}</MenuItem>
        );
      })}
      <MenuItem icon="plus" onClick={() => { onClose(); onNew(); }}>New deck with this card</MenuItem>
    </Sheet>
  );
}

export function BinderSheet({ id, onClose }: { id?: string; onClose: (newId?: string) => void }) {
  const { binders } = useData();
  const old = binders.find((b) => b.id === id);
  const [name, setName] = useState(old?.name ?? '');
  const [color, setColor] = useState(old?.color ?? BINDER_COLORS[binders.length % BINDER_COLORS.length][0]);
  const [cover, setCover] = useState(() => (old ? coverOf(old, binders) : ART[binders.length % ART.length][0]));
  const [label, setLabel] = useState(old?.label ?? '');
  const [box, setBox] = useState(!!old?.box);
  const [pockets, setPockets] = useState(pocketsOf(old));
  const submit = () => {
    if (!name.trim()) return;
    const { label: _l, box: _b, pockets: _p, ...rest } = old ?? {} as Partial<Binder>;
    const more = { cover, ...(label.trim() ? { label: label.trim() } : {}), ...(box ? { box } : {}), ...(!box && pockets !== 9 ? { pockets } : {}) };
    const b: Binder = old ? { ...(rest as Binder), name: name.trim(), color, ...more } : { id: newId(), kind: 'binder' as const, name: name.trim(), color, ...more, order: binders.length, added: Date.now() };
    save([b]);
    say(old ? 'Binder saved' : `Created ${b.name}`);
    onClose(b.id);
  };
  return (
    <Sheet title={old ? 'Edit binder' : 'New binder'} onClose={() => onClose()} footer={<Button kind="main" wide disabled={!name.trim()} onClick={submit}>{old ? 'Save binder' : 'Create binder'}</Button>}>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Field label="Name">{(fid) => <input id={fid} value={name} maxLength={60} autoFocus onChange={(e) => setName(e.target.value)} placeholder="Trades, Rares, Green" />}</Field>
      </form>
      <CoverPicker value={cover} color={color} binder={id} onChange={setCover} />
      <Field label="Label" hint="Shows above the name. Leave it empty to number the binder.">{(fid) => <input id={fid} value={label} maxLength={20} placeholder="Trade" onChange={(e) => setLabel(e.target.value)} />}</Field>
      <div className="filter-group"><h3>How cards are kept in it</h3>
        <Segmented label="Kind" value={box ? 'box' : 'pages'} onChange={(v) => setBox(v === 'box')} options={[['pages', 'Pages with pockets'], ['box', 'Box with dividers']]} />
        {!box && <Segmented label="Pockets on a page" value={String(pockets)} onChange={(v) => setPockets(+v as 4 | 9 | 12)} options={POCKETS.map((n) => [String(n), `${n} pockets`])} />}
      </div>
      <h3>{cover === 'color' ? 'Color' : 'Color in the compact view'}</h3>
      <div className="swatches" role="group" aria-label="Color">
        {BINDER_COLORS.map(([c, n]) => <button type="button" key={c} style={{ background: c }} aria-label={n} aria-pressed={c === color} onClick={() => setColor(c)}>{c === color && <Icon name="check" size={20} />}</button>)}
      </div>
    </Sheet>
  );
}

export const typeLine = (c: Card) => frontType(c).replace(/^Legendary /, '');
export const needsCommander = (format: string) => !!ruleFor(format).command;
