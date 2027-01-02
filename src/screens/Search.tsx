import { tagNames } from '../core/tags.ts';
import { PickSheet } from '../ui/pick.tsx';
import { TagSheet } from '../ui/tags.tsx';
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { COLOR_NAME, type Card } from '../core/cards.ts';
import { backNamed, suggestCards } from '../core/complete.ts';
import { printingsCsv, printingsText } from '../core/exporters.ts';
import { refOf } from '../core/resolve.ts';
import { nameIndex } from '../core/names.ts';
import { interpret, simple } from '../core/phrase.ts';
import { whereText } from '../core/places.ts';
import { parentOf, purpose, PURPOSES, type Purpose } from '../core/purposes.ts';
import { closestFirst, comparator, copiesIn, filterParts, NO_FILTERS, searchIn, type QueryEnv, type Row } from '../core/query.ts';
import { dropPart, isBlank, NEW_RULE, openRule, readRule, ruleName, type ReadRule, type Rule, pinTags } from '../core/rule.ts';
import { useCloud } from '../store/cloud.ts';
import { same } from '../store/merge.ts';
import { clearRecent, keepRecent, remember, useRecent } from '../store/recent.ts';
import { getData, newId, save, saveEdited, useData } from '../store/store.ts';
import { BOARD_NAME, type Entry, type Goal, type Saved } from '../store/types.ts';
import { useEnv } from '../ui/app-context.ts';
import { addOne, countIn, destName, DestSelect, destText, readDest, type Dest } from '../ui/add.tsx';
import { ageText, money, usualFinish, type Tag } from '../core/prices.ts';
import { usePrices } from '../ui/prices.ts';
import { FilterSheet, SortSheet, sortName, WALL, useWall } from '../ui/browse.tsx';
import { CardRow, CardTile, entryLine, PrintLine, type Layout } from '../ui/cards-ui.tsx';
import { Conditions, conditionsOf, Offers, SearchField, UnknownWords } from '../ui/find.tsx';
import { Icon, PurposeIcon } from '../ui/icons.tsx';
import { LocateSheet } from '../ui/locate.tsx';
import { Button, Chip, Confirm, copyText, cx, Empty, Field, giveFile, Header, IconButton, keepFor, MenuItem, plural, remScale, say, Segmented, Select, Sheet, useDebounced, useKept, usePref, Virtual } from '../ui/parts.tsx';
import { startDrag } from '../ui/move.tsx';
import { useWide } from '../ui/wide.ts';
import { go, useRoute } from '../ui/router.ts';
import { CoverPicker } from '../ui/shelf.tsx';
import { GoalSheet } from './Goals.tsx';

const EVERYDAY: [string, string][] = [
  ['black removal I own', 'Color, purpose and your copies'], ['red creatures under 3 mana', '“Under 3” leaves 3 out'], ['green cards up to 3 mana', '“Up to 3” includes 3'], ['lands producing red and green', 'Makes both colors'],
  ['commander legal elves', 'Format and creature type'], ['foils I have duplicates of', 'Two or more foils'], ['instants or sorceries from Alpha', 'Either type, in one set'], ['M10 146', 'One printing, by set and number'],
];
const TERMS: [string, string][] = [
  ['t:elf', 'Type line includes “elf”'], ['o:"draw a card"', 'Rules text'], ['role:removal', 'What a card does, like the buttons'], ['c:ug', 'Blue and green, maybe more'], ['c=ug', 'Exactly blue and green'], ['id<=bant', 'Fits a Bant commander deck'],
  ['fits:"Atraxa, Praetors\' Voice"', 'Fits this commander, or one of your decks'], ['mv<=3', 'Mana value 3 or less'], ['pow>=4', 'Power 4 or more'], ['kw:flying', 'Has flying'], ['r>=rare', 'Rare or mythic'], ['s:lea', 'In one set, by code or name'], ['f:modern', 'Legal in Modern'],
  ['banned:commander', 'Banned in Commander'], ['a:guay', 'Artist'], ['year<2000', 'Printed before 2000'], ['produces:g', 'Makes green mana'], ['is:owned', 'You own it'], ['is:spare', 'You own copies not used in a deck'], ['deck:any', 'In one of your decks'],
  ['tag:signed', 'Your copies with a tag you made'], ['own>=4', 'You own four or more'], ['is:foil copies>=2', 'Two or more copies that match'], ['s:lea -is:owned unique:prints', 'Printings you’re missing from a set'], ['is:ownedany unique:prints', 'Every printing of cards you own'], ['-t:creature', 'Leave out creatures'], ['t:elf or t:goblin', 'Either one'], ['!"Lightning Bolt"', 'This exact name'],
];

/** Says why each result is there, from the purposes the search asks for. */
function reasons(read: ReadRule, env: QueryEnv): (c: Card) => string {
  const ids = [...new Set([...read.query.matchAll(/(^|[^-\w])(?:role|for|purpose):([\w-]+)/gi)].map((m) => m[2]))].flatMap((id) => purpose(id) ?? []);
  return (c) => [...new Set(ids.flatMap((k) => k.why(env.db, c) ?? []))].slice(0, 2).join(', ');
}
const places = (row: Row, env: QueryEnv) => [...new Set((row.entries ?? []).map((e) => whereText(env.binderName!(e.binder), e.place) || env.binderName!(e.binder)))];

/** @param to where to add cards from the results, when that's what the search is for */
export function Search({ id, to }: { id?: string; to?: string }) {
  const { searches } = useData();
  const saved = id ? searches.find((s) => s.id === id) : undefined;
  if (id && !saved) return <><Header title="Saved search" backTo="search" /><main><Empty title="This search was deleted" action={<Button onClick={() => go('search', { replace: true })}>Start a new search</Button>}>Your cards weren’t changed.</Empty></main></>;
  const first = saved ? readRule(saved.rule) : NEW_RULE;
  if (!first) return <><Header title={saved!.name} backTo="search" /><main><Empty title="This search needs a newer version" action={<Button onClick={() => location.reload()}>Reload</Button>}>It was saved by a newer version of the app.</Empty></main></>;
  return <Finder key={id ?? ''} saved={saved} first={first} to={saved ? undefined : to} />;
}

