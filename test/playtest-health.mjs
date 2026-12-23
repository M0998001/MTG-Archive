// How Playtest does on the real card database: what it models, whether games finish, and whether better decks win more.
// Run after `npm run cards`: node test/playtest-health.mjs [--games 40] [--texts] [--log]
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { CardDB } from '../src/core/cards.ts';
import { piece } from '../src/playtest/decks.ts';
import { simulate, letter } from '../src/playtest/game.ts';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i < 0 ? d : process.argv[i + 1] ?? true; };
const dir = arg('--data', 'dist/data'), meta = JSON.parse(readFileSync(`${dir}/meta.json`, 'utf8'));
const load = (f) => JSON.parse(gunzipSync(readFileSync(`${dir}/${f.file}`)).toString());
const db = new CardDB(load(meta.files.cards), load(meta.files.prints));

const legal = db.cards.filter((c) => db.legality(c, 'commander') === 'legal' && c.rank > 0).sort((a, b) => a.rank - b.rank);
const known = legal.map((c) => !piece(c).proxy);
console.log('Modelled, by popularity:', [100, 500, 1000, 2000, 3000, 5000, 10000, legal.length].map((n) => `top ${n}: ${known.slice(0, n).filter(Boolean).length}`).join(', '));

const lists = JSON.parse(readFileSync(new URL('./decks/strong.json', import.meta.url), 'utf8'));
const seats = Object.entries(lists).map(([name, d]) => {
  const cards = [...d.lead.map((n) => [n, true]), ...d.main.map((n) => [n, false])].flatMap(([n, cmd]) => { const c = db.byName(n); return c ? [{ c, cmd }] : []; });
  const id = cards.filter((x) => x.cmd).reduce((m, x) => m | x.c.identity, 0), basics = [['Plains', 1], ['Island', 2], ['Swamp', 4], ['Mountain', 8], ['Forest', 16]].filter(([, b]) => id & b), left = 100 - cards.length;
  basics.forEach(([n], i) => { for (let k = 0; k < Math.floor(left / basics.length) + (i < left % basics.length ? 1 : 0); k++) cards.push({ c: db.byName(n), cmd: false }); });
  const seat = { name, identity: id, library: [], command: [], gaps: [] };
  for (const { c, cmd } of cards) { const p = piece(c, cmd); (cmd ? seat.command : seat.library).push(p); if (p.proxy) seat.gaps.push(c.name); }
  console.log(`${name}: ${100 - seat.gaps.length} of 100 modelled. Not: ${seat.gaps.join(' | ')}`);
  return seat;
});

const N = +arg('--games', 40);
function match(label, players) {
  const wins = players.map(() => 0), ends = {}; let rounds = 0, broke = 0, slow = 0; const t = performance.now();
  for (let i = 0; i < N; i++) {
    const t1 = performance.now();
    try { const g = simulate(players, 1000 + i * 7919, i % players.length, false, 60, true); rounds += g.round; if (g.winner !== null) wins[g.winner]++; const why = g.winner === null ? g.reason : g.finish ?? g.reason.replace(/.* · /, ''); ends[why] = (ends[why] ?? 0) + 1; } catch (e) { broke++; if (broke === 1) console.log('  threw:', e.stack.split('\n').slice(0, 4).join(' ')); }
    slow = Math.max(slow, performance.now() - t1);
  }
  console.log(`${label}: ${players.map((p, i) => `${p.name.split(' (')[0]} ${wins[i]}`).join(', ')} of ${N}; ${(rounds / N).toFixed(1)} rounds, ${((performance.now() - t) / N).toFixed(0)} ms a game, slowest ${slow.toFixed(0)}; ends ${JSON.stringify(ends)}${broke ? `; ${broke} THREW` : ''}`);
}
for (let i = 0; i < seats.length; i++) for (let j = i + 1; j < seats.length; j++) match('Duel', [seats[i], seats[j]]);
match('Pod', seats);

if (arg('--log')) { const g = simulate(seats, 4242, 0, true, 60, true); for (const f of g.frames) console.log(`R${f.round} ${letter(f.active)} | ${f.event}`); console.log('Life', g.frames.at(-1).table.map((p) => p.life)); }

if (arg('--texts')) {
  const plain = (c) => c.text.replace(/\([^()]*\)/g, '').replaceAll(c.name, '~').replaceAll(c.name.split(',')[0], '~');
  const shape = (s) => s.replace(/\{[^}]+\}/g, '{M}').replace(/\b(white|blue|black|red|green)\b/gi, 'COL').replace(/\b(\d+|two|three|four|five|six|seven)\b/gi, 'N').trim();
  const freq = new Map(), top = legal.slice(0, 12000).filter((c, i) => !known[i]);
  for (const c of top) for (const l of new Set(plain(c).split('\n').map(shape).filter(Boolean))) freq.set(l, (freq.get(l) ?? 0) + 1);
  for (const [l, n] of [...freq].sort((a, b) => b[1] - a[1]).slice(0, 450)) console.log(`SHAPE ${n} ${l}`);
  for (const c of legal.slice(0, 2600).filter((c, i) => !known[i])) console.log(`GAP ${c.rank} ${c.name} [${c.mana}] ${c.type} ${c.power ?? ''}/${c.toughness ?? ''} :: ${plain(c).replace(/\n/g, ' ¶ ')}`);
}
