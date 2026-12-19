import { useCallback, useEffect, useRef, useState } from 'react';
import { FINISH_BIT, type Finish, type Printing } from '../core/cards.ts';
import { realFinish } from '../core/importers.ts';
import { addEntries, getData, useData } from '../store/store.ts';
import { CONDITION_NAME, type Condition } from '../store/types.ts';
import { CARD_RATIO, centeredBox, glance, read, startReader, type Box } from '../scan/reader.ts';
import { useDB } from '../ui/app-context.ts';
import { CardRow, CopyFields, FINISH_NAME, PrintLine, PrintPicker, type CopyDetails } from '../ui/cards-ui.tsx';
import { Icon } from '../ui/icons.tsx';
import { Button, cx, Empty, Header, IconButton, plural, say, Sheet, Stepper } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';

interface Scanned { key: string; print: string; qty: number; finish: Finish; sure: boolean }
const TRAY = 'mtg-archive-scan-tray';
const loadTray = (): Scanned[] => { try { return JSON.parse(localStorage.getItem(TRAY) ?? '[]'); } catch { return []; } };
type Camera = 'starting' | 'on' | 'denied' | 'none';

export function Scan({ binder }: { binder?: string }) {
  const db = useDB();
  const { binders, owned } = useData();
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
  const [copy, setCopy] = useState<CopyDetails>({ finish: 'nonfoil', condition: 'NM', lang: 'en', binder: binder && getData().binders.some((b) => b.id === binder) ? binder : null });
  const copyRef = useRef(copy);
  copyRef.current = copy;
  const paused = !!editing || details;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => { try { localStorage.setItem(TRAY, JSON.stringify(tray)); } catch { /* storage full: the tray still works until closed */ } }, [tray]);

  const found = useCallback((print: Printing, sure: boolean) => {
    const finish = realFinish(print, copyRef.current.finish);
    setTray((t) => {
      const same = t[0]?.print === print.id && t[0].finish === finish;
      return same ? [{ ...t[0], qty: t[0].qty + 1 }, ...t.slice(1)] : [{ key: crypto.randomUUID(), print: print.id, qty: 1, finish, sure }, ...t];
    });
    setFlash((n) => n + 1);
    setStatus(`${print.card.name.split(' // ')[0]}, ${print.set.name}`);
  }, []);

  // Camera -----------------------------------------------------------------------------------------------------
  useEffect(() => {
    let stopped = false;
    const open = async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setCamera('none'); return; }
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
        await video.current!.play().catch(() => {});
        setCamera('on');
      } catch (e) { if (!stopped) setCamera((e as Error).name === 'NotAllowedError' ? 'denied' : 'none'); }
    };
    void open();
    const wake = () => { if (document.visibilityState === 'visible' && track.current?.readyState === 'ended') void open(); };
    document.addEventListener('visibilitychange', wake);
    startReader().then(() => { if (!stopped) setReady(true); }).catch((e) => setStatus(e.message));
    return () => { stopped = true; document.removeEventListener('visibilitychange', wake); track.current?.stop(); };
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
      let last = '', lastSeen = 0, held = '';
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
          const g = await glance(db, frame, box);
          if (stop) return;
          if (typeof g === 'string' || !g.name.sure) {
            // The last card has been taken away once nothing is readable for a moment, so the same name can be scanned again.
            if (held && Date.now() - lastSeen > 900) { held = ''; setStatus(''); }
            if (!held) setStatus(g === 'blurry' ? 'Hold steady' : '');
            last = '';
            continue;
          }
          const oid = g.name.card.oid;
          if (oid === held) { lastSeen = Date.now(); continue; }
          // Two readings must agree before a card counts, unless the first was nearly perfect.
          if (oid !== last && g.name.score < 0.97) { last = oid; continue; }
          const r = await read(db, frame, box, g);
          if (stop || typeof r === 'string') continue;
          held = oid; lastSeen = Date.now(); last = '';
          found(r.print, r.printSure);
        } catch (e) { setStatus((e as Error).message); await new Promise((r) => setTimeout(r, 1500)); }
      }
    })();
    return () => { stop = true; };
  }, [camera, ready, db, found, guideBox]);

  const fromPhoto = async (files: FileList) => {
    for (const f of files) {
      setStatus('Reading photo');
      try {
        const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' });
        let done = false;
        for (const fill of [1, 0.92, 0.84, 0.75]) {
          const r = await read(db, bmp, centeredBox(bmp.width, bmp.height, fill));
          if (typeof r !== 'string' && r.sure) { found(r.print, r.printSure); done = true; break; }
        }
        bmp.close();
        if (!done) { setStatus(''); say('No card found in that photo. Crop it so the card fills the picture.'); }
      } catch (e) { setStatus(''); say((e as Error).message || 'That photo could not be opened.'); }
    }
  };
  const setLight = async () => {
    const on = !torch;
    try { await track.current?.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }); setTorch(on); } catch { setTorch(null); }
  };

  const count = tray.reduce((n, s) => n + s.qty, 0);
  const commit = () => {
    const undo = addEntries(tray.flatMap((s) => { const p = db.printById(s.print); return p ? [{ print: p.id, oid: p.card.oid, qty: s.qty, finish: s.finish, condition: copy.condition, lang: p.lang !== 'en' ? p.lang : copy.lang, binder: copy.binder }] : []; }));
    const before = tray;
    setTray([]);
    say(`Added ${plural(count, 'card')}${copy.binder ? ` to ${binders.find((b) => b.id === copy.binder)?.name}` : ''}`, 'Undo', () => { undo(); setTray(before); });
  };
  const edit = tray.find((s) => s.key === editing);
  const change = (p: Partial<Scanned>) => setTray((t) => t.map((s) => (s.key === editing ? { ...s, ...p } : s)));
  const where = [copy.binder ? binders.find((b) => b.id === copy.binder)?.name : 'No binder', FINISH_NAME[copy.finish], CONDITION_NAME[copy.condition as Condition]].join(', ');

  return (
    <div className="scan">
      <Header title="Scan" actions={<>{torch !== null && <IconButton icon="light" label="Light" active={torch} onClick={() => void setLight()} />}<IconButton icon="photo" label="Read from a photo" onClick={() => photo.current!.click()} /></>} />
      <input ref={photo} type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files?.length) void fromPhoto(e.target.files); e.target.value = ''; }} />
      <div className={cx('stage', camera !== 'on' && camera !== 'starting' && 'stage-off')} ref={stage}>
        <video ref={video} playsInline muted autoPlay />
        {camera === 'denied' || camera === 'none' ? (
          <Empty title={camera === 'denied' ? 'The camera is turned off for this app' : 'No camera found'} action={<Button kind="main" icon="photo" onClick={() => photo.current!.click()}>Use a photo</Button>}>
            {camera === 'denied' ? 'Allow it in Settings, under Apps, Safari, Camera. Then open this screen again. You can also read cards from photos.' : 'You can read cards from photos instead.'}
          </Empty>
        ) : (
          <>
            <div className="guide" style={{ aspectRatio: String(CARD_RATIO) }}><span className="guide-name" />{flash > 0 && <span key={flash} className="guide-hit" />}</div>
            <p className="scan-status" role="status">{status || (ready ? 'Line the card up with the frame' : 'Getting the card reader ready')}</p>
          </>
        )}
      </div>
      <main className="tray">
        <button type="button" className="tray-where" onClick={() => setDetails(true)}><span>Adding to</span><b>{where}</b><Icon name="edit" size={18} /></button>
        {tray.length ? (
          <>
            {tray.map((s) => {
              const p = db.printById(s.print);
              if (!p) return null;
              return <CardRow key={s.key} card={p.card} print={p} onClick={() => setEditing(s.key)}
                sub={<><PrintLine print={p} /><span className={s.sure ? '' : 'check-me'}>{[!s.sure && 'Check the set', s.finish !== 'nonfoil' && FINISH_NAME[s.finish], owned.get(p.card.oid) && `own ${owned.get(p.card.oid)}`].filter(Boolean).join(', ')}</span></>}
                end={<Stepper label={`Copies of ${p.card.name}`} value={s.qty} onChange={(qty) => setTray((t) => (qty ? t.map((x) => (x.key === s.key ? { ...x, qty } : x)) : t.filter((x) => x.key !== s.key)))} />} />;
            })}
            <div className="tray-foot"><Button onClick={() => { const before = tray; setTray([]); say('Cleared', 'Undo', () => setTray(before)); }}>Clear</Button><Button kind="main" wide onClick={commit}>Add {plural(count, 'card')}</Button></div>
          </>
        ) : <p className="hint">Cards appear here as they’re read. Nothing joins your collection until you tap Add. English cards read best. <button type="button" className="link" onClick={() => go('search')}>Search by name</button> for anything that won’t scan.</p>}
      </main>
      {details && <Sheet title="Scanned cards" onClose={() => setDetails(false)} footer={<Button kind="main" wide onClick={() => setDetails(false)}>Done</Button>}><p className="hint">These apply to every card you scan. The finish applies from the next card on.</p><CopyFields value={copy} onChange={setCopy} /></Sheet>}
      {edit && (() => { const p = db.printById(edit.print)!; return (
        <Sheet title={p.card.name} onClose={() => setEditing(undefined)} footer={<><Button kind="danger" icon="trash" onClick={() => { setTray((t) => t.filter((s) => s.key !== edit.key)); setEditing(undefined); }}>Remove</Button><Button kind="main" wide onClick={() => { change({ sure: true }); setEditing(undefined); }}>Done</Button></>}>
          <p className="sheet-lead"><PrintLine print={p} /></p>
          <PrintPicker card={p.card} value={p.index} onPick={(x) => change({ print: x.id, sure: true, finish: realFinish(x, edit.finish) })} />
          <div className="chips">{(Object.keys(FINISH_BIT) as Finish[]).filter((f) => p.finishes & FINISH_BIT[f]).map((f) => <button type="button" key={f} className="chip" aria-pressed={edit.finish === f} onClick={() => change({ finish: f })}>{FINISH_NAME[f]}</button>)}</div>
        </Sheet>
      ); })()}
    </div>
  );
}