function Finder({ saved, first, to }: { saved?: Saved; first: Rule; to?: string }) {
  const env = useEnv(), { db } = env, wall = useWall(useWide() > 0);
  const data = useData();
  const key = saved ? `search-${saved.id}` : 'search';
  const dest = readDest(to, data);
  const addTo = (d: Dest | undefined) => go(d ? `search?to=${destText(d)}` : 'search', { replace: true });
  const [rule, setRule] = useKept<Rule>(`${key}-rule`, first);
  const [every, setEvery] = useKept(`${key}-every`, false);
  const [layout, setLayout] = usePref<Layout>('layout-search', 'grid');
  const [sheet, setSheet] = useState<'' | 'filter' | 'sort' | 'use' | 'help' | 'save' | 'menu' | 'delete' | 'tag' | 'pick'>('');
  const [goal, setGoal] = useState<Partial<Goal>>();
  const [where, setWhere] = useState<Row>();

  // Get the name lists ready before the first letter is typed.
  useEffect(() => { const t = setTimeout(() => { suggestCards(db, 'zz'); interpret('black removal', env); }, 350); return () => clearTimeout(t); }, [db]);
  // Cards to add are looked for everywhere, whatever was being searched before.
  useEffect(() => { if (to) setRule((old) => (old.scope.in === 'all' ? old : { ...old, scope: { in: 'all' } })); }, [to]);
  const change = (r: Partial<Rule>) => setRule((old) => ({ ...old, ...r }));
  const typed = (text: string) => setRule(({ as: _, ...old }) => ({ ...old, text }));
  const slowText = useDebounced(rule.text, 120);
  // Cleared or chosen text should show at once. Only typing waits.
  const settled = useDeferredValue(useMemo(() => ({ ...rule, text: rule.text.trim() ? slowText : '' }), [rule, slowText]));
  const read = useMemo(() => openRule(settled, env), [settled, env]);
  const now = useMemo(() => (settled.text === rule.text ? openRule(rule, env) : read), [rule, settled, read, env]);
  const owns = now.reading.kind === 'phrase' && now.reading.parts.find((p) => p.query === 'is:owned');
  const scope = owns && rule.scope.in === 'all' ? 'mine' : rule.scope.in;
  const idle = isBlank(settled) && !(every && scope !== 'all') && !saved;
  const { compiled } = read;
  const perPrint = compiled.view.printings ?? settled.printings;

  const byPrice = (compiled.view.sort ?? settled.sort) === 'price' && !idle, { prices, busy: pricing } = usePrices(byPrice);
  /** What one sells for. Copies go by their own finish, a printing by its usual one, and a card in general by its cheapest printing. */
  const priceOf = useMemo(() => (r: Row): Tag | undefined => {
    if (!prices) return undefined;
    if (r.entries?.length) { const best = Math.max(0, ...r.entries.map((e) => { const p = db.printById(e.print); return (p && prices.of(p, e.finish).market) || 0; })); return best ? { cents: best } : undefined; }
    if (perPrint) { const n = prices.of(r.print, usualFinish(r.print)).market; return n ? { cents: n } : undefined; }
    const n = prices.cheapest(r.card.prints.map((i) => db.printing(i)))?.market;
    return n ? { cents: n, from: r.card.prints.length > 1 } : undefined;
  }, [prices, perPrint, db]);
  const rows = useMemo(() => {
    if (idle || read.stopped) return [];
    const k = compiled.view.sort ?? settled.sort, down = compiled.view.desc ?? settled.desc, by = comparator(k, down, (r) => priceOf(r)?.cents);
    return searchIn(settled.scope, compiled, env, { printings: settled.printings }).sort(k === 'name' && !down && read.reading.kind === 'name' ? closestFirst(settled.text, by) : by);
  }, [settled, compiled, read, env, idle, byPrice && priceOf]);
  const why = useMemo(() => reasons(read, env), [read, env]);
  // A word still being typed isn't a mistake yet.
  const calm = useDebounced(rule.text, 600) === rule.text;
  const explains = /(^|[^-\w])(role|for|purpose):/i.test(read.query);
  const groups = conditionsOf(rule, now, env, (r) => setRule(r));
  const dirty = !!saved && !same(rule, first);

  const open = (r: Row) => { if (!now.stopped) remember(rule); go(`card/${r.card.oid}?p=${r.print.id}${read.reading.kind === 'name' && backNamed(r.card, settled.text) ? '&side=back' : ''}${dest ? `&to=${destText(dest)}` : ''}`); };
  const setScope = (to: Rule['scope']['in']) => {
    setEvery(false);
    // "I own" in the text already says where to look, so looking everywhere means taking it out.
    setRule((old) => ({ ...(owns && to === 'all' ? dropPart(old, owns) : old), scope: { in: to } }));
  };
  const narrow = (from: string, to: string) => {
    const part = now.reading.kind === 'phrase' ? now.reading.parts.find((p) => p.query === `role:${from}`) : undefined;
    change({ ...(part ? dropPart(rule, part) : {}), filters: { ...rule.filters, purposes: [...rule.filters.purposes.filter((x) => x !== from), to] } });
  };
  const setPrintings = (printings: boolean) => change({ printings, text: rule.text.replace(/\s*\bunique:\w+/gi, '') });

  const total = rows.reduce((n, r) => n + copiesIn(r), 0);
  /** The user's copies behind the results: the ones that matched, or every copy of a card found somewhere else. */
  const copies = useMemo(() => {
    if (sheet !== 'use' && sheet !== 'tag' && sheet !== 'pick') return [];
    const want = new Set(rows.map((r) => (perPrint ? r.print.id : r.card.oid))), matched = rows.some((r) => r.entries);
    return matched ? rows.flatMap((r) => r.entries ?? []) : data.entries.filter((e) => want.has(perPrint ? e.print : e.oid));
  }, [sheet, rows, perPrint, data.entries]);
  const filters = filterParts({ ...rule.filters, colors: [] }).length + rule.any.length + rule.not.length, order = sortName(compiled.view.sort ?? rule.sort, compiled.view.desc ?? rule.desc);
  const yours = useMemo(() => (scope === 'all' ? rows.filter((r) => (perPrint ? env.ownedPrints?.get(r.print.id) : env.owned?.get(r.card.oid))).length : 0), [rows, scope, perPrint, env]);
  const note = scope === 'mine' ? plural(total, 'copy', 'copies') : yours ? `${yours.toLocaleString()} ${yours === 1 ? 'is' : 'are'} yours` : '';
  const strays = rows.reduce((n, r) => (r.match ? n + 1 : n), 0);
  const counted = plural(rows.length, perPrint ? 'printing' : 'card');
  const heard = useDebounced(idle || read.stopped || slowText !== rule.text ? '' : rows.length ? `${counted} found` : 'No cards match', 700);

  // The box and the choice of where to look stay put under the header, however tall the header is.
  const top = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const head = document.querySelector<HTMLElement>('.header');
    if (!head) return;
    const set = () => {
      top.current?.style.setProperty('--head', `${head.offsetHeight}px`);
      // With very large text it would cover most of a small phone, so there it scrolls away like the rest.
      top.current?.classList.toggle('pinned', head.offsetHeight + (top.current?.offsetHeight ?? 0) < innerHeight * .4);
    };
    set();
    const ro = new ResizeObserver(set);
    ro.observe(head);
    if (top.current) ro.observe(top.current);
    addEventListener('resize', set);
    return () => { ro.disconnect(); removeEventListener('resize', set); };
  }, []);

  const actions = saved ? <IconButton icon="more" label="Search options" onClick={() => setSheet('menu')} /> : <IconButton icon="help" label="Syntax help" onClick={() => setSheet('help')} />;
  return (
    <>
      {saved ? <Header title={saved.name} sub={saved.shelf ? 'Smart Binder' : 'Saved search'} backTo="search" actions={actions} /> : <Header top title="Search" actions={actions} />}
      <main className="search-page">
        <div className="search-top" ref={top}>
          <SearchField value={rule.text} onChange={typed} placeholder="Name, set or effect" env={env} onSubmit={() => { if (!now.stopped) remember(rule); }}
            onPick={(s) => { if (dest) { typed(s.card.name.split(' // ')[0]); return; } remember({ ...NEW_RULE, text: s.print === db.defaultPrinting(s.card) ? s.card.name.split(' // ')[0] : rule.text.trim() }); go(`card/${s.card.oid}?p=${s.print.id}${s.back ? '&side=back' : ''}`); }}>
            {dest && <IconButton icon="scan" label="Scan cards" onClick={() => go(`scan?to=${destText(dest)}`)} />}
          </SearchField>
          <div className="color-row" role="group" aria-label="Color">
            {['W', 'U', 'B', 'R', 'G'].map((c) => { const on = rule.filters.colors.includes(c); return <button type="button" key={c} className={`color-pick pip-${c}`} aria-label={COLOR_NAME[c]} aria-pressed={on} onClick={() => change({ filters: { ...rule.filters, colors: on ? rule.filters.colors.filter((x) => x !== c) : [...rule.filters.colors, c] } })}>{c}</button>; })}
            <button type="button" className={cx('btn', filters > 0 && 'on')} aria-label={filters ? `More filters, ${filters} active` : 'More filters'} onClick={() => setSheet('filter')}><Icon name="filter" size={19} /><span>{filters ? `More (${filters})` : 'More'}</span></button>
          </div>
        </div>
        {dest ? <div className="adding"><DestSelect label="Adding to" value={dest} onChange={addTo} /><Button onClick={() => (dest.in === 'collection' || dest.gone ? addTo(undefined) : go(`${dest.in}/${dest.id}`, { replace: true }))}>Done</Button></div> : (
          <div className="scope">
            {!idle && rows.length > 0 && <h2><span className="count">{counted}</span>{note && <small> {note}</small>}</h2>}
            <Segmented label="Where to look" value={scope} onChange={setScope} options={[['all', 'All', 'All cards'], ['mine', 'Mine', 'Mine, my collection'], ['decks', 'Decks', 'Decks, my decks']]} />
          </div>
        )}
        {!dest && scope === 'decks' && data.decks.length > 0 && <Select label="Deck" value={rule.scope.deck && data.decks.some((d) => d.id === rule.scope.deck) ? rule.scope.deck : ''} onChange={(deck) => change({ scope: { in: 'decks', ...(deck ? { deck } : {}) } })} options={[['', 'All my decks'], ...data.decks.map((d) => [d.id, d.name] as const)]} />}
        <p className="sr" role="status">{heard}</p>

        {idle ? <Home scope={scope} dest={dest} onAdd={() => addTo({ in: 'collection' })} onPurpose={(p) => change({ filters: { ...NO_FILTERS, purposes: [p] } })} onRule={(r) => setRule(r)} onEvery={() => setEvery(true)} /> : (
          <>
            {saved && !dirty && groups.all.length + groups.any.length + groups.not.length > 0 ? <details className="looks-for"><summary>What it looks for</summary><Conditions groups={groups} onEdit={() => setSheet('filter')} /></details> : <Conditions groups={groups} onEdit={() => setSheet('filter')} />}
            {(!saved || dirty) && <Narrow rule={rule} read={now} onPick={narrow} />}
            <Offers offers={now.reading.offers} onTake={(o) => (o.text ? typed(o.text) : change({ as: o.as }))} />
            {calm && <UnknownWords rule={rule} read={now} onChange={(r) => setRule(r)} />}
            {compiled.missing.length > 0 ? <Missing rule={rule} read={read} env={env} onChange={(r) => setRule(r)} />
              : compiled.problems.map((p) => <p key={p} className="problem">{p}{compiled.empty ? '' : ' The rest of your search still ran.'}</p>)}
            {dirty && <div className="action-row"><Button kind="main" onClick={() => { const next = pinTags(rule, env), undo = save([{ ...saved!, rule: next }]); setRule(next); say('Search updated', 'Undo', undo); }}>Save changes</Button><Button onClick={() => setRule(first)}>Discard changes</Button></div>}
            {read.stopped ? null : rows.length ? (
              <section className="results">
                {dest && <h2><span className="count">{counted}</span></h2>}
                <div className="links" role="group" aria-label="These results">
                  <button type="button" onClick={() => setSheet('sort')} aria-label={`Sort & layout, ${order}`}><Icon name="sort" size={18} />{order}</button>
                  {!saved && !dest && <button type="button" onClick={() => setSheet('save')}><Icon name="star" size={18} />Save search</button>}
                  <Chip on={perPrint} onClick={() => setPrintings(!perPrint)}>Every printing</Chip>
                  {!dest && <button type="button" onClick={() => addTo({ in: 'collection' })}><Icon name="plus" size={18} />Add cards</button>}
                  <button type="button" onClick={() => setSheet('use')}><Icon name="share" size={18} />Use this list</button>
                  {!dest && layout === 'grid' && wall.slider}
                </div>
                {byPrice && <p className="hint" role={prices ? undefined : 'status'}>{prices ? `TCGplayer market price${scope === 'mine' ? ' of your copies' : perPrint ? '' : ' of the cheapest printing'}, from ${ageText(prices.taken)}.` : pricing ? 'Getting prices…' : 'Prices couldn’t be fetched, so these are in order by name. Try again when you’re online.'}</p>}
                {strays > 0 && <div className="where-line"><span>{strays === rows.length ? (strays === 1 ? 'This card is' : 'These cards are') : `${strays.toLocaleString()} of these ${strays === 1 ? 'is' : 'are'}`} in your {rule.scope.deck ? 'deck' : 'decks'} as another printing.</span><Button onClick={() => setPrintings(true)}>Only printings I used</Button></div>}
                {dest && <p className="hint">{dest.in !== 'collection' && dest.gone ? 'Choose where cards should go before adding any.' : perPrint ? 'Add logs the printing on that line.' : dest.in === 'deck' ? 'To choose a printing, tap Every printing or open the card.' : 'Add logs the printing shown. For another one, tap Every printing or open the card.'}</p>}
                <Results width={wall.width} dest={dest} rows={rows} layout={dest ? 'list' : layout} perPrint={perPrint} scope={scope} env={env} price={byPrice && prices ? (r) => { const t = priceOf(r); return t ? `${t.from ? 'from ' : ''}${money(t.cents)}` : 'No price'; } : undefined} why={explains ? why : undefined} onOpen={open} onWhere={setWhere} oneDeck={!!rule.scope.deck} />
              </section>
            ) : <NoResults rule={settled} read={read} env={env} scope={scope} conditions={groups} onChange={(r) => setRule(r)} onScope={() => setScope('all')} onClear={() => { setEvery(false); setRule({ ...NEW_RULE, scope: rule.scope }); }} />}
          </>
        )}
      </main>

      {sheet === 'filter' && <FilterSheet value={rule.filters} onChange={(filters) => change({ filters })} env={env} mine={scope === 'mine'} perPrint={perPrint} count={idle ? undefined : rows.length} onClose={() => setSheet('')} onClear={() => change({ filters: NO_FILTERS, any: [], not: [] })}
        groups={{ any: rule.any, not: rule.not, onAny: (any) => change({ any }), onNot: (not) => change({ not }) }} />}
      {sheet === 'sort' && <SortSheet sort={rule.sort} desc={rule.desc} onSort={(sort, desc) => change({ sort, desc })} layout={layout} onLayout={(l) => { if (l !== 'names') setLayout(l); }} mine={scope === 'mine'} priced onClose={() => setSheet('')} />}
      {sheet === 'help' && <Help onTry={(text) => { typed(text); setSheet(''); }} onClose={() => setSheet('')} />}
      {sheet === 'save' && <SaveSheet rule={rule} env={env} onGoal={() => { setSheet(''); setGoal(goalFrom(rows, perPrint)); }} onClose={(made) => { setSheet(''); if (made) go(`search/${made}`); }} />}
      {sheet === 'use' && (
        <Sheet title="Use this list" onClose={() => setSheet('')}>
          <p className="hint">{counted} from this search{copies.length > 0 && `, and ${plural(copies.reduce((n, e) => n + e.qty, 0), 'copy', 'copies')} you own`}.</p>
          {copies.length > 0 && <MenuItem icon="pin" detail="Where your copies are, in the order of your shelf" onClick={() => setSheet('pick')}>Pick list</MenuItem>}
          {copies.length > 0 && <MenuItem icon="tag" detail="Put private tags on your copies, or take them off" onClick={() => setSheet('tag')}>Tag these copies</MenuItem>}
          {rows.length <= 2000 && <MenuItem icon="star" detail="A checklist that fills in as you log cards" onClick={() => { setSheet(''); setGoal(goalFrom(rows, perPrint)); }}>Make a goal of it</MenuItem>}
          <MenuItem icon="list" detail="One line per card, with set and number" onClick={() => { void copyText(printingsText(rows.map((r) => r.print)), 'List copied'); setSheet(''); }}>Copy as text</MenuItem>
          <MenuItem icon="download" detail="For Excel, Numbers or Google Sheets" onClick={() => { void giveFile(`card-list-${new Date().toISOString().slice(0, 10)}.csv`, printingsCsv(rows.map((r) => r.print), env.ownedPrints), 'text/csv'); setSheet(''); }}>Spreadsheet (CSV)</MenuItem>
        </Sheet>
      )}
      {sheet === 'tag' && <TagSheet ids={copies.map((e) => e.id)} onClose={() => setSheet('')} />}
      {sheet === 'pick' && <PickSheet title={saved?.name ?? 'your search'} from={copies} onClose={() => setSheet('')} />}
      {sheet === 'menu' && saved && <SavedMenu saved={saved} env={env} onClose={() => setSheet('')} onDelete={() => setSheet('delete')} onHelp={() => setSheet('help')} />}
      {sheet === 'delete' && saved && <Confirm title={`Delete ${saved.name}?`} danger action={saved.shelf ? 'Delete Smart Binder' : 'Delete search'} onClose={() => setSheet('')} onConfirm={() => { const undo = save([], [saved.id]); go(saved.shelf ? '' : 'search', { replace: true }); say(`Deleted ${saved.name}`, 'Undo', undo); }}>This only deletes the search. Your cards and binders stay as they are.</Confirm>}
      {where && <Copies row={where} env={env} onClose={() => setWhere(undefined)} />}
      {goal && <GoalSheet start={goal} onClose={(id) => { setGoal(undefined); if (id) go(`goal/${id}`); }} />}
    </>
  );
}
const goalFrom = (rows: Row[], perPrint: boolean): Partial<Goal> => ({ count: perPrint ? 'prints' : 'cards', list: rows.map((r) => refOf(r.print)) });

