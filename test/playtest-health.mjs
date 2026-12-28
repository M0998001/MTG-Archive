// How Playtest does on the real card database: what it models, whether games finish, and whether better decks win more.
// Run after `npm run cards`: node test/playtest-health.mjs [--games 40] [--texts] [--log] [--fuzz 300]
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { CardDB } from '../src/core/cards.ts';
import { ComboDB } from '../src/core/combos.ts';
import { linesOf } from '../src/playtest/lines.ts';
import { piece, random } from '../src/playtest/decks.ts';
import { simulate, letter } from '../src/playtest/game.ts';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i < 0 ? d : process.argv[i + 1] ?? true; };
const dir = arg('--data', 'dist/data'), meta = JSON.parse(readFileSync(`${dir}/meta.json`, 'utf8'));
const load = (f) => JSON.parse(gunzipSync(readFileSync(`${dir}/${f.file}`)).toString());
const db = new CardDB(load(meta.files.cards), load(meta.files.prints));

const book = meta.combos && new ComboDB(load(meta.combos), db);
const legal = db.cards.filter((c) => db.legality(c, 'commander') === 'legal' && c.rank > 0).sort((a, b) => a.rank - b.rank);
const known = legal.map((c) => !piece(c).proxy);
console.log('Modelled, by popularity:', [100, 500, 1000, 2000, 3000, 5000, 10000, legal.length].map((n) => `top ${n}: ${known.slice(0, n).filter(Boolean).length}`).join(', '));

const leads = legal.filter((c) => /Legendary/.test(c.type) && /Creature/.test(c.type)), led = leads.map((c) => !piece(c).proxy);
const leadSet = new Set(leads);
console.log('Commanders, by popularity:', [100, 250, 500, 1000, leads.length].map((n) => `top ${n}: ${led.slice(0, n).filter(Boolean).length}`).join(', '));

