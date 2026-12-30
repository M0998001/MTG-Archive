import { useEffect, useState } from 'react';
import { deleteAccount, deleteShare, forget, listShares, pendingCount, sendReset, setPassword, shareUrl, signIn, signOut, signUp, sync, useCloud, type Share } from '../store/cloud.ts';
import { syncLine } from '../core/protection.ts';
import { scansUnsent } from '../store/extras.ts';
import { acceptFriend, askFriend, blockPerson, dropFriend, friendPath, inviteUrl, loadPeople, NAME_HINT, usePeople, wantUsername, type FromFriend, type Grant, type Match, type People } from '../store/people.ts';
import { useData } from '../store/store.ts';
import { Button, Confirm, Empty, Field, Header, IconButton, MenuItem, plural, say, Segmented, shareLink, Sheet } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';
import { ShareSheet } from '../ui/share-sheet.tsx';
import { GroupList, JoinCard, useInvitedTo } from './Groups.tsx';
import { matchCount } from './Wants.tsx';
import { useDB } from '../ui/app-context.ts';
import { CardRow } from '../ui/cards-ui.tsx';
import { Icon } from '../ui/icons.tsx';
import { spotText, useShown, VisibilitySheet } from '../ui/visibility.tsx';
import { useWide } from '../ui/wide.ts';
import { UsernameForm } from '../ui/username.tsx';

export const ICON = { collection: 'collection', binder: 'grid', deck: 'decks' } as const;
export const KIND = { collection: 'Whole collection', binder: 'Binder', deck: 'Deck' } as const;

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

/** The account, the friends it has, and what they show each other. `add` is the username in an invite link, and `join` the code in a playgroup's. */
export function Account({ add, join }: { add?: string; join?: string }) {
  const cloud = useCloud(), wide = useWide() > 0;
  return (
    <>
      <Header top title="Account" actions={!wide && <IconButton icon="gear" label="Settings" onClick={() => go('settings')} />} />
      <main className="friends">
        {!cloud.ready ? <p className="hint" role="status">One moment.</p> : !cloud.configured ? <Empty title="Accounts aren’t switched on">{navigator.onLine ? 'They need the cloud setup described in this app’s README. Your cards are saved on this device.' : 'You’re offline. Your cards are saved on this device.'}</Empty>
          : cloud.resetting ? <NewPassword email={cloud.resetting} /> : cloud.session ? <SignedIn add={add} join={join} /> : <SignedOut add={add} join={join} />}
      </main>
    </>
  );
}

function SignedOut({ add, join }: { add?: string; join?: string }) {
  const group = useInvitedTo(join);
  const cloud = useCloud(), pending = pendingCount();
  const [sure, setSure] = useState(false);
  return (
    <>
      <p>{join ? `You’re invited to ${group ?? 'a playgroup'} on MTG Archive. With a free account you can report games there, and see the standings and stats.` : add ? `${add} invited you to MTG Archive. With a free account you can see the cards and decks they share with you, and share yours.` : 'Keep your collection safe in the cloud, use it on every device, and share cards and decks with friends.'}</p>
      {cloud.error && <p className="problem">{cloud.error}</p>}{cloud.notice && <p className="ok" role="status">{cloud.notice}</p>}
      <SignIn key={cloud.owner} start={add || join ? 'up' : 'in'} />
      {cloud.owner && <div className="notice"><p>The cards on this device belong to {cloud.owner}.{pending > 0 && ` ${plural(pending, 'change')} ${pending === 1 ? 'hasn’t' : 'haven’t'} synced yet.`} Sign in to that account to keep syncing.</p><Button onClick={() => setSure(true)}>Remove them from this device</Button></div>}
      {sure && <Confirm title="Remove these cards from this device?" danger action="Remove" onClose={() => setSure(false)} onConfirm={() => { void forget().then(() => say('Removed from this device')); }}>{pending > 0 ? `${plural(pending, 'change')} made here never reached the account and will be lost. Save a full backup first if you want ${pending === 1 ? 'it' : 'them'}.` : 'Everything is still in the account. Sign in there to get it back.'}</Confirm>}
    </>
  );
}

