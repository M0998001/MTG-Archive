import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { piece } from '../src/playtest/decks.ts';
import { simulate } from '../src/playtest/game.ts';
import { plain } from '../src/playtest/film.ts';
import { VERSED, check, versed } from '../src/playtest/swaps.ts';

const [table, encores, rules] = ['oneoffs', 'encores', 'interpreter'].map((n) => readFileSync(new URL(`../src/playtest/${n}.ts`, import.meta.url), 'utf8'));

test('Every one-off line names an entry that exists', () => {
  const missing = new Set<string>();
  for (const parts of Object.values(VERSED)) for (const [, , , text] of parts) for (const [, key] of text.matchAll(/DEED (\w+)/g)) if (!new RegExp(`^\\s+${key}: \\[`, 'm').test(table) && !new RegExp(`(?:^|[ ,{])${key}: (?:\\[|\\w+\\()`, 'm').test(encores) && !rules.includes(`case '${key}'`)) missing.add(key);
  assert.deepEqual([...missing], []);
});

test('No one-off entry is defined twice', () => {
  const keys = [...table.matchAll(/^\s+(\w+): \[(?:\(|-?[\d.]+,)/gm)].concat([...encores.slice(encores.indexOf('verses')).matchAll(/^    (\w+): \[(?:\(|-?[\d.]+,)/gm)]).map((m) => m[1]);
  assert.deepEqual(keys.filter((k, i) => keys.indexOf(k) !== i), []);
});

test('A card whose text has changed keeps its older reading', () => {
  const [name, [[from]]] = Object.entries(VERSED).find(([, parts]) => parts[0][0] === 1 && parts[0][1] === 1)!;
  assert.equal(from, 1);
  assert.equal(versed(name, 'Something else entirely.'), 'Something else entirely.');
  assert.equal(versed('Not a card', 'Flying'), 'Flying');
  assert.notEqual(check('Draw a card.'), check('Draw two cards.'));
});

test('Finding a basic land with a ramp spell counts as searching the library', () => {
  const card = (name: string, mana: string, mv: number, type: string, text: string, more = {}) => ({ ...piece({ name, mana, mv, type, layout: 'normal', identity: 16, colors: 0, keywords: [], flags: 0, text, ...more } as never) });
  const land = () => card('Forest', '', 0, 'Basic Land — Forest', '({T}: Add {G}.)', { produces: 16, flags: 2 });
  const seat = (name: string, other: () => ReturnType<typeof card>) => ({ name, identity: 16, gaps: [], command: [], library: Array.from({ length: 99 }, (_, i) => (i % 2 ? land() : other())) });
  const probe = () => card('Watching Test', '{1}', 1, 'Artifact', 'Whenever an opponent searches their library, you gain 1 life.');
  const ramp = () => card('Rampant Growth', '{1}{G}', 2, 'Sorcery', 'Search your library for a basic land card, put that card onto the battlefield tapped, then shuffle.', { colors: 16 });
  const g = simulate([seat('A', probe), seat('B', ramp)] as never, 5, 0, true, 6, true, false);
  assert.ok(g.stats[1].searched > 0);
  assert.ok(g.frames.some((f) => /gains 1 life with Watching Test/.test(f.event)));
});

// Small decks of real wording, for the things a pilot decides.
const made = (name: string, mana: string, mv: number, type: string, text: string, more = {}) => piece({ name, mana, mv, type, layout: 'normal', identity: 31, colors: 0, keywords: [], flags: 0, text, ...more } as never);
const forest = () => made('Forest', '', 0, 'Basic Land — Forest', '({T}: Add {G}.)', { produces: 16, flags: 2 });
const seated = (name: string, ...cards: (() => ReturnType<typeof made>)[]) => ({ name, identity: 31, gaps: [], command: [], library: Array.from({ length: 99 }, (_, i) => (i % 5 < 2 ? forest() : cards[i % cards.length]())) });
const play = (seats: unknown[], seed: number, rounds: number) => simulate(seats as never, seed, 0, true, rounds, true, false);

test('A card exiled until the end of your next turn can still be played then', () => {
  const later = () => made('Late Bloomer', '{2}', 2, 'Artifact', 'At the beginning of your end step, exile the top card of your library. Until the end of your next turn, you may play that card.');
  const now = () => made('Early Bird', '{2}', 2, 'Artifact', 'At the beginning of your end step, exile the top card of your library. You may play that card this turn.');
  const from = (c: typeof later) => play([seated('A', c), seated('B', forest)], 3, 9).frames.filter((f) => /^A .* from exile/.test(f.event)).length;
  assert.ok(from(later) > 2);
  assert.equal(from(now), 0);
});

test('"Mana value X or less" is minded by something that hits everything', () => {
  const sweep = () => made('Small Sweep', '{X}', 0, 'Sorcery', 'Destroy each creature with mana value X or less.');
  const small = () => made('Pup', '{G}', 1, 'Creature — Dog', '', { power: '3', toughness: '1', colors: 16 }), big = () => made('Oak', '{3}{G}', 4, 'Creature — Treefolk', '', { power: '3', toughness: '6', colors: 16 });
  let swept = 0;
  for (let seed = 1; seed < 30; seed++) {
    const g = play([seated('A', sweep), seated('B', small, big)], seed, 8), oaks = (f: (typeof g.frames)[number]) => f.table[1].board.reduce((n, x) => n + (Number(/^(\d+) × Oak/.exec(x)?.[1] ?? 0)), 0);
    for (const [i, f] of g.frames.entries()) { const x = /^A casts Small Sweep · X = (\d+)/.exec(f.event); if (!x || +x[1] > 3) continue; const from = g.frames.slice(0, i).findLast((b) => !/Small Sweep/.test(b.event))!; if (!oaks(from)) continue; swept++; assert.equal(oaks(f), oaks(from)); }
  }
  assert.ok(swept > 0);
});

test('Attackers who aren’t needed to finish somebody go for somebody else', () => {
  const bear = () => made('Bear', '{1}', 1, 'Creature — Bear', 'Haste', { power: '6', toughness: '2', keywords: ['Haste'] });
  let split = 0; for (let seed = 1; seed < 20 && !split; seed++) split += play([seated('A', bear), seated('B', forest), seated('C', forest)], seed, 20).frames.filter((f) => /^A also sends .* at [BC]\.$/.test(f.event)).length;
  assert.ok(split > 0);
});

test('What is shown on the table reads like a sentence', () => {
  assert.equal(plain('Bear puts 1 +1/+1 on Bear.'), 'Bear gets a +1/+1 counter.');
  assert.equal(plain('Ajani puts 2 +1/+1 on Bear.'), 'Ajani puts 2 +1/+1 counters on Bear.');
  assert.equal(plain('A creates 1 × Elf with Lathril.'), 'A creates an Elf with Lathril.');
  assert.equal(plain('A creates 3 × Elf with Lathril.'), 'A creates 3 Elf tokens with Lathril.');
  assert.equal(plain('Atarka splits 5 damage between Bear.'), 'Atarka deals 5 damage to Bear.');
  assert.equal(plain('Atarka splits 5 damage between Bear and Elf.'), 'Atarka splits 5 damage between Bear and Elf.');
  assert.equal(plain('A draws 1 with Opt.'), 'A draws a card with Opt.');
});

test('A generic cost leaves the only Forest for the green card in hand', () => {
  const plains = () => made('Plains', '', 0, 'Basic Land — Plains', '({T}: Add {W}.)', { produces: 1, flags: 2 });
  const rock = () => made('Plain Stone', '{1}', 1, 'Artifact', '{2}, {T}: You gain 1 life.'), elf = () => made('Green Friend', '{G}', 1, 'Creature — Elf', '', { power: '1', toughness: '1', colors: 16 });
  let both = 0; const seat = { name: 'A', identity: 31, gaps: [], command: [], library: Array.from({ length: 99 }, (_, i) => (i % 2 ? (i % 6 === 1 ? forest() : plains()) : i % 4 ? rock() : elf())) };
  for (let seed = 1; seed < 15; seed++) for (const [, b, film] of play([seat, seated('B', forest)], seed, 6).film.map((b, i, all) => [i, b, all] as const)) {
    const me = b.sides[0]; if (b.active !== 1 || b.kind !== 'turn') continue; both++;
    // At the end of its turn nobody sits on a green card with a Plains untapped and the Forest tapped for nothing green.
    const open = (n: string) => me.field.filter((x) => x.name === n && !x.tapped).length;
    if (me.hand.some((c) => c.name === 'Green Friend') && me.field.some((x) => x.name === 'Forest') && !film.some((o) => o.round === b.round && o.text === 'A casts Green Friend.')) assert.ok(!(open('Plains') && !open('Forest')) || b.round < 2);
  }
  assert.ok(both > 20);
});

// Every card somebody owns is in one place at the end, and only there. Tokens are left out.
const lost = (g: ReturnType<typeof play>, want: number[]) => g.film.filter((b) => b.kind === 'turn').flatMap((b) => b.sides.flatMap((s, i) => {
  const all = [s.hand, s.field, s.grave, s.exile, s.command].flatMap((l) => l.flatMap((x) => [x, ...((x as { on?: typeof l }).on ?? [])])).filter((x) => !x.token);
  return s.out || s.left + all.length === want[i] ? [] : [`${b.round}: ${s.left + all.length} of ${want[i]}`];
}));

test('Equipment that is knocked off stays on the battlefield', () => {
  const pup = () => made('Pup', '{G}', 1, 'Creature — Dog', '', { power: '2', toughness: '2', colors: 16 }), sword = () => made('Plain Sword', '{1}', 1, 'Artifact — Equipment', 'Equipped creature gets +2/+2.\nEquip {1}');
  const off = () => made('Disarm', '{U}', 1, 'Instant', 'Unattach all Equipment from target creature.', { colors: 2, produces: 0 }), island = () => made('Island', '', 0, 'Basic Land — Island', '({T}: Add {U}.)', { produces: 2, flags: 2 });
  let dropped = 0;
  for (let seed = 1; seed < 12; seed++) {
    const g = play([seated('A', pup, sword), { name: 'B', identity: 31, gaps: [], command: [], library: Array.from({ length: 99 }, (_, i) => (i % 2 ? island() : off())) }], seed, 9);
    dropped += g.film.filter((b) => / drops Plain Sword/.test(b.text)).length;
    assert.deepEqual(lost(g, [99, 99]), []);
  }
  assert.ok(dropped > 3);
});

test('Damage divided when a creature attacks doesn’t land on the creature itself', () => {
  const giant = () => made('Split Giant', '{2}', 2, 'Creature — Giant', 'Whenever this creature enters or attacks, it deals 3 damage divided as you choose among one, two, or three targets.', { power: '3', toughness: '3', colors: 8 });
  let hit = 0;
  for (let seed = 1; seed < 8; seed++) for (const b of play([seated('A', giant), seated('B', forest)], seed, 8).film) { if (/Split Giant (?:deals|splits) 3 damage/.test(b.text)) hit++; for (const x of b.sides[0].field) assert.ok(!x.hurt, b.text); }
  assert.ok(hit > 3);
});

test('A copy of an artifact is shown as a token', () => {
  const orb = () => made('Odd Orb', '{3}', 3, 'Artifact', '{T}: Add {C}.'), copy = () => made('Second Look', '{2}', 2, 'Sorcery', "Create a token that's a copy of target artifact you control.");
  let seen = 0;
  for (let seed = 1; seed < 8; seed++) { const g = play([seated('A', orb, copy), seated('B', forest)], seed, 9); for (const b of g.film) seen += b.sides[0].field.filter((x) => x.name === 'Odd Orb' && x.token).length; assert.deepEqual(lost(g, [99, 99]), []); }
  assert.ok(seen > 0);
});

test('Every card is accounted for when creatures are sacrificed for mana and for abilities', () => {
  const sprout = () => made('Sprout', '{G}', 1, 'Artifact Creature — Saproling', 'Sacrifice this creature: Add {G}.', { power: '1', toughness: '1', colors: 16, produces: 16 });
  const breaker = () => made('Breaker', '{2}{G}', 3, 'Creature — Ogre', '{2}, Sacrifice two artifacts: This creature deals 3 damage to target player.', { power: '3', toughness: '3', colors: 16 });
  for (let seed = 1; seed < 25; seed++) assert.deepEqual(lost(play([seated('A', sprout, breaker), seated('B', forest)], seed, 12), [99, 99]), []);
});

test('Glimmervoid waits for an artifact', () => {
  const v = () => made('Glimmervoid', '', 0, 'Land', "At the beginning of the end step, if you control no artifacts, sacrifice this land.\n{T}: Add one mana of any color.", { produces: 31 }), orb = () => made('Odd Orb', '{3}', 3, 'Artifact', '{T}: Add {C}.');
  let waited = 0, played = 0;
  for (let seed = 1; seed < 12; seed++) for (const b of play([seated('A', v, orb), seated('B', forest)], seed, 8).film) { const s = b.sides[0]; if (s.hand.some((x) => x.name === 'Glimmervoid') && !s.field.some((x) => x.name === 'Odd Orb')) waited++; if (/^A plays Glimmervoid/.test(b.text)) { played++; assert.ok(s.field.some((x) => x.name === 'Odd Orb')); } }
  assert.ok(waited && played);
});

test('Something that watches for lands is cast before the land is played', () => {
  const crab = () => made('Watchful Crab', '{G}', 1, 'Creature — Crab', 'Landfall — Whenever a land you control enters, target opponent mills three cards.', { power: '0', toughness: '2', colors: 16 });
  let first = 0, after = 0;
  for (let seed = 1; seed < 15; seed++) { const f = play([seated('A', crab), seated('B', forest)], seed, 5).film; for (let r = 2; r <= 5; r++) { const t = f.filter((b) => b.round === r && b.active === 0), c = t.findIndex((b) => /^A casts Watchful/.test(b.text)), l = t.findIndex((b) => /^A plays Forest/.test(b.text)); if (c >= 0 && l >= 0) { if (c < l) first++; else after++; } } }
  assert.ok(first > after * 3, `${first} before, ${after} after`);
});

test('What an ability will sacrifice isn’t used up first to pay its mana', () => {
  const works = () => made('Iron Works', '{1}', 1, 'Artifact', 'Sacrifice an artifact: Add {C}{C}.'), orb = () => made('Fine Relic', '{2}', 2, 'Artifact', '');
  const maker = () => made('Tinkering Ogre', '{1}{G}', 2, 'Creature — Ogre', 'When this creature enters, create two 1/1 colorless Thopter artifact creature tokens with flying.\n{2}, Sacrifice two artifacts: Target creature gets -4/-4 until end of turn.', { power: '3', toughness: '3', colors: 16 });
  const pup = () => made('Pup', '{G}', 1, 'Creature — Dog', '', { power: '3', toughness: '3', colors: 16 });
  let used = 0;
  for (let seed = 1; seed < 30; seed++) for (const [i, b, film] of play([seated('A', works, orb, maker), seated('B', pup)], seed, 9).film.map((b, i, all) => [i, b, all] as const)) {
    if (!/^A activates Tinkering Ogre/.test(b.text)) continue; used++;
    const same = film.slice(0, i).filter((o) => o.round === b.round && o.active === b.active), at = same.findIndex((o) => /sacrifices Thopter for Iron Works/.test(o.text));
    if (at >= 0) assert.ok(!same.slice(at).some((o) => /sacrifices (?:Fine Relic|Iron Works) for Tinkering Ogre/.test(o.text)), `seed ${seed}`);
  }
  assert.ok(used > 3, `${used}`);
});

test('An X spell that would make one small thing waits for more mana', () => {
  const march = () => made('Small March', '{X}{G}{G}', 2, 'Sorcery', 'Create X 1/1 green Saproling creature tokens.', { colors: 16 });
  const sizes: number[] = [];
  for (let seed = 1; seed < 15; seed++) for (const f of play([seated('A', march), seated('B', forest)], seed, 12).frames) { const x = /^A casts Small March · X = (\d+)/.exec(f.event); if (x) sizes.push(+x[1]); }
  assert.ok(sizes.length > 5 && sizes.every((n) => n > 1), sizes.join());
});

const island = () => made('Island', '', 0, 'Basic Land — Island', '({T}: Add {U}.)', { produces: 2, flags: 2 });

test('A card that destroys anything isn’t spent on a mana rock while there’s a creature to cast', () => {
  const beast = () => made('Beast Within', '{2}{G}', 3, 'Instant', 'Destroy target permanent. Its controller creates a 3/3 green Beast creature token.', { colors: 16 });
  const ox = () => made('Big Ox', '{3}{G}', 4, 'Creature — Ox', '', { power: '4', toughness: '4', colors: 16 }), rock = () => made('Plain Rock', '{2}', 2, 'Artifact', '{T}: Add {C}.', { produces: 32 });
  let casts = 0;
  for (let seed = 1; seed < 15; seed++) { const g = play([seated('A', beast, ox), seated('B', rock)], seed, 8); casts += g.film.filter((b) => b.text === 'A casts Big Ox.').length; assert.ok(!g.film.some((b) => b.text === 'A casts Beast Within.')); }
  assert.ok(casts > 10);
});

test('A creature given protection in response isn’t destroyed by that ability', () => {
  const mother = () => made('Mother of Runes', '{G}', 1, 'Creature — Human Cleric', '{T}: Target creature you control gains protection from the color of your choice until end of turn.', { power: '1', toughness: '1', colors: 1 });
  const maw = () => made('Hungry Maw', '{2}{G}', 3, 'Creature — Elemental', 'When this creature enters, destroy target creature an opponent controls.', { power: '3', toughness: '2', colors: 16 });
  let saved = 0;
  for (let seed = 1; seed < 20; seed++) { const f = play([seated('A', maw), seated('B', mother)], seed, 7).film; for (const [i, b] of f.entries()) { const m = /^B taps Mother of Runes to protect (.+)\.$/.exec(b.text); if (!m) continue; saved++; assert.notEqual(f[i + 1]?.text, `Hungry Maw destroys ${m[1]}.`); } }
  assert.ok(saved > 3);
});

test('Something that gains from every spell is cast before the spells', () => {
  const sky = () => made('Sky Caller', '{U}', 1, 'Creature — Merfolk', 'Whenever you cast an instant or sorcery spell, create a 2/2 blue Drake creature token with flying.', { power: '1', toughness: '1', colors: 2 }), look = () => made('Quick Look', '{U}', 1, 'Sorcery', 'Each opponent loses 1 life.', { colors: 2 });
  const seat = { name: 'A', identity: 31, gaps: [], command: [], library: Array.from({ length: 99 }, (_, i) => (i % 2 ? island() : i % 4 ? sky() : look())) };
  let first = 0, after = 0;
  for (let seed = 1; seed < 20; seed++) { const f = play([seat, seated('B', forest)], seed, 5).film; for (let r = 2; r < 6; r++) { const t = f.filter((b) => b.round === r && b.active === 0).map((b) => b.text), a = t.indexOf('A casts Sky Caller.'), b = t.indexOf('A casts Quick Look.'); if (a >= 0 && b >= 0) { if (a < b) first++; else after++; } } }
  assert.ok(first > after * 3, `${first} before, ${after} after`);
});

test('First-strike damage is shown', () => {
  const twin = () => made('Twin Blade', '{G}', 1, 'Creature — Warrior', 'Double strike', { power: '2', toughness: '2', colors: 16, keywords: ['Double strike'] });
  const f = play([seated('A', twin), seated('B', forest)], 3, 6).film.filter((b) => b.kind === 'damage');
  assert.ok(f.length > 2); assert.ok(!f.some((b) => /No damage gets through/.test(b.text)));
});

test('Pilots don’t start a loop nobody can stop', () => {
  const poly = () => made('Polyraptor', '{G}', 1, 'Creature — Dinosaur', 'Enrage — Whenever this creature is dealt damage, create a token that’s a copy of this creature.'.replace('’', "'"), { power: '5', toughness: '5', colors: 16 });
  const raptor = (name: string) => () => made(name, '{G}', 1, 'Creature — Dinosaur', 'Whenever another Dinosaur you control enters, this creature deals 2 damage to it.', { power: '2', toughness: '3', colors: 8 });
  const run = (name: string, n: number) => Array.from({ length: n }, (_, i) => play([seated('A', poly, raptor(name)), seated('B', forest)], i + 1, 5));
  assert.ok(run('Marauding Raptor', 8).every((g) => !/loop/i.test(g.reason)));
  assert.ok(run('Some Other Raptor', 8).some((g) => /loop/i.test(g.reason)));
});

test('A big team trick waits for a team', () => {
  const will = () => made("Akroma's Will", '{1}{G}', 2, 'Instant', 'Choose one. If you control a commander as you cast this spell, you may choose both instead.\n• Creatures you control gain flying, vigilance, and double strike until end of turn.\n• Creatures you control gain lifelink, indestructible, and protection from each color until end of turn.', { colors: 1 });
  const wall = () => made('Small Goat', '{G}', 1, 'Creature — Goat', '', { power: '0', toughness: '3', colors: 16 }), ox = () => made('Big Ox', '{3}{G}', 4, 'Creature — Ox', '', { power: '6', toughness: '4', colors: 16 });
  const turns = (c: typeof wall) => { let n = 0; for (let seed = 1; seed < 12; seed++) n += play([seated('A', will, c), seated('B', forest)], seed, 8).film.filter((b) => b.active === 0 && /^A casts Akroma/.test(b.text)).length; return n; };
  assert.equal(turns(wall), 0); assert.ok(turns(ox) > 0);
});

test('A second attack in the same combat is shown once', () => {
  const bear = () => made('Bear', '{1}', 1, 'Creature — Bear', 'Haste', { power: '6', toughness: '2', keywords: ['Haste'] });
  let split = 0;
  for (let seed = 1; seed < 20; seed++) { const g = play([seated('A', bear), seated('B', forest), seated('C', forest)], seed, 20); split += g.frames.filter((f) => /^A also sends /.test(f.event)).length; for (const [i, b] of g.film.entries()) assert.ok(!(/ also sends /.test(b.text) && g.film[i - 1]?.kind === 'attack')); }
  assert.ok(split > 0);
});
