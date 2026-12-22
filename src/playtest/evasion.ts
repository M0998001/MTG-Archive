import type {Piece} from './decks.ts';
import {payment,type Source} from './mana.ts';

export const protection="Teferi's Protection", conceal='Clever Concealment', slip='Slip Out the Back';
export const interlude='Eerie Interlude', ghostway='Ghostway', rebound='Ephemerate';
export const blink=[rebound,'Cloudshift','Essence Flux',"Justiciar's Portal",'Blur'];
export const escapes=new Set([protection,conceal,slip,interlude,ghostway,...blink]);

// Convoke pays the spell directly. A creature used for mana cannot also convoke.
// Try white and generic contributions separately, saving mana creatures for last.
export function convoke<U extends {card:Piece;tapped:boolean}, S extends Source & {unit?:U}>(
  board:U[],pool:S[],needs:number[],total:number
) {
  const ready=board.filter(u=>!u.tapped).sort((a,b)=>a.card.colors-b.card.colors);
  const white=(u:U)=>!!(u.card.white || ((u.card.printedColors??0)&1));
  const whites=ready.filter(white);
  const other=needs.filter(n=>n!==1);
  for(let colored=Math.min(whites.length,needs.length-other.length);colored>=0;colored--) {
    const selected=whites.slice(0,colored);
    const rest=ready.filter(u=>!selected.includes(u));
    for(let generic=Math.min(total-needs.length,rest.length);generic>=0;generic--) {
      const tapped=selected.concat(rest.slice(0,generic));
      const sources=pool.filter(s=>!s.unit || !tapped.includes(s.unit));
      const pips=other.concat(Array(needs.length-other.length-colored).fill(1));
      const plan=payment(sources,pips,total-tapped.length);
      if(plan) return {sources,tapped,plan};
    }
  }
}
