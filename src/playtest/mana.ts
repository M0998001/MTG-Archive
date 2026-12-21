// Masks follow CardDB's WUBRGC order. A dual land can pay either cost, never both.
export const mask = (s: string) => [...s].reduce((bits,c) => bits | ('WUBRGC'.includes(c) ? 1 << 'WUBRGC'.indexOf(c) : 0), 0);
export const basics = ['Plains','Island','Swamp','Mountain','Forest','Wastes'];
export const basicMask = (type: string) => basics.reduce((bits,n,i) => type.split(/\s/).includes(n) ? bits | (1 << i) : bits, 0);
export type Source = { pair?:boolean; oneColor?:boolean; freeColors?:number; alternative?:Source; signet?:number; pain?:boolean; lifeCost?:number; colors: number; amount: number; spent: boolean };
export type Payment = { chosen?:Record<number,number>; alternatives?:number[]; life?:number; floating?:number[]; used: number[]; excess: number };
export function requirements(mana: string) {
  return Array.from(mana.matchAll(/\{([WUBRGC](?:\/[WUBRG])?)\}/g), m => mask(m[1]));
}

// Find an augmenting path when a previous assignment used the only source for a later pip.
// Multi-mana sources here only produce one fixed type of mana.
function direct(sources: Source[], pips: number[], total: number): Payment | undefined {
  if (total < pips.length) return;
  const slots: number[] = [];
  sources.forEach((s,i) => {
    if (!s.spent && s.colors && !s.signet) for (let j=0;j<s.amount;j++) slots.push(i);
  });
  if (slots.length < total) return;
  const assigned = slots.map(() => -1);
  function match(i: number, visited: Set<number>): boolean {
    for (let j=0;j<slots.length;j++) {
      if (visited.has(j) || !(sources[slots[j]].colors & pips[i])) continue;
      visited.add(j);
      if (assigned[j] === -1 || match(assigned[j],visited)) { assigned[j] = i; return true; }
    }
    return false;
  }
  for (let i=0;i<pips.length;i++) if (!match(i,new Set())) return;
  const used = new Set(slots.filter((_,i) => assigned[i] !== -1));
  let capacity = [...used].reduce((n,i) => n + sources[i].amount,0);
  for (let i=0;i<sources.length && capacity<total;i++) {
    const s = sources[i];
    if (s.spent || !s.colors || s.signet || used.has(i)) continue;
    capacity += s.amount;
    used.add(i);
  }
  let life=0;
  for(const i of used) {
    const source=sources[i];
    life+=source.lifeCost??0;
    if(source.pain && assigned.some((pip,j)=>pip>=0 && slots[j]===i && !(pips[pip]&(source.freeColors??32)))) life++;
  }
  return { used:[...used], excess:capacity-total, ...(life?{life}:{}) };
}

// A Signet needs one real input. Enumerate activation paths without mutating the
// caller's pool. Track each colored output separately, including leftover mana.
export function payment(sources:Source[],pips:number[],total:number):Payment|undefined {
  // Choose one color for the entire activation, including unspent mana.
  const lotus=sources.findIndex(s=>s.oneColor && !s.spent);
  if(lotus>=0) {
    let best:Payment|undefined;
    for(const colors of [1,2,4,8,16]) {
      const pool=sources.slice();
      pool[lotus]={...pool[lotus],colors,oneColor:false};
      const plan=payment(pool,pips,total);
      if(!plan || (best && (best.life??0)<=(plan.life??0))) continue;
      best={...plan,chosen:{...plan.chosen,[lotus]:colors}};
      if(!best.life) break;
    }
    return best;
  }
  // A two-mana land can instead tap for one granted color. Never offer both
  // activations in the same pool. Keep indices stable for spending and Signets.
  const index=sources.findIndex(s=>!s.spent && s.alternative);
  if(index>=0) {
    const pool=sources.slice(), source=sources[index];
    pool[index]={...source,alternative:undefined};
    const normal=payment(pool,pips,total);
    if(normal && !normal.life) return normal;
    pool[index]=source.alternative!;
    const other=payment(pool,pips,total);
    if(!other || (normal && (normal.life??0)<=(other.life??0))) return normal;
    return {...other,alternatives:[index,...(other.alternatives??[])]};
  }
  // A bounce land taps once for two distinct colors. Give each output a slot,
  // then fold used slots back to the single source and float the other color.
  if(sources.some(s=>s.pair && !s.spent)) {
    const pool:Source[]=[], owners:number[]=[];
    sources.forEach((s,i)=>{
      if(!s.pair || s.spent) { pool.push(s); owners.push(i); return; }
      for(const colors of [1,2,4,8,16]) if(colors&s.colors) {
        pool.push({colors,spent:false,amount:1});
        owners.push(i);
      }
    });
    const paid=payment(pool,pips,total);
    if(!paid) return;
    const used=[...new Set(paid.used.map(i=>owners[i]))];
    const floating=paid.floating?.slice()??[];
    pool.forEach((slot,i)=>{
      if(sources[owners[i]].pair && used.includes(owners[i]) && !paid.used.includes(i)) floating.push(slot.colors);
    });
    return {...paid,used,floating};
  }
  const plain=direct(sources,pips,total);
  if(!sources.some(s=>s.signet && !s.spent) || (plain && !plain.life)) return plain;
  // Try a life-free filter before taking damage to pay directly.
  if(plain) {
    const safe=sources.map(s=>s.lifeCost?{...s,spent:true}:s.pain?{...s,colors:s.freeColors??32}:s);
    return payment(safe,pips,total) ?? plain;
  }
  if(sources.reduce((n,s)=>n+(s.spent||!s.colors?0:s.amount),0)<total) return;
  let budget=256;
  function filter(pool:Source[],tapped:number[],life:number):Payment|undefined {
    if(--budget<0) return;
    const result=direct(pool,pips,total);
    if(result) {
      const original=result.used.filter(i=>i<sources.length);
      const floating=pool.slice(sources.length).filter((s,i)=>!s.spent && !result.used.includes(sources.length+i)).map(s=>s.colors);
      let left=result.excess;
      for(const i of original) {
        const extra=Math.min(left,pool[i].amount-1);
        for(let j=0;j<extra;j++) floating.push(pool[i].colors);
        left-=extra;
      }
      return {used:[...tapped,...original],excess:0,life:life+(result.life??0),floating};
    }
    const seen=new Set<number>();
    for(const [i,input] of pool.entries()) {
      if(input.spent || !input.colors || input.signet || budget<0) continue;
      const key=input.colors+64*input.amount+65536*(input.lifeCost??0);
      if(seen.has(key)) continue;
      seen.add(key);
      for(const [j,rock] of pool.entries()) {
        if(!rock.signet || rock.spent) continue;
        const next=pool.slice();
        next[i]={...input,spent:true};
        next[j]={...rock,spent:true};
        for(let k=1;k<input.amount;k++) next.push({colors:input.colors,amount:1,spent:false});
        for(const colors of [1,2,4,8,16]) if(rock.signet&colors) next.push({colors,amount:1,spent:false});
        const out=filter(next,tapped.concat(i<sources.length?[i,j]:[j]),life+(input.lifeCost??0));
        if(out) return out;
      }
    }
  }
  return filter(sources,[],0);
}
