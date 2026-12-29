import { useEffect, useState } from 'react';
import { createShare, deleteShare, listShares, shareUrl, useCloud, type Share } from '../store/cloud.ts';
import { loadPeople, shareWith, usePeople } from '../store/people.ts';
import { UsernameForm } from './username.tsx';
import { Button, copyText, Field, MenuItem, say, shareLink, Sheet, usePref } from './parts.tsx';
import { go } from './router.ts';

export function ShareSheet({ kind, target, name, onClose }: { kind: Share['kind']; target: string | null; name: string; onClose: () => void }) {
  const cloud = useCloud();
  if (!cloud.session) {
    return (
      <Sheet title="Share" onClose={onClose} footer={cloud.configured ? <Button kind="main" wide onClick={() => go('settings')}>Sign in or create an account</Button> : undefined}>
        <p>{cloud.configured ? `With an account you can show ${name} to friends, or to anyone with a link. They always see the latest version, and can’t change anything.` : 'Sharing needs the cloud setup described in this app’s README. Until then, you can send an export instead.'}</p>
      </Sheet>
    );
  }
  return (
    <Sheet title="Share" onClose={onClose}>
      <p>People you share {name} with see the latest version and can’t change anything. Your notes, tags, shelves and email stay private.</p>
      <WithFriends kind={kind} target={target} />
      <WithLink kind={kind} target={target} name={name} />
    </Sheet>
  );
}

function WithFriends({ kind, target }: { kind: Share['kind']; target: string | null }) {
  const { people, grants, error } = usePeople();
  useEffect(() => { void loadPeople(); }, []);
  const now = grants.find((g) => g.kind === kind && g.target === target);
  /** What's been ticked here and not saved yet. */
  const [draft, setDraft] = useState<{ everyone: boolean; names: string[] }>();
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState('');
  const at = draft ?? { everyone: now?.everyone ?? false, names: now?.names ?? [] };
  const save = async () => {
    setBusy(true); setBad('');
    try { await shareWith(kind, target, at.everyone, at.names); setDraft(undefined); say(at.everyone || at.names.length ? 'Shared' : 'No friends can see it now'); } catch (e) { setBad((e as Error).message); }
    setBusy(false);
  };
  return (
    <section className="share-part">
      <h3>Friends</h3>
      {!people ? <p className={error ? 'problem' : 'hint'}>{error ?? 'Loading your friends.'}</p>
        : !people.username ? <UsernameForm />
        : !people.friends.length ? <><p className="hint">Add a friend and you can share with them here.</p><Button icon="friends" onClick={() => go('friends')}>Add friends</Button></>
        : <>
          <div>
            <label className="check"><input type="checkbox" checked={at.everyone} onChange={(e) => setDraft({ ...at, everyone: e.target.checked })} /><span>All friends<small>Including anyone you add later</small></span></label>
            {people.friends.map((f) => <label key={f} className="check"><input type="checkbox" disabled={at.everyone} checked={at.everyone || at.names.includes(f)} onChange={(e) => setDraft({ ...at, names: e.target.checked ? [...at.names, f] : at.names.filter((x) => x !== f) })} /><span>{f}</span></label>)}
          </div>
          {bad && <p className="problem" role="alert">{bad}</p>}
          {draft && <Button kind="main" wide disabled={busy} onClick={() => void save()}>{busy ? 'Saving' : 'Save who can see it'}</Button>}
        </>}
    </section>
  );
}

function WithLink({ kind, target, name }: { kind: Share['kind']; target: string | null; name: string }) {
  const [share, setShare] = useState<Share | null | undefined>(undefined);
  const [owner, setOwner] = usePref<string>('share-name', '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { listShares().then((l) => setShare(l.find((s) => s.kind === kind && s.target === target) ?? null)).catch((e) => setError(e.message)); }, [kind, target]);
  const run = async (f: () => Promise<void>) => { setBusy(true); setError(''); try { await f(); } catch (e) { setError((e as Error).message); } setBusy(false); };
  return (
    <section className="share-part">
      <h3>Anyone with a link</h3>
      {error && <p className="problem">{error}</p>}
      {share === undefined ? !error && <p className="hint">Checking for an existing link.</p> : share ? (
        <>
          <p className="hint">Whoever has this link can look, without an account.</p>
          <p className="share-url">{shareUrl(share.token)}</p>
          <Button wide icon="share" onClick={() => void shareLink(name, shareUrl(share.token))}>Send link</Button>
          <MenuItem icon="list" onClick={() => void copyText(shareUrl(share.token), 'Link copied')}>Copy link</MenuItem>
          <MenuItem icon="close" danger detail="The link stops working right away. Anything someone already copied stays with them." onClick={() => void run(async () => { await deleteShare(share.token); setShare(null); say('Link turned off'); })}>Stop sharing</MenuItem>
        </>
      ) : (
        <>
          <Field label="Your name on the page" hint="Leave it empty to stay anonymous.">{(id) => <input id={id} value={owner} maxLength={40} onChange={(e) => setOwner(e.target.value)} />}</Field>
          <Button wide disabled={busy} onClick={() => void run(async () => setShare(await createShare(kind, target, owner.trim())))}>{busy ? 'Creating link' : 'Create link'}</Button>
        </>
      )}
    </section>
  );
}
