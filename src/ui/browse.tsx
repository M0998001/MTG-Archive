// The search bar, filter sheet and result list, shared by Search, the collection, binders and shared collections.
import { useDeferredValue, useMemo, useRef, useState, type DragEvent, type MouseEvent, type ReactNode } from 'react';
import { COLOR_NAME, frontType, hasBack, RARITIES } from '../core/cards.ts';
import { closestFirst, comparator, filterParts, filtersToQuery, NO_FILTERS, searchStacks, SORTS, TRAITS, type Filters, type QueryEnv, type Row, type SortKey } from '../core/query.ts';
import { parentOf, PURPOSES } from '../core/purposes.ts';
import { describe, NEW_RULE, openRule, splitQuery, type Rule } from '../core/rule.ts';
import { commandersOf, compileQuery } from '../core/query.ts';
import { placeText, whereText } from '../core/places.ts';
import { nameIndex } from '../core/names.ts';
import { tagLabel, tagNames } from '../core/tags.ts';
import { printOf } from '../core/resolve.ts';
import { formatName } from '../core/formats.ts';
import { CONDITION_NAME, CONDITIONS, LANGS, type Condition, type Entry } from '../store/types.ts';
import { useDB } from './app-context.ts';
import { Icon } from './icons.tsx';
import { Conditions, conditionsOf, SearchField, UnknownWords } from './find.tsx';
import { Button, CardImage, Chip, cx, Empty, Field, IconButton, Mana, plural, remScale, Segmented, Select, SetIcon, Sheet, useDebounced, useKept, usePref, Virtual } from './parts.tsx';
import { startDrag } from './move.tsx';
import { go, useRoute } from './router.ts';
import { useWide } from './wide.ts';
import { usePrices } from './prices.ts';
import { ageText, money } from '../core/prices.ts';
import { CardLinks, CardRow, CardTile, entryLine, FINISH_NAME, PrintLine, type Layout } from './cards-ui.tsx';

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

/** Conditions for "match any" and "leave out", each kept as a search term. */
function ConditionPicker({ value, onChange, env, not }: { value: string[]; onChange: (v: string[]) => void; env: QueryEnv; not?: boolean }) {
  const [text, setText] = useState('');
  const group = (title: string, list: string[]) => <div className="filter-group"><h3>{title}</h3><div className="chips">{list.map((q) => <Chip key={q} on={value.includes(q)} onClick={() => onChange(toggle(value, q))}>{describe(q, env)}</Chip>)}</div></div>;
  const known = [...PURPOSES.map((p) => `role:${p.id}`), ...COLOR_TERMS, ...TYPE_TERMS, ...COPY_TERMS, ...(env.decks ?? []).map((d) => `deck:${d.id}`), ...(env.binders ?? []).map((b) => `binder:${b.id}`), ...(env.tags ?? []).map((t) => `tag:${t.id}`)];
  const other = value.filter((q) => !known.includes(q));
  const add = () => { const pieces = splitQuery(text.trim()); const t = pieces.length > 1 ? `(${text.trim()})` : text.trim(); if (t && !value.includes(t)) onChange([...value, t]); setText(''); };
  const typed = text.trim() ? compileQuery(text, env).problems : [];
  return (
    <>
      <p className="hint">{not ? 'Cards with any of these are left out.' : 'A card needs at least one of these, as well as everything under “Match all”.'}</p>
      {other.length > 0 && group('Your own', other)}
      {group('What it does', PURPOSES.map((p) => `role:${p.id}`))}
      {group('Color', COLOR_TERMS)}
      {group('Type', TYPE_TERMS)}
      {group('Your copies', COPY_TERMS)}
      {!!env.tags?.length && group('Your tags', env.tags.map((t) => `tag:${t.id}`))}
      {!!env.decks?.length && group('Your decks', env.decks.map((d) => `deck:${d.id}`))}
      {!!env.binders?.length && group('Your binders', env.binders.map((b) => `binder:${b.id}`))}
      <form className="filter-group" onSubmit={(e) => { e.preventDefault(); if (!typed.length) add(); }}>
        <Field label="Any other search term" hint="Such as mv>=6, kw:flying or s:lea">{(id) => <input id={id} value={text} autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => setText(e.target.value)} />}</Field>
        {typed.map((p) => <p key={p} className="problem">{p}</p>)}
        <Button type="submit" disabled={!text.trim() || typed.length > 0}>Add condition</Button>
      </form>
    </>
  );
}
const COLOR_TERMS = ['c>=w', 'c>=u', 'c>=b', 'c>=r', 'c>=g', 'c=c', 'is:multicolor'];
const TYPE_TERMS = TYPE_CHOICES.map((t) => `t:${t.toLowerCase()}`);
const COPY_TERMS = ['is:owned', 'is:spare', 'deck:any', 'is:foil'];

