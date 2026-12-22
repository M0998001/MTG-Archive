import type {Piece} from './decks.ts';
import type {Activation} from './mana.ts';

export const coffers='Cabal Coffers', stronghold='Cabal Stronghold', nykthos='Nykthos, Shrine to Nyx';
export const sanctum="Serra's Sanctum", tender='Bloom Tender', elder='Faeburrow Elder';
export const kami='Kami of Whispered Hopes', acolyte="Karametra's Acolyte";
export const circle='Circle of Dreams Druid', marwyn='Marwyn, the Nurturer';
export const producers=[tender,elder,kami,acolyte,circle,marwyn];
export const filters=new Map<string,number>([
  ['Mystic Gate',3],['Sunken Ruins',6],['Graven Cairns',12],['Fire-Lit Thicket',24],['Wooded Bastion',17],
  ['Fetid Heath',5],['Cascade Bluffs',10],['Twilight Mire',20],['Rugged Prairie',9],['Flooded Grove',18],
]);
export const hues=[1,2,4,8,16];

export function filterAbility(mask:number):Activation {
  const [a,b]=hues.filter(bit=>bit&mask);
  return {cost:1,input:mask,outputs:[{colors:mask,amount:2,pair:true},{colors:a,amount:2},{colors:b,amount:2}]};
}

type Battlefield={
  board:{card:Piece;auras:Piece[];equipment:Piece[]}[];
  sources:{card:Piece}[];
  walkers:{card:Piece}[];
  enchantments:Piece[];
  artifacts:Piece[];
  loose:Piece[];
};

export function permanents(p:Battlefield) {
  return [...p.board.flatMap(u=>[u.card,...u.auras,...u.equipment]),...p.walkers.map(w=>w.card),
    ...p.enchantments,...p.loose,...p.artifacts,...p.sources.map(s=>s.card)];
}

// A colorless mana rock can contribute mana but does not add a color.
// Conversely a colored token contributes a color even though it has no mana cost.
export function colorsInPlay(p:Battlefield) {
  return permanents(p).reduce((mask,c)=>mask|(c.printedColors??0),0)&31;
}
export function devotionTo(cards:Piece[],color:number) {
  return cards.reduce((n,c)=>n+c.needs.filter(symbol=>symbol&color).length,0);
}

export function swampCount(p:Battlefield,types:number,basicOnly:boolean) {
  return p.sources.filter(({card})=>card.kind==='land' && (!basicOnly || card.basic) && ((types|card.typed)&4)).length;
}
