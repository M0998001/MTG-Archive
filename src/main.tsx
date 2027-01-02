import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { loadCards, updateCards, type LoadedDB } from './core/loader.ts';
import { startCloud, useCloud } from './store/cloud.ts';
import { FINISH_BIT, type Finish } from './core/cards.ts';
import { setFits } from './store/merge.ts';
import { getData, loadStore, retrySave, save, useData } from './store/store.ts';
import { printOf, refOf } from './core/resolve.ts';
import type { CardDB } from './core/cards.ts';
import type { Item } from './store/types.ts';
import { saveBackup } from './ui/backup.ts';
import { AppContext } from './ui/app-context.ts';
import { Icon, type IconName } from './ui/icons.tsx';
import { Button, cx, Empty, Header, say, Toasts } from './ui/parts.tsx';
import { go, useRoute, closeCard } from './ui/router.ts';
import { BinderPage, Collection } from './screens/Collection.tsx';
import { Search, Searches } from './screens/Search.tsx';
import { CardPage } from './screens/CardPage.tsx';
import { DeckPage } from './screens/DeckPage.tsx';
import { Decks } from './screens/Decks.tsx';
import { Scan } from './screens/Scan.tsx';
import { Stats } from './screens/Stats.tsx';
import { Settings } from './screens/Settings.tsx';
import { GoalPage, Goals } from './screens/Goals.tsx';
import { DeckHistory, History } from './screens/History.tsx';
import { Value } from './screens/Value.tsx';
import { Import } from './screens/Import.tsx';
import { ArtworkPage } from './screens/Artwork.tsx';
import { watchArt } from './store/artwork.ts';
import { BuildPage } from './screens/Build.tsx';
import { UpgradePage } from './screens/Upgrade.tsx';
import { PreconsPage } from './screens/Precons.tsx';
import { PickPage } from './screens/Pick.tsx';
import { ComparePage } from './screens/Compare.tsx';
import { FrameGuard, Rail, Side, type Area } from './ui/frame.tsx';
import { DeskKeys, SideRest } from './ui/desk.tsx';
import { Beside, giveUpWide, useWide } from './ui/wide.ts';
import { Tags } from './screens/Tags.tsx';
import { Account, FriendPage } from './screens/Account.tsx';
import { usePeople } from './store/people.ts';
import './store/extras.ts';
import { tableAt, useTable } from './store/groups.ts';
import { PlayPage } from './screens/Play.tsx';
import { SharingPage } from './screens/Sharing.tsx';
import { GroupPage } from './screens/Groups.tsx';
import { ReportPage } from './screens/Report.tsx';
import { TablePage } from './screens/Table.tsx';
import { Wants } from './screens/Wants.tsx';
import { Welcome } from './ui/welcome.tsx';
import { TradePage, TradesPage } from './screens/Trade.tsx';
import { listenForNotices } from './store/notices.ts';
import { useWaits } from './ui/waits.ts';
import { FromFriendPage, SharedPage } from './screens/SharedPage.tsx';

/** The playtest pilots know thousands of cards, which is more than the rest of the app together. They arrive once everything else is up. */
const playtest = () => import('./screens/Playtest.tsx');
const Playtest = lazy(() => playtest().then((m) => ({ default: m.Playtest })));

const STATS: Area = ['stats', 'Stats', 'stats', ['stats', 'value']];
const TABS: Area[] = [
  ['', 'Collection', 'grid', ['', 'binder', 'settings', 'history', 'goals', 'goal', 'tags', 'pick', 'artwork', 'import', 'wants']],
  ['decks', 'Decks', 'decks', ['decks', 'deck', 'build', 'compare', 'precons', 'upgrade']],
  ['scan', 'Scan', 'scan', ['scan']],
  ['search', 'Search', 'search', ['search', 'searches', 'card']],
  ['play', 'Play', 'playtest', ['play', 'playtest', 'group', 'report', 'table']],
  ['account', 'Account', 'account', ['account', 'friends', 'friend', 'trade', 'trades', 'add', 'with', 'join', 'sharing']],
];

