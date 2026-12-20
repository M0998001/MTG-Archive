import { useEffect, useState } from 'react';
import { createShare, deleteShare, listShares, shareUrl, useCloud, type Share } from '../store/cloud.ts';
import { Button, copyText, Field, MenuItem, say, shareLink, Sheet, usePref } from './parts.tsx';
import { go } from './router.ts';

export function ShareSheet({ kind, target, name, onClose }: { kind: Share['kind']; target: string | null; name: string; onClose: () => void }) {
  const cloud = useCloud();
  const [share, setShare] = useState<Share | null | undefined>(undefined);
  const [owner, setOwner] = usePref<string>('share-name', '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!cloud.session) return;
    listShares().then((l) => setShare(l.find((s) => s.kind === kind && s.target === target) ?? null)).catch((e) => setError(e.message));
  }, [cloud.session, kind, target]);
  const run = async (f: () => Promise<void>) => { setBusy(true); setError(''); try { await f(); } catch (e) { setError((e as Error).message); } setBusy(false); };

  if (!cloud.session) {
    return (
      <Sheet title="Share" onClose={onClose} footer={cloud.configured ? <Button kind="main" wide onClick={() => go('settings')}>Sign in or create an account</Button> : undefined}>
        <p>{cloud.configured ? `A share link lets anyone look through ${name} in their browser, and always shows the latest version. You need an account so the link has something to read from.` : 'Share links need the cloud setup described in this app’s README. Until then, you can send an export instead.'}</p>
      </Sheet>
    );
  }
  return (
    <Sheet title="Share" onClose={onClose}>
      {error && <p className="problem">{error}</p>}
      {share === undefined ? !error && <p className="hint">Checking for an existing link.</p> : share ? (
        <>
          <p>Anyone with this link can look through {name}. It shows your cards as of your last sync. Your notes, tags, shelves and email stay private.</p>
          <p className="share-url">{shareUrl(share.token)}</p>
          <Button kind="main" wide icon="share" onClick={() => void shareLink(name, shareUrl(share.token))}>Send link</Button>
          <MenuItem icon="list" onClick={() => void copyText(shareUrl(share.token), 'Link copied')}>Copy link</MenuItem>
          <MenuItem icon="close" danger detail="The link stops working right away. Anything someone already copied stays with them." onClick={() => void run(async () => { await deleteShare(share.token); setShare(null); say('Link turned off'); })}>Stop sharing</MenuItem>
        </>
      ) : (
        <>
          <p>Create a link that lets anyone look through {name}. They can’t change anything, and your notes, tags, shelves and email stay private.</p>
          <Field label="Your name on the page" hint="Leave it empty to stay anonymous.">{(id) => <input id={id} value={owner} maxLength={40} onChange={(e) => setOwner(e.target.value)} />}</Field>
          <Button kind="main" wide disabled={busy} onClick={() => void run(async () => setShare(await createShare(kind, target, owner.trim())))}>{busy ? 'Creating link' : 'Create link'}</Button>
        </>
      )}
    </Sheet>
  );
}
