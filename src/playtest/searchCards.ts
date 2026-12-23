import type { Card } from '../core/cards.ts';

const cards=new Map<string,[type:string,mana:string,kind:string,entry:string,text:string]>([
  ["Unwinding Clock",["Artifact", "{4}", "engine", "unwinding", "Untap all artifacts you control during each other player's untap step."]],
  ["Ramunap Excavator",["Creature — Snake Cleric", "{2}{G}", "body", "excavator", "You may play lands from your graveyard."]],
  ["Imperial Seal",["Sorcery", "{B}", "topTutor", "seal", "Search your library for a card, then shuffle and put that card on top. You lose 2 life."]],
  ["Icetill Explorer",["Creature — Insect Scout", "{2}{G}{G}", "body", "icetill", "You may play an additional land on each of your turns. You may play lands from your graveyard. Landfall — Whenever a land you control enters, mill a card."]],
  ["Goblin Anarchomancer",["Creature — Goblin Shaman", "{R}{G}", "body", "anarchomancer", "Each spell you cast that's red or green costs {1} less to cast."]],
  ["Crucible of Worlds",["Artifact", "{3}", "engine", "crucible", "You may play lands from your graveyard."]],
  ["Aftermath Analyst",["Creature — Elf Detective", "{1}{G}", "body", "analyst", "When this creature enters, mill three cards. {3}{G}, Sacrifice this creature: Return all land cards from your graveyard to the battlefield tapped."]],
  ["Open the Armory",["Sorcery", "{1}{W}", "tutor", "armory", "Search your library for an Aura or Equipment card, reveal it, put it into your hand, then shuffle."]],
  ["Knight of the White Orchid",["Creature — Human Knight", "{W}{W}", "body", "orchid", "First strike When this creature enters, if an opponent controls more lands than you, you may search your library for a Plains card, put it onto the battlefield, then shuffle."]],
  ["Wood Elves",["Creature — Elf Scout", "{2}{G}", "body", "woodElves", "When this creature enters, search your library for a Forest card, put that card onto the battlefield, then shuffle."]],
  ["Dramatic Reversal",["Instant", "{1}{U}", "reversal", "reversal", "Untap all nonland permanents you control."]],
  ["Goblin Electromancer",["Creature — Goblin Wizard", "{U}{R}", "body", "electromancer", "Instant and sorcery spells you cast cost {1} less to cast."]],
  ["Imperial Recruiter",["Creature — Human Advisor", "{2}{R}", "body", "recruiter", "When this creature enters, search your library for a creature card with power 2 or less, reveal it, put it into your hand, then shuffle."]],
  ["Idyllic Tutor",["Sorcery", "{2}{W}", "tutor", "idyllic", "Search your library for an enchantment card, reveal it, put it into your hand, then shuffle."]],
  ["Eladamri's Call",["Instant", "{G}{W}", "tutor", "call", "Search your library for a creature card, reveal that card, put it into your hand, then shuffle."]],
  ["Splendid Reclamation",["Sorcery", "{3}{G}", "reclaimLands", "reclaimLands", "Return all land cards from your graveyard to the battlefield tapped."]],
  ["Peregrine Drake",["Creature — Drake", "{4}{U}", "body", "drake", "Flying When this creature enters, untap up to five lands."]],
  ["Solve the Equation",["Sorcery", "{2}{U}", "tutor", "equation", "Search your library for an instant or sorcery card, reveal it, put it into your hand, then shuffle."]],
  ["Wilderness Reclamation",["Enchantment", "{3}{G}", "enchantment", "wilderness", "At the beginning of your end step, untap all lands you control."]],
  ["Burgeoning",["Enchantment", "{G}", "enchantment", "burgeoning", "Whenever an opponent plays a land, you may put a land card from your hand onto the battlefield."]],
]);

export function searchCard(c:Card,full:string,body:boolean) {
  if(c.layout!=='normal') return;
  const row=cards.get(c.name);
  if(row && row[0]===c.type && row[1]===c.mana && row[4]===full.replace(/\s+/g,' ') &&
    (row[2]!=='body' || body)) return {kind:row[2],entry:row[3]};
}
