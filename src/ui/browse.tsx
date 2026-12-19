// The search bar, filter sheet and result list, shared by Search, the collection, binders and shared collections.
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { COLOR_NAME, RARITIES } from '../core/cards.ts';
import { closestFirst, comparator, compileQuery, filterParts, filtersToQuery, NO_FILTERS, searchCards, SORTS, TRAITS, type Filters, type QueryEnv, type Row, type SortKey } from '../core/query.ts';
import { printingsCsv, printingsText } from '../core/exporters.ts';
import { whereText } from '../core/places.ts';
import { nameIndex } from '../core/names.ts';
import { printOf } from '../core/resolve.ts';
import { formatName } from '../core/formats.ts';
import { CONDITION_NAME, CONDITIONS, LANGS, type Condition, type Entry } from '../store/types.ts';
import { useDB } from './app-context.ts';
import { Button, Chip, copyText, Empty, Field, giveFile, IconButton, MenuItem, plural, remScale, Segmented, Select, Sheet, useDebounced, useKept, usePref, Virtual } from './parts.tsx';
import { CardRow, CardTile, entryLine, FINISH_NAME, PrintLine, type Layout } from './cards-ui.tsx';
import { Icon } from './icons.tsx';

const TYPE_CHOICES = ['Creature', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Planeswalker', 'Land', 'Battle'];
const toggle = <T,>(l: T[], v: T) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);

function NumberRange({ label, a, b, onChange }: { label: string; a: string; b: string; onChange: (a: string, b: string) => void }) {
  return (
    <fieldset className="range"><legend>{label}</legend>
      <input inputMode="numeric" aria-label={`${label}, at least`} placeholder="Min" value={a} onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''), b)} />
      <span>to</span>
      <input inputMode="numeric" aria-label={`${label}, at most`} placeholder="Max" value={b} onChange={(e) => onChange(a, e.target.value.replace(/[^\d.]/g, ''))} />
    </fieldset>
  );
}

export function SetPicker({ value, onChange, label = 'Set' }: { value: string[]; onChange: (v: string[]) => void; label?: string }) {
  const db = useDB();
  const [q, setQ] = useState('');
  const t = q.trim().toLowerCase();
  const found = t ? db.sets.filter((s) => s.name.toLowerCase().includes(t) || s.code === t).sort((a, b) => +(b.code === t) - +(a.code === t)).slice(0, 12) : [];
  return (
    <div className="filter-group">
      <Field label={label}>{(id) => <input id={id} type="search" autoComplete="off" value={q} placeholder="Set name or code" onChange={(e) => setQ(e.target.value)} />}</Field>
      <div className="chips">
        {value.map((c) => <Chip key={c} on onClick={() => onChange(value.filter((x) => x !== c))}>{db.set(c)?.name ?? c}</Chip>)}
        {found.filter((s) => !value.includes(s.code)).map((s) => <Chip key={s.code} onClick={() => { onChange([...value, s.code]); setQ(''); }}>{s.name} ({s.code.toUpperCase()})</Chip>)}
      </div>
    </div>
  );
}

function KeywordPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const db = useDB();
  const [q, setQ] = useState('');
  const t = q.trim().toLowerCase();
  const list = t ? db.keywords.filter((k) => k.toLowerCase().startsWith(t)).sort().slice(0, 12) : ['Flying', 'Trample', 'Haste', 'Deathtouch', 'Lifelink', 'Vigilance', 'Flash', 'Ward'];
  return (
    <div className="filter-group">
      <Field label="Keyword ability">{(id) => <input id={id} type="search" autoComplete="off" autoCapitalize="none" value={q} placeholder="Such as flying or cascade" onChange={(e) => setQ(e.target.value)} />}</Field>
      <div className="chips">{[...new Set([...value, ...list])].map((k) => <Chip key={k} on={value.includes(k)} onClick={() => { onChange(toggle(value, k)); setQ(''); }}>{k}</Chip>)}</div>
    </div>
  );
}

