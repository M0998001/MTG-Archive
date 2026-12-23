import { atraxa, coreCounters, dualLands, fynn } from './counters.ts';
import { linden, approach, oracle, consult, altar, maniac } from './finishes.ts';
import { fox, whiteAuras } from './auras.ts';
import { balan, gear } from './equipment.ts';
import { modalFaces } from './modalLands.ts';
import { rules } from './rules.ts';
import { requirements } from './mana.ts';
import type { Card, CardDB } from '../core/cards.ts';
import { checkDeck, resolve } from '../core/formats.ts';
import { bracketFloor } from '../core/power.ts';
import type { DeckCard } from '../store/types.ts';

export type List = { name: string; cards: DeckCard[] };
export type Piece = {
  smallArtifact?:boolean; construct?:boolean; extraType?:string; immune?:number; pump?:ReturnType<typeof rules>['pump']; guardDraw?:boolean; guardScry?:boolean;
  cycle?:ReturnType<typeof rules>['cycle']; select?:ReturnType<typeof rules>['select'];
  aura?:ReturnType<typeof rules>['aura']; benefit?:ReturnType<typeof rules>['benefit'];
  stored?:{plus:number;durable:boolean};
  creates?:ReturnType<typeof rules>['creates']; kit?:ReturnType<typeof rules>['kit'];
  back?:{name:string;colors:number;entry:string}; front?:Piece; flash?:boolean;
  printedColors?:number; drawOnEntry?:boolean; white?:boolean; enchantment?:boolean; stamp?:number; artifact?:boolean; legendary?:boolean; name: string; needs: number[]; colors: number; typed: number; entry: string; subtypes: string[]; basic: boolean; cost: number; p: number; t: number; kind: string;
  text: string; craft: boolean; black: boolean; instant?:boolean; spell?: boolean; cmd: boolean; proxy: boolean;
};
export type Seat = { name: string; identity: number; library: Piece[]; command: Piece[]; gaps: string[] };
export type Setup = { seat?: Seat; error?: string };

