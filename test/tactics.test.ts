import { test } from 'node:test';
import assert from 'node:assert/strict';
import { piece, type Seat } from '../src/playtest/decks.ts';
import { simulate } from '../src/playtest/game.ts';
import { blocks, plan, weigh, type Attacker, type Clash, type Defender } from '../src/playtest/tactics.ts';

type Body = { p: number; t: number; value?: number } & Partial<Attacker>;
/** Ordinary creatures: they kill what they out-hit, and everything can block everything. */
function clash(attack: Body[], block: Body[], life = 40, more: Partial<Clash> = {}): Clash {
  const worth = (b: Body) => b.value ?? b.p + b.t / 2 + 2;
  return { life, attackers: attack.map(({ p, t, value: _v, ...x }, i): Attacker => ({ hit: p, tough: t, value: worth(attack[i]), trample: false, need: 1, dooms: false, stays: false, prize: 0, ...x })), defenders: block.map((b): Defender => ({ value: worth(b), tough: b.t, strikes: b.p })),
    can: attack.map(() => block.map(() => true)), fells: attack.map((a) => block.map((b) => a.p >= b.t)), stops: attack.map((a) => block.map((b) => b.p >= a.t)), ...more };
}
const calm = { worth: 0.55, backlash: () => 0, mine: 40 };
const met = (c: Clash) => blocks(c, c.attackers.map((_, i) => i));

test('A good block is made, a pointless one is not', () => {
  assert.deepEqual(met(clash([{ p: 2, t: 2 }], [{ p: 3, t: 3 }])).get(0), [0]);
  assert.equal(met(clash([{ p: 5, t: 5 }], [{ p: 2, t: 2 }])).size, 0);
  // The one that kills without dying is chosen over the one that trades.
  assert.deepEqual(met(clash([{ p: 3, t: 3 }], [{ p: 3, t: 3 }, { p: 3, t: 4 }])).get(0), [1]);
});
test('Creatures are thrown away only to stay alive, and as few as will do', () => {
  assert.equal(met(clash([{ p: 5, t: 5 }, { p: 3, t: 5 }], [{ p: 0, t: 1, value: 1 }, { p: 1, t: 1, value: 6 }], 20)).size, 0);
  const last = met(clash([{ p: 5, t: 5 }, { p: 3, t: 5 }], [{ p: 1, t: 1, value: 6 }, { p: 1, t: 1, value: 5 }], 6)); assert.deepEqual([...last], [[0, [1]]]);
  // Commander damage or poison counts as dying, however much life there is.
  assert.equal(met(clash([{ p: 4, t: 9, dooms: true }], [{ p: 1, t: 1, value: 9 }])).size, 1);
});
test('Two blockers gang up on something big, and menace takes two or none', () => {
  assert.equal(met(clash([{ p: 4, t: 6, value: 12 }], [{ p: 3, t: 3 }, { p: 3, t: 3 }], 30)).get(0)?.length, 2);
  assert.equal(met(clash([{ p: 4, t: 9, need: 2 }], [{ p: 1, t: 1 }], 3)).size, 0);
});
test('An attack goes for the win, and stays home when it would only lose creatures', () => {
  assert.deepEqual(plan(clash([{ p: 2, t: 2 }], [{ p: 3, t: 3 }]), calm).sent, []);
  assert.deepEqual(plan(clash([{ p: 2, t: 2 }], []), calm).sent, [0]);
  assert.equal(plan(clash([{ p: 3, t: 1 }, { p: 3, t: 1 }, { p: 3, t: 1 }], [{ p: 4, t: 4 }], 6), calm).sent.length, 3);
  assert.ok(weigh(clash([{ p: 9, t: 9 }], [], 9), [0], calm) >= 900);
});
test('Creatures stay back when attacking would leave their player dead', () => {
  // Alone at home, the pilot can't afford to tap its only blocker for two damage.
  const c = clash([{ p: 4, t: 4 }], [], 40), danger = (home: Set<number>) => (home.size ? 0 : 9);
  assert.deepEqual(plan(c, { ...calm, backlash: danger, mine: 8 }).sent, []); assert.deepEqual(plan(c, { ...calm, backlash: danger, mine: 40 }).sent, [0]);
  c.attackers[0].stays = true; assert.deepEqual(plan(c, { ...calm, backlash: danger, mine: 8 }).sent, [0]);
});
test('Creatures that have to attack do, and big boards are planned quickly', () => {
  assert.deepEqual(plan(clash([{ p: 1, t: 1 }], [{ p: 5, t: 5 }]), calm, [0]).sent, [0]);
  const many = Array.from({ length: 120 }, () => ({ p: 1, t: 1 })), t = performance.now(); plan(clash(many, many.slice(0, 60)), calm); assert.ok(performance.now() - t < 1500, `${performance.now() - t}`);
});

