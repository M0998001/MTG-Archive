import { teachings } from './modalLands.ts';
import { oracle, consult, maniac, altar, crawler } from './finishes.ts';
import { shuffle, type Piece } from './decks.ts';

export const braids='Braids, Arisen Nightmare', konrad='Syr Konrad, the Grim';
export const braidsText="At the beginning of your end step, you may sacrifice an artifact, creature, enchantment, land, or planeswalker. If you do, each opponent may sacrifice a permanent of their choice that shares a card type with it. For each opponent who doesn't, that player loses 2 life and you draw a card.";
export const konradText='Whenever another creature dies, or a creature card is put into a graveyard from anywhere other than the battlefield, or a creature card leaves your graveyard, Syr Konrad deals 1 damage to each opponent.\n{1}{B}: Each player mills a card.';

export const animateDead='Animate Dead';
export const animateText=`Enchant creature card in a graveyard
When this Aura enters, if it's on the battlefield, it loses "enchant creature card in a graveyard" and gains "enchant creature put onto the battlefield with this Aura." Return enchanted creature card to the battlefield under your control and attach this Aura to it. When this Aura leaves the battlefield, that creature's controller sacrifices it.
Enchanted creature gets -1/-0.`;
export const ragavan='Ragavan, Nimble Pilferer', etali='Etali, Primal Storm';
export const riseRealms='Rise of the Dark Realms', livingDeath='Living Death';
export const ragavanText="Whenever Ragavan deals combat damage to a player, create a Treasure token and exile the top card of that player's library. Until end of turn, you may cast that card.\nDash {1}{R}";
export const etaliText="Whenever Etali attacks, exile the top card of each player's library, then you may cast any number of spells from among those cards without paying their mana costs.";
export const riseText='Put all creature cards from all graveyards onto the battlefield under your control.';
export const livingText='Each player exiles all creature cards from their graveyard, then sacrifices all creatures they control, then puts all cards they exiled this way onto the battlefield.';

export type Zones = {
  ownerOf?:(c:Piece)=>Zones|undefined;
  /** A card that would finish a combo. */ seeks?:(c:Piece)=>boolean;
  replaceBurial?:(card:Piece)=>boolean;
  onBuried?:(n:number)=>void;
  library: Piece[]; hand: Piece[]; graveyard: Piece[]; exile: Piece[]; command: Piece[];
  rnd: () => number;
};

/** Cards that won't stay in a graveyard: they, or everything there, are shuffled into the library. */
export function sink(p:Zones,c:Piece) {
  const how=c.prog?.bury;
  if(!how || !p.graveyard.includes(c)) return;
  const back=how==='all'?p.graveyard.splice(0):p.graveyard.splice(p.graveyard.indexOf(c),1);
  p.library=shuffle(p.library.concat(back),p.rnd);
}

// Nonbattlefield moves only. Death triggers use last-known information instead.
export function buryCards(p:Zones,cards:Piece[]) {
  if(p.replaceBurial) cards=cards.filter(c=>!p.replaceBurial!(c));
  p.graveyard.push(...cards);
  for(const c of cards) sink(p,c);
  const n=cards.filter(c=>c.kind==='body').length;
  if(n) p.onBuried?.(n);
}

export function mill(p: Zones, amount: number) {
  const cards = p.library.splice(0,amount);
  buryCards(p,cards);
  return cards.length;
}

/** Whether something sends this card into exile instead. */
export const farewell:{fn?:(p:Zones,c:Piece)=>boolean}={};
// Pilots always opt to move their commander back to the command zone.
/** The other half of a planeswalker that two cards made. */
export const fusedWalkers = new WeakMap<Piece, Piece>();
export function leave(p: Zones, c: Piece, to: 'graveyard'|'hand'|'exile'|'library' = 'graveyard') {
  if(c.kind==='resource' || c.phantom) return;
  c=c.front??c;
  const mate=fusedWalkers.get(c); if(mate) { fusedWalkers.delete(c); leave(p,mate,to); }
  p=p.ownerOf?.(c)??p;
  if(to==='graveyard' && !c.cmd && farewell.fn?.(p,c)) to='exile';
  // A god asleep or a vehicle between trips is itself again anywhere else.
  if(c.prog?.sleeps || c.prog?.endures) c.kind='body';
  if(c.first) { c.prog=c.first; c.first=undefined; }
  if (c.cmd) p.command.push(c);
  else if(to==='graveyard' && c.kind==='body') buryCards(p,[c]);
  else if(to!=='graveyard' || !p.replaceBurial?.(c)) { p[to].push(c); if(to==='graveyard') sink(p,c); }
}

