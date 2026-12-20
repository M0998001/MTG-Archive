import { useMemo, useState } from 'react';
import { builds, byCloseness, standingText, type Build, type Standing } from '../core/build.ts';
import { formatName } from '../core/formats.ts';
import { useData } from '../store/store.ts';
import { useDB } from '../ui/app-context.ts';
import { GapsSheet, missingText, useBuildRules, useBuilds, type Rules } from '../ui/build.tsx';
import { Icon } from '../ui/icons.tsx';
import { Button, copyText, cx, Empty, Header, plural, Segmented, useKept } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';

const TITLE: Record<Standing, string> = { ready: 'Ready to build', short: 'Missing some cards', fix: 'Not legal yet', check: 'Check the rules', draft: 'Still a draft' };
const short = (b: Build) => b.gaps.reduce((n, g) => n + g.need, 0);
const figure = (b: Build) => (b.standing === 'draft' ? `${b.check.count} listed` : `${b.have} / ${b.total}`);

export function BuildPage() {
  const { decks } = useData();
  const [way, setWay] = useKept<'alone' | 'together'>('build-way', 'alone');
  const r = useBuildRules();
  if (!decks.length) return <><Header title="What can I build?" backTo="decks" /><main><Empty title="No deck lists yet" action={<><Button kind="main" icon="upload" onClick={() => go('import?to=deck')}>Import a deck list</Button><Button onClick={() => go('decks')}>Create a deck</Button></>}>Save a few lists and this shows which of them your cards can make, and what the others still need.</Empty></main></>;
  return (
    <>
      <Header title="What can I build?" backTo="decks"><Segmented label="Check decks" value={way} onChange={setWay} options={[['alone', 'One at a time'], ['together', 'All at once']]} /></Header>
      <main>
        {way === 'alone' ? <Alone rules={r} /> : <Together rules={r} />}
        <section className="panel">
          <h2>What counts</h2>
          <Check on={r.basics} onChange={r.setBasics} detail="Handy if you don’t log them">I always have enough basic lands</Check>
          <Check on={r.strict} onChange={r.setStrict} detail="Off, any printing of a card will do">Only the exact printings my lists name</Check>
        </section>
        <p className="hint">Checking never sets cards aside or changes your collection.</p>
      </main>
    </>
  );
}

function Alone({ rules }: { rules: Rules }) {
  const db = useDB(), list = useBuilds(rules);
  const [open, setOpen] = useState<string>();
  const sorted = [...list].sort(byCloseness), shown = list.find((b) => b.deck.id === open), ready = list.filter((b) => b.standing === 'ready').length;
  return (
    <>
      <p role="status">{list.length === 1 ? (ready ? 'Your cards can make this deck.' : 'This deck can’t be built yet.') : ready ? `Your cards can make ${ready === list.length ? `all ${ready} decks` : `${ready} of ${plural(list.length, 'deck')}`}, one at a time.` : `None of your ${plural(list.length, 'deck')} can be built yet.`}</p>
      {(Object.keys(TITLE) as Standing[]).map((s) => { const l = sorted.filter((b) => b.standing === s); return l.length > 0 && <section key={s}><h2>{TITLE[s]}</h2><div className="plain-list">{l.map((b) => <Row key={b.deck.id} b={b} text={standingText(db, b)} onClick={() => setOpen(b.deck.id)} />)}</div></section>; })}
      {shown && <GapsSheet build={shown} onClose={() => setOpen(undefined)} />}
    </>
  );
}

function Check({ on, onChange, detail, children }: { on: boolean; onChange: (v: boolean) => void; detail: string; children: string }) {
  return <label className="check"><input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} /><span>{children}<small>{detail}</small></span></label>;
}

function Row({ b, text, onClick }: { b: Build; text: string; onClick: () => void }) {
  return <button type="button" className="build-row" onClick={onClick}><b>{b.deck.name}</b><b className={b.standing === 'ready' ? 'ok' : undefined}>{b.standing === 'ready' && <Icon name="check" size={16} />}{figure(b)}</b><small>{formatName(b.deck.format)}. {text}</small></button>;
}