/** A card from its address, which is either the page's own or the one open beside the page. */
function Card({ at }: { at: string }) {
  const [path, query] = at.split('?'), q = new URLSearchParams(query), oid = path.split('/')[1] ?? '', get = (k: string) => q.get(k) || undefined, deck = get('d'), line = get('l');
  return <CardPage key={`${oid}/${get('e') ?? ''}`} oid={oid} printId={get('p')} side={get('side')} to={get('to')} entry={get('e')} line={deck && line ? { deck, at: line } : undefined} />;
}

/** Pages made of cards keep the column for one free, so the page doesn't shift when a card is opened. */
const CARDS = ['', 'binder', 'deck', 'decks', 'search', 'goal', 'shared', 'with'];
/**
 * The page, with the rail and the open card around it when there's room. The page always sits in the same spot, so making the window
 * narrower or wider never loses what was being done in it.
 */
function Frame() {
  const route = useRoute(), wide = useWide(), { epoch } = useData(), { seen } = route, at = route.path[0] ?? '';
  const full = wide > 0, side = full && (!!seen || (wide > 1 && CARDS.includes(at)));
  const fail = () => { giveUpWide(); say('The side-by-side layout ran into a problem, so it’s off for now'); };
  return (
    <div className={side ? 'frame has-side' : 'frame'}>
      {full && <FrameGuard key="rail" onFail={fail}><Rail areas={[...TABS, STATS]} /></FrameGuard>}
      <div key="page" className={CARDS.includes(at) ? 'page page-cards' : 'page'} hidden={!full && !!seen}>{/* A new epoch means another account or none, so nothing open on screen may carry over. */}<Guard key={epoch} at={route.key}><Screen /></Guard></div>
      {(side || seen) && (
        <Side key="side" wide={full}>
          <Beside.Provider value={full}><Guard key={epoch} at={seen ?? ''}>{seen ? <Card at={seen} /> : <FrameGuard onFail={fail}><SideRest /></FrameGuard>}</Guard></Beside.Provider>
        </Side>
      )}
      {!full && <Dock key="tabs" />}
      {full && <FrameGuard key="desk" onFail={fail}><DeskKeys /></FrameGuard>}
    </div>
  );
}

function Screen() {
  const r = useRoute();
  const [a = '', b = ''] = r.path;
  switch (a) {
    case '': return <Collection />;
    case 'binder': return <BinderPage key={b} id={b} />;
    case 'value': return <Value card={r.params.get('card') ?? undefined} />;
    case 'artwork': return <ArtworkPage />;
    case 'build': return <BuildPage />;
    case 'upgrade': return <UpgradePage key={b} id={b} />;
    case 'precons': return <PreconsPage />;
    case 'tags': return <Tags />;
    case 'wants': return <Wants />;
    case 'pick': return <PickPage />;
    case 'goals': return <Goals />;
    case 'goal': return <GoalPage key={b} id={b} />;
    case 'search': return <Search id={b || undefined} to={r.params.get('to') ?? undefined} />;
    case 'searches': return <Searches />;
    case 'card': return <Card at={r.key} />;
    case 'compare': return <ComparePage a={r.params.get('a') ?? undefined} b={r.params.get('b') ?? undefined} />;
    case 'decks': return <Decks />;
    case 'deck': return <DeckPage key={b} id={b} />;
    case 'scan': return <Scan to={r.params.get('to') ?? (r.params.has('b') ? `binder:${r.params.get('b')}` : undefined)} />;
    case 'playtest': return <Suspense fallback={<><Header title="Playtest" backTo="play" /><main><p className="hint" role="status">Getting the pilots ready…</p></main></>}><Playtest key={r.params.get('deck') ?? ''} deck={r.params.get('deck') ?? undefined} /></Suspense>;
    case 'play': return <PlayPage />;
    case 'sharing': return <SharingPage />;
    case 'stats': return <Stats />;
    case 'settings': return <Settings />;
    case 'history': return r.params.has('deck') ? <DeckHistory key={r.params.get('deck')} id={r.params.get('deck')!} /> : <History />;
    case 'import': return <Import to={r.params.get('to') ?? undefined} />;
    case 'shared': return <SharedPage key={b} token={b} />;
    case 'with': return <FromFriendPage key={r.path.join('/')} owner={b} kind={r.path[2] ?? ''} target={r.path[3] ?? null} />;
    case 'account': case 'friends': return <Account />;
    case 'trades': return <TradesPage />;
    case 'trade': return <TradePage key={b} name={b} />;
    case 'friend': return <FriendPage key={b} name={b} />;
    case 'add': return <Account key={b} add={b} />;
    case 'join': return <Account key={b} join={b} />;
    case 'group': return <GroupPage key={b} id={b} />;
    case 'report': return <ReportPage key={r.key} id={b} game={r.params.get('game') ?? undefined} table={r.params.has('table')} waiting={r.params.get('waiting') ?? undefined} />;
    case 'table': return <TablePage key={b} id={b} />;
    default: return <><Header title="Not found" backTo="" /><main><Empty title="There’s nothing at this address" action={<Button onClick={() => go('', { replace: true })}>Go to your collection</Button>} /></main></>;
  }
}

