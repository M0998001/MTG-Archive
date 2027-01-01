// How strong a Commander deck is. Two separate answers: the lowest bracket Wizards' rules allow it in, and how it plays,
// worked out by playing a few hundred practice games with nobody in the way.
import { COLOR_BIT, frontType, landOnBack, plain, type Card, type CardDB } from './cards.ts';
import { twoCard, wins, type Combo, type ComboDB } from './combos.ts';
import { resolve, type Resolved } from './formats.ts';
import { purpose } from './purposes.ts';
import { manaSymbols, statValue } from './query.ts';
import type { Deck } from '../store/types.ts';

/** The day Wizards last changed the rules below. */
export const RULES_FROM = '2026-12-14';
export const BRACKETS = [
  { n: 1, name: 'Exhibition', turns: 9, about: 'Theme first. Winning isn’t the point.' },
  { n: 2, name: 'Battlecruiser', turns: 8, about: 'Big plays and time to make them.' },
  { n: 3, name: 'Clash', turns: 7, about: 'Strong, tuned decks that still let everyone play.' },
  { n: 4, name: 'High-Power', turns: 5, about: 'Fast mana, combos and quick wins.' },
  { n: 5, name: 'Unlimited', turns: 0, about: 'No limits, up to tournament decks.' },
] as const;
export const bracket = (n: number) => BRACKETS[n - 1];

const KINDS: Record<string, string[]> = {
  'Permanent fast mana': ['Ancient Tomb', 'Chrome Mox', "Gaea's Cradle", 'Gemstone Caverns', 'Grim Monolith', "Lion's Eye Diamond", 'Mana Vault', "Mishra's Workshop", 'Mox Amber', 'Mox Diamond', 'Mox Opal', "Serra's Sanctum"],
  Tutors: ['Crop Rotation', 'Demonic Consultation', 'Demonic Tutor', 'Enlightened Tutor', 'Entomb', 'Gamble', 'Gifts Ungiven', 'Imperial Seal', 'Intuition', 'Mystical Tutor', 'Natural Order', 'Survival of the Fittest', 'Tainted Pact', 'Vampiric Tutor', 'Worldly Tutor'],
  Disruption: ['Aura Shards', 'Braids, Cabal Minion', 'Cyclonic Rift', 'Drannith Magistrate', 'Farewell', 'Fierce Guardianship', 'Force of Will', 'Glacial Chasm', 'Grand Arbiter Augustin IV', 'Humility', 'Narset, Parter of Veils', 'Notion Thief', 'Opposition Agent', 'Orcish Bowmasters', "Teferi's Protection", 'Tergrid, God of Fright', 'The Tabernacle at Pendrell Vale'],
  'Resource advantage': ["Bolas's Citadel", 'Field of the Dead', 'Griselbrand', "Jeska's Will", 'Mana Drain', 'Necropotence', 'Rhystic Study', 'Seedborn Muse', 'Smothering Tithe', 'Sylvan Primordial', 'The One Ring'],
  'Combo pieces': ['Ad Nauseam', 'Displacer Kitten', "Thassa's Oracle", 'Underworld Breach'],
};
export const FAST_MANA = 'Permanent fast mana';
const KIND_OF = new Map(Object.entries(KINDS).flatMap(([k, l]) => l.map((n) => [n, k] as const)));
/** Which of Wizards' five groups a Game Changer is in. The list itself comes with the card data, so a newer card may have no group yet. */
export const changerKind = (c: Card): string | undefined => KIND_OF.get(c.name.split(' // ')[0]);
export const LISTED = [...KIND_OF.keys()];
const isChanger = (c: Card) => !!(c.flags & 2);

const has = (db: CardDB, c: Card, t: string) => c.tags.some((x) => db.tags[x] === t);
export interface Rule { text: string; /** The lowest bracket this allows. */ at: number; cards: Card[] }
/** Something the rules only limit if the deck means to do it, which no list of cards can show. */
export interface Ask extends Rule { id: 'loops' | 'turns'; question: string; /** What the player said, if they have. */ meant?: boolean }
export interface Floor {
  /** The lowest bracket allowed by what can be counted, along with whatever the player has said they mean to do. */
  bracket: number;
  /** The same if everything still unanswered turns out to be meant. */
  most: number;
  rules: Rule[]; asks: Ask[]; changers: Card[]; combos: Combo[] }