function Together({ rules: { strict, basics } }: { rules: Rules }) {
  const db = useDB(), { decks, entries, owned } = useData();
  const [order, setOrder] = useKept<string[]>('build-order', []);
  const [open, setOpen] = useState<string>();
  const chosen = order.flatMap((id) => decks.find((d) => d.id === id) ?? []);
  const list = useMemo(() => builds(db, chosen, entries, { together: true, strict, basics }), [db, decks, order, entries, strict, basics]);
  const by = new Map(list.map((b) => [b.deck.id, b])), shown = open ? by.get(open) : undefined, missing = list.reduce((n, b) => n + short(b), 0), other = list.filter((b) => b.standing !== 'ready' && b.standing !== 'short').length;
  /** What's left for one deck after the others take theirs, plus what it has itself. */
  const free = useMemo(() => {
    if (!shown) return undefined;
    const m = new Map(owned);
    for (const b of list) if (b !== shown) {
      const need = new Map<string, number>();
      for (const c of b.deck.cards) if (c.board !== 'maybe') need.set(c.oid, (need.get(c.oid) ?? 0) + c.qty);
      for (const g of b.gaps) need.set(g.line.oid, need.get(g.line.oid)! - g.need);
      for (const [oid, n] of need) m.set(oid, Math.max(0, (m.get(oid) ?? 0) - n));
    }
    return m;
  }, [list, shown, owned]);
  return (
    <>
      <p role="status">{chosen.length < 2 ? 'Choose the decks you want built at the same time. Earlier ones get their cards first.' : other ? `${plural(other, 'of these lists', 'of these lists')} ${other === 1 ? 'isn’t' : 'aren’t'} finished or legal yet${missing ? `, and ${plural(missing, 'card')} ${missing === 1 ? 'is' : 'are'} missing in all` : ''}.` : missing ? `Built together, these ${chosen.length} decks are ${plural(missing, 'card')} short.` : `All ${chosen.length} of these can be built at once.`}</p>
      <div className="plain-list">{decks.map((d) => {
        const at = order.indexOf(d.id), b = by.get(d.id);
        return (
          <div key={d.id} className={cx('build-pick', at >= 0 && 'build-on')}>
            <button type="button" aria-pressed={at >= 0} aria-label={`${d.name}${at >= 0 ? `, number ${chosen.findIndex((x) => x.id === d.id) + 1}` : ''}`} onClick={() => setOrder(at >= 0 ? order.filter((x) => x !== d.id) : [...chosen.map((x) => x.id), d.id])}>
              <span className="tick" aria-hidden="true">{at >= 0 && chosen.findIndex((x) => x.id === d.id) + 1}</span>
              <span><b>{d.name}</b><small>{formatName(d.format)}{b && `. ${standingText(db, b)}`}</small></span>
              {b && <b className={b.standing === 'ready' ? 'ok' : undefined}>{figure(b)}</b>}
            </button>
            {b && b.standing !== 'ready' && <Button kind="quiet" label={`What ${d.name} is missing`} onClick={() => setOpen(d.id)}>See why</Button>}
          </div>
        );
      })}</div>
      {missing > 0 && chosen.length > 1 && <div className="after-list"><Button icon="list" onClick={() => void copyText(total(list), `Copied ${plural(missing, 'missing card')}`)}>Copy the missing cards</Button></div>}
      {shown && <GapsSheet build={shown} together={chosen.length > 1} free={free} onClose={() => setOpen(undefined)} />}
    </>
  );
}
/** Everything short across the decks, a card at a time. */
function total(list: Build[]): string {
  if (list.length === 1) return missingText(list[0]);
  const m = new Map<string, { name: string; n: number }>();
  for (const b of list) for (const g of b.gaps) m.set(g.line.oid, { name: g.name, n: (m.get(g.line.oid)?.n ?? 0) + g.need });
  return [...m.values()].map((x) => `${x.n} ${x.name}`).join('\n');
}
