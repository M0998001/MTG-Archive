// Who attacks and who blocks, worked out from numbers alone. The game measures the creatures. This weighs what they'd win and lose.

/** A creature on the attacking side. */
export interface Attacker { /** Damage it deals if nothing's in the way. */ hit: number; /** What losing it costs its player. */ value: number; tough: number; trample: boolean; /** Only one creature can block it. */ lone?: boolean; /** Blockers it takes. */ need: number; /** One hit from this one is the end, whatever the life total. */ dooms: boolean; /** Stays untapped. */ stays: boolean; /** What connecting is worth besides damage. */ prize: number }
export interface Defender { value: number; tough: number; /** Damage it adds when several block together. Infinity for anything that kills on contact. */ strikes: number }
export interface Clash {
  attackers: Attacker[]; defenders: Defender[]; /** By attacker, then defender. */
  can: boolean[][]; /** The attacker kills this blocker. */ fells: boolean[][]; /** This blocker kills the attacker. */ stops: boolean[][];
  /** The defending player's life. */ life: number; /** Damage that's not aimed at the player, so life isn't at stake. */ aside?: boolean;
}
/** How much a point of damage matters to somebody who'd be left with this much life. */
export const dread = (left: number) => (left <= 0 ? 50 : left <= 5 ? 2 : left <= 10 ? 1.1 : left <= 20 ? 0.6 : 0.35);

/** The blocks a careful defender would make against these attackers: a list of blockers for each. */
export function blocks(c: Clash, sent: number[]): Map<number, number[]> {
  const out = new Map<number, number[]>(), free = new Set(c.defenders.map((_, j) => j)); let coming = 0; const loose = new Set(sent);
  for (const i of sent) coming += c.attackers[i].hit;
  const saved = (i: number, js: number[]) => { const a = c.attackers[i]; return a.trample ? Math.min(a.hit, js.reduce((n, j) => n + Math.max(0, c.defenders[j].tough), 0)) : a.hit; };
  const put = (i: number, js: number[]) => { out.set(i, js); loose.delete(i); for (const j of js) free.delete(j); coming -= saved(i, js); };
  const pain = () => (c.aside ? 0.4 : dread(c.life - coming));
  // Good blocks first: something for nothing, then fair trades.
  const pairs: { i: number; j: number; v: number }[] = [], each = pain() > 2 ? 1.1 : pain();
  for (const i of sent) { const a = c.attackers[i]; if (a.need > 1) continue; for (const j of free) if (c.can[i][j]) pairs.push({ i, j, v: (c.stops[i][j] ? a.value : 0) - (c.fells[i][j] ? c.defenders[j].value : 0) + (saved(i, [j]) + a.prize) * each * (c.fells[i][j] && !c.stops[i][j] && pain() < 2 ? 0.25 : 1) }); }
  for (const { i, j, v } of pairs.sort((x, y) => y.v - x.v || x.i - y.i || x.j - y.j)) if (v > 0.5 && loose.has(i) && free.has(j)) put(i, [j]);
  // Two together can bring down what neither could alone.
  for (const i of [...loose].sort((x, y) => c.attackers[y].value - c.attackers[x].value)) {
    if (c.attackers[i].lone) continue;
    const a = c.attackers[i], able = [...free].filter((j) => c.can[i][j]); if (a.value < 4 || able.length < 2) continue; let best: { js: number[]; v: number } | undefined;
    for (let x = 0; x < able.length && x < 10; x++) for (let y = x + 1; y < able.length && y < 10; y++) {
      const js = [able[x], able[y]], kills = js.some((j) => c.stops[i][j]) || js.reduce((n, j) => n + c.defenders[j].strikes, 0) >= a.tough; let lost = 0;
      if (js.every((j) => c.defenders[j].tough <= a.hit && c.fells[i][j]) && js.reduce((n, j) => n + c.defenders[j].tough, 0) <= a.hit) lost = js.reduce((n, j) => n + c.defenders[j].value, 0); else lost = Math.max(0, ...js.map((j) => (c.fells[i][j] ? c.defenders[j].value : 0)));
      const v = (kills && Number.isFinite(a.tough) ? a.value : 0) - lost + (saved(i, js) + a.prize) * Math.min(1.1, pain()); if (v > 1 && (!best || v > best.v)) best = { js, v };
    }
    if (best) put(i, best.js);
  }
  // Staying alive comes before everything else, but costs as little as it can.
  if (!c.aside) for (;;) {
    const doom = [...loose].some((i) => c.attackers[i].dooms); if (!doom && coming < c.life) break; let best: { i: number; js: number[]; v: number } | undefined;
    for (const i of loose) { const a = c.attackers[i]; if (doom && !a.dooms) continue; const able = [...free].filter((j) => c.can[i][j]).sort((x, y) => (c.fells[i][x] ? c.defenders[x].value : 0) - (c.fells[i][y] ? c.defenders[y].value : 0)); if (able.length < a.need) continue; const js = able.slice(0, a.need), v = saved(i, js) * 3 - js.reduce((n, j) => n + (c.fells[i][j] ? c.defenders[j].value : 0), 0); if (!best || v > best.v) best = { i, js, v }; }
    if (!best) break; put(best.i, best.js);
  }
  return out;
}

