import { useEffect, useState } from 'react';
import { deleteAccount, deleteShare, listShares, pendingCount, sendReset, setPassword, shareUrl, signIn, signOut, signUp, sync, useCloud, type Share } from '../store/cloud.ts';
import { backup } from '../core/exporters.ts';
import { updateCards } from '../core/loader.ts';
import { useData } from '../store/store.ts';
import { useApp } from '../ui/app-context.ts';
import { Button, Confirm, Field, giveFile, Header, MenuItem, plural, say, Segmented, Sheet } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';

const ago = (t?: number) => { if (!t) return 'not yet'; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${plural(m, 'minute')} ago` : m < 1440 ? `${plural(Math.round(m / 60), 'hour')} ago` : new Date(t).toLocaleDateString(); };

function SignIn() {
  const { entries, decks } = useData();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [bad, setBad] = useState('');
  const run = async (f: () => Promise<void>) => { setBusy(true); setBad(''); setNote(''); try { await f(); } catch (e) { setBad((e as Error).message); } setBusy(false); };
  const submit = () => run(async () => {
    if (mode === 'in') { await signIn(email, pw); say('Signed in'); }
    else if (await signUp(email, pw)) say('Account created');
    else { setNote('Check your email for a confirmation link, then sign in here.'); setMode('in'); }
  });
  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <Segmented label="Account" value={mode} onChange={setMode} options={[['in', 'Sign in'], ['up', 'Create account']]} />
      <Field label="Email">{(id) => <input id={id} type="email" autoComplete="email" inputMode="email" autoCapitalize="none" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
      <Field label="Password" hint={mode === 'up' ? 'At least 8 characters.' : undefined}>{(id) => <input id={id} type="password" autoComplete={mode === 'up' ? 'new-password' : 'current-password'} required minLength={mode === 'up' ? 8 : undefined} value={pw} onChange={(e) => setPw(e.target.value)} />}</Field>
      {bad && <p className="problem" role="alert">{bad}</p>}
      {note && <p className="ok" role="status">{note}</p>}
      {entries.length + decks.length > 0 && <p className="hint">What you’ve logged on this device will be added to the account.</p>}
      <Button type="submit" kind="main" wide disabled={busy}>{busy ? 'One moment' : mode === 'in' ? 'Sign in' : 'Create account'}</Button>
      {mode === 'in' && <Button kind="quiet" disabled={busy} onClick={() => void run(async () => { if (!email) { setBad('Type your email above first.'); return; } await sendReset(email); setNote('If that email has an account, a reset link is on its way.'); })}>Forgot password</Button>}
    </form>
  );
}

function NewPassword() {
  const [pw, setPw] = useState('');
  const [bad, setBad] = useState('');
  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); setPassword(pw).then(() => say('Password changed')).catch((x) => setBad(x.message)); }}>
      <h2>Choose a new password</h2>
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
  const cloud = useCloud();
  const [sheet, setSheet] = useState<'' | 'out' | 'delete'>('');
  const [checking, setChecking] = useState(false);
  const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const pending = pendingCount();
  const status = { off: '', idle: `Synced ${ago(cloud.lastSync)}`, syncing: 'Syncing', offline: 'Offline. Changes are saved here and will sync later.', error: cloud.error ?? 'Couldn’t sync' }[cloud.sync];
  return (
    <>
      <Header title="Settings" backTo="" />
      <main className="settings">
        {!installed && ios && <section className="panel"><h2>Put it on your Home Screen</h2><p>In Safari, tap the Share button, then Add to Home Screen. It opens full screen, works offline, and iOS is less likely to clear your cards.</p></section>}
        {cloud.resetting ? <NewPassword /> : cloud.session ? (
          <section>
            <h2>Account</h2>
            <p>{cloud.session.email}</p>
            <p className={cloud.sync === 'error' ? 'problem' : 'hint'} role="status">{status}</p>
            <div className="action-row"><Button onClick={() => void sync()} disabled={cloud.sync === 'syncing'}>Sync now</Button><Button onClick={() => setSheet('out')}>Sign out</Button></div>
            <h2>Shared links</h2><Links />
          </section>
        ) : cloud.configured ? (
          <section><h2>Account</h2><p>Sign in to keep your collection safe in the cloud, use it on other devices, and share it with a link.</p>{cloud.error && <p className="problem">{cloud.error}</p>}<SignIn /></section>
        ) : (
          <section><h2>Account</h2><p>Accounts, syncing and share links aren’t set up for this copy of the app yet. Everything else works, and your cards are saved on this device. The README in the GitHub repository explains the setup.</p></section>
        )}
        <section>
          <h2>Your data</h2>
          <MenuItem icon="download" detail="Cards, binders and decks in one file" onClick={() => void giveFile(`mtg-archive-backup-${new Date().toISOString().slice(0, 10)}.json`, backup(data.entries, data.binders, data.decks), 'application/json')}>Save a full backup</MenuItem>
          <MenuItem icon="upload" detail="Restore a backup, or bring in a list from another app" onClick={() => go('import')}>Import</MenuItem>
        </section>
        <section>
          <h2>Card database</h2>
          <p>{meta.counts.cards.toLocaleString()} cards and {meta.counts.prints.toLocaleString()} paper printings, from {new Date(meta.updated).toLocaleDateString(undefined, { dateStyle: 'long' })}. Digital-only cards are left out.</p>
          <Button disabled={checking} onClick={async () => { setChecking(true); try { if (await updateCards(meta)) say('New cards downloaded', 'Reload', () => location.reload()); else say('You have the latest cards'); } catch (e) { say((e as Error).message); } setChecking(false); }}>{checking ? 'Checking' : 'Check for new cards'}</Button>
        </section>
        <section className="about">
          <h2>About</h2>
          <p>MTG Archive is unofficial Fan Content permitted under the Fan Content Policy. Not approved or endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.</p>
          <p>Card data, images and community tags come from <a href="https://scryfall.com" target="_blank" rel="noreferrer">Scryfall</a>, which is not connected with this app. Card photos are read on your device and never uploaded.</p>
        </section>
        {cloud.session && <section><MenuItem icon="trash" danger detail="Removes your account and everything stored in it" onClick={() => setSheet('delete')}>Delete account</MenuItem></section>}
      </main>
      {sheet === 'out' && <Confirm title="Sign out?" action="Sign out" danger={pending > 0} onClose={() => setSheet('')} onConfirm={() => { void signOut().then(() => say('Signed out')); }}>{pending > 0 ? `${plural(pending, 'change')} on this device ${pending === 1 ? 'hasn’t' : 'haven’t'} synced yet and will be lost. Sync first to keep ${pending === 1 ? 'it' : 'them'}.` : 'Your collection stays in your account. It’s removed from this device until you sign in again.'}</Confirm>}
      {sheet === 'delete' && <DeleteAccount onClose={() => setSheet('')} />}
    </>
  );
}

function DeleteAccount({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('');
  const [bad, setBad] = useState('');
  return (
    <Sheet title="Delete your account?" onClose={onClose} footer={<Button kind="danger" wide disabled={text.trim().toLowerCase() !== 'delete'} onClick={() => { deleteAccount().then(() => { say('Account deleted'); onClose(); }).catch((e) => setBad(e.message)); }}>Delete account and all data</Button>}>
      <p>This erases your collection, binders, decks and shared links from the cloud and from this device. It can’t be undone. Save a full backup first if you might want them back.</p>
      <Field label="Type delete to confirm">{(id) => <input id={id} autoCapitalize="none" value={text} onChange={(e) => setText(e.target.value)} />}</Field>
      {bad && <p className="problem">{bad}</p>}
    </Sheet>
  );
}
