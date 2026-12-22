import { flail } from './timing.ts';
import { animist } from './combat.ts';
// Casting costs come from the catalog. These are separate, generic equip costs.
type Gear = { cost:number; power:number; toughness:number; keywords:string[] };
export const gear = new Map<string,Gear>();
function add(name:string,cost:number,power=0,toughness=0,...keywords:string[]) {
  gear.set(name,{cost,power,toughness,keywords});
}
export const balan='Balan, Wandering Knight';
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