/** The lowest bracket the deck fits by the written rules. A table can always agree to something else. */
export function bracketFloor(db: CardDB, list: Resolved[], complete: Combo[], meant: Deck['meant'] = {}): Floor {
  const cards = list.map((d) => d.card), rules: Rule[] = [], asks: Ask[] = [];
  const add = (l: Card[], at: number, text: string) => { if (l.length && at > 1) rules.push({ text, at, cards: l }); };
  const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
  const changers = cards.filter(isChanger), fast = changers.filter((c) => changerKind(c) === FAST_MANA);
  add(changers, changers.length > 6 ? 5 : changers.length > 3 ? 4 : 3, n(changers.length, 'Game Changer'));
  add(fast, fast.length > 3 ? 5 : 4, `${n(fast.length, 'Game Changer')} for fast mana`);
  const pairs = complete.filter(twoCard);
  if (pairs.length) asks.push({ id: 'loops', text: n(pairs.length, 'two-card combo'), at: 4, cards: [...new Set(pairs.flatMap((c) => c.cards))], question: 'Is a combo like this part of the plan?', meant: meant.loops });
  const turns = cards.filter((c) => has(db, c, 'power:extraturn'));
  if (turns.length > 1) asks.push({ id: 'turns', text: `${turns.length} cards that take extra turns`, at: 4, cards: turns, question: 'Do you mean to take several extra turns in a row?', meant: meant.turns });
  // The tag also covers planeswalkers whose last ability touches lands, which nobody builds a deck around.
  add(cards.filter((c) => has(db, c, 'power:landdenial') && !/Planeswalker/.test(c.type) && /\blands?\b/i.test(c.text)), 5, 'Mass land denial');
  rules.sort((a, b) => b.at - a.at);
  const bracket = Math.max(1, ...rules.map((r) => r.at), ...asks.filter((a) => a.meant).map((a) => a.at));
  return { bracket, most: Math.max(bracket, ...asks.filter((a) => a.meant !== false).map((a) => a.at)), rules, asks, changers, combos: pairs };
}

/** Lists the check relies on that came through empty, so it can say what it isn't seeing. */
const SIGNALS: Record<string, string> = { 'power:extraturn': 'extra turns', 'power:landdenial': 'mass land denial', 'power:overrun': 'finishers that pump a whole team', 'power:altwin': 'other ways to win' };
const blindTo = new WeakMap<CardDB, string[]>();
export function blindSpots(db: CardDB): string[] {
  let l = blindTo.get(db);
  if (!l) { const seen = new Set(db.cards.flatMap((c) => c.tags.map((t) => db.tags[t]))); blindTo.set(db, (l = Object.entries(SIGNALS).filter(([t]) => !seen.has(t)).map(([, name]) => name))); }
  return l;
}

// Practice games ----------------------------------------------------------------------------------------------

const WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, x: 3, 'that many': 2 };
const num = (s?: string) => (s ? WORDS[s] ?? (parseInt(s, 10) || 1) : 0);

