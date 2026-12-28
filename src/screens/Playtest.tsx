import { useEffect, useMemo, useState } from 'react';
import { BRACKETS } from '../core/power.ts';
import { listVersions, useData } from '../store/store.ts';
import type { Version } from '../store/history.ts';
import { useDB } from '../ui/app-context.ts';
import { useCombos } from '../ui/use-combos.ts';
import { copyText, Header, say } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';
import { Watch } from './Watch.tsx';
import { deckArt, leadOf } from './Decks.tsx';
import type { Deck } from '../store/types.ts';
import { Icon } from '../ui/icons.tsx';
import { generate, plans, prepare, type Seat, type Setup } from '../playtest/decks.ts';
import { letter, type Game } from '../playtest/game.ts';
import { lineup, schedule, summary, trial, type Panel, type Run, type Trial } from '../playtest/lab.ts';

declare const __PLAYTEST__: string;
const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];
type Choice = { id: string; plan: number; bracket: number; seed: number };
const pct = (v: number) => (100 * v).toFixed(1).replace(/\.0$/, '') + '%';

function Title({ title, sub }: { title: string; sub: string }) {
  return <div className="pt-title"><h2>{title}</h2><p>{sub}</p></div>;
}
/** One player before the match: their commander's picture, or whatever stands for a deck that can't be played yet. */
function Side({ mark, setup, deck }: { mark: string; setup: Setup; deck?: Deck }) {
  const db = useDB(), chief = setup.seat?.command[0]?.name, card = chief ? db.byName(chief) : undefined;
  const print = card ? db.printById(setup.seat!.prints?.[card.name] ?? '') ?? db.defaultPrinting(card) : deck && leadOf(db, deck);
  return <div className="pt-side"><i style={deckArt(print || undefined)}><b>{mark}</b>{print && <span className="art-credit">{print.artist}</span>}</i>
    <span><strong>{setup.seat?.name ?? deck?.name ?? 'No deck yet'}</strong><small>{setup.error ? 'Can’t play yet, see below' : chief?.split(' // ')[0]}</small></span></div>;
}
function Contents({ seat }: { seat: Seat }) {
  const counts = new Map<string, number>();
  for (const c of seat.library) counts.set(c.name, (counts.get(c.name) ?? 0) + 1);
  const missing=seat.library.concat(seat.command).filter(c=>c.proxy).length;
  return <><span className="hint">{100-missing}/100 cards supported{!missing && !seat.loose?.length && ' · No substitutions'}{!!seat.loose?.length && ` · ${seat.loose.length} ${seat.loose.length === 1 ? 'stand-in' : 'stand-ins'}`}{!!seat.lines?.length && ` · ${seat.lines.length} winning ${seat.lines.length === 1 ? 'combo' : 'combos'} known`}</span>
  <details><summary>{seat.command.map(c => c.name).join(' + ')} · 100 cards</summary>
    <ul>{[...counts].map(([name,n]) => <li key={name}>{n} × {name}</li>)}</ul>
    {!!seat.lines?.length && <><b className="part">Combos this pilot looks for</b><ul>{seat.lines.map((l,i) => <li key={i}>{l.cards.map(c => c.name).join(' + ')} · {l.makes}</li>)}</ul></>}
    {!!seat.near?.length && <><b className="part">Played with a shortcut</b><p className="hint">Part of what these say is left out or done a simpler way.</p><ul>{seat.near.map(n => <li key={n}>{n}</li>)}</ul></>}
    {!!seat.loose?.length && <><b className="part">Stand-ins</b><p className="hint">Rare cards that only do something close to what they really say.</p><ul>{seat.loose.map(n => <li key={n}>{n}</li>)}</ul></>}
    {!!seat.gaps.length && <><b className="part">Simplifications</b><ul>{seat.gaps.map((x,i) => <li key={i}>{x}</li>)}</ul></>}
  </details></>;
}

