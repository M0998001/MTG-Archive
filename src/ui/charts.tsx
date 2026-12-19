// Small charts. Every bar carries its own label and value, so nothing depends on color or on tapping.
import type { ReactNode } from 'react';

export interface Bar { key: string; label: ReactNode; n: number; color?: string; note?: string }

export function Bars({ bars, title, total }: { bars: Bar[]; title: string; total?: number }) {
  const max = Math.max(1, ...bars.map((b) => b.n));
  return (
    <ul className="bars" aria-label={title}>
      {bars.map((b) => (
        <li key={b.key}>
          <span className="bar-label">{b.label}</span>
          <span className="bar-track"><span className={`bar ${b.color ?? ''}`} style={{ width: `${(b.n / max) * 100}%` }} /></span>
          <span className="bar-value">{b.n.toLocaleString()}{total ? <small> {Math.round((b.n / total) * 100)}%</small> : null}</span>
        </li>
      ))}
    </ul>
  );
}

export function Columns({ values, labels, title }: { values: number[]; labels: string[]; title: string }) {
  const max = Math.max(1, ...values);
  return (
    <ol className="columns" aria-label={title}>
      {values.map((n, i) => (
        <li key={labels[i]}>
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