export interface Groups { any: string[]; not: string[]; onAny: (v: string[]) => void; onNot: (v: string[]) => void }
export function FilterSheet({ value, onChange, onClose, count, mine, perPrint, env, groups, onClear }: { perPrint?: boolean; value: Filters; onChange: (f: Filters) => void; onClose: () => void; /** Left out while nothing has been asked for. */ count?: number; mine?: boolean; env: QueryEnv; /** Lets the search also match any of some conditions, or leave some out. */ groups?: Groups; onClear?: () => void }) {
  const db = useDB();
  const [tab, setTab] = useState<'all' | 'any' | 'not'>('all');
  const leads = useMemo(() => (env.decks ?? []).filter((d) => commandersOf(d).length), [env.decks]);
  const f = value;
  const up = (p: Partial<Filters>) => onChange({ ...f, ...p });
  const text = filtersToQuery(f), parts = filterParts(f).length;
  const many = (name: string, n: number) => (n ? `${name} (${n})` : name);
  return (
    <Sheet aside title="Filters" onClose={onClose} footer={<><Button onClick={() => (onClear ? onClear() : onChange(NO_FILTERS))} disabled={!text && !groups?.any.length && !groups?.not.length}>Clear all</Button><Button kind="main" wide onClick={onClose}>{count === undefined ? 'Done' : `Show ${plural(count, groups ? (perPrint ? 'printing' : 'card') : 'stack')}`}</Button></>}>
      {groups && <Segmented label="Conditions" value={tab} onChange={setTab} options={[['all', many('Match all', parts)], ['any', many('Match any', groups.any.length)], ['not', many('Leave out', groups.not.length)]]} />}
      {groups && tab === 'any' ? <ConditionPicker key="any" value={groups.any} onChange={groups.onAny} env={env} /> : groups && tab === 'not' ? <ConditionPicker key="not" value={groups.not} onChange={groups.onNot} env={env} not /> : <>
      <div className="filter-group"><h3>What it does</h3>
        <div className="chips">{PURPOSES.map((p) => { const at = f.purposes.findIndex((x) => parentOf(x)?.id === p.id); return <Chip key={p.id} on={at >= 0} onClick={() => up({ purposes: at >= 0 ? f.purposes.filter((_, i) => i !== at) : [...f.purposes, p.id] })}>{p.name}</Chip>; })}</div>
      </div>
      {!!env.tags?.length && <div className="filter-group"><h3>Your tags</h3><div className="chips">{env.tags.map((t) => <Chip key={t.id} on={f.tags.includes(t.id)} onClick={() => up({ tags: toggle(f.tags, t.id) })}>{tagLabel(t, env.tags!)}</Chip>)}</div></div>}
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
        {leads.length > 0 && <Select label="Fits the commander of" value={leads.some((d) => d.id === f.fits) ? f.fits : ''} onChange={(fits) => up({ fits })} options={[['', 'Any deck'], ...leads.map((d) => [d.id, d.name] as const)]} />}
        {!!env.decks?.length && <Select label="Used in" value={f.deck} onChange={(deck) => up({ deck })} options={[['', 'Any deck or none'], ['any', 'One of my decks'], ...env.decks.map((d) => [d.id, d.name] as const)]} />}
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
      </>}
    </Sheet>
  );
}

export function SortSheet({ sort, desc, onSort, layout, onLayout, mine, priced, onClose }: { /** Prices are on hand, or can be. */ priced?: boolean; sort: SortKey; desc: boolean; onSort: (s: SortKey, d: boolean) => void; layout: Layout | 'names'; onLayout: (l: Layout | 'names') => void; mine: boolean; onClose: () => void }) {
  const keys = (Object.keys(SORTS) as SortKey[]).filter((k) => (mine || (k !== 'added' && k !== 'qty')) && (priced || k !== 'price'));
  return (
    <Sheet title="Sort and layout" onClose={onClose}>
      <Segmented label="Layout" value={layout} onChange={onLayout} options={mine ? [['grid', 'Pictures'], ['names', 'Names'], ['list', 'List']] : [['grid', 'Pictures'], ['list', 'List']]} />
      <div className="filter-group"><h3>Sort by</h3><div className="chips">{keys.map((k) => <Chip key={k} on={k === sort} onClick={() => onSort(k, k === 'price' && sort !== k ? true : desc)}>{SORTS[k]}</Chip>)}</div></div>
      <Segmented label="Direction" value={desc ? 'd' : 'a'} onChange={(v) => onSort(sort, v === 'd')} options={[['a', sort === 'popular' ? 'Most played first' : sort === 'price' ? 'Lowest first' : 'Low to high, A to Z'], ['d', sort === 'popular' ? 'Least played first' : sort === 'price' ? 'Highest first' : 'High to low, Z to A']]} />
    </Sheet>
  );
}

