import { megabytes } from '../core/artwork.ts';
import { keepArt, useArt } from '../store/artwork.ts';
import { artSize } from '../ui/artwork.tsx';
import { useEffect, useRef, useState } from 'react';
import { pendingCount, useCloud } from '../store/cloud.ts';
import { usePeople } from '../store/people.ts';
import { readBackup, type ReadBackup } from '../core/restore.ts';
import { listSafety, type SafetyCopy } from '../store/safety.ts';
import { storeCards, updateCards } from '../core/loader.ts';
import { changedSince, useData } from '../store/store.ts';
import { ago, protection, syncLine } from '../core/protection.ts';
import { Icon } from '../ui/icons.tsx';
import { useApp } from '../ui/app-context.ts';
import { Button, Header, MenuItem, plural, say, Sheet } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';
import { setWide, useMediaFits, wantsWide } from '../ui/wide.ts';
import { backupRecord, checkBackup, saveBackup, type Checked } from '../ui/backup.ts';
import { checkOffline, type Offline } from '../ui/offline.ts';
import { keepReader, releaseReader, startReader } from '../scan/reader.ts';
import { RestorePanel } from './Import.tsx';
import { NoticeSettings } from '../ui/notices.tsx';
import { AccountSettings } from './Account.tsx';

declare const __VERSION__: string;

export function Settings() {
  const { meta } = useApp();
  const data = useData();
  const cloud = useCloud(), { people } = usePeople();
  const [checking, setChecking] = useState(false);
  const [side, setSide] = useState(wantsWide), fits = useMediaFits();
  const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const pending = pendingCount();
  const [safety, setSafety] = useState<SafetyCopy[]>([]);
  const [restoring, setRestoring] = useState<ReadBackup>();
  const [kept, setKept] = useState<boolean>();
  useEffect(() => { setRestoring(undefined); void listSafety(cloud.ownerId ?? null).then(setSafety); void navigator.storage?.persisted?.().then(setKept).catch(() => {}); }, [data.epoch, cloud.ownerId]);
  const { made, checked, gen } = backupRecord();
  const art = useArt();
  const safe = protection({ problem: data.problem, full: data.full, configured: cloud.configured, signedIn: !!cloud.session, sync: cloud.sync, pending, lastSync: cloud.lastSync, lastTry: cloud.lastTry, made, checked, since: checked ? changedSince(gen ?? checked) : 0 }, ago);
  const check = useRef<HTMLInputElement>(null);
  const [checkedFile, setCheckedFile] = useState<Checked>();
  const status = syncLine(cloud, pending);
  return (
    <>
      <Header title="Settings" backTo="" />
      <main className="settings">
        {!installed && ios && <section className="panel"><h2>Put it on your Home Screen</h2><p>In Safari, tap the Share button, then Add to Home Screen. It opens full screen, works offline, and iOS is less likely to clear your cards.</p></section>}
        {cloud.session ? <AccountSettings /> : <section><h2>Account</h2><MenuItem icon="account" detail={cloud.configured ? 'Sign in or create an account' : 'Not set up for this copy of the app'} onClick={() => go('account')}>Your account</MenuItem></section>}
        <NoticeSettings />
        <section>
          <h2>Keeping your cards safe</h2>
          <dl className="safety">{([['On this device', safe.here], ['In your account', safe.account], ['In a backup file', safe.file]] as const).map(([name, l]) => l && <div key={name}><dt><Icon name={l.ok ? 'check' : l.fine ? 'download' : 'warn'} size={18} />{name}</dt><dd>{l.text}</dd></div>)}</dl>
          {data.problem === 'save' && artSize(art) > 0 && <Button onClick={() => void keepArt([], new Set())}>Remove saved artwork to free {megabytes(artSize(art))}</Button>}
          {kept === false && !cloud.session && <p className="hint">{/iP(hone|ad|od)/.test(navigator.userAgent) || navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform) ? 'iOS' : 'Your browser'} may clear this device’s copy if space runs low or the app goes unused, so keep a backup file somewhere else.</p>}
          <MenuItem icon="download" detail="Cards, binders and decks in one file, including your notes" onClick={() => void saveBackup()}>Save a full backup</MenuItem>
          <MenuItem icon="check" detail="Opens the file and compares it with this device. Nothing is changed." onClick={() => check.current!.click()}>Check a saved backup</MenuItem>
          <input ref={check} type="file" accept=".json,application/json" aria-label="Backup file to check" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setCheckedFile(checkBackup(await f.text())); }} />
          {checkedFile && <p className={checkedFile.ok ? 'ok' : 'problem'} role="status">{checkedFile.text}</p>}
          {checkedFile?.lists.map((l) => <details key={l.title} open={checkedFile.lists.length === 1 || l.items.length <= 5}><summary>{l.title}: {l.items.length.toLocaleString()}</summary><ul>{l.items.slice(0, 100).map((x, i) => <li key={i}>{x}</li>)}{l.items.length > 100 && <li>and {(l.items.length - 100).toLocaleString()} more</li>}</ul></details>)}
          <MenuItem icon="upload" detail="Shows what will change first. You can also bring in a list from another app." onClick={() => go('import')}>Restore a backup or import</MenuItem>
          <MenuItem icon="history" detail="Take back a change, or bring back something you deleted" onClick={() => go('history')}>History</MenuItem>
          {safety.map((c) => <MenuItem key={c.made} icon="collection" detail={`${plural(c.cards, 'card')}, ${new Date(c.made).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`} onClick={() => setRestoring(readBackup(c.text) ?? undefined)}>{c.why}</MenuItem>)}
        </section>
        <OfflineReady />
        {fits && <section><h2>Layout</h2><label className="check"><input type="checkbox" checked={side} onChange={(e) => { setWide(e.target.checked); setSide(e.target.checked); }} /><span>Side by side<small>Binders and decks on the left, and the open card on the right. Turn it off for the same layout as a phone.</small></span></label></section>}
        <section>
          <h2>Card database</h2>
          <p>{meta.counts.cards.toLocaleString()} cards and {meta.counts.prints.toLocaleString()} paper printings, from {new Date(meta.updated).toLocaleDateString(undefined, { dateStyle: 'long' })}. Digital-only cards are left out.</p>
          <Button disabled={checking} onClick={async () => { setChecking(true); try { if (await updateCards(meta)) say('New cards downloaded', 'Reload', () => location.reload()); else say('You have the latest cards'); } catch (e) { say((e as Error).message); } setChecking(false); }}>{checking ? 'Checking' : 'Check for new cards'}</Button>
        </section>
        <section className="about">
          <h2>About</h2>
          <p>Formerly MTG Archive. Deckhold is unofficial Fan Content permitted under the Fan Content Policy. Not approved or endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.</p>
          <p>Card data, images and community tags come from <a href="https://scryfall.com" target="_blank" rel="noreferrer">Scryfall</a>, which is not connected with this app. Card photos are read on your device and never uploaded.</p>
          <p>Version {__VERSION__}</p>
        </section>
      </main>
      {restoring && <Sheet title="Restore a saved copy" onClose={() => setRestoring(undefined)}><RestorePanel backup={restoring} onDone={() => setRestoring(undefined)} /></Sheet>}
    </>
  );
}

