import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { FINISH_BIT, type CardDB, type Finish, type Printing } from '../core/cards.ts';
import { getCloud, useCloud } from '../store/cloud.ts';
import { syncExtras } from '../store/extras.ts';
import { realFinish } from '../core/importers.ts';
import { refOf } from '../core/resolve.ts';
import { addDeckCard, addEntries, because, dropReceipts, editDeck, getData, getEpoch, listReceipts, noReceipt, saved, useData, wantsText, withReceipt, type Snapshot } from '../store/store.ts';
import { CONDITION_NAME, CONDITIONS, LANGS, type Condition, type Deck } from '../store/types.ts';
import { CARD_RATIO, centeredBox, glance, impression, keepReader, read, releaseReader, similarity, startReader, type Box } from '../scan/reader.ts';
import { lookalikes } from '../scan/identify.ts';
import { addScan, effect, goesTo, loadTray, needsLook, noteAdded, returnScans, saveTray, sendScans, splitScan, subscribeTray, takeReceipts, takeScans, trayUnsafe, type Scanned } from '../scan/tray.ts';
import { DestSelect, homeFor, readDest } from '../ui/add.tsx';
import { NO_BINDER, useDB } from '../ui/app-context.ts';
import { SetPicker } from '../ui/browse.tsx';
import { BinderSheet, CardRow, CopyFields, FINISH_NAME, PrintLine, PrintPicker, type CopyDetails } from '../ui/cards-ui.tsx';
import { Icon } from '../ui/icons.tsx';
import { Button, CardImage, cx, Empty, Header, SetIcon, IconButton, MenuItem, plural, say, Select, Sheet, Stepper } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';

type Camera = 'starting' | 'on' | 'denied' | 'none';

/** Other printings the camera can't tell from this one, within the chosen set if there is one. */
const twinsOf = (db: CardDB, s: Scanned, p: Printing) => lookalikes(db, p).filter((x) => !s.only || x.set.code === s.only);

/** Each account, and the device itself, has its own unfinished scans. Switching starts the screen afresh, so nothing carries over. */
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
export function Scan(props: { to?: string }) {
  const { ownerId } = useCloud();
  const { epoch } = useData();
  return <Scanner key={`${ownerId ?? ''}/${epoch}`} owner={ownerId ?? null} born={epoch} {...props} />;
}

