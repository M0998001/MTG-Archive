// Turning notifications on and off.
import { useEffect, useState } from 'react';
import { useCloud } from '../store/cloud.ts';
import { loadNotices, mute, noticeState, testNotice, turnOff, turnOn, useNotices, type NoticeKind } from '../store/notices.ts';
import { Button, say, usePref } from './parts.tsx';

const KINDS: [NoticeKind, string, string][] = [
  ['friends', 'Friend requests', 'When someone asks, or accepts yours'], ['trades', 'Trades', 'Offers, and how yours turned out'],
  ['nights', 'Game nights', 'Planned, moved or called off, and a reminder the day before'], ['groups', 'Playgroup invitations', 'When a friend invites you to a group'],
];
function useSwitch() {
  const [busy, setBusy] = useState(false), [bad, setBad] = useState('');
  const run = async (f: () => Promise<unknown>, done?: string) => { setBusy(true); setBad(''); try { await f(); if (done) say(done); } catch (e) { setBad((e as Error).message); } setBusy(false); };
  return { busy, bad, run };
}

export function NoticeSettings() {
  const { session } = useCloud(), { on, muted, error } = useNotices(), at = noticeState(on), { busy, bad, run } = useSwitch();
  useEffect(() => { if (session) void loadNotices(); }, [session?.userId]);
  if (!session) return null;
  return (
    <section className="notices">
      <h2>Notifications</h2>
      {at === 'install' ? <p>On an iPhone or iPad, notifications need the app on your Home Screen. In Safari, tap the Share button, then Add to Home Screen. Open it from there and turn them on here.</p>
        : at === 'unsupported' ? <p>This browser can’t show notifications.</p>
        : at === 'blocked' ? <p>Notifications are turned off for this app in your device’s or browser’s settings. Allow them there, then come back here.</p>
        : <label className="check"><input type="checkbox" checked={at === 'on'} disabled={busy} onChange={(e) => void run(e.target.checked ? turnOn : turnOff, e.target.checked ? 'Notifications are on' : 'Notifications are off on this device')} /><span>Notifications on this device<small>Each phone or computer has its own switch</small></span></label>}
      {at === 'on' && muted && <fieldset><legend>What to hear about</legend>{KINDS.map(([k, name, about]) => <label key={k} className="check"><input type="checkbox" checked={!muted.includes(k)} disabled={busy} onChange={(e) => void run(() => mute(k, !e.target.checked))} /><span>{name}<small>{about}</small></span></label>)}</fieldset>}
      {at === 'on' && <Button disabled={busy} onClick={() => void run(testNotice, 'Sent. It should arrive in a few seconds.')}>Send a test</Button>}
      {(bad || (at === 'on' && error)) && <p className="problem" role="alert">{bad || error}</p>}
    </section>
  );
}

/** Asked once, where there's something to hear about. */
export function NoticeOffer() {
  const { on } = useNotices(), at = noticeState(on), [asked, setAsked] = usePref<boolean>('notices-offered', false), { busy, bad, run } = useSwitch();
  useEffect(() => { if (!asked && at === 'off') void loadNotices(); }, []);
  if (asked || at !== 'off') return null;
  return (
    <div className="notice">
      <p>Get a notification when a friend sends you a trade, a request or a game night.</p>
      {bad && <p className="problem" role="alert">{bad}</p>}
      <div className="action-row"><Button onClick={() => setAsked(true)}>Not now</Button><Button kind="main" disabled={busy} onClick={() => void run(async () => { await turnOn(); setAsked(true); }, 'Notifications are on')}>Turn on</Button></div>
    </div>
  );
}
