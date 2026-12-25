import {plaza} from './combatEffects.ts';
import type {Piece} from './decks.ts';
import {payment,type Payment,type Source} from './mana.ts';

export const throne='Roaming Throne', bowmasters='Orcish Bowmasters';
export const throneText='Ward {2}\nAs this creature enters, choose a creature type.\nThis creature is the chosen type in addition to its other types.\nIf a triggered ability of another creature you control of the chosen type triggers, it triggers an additional time.';
export const bowText='Flash\nWhen this creature enters and whenever an opponent draws a card except the first one they draw in each of their draw steps, this creature deals 1 damage to any target. Then amass Orcs 1.';
export const cavern='Cavern of Souls';
export const courtyard='Secluded Courtyard';
export const territory='Unclaimed Territory';
export const city='Three Tree City';
export const horn="Herald's Horn";
export const incubator="Urza's Incubator";
export const patch='Patchwork Banner';
export const banner="Vanquisher's Banner";
export const discovery='Kindred Discovery';
export const nexus='Maskwood Nexus';
export const rhythm='Rhythm of the Wild';
export const halfling='Delighted Halfling';
export const ghalta='Ghalta, Primal Hunger';
export const tribalLands=[cavern,courtyard,territory];
export const tribalArtifacts=[horn,incubator,banner];
export const chooseType=new Set([...tribalLands,...tribalArtifacts,city,patch,discovery]);

type State={artifacts:Piece[];chosen:Map<Piece,string>};
export const allTypes=(p:State)=>p.artifacts.some(x=>x.name===nexus);
/** What cards in play add to that. */
export const also:{fn?:(p:State,c:Piece,type:string)=>boolean}={};
export const belongs=(p:State,c:Piece,type:string|undefined)=>!!type && c.kind==='body' &&
  (c.subtypes.includes(type) || c.text==='changeling' || c.entry==='outcast' || allTypes(p) || !!also.fn?.(p,c,type));

// Rank the player's known deck list without looking at its shuffled order.
export function preferredType(deck:Piece[],hand:Piece[],leaders:Piece[],board:{card:Piece}[]) {
  const scores=new Map<string,number>();
  function add(c:Piece,n:number) {
    if(c.kind==='body') for(const type of c.subtypes) scores.set(type,(scores.get(type)??0)+n);
  }
  for(const c of deck) add(c,1);
  for(const c of hand) add(c,3);
  for(const c of leaders) add(c,4);
  for(const u of board) add(u.card,3);
  return [...scores].sort(([a,x],[b,y])=>y-x || a.localeCompare(b,'en'))[0]?.[0]??'Human';
}

type PoolItem=Source & {card?:Piece;unit?:{card:Piece}};
export type SpellPayment=Payment & {protectedBy?:string};

// Reserve restricted mana directly for the spell. It cannot feed a Signet,
// pay a colorless symbol, or become unrestricted floating mana.
export function tribalPayment(p:State,pool:PoolItem[],spell:Piece,needs:number[],total:number,ability=false):SpellPayment|undefined {
  if(!total || (!ability && spell.kind!=='body' && !spell.legendary)) return payment(pool,needs,total);
  const candidates:number[]=[];
  pool.forEach((s,i)=>{
    if(s.spent) return;
    if(!ability && s.card?.name===plaza && spell.legendary) candidates.push(i);
    if(!ability && s.unit?.card.name===halfling && spell.legendary) candidates.unshift(i);
    if(!s.card || !p.chosen.has(s.card) || !tribalLands.includes(s.card.name)) return;
    if(ability && s.card.name!==courtyard) return;
    if(!belongs(p,spell,p.chosen.get(s.card))) return;
    if(s.card.name===cavern) candidates.unshift(i);
    else candidates.push(i);
  });
  function tryPlan(start:number,pips:number[],cost:number,used:number[],protectedBy?:string):SpellPayment|undefined {
    if(cost>0) for(let k=start;k<candidates.length;k++) {
      const i=candidates[k], name=pool[i].card?.name??halfling;
      const shield=protectedBy??(name===cavern || name===halfling?name:undefined);
      const seen=new Set<number>();
      for(let j=0;j<pips.length;j++) {
        if(!(pips[j]&31) || seen.has(pips[j])) continue;
        seen.add(pips[j]);
        const plan=tryPlan(k+1,pips.filter((_,index)=>index!==j),cost-1,[...used,i],shield);
        if(plan) return plan;
      }
      if(cost>pips.length) {
        const plan=tryPlan(k+1,pips,cost-1,[...used,i],shield);
        if(plan) return plan;
      }
    }
    if(!used.length) return payment(pool,pips,cost);
    // The Aura adds unrestricted mana even when the land pays a restricted pip.
    const sources=pool.map((s,i)=>used.includes(i)?{...s,spent:true}:s);
    for(const i of used) for(const colors of pool[i].bonus??[]) sources.push({colors,amount:1,spent:false});
    const plan=payment(sources,pips,cost);
    if(!plan) return;
    const floating=plan.floating?.slice()??[];
    for(let i=pool.length;i<sources.length;i++) if(!plan.used.includes(i)) floating.push(sources[i].colors);
    return {...plan,used:[...used,...plan.used.filter(i=>i<pool.length)],protectedBy,...(floating.length?{floating}:{})};
  }
  return candidates.length?tryPlan(0,needs,total,[]):payment(pool,needs,total);
}