function Scanner({ to, owner, born }: { to?: string; owner: string | null; born: number }) {
  const db = useDB();
  const { binders, decks, owned } = useData();
  const [first] = useState(() => readDest(to, getData()));
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  const photo = useRef<HTMLInputElement>(null);
  const [camera, setCamera] = useState<Camera>('starting');
  const [ready, setReady] = useState(false);
  /** The text reader couldn't be downloaded, so nothing can be read until it's tried again. */
  const [noReader, setNoReader] = useState(false);
  const startAgain = useRef<() => void>(() => {});
  const [status, setStatus] = useState('');
  const [flash, setFlash] = useState(0);
  const [torch, setTorch] = useState<boolean | null>(null);
  const tray = useSyncExternalStore(subscribeTray, () => loadTray(owner));
  /** Photos and camera frames can finish after the user has signed out or switched. Those results are dropped. */
  const setTray = useCallback((next: Scanned[] | ((t: Scanned[]) => Scanned[])) => {
    if (getEpoch() !== born || (getCloud().ownerId ?? null) !== owner) return;
    saveTray(typeof next === 'function' ? next(loadTray(owner)) : next, owner);
  }, [owner, born]);
  const signedIn = !!useCloud().session;
  const [reviewing, setReviewing] = useState(false);
  const [editing, setEditing] = useState<string>();
  const [details, setDetails] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stalled, setStalled] = useState(false);
  const [last, setLast] = useState<Printing>();
  /** A card that was read fine but isn't in the chosen set, so it wasn't added. */
  const [outside, setOutside] = useState<Printing>();
  const [reading, setReading] = useState(0);
  const [lock, setLock] = useState('');
  const lockRef = useRef(lock);
  lockRef.current = lock;
  const reopen = useRef<() => void>(() => {});
  const [copy, setCopy] = useState<CopyDetails>({ finish: 'nonfoil', condition: 'NM', lang: 'en', binder: first?.in === 'binder' ? first.id : null });
  /** New scans go to this deck rather than a binder. */
  const [deck, setDeck] = useState(first?.in === 'deck' ? first.id : '');
  const deckRef = useRef(deck);
  deckRef.current = deck;
  /** Cards scanned for a deck may be logged already, so they only join the collection when asked to. Asked again each time, never remembered. */
  const [log, setLog] = useState(false);
  const logRef = useRef(log);
  logRef.current = log;
  const unsafe = useSyncExternalStore(subscribeTray, () => trayUnsafe(owner));
  const copyRef = useRef(copy);
  copyRef.current = copy;
  /** Scans being sent to other binders: the ones ticked so far, and whether their binders are being chosen. */
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [placing, setPlacing] = useState(false);
  const paused = !!editing || details || busy || reviewing || !!picked;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const found = useCallback((print: Printing, sure: boolean) => {
    const finish = realFinish(print, copyRef.current.finish);
    const key = crypto.randomUUID();
    const s = { print: print.id, finish, sure, name: print.card.name, binder: copyRef.current.binder, condition: copyRef.current.condition, lang: copyRef.current.lang, ...(deckRef.current ? { deck: deckRef.current, ...(logRef.current ? { log: true } : {}) } : {}), ...(lockRef.current === print.set.code ? { only: lockRef.current } : {}) };
    const doubt = needsLook({ ...s, key, qty: 1 }, twinsOf(db, { ...s, key, qty: 1 }, print).length);
    setTray((t) => addScan(t, s, key, doubt));
    setLast(print);
    setOutside(undefined);
    setFlash((n) => n + 1);
    setStatus(`${print.card.name.split(' // ')[0]}, ${print.set.name}`);
  }, [setTray, db]);

  // If the app closed after cards were added but before they left the tray, take them out now rather than adding them twice.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    void listReceipts().then(async (l) => {
      if (!l.length) return;
      const had = loadTray(owner).reduce((n, s) => n + s.qty, 0);
      setTray((t) => takeReceipts(t, l));
      const n = had - loadTray(owner).reduce((k, s) => k + s.qty, 0);
      if (n) say(`${plural(n, 'card')} had already been added when the app closed, so ${n === 1 ? 'it has' : 'they have'} left the tray`);
      if (!trayUnsafe(owner)) await dropReceipts();
    }).catch(() => {}).finally(() => setSettled(true));
  }, []);

  // Cards read on a phone turn up here while this is open on a computer, and the other way around.
  useEffect(() => { const t = setInterval(() => { if (document.visibilityState === 'visible') void syncExtras(); }, 4000); void syncExtras(); return () => clearInterval(t); }, []);

  // Camera -----------------------------------------------------------------------------------------------------
  useEffect(() => {
    let stopped = false;
    const open = async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setCamera('none'); return; }
      setStalled(false);
      track.current?.stop();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
        track.current = stream.getVideoTracks()[0];
        const caps = (track.current.getCapabilities?.() ?? {}) as { torch?: boolean; focusMode?: string[] };
        setTorch(caps.torch ? false : null);
        if (caps.focusMode?.includes('continuous')) track.current.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => {});
        // iOS stops the camera when the app is put away. Turn it back on when it returns.
        track.current.addEventListener('ended', () => { if (!stopped && document.visibilityState === 'visible') void open(); });
        video.current!.srcObject = stream;
        await video.current!.play().catch(() => setStalled(true));
        setCamera('on');
      } catch (e) { if (!stopped) setCamera((e as Error).name === 'NotAllowedError' ? 'denied' : 'none'); }
    };
    reopen.current = () => void open();
    void open();
    // After the phone was locked, the camera can look alive while showing a frozen picture. Watch whether it moves.
    let seen = -1, since = Date.now();
    const watch = setInterval(() => {
      const v = video.current;
      if (!v || document.visibilityState !== 'visible' || !track.current) { since = Date.now(); return; }
      if (v.currentTime !== seen) { seen = v.currentTime; since = Date.now(); setStalled(false); return; }
      if (Date.now() - since > 1500 && v.paused) void v.play().catch(() => {});
      if (Date.now() - since > 3500) setStalled(true);
    }, 500);
    const wake = () => { if (document.visibilityState === 'visible') { since = Date.now(); if (track.current?.readyState === 'ended') void open(); else void video.current?.play().catch(() => setStalled(true)); } };
    document.addEventListener('visibilitychange', wake);
    keepReader();
    const start = () => { setNoReader(false); setStatus(''); startReader().then(() => { if (!stopped) setReady(true); }).catch((e) => { if (!stopped) { setStatus(e.message); setNoReader(true); } }); };
    startAgain.current = start;
    start();
    return () => { stopped = true; clearInterval(watch); document.removeEventListener('visibilitychange', wake); track.current?.stop(); track.current = null; releaseReader(); };
  }, []);

  /** Where the on-screen guide falls in the camera picture, which is cropped to fill the stage. */
  const guideBox = useCallback((): Box | null => {
    const v = video.current, s = stage.current;
    if (!v?.videoWidth || !s) return null;
    const r = s.getBoundingClientRect(), g = s.querySelector('.guide')!.getBoundingClientRect();
    const k = Math.max(r.width / v.videoWidth, r.height / v.videoHeight);
    const ox = (v.videoWidth - r.width / k) / 2, oy = (v.videoHeight - r.height / k) / 2;
    return { x: ox + (g.left - r.left) / k, y: oy + (g.top - r.top) / k, w: g.width / k, h: g.height / k };
  }, []);

  // Reading ----------------------------------------------------------------------------------------------------
  useEffect(() => {
    if (camera !== 'on' || !ready) return;
    let stop = false;
    (async () => {
      let last = '', held = '', heldLook: Float32Array | null = null, away = 0;
      const frame = document.createElement('canvas');
      while (!stop) {
        await new Promise((r) => setTimeout(r, 60));
        const b = guideBox(), v = video.current;
        if (pausedRef.current || !b || !v || v.paused || document.visibilityState !== 'visible') { await new Promise((r) => setTimeout(r, 200)); continue; }
        // Freeze this frame, so the name and the small print come from the same picture.
        frame.width = Math.round(b.w); frame.height = Math.round(b.h);
        frame.getContext('2d')!.drawImage(v, b.x, b.y, b.w, b.h, 0, 0, frame.width, frame.height);
        const box = { x: 0, y: 0, w: frame.width, h: frame.height };
        try {
          // The last card has been taken away once the picture looks different for a moment. Blur or glare alone isn't enough,
          // or one card would count twice. After that the same card can be scanned again.
          if (heldLook) {
            away = similarity(heldLook, impression(frame, box)) < 0.5 ? away + 1 : 0;
            if (away >= 2) { held = ''; heldLook = null; away = 0; setStatus(''); setLast(undefined); setOutside(undefined); }
          }
          const g = await glance(db, frame, box);
          if (stop) return;
          if (typeof g === 'string' || !g.name.sure) {
            if (!held) setStatus(g === 'blurry' ? 'Hold steady' : '');
            last = '';
            continue;
          }
          const oid = g.name.card.oid;
          if (oid === held) continue;
          // Two readings must agree before a card counts, unless the first was a long name read nearly perfectly.
          if (oid !== last && (g.name.score < 0.97 || g.name.card.name.length < 9)) { last = oid; continue; }
          const r = await read(db, frame, box, g, lockRef.current || undefined);
          if (stop || typeof r === 'string') continue;
          held = oid; heldLook = impression(frame, box); away = 0; last = '';
          if ('outside' in r) { setLast(undefined); setOutside(r.outside); setStatus(`${r.outside.card.name.split(' // ')[0]} isn’t in ${db.set(lockRef.current)?.name ?? 'that set'}`); continue; }
          found(r.print, r.printSure);
        } catch (e) { setStatus((e as Error).message); await new Promise((r) => setTimeout(r, 1500)); }
      }
    })();
    return () => { stop = true; };
  }, [camera, ready, db, found, guideBox]);

  const fromPhoto = async (files: File[]) => {
    setReading((n) => n + files.length);
    for (const f of files) {
      try {
        const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' });
        let done = false, other: Printing | undefined;
        for (const fill of [1, 0.92, 0.84, 0.75]) {
          const r = await read(db, bmp, centeredBox(bmp.width, bmp.height, fill), undefined, lockRef.current || undefined);
          if (typeof r !== 'string' && 'outside' in r) { other = r.outside; continue; }
          if (typeof r !== 'string' && r.sure) { found(r.print, r.printSure); done = true; break; }
        }
        bmp.close();
        if (!done && other) say(`${other.card.name.split(' // ')[0]} isn’t in ${db.set(lockRef.current)?.name ?? 'that set'}, so it wasn’t added`, 'Add anyway', () => found(other!, false));
        else if (!done) say('No card found in that photo. Crop it so the card fills the picture.');
      } catch (e) { say((e as Error).message || 'That photo could not be opened.'); }
      setReading((n) => n - 1);
    }
  };
  const setLight = async () => {
    const on = !torch;
    try { await track.current?.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }); setTorch(on); } catch { setTorch(null); }
  };

  const goes = (s: Scanned, data: Pick<Snapshot, 'binders' | 'decks'> = { binders, decks }) => goesTo(s, data, copy.binder);
  /** Scans whose binder or deck was deleted. They wait here until the user says where they go. */
  const homeless = tray.filter((s) => goes(s) === 'gone');
  const binderOf = (s: Scanned) => { const g = goes(s); return g !== 'gone' && 'binder' in g ? g.binder : null; };
  const deckOf = (s: Scanned) => { const g = goes(s); return g !== 'gone' && 'deck' in g ? decks.find((d) => d.id === g.deck) : undefined; };
  const binderName = (b: string | null) => binders.find((x) => x.id === b)?.name ?? NO_BINDER;
  /** Rows that could be another printing. They wait until the user has looked, or says to add them anyway. */
  const placed = tray.filter((s) => !homeless.includes(s));
  const doubtful = placed.filter((s) => { const p = db.printById(s.print); return p && needsLook(s, twinsOf(db, s, p).length); });
  const unsure = doubtful.reduce((n, s) => n + s.qty, 0);
  const known = placed.filter((s) => db.printById(s.print)).reduce((n, s) => n + s.qty, 0);
  const placeName = (s: Scanned) => goes(s) === 'gone' ? 'a place that was deleted' : deckOf(s)?.name ?? binderName(binderOf(s));
  const commit = async (guesses = false) => {
    // Rows whose printing has left the database stay in the tray to be sorted out.
    // What's here is checked again, as another tab or phone may have just deleted a binder or deck. Cards meant for it are never put anywhere else.
    const before = tray.filter((s) => goes(s, getData()) !== 'gone' && db.printById(s.print) && (guesses || !doubtful.includes(s))), n = before.reduce((k, s) => k + s.qty, 0);
    if (!n) return;
    setBusy(true);
    const receipt = crypto.randomUUID();
    withReceipt(receipt, Object.fromEntries(before.map((s) => [s.key, s.qty])));
    const owned = before.filter((s) => s.log || !deckOf(s)).flatMap((s) => { const p = db.printById(s.print); return p ? [{ ...refOf(p), qty: s.qty, finish: s.finish, condition: s.condition ?? copy.condition, lang: p.lang !== 'en' ? p.lang : s.lang ?? copy.lang, binder: binderOf(s) }] : []; }), wants = wantsText(owned);
    const undo = because('scan', () => {
    const undos = [...new Set(before.flatMap((s) => deckOf(s)?.id ?? []))].map((id) => editDeck(id, (d) => ({ ...d, cards: before.filter((s) => s.deck === id).reduce((l, s) => { const p = db.printById(s.print)!; return addDeckCard(l, { oid: p.card.oid, name: p.card.name, board: homeFor({ ...d, cards: l }, p.card), qty: s.qty, print: p.id }); }, d.cards) })));
    undos.push(addEntries(owned));
    return () => { for (const u of undos) u(); };
    });
    // Only let go of the scans once the cards are really on the device.
    try { await saved(); } catch (e) { noReceipt(receipt); undo(); void dropReceipts(receipt).catch(() => {}); setBusy(false); say((e as Error).message); return; }
    noteAdded(before.map((s) => s.key));
    setTray((t) => takeScans(t, before));
    const cleared = trayUnsafe(owner) ? Promise.resolve() : dropReceipts(receipt).catch(() => {});
    setLast(undefined);
    setBusy(false);
    const went = [...new Set(before.map(placeName))].filter((x) => x !== NO_BINDER);
    say(`Added ${plural(n, 'card')}${went.length > 2 ? ` to ${went.length} places` : went.length ? ` to ${went.join(' and ')}` : ''}${wants}`, 'Undo', () => { undo(); void cleared.then(() => dropReceipts(receipt)).catch(() => {}); noteAdded(before.map((s) => s.key), true); setTray((t) => returnScans(t, before)); });
  };
  const edit = tray.find((s) => s.key === editing);
  const change = (p: Partial<Scanned>) => setTray((t) => t.map((s) => (s.key === editing ? { ...s, ...p } : s)));
  const groups = [...placed.reduce((m, s) => { const d = deckOf(s), b = binderOf(s), k = d ? `deck:${d.id}:${s.log ? 'log' : ''}` : b ?? '', g = m.get(k); if (g) g.list.push(s); else m.set(k, { name: d ? `Deck: ${d.name}` : binderName(b), deck: d, list: [s] }); return m; }, new Map<string, { name: string; deck?: Deck; list: Scanned[] }>())];
  const sure = placed.filter((s) => db.printById(s.print) && !doubtful.includes(s)), does = effect(sure, goes);
  const doesText = [...(does.owned || !does.decks.size ? [`${plural(does.owned, 'card')} to your collection`] : []), ...[...does.decks].map(([id, n]) => `${plural(n, 'card')} to the deck ${decks.find((d) => d.id === id)?.name}`)].join(' and ');
  const here = decks.find((d) => d.id === deck);
  const row = (s: Scanned) => {
              const p = db.printById(s.print);
              if (!p) return <div key={s.key} className="row lost-row"><span><b>{s.qty} {s.name ?? 'Unknown card'}</b><br /><span className="check-me">Its printing isn’t in the database any more. Remove it and scan or search again.</span></span><Button label={`Remove ${s.name ?? 'unknown card'}`} onClick={() => setTray((t) => t.filter((x) => x.key !== s.key))}>Remove</Button></div>;
              const twins = s.picked ? [] : [...new Set(twinsOf(db, s, p).map((x) => x.set.name))];
              return <CardRow key={s.key} card={p.card} print={p} selected={picked && !placing ? picked.has(s.key) : undefined} onClick={() => (picked ? setPicked((old) => { const n = new Set(old); if (!n.delete(s.key)) n.add(s.key); return n; }) : setEditing(s.key))}
                sub={<><PrintLine print={p} /><span className={s.sure ? '' : 'check-me'}>{[!s.sure && 'Check edition', s.finish !== 'nonfoil' && FINISH_NAME[s.finish], s.condition && s.condition !== copy.condition && CONDITION_NAME[s.condition], s.lang && s.lang !== copy.lang && LANGS[s.lang], owned.get(p.card.oid) && `own ${owned.get(p.card.oid)}`].filter(Boolean).join(', ')}</span>{twins.length > 0 && <span>Looks the same as {twins.slice(0, 2).join(' and ')}{twins.length > 2 ? ` and ${twins.length - 2} more` : ''}</span>}</>}
                end={picked ? undefined : <Stepper label={`Copies of ${p.card.name}`} value={s.qty} onChange={(qty) => setTray((t) => (qty ? t.map((x) => (x.key === s.key ? { ...x, qty } : x)) : t.filter((x) => x.key !== s.key)))} />} />;
  };
  const where = [lock && db.set(lock)?.name, here ? `Deck: ${here.name}` : deck || (copy.binder && !binders.some((b) => b.id === copy.binder)) ? 'Choose a place, the last one was deleted' : copy.binder ? binders.find((b) => b.id === copy.binder)?.name : 'No binder', ...(here && !log ? [] : [FINISH_NAME[copy.finish], CONDITION_NAME[copy.condition as Condition]])].filter(Boolean).join(', ');

  return (
    <div className="scan">
      <Header title="Scan cards" backTo="" actions={<>{torch !== null && <IconButton icon="light" label="Light" active={torch} onClick={() => void setLight()} />}<IconButton icon="photo" label="Read from a photo" onClick={() => photo.current!.click()} /></>} />
      <input ref={photo} type="file" accept="image/*" multiple hidden onChange={(e) => { const l = [...(e.target.files ?? [])]; if (l.length) void fromPhoto(l); e.target.value = ''; }} />
      <div className={cx('stage', camera !== 'on' && camera !== 'starting' && 'stage-off')} ref={stage}>
        <video ref={video} playsInline muted autoPlay />
        {camera === 'denied' || camera === 'none' ? (
          <Empty title={camera === 'denied' ? 'The camera is turned off for this app' : 'No camera found'} action={<Button kind="main" icon="photo" onClick={() => photo.current!.click()}>Use a photo</Button>}>
            {camera === 'denied' && `${IOS ? 'Allow it in Settings, under Apps, Safari, Camera' : 'Allow it for this site in your browser’s settings'}. Then open this screen again. `}{IOS ? '' : signedIn ? 'Or scan with your phone, signed in to the same account, and the cards show up here within a few seconds. ' : 'With an account, cards you scan on your phone show up here too. '}You can also read cards from photos.
          </Empty>
        ) : (
          <>
            <div className="guide" style={{ aspectRatio: String(CARD_RATIO) }}><span className="guide-name" />{flash > 0 && <span key={flash} className="guide-hit" />}</div>
            {stalled ? <div className="scan-restart"><p>The camera stopped.</p><Button kind="main" onClick={() => reopen.current()}>Restart camera</Button></div> : (
              <div className="scan-status"><p role="status">{reading ? `Reading ${plural(reading, 'photo')}` : status || (ready ? 'Line the card up with the frame' : 'Getting the card reader ready')}</p>{noReader && <button type="button" onClick={() => startAgain.current()}>Try again</button>}{last && <button type="button" onClick={() => found(last, true)} aria-label={`Add another ${last.card.name}`}>+1 same card</button>}{outside && <button type="button" onClick={() => found(outside, false)} aria-label={`Add ${outside.card.name} anyway`}>Add anyway</button>}</div>
            )}
          </>
        )}
      </div>
      <main className="tray">
        <button type="button" className="tray-where" onClick={() => { if (deck && !here) setDeck(''); if (copy.binder && !binders.some((b) => b.id === copy.binder)) setCopy({ ...copy, binder: null }); setDetails(true); }}><span>New scans go to</span><b>{where}</b><Icon name="edit" size={18} /></button>
        {unsafe && <div className="notice notice-bad" role="alert"><p><b>These scans are only in memory.</b> This device is out of space, so keep this screen open until you’ve added them.</p><Button onClick={() => setTray((t) => [...t])}>Try saving again</Button></div>}
        {tray.length ? (
          <>
            <div className="select-bar">
              {picked ? <><span>{picked.size ? `${plural(picked.size, 'row')} chosen` : 'Tap cards to choose them'}</span><Button kind="quiet" onClick={() => setPicked(new Set(picked.size === tray.length ? [] : tray.map((s) => s.key)))}>{picked.size === tray.length ? 'None' : 'All'}</Button><Button kind="quiet" disabled={!picked.size} onClick={() => setPlacing(true)}>Choose binders</Button><Button kind="quiet" onClick={() => setPicked(null)}>Done</Button></>
                : <Button kind="quiet" icon="collection" onClick={() => setPicked(new Set())}>Sort into binders</Button>}
            </div>
            {homeless.length > 0 && (
              <section className="tray-group">
                <div className="notice" role="alert"><p>The {homeless.every((s) => s.deck) ? 'deck' : homeless.some((s) => s.deck) ? 'binder or deck' : 'binder'} {plural(homeless.reduce((n, s) => n + s.qty, 0), 'card')} {homeless.reduce((n, s) => n + s.qty, 0) === 1 ? 'was' : 'were'} scanned for has been deleted. Nothing here is added until you choose another place.</p>
                  <DestSelect label="Put them in" lost value={{ in: 'collection' }} onChange={(d) => { const keys = new Set(homeless.map((s) => s.key)); setTray((t) => t.map((s) => (keys.has(s.key) ? { ...s, deck: d.in === 'deck' ? d.id : undefined, log: undefined, binder: d.in === 'binder' ? d.id : null } : s))); }} /></div>
                {homeless.map(row)}
              </section>
            )}
            {groups.map(([k, { name, deck: forDeck, list }]) => (
              <section key={k} className="tray-group">
                {(groups.length > 1 || homeless.length > 0 || forDeck) && <h2>{name} <small>{plural(list.reduce((n, s) => n + s.qty, 0), 'card')}</small></h2>}
                {forDeck && <label className="check"><input type="checkbox" checked={!!list[0].log} onChange={(e) => { const on = e.target.checked, keys = new Set(list.map((s) => s.key)); setLog(on); setTray((t) => t.map((s) => (keys.has(s.key) ? { ...s, log: on || undefined } : s))); }} /><span>Also log these in my collection. Leave this off if they’re already logged.</span></label>}
                {list.map(row)}
              </section>
            ))}
            {unsure > 0 && (
              <div className="notice"><p>{plural(unsure, 'card')} could be another printing. {unsure === 1 ? 'It isn’t' : 'They aren’t'} added until you’ve checked.</p>
                <div className="action-row"><Button onClick={() => setReviewing(true)}>Check {unsure === 1 ? 'it' : 'them'}</Button><Button disabled={busy || !settled} onClick={() => void commit(true)}>Add all {known} as shown</Button></div></div>
            )}
            {sure.length > 0 && <p className="net" role="status">Adds {doesText}.{does.decks.size > 0 && !does.owned && ' Your collection stays the same.'}</p>}
            <div className="tray-foot"><Button onClick={() => { const before = tray; setTray([]); setLast(undefined); say('Cleared', 'Undo', () => setTray((t) => returnScans(t, before))); }}>Clear</Button>{unsure > 0 && unsure === known
              ? <Button kind="main" wide onClick={() => setReviewing(true)}>Check {plural(unsure, 'card')}</Button>
              : <Button kind="main" wide disabled={busy || !settled || !known} onClick={() => void commit()}>{busy ? 'Saving' : unsure ? `Add ${known - unsure} confirmed` : `Add ${plural(known, 'card')}`}</Button>}</div>
          </>
        ) : <p className="hint">Cards appear here as they’re read. Nothing joins your collection until you tap Add. English cards read best. <button type="button" className="link" onClick={() => go(`search?to=${here ? `deck:${here.id}` : copy.binder ? `binder:${copy.binder}` : 'collection'}`, { replace: true })}>Search by name</button> for anything that won’t scan.</p>}
      </main>
      {placing && picked && <PlaceSheet scans={tray.filter((s) => picked.has(s.key))} binderOf={binderOf} onClose={() => setPlacing(false)} onDone={(f) => { setTray(f); setPlacing(false); setPicked(null); setEditing(undefined); }} />}
      {details && <Sheet title="Scanned cards" onClose={() => setDetails(false)} footer={<Button kind="main" wide onClick={() => setDetails(false)}>Done</Button>}>{decks.length > 0 && <Select label="Scan for" value={here ? deck : ''} onChange={setDeck} options={[['', 'My collection'], ...decks.map((d) => [d.id, `Deck: ${d.name}`] as const)]} />}<p className="hint">{here ? `Cards go in ${here.name}. The details below only matter if you log them in your collection too.` : 'These apply from the next card on, so you can change them partway through a stack.'}</p><CopyFields value={copy} onChange={setCopy} />{tray.some((s) => (s.condition ?? copy.condition) !== copy.condition || (s.lang ?? copy.lang) !== copy.lang) && <Button onClick={() => { setTray((t) => t.map((s) => ({ ...s, condition: copy.condition, lang: copy.lang }))); say('The cards already scanned now have this condition and language'); }}>Use this condition and language for the cards already scanned</Button>}{tray.some((s) => deckOf(s)?.id !== here?.id || (!here && binderOf(s) !== copy.binder)) && <Button onClick={() => { setTray((t) => t.map((s) => ({ ...s, binder: copy.binder, deck: here?.id, log: here && log ? true : undefined }))); say(`Cards already scanned go to ${here?.name ?? binderName(copy.binder)} too`); }}>Move the cards already scanned there too</Button>}<SetPicker label="Only this set" value={lock ? [lock] : []} onChange={(v) => setLock(v[v.length - 1] ?? '')} /><p className="hint">Scanning a box from one set? Choose it here and every card is matched to that set.</p></Sheet>}
      {reviewing && doubtful.length > 0 && <Review key={doubtful[0].key} scan={doubtful[0]} left={doubtful.length} onClose={() => setReviewing(false)} onPick={(p) => {
        const s = doubtful[0];
        setTray((t) => t.map((x) => (x.key === s.key ? { ...x, print: p.id, name: p.card.name, sure: true, picked: true, finish: realFinish(p, x.finish) } : x)));
        if (doubtful.length === 1) setReviewing(false);
      }} onRemove={() => { setTray((t) => t.filter((x) => x.key !== doubtful[0].key)); if (doubtful.length === 1) setReviewing(false); }} />}
      {edit && (() => { const p = db.printById(edit.print)!; return (
        <Sheet title={p.card.name} onClose={() => setEditing(undefined)} footer={<><Button kind="danger" icon="trash" onClick={() => { setTray((t) => t.filter((s) => s.key !== edit.key)); setEditing(undefined); }}>Remove</Button><Button kind="main" wide onClick={() => { change({ sure: true, picked: true }); setEditing(undefined); }}>Done</Button></>}>
          <p className="sheet-lead"><PrintLine print={p} /></p>
          <MenuItem icon="collection" detail={edit.qty > 1 ? 'Move it, or divide the copies between binders' : 'Move it, or log a copy in another binder too'} onClick={() => { setPicked(new Set([edit.key])); setPlacing(true); }}>Goes to {placeName(edit)}</MenuItem>
          {lookalikes(db, p).length > 0 && (
            <div className="filter-group"><h3>These look the same</h3>
              <p className="hint">The camera can’t tell them apart. Promo copies have a stamp or a date on them, and cards from The List have a small symbol in the bottom left corner.</p>
              <div className="print-scroll">{[p, ...lookalikes(db, p)].map((x) => <button type="button" key={x.index} className={cx('print-opt', x.index === p.index && 'on')} aria-pressed={x.index === p.index} onClick={() => change({ print: x.id, sure: true, picked: true, finish: realFinish(x, edit.finish) })}><CardImage print={x} size="small" /><span>{x.set.code.toUpperCase()} #{x.number}</span><small>{x.set.name}</small></button>)}</div>
            </div>
          )}
          <PrintPicker card={p.card} value={p.index} onPick={(x) => change({ print: x.id, sure: true, picked: true, finish: realFinish(x, edit.finish) })} />
          <div className="chips">{(Object.keys(FINISH_BIT) as Finish[]).filter((f) => p.finishes & FINISH_BIT[f]).map((f) => <button type="button" key={f} className="chip" aria-pressed={edit.finish === f} onClick={() => change({ finish: f })}>{FINISH_NAME[f]}</button>)}</div>
          {(!edit.deck || edit.log) && <div className="fields-2"><Select label="Condition" value={edit.condition ?? copy.condition} onChange={(condition) => change({ condition })} options={CONDITIONS.map((c) => [c, CONDITION_NAME[c]])} /><Select label="Language" value={edit.lang ?? copy.lang} onChange={(lang) => change({ lang })} options={Object.entries(LANGS)} /></div>}
        </Sheet>
      ); })()}
    </div>
  );
}

/** One doubtful card at a time, with the set symbol, number and picture of each printing it could be. */
function Review({ scan, left, onPick, onRemove, onClose }: { scan: Scanned; left: number; onPick: (p: Printing) => void; onRemove: () => void; onClose: () => void }) {
  const db = useDB();
  const p = db.printById(scan.print)!;
  const twins = twinsOf(db, scan, p);
  const [pick, setPick] = useState(p);
  const choices = [p, ...twins, ...(pick !== p && !twins.includes(pick) ? [pick] : [])];
  const inSet = p.card.prints.length > choices.length;
  return (
    <Sheet title={p.card.name} onClose={onClose} footer={<><Button kind="danger" icon="trash" onClick={onRemove}>Remove</Button><Button kind="main" wide onClick={() => onPick(pick)}>{left > 1 ? 'This one, next card' : 'This one'}</Button></>}>
      <p className="hint">{left > 1 ? `${left} cards to check. ` : ''}{scan.qty > 1 ? `You scanned ${scan.qty} of these. ` : ''}{scan.sure ? 'The camera can’t tell these apart.' : 'The set couldn’t be read clearly.'} Compare the set symbol, the number at the bottom, and any stamp.</p>
      <div className="print-scroll print-big">{choices.map((x) => (
        <button type="button" key={x.index} className={cx('print-opt', x === pick && 'on')} aria-pressed={x === pick} onClick={() => setPick(x)}>
          <CardImage print={x} /><span className="print-line"><SetIcon set={x.set} rarity={x.rarity} /><span>#{x.number}</span></span><small>{x.set.name}, {x.released.slice(0, 4)}</small>
        </button>
      ))}</div>
      {twins.length > 0 && <p className="hint">Promo copies have a stamp or a date on them. Cards from The List have a small symbol in the bottom left corner.</p>}
      {inSet && <div className="filter-group"><h3>Or another printing</h3><PrintPicker card={p.card} value={pick.index} onPick={setPick} /></div>}
    </Sheet>
  );
}

/** Where scanned cards go. One stack can be divided between binders, and several stacks can go to one binder or a copy to each of several. */
function PlaceSheet({ scans, binderOf, onDone, onClose }: { scans: Scanned[]; binderOf: (s: Scanned) => string | null; onDone: (f: (t: Scanned[]) => Scanned[]) => void; onClose: () => void }) {
  const { binders } = useData();
  const one = scans.length === 1 ? scans[0] : undefined;
  const [parts, setParts] = useState<Map<string | null, number>>(() => new Map(one ? [[binderOf(one), one.qty]] : []));
  const [ticked, setTicked] = useState<(string | null)[]>([]);
  const [making, setMaking] = useState(false);
  const list: [string | null, string][] = [...binders.map((b) => [b.id, b.name] as [string, string]), [null, NO_BINDER]];
  const total = [...parts.values()].reduce((a, b) => a + b, 0), cards = scans.reduce((n, s) => n + s.qty, 0);
  if (making) return <BinderSheet onClose={(id) => { setMaking(false); if (id) { if (one) setParts((p) => new Map(p).set(id, 0)); else setTicked((t) => [...t, id]); } }} />;
  const newKey = () => crypto.randomUUID();
  const save = () => onDone((t) => (one ? splitScan(t, one.key, [...parts].map(([binder, qty]) => ({ binder, qty })), newKey) : sendScans(t, new Set(scans.map((s) => s.key)), ticked, newKey)));
  return (
    <Sheet title={one ? `Where ${one.name?.split(' // ')[0] ?? 'it'} goes` : `Where ${plural(cards, 'card')} go`} onClose={onClose} footer={<Button kind="main" wide disabled={one ? !total : !ticked.length} onClick={save}>{one ? `Use ${plural(total, 'copy', 'copies')}` : ticked.length > 1 ? `Make it ${cards * ticked.length} cards` : 'Move them'}</Button>}>
      <p className="hint">{one ? `You scanned ${one.qty}. Set how many go in each binder.` : 'Pick one binder to move them, or more than one to log a copy in each.'}</p>
      <div className="place-list">{list.map(([id, name]) => one
        ? <div key={id ?? ''}><span>{name}</span><Stepper label={`Copies for ${name}`} value={parts.get(id) ?? 0} onChange={(n) => setParts((p) => new Map(p).set(id, n))} /></div>
        : <label key={id ?? ''} className="check"><input type="checkbox" checked={ticked.includes(id)} onChange={() => setTicked((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]))} /><span>{name}</span></label>)}</div>
      <p role="status">{one ? (total === one.qty ? 'Every copy has a place.' : total > one.qty ? `That’s ${total - one.qty} more than you scanned. They’ll be logged as extra copies.` : `${plural(one.qty - total, 'copy', 'copies')} won’t be logged.`) : ticked.length > 1 ? `Each binder gets its own copy, so ${plural(cards, 'scanned card')} become ${cards * ticked.length} logged cards.` : ''}</p>
      <Button icon="plus" onClick={() => setMaking(true)}>New binder</Button>
    </Sheet>
  );
}