/** One card's picture, big, from the list of names. */
function PeekSheet({ row, onClose, onMore }: { row: Row; onClose: () => void; onMore: () => void }) {
  const [back, setBack] = useState(false), e = row.entry, special = e && e.finish !== 'nonfoil' ? `, ${FINISH_NAME[e.finish].toLowerCase()}` : '';
  return (
    <Sheet title={row.card.name} onClose={onClose} footer={<>{hasBack(row.print) && <Button icon="flip" onClick={() => setBack(!back)}>{back ? 'Show front' : 'Show back'}</Button>}<Button wide onClick={onMore}>Card options</Button></>}>
      <div className="peek"><button type="button" className="card-close" aria-label={`Close ${row.card.name.split(' // ')[0]}`} onClick={onClose}><CardImage print={row.print} size="large" face={back ? 'back' : 'front'} eager /></button></div>
      <p className="hint center-text">{row.print.set.name} #{row.print.number}{special}{e && `, ${plural(e.qty, 'copy', 'copies')}`}</p>
      <CardLinks print={row.print} />
    </Sheet>
  );
}

/** The order a list is in, the way someone would say it. */
export const sortName = (s: SortKey, desc: boolean) => (s === 'added' || s === 'released' ? (desc ? 'Newest first' : 'Oldest first') : s === 'qty' && desc ? 'Most copies' : s === 'price' ? (desc ? 'Top price' : 'Lowest price') : s === 'popular' ? (desc ? 'Least played' : 'Most played') : `${SORTS[s]}${desc ? ', reversed' : ''}`);
/** How narrow a card may get before there are fewer to a row. Three fit across a phone, or two with large text. */
export const WALL = { minWidth: 105, gap: 8 };
/** On a computer the size of the cards is up to whoever's looking. */
const SIZES = [100, 120, 145, 180, 230];
export function useWall(wide: boolean) {
  const [size, setSize] = usePref<string>('card-size', '1'), at = Math.max(0, Math.min(SIZES.length - 1, Number(size) || 0));
  return {
    width: wide ? SIZES[at] : WALL.minWidth * Math.min(1.45, remScale()),
    slider: wide ? <label className="card-size" title="Card size"><Icon name="grid" size={15} /><input type="range" min={0} max={SIZES.length - 1} step={1} value={at} aria-label="Card size" onChange={(e) => setSize(e.target.value)} /></label> : null,
  };
}

export interface BrowseProps {
  id: string;
  env: QueryEnv;
  entries: Entry[];
  placeholder: string;
  /** What the list is called until something is searched for. */
  title?: string;
  onOpen: (r: Row) => void;
  empty?: ReactNode;
  /** Lets stacks be selected. `ids` is null until selecting starts. */
  pick?: { ids: Set<string> | null; set: (ids: Set<string>) => void };
  defaultSort?: SortKey;
  /** Shown under the search box until something is searched for. */
  lead?: ReactNode;
  /** Buttons beside the name of the list. */
  tools?: ReactNode;
  /** Takes the place of the name and buttons while cards are being selected. */
  selecting?: ReactNode;
}

