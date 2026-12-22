import type {Piece} from './decks.ts';

export const season='Doubling Season';
export const bastion='Bastion of Remembrance';
export const authority='Authority of the Consuls';
export const bats='Mirkwood Bats';
export const swarm='Scute Swarm';
export const avenger='Avenger of Zendikar';
export const hoof='Craterhoof Behemoth';
export const lotho='Lotho, Corrupt Shirriff';
export const field='Field of the Dead';
export const stampede='Overwhelming Stampede';
const doublers=[season,'Anointed Procession','Parallel Lives'];
export const tokenEnchantments=[...doublers,bastion,authority,'Branching Evolution'];
export const tokenBodies=[bats,swarm,avenger,hoof,lotho];

type State={enchantments:Piece[];board?:{card:Piece}[]};
export const copies=(p:State,name:string)=>p.enchantments.filter(c=>c.name===name).length;
export const tokenFactor=(p:State)=>2**(p.enchantments.filter(c=>doublers.includes(c.name)).length+
  (p.board?.filter(u=>u.card.name===mondrak && !u.card.proxy).length??0));
export const counterFactor=(p:State)=>2**copies(p,season);
export const growthFactor=(p:State)=>counterFactor(p)*2**copies(p,'Branching Evolution');

// Copies retain the printed mana value and abilities, never a command-zone identity.
export function scuteCopy(card:Piece):Piece {
  return {...card,cmd:false};
}

export function creatureToken(name:string,size:number,text:string):Piece {
  const white=['Cat','Rabbit','Soldier','Knight','Warrior','Human','Human Soldier'].includes(name);
  const black=name==='Zombie';
  const blue=['Bird','Bird Illusion','Drake','Faerie'].includes(name);
  return {name,printedColors:white?1:black?4:blue?2:['Elemental','Goblin'].includes(name)?8:16,
    colors:0,needs:[],typed:0,entry:'ready',basic:false,subtypes:name.split(' '),cost:0,p:size,t:name==='Plant'?1:size,
    kind:'body',text,cmd:false,craft:false,white,black,proxy:false};
}

export const mondrak='Mondrak, Glory Dominus', adeline='Adeline, Resplendent Cathar';
export const expertise="Rishkar's Expertise", ignition="Chandra's Ignition", shift='Reality Shift';

export type Creation={
  when:'spell'|'entry'|'death'|'upkeep'|'attack';
  quantity:number; tapped:boolean; token:Piece; keywords:string;
};
const amounts=['','a','two','three','four','five','six','seven','eight','nine','ten'];
const hues=['white','blue','black','red','green'];
const simple=new Set(['flying','vigilance','reach','trample','haste','menace','deathtouch','lifelink',
  'indestructible','hexproof','first strike','double strike','defender','infect','wither']);
function keywordList(line:string) {
  const words=line.toLowerCase().split(/, (?:and )?| and |\n/);
  if(words.every(x=>simple.has(x))) return words.join('|');
}

// Match the entire ability. Extra costs, delayed sacrifices and conditional
// triggers must stay visible in the gap report until modeled separately.
export function creation(raw:string,body:boolean,spell:boolean,enchantment:boolean):Creation|undefined {
  if(!raw.includes('creature token')) return;
  const lines=raw.split('\n');
  const ability=lines.pop()!;
  const keywords=lines.length?keywordList(lines.join('\n')):'';
  if(keywords===undefined || (!body && lines.length)) return;
  const match=/^(?:(When this creature enters|When this creature dies|Whenever this creature attacks|At the beginning of your upkeep), )?[Cc]reate (a|two|three|four|five|six|seven|eight|nine|ten) (tapped )?(\d+)\/(\d+) ((?:white|blue|black|red|green|colorless)(?: and (?:white|blue|black|red|green))?) ([A-Z][a-zA-Z'-]*(?: [A-Z][a-zA-Z'-]*)*)( artifact)? creature tokens?(?: with ([a-z, ]+))?\.$/.exec(ability);
  if(!match) return;
  const [,event,amount,tapped,p,t,colors,name,artifact,abilities]=match;
  const when=!event?'spell':event.endsWith('upkeep')?'upkeep':event.endsWith('enters')?'entry':
    event.endsWith('dies')?'death':'attack';
  if(when==='spell'?!spell:when==='upkeep'?!body && !enchantment:!body) return;
  const text=abilities?keywordList(abilities):'';
  if(text===undefined || !Number(t)) return;
  const mask=hues.reduce((n,color,i)=>colors.includes(color)?n|(1<<i):n,0);
  const token={...creatureToken(name,Number(p),text),t:Number(t),printedColors:mask,
    white:!!(mask&1),black:!!(mask&4),artifact:!!artifact,craft:!!artifact};
  return {when,quantity:amounts.indexOf(amount),token,tapped:!!tapped,keywords};
}