const card = (name: string, mana: string, type: string, text = '', size = '') => piece({ name, mana, mv: mana.match(/\{/g)?.length ?? 0, type, text, layout: 'normal', identity: 0, colors: 0, keywords: [], produces: /Land/.test(type) ? 31 : 0, flags: 0, ...(size ? { power: size.split('/')[0], toughness: size.split('/')[1] } : {}) } as never);
const land = card('Grove', '', 'Land', '{T}: Add one mana of any color.'), blank = card('Nothing', '{9}{9}', 'Creature — Wall', 'Defender', '0/1');
const seat = (name: string, spells: ReturnType<typeof card>[], every = 2): Seat => ({ name, identity: 31, gaps: [], command: [], library: Array.from({ length: 99 }, (_, i) => (i % every === 0 ? spells[(i / every) % spells.length] : land)) });
test('At the table, pilots keep burn for creatures until somebody is low, and pick hands they can play', () => {
  const bolt = card('Zap', '{R}', 'Instant', 'Zap deals 3 damage to any target.'), g = simulate([seat('A', [bolt]), seat('B', [blank])], 7, 0, true, 4, true);
  assert.equal(g.frames.filter((f) => /^Zap deals/.test(f.event)).length, 0);
  const old = simulate([{ ...seat('A', [bolt]), plain: true }, seat('B', [blank])], 7, 0, true, 4, true); assert.ok(old.frames.some((f) => /Zap deals/.test(f.event)));
});
test('With more at stake at home, the same attack is no longer worth it', () => {
  const c = clash([{ p: 3, t: 3 }], [], 40), stakes = { ...calm, backlash: (home: Set<number>) => (home.size ? 0 : 5), mine: 20 };
  assert.deepEqual(plan(c, stakes).sent, [0]); assert.deepEqual(plan(c, { ...stakes, fear: 3 }).sent, []);
});
test('At a full table, creatures one player could stop go for another who can’t', () => {
  // B is strong on the ground and C in the air, so what one of them stops may still get past the other.
  const ox = card('Ox', '{2}', 'Creature — Ox', '', '3/3'), bat = card('Bat', '{1}', 'Creature — Bat', 'Flying', '2/2'), wall = card('Rampart', '{2}', 'Creature — Giant', '', '4/5'), hawk = card('Hawk', '{2}', 'Creature — Bird', 'Flying', '3/2');
  let split = 0; const games = Array.from({ length: 30 }, (_, i) => simulate([seat('A', [ox, bat]), seat('B', [wall, bat]), seat('C', [hawk, ox])], i + 1, 0, true, 20, true));
  for (const g of games) for (const f of g.frames) if (/ also sends /.test(f.event) && f.table.every((t) => t.life > 20)) split++;
  assert.ok(split > 0, 'and not only when somebody is nearly dead');
});
test('A table of new pilots plays whole games, the same way every time', () => {
  const ox = card('Ox', '{2}', 'Creature — Ox', '', '3/3'), bat = card('Bat', '{1}', 'Creature — Bat', 'Flying', '1/1'), wolf = card('Wolf', '{3}', 'Creature — Wolf', 'Trample', '5/4'), all = () => ['A', 'B', 'C'].map((n) => seat(n, [ox, bat, wolf]));
  const a = simulate(all(), 11, 0, true), b = simulate(all(), 11, 0, true); assert.notEqual(a.winner, null); assert.deepEqual(a.frames.map((f) => f.event), b.frames.map((f) => f.event));
});