interface Fact {
  card: Card; mv: number; need: number; land: boolean; /** A spell that can be played as a land when there's no other. */ back: boolean; slow: boolean; makes: number;
  /** Mana each turn, and once only. */
  mana: number; burst: number; sick: boolean; lands: number;
  draw: number; engine: boolean; tutor?: (c: Card) => boolean;
  power: number; haste: boolean; bodies: number; each: number; grows: number;
  /** What it adds each turn it stays: attackers, damage to everyone, and size. */
  more: number; drip: number; swell: number; overrun: boolean; turn: boolean; combat: boolean;
  spell: boolean; react: boolean;
  /** Does something that isn't understood. It helps a deck that can attack, but can't win by itself. */
  vague: number;
  /** Can deal damage: it attacks, makes things that do, or drains. */
  hurts: boolean;
  /** Has an ability that spare mana can go into. */
  sink: boolean;
}
const facts = new WeakMap<Card, Fact>();
function factOf(db: CardDB, c: Card): Fact {
  let f = facts.get(c);
  if (f) return f;
  const t = plain(c.faces && c.layout !== 'split' ? c.faces[0].text : c.text).replace(/\([^)]*\)/g, '');
  const front = frontType(c), creature = /\bCreature\b/.test(front), land = /\bLand\b/.test(front) || (c.layout === 'modal_dfc' && /\bLand\b/.test(c.type) && c.mv >= 4);
  const why = (id: string) => purpose(id)!.why(db, c) !== undefined;
  // "{T}: Add {C}{C}" is two, "add three mana" is three. A cost inside the ability makes it worth that much less.
  const add = /([^.\n]*)\badd (one|two|three|four|five|x|\w+) mana|([^.\n]*)\badd ((?:\{[^}]+\})+)/.exec(t);
  const amount = add ? Math.max(0, (add[2] ? num(add[2]) : (/ or /.test(t.slice(add.index, add.index + 60)) ? 1 : add[4].match(/\{/g)!.length)) - (/^\s*\{(\d)\}, /.exec(add[1] ?? add[3] ?? '')?.[1] ? 1 : 0)) : 0;
  const permanent = !/\b(Instant|Sorcery)\b/.test(front), once = /sacrifice (~|this|it|[^:]*: add)/.test(t.slice(0, (add?.index ?? 0) + (add?.[0].length ?? 0))) || (!!add && t.includes(plain(`sacrifice ${c.name}`)));
  const ramp = !land && why('ramp');
  const finds = ramp && /\bsearch your library for (up to )?(\w+)?[^.]*\b(land|plains|island|swamp|mountain|forest)/.exec(t);
  const draws = why('draw') ? /\bdraws? (a|an|two|three|four|five|six|seven|x|that many)\b[^.]*cards?/.exec(t) : null;
  const engine = !!draws && permanent && /\b(whenever|at the beginning of)\b[^.]*\bdraws?\b/.test(t);
  const makesTokens = why('tokens') ? /\bcreates? (a|an|one|two|three|four|five|x|that many|\d+)[^.]*?(\d+)\/\d+/.exec(t) : null;
  const each = /each opponent loses (\d+|x) life|deals (\d+|x) damage to each (opponent|player)/.exec(t);
  const anthem = /creatures you control get \+(\d+|x)\/\+/.exec(t), boost = /(equipped|enchanted) creature gets \+(\d+)\/\+/.exec(t);
  const need = manaSymbols(c.mana).reduce((m, s) => { const k = s.split('/').filter((x) => COLOR_BIT[x] && x !== 'C'); return k.length === 1 && !s.includes('/') ? m | COLOR_BIT[k[0]] : m; }, 0);
  const free = /without paying its mana cost|rather than pay this spell's mana cost/.test(t);
  const often = permanent && /\b(whenever|at the beginning of)\b|\{t\}[^:.\n]*:/.test(t);
  const counters = permanent && often && (has(db, c, 'makes:counters') || has(db, c, 'pays:counters'));
  f = {
    card: c, mv: free && !permanent ? Math.min(1, c.mv) : c.mv + (/\{X\}/.test(c.mana) ? 3 : 0), need, land, back: !land && landOnBack(c), slow: land && /enters (the battlefield )?tapped/.test(t) && !/unless|you may pay/.test(t), makes: c.produces & 31,
    mana: land ? Math.max(1, amount && !/sacrifice/.test(t) && !/ or /.test(t) ? Math.min(3, amount) : 1) : ramp && permanent && !once && !finds && add ? Math.min(4, Math.max(1, amount)) : 0,
    burst: !land && ((ramp && once) || (!permanent && add)) ? Math.max(1, amount) : why('tokens-treasure') ? 1 : 0, sick: creature, lands: finds ? (/(up to )?two/.test(finds[0]) ? 2 : 1) : 0,
    draw: draws && !engine ? Math.min(7, num(draws[1])) : 0, engine,
    tutor: why('tutor') ? (why('tutor-any') ? () => true : why('tutor-creature') ? (x) => /Creature/.test(x.type) : why('tutor-spell') ? (x) => /Instant|Sorcery/.test(x.type) : why('tutor-artifact') ? (x) => /Artifact|Enchantment/.test(x.type) : (x) => x.mv <= 3) : undefined,
    power: creature ? Math.max(0, statValue(c.power) ?? 0) || (/\*|x/i.test(c.power ?? '') ? 3 : 0) : boost ? Math.min(6, +boost[2]) : 0, vague: /Planeswalker/.test(front) ? 1 : 0, hurts: false,
    sink: permanent && !land && [...t.matchAll(/((?:\{[^}]+\})+)[^:.\n]*:([^.\n]*)/g)].some((m) => /\{(\d|x|[wubrg])/.test(m[1]) && !/^\s*add\b/.test(m[2])), haste: c.keywords.includes('Haste'),
    bodies: makesTokens ? Math.min(6, num(makesTokens[1])) * Math.max(1, Math.min(6, +makesTokens[2])) : 0, each: each ? num(each[1] ?? each[2]) * 3 : 0, grows: anthem ? Math.min(4, num(anthem[1])) : 0, more: 0, drip: 0, swell: counters ? 1.5 : 0,
    overrun: has(db, c, 'power:overrun'), turn: has(db, c, 'power:extraturn'), combat: /\badditional combat phase/.test(t), spell: !permanent,
    react: !permanent && (why('removal') || why('counter') || why('wipe') || why('protection')) && !draws,
  };
  if (often) {
    // An ability that makes "X" tokens usually grows with the board, so it counts for more.
    if (f.bodies) f.more = makesTokens && /^(x|that many)$/.test(makesTokens[1]) ? 4 : Math.min(2, f.bodies);
    if (each) f.drip = num(each[1] ?? each[2]) * 4;
  }
  // Nobody can read every card's text with rules like these, so anything not understood counts as an ordinary play for its cost.
  if (!land && !f.power && !f.bodies && !f.each && !f.draw && !f.engine && !f.mana && !f.burst && !f.lands && !f.tutor && !f.grows && !f.overrun && !f.react && !f.combat && !f.turn) f.vague = Math.max(f.vague, Math.min(5, f.mv * 0.6));
  f.hurts = (creature && (f.power > 0 || f.swell > 0)) || f.bodies > 0 || f.each > 0 || f.drip > 0;
  facts.set(c, f);
  return f;
}

