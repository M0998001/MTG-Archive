// Masks follow CardDB's WUBRGC order. A dual land can pay either cost, never both.
export const mask = (s: string) => [...s].reduce((bits,c) => bits | ('WUBRGC'.includes(c) ? 1 << 'WUBRGC'.indexOf(c) : 0), 0);
export const basics = ['Plains','Island','Swamp','Mountain','Forest','Wastes'];
export const basicMask = (type: string) => basics.reduce((bits,n,i) => type.split(/\s/).includes(n) ? bits | (1 << i) : bits, 0);
export type Source = { colors: number; amount: number; spent: boolean };
export type Payment = { used: number[]; excess: number };
export function requirements(mana: string) {
  return Array.from(mana.matchAll(/\{([WUBRGC](?:\/[WUBRG])?)\}/g), m => mask(m[1]));
}

// Find an augmenting path when a previous assignment used the only source for a later pip.
// Multi-mana sources here only produce one fixed type of mana.
export function payment(sources: Source[], pips: number[], total: number): Payment | undefined {
  if (total < pips.length) return;
  const slots: number[] = [];
  sources.forEach((s,i) => {
    if (!s.spent && s.colors) for (let j=0;j<s.amount;j++) slots.push(i);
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
    if (s.spent || !s.colors || used.has(i)) continue;
    capacity += s.amount;
    used.add(i);
  }
  return { used:[...used], excess:capacity-total };
}
