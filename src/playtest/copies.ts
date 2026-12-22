import type { Card } from '../core/cards.ts';
import type { Piece } from './decks.ts';

export const spark='Spark Double', mimic='Phyrexian Metamorph', mirror='Cursed Mirror', woodland='Shifting Woodland';
export const sparkText="You may have this creature enter as a copy of a creature or planeswalker you control, except it enters with an additional +1/+1 counter on it if it's a creature, it enters with an additional loyalty counter on it if it's a planeswalker, and it isn't legendary.";
export const mimicText="You may have this creature enter as a copy of any artifact or creature on the battlefield, except it's an artifact in addition to its other types.";
export const mirrorText='{T}: Add {R}.\nAs this artifact enters, you may have it become a copy of any creature on the battlefield until end of turn, except it has haste.';
export const woodlandText='This land enters tapped unless you control a Forest.\n{T}: Add {G}.\nDelirium — {2}{G}{G}: This land becomes a copy of target permanent card in your graveyard until end of turn. Activate only if there are four or more card types among cards in your graveyard.';

export function copyKind(c:Card,raw:string) {
  if(c.layout!=='normal') return;
  if(c.name===woodland && c.type==='Land' && raw===woodlandText) return 'land';
  if(c.name===mirror && c.type==='Artifact' && c.mana==='{2}{R}' && raw===mirrorText) return 'rock';
  if(c.power!=='0' || c.toughness!=='0') return;
  if(c.name===spark && c.type==='Creature — Illusion' && c.mana==='{3}{U}' && raw===sparkText) return 'body';
  if(c.name===mimic && c.type==='Artifact Creature — Phyrexian Shapeshifter' && c.mana==='{3}{U/P}' && raw===mimicText) return 'body';
}

export const cloneCard=(c:Piece)=>!c.proxy && (c.name===spark || c.name===mimic);
export function asCopy(card:Piece,model:Piece):Piece {
  const artifact=card.name===mimic || model.artifact;
  return {...model,front:card,back:undefined,cmd:card.cmd,stored:undefined,stamp:undefined,
    artifact,craft:!!artifact || !!model.enchantment,legendary:card.name===spark?false:model.legendary,
    text:card.name===mirror?model.text+'|haste':model.text};
}

export function delirium(cards:Piece[]) {
  const types=new Set<string>();
  for(const c of cards) {
    if(c.artifact) types.add('artifact');
    if(c.enchantment) types.add('enchantment');
    if(c.spell) types.add(c.instant?'instant':'sorcery');
    if(c.kind==='body' || c.kind==='walker' || c.kind==='land') types.add(c.kind);
    if(c.extraType) types.add(c.extraType);
    if(types.size>=4) return true;
  }
  return false;
}
