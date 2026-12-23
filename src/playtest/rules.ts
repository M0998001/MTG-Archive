import { gearCard, combatKit, combatAura } from './gearCards.ts';
import { removalCard } from './removalCards.ts';
import { creatureCard } from './creatureCards.ts';
import { searchCard } from './searchCards.ts';
import { drawCard } from './drawCards.ts';
import { manaCard } from './manaCards.ts';
import { rankedLand } from './rankedLands.ts';
import { specialist, voidwalker } from './specialists.ts';
import { copyKind } from './copies.ts';
import { panharmonicon, panText, arena, arenaText, manufactor, manufacture, goldspan, dragonText } from './resources.ts';
import { summer, akroma, mother, plaza, squelcher, finale, protectionMask, pumpEffect } from './combatEffects.ts';
import { breaker, citadel, cyclingCost, divining, forge, jeska, mosswort, selection, sylvan } from './selection.ts';
import { ancient, chalice, connections, guide, rakdos } from './modalLands.ts';
import { flail, silence, solitude, timingBodies } from './timing.ts';
import { animist, attackPumps, bident, combatEnchantments, edric } from './combat.ts';
import { beacon, gemstone, removalLands, restoration, village, cave, dryad, fair, landAuras, minas, muse, treasureVault, utilityLands } from './landEffects.ts';
import { coffers, elder, filters, kami, nykthos, producers, sanctum, stronghold, tender } from './acceleration.ts';
import { escapes } from './evasion.ts';
import { throne, throneText, bowmasters, bowText, city, discovery, ghalta, halfling, nexus, patch, rhythm, tribalArtifacts, tribalLands } from './tribal.ts';
import { animateDead, animateText, ragavan, ragavanText, etali, etaliText, riseRealms, riseText, livingDeath, livingText } from './zones.ts';
import { braids, braidsText, konrad, konradText, closet, recommission, recoveryBodies, sevinne, takenuma, academy, bombardment, hall, intent, mapName, marauder, market, rotation, ruin, sanctuary, tax, tower, trader } from './zones.ts';
import { bond, drawBodies, henge, idol, psychosis, reservoir, sanitarium, frostfang, vito } from './draw.ts';
import { adeline, creation, expertise, ignition, mondrak, shift, field, stampede, tokenBodies, tokenEnchantments } from './tokens.ts';
import { artist, ashnod, bauble, medallions, opportunist, plunderer, prospector, seer, tripleMana, vampire } from './economy.ts';
import { pain, signets, tymna, kraum } from './staples.ts';
import { atraxa, fynn, loyalty } from './counters.ts';
import { oracle, maniac, consult, altar, approach, linden } from './finishes.ts';
import { bend, counterTaxes, deflect, lightning, pact, pierce, snap, snare, answersByName, shields } from './responses.ts';
import { ballista, eiganjo, fanatic, ozolith, selvala, simpleBenefit, skin, vitality } from './development.ts';
import { auras, fox, simpleAura } from './auras.ts';
import { balan, gear, simpleGear } from './equipment.ts';
import type { Card } from '../core/cards.ts';
import { basicMask, mask } from './mana.ts';

const named = new Map<string,string>();
function register(kind: string, names: string) {
  for (const name of names.split('|')) named.set(name,kind);
}
register('body',[oracle,maniac,linden,'Felidar Sovereign'].join('|'));
register('enchantment','Test of Endurance|Hardened Scales');
register('body','Conclave Mentor|Good-Fortune Unicorn|Pollenbright Druid');
register('consult',consult);
register('approach',approach);
register('altar',altar);
register('revitalize','Revitalize');
register('body',[balan,'Sram, Senior Edificer','Danitha Capashen, Paragon'].join('|'));
register('body',[fox,'Kor Spiritdancer','Mesa Enchantress','Verduran Enchantress','Satyr Enchanter'].join('|'));
register('enchantment',"Enchantress's Presence");
for(const name of auras.keys()) named.set(name,'aura');
for(const name of loyalty.keys()) named.set(name,'walker');
register('body',[atraxa,fynn,'Thrummingbird','Grateful Apparition','Bloated Contaminator','Evolution Sage',
  'Blightbelly Rat','Ichor Rats','Blighted Agent','Glistener Elf','Plague Stinger','Bilious Skulldweller'].join('|'));