function FilterSheet({ value, onChange, onClose, count, mine, perPrint }: { perPrint: boolean; value: Filters; onChange: (f: Filters) => void; onClose: () => void; count: number; mine: boolean }) {
  const db = useDB();
  const f = value;
  const up = (p: Partial<Filters>) => onChange({ ...f, ...p });
  const text = filtersToQuery(f);
  return (
    <Sheet title="Filters" onClose={onClose} footer={<><Button onClick={() => onChange(NO_FILTERS)} disabled={!text}>Clear all</Button><Button kind="main" wide onClick={onClose}>Show {plural(count, mine ? 'stack' : 'result')}</Button></>}>
      <div className="filter-group">
        <h3>Color</h3>
        <div className="color-picks">
          {['W', 'U', 'B', 'R', 'G', 'C'].map((c) => <button type="button" key={c} className={`color-pick pip-${c}`} aria-label={COLOR_NAME[c]} aria-pressed={f.colors.includes(c)} onClick={() => up({ colors: toggle(f.colors, c) })}>{c}</button>)}
        </div>
        {f.colors.length > 0 && (
          <div className="fields-2">
            <Select label="Match" value={f.colorMode} onChange={(colorMode) => up({ colorMode })} options={[['any', 'Any of these'], ['all', 'All of these, maybe more'], ['exact', 'Exactly these'], ['within', 'No other colors']]} />
            <Select label="Look at" value={f.colorIn} onChange={(colorIn) => up({ colorIn })} options={[['color', 'Card color'], ['identity', 'Color identity']]} />
          </div>
        )}
      </div>
      <div className="filter-group"><h3>Type</h3>
        <div className="chips">{TYPE_CHOICES.map((t) => <Chip key={t} on={f.types.includes(t.toLowerCase())} onClick={() => up({ types: toggle(f.types, t.toLowerCase()) })}>{t}</Chip>)}</div>
        <Field label="Subtype">{(id) => <input id={id} value={f.subtype} autoCapitalize="none" placeholder="Such as elf, equipment or aura" onChange={(e) => up({ subtype: e.target.value })} />}</Field>
      </div>
      <div className="filter-group">
        <Field label="Rules text contains">{(id) => <input id={id} value={f.text} autoCapitalize="none" placeholder="Such as draw a card" onChange={(e) => up({ text: e.target.value })} />}</Field>
      </div>
      <KeywordPicker value={f.keywords} onChange={(keywords) => up({ keywords })} />
      <div className="filter-group ranges">
        <NumberRange label="Mana value" a={f.mvMin} b={f.mvMax} onChange={(mvMin, mvMax) => up({ mvMin, mvMax })} />
        <NumberRange label="Power" a={f.powMin} b={f.powMax} onChange={(powMin, powMax) => up({ powMin, powMax })} />
        <NumberRange label="Toughness" a={f.touMin} b={f.touMax} onChange={(touMin, touMax) => up({ touMin, touMax })} />
      </div>
      <div className="filter-group"><h3>Rarity</h3>
        <div className="chips">{RARITIES.slice(0, 5).map((r) => <Chip key={r} on={f.rarities.includes(r)} onClick={() => up({ rarities: toggle(f.rarities, r) })}>{r[0].toUpperCase() + r.slice(1)}</Chip>)}</div>
      </div>
      <SetPicker value={f.sets} onChange={(sets) => up({ sets })} />
      <div className="fields-2">
        <Select label="Legal in" value={f.format} onChange={(format) => up({ format })} options={[['', 'Any format'], ...db.formats.map((x) => [x, formatName(x)] as const)]} />
        <Select label="Finish" value={f.finish} onChange={(finish) => up({ finish })} options={[['', 'Any finish'], ...Object.entries(FINISH_NAME)]} />
        {!mine && <Select label="Your copies" value={f.owned} onChange={(owned) => up({ owned })} options={perPrint || f.owned === 'any' || f.owned === 'none'
          ? [['', 'Owned or not'], ['yes', 'This printing, owned'], ['no', 'This printing, not owned'], ['any', 'Any printing, owned'], ['none', 'Any printing, not owned'], ['spare', 'Copies not in a deck']]
          : [['', 'Owned or not'], ['yes', 'Cards I own'], ['no', 'Cards I don’t own'], ['spare', 'Copies not in a deck']]} />}
        <Field label="Artist">{(id) => <input id={id} value={f.artist} onChange={(e) => up({ artist: e.target.value })} />}</Field>
      </div>
      {mine && (
        <>
          <div className="filter-group"><h3>Condition</h3><div className="chips">{CONDITIONS.map((c) => <Chip key={c} on={f.conditions.includes(c)} onClick={() => up({ conditions: toggle(f.conditions, c) })}>{CONDITION_NAME[c]}</Chip>)}</div></div>
          <div className="filter-group"><h3>Language</h3><div className="chips">{Object.entries(LANGS).slice(0, 11).map(([k, n]) => <Chip key={k} on={f.langs.includes(k)} onClick={() => up({ langs: toggle(f.langs, k) })}>{n}</Chip>)}</div></div>
        </>
      )}
      <div className="filter-group"><h3>More</h3>
        <div className="chips">{Object.entries(TRAITS).map(([k, n]) => <Chip key={k} on={f.traits.includes(k)} onClick={() => up({ traits: toggle(f.traits, k) })}>{n}</Chip>)}</div>
      </div>
      {text && <p className="hint">You can also type this as a search: <code>{text}</code></p>}
    </Sheet>
  );
}

