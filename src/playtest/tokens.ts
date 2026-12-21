import type {Piece} from './decks.ts';

export const season='Doubling Season';
export const bastion='Bastion of Remembrance';
export const authority='Authority of the Consuls';
export const bats='Mirkwood Bats';
export const swarm='Scute Swarm';
export const avenger='Avenger of Zendikar';
export const hoof='Craterhoof Behemoth';
export const lotho='Lotho, Corrupt Shirriff';
export const field='Field of the Dead';
export const stampede='Overwhelming Stampede';
const doublers=[season,'Anointed Procession','Parallel Lives'];
export const tokenEnchantments=[...doublers,bastion,authority,'Branching Evolution'];
export const tokenBodies=[bats,swarm,avenger,hoof,lotho];

type State={enchantments:Piece[]};
export const copies=(p:State,name:string)=>p.enchantments.filter(c=>c.name===name).length;
export const tokenFactor=(p:State)=>2**p.enchantments.filter(c=>doublers.includes(c.name)).length;
export const counterFactor=(p:State)=>2**copies(p,season);
export const growthFactor=(p:State)=>counterFactor(p)*2**copies(p,'Branching Evolution');

// Copies retain the printed mana value and abilities, never a command-zone identity.
export function scuteCopy(card:Piece):Piece {
  return {...card,cmd:false};
}

export function creatureToken(name:string,size:number,text:string):Piece {
  const white=['Cat','Rabbit','Soldier','Knight','Warrior','Human','Human Soldier'].includes(name);
  const black=name==='Zombie';
  const blue=['Bird','Bird Illusion','Drake','Faerie'].includes(name);
  return {name,printedColors:white?1:black?4:blue?2:['Elemental','Goblin'].includes(name)?8:16,
    colors:0,needs:[],typed:0,entry:'ready',basic:false,subtypes:name.split(' '),cost:0,p:size,t:name==='Plant'?1:size,
    kind:'body',text,cmd:false,craft:false,white,black,proxy:false};
}
