// Response policies use public battlefield state and the responding player's hand.
export type Shield = {
  hex?:boolean; indestructible?:boolean; team?:boolean; untap?:boolean;
  counter?:boolean; power?:number; toughness?:number; life?:number;
};
export const shields=new Map<string,Shield>([
  ['Heroic Intervention',{team:true,hex:true,indestructible:true}],
  ['Snakeskin Veil',{hex:true,counter:true}],
  ["Ranger's Guile",{hex:true,power:1,toughness:1}],
  ['Blossoming Defense',{hex:true,power:2,toughness:2}],
  ['Dive Down',{hex:true,toughness:3}],
  ['Shore Up',{hex:true,power:1,toughness:1,untap:true}],
  ["Tamiyo's Safekeeping",{hex:true,indestructible:true,life:2}],
  ["Blacksmith's Skill",{hex:true,indestructible:true}],
  ['Adamant Will',{indestructible:true,power:2,toughness:2}],
  ['Make a Stand',{team:true,indestructible:true,power:1}],
  ['Join Shields',{team:true,indestructible:true,hex:true,untap:true}],
]);
export const reactions=['guard','fog'];