export function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = (t + Math.imul(t ^ t >>> 7, 61 | t)) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export function shuffle<T>(cards: T[], rnd: () => number) {
  const a = cards.slice();
  for (let i = a.length - 1; i > 0; --i) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function piece(c: Card, cmd = false): Piece {
  const modal=modalFaces(c);
  if(modal) {
    const {front,land,kind,colors}=modal;
    const card=piece({...c,...front,layout:'normal',faces:undefined,produces:colors},cmd);
    return {...card,back:land,kind,colors,proxy:false,entry:'ready',
      text:front.name==='Akoum Warrior'?'trample':''};
  }
  const creature = /\bCreature\b/.test(c.type);
  const numeric = /^\d+$/.test(c.power ?? '') && /^\d+$/.test(c.toughness ?? '');
  const text = c.text.trim().toLowerCase();
  const {pump,immune,guardDraw,guardScry,cycle,select,aura,benefit,creates,kit,drawOnEntry,kind:known, colors, typed, entry, subtypes, abilities} = rules(c);
  const cost = Math.max(0, Math.ceil(c.mv));
  const fallback = /\bLand\b/.test(c.type) ? 'land' : creature ? 'body'
    : /destroy all creatures/.test(text) ? 'wipe' : /destroy target creature/.test(text) ? 'destroy'
    : /draw (two|three) cards/.test(text) ? 'draw2' : /add \{/.test(text) ? 'rock' : 'idle';
  return { pump,immune,guardDraw,guardScry,cycle,select,aura,benefit,creates,kit,flash:c.keywords.includes('Flash') || /^Flash\b/im.test(c.text), printedColors:c.colors, drawOnEntry, name: c.name, white:!!(c.colors&1), enchantment:c.type.includes('Enchantment'), artifact:c.type.includes('Artifact'), legendary:c.type.includes('Legendary'), craft: /Artifact|Enchantment/.test(c.type), black: !!(c.colors & 4), instant:/\bInstant\b/.test(c.type), spell: /Instant|Sorcery/.test(c.type), smallArtifact:c.type.includes('Artifact') && /^\{[01]\}$/.test(c.mana), extraType:c.type.match(/\b(Kindred|Battle)\b/)?.[1], needs: entry==='dismember'?[4,4]:c.mana==='{3}{U/P}' && (known==='body' || entry==='gambit')?[2]:requirements(c.mana), colors, typed, entry, subtypes, basic: /\bBasic\b/.test(c.type), cost, kind: known ?? fallback, cmd, proxy: !known,
    p: numeric ? Number(c.power) : Math.max(1, cost - 1), t: numeric ? Number(c.toughness) : Math.max(1, cost),
    text: creature ? (known ? abilities : c.keywords.join('|').toLowerCase()) : known==='land'?abilities:'' };
}

const substitute: Record<string,string> = {
  idle: 'No effect', body: 'Basic creature stats and supported keywords', land: 'Estimated mana source',
  draw2: 'Draw two cards', rock: 'Mana source', wipe: 'Destroy all creatures', destroy: 'Destroy one creature',
};

export function prepare(db: CardDB, list: List): Setup {
  const cards = list.cards.filter(c => c.board !== 'maybe');
  if (cards.some(c => c.board === 'side' || !Number.isSafeInteger(c.qty) || c.qty < 1 || c.qty > 100))
    return { error: 'Remove the sideboard or correct the quantities first.' };
  const check = checkDeck(db, cards, 'commander');
  if (!check.legal || check.count !== 100 || check.unknown)
    return { error: check.issues.filter(i => i.level === 'error').map(i => i.text).slice(0, 3).join(' ') || 'Choose a legal 100-card Commander list.' };
  const seat: Seat = { name: list.name, identity: 0, library: [], command: [], gaps: [] };

  for (const { card, qty, board } of resolve(db, { cards })) {
    const item = piece(card, board === 'command');
    if (item.cmd) seat.identity |= card.identity;
    if (item.proxy) seat.gaps.push(item.name + ' → ' + (substitute[item.kind] ?? 'No effect'));
    for (let i = 0; i < qty; i++) (item.cmd ? seat.command : seat.library).push(item);
  }
  return { seat };
}

export const plans = [
  { name: 'Rabbit swarm', leader: 'Isamaru, Hound of Konda', land: 'Plains', core: 'Hare Apparent',
    support: ['Holy Day','Make a Stand','Swords to Plowshares', 'Glorious Anthem', 'Inspired Charge', 'Raise the Alarm', 'Day of Judgment', 'Fortify', 'Wrath of God'] },
  { name: 'Rat pack', leader: 'Yargle, Glutton of Urborg', land: 'Swamp', core: 'Rat Colony',
    support: ['Murder', "Night's Whisper", 'Sign in Blood', 'Doom Blade', "Hero's Downfall", 'Damnation'] },
  { name: 'Empty libraries', leader: 'Talrand, Sky Summoner', land: 'Island', core: 'Persistent Petitioners',
    support: ['Counterspell', 'Divination', 'Cancel', 'Concentrate', 'Inspiration', 'Weave Fate', 'Counsel of the Soratami'] },
  {name:'Elf alliance', leader:'Lathril, Blade of the Elves', land:'Forest', core:'',
    support:['Snakeskin Veil','Fog',"Tamiyo's Safekeeping",'Blossoming Defense','Llanowar Elves','Elvish Mystic','Fyndhorn Elves','Priest of Titania','Elvish Archdruid','Imperious Perfect','Elvish Visionary','Llanowar Tribe','Beast Whisperer','Elven Ambush','Elvish Promenade','Overrun','Cultivate',"Kodama's Reach",'Rampant Growth','Murder','Sign in Blood',"Night's Whisper","Hero's Downfall",'Doom Blade','Llanowar Visionary','Birds of Paradise']},
  {name:'Goblin uprising', leader:'Krenko, Mob Boss', land:'Mountain', core:'',
    support:['Goblin Instigator','Shatter','Smelt','Goblin Warchief','Goblin Chieftain','Krenko, Tin Street Kingpin','Dragon Fodder',"Krenko's Command",'Hordeling Outburst','Goblin Rally','Lightning Bolt','Lightning Strike','Incinerate','Searing Spear','Shock','Young Pyromancer','Guttersnipe']},
  {name:'Zombie revival', leader:'Gisa and Geralf', land:'Swamp', core:'',
    support:["Stitcher's Supplier",'Gravecrawler','Tormod, the Desecrator','Death Baron','Gravedigger','Armored Skaab','Crow of Dark Tidings','Victimize','Zombify','Buried Alive','Diabolic Tutor','Diregraf Ghoul','Reanimate','Bojuka Bog','Raise Dead','Walking Corpse','Murder','Doom Blade','Negate','Shore Up','Counterspell',"Night's Whisper",'Sign in Blood','Consider','Rise Again']},
  {name:'Sacrifice and drain', leader:'Ayara, First of Locthwain', land:'Swamp', core:'',
    support:['Blood Artist','Falkenrath Noble','Zulaport Cutthroat','Vindictive Vampire','Carrion Feeder','Doomed Dissenter','Nested Shambler','Village Rites','Corrupted Conviction','Gravecrawler',"Stitcher's Supplier",'Victimize','Gravedigger','Death Baron','Reanimate','Raise Dead','Damnation','Murder','Doom Blade','Diabolic Tutor','Walking Corpse','Zombify','Diregraf Ghoul']},
  {name:'Armored knight', leader:balan, land:'Plains', core:'',
    support:['Sram, Senior Edificer','Danitha Capashen, Paragon','Disenchant','Swords to Plowshares','Path to Exile','Raise the Alarm','Wrath of God',"Blacksmith's Skill",'Adamant Will','Soul Warden','Glorious Anthem']},
  {name:'Aura mastery', leader:fox, land:'Plains', core:'',
    support:['Sram, Senior Edificer','Danitha Capashen, Paragon','Kor Spiritdancer',"Blacksmith's Skill",'Make a Stand','Mesa Enchantress','Disenchant','Swords to Plowshares','Path to Exile','Glorious Anthem']},
  {name:'Life and victory', leader:linden, land:'Plains', core:'',
    support:['Felidar Sovereign','Test of Endurance',approach,'Revitalize','Soul Warden',"Soul's Attendant",'Raise the Alarm','Glorious Anthem','Divine Favor','Swords to Plowshares','Path to Exile','Disenchant','Angelic Gift','Make a Stand','Holy Day','Lifelink','Battle Mastery','Basilisk Collar','Loxodon Warhammer']},
  {name:'Poison and proliferation', leader:atraxa, land:'Forest', core:'',
    support:[fynn,'Conclave Mentor','Hardened Scales','Good-Fortune Unicorn','Pollenbright Druid','Llanowar Elves','Elvish Mystic','Fyndhorn Elves','Sword of Vengeance',
      'Negate','Swords to Plowshares','Path to Exile','Doom Blade','Disenchant','Blossoming Defense',
      'Fireshrieker','Swiftfoot Boots','Basilisk Collar',"Hero's Downfall"]},
];

// Cache only immutable catalog data. The caller gets a fresh shuffled array for each seat.
const pools = new WeakMap<CardDB,Map<number,Card[]>>();
function pool(db:CardDB,identity:number) {
  let byColor=pools.get(db);
  if(!byColor) { byColor=new Map(); pools.set(db,byColor); }
  let cards=byColor.get(identity);
  if(!cards) {
    cards=db.cards.filter(c=>!(c.identity & ~identity) && c.mv>=1 && c.mv<=7 &&
      /Creature/.test(c.type) && !(c.flags & 2) && db.legality(c,'commander')==='legal' && !piece(c).proxy);
    byColor.set(identity,cards);
  }
  return cards;
}

// Brackets are requested construction limits, never a damage bonus or a strength prediction.
export function generate(db: CardDB, bracket: number, seed: number, strategy: number): Setup {
  const plan = plans[strategy];
  if (!plan || !Number.isInteger(bracket) || bracket < 1 || bracket > 5) return { error: 'Unknown strategy or bracket.' };
  const rnd = random(seed);
  const cards: DeckCard[] = [];
  function add(name: string, qty = 1, board: 'main' | 'command' = 'main') {
    const c = db.byName(name);
    if (!c || db.legality(c, 'commander') !== 'legal' || cards.some(d=>d.oid===c.oid)) return false;
    cards.push({ oid: c.oid, qty, board });
    return true;
  }
  const lands = 43 - 2 * bracket + Math.floor(rnd() * 3);
  const undead = plan.leader==='Gisa and Geralf';
  const poison=plan.leader===atraxa;
  if(poison) {
    const duals=dualLands.filter(n=>add(n)).length;
    const basics=['Forest','Island','Swamp','Plains'];
    const remaining=lands-duals;
    if(!basics.every((name,i)=>add(name,Math.floor(remaining/4)+Number(i<remaining%4)))) return {error:'Missing basic lands.'};
    for(const name of coreCounters) add(name);
  }
  if (!add(plan.leader, 1, 'command') || (!poison && !add(plan.land, (undead || plan.land==='Forest') ? lands-14 : lands))) return { error: 'Missing commander or lands. Try a different strategy.' };
  const identity = db.byName(plan.leader)!.identity;
  if (!plan.core) {
    const green=!poison && plan.land==='Forest';
    if(undead && !add('Island',14)) return {error:'Missing Island.'};
    if(green && !add('Swamp',14)) return {error:'Missing Swamp.'};
    add('Command Tower');
    if (bracket>=2) add('Arcane Signet');
    if (bracket>=3) add('Sol Ring');
    const sacrifice=plan.leader==='Ayara, First of Locthwain';
    if(plan.leader===fox) {
      const staples=['Hyena Umbra','Spirit Mantle','Ethereal Armor','All That Glitters','Battle Mastery'];
      const options=shuffle(whiteAuras.filter(n=>!staples.includes(n)),rnd);
      for(const name of staples.concat(options.slice(0,9+bracket))) {
        const card=db.byName(name);
        if(card && !(bracket<3 && (card.flags&2))) add(name);
      }
    }
    if(plan.leader===balan) {
      const staples=['Swiftfoot Boots','Blackblade Reforged','Loxodon Warhammer','Bonesplitter','Colossus Hammer'];
      const options=shuffle([...gear.keys()].filter(n=>!staples.includes(n)),rnd);
      for(const name of staples.concat(options.slice(0,10+bracket))) {
        const card=db.byName(name);
        if(card && !(bracket<3 && (card.flags&2))) add(name);
      }
    }
    if(bracket>=4 && undead) {
      for(const name of [oracle,consult,maniac,'Demonic Tutor']) add(name);
    }
    if(bracket>=4 && sacrifice) {
      for(const name of [altar,'Walking Corpse','Diregraf Ghoul','Demonic Tutor']) add(name);
    }
    const support=plan.leader===linden
      ? plan.support.slice(0,8).concat(shuffle(plan.support.slice(8),rnd).slice(0,1+2*bracket))
      : sacrifice
      ? plan.support.slice(0,10).concat(shuffle(plan.support.slice(10),rnd).slice(0,bracket*2))
      : shuffle(plan.support,rnd).slice(0,8+bracket*3);
    for(const name of support) {
      const card=db.byName(name);
      if(card && !(bracket<3 && (card.flags&2))) add(name);
    }
    const preferred=poison?'Phyrexian':plan.leader===linden || plan.leader===fox?'Cleric':plan.leader===balan?'Knight':undead || sacrifice?'Zombie':green?'Elf':'Goblin';
    const candidates=shuffle(pool(db,identity),rnd);
    const score=(c:Card)=>Number(poison && /\b(infect|toxic|deathtouch)\b/i.test(c.text))*25+Number(plan.leader===linden && c.text.toLowerCase().includes('lifelink'))*15+Number(c.type.split(' ').includes(preferred))*10 + Number(c.identity!==0)*3 -
      Math.abs(c.mv-(bracket>=3?2:4));
    candidates.sort((a,b)=>score(b)-score(a));
    let needed=100-cards.reduce((n,c)=>n+c.qty,0);
    for(const card of candidates) {
      if([oracle,maniac,'Felidar Sovereign'].includes(card.name)) continue;
      if(!needed) break;
      if(add(card.name)) needed--;
    }
    if(needed) return {error:'The catalog lacks enough supported creatures for this strategy.'};
  } else {
    const fillers = db.cards.filter(c => c.identity === identity &&
      c.layout === 'normal' && /^Creature /.test(c.type) && !c.text && c.mv >= 2 && c.mv <= 7 &&
      c.name !== plan.core && db.legality(c, 'commander') === 'legal' && piece(c).kind === 'body');
    for (const c of shuffle(fillers, rnd).slice(0, (5 - bracket) * 5)) add(c.name);
    if (bracket >= 3) add('Sol Ring');
    if (bracket >= 2) add('Arcane Signet');
    for (const n of shuffle(plan.support, rnd).slice(0, bracket + 1)) add(n);
    if (!add(plan.core, 100 - cards.reduce((n, d) => n + d.qty, 0))) return { error: 'The strategy card is unavailable.' };
  }
  if (bracketFloor(db, resolve(db, { cards }), []).most > bracket) return { error: 'List exceeds the requested bracket. Reroll this seat.' };
  const result=prepare(db, { name: plan.name + ' · B' + bracket, cards });
  return result.seat?.gaps.length ? {error:'This template needs a card update. Try another strategy.'} : result;
}
