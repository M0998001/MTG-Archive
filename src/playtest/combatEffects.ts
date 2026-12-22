export const summer='Veil of Summer';
export const akroma="Akroma's Will", mother='Mother of Runes', plate="Commander's Plate";
export const plaza='Plaza of Heroes', squelcher='Hexing Squelcher', finale='Finale of Devastation';
const colors=['white','blue','black','red','green'];
export function protectionMask(text:string) {
  let mask=0;
  const rest=text.replace(/protection from (white|blue|black|red|green)\b/g,(_,color:string)=>{
    mask|=1<<colors.indexOf(color);
    return '';
  });
  return mask && !rest.replace(/\b(?:and|flying|haste|menace|trample|reach|first strike|double strike|vigilance|lifelink|deathtouch|defender|hexproof|indestructible)\b|[.,\s]/g,'')?mask:0;
}

const supported=new Set(['trample','first strike','double strike','flying','reach','lifelink','haste',
  'deathtouch','menace','vigilance','hexproof','indestructible','infect','wither','shroud']);
export type Pump={team:boolean;power:number;toughness:number;keys:string[];untap:boolean;draw:boolean};
export function pumpEffect(text:string):Pump|undefined {
  const s=text.replace(/\s+/g,' ');
  const m=/^(target creature(?: you control)?|creatures you control) (?:gets? \+(\d+)\/\+(\d+)(?: and )?)?(?:gains? ([a-z, ]+?))? ?until end of turn\.( untap (?:it|that creature)\.)?( draw a card\.)?$/.exec(s);
  if(!m || (!m[2] && !m[4])) return;
  const team=m[1]==='creatures you control';
  const keys=m[4]?.split(/, (?:and )?| and /)??[];
  if((team && m[5]) || !keys.every(k=>supported.has(k))) return;
  return {team,power:Number(m[2]??0),toughness:Number(m[3]??0),keys,untap:!!m[5],draw:!!m[6]};
}
