import test from 'node:test';
import assert from 'node:assert/strict';
import { addUp, ALL, broughtBefore, lifeFor, narrowed, nemesis, outcome, outWhy, passTurn, record, seating, strike, type Game, type Seat, type Table } from '../src/core/pod.ts';

let n = 0;
/** 'Ann*' won. 'Ann/Elves' brought Elves. '~Gus' is a guest. */
const game = (played: string, who: string, more: Partial<Game> = {}): Game => ({ id: `g${++n}`, played, format: 'commander', mine: false, ...more, seats: who.split(' ').map((w, i): Seat => { const [name, deck] = w.replace(/[*~]/g, '').split('/'); return { seat: i + 1, ...(w.includes('~') ? { guest: name } : { player: name }), deck, cards: deck ? [`c-${deck}`] : [], won: w.includes('*') }; }) });
/** The app gets games newest first. */
const newest = (...l: Game[]) => l.reverse();

test('wins, losses, draws, streaks and seats', () => {
  const p = addUp(newest(game('2026-01-01', 'Ann*/Elves Ben/Rats Cat'), game('2026-01-02', 'Ben/Rats ann* Cat'), game('2026-01-03', 'Cat Ben Ann'), game('2026-01-04', 'Ann* Ben')));
  const [ann] = p.players; assert.deepEqual([ann.name, ann.games, ann.wins, ann.draws, ann.streak, ann.best], ['Ann', 4, 3, 1, 1, 2]);
  assert.equal(record(ann), '3 won, 0 lost, 1 drawn'); assert.equal(p.draws, 1); assert.deepEqual(p.seats.map((s) => [s.games, s.wins]), [[4, 2], [4, 1], [3, 0]]);
  assert.deepEqual(ann.decks.map((d) => [d.deck, d.wins, d.games]), [['Elves', 1, 1]]); assert.deepEqual(p.decks[1].deck, 'Rats'); assert.equal(p.commanders[0].card, 'c-Rats'); assert.deepEqual(p.commanders[0].players, ['Ben']);
});
test('games of one day count in the order they were reported', () => {
  const p = addUp(newest(game('2026-01-01', 'Ann* Ben'), game('2026-01-01', 'Ann* Ben'), game('2026-01-01', 'Ann Ben*')));
  assert.deepEqual(p.players.map((x) => [x.name, x.streak, x.best]), [['Ann', 0, 2], ['Ben', 1, 1]]);
});
test('ratings move toward who wins, and nothing is made or lost', () => {
  const games = newest(game('2026-01-01', 'Ann* Ben Cat Dan'), game('2026-01-02', 'Ann* Ben Cat Dan'), game('2026-01-03', 'Ann Ben Cat Dan*'));
  const p = addUp(games), of = (x: string) => p.players.find((y) => y.name === x)!.rating;
  assert.ok(of('Ann') > 1000 && of('Ben') < 1000 && of('Ben') === of('Cat')); assert.ok(Math.abs(p.players.reduce((a, b) => a + b.rating, 0) - 4000) <= 2);
  const upset = addUp(newest(...Array.from({ length: 10 }, (_, i) => game(`2026-02-${10 + i}`, 'Ann* Ben')), game('2026-03-01', 'Ann Ben*'))), before = addUp(newest(...Array.from({ length: 10 }, (_, i) => game(`2026-02-${10 + i}`, 'Ann* Ben'))));
  assert.ok(upset.players[1].rating - before.players[1].rating > 16, 'beating someone stronger is worth more');
  assert.equal(addUp([game('2026-01-01', 'Ann Ben')]).players[0].rating, 1000, 'a draw between equals changes nothing');
});
test('guests are told apart from people with accounts, and an empty seat counts for nobody', () => {
  const g = game('2026-01-01', '~Gus* Gus'), left = game('2026-01-02', 'Ann* Ben'); delete left.seats[1].player;
  const p = addUp([left, g]); assert.deepEqual(p.players.map((x) => [x.name, x.guest]).sort(), [['Ann', false], ['Gus', false], ['Gus', true]]); assert.equal(p.players.find((x) => x.name === 'Ann')!.wins, 1);
});
test('a team can win together', () => {
  const p = addUp([game('2026-01-01', 'Ann* Ben* Cat Dan')]), ann = p.players.find((x) => x.name === 'Ann')!;
  assert.equal(p.players.filter((x) => x.wins).length, 2); assert.equal(ann.rivals.find((r) => r.name === 'Ben')!.theirs, 1);
});
test('head to head, knockouts and the one who keeps winning', () => {
  const k = game('2026-01-01', 'Ann Ben* Cat'); k.seats[0].outBy = 2; k.seats[2].outBy = 1;
  const p = addUp(newest(k, game('2026-01-02', 'Ann Ben*'), game('2026-01-03', 'Ann* Ben'))), ann = p.players.find((x) => x.name === 'Ann')!;
  assert.deepEqual([nemesis(ann)?.name, nemesis(ann)?.theirs, nemesis(ann)?.outs, ann.knocked], ['Ben', 2, 1, 1]); assert.equal(p.players.find((x) => x.name === 'Ben')!.knocked, 1); assert.equal(nemesis(p.players.find((x) => x.name === 'Ben')!), undefined);
});
test('narrowing by format, table size and time', () => {
  const l = [game('2026-12-29', 'A B'), game('2026-11-01', 'A B C', { format: 'modern' }), game('2025-12-31', 'A B')], ids = (by: object) => narrowed(l, { ...ALL, ...by }, '2026-12-29').map((g) => l.indexOf(g));
  assert.deepEqual([ids({}), ids({ format: 'modern' }), ids({ size: '2' }), ids({ since: 'year' }), ids({ since: '30' })], [[0, 1, 2], [1], [0, 2], [0, 1], [0]]);
});
test('decks brought before are offered again, latest first', () => {
  assert.deepEqual(broughtBefore([game('2026-01-02', 'Ann/Rats Ben'), game('2026-01-01', 'Ben/Elves ann/rats'), game('2026-01-01', 'Ann/Elves Ben')], 'p:ann').map((d) => d.deck), ['Rats', 'Elves']);
});
test('no games is no trouble', () => { const p = addUp([]); assert.deepEqual([p.players, p.minutes, p.longest], [[], undefined, undefined]); });

