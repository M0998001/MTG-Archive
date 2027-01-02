import { useEffect, useMemo, useState } from 'react';
import { CARD, type Card } from '../core/cards.ts';
import { ageText, money } from '../core/prices.ts';
import { applySwaps, spare, upgradable, upgrades, type Swap } from '../core/upgrade.ts';
import { editDeck, newId, save, useData } from '../store/store.ts';
import { useDB } from '../ui/app-context.ts';
import { CardRow } from '../ui/cards-ui.tsx';
import { Button, Empty, Header, plural, say, Segmented, useKept } from '../ui/parts.tsx';
import { usePrices } from '../ui/prices.ts';
import { go } from '../ui/router.ts';

const BUDGETS = [['0', 'Mine', 'Only cards I have'], ['25', '$25'], ['50', '$50'], ['100', '$100'], ['250', '$250']] as const;

export function UpgradePage({ id }: { id: string }) {
  const db = useDB(), { decks, owned } = useData(), deck = decks.find((d) => d.id === id);
  const [budget, setBudget] = useKept<(typeof BUDGETS)[number][0]>('upgrade-budget', '25'), [shared, setShared] = useKept('upgrade-shared', false), [changers, setChangers] = useKept('upgrade-changers', false);
  const buying = budget !== '0', { prices, busy: pricing } = usePrices(buying);
  const [plan, setPlan] = useState<Swap[]>(), [skip, setSkip] = useState(new Set<string>()), [copy, setCopy] = useState(false);
  const fits = useMemo(() => !!deck && upgradable(db, deck), [db, deck]), waiting = buying && !prices;
  useEffect(() => {
    if (!deck || !fits || waiting) return;
    setPlan(undefined); setSkip(new Set());
    // It takes a moment, so let the page show first.
    const t = setTimeout(() => {
      const cost = new Map<string, number | undefined>(), price = (c: Card) => { if (!cost.has(c.oid)) cost.set(c.oid, prices?.cheapest(c.prints.map((i) => db.printing(i)))?.market); return cost.get(c.oid); };
      setPlan(upgrades(db, deck, { free: shared ? owned : spare(owned, decks, deck.id), price, budget: +budget * 100, changers }));
    }, 60);
    return () => clearTimeout(t);
  }, [db, deck, decks, owned, fits, waiting, prices, budget, shared, changers]);
  if (!deck) return <><Header title="Upgrade" backTo="decks" /><main><Empty title="This deck was deleted" action={<Button onClick={() => go('decks')}>Go to your decks</Button>} /></main></>;
  const take = (plan ?? []).filter((s) => !skip.has(s.in.oid)), cost = take.reduce((n, s) => n + s.cents, 0), buy = take.filter((s) => !s.owned).length;
  const flip = (s: Swap) => setSkip((old) => { const n = new Set(old); if (!n.delete(s.in.oid)) n.add(s.in.oid); return n; });
  const apply = () => {
    const nid = newId(), undo = copy ? save([{ ...applySwaps(deck, take), id: nid, name: `${deck.name.slice(0, 70)} upgraded`, added: Date.now(), edited: Date.now() }]) : editDeck(deck.id, (d) => applySwaps(d, take));
    go(`deck/${copy ? nid : deck.id}`, copy ? undefined : { replace: true });
    say(`Swapped ${plural(take.length, 'card')}`, 'Undo', () => { undo(); if (copy) go(`deck/${deck.id}`); });
  };
  return (
    <>
      <Header title="Upgrade" sub={deck.name} backTo={`deck/${deck.id}`} />
      <main>
        {!fits ? <Empty title="This works for Commander decks">It needs a commander and at least 20 other cards, so there’s something to go by.</Empty> : <>
          <Segmented label="How much to spend" value={budget} onChange={setBudget} options={BUDGETS} />
          <div>
            <label className="check"><input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} /><span>Use cards from my other decks<small>Otherwise only copies that no other deck uses count as yours.</small></span></label>
            <label className="check"><input type="checkbox" checked={changers} onChange={(e) => setChangers(e.target.checked)} /><span>Allow Game Changers<small>Wizards’ list of the strongest cards. Having any puts a deck in bracket 3 or higher.</small></span></label>
          </div>
          {waiting && !pricing ? <Empty title="Prices couldn’t be fetched" action={<Button onClick={() => setBudget('0')}>Use only cards I have</Button>}>They’re needed to stay within a budget. Try again when you’re online.</Empty>
            : !plan ? <p className="hint" role="status">{waiting ? 'Getting prices…' : 'Weighing up the deck…'}</p>
            : !plan.length ? <Empty title="No swap is clearly better">{buying ? 'Nothing within this budget would do more for the deck than what’s in it.' : 'Nothing you have free would do more for the deck than what’s in it. Try a budget above.'}</Empty> : <>
              <section>
                <h2>{plural(plan.length, 'swap')}</h2>
                <p className="hint">Most useful first. Uncheck any you don’t want. Lands and your commander stay as they are.</p>
                <div>{plan.map((s) => { const on = !skip.has(s.in.oid), name = s.in.name.split(' // ')[0], old = s.out.name.split(' // ')[0]; return (
                  <div key={s.in.oid} className={on ? 'swap' : 'swap swap-off'}>
                    <CardRow card={s.in} print={db.defaultPrinting(s.in)} onClick={() => go(`card/${s.in.oid}`)}
                      sub={<><span>{s.brings}</span>{!!(s.in.flags & CARD.gameChanger) && <span>Game Changer</span>}<span className={s.owned ? 'ok' : 'row-price'}>{s.owned ? 'You have one' : `from ${money(s.cents)}`}</span></>}
                      end={<input type="checkbox" className="swap-on" aria-label={`Swap ${old} for ${name}`} checked={on} onChange={() => flip(s)} />} />
                    <p>Replaces <button type="button" className="link" onClick={() => go(`card/${s.out.oid}`)}>{old}</button>. {s.why}.</p>
                  </div>
                ); })}</div>
              </section>
              <label className="check"><input type="checkbox" checked={copy} onChange={(e) => setCopy(e.target.checked)} /><span>Make the changes in a copy<small>Keeps this deck as it is.</small></span></label>
              <Button kind="main" wide disabled={!take.length} onClick={apply}>{`Swap ${plural(take.length, 'card')}${cost ? `, about ${money(cost)}` : ''}`}</Button>
              <p className="hint">{buy ? `${plural(buy, 'card')} to buy, at the TCGplayer market price of the cheapest printing, from ${ageText(prices!.taken)}. ` : ''}These come from what each card does and how widely it’s played. The app doesn’t know every combo, so look before you cut a card that matters to you.</p>
            </>}
        </>}
      </main>
    </>
  );
}
