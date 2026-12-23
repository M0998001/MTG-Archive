import type { Card } from '../core/cards.ts';

const cards=new Map<string,[type:string,mana:string,kind:string,entry:string,text:string]>([
  ["Mortify",["Instant", "{1}{W}{B}", "answer", "mortify", "Destroy target creature or enchantment."]],
  ["Snuff Out",["Instant", "{3}{B}", "answer", "snuff", "If you control a Swamp, you may pay 4 life rather than pay this spell's mana cost. Destroy target nonblack creature. It can't be regenerated."]],
  ["Plaguecrafter",["Creature — Human Shaman", "{2}{B}", "body", "plague", "When this creature enters, each player sacrifices a creature or planeswalker of their choice. Each player who can't discards a card."]],
  ["Ruinous Ultimatum",["Sorcery", "{R}{R}{W}{W}{W}{B}{B}", "ultimatum", "ultimatum", "Destroy all nonland permanents your opponents control."]],
  ["Kindred Dominance",["Sorcery", "{5}{B}{B}", "wipe", "dominance", "Choose a creature type. Destroy all creatures that aren't of the chosen type."]],
  ["Chain Reaction",["Sorcery", "{2}{R}{R}", "chain", "chain", "Chain Reaction deals X damage to each creature, where X is the number of creatures on the battlefield."]],
  ["Void Rend",["Instant", "{W}{U}{B}", "answer", "voidRend", "This spell can't be countered. Destroy target nonland permanent."]],
  ["Vanquish the Horde",["Sorcery", "{6}{W}{W}", "wipe", "horde", "This spell costs {1} less to cast for each creature on the battlefield. Destroy all creatures."]],
  ["Abrupt Decay",["Instant", "{B}{G}", "answer", "decay", "This spell can't be countered. Destroy target nonland permanent with mana value 3 or less."]],
  ["Fleshbag Marauder",["Creature — Zombie Warrior", "{2}{B}", "body", "fleshbag", "When this creature enters, each player sacrifices a creature of their choice."]],
  ["Bitter Triumph",["Instant", "{1}{B}", "answer", "triumph", "As an additional cost to cast this spell, discard a card or pay 3 life. Destroy target creature or planeswalker."]],
  ["Meteor Golem",["Artifact Creature — Golem", "{7}", "body", "meteor", "When this creature enters, destroy target nonland permanent an opponent controls."]],
  ["Dismember",["Instant", "{1}{B/P}{B/P}", "answer", "dismember", "Target creature gets -5/-5 until end of turn."]],
  ["Tragic Slip",["Instant", "{B}", "answer", "slip", "Target creature gets -1/-1 until end of turn. Morbid — That creature gets -13/-13 until end of turn instead if a creature died this turn."]],
  ["Resculpt",["Instant", "{1}{U}", "answer", "resculpt", "Exile target artifact or creature. Its controller creates a 4/4 blue and red Elemental creature token."]],
  ["Dispel",["Instant", "{U}", "counter", "dispel", "Counter target instant spell."]],
  ["Defile",["Instant", "{B}", "answer", "defile", "Target creature gets -1/-1 until end of turn for each Swamp you control."]],
  ["Fumigate",["Sorcery", "{3}{W}{W}", "wipe", "fumigate", "Destroy all creatures. You gain 1 life for each creature destroyed this way."]],
  ["Selfless Spirit",["Creature — Spirit Cleric", "{1}{W}", "body", "selfless", "Flying Sacrifice this creature: Creatures you control gain indestructible until end of turn."]],
]);

export function removalCard(c:Card,full:string,body:boolean) {
  if(c.layout!=='normal') return;
  const row=cards.get(c.name);
  if(row && row[0]===c.type && row[1]===c.mana && row[4]===full.replace(/\s+/g,' ') &&
    (row[2]!=='body' || body)) return {kind:row[2],entry:row[3]};
}