// Before searching -------------------------------------------------------------------------------------------

function Home({ scope, dest, onAdd, onPurpose, onRule, onEvery }: { scope: string; dest?: Dest; onAdd: () => void; onPurpose: (id: string) => void; onRule: (r: Rule) => void; onEvery: () => void }) {
  const env = useEnv();
  const { searches, entries, decks } = useData();
  useCloud();
  const recent = useRecent();
  const pinned = [...searches].slice(0, 3);
  const n = scope === 'mine' ? entries.length : decks.length, q = dest ? `?to=${destText(dest)}` : '';
  return (
    <>
      <section>
        <h2>Add cards</h2>
        <div className="action-row"><Button kind="main" icon="scan" onClick={() => go(`scan${q}`)}>Scan cards</Button>{!dest && <Button icon="plus" onClick={onAdd}>Add by name</Button>}<Button icon="upload" onClick={() => go(`import${q}`)}>Import a list</Button></div>
        {dest && <p className="hint">Type a name above, then tap Add beside each card.</p>}
      </section>
      {!dest && scope !== 'all' && n > 0 && <Button onClick={onEvery}>{scope === 'mine' ? 'Show everything in my collection' : 'Show every card in my decks'}</Button>}
      <section>
        <h2>Explore by purpose</h2>
        <div className="purposes">{PURPOSES.map((p) => <button type="button" key={p.id} onClick={() => onPurpose(p.id)}><PurposeIcon name={p.icon!} /><span>{p.name}</span></button>)}</div>
      </section>
      {searches.length > 0 && (
        <section>
          <div className="section-head"><h2>Saved searches</h2><Button kind="quiet" label="See all saved searches" onClick={() => go('searches')}>See all</Button></div>
          <div className="plain-list">{pinned.map((s) => <SavedRow key={s.id} saved={s} env={env} />)}</div>
        </section>
      )}
      {recent.list.length > 0 ? (
        <section>
          <div className="section-head"><h2>Recent searches</h2><Button kind="quiet" label="Clear recent searches" onClick={clearRecent}>Clear</Button></div>
          <div className="plain-list">{recent.list.slice(0, 5).map((r, i) => <button type="button" key={i} className="plain-row" onClick={() => onRule(r)}><span>{ruleName(r, env)}</span><small>{SCOPE[r.scope.in]}</small><Icon name="chevron" size={18} /></button>)}</div>
        </section>
      ) : (
        <section>
          <h2>Try a search</h2>
          <div className="plain-list">{EVERYDAY.slice(0, 4).map(([q]) => <button type="button" key={q} className="plain-row" onClick={() => onRule({ ...NEW_RULE, text: q })}><span>{q[0].toUpperCase() + q.slice(1)}</span><Icon name="chevron" size={18} /></button>)}</div>
        </section>
      )}
      <p className="hint">{recent.off ? 'Recent searches aren’t being kept.' : 'Recent searches stay on this device. They’re never shared.'} <button type="button" className="link" onClick={() => keepRecent(!!recent.off)}>{recent.off ? 'Keep them' : 'Stop keeping them'}</button></p>
    </>
  );
}
const SCOPE = { all: '', mine: 'My collection', decks: 'My decks' } as const;

