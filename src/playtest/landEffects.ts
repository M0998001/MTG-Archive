import type {Piece} from './decks.ts';

export const sprawl='Utopia Sprawl', haven='Wolfwillow Haven', fertile='Fertile Ground';
export const landAuras=[sprawl,haven,fertile,'Wild Growth','Overgrowth'];
export const dryad='Dryad of the Ilysian Grove', muse='Seedborn Muse';
export const karnLand="Karn's Bastion", wolfRun='Kessig Wolf Run', archangel='Vault of the Archangel';
export const minas='Minas Tirith', treasureVault='Treasure Vault', fair="Inventors' Fair", cave="Urza's Cave";
export const utilityLands=[karnLand,wolfRun,archangel];

export type LandLink={land:Piece;mana:number[]};
export function linkLand(aura:Piece,land:Piece,spells:Piece[],available:number):LandLink {
  if(aura.name===fertile) return {land,mana:[31]};
  if(aura.name==='Overgrowth') return {land,mana:[16,16]};
  if(aura.name!==sprawl) return {land,mana:[16]};
  // Sprawl chooses a single color once, prioritizing missing colors in hand.
  const symbols=spells.filter(c=>c!==aura).flatMap(c=>c.needs);
  const score=(bit:number)=>symbols.reduce((n,s)=>n+Number(!!(s&bit))*(s&available?1:5),0);
  const color=[16,1,2,4,8].sort((a,b)=>score(b)-score(a))[0];
  return {land,mana:[color]};
}

export const beacon='Command Beacon', gemstone='Gemstone Caverns', village='Mistrise Village';
export const restoration='Entish Restoration';
export const demolition='Demolition Field', fieldRuin='Field of Ruin', quarter='Ghost Quarter';
export const stripMine='Strip Mine', wasteland='Wasteland', edge='Tectonic Edge';
export const removalLands=new Map([[stripMine,0],[wasteland,0],[quarter,0],[demolition,2],[fieldRuin,2],[edge,1]]);
