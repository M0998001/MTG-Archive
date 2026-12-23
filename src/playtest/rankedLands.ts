import type { Card } from '../core/cards.ts';
import { basicMask, mask } from './mana.ts';

// Check the complete text after stripping reminder text. All abilities on
// each named land share a single tap state, including mana abilities.
const lands=new Map<string,[string,number,string,string]>([
  ["Bonders' Enclave",["Land",32,'enclave',"{T}: Add {C}. {3}, {T}: Draw a card. Activate only if you control a creature with power 4 or greater."]],
  ["Nesting Grounds",["Land",32,'nest',"{T}: Add {C}. {1}, {T}: Move a counter from target permanent you control onto a second target permanent. Activate only as a sorcery."]],
  ["Maze of Ith",["Land",0,'maze',"{T}: Untap target attacking creature. Prevent all combat damage that would be dealt to and dealt by that creature this turn."]],
  ["Minamo, School at Water's Edge",["Legendary Land",2,'minamo',"{T}: Add {U}. {U}, {T}: Untap target legendary permanent."]],
  ["Access Tunnel",["Land",32,'access',"{T}: Add {C}. {3}, {T}: Target creature with power 3 or less can't be blocked this turn."]],
  ["Shizo, Death's Storehouse",["Legendary Land",4,'shizo',"{T}: Add {B}. {B}, {T}: Target legendary creature gains fear until end of turn."]],
  ["Starting Town",["Land — Town",63,'town',"This land enters tapped unless it's your first, second, or third turn of the game. {T}: Add {C}. {T}, Pay 1 life: Add one mana of any color."]],
  ["Mortuary Mire",["Land",4,'mire',"This land enters tapped. When this land enters, you may put target creature card from your graveyard on top of your library. {T}: Add {B}."]],
  ["Castle Ardenvale",["Land",1,'ardenvale',"This land enters tapped unless you control a Plains. {T}: Add {W}. {2}{W}{W}, {T}: Create a 1/1 white Human creature token."]],
  ["Forbidden Orchard",["Land",31,'orchard',"{T}: Add one mana of any color. Whenever you tap this land for mana, target opponent creates a 1/1 colorless Spirit creature token."]],
  ["Oran-Rief, the Vastwood",["Land",16,'oran',"This land enters tapped. {T}: Add {G}. {T}: Put a +1/+1 counter on each green creature that entered this turn."]],
  ["Escape Tunnel",["Land",0,'escape',"{T}, Sacrifice this land: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle. {T}, Sacrifice this land: Target creature with power 2 or less can't be blocked this turn."]],
  ["Castle Locthwain",["Land",4,'loch',"This land enters tapped unless you control a Swamp. {T}: Add {B}. {1}{B}{B}, {T}: Draw a card, then you lose life equal to the number of cards in your hand."]],
  ["Urza's Tower",["Land — Urza's Tower",32,'tron',"{T}: Add {C}. If you control an Urza's Mine and an Urza's Power-Plant, add {C}{C}{C} instead."]],
  ["Witch's Cottage",["Land — Swamp",4,'cottage',"This land enters tapped unless you control three or more other Swamps. When this land enters untapped, you may put target creature card from your graveyard on top of your library."]],
  ["Urza's Mine",["Land — Urza's Mine",32,'tron',"{T}: Add {C}. If you control an Urza's Power-Plant and an Urza's Tower, add {C}{C} instead."]],
  ["Lotus Field",["Land",31,'lotus',"Hexproof This land enters tapped. When this land enters, sacrifice two lands. {T}: Add three mana of any one color."]],
  ["Urza's Power Plant",["Land — Urza's Power-Plant",32,'tron',"{T}: Add {C}. If you control an Urza's Mine and an Urza's Tower, add {C}{C} instead."]],
  ["Cephalid Coliseum",["Land",2,'coliseum',"{T}: Add {U}. This land deals 1 damage to you. Threshold — {U}, {T}, Sacrifice this land: Target player draws three cards, then discards three cards. Activate only if there are seven or more cards in your graveyard."]],
  ["Emeria, the Sky Ruin",["Land",1,'emeria',"This land enters tapped. At the beginning of your upkeep, if you control seven or more Plains, you may return target creature card from your graveyard to the battlefield. {T}: Add {W}."]],
  ["Fountainport",["Land",32,'port',"{T}: Add {C}. {2}, {T}, Sacrifice a token: Draw a card. {3}, {T}, Pay 1 life: Create a 1/1 blue Fish creature token. {4}, {T}: Create a Treasure token."]],
  ["Sokenzan, Crucible of Defiance",["Legendary Land",8,'sokenzan',"{T}: Add {R}. Channel — {3}{R}, Discard this card: Create two 1/1 colorless Spirit creature tokens. They gain haste until end of turn. This ability costs {1} less to activate for each legendary creature you control."]],
  ["Abandoned Air Temple",["Land",1,'air',"This land enters tapped unless you control a basic land. {T}: Add {W}. {3}{W}, {T}: Put a +1/+1 counter on each creature you control."]],
  ["Blighted Woodland",["Land",32,'wilds',"{T}: Add {C}. {3}{G}, {T}, Sacrifice this land: Search your library for up to two basic land cards, put them onto the battlefield tapped, then shuffle."]],
]);

export function rankedLand(c:Card,raw:string) {
  if(c.layout!=='normal' || !c.type.includes('Land')) return;
  const text=raw.replace(/\s+/g,' ');
  const named=lands.get(c.name);
  if(named && named[0]===c.type && named[3]===text) return {colors:named[1],entry:named[2]};
  if(/^Land — (Plains|Island|Swamp|Mountain|Forest) (Plains|Island|Swamp|Mountain|Forest)$/.test(c.type) &&
    text==='This land enters tapped unless you control two or more basic lands.') return {colors:basicMask(c.type),entry:'battle'};
  if(c.type!=='Land') return;
  const cycle=/^This land enters tapped\. \{T\}: Add (\{[WUBRGC]\})\. Cycling (\{[WUBRG123]\})$/.exec(text);
  if(cycle && (cycle[1]===cycle[2] || /[123]/.test(cycle[2]))) {
    return {colors:mask(cycle[1]),entry:mask(cycle[2])?'cycleColor':'cycle'+cycle[2][1]};
  }
  const horizon=/^\{T\}, Pay 1 life: Add (\{[WUBRG]\} or \{[WUBRG]\})\. \{1\}, \{T\}, Sacrifice this land: Draw a card\.$/.exec(text);
  if(horizon) return {colors:mask(horizon[1]),entry:'horizon'};
  const district=/^When this land enters, sacrifice it\. When you do, search your library for a basic ((?:Plains|Island|Swamp|Mountain|Forest), (?:Plains|Island|Swamp|Mountain|Forest), or (?:Plains|Island|Swamp|Mountain|Forest)) card, put it onto the battlefield tapped, then shuffle and you gain 1 life\.$/.exec(text);
  if(district) return {colors:0,entry:'district'+basicMask(district[1].replaceAll(',',''))};
}