function SortSheet({ sort, desc, onSort, layout, onLayout, printings, onPrintings, mine, onClose }: { sort: SortKey; desc: boolean; onSort: (s: SortKey, d: boolean) => void; layout: Layout; onLayout: (l: Layout) => void; printings?: boolean; onPrintings?: (b: boolean) => void; mine: boolean; onClose: () => void }) {
  const keys = (Object.keys(SORTS) as SortKey[]).filter((k) => mine || (k !== 'added' && k !== 'qty'));
  return (
    <Sheet title="Sort and layout" onClose={onClose}>
      <Segmented label="Layout" value={layout} onChange={onLayout} options={[['grid', 'Pictures'], ['list', 'List']]} />
      {onPrintings && <Segmented label="Show" value={printings ? 'p' : 'c'} onChange={(v) => onPrintings(v === 'p')} options={[['c', 'One per card'], ['p', 'Every printing']]} />}
      <div className="filter-group"><h3>Sort by</h3><div className="chips">{keys.map((k) => <Chip key={k} on={k === sort} onClick={() => onSort(k, desc)}>{SORTS[k]}</Chip>)}</div></div>
      <Segmented label="Direction" value={desc ? 'd' : 'a'} onChange={(v) => onSort(sort, v === 'd')} options={[['a', sort === 'popular' ? 'Most played first' : 'Low to high, A to Z'], ['d', sort === 'popular' ? 'Least played first' : 'High to low, Z to A']]} />
    </Sheet>
  );
}

const HELP: [string, string][] = [
  ['t:elf', 'Type line includes “elf”'], ['o:"draw a card"', 'Rules text'], ['c:ug', 'Blue and green, maybe more'], ['c=ug', 'Exactly blue and green'], ['id<=bant', 'Fits a Bant commander deck'],
  ['mv<=3', 'Mana value 3 or less'], ['pow>=4', 'Power 4 or more'], ['kw:flying', 'Has flying'], ['r>=rare', 'Rare or mythic'], ['s:lea', 'In one set, by code or name'], ['f:modern', 'Legal in Modern'],
  ['banned:commander', 'Banned in Commander'], ['a:guay', 'Artist'], ['year<2000', 'Printed before 2000'], ['produces:g', 'Makes green mana'], ['is:owned', 'You own it'], ['is:spare', 'You own copies not used in a deck'],
  ['own>=4', 'You own four or more'], ['s:lea -is:owned unique:prints', 'Printings you’re missing from a set'], ['is:ownedany unique:prints', 'Every printing of cards you own'], ['-t:creature', 'Leave out creatures'], ['t:elf or t:goblin', 'Either one'], ['!"Lightning Bolt"', 'This exact name'],
];