function SavedRow({ saved, env }: { saved: Saved; env: QueryEnv }) {
  const rule = readRule(saved.rule), paused = rule && openRule(rule, env).stopped;
  return <button type="button" className="plain-row" onClick={() => go(`search/${saved.id}`)}><span>{saved.pinned && <span className="sr">Pinned. </span>}{saved.name}</span><small>{paused ? 'Paused' : saved.shelf ? 'Smart Binder' : rule ? env.decks?.find((d) => d.id === rule.scope.deck)?.name ?? SCOPE[rule.scope.in] : ''}</small><Icon name="chevron" size={18} /></button>;
}

export function Searches() {
  const env = useEnv();
  const { searches } = useData();
  return (
    <>
      <Header title="Saved searches" backTo="search" />
      <main>
        {searches.length ? <div className="plain-list">{searches.map((s) => <SavedRow key={s.id} saved={s} env={env} />)}</div>
          : <Empty title="No saved searches yet" action={<Button kind="main" icon="search" onClick={() => go('search')}>Search</Button>}>Search for something, then tap Save search. It stays up to date as your collection changes.</Empty>}
      </main>
    </>
  );
}

function Help({ onTry, onClose }: { onTry: (q: string) => void; onClose: () => void }) {
  const list = (l: [string, string][]) => <dl>{l.map(([q, d]) => <div key={q}><dt><button type="button" onClick={() => onTry(q)}>{q}</button></dt><dd>{d}</dd></div>)}</dl>;
  return (
    <Sheet title="Ways to search" onClose={onClose}>
      <div className="search-help">
        <p>Type a name, or say what you want in a few words. Tap an example to try it.</p>
        {list(EVERYDAY)}
        <h3>Search terms</h3>
        <p>For exact control, use terms. They follow Scryfall’s, plus a few for your own cards.</p>
        {list(TERMS)}
      </div>
    </Sheet>
  );
}

