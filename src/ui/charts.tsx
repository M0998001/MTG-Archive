// Small charts. Every bar carries its own label and value, so nothing depends on color or on tapping.
import type { ReactNode } from 'react';

export interface Bar { key: string; label: ReactNode; n: number; color?: string; note?: string; /** In place of the number. */ says?: string }

/** @param onOpen shows the cards behind a bar */
export function Bars({ bars, title, total, onOpen }: { bars: Bar[]; title: string; total?: number; onOpen?: (key: string) => void }) {
  const max = Math.max(1, ...bars.map((b) => b.n));
  return (
    <ul className="bars" aria-label={title}>
      {bars.map((b) => {
        const inside = <>
          <span className="bar-label">{b.label}</span>
          <span className="bar-track"><span className={`bar ${b.color ?? ''}`} style={{ width: `${(b.n / max) * 100}%` }} /></span>
          <span className="bar-value">{b.says ?? b.n.toLocaleString()}{b.note ? <small> {b.note}</small> : null}{total ? <small> {Math.round((b.n / total) * 100)}%</small> : null}</span>
        </>;
        return <li key={b.key}>{onOpen && b.n ? <button type="button" className="bar-btn" onClick={() => onOpen(b.key)}>{inside}</button> : inside}</li>;
      })}
    </ul>
  );
}

export function Columns({ values, labels, title, onOpen }: { values: number[]; labels: string[]; title: string; onOpen?: (i: number) => void }) {
  const max = Math.max(1, ...values);
  return (
    <ol className="columns" aria-label={title}>
      {values.map((n, i) => (
        <li key={labels[i]} className={onOpen && n ? 'col-open' : undefined}>
          {onOpen && n > 0 && <button type="button" className="col-btn" aria-label={`Show the ${n} at ${labels[i]}`} onClick={() => onOpen(i)} />}
          <span className="col-value">{n || ''}</span>
          <span className="col" style={{ height: `${(n / max) * 100}%` }} />
          <span className="col-label">{labels[i]}</span>
        </li>
      ))}
    </ol>
  );
}

/** Progress toward a target: how much there is, with a tick where the target sits. */
export function Meter({ have, want }: { have: number; want: number }) {
  const top = Math.max(have, want * 1.25, 1);
  return (
    <span className="meter" aria-hidden="true">
      <span className="meter-fill" style={{ width: `${(have / top) * 100}%` }} />
      <span className="meter-tick" style={{ left: `${(want / top) * 100}%` }} />
    </span>
  );
}