const lists = JSON.parse(readFileSync(new URL('./decks/strong.json', import.meta.url), 'utf8'));
const seats = Object.entries(lists).map(([name, d]) => {
  const cards = [...d.lead.map((n) => [n, true]), ...d.main.map((n) => [n, false])].flatMap(([n, cmd]) => { const c = db.byName(n); return c ? [{ c, cmd }] : []; });
  const id = cards.filter((x) => x.cmd).reduce((m, x) => m | x.c.identity, 0), basics = [['Plains', 1], ['Island', 2], ['Swamp', 4], ['Mountain', 8], ['Forest', 16]].filter(([, b]) => id & b), left = 100 - cards.length;
  basics.forEach(([n], i) => { for (let k = 0; k < Math.floor(left / basics.length) + (i < left % basics.length ? 1 : 0); k++) cards.push({ c: db.byName(n), cmd: false }); });
  const found = book?.find(new Set(cards.map((x) => x.c.oid)), new Set(cards.filter((x) => x.cmd).map((x) => x.c.oid))).complete ?? [], lines = linesOf(found, cards.map((x) => x.c.name));
  console.log(`${name}: ${found.length} combos in the deck, ${lines.length} for the pilot: ${lines.map((l) => `${l.cards.map((x) => x.name).join(' + ')} (${l.mana}, ${l.makes})`).join(' | ')}`);
  const seat = { name, lines, identity: id, library: [], command: [], gaps: [] };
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

// Decks of random cards the reader understood, three or four at a table: nothing may throw, hang or change the lists.
const fuzz = +arg('--fuzz', 0);
if (fuzz) {
  const rnd = random(77), pool = legal.map((c) => piece(c)).filter((p) => p.prog && !p.proxy && p.kind !== 'land'), names = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'], any = { ...piece(db.byName('Command Tower')) }, ends = {}, seen = new Map(); let broke = 0, slow = [0, ''], rounds = 0, moved = 0;
  for (let i = 0; i < fuzz; i++) {
    const seats = Array.from({ length: 3 + (i % 2) }, (_, k) => { const lead = pool.filter((p) => p.kind === 'body' && p.legendary); return { name: `F${k}`, identity: 31, command: [{ ...lead[Math.floor(rnd() * lead.length)], cmd: true }], gaps: [], library: Array.from({ length: 99 }, (_, n) => (n < 38 ? any : pool[Math.floor(rnd() * pool.length)])) }; });
    const before = JSON.stringify(seats), t = performance.now();
    try { const g = simulate(seats, i, 0, false, 60, true); rounds += g.round; const why = g.winner === null ? g.reason : 'won'; ends[why] = (ends[why] ?? 0) + 1; if (/Loop|Creature/.test(why)) { const last = new Map(); for (const f of simulate(seats, i, 0, true, 60, true).frames.slice(-300)) last.set(f.event, (last.get(f.event) ?? 0) + 1); console.log(`  ${why}: ${[...last].sort((a, b) => b[1] - a[1]).slice(0, 7).map((x) => `${x[1]} × ${x[0].slice(0, 130)}`).join(' // ')}`); } } catch (e) { broke++; const w = e.stack.split('\n').slice(0, 3).join(' '); seen.set(w, (seen.get(w) ?? 0) + 1); }
    if (JSON.stringify(seats) !== before) moved++;
    const ms = performance.now() - t; if (ms > 15000) { const g = simulate(seats, i, 0, true, 60, true), last = new Map(); for (const f of g.frames) last.set(f.event, (last.get(f.event) ?? 0) + 1); console.log(`  Slow game ${i}: ${ms.toFixed(0)} ms, ${g.round} rounds, ${g.frames.length} events, most in play ${Math.max(...g.frames.at(-1).table.map((p) => p.board?.length ?? 0))}: ${[...last].sort((a, b) => b[1] - a[1]).slice(0, 12).map((x) => `${x[1]} × ${x[0].slice(0, 130)}`).join(' // ')}`); } if (ms > slow[0]) slow = [ms, seats.map((s) => s.command[0].name).join(' / ')];
  }
  console.log(`Fuzz: ${fuzz} games from ${pool.length} cards, ${names.length} colors; ${broke} threw, ${moved} changed a list, ${(rounds / fuzz).toFixed(1)} rounds, slowest ${slow[0].toFixed(0)} ms (${slow[1]}); ${JSON.stringify(ends)}`);
  for (const [w, n] of seen) console.log(`  ${n} × ${w}`);
}

if (arg('--log')) { const g = simulate(seats, 4242, 0, true, 60, true); for (const f of g.frames) console.log(`R${f.round} ${letter(f.active)} | ${f.event}`); console.log('Life', g.frames.at(-1).table.map((p) => p.life)); }

if (arg('--texts')) {
  const plain = (c) => c.text.replace(/\([^()]*\)/g, '').replaceAll(c.name, '~').replaceAll(c.name.split(',')[0], '~');
  const shape = (s) => s.replace(/\{[^}]+\}/g, '{M}').replace(/\b(white|blue|black|red|green)\b/gi, 'COL').replace(/\b(\d+|two|three|four|five|six|seven)\b/gi, 'N').trim();
  const freq = new Map(), top = legal.slice(0, 12000).filter((c, i) => !known[i]);
  for (const c of top) for (const l of new Set(plain(c).split('\n').map(shape).filter(Boolean))) freq.set(l, (freq.get(l) ?? 0) + 1);
  for (const [l, n] of [...freq].sort((a, b) => b[1] - a[1]).slice(0, 450)) console.log(`SHAPE ${n} ${l}`);
  const gap = (tag, c) => { const f = c.faces?.[0], u = piece(c).prog?.unread ?? []; console.log(`${tag} ${c.rank} ${c.name} [${f?.mana ?? c.mana}] ${f?.type ?? c.type} ${f?.power ?? c.power ?? ''}/${f?.toughness ?? c.toughness ?? ''} :: ${plain({ name: f?.name ?? c.name, text: f?.text ?? c.text }).replace(/\n/g, ' ¶ ')} @@ ${u.join(' ¶ ').replace(/\n/g, ' ¶ ')}`); };
  leads.slice(0, 700).forEach((c, i) => { if (!led[i]) gap('LEAD', c); });
  legal.slice(0, 5000).forEach((c, i) => { if (!known[i]) gap('GAP', c); });
}

if (book && arg('--texts')) { const raw = load(meta.combos), n = new Map(); raw.makes.forEach((l) => l.forEach((i) => n.set(raw.results[i], (n.get(raw.results[i]) ?? 0) + 1))); console.log('MAKES', [...n].sort((a, b) => b[1] - a[1]).slice(0, 150).map(([k, v]) => `${k} ${v}`).join(' | ')); }

// The wordings that alone keep a card from being played in full, commonest first, over the whole catalog.
if (arg('--unread')) {
  const only = new Map(), kinds = new Map();
  legal.forEach((c, i) => {
    if (known[i]) return;
    const u = piece(c).prog?.unread;
    if (!u) { const k = `${c.layout} ${c.type.split(' —')[0]}`; kinds.set(k, (kinds.get(k) ?? 0) + 1); return; }
    if (new Set(u).size !== 1) return;
    const s = u[0].replace(/\{[^}]+\}/g, '{M}').replace(/\b(white|blue|black|red|green)\b/gi, 'COL').replace(/\b(\d+|two|three|four|five|six|seven)\b/gi, 'N').replace(/\b[A-Z][a-z]+(?= (?:creature|card|you control|spell))/g, 'TYPE'), e = only.get(s) ?? [];
    e.push(c.name); only.set(s, e);
  });
  console.log('NOPROG', [...kinds].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, n]) => `${k} ${n}`).join(' | '));
  for (const [s, l] of [...only].sort((a, b) => b[1].length - a[1].length).slice(0, 900)) console.log(`ONLY ${l.length} ${s.replace(/\n/g, ' ¶ ')} <${l.slice(0, 2).join('; ')}>`);
}

// Every card that isn't played in full, with what the reader needs to try it again somewhere else.
if (arg('--gaps') || arg('--known')) legal.forEach((c, i) => { if (arg('--known') ? known[i] && c.rank <= 14000 : !known[i]) console.log(`REC ${JSON.stringify({ rank: c.rank, lead: leadSet.has(c) || undefined, name: c.name, mana: c.mana, mv: c.mv, type: c.type, power: c.power, toughness: c.toughness, loyalty: c.loyalty, layout: c.layout, identity: c.identity, colors: c.colors, keywords: c.keywords, produces: c.produces, flags: c.flags, text: c.text, faces: c.faces })}`); });

// Print named cards, separated by |, with what is and isn't read.
const asked = process.argv[process.argv.indexOf('--cards') + 1];
if (arg('--cards')) for (const name of asked.split('|')) {
  const c = legal.find((x) => x.name === name || x.name.startsWith(`${name} //`));
  if (!c) { console.log('CARD', name, 'not found'); continue; }
  const p = piece(c);
  console.log(`CARD ${JSON.stringify({ name: c.name, mana: c.mana, type: c.type, pt: `${c.power}/${c.toughness}`, loyalty: c.loyalty, layout: c.layout, text: c.text, faces: c.faces?.map((f) => [f.name, f.mana, f.type, f.text]) })} KIND ${p.kind} PROXY ${!!p.proxy} UNREAD ${JSON.stringify(p.prog?.unread)}`);
}
