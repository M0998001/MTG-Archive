import { useState } from 'react';
import { NAME_HINT, setUsername } from '../store/people.ts';
import { Button, Field, say } from './parts.tsx';

/** Choose a username, or change it. */
export function UsernameForm({ now = '', onDone }: { now?: string; onDone?: () => void }) {
  const [name, setName] = useState(now);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState('');
  const save = async () => { setBusy(true); setBad(''); try { await setUsername(name); say(`You’re ${name}`); onDone?.(); } catch (e) { setBad((e as Error).message); } setBusy(false); };
  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <Field label={now ? 'New username' : 'Choose a username'} hint={`What friends find you by. ${NAME_HINT}`}>{(id) => <input id={id} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} required maxLength={20} value={name} onChange={(e) => setName(e.target.value.trim())} />}</Field>
      {bad && <p className="problem" role="alert">{bad}</p>}
      <Button type="submit" kind="main" wide disabled={busy || !name || name === now}>{busy ? 'One moment' : 'Save username'}</Button>
    </form>
  );
}
