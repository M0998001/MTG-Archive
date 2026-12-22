import type {Card, Face} from '../core/cards.ts';
import type {Piece} from './decks.ts';
import {mask} from './mana.ts';

export const stupor='Sink into Stupor', profane='Fell the Profane', rebirth='Malakir Rebirth';
export const witch='Witch Enchanter', disciple='Disciple of Freyalise', jwari='Jwari Disruption';
export const hagra='Hagra Mauling', flora='Tangled Florahedron', mammoth='Kazandu Mammoth';
export const seaGate='Sea Gate Restoration', makindi='Makindi Stampede', repast='Revitalizing Repast';
export const teachings='Waterlogged Teachings', cleric='Skyclave Cleric', wizard='Umara Wizard';
export const connections='Black Market Connections', chalice='Everflowing Chalice', ancient='Forgotten Ancient';
export const guide='Simian Spirit Guide', rakdos='Rakdos Charm';

const fronts=new Map<string,string>([
  [stupor,'rift'],[profane,'answer'],[rebirth,'guard'],[witch,'body'],['Bala Ged Recovery','regrow'],
  [disciple,'body'],[jwari,'counter'],[hagra,'destroy'],[flora,'body'],['Silundi Vision','vision'],
  [mammoth,'body'],[seaGate,'seaGate'],["Emeria's Call",'emeria'],['Valakut Awakening','awakening'],
  [makindi,'boost'],[repast,'guard'],[teachings,'tutor'],['Beyeen Veil','veil'],[cleric,'body'],
  [wizard,'body'],['Akoum Warrior','body'],['Zof Consumption','consumption']
]);

type LandFace={name:string;colors:number;entry:string};
function manaFace(face:Face):LandFace|undefined {
  if(face.type!=='Land') return;
  const tap=/\{T\}: Add (\{[WUBRG]\}(?: or \{[WUBRG]\})?)\.$/.exec(face.text.trim());
  if(!tap) return;
  const entry=face.text.includes('pay 3 life')?'payThree':face.text.includes('enters tapped')?'tapped':'ready';
  return {name:face.name,colors:mask(tap[1]),entry};
}

// Only a card in hand gets to choose a land face. Everywhere else use the
// front, except for the battlefield object created by that choice.
export function modalFaces(c:Card) {
  if(c.layout!=='modal_dfc' || c.faces?.length!==2) return;
  const [front,back]=c.faces, land=manaFace(back);
  if(!land || c.name!==front.name+' // '+back.name) return;
  if(front.name.endsWith(' Pathway') && back.name.endsWith(' Pathway')) {
    const first=manaFace(front);
    if(first) return {front,land,kind:'land',colors:first.colors};
  }
  const kind=fronts.get(front.name);
  if(!kind || (kind==='body'?!front.type.includes('Creature'):!['Instant','Sorcery'].includes(front.type))) return;
  return {front,land,kind,colors:front.name===flora?16:0};
}

export function otherLand(c:Piece):Piece {
  return {...c.back!,kind:'land',front:c,typed:0,needs:[],basic:false,subtypes:[],cost:0,p:0,t:0,
    text:'',craft:false,black:false,printedColors:0,cmd:false,proxy:false};
}