// Results ----------------------------------------------------------------------------------------------------

/** Narrower kinds of the one purpose being searched for. */
function Narrow({ rule, read, onPick }: { rule: Rule; read: ReadRule; onPick: (from: string, to: string) => void }) {
  const ids = [...rule.filters.purposes, ...(read.reading.kind === 'phrase' ? read.reading.parts.flatMap((p) => /^role:([\w-]+)$/.exec(p.query)?.[1] ?? []) : [])];
  const at = ids.length === 1 ? ids[0] : undefined, p: Purpose | undefined = at ? parentOf(at) : undefined;
  if (!at || !p) return null;
  return (
    <div className="narrow" role="group" aria-label={`Kinds of ${p.name.toLowerCase()}`}>
      {[{ id: p.id, name: `All ${p.name.toLowerCase()}` }, ...p.kinds].map((k) => <Chip key={k.id} on={k.id === at} onClick={() => k.id !== at && onPick(at, k.id)}>{k.name}</Chip>)}
    </div>
  );
}

function Results({ width, dest, rows, layout, perPrint, scope, env, price, why, onOpen, onWhere, oneDeck }: { /** What to say each one costs, when that's the order they're in. */ price?: (r: Row) => string; /** How narrow a card may get. */ width: number; dest?: Dest; rows: Row[]; layout: Layout; perPrint: boolean; scope: string; env: QueryEnv; why?: (c: Card) => string; onOpen: (r: Row) => void; onWhere: (r: Row) => void; oneDeck: boolean }) {
  const own = (r: Row) => (r.entries ? copiesIn(r) : (perPrint ? env.ownedPrints?.get(r.print.id) : env.owned?.get(r.card.oid)) ?? 0);
  const keyOf = (r: Row) => String(r.print.index), data = useData(), wide = useWide() > 0, seen = useRoute().seen;
  const isOpen = (r: Row) => !!seen?.startsWith(`card/${r.card.oid}`) && (!perPrint || seen.includes(`p=${r.print.id}`)), drag = wide ? { onDrag: (r: Row, e: DragEvent) => startDrag(e, [{ card: r.card, print: r.print }]), onStep: (to: number) => { if (seen) go(`card/${rows[to].card.oid}?p=${rows[to].print.id}`, { quiet: true }); } } : {};
  if (layout === 'grid') return <Virtual key="g" {...drag} items={rows} keyOf={keyOf} minWidth={width} gap={WALL.gap} rowHeight={(w) => w * 1.397 + 30 * remScale()} render={(r) => <CardTile row={r} price={price?.(r)} showSet={perPrint} count={own(r)} own={scope === 'all' && data.entries.length ? own(r) : undefined} open={isOpen(r)} onClick={() => onOpen(r)} />} />;
  const tall = !!why || !!price || rows.some((r) => r.match || (r.inDecks && perPrint));
  return (
    <div className={tall ? 'tall-rows' : undefined}>
      <Virtual key={tall ? 't' : 'l'} {...drag} items={rows} keyOf={keyOf} rowHeight={(tall ? 92 : 76) * remScale()} render={(r) => {
        const n = own(r), at = places(r, env), single = r.entries?.length === 1 ? entryLine(r.entries[0]) : '';
        const picked = r.inDecks?.some((x) => x.picked);
        const line = r.inDecks ? <>
            {(r.match || perPrint) && (picked ? <PrintLine print={r.print} /> : <span>No printing picked</span>)}
            {r.match && <span>Matches {r.match.set.code.toUpperCase()} #{r.match.number}</span>}
            <span className="row-where">{r.inDecks.map((x) => `${oneDeck ? '' : `${x.deck.name}: `}${BOARD_NAME[x.board]} ${x.qty}`).join(', ')}</span></>
          : at.length ? <span className="print-line">{perPrint && <PrintLine print={r.print} />}<span className="row-where">{at.length > 1 ? `${at.length} locations` : at[0]}{single && `, ${single}`}</span></span>
          : <><PrintLine print={r.print} /></>;
        const kept = !at.length && !r.inDecks ? env.placeOf?.(r.card.oid, perPrint ? r.print.id : undefined) : undefined;
        return (
          <CardRow card={r.card} print={r.print} open={isOpen(r)} onClick={() => onOpen(r)}
            sub={<>{line}{kept && <span className="row-where">{kept}</span>}{price && <span className="row-price">{price(r)}</span>}{why && <span className="row-why">{why(r.card)}</span>}</>}
            end={dest ? (() => {
                const have = countIn(dest, r.print, perPrint, data), name = r.card.name.split(' // ')[0], where = destName(dest, data);
                return <Button icon="plus" disabled={dest.in !== 'collection' && dest.gone} label={`Add ${name}${perPrint ? `, ${r.print.set.name} ${r.print.number},` : ''} to ${where}${have ? `, ${have} there` : ''}`} onClick={() => { const { undo, wants } = addOne(dest, r.print, perPrint); say(`Added ${name}${wants}`, 'Undo', undo); }}>{have ? `${have} in` : 'Add'}</Button>;
              })() : at.length > 1 ? <button type="button" className="where-btn" aria-label={`${plural(n, 'copy', 'copies')} of ${r.card.name} in ${at.length} locations. Show them.`} onClick={() => onWhere(r)}><span className="qty">{n}×</span><Icon name="pin" size={18} /></button>
              : scope === 'decks' ? <span className={n ? 'own-note' : 'own-note muted'}>{n ? `Own ${n}` : 'Not owned'}</span>
              : n ? <span className="qty"><span aria-hidden="true">{n}×</span><span className="sr">{plural(n, 'copy', 'copies')} owned</span></span> : null} />
        );
      }} />
    </div>
  );
}

function Copies({ row, env, onClose }: { row: Row; env: QueryEnv; onClose: () => void }) {
  const [entry, setEntry] = useState<Entry>();
  if (entry) return <LocateSheet entry={entry} onClose={onClose} />;
  return (
    <Sheet title={`Where ${row.card.name.split(' // ')[0]} is`} onClose={onClose}>
      <div>{row.entries!.map((e) => {
        const p = env.db.printById(e.print) ?? row.print, at = whereText(env.binderName!(e.binder), e.place) || env.binderName!(e.binder);
        return <CardRow key={e.id} card={row.card} print={p} onClick={() => setEntry(e)} sub={<><PrintLine print={p} /><span className="row-where">{at}</span>{[entryLine(e), ...tagNames(e, env.tags ?? [])].some(Boolean) && <span>{[entryLine(e), ...tagNames(e, env.tags ?? [])].filter(Boolean).join(', ')}</span>}</>} end={<span className="qty">{e.qty}×</span>} />;
      })}</div>
      <p className="hint">Tap one to find it or choose its place.</p>
    </Sheet>
  );
}

/** Says which condition is in the way, and offers to drop it. Nothing is widened until the user chooses to. */
function NoResults({ rule, read, env, scope, conditions, onChange, onScope, onClear }: { rule: Rule; read: ReadRule; env: QueryEnv; scope: string; conditions: ReturnType<typeof conditionsOf>; onChange: (r: Rule) => void; onScope: () => void; onClear: () => void }) {
  const near = useMemo(() => (read.reading.kind === 'name' && rule.text.trim() ? nameIndex(env.db).match(rule.text, 4).filter((m) => m.score > 0.55 && simple(m.card.name) !== simple(rule.text)) : []), [read, rule, env]);
  const easier = useMemo(() => {
    const out: { label: string; rule: Rule; n: number }[] = [];
    let next: Rule | undefined;
    const g = conditionsOf(rule, read, env, (r) => { next = r; });
    for (const c of [...g.all, ...(g.any.length === 1 ? g.any : []), ...g.not].slice(0, 8)) {
      c.take();
      const o = openRule(next!, env);
      if (isBlank(next!) || o.stopped) continue;
      const n = searchIn(next!.scope, o.compiled, env, { printings: next!.printings }).length;
      if (n) out.push({ label: c.label, rule: next!, n });
    }
    return out.sort((a, b) => a.n - b.n).slice(0, 3);
  }, [rule, read, env]);
  // Nothing in the decks is that printing, but the cards may be there as another one.
  const loose = useMemo(() => {
    const next = { ...rule, printings: false, text: rule.text.replace(/\s*\bunique:\w+/gi, '') };
    if (scope !== 'decks' || same(next, rule)) return undefined;
    const o = openRule(next, env), n = o.stopped || isBlank(next) ? 0 : searchIn(next.scope, o.compiled, env).length;
    return n ? { n, rule: next } : undefined;
  }, [rule, env, scope]);
  const data = getData();
  if (scope === 'mine' && !data.entries.length) return <Empty title="Nothing logged yet" action={<><Button kind="main" icon="scan" onClick={() => go('scan')}>Scan cards</Button><Button onClick={onScope}>Search all cards</Button></>}>Your collection is empty, so there’s nothing to look through here.</Empty>;
  if (scope === 'decks' && !data.decks.length) return <Empty title="No decks yet" action={<><Button kind="main" icon="decks" onClick={() => go('decks')}>Go to decks</Button><Button onClick={onScope}>Search all cards</Button></>}>Build a deck, then search inside it here.</Empty>;
  const some = conditions.all.length + conditions.any.length + conditions.not.length > 0;
  return (
    <Empty title={scope === 'mine' ? 'No owned copies match' : scope === 'decks' ? 'Nothing in your decks matches' : 'No cards match'} action={<>
      {loose && <Button kind="main" onClick={() => onChange(loose.rule)}>Show {plural(loose.n, 'card')} in other printings</Button>}
      {scope !== 'all' && <Button kind={loose ? undefined : 'main'} onClick={onScope}>Search all cards</Button>}
      {easier.map((e) => <Button key={e.label} onClick={() => onChange(e.rule)}>Without “{e.label}”: {plural(e.n, 'card')}</Button>)}
      {near.map((m) => <Button key={m.card.oid} onClick={() => onChange({ ...rule, text: m.card.name })}>{m.card.name}</Button>)}
      <Button kind="quiet" onClick={onClear}>Clear everything</Button>
    </>}>
      {loose ? 'Your decks have the card, but not that printing of it.' : near.length ? 'Did you mean one of these?' : easier.length ? 'One condition is ruling everything out.' : some ? 'Try taking out a condition.' : scope !== 'all' ? 'Your other filters stay as they are.' : 'Check the spelling.'}
    </Empty>
  );
}

/** A deck or binder the search relied on is gone. It waits for another rather than quietly finding something else. */
function Missing({ rule, read, env, onChange }: { rule: Rule; read: ReadRule; env: QueryEnv; onChange: (r: Rule) => void }) {
  const kind = read.compiled.missing[0], list = (kind === 'deck' ? env.decks : kind === 'tag' ? env.tags : env.binders) ?? [];
  const ids = [...`${read.query} ${rule.scope.deck ? `deck:${rule.scope.deck}` : ''}`.matchAll(/\b(deck|fits|binder|tag):([0-9a-f-]{36})/gi)].filter((m) => (/^(deck|fits)$/i.test(m[1]) ? 'deck' : m[1].toLowerCase()) === kind && !list.some((x) => x.id === m[2])).map((m) => m[2]);
  const gone = ids[0];
  const swap = (to: string) => onChange(readRule(JSON.parse(JSON.stringify(rule).replaceAll(gone, to)))!);
  const drop = () => {
    const keep = (l: string[]) => l.filter((q) => !q.includes(gone));
    onChange({ ...rule, any: keep(rule.any), not: keep(rule.not), filters: { ...rule.filters, ...(rule.filters.deck === gone ? { deck: '' } : {}), ...(rule.filters.fits === gone ? { fits: '' } : {}), tags: rule.filters.tags.filter((t) => t !== gone) }, scope: rule.scope.deck === gone ? { in: 'decks' } : rule.scope, text: rule.text.replace(new RegExp(`-?(deck|fits|binder|tag):${gone}`, 'gi'), '').trim() });
  };
  return (
    <div className="notice">
      <p><b>This search is paused.</b> {gone ? `It uses a ${kind} that was deleted.` : read.compiled.problems[0]}</p>
      {gone && list.length > 0 && <Select label={`Use another ${kind}`} value="" onChange={(v) => v && swap(v)} options={[['', `Choose a ${kind}`], ...list.map((x) => [x.id, x.name] as const)]} />}
      {gone && <Button onClick={drop}>Take that condition out</Button>}
    </div>
  );
}

// Saving -----------------------------------------------------------------------------------------------------

function SaveSheet({ rule: asked, saved, env, onGoal, onClose }: { rule: Rule; saved?: Saved; env: QueryEnv; onGoal?: () => void; onClose: (made?: string) => void }) {
  const rule = useMemo(() => pinTags(asked, env), [asked, env]);
  const suggested = ruleName(rule, env).slice(0, 60) || 'My search';
  const [name, setName] = useState(saved?.name ?? '');
  const [shelf, setShelf] = useState(!!saved?.shelf);
  const [pinned, setPinned] = useState(saved ? !!saved.pinned : false);
  const [cover, setCover] = useState(saved?.cover ?? 'vesper');
  const title = name.trim() || (saved?.name ?? suggested);
  const submit = () => {
    const s: Saved = { id: saved?.id ?? newId(), kind: 'search', name: title, rule, ...(pinned ? { pinned: true } : {}), ...(shelf ? { shelf: true, cover } : {}), added: saved?.added ?? Date.now() };
    if (saved && !saveEdited(saved, s)) { say(`${saved.name} was deleted in another tab or on another phone, so nothing was saved`); onClose(); return; }
    if (!saved) save([s]);
    if (!saved) { remember(rule); keepFor(`search-${s.id}-rule`, rule); }
    say(shelf ? 'Smart Binder saved' : 'Search saved');
    onClose(s.id);
  };
  return (
    <Sheet title={saved ? 'Edit saved search' : 'Save search'} onClose={() => onClose()} footer={<Button kind="main" wide onClick={submit}>Save</Button>}>
      <Field label="Name">{(id) => <input id={id} value={name} maxLength={60} placeholder={suggested} onChange={(e) => setName(e.target.value)} />}</Field>
      <div>
        <label className="check"><input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} /><span>Keep it at the top of Search</span></label>
        <label className="check"><input type="checkbox" checked={shelf} onChange={(e) => setShelf(e.target.checked)} /><span>Show it with my binders, as a Smart Binder</span></label>
      </div>
      {shelf && <><p className="hint">A Smart Binder shows whatever matches right now. Your cards stay in the binders they’re in.</p><CoverPicker value={cover} color="#23858a" onChange={setCover} /></>}
      <p className="hint">A saved search follows your collection, so a list of missing cards gets shorter as you log them.{onGoal && ' A goal keeps the whole list and ticks cards off.'}</p>
      {onGoal && <Button icon="star" onClick={onGoal}>Make a goal instead</Button>}
    </Sheet>
  );
}