function SignedIn({ add, join }: { add?: string; join?: string }) {
  const cloud = useCloud(), { people, error } = usePeople();
  const [sheet, setSheet] = useState<'' | 'out' | 'delete' | 'name'>('');
  const pending = pendingCount(), waiting = scansUnsent(cloud.ownerId);
  useEffect(() => { void loadPeople(); }, [cloud.session?.userId]);
  return (
    <>
      <section className="me">
        {people?.username && <h2>{people.username}</h2>}
        <p>{cloud.session!.email}</p>
        <p className={cloud.sync === 'error' ? 'problem' : 'hint'} role="status">{syncLine(cloud, pending)}</p>
        <div className="action-row"><Button onClick={() => void sync()} disabled={cloud.sync === 'syncing'}>Sync now</Button>{people?.username && <Button onClick={() => setSheet('name')}>Change username</Button>}</div>
        <p className="hint">Your cards, binders, decks, wants and goals are the same on every device you sign in on. So are tags, saved searches, named deck versions, pick lists and scans you haven’t added yet. Page layouts, recent searches and the list of past changes stay on each device.</p>
      </section>
      {!people ? (error ? <div className="notice"><p>Your friends couldn’t be loaded. {error}</p><Button onClick={() => void loadPeople()}>Try again</Button></div> : <p className="hint" role="status">Loading your friends.</p>)
        : !people.username ? <UsernameForm />
        : <>{join && <JoinCard code={join} />}<Everybody people={people} add={add} /></>}
      <section><h2>Shared links</h2><Links /></section>
      <section><MenuItem icon="close" detail="Your collection stays in your account" onClick={() => setSheet('out')}>Sign out</MenuItem><MenuItem icon="trash" danger detail="Removes your account and everything stored in it" onClick={() => setSheet('delete')}>Delete account</MenuItem></section>
      {sheet === 'out' && <Confirm title="Sign out?" action="Sign out" danger={pending + waiting > 0} onClose={() => setSheet('')} onConfirm={() => { void signOut().then(() => say('Signed out')); }}>{pending > 0 ? `${plural(pending, 'change')} on this device ${pending === 1 ? 'hasn’t' : 'haven’t'} synced yet and will be lost. Sync first to keep ${pending === 1 ? 'it' : 'them'}.` : 'Your collection stays in your account. It’s removed from this device until you sign in again.'}{waiting > 0 && ` ${plural(waiting, 'scanned card')} ${waiting === 1 ? 'that hasn’t' : 'that haven’t'} reached your account will be cleared too.`}</Confirm>}
      {sheet === 'delete' && <DeleteAccount onClose={() => setSheet('')} />}
      {sheet === 'name' && <Sheet title="Change username" onClose={() => setSheet('')}><p>Your friends stay your friends and see the new name. Invite links with the old name stop working.</p><UsernameForm now={people!.username!} onDone={() => setSheet('')} /></Sheet>}
    </>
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

function Everybody({ people, add }: { people: People; add?: string }) {
  const { shared, grants, matches, error } = usePeople(), theirs = matchCount(matches, 'have'), mine = matchCount(matches, 'want');
  const [name, setName] = useState(add ?? '');
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState('');
  const me = people.username!;
  /** Does something, then says how it went. */
  const run = async (f: () => Promise<unknown>, done: string | ((x: any) => string)) => { setBusy(true); setBad(''); try { const x = await f(); say(typeof done === 'string' ? done : done(x)); } catch (e) { setBad((e as Error).message); } setBusy(false); };
  const wants = name.trim().replace(/^@/, '');
  const ask = () => run(async () => { const friends = await askFriend(wants); setName(''); return friends; }, (friends) => (friends ? `You and ${wants} are friends` : `Request sent to ${wants}`));
  return (
    <>
      {people.incoming.length > 0 && <section><h2>Waiting for your answer</h2><ul className="format-list">{people.incoming.map((n) => <li key={n}><b>{n}</b><span className="action-row"><Button disabled={busy} label={`Decline ${n}`} onClick={() => void run(() => dropFriend(n), 'Request declined')}>Decline</Button><Button kind="main" disabled={busy} label={`Accept ${n}`} onClick={() => void run(() => acceptFriend(n), (ok) => (ok ? `You and ${n} are friends` : `${n} took the request back`))}>Accept</Button></span></li>)}</ul></section>}
      <GroupList />
      {people.friends.length > 0 && <section><h2>Friends</h2><div className="friend-list">{people.friends.map((n) => { const of = (way: Match['way']) => matches.filter((m) => m.friend === n && m.way === way).length; return <FriendRow key={n} name={n} detail={friendLine(shared.filter((x) => x.owner === n), of('have'), of('want'))} />; })}</div></section>}
      <form className="add-friend" onSubmit={(e) => { e.preventDefault(); void ask(); }}>
        <Field label="Add a friend by username">{(id) => <input id={id} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={21} value={name} onChange={(e) => { setName(e.target.value); setBad(''); }} />}</Field>
        <Button type="submit" kind="main" disabled={busy || !name.trim()}>Send request</Button>
        <Button icon="share" onClick={() => void shareLink(`Add ${me} on MTG Archive`, inviteUrl(me))}>Send an invite link</Button>
      </form>
      {(bad || error) && <p className="problem" role="alert">{bad || error}</p>}
      {people.friends.length > 0 && <section><h2>Trades</h2><MenuItem icon="heart" detail={theirs + mine ? [theirs > 0 && `Friends have ${plural(theirs, 'card')} you want`, mine > 0 && `They want ${plural(mine, 'card')} you have`].filter(Boolean).join('. ') : 'List what you want, and see which friends have it'} onClick={() => go('wants')}>Wants</MenuItem></section>}
      {!people.friends.length && !people.incoming.length && <Empty title="No friends here yet">Send your invite link, or enter a friend’s username. Once they accept, what you share with each other shows up here.</Empty>}
      <YourShares grants={grants} />
      {people.outgoing.length > 0 && <section><h2>Requests you sent</h2><ul className="format-list">{people.outgoing.map((n) => <li key={n}><span>{n}</span><Button kind="quiet" disabled={busy} label={`Cancel request to ${n}`} onClick={() => void run(() => dropFriend(n), 'Request canceled')}>Cancel</Button></li>)}</ul></section>}
      {people.blocked.length > 0 && <section><h2>Blocked</h2><ul className="format-list">{people.blocked.map((n) => <li key={n}><span>{n}</span><Button kind="quiet" disabled={busy} label={`Unblock ${n}`} onClick={() => void run(() => blockPerson(n, false), `${n} is unblocked`)}>Unblock</Button></li>)}</ul></section>}
    </>
  );
}

/** What a friend is doing here, in a few words. */
function friendLine(items: FromFriend[], theirs: number, mine: number): string {
  const n = (kind: FromFriend['kind']) => items.filter((x) => x.kind === kind).length;
  const shows = [n('collection') > 0 && 'their collection', n('binder') > 0 && plural(n('binder'), 'binder'), n('deck') > 0 && plural(n('deck'), 'deck')].filter(Boolean).join(' and ');
  return [shows ? `Sharing ${shows}` : 'Not sharing anything yet', theirs > 0 && `has ${plural(theirs, 'card')} you want`, mine > 0 && `wants ${plural(mine, 'card')} you have`].filter(Boolean).join(', ');
}
function FriendRow({ name, detail }: { name: string; detail: string }) {
  return (
    <button type="button" className="friend-row" onClick={() => go(`friend/${name}`)}>
      <i aria-hidden="true">{name[0].toUpperCase()}</i><span><b>{name}</b><small>{detail}</small></span><Icon name="chevron" size={20} />
    </button>
  );
}

/** One friend: what they show, and what you could trade. */
export function FriendPage({ name }: { name: string }) {
  const cloud = useCloud(), db = useDB(), { people, shared, matches, error } = usePeople(), [menu, setMenu] = useState(false), [bad, setBad] = useState('');
  useEffect(() => { if (cloud.session) void loadPeople(); }, [cloud.session?.userId, name]);
  const friend = people?.friends.find((n) => n.toLowerCase() === name.toLowerCase());
  if (!friend) return <><Header title={name} backTo="account" /><main>{cloud.session && !people && !error ? <p className="hint" role="status">Loading.</p> : <Empty title={!cloud.session ? 'Sign in to see your friends' : people ? `${name} isn’t on your friends list` : 'This couldn’t be loaded'} action={<Button onClick={() => go('account')}>Go to your account</Button>}>{people ? 'They may have changed their username.' : error}</Empty>}</main></>;
  const items = shared.filter((x) => x.owner === friend), theirs = matches.filter((m) => m.friend === friend && m.way === 'have'), mine = matches.filter((m) => m.friend === friend && m.way === 'want');
  const cards = (l: Match[], says: (m: Match) => string) => l.map((m) => { const card = db.card(m.oid); return card ? <CardRow key={m.oid} card={card} print={db.defaultPrinting(card)} onClick={() => go(`card/${m.oid}`)} sub={<span>{says(m)}</span>} /> : <p key={m.oid}><b>{m.name}</b>, {says(m)}</p>; });
  const run = async (f: () => Promise<unknown>, done: string) => { try { await f(); go('account', { replace: true }); say(done); } catch (e) { setBad((e as Error).message); } };
  return (
    <>
      <Header title={friend} sub="Friend" backTo="account" actions={<IconButton icon="more" label={`Options for ${friend}`} onClick={() => setMenu(true)} />} />
      <main className="friends">
        {bad && <p className="problem" role="alert">{bad}</p>}
        <section><h2>Shared with you</h2>
          {items.length ? items.map((x) => <MenuItem key={friendPath(x)} icon={x.trade ? 'swap' : ICON[x.kind]} detail={x.trade ? 'Trade binder' : x.kind === 'collection' ? undefined : KIND[x.kind]} onClick={() => go(friendPath(x))}>{x.name || KIND[x.kind]}</MenuItem>)
            : <p className="hint">{friend} isn’t sharing anything with you yet. On their Account page, under What friends can see, they can make their collection public to friends.</p>}
        </section>
        {theirs.length > 0 && <section><h2>They have, you want</h2>{cards(theirs, (m) => [...new Set(m.spots.map(spotText))].slice(0, 3).join(', '))}</section>}
        {mine.length > 0 && <section><h2>You have, they want</h2>{cards(mine, (m) => `Wants ${m.qty}`)}</section>}
      </main>
      {menu && <FriendMenu name={friend} onClose={() => setMenu(false)} run={run} />}
    </>
  );
}

function FriendMenu({ name, onClose, run }: { name: string; onClose: () => void; run: (f: () => Promise<unknown>, done: string) => Promise<void> }) {
  const [sure, setSure] = useState<'' | 'drop' | 'block'>('');
  if (sure) return (
    <Confirm title={sure === 'drop' ? `Remove ${name}?` : `Block ${name}?`} danger action={sure === 'drop' ? 'Remove friend' : 'Block'} onClose={onClose} onConfirm={() => void run(() => (sure === 'drop' ? dropFriend(name) : blockPerson(name, true)), sure === 'drop' ? `${name} was removed` : `${name} is blocked`)}>
      You’ll stop seeing each other’s cards and decks. {sure === 'drop' ? 'Either of you can send a new request later.' : 'They can’t send you requests, and aren’t told.'} Links you gave them still work until you turn those off.
    </Confirm>
  );
  return <Sheet title={name} onClose={onClose}><MenuItem icon="close" onClick={() => setSure('drop')}>Remove friend</MenuItem><MenuItem icon="warn" danger onClick={() => setSure('block')}>Block</MenuItem></Sheet>;
}

function YourShares({ grants }: { grants: Grant[] }) {
  const { binders, decks } = useData();
  const [open, setOpen] = useState<Grant>();
  const nameOf = (g: Grant) => (g.kind === 'collection' ? KIND.collection : (g.kind === 'binder' ? binders : decks as { id: string; name: string }[]).find((x) => x.id === g.target)?.name);
  const live = grants.filter((g) => g.kind !== 'collection' && nameOf(g)), shown = useShown(), some = grants.find((g) => g.kind === 'collection')?.names ?? [], up = binders.filter((b) => b.show);
  const [who, setWho] = useState(false);
  return (
    <section>
      <h2>What friends can see</h2>
      <MenuItem icon="eye" detail={`${shown === 'public' ? 'Public to friends' : shown === 'some' ? some.join(', ') : 'Private'}${up.length ? `. ${up.map((b) => `${b.name}: ${b.show === 'trade' ? 'trade binder' : b.show}`).join(', ')}` : ''}`} onClick={() => setWho(true)}>Your collection</MenuItem>
      {who && <VisibilitySheet onClose={() => setWho(false)} />}
      {live.length ? live.map((g) => <MenuItem key={`${g.kind}${g.target}`} icon={ICON[g.kind]} detail={g.everyone ? 'All friends' : g.names.join(', ')} onClick={() => setOpen(g)}>{nameOf(g)}</MenuItem>) : <p className="hint">To show a deck, open it and choose Share.</p>}
      {open && <ShareSheet kind={open.kind} target={open.target} name={open.kind === 'collection' ? 'your collection' : nameOf(open) ?? 'this'} onClose={() => setOpen(undefined)} />}
    </section>
  );
}
