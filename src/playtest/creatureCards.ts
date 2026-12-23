import type { Card } from '../core/cards.ts';

const cards=new Map<string,[type:string,mana:string,kind:string,entry:string,text:string]>([
  ["Felidar Retreat",["Enchantment", "{3}{W}", "enchantment", "retreat", "Landfall — Whenever a land you control enters, choose one — • Create a 2/2 white Cat Beast creature token. • Put a +1/+1 counter on each creature you control. Those creatures gain vigilance until end of turn."]],
  ["Cathars' Crusade",["Enchantment", "{3}{W}{W}", "enchantment", "crusade", "Whenever a creature you control enters, put a +1/+1 counter on each creature you control."]],
  ["Champion of Lambholt",["Creature — Human Warrior", "{1}{G}{G}", "body", "lambholt", "Creatures with power less than this creature's power can't block creatures you control. Whenever another creature you control enters, put a +1/+1 counter on this creature."]],
  ["Bitterblossom",["Kindred Enchantment — Faerie", "{1}{B}", "enchantment", "blossom", "At the beginning of your upkeep, you lose 1 life and create a 1/1 black Faerie Rogue creature token with flying."]],
  ["Ophiomancer",["Creature — Human Shaman", "{2}{B}", "body", "ophio", "At the beginning of each upkeep, if you control no Snakes, create a 1/1 black Snake creature token with deathtouch."]],
  ["Elas il-Kor, Sadistic Pilgrim",["Legendary Creature — Phyrexian Kor Cleric", "{W}{B}", "body", "elas", "Deathtouch Whenever another creature you control enters, you gain 1 life. Whenever another creature you control dies, each opponent loses 1 life."]],
  ["Goreclaw, Terror of Qal Sisma",["Legendary Creature — Bear", "{3}{G}", "body", "goreclaw", "Creature spells you cast with power 4 or greater cost {2} less to cast. Whenever Goreclaw attacks, each creature you control with power 4 or greater gets +1/+1 and gains trample until end of turn."]],
  ["Bontu's Monument",["Legendary Artifact", "{3}", "engine", "bontu", "Black creature spells you cast cost {1} less to cast. Whenever you cast a creature spell, each opponent loses 1 life and you gain 1 life."]],
  ["Intangible Virtue",["Enchantment", "{1}{W}", "enchantment", "virtue", "Creature tokens you control get +1/+1 and have vigilance."]],
  ["Shared Animosity",["Enchantment", "{2}{R}", "enchantment", "animosity", "Whenever a creature you control attacks, it gets +1/+0 until end of turn for each other attacking creature that shares a creature type with it."]],
  ["Changeling Outcast",["Creature — Shapeshifter", "{B}", "body", "outcast", "Changeling This creature can't block and can't be blocked."]],
  ["Mossborn Hydra",["Creature — Elemental Hydra", "{2}{G}", "body", "mossborn", "Trample This creature enters with a +1/+1 counter on it. Landfall — Whenever a land you control enters, double the number of +1/+1 counters on this creature."]],
  ["Loyal Apprentice",["Creature — Human Artificer", "{1}{R}", "body", "loyal", "Haste Lieutenant — At the beginning of combat on your turn, if you control your commander, create a 1/1 colorless Thopter artifact creature token with flying. That token gains haste until end of turn."]],
  ["Rising of the Day",["Enchantment", "{2}{R}", "enchantment", "rising", "Creatures you control have haste. Legendary creatures you control get +1/+0."]],
  ["Xorn",["Creature — Elemental", "{2}{R}", "body", "xorn", "If you would create one or more Treasure tokens, instead create those tokens plus an additional Treasure token."]],
  ["Warleader's Call",["Enchantment", "{1}{R}{W}", "enchantment", "warCall", "Creatures you control get +1/+1. Whenever a creature you control enters, this enchantment deals 1 damage to each opponent."]],
  ["Thopter Spy Network",["Enchantment", "{2}{U}{U}", "enchantment", "network", "At the beginning of your upkeep, if you control an artifact, create a 1/1 colorless Thopter artifact creature token with flying. Whenever one or more artifact creatures you control deal combat damage to a player, draw a card."]],
  ["Old Gnawbone",["Legendary Creature — Dragon", "{5}{G}{G}", "body", "gnawbone", "Flying Whenever a creature you control deals combat damage to a player, create that many Treasure tokens."]],
  ["Taurean Mauler",["Creature — Shapeshifter", "{2}{R}", "body", "mauler", "Changeling Whenever an opponent casts a spell, you may put a +1/+1 counter on this creature."]],
  ["Stormcatch Mentor",["Creature — Otter Wizard", "{U}{R}", "body", "stormcatch", "Haste Prowess Instant and sorcery spells you cast cost {1} less to cast."]],
  ["Inexorable Tide",["Enchantment", "{3}{U}{U}", "enchantment", "tide", "Whenever you cast a spell, proliferate."]],
  ["Monologue Tax",["Enchantment", "{2}{W}", "enchantment", "taxTreasure", "Whenever an opponent casts their second spell each turn, you create a Treasure token."]],
  ["Steel Overseer",["Artifact Creature — Construct", "{2}", "body", "overseer", "{T}: Put a +1/+1 counter on each artifact creature you control."]],
]);

export function creatureCard(c:Card,full:string,body:boolean) {
  if(c.layout!=='normal') return;
  const row=cards.get(c.name);
  if(row && row[0]===c.type && row[1]===c.mana && row[4]===full.replace(/\s+/g,' ') &&
    (row[2]!=='body' || body || (row[3]==='mossborn' && c.power==='0' && c.toughness==='0'))) return {kind:row[2],entry:row[3]};
}
