import { plate } from './combatEffects.ts';
import { flail } from './timing.ts';
import { animist } from './combat.ts';
// Casting costs come from the catalog. These are separate, generic equip costs.
export type Gear = { cost:number; power:number; toughness:number; keywords:string[]; /** Colored mana in the equip cost. */ needs?:number[] };
export const gear = new Map<string,Gear>();
function add(name:string,cost:number,power=0,toughness=0,...keywords:string[]) {
  gear.set(name,{cost,power,toughness,keywords});
}
export const balan='Balan, Wandering Knight';
add(plate,3,3,3);
add(flail,2);
add(animist,2,1,1);
add('Swiftfoot Boots',1,0,0,'hexproof','haste');
add('Lightning Greaves',0,0,0,'shroud','haste');
add('Whispersilk Cloak',2,0,0,'shroud','unblockable');
add('Basilisk Collar',2,0,0,'deathtouch','lifelink');
add('Loxodon Warhammer',3,3,0,'trample','lifelink');
add('Sword of Vengeance',3,2,0,'first strike','vigilance','trample','haste');
add('Fireshrieker',2,0,0,'double strike');
add('Darksteel Plate',2,0,0,'indestructible');
add('Skullclamp',1,1,-1);
add("Rogue's Gloves",2);
add('Blackblade Reforged',7);
add('Colossus Hammer',8,10,10);
add('Bonesplitter',1,2);
add('Vulshok Morningstar',2,2,2);
add('Short Sword',1,1,1);
add('Leonin Scimitar',1,1,1);
add("Cathar's Shield",3,0,3,'vigilance');
add("Accorder's Shield",3,0,3,'vigilance');
add('Greatsword',3,3);
add('Trusty Machete',2,2,1);
add('Kite Shield',3,0,3);
add('Fleetfeather Sandals',2,0,0,'flying','haste');
add('Bladed Pinions',2,0,0,'flying','first strike');

export const coat='Mithril Coat', spear='Shadowspear', helm='Helm of the Host';
add(coat,3,0,0,'indestructible');
add(spear,2,1,1,'trample','lifelink');
add(helm,5);

// Store parsed equipment on the card, never mutate the shared deck generator pool.
export function simpleGear(raw:string):Gear|undefined {
  const m=/^Equipped creature (?:(?:gets ([+-]\d+)\/([+-]\d+))(?: and )?)?(?:has ([a-z, ]+))?\.\nEquip \{(\d+)\}$/.exec(raw);
  if(!m || (!m[1] && !m[3])) return;
  const keywords=m[3]?.split(/, (?:and )?| and /)??[];
  if(!keywords.every(k=>['flying','trample','vigilance','lifelink','first strike','double strike',
    'deathtouch','haste','reach','menace','hexproof','indestructible','shroud','infect','defender'].includes(k))) return;
  return {power:Number(m[1]??0),toughness:Number(m[2]??0),cost:Number(m[4]),keywords};
}
/** For something attached that was never read as Equipment, such as a copy of a creature that can turn into one. */
const BARE:Gear={power:0,toughness:0,cost:99,keywords:[]};
export function equipment(c:{name:string;kit?:Gear}) {
  return c.kit??gear.get(c.name)??BARE;
}