const table = (): Table => ({ group: 'g', format: 'commander', start: 40, began: 0, round: 1, active: 0, places: ['Ann', 'Ben', 'Cat'].map((player) => ({ player, cards: [], life: 40, poison: 0, hurt: {} })) });
test('commander damage takes life, and 21 from one commander is enough', () => {
  let p = table().places[0]; p = strike(p, '1.0', 20); assert.deepEqual([p.life, outWhy(p)], [20, undefined]); p = strike(p, '2.0', 5); assert.equal(outWhy(p), undefined, 'two commanders are counted apart');
  p = strike(p, '1.0', 21); assert.deepEqual([p.life, outWhy(p)], [14, 'commander']); p = strike(p, '1.0', 0); assert.deepEqual([p.life, outWhy(p)], [35, undefined]); assert.equal(strike(p, '1.0', -3).life, 35);
});
test('the turn skips whoever is out, and rounds are counted', () => {
  let t = table(); t.places[1].life = 0; t = passTurn(t); assert.deepEqual([t.active, t.round], [2, 1]); t = passTurn(t); assert.deepEqual([t.active, t.round], [0, 2]);
  t.places[0].poison = 10; t = passTurn(t); assert.deepEqual([t.active, t.round], [2, 2]); t = passTurn(t); assert.deepEqual([t.active, t.round], [2, 3], 'alone at the table');
});
test('the last one left has won, and nobody has while two are', () => {
  const t = table(); t.places[1] = strike(t.places[1], '0.0', 21); let o = outcome(t, 3_600_000); assert.deepEqual([o.seats.map((s) => s.won), o.minutes, o.ending, o.seats[1].outBy], [[false, false, false], 60, undefined, 1]);
  t.places[2] = strike(t.places[2], '0.1', 21); o = outcome(t, 3_600_000); assert.deepEqual([o.seats.map((s) => s.won), o.ending], [[true, false, false], 'commander']); assert.equal(lifeFor('commander'), 40); assert.equal(lifeFor('modern'), 20);
});
test('every seat has its own part of the screen, and together they fill it', () => {
  for (let n = 2; n <= 8; n++) for (const sideways of [false, true]) {
    const { spots, cols, rows } = seating(n, sideways), used = new Set<string>();
    for (const s of spots) for (let c = 0; c < s.across; c++) { const at = `${s.col + c},${s.row}`; assert.ok(!used.has(at) && s.col >= 1 && s.col + c <= cols && s.row <= rows, `${n} ${at}`); used.add(at); }
    assert.equal(used.size, cols * rows, `${n} players, ${sideways ? 'sideways' : 'upright'}`);
  }
});