/** Says what will work without a connection, and lets the user fix what won't. */
function OfflineReady() {
  const art = useArt();
  const [now, setNow] = useState<Offline>();
  const [busy, setBusy] = useState<'' | 'cards' | 'scanner'>('');
  const [bad, setBad] = useState('');
  const look = () => checkOffline().then(setNow);
  useEffect(() => { void look(); const t = setTimeout(() => void look(), 4000); return () => clearTimeout(t); }, []);
  const run = async (what: 'cards' | 'scanner', f: () => Promise<unknown>) => { setBusy(what); setBad(''); try { await f(); } catch (e) { setBad((e as Error).message || 'That couldn’t be stored on this device.'); } await look(); setBusy(''); };
  if (!now) return null;
  const search = now.app && now.cards;
  return (
    <section>
      <h2>Without a connection</h2>
      <ul className="format-list">
        <li><span>Search, collection and decks</span>{search ? <span className="ok">Ready</span> : now.cards ? <span className="muted">Close and reopen the app once</span> : <Button disabled={!!busy} onClick={() => void run('cards', storeCards)}>{busy === 'cards' ? 'Storing' : 'Store the cards'}</Button>}</li>
        <li><span>Scanner</span>{now.scanner ? <span className="ok">Ready</span> : <Button disabled={!!busy || !now.app} onClick={() => void run('scanner', async () => { keepReader(); await startReader(); releaseReader(); })}>{busy === 'scanner' ? 'Storing' : 'Store it, about 7 MB'}</Button>}</li>
      </ul>
      {bad && <p className="problem" role="alert">{bad}</p>}
      <div><MenuItem icon="photo" detail={art.decks.length ? `${plural(art.decks.length, 'deck')}, ${megabytes(artSize(art))}` : 'Keep the pictures of decks you choose'} onClick={() => go('artwork')}>Deck artwork</MenuItem></div>
      <p className="hint">Card pictures you’ve seen recently also stay available.</p>
    </section>
  );
}
