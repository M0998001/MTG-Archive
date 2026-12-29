import { megabytes } from '../core/artwork.ts';
import { keepArt, useArt } from '../store/artwork.ts';
import { artSize } from '../ui/artwork.tsx';
import { useEffect, useRef, useState } from 'react';
import { deleteAccount, deleteShare, forget, listShares, pendingCount, sendReset, setPassword, shareUrl, signIn, signOut, signUp, sync, useCloud, type Share } from '../store/cloud.ts';
import { NAME_HINT, usePeople, wantUsername } from '../store/people.ts';
import { readBackup, type ReadBackup } from '../core/restore.ts';
import { listSafety, type SafetyCopy } from '../store/safety.ts';
import { storeCards, updateCards } from '../core/loader.ts';
import { changedSince, useData } from '../store/store.ts';
import { protection } from '../core/protection.ts';
import { Icon } from '../ui/icons.tsx';
import { useApp } from '../ui/app-context.ts';
import { Button, Confirm, Field, Header, MenuItem, plural, say, Segmented, Sheet } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';
import { setWide, useMediaFits, wantsWide } from '../ui/wide.ts';
import { backupRecord, checkBackup, saveBackup, type Checked } from '../ui/backup.ts';
import { checkOffline, type Offline } from '../ui/offline.ts';
import { keepReader, releaseReader, startReader } from '../scan/reader.ts';
import { loadTray } from '../scan/tray.ts';
import { RestorePanel } from './Import.tsx';

declare const __VERSION__: string;

