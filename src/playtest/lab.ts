import type { Seat } from './decks.ts';
import { simulate, type Game } from './game.ts';

export type Run = { pairs?: number[][]; mode?: Panel; seats: Seat[]; variant?: Seat; seed: number; games: number; simplified: boolean; first: number };
export type Trial = { a: Game; b?: Game };

export function trial(run: Run, index: number, record = false): Trial {
  const seed = (run.seed + Math.imul(index, 2654435761)) >>> 0;
  const first = run.pairs?.length ? 0 : (run.first + index) % run.seats.length;
  const play = (seats: Seat[]) => simulate(seats, seed, first, record, 60, run.simplified);
  return { a: play(lineup(run,index)), b: run.variant && play([run.variant, ...run.seats.slice(1)]) };
}

export function summary(trials: Trial[]) {
  const valid = trials.filter(t => t.a.winner !== null && t.b?.winner !== null);
  const n = valid.length, excluded = trials.length - n;
  const both = valid.filter(t => t.a.winner === 0 && t.b?.winner === 0).length;
  const a = valid.filter(t => t.a.winner === 0).length;
  const b = valid.filter(t => t.b?.winner === 0).length;
  const delta = (b - a) / Math.max(n, 1);
  // Approximate paired interval. Avoid directional claims with few discordant pairs.
  const discordant = a + b - 2 * both;
  const margin = 1.96 * Math.sqrt(Math.max(0, discordant / Math.max(n,1) - delta ** 2) / Math.max(n - 1,1));
  return { n, excluded, both, a, b, delta, margin, uncertain: n < 50 || discordant < 20 || Math.abs(delta) <= margin };
}

export type Panel = 'table' | 'gauntlet' | 'league';
/** Each pairing plays both ways, so every entry starts exactly half its games. */
export function schedule(size: number, mode: Panel, games: number): number[][] {
  if (mode === 'table') return [];
  const pairs: number[][] = [];
  for (let i = 0; i < (mode === 'league' ? size - 1 : 1); i++) {
    for (let j = i + 1; j < size; ++j) {
      for (let round = 0; round < games; ++round) pairs.push(round % 2 ? [j,i] : [i,j]);
    }
  }
  return pairs;
}

export function lineup(run: Run, index: number) {
  return run.pairs?.[index]?.map(i => run.seats[i]) ?? run.seats;
}
