// Masks follow CardDB's WUBRGC order. A dual land can pay either cost, never both.
export const mask = (s: string) => [...s].reduce((bits,c) => bits | ('WUBRGC'.includes(c) ? 1 << 'WUBRGC'.indexOf(c) : 0), 0);
export const basics = ['Plains','Island','Swamp','Mountain','Forest','Wastes'];
export const basicMask = (type: string) => basics.reduce((bits,n,i) => type.split(/\s/).includes(n) ? bits | (1 << i) : bits, 0);
export type Source = { /** Mana only some spells can be paid with. */ only?:{colors:number;amount:number;filter:object;oneColor?:boolean;/** One of each color. */ pair?:boolean;/** What this comes from. */ of?:object;/** It has to be paid for first. */ act?:Activation;other?:()=>void}; arenaMana?:boolean; bonus?:number[]; activation?:Activation; pair?:boolean; oneColor?:boolean; freeColors?:number; alternative?:Source; signet?:number; pain?:boolean; lifeCost?:number; colors: number; amount: number; spent: boolean };
export type Payment = { taps?:Tap[]; chosen?:Record<number,number>; alternatives?:number[]; life?:number; floating?:number[]; used: number[]; excess: number };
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
  // When two large sources contribute different colors, an aggregate excess
  // alone can incorrectly float a color already committed to required pips.
  if(capacity>total && [...used].filter(i=>sources[i].amount>1).length>1) {
    const spare=slots.filter((i,j)=>used.has(i) && assigned[j]===-1);
    const floating=spare.slice(total-pips.length).map(i=>sources[i].colors);
    return {used:[...used],excess:0,floating,...(life?{life}:{})};
  }
  return { used:[...used], excess:capacity-total, ...(life?{life}:{}) };
}

export type Activation={cost:number;input?:number;outputs:{colors:number;amount:number;pair?:boolean}[]};
type Tap={index:number;colors:number;amount:number;pair?:boolean};

export function unspentColors(pool:Source[],plan:Payment) {
  const result=plan.floating?.slice()??[];
  let excess=plan.excess;
  for(const i of plan.used) {
    if(!excess) break;
    const mode=plan.alternatives?.includes(i)?pool[i].alternative!:pool[i];
    const amount=Math.min(excess,mode.amount-1);
    for(let j=0;j<amount;j++) result.push(plan.chosen?.[i]??mode.colors);
    excess-=amount;
  }
  return result;
}

export function capacity(s:Source) {
  if(s.spent) return 0;
  const a=s.activation;
  const plain=s.colors?s.amount:0;
  const extra=s.bonus?.length??0;
  return (a?Math.max(plain,...a.outputs.map(o=>o.amount-a.cost)):plain)+extra;
}

// Each activation consumes real sources before its output exists. Keep original
// indices stable so reserving, previewing and actually paying all use the same taps.
export function payment(sources:Source[],pips:number[],total:number):Payment|undefined {
  if(!sources.some(s=>s.activation && !s.spent)) return ordinary(sources,pips,total);
  if(sources.reduce((n,s)=>n+capacity(s),0)<total) return;
  const needed=pips.reduce((mask,n)=>mask|n,0);
  let budget=96;
  function search(pool:Source[]):Payment|undefined {
    const normal=ordinary(pool,pips,total);
    if(normal && !normal.life) return normal;
    const length=pool.length;
    for(let i=0;i<sources.length && budget>0;i++) {
      const land=pool[i], ability=land.activation;
      if(land.spent || !ability) continue;
      // Prefer paying with sources whose colors the final spell doesn't need.
      const order=pool.map((s,index)=>({s,index,rank:Number(!!(s.colors&needed))+2*Number(!!s.activation)}))
        .filter(x=>x.index!==i && !x.s.spent).sort((a,b)=>a.rank-b.rank);
      const inputs=order.map(x=>x.s);
      const price=ordinary(inputs,ability.input?[ability.input]:[],ability.cost);
      if(!price) continue;
      const used=[i,...price.used.map(j=>order[j].index)];
      const next=pool.slice();
      for(const index of used) next[index]={...next[index],spent:true};
      for(const colors of unspentColors(inputs,price)) next.push({colors,amount:1,spent:false});
      for(const output of ability.outputs) {
        if(!output.amount || (!land.bonus && output.amount<=ability.cost && !(needed&output.colors))) continue;
        if(--budget<0) break;
        const trial=next.concat({...output,spent:false});
        for(const colors of land.bonus??[]) trial.push({colors,amount:1,spent:false});
        const plan=search(trial);
        if(!plan || (normal && (normal.life??0)<=(price.life??0)+(plan.life??0))) continue;
        const floating=unspentColors(trial,plan);
        for(let j=length;j<trial.length;j++) if(!plan.used.includes(j)) {
          const s=trial[j];
          if(s.pair) floating.push(...[1,2,4,8,16,32].filter(bit=>bit&s.colors));
          else for(let n=0;n<s.amount;n++) floating.push(s.colors);
        }
        return {used:used.concat(plan.used.filter(j=>j<length)),floating,excess:0,
          life:(plan.life??0)+(price.life??0),taps:[{index:i,...output},...(plan.taps??[])]};
      }
    }
    return normal;
  }
  return search(sources);
}