export interface BrowseProps {
  id: string;
  env: QueryEnv;
  /** When given, search these entries instead of every card. */
  entries?: Entry[];
  placeholder: string;
  onOpen: (r: Row) => void;
  empty?: ReactNode;
  selecting?: { ids: Set<string>; toggle: (id: string) => void };
  defaultSort?: SortKey;
  top?: ReactNode;
  readOnly?: boolean;
  onGoal?: (rows: Row[], perPrint: boolean) => void;
}

export function Browse({ id, env, entries, placeholder, onOpen, empty, selecting, defaultSort = 'name', top, readOnly, onGoal }: BrowseProps) {
  const db = env.db;
  const mine = !!entries;
  const [text, setText] = useKept(`${id}-text`, '');
  const [filters, setFilters] = useKept<Filters>(`${id}-filters`, NO_FILTERS);
  const [sort, setSort] = useKept<SortKey>(`${id}-sort`, defaultSort);
  const [desc, setDesc] = useKept(`${id}-desc`, defaultSort === 'added');
  const [printings, setPrintings] = useKept(`${id}-printings`, false);
  const [layout, setLayout] = usePref<Layout>(mine ? 'layout-mine' : 'layout', 'grid');
  const [sheet, setSheet] = useState<'' | 'filter' | 'sort' | 'export'>('');

  const slowText = useDebounced(text, 120);
  const slowFilters = useDeferredValue(filters);
  const parts = filterParts(filters, { set: (c) => db.set(c)?.name ?? c, format: formatName, lang: (l) => LANGS[l] ?? l, condition: (c) => CONDITION_NAME[c as Condition] });
  const query = useMemo(() => compileQuery(`${slowText.trim() ? `(${slowText}) ` : ''}${filtersToQuery(slowFilters)}`, env), [slowText, slowFilters, env]);
  const idle = !mine && query.empty;

  const rows = useMemo(() => {
    if (idle) return [];
    let out: Row[];
    if (entries) {
      out = [];
      for (const e of entries) {
        const print = printOf(db, e) ?? (db.card(e.oid) && db.defaultPrinting(db.card(e.oid)!));
        if (print && query.test(print.card, print, e)) out.push({ card: print.card, print, entry: e });
      }
    } else out = searchCards(query, env, { printings });
    // Sorting typed into the search, such as order:cmc, wins over the buttons.
    const key = query.view.sort ?? sort, down = query.view.desc ?? desc;
    const by = comparator(key, down);
    return out.sort(key === 'name' && !down ? closestFirst(slowText, by) : by);
  }, [slowText, entries, query, env, db, sort, desc, printings, idle]);

  const perPrint = query.view.printings ?? printings;
  const total = mine ? rows.reduce((n, r) => n + r.entry!.qty, 0) : rows.length;
  const near = !rows.length && !idle && slowText.trim() && !/[:<>=]/.test(slowText) ? nameIndex(db).match(slowText, 4).filter((m) => m.score > 0.55) : [];
  const keyOf = (r: Row) => r.entry?.id ?? String(r.print.index);
  const click = (r: Row) => (selecting && r.entry ? selecting.toggle(r.entry.id) : onOpen(r));

  return (
    <>
      <div className="search-bar">
        <label className="search-box">
          <Icon name="search" size={20} />
          <input type="search" enterKeyHint="search" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label={placeholder} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        </label>
        <IconButton icon="filter" label="Filters" badge={parts.length} onClick={() => setSheet('filter')} />
        <IconButton icon="sort" label="Sort and layout" onClick={() => setSheet('sort')} />
      </div>
      {top}
      {parts.length > 0 && (
        <div className="chips active-filters">
          {parts.map((p, i) => <button type="button" key={i} className="chip chip-remove" aria-label={`Remove filter ${p.label}`} onClick={() => setFilters({ ...filters, ...p.clear })}>{p.label}<Icon name="close" size={14} /></button>)}
        </div>
      )}
      {query.problems.map((p) => <p key={p} className="problem">{p}{query.empty ? '' : ' The rest of your search still ran.'}</p>)}
      {idle ? (
        <div className="search-help">
          <p>Search {db.cards.length.toLocaleString()} cards by name, or use these terms. Tap one to try it.</p>
          <dl>{HELP.map(([q, d]) => <div key={q}><dt><button type="button" onClick={() => setText(q)}>{q}</button></dt><dd>{d}</dd></div>)}</dl>
        </div>
      ) : rows.length ? (
        <>
          <p className="count">{mine ? `${plural(total, 'card')}${total !== rows.length ? ` in ${plural(rows.length, 'stack')}` : ''}` : plural(total, perPrint ? 'printing' : 'card')}{!mine && !readOnly && <button type="button" className="link" onClick={() => setSheet('export')}>Export or make a goal</button>}</p>
          {layout === 'grid'
            ? <Virtual key="g" items={rows} keyOf={keyOf} minWidth={150} gap={12} rowHeight={(w) => w * 1.397 + 30 * remScale()} render={(r) => <CardTile row={r} showSet={perPrint} count={r.entry?.qty ?? (perPrint ? env.ownedPrints?.get(r.print.id) : env.owned?.get(r.card.oid))} selected={selecting?.ids.has(r.entry?.id ?? '')} onClick={() => click(r)} />} />
            : <Virtual key="l" items={rows} keyOf={keyOf} rowHeight={76 * remScale()} render={(r) => (
                <CardRow card={r.card} print={r.print} selected={selecting?.ids.has(r.entry?.id ?? '')} onClick={() => click(r)}
                  sub={<>{r.entry && !printOf(db, r.entry) ? <span className="check-me">Printing unknown</span> : <PrintLine print={r.print} />}{(() => { const where = r.entry ? whereText(env.binderName!(r.entry.binder), r.entry.place) : env.placeOf?.(r.card.oid, perPrint ? r.print.id : undefined), more = r.entry && entryLine(r.entry); return (where || more) && <span className="print-line"><span>{where && <span className="row-where">{where}</span>}{where && more && ', '}{more}</span></span>; })()}</>}
                  end={(() => { const n = r.entry?.qty ?? (perPrint ? env.ownedPrints?.get(r.print.id) : env.owned?.get(r.card.oid)); return n ? <span className="qty">{n}×</span> : null; })()} />
              )} />}
        </>
      ) : mine && !entries!.length ? empty : (
        <Empty title="No cards match" action={parts.length ? <Button onClick={() => setFilters(NO_FILTERS)}>Clear filters</Button> : undefined}>
          {near.length ? 'Did you mean one of these?' : 'Check the spelling, or remove a filter.'}
        </Empty>
      )}
      {near.length > 0 && <div className="chips center">{near.map((m) => <Chip key={m.card.oid} onClick={() => setText(m.card.name)}>{m.card.name}</Chip>)}</div>}

      {sheet === 'filter' && <FilterSheet value={filters} onChange={setFilters} count={rows.length} mine={mine} perPrint={perPrint} onClose={() => setSheet('')} />}
      {sheet === 'export' && (
        <Sheet title="Use this list" onClose={() => setSheet('')}>
          <p className="hint">{plural(rows.length, perPrint ? 'printing' : 'card')} from this search.</p>
          {onGoal && rows.length <= 2000 && <MenuItem icon="star" detail="A checklist that fills in as you log cards" onClick={() => { setSheet(''); onGoal(rows, perPrint); }}>Make a goal of it</MenuItem>}
          <MenuItem icon="list" detail="One line per card, with set and number" onClick={() => { void copyText(printingsText(rows.map((r) => r.print)), 'List copied'); setSheet(''); }}>Copy as text</MenuItem>
          <MenuItem icon="download" detail="For Excel, Numbers or Google Sheets" onClick={() => { void giveFile(`card-list-${new Date().toISOString().slice(0, 10)}.csv`, printingsCsv(rows.map((r) => r.print), env.ownedPrints), 'text/csv'); setSheet(''); }}>Spreadsheet (CSV)</MenuItem>
        </Sheet>
      )}
      {sheet === 'sort' && <SortSheet sort={sort} desc={desc} onSort={(s, d) => { setSort(s); setDesc(d); }} layout={layout} onLayout={setLayout} printings={printings} onPrintings={mine ? undefined : setPrintings} mine={mine} onClose={() => setSheet('')} />}
    </>
  );
}
