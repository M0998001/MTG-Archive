import { useEffect, useState } from 'react';
import { useCloud } from '../store/cloud.ts';
import { acceptFriend, askFriend, blockPerson, dropFriend, friendPath, inviteUrl, loadPeople, usePeople, type FromFriend, type Grant, type People } from '../store/people.ts';
import { useData } from '../store/store.ts';
import { Button, Confirm, Empty, Field, Header, IconButton, MenuItem, say, shareLink, Sheet } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';
import { ShareSheet } from '../ui/share-sheet.tsx';
import { UsernameForm } from '../ui/username.tsx';
import { SignIn } from './Settings.tsx';

export const ICON = { collection: 'collection', binder: 'grid', deck: 'decks' } as const;
export const KIND = { collection: 'Whole collection', binder: 'Binder', deck: 'Deck' } as const;

/** `add` is the username in an invite link. */
export function Friends({ add }: { add?: string }) {
  const cloud = useCloud(), { people, error } = usePeople();
  useEffect(() => { void loadPeople(); }, [cloud.session?.userId]);
  const body = !cloud.configured ? <Empty title="Accounts aren’t switched on yet">Friends and sharing need the cloud setup described in this app’s README.</Empty>
    : !cloud.session ? <><p>{add ? `${add} invited you to MTG Archive. With a free account you can see the cards and decks they share with you, and share yours.` : 'With an account you can add friends by username, and choose which of your cards and decks they see.'}</p>{cloud.error && <p className="problem">{cloud.error}</p>}{cloud.notice && <p className="ok" role="status">{cloud.notice}</p>}<SignIn start={add ? 'up' : 'in'} /></>
    : !people ? (error ? <Empty title="Your friends couldn’t be loaded" action={<Button onClick={() => void loadPeople()}>Try again</Button>}>{error}</Empty> : <p className="hint" role="status">Loading your friends.</p>)
    : !people.username ? <UsernameForm />
    : <Everybody people={people} add={add} />;
  return <><Header title="Friends" backTo="" /><main className="friends">{body}</main></>;
}

function Everybody({ people, add }: { people: People; add?: string }) {
  const { shared, grants, error } = usePeople();
  const [name, setName] = useState(add ?? '');
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState('');
  const [open, setOpen] = useState<string>();
  const [renaming, setRenaming] = useState(false);
  const me = people.username!;
  /** Does something, then says how it went. */
  const run = async (f: () => Promise<unknown>, done: string | ((x: any) => string)) => { setBusy(true); setBad(''); try { const x = await f(); say(typeof done === 'string' ? done : done(x)); } catch (e) { setBad((e as Error).message); } setBusy(false); };
  const wants = name.trim().replace(/^@/, '');
  const ask = () => run(async () => { const friends = await askFriend(wants); setName(''); return friends; }, (friends) => (friends ? `You and ${wants} are friends` : `Request sent to ${wants}`));
  return (
    <>
      <section className="me">
        <p>You’re <b>{me}</b></p>
        <div className="action-row"><Button icon="share" onClick={() => void shareLink(`Add ${me} on MTG Archive`, inviteUrl(me))}>Send invite</Button><Button onClick={() => setRenaming(true)}>Change username</Button></div>
      </section>
      <form className="add-friend" onSubmit={(e) => { e.preventDefault(); void ask(); }}>
        <Field label="Add a friend by username">{(id) => <input id={id} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={21} value={name} onChange={(e) => { setName(e.target.value); setBad(''); }} />}</Field>
        <Button type="submit" kind="main" disabled={busy || !name.trim()}>Send request</Button>
      </form>
      {(bad || error) && <p className="problem" role="alert">{bad || error}</p>}
      {people.incoming.length > 0 && <section><h2>Waiting for your answer</h2><ul className="format-list">{people.incoming.map((n) => <li key={n}><b>{n}</b><span className="action-row"><Button disabled={busy} label={`Decline ${n}`} onClick={() => void run(() => dropFriend(n), 'Request declined')}>Decline</Button><Button kind="main" disabled={busy} label={`Accept ${n}`} onClick={() => void run(() => acceptFriend(n), (ok) => (ok ? `You and ${n} are friends` : `${n} took the request back`))}>Accept</Button></span></li>)}</ul></section>}
      {people.friends.map((n) => <Friend key={n} name={n} items={shared.filter((x) => x.owner === n)} onMore={() => setOpen(n)} />)}
      {!people.friends.length && !people.incoming.length && <Empty title="No friends here yet">Send your invite link, or type a friend’s username above. Once they accept, what you share with each other shows up here.</Empty>}
      <YourShares grants={grants} />
      {people.outgoing.length > 0 && <section><h2>Requests you sent</h2><ul className="format-list">{people.outgoing.map((n) => <li key={n}><span>{n}</span><Button kind="quiet" disabled={busy} label={`Cancel request to ${n}`} onClick={() => void run(() => dropFriend(n), 'Request canceled')}>Cancel</Button></li>)}</ul></section>}
      {people.blocked.length > 0 && <section><h2>Blocked</h2><ul className="format-list">{people.blocked.map((n) => <li key={n}><span>{n}</span><Button kind="quiet" disabled={busy} label={`Unblock ${n}`} onClick={() => void run(() => blockPerson(n, false), `${n} is unblocked`)}>Unblock</Button></li>)}</ul></section>}
      {renaming && <Sheet title="Change username" onClose={() => setRenaming(false)}><p>Your friends stay your friends and see the new name. Invite links with the old name stop working.</p><UsernameForm now={me} onDone={() => setRenaming(false)} /></Sheet>}
      {open && <FriendMenu name={open} onClose={() => setOpen(undefined)} run={run} />}
    </>
  );
}

function Friend({ name, items, onMore }: { name: string; items: FromFriend[]; onMore: () => void }) {
  return (
    <section>
      <div className="friend-head"><h2>{name}</h2><IconButton icon="more" label={`Options for ${name}`} onClick={onMore} /></div>
      {items.length ? items.map((x) => <MenuItem key={friendPath(x)} icon={ICON[x.kind]} detail={x.kind === 'collection' ? undefined : KIND[x.kind]} onClick={() => go(friendPath(x))}>{x.name || KIND[x.kind]}</MenuItem>) : <p className="hint">{name} isn’t sharing anything with you yet.</p>}
    </section>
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
  const live = grants.filter(nameOf);
  return (
    <section>
      <h2>What friends can see</h2>
      {live.length ? live.map((g) => <MenuItem key={`${g.kind}${g.target}`} icon={ICON[g.kind]} detail={g.everyone ? 'All friends' : g.names.join(', ')} onClick={() => setOpen(g)}>{nameOf(g)}</MenuItem>) : <p className="hint">Nothing yet. Open a deck, a binder or your collection and choose Share.</p>}
      {open && <ShareSheet kind={open.kind} target={open.target} name={open.kind === 'collection' ? 'your collection' : nameOf(open) ?? 'this'} onClose={() => setOpen(undefined)} />}
    </section>
  );
}
