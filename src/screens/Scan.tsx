import { useCallback, useEffect, useRef, useState } from 'react';
import { FINISH_BIT, type Finish, type Printing } from '../core/cards.ts';
import { realFinish } from '../core/importers.ts';
import { refOf } from '../core/resolve.ts';
import { addEntries, getData, getEpoch, saved, useData } from '../store/store.ts';
import { CONDITION_NAME, type Condition } from '../store/types.ts';
import { CARD_RATIO, centeredBox, glance, impression, keepReader, read, releaseReader, similarity, startReader, type Box } from '../scan/reader.ts';
import { lookalikes } from '../scan/identify.ts';
import { addScan, loadTray, returnScans, saveTray, takeScans, type Scanned } from '../scan/tray.ts';
import { useDB } from '../ui/app-context.ts';
import { SetPicker } from '../ui/browse.tsx';
import { CardRow, CopyFields, FINISH_NAME, PrintLine, PrintPicker, type CopyDetails } from '../ui/cards-ui.tsx';
import { Icon } from '../ui/icons.tsx';
import { Button, CardImage, cx, Empty, Header, IconButton, plural, say, Sheet, Stepper } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';

type Camera = 'starting' | 'on' | 'denied' | 'none';

export function Scan({ binder }: { binder?: string }) {
  const db = useDB();
  const { binders, owned, epoch } = useData();
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  const photo = useRef<HTMLInputElement>(null);
  const [camera, setCamera] = useState<Camera>('starting');
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState('');
  const [flash, setFlash] = useState(0);
  const [torch, setTorch] = useState<boolean | null>(null);
  const [tray, setTray] = useState<Scanned[]>(loadTray);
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
  const [copy, setCopy] = useState<CopyDetails>({ finish: 'nonfoil', condition: 'NM', lang: 'en', binder: binder && getData().binders.some((b) => b.id === binder) ? binder : null });
  const copyRef = useRef(copy);
  copyRef.current = copy;
  const paused = !!editing || details || busy;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  // Signing out, here or in another tab, clears the tray with everything else.
  const started = useRef(getEpoch());
  useEffect(() => { if (epoch !== started.current) { started.current = epoch; setTray([]); setLast(undefined); } }, [epoch]);
  useEffect(() => { if (epoch === started.current) saveTray(tray); }, [tray, epoch]);

  const found = useCallback((print: Printing, sure: boolean) => {
    const finish = realFinish(print, copyRef.current.finish);
    const key = crypto.randomUUID();
    setTray((t) => addScan(t, { print: print.id, finish, sure, name: print.card.name }, key));
    setLast(print);
    setOutside(undefined);
    setFlash((n) => n + 1);
    setStatus(`${print.card.name.split(' // ')[0]}, ${print.set.name}`);
  }, []);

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
    startReader().then(() => { if (!stopped) setReady(true); }).catch((e) => setStatus(e.message));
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

  const count = tray.reduce((n, s) => n + s.qty, 0);
  const commit = async () => {
    // Rows whose printing has left the database stay in the tray to be sorted out.
    const before = tray.filter((s) => db.printById(s.print)), n = before.reduce((k, s) => k + s.qty, 0);
    if (!n) return;
    setBusy(true);
    const undo = addEntries(before.flatMap((s) => { const p = db.printById(s.print); return p ? [{ ...refOf(p), qty: s.qty, finish: s.finish, condition: copy.condition, lang: p.lang !== 'en' ? p.lang : copy.lang, binder: copy.binder }] : []; }));
    // Only let go of the scans once the cards are really on the device.
    try { await saved(); } catch (e) { undo(); setBusy(false); say((e as Error).message); return; }
    setTray((t) => takeScans(t, before));
    setLast(undefined);
    setBusy(false);
    say(`Added ${plural(n, 'card')}${copy.binder ? ` to ${binders.find((b) => b.id === copy.binder)?.name}` : ''}`, 'Undo', () => { undo(); setTray((t) => returnScans(t, before)); });
  };
  const edit = tray.find((s) => s.key === editing);
  const change = (p: Partial<Scanned>) => setTray((t) => t.map((s) => (s.key === editing ? { ...s, ...p } : s)));
  const where = [lock && db.set(lock)?.name, copy.binder ? binders.find((b) => b.id === copy.binder)?.name : 'No binder', FINISH_NAME[copy.finish], CONDITION_NAME[copy.condition as Condition]].join(', ');

  return (
    <div className="scan">
      <Header title="Scan" actions={<>{torch !== null && <IconButton icon="light" label="Light" active={torch} onClick={() => void setLight()} />}<IconButton icon="photo" label="Read from a photo" onClick={() => photo.current!.click()} /></>} />
      <input ref={photo} type="file" accept="image/*" multiple hidden onChange={(e) => { const l = [...(e.target.files ?? [])]; if (l.length) void fromPhoto(l); e.target.value = ''; }} />
      <div className={cx('stage', camera !== 'on' && camera !== 'starting' && 'stage-off')} ref={stage}>
        <video ref={video} playsInline muted autoPlay />
        {camera === 'denied' || camera === 'none' ? (
          <Empty title={camera === 'denied' ? 'The camera is turned off for this app' : 'No camera found'} action={<Button kind="main" icon="photo" onClick={() => photo.current!.click()}>Use a photo</Button>}>
            {camera === 'denied' ? 'Allow it in Settings, under Apps, Safari, Camera. Then open this screen again. You can also read cards from photos.' : 'You can read cards from photos instead.'}
          </Empty>
        ) : (
          <>
            <div className="guide" style={{ aspectRatio: String(CARD_RATIO) }}><span className="guide-name" />{flash > 0 && <span key={flash} className="guide-hit" />}</div>
            {stalled ? <div className="scan-restart"><p>The camera stopped.</p><Button kind="main" onClick={() => reopen.current()}>Restart camera</Button></div> : (
              <div className="scan-status"><p role="status">{reading ? `Reading ${plural(reading, 'photo')}` : status || (ready ? 'Line the card up with the frame' : 'Getting the card reader ready')}</p>{last && <button type="button" onClick={() => found(last, true)} aria-label={`Add another ${last.card.name}`}>+1 same card</button>}{outside && <button type="button" onClick={() => found(outside, false)} aria-label={`Add ${outside.card.name} anyway`}>Add anyway</button>}</div>
            )}
          </>
        )}
      </div>
      <main className="tray">
        <button type="button" className="tray-where" onClick={() => setDetails(true)}><span>Adding to</span><b>{where}</b><Icon name="edit" size={18} /></button>
        {tray.length ? (
          <>
            {tray.map((s) => {
              const p = db.printById(s.print);
              if (!p) return <div key={s.key} className="row lost-row"><span><b>{s.qty} {s.name ?? 'Unknown card'}</b><br /><span className="check-me">Its printing isn’t in the database any more. Remove it and scan or search again.</span></span><Button label={`Remove ${s.name ?? 'unknown card'}`} onClick={() => setTray((t) => t.filter((x) => x.key !== s.key))}>Remove</Button></div>;
              const twins = s.picked ? [] : [...new Set(lookalikes(db, p).map((x) => x.set.name))];
              return <CardRow key={s.key} card={p.card} print={p} onClick={() => setEditing(s.key)}
                sub={<><PrintLine print={p} /><span className={s.sure ? '' : 'check-me'}>{[!s.sure && 'Check the set', s.finish !== 'nonfoil' && FINISH_NAME[s.finish], owned.get(p.card.oid) && `own ${owned.get(p.card.oid)}`].filter(Boolean).join(', ')}</span>{twins.length > 0 && <span>Looks the same as {twins.slice(0, 2).join(' and ')}{twins.length > 2 ? ` and ${twins.length - 2} more` : ''}. Tap if yours has a stamp.</span>}</>}
                end={<Stepper label={`Copies of ${p.card.name}`} value={s.qty} onChange={(qty) => setTray((t) => (qty ? t.map((x) => (x.key === s.key ? { ...x, qty } : x)) : t.filter((x) => x.key !== s.key)))} />} />;
            })}
            <div className="tray-foot"><Button onClick={() => { const before = tray; setTray([]); setLast(undefined); say('Cleared', 'Undo', () => setTray((t) => returnScans(t, before))); }}>Clear</Button><Button kind="main" wide disabled={busy} onClick={() => void commit()}>{busy ? 'Saving' : `Add ${plural(count, 'card')}`}</Button></div>
          </>
        ) : <p className="hint">Cards appear here as they’re read. Nothing joins your collection until you tap Add. English cards read best. <button type="button" className="link" onClick={() => go('search')}>Search by name</button> for anything that won’t scan.</p>}
      </main>
      {details && <Sheet title="Scanned cards" onClose={() => setDetails(false)} footer={<Button kind="main" wide onClick={() => setDetails(false)}>Done</Button>}><p className="hint">These apply to every card you scan. The finish applies from the next card on.</p><CopyFields value={copy} onChange={setCopy} /><SetPicker label="Only this set" value={lock ? [lock] : []} onChange={(v) => setLock(v[v.length - 1] ?? '')} /><p className="hint">Scanning a box from one set? Choose it here and every card is matched to that set.</p></Sheet>}
      {edit && (() => { const p = db.printById(edit.print)!; return (
        <Sheet title={p.card.name} onClose={() => setEditing(undefined)} footer={<><Button kind="danger" icon="trash" onClick={() => { setTray((t) => t.filter((s) => s.key !== edit.key)); setEditing(undefined); }}>Remove</Button><Button kind="main" wide onClick={() => { change({ sure: true, picked: true }); setEditing(undefined); }}>Done</Button></>}>
          <p className="sheet-lead"><PrintLine print={p} /></p>
          {lookalikes(db, p).length > 0 && (
            <div className="filter-group"><h3>These look the same</h3>
              <p className="hint">The camera can’t tell them apart. Promo copies have a stamp or a date on them, and cards from The List have a small symbol in the bottom left corner.</p>
              <div className="print-scroll">{[p, ...lookalikes(db, p)].map((x) => <button type="button" key={x.index} className={cx('print-opt', x.index === p.index && 'on')} aria-pressed={x.index === p.index} onClick={() => change({ print: x.id, sure: true, picked: true, finish: realFinish(x, edit.finish) })}><CardImage print={x} size="small" /><span>{x.set.code.toUpperCase()} #{x.number}</span><small>{x.set.name}</small></button>)}</div>
            </div>
          )}
          <PrintPicker card={p.card} value={p.index} onPick={(x) => change({ print: x.id, sure: true, picked: true, finish: realFinish(x, edit.finish) })} />
          <div className="chips">{(Object.keys(FINISH_BIT) as Finish[]).filter((f) => p.finishes & FINISH_BIT[f]).map((f) => <button type="button" key={f} className="chip" aria-pressed={edit.finish === f} onClick={() => change({ finish: f })}>{FINISH_NAME[f]}</button>)}</div>
        </Sheet>
      ); })()}
    </div>
  );
}
