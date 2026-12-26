export const fox="Light-Paws, Emperor's Voice";
export const auras = new Map<string,{power:number; toughness:number; keywords:string[]}>();
function add(name:string,power=0,toughness=0,...keywords:string[]) {
  auras.set(name,{power,toughness,keywords});
}
add('Ethereal Armor',0,0,'first strike');
add('All That Glitters');
add("Sage's Reverie");
add('Hyena Umbra',1,1,'first strike','umbra armor');
add('Eland Umbra',0,4,'umbra armor');
add('Mammoth Umbra',3,3,'vigilance','umbra armor');
add('Spirit Mantle',1,1,'protection from creatures');
add('Holy Mantle',2,2,'protection from creatures');
add('Battle Mastery',0,0,'double strike');
add('Angelic Gift',0,0,'flying');
add("Serra's Embrace",2,2,'flying','vigilance');
add('Holy Strength',1,2);
add('Divine Favor',1,3);
add('Cartouche of Solidarity',1,1,'first strike');
add('Knightly Valor',2,2,'vigilance');
add('Marked by Honor',2,2,'vigilance');
add('Lifelink',0,0,'lifelink');
add('Timely Ward',0,0,'indestructible');
add('Armored Ascension',0,0,'flying');
export const whiteAuras=[...auras.keys()];
add('Spider Umbra',1,1,'reach','umbra armor');
add('Rancor',2,0,'trample');
add('Spectral Flight',2,2,'flying');
add('Alpha Authority',0,0,'hexproof','single blocker');
add('Unflinching Courage',2,2,'trample','lifelink');

type Aura={power:number;toughness:number;keywords:string[];draw?:boolean};
const PLAIN: Aura = { power: 0, toughness: 0, keywords: [] };
// An Aura meant for something else, such as a Curse, adds nothing to a creature that ends up wearing it.
export const auraInfo=(c:{name:string;aura?:Aura}):Aura=>c.aura??auras.get(c.name)??PLAIN;

// Only positive, unconditional effects are safe for the friendly Aura pilot.
export function simpleAura(raw:string):Aura|undefined {
  const lines=raw.split('\n').map(x=>x.trim()).filter(Boolean);
  if(!/^Enchant creature(?: you control)?$/.test(lines.shift()??'')) return;
  const result:Aura={power:0,toughness:0,keywords:[]};
  for(const line of lines) {
    if(line==='Umbra armor') { result.keywords.push('umbra armor'); continue; }
    if(line==='When this Aura enters, draw a card.' && !result.draw) { result.draw=true; continue; }
    const m=/^Enchanted creature (?:gets \+(\d+)\/\+(\d+)(?: and )?)?(?:has ([a-z, ]+))?\.$/.exec(line);
    if(!m || (!m[1] && !m[3])) return;
    result.power+=Number(m[1]??0);
    result.toughness+=Number(m[2]??0);
    if(!m[3]) continue;
    for(const k of m[3].split(/, (?:and )?| and /)) {
      if(!['flying','trample','vigilance','lifelink','first strike','double strike','deathtouch',
        'haste','reach','menace','hexproof','indestructible','shroud','infect','protection from creatures'].includes(k)) return;
      result.keywords.push(k);
    }
  }
  if(result.power || result.toughness || result.keywords.length) return result;
}