export interface Plays {
  /** The turn the deck wins on when nobody stops it: the middle game, and the range half of all games fall in. A game with no win counts as the last turn. */
  turn: number; early: number; late: number;
  /** How many of the games it won by the last turn. */
  finished: number;
  /** How many of the games a combo ended. */
  comboShare: number;
  /** Mana to spend on turns 1 to 8, on average. */
  mana: number[];
  /** Opening hands kept without a mulligan, and games stuck on two mana or less on turn four. */
  keeps: number; stuck: number;
  /** Turn the commander usually comes down. */
  lead: number;
}
export const LAST_TURN = 16;

/** The same deck always gets the same games, so its score only changes when the deck does. */
function dice(seed: number) { let s = seed || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }

export function practice(db: CardDB, list: Resolved[], complete: Combo[], games = 300): Plays {
  const deck: Fact[] = [], lead: Fact[] = [];
  for (const d of list) for (let i = 0; i < d.qty; i++) (d.board === 'command' ? lead : deck).push(factOf(db, d.card));
  const combos = complete.filter((c) => !c.needs.length).slice(0, 60).map((c) => ({ cards: c.cards.map((x) => factOf(db, x)), wins: wins(c), mana: Math.min(c.mana, 12) }));
  const inCombo = new Set(combos.flatMap((c) => c.cards));
  const turns: number[] = [], mana = new Array(8).fill(0), leadTurns: number[] = [];
  let byCombo = 0, kept = 0, stuck = 0, finished = 0;
  // Seeded from the cards' own ids, so the same deck gets the same games after each weekly card update too.
  let seed = 17; for (const f of deck) seed = (seed * 31 + parseInt(f.card.oid.slice(0, 8), 16)) | 0;
  const rnd = dice(seed);
  for (let g = 0; g < games; g++) {
    let lib: Fact[] = [], hand: Fact[] = [];
    for (let tries = 0; tries < 3; tries++) {
      lib = [...deck];
      for (let i = lib.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [lib[i], lib[j]] = [lib[j], lib[i]]; }
      hand = lib.splice(0, 7);
      const lands = hand.filter((f) => f.land || f.back).length, cheap = hand.filter((f) => f.mana && !f.land && f.mv <= 2).length;
      if (lands >= 2 && lands <= 5 || (lands === 1 && cheap >= 2)) { if (!tries) kept++; break; }
    }
    const zone = [...lead], board = new Set<Fact>();
    let lands = 0, rocks = 0, sick = 0, burst = 0, colors = 0, engines = 0, damage = 0, power = 0, fresh = 0, bodies = 0, grows = 0, more = 0, drip = 0, swell = 0, idle = 0, sinks = 0, able = false, won = 0, combo = false, nextTurnWin = false;
    const draw = (k: number) => { for (let i = 0; i < k && lib.length; i++) hand.push(lib.shift()!); };
    const missing = () => { let best: Fact[] | undefined; for (const c of combos) { const m = c.cards.filter((f) => !board.has(f) && !hand.includes(f) && !zone.includes(f)); if (m.length && (!best || m.length < best.length)) best = m; } return best; };
    for (let t = 1; t <= LAST_TURN; t++) {
      if (nextTurnWin) { won = t; combo = true; break; }
      draw(1 + Math.min(3, engines));
      power += fresh; fresh = 0; rocks += sick; sick = 0; bodies += more; power += swell; damage += drip;
      let options = hand.filter((f) => f.land);
      if (!options.length && lands < 5) options = hand.filter((f) => f.back);
      let late = 0;
      if (options.length) {
        const pick = options.sort((a, b) => +!!(b.makes & ~colors) - +!!(a.makes & ~colors) || +a.slow - +b.slow || b.mana - a.mana)[0];
        hand.splice(hand.indexOf(pick), 1); lands += Math.max(1, pick.mana); colors |= pick.makes; if (pick.slow) late = pick.mana;
        // A land that finds another fixes colors too.
        if (!pick.makes && /search your library/i.test(pick.card.text)) colors |= lead.reduce((m, f) => m | f.card.identity, 0);
      }
      let have = lands - late + rocks + burst; burst = 0;
      if (t <= 8) mana[t - 1] += have;
      if (t === 4 && have <= 2) stuck++;
      let extra = 1, rush = 0, attackBonus = 0;
      const castable = (f: Fact) => f.mv <= have && (f.need & ~colors) === 0;
      for (let guard = 0; guard < 14; guard++) {
        // Win now if a combo is all here and can be paid for.
        for (const c of combos) {
          let cost = c.mana, ok = true;
          for (const f of c.cards) { if (board.has(f)) continue; if (!hand.includes(f) && !zone.includes(f) || f.need & ~colors) { ok = false; break; } cost += f.mv; }
          if (ok && cost <= have) { if (c.wins) { won = t; combo = true; } else nextTurnWin = true; break; }
        }
        if (won) break;
        let pick: Fact | undefined, best = 0;
        for (const f of [...hand, ...zone]) {
          if (f.land || !castable(f) || f.react || (f.spell && inCombo.has(f) && !f.tutor && !f.draw)) continue;
          const growth = f.mana || f.lands;
          let v = growth && t <= 6 ? 60 - f.mv * 4 + f.mana * 5 : f.engine ? 50 - f.mv : zone.includes(f) ? 48 : f.tutor ? (combos.length ? 46 : 20) : f.draw ? 30 + f.draw * 2 - f.mv : 10 + (f.power + f.vague + f.bodies) * 1.5 + f.each + f.grows * 3;
          if (f.burst && f.mv === 0) v = 70;
          if (f.overrun || f.combat) v = board.size >= 4 && able ? 65 : 1;
          if (v > best) { best = v; pick = f; }
        }
        if (!pick) break;
        const f = pick, from = zone.includes(f) ? zone : hand;
        from.splice(from.indexOf(f), 1); have -= f.mv;
        if (from === zone && f === lead[0]) leadTurns.push(t);
        if (!f.spell) board.add(f);
        if (f.mana) { if (f.sick) sick += f.mana; else { rocks += f.mana; have += f.mana; } colors |= f.makes; }
        if (f.burst) { if (f.mana) burst += f.burst; else have += f.burst; }
        if (f.lands) { lands += f.lands; colors |= lead.reduce((m, x) => m | x.card.identity, 0) || 31; }
        if (f.engine) engines++;
        draw(f.draw);
        if (f.tutor) { const want = missing()?.find((x) => f.tutor!(x.card)) ?? lib.filter((x) => !x.land && f.tutor!(x.card)).sort((a, b) => +b.engine - +a.engine || b.power - a.power)[0]; const at = want ? lib.indexOf(want) : -1; if (at >= 0) hand.push(...lib.splice(at, 1)); }
        able ||= f.hurts; idle += f.vague; if (f.sink) sinks++;
        if (f.haste) rush += f.power; else fresh += f.power;
        fresh += f.bodies; more += f.more; drip += f.drip; swell += f.swell;
        grows += f.grows; damage += f.each;
        if (f.overrun) attackBonus += 3;
        if (f.turn) extra++;
        if (f.combat) extra += 0.8;
      }
      if (won) break;
      // Spare mana only does something if there's an ability to put it into.
      power += rush + (sinks ? Math.min(2, have * 0.15) : 0);
      const attackers = Math.min(20, board.size * 0.5 + bodies);
      // Nothing is dealt until something that can deal it is out.
      if (able) damage += extra * (power + idle + bodies + attackers * (grows + attackBonus));
      if (damage >= 120) { won = t; break; }
    }
    if (combo) byCombo++;
    if (won) finished++;
    turns.push(won || LAST_TURN);
  }
  turns.sort((a, b) => a - b); leadTurns.sort((a, b) => a - b);
  // Whole turns are coarse, so the middle is averaged over the games around it.
  const mid = turns.slice(Math.floor(games * 0.35), Math.ceil(games * 0.65));
  return {
    turn: mid.reduce((a, b) => a + b, 0) / mid.length, early: turns[Math.floor(games * 0.25)], late: turns[Math.floor(games * 0.75)], comboShare: byCombo / games, finished: finished / games,
    mana: mana.map((m) => m / games), keeps: kept / games, stuck: stuck / games, lead: leadTurns[Math.floor(leadTurns.length / 2)] ?? 0,
  };
}