/** On a phone, statistics open from the collection, so that's the place that stays marked. */
function Dock() {
  const { path } = useRoute(), at = path[0] ?? '', here = STATS[3].includes(at) ? '' : at, waits = useWaits(), table = useTable();
  // A game in progress has the whole screen.
  if (table && path.join('/') === tableAt(table)) return null;
  return (
    <nav className="dock" aria-label="Main">
      {TABS.map(([to, label, icon, has]) => (
        <button type="button" key={label} className={to === 'scan' ? 'dock-scan' : undefined} aria-label={to === 'scan' ? 'Scan cards' : waits[to] ? `${label}, ${waits[to]} waiting` : undefined} aria-current={has.includes(here) ? 'page' : undefined} onClick={() => go(to)}>
          <Icon name={icon} size={to === 'scan' ? 26 : 23} />{to !== 'scan' && <span>{label}</span>}{waits[to] > 0 && <span className="badge" aria-hidden="true">{waits[to]}</span>}
        </button>
      ))}
    </nav>
  );
}

class Guard extends Component<{ children: ReactNode; at: string }, { error?: Error; at: string }> {
  state: { error?: Error; at: string } = { at: this.props.at };
  static getDerivedStateFromError = (error: Error) => ({ error });
  static getDerivedStateFromProps = (p: { at: string }, s: { at: string }) => (p.at === s.at ? null : { at: p.at, error: undefined });
  render() {
    if (!this.state.error) return this.props.children;
    return <><Header title="Something broke" backTo="" /><main><Empty title="This screen ran into a problem" action={<Button kind="main" onClick={() => location.reload()}>Reload</Button>}>Your cards are safe. Details: {this.state.error.message}</Empty></main></>;
  }
}

/** Stays up until every change is on the device, because a message that fades is easy to miss. */
function Unsaved() {
  const { problem, full } = useData();
  if (problem !== 'save') return null;
  return (
    <div className="notice notice-bad unsaved" role="alert">
      <p><b>Your latest changes aren’t saved on this device.</b> {full ? 'It’s out of storage. Free some space, then try again.' : 'Try again, or save a backup before you close the app.'}</p>
      <div className="action-row"><Button kind="main" onClick={() => void retrySave()}>Try again</Button><Button onClick={() => void saveBackup()}>Save backup</Button></div>
    </div>
  );
}

/** Note each card's name next to its id, for cards logged before the app did that itself. */
function addNames(db: CardDB) {
  const d = getData();
  const out: Item[] = d.entries.flatMap((e) => { const p = e.name ? undefined : printOf(db, e); return p ? [{ ...e, ...refOf(p) }] : []; });
  for (const k of d.decks) if (k.cards.some((c) => !c.name && db.card(c.oid))) out.push({ ...k, cards: k.cards.map((c) => (c.name ? c : { ...c, name: db.card(c.oid)?.name })) });
  if (out.length) save(out, [], true);
}

