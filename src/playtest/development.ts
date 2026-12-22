export const selvala='Selvala, Heart of the Wilds', fanatic='Fanatic of Rhonas', vitality='Enduring Vitality';
export const skin="Bender's Waterskin", eiganjo='Eiganjo, Seat of the Empire';
export const ballista='Walking Ballista', ozolith='The Ozolith';

export type Benefit={when:'spell'|'entry'|'death'|'upkeep'|'attack';life:number;draw:number;loss:number;opponents:number};
const quantities=['','a','two','three','four','five','six','seven'];

// Require a complete rules-text match, including timing and the affected players.
export function simpleBenefit(text:string,body:boolean,type:string):Benefit|undefined {
  const trigger=/^(when this (?:creature|artifact|enchantment) enters|when this creature dies|whenever this creature attacks|at the beginning of your upkeep), /.exec(text);
  const event=trigger?.[1];
  const when=!event?'spell':event.endsWith('enters')?'entry':event.endsWith('dies')?'death':
    event.endsWith('attacks')?'attack':'upkeep';
  if(when==='spell'?!['Instant','Sorcery'].includes(type):!body &&
    (!['Artifact','Enchantment'].includes(type) || (when!=='entry' && when!=='upkeep'))) return;
  const action=text.slice(trigger?.[0].length??0).replace(/^you draw /,'draw ');
  const effect:Benefit={when,life:0,draw:0,loss:0,opponents:0};
  let m;
  if((m=/^you gain (\d+) life\.(?:\s+draw a card\.)?$/.exec(action))) {
    effect.life=Number(m[1]); effect.draw=Number(action.includes('draw'));
  } else if((m=/^draw (a|two|three|four|five|six|seven) cards?(?: and (?:you )?(gain|lose) (\d+) life)?\.$/.exec(action))) {
    effect.draw=quantities.indexOf(m[1]);
    if(m[2]) effect[m[2]==='gain'?'life':'loss']=Number(m[3]);
  } else if((m=/^each opponent loses (\d+) life(?: and you gain (\d+) life)?\.$/.exec(action))) {
    effect.opponents=Number(m[1]); effect.life=Number(m[2]??0);
  } else return;
  return effect;
}