function SavedMenu({ saved, env, onClose, onDelete, onHelp }: { saved: Saved; env: QueryEnv; onClose: () => void; onDelete: () => void; onHelp: () => void }) {
  const [edit, setEdit] = useState(false);
  if (edit) return <SaveSheet rule={saved.rule} saved={saved} env={env} onClose={onClose} />;
  return (
    <Sheet title={saved.name} onClose={onClose}>
      <MenuItem icon="edit" detail="Name, cover, and where it shows" onClick={() => setEdit(true)}>Edit</MenuItem>
      <MenuItem icon="star" onClick={() => { save([{ ...saved, pinned: saved.pinned ? undefined : true }]); say(saved.pinned ? 'Unpinned' : 'Pinned'); onClose(); }}>{saved.pinned ? 'Unpin' : 'Pin'}</MenuItem>
      <MenuItem icon="search" onClick={onHelp}>Syntax help</MenuItem>
      <MenuItem icon="trash" danger detail="Your cards stay as they are" onClick={onDelete}>{saved.shelf ? 'Delete Smart Binder' : 'Delete search'}</MenuItem>
    </Sheet>
  );
}

/** How many cards a Smart Binder holds right now, or undefined while it's paused. */
export function useSmartCount(saved: Saved): number | undefined {
  const env = useEnv();
  return useMemo(() => {
    const rule = readRule(saved.rule), read = rule && openRule(rule, env);
    return !read || read.stopped ? undefined : searchIn(rule.scope, read.compiled, env, { printings: rule.printings }).length;
  }, [saved.rule, env]);
}