export interface Part { id: 'speed' | 'steady' | 'answers' | 'cards'; name: string; /** 0 to 10, for the bar. */ level: number; text: string; cards: Card[] }
export interface Power {
  /** 1 to 10, in halves. */
  score: number; plays: Plays; parts: Part[]; floor: Floor;
  /** The bracket it plays like, whatever the rules allow. */
  like: number;
  /** Cards that win in a way the practice games can't play out. */
  otherWins: Card[];
  /** Whether the list of known combos was there to check. Without it, finding none means nothing. */
  checked: boolean;
  combos: Combo[]; almost: { combo: Combo; missing: Card }[]; answers: number;
}
/** Measured over Wizards' 206 preconstructed Commander decks, so there's something familiar to compare with. */
export const TYPICAL = { turn: 10, answers: 12.6, mana4: 4.5, low: 4, high: 6 };

/** Score for the turn a deck wins on when nobody stops it. */
const PACE: [turn: number, score: number][] = [[3, 9.6], [4, 9], [5, 8.4], [6, 7.8], [7, 7.1], [8, 6.4], [9, 5.8], [10, 5.2], [11.4, 4.4], [13, 3.2], [16, 2]];
export function paceScore(turn: number): number {
  if (turn <= PACE[0][0]) return PACE[0][1];
  for (let i = 1; i < PACE.length; i++) { const [a, x] = PACE[i - 1], [b, y] = PACE[i]; if (turn <= b) return x + ((turn - a) / (b - a)) * (y - x); }
  return PACE[PACE.length - 1][1];
}
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
/** How useful an answer is at holding off a fast deck. */
const answerWeight = (f: Fact) => (f.mv <= 1 ? 1.4 : f.mv === 2 ? 1.15 : f.mv === 3 ? 0.9 : 0.6);
const oneDecimal = (n: number) => (Math.round(n * 10) / 10).toString();

