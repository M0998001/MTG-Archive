import type {Piece} from './decks.ts';
/** Mana a card costs less, just this once. */
export const slack=new WeakMap<Piece,number>();

export const medallions=new Map([
  ['Pearl Medallion',1],['Sapphire Medallion',2],['Jet Medallion',4],
  ['Ruby Medallion',8],['Emerald Medallion',16]
]);
export const monoliths=new Map([['Basalt Monolith',3],['Grim Monolith',4]]);
export const tripleMana=new Set(['Thran Dynamo','Gilded Lotus','Mana Vault',...monoliths.keys()]);
export const doubleMana=new Set(['Ancient Tomb','Temple of the False God','Hedron Archive','Worn Powerstone']);
export const bauble="Wayfarer's Bauble";
export const ashnod="Ashnod's Altar";
export const prospector='Skirk Prospector';
export const artist='Storm-Kiln Artist';
export const vampire='Welcoming Vampire';
export const opportunist='Morbid Opportunist';
export const plunderer='Pitiless Plunderer';
export const seer='Viscera Seer';

type Battlefield={
  sources:{card:Piece}[]; treasures:number; loose:Piece[]; artifacts:Piece[];
  board:{card:Piece;equipment:Piece[]}[]; walkers:{card:Piece}[];
};
export function artifactCount(p:Battlefield) {
  return p.sources.filter(s=>s.card.artifact).length+p.treasures+p.loose.length+p.artifacts.length+
    p.board.reduce((n,u)=>n+Number(!!u.card.artifact)+u.equipment.length,0);
}
export function amberColors(p:Battlefield) {
  let colors=0;
  for(const {card} of [...p.board,...p.walkers]) if(card.legendary) colors|=card.printedColors??0;
  return colors&31;
}

// Reductions change the payment, never the card's mana value or colored symbols.
/** Who else is playing, for costs that care. */
export const table:{ foes?:(p:Battlefield)=>{poison:number}[] }={};
export function discounted(p:Battlefield,c:Piece,total=c.cost) {
  total-=slack.get(c)??0;
  const more=p as unknown as {graveyard?:Piece[];tax?:Map<Piece,number>|WeakMap<Piece,number>;enchantments?:Piece[]};
  if(p.artifacts?.length) { const n=p.artifacts.filter(a=>a.name==='Locket of Yesterdays').length; if(n) total-=n*(more.graveyard??[]).filter(d=>d!==c && d.name===c.name).length; }
  if(c.cmd && more.enchantments?.some(e=>e.name==='Myth Unbound')) total-=Math.floor((more.tax?.get(c)??0)/2);
  if(c.name==='Distorted Curiosity' && table.foes?.(p).some(q=>q.poison>=3)) total-=2;
  if(c.entry==='affinity') total-=artifactCount(p);
  for(const u of p.board) {
    if(c.spell && (u.card.entry==='archmage' || u.card.entry==='electromancer' || u.card.entry==='stormcatch')) total--;
    if(u.card.entry==='anarchomancer' && ((c.printedColors??0)&24)) total--;
  }
  if(c.artifact) for(const u of p.board) {
    if(u.card.name==='Etherium Sculptor' || u.card.name==='Foundry Inspector') total--;
  }
  for(const item of p.artifacts) if((medallions.get(item.name)??0) & (c.printedColors??0)) total--;
  return Math.max(c.needs.length,total);
}

export function ritualMana(name:string,graveSize:number,flames:number,tappedLands:number) {
  switch(name) {
    case 'Cabal Ritual': return {colors:4,amount:graveSize>=7?5:3};
    case 'Culling the Weak': return {colors:4,amount:4};
    case 'Pyretic Ritual': return {colors:8,amount:3};
    case 'Seething Song': return {colors:8,amount:5};
    case 'Rite of Flame': return {colors:8,amount:2+flames};
    case 'Mana Geyser': return {colors:8,amount:tappedLands};
    default: return {colors:4,amount:3};
  }
}

// A Mox chooses a card only as it enters. Countering the spell costs no card.
export function moxFuel(hand:Piece[],name:string) {
  if(name==='Mox Diamond') return hand.find(c=>c.kind==='land');
  return hand.filter(c=>c.kind!=='land' && !c.artifact && ((c.printedColors??0)&31))
    .sort((a,b)=>b.cost-a.cost)[0];
}
