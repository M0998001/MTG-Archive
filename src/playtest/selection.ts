import {requirements} from './mana.ts';

export const divining="Sensei's Divining Top", sylvan='Sylvan Library', forge='Mystic Forge';
export const citadel="Bolas's Citadel", mosswort='Mosswort Bridge';
export const jeska="Jeska's Will", breaker='Professional Face-Breaker';

export function cyclingCost(raw:string) {
  const tail=/(?:^|\n)(Cycling|Basic landcycling|Plainscycling|Islandcycling|Swampcycling|Mountaincycling|Forestcycling) ((?:\{(?:\d+|[WUBRGC])\})+)$/.exec(raw);
  if(!tail) return;
  const needs=requirements(tail[2]);
  const cost=needs.length+Number(/\{(\d+)\}/.exec(tail[2])?.[1]??0);
  const type=['Plainscycling','Islandcycling','Swampcycling','Mountaincycling','Forestcycling'].indexOf(tail[1]);
  return {text:raw.slice(0,tail.index).trim(),needs,cost,land:type>=0?1<<type:tail[1]==='Basic landcycling'?-1:0};
}

export type Selection={
  when:'entry'|'attack'|'upkeep'|'spell'|'death'|'hit';
  action:'scry'|'surveil'|'exile'|'draw'|'look'; n:number;
  draw?:number; drawFirst?:boolean; nextTurn?:boolean; optional?:boolean; randomBottom?:boolean;
};
const amounts=['','a','two','three','four','five','six','seven'];
export function selection(text:string,body:boolean,type:string):Selection|undefined {
  const spell=type==='Instant' || type==='Sorcery';
  if(!body && !spell && type!=='Enchantment' && type!=='Artifact') return;
  const normalized=text.replace(/\s+/g,' ');
  const event=/^(when this (?:creature|enchantment|artifact) enters|when this creature dies|whenever this creature attacks|at the beginning of your upkeep|whenever this creature deals combat damage to (?:a player|an opponent)), /.exec(normalized)?.[1];
  if(!!event===spell) return;
  const when=!event?'spell':event.endsWith('enters')?'entry':event.endsWith('dies')?'death':
    event.endsWith('attacks')?'attack':event.endsWith('upkeep')?'upkeep':'hit';
  if(!body && !spell && when!=='entry' && when!=='upkeep') return;
  const effect=event?normalized.slice(event.length+2):normalized;
  if(when==='hit' && /^(?:you may |you )?draw a card\.$/.test(effect))
    return {when,action:'draw',n:1,optional:effect.includes('may')};
  const scan=/^(?:you )?(?:draw (a|two|three) cards?(?:, then |\. ))?(scry|surveil) (\d+)(?:(?:, then |\. )draw (a|two|three) cards?)?\.$/.exec(effect);
  if(scan && !(scan[1] && scan[4])) return {when,action:scan[2]==='scry'?'scry':'surveil',n:Number(scan[3]),
    draw:amounts.indexOf(scan[1]??scan[4]??''),drawFirst:!!scan[1]};
  const look=/^look at the top (two|three|four|five|six|seven) cards of your library\. put one of them into your hand and the (?:other|rest) on the bottom of your library(?: in (any|a random) order)?\.$/.exec(effect);
  if(look) return {when,action:'look',n:amounts.indexOf(look[1]),randomBottom:look[2]==='a random'};
  const access=/^exile the top (?:card|(?:two|three|four|five) cards) of your library\. (until the end of your next turn, you may play (?:that card|those cards)|you may play (?:it|them|that card|those cards) this turn)\.$/.exec(effect);
  if(access) return {when,action:'exile',n:Math.max(1,amounts.indexOf(effect.split(' ')[3])),nextTurn:access[1].startsWith('until')};
}
