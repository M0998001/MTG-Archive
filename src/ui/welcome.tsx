import { useState } from 'react';
import { useCloud } from '../store/cloud.ts';
import { SignIn } from '../screens/Account.tsx';
import { Button, Sheet } from './parts.tsx';
import { useRoute } from './router.ts';

const ASKED = 'mtg-archive-asked', DAY = 864e5;
const askedLately = () => { try { return Date.now() - Number(localStorage.getItem(ASKED)) < DAY; } catch { return true; } };
/** Places that ask for an account themselves, or that someone was sent to and should see first. */
const QUIET = ['account', 'friends', 'add', 'with', 'shared', 'join', 'table'];

/** Offers an account on opening the app, at most once a day while nobody is signed in. The app works without one. */
export function Welcome() {
  const cloud = useCloud(), at = useRoute().path[0] ?? '';
  const [done, setDone] = useState(askedLately);
  if (done || !cloud.configured || cloud.session || cloud.resetting || QUIET.includes(at) || !navigator.onLine) return null;
  const later = () => { try { localStorage.setItem(ASKED, String(Date.now())); } catch { /* private mode */ } setDone(true); };
  return (
    <Sheet title={cloud.owner ? 'Sign in again' : 'Welcome to MTG Archive'} onClose={later}>
      <p>{cloud.owner ? `You were signed out of ${cloud.owner}. Sign in to keep syncing and sharing.` : 'Make a free account to keep your collection safe, use it on every device, and share with friends.'}</p>
      <SignIn start={cloud.owner ? 'in' : 'up'} />
      <Button kind="quiet" wide onClick={later}>Continue without an account</Button>
    </Sheet>
  );
}