export function powerOf(db: CardDB, deck: Pick<Deck, 'cards' | 'format' | 'meant'>, spellbook?: ComboDB): Power {
  const list = resolve(db, deck).filter((d) => d.board === 'main' || d.board === 'command');
  const lead = new Set(list.filter((d) => d.board === 'command').map((d) => d.card.oid));
  const { complete, almost } = spellbook?.find(new Set(list.map((d) => d.card.oid)), lead) ?? { complete: [], almost: [] };
  const floor = bracketFloor(db, list, complete, deck.meant), plays = practice(db, list, complete);
  const is = (id: string) => list.filter((d) => purpose(id)!.why(db, d.card) !== undefined);
  const answer = list.filter((d) => !/\bLand\b/.test(frontType(d.card)) && (purpose('interaction')!.why(db, d.card) ?? purpose('protection')!.why(db, d.card)) !== undefined);
  const answers = answer.reduce((n, d) => n + d.qty * answerWeight(factOf(db, d.card)), 0);
  const finders = [...is('tutor'), ...is('draw').filter((d) => purpose('tutor')!.why(db, d.card) === undefined)], found = finders.reduce((n, d) => n + d.qty, 0);
  const cheapFirst = (l: Resolved[]) => l.map((d) => d.card).sort((a, b) => a.mv - b.mv || (a.rank ?? 1e9) - (b.rank ?? 1e9));
  const speed = paceScore(plays.turn);
  const held = clamp((answers - TYPICAL.answers) / 12, -0.6, 0.8);
  const steady = clamp((found - 14) / 25, -0.3, 0.4) + clamp((0.83 - plays.keeps) * -2, -0.2, 0.1) - clamp(plays.stuck * 2, 0, 0.3);
  const strong = Math.min(1.2, floor.changers.length * 0.06);
  const score = clamp(Math.round((speed + held + steady + strong) * 2) / 2, 1, 10);
  const like = score <= 3 ? 1 : score <= 5.5 ? 2 : score <= 7 ? 3 : score <= 8.5 ? 4 : 5;
  const otherWins = list.map((d) => d.card).filter((c) => has(db, c, 'power:altwin') && !complete.some((x) => wins(x) && x.cards.includes(c)));
  const pct = (p: number) => `${Math.round(p * 100)}%`;
  const parts: Part[] = [
    { id: 'speed', name: 'Speed', level: speed, text: `${plays.finished >= 0.5 ? `Left alone, it wins around turn ${Math.round(plays.turn)}. ${plays.early === plays.late || plays.finished < 0.75 ? '' : `Half of the practice games ended between turns ${plays.early} and ${plays.late}. `}${plays.finished < 0.995 ? `${pct(plays.finished)} of them ended by turn ${LAST_TURN}. ` : ''}`
      : `No win by turn ${LAST_TURN} in ${plays.finished ? `${pct(1 - plays.finished)} of the` : 'any of the'} practice games. ${otherWins.length ? '' : 'They found little or nothing here that deals damage. '}`}${plays.comboShare >= 0.1 ? `A combo finished ${pct(plays.comboShare)} of them. ` : ''}It has about ${oneDecimal(plays.mana[3])} mana on turn 4.`, cards: cheapFirst(is('ramp')) },
    { id: 'answers', name: 'Answers', level: clamp(answers / 2.4, 0, 10), text: `${answer.reduce((n, d) => n + d.qty, 0)} cards that stop other players or protect its own plan, counting cheap ones for more.`, cards: cheapFirst(answer) },
    { id: 'steady', name: 'Consistency', level: clamp(5 + steady * 8, 0, 10), text: `It keeps its first hand ${pct(plays.keeps)} of the time, and is stuck on two mana on turn 4 in ${pct(plays.stuck)} of games. ${found} cards draw or find others.`, cards: cheapFirst(finders) },
    { id: 'cards', name: 'Strongest cards', level: clamp(floor.changers.length * 1.1, 0, 10), text: floor.changers.length ? `${floor.changers.length} of Wizards’ Game Changers.` : 'None of Wizards’ Game Changers.', cards: floor.changers },
  ];
  return { score, plays, parts, floor, like, otherWins, checked: !!spellbook, combos: complete, almost, answers };
}
