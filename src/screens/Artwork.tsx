import { useEffect, useMemo, useState } from 'react';
import { megabytes } from '../core/artwork.ts';
import { keepArt, lookAtArt, useArt } from '../store/artwork.ts';
import { useData } from '../store/store.ts';
import { useDB } from '../ui/app-context.ts';
import { ArtSheet, artLine, artOf, artSize, neededBy } from '../ui/artwork.tsx';
import { Button, Confirm, Empty, Header, MenuItem, plural, say } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';

/** Which decks have their pictures on this device, and how much room that takes. */
export function ArtworkPage() {
  const db = useDB(), { decks } = useData(), a = useArt();
  const [open, setOpen] = useState<string>(), [sure, setSure] = useState(false);
  useEffect(() => { void lookAtArt(); }, []);
  const list = useMemo(() => decks.map((deck) => ({ deck, art: artOf(db, a, deck) })), [db, decks, a]), size = artSize(a), deck = decks.find((d) => d.id === open);
  // Pictures of cards that have left these decks, and of decks that were deleted, make room again.
  const kept = list.filter((x) => x.art.kept);
  useEffect(() => {
    if (!a.files || a.job) return;
    const need = neededBy(db, kept.map((x) => x.deck));
    if (a.decks.length !== kept.length || [...a.files.keys()].some((u) => !need.has(u))) void keepArt(kept.map((x) => x.deck.id), need);
  }, [!!a.files, !!a.job, decks]);
  const rest = list.filter((x) => !x.art.kept);
  const row = ({ deck: d, art }: (typeof list)[number]) => <MenuItem key={d.id} icon="decks" detail={a.job?.deck === d.id ? `Saving, ${a.job.done} of ${a.job.total}` : art.kept ? `${artLine(art)}${art.have ? `, ${megabytes(art.size)}` : ''}` : art.urls.length ? plural(art.urls.length, 'picture') : 'No cards yet'} onClick={() => setOpen(d.id)}>{d.name}</MenuItem>;
  return (
    <>
      <Header title="Offline artwork" backTo="settings" />
      <main>
        {!decks.length ? <Empty title="No decks yet" action={<Button onClick={() => go('decks')}>Go to your decks</Button>}>Once you have a deck, you can keep its card pictures on this device for when there’s no connection.</Empty> : <>
          <p>Keep a deck’s pictures on this device before you go somewhere without a connection. Names, costs and rules text work without them.</p>
          {kept.length > 0 && <section><h2>On this device</h2><p role="status">{plural(a.files?.size ?? 0, 'picture')}, {megabytes(size)} in all</p><div>{kept.map(row)}</div></section>}
          {rest.length > 0 && <section><h2>{kept.length ? 'Other decks' : 'Choose a deck'}</h2><div>{rest.map(row)}</div></section>}
          {kept.length > 0 && <section><MenuItem icon="trash" detail="Your cards and decks stay" onClick={() => setSure(true)}>Remove all artwork</MenuItem></section>}
          <p className="hint">Two decks that share a card share its picture. iOS can clear saved pictures if it runs short of space, so check here before you travel.</p>
        </>}
      </main>
      {deck && <ArtSheet deck={deck} onClose={() => setOpen(undefined)} />}
      {sure && <Confirm title="Remove all artwork?" action="Remove artwork" onClose={() => setSure(false)} onConfirm={() => { void keepArt([], new Set()).then(() => say('Artwork removed')); }}>This frees {megabytes(size)}. Your cards, decks and notes aren’t touched, and you can save the pictures again later.</Confirm>}
    </>
  );
}
