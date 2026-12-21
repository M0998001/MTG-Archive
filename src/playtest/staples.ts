// WUBRG bit masks. Each row shares a color pair but has different activation costs.
export const pairs:[number,string,string,string][]=[
  [3,'Azorius','Progress','Adarkar Wastes'],
  [6,'Dimir','Dominance','Underground River'],
  [12,'Rakdos','Indulgence','Sulfurous Springs'],
  [24,'Gruul','Impulse','Karplusan Forest'],
  [17,'Selesnya','Unity','Brushland'],
  [5,'Orzhov','Hierarchy','Caves of Koilos'],
  [10,'Izzet','Creativity','Shivan Reef'],
  [20,'Golgari','Resilience','Llanowar Wastes'],
  [9,'Boros','Conviction','Battlefield Forge'],
  [18,'Simic','Curiosity','Yavimaya Coast'],
];
export const signets=new Map(pairs.map(([mask,guild])=>[guild+' Signet',mask]));
export const pain=new Map<string,number>();
for(const [mask,,talisman,land] of pairs) {
  pain.set('Talisman of '+talisman,mask);
  pain.set(land,mask);
}
export const unlimited=new Set(['Thought Vessel','Reliquary Tower','Decanter of Endless Water']);
export const tymna='Tymna the Weaver';
export const kraum="Kraum, Ludevic's Opus";
