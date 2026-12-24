import type { Piece } from './decks.ts';

export const atraxa="Atraxa, Praetors' Voice";
export const ajani='Ajani, Caller of the Pride';
export const jace='Jace Beleren';
export const fynn='Fynn, the Fangbearer';
export const loyalty=new Map([[ajani,4],[jace,3]]);
export type Walker={ /** A battle, and whose it is: the player it's in front of protects it. */ siege?:number; again?:boolean; card:Piece; loyalty:number; activated:boolean};
export const toxicValue=(c:Piece)=>Number(/\btoxic (\d+)/.exec(c.text)?.[1]??0);
export const poisonLimit=10;
export const growth=new Set(['Thrummingbird','Grateful Apparition','Bloated Contaminator']);

// Fixed slots keep each generated list supplied with poison, proliferation and fixing.
export const coreCounters=[ajani,jace,'Glistener Elf','Blighted Agent','Plague Stinger','Ichor Rats',
  'Bilious Skulldweller','Blightbelly Rat','Bloated Contaminator','Prologue to Phyresis',
  'Infectious Inquiry','Thrummingbird','Grateful Apparition','Evolution Sage','Contentious Plan',
  'Steady Progress','Cultivate','Rampant Growth','Birds of Paradise','Snakeskin Veil'];
export const dualLands=['Breeding Pool','Hallowed Fountain','Godless Shrine','Overgrown Tomb',
  'Temple Garden','Watery Grave','Hinterland Harbor','Woodland Cemetery','Glacial Fortress',
  'Drowned Catacomb','Isolated Chapel','Sunpetal Grove'];