function App() {
  const [db, setDb] = useState<LoadedDB>();
  const [progress, setProgress] = useState(0);
  const [bad, setBad] = useState('');
  const { ready, problem } = useData();
  const { resetting, notice } = useCloud();

  const load = () => { setBad(''); loadCards((d, t) => setProgress(d / t)).then((d) => { setFits((print, finish) => { const p = d.db.printById(print); return p && !!(p.finishes & FINISH_BIT[finish as Finish]); }); setDb(d); }).catch((e) => setBad(e.message ?? String(e))); };
  useEffect(load, []);
  useEffect(() => {
    if (!db) return;
    // Look for new cards a little after start-up, so it never slows down opening the app.
    const t = setTimeout(() => { updateCards(db.meta).then((n) => { if (n) say('New cards are ready', 'Reload', () => location.reload()); }).catch(() => {}); }, 4000);
    return () => clearTimeout(t);
  }, [db]);
  useEffect(() => { if (db && ready) addNames(db.db); }, [db, ready]);
  useEffect(() => { if (resetting || notice) go('account', { replace: true }); }, [resetting, notice]);

  if (problem === 'load') {
    return (
      <div className="loading"><h1><img src="brand/wordmark-on-dark.svg" width={495} height={100} alt="Deckhold" /></h1>
        <p role="alert">Your saved cards couldn’t be opened, so editing is off to keep them safe. Close any other tabs with the app and try again. Private Browsing also blocks saving.</p>
        <Button kind="main" onClick={() => location.reload()}>Try again</Button>
      </div>
    );
  }
  if (!db || !ready) {
    return (
      <div className="loading">
        <h1><img src="brand/wordmark-on-dark.svg" width={495} height={100} alt="Deckhold" /></h1>
        {bad ? <><p>{navigator.onLine ? bad : 'You’re offline. Connect once to download the card database, and after that it works anywhere.'}</p><Button kind="main" onClick={load}>Try again</Button></>
          : <p role="status">{progress > 0 && progress < 1 ? `Downloading every paper card, ${Math.round(progress * 100)}%` : progress >= 1 ? 'Sorting the cards' : 'Opening your archive'}</p>}
        {progress > 0 && !bad && <progress value={progress} max={1} aria-label="Download" />}
      </div>
    );
  }
  return (
    <AppContext.Provider value={db}>
      <Frame />
      <Unsaved />
      <Welcome />
      <Toasts />
    </AppContext.Provider>
  );
}

/**
 * Follow the text size set on the iPhone, within limits the layout can hold. Elsewhere the browser's own size applies.
 * Very large sizes stop at one and three quarters, where names still fit beside their pictures.
 */
function fitText() {
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;visibility:hidden;font:-apple-system-body';
  if (!probe.style.font) return;
  document.body.append(probe);
  const size = parseFloat(getComputedStyle(probe).fontSize);
  probe.remove();
  if (size) document.documentElement.style.fontSize = `${Math.min(28, Math.max(16, size))}px`;
}
fitText();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') fitText(); });

void navigator.storage?.persist?.().catch(() => {});
loadStore().finally(() => void startCloud());
createRoot(document.getElementById('root')!).render(<App />);

watchArt();
listenForNotices((url) => { closeCard(); go(url); });
addEventListener('added-twice', (e) => { const n = (e as CustomEvent<number>).detail; say(`${n === 1 ? 'A scanned card was' : `${n} scanned cards were`} added on two of your devices. Check for doubles.`, 'History', () => go('history')); });
// Fetched early anyway, so it's there with no connection and still fits this version after an update.
setTimeout(() => void playtest().catch(() => {}), 6000);
if ('serviceWorker' in navigator && location.hostname !== 'localhost') {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) say('The app was updated', 'Reload', () => location.reload()); });
}
