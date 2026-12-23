import type { Card } from '../core/cards.ts';

const cards=new Map<string,[type:string,mana:string,kind:string,entry:string,text:string]>([
  ["Read the Bones",["Sorcery", "{2}{B}", "blood", "bones", "Scry 2, then draw two cards. You lose 2 life."]],
  ["Elemental Bond",["Enchantment", "{2}{G}", "enchantment", "bondDraw", "Whenever a creature you control with power 3 or greater enters, draw a card."]],
  ["Scrawling Crawler",["Artifact Creature — Phyrexian Construct", "{3}", "body", "scrawling", "At the beginning of your upkeep, each player draws a card. Whenever an opponent draws a card, that player loses 1 life."]],
  ["Mulldrifter",["Creature — Elemental", "{4}{U}", "body", "evoke", "Flying When this creature enters, draw two cards. Evoke {2}{U}"]],
  ["Tribute to the World Tree",["Enchantment", "{G}{G}{G}", "enchantment", "tribute", "Whenever a creature you control enters, draw a card if its power is 3 or greater. Otherwise, put two +1/+1 counters on it."]],
  ["Distant Melody",["Sorcery", "{3}{U}", "melody", "melody", "Choose a creature type. Draw a card for each permanent you control of that type."]],
  ["Mentor of the Meek",["Creature — Human Soldier", "{2}{W}", "body", "mentor", "Whenever another creature you control with power 2 or less enters, you may pay {1}. If you do, draw a card."]],
  ["Thought Monitor",["Artifact Creature — Construct", "{6}{U}", "body", "affinity", "Affinity for artifacts Flying When this creature enters, draw two cards."]],
  ["Howling Mine",["Artifact", "{2}", "engine", "mine", "At the beginning of each player's draw step, if this artifact is untapped, that player draws an additional card."]],
  ["Tocasia's Welcome",["Enchantment", "{2}{W}", "enchantment", "welcome", "Whenever one or more creatures you control with mana value 3 or less enter, draw a card. This ability triggers only once each turn."]],
  ["Thoughtcast",["Sorcery", "{4}{U}", "draw2", "affinity", "Affinity for artifacts Draw two cards."]],
  ["Temur Ascendancy",["Enchantment", "{G}{U}{R}", "enchantment", "ascendancy", "Creatures you control have haste. Whenever a creature you control with power 4 or greater enters, you may draw a card."]],
  ["Reconnaissance Mission",["Enchantment", "{2}{U}{U}", "enchantment", "mission", "Whenever a creature you control deals combat damage to a player, you may draw a card. Cycling {2}"]],
  ["Archmage of Runes",["Creature — Giant Wizard", "{3}{U}{U}", "body", "archmage", "Instant and sorcery spells you cast cost {1} less to cast. Whenever you cast an instant or sorcery spell, draw a card."]],
  ["Cut a Deal",["Sorcery", "{2}{W}", "deal", "deal", "Each opponent draws a card, then you draw a card for each opponent who drew a card this way."]],
  ["Tezzeret's Gambit",["Sorcery", "{3}{U/P}", "gambit", "gambit", "Draw two cards, then proliferate."]],
]);

export function drawCard(c:Card,full:string,body:boolean) {
  if(c.layout!=='normal') return;
  const row=cards.get(c.name);
  if(row && row[0]===c.type && row[1]===c.mana && row[4]===full.replace(/\s+/g,' ') &&
    (row[2]!=='body' || body)) return {kind:row[2],entry:row[3]};
}