export interface Stakes { /** What each point of damage to this player is worth. */ worth: number; /** The attacking player's life, and how hard everyone could hit back if these creatures stayed home or were tapped. */ backlash: (home: Set<number>, dead: Set<number>, felled: Set<number>) => number; mine: number; /** How much being hit back matters, over the usual 1. */ fear?: number }
/** What an attack would come to, once it's been blocked as well as it can be. */
export function weigh(c: Clash, sent: number[], s: Stakes): number {
  const met = blocks(c, sent), dead = new Set<number>(), felled = new Set<number>(); let through = 0, v = 0, over = false;
  for (const i of sent) {
    const a = c.attackers[i], js = met.get(i);
    if (!js?.length) { through += a.hit; v += a.prize; if (a.dooms) over = true; continue; }
    if (js.some((j) => c.stops[i][j]) || js.reduce((n, j) => n + c.defenders[j].strikes, 0) >= a.tough) { dead.add(i); v -= a.value; }
    let left = a.hit; for (const j of js.slice().sort((x, y) => c.defenders[y].value - c.defenders[x].value)) if (c.fells[i][j] && (js.length === 1 || c.defenders[j].tough <= left)) { felled.add(j); left -= c.defenders[j].tough; v += c.defenders[j].value; }
    if (a.trample) through += Math.max(0, a.hit - js.reduce((n, j) => n + Math.max(0, c.defenders[j].tough), 0));
  }
  if (!c.aside && (over || through >= c.life)) return 1000;
  v += through * s.worth * (c.aside ? 1 : 1 + 2 * (through / Math.max(1, c.life)));
  const home = new Set<number>(); c.attackers.forEach((a, i) => { if (!dead.has(i) && (a.stays || !sent.includes(i))) home.add(i); });
  const back = s.backlash(home, dead, felled), left = s.mine - back; v -= (s.fear ?? 1) * (left <= 0 ? 45 : 14 * (back / s.mine) ** 2 + back * dread(left) * 0.25); return v;
}
/** The best of the attacks worth thinking about. Creatures can be added or held back one at a time, or in groups when there are many alike. */
export function plan(c: Clash, s: Stakes, must: number[] = []): { sent: number[]; v: number } {
  const all = c.attackers.map((_, i) => i), free = all.filter((i) => !must.includes(i) && !c.can[i].some(Boolean)), base = [...new Set([...must, ...free])];
  const tried: { sent: number[]; v: number }[] = [must, base, all].map((sent) => ({ sent, v: weigh(c, sent, s) })); let best = tried.reduce((a, b) => (b.v > a.v ? b : a));
  if (best.v >= 900) return best;
  const key = (i: number) => { const a = c.attackers[i]; return `${a.hit}/${a.tough}/${a.value}/${a.trample}/${a.need}/${a.prize}/${c.can[i].map(Number).join('')}`; }, groups = new Map<string, number[]>(); for (const i of all) (groups.get(key(i)) ?? groups.set(key(i), []).get(key(i))!).push(i);
  const kinds = [...groups.values()].slice(0, 14);
  for (const from of [best, tried[2], tried[1]]) {
    let now = from;
    for (let round = 0; round < 12; round++) {
      let next = now; const inside = new Set(now.sent);
      for (const g of kinds) {
        const inn = g.filter((i) => inside.has(i) && !must.includes(i)), out = g.filter((i) => !inside.has(i));
        for (const k of new Set([1, inn.length])) if (k && inn.length >= k) { const off = new Set(inn.slice(0, k)), sent = now.sent.filter((i) => !off.has(i)), v = weigh(c, sent, s); if (v > next.v + 0.01) next = { sent, v }; }
        for (const k of new Set([1, out.length])) if (k && out.length >= k) { const sent = [...now.sent, ...out.slice(0, k)], v = weigh(c, sent, s); if (v > next.v + 0.01) next = { sent, v }; }
      }
      if (next === now) break; now = next;
    }
    if (now.v > best.v) best = now;
  }
  return best;
}