const ago = (t?: number) => { if (!t) return 'not yet'; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${plural(m, 'minute')} ago` : m < 1440 ? `${plural(Math.round(m / 60), 'hour')} ago` : new Date(t).toLocaleDateString(); };

export function SignIn({ start = 'in' }: { start?: 'in' | 'up' }) {
  const { entries, decks } = useData();
  const cloud = useCloud();
  const copies = entries.reduce((n, e) => n + e.qty, 0);
  const guest = !cloud.owner && copies + decks.length > 0;
  const [add, setAdd] = useState(true);
  const [mode, setMode] = useState<'in' | 'up'>(start);
  const [name, setName] = useState('');
  const [email, setEmail] = useState(cloud.owner ?? '');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [bad, setBad] = useState('');
  const run = async (f: () => Promise<void>) => { setBusy(true); setBad(''); setNote(''); try { await f(); } catch (e) { setBad((e as Error).message); } setBusy(false); };
  const submit = () => run(async () => {
    if (mode === 'in') { await signIn(email, pw, add ? 'add' : 'aside'); say('Signed in'); }
    else { await wantUsername(email, name); if (await signUp(email, pw, add ? 'add' : 'aside')) say('Account created'); else { setNote('Check your email for a confirmation link, then sign in here.'); setMode('in'); } }
  });
  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <Segmented label="Account" value={mode} onChange={setMode} options={[['in', 'Sign in'], ['up', 'Create account']]} />
      <Field label="Email">{(id) => <input id={id} type="email" autoComplete="email" inputMode="email" autoCapitalize="none" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
      {mode === 'up' && <Field label="Username" hint={`What friends find you by. ${NAME_HINT}`}>{(id) => <input id={id} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} required maxLength={20} value={name} onChange={(e) => setName(e.target.value.trim())} />}</Field>}
      <Field label="Password" hint={mode === 'up' ? 'At least 8 characters.' : undefined}>{(id) => <input id={id} type="password" autoComplete={mode === 'up' ? 'new-password' : 'current-password'} required minLength={mode === 'up' ? 8 : undefined} value={pw} onChange={(e) => setPw(e.target.value)} />}</Field>
      {bad && <p className="problem" role="alert">{bad}</p>}
      {note && <p className="ok" role="status">{note}</p>}
      {guest && (
        <fieldset className="filter-group"><legend>This device has {plural(copies, 'card')} and {plural(decks.length, 'deck')} that aren’t in any account.</legend>
          <label className="check"><input type="radio" name="guest" checked={add} onChange={() => setAdd(true)} /><span>Add them to {email.trim() || 'this account'}</span></label>
          <label className="check"><input type="radio" name="guest" checked={!add} onChange={() => setAdd(false)} /><span>Set them aside as a copy on this device</span></label>
        </fieldset>
      )}
      <Button type="submit" kind="main" wide disabled={busy}>{busy ? 'One moment' : mode === 'in' ? 'Sign in' : 'Create account'}</Button>
      {mode === 'in' && <Button kind="quiet" disabled={busy} onClick={() => void run(async () => { if (!email) { setBad('Type your email above first.'); return; } await sendReset(email); setNote('If that email has an account, a reset link is on its way.'); })}>Forgot password</Button>}
    </form>
  );
}

function NewPassword({ email }: { email: string }) {
  const [pw, setPw] = useState('');
  const [bad, setBad] = useState('');
  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); setPassword(pw).then(() => say('Password changed. Sign in with the new one.')).catch((x) => setBad(x.message)); }}>
      <h2>Choose a new password</h2>
      <p>For {email}. This won’t change the cards on this device.</p>
      <Field label="New password" hint="At least 8 characters.">{(id) => <input id={id} type="password" autoComplete="new-password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} />}</Field>
      {bad && <p className="problem" role="alert">{bad}</p>}
      <Button type="submit" kind="main" wide>Save password</Button>
    </form>
  );
}

const SHARE_KIND = { collection: 'Whole collection', binder: 'Binder', deck: 'Deck' } as const;
function Links() {
  const data = useData();
  const [list, setList] = useState<Share[]>();
  const [bad, setBad] = useState('');
  useEffect(() => { listShares().then(setList).catch((e) => setBad(e.message)); }, []);
  if (bad) return <p className="problem">{bad}</p>;
  if (!list?.length) return <p className="hint">{list ? 'Nothing is shared right now.' : 'Loading your links.'}</p>;
  const nameOf = (s: Share) => (s.kind === 'binder' ? data.binders : data.decks as { id: string; name: string }[]).find((x) => x.id === s.target)?.name ?? (s.kind === 'collection' ? '' : 'deleted');
  return <ul className="format-list">{list.map((s) => <li key={s.token}><a className="link" href={shareUrl(s.token)}>{SHARE_KIND[s.kind]}{nameOf(s) && `: ${nameOf(s)}`}</a><Button kind="quiet" onClick={() => { deleteShare(s.token).then(() => { setList(list.filter((x) => x !== s)); say('Link turned off'); }).catch((e) => setBad(e.message)); }}>Stop sharing</Button></li>)}</ul>;
}

export function Settings() {
  const { meta } = useApp();
  const data = useData();
  const cloud = useCloud(), { people } = usePeople();
  const [sheet, setSheet] = useState<'' | 'out' | 'delete' | 'remove'>('');
  const [checking, setChecking] = useState(false);
  const [side, setSide] = useState(wantsWide), fits = useMediaFits();
  const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const pending = pendingCount(), waiting = loadTray(cloud.ownerId).length;
  const [safety, setSafety] = useState<SafetyCopy[]>([]);
  const [restoring, setRestoring] = useState<ReadBackup>();
  const [kept, setKept] = useState<boolean>();
  useEffect(() => { setRestoring(undefined); void listSafety(cloud.ownerId ?? null).then(setSafety); void navigator.storage?.persisted?.().then(setKept).catch(() => {}); }, [data.epoch, cloud.ownerId]);
  const { made, checked, gen } = backupRecord();
  const art = useArt();
  const safe = protection({ problem: data.problem, full: data.full, configured: cloud.configured, signedIn: !!cloud.session, sync: cloud.sync, pending, lastSync: cloud.lastSync, lastTry: cloud.lastTry, made, checked, since: checked ? changedSince(gen ?? checked) : 0 }, ago);
  const check = useRef<HTMLInputElement>(null);
  const [checkedFile, setCheckedFile] = useState<Checked>();
  const status = { off: '', idle: `Synced ${ago(cloud.lastSync)}`, syncing: 'Syncing', waiting: `${plural(pending, 'change')} still to send`, offline: 'Offline. Changes are saved here and will sync later.', error: cloud.error ?? 'Couldn’t sync' }[cloud.sync];
  return (
    <>
      <Header title="Settings" backTo="" />
      <main className="settings">
        {!installed && ios && <section className="panel"><h2>Put it on your Home Screen</h2><p>In Safari, tap the Share button, then Add to Home Screen. It opens full screen, works offline, and iOS is less likely to clear your cards.</p></section>}
        <section>
          <h2>Keeping your cards safe</h2>
          <dl className="safety">{([['On this device', safe.here], ['In your account', safe.account], ['In a backup file', safe.file]] as const).map(([name, l]) => l && <div key={name}><dt><Icon name={l.ok ? 'check' : 'warn'} size={18} />{name}</dt><dd>{l.text}</dd></div>)}</dl>
          {data.problem === 'save' && artSize(art) > 0 && <Button onClick={() => void keepArt([], new Set())}>Remove saved artwork to free {megabytes(artSize(art))}</Button>}
          {kept === false && !cloud.session && <p className="hint">iOS may clear this device’s copy if space runs low or the app goes unused, so keep a backup file somewhere else.</p>}
          <MenuItem icon="download" detail="Cards, binders and decks in one file, including your notes" onClick={() => void saveBackup()}>Save a full backup</MenuItem>
          <MenuItem icon="check" detail="Opens the file and compares it with this device. Nothing is changed." onClick={() => check.current!.click()}>Check a saved backup</MenuItem>
          <input ref={check} type="file" accept=".json,application/json" aria-label="Backup file to check" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setCheckedFile(checkBackup(await f.text())); }} />
          {checkedFile && <p className={checkedFile.ok ? 'ok' : 'problem'} role="status">{checkedFile.text}</p>}
          {checkedFile?.lists.map((l) => <details key={l.title} open={checkedFile.lists.length === 1 || l.items.length <= 5}><summary>{l.title}: {l.items.length.toLocaleString()}</summary><ul>{l.items.slice(0, 100).map((x, i) => <li key={i}>{x}</li>)}{l.items.length > 100 && <li>and {(l.items.length - 100).toLocaleString()} more</li>}</ul></details>)}
          <MenuItem icon="upload" detail="Shows what will change first. You can also bring in a list from another app." onClick={() => go('import')}>Restore a backup or import</MenuItem>
          <MenuItem icon="history" detail="Take back a change, or bring back something you deleted" onClick={() => go('history')}>History</MenuItem>
          {safety.map((c) => <MenuItem key={c.made} icon="collection" detail={`${plural(c.cards, 'card')}, ${new Date(c.made).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`} onClick={() => setRestoring(readBackup(c.text) ?? undefined)}>{c.why}</MenuItem>)}
        </section>
        {cloud.resetting ? <NewPassword email={cloud.resetting} /> : cloud.session ? (
          <section>
            <h2>Account</h2>
            <p>{people?.username && <><b>{people.username}</b><br /></>}{cloud.session.email}</p>
            <p className={cloud.sync === 'error' ? 'problem' : 'hint'} role="status">{status}</p>
            <div className="action-row"><Button onClick={() => void sync()} disabled={cloud.sync === 'syncing'}>Sync now</Button><Button onClick={() => setSheet('out')}>Sign out</Button></div>
            <MenuItem icon="friends" detail={people && !people.username ? 'Choose a username so friends can find you' : people?.incoming.length ? `${plural(people.incoming.length, 'request')} waiting` : 'Your username, your friends and what you share'} onClick={() => go('friends')}>Friends</MenuItem>
            <h2>Shared links</h2><Links />
          </section>
        ) : cloud.configured ? (
          <section><h2>Account</h2><p>Sign in to keep your collection safe in the cloud, use it on other devices, and share it with friends.</p>{cloud.error && <p className="problem">{cloud.error}</p>}{cloud.notice && <p className="ok" role="status">{cloud.notice}</p>}<SignIn key={cloud.owner} />
            {cloud.owner && <div className="notice"><p>The cards on this device belong to {cloud.owner}.{pending > 0 && ` ${plural(pending, 'change')} ${pending === 1 ? 'hasn’t' : 'haven’t'} synced yet.`} Sign in to that account to keep syncing.</p><Button onClick={() => setSheet('remove')}>Remove them from this device</Button></div>}</section>
        ) : (
          <section><h2>Account</h2><p>Accounts, syncing and share links aren’t set up for this copy of the app yet. Everything else works, and your cards are saved on this device. The README in the GitHub repository explains the setup.</p></section>
        )}
        <OfflineReady />
        {fits && <section><h2>Layout</h2><label className="check"><input type="checkbox" checked={side} onChange={(e) => { setWide(e.target.checked); setSide(e.target.checked); }} /><span>Side by side<small>Binders and decks on the left, and the open card on the right. Turn it off for the same layout as a phone.</small></span></label></section>}
        <section>
          <h2>Card database</h2>
          <p>{meta.counts.cards.toLocaleString()} cards and {meta.counts.prints.toLocaleString()} paper printings, from {new Date(meta.updated).toLocaleDateString(undefined, { dateStyle: 'long' })}. Digital-only cards are left out.</p>
          <Button disabled={checking} onClick={async () => { setChecking(true); try { if (await updateCards(meta)) say('New cards downloaded', 'Reload', () => location.reload()); else say('You have the latest cards'); } catch (e) { say((e as Error).message); } setChecking(false); }}>{checking ? 'Checking' : 'Check for new cards'}</Button>
        </section>
        <section className="about">
          <h2>About</h2>
          <p>MTG Archive is unofficial Fan Content permitted under the Fan Content Policy. Not approved or endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.</p>
          <p>Card data, images and community tags come from <a href="https://scryfall.com" target="_blank" rel="noreferrer">Scryfall</a>, which is not connected with this app. Card photos are read on your device and never uploaded.</p>
          <p>Version {__VERSION__}</p>
        </section>
        {cloud.session && <section><MenuItem icon="trash" danger detail="Removes your account and everything stored in it" onClick={() => setSheet('delete')}>Delete account</MenuItem></section>}
      </main>
      {sheet === 'out' && <Confirm title="Sign out?" action="Sign out" danger={pending + waiting > 0} onClose={() => setSheet('')} onConfirm={() => { void signOut().then(() => say('Signed out')); }}>{pending > 0 ? `${plural(pending, 'change')} on this device ${pending === 1 ? 'hasn’t' : 'haven’t'} synced yet and will be lost. Sync first to keep ${pending === 1 ? 'it' : 'them'}.` : 'Your collection stays in your account. It’s removed from this device until you sign in again.'}{waiting > 0 && ` ${plural(waiting, 'scanned card')} you haven’t added yet will be cleared too.`}</Confirm>}
      {sheet === 'remove' && <Confirm title="Remove these cards from this device?" danger action="Remove" onClose={() => setSheet('')} onConfirm={() => { void forget().then(() => say('Removed from this device')); }}>{pending > 0 ? `${plural(pending, 'change')} made here never reached the account and will be lost. Save a full backup first if you want ${pending === 1 ? 'it' : 'them'}.` : 'Everything is still in the account. Sign in there to get it back.'}</Confirm>}
      {restoring && <Sheet title="Restore a saved copy" onClose={() => setRestoring(undefined)}><RestorePanel backup={restoring} onDone={() => setRestoring(undefined)} /></Sheet>}
      {sheet === 'delete' && <DeleteAccount onClose={() => setSheet('')} />}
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

function DeleteAccount({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('');
  const [bad, setBad] = useState('');
  return (
    <Sheet title="Delete your account?" onClose={onClose} footer={<Button kind="danger" wide disabled={text.trim().toLowerCase() !== 'delete'} onClick={() => { deleteAccount().then(() => { say('Account deleted'); onClose(); }).catch((e) => setBad(e.message)); }}>Delete account and all data</Button>}>
      <p>This erases your collection, binders, decks, username, friends and shared links from the cloud and from this device. It can’t be undone. Save a full backup first if you might want them back.</p>
      <Field label="Type delete to confirm">{(id) => <input id={id} autoCapitalize="none" value={text} onChange={(e) => setText(e.target.value)} />}</Field>
      {bad && <p className="problem">{bad}</p>}
    </Sheet>
  );
}