// A Signet needs one real input. Enumerate activation paths without mutating the
// caller's pool. Track each colored output separately, including leftover mana.
function ordinary(sources:Source[],pips:number[],total:number):Payment|undefined {
  // Choose one color for the entire activation, including unspent mana.
  const lotus=sources.findIndex(s=>s.oneColor && !s.spent);
  if(lotus>=0) {
    let best:Payment|undefined;
    // Identical doubled Treasures are interchangeable. Try color multisets,
    // not every permutation, and don't branch on colors absent from the cost.
    const coins=sources.map((s,i)=>({s,i})).filter(({s})=>s.oneColor && !s.spent && s.amount===2 &&
      s.colors===31 && !s.alternative && !s.bonus && !s.lifeCost && !s.pain);
    if(coins.length>1 && coins[0].i===lotus) {
      const pool=sources.slice();
      const colors=[1,2,4,8,16].filter(bit=>pips.some(mask=>mask&bit));
      const assign=(start:number,k:number):Payment|undefined=>{
        if(k===colors.length || start===coins.length) {
          const chosen:Record<number,number>={};
          for(let j=start;j<coins.length;j++) pool[coins[j].i]={...coins[j].s,colors:1,oneColor:false};
          for(const {i} of coins) chosen[i]=pool[i].colors;
          const plan=ordinary(pool,pips,total);
          return plan && {...plan,chosen:{...plan.chosen,...chosen}};
        }
        const color=colors[k], max=Math.ceil(pips.filter(mask=>mask&color).length/2);
        let result:Payment|undefined;
        for(let n=Math.min(max,coins.length-start);n>=0;n--) {
          for(let j=start;j<start+n;j++) pool[coins[j].i]={...coins[j].s,colors:color,oneColor:false};
          const plan=assign(start+n,k+1);
          if(plan && (!result || (plan.life??0)<(result.life??0))) result=plan;
          if(result && !result.life) break;
        }
        return result;
      };
      return assign(0,0);
    }
    for(const colors of [1,2,4,8,16,32]) {
      if(!(sources[lotus].colors & colors)) continue;
      const pool=sources.slice();
      pool[lotus]={...pool[lotus],colors,oneColor:false};
      const plan=ordinary(pool,pips,total);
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
    const normal=ordinary(pool,pips,total);
    if(normal && !normal.life) return normal;
    pool[index]={...source.alternative!,bonus:source.bonus};
    const other=ordinary(pool,pips,total);
    if(!other || (normal && (normal.life??0)<=(other.life??0))) return normal;
    return {...other,alternatives:[index,...(other.alternatives??[])]};
  }
  // A land and its Auras tap together. Expand their outputs, then charge the
  // source once and float only the unspent slots. Signets need a paid input first.
  const grouped=(s:Source)=>!s.spent && !s.signet && s.colors && (s.pair || s.bonus?.length);
  if(sources.some(grouped)) {
    const pool:Source[]=[], owners:number[]=[];
    const base=new Map<number,number>();
    sources.forEach((s,i)=>{
      if(!grouped(s)) { pool.push(s); owners.push(i); return; }
      base.set(i,pool.length);
      if(s.pair) {
        for(const colors of [1,2,4,8,16,32]) if(colors&s.colors) {
          pool.push({colors,spent:false,amount:1});
          owners.push(i);
        }
      } else {
        pool.push({...s,bonus:undefined});
        owners.push(i);
      }
      for(const colors of s.bonus??[]) {
        pool.push({colors,amount:1,spent:false});
        owners.push(i);
      }
    });
    const paid=ordinary(pool,pips,total);
    if(!paid) return;
    const used=[...new Set(paid.used.map(i=>owners[i]))];
    const floating=unspentColors(pool,paid);
    let life=paid.life??0;
    pool.forEach((slot,i)=>{
      const owner=owners[i], source=sources[owner];
      if(!base.has(owner) || !used.includes(owner) || paid.used.includes(i)) return;
      if(i===base.get(owner)) life+=source.lifeCost??0;
      const colors=slot.pain?slot.freeColors??32:slot.colors;
      for(let n=0;n<slot.amount;n++) floating.push(colors);
    });
    return {...paid,used,floating,excess:0,...(life?{life}:{})};
  }
  const plain=direct(sources,pips,total);
  if(!sources.some(s=>s.signet && !s.spent) || (plain && !plain.life)) return plain;
  // Try a life-free filter before taking damage to pay directly.
  if(plain) {
    const safe=sources.map(s=>s.lifeCost?{...s,spent:true}:s.pain?{...s,colors:s.freeColors??32}:s);
    return ordinary(safe,pips,total) ?? plain;
  }
  if(sources.reduce((n,s)=>n+capacity(s),0)<total) return;
  let budget=256;
  function filter(pool:Source[],tapped:number[],life:number):Payment|undefined {
    if(--budget<0) return;
    const result=direct(pool,pips,total);
    if(result) {
      const original=result.used.filter(i=>i<sources.length);
      const floating=pool.slice(sources.length).filter((s,i)=>!s.spent && !result.used.includes(sources.length+i)).map(s=>s.colors);
      floating.push(...(result.floating??[]));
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
        for(const colors of rock.bonus??[]) next.push({colors,amount:1,spent:false});
        const out=filter(next,tapped.concat(i<sources.length?[i,j]:[j]),life+(input.lifeCost??0));
        if(out) return out;
      }
    }
  }
  return filter(sources,[],0);
}
