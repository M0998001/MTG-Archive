import { saga, breach, voidwalker, malfunction, horror } from './specialists.ts';
import { asCopy, cloneCard, delirium, mimic, mirror, spark, woodland } from './copies.ts';
import { arena, goldspan, manufactor, resource, panharmonicon } from './resources.ts';
import { summer, akroma, finale, mother, plate, plaza, squelcher } from './combatEffects.ts';
import { abolisher, dosan, dromoka, flail, herald, kutzil, myrel, silence, solitude, turnGuards, voice } from './timing.ts';
import { animist, attackPumps, bident, edric, intelligence, piracy, raid, unnatural } from './combat.ts';
import { beacon, demolition, edge, fieldRuin, gemstone, quarter, removalLands, restoration, stripMine, village } from './landEffects.ts';
import { archangel, cave, dryad, fair, haven, karnLand, linkLand, minas, muse, sprawl,
  treasureVault, wolfRun, type LandLink } from './landEffects.ts';
import { acolyte, circle, coffers, colorsInPlay, devotionTo, elder, filterAbility, filters, hues,
  kami, marwyn, nykthos, permanents, sanctum, stronghold, swampCount, tender } from './acceleration.ts';
import { blink, conceal, convoke, ghostway, interlude, protection, rebound, slip } from './evasion.ts';
import { throne, bowmasters, allTypes, banner, belongs, chooseType, city, discovery, ghalta, horn, incubator, nexus, patch,
  preferredType, rhythm, tribalLands, tribalPayment } from './tribal.ts';
import { blackDevotion, bond, drainSize, frostfang, henge, idol, mastermind, merchant, psychosis, reservoir, sanitarium, sheoldred, vito } from './draw.ts';
import { adeline, expertise, ignition, mondrak, shift, authority, avenger, bastion, bats, copies, counterFactor, creatureToken, field, growthFactor as printedGrowth, hoof, lotho, scuteCopy, stampede, swarm, tokenFactor as printedTokens } from './tokens.ts';
import { slack, table, amberColors, artifactCount, artist, ashnod, bauble, discounted, doubleMana, monoliths, moxFuel, opportunist, plunderer, prospector, ritualMana, seer, tripleMana, vampire } from './economy.ts';
import { pain, signets, unlimited, tymna, kraum } from './staples.ts';
import { atraxa, ajani, jace, fynn, growth, loyalty, poisonLimit, toxicValue, type Walker } from './counters.ts';
import { oracle, maniac, consult, approach, linden, altar, crawler, blueDevotion, oracleSelection } from './finishes.ts';
import { bend, counterTaxes, deflect, fluster, lightning, lofty, pact, snap, snare, charm, truce, formation, temple, rootborn, escapeSpell, answersByName, reactions, shields, sweepChoices, type Mode } from './responses.ts';
import { breaker, citadel, divining, forge, jeska, mosswort, sylvan } from './selection.ts';
import { ballista, eiganjo, fanatic, ozolith, selvala, skin, vitality } from './development.ts';
import { auraInfo, fox } from './auras.ts';
import { balan, coat, equipment, helm, spear } from './equipment.ts';
import { artifactFinders, closet, enchantmentFinders, hunter, loran, recommission, returnCandidate,
  sevinne, smallPermanents, takenuma, titan } from './zones.ts';
import { type Zones, animateDead, ragavan, etali, livingDeath, riseRealms, braids, konrad, buryCards, academy, bombardment, hall, intent, mapName, marauder, market, recoveryCard, rotation, ruin, sanctuary, searchLands, tax, tower, trader, arrangeTop, graveTargets, leave, mill as grind, recovery, searchLibrary, selectCards, sink, tutors } from './zones.ts';
import { capacity, payment, unspentColors, type Source, type Payment } from './mana.ts';
import { random, shuffle, anywhere, type Piece, type Seat } from './decks.ts';
import { blocks, plan, weigh, type Attacker, type Clash } from './tactics.ts';
import { BARS } from './oneoffs.ts';
import { kicks as kickCount, bands10, NONE, cages, prey, handLand, inked, facing, corrupted, exhumed, aiming7, hushedNames, eonGuard, stopped7, bluing, trading, tapwatch, raids, buckled, clinging, castFrom, crewedBy, bruised, clued, counting, delving, swells, lentCycling, helped, moonlight, hoarding, lentOnly, lentMany, geared, pipped, fixed, gagged, soak, decoy, tintOf, abated, banned, lentTo, aided, freed, haunts, raised, overkill, lastHit, loreNow, tallied, wakened, swapHit, typesIn, diverted, untimely, vanishing, barred as unblockableBy, paid, suits, sureOf, warded, sheltered, grown, cheaper, dealt as amped, echoes, fits, lent, lentLand, rich, tagalongs, given, holds, interpreter, kicks, onTop, own, ruled, size, slowed, type Own, standing } from './interpreter.ts';
import type { Line } from './lines.ts';
import { dungeons } from './dungeons.ts';
import { camera, type Beat } from './film.ts';
import type { Cost, Effect, Filter, Script } from './reader.ts';

import { ancient, chalice, cleric, connections, disciple, guide, hagra, jwari, makindi, mammoth,
  otherLand, rebirth, stupor, witch, wizard } from './modalLands.ts';
export type Unit = { /** What it wore as it left. */ wore?: Piece[]; /** Cards that mutated onto it. */ fused?:Piece[]; /** Whoever it has promised never to attack. */ sworn?:Player; /** Who it was told to block. */ dared?:Unit; /** Abilities it has for now, or for good. */ lent?:{prog:Script;ever:boolean;/** Only while this is around. */ by?:Piece}[]; /** Ridden this turn. */ saddled?:boolean; /** What haunts it, and does something when it dies. */ ghosts?:{p:Player;card:Piece;then:Effect[]}[]; /** Whose it is again once this is gone. */ bond?:{by:Piece;from:Player}; /** Deals no combat damage this turn. */ idle?:boolean; /** How it comes back if it dies this turn. */ comeback?:{why:string;plus:number;tapped:boolean;gold?:boolean}; /** How many times it has attacked this turn. */ swings?:number; /** What dealt damage to it this turn. */ hurtBy?:Piece[]; monstrous?:boolean; /** Tapped for this many more untap steps. */ stuns?:number; /** The Aura that took it from its owner. */ annexed?:Piece; /** Detained until that player's next turn. */ pinned?:Player; /** Survives the next destruction. */ braced?:boolean; /** Abilities it has lost this turn. */ lost?:string[]; blocking?:boolean; /** The land or artifact this is for now. */ woken?:Piece; /** And it stays that way. */ lasting?:boolean; /** Has to attack, and somebody else if it can. */ goaded?:Player; /** Its echo cost has come due. */ echoed?:boolean; /** Keyword counters. */ marks?:string[]; /** Attacked this turn. */ charged?:boolean; /** Won't untap next time. */ iced?:boolean; renowned?:boolean; /** Exiled if it would die this turn. */ doomed?:boolean; /** Its base size this turn. */ based?:{p:number;t:number}; /** Less power until that player's next turn. */ sap?:{n:number;by:Player}; /** Power as it left the battlefield. */ last?:number; attacking?:boolean; controller?:Player; animation?:Piece; amassed?:boolean; identity?:number; immunity?:number; gained?:string[]; hiddenCard?:Piece; stripped?:boolean; durable?:boolean; reborn?:boolean; angelShield?:boolean; deadly?:boolean; portal?:boolean; vigilant?:boolean; reach?:boolean; riotHaste?:boolean; linked?:boolean; drewThisTurn?:boolean; airborne?:boolean; twice?:boolean; hex?:boolean; protected?:boolean; auras:Piece[]; equipment:Piece[]; usedZombieCast?:boolean; token:boolean; plus:number; boost:number; defense:number; fatal:boolean; trample:boolean; card: Piece; sick: boolean; tapped: boolean; damage: number };
/** What enchantments and artifacts were before they got up for a turn. */
const uprooted=new WeakMap<Piece,{kind:Piece['kind'];p:number;t:number;pile:'artifacts'|'enchantments'}>();
function settleRoot(c:Piece) { const was=uprooted.get(c); if(!was) return; uprooted.delete(c); c.kind=was.kind; c.p=was.p; c.t=was.t; }
export type Player = ReturnType<typeof player> & {table:Player[]};
/** Milling, doubled by some rivals. */
const mill=(p:Player,n:number)=>{ const top=p.onMill?p.library.slice():[], k=grind(p,p.scripted && n>0?n*2**p.table.reduce((k,q)=>k+(q!==p && !q.out?ruled(q,'mill2'):0),0)+4*p.table.reduce((k,q)=>k+(q!==p && !q.out?ruled(q,'mill4'):0),0):n); if(k) p.onMill?.(top.slice(0,k)); return k; };
const everybody=(p:Player,r:'tokensAll'|'countersAll')=>p.scripted?p.table.reduce((n,q)=>n+(q.out?0:ruled(q,r)),0):0;
const growthFactor=(p:Player)=>printedGrowth(p)*2**(ruled(p,'counters2')+everybody(p,'countersAll'));
const tokenFactor=(p:Player)=>printedTokens(p)*2**(ruled(p,'tokens2')+everybody(p,'tokensAll'))*3**ruled(p,'tokens3');
type Destination='exile'|'hand'|'library'|'graveyard';
export type ObjectRef={q:Player; card?:Piece; name:string; score:number; unit?:Unit; take?:(to:Destination)=>boolean};
export type Frame = {
  round: number; active: number; event: string; response:boolean;
  table: { poison:number; walkers:string[]; counters:string[]; auras:string[]; equipment:string[]; graveyard:string[]; exile:string[]; life: number; hand: number; lands: number; creatures: number; power: number; left: number; out: boolean; board: string[] }[];
};
export type Stats = { poisonGiven:number; proliferations:number; loyaltyUses:number; cycles:number; responses:number; saves:number; stopped:number; auras:number; saved:number; attachments:number; equippedDamage:number; sacrifices:number; deaths:number; drained:number; recovered:number; searched:number; tokens:number; blocked:number; turns: number; mulligans: number; misses: number; early: number; cast: number; damage: number; draws: number; kills: number; milled: number; spells: number };
export type Game = { finish?:'alternate'|'combo'; winner: number | null; reason: string; frames: Frame[]; /** The same game as something to watch. */ film: Beat[]; stats: Stats[]; round: number; starter: number; exits: string[]; seed: number; simplified: boolean };
export const letter = (i: number) => 'ABCD'[i];
/** How much sooner a creature is cast than something else for the same mana. Measured in games against pilots without it. */
const FIRST=8;
function player(seat: Seat, index: number, seed: number, free: number) {
  const rnd = random(seed + Math.imul(index + 1, 104729));
  const stats: Stats = { poisonGiven:0, proliferations:0, loyaltyUses:0, cycles:0, responses:0, saves:0, stopped:0, auras:0, saved:0, attachments:0, equippedDamage:0, sacrifices:0, deaths:0, drained:0, recovered:0, searched:0, tokens:0, blocked:0, turns: 0, mulligans: 0, misses: 0, early: 0, cast: 0, damage: 0, draws: 0, kills: 0, milled: 0, spells: 0 };
  let library: Piece[] = [], hand: Piece[] = [];
  const dusted:Piece[]=[]; let again=false;
  for (;;) {
    if(again) again=false; else library = dusted.length?shuffle(library.concat(hand),rnd):shuffle(seat.library, rnd).map(c=>free && c.kind==='burn' && c.said?anywhere(c):({...c}));
    hand = library.splice(0, 7);
    const powder=():boolean=>{ if(!hand.some(c=>c.name==='Serum Powder' && !c.proxy) || library.length<20) return false; dusted.push(...hand); return again=true; };
    const lands = hand.filter(c => c.kind === 'land').length;
    if(!seat.plain) {
      // Lands enough to start, not so many there's nothing to do with them, and something they can pay for early.
      const able=hand.filter(c=>c.kind!=='land' && c.cost<=4 && c.needs.every(n=>hand.some(l=>(l.kind==='land' || !!l.back) && (l.colors&n)))).length;
      const n=lands+hand.filter(c=>c.kind!=='land' && c.back).length, keep=n>=2 && lands<=5 && (n>2 || able>=2) && (lands<5 || able>=1);
      if((keep && hand.some(c=>c.back || c.kind==='land' && c.entry!=='bounceLand')) || stats.mulligans>=free+2) break;
      if(powder()) continue;
      stats.mulligans++; continue;
    }
    if ((lands+hand.filter(c=>c.kind!=='land' && c.back).length >= 2 && lands <= 4 && hand.some(c=>c.back || c.kind==='land' && c.entry!=='bounceLand')) || stats.mulligans >= free + 3) break;
    stats.mulligans++;
  }
  for (let i = free; i < stats.mulligans; ++i) {
    const extra = hand.filter(c => c.kind === 'land').length > 3;
    const bottom = hand.slice().sort((a,b) => extra ? Number(b.kind === 'land') - Number(a.kind === 'land') : b.cost - a.cost)[0];
    library.push(...hand.splice(hand.indexOf(bottom), 1));
  }
  return { plain:!!seat.plain, replaceBurial:undefined as Zones['replaceBurial'], ownerOf:undefined as Zones['ownerOf'], onBuried:undefined as undefined|((n:number)=>void), dusted, onLeave:undefined as undefined|((o:Own)=>void), onMill:undefined as undefined|((cards:Piece[])=>void), index, id: letter(index), stats, library, hand, graveyard:[] as Piece[], exile:dusted, command: seat.command.map(c => ({ ...c })), tax: new Map<Piece, number>(),
    landLinks:new Map<Piece,LandLink>(), chosen:new Map<Piece,string>(), leaders:seat.command.slice(), opened:false, cap2:undefined as {turn:number;n:number}|undefined, noncreatureCast:false, extraPlays:0, spellsThisTurn:0, drawsThisTurn:0, startingTokens:0, bank:0, hoard:0, connected:new Set<number>(), poison:0, rads:0, walkers:[] as Walker[], artifacts:[] as Piece[], approaches:0, loose:[] as Piece[], enchantments:[] as Piece[], treasures:0, board: [] as Unit[], lands: 0, types:0, rnd, identity:seat.identity, sources:[] as (Source & {card:Piece})[], floating:[] as Source[], life:40, anthem:0,
    taken: new Map<Piece, number>(), out: false,
    // Cards read from their own text. The first says any at the table have abilities that are always on, the second that any have others.
    scripted:false, guise:'', puppet:'', seeking:false, strings:undefined as {by:string;again:boolean}|undefined, hidden:undefined as Piece[]|undefined, /** The turn that was cut short. */ closed:-1, watching:false, turn:false, blessed:false, seeks:undefined as ((c:Piece)=>boolean)|undefined, lines:(seat.lines ?? []) as Line[], emblems:[] as Piece[], lastCasts:[] as number[], did:{outfitted:undefined as boolean|undefined,wheeled:false, geared2:false, suffered:undefined as number|undefined,late:undefined as {c:Piece;from:'any'|'play'|'library'}[]|undefined,grew:undefined as Piece[]|undefined,sure:undefined as Filter[]|undefined,skinned:undefined as number|undefined,stung:undefined as Piece[]|undefined,gain:0,deaths:0,combats:0,gained:false,lost:false,died:false,attacked:false,landfell:false,drained:0,lifted:[] as Piece[],reborn:[] as string[],risen:[] as Piece[],bodies:0,aside:0,flash:false,arrived:[] as Piece[],revolt:false,voided:false,exhumed:false,descended:false,spellcast:false,crimes:0,revved:false,echo:0,spellings:0,/** Mana spent, and how much of that has been noticed. */ expended:0,expendedTo:0,/** Something of theirs went back to hand. */ homed:false,/** Something other than an artifact was cast. */ others:false,/** What was given up, and whether anything was discarded. */ offered:[] as Piece[],sunk:0,spent2:0,rediscovered:false,tossed:false,tosses:0,noncreatures:0,casts:[] as Piece[],/** Who was attacked. */ foes:[] as number[]}, /** Something in this deck works from the graveyard. */ haunts:false, /** The monarch, and whoever has the initiative. */ crowned:false, lead:false, energy:0, /** From 1 to 4, once its engines have started. */ speed:0, /** Auras it has on other players' creatures. */ hexes:0, dungeon:undefined as undefined|{name:string;room:number}, delved:0, zone:'hand', xp:0, ring:0, bearer:undefined as Unit|undefined };
}
function protectedFrom(u:Unit,source:Piece) {
  if(u.gained?.includes('prot players') && u.controller && !u.controller.did.casts.includes(source) && !u.controller.board.some(v=>v.card===source || v.equipment.includes(source) || v.auras.includes(source)) && !u.controller.artifacts.includes(source) && !u.controller.enchantments.includes(source) && !u.controller.sources.some(s=>s.card===source)) return true;
  if(u.controller?.scripted) { if((source.spell || u.controller.table.some(q=>q.did.casts.includes(source))) && u.card.prog?.statics.some(s=>s.keys?.includes('aloof'))) return true; if(source.kind!=='body' && u.card.name!=='Tam, Mindful First-Year' && ((source.printedColors??0)&(u.card.printedColors??0)&31) && !u.auras.includes(source) && !u.controller.did.casts.includes(source) && ruled(u.controller,'tam')) return true; }
  if(source.kind==='body' && source.legendary && u.controller?.scripted && has(u,'prot legend')) return true;
  if(u.controller?.scripted && ((source.instant && has(u,'prot instants')) || (source!==u.card && has(u,'prot all')) || (source.artifact && has(u,'prot artifacts')))) return true;
  if(u.controller?.scripted && ((source.printedColors??0)&(u.card.printedColors??0)&31) && u.controller.table.some(q=>!q.out && ruled(q,'earnest'))) return true;
  if(source.kind==='body' && u.controller?.scripted && ((source.printedColors??0)&(u.card.printedColors??0)&31) && u.controller.table.some(q=>!q.out && q.scripted && ruled(q,'wellLaid'))) return true;
  if(u.controller?.scripted && has(u,'prot corrupt') && corrupted.has(source)) return true;
  if(source.kind!=='body' && u.controller?.scripted && has(u,'hexmono')) { const k=(source.printedColors??0)&31; if(k && !(k&(k-1)) && !u.controller.board.some(v=>v.card===source) && !u.controller.did.casts.includes(source)) return true; }
  const colors=(source.printedColors??0)&31, bans=u.controller?.scripted?banned(u.controller,u):undefined, to=u.card.prog?.immuneTo, hex=source.kind==='body'?undefined:u.card.prog?.hexTypes;
  if(source.kind==='aura' && u.card.prog?.statics.some(s=>s.keys?.includes('no auras'))) return true;
  if(source.kind!=='land' && u.card.prog?.statics.some(s=>s.keys?.includes('unscarred')) && source.cost!==tallied(u.card.front??u.card)) return true;
  if(source.kind!=='body' && source.kind!=='equipment' && !(colors&16) && u.card.prog?.statics.some(s=>s.keys?.includes('green only'))) return true;
  if(u.card.artifact && u.controller?.scripted && ruled(u.controller,'rebbec') && source.kind!=='land' && u.controller.table.length && [...u.controller.artifacts,...u.controller.board.map(b=>b.card).filter(c=>c.artifact)].some(c=>c!==source && c.cost===source.cost)) return true;
  if(source.kind!=='land' && u.card.prog?.statics.some(s=>s.immuneMv!==undefined && source.cost<=s.immuneMv)) return true;
  if(source.kind!=='body' && u.card.prog?.hexColors && (colors & u.card.prog.hexColors)) return true;
  if((to || hex || bans?.length) && [...(to??[]),...(hex??[]),...(bans??[])].some(t=>source.subtypes.includes(t) || (t==='artifact'?!!source.artifact:t==='creature'?source.kind==='body':t==='enchantment'?!!source.enchantment:t==='instant'?!!source.instant:t==='sorcery'?!!source.spell && !source.instant:
    t==='walker'?source.kind==='walker':t==='land'?source.kind==='land':t==='everything'?true:t==='Ring-bearer'?source.kind==='body' && (u.controller?.table ?? []).some(q=>q.bearer?.card===source):t==='colored'?!!colors:t==='multicolored'?!!(colors&(colors-1)):t==='monocolored'?!!colors && !(colors&(colors-1)):false))) return true;
  if(!colors) return false;
  const gear=u.equipment.some(c=>c.name===plate)?31 & ~(u.identity??0):0;
  const swords=u.equipment.reduce((mask,c)=>mask|(c.entry==='feast'?20:c.entry==='hearth'?17:0)|(c.prog?.wear?.immune??0),0);
  return !!(colors & (gear | swords | (u.immunity??0) | (u.card.immune??0) | (u.controller?.scripted?sheltered(u.controller,u):0)));
}
/** Abilities something can keep a whole side from having. */
const ARCHETYPE=new Set(['flying','trample','hexproof','first strike','deathtouch']);
/** Winter's Rest only holds while whoever cast it has another snow permanent. */
function thawed(u:Unit,c:Piece):boolean { const q=u.controller?.ownerOf?.(c) as Player|undefined; return !!q && !(q.sources.some(s=>s.card.snow) || q.board.some(v=>v.card.snow) || [...q.artifacts,...q.enchantments].some(x=>x!==c && x.snow)); }
/** Set from inside the game, where the turn counts live. */
let compelledNow:(p:Player)=>boolean=()=>false;
function has(u:Unit,k:string):boolean {
  if(k==='defender' && has(u,'bold')) return false;
  if(k==='frozen' && u.auras.length && !u.equipment.length && u.auras.every(c=>(c.name==='Fall from Favor' && !!u.controller?.crowned) || (c.name==="Winter's Rest" && thawed(u,c)))) return false;
  if(k==='trample' && u.plus<0 && u.card.prog?.statics.some(s=>s.rule==='thunderblust')) return true;
  if((k==='hexproof' || k==='protection from creatures') && u.gained?.includes('prot players')) return true;
  if((k==='indestructible' || k==='hexproof') && u.stripped) return false;
  if(u.lost && (u.lost.includes(k) || (u.lost.includes('all') && !u.gained?.includes(k)))) return false;
  if(k==='wither' && u.controller?.scripted && u.controller.table.some(q=>!q.out && ruled(q,'witherAll'))) return true;
  if(u.pinned && (k==="can't attack" || k==="can't block")) return true;
  if(k==='must attack' && u.controller && compelledNow(u.controller)) return true;
  if(k==='must attack' && u.controller?.scripted && u.controller.table.some(x=>!x.out && ruled(x,'publicEnemy')) && u.controller.table.flatMap(x=>x.board).some(v=>v.controller!==u.controller && v.auras.some(c=>c.name==='Public Enemy' && !c.proxy))) return true;
  const p=u.controller;
  if(k==='indestructible' && u.card.cmd && p?.board.some(x=>x.card.entry==='protector')) return true;
  if(k==='hexproof' && u.card.legendary && u.equipment.some(c=>c.entry==='championHelm')) return true;
  if(u.gained?.includes(k)) return true;
  if(k==='skulk' && p?.ring && p.bearer===u) return true;
  if(k==='indestructible' && u.durable) return true;
  if(k==='first strike' && u.portal) return true;
  if((k==='vigilance' && u.vigilant) || (k==='reach' && u.reach)) return true;
  if((k==='flying' && u.airborne) || (k==='double strike' && u.twice)) return true;
  if((k==='hexproof' && u.hex) || (k==='indestructible' && (u.protected || u.angelShield))) return true;
  if(k==='double strike' && u.card.name===balan && u.equipment.length>=2) return true;
  // Continuous effects that add or remove flying apply in attachment order.
  let value=u.card.text.split('|').includes(k);
  if(k==='flying' && p && ((p.types&2) || (p.lands && count(p,dryad))) &&
    p.graveyard.some(c=>c.entry==='wonder')) value=true;
  for(const aura of u.auras) {
    if(!auraInfo(aura).keywords.includes(k)) continue;
    if(k!=='flying' || !u.equipment.some(c=>c.name==='Colossus Hammer' && c.stamp!>aura.stamp!)) return true;
  }
  for(const c of u.equipment) {
    if(k==='flying' && c.name==='Colossus Hammer') value=false;
    if(equipment(c).keywords.includes(k)) value=true;
  }
  return (value || !!u.marks?.includes(k) || (!!p?.scripted && given(p,u,k))) && !(p?.scripted && ARCHETYPE.has(k) && given(p,u,'no '+k));
}
const auraCount=(p:Player)=>p.board.reduce((n,u)=>n+u.auras.length,0);
const controls=(p:Player,name:string)=>p.enchantments.some(c=>c.name===name);
function auraBonus(p:Player,u:Unit,stat:'power'|'toughness') {
  let n=u.card.name==='Kor Spiritdancer'?2*u.auras.length:0;
  for(const c of u.auras) {
    n+=auraInfo(c)[stat];
    if(c.name==='Armored Ascension') n+=count(p,dryad)?p.lands:p.sources.filter(s=>s.card.typed&1).length;
    if(c.name==="Sage's Reverie") n+=auraCount(p);
    if(c.name==='Ethereal Armor' || c.name==='All That Glitters') {
      const both=c.name==='All That Glitters';
      n+=auraCount(p)+p.enchantments.length+p.board.filter(b=>b.card.enchantment || (both && b.card.artifact)).length;
      if(!both) n+=p.artifacts.filter(c=>c.enchantment).length;
      if(both) n+=p.artifacts.length+p.loose.length+p.treasures+p.sources.filter(s=>s.card.artifact).length+
        p.board.reduce((k,b)=>k+b.equipment.length,0);
    }
  }
  return n;
}
function dropAura(p:Player,c:Piece) {
  if(c.hexer!==undefined) { const q=p.table[c.hexer]; if(q) q.hexes--; c.hexer=undefined; }
  if(c.perch && c.front) { p.board.push({controller:p,identity:p.identity,auras:[],equipment:[],card:c.front,token:false,sick:true,tapped:false,damage:0,plus:0,boost:0,defense:0,fatal:false,trample:false}); return; }
  if(c.name==='Rancor') leave(p,c,'hand');
  else leave(p,c,c.prog?.fleeting?'exile':'graveyard');
}
function bonusFromGear(p:Player,u:Unit,stat:'power'|'toughness') {
  return u.equipment.reduce((n,c)=>n+(c.name==='Blackblade Reforged'?p.lands:
    c.name===flail?hues.filter(bit=>bit&colorsInPlay(p)).length:equipment(c)[stat]),0);
}
const is = (p:Player,u:Unit,t:string) => belongs(p,u.card,t) || (t==='Assassin' && u.equipment.some(c=>c.entry==='regalia')) || (t==='Orc' && !!u.amassed) ||
  (u.card.name===throne && p.chosen.get(u.card)===t);
const count = (p: Player,name: string) => p.board.filter(u => u.card.name === name).length;
const tribe = (p: Player,t: string) => p.board.filter(u => is(p,u,t)).length;
const baron = (p:Player,u:Unit) => (is(p,u,'Skeleton') || (is(p,u,'Zombie') && u.card.name!=='Death Baron')) && count(p,'Death Baron')>0;
const venom = (p:Player,u:Unit) => !!u.deadly || has(u,'deathtouch') || baron(p,u);
const lord = (p: Player,u: Unit) => {
  let n = Number(baron(p,u))+copies(p,"Warleader's Call");
  if(u.card.cmd) n+=2*p.board.filter(x=>x.card.entry==='protector').length;
  n+=copies(p,'Flowering of the White Tree');
  if(u.token) n+=copies(p,'Intangible Virtue');
  if(u.card.construct) n+=artifactCount(p);
  if(u.card.name===elder && !u.card.proxy) {
    const colors=colorsInPlay(p);
    n+=hues.filter(bit=>bit&colors).length;
  }
  if(p.chosen.size) {
    for(const item of p.artifacts) if(item.name===banner && is(p,u,p.chosen.get(item)!)) n++;
    for(const {card} of p.sources) if(card.name===patch && is(p,u,p.chosen.get(card)!)) n++;
  }
  if (is(p,u,'Elf')) n += count(p,'Elvish Archdruid') + count(p,'Imperious Perfect') - Number(['Elvish Archdruid','Imperious Perfect'].includes(u.card.name));
  if (is(p,u,'Goblin')) n += count(p,'Goblin Chieftain') - Number(u.card.name === 'Goblin Chieftain');
  if (u.card.name === 'Relentless Rats') n += count(p,'Relentless Rats') - 1;
  return n;
};
const ready = (p:Player,u:Unit) => !u.tapped && !(u.auras.length && has(u,"can't act")) && (!u.sick || u.riotHaste || has(u,'haste') || controls(p,'Temur Ascendancy') || controls(p,'Rising of the Day') ||
  (((p.types&8)!==0 || (p.lands>0 && count(p,dryad)>0)) && p.graveyard.some(c=>c.name==='Anger' && !c.proxy)) ||
  (is(p,u,'Goblin') && !!(count(p,'Goblin Chieftain') + count(p,'Goblin Warchief'))));
function power(p: Player, u: Unit) {
  const bannerPower=p.sources.reduce((n,s)=>n+Number(s.card.entry==='heraldic' && !!(s.colors&(u.card.printedColors??0))),0);
  const extra=bannerPower+(u.card.legendary?copies(p,'Flowering of the White Tree'):0)+(u.card.name===artist?artifactCount(p):0)+(u.card.legendary?copies(p,'Rising of the Day'):0);
  const rats = u.card.name === 'Rat Colony' ? tribe(p,'Rat') - 1 : 0;
  const bonus=has(u,'flying') && u.card.name!=='Alela, Artful Provocateur' ? count(p,'Alela, Artful Provocateur') : 0;
  const text=p.scripted?size(p,u,'p'):undefined;
  return Math.max(0,(u.card.name===adeline && !u.card.proxy?p.board.length:u.card.name===psychosis && !u.card.proxy?p.hand.length:text?.base??u.card.p) + (text?.add??0) + extra + auraBonus(p,u,'power') + bonusFromGear(p,u,'power') + p.anthem + u.plus + u.boost - (u.sap?.n ?? 0) + rats + lord(p,u) + bonus);
}
const tough = (p: Player, u: Unit) => {
  const text=p.scripted?size(p,u,'t'):undefined;
  return (text?.add??0) + (u.card.name===psychosis && !u.card.proxy?p.hand.length:text?.base??u.card.t) + auraBonus(p,u,'toughness') + bonusFromGear(p,u,'toughness') + p.anthem + u.plus + u.defense + lord(p,u);
};
const strength = (p: Player) => p.board.reduce((n,u) => n + power(p,u), 0);
/** Players something was just returned to, until the table hears of it. */
const homing10:Player[]=[];
function remove(p: Player, u: Unit, to: 'graveyard'|'hand'|'exile'|'library'|'temporary'='graveyard') {
  // Already gone. Taking it away twice would take something else.
  if(!p.board.includes(u)) return;
  if(u.plus || u.durable) for(const item of p.artifacts) if(item.name===ozolith && item.stored) {
    item.stored.plus+=u.plus*counterFactor(p);
    if(u.durable) item.stored.durable=true;
  }
  if(u.card.name===throne) p.chosen.delete(u.card);
  p.board.splice(p.board.indexOf(u), 1);
  if(to!=='temporary') p.onLeave?.({card:u.card,unit:u});
  if(u.woken) {
    // A land that was a creature. What was animated for good comes back tapped.
    const s=p.sources.find(s=>s.card===u.woken);
    if(u.lasting) { if(s) s.spent=true; p.loose.push(...u.equipment.splice(0)); for(const c of u.auras.splice(0)) dropAura(p,c); return; }
    if(s) { p.sources.splice(p.sources.indexOf(s),1); if(s.card.kind==='land') { p.lands--; p.types=p.sources.reduce((m,s)=>s.card.kind==='land'?m|s.card.typed:m,0); } }
    else if(p.artifacts.includes(u.woken)) p.artifacts.splice(p.artifacts.indexOf(u.woken),1);
    else { const w=p.walkers.findIndex(w=>w.card===u.woken); if(w>=0) p.walkers.splice(w,1); }
  }
  if(to==='hand' && p.watching && p.scripted) homing10.push(((u.hiddenCard??u.card.front??u.card) && (p.ownerOf?.(u.hiddenCard??u.card.front??u.card) as Player|undefined)) ?? p);
  if(p.watching && (u.equipment.length || u.auras.length)) u.wore=[...u.equipment,...u.auras];
  for(const c of u.equipment.splice(0)) (c.name==='Bloodthirsty Blade'?(p.ownerOf?.(c) as Player|undefined)??p:p).loose.push(c);
  for(const c of u.auras.splice(0)) dropAura(p,c);
  if(u.fused) for(const c of u.fused.splice(0)) { const o=p.ownerOf?.(c) ?? p; if(to==='temporary') o.exile.push(c); else leave(p,c,to); }
  if(!u.token && uprooted.has(u.card)) settleRoot(u.card);
  if(!u.token && u.card.prog?.crew) u.card.kind='engine';
  if(!u.token) {
    const physical=u.hiddenCard??u.card.front??u.card;
    const owner=p.ownerOf?.(physical)??p;
    if(to==='temporary') owner.exile.push(physical);
    else if(to==='graveyard' && (u.reborn || !physical.cmd)) { owner.graveyard.push(physical.front??physical); sink(owner,physical.front??physical); }
    else { if(to==='hand') (owner as Player).did.homed=true; leave(p,physical,to); }
  }
}
/** Whether this land, or rock, comes in tapped right now because of what it is. */
function arrivesTapped(p:Player,c:Piece,opponents:number,extraTypes:number):boolean {
  const colors = c.colors || (c.proxy ? 31 : 0);
  return ['cycleColor','cycle1','lotus','mire','oran','emeria'].includes(c.entry) ||
    (c.entry==='town' && p.stats.turns>3) || (c.entry==='air' && !p.sources.some(s=>s.card.basic)) ||
    (['ardenvale','loch'].includes(c.entry) && !((p.types|extraTypes)&colors)) || c.entry==='bounceLand' || (c.entry==='battle' && p.sources.filter(s=>s.card.basic).length<2) || (c.entry==='crowd' && opponents<2) || (c.entry==='slow' && p.lands<2) ||
    (c.entry==='fast' && p.lands>2) || c.entry==='gain' || c.entry === 'tapped' || c.entry==='cycle2' || c.entry==='cycle3' || c.entry==='scry' || c.entry==='surveil' || (c.entry === 'check' && !((p.types | extraTypes) & colors))
    || (c.entry === 'shock' && p.life <= 5);
}
function addSource(p:Player,c:Piece,opponents:number,tapped:boolean,extraTypes:number) {
  const colors = c.name==='Path of Ancestry' || c.name === 'Command Tower' || c.name === 'Arcane Signet' || c.name==="Commander's Sphere" ? p.identity :
    c.kind === 'ring' ? 32 : c.colors || (c.proxy ? 31 : 0);
  const spent = tapped || arrivesTapped(p,c,opponents,extraTypes);

  if (c.entry === 'shock' && !spent) p.life -= 2;
  if (c.kind === 'land') { p.lands++; p.types |= c.typed; }
  const lifeCost=c.name==='Ancient Tomb'?2:c.entry==='horizon' || c.entry==='coliseum'?1:['City of Brass','Mana Confluence'].includes(c.name)?1:0;
  p.sources.push({card:c, ...(c.prog?.only?{only:{...c.prog.only,of:c}}:{}), colors:c.prog?.only && !c.prog.mana && !c.typed && !c.proxy?0:colors, spent, lifeCost, pain:pain.has(c.name) || !!c.prog?.pain, signet:c.entry==='filter'?colors:signets.get(c.name), pair:c.entry==='bounceLand',
    oneColor:c.name==='Gilded Lotus' || c.entry==='lotus' || (c.prog?.mana?.amount??0)>1,
    amount:c.prog?.mana?.amount ? c.prog.mana.amount : c.name===chalice?0:c.entry==='lotus' || tripleMana.has(c.name)?3:c.name===henge || doubleMana.has(c.name) || c.entry==='bounceLand' || c.kind==='ring'?2:1});
}
const counterKinds = ['counter','creatureCounter','noncreature','misstep'];
const removal = ['destroy','exile','duel','bounce','path','rift','warp'];
/** `bold` has pilots attack, block and pay life whatever it costs them, for checking rules a sensible one would steer around. */
export function simulate(seats: Seat[], seed: number, starter = 0, record = true, limit = 60, simplified = false, bold = false): Game {
  if (seats.length < 2 || seats.length > 4 || !seats[starter]) throw Error('Choose two to four seats and a valid starting player.');
  if (!simplified && seats.some(s => s.gaps.length)) throw Error('Unsupported cards require explicit simplified mode.');
  const all:Player[] = seats.map((s,i) => Object.assign(player(s, i, seed, Number(seats.length > 2)),{table:[] as Player[]}));
  // Cards move between seats, so one card with text of its own makes the whole table watch for it.
  const read=seats.flatMap(s=>s.library.concat(s.command)).flatMap(c=>[c.prog,c.other?.prog,...(c.alts?.map(a=>a.piece.prog) ?? [])]).filter(x=>!!x);
  // Tokens, emblems and later levels can have them too.
  const rich2=read.some(x=>!!x!.yields);
  const always=seats.some(s=>s.library.concat(s.command).some(c=>c.alts)) || read.some(x=>/"statics":\[\{|"do":"tether"|"ways":|"sleeps":|"k":"(?:archway|wandconvoke)"/.test(JSON.stringify(x))), sometimes=read.length>0;
  for(const p of all) if(p.lines.length) p.seeks=c=>wanted(p,c)>0;
  for(const p of all) { p.table=all; p.scripted=always; p.watching=sometimes; p.haunts=always && [...p.library,...p.hand,...p.graveyard,...p.command].some(haunts); }
  // Every way into a graveyard ends in this one push, so what cares about it can't miss one.
  // What left the battlefield, for whatever cares. Said once everything leaving with it has gone.
  const departed:{p:Player;o:Own}[]=[], cares=(on:string)=>JSON.stringify(read).includes('"on":"'+on+'"');
  const leaving=cares('left') || /"is":"(?:revolt|void)"|"k":"(?:outoftime|calix3|flankcount)"/.test(JSON.stringify(read));
  if(leaving) for(const p of all) p.onLeave=o=>{ departed.push({p,o}); };
  const milling=cares('milled');
  for(const p of all) p.onMill=cards=>{ if(!p.out) { if(!milling) { if(p.watching) for(const c of cards) if(!c.phantom) (p.did.late??=[]).push({c,from:'library'}); return; } const lot=text.newWave(); const amount=cards.filter(c=>c.kind!=='land').length; for(const c of cards) text.fire('milled',{p,piece:c,lot,amount}); } };
  /** What limits this player's untap step. */
  const capped=(p:Player)=>p.scripted?all.flatMap(q=>q.out?[]:standing(q).flatMap(({card})=>(card.prog?.statics ?? NONE).flatMap(s=>s.untapCap && holds(q,s.cond,card)?[{f:s.untapCap.filter,n:s.untapCap.n,by:card}]:[]))):[];
  /** The most any Equipment costs to move, where something says so. */
  const equipCap=(p:Player)=>p.scripted?Math.min(Infinity,...standing(p).flatMap(({card})=>(card.prog?.statics ?? NONE).flatMap(s=>s.equipAt!==undefined && holds(p,s.cond,card)?[s.equipAt]:[]))):Infinity;
  const equipping=(p:Player)=>standing(p).reduce((n,{card})=>n+(card.prog?.statics ?? NONE).reduce((k,s)=>k+(s.equipLess && holds(p,s.cond,card)?s.equipLess:0),0),0);
  function farewell() {
    while(departed.length && !overflow && !loopLimit) {
      const gone=departed.splice(0);
      for(const {p,o} of gone) { text.fire('left',{p,unit:o.unit,piece:o.unit?undefined:o.card},[{q:p,o}],true); text.fire('left',{p,unit:o.unit,piece:o.unit?undefined:o.card,zone:o.unit?.token || all.some(q=>q.graveyard.includes(o.card) || (!!o.card.front && q.graveyard.includes(o.card.front)))?'graveyard':all.some(q=>q.exile.includes(o.card))?'exile':'hand'}); }
    }
  }
  if(cares('searches')) for(const p of all) {
    let n=0;
    Object.defineProperty(p.stats,'searched',{enumerable:true,configurable:true,get:()=>n,set(v:number) { const more=v>n; n=v; if(more && !p.out) text.fire('searches',{p}); }});
  }
  if(cares('interred') || /"is":"descended"/.test(JSON.stringify(read))) for(const p of all) p.graveyard.push=function(...cards:Piece[]) {
    const n=Array.prototype.push.apply(this,cards);
    if(!p.out) { const lot=text.newWave(); for(const c of cards) text.fire('interred',{p,piece:c,lot}); }
    return n;
  };
  // Track only cards crossing between players. Copies are separate objects,
  // so a token never inherits the owner of the card it copied.
  const owners=new WeakMap<Piece,Player>();
  for(const p of all) p.ownerOf=c=>owners.get(c);
  const frames: Frame[] = [], exits: string[] = [];
  const film=record?camera(all,()=>({round,active,power,tough,ready,tapped:c=>tappedArtifacts.has(c) || tappedNexus.has(c)})):undefined;
  let overflow=false,loopLimit=false,stamp=0; /** Tokens that found no room this turn. */ const crowded={n:0,p:undefined as Player|undefined};
  let round = 1, active = starter, reason = '', order=1, seatAt=starter, turnAt=0, turnNo=0;
  const alive = () => all.filter(p => !p.out);
  // A hasty Voidwalker can return during the stolen spell and exile it
  // again. The pilot takes each physical card at most once this turn.
  const spentVoid=new Set<Piece>();
  const voidCards=new WeakSet<Piece>();
  const chapters=new WeakMap<Piece,number>();
  const barred=new Set<Unit>();
  const arrived=new Set<Unit>();
  const charges=new WeakMap<Piece,number>();
  const modified=(u:Unit)=>!!(u.plus || u.durable || u.auras.length || u.equipment.length);
  const westTree=(p:Player)=>p.board.filter(u=>u.card.entry==='westTree');
  const walkedOver=(p:Player)=>all.some(q=>q!==p && !q.out && q.board.some(u=>!u.card.proxy && u.card.name===voidwalker));
  const noGraves=()=>!!all[0].scripted && all.some(q=>!q.out && ruled(q,'voidAll'));
  const voidActive=(p:Player)=>walkedOver(p) || (!!p.scripted && (noGraves() || all.some(q=>q!==p && !q.out && ruled(q,'voidOpp')) || ruled(p,'voidOwn')>0));
  function markVoid(p:Player,card:Piece) {
    p.exile.push(card);
    if(!walkedOver(p)) { log(p.id+'’s '+card.name+' is exiled instead of going to the graveyard.'); return true; }
    voidCards.add(card);
    log(voidwalker+' exiles '+p.id+'’s '+card.name+' with a void counter.');
    return true;
  }
  for(const p of all) p.replaceBurial=card=>voidActive(p) && markVoid(p,card);
  let silenced=false;
  const mobilized=new Set<Unit>();
  // Check live permanents at each response window. Silence alone persists
  // independently of its source. These restrictions never stop triggers.
  function mayCast(p:Player) {
    if(p.scripted && charging && alive().some(q=>ruled(q,'truceAll'))) return false;
    if(p.index===active) return true;
    if(p.scripted && charging && rivals(p).some(q=>ruled(q,'truce'))) return false;
    const owner=all[active];
    return !silenced && !(p.scripted && ruled(owner,'guard')) && !(p.scripted && all.some(q=>q!==p && !q.out && ruled(q,'sorcerous'))) && !owner.board.some(u=>turnGuards.includes(u.card.name) ||
      u.equipment.some(c=>c.name===flail)) &&
      !all.some(q=>!q.out && (controls(q,solitude) || count(q,dosan)));
  }
  function abilityLimit(p:Player) {
    if(p.index===active) return 'none';
    if(all.some(q=>!q.out && controls(q,solitude))) return 'all';
    const owner=all[active];
    return count(owner,abolisher) || count(owner,myrel)?'nonland':'none';
  }
  // Protection belongs to the player even after the artifact leaves.
  const exerted=new WeakSet<Source>();
  /** Lands an opponent has kept from untapping this once. */
  const parched=new WeakSet<Piece>();
  const tappedArtifacts=new Set<Piece>();
  const access=new WeakMap<Piece,number>();
  const hidden=new WeakMap<Piece,Piece>();
  const welcomed=new Set<Piece>();
  const drawn=new Set<Piece>();
  const usedTop=new Set<Piece>();
  const inspected=new Set<Piece>();
  const exchanged=new Set<Player>();
  const blueBlack=new Set<Player>(), veiled=new Set<Player>(), covered=new Set<Piece>();
  const dark=(c:Piece)=>!!((c.printedColors??0)&6);
  function castVeil(p:Player,opponent:Player) {
    if(veiled.has(p)) return true;
    const spell=p.hand.find(c=>c.kind==='summer');
    if(!spell || !react(p,spell,opponent)) return false;
    if(rivals(p).some(q=>blueBlack.has(q))) draw(p,1);
    veiled.add(p);
    for(const card of permanents(p)) covered.add(card);
    log(p.id+' resolves '+summer+' and protects spells from counters this turn.');
    return true;
  }
  const hasEngine=(p:Player,name:string)=>p.artifacts.some(x=>x.name===name && !x.proxy);
  const playableExile=(p:Player)=>p.exile.filter(c=>(access.get(c)??-1)>=p.stats.turns);
  function impulse(p:Player,n:number,name:string,nextTurn:boolean|number=false) {
    const cards=p.library.splice(0,n);
    p.exile.push(...cards);
    for(const card of cards) access.set(card,p.stats.turns+Number(nextTurn));
    log(p.id+' exiles '+cards.length+' with '+name+' · playable '+(Number(nextTurn)>1?'from now on':nextTurn?'through next turn':'this turn')+'.');
    if(p.watching && cards.length) text.fire('depart',{p});
  }
  function select(p:Player,c:Piece) {
    const s=c.select!;
    if(p.out) return;
    if(s.action==='exile') return impulse(p,s.n,c.name,s.nextTurn);
    if(s.action==='draw') {
      if(!s.optional || p.library.length>1) draw(p,s.n);
      return;
    }
    if(s.action==='look') {
      const n=Math.min(s.n,p.library.length);
      if(!n) return;
      arrangeTop(p,'order',n);
      p.hand.push(p.library.shift()!);
      const rest=p.library.splice(0,n-1);
      p.library.push(...(s.randomBottom?shuffle(rest,p.rnd):rest));
      log(p.id+' puts one of the top '+n+' cards into hand with '+c.name+'.');
      return;
    }
    if(s.drawFirst && s.draw) draw(p,s.draw);
    if(p.out) return;
    const {moved}=arrangeTop(p,s.action,s.n,!!count(p,maniac));
    log(p.id+' uses '+c.name+' · '+s.action+' '+s.n+', '+moved+' moved.');
    if(!s.drawFirst && s.draw) draw(p,s.draw);
  }
  function sylvanDraw(p:Player) {
    for(let i=copies(p,sylvan);i>0 && !p.out && p.library.length>=3;i--) {
      draw(p,2);
      if(p.out) return;
      const value=(c:Piece)=>c.kind==='idle'?-1:c.kind==='land'?(p.lands<4?2:0):c.cost>p.lands+3?1:3;
      const choices=p.hand.filter(c=>drawn.has(c)).sort((a,b)=>value(a)-value(b)).slice(0,2);
      let paid=0;
      for(const c of choices) {
        if(p.life>16 && value(c)>=2 && !steady(p) && (p.plain || (p.hand.length<=8 && (p.life>24 || c.kind==='land' || c.cost<=p.lands+1)))) {
          p.life-=4;
          paid+=4;
        } else {
          p.hand.splice(p.hand.indexOf(c),1);
          p.library.unshift(c);
          drawn.delete(c);
        }
      }
      log(p.id+' resolves '+sylvan+' · pays '+paid+' life and puts '+(choices.length-paid/4)+' back.');
    }
  }
  const tappedNexus=new Set<Piece>();
  function choose(p:Player,c:Piece) {
    if(c.prog?.choose!=='type' && ((c.name!==throne && !chooseType.has(c.name)) || c.proxy)) return;
    const deck=seats[p.index].library;
    const other=(x:Piece)=>x.name!==throne;
    const type=c.name===throne?preferredType(deck.filter(other),p.hand.filter(other),p.leaders,p.board.filter(u=>other(u.card))):
      preferredType(deck,p.hand,p.leaders,p.board);
    p.chosen.set(c,type);
    log(p.id+' chooses '+type+' for '+c.name+'.');
  }
  function benefit(p:Player,c:Piece) {
    const effect=c.benefit!;
    if(effect.draw) draw(p,effect.draw);
    if(effect.loss && !p.out) drain(p,effect.loss,c.name);
    if(effect.opponents) for(const q of rivals(p)) drain(q,effect.opponents,c.name);
    if(effect.life) gainLife(p,effect.life);
    log(p.id+' resolves '+c.name+' · '+[effect.draw?'draw '+effect.draw:'',
      effect.life?'gain '+effect.life+' life':'',effect.loss?'lose '+effect.loss+' life':'',
      effect.opponents?'each opponent loses '+effect.opponents+' life':''].filter(Boolean).join(', ')+'.');
  }
  // The trigger's controller supplies the extra resolutions, even for an
  // opposing entrant. Never repeat placement, replacement effects or casts.
  function entryCount(owner:Player) {
    return 1+ruled(owner,'again enters')+owner.artifacts.filter(c=>c.name===panharmonicon && !c.proxy && !suppressed.has(c)).length;
  }
  // Count the permanents modifying a trigger when the event happens.
  // Throne cares about the source, Panharmonicon cares about the event.
  function repeats(p:Player,c:Piece,entry=false) {
    if(entry && p.scripted && (rivals(p).some(q=>ruled(q,'mute')) || all.some(q=>!q.out && ruled(q,'muteAll')))) return 0;
    let n=(entry?entryCount(p):1)+(p.scripted?echoes(p,c):0);
    if(p.chosen.size && c.kind==='body') for(const u of p.board) {
      if(u.card===c || u.card.name!==throne || u.card.proxy) continue;
      const type=p.chosen.get(u.card);
      if(type && (belongs(p,c,type) || (c.name===throne && p.chosen.get(c)===type))) n++;
    }
    return n;
  }
  function triggerCount(p:Player,name:string,entry=false) {
    let n=0;
    for(const u of p.board) if(u.card.name===name) n+=repeats(p,u.card,entry);
    return n;
  }
  function artifact(p:Player,c:Piece) {
    if(c.name===ozolith && !c.proxy) c.stored={plus:0,durable:false};
    tappedArtifacts.delete(c);
    tappedNexus.delete(c);
    p.artifacts.push(c);
    if(c.prog?.crew) since.set(c,p.stats.turns);
    choose(p,c);
    const times=entryCount(p);
    for(let i=0;i<times && !p.out;i++) {
      if(c.select?.when==='entry') select(p,c);
      if(c.benefit?.when==='entry') benefit(p,c);
    }
    came(p,c);
  }
  function discover(p:Player,units:Unit[],event:string) {
    if(!p.chosen.size) return;
    for(const c of p.enchantments) if(c.name===discovery) {
      const n=units.filter(u=>is(p,u,p.chosen.get(c)!)).length;
      if(!n) continue;
      draw(p,n);
      log(p.id+' draws '+n+' with Kindred Discovery on '+event+'.');
    }
  }
  const protectedPlayers=new Set<Player>();
  const playerHex=new Set<Player>();
  const suppressed=new Set<Piece>();
  const permanentHex=new Set<Piece>(), permanentArmor=new Set<Piece>();
  // Treasures are pooled. Spend unprotected tokens first.
  const treasureHex=new Map<Player,number>(), treasureArmor=new Map<Player,number>();
  function loseTreasure(p:Player) {
    p.treasures--;
    for(const group of [treasureHex,treasureArmor]) if(group.has(p)) group.set(p,Math.min(p.treasures,group.get(p)!));
  }
  const noHandLimit=new Set<Player>();
  const lifeLocked=new Set<Player>();
  /** Whether a life total can't change right now. */
  const steady=(p:Player)=>lifeLocked.has(p) || (p.scripted && ruled(p,'stasis')>0);
  const phased=new Map<Player,Array<()=>void>>();
  const absent=new Set<Piece>();
  const returning:{p:Player;cards:Piece[];name:string}[]=[];
  const rebounds=new Map<Player,Piece[]>();
  function phaseOut(p:Player,c:Piece,targets:Unit[],items:Piece[],treasures:boolean) {
    const all=c.name===protection;
    const selected=new Set(items);
    const units=all?p.board.slice():targets.filter(u=>p.board.includes(u));
    if(c.name===slip && units[0]) grow(p,units[0]);
    if(all) {
      lifeLocked.add(p);
      protectedPlayers.add(p);
    }
    // Keep each original unit, including tokens, counters and attached cards.
    for(const u of units) {
      p.board.splice(p.board.indexOf(u),1);
      for(const card of [...u.auras,...u.equipment]) absent.add(card);
    }
    function setAside<T>(pile:T[],card:(x:T)=>Piece) {
      const batch=pile.filter(x=>all || selected.has(card(x)));
      for(const x of batch) {
        absent.add(card(x));
        pile.splice(pile.indexOf(x),1);
      }
      return ()=>{
        for(const x of batch) absent.delete(card(x));
        pile.push(...batch);
      };
    }
    const restore=[setAside(p.sources,x=>x.card),setAside(p.artifacts,x=>x),
      setAside(p.loose,x=>x),setAside(p.enchantments,x=>x),setAside(p.walkers,x=>x.card)];
    const hidden=all || treasures?p.treasures:0;
    p.treasures-=hidden;
    function recount() {
      p.anthem=p.enchantments.filter(x=>x.kind==='anthem').length;
      p.lands=p.sources.filter(s=>s.card.kind==='land').length;
      p.types=p.sources.reduce((n,s)=>s.card.kind==='land'?n|s.card.typed:n,0);
    }
    recount();
    const pending=phased.get(p)??[];
    pending.push(()=>{
      p.board.push(...units);
      for(const u of units) for(const card of [...u.auras,...u.equipment]) absent.delete(card);
      for(const put of restore) put();
      p.treasures+=hidden;
      recount();
    });
    phased.set(p,pending);
    const names=units.map(u=>u.card.name).concat(items.map(x=>x.name),hidden?[hidden+' Treasure']:[]);
    log(p.id+' phases out '+(all?'all permanents':names.length<=4?names.join(', '):names.length+' permanents')+' with '+c.name+'.');
  }
  function phaseIn(p:Player) {
    const batch=phased.get(p);
    if(!batch) return;
    phased.delete(p);
    lifeLocked.delete(p);
    for(const restore of batch) restore();
    log(p.id+' phases in before untapping. Counters and attachments remain.');
  }
  function returnCards(p:Player,cards:Piece[],name:string) {
    if(p.out) return;
    const back=cards.filter(card=>(owners.get(card)??p).exile.includes(card));
    const simultaneous=new Set(back);
    for(const card of back) {
      const owner=owners.get(card)??p;
      owner.exile.splice(owner.exile.indexOf(card),1);
      if(card.kind!=='body') {
        placePermanent(p,card,[card]);
        continue;
      }
      enter(p,card,false,false,false,0,undefined,simultaneous);
      const u=p.board.find(u=>u.card===card || u.card.front===card);
      if(!u) continue;
      if(name==='Essence Flux' && is(p,u,'Spirit')) grow(p,u);
      if(name==="Justiciar's Portal") u.portal=true;
    }
    if(back.length) log(p.id+' returns '+back.map(c=>c.name).join(', ')+' with '+name+'.');
    for(const card of back) if(!p.out && card.kind==='body') onEntry(p,card);
  }
  function blinkOut(p:Player,units:Unit[],name:string) {
    const cards:Piece[]=[]; for(const u of units) if(!u.token) text.flit(p,'play');
    for(const u of units) if(p.board.includes(u)) {
      remove(p,u,'temporary');
      if(!u.token) cards.push(u.hiddenCard??u.card.front??u.card);
    }
    log(p.id+' exiles '+(units.length===1?units[0].card.name:units.length+' creatures')+' with '+name+'.');
    const ownControl=name==='Cloudshift' || name===closet;
    for(const q of alive()) {
      const group=cards.filter(c=>(ownControl?p:owners.get(c)??p)===q);
      if(!group.length) continue;
      if(name===ghostway || name===interlude) returning.push({p:q,cards:group,name});
      else returnCards(q,group,name);
    }
    if(name==='Blur') draw(p,1);
  }
  function endReturns() {
    for(const {p,cards,name} of returning.splice(0)) {
      log('End step · '+name+'.');
      returnCards(p,cards,name);
      casualties();
    }
  }
  function blinkTarget(p:Player,allowCommander=false) {
    function value(u:Unit) {
      if(u.card.name===titan && permanentTargetInGrave(p,titan)) return 10;
      if(u.card.name===loran && optionsFor(p,u.card,rivals(p)).length) return 9;
      if((u.card.name===hunter || enchantmentFinders.includes(u.card.name)) && returnCandidate(p,u.card)) return 8;
      if(u.card.name===merchant) return 10;
      if(u.card.name===avenger && p.lands) return 9;
      if(u.card.name==='Solemn Simulacrum' && p.library.some(c=>c.basic)) return 8;
      if(p.library.length>2 && (u.card.drawOnEntry || ['Llanowar Visionary','Elvish Visionary'].includes(u.card.name))) return 7;
      return 0;
    }
    return p.board.filter(u=>!u.token && (allowCommander || !u.card.cmd) && !u.plus && !has(u,'shroud') &&
      !u.equipment.length && !u.auras.length && value(u)>0).sort((a,b)=>value(b)-value(a))[0];
  }
  function reboundUpkeep(p:Player) {
    const spells=rebounds.get(p)??[];
    rebounds.delete(p);
    for(const c of spells) {
      const u=blinkTarget(p)??p.board.filter(x=>!x.token && !has(x,'shroud')).sort((a,b)=>
        Number(!!b.card.drawOnEntry)-Number(!!a.card.drawOnEntry) || a.plus-b.plus)[0];
      if(!u || p.out || !p.exile.includes(c)) continue;
      p.exile.splice(p.exile.indexOf(c),1);
      p.stats.spells++;
      log(p.id+' casts Ephemerate from exile with rebound.');
      spellTarget(u);
      if(!resolves(p,c)) continue;
      if(p.board.includes(u)) blinkOut(p,[u],c.name);
      leave(p,c);
    }
  }
  // A blink that returns immediately cannot dodge a later untargeted wipe.
  function evade(p:Player,foe:Player,units:Unit[],mass=false,items:Piece[]=[],treasures=false,playerOnly=false) {
    if(p.out || steady(p) || !p.hand.some(c=>c.kind==='escape') || !mayCast(p)) return;
    const pool=available(p);
    const valid=units.filter(u=>p.board.includes(u) && !has(u,'shroud'));
    const cards=p.hand.filter(c=>c.kind==='escape' && c.instant && !c.proxy)
      .sort((a,b)=>Number(a.name===protection)-Number(b.name===protection) ||
        (mass?Number(a.name===slip)-Number(b.name===slip):0) || a.cost-b.cost);
    for(const c of cards) {
      const name=c.name;
      if(playerOnly && name!==protection) continue;
      const targets=name===ghostway?p.board.slice():name===interlude?valid.filter(u=>!u.token):
        name===slip?valid.slice(0,1):name===conceal?valid:valid.filter(u=>!u.token).slice(0,1);
      if(mass && blink.includes(name)) continue;
      if(name!==protection && !targets.length && !(name===conceal && (items.length || treasures))) continue;
      if(name===ghostway && !units.some(u=>!u.token)) continue;
      const cost=discounted(p,c);
      const bill=name===conceal?convoke(p.board,pool,c.needs,cost):{plan:payment(pool,c.needs,cost),sources:pool,tapped:[]};
      if(!bill?.plan) continue;
      p.hand.splice(p.hand.indexOf(c),1);
      for(const u of bill.tapped) u.tapped=true;
      spend(p,bill.sources,bill.plan);
      p.stats.responses++;
      p.stats.spells++;
      log(p.id+' responds with '+name+(bill.tapped.length?' · convokes with '+bill.tapped.length+' creatures':'')+'.',true);
      if(name!==ghostway && name!==protection) for(const u of new Set(targets)) spellTarget(u);
      if(!resolves(p,c,foe)) return;
      if(name===protection || name===conceal || name===slip) {
        phaseOut(p,c,targets,name===conceal?items:[],name===conceal && treasures);
      } else blinkOut(p,name===ghostway?p.board.slice():targets,name);
      if(name===rebound) rebounds.set(p,[...(rebounds.get(p)??[]),c]);
      leave(p,c,name===protection || name===rebound?'exile':'graveyard');
      p.stats.saves++;
      casualties();
      return;
    }
  }
  const rings=new WeakMap<Piece,{burden:number;tapped:boolean}>();
  const ringOf=(p:Player)=>p.artifacts.find(c=>c.kind==='oneRing');
  function log(event: string,response=false) {
    if (!record) return;
    film!.note(event);
    frames.push({ round, active, event, response, table: all.map(p => ({
      poison:p.poison, walkers:p.walkers.map(w=>w.card.name+' · '+w.loyalty+(w.siege===undefined?' loyalty':' defense')),
      counters:p.board.filter(u=>u.plus!==0).map(u=>u.card.name+' · '+Math.abs(u.plus)+' × '+(u.plus>0?'+1/+1':'−1/−1'))
        .concat(p.board.filter(u=>u.durable).map(u=>u.card.name+' · indestructible')),
      auras:p.board.flatMap(u=>u.auras.map(c=>c.name+' → '+u.card.name)).concat(
        p.enchantments.filter(c=>p.landLinks.has(c)).map(c=>c.name+' → '+p.landLinks.get(c)!.land.name)),
      equipment:p.loose.map(c=>c.name+' · unattached').concat(
        p.board.flatMap(u=>u.equipment.map(c=>c.name+' → '+u.card.name))),
      graveyard:p.graveyard.map(x=>x.name), exile:p.exile.map(x=>x.name),
      life: p.life, hand: p.hand.length, lands: p.lands, creatures: p.board.length, power: strength(p), left: p.library.length, out: p.out,
      board: [...new Set(p.board.map(u => u.card.name))].map(n => count(p,n) + ' × ' + n)
        .concat(p.sources.filter(s=>chapters.has(s.card)).map(s=>saga+' · chapter '+chapters.get(s.card)),
          p.artifacts.map(c=>{
          if(c.stored) return c.name+' · '+c.stored.plus+' net counters'+(c.stored.durable?' · indestructible':'');
          const state=rings.get(c);
          return state?c.name+' · '+state.burden+' burden · '+(state.tapped?'tapped':'untapped'):c.name;
        }),p.sources.filter(s=>s.card.kind==='rock' || s.card.kind==='ring')
          .map(s=>s.card.name+(s.card.name===chalice?' · '+s.amount+' charge counters':'')+' · '+(s.spent?'tapped':'untapped')),protectedPlayers.has(p)?['Protection from everything']:[],
            phased.has(p)?['Phased out until untap']:[],steady(p)?['Life total locked']:[],p.enchantments.filter(c=>c.kind!=='landAura').map(c=>c.name), p.treasures ? [p.treasures+' × Treasure'] : [])
    })) });
  }
  // End immediately, including when a win replaces a draw inside another effect.
  const finished=Symbol('win');
  let specialWinner:number|undefined, finish:Game['finish'];
  function win(p:Player,why:string,how:NonNullable<Game['finish']>='alternate') {
    if(p.scripted && rivals(p).some(q=>ruled(q,'deathless'))) { log(p.id+' would win with '+why+', but can’t.'); return; }
    specialWinner=p.index;
    finish=how;
    reason=why;
    throw finished;
  }
  /** Somebody was kept from losing. They still will, once nothing keeps them from it. */
  let spared=false;
  const mirroring=new WeakSet<Player>();
  const fed=new WeakMap<Unit,object>();
  /** Mana nobody spent is gone, and hurts where a card says so. */
  function ebb() {
    const burns=all.some(q=>!q.out && q.scripted && ruled(q,'manaBurn'));
    if(all.some(q=>!q.out && q.scripted && ruled(q,'upwelling' as never))) return;
    for(const q of all) { const n=burns && !q.out?q.floating.reduce((k,s)=>k+(s.spent?0:s.amount+(s.bonus?.length??0)),0):0; q.floating=[]; if(n) { log(q.id+' loses '+n+' life for unspent mana.'); drain(q,n,'unspent mana'); } }
  }
  function lose(p: Player, why: string, beaten=false) {
    if(p.out) return;
    if(p.scripted && !beaten && p.life<=0 && ruled(p,'graced')) { p.life=1; return; }
    if(p.scripted && ruled(p,'deathless')) { spared=true; return; }
    if(all.some(q=>q!==p && !q.out && q.scripted && ruled(q,'persecutor'))) { spared=true; return; }
    if(!beaten && p.scripted && p.life<=0 && p.poison<poisonLimit && ruled(p,'unlife')) return;
    if(p.scripted && p.poison<poisonLimit && ruled(p,'exquisite')) { const u=p.board.find(u=>u.card.prog?.statics.some(s=>s.rule==='exquisite')); if(u) { remove(p,u,'exile'); if(!p.board.includes(u)) { p.life=40; log(u.card.name+' is exiled instead, and '+p.id+' goes back to 40 life.'); return; } } }
    if(!beaten && p.scripted && p.life<=0 && p.poison<poisonLimit && ruled(p,'zeroLife')) return;
    if(p.scripted && ruled(p,'lichMirror') && !mirroring.has(p)) { mirroring.add(p); try { for(const q of all) for(const u of q.board.slice()) if((owners.get(u.card.front??u.card)??q)===p) remove(q,u,'library'); for(const pile of [p.hand,p.graveyard,p.artifacts,p.enchantments]) for(const c of pile.splice(0)) if(!c.phantom && c.kind!=='resource') (c.cmd?p.command:p.library).push(c.front??c); for(const s of p.sources.splice(0)) if(!s.card.phantom && s.card.kind!=='body') p.library.push(s.card.front??s.card); for(const w of p.walkers.splice(0)) if(!w.card.phantom) (w.card.cmd?p.command:p.library).push(w.card.front??w.card); for(const c of p.loose.splice(0)) if(!c.phantom) p.library.push(c.front??c); p.lands=0; p.treasures=0; for(let i=p.library.length-1;i>0;i--) { const j=Math.floor(p.rnd()*(i+1)); [p.library[i],p.library[j]]=[p.library[j],p.library[i]]; } p.life=20; p.poison=0; log(p.id+' starts over with Lich’s Mirror: seven new cards and 20 life.'); draw(p,7); } finally { mirroring.delete(p); } return; }
    if(p.scripted && p.life<=0 && p.poison<10 && ruled(p,'worship')) { p.life=1; log(p.id+' stays at 1 life.'); return; }
    if(!beaten && p.scripted && p.life<=0 && p.poison<poisonLimit && ruled(p,'enforced')) { const u=p.board.find(u=>u.card.prog?.statics.some(s=>s.rule==='enforced')); if(u) { text.run(p,[{do:'flip'}],{card:u.card,unit:u}); if(!u.card.prog?.statics.some(s=>s.rule==='enforced')) { p.life=3; log(u.card.name+' saves '+p.id+', who has 3 life.'); return; } } }
    if(p.scripted && p.poison<poisonLimit && ruled(p,'lifeSupport')) { const c=standing(p).find(({card})=>(card.prog?.statics ?? NONE).some(s=>s.rule==='lifeSupport'))!.card, i=p.artifacts.indexOf(c); if(i>=0) p.artifacts.splice(i,1); else { const s=p.sources.findIndex(s=>s.card===c); if(s>=0) p.sources.splice(s,1); } p.exile.push(c.front??c); p.life=1; log(c.name+' is exiled, and '+p.id+' has 1 life instead of losing.'); return; }
    p.out = true;
    // Cards owned by a departing player leave the game. Cards they cast or
    // returned under their control for another owner are exiled instead.
    for(const q of all) for(const ref of objects(q,false,[q],true)) {
      if(!ref.card) continue;
      const owner=owners.get(ref.card);
      if(!owner || owner===q || (q!==p && owner!==p)) continue;
      if(ref.unit && q.board.includes(ref.unit)) remove(q,ref.unit,'exile');
      // Somebody else's Aura on a creature that's leaving goes to its owner's graveyard, as it would if the creature died.
      else if(q===p && ref.card.kind==='aura') ref.take?.('graveyard');
      else ref.take?.('exile');
      if(owner===p) {
        const i=p.exile.indexOf(ref.card);
        if(i>=0) p.exile.splice(i,1);
      }
    }
    // Then everything else they own goes, in every zone, so nothing counts it, copies it or brings it back.
    // It isn't dying or being exiled, so nothing triggers. The last to fall stays as they were, since the game is over.
    if(alive().length>1) {
      for(const q of all) for(const u of q.board) if(q!==p) for(const pile of [u.auras,u.equipment]) for(let i=pile.length-1;i>=0;i--) if(owners.get(pile[i])===p) pile.splice(i,1);
      for(const pile of [p.board,p.sources,p.floating,p.walkers,p.artifacts,p.enchantments,p.loose,p.emblems,p.hand,p.library,p.graveyard,p.exile,p.command]) pile.splice(0);
      p.lands=0; p.treasures=0; p.anthem=0; p.landLinks.clear(); p.bearer=undefined;
      // A spell of theirs that was still resolving has nowhere left to go.
      for(const pile of [p.hand,p.library,p.graveyard,p.exile,p.command]) pile.push=()=>0;
    }
    reason = why;
    const event = p.id + ' is out · ' + why;
    exits.push('Round ' + round + ' · ' + event);
    log(event);
    if(p.lead) { p.lead=false; const next=all[active].out?rivals(p)[0]:all[active]; if(next && next!==p) seize(next); }
    if(monarch===p) { monarch=undefined; p.crowned=false; if(!all[active].out) crown(all[active]); else { const next=alive()[0]; if(next) crown(next); } }
    if(held.length) releaseHeld();
    for(const q of alive()) if(q.watching) { text.fire('fallen',{p}); break; }
  }
  function archives(p:Player) {
    return p.artifacts.filter(c=>c.entry==='archive' && !suppressed.has(c)).length;
  }
  table.foes=q=>rivals(q as Player);
  function drawAmount(p:Player,n:number,normal=false) {
    const exempt=normal && n>0?1:0;
    if(n>0 && p.hand.length<=1) n+=ruled(p,'riddler');
    n*=2**ruled(p,'drawTwice');
    const effects=archives(p)+p.enchantments.filter(c=>c.entry==='insight').length;
    return exempt+(n-exempt)*2**effects;
  }
  function gainLife(p:Player,n:number) {
    if(n<=0 || p.out || steady(p)) return;
    if(p.scripted && ruled(p,'lichGain')) { log(p.id+' draws '+n+' instead of gaining life.'); draw(p,Math.min(n,Math.max(0,p.library.length-1))); return; }
    if(p.scripted && rivals(p).some(q=>ruled(q,'bitter'))) { log(p.id+' loses '+n+' life instead of gaining it.'); drain(p,n,'a bitter blessing'); return; }
    if(p.emblems.some(c=>c.name==='No more life gain')) return;
    if(p.scripted && all.some(q=>!q.out && (ruled(q,'noGainAll') || (q!==p && ruled(q,'noGain'))))) return;
    if(p.scripted && p.life<=5 && ruled(p,'phialLife')) n*=2;
    n=(n+ruled(p,'lifePlus'))*2**(archives(p)+ruled(p,'life2'));
    p.life+=n;
    p.did.gained=true;
    p.did.gain+=n;
    lifePayoffs(p,n,triggerCount(p,vito),copies(p,bond));
    if(p.watching) text.fire('gain',{p,amount:n});
  }
  function lifePayoffs(p:Player,n:number,vampires:number,bonds:number) {
    if(p.out || n<=0) return;
    const triggers=vampires+bonds;
    for(let i=0;i<triggers;i++) {
      const q=weakestTarget(p);
      if(!q) break;
      const name=i<vampires?vito:bond;
      p.stats.drained+=n;
      drain(q,n,name);
      log(p.id+' triggers '+name+' · '+q.id+' loses '+n+' life.');
    }
  }
  function drainTable(p:Player,n:number,name:string) {
    const opponents=rivals(p).filter(q=>!steady(q));
    for(const q of opponents) drain(q,n,name);
    const total=n*opponents.length;
    p.stats.drained+=total;
    gainLife(p,total);
    const affected=opponents.length===rivals(p).length?'each opponent loses '+n:
      opponents.length?opponents.map(q=>q.id+' loses '+n).join(', '):'life totals unchanged';
    log(p.id+' gains '+total+' life with '+name+' · '+affected+'.');
  }
  function orcShot(p:Player,card:Piece) {
    if(p.out || alive().length<2 || overflow) return;
    // Prefer a lethal point, then a vulnerable creature, then a player.
    const enemy=weakestTarget(p);
    const source=p.board.find(u=>u.card===card);
    const deadly=source && venom(p,source);
    const victim=enemy?.life===1?undefined:rivals(p).flatMap(q=>q.board.filter(u=>
      !has(u,'shroud') && !has(u,'hexproof') && !has(u,'indestructible') && !protectedFrom(u,card) &&
      !has(u,'protection from creatures') && (deadly || tough(q,u)-u.damage===1))
      .map(u=>({q,u}))).sort((a,b)=>power(b.q,b.u)-power(a.q,a.u))[0];
    if(victim) {
      if(!payWard(p,victim.q,card,victim.u)) return;
      victim.u.damage++;
      if(deadly) victim.u.fatal=true;
    } else if(enemy) drain(enemy,1,bowmasters);
    else if(!protectedPlayers.has(p)) drain(p,1,bowmasters);
    else return;
    if(source && (source.linked || has(source,'lifelink'))) gainLife(p,1);
    // Amass finishes before checking for lethal damage or zero toughness.
    let army=p.board.find(u=>is(p,u,'Army'));
    if(!army) {
      createBodies(p,1,{...creatureToken('Orc Army',0,''),black:true,printedColors:4});
      army=p.board.find(u=>is(p,u,'Army'));
    }
    if(army) {
      grow(p,army);
      army.amassed=true;
    }
    log(p.id+' triggers '+bowmasters+' · 1 damage to '+(victim?.u.card.name??enemy?.id??p.id)+' and amasses Orcs 1.');
    casualties();
  }
  function afterDraw(p:Player,n:number,second:boolean,normalDraw=false) {
    if(!n || p.out) return;
    if(p.scripted && p.drawsThisTurn===n) text.impulseCast(p,p.hand[p.hand.length-n],'miracle');
    if(p.watching) for(let i=0;i<n && !p.out;i++) text.fire('draw',{p,nth:p.drawsThisTurn-n+i+1});
    if(p.out) return;
    for(const u of p.board) if(u.card.entry==='skulker') {
      const amount=n*repeats(p,u.card)*growthAmount(p);
      u.plus+=amount;
      log(p.id+' puts '+amount+(amount===1?' counter':' counters')+' on Chasm Skulker.');
    }
    const own=triggerCount(p,sheoldred), pain=triggerCount(p,psychosis);
    const watchers=rivals(p);
    const shots=watchers.flatMap(q=>q.board.filter(u=>u.card.name===bowmasters && !u.card.proxy)
      .map(u=>({q,card:u.card,total:(n-Number(normalDraw))*repeats(q,u.card)})));
    for(const {q,card,total} of shots) for(let i=0;i<total && !q.out && alive().length>1;i++) orcShot(q,card);
    if(own) {
      for(let i=0;i<n*own;i++) gainLife(p,2);
      log(p.id+' gains '+(2*n*own)+' life with '+sheoldred+'.');
    }
    if(pain) {
      for(const q of watchers) if(!q.out && !steady(q)) {
        p.stats.drained+=n*pain;
        drain(q,n*pain,psychosis);
      }
      log(p.id+' triggers '+psychosis+' · each opponent loses '+(n*pain)+'.');
    }
    for(const q of watchers) if(!q.out) {
      const offers=n*triggerCount(q,'Consecrated Sphinx');
      // Reserve a draw step and decline optional draws before decking out.
      for(let i=0;i<offers && !q.out && alive().length>1 && q.library.length>drawAmount(q,2)+(q.hand.length>7?18:8);i++) {
        log(q.id+' chooses to draw with Consecrated Sphinx.');
        draw(q,2);
      }
      const crawlers=q.board.reduce((sum,u)=>sum+(u.card.entry==='scrawling'?repeats(q,u.card):0),0);
      if(crawlers && !p.out && !steady(p)) {
        q.stats.drained+=n*crawlers;
        drain(p,n*crawlers,'Scrawling Crawler');
        log(p.id+' loses '+n*crawlers+' life to Scrawling Crawler.');
      }
      const loss=triggerCount(q,sheoldred)*2*n;
      if(loss && !p.out && !steady(p)) {
        q.stats.drained+=loss;
        drain(p,loss,sheoldred);
        log(p.id+' loses '+loss+' life to '+q.id+'’s '+sheoldred+'.');
      }
      if(second && triggerCount(q,mastermind) && alive().length>1) {
        draw(q,triggerCount(q,mastermind));
        log(q.id+' draws with Faerie Mastermind on '+p.id+'’s second draw.');
      }
    }
    if(alive().length>1) for(let i=0;i<n && !p.out;i++) tithe(p);
  }
  /** A draw that's already been taken from somebody can't be taken again. */
  let pilfering=false;
  function draw(p: Player, n: number, failed?:Player[],normalDraw=false) {
    if(p.out) return;
    if(p.hidden && p.library.length<=n) p.library.push(...p.hidden.splice(0));
    n=drawAmount(p,n,normalDraw);
    const thief=p.scripted && n>0 && !pilfering?rivals(p).find(q=>ruled(q,'pilfer')):undefined;
    if(thief) { const keep=normalDraw?1:0, lost=n-keep; n=keep; if(lost>0 && !thief.out) { log(thief.id+' draws '+lost+' instead of '+p.id+'.'); pilfering=true; try { draw(thief,lost); } finally { pilfering=false; } } if(!n) return; }
    if(p.scripted && n>1 && !pilfering) { const taker=rivals(p).find(q=>ruled(q,'alms')); if(taker) { log(taker.id+' and '+p.id+' each draw a card instead.'); n=1; pilfering=true; try { draw(taker,1); } finally { pilfering=false; } if(p.out) return; } }
    if(p.scripted && n>0 && p.library.length<=n+1 && ruled(p,'familiar' as never)) { log(p.id+' skips drawing with Obstinate Familiar.'); return; }
    if(p.scripted && n>0 && alive().some(q=>ruled(q,'sharedfate' as never))) { for(let i=0;i<n;i++) { const q=rivals(p).filter(q=>q.library.length).sort((a,b)=>b.library.length-a.library.length)[0], c=q?.library.shift(); if(!q || !c) break; text.adopt(p,q,c); p.exile.push(c); text.permit60(p,c); log(p.id+' exiles the top card of '+q.id+'’s library instead of drawing.'); } return; }
    if(p.scripted && alive().some(q=>ruled(q,'oneDrawAll'))) n=Math.min(n,Math.max(0,1-p.drawsThisTurn));
    if(p.scripted && rivals(p).some(q=>ruled(q,'oneDraw'))) n=Math.min(n,Math.max(0,1-p.drawsThisTurn));
    if(p.scripted && n>0 && p.library.length && ruled(p,'eruth')) { const seen=p.library.splice(0,2*n); p.exile.push(...seen); for(const c of seen) access.set(c,p.stats.turns); log(p.id+' exiles '+seen.length+' cards to play this turn instead of drawing.'); return; }
    if(p.scripted && n>0 && p.library.length && ruled(p,'lichDraw')) { for(let i=0;i<n && p.library.length;i++) { const seen=p.library.splice(0,3).sort((a,b)=>pieceWorth(p,b)-pieceWorth(p,a)); p.hand.push(seen.shift()!); buryCards(p,seen); } log(p.id+' keeps one card of three '+(n>1?n+' times':'instead of drawing')+'.'); return; }
    if(p.scripted && n>0 && p.library.length>n && ruled(p,'plenty')) for(let i=0;i<n;i++) { const want=p.hand.filter(c=>c.kind==='land').length<(p.lands<6?1:0), at=p.library.findIndex((c,j)=>j>=i && (c.kind==='land')===want); if(at>i) { const passed=p.library.splice(i,at-i); p.library.push(...passed); } if(at>=0) log(p.id+' looks for a '+(want?'land':'nonland card')+' with Abundance.'); }
    if(p.scripted && n>0 && p.library.length && alive().some(q=>ruled(q,'ubaMask'))) { const seen=p.library.splice(0,n); p.exile.push(...seen); for(const c of seen) text.permit(p,c); log(p.id+' exiles '+seen.map(c=>c.name).join(', ')+' face up instead of drawing.'); return; }
    if(p.scripted && ruled(p,'contract')) { text.contract(p,n); return; }
    // Chains of Mephistopheles: a card is discarded for each one drawn, or milled with nothing to discard.
    if(p.scripted && n>Number(normalDraw) && !pilfering && alive().some(q=>ruled(q,'chains'))) { const keep=normalDraw?1:0, extra8=n-keep; if(keep) draw(p,keep,failed,true); pilfering=true; try { for(let i=0;i<extra8 && !p.out;i++) { if(p.hand.length) { const d=selectCards(p,false,1)[0]; if(d) { text.fire('discard',{p,piece:d}); log(p.id+' discards '+d.name+' to draw, because of Chains of Mephistopheles.'); } draw(p,1); } else { mill(p,1); log(p.id+' mills a card instead of drawing.'); } } } finally { pilfering=false; } return; }
    // Zur's Weirding: anyone else may pay 2 life to bury a card about to be drawn.
    if(p.scripted && n>0 && !pilfering && alive().some(q=>ruled(q,'weirding'))) { let left8=n; for(let i=0;i<n && p.library.length;i++) { const c=p.library[0], payer=rivals(p).filter(q=>q.life>12 && !steady(q)).sort((a,b)=>b.life-a.life)[0]; if(payer && (c.kind==='land'?p.lands<4:c.cost>=4 || pieceWorth(p,c)>=6)) { payer.life-=2; mill(p,1); left8--; log(payer.id+' pays 2 life so '+p.id+' doesn’t draw '+c.name+'.'); } else { pilfering=true; try { draw(p,1,failed,normalDraw && i===0); } finally { pilfering=false; } left8--; if(p.out) return; } } if(left8<=0) return; n=left8; }
    if(n>0 && diverted.has(p.did)) { diverted.delete(p.did); const c=p.library.shift(); if(c) { p.exile.push(c); text.permit(p,c); log(p.id+' exiles '+c.name+' instead of drawing it, and can play it this turn.'); } if(!--n) return; }
    if(all.some(q=>q.scripted && !q.out && ruled(q,'noDraws')>0)) { log('Nobody can draw cards.'); return; }
    if(p.scripted && n>0 && !p.hand.length && ruled(p,'phial')) n+=1;
    if(p.scripted && n>0 && !p.hand.length && !p.out && ruled(p,'scrivener')) { n+=1; p.life-=1; log(p.id+' draws an extra card and loses 1 life with Blood Scrivener.'); }
    if(p.scripted && n>0 && p.library.length>1 && ruled(p,'choosy')) { const back:Piece[]=[]; for(let i=0;i<n && i<p.library.length;i++) { const land=p.lands+p.hand.filter(c=>c.kind==='land').length<5; const j=p.library.findIndex((c,k)=>k>=i && (c.kind==='land')===land); if(j>i) back.push(...p.library.splice(i,j-i)); } p.library.push(...back); }
    const bottom=p.scripted && ruled(p,'bottomDraw')>0;
    if(p.scripted && n>0 && p.library.length>3 && ruled(p,'bestOf3')) for(let i=0;i<n && p.library.length>i+3;i++) { const seen=p.library.splice(i,3).sort((a,b)=>Number((b.kind==='land')===(p.lands<4))-Number((a.kind==='land')===(p.lands<4)) || pieceWorth(p,b)-pieceWorth(p,a)); p.library.splice(i,0,seen[0]); p.library.push(seen[1],seen[2]); if(!i) log(p.id+' picks the best of three to draw.'); }
    for (let i = 0; i < n; ++i) {
      if(!bottom && p.scripted && p.library.length>1 && ruled(p,'ascended') && text.ascended(p)) { const best=p.library.reduce((a,b)=>pieceWorth(p,b)>pieceWorth(p,a)?b:a); p.library.splice(p.library.indexOf(best),1); p.library.unshift(best); }
      const c = bottom?p.library.pop():p.library.shift();
      if (!c) {
        if(count(p,maniac)) { win(p,maniac); return; }
        if(ruled(p,'emptyWin')) { win(p,'an empty library'); return; }
        if(p.scripted && ruled(p,'archive')) { const u=p.board.find(u=>u.card.prog?.statics.some(s=>s.rule==='archive')); if(u) { u.plus+=5*growthFactor(p); log(u.card.name+' gets five +1/+1 counters instead of a card.'); } continue; }
        if(p.scripted && ruled(p,'tombs')) { if(text.exhume(p)) continue; }
        if(failed) failed.push(p);
        else lose(p, 'empty library');
        return;
      }
      p.hand.push(c);
      drawn.add(c);
      p.stats.draws++;
    }
    if(n>0) film?.draw(p,n);
    if(!failed) {
      const before=p.drawsThisTurn;
      p.drawsThisTurn+=n;
      afterDraw(p,n,before<2 && p.drawsThisTurn>=2,normalDraw);
    }
  }
  function tithe(p:Player) {
    for(const q of rivals(p)) if(controls(q,'Smothering Tithe') && !payTax(p,2,' for Smothering Tithe')) {
      const n=createTreasure(q,1);
      log(q.id+' makes '+(n===1?'a Treasure':n+' Treasures')+' with Smothering Tithe.');
    }
  }
  const rivals = (p: Player) => alive().filter(q => q !== p);
  function drawTogether(order:Player[],n:number,discard=false,follow?:Player) {
    const failed:Player[]=[];
    for(const q of order) draw(q,n,failed);
    // Cut a Deal finishes the caster's draws before any draw triggers resolve.
    const total=order.length-failed.length;
    if(follow) {
      draw(follow,total,failed);
      order=[...order,follow];
    }
    const amount=(q:Player)=>drawAmount(q,q===follow?total:n);
    if(discard) for(const q of order) if(q.hand.length) selectCards(q,false,1);
    for(const q of failed) lose(q,'empty library');
    // Count every draw before processing nested draws from Mastermind.
    const seconds=new Set(order.filter(q=>q.drawsThisTurn<2 && q.drawsThisTurn+amount(q)>=2));
    for(const q of order) q.drawsThisTurn+=amount(q);
    for(const q of order) if(!q.out && alive().length>1) afterDraw(q,amount(q),seconds.has(q));
    return total;
  }
  function wheel(c:Piece) {
    const order=all.slice(active).concat(all.slice(0,active)).filter(q=>!q.out);
    const sizes=order.map(q=>q.hand.length);
    const n=c.kind==='wheel'?7:Math.max(...sizes);
    for(const q of order) buryCards(q,q.hand.splice(0));
    log(c.name+' · hands discarded · '+order.map((q,i)=>q.id+' '+sizes[i]).join(' · ')+'.');
    drawTogether(order,n);
    return ' · each player draws '+n;
  }
  function growthAmount(p:Player) {
    if(p.scripted && all.some(q=>!q.out && ruled(q,'solemn'))) return 0;
    if(rivals(p).some(q=>q.scripted && ruled(q,'blighted'))) return 0;
    // Apply the controller's additive replacements before doubling.
    return (1+copies(p,'Hardened Scales')+count(p,'Conclave Mentor')+count(p,kami)+ruled(p,'counters1'))*growthFactor(p);
  }
  function grow(p:Player,u:Unit) {
    const amount=growthAmount(p);
    u.plus+=amount;
    if(p.watching) text.fire('counted',{p,unit:u,amount});
    return amount;
  }
  const targetable=(p:Player)=>rivals(p).filter(q=>!protectedPlayers.has(q) && !playerHex.has(q) && !ruled(q,'hexproof'));
  const weakestTarget=(p:Player)=>targetable(p).sort((a,b)=>a.life-b.life)[0];
  function putRing(p:Player,c:Piece,cast:boolean) {
    const old=ringOf(p);
    if(old) {
      p.artifacts.splice(p.artifacts.indexOf(old),1);
      leave(p,old);
    }
    p.artifacts.push(c);
    rings.set(c,{burden:0,tapped:false});
    if(cast) protectedPlayers.add(p);
  }
  function useRing(p:Player) {
    const card=ringOf(p);
    if(!card) return false;
    const state=rings.get(card)!;
    const n=state.burden+counterFactor(p);
    // Every card drawn is paid for again each upkeep. Stop while there's still life to win with.
    if(state.tapped || (!bold && n>2 && p.life<=n*8) || (p.library.length<drawAmount(p,n) && !count(p,maniac))) return false;
    state.tapped=true;
    state.burden=n;
    draw(p,n);
    log(p.id+' taps The One Ring · '+n+' burden · draws '+n+'.');
    return true;
  }
  const uprising="Garruk's Uprising";
  function uprisingDraw(p:Player) {
    draw(p,1);
    log(p.id+' draws with '+uprising+'.');
  }
  function constellation(p:Player,c:Piece) {
    const n=triggerCount(p,'Eidolon of Blossoms',!!(c.artifact || c.kind==='body'));
    if(!n) return;
    draw(p,n);
    log(p.id+' draws with Eidolon of Blossoms as '+c.name+' enters.');
  }
  function enchant(p:Player,c:Piece) {
    welcomed.delete(c);
    if(c.entry==='blackMarket') charges.set(c,0);
    ages.delete(c);
    p.enchantments.push(c);
    choose(p,c);
    constellation(p,c);
    if(c.select?.when==='entry') select(p,c);
    if(c.benefit?.when==='entry') benefit(p,c);
    if(c.name===bastion) token(p,'Human Soldier');
    if(c.name===uprising && p.board.some(u=>power(p,u)>=4)) uprisingDraw(p);
    if(c.prog?.chapters) { lore.delete(c); tell(p,c); }
    came(p,c);
  }
  function batTriggers(p:Player,n:number,sources=triggerCount(p,bats)) {
    if(!n || p.out) return;
    const loss=sources*n;
    if(!loss) return;
    for(const q of rivals(p)) {
      if(steady(q)) continue;
      p.stats.drained+=loss;
      drain(q,loss,bats);
    }
    log(p.id+' triggers Mirkwood Bats · each opponent loses '+loss+' life.');
  }
  function createTreasure(p:Player,base:number,fromFood=false) {
    if(!base || p.out) return 0;
    // Each replacement applies once to the entire event, including other replacements' output.
    const makers=p.board.filter(u=>u.card.name===manufactor && !u.card.proxy).length;
    const extra=p.board.filter(u=>u.card.entry==='xorn').length+(p.scripted?ruled(p,'spareTreasure'):0);
    // With Food as the original event, Xorn applies only after the first
    // Manufactor creates a Treasure. That replacement cannot run twice.
    const sets=(base+(fromFood?0:extra))*3**Math.max(0,makers-1)+
      (fromFood && makers>1?extra*3**(makers-2):0);
    const paired=sets*tokenFactor(p);
    const n=paired+(fromFood && makers===1?extra*tokenFactor(p):0);
    if(makers) {
      if(n>10000) { loopLimit=true; return 0; }
      for(let i=0;i<paired;i++) p.artifacts.push(resource('Clue'),resource('Food'));
      log(p.id+' creates '+paired+' Clue and '+paired+' Food with '+manufactor+'.');
    }
    if(p.scripted && n>0 && ruled(p,'hologram' as never)) { createBodies(p,n,{...creatureToken('Illusion',3,''),artifact:true,printedColors:0}); log(p.id+' creates '+n+' Illusion'+(n===1?'':'s')+' instead of Treasure.'); return 0; }
    if(p.scripted && n>0 && ruled(p,'visitor')) { createBodies(p,n,{...creatureToken('Dragon',5,'flying'),printedColors:8}); log(p.id+' creates '+(n===1?'a Dragon':n+' Dragons')+' instead of Treasure.'); return 0; }
    p.treasures+=n;
    const made=makers?2*paired+n:n;
    p.stats.tokens+=made;
    batTriggers(p,made);
    return n;
  }
  function makeFood(p:Player,why:string) {
    if(p.board.some(u=>u.card.name===manufactor && !u.card.proxy)) { treasure(p,1,why,true); return; }
    const n=tokenFactor(p);
    if(n>10000) { loopLimit=true; return; }
    for(let i=0;i<n;i++) p.artifacts.push(resource('Food'));
    p.stats.tokens+=n;
    batTriggers(p,n);
    log(p.id+' creates '+n+' Food with '+why+'.');
    made(p,n,p.artifacts[p.artifacts.length-1]);
  }
  function treasure(p:Player,base:number,why:string,fromFood=false) {
    const n=createTreasure(p,base,fromFood);
    if(!n) return;
    log(p.id+' creates '+n+(n===1?' Treasure':' Treasures')+' with '+why+'.');
    made(p,n,coin);
  }
  function once(p:Player,u:Unit) {
    if(u.drewThisTurn || p.out) return;
    u.drewThisTurn=true;
    draw(p,1);
    log(p.id+' draws with '+u.card.name+'.');
  }
  const forms=new WeakMap<Piece,Piece>();
  const mature=new WeakSet<Piece>();
  const markers=new WeakMap<Piece,{plus:number;durable?:boolean}>();
  function modelFor(p:Player,c:Piece,exclude?:Set<Piece>) {
    const options=c.name===woodland?p.graveyard:(c.name===spark?[p]:alive()).flatMap(permanents);
    const score=(x:Piece)=>x.cost+(x.kind==='body'?x.p+x.t:x.kind==='walker'?6:0);
    const wanted=c.prog?.clone;
    if(wanted && c.prog!.twist?.grave) return alive().flatMap(q=>q.graveyard).filter(x=>x!==c && !x.proxy && !x.prog?.clone && !cloneCard(x) && fits(wanted,x,p) && x.t>0).sort((a,b)=>score(b)-score(a))[0];
    if(wanted) return (wanted.who==='you'?[p]:alive()).flatMap(q=>permanents(q).filter(x=>x!==c && !x.proxy && !exclude?.has(x) && !cloneCard(x) && !x.prog?.clone && !x.prog?.sleeps && !x.prog?.crew && fits(wanted,x,q) && (wanted.who!=='opp' || q!==p) && (!c.prog!.twist?.within || x.cost<=(paid.get(c)?.masks.length ?? c.cost)) && (x.kind!=='body' || x.t>0) &&
      ['body','engine','rock','ring','enchantment'].includes(x.kind) && (!x.legendary || c.prog!.twist?.plain || c.prog!.twist?.named || !permanents(p).some(y=>y.legendary && y.name===x.name))))
      .sort((a,b)=>score(b)-score(a))[0];
    return options.filter(x=>!x.proxy && !exclude?.has(x) && !cloneCard(x) &&
      (x.kind==='body' && x.t>0 && (c.name!==woodland || x.name!==throne) || c.name===spark && x.kind==='walker' ||
       c.name===mimic && x.artifact && ['engine','equipment','rock','ring','oneRing','altar','land'].includes(x.kind)) &&
      (c.name===spark || !x.legendary || !permanents(p).some(y=>y.legendary && y.name===x.name)))
      .sort((a,b)=>score(b)-score(a))[0];
  }
  function enter(p: Player,card: Piece, token=false, tapped=false,withCounter=false,initial=0,batch?:(()=>void)[],exclude?:Set<Piece>) {
    if(!token && (cloneCard(card) || card.prog?.clone)) {
      forms.delete(card);
      const model=modelFor(p,card,exclude);
      if(model) {
        const original=card;
        card=asCopy(original,model);
        const twist=original.prog?.twist;
        if(twist) {
          card={...card,text:[card.text,...twist.keys??[]].filter(Boolean).join('|'),legendary:twist.plain?false:card.legendary,artifact:card.artifact || !!twist.artifact,subtypes:[...card.subtypes,...twist.subs??[]]};
          if(twist.size) card={...card,p:twist.size[0],t:twist.size[1]};
          if(twist.plusX && card.kind==='body') initial+=chosenX.get(original)??0;
          if(twist.named) card.name=original.name;
          if(twist.statue) card={...card,kind:'rock',colors:twist.prog?.mana?.colors ?? 0};
          if(twist.prog || twist.mine) { const own=card.prog, more=twist.mine?original.prog!:twist.prog!; card.prog={...(own ?? {triggers:[],actives:[],statics:[],spell:[],loyalty:[],keywords:[],x:0,unread:[]}),triggers:[...own?.triggers??[],...more.triggers],actives:[...own?.actives??[],...more.actives],statics:[...own?.statics??[],...more.statics]}; }
          if(twist.plus && card.kind==='body') initial+=twist.plus;
        }
        forms.set(original,card);
        exclude?.add(card);
        log(p.id+' copies '+model.name+' with '+original.name+'.');
        if(card.kind==='walker') {
          const w=putWalker(p,card,1);
          if(p.index===active && !batch) useLoyalty(p,w);
          return;
        }
        if(card.kind!=='body') {
          if(tapped && (card.kind==='rock' || card.kind==='ring')) source(p,card,rivals(p).length,true);
          else if(tapped && card.kind==='land') putLand(p,card,false,'',true);
          else placePermanent(p,card,[card]);
          return;
        }
        if(original.name===spark) initial+=1+Number(withCounter);
      }
    }
    if(card.entry==='mossborn') { initial+=1+Number(withCounter); withCounter=false; }
    // A card finds room by taking the place of a spare token.
    const spare=p.board.length>=250 && !token?p.board.findIndex(u=>u.token && !u.attacking && !u.equipment.length && !u.auras.length):-1;
    if(spare>=0) p.board.splice(spare,1);
    if (p.board.length>=250) { if(!token || ++crowded.n>6000) overflow=true; else if(crowded.p!==p) { crowded.p=p; log(p.id+' has as many creatures as the table can hold.'); } return; }
    if(rivals(p).some(q=>controls(q,authority))) tapped=true;
    covered.delete(card);
    if(card.name===throne || card.prog?.choose==='type') choose(p,card);
    if(card.prog?.tapped===true || slowed(p,card)) tapped=true;
    if(card.prog?.sleeps && !token && !awake(p,card)) {
      card.kind=dormant(card); (card.kind==='engine'?p.artifacts:p.enchantments).push(card);
      since.set(card,p.stats.turns);
      came(p,card);
      return;
    }
    const more=p.scripted && !card.prog?.sleeps?grown(p,{card,token} as Unit):0;
    p.board.push({controller:p,identity:p.identity,auras:[],equipment:[],card,token,sick:true,tapped:tapped || card.name==='Diregraf Ghoul',damage:0,plus:initial?growthAmount(p)+(initial-1)*growthFactor(p):withCounter?growthAmount(p):0,boost:0,defense:0,fatal:false,trample:false});
    // Check entry power before triggered +1/+1 counters are placed.
    const entered=p.board[p.board.length-1];
    if(card.prog?.counters!==undefined) {
      const n=text.amount(p,card.prog.counters,{card,unit:entered,x:chosenX.get(card)??0});
      if(n>0) entered.plus+=growthAmount(p)+(n-1)*growthFactor(p); else if(n<0) entered.plus+=n;
    }
    if(card.prog?.shields) entered.marks=(entered.marks??[]).concat(Array<string>(card.prog.shields).fill('shield'));
    if(more) entered.plus+=growthAmount(p)+(more-1)*growthFactor(p);
    if(card.prog?.countersIf && holds(p,card.prog.countersIf.cond,card)) entered.plus+=growthAmount(p)+(card.prog.countersIf.n-1)*growthFactor(p);
    if(p.watching && !token) text.newWave();
    arrived.add(entered);
    // A creature that's a Saga too tells its first chapter.
    const begin=()=>{ entryWatchers(p,entered); if(entered.card.prog?.chapters && p.board.includes(entered)) { lore.delete(entered.card); tell(p,entered.card); } };
    if(batch) batch.push(begin);
    else begin();
  }
  function entryWatchers(p:Player,entered:Unit) {
    const {card,token}=entered;
    const times=entryCount(p);
    // Other creatures in a simultaneous return see this entrant, but a
    // Warden or Unicorn cannot trigger for its own arrival.
    const other=(q:Player,name:string)=>triggerCount(q,name,true)-
      Number(q===p && card.name===name)*repeats(p,card,true);
    const unicorns=other(p,'Good-Fortune Unicorn');
    for(const u of p.board) if(u!==entered && u.card.entry==='elas') gainLife(p,repeats(p,u.card,true));
    for(const sage of p.board) if(sage!==entered && sage.card.entry==='gyre') {
      for(let i=repeats(p,sage.card,true);i>0;i--) {
        if(power(p,entered)<=power(p,sage) && tough(p,entered)<=tough(p,sage)) break;
        grow(p,sage);
        log(p.id+' evolves Gyre Sage as '+card.name+' enters.');
      }
    }
    for(const q of alive()) {
      if(q!==p) gainLife(q,copies(q,authority)*entryCount(q));
      gainLife(q,other(q,'Soul Warden')+other(q,'Essence Warden')+other(q,"Soul's Attendant"));
    }
    if(!token) for(const enchantment of p.enchantments) if(enchantment.name===rhythm) {
      if(!entered.tapped && p.index===active && !ready(p,entered) && !has(entered,'defender')) {
        entered.riotHaste=true;
        log(p.id+' chooses haste for '+card.name+' with riot.');
      } else {
        grow(p,entered);
        log(p.id+' chooses a counter for '+card.name+' with riot.');
      }
    }
    const size=power(p,entered);
    const watchers=alive().reduce((n,q)=>n+triggerCount(q,selvala,true)-(q===p && card.name===selvala?repeats(q,card,true):0),0);
    if(watchers>0 && alive().every(q=>q.board.every(u=>u===entered || power(q,u)<size))) {
      const n=Math.min(watchers,Math.max(0,p.library.length-1));
      if(n) {
        draw(p,n);
        log(p.id+' draws '+n+' with '+selvala+' for '+card.name+' entering at '+size+' power.');
      }
    }
    for(let i=0;i<times && !p.out;i++) {
      discover(p,[entered],'entry');
      if(controls(p,uprising) && size>=4) uprisingDraw(p);
    }
    // Check entry conditions before resolving Tribute, which checks power
    // again on each resolution. Its two counters are one placement event.
    for(const c of p.enchantments) {
      if(c.entry==='welcome' && card.cost<=3 && !welcomed.has(c)) {
        welcomed.add(c);
        draw(p,1);
        log(p.id+' draws with '+c.name+'.');
      }
      if((c.entry==='bondDraw' && size>=3) || (c.entry==='ascendancy' && size>=4)) {
        const n=c.entry==='ascendancy'?Math.min(times,Math.max(0,p.library.length-1)):times;
        if(n) { draw(p,n); log(p.id+' draws '+n+' with '+c.name+'.'); }
      }
    }
    if(size<=2) for(const u of p.board) if(u!==entered && u.card.entry==='mentor') {
      for(let i=repeats(p,u.card,true);i>0 && !p.out && p.library.length>1;i--) {
        const pool=available(p), plan=payment(pool,[],1);
        if(!plan) break;
        spend(p,pool,plan);
        draw(p,1);
        log(p.id+' pays 1 to draw with Mentor of the Meek.');
      }
    }
    for(const c of p.enchantments) if(c.entry==='tribute') for(let i=0;i<times && !p.out;i++) {
      if(power(p,entered)>=3) { draw(p,1); log(p.id+' draws with '+c.name+'.'); }
      else {
        const n=growthAmount(p)+growthFactor(p);
        entered.plus+=n;
        log(p.id+' puts '+n+' counters on '+card.name+' with '+c.name+'.');
      }
    }
    // Welcoming Vampire can trigger only once per turn.
    if(size<=2) for(const u of p.board) if(u!==entered && u.card.name===vampire) once(p,u);
    if(!p.out && !token && controls(p,'Guardian Project') && count(p,card.name)===1 &&
      !p.graveyard.some(x=>x.name===card.name && x.kind==='body')) {
      draw(p,times);
      log(p.id+' draws with Guardian Project.');
    }
    if(card.enchantment) constellation(p,card);
    const surges=copies(p,'Warstorm Surge')*times;
    for(let i=0;i<surges && !p.out;i++) {
      const victim=weakestTarget(p);
      const n=power(p,entered);
      if(!victim || !n) break;
      if(has(entered,'infect')) addPoison(p,victim,n);
      else scorch(p,victim,n,'Warstorm Surge',card);
      if(entered.linked || has(entered,'lifelink')) gainLife(p,n);
      log(card.name+' deals '+n+' damage to '+victim.id+' with Warstorm Surge.');
    }
    if(controls(p,'Impact Tremors')) for(let i=0;i<times && !p.out;i++) {
      for(const other of rivals(p)) if(!protectedPlayers.has(other)) scorch(p,other,1,'Impact Tremors',redSource);
      log(p.id+' triggers Impact Tremors as '+card.name+' enters.');
    }
    if(is(p,entered,'Elf')) for(const u of p.board) if(u!==entered && u.card.name===marwyn && !u.card.proxy) {
      for(let i=repeats(p,u.card,true);i>0;i--) grow(p,u);
      log(p.id+' puts counters on '+marwyn+' as '+card.name+' enters.');
    }
    for(let i=0;i<unicorns;i++) grow(p,entered);
    if(!token && p.sources.some(s=>s.card.name===henge)) for(let i=0;i<times && !p.out;i++) {
      grow(p,entered);
      draw(p,1);
      log(p.id+' puts counters on '+card.name+' and draws with '+henge+'.');
    }
    for(const u of p.board) if(u!==entered && u.card.entry==='lambholt')
      for(let i=repeats(p,u.card,true);i>0;i--) grow(p,u);
    for(const c of p.enchantments) {
      if(c.entry==='crusade') for(let i=0;i<times;i++) for(const u of p.board) grow(p,u);
      if(c.entry==='warCall') {
        for(const q of rivals(p)) if(!protectedPlayers.has(q)) scorch(p,q,times,c.name,c);
        log(p.id+' deals '+times+' to each unprotected opponent with '+c.name+'.');
      }
    }
    if (token) p.stats.tokens++;
    if(card.black) siphon(p,triggerCount(p,ayara,true),ayara);
    if(p.watching) text.fire('enters',{p,unit:entered});
  }
  function createBodies(p:Player,n:number,card:Piece,tapped=false) {
    if(pursed && pursed.p!==p && !pursed.p.out && pursed.at===turnNow()) { log(pursed.p.id+' gets the tokens instead with Crafty Cutpurse.'); p=pursed.p; }
    if(p.scripted && card.name==='Fish' && ruled(p,'sharks')) card=ruled(p,'octopuses')?{...creatureToken('Octopus',8,''),printedColors:2,subtypes:['Octopus']}:{...creatureToken('Shark',3,''),printedColors:2,subtypes:['Shark']};
    if(p.scripted && card.kind==='body' && card.name!=='Illusion' && ruled(p,'hologram' as never)) card={...creatureToken('Illusion',3,''),artifact:true,printedColors:0};
    if(n<=0 || p.out || overflow) return;
    const total=n*tokenFactor(p);
    if(p.watching) text.newWave();
    if(p.scripted && card.kind==='body' && !card.legendary && card.p<3 && ruled(p,'jinnie')) card=p.turn && !p.did.attacked?{...creatureToken('Cat',2,'haste'),printedColors:16}:{...creatureToken('Dog',3,'vigilance'),t:1,printedColors:16};
    if(p.scripted && card.kind==='body' && ruled(p,'mirrormind') && !mirrored.has(all[active].did)) { const host=p.board.filter(u=>[...u.auras,...u.equipment].some(c=>c.prog?.statics.some(s=>s.rule==='mirrormind'))).sort((a,b)=>b.card.cost-a.card.cost)[0]; if(host && !host.hiddenCard && host.card.cost+host.card.p>card.cost+card.p) { mirrored.add(all[active].did); card={...(host.card.front??host.card),cmd:false}; log(p.id+' creates copies of '+card.name+' instead.'); } }
    if(p.scripted && card.kind==='body' && card.p+card.t<=2 && ruled(p,'flitwing')) { for(let i=0;i<total && i<200;i++) p.artifacts.push(resource('Clue')); log(p.id+' creates '+total+' Clue'+(total===1?'':'s')+' instead with Flitwing, Lyev Detective.'); return; }
    if(p.scripted && p.turn && card.kind==='body' && ruled(p,'esix') && !sixed.has(p.did)) { const best=all.flatMap(q=>q.board).filter(u=>u.card.name!=='Esix, Fractal Bloom' && !u.hiddenCard).sort((a,b)=>b.card.cost-a.card.cost || b.card.p-a.card.p)[0]; if(best && best.card.cost>=2 && best.card.p+best.card.t>card.p+card.t) { sixed.add(p.did); card={...(best.card.front??best.card),cmd:false}; log(p.id+' creates copies of '+card.name+' instead with Esix, Fractal Bloom.'); } }
    if(p.scripted && ruled(p,'visit') && card.kind==='body') card={...creatureToken('Angel',4,'flying|vigilance'),white:true,printedColors:1};
    const start=p.board.length;
    // A group must be present before the first Crusade trigger resolves.
    const batch:(()=>void)[]|undefined=total>1 && controls(p,"Cathars' Crusade")?[]:undefined;
    for(let i=0;i<Math.min(total,Math.max(1,250-start)) && !overflow && !p.out;i++) enter(p,{...card},true,tapped,false,0,batch);
    if(batch) for(const resolve of batch) if(!p.out && !overflow) resolve();
    const created=p.board.length-start;
    if(total!==n && created) log(p.id+' creates '+created+' × '+card.name+' instead of '+n+'.');
    batTriggers(p,created);
    made(p,created,card);
  }
  /** Tokens arrived: what comes with them, and who cares. */
  let alongside=false;
  function made(p:Player,n:number,card:Piece) {
    if(!p.watching || n<=0 || p.out || overflow) return;
    if(!alongside) {
      alongside=true;
      for(const extra of tagalongs(p)) {
        if(extra.of && !(extra.of==='artifact'?card.artifact:card.kind==='body')) continue;
        if(!extra.token) { p.artifacts.push(resource('Food')); p.stats.tokens++; log(p.id+' gets an additional Food.'); }
        else { for(let i=extra.each?n:1;i>0 && !overflow && !p.out;i--) enter(p,{...extra.token},true,false); log(p.id+' gets '+(extra.each?n:1)+' × '+extra.token.name+' as well.'); }
      }
      alongside=false;
    }
    text.newWave();
    for(let i=Math.min(n,250);i>0 && !p.out && !overflow && !loopLimit;i--) text.fire('created',{p,piece:card});
  }
  function printTokens(p:Player,c:Piece) {
    const effect=c.creates!;
    const start=p.stats.tokens;
    createBodies(p,effect.quantity,effect.token,effect.tapped);
    log(c.name+' creates '+(p.stats.tokens-start)+' × '+effect.token.name+'.');
  }
  function token(p:Player,name:string,size=1,text='',tapped=false) {
    createBodies(p,1,creatureToken(name,size,text),tapped);
  }
  function make(p:Player,n:number,name:string) {
    createBodies(p,n,creatureToken(name,1,''),name==='Squirrel');
  }
  function teamBoost(p:Player,n:number,why:string) {
    for(const u of p.board) { u.boost+=n; u.defense+=n; u.trample=true; }
    log(p.id+' gives its creatures +'+n+'/+'+n+' and trample with '+why+'.');
  }
  function globalTypes() {
    let types=0;
    for(const q of alive()) for(const s of q.sources) {
      if(s.card.name==='Urborg, Tomb of Yawgmoth') types|=4;
      if(s.card.name==='Yavimaya, Cradle of Growth') types|=16;
    }
    if(all[0].scripted && alive().some(q=>q.enchantments.length && ruled(q,'blanket'))) types|=4;
    return types;
  }
  function landTypes(p:Player) {
    return count(p,dryad)?31:globalTypes();
  }
  function landTarget(p:Player,aura:Piece) {
    const forest=landTypes(p)&16;
    const rank=(s:Player['sources'][number])=>Number(s.card.basic)+Number(!s.spent)+
      2*Number(!!s.colors && !s.signet && !s.lifeCost && !s.pain)+Number(!!(s.card.typed&16));
    const plot=aura.prog?.plot;
    return p.sources.filter(s=>s.card.kind==='land' && (plot?fits(plot.filter,s.card,p,aura):aura.name!==sprawl || forest || (s.card.typed&16)))
      .sort((a,b)=>rank(b)-rank(a))[0]?.card;
  }
  function enchantLand(p:Player,c:Piece,land:Piece) {
    const colors=p.sources.reduce((n,s)=>n|s.colors,0);
    const link=linkLand(c,land,p.command.concat(p.hand),colors);
    p.landLinks.set(c,link);
    p.enchantments.push(c);
    p.stats.auras++;
    constellation(p,c);
    log(p.id+' enchants '+land.name+' with '+c.name+
      (c.name===sprawl?' · chooses '+['white','blue','black','red','green'][Math.log2(link.mana[0])]:'')+'.');
  }
  function shedAuras(p:Player,leaving?:Piece) {
    if(!p.landLinks.size) return;
    for(const [aura,link] of p.landLinks) {
      if(!p.enchantments.includes(aura)) continue;
      if(leaving!==link.land && (aura.name!==sprawl || ((link.land.typed|landTypes(p))&16))) continue;
      p.landLinks.delete(aura);
      p.enchantments.splice(p.enchantments.indexOf(aura),1);
      leave(p,aura);
      log(aura.name+' falls off '+link.land.name+'.');
    }
  }
  function source(p:Player,c:Piece,opponents:number,tapped=false) {
    const had=p.sources.length;
    place(p,c,opponents,tapped);
    if(p.scripted && !tapped && p.sources.length>had && c.kind==='land' && all.some(q=>!q.out && ruled(q,'bloodsun' as never))) p.sources[p.sources.length-1].spent=false;
    if(p.scripted && p.sources.length>had && c.kind==='land' && (ruled(p,'landsUp') || (c.subtypes.includes('Gate') && ruled(p,'gatesUp')) || all.some(q=>!q.out && ruled(q,'brightAll')))) p.sources[p.sources.length-1].spent=false;
  }
  function place(p:Player,c:Piece,opponents:number,tapped=false) {
    if(!c.proxy && c.name===mirror) {
      const model=modelFor(p,c);
      if(model) {
        const form=asCopy(c,model);
        enter(p,form,false,tapped);
        log(p.id+' copies '+model.name+' with '+mirror+' until end of turn.');
        onEntry(p,form);
        return;
      }
    }
    if(c.name===woodland) { mature.delete(c); markers.delete(c); }
    if(c.kind==='rock' && c.name==='Mox Diamond') {
      const land=moxFuel(p.hand,c.name);
      if(!land) {
        leave(p,c);
        log(p.id+' has no land to discard. Mox Diamond goes to the graveyard.');
        return;
      }
      p.hand.splice(p.hand.indexOf(land),1);
      leave(p,land);
      log(p.id+' discards '+land.name+' for Mox Diamond.');
    }
    if(c.legendary) {
      const old=p.sources.find(s=>s.card.name===c.name);
      if(old) takeSource(p,old,'graveyard');
    }
    if(c.name===village && !(p.lands && ((p.types|landTypes(p))&24))) tapped=true;
    if(c.name===minas && !p.board.some(u=>u.card.legendary)) tapped=true;
    if(c.entry==='cottage' && p.sources.filter(s=>s.card.kind==='land' && ((s.card.typed|landTypes(p))&4)).length<3) tapped=true;
    if(c.entry==='sanctuary' && p.sources.filter(s=>s.card.kind==='land' && ((s.card.typed|landTypes(p))&2)).length<3) tapped=true;
    if(slowed(p,c)) tapped=true;
    if(!tapped && c.prog?.tapped) {
      const t=c.prog.tapped;
      if(t==='pay') { if(p.life>8 && !steady(p)) p.life-=c.prog.payLife!; else tapped=true; }
      else tapped=t===true || (t==='late'?p.lands>=2:!holds(p,t,c));
    }
    if(!tapped && c.entry==='reveal') {
      const shown=p.hand.find(x=>x.kind==='land' && (x.typed & c.colors));
      if(shown) log(p.id+' reveals '+shown.name+' for '+c.name+'.');
      else tapped=true;
    }
    if(c.entry==='hourClock') charges.set(c,0);
    addSource(p,c,opponents,tapped,p.lands?landTypes(p):0);
    since.set(c,p.stats.turns);
    if(c.prog?.mana?.chosen) {
      // The color its own spells want most, among those nothing else makes.
      const wants=(bit:number)=>p.command.concat(p.hand,seats[p.index].library).filter(x=>x.needs.some(s=>s&bit)).length/(1+p.sources.filter(s=>s.card!==c && s.colors&bit).length);
      const color=hues.slice().sort((a,b)=>wants(b)-wants(a))[0];
      p.sources[p.sources.length-1].colors=c.prog.mana.colors|color;
      log(p.id+' chooses '+['white','blue','black','red','green'][Math.log2(color)]+' for '+c.name+'.');
    }
    if(c.entry==='heraldic') {
      const score=(bit:number)=>p.board.filter(u=>(u.card.printedColors??0)&bit).length*4+
        p.command.concat(p.hand).filter(x=>x.kind!=='land' && x.kind!=='idle' && x.needs.some(n=>n&bit)).length+Number(!!(p.identity&bit));
      const color=hues.slice().sort((a,b)=>score(b)-score(a))[0];
      p.sources[p.sources.length-1].colors=color;
      log(p.id+' chooses '+['white','blue','black','red','green'][Math.log2(color)]+' for Heraldic Banner.');
    }
    if(c.name===saga && !c.proxy) {
      chapters.delete(c);
      advanceSaga(p,c,counterFactor(p));
    }
    choose(p,c);
    if(c.entry==='gain') gainLife(p,1);
    if(c.kind==='rock' && c.name==='Chrome Mox') {
      const imprint=moxFuel(p.hand,c.name);
      if(imprint) {
        p.hand.splice(p.hand.indexOf(imprint),1);
        leave(p,imprint,'exile');
        // Store the imprint on this battlefield object, never on the deck card.
        p.sources[p.sources.length-1].colors=(imprint.printedColors??0)&31;
        log(p.id+' exiles '+imprint.name+' with Chrome Mox.');
      }
    }
    if(c.kind!=='land') came(p,c);
  }
  function granted(p:Player,types:number) {
    return p.sources.some(s=>s.card.name==='Chromatic Lantern')?31:types;
  }
  function manaAbility(p:Player,card:Piece,types:number) {
    const name=card.name;
    if(card.prog?.filter) return {cost:card.prog.filter,outputs:[{colors:31,amount:1}]};
    const mask=filters.get(name);
    if(mask) return filterAbility(mask);
    if(name===coffers || name===stronghold) {
      const basic=name===stronghold;
      return {cost:basic?3:2,outputs:[{colors:4,amount:swampCount(p,types,basic)}]};
    }
    if(name===nykthos || name===city) {
      const cards=name===nykthos?permanents(p):[];
      const n=name===city?tribe(p,p.chosen.get(card)!):0;
      return {cost:2,outputs:hues.map(colors=>({colors,amount:name===city?n:devotionTo(cards,colors)}))};
    }
  }
  // Pool and Orchard inspect possible outputs, ignoring activation costs.
  // Follow copy effects only as far as a real source, including colorless.
  function potential(p:Player,types:number,seen=new Set<Player>()):number {
    if(seen.has(p)) return 0;
    types=landTypes(p);
    seen.add(p);
    let colors=0;
    for(const s of p.sources) {
      if(s.card.kind!=='land') continue;
      colors|=granted(p,types);
      if(['reflect','basicFetch','passage','vista','fetch'].includes(s.card.entry)) continue;
      if(s.card.name===tower) colors|=4;
      if(tribalLands.includes(s.card.name)) colors|=31;
      if(s.card.name===sanctum && !permanents(p).some(c=>c.enchantment)) continue;
      for(const out of manaAbility(p,s.card,types)?.outputs??[]) if(out.amount) colors|=out.colors;
      if(s.card.name==='Exotic Orchard') {
        for(const q of rivals(p)) colors|=potential(q,types,seen)&31;
      } else if(s.card.entry!=='cradle' || p.board.length) colors|=s.card.name===gemstone?s.colors:s.card.colors || s.colors;
    }
    return colors;
  }
  function available(p: Player) {
    counting(true); try { const pool=reckon(p); return p.plain?pool:thrifty(p,pool); } finally { counting(false); }
  }
  /** Anything may pay a generic cost, so what the hand can spare the most comes first and the only Forest comes last. */
  function thrifty<T extends {spent:boolean;colors:number;amount:number;card?:Piece;unit?:unknown;lifeCost?:number;pain?:boolean;activation?:unknown}>(p:Player,pool:T[]):T[] {
    const at:number[]=[]; let first=0, mixed=false;
    for(let i=0;i<pool.length;i++) { const s=pool[i]; if(s.spent || !s.colors || !s.card || s.unit || s.lifeCost || s.pain || s.activation) continue; at.push(i); if(!first) first=s.colors; else if(s.colors!==first) mixed=true; }
    if(!mixed) return pool;
    const want=[0,0,0,0,0], have=[0,0,0,0,0];
    for(const c of p.hand.concat(p.command)) if(c.kind!=='land') for(const pip of c.needs) for(let b=0;b<5;b++) if(pip&(1<<b)) want[b]++;
    for(const s of pool) if(!s.spent) for(let b=0;b<5;b++) if(s.colors&(1<<b)) have[b]+=s.amount;
    const rank=at.map(i=>{ let n=0; for(let b=0;b<5;b++) if(pool[i].colors&(1<<b)) n+=want[b]/have[b]+0.01; return {i,n:n/Math.max(1,pool[i].amount)}; });
    const order=rank.slice().sort((x,y)=>x.n-y.n || x.i-y.i); if(order.every((o,k)=>o.i===at[k])) return pool;
    const out=pool.slice(); order.forEach((o,k)=>{ out[at[k]]=pool[o.i]; }); return out;
  }
  /** The colors a mirror shows: of Gates, of buried legends, or of cards it exiled. */
  const glassy=(p:Player,k:string,card:Piece)=>(k==='gates'?p.sources.filter(s=>s.card!==card && s.card.subtypes.includes('Gate')).reduce((n,s)=>n|s.colors|s.card.colors,0):k==='legends'?p.graveyard.filter(c=>c.kind==='body' && c.legendary).reduce((n,c)=>n|(c.printedColors??0),0):(cages.get(card)??[]).reduce((n,c)=>n|(c.printedColors??0),0))&31;
  function reckon(p: Player) {
    const types=landTypes(p), extra=granted(p,types), lands=p.scripted?rich(p):[], still=p.scripted && (ruled(p,'stillAll') || rivals(p).some(q=>ruled(q,'stillBodies') || ruled(q,'stillAll') || ruled(q,'stillOpp')));
    const pool: (Source & {unit?:Unit; original?:Source; treasure?:boolean; card?:Piece; food?:Piece; burn?:boolean; item?:Piece; /** What else using it does. */ then?:()=>void; /** The same, when its other way of making mana is used. */ other?:()=>void})[] = [...p.floating];
    const limit=abilityLimit(p);
    if(limit==='all') return pool;
    let risk=0;
    /** Put a source with its own way of making mana in the pool, next to whatever it does plainly. */
    const special=(card:Piece,unit:Unit|undefined,plain:Source|undefined,original?:Source)=>{
      const all=text.yielded(p,card,unit,true).filter(({y})=>(!y.mirror || y.mirror==='lands' || y.mirror==='commander' || glassy(p,y.mirror,card)>0) && (!y.crowd || p.board.some(u=>u!==unit && !u.tapped && !u.card.colors && !(ready(p,u) && power(p,u)>1))));
      if(!all.length) return false;
      const shape=({y,n}:(typeof all)[number])=>({colors:y.mirror==='lands'?potential(p,types)&63:y.mirror==='commander'?p.identity || 32:y.mirror?glassy(p,y.mirror,card):y.colors,amount:n,spent:original?.spent??false,
        ...(y.one && n>1?{oneColor:true}:{}),...(y.pair?{pair:true}:{}),...(y.life?{lifeCost:y.life}:{})});
      const act=({y,fuel}:(typeof all)[number])=>()=>{ if(y.crowd) { const u=p.board.filter(u=>u!==unit && !u.tapped).sort((a,b)=>Number(ready(p,a))-Number(ready(p,b)) || power(p,a)-power(p,b))[0]; if(u) u.tapped=true; } text.harvest(p,y,card,unit,fuel); };
      const paid0=all.some(({y})=>y.cost>0 && !y.only), paid=all.find(({y})=>y.cost>0 && !y.only), free=all.filter(({y})=>!y.cost && !y.only), limited=all.find(({y})=>y.only && !(paid0 && y.cost) && !(plain?.colors && !y.cost && (y.life || y.also || y.sac || y.crowd || y.tally || y.plus || y.mend || y.grave || y.energy || y.mill)));
      const base={...(original?{...original,original}:{spent:false}),...(unit?{unit}:{}),...(original?{card}:{})} as (typeof pool)[number], best=free[0], plainOk=plain && plain.colors;
      const outs=(l:(typeof all)[number])=>({cost:l.y.cost,...(l.y.input?{input:l.y.input}:{}),outputs:[{colors:shape(l).colors,amount:l.n,...(l.y.pair?{pair:true}:{})}]});
      const only=limited?{only:{colors:limited.y.cost?0:shape(limited).colors,amount:limited.n,filter:limited.y.only!,of:card,...(limited.y.one && limited.n>1?{oneColor:true}:{}),...(limited.y.pair?{pair:true}:{}),...(limited.y.cost?{act:outs(limited),other:act(limited)}:{})}}:{};
      if(plainOk) pool.push({...base,colors:plain.colors,amount:plain.amount,oneColor:plain.oneColor,...only,...(best && !paid?{alternative:shape(best),other:act(best)}:{}),...(paid?{activation:{cost:paid.y.cost,...(paid.y.input?{input:paid.y.input}:{}),outputs:[{colors:shape(paid).colors,amount:paid.n,...(paid.y.pair?{pair:true}:{})}]},other:act(paid)}:{})});
      else if(best) pool.push({...base,...shape(best),then:act(best),...only,...(free[1]?{alternative:shape(free[1]),other:act(free[1])}:{})});
      else if(paid) pool.push({...base,colors:0,amount:1,...only,activation:{cost:paid.y.cost,...(paid.y.input?{input:paid.y.input}:{}),outputs:[{colors:shape(paid).colors,amount:paid.n,...(paid.y.pair?{pair:true}:{})}]},other:act(paid)});
      else if(limited) pool.push({...base,colors:0,amount:1,...only,...(limited.y.life?{lifeCost:limited.y.life}:{}),...(limited.y.cost?{}:{then:act(limited)})});
      if(best?.y.life || (plainOk && best?.y.life)) risk+=best!.y.life!;
      return true;
    };
    const moonlit=p.scripted?moonlight(p):undefined;
    const moon=p.scripted && all.some(q=>!q.out && ruled(q,'moon'));
    const inert=p.scripted && all.some(q=>!q.out && ruled(q,'inertAll'));
    for(const s of p.sources) {
      if(inert && s.card.artifact) continue;
      if(moonlit && s.card.kind==='land' && (moonlit.all || !s.card.basic)) { pool.push({...s,original:s,colors:moonlit.color,amount:1,oneColor:false}); continue; }
      if(moon && s.card.kind==='land' && !s.card.basic) { pool.push({...s,original:s,colors:8,amount:1,oneColor:false}); continue; }
      if(s.card.prog?.yields && !s.card.proxy && !(limit==='nonland' && s.card.kind!=='land')) {
        if(s.spent) { pool.push(s); continue; }
        if(special(s.card,undefined,s,s)) continue;
      }
      if(limit==='nonland' && (s.card.kind!=='land' || s.card.artifact || s.card.enchantment)) continue;
      if(s.card.entry==='drum') continue;
      if(s.card.name===chalice && !s.amount) continue;
      if(s.card.name===plaza) s.colors=32 | permanents(p).reduce((mask,c)=>c.legendary?mask|(c.printedColors??0):mask,0);
      if(s.card.name==='Mox Amber') s.colors=amberColors(p);
      if(s.card.name==='Mox Opal') s.colors=artifactCount(p)>=3?31:0;
      const grant=s.card.kind==='land'?extra|(p.scripted?lentLand(p,s.card):0):0;
      if(s.card.name==='Temple of the False God' && p.lands<5) {
        if(grant) pool.push({...s,original:s,amount:1,colors:grant});
        continue;
      }
      if(s.card.name==='Fellwar Stone' || s.card.name==='Exotic Orchard') {
        s.colors=rivals(p).reduce((n,q)=>n|potential(q,types),0)&31;
      }
      if(s.card.entry==='reflect') s.colors=potential(p,types);
      if(s.card.entry==='tainted') s.colors=(p.types|types)&4?s.card.colors:32;
      if(s.card.entry.startsWith('verge')) s.colors=(p.types|types)&s.card.colors?s.card.colors:Number(s.card.entry.slice(5));
      if(s.card.entry==='tron') {
        const assembled=['Mine','Power-Plant','Tower'].every(t=>p.sources.some(x=>x.card.entry==='tron' && x.card.subtypes.includes(t)));
        s.amount=assembled?(s.card.subtypes.includes('Tower')?3:2):1;
      }
      if(s.card.entry==='industry' || s.card.entry==='town') {
        const enabled=(s.card.entry==='town' || artifactCount(p)>0) && risk+1<p.life && !steady(p);
        pool.push({...s,original:s,colors:(enabled?63:32)|grant,pain:enabled,freeColors:32|grant});
        if(enabled && !s.spent) risk++;
        continue;
      }
      const ability=(s.card.kind==='land' || s.card.prog?.filter) && !s.spent && !s.card.prog?.yields?manaAbility(p,s.card,types):undefined;
      if(ability) {
        pool.push({...s,original:s,colors:s.colors|grant,activation:ability});
        continue;
      }
      if(s.card.entry==='cradle' || s.card.name===sanctum) {
        const amount=s.card.name===sanctum?permanents(p).filter(c=>c.enchantment).length:p.board.length;
        if(amount || grant) pool.push({...s,original:s,amount:amount||1,colors:amount?s.card.colors:grant,
          alternative:amount && grant?{amount:1,colors:grant,spent:s.spent}:undefined});
        continue;
      }
      if(s.card.entry==='filter' && grant) {
        pool.push({...s,original:s,alternative:{amount:1,colors:grant,spent:s.spent}});
        continue;
      }
      // Temporary abilities never modify printed mana, land types or library cards.
      if(grant) {
        const city=s.card.name==='City of Brass';
        const safe=protectedPlayers.has(p) && s.card.name!=='Mana Confluence' && s.card.entry!=='horizon';
        const cost=safe?0:s.lifeCost??0;
        const native=s.pain?(pain.get(s.card.name)??s.card.prog!.pain!)|32:s.colors;
        const option={amount:1,spent:s.spent,colors:grant,lifeCost:city?cost:0};
        const optional=s.pain || s.card.name==='Mana Confluence' || s.card.entry==='horizon';
        const freeColors=grant | (s.pain?32:0);
        const maxLoss=s.spent?0:optional && !safe?1:cost;
        if(maxLoss && risk+maxLoss>=p.life) {
          if(!city) pool.push({...s,...option,colors:freeColors,pain:false,original:s});
          continue;
        }
        if(s.amount===1) {
          pool.push({...s,original:s,colors:native|grant,lifeCost:city?cost:0,
            pain:optional && !safe,freeColors});
        } else {
          pool.push({...s,original:s,colors:native,lifeCost:cost,alternative:option});
        }
        risk+=maxLoss;
        continue;
      }
      // Keep the original source for spending. Mana Confluence is a payment.
      if(protectedPlayers.has(p) && (s.card.entry==='coliseum' || s.pain || s.card.name==='City of Brass' || s.card.name==='Ancient Tomb')) {
        if(s.pain) s.colors=(pain.get(s.card.name)??s.card.prog!.pain!)|32;
        pool.push({...s,lifeCost:0,pain:false,original:s});
        continue;
      }
      if(!s.spent && (s.pain || s.lifeCost)) {
        const cost=s.pain?1:s.lifeCost!;
        if(risk+cost>=p.life) {
          if(s.pain) { s.colors=32; pool.push(s); }
          continue;
        }
        if(s.pain) s.colors=(pain.get(s.card.name)??s.card.prog!.pain!)|32;
        risk+=cost;
      }
      pool.push(s);
    }
    const anyCreature=controls(p,vitality) || count(p,vitality)>0 || p.enchantments.some(x=>x.entry==='riteMana');
    const greenCounters=p.board.some(u=>u.card.entry==='rishkar');
    const relic=p.sources.some(s=>s.card.entry==='relicMana');
    const foods=p.board.some(u=>u.card.entry==='goose')?p.artifacts.filter(x=>x.kind==='resource' && x.name==='Food'):[];
    const extraTaps:typeof pool=[];
    const quick=p.scripted && !!ruled(p,'quickTap');
    if(limit==='none') for (const u of p.board) {
      const {name,entry}=u.card;
      const grant=relic && u.card.legendary?31:0;
      if(!ready(p,u) && !(u.sick && !u.tapped && quick)) {
        if(entry==='devoted' && u.tapped && ready(p,{...u,tapped:false}) && tough(p,u)>u.damage+counterFactor(p))
          extraTaps.push({unit:u,colors:16|(anyCreature?31:grant),amount:1,spent:false});
        if(grant && !u.tapped) pool.push({unit:u,colors:31,amount:1,spent:false});
        continue;
      }
      if(still || (inert && u.card.artifact)) continue;
      if(u.card.prog?.yields && !u.card.proxy && special(u.card,u,{colors:u.card.colors|(p.scripted?lent(p,u):0)|(anyCreature?31:0),amount:u.card.colors && (entry==='doubleMana' || entry==='tripleMana')?entry==='doubleMana'?2:3:1,spent:false})) continue;
      if(p.scripted) { const many=lentMany(p,u); if(many) { pool.push({unit:u,colors:many.colors,amount:many.n,spent:false,oneColor:!!(many.colors&(many.colors-1))}); continue; } }
      if(p.watching && u.card.prog?.burst && !u.card.cmd) pool.push({unit:u,...u.card.prog.burst,spent:false,burn:true});
      const granted=(p.scripted?lent(p,u):0) || (anyCreature?31:0) || grant || (greenCounters && (u.plus || u.durable)?16:0);
      if(u.card.prog?.only) { const own=u.card.colors|granted; pool.push({unit:u,colors:own,amount:own?1:u.card.prog.only.amount,spent:false,only:{...u.card.prog.only,of:u.card}}); continue; }
      if(!u.card.colors && !granted) { const t=p.scripted?lentOnly(p,{card:u.card,unit:u}):undefined; if(t) pool.push({unit:u,colors:0,amount:1,spent:false,only:t}); continue; }
      if(entry==='goose' || entry==='deepShadow') {
        if(granted===31) pool.push({unit:u,colors:31,amount:1,spent:false});
        else if(entry==='goose' && foods.length) extraTaps.push({unit:u,food:foods.pop(),colors:31,amount:1,spent:false});
        else if(entry==='deepShadow' && (protectedPlayers.has(p) || risk+1<p.life)) {
          const lifeCost=Number(!protectedPlayers.has(p));
          pool.push({unit:u,colors:4,amount:1,spent:false,lifeCost,alternative:granted?{colors:granted,amount:1,spent:false}:undefined});
          risk+=lifeCost;
        } else if(granted) pool.push({unit:u,colors:granted,amount:1,spent:false});
        continue;
      }
      if(['incubation','weaver','gyre','palladium'].includes(entry)) {
        const colors=entry==='incubation'?potential(p,types):u.card.colors;
        const amount=entry==='weaver'?permanents(p).filter(c=>c.enchantment).length:
          entry==='gyre'?Math.max(0,u.plus):entry==='palladium'?2:u.plus>0?3:1;
        if(colors && amount>1) pool.push({unit:u,colors,amount,spent:false,oneColor:entry==='weaver' || entry==='incubation',
          alternative:granted && (granted&colors)!==granted?{colors:granted,amount:1,spent:false}:undefined});
        else if(granted || (amount && colors)) pool.push({unit:u,colors:granted|(amount?colors:0),amount:1,spent:false});
        continue;
      }
      if(entry==='devoted' && tough(p,u)>u.damage+counterFactor(p)) {
        extraTaps.push({unit:u,colors:16|granted,amount:1,spent:false});
      }
      if(name===selvala) {
        const amount=Math.max(0,...p.board.map(x=>power(p,x)));
        pool.push({unit:u,colors:granted,amount:1,spent:false,
          activation:{cost:1,input:16,outputs:[{colors:31,amount}]}});
        continue;
      }
      if(name===tender || name===elder) {
        const colors=colorsInPlay(p), amount=hues.filter(bit=>bit&colors).length;
        if(granted && amount<=1) pool.push({colors:granted|(amount?colors:0),amount:1,spent:false,unit:u});
        else if(amount) pool.push({colors,amount,pair:true,spent:false,unit:u,
          alternative:granted?{colors:granted,amount:1,spent:false}:undefined});
        continue;
      }
      if(name===kami || name===marwyn || name===acolyte || name===circle) {
        const amount=name===acolyte?devotionTo(permanents(p),16):name===circle?p.board.length:power(p,u);
        if(granted && amount<=1) pool.push({colors:granted|(amount?u.card.colors:0),amount:1,spent:false,unit:u});
        else if(amount) pool.push({colors:u.card.colors,amount,oneColor:name===kami && amount>1,spent:false,unit:u,
          alternative:granted && name!==kami?{colors:granted,amount:1,spent:false}:undefined});
        continue;
      }
      const amount = entry==='doubleMana'?2:entry==='tripleMana'?3:name===fanatic && p.board.some(x=>power(p,x)>=4)?4:
        u.card.name === 'Elvish Archdruid' ? tribe(p,'Elf') :
        u.card.name === 'Priest of Titania' ? alive().reduce((n,q)=>n+tribe(q,'Elf'),0) :
        u.card.name === 'Llanowar Tribe' ? 3 : 1;
      pool.push({colors:amount===1?granted|u.card.colors:u.card.colors,amount,spent:false,unit:u,
        alternative:granted && amount>1?{colors:granted,amount:1,spent:false}:undefined});
    }
    pool.push(...extraTaps);
    // Mana for something other than a tap.
    if(rich2 && limit==='none') for(const o of [...own(p)]) if(o.card.prog?.yields && !o.card.proxy) for(const {y,n} of text.yielded(p,o.card,o.unit,false).slice(0,1)) {
      const at={colors:y.colors,amount:n,spent:false,burn:true,...(y.one && n>1?{oneColor:true}:{}),...(y.life?{lifeCost:y.life}:{})};
      if(y.only) continue;
      if(y.sac==='self') { if(!o.card.cmd && !(o.unit && pool.some(s=>s.unit===o.unit))) pool.push({...at,then:()=>text.harvest(p,y,o.card,o.unit)}); }
      else if(y.sac) for(const r of text.spares(p,y,o.card)) { if(!(r.unit && pool.some(s=>s.unit===r.unit))) pool.push({...at,then:()=>text.harvest(p,y,o.card,o.unit,r)}); }
      else if(y.plus || y.mend || y.grave || y.tally || y.energy || y.crowd || y.discard || y.life) pool.push({...at,then:()=>text.harvest(p,y,o.card,o.unit)});
    }
    // Pair each Drum with a different body that has no other tap in this pool.
    if(limit==='none') for(const s of p.sources) if(s.card.entry==='drum' && !s.spent) {
      const unit=p.board.filter(u=>!u.tapped && !pool.some(x=>x.unit===u))
        .sort((a,b)=>Number(a.sick===false)-Number(b.sick===false) || power(p,a)-power(p,b))[0];
      if(unit) pool.push({...s,unit,original:s});
    }
    // Artifacts that something else lets tap for mana, sick or not.
    const smith=limit==='none' && p.scripted?standing(p).reduce((n,o)=>n|(o.card.prog?.statics ?? NONE).reduce((k,s)=>k|(s.smithReal?0:s.smith??0),0),0):0, smithReal=limit==='none' && p.scripted?standing(p).reduce((n,o)=>n|(o.card.prog?.statics ?? NONE).reduce((k,s)=>k|(s.smithReal?s.smith??0:0),0),0):0;
    if(smithReal && !smith) { for(const c of p.artifacts) if(!c.phantom && !tappedArtifacts.has(c) && !tappedNexus.has(c)) pool.push({item:c,colors:smithReal,amount:1,spent:false}); for(const u of p.board) if(u.card.artifact && !u.token && !u.tapped && !pool.some(s=>s.unit===u)) pool.push({item:u.card,colors:smithReal,amount:1,spent:false}); }
    if(p.scripted && limit==='none') for(const c of p.artifacts) if(!tappedArtifacts.has(c) && !tappedNexus.has(c)) { const t=lentOnly(p,{card:c}); if(t) pool.push({item:c,colors:0,amount:1,spent:false,only:t}); }
    if(smith) {
      for(const c of p.artifacts) if(!tappedArtifacts.has(c) && !tappedNexus.has(c)) pool.push({item:c,colors:smith,amount:1,spent:false});
      for(const u of p.board) if(u.card.artifact && !u.tapped && !pool.some(s=>s.unit===u)) pool.push({item:u.card,colors:smith,amount:1,spent:false});
    }
    if(p.scripted && limit==='none' && ruled(p,'sunglasses')) for(let i=0;i<pool.length;i++) { const s=pool[i]; if(!s.spent && (s.colors&1) && !(s.colors&8)) pool[i]={...s,original:s.original??s,colors:s.colors|8}; }
    if(p.scripted && limit==='none' && gemNow && gemNow.at===turnNow()) for(let i=0;i<pool.length;i++) { const s=pool[i]; if(!s.spent && s.card?.kind==='land' && s.colors) pool[i]={...s,original:s.original??s,colors:gemNow.b}; }
    if(p.scripted && limit==='none' && all.some(q=>!q.out && q.scripted && ruled(q,'miasma'))) for(let i=0;i<pool.length;i++) { const s=pool[i]; if(!s.spent && s.card?.kind==='land') pool[i]={...s,original:s.original??s,colors:31,amount:1,lifeCost:0,pain:false}; }
    if(p.scripted && limit==='none') { const more=alive().reduce((n,q)=>n+(q.scripted?ruled(q,'progenitus'):0),0); if(more) for(let i=0;i<pool.length;i++) { const s=pool[i]; if(!s.spent && s.colors && s.card?.kind==='land' && ['Mountain','Forest','Plains'].some(t=>s.card!.subtypes.includes(t))) pool[i]={...s,original:s.original??s,bonus:[...(s.bonus??[]),...Array(more).fill(s.colors)]}; } }
    if(p.scripted && limit==='none' && ruled(p,'leafcaller')) for(let i=0;i<pool.length;i++) { const s=pool[i]; if(!s.spent && s.colors&16 && s.colors!==31) pool[i]={...s,original:s.original??s,colors:31}; }
    if(p.scripted && limit==='none' && all.some(q=>!q.out && q.scripted && ruled(q,'limb'))) for(const u of p.board) if(!u.attacking && !u.woken && ready(p,u) && u.card.subtypes.includes('Saproling') && !pool.some(s=>s.unit===u)) pool.push({unit:u,colors:16,amount:1,spent:false});
    if(p.scripted && limit==='none' && ruled(p,'forsaken') && p.life>14) for(let i=0;i<4;i++) pool.push({colors:0,amount:1,spent:false,lifeCost:1,only:{colors:0,amount:1,filter:{types:['card'],zoned:'grave'}}});
    if(p.scripted && limit==='none' && ruled(p,'nexos')) for(let i=0;i<pool.length;i++) { const s=pool[i]; if(s.card?.kind==='land' && s.card.basic && !s.spent && !s.only) pool[i]={...s,original:s.original??s,only:{colors:0,amount:2,filter:{types:['card'],ex:true}}}; }
    if(p.scripted && limit==='none') { const tazri=ruled(p,'tazri'), land=ruled(p,'steward')?standing(p).filter(o=>(o.card.prog?.statics ?? NONE).some(s=>s.rule==='steward')).flatMap(o=>cages.get(o.card)??[]).reduce((n,c)=>n|c.colors,0):0;
      if(tazri || land) for(const u of p.board) { if(!ready(p,u) || u.attacking || u.card.colors || pool.some(s=>s.unit===u || s.item===u.card)) continue; if(land) pool.push({unit:u,colors:land,amount:1,spent:false}); else if(u.card.printedColors && u.card.prog?.actives.length) pool.push({unit:u,colors:0,amount:1,spent:false,only:{colors:u.card.printedColors,amount:1,filter:{types:['nothing'],able:{types:['creature']}}}}); } }
    if(p.scripted && limit==='none' && ruled(p,'architect')) for(const u of p.board) if(!u.tapped && !u.attacking && !pool.some(s=>s.unit===u || s.item===u.card) && (((u.card.printedColors ?? 0)&2) || bluing.get(u)===alive()[0]?.stats.turns+all[active].id)) pool.push({item:u.card,colors:0,amount:2,spent:false,only:{colors:0,amount:2,filter:{types:['artifact']}}});
    if(limit==='none' && p.treasures && !(p.scripted && ruled(p,'hoard'))) {
      const doubled=p.board.some(u=>u.card.name===goldspan && !u.card.proxy) || (p.scripted && ruled(p,'richTreasure')>0);
      for(let i=0;i<Math.min(100,p.treasures);i++)
        pool.push({colors:31,amount:doubled?2:1,oneColor:doubled,spent:false,treasure:true});
    }
    if(p.landLinks.size) for(let i=0;i<pool.length;i++) {
      const s=pool[i];
      if(s.spent || s.card?.kind!=='land') continue;
      const bonus:number[]=[]; let wide=false;
      for(const [aura,link] of p.landLinks) if(s.card===link.land && p.enchantments.includes(aura)) { bonus.push(...link.mana); if(link.wide) wide=true; }
      if(p.scripted) for(const [aura,link] of p.landLinks) if(s.card===link.land && aura.prog?.statics.some(t=>t.rule==='elfMana')) { const n=alive().reduce((k,q)=>k+q.board.filter(u=>is(q,u,'Elf')).length,0); for(const m of link.mana) bonus.splice(bonus.indexOf(m),1); for(let j=0;j<Math.min(n,60);j++) bonus.push(16); }
      if(bonus.length || wide) pool[i]={...s,original:s.original??s,...(wide && s.colors?{colors:31}:{}),...(bonus.length?{bonus}:{})};
    }
    if(p.scripted && ruled(p,'tokenMana')) { const n=ruled(p,'tokenMana'); for(let i=0;i<pool.length;i++) { const s=pool[i], c=s.item??s.card??s.unit?.card; if(!s.spent && s.colors && (s.treasure || (c?.phantom && c.artifact))) pool[i]={...s,original:s.original??s,bonus:[...(s.bonus??[]),...Array<number>(n).fill(s.colors)]}; } }
    const more=p.scripted?[ruled(p,'landMana')+all.reduce((n,q)=>n+(q.out?0:ruled(q,'flare')),0),ruled(p,'rockMana')]:[0,0];
    if(p.scripted && ruled(p,'dorkMana')) { const n=ruled(p,'dorkMana'); for(let i=0;i<pool.length;i++) { const s=pool[i]; if(s.unit && !s.spent && s.colors) pool[i]={...s,bonus:[...(s.bonus??[]),...Array(n).fill(16)]}; } }
    if(p.scripted && ruled(p,'willow')) for(let i=0;i<pool.length;i++) { const s=pool[i]; if(s.card?.kind==='land' && !s.spent && s.colors && p.board.some(u=>u.woken===s.card)) pool[i]={...s,original:s.original??s,bonus:[...(s.bonus??[]),...Array(ruled(p,'willow')).fill(16)]}; }
    if(p.scripted && ruled(p,'prism')) for(let i=0;i<pool.length;i++) if(pool[i].colors && pool[i].colors!==31) pool[i]={...pool[i],...(pool[i].unit || pool[i].treasure || p.floating.includes(pool[i])?{}:{original:pool[i].original??pool[i]}),colors:31};
    const times=2**ruled(p,'twiceMana')*3**ruled(p,'thriceMana'), waste=ruled(p,'wasteMana'), wastes=ruled(p,'wasteLand'), thrice=ruled(p,'basicThrice'), plus=alive().reduce((n,q)=>n+ruled(q,'basicPlus'),0), every6=alive().reduce((n,q)=>n+ruled(q,'landPlus')+(ruled(q,'landPlusIf') && q.board.some(u=>u.tapped && u.card.name==='Barbflare Gremlin')?1:0),0);
    if(more[0] || more[1] || times>1 || thrice || plus || every6 || wastes || waste || lands.length) for(let i=0;i<pool.length;i++) {
      const s=pool[i], land=s.card?.kind==='land', tripled=times*(land && thrice && s.card!.basic?3**thrice:1)+(land && s.card!.basic?plus:0)+(land?every6:0), n=more[land?0:1]+(tripled>1?s.amount*(tripled-1):0);
      const plenty=[...(land?lands.filter(l=>(s.card!.typed|types)&l.type).map(l=>l.color):[]),...((waste || (land && wastes)) && s.colors===32?Array(waste+(land?wastes:0)).fill(32):[])];
      if((!n && !plenty.length) || s.spent || s.activation || !s.colors || p.floating.includes(s)) continue;
      pool[i]={...s,...(s.unit || s.treasure?{}:{original:s.original??s}),bonus:[...(s.bonus??[]),...Array(n).fill(s.colors),...plenty]};
    }
    if(p.scripted) for(const {card} of standing(p)) if((card.prog?.statics ?? NONE).some(s=>s.rule==='sunMana')) { const bit=tintOf(p,card); for(let i=0;i<pool.length;i++) { const s=pool[i]; if(s.card?.kind==='land' && !s.spent && !s.activation && !p.floating.includes(s) && s.colors&bit) pool[i]={...s,original:s.original??s,bonus:[...(s.bonus??[]),bit]}; } }
    const price=(s:typeof pool[number])=>s.lifeCost || (s.pain?0.5:s.burn?0.7:0);
    if(all.some(q=>q.scripted && !q.out && ruled(q,'sphere'))) for(let i=0;i<pool.length;i++) { const s=pool[i]; if(s.card?.kind==='land' && !p.floating.includes(s) && s.amount+(s.bonus?.length??0)>1) pool[i]={...s,original:s.original??s,amount:1,colors:32,bonus:undefined,oneColor:undefined}; }
    if(risk || pool.some(s=>s.burn)) pool.sort((a,b)=>price(a)-price(b));
    return pool;
  }
  function leftovers(pool:Source[],plan:Payment):Source[] {
    return unspentColors(pool,plan).map(colors=>({colors,amount:1,spent:false}));
  }
  // No unused mana crosses a phase or turn boundary. Untapped sources remain available.
  const landTaps:[Player,Piece[]][]=[];
  function spend(p:Player,pool:ReturnType<typeof available>,plan:Payment) {
    if(tapwatch.fn && all.some(q=>!q.out && q.scripted && ruled(q,'landwatch'))) { const tappedLands=[...new Set([...plan.used].map(i=>(pool[i].card ?? (pool[i].original as {card?:Piece}|undefined)?.card)).filter((c):c is Piece=>c?.kind==='land'))]; if(tappedLands.length) landTaps.push([p,tappedLands]); }
    if(p.scripted) { const barbs=alive().reduce((n,q)=>n+(q.scripted?ruled(q,'barbs'):0),0); const fires=alive().reduce((n,q)=>n+(q.scripted?ruled(q,'barbsNon'):0),0); if(fires) { const k=new Set([...plan.used].map(i=>pool[i]).filter(s=>{ const c=(s.card ?? (s.original as {card?:Piece}|undefined)?.card); return c?.kind==='land' && !c.basic; })).size; if(k) { log(p.id+' takes '+k*fires+' for tapping nonbasic lands.'); drain(p,k*fires,'tapping lands'); } } if(barbs) { const k=new Set([...plan.used].map(i=>pool[i]).filter(s=>(s.card ?? (s.original as {card?:Piece}|undefined)?.card)?.kind==='land')).size; if(k) { log(p.id+' takes '+k*barbs+' for tapping lands.'); drain(p,k*barbs,'tapping lands'); } } }
    if(rivals(p).some(q=>q.scripted && ruled(q,'nabber'))) { const thief=rivals(p).find(q=>q.scripted && ruled(q,'nabber'))!; for(const c of new Set([...plan.used].map(i=>pool[i].card ?? (pool[i].original as {card?:Piece}|undefined)?.card))) if(c?.artifact && c.kind!=='resource') decoy.owed.push(()=>text.nab(thief,p,c)); }
    if(plan.life) drain(p,plan.life,'mana payment');
    p.did.expended+=Math.max(0,[...plan.used].reduce((n,i)=>n+(pool[i].amount??1),0)-leftovers(pool,plan).length);
    p.floating.push(...leftovers(pool,plan));
    let spentTokens=0;
    const burnt:Unit[]=[], bent:Unit[]=[], after:(()=>void)[]=[];
    // A Druid can supply a second tap only by paying the counter cost.
    for (const index of plan.used) {
      const s=pool[index], more=s.other && (plan.alternatives?.includes(index) || (!!s.activation && !!plan.taps?.some(t=>t.index===index)))?s.other:s.then;
      if(more) after.push(more);
      if(s.then && s.burn && !s.unit) continue;
      if(s.original) s.original.spent=true;
      if(s.card?.name===henge) gainLife(p,2);
      if(s.card?.entry==='orchard') {
        const enemy=targetable(p).sort((a,b)=>strength(a)-strength(b))[0];
        if(enemy) {
          createBodies(enemy,1,{...creatureToken('Spirit',1,''),printedColors:0});
          log(enemy.id+' creates a colorless Spirit from '+s.card.name+'.');
        }
      }
      if(s.item) { tappedArtifacts.add(s.item); const u=p.board.find(u=>u.card===s.item); if(u) { u.tapped=true; bent.push(u); } }
      else if(s.treasure) { loseTreasure(p); spentTokens++; if(p.watching) text.fire('sacrifice',{p,piece:coin}); }
      else if(s.unit) {
        if(s.unit.card.entry==='devoted' && s.unit.tapped) {
          s.unit.plus-=counterFactor(p);
          log(p.id+' puts a −1/−1 counter on Devoted Druid to untap it.');
        }
        if(s.burn) { burnt.push(s.unit); continue; }
        s.unit.tapped=true; bent.push(s.unit);
        if(p.scripted && s.unit.card.kind==='body' && ruled(p,'tyvar') && fed.get(s.unit)!==p.did) { fed.set(s.unit,p.did); const n=(s.amount+(s.bonus?.length??0))*growthFactor(p); s.unit.plus+=n; log(s.unit.card.name+' gets '+n+' +1/+1 counter'+(n===1?'':'s')+' for its mana.'); }
        if(s.food) {
          const i=p.artifacts.indexOf(s.food);
          if(i>=0) {
            p.artifacts.splice(i,1);
            p.stats.sacrifices++; spentTokens++;
            log(p.id+' sacrifices Food for Gilded Goose mana.');
          }
        }
        if(s.card?.entry==='drum') log(p.id+' taps '+s.unit.card.name+' with Springleaf Drum.');
      }
      else if(s.card?.name==='Lotus Petal') {
        s.spent=true;
        p.sources=p.sources.filter(x=>x!==s);
        leave(p,s.card);
      } else s.spent=true;
    }
    batTriggers(p,spentTokens);
    for(const u of burnt) if(p.board.includes(u)) sacrifice(p,u,'mana');
    for(const act of after) if(!p.out) act();
    if(p.watching && !p.out) for(const u of bent) if(p.board.includes(u)) text.fire('tapped',{p,unit:u});
    for(const tap of plan.taps??[]) {
      const s=pool[tap.index];
      const symbol=hues.filter(bit=>bit&tap.colors).map(bit=>'WUBRG'[Math.log2(bit)]).join('');
      log(p.id+' taps '+(s.card?.name??s.unit?.card.name)+' for '+(tap.pair?'':tap.amount+' ')+symbol+' mana.');
    }
    while(landTaps.length) { const [q,lands6]=landTaps.shift()!; tapwatch.fn?.(q,lands6); }
  }
  function payTax(p:Player,n:number,reason='') {
    const pool=available(p);
    // Keep enough mana for a follow-up play on our own turn.
    const usable=pool.reduce((a,s)=>a+capacity(s),0);
    if (usable<n+(p.index===active ? 3 : 1)) return false;
    const plan=payment(pool,[],n);
    if(!plan) return false;
    spend(p,pool,plan);
    log(p.id+' pays '+n+' mana'+reason+'.');
    return true;
  }
  function graveBody(p:Player) {
    return p.graveyard.filter(c=>c.kind==='body' && !c.proxy).sort((a,b)=>b.p+b.cost-a.p-a.cost)[0];
  }
  function selectionLand(p:Player,c:Piece) {
    if(c.entry==='mire' || (c.entry==='cottage' && p.sources.some(s=>s.card===c && !s.spent))) {
      const body=graveBody(p);
      if(body) recoverTop(p,body,c.name);
    }
    if(c.name===mosswort && !c.proxy && !p.out) {
      hidden.delete(c);
      const seen=p.library.splice(0,4);
      const best=seen.filter(x=>!x.proxy).sort((a,b)=>b.cost-a.cost)[0]??seen[0];
      if(best) {
        seen.splice(seen.indexOf(best),1);
        p.library.push(...shuffle(seen,p.rnd));
        p.exile.push(best);
        hidden.set(c,best);
        log(p.id+' hides one card under '+mosswort+'.');
      }
    }
    if(!p.out && c.entry==='sanctuary' && p.sources.some(s=>s.card===c && !s.spent)) {
      const card=recoveryCard(p,sanctuary);
      if(card) recoverTop(p,card,sanctuary);
    }
    if(p.out || (c.entry!=='scry' && c.entry!=='surveil')) return;
    const {moved}=arrangeTop(p,c.entry,1,!!count(p,maniac));
    const action=c.entry==='surveil'?'surveils':'scries';
    log(p.id+' '+action+' with '+c.name+' · '+(moved?(c.entry==='surveil'?'one to graveyard':'one to bottom'):'none moved')+'.');
  }
  function landfall(p:Player,land?:Piece) {
    p.did.landfell=true;
    if(p.watching) { text.newWave(); text.fire('enters',{p,piece:land??somewhere}); if(p.out || overflow) return; }
    const artifact=!!land?.artifact;
    const times=(name:string)=>triggerCount(p,name,artifact)*(1+ruled(p,'again lands'));
    for(const u of p.board) if(u.card.entry==='icetill' && !p.out) {
      const n=mill(p,repeats(p,u.card,artifact));
      log(p.id+' mills '+n+' with Icetill Explorer.');
    }
    const hydras=p.board.filter(u=>u.card.entry==='mossborn');
    const insects=p.board.filter(u=>u.card.name===swarm && !u.card.proxy);
    if(p.out) return;
    for(const u of p.board) if(u.card.name===mammoth && !u.card.proxy) {
      const bonus=2*repeats(p,u.card,artifact);
      u.boost+=bonus; u.defense+=bonus;
      log(mammoth+' gets +'+bonus+'/+'+bonus+' from landfall.');
    }
    if(insects.length) {
      const copy=p.lands>=6;
      createBodies(p,times(swarm),copy?scuteCopy(insects[0].card):creatureToken('Insect',1,''));
      log(p.id+' triggers Scute Swarm · '+(copy?'copies':'Insects')+'.');
    }
    const fields=p.sources.filter(s=>s.card.name===field && !s.card.proxy).length;
    if(fields && new Set(p.sources.filter(s=>s.card.kind==='land').map(s=>s.card.name)).size>=7) {
      createBodies(p,fields*(artifact?entryCount(p):1),creatureToken('Zombie',2,''));
      log(p.id+' triggers Field of the Dead.');
    }
    const avengers=times(avenger);
    for(let i=0;i<avengers;i++) for(const u of p.board) if(is(p,u,'Plant')) grow(p,u);
    for(let i=0;i<times('Rampaging Baloths');i++) token(p,'Beast',4);
    treasure(p,times('Tireless Provisioner'),'Tireless Provisioner');
    for(let i=0;i<times('Lotus Cobra');i++) {
      const needed=p.command.concat(p.hand).filter(c=>c.kind!=='land').flatMap(c=>c.needs)
        .flatMap(mask=>[1,2,4,8,16].filter(bit=>bit&mask));
      const pool=available(p);
      const supply=(bit:number)=>pool.filter(s=>!s.spent && (s.colors&bit)).length;
      const colors=needed.sort((a,b)=>supply(a)-supply(b))[0]??16;
      p.floating.push({colors,amount:1,spent:false});
      log(p.id+' adds one '+['white','blue','black','red','green'][Math.log2(colors)]+' mana with Lotus Cobra.');
    }
    for(let i=times('Evolution Sage');i>0;i--) proliferate(p,'Evolution Sage');
    for(let i=times('Tatyova, Benthic Druid');i>0 && !p.out;i--) {
      gainLife(p,1);
      draw(p,1);
      log(p.id+' gains 1 life and draws with Tatyova.');
    }
    for(let i=times('Aesi, Tyrant of Gyre Strait');i>0 && !p.out && p.library.length>1;i--) {
      draw(p,1);
      log(p.id+' draws with Aesi.');
    }
    for(const c of p.enchantments) if(c.entry==='retreat' && !p.out) {
      for(let i=artifact?entryCount(p):1;i>0;i--) {
        if(p.board.length<2) {
          createBodies(p,1,{...creatureToken('Cat Beast',2,''),printedColors:1,white:true});
          log(p.id+' creates a Cat Beast with '+c.name+'.');
        } else {
          for(const u of p.board) { grow(p,u); u.vigilant=true; }
          log(p.id+' gives counters and vigilance with '+c.name+'.');
        }
      }
    }
    for(const u of hydras) for(let i=repeats(p,u.card,artifact);i>0 && u.plus>0;i--) {
      const added=growthAmount(p)+(u.plus-1)*growthFactor(p);
      if(!Number.isSafeInteger(u.plus+added)) { loopLimit=true; return; }
      u.plus+=added;
      log(p.id+' doubles counters on Mossborn Hydra to '+u.plus+'.');
    }
    if(!land || p.out) return;
    const entering=p.sources.find(s=>s.card===land);
    if(!entering) return;
    if(land.entry.startsWith('district') && takeSource(p,entering,'graveyard')) {
      p.stats.sacrifices++;
      const found=findBasics(p,1,false,Number(land.entry.slice(8)),true,true);
      gainLife(p,1);
      log(p.id+' sacrifices '+land.name+' · '+(found||'no matching basic')+' · gains 1 life.');
    }
    if(land.entry==='lotus') {
      const lost=p.sources.filter(s=>s.card.kind==='land')
        .sort((a,b)=>Number(a===entering)-Number(b===entering) || Number(b.spent)-Number(a.spent)).slice(0,2);
      for(const s of lost) if(takeSource(p,s,'graveyard')) p.stats.sacrifices++;
      log(p.id+' sacrifices '+lost.map(s=>s.card.name).join(' and ')+' for '+land.name+'.');
    }
  }
  function findBasics(p:Player,n:number,toHand=false,types=0,tapped=true,basicOnly=false) {
    const names:string[]=[], entered:Piece[]=[];
    for (let i=0;i<n;i++) {
      const options=p.library.filter(c=>c.kind==='land' && (!basicOnly || c.basic) && (types ? !!(c.typed & types) : c.basic));
      const land=options.find(c=>!(c.colors & p.types)) ?? options[0];
      if (!land) break;
      p.library.splice(p.library.indexOf(land),1);
      if (toHand && i===1) p.hand.push(land);
      else { source(p,land,rivals(p).length,tapped); entered.push(land); }
      names.push(land.name);
    }
    p.library=shuffle(p.library,p.rnd);
    for(const c of entered) { selectionLand(p,c); landfall(p,c); }
    p.stats.searched++;
    return names.join(', ');
  }
  /** Damage to a player, after whatever doubles or adds to it. */
  function scorch(p:Player,q:Player,n:number,why:string,source:Pick<Piece,'kind'|'printedColors'>) {
    const dealt=p.scripted || q.scripted?amped(p,source as Piece,n,q,false):n;
    if(dealt!==n) log(why+' deals '+dealt+' damage instead of '+n+'.');
    drain(q,dealt,why);
  }
  /** An opponent lost life on this player's turn: once a turn, they go faster. */
  function rev(q:Player) {
    for(const x of rivals(q)) if(x.turn && x.speed>0 && x.speed<4 && !x.did.revved) { x.did.revved=true; x.speed++; log(x.id+"'s speed goes up to "+x.speed+'.'); }
  }
  function drain(q:Player,n:number,why:string) {
    if(steady(q)) return;
    if(n>0 && q.scripted && q.life<=0 && ruled(q,'unlife')) { addPoison(q,q,n); log(q.id+' gets '+n+' poison instead.'); checkPoison(); return; }
    if(n>0 && q.scripted) for(const x of rivals(q)) if(x.turn) n*=2**ruled(x,'bleed2');
    if(n>0 && q.scripted) n*=2**ruled(q,'bleedMe');
    q.life-=n;
    if(n>0) { q.did.lost=true; q.did.drained+=n; rev(q); }
    if (q.life<=0) lose(q,why);
    if(n>0 && q.watching) text.fire('loses',{p:q,amount:n});
  }
  const ayara='Ayara, First of Locthwain';
  function siphon(p:Player,n:number,why:string,target?:Player) {
    if(!n || p.out || alive().length<2) return;
    gainLife(p,n);
    for(const q of target?[target]:rivals(p)) {
      if(steady(q) || (why==='Vindictive Vampire' && protectedPlayers.has(q))) continue;
      p.stats.drained+=n;
      drain(q,n,why);
    }
    if(why==='Vindictive Vampire') {
      log(p.id+' gains '+n+' life with '+why+' and deals '+n+' damage to each unprotected opponent.');
      return;
    }
    log(p.id+' gains '+n+' life with '+why+' · '+(target?target.id:'each opponent')+' loses '+n+'.');
  }
  // Capture observers and last known power before moving any simultaneous deaths.
  const redSource={kind:'enchantment' as const,printedColors:8};
  const copied=new WeakMap<Piece,number>();
  /** A spell that has flashback for the rest of the turn. */
  const recalled=new Map<Player,Piece>(), foreseen=new Map<Player,number>(), overtures: {p:Player;c:Piece}[]=[];
  const compelled=new Map<Player,number>(), heldItems=new WeakSet<Piece>();
  let morbid=false, monarch:Player|undefined, walkerNow:Piece|undefined, pursed:{p:Player;at:string}|undefined, gemNow:{b:number;at:string}|undefined;
  const turnNow=()=>active+':'+all[active].stats.turns;
  compelledNow=(p)=>compelled.get(p)===p.stats.turns;
  const chosenX=new WeakMap<Piece,number>(), lore=new WeakMap<Piece,number>();
  const coin={...resource('Food'),name:'Treasure',subtypes:['Treasure']}, somewhere={...creatureToken('Land',0,''),kind:'land',subtypes:[]};
  function deaths(batch:{p:Player;u:Unit}[]) {
    // Some creatures are exiled instead of dying.
    if(all[0].scripted || batch.some(x=>x.u.doomed || x.u.card.prog?.fleeting)) for(const x of batch.slice()) if(!x.u.token && x.p.board.includes(x.u) && (x.u.doomed || x.u.card.prog?.fleeting || x.u.hurtBy?.some(c=>c.prog?.sears) || rivals(x.p).some(q=>ruled(q,'banish')))) {
      batch=batch.filter(y=>y!==x); remove(x.p,x.u,'exile'); log(x.u.card.name+' is exiled instead of dying.'); if(rivals(x.p).some(q=>ruled(q,'banish'))) text.fire('banished',{p:x.p,piece:x.u.card});
    }
    // A Throne dying in the same batch still sees death triggers.
    const multiplicity=new Map<Unit,number>();
    for(const p of alive()) for(const u of p.board) multiplicity.set(u,repeats(p,u.card)+ruled(p,'again dies'));
    const observers=alive().map(p=>({p,memorials:copies(p,bastion),watch:p.board.filter(u=>u.card.entry==='elas' || u.card.entry==='celebrant' || [konrad,plunderer,opportunist,'Blood Artist','Falkenrath Noble','Zulaport Cutthroat','Vindictive Vampire'].includes(u.card.name))}));
    const scripts=all[0].watching?alive().flatMap(q=>[...own(q)].filter(o=>o.card.prog?.triggers.some(t=>t.on==='dies')).map(o=>({q,o}))):[];
    const worn=scripts.length || all[0].watching?new Map(batch.map(({u})=>[u,u.equipment.concat(u.auras).filter(c=>c.prog?.triggers.some(t=>t.on==='wearerDies'))])):undefined;
    // Snapshot replacement effects before moving any part of a simultaneous wipe.
    const replaced=new Set(all.filter(voidActive));
    const fallen=batch.map(({p,u})=>({p,u,size:power(p,u),clamps:u.equipment.filter(c=>c.name==='Skullclamp').length}))
      .filter(({p,u})=>{
        const card=u.hiddenCard??u.card.front??u.card;
        const owner=owners.get(card)??p;
        if(u.token?!noGraves():!replaced.has(owner)) return true;
        remove(p,u,'exile');
        if(!walkedOver(owner)) log(card.name+' is exiled instead of dying.');
        else if(!card.cmd) {
          voidCards.add(card);
          log(voidwalker+' exiles '+owner.id+'’s '+card.name+' with a void counter.');
        }
        return false;
      });
    if(fallen.length) morbid=true;
    for(const {p,u,size} of fallen) { p.stats.deaths++; p.did.died=true; p.did.deaths++; u.last=size; const fell=u.hiddenCard??u.card.front??u.card; if(p.watching && !u.token && !fell.phantom) (p.did.late??=[]).push({c:fell,from:'play'}); remove(p,u); }
    if(fallen.length) for(const q of alive()) for(const market of q.enchantments) if(market.entry==='blackMarket') {
      const n=(charges.get(market)??0)+fallen.length*counterFactor(q);
      charges.set(market,n);
      log(q.id+' has '+n+' charge counters on Black Market.');
    }
    return () => {
      if(worn) {
        text.newWave();
        for(const {p,u} of fallen) {
          if(scripts.length) text.fire('dies',{p,unit:u},scripts);
          for(const c of worn.get(u) ?? []) text.fire('wearerDies',{p,unit:u,piece:c},[{q:p,o:{card:c}}]);
          const back=u.card.prog?.persist ?? (p.scripted && has(u,'undying')?'plus':p.scripted && has(u,'persist')?'minus':undefined), owner=owners.get(u.card)??p;
          if(u.card.prog?.endures && !u.token && owner.graveyard.includes(u.card) && !owner.out && !overflow) {
            owner.graveyard.splice(owner.graveyard.indexOf(u.card),1);
            graveExit(owner,[u.card]);
            const stone=u.card.prog.endures==='artifact';
            u.card.kind='enchantment';
            (stone?owner.artifacts:owner.enchantments).push(u.card);
            log(u.card.name+(stone?' returns as an artifact.':' returns as an enchantment.'));
            came(owner,u.card);
          }
          if(back && !u.token && (back==='plus'?u.plus<=0:u.plus>=0) && owner.graveyard.includes(u.card) && !owner.out && !overflow) {
            owner.graveyard.splice(owner.graveyard.indexOf(u.card),1);
            graveExit(owner,[u.card]);
            chosenX.delete(u.card);
            enter(owner,u.card);
            const again=owner.board.find(x=>x.card===u.card);
            if(again) again.plus+=back==='plus'?growthAmount(owner):-1;
            log(u.card.name+' returns with '+(back==='plus'?'a +1/+1':'a −1/−1')+' counter.');
          }
        }
      }
      for(const {p,memorials} of observers) if(memorials) siphon(p,memorials*fallen.filter(d=>d.p===p).length,bastion);
      for(const {p,watch} of observers) for(const u of watch) for(let i=multiplicity.get(u)!;i>0;i--) {
        if(p.out || alive().length<2) continue;
        const name=u.card.name;
        if(u.card.entry==='elas') {
          const n=fallen.filter(d=>d.p===p && d.u!==u).length;
          if(n) {
            for(const q of rivals(p)) if(!steady(q)) { p.stats.drained+=n; drain(q,n,name); }
            log(p.id+' triggers '+name+' · each opponent loses '+n+'.');
          }
        } else if(name===konrad) {
          konradDamage(p,fallen.filter(d=>d.u!==u).length);
        } else if(name===plunderer) {
          treasure(p,fallen.filter(d=>d.p===p && d.u!==u).length,name);
        } else if(name===opportunist) {
          if(fallen.some(d=>d.u!==u)) once(p,u);
        } else if(name==='Blood Artist' || name==='Falkenrath Noble') {
          const target=weakestTarget(p);
          if(target) siphon(p,fallen.length,name,target);
        } else {
          siphon(p,fallen.filter(d=>d.p===p && (name==='Zulaport Cutthroat'||u.card.entry==='celebrant'||d.u!==u)).length,name);
        }
      }
      for(const {p,u,size,clamps} of fallen) if(!p.out && alive().length>1) {
        if(u.card.entry==='skulker' && u.plus>0) {
          const n=u.plus*multiplicity.get(u)!;
          createBodies(p,n,{...creatureToken('Squid',1,'islandwalk'),printedColors:2});
          log(p.id+' creates Squid tokens with Chasm Skulker.');
        }
        if(u.reborn) {
          const card=u.hiddenCard??u.card.front??u.card;
          const owner=owners.get(card)??p;
          if(owner.graveyard.includes(card)) {
            if(card.kind==='body') { const back=u.comeback; log((back?.why??rebirth)+recover(owner,card,[card],true,back?.tapped??true)+(back && !back.tapped?'.':' tapped.')); const now=back?.plus?owner.board.find(x=>x.card===card):undefined; if(now) for(let i=0;i<back!.plus;i++) grow(owner,now); if(back?.gold) treasure(owner,1,back.why); }
            else if(card.kind==='rock' || card.kind==='land') {
              owner.graveyard.splice(owner.graveyard.indexOf(card),1);
              if(card.kind==='land') putLand(owner,card,false,'',true);
              else source(owner,card,rivals(owner).length,true);
            } else if(!card.spell) placePermanent(owner,card,owner.graveyard);
          }
        }
        if(clamps) {
          draw(p,2*clamps);
          log(p.id+' triggers Skullclamp when '+u.card.name+' dies.');
        }
        for(let i=multiplicity.get(u)!;i>0 && !p.out;i--) {
          if(u.card.name==="Stitcher's Supplier") mill(p,3);
          if(u.card.name==='Crow of Dark Tidings') mill(p,2);
          if(!u.card.proxy && artifactFinders.includes(u.card.name)) returnToHand(p,u.card);
          if(u.card.name==='Solemn Simulacrum' && p.library.length) draw(p,1);
          if(u.card.name===vitality && !u.card.proxy && p.graveyard.includes(u.card)) {
            p.graveyard.splice(p.graveyard.indexOf(u.card),1);
            graveExit(p,[u.card]);
            enchant(p,u.card);
            log(vitality+' returns as a noncreature enchantment.');
          }
          if(u.card.name==='Conclave Mentor') gainLife(p,size);
          if(u.card.name==='Blightbelly Rat') proliferate(p,u.card.name);
          if(u.card.select?.when==='death') select(p,u.card);
          if(u.card.benefit?.when==='death') benefit(p,u.card);
          if(!u.hiddenCard && u.card.creates?.when==='death') printTokens(p,u.card);
          if(u.card.name==='Doomed Dissenter') token(p,'Zombie',2);
          if(u.card.name==='Nested Shambler') make(p,size,'Squirrel');
        }
      }
    };
  }
  // Umbra armor replaces destruction only. Zero toughness and sacrifices bypass it.
  function destroyed(batch:{p:Player;u:Unit}[]) {
    return batch.filter(({p,u})=>{
      if(tough(p,u)<=0) return true;
      const guard=u.marks?.indexOf('shield') ?? -1;
      if(guard>=0) { u.marks!.splice(guard,1); u.damage=0; u.fatal=false; p.stats.saved++; log(u.card.name+' loses a shield counter instead of being destroyed.'); return false; }
      if(u.plus>0 && p.scripted && u.card.name!=='Dr. McCoy, Surly Surgeon' && ruled(p,'mccoy')) { u.plus=0; u.damage=0; u.fatal=false; p.stats.saved++; log('Dr. McCoy patches up '+u.card.name+'.'); return false; }
      const scorchedOut=u.gained?.includes('no regen'), saver=u.braced && !scorchedOut?'regeneration':text.rescue(p,u);
      if(saver) { if(!u.braced && u.damage<tough(p,u)+9) u.tapped=u.tapped || p.index!==active; u.braced=false; u.damage=0; u.fatal=false; p.stats.saved++; log(p.id+' saves '+u.card.name+' with '+saver+'.'); return false; }
      const regen=u.card.prog?.regen ?? (p.scripted?lentTo(p,{card:u.card,unit:u}).find(l=>l.regen)?.regen:undefined), self={card:u.card,unit:u};
      if(regen && !scorchedOut && bill(p,regen,self)) {
        const b=bill(p,regen,self)!;
        spend(p,b.pool,b.plan);
        u.tapped=true; u.damage=0; u.fatal=false; p.stats.saved++;
        log(p.id+' regenerates '+u.card.name+'.');
        return false;
      }
      const i=u.auras.findIndex(c=>auraInfo(c).keywords.includes('umbra armor'));
      if(i<0 && p.scripted && u.auras.length && ruled(p,'umbral')) { const [a]=u.auras.splice(0,1); dropAura(p,a); u.damage=0; u.fatal=false; log(a.name+' is destroyed instead of '+u.card.name+'.'); return false; }
      if(i<0) return true;
      const [shield]=u.auras.splice(i,1);
      dropAura(p,shield);
      u.damage=0;
      u.fatal=false;
      p.stats.saved++;
      log(p.id+' saves '+u.card.name+' with '+shield.name+'.');
      return false;
    });
  }
  let bonds=0; const leases:{c:Piece;by:Piece;from:Player;to:Player}[]=[];
  /** Creatures held only for as long as something else is there go home when it isn't. */
  function release() {
    for(const l of leases.slice()) if(l.to.out || ![...own(l.to)].some(o=>o.card===l.by)) { leases.splice(leases.indexOf(l),1); if(l.from.out || l.to.out) continue; for(const zone of ['artifacts','enchantments','loose'] as const) { const i=l.to[zone].indexOf(l.c); if(i>=0) { l.to[zone].splice(i,1); l.from[zone].push(l.c); log(l.from.id+' gets '+l.c.name+' back.'); } } const s=l.to.sources.findIndex(s=>s.card===l.c); if(s>=0 && l.c.kind!=='land') { l.from.sources.push(...l.to.sources.splice(s,1)); log(l.from.id+' gets '+l.c.name+' back.'); } }
    for(const p of all) for(const u of p.board.slice()) if(u.bond) {
      const {by,from}=u.bond;
      if(!p.out && (p.board.some(b=>b.card===by) || p.enchantments.includes(by) || p.artifacts.includes(by) || p.loose.includes(by) || p.walkers.some(w=>w.card===by) || p.board.some(b=>b.equipment.includes(by)))) continue;
      u.bond=undefined; if(from.out || !p.board.includes(u)) continue;
      p.board.splice(p.board.indexOf(u),1); p.loose.push(...u.equipment.splice(0));
      u.controller=from; u.identity=from.identity; u.sick=true; u.attacking=false; from.board.push(u);
      log(from.id+' gets '+u.card.name+' back.');
    }
  }
  /** The legend rule: of two with one name, the lesser goes. */
  function second(p:Player,u:Unit) {
    if(!u.card.legendary) return false;
    const rank=(v:Unit)=>(v.card.cmd || v.card.front?.cmd?1000:0)+(v.token?0:100)+v.plus+v.equipment.length+v.auras.length;
    let seen=false;
    for(const v of p.board) { if(v===u) { seen=true; continue; } if(v.card.legendary && v.card.name===u.card.name && (rank(v)>rank(u) || (rank(v)===rank(u) && !seen))) return !ruled(p,'twins'); }
    return false;
  }
  const shelves=new WeakMap<Player,Set<Piece>>();
  // Cards that were not in a library a moment ago and are now: one event however many there are.
  const shelved=()=>{ if(!cares('libraried')) return; let any=false; for(const p of all) { if(p.out) continue; const had=shelves.get(p); if(had && p.library.some(c=>!had.has(c))) any=true; shelves.set(p,new Set(p.library)); } if(any) text.fire('libraried',{p:all[active]}); };
  function casualties(initial:{p:Player;u:Unit}[]=[],combatTarget?:Player) {
    while(homing10.length) { const q=homing10.pop()!; if(!q.out && all.includes(q)) text.bounced(q); }
    shelved();
    if(decoy.owed.length) for(const act of decoy.owed.splice(0)) act();
    if(bonds) release();
    for(const p of all) if(p.did.suffered && !p.out) { const n=p.did.suffered; p.did.suffered=undefined; mill(p,Math.min(n,p.library.length)); log(p.id+' mills '+n+' instead of taking damage.'); }
    for(const p of all) if(p.did.skinned && !p.out) { const n=p.did.skinned; p.did.skinned=undefined; for(const q of rivals(p)) mill(q,n); log('Instead of '+n+' damage, each opponent of '+p.id+' mills '+n+'.'); }
    initial=initial.filter(x=>x.p.board.includes(x.u));
    const pending=initial.length?[deaths(initial)]:[];
    // Losing a lord can make previously nonlethal damage lethal.
    while(true) {
      for(const q of alive()) if(q.landLinks.size) shedAuras(q);
      const dead=alive().flatMap(p=>p.board.filter(u=>tough(p,u)<=0 || second(p,u) ||
        (!has(u,'indestructible') && (u.fatal || u.damage>=(p.scripted && ruled(p,'mighty')?Math.max(1,power(p,u)):tough(p,u))))).map(u=>({p,u})));
      for(const {p,u} of dead) if(u.card.legendary && tough(p,u)>0 && !u.damage && second(p,u)) log('The legend rule: '+p.id+' keeps one '+u.card.name+'.');
      if(!dead.length) { if(spared) for(const q of alive()) if(q.life<=0 && !ruled(q,'deathless')) lose(q,'no life left'); break; }
      for(const {p,u} of dead) if(u.damage>tough(p,u) && tough(p,u)>0) for(const q of all) if(q!==p) overkill.add(q.did);
      const fallen=destroyed(dead);
      if(fallen.length) pending.push(deaths(fallen));
    }
    if(combatTarget) {
      if(combatTarget.poison>=poisonLimit) lose(combatTarget,'10 poison counters');
      else if([...combatTarget.taken.values()].some(n=>n>=21)) lose(combatTarget,'21 commander damage');
      else if(combatTarget.life<=0) lose(combatTarget,'combat damage');
    }
    // Animate Dead tracks the specific permanent it returned. A creature
    // leaving alongside its Aura is already gone and cannot be sacrificed.
    for(const p of alive()) for(const u of p.board.slice()) {
      if(u.annexed && !u.auras.includes(u.annexed)) {
        u.annexed=undefined;
        const q=owners.get(u.card.front??u.card) ?? owners.get(u.card);
        if(q && q!==p && !q.out) { p.board.splice(p.board.indexOf(u),1); p.loose.push(...u.equipment.splice(0)); u.controller=q; u.identity=q.identity; u.sick=true; q.board.push(u); log(q.id+' gets '+u.card.name+' back.'); }
      }
      if(u.animation && !u.auras.includes(u.animation) && p.board.includes(u)) {
        u.animation=undefined;
        sacrifice(p,u,animateDead);
      }
    }
    // A creature that was an Equipment is one again once nobody carries it.
    for(const p of alive()) if(p.scripted) for(const c of p.loose.slice()) if(c.kind==='body') { p.loose.splice(p.loose.indexOf(c),1); const u=bodyFor(p,c,true); u.plus=text.counted(c); p.board.push(u); log(c.name+' is a creature again.'); }
    for(const resolve of pending) resolve();
    if(held.length) releaseHeld();
    if(departed.length) farewell();
  }
  function fodder(p:Player,black=false) {
    const score=(u:Unit)=>['Doomed Dissenter','Nested Shambler','Gravecrawler',"Stitcher's Supplier"].includes(u.card.name)?-3:
      u.token?-1:power(p,u)+tough(p,u);
    return p.board.filter(u=>!u.card.cmd && (!black || u.card.black) &&
      ![ayara,'Blood Artist','Zulaport Cutthroat','Vindictive Vampire','Falkenrath Noble','Carrion Feeder'].includes(u.card.name))
      .sort((a,b)=>score(a)-score(b))[0];
  }
  /** The end step is happening. */
  let closing=false;
  function sacrifice(p:Player,u:Unit,why:string) {
    if(!p.board.includes(u)) return;
    if((closing || parting) && u.token && p.scripted && ruled(p,'multiplied')) return;
    if(u.card.prog?.statics.some(s=>s.keys?.includes('unsacrificed'))) { log(u.card.name+' can\'t be sacrificed.'); return; }
    if(closing && u.token && p.turn && p.scripted && u.card.subtypes.includes('Warrior') && ruled(p,'standfast')) { log(u.card.name+' can\'t be sacrificed.'); return; }
    p.stats.sacrifices++;
    if(u.token) batTriggers(p,1);
    const last=p.watching?power(p,u):0;
    casualties([{p,u}]);
    log(p.id+' sacrifices '+u.card.name+' for '+why+'.');
    if(p.watching) { u.last=last; if(u.card.prog?.triggers.some(t=>t.on==='sacrifice' && t.self)) text.fire('sacrifice',{p,unit:u},[{q:p,o:{card:u.card,unit:u}}],true); text.fire('sacrifice',{p,unit:u}); }
  }
  /** Whether something here gains from its creatures dying, so that a sacrifice isn't just a loss. */
  const standingText=(p:Player)=>p.board.map(u=>u.card).concat(p.enchantments,p.artifacts).map(c=>c.said ?? '');
  /** Whether casting or playing something again and again hurts anybody. */
  const stings=(p:Player)=>standingText(p).some(t=>/whenever [^.]*(?:enters|cast)[^.]*(?:loses? \d+ life|deals? \d+ damage)/i.test(t));
  /** How many things make this player draw whenever they cast or play something. */
  const pulls=(p:Player)=>standingText(p).filter(t=>/whenever [^.]*(?:enters|cast)[^.]*,[^.]*\bdraws? (?:a|two) cards?/i.test(t) && !/you may (?:pay|draw)/i.test(t)).length;
  /** Kept alive by its last counter, or worth more with every one. */
  const brittle=(p:Player,u:Unit)=>tough(p,u)-u.damage<=1 || /double the number of \+1\/\+1 counters/i.test(u.card.said ?? '');
  function mourns(p:Player) {
    return p.board.map(u=>u.card).concat(p.enchantments,p.artifacts).some(c=>/whenever [^.]{0,70}\b(?:dies|die|is put into a graveyard from the battlefield|you (?:create or )?sacrifice|sacrifices?|is sacrificed)\b/i.test(c.said ?? ''));
  }
  function expendable(u:Unit) {
    return u.token || ['Doomed Dissenter','Nested Shambler',crawler,"Stitcher's Supplier"].includes(u.card.name);
  }
  function fireBallista(p:Player,u:Unit) {
    while(u.plus>0 && p.board.includes(u) && !p.out && alive().length>1 && !overflow) {
      const deadly=venom(p,u), infect=has(u,'infect'), linked=u.linked || has(u,'lifelink');
      const lethal=targetable(p).find(q=>infect?q.poison+u.plus>=poisonLimit:q.life<=u.plus && !steady(q));
      const targets=rivals(p).flatMap(q=>q.board.filter(x=>!has(x,'shroud') && !has(x,'hexproof') &&
        !has(x,'protection from creatures') && (!has(x,'indestructible') || infect || has(u,'wither')))
        .map(x=>({q,x,need:deadly && !has(x,'indestructible')?1:tough(q,x)-x.damage})));
      const pick=targets.filter(t=>t.need<=u.plus && (t.need<u.plus || t.x.card.cmd || power(t.q,t.x)>=3))
        .sort((a,b)=>power(b.q,b.x)-power(a.q,a.x))[0];
      const walker=rivals(p).flatMap(q=>q.walkers.filter(w=>w.loyalty<=u.plus && !permanentHex.has(w.card))
        .map(w=>({q,w})))[0];
      if(!lethal && !pick && !walker) break;
      u.plus--;
      const target=lethal?.id??pick?.x.card.name??walker!.w.card.name;
      const wither=infect || has(u,'wither');
      casualties();
      if(lethal) {
        if(infect) addPoison(p,lethal,1);
        else scorch(p,lethal,1,ballista,u.card);
        checkPoison();
      } else if(pick && pick.q.board.includes(pick.x)) {
        if(!payWard(p,pick.q,u.card,pick.x)) continue;
        if(wither) pick.x.plus-=counterFactor(pick.q);
        else pick.x.damage++;
        if(deadly) pick.x.fatal=true;
        casualties();
      } else if(!pick && walker && --walker.w.loyalty<=0) removeWalker(walker.q,walker.w);
      if(linked) gainLife(p,1);
      log(ballista+' removes a counter to deal 1 damage to '+target+'.');
    }
  }
  function activate(p:Player) {
    for(const u of p.board.slice()) if(u.card.name===ballista && !u.card.proxy) fireBallista(p,u);
    if(controls(p,bombardment)) {
      // Choose a legal target before paying, then let death triggers resolve.
      while(!p.out && alive().length>1 && !overflow) {
        const q=weakestTarget(p);
        const fuel=fodder(p);
        if(!q || !fuel || (!expendable(fuel) && q.life>1)) break;
        const victim=q.life===1?undefined:q.board.filter(u=>!has(u,'shroud') && !has(u,'hexproof') && !has(u,'indestructible') &&
          tough(q,u)-u.damage===1).sort((a,b)=>power(q,b)-power(q,a))[0];
        if(q.life>1 && !victim && !['Doomed Dissenter','Nested Shambler',crawler].includes(fuel.card.name)) break;
        sacrifice(p,fuel,bombardment);
        if(p.out || q.out) break;
        if(victim && q.board.includes(victim)) {
          if(!payWard(p,q,{...fuel.card,spell:false,name:bombardment},victim)) continue;
          victim.damage++;
          casualties();
          log(p.id+' deals 1 damage to '+victim.card.name+' with '+bombardment+'.');
        } else if(!victim) {
          scorch(p,q,1,bombardment,redSource);
          log(p.id+' deals 1 damage to '+q.id+' with '+bombardment+'.');
        }
      }
    }
    if(p.out || alive().length<2) return;
    const offering=p.sources.some(s=>s.card.name===market && !s.spent)?fodder(p):undefined;
    if(offering && expendable(offering) && (!offering.token || mourns(p)) && tapLand(p,market,0)) {
      sacrifice(p,offering,market);
      gainLife(p,1);
      log(p.id+' gains 1 life with High Market.');
    }
    if(p.out || alive().length<2) return;
    if(count(p,seer)) {
      const body=fodder(p);
      if(body && ((body.token && mourns(p)) || ['Doomed Dissenter','Nested Shambler','Gravecrawler'].includes(body.card.name)) &&
        body.card.name!==seer && p.library.length) {
        sacrifice(p,body,seer);
        if(!p.out && alive().length>1) {
          const {moved}=arrangeTop(p,'scry',1);
          log(p.id+' scries with Viscera Seer · '+moved+' to bottom.');
        }
      }
    }
    if(p.out || alive().length<2) return;
    const elder=p.board.find(u=>u.card.name==='Sakura-Tribe Elder');
    if(elder && p.library.some(c=>c.basic && c.kind==='land')) {
      sacrifice(p,elder,elder.card.name);
      if(!p.out) log(p.id+' finds '+findBasics(p,1)+' with Sakura-Tribe Elder.');
    }
    if(p.lands>=6 && p.hand.length<=2 && p.library.length>1) {
      const rock=p.sources.find(s=>s.card.name==="Commander's Sphere" || (!s.spent && s.card.name==='Mind Stone'));
      if(rock) {
        const mana=available(p).filter(s=>s!==rock);
        const pay=payment(mana,[],rock.card.name==='Mind Stone'?1:0);
        if(pay) {
          spend(p,mana,pay);
          p.sources.splice(p.sources.indexOf(rock),1);
          leave(p,rock.card);
          draw(p,1);
          log(p.id+' sacrifices '+rock.card.name+' to draw a card.');
        }
      }
    }
    const queen=p.board.find(u=>u.card.name===ayara && ready(p,u));
    const fuel=fodder(p,true);
    if(queen && fuel && p.library.length && (fuel.sick || fuel.token || power(p,fuel)<=2)) {
      queen.tapped=true;
      sacrifice(p,fuel,ayara);
      if(!p.out && alive().length>1) draw(p,1);
    }
    if(alive().length<2 || p.out) return;
    const feeder=p.board.find(u=>u.card.name==='Carrion Feeder');
    const snack=fodder(p);
    if(feeder && snack && ['Gravecrawler','Nested Shambler','Doomed Dissenter'].includes(snack.card.name) && alive().length>1) {
      sacrifice(p,snack,feeder.card.name);
      grow(p,feeder);
    }
    if(alive().length<2 || p.out) return;
    const lathril=p.board.find(u=>u.card.name==='Lathril, Blade of the Elves' && ready(p,u));
    const elves=p.board.filter(u=>u!==lathril && !u.tapped && is(p,u,'Elf'));
    if (lathril && elves.length>=10) {
      lathril.tapped=true;
      elves.slice(0,10).forEach(u=>u.tapped=true);
      gainLife(p,10);
      for (const q of rivals(p)) drain(q,10,'Lathril');
      log(p.id+' taps Lathril and ten other Elves. Each opponent loses 10 life.');
    }
    for(const u of p.board.slice()) if (u.card.name==='Krenko, Mob Boss' && ready(p,u)) {
      const n=tribe(p,'Goblin');
      u.tapped=true;
      make(p,n,'Goblin');
      log(p.id+' activates Krenko and creates '+(n*tokenFactor(p))+' Goblins.');
    }
  }
  function konradDamage(p:Player,n:number) {
    if(!n || p.out) return;
    for(const q of rivals(p)) if(!protectedPlayers.has(q) && !steady(q)) {
      p.stats.drained+=n;
      scorch(p,q,n,konrad,{kind:'body',printedColors:4});
    }
    log(p.id+' triggers '+konrad+' · '+n+' damage to each unprotected opponent.');
  }
  const buried=(n:number)=>{
    for(const p of alive()) konradDamage(p,n*triggerCount(p,konrad));
  };
  for(const p of all) p.onBuried=buried;
  /** These cards are leaving a graveyard this turn. */
  function risen(cards:Piece[]) { for(const c of cards) exhumed.set(c,all[active].stats.turns*8+active); }
  function graveExit(p: Player,cards:Piece[],watchers=triggerCount(p,konrad),tormods=triggerCount(p,'Tormod, the Desecrator')) {
    if(p.scripted && p.watching) text.leftGrave(p,cards);
    konradDamage(p,watchers*cards.filter(c=>c.kind==='body').length);
    risen(cards);
    if(p.watching && cards.length && !p.out) { text.newWave(); for(const c of cards) text.fire('unburied',{p,piece:c}); }
    if (!tormods || p.out || overflow) return;
    for(let i=tormods;i>0;i--) token(p,'Zombie',2,'',true);
    if(overflow) return;
    log(p.id+' creates tapped Zombie tokens with Tormod.');
  }
  function clearGrave(q: Player) {
    const cards=q.graveyard.splice(0);
    q.exile.push(...cards);
    if(cards.length) graveExit(q,cards);
    return cards.length;
  }
  function mostBuried(p: Player) {
    return targetable(p).sort((a,b)=>b.graveyard.length-a.graveyard.length)[0];
  }
  function recoverTop(p:Player,card:Piece,why:string) {
    const index=p.graveyard.indexOf(card);
    if(index<0) return;
    p.graveyard.splice(index,1);
    p.library.unshift(card);
    p.stats.recovered++;
    graveExit(p,[card]);
    log(p.id+' puts '+card.name+' on top with '+why+'.');
  }
  function recover(p: Player, c: Piece, selected: Piece[], battlefield: boolean, tapped=false) {
    const moved=selected.filter(x=>p.graveyard.includes(x));
    if(!moved.length) return '';
    for(const x of moved) p.graveyard.splice(p.graveyard.indexOf(x),1);
    // Moving both Victimize targets is one event. Check Tormod before creatures return.
    const tormods=triggerCount(p,'Tormod, the Desecrator'),watchers=triggerCount(p,konrad);
    if (battlefield) {
      risen(moved);
      const simultaneous=new Set(moved);
      for(const x of moved) enter(p,x,false,tapped,false,0,undefined,simultaneous);
      if(c.name==='Reanimate') drain(p,moved[0].cost,'Reanimate');
    } else p.hand.push(...moved);
    p.stats.recovered+=moved.length;
    if(!p.out) graveExit(p,moved,watchers,tormods);
    if(battlefield && !p.out) for(const x of moved) onEntry(p,x);
    return ' · returns '+moved.map(x=>x.name).join(' and ')+(battlefield?' to the battlefield':' to hand');
  }
  function massReturn(p:Player,c:Piece) {
    const exchange=c.name===livingDeath;
    const groups=alive().map(owner=>({
      owner,cards:owner.graveyard.filter(x=>x.kind==='body'),
      watchers:triggerCount(owner,konrad),tormods:triggerCount(owner,'Tormod, the Desecrator')
    }));
    for(const {owner,cards} of groups) {
      owner.graveyard=owner.graveyard.filter(x=>x.kind!=='body');
      if(exchange) owner.exile.push(...cards);
    }
    const fallen=exchange?alive().flatMap(q=>q.board.map(u=>({p:q,u}))):[];
    const sacrifices=fallen.map(({p:q,u})=>({q,token:u.token,bats:triggerCount(q,bats)}));
    for(const {q} of sacrifices) q.stats.sacrifices++;
    const died=fallen.length?deaths(fallen):undefined;
    const simultaneous=new Set(groups.flatMap(g=>g.cards));
    risen([...simultaneous]);
    const batch:(()=>void)[]=[], abilities:(()=>void)[]=[];
    for(const {owner,cards} of groups) {
      const controller=exchange?owner:p;
      for(const card of cards) {
        if(exchange) owner.exile.splice(owner.exile.indexOf(card),1);
        if(controller!==owner) owners.set(card,owner);
        enter(controller,card,false,false,false,0,batch,simultaneous);
        if(overflow) return;
        controller.stats.recovered++;
        abilities.push(()=>onEntry(controller,card));
      }
      if(cards.length) log(controller.id+' returns '+cards.map(x=>x.name).join(', ')+' from '+owner.id+'’s graveyard with '+c.name+'.');
    }
    for(const {owner,cards,watchers,tormods} of groups) if(cards.length) graveExit(owner,cards,watchers,tormods);
    for(const {q,token,bats:n} of sacrifices) if(token && n) batTriggers(q,1,n);
    died?.();
    for(const resolve of [...batch,...abilities]) {
      if(overflow || alive().length<2) return;
      resolve();
    }
    casualties();
  }
  function returnToHand(p:Player,c:Piece) {
    const target=returnCandidate(p,c);
    if(target) log(p.id+' · '+c.name+recover(p,c,[target],false)+'.');
  }
  function permanentTargetInGrave(p:Player,name:string) {
    return smallPermanents(p,name).find(x=>x.kind==='aura'?p.board.length>0:
      x.kind==='landAura'?!!landTarget(p,x):true);
  }
  function restorePermanent(p:Player,c:Piece,card=permanentTargetInGrave(p,c.name),copy=false) {
    if(!card || p.out || !p.graveyard.includes(card)) return false;
    const tormods=triggerCount(p,'Tormod, the Desecrator'),watchers=triggerCount(p,konrad);
    risen([card]);
    if(!placePermanent(p,card,p.graveyard,c.name===recommission)) return false;
    p.stats.recovered++;
    if(!p.out) graveExit(p,[card],watchers,tormods);
    log(p.id+' returns '+card.name+' to the battlefield with '+(copy?'a copy of ':'')+c.name+'.');
    casualties();
    return true;
  }
  function devotion(p:Player,black=false) {
    return (black?blackDevotion:blueDevotion)(permanents(p));
  }
  function emptyLibrary(p:Player) {
    const n=p.library.length;
    p.exile.push(...p.library.splice(0));
    log(p.id+' resolves '+consult+' naming a card absent from the deck and exiles '+n+' cards.');
  }
  function addPoison(p:Player,q:Player,n:number) {
    if(q.scripted && (ruled(q,'melira') || all.some(x=>!x.out && ruled(x,'solemn')))) return;
    if(q.scripted && ruled(q,'onePoison')) { if(cured.get(q)===all[active].did) return; cured.set(q,all[active].did); n=1; }
    q.poison+=n;
    if(q!==p) p.stats.poisonGiven+=n;
  }
  function checkPoison() {
    for(const q of alive()) if(q.poison>=poisonLimit) lose(q,'10 poison counters');
  }
  function construct(p:Player,card:Piece) {
    const land=p.sources.find(s=>s.card===card && !s.spent);
    if(!land || (chapters.get(card)??0)<2 || abilityLimit(p)==='all') return false;
    const pool=available(p).filter(s=>s.card!==card);
    const plan=payment(pool,[],2);
    if(!plan) return false;
    land.spent=true;
    spend(p,pool,plan);
    createBodies(p,1,{...creatureToken('Construct',0,''),artifact:true,craft:true,construct:true,printedColors:0});
    log(p.id+' creates a Construct with '+saga+'.');
    return true;
  }
  function advanceSaga(p:Player,card:Piece,amount:number) {
    const land=p.sources.find(s=>s.card===card);
    if(!land) return;
    const prior=chapters.get(card)??0;
    const next=Math.min(3,prior+amount);
    chapters.set(card,next);
    for(let i=prior+1;i<=next;i++) log(p.id+' reaches chapter '+i+' of '+saga+'.');
    if(next<3) return;
    // Use the previously granted ability while the final chapter is on the stack.
    if(prior>=2) construct(p,card);
    if(!land.spent && abilityLimit(p)==='none') {
      land.spent=true;
      p.floating.push({colors:32,amount:1,spent:false});
    }
    const found=p.library.filter(c=>c.smallArtifact && !c.proxy)
      .sort((a,b)=>Number(b.kind==='ring')-Number(a.kind==='ring') || b.cost-a.cost)[0];
    p.stats.searched++;
    if(found && placePermanent(p,found,p.library)) log(p.id+' finds '+found.name+' with '+saga+'.');
    else log(p.id+' finds no supported artifact with '+saga+'.');
    p.library=shuffle(p.library,p.rnd);
    if(takeSource(p,land,'graveyard')) {
      p.stats.sacrifices++;
      log(p.id+' sacrifices '+saga+'.');
    }
  }
  function proliferate(p:Player,source:string,twice=false) {
    if(p.out || alive().length<2) return;
    if(!twice && ruled(p,'proliferate2')) proliferate(p,source,true);
    p.stats.proliferations++;
    for(const s of p.sources.slice()) if(s.card.entry==='hourClock' && charges.get(s.card)) hour(p,s.card);
    for(const card of p.enchantments) if(card.entry==='blackMarket' && charges.get(card))
      charges.set(card,charges.get(card)!+counterFactor(p));
    for(const s of p.sources.slice()) if(chapters.has(s.card)) advanceSaga(p,s.card,counterFactor(p));
    for(const s of p.sources) if(s.card.name===chalice && s.amount) {
      s.amount+=counterFactor(p);
      log(chalice+' has '+s.amount+' charge counters after proliferating.');
    }
    // Opposite +1/+1 and -1/-1 counters cancel, so one signed count is sufficient.
    let changed=0;
    for(const item of p.artifacts) if(item.stored && item.stored.plus>0) {
      item.stored.plus+=counterFactor(p);
      changed+=counterFactor(p);
    }
    for(const q of alive()) {
      const ring=ringOf(q);
      const state=ring && rings.get(ring);
      if(q!==p && state?.burden) { state.burden+=counterFactor(q); changed+=counterFactor(q); }
      if(q!==p) for(const card of q.enchantments) {
        const age=ages.get(card);
        if(age) { ages.set(card,age+counterFactor(q)); changed+=counterFactor(q); }
      }
      if(q!==p && q.poison>0) { addPoison(p,q,1); changed++; }
      if(q===p) for(const w of q.walkers) { w.loyalty+=counterFactor(q); changed+=counterFactor(q); }
      for(const u of q.board) {
        if(q===p && u.plus>0) { changed+=grow(p,u); }
        if(q!==p && u.plus<0) { u.plus-=counterFactor(q); changed+=counterFactor(q); }
      }
    }
    if(p.watching) text.fire('proliferated',{p});
    log(p.id+' proliferates with '+source+' · '+changed+' counters added.');
    checkPoison();
    casualties();
  }
  function removeWalker(p:Player,w:Walker,announce=true) {
    if(!p.walkers.includes(w)) return;
    if(announce && w.loyalty<=0 && w.siege===undefined && !p.out && !p.turn && p.board.length && ruled(p,'deified')) { w.loyalty=1; log(w.card.name+' hangs on with one loyalty.'); return; }
    if(announce && w.loyalty<=0 && w.siege===undefined && !p.out && ruled(p,'lurker')) { w.loyalty=0; return; }
    p.walkers.splice(p.walkers.indexOf(w),1);
    if(w.siege!==undefined) { const owner=all[w.siege], back=w.card.other; log(w.card.name+' is defeated.'); if(owner.out || !back || w.loyalty>0) { if(!owner.out) owner.graveyard.push(w.card); return; } const won:Piece={...back,front:w.card,cmd:w.card.cmd}; pendingCombat.push(()=>{ if(owner.out) return; owner.exile.push(won); castExiled(owner,{card:won,owner,source:'cascade'}); }); return; }
    const dies=!voidActive(owners.get(w.card)??p);
    leave(p,w.card);
    if(dies) siphon(p,triggerCount(p,'Cruel Celebrant'),'Cruel Celebrant');
    if(announce) log(w.card.name+' leaves the battlefield.');
  }
  function useLoyalty(p:Player,w:Walker) {
    if(p.puppet) return;
    if(w.siege!==undefined || w.card.siege) return;
    if(w.activated && !(!w.again && (w.card.name==='Urza, Planeswalker' || (p.scripted && ruled(p,'twiceLoyal')))) || p.out || alive().length<2 || all.some(q=>q.scripted && !q.out && ruled(q,'noLoyalty'))) return;
    const name=w.card.name;
    if(w.card.prog) {
      // Loyalty is worth keeping, but not for its own sake.
      const borrowed=w.card.name==='Nicol Bolas, Dragon-God'?alive().flatMap(q=>q.walkers.filter(x=>x!==w && x.siege===undefined).flatMap(x=>x.card.prog?.loyalty??[])):[];
      const wise=p.scripted && ruled(p,'kasminaall' as never)?p.walkers.filter(x=>x!==w && x.card.name==='Kasmina, Enigma Sage').flatMap(x=>x.card.prog?.loyalty??[]):[];
      const all=wise.length?[...w.card.prog.loyalty,...wise]:borrowed.length?[...w.card.prog.loyalty,...borrowed]:p.scripted?[...w.card.prog.loyalty,...lentTo(p,{card:w.card}).flatMap(l=>l.loyalty)]:w.card.prog.loyalty;
      const best=all.flatMap(a=>a.cost!=='x'?[{a,n:a.cost}]:a.effects.every(e=>e.do==='mindMill')?[{a,n:-Math.min(w.loyalty,Math.ceil(Math.min(...rivals(p).map(q=>q.library.length))/3))}]:Array.from({length:Math.min(12,w.loyalty)},(_,i)=>({a,n:-i-1}))).map(o=>({...o,xn:-o.n,n:o.n+(p.scripted?ruled(p,'carth')-rivals(p).reduce((k,q)=>k+ruled(q,'loyaltytax' as never),0):0)})).filter(o=>w.loyalty+o.n>=0).map(o=>({...o,
        value:text.total(o.a.effects,p,{card:w.card,x:o.xn})+o.n*0.6-(w.loyalty+o.n===0?3:0)})).sort((x,y)=>y.value-x.value)[0];
      if(!best) return;
      if(w.activated) w.again=true; w.activated=true;
      w.loyalty+=best.n;
      p.stats.loyaltyUses++;
      log(p.id+' activates '+name+' ('+(best.n>0?'+':'')+best.n+').');
      p.did.spent2=Math.max(0,-best.n);
      if(p.watching) text.fire('loyal',{p,piece:w.card,redo:()=>text.run(p,best.a.effects,{card:w.card,x:best.a.cost==='x'?best.xn:0})});
      if(!w.loyalty) removeWalker(p,w);
      text.run(p,best.a.effects,{card:w.card,x:best.a.cost==='x'?best.xn:0});
      for(let i=text.twin(p,w.card);i>0 && !p.out;i--) { log('The ability of '+name+' is copied.'); text.run(p,best.a.effects,{card:w.card,x:best.a.cost==='x'?best.xn:0}); }
      casualties();
      return;
    }
    const target=p.board.filter(u=>!has(u,'shroud')).sort((a,b)=>
      Number(ready(p,b))-Number(ready(p,a)) || power(p,b)-power(p,a))[0];
    let cost=0;
    if(name===ajani) cost=w.loyalty>=8?-8:w.loyalty>=3 && target && ready(p,target) &&
      !has(target,'double strike') && power(p,target)>=4?-3:1;
    if(name===jace) cost=w.loyalty>=10 && targetable(p).length?-10:w.loyalty<=2 || w.loyalty>=6 || protectedPlayers.has(p)?2:-1;
    w.activated=true;
    w.loyalty+=cost;
    p.stats.loyaltyUses++;
    if(!w.loyalty) removeWalker(p,w);
    let note='';
    if(name===ajani) {
      if(cost===-8) { make(p,Math.min(251,p.life),'Cat'); note='creates Cats equal to life'; }
      else if(target) {
        if(cost===1) grow(p,target);
        else target.airborne=target.twice=true;
        note=target.card.name+(cost===1?' gains a +1/+1 counter':' gains flying and double strike');
      }
    } else if(cost===-10) {
      const q=targetable(p).sort((a,b)=>a.library.length-b.library.length)[0];
      const n=mill(q,20);
      p.stats.milled+=n;
      note=q.id+' mills '+n;
    } else if(cost===2) {
      drawTogether(all.slice(active).concat(all.slice(0,active)).filter(q=>!q.out),1);
      note='each player draws';
    } else { draw(p,1); note='draws a card'; }
    log(p.id+' activates '+name+' ('+(cost>0?'+':'')+cost+')'+(note?' · '+note:'')+'.');
  }
  function onEntry(p: Player,c: Piece) {
    c=forms.get(c)??c;
    if(c.kind!=='body') return;
    const times=repeats(p,c,true);
    for(let i=0;i<times && !p.out && !overflow;i++) resolveEntry(p,c);
  }
  function resolveEntry(p:Player,c:Piece) {
    if(c.entry==='analyst') log(p.id+' mills '+mill(p,3)+' with '+c.name+'.');
    if(c.entry==='drake') log(p.id+' '+untapLands(p,5)+' with '+c.name+'.');
    if(c.entry==='recruiter') {
      const names=searchLibrary(p,c,p.lands);
      p.stats.searched++;
      log(p.id+' finds '+(names[0]??'no matching creature')+' with '+c.name+'.');
    }
    if(c.entry==='woodElves' || (c.entry==='orchid' && rivals(p).some(q=>q.lands>p.lands))) {
      const found=findBasics(p,1,false,c.entry==='woodElves'?16:1,false);
      log(p.id+' finds '+(found||'no matching land')+' with '+c.name+'.');
    }
    if(c.entry==='springbloom' && p.lands && p.library.filter(x=>x.basic).length>=2) {
      sacrificeLand(p,c.name);
      log(p.id+' finds '+findBasics(p,2)+' with '+c.name+'.');
    }
    if(c.entry==='goose') makeFood(p,c.name);
    if(c.entry==='rishkar') {
      const chosen=p.board.filter(u=>!has(u,'shroud') && !protectedFrom(u,c))
        .sort((a,b)=>Number(!!a.plus)-Number(!!b.plus) || Number(b.card===c)-Number(a.card===c)).slice(0,2);
      for(const u of chosen) grow(p,u);
      if(chosen.length) log(p.id+' puts counters on '+chosen.map(u=>u.card.name).join(' and ')+' with Rishkar.');
    }
    if(c.select?.when==='entry') select(p,c);
    if(c.benefit?.when==='entry') benefit(p,c);
    if(c.creates?.when==='entry') printTokens(p,c);
    if(!c.proxy && c.name===bowmasters) orcShot(p,c);
    if(!c.proxy && c.name===cleric) gainLife(p,2);
    if(!c.proxy && c.name===disciple) {
      const victim=p.board.filter(u=>u.card!==c && power(p,u)>0 && power(p,u)<p.library.length)
        .sort((a,b)=>power(p,b)-power(p,a))[0];
      if(victim) {
        const n=power(p,victim);
        sacrifice(p,victim,c.name);
        if(!p.out) { gainLife(p,n); draw(p,n); }
      }
    }
    if(c.entry==='plague' || c.entry==='fleshbag' || (!c.proxy && c.name===marauder)) {
      const discards:Player[]=[];
      const batch=alive().flatMap(q=>{
        const score=(u:Unit)=>Number(u.card.cmd)*1000+power(q,u)+tough(q,u)-Number(expendable(u))*10;
        const u=q.board.filter(u=>c.name!==marauder || !u.token).sort((a,b)=>score(a)-score(b))[0];
        if(c.entry==='plague') {
          const walker=q.walkers.slice().sort((a,b)=>a.loyalty-b.loyalty)[0];
          if(walker && (!u || walker.loyalty+2<score(u))) {
            q.stats.sacrifices++;
            removeWalker(q,walker);
            return [];
          }
          if(!u) discards.push(q);
        }
        if(!u) return [];
        q.stats.sacrifices++;
        return [{p:q,u}];
      });
      log(c.name+' · sacrifices '+batch.map(({p,u})=>p.id+'’s '+u.card.name).join(', ')+'.');
      if(c.name===marauder) { casualties(batch); return; }
      const resolve=batch.length?deaths(batch):undefined;
      for(const q of discards) if(q.hand.length) {
        selectCards(q,false,1);
        log(q.id+' discards for Plaguecrafter.');
      }
      resolve?.();
      for(const {p,u} of batch) if(u.token) batTriggers(p,1);
      casualties();
    }
    if(!c.proxy && c.name===merchant) drainTable(p,devotion(p,true),merchant);
    if(!c.proxy && c.name===avenger) createBodies(p,p.lands,creatureToken('Plant',0,''));
    if(!c.proxy && c.name===hoof) teamBoost(p,p.board.length,c.name);
    if(!c.proxy && c.name===titan) restorePermanent(p,c);
    if(!c.proxy && (c.name===hunter || enchantmentFinders.includes(c.name))) returnToHand(p,c);
    if((c.entry==='meteor' || c.name==='Reclamation Sage' || c.name===loran || c.name===witch) && !c.proxy) {
      const pick=optionsFor(p,c,rivals(p))[0];
      if(pick) interact(p,c,pick);
    }
    if(c.name==='Pollenbright Druid') {
      const ally=p.board.filter(u=>!has(u,'shroud')).sort((a,b)=>Number(b.card.cmd)-Number(a.card.cmd))[0];
      if(!ally || rivals(p).some(q=>q.poison) || p.board.filter(u=>u.plus>0).length>=2) proliferate(p,c.name);
      else grow(p,ally);
    }
    if(c.name==='Ichor Rats') {
      for(const q of alive()) addPoison(p,q,1);
      log('Ichor Rats gives each player a poison counter.');
      checkPoison();
    }
    if(c.name===oracle && !p.out && alive().length>1) {
      log(p.id+' triggers '+oracle+'.');
      const answer=p.hand.find(x=>x.kind==='consult');
      let paired=false;
      if(answer && devotion(p)<p.library.length) {
        // Consultation goes above the Oracle trigger. Rivals may counter it.
        paired=react(p,answer);
        if(paired) emptyLibrary(p);
      }
      if(p.out || alive().length<2) return;
      const blue=devotion(p);
      log(p.id+' checks '+blue+' blue devotion against '+p.library.length+' cards left.');
      if(blue>=p.library.length) win(p,paired?oracle+' + '+consult:oracle,paired?'combo':'alternate');
      oracleSelection(p.library,blue,p.rnd);
    }
    if(c.name==='Hare Apparent') make(p,count(p,c.name)-1,'Rabbit');
    if(c.name==='Goblin Instigator') token(p,'Goblin');
    if(c.name==='Solemn Simulacrum') findBasics(p,1);
    if(c.entry==='affinity' || c.entry==='evoke') {
      draw(p,2);
      log(p.id+' draws two with '+c.name+'.');
    }
    if(c.drawOnEntry || ['Elvish Visionary','Llanowar Visionary'].includes(c.name)) draw(p,1);
    const amount=c.name==='Gisa and Geralf'||c.name==='Armored Skaab' ? 4 :
      c.name==="Stitcher's Supplier" ? 3 : c.name==='Crow of Dark Tidings'?2:0;
    if(amount) log(p.id+' mills '+mill(p,amount)+' with '+c.name+'.');
    const kind=c.name==='Eternal Witness'?'regrow':c.name==='Gravedigger'?'returnBody':
      ['Mnemonic Wall','Archaeomancer'].includes(c.name)?'returnSpell':'';
    if(kind) {
      const note=recover(p,c,graveTargets(p,{...c,kind},p.life),false);
      if(note) log(p.id+' · '+c.name+note+'.');
    }
  }
  function target(p: Player, c: Piece) {
    return rivals(p).flatMap(q => q.board.filter(u=>legalVictim(c,u))
      .map(u => ({ q, u, score: power(q,u) + (u.card.cmd ? 3 : 0) }))).sort((a,b) => p.plain?b.score - a.score:threat(b.q,b.u)-threat(a.q,a.u))[0];
  }
  function animationTarget() {
    const score=(c:Piece)=>c.cost+c.p+c.t;
    return alive().flatMap(owner=>owner.graveyard.filter(c=>c.kind==='body' && !c.proxy && c.name!==ballista)
      .map(card=>({owner,card}))).sort((a,b)=>score(b.card)-score(a.card))[0];
  }
  function animate(p:Player,aura:Piece,target:ReturnType<typeof animationTarget>|undefined) {
    if(!target || target.owner.out || !target.owner.graveyard.includes(target.card)) {
      leave(p,aura);
      return;
    }
    const {owner,card}=target;
    owner.graveyard.splice(owner.graveyard.indexOf(card),1);
    graveExit(owner,[card]);
    if(p!==owner) owners.set(card,owner);
    const batch:(()=>void)[]=[];
    enter(p,card,false,false,false,0,batch);
    const u=p.board.find(x=>x.card===card || x.card.front===card);
    if(!u) { leave(p,aura); return; }
    p.stats.recovered++;
    u.animation=aura;
    if(protectedFrom(u,aura)) leave(p,aura);
    else attachAura(p,u,aura);
    log(p.id+' returns '+card.name+' from '+owner.id+'’s graveyard with '+animateDead+'.');
    for(const effect of batch) effect();
    onEntry(p,card);
    casualties();
  }
  /** The best opposing creature this isn't already dealt with on. */
  function curseTarget(p:Player,c:Piece) {
    return rivals(p).flatMap(q=>q.board.map(u=>({q,u}))).filter(({u})=>!has(u,'shroud') && !has(u,'hexproof') && !protectedFrom(u,c) && !u.woken && (!c.prog?.onto || fits(c.prog.onto,u.card,u.controller ?? p)) && !u.auras.some(a=>a.prog?.curse))
      .map(({q,u})=>({u,score:power(q,u)+Number(!!u.card.cmd)*3})).filter(x=>x.score>=3).sort((a,b)=>b.score-a.score)[0]?.u;
  }
  function auraTarget(p:Player,c:Piece) {
    const value=(u:Unit)=>Number(p.scripted && u.auras.some(a=>a.prog?.statics.some(s=>s.rule==='strongBack')))*1000+Number(u.card.name===fox)*100+Number(u.card.cmd)*30+
      Number(u.card.name==='Kor Spiritdancer')*15+Number(ready(p,u))*5+power(p,u);
    return p.board.filter(u=>!protectedFrom(u,c) && !has(u,'shroud') && !has(u,'defender') && !u.woken && (!c.prog?.onto || fits(c.prog.onto,u.card,p)) && (c.name!=='Daybreak Coronet' || u.auras.length>0)).sort((a,b)=>value(b)-value(a))[0];
  }
  function shedProtected(p:Player,u:Unit) {
    for(const c of u.auras.slice()) if(protectedFrom(u,c)) {
      u.auras.splice(u.auras.indexOf(c),1);
      dropAura(p,c);
      log(c.name+' falls off '+u.card.name+' due to protection.');
    }
    for(const c of u.equipment.slice()) if(protectedFrom(u,c)) {
      u.equipment.splice(u.equipment.indexOf(c),1);
      p.loose.push(c);
    }
  }
  function attachAura(p:Player,u:Unit,c:Piece) {
    c.stamp=++stamp;
    u.auras.push(c);
    constellation(p,c);
    p.stats.auras++;
    if(c.name==='Divine Favor') gainLife(p,3);
    if(c.name==='Angelic Gift' || c.aura?.draw) draw(p,1);
    if(c.name==="Sage's Reverie") draw(p,auraCount(p));
    if(c.name==='Cartouche of Solidarity') token(p,'Warrior',1,'vigilance');
    if(c.name==='Knightly Valor') token(p,'Knight',2,'vigilance');
  }
  function findAura(p:Player,spell:Piece) {
    const leader=p.board.find(u=>u.card.name===fox);
    if(!leader || p.out) return;
    const names=new Set(p.board.flatMap(u=>u.auras.map(c=>c.name)));
    const score=(c:Piece)=>{
      const keys=auraInfo(c).keywords;
      if(keys.includes('protection from creatures') && !has(leader,'protection from creatures')) return 50;
      if(keys.includes('umbra armor') && !has(leader,'umbra armor')) return 40;
      if(c.name==='Ethereal Armor' || c.name==='All That Glitters') return 30;
      if(keys.includes('double strike') && !has(leader,'double strike')) return 25;
      return c.cost;
    };
    const chosen=p.library.filter(c=>c.kind==='aura' && c.name!==animateDead && !protectedFrom(leader,c) && c.cost<=spell.cost && !names.has(c.name))
      .sort((a,b)=>score(b)-score(a) || a.name.localeCompare(b.name,'en'))[0];
    if(!chosen) return;
    p.library.splice(p.library.indexOf(chosen),1);
    p.library=shuffle(p.library,p.rnd);
    p.stats.searched++;
    // Direct placement neither targets nor casts a second spell.
    attachAura(p,leader,chosen);
    log(p.id+' finds '+chosen.name+' with Light-Paws and attaches it.');
  }
  function takeSource(q:Player,mana:Player['sources'][number],to:Destination) {
    const i=q.sources.indexOf(mana);
    if(i<0) return false;
    q.sources.splice(i,1);
    if(mana.card.kind==='land') {
      pendingFetch.delete(mana.card);
      q.lands--;
      shedAuras(q,mana.card);
      q.types=q.sources.reduce((mask,s)=>s.card.kind==='land'?mask|s.card.typed:mask,0);
    }
    leave(q,mana.card,to);
    return true;
  }
  const removalKinds=['answer','shatter','disenchant','eraseEnchantment'];
  function permanentTarget(p:Player,c:Piece) {
    return objects(p,false).filter(t=>eligible(p,{...c,kind:'disenchant'},t) && !indestructible(t))
      .sort((a,b)=>b.score-a.score)[0];
  }
  // Allow repeated Skullclamp uses with fresh mana. Bound free equip actions per turn.
  function placeGear(p:Player,c:Piece,target?:Unit) {
    const hammer=c.entry==='nazahn' || p.loose.some(x=>x.entry==='nazahn') ||
      p.board.some(u=>u.equipment.some(x=>x.entry==='nazahn'));
    const paladins=p.board.filter(u=>u.card.entry==='puresteel');
    for(const u of paladins) {
      const n=Math.min(repeats(p,u.card,true),Math.max(0,p.library.length-1));
      if(n) { draw(p,n); log(p.id+' draws '+n+' with Puresteel Paladin.'); }
    }
    if(hammer && !target) {
      const host=p.board.filter(u=>!has(u,'shroud') && !protectedFrom(u,c))
        .sort((a,b)=>Number(b.card.cmd)-Number(a.card.cmd) || power(p,b)-power(p,a))[0];
      if(host) {
        c.stamp=++stamp;
        host.equipment.push(c);
        shedProtected(p,host);
        p.stats.attachments++;
        log(p.id+' attaches '+c.name+' to '+host.card.name+' with Hammer of Nazahn.');
        casualties();
        return;
      }
    }
    if(c.name===coat) {
      const u=target??p.board.filter(x=>x.card.legendary && !has(x,'shroud'))
        .sort((a,b)=>Number(b.card.cmd)-Number(a.card.cmd) || power(p,b)-power(p,a))[0];
      if(u && p.board.includes(u) && u.card.legendary && !has(u,'shroud')) {
        c.stamp=++stamp;
        u.equipment.push(c);
        p.stats.attachments++;
        log(coat+' attaches to '+u.card.name+' on entry.');
        return;
      }
    }
    p.loose.push(c);
  }
  function useSpear(p:Player) {
    if(!p.loose.some(c=>c.name===spear) && !p.board.some(u=>u.equipment.some(c=>c.name===spear))) return false;
    const exposed=objects(p,false,rivals(p),true);
    if(!exposed.some(t=>t.unit?has(t.unit,'hexproof') || has(t.unit,'indestructible'):hiddenPermanent(t) || indestructible(t))) return false;
    if(!p.hand.some(c=>removal.includes(c.kind) || removalKinds.includes(c.kind) ||
      ['wipe','act','sweep','blast','ignition'].includes(c.kind)) && !p.board.some(u=>ready(p,u))) return false;
    const pool=available(p), plan=payment(pool,[],1);
    if(!plan) return false;
    spend(p,pool,plan);
    for(const t of exposed) {
      if(t.unit) t.unit.stripped=true;
      if(t.card) {
        suppressed.add(t.card);
        permanentHex.delete(t.card);
        permanentArmor.delete(t.card);
      } else { treasureArmor.delete(t.q); treasureHex.delete(t.q); }
    }
    log(p.id+' activates '+spear+' to remove opposing hexproof and indestructible this turn.');
    casualties();
    return true;
  }
  function armorMondrak(p:Player,u:Unit) {
    if(u.card.name!==mondrak || u.card.proxy || u.durable || abilityLimit(p)!=='none') return false;
    const bodies=p.board.filter(x=>x!==u && !x.card.cmd && (expendable(x) || power(p,x)<=1))
      .sort((a,b)=>power(p,a)-power(p,b)).slice(0,2);
    const coins=Math.min(p.treasures,2-bodies.length);
    const items=p.artifacts.filter(c=>c.kind==='resource').concat(p.loose.filter(c=>c.artifact && c.cost<=2))
      .slice(0,2-bodies.length-coins);
    if(bodies.length+coins+items.length<2) return false;
    let reserved=coins;
    const pool=available(p).filter(s=>!s.treasure || reserved--<=0);
    for(let life=0;life<=4;life+=2) {
      if(life && steady(p)) continue;
      const white=2-life/2, plan=payment(pool,Array(white).fill(1),1+white);
      if(!plan || life+(plan.life??0)>=p.life) continue;
      spend(p,pool,plan);
      p.life-=life;
      for(let i=0;i<coins;i++) loseTreasure(p);
      for(const c of items) {
        const pile=c.kind==='resource'?p.artifacts:p.loose;
        pile.splice(pile.indexOf(c),1);
        leave(p,c);
      }
      p.stats.sacrifices+=2;
      casualties(bodies.map(u=>({p,u})));
      batTriggers(p,coins+bodies.filter(x=>x.token).length+items.filter(c=>c.kind==='resource').length);
      if(p.board.includes(u)) u.durable=true;
      log(p.id+' sacrifices two permanents and pays '+life+' life for an indestructible counter on '+mondrak+'.');
      return true;
    }
    return false;
  }
  function turnUp(p:Player) {
    for(const u of p.board) {
      const card=u.hiddenCard;
      const trick=card?.prog?.ways?.find(w=>w.k==='morph');
      if(!card || card.kind!=='body' || card.proxy || card.prog?.unveil || (!trick && card.p+card.t<4)) continue;
      const pool=available(p).map(s=>(s.only?.filter as {upturn?:boolean}|undefined)?.upturn && s.only && !s.colors?{...s,original:s.original??s,colors:s.only.colors,amount:s.only.amount,oneColor:s.only.oneColor,only:undefined}:s), plan=payment(pool,trick?.cost?.needs??card.needs,(trick?.cost?.mana??card.cost)+(p.scripted && trick?2*all.reduce((n,q)=>n+(q.out?0:ruled(q,'doomsayer' as never)),0):0));
      if(!plan) continue;
      spend(p,pool,plan);
      u.hiddenCard=undefined;
      u.card=card;
      log(p.id+' turns '+card.name+' face up for '+(trick?.cost?.mana??card.cost)+' mana.'); if(trick?.mega) u.plus++;
      casualties(); if(p.watching && p.board.includes(u)) text.fire('unmasked',{p,unit:u});
      return true;
    }
    return false;
  }
  /** Some Equipment can only be worn by the strong, the tough or the legendary. */
  const suited=(p:Player,u:Unit,c:Piece)=>!c.prog || !c.prog.statics.some(s=>(s.rule==='fitPow3' && power(p,u)<3) || (s.rule==='fitTough4' && tough(p,u)<4) || (s.rule==='fitLegend' && !u.card.legendary));
  function equip(p:Player,tried:Set<Piece>) {
    const metalcraft=p.board.some(u=>u.card.entry==='puresteel') && artifactCount(p)>=3;
    const knight=p.board.find(u=>u.card.name===balan);
    const sources=available(p);
    if(knight) {
      const others=p.board.filter(u=>u!==knight);
      const moving=p.loose.concat(others.flatMap(u=>u.equipment));
      const plan=tribalPayment(p,sources,knight.card,[1],2,true);
      if(moving.length && plan && (moving.length>1 || has(knight,'shroud') ||
        others.some(u=>u.equipment.length) || equipment(moving[0]).cost>2)) {
        // Balan's ability does not target, and all attachments move together.
        spend(p,sources,plan);
        for(const u of others) u.equipment=[];
        p.loose=[];
        moving.forEach(c=>c.stamp=++stamp);
        knight.equipment.push(...moving);
        shedProtected(p,knight);
        p.stats.attachments+=moving.length;
        moving.forEach(c=>tried.add(c));
        log(p.id+' activates Balan and attaches '+moving.map(c=>c.name).join(', ')+'.');
        casualties();
        return true;
      }
    }
    const pieces=p.loose.filter(c=>!tried.has(c) || c.name==='Skullclamp').sort((a,b)=>
      Number(equipment(a).keywords.includes('shroud'))-Number(equipment(b).keywords.includes('shroud')));
    for(const c of pieces) {
      const score=(u:Unit)=>c.name==='Skullclamp' && tough(p,u)===1 && !u.card.cmd ? 1000 :
        Number(u.card.name===balan)*100+Number(u.card.cmd)*30+Number(ready(p,u))*10+power(p,u);
      const u=p.board.filter(u=>!has(u,'shroud') && !protectedFrom(u,c) && suited(p,u,c) && (c.entry!=='excalibur' || metalcraft || u.card.legendary) && (c.name!==plate || u.card.cmd) && !(c.name==='Skullclamp' && u.card.cmd && tough(p,u)<=1))
        .sort((a,b)=>score(b)-score(a))[0];
      if(!u) continue;
      const gratis=p.scripted && p.turn && !p.did.outfitted && ruled(p,'freeEquip')>0, cost=metalcraft || gratis?0:c.name==='Robe of the Archmagi' && ['Shaman','Warlock','Wizard'].some(t=>is(p,u,t))?1:p.scripted && equipping(p) && c.entry!=='regalia' && c.name!=='Blackblade Reforged'?Math.max(0,equipment(c).cost-equipping(p)):c.entry==='regalia' && u.card.legendary?1:c.name==='Blackblade Reforged' && u.card.legendary?3:p.scripted && ruled(p,'gwyn') && is(p,u,'Knight')?0:Math.max(0,Math.min(equipCap(p),equipment(c).cost)-(p.scripted?u.auras.filter(a=>a.prog?.statics.some(s=>s.rule==='strongBack')).length*3:0)-(p.scripted?(u.card.prog?.statics ?? []).reduce((n,s)=>n+(s.equipMe ?? 0),0):0));
      const plan=payment(sources,cost?equipment(c).needs??[]:[],cost);
      if(!plan) continue;
      spend(p,sources,plan);
      tried.add(c); p.did.outfitted=true;
      p.loose.splice(p.loose.indexOf(c),1);
      c.stamp=++stamp;
      u.equipment.push(c); if(p.scripted) buckled.set(c,u); if(p.watching) text.fire('worn',{p,unit:u,piece:c},[{q:p,o:{card:c}}],true);
      shedProtected(p,u);
      p.stats.attachments++;
      log(p.id+' equips '+u.card.name+' with '+c.name+' for '+cost+' mana.');
      casualties();
      return true;
    }
    return false;
  }
  const ages=new WeakMap<Piece,number>();
  const pacts=new Map<Player,number>();
  const denials:{caster:Player; target:Player}[]=[];
  function recharge(p:Player,vault:boolean) {
    for(const s of p.sources) {
      const cost=vault?(s.card.name==='Mana Vault'?4:0):monoliths.get(s.card.name);
      if(!cost || !s.spent) continue;
      // Do not cycle mana through another Monolith to untap this one.
      const pool=available(p).filter(x=>!x.card || (!monoliths.has(x.card.name) && x.card.name!=='Mana Vault'));
      const plan=payment(pool,[],cost);
      if(!plan) continue;
      spend(p,pool,plan);
      s.spent=false;
      log(p.id+' pays '+cost+' to untap '+s.card.name+'.');
    }
  }
  function hour(p:Player,clock:Piece) {
    const s=p.sources.find(x=>x.card===clock);
    if(!s || p.out) return;
    const n=(charges.get(clock)??0)+counterFactor(p);
    charges.set(clock,n);
    log(p.id+' has '+n+' hour counters on Midnight Clock.');
    if(n<12) return;
    const grave=p.graveyard.splice(0);
    p.library=shuffle(p.library.concat(p.hand.splice(0),grave),p.rnd);
    draw(p,7);
    takeSource(p,s,'exile');
    log(p.id+' shuffles hand and graveyard into the library, draws seven and exiles Midnight Clock.');
    if(grave.length) graveExit(p,grave);
  }
  function thopter(p:Player,name:string,haste=false) {
    const start=p.board.length;
    createBodies(p,1,{...creatureToken('Thopter',1,'flying'),artifact:true,craft:true,printedColors:0});
    if(haste) for(const u of p.board.slice(start)) if(u.card.name==='Thopter') u.gained=['haste'];
    log(p.id+' creates a Thopter with '+name+'.');
  }
  function upkeep(p:Player) {
    if(p.lead) venture(p,true);
    if(p.watching) text.moment(p,'upkeep');
    if(p.watching) { text.newWave(); if(!all.some(q=>!q.out && q.scripted && ruled(q,'eonHub'))) text.fire('upkeep',{p}); if(p.out || alive().length<2) return; }
    for(const q of alive()) if(!tribe(q,'Snake') && q.board.some(u=>u.card.entry==='ophio')) {
      createBodies(q,1,{...creatureToken('Snake',1,'deathtouch'),black:true,printedColors:4});
      log(q.id+' creates a Snake with Ophiomancer.');
    }
    for(const c of p.enchantments) if(!p.out) {
      if(c.entry==='blossom') {
        drain(p,1,c.name);
        createBodies(p,1,{...creatureToken('Faerie Rogue',1,'flying'),black:true,printedColors:4});
        log(p.id+' creates a Faerie Rogue with '+c.name+'.');
      }
      if(c.entry==='network' && artifactCount(p)) thopter(p,c.name);
    }
    for(const q of alive()) for(const s of q.sources.slice()) if(s.card.entry==='hourClock') hour(q,s.card);
    for(const s of p.sources.slice()) if(s.card.entry==='emeria' &&
      p.sources.filter(x=>x.card.kind==='land' && ((x.card.typed|landTypes(p))&1)).length>=7) {
      const card=graveBody(p);
      if(card) log(s.card.name+recover(p,s.card,[card],true)+'.');
    }
    for(const c of [...p.artifacts,...p.enchantments,...p.board.map(u=>u.card)]) for(let i=repeats(p,c);i>0 && !p.out;i--) {
      if(c.select?.when==='upkeep') select(p,c);
      if(c.benefit?.when==='upkeep' && !p.out) benefit(p,c);
    }
    for(const c of [...p.enchantments,...p.board.map(u=>u.card)]) if(c.creates?.when==='upkeep') for(let i=repeats(p,c);i>0;i--) printTokens(p,c);
    for(const u of p.board) if(u.card.name===ancient && !u.card.proxy && u.plus>0) {
      const ally=p.board.find(x=>x!==u && (x.card.cmd || has(x,'flying') || has(x,'unblockable')));
      if(!ally) continue;
      const n=u.plus;
      u.plus=0;
      ally.plus+=growthAmount(p)+(n-1)*growthFactor(p);
      log(ancient+' moves '+n+' counters to '+ally.card.name+'.');
    }
    const due=pacts.get(p)??0;
    pacts.delete(p);
    for(let i=0;i<due;i++) {
      const pool=available(p), plan=payment(pool,[2,2],5);
      if(!plan) {
        lose(p,pact);
        return;
      }
      spend(p,pool,plan);
      log(p.id+' pays {3}{U}{U} for '+pact+'.');
      if(p.out || alive().length<2) return;
    }
    if(artifactCount(p)>=3 && p.sources.some(s=>s.card.name===fair)) {
      gainLife(p,1);
      log(p.id+' gains 1 life from '+fair+'.');
    }
    for(const item of p.artifacts) if(item.name===horn) {
      const top=p.library[0];
      if(top && belongs(p,top,p.chosen.get(item))) {
        p.hand.push(p.library.shift()!);
        log(p.id+' reveals '+top.name+' with '+horn+' and puts it in hand.');
      }
    }
    recharge(p,true);
    if(controls(p,tax) && rivals(p).some(q=>q.lands>p.lands)) {
      const found=searchLands(p,3,true,landWeight(p));
      p.hand.push(...found);
      p.stats.searched+=found.length;
      log(p.id+' reveals '+(found.map(x=>x.name).join(', ')||'no basic lands')+' with Land Tax.');
    }
    const ring=ringOf(p);
    if(ring) {
      const n=rings.get(ring)!.burden;
      if(n) {
        drain(p,n,ring.name);
        log(p.id+' loses '+n+' life to The One Ring at upkeep.');
        if(p.out && alive().length<2) return;
      }
    }
    const plan=foreseen.get(p);
    if(plan) { foreseen.delete(p); arrangeTop(p,'scry',plan); log(p.id+' scries '+plan+' at the first upkeep.'); }
    for(const o of overtures.splice(0)) if(!o.p.out && alive().length>1) { log(o.p.id+' revealed '+o.c.name+' from the opening hand.'); text.run(o.p,o.c.prog!.overture!,{card:o.c}); }
    for(const act of pendingUpkeep.splice(0)) if(alive().length>1) act();
    for(const {caster,target} of denials.splice(0)) {
      if(caster.out) continue;
      if(!target.out) draw(target,Math.min(2,target.library.length));
      draw(caster,1);
      log(caster.id+' resolves Arcane Denial draws at the next upkeep.');
    }
    if(p.out) return;
    for(const card of p.enchantments.slice()) {
      if(card.name!=='Mystic Remora') continue;
      const age=(ages.get(card)??0)+counterFactor(p);
      ages.set(card,age);
      const pool=available(p);
      const plan=payment(pool,[],age);
      // Keep the engine early, then preserve mana for rebuilding the board.
      if(plan && (p.plain || age<=3 || age*3<=pool.filter(s=>!s.spent).length) && (age<=2 || pool.filter(s=>!s.spent && s.colors).length>=age+2)) {
        spend(p,pool,plan);
        log(p.id+' pays '+age+' for Mystic Remora upkeep.');
      } else {
        p.enchantments.splice(p.enchantments.indexOf(card),1);
        leave(p,card);
        p.stats.sacrifices++;
        log(p.id+' sacrifices Mystic Remora at upkeep '+age+'.');
      }
    }
  }
  function taxDraw(caster:Player,owner:Player,name:string,n:number) {
    if(!n || owner.out || owner.library.length<=(owner.hand.length>4 && !owner.plain?9:0) || caster.out) return;
    if(!payTax(caster,n,' to prevent a draw from '+name)) {
      draw(owner,1);
      log(owner.id+' draws with '+name+' because '+caster.id+' did not pay '+n+'.');
    }
  }
  function trigger(q: Player,spell: Piece) {
    if(dark(spell)) blueBlack.add(q);
    for(const owner of alive()) for(const u of owner.board) {
      if(u.card.proxy) continue;
      if(owner!==q && u.card.entry==='mauler') for(let i=repeats(owner,u.card);i>0;i--) grow(owner,u);
      if(owner===q && u.card.entry==='stormcatch' && spell.kind!=='body') {
        const n=repeats(q,u.card);
        u.boost+=n; u.defense+=n;
      }
      if(u.card.name===ancient) for(let i=repeats(owner,u.card);i>0;i--) grow(owner,u);
      if(owner===q && u.card.name===wizard && spell.spell) u.airborne=true;
    }
    if(spell.spell) for(const u of q.board) if(u.card.entry==='archmage') {
      draw(q,repeats(q,u.card));
      log(q.id+' draws with Archmage of Runes for '+spell.name+'.');
    }
    if(q.watching) {
      text.newWave();
      text.fire('cast',{p:q,piece:spell,nth:q.spellsThisTurn+1,zone:q.zone}); q.zone='hand';
      if(spell.prog?.triggers.some(t=>t.on==='cast' && t.self) && !q.out) text.fire('cast',{p:q,piece:spell},[{q,o:{card:spell}}],true);
      if(q.out || alive().length<2) return;
    }
    const noncreature=spell.kind!=='body';
    const first=noncreature && !q.noncreatureCast;
    if(noncreature) q.noncreatureCast=true;
    q.opened=true;
    if(++q.spellsThisTurn===2) for(const other of rivals(q)) if(triggerCount(other,kraum)) {
      draw(other,triggerCount(other,kraum));
      log(other.id+' draws with Kraum on '+q.id+'’s second spell.');
    }
    if(q.spellsThisTurn===2) for(const owner of rivals(q)) mangaraDraw(owner,'second spell');
    if(q.spellsThisTurn===2) for(const owner of rivals(q))
      for(const c of owner.enchantments) if(c.entry==='taxTreasure') treasure(owner,1,c.name);
    for(const c of q.enchantments) if(c.entry==='tide') proliferate(q,c.name);
    if(!noncreature) for(const c of q.artifacts) if(c.entry==='bontu') siphon(q,1,c.name);
    if(q.artifacts.some(c=>c.name===reservoir)) {
      gainLife(q,q.spellsThisTurn);
      log(q.id+' gains '+q.spellsThisTurn+' life with '+reservoir+'.');
    }
    if(q.spellsThisTurn===2) for(const owner of alive()) for(let i=triggerCount(owner,lotho);i>0;i--) {
      drain(owner,1,lotho);
      treasure(owner,1,lotho);
    }
    for(const other of rivals(q)) {
      if(first) for(const u of other.board) if(u.card.name==='Esper Sentinel')
        for(let i=repeats(other,u.card);i>0;i--) taxDraw(q,other,u.card.name,power(other,u));
      if(noncreature) for(const card of other.enchantments) if(card.name==='Mystic Remora')
        taxDraw(q,other,card.name,4);
      if(controls(other,'Rhystic Study') && other.library.length>(other.hand.length>4 && !other.plain?9:0) && !payTax(q,1)) {
        draw(other,1);
        log(other.id+' draws with Rhystic Study.');
      }
    }
    if(spell.enchantment) {
      const optional=triggerCount(q,'Mesa Enchantress')+triggerCount(q,'Verduran Enchantress')+
        (spell.kind==='aura' || spell.kind==='landAura'?triggerCount(q,'Kor Spiritdancer'):0);
      draw(q,triggerCount(q,'Satyr Enchanter')+Number(controls(q,"Enchantress's Presence")));
      if(!q.out) draw(q,Math.min(optional,q.library.length));
    }
    if((spell.kind==='equipment'||spell.kind==='aura'||spell.kind==='landAura') && triggerCount(q,'Sram, Senior Edificer')) {
      draw(q,triggerCount(q,'Sram, Senior Edificer'));
      log(q.id+' draws with Sram for casting '+spell.name+'.');
    }
    if(spell.craft) for(let i=triggerCount(q,'Alela, Artful Provocateur');i>0;i--) token(q,'Faerie',1,'flying');
    if(spell.kind==='body') {
      draw(q,triggerCount(q,'Beast Whisperer'));
      for(const item of q.artifacts) if(item.name===banner && belongs(q,spell,q.chosen.get(item))) {
        draw(q,1);
        log(q.id+' draws with '+banner+' for casting '+spell.name+'.');
      }
    }
    if (!spell.spell || q.out) return;
    treasure(q,triggerCount(q,artist),artist);
    const lessons=triggerCount(q,'Archmage Emeritus');
    if(lessons) {
      draw(q,lessons);
      log(q.id+' draws with Archmage Emeritus.');
      if(q.out) return;
    }
    for(let i=triggerCount(q,'Talrand, Sky Summoner');i>0;i--) token(q,'Drake',2,'flying');
    for(let i=triggerCount(q,'Murmuring Mystic');i>0;i--) token(q,'Bird Illusion',1,'flying');
    for(let i=triggerCount(q,'Young Pyromancer');i>0;i--) token(q,'Elemental');
    for(let i=triggerCount(q,'Guttersnipe');i>0;i--) for(const other of rivals(q)) if(!protectedPlayers.has(other)) scorch(q,other,2,'Guttersnipe',{kind:'body',printedColors:8});
  }
  /** Whether something other than mana can be paid for a counterspell without giving up too much. */
  function canPayToll(q:Player,t:Cost,x:Piece) {
    if((t.life ?? 0)>=q.life-3 || (t.discard ?? 0)>=q.hand.length || !bill(q,t,{card:x})) return false;
    if(t.sac) { const all=text.fuel(q,t,{card:x}); if(all.length<(t.sacN ?? 1) || all.some(r=>!r.unit?.token && r.score>5)) return false; }
    return true;
  }
  function payToll(q:Player,t:Cost,x:Piece) {
    if(t.life) drain(q,t.life,x.name);
    if(t.sac) for(const r of text.fuel(q,t,{card:x})) giveUp(q,r,x.name);
    if(t.discard) throwAway(q,t.discard);
    if(t.lift) for(const r of lifted(q,t)) { if(r.unit) remove(q,r.unit,'hand'); else r.take?.('hand'); log(q.id+' returns '+r.name+' to hand for '+x.name+'.'); }
    if(t.crowd) for(const u of gather(q,t,{card:x})) u.tapped=true;
    if(t.gear) for(const y of idleGear(q,{card:x}).slice(0,t.gear)) tappedArtifacts.add(y);
    if(t.grave) { const gone=text.buried(q,t,{card:x}); for(const y of gone) q.graveyard.splice(q.graveyard.indexOf(y),1); q.exile.push(...gone); graveExit(q,gone); }
  }
  // A counter can itself be countered. Targeted exchanges involve the two affected seats.
  /** Somebody with power 2 helps out, if there's anybody to spare. */
  const teamwork=(q:Player)=>{ const u=q.board.filter(u=>!u.tapped && power(q,u)>=2).sort((a,b)=>power(q,a)-power(q,b))[0]; if(!u) return 2; u.tapped=true; if(q.watching) text.fire('teamed',{p:q,unit:u}); log(q.id+' taps '+u.card.name+' for teamwork.'); return 4; };
  /** What a counterspell costs extra, or less, against this. */
  const slant=(x:Piece,top?:Piece)=>!top?0:x.name==='Mystical Dispute' && ((top.printedColors??0)&2)?-2:x.name==='Wash Away' && (castFrom.get(top)??'hand')==='hand'?2:x.name==='Wild Unraveling'?1:0;
  function counterPayment(q:Player,x:Piece,sources:Source[],top?:Piece):{plan:Payment;pitch?:Piece;life?:number;toll?:Cost}|undefined {
    if(x.prog?.spreeMore) { const plan=payment(sources,x.needs.concat(x.prog.spreeMore.needs),discounted(q,x)+x.prog.spreeMore.mana); return plan && {plan}; }
    if(x.name===pact) {
      // Forecast from visible resources. Floating mana expires and some
      // artifacts skip the normal untap. Recheck the real board at upkeep.
      const next=available(q).filter(s=>!q.floating.includes(s)).map(s=>
        s.card && (monoliths.has(s.card.name) || s.card.name==='Mana Vault')?s:{...s,spent:false});
      const due=(pacts.get(q)??0)+1;
      if(!payment(next,Array(2*due).fill(2),5*due)) return;
    }
    const misstep=x.kind==='misstep';
    const plan=freeResponse(q,x)?payment(sources,[],0):misstep?payment(sources,[2],1):x.name==="Ertai's Scorn" && rivals(q).some(o=>o.spellsThisTurn>=2)?payment(sources,x.needs.slice(1),Math.max(1,discounted(q,x)-1)):x.name==='Brush Off' && top?.spell?payment(sources,x.needs.slice(1),Math.max(1,discounted(q,x)-2)):x.name==='Out of Air' && top?.kind==='body'?payment(sources,x.needs,Math.max(0,discounted(q,x)-2)):payment(sources,slant(x,top)===2?x.needs.concat(2):x.needs,Math.max(0,discounted(q,x)+slant(x,top)));
    if(x.prog?.toll) {
      const toll=x.prog.toll.find(t=>!t.mana && canPayToll(q,t,x));
      if(plan && toll) return {plan,toll};
      const more=x.prog.toll.find(t=>t.mana), full=more && payment(sources,x.needs.concat(more.needs),discounted(q,x)+more.mana);
      return full?{plan:full}:undefined;
    }
    if(plan) return {plan};
    const will=x.name==='Force of Will';
    if(!misstep && !will && !(x.name==='Force of Negation' && q.index!==active)) return;
    const life=misstep?2:will?1:0;
    if(q.life<=life || (life && steady(q))) return;
    const pitch=misstep?undefined:q.hand.find(y=>y!==x && ((y.printedColors??0)&2));
    const free=payment(sources,[],0);
    if(free && (pitch || misstep)) return {plan:free,pitch,life};
  }
  function flashArchers(caster:Player) {
    for(const p of rivals(caster)) {
      const c=p.hand.find(x=>x.name===bowmasters && x.flash && !x.proxy);
      if(!c || !mayCast(p)) continue;
      const pool=available(p);
      const cost=discounted(p,c,c.cost-creatureDiscount(p,c));
      const plan=tribalPayment(p,pool,c,c.needs,cost);
      if(!plan) continue;
      spend(p,pool,plan);
      p.hand.splice(p.hand.indexOf(c),1);
      p.stats.spells++; p.stats.responses++;
      log(p.id+' flashes in '+bowmasters+' before the draw spell.',true);
      if(!resolves(p,c,undefined,false,0,plan.protectedBy)) continue;
      enter(p,c);
      onEntry(p,c);
      if(caster.out || alive().length<2) break;
    }
  }
  function horrorTriggers(p:Player,skip=0) {
    if(!p.board.some(u=>u.card.name===horror && !u.card.proxy)) return;
    const source=p.board.find(u=>u.card.name===horror && !u.card.proxy)!.card;
    const ability={...source,kind:'rift'};
    for(let i=triggerCount(p,horror)-skip;i>0 && !p.out;i--) {
      const target=optionsFor(p,ability,rivals(p))[0];
      if(!target) return;
      interact(p,ability,target);
    }
  }
  function horrorResponse(p:Player,c:Piece,flashback:boolean) {
    for(const q of rivals(p)) {
      if(!mayCast(q)) continue;
      const kraken=q.hand.find(x=>x.name===horror && !x.proxy);
      if(kraken) {
        const pool=available(q);
        const plan=tribalPayment(q,pool,kraken,kraken.needs,discounted(q,kraken,kraken.cost-creatureDiscount(q,kraken)));
        if(plan) {
          q.hand.splice(q.hand.indexOf(kraken),1);
          spend(q,pool,plan);
          q.stats.spells++; q.stats.responses++;
          log(q.id+' casts '+horror+' with flash.',true);
          if(resolves(q,kraken,p)) { enter(q,kraken); onEntry(q,kraken); }
        }
      }
      if(!q.board.some(u=>u.card.name===horror && !u.card.proxy) || q.out || p.out || !mayCast(q)) continue;
      const drawSpell=q.hand.find(x=>!x.proxy && x.instant && x.kind==='draw2' && responseBill(q,x,available(q)).plan);
      if(!drawSpell) continue;
      const pool=available(q);
      const plan=responseBill(q,drawSpell,pool).plan!;
      q.hand.splice(q.hand.indexOf(drawSpell),1);
      spend(q,pool,plan);
      q.stats.spells++; q.stats.responses++;
      log(q.id+' responds with '+drawSpell.name+'.',true);
      if(resolves(q,drawSpell,p,false,0,undefined,()=>{
        leave(p,c,flashback?'exile':'hand');
        log(horror+' returns '+c.name+' from the stack'+(flashback?' to exile.':' to hand.'));
      })) {
        draw(q,2);
        leave(q,drawSpell);
      }
      return true;
    }
    return false;
  }
  const quashed=new Map<Piece,string>(), homing=new Set<Piece>();
  let beingCast:Piece|undefined;
  function resolves(p:Player,c:Piece,rival?:Player,flashback=false,stackX=0,protectedBy?:string,returnSpell?:()=>void):boolean {
    // Casting the last card can leave a Crawler with zero toughness before
    // the spell resolves. Never run this check between discard and refill.
    checkHandSize(p);
    if(p.out || alive().length<2) return false;
    beingCast=c; trigger(p,c);
    returnSpell?.();
    horrorTriggers(p,Number(!!returnSpell));
    if (p.out || alive().length<2) return false;
    if(['wheel','windfall','draw2','draw3','brainstorm','frantic','looting','score','dispute','discardDraw','demand','blood','melody','deal','gambit'].includes(c.kind)) {
      flashArchers(p);
      if(p.out || alive().length<2) return false;
    }
    if(horrorResponse(p,c,flashback) || p.out || alive().length<2) return false;
    let uncounterable=(p.scripted && (ruled(p,'sureAll')>0 || all.some(q=>!q.out && ruled(q,'sureEvery')) || (c.kind==='body' && ruled(p,'sureBodies')>0))) || c.entry==='voidRend' || c.entry==='decay' || !!c.prog?.sure || sureOf(p,c) || (p.scripted && c.flash && ruled(p,'sureFlash')>0) || (p.scripted && ruled(p,'chaos')>0 && !!paid.get(c)?.from?.some(s=>s.c?.artifact));
    if(!uncounterable && c.kind!=='body' && c.kind!=='land' && !c.phantom) { const owner=all.find(q=>!q.out && q.scripted && ruled(q,'dovescape')); if(owner) { log('Dovescape counters '+c.name+'.'); leave(p,c); if(c.cost>0) createBodies(p,c.cost,{...creatureToken('Bird',1,'flying'),printedColors:3}); return false; } }
    if(annexed.delete(p) && !c.phantom && !payTax(p,1) && !uncounterable) { log('Chancellor of the Annex counters '+p.id+'’s first spell, '+c.name+'.'); leave(p,c); return false; }
    if(uncounterable) log(c.name+' cannot be countered.');
    if(c.name===horror && !c.proxy) {
      uncounterable=true;
      log(horror+' cannot be countered.');
    } else if(c.name===squelcher || count(p,squelcher)) {
      uncounterable=true;
      log(c.name+' cannot be countered thanks to '+squelcher+'.');
    } else if(c.name===dromoka || (c.kind==='body' && all.some(q=>!q.out && count(q,herald)))) {
      log(c.name+' cannot be countered'+(c.name===dromoka?'':' thanks to '+herald)+'.');
      uncounterable=true;
    } else if(protectedBy || (c.kind==='body' && controls(p,rhythm))) {
      log(c.name+' cannot be countered thanks to '+(protectedBy??rhythm)+'.');
      uncounterable=true;
    }
    const by=quashed.get(c);
    if(by!==undefined) {
      quashed.delete(c);
      if(homing.delete(c)) { if(c.phantom) return false; if(flashback) leave(p,c,'exile'); else p.hand.push(c); log(c.name+' goes back to '+p.id+(flashback?'\'s exile':'\'s hand')+'.'); return false; }
      if(!uncounterable) { leave(p,c,flashback?'exile':'graveyard'); log(by+' counters '+p.id+'’s '+c.name+'.'); return false; }
    }
    // Copies share the original target. Keep them separate from the physical
    // card for counter wars, cast triggers, and graveyard destinations.
    type StackItem={owner:Player;card:Piece;copies:number;original:boolean};
    const stack:StackItem[]=[{owner:p,card:c,copies:0,original:true}];
    let last=p;
    while(true) {
      let found=false;
      for(let step=1;step<all.length;step++) {
        const q=all[(last.index+step)%all.length];
        if(q.out || !mayCast(q) || (stack.length%2===0)!==(q===p)) continue;
        if(rival && q!==p && q!==rival) continue;
        // A counterspell waits for something that matters. Fights over the pilot's own spells are always worth it.
        if(!q.plain && stack.length===1 && c.cost+stackX+Number(!!c.cmd)<(alive().length>2?3:2)) continue;
        const body=stack[stack.length-1].card.kind==='body';
        const sources=available(q);
        const top=stack[stack.length-1].card;
        const pay=(x:Piece)=>counterPayment(q,x,sources,top);
        const manaValue=top.cost+(top===c?stackX:0);
        const canCounter=!veiled.has(stack[stack.length-1].owner) && !count(stack[stack.length-1].owner,squelcher) && !(stack.length===1 && uncounterable) &&
          !['Toski, Bearer of Secrets','Supreme Verdict',"Dovin's Veto"].includes(top.name);
        const legal=(x:Piece)=>(x.instant || (!!x.prog?.snare && !x.proxy && stack.length===1)) && (x.name===stupor && x.kind==='rift'?pay(x):canCounter && (x.kind==='counter' || !!x.prog?.counter || !!x.prog?.snare ||
          (x.kind==='answer' && answersByName.get(x.name)?.target==='blue' && ((top.printedColors??0)&2)) ||
          (x.kind==='misstep' && manaValue===1) || x.kind===(body?'creatureCounter':'noncreature'))
          && (!x.prog?.counter || fits(x.prog.counter.filter,top,stack[stack.length-1].owner)) && (!x.prog?.snare || fits(x.prog.snare.filter,top,stack[stack.length-1].owner))
          && (x.entry!=='dispel' || top.instant) && (x.name!==snare || manaValue===2) && (x.name!==fluster || top.spell)
          && (x.name!=='Swan Song' || top.spell || top.enchantment) && (BARS[x.name]?.(q,top,stack[stack.length-1].owner) ?? true) && pay(x));
        const response=q.hand.find(x=>x.name!==pact && legal(x))??q.hand.find(x=>x.name===pact && legal(x));
        if(!response) {
          const stop=canCounter && !stack.some(s=>s.card.phantom)?text.foil(q,top,stack[stack.length-1].owner):undefined;
          if(!stop) continue;
          log(q.id+' answers '+top.name+' with '+stop.card.name+'.',true);
          stack.push({owner:q,card:{...stop.card,front:undefined,phantom:true,kind:'counter',cost:0,prog:{triggers:[],actives:[],statics:[],spell:stop.then,loyalty:[],keywords:[],x:0,unread:[],counter:{filter:{types:['card']},...(stop.tax?{tax:stop.tax}:{})}}},copies:0,original:true});
          last=q; found=true; break;
        }
        const {plan,pitch,life,toll}=pay(response)!;
        q.hand.splice(q.hand.indexOf(response),1);
        if(pitch) {
          q.hand.splice(q.hand.indexOf(pitch),1);
          leave(q,pitch,'exile');
        }
        if(life) q.life-=life;
        spend(q,sources,plan); if(trading.has(response)) text.barter(q,response);
        if(toll) payToll(q,toll,response);
        q.stats.spells++;
        q.stats.responses++;
        log(q.id+' casts '+response.name+' targeting '+top.name+
          (pitch?' · exiles '+pitch.name:'')+(life?' · pays '+life+' life':'')+'.',true);
        checkHandSize(q);
        film?.cast(q,response,[top],stack[stack.length-1].owner.index);
        const copies=response.name===fluster?all.reduce((sum,seat)=>sum+seat.spellsThisTurn,0):0;
        trigger(q,response);
        horrorTriggers(q);
        if(copies) log(q.id+' creates '+copies+' storm copies of '+fluster+' targeting '+top.name+'.');
        if(p.out || alive().length<2) return false;
        stack.push({owner:q,card:response,copies,original:true});
        last=q;
        found=true;
        break;
      }
      if(!found) break;
    }
    // A counter that can target a noncreature spell can be pointed at the
    // resolving Swat. Its new target has left the stack when it tries to resolve.
    if(stack.length===2 && stack[1].card.kind!=='creatureCounter' && c.kind!=='swat') {
      const counter=stack[1];
      const swat=redirection(p,x=>(counter.card.name!=='Red Elemental Blast' || !!((x.printedColors??0)&2)) &&
        (counter.card.kind!=='misstep' || x.cost===1) && (counter.card.name!==snare || x.cost===2));
      if(swat && react(p,swat,counter.owner)) {
        if(counter.copies) counter.copies--;
        else {
          stack.pop();
          leave(counter.owner,counter.card);
        }
        log(p.id+' redirects '+counter.card.name+' to '+swat.name+'. The counter loses its target.');
      }
    }
    while(stack.length>1) {
      const answer=stack.pop()!, stopped=stack[stack.length-1];
      const name=answer.card.name;
      const own=answer.card.prog?.counter; let every=0, spiked=0;
      // Whatever mana is left makes X as big as it can be.
      if(own?.tax===-1) { const pool=available(answer.owner); every=maxPayable(pool,[],0,1); const plan=payment(pool,[],every); if(plan) spend(answer.owner,pool,plan); }
      if(name==='Aether Spike') { const o=answer.owner; o.energy=(o.energy??0)+2; spiked=Math.min(o.energy,1+available(stopped.owner).reduce((n,s)=>n+(s.amount??1),0)); o.energy-=spiked; log(o.id+' gets two energy and pays '+spiked+'.'); }
      if(name==='Repulsive Mutation' && every && answer.owner.board.length) { const o=answer.owner, u=o.board.reduce((a,b)=>power(o,b)>power(o,a)?b:a); u.plus+=every*growthFactor(o); log(u.card.name+' gets '+every*growthFactor(o)+' +1/+1 counters.'); }
      if(name==='Swallowed by Leviathan') text.run(answer.owner,[{do:'surveil',n:2}],{card:answer.card});
      if(name==="Thassa's Intervention") every*=2;
      let toll9=0; if(name==='Rites of Refusal') { const o=answer.owner, open9=available(stopped.owner).reduce((n,s)=>n+(s.amount??1),0), k=Math.min(o.hand.length,Math.max(1,Math.floor(open9/3)+1)); for(let i=0;i<k;i++) throwAway(o,1); toll9=3*k; log(o.id+' discards '+k+' for Rites of Refusal.'); }
      const price=name==="Ertai's Meddling"?0:toll9?toll9:text.price(answer.owner,name,stopped.card,stopped.owner)??name==='Protect the Negotiators'?answer.owner.board.length:name==='Repulsive Mutation'?Math.max(0,...answer.owner.board.map(u=>power(answer.owner,u))):name==='Aether Spike'?spiked:own?.tax===-1?every:name==='Bring the Ending'?(stopped.owner.poison>=3?0:2):name==='Anticognition'?(rivals(answer.owner).some(q=>q.graveyard.length>=8)?0:2):name==="Silumgar's Scorn"?(answer.owner.hand.some(c=>c.subtypes.includes('Dragon')) || answer.owner.board.some(u=>is(answer.owner,u,'Dragon'))?0:1):name==='Dispelling Exhale'?(answer.owner.hand.some(c=>c.subtypes.includes('Dragon')) || answer.owner.board.some(u=>is(answer.owner,u,'Dragon'))?4:2):name==='We Say Thee Nay!'?teamwork(answer.owner):own?.sure && holds(answer.owner,own.sure,answer.card)?0:answer.card.name==='Dazzling Denial' && answer.owner.board.some(u=>is(answer.owner,u,'Bird'))?4:name===lofty && answer.owner.board.some(u=>has(u,'flying'))?4:name===jwari?1:(answer.card.prog?.counter?.taxOf!==undefined?fixed(answer.owner,answer.card.prog.counter.taxOf,answer.card):answer.card.prog?.counter?.tax) ?? answer.card.prog?.snare?.tax ?? counterTaxes.get(name);
      if(answer.original && answer.card.prog?.snare && answer.card.kind==='body') { enter(answer.owner,answer.card); onEntry(answer.owner,answer.card); } else if(answer.original && answer.card.prog?.snare && answer.card.kind==='enchantment') enchant(answer.owner,answer.card); else if(answer.original) leave(answer.owner,answer.card);
      if(name!==stupor && castVeil(stopped.owner,answer.owner)) {
        log(stopped.card.name+' cannot be countered thanks to '+summer+'.');
        continue;
      }
      if(price) {
        const n=answer.copies+Number(answer.original);
        const pool=available(stopped.owner), plan=payment(pool,[],price*n);
        if(plan) {
          spend(stopped.owner,pool,plan);
          log(stopped.owner.id+' pays '+price*n+' mana for '+name+' to keep '+stopped.card.name+'.');
          if(name==="Don't Make a Sound") { text.run(answer.owner,[{do:'surveil',n:2}],{card:stopped.card}); }
          continue;
        }
      }
      if(name==='Grip of Amnesia' && stopped.owner.graveyard.length && stopped.owner.graveyard.length<4+stopped.card.cost*2) { const o=stopped.owner, gone=o.graveyard.splice(0); o.exile.push(...gone); graveExit(o,gone); log(o.id+' exiles their graveyard to keep '+stopped.card.name+'.'); continue; }
      if(name==="Ertai's Meddling") { const o=stopped.owner, c10=stopped.card, wait=Math.max(1,every); leave(o,c10,'exile'); if(stopped.original) stopped.original=false; else stopped.copies--; if(!stopped.copies) stack.pop(); log(name+' puts '+c10.name+' off for '+wait+' turns.'); let left=wait; const tick=()=>{ if(o.out || !o.exile.includes(c10)) return; if(all[active]!==o) { pendingUpkeep.push(tick); return; } if(--left>0) { pendingUpkeep.push(tick); return; } log(c10.name+' finally happens.'); text.offerFree(o,c10); }; pendingUpkeep.push(tick); continue; }
      if(name==='Dash Hopes') { const payer=[stopped.owner,...alive().filter(q=>q!==stopped.owner && q!==answer.owner)].find(q=>!q.out && q.life>16 && (q===stopped.owner?stopped.card.cost>=4:false)); if(payer) { drain(payer,5,name); log(payer.id+' pays 5 life to counter Dash Hopes.'); continue; } }
      if(name==="Mages' Contest") { const mine=Math.max(1,Math.min(answer.owner.life-8,Math.ceil(stopped.card.cost*1.6))), theirs=Math.max(0,Math.min(stopped.owner.life-8,Math.ceil(stopped.card.cost*1.6))), win=mine>theirs, loser=win?answer.owner:stopped.owner, bid=Math.max(1,win?theirs+1:mine+1); log(loser.id+' wins the bidding at '+bid+' life.'); drain(loser,bid,name); if(!win) continue; }
      if(own?.tax===99) { const o=stopped.owner; if(o.hand.length<=1 || (o.hand.length<=3 && stopped.card.cost>=6)) { const all=o.hand.splice(0); for(const x of all) leave(o,x); if(all.length && o.watching) for(const x of all) text.fire('discard',{p:o,piece:x}); log(o.id+' discards '+all.length+' for '+name+' to keep '+stopped.card.name+'.'); continue; } }
      if(name===pact) pacts.set(answer.owner,(pacts.get(answer.owner)??0)+1);
      if(stopped.original) {
        leave(stopped.owner,stopped.card,name==='Force of Negation' || (flashback && stopped.card===c)?'exile':name===stupor?'hand':answer.card.prog?.counter?.to ?? 'graveyard');
        stopped.original=false;
      } else stopped.copies--;
      if(!stopped.copies) stack.pop();
      if(answer.owner.watching) text.countered(answer.owner,answer.card,stopped.card,stopped.owner);
      if(answer.card.name==='Swan Song') token(stopped.owner,'Bird',2,'flying');
      if(answer.card.name==="An Offer You Can't Refuse") {
        createTreasure(stopped.owner,2);
      }
      if(answer.card.name==='Arcane Denial') denials.push({caster:answer.owner,target:stopped.owner});
      if(answer.card.name==='Mana Drain') answer.owner.bank+=stopped.card.cost+(stopped.card===c?stackX:0);
      log(answer.owner.id+(name===stupor?' returns to hand ':' counters ')+stopped.owner.id+'’s '+stopped.card.name+' with '+answer.card.name+'.');
      stopped7(stopped.card,stopped.owner);
      if(stopped.owner.watching && !stopped.owner.out) text.fire('thwarted',{p:stopped.owner,piece:stopped.card});
      if(answer.owner.watching && !answer.owner.out) text.fire('countered',{p:answer.owner,piece:answer.card});
      const more=answer.card.prog?.snare?.then ?? (answer.card.prog?.counter?.or?answer.card.prog.counter.also:answer.card.prog?.spell);
      if(more?.length && !answer.owner.out) text.run(answer.owner,more,{card:answer.card,player:stopped.owner,piece:stopped.card});
    }
    return stack.length>0;
  }
  function freeResponse(p:Player,c:Piece) {
    return (c.name===deflect || c.name==='Deadly Rollick' || c.name==='Fierce Guardianship' || c.name==='Flawless Maneuver') && p.board.some(u=>u.card.cmd);
  }
  function maulingDiscount(p:Player,c:Piece) {
    return c.name===hagra && rivals(p).some(q=>!q.sources.some(s=>s.card.basic))?1:0;
  }
  function removalPayment(p:Player,c:Piece,pool:Source[]) {
    if(c.entry!=='snuff' && c.entry!=='dismember') return;
    const full=payment(pool,c.needs,discounted(p,c));
    if(full) return {plan:full,life:0,needs:c.needs,cost:discounted(p,c)};
    if(steady(p)) return;
    if(c.entry==='snuff') {
      if(p.life>4 && swampCount(p,landTypes(p),false)) return {plan:payment(pool,[],0),life:4,needs:[],cost:0};
    } else for(const life of [2,4]) {
      const needs=life===2?[4]:[];
      const cost=discounted(p,{...c,needs},c.cost-life/2);
      const plan=payment(pool,needs,cost);
      if(plan && p.life>life+(plan.life??0)) return {plan,life,needs,cost};
    }
  }
  function triumphCost(p:Player,c:Piece,life:number) {
    return p.hand.some(x=>x!==c) || (!steady(p) && p.life>3+life);
  }
  function payTriumph(p:Player) {
    if(p.hand.length) {
      const [lost]=selectCards(p,false,1);
      log(p.id+' discards '+lost.name+' for Bitter Triumph.');
    } else {
      p.life-=3;
      log(p.id+' pays 3 life for Bitter Triumph.');
    }
  }
  function responseBill(p:Player,c:Piece,pool:Source[],overloaded=false) {
    const alternative=removalPayment(p,c,pool);
    if(alternative) return alternative;
    if(freeResponse(p,c)) return {plan:payment(pool,[],0),life:0};
    if(c.name===lightning) {
      const full=payment(pool,c.needs,discounted(p,c,c.cost+2));
      if(full) return {plan:full,life:0};
      const plan=payment(pool,c.needs,discounted(p,c));
      return {plan:!steady(p) && p.life>5+(plan?.life??0)?plan:undefined,life:5};
    }
    const reduction=c.name===bend && p.board.some(u=>power(p,u)>=4)?3:maulingDiscount(p,c);
    return {plan:payment(pool,c.needs,discounted(p,c,overloaded?7:c.cost-reduction)),life:0};
  }
  function redirection(p:Player,legal:(c:Piece)=>boolean=()=>true) {
    if(!mayCast(p)) return;
    for(const c of p.hand) if(c.name==='Return the Favor') slack.set(c,-1);
    return p.hand.find(c=>(c.kind==='swat' || (c.name==='Return the Favor' && !c.proxy) || (!c.proxy && c.name===malfunction)) && legal(c) && responseBill(p,c,available(p)).plan);
  }
  function spellTarget(u?:Unit,by=all[active],c?:Piece) {
    if(u && by.watching) { aiming7(by,c ?? beingCast); text.fire('targeted',{p:by,unit:u,piece:u.card}); if(u.controller!==by) text.fire('crime',{p:by}); }
    if(u?.card.name!==goldspan || u.card.proxy) return;
    const owner=alive().find(q=>q.board.includes(u));
    if(owner) treasure(owner,repeats(owner,u.card),goldspan+' (spell target)');
  }
  function react(p:Player,c:Piece,rival?:Player,overloaded=false,subject?:Unit) {
    if(!mayCast(p)) return false;
    const pool=available(p);
    const {plan,life}=responseBill(p,c,pool,overloaded);
    if(!plan || !p.hand.includes(c) || !c.instant) return false;
    if(c.entry==='triumph' && !triumphCost(p,c,plan.life??0)) return false;
    p.hand.splice(p.hand.indexOf(c),1);
    spend(p,pool,plan);
    p.stats.spells++;
    p.stats.responses++;
    if(life) p.life-=life;
    if(c.entry==='triumph') payTriumph(p);
    log(p.id+' responds with '+c.name+(overloaded?' with overload':'')+(life?' · pays '+life+' life':'')+'.',true);
    film?.cast(p,c,[subject],rival?.index);
    spellTarget(subject,p,c);
    if(!resolves(p,c,rival)) return false;
    leave(p,c);
    return true;
  }
  function inspiringCall(p:Player) {
    const bodies=p.board.filter(u=>u.plus>0);
    draw(p,bodies.length);
    for(const u of bodies) u.protected=true;
    log(p.id+' draws '+bodies.length+' and protects creatures with +1/+1 counters.');
  }
  function scryShield(p:Player,c:Piece) {
    if(shields.get(c.name)?.scry && p.library.length) {
      arrangeTop(p,'scry',1,!!count(p,maniac));
      log(p.id+' scries 1 with '+c.name+'.');
    }
  }
  // Capture the permanents present on resolution. Later entries get no benefit.
  function protectPermanents(p:Player,c:Piece,gift:boolean) {
    const rule=shields.get(c.name)!;
    if(c.name===truce) playerHex.add(p);
    const armor=rule.indestructible && (c.name!==truce || gift);
    for(const u of p.board) {
      if(rule.hex) u.hex=true;
      if(armor) u.protected=true;
    }
    for(const t of objects(p,false,[p],true)) if(!t.unit && t.card) {
      if(rule.hex) permanentHex.add(t.card);
      if(armor) permanentArmor.add(t.card);
    }
    if(rule.hex) treasureHex.set(p,p.treasures);
    if(armor) treasureArmor.set(p,p.treasures);
    log(p.id+' gives its permanents '+[rule.hex?'hexproof':'',armor?'indestructible':''].filter(Boolean).join(' and ')+' with '+c.name+'.');
  }
  function defendPlayer(q:Player,p:Player,c:Piece) {
    if(q!==p && dark(c) && castVeil(q,p)) return true;
    const spell=q.hand.find(x=>x.name===truce && x.kind==='guard');
    if(spell && p!==q && !playerHex.has(q) && respondShield(q,spell,p,false)) q.stats.saves++;
    return playerHex.has(q) && p!==q;
  }
  function respondShield(p:Player,c:Piece,opponent:Player,needsArmor:boolean,subject?:Unit) {
    if(!mayCast(p)) return false;
    const gift=c.name===truce && needsArmor;
    if(gift) log(p.id+' promises '+opponent.id+' a card with '+truce+'.');
    if(!react(p,c,opponent,false,subject)) return false;
    if(gift && !opponent.out) {
      draw(opponent,1);
      log(opponent.id+' draws the promised card.');
    }
    if(p.out) return false;
    if(shields.get(c.name)?.permanents) protectPermanents(p,c,gift);
    return true;
  }
  function colorShield(p:Player,u:Unit,color:number) {
    if(!color || has(u,'shroud')) return false;
    const helper=abilityLimit(p)==='none' && p.board.find(x=>x.card.name===mother && ready(p,x) &&
      !x.card.proxy && !protectedFrom(u,x.card));
    if(helper) {
      helper.tapped=true;
      log(p.id+' taps '+mother+' to protect '+u.card.name+'.');
    } else {
      const spell=p.hand.find(c=>c.kind==='colorGuard' && !protectedFrom(u,c) && responseBill(p,c,available(p)).plan);
      if(!spell || !react(p,spell,undefined,false,u)) return false;
      if(spell.guardDraw) draw(p,1);
      if(spell.guardScry) arrangeTop(p,'scry',1);
    }
    u.immunity=(u.immunity??0)|(color & -color);
    shedProtected(p,u);
    casualties();
    p.stats.saves++;
    return true;
  }
  function resolveWill(p:Player,attack:boolean,protect:boolean) {
    for(const unit of p.board) {
      if(attack) unit.airborne=unit.vigilant=unit.twice=true;
      if(protect) {
        unit.linked=unit.protected=true;
        unit.immunity=31;
        shedProtected(p,unit);
      }
    }
    log(p.id+' resolves '+akroma+' · '+(attack && protect?'both modes':attack?'attack mode':'protection mode')+'.');
    casualties();
  }
  function applyPump(p:Player,c:Piece,target?:Unit) {
    const effect=c.pump!;
    if(!effect.team && (!target || !p.board.includes(target) || protectedFrom(target,c) || has(target,'shroud'))) return;
    for(const u of effect.team?p.board:[target!]) {
      u.boost+=effect.power;
      u.defense+=effect.toughness;
      u.gained=(u.gained??[]).concat(effect.keys);
      if(effect.untap) u.tapped=false;
    }
    if(effect.draw) draw(p,1);
  }
  function saveTeam(p:Player,threatened:Unit[]) {
    if(abilityLimit(p)!=='none') return false;
    const spirit=p.board.find(u=>u.card.entry==='selfless');
    if(!spirit || !threatened.some(u=>u!==spirit && !has(u,'indestructible'))) return false;
    sacrifice(p,spirit,spirit.card.name);
    for(const u of p.board) u.protected=true;
    p.stats.saves++;
    log(p.id+' grants indestructible with Selfless Spirit.');
    return true;
  }
  function shield(p:Player,u:Unit,opponent:Player,threat:Piece | {kind:'combat';damage:number;deadly:boolean;colors:number}) {
    if((threat.kind==='destroy' || threat.kind==='duel' || threat.kind==='combat' ||
      (threat.kind==='damage' && u.damage+3>=tough(p,u))) && saveTeam(p,[u])) return;
    if('name' in threat && threat.kind!=='wipe' && dark(threat) && castVeil(p,opponent) && covered.has(u.card)) return;
    const color='damage' in threat?threat.colors:threat.kind==='wipe'?0:(threat.printedColors??0)&31;
    if(color && colorShield(p,u,color)) return;
    if(u.card.legendary && !has(u,'shroud') && p.sources.some(s=>s.card.name===plaza)) {
      const land=tapLand(p,plaza,3);
      if(land) {
        takeSource(p,land,'exile');
        u.hex=u.protected=true;
        p.stats.saves++;
        log(p.id+' exiles '+plaza+' to protect '+u.card.name+'.');
        return;
      }
    }
    const will=p.hand.find(c=>c.kind==='akroma');
    if(will && (color || ['destroy','duel','wipe','combat','damage'].includes(threat.kind))) {
      const both=p.board.some(x=>x.card.cmd);
      if(react(p,will,opponent)) {
        resolveWill(p,both,true);
        p.stats.saves++;
        return;
      }
    }
    if('damage' in threat) {
      const trick=p.hand.find(c=>c.pump && c.instant && (c.pump.team || (!has(u,'shroud') && !protectedFrom(u,c))) &&
        (c.pump.keys.includes('indestructible') || (!threat.deadly && tough(p,u)+c.pump.toughness>threat.damage)));
      if(trick && react(p,trick,opponent,false,trick.pump?.team?undefined:u)) { applyPump(p,trick,u); p.stats.saves++; return; }
    }
    if((['destroy','duel','wipe','combat','damage'].includes(threat.kind)) && armorMondrak(p,u)) return;
    if(p.watching && !('damage' in threat) && threat.kind!=='wipe' && threat.kind!=='damage' && text.dodge(p,u,opponent,['destroy','duel'].includes(threat.kind))) return;
    if(!('damage' in threat) && threat.kind!=='wipe' && bodyValue(p,u)>=4) {
      const trick=p.hand.find(c=>c.pump && c.instant && !shields.has(c.name) && !has(u,'shroud') && !protectedFrom(u,c) && (c.pump.keys.includes('hexproof') || (['destroy','duel'].includes(threat.kind) && c.pump.keys.includes('indestructible'))));
      if(trick && react(p,trick,opponent,false,u)) { applyPump(p,trick,u); p.stats.saves++; return; }
    }
    if(!mayCast(p)) return;
    const wipe=threat.kind==='wipe';
    const destroy=wipe || threat.kind==='destroy' || threat.kind==='duel';
    const pool=available(p);
    const armor=u.card.legendary && !has(u,'shroud') && (destroy || 'damage' in threat || threat.kind==='damage') &&
      p.hand.find(c=>c.name===coat && c.kind==='equipment' && c.flash);
    if(armor) {
      const cost=discounted(p,armor,armor.cost-count(p,'Danitha Capashen, Paragon'));
      const plan=payment(pool,armor.needs,cost);
      if(plan) {
        spend(p,pool,plan);
        p.hand.splice(p.hand.indexOf(armor),1);
        p.stats.responses++; p.stats.spells++;
        log(p.id+' flashes in '+coat+'.',true);
        if(resolves(p,armor,opponent)) {
          placeGear(p,armor,u);
          if(has(u,'indestructible')) p.stats.saves++;
        }
        return;
      }
    }
    const choices=p.hand.filter(c=>{
      const rule=shields.get(c.name);
      if(c.proxy || (c.kind==='call' && u.plus<=0)) return false;
      if(!c.instant || !rule || (!rule.team && has(u,'shroud'))) return false;
      if(c.name===rebirth) return !u.token && !u.reborn && p.life>2 &&
        (destroy || 'damage' in threat || (threat.kind==='damage' && u.damage+3>=tough(p,u))) &&
        !!payment(pool,c.needs,discounted(p,c));
      if('damage' in threat) {
        const survives=!threat.deadly && tough(p,u)+(rule.toughness??0)+Number(!!rule.counter)>threat.damage;
        if(!rule.indestructible && !survives) return false;
      } else if(threat.kind==='damage') {
        const damage=u.damage+3;
        if(damage<tough(p,u)) return false;
        if(!rule.hex && !rule.indestructible && tough(p,u)+(rule.toughness??0)+Number(!!rule.counter)<=damage) return false;
      } else if(!(rule.hex && !wipe) && !(rule.indestructible && destroy)) return false;
      return freeResponse(p,c) || !!payment(pool,c.needs,discounted(p,c));
    });
    const score=(c:Piece)=>c.cost-(wipe && shields.get(c.name)!.team?10:0)-
      (wipe && shields.get(c.name)!.permanents && 'name' in threat && ['Vandalblast','Austere Command'].includes(threat.name)?10:0);
    const answer=choices.sort((a,b)=>score(a)-score(b))[0];
    if(!answer) {
      if(!wipe && p.board.includes(u)) evade(p,opponent,[u]);
      return;
    }
    log(p.id+' faces '+('damage' in threat?'lethal combat damage to '+u.card.name:threat.name+(wipe?'':' targeting '+u.card.name))+'.');
    if(!respondShield(p,answer,opponent,wipe || 'damage' in threat,shields.get(answer.name)?.team?undefined:u)) return;
    if(answer.name===rebirth) {
      drain(p,2,rebirth);
      u.reborn=true;
      return;
    }
    if(answer.kind==='call') {
      inspiringCall(p);
      p.stats.saves++;
      return;
    }
    const rule=shields.get(answer.name)!;
    if(answer.name===rootborn) {
      const copy=p.board.filter(x=>x.token).sort((a,b)=>b.card.p-a.card.p)[0];
      if(copy) {
        createBodies(p,1,copy.card);
        log(p.id+' populates with '+copy.card.name+'.');
      }
    }
    if(!rule.permanents) for(const body of rule.team?p.board:[u]) {
      if(answer.name==="Gaea's Gift") body.reach=body.trample=true;
      if(answer.name==='Take Up the Shield') body.linked=true;
      body.hex ||= rule.hex;
      body.protected ||= rule.indestructible;
      if(rule.untap) body.tapped=false;
      if(rule.counter) grow(p,body);
      const bonus=answer.name==="Blacksmith's Skill" && body.card.artifact?2:0;
      body.boost+=(rule.power??0)+bonus;
      body.defense+=(rule.toughness??0)+bonus;
    }
    scryShield(p,answer);
    gainLife(p,rule.life??0);
    p.stats.saves++;
    if(!rule.permanents) log(p.id+' protects '+(rule.team?'its creatures':u.card.name)+' with '+answer.name+'.');
  }
  function legalVictim(c:Piece,u:Unit,own=false) {
    if(u.controller?.scripted && all.some(q=>!q.out && ruled(q,'densefoliage' as never))) return false;
    return !protectedFrom(u,c) && (own || (!has(u,'hexproof') && !(dark(c) && covered.has(u.card)))) && !has(u,'shroud') && (c.kind!=='duel'||!u.card.black) &&
      (!has(u,'indestructible') || ['bounce','exile','path','rift','warp'].includes(c.kind));
  }
  const flexible=['Beast Within','Generous Gift',"Assassin's Trophy"];
  /** How much a player wants to answer something now: a real threat comes first, a 3/3 after a good creature of one's own. */
  const urge=(score:number)=>Math.max(1.5,Math.min(8,1+score*0.9));
  /** Not worth a card that could destroy anything: a mana rock, or less than the best creature there. */
  const petty=(p:Player,c:Piece,best:ObjectRef)=>{ const t=target(p,c); return best.score<5 || (!!t && best.score<=threat(t.q,t.u)+1.5); };
  function compensate(q:Player,c:Piece) {
    if(q.out) return;
    if(c.name==="Assassin's Trophy") findBasics(q,1,false,0,false);
    if(c.name==='Beast Within') token(q,'Beast',3);
    if(c.name==='Generous Gift') token(q,'Elephant',3);
    if(c.name==='Pongify') token(q,'Ape',3);
    if(c.name==='Rapid Hybridization') token(q,'Frog Lizard',3);
  }
  function untapPermanents(p:Player,artifactsOnly:boolean) {
    for(const u of p.board) if(!artifactsOnly || u.card.artifact) u.tapped=false;
    for(const s of p.sources) if(artifactsOnly?s.card.artifact:s.card.kind!=='land') s.spent=false;
    for(const c of p.artifacts) if(!heldItems.has(c)) { tappedArtifacts.delete(c); tappedNexus.delete(c); }
    const ring=ringOf(p);
    if(ring) rings.get(ring)!.tapped=false;
  }
  function untapLands(p:Player,n:number) {
    const lands=p.sources.filter(s=>s.spent && s.card.kind==='land')
      .sort((a,b)=>b.amount-a.amount || (a.lifeCost??0)-(b.lifeCost??0)).slice(0,n);
    for(const land of lands) land.spent=false;
    return 'untaps '+lands.length+(lands.length===1?' land':' lands');
  }
  function payWard(p:Player,q:Player,c:Piece,u:Unit) {
    if(c.entry==='voidRend' || c.entry==='decay' || q===p || (c.spell && (count(p,squelcher) || veiled.has(p)))) return true;
    if(p.scripted && ruled(p,'nowhere')) return true;
    if(q.scripted && ruled(q,'glass') && glassed.get(u)!==all[active].did) { glassed.set(u,all[active].did); log(u.card.name+' counters '+c.name+', the first thing to target it this turn.'); return false; }
    const times=repeats(q,u.card);
    const granted=2*u.equipment.filter(x=>x.entry==='regalia').length+
      (u.card.legendary?copies(q,'Flowering of the White Tree'):0)+(u.card.prog?.ward??0)+(q.scripted?warded(q,u):0);
    if(u.card.name==='Axebane Ferox') { const fuel=p.graveyard.filter(x=>x!==c && x.cost>0).sort((a,b)=>b.cost-a.cost), got:Piece[]=[]; let sum=0; for(const x of fuel) { if(sum>=4) break; got.push(x); sum+=x.cost; } if(sum<4) { log(u.card.name+' counters '+c.name+' with ward.'); return false; } for(const x of got) p.graveyard.splice(p.graveyard.indexOf(x),1); p.exile.push(...got); graveExit(p,got); log(p.id+' collects evidence for '+u.card.name+'.'); }
    const lost=u.card.prog?.wardDiscard??0, given=(u.card.prog?.wardSac??0)+(u.controller?.scripted?ruled(u.controller,'tamerWard'):0);
    if(lost) {
      const picky=u.card.name==='Saruman of Many Colors', apt=picky?p.hand.filter(x=>x!==c && (x.spell || x.enchantment)):p.hand;
      if(apt.length<lost) { log(u.card.name+' counters '+c.name+' with ward.'); return false; }
      if(picky) { const x=apt.sort((a,b)=>a.cost-b.cost)[0]; p.hand.splice(p.hand.indexOf(x),1); leave(p,x); if(p.watching) text.fire('discard',{p,piece:x}); } else throwAway(p,lost);
      log(p.id+' discards '+lost+' for ward from '+u.card.name+'.');
    }
    if(given) {
      const refs=objects(p,false,[p]).filter(r=>!r.card?.cmd).sort((a,b)=>a.score-b.score).slice(0,given);
      if(refs.length<given) { log(u.card.name+' counters '+c.name+' with ward.'); return false; }
      for(const r of refs) giveUp(p,r,'ward');
    }
    if(u.card.prog?.wardPoison) { if(p.poison+u.card.prog.wardPoison>=poisonLimit || (p.poison>0 && c.cost<5)) { log(u.card.name+' counters '+c.name+' with ward.'); return false; } addPoison(q,p,u.card.prog.wardPoison); log(p.id+' takes '+u.card.prog.wardPoison+' poison counters for ward from '+u.card.name+'.'); }
    const blood=(u.card.prog?.wardLife??0)+(u.controller?.scripted && ruled(u.controller,'parnesse')?4:0)+(u.card.cmd && u.controller?.scripted && ruled(u.controller,'cultWard')?3:0);
    if(blood) {
      if(p.life<=blood || steady(p)) { log(u.card.name+' counters '+c.name+' with ward.'); return false; }
      p.life-=blood;
      log(p.id+' pays '+blood+' life for ward from '+u.card.name+'.');
    }
    if(granted) {
      const pool=available(p), plan=payment(pool,[],granted*times);
      if(!plan) { log(u.card.name+' counters '+c.name+' with ward.'); return false; }
      spend(p,pool,plan);
      log(p.id+' pays '+granted*times+' mana for ward from '+u.card.name+'.');
    }
    if(u.card.name===throne && !u.card.proxy) {
      const pool=available(p), plan=payment(pool,[],2*times);
      if(!plan) { log(throne+' counters '+c.name+' with ward.'); return false; }
      spend(p,pool,plan);
      log(p.id+' pays '+2*times+' mana for ward from '+throne+'.');
    }
    if(!count(q,squelcher)) return true;
    const cost=2*count(q,squelcher)*times;
    if(p.life<=cost || steady(p)) {
      log(squelcher+' counters '+c.name+' with ward.');
      return false;
    }
    p.life-=cost;
    log(p.id+' pays '+cost+' life for ward from '+squelcher+'.');
    return true;
  }
  function removeTarget(p:Player,c:Piece,q:Player,u:Unit) {
    if(!q.board.includes(u) || q.out) return;
    if(!payWard(p,q,c,u)) return;
    if(q!==p) shield(q,u,p,c);
    if(!q.board.includes(u) || !legalVictim(c,u,q===p) || q.out || p.out) {
      log(c.name+' fails to remove '+u.card.name+'.');
      return;
    }
    if(c.kind==='warp') {
      remove(q,u,'library');
      revealWarp(q);
      casualties();
      p.stats.kills++;
      return;
    }
    if(c.name==='Swords to Plowshares') gainLife(q,power(q,u));
    if(c.kind==='destroy'||c.kind==='duel') casualties(destroyed([{p:q,u}]));
    else remove(q,u,c.kind==='bounce'||c.kind==='rift'?'hand':'exile');
    if(c.name===shift && q.library.length) {
      const original=q.library.shift()!;
      const face={...creatureToken('Manifest',2,''),printedColors:0,subtypes:[]};
      enter(q,face);
      const body=q.board.find(x=>x.card===face);
      if(body) body.hiddenCard=original;
      log(q.id+' manifests the top card as a face-down 2/2.');
    }
    if(c.name===snap) log(p.id+' '+untapLands(p,2)+' with '+snap+'.');
    if(c.kind==='path') findBasics(q,1);
    compensate(q,c);
    casualties();
    if(!q.board.includes(u)) p.stats.kills++;
  }
  // Keep identity until resolution. Other spells may have spent a Treasure or moved an attachment.
  function objects(p:Player,artifactsOnly:boolean,owners=rivals(p),lands=false) {
    const refs:ObjectRef[]=[];
    for(const q of owners) {
      for(const pile of [q.artifacts,q.loose,...q.board.map(u=>u.equipment),q.enchantments,...q.board.map(u=>u.auras)]) {
        for(const card of pile) {
          if(artifactsOnly && (!card.artifact || (!suppressed.has(card) && (card.name==='Darksteel Plate' || card.name===coat || card.kind==='oneRing')))) continue;
          refs.push({q,card,name:card.name,score:card.cost+2,take:to=>{
            const i=pile.indexOf(card);
            if(i<0) return false;
            pile.splice(i,1);
            if(card.kind==='anthem') q.anthem--;
            if(card.kind==='landAura') q.landLinks.delete(card);
            if(card.kind==='aura' && to==='graveyard') dropAura(q,card);
            else leave(q,card,to);
            return true;
          }});
        }
      }
      for(const mana of q.sources) {
        if(artifactsOnly ? !mana.card.artifact || (!suppressed.has(mana.card) && mana.card.text==='indestructible') : !lands && mana.card.kind==='land') continue;
        refs.push({q,card:mana.card,name:mana.card.name,score:lands?mana.card.cost+2:mana.amount+1,take:to=>takeSource(q,mana,to)});
      }
      if(!artifactsOnly) for(const w of q.walkers) if(w.siege===undefined) refs.push({q,card:w.card,name:w.card.name,score:w.loyalty+2,take:to=>{
        const i=q.walkers.indexOf(w);
        if(i<0) return false;
        if(to==='graveyard') removeWalker(q,w,false);
        else {
          q.walkers.splice(i,1);
          leave(q,w.card,to);
        }
        return true;
      }});
      if(q.treasures) refs.push({q,name:'Treasure',score:1,take:()=>{
        if(!q.treasures) return false;
        loseTreasure(q);
        return true;
      }});
      for(const unit of q.board) {
        if(artifactsOnly && (!unit.card.artifact || has(unit,'indestructible'))) continue;
        refs.push({q,unit,card:unit.card,name:unit.card.name,score:p.plain?power(q,unit)+(unit.card.cmd?4:1):threat(q,unit)});
      }
    }
    if(leaving) for(const r of refs) if(r.take && r.card) { const take=r.take, {q,card}=r; r.take=to=>{ const done=take(to); if(done) q.onLeave?.({card}); return done; }; }
    return refs;
  }
  const boseiju='Boseiju, Who Endures', otawara='Otawara, Soaring City';
  function hiddenPermanent(t:ObjectRef) {
    return t.card?t.card.entry==='lotus' || absent.has(t.card) || permanentHex.has(t.card):(treasureHex.get(t.q)??0)>=t.q.treasures;
  }
  function guardPermanent(p:Player,t:ObjectRef,destruction:boolean,mass=false) {
    const q=t.q;
    if(q===p || q.out || !mayCast(q)) return;
    const pool=available(q);
    const response=q.hand.filter(c=>{
      const rule=shields.get(c.name);
      if(c.kind!=='guard' || !rule || !c.instant || c.proxy) return false;
      if(!rule.permanents && !["Tamiyo's Safekeeping","Blacksmith's Skill"].includes(c.name) &&
        !(c.name===escapeSpell && (!t.card || t.card.artifact))) return false;
      if(!(destruction && rule.indestructible) && !rule.hex) return false;
      return !!payment(pool,c.needs,discounted(q,c));
    }).sort((a,b)=>{
      const priority=(c:Piece)=>mass && shields.get(c.name)?.permanents?10:0;
      return a.cost-priority(a)-b.cost+priority(b);
    })[0];
    if(!response) {
      if(!mass) evadeObjects(p,q,[t],false);
      return;
    }
    if(!respondShield(q,response,p,mass)) return;
    const rule=shields.get(response.name)!;
    if(!rule.permanents) {
      if(t.card) {
        permanentHex.add(t.card);
        permanentArmor.add(t.card);
      } else {
        treasureHex.set(q,Math.max(1,treasureHex.get(q)??0));
        treasureArmor.set(q,Math.max(1,treasureArmor.get(q)??0));
      }
      gainLife(q,rule.life??0);
      scryShield(q,response);
      log(q.id+' protects '+t.name+' with '+response.name+'.');
    }
    q.stats.saves++;
  }
  function eligible(p:Player,c:Piece,t:ObjectRef) {
    const {q,unit,card}=t;
    if(p.watching && p.scripted && text.shy(p,t,c)) return false;
    if(p!==q && card && dark(c) && covered.has(card)) return false;
    if(p!==q && !unit && hiddenPermanent(t)) return false;
    if(q.out || (p!==q && card?.entry==='lotus') || (unit && (protectedFrom(unit,c) || !q.board.includes(unit) || has(unit,'shroud') || (p!==q && has(unit,'hexproof'))))) return false;
    const artifact=!card || !!card.artifact;
    switch(c.entry) {
      case 'meteor': return p!==q && card?.kind!=='land';
      case 'mortify': return !!unit || !!card?.enchantment;
      case 'snuff': return !!unit && !unit.card.black;
      case 'triumph': return !!unit || card?.kind==='walker';
      case 'voidRend': return card?.kind!=='land';
      case 'decay': return card?.kind!=='land' && (card?.cost??0)<=3;
      case 'resculpt': return artifact || !!unit;
      case 'slip': case 'defile': case 'dismember': return !!unit;
    }
    if(c.kind==='abradeDamage') return !!unit;
    if(c.kind==='abradeArtifact') return artifact;
    switch(answersByName.get(c.name)?.target) {
      case 'blue': return !!((card?.printedColors??0)&2) || (c.name==='Pyroblast' && c.kind==='redirectedBlast');
      case 'artifactOrCreature': return artifact || !!unit;
      case 'creature': return !!unit;
      case 'nonartifact': return !!unit && !artifact;
      case 'creatureWalker': return !!unit || card?.kind==='walker';
      case 'creatureOrEnchantment': return !!unit || !!card?.enchantment;
      case 'nonland': return card?.kind!=='land';
      case 'large': return (card?.cost??0)>=4;
      case 'artifactCreatureWalker': return artifact || !!unit || card?.kind==='walker';
      case 'artifactOrEnchantment': return artifact || !!card?.enchantment;
    }
    if(c.name===witch) return p!==q && (artifact || card?.enchantment);
    if(c.name===loran) return artifact || card?.enchantment;
    if(c.name===boseiju) return p!==q && (artifact || card?.enchantment || (card?.kind==='land' && !card.basic));
    if(c.name===otawara) return artifact || !!unit || card?.enchantment || card?.kind==='walker';
    if(c.kind==='feed') return p!==q && (!!unit || card?.enchantment);
    if(c.name===horror && c.kind==='rift') return card?.kind!=='land';
    if(c.kind==='rift') return p!==q && card?.kind!=='land';
    if(c.kind==='blast') return p!==q && artifact;
    if(c.kind==='warp') return true;
    if(c.kind==='shatter') return artifact;
    if(c.kind==='disenchant') return artifact || card?.enchantment;
    if(c.kind==='eraseEnchantment') return card?.enchantment;
    if(c.name==="Assassin's Trophy" && p===q) return false;
    return !!unit && legalVictim(c,unit,p===q);
  }
  function indestructible(t:ObjectRef) {
    if(!t.unit && (t.card?permanentArmor.has(t.card):(treasureArmor.get(t.q)??0)>=t.q.treasures)) return true;
    if(t.card && suppressed.has(t.card) && !t.unit) return false;
    if(t.card?.kind==='land' && t.q.watching && text.sacred(t.card)) return true;
    if(!t.unit && t.card && t.q.scripted && /^(Sword|Shield|Helm) of Kaldra$/.test(t.card.name) && ruled(t.q,'kaldra')) return true;
    return t.unit?has(t.unit,'indestructible'):t.card?.kind==='oneRing' || t.name==='Darksteel Plate' || t.name===coat || t.card?.text==='indestructible';
  }
  function shrinkAmount(p:Player,c:Piece) {
    if(c.entry==='defile') return swampCount(p,landTypes(p),false);
    if(c.entry==='slip') return morbid?13:1;
    if(c.entry==='dismember') return 5;
    return 0;
  }
  function usefulAnswer(p:Player,c:Piece,t:ObjectRef) {
    if(c.entry==='slip' || c.entry==='defile' || c.entry==='dismember')
      return !!t.unit && shrinkAmount(p,c)>=tough(t.q,t.unit)-(indestructible(t)?0:t.unit.damage);
    return c.entry==='resculpt' || answersByName.get(c.name)?.exile || !indestructible(t);
  }
  /** What a ritual could pay for, worked out while looking for something to cast. */
  const ventured=new WeakMap<Player,object>();
  const follows=new Map<Piece,Piece[]>(), annexed=new Set<Player>();
  function optionsFor(p:Player,c:Piece,owners:Player[]) {
    return objects(p,false,owners,true).filter(t=>eligible(p,c,t) &&
      (c.name!=='Abrade' || c.kind==='abradeDamage' || !t.unit || t.card?.artifact || tough(t.q,t.unit)<=t.unit.damage+3) &&
      (c.name===otawara || ['rift','warp','bounce','exile','path'].includes(c.kind) || usefulAnswer(p,c,t)))
      .sort((a,b)=>b.score-a.score);
  }
  // Check for a useful alternative before spending a response, but select only
  // after Swat survives counters. Restrictions belong to the original controller.
  function redirect(p:Player,c:Piece,t:ObjectRef):ObjectRef {
    if(t.q!==p && t.unit) t=text.skited(t,p,c);
    const defender=t.q;
    const swat=redirection(defender);
    if(!swat || defender.out || defender===p || p.out) return t;
    const choices=()=>{
      const normal=optionsFor(p,c,rivals(defender));
      // Pyroblast can legally be diverted to a nonblue permanent, where it has no effect.
      return normal.length || c.name!=='Pyroblast'?normal:optionsFor(p,{...c,kind:'redirectedBlast'},rivals(defender));
    };
    if(!choices().length || !react(defender,swat,p)) return t;
    const next=choices()[0];
    if(!next) return t;
    if(swat.prog?.after2) text.run(defender,swat.prog.after2,{card:swat,piece:c});
    if(next.unit!==t.unit) spellTarget(next.unit);
    log(defender.id+' redirects '+c.name+' from '+t.name+' to '+next.q.id+'’s '+next.name+'.');
    return next;
  }
  function chooseAnswer(p:Player,c:Piece,initial:ObjectRef) {
    if(c.name!=='Abrade') return c;
    const artifact=!initial.card || initial.card.artifact;
    log(p.id+' chooses '+(artifact?'destroy artifact':'3 damage to a creature')+' for Abrade.');
    return {...c,kind:artifact?'abradeArtifact':'abradeDamage'};
  }
  function interact(p:Player,c:Piece,initial:ObjectRef) {
    const t=redirect(p,c,initial);
    if(c.name==='Pyroblast' && !((t.card?.printedColors??0)&2)) {
      log('Pyroblast has no effect on '+t.name+'.');
      return;
    }
    const {q,unit,card}=t;
    const bounce=c.name===otawara || c.name===horror;
    if(p.out || !eligible(p,c,t)) return;
    const rule=c.entry==='resculpt'?{...answersByName.get(c.name),exile:true}:answersByName.get(c.name);
    const threat={...c,kind:shrinkAmount(p,c)?'shrink':c.kind==='abradeDamage'?'damage':bounce?'bounce':rule?.exile?'exile':'destroy'};
    if(unit && !payWard(p,q,c,unit)) return;
    if(unit && p!==q) shield(q,unit,p,threat);
    if(!unit && p!==q && dark(c) && card && castVeil(q,p) && covered.has(card)) return;
    if(!unit) guardPermanent(p,t,!bounce && !rule?.exile);
    if(p.out || !eligible(p,c,t)) {
      log(c.name+' loses its target.');
      return;
    }
    if(unit && threat.kind==='shrink') {
      const n=shrinkAmount(p,c);
      unit.boost-=n; unit.defense-=n;
      log(c.name+' gives '+unit.card.name+' −'+n+'/−'+n+' this turn.');
      casualties();
      if(!q.board.includes(unit)) p.stats.kills++;
      return;
    }
    if(unit && c.kind==='abradeDamage') {
      unit.damage+=3; if(p.watching) text.scald(p,c,q,unit,3);
      casualties();
      if(!q.board.includes(unit)) p.stats.kills++;
      log('Abrade deals 3 damage to '+t.name+'.');
      return;
    }
    if(unit && c.name==='Dispatch') {
      unit.tapped=true;
      if(artifactCount(p)<3) {
        log('Dispatch taps '+t.name+'.');
        return;
      }
    }
    const mv=card?.cost??0;
    const prevented=!bounce && !rule?.exile && indestructible(t);
    if(!prevented) {
      if(unit) {
        if(bounce || rule?.exile) remove(q,unit,bounce?'hand':'exile');
        else casualties(destroyed([{p:q,u:unit}]));
        if(!q.board.includes(unit)) p.stats.kills++;
      } else if(!t.take?.(bounce?'hand':rule?.exile?'exile':'graveyard')) return;
      casualties();
    }
    const result=prevented || (unit && q.board.includes(unit))?' leaves in play ':bounce?' returns ':rule?.exile?' exiles ':' destroys ';
    if(c.entry==='resculpt' && !q.out) createBodies(q,1,{...creatureToken('Elemental',4,''),printedColors:10});
    if(rule?.human && !q.out) token(q,'Human');
    if(rule?.gain && !q.out) gainLife(q,rule.gain);
    if(rule?.loss) drain(p,rule.loss,c.name);
    log(c.name+result+q.id+'’s '+t.name+'.'+(rule?.loss?' '+p.id+' loses '+rule.loss+' life.':
      rule?.gain?' '+q.id+' gains '+rule.gain+' life.':rule?.human?' '+q.id+' creates a Human.':''));
    if(c.kind==='feed') {
      drain(p,mv,c.name);
      log(p.id+' loses '+mv+' life to Feed the Swarm.');
    }
    if(c.name===boseiju && !q.out) {
      const land=findBasics(q,1,false,31,false);
      log(q.id+' searches with Boseiju · '+(land||'no land with a basic land type')+'.');
    }
  }
  function feedTarget(p:Player,c:Piece) {
    return optionsFor(p,c,rivals(p)).find(t=>(t.card?.cost??0)<p.life);
  }
  function channel(p:Player) {
    for(const c of p.hand) {
      if(c.kind!=='land' || c.proxy || (c.entry!=='sokenzan' && ![boseiju,otawara,takenuma].includes(c.name))) continue;
      const legends=p.board.filter(u=>u.card.legendary).length;
      const cost=Math.max(1,(c.name===boseiju?2:4)-legends);
      const pool=available(p), plan=payment(pool,[c.entry==='sokenzan'?8:c.name===boseiju?16:c.name===takenuma?4:2],cost);
      if(!plan) continue;
      if(c.entry==='sokenzan') {
        spend(p,pool,plan);
        p.hand.splice(p.hand.indexOf(c),1);
        leave(p,c);
        const start=p.board.length;
        createBodies(p,2,{...creatureToken('Spirit',1,''),printedColors:0});
        for(const u of p.board.slice(start)) u.gained=['haste'];
        log(p.id+' channels '+c.name+' for '+cost+' mana and creates Spirits with haste.');
        return true;
      }
      if(c.name===takenuma) {
        if(!returnCandidate(p,c) && p.library.length<=3) continue;
        spend(p,pool,plan);
        p.hand.splice(p.hand.indexOf(c),1);
        leave(p,c);
        const n=mill(p,3);
        p.stats.milled+=n;
        log(p.id+' channels '+c.name+' for '+cost+' mana and mills '+n+'.');
        returnToHand(p,c);
        return true;
      }
      const target=optionsFor(p,c,rivals(p))[0];
      if(!target) continue;
      spend(p,pool,plan);
      p.hand.splice(p.hand.indexOf(c),1);
      leave(p,c);
      log(p.id+' channels '+c.name+' for '+cost+' mana targeting '+target.name+'.');
      interact(p,c,target);
      return true;
    }
    return false;
  }
  const wildPower=(p:Player)=>p.board.reduce((n,u)=>is(p,u,'Human')?n:Math.max(n,power(p,u)),0);
  function matchesMode(t:ObjectRef,m:Mode) {
    switch(m) {
      case 'artifacts': return !t.card || t.card.artifact;
      case 'enchantments': return t.card?.enchantment;
      case 'creatures': return !!t.unit;
      case 'small creatures': return t.unit && t.unit.card.cost<=3;
      case 'large creatures': return t.unit && t.unit.card.cost>=4;
      case 'graveyards': return false;
    }
  }
  // Value each permanent once even when several selected modes affect it.
  /** Whether everybody else would lose clearly more than this player if every creature went. */
  function clears(p:Player) {
    if(cornered(p)) return true;
    const worth=(q:Player)=>q.board.reduce((n,u)=>n+(has(u,'indestructible')?0:bodyValue(q,u)),0), theirs=rivals(p).map(worth), most=Math.max(0,...theirs);
    return p.plain || theirs.length<2 || theirs.reduce((n,x)=>n+x,0)*0.5+most*0.5>worth(p)*1.25+4 || rivals(p).some(q=>strength(q)>=p.life && worth(q)>worth(p));
  }
  function chooseSweep(p:Player,c:Piece) {
    const exile=c.name==='Farewell';
    const refs=objects(p,false,alive(),true).filter(t=>exile || !indestructible(t));
    let best:Mode[]=[], score=0;
    for(const modes of sweepChoices(exile)) {
      let net=0;
      for(const t of refs) if(modes.some(m=>matchesMode(t,m))) {
        net+=(t.q===p?-1:1)*(t.card?Math.max(1,t.score):t.q.treasures);
      }
      if(modes.includes('graveyards')) for(const q of alive()) net+=(q===p?-1:1)*q.graveyard.length;
      if(net>score) { best=modes; score=net; }
    }
    return best;
  }
  function evadeObjects(p:Player,q:Player,refs:ObjectRef[],mass=true) {
    if(!refs.length || !q.hand.some(c=>c.kind==='escape')) return;
    const units=new Set<Unit>(), items:Piece[]=[];
    let treasures=false;
    for(const t of refs) {
      const card=t.card;
      if(t.unit) units.add(t.unit);
      else if(!card) treasures=true;
      else if(card.kind!=='land') {
        const host=q.board.find(u=>u.auras.includes(card) || u.equipment.includes(card));
        if(host) units.add(host);
        else items.push(card);
      }
    }
    evade(q,p,[...units],mass,items,treasures);
  }
  function defendSweep(p:Player,q:Player,c:Piece,threats:ObjectRef[]) {
    const exposed=threats.filter(t=>!indestructible(t)).sort((a,b)=>b.score-a.score);
    if(saveTeam(q,exposed.flatMap(t=>t.unit?[t.unit]:[]))) return;
    const body=exposed.find(t=>t.unit?.card.name===mondrak)?.unit??exposed.find(t=>t.unit)?.unit;
    const before=q.stats.responses;
    if(body) shield(q,body,p,{...c,kind:'wipe'});
    if(body?.durable) return;
    const item=exposed.find(t=>!t.unit);
    if(item && before===q.stats.responses) guardPermanent(p,item,true,true);
    if(before===q.stats.responses) evadeObjects(p,q,exposed);
  }
  function ruinousUltimatum(p:Player,c:Piece) {
    for(const q of rivals(p)) defendSweep(p,q,c,objects(p,false,[q]));
    if(p.out || alive().length<2) return;
    const refs=objects(p,false).filter(t=>!indestructible(t));
    const batch=destroyed(refs.flatMap(t=>t.unit?[{p:t.q,u:t.unit}]:[]));
    // Capture death triggers before removing their sources, then locate
    // equipment again because it may have detached from a dying creature.
    const affected=new Set(refs.map(t=>t.card));
    const resolve=batch.length?deaths(batch):undefined;
    for(const t of objects(p,false)) if(!t.unit && affected.has(t.card) && !indestructible(t)) {
      if(t.card) t.take?.('graveyard');
      else {
        const q=t.q;
        q.treasures=treasureArmor.get(q)??0;
        treasureHex.set(q,Math.min(q.treasures,treasureHex.get(q)??0));
      }
    }
    p.stats.kills+=batch.length;
    casualties();
    resolve?.();
  }
  function sparedType(p:Player) {
    const types=new Set(['Human','Beeble',...p.board.flatMap(u=>u.card.subtypes),...p.chosen.values()]);
    const score=(type:string)=>alive().reduce((n,q)=>n+q.board.reduce((v,u)=>
      v+(is(q,u,type) && !has(u,'indestructible')?(q===p?1:-1)*(power(q,u)+1):0),0),0);
    return [...types].sort((a,b)=>score(b)-score(a) || tribe(p,b)-tribe(p,a))[0];
  }
  function resolveSweep(p:Player,c:Piece,modes:Mode[]) {
    const exile=c.name==='Farewell';
    for(const q of rivals(p)) {
      const refs=objects(p,false,[q],true).filter(t=>modes.some(m=>matchesMode(t,m)));
      if(exile) evadeObjects(p,q,refs);
      else defendSweep(p,q,c,refs);
    }
    if(p.out || alive().length<2) return;
    const triggers:(()=>void)[]=[];
    const detached:{q:Player;card:Piece}[]=[];
    for(const mode of modes) {
      if(mode==='graveyards') {
        for(const q of alive()) clearGrave(q);
        continue;
      }
      const batch:{p:Player;u:Unit}[]=[];
      for(const t of objects(p,false,alive(),true)) {
        if(!matchesMode(t,mode) || (!exile && indestructible(t))) continue;
        const {q,unit}=t;
        if(!unit) {
          if(!t.card) {
            q.treasures=exile?0:treasureArmor.get(q)??0;
            treasureHex.set(q,Math.min(treasureHex.get(q)??0,q.treasures));
            treasureArmor.set(q,q.treasures);
          }
          else t.take?.(exile?'exile':'graveyard');
        } else if(exile) {
          // Unattached Auras stay until the spell finishes or exiles enchantments.
          for(const card of unit.auras.splice(0)) detached.push({q,card});
          remove(q,unit,'exile');
          if(q!==p) p.stats.kills++;
        } else batch.push({p:q,u:unit});
      }
      const fallen=destroyed(batch);
      p.stats.kills+=fallen.filter(d=>d.p!==p).length;
      if(fallen.length) triggers.push(deaths(fallen));
      if(mode==='enchantments') for(const {q,card} of detached.splice(0)) leave(q,card,'exile');
    }
    for(const {q,card} of detached) dropAura(q,card);
    casualties();
    for(const resolve of triggers) resolve();
  }
  function sweepPlan(p:Player,c:Piece,pool:Source[]) {
    if(c.kind==='damn') {
      const single=optionsFor(p,c,rivals(p))[0];
      const count=(q:Player)=>q.board.filter(u=>!has(u,'indestructible')).length;
      const benefit=rivals(p).reduce((n,q)=>n+count(q),0)-count(p);
      const cost=discounted(p,c,4);
      const overload=benefit>0 && clears(p) && (benefit>1 || !single || !payment(pool,c.needs,discounted(p,c))) && !!payment(pool,[1,1],cost);
      return {single,overload,cost:overload?cost:discounted(p,c),value:overload?20:single && (p.plain || rivals(p).length<2 || single.score>=3)?p.plain?8:urge(single.score+1):-1};
    }
    const blast=c.kind==='blast', all=objects(p,blast);
    const single=all.filter(t=>t.unit?legalVictim(c,t.unit):!hiddenPermanent(t) && (!blast || !indestructible(t))).sort((a,b)=>b.score-a.score)[0];
    const many=all.length>1 || all.some(t=>!t.unit && t.name==='Treasure' && t.q.treasures>1);
    const cost=discounted(p,c,blast?5:7);
    const overload=c.name!==stupor && c.kind!=='warp' && all.length>0 && (many || !single) && !!payment(pool,c.needs,cost);
    // Hold a Rift for overload unless one threat warrants using it immediately.
    const now=single && (blast || c.name===stupor || single.score>=(c.kind==='rift'?8:4) || single.score>=p.life);
    return {single,overload,cost:overload?cost:discounted(p,c),value:overload?20:!now?-1:p.plain || blast || single.score>=p.life?8:urge(single.score)};
  }
  function overload(p:Player,blast:boolean,blastSpell?:Piece) {
    // Take attachments first so simultaneous bounce never discards an attached Aura.
    if(!blast) for(const q of rivals(p)) evadeObjects(p,q,objects(p,false,[q]));
    if(blast && blastSpell) for(const q of rivals(p)) {
      defendSweep(p,q,blastSpell,objects(p,true,[q]));
    }
    if(p.out || alive().length<2) return;
    const refs=objects(p,blast).filter(t=>!blast || !indestructible(t));
    const victims:{p:Player;u:Unit}[]=[];
    for(const {q,unit,take} of refs) {
      if(!unit) take?.(blast?'graveyard':'hand');
      else if(blast) victims.push({p:q,u:unit});
      else remove(q,unit,'hand');
    }
    for(const q of rivals(p)) {
      q.treasures=blast?treasureArmor.get(q)??0:0;
      treasureHex.set(q,Math.min(treasureHex.get(q)??0,q.treasures));
      treasureArmor.set(q,q.treasures);
    }
    const fallen=destroyed(victims);
    p.stats.kills+=blast?fallen.length:refs.filter(t=>t.unit).length;
    casualties(fallen);
  }
  // The shuffle still happens for a token or a commander sent to the command zone.
  function revealWarp(q:Player) {
    q.library=shuffle(q.library,q.rnd);
    const top=q.library[0];
    if(!top) return;
    log(q.id+' reveals '+top.name+' with Chaos Warp.');
    placePermanent(q,top,q.library);
  }
  // Effects that put cards straight onto the battlefield share entry handling
  // without casting them or consuming a land play.
  function placePermanent(q:Player,top:Piece,pile:Piece[],withCounter=false) {
    const index=pile.indexOf(top);
    if(index<0 || top.spell) return false;
    const host=top.kind==='landAura'?landTarget(q,top):undefined;
    if(top.kind==='landAura' && !host) return false;
    const buried=top.kind==='aura' && top.name===animateDead?animationTarget():undefined;
    const wearer=top.kind==='aura' && top.name!==animateDead?q.board.find(u=>!protectedFrom(u,top)):undefined;
    if(top.kind==='aura' && !wearer && !buried) return false;
    pile.splice(index,1);
    covered.delete(top);
    suppressed.delete(top);
    permanentHex.delete(top);
    permanentArmor.delete(top);
    switch(top.kind) {
      case 'land': putLand(q,top); break;
      case 'body': enter(q,top,false,false,withCounter); onEntry(q,top); break;
      case 'landAura': enchantLand(q,top,host!); came(q,top); break;
      case 'aura': if(buried) animate(q,top,buried); else { attachAura(q,wearer!,top); came(q,top); } break;
      case 'equipment': placeGear(q,top); came(q,top); break;
      case 'rock': case 'ring': source(q,top,rivals(q).length); break;
      case 'walker': putWalker(q,top); break;
      case 'engine': case 'altar': artifact(q,top); break;
      case 'anthem': q.anthem++; q.enchantments.push(top); constellation(q,top); break;
      case 'enchantment': enchant(q,top); break;
      case 'oneRing': putRing(q,top,false); break;
      case 'graveExile': {
        const target=mostBuried(q);
        if(target) { leave(q,top); clearGrave(target); }
        else q.artifacts.push(top);
        break;
      }
      default:
        if(top.artifact) q.artifacts.push(top);
        else if(top.enchantment) { q.enchantments.push(top); constellation(q,top); }
        else { pile.splice(index,0,top); return false; }
    }
    return true;
  }
  function putWalker(p:Player,c:Piece,extra=0) {
    if(c.siege) { const w:Walker={card:c,loyalty:c.loyalty ?? 1,activated:true}; p.walkers.push(w); came(p,c); const at=p.walkers.indexOf(w); if(at<0 || p.out || alive().length<2) return w; p.walkers.splice(at,1); const q=rivals(p).slice().sort((a,b)=>strength(a)-strength(b) || a.life-b.life)[0]; w.siege=p.index; q.walkers.push(w); log(q.id+' protects '+c.name+', which has '+w.loyalty+' defense.'); return w; }
    const old=!extra && p.walkers.find(w=>w.card.name===c.name && w.card.front?.name!==spark);
    if(old) removeWalker(p,old);
    const w={card:c,loyalty:((loyalty.get(c.name)??(c.name==='Dakkon, Shadow Slayer'?Math.max(1,p.lands):c.loyalty===0?Math.max(1,chosenX.get(c)??0):c.loyalty??1))+extra)*counterFactor(p),activated:false};
    p.walkers.push(w);
    came(p,c);
    return w;
  }
  // Save real, unspent sources. Floating mana cannot pay for a later response.
  /** How much of this player's life could go before their next turn if everything they have stays home to block. 1 is all of it. */
  function peril(p:Player) {
    const guards=p.board.filter(u=>!u.tapped && !has(u,"can't block")), high=guards.filter(u=>has(u,'flying') || has(u,'reach')).length; let worst=0, sum=0;
    for(const e of rivals(p)) {
      let up=high, down=guards.length-high, n=0;
      for(const h of e.board.filter(u=>!has(u,'defender') && !has(u,"can't attack")).map(u=>({n:Math.max(0,power(e,u))*(has(u,'double strike')?2:1),air:has(u,'flying') || has(u,'unblockable')})).sort((a,b)=>b.n-a.n)) {
        if(!h.air && down>0) down--; else if(up>0) up--; else n+=h.n;
      }
      worst=Math.max(worst,n); sum+=n;
    }
    return (worst+(sum-worst)*0.35)/Math.max(1,p.life);
  }
  const cornered=(p:Player)=>!p.plain && rivals(p).length>1 && peril(p)>=1;
  /** When somebody could soon win the race, the mana for a card that would stop it is set aside before anything else is cast. */
  function lifeline(p:Player,pool:ReturnType<typeof available>) {
    if(p.plain || rivals(p).length<2) return;
    const kept=p.hand.filter(c=>c.instant && !c.proxy && (c.name===protection || c.kind==='fog' || c.kind==='aetherize' || (c.kind==='rift' && c.name!==stupor) || (c.kind==='text' && c.prog?.spell.some(e=>e.do==='fog'))));
    if(!kept.length || peril(p)<0.8) return;
    const usable=pool.map(s=>p.floating.includes(s)?{...s,spent:true}:s), rank=(c:Piece)=>c.name===protection?0:c.kind==='rift'?2:1;
    for(const c of kept.sort((a,b)=>rank(a)-rank(b))) { const plan=payment(usable,c.needs,discounted(p,c,c.kind==='rift'?7:c.cost)); if(plan) return pool.map((s,i)=>plan.used.includes(i)?{...s,spent:true}:s); }
  }
  function reserve(p:Player,pool:ReturnType<typeof available>) {
    if(!p.hand.some(c=>c.instant && (reactions.includes(c.kind) || counterKinds.includes(c.kind) || c.kind==='answer' || removal.includes(c.kind)))) return;
    const threatened=rivals(p).some(q=>strength(q)>=5);
    const important=p.board.some(u=>u.card.cmd || u.auras.length || u.equipment.length);
    if(!important && !threatened) return;
    const options=p.hand.filter(c=>c.instant && ((important && (c.kind==='guard' || c.kind==='escape')) ||
      (threatened && (['fog','answer','aetherize'].includes(c.kind) || removal.includes(c.kind))) || counterKinds.includes(c.kind)));
    if(!options.length) return;
    const usable=pool.map(s=>p.floating.includes(s)?{...s,spent:true}:s);
    for(const c of options.sort((a,b)=>a.cost-b.cost)) {
      if(freeResponse(p,c)) continue;
      const plan=c.kind==='misstep'?payment(usable,[2],1):payment(usable,c.needs,discounted(p,c));
      if(plan) return pool.map((s,i)=>plan.used.includes(i)?{...s,spent:true}:s);
    }
  }
  /** The piece of a combo being cast right now. */
  let aiming:Piece|undefined;
  /** How many of a combo's cards this player doesn't have at hand yet. */
  function missing(p:Player,line:Line) {
    const have=new Set([...own(p)].map(o=>o.card.name).concat(p.hand.map(c=>c.name),p.command.map(c=>c.name)));
    return line.cards.filter(c=>!have.has(c.name)).length;
  }
  /** An instant or sorcery worth keeping, because the combo it belongs to is nearly together. */
  const saving=(p:Player,c:Piece)=>c.spell && p.lines.some(l=>l.cards.some(x=>x.name===c.name) && missing(p,l)<=1);
  /** Win with a combo, once every card is here and the mana is too. Each piece is cast normally, and rivals can answer. */
  function goOff(p:Player):boolean {
    if(p.out || alive().length<2 || abilityLimit(p)!=='none') return false;
    const foes=rivals(p);
    const once=p.scripted && all.some(q=>!q.out && ruled(q,'oneSpell'));
    if(p.scripted && (ruled(p,'stillAll') || foes.some(q=>ruled(q,'stillBodies') || ruled(q,'stillAll')))) return false;
    next: for(const line of p.lines) {
      if(line.harm && foes.some(q=>protectedPlayers.has(q) || steady(q))) continue;
      const units:Unit[]=[], things:Piece[]=[], bring:Piece[]=[], spells:Piece[]=[], after:Piece[]=[];
      for(const {name,slow,last} of line.cards) {
        const u=p.board.find(u=>u.card.name===name);
        if(u) { if(slow && !ready(p,u)) continue next; units.push(u); continue; }
        const source=p.sources.find(s=>s.card.name===name);
        if(source) { if(slow && source.spent) continue next; if(source.card.kind!=='land') things.push(source.card); continue; }
        const thing=[...p.artifacts,...p.enchantments,...p.loose,...p.walkers.map(w=>w.card),...p.board.flatMap(u=>[...u.equipment,...u.auras])].find(c=>c.name===name);
        if(thing) { things.push(thing); continue; }
        const c=p.hand.find(c=>c.name===name) ?? p.command.find(c=>c.name===name);
        if(!c || c.kind==='land' || (slow && c.kind==='body' && !c.text.split('|').includes('haste'))) continue next;
        (last?after:c.spell?spells:bring).push(c);
      }
      if(once && bring.length+spells.length+after.length+p.spellsThisTurn>1) continue;
      const pool=available(p).filter(s=>!s.unit || !units.includes(s.unit));
      const price=(c:Piece)=>discounted(p,c,c.cost+(c.cmd?commandTax(p,c):0));
      const total=(list:Piece[])=>list.reduce((n,c)=>n+price(c),0);
      const plan=payment(pool,[...bring,...spells].flatMap(c=>c.needs),total(bring)+Math.max(line.mana,total(spells)));
      if(!plan) continue;
      if(bring.length) {
        aiming=bring[0];
        const did=cast(p);
        aiming=undefined;
        if(did) return true;
        continue;
      }
      const label=line.cards.map(c=>c.name.split(' // ')[0]).join(' + ');
      spend(p,pool,plan);
      log(p.id+' goes for '+label+'.');
      for(const c of spells) {
        p.hand.splice(p.hand.indexOf(c),1);
        p.stats.spells++;
        if(!resolves(p,c)) { if(!p.out) log(p.id+'’s combo is stopped.'); return true; }
        p.graveyard.push(c);
      }
      if(foes.some(q=>!q.out && breakUp(q,p,units,things))) { log(p.id+'’s combo is stopped.'); return true; }
      // What the endless mana is spent on can be countered too.
      for(const c of after) {
        const pile=p.hand.includes(c)?p.hand:p.command;
        pile.splice(pile.indexOf(c),1);
        p.stats.spells++;
        if(!resolves(p,c)) { if(!p.out) log(p.id+'’s combo is stopped.'); return true; }
      }
      if(p.out || alive().length<2) return true;
      win(p,label+' · '+line.makes.toLowerCase(),'combo');
    }
    return false;
  }
  /** Use an instant on one of the pieces. */
  function breakUp(q:Player,p:Player,units:Unit[],things:Piece[]):boolean {
    const here=(u:Unit)=>p.board.includes(u);
    for(const c of q.hand.slice()) {
      if(!c.instant || !q.hand.includes(c)) continue;
      if(['answer','shatter','disenchant','eraseEnchantment'].includes(c.kind)) {
        const t=optionsFor(q,c,[p]).find(t=>t.unit?units.includes(t.unit):!!t.card && things.includes(t.card));
        if(!t || !react(q,c,p,false,t.unit)) continue;
        interact(q,c,t);
        if(t.unit?!here(t.unit):!objects(q,false,[p]).some(r=>r.card===t.card)) return true;
      } else if(removal.includes(c.kind) && !['rift','warp'].includes(c.kind)) {
        const u=units.find(u=>legalVictim(c,u,false));
        if(!u || !react(q,c,p,false,u)) continue;
        removeTarget(q,c,p,u);
        if(!here(u)) return true;
      }
      if(p.out || q.out) return true;
    }
    return false;
  }
  // Only attempt profitable repetitions. Each activation and spell uses normal game events.
  function repeatCrawler(p:Player) {
    if(!p.artifacts.some(c=>c.name===altar) || tribe(p,'Zombie')<2) return false;
    const body=p.board.find(u=>u.card.name===crawler);
    if(!body || (!controls(p,bastion) && ![ayara,'Blood Artist','Falkenrath Noble','Zulaport Cutthroat','Vindictive Vampire'].some(n=>count(p,n)))) return false;
    if(p.stats.cycles>=200) { loopLimit=true; return false; }
    if(!p.stats.cycles) log(p.id+' starts a '+crawler+' + '+altar+' loop.');
    const life=rivals(p).reduce((total,q)=>total+q.life,0);
    p.stats.cycles++;
    sacrifice(p,body,altar);
    if(!p.out && alive().length>1 && !overflow && tribe(p,'Zombie') && p.graveyard.includes(body.card)) {
      p.floating.unshift({amount:1,colors:4,spent:false});
      cast(p,body.card);
      p.floating=p.floating.filter(s=>!s.spent);
    }
    if(!p.out && alive().length===1 && !overflow) {
      finish='combo';
      reason=crawler+' + '+altar+' · '+reason;
      return false;
    }
    // Stop a nonproductive sequence, e.g. against repeated opposing life gain.
    return !p.out && !overflow && p.board.some(u=>u.card===body.card) &&
      rivals(p).reduce((total,q)=>total+q.life,0)<life;
  }
  // Choose the smallest lethal toughness threshold with the best net board swing.
  function delugeCost(p:Player,life:number) {
    const changes=new Map<number,number>();
    for(const q of alive()) for(const u of q.board) {
      const x=tough(q,u);
      if(x>=life || x<=0) continue;
      const value=power(q,u)+1+(u.card.cmd?3:0);
      changes.set(x,(changes.get(x)??0)+(p===q?-value:value));
    }
    let sum=0,best=2,choice=0;
    for(const x of [...changes.keys()].sort((a,b)=>a-b)) {
      sum+=changes.get(x)!;
      if(sum-x/2>best) { best=sum-x/2; choice=x; }
    }
    return choice;
  }
  // Choose a specific additional cost after planning mana. A spent mana rock
  // may still be sacrificed, but a consumed Treasure or Lotus Petal cannot.
  function drawCost(p:Player,c:Piece,pool:ReturnType<typeof available>,plan:Payment) {
    const spent=plan.used.map(i=>pool[i]);
    const remaining=p.hand.length-Number(p.hand.includes(c));
    if(c.kind==='dispute' || c.kind==='demand') {
      if(p.treasures>spent.filter(s=>s.treasure).length) return () => {
        loseTreasure(p); p.stats.sacrifices++; batTriggers(p,1);
        log(p.id+' sacrifices a Treasure for '+c.name+'.');
      };
      if(c.kind==='dispute') {
        const u=fodder(p);
        if(u) return ()=>sacrifice(p,u,c.name);
      }
      const artifact=objects(p,false,[p],true).filter(t=>t.card?.artifact &&
        !spent.some(s=>s.food===t.card || (t.name==='Lotus Petal' && s.card===t.card)))
        .sort((a,b)=>a.score-b.score)[0];
      if(artifact && (!remaining || c.kind==='dispute')) return ()=>{
        if(artifact.unit) sacrifice(p,artifact.unit,c.name);
        else if(artifact.take?.('graveyard')) {
          p.stats.sacrifices++;
          casualties();
          if(artifact.card?.kind==='resource') batTriggers(p,1);
          log(p.id+' sacrifices '+artifact.name+' for '+c.name+'.');
        }
      };
    }
    if(c.kind!=='dispute' && remaining>0) return ()=>{
      const [discard]=selectCards(p,false,1);
      log(p.id+' discards '+discard.name+' for '+c.name+'.');
    };
  }
  function ritual(p:Player,c:Piece) {
    return ritualMana(c.name,p.graveyard.length,
      c.name==='Rite of Flame'?alive().reduce((n,q)=>n+q.graveyard.filter(x=>x.name===c.name).length,0):0,
      c.name==='Mana Geyser'?rivals(p).reduce((n,q)=>n+q.sources.filter(s=>s.spent && s.card.kind==='land').length,0):0);
  }
  const paidDraw=new Set(['discardDraw','score','dispute','demand']);
  // A pilot sees its own cards and public boards. Only the responding seat examines its hand.
  function creatureDiscount(p:Player,c:Piece) {
    if(c.kind!=='body') return 0;
    let n=c.name===ghalta?strength(p):0;
    if(c.black) n+=p.artifacts.filter(x=>x.entry==='bontu').length;
    if(c.p>=4) n+=2*p.board.filter(u=>u.card.entry==='goreclaw').length;
    if(belongs(p,c,'Goblin')) n+=count(p,'Goblin Warchief');
    for(const owner of all) if(!owner.out && owner.chosen.size) for(const item of owner.artifacts) {
      if(!belongs(p,c,owner.chosen.get(item))) continue;
      if(item.name===incubator) n+=2;
      if(owner===p && item.name===horn) n++;
    }
    return n;
  }
  function charmWalker(p:Player) {
    return rivals(p).flatMap(q=>q.walkers.filter(w=>w.loyalty<=4 && !permanentHex.has(w.card)).map(w=>({q,w})))
      .sort((a,b)=>b.w.loyalty-a.w.loyalty)[0];
  }
  function commandTax(p:Player,c:Piece) {
    return c.cmd && p.command.includes(c) && !c.prog?.statics.some(s=>s.rule==='taxLife')?p.tax.get(c)??0:0;
  }
  function retrieveCommander(p:Player) {
    const land=p.sources.find(s=>s.card.name===beacon && !s.spent);
    if(!land) return false;
    const rest=available(p).filter(s=>s.card!==land.card);
    const leader=p.command.filter(c=>commandTax(p,c)>0 && tribalPayment(p,rest,c,c.needs,discounted(p,c)))
      .sort((a,b)=>commandTax(p,b)-commandTax(p,a))[0];
    if(!leader) return false;
    takeSource(p,land,'graveyard');
    p.stats.sacrifices++;
    p.command.splice(p.command.indexOf(leader),1);
    p.hand.push(leader);
    log(p.id+' sacrifices '+beacon+' to put '+leader.name+' into hand.');
    return true;
  }
  function sacrificeLand(p:Player,name:string) {
    const land=p.sources.filter(s=>s.card.kind==='land').sort((a,b)=>
      Number(b.spent)-Number(a.spent) || Number(b.card.basic)-Number(a.card.basic))[0];
    if(!land) return;
    takeSource(p,land,'graveyard');
    p.stats.sacrifices++;
    log(p.id+' sacrifices '+land.card.name+' for '+name+'.');
  }
  function ignite(p:Player,source:Unit) {
    if(!p.board.includes(source) || has(source,'shroud')) return;
    const n=power(p,source);
    if(!n) return;
    const infect=has(source,'infect'), wither=infect || has(source,'wither');
    const deadly=venom(p,source);
    let total=0;
    for(const q of alive()) {
      if(q!==p && !protectedPlayers.has(q)) {
        if(infect) addPoison(p,q,n);
        else if(!steady(q)) q.life-=n;
        total+=n;
      }
      for(const u of q.board) if(u!==source && !protectedFrom(u,source.card) && !has(u,'protection from creatures')) {
        if(wither) u.plus-=n*counterFactor(q);
        else u.damage+=n;
        if(deadly) u.fatal=true;
        total+=n;
      }
    }
    log(source.card.name+' deals '+n+' damage to each opponent and each other creature with '+ignition+'.');
    if(has(source,'lifelink') || source.linked) gainLife(p,total);
    for(const q of alive()) if(q.life<=0) lose(q,ignition);
    checkPoison();
    casualties();
  }
  const forgeSpell=(c:Piece)=>c.kind!=='land' && (c.artifact || c.printedColors===0);
  function alternateCost(c:Piece) {
    return !['finale','deluge','exsanguinate','damn','rift','warp','blast'].includes(c.kind) &&
      c.name!==chalice && c.name!==ballista;
  }
  // Pay the activation first. Assign actual red or generic costs to Arena
  // before asking the regular solver to pay the rest with distinct sources.
  function arenaPayment(p:Player,budget:ReturnType<typeof available>,c:Piece,needs:number[],cost:number) {
    const index=budget.findIndex(s=>s.card?.name===arena && !s.card.proxy && !s.spent);
    if(index<0) return;
    const reserved=budget.map((s,i)=>i===index?{...s,spent:true}:s);
    const price=payment(reserved,[8],1);
    if(!price) return;
    const after=reserved.map((s,i)=>price.used.includes(i)?{...s,spent:true}:s);
    const rest=needs.slice();
    let used=0;
    while(used<2 && used<cost) {
      const red=rest.findIndex(mask=>mask&8);
      if(red>=0) rest.splice(red,1);
      else if(cost-used<=rest.length) break;
      used++;
    }
    if(!used) return;
    const plan=tribalPayment(p,after,c,rest,cost-used);
    if(plan && (plan.life??0)+(price.life??0)<p.life) return {index,price,plan,used};
  }
  type Permission={card:Piece;owner:Player;source:string};
  const loot:Permission[]=[];
  const dashed=new Set<Unit>();
  function revealFor(owner:Player,source:string):Permission[] {
    const card=owner.library.shift();
    if(!card) return [];
    owner.exile.push(card);
    log(source+' exiles '+card.name+' from '+owner.id+'’s library.');
    return [{card,owner,source}];
  }
  function useVoid(p:Player,canLand:boolean) {
    const u=p.board.find(x=>!x.card.proxy && x.card.name===voidwalker && ready(p,x));
    if(!u) return;
    const pick=rivals(p).flatMap(owner=>owner.exile.filter(card=>voidCards.has(card) && !spentVoid.has(card) && !card.proxy &&
      (card.kind==='land'?canLand && !p.hand.some(c=>c.kind==='land'):card.cost>=3 && alternateCost(card) && !counterKinds.includes(card.kind) &&
        !reactions.includes(card.kind) && !['idle','swat'].includes(card.kind)))
      .map(card=>({card,owner,source:voidwalker}))).sort((a,b)=>b.card.cost-a.card.cost)[0];
    if(!pick) return;
    u.tapped=true;
    spentVoid.add(pick.card);
    sacrifice(p,u,voidwalker);
    if(p.out || pick.owner.out || !pick.owner.exile.includes(pick.card)) return 'used';
    if(pick.card.kind==='land') {
      pick.owner.exile.splice(pick.owner.exile.indexOf(pick.card),1);
      owners.set(pick.card,pick.owner);
      voidCards.delete(pick.card);
      putLand(p,pick.card,false,' with '+voidwalker);
      landPlayed(p);
      return 'land';
    }
    castExiled(p,pick);
    return 'used';
  }
  function castExiled(p:Player,offer:Permission) {
    const {card,owner,source}=offer;
    if(p.out || owner.out || alive().length<2 || !mayCast(p) || !owner.exile.includes(card) ||
      card.proxy || card.kind==='land' || (source===etali && !alternateCost(card))) return;
    cast(p,undefined,false,offer);
  }
  function stormAttack(p:Player) {
    // Reveal the whole table before any cast can change a library.
    const revealed=alive().flatMap(q=>revealFor(q,etali));
    for(const offer of revealed) castExiled(p,offer);
  }
  function canEscape(c:Piece) {
    return !c.proxy && c.kind!=='land' && c.name!==breach && alternateCost(c) &&
      !counterKinds.includes(c.kind) && !['swat','idle'].includes(c.kind);
  }
  function melody(p:Player) {
    const types=new Set(['Human',...p.board.flatMap(u=>u.card.subtypes),...p.chosen.values()]);
    if(p.board.some(u=>u.amassed)) types.add('Orc');
    let best={type:'Human',n:0};
    for(const type of types) {
      const n=tribe(p,type);
      if(n>best.n) best={type,n};
    }
    return best;
  }
  /** Which of its types a permanent card would use up to be cast from the graveyard this turn. */
  const risenAs=(p:Player,c:Piece)=>[c.kind==='body'?'creature':'',c.artifact?'artifact':'',c.enchantment?'enchantment':'',c.kind==='walker'?'planeswalker':''].find(t=>t && !p.did.reborn.includes(t));
  /** The same mana, with what can only be spent on spells like this one. Every source keeps its place. */
  function mannaFor(p:Player,pool:ReturnType<typeof available>,c:Piece) {
    return unlocked(pool,(f,of)=>fits(f,c,p,of) && (!f.ex || !!c.prog?.x) && (!f.zoned || (f.zoned==='grave'?p.graveyard.includes(c):!p.hand.includes(c) && !p.command.includes(c) && (f.zoned==='away' || (!p.graveyard.includes(c) && p.library[0]!==c)))));
  }
  function unlocked(pool:ReturnType<typeof available>,ok:(f:Filter,of?:Piece)=>boolean) {
    if(!pool.some(s=>s.only)) return pool;
    return pool.map(s=>!s.only || s.spent || !ok(s.only.filter as Filter,s.only.of as Piece|undefined)?s:{...s,...(s.unit?{}:{original:s.original??s as Source}),
      ...(s.only.act?{activation:s.only.act,other:s.only.other}:{colors:s.colors|s.only.colors,amount:Math.max(s.colors?s.amount:0,s.only.amount),...(s.only.pair && !s.colors?{pair:true}:{oneColor:s.oneColor || s.only.oneColor || (s.only.amount>1 && !!(s.only.colors&(s.only.colors-1)))})})});
  }
  /** Untapped artifacts that aren't already mana, the least useful first. */
  const toolbox=(p:Player,pool:ReturnType<typeof available>):{card:Piece;unit?:Unit}[]=>[...p.artifacts.concat(p.loose).filter(x=>x.artifact && !tappedArtifacts.has(x) && !tappedNexus.has(x) && !pool.some(s=>s.item===x || s.card===x)).map(card=>({card})),...p.board.flatMap(u=>u.equipment.filter(x=>!tappedArtifacts.has(x)).map(card=>({card}))),...p.board.filter(u=>u.card.artifact && !u.tapped && !pool.some(s=>s.unit===u)).sort((a,b)=>Number(ready(p,a))-Number(ready(p,b)) || power(p,a)-power(p,b)).map(unit=>({card:unit.card,unit}))];
  /** Somebody watching over searches lets only the top four cards be seen, or none, or keeps what's found. */
  const arbiterPaid=new WeakMap<Player,number>();
  function curbed<T>(p:Player,act:()=>T,none:T):T {
    if(!p.scripted || p.seeking) return act();
    if(alive().some(q=>ruled(q,'arbiterTax')) && arbiterPaid.get(p)!==all[active].stats.turns*10+active) { const owed={needs:[],mana:2*alive().reduce((n,q)=>n+ruled(q,'arbiterTax'),0)} as unknown as Cost; const way=bill(p,owed,{card:p.library[0]??p.hand[0]}); if(!way) { log(p.id+' can’t search a library.'); return none; } spend(p,way.pool,way.plan); arbiterPaid.set(p,all[active].stats.turns*10+active); log(p.id+' pays {2} to be allowed to search.'); }
    const foes=rivals(p); if(foes.some(q=>ruled(q,'noSearch')) || alive().some(q=>ruled(q,'noSearchAll'))) { log(p.id+' can’t search a library.'); return none; }
    const few=foes.some(q=>ruled(q,'censor')), agent=foes.find(q=>ruled(q,'agent')); if(!few && !agent) return act();
    const was=agent?p.library.slice():[], before=p.stats.searched, held=new Set(p.hand); p.seeking=true; if(few) p.hidden=p.library.splice(4);
    try { return act(); } finally {
      p.seeking=false; if(p.hidden) { const rest=p.hidden; p.hidden=undefined; if(rest.length) { p.library.push(...rest); if(p.stats.searched>before) p.library=shuffle(p.library,p.rnd); } }
      if(agent && !agent.out && p.stats.searched>before) {
        const own=new Set(was), found=p.hand.filter(c=>own.has(c) && !held.has(c)).sort((a,b)=>pieceWorth(agent,b)-pieceWorth(agent,a)).slice(0,p.stats.searched-before);
        for(const c of found) { p.hand.splice(p.hand.indexOf(c),1); if(!owners.has(c)) owners.set(c,p); agent.exile.push(c); access.set(c,agent.stats.turns+60); log(agent.id+' takes '+c.name+' as '+p.id+' finds it.'); }
      }
    }
  }
  function cast(p: Player,forced?:Piece,bonus=false,offer?:Permission,swordDamage?:number):boolean {
    if(p.turn && !forced && p.closed===p.stats.turns) return false;
    for(const c of p.hand) if(c.name==='Return the Favor') slack.delete(c);
    if(p.puppet && !offer && !bonus && !forced) return false;
    return p.scripted && !p.seeking && rivals(p).some(q=>ruled(q,'censor') || ruled(q,'agent'))?curbed(p,()=>castNow(p,forced,bonus,offer,swordDamage),false):castNow(p,forced,bonus,offer,swordDamage);
  }
  function castNow(p: Player,forced?:Piece,bonus=false,offer?:Permission,swordDamage?:number):boolean {
    const trini=!!p.scripted && all.some(q=>!q.out && ruled(q,'trini')); const common=available(p), gifts=new Map<Piece,NonNullable<ReturnType<typeof freed>>>();
    const dire=lifeline(p,common), reserved=dire ?? reserve(p,common);
    const gisa=p.board.find(u=>u.card.name==='Gisa and Geralf' && !u.usedZombieCast);
    // Permission to cast a permanent card from the graveyard: once for each type, for a land, or for this one card.
    const eachType=p.turn && !!ruled(p,'graveOfEach'), forLand=p.turn && !!ruled(p,'graveForLand') && p.hand.some(x=>x.kind==='land');
    const risen=(p.scripted || p.watching || p.did.lifted.length) && !forced && !offer && !bonus?p.graveyard.filter(x=>!x.proxy && x.kind!=='land' && (p.did.lifted.includes(x) || (x.prog?.recast && (!x.prog.recastToss || p.hand.filter(h=>!h.cmd).length>=x.prog.recastToss+(p.turn?0:0)) && holds(p,x.prog.recast===true?undefined:x.prog.recast,x)) || (!x.spell && ((eachType && !!risenAs(p,x)) || forLand)) || !!raised(p,x))):[];
    const zombies=risen.concat(p.graveyard.filter(x=>!risen.includes(x) && belongs(p,x,'Zombie') &&
      (gisa || (x.name==='Gravecrawler' && tribe(p,'Zombie')>0))));
    const escaping=p.graveyard.length>=4 && controls(p,breach)?p.graveyard.filter(x=>
      canEscape(x) && !zombies.includes(x)):[];
    const flashAll=p.did.flash || (p.scripted && p.turn && !!ruled(p,'iroh')) || (p.scripted && !!ruled(p,'flashAll'));
    const recasts=p.graveyard.filter(c=>!escaping.includes(c) && (!!c.prog?.flashback || (flashAll && !!c.spell && !c.proxy) || c===recalled.get(p) || c.kind==='looting' || c.kind==='rich' || (c.name===sevinne && c.kind==='restorePermanent')));
    const top=p.library[0];
    const fromForge=top && ((forgeSpell(top) && hasEngine(p,forge)) || (top.kind!=='land' && onTop(p,top)));
    const payLife=top && !fromForge && hasEngine(p,citadel) && alternateCost(top) &&
      top.cost<p.life && (!top.cost || !steady(p));
    const candidates=offer?[offer.card]:bonus?p.hand.filter(c=>c.cost<=(swordDamage??5) && !c.proxy &&
      c.kind!=='land' && alternateCost(c)):forced?zombies.filter(c=>c===forced):
      p.command.concat(p.hand,zombies,recasts,escaping,playableExile(p));
    if(!offer && !bonus && !forced && top && !top.proxy && top.kind!=='land' && (fromForge || payLife)) candidates.push(top);
    if(aiming) candidates.splice(0,candidates.length,...candidates.filter(c=>c===aiming));
    else if(p.lines.length && !offer && !forced) for(let i=candidates.length-1;i>=0;i--) if(saving(p,candidates[i])) candidates.splice(i,1);
    if(p.scripted || p.watching) for(let i=candidates.length-1;i>=0;i--) if(forbidden(p,candidates[i],!!offer)) candidates.splice(i,1);
    if(p.watching && !offer && !bonus && !forced && rivals(p).some(q=>q.board.reduce((n,u)=>n+Math.max(0,power(q,u)),0)>5)) for(let i=candidates.length-1;i>=0;i--) if(candidates[i].name==='Selfless Squire') candidates.splice(i,1);
    // A card already moved to the stack cannot target itself in the graveyard.
    const targetsFor=(c:Piece)=>graveTargets(escaping.includes(c)?{...p,graveyard:p.graveyard.filter(x=>x!==c)}:p,c,p.life);
    const choices=candidates.filter(c=>!(c.prog?.noMana && !p.guise) && !(c.prog?.graveOnly && !p.graveyard.includes(c.front??c))).map(c=>{
      const treasured=c.name==='Security Rhox' && p.treasures>1 && !c.proxy && !payment(mannaFor(p,common,c),c.needs,c.cost);
      const plainPool=c.name==='Imperiosaur' && !c.proxy?mannaFor(p,common,c).map(s=>s.card?.kind==='land' && s.card.basic?s:{...s,spent:true}):treasured?mannaFor(p,common,c).map(s=>s.treasure?s:{...s,spent:true}):mannaFor(p,common,c), kickPool=c.prog?.extras?.some(a=>a.kick) && plainPool.some(s=>s.only && !s.spent && (s.only.filter as Filter).kicked)?unlocked(plainPool,f=>!!f.kicked):plainPool; let pool=plainPool;
      // Keep the printed mana value for effects like Mana Drain.
      const flashback=recasts.includes(c);
      const again=flashback?(c.subtypes.includes('Lesson') && p.scripted && ruled(p,'iroh')?{needs:[],mana:1}:c.prog?.flashback):undefined;
      let needs=again?again.needs:flashback && c!==recalled.get(p) && (!flashAll || c.name===sevinne || ['looting','rich'].includes(c.kind))?(c.name===sevinne?[1]:[8]):c.needs;
      if(treasured) needs=[8,16];
      if(p.scripted) needs=pipped(p,c,needs);
      const variable=c.name===ballista && !c.proxy;
      // At most one generic reduction per permanent from artifact reducers and medallions.
      const ceiling=p.board.length+p.artifacts.length;
      const discount=variable?creatureDiscount(p,c)+ceiling-discounted(p,c,ceiling):0;
      const kicks=variable || c.name===chalice?maxPayable(pool,[],-discount,2):0;
      const charmArtifact=c.kind==='rakdos'?optionsFor(p,{...c,kind:'shatter'},rivals(p))[0]:undefined;
      const buried=c.kind==='rakdos'?mostBuried(p):undefined;
      const burn=c.kind==='rakdos' && rivals(p).some(q=>!protectedPlayers.has(q) && q.board.length>=q.life);
      const rakdosMode=c.kind!=='rakdos'?undefined:burn?'damage':charmArtifact?'artifact':
        buried?.graveyard.length?'grave':rivals(p).some(q=>q.board.length>p.board.length)?'damage':undefined;
      const drainX=c.kind==='exsanguinate' || c.kind==='finale'?
        drainSize(pool,x=>discounted(p,c,c.cost+x),c.kind==='finale'?16:4):0;
      const historic=c.entry==='excalibur'?permanents(p).reduce((sum,x)=>
        sum+(x.artifact || x.legendary || x.subtypes.includes('Saga')?x.cost:0),0):0;
      const reduction=(p.scripted || c.prog?cheaper(p,c):0)+historic+(c.name===hagra?maulingDiscount(p,c):c.name===henge?Math.max(0,...p.board.map(u=>power(p,u))):(c.kind==='act' || c.entry==='horde')?alive().reduce((n,q)=>n+q.board.length,0):(c.kind==='equipment'||c.kind==='aura'||c.kind==='landAura')?count(p,'Danitha Capashen, Paragon'):creatureDiscount(p,c));
      const gift=p.scripted && !variable && !c.prog?.x && !forced && !offer && !bonus && p.hand.includes(c)?freed(p,c):undefined;
      if(gift) gifts.set(c,gift);
      const free=bonus || (!!offer && offer.source!==ragavan) || (c===top && !!payLife) || (p.scripted && !variable && !c.prog?.x && p.hand.includes(c) && !!ruled(p,'freeHand')) || !!gift || (!escaping.includes(c) && freeResponse(p,c));
      const mode=['rift','warp','blast','damn'].includes(c.kind)?sweepPlan(p,c,pool):undefined;
      if(c.kind==='damn' && mode?.overload) needs=[1,1];
      const sweep=c.kind==='sweep'?chooseSweep(p,c):undefined;
      const pump=c.kind==='wildspeaker' && p.board.filter(u=>!is(p,u,'Human') && ready(p,u) && !has(u,'defender')).length>=2;
      const dashCost=c.name===ragavan && !c.proxy && !free && !offer && !forced && !escaping.includes(c) &&
        rivals(p).some(q=>!q.board.some(u=>!u.tapped))?discounted(p,c,2+commandTax(p,c)-reduction):0;
      const dash=!!dashCost && !!tribalPayment(p,pool,c,c.needs,dashCost);
      const flashDelta=again && p.scripted?rivals(p).reduce((n,q)=>n+(q.scripted?2*ruled(q,'catalyst'):0),-2*ruled(p,'catalyst')):0;
      let cost=dash?dashCost:mode?mode.cost:free?0:discounted(p,c,treasured?2:again?Math.max(0,again.mana+flashDelta):flashback && c!==recalled.get(p)?(c.name===sevinne?5:3):c.cost+2*kicks+drainX+commandTax(p,c)-reduction);
      const evoke=c.entry==='evoke' && !free && !escaping.includes(c) && !tribalPayment(p,pool,c,needs,cost);
      if(evoke) cost=discounted(p,c,3-reduction);
      // Cards read from their own text: help with the cost, then X, then what the spell would do now.
      let help=0, textX=0;
      const aid=c.prog?.help ?? (p.scripted && p.graveyard.length>4 && delving(p,c)?'delve':p.scripted && aided(p,c)?'convoke':p.scripted && geared(p,c)?'improvise':undefined);
      if(aid && !free && !payment(pool,needs,cost)) {
        const most=Math.min(cost-needs.length,aid==='delve'?p.graveyard.length-Number(p.graveyard.includes(c)):aid==='improvise'?toolbox(p,pool).length:p.board.filter(u=>!u.tapped && !pool.some(s=>s.unit===u)).length);
        while(help<most && !payment(pool,needs,cost-help)) help++;
        cost-=help;
      }
      // X that comes out of life, the hand or the graveyard instead of mana.
      if(c.prog?.xBy) { textX=c.prog.xBy==='life'?Math.max(0,Math.min(20,Math.floor(p.life/3))):c.prog.xBy==='discard'?Math.max(0,Math.min(4,p.hand.length-1)):p.graveyard.filter(x=>x!==c).length; }
      if(p.scripted && !free && !c.prog?.x && !variable && cost>5 && ruled(p,'fist')) { needs=[1,2,4,8,16]; cost=5; }
      if(c.prog?.x && !free && !flashback) { textX=maxPayable(pool,needs,cost,c.prog.x); if(c.prog.capX) textX=Math.min(textX,all.length); cost+=textX*c.prog.x;
        // Creatures with nothing better to do, idle artifacts and an old graveyard make X bigger.
        if(aid && !p.plain) { const idle=aid==='delve'?p.graveyard.length-Number(p.graveyard.includes(c)):aid==='improvise'?toolbox(p,pool).length:p.board.filter(u=>!u.tapped && !pool.some(s=>s.unit===u) && (!p.turn || !ready(p,u) || power(p,u)<2)).length;
          let more=Math.max(0,Math.min(40,Math.floor((idle-help)/c.prog.x))); if(c.prog.capX) more=Math.min(more,all.length-textX); textX+=more; help+=more*c.prog.x; } } else if(c.prog?.x && p.guise && chosenX.get(c)) textX=chosenX.get(c)!; // Paid for already.
      if(trini && cost<3) cost=3;
      // Creatures come first: a turn spent on anything else is a turn without somebody to attack or block with.
      let value=cost+(c.cmd?p.plain?3:5:0)+(gift?c.cost:0)+(c.kind==='body' && !p.plain?FIRST:0);
      // Somebody to fight with comes before another thing that sits there.
      if(!p.plain && c.kind==='body' && c.p>1) value+=p.board.some(u=>power(p,u)>1)?0.3:1.2;
      const boost=c.prog?.extras && !bonus && !offer && !flashback && !escaping.includes(c)?text.additions(p,c,textX,(more,n)=>!!payment(kickPool,(free?[]:needs).concat(more),cost+n)):undefined, plainNeeds=needs, plainCost=cost;
      const owed=!!c.prog?.extras?.some(a=>a.must) && !!boost && !boost.list.some(e=>e.a.must);
      if(boost?.list.length) { needs=(free?[]:needs).concat(boost.needs); cost+=boost.mana; if(boost.list.some(e=>e.a.kick)) { pool=kickPool; if(p.scripted && ruled(p,'gecko' as never) && !p.did.casts.some(x=>kickCount.get(x)) && cost>needs.length) cost--; } }
      if(c.prog && (c.kind==='text' || (c.prog.x && !textX))) {
        value=(c.prog.x || c.prog.xBy) && !textX?-1:c.prog.spree?(boost?.v ?? 0):text.spellWorth(p,c,textX)-(c.prog.xBy?textX*(c.prog.xBy==="grave"?0:c.prog.xBy==="life"?0.3:1.2):0)+(boost?.v ?? 0);
        // Most of the mana would go on the part that isn't X, so a player waits until it makes more, or draws more.
        if(!p.plain && textX && c.prog.x && p.life>8 && textX<Math.max(3,c.cost/c.prog.x) && c.prog.spell.length && c.prog.spell.every(e=>['token','draw','gain','wave','mill','grind','torment'].includes(e.do) || c.name==='Villainous Wealth')) value-=(Math.max(3,c.cost/c.prog.x)-textX)*1.6;
        const extra:Cost={needs:[],mana:0,sac:c.prog.extraSac,sacN:1};
        if(c.prog.extraSac) value=text.fuel(p,extra,{card:c}).length?value-(text.fuel(p,extra,{card:c})[0].unit?.token?1:3):-1;
        if(c.prog.extraDiscard) value=p.hand.length>c.prog.extraDiscard?value-c.prog.extraDiscard:-1;
        value=value>0.5?4+Math.min(26,value):-1;
        // Something that could stop a spell is kept for one until there's mana for both.
        if(c.prog.counter?.or && p.lands<c.cost+4 && p.hand.length<7) value=-1;
      } else if(c.prog && c.kind!=='body' && c.prog.triggers.length===1 && c.prog.triggers[0].on==='enters' && c.prog.triggers[0].self && !c.prog.actives.length && !c.prog.statics.length && text.total(c.prog.triggers[0].effects,p,{card:c})<=0) value=-1; // Nothing for it to do yet.
      if(c.prog?.snare && p.lands<c.cost+4 && p.hand.length<7) value=-1; // Waits to counter something.
      if(c.kind==='melody' && !melody(p).n) value=-1;
      if(removalKinds.includes(c.kind)) { const best=(answersByName.get(c.name)?.loss??0)<p.life?optionsFor(p,c,rivals(p))[0]:undefined; value=!best?-1:p.plain?8:!best.unit && best.score<4 && p.hand.length<7?-1:urge(best.score); }
      if(c.kind==='landAura') value=landTarget(p,c) && !(c.prog?.plot && !c.prog.plot.mana.length && !c.prog.plot.wide && !c.prog.actives.length && c.prog.triggers.length && text.total(c.prog.triggers[0].effects,p,{card:c})<=0)?10:-1;
      { const f=c.prog?.triggers.flatMap(t=>t.effects).find(e=>e.do==='champion'); if(f?.do==='champion' && !p.board.some(u=>!u.card.cmd && fits(f.filter,u.card,p,c))) value=-1; } // Nobody to champion yet.
      if(c.kind==='aura') value=(c.name===animateDead?animationTarget():c.prog?.curse?curseTarget(p,c):auraTarget(p,c))?9:-1;
      if(c.cmd && c.name===fox) value=12;
      if(c.kind==='equipment') value=p.board.some(u=>u.card.name===balan)?9:4;
      if(owed) value=-1;
      if(c.name===coat && !p.board.some(u=>u.card.legendary) &&
        p.hand.concat(p.command).some(x=>x.kind==='body' && x.legendary)) value=-1;
      if(c.cmd && c.name===balan) value=11;
      if (['ring','rock','ramp','typedRamp'].includes(c.kind)) value=p.lands<=3 && !p.plain?15:10;
      if((c.name==='Mox Diamond' || c.name==='Chrome Mox') && !moxFuel(p.hand,c.name)) value=-1;
      if (removal.includes(c.kind)) {
        const pick=target(p,c);
        // Keep an instant for combat rather than spending it on a minor creature.
        value=pick && (pick.score>=(c.instant?4:p.plain || rivals(p).length<2 || p.hand.length>6?0:3) || (!c.instant && pick.score>=p.life/3) || pick.score>=p.life)?8:-1;
        // Something small can wait until the mana has nothing better to do.
        if(pick && value===8 && !p.plain && pick.score<p.life) value=urge(c.kind==='warp'?optionsFor(p,c,rivals(p))[0]?.score ?? 0:threat(pick.q,pick.u));
      }
      if(flexible.includes(c.name)) { const best=permanentTarget(p,c); if(p.plain?best && !target(p,c):best && !petty(p,c,best)) value=p.plain?8:Math.max(value,urge(best!.score)); }
      if((flexible.includes(c.name) || c.name==="Hero's Downfall") && rivals(p).some(q=>q.walkers.some(w=>!permanentHex.has(w.card) && !permanentArmor.has(w.card)))) value=9;
      if(c.kind==='walker') value=9;
      if(c.kind==='massReturn') {
        const buried=(q:Player)=>q.graveyard.filter(x=>x.kind==='body').reduce((n,x)=>n+Math.max(1,x.p),0);
        const swing=(q:Player)=>buried(q)-strength(q);
        value=c.name===riseRealms?(alive().some(q=>buried(q)>0)?18:-1):
          swing(p)>rivals(p).reduce((n,q)=>n+swing(q),0)?18:-1;
      }
      if(c.kind==='poisonDraw') value=11;
      if(c.kind==='proliferate' && rivals(p).some(q=>q.poison)) value=10;
      if(c.kind==='exsanguinate') value=drainX>0?drainX>=Math.min(...rivals(p).map(q=>q.life))?30:7:-1;
      if(c.kind==='revelation') value=p.board.length>=2 && (p.board.length<=p.library.length || count(p,maniac))?7:-1;
      if (c.kind==='boost') value=p.board.filter(u=>ready(p,u)).length>=(c.name===makindi?2:3)?12:-1;
      if(paidDraw.has(c.kind)) value=p.library.length>=2 || count(p,maniac)?6:-1;
      if(c.kind==='sacDraw') value=fodder(p) && p.library.length>=2?6:-1;
      if(c.kind==='ultimatum') value=objects(p,false).some(t=>!indestructible(t))?20:-1;
      if (c.kind==='wipe' || c.kind==='act' || c.kind==='chain') value=(rivals(p).some(q=>strength(q)>strength(p)+6) || cornered(p)) && clears(p)?20:-1;
      if (reactions.includes(c.kind) || counterKinds.includes(c.kind) || ['idle','land','swat'].includes(c.kind) || (c.kind==='blood' && p.life<=2)) value=-1;
      if(recovery.has(c.kind)) {
        const n=c.kind==='restorePermanent'?Number(!!permanentTargetInGrave(p,c.name)):targetsFor(c).length;
        value=c.kind==='victimize'?(n===2 && p.board.length?9:-1):n?8:-1;
      }
      if(tutors.has(c.kind)) value=!p.library.length || (c.name==='Grim Tutor' && p.life<=3) ||
        ((c.name==='Vampiric Tutor' || c.entry==='seal') && p.life<=2)?-1:7;
      if(c.name===intent && !fodder(p)) value=-1;
      if(c.kind==='reclaimLands') value=p.graveyard.some(x=>x.kind==='land')?9:-1;
      if(c.kind==='reversal' && !p.sources.some(s=>s.card.kind!=='land' && s.spent) &&
        !p.board.some(u=>u.tapped) && !p.artifacts.some(x=>tappedArtifacts.has(x) || tappedNexus.has(x) || rings.get(x)?.tapped)) value=-1;
      if(c.kind==='landSearch') value=p.lands && p.library.length?10:-1;
      if(c.name==='Sign in Blood' && protectedPlayers.has(p)) value=-1;
      if(c.kind==='burn' && !weakestTarget(p)) value=-1;
      if(c.kind==='escape' && blink.includes(c.name) && blinkTarget(p)) value=7;
      if(c.kind==='guard') {
        if(c.name===charm) value=(weakestTarget(p)?.life??Infinity)<=4?30:charmWalker(p)?9:-1;
        if(c.name===formation && p.board.filter(u=>ready(p,u) && !has(u,'defender')).length>=3) value=12;
        if(c.name===temple && !p.board.length && p.library.length>=2 && weakestTarget(p)) value=7;
      }
      if(c.kind==='oneRing' || (c.name===throne && !c.proxy)) value=9;
      if(c.kind==='ponder' || c.kind==='preordain') value=p.library.length || count(p,maniac)?6:-1;
      if(c.kind==='wheel' || c.kind==='windfall') {
        const held=p.hand.length-Number(p.hand.includes(c));
        const n=c.kind==='wheel'?7:Math.max(held,...rivals(p).map(q=>q.hand.length));
        const payoff=n>held || count(p,bowmasters) || count(p,maniac) || triggerCount(p,sheoldred) || triggerCount(p,psychosis) || count(p,mastermind) || rivals(p).some(q=>q.library.length<n);
        value=payoff && (p.library.length>=n || count(p,maniac))?5:-1;
      }
      if(c.kind==='feed') value=feedTarget(p,c)?8:-1;
      if(c.kind==='brainstorm' || c.kind==='looting' || c.kind==='frantic') {
        const draws=c.kind==='brainstorm'?3:2;
        value=p.library.length<draws && !count(p,maniac)?-1:c.kind==='frantic'?11:flashback?4:7;
      }
      if(c.kind==='graveExile') value=mostBuried(p)?.graveyard.length?6:-1;
      if(c.kind==='consult') value=count(p,maniac) && !p.hand.some(x=>x.name===oracle)?18:-1;
      if(c.kind==='approach' || c.name==='Felidar Sovereign' || c.name==='Test of Endurance') value=16;
      if(c.name===oracle || c.name===maniac) value=15;
      if(c.kind==='silence') {
        const price=payment(pool,needs,cost);
        value=-1;
        if(price && rivals(p).some(mayCast)) {
          const after:Source[]=pool.filter((_,i)=>!price.used.includes(i));
          after.push(...leftovers(pool,price));
          const follow=p.command.concat(p.hand).some(x=>x!==c &&
            !['land','idle','silence','swat',...counterKinds,...reactions].includes(x.kind) &&
            payment(after,x.needs,discounted(p,x,x.cost+commandTax(p,x))));
          if(follow || p.board.some(u=>ready(p,u) && power(p,u)>0 && !has(u,'defender'))) value=25;
        }
      }
      if(c.kind==='ritual') {
        follows.delete(c);
        const mana=ritual(p,c);
        const price=payment(pool,needs,cost);
        const fuel=c.name==='Culling the Weak'?fodder(p):undefined;
        value=-1;
        if(price && mana.amount>cost && (c.name!=='Culling the Weak' || fuel)) {
          // A colorless surplus cannot replace missing pips. Plan the follow-up
          // with the exact remaining sources and the ritual's actual color.
          const after:Source[]=pool.filter((s,i)=>!price.used.includes(i) && (!fuel || s.unit!==fuel));
          after.push({...mana,spent:false});
          after.push(...leftovers(pool,price));
          if(p.command.concat(p.hand).some(x=>{
            if(x===c || ['land','idle','ritual','swat',...counterKinds,...reactions].includes(x.kind)) return false;
            const bill=discounted(p,x,x.cost+commandTax(p,x));
            const works=!payment(pool,x.needs,bill) && !!payment(after,x.needs,bill); if(works) (follows.get(c) ?? follows.set(c,[]).get(c)!).push(x); return works && p.plain;
          }) || follows.has(c)) value=12;
        }
      }
      if(c.kind==='altar' || c.kind==='engine') value=9;
      if(c.kind==='sweep') value=sweep?.length?20:-1;
      if(c.kind==='wildspeaker') value=pump?12:wildPower(p)>0 && wildPower(p)<=p.library.length?7:-1;
      if(c.kind==='call') value=p.board.filter(u=>u.plus>0).length>=2?7:-1;
      if(c.name==='Dispatch' && artifactCount(p)<3 && !p.board.some(u=>ready(p,u))) value=-1;
      if(mode) value=mode.value;
      if(c.kind==='veil' || ((variable || c.name===chalice) && !kicks)) value=-1;
      if(c.kind==='rakdos') value=burn?30:rakdosMode?8:-1;
      const fire=c.kind==='ignition'?p.board.filter(u=>!has(u,'shroud')).sort((a,b)=>power(p,b)-power(p,a))[0]:undefined;
      if(c.kind==='ignition') value=fire && power(p,fire)>0 && (power(p,fire)>=4 || rivals(p).some(q=>q.board.length))?12:-1;
      const bothModes=c.kind==='akroma' && p.board.some(u=>u.card.cmd);
      if(c.kind==='akroma') { const push=p.board.filter(u=>ready(p,u) && !has(u,'defender')); value=push.length && (p.plain || push.reduce((n,u)=>n+Math.max(0,power(p,u)),0)>=6)?12:-1; }
      if(c.kind==='colorGuard' || c.kind==='summer') value=-1;
      const pumpHost=c.pump?p.board.filter(u=>!has(u,'defender') &&
        (c.pump!.team || (!has(u,'shroud') && !protectedFrom(u,c))) &&
        (ready(p,u) || (!u.tapped && c.pump!.keys.includes('haste')) || (c.pump!.untap && !u.sick)))
        .sort((a,b)=>Number(b.card.cmd)-Number(a.card.cmd) || power(p,b)-power(p,a))[0]:undefined;
      if(c.pump) value=pumpHost && !(c.instant && !c.pump.power && !c.pump.toughness && !c.pump.draw && !c.pump.untap && c.pump.keys.every(k=>['hexproof','shroud','indestructible'].includes(k)))?8:-1;
      if(c.kind==='body' && !cost && p.hand.some(x=>x.pump?.team)) value=9;
      if(c.kind==='finale') value=drainX>=10 || (drainX>0 && p.library.concat(p.graveyard)
        .some(x=>x.kind==='body' && x.name!==ballista && x.cost<=drainX))?11:-1;
      if(c.kind==='jeska') value=targetable(p).length || p.library.length?11:-1;
      if(c.kind==='select') value=p.library.length?5:-1;
      if(c.kind==='benefit' && c.benefit && (c.benefit.loss>=p.life || c.benefit.draw>p.library.length)) value=-1;
      if(c.kind==='expertise') {
        const n=Math.max(0,...p.board.map(u=>power(p,u)));
        value=n && n<=p.library.length?10:-1;
      }
      if(bonus && value>=0) value+=c.cost*10;
      if(forced) value=30;
      let budget=reserved && (dire?value<28:!dash && !c.cmd && value<7 && c.kind!=='aura')?reserved:pool;
      if(c.name===oracle && p.hand.some(x=>x.kind==='consult') && p.library.length>devotion(p)+2) {
        // Preserve one distinct black source, even with dual lands.
        const black=pool.findIndex((s,i)=>!s.spent && (s.colors&4) &&
          payment(pool.map((t,j)=>i===j?{...t,spent:true}:t),c.needs,cost));
        if(black<0) value=-1;
        else budget=pool.map((t,j)=>black===j?{...t,spent:true}:t);
      }
      if(c.instant && c.kind==='draw2' && p.hand.includes(c) && count(p,horror) && !bonus) value=-1;
      if(c.name===breach && !c.proxy && p.graveyard.length<4) value=-1;
      if(escaping.includes(c) && c.name===animateDead && p.graveyard.length===4 && animationTarget()?.owner===p) value=-1;
      if(escaping.includes(c) && recovery.has(c.kind) && p.graveyard.length<4+(c.kind==='victimize'?2:1)) value=-1;
      if((cloneCard(c) || c.prog?.clone) && !modelFor(p,c)) value=-1;
      const alternate=!free && !escaping.includes(c)?removalPayment(p,c,budget):undefined;
      if(alternate) { needs=alternate.needs; cost=alternate.cost; }
      let phyrexian=false;
      if((c.name===mimic || c.entry==='gambit') && !c.proxy && !free && p.life>2 && !steady(p) &&
        !tribalPayment(p,budget,c,needs,cost)) {
        phyrexian=true;
        needs=[];
        cost=Math.max(0,cost-1);
      }
      let defiled=0;
      if(p.scripted && !free && !steady(p)) for(const {card} of standing(p)) for(const s of (card.prog?.statics ?? NONE)) if(s.allPips) while(p.life>14+2*defiled) {
        // Lands first: life is for what they can't cover.
        const at=needs.indexOf(s.defile!); if(at<0 || payment(pool,needs,cost)) break;
        needs=needs.filter((_,i)=>i!==at); cost=Math.max(needs.length,cost-1); defiled++;
      }
      if(p.scripted && !free && !c.spell && !flashback && !steady(p)) for(const {card} of standing(p)) for(const s of (card.prog?.statics ?? NONE)) if(!s.allPips) {
        const at=s.defile && (c.printedColors??0)&s.defile && p.life>14+2*defiled?needs.indexOf(s.defile):-1;
        if(at<0) continue;
        needs=needs.filter((_,i)=>i!==at);
        cost=Math.max(needs.length,cost-1);
        defiled++;
      }
      let plan=value>=0 ? tribalPayment(p,budget,c,free && !boost?.list.length?[]:needs,cost) : undefined, extras=boost?.list ?? [];
      if(!plan && value>=0 && extras.length && !c.prog!.spree && !extras.some(e=>e.a.must)) { extras=[]; needs=plainNeeds; cost=plainCost; if(pool!==plainPool) { pool=plainPool; budget=plainPool; } plan=tribalPayment(p,budget,c,free?[]:needs,cost); }
      if(plan && c.name===breach && !c.proxy) {
        // Wait for mana to use the enchantment before the end step.
        const paid=plan;
        const after:Source[]=budget.filter((_,i)=>!paid.used.includes(i));
        after.push(...leftovers(budget,paid));
        if(!p.graveyard.some(x=>canEscape(x) && payment(after,x.needs,discounted(p,x,x.cost-creatureDiscount(p,x))))) {
          value=-1;
          plan=undefined;
        }
      }
      // Reserve both taps before committing. Keep the same source indices for
      // the spell, and avoid interfering with additional costs or drain X.
      let villageCost:Payment|undefined;
      const vi=!bonus && !offer && c!==top && plan && !plan.protectedBy && !paidDraw.has(c.kind) && !drainX && c.kind!=='deluge'?
        budget.findIndex(s=>!s.spent && s.card?.name===village):-1;
      if(vi>=0 && rivals(p).some(q=>q.hand.length && mayCast(q))) {
        const reserved=budget.map((s,i)=>i===vi?{...s,spent:true}:s);
        const blue=payment(reserved,[2],1);
        if(blue) {
          const after=reserved.map((s,i)=>blue.used.includes(i)?{...s,spent:true}:s);
          const protectedPlan=tribalPayment(p,after,c,free?[]:needs,cost);
          if(protectedPlan && (blue.life??0)+(protectedPlan.life??0)<p.life) {
            villageCost=blue;
            plan={...protectedPlan,protectedBy:village};
          }
        }
      }
      const exert=value>=0 && !dash && c.kind==='body' && !free && cost>0 && !villageCost &&
        !c.text.includes('haste') && !c.text.includes('defender') && !plan?.used.some(i=>budget[i].arenaMana)
        ?arenaPayment(p,budget,c,needs,cost):undefined;
      if(exert) plan=exert.plan;
      const additional=plan && paidDraw.has(c.kind)?drawCost(p,c,pool,plan):undefined;
      if(paidDraw.has(c.kind) && !additional) value=-1;
      const x=c.kind==='deluge' && plan?delugeCost(p,p.life-(plan.life??0)):0;
      if(c.kind==='deluge') value=x?20:-1;
      if(c.entry==='triumph' && !triumphCost(p,c,(plan?.life??0)+(c===top && payLife?c.cost:0))) value=-1;
      return {c,extras,help,textX,evoke,alternate,phyrexian,defiled,dash,bothModes,pumpHost,fire,kicks,rakdosMode,charmArtifact,buried,cost,needs,flashback,value,x,drainX,mode,sweep,pump,additional,villageCost,exert,held:budget!==pool,plan:value>=0?plan:undefined};
    });
    // The same card over and over gets nowhere, unless something hurts somebody each time.
    if(!forced && !p.plain) for(const x of choices) if(x.plan && x.value>=0 && p.did.casts.filter(c=>c===x.c).length>=4 && !stings(p)) { x.value=-1; x.plan=undefined; }
    // It would only pick itself up again.
    if(!forced && !bonus && !p.plain && !p.board.length && !pulls(p) && !stings(p)) for(const x of choices) if(x.plan && x.c.kind==='body' && /enters, return a creature you control to its owner's hand/i.test(x.c.said ?? '')) { x.value=-1; x.plan=undefined; }
    // Whoever draws for everything they do slows down before the library runs out.
    if(!forced && !bonus && !p.plain && p.library.length<9 && p.hand.length>1) { const pull=pulls(p); if(pull && p.library.length<=3+2*pull) for(const x of choices) if(x.plan && !x.c.spell && x.value<15) { x.value=-1; x.plan=undefined; } }
    // Extra mana is no use if what it pays for has nothing to do.
    for(const x of choices) { const next=follows.get(x.c); if(next && x.value===12 && !choices.some(y=>next.includes(y.c) && y.value>=0)) { x.value=-1; x.plan=undefined; } }
    // A commander that has died a few times gets expensive. Two or three cards from the hand are usually worth more.
    if(!bonus && !offer && !forced) for(const x of choices) {
      if(!x.plan || x.c.kind!=='body' || !p.command.includes(x.c) || commandTax(p,x.c)<4 || x.value>=11+(p.plain?0:FIRST+2)) continue;
      let left=common.reduce((n,s)=>n+capacity(s),0), other=0;
      for(const y of choices.filter(y=>y!==x && y.plan && y.value>=3 && !y.held && y.cost>0 && !p.command.includes(y.c)).sort((a,b)=>b.cost-a.cost)) if(y.cost<=left) { left-=y.cost; other+=y.cost; }
      if(other>x.c.cost+1) x.value=2.5;
    }
    // Whatever gains from every spell comes down before the spells, when there's mana for one more.
    if(!forced && !bonus && !offer && !p.plain && p.turn) for(const x of choices) if(x.plan && x.value>0 && !x.c.spell && !x.c.colors && /whenever you cast (?:or copy )?(?:an instant|a noncreature|a spell|your first|your second)/i.test(x.c.said ?? '')) {
      const left=common.reduce((n,s)=>n+capacity(s),0)-x.cost, next=choices.filter(y=>y!==x && y.plan && y.value>=x.value && y.value<12 && y.c.spell && y.cost<=left); if(next.length) x.value=Math.max(...next.map(y=>y.value))+0.1;
    }
    // More mana is worth little once there's enough for everything in hand.
    if(!p.plain && !forced && !offer && !bonus && p.lands>=5) {
      const mana=common.reduce((n,s)=>n+capacity(s),0), top=Math.max(0,...p.hand.concat(p.command).filter(x=>x.kind!=='land').map(x=>x.cost));
      if(mana>=top) for(const x of choices) if(x.plan && ['ring','rock','ramp','typedRamp','landSearch'].includes(x.c.kind) && x.value===10 && x.cost>1) x.value=x.cost-0.5;
    }
    choices.sort((a,b)=>b.value-a.value);
    const choice=choices.find(x=>x.plan);
    if((bonus || offer) && !choice) return false;
    const pool=choice?mannaFor(p,common,choice.c):common;
    if(bonus && choice) log(p.id+' casts '+choice.c.name+' without paying its mana cost with '+(swordDamage?'Buster Sword':expertise)+'.');
    if(!forced && (!choice || choice.c.name===guide || choice.c.entry==='elfGuide')) {
      const spirit=p.hand.find(x=>{
        if(x.proxy || (x.name!==guide && x.entry!=='elfGuide')) return false;
        const mana={colors:x.entry==='elfGuide'?16:8,amount:1,spent:false};
        return choices.some(y=>y.value>=0 && y.c!==x && !y.plan && !paidDraw.has(y.c.kind) &&
          payment([...pool,mana],y.needs,y.cost) && !payment(pool,y.needs,y.cost));
      });
      const mana={colors:spirit?.entry==='elfGuide'?16:8,amount:1,spent:false};
      if(spirit) {
        p.hand.splice(p.hand.indexOf(spirit),1);
        leave(p,spirit,'exile');
        p.floating.push(mana);
        log(p.id+' exiles '+spirit.name+' for '+(mana.colors===8?'red':'green')+' mana.');
        return true;
      }
    }
    if (!choice?.plan) {
      // Try one sacrifice only when its exact output can fund a follow-up.
      const blackLand=p.sources.find(s=>s.card.name===tower && !s.spent);
      const trade=p.life>1 && count(p,trader)>0;
      if(!forced && (blackLand || trade || p.artifacts.some(c=>c.name===ashnod) || count(p,prospector))) {
        const engines=p.artifacts.some(c=>c.name===ashnod)?[ashnod]:[];
        if(count(p,prospector)) engines.push(prospector);
        if(blackLand) engines.push(tower);
        if(trade) engines.push(trader);
        for(const engine of engines) {
          const mana={colors:engine===tower?4:engine===trader?31:engine===ashnod?32:8,
            amount:engine===ashnod || engine===tower?2:1,spent:false};
          const fuel=p.board.filter(u=>!u.card.cmd && (engine!==prospector || is(p,u,'Goblin')) &&
            (engine!==trader || u.card.name!==trader) &&
            (u.token || (power(p,u)<=2 && !u.card.colors && !u.card.legendary && !u.auras.length && !u.equipment.length) || ['Doomed Dissenter','Nested Shambler',prospector,'Goblin Instigator'].includes(u.card.name)))
            .sort((a,b)=>Number(b.token)-Number(a.token) || power(p,a)-power(p,b))[0];
          if(!fuel) continue;
          // The Tower cannot also supply colorless mana for this payment.
          const after=pool.filter(s=>s.unit!==fuel && (engine!==tower || s.card!==blackLand?.card)).concat(mana);
          if(!choices.some(x=>x.value>=0 && !x.held && x.c.kind!=='sacDraw' && x.c.name!=='Culling the Weak' && x.c.name!==intent &&
            payment(after,x.needs,x.cost))) continue;
          if(engine===tower && blackLand) blackLand.spent=true;
          if(engine===trader) p.life--;
          sacrifice(p,fuel,engine);
          if(engine===trader) treasure(p,1,trader);
          else p.floating.push(mana);
          return true;
        }
      }
      // Spend a spare token for one missing mana, without guessing the next draw.
      if(!forced && p.artifacts.some(c=>c.name===altar)) {
        const fuel=p.board.find(u=>u.token && !u.card.colors && power(p,u)<=2);
        if(fuel) for(const x of choices) {
          if(x.value<0 || x.held || x.c.kind==='sacDraw' || x.c.name==='Culling the Weak' || x.c.name===intent) continue;
          const color=[1,2,4,8,16].find(colors=>payment([...pool,{colors,amount:1,spent:false}],x.needs,x.cost));
          if(!color) continue;
          sacrifice(p,fuel,altar);
          p.floating.push({amount:1,colors:color,spent:false});
          return true;
        }
      }
      const total=pool.reduce((n,s)=>n+capacity(s),0);
      const stuck=choices.find(x=>!x.held && x.value>=0 && x.cost<=total);
      if (stuck) {
        p.stats.blocked++;
        log(p.id+' lacks the right mana for '+stuck.c.name+'.');
      }
      return false;
    }
    const {c,plan,flashback}=choice, escaped=escaping.includes(c), fromGrave=escaped || flashback || zombies.includes(c);
    const fromCommand=c.cmd && p.command.includes(c);
    const pile=offer?offer.owner.exile:fromCommand?p.command:fromGrave?p.graveyard:c===top?p.library:p.exile.includes(c)?p.exile:p.hand;
    const manaTarget=c.kind==='jeska'?targetable(p).sort((a,b)=>b.hand.length-a.hand.length)[0]:undefined;
    const both=!!manaTarget && p.board.some(u=>u.card.cmd);
    const redMode=manaTarget && (both || !p.library.length || p.hand.concat(p.command).some(x=>
      x!==c && x.cost>0 && x.cost<=manaTarget.hand.length && !x.proxy && x.needs.every(bit=>bit&8)));
    const exileMode=c.kind==='jeska' && (both || !redMode);
    const targets=c.kind==='restorePermanent'?[]:targetsFor(c);
    const permanent=c.kind==='restorePermanent'?permanentTargetInGrave(p,c.name):undefined;
    const targeted=c.kind==='feed'?feedTarget(p,c):removalKinds.includes(c.kind)?optionsFor(p,c,rivals(p))[0]:undefined;
    const blinked=c.kind==='escape'?blinkTarget(p):undefined;
    const charmTarget=c.kind==='guard' && c.name===charm && (weakestTarget(p)?.life??Infinity)>4?charmWalker(p):undefined;
    const playerTarget=redMode?manaTarget:choice.rakdosMode==='grave'?choice.buried:c.kind==='burn' || (!charmTarget && c.kind==='guard' && [charm,temple].includes(c.name))?
      weakestTarget(p):c.kind==='graveExile'?mostBuried(p):undefined;
    const host=c.kind==='landAura'?landTarget(p,c):undefined;
    const reanimated=c.kind==='aura' && c.name===animateDead?animationTarget():undefined;
    const wearer=c.kind==='aura' && c.name!==animateDead?c.prog?.curse?curseTarget(p,c):auraTarget(p,c):undefined;
    const better=!p.plain && flexible.includes(c.name)?permanentTarget(p,c):undefined;
    const victim=!choice.mode && removal.includes(c.kind) && !(better && !petty(p,c,better))?target(p,c):undefined;
    const alternate=flexible.includes(c.name) && !victim?permanentTarget(p,c):undefined;
    const walker=flexible.includes(c.name) || c.name==="Hero's Downfall"?rivals(p).flatMap(q=>q.walkers.filter(w=>!permanentHex.has(w.card) && !permanentArmor.has(w.card)).map(w=>({q,w})))
      .sort((a,b)=>b.w.loyalty-a.w.loyalty)[0]:undefined;
    const rush=choice.dash || !!choice.exert || plan.used.some(i=>pool[i].arenaMana);
    if(choice.exert) {
      const {index,price,used}=choice.exert;
      spend(p,pool,price);
      const land=pool[index].original??pool[index];
      land.spent=true;
      exerted.add(land);
      if(used===1) p.floating.push({colors:8,amount:1,spent:false,arenaMana:true});
      for(const colors of pool[index].bonus??[]) p.floating.push({colors,amount:1,spent:false});
      log(p.id+' exerts '+arena+' for '+c.name+'.');
    }
    if(choice.villageCost) {
      p.sources.find(s=>s.card.name===village && !s.spent)!.spent=true;
      spend(p,pool,choice.villageCost);
      log(p.id+' activates '+village+' before casting '+c.name+'.');
    }
    pile.splice(pile.indexOf(c),1);
    if(escaped) {
      const keep=new Set([...targets,permanent,reanimated?.card]);
      const fuel=p.graveyard.slice().sort((a,b)=>Number(keep.has(a))-Number(keep.has(b)) || a.cost-b.cost).slice(0,3);
      for(const x of fuel) p.graveyard.splice(p.graveyard.indexOf(x),1);
      p.exile.push(...fuel);
      log(p.id+' exiles '+fuel.map(x=>x.name).join(', ')+' to escape '+c.name+'.');
      graveExit(p,fuel);
    }
    if(offer || pile===p.exile) {
      if(offer && offer.owner!==p) owners.set(c,offer.owner);
      access.delete(c);
      voidCards.delete(c);
      const via=offer && !p.guise?(offer.source==='cascade'?' without paying its mana cost':(offer.source===ragavan?' with ':' without paying its mana cost with ')+offer.source):'';
      if(!p.guise) log(p.id+' casts '+c.name+' from exile'+via+'.');
    }
    if(choice.alternate?.life) {
      p.life-=choice.alternate.life;
      log(p.id+' pays '+choice.alternate.life+' life for '+c.name+'.');
    }
    if(choice.phyrexian) {
      p.life-=2;
      log(p.id+' pays 2 life for '+c.name+'.');
    }
    if(trading.has(c)) text.barter(p,c);
    if(choice.defiled) {
      drain(p,2*choice.defiled,'its cost');
      log(p.id+' pays '+2*choice.defiled+' life toward '+c.name+'.');
    }
    if(choice.dash) log(p.id+' pays '+choice.cost+' mana to dash '+ragavan+'.');
    if(pile===p.library) {
      if(payLife) p.life-=c.cost;
      log(p.id+' casts '+c.name+' from the library'+(payLife?' with '+citadel+' for '+c.cost+' life':hasEngine(p,forge)?' with '+forge:'')+'.');
    }
    const ancestry=c.kind==='body' && plan.used.some(i=>pool[i].card?.name==='Path of Ancestry') &&
      p.leaders.some(leader=>allTypes(p) || leader.subtypes.some(t=>belongs(p,c,t)));
    spend(p,pool,plan);
    film?.cast(p,c,[wearer,victim,targeted?.unit ?? targeted?.card,host,reanimated,permanent,...targets],playerTarget?.index);
    if(choice.x) {
      p.life-=choice.x;
      log(p.id+' pays '+choice.x+' life for Toxic Deluge.');
    }
    if(ancestry && p.library.length) {
      arrangeTop(p,'scry',1);
      log(p.id+' scries with Path of Ancestry.');
    }
    if(choice.help) {
      if(c.prog?.help==='delve' || (!c.prog?.help && p.graveyard.length>4 && delving(p,c))) {
        const fuel=p.graveyard.slice().sort((a,b)=>Number(!!a.prog?.flashback)-Number(!!b.prog?.flashback) || pieceWorth(p,a)-pieceWorth(p,b)).slice(0,choice.help);
        for(const x of fuel) p.graveyard.splice(p.graveyard.indexOf(x),1);
        p.exile.push(...fuel);
        graveExit(p,fuel);
        log(p.id+' exiles '+fuel.length+' cards to delve for '+c.name+'.');
      } else if(c.prog?.help==='improvise' || (!c.prog?.help && !aided(p,c))) {
        for(const x of toolbox(p,pool).slice(0,choice.help)) { if(x.unit) x.unit.tapped=true; else tappedArtifacts.add(x.card); }
        log(p.id+' improvises '+c.name+' with '+choice.help+(choice.help===1?' artifact.':' artifacts.'));
      } else {
        for(const u of p.board.filter(u=>!u.tapped && !pool.some(s=>s.unit===u)).sort((a,b)=>Number(ready(p,a))-Number(ready(p,b)) || power(p,a)-power(p,b)).slice(0,choice.help)) u.tapped=true;
        helped.set(c,choice.help); log(p.id+' convokes '+c.name+' with '+choice.help+(choice.help===1?' creature.':' creatures.'));
      }
    }
    chosenX.set(c,choice.textX ?? 0);
    if(c.prog?.xBy && choice.textX) { const n=choice.textX; if(c.prog.xBy==='life') p.life-=n; else if(c.prog.xBy==='discard') throwAway(p,n); else { const gone=p.graveyard.filter(x=>x!==c).slice(0,n); p.graveyard=p.graveyard.filter(x=>!gone.includes(x)); p.exile.push(...gone); graveExit(p,gone); } log(p.id+' '+(c.prog.xBy==='life'?'pays '+n+' life':c.prog.xBy==='discard'?'discards '+n:'exiles '+n+' from the graveyard')+' for '+c.name+'.'); }
    if(c.prog || p.watching) { paid.set(c,{from:[...plan.used].map(i=>{ const s=pool[i] as unknown as {unit?:Unit;card?:Piece;original?:{card?:Piece}}; return {c:s.unit?.card ?? s.card ?? s.original?.card,unit:!!s.unit,n:pool[i].amount??1}; }),masks:plan.used.flatMap(i=>Array<number>(Math.min(8,pool[i].amount)).fill(pool[i].colors)),needs:c.needs,gold:plan.used.some(i=>pool[i].treasure),golds:plan.used.filter(i=>pool[i].treasure).length,rocks:plan.used.filter(i=>{ const s=pool[i] as unknown as {treasure?:boolean;unit?:Unit;card?:Piece;original?:{card?:Piece}}, o=s.unit?.card ?? s.card ?? s.original?.card; return s.treasure || !!o?.artifact || o?.kind==='rock'; }).reduce((n,i)=>n+Math.min(8,pool[i].amount),0)}); }
    if(p.watching) for(const i of plan.used) { const s=pool[i], from=s.unit?.card ?? (s as unknown as {card?:Piece}).card ?? (s as unknown as {original?:{card?:Piece}}).original?.card; if(from?.prog?.riders) text.ridden(p,from,c); }
    { const g=gifts.get(c); if(g && p.watching) text.fire('gifted',{p}); if(g) { if(g.life) p.life-=c.cost; if(g.toss && p.hand.includes(g.toss)) { p.hand.splice(p.hand.indexOf(g.toss),1); leave(p,g.toss); log(p.id+' discards '+g.toss.name+' for '+c.name+'.'); if(p.watching) text.fire('discard',{p,piece:g.toss}); } if(g.proof) { for(const x of g.proof) p.graveyard.splice(p.graveyard.indexOf(x),1); p.exile.push(...g.proof); graveExit(p,g.proof); log(p.id+' collects evidence 10 for '+c.name+'.'); } if(g.pity) for(const q of rivals(p)) { gainLife(q,g.pity); log(q.id+' gains '+g.pity+' life.'); } if(g.energy) p.energy-=g.energy; log(p.id+' casts '+c.name+(g.energy?' for '+g.energy+' energy':g.life?' for '+c.cost+' life':' for nothing')+' with '+g.card.name+'.'); if(g.once) p.did.risen.push(g.card); } }
    kicks.delete(c);
    for(const {a,n} of choice.extras) {
      if(a.kick) kicks.set(c,n);
      if(a.copy) copied.set(c,(copied.get(c)??0)+n);
      if(a.cost.life) drain(p,a.cost.life,c.name);
      if(a.cost.sac) for(const r of text.fuel(p,a.cost,{card:c})) giveUp(p,r,c.name);
      if(a.cost.discardOf) {
        const x=p.hand.filter(x=>x!==c && fits(a.cost.discardOf!,x,p)).sort((x,y)=>pieceWorth(p,x)-pieceWorth(p,y))[0];
        if(x) { p.hand.splice(p.hand.indexOf(x),1); buryCards(p,[x]); text.fire('discard',{p,piece:x}); }
      } else if(a.cost.discard) throwAway(p,a.cost.discard);
      if(a.cost.lift) for(const r of lifted(p,a.cost)) { if(r.unit) remove(p,r.unit,'hand'); else r.take?.('hand'); log(p.id+' returns '+r.name+' to hand for '+c.name+'.'); }
      if(a.cost.team) for(const u of team(p,a.cost.team,{card:c})) u.tapped=true;
      if(a.cost.crowd) for(const u of gather(p,a.cost,{card:c})) u.tapped=true;
      if(a.cost.gear) for(const x of idleGear(p,{card:c}).slice(0,a.cost.gear)) tappedArtifacts.add(x);
      if(a.cost.grave) { const x=text.buried(p,a.cost,{card:c}); for(const y of x) p.graveyard.splice(p.graveyard.indexOf(y),1); p.exile.push(...x); graveExit(p,x); }
    }
    if(choice.extras.length && !c.prog!.spree) { log(p.id+' pays extra for '+c.name+'.'); if(choice.extras.some(e=>e.a.kick)) text.fire('kicked',{p,piece:c}); }
    let gone:Unit|undefined;
    if(c.prog?.extraSac) for(const r of text.fuel(p,{needs:[],mana:0,sac:c.prog.extraSac,sacN:1},{card:c})) { gone=r.unit; giveUp(p,r,c.name); }
    if(c.prog?.extraDiscard) throwAway(p,c.prog.extraDiscard);
    if(c.prog?.extraGrave) { const f=c.prog.extraGrave, fuel=p.graveyard.filter(x=>suits(f.filter,x,p,c)).sort((a,b)=>pieceWorth(p,a)-pieceWorth(p,b)).slice(0,f.n); for(const x of fuel) p.graveyard.splice(p.graveyard.indexOf(x),1); p.exile.push(...fuel); graveExit(p,fuel); log(p.id+' exiles '+fuel.map(x=>x.name).join(', ')+' for '+c.name+'.'); }
    // The sacrifice is an additional cost, even if the draw spell gets countered.
    if(c.entry==='triumph') payTriumph(p);
    choice.additional?.();
    if(c.kind==='sacDraw' || c.name==='Culling the Weak' || c.name===intent) sacrifice(p,fodder(p)!,c.name);
    if(c.kind==='landSearch' && c.name!==restoration) sacrificeLand(p,c.name);
    if(p.watching && !fromGrave && (offer || pile===p.exile)) text.fire('exilePlay',{p,piece:c});
    if(fromGrave) {
      if(risen.includes(c)) {
        if(c.prog?.recastToss) { const gone=p.hand.filter(h=>!h.cmd).sort((a,b)=>pieceWorth(p,a)-pieceWorth(p,b)).slice(0,c.prog.recastToss); for(const h of gone) { p.hand.splice(p.hand.indexOf(h),1); buryCards(p,[h]); text.fire('discard',{p,piece:h}); } if(gone.length) log(p.id+' discards '+gone.map(h=>h.name).join(' and ')+' to cast '+c.name+' again.'); }
        const how=p.did.lifted.indexOf(c), riser=how<0 && !c.prog?.recast?raised(p,c):undefined, as=c.prog?.recast || riser?undefined:eachType?risenAs(p,c):undefined;
        if(how>=0) p.did.lifted.splice(how,1);
        else if(riser) { p.did.risen.push(riser); text.fee(p,c,riser); if(c.spell && riser.prog?.statics.some(s=>s.raise)) vanishing.add(c); }
        else if(as) p.did.reborn.push(as);
        else if(!c.prog?.recast) { const x=p.hand.filter(x=>x.kind==='land').sort((a,b)=>Number(b.basic)-Number(a.basic))[0]; if(x) { p.hand.splice(p.hand.indexOf(x),1); buryCards(p,[x]); log(p.id+' discards '+x.name+' for retrace.'); text.fire('discard',{p,piece:x}); } }
      } else if(!flashback && !escaped && gisa && !(c.name==='Gravecrawler' && tribe(p,'Zombie')>0)) gisa.usedZombieCast=true;
      p.stats.recovered++;
      graveExit(p,[c]);
      log(p.id+' casts '+c.name+' from the graveyard'+(flashback?' with flashback':escaped?' with '+breach:'')+'.');
    }
    p.stats.spells++;
    if(fromCommand && c.prog?.statics.some(s=>s.rule==='taxLife')) { const n=p.tax.get(c)??0; if(n) { log(p.id+' pays '+n+' life for '+c.name+'.'); drain(p,n,c.name); } }
    if(fromCommand) p.tax.set(c,(p.tax.get(c)??0)+2);
    if(c.cmd) p.stats.cast ||= p.stats.turns;
    const fromHand=pile===p.hand;
    p.zone=p.guise?p.guise:fromHand?'hand':fromGrave?'graveyard':fromCommand?'command':pile===p.library?'library':'exile';
    if(c.kind==='approach') p.approaches++;
    if(forced && c.name===crawler) {
      // Rivals can break the engine while a recast is on the stack.
      for(const q of rivals(p)) {
        const engine=p.artifacts.find(x=>x.name===altar);
        if(!engine || p.out || alive().length<2) break;
        const mana=available(q);
        const answer=q.hand.find(x=>x.instant && ['shatter','disenchant'].includes(x.kind) && payment(mana,x.needs,discounted(q,x)));
        if(answer && react(q,answer,p)) {
          p.artifacts.splice(p.artifacts.indexOf(engine),1);
          leave(p,engine);
          log(q.id+' breaks the loop by destroying '+altar+'.');
        }
      }
    }
    spellTarget(targeted?.unit ?? (walker?undefined:victim?.u) ?? wearer ?? blinked ?? choice.fire ?? (c.pump?.team?undefined:choice.pumpHost) ??
      (choice.mode?.overload?undefined:choice.mode?.single?.unit),p,c);
    const answerMode=targeted?chooseAnswer(p,c,targeted):c;
    if(choice.drainX) log(p.id+' chooses X = '+choice.drainX+' for '+c.name+'.');
    if(choice.sweep) log(p.id+' chooses '+choice.sweep.join(' and ')+' for '+c.name+'.');
    if(c.kind==='damn' && choice.mode?.overload) log(p.id+' overloads Damn.');
    if(c.kind==='wildspeaker') log(p.id+' chooses '+(choice.pump?'+3/+3':'draw')+' for '+c.name+'.');
    if(p.out || alive().length<2 || !resolves(p,c,(choice.rakdosMode==='artifact'?choice.charmArtifact?.q:undefined)??targeted?.q??playerTarget??charmTarget?.q??walker?.q??victim?.q??(choice.mode?.overload?undefined:choice.mode?.single?.q),flashback,c.name===ballista?2*choice.kicks:choice.drainX,plan.protectedBy)) return true;
    // A recast permanent is a new object even when represented by the same card.
    covered.delete(c);
    suppressed.delete(c);
    permanentHex.delete(c);
    permanentArmor.delete(c);
    let note='';
    // Copies resolve first, each choosing again from what's there.
    const doubled=c.spell && p.watching?text.double(p,c):undefined;
    const made=c.spell?(copied.get(c)??0)+(doubled?.n??0):0, twin=made?made+ruled(p,'twinCopy'):0;
    copied.delete(c);
    for(let copy=Math.min(20,twin);copy>=0 && !p.out && alive().length>1;copy--) switch(c.kind) {
      case 'silence':
        silenced=true;
        note=' · opponents cannot cast spells this turn';
        break;
      case 'walker': {
        const w=putWalker(p,c);
        log(p.id+' resolves '+c.name+'.');
        useLoyalty(p,w);
        return true;
      }
      case 'rift': case 'blast': case 'warp': {
        const original=choice.mode?.single;
        const pick=original && !choice.mode?.overload?redirect(p,c,original):original;
        if(choice.mode?.overload) {
          overload(p,c.kind==='blast',c);
          note=' with overload';
        } else if(pick && !pick.q.out) {
          const {unit,q}=pick;
          note=' on '+q.id+'’s '+pick.name;
          if(unit) removeTarget(p,c.kind==='blast'?{...c,kind:'destroy'}:c,q,unit);
          else guardPermanent(p,pick,c.kind==='blast');
          if(!unit && !hiddenPermanent(pick) && (c.kind!=='blast' || !indestructible(pick)) && pick.take?.(c.kind==='warp'?'library':c.kind==='blast'?'graveyard':'hand')) {
            if(c.kind==='warp') revealWarp(q);
            casualties();
          }
        }
        break;
      }
      case 'poisonDraw': {
        const inquiry=c.name==='Infectious Inquiry';
        if(inquiry) { draw(p,2); p.life-=2; }
        for(const q of rivals(p)) addPoison(p,q,1);
        if(!inquiry) draw(p,1);
        if(p.life<=0) lose(p,c.name);
        checkPoison();
        break;
      }
      case 'proliferate':
        proliferate(p,c.name);
        draw(p,1);
        break;
      case 'approach':
        if(fromHand && p.approaches>=2) win(p,approach);
        gainLife(p,7);
        p.library.splice(Math.min(6,p.library.length),0,c);
        log(p.id+' gains 7 life and puts '+approach+' back into the library.');
        return true;
      case 'revitalize': gainLife(p,3); draw(p,1); break;
      case 'consult': emptyLibrary(p); break;
      case 'oneRing':
        putRing(p,c,true);
        note=' · protection from everything until next turn';
        break;
      case 'finale': {
        const x=choice.drainX;
        const score=(card:Piece)=>card.p+card.t+card.cost+Number(card.name===hoof)*p.board.length*3;
        const pick=p.graveyard.concat(p.library).filter(card=>card.kind==='body' && card.cost<=x && card.name!==ballista)
          .sort((a,b)=>score(b)-score(a))[0];
        if(pick) {
          const grave=p.graveyard.includes(pick), pile=grave?p.graveyard:p.library;
          pile.splice(pile.indexOf(pick),1);
          if(grave) { p.stats.recovered++; graveExit(p,[pick]); }
          else { p.stats.searched++; p.library=shuffle(p.library,p.rnd); }
          enter(p,pick);
          log(finale+' puts '+pick.name+' onto the battlefield from the '+(grave?'graveyard':'library')+'.');
        }
        if(x>=10) for(const u of p.board) {
          u.boost+=x; u.defense+=x;
          u.gained=(u.gained??[]).concat('haste');
        }
        if(pick) onEntry(p,pick);
        break;
      }
      case 'exsanguinate':
        for(const q of rivals(p)) if(q.life<=choice.drainX) evade(q,p,[],false,[],false,true);
        drainTable(p,choice.drainX,c.name);
        break;
      case 'engine': case 'altar': artifact(p,c); break;
      case 'body':
        enter(p,c,false,false,false,choice.kicks);
        if(rush) {
          const u=p.board.find(x=>x.card===c || x.card.front===c);
          if(u && choice.dash) dashed.add(u);
          if(u) u.gained=(u.gained??[]).concat('haste');
        }
        if(c.name===ballista) note=' · X = '+choice.kicks;
        onEntry(p,c);
        for(const {a,n} of choice.extras) if(a.effects) for(let i=0;i<n && !p.out;i++) text.run(p,a.effects,{card:c,unit:p.board.find(x=>x.card===c)});
        if(choice.evoke) {
          const u=p.board.find(x=>x.card===c);
          if(u) sacrifice(p,u,'evoke');
        }
        break;
      case 'massReturn': massReturn(p,c); break;
      case 'restorePermanent':
        if(permanent && restorePermanent(p,c,permanent) && flashback && !p.out && alive().length>1)
          restorePermanent(p,c,permanentTargetInGrave(p,c.name),true);
        break;
      case 'revive': case 'returnBody': case 'returnSpell': case 'regrow':
        note=recover(p,c,targets,c.kind==='revive');
        break;
      case 'discardDraw': case 'score': case 'dispute': case 'demand': {
        draw(p,2);
        const created=createTreasure(p,c.entry==='spoils'?1:c.kind==='score'?2:c.kind==='dispute'?1:0);
        note=' · draws two'+(created?' and creates '+created+(created===1?' Treasure':' Treasures'):'');
        break;
      }
      case 'sacDraw': draw(p,2); break;
      case 'victimize': {
        const fodder=p.board.slice().sort((a,b)=>power(p,a)+Number(a.card.cmd)*10-power(p,b)-Number(b.card.cmd)*10)[0];
        if(fodder && targets.some(x=>p.graveyard.includes(x))) {
          sacrifice(p,fodder,c.name);
          note=' · sacrifices '+fodder.card.name+recover(p,c,targets,true,true);
        }
        break;
      }
      case 'reclaimLands': reclaimLands(p,c.name); break;
      case 'reversal': untapPermanents(p,false); note=' · untaps nonland permanents'; break;
      case 'landSearch': {
        const rotate=c.name===rotation, restore=c.name===restoration;
        if(restore) sacrificeLand(p,c.name);
        const n=rotate?1:restore && p.board.some(u=>power(p,u)>=4)?3:2;
        const lands=searchLands(p,n,!rotate,landWeight(p));
        p.stats.searched+=lands.length;
        if(rotate && lands.length) putLand(p,lands[0],false,c.name);
        else {
          for(const land of lands) source(p,land,rivals(p).length,restore);
          for(const land of lands) { selectionLand(p,land); landfall(p,land); }
        }
        note=' · finds '+(lands.map(x=>x.name).join(', ')||'no land')+(restore && lands.length?' tapped':'');
        break;
      }
      case 'tutor': case 'topTutor': case 'bury': {
        const before=p.graveyard.length;
        const names=searchLibrary(p,c,p.lands);
        p.stats.searched+=names.length;
        note=names.length?' · '+(c.kind==='bury'?'buries ':c.kind==='topTutor'?'puts on top · ':'finds ')+names.join(', '):' · no matching cards';
        if(c.name==='Gamble' && p.graveyard.length>before) note+=' · randomly discards '+p.graveyard[before].name;
        if(c.name==='Grim Tutor') drain(p,3,c.name);
        if(c.name==='Vampiric Tutor' || c.entry==='seal') drain(p,2,c.name);
        break;
      }
      case 'graveExile': {
        const q=playerTarget;
        leave(p,c);
        if(!q || q.out) break;
        note=' · exiles '+clearGrave(q)+' cards from '+q.id+'’s graveyard';
        break;
      }
      case 'ignition':
        if(choice.fire) ignite(p,choice.fire);
        break;
      case 'expertise': {
        const n=Math.max(0,...p.board.map(u=>power(p,u)));
        draw(p,n);
        log(p.id+' draws '+n+' with '+expertise+'.');
        if(!p.out && alive().length>1) cast(p,undefined,true);
        break;
      }
      case 'akroma': resolveWill(p,true,choice.bothModes); break;
      case 'pump': applyPump(p,c,choice.pumpHost); break;
      case 'jeska':
        if(redMode && manaTarget) {
          if(manaTarget.out || protectedPlayers.has(manaTarget) || defendPlayer(manaTarget,p,c)) {
            note=' · loses its target';
            break;
          }
          const n=manaTarget.hand.length;
          if(n) p.floating.push({colors:8,amount:n,spent:false});
          note=' · adds '+n+' red mana';
        }
        if(exileMode) impulse(p,3,c.name);
        break;
      case 'text':
        for(let i=c.prog!.storm?Math.min(50,p.spellsThisTurn):1;i>0 && !p.out && alive().length>1;i--) text.run(p,text.spelled(c,choice.extras),{card:c,x:choice.textX,gone});
        if(choice.textX) note=' · X = '+choice.textX;
        casualties();
        break;
      case 'select': select(p,c); break;
      case 'benefit': benefit(p,c); break;
      case 'create': printTokens(p,c); break;
      case 'token': make(p,2,'Soldier'); break;
      case 'goblins': make(p,c.name==='Goblin Rally'?4:c.name==='Hordeling Outburst'?3:2,'Goblin'); break;
      case 'elves': make(p,tribe(p,'Elf'),'Elf'); break;
      case 'answer': case 'feed': case 'shatter': case 'disenchant': case 'eraseEnchantment':
        if(targeted) interact(p,answerMode,targeted);
        break;
      case 'landAura':
        if(host && p.sources.some(s=>s.card===host)) { enchantLand(p,c,host); came(p,c); }
        else leave(p,c);
        break;
      case 'aura':
        if(c.name===animateDead) {
          animate(p,c,reanimated);
          if(reanimated) findAura(p,c);
          break;
        }
        if(wearer && c.prog?.curse && wearer.controller?.board.includes(wearer) && wearer.controller!==p) {
          const q=wearer.controller;
          if(!payWard(p,q,c,wearer)) { leave(p,c); break; }
          if(!owners.has(c)) owners.set(c,p);
          c.stamp=++stamp;
          wearer.auras.push(c);
          c.hexer=p.index; p.hexes++;
          if(c.prog.annex) {
            text.annex(p,{q,unit:wearer,card:wearer.card,name:wearer.card.name,score:0});
            wearer.annexed=c; c.hexer=undefined; p.hexes--;
            log(p.id+' takes control of '+wearer.card.name+' with '+c.name+'.');
          }
          if(c.prog.curseTap) wearer.tapped=true;
          const b=c.prog.become;
          if(b) {
            const was=wearer.card.front??wearer.card;
            wearer.card={...creatureToken(b.type,b.p??was.p,b.text),t:b.t??was.t,...(b.prog?{prog:b.prog,colors:b.prog.mana?.colors??0}:{}),name:was.name,cost:was.cost,legendary:was.legendary,cmd:was.cmd,front:was,masked:c};
          }
          p.stats.auras++;
          log(p.id+' puts '+c.name+' on '+q.id+'’s '+wearer.card.name+'.');
          constellation(p,c);
          casualties();
          came(p,c);
          return true;
        }
        if(wearer && p.board.includes(wearer)) {
          attachAura(p,wearer,c);
          came(p,c);
          log(p.id+' enchants '+wearer.card.name+' with '+c.name+'.');
          findAura(p,c);
          return true;
        }
        leave(p,c);
        break;
      case 'equipment': placeGear(p,c); came(p,c); break;
      case 'ring': case 'rock':
        source(p,c,rivals(p).length);
        if(c.name===chalice) {
          const rock=p.sources.find(s=>s.card===c);
          if(rock) {
            rock.amount=choice.kicks*counterFactor(p);
            note=' · '+rock.amount+' charge counters';
          }
        }
        break;
      case 'seaGate':
        noHandLimit.add(p);
        draw(p,p.hand.length+1);
        break;
      case 'emeria':
        createBodies(p,2,{...creatureToken('Angel Warrior',4,'flying'),white:true,printedColors:1});
        for(const u of p.board) if(!is(p,u,'Angel')) u.angelShield=true;
        break;
      case 'vision': {
        const seen=p.library.splice(0,6);
        const pick=seen.filter(x=>x.spell).sort((a,b)=>b.cost-a.cost)[0];
        if(pick) {
          p.hand.push(pick);
          seen.splice(seen.indexOf(pick),1);
          note=' · reveals '+pick.name;
        }
        p.library.push(...shuffle(seen,p.rnd));
        break;
      }
      case 'awakening': {
        const spare=p.hand.filter(x=>x.kind==='idle' || (x.kind==='land' && p.lands>=3) || x.cost>p.lands+3);
        p.hand=p.hand.filter(x=>!spare.includes(x));
        p.library.push(...spare);
        draw(p,spare.length+1);
        note=' · puts '+spare.length+' on the bottom';
        break;
      }
      case 'consumption':
        for(const q of rivals(p)) drain(q,4,c.name);
        gainLife(p,4);
        break;
      case 'rakdos': {
        const {rakdosMode,charmArtifact,buried}=choice;
        if(rakdosMode==='artifact' && charmArtifact) interact(p,{...c,kind:'shatter'},charmArtifact);
        if(rakdosMode==='grave' && buried && !defendPlayer(buried,p,c)) note=' · exiles '+clearGrave(buried)+' cards from '+buried.id+'’s graveyard';
        if(rakdosMode==='damage') {
          const hits=alive().filter(q=>!protectedPlayers.has(q)).map(q=>({q,
            poison:q.board.filter(u=>has(u,'infect')).length,
            damage:q.board.filter(u=>!has(u,'infect')).length,
            gain:q.board.filter(u=>has(u,'lifelink') || u.linked).length}));
          for(const {q,poison,damage} of hits) {
            addPoison(q,q,poison);
            if(!steady(q)) q.life-=damage;
          }
          for(const {q,gain} of hits) if(gain) gainLife(q,gain);
          for(const {q} of hits) if(q.life<=0) lose(q,c.name);
          checkPoison();
          note=' · each creature deals 1 damage to its controller';
        }
        break;
      }
      case 'enchantment': enchant(p,c); break;
      case 'rich': treasure(p,1,c.name); break;
      case 'ritual': {
        const mana=ritual(p,c);
        if(mana.amount) p.floating.push({...mana,spent:false});
        note=' · adds '+mana.amount+(mana.colors===4?' black':' red')+' mana';
        break;
      }
      case 'typedRamp':
        note=' · '+findBasics(p,c.name==='Skyshroud Claim'?2:1,false,c.name==='Farseek'?15:16,c.name==='Farseek');
        break;
      case 'ramp': note=' · '+findBasics(p,c.name==='Rampant Growth' || c.entry==='roots'?1:2,c.name!=='Explosive Vegetation'); break;
      case 'anthem': p.enchantments.push(c); p.anthem++; constellation(p,c); break;
      case 'revelation': {
        const n=p.board.length;
        draw(p,n);
        const gain=4*p.board.filter(u=>power(p,u)>=4).length;
        if(!p.out) gainLife(p,gain);
        note=' · draws '+n+' and gains '+gain+' life';
        break;
      }
      case 'boost':
        if(c.name===stampede) {
          teamBoost(p,Math.max(0,...p.board.map(u=>power(p,u))),c.name);
          break;
        }
        for(const u of p.board) {
          u.boost+=c.name==='Overrun'?3:2;
          u.defense+=c.name==='Overrun'?3:c.name===makindi?2:c.name==='Inspired Charge'?1:0;
          if(c.name==='Overrun') u.trample=true;
        }
        break;
      case 'brainstorm': case 'looting': case 'frantic': {
        const putBack=c.kind==='brainstorm';
        draw(p,putBack?3:2);
        if(p.out) break;
        const moved=selectCards(p,putBack);
        note=putBack?' · draws three and puts two back on top':
          ' · draws two and discards '+moved.map(x=>x.name).join(' and ');
        if(c.kind==='frantic') {
          note+=' · '+untapLands(p,3);
        }
        break;
      }
      case 'wheel': case 'windfall': note=wheel(c); break;
      case 'ponder': case 'preordain': case 'cantrip': {
        const action=c.kind==='ponder'?'ponder':c.name==='Consider'?'surveil':'scry';
        const n=action==='ponder'?3:c.kind==='preordain'?2:1;
        const {moved,mix}=arrangeTop(p,action,n,!!count(p,maniac));
        note=action==='ponder'?(mix?' · shuffles':' · orders the top cards'):
          ' · '+moved+(action==='surveil'?' to graveyard':' to bottom');
        draw(p,1);
        break;
      }
      case 'explore':
        p.extraPlays++;
        draw(p,1);
        break;
      case 'spiral':
        draw(p,1);
        if(!p.out) playLand(p,true);
        break;
      case 'deal': {
        const opponents=all.slice(active).concat(all.slice(0,active)).filter(q=>q!==p && !q.out);
        const n=drawTogether(opponents,1,false,p);
        note=' · draws '+n+' for opponents who drew';
        break;
      }
      case 'melody': {
        const {type,n}=melody(p);
        draw(p,n);
        note=' · chooses '+type+' and draws '+n;
        break;
      }
      case 'gambit':
        draw(p,2);
        if(!p.out) proliferate(p,c.name);
        break;
      case 'draw2': case 'draw3': case 'blood':
        if(c.entry==='bones') {
          const {moved}=arrangeTop(p,'scry',2);
          log(p.id+' scries 2 with Read the Bones and puts '+moved+' on the bottom.');
        }
        draw(p,c.kind==='draw3'?3:2);
        if(c.kind==='blood') p.life-=2;
        break;
      case 'escape':
        if(blinked && p.board.includes(blinked)) {
          blinkOut(p,[blinked],c.name);
          note=' on '+blinked.card.name;
          if(c.name===rebound && fromHand) {
            rebounds.set(p,[...(rebounds.get(p)??[]),c]);
            leave(p,c,'exile');
            log(p.id+' casts '+c.name+note+' · rebound pending.');
            return true;
          }
        }
        break;
      case 'guard':
        if(c.name===formation) {
          for(const u of p.board) {
            u.protected=u.vigilant=true;
            grow(p,u);
          }
          note=' · addendum gives counters and vigilance';
          break;
        }
        if(c.name===temple) {
          if(playerTarget && !playerTarget.out && !defendPlayer(playerTarget,p,c)) {
            drawTogether([p,playerTarget],2);
            note=' · Strike a Deal with '+playerTarget.id;
          }
          break;
        }
        if(c.name!==charm) break;
        if(charmTarget) {
          const {q,w}=charmTarget;
          const ref={q,card:w.card,name:w.card.name,score:w.loyalty};
          guardPermanent(p,ref,false);
          if(!q.out && !hiddenPermanent(ref)) {
            w.loyalty=Math.max(0,w.loyalty-4);
            if(!w.loyalty) removeWalker(q,w);
            note=' · 4 damage to '+w.card.name;
          }
          break;
        }
        // Fall through for damage to a player.
      case 'burn': {
        const n=c.name===charm?4:c.name==='Shock'?2:3;
        let q=playerTarget;
        if(!q || q.out) break;
        const swat=redirection(q);
        if(swat && !protectedPlayers.has(p) && !playerHex.has(p) && react(q,swat,p)) {
          log(q.id+' redirects '+c.name+' to '+p.id+'.');
          if(swat.prog?.after2) text.run(q,swat.prog.after2,{card:swat,piece:c});
          q=p;
        }
        if(q.out || protectedPlayers.has(q) || defendPlayer(q,p,c)) break;
        if(q!==p && n>=q.life) evade(q,p,[],false,[],false,true);
        if(protectedPlayers.has(q)) break;
        note=' · '+n+' damage to '+q.id;
        scorch(p,q,n,c.name,c); break;
      }
      case 'deluge':
        for(const q of rivals(p)) {
          const atRisk=q.board.filter(u=>tough(q,u)<=choice.x || (!has(u,'indestructible') && tough(q,u)<=choice.x+u.damage));
          if(atRisk.length) evade(q,p,atRisk,true);
        }
        for(const q of alive()) for(const u of q.board) {
          u.boost-=choice.x;
          u.defense-=choice.x;
        }
        casualties();
        note=' · −'+choice.x+'/−'+choice.x;
        break;
      case 'call': inspiringCall(p); break;
      case 'wildspeaker':
        if(choice.pump) {
          for(const u of p.board) if(!is(p,u,'Human')) { u.boost+=3; u.defense+=3; }
        } else draw(p,wildPower(p));
        break;
      case 'sweep': if(choice.sweep) resolveSweep(p,c,choice.sweep); break;
      case 'ultimatum': ruinousUltimatum(p,c); break;
      case 'chain': case 'act': case 'wipe': case 'damn': {
        if(c.kind==='damn' && !choice.mode?.overload) {
          if(choice.mode?.single) interact(p,c,choice.mode.single);
          break;
        }
        if(c.kind==='damn') note=' with overload';
        const type=c.entry==='dominance'?sparedType(p):undefined;
        if(type) note=' · spares '+type;
        const amount=()=>c.kind==='chain'?alive().reduce((n,q)=>n+q.board.length,0):c.kind==='act'?13:0;
        const atRisk=(q:Player)=>q.board.filter(u=>!has(u,'indestructible') && !(type && is(q,u,type)) &&
          (!amount() || (!protectedFrom(u,c) && tough(q,u)<=u.damage+amount())));
        saveTeam(p,atRisk(p));
        for(const q of rivals(p)) {
          const threats=atRisk(q)
            .map(unit=>({q,unit,card:unit.card,name:unit.card.name,score:power(q,unit)+Number(unit.card.cmd)*5}));
          defendSweep(p,q,c,threats);
        }
        if(p.out || alive().length<2) break;
        if(c.kind==='act' || c.kind==='chain') {
          const n=amount();
          for(const q of alive()) for(const u of q.board) if(!protectedFrom(u,c)) u.damage+=n;
          if(c.kind==='chain') note=' · '+n+' damage to each creature';
          casualties();
          break;
        }
        const fallen=destroyed(alive().flatMap(p=>atRisk(p).map(u=>({p,u}))));
        if(c.entry==='fumigate') {
          const resolve=fallen.length?deaths(fallen):undefined;
          gainLife(p,fallen.length);
          note=' · '+fallen.length+(fallen.length===1?' creature':' creatures')+' destroyed';
          casualties();
          resolve?.();
        } else casualties(fallen);
        break;
      }
      case 'exile': case 'duel': case 'destroy': case 'path': case 'bounce':
        if(walker && !walker.q.out) {
          note=' on '+walker.w.card.name;
          const ref={q:walker.q,card:walker.w.card,name:walker.w.card.name,score:0};
          guardPermanent(p,ref,true);
          if(hiddenPermanent(ref)) break;
          if(!indestructible(ref)) removeWalker(walker.q,walker.w);
          compensate(walker.q,c);
        } else if(victim && !victim.q.out) {
          const t=redirect(p,c,{q:victim.q,unit:victim.u,card:victim.u.card,name:victim.u.card.name,score:victim.score});
          note=' on '+t.q.id+'’s '+t.name;
          if(t.unit) removeTarget(p,c,t.q,t.unit);
        } else if(alternate && !alternate.q.out) {
          note=' on '+alternate.name;
          guardPermanent(p,alternate,true);
          if(hiddenPermanent(alternate)) break;
          if(!indestructible(alternate)) alternate.take?.('graveyard');
          compensate(alternate.q,c);
          casualties();
        }
        break;
    }
    if(c.spell) leave(p,c,flashback || vanishing.delete(c)?'exile':choice.extras.some(x=>x.a.buy) || (doubled?.back && !fromGrave)?'hand':c.prog?.after ?? 'graveyard');
    if(c.prog?.after==='library') p.library=shuffle(p.library,p.rnd);
    log(p.id+(fromGrave?' resolves ':' casts ')+c.name+note+'.');
    if(c.legendary && p.board.some(u=>second(p,u))) casualties();
    return true;
  }
  /** Spells something on the table forbids. */
  function forbidden(p:Player,c:Piece,offered=false) {
    if(text.endless(p,c) || (p.watching && text.barred(p,c))) return true;
    if(p.scripted && c.kind==='body' && ruled(p,'noBodies')) return true;
    if(p.scripted && p.hand.includes(c) && ruled(p,'frenzy')) return true;
    if(all.some(q=>!q.out && q.scripted && ruled(q,'nevermore') && standing(q).some(({card})=>hushedNames.get(card)===c.name && (card.prog?.statics ?? NONE).some(s=>s.rule==='nevermore')))) return true;
    // Better kept for a surprise: these come down face down.
    if(p.watching && !offered && c.kind==='body' && c.prog?.unveil && p.hand.includes(c) && p.lands<9 && c.prog.ways?.some(w=>w.k==='morph')) return true;
    if(p.graveyard.includes(c) && all.some(q=>!q.out && (ruled(q,'graveLock') || ruled(q,'cage') || (ruled(q,'graveblank' as never) && (c.prog?.flashback || c.prog?.recast || c.prog?.ways?.some(w=>['escape','jump','retrace','harmonize','mayhem'].includes(w.k))))))) return true;
    if(untimely(p,c) || (p.watching && !offered && text.premature(p,c))) return true;
    if(p.scripted && c.kind!=='body' && (p.graveyard.includes(c) || p.exile.includes(c)) && all.some(q=>!q.out && ruled(q,'jailer'))) return true;
    if(p.scripted && p.did.attacked && rivals(p).some(q=>ruled(q,'arbiter'))) return true;
    if(p.scripted && ((ruled(p,'mySpell') && p.spellsThisTurn>0) || gagged(p,c))) return true;
    if(c.cost%2===0 && rivals(p).some(q=>ruled(q,'noEven'))) return true;
    if(c.prog?.castWhen && !offered && (c.prog.castWhen==='attacked' || !holds(p,c.prog.castWhen,c))) return true;
    if(c.prog?.extraGrave && p.graveyard.filter(x=>x!==c && suits(c.prog!.extraGrave!.filter,x,p,c)).length<c.prog.extraGrave.n) return true;
    if(c.prog && c.kind!=='text' && ((c.prog.extraSac && !text.fuel(p,{needs:[],mana:0,sac:c.prog.extraSac,sacN:1},{card:c}).some(r=>!r.unit || r.unit.token || r.score<c.cost)) || (c.prog.extraDiscard && p.hand.length<=c.prog.extraDiscard))) return true;
    if(p.scripted && rivals(p).some(q=>ruled(q,'wardBones') && ((c.kind==='body' && p.board.length>q.board.length) || (!!c.artifact && artifactCount(p)>artifactCount(q)) || (!!c.enchantment && p.enchantments.length>q.enchantments.length)))) return true;
    if(p.scripted && !c.subtypes.includes('Phyrexian') && all.some(q=>!q.out && ruled(q,'censorSpell')) && p.did.casts.some(x=>!x.subtypes.includes('Phyrexian'))) return true;
    if(p.cap2 && p.cap2.turn===all[active].stats.turns*8+active && p.spellsThisTurn>=p.cap2.n) return true;
    return all.some(q=>!q.out && ((ruled(q,'oneSpell') && p.spellsThisTurn>0) || (q!==p && p.scripted && p.spellsThisTurn>0 && ruled(q,'exhaustedCurse')>0 && q.enchantments.some(c=>c.prog?.statics.some(s=>s.rule==='exhaustedCurse') && (prey.get(c)??rivals(q)[0])===p)) || (p.did.others && !c.artifact && ruled(q,'oneOther')) || (ruled(q,'oneNoncreature') && c.kind!=='body' && p.noncreatureCast) || (q!==p && ruled(q,'handOnly') && !p.hand.includes(c)) || (c.kind!=='body' && c.kind!=='land' && (c.cost>=4 || !!c.prog?.x) && ruled(q,'smallOnly'))));
  }
  const arbiter='Silent Arbiter';
  const ravens='Revenge of Ravens';
  function attackTax(q:Player,walker:boolean) {
    const charges:string[]=[];
    let price=0;
    function add(name:string,n:number) {
      if(n>0) { charges.push(name); price+=n; }
    }
    add('Baird, Steward of Argive',count(q,'Baird, Steward of Argive'));
    if(q.scripted) for(const {card} of standing(q)) for(const s of (card.prog?.statics ?? NONE)) if(s.toll && (walker?s.toll.walkers:!s.toll.only) && holds(q,s.cond,card)) add(card.name,fixed(q,s.toll.n,card));
    if(controls(q,'Sphere of Safety')) {
      const enchantments=q.enchantments.length+q.artifacts.filter(c=>c.enchantment).length+auraCount(q)+q.board.filter(u=>u.card.enchantment).length;
      add('Sphere of Safety',copies(q,'Sphere of Safety')*enchantments);
    }
    if(!walker) {
      for(const name of ['Propaganda','Ghostly Prison']) add(name,2*copies(q,name));
      add('Windborn Muse',2*count(q,'Windborn Muse'));
      if(controls(q,'Collective Restraint')) {
        const types=q.lands?q.types|landTypes(q):0;
        add('Collective Restraint',copies(q,'Collective Restraint')*[1,2,4,8,16].filter(bit=>bit&types).length);
      }
    }
    return {price,charges};
  }
  /** How many creatures may attack this player, or block, in one combat. */
  const crowdCap=(q:Player)=>Math.min(Infinity,...alive().flatMap(o=>o.scripted?standing(o).flatMap(({card})=>(card.prog?.statics ?? NONE).flatMap(s=>s.attackCap && (s.capAll || o===q) && holds(o,s.cond,card)?[s.attackCap]:[])):[]));
  const wallCap=()=>Math.min(Infinity,...alive().flatMap(o=>count(o,arbiter)>0?[1]:o.scripted?standing(o).flatMap(({card})=>(card.prog?.statics ?? NONE).flatMap(s=>s.blockCap && holds(o,s.cond,card)?[s.blockCap]:[])):[]));
  function attackPlan(p:Player,q:Player,units:Unit[],walker?:Walker,forced=false) {
    const {price,charges}=attackTax(q,!!walker);
    // Some ask for mana by the counter.
    const levy=q.scripted?standing(q).filter(({card})=>(card.prog?.statics ?? NONE).some(s=>s.rule==='counterToll')).length:0;
    if(levy && units.some(u=>u.plus>0)) charges.push(standing(q).find(({card})=>(card.prog?.statics ?? NONE).some(s=>s.rule==='counterToll'))!.card.name);
    const due=(n:number)=>n*price+(levy?levy*units.slice(0,n).reduce((k,u)=>k+Math.max(0,u.plus),0):0);
    const capped=!walker && q.artifacts.some(c=>c.name==='Crawlspace');
    const triggers=q.enchantments.filter(c=>c.name===ravens || c.name==='Blood Reckoning' ||
      (!walker && c.name==='Hissing Miasma'));
    const loss=triggers.length+triggers.filter(c=>c.name===ravens).length*(count(q,vito)+copies(q,bond));
    const limit=Math.min(capped?2:Infinity,crowdCap(q),units.length,loss && !(forced && !price)?Math.floor((p.life-1)/loss):Infinity);
    const sources=price || levy?available(p):[];
    function afford(n:number) {
      if(!due(n)) return {pool:[],plan:undefined};
      // A creature held back can pay, but tapping an attacker for mana would invalidate the declaration.
      const attacking=new Set(units.slice(0,n));
      const pool=sources.filter(s=>!s.unit || !attacking.has(s.unit));
      const plan=payment(pool,[],due(n));
      if(plan && (plan.life??0)+n*loss<p.life) return {pool,plan};
    }
    let n=limit, paid=afford(n);
    if(!paid) {
      let lo=0, hi=limit;
      while(hi-lo>1) {
        const mid=Math.floor((hi+lo)/2);
        if(afford(mid)) lo=mid;
        else hi=mid;
      }
      n=lo;
      paid=afford(n)!;
    }
    return {q,walker,attack:units.slice(0,n),capped,price,charges,triggers,loss,...paid};
  }
  /** How much of a problem a creature is: what it hits for, how hard it is to stop, and what else it does. */
  const threat=(q:Player,u:Unit)=>{ const v=menaceOf(q,u), aid=q.board.find(b=>(b.card.name===mother || b.card.name==='Giver of Runes') && ready(q,b) && !b.tapped); return !aid?v:aid===u?v+3:v*0.55; };
  const menaceOf=(q:Player,u:Unit)=>{
    let v=menace0(q,u); const said=u.card.said ?? '';
    // Something that keeps coming back is hardly worth a card.
    if(!u.token && (/return (?:~|this card|this creature|it) from (?:your|the) graveyard|\b(?:undying|persist)\b/i.test(said) || said.includes('return '+u.card.name.split(',')[0]+' from your graveyard'))) v*=0.45;
    if(u.card.cmd) { const most=Math.max(0,...all.filter(x=>!x.out).map(x=>x.taken.get(u.card) ?? 0)); v+=most>=11?4:most>=5?1.5:0; }
    v+=Math.min(4,u.equipment.concat(u.auras).filter(c=>c.prog?.triggers.some(t=>t.on==='wearerHits' || t.on==='wearerAttacks')).length*2);
    const foes=all.filter(x=>!x.out && x!==all[active]); if(foes.length>1 && q!==all[active]) v*=0.75+0.5*standingOf(q)/Math.max(1,...foes.map(standingOf));
    return v;
  };
  const menace0=(q:Player,u:Unit)=>{
    const n=Math.max(0,power(q,u)), prog=u.card.prog, often=prog?prog.triggers.filter(t=>!(t.self && (t.on==='enters' || t.on==='dies' || t.on==='cast'))).length+prog.actives.length:0;
    return n*(has(u,'double strike')?1.8:1)+(has(u,'flying') || has(u,'unblockable') || has(u,'trample')?n*0.25:0)+(u.card.cmd?4:1)+Math.min(3,often*1.2)+(prog?.statics.some(s=>!s.self)?1.5:0)+(u.card.colors?1:0);
  };
  /** What losing it would cost, roughly. */
  const bodyValue=(p:Player,u:Unit)=>power(p,u)+tough(p,u)/2+(u.token?0:u.card.cost/2+1)+(u.card.cmd?4:0)+(u.card.colors && p.lands<6?2:0);
  /** Evasion and limits on blocking that a card's text gives. */
  const evades=(p:Player,q:Player,u:Unit,b:Unit)=>!!(p.scripted || u.card.prog || b.card.prog) && (!!u.card.prog?.statics.some(s=>s.rule==='kraken') && power(q,b)<p.sources.filter(s=>s.card.kind==='land' && s.card.subtypes.includes('Island')).length || unblockableBy(p,u,q,b) || has(u,'horsemanship') && !has(b,'horsemanship') || (has(b,'sky guard') && !has(u,'flying')) || (has(u,'overawe') && power(q,b)<power(p,u)) ||
    (has(u,'aloft') && !has(b,'flying') && !has(b,'reach')) || (has(u,'alone aloft') && !has(b,'flying')) ||
    [1,2,3,4,5].some(n=>(has(u,'dodge '+n) && power(q,b)>=n) || (has(b,'timid '+n) && power(p,u)>=n)) || [1,2,4,8,16].some(c=>has(u,'shun '+c) && !!((b.card.printedColors??0)&c)));
  const canBlock=(p:Player,q:Player,u:Unit,b:Unit)=>!evades(p,q,u,b) && !u.gained?.includes('past '+q.id) && !b.tapped && !has(b,"can't block") && !has(u,'unblockable') && !has(u,'protection from creatures') && (!has(u,'flying') || has(b,'flying') || has(b,'reach')) &&
    (!has(u,'fear') || !!b.card.artifact || b.card.black) && has(u,'shadow')===has(b,'shadow') && !protectedFrom(u,b.card);
  const slain=(p:Player,u:Unit,q:Player,b:Unit)=>!has(u,'indestructible') && !has(u,'protection from creatures') && !protectedFrom(u,b.card) && power(q,b)>0 && (venom(q,b) || power(q,b)*(has(b,'double strike')?2:1)>=tough(p,u)-u.damage);
  /** Who to send. Creatures nothing can stop always go. The rest go when there are enough of them that what gets through is worth what's lost. */
  /** Something this player has keeps the creature from attacking them. */
  const nearest=(p:Player)=>{ for(let i=1;i<all.length;i++) { const q=all[(p.index+i)%all.length]; if(!q.out) return q; } return p; };
  const enemyOf=()=>all.some(x=>!x.out && x.scripted && ruled(x,'publicEnemy'))?all.flatMap(x=>x.board).find(v=>v.auras.some(c=>c.name==='Public Enemy' && !c.proxy))?.controller:undefined;
  const keptOff=(p:Player,q:Player,u:Unit)=>u.sworn===q || (()=>{ const e=enemyOf(); return !!e && e!==p && e!==q; })() || eonGuard.get(q)===p || (p.spellsThisTurn>0 && all.some(x=>x!==p && !x.out && x.scripted && ruled(x,'arbiter'))) || (all.some(x=>!x.out && x.scripted && ruled(x,'pramikon')) && nearest(p)!==q) || (!!u.card.prog?.statics.some(s=>s.keys?.includes('loyal')) && (owners.get(u.card.front??u.card)??u.controller)===q) || standing(q).some(({card})=>(card.prog?.statics ?? NONE).some(s=>s.keepOff && holds(q,s.cond,card) && fits(s.keepOff,u.card,p) && (s.keepOff.dressed!=='aura' || u.auras.length>0) &&
    (!s.keepOff.has || has(u,s.keepOff.has)) && (!s.keepOff.lacks || !has(u,s.keepOff.lacks)) && (s.keepOff.minPow===undefined || power(p,u)>=s.keepOff.minPow) && (s.keepOff.maxPow===undefined || power(p,u)<=s.keepOff.maxPow)));
  /** How many creatures it takes to block this one. */
  const need=(u:Unit)=>u.card.prog && has(u,'mobbed')?Math.max(1,...rivals(u.controller!).map(q=>q.board.length)):u.card.prog && has(u,'crowded')?3:has(u,'menace')?2:1;
  function sendable(p:Player,q:Player,units:Unit[]) {
    const hits=(u:Unit)=>might(p,u)*(has(u,'double strike')?2:1);
    if(bold || round>25 || units.reduce((n,u)=>n+hits(u),0)>=q.life+q.board.filter(b=>!b.tapped).length*4) return units;
    const eaters=new Set<Unit>();
    const risky=units.filter(u=>{
      const walls=q.board.filter(b=>canBlock(p,q,u,b));
      if(!walls.length || walls.length<need(u)) return false;
      const bad=walls.filter(b=>slain(p,u,q,b) && (!slain(q,b,p,u) || bodyValue(q,b)+1<bodyValue(p,u)));
      for(const b of bad) eaters.add(b);
      return bad.length>0;
    });
    if(!risky.length) return units;
    const lost=risky.map(u=>bodyValue(p,u)).sort((x,y)=>y-x).slice(0,eaters.size).reduce((n,x)=>n+x,0);
    const landed=risky.map(hits).sort((x,y)=>y-x).slice(eaters.size).reduce((n,x)=>n+x,0);
    return landed*(1+round/8)>=lost?units:units.filter(u=>!risky.includes(u));
  }
  /** What it would hit for: its toughness, where something says so. */
  const might=(p:Player,u:Unit)=>!p.scripted?power(p,u):ruled(p,'butts') || has(u,'butts') || all.some(o=>!o.out && ruled(o,'buttsAll'))?Math.max(0,tough(p,u)):ruled(p,'buttsBig') || has(u,'big butts')?Math.max(power(p,u),tough(p,u)):power(p,u);
  /** Evasion read from a card's text. */
  const seas=()=>all.some(q=>q.scripted && !q.out && ruled(q,'seas')>0);
  const dry=()=>all.some(q=>q.scripted && !q.out && ruled(q,'dryFeet')>0);
  const walks=(q:Player,u:Unit)=>(has(u,'nonbasic landwalk') && q.sources.some(s=>s.card.kind==='land' && !s.card.basic)) || (has(u,'legendary landwalk') && q.sources.some(s=>s.card.kind==='land' && s.card.legendary)) || (has(u,'snow landwalk') && q.sources.some(s=>s.card.kind==='land' && s.card.snow)) || ([['plainswalk',1],['swampwalk',4],['mountainwalk',8],['forestwalk',16]] as const).some(([k,bit])=>has(u,k) && !((bit===1 || bit===16) && dry()) && !(bit===4 && all.some(x=>x.scripted && !x.out && ruled(x,'drySwamp'))) && !!q.lands && !!((q.types|landTypes(q))&bit));
  const meets=(p:Player,q:Player,u:Unit,b:Unit)=>!walks(q,u) && (!has(u,'skulk') || power(q,b)<=power(p,u)) && (!has(u,'intimidate') || !!b.card.artifact || !!((b.card.printedColors??0)&(u.card.printedColors??0)&31)) &&
    [1,2,3,4].every(n=>!has(u,'daunt '+n) || power(q,b)>n);
  /** Nothing this player has can block it at all. */
  const slick=(p:Player,q:Player,u:Unit)=>has(u,'unblockable') || has(u,'protection from creatures') || (has(u,'islandwalk') && !dry() && !!((q.types&2) || seas() || (q.lands && count(q,dryad)))) ||
    u.equipment.some(c=>c.entry==='trailBoots') && q.sources.some(s=>s.card.kind==='land' && !s.card.basic) || (has(u,'menace') && has(u,'single blocker'));
  /** The creatures on both sides, measured for tactics.ts. */
  function measure(p:Player,q:Player,units:Unit[],walls:Unit[],aside=false,legal=canBlock as (p:Player,q:Player,u:Unit,b:Unit)=>boolean,seen=false):Clash {
    // With only one opponent, trades and a little risk favor whoever keeps attacking.
    const duel=!seen && !p.plain && alive().length<3;
    const quick=(u:Unit)=>has(u,'first strike') || has(u,'double strike'), solid=(u:Unit)=>has(u,'indestructible');
    const attackers=units.map((u):Attacker=>{
      const hit=Math.max(0,power(p,u))*(has(u,'double strike')?2:1), prog=u.card.prog;
      const prize=(prog?.triggers.some(t=>t.self && t.on==='hits')?2.5:0)+(u.equipment.concat(u.auras).some(c=>c.prog?.triggers.some(t=>t.on==='wearerHits'))?2.5:0)+(p.bearer===u && p.ring>3?3:0);
      return {hit,value:bodyValue(p,u)*(duel?0.6:1),tough:solid(u)?Infinity:tough(p,u)-u.damage,trample:has(u,'trample'),lone:has(u,'single blocker'),need:need(u),stays:has(u,'vigilance'),prize,
        dooms:!aside && ((u.card.cmd && (q.taken.get(u.card)??0)+hit>=21) || q.poison+(has(u,'infect')?hit:toxicValue(u.card))>=poisonLimit)};
    });
    return {attackers,defenders:walls.map(b=>({value:bodyValue(q,b)*(duel?1.4:1),tough:tough(q,b)-b.damage,strikes:venom(q,b)?Infinity:Math.max(0,power(q,b))*(has(b,'double strike')?2:1)})),
      can:units.map(u=>walls.map(b=>legal(p,q,u,b))),
      fells:units.map(u=>walls.map(b=>slain(q,b,p,u) && !(quick(b) && !quick(u) && slain(p,u,q,b)))),stops:units.map(u=>walls.map(b=>slain(p,u,q,b) && !(quick(u) && !quick(b) && slain(q,b,p,u)))),
      life:q.life,aside};
  }
  /** How well somebody is doing: creatures, planeswalkers, and whatever else keeps giving them something. */
  const standingOf=(q:Player)=>strength(q)+q.walkers.reduce((n,w)=>n+(w.siege===undefined?3+w.loyalty*0.6:0),0)+q.enchantments.length*1.5+Math.max(0,q.hand.length-3)*0.5+q.life*0.1;
  /** The attack on this player that's worth the most, everything considered. */
  function scheme(p:Player,q:Player,units:Unit[]):{sent:Unit[];v:number} {
    const least=Math.max(0,...p.board.filter(u=>u.card.entry==='lambholt').map(u=>power(p,u))), walls=q.board.filter(b=>!b.tapped && !has(b,"can't block") && b.card.entry!=='outcast' && (!least || power(q,b)>=least)), c=measure(p,q,units,walls,false,(p,q,u,b)=>!slick(p,q,u) && canBlock(p,q,u,b) && meets(p,q,u,b)), foes=rivals(p), must=units.flatMap((u,i)=>u.goaded || (p.scripted && has(u,'must attack'))?[i]:[]);
    const spare=p.board.filter(u=>!units.includes(u) && !u.tapped && !has(u,"can't block")), airy=(q:Player,u:Unit)=>has(u,'flying') || has(u,'unblockable');
    const packs=foes.map(e=>({e,hits:e.board.filter(u=>!has(u,'defender') && !has(u,"can't attack")).map(u=>({u,n:Math.max(0,power(e,u))*(has(u,'double strike')?2:1),air:airy(e,u)})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n)}));
    const guards=(u:Unit)=>has(u,'flying') || has(u,'reach');
    const backlash=(home:Set<number>,_dead:Set<number>,felled:Set<number>)=>{
      const mine=spare.concat([...home].map(i=>units[i]).filter(u=>!has(u,"can't block"))); let worst=0, sum=0;
      for(const {e,hits} of packs) {
        let high=mine.filter(guards).length, low=mine.length-high, n=0;
        for(const h of hits) { if(e===q && felled.size) { const j=walls.indexOf(h.u); if(j>=0 && felled.has(j)) continue; } if(h.air) { if(high>0) { high--; continue; } } else if(low>0) { low--; continue; } else if(high>0) { high--; continue; } n+=h.n; }
        worst=Math.max(worst,n); sum+=n;
      }
      // At a full table more than one of them may come before the next turn.
      return worst+(sum-worst)*0.4;
    };
    const lead=foes.length>1?0.6+0.8*standingOf(q)/Math.max(1,...foes.map(standingOf)):1;
    // With several opponents, a creature sent away leaves a door open to all of them, and whoever is ahead is everybody's target.
    const crowd=foes.length>1, fear=crowd?1.6*Math.min(1.8,Math.max(0.7,standingOf(p)/Math.max(1,foes.reduce((n,x)=>n+standingOf(x),0)/foes.length))):1;
    const best=plan(c,{worth:(crowd?0.35:0.55)*lead,backlash,mine:p.life,fear},must);
    return {sent:best.sent.sort((a,b)=>a-b).map(i=>units[i]),v:best.v-weigh(c,[],{worth:0,backlash,mine:p.life,fear})};
  }
  function beginCombat(p:Player) {
    if(p.watching) { text.newWave(); text.fire('combat',{p}); if(p.out || alive().length<2) return false; }
    if(p.board.some(u=>u.card.cmd)) for(const u of p.board.slice()) if(u.card.entry==='loyal')
      for(let i=repeats(p,u.card);i>0;i--) thopter(p,u.card.name,true);
    for(const u of p.board) if(u.card.entry==='overseer' && ready(p,u)) {
      u.tapped=true;
      for(const ally of p.board) if(ally.card.artifact) grow(p,ally);
      log(p.id+' taps Steel Overseer to grow artifact creatures.');
    }
    for(const item of p.artifacts) if(item.name===ozolith && item.stored) {
      const {plus,durable}=item.stored;
      if(!plus && !durable) continue;
      const options=plus<0?rivals(p):[p];
      const targets=options.flatMap(q=>q.board.filter(u=>!has(u,'shroud') && (p===q || !has(u,'hexproof')))
        .map(u=>({q,u,score:power(q,u)+Number(u.card.cmd)*10+Number(ready(q,u))*8+
          Number(has(u,'flying') || has(u,'trample'))*4})));
      const pick=targets.sort((a,b)=>b.score-a.score)[0];
      if(!pick) continue;
      const {q,u}=pick;
      item.stored={plus:0,durable:false};
      u.plus+=plus>0?growthAmount(q)+(plus-1)*growthFactor(q):plus*counterFactor(q);
      u.durable ||= durable;
      log(ozolith+' moves its counters to '+u.card.name+'.');
      casualties();
    }
    for(const u of p.board.slice()) for(const item of u.equipment) if(item.name===helm) {
      const start=p.board.length;
      createBodies(p,1,{...u.card,front:undefined,cmd:false,legendary:false});
      const copies=p.board.slice(start);
      for(const copy of copies) {
        copy.riotHaste=true;
        if(!p.out && !overflow) onEntry(p,copy.card);
      }
      log(helm+' creates '+copies.length+' nonlegendary copies of '+u.card.name+' with haste.');
    }
    for(const owner of alive()) {
      for(let i=0;i<copies(owner,unnatural) && owner.board.length;i++) {
        for(const u of owner.board) {
          const amount=power(owner,u), health=tough(owner,u);
          u.boost+=amount;
          u.defense+=health;
        }
        log(owner.id+' doubles power and toughness with '+unnatural+'.');
      }
    }
    // The pilot already attacks with ordinary threats. Spend mana only to
    // pull in creatures it would normally hold back, or force a risky attack.
    const held=p.board.some(u=>ready(p,u) && !has(u,'defender') &&
      (!power(p,u) || u.card.name==='Persistent Petitioners'));
    for(const owner of rivals(p)) {
      if(abilityLimit(owner)!=='none') continue;
      const item=owner.artifacts.find(c=>c.name===bident && !tappedArtifacts.has(c));
      if(!item || !p.board.some(u=>ready(p,u) && !has(u,'defender')) || (!held && !owner.enchantments.some(c=>[ravens,'Blood Reckoning','Hissing Miasma'].includes(c.name)))) continue;
      const pool=available(owner), plan=payment(pool,[2],2);
      if(!plan) continue;
      spend(owner,pool,plan);
      tappedArtifacts.add(item);
      log(owner.id+' activates '+bident+' · '+p.id+' must attack if able.');
      return true;
    }
    return false;
  }
  function attackEffects(p:Player,q:Player,attack:Unit[],walker?:Walker) {
    for(const u of attack) if(u.card.name===goldspan && !u.card.proxy) treasure(p,repeats(p,u.card),goldspan+' (attack)');
    // Test power as attackers are declared, before battle cry resolves.
    const shots=copies(p,raid)*attack.filter(u=>power(p,u)<=2).length;
    if(shots && (walker || (!protectedPlayers.has(q) && !steady(q)))) {
      if(walker) {
        walker.loyalty=Math.max(0,walker.loyalty-shots);
        if(!walker.loyalty) removeWalker(q,walker);
      } else scorch(p,q,shots,raid,redSource);
      log(raid+' deals '+shots+' damage to '+(walker?.card.name??q.id)+'.');
    }
    if(p.out || alive().length<2) return;
    for(const u of attack) for(const aura of u.auras) {
      if(aura.entry==='bearUmbra') for(let i=repeats(p,u.card);i>0;i--)
        log(p.id+' '+untapLands(p,p.lands)+' with Bear Umbra.');
      if(aura.entry==='aqueous') {
        const {moved}=arrangeTop(p,'scry',1);
        log(p.id+' scries 1 with Aqueous Form and puts '+moved+' on the bottom.');
      }
    }
    const animosity=copies(p,'Shared Animosity');
    if(animosity) {
      const shares=(a:Unit,b:Unit)=>a.card.subtypes.some(t=>is(p,b,t)) || b.card.subtypes.some(t=>is(p,a,t)) ||
        (a.card.name===throne && is(p,b,p.chosen.get(a.card)??'')) || (b.card.name===throne && is(p,a,p.chosen.get(b.card)??''));
      for(const u of attack) u.boost+=animosity*attack.filter(v=>v!==u && shares(u,v)).length;
    }
    for(const u of attack) if(u.card.entry==='goreclaw') {
      for(let i=repeats(p,u.card);i>0;i--) for(const ally of p.board) if(power(p,ally)>=4) {
        ally.boost++; ally.defense++; ally.trample=true;
      }
      log(p.id+' grants +1/+1 and trample with Goreclaw.');
    }
    const leaders=attack.filter(u=>attackPumps.includes(u.card.name));
    if(leaders.length && attack.length>1) {
      for(const u of attack) u.boost+=leaders.reduce((n,x)=>n+(u===x?0:repeats(p,x.card)),0);
      log(leaders.map(u=>u.card.name).join(', ')+' give other attackers +1/+0 each.');
    }
    for(const u of attack) for(const c of u.equipment) if(c.name===animist && p.library.some(x=>x.basic && x.kind==='land')) {
      const land=findBasics(p,1);
      log(p.id+' finds '+land+' tapped with '+animist+'.');
      if(p.out || alive().length<2) return;
    }
    const n=attack.length>=2?copies(p,intelligence):0;
    if(n) {
      draw(p,n);
      log(p.id+' draws '+n+' with '+intelligence+'.');
    }
  }
  function gearHit(p:Player,q:Player,c:Piece,damage:number) {
    if(c.entry==='cleaver') treasure(p,damage,c.name);
    if(c.entry==='memoryMask' && p.library.length>2) {
      draw(p,2);
      if(!p.out && p.hand.length) selectCards(p,false,1);
      log(p.id+' draws two and discards one with '+c.name+'.');
    }
    if(c.entry==='buster') {
      draw(p,1);
      log(p.id+' draws with '+c.name+' after '+damage+' damage.');
      if(!p.out && alive().length>1) cast(p,undefined,true,undefined,damage);
    }
    if(c.entry==='feast') {
      if(!q.out && q.hand.length) selectCards(q,false,1);
      log(p.id+' '+untapLands(p,p.lands)+' with '+c.name+'.');
    }
    if(c.entry==='hearth') {
      const u=blinkTarget(p,true);
      const card=u && (u.hiddenCard??u.card.front??u.card);
      const blink=u && card && (owners.get(card)??p)===p && !protectedFrom(u,c);
      if(blink && u) remove(p,u,'temporary');
      const land=p.library.find(x=>x.kind==='land' && x.basic);
      if(land) {
        p.library.splice(p.library.indexOf(land),1);
        source(p,land,rivals(p).length);
      }
      p.library=shuffle(p.library,p.rnd);
      if(blink && card) returnCards(p,[card],c.name);
      p.stats.searched++;
      if(land) { selectionLand(p,land); landfall(p,land); }
      log(p.id+' searches with '+c.name+' and finds '+(land?.name??'no basic land')+'.');
    }
  }
  function mangaraDraw(p:Player,why:string) {
    const n=triggerCount(p,'Mangara, the Diplomat');
    if(!n) return;
    draw(p,n);
    log(p.id+' draws with Mangara, the Diplomat · '+why+'.');
  }
  function combat(p: Player) {
    if(p.closed===p.stats.turns) return;
    const enemies = rivals(p);
    for(const q of enemies) if(q.scripted && ruled(q,'masako')) { const sly=q.board.filter(u=>u.tapped); for(const u of sly) u.tapped=false; if(sly.length) pendingCombat.push(()=>{ for(const u of sly) u.tapped=true; }); }
    const advisors = count(p,'Persistent Petitioners')?p.board.filter(u => (u.card.name==='Persistent Petitioners' || is(p,u,'Advisor')) && !u.tapped):[];
    while (advisors.length >= 4) {
      const q = targetable(p).filter(x => x.library.length).sort((a,b) => a.library.length - b.library.length)[0];
      if (!q) break;
      for (const u of advisors.splice(0,4)) u.tapped = true;
      const n = mill(q,12);
      p.stats.milled += n;
      log(p.id + ' mills ' + n + ' cards from ' + q.id + '’s library.');
    }
    const bridge=p.board.find(u=>u.card.entry==='bridge' && ready(p,u));
    if(bridge && p.board.some(u=>u.sick && !u.tapped && !ready(p,u) && !has(u,'defender'))) {
      bridge.tapped=true;
      for(const u of p.board) u.gained=(u.gained??[]).concat('haste');
      log(p.id+' grants haste with Crashing Drawbridge.');
    }
    const forced=beginCombat(p);
    if(p.out || alive().length<2) return;
    // Attack where it does the most: a kill first, then damage that gets through, then whoever is weakest. Nobody with protection from everything.
    const sizes=new Map<Player,Unit[]>(), through=new Map<Player,number>(), schemes=new Map<Player,number>(), sharp=!p.plain && !bold && !forced;
    const holdMother=p.board.some(u=>u.card.name!==mother && ready(p,u) && !has(u,'defender'));
    const units=p.board.filter(u=>(!holdMother || u.card.name!==mother) && ready(p,u) && !has(u,'defender') && !((p.scripted || u.auras.length || u.gained || u.pinned) && has(u,"can't attack")) && (!p.scripted || !alive().some(q=>ruled(q,'ensnare') && power(p,u)>q.hand.length)) && (forced || (might(p,u)>0 && u.card.name!=='Persistent Petitioners')))
      .sort((a,b)=>power(p,b)-power(p,a));
    if(!units.length || !enemies.length) return;
    for(const q of enemies) {
      const able=(p.scripted || q.scripted) && units.some(u=>keptOff(p,q,u))?units.filter(u=>!keptOff(p,q,u)):units;
      const idea=sharp && able.length*q.board.length<=900?scheme(p,q,able):undefined, sent=idea?idea.sent:forced?able.slice():sendable(p,q,able).slice(); if(idea) schemes.set(q,idea.v);
      for(const u of able) if((u.goaded || (p.scripted && has(u,'must attack'))) && !sent.includes(u)) sent.push(u);
      if(p.watching && sent.length && !sent.some(u=>has(u,'banding'))) { const guide=able.filter(u=>!sent.includes(u) && has(u,'banding') && !u.card.cmd).sort((a,b)=>bodyValue(p,a)-bodyValue(p,b))[0], lead=sent.slice().sort((a,b)=>bodyValue(p,b)-bodyValue(p,a))[0]; if(guide && bodyValue(p,guide)<bodyValue(p,lead)-1 && q.board.some(b=>!b.tapped && power(q,b)>=tough(p,lead)-lead.damage)) sent.push(guide); }
      if(p.scripted && sent.length===1 && has(sent[0],'needs company')) sent.length=0;
      // Something that only attacks alone goes instead of the others when there's little in its way.
      if(p.scripted && sent.length>1) { const solo=sent.find(u=>has(u,'attacks alone')); if(solo) { const only=q.life>8 && q.board.filter(b=>!b.tapped && !has(b,"can't block")).length<2; sent.splice(0,sent.length,...sent.filter(u=>only?u===solo:!has(u,'attacks alone'))); } }
      // Nothing gets through to somebody with protection from everything, so only what gains from attacking goes.
      if(!p.plain && (protectedPlayers.has(q) || steady(q)) && !q.walkers.length) sent.splice(0,sent.length,...sent.filter(u=>u.goaded || (p.scripted && has(u,'must attack')) || /whenever [^.]*attacks?\b/i.test(u.card.said ?? '')));
      sizes.set(q,sent);
      const open=sent.map(u=>power(p,u)*(has(u,'double strike')?2:1)).sort((a,b)=>b-a);
      const walls=q.board.filter(b=>!b.tapped && !has(b,"can't block")).length;
      through.set(q,bold?0:(protectedPlayers.has(q) || steady(q)) && !q.walkers.length?-1:open.reduce((n,x)=>n+x,0)-open.slice(0,walls).reduce((n,x)=>n+x,0)/2);
    }
    // A big board is a reason to attack someone, not to leave them alone, as long as something gets past it.
    const menace=(q:Player)=>q.life+q.board.length*(bold?2:0)-through.get(q)!-(bold || through.get(q)!<=0?0:strength(q));
    const kills=(q:Player)=>Number(through.get(q)!>=q.life);
    const pushed=(q:Player)=>Number(units.some(u=>u.goaded===q));
    enemies.sort((a,b)=>pushed(a)-pushed(b) || Number(through.get(a)!<0)-Number(through.get(b)!<0) || (sharp && schemes.size===sizes.size?schemes.get(b)!-schemes.get(a)!:0) || kills(b)-kills(a) || menace(a)-menace(b));
    if(enemies.every(q=>!sizes.get(q)!.length)) { log(p.id+' holds its creatures back.'); return; }
    if(units.length>1 && alive().some(owner=>count(owner,arbiter))) {
      for(const list of sizes.values()) list.length=Math.min(1,list.length);
      units.length=1;
      log('Silent Arbiter limits combat to one attacker.');
    }
    // Preserve the usual target preference on ties. Evaluate payments without spending mana.
    let best:(ReturnType<typeof attackPlan> & {sent:number})|undefined;
    for(const enemy of enemies) {
      const units=sizes.get(enemy)!;
      if(!units.length) continue;
      const walker=enemy.walkers.filter(w=>(w.siege===undefined || w.siege===p.index) && !clinging.fn?.(enemy,w.card)).sort((a,b)=>b.loyalty-a.loyalty)[0];
      const preferWalker=walker && !units.some(u=>has(u,'infect') || toxicValue(u.card) ||
        (u.card.cmd && (enemy.taken.get(u.card)??0)+power(p,u)>=21)) &&
        units.reduce((n,u)=>n+power(p,u),0)<enemy.life;
      const options=walker?(preferWalker?[walker,undefined]:[undefined,walker]):[undefined];
      for(const target of options) {
        const option=attackPlan(p,enemy,target && enemy.scripted && ruled(enemy,'oneWalker')?units.slice(0,1):units,target,forced);
        const short=units.length-option.attack.length, was=best?best.sent-best.attack.length:0;
        if(sharp && best && best.q!==enemy && best.attack.length) continue;
        if(!best || (option.attack.length && !best.attack.length) || short<was || (short===was &&
          (option.loss<best.loss || (option.loss===best.loss && option.price<best.price)))) best={...option,sent:units.length};
      }
      if(best && best.attack.length===units.length && !best.loss && !best.price) break;
    }
    const {q,walker:attackingWalker,attack,capped,price,charges,triggers,pool:funds,plan}=best!; walkerNow=attackingWalker?.card;
    const defending=attackingWalker?.card.name??q.id;
    if(!attack.length) {
      log(p.id+' holds back against '+defending+' · '+charges.concat(triggers.map(c=>c.name)).join(', ')+'.');
      return;
    }
    if(capped && units.length>2) log('Crawlspace limits attacks against '+q.id+' to two creatures.');
    if(plan) {
      spend(p,funds,plan);
      log(p.id+' pays '+price*attack.length+' mana to attack '+defending+' · '+charges.join(', ')+'.');
      if(p.out || q.out || alive().length<2) return;
    }
    if(attack.length===1) {
      const n=p.board.reduce((sum,u)=>sum+(u.card.entry==='exalted' || u.card.prog?.keywords.includes('exalted')?repeats(p,u.card):0)+(p.scripted && given(p,u,'exalted')?1:0),0);
      if(n) {
        attack[0].boost+=n; attack[0].defense+=n;
        log(attack[0].card.name+' gets +'+n+'/+'+n+' from exalted.');
      }
    }
    // Defending triggers resolve before the active player's attack triggers.
    for(const u of attack) if(!has(u,'vigilance') && !(u.token && controls(p,'Intangible Virtue'))) u.tapped=true;
    for(const c of triggers) {
      let losses=0;
      for(let i=0;i<attack.length;i++) {
        if(p.out || q.out || alive().length<2) return;
        losses++;
        q.stats.drained++;
        drain(p,1,c.name);
        if(c.name===ravens) gainLife(q,1);
      }
      log(p.id+' loses '+losses+' life to '+c.name+(c.name===ravens?' · '+q.id+' gains '+losses+' life':'')+'.');
    }
    if(p.out || q.out || alive().length<2) return;
    if(attack.length>=2) mangaraDraw(q,'multiple attackers');
    if(p.out || q.out) return;
    p.did.attacked=true;
    p.did.combats++;
    charging=attack; scattered.length=0;
    // Only as many as it takes go for a planeswalker. The rest find another one, or its owner.
    const wings=attack.length<2 || p.plain?[]:attackingWalker?splitUp(p,q,attack,attackingWalker):bold?[]:sharp && !forced?spread(p,q,attack,units):spareSome(p,q,attack);
    if(wings.length) {
      const away=new Set(wings.flatMap(w=>w.units)), main=attack.filter(u=>!away.has(u));
      film?.attack(p,main,q,attackingWalker?.card);
      for(const w of wings) film?.attack(p,w.units,w.enemy ?? q,w.walker?.card,true);
      for(const w of wings) if(w.enemy) log(p.id+' also sends '+(w.units.length===1?w.units[0].card.name:w.units.length+' creatures')+' at '+w.enemy.id+'.');
    } else film?.attack(p,attack,q,attackingWalker?.card);
    if(attackingWalker && q.scripted && ruled(q,'mila')) { for(const w of q.walkers) w.loyalty+=ruled(q,'mila'); log('Each planeswalker '+q.id+' controls gets a loyalty counter.'); }
    if(p.watching) {
      if(p.scripted) { const r=raids.get(p); if(r?.turn===p.stats.turns) r.who.add(q); else raids.set(p,{turn:p.stats.turns,who:new Set([q])}); }
      for(const u of attack) { if(u.woken && u.tapped) { const s=p.sources.find(s=>s.card===u.woken); if(s) s.spent=true; } u.attacking=true; u.charged=true; u.swings=(u.swings??0)+1; }
      text.newWave();
      const pack=attack.length;
      text.fire('youAttack',{p,units:attack.slice(),to:q});
      for(const u of attack.slice()) if(p.board.includes(u)) {
        text.fire('attacks',{p,unit:u,to:q,alone:pack===1,pack});
        if(u.tapped) text.fire('tapped',{p,unit:u});
        if(p.ring>1 && p.bearer===u) { draw(p,1); throwAway(p,1); log(p.id+' draws and discards with the Ring.'); }
        for(const c of u.equipment.concat(u.auras)) text.fire('wearerAttacks',{p,unit:u,piece:c,to:q},[{q:p,o:{card:c}}]);
      }
      if(p.out || q.out || alive().length<2) return;
    }
    attackEffects(p,q,attack,attackingWalker);
    if(p.out || q.out || alive().length<2) return;
    const gain=triggerCount(p,linden)*attack.filter(u=>u.card.white).length;
    if(gain) { gainLife(p,gain); log(p.id+' gains '+gain+' life with Linden.'); }
    for(const u of attack.slice()) for(let i=repeats(p,u.card)+ruled(p,'again attacks');i>0 && !p.out;i--) {
      if(u.card.select?.when==='attack') select(p,u.card);
      if(u.card.benefit?.when==='attack') benefit(p,u.card);
      if(u.card.creates?.when==='attack') printTokens(p,u.card);
      if(u.card.name===titan && !u.card.proxy) restorePermanent(p,u.card);
      if(u.card.name==='Krenko, Tin Street Kingpin') {
        grow(p,u);
        make(p,power(p,u),'Goblin');
      }
    }
    discover(p,attack,'attack');
    const storms=attack.reduce((n,u)=>n+(u.card.name===etali && !u.card.proxy?repeats(p,u.card):0),0);
    for(let i=0;i<storms && !p.out && alive().length>1 && !overflow;i++) stormAttack(p);
    if(!p.out && attack.length>=2 && p.library.length && tapLand(p,minas,2,[1])) {
      draw(p,1);
      log(p.id+' draws with Minas Tirith after attacking with '+attack.length+' creatures.');
    }
    if(p.out || q.out || alive().length<2) return;
    // Only declared attackers trigger attack abilities. Warriors enter
    // attacking after those checks and Soldiers enter outside combat.
    for(const u of attack.slice()) for(let i=repeats(p,u.card);i>0;i--) {
      if(u.card.name===myrel) {
        const start=p.board.length;
        createBodies(p,tribe(p,'Soldier'),{...creatureToken('Soldier',1,''),artifact:true,white:false,printedColors:0});
        log(p.id+' creates '+(p.board.length-start)+' Soldier artifacts with '+myrel+'.');
      }
      if(u.card.name===voice) {
        const start=p.board.length;
        createBodies(p,2,{...creatureToken('Warrior',1,''),white:false,printedColors:8},true);
        const joined=p.board.slice(start);
        for(const warrior of joined) mobilized.add(warrior);
        attack.push(...joined);
        log(p.id+' mobilizes '+joined.length+' attacking Warriors with '+voice+'.');
      }
      if(p.out || q.out || alive().length<2) return;
    }
    const groups=scattered.splice(0); struckNow=new Set([q,...groups.map(g=>g.enemy),...wings.flatMap(w=>w.enemy ?? [])]);
    const leaders=triggerCount(p,adeline);
    if(leaders) for(const enemy of rivals(p)) {
      const start=p.board.length;
      createBodies(p,leaders,creatureToken('Human',1,''),true);
      const joined=p.board.slice(start);
      if(enemy===q && !attackingWalker) attack.push(...joined);
      else groups.push({enemy,units:joined});
      log(adeline+' sends '+joined.length+' attacking Humans at '+enemy.id+'.');
    }
    for(const s of p.sources) if(s.card.entry==='minamo' && !s.spent) {
      const pick=attack.find(u=>p.board.includes(u) && u.card.legendary && u.tapped && !has(u,'shroud'));
      if(pick && tapLand(p,s.card.name,1,[2])) {
        pick.tapped=false;
        log(p.id+' untaps attacking '+pick.card.name+' with '+s.card.name+'.');
      }
    }
    charging=undefined;
    if(wings.length) {
      const away=new Set(wings.flatMap(w=>w.units));
      engaged.clear(); splitting=true;
      const done=()=>{ engaged.clear(); splitting=false; };
      if(fightGroup(p,q,attack.filter(u=>!away.has(u)),attackingWalker)) return done();
      for(const w of wings) { const at=w.enemy ?? q; if(!at.out && !p.out && !overflow && alive().length>1 && (!w.walker || q.walkers.includes(w.walker)) && fightGroup(p,at,w.units,w.walker)) return done(); }
      done();
      if(p.out || alive().length<2) return;
    } else if(fightGroup(p,q,attack,attackingWalker)) return;
    for(const {enemy,units} of groups) if(!enemy.out && !p.out && !overflow && fightGroup(p,enemy,units)) break;
  }
  /** Blockers already busy with another part of the same attack. */
  const engaged=new Set<Unit>(); let splitting=false;
  type Wing={units:Unit[];walker?:Walker;enemy?:Player};
  /** When somebody is as good as dead, whoever isn't needed for that goes after somebody else. */
  function spareSome(p:Player,q:Player,attack:Unit[]):Wing[] {
    const others=rivals(p).filter(x=>x!==q); if(!others.length || protectedPlayers.has(q) || steady(q) || attack.some(u=>has(u,'needs company') || has(u,'attacks alone') || (p.scripted && has(u,'must attack')))) return [];
    const hits=(u:Unit)=>Math.max(0,power(p,u))*(has(u,'double strike')?2:1), walls=q.board.filter(b=>!b.tapped && !has(b,"can't block")).length;
    const line=attack.slice().sort((a,b)=>hits(b)-hits(a)), core:Unit[]=[]; let sum=0;
    // Every blocker may stop the biggest of them, and there's always a trick.
    const sure=()=>sum-core.slice(0,walls).reduce((n,u)=>n+hits(u),0)>=q.life+4;
    for(const u of line) { core.push(u); sum+=hits(u); if(sure()) break; }
    if(!sure()) return [];
    const kept=new Set(core), left=attack.filter(u=>!kept.has(u)); if(!left.length) return [];
    for(const enemy of others.sort((a,b)=>standingOf(b)-standingOf(a))) {
      if(!welcoming(enemy)) continue;
      const able=left.filter(u=>!keptOff(p,enemy,u)); if(!able.length || able.length*enemy.board.length>900) continue;
      const idea=scheme(p,enemy,able); if(idea.sent.length && idea.v>0) return [{units:idea.sent,enemy}];
    }
    return [];
  }
  /** Creatures with nothing to do against the first player, but a good attack on somebody else. */
  function spread(p:Player,q:Player,attack:Unit[],able:Unit[]):Wing[] {
    const wings=spareSome(p,q,attack);
    if(rivals(p).length<2 || attack.some(u=>has(u,'attacks alone')) || alive().some(o=>count(o,arbiter)>0)) return wings;
    let left=able.filter(u=>!attack.includes(u) && p.board.includes(u) && !u.tapped && !has(u,'needs company') && !has(u,'attacks alone') && !has(u,"can't attack"));
    const been=new Set<Player|undefined>([q,...wings.map(w=>w.enemy)]);
    while(left.length) {
      let best:{enemy:Player;sent:Unit[];v:number}|undefined;
      for(const enemy of rivals(p)) {
        if(been.has(enemy) || !welcoming(enemy)) continue;
        const free=left.filter(u=>!keptOff(p,enemy,u)); if(!free.length || free.length*enemy.board.length>900) continue;
        const idea=scheme(p,enemy,free); if(idea.sent.length && idea.v>1 && (!best || idea.v>best.v)) best={enemy,...idea};
      }
      if(!best) break;
      const {enemy,sent}=best; been.add(enemy); wings.push({units:sent,enemy}); attack.push(...sent); left=left.filter(u=>!sent.includes(u));
      for(const u of sent) if(!has(u,'vigilance') && !(u.token && controls(p,'Intangible Virtue'))) u.tapped=true;
    }
    return wings;
  }
  /** Nothing makes attacking this player cost anything, or do nothing. */
  const welcoming=(q:Player)=>{ const tax=attackTax(q,false); return !tax.price && !tax.charges.length && !protectedPlayers.has(q) && !steady(q) && !q.artifacts.some(c=>c.name==='Crawlspace') && !q.enchantments.some(c=>['Hissing Miasma','Blood Reckoning',ravens].includes(c.name)); };
  /** Creatures that aren't needed against the first planeswalker, and where they go instead. */
  function splitUp(p:Player,q:Player,attack:Unit[],first:Walker):Wing[] {
    const wings:Wing[]=[], tax=attackTax(q,false);
    const open=!tax.price && !tax.charges.length && !protectedPlayers.has(q) && !steady(q) && !(p.scripted && attack.some(u=>has(u,"can't attack") || has(u,'needs company') || has(u,'attacks alone'))) &&
      !q.artifacts.some(c=>c.name==='Crawlspace') && !q.enchantments.some(c=>c.name==='Hissing Miasma') && !(q.scripted && ruled(q,'oneWalker'));
    const hits=(u:Unit)=>Math.max(0,power(p,u))*(has(u,'double strike')?2:1);
    const walls=q.board.filter(b=>!b.tapped && !has(b,"can't block"));
    // Enough to finish it even if somebody steps in front.
    const enough=(from:Unit[],w:Walker)=>{
      const line=from.slice().sort((a,b)=>hits(a)-hits(b)), solo=line.find(u=>hits(u)>=w.loyalty && !walls.some(b=>canBlock(p,q,u,b)));
      if(solo) return [solo];
      const out:Unit[]=[]; let sum=0;
      for(const u of line.reverse()) { if(sum>=w.loyalty+(walls.length && out.length?hits(out[0]):0) && (out.length>1 || !walls.length)) break; out.push(u); sum+=hits(u); }
      return out;
    };
    let left=attack.filter(u=>!new Set(enough(attack,first)).has(u));
    if(!left.length) return wings;
    for(const w of q.walkers.filter(w=>w!==first && (w.siege===undefined || w.siege===p.index) && !clinging.fn?.(q,w.card)).sort((a,b)=>b.loyalty-a.loyalty)) {
      const units=enough(left,w);
      if(!left.length || units.reduce((n,u)=>n+hits(u),0)<w.loyalty) continue;
      wings.push({units,walker:w}); left=left.filter(u=>!units.includes(u));
    }
    if(left.length && open) wings.push({units:left});
    return wings;
  }
  function channelEiganjo(p:Player,enemy:Player,targets:Unit[]) {
    const land=p.hand.find(c=>c.name===eiganjo && c.kind==='land' && !c.proxy);
    if(!land || abilityLimit(p)==='all') return;
    const victim=targets.filter(u=>enemy.board.includes(u) && !has(u,'shroud') && !has(u,'hexproof') &&
      !has(u,'indestructible') && tough(enemy,u)<=4+u.damage)
      .sort((a,b)=>power(enemy,b)-power(enemy,a))[0];
    if(!victim) return;
    const cost=Math.max(1,3-p.board.filter(u=>u.card.legendary).length);
    const pool=available(p), plan=payment(pool,[1],cost);
    if(!plan) return;
    spend(p,pool,plan);
    p.hand.splice(p.hand.indexOf(land),1);
    leave(p,land);
    if(!payWard(p,enemy,land,victim)) return;
    log(p.id+' channels '+eiganjo+' for '+cost+' mana to deal 4 damage to '+victim.card.name+'.');
    victim.damage+=4;
    casualties();
    if(!enemy.board.includes(victim)) p.stats.kills++;
  }
  /** Ghostly Flame: black and red things are colorless when it comes to damage. */
  const paled=(p:Player,c:Piece):Piece=>p.scripted && (c.printedColors??0)&12 && all.some(q=>!q.out && ruled(q,'ghostflame' as never))?{...c,printedColors:0}:c;
  const legendBand=(u:Unit)=>!!u.card.legendary && has(u,'bands legends');
  /** The attackers worth banding together: only when somebody could stop the best of them alone. */
  function bandOf(p:Player,q:Player,units:Unit[],walls:Unit[]):Unit[] {
    const own=units.filter(u=>has(u,'banding')), kings=units.filter(u=>u.card.legendary);
    let band:Unit[]=[];
    if(own.length) { const lead=units.filter(u=>!own.includes(u)).sort((a,b)=>bodyValue(p,b)-bodyValue(p,a))[0]; band=lead?[...own,lead]:own; }
    else if(kings.some(legendBand)) band=kings;
    if(band.length<2) return [];
    const best=band.slice().sort((a,b)=>bodyValue(p,b)-bodyValue(p,a))[0];
    return walls.some(b=>power(q,b)>=tough(p,best)-best.damage || venom(q,b))?band:[];
  }
  /** Who takes damage that the player on their side can put where they like: somebody who lives through it, or whoever is missed least. */
  function goatOf(p:Player,units:Unit[],n:number,deadly:boolean):Unit|undefined {
    const lives=(u:Unit)=>has(u,'indestructible') || (!deadly && tough(p,u)-u.damage>n);
    return units.slice().sort((a,b)=>Number(lives(b))-Number(lives(a)) || bodyValue(p,a)-bodyValue(p,b))[0];
  }
  function fightGroup(p:Player,q:Player,attack:Unit[],attackingWalker?:Walker) {
    const defending=attackingWalker?.card.name??q.id;
    attack=attack.filter(u=>p.board.includes(u));
    if(!attack.length || p.out || q.out) return;
    if(p.watching && !attackingWalker) { const to=text.surprise(q,p,attack); if(to && !to.out) { fightGroup(p,to,attack); return; } }
    if(p.scripted) for(const u of attack) { if(has(u,'walllure')) for(const b of q.board) if(b.card.subtypes.includes('Wall')) { b.gained=(b.gained??[]).concat('must block'); b.dared=u; } if(u.card.name==='Canal Courier' && splitting && p.board.some(v=>v.attacking && !attack.includes(v))) u.gained=(u.gained??[]).concat('unblockable'); }
    channelEiganjo(q,p,attack);
    for(let n=0;n<6 && text.ambush(q,p);n++);
    attack=attack.filter(u=>p.board.includes(u));
    if(!attack.length || p.out || q.out) return;
    if(p.scripted && alive().some(o=>o!==q && o!==p && ruled(o,'furnace'))) for(const u of attack) u.gained=(u.gained??[]).concat('double strike');
    // Attack triggers have already happened. Removal can change the available blockers.
    const danger=(u:Unit)=>power(p,u)*(has(u,'double strike')?2:1);
    const poisonRisk=(u:Unit)=>has(u,'infect')?danger(u):toxicValue(u.card)*(has(u,'double strike')?2:1);
    const lethal=(u:Unit)=>!attackingWalker && (q.poison+poisonRisk(u)>=poisonLimit ||
      (u.card.cmd && (q.taken.get(u.card)??0)+danger(u)>=21));
    const pool=available(q);
    const answers=!mayCast(q)?[]:q.hand.filter(c=>c.instant && (removal.includes(c.kind) || c.kind==='answer' || c.kind==='aetherize') &&
      (answersByName.get(c.name)?.loss??0)<q.life && (freeResponse(q,c) || removalPayment(q,c,pool)?.plan || payment(pool,c.needs,discounted(q,c,c.cost-maulingDiscount(q,c)))))
      .sort((a,b)=>a.cost-b.cost);
    const rift=answers.find(c=>c.kind==='rift' && sweepPlan(q,c,pool).overload);
    const wave=answers.find(c=>c.kind==='aetherize');
    const urgent=attack.length>1 || attack.some(u=>lethal(u) || danger(u)>=Math.min(3,q.life));
    if(wave && urgent) {
      if(react(q,wave,p)) {
        evade(p,q,attack.filter(u=>p.board.includes(u)),true);
        for(const u of attack) if(p.board.includes(u)) {
          remove(p,u,'hand');
          q.stats.stopped++;
        }
        casualties();
        log(q.id+' returns all attacking creatures with Aetherize.');
      }
    } else if(rift && urgent) {
      if(react(q,rift,undefined,true)) {
        overload(q,false);
        q.stats.stopped+=attack.length;
        log(q.id+' clears the attackers with Cyclonic Rift.');
      }
    } else if(answers.length) {
      const threats=attack.slice().sort((a,b)=>Number(lethal(b))-Number(lethal(a)) || danger(b)-danger(a));
      for(const u of threats) {
        if(!lethal(u) && danger(u)<3 && !u.card.cmd && danger(u)<q.life) continue;
        const original={q:p,unit:u,card:u.card,name:u.card.name,score:danger(u)};
        const spell=answers.find(c=>c.kind==='answer'?eligible(q,c,original) &&
          (c.name!=='Dispatch' || artifactCount(q)>=3) &&
          (c.name!=='Abrade' || u.card.artifact || tough(p,u)<=u.damage+3) &&
          usefulAnswer(q,c,original):c.kind!=='aetherize' && legalVictim(c,u));
        if(!spell) continue;
        log(p.id+' declares '+u.card.name+' as an attacker against '+defending+'.');
        const answerMode=chooseAnswer(q,spell,original);
        if(react(q,spell,p,false,u)) {
          if(spell.kind==='answer') interact(q,answerMode,original);
          else {
            const t=redirect(q,spell,original);
            if(t.unit) removeTarget(q,spell,t.q,t.unit);
            else {
              guardPermanent(q,t,false);
              if(!hiddenPermanent(t) && t.take?.(spell.kind==='warp'?'library':'hand')) {
                if(spell.kind==='warp') revealWarp(t.q);
                casualties();
              }
            }
          }
          if(!p.board.includes(u)) {
            q.stats.stopped++;
            log(q.id+' stops '+u.card.name+' with '+spell.name+' before blocks.');
          }
        }
        break;
      }
    }
    if(p.out || q.out || alive().length<2) return;
    if(q.board.some(b=>!b.tapped)) for(const s of p.sources.slice()) {
      if(s.spent || !['escape','access','shizo'].includes(s.card.entry)) continue;
      const fear=s.card.entry==='shizo', tunnel=s.card.entry==='escape';
      const pick=attack.filter(u=>p.board.includes(u) && !has(u,'shroud') && !has(u,'unblockable') &&
        (fear?u.card.legendary && !has(u,'fear'):power(p,u)<=(tunnel?2:3)))
        .sort((a,b)=>danger(b)-danger(a))[0];
      if(!pick || !tapLand(p,s.card.name,fear?1:tunnel?0:3,fear?[4]:[])) continue;
      if(tunnel) { takeSource(p,s,'graveyard'); p.stats.sacrifices++; }
      pick.gained=(pick.gained??[]).concat(fear?'fear':'unblockable');
      log(p.id+' uses '+s.card.name+' on '+pick.card.name+'.');
    }
    const passage=attack.find(u=>p.board.includes(u) && !has(u,'shroud') && !has(u,'unblockable') &&
      q.board.some(b=>!b.tapped && (!has(u,'flying') || has(b,'flying') || has(b,'reach'))));
    let slips:Unit|undefined;
    if(passage && tapLand(p,"Rogue's Passage",4)) {
      slips=passage;
      const swat=redirection(q);
      const alternate=()=>q.board.find(u=>!has(u,'shroud') && !has(u,'hexproof'));
      if(swat && alternate() && react(q,swat,p)) {
        slips=alternate()??passage;
        log(q.id+" redirects Rogue's Passage to "+slips.card.name+'.');
      }
      log(p.id+" activates Rogue's Passage · "+slips.card.name+' cannot be blocked this turn.');
    }
    ebb();
    const blocker=q.board.find(b=>!b.tapped && !!b.card.printedColors);
    if(blocker && count(p,mother)) {
      const best=attack.find(u=>p.board.includes(u) && !protectedFrom(u,blocker.card) && !has(u,'shroud'));
      if(best && p.board.some(x=>x.card.name===mother && ready(p,x) && !protectedFrom(best,x.card)))
        colorShield(p,best,blocker.card.printedColors!);
    }
    const trick=p.hand.find(c=>!c.proxy && c.name===malfunction);
    if(trick) {
      const picks=q.board.filter(b=>!b.tapped && !has(b,'hexproof') && !has(b,'shroud') &&
        !protectedFrom(b,trick) && attack.some(a=>has(a,'shadow')===has(b,'shadow')))
        .sort((a,b)=>power(q,b)-power(q,a)).slice(0,2);
      if(picks.length>1 && responseBill(p,trick,available(p)).plan && mayCast(p)) spellTarget(picks[1]);
      if(picks.length && react(p,trick,q,false,picks[0])) {
        for(const u of picks) if(q.board.includes(u)) barred.add(u);
        log(malfunction+' prevents '+picks.map(u=>u.card.name).join(' and ')+' from blocking this turn.');
      }
    }
    const threshold=Math.max(0,...p.board.filter(u=>u.card.entry==='lambholt').map(u=>power(p,u)));
    const blockers=q.board.filter(u=>u.card.entry!=='outcast' && !has(u,"can't block") && (!threshold || power(q,u)>=threshold) && !barred.has(u) && !engaged.has(u) && !u.tapped && u.card.name!=='Gravecrawler' && u.card.name!=='Carrion Feeder');
    const blockers0=blockers.slice(); if(p.watching) for(let i=blockers.length-1;i>=0;i--) if(blockers[i].gained?.includes('herded') && attack.includes(blockers[i].dared!)) blockers.splice(i,1);
    const mostBlockers=wallCap(), oneBlocker=mostBlockers<Infinity; let walled=0;
    // Blocks are for good trades until the defender is in danger. Then anything in the way will do.
    const comers=attack.filter(u=>p.board.includes(u));
    let coming=comers.reduce((n,u)=>n+danger(u),0);
    const pressed=()=>!attackingWalker && !protectedPlayers.has(q) && (coming>=q.life || q.life-coming<=5);
    function sensible(u:Unit,b:Unit) {
      if(bold || (p.scripted && has(u,'lure')) || lethal(u) || pressed() || attackingWalker) return true;
      if(!slain(q,b,p,u)) return true;
      return slain(p,u,q,b) && bodyValue(p,u)>=bodyValue(q,b)-1;
    }
    const legal=(u:Unit,b:Unit)=>!(b.hiddenCard && has(u,'nameless')) && (!has(u,'fear') || !!b.card.artifact || !!b.card.black) && !evades(p,q,u,b) && (!u.card.prog || meets(p,q,u,b)) && has(u,'shadow')===has(b,'shadow') && !protectedFrom(u,b.card) && (!has(u,'flying')||has(b,'flying')||has(b,'reach'));
    const slippery=(u:Unit)=>slick(p,q,u) || u===slips;
    const careful=!q.plain && comers.length*blockers.length<=900 && !bold && !oneBlocker && !(p.scripted && comers.some(u=>has(u,'lure')));
    const answer=careful?blocks(measure(p,q,comers,blockers,!!attackingWalker || protectedPlayers.has(q) || steady(q),(_p,_q,u,b)=>!slippery(u) && legal(u,b),true),comers.map((_,i)=>i)):undefined, line=blockers.slice();
    const fights=answer?comers.map((u,i)=>({u,defenders:(answer.get(i)??[]).map(j=>line[j])})):comers.map(u=>{
      const wall=need(u);
      const landwalk=(has(u,'islandwalk') && !dry() && !!((q.types&2) || seas() || (q.lands && count(q,dryad)))) ||
        u.equipment.some(c=>c.entry==='trailBoots') && q.sources.some(s=>s.card.kind==='land' && !s.card.basic);
      const defenders=landwalk || u===slips || has(u,'unblockable') || u.gained?.includes('past '+q.id) || has(u,'protection from creatures') || ((wall>1 && wall>mostBlockers-walled) || wall>1 && (mostBlockers<2 || has(u,'single blocker')))?[]:blockers.filter(b=>(!has(u,'fear') || b.card.artifact || b.card.black) && !evades(p,q,u,b) && (!u.card.prog || meets(p,q,u,b)) && has(u,'shadow')===has(b,'shadow') && !protectedFrom(u,b.card) && (!has(u,'flying')||has(b,'flying')||has(b,'reach')) && (wall>1 || sensible(u,b)))
        .sort((a,b)=>Number(slain(p,u,q,b))-Number(slain(p,u,q,a)) || Number(slain(q,a,p,u))-Number(slain(q,b,p,u)) || (slain(p,u,q,a)?bodyValue(q,a)-bodyValue(q,b):power(q,b)-power(q,a))).slice(0,wall);
      if(defenders.length<wall) defenders.length=0;
      walled+=defenders.length;
      if(oneBlocker && walled>=mostBlockers) blockers.length=0;
      else for(const b of defenders) blockers.splice(blockers.indexOf(b),1);
      if(defenders.length && !has(u,'trample')) coming-=danger(u);
      return {u,defenders};
    });
    // Creatures told to block do so if they can.
    if(p.watching || q.watching) for(const b of q.board) if(b.gained?.includes('must block') && blockers0.includes(b) && !fights.some(f=>f.defenders.includes(b))) {
      const f=fights.find(f=>(!b.dared || b.dared===f.u) && !slippery(f.u) && !has(f.u,'unblockable') && !f.u.gained?.includes('past '+q.id) && legal(f.u,b) && need(f.u)<=f.defenders.length+1);
      if(f) f.defenders.push(b);
    }
    // One that knows the ground can stop what walks through it.
    if(q.watching) for(const b of q.board) if(has(b,'savvy') && blockers0.includes(b) && !fights.some(f=>f.defenders.includes(b))) { const f=fights.find(f=>!f.defenders.length && walks(q,f.u) && !has(f.u,'unblockable') && legal(f.u,b) && (slain(p,f.u,q,b) || !slain(q,b,p,f.u) || coming>=q.life)); if(f) { f.defenders.push(b); log(b.card.name+' blocks '+f.u.card.name+' as though it had no landwalk.'); } }
    // Some can stand in front of more than one attacker.
    const extra=(b:Unit)=>has(b,'many blocks')?99:has(b,'extra block')?1:0;
    if((p.watching || q.watching) && !oneBlocker) for(const b of q.board) {
      let more=extra(b); if(!more || !blockers0.includes(b) || b.gained?.includes('herded')) continue;
      const mine=fights.filter(f=>f.defenders.includes(b)); let toll=mine.reduce((n,f)=>n+power(p,f.u),0);
      for(const f of fights.filter(f=>!f.defenders.includes(b)).sort((x,y)=>Number(!!x.defenders.length)-Number(!!y.defenders.length) || danger(y.u)-danger(x.u))) {
        if(!more) break;
        if(slippery(f.u) || has(f.u,'unblockable') || has(f.u,'protection from creatures') || f.u.gained?.includes('past '+q.id) || !legal(f.u,b) || need(f.u)>f.defenders.length+1) continue;
        const dies=!has(b,'indestructible') && (toll+power(p,f.u)>=tough(q,b)-b.damage || venom(p,f.u)), late=coming>=q.life;
        if(f.defenders.length && dies || dies && !late && !mine.length && bodyValue(q,b)>2 || dies && !late && !slain(p,f.u,q,b)) continue;
        f.defenders.push(b); mine.push(f); more--; toll+=power(p,f.u); if(f.defenders.length===1 && !has(f.u,'trample')) coming-=danger(f.u);
        if(mine.length>1) log(b.card.name+' also blocks '+f.u.card.name+'.');
      }
    }
    if(!fights.length) return;
    // A band is blocked together: whatever stops one of them stops them all.
    const band=p.watching && !attackingWalker?bandOf(p,q,comers.filter(u=>!slippery(u) && !has(u,'unblockable')),blockers0):[];
    for(const f of fights) bands10.delete(f.u);
    if(band.length>1) {
      const all10=[...new Set(fights.filter(f=>band.includes(f.u)).flatMap(f=>f.defenders))];
      log(p.id+' attacks with a band: '+band.map(u=>u.card.name).join(', ')+'.');
      for(const f of fights) if(band.includes(f.u)) { bands10.set(f.u,band); if(all10.length) f.defenders=all10.slice(); }
      for(const u of band) if(u.card.name==='Icatian Skirmishers') for(const v of band) if(v!==u) v.gained=(v.gained??[]).concat('first strike');
    }
    // Somebody charges for every block.
    if(p.scripted) { const n=attack.filter(u=>p.board.includes(u) && u.card.prog?.statics.some(s=>s.rule==='blockTax')).length; if(n) for(const f of fights.slice().sort((a,b)=>danger(b.u)-danger(a.u))) if(f.defenders.length) {
      const src=available(q), bill=n*f.defenders.length, plan=payment(src,[],bill);
      if(plan) { spend(q,src,plan); log(q.id+' pays '+bill+' to block '+f.u.card.name+'.'); } else { f.defenders.length=0; log(q.id+' can’t pay to block '+f.u.card.name+'.'); }
    } }
    channelEiganjo(p,q,fights.flatMap(f=>f.defenders));
    if(p.out || q.out) return;
    film?.block(p,q,fights);
    if(splitting) for(const f of fights) for(const b of f.defenders) engaged.add(b);
    if(!attackingWalker || fights.some(f=>f.defenders.length)) {
      for(const owner of [p,q]) {
        if(owner===q && !fights.some(f=>f.defenders.length)) continue;
        if(!tapLand(owner,archangel,4,[1,4])) continue;
        for(const u of owner.board) u.linked=u.deadly=true;
        log(owner.id+' grants deathtouch and lifelink with '+archangel+'.');
      }
    }
    const wolf=p.sources.find(s=>s.card.name===wolfRun && !s.spent);
    if(wolf) {
      const pick=fights.find(f=>!has(f.u,'shroud'));
      const mana=available(p).filter(s=>s.card!==wolf.card);
      if(pick && payment(mana,[8,16],2)) {
        const x=maxPayable(mana,[8,16],2,1);
        if((x || pick.defenders.length) && tapLand(p,wolfRun,2+x,[8,16])) {
          pick.u.trample=true;
          pick.u.boost+=x;
          log(p.id+' gives '+pick.u.card.name+' +'+x+'/+0 and trample with '+wolfRun+'.');
        }
      }
    }
    const finisher=p.hand.find(c=>c.name===charm && c.kind==='guard');
    if(finisher && !attackingWalker && !protectedPlayers.has(q)) {
      const strike=fights.find(({u,defenders})=>!defenders.length && !has(u,'double strike') && !has(u,'shroud') &&
        (power(p,u)>=5 || (power(p,u)<q.life && 2*power(p,u)>=q.life)));
      if(strike && react(p,finisher,q)) {
        strike.u.twice=true;
        log(p.id+' grants double strike to '+strike.u.card.name+' with '+charm+'.');
      }
    }
    // Blocks and attack triggers stand. Remove only this combat damage pair.
    for(const s of q.sources) if(s.card.entry==='maze' && !s.spent) {
      const pick=fights.filter(f=>p.board.includes(f.u) && !has(f.u,'shroud') && !has(f.u,'hexproof'))
        .sort((a,b)=>Number(lethal(b.u))-Number(lethal(a.u)) || danger(b.u)-danger(a.u))[0];
      if(!pick || !tapLand(q,s.card.name,0)) continue;
      pick.u.tapped=false;
      fights.splice(fights.indexOf(pick),1);
      log(q.id+' untaps '+pick.u.card.name+' with '+s.card.name+' and prevents its combat damage.');
      if(!fights.length) return;
    }
    // A fog prevents all combat damage, including lifelink and commander damage.
    const veil=fights.length && q.hand.find(x=>x.kind==='veil');
    if(veil && react(q,veil,p)) {
      for(const enemy of rivals(q)) for(const body of enemy.board) body.boost-=2;
      log(veil.name+' gives opposing creatures -2/-0.');
    }
    const trampling2=(u:Unit)=>has(u,'trample') || u.trample || controls(p,uprising) || (modified(u) && westTree(p).length>0), trampling=(u:Unit)=>trampling2(u) || (p.scripted && has(u,'unhindered'));
    const incoming=fights.reduce((sum,{u,defenders})=>sum+(!defenders.length || trampling(u)?danger(u):0),0);
    const incomingPoison=fights.reduce((n,f)=>n+(f.defenders.length?0:poisonRisk(f.u)),0);
    if(q.watching && !attackingWalker && incoming>=3 && !inked.has(q.did)) text.ink(q);
    skyShut=q.scripted && !attackingWalker && ruled(q,'skyguard')>0 && rivals(p).some(r=>r!==q && !struckNow.has(r)) && !(p.scripted && ruled(p,'sureHit'))?q:undefined; if(skyShut) log('Suppressor Skyguard keeps '+q.id+' from taking combat damage.');
    if((inked.has(q.did) || skyShut) && !attackingWalker) { /* Nothing more is needed. */ } else if((incomingPoison>0 && q.poison+incomingPoison>=poisonLimit) || incoming>=Math.min(q.life,6) || fights.some(f=>lethal(f.u) && !f.defenders.length)) {
      const mana=available(q);
      const mist=q.watching && !(p.scripted && ruled(p,'sureHit'))?text.fog(q):undefined;
      if(mist) { log(p.id+' attacks '+q.id+' · blockers declared.'); log(q.id+' prevents all combat damage with '+mist+'.'); if(incoming>0) for(const u of q.board) if(u.card.name==='Selfless Squire') { u.plus+=incoming; log('Selfless Squire gets '+incoming+' +1/+1 counters.'); } return true; }
      const worst=q.watching?fights.filter(f=>!f.defenders.length).sort((a,b)=>danger(b.u)-danger(a.u))[0]:undefined, soothed=worst && text.calm(q,p,worst.u);
      if(soothed) log(soothed+' prevents the combat damage '+worst!.u.card.name+' would deal.');
      const fog=mayCast(q) && q.hand.find(c=>c.kind==='fog' && c.instant && payment(mana,c.needs,discounted(q,c)));
      if(fog) log(p.id+' attacks '+q.id+' · blockers declared.');
      if(fog && react(q,fog,p)) {
        log(q.id+' prevents all combat damage with '+fog.name+'.');
        return true;
      }
    }
    if(q.watching && !attackingWalker && !q.out && (incoming>=q.life || q.poison+incomingPoison>=poisonLimit)) { const saved=text.brink(q); if(saved) log(q.id+' holds on with '+saved+'.'); }
    if(p.out || q.out || alive().length<2) return;
    if(!attackingWalker && !protectedPlayers.has(q) && (incoming>=q.life || q.poison+incomingPoison>=poisonLimit ||
      fights.some(f=>lethal(f.u) && !f.defenders.length))) {
      const spell=q.hand.find(c=>c.kind==='escape' && c.name===slip);
      const victim=fights.filter(f=>!f.defenders.length && !has(f.u,'shroud') && !has(f.u,'hexproof'))
        .sort((a,b)=>Number(lethal(b.u))-Number(lethal(a.u)) || danger(b.u)-danger(a.u))[0]?.u;
      if(spell && victim && incoming-danger(victim)<q.life && q.poison+incomingPoison-poisonRisk(victim)<poisonLimit &&
        react(q,spell,p,false,victim)) {
        if(!payWard(q,p,spell,victim)) return;
        phaseOut(p,spell,[victim],[],false);
        q.stats.stopped++;
      } else evade(q,p,[],false,[],false,true);
    }
    // Estimate lethal exchanges after blocks. Recheck the available mana for each trick.
    function saveInCombat(owner:Player,body:Unit,enemy:Player,opposing:Unit[]) {
      opposing=opposing.filter(u=>enemy.board.includes(u) && !protectedFrom(body,u.card));
      if(!owner.board.includes(body) || !opposing.length || has(body,'indestructible') || has(body,'protection from creatures') ||
        (body.card.name!==mondrak && !count(owner,mother) && !owner.sources.some(s=>s.card.name===plaza) &&
          !owner.hand.some(c=>['guard','escape','colorGuard','pump','akroma'].includes(c.kind) || c.name===coat))) return;
      const damage=opposing.reduce((n,b)=>n+power(enemy,b)*(has(b,'double strike')?2:1),0);
      const deadly=opposing.some(b=>(venom(enemy,b) || (enemy===p && triggerCount(p,frostfang)>0)) && power(enemy,b)>0);
      if(deadly || damage>=tough(owner,body)) shield(owner,body,enemy,{kind:'combat',damage,deadly,colors:(opposing[0].card.printedColors??0)&31});
    }
    for(const {u,defenders} of fights) {
      saveInCombat(p,u,q,defenders);
      if(p.out || q.out || alive().length<2) return;
      for(const b of defenders) {
        saveInCombat(q,b,p,[u]);
        if(p.out || q.out || alive().length<2) return;
      }
    }
    if(p.watching) {
      for(const f of fights) for(const b of f.defenders) { b.blocking=true; facing.set(b,f.u); text.blockedBy(q,b,f.u); }
      for(let n=0;n<4 && text.ambush(p,q);n++);
      for(let n=0;n<4 && text.ambush(q,p);n++);
      for(const f of fights) for(const b of f.defenders) b.blocking=false;
      if(text.woven.size) { text.woven.clear(); const each=[...new Set(fights.flatMap(f=>f.defenders))]; if(each.every(b=>fights.filter(f=>f.defenders.includes(b)).length===1)) for(const f of fights) f.defenders=each.filter(b=>facing.get(b)===f.u); }
      if(p.out || q.out || alive().length<2) return;
    }
    if(p.watching || p.scripted || fights.some(f=>f.u.card.prog)) {
      if(p.scripted) for(const [was,now] of text.ninjas(p,fights.filter(f=>!f.defenders.length && p.board.includes(f.u)).map(f=>f.u))) { const f=fights.find(f=>f.u===was); if(f) f.u=now; const i=attack.indexOf(was); if(i>=0) attack[i]=now; }
      if(p.watching) for(const {u,defenders} of fights) if(!defenders.length && p.board.includes(u)) text.fire('unblocked',{p,unit:u,piece:u.card,to:q});
      for(const {u,defenders} of fights) if(defenders.length) {
        if(has(u,'flanking')) for(const b of defenders) if(!has(b,'flanking')) { b.boost--; b.defense--; }
        if(defenders.length>1) for(const n of [1,2,3]) if(has(u,'rampage '+n)) { u.boost+=n; u.defense+=n; }
        if(p.ring>2 && p.bearer===u) for(const b of defenders) pierced.push({q,b});
        if(p.watching) { text.fire('blocked',{p,unit:u,piece:u.card,to:q,amount:defenders.length}); for(const b of defenders) if(q.board.includes(b)) text.fire('blocks',{p:q,unit:b,piece:b.card,to:p}); for(const b of defenders) if(q.board.includes(b) && p.board.includes(u)) { text.fire('meets',{p,unit:u,foe:b,zone:'blocked',to:q}); text.fire('meets',{p:q,unit:b,foe:u,zone:'blocks',to:p}); } }
      }
      casualties();
      if(p.out || q.out || alive().length<2) return;
    }
    const first=(u:Unit)=>has(u,'first strike')||has(u,'double strike');
    const early=fights.some(f=>first(f.u)||f.defenders.some(first));
    for(const fast of early?[true,false]:[false]) {
      const gnaw=p.board.reduce((n,u)=>n+(u.card.entry==='gnawbone'?repeats(p,u.card):0),0);
      let artifactHit=false;
      const damages:number[]=[];
      const rewardsFromGear:{gear:Piece,damage:number}[]=[];
      const breakers=triggerCount(p,breaker);
      const struck:{u:Unit;n:number}[]=[], wounds:{from:Unit;to:Unit;n:number}[]=[];
      const onHit:Piece[]=[];
      let copper=0, raids=0, searches=0;
      let hit=0,lifeLost=0,elves=0,hits=0,gloves=0,poison=0,fangs=0;
      // Apply infect and wither after all creatures assign this step's damage.
      const minus=new Map<Unit,number>(), swanned=new Map<Player,number>();
      const spread:string[]=[];
      const hurt=(from:Unit,to:Unit,n:number)=>{
        if(n>0 && soak(to,n,has)) return;
        if(n>0 && p.watching) { (to.hurtBy??=[]).push(from.card); wounds.push({from,to,n}); }
        if(has(from,'infect') || has(from,'wither')) minus.set(to,(minus.get(to)??0)+n);
        else if(p.scripted && n>0 && to.card.prog?.statics.some(s=>s.rule==='swans')) { const q8=from.controller??(p.board.includes(from)?p:q); swanned.set(q8,(swanned.get(q8)??0)+n); log(to.card.name+' takes no damage from '+from.card.name+'.'); }
        else to.damage+=n;
      };
      // Each source with lifelink gives one gain event per damage step.
      // Life totals change with damage. Triggered life loss waits for casualties.
      const linked=new Map<Unit,{owner:Player;amount:number;vampires:number;bonds:number}>();
      const link=(owner:Player,u:Unit,n:number)=>{
        if(steady(owner) || !n || !(u.linked || has(u,'lifelink'))) return;
        const event=linked.get(u)??{owner,amount:0,vampires:triggerCount(owner,vito),bonds:copies(owner,bond)};
        n*=2**archives(owner);
        event.amount+=n;
        linked.set(u,event);
        owner.life+=n;
      };
      const fangCount=triggerCount(p,fynn);
      // Edric rewards the attacker whenever the defending player is an
      // opponent of Edric's controller, including in a third player's combat.
      const rewards:[string,number][]=[
        [piracy,copies(p,piracy)],
        ['Reconnaissance Mission',copies(p,'Reconnaissance Mission')],
        [bident,p.artifacts.filter(c=>c.name===bident).length],
        [edric,rivals(q).reduce((n,owner)=>n+triggerCount(owner,edric),0)]
      ];
      const exemplars=triggerCount(p,kutzil);
      let enhanced=false;
      const toski=triggerCount(p,'Toski, Bearer of Secrets');
      const snakes=triggerCount(p,frostfang);
      const deadly=(u:Unit)=>snakes>0 || venom(p,u);
      const acts=(u:Unit)=>first(u)===fast||has(u,'double strike');
      const dealtBack=new Map<Unit,number>(), facedBy=new Map<Unit,number>(), scapes=new Map<Unit,Unit|undefined>(); for(const f of fights) if(p.board.includes(f.u)) for(const b of f.defenders) facedBy.set(b,(facedBy.get(b)??0)+1);
      // A creature blocking several attackers has one body's worth of damage to share out.
      const share=(b:Unit,u:Unit,n:number)=>{ const pack=bands10.get(u)?.filter(v=>p.board.includes(v) && fights.some(f=>f.u===v && f.defenders.includes(b))); if(pack && pack.length>1) { let s=scapes.get(b); if(!s) scapes.set(b,s=goatOf(p,pack,n,venom(q,b))); return s===u?n:0; } const left=facedBy.get(b)??1; if(left<2 && !dealtBack.has(b)) return n; facedBy.set(b,left-1); const rest=Math.max(0,n-(dealtBack.get(b)??0)), give=left<2?rest:Math.min(rest,venom(q,b)?1:Math.max(0,tough(p,u)-u.damage)); dealtBack.set(b,(dealtBack.get(b)??0)+give); return give; };
      const sore=p.watching?new Map([...p.board,...q.board].map(u=>[u,u.damage])):undefined;
      for(const {u,defenders} of fights) {
        if(!p.board.includes(u)) continue;
        const live=defenders.filter(b=>q.board.includes(b));
        let left=acts(u) && !u.idle && !(u.gained?.includes('harmless') || (p.scripted && has(u,'harmless')))?ruled(p,'butts') || (p.scripted && has(u,'butts')) || all.some(o=>!o.out && ruled(o,'buttsAll'))?Math.max(0,tough(p,u)):ruled(p,'buttsBig') || (p.scripted && has(u,'big butts'))?Math.max(power(p,u),tough(p,u)):power(p,u):0;
        // Some can strike past whoever blocks them, unless the blocker is worth more.
        const past=p.scripted && live.length>0 && has(u,'unhindered'), slay=past && !trampling2(u) && left<q.life && live.some(b=>tough(q,b)-b.damage<=left && !has(b,'indestructible') && power(q,b)+b.card.cost>left*1.5), aside=past && !slay, trample=slay?false:trampling(u);
        // With banding on the blocking side, or somebody else deciding, the attacker's player has no say in who is hurt.
        const herd=q.watching && live.length>0 && (live.some(b=>has(b,'banding')) || (live.length>1 && live.some(legendBand)) || (q.scripted && ruled(q,'formation' as never)>0)), scape=herd?goatOf(q,live,left,deadly(u)):undefined;
        for(const b of live) {
          const lethal=deadly(u)?1:Math.max(0,tough(q,b)-b.damage);
          const assigned=herd?(b===scape?left:0):aside?0:b===live[live.length-1]&&!trample?left:Math.min(left,lethal);
          if(!herd) left-=assigned;
          const dealt=has(b,'unhurt') || has(b,'protection from creatures') || protectedFrom(b,paled(p,u.card))?0:amped(p,u.card,assigned,q,true,true);
          hurt(u,b,dealt);
          if(dealt && deadly(u)) b.fatal=true;
          link(p,u,dealt);
          if(acts(b)) {
            const back=has(u,'unhurt') || (q.scripted && has(b,'harmless')) || protectedFrom(u,paled(p,b.card)) || ruled(p,'safeAttack')?0:amped(q,b.card,share(b,u,ruled(q,'butts') || (q.scripted && has(b,'butts')) || all.some(o=>!o.out && ruled(o,'buttsAll'))?Math.max(0,tough(q,b)):power(q,b)),p,true,true);
            hurt(b,u,back);
            if(back && venom(q,b)) u.fatal=true;
            link(q,b,back);
          }
        }
        if(defenders.length && (!trample || herd)) left=0;
        if(attackingWalker && !q.walkers.includes(attackingWalker)) left=0;
        // Blockers still deal and receive damage. Only prevent the player's share.
        if(!attackingWalker && protectedPlayers.has(q)) left=0;
        left=amped(p,u.card,left,q,true,!!attackingWalker);
        if(skyShut===q && !attackingWalker) left=0;
        if(left>0 && !attackingWalker && inked.has(q.did)) { inked.set(q.did,(inked.get(q.did)??0)+left); left=0; }
        const swap=left>0 && !attackingWalker?swapHit.get(u):undefined; if(swap) { swap(q,left); left=0; }
        if(left>0 && !attackingWalker && u.card.name==='Mercenaries' && payTax(q,3)) { log(q.id+' pays 3, and Mercenaries deal no damage.'); left=0; }
        if(left>0 && !attackingWalker) left=text.fend(q,left,u.card);
        link(p,u,left);
        hit+=left;
        if(left>0) for(const gear of u.equipment) {
          if(gear.entry==='cleaver') for(let i=repeats(p,u.card);i>0;i--) rewardsFromGear.push({gear,damage:left});
          else if(!attackingWalker && ['feast','hearth','memoryMask','buster'].includes(gear.entry))
            rewardsFromGear.push({gear,damage:left});
        }
        if(attackingWalker) {
          if(left>0 && u.card.name==='Grateful Apparition') for(let i=repeats(p,u.card);i>0;i--) spread.push(u.card.name);
          continue;
        }
        if(has(u,'infect')) poison+=left;
        else lifeLost+=left;
        if(left>0) {
          if(u.card.entry==='copper') copper+=repeats(p,u.card);
          if(u.card.name===ragavan && !u.card.proxy) raids+=repeats(p,u.card);
          poison+=toxicValue(u.card); if(p.scripted) for(const n of [1,2,3]) if(given(p,u,'toxic '+n)) poison+=n;
          if(p.watching) { struck.push({u,n:left}); lastHit.set(u,left); }
          if(fangCount && deadly(u)) fangs+=2*fangCount;
          if(growth.has(u.card.name)) for(let i=repeats(p,u.card);i>0;i--) spread.push(u.card.name);
          hits++;
          if(gnaw) damages.push(left);
          if(u.card.artifact) artifactHit=true;
          if(modified(u)) for(const tree of westTree(p)) searches+=repeats(p,tree.card);
          if(u.card.select?.when==='hit') for(let i=repeats(p,u.card);i>0;i--) onHit.push(u.card);
          const base=u.card.name===psychosis && !u.card.proxy?p.hand.length:u.card.p;
          if(exemplars && power(p,u)>base) enhanced=true;
          if(u.equipment.length) p.stats.equippedDamage+=left;
          gloves+=u.equipment.filter(c=>c.name==="Rogue's Gloves").length;
        }
        if(u.card.cmd) q.taken.set(u.card,(q.taken.get(u.card)??0)+left);
        if(u.card.name==='Lathril, Blade of the Elves') elves+=left*repeats(p,u.card);
      }
      for(const [body,n] of minus) body.plus-=n;
      for(const [q8,n] of swanned) if(!q8.out) { draw(q8,n); log(q8.id+' draws '+n+' for the damage.'); }
      if(sore) for(const owner of [p,q]) for(const u of owner.board.slice()) { const n=u.damage-(sore.get(u)??u.damage); if(n>0 && owner.board.includes(u)) text.fire('hurt',{p:owner,unit:u,amount:n}); }
      for(const {from,to,n} of wounds) text.fire('maims',{p:from.controller??p,unit:from,foe:to,amount:n});
      if(p.out || alive().length<2) return;
      if(attackingWalker) {
        if(hit>0 && q.scripted && ruled(q,'djeru')) hit=Math.max(0,hit-attack.length*ruled(q,'djeru'));
        if(p.scripted && hit>attackingWalker.loyalty && attack.some(u=>p.board.includes(u) && has(u,'trample walkers'))) { const over=hit-attackingWalker.loyalty; hit=attackingWalker.loyalty; log(p.id+' tramples over '+attackingWalker.card.name+' for '+over+' more.'); drain(q,over,attack[0].card.name); }
        attackingWalker.loyalty=hit>0 && p.scripted && (ruled(p,'zagras') || (ruled(p,'hooded') && attack.some(u=>has(u,'deathtouch'))))?0:Math.max(0,attackingWalker.loyalty-hit);
        if(hit>0 && q.scripted) bruised.fn?.(q,attackingWalker,hit,attack);
        if(!attackingWalker.loyalty) removeWalker(q,attackingWalker);
      } else {
        if(p.scripted && lifeLost>0) for(const x of rivals(q)) if(x.turn) lifeLost*=2**ruled(x,'bleed2');
        if(lifeLost>0 && q.scripted && q.life<=0 && ruled(q,'unlife')) { addPoison(p,q,lifeLost); log(q.id+' gets '+lifeLost+' poison instead.'); lifeLost=0; checkPoison(); if(q.out) return; }
        if(q.scripted && q.life>=7 && ruled(q,'floor7')) lifeLost=Math.min(lifeLost,q.life-7);
        q.life-=lifeLost;
        if(lifeLost>0) { q.did.lost=true; q.did.drained+=lifeLost; rev(q); }
        if(hit>0) p.connected.add(q.index);
        p.stats.damage+=hit;
        addPoison(p,q,poison);
      }
      casualties([],q);
      if(inked.get(q.did)) text.inkwell(q);
      for(const event of linked.values()) lifePayoffs(event.owner,event.amount,event.vampires,event.bonds);
      log(p.id+' attacks '+defending+' with '+fights.length+' · '+fights.filter(f=>f.defenders.length).length+' blocked · '+hit+(fast?' first-strike':'')+' damage'+(poison?' · '+poison+' poison':'')+'.');
      if(p.watching && !attackingWalker) {
        text.newWave();
        for(const event of linked.values()) { event.owner.did.gained=true; event.owner.did.gain+=event.amount; text.fire('gain',{p:event.owner,amount:event.amount}); }
        if(lifeLost>0) text.fire('loses',{p:q,amount:lifeLost});
        if(hit>0) text.fire('stung',{p:q,amount:hit});
        if(monarch===q && struck.length && !p.out) crown(p);
        if(q.lead && struck.length && !p.out) seize(p);
        for(const {u,n} of struck) {
          text.fire('hits',{p,unit:u,to:q,amount:n});
          text.fire('struck',{p,unit:u,to:q,amount:n});
          if(p.ring>3 && p.bearer===u) { for(const r of rivals(p)) if(!steady(r)) { p.stats.drained+=3; drain(r,3,'the Ring'); } log('Each opponent loses 3 life to the Ring.'); }
          for(const c of u.equipment.concat(u.auras)) text.fire('wearerHits',{p,unit:u,piece:c,to:q,amount:n},[{q:p,o:{card:c}}]);
        }
        casualties();
        if(p.out || alive().length<2) return;
      }
      for(let i=0;i<copper && !p.out && alive().length>1;i++) {
        const roll=1+Math.floor(p.rnd()*20);
        log(p.id+' rolls '+roll+' with Ancient Copper Dragon.');
        treasure(p,roll,'Ancient Copper Dragon');
      }
      for(const {gear,damage} of rewardsFromGear) if(!p.out && alive().length>1) gearHit(p,q,gear,damage);
      if(fangs && !q.out && !p.out) {
        addPoison(p,q,fangs);
        log(fynn+' gives '+q.id+' '+fangs+' poison counters.');
        checkPoison();
      }
      for(let i=0;i<searches && !p.out && !overflow;i++) {
        const found=findBasics(p,1);
        log(p.id+' searches with Kodama of the West Tree · '+(found||'no basic found')+'.');
      }
      for(let i=0;i<raids && !p.out;i++) {
        treasure(p,1,ragavan);
        if(!q.out) loot.push(...revealFor(q,ragavan));
      }
      if(artifactHit && !p.out) for(const c of p.enchantments) if(c.entry==='network') {
        draw(p,1);
        log(p.id+' draws with '+c.name+'.');
      }
      for(const amount of damages) for(let i=0;i<gnaw && !p.out;i++) treasure(p,amount,'Old Gnawbone');
      if(hits && breakers && !p.out) treasure(p,breakers,breaker);
      for(const card of onHit) select(p,card);
      for(const source of spread) proliferate(p,source);
      if(enhanced && !p.out && alive().length>1) {
        draw(p,exemplars);
        log(p.id+' draws '+exemplars+' with '+kutzil+'.');
      }
      if(hits && alive().length>1) for(const [name,n] of rewards) {
        const amount=Math.min(hits*n,p.library.length);
        if(!amount || p.out || alive().length<2) continue;
        draw(p,amount);
        log(p.id+' draws '+amount+' with '+name+'.');
      }
      if(gloves && !p.out && alive().length>1 && p.library.length) {
        draw(p,Math.min(gloves,p.library.length));
        log(p.id+" draws with Rogue's Gloves.");
      }
      if(elves && alive().length>1) { make(p,elves,'Elf'); log(p.id+' creates '+(elves*tokenFactor(p))+' Elves with Lathril.'); }
      if(snakes && hits && !p.out && alive().length>1) {
        draw(p,hits*snakes);
        log(p.id+' draws '+(hits*snakes)+' with '+frostfang+'.');
      }
      if(toski && hits && alive().length>1) {
        draw(p,hits*toski);
        log(p.id+' draws with Toski for '+hits+' creatures.');
      }
      if(q.out || p.out) break;
    }
  }
  function tapLand(p:Player,name:string,cost:number,needs:number[]=[]) {
    const limit=abilityLimit(p);
    const land=p.sources.find(s=>s.card.name===name && !s.spent);
    if(limit==='all' || (limit==='nonland' && (land?.card.artifact || land?.card.enchantment))) return;
    if(!land) return;
    const pool=available(p).filter(s=>s.card!==land.card);
    const plan=payment(pool,needs,cost);
    if(!plan) return;
    land.spent=true;
    spend(p,pool,plan);
    return land;
  }
  function checkHandSize(p:Player) {
    if(p.board.some(u=>(u.card.name===psychosis || u.card.name===ballista) &&
      (tough(p,u)<=0 || u.damage>=tough(p,u)))) casualties();
  }
  // Woodland changes characteristics in place. It never enters or leaves.
  function useWoodland(p:Player) {
    const land=p.sources.find(s=>s.card.name===woodland && !s.card.proxy && !s.spent && mature.has(s.card));
    if(!land || !delirium(p.graveyard) || p.board.length>=250) return false;
    const model=modelFor(p,land.card);
    if(!model) return false;
    const pool=available(p).filter(s=>s!==land && s.original!==land);
    const plan=payment(pool,[16,16],4);
    if(!plan) return false;
    spend(p,pool,plan);
    p.sources.splice(p.sources.indexOf(land),1);
    p.lands--;
    shedAuras(p,land.card);
    const card=asCopy(land.card,model);
    p.board.push({controller:p,identity:p.identity,auras:[],equipment:[],card,token:false,sick:false,tapped:false,
      damage:0,plus:0,...markers.get(land.card),boost:0,defense:0,fatal:false,trample:false});
    log(p.id+' activates '+woodland+' to copy '+model.name+' until end of turn.');
    casualties();
    return true;
  }
  function endCopies(p:Player) {
    for(const u of p.board.slice()) {
      const card=u.card.front;
      if(!card || ![woodland,mirror].includes(card.name)) continue;
      p.board.splice(p.board.indexOf(u),1);
      p.loose.push(...u.equipment.splice(0));
      for(const aura of u.auras.splice(0)) dropAura(p,aura);
      if(card.name===woodland) {
        markers.set(card,{plus:u.plus,durable:u.durable});
        p.lands++;
      }
      p.sources.push({card,colors:card.colors,amount:1,spent:u.tapped});
      log(p.id+' ends the copy of '+u.card.name+' and restores '+card.name+(u.tapped?' tapped.':' untapped.'));
    }
  }
  function useBridge(p:Player,canLand:boolean) {
    const source=p.sources.find(s=>s.card.name===mosswort && !s.spent && hidden.has(s.card));
    if(!source || strength(p)<10) return;
    const c=hidden.get(source.card)!;
    if(c.proxy || !p.exile.includes(c) || (c.kind==='land'?!canLand:!alternateCost(c))) return;
    const pool=available(p).filter(s=>s.card!==source.card);
    const plan=payment(pool,[16],1);
    if(!plan) return;
    spend(p,pool,plan);
    source.spent=true;
    if(c.kind==='land') {
      p.exile.splice(p.exile.indexOf(c),1);
      putLand(p,c,false,mosswort);
      landPlayed(p);
    } else if(!cast(p,undefined,false,{card:c,owner:p,source:mosswort})) return;
    hidden.delete(source.card);
    return c.kind==='land'?'land':'spell';
  }
  function useLibrary(p:Player,canLand:boolean) {
    if(p.library.length<2) return false;
    const item=p.artifacts.find(c=>c.name===divining && !usedTop.has(c));
    if(item) {
      if(!inspected.has(item)) {
        const pool=available(p), plan=payment(pool,[],1);
        if(plan) {
          spend(p,pool,plan);
          arrangeTop(p,'order',3);
          inspected.add(item);
          log(p.id+' orders the top three with '+divining+'.');
        }
      }
      if(inspected.has(item) && !tappedArtifacts.has(item) &&
          (p.library[0].kind!=='land' || canLand || hasEngine(p,citadel) || hasEngine(p,forge))) {
        usedTop.add(item);
        tappedArtifacts.add(item);
        draw(p,1);
        p.artifacts.splice(p.artifacts.indexOf(item),1);
        p.library.unshift(item);
        log(p.id+' draws a card and returns '+divining+' to the library.');
        return true;
      }
    }
    const foundry=p.artifacts.find(c=>c.name===forge && !tappedArtifacts.has(c));
    if(foundry && !steady(p) && p.life>5 && !forgeSpell(p.library[0])) {
      tappedArtifacts.add(foundry);
      p.life--;
      const card=p.library.shift()!;
      p.exile.push(card);
      log(p.id+' pays 1 life to exile '+card.name+' with '+forge+'.');
      return true;
    }
    if(p.treasures && triggerCount(p,breaker) && !exchanged.has(p)) {
      exchanged.add(p);
      loseTreasure(p);
      p.stats.sacrifices++;
      batTriggers(p,1);
      if(!p.out) impulse(p,1,breaker);
      return true;
    }
    return false;
  }
  function useEngines(p:Player) {
    const fortress=p.artifacts.find(c=>c.name===citadel && !tappedArtifacts.has(c));
    if(fortress && rivals(p).some(q=>q.life<=10 && !steady(q))) {
      const coins=Math.min(10,p.treasures);
      const refs=objects(p,false,[p]).filter(t=>t.card && !t.card.cmd && t.card!==fortress)
        .sort((a,b)=>a.score-b.score).slice(0,10-coins);
      if(refs.length+coins===10) {
        tappedArtifacts.add(fortress);
        const units=refs.flatMap(t=>t.unit?[{p,u:t.unit}]:[]);
        for(let i=0;i<coins;i++) loseTreasure(p);
        for(const ref of refs) if(!ref.unit) ref.take!('graveyard');
        p.stats.sacrifices+=10;
        casualties(units);
        batTriggers(p,coins+units.filter(x=>x.u.token).length+refs.filter(t=>t.card?.kind==='resource').length);
        if(!p.out) for(const q of rivals(p)) drain(q,10,citadel);
        log(p.id+' sacrifices ten nonland permanents with '+citadel+' · each opponent loses 10 life.');
        return true;
      }
    }
    if(p.life>50 && p.artifacts.some(c=>c.name===reservoir)) {
      const q=targetable(p).filter(q=>q.life<=50).sort((a,b)=>b.life-a.life)[0];
      if(q) {
        p.life-=50;
        scorch(p,q,50,reservoir,{kind:'artifact' as Piece['kind'],printedColors:0});
        log(p.id+' pays 50 life to deal 50 damage to '+q.id+' with '+reservoir+'.');
        return true;
      }
    }
    const item=p.artifacts.find(c=>c.name===idol && !tappedArtifacts.has(c));
    if(item && p.stats.tokens>p.startingTokens && p.library.length) {
      tappedArtifacts.add(item);
      draw(p,1);
      log(p.id+' draws with '+idol+'.');
      return true;
    }
    return false;
  }
  function maxPayable(pool:Source[],needs:number[],base:number,step:number) {
    let lo=0,hi=Math.floor((pool.reduce((n,s)=>n+capacity(s),0)-base)/step);
    while(lo<hi) {
      const mid=Math.ceil((lo+hi)/2);
      if(payment(pool,needs,Math.max(0,base+mid*step))) lo=mid;
      else hi=mid-1;
    }
    return lo;
  }
  function destroyLand(p:Player) {
    for(const s of p.sources) {
      const name=s.card.name, cost=removalLands.get(name);
      if(s.spent || cost===undefined) continue;
      const foes=rivals(p);
      if(name===edge && !foes.some(q=>q.lands>=4)) continue;
      const target=objects(p,false,foes,true).filter(t=>t.card?.kind==='land' &&
        (!t.card.basic || name===stripMine || name===quarter) && !hiddenPermanent(t) && !indestructible(t))
        .sort((a,b)=>Number(a.card!.basic)-Number(b.card!.basic) || b.q.lands-a.q.lands ||
          Number(b.card!.legendary)-Number(a.card!.legendary))[0];
      if(!target || !tapLand(p,name,cost)) continue;
      takeSource(p,s,'graveyard');
      p.stats.sacrifices++;
      log(p.id+' sacrifices '+name+' targeting '+target.q.id+'’s '+target.name+'.');
      guardPermanent(p,target,true);
      if(p.out || target.q.out || hiddenPermanent(target) || alive().length<2) return true;
      if(!indestructible(target)) {
        target.take!('graveyard');
        log(name+' destroys '+target.name+'.');
      }
      const recipients=name===fieldRuin?alive():name===demolition?[target.q,p]:name===quarter?[target.q]:[];
      const found:{q:Player;land:Piece}[]=[];
      for(const q of recipients) {
        const [land]=searchLands(q,1,true,landWeight(q));
        if(!land) continue;
        q.stats.searched++;
        source(q,land,rivals(q).length);
        found.push({q,land});
        log(q.id+' finds '+land.name+' with '+name+'.');
      }
      // Finish the searches before resolving landfall triggers.
      for(const {q,land} of found) if(!q.out) { selectionLand(q,land); landfall(q,land); }
      casualties();
      return true;
    }
    return false;
  }
  function spendLandAbilities(p:Player) {
    for(const land of p.sources) {
      if(land.spent || land.card.kind!=='land' || land.card.proxy) continue;
      const {name,entry}=land.card;
      const tap=(cost:number,needs:number[]=[])=>tapLand(p,name,cost,needs);
      const sacrificeSource=()=>{
        takeSource(p,land,'graveyard');
        p.stats.sacrifices++;
      };
      if(entry==='wilds' && p.library.some(c=>c.basic) && tap(4,[16])) {
        sacrificeSource();
        const found=findBasics(p,2);
        log(p.id+' sacrifices '+name+' and finds '+found+'.');
        return true;
      }
      if(entry==='escape' && !p.board.some(u=>ready(p,u) && power(p,u)<=2 && !has(u,'shroud') &&
        rivals(p).some(q=>q.board.some(b=>!b.tapped))) && p.library.some(c=>c.basic) && tap(0)) {
        sacrificeSource();
        const found=findBasics(p,1);
        log(p.id+' sacrifices '+name+' and finds '+found+'.');
        return true;
      }
      if(entry==='ardenvale' && tap(4,[1,1])) {
        createBodies(p,1,{...creatureToken('Human',1,''),white:true,printedColors:1});
        log(p.id+' creates a Human with '+name+'.');
        return true;
      }
      if(entry==='air' && p.board.length && tap(4,[1])) {
        for(const u of p.board) grow(p,u);
        log(p.id+' puts counters on its team with '+name+'.');
        return true;
      }
      if(entry==='oran') {
        const green=(q:Player)=>q.board.filter(u=>arrived.has(u) && ((u.card.printedColors??0)&16));
        if(green(p).length && tap(0)) {
          for(const q of alive()) for(const u of green(q)) grow(q,u);
          log(p.id+' puts counters on green creatures that entered this turn with '+name+'.');
          return true;
        }
      }
      if(entry==='nest') {
        const legal=p.board.filter(u=>!has(u,'shroud'));
        const afflicted=legal.find(u=>u.plus<0);
        const enemy=rivals(p).flatMap(q=>q.board.filter(u=>!has(u,'shroud') && !has(u,'hexproof')).map(u=>({q,u})))
          .sort((a,b)=>tough(a.q,a.u)-tough(b.q,b.u))[0];
        if(afflicted && enemy && tap(1)) {
          afflicted.plus++;
          enemy.u.plus-=counterFactor(enemy.q);
          log(p.id+' moves a −1/−1 counter to '+enemy.u.card.name+' with '+name+'.');
          casualties();
          return true;
        }
        const pick=legal.filter(u=>ready(p,u) && !has(u,'defender')).sort((a,b)=>power(p,b)-power(p,a))[0];
        const from=legal.find(u=>u!==pick && u.plus>0 && tough(p,u)>u.damage+1 && (!ready(p,u) || has(u,'defender')));
        if(pick && from && tap(1)) {
          from.plus--; grow(p,pick);
          log(p.id+' moves a +1/+1 counter from '+from.card.name+' to '+pick.card.name+' with '+name+'.');
          return true;
        }
      }
      if(entry==='minamo') {
        const pick=p.board.find(u=>u.card.legendary && u.tapped && !u.sick && !has(u,'shroud') && !has(u,'defender'));
        if(pick && tap(1,[2])) {
          pick.tapped=false;
          log(p.id+' untaps '+pick.card.name+' with '+name+'.');
          return true;
        }
      }
      if(entry==='port') {
        const expend=p.board.find(u=>u.token && power(p,u)<=1 && (u.tapped || u.sick));
        if(expend && p.library.length>1 && tap(2)) {
          sacrifice(p,expend,name);
          if(!p.out) draw(p,1);
          log(p.id+' draws with '+name+'.');
          return true;
        }
        if(p.life>4 && !steady(p) && tap(3)) {
          p.life--;
          createBodies(p,1,{...creatureToken('Fish',1,''),printedColors:2});
          log(p.id+' pays 1 life and creates a Fish with '+name+'.');
          return true;
        }
        if(tap(4)) { treasure(p,1,name); return true; }
      }
      if(!p.library.length) continue;
      if(entry==='coliseum' && !protectedPlayers.has(p) && p.graveyard.length>=7 && p.library.length>3 && tap(1,[2])) {
        sacrificeSource();
        draw(p,3);
        if(!p.out) selectCards(p,false,3);
        log(p.id+' draws three and discards three with '+name+'.');
        return true;
      }
      if(entry==='horizon' && p.lands>=5 && tap(1)) {
        sacrificeSource();
        draw(p,1);
        log(p.id+' sacrifices '+name+' to draw a card.');
        return true;
      }
      if(entry==='enclave' && p.board.some(u=>power(p,u)>=4) && tap(3)) {
        draw(p,1);
        log(p.id+' draws with '+name+'.');
        return true;
      }
      if(entry==='loch' && p.life>p.hand.length+2 && tap(3,[4,4])) {
        draw(p,1);
        const n=p.hand.length;
        if(!p.out) drain(p,n,name);
        log(p.id+' draws with '+name+' and loses '+n+' life.');
        return true;
      }
    }
    return false;
  }
  function utilityMana(p:Player) {
    if(spendLandAbilities(p)) return true;
    if(destroyLand(p)) return true;
    const live=(name:string)=>p.sources.some(s=>!s.spent && s.card.name===name);
    if(live(karnLand) && (p.walkers.length || p.board.some(u=>u.plus>0) ||
        rivals(p).some(q=>q.poison || q.board.some(u=>u.plus<0))) && tapLand(p,karnLand,4)) {
      proliferate(p,karnLand);
      return true;
    }
    if(live(fair) && artifactCount(p)>=3) {
      const found=p.library.filter(c=>c.artifact && !c.proxy && c.cost<=p.lands+2)
        .sort((a,b)=>b.cost-a.cost || a.name.localeCompare(b.name,'en'))[0];
      const land=found && tapLand(p,fair,4);
      if(land && found) {
        takeSource(p,land,'graveyard');
        p.stats.sacrifices++;
        p.library.splice(p.library.indexOf(found),1);
        p.hand.push(found);
        p.library=shuffle(p.library,p.rnd);
        p.stats.searched++;
        log(p.id+' sacrifices '+fair+' and reveals '+found.name+' for its hand.');
        return true;
      }
    }
    if(live(cave)) {
      const weight=landWeight(p);
      const target=p.library.filter(c=>c.kind==='land' && !c.proxy &&
        !['basicFetch','passage','fetch','vista','bounceLand'].includes(c.entry) && c.name!==cave &&
        (!c.legendary || !p.sources.some(s=>s.card.name===c.name)))
        .sort((a,b)=>Number(a.basic)-Number(b.basic) || weight(b)-weight(a) || a.name.localeCompare(b.name,'en'))[0];
      const land=target && tapLand(p,cave,3);
      if(land && target) {
        takeSource(p,land,'graveyard');
        p.stats.sacrifices++;
        p.library.splice(p.library.indexOf(target),1);
        p.library=shuffle(p.library,p.rnd);
        p.stats.searched++;
        putLand(p,target,false,cave,true);
        return true;
      }
    }
    if(p.lands>=5 && live(treasureVault)) {
      const mana=available(p).filter(s=>s.card?.name!==treasureVault);
      const x=maxPayable(mana,[],0,2);
      const land=x>=2 && tapLand(p,treasureVault,2*x);
      if(land) {
        takeSource(p,land,'graveyard');
        p.stats.sacrifices++;
        const n=createTreasure(p,x);
        log(p.id+' sacrifices '+treasureVault+' for '+n+' Treasures (X = '+x+').');
        return true;
      }
    }
    const aura=p.enchantments.find(c=>c.name===haven);
    if(aura && p.lands>=4) {
      const pool=available(p), plan=payment(pool,[16],5);
      if(plan) {
        spend(p,pool,plan);
        p.enchantments.splice(p.enchantments.indexOf(aura),1);
        p.landLinks.delete(aura);
        leave(p,aura);
        p.stats.sacrifices++;
        token(p,'Wolf',2);
        log(p.id+' sacrifices '+haven+' to create a Wolf.');
        return true;
      }
    }
    return false;
  }
  function useResource(p:Player) {
    if(abilityLimit(p)!=='none') return false;
    const usable=(c:Piece)=>c.kind==='resource' && !tappedArtifacts.has(c);
    const item=p.artifacts.find(c=>usable(c) && c.name==='Clue' && p.library.length) ??
      p.artifacts.find(c=>usable(c) && c.name==='Food' && p.life<(!p.plain && p.board.some(u=>/Sacrifice a Food/i.test(u.card.said ?? ''))?12:40) && !steady(p));
    if(!item) return false;
    const pool=available(p).filter(s=>!s.treasure && !s.lifeCost && !s.pain && s.food!==item);
    const plan=payment(pool,[],2);
    if(!plan) return false;
    spend(p,pool,plan);
    p.artifacts.splice(p.artifacts.indexOf(item),1);
    p.stats.sacrifices++;
    batTriggers(p,1);
    if(item.name==='Clue') draw(p,1);
    else gainLife(p,3);
    log(p.id+' sacrifices a '+item.name+(item.name==='Clue'?' to draw.':' to gain 3 life.'));
    return true;
  }
  function spareMana(p:Player) {
    for(const u of p.board) {
      const key=u.card.entry;
      if(key==='analyst' && p.graveyard.some(c=>c.kind==='land')) {
        const pool=available(p), plan=tribalPayment(p,pool,u.card,[16],4,true);
        if(!plan) continue;
        spend(p,pool,plan);
        sacrifice(p,u,u.card.name);
        if(!p.out) reclaimLands(p,u.card.name);
        return true;
      }
      if(key!=='goose' && key!=='incubation' && key!=='hart') continue;
      if(key==='goose' && !ready(p,u)) continue;
      if(key==='incubation' && u.plus>0) continue;
      if(key==='hart' && !p.library.some(c=>c.basic)) continue;
      const pool=available(p).filter(s=>key!=='goose' || s.unit!==u);
      const plan=tribalPayment(p,pool,u.card,key==='goose'?[16]:key==='incubation'?[16,16]:[],key==='goose'?2:key==='incubation'?5:3,true);
      if(!plan) continue;
      spend(p,pool,plan);
      if(key==='goose') {
        u.tapped=true;
        makeFood(p,u.card.name);
      } else if(key==='hart') {
        sacrifice(p,u,u.card.name);
        if(!p.out) log(p.id+' finds '+findBasics(p,2)+' with Burnished Hart.');
      } else {
        u.plus+=growthAmount(p)+2*growthFactor(p);
        log(p.id+' adapts Incubation Druid.');
      }
      return true;
    }
    for(const s of p.sources) if(s.card.entry==='hourClock') {
      const pool=available(p),plan=payment(pool,[2],3);
      if(plan) { spend(p,pool,plan); hour(p,s.card); return true; }
    }
    if(p.artifacts.length && useResource(p)) return true;
    const machine=p.board.find(u=>u.card.name===ballista && !u.card.proxy);
    if(machine) {
      const pool=available(p), plan=payment(pool,[],4);
      if(plan) {
        spend(p,pool,plan);
        grow(p,machine);
        log(p.id+' pays 4 to add a counter to '+ballista+'.');
        return true;
      }
    }
    const snake=p.graveyard.find(c=>c.name===fanatic && !c.proxy);
    if(snake) {
      const pool=available(p), plan=payment(pool,[16,16],4);
      if(plan) {
        spend(p,pool,plan);
        p.graveyard.splice(p.graveyard.indexOf(snake),1);
        p.exile.push(snake);
        graveExit(p,[snake]);
        createBodies(p,1,{...snake,cmd:false,p:4,t:4,printedColors:4,black:true,white:false,
          subtypes:[...snake.subtypes,'Zombie'],needs:[],cost:0});
        log(p.id+' eternalizes '+fanatic+' as a 4/4 black Zombie.');
        return true;
      }
    }
    if(utilityMana(p)) return true;
    if(count(p,konrad) && abilityLimit(p)==='none' && p.library.length>3) {
      const pool=available(p).filter(s=>!s.treasure && !s.lifeCost && !s.pain);
      const plan=payment(pool,[4],2);
      if(plan) {
        spend(p,pool,plan);
        log(p.id+' activates '+konrad+' · each player mills one.');
        for(const q of alive()) p.stats.milled+=mill(q,1);
        return true;
      }
    }
    const mask=p.artifacts.find(c=>c.name===nexus && !tappedNexus.has(c));
    if(mask) {
      const pool=available(p), plan=payment(pool,[],3);
      if(plan) {
        spend(p,pool,plan);
        tappedNexus.add(mask);
        createBodies(p,1,{...creatureToken('Shapeshifter',2,'changeling'),printedColors:2});
        log(p.id+' activates Maskwood Nexus for a Shapeshifter.');
        return true;
      }
    }
    const map=p.artifacts.find(c=>c.name===mapName);
    if(map && p.library.length) {
      const pool=available(p), plan=payment(pool,[],2);
      if(plan) {
        spend(p,pool,plan);
        p.artifacts.splice(p.artifacts.indexOf(map),1);
        leave(p,map);
        p.stats.sacrifices++;
        const lands=searchLands(p,1,false,landWeight(p));
        p.hand.push(...lands);
        p.stats.searched+=lands.length;
        log(p.id+' sacrifices Expedition Map and finds '+(lands[0]?.name??'no land')+'.');
        return true;
      }
    }
    if(p.graveyard.length) for(const name of [ruin,academy,hall]) {
      if(!p.sources.some(s=>s.card.name===name && !s.spent)) continue;
      const card=recoveryCard(p,name);
      if(!card) continue;
      const land=tapLand(p,name,2,name===academy?[2]:name===hall?[1]:[]);
      if(!land) continue;
      if(name===ruin) {
        takeSource(p,land,'graveyard');
        p.stats.sacrifices++;
        const note=recover(p,land.card,[card],false);
        log(p.id+' sacrifices Buried Ruin'+note+'.');
      } else recoverTop(p,card,name);
      return true;
    }
    const itemIdol=p.artifacts.find(c=>c.name===idol && !tappedArtifacts.has(c));
    if(itemIdol) {
      const pool=available(p), plan=payment(pool,[],8);
      if(plan) {
        spend(p,pool,plan);
        p.artifacts.splice(p.artifacts.indexOf(itemIdol),1);
        leave(p,itemIdol);
        p.stats.sacrifices++;
        createBodies(p,1,{...creatureToken('Eldrazi',10,''),printedColors:0});
        log(p.id+' sacrifices '+idol+' for a 10/10 Eldrazi.');
        return true;
      }
    }
    if(triggerCount(p,vito) && p.board.some(u=>ready(p,u) && !has(u,'defender') && !has(u,'lifelink') && !u.linked)) {
      const pool=available(p), plan=tribalPayment(p,pool,p.board.find(u=>u.card.name===vito)!.card,[4,4],5,true);
      if(plan) {
        spend(p,pool,plan);
        for(const u of p.board) u.linked=true;
        log(p.id+' grants lifelink with '+vito+'.');
        return true;
      }
    }
    const group=()=>all.slice(active).concat(all.slice(0,active)).filter(q=>!q.out);
    if(count(p,mastermind) && p.library.length>all.length) {
      const pool=available(p), plan=tribalPayment(p,pool,p.board.find(u=>u.card.name===mastermind)!.card,[2],4,true);
      if(plan) {
        spend(p,pool,plan);
        log(p.id+' activates '+mastermind+' · each player draws.');
        drawTogether(group(),1);
        return true;
      }
    }
    if(p.library.length && tapLand(p,sanitarium,2)) {
      log(p.id+' activates '+sanitarium+' · each player draws and discards.');
      drawTogether(group(),1,true);
      for(const q of alive()) checkHandSize(q);
      return true;
    }
    if(rivals(p).some(q=>q.graveyard.length>=Math.max(2,p.graveyard.length+1))) {
      const grounds=tapLand(p,'Scavenger Grounds',2);
      if(grounds) {
        takeSource(p,grounds,'graveyard');
        p.stats.sacrifices++;
        const n=alive().reduce((total,q)=>total+clearGrave(q),0);
        log(p.id+' sacrifices Scavenger Grounds and exiles '+n+' cards from all graveyards.');
        return true;
      }
    }
    const item=p.artifacts.find(c=>c.name===bauble);
    if(item) {
      const pool=available(p), plan=payment(pool,[],2);
      if(plan) {
        spend(p,pool,plan);
        p.artifacts.splice(p.artifacts.indexOf(item),1);
        leave(p,item);
        p.stats.sacrifices++;
        const found=findBasics(p,1);
        log(p.id+' sacrifices '+bauble+' · '+(found||'no basic found')+'.');
        return true;
      }
    }
    if(!p.library.length) return false;
    const archive=p.sources.find(s=>s.card.name==='Hedron Archive' && !s.spent);
    if(archive && p.hand.length<=2 && p.library.length>=2 && tapLand(p,'Hedron Archive',2)) {
      takeSource(p,archive,'graveyard');
      p.stats.sacrifices++;
      draw(p,2);
      log(p.id+' sacrifices Hedron Archive and draws two.');
      return true;
    }
    const life=[1,2,4,8,16].filter(bit=>p.identity&bit).length;
    if(p.life>life && p.sources.some(s=>s.card.name==='War Room' && !s.spent)) {
      const pool=available(p).filter(s=>s.card?.name!=='War Room');
      const plan=payment(pool,[],3);
      if(plan && p.life>life+(plan.life??0)) {
        spend(p,pool,plan);
        p.sources.find(s=>s.card.name==='War Room' && !s.spent)!.spent=true;
        p.life-=life;
        draw(p,1);
        log(p.id+' pays '+life+' life to draw with War Room.');
        return true;
      }
    }
    return false;
  }
  function landscape(p:Player) {
    const land=tapLand(p,'Myriad Landscape',2);
    if(!land) return;
    takeSource(p,land,'graveyard');
    p.stats.sacrifices++;
    const basics=p.library.filter(c=>c.basic && c.kind==='land');
    const first=basics.find((a,i)=>basics.some((b,j)=>i!==j && (a.typed & b.typed & 31)))??basics[0];
    const second=first && basics.find(b=>b!==first && (first.typed & b.typed & 31));
    const found=second?[first,second]:first?[first]:[];
    for(const c of found) {
      p.library.splice(p.library.indexOf(c),1);
      source(p,c,rivals(p).length,true);
    }
    p.library=shuffle(p.library,p.rnd);
    p.stats.searched+=found.length;
    log(p.id+' sacrifices Myriad Landscape · '+(found.map(c=>c.name).join(' and ')||'no basic land')+' · '+found.length+' tapped.');
    for(let i=0;i<found.length && !p.out;i++) landfall(p);
  }
  function landWeight(p:Player) {
    const needed=p.command.concat(p.hand).flatMap(c=>c.needs);
    return (c:Piece)=>{
      let colors=c.colors;
      const pair=filters.get(c.name);
      if(pair && p.sources.some(s=>s.colors&pair)) colors|=pair;
      if(c.name===coffers && (p.lands>=3 || (landTypes(p)&4))) colors=4;
      if(c.entry==='reflect') colors=potential(p,globalTypes());
      if(c.entry==='industry' && !artifactCount(p)) colors=32;
      if(c.entry==='tainted' && !((p.types|landTypes(p))&4)) colors=32;
      if(c.entry.startsWith('verge') && !((p.types|landTypes(p))&colors)) colors=Number(c.entry.slice(5));
      return needed.reduce((n,bit)=>n+((colors&bit)?1/(1+p.sources.filter(s=>s.colors&bit).length):0),0);
    };
  }
  // Cycling uses a card in hand and skips the spell stack. Keep early land drops.
  /** Cycling discards the card, and is its own thing to care about. */
  function cycled(p:Player,c:Piece) {
    if(!p.watching || p.out) return;
    text.fire('discard',{p,piece:c});
    if(c.prog?.triggers.some(t=>t.on==='cycled' && t.self)) text.fire('cycled',{p,piece:c},[{q:p,o:{card:c}}],true);
    text.fire('cycled',{p,piece:c});
  }
  function cycleSpell(p:Player) {
    if(p.library.length<2) return false;
    for(const card of p.hand) {
      const own1=p.scripted && all.some(q=>!q.out && ruled(q,'nocycle' as never))?undefined:card.cycle ?? (p.scripted?lentCycling(p,card):undefined), cost=own1 && !p.did.wheeled && p.scripted && ruled(p,'cycleFree')?{...own1,cost:0,needs:[]}:own1 && p.scripted && ruled(p,'cheapCycle')?{...own1,cost:Math.max(own1.needs.length,own1.cost-2*ruled(p,'cheapCycle'))}:own1;
      if(!cost || card.proxy) continue;
      const pool0=available(p); let big=0; if(card.cycleX) { for(let k=Math.min(20,p.sources.length);k>1 && !big;k--) if(payment(pool0,cost.needs,cost.cost+k*card.cycleX)) big=k; if(!big) continue; }
      // Some do something when they're cycled, and that can be worth more than the card.
      const perk=card.prog?.triggers.filter(t=>t.on==='cycled' && t.self).reduce((n,t)=>n+text.total(t.effects,p,{card,x:big}),0) ?? 0;
      if((card.cost<=p.lands+1 || p.lands>4) && !(perk>2.5 && (card.cost>p.lands || perk>card.cost))) continue;
      const land=cost.land?p.library.filter(x=>x.kind==='land' && (cost.land!<0?x.basic:!!(x.typed&cost.land!)))
        .sort((a,b)=>landWeight(p)(b)-landWeight(p)(a))[0]:undefined;
      if(cost.land && !land) continue;
      const pool=available(p), plan=payment(pool,cost.needs,cost.cost+big*(card.cycleX ?? 0));
      if(!plan) continue;
      spend(p,pool,plan); p.did.wheeled=true; if(big) chosenX.set(card,big);
      p.hand.splice(p.hand.indexOf(card),1);
      leave(p,card);
      if(land) {
        p.hand.push(...p.library.splice(p.library.indexOf(land),1));
        p.library=shuffle(p.library,p.rnd);
        p.stats.searched++;
      } else draw(p,1);
      log(p.id+' cycles '+card.name+(land?' for '+land.name:' to draw a card')+'.');
      cycled(p,card);
      return true;
    }
    return false;
  }
  function cycleLand(p:Player) {
    const c=p.hand.find(x=>x.entry==='basicCycle' && p.lands>0 &&
      p.hand.concat(p.command).some(y=>y.needs.some(bit=>!(bit&32) && !p.sources.some(s=>s.colors&bit)))) ??
      p.hand.find(x=>p.lands>=5 && ['cycle1','cycle2','cycle3','cycleColor'].includes(x.entry));
    if(!c || !p.library.length) return false;
    const basic=c.entry==='basicCycle';
    const pool=available(p), plan=payment(pool,c.entry==='cycleColor'?[c.colors]:[],basic || c.entry==='cycleColor'?1:Number(c.entry.slice(5)));
    if(!plan) return false;
    spend(p,pool,plan);
    p.hand.splice(p.hand.indexOf(c),1);
    leave(p,c);
    if(basic) {
      const weight=landWeight(p);
      const chosen=p.library.filter(x=>x.basic && x.kind==='land').sort((a,b)=>weight(b)-weight(a))[0];
      if(chosen) {
        p.library.splice(p.library.indexOf(chosen),1);
        p.hand.push(chosen);
        p.stats.searched++;
      }
      p.library=shuffle(p.library,p.rnd);
      log(p.id+' cycles '+c.name+' · '+(chosen?'reveals '+chosen.name+' and puts it in hand':'no basic found')+'.');
    } else {
      draw(p,1);
      log(p.id+' cycles '+c.name+' and draws a card.');
    }
    cycled(p,c);
    return true;
  }
  function playLand(p:Player,spiral=false) {
    if(p.puppet) return false;
    const weight=landWeight(p);
    function acceleration(c:Piece) {
      if(c.entry==='tron') return 3;
      if(c.entry.startsWith('district')) return 2;
      if(c.entry==='lotus' && p.lands<2) return -100;
      if(c.entry==='sokenzan') return -100;
      if(c.name===beacon && p.command.some(x=>commandTax(p,x)>0)) return 5;
      if(c.name===coffers && swampCount(p,landTypes(p),false)>=3) return 5;
      if(c.name===stronghold && swampCount(p,landTypes(p),true)>=5) return 5;
      if(c.name===nykthos && p.lands>=2) {
        const cards=permanents(p);
        if(hues.some(bit=>devotionTo(cards,bit)>=4)) return 5;
      }
      return 0;
    }
    const mirrored=(c:Piece)=>p.lands>0 && c.prog?.triggers.some(t=>t.effects.some(e=>e.do==='mirrorLand'))?20:0;
    const score=(c:Piece)=>weight(c)+mirrored(c)+acceleration(c)-
      (c.name===coffers && p.lands<2 && !(landTypes(p)&4)?50:0)-(c.entry==='bounceLand' && !p.lands?200:0)-
      (['filter','cradle','reflect'].includes(c.entry) && !p.lands?50:0)-([boseiju,otawara,takenuma,eiganjo].includes(c.name)?100:0);
    const candidates:Piece[]=[];
    const top=p.library[0];
    if(!spiral && top && top.kind==='land' && (hasEngine(p,citadel) || ruled(p,'topLands') || (!!top.snow && ruled(p,'topSnow')))) candidates.push(top);
    const usable=spiral?p.hand:playableExile(p).concat(p.scripted && ruled(p,'frenzy')?[]:p.hand);
    // Permission changes the zone, never the number of land plays. Growth
    // Spiral only puts a land from hand onto the battlefield.
    if(!spiral && (ruled(p,'graveLands') || hasEngine(p,'Crucible of Worlds') ||
      p.board.some(u=>u.card.entry==='excavator' || u.card.entry==='icetill'))) usable.push(...p.graveyard);
    else if(!spiral && p.scripted) usable.push(...text.graveLands(p));
    for(const c of usable) {
      if(c.name==='Glimmervoid' && !p.plain && !artifactCount(p)) continue; // It wouldn't last the turn.
      if(c.kind==='land') {
        candidates.push(c);
        if(c.back && !spiral) candidates.push(otherLand(c));
      } else if(c.back && !spiral) {
        const back=otherLand(c);
        const fixes=p.command.concat(p.hand).some(x=>x!==c && x.needs.some(bit=>
          (back.colors&bit) && !p.sources.some(s=>s.colors&bit)));
        if(fixes || p.lands<3 || (p.lands<c.cost && !payment(available(p),c.needs,c.cost))) candidates.push(back);
      }
    }
    // A land that comes in tapped goes down on a turn that has no use for the mana.
    const slow=(c:Piece)=>{ if(c.proxy || c.kind!=='land') return false; if(slowed(p,c)) return true; const t=c.prog?.tapped; if(t) return t==='pay'?false:t===true || (t==='late'?p.lands>=2:!holds(p,t,c)); if(c.entry==='reveal') return !p.hand.some(x=>x!==c && x.kind==='land' && (x.typed&c.colors)); return arrivesTapped(p,c,rivals(p).length,p.lands?landTypes(p):0); };
    const hurry=!p.plain && !spiral && candidates.some(slow) && candidates.some(c=>!slow(c))?(()=>{
      const now=available(p), fits2=(more:Source[])=>{ let best=0; for(const c of p.command.concat(p.hand)) if(!['land','idle',...counterKinds,...reactions].includes(c.kind) && c.cost>best && payment(now.concat(more),c.needs,discounted(p,c,c.cost+commandTax(p,c)))) best=c.cost; return best; };
      const quick=candidates.filter(c=>!slow(c)).reduce((k,c)=>k|(c.colors||32),0); return fits2([{colors:quick,amount:1,spent:false}])>fits2([])?-1:1; })():0;
    const priority=(x:Piece)=>priority0(x)+(hurry && slow(x)?hurry*3:0);
    const priority0=(x:Piece)=>{
      if(x===top) return score(x)+4;
      if(!spiral && p.graveyard.includes(x.front??x)) return score(x)+5;
      if(!x.front || x.front.kind==='land') return score(x)+(access.has(x.front??x)?3:0);
      const urgent=p.command.concat(p.hand).some(c=>c!==x.front && c.cost<=p.lands+1 &&
        c.needs.some(bit=>(x.colors&bit) && !p.sources.some(s=>s.colors&bit)));
      return score(x)+(urgent?4:-4);
    };
    const land=candidates.sort((a,b)=>priority(b)-priority(a))[0];
    if(land) {
      const card=land.front??land;
      const pile=card===top?p.library:p.exile.includes(card)?p.exile:p.graveyard.includes(card)?p.graveyard:p.hand;
      pile.splice(pile.indexOf(card),1);
      if(pile===p.exile) { access.delete(card); if(p.watching) text.fire('exilePlay',{p,piece:card}); }
      if(pile===p.graveyard) {
        p.stats.recovered++;
        graveExit(p,[card]);
        log(p.id+' plays '+land.name+' from the graveyard.'); if(p.scripted && !ruled(p,'graveLands')) text.landed(p,card);
      }
      else if(pile!==p.hand) log(p.id+' plays '+land.name+(pile===p.library?' from the library':' from exile')+'.');
      if(pile===p.hand) handLand.add(card); else handLand.delete(card);
      text.playing.set(p,land); putLand(p,land,spiral); text.playing.delete(p);
      if(!spiral) landPlayed(p);
      return true;
    }
    return false;
  }
  function landPlayed(p:Player) {
    for(const q of rivals(p)) for(let n=copies(q,'Burgeoning');n>0 && !q.out;n--) {
      const land=q.hand.find(c=>c.kind==='land' && (c.entry!=='bounceLand' || q.lands));
      if(!land) break;
      q.hand.splice(q.hand.indexOf(land),1);
      putLand(q,land,false,'Burgeoning');
    }
  }
  const pendingFetch=new Set<Piece>();
  function resolveFetch(p:Player,s:Player['sources'][number]):string {
    if(p.scripted && !p.seeking) { const got=curbed(p,()=>resolveFetch2(p,s),''); if(got===''){ takeSource(p,s,'graveyard'); return ' for nothing'; } return got; }
    return resolveFetch2(p,s);
  }
  function resolveFetch2(p:Player,s:Player['sources'][number]):string {
    const land=s.card;
    if(land.entry==='basicFetch' || land.entry==='passage') {
      takeSource(p,s,'graveyard');
      p.stats.sacrifices++;
      return ' → '+(findBasics(p,1,false,0,land.entry!=='passage' || p.lands<3)||'no basic land found');
    }
    const weight=landWeight(p);
    const options=p.library.filter(c=>c.kind==='land' && (land.entry==='vista'?c.basic:!!(land.colors & c.typed)));
    const found=options.sort((a,b)=>weight(b)-weight(a))[0];
    if(!found || p.life<=1 || steady(p)) return ' · uncracked';
    takeSource(p,s,'graveyard');
    p.stats.sacrifices++;
    p.stats.searched++;
    p.life--;
    p.library.splice(p.library.indexOf(found),1);
    p.library=shuffle(p.library,p.rnd);
    source(p,found,rivals(p).length);
    selectionLand(p,found); landfall(p,found);
    return ' → '+found.name;
  }
  function useRecoveredFetch(p:Player) {
    if(!pendingFetch.size) return false;
    for(const s of p.sources) if(!s.spent && pendingFetch.has(s.card)) {
      const note=resolveFetch(p,s);
      pendingFetch.delete(s.card);
      log(p.id+' activates recovered '+s.card.name+note+'.');
      return true;
    }
    return false;
  }
  function reclaimLands(p:Player,name:string) {
    const lands=p.graveyard.filter(c=>c.kind==='land');
    if(!lands.length) return;
    // Move the whole group before landfall. A card milled by an entry
    // trigger must stay in the graveyard until a later recovery effect.
    p.graveyard=p.graveyard.filter(c=>c.kind!=='land');
    for(const land of lands) {
      source(p,land,rivals(p).length,true);
      if(['basicFetch','passage','fetch','vista'].includes(land.entry)) {
        pendingFetch.add(land);
        p.sources[p.sources.length-1].colors=0;
      }
    }
    p.stats.recovered+=lands.length;
    graveExit(p,lands);
    for(const land of lands) if(!p.out && !overflow) finishLand(p,land,false,name,' · tapped',false);
  }
  function putLand(p:Player,land:Piece,spiral=false,via='',tapped=false) {
    const payLife=land.entry==='payThree' && !tapped && !steady(p) && p.life>8;
    if(payLife) p.life-=3;
    else if(land.entry==='payThree' || (land.front && land.entry==='tapped')) tapped=true;
    let note=payLife?' · pays 3 life':tapped?' · tapped':'';
    // Resolve entry triggers before the pilot sacrifices the fetch. Both land
    // counts and names may change when the searched land arrives.
    const fetch=['basicFetch','passage','fetch','vista'].includes(land.entry);
    if(fetch) {
      source(p,land,rivals(p).length);
      p.sources[p.sources.length-1].colors=0;
      landfall(p);
      if(p.out || overflow || alive().length<2) return;
      const s=p.sources.find(x=>x.card===land);
      if(s) note=resolveFetch(p,s);
    } else source(p,land,rivals(p).length,tapped);
    finishLand(p,land,spiral,via,note,fetch);
  }
  function finishLand(p:Player,land:Piece,spiral:boolean,via:string,note:string,fetch:boolean) {
    if(land.name==='Bojuka Bog' && rivals(p).length) {
      const q=mostBuried(p);
      if(q) note=' · exiles '+clearGrave(q)+' cards from '+q.id+'’s graveyard';
    }
    if(land.entry==='bounceLand') {
      const lands=p.sources.filter(s=>s.card.kind==='land');
      const returned=lands.find(s=>s.card!==land && s.spent) ??
        lands.find(s=>s.card!==land && s.card.basic) ?? lands.find(s=>s.card!==land) ?? lands[0];
      // Float a basic's mana before returning it during the pilot's main phase.
      if(!returned.spent && returned.card.basic && returned.colors && !(returned.colors&(returned.colors-1))) {
        const slot=available(p).find(s=>s.card===returned.card);
        p.floating.push({colors:returned.colors,amount:1,spent:false});
        for(const colors of slot?.bonus??[]) p.floating.push({colors,amount:1,spent:false});
      }
      takeSource(p,returned,'hand');
      note=' · returns '+returned.card.name+' to hand';
    }
    log(p.id+(via?' puts into play with '+via+' · ':spiral?' puts into play with Growth Spiral · ':' plays ')+land.name+note+'.');
    selectionLand(p,land);
    if(!fetch) landfall(p,land);
  }
  function braidsTypes(t:ObjectRef) {
    const c=t.card;
    return Number(!!t.unit) | (c?.artifact || !c?2:0) | (c?.enchantment?4:0) |
      (c?.kind==='land'?8:0) | (c?.kind==='walker'?16:0);
  }
  function offer(p:Player,types=31,answer=false) {
    const cost=(t:ObjectRef)=>{
      if(!t.card || t.card.kind==='resource') return 0;
      if(t.unit && expendable(t.unit)) return 1;
      if(t.card.kind==='land') return p.lands>6?2:10;
      return t.score;
    };
    return objects(p,false,[p],true).filter(t=>!t.card?.cmd && t.name!==braids &&
      (braidsTypes(t)&types) && (cost(t)<=2 || (answer && p.life<=2)))
      .sort((a,b)=>cost(a)-cost(b))[0];
  }
  function braidsStep(p:Player) {
    const first=offer(p);
    if(!first || !p.library.length) return;
    const types=braidsTypes(first);
    const chosen=[first], declines:Player[]=[];
    for(const q of rivals(p)) {
      const pick=offer(q,types,true);
      if(pick) chosen.push(pick);
      else declines.push(q);
    }
    const bodies:{p:Player;u:Unit}[]=[];
    for(const t of chosen) {
      t.q.stats.sacrifices++;
      if(t.unit) bodies.push({p:t.q,u:t.unit});
      else t.take!('graveyard');
      log(t.q.id+' sacrifices '+t.name+' to '+braids+'.');
    }
    const resolve=bodies.length?deaths(bodies):undefined;
    for(const q of declines) drain(q,2,braids);
    if(declines.length) {
      draw(p,declines.length);
      log(p.id+' draws '+declines.length+' with '+braids+' · '+declines.map(q=>q.id).join(', ')+' decline.');
    }
    for(const t of chosen) if(!t.card || t.unit?.token || t.card.kind==='resource') batTriggers(t.q,1);
    resolve?.();
    casualties();
  }
  function endEngines(p:Player) {
    film?.phase('End');
    // Ending the turn early means that whatever was only borrowed for it stays.
    if(p.watching && text.curfew(p)) { frozen=p; for(const act of pendingEnd.splice(0)) if(!p.out && alive().length>1) act(); frozen=undefined; return; }
    if(p.watching && !p.out) text.moment(p,'end');
    closing=true; for(const act of pendingEnd.splice(0)) if(!p.out && alive().length>1) act(); closing=false;
    if(monarch===p) { log(p.id+' draws as the monarch.'); draw(p,1); }
    if(p.watching) { text.newWave(); text.fire('end',{p}); casualties(); if(p.out || alive().length<2) return; }
    for(let i=triggerCount(p,braids);i>0 && !p.out && alive().length>1;i--) braidsStep(p);
    for(const u of p.board.slice()) if(u.card.name===loran && !u.card.proxy && ready(p,u) && p.library.length>1) {
      const q=targetable(p).sort((a,b)=>b.hand.length-a.hand.length)[0];
      if(!q) break;
      u.tapped=true;
      log(p.id+' taps '+loran+' to draw with '+q.id+'.');
      drawTogether([p,q],1);
      if(p.out || alive().length<2) return;
    }
    for(const c of p.enchantments.slice()) if(c.entry==='teleport' && p.enchantments.includes(c)) {
      const target=blinkTarget(p,true);
      if(target && !protectedFrom(target,c) && (owners.get(target.card.front??target.card)??p)===p) {
        blinkOut(p,[target],c.name);
      } else {
        const item=ringOf(p);
        if(!item || !rings.get(item)?.burden || (owners.get(item)??p)!==p) continue;
        p.artifacts.splice(p.artifacts.indexOf(item),1);
        leave(p,item,'exile');
        returnCards(p,[item],c.name);
      }
      casualties();
      if(p.out || alive().length<2 || overflow) return;
    }
    for(const item of p.artifacts.slice()) if(item.name===closet && p.artifacts.includes(item)) {
      const target=blinkTarget(p,true);
      if(!target) break;
      blinkOut(p,[target],closet);
      casualties();
      if(p.out || alive().length<2 || overflow) return;
    }
  }
  // Permanents read from their own text. Everything they do goes through the same functions as the cards above, so it can be answered,
  // doubled and counted the same way.
  function came(p:Player,c:Piece) {
    if(!p.watching || p.out) return;
    text.newWave();
    text.fire('enters',{p,piece:c});
  }
  // Gods, vehicles, double-faced cards, and what waits for the end of the turn.
  const since=new WeakMap<Piece,number>(), pendingEnd:(()=>void)[]=[], pendingUpkeep:(()=>void)[]=[], extra={combat:0,turn:0,dawn:0,fresh:0}, pierced:{q:Player;b:Unit}[]=[];
  const scattered:{enemy:Player;units:Unit[]}[]=[]; let struckNow=new Set<Player>(), skyShut:Player|undefined;
  let charging:Unit[]|undefined, night=false;
  const awake=(p:Player,c:Piece)=>c.prog!.sleeps!.cond?holds(p,c.prog!.sleeps!.cond,c):[...permanents(p),...(permanents(p).includes(c)?[]:[c])].reduce((n,x)=>n+x.needs.filter(s=>s&(c.prog!.sleeps as {colors:number}).colors).length,0)>=(c.prog!.sleeps as {min:number}).min;
  const bodyFor=(p:Player,card:Piece,sick:boolean):Unit=>({controller:p,identity:p.identity,auras:[],equipment:[],card,token:false,sick,tapped:false,damage:0,plus:0,boost:0,defense:0,fatal:false,trample:false});
  /** What a permanent is while it isn't a creature. */
  const dormant=(c:Piece)=>c.prog?.sleeps?.cond && c.artifact?'engine' as const:'enchantment' as const;
  /** A god becomes a creature, or stops being one, as devotion changes. */
  function stir(p:Player) {
    for(const u of p.board) if(u.card.masked && !u.auras.includes(u.card.masked)) u.card=u.card.front ?? {...u.card,masked:undefined};
    for(const pile of [p.enchantments,p.artifacts]) for(const c of pile.slice()) if(c.prog?.sleeps && awake(p,c)) {
      pile.splice(pile.indexOf(c),1);
      c.kind='body';
      p.board.push(bodyFor(p,c,since.get(c)===p.stats.turns));
      log(c.name+' becomes a creature.');
    }
    for(const u of p.board.slice()) if(!u.token && u.card.prog?.sleeps && !awake(p,u.card)) {
      p.board.splice(p.board.indexOf(u),1);
      p.loose.push(...u.equipment.splice(0));
      for(const a of u.auras.splice(0)) dropAura(p,a);
      u.card.kind=dormant(u.card); (u.card.kind==='engine'?p.artifacts:p.enchantments).push(u.card);
      log(u.card.name+' stops being a creature.');
    }
  }
  /** Creatures an Aura has goaded, for the turn that's starting. */
  const nagged=(p:Player)=>{ for(const u of p.board) for(const c of u.auras) if(c.hexer!==undefined && c.prog?.statics.some(s=>s.goads)) u.goaded=all[c.hexer]; };
  /** Creatures that wouldn't be attacking anyway crew what would hit harder than they do. */
  function crewUp(p:Player) {
    if(!p.watching || p.out) return;
    stir(p);
    for(const c of p.artifacts.slice()) if(c.prog?.crew && since.get(c)!==p.stats.turns && p.board.length<250) {
      const hands=p.board.filter(u=>!u.tapped && !u.card.prog?.crew).sort((a,b)=>Number(ready(p,a))-Number(ready(p,b)) || power(p,a)-power(p,b)), crew:Unit[]=[], need=Math.min(c.prog.crew,...standing(p).flatMap(({card})=>(card.prog?.statics ?? NONE).flatMap(s=>s.crewAt!==undefined?[s.crewAt]:[])));
      let n=0;
      for(const u of hands) { if(n>=need) break; if(!power(p,u) && u.card.name!=='Interface Ace') continue; crew.push(u); n+=u.card.name==='Giant Ox' || u.card.name==='Interface Ace'?Math.max(0,tough(p,u)):power(p,u)*(u.card.name==='Sulu, Heroic Helmsman'?3:1); }
      if(n<need || crew.reduce((k,u)=>k+(ready(p,u)?power(p,u):0),0)>=c.p) continue;
      for(const u of crew) u.tapped=true;
      crewedBy.set(c.front??c,crew);
      p.artifacts.splice(p.artifacts.indexOf(c),1);
      c.kind='body';
      const u=bodyFor(p,c,false);
      p.board.push(u);
      log(p.id+' crews '+c.name+' with '+crew.map(u=>u.card.name).join(', ')+'.');
      for(const v of crew) text.fire('crews',{p,unit:v,piece:c});
      text.fire('crewed',{p,unit:u});
    }
  }
  let parting=false;
  const glassed=new WeakMap<Unit,object>(), sixed=new WeakSet<object>(), cured=new WeakMap<Player,object>(), mirrored=new WeakSet<object>();
  let frozen:Player|undefined;
  const pendingCombat:(()=>void)[]=[], dozing=new Set<Piece>();
  /** A land or artifact becomes a creature without stopping being what it is. */
  function animate2(p:Player,c:Piece,e:{p:number;t:number;keys:string[];colors:number;subtypes:string[];artifact:boolean;prog?:Piece['prog']},lasting:boolean):Unit {
    const self=c.prog?.triggers.filter(t=>t.self && ['attacks','hits','blocks','blocked','maims'].includes(t.on)) ?? [], blank={triggers:[],actives:[],statics:[],spell:[],loyalty:[],keywords:[],x:0,unread:[]};
    const card:Piece={...c,front:c,kind:'body',p:e.p,t:e.t,text:e.keys.join('|'),printedColors:e.colors,colors:0,subtypes:c.subtypes.concat(e.subtypes),artifact:c.artifact || e.artifact,prog:{...blank,triggers:self.concat(e.prog?.triggers ?? []),statics:e.prog?.statics ?? []}};
    const u=bodyFor(p,card,!lasting && since.get(c)===p.stats.turns);
    u.woken=c; if(lasting) u.lasting=true;
    p.board.push(u);
    return u;
  }
  /** Lands and artifacts that can fight for a turn, when they'd do some good and can be paid for. */
  function wakeUp(p:Player) {
    if(!p.watching || p.out) return;
    for(const u of p.board) if(u.woken && u.lasting) { const s=p.sources.find(s=>s.card===u.woken); if(s?.spent) u.tapped=true; }
    for(const {o,e,go} of text.wakes(p)) {
      if(p.board.some(u=>u.woken===o.card) || p.board.length>=240 || since.get(o.card)===p.stats.turns) continue;
      const u=animate2(p,o.card,e,false), foe=rivals(p).sort((a,b)=>a.life-b.life)[0];
      const good=!!foe && !u.sick && power(p,u)>0 && sendable(p,foe,[u]).length>0;
      if(!good || !go()) { p.board.splice(p.board.indexOf(u),1); continue; }
      log(p.id+' turns '+o.card.name+' into a '+e.p+'/'+e.t+' creature.');
    }
  }
  /** Three dungeons and the Undercity. Each room says what it does and where it leads. */
  function venture(p:Player,under:boolean) {
    if(p.out) return;
    if(p.scripted && rivals(p).some(q=>ruled(q,'onedungeon' as never))) { if(ventured.get(p)===p.did) return; ventured.set(p,p.did); }
    const now=p.dungeon, map=now?dungeons()[now.name]:undefined, next=map?.[now!.room].to ?? [];
    let name=now?.name, room=0;
    if(!now || !next.length) { name=under?'Undercity':p.life<15?'Dungeon of the Mad Mage':p.board.length<2?'Lost Mine of Phandelver':'Tomb of Annihilation'; if(name==='Tomb of Annihilation' && p.life<30) name='Lost Mine of Phandelver'; }
    else room=next.map(i=>({i,v:text.total(map![i].does,p,{card:somewhere})})).sort((a,b)=>b.v-a.v)[0].i;
    p.dungeon={name:name!,room};
    const at=dungeons()[name!][room];
    log(p.id+' ventures into '+name+': '+at.name+'.');
    for(let i=0;i<=(p.scripted?ruled(p,'rooms'):0) && !p.out;i++) text.run(p,at.does,{card:{...somewhere,name:at.name}});
    if(!at.to.length) { p.dungeon=undefined; p.delved++; log(p.id+' completes '+name+'.'); text.fire('delved',{p}); }
  }
  function seize(p:Player) {
    if(p.out) return;
    for(const q of all) q.lead=q===p;
    log(p.id+' takes the initiative.');
    venture(p,true);
  }
  function parkAll() {
    pendingCombat.length=0;
    for(const p of alive()) for(const u of p.board.slice()) if(u.woken && !u.lasting) {
      p.board.splice(p.board.indexOf(u),1);
      p.loose.push(...u.equipment.splice(0));
      for(const a of u.auras.splice(0)) dropAura(p,a);
    }
    for(const p of alive()) for(const u of p.board.slice()) { const root=u.token?undefined:uprooted.get(u.card); if(root) { p.board.splice(p.board.indexOf(u),1); p.loose.push(...u.equipment.splice(0)); for(const a of u.auras.splice(0)) dropAura(p,a); settleRoot(u.card); p[root.pile].push(u.card); } }
    for(const p of alive()) for(const u of p.board.slice()) if(u.card.prog?.crew && !u.token) {
      p.board.splice(p.board.indexOf(u),1);
      p.loose.push(...u.equipment.splice(0));
      for(const a of u.auras.splice(0)) dropAura(p,a);
      u.card.kind='engine';
      p.artifacts.push(u.card);
    }
  }
  /** It becomes night after a turn with no spells, and day again after one with two. */
  function nightfall(casts:number) {
    const has=(p:Player)=>[...own(p)].filter(o=>o.card.prog?.day);
    if(!alive().some(p=>has(p).length || (p.scripted && ruled(p,'skywatch')))) return;
    const before=night;
    if(night?casts>=2:casts===0) night=!night;
    if(before!==night) { log(night?'It becomes night.':'It becomes day.'); text.newWave(); text.fire('dusk',{p:alive()[0]}); }
    for(const p of alive()) for(const o of has(p)) if((o.card.prog!.day==='night')!==night) flip(p,o.card,false,false,false);
  }
  /** Turn a double-faced card over where it is, or bring it back that way. */
  function flip(p:Player,c:Piece,again:boolean,dead:boolean,tapped:boolean) {
    const body=c.front??c, face=c.front?body:c.other;
    if(!face || p.out) return;
    if(!again && !dead && p.scripted && ruled(p,'immerwolf') && c.kind==='body' && c.subtypes.includes('Werewolf') && !c.subtypes.includes('Human')) return;
    const card:Piece=c.front?body:{...face,front:body,cmd:body.cmd};
    let was:Unit|undefined, spent=false;
    if(dead) {
      const i=p.graveyard.indexOf(body);
      if(i<0) return;
      p.graveyard.splice(i,1); graveExit(p,[body]);
    } else {
      const at=p.board.find(u=>u.card===c);
      if(at) {
        was=at; p.board.splice(p.board.indexOf(at),1);
        if(again || card.kind!=='body') { p.loose.push(...at.equipment.splice(0)); for(const a of at.auras.splice(0)) dropAura(p,a); }
      } else {
        const s=p.sources.find(s=>s.card===c), w=p.walkers.find(w=>w.card===c);
        if(s) { spent=s.spent; p.sources.splice(p.sources.indexOf(s),1); if(c.kind==='land') { p.lands--; p.types=p.sources.reduce((m,s)=>s.card.kind==='land'?m|s.card.typed:m,0); } }
        else if(w) p.walkers.splice(p.walkers.indexOf(w),1);
        else if(p.enchantments.includes(c)) p.enchantments.splice(p.enchantments.indexOf(c),1);
        else if(p.artifacts.includes(c)) p.artifacts.splice(p.artifacts.indexOf(c),1);
        else return;
      }
    }
    lore.delete(c);
    log((dead?body.name+' returns as ':c.name+' turns into ')+card.name+'.');
    if(card.kind==='body') {
      if(was && !again) { was.card=card; p.board.push(was); casualties(); if(p.board.includes(was)) { text.fire('turned',{p,unit:was,piece:card},[{q:p,o:{card,unit:was}}],true); if(p.watching) text.fire('changed',{p,unit:was,piece:card}); } }
      else { enter(p,card,false,tapped); }
    } else if(card.kind==='land' || card.kind==='rock') { source(p,card,rivals(p).length,tapped || spent); if(card.kind==='land' && (again || dead)) landfall(p,card); }
    else if(card.kind==='walker') putWalker(p,card);
    else if(card.kind==='aura') { const u=card.prog?.curse?curseTarget(p,card):auraTarget(p,card); if(u) { attachAura(p,u,card); came(p,card); } else leave(p,card,'exile'); }
    else if(card.kind==='enchantment') { if(again || dead) enchant(p,card); else p.enchantments.push(card); }
    else if(again || dead) artifact(p,card); else p.artifacts.push(card);
    if(!again && !dead && card.kind!=='body') text.fire('turned',{p,piece:card},[{q:p,o:{card}}],true);
  }
  function crown(p:Player) {
    if(p.out || monarch===p) return;
    monarch=p;
    for(const q of all) q.crowned=q===p;
    log(p.id+' becomes the monarch.'); if(p.watching) text.fire('crowned',{p});
  }
  /** A Saga's next chapter. */
  function tell(p:Player,c:Piece) {
    const n=(lore.get(c)??0)+1, story=c.prog!.chapters!;
    lore.set(c,n); loreNow.set(c,n);
    log(p.id+' reaches chapter '+n+' of '+c.name+'.');
    if(p.watching) text.fire('lored',{p,piece:c});
    text.run(p,story[n-1] ?? [],{card:c,nth:n});
    if(n<story.length) return;
    if(!p.out) text.fire('concluded',{p,piece:c});
    lore.delete(c);
    const i=p.enchantments.indexOf(c);
    if(i>=0) { p.enchantments.splice(i,1); leave(p,c); p.stats.sacrifices++; }
    const being=i<0?p.board.find(u=>u.card===c):undefined;
    if(being && !p.out) sacrifice(p,being,c.name);
  }
  /** Cards exiled until something leaves. */
  const held:{p:Player;source:Piece;cards:{owner:Player;card:Piece}[]}[]=[];
  function releaseHeld() {
    for(const h of held.slice()) {
      if(absent.has(h.source) || (!h.p.out && [...own(h.p)].some(o=>o.card===h.source))) continue;
      held.splice(held.indexOf(h),1);
      for(const {owner,card} of h.cards) if(!owner.out) returnCards(owner,[card],h.source.name+' gone');
    }
  }
  /** Worth more to somebody one card short of a combo. */
  const wanted=(p:Player,c:Piece)=>p.lines.some(l=>l.cards.some(x=>x.name===c.name) && missing(p,l)<=1)?12:0;
  const pieceWorth=(p:Player,c:Piece)=>(p.lines.length?wanted(p,c):0)+(c.kind==='land'?(p.lands<5?5:1):c.kind==='idle'?0:c.cost+1+(c.kind==='body'?(c.p+c.t)/4:0)-Math.max(0,c.cost-p.lands-2)-(c.proxy?2:0));
  function giveUp(p:Player,r:ObjectRef,why:string) {
    if(r.unit) { sacrifice(p,r.unit,why); return; }
    if(!r.take?.('graveyard')) return;
    p.stats.sacrifices++;
    log(p.id+' sacrifices '+r.name+' for '+why+'.');
    if(!r.card || r.card.kind==='resource') batTriggers(p,1);
    if(r.card?.prog?.triggers.some(t=>t.on==='sacrifice' && t.self)) text.fire('sacrifice',{p,piece:r.card},[{q:p,o:{card:r.card}}],true);
    text.fire('sacrifice',{p,piece:r.card??coin});
    if(r.card) text.fire('dies',{p,piece:r.card},[{q:p,o:{card:r.card}}]);
  }
  function throwAway(p:Player,n:number) {
    const cards=selectCards(p,false,Math.min(n,p.hand.length));
    if(p.scripted && p.index!==active && ruled(p,'academy')) { const c=cards.filter(c=>c.kind!=='land' && p.graveyard.includes(c)).sort((a,b)=>pieceWorth(p,b)-pieceWorth(p,a))[0]; if(c) { p.graveyard.splice(p.graveyard.indexOf(c),1); p.library.unshift(c); log(c.name+' goes on top of the library with Nephalia Academy.'); } }
    if(p.scripted && ruled(p,'leng')) for(const c of cards) if(c.kind!=='land' && p.graveyard.includes(c)) { p.graveyard.splice(p.graveyard.indexOf(c),1); p.library.unshift(c); log(c.name+' goes on top of the library with Library of Leng.'); break; }
    for(const c of cards) text.fire('discard',{p,piece:c});
    return cards.length;
  }
  /** What an activation needs, if it can be paid without using the thing itself for mana. */
  /** Creatures to tap for a cost: ones that couldn't attack anyway first. */
  const gather=(p:Player,cost:Cost,o:Own)=>p.board.filter(u=>!u.tapped && u!==o.unit && (!cost.crowdOf || fits(cost.crowdOf,u.card,p))).sort((a,b)=>Number(ready(p,a))-Number(ready(p,b)) || power(p,a)-power(p,b)).slice(0,cost.crowd);
  const lifted=(p:Player,cost:Cost)=>objects(p,false,[p],true).filter(r=>r.card && !(r.unit?.token) && fits(cost.lift!.filter,r.card,p)).sort((a,b)=>Number(!!b.card!.kind && b.card!.kind==='land' && !!p.sources.find(s=>s.card===b.card)?.spent)-Number(a.card!.kind==='land' && !!p.sources.find(s=>s.card===a.card)?.spent) || a.score-b.score).slice(0,cost.lift!.n);
  /** Creatures to tap for this much power: ones that couldn't attack first, and no more than it takes. */
  const team=(p:Player,n:number,o:Own)=>{
    const out:Unit[]=[]; let sum=0;
    for(const u of p.board.filter(u=>!u.tapped && u!==o.unit && power(p,u)>0).sort((a,b)=>Number(ready(p,a))-Number(ready(p,b)) || power(p,a)-power(p,b))) { if(sum>=n) break; out.push(u); sum+=power(p,u); }
    return out;
  };
  /** Cards worth this much mana value between them, the least useful ones first. */
  const evidence=(p:Player,n:number,o:Own)=>{ const out:Piece[]=[]; let sum=0; for(const c of p.graveyard.filter(c=>c!==o.card && c.cost>0).sort((a,b)=>b.cost-a.cost || pieceWorth(p,a)-pieceWorth(p,b))) { if(sum>=n) break; out.push(c); sum+=c.cost; } return sum>=n?out:undefined; };
  /** Something to craft with: a card nobody needs any more, or else the least of what's on the table. */
  const material=(p:Player,f:Filter,o:Own):{card?:Piece;ref?:ObjectRef}|undefined=>{
    const card=p.graveyard.filter(c=>c!==o.card && !c.phantom && fits(f,c,p,o.card)).sort((a,b)=>pieceWorth(p,a)-pieceWorth(p,b))[0]; if(card) return {card};
    const ref=objects(p,false,[p],true).filter(r=>r.card && r.card!==o.card && !r.card.cmd && r.score<6 && fits(f,r.card,p,o.card)).sort((a,b)=>a.score-b.score)[0]; return ref && {ref};
  };
  /** The creature that minds -1/-1 counters the least. */
  const withers=(p:Player,n:number)=>p.board.slice().sort((a,b)=>Number(!!a.card.cmd)-Number(!!b.card.cmd) || Number(tough(p,a)<=n && !a.token)-Number(tough(p,b)<=n && !b.token) || power(p,a)-power(p,b))[0];
  const idleGear=(p:Player,o:Own)=>p.artifacts.filter(c=>c!==o.card && !tappedArtifacts.has(c) && !tappedNexus.has(c) && !c.prog?.actives.some(a=>a.cost.tap));
  function bill(p:Player,cost:Cost,o:Own) {
    if(p.scripted && cost.life && alive().some(q=>q.scripted && ruled(q,'sylex'))) return;
    if(p.scripted && (cost.life || cost.sacSelf || cost.sac) && alive().some(q=>ruled(q,'implacable'))) { if(cost.life || (cost.sacSelf && o.card.kind!=='land') || (cost.sac && !cost.sac.types.every(t=>t==='land'))) return; }
    if((cost.energy && p.energy<cost.energy) || ((cost.discardSelf || cost.exileHand) && !p.hand.includes(o.card)) || (cost.lift && lifted(p,cost).length<cost.lift.n) || (cost.gear && idleGear(p,o).length<cost.gear) || (cost.strip && !p.board.some(u=>u.plus>0)) || (cost.spread && p.board.reduce((n,u)=>n+Math.max(0,u.plus),0)<cost.spread) || (cost.wound && !o.unit) || (cost.mend && !((o.unit?.plus ?? 0)<=-cost.mend)) || (cost.untap && !o.unit?.tapped) || (cost.exert && o.unit?.iced) || (cost.empty && !p.hand.length) || (cost.blight && !p.board.length) || (cost.evidence && !evidence(p,cost.evidence,o)) || (cost.forage && !p.artifacts.some(c=>c.name==='Food') && p.graveyard.filter(c=>c!==o.card).length<3) || (cost.craft && !material(p,cost.craft,o)) || (cost.team && team(p,cost.team,o).reduce((n,u)=>n+power(p,u),0)<cost.team) || (cost.snow && p.sources.filter(s=>!s.spent && s.card.snow && !(cost.tap && s.card===o.card)).length<cost.snow)) return;
    if(abilityLimit(p)!=='none' || (cost.life && (steady(p) || p.life<=cost.life)) || (cost.counters && (o.unit?.plus??0)<cost.counters) ||
      (cost.discard && (cost.discardOf?p.hand.filter(c=>c!==o.card && fits(cost.discardOf!,c,p)).length:p.hand.length)<cost.discard) || (cost.mill && p.library.length<=cost.mill+5)) return;
    if(cost.grave && text.buried(p,cost,o).length<cost.grave.n) return;
    const fuel=text.fuel(p,cost,o);
    if(cost.sac && fuel.length<(cost.sacN??1)) return;
    const crowd=cost.crowd?gather(p,cost,o):[];
    if(crowd.length<(cost.crowd??0)) return;
    const busy=cost.tap || cost.sacSelf || cost.exileSelf;
    if(fuel.length && !p.plain) text.promise(fuel); const all0=available(p); text.promise([]);
    const plainPool=all0.filter(s=>!(busy && ((o.unit && s.unit===o.unit) || (s.card && s.card===o.card))) && !(s.unit && crowd.includes(s.unit)) && !fuel.some(r=>r.unit?s.unit===r.unit:!!r.card && s.card===r.card));
    const pool=unlocked(plainPool,(f,of)=>f.powered?!!cost.power:f.down && cost.down?true:f.ex?!!cost.x:f.able===true || (!!f.able && fits(f.able,o.card,p,of)));
    const less=abated(p,o.card,!!cost.power), total=less?Math.max(cost.needs.length,Math.min(cost.mana,1),cost.mana-less):cost.mana;
    const plan=payment(pool,cost.needs,total);
    if(plan && (plan.life??0)+(cost.life??0)<p.life) return {pool,plan,fuel};
  }
  const skips=new Map<Player,string[]>(), missed=(p:Player,what:string)=>{ const l=skips.get(p), i=l?l.indexOf(what):-1; if(i<0) return false; l!.splice(i,1); return true; };
  const text=interpreter({
    rouse(p,c,power,toughness,keys,ever) { if(p.board.length>=250 || p.board.some(u=>u.woken===c)) return; const u=animate2(p,c,{p:power,t:toughness,keys,colors:0,subtypes:[],artifact:false},!!ever); const s=p.sources.find(s=>s.card===c); if(s?.spent || tappedArtifacts.has(c)) u.tapped=true; },
    tax:(q,n)=>payTax(q,n), quash(c,why,home) { quashed.set(c,why); if(home) homing.add(c); },
    skip(q,what) { (skips.get(q) ?? skips.set(q,[]).get(q)!).push(what); },
    uproot(p,min) {
      const out:Unit[]=[]; for(const pile of [p.artifacts,p.enchantments]) for(const c of pile.slice()) { if(c.proxy || c.cost<min || c.kind==='body' || c.kind==='resource' || c.phantom || c.prog?.crew || lore.has(c) || p.board.length>=250) continue;
        pile.splice(pile.indexOf(c),1); uprooted.set(c,{kind:c.kind,p:c.p,t:c.t,pile:pile===p.artifacts?'artifacts':'enchantments'}); c.kind='body'; c.p=c.t=4; const u=bodyFor(p,c,false); if(tappedArtifacts.has(c)) u.tapped=true; p.board.push(u); out.push(u); }
      if(out.length) log(out.map(u=>u.card.name).join(', ')+(out.length>1?' become 4/4 creatures':' becomes a 4/4 creature')+' until the end of the turn.'); return out;
    },
    launch(p,c) { const i=p.artifacts.indexOf(c); if(i<0 || p.board.length>=250) return; p.artifacts.splice(i,1); c.kind='body'; const u=bodyFor(p,c,since.get(c)===p.stats.turns); if(tappedArtifacts.has(c)) u.tapped=true; p.board.push(u); log(c.name+' becomes a creature until the end of the turn.'); },
    dark() { return night; },
    skyturn() { night=!night; log(night?'It becomes night.':'It becomes day.'); for(const p of alive()) for(const o of [...own(p)].filter(o=>o.card.prog?.day)) if((o.card.prog!.day==='night')!==night) flip(p,o.card,false,false,false); text.newWave(); text.fire('dusk',{p:alive()[0]}); },
    night() { if(!night) { night=true; log('It becomes night.'); text.newWave(); text.fire('dusk',{p:alive()[0]}); for(const p of alive()) for(const o of [...own(p)].filter(o=>o.card.prog?.day)) if((o.card.prog!.day==='night')!==night) flip(p,o.card,false,false,false); } },
    crown, flip,
    join(p,units) { if(charging && p.index===active) { for(const u of units) { u.attacking=true; u.charged=true; } charging.push(...units); } },
    soon:(_,act)=>{ pendingUpkeep.push(act); },
    later:(_,act)=>{ pendingEnd.push(act); },
    again:(p,what,fresh)=>{ if(p.index===active || what==='turn') { extra[what]++; if(fresh) extra.fresh++; } },
    tempt(p,why) {
      p.ring=Math.min(4,p.ring+1);
      const held=p.bearer && p.board.includes(p.bearer)?p.bearer:undefined, best=held ?? p.board.slice().sort((a,b)=>Number(ready(p,b))-Number(ready(p,a)) || power(p,b)-power(p,a))[0];
      p.bearer=best;
      log('The Ring tempts '+p.id+' with '+why+(best?'. '+best.card.name+' bears it.':'.'));
      text.fire('tempted',{p});
    },
    reverse() { seatAt=active; turnAt=turnNo; order=-order; }, reversed:()=>order<0,
    curbed, puppet(p,q,again) { q.strings={by:p.id,again}; },
    play(p,c,zone) { const cast=p.stats.spells; p.guise=zone; try { castExiled(p,{card:c,owner:p,source:'cascade'}); } finally { p.guise=''; } return p.stats.spells>cast; },
    relieve(p,u,c) { const at=p.hand.indexOf(c); remove(p,u,'hand'); if(at>=0) p.hand.splice(p.hand.indexOf(c),1); else if(p.graveyard.includes(c)) { p.graveyard.splice(p.graveyard.indexOf(c),1); graveExit(p,[c]); } else p.command.splice(p.command.indexOf(c),1); const n=p.board.length; enter(p,c,false,true); const v=p.board.slice(n).find(x=>x.card===c) ?? p.board.find(x=>x.card===c); if(v) { v.attacking=true; v.charged=true; onEntry(p,c); } return v && p.board.includes(v)?v:undefined; },
    free(p,q,c) { castExiled(p,{card:c,owner:q,source:'cascade'}); },
    permit:(p,c,turns=0)=>{ access.set(c,p.stats.turns+turns); },
    gadgetAs(p,c) { source(p,c,rivals(p).length,false); },
    loyal(p) { for(const w of p.walkers.slice()) { if(p.out || alive().length<2) return; if(w.siege!==undefined) continue; const was=w.activated, again=w.again; w.activated=false; useLoyalty(p,w); w.activated=was; w.again=again; } },
    gadget(p,n,card,tapped,why) {
      if(pursed && pursed.p!==p && !pursed.p.out && pursed.at===turnNow()) { log(pursed.p.id+' gets the tokens instead with Crafty Cutpurse.'); p=pursed.p; }
      if(p.scripted && ruled(p,'hologram' as never)) { createBodies(p,n,{...creatureToken('Illusion',3,''),artifact:true,printedColors:0}); log(p.id+' creates '+n+' Illusion'+(n===1?'':'s')+' instead of '+card.name+'.'); return; }
      if(p.scripted && card.artifact && ruled(p,'visitor')) { createBodies(p,n,{...creatureToken('Dragon',5,'flying'),printedColors:8}); log(p.id+' creates '+(n===1?'a Dragon':n+' Dragons')+' instead of '+card.name+'.'); return; }
      const total=n*tokenFactor(p);
      for(let i=0;i<total;i++) { const c:Piece={...card,phantom:true}; if(c.kind==='land') putLand(p,c,false,why,tapped); else if(c.kind==='rock') source(p,c,rivals(p).length,tapped); else if(c.kind==='equipment') { p.loose.push(c); came(p,c); } else { artifact(p,c); if(tapped) tappedArtifacts.add(c); } }
      p.stats.tokens+=total; batTriggers(p,total);
      log(p.id+' creates '+(total===1?'a ':total+' × ')+card.name+' token with '+why+'.');
      made(p,total,card);
    },
    phase(q,u) { if(!q.board.includes(u)) return; text.flit(q,'phase'); q.board.splice(q.board.indexOf(u),1); u.attacking=u.blocking=false; phased.set(q,[...(phased.get(q)??[]),()=>{ q.board.push(u); for(const c of [u.card,...u.auras,...u.equipment]) absent.delete(c); log(u.card.name+' phases in.'); }]); for(const c of [u.card,...u.auras,...u.equipment]) absent.add(c); },
    hush() { silenced=true; }, still(p) { if(!lifeLocked.has(p)) { lifeLocked.add(p); pendingEnd.push(()=>{ if(!phased.has(p)) lifeLocked.delete(p); }); } }, owner:(p,u)=>owners.get(u.card.front??u.card)??owners.get(u.card)??p, toss:throwAway, team:(p,n,o)=>team(p,n,o), withers:(p,n)=>withers(p,n),
    role(p,q,u,card) {
      // Only the newest Role a player has put on a creature stays.
      const old=u.auras.find(a=>a.subtypes.includes('Role') && (a.hexer??q.index)===p.index);
      if(old) { u.auras.splice(u.auras.indexOf(old),1); dropAura(q,old); }
      const c:Piece={...card,subtypes:card.subtypes.slice(),stamp:++stamp};
      u.auras.push(c); if(q!==p) { c.hexer=p.index; p.hexes++; }
      p.stats.auras++; log(p.id+' puts a '+c.name+' on '+(q===p?'':q.id+'’s ')+u.card.name+'.');
      constellation(p,c); casualties();
    },
    borrow(p,r) {
      const u=r.unit!, q=r.q;
      this.steal(p,r);
      if(!p.board.includes(u)) return;
      u.tapped=false; u.gained=(u.gained??[]).concat('haste');
      pendingEnd.push(()=>{ if(!p.board.includes(u) || q.out) return; p.board.splice(p.board.indexOf(u),1); p.loose.push(...u.equipment.splice(0)); u.controller=q; u.identity=q.identity; u.attacking=false; q.board.push(u); log(q.id+' gets '+u.card.name+' back.'); });
    },
    faceDown(p,c) {
      const face={...creatureToken('Face-down creature',2,''),printedColors:0,subtypes:[]};
      enter(p,face); const u=p.board.find(u=>u.card===face);
      if(u) { u.hiddenCard=c; u.token=false; } else p.graveyard.push(c);
      return u;
    },
    mirrorLand(p,c,model) {
      const s=p.sources.find(s=>s.card===c); if(!s) return;
      const spent=s.spent; p.sources.splice(p.sources.indexOf(s),1); p.lands--;
      const form=asCopy(c,model); source(p,form,rivals(p).length,true);
      const made=p.sources.find(s=>s.card===form); if(made) made.spent=spent;
    },
    mourns,brittle,
    scatter:(enemy,units)=>{ for(const u of units) { u.attacking=true; u.charged=true; } scattered.push({enemy,units}); },
    afterCombat:(_,act)=>{ pendingCombat.push(act); },
    sleep:c=>{ dozing.add(c); },
    respond:(p,c,rival)=>react(p,c,rival),
    earthbend(p,n,why) {
      if(p.watching) text.fire('bent',{p,nth:1});
      const s=p.sources.filter(s=>s.card.kind==='land' && !p.board.some(u=>u.woken===s.card)).sort((a,b)=>Number(b.card.basic)-Number(a.card.basic) || Number(a.spent)-Number(b.spent))[0], old=p.board.find(u=>u.lasting && u.woken);
      let u=s?undefined:old;
      if(s && (!old || old.plus>=6)) { u=animate2(p,s.card,{p:0,t:0,keys:['haste'],colors:0,subtypes:[],artifact:false},true); u.tapped=s.spent; } else u=old??u;
      if(!u) return;
      this.counters(p,u,n); log(p.id+' earthbends '+u.card.name+' by '+n+' with '+why+'.');
    },
    venture:(p,under)=>venture(p,under), seize:p=>seize(p),
    most(p,cost,o) { const b=bill(p,cost,o); if(!b) return 0; const pool=b.pool; return Math.min(50,maxPayable(pool,cost.needs,cost.mana,cost.x??1)); },
    wasCast:c=>chosenX.has(c),
    arm(p,c,body,onto) {
      const before=p.board.length;
      if(body) createBodies(p,1,body);
      const u=body?p.board[before]:onto ?? p.board.filter(u=>!has(u,'shroud') && !protectedFrom(u,c)).sort((a,b)=>Number(!!b.card.cmd)-Number(!!a.card.cmd) || power(p,b)-power(p,a))[0];
      const i=p.loose.indexOf(c);
      if(!u || i<0) { casualties(); return; }
      p.loose.splice(i,1);
      c.stamp=++stamp;
      u.equipment.push(c);
      p.stats.attachments++;
      log(c.name+' attaches to '+u.card.name+'.'); if(p.watching) text.fire('worn',{p,unit:u,piece:c},[{q:p,o:{card:c}}],true);
      casualties();
    },
    amass(p,n,type,why) {
      let army=p.board.find(u=>is(p,u,'Army'));
      if(!army) { createBodies(p,1,{...creatureToken(type+' Army',0,''),black:true,printedColors:4}); army=p.board.find(u=>is(p,u,'Army')); }
      if(!army) return;
      army.plus+=growthAmount(p)+(n-1)*growthFactor(p);
      log(p.id+' amasses '+n+' with '+why+'.');
    },
    all,alive,rivals,active:()=>all[active],stopped:()=>overflow || loopLimit,loop:()=>{ loopLimit=true; },log,drain,gainLife,power,tough,has,ready,protectedFrom,
    draw:(p,n)=>draw(p,n), safe:q=>!protectedPlayers.has(q) && !steady(q),
    bodies:createBodies,treasure:(p,n,why)=>treasure(p,n,why),food:makeFood,
    clue(p,n,why) { for(let i=n*tokenFactor(p);i>0;i--) p.artifacts.push(resource('Clue')); p.stats.tokens+=n; batTriggers(p,n); log(p.id+' creates '+(n===1?'a Clue':n+' Clues')+' with '+why+'.'); made(p,n,p.artifacts[p.artifacts.length-1]); if(p.scripted) clued.fn?.(p); },
    objects:(p,owners)=>objects(p,false,owners,true),hidden:hiddenPermanent,firm:indestructible,guard:guardPermanent,ward:payWard,
    shield:(q,u,p,c)=>{ if(q!==p) shield(q,u,p,c); },
    pending:()=>pendingEnd.length, veil:p=>{ veiled.add(p); },
    remove:(p,u,to)=>{ if(frozen===p) return; if(to==='exile' && (closing || parting) && u.token && p.scripted && ruled(p,'multiplied')) return; remove(p,u,to); },tell:(p,c)=>{ if(c.prog?.chapters && (p.enchantments.includes(c) || p.board.some(u=>u.card===c))) tell(p,c); },loreOf:c=>lore.get(c)??0,setX:(c,n)=>{ chosenX.set(c,n); },unlore:c=>{ const n=lore.get(c)??0; if(n) { lore.set(c,n-1); loreNow.set(c,n-1); } return n>0; },destroy:batch=>casualties(destroyed(batch)),casualties:()=>casualties(),sacrifice:(p,u,why)=>{ if(frozen===p) return; sacrifice(p,u,why); },fodder:p=>fodder(p),giveUp,
    counters(p,u,n) { if(p.scripted && all.some(q=>!q.out && ruled(q,'solemn'))) return 0; if(n>0 && u.auras.some(c=>c.name==='Blossombind')) return 0; let add=growthAmount(p)+(n-1)*growthFactor(p)+(p.scripted && n>0?swells(p,u):0); if(add>0 && rivals(p).some(q=>q.scripted && ruled(q,'stunt'))) add=Math.floor(add/2); if(add>0 && rivals(p).some(q=>q.scripted && ruled(q,'blighted'))) return 0; if(!Number.isSafeInteger(u.plus+add)) { loopLimit=true; return 0; } if(add>0) (p.did.grew??=[]).push(u.card); u.plus+=add; return add; },
    mill(p,n) { const top=p.library.slice(), k=mill(p,n); if(p.index!==active) all[active].stats.milled+=k; return top.slice(0,k).filter(c=>p.graveyard.includes(c)); },look:(p,how,n)=>{ const k=arrangeTop(p,how,n+(how==='scry' && n>0 && p.scripted?ruled(p,'scryMore'):0)+(how==='surveil' && n>0 && p.scripted?2*ruled(p,'surveilMore'):0),!!count(p,maniac)).moved; if(how==='scry') p.did.sunk=k; return k; },discard:throwAway,proliferate:(p,why)=>proliferate(p,why),
    wear(p,u,c) { if(c.kind==='equipment') { for(const q of all) if(q.loose.includes(c)) q.loose.splice(q.loose.indexOf(c),1); u.equipment.push(c); came(p,c); } else { attachAura(p,u,c); came(p,c); } },
    poison(p,q,n) { addPoison(p,q,n); log(q.id+' gets '+n+' poison.'); checkPoison(); },
    canPay:(p,cost,o)=>!!bill(p,cost,o),
    pay(p,cost,o) {
      const b=bill(p,cost,o);
      if(!b) return false;
      if(cost.tap) { if(o.unit) o.unit.tapped=true; else { const s=p.sources.find(s=>s.card===o.card); if(s) s.spent=true; else if(p.artifacts.includes(o.card)) tappedArtifacts.add(o.card); } }
      const bent=(cost.crowd?gather(p,cost,o):[]).concat(cost.tap && o.unit?[o.unit]:[]);
      for(const u of bent) u.tapped=true;
      if(cost.counters) o.unit!.plus-=cost.counters;
      spend(p,b.pool,b.plan);
      if(cost.exert && o.unit) o.unit.iced=true;
      if(cost.empty) throwAway(p,99);
      if(cost.team) for(const u of team(p,cost.team,o)) { u.tapped=true; text.fire('tapped',{p,unit:u}); }
      if(cost.blight) { const u=withers(p,cost.blight); if(u) { u.plus-=cost.blight; log(p.id+' blights '+u.card.name+' by '+cost.blight+'.'); text.fire('withered',{p,unit:u,piece:u.card,amount:cost.blight}); if(o.unit!==u || tough(p,u)>0) casualties(); } }
      if(cost.evidence) { const gone=evidence(p,cost.evidence,o)!; for(const c of gone) p.graveyard.splice(p.graveyard.indexOf(c),1); p.exile.push(...gone); graveExit(p,gone); log(p.id+' collects evidence: '+gone.map(c=>c.name).join(', ')+'.'); }
      if(cost.forage) text.fire('foraged',{p});
      if(cost.forage) { const food=objects(p,false,[p],true).find(r=>r.card?.name==='Food'); if(food) giveUp(p,food,o.card.name); else { const gone=p.graveyard.filter(c=>c!==o.card).sort((a,b)=>pieceWorth(p,a)-pieceWorth(p,b)).slice(0,3); for(const c of gone) p.graveyard.splice(p.graveyard.indexOf(c),1); p.exile.push(...gone); graveExit(p,gone); } }
      if(cost.craft) { const m=material(p,cost.craft,o); if(!m) return false; { const c=m.card ?? m.ref?.card; if(c) text.crafted(o.card,c); } if(m.card) { p.graveyard.splice(p.graveyard.indexOf(m.card),1); p.exile.push(m.card); graveExit(p,[m.card]); } else if(m.ref!.unit) remove(p,m.ref!.unit,'exile'); else m.ref!.take?.('exile'); log(p.id+' crafts with '+(m.card?.name??m.ref!.name)+'.'); }
      if(cost.energy) { p.energy-=cost.energy; text.volt(p,cost.energy); }
      if(cost.lift) for(const r of lifted(p,cost)) { if(r.unit) remove(p,r.unit,'hand'); else r.take?.('hand'); log(p.id+' returns '+r.name+' to hand.'); }
      if(cost.gear) for(const c of idleGear(p,o).slice(0,cost.gear)) tappedArtifacts.add(c);
      if(cost.untap && o.unit) o.unit.tapped=false;
      if(cost.wound && o.unit) o.unit.plus--; if(cost.mend && o.unit) o.unit.plus+=cost.mend;
      for(let i=0;i<(cost.spread??0);i++) { const u=p.board.filter(u=>u.plus>0).sort((a,b)=>Number(brittle(p,a))-Number(brittle(p,b)) || Number(!!a.card.cmd)-Number(!!b.card.cmd) || b.plus-a.plus)[0]; if(u) u.plus--; }
      if(cost.strip) p.board.filter(u=>u.plus>0).sort((a,b)=>Number(!!a.card.cmd)-Number(!!b.card.cmd) || b.plus-a.plus)[0].plus--;
      if(cost.home) { const at=objects(p,false,[p],true).find(r=>r.card===o.card); if(o.unit) remove(p,o.unit,'hand'); else at?.take?.('hand'); }
      if(cost.gone) { if(o.unit) remove(p,o.unit,'exile'); else { const at=objects(p,false,[p],true).find(r=>r.card===o.card), i=p.artifacts.indexOf(o.card); if(at?.take) at.take('exile'); else if(i>=0) p.artifacts.splice(i,1); } }
      if(cost.discardSelf || cost.exileHand) { p.hand.splice(p.hand.indexOf(o.card),1); if(cost.exileHand) p.exile.push(o.card); else { buryCards(p,[o.card]); text.fire('discard',{p,piece:o.card}); } }
      if(cost.life && p.scripted && ruled(p,'ashiokpay' as never) && p.library.length>cost.life+15) { p.exile.push(...p.library.splice(0,cost.life)); log(p.id+' exiles '+cost.life+' cards from the library instead of paying life.'); } else if(cost.life) { drain(p,cost.life,o.card.name); if(p.watching) text.fire('lifepaid',{p,amount:cost.life}); }
      if(cost.mill) mill(p,cost.mill);
      if(cost.discardOf) {
        const c=p.hand.filter(c=>c!==o.card && fits(cost.discardOf!,c,p)).sort((a,b)=>pieceWorth(p,a)-pieceWorth(p,b))[0];
        p.hand.splice(p.hand.indexOf(c),1); buryCards(p,[c]); text.fire('discard',{p,piece:c});
      } else if(cost.discard) throwAway(p,cost.discard);
      if(cost.grave) { const gone=text.buried(p,cost,o); for(const c of gone) p.graveyard.splice(p.graveyard.indexOf(c),1); p.exile.push(...gone); graveExit(p,gone); }
      // Paying the mana may have used up what was meant for this.
      if(b.fuel.some(r=>r.unit && !p.board.includes(r.unit))) { const left=b.fuel.filter(r=>!r.unit || p.board.includes(r.unit)), more=text.fuel(p,{...cost,sacN:99},o).filter(r=>!left.some(l=>l.unit?l.unit===r.unit:l.card===r.card && l.name===r.name)); b.fuel=[...left,...more].slice(0,b.fuel.length); }
      const gone=b.fuel[0]?.unit;
      for(const r of b.fuel) if(cost.sacAway) { log(p.id+' exiles '+r.name+' for '+o.card.name+'.'); if(r.unit) remove(p,r.unit,'exile'); else r.take?.('exile'); } else giveUp(p,r,o.card.name);
      if(cost.exileSelf) { const i=p.graveyard.indexOf(o.card); if(i>=0) { p.graveyard.splice(i,1); p.exile.push(o.card); graveExit(p,[o.card]); } }
      for(const u of bent) if(p.board.includes(u)) text.fire('tapped',{p,unit:u});
      if(cost.sacSelf) this.leave(p,o);
      return !p.out && (gone ?? true);
    },
    leave(p,o) { const r=o.unit && p.board.includes(o.unit)?{q:p,unit:o.unit,card:o.card,name:o.card.name,score:0}:objects(p,false,[p],true).find(r=>r.card===o.card); if(r) giveUp(p,r,'its own ability'); },
    mana(p,colors,n,only,of) { if(n>0) { p.floating.push(only?{colors:0,amount:1,spent:false,only:{colors,amount:n,filter:only,of}}:{colors,amount:n,spent:false}); log(p.id+' adds '+n+' mana.'); } },
    field(p,c,tapped) {
      chosenX.delete(c);
      if(c.spell) return false;
      if(c.kind==='body' && !c.phantom && p.scripted && alive().some(q=>ruled(q,'priest'))) { p.exile.push(c); log(c.name+' is exiled instead of entering.'); return true; }
      if(c.kind==='body') { const n=p.board.length; enter(p,c,false,tapped); if(p.board.length>n) onEntry(p,c); return true; }
      if(c.kind==='land') { putLand(p,c,false,'an ability',tapped); return true; }
      return placePermanent(p,c,[c]);
    },
    shuffle:p=>{ p.library=shuffle(p.library,p.rnd); },graveLeft:(p,cards)=>graveExit(p,cards),bury:(p,cards)=>buryCards(p,cards),untapLands,
    exileGrave(q,n) {
      if(n>=q.graveyard.length) return clearGrave(q);
      const cards=q.graveyard.slice().sort((a,b)=>pieceWorth(q,b)-pieceWorth(q,a)).slice(0,n);
      for(const c of cards) q.graveyard.splice(q.graveyard.indexOf(c),1);
      q.exile.push(...cards); graveExit(q,cards);
      return cards.length;
    },
    kept:source=>held.filter(h=>h.source===source).flatMap(h=>h.cards.map(o=>o.card)), mayPlay:(p,c)=>(access.get(c)??-1)>=p.stats.turns, ownerOf:(p,c)=>owners.get(c)??p,
    keep:(p,source,cards)=>{ held.push({p,source,cards}); releaseHeld(); },
    crowd:gather,
    isMonarch:p=>monarch===p,
    restart:(p,kept)=>{
      const keep=kept.filter(c=>all.some(q=>q.exile.includes(c)) && c.kind!=='aura' && !c.spell);
      log(p.id+' restarts the game with Karn Liberated.');
      for(const c of keep) for(const q of all) { const i=q.exile.indexOf(c); if(i>=0) q.exile.splice(i,1); }
      for(const q of alive()) {
        for(const u of q.board.slice()) if(!u.token) { const own=owners.get(u.card.front??u.card)??q; remove(q,u,'library'); void own; }
        q.board.length=0;
        const back=(c:Piece)=>{ const f=c.front??c, own=owners.get(f)??q; if(!c.phantom && c.kind!=='resource' && c.kind!=='emblem') (f.cmd?own.command:own.library).push(f); };
        for(const pile of [q.hand,q.graveyard,q.exile,q.artifacts,q.enchantments,q.loose]) for(const c of pile.splice(0)) back(c);
        for(const w of q.walkers.splice(0)) back(w.card);
        for(const s of q.sources.splice(0)) if(s.card.kind==='land') back(s.card);
        q.emblems.length=0; q.landLinks.clear(); q.lands=0; q.treasures=0; q.bank=0; q.life=40; q.poison=0; q.rads=0;
      }
      for(const q of alive()) { for(let i=q.library.length-1;i>0;i--) { const j=Math.floor(q.rnd()*(i+1)); [q.library[i],q.library[j]]=[q.library[j],q.library[i]]; } draw(q,7); }
      for(const c of keep) { p.exile.push(c); if(!owners.has(c)) owners.set(c,p); { if(c.kind==='body') { enter(p,c,false,false); onEntry(p,c); } else if(c.kind==='land') putLand(p,c,false,'the restart',false); else placePermanent(p,c,[c]); } }
      log('Everybody is back to 40 life and seven cards'+(keep.length?', and '+p.id+' starts with '+keep.map(c=>c.name).join(', '):'')+'.');
    },
    beat:(q,why)=>{ if(!q.out && alive().length>1) lose(q,why,true); },
    dawn:()=>{ extra.dawn++; },
    // Cast the best of these for nothing. The cards are in their owner's graveyard, and stay there if nothing can be cast.
    gift(p,owner,cards,why,only) {
      for(const card of cards.filter(c=>owner.graveyard.includes(c)).sort((a,b)=>pieceWorth(p,b)-pieceWorth(p,a))) {
        if(p.out || owner.out || overflow || alive().length<2) return;
        if(card.proxy || card.kind==='land' || card.cmd || counterKinds.includes(card.kind) || !alternateCost(card)) continue;
        owner.graveyard.splice(owner.graveyard.indexOf(card),1);
        owner.exile.push(card);
        castExiled(p,{card,owner,source:why});
        if(!owner.exile.includes(card)) { if(!only && !owner.out) graveExit(owner,[card]); return card; }
        owner.exile.splice(owner.exile.indexOf(card),1);
        owner.graveyard.push(card);
      }
    },
    attackedWalker:()=>walkerNow, compel:(q)=>{ compelled.set(q,q.stats.turns+1); }, hold:(c)=>{ heldItems.add(c); }, release:(c)=>{ heldItems.delete(c); }, freezeItem:(q,c)=>{ const s=q.sources.find(s=>s.card===c); if(s) s.spent=true; else tappedArtifacts.add(c); heldItems.add(c); log(q.id+'’s '+c.name+' is tapped and stays tapped.'); }, thaw:(c)=>{ heldItems.delete(c); }, pickpocket:(p)=>{ pursed={p,at:turnNow()}; }, gem:(b)=>{ gemNow={b,at:turnNow()}; },
    relearn(p,why) {
      const card=p.graveyard.filter(c=>c.spell && !c.proxy && !counterKinds.includes(c.kind) && !['idle','swat'].includes(c.kind) && !c.prog?.flashback && payment(available(p),c.needs,discounted(p,c)))
        .sort((a,b)=>pieceWorth(p,b)-pieceWorth(p,a))[0];
      if(card) { recalled.set(p,card); log(card.name+' gains flashback with '+why+'.'); }
    },
    recite(p,card,why) {
      if(card.proxy || counterKinds.includes(card.kind) || !alternateCost(card)) return false;
      const copy:Piece={...card,phantom:true,cmd:false};
      p.exile.push(copy);
      castExiled(p,{card:copy,owner:p,source:why});
      const i=p.exile.indexOf(copy);
      if(i>=0) { p.exile.splice(i,1); return false; }
      const u=p.board.find(u=>u.card===copy);
      if(u) u.token=true;
      for(const q of all) for(const pile of [q.graveyard,q.exile,q.hand,q.library]) { const at=pile.indexOf(copy); if(at>=0) pile.splice(at,1); }
      if(p.graveyard.includes(card)) { p.graveyard.splice(p.graveyard.indexOf(card),1); p.exile.push(card); graveExit(p,[card]); }
      return true;
    },
    win:(p,why)=>{ if(!p.out && alive().length>1) win(p,why); },
    echo:c=>{ copied.set(c,(copied.get(c)??0)+1); },
    cascade(p,c,upTo) {
      const seen:Piece[]=[];
      let hit:Piece|undefined;
      while(!hit && p.library.length) { const x=p.library.shift()!; if(x.kind!=='land' && (upTo===undefined?x.cost<c.cost:x.cost<=upTo)) hit=x; else seen.push(x); }
      if(upTo===undefined && p.scripted && ruled(p,'averna')) { const land=seen.filter(x=>x.kind==='land').sort((a,b)=>Number(!!a.basic)-Number(!!b.basic))[0]; if(land) { seen.splice(seen.indexOf(land),1); log(p.id+' puts '+land.name+' onto the battlefield tapped as it cascades.'); putLand(p,land,false,'Averna',true); } }
      p.library.push(...shuffle(seen,p.rnd));
      if(!hit) return;
      p.exile.push(hit);
      log(p.id+(upTo===undefined?' cascades into ':' discovers ')+hit.name+'.');
      if(p.watching) text.fire('depart',{p});
      castExiled(p,{card:hit,owner:p,source:upTo===undefined?'cascade':'discover'});
      if(p.exile.includes(hit)) { p.exile.splice(p.exile.indexOf(hit),1); if(upTo===undefined) p.library.push(hit); else p.hand.push(hit); }
      if(upTo!==undefined && !p.out && !p.did.rediscovered && p.scripted && ruled(p,'discoverTwice')) { p.did.rediscovered=true; this.cascade(p,c,upTo); }
    },
    impulse:(p,n,why,turns)=>impulse(p,n,why,turns ?? 0),
    bind(p,r,by) {
      if(!r.unit) { if(r.card) { const from=r.q; this.steal(p,r); leases.push({c:r.card,by,from,to:p}); bonds++; } return; }
      const u=r.unit!, from=u.bond?.from??r.q;
      this.steal(p,r); if(!p.board.includes(u)) return;
      u.bond={by,from}; bonds++;
    },
    steal(p,r) {
      if(!r.unit && r.card?.artifact && r.q!==p && r.q.scripted && ruled(r.q,'guardbeast' as never) && r.q.board.some(u=>u.card.name==='Guardian Beast' && !u.tapped)) { log('Guardian Beast keeps '+r.name+' where it is.'); return; }
      const was=r.q; if(was!==p && was.watching && !was.out) text.fire('robbed',{p:was});
      if(!r.unit && r.card && r.q!==p) {
        // Anything that isn't a creature changes hands where it stands.
        const c=r.card, q=r.q;
        for(const zone of ['artifacts','enchantments','loose'] as const) { const i=q[zone].indexOf(c); if(i>=0) { q[zone].splice(i,1); p[zone].push(c); } }
        const w=q.walkers.findIndex(w=>w.card===c); if(w>=0) p.walkers.push(...q.walkers.splice(w,1));
        const s=q.sources.findIndex(s=>s.card===c);
        if(s>=0) { p.sources.push(...q.sources.splice(s,1)); if(c.kind==='land') { q.lands--; p.lands++; for(const x of [p,q]) x.types=x.sources.reduce((m,s)=>s.card.kind==='land'?m|s.card.typed:m,0); } }
        if(!owners.has(c)) owners.set(c,q);
        return;
      }
      const u=r.unit!, q=r.q;
      if(!q.board.includes(u)) return;
      q.board.splice(q.board.indexOf(u),1);
      q.loose.push(...u.equipment.splice(0));
      if(!u.token && !owners.has(u.card)) owners.set(u.card,q);
      u.controller=p; u.identity=p.identity; u.sick=true; u.attacking=false;
      p.board.push(u);
    },
    adopt(p,q,c) { if(p!==q && !owners.has(c)) owners.set(c,q); },
    blink(p,u,why) { if(p.board.includes(u)) blinkOut(p,[u],why); },
    repeats,worth:pieceWorth,xOf:c=>chosenX.get(c)??0
  });
  function playTurns() {
    for(const p of all) if(p.hand.some(c=>c.name==='Chancellor of the Annex' && !c.proxy)) { log(p.id+' reveals Chancellor of the Annex.'); for(const q of rivals(p)) annexed.add(q); }
    for(const p of all) { const n=p.hand.reduce((k,c)=>k+(c.prog?.foresee??0),0); if(n) foreseen.set(p,n); }
    log('Opening hands kept. ' + letter(starter) + ' starts.');
    for(let step=1;step<all.length;step++) {
      const p=all[(starter+step)%all.length];
      const land=p.hand.find(c=>c.name===gemstone && c.kind==='land');
      if(!land || p.hand.length<2) continue;
      const exile=p.hand.filter(c=>c!==land).sort((a,b)=>Number(b.kind==='idle')-Number(a.kind==='idle') ||
        Number(b.kind==='land')-Number(a.kind==='land') || b.cost-a.cost)[0];
      p.hand.splice(p.hand.indexOf(land),1);
      p.hand.splice(p.hand.indexOf(exile),1);
      p.exile.push(exile);
      source(p,land,rivals(p).length);
      // The luck counter belongs to this instance, not future land plays.
      p.sources[p.sources.length-1].colors=31;
      log(p.id+' starts with '+gemstone+' and a luck counter · exiles '+exile.name+'.');
    }
    // Some cards can be on the battlefield before anybody plays. Whoever starts puts theirs down first.
    for(let step=0;step<all.length;step++) {
      const p=all[(starter+step)%all.length];
      for(const c of p.hand.filter(c=>c.prog?.early)) {
        p.hand.splice(p.hand.indexOf(c),1);
        log(p.id+' starts with '+c.name+' on the battlefield.');
        if(c.kind==='body') { enter(p,c,false,false); onEntry(p,c); } else if(!placePermanent(p,c,[c])) p.hand.push(c);
      }
      for(const c of p.hand) if(c.prog?.overture && !c.prog.overture.some(e=>e.do==='setLife' && e.n<p.life)) overtures.push({p,c});
    }
    let runs=0;
    for (let turn = 0; turn < limit * all.length && alive().length > 1; turn++) {
      // An extra turn is the same seat again. Five in a row is where the pilot stops counting on them.
      if(extra.turn && (all.some((q,i)=>i!==active && !q.out && ruled(q,'noExtra')) || alive().some(q=>ruled(q,'noExtraAll')))) extra.turn=0;
      if(turn && extra.turn && !all[active].out && runs<5) { extra.turn--; runs++; turn--; log(all[active].id+' takes an extra turn.'); }
      else { extra.turn=0; runs=0; }
      const casts=all.map(q=>q.spellsThisTurn);
      for(const q of all) q.lastCasts=casts;
      extra.combat=extra.fresh=0;
      morbid=false; barred.clear(); arrived.clear();
      for(const q of all) { q.noncreatureCast=false; q.spellsThisTurn=0; q.drawsThisTurn=0; q.startingTokens=q.stats.tokens; q.connected.clear(); }
      playerHex.clear();
      suppressed.clear();
      permanentHex.clear(); permanentArmor.clear();
      treasureHex.clear(); treasureArmor.clear();
      if(returning.length) endReturns();
      for(const q of alive()) endCopies(q);
      if(all[0].watching && turn>0) { parkAll(); nightfall(casts[active]); }
      blueBlack.clear(); veiled.clear(); covered.clear();
      spentVoid.clear(); welcomed.clear(); drawn.clear(); usedTop.clear(); inspected.clear(); exchanged.clear();
      silenced=false;
      mobilized.clear();
      turnNo=turn; active = (((seatAt + order*(turn-turnAt)) % all.length) + all.length) % all.length;
      const p = all[active];
      if (p.out) continue;
      if(missed(p,'turn')) { log(p.id+' skips a turn.'); continue; }
      crowded.n=0;
      for(const q of all) { q.turn=q===p; q.did={homed:false,wheeled:false,geared2:false,outfitted:undefined,suffered:undefined,late:undefined,grew:undefined,sure:undefined,skinned:undefined,stung:undefined,gain:0,deaths:0,combats:0,gained:false,lost:false,died:false,attacked:false,landfell:false,drained:0,lifted:[],reborn:[],risen:[],bodies:0,aside:0,flash:false,arrived:[],revolt:false,voided:false,exhumed:false,descended:false,spellcast:false,crimes:0,revved:false,echo:0,spellings:0,expended:0,expendedTo:0,others:false,offered:[],sunk:0,spent2:0,rediscovered:false,tossed:false,tosses:0,noncreatures:0,casts:[],foes:[]}; for(const u of q.board) { u.hurtBy=undefined; u.attacking=u.charged=false; u.swings=0; if(u.goaded===p) u.goaded=undefined; } }
      if(p.scripted) for(const q of alive()) if(q!==p && q.watching && (q.board.some(u=>u.card.prog?.sleeps) || [...q.enchantments,...q.artifacts].some(c=>c.prog?.sleeps))) stir(q);
      round = 1 + Math.floor(turn / all.length);
      phaseIn(p);
      // Expire effects even if a player was eliminated during their own main phase.
      for(const q of alive()) for(const u of q.board) {
        u.immunity=0; u.gained=undefined; u.doomed=false; u.based=undefined; if(u.sap?.by===p) u.sap=undefined;
        u.saddled=false; if(u.lent) u.lent=u.lent.filter(l=>l.ever); u.stripped=u.reborn=u.drewThisTurn=u.idle=false; u.comeback=undefined;
        if(p===q) u.angelShield=false;
        const scar=u.card.name==='Ancient Adamantoise'?u.damage:0; u.damage=u.boost=u.defense=0; u.damage=scar; u.lost=undefined; u.braced=u.blocking=false; if(u.pinned===p) u.pinned=undefined;
        u.deadly=u.portal=u.reach=u.vigilant=u.linked=u.airborne=u.twice=u.trample=u.fatal=u.hex=u.protected=false;
      }
      for(const q of all) if(q.puppet) { for(const u of q.board) if(u.sworn?.id===q.puppet) u.sworn=undefined; q.puppet=''; }
      p.stats.turns++;
      film?.turn(p,p.id+'’s turn');
      recalled.clear(); extra.dawn=0;
      for(const q of rivals(p)) for(const s of q.sources) if(s.card.name===skin && s.spent) {
        s.spent=false;
        log(q.id+' untaps '+skin+' during '+p.id+'’s untap step.');
      }
      for(const q of rivals(p)) if(hasEngine(q,'Unwinding Clock')) {
        untapPermanents(q,true);
        log(q.id+' untaps artifacts with Unwinding Clock.');
      }
      for(const q of rivals(p)) if(count(q,muse)) {
        for(const u of q.board) u.tapped=false;
        for(const s of q.sources) s.spent=false;
        for(const item of q.artifacts) { tappedArtifacts.delete(item); tappedNexus.delete(item); }
        const ring=ringOf(q);
        if(ring) rings.get(ring)!.tapped=false;
        log(q.id+' untaps permanents with Seedborn Muse.');
      }
      // Storage Matrix: one kind of permanent wakes up, whichever is worth the most.
      const matrix=p.scripted && alive().some(q=>q.artifacts.some(c=>!tappedArtifacts.has(c) && c.prog?.statics.some(s=>s.rule==='storage'))), shut8=matrix?{units:p.board.filter(u=>u.tapped),sources:p.sources.filter(s=>s.spent),items:p.artifacts.filter(c=>tappedArtifacts.has(c))}:undefined;
      for(const item of p.artifacts) if(!heldItems.has(item)) { tappedArtifacts.delete(item); tappedNexus.delete(item); }
      const ring=ringOf(p);
      if(ring) rings.get(ring)!.tapped=false;
      if(protectedPlayers.delete(p)) log(p.id+' loses protection from everything as the turn begins.');
      if(missed(p,'untap') || (p.scripted && all.some(q=>!q.out && ruled(q,'sandsoftime' as never)))) { for(const u of p.board) if(u.tapped) u.iced=true; for(const s of p.sources) if(s.spent) dozing.add(s.card); log(p.id+' skips untapping.'); }
      if(p.scripted) { const h=hoarding(p); p.hoard=h?Math.min(60,p.hoard+p.sources.reduce((n,s)=>n+(!s.spent && s.card.kind==='land' && (!h.only || (s.colors|s.card.colors)&16)?Math.max(1,s.amount):0),0)):0; }
      const woke=p.watching || capped(p).length?p.board.filter(u=>u.tapped):[], drained=p.sources.filter(s=>s.spent);
      if(p.scripted) wakened.set(p,p.board.filter(u=>u.tapped).length+p.sources.filter(s=>s.spent).length);
      for (const u of p.board) { const held=u.tapped && !!u.stuns; if(held && !(p.scripted && rivals(p).some(q=>ruled(q,'frozenFast')))) u.stuns!--; u.tapped=u.tapped && (held || !!u.iced || ((u.auras.length>0 || u.equipment.length>0) && has(u,'frozen')) || (!!p.scripted && has(u,'stuck'))); u.iced=false; u.sick = u.usedZombieCast = false; }
      const webby=p.scripted && all.some(q=>!q.out && ruled(q,'tsabo' as never));
      const starved=p.scripted && rivals(p).some(q=>ruled(q,'hunger'));
      for(const s of p.sources) {
        if(s.card.name===woodland) mature.add(s.card);
        if(exerted.delete(s)) { log(p.id+' skips untapping '+arena+'.'); continue; }
        if(dozing.delete(s.card)) continue;
        if(webby && s.spent && s.card.kind==='land' && (s.card.prog?.actives ?? []).some(a=>!a.from && !a.effects.every(e=>e.do==='mana'))) continue;
        if(starved && s.spent && s.card.kind==='land') { if(!parched.delete(s.card)) { parched.add(s.card); continue; } }
        if(!monoliths.has(s.card.name) && s.card.name!=='Mana Vault' && !heldItems.has(s.card)) s.spent=false;
      }
      if(shut8) { const value={land:shut8.sources.filter(s=>s.card.kind==='land').length*1.6,creature:shut8.units.reduce((n,u)=>n+1+power(p,u)*0.6,0),artifact:shut8.sources.filter(s=>s.card.artifact).length*1.7+shut8.items.length*1.5+shut8.units.filter(u=>u.card.artifact).length*2}, kind=(Object.keys(value) as (keyof typeof value)[]).sort((a,b)=>value[b]-value[a])[0], fits8=(c:Piece)=>kind==='land'?c.kind==='land':kind==='artifact'?!!c.artifact:c.kind==='body'; if(value[kind]>0) { for(const u of shut8.units) if(p.board.includes(u) && !fits8(u.card)) u.tapped=true; for(const s of shut8.sources) if(p.sources.includes(s) && !fits8(s.card) && (s.card.kind==='land' || s.card.artifact || s.card.kind==='body')) s.spent=true; for(const c of shut8.items) if(!fits8(c)) tappedArtifacts.add(c); log(p.id+' can untap only '+kind+'s with Storage Matrix.'); } }
      // "Players can't untap more than one land": the best of what woke up stays that way.
      for(const {f,n,by} of capped(p)) {
        const up=[...woke.filter(u=>!u.tapped && p.board.includes(u) && fits(f,u.card,p,by)).map(u=>({u,s:undefined,v:power(p,u)+u.card.cost})),...drained.filter(s=>!s.spent && p.sources.includes(s) && fits(f,s.card,p,by)).map(s=>({u:undefined,s,v:s.card.kind==='land'?1:2}))].sort((a,b)=>b.v-a.v).slice(n);
        for(const x of up) if(x.u) x.u.tapped=true; else x.s!.spent=true;
        if(up.length) log(by.name+' keeps '+up.length+' of '+p.id+'’s permanents from untapping.');
      }
      for(const u of woke) if(!u.tapped && p.board.includes(u)) text.fire('untapped',{p,unit:u});
      { const orbs=alive().reduce((n,q)=>n+(q.scripted?ruled(q,'orb'):0),0), up=orbs?woke.filter(u=>!u.tapped).length+drained.filter(s=>!s.spent).length:0; if(up) { mill(p,Math.min(up*orbs,p.library.length)); log(p.id+' mills '+up*orbs+' for untapping.'); } }
      for(const w of p.walkers) w.activated=w.again=false;
      ebb();
      if(rebounds.has(p)) reboundUpkeep(p);
      if(p.out || alive().length<2) continue;
      upkeep(p);
      if(p.out || alive().length<2) continue;
      if(count(p,'Felidar Sovereign') && p.life>=40) win(p,'Felidar Sovereign');
      if(controls(p,'Test of Endurance') && p.life>=50) win(p,'Test of Endurance');
      for(const u of p.board.slice()) if(u.card.entry==='scrawling') {
        for(let i=repeats(p,u.card);i>0 && !p.out && alive().length>1;i--) {
          drawTogether(all.slice(active).concat(all.slice(0,active)).filter(q=>!q.out),1);
          log(p.id+' has each player draw with Scrawling Crawler.');
        }
      }
      if(controls(p,'Phyrexian Arena')) {
        draw(p,1);
        if(!p.out) drain(p,1,'Phyrexian Arena');
        log(p.id+' resolves Phyrexian Arena.');
      }
      ebb();
      if(!p.out && (turn || all.length !== 2) && !ruled(p,'noDraw') && !missed(p,'draw')) {
        draw(p,1,undefined,true);
        for(const q of alive()) for(const c of q.artifacts) if(c.entry==='mine' && !tappedArtifacts.has(c) && !suppressed.has(c) && !p.out) {
          draw(p,1);
          log(p.id+' draws with Howling Mine.');
        }
        if(!p.out && controls(p,sylvan)) sylvanDraw(p);
        for(const s of p.sources) if(!p.out && s.card.name==='Mana Vault' && s.spent && !protectedPlayers.has(p)) {
          drain(p,1,'Mana Vault');
          log(p.id+' takes 1 damage from Mana Vault.');
        }
      }
      ebb();
      if (p.out) continue;
      if(p.watching) {
        for(const c of p.enchantments.slice()) if(lore.has(c)) tell(p,c);
        for(const u of p.board.slice()) if(u.card.prog?.chapters && lore.has(u.card) && p.board.includes(u)) tell(p,u.card);
        // Radiation: that many cards milled, and a life and a counter gone for each that isn't a land.
        if(p.rads>0) { const before=p.graveyard.length, k=mill(p,p.rads), n=p.graveyard.slice(before).filter(c=>c.kind!=='land').length; p.rads=Math.max(0,p.rads-n); log(p.id+' mills '+k+' for radiation'+(n?' and loses '+n+' life':'')+'.'); if(n) { if(ruled(p,'gamma')) gainLife(p,n); else drain(p,n,'radiation'); } if(p.out || alive().length<2) continue; }
        text.newWave(); text.fire('main',{p});
        if(p.out || alive().length<2) continue;
      }
      if(p.strings) { const {again}=p.strings, by=all.find(q=>q.id===p.strings!.by)!; p.strings=undefined; if(!by.out) { p.puppet=by.id; for(const u of p.board) u.sworn=by; log(by.id+' controls '+p.id+'’s turn. Nothing useful gets cast.'); } if(again) extra.turn++; }
      film?.phase('Main');
      for(const s of p.sources.slice()) if(chapters.has(s.card)) advanceSaga(p,s.card,1);
      for(const w of p.walkers.slice()) useLoyalty(p,w);
      for(const card of p.enchantments) if(card.entry==='blackMarket' && charges.get(card)) {
        const amount=charges.get(card)!;
        p.floating.push({amount,colors:4,spent:false});
        log(p.id+' adds '+amount+' black mana with Black Market.');
      }
      if(p.hoard) { const h=hoarding(p); if(h) { p.floating.push({colors:h.color,amount:p.hoard,spent:false}); log(p.id+' still has '+p.hoard+' unspent mana.'); } p.hoard=0; }
      if(p.bank) {
        p.floating.push({colors:32,amount:p.bank,spent:false});
        log(p.id+' gets '+p.bank+' colorless mana from Mana Drain.');
        p.bank=0;
      }
      for(let i=copies(p,connections);i>0 && !p.out;i--) {
        const cards=p.life>6 && p.library.length>1;
        const creature=p.life>11;
        const cost=1+(cards?2:0)+(creature?3:0);
        treasure(p,1,connections);
        if(!p.out) drain(p,1,connections);
        if(cards && !p.out) {
          draw(p,1);
          if(!p.out) drain(p,2,connections);
        }
        if(creature && !p.out) createBodies(p,1,{...creatureToken('Shapeshifter',3,'changeling'),t:2,printedColors:0});
        if(creature && !p.out) drain(p,3,connections);
        log(p.id+' uses '+connections+' for Treasure'+(cards?', a card':'')+(creature?', a Shapeshifter':'')+' and loses '+cost+' life.');
      }
      let plays=0;
      p.extraPlays=0;
      const tried=new Set<Piece>(), keen=new Set<Piece>();
      while(!overflow && !p.out && alive().length>1) {
        if(p.watching) stir(p);
        checkHandSize(p);
        if(p.out || alive().length<2) break;
        if(useRecoveredFetch(p) || turnUp(p) || useSpear(p)) continue;
        if(p.artifacts.length && useEngines(p)) continue;
        if(channel(p) || cycleLand(p)) continue;
        const allowance=p.scripted && (ruled(p,'noLands') || rivals(p).some(q=>ruled(q,'wardLands') && p.lands>q.lands))?0:1+p.extraPlays+p.board.filter(u=>u.card.entry==='icetill').length+count(p,dryad)+count(p,'Aesi, Tyrant of Gyre Strait')+
          2*count(p,'Azusa, Lost but Seeking')+p.enchantments.filter(c=>c.name==='Exploration').length+ruled(p,'land')+all.reduce((n,q)=>n+(q.out?0:ruled(q,'landEach')),0);
        const stolen=p.board.length && useVoid(p,plays<allowance);
        if(stolen) {
          if(stolen==='land') plays++;
          continue;
        }
        const unlocked=useBridge(p,plays<allowance);
        if(unlocked) {
          if(unlocked==='land') plays++;
          continue;
        }
        // Whatever watches for lands comes down first, when it can be paid for without this one.
        if(!p.plain && plays<allowance && p.hand.some(c=>c.kind==='land')) {
          const watcher=p.hand.find(c=>!keen.has(c) && !c.spell && c.cost>0 && !c.proxy && ['body','enchantment'].includes(c.kind) && /landfall|whenever a land [^.]*enters/i.test(c.said ?? '') && !!payment(available(p),c.needs,discounted(p,c)));
          if(watcher) { keen.add(watcher); aiming=watcher; const done=cast(p); aiming=undefined; if(done) continue; }
        }
        if(plays<allowance && playLand(p)) {
          plays++;
        } else if(p.command.length && retrieveCommander(p)) {
          continue;
        } else if(p.artifacts.length && useRing(p)) {
          continue;
        } else if(p.lines.length && goOff(p)) {
          continue;
        } else if(p.artifacts.length && repeatCrawler(p)) {
          continue;
        } else if(loopLimit || overflow || p.out || alive().length<2) break;
        else if((p.loose.length || p.board.some(u=>u.equipment.length && u.card.name!==balan)) &&
          p.board.some(u=>u.card.name===balan || ready(p,u)) && equip(p,tried)) continue;
        else if(p.scripted && text.fuller(p,2.4)) continue;
        else if(p.scripted && text.lurking(p)) break; // Mana for the ninjas.
        else if(!cast(p) && !(p.loose.length && equip(p,tried))) {
          if(p.watching && (text.act(p) || text.fuller(p,0.9) || text.detour(p))) continue;
          if(p.sources.some(s=>chapters.has(s.card) && construct(p,s.card))) continue;
          if(useWoodland(p) || cycleSpell(p) || useLibrary(p,plays<allowance) || spareMana(p)) continue;
          landscape(p);
          if(!p.out) recharge(p,false);
          break;
        }
      }
      checkHandSize(p);
      if(loopLimit) return;
      if(!plays && !p.out) { p.stats.misses++; if(p.stats.turns<=4) p.stats.early++; log(p.id+' misses a land drop.'); }
      if(overflow) break;
      if(!p.out && alive().length>1) {
        for(const u of p.board.slice()) if(u.card.name==='Imperious Perfect' && ready(p,u)) {
          const sources=available(p), plan=tribalPayment(p,sources,u.card,[16],1,true);
          if(plan) { spend(p,sources,plan); u.tapped=true; token(p,'Elf'); log(p.id+' creates '+tokenFactor(p)+' × Elf with Imperious Perfect.'); }
        }
        activate(p);
      }
      if(p.scripted && hoarding(p)) p.hoard+=p.floating.reduce((n,s)=>n+(s.spent?0:s.amount),0);
      ebb();
      if(p.out || alive().length<2) continue;
      if(overflow) break;
      crewUp(p);
      wakeUp(p);
      nagged(p);
      if(p.puppet && alive().length<3) log(p.puppet+' keeps '+p.id+'’s creatures at home.'); else if(missed(p,'combat')) log(p.id+' skips combat.'); else combat(p);
      parting=true; for(const act of pendingCombat.splice(0)) if(!p.out && alive().length>1) act(); parting=false;
      casualties();
      film?.peace();
      for(let n=0;extra.combat && n<20 && !p.out && alive().length>1 && !overflow && !loopLimit;n++) { extra.combat--; log(p.id+' takes another combat phase.'); if(extra.fresh) { extra.fresh--; for(const u of p.board) u.tapped=false; } combat(p); film?.peace(); }
      film?.phase('Second main');
      charging=undefined;
      if(p.watching && !p.out && !overflow && alive().length>1) {
        text.newWave(); text.fire('main2',{p});
        const second=()=>{ while(!loopLimit && !overflow && !p.out && alive().length>1 && (text.act(p) || text.fuller(p,2.4) || cast(p) || text.fuller(p,0.9) || text.detour(p))); };
        second();
        // A spell cast now can still send everybody back into the fight.
        for(let n=0;extra.combat && n<20 && !p.out && alive().length>1 && !overflow && !loopLimit;n++) {
          extra.combat--; log(p.id+' takes another combat phase.');
          if(extra.fresh) { extra.fresh--; for(const u of p.board) u.tapped=false; }
          combat(p);
          parting=true; for(const act of pendingCombat.splice(0)) if(!p.out && alive().length>1) act(); parting=false;
          casualties(); film?.peace();
          if(p.out || alive().length<2) break;
          film?.phase('Second main'); second();
        }
        if(p.out || alive().length<2) continue;
        for(let n=0;extra.dawn && n<10 && !p.out && alive().length>1 && !overflow && !loopLimit;n++) {
          extra.dawn--;
          // Untap, upkeep and draw. Nothing can be cast at sorcery speed afterwards, but it's all untapped for the others' turns.
          for(const u of p.board) { u.tapped=u.tapped && (!!u.iced || ((u.auras.length>0 || u.equipment.length>0) && has(u,'frozen')) || has(u,'stuck')); u.iced=false; }
          for(const s of p.sources) if(!monoliths.has(s.card.name) && s.card.name!=='Mana Vault' && !heldItems.has(s.card)) s.spent=false;
          for(const item of p.artifacts) if(!heldItems.has(item)) { tappedArtifacts.delete(item); tappedNexus.delete(item); }
          const ring=ringOf(p);
          if(ring) rings.get(ring)!.tapped=false;
          log(p.id+' has another beginning phase.');
          upkeep(p);
          if(!p.out && alive().length>1 && !ruled(p,'noDraw')) draw(p,1);
        }
        if(p.out || alive().length<2) continue;
      }
      // Combat mana expires. Only the active player's hit permissions survive
      // to this postcombat main phase, and lands cannot be cast.
      if(loot.length) {
        if(p.scripted && hoarding(p)) p.hoard+=p.floating.reduce((n,s)=>n+(s.spent?0:s.amount),0);
      ebb();
        for(const offer of loot.splice(0)) castExiled(p,offer);
      }
      // Double strike can hit one opponent twice. Count distinct opponents only.
      const hits=p.connected.size;
      for(let i=triggerCount(p,tymna);i>0 && !overflow && !p.out && alive().length>1 && hits && p.life>hits && !steady(p) && p.library.length>=hits;i--) {
        p.life-=hits;
        draw(p,hits);
        log(p.id+' pays '+hits+' life to draw with Tymna.');
      }
      for(const q of alive()) for(const card of q.enchantments.slice()) if(!card.proxy && card.name===breach) {
        q.enchantments.splice(q.enchantments.indexOf(card),1);
        q.stats.sacrifices++;
        leave(q,card);
        log(q.id+' sacrifices '+breach+' at the end step.');
      }
      if(!p.out && controls(p,'Wilderness Reclamation'))
        log(p.id+' '+untapLands(p,p.lands)+' with Wilderness Reclamation.');
      for(const u of p.board) u.attacking=false;
      for(const {q,b} of pierced.splice(0)) if(q.board.includes(b) && !q.out) sacrifice(q,b,'the Ring');
      if(!overflow && !p.out && alive().length>1) endEngines(p);
      if(mobilized.size && !p.out && alive().length>1) {
        const leaving=p.scripted && ruled(p,'warriorstay' as never)?[]:p.board.filter(u=>mobilized.has(u));
        if(leaving.length) {
          p.stats.sacrifices+=leaving.length;
          casualties(leaving.map(u=>({p,u})));
          batTriggers(p,leaving.length);
          log(p.id+' sacrifices '+leaving.length+' mobilized Warriors at end of turn.');
        }
      }
      for(let i=triggerCount(p,atraxa);i>0 && !overflow && !p.out;i--) proliferate(p,atraxa);
      if(overflow) break;
      for(const u of dashed) if(p.board.includes(u)) {
        remove(p,u,'hand');
        log(p.id+' returns '+ragavan+(u.card.cmd?' to the command zone':' to hand')+' after dash.');
      }
      dashed.clear();
      if(returning.length) endReturns();
      while (p.hand.length > (p.scripted && rivals(p).some(q=>ruled(q,'smallHand'))?0:Math.max(0,7-(p.scripted?rivals(p).reduce((n,q)=>n+standing(q).reduce((k,{card})=>k+(card.prog?.statics ?? NONE).reduce((j,s)=>j+(s.shrink && holds(q,s.cond,card)?s.shrink:s.shrinkTypes && holds(q,s.cond,card)?typesIn(q.graveyard):0),0),0),0)+standing(p).reduce((k,{card})=>k+(card.prog?.statics ?? NONE).reduce((j,s)=>j+(s.shrinkOwn??0),0),0):0))) && !noHandLimit.has(p) && !p.sources.some(s=>unlimited.has(s.card.name)) && !ruled(p,'hand') && !all.some(q=>!q.out && ruled(q,'handAll'))) {
        const at = p.hand.findIndex(c => c.kind === 'idle' || (p.lands >= 6 && c.kind === 'land'));
        const discarded=p.hand.splice(Math.max(0,at),1)[0];
        leave(p,discarded);
        log(p.id+' discards '+discarded.name+'.');
        if(p.watching) text.fire('discard',{p,piece:discarded});
      }
    }
  }
  try { playTurns(); } catch(error) {
    // A chain of triggers too long for the device's memory is a loop as far as this is concerned.
    if(error instanceof RangeError && /stack/i.test(error.message)) loopLimit=true;
    else if(error!==finished) throw error;
  }
  const winner = specialWinner ?? (!loopLimit && !overflow && alive().length===1 ? alive()[0].index : null);
  if(winner===null && !alive().length) reason='Simultaneous elimination · draw';
  else if (winner === null) reason = loopLimit && all.some(q=>text.locked(q))?'Endless loop · draw':loopLimit?'Loop limit reached · incomplete':overflow ? 'Creature limit reached · incomplete' : 'Round limit reached · incomplete';
  log(winner === null ? reason : letter(winner) + ' wins by ' + reason + '.');
  film?.end(winner===null?reason:letter(winner)+' wins');
  return { round, starter, winner, finish, reason, frames, film: film?.beats ?? [], stats: all.map(p => p.stats), exits, seed, simplified };
}
