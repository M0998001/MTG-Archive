// Who may see the collection and each binder.
import { useEffect, useState } from 'react';
import { useCloud } from '../store/cloud.ts';
import { loadPeople, shareWith, usePeople } from '../store/people.ts';
import { newId, save, useData } from '../store/store.ts';
import type { Binder, Show } from '../store/types.ts';
import { ART } from './shelf.tsx';
import { Button, say, Segmented, Select, Sheet } from './parts.tsx';
import { go } from './router.ts';

export const SHOW_NAME: Record<Show, string> = { private: 'Private', public: 'Public to friends', trade: 'Trade binder' };
const HINT: Record<Show | '', string> = {
  '': 'Goes along with the rest of your collection.',
  private: 'Left out of your collection when friends or a link look at it.',
  public: 'Friends can see it, even while your collection is private.',
  trade: 'Friends can see it, and its cards are marked as up for trade.',
};

/** Whether friends can see the collection. 'some' if only friends chosen by name can, and undefined while nobody is signed in. */
export function useShown(): 'private' | 'public' | 'some' | undefined {
  const { session } = useCloud(), { grants, people } = usePeople();
  if (!session || !people) return undefined;
  const g = grants.find((x) => x.kind === 'collection');
  return g?.everyone ? 'public' : g?.names.length ? 'some' : 'private';
}

export function ShowSelect({ value, onChange, label = 'Who can see it' }: { value: Show | undefined; onChange: (s: Show | undefined) => void; label?: string }) {
  const shown = useShown();
  return (
    <div className="show-pick">
      <Select label={label} value={value ?? ''} onChange={(v) => onChange((v || undefined) as Show | undefined)} options={[['', `Same as my collection${shown ? ` (${shown === 'public' ? 'public' : 'private'})` : ''}`], ['private', SHOW_NAME.private], ['public', SHOW_NAME.public], ['trade', SHOW_NAME.trade]]} />
      <p className="hint">{HINT[value ?? '']}</p>
    </div>
  );
}

export const withShow = ({ show: _, ...b }: Binder, show: Show | undefined): Binder => ({ ...b, ...(show ? { show } : {}) });

/** Make a trade binder with its own name and cover. */
export function newTradeBinder(binders: Binder[]): string {
  const names = new Set(binders.map((b) => b.name.toLowerCase()));
  let name = 'Trade binder';
  for (let n = 2; names.has(name.toLowerCase()); n++) name = `Trade binder ${n}`;
  const b: Binder = { id: newId(), kind: 'binder', name, color: '#2f6f5e', cover: ART[binders.length % ART.length][0], show: 'trade', order: binders.length, added: Date.now() };
  save([b]);
  return b.id;
}

/** Private or public, for the collection as a whole and for each binder. */
export function VisibilitySheet({ onClose }: { onClose: () => void }) {
  const { binders } = useData(), cloud = useCloud(), { people, grants, error } = usePeople(), shown = useShown();
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState('');
  useEffect(() => { void loadPeople(); }, []);
  const named = grants.find((g) => g.kind === 'collection')?.names ?? [];
  const set = async (v: 'private' | 'public') => {
    if (busy || v === shown) return;
    setBusy(true); setBad('');
    try { await shareWith('collection', null, v === 'public', []); say(v === 'public' ? 'Your friends can see your collection' : 'Your collection is private'); } catch (e) { setBad((e as Error).message); }
    setBusy(false);
  };
  return (
    <Sheet title="Who can see your cards" onClose={onClose}>
      {!cloud.session ? <><p>Nobody but you can see your cards yet. With an account you can open your collection to friends, or keep it private and only show a trade binder.</p>{cloud.configured && <Button kind="main" wide onClick={() => go('account')}>Sign in or create an account</Button>}</>
        : !people ? <p className={error ? 'problem' : 'hint'}>{error ?? 'One moment.'}</p>
        : <>
          <Segmented label="Your collection" value={shown === 'public' ? 'public' : shown === 'some' ? '' : 'private'} onChange={(v) => void set(v as 'private' | 'public')} options={[['private', 'Private'], ['public', 'Public to friends']]} />
          <p className="hint">{shown === 'public' ? 'Friends you’ve accepted can look through your collection, apart from private binders. Nobody else can.' : shown === 'some' ? `Only ${named.join(', ')} can see it. Choose Private to stop that, or Public to open it to every friend.` : 'Only you can see it, apart from binders you open up below. Links you’ve made keep working until you turn them off.'}</p>
          {busy && <p className="hint" role="status">Saving.</p>}
          {bad && <p className="problem" role="alert">{bad}</p>}
        </>}
      {binders.length > 0 && <><h3>Binders</h3>{binders.map((b) => <ShowSelect key={b.id} label={b.name} value={b.show} onChange={(show) => save([withShow(b, show)])} />)}</>}
      <Button icon="swap" onClick={() => { const id = newTradeBinder(binders); onClose(); go(`binder/${id}`); }}>New trade binder</Button>
      <p className="hint">Notes, tags and where cards are kept are never shown to anyone.</p>
    </Sheet>
  );
}

/** Name a card's place in a friend's collection. */
export const spotText = (s: { binder: string | null; trade: boolean }) => (s.trade ? `up for trade${s.binder ? ` in ${s.binder}` : ''}` : s.binder ? `in ${s.binder}` : 'in their collection');