/** A list of stacks with its own search, for the collection, a binder or something shared. */
export function Browse({ id, env, entries, placeholder, title = 'Cards', onOpen, empty, pick, defaultSort = 'name', lead, tools, selecting }: BrowseProps) {
  const { db } = env;
  const [text, setText] = useKept(`${id}-text`, '');
  const [filters, setFilters] = useKept<Filters>(`${id}-filters`, NO_FILTERS);
  const [sort, setSort] = useKept<SortKey>(`${id}-sort`, defaultSort);
  const [desc, setDesc] = useKept(`${id}-desc`, defaultSort === 'added');
  const [layout, setLayout] = usePref<Layout | 'names'>('layout-mine', 'grid');
  const [sheet, setSheet] = useState<'' | 'filter' | 'sort'>('');
  /** The card whose picture was asked for from the list of names. */
  const [peek, setPeek] = useState<Row>();

  const slowText = useDebounced(text, 120);
  const slowFilters = useDeferredValue(filters);
  const rule: Rule = { ...NEW_RULE, text: slowText, filters: slowFilters, scope: MINE };
  const read = useMemo(() => openRule(rule, env), [slowText, slowFilters, env]);
  const query = read.compiled;
  const byPrice = (query.view.sort ?? sort) === 'price', wide = useWide() > 0, { prices, busy: pricing } = usePrices(byPrice);
  /** What one copy of a stack sells for. A stack whose printing isn't known has no price. */
  const priceOf = (r: Row) => (prices && r.entry && printOf(db, r.entry) ? prices.of(r.print, r.entry.finish).market : undefined), priceText = (r: Row) => { const n = priceOf(r); return n ? money(n) : prices ? 'No price' : ''; };
  const rows = useMemo(() => {
    if (read.stopped) return [];
    // Sorting typed into the search, such as order:cmc, wins over the buttons.
    const key = query.view.sort ?? sort, down = query.view.desc ?? desc, by = comparator(key, down, priceOf);
    return searchStacks(query, env, entries).sort(key === 'name' && !down ? closestFirst(slowText, by) : by);
  }, [slowText, entries, query, env, sort, desc, read, byPrice && prices]);

  const total = rows.reduce((n, r) => n + r.entry!.qty, 0);
  const near = !rows.length && read.reading.kind === 'name' ? nameIndex(db).match(slowText, 4).filter((m) => m.score > 0.55) : [];
  const keyOf = (r: Row) => r.entry!.id;
  const wall = useWall(wide), seen = new URLSearchParams(useRoute().seen?.split('?')[1]).get('e'), selected = pick?.ids ?? undefined;
  /** Where a range starts, and what was selected before it, so that a range can shrink again. */
  const anchor = useRef<{ id: string; base: Set<string> }>(undefined);
  const toggleOne = (r: Row) => { const t = new Set(selected); if (!t.delete(r.entry!.id)) t.add(r.entry!.id); anchor.current = { id: r.entry!.id, base: t }; pick!.set(t); };
  const range = (to: number) => {
    const from = anchor.current ? rows.findIndex((r) => r.entry!.id === anchor.current!.id) : -1;
    if (from < 0) { toggleOne(rows[to]); return; }
    pick!.set(new Set([...anchor.current!.base, ...rows.slice(Math.min(from, to), Math.max(from, to) + 1).map((r) => r.entry!.id)]));
  };
  const click = (r: Row, e: MouseEvent) => {
    if (pick && e.shiftKey) range(rows.indexOf(r));
    else if (pick && (selected || e.metaKey || e.ctrlKey)) toggleOne(r);
    else { anchor.current = { id: r.entry!.id, base: new Set() }; if (layout === 'names' && !wide) setPeek(r); else onOpen(r); }
  };
  const keys = wide && pick ? {
    onStep: (to: number, from: number, shift: boolean) => { if (!shift) { if (seen) go(`card/${rows[to].card.oid}?p=${rows[to].print.id}&e=${rows[to].entry!.id}`, { quiet: true }); anchor.current = { id: rows[to].entry!.id, base: new Set(selected) }; return; } anchor.current ??= { id: rows[from].entry!.id, base: new Set(selected) }; range(to); },
    onSpace: (i: number) => toggleOne(rows[i]),
    onDrag: (r: Row, e: DragEvent) => startDrag(e, selected?.has(r.entry!.id) ? rows.filter((x) => selected.has(x.entry!.id)) : [r]),
  } : {};
  const change = (r: Rule) => { setText(r.text); setFilters(r.filters); };
  const asked = !!text.trim() || filterParts(filters).length > 0, counted = plural(total, 'card'), stacks = total !== rows.length ? ` in ${plural(rows.length, 'stack')}` : '';

  return (
    <>
      <SearchField value={text} onChange={setText} placeholder={placeholder} env={env}>
        <IconButton icon="filter" label="Filters" badge={filterParts(filters).length} onClick={() => setSheet('filter')} />
      </SearchField>
      {!asked && lead}
      <Conditions groups={conditionsOf(rule, read, env, change)} />
      <UnknownWords rule={rule} read={read} onChange={change} />
      {query.problems.map((p) => <p key={p} className="problem">{p}{read.stopped || query.empty ? '' : ' The rest of your search still ran.'}</p>)}
      {rows.length ? (
        <>
          {selecting ?? (
            <div className="section-head wall-head">
              <h2>{asked ? <><span className="count">{counted}</span>{stacks && <small>{stacks}</small>}</> : title}</h2>
              <div className="wall-tools">{layout === 'grid' && wall.slider}{tools}<IconButton icon={layout === 'names' ? 'grid' : 'list'} label={layout === 'names' ? 'Show pictures' : wide ? 'Show as a table' : 'Show names'} onClick={() => setLayout(layout === 'names' ? 'grid' : 'names')} /><Button kind="quiet" label={`${sortName(sort, desc)}. Sort and layout`} onClick={() => setSheet('sort')}>{sortName(sort, desc)}<Icon name="chevron" size={15} /></Button></div>
            </div>
          )}
          {byPrice && !selected && <p className="hint" role={prices ? undefined : 'status'}>{prices ? `TCGplayer market price per copy, from ${ageText(prices.taken)}.` : pricing ? 'Getting prices…' : 'Prices couldn’t be fetched, so these are in order by name. Try again when you’re online.'}</p>}
          {selected && <p className="count">{counted}{stacks}{(() => { const every = rows.every((r) => selected.has(r.entry!.id)); return <button type="button" className="link" onClick={() => pick!.set(new Set(every ? [] : rows.map((r) => r.entry!.id)))}>{every ? 'Select none' : `Select all ${total.toLocaleString()}`}</button>; })()}</p>}
          {layout === 'grid'
            ? <Virtual key="g" {...keys} items={rows} keyOf={keyOf} minWidth={wall.width} gap={WALL.gap} rowHeight={(w) => w * 1.397} render={(r) => <CardTile wall row={r} price={byPrice && priceOf(r) ? priceText(r) : undefined} tags={tagNames(r.entry!, env.tags ?? []).join(', ')} count={r.entry!.qty} selected={selected?.has(r.entry!.id)} open={seen === r.entry!.id} onClick={(e) => click(r, e)} />} />
            : layout === 'names' && wide
            ? <StackTable rows={rows} keys={keys} env={env} sort={sort} desc={desc} priceText={byPrice ? priceText : undefined} onSort={(s) => { setDesc(s === sort ? !desc : s === 'added' || s === 'qty' || s === 'price'); setSort(s); }} selected={selected} seen={seen} onClick={click} />
            : layout === 'names'
            ? <Virtual key="n" {...keys} items={rows} keyOf={keyOf} rowHeight={48 * remScale()} render={(r) => {
                const e = r.entry!, special = e.finish !== 'nonfoil' ? FINISH_NAME[e.finish] : '', tags = tagNames(e, env.tags ?? []).join(', ');
                return <button type="button" className={cx('name-row', selected?.has(e.id) && 'name-on')} aria-pressed={selected?.has(e.id)} aria-current={seen === e.id || undefined} onClick={(ev) => click(r, ev)} data-print={r.print.id} data-entry={e.id} aria-label={[r.card.name, `${r.print.set.name} ${r.print.number}`, plural(e.qty, 'copy', 'copies'), special.toLowerCase(), byPrice && priceText(r), tags && `tagged ${tags}`].filter(Boolean).join(', ')}>
                  <span>{r.card.name}</span>{tags && <Icon name="tag" size={15} />}<small>{special && `${special}, `}{r.print.set.code.toUpperCase()}</small>{byPrice && <em>{priceText(r)}</em>}<b>{e.qty}</b>
                </button>;
              }} />
            : <Virtual key="l" {...keys} items={rows} keyOf={keyOf} rowHeight={76 * remScale()} render={(r) => {
                const e = r.entry!, where = whereText(env.binderName!(e.binder), e.place), more = [entryLine(e), ...tagNames(e, env.tags ?? [])].filter(Boolean).join(', ');
                return <CardRow entry={e.id} card={r.card} print={r.print} selected={selected?.has(e.id)} open={seen === e.id} onClick={(ev) => click(r, ev)}
                  sub={<>{printOf(db, e) ? <PrintLine print={r.print} /> : <span className="check-me">Printing unknown</span>}{(where || more) && <span className="print-line"><span>{where && <span className="row-where">{where}</span>}{where && more && ', '}{more}</span></span>}</>}
                  end={byPrice ? <span className="qty qty-price"><b>{priceText(r)}</b>{e.qty}×</span> : <span className="qty">{e.qty}×</span>} />;
              }} />}
        </>
      ) : !entries.length ? empty : !read.stopped && (
        <Empty title="No cards match" action={filterParts(filters).length ? <Button onClick={() => setFilters(NO_FILTERS)}>Clear filters</Button> : undefined}>
          {near.length ? 'Did you mean one of these?' : 'Check the spelling, or remove a filter.'}
        </Empty>
      )}
      {near.length > 0 && <div className="chips center">{near.map((m) => <Chip key={m.card.oid} onClick={() => setText(m.card.name)}>{m.card.name}</Chip>)}</div>}

      {peek && <PeekSheet row={peek} onClose={() => setPeek(undefined)} onMore={() => { setPeek(undefined); onOpen(peek); }} />}
      {sheet === 'filter' && <FilterSheet value={filters} onChange={setFilters} env={env} count={rows.length} mine onClose={() => setSheet('')} />}
      {sheet === 'sort' && <SortSheet sort={sort} desc={desc} onSort={(s, d) => { setSort(s); setDesc(d); }} layout={layout} onLayout={setLayout} mine priced onClose={() => setSheet('')} />}
    </>
  );
}
const MINE = { in: 'mine' } as const;

