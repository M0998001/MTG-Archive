import type { Card } from '../core/cards.ts';

// Keep special combat abilities separate from the random deck pools.
const kits=new Map<string,[number,number,number,...string[]]>([
  ['regalia',[3,0,0,'unblockable']],['trailBoots',[2,0,0]],['nazahn',[4,2,0,'indestructible']],
  ['championHelm',[1,2,2]],['buster',[2,3,2]],['cleaver',[3,1,1,'trample']],
  ['feast',[2,2,2]],['hearth',[2,2,2]],['memoryMask',[1,0,0]],['excalibur',[2,10,0,'vigilance']]
]);
export function combatKit(entry:string) {
  const row=kits.get(entry);
  if(!row) return;
  const [cost,power,toughness,...keywords]=row;
  return {cost,power,toughness,keywords};
}
export function combatAura(entry:string):{power:number;toughness:number;keywords:string[];draw?:boolean}|undefined {
  if(entry==='bearUmbra') return {power:2,toughness:2,keywords:['umbra armor']};
  if(entry==='aqueous') return {power:0,toughness:0,keywords:['unblockable']};
}

const cards=new Map<string,[type:string,mana:string,kind:string,entry:string,text:string]>([
  ["Heraldic Banner",["Artifact", "{3}", "rock", "heraldic", "As this artifact enters, choose a color. Creatures you control of the chosen color get +1/+0. {T}: Add one mana of the chosen color."]],
  ["Brotherhood Regalia",["Artifact — Equipment", "{2}", "equipment", "regalia", "Equipped creature has ward {2}, is an Assassin in addition to its other types, and can't be blocked. Equip legendary creature {1} Equip {3}"]],
  ["Puresteel Paladin",["Creature — Human Knight", "{W}{W}", "body", "puresteel", "Whenever an Equipment you control enters, you may draw a card. Metalcraft — Equipment you control have equip {0} as long as you control three or more artifacts."]],
  ["Trailblazer's Boots",["Artifact — Equipment", "{2}", "equipment", "trailBoots", "Equipped creature has nonbasic landwalk. Equip {2}"]],
  ["Hammer of Nazahn",["Legendary Artifact — Equipment", "{4}", "equipment", "nazahn", "Whenever Hammer of Nazahn or another Equipment you control enters, you may attach that Equipment to target creature you control. Equipped creature gets +2/+0 and has indestructible. Equip {4}"]],
  ["Champion's Helm",["Artifact — Equipment", "{3}", "equipment", "championHelm", "Equipped creature gets +2/+2. As long as equipped creature is legendary, it has hexproof. Equip {1}"]],
  ["Aqueous Form",["Enchantment — Aura", "{U}", "aura", "aqueous", "Enchant creature Enchanted creature can't be blocked. Whenever enchanted creature attacks, scry 1."]],
  ["Buster Sword",["Artifact — Equipment", "{3}", "equipment", "buster", "Equipped creature gets +3/+2. Whenever equipped creature deals combat damage to a player, draw a card, then you may cast a spell from your hand with mana value less than or equal to that damage without paying its mana cost. Equip {2}"]],
  ["The Reaver Cleaver",["Legendary Artifact — Equipment", "{2}{R}", "equipment", "cleaver", "Equipped creature gets +1/+1 and has trample and \"Whenever this creature deals combat damage to a player or planeswalker, create that many Treasure tokens.\" Equip {3}"]],
  ["Sword of Feast and Famine",["Artifact — Equipment", "{3}", "equipment", "feast", "Equipped creature gets +2/+2 and has protection from black and from green. Whenever equipped creature deals combat damage to a player, that player discards a card and you untap all lands you control. Equip {2}"]],
  ["Sword of Hearth and Home",["Artifact — Equipment", "{3}", "equipment", "hearth", "Equipped creature gets +2/+2 and has protection from green and from white. Whenever equipped creature deals combat damage to a player, exile up to one target creature you own, then search your library for a basic land card. Put both cards onto the battlefield under your control, then shuffle. Equip {2}"]],
  ["Bear Umbra",["Enchantment — Aura", "{2}{G}{G}", "aura", "bearUmbra", "Enchant creature Enchanted creature gets +2/+2 and has \"Whenever this creature attacks, untap all lands you control.\" Umbra armor"]],
  ["Mask of Memory",["Artifact — Equipment", "{2}", "equipment", "memoryMask", "Whenever equipped creature deals combat damage to a player, you may draw two cards. If you do, discard a card. Equip {1}"]],
  ["Excalibur, Sword of Eden",["Legendary Artifact — Equipment", "{12}", "equipment", "excalibur", "This spell costs {X} less to cast, where X is the total mana value of historic permanents you control. Equipped creature gets +10/+0 and has vigilance. Equip legendary creature {2}"]],
  ["Flowering of the White Tree",["Legendary Enchantment", "{W}{W}", "enchantment", "flowering", "Legendary creatures you control get +2/+1 and have ward {1}. Nonlegendary creatures you control get +1/+1."]],
]);

export function gearCard(c:Card,full:string,body:boolean) {
  if(c.layout!=='normal') return;
  const row=cards.get(c.name);
  if(row && row[0]===c.type && row[1]===c.mana && row[4]===full.replace(/\s+/g,' ') &&
    (row[2]!=='body' || body)) return {kind:row[2],entry:row[3]};
}
