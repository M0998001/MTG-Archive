// Keeping a deck's pictures on the device.
import { useEffect, useMemo, useState } from 'react';
import { megabytes, picturesFor, USUAL } from '../core/artwork.ts';
import type { CardDB } from '../core/cards.ts';
import { keepArt, lookAtArt, saveArt, stopArt, useArt, type Art, type Ended } from '../store/artwork.ts';
import type { Deck } from '../store/types.ts';
import { useData } from '../store/store.ts';
import { useDB } from './app-context.ts';
import { checkOffline, type Offline } from './offline.ts';
import { Button, MenuItem, plural, say, Sheet } from './parts.tsx';

const sum = (l: Iterable<number>) => { let n = 0; for (const x of l) n += x; return n; };
export const artSize = (a: Art) => sum(a.files?.values() ?? []);
/** How big a picture usually is, going by the ones already here. */
const usual = (a: Art) => (a.files && a.files.size >= 10 ? artSize(a) / a.files.size : USUAL);
export const neededBy = (db: CardDB, decks: Deck[]) => new Set(decks.flatMap((d) => picturesFor(db, d.cards).urls));

export interface DeckArt { urls: string[]; none: number; have: number; left: number; size: number; kept: boolean }
export function artOf(db: CardDB, a: Art, deck: Deck): DeckArt {
  const { urls, none } = picturesFor(db, deck.cards), here = urls.filter((u) => a.files?.has(u));
  return { urls, none, have: here.length, left: urls.length - here.length, size: sum(here.map((u) => a.files!.get(u)!)), kept: a.decks.includes(deck.id) };
}
export const artLine = (d: DeckArt) => (d.left ? `${d.have} of ${plural(d.urls.length, 'picture')} saved` : `All ${plural(d.urls.length, 'picture')} saved`);
const WHY: Record<Ended['why'], string> = {
  done: '', stopped: 'Stopped. What arrived is kept.', full: 'Not enough room for artwork. Your cards are still saved.',
  offline: 'The connection was lost. What arrived is kept.', some: 'Some pictures wouldn’t download. Try again in a while.',
};

export function ArtSheet({ deck, onClose }: { deck: Deck; onClose: () => void }) {
  const db = useDB(), { decks } = useData(), a = useArt();
  const [ready, setReady] = useState<Offline>();
  const d = useMemo(() => artOf(db, a, deck), [db, a, deck]), job = a.job?.deck === deck.id ? a.job : undefined, ended = a.ended?.deck === deck.id ? a.ended : undefined;
  useEffect(() => { void lookAtArt(); void checkOffline().then(setReady); }, []);
  const more = d.left * usual(a), about = more < 1e6 ? 'Less than 1 MB' : `About ${megabytes(more)}`, cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  const remove = () => { const stay = decks.filter((x) => x.id !== deck.id && a.decks.includes(x.id)); void keepArt(stay.map((x) => x.id), neededBy(db, stay)).then(() => say(`Removed the artwork for ${deck.name}`)); onClose(); };
  const text = ready && (ready.app && ready.cards);
  return (
    <Sheet title="Artwork for offline" onClose={onClose} footer={job ? <Button wide onClick={stopArt}>Stop</Button>
      : d.left > 0 && a.able ? <Button kind="main" wide disabled={!!a.job || !a.files} onClick={() => void saveArt(deck.id, d.urls, usual(a))}>{d.have ? `Save the ${plural(d.left, 'missing picture')}` : `Save ${plural(d.left, 'picture')}`}</Button> : <Button kind="main" wide onClick={onClose}>Done</Button>}>
      <p>{deck.name}</p>
      {!a.able ? <p role="alert">This browser isn’t keeping files, which is usual in Private Browsing. Add the app to your Home Screen to save artwork.</p> : <>
        <div className="pick-progress"><p role="status"><b>{!a.files ? 'Checking' : job ? `Saving, ${job.done} of ${job.total}` : d.urls.length ? artLine(d) : 'No pictures to save yet'}</b></p>
          <span className="bar-track"><span className="bar" style={{ width: `${d.urls.length ? ((job?.done ?? d.have) / (job?.total ?? d.urls.length)) * 100 : 0}%`, minWidth: 0 }} /></span></div>
        {ended && ended.why !== 'done' && <p className="problem" role="alert">{WHY[ended.why]}</p>}
        {a.job && !job && <p className="hint">Another deck’s artwork is being saved. This one can start when that’s done.</p>}
        <ul className="format-list">
          <li><span>Card names and rules</span>{text === undefined ? <span className="muted">Checking</span> : text ? <span className="ok">Ready offline</span> : <span className="muted">{ready!.cards ? 'Close and reopen the app once' : 'See Settings'}</span>}</li>
          {d.have > 0 && <li><span>On this device</span><span>{cap(megabytes(d.size))}</span></li>}
          {d.left > 0 && <li><span>Still to download</span><span>{about}</span></li>}
        </ul>
        {d.left > 0 && !job && <p className="hint">If you aren’t on Wi-Fi, this uses your mobile data. You can leave this page while it runs, but keep the app open.</p>}
        {d.none > 0 && <p className="hint">{plural(d.none, 'card')} {d.none === 1 ? 'has' : 'have'} no picture on Scryfall yet. {d.none === 1 ? 'Its' : 'Their'} text still shows.</p>}
        {(d.kept || d.have > 0) && <div><MenuItem icon="trash" detail="The deck and your cards stay" onClick={remove}>Remove this artwork</MenuItem></div>}
      </>}
    </Sheet>
  );
}