register('poisonDraw','Prologue to Phyresis|Infectious Inquiry');
register('proliferate','Contentious Plan|Steady Progress');
register('fog','Fog|Darkness|Holy Day');
for(const name of gear.keys()) if(name!==animist && name!==flail) named.set(name,'equipment');
register('body','Isamaru, Hound of Konda|Yargle, Glutton of Urborg|Hare Apparent|Rat Colony|Relentless Rats|Persistent Petitioners|Talrand, Sky Summoner');
register('body','Lathril, Blade of the Elves|Elvish Archdruid|Elvish Mystic|Llanowar Elves|Fyndhorn Elves|Birds of Paradise|Priest of Titania|Elvish Visionary|Beast Whisperer|Imperious Perfect|Llanowar Tribe');
register('body','Krenko, Mob Boss|Krenko, Tin Street Kingpin|Goblin Chieftain|Goblin Warchief|Goblin Instigator');
register('body','Murmuring Mystic|Young Pyromancer|Guttersnipe|Soul Warden|Soul’s Attendant|Soul\'s Attendant|Essence Warden|Llanowar Visionary');
register('body','Alela, Artful Provocateur|Tatyova, Benthic Druid|Aesi, Tyrant of Gyre Strait|Toski, Bearer of Secrets');
register('body',"Gisa and Geralf|Tormod, the Desecrator|Gravecrawler|Stitcher's Supplier|Gravedigger|Eternal Witness|Archaeomancer|Mnemonic Wall");
register('body','Ayara, First of Locthwain|Blood Artist|Falkenrath Noble|Zulaport Cutthroat|Vindictive Vampire|Carrion Feeder|Doomed Dissenter|Nested Shambler');
register('sacDraw','Village Rites|Corrupted Conviction');
register('body','Death Baron|Diregraf Ghoul|Walking Corpse|Armored Skaab|Crow of Dark Tidings');
register('revive','Reanimate|Zombify|Resurrection|Breath of Life|False Defeat|Rise Again');
register('victimize','Victimize');
register('returnBody','Raise Dead|Disentomb');
register('regrow','Regrowth');
register('returnSpell','Call to Mind|Relearn');
register('tutor','Demonic Tutor|Diabolic Tutor|Grim Tutor');
register('topTutor','Vampiric Tutor|Worldly Tutor|Mystical Tutor|Enlightened Tutor');
register('bury','Entomb|Buried Alive');
register('graveExile','Tormod\'s Crypt');
register('land','Bojuka Bog');
register('rock','Arcane Signet');
register('ring','Sol Ring');
register('draw2','Divination|Counsel of the Soratami|Inspiration|Weave Fate');
register('blood',"Night's Whisper|Sign in Blood");
register('destroy',"Murder|Hero's Downfall");
register('exile','Swords to Plowshares');
register('path','Path to Exile');
register('wipe','Wrath of God|Damnation|Day of Judgment');
register('counter','Counterspell|Cancel');
register('noncreature','Negate');
register('creatureCounter','Essence Scatter|Remove Soul');
register('anthem','Glorious Anthem');
register('boost','Inspired Charge|Fortify|Overrun');
register('token','Raise the Alarm');
register('goblins',"Dragon Fodder|Krenko's Command|Hordeling Outburst|Goblin Rally");
register('elves',"Elvish Promenade|Elven Ambush");
register('duel','Doom Blade');
register('draw3','Concentrate');
register('ramp','Rampant Growth|Cultivate|Kodama\'s Reach|Explosive Vegetation');
register('burn','Lightning Bolt|Shock|Lightning Strike|Searing Spear|Incinerate');
register('bounce','Unsummon');
register('cantrip','Opt|Consider');
register('land','Command Tower|Wastes|Reliquary Tower|Ancient Tomb|Mana Confluence|City of Brass|Exotic Orchard');
register('rock',"Thought Vessel|Decanter of Endless Water|Fellwar Stone|Mind Stone|Commander's Sphere|Lotus Petal");
for(const name of signets.keys()) named.set(name,'rock');
for(const name of pain.keys()) named.set(name,name.startsWith('Talisman')?'rock':'land');
register('body','Solemn Simulacrum');
register('ritual','Dark Ritual');
register('land','Temple of the False God|Path of Ancestry');
register('typedRamp',"Farseek|Nature's Lore|Three Visits|Skyshroud Claim");
register('body',[tymna,kraum,'Sakura-Tribe Elder'].join('|'));
register('destroy',"Pongify|Rapid Hybridization|Beast Within|Generous Gift|Assassin's Trophy");
register('act','Blasphemous Act');
register('noncreature',"Swan Song|An Offer You Can't Refuse|Fierce Guardianship");
register('counter','Mana Drain|Arcane Denial');
register('body','Esper Sentinel');
register('enchantment','Mystic Remora');
register('rift','Cyclonic Rift');
register('warp','Chaos Warp');
register('blast','Vandalblast');
register('deluge','Toxic Deluge');
register('exile','Deadly Rollick');
register('enchantment','Rhystic Study|Smothering Tithe|Phyrexian Arena');

const utility=new Map([["Rogue's Passage",32],['Myriad Landscape',32],['Urborg, Tomb of Yawgmoth',4],
      ['Yavimaya, Cradle of Growth',16],['Boseiju, Who Endures',16],['Otawara, Soaring City',2]]);
