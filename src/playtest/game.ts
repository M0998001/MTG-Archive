import { random, shuffle, type Piece, type Seat } from './decks.ts';

type Unit = { card: Piece; sick: boolean; tapped: boolean; damage: number };
type Player = ReturnType<typeof player>;
export type Frame = {
  round: number; active: number; event: string;
  table: { life: number; hand: number; lands: number; creatures: number; power: number; left: number; out: boolean; board: string[] }[];
};
export type Stats = { turns: number; mulligans: number; misses: number; early: number; cast: number; damage: number; draws: number; kills: number; milled: number; spells: number };
export type Game = { winner: number | null; reason: string; frames: Frame[]; stats: Stats[]; round: number; starter: number; exits: string[]; seed: number; simplified: boolean };
export const letter = (i: number) => 'ABCD'[i];
function player(seat: Seat, index: number, seed: number, free: number) {
  const rnd = random(seed + Math.imul(index + 1, 104729));
  const stats: Stats = { turns: 0, mulligans: 0, misses: 0, early: 0, cast: 0, damage: 0, draws: 0, kills: 0, milled: 0, spells: 0 };
  let library: Piece[], hand: Piece[];
  for (;;) {
    library = shuffle(seat.library, rnd);
    hand = library.splice(0, 7);
    const lands = hand.filter(c => c.kind === 'land').length;
    if ((lands >= 2 && lands <= 4) || stats.mulligans >= free + 3) break;
    stats.mulligans++;
  }
  for (let i = free; i < stats.mulligans; ++i) {
    const extra = hand.filter(c => c.kind === 'land').length > 3;
    const bottom = hand.slice().sort((a,b) => extra ? Number(b.kind === 'land') - Number(a.kind === 'land') : b.cost - a.cost)[0];
    library.push(...hand.splice(hand.indexOf(bottom), 1));
  }
  return { index, id: letter(index), stats, library, hand, command: seat.command.map(c => ({ ...c })), tax: new Map<Piece, number>(),
    board: [] as Unit[], lands: 0, rocks: 0, rings: 0, mana: 0, colored: 0, life: 40, anthem: 0, boost: 0, defense: 0,
    taken: new Map<Piece, number>(), out: false };
}
const has = (u: Unit, k: string) => u.card.text.split(' ').includes(k);
const count = (p: Player, name: string) => p.board.filter(u => u.card.name === name).length;
function power(p: Player, u: Unit) {
  const rats = u.card.name === 'Rat Colony' ? p.board.filter(x => x.card.rat).length - 1 : 0;
  return u.card.p + p.anthem + p.boost + rats;
}
const tough = (p: Player, u: Unit) => u.card.t + p.anthem + p.defense;
const strength = (p: Player) => p.board.reduce((n,u) => n + power(p,u), 0);
function enter(p: Player, card: Piece) {
  p.board.push({ card, sick: !card.text.includes('haste'), tapped: false, damage: 0 });
}
function token(p: Player, name: string, size = 1, text = '') {
  enter(p, { name, cost: 0, pips: 0, p: size, t: size, kind: 'body', text, cmd: false, rat: false, black: false, proxy: false });
}
function remove(p: Player, u: Unit) {
  p.board.splice(p.board.indexOf(u), 1);
  if (u.card.cmd) p.command.push(u.card);
}
function pay(p: Player, cost: number, pips: number) {
  const colorless = p.mana - p.colored;
  p.colored -= Math.max(pips, cost - colorless);
  p.mana -= cost;
}
export function simulate(seats: Seat[], seed: number, starter = 0, record = true, limit = 60, simplified = false): Game {
  if (seats.length < 2 || seats.length > 4 || !seats[starter]) throw Error('Choose two to four seats and a valid starting player.');
  if (!simplified && seats.some(s => s.gaps.length)) throw Error('Unsupported cards require explicit simplified mode.');
  const all = seats.map((s,i) => player(s, i, seed, Number(seats.length > 2)));
  const frames: Frame[] = [], exits: string[] = [];
  let round = 1, active = starter, reason = '';
  const alive = () => all.filter(p => !p.out);
  function log(event: string) {
    if (!record) return;
    frames.push({ round, active, event, table: all.map(p => ({
      life: p.life, hand: p.hand.length, lands: p.lands, creatures: p.board.length, power: strength(p), left: p.library.length, out: p.out,
      board: [...new Set(p.board.map(u => u.card.name))].map(n => count(p,n) + ' × ' + n)
    })) });
  }
  function lose(p: Player, why: string) {
    p.out = true;
    reason = why;
    const event = p.id + ' is out · ' + why;
    exits.push('Round ' + round + ' · ' + event);
    log(event);
  }
  function draw(p: Player, n: number) {
    for (let i = 0; i < n; ++i) {
      const c = p.library.shift();
      if (!c) { lose(p, 'empty library'); return; }
      p.hand.push(c);
      p.stats.draws++;
    }
  }
  const rivals = (p: Player) => alive().filter(q => q !== p);
  function target(p: Player, c: Piece) {
    return rivals(p).flatMap(q => q.board.filter(u => c.kind !== 'duel' || !u.card.black)
      .map(u => ({ q, u, score: power(q,u) + (u.card.cmd ? 3 : 0) }))).sort((a,b) => b.score - a.score)[0];
  }
  // A pilot sees its own cards and public boards. Only the responding seat examines its hand.
  function cast(p: Player) {
    const choices = p.command.concat(p.hand).map(c => {
      const cost = c.cost + (p.tax.get(c) ?? 0);
      let value = cost + (c.cmd ? 2 : 0);
      if (c.kind === 'ring' || c.kind === 'rock') value = 10;
      if (['destroy','duel','exile'].includes(c.kind)) value = target(p,c) ? 8 : -1;
      if (c.kind === 'boost') value = p.board.filter(u => !u.sick).length >= 3 ? 12 : -1;
      if (c.kind === 'wipe') value = rivals(p).some(q => strength(q) > strength(p) + 6) ? 20 : -1;
      if (['counter','idle','land'].includes(c.kind) || (c.kind === 'blood' && p.life <= 2)) value = -1;
      return { c, cost, value };
    }).filter(x => x.value >= 0 && x.cost <= p.mana && x.c.pips <= p.colored).sort((a,b) => b.value - a.value);
    if (!choices.length) return false;
    const { c, cost } = choices[0], pile = c.cmd ? p.command : p.hand;
    pile.splice(pile.indexOf(c), 1);
    pay(p, cost, c.pips);
    p.stats.spells++;
    if (c.cmd) { p.tax.set(c, (p.tax.get(c) ?? 0) + 2); p.stats.cast ||= p.stats.turns; }
    const trigger = (q: Player, spell: Piece) => {
      if (spell.spell && count(q, 'Talrand, Sky Summoner')) token(q, 'Drake', 2, 'flying');
    };
    trigger(p,c);
    const stack = [{ owner: p, card: c }];
    let last = p;
    // Each response targets the spell immediately below it.
    while (true) {
      let found = false;
      for (let step = 1; step < all.length; step++) {
        const q = all[(last.index + step) % all.length];
        if (q.out || (stack.length % 2 === 0) !== (q === p)) continue;
        const response = q.hand.find(x => x.kind === 'counter' && x.cost <= q.mana && x.pips <= q.colored);
        if (!response) continue;
        q.hand.splice(q.hand.indexOf(response),1);
        pay(q, response.cost, response.pips);
        q.stats.spells++;
        trigger(q,response);
        stack.push({ owner: q, card: response });
        last = q;
        found = true;
        break;
      }
      if (!found) break;
    }
    while (stack.length > 1) {
      const answer = stack.pop()!, stopped = stack.pop()!;
      if (stopped.card.cmd) stopped.owner.command.push(stopped.card);
      log(answer.owner.id + ' counters ' + stopped.owner.id + '’s ' + stopped.card.name + ' with ' + answer.card.name + '.');
    }
    if (!stack.length) return true;
    let note = '';
    switch (c.kind) {
      case 'body': {
        const rabbits = count(p, 'Hare Apparent');
        enter(p,c);
        if (c.name === 'Hare Apparent') for (let i = 0; i < rabbits; i++) token(p,'Rabbit');
        break;
      }
      case 'token': token(p,'Soldier'); token(p,'Soldier'); break;
      case 'ring': p.rings++; p.mana += 2; break;
      case 'rock': p.rocks++; p.mana++; p.colored++; break;
      case 'anthem': p.anthem++; break;
      case 'boost': p.boost += 2; if (c.name === 'Inspired Charge') p.defense++; break;
      case 'draw2': case 'draw3': case 'blood':
        draw(p,c.kind === 'draw3' ? 3 : 2);
        if (c.kind === 'blood') p.life -= 2;
        break;
      case 'wipe': for (const q of alive()) for (const u of q.board.slice()) remove(q,u); break;
      case 'exile': case 'duel': case 'destroy': {
        const victim = target(p,c);
        if (victim) {
          const { q, u } = victim;
          note = ' on ' + q.id + '’s ' + u.card.name;
          if (c.kind === 'exile') q.life += power(q,u);
          remove(q,u);
          p.stats.kills++;
        }
        break;
      }
    }
    log(p.id + ' casts ' + c.name + note + '.');
    return true;
  }

  function combat(p: Player) {
    const enemies = rivals(p);
    const advisors = p.board.filter(u => u.card.name === 'Persistent Petitioners' && !u.tapped);
    while (advisors.length >= 4) {
      const q = enemies.filter(x => x.library.length).sort((a,b) => a.library.length - b.library.length)[0];
      if (!q) break;
      for (const u of advisors.splice(0,4)) u.tapped = true;
      const n = q.library.splice(0,12).length;
      p.stats.milled += n;
      log(p.id + ' mills ' + n + ' cards from ' + q.id + '’s library.');
    }
    const q = enemies.sort((a,b) => a.life + a.board.length * 2 - b.life - b.board.length * 2)[0];
    const attack = p.board.filter(u => !u.sick && !u.tapped && power(p,u) > 0 && u.card.name !== 'Persistent Petitioners')
      .sort((a,b) => power(p,b) - power(p,a));
    if (!attack.length) return;
    const blockers = q.board.filter(u => !u.tapped);
    let hit = 0, blocks = 0;
    for (const u of attack) {
      if (!has(u,'vigilance')) u.tapped = true;
      const a = power(p,u);
      const b = blockers.filter(x => !has(u,'flying') || has(x,'flying') || has(x,'reach'))
        .sort((x,y) => power(q,y) - power(q,x))[0];
      let dealt = a;
      if (b) {
        blocks++;
        blockers.splice(blockers.indexOf(b),1);
        const back = power(q,b);
        u.damage += back;
        b.damage += a;
        if (has(b,'lifelink')) q.life += back;
        dealt = has(u,'trample') ? Math.max(0,a - tough(q,b)) : 0;
      }
      if (has(u,'lifelink')) p.life += a;
      hit += dealt;
      if (u.card.cmd) q.taken.set(u.card, (q.taken.get(u.card) ?? 0) + dealt);
    }
    q.life -= hit;
    p.stats.damage += hit;
    for (const x of [p,q]) for (const u of x.board.slice()) if (u.damage >= tough(x,u)) remove(x,u);
    log(p.id + ' attacks ' + q.id + ' with ' + attack.length + ' · ' + blocks + ' blocked · ' + hit + ' damage.');
    if ([...q.taken.values()].some(n => n >= 21)) lose(q,'21 commander damage');
    else if (q.life <= 0) lose(q,'combat damage');
  }
  log('Opening hands kept. ' + letter(starter) + ' starts.');
  for (let turn = 0; turn < limit * all.length && alive().length > 1; turn++) {
    active = (starter + turn) % all.length;
    const p = all[active];
    if (p.out) continue;
    round = 1 + Math.floor(turn / all.length);
    p.stats.turns++;
    for (const u of p.board) u.sick = u.tapped = false;
    if (turn || all.length !== 2) draw(p,1);
    if (p.out) continue;
    const land = p.hand.findIndex(c => c.kind === 'land');
    if (land >= 0) { p.lands++; log(p.id + ' plays ' + p.hand.splice(land,1)[0].name + '.'); }
    else { p.stats.misses++; if (p.stats.turns <= 4) p.stats.early++; log(p.id + ' misses a land drop.'); }
    p.colored = p.lands + p.rocks;
    p.mana = p.colored + 2 * p.rings;
    while (!p.out && cast(p)) { /* every cast consumes a card */ }
    if (p.out) continue;
    combat(p);
    p.boost = p.defense = 0;
    for (const q of alive()) for (const u of q.board) u.damage = 0;
    while (p.hand.length > 7) {
      const at = p.hand.findIndex(c => c.kind === 'idle' || (p.lands >= 6 && c.kind === 'land'));
      p.hand.splice(Math.max(0,at),1);
    }
  }
  const winner = alive().length === 1 ? alive()[0].index : null;
  if (winner === null) reason = 'Round limit reached · incomplete';
  log(winner === null ? reason : letter(winner) + ' wins by ' + reason + '.');
  return { round, starter, winner, reason, frames, stats: all.map(p => p.stats), exits, seed, simplified };
}
