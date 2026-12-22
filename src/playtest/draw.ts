import type {Piece} from './decks.ts';
import {capacity,payment,type Source} from './mana.ts';

export const sheoldred='Sheoldred, the Apocalypse';
export const psychosis='Psychosis Crawler';
export const merchant='Gray Merchant of Asphodel';
export const mastermind='Faerie Mastermind';
export const reservoir='Aetherflux Reservoir';
export const vito='Vito, Thorn of the Dusk Rose';
export const frostfang='Ohran Frostfang';
export const sanitarium='Geier Reach Sanitarium';
export const idol='Idol of Oblivion';
export const bond='Sanguine Bond';
export const henge='The Great Henge';
export const drawBodies=[sheoldred,merchant,mastermind,vito,frostfang];

// A hybrid black symbol contributes once, independent of the mana spent.
export function blackDevotion(cards:Piece[]) {
  return cards.reduce((sum,c)=>sum+c.needs.filter(n=>n&4).length,0);
}

// Find the largest payable X while preserving both colored pips. The caller
// supplies the reduced price so the printed card and its mana value stay intact.
export function drainSize(pool:Source[],price:(x:number)=>number,color=4) {
  let low=0,high=pool.reduce((n,s)=>n+capacity(s),0);
  high+=Math.max(0,high+2-price(high));
  while(low<high) {
    const mid=Math.ceil((low+high)/2);
    if(payment(pool,[color,color],price(mid))) low=mid;
    else high=mid-1;
  }
  return low;
}