export const mapName='Expedition Map';
export const intent='Diabolic Intent';
export const rotation='Crop Rotation';
export const sanctuary='Mystic Sanctuary';
export const ruin='Buried Ruin';
export const academy='Academy Ruins';
export const hall="Hall of Heliod's Generosity";
export const tower='Phyrexian Tower';
export const market='High Market';
export const trader='Warren Soultrader';
export const bombardment='Goblin Bombardment';
export const marauder='Accursed Marauder';
export const tax='Land Tax';

export const takenuma='Takenuma, Abandoned Mire', titan='Sun Titan', sevinne="Sevinne's Reclamation";
export const loran='Loran of the Third Path', closet="Conjurer's Closet", recommission='Recommission';
export const enchantmentFinders=['Auramancer','Monk Idealist'];
export const artifactFinders=['Myr Retriever','Junk Diver'];
export const hunter='Treasure Hunter';
export const recoveryBodies=[titan,loran,hunter,...enchantmentFinders,...artifactFinders];

export const recovery = new Set(['revive','victimize','returnBody','regrow','returnSpell','restorePermanent']);
const rating = (c: Piece) => c.kind === 'body' ? c.p + c.t + c.cost : c.kind === 'land' ? 0 : c.cost + 2;

export function smallPermanents(p:Zones,source:string) {
  return p.graveyard.filter(x=>!x.proxy && !x.spell && x.cost<=3 &&
    (x.kind==='body' || x.artifact || (source!==recommission &&
      (x.kind==='land' || x.enchantment || x.kind==='walker'))))
    .sort((a,b)=>rating(b)-rating(a));
}

export function returnCandidate(p:Zones,source:Piece) {
  return p.graveyard.filter(x=>x!==source && (source.name===takenuma?
    x.kind==='body' || x.kind==='walker':enchantmentFinders.includes(source.name)?x.enchantment:x.artifact))
    .sort((a,b)=>rating(b)-rating(a))[0];
}

// Select targets before the spell is put on the stack. Cards remain in the graveyard until resolution.
export function graveTargets(p: Zones, c: Piece, life: number): Piece[] {
  if (!recovery.has(c.kind)) return [];
  if(c.kind==='restorePermanent') return smallPermanents(p,c.name).slice(0,1);
  const candidates = p.graveyard.filter(x => {
    if (c.kind === 'regrow') return true;
    if (c.kind === 'returnSpell') return x.spell;
    if (c.name === 'Reanimate' && life <= x.cost) return false;
    return x.kind === 'body';
  });
  return candidates.sort((a,b) => rating(b)-rating(a)).slice(0,c.kind === 'victimize' ? 2 : 1);
}

export function recoveryCard(p:Zones,name:string) {
  return p.graveyard.filter(x=>name===sanctuary?x.spell:name===hall?x.enchantment:x.artifact)
    .sort((a,b)=>rating(b)-rating(a))[0];
}

// Library order is hidden. Rank land choices by missing colors, then by utility.
export function searchLands(p:Zones,amount:number,basic:boolean,weight:(c:Piece)=>number) {
  const rank=(c:Piece)=>weight(c)+Number(!c.basic && c.entry!=='bounceLand')-
    Number(c.entry==='bounceLand')-Number(c.entry==='tapped')/2;
  const picked=p.library.filter(c=>c.kind==='land' && (!basic || c.basic))
    .sort((a,b)=>rank(b)-rank(a) || a.name.localeCompare(b.name,'en')).slice(0,amount);
  for(const card of picked) p.library.splice(p.library.indexOf(card),1);
  p.library=shuffle(p.library,p.rnd);
  return picked;
}

