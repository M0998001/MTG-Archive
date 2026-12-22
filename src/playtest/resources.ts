import type {Piece} from './decks.ts';

export const manufactor='Academy Manufactor', goldspan='Goldspan Dragon', arena='Arena of Glory';
export const manufacture='If you would create a Clue, Food, or Treasure token, instead create one of each.';
export const dragonText='Flying, haste\nWhenever this creature attacks or becomes the target of a spell, create a Treasure token.\nTreasures you control have "{T}, Sacrifice this artifact: Add two mana of any one color."';
export const arenaText='This land enters tapped unless you control a Mountain.\n{T}: Add {R}.\n{R}, {T}, Exert this land: Add {R}{R}. If any of that mana is spent on a creature spell, it gains haste until end of turn.';

export function resource(name:'Clue'|'Food'):Piece {
  return {name,kind:'resource',artifact:true,craft:true,subtypes:[name],printedColors:0,
    needs:[],colors:0,typed:0,entry:'',basic:false,cost:0,p:0,t:0,text:'',black:false,cmd:false,proxy:false};
}

export const panharmonicon='Panharmonicon';
export const panText='If an artifact or creature entering causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.';