const shocks = new Set('Blood Crypt|Breeding Pool|Godless Shrine|Hallowed Fountain|Overgrown Tomb|Sacred Foundry|Steam Vents|Stomping Ground|Temple Garden|Watery Grave'.split('|'));
const checks = new Set('Clifftop Retreat|Dragonskull Summit|Drowned Catacomb|Glacial Fortress|Hinterland Harbor|Isolated Chapel|Rootbound Crag|Sulfur Falls|Sunpetal Grove|Woodland Cemetery'.split('|'));
// The value is the set of basic land types that a fetch land can find.
const fetches = new Map<string,number>([
  ['Flooded Strand',3],['Polluted Delta',6],['Bloodstained Mire',12],['Wooded Foothills',24],['Windswept Heath',17],
  ['Marsh Flats',5],['Scalding Tarn',10],['Verdant Catacombs',20],['Arid Mesa',9],['Misty Rainforest',18],
]);
const fast = new Set('Blackcleave Cliffs|Botanical Sanctum|Concealed Courtyard|Copperline Gorge|Darkslick Shores|Inspiring Vantage|Razorverge Thicket|Seachrome Coast|Spirebluff Canal|Blooming Marsh'.split('|'));
const slow = new Set('Deserted Beach|Shipwreck Marsh|Haunted Ridge|Rockfall Vale|Overgrown Farmland|Shattered Sanctum|Stormcarved Coast|Deathcap Glade|Sundown Pass|Dreamroot Cascade'.split('|'));
const crowd = new Set('Sea of Clouds|Morphic Pool|Luxury Suite|Spire Garden|Bountiful Promenade|Vault of Champions|Training Center|Undergrowth Stadium|Spectator Seating|Rejuvenating Springs'.split('|'));
const gain = new Set('Blossoming Sands|Dismal Backwater|Scoured Barrens|Bloodfell Caves|Jungle Hollow|Rugged Highlands|Swiftwater Cliffs|Thornwood Falls|Tranquil Cove|Wind-Scarred Crag'.split('|'));
function landEntry(c: Card,raw: string) {
  if (c.name==='Bojuka Bog' || c.name==='Myriad Landscape') return 'tapped';
  if (['Prairie Stream','Smoldering Marsh','Sunken Hollow','Cinder Glade','Canopy Vista'].includes(c.name)) return 'battle';
  if (c.name==='Fabled Passage') return 'passage';
  if (c.name==='Path of Ancestry') return 'tapped';
  if (shocks.has(c.name)) return 'shock';
  if (checks.has(c.name)) return 'check';
  if (fast.has(c.name)) return 'fast';
  if (slow.has(c.name)) return 'slow';
  if (crowd.has(c.name)) return 'crowd';
  if (gain.has(c.name)) return 'gain';
  if (fetches.has(c.name)) return 'fetch';
  if (['Terramorphic Expanse','Evolving Wilds'].includes(c.name)) return 'basicFetch';
  return /enters (?:the battlefield )?tapped\./i.test(raw) ? 'tapped' : 'ready';
}
const words = /\b(infect|wither|toxic \d+|flying|reach|vigilance|trample|haste|lifelink|deathtouch|first strike|double strike|menace|defender|indestructible|hexproof)\b/g;
const activation = /^\{T\}: Add (.+?)\.$/;
const fixed = (s:string) => /^\{[WUBRGC]\}(?:,? (?:or )?\{[WUBRGC]\})*$/.test(s);
export function rules(c: Card) {
  const type = c.type, land = /\bLand\b/.test(type), creature = /\bCreature\b/.test(type);
  const full = c.text.replace(/\([^()]*\)/g,'').trim();
  const cycle=c.layout==='normal' && !land?cyclingCost(full):undefined;
  const raw=cycle?.text??full;
  const text = raw.toLowerCase();
  // Balan's double strike is conditional, even though both keywords occur in the rules text.
  const abilities = c.name==='Blighted Agent'?'infect|unblockable':c.name===balan?'first strike':c.name==='Danitha Capashen, Paragon'?'first strike|vigilance|lifelink': [...new Set(text.match(words) ?? [])].join('|');
  const subtypes = type.split(' — ')[1]?.split(' ') ?? [];
  const typed = basicMask(type);
  let entry = landEntry(c,raw);
  const rest = raw.replace(/^(?:This land|This artifact) enters (?:the battlefield )?tapped\.\s*/,'').trim();
  const tap = activation.exec(rest)?.[1] ?? '';
  const any = tap === 'one mana of any color';
  let colors = fetches.get(c.name) || c.produces || typed || (fixed(tap) ? mask(tap) : 0);
  if (['Elvish Archdruid','Llanowar Elves','Elvish Mystic','Fyndhorn Elves','Llanowar Tribe','Priest of Titania','Llanowar Visionary'].includes(c.name)) colors=16;
  if (any || c.name === 'Birds of Paradise') colors = 31;
  if (['Wastes','Temple of the False God','Ancient Tomb','Thought Vessel','Reliquary Tower','Mind Stone'].includes(c.name)) colors=32;
  if (['Decanter of Endless Water','Lotus Petal','City of Brass','Mana Confluence'].includes(c.name)) colors=31;
  if (pain.has(c.name)) colors=pain.get(c.name)!|32;
  if (signets.has(c.name)) colors=signets.get(c.name)!;
  let kind = named.get(c.name);
  if(c.layout==='normal' && land && !creature) {
    const lines=raw.replace(/\s+/g,' ');
    if(typed && /^This land enters tapped\. When this land enters, surveil 1\.$/.test(lines)) {
      kind='land'; entry='surveil'; colors=typed;
    }
    const temple=/^This land enters tapped\. When this land enters, scry 1\. \{T\}: Add (\{[WUBRG]\} or \{[WUBRG]\})\.$/.exec(lines);
    if(temple) { kind='land'; entry='scry'; colors=mask(temple[1]); }
    const cycling=/^This land enters tapped\. Cycling \{([23])\}$/.exec(lines);
    if(typed && cycling) { kind='land'; entry='cycle'+cycling[1]; colors=typed; }
    if(lines==='{T}: Add {C}. Basic landcycling {1}') { kind='land'; entry='basicCycle'; colors=32; }
    const reveal=/^As this land enters, you may reveal an? (Plains|Island|Swamp|Mountain|Forest) or (Plains|Island|Swamp|Mountain|Forest) card from your hand\. If you don't, this land enters tapped\. \{T\}: Add (\{[WUBRG]\} or \{[WUBRG]\})\.$/.exec(lines);
    if(reveal && basicMask(reveal[1]+' '+reveal[2])===mask(reveal[3])) {
      kind='land'; entry='reveal'; colors=mask(reveal[3]);
    }
    if((type==='Legendary Land' && [academy,hall,tower].includes(c.name)) ||
       (type==='Land' && [ruin,market].includes(c.name))) { kind='land'; colors=32; }
    if(type==='Land — Island' && c.name===sanctuary) { kind='land'; colors=2; entry='sanctuary'; }
    if((type==='Legendary Land' && c.name===city) || (type==='Land' && tribalLands.includes(c.name))) {
      kind='land'; colors=32;
    }
    if((type==="Land — Urza's Cave" && c.name===cave) || (type==='Land' && utilityLands.includes(c.name)) || (type==='Artifact Land' && c.name===treasureVault) ||
        (type==='Legendary Land' && c.name===fair)) { kind='land'; colors=32; }
    if((type==='Land' && (c.name===beacon || removalLands.has(c.name))) ||
        (type==='Legendary Land' && c.name===gemstone)) { kind='land'; colors=32; }
    if(type==='Land' && c.name===village) { kind='land'; colors=2; }
    if(type==='Legendary Land' && c.name===takenuma) { kind='land'; colors=4; }
    if(type==='Legendary Land' && c.name===minas) { kind='land'; colors=1; }
    if(type==='Land' && c.name===coffers) { kind='land'; colors=0; }
    if(type==='Land' && (filters.has(c.name) || c.name===stronghold)) { kind='land'; colors=32; }
    if(type==='Legendary Land' && c.name===nykthos) { kind='land'; colors=32; }
    if(type==='Legendary Land' && c.name===sanctum) { kind='land'; colors=1; }
    if(type==='Legendary Land' && c.name===sanitarium) { kind='land'; colors=32; }
    if(type==='Land') {
      if(c.name===field) { kind='land'; colors=32; entry='tapped'; }
      const bounce=/^This land enters tapped\. When this land enters, return a land you control to its owner's hand\. \{T\}: Add \{([WUBRG])\}\{([WUBRG])\}\.$/.exec(lines);
      const filter=/^\{1\}, \{T\}: Add \{([WUBRG])\}\{([WUBRG])\}\.$/.exec(lines);
      const pair=bounce??filter;
      if(pair && pair[1]!==pair[2]) {
        kind='land'; entry=bounce?'bounceLand':'filter'; colors=mask(pair[1]+pair[2]);
      }
      const tainted=/^\{T\}: Add \{C\}\. \{T\}: Add \{([WUBRG])\} or \{([WUBRG])\}\. Activate only if you control a Swamp\.$/.exec(lines);
      if(tainted) { kind='land'; entry='tainted'; colors=32|mask(tainted[1]+tainted[2]); }
      const verge=/^\{T\}: Add \{([WUBRG])\}\. \{T\}: Add \{([WUBRG])\}\. Activate only if you control (?:a|an) (Plains|Island|Swamp|Mountain|Forest) or (?:a|an) (Plains|Island|Swamp|Mountain|Forest)\.$/.exec(lines);
      if(verge && basicMask(verge[3]+' '+verge[4])===mask(verge[1]+verge[2])) {
        kind='land'; entry='verge'+mask(verge[1]); colors=mask(verge[1]+verge[2]);
      }
      if(c.name==='Spire of Industry') { kind='land'; colors=63; entry='industry'; }
      if(c.name==='Reflecting Pool') { kind='land'; colors=0; entry='reflect'; }
      if(c.name==='Prismatic Vista') { kind='land'; colors=31; entry='vista'; }
    }
    if(type==='Legendary Land' && c.name==="Gaea's Cradle") { kind='land'; colors=16; entry='cradle'; }
    if(type==='Land — Desert' && c.name==='Scavenger Grounds') { kind='land'; colors=32; }
    const color=utility.get(c.name);
    if(color) { colors=color; kind='land'; }
  }
  if (land && c.layout === 'normal' && !creature && !/Artifact|Enchantment/.test(type)) {
    if (!["ready","tapped"].includes(entry) || (colors && ((!rest && typed) || fixed(tap) || any))) kind = 'land';
  }
  if(land && c.layout==='normal' && !creature && type.includes('Artifact')) {
    const mana=activation.exec(rest.replace(/^Indestructible\s*/,'').trim())?.[1]??'';
    if(fixed(mana)) { kind='land'; colors=mask(mana); }
  }
  // Only consume entire supported rules texts. A keyword followed by an unrelated ability must still show a gap.
  const normal = c.layout === 'normal' && /^(?:\{(?:[0-9]+|[WUBRGC]|[WUBRG]\/[WUBRG])\})+$/.test(c.mana);
  if(c.layout==='normal' && type==='Land' && c.name==='War Room') { kind='land'; colors=32; }
  if(c.layout==='normal' && c.name==='Exsanguinate' && type==='Sorcery' && c.mana==='{X}{B}{B}') kind='exsanguinate';
  if(normal && type==='Enchantment' && [tax,bombardment].includes(c.name)) kind='enchantment';
  if(normal && type==='Artifact' && (tribalArtifacts.includes(c.name) || c.name===nexus)) kind='engine';
  if(normal && type==='Artifact' && c.name===patch) { kind='rock'; colors=31; }
  if(normal && type==='Artifact' && c.name===chalice) { kind='rock'; colors=32; }
  if(normal && type==='Enchantment' && c.name===connections) kind='enchantment';
  if(normal && type==='Instant' && c.name===rakdos) kind='rakdos';
  if(normal && type==='Instant' && c.name===silence) kind='silence';
  if(normal && type==='Enchantment' && c.name===solitude) kind='enchantment';
  if(normal && type==='Artifact — Equipment' && c.name===flail) kind='equipment';
  if(normal && type==='Enchantment' && combatEnchantments.includes(c.name)) kind='enchantment';
  if(normal && type==='Legendary Enchantment Artifact' && c.name===bident) kind='engine';
  if(normal && type==='Legendary Artifact — Equipment' && c.name===animist) kind='equipment';
  if(normal && type==='Sorcery' && [sevinne,recommission].includes(c.name)) kind='restorePermanent';
  if(normal && type==='Artifact' && c.name===closet) kind='engine';
  if(normal && type==='Artifact' && c.name==='Crawlspace') kind='engine';
  if(normal && type==='Enchantment' && ['Ghostly Prison','Propaganda','Sphere of Safety','Collective Restraint',
    'Blood Reckoning','Hissing Miasma','Revenge of Ravens',rhythm,discovery].includes(c.name)) kind='enchantment';
  if(normal && type==='Artifact' && c.name===mapName) kind='engine';
  if(normal && type==='Sorcery' && [intent,'Gamble','Fabricate'].includes(c.name)) kind='tutor';
  if(normal && type==='Instant' && [rotation,'Harrow',restoration].includes(c.name)) kind='landSearch';
  if(normal && type==='Enchantment' && c.name===bond) kind='enchantment';
  if(normal && type==='Legendary Artifact' && c.name===henge) { kind='rock'; colors=16; }
  if(normal && type==='Artifact' && [idol,reservoir].includes(c.name)) kind='engine';
  if(normal && type==='Artifact') {
    if(c.name==='Chrome Mox' || c.name==='Mox Diamond') { kind='rock'; colors=c.name==='Mox Diamond'?31:0; }
    if(medallions.has(c.name) || c.name===ashnod || c.name===bauble) kind='engine';
    if(tripleMana.has(c.name) || c.name==='Hedron Archive' || c.name==='Worn Powerstone') {
      kind='rock'; colors=c.name==='Gilded Lotus'?31:32;
      if(c.name==='Worn Powerstone') entry='tapped';
    }
    if(raw!==rest && (fixed(tap) || any)) { kind='rock'; entry='tapped'; }
  }
  if(normal && type==='Legendary Artifact' && ['Mox Amber','Mox Opal'].includes(c.name)) {
    kind='rock'; colors=0;
  }
  if(normal && type==='Enchantment' && ['Guardian Project','Impact Tremors'].includes(c.name)) kind='enchantment';
  if(normal && (type==='Instant' || type==='Sorcery') && ['Cabal Ritual','Culling the Weak','Seething Song','Mana Geyser','Rite of Flame'].includes(c.name)) kind='ritual';
  if(normal && type==='Artifact' && c.name==='Chromatic Lantern') { kind='rock'; colors=31; }
  if(normal && type==='Enchantment' && c.name==="Garruk's Uprising") kind='enchantment';
  if(normal && type==='Enchantment' && tokenEnchantments.includes(c.name)) kind='enchantment';
  if(normal && type==='Sorcery' && c.name===stampede) kind='boost';
  if(normal && type==='Sorcery' && c.name==='Shamanic Revelation') kind='revelation';
  if(normal && type==='Enchantment — Aura' && landAuras.includes(c.name)) { kind='landAura'; colors=0; }
  if(normal && type==='Enchantment' && c.name==='Exploration') kind='enchantment';
  if(normal && type==='Sorcery' && c.name==='Explore') kind='explore';
  if(normal && type==='Instant' && c.name==='Growth Spiral') kind='spiral';
  if(normal && type==='Instant') {
    if(answersByName.has(c.name) && !['Damn','Reclamation Sage'].includes(c.name)) kind='answer';
    if(c.name==='Return of the Wildspeaker') kind='wildspeaker';
    if(c.name==='Inspiring Call') kind='call';
    if(shields.has(c.name) && c.name!=='Inspiring Call') kind='guard';
    if(escapes.has(c.name)) kind='escape';
    if(c.name==='Aetherize') kind='aetherize';
    if(c.name==='Force of Will' || c.name===pact || c.name===snare || counterTaxes.has(c.name))
      kind=c.name===pierce?'noncreature':'counter';
    if(c.name===snap) kind='bounce';
    if(c.name==='Force of Negation' || c.name==="Dovin's Veto") kind='noncreature';
  }
  if(c.layout==='normal' && type==='Instant' && c.name==='Mental Misstep' && c.mana==='{U/P}') kind='misstep';
  if(normal && type==='Sorcery' && c.name==='Damn') kind='damn';
  if(normal && type==='Sorcery' && ['Austere Command','Farewell'].includes(c.name)) kind='sweep';
  if(normal && type==='Sorcery' && c.name==='Supreme Verdict') kind='wipe';
  if(normal && type==='Sorcery' && c.name==='Feed the Swarm') kind='feed';
  if(normal && type==='Instant' && [deflect,bend].includes(c.name)) kind='swat';
  if(normal && type==='Instant — Lesson' && c.name===lightning) kind='swat';
  if(normal && type==='Legendary Artifact' && c.name==='The One Ring') kind='oneRing';
  const body = normal && creature && /^\d+$/.test(c.power ?? '') && /^[1-9]\d*$/.test(c.toughness ?? '') && !land;
  const stripped=text.replace(c.name.toLowerCase(),'this creature').replace(words,'').replace(/^[,\s.]+/,'');
  const drawOnEntry=body && /^when this creature enters(?: the battlefield)?, draw a card\.$/.test(stripped);
  if (body && (drawOnEntry || !text.replace(words,'').replace(/[,\s.]/g,'') || ((any || fixed(tap)) && raw === rest))) kind = 'body';
  if(normal && creature && type.includes('Artifact') && c.name===psychosis && c.power==='*' && c.toughness==='*') {
    kind='body'; colors=0;
  }
  if(body && ((c.name==='Windborn Muse' && type==='Creature — Spirit') ||
      (c.name==='Baird, Steward of Argive' && type==='Legendary Creature — Human Soldier') ||
      (c.name==='Silent Arbiter' && type==='Artifact Creature — Construct'))) kind='body';
  if(producers.includes(c.name) && (body || (normal && creature && !land && c.name===elder &&
      c.power==='0' && c.toughness==='0'))) {
    kind='body';
    colors=[kami,tender,elder].includes(c.name)?31:16;
  }
  if(body && ((c.name===dryad && type==='Enchantment Creature — Nymph Dryad') ||
      (c.name===muse && type==='Creature — Spirit'))) { kind='body'; colors=0; }
  if(body && [ancient,guide,...recoveryBodies,...timingBodies,edric,...attackPumps,ghalta,halfling,marauder,trader,'Anger',...drawBodies,...tokenBodies,'Azusa, Lost but Seeking','Rampaging Baloths','Reclamation Sage',artist,opportunist,plunderer,prospector,seer,vampire,'Tireless Provisioner','Lotus Cobra',
    'Archmage Emeritus','Etherium Sculptor','Foundry Inspector','Ornithopter of Paradise'].includes(c.name)) {
    kind='body';
    // Triggered and sacrifice mana are not ordinary tap abilities.
    colors=c.name===halfling?32:c.name==='Ornithopter of Paradise'?31:0;
  }
  if (normal && type === 'Artifact' && raw === rest && (fixed(tap) || any)) kind = 'rock';
  if (normal && /^(Instant|Sorcery)$/.test(type)) {
    if (text === 'return target creature card from your graveyard to your hand.') kind = 'returnBody';
    if (text === 'return target creature card from your graveyard to the battlefield.') kind = 'revive';
    if (text === 'return target card from your graveyard to your hand.') kind = 'regrow';
    if (text === 'return target instant or sorcery card from your graveyard to your hand.') kind = 'returnSpell';
    if (text === 'search your library for a card, put that card into your hand, then shuffle.') kind = 'tutor';
    const normalized=text.replace(/\s+/g,' ');
    if(type==='Instant' && normalized==='draw three cards, then put two cards from your hand on top of your library in any order.') kind='brainstorm';
    if(type==='Instant' && normalized==='draw two cards, then discard two cards. untap up to three lands.') kind='frantic';
    if(type==='Sorcery' && normalized==='draw two cards, then discard two cards. flashback {2}{r}') kind='looting';
    if(normalized==='look at the top three cards of your library, then put them back in any order. you may shuffle. draw a card.') kind='ponder';
    if(normalized==='scry 2, then draw a card.') kind='preordain';
    if(normalized==='each player discards their hand, then draws seven cards.') kind='wheel';
    if(normalized==='each player discards their hand, then draws cards equal to the greatest number of cards a player discarded this way.') kind='windfall';
    if(normalized==='as an additional cost to cast this spell, discard a card. draw two cards.') kind='discardDraw';
    if(normalized==='as an additional cost to cast this spell, discard a card. draw two cards and create two treasure tokens.') kind='score';
    if(normalized==='as an additional cost to cast this spell, sacrifice an artifact or creature. draw two cards and create a treasure token.') kind='dispute';
    if(normalized==='as an additional cost to cast this spell, sacrifice an artifact or discard a card. draw two cards.') kind='demand';
    if (text === 'draw two cards.') kind = 'draw2';
    if (text === 'draw three cards.') kind = 'draw3';
    if (text === 'destroy target artifact or enchantment.' || text === 'destroy target enchantment or artifact.') kind = 'disenchant';
    if (text === 'destroy target enchantment.') kind = 'eraseEnchantment';
    if (text === 'prevent all combat damage that would be dealt this turn.' && type==='Instant') kind='fog';
    if (text === 'destroy target artifact.') kind = 'shatter';
    if (text === 'destroy target creature.') kind = 'destroy';
    if (text === 'destroy all creatures.') kind = 'wipe';
    if (text === 'counter target spell.') kind = 'counter';
    if (text === 'counter target noncreature spell.') kind = 'noncreature';
    if (text === 'counter target creature spell.') kind = 'creatureCounter';
    if (/^return target creature to its owner['’]s hand\.$/.test(text)) kind = 'bounce';
  }
  if(normal && type==='Instant' && c.name===shift) kind='exile';
  if(normal && type==='Sorcery' && c.name===expertise) kind='expertise';
  if(normal && type==='Sorcery' && c.name===ignition) kind='ignition';
  if((body && c.name===mondrak) || (normal && creature && c.name===adeline)) {
    kind='body'; colors=0;
  }
  if(body && [fanatic,selvala,vitality].includes(c.name)) {
    kind='body'; colors=c.name===fanatic?16:c.name===selvala?31:0;
  }
  if(normal && type==='Artifact' && c.name===skin) { kind='rock'; colors=31; }
  if(normal && type==='Legendary Artifact' && c.name===ozolith) kind='engine';
  if(c.layout==='normal' && type==='Legendary Land' && c.name===eiganjo) { kind='land'; colors=1; }
  if(c.layout==='normal' && creature && c.name===ballista && c.mana==='{X}{X}') { kind='body'; colors=0; }
  if(normal && type==='Sorcery' && c.name===jeska) kind='jeska';
  if(normal && type==='Enchantment' && c.name===sylvan) kind='enchantment';
  if(normal && (type==='Artifact' || type==='Legendary Artifact') && [divining,forge,citadel].includes(c.name)) kind='engine';
  if(body && c.name===breaker) { kind='body'; colors=0; }
  if(c.layout==='normal' && type==='Land' && c.name===mosswort) { kind='land'; colors=16; entry='tapped'; }
  if(normal && type==='Instant' && c.name===summer) kind='summer';
  if(normal && type==='Instant' && c.name===akroma) kind='akroma';
  if(normal && type==='Instant' && /^target creature(?: you control)? gains protection from the color of your choice until end of turn\.(?:\s+(?:scry 1|draw a card)\.)?$/.test(text)) kind='colorGuard';
  if(c.layout==='normal' && type==='Sorcery' && c.name===finale && c.mana==='{X}{G}{G}') kind='finale';
  if(c.layout==='normal' && type==='Land' && c.name===plaza) { kind='land'; colors=32; }
  if(body && [mother,squelcher].includes(c.name)) { kind='body'; colors=0; }
  if(normal && type==='Artifact' && c.name===panharmonicon && raw===panText) kind='engine';
  if(body && type==='Artifact Creature — Assembly-Worker' && c.name===manufactor && raw===manufacture) { kind='body'; colors=0; }
  if(body && type==='Creature — Dragon' && c.name===goldspan &&
    raw.replaceAll(goldspan,'this creature').replace('Sacrifice this token','Sacrifice this artifact')===dragonText) { kind='body'; colors=0; }
  if(c.layout==='normal' && type==='Land' && c.name===arena &&
    raw.replace(arena+' enters','This land enters').replace('Exert '+arena,'Exert this land').replace('If that mana','If any of that mana')===arenaText) {
    kind='land'; colors=8; entry='check';
  }
  const oracleLine=raw.replace(/\s+/g,' ');
  if(body && ((c.name===throne && type==='Artifact Creature — Golem' && oracleLine===throneText.replaceAll('\n',' ')) ||
    (c.name===bowmasters && type==='Creature — Orc Archer' && oracleLine===bowText.replaceAll('\n',' ')))) {
    kind='body'; colors=0;
  }
  if(body && ((c.name===braids && type==='Legendary Creature — Nightmare' && oracleLine===braidsText) ||
    (c.name===konrad && type==='Legendary Creature — Human Knight' && oracleLine===konradText.replace('\n',' ')))) {
    kind='body'; colors=0;
  }
  if(body && ((c.name===ragavan && type==='Legendary Creature — Monkey Pirate' && raw===ragavanText) ||
    (c.name===etali && type==='Legendary Creature — Elder Dinosaur' && raw===etaliText))) {
    kind='body'; colors=0;
  }
  if(normal && type==='Sorcery' && ((c.name===riseRealms && raw===riseText) ||
    (c.name===livingDeath && raw===livingText))) kind='massReturn';
  const gearRule=gearCard(c,full,body);
  if(gearRule) { ({kind,entry}=gearRule); colors=0; }
  const removalRule=removalCard(c,full,body);
  if(removalRule) { ({kind,entry}=removalRule); colors=0; }
  const creatureRule=creatureCard(c,full,body);
  if(creatureRule) { ({kind,entry}=creatureRule); colors=0; }
  const searchRule=searchCard(c,full,body);
  if(searchRule) { ({kind,entry}=searchRule); colors=0; }
  const drawRule=drawCard(c,full,body);
  if(drawRule) { ({kind,entry}=drawRule); colors=0; }
  const manaRule=manaCard(c,full,body);
  if(manaRule) ({kind,entry,colors}=manaRule);
  const utilityLand=rankedLand(c,full);
  if(utilityLand) {
    kind='land';
    ({entry,colors}=utilityLand);
  }
  const special=specialist(c,raw);
  if(special) {
    kind=special;
    colors=special==='land'?32:0;
  }
  const copy=copyKind(c,raw);
  if(copy) {
    kind=copy;
    colors=copy==='land'?16:copy==='rock'?8:0;
    if(copy==='land') entry='check';
  }
  const immune=body && !kind?protectionMask(text):0;
  if(immune) kind='body';
  const pump=normal && !kind && (type==='Instant' || type==='Sorcery')?pumpEffect(text):undefined;
  if(pump) kind='pump';
  const select=normal && !kind?selection(body?stripped:text,body,type):undefined;
  if(select) {
    kind=body?'body':type==='Artifact'?'engine':type==='Enchantment'?'enchantment':'select';
    colors=0;
  }
  const aura=gearRule?combatAura(entry):normal && !kind && type==='Enchantment — Aura'?
    c.name===animateDead && raw===animateText?{power:-1,toughness:0,keywords:[],draw:false}:simpleAura(raw):undefined;
  if(aura) kind='aura';
  const benefit=normal && !kind?simpleBenefit(body?stripped:text,body,type):undefined;
  if(benefit) {
    kind=body?'body':type==='Artifact'?'engine':type==='Enchantment'?'enchantment':'benefit';
    colors=0;
  }
  const creates=normal && !kind?creation(raw,body,/^(Instant|Sorcery)$/.test(type),type==='Enchantment'):undefined;
  if(creates) { kind=body?'body':type==='Enchantment'?'enchantment':'create'; colors=0; }
  const kit=gearRule?combatKit(entry):normal && !kind && type==='Artifact — Equipment'?simpleGear(raw):undefined;
  if(kit) kind='equipment';
  // These abilities are granted to a group, not printed keywords of the source.
  const keywords=entry==='bridge'?'defender':entry==='protector'?'':entry==='outcast'?'changeling|unblockable':entry==='mauler'?'changeling':entry==='westTree'?'reach':special && c.name===voidwalker?'shadow':creates?creates.keywords:c.name===mondrak?'':c.name===vito || c.name===frostfang?'':abilities;
  const guardDraw=kind==='colorGuard' && text.endsWith('draw a card.');
  const guardScry=kind==='colorGuard' && text.endsWith('scry 1.');
  return { pump, immune, guardDraw, guardScry, cycle, select, aura, benefit, creates, kit, drawOnEntry, kind, colors, typed, entry, abilities:keywords, subtypes };
}