export const tutors = new Set(['tutor','topTutor','bury']);
// Inspect library contents only when resolving a legal search. Order cannot influence the choice.
export function searchLibrary(p: Zones, spell: Piece, lands: number) {
  const bury = spell.kind === 'bury';
  const eligible = p.library.filter(c => {
    if (spell.entry==='armory') return c.subtypes.includes('Aura') || c.subtypes.includes('Equipment');
    if (spell.entry==='recruiter') return c.kind==='body' && c.p<=2;
    if (spell.entry==='idyllic') return c.enchantment;
    if (spell.entry==='call') return c.kind==='body';
    if (spell.entry==='equation') return c.spell;
    if (spell.name===teachings) return c.instant || c.flash;
    if (spell.name==='Fabricate') return !!c.artifact;
    if (bury || spell.name === 'Worldly Tutor') return c.kind === 'body';
    if (spell.name === 'Mystical Tutor') return c.spell;
    if (spell.name === 'Enlightened Tutor') return c.craft;
    return true;
  });
  function score(c: Piece) {
    if (bury) return rating(c);
    if (p.seeks?.(c)) return 125;
    if (c.name===consult && p.hand.some(x=>x.name===oracle || x.name===maniac)) return 130;
    if (c.name===oracle && p.hand.some(x=>x.name===consult)) return 130;
    if (c.name===altar && p.hand.concat(p.graveyard).some(x=>x.name===crawler)) return 120;
    if (c.name===crawler && p.hand.some(x=>x.name===altar)) return 120;
    if (lands < 4 && c.kind === 'land') return 100;
    if (c.kind === 'revive' && p.graveyard.some(x => x.kind === 'body')) return 50;
    return rating(c) - Math.max(0,c.cost-lands-1)*4 - (tutors.has(c.kind) ? 30 : 0);
  }
  const chosen = eligible.sort((a,b) => score(b)-score(a) || a.name.localeCompare(b.name,'en'))
    .slice(0,spell.name === 'Buried Alive' ? 3 : 1);
  for (const card of chosen) p.library.splice(p.library.indexOf(card),1);
  if (bury) buryCards(p,chosen);
  else if(spell.kind!=='topTutor') p.hand.push(...chosen);
  if(spell.name==='Gamble' && p.hand.length) {
    const [lost]=p.hand.splice(Math.floor(p.rnd()*p.hand.length),1);
    leave(p,lost);
  }
  p.library = shuffle(p.library,p.rnd);
  if (spell.kind === 'topTutor') p.library.unshift(...chosen);
  return chosen.map(c => c.name);
}

// Choose from the pilot's hand only. Stable sorting breaks equal scores in hand order.
// Re-evaluate after each pick so a second discard can preserve the last needed land.
export function selectCards(p: Zones & {life:number; lands:number}, putBack: boolean, amount=2) {
  const moved: Piece[]=[];
  const {lands,life}=p;
  while(moved.length<amount && p.hand.length) {
    const spare=p.hand.filter(c=>c.kind==='land').length>Math.max(0,5-lands);
    const revive=!putBack && p.hand.find(c=>c.kind==='revive');
    function keep(c:Piece) {
      if(p.seeks?.(c)) return 60;
      if(c.kind==='idle') return -100;
      if(c.kind==='land') return spare ? -5 : 30;
      if(!putBack && (c.kind==='looting' || c.name===crawler)) return -10;
      if(revive && c.kind==='body' && (revive.name!=='Reanimate' || c.cost<life)) return -20-c.cost;
      if(c.kind==='revive' && (moved.some(x=>x.kind==='body') || p.graveyard.some(x=>x.kind==='body'))) return 25;
      return 10-Math.max(0,c.cost-lands-1);
    }
    const card=p.hand.slice().sort((a,b)=>keep(a)-keep(b))[0];
    p.hand.splice(p.hand.indexOf(card),1);
    moved.push(card);
  }
  // Redraw the more useful of the two first. A later search can shuffle both away.
  if(putBack) p.library.unshift(...moved.reverse());
  else buryCards(p,moved);
  return moved;
}

// Rank only the cards the pilot may look at. Ties preserve library order.
export function arrangeTop(p:Zones & {lands:number}, action:'scry'|'surveil'|'ponder'|'order', n:number, allowEmpty=false) {
  const viewed=p.library.splice(0,n);
  const mana=p.lands+p.hand.filter(c=>c.kind==='land').length;
  let needed=Math.max(0,5-mana);
  const scored=viewed.map(card=>{
    let value=card.kind==='idle'?-10:Math.min(6,6+mana-card.cost);
    if(card.kind==='land') value=needed-- > 0 ? 8 : -2;
    if(action==='surveil' && (card.kind==='looting' || card.name===crawler ||
      (card.kind==='body' && p.hand.some(x=>x.kind==='revive')))) value=-5;
    return {card,value};
  }).sort((a,b)=>b.value-a.value);
  if(action==='ponder' || action==='order') {
    p.library.unshift(...scored.map(x=>x.card));
    const mix=action==='ponder' && scored.length>0 && scored[0].value<0;
    if(mix) p.library=shuffle(p.library,p.rnd);
    return {moved:0,mix};
  }
  const keep=scored.filter(x=>x.value>=0).length;
  // Avoid voluntarily emptying the library just before a mandatory draw.
  const min=action==='surveil' && !allowEmpty && !p.library.length?1:0;
  const moved=scored.splice(Math.max(keep,min)).map(x=>x.card);
  p.library.unshift(...scored.map(x=>x.card));
  if(action==='surveil') buryCards(p,moved);
  else p.library.push(...moved);
  return {moved:moved.length,mix:false};
}
