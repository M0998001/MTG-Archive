// Everything about who can see what, in one place: the collection, each binder, decks, and links for anybody.
import { useEffect, useState } from 'react';
import { deleteShare, listShares, shareUrl, useCloud, type Share } from '../store/cloud.ts';
import { loadPeople, usePeople, type Grant } from '../store/people.ts';
import { useData } from '../store/store.ts';
import { Button, Empty, Header, MenuItem, plural, say } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';
import { ShareSheet } from '../ui/share-sheet.tsx';
import { UsernameForm } from '../ui/username.tsx';
import { BinderVisibility, CollectionVisibility, newTradeBinder, SHOW_NAME, useShown } from '../ui/visibility.tsx';

const KIND = { collection: 'Whole collection', binder: 'Binder', deck: 'Deck' } as const;

export function SharingPage() {
  const cloud = useCloud(), { people, grants, error } = usePeople(), { binders, decks } = useData();
  const [open, setOpen] = useState<{ kind: Share['kind']; target: string | null; name: string }>(), [links, setLinks] = useState(0);
  useEffect(() => { if (cloud.session) void loadPeople(); }, [cloud.session?.userId]);
  const nameOf = (g: Grant) => (g.kind === 'binder' ? binders : decks as { id: string; name: string }[]).find((x) => x.id === g.target)?.name, live = grants.filter((g) => g.kind !== 'collection' && nameOf(g));
  return (
    <>
      <Header title="Sharing" backTo="account" />
      <main className="sharing">
        {!cloud.session ? <Empty title="Only you can see your cards" action={cloud.configured ? <Button kind="main" onClick={() => go('account')}>Sign in or create an account</Button> : undefined}>With an account you can open your collection to friends, or keep it private and only show a trade binder.</Empty>
          : !people ? <p className={error ? 'problem' : 'hint'} role="status">{error ?? 'One moment.'}</p>
          : !people.username ? <UsernameForm />
          : <>
            <section><h2>Your collection</h2><CollectionVisibility /><MenuItem icon="share" detail="Without opening it to all your friends" onClick={() => setOpen({ kind: 'collection', target: null, name: 'your collection' })}>Certain friends, or a link</MenuItem></section>
            <section><h2>Binders</h2>{binders.length > 0 ? <BinderVisibility /> : <p className="hint">Each binder can be private, public, or up for trade.</p>}<div className="action-row"><Button icon="swap" onClick={() => go(`binder/${newTradeBinder(binders)}`)}>New trade binder</Button></div></section>
            <section><h2>Decks</h2>{live.map((g) => <MenuItem key={`${g.kind}${g.target}`} icon={g.kind === 'deck' ? 'decks' : 'grid'} detail={g.everyone ? 'All friends' : g.names.join(', ')} onClick={() => setOpen({ kind: g.kind, target: g.target, name: nameOf(g)! })}>{nameOf(g)}</MenuItem>)}<p className="hint">{live.length ? 'To show another deck' : 'Your decks are private. To show one'}, open it and choose Share.</p></section>
            <section><h2>Links</h2><Links key={links} /></section>
            <p className="hint">Notes, tags and where cards are kept are never shown to anyone.</p>
          </>}
      </main>
      {open && <ShareSheet kind={open.kind} target={open.target} name={open.name} onClose={() => { setOpen(undefined); setLinks(links + 1); }} />}
    </>
  );
}

/** Links that anyone can open, until they're turned off. */
function Links() {
  const data = useData();
  const [list, setList] = useState<Share[]>();
  const [bad, setBad] = useState('');
  useEffect(() => { listShares().then(setList).catch((e) => setBad(e.message)); }, []);
  if (bad) return <p className="problem">{bad}</p>;
  if (!list?.length) return <p className="hint">{list ? 'You haven’t made any links. Anyone with one can look, without an account.' : 'Loading your links.'}</p>;
  const nameOf = (s: Share) => (s.kind === 'binder' ? data.binders : data.decks as { id: string; name: string }[]).find((x) => x.id === s.target)?.name ?? (s.kind === 'collection' ? '' : 'deleted');
  return <ul className="format-list">{list.map((s) => <li key={s.token}><a className="link" href={shareUrl(s.token)}>{KIND[s.kind]}{nameOf(s) && `: ${nameOf(s)}`}</a><Button kind="quiet" onClick={() => { deleteShare(s.token).then(() => { setList(list.filter((x) => x !== s)); say('Link turned off'); }).catch((e) => setBad(e.message)); }}>Stop sharing</Button></li>)}</ul>;
}

/** On the Account page: how things stand, and the way there. */
export function SharingLink() {
  const { binders } = useData(), { grants } = usePeople(), shown = useShown(), decks = grants.filter((g) => g.kind === 'deck').length, some = grants.find((g) => g.kind === 'collection')?.names ?? [];
  const up = binders.filter((b) => b.show).map((b) => `${b.name}: ${SHOW_NAME[b.show!].toLowerCase()}`);
  return <section><h2>Sharing</h2><MenuItem icon="eye" detail={[`Your collection is ${shown === 'public' ? 'public to friends' : shown === 'some' ? `open to ${some.join(', ')}` : 'private'}`, ...up, decks > 0 && `${plural(decks, 'deck')} shared`].filter(Boolean).join('. ')} onClick={() => go('sharing')}>Who can see your cards</MenuItem></section>;
}