const COLUMNS: [name: string, sort?: SortKey][] = [['Name', 'name'], ['Cost', 'mv'], ['Type'], ['Set', 'set'], ['Details'], ['Where'], ['Added', 'added'], ['Price', 'price'], ['Copies', 'qty']];
/** Every stack on a line of its own, with a heading for each column that puts them in that order. For wide screens. */
function StackTable({ rows, keys, env, sort, desc, priceText, onSort, selected, seen, onClick }: { rows: Row[]; keys: object; env: QueryEnv; sort: SortKey; desc: boolean; /** Prices only show when that's the order asked for. */ priceText?: (r: Row) => string; onSort: (s: SortKey) => void; selected?: Set<string>; seen: string | null; onClick: (r: Row, e: MouseEvent) => void }) {
  const day = useMemo(() => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }), []);
  return (
    <div className={cx('table', priceText && 'table-priced')}>
      <div className="table-row table-head" role="group" aria-label="Sort by">
        {COLUMNS.filter(([, by]) => by !== 'price' || priceText).map(([name, by]) => <span key={name} className={`t-${name.toLowerCase()}`}>{by ? <button type="button" aria-label={`Sort by ${name.toLowerCase()}${sort === by ? `, ${desc ? 'highest' : 'lowest'} first now` : ''}`} aria-pressed={sort === by} onClick={() => onSort(by)}>{name}{sort === by && <span className={desc ? 'down' : 'up'}><Icon name="chevron" size={13} /></span>}</button> : name}</span>)}
      </div>
      <Virtual key="t" {...keys} items={rows} keyOf={(r) => r.entry!.id} rowHeight={38 * remScale()} render={(r) => {
        const e = r.entry!, tags = tagNames(e, env.tags ?? []).join(', '), where = e.binder ? [env.binderName!(e.binder), e.place && placeText(e.place)].filter(Boolean).join(', ') : '', more = [entryLine(e), tags].filter(Boolean).join(', ');
        return (
          <button type="button" className={cx('table-row', selected?.has(e.id) && 'name-on')} data-print={r.print.id} data-entry={e.id} aria-pressed={selected?.has(e.id)} aria-current={seen === e.id || undefined} onClick={(ev) => onClick(r, ev)} aria-label={[r.card.name, `${r.print.set.name} ${r.print.number}`, plural(e.qty, 'copy', 'copies'), more, where, priceText?.(r)].filter(Boolean).join(', ')}>
            <span className="t-name">{r.card.name.split(' // ')[0]}</span><span className="t-cost"><Mana cost={r.card.mana.split(' // ')[0]} /></span><span className="t-type">{frontType(r.card)}</span>
            <span className="t-set"><SetIcon set={r.print.set} rarity={r.print.rarity} />{r.print.set.code.toUpperCase()} {r.print.number}</span><span className="t-details">{more}</span><span className="t-where">{where}</span><span className="t-added">{day.format(e.added)}</span>{priceText && <span className="t-price">{priceText(r)}</span>}<span className="t-copies">{e.qty}</span>
          </button>
        );
      }} />
    </div>
  );
}
