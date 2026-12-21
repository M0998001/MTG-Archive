import type {Piece} from './decks.ts';

export const oracle="Thassa's Oracle";
export const consult='Demonic Consultation';
export const approach='Approach of the Second Sun';
export const maniac='Laboratory Maniac';
export const linden='Linden, the Steadfast Queen';
export const altar='Phyrexian Altar';
export const crawler='Gravecrawler';

export function blueDevotion(permanents:Piece[]) {
  return permanents.reduce((n,c)=>n+c.needs.filter(mask=>mask & 2).length,0);
}

// Only inspect the cards the Oracle actually reveals to its controller.
export function oracleSelection(library:Piece[],devotion:number,rnd:()=>number) {
  const viewed=library.splice(0,devotion);
  const choice=viewed.findIndex(c=>c.kind!=='land');
  const keep=viewed.splice(Math.max(choice,0),1)[0];
  for(let i=viewed.length-1;i>0;i--) {
    const j=Math.floor(rnd()*(i+1));
    [viewed[i],viewed[j]]=[viewed[j],viewed[i]];
  }
  if(keep) library.unshift(keep);
  library.push(...viewed);
}