/** @param deck the saved deck to start with */
export function Playtest({ deck }: { deck?: string }) {
  const db = useDB(), { decks } = useData();
  const saved = useMemo(() => decks.filter(d => d.format === 'commander'), [decks]);
  const { combos, failed, retry } = useCombos(saved.length > 0);
  const [size, setSize] = useState(2);
  const [choices, setChoices] = useState<Choice[]>(() => [0,1,2,3].map(i => ({
    id: i ? '' : (saved.find(d => d.id === deck) ?? saved[0])?.id ?? '', plan: i % plans.length, bracket: 2, seed: seed()
  })));
  const [mode, setMode] = useState<Panel>('table');
  const multi = mode !== 'table';
  const [games, setGames] = useState(1), [compare, setCompare] = useState('');
  const [versions, setVersions] = useState<Version[]>([]);
  const [simple, setSimple] = useState(false);
  const [run, setRun] = useState<Run>();
  const [first, setFirst] = useState(-1);
  const owner = choices[0].id;
  useEffect(() => {
    let live = true;
    if (owner) void listVersions(owner).then(v => { if (live) setVersions(v.filter(x => x.deck.format === 'commander')); }).catch(() => { if (live) setVersions([]); });
    return () => { live = false; };
  }, [owner]);
  function change(i: number, patch: Partial<Choice>) {
    setChoices(old => old.map((x,j) => j === i ? { ...x, ...patch } : x));
    if (!i) { setCompare(''); setVersions([]); }
    setSimple(false);
  }
  const setup = useMemo(() => choices.slice(0,size).map((x): Setup => {
    if (!x.id) return generate(db, x.bracket, x.seed, x.plan);
    const deck = saved.find(d => d.id === x.id);
    return deck ? prepare(db, deck, combos) : { error: 'Choose an available deck.' };
  }), [choices, size, saved, db, combos]);
  const version = versions.find(v => 'v' + v.at === compare);
  const other = version?.deck ?? saved.find(d => d.id === compare);
  const variant: Setup | undefined = !multi && games > 1 && compare ? other ? prepare(db, { name: version?.name || other.name, cards: other.cards }, combos) : { error: 'Select another list.' } : undefined;
  const checks = variant ? [...setup, variant] : setup;
  const gaps = checks.reduce((n,s) => n + (s.seat?.gaps.length ?? 0), 0);
  const blocked = checks.findIndex(s => !s.seat);
  const ready = checks.every(s => s.seat) && (!gaps || simple);
  /** Every saved Commander deck's simplified cards as text, to paste to whoever is adding cards. */
  function copyGaps() {
    const lists = saved.map(d => { const s = prepare(db, d, combos); return { name: d.name, error: s.error, near: (s.seat?.near?.length ?? 0) + (s.seat?.loose?.length ?? 0), gaps: [...new Set(s.seat?.gaps ?? [])] }; }), near = lists.reduce((k,l) => k + l.near, 0), n = lists.reduce((k,l) => k + l.gaps.length, 0), bad = lists.filter(l => l.error);
    if (!n && !bad.length) { say(near ? `Every card in your Commander decks is played. ${near} ${near === 1 ? 'takes' : 'take'} a shortcut or a stand-in, listed under each deck` : 'Every card in your Commander decks is fully played'); return; }
    void copyText(lists.filter(l => l.error || l.gaps.length).map(l => `${l.name}\n${l.error ? `Not checked: ${l.error}` : l.gaps.map(g => `- ${g}`).join('\n')}`).join('\n\n'), `Copied ${n} ${n === 1 ? 'card' : 'cards'} from ${lists.length} ${lists.length === 1 ? 'deck' : 'decks'}${bad.length ? `. ${bad.length} couldn’t be checked` : ''}`);
  }
  function start() {
    if (!ready) return;
    const pairs = schedule(size, mode, 10);
    setRun({ seats: setup.map(s => s.seat!), mode, pairs, variant: variant?.seat, seed: seed(), games: pairs.length || games, simplified: !!gaps,
      first: first < 0 ? seed() % size : first });
    window.scrollTo(0,0);
  }
  return <><Header top title="Playtest" sub="Commander matches that play themselves" />
    <main className="pt-shell">{run ? <Session run={run} close={() => { setRun(undefined); window.scrollTo(0,0); }} /> : <>
      <div className="pt-versus">{checks.map((c, i) => <Side key={i} mark={i < size ? letter(i) : '↔'} setup={c} deck={i < size ? saved.find(d => d.id === choices[i].id) : version?.deck ?? other} />)}</div>
      <section className="pt-box">
        <label>Test type<select value={mode} onChange={e => { setMode(e.target.value as Panel); setSimple(false); }}>
          <option value="table">One table · 2–4 players</option>
          <option value="gauntlet">Gauntlet · A against each rival</option>
          <option value="league">Tournament · Every pairing</option>
        </select></label>
        <h3>{multi ? 'Decks' : 'Players'}</h3>
        <div className="segmented" role="group" aria-label="Players">{[2,3,4].map(i =>
          <button key={i} aria-pressed={size === i} onClick={() => { setSize(i); setFirst(-1); setSimple(false); }}>{i}</button>)}</div>
        <p className="hint">{multi ? 'Head-to-head Commander · 10 games per pairing. Each deck goes first five times in each matchup.' : '40 life each. Both sides play themselves, card by card, and you watch. More than two players works too.'}</p>
      </section>
      <div className="pt-grid">{setup.map((s,i) => {
        const x = choices[i], label = letter(i) + (i ? ' · Opponent' : ' · Your deck');
        return <section className="pt-box" key={i}>
          <label>{label}
            <select value={x.id} onChange={e => change(i, { id: e.target.value })}>
              <option value="">{i ? 'Generated opponent' : 'Try a sample deck'}</option>
              {saved.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>
          {!x.id ? <>
            <label>Strategy {letter(i)}<select value={x.plan} onChange={e => change(i,{plan: +e.target.value})}>
              {plans.map((p,j) => <option key={j} value={j}>{p.name}</option>)}
            </select></label>
            <label>Bracket {letter(i)}<select value={x.bracket} onChange={e => change(i,{bracket: +e.target.value})}>
              {BRACKETS.map(b => <option key={b.n} value={b.n}>{b.n} · {b.name}</option>)}
            </select></label>
            <button className="btn" onClick={() => change(i,{seed:seed()})}>Reroll {letter(i)}</button>
          </> : <button className="link" onClick={() => go('deck/' + x.id)}>Open deck</button>}
          {s.error && <p role="alert">{s.error}</p>}
          {s.seat && <Contents seat={s.seat} />}
          {!!s.seat?.gaps.length && <b>{s.seat.gaps.length} {s.seat.gaps.length === 1 ? 'simplification' : 'simplifications'} required</b>}
        </section>;
      })}</div>
      {failed && !combos && <p className="hint">The list of known combos couldn’t be downloaded, so pilots won’t look for them. <button className="link" onClick={retry}>Try again</button></p>}
      {!!saved.length && !multi && <button className="btn" onClick={copyGaps}>Copy simplified cards from all my decks</button>}
      {!saved.length && <button className="btn" onClick={() => go('decks')}>Create a Commander deck</button>}
      {!multi && <section className="pt-box">
        <h3>More games</h3>
        <label>Games<select aria-label="Games" value={games} onChange={e => { setGames(+e.target.value); setSimple(false); }}>
          {[1,10,50,100].map(n => <option key={n} value={n}>{n === 1 ? '1 · Watch a game' : n + ' · Test this table'}</option>)}
        </select></label>
        <label>{games === 1 ? 'First player' : 'First player · rotates each game'}<select value={first} onChange={e => setFirst(+e.target.value)}>
          <option value={-1}>Random</option>{setup.map((_,i) => <option key={i} value={i}>{letter(i)}</option>)}
        </select></label>
        {games > 1 && <><label>Compare seat A with<select aria-label="Compare seat A with" value={compare} onChange={e => { setCompare(e.target.value); setSimple(false); }}>
          <option value="">No comparison</option>
          {versions.map(v => <option key={v.at} value={'v'+v.at}>Version · {v.name}</option>)}
          {saved.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select></label>
        {variant?.error && <p role="alert">{variant.error}</p>}
        {variant?.seat && <><Contents seat={variant.seat}/><p>{games} matched pairs · {games * 2} games. Same opponents, seeds and starting seats.</p></>}</>}
      </section>}
      <section className="pt-box">
        <h3>About these matches</h3>
        <p>{plans.length} experimental strategies. Brackets guide deck construction. Their strength hasn’t been verified, especially at 4 and 5.</p>
        <details><summary>How the pilots play</summary><p>They prioritize mana, answers and creatures. Before attacking they work out how you’d block and what could hit back, and send the creatures that come out ahead. They block when it’s a good trade, gang up on big attackers, and give up creatures only to stay alive. They send back hands they couldn’t play. Cards without rules of their own are played from their printed text, but only the lines the app fully understands. Pilots of your decks look for combos that win on the spot and need nothing but their own cards, as listed by Commander Spellbook. The game takes that list’s word that the combo works. Pilots don’t negotiate or bluff, and don’t find other combos, so fast creature decks still win more here than they would at a table, and control decks win less. A game stops after 60 rounds, or if a player would have more than 250 creatures.</p></details>
        {!!gaps && <p>Open each deck above to see which cards aren’t fully played and what happens instead. Most still enter play and do the parts the app understands. Others only have their size, make estimated mana or do nothing. Check your commander first.</p>}
      </section>
      {/* Last on the page, and held above the dock however far down the options are. */}
      <div className="pt-go">
        {blocked >= 0 && <p className="pt-stop" role="status"><b>{blocked < size ? `Player ${letter(blocked)} can’t play yet.` : 'The other list can’t play yet.'}</b> <button type="button" className="link" onClick={() => document.querySelector('.pt-shell [role=alert]')?.closest('.pt-box')?.scrollIntoView({ block: 'center' })}>See why</button></p>}
        {!!gaps && <label className="pt-check"><input type="checkbox" checked={simple} onChange={e => setSimple(e.target.checked)} /><span>Use simplified mode<small className="hint"> for {gaps} {gaps === 1 ? 'card that isn’t' : 'cards that aren’t'} fully played</small></span></label>}
        <button className="btn btn-main" disabled={!ready} onClick={start}>{!multi && games === 1 && <Icon name="play" size={20} />}{multi ? 'Run ' + schedule(size,mode,10).length + ' duels' : games === 1 ? 'Start playtest' : variant ? 'Compare lists' : 'Run ' + games + ' games'}</button>
      </div>
    </>}</main></>;
}

function Session({ run, close }: { run: Run; close: () => void }) {
  const [results, setResults] = useState<Trial[]>([]);
  const [paused, setPaused] = useState(false), [error, setError] = useState('');
  const [watch, setWatch] = useState<{game: Game; seats: Seat[]}>();
  useEffect(() => {
    if (paused || results.length >= run.games) return;
    let worker: Worker | undefined, stopped = false;
    function fail() { if (!stopped) { setError('Simulation interrupted. Retry or return to setup.'); setPaused(true); } }
    try {
      worker = new Worker(new URL(__PLAYTEST__, document.baseURI));
      worker.onerror = fail;
      worker.onmessageerror = fail;
      worker.onmessage = (event: MessageEvent<Trial>) => {
        if (stopped) return;
        setResults(old => [...old, event.data]);
        if (run.games === 1) setWatch({ game: event.data.a, seats: run.seats });
      };
      worker.postMessage({ run, start: results.length });
    } catch { fail(); }
    return () => { stopped = true; worker?.terminate(); };
  }, [run, paused]);
  const done = results.length === run.games;
  return <>
    <div className="pt-controls"><button className="btn" onClick={close}>{done ? 'New game' : 'Cancel'}</button>
      {done && run.games > 1 && watch && <button className="btn" onClick={() => setWatch(undefined)}>Back to Lab</button>}</div>
    {run.simplified && <strong className="pt-note">Simplified · illustrative results only. Card abilities may be missing.</strong>}
    {!done ? <section className="pt-box">
      <h2>{paused ? 'Paused' : 'Simulating…'}</h2><progress max={run.games} value={results.length} aria-label="Simulation progress" />
      <p role="status">{results.length} of {run.games} {run.variant ? 'pairs' : 'games'} complete</p>
      {error && <p role="alert">{error}</p>}
      <button className="btn" onClick={() => { setError(''); setPaused(!paused); }}>{paused ? 'Resume' : 'Pause'}</button>
    </section> : watch ? <Replay game={watch.game} seats={watch.seats} /> :
    <Lab run={run} results={results} watch={(i, alternative) => {
      const t = trial(run,i,true);
      setWatch(alternative && t.b && run.variant ? { game:t.b, seats:[run.variant, ...run.seats.slice(1)] } : { game:t.a, seats:lineup(run,i) });
      window.scrollTo(0,0);
    }} />}
  </>;
}

function Replay({ game, seats }: { game: Game; seats: Seat[] }) {
  const [table, setTable] = useState(true);
  const [index, seek] = useState(game.frames.length - 1), [playing, play] = useState(false);
  const [speed, setSpeed] = useState(1);
  const last = game.frames.length - 1, end = index === last;
  useEffect(() => {
    if (!playing || end) return;
    const timer = setTimeout(() => seek(index + 1), 900 / speed);
    return () => clearTimeout(timer);
  }, [index, playing, speed, end]);
  const f = game.frames[index];
  function jump(i: number) { play(false); seek(i); }
  return <>
    {table && <Watch game={game} seats={seats} close={() => { setTable(false); window.scrollTo(0,0); }} />}
    <Title title={end ? game.winner === null ? / draw$/.test(game.reason) ? 'A draw' : 'Game incomplete' : letter(game.winner) + ' wins · ' + seats[game.winner].name : 'Watch the table'}
      sub={'Round ' + f.round + ', ' + (end ? game.reason : 'seat ' + letter(f.active))} />
    <button className="btn btn-main" onClick={() => setTable(true)}>Watch the game</button>
    <section className="pt-table">
      <div className="pt-seats">{f.table.map((p,i) => <div key={i} className="pt-seat" aria-current={!end && f.active === i}>
        <b>{letter(i)} · {seats[i].name}</b><strong>{p.out ? 'Out' : p.life + ' life'}</strong>
        {p.poison>0 && <div className="pt-poison" aria-label={p.poison+' poison counters'}>Poison · {p.poison} / 10
          <progress value={Math.min(10,p.poison)} max={10} aria-label={letter(i)+' poison counters'} />
        </div>}
        {p.walkers.map((w,j)=><div key={j} className="pt-loyalty">{w}</div>)}
        {!!p.counters.length && <details><summary>Creature counters · {p.counters.length}</summary>
          {p.counters.map((line,j)=><div key={j}>{line}</div>)}
        </details>}
        <span>{p.lands} lands · {p.hand} in hand · {p.left} left</span>
        <details><summary>{p.creatures} creatures · {p.power} power</summary>{p.board.map(x => <div key={x}>{x}</div>)}</details>
        {!!p.auras.length && <details><summary>Auras · {p.auras.length}</summary>
          {p.auras.map((x,j) => <div key={j}>{x}</div>)}
        </details>}
        {!!p.equipment.length && <details><summary>Equipment · {p.equipment.length}</summary>
          {p.equipment.map((x,j) => <div key={j}>{x}</div>)}
        </details>}
        <details><summary>Graveyard · {p.graveyard.length}</summary>
          {p.graveyard.length ? p.graveyard.slice().reverse().map((x,j) => <div key={j}>{x}</div>) : 'Empty'}
        </details>
        {!!p.exile.length && <details><summary>Exile · {p.exile.length}</summary>{p.exile.map((x,j) => <div key={j}>{x}</div>)}</details>}
      </div>)}</div>
      <p aria-live={playing && !end ? 'off' : 'polite'}>{f.event}</p>
    </section>
    <section className="pt-box">
      <input type="range" min="0" max={last} value={index} aria-label="Game timeline" onChange={e => jump(+e.target.value)} />
      <div className="pt-controls">
        <button className="btn" onClick={() => { if (end) seek(0); play(end || !playing); }}>{end ? 'Replay' : playing ? 'Pause' : 'Play'}</button>
        <button className="btn" disabled={end} onClick={() => jump(index+1)}>Step</button>
        <button className="btn" aria-label={'Playback speed ' + speed + ' times'} onClick={() => setSpeed(speed === 4 ? 1 : speed*2)}>{speed}×</button>
        <button className="btn" disabled={end} onClick={() => jump(last)}>Skip to report</button>
      </div>
      <details><summary>Event log · {index + 1} events</summary><div className="pt-log">{game.frames.slice(0,index+1).map((frame,i) =>
        <button className="link" key={i} onClick={() => { jump(i); window.scrollTo(0,0); }}>{frame.round} · {frame.event}</button>)}</div></details>
    </section>
    {end && <section className="pt-box">
      <h2>Game report</h2><p>Seat {letter(game.starter)} started · Seed {game.seed}</p>
      {game.finish && <p><b>{game.finish==='combo'?'Combo win':'Alternate win'}</b> · {game.reason}</p>}
      {game.frames.some(frame=>frame.response) && <details>
        <summary>Review responses · {game.frames.filter(frame=>frame.response).length}</summary>
        <div className="pt-log">{game.frames.map((frame,i)=>frame.response &&
          <button key={i} className="link" onClick={()=>{jump(i); window.scrollTo(0,0);}}>
            Round {frame.round} · {frame.event}
          </button>)}</div>
      </details>}
      {game.exits.map(x => <p key={x}>{x}</p>)}
      {game.stats.map((s,i) => <details key={i} open={!i}><summary>{letter(i)} · {seats[i].name}</summary>
        <p>{s.turns} turns · {s.mulligans} mulligans · {s.misses} missed land drops · {s.spells} casts</p>
        <p>{s.tokens} tokens created · {s.blocked} {s.blocked === 1 ? 'turn' : 'turns'} short on the right mana color</p>
        {(s.poisonGiven>0 || s.proliferations>0 || s.loyaltyUses>0) && <p>{s.poisonGiven} poison counters given to opponents · {s.proliferations} proliferations · {s.loyaltyUses} loyalty abilities</p>}
        {!!s.cycles && <p>Gravecrawler sacrifices to Phyrexian Altar · {s.cycles}</p>}
        {!!s.responses && <p>{s.responses} responses cast · {s.saves} protection spells resolved · {s.stopped} attackers removed before blocks</p>}
        <p>{s.attachments} Equipment attachments · {s.equippedDamage} combat damage to players from equipped creatures</p>
        {!!s.auras && <p>{s.auras} Auras attached · {s.saved} saves from umbra armor</p>}
        <p>{s.deaths} creatures died · {s.sacrifices} sacrificed · {s.drained} life drained from opponents</p>
        <p>{s.recovered} cards played or returned from the graveyard · {s.searched} found with tutors</p>
        <p>{s.cast ? 'First commander cast on turn ' + s.cast : 'Commander never cast'} · {s.damage} combat damage to players · {s.milled} cards milled · {s.draws} drawn</p>
      </details>)}
      {game.frames.map((x,i) => x.event.includes(' is out · ') && <button key={i} className="btn" onClick={() => { jump(Math.max(0,i-2)); window.scrollTo(0,0); }}>Review round {x.round} · {x.event.split(' · ')[0]}</button>)}
    </section>}
  </>;
}

function Lab({ run, results, watch }: { run: Run; results: Trial[]; watch: (i:number, alternative?:boolean) => void }) {
  if (run.pairs?.length) return <Matches run={run} results={results} watch={watch} />;
  const s = summary(results);
  const valid = results.filter(t => t.a.winner !== null && t.b?.winner !== null);
  const misses = valid.filter(t => t.a.stats[0].early > 0).length;
  const stalled = valid.filter(t => t.a.stats[0].blocked > 0).length;
  const recovered = valid.filter(t => t.a.stats[0].recovered > 0).length;
  const absent = valid.filter(t => !t.a.stats[0].cast).length;
  return <>
    <Title title={run.variant ? 'Compare lists' : 'Table results'} sub={s.n + ' complete'} />
    <section className="pt-box">
      <p>{s.excluded} {run.variant ? 'pairs' : 'games'} excluded because a game ended without a winner. Fixed opponents, rotating starts from {letter(run.first)}.</p>
      {!!s.n && (run.variant ? <>
        <b>Original · {run.seats[0].name} · {pct(s.a/s.n)}</b><b>Alternative · {run.variant.name} · {pct(s.b/s.n)}</b>
        <p>{s.a-s.both} original only · {s.b-s.both} alternative only · {s.both} both · {s.n-s.a-s.b+s.both} neither</p>
        <h3>{s.uncertain ? 'Too close to call' : 'Observed difference'} · {(s.delta*100).toFixed(1)} points</h3>
        {s.n >= 50 && <p>Approximate paired 95% margin ±{(100*s.margin).toFixed(1)} points. This covers random draws, not modeling errors.</p>}
      </> : run.seats.map((seat,i) => {
        const wins = valid.filter(t => t.a.winner === i).length;
        return <div key={i}><b>{letter(i)} · {seat.name} · {wins} wins ({pct(wins/s.n)})</b><progress value={wins} max={s.n} aria-label={letter(i)+' wins'} /></div>;
      }))}
      {valid.some(t=>t.a.stats.some(seat=>seat.poisonGiven)) && <details>
        <summary>Poison results · original table</summary>
        {run.seats.map((seat,i)=>{
          const poisonWins=valid.filter(t=>t.a.winner===i && t.a.reason==='10 poison counters').length;
          const given=valid.reduce((n,t)=>n+t.a.stats[i].poisonGiven,0);
          return <p key={i}>{letter(i)} · {seat.name} · {poisonWins} wins ending in poison · {(given/s.n).toFixed(1)} poison counters given per game</p>;
        })}
      </details>}
      {valid.some(t=>t.a.finish || t.b?.finish) && <>
        <h3>Combo and alternate wins</h3>
        {(['a','b'] as const).map(key=>{
          const totals=new Map<string,number>();
          for(const t of valid) {
            const game=t[key];
            if(!game?.finish || game.winner===null) continue;
            const label=letter(game.winner)+' · '+game.reason;
            totals.set(label,(totals.get(label)??0)+1);
          }
          return Array.from(totals,([label,n])=><p key={key+label}>{run.variant?(key==='a'?'Original · ':'Alternative · '):''}{label} · {n} of {s.n}</p>);
        })}
      </>}
      {!!s.n && <><h3>What to test next</h3>
        <p>Seat A missed a land drop within its first four turns in {misses} of {s.n} completed games and never cast its commander in {absent}.</p>
        {!!recovered && <p>Seat A reused cards from its graveyard in {recovered} of {s.n} completed games. Try another run against a deck with graveyard removal.</p>}
        <p>Seat A had enough total mana but lacked the right color in {stalled} of {s.n} games.</p>
        <p>{stalled > s.n/3 ? 'Try more sources of the colors your early spells need. Compare the results with this list.' : absent > s.n/3 ? 'Compare a version with cheaper mana sources. Check the replays for counterspells and short games too.' : 'Try changing one opponent strategy while keeping the other seats fixed.'}</p></>}
      {run.variant && <details><summary>Review alternative games</summary><div className="pt-log">{results.map(({b},i) => b && <button className="link" key={i} onClick={() => watch(i,true)}>Game {i+1} · {b.winner === null ? 'Incomplete' : letter(b.winner) + ' wins'} · Round {b.round}</button>)}</div></details>}
      <details><summary>Review original games</summary><div className="pt-log">{results.map(({a},i) => <button className="link" key={i} onClick={() => watch(i)}>Game {i+1} · {a.winner === null ? 'Incomplete' : letter(a.winner) + ' wins'} · Round {a.round}</button>)}</div></details>
    </section>
  </>;
}

function Matches({run,results,watch}: {run: Run; results: Trial[]; watch: (i:number) => void}) {
  const pairs = run.pairs!;
  const names = run.seats.map((s,i) => letter(i) + ' · ' + s.name);
  const wins = results.map(({a},i) => a.winner === null ? -1 : pairs[i][a.winner]);
  return <>
    <Title title={run.mode === 'league' ? 'Tournament' : 'Gauntlet'} sub={'Head to head, ' + pairs.length + ' games'} />
    <section className="pt-box">
      <h3>Matchups</h3>
      <p>Each deck started five times per matchup. Incomplete games are excluded. Open a pairing to replay it with local seats A and B.</p>
      {pairs.map(([a,b],i) => {
        if (i % 10) return null;
        const group = wins.slice(i,i+10);
        const left = group.filter(w => w === a).length, right = group.filter(w => w === b).length;
        return <details key={i}>
          <summary>{names[a]} vs {names[b]} · {left}–{right} · {10-left-right} incomplete</summary>
          <div className="pt-log">{group.map((w,j) => <button key={j} className="link" onClick={() => watch(i+j)}>
            {j+1} · {w === -1 ? 'Incomplete' : names[w] + ' won'} · {names[pairs[i+j][0]]} started
          </button>)}</div>
        </details>;
      })}
      {run.mode === 'league' && <><h3>Record by deck</h3>{names.map((name,i) => {
        const n = pairs.filter((pair,j) => pair.includes(i) && wins[j] !== -1).length;
        return <p key={i}>{name} · {wins.filter(w => w === i).length} wins in {n} completed duels</p>;
      })}</>}
    </section>
  </>;
}
