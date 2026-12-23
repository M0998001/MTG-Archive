import { mask } from './mana.ts';
import type { Card } from '../core/cards.ts';

// Only the verified line grants these mana abilities. This keeps cards with
// additional costs or restrictions on the simplified path.
const cards=new Map<string,[type:string,mana:string,kind:string,entry:string,colors:number,text:string]>([
  ["Relic of Legends",["Artifact", "{3}", "rock", "relicMana", 31, "{T}: Add one mana of any color. Tap an untapped legendary creature you control: Add one mana of any color."]],
  ["Ignoble Hierarch",["Creature — Goblin Shaman", "{G}", "body", "exalted", 28, "Exalted {T}: Add {B}, {R}, or {G}."]],
  ["Burnished Hart",["Artifact Creature — Elk", "{3}", "body", "hart", 0, "{3}, Sacrifice this creature: Search your library for up to two basic land cards, put them onto the battlefield tapped, then shuffle."]],
  ["Springleaf Drum",["Artifact", "{1}", "rock", "drum", 31, "{T}, Tap an untapped creature you control: Add one mana of any color."]],
  ["Cryptolith Rite",["Enchantment", "{1}{G}", "enchantment", "riteMana", 0, "Creatures you control have \"{T}: Add one mana of any color.\""]],
  ["Incubation Druid",["Creature — Elf Druid", "{1}{G}", "body", "incubation", 31, "{T}: Add one mana of any type that a land you control could produce. If this creature has a +1/+1 counter on it, add three mana of that type instead. {3}{G}{G}: Adapt 3."]],
  ["Pyretic Ritual",["Instant", "{1}{R}", "ritual", "pyretic", 0, "Add {R}{R}{R}."]],
  ["Midnight Clock",["Artifact", "{2}{U}", "rock", "hourClock", 2, "{T}: Add {U}. {2}{U}: Put an hour counter on this artifact. At the beginning of each upkeep, put an hour counter on this artifact. When the twelfth hour counter is put on this artifact, shuffle your hand and graveyard into your library, then draw seven cards. Exile this artifact."]],
  ["Black Market",["Enchantment", "{3}{B}{B}", "enchantment", "blackMarket", 0, "Whenever a creature dies, put a charge counter on this enchantment. At the beginning of your first main phase, add {B} for each charge counter on this enchantment."]],
  ["Sanctum Weaver",["Enchantment Creature — Dryad", "{1}{G}", "body", "weaver", 31, "{T}: Add X mana of any one color, where X is the number of enchantments you control."]],
  ["Seize the Spoils",["Sorcery", "{2}{R}", "score", "spoils", 0, "As an additional cost to cast this spell, discard a card. Draw two cards and create a Treasure token."]],
  ["Palladium Myr",["Artifact Creature — Myr", "{3}", "body", "palladium", 32, "{T}: Add {C}{C}."]],
  ["Elvish Spirit Guide",["Creature — Elf Spirit", "{2}{G}", "body", "elfGuide", 0, "Exile this card from your hand: Add {G}."]],
  ["Elves of Deep Shadow",["Creature — Elf Druid", "{G}", "body", "deepShadow", 4, "{T}: Add {B}. This creature deals 1 damage to you."]],
  ["Noble Hierarch",["Creature — Human Druid", "{G}", "body", "exalted", 19, "Exalted {T}: Add {G}, {W}, or {U}."]],
  ["Springbloom Druid",["Creature — Elf Druid", "{2}{G}", "body", "springbloom", 0, "When this creature enters, you may sacrifice a land. If you do, search your library for up to two basic land cards, put them onto the battlefield tapped, then shuffle."]],
  ["Gilded Goose",["Creature — Bird", "{G}", "body", "goose", 31, "Flying When this creature enters, create a Food token. {1}{G}, {T}: Create a Food token. {T}, Sacrifice a Food: Add one mana of any color."]],
  ["Gyre Sage",["Creature — Elf Druid", "{1}{G}", "body", "gyre", 16, "Evolve {T}: Add {G} for each +1/+1 counter on this creature."]],
  ["Shared Roots",["Sorcery — Lesson", "{1}{G}", "ramp", "roots", 0, "Search your library for a basic land card, put it onto the battlefield tapped, then shuffle."]],
  ["Kodama of the West Tree",["Legendary Creature — Spirit", "{2}{G}", "body", "westTree", 0, "Reach Modified creatures you control have trample. Whenever a modified creature you control deals combat damage to a player, search your library for a basic land card, put it onto the battlefield tapped, then shuffle."]],
  ["Rishkar, Peema Renegade",["Legendary Creature — Elf Druid", "{2}{G}", "body", "rishkar", 0, "When Rishkar enters, put a +1/+1 counter on each of up to two target creatures. Each creature you control with a counter on it has \"{T}: Add {G}.\""]],
  ["Strike It Rich",["Sorcery", "{R}", "rich", "rich", 0, "Create a Treasure token. Flashback {2}{R}"]],
  ["Devoted Druid",["Creature — Elf Druid", "{1}{G}", "body", "devoted", 16, "{T}: Add {G}. Put a -1/-1 counter on this creature: Untap this creature."]],
]);

export function manaCard(c:Card,raw:string,body:boolean) {
  if(c.layout!=='normal') return;
  const line=cards.get(c.name);
  if(line && line[0]===c.type && line[1]===c.mana && line[5]===raw.replace(/\s+/g,' ') &&
    (line[2]!=='body' || body)) return {kind:line[2],entry:line[3],colors:line[4]};
  if(!body || line) return;
  // A sequence of identical mana symbols is one tap. Commas and "or"
  // instead describe a choice. A cost or restriction must match in full.
  const parts=raw.split(/\s*\{T\}: Add /);
  if(parts.length!==2) return;
  const keywords=parts[0].toLowerCase().split(/[,\s]+/).filter(Boolean);
  if(keywords.some(k=>!['flying','reach','haste','vigilance','defender','lifelink','deathtouch','infect','trample','menace'].includes(k))) return;
  const output=parts[1];
  if(/^(\{[WUBRGC]\})\1{1,2}\.$/.test(output))
    return {kind:'body',entry:output.length===7?'doubleMana':'tripleMana',colors:mask(output)};
  if(output==='one mana of any color.') return {kind:'body',entry:'ready',colors:31};
  if(/^\{[WUBRGC]\}(?:,? (?:or )?\{[WUBRGC]\})*\.$/.test(output))
    return {kind:'body',entry:'ready',colors:mask(output)};
}
