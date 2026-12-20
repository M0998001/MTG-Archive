import { useMemo, useState } from 'react';
import { formatName } from '../core/formats.ts';
import { versus, type Versus } from '../core/versus.ts';
import { useData } from '../store/store.ts';
import { useDB } from '../ui/app-context.ts';
import { Button, copyText, Empty, Header, IconButton, Segmented, Select } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';

const short = (n: string) => n.split(' // ')[0];
export function ComparePage({ a, b }: { a?: string; b?: string }) {
  const db = useDB(), { decks, owned } = useData(), [show, setShow] = useState<'diff' | 'both'>('diff');
  const one = decks.find((d) => d.id === a) ?? decks[0], two = decks.find((d) => d.id === b && d !== one) ?? decks.find((d) => d !== one && d.format === one?.format) ?? decks.find((d) => d !== one);
  const list = useMemo(() => (one && two ? versus(one, two, (c) => db.card(c.oid)?.name ?? c.name ?? 'Unknown card') : []), [one, two, db]);
  if (!one || !two) return <><Header title="Compare decks" backTo="decks" /><main><Empty title="You need two decks" action={<Button onClick={() => go('decks')}>Go to your decks</Button>}>Once you have a second deck, you can see what the two share.</Empty></main></>;
  const pick = (x: string, y: string) => go(`compare?a=${x}&b=${y}`, { replace: true }), options = decks.map((d) => [d.id, d.name] as const);
  const shared = list.reduce((n, c) => n + Math.min(c.a, c.b), 0), onlyA = list.reduce((n, c) => n + Math.max(0, c.a - c.b), 0), onlyB = list.reduce((n, c) => n + Math.max(0, c.b - c.a), 0);
  const rows = list.filter((c) => (show === 'diff' ? c.a !== c.b : c.a === c.b));
  const text = () => list.filter((c) => c.a !== c.b).map((c) => `${c.b > c.a ? '+' : '-'}${Math.abs(c.b - c.a)} ${short(c.name)}${c.side ? ' (sideboard)' : ''}`).join('\n');
  const part = (title: string, rs: Versus[]) => rs.length > 0 && (
    <table key={title} className="compare">
      <caption>{title}</caption>
      <thead><tr><th scope="col">Card</th><th scope="col">{one.name}</th><th scope="col">{two.name}</th><th scope="col">You own</th></tr></thead>
      <tbody>{rs.map((c) => <tr key={c.oid}><th scope="row">{db.card(c.oid) ? <button type="button" className="link" onClick={() => go(`card/${c.oid}`)}>{short(c.name)}</button> : short(c.name)}</th><td className={c.a > c.b ? 'more' : undefined}>{c.a || '–'}</td><td className={c.b > c.a ? 'more' : undefined}>{c.b || '–'}</td><td>{owned.get(c.oid) ?? 0}</td></tr>)}</tbody>
    </table>
  );
  return (
    <>
      <Header title="Compare decks" backTo="decks" actions={<IconButton icon="list" label="Copy the differences as text" onClick={() => void copyText(text(), 'Differences copied')} />} />
      <main>
        <div className="fields-2">
          <Select label="First deck" value={one.id} onChange={(v) => pick(v, v === two.id ? one.id : two.id)} options={options} />
          <Select label="Second deck" value={two.id} onChange={(v) => pick(v === one.id ? two.id : one.id, v)} options={options} />
        </div>
        <p role="status"><b>{shared} in both.</b> {onlyA} only in {one.name}, {onlyB} only in {two.name}.{one.format !== two.format && ` They’re for different formats, ${formatName(one.format)} and ${formatName(two.format)}.`}</p>
        <Segmented label="Show" value={show} onChange={setShow} options={[['diff', 'Differences'], ['both', 'The same in both']]} />
        {rows.length ? [part('Main deck', rows.filter((c) => !c.side)), part('Sideboard', rows.filter((c) => c.side))] : <p>{show === 'diff' ? 'These two lists have the same cards.' : 'No card is in both in the same number.'}</p>}
      </main>
    </>
  );
}
