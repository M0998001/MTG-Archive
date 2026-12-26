// The fourth and last layer of card wording: turns of phrase that only a couple of dozen cards share.
import type { Card } from '../core/cards.ts';
import { amountOf, clause, conditionOf, costOf, effectsOf, eventOf, filterOf, keysOf, num, onOf, read, triggerOf, type Amount, type Condition, type Ctx, type Effect, type Filter, type Head, type Script, type Static, type Who } from './reader.ts';

export type Idiom =
  /** Cast an instant or sorcery from a graveyard, which is then exiled. */ | { do: 'ransack'; who: Who | 'any'; filter: Filter; free: boolean }
  /** Take cards out of an opponent's library, or every copy of a card from everywhere. */ | { do: 'extract'; who: Who; n: Amount; filter: Filter; like?: 'that' | 'grave' | 'name'; draws?: boolean }
  /** The top card, or the better of two, as a face-down 2/2. */ | { do: 'manifest'; n: Amount; dread?: boolean; who: Who }
  /** Instead of dealing combat damage, if that's better. */ | { do: 'idle'; then: Effect[] }
  /** Several flips, or flips until one is lost. */ | { do: 'coins'; n: number | 'until'; each: Effect[] }
  /** In exile with time counters on it, and cast when they're gone. */ | { do: 'delay'; n: number }
  /** The graveyard is searched along with the library. */ | { do: 'wide'; filter: Filter; then: Effect[] }
  /** This land becomes a copy of the best one there is. */ | { do: 'mirrorLand'; tapped?: boolean }
  /** Which side of a Siege it is. */ | { do: 'path' }
  /** The top cards go into exile, playable this turn, and what happens depends on what they are. */ | { do: 'embers'; n: number; land?: Effect[]; spell?: Effect[]; /** If it isn't going to be cast. */ miss?: Effect[] }
  /** Cards nobody wants are traded for the top of the library, and go back on top. */ | { do: 'rack' }
  /** Every player gets back the creatures of one type. */ | { do: 'bidding' }
  /** Lands from hand, a card for each. */ | { do: 'cultivate' }
  /** Every counter there is, twice over. */ | { do: 'skate' }
  /** Damage split up between targets. */ | { do: 'spread'; n: Amount; filter?: Filter; /** Players too. */ face: boolean; most: number }
  /** Only about what one opponent has: whoever it hurts most. */ | { do: 'focus'; then: Effect[] }
  /** Cards from hand traded for new ones. */ | { do: 'reroll'; n: number; plus: number }
  /** Every opponent's dead creatures as well. */ | { do: 'exhume' }
  /** A die, and what each result does. X is the result. */ | { do: 'die'; sides: number; dice: number; table?: { lo: number; hi: number; e: Effect[] }[]; then?: Effect[] };

const cap = (s: string) => s[0].toUpperCase() + s.slice(1), low = (s: string) => s[0].toLowerCase() + s.slice(1);
const card: Filter = { types: ['card'] };

/** Wording that says the same thing as something shorter. */
export function plainer(text: string, c: Card): string {
  let s = text;
  s = s.replace(/from colorless or from the color of your choice/g, 'from the color of your choice');
  s = s.replace(/\bChoose a color\. (.+? gains?) (protection) from the chosen color/g, '$1 $2 from the color of your choice').replace(/\bChoose a color\. ([^.]*?creatures?[^.]*?) gain protection/g, '$1 gain protection');
  s = s.replace(/Choose a color\. Add (?:one|\{C\}) mana of that color for each (.+?)\./g, 'Add X mana of any one color, where X is the number of $1.').replace(/Choose a color\. Add an amount of mana of that color equal to (.+?)\./g, 'Add X mana of any one color, where X is $1.');
  // Whatever can be revealed is.
  s = s.replace(/\b([Rr])eveal any number of (.+? cards?) (?:in|from) your hand[.,] ?(.*)$/gm, (all, _r: string, what: string, rest: string) => (/revealed this way/.test(rest) ? cap(rest.replace(/(?:the number of )?cards? (?:revealed|you revealed) this way/g, `the number of ${what.replace(/ card$/, ' cards')} in your hand`)) : all));
  s = s.replace(/[Yy]ou may play (it|that card|them|those cards) until your next end step\./g, 'Until the end of your next turn, you may play $1.');
  s = s.replace(/creatures? target player controls gets? ([+])/gi, (m, p: string) => (m[0] === 'C' ? 'C' : 'c') + `reatures you control get ${p}`).replace(/(-1\/-1 counter on|goad|\d damage to) each creature target player controls\./gi, '$1 each creature target opponent controls.').replace(/each creature target player controls\./g, 'each creature you control.');
  s = s.replace(/creatures? target player controls get (-)/gi, (m, p: string) => (m[0] === 'C' ? 'C' : 'c') + `reatures target opponent controls get ${p}`);
  s = s.replace(/ creature card or Ugin planeswalker card/g, ' creature card');
  s = s.replace(/^When enchanted (creature|permanent) dies(?: or is put into exile)?, return that card to the battlefield under your control\.$/gm, 'When enchanted creature dies, return that card to the battlefield under your control.');
  s = s.replace(/When you play another land/g, 'Whenever another land you control enters');
  s = s.replace(/If you search your library this way, shuffle\./g, 'IFSEARCHED.');
  s = s.replace(/^As long as ~ (.+?), it (gets|has|can)\b/gm, 'As long as ~ $1, ~ $2').replace(/, if ~ is in your graveyard, (.*?)return (?:it|~) to /g, ', $1return ~ from your graveyard to ');
  // Artifacts and creatures could help pay. The pilots use mana.
  s = s.replace(/\bWaterbend (?=\{)/g, '');
  s = s.replace(/^(When(?:ever)?) (an? [^,~]+? you control|another [^,~]+? you control) dies, if it had (?:a \+1\/\+1 counter|one or more \+1\/\+1 counters|counters|one or more counters) on it, /gm, '$1 $2 with a +1/+1 counter on it dies, ');
  s = s.replace(/^~ can't block and can't be blocked\.$/gm, "~ can't block.\n~ can't be blocked.");
  s = s.replace(/^((?:[A-Z][\w' -]* — )?As long as .+?, ~ (?:gets [+-]\d+\/[+-]\d+|has [^,"]+?)) and can't (block|be blocked)\.$/gm, (_all, a: string, b: string) => `${a}.\n${a.replace(/^(?:[A-Z][\w' -]* — )?(As long as .+?), ~ (?:gets|has) .+$/, '$1')}, ~ can't ${b}.`);
  s = s.replace(/([Tt])his emblem deals/g, (_m, t: string) => (t === 'T' ? '~ deals' : '~ deals')).replace(/If you put an? (\w+) onto the battlefield this way, /g, "If it's a $1, ").replace(/If another (\w+) was returned this way, /g, "If it's a $1, ");
  s = s.replace(/^Whenever one or more land cards are put into your graveyard from your library, put them onto the battlefield tapped\.$/gm, 'Whenever a land card is put into your graveyard from your library, return that card to the battlefield tapped under your control.');
  s = s.replace(/\b([Cc]reate) ([A-Z][\w' -]*(?:, [\w' -]+?)?), (an? legendary )/g, '$1 $3');
  s = s.replace(/^When you cast ~, you gain half X life/gm, 'When you cast ~, You gain half X life').replace(/\bnonland permanent that's not historic\b/g, 'nonland nonhistoric permanent').replace(/\bUntil end of turn, double (target .+?)'s power and it gains (.+?)\./g, "Double $1's power until end of turn. It gains $2 until end of turn.");
  s = s.replace(/^~'s power is equal to (.+?) and its toughness is equal to that number plus 1\.$/gm, "~'s power is equal to $1.\n~'s toughness is equal to 1 plus $1.");
  s = s.replace(/([Tt])hat player chooses up to (\w+) creatures they control, then sacrifices the rest/g, (_m, t: string, n: string) => `${t === 'T' ? 'C' : 'c'}hooses up to ${n} creatures they control, then sacrifices the rest`);
  s = s.replace(/^Ward—(\{\d\})\.?$/gm, 'Ward $1');
  s = s.replace(/^((?:Other )?[A-Za-z' ]+? you control) have ([a-z, ]+?),? and ("[^"\n]+")$/gm, '$1 have $2.\n$1 have $3');
  s = s.replace(/^Whenever a creature an opponent controls attacks, if you're the defending player, /gm, 'Whenever a creature attacks you, ').replace(/ unless that (?:creature's controller|player) pays \{\d\}\.$/gm, (m2: string, at: number) => (/counter (?:it|that spell)$/.test(s.slice(0, at)) ? m2 : '.'));
  s = s.replace(/^Whenever (a (?:nontoken )?(?:creature|[A-Z]\w+)(?: you control)? enters), if (?:you didn't cast it from your hand|it wasn't cast from your hand), /gm, 'Whenever $1, UNCAST ');
  s = s.replace(/^(.*), except it has (haste|flying|trample) and "At the beginning of the end step, (sacrifice|exile) ~\."$/gm, '$1. That token gains $2. Sacrifice it at the beginning of the next end step.').replace(/, except it has haste and "At the beginning of (?:the|your) end step, (?:sacrifice|exile) ~\."/g, '. That token gains haste. Sacrifice it at the beginning of the next end step.');
  s = s.replace(/^(.*?)[Tt]arget player searches their library for a card, then shuffles and puts that card on top\./gm, (_m, x: string) => `${x}${/[:—.] $|^$/.test(x) ? 'S' : 's'}earch your library for a card, then shuffle and put that card on top.`);
  // The back of a card that comes home as its front.
  if (/front face up/.test(c.text ?? '')) s = s.replace(/\bExile ~, then return it to the battlefield(?: under (?:its owner's|your) control)?\./g, 'HOMEWARD.');
  s = s.replace(/\bthey get that many poison counters/g, 'that player gets that many poison counters').replace(/^If ~ would be put into a graveyard from anywhere, exile it instead\.$/gm, 'If ~ would die, exile it instead.');
  s = s.replace(/^When ~ dies, return it to the battlefield tapped\.$/gm, 'When ~ dies, return it to the battlefield tapped under its owner\'s control.');
  // A die and its results are one ability.
  s = s.replace(/(rolls? (?:a|two) (?:d\d+|\w+-sided (?:die|dice))(?: and ignore the lower roll)?\.)((?:\n\d+(?:[—–-]\d+|\+)? \| .+)+)/gi, (_m, a: string, b: string) => a + b.replace(/\n(\d+)(?:[—–-](\d+)|(\+))? \| (.+)/g, ' ⟦$1:$2$3:$4⟧'));
  // The last counter coming off is part of taking it off.
  const off = /^(\{\d\}): Remove an? (\w+) counter from ~\.$/m.exec(s), when = off && new RegExp(`^When ~ has no ${off[2]} counters on it, sacrifice it\\. If you do, (.+)$`, 'm').exec(s);
  if (off && when) s = s.replace(`\n${when[0]}`, '').replace(off[0], `${off[1]}: Chip ${off[2]}. ${cap(when[1])}`);
  if (/^Suspend \d+—/m.test(s)) s = s.replace(/^Suspend (\d+)—((?:\{[^}]+\})+)$/m, c.mana ? 'Suspender $1 $2' : 'Suspends $1 $2');
  return s;
}

export function events4(e: string): Head[] | undefined {
  let m;
  if (e === '~ enters or is turned face up' || e === '~ enters during the declare attackers step') return eventOf('~ enters');
  if ((m = /^(a|one or more) creatures? you control with a counter on (?:it|them) (.+)$/.exec(e))) return eventOf(`${m[1]} ${m[1] === 'a' ? 'creature' : 'creatures'} you control with a +1/+1 counter on ${m[1] === 'a' ? 'it' : 'them'} ${m[2]}`);
  if ((m = /^a modified creature you control (attacks|deals combat damage to a player|dies)$/.exec(e))) { const h = eventOf(`a creature you control ${m[1]}`); return h?.map((t) => (t.filter ? { ...t, filter: { ...t.filter, dressed: 'any', countered: undefined } } : t)); }
  if (e === 'you win a coin flip' || e === 'a player wins a coin flip') return [{ on: 'flipped', who: e[0] === 'y' ? 'you' : 'any', self: false }];
  if ((m = /^(.+?) enters or dies$/.exec(e))) { const a = eventOf(`${m[1]} enters`), b = eventOf(`${m[1]} dies`); return a && b && [...a, ...b]; }
  if ((m = /^(.+?) enters(?: the battlefield)? or (attacks|deals combat damage to a player)$/.exec(e))) { const a = eventOf(`${m[1]} enters`), b = eventOf(`${m[1]} ${m[2]}`); return a && b && [...a, ...b]; }
  return;
}
export function amounts4(s: string, times: number): Amount | undefined {
  let m = /^(?:the number of )?(.+?) cards? in your hand$/.exec(s);
  if (m) { const f = filterOf(m[1]); return f && { of: 'held', filter: f, times }; }
  if ((m = /^(?:the number of )?(?:(.+?) )?cards? in (all graveyards|your opponents' graveyards|each opponent's graveyard|opponents' graveyards)$/.exec(s))) { const f = m[1] ? filterOf(m[1]) : card; if (f) return { of: 'graves', filter: f, ...(m[2] === 'all graveyards' ? {} : { foes: true }), times }; }
  if ((m = /^(?:the number of )?card types among cards in (all graveyards|your opponents' graveyards|your graveyard)$/.exec(s))) return { of: 'sorts', who: m[1] === 'all graveyards' ? 'all' : m[1] === 'your graveyard' ? 'you' : 'opps', times };
  if ((m = /^opponents? who (lost life this turn|was dealt damage this turn|has more cards in hand than you|controls fewer creatures than you)$/.exec(s))) return { of: 'foes', how: /lost|dealt/.test(m[1]) ? 'lost' : /more/.test(m[1]) ? 'richer' : 'fewer', times };
  if ((m = /^total (?:mana value|power|toughness) of .+$/.exec(s))) return amountOf(`the ${s}`);
  if ((m = /^(?:1 plus|one plus) (.+)$/.exec(s))) { const a = amountOf(m[1]); return a !== undefined && typeof a !== 'number' && a.plus === undefined ? { ...a, plus: 1 } : undefined; }
  return;
}
export function conds4(s: string): Condition | undefined {
  let m; const not = (of: Condition): Condition => ({ is: 'not', of });
  switch (s) {
    case 'your library has no cards in it': return { is: 'empty' };
    case 'there are twenty or more counters on it': return { is: 'grown', min: 20 };
    case 'you have a full party': return { is: 'party', min: 4 };
    case "you've completed a dungeon": return { is: 'delved' };
    case 'an opponent has no cards in hand': return { is: 'theirHand', min: 0 };
    case 'it entered this turn': case '~ entered this turn': return { is: 'newcomer' };
    case "~ didn't attack this turn": return not({ is: 'charged' });
    case "you didn't cast a spell this turn": return not({ is: 'spellcast' });
    case 'you control a creature with a counter on it': return { is: 'control', filter: { types: ['creature'], countered: true }, min: 1 };
    case 'you had another creature enter the battlefield under your control this turn': return { is: 'arrived', filter: { types: ['creature'], other: true }, min: 1 };
    case 'a planeswalker entered the battlefield under your control this turn': return { is: 'arrived', filter: { types: ['planeswalker'] }, min: 1 };
  }
  if ((m = /^you control an? ([A-Z]\w+) planeswalker$/.exec(s))) return { is: 'control', filter: { types: ['planeswalker'], subs: [m[1]] }, min: 1 };
  if ((m = /^there are (\w+) or more (?:different )?mana values among cards in your graveyard$/.exec(s)) && num(m[1]) > 0) return { is: 'manaValues', min: num(m[1]) };
  if ((m = /^you have fewer than (\w+) cards in hand$/.exec(s)) && num(m[1]) > 0) return { is: 'handMost', min: num(m[1]) - 1 };
  if ((m = /^~ has an? \+1\/\+1 counter on it$/.exec(s))) return { is: 'grown', min: 1 };
  return;
}

const CAST = /^[Yy]ou may cast (?:up to one )?(?:target |an? )(.+?)(?: cards?| spells?)( with mana value .+?)? from (your|a|an opponent's|that player's|defending player's) graveyard( this turn)?( without paying its mana cost)?(?:,? and mana of any type can be spent to cast that spell)?( with mana value .+?)?( without paying its mana cost)?\.(?: If (?:that spell|a spell cast this way|an instant or sorcery spell cast this way|a spell cast from your graveyard this way) would be put into (?:your|a) graveyard, exile it instead\.)?( .+)?$/s;
export function effects4(raw: string, ctx: Ctx): Effect[] | undefined {
  const s = raw && cap(raw); let m; const then = (rest: string | undefined, e: Effect[]) => { if (!rest?.trim()) return e; const more = effectsOf(cap(rest.trim()), ctx); return more && [...e, ...more]; };
  if ((m = CAST.exec(s)) && (/instant|sorcery/.test(m[1]) || (m[3] !== 'your' && /^(?:nonland permanent|permanent|artifact|creature|enchantment|artifact or creature)$/.test(m[1])))) {
    const mv = m[2] ?? m[6] ?? '', k = / with mana value (\d+) or less/.exec(mv), f = filterOf(m[1].replace(/, or /, ' or ').replace(/, /g, ' or ')); if (!f || (mv && !k && !/ (?:X or less|X|less than or equal to ~'s power)$/.test(mv))) return;
    const most: Partial<Filter> = !mv ? {} : k ? { maxMv: +k[1] } : / X$/.test(mv) ? { maxX: true, exact: true } : / X or less/.test(mv) ? { maxX: true } : { maxX: { of: 'selfPower', times: 1 } };
    return then(m[8], [{ do: 'ransack', who: ({ your: 'you', a: 'any', "an opponent's": 'opp' } as Record<string, Who | 'any'>)[m[3]] ?? 'that', filter: { ...f, ...most }, free: !!(m[5] ?? m[7]) }]);
  }
  if ((m = /^(.+?\.) (?:Then y|Y)(ou may cast .+? from .+? graveyard.*)$/s.exec(s)) || (m = /^(.+?), then y(ou may cast .+? from .+? graveyard.*)$/s.exec(s))) { const a = effectsOf(m[1].replace(/([^.])$/, '$1.'), ctx), b = effects4(`Y${m[2]}`, ctx); return a && b && [...a, ...b]; }
  if ((m = /^You may cast target (instant or sorcery) card from an opponent's graveyard without paying its mana cost\. If that spell would be put into their graveyard, exile it instead\.$/.exec(s))) return [{ do: 'ransack', who: 'opp', filter: { types: ['instant', 'sorcery'] }, free: true }];
  if ((m = /^[Ee]xile target (.+?) card from an opponent's graveyard\. You may cast it this turn, and mana of any type can be spent to cast that spell\. If that spell would be put into a graveyard, exile it instead\.$/.exec(s))) { const f = filterOf(m[1]); return f && [{ do: 'ransack', who: 'opp', filter: f, free: false }]; }
  if ((m = /^You may cast an? (.+?) spell from your graveyard this turn\.$/.exec(s))) { const f = filterOf(m[1]); return f && [{ do: 'salvage', filter: f }]; }
  if ((m = /^Return (target .+? card) from your graveyard to your hand\. (?:Threshold — )?Return that card from your graveyard to the battlefield instead if (.+?)\.$/s.exec(s))) { const a = effectsOf(`Return ${m[1]} from your graveyard to the battlefield.`, ctx), b = effectsOf(`Return ${m[1]} from your graveyard to your hand.`, ctx), k = conditionOf(m[2].replace(/^there are (\w+) or more cards in your graveyard$/, 'there are $1 or more cards in your graveyard')); return a && b && k && [{ do: 'if', cond: k, then: a, or: b }]; }
  if (/^Each player chooses a creature type\. Each player returns all creature cards of a type chosen this way from their graveyard to the battlefield\.$/.test(s)) return [{ do: 'bidding' }];
  if (/^Exile any number of cards from your hand face down\. Put that many cards from the top of your library into your hand\. Then look at the exiled cards and put them on top of your library in any order\.$/.test(s)) return [{ do: 'rack' }];
  if (/^You may put a land card from your hand onto the battlefield tapped\. If you do, draw a card and repeat this process\.$/.test(s)) return [{ do: 'cultivate' }];
  if (/^Double the number of each kind of counter on any number of target permanents\.$/.test(s)) return [{ do: 'skate' }];
  if ((m = /^Exile the top card of your library\. You may cast that card\. If you don't, (.+)$/s.exec(s))) { const e = effectsOf(cap(m[1]), ctx); return e && [{ do: 'embers', n: 1, miss: e }]; }
  if ((m = /^Exile the top (two|three) cards of your library\. You may play them this turn\. If you exiled a land card this way, (.+?)\. If you exiled a nonland card this way, (.+?)\.$/s.exec(s))) { const a = effectsOf(`${cap(m[2])}.`, ctx), b = effectsOf(`${cap(m[3])}.`, ctx); return a && b && [{ do: 'embers', n: num(m[1]), land: a, spell: b }]; }
  if ((m = /^(Target opponent|Target player|That player|Defending player) reveals their hand(?:\.| and) [Yy]ou (?:may )?choose an? (.+?)(?: card)? from it(?: with mana value (\d+) or (less|greater))?(\. (?:That player|They) (?:discards?|exiles?) that card| and exile that card|\. Exile that card|\. If you do, (?:that player|they) (?:discards?|exiles?) (?:that card|it))\.( .+)?$/s.exec(s))) {
    const f = m[2] === 'card' ? card : filterOf(m[2].replace('noncreature, nonland', 'noncreature nonland')); return f && then(m[6], [{ do: 'duress', filter: { ...f, ...(m[4] ? (m[4] === 'less' ? { maxMv: +m[3] } : { minMv: +m[3] }) : {}) }, who: /^Target/.test(m[1]) ? 'opp' : 'that', ...(/xile/.test(m[5]) ? { away: true } : {}) }]);
  }
  if ((m = /^(?:~|It) deals (\d+|X|that much|twice X) damage divided as you choose among (any number of|up to two|up to three|one or two|one, two, or three|two) (other )?(target creatures and\/or planeswalkers|target creatures|targets|target attacking or blocking creatures|target attacking creatures|target creatures and\/or players)( your opponents control| an opponent controls)?(?:, where X is (.+?))?\.( .+)?$/s.exec(s)) && !/(?:divided|instead)/.test(m[7] ?? '')) {
    const n: Amount | undefined = m[6] ? amountOf(m[6]) : m[1] === 'X' ? { of: 'x', times: 1 } : m[1] === 'twice X' ? { of: 'x', times: 2 } : m[1] === 'that much' ? { of: 'that', times: 1 } : +m[1]; const most = m[2] === 'any number of' ? 99 : /three/.test(m[2]) ? 3 : 2; if (n === undefined) return;
    return then(m[7], [{ do: 'spread', n, face: /^targets$|players/.test(m[4]), most, ...(/attacking/.test(m[4]) ? { filter: { types: ['creature'], ...(/blocking/.test(m[4]) ? { fighting: true } : { attacking: true }) } } : {}) }]);
  }
  if ((m = /^(?:You may d|D)iscard (up to (?:two|three|four)|any number of|up to an?) cards?(?:, then|\. If you do,) draw that many cards( plus one)?\.( .+)?$/s.exec(s))) return then(m[3], [{ do: 'reroll', n: /any/.test(m[1]) ? 99 : num(m[1].replace('up to ', '')), plus: m[2] ? 1 : 0 }]);
  if ((m = /^Exile the top (X|\w+) cards of your library(?:, where X is (.+?))?\. (?:(Until the end of your next turn), )?(?:you may|You may) play (?:them|those cards)( this turn)?\.( .+)?$/s.exec(s)) && (m[3] || m[4]) && !/(?:cast from|remain|those|them)/.test(m[5] ?? '')) { const n: Amount | undefined = m[2] ? amountOf(m[2]) : m[1] === 'X' ? { of: 'x', times: 1 } : num(m[1]); return n !== undefined && !(typeof n === 'number' && n < 1) ? then(m[5], [{ do: 'rob', n, who: 'you', until: m[3] ? 'next' : 'turn' }]) : undefined; }
  if ((m = /^(.*?)(?:, then r|R|r)oll (a|two) (?:d(\d+)|(\w+)-sided (?:die|dice))( and ignore the lower roll)?\.((?: ⟦[^⟧]+⟧)+)$/s.exec(s))) {
    const a = m[1].trim() ? effectsOf(`${m[1].trim()}.`, ctx) : [], sides = m[3] ? +m[3] : num(m[4]), table = [...m[6].matchAll(/⟦(\d+):(\d+|\+|):([^⟧]+)⟧/g)].map((k) => ({ lo: +k[1], hi: k[2] === '+' ? 999 : +(k[2] || k[1]), e: effectsOf(k[3], ctx) }));
    return a && sides > 1 && table.length && table.every((k) => k.e) && (m[2] === 'a' || m[5]) ? [...a, { do: 'die', sides, dice: m[2] === 'a' ? 1 : 2, table: table as { lo: number; hi: number; e: Effect[] }[] }] : undefined;
  }
  if ((m = /^Roll a (?:d(\d+)|(\w+)-sided die)\. (?:When you do, )?(.+)$/s.exec(s)) && /the result/.test(m[3])) {
    const t = cap(m[3].replace(/^You (?=create|gain|draw|mill|scry)/i, '').replace(/,? where X is the result/g, '').replace(/create a number of (.+? tokens(?: with [^.]+?)?) equal to the result/g, 'create X $1').replace(/a number of \+1\/\+1 counters equal to the result/g, 'X +1/+1 counters').replace(/(cards|life|damage)(.*?) equal to the result/g, '$1$2 equal to X')), sides = m[1] ? +m[1] : num(m[2]); if (/the result|\bequal to X\b/.test(t) || !/\bX\b/.test(t)) return;
    const e = effectsOf(t, ctx); return e && sides > 1 ? [{ do: 'die', sides, dice: 1, then: e }] : undefined;
  }
  if ((m = /^(?:Create (.+?), then l|L)ook at the top card of (that player's|target opponent's|defending player's) library(?:, then|,? and) exile it face down\. (?:For as long as (?:that card|it) remains exiled, you may|You may) (play|cast) (?:that card|it)(?: for as long as it remains exiled)?(?:,? and (?:mana of any type can be spent to cast (?:it|that spell)|you may spend mana as though it were mana of any (?:color|type) to cast (?:it|that spell)))?\.( .+)?$/s.exec(s))) { const a = m[1] ? effectsOf(`Create ${m[1]}.`, ctx) : []; return a && then(m[4], [...a, { do: 'rob', n: 1, who: /^target/.test(m[2]) ? 'opp' : 'that', until: 'ever', ...(m[3] === 'cast' ? { spells: true } : {}) }]); }
  if ((m = /^Create (two|three|four|five) tokens that are copies of (another target creature you control|target creature you control)\. They gain haste\. (?:Sacrifice|Exile) them at the beginning of the next end step\.$/.exec(s))) { const e = effectsOf(`Create a token that's a copy of ${m[2]}. It gains haste. Sacrifice it at the beginning of the next end step.`, ctx); return e?.map((x) => (x.do === 'copy' ? { ...x, n: num(m![1]) } : x)); }
  if ((m = /^(.+?\.)? ?HOMEWARD\.$/s.exec(s))) { const e = m[1] ? effectsOf(m[1], ctx) : []; return e && [...e, { do: 'flip', again: true }]; }
  if (/^Put all creature cards from all graveyards onto the battlefield under your control\.$/.test(s)) return [{ do: 'quest', by: 'grave', rest: 'bottom', take: [{ filter: { types: ['creature'] }, n: 99, to: 'field' }] }, { do: 'exhume' }];
  // One card, by name.
  if ((m = /^(?:You may )?[Ss]earch your (library|.+?\b(?:library|graveyard)) for a card named ([^,]+(?:, [^,]+?)??)(?:, reveal it,)? and put it (into your hand|onto the battlefield)( tapped)?\. IFSEARCHED\.$/.exec(s))) { const f: Filter = { types: ['card'], subs: [m[2]] }, e: Effect[] = [{ do: 'search', filter: f, n: 1, to: /hand/.test(m[3]) ? 'hand' : 'field', tapped: !!m[4] }]; return m[1] === 'library' ? e : [{ do: 'wide', filter: f, then: e }]; }
  // Both the library and the graveyard.
  if ((m = /^((?:You may )?[Ss]earch your )(?:library and\/or graveyard|graveyard and\/or library|graveyard, hand, and\/or library|library, graveyard, and\/or outside the game) (for .+?)\. IFSEARCHED\.( .+)?$/s.exec(s))) {
    const body = `${m[1].replace(/^You may s/, 'S')}library ${m[2].replace(/(card you own)/, 'card')}`, e = effectsOf(/ reveal (?:it|them|that card), (?:and )?put/.test(body) || / and put (?:it|that card) onto/.test(body) ? body.replace(/, reveal (it|them|that card), and put/, ', reveal $1, put').replace(/ and put (it|that card) onto/, ', put $1 onto') + ', then shuffle.' : `${body}. Then shuffle.`, ctx), q = e?.[0];
    const f = q?.do === 'search' ? q.filter : q?.do === 'quest' && q.take.length === 1 && !q.take[0].alt ? q.take[0].filter : undefined; return e && f && then(m[3], [{ do: 'wide', filter: f, then: e }]);
  }
  if ((m = /^((?:You may )?[Ss]earch your library for .+?)\. IFSEARCHED\.( .+)?$/s.exec(s))) { const e = effectsOf(`${m[1].replace(/ and put (it|that card) onto/, ', put $1 onto')}, then shuffle.`, ctx); return e && then(m[2], e); }
  // Out of somebody else's library.
  const WHO: Record<string, Who> = { "target player's": 'opp', "target opponent's": 'opp', "that player's": 'that', "defending player's": 'that' };
  if ((m = /^[Ss]earch (target player's|target opponent's|that player's|defending player's) library for (?:up to )?(an?|one|two|three|four|five|six|seven|X) (?:(.+?) )?cards?,?(?: where X is (.+?),)?(?:,? and| and)? (exile|put) (?:it|them|that card|those cards)(?: into their graveyard)?(?:\.|,) [Tt]hen that player shuffles\.( .+)?$/s.exec(s))) {
    const n: Amount | undefined = m[2] === 'X' ? (m[4] ? amountOf(m[4]) : { of: 'x', times: 1 }) : num(m[2]), f = m[3] ? filterOf(m[3]) : card; return n !== undefined && f ? then(m[6], [{ do: 'extract', who: WHO[m[1]], n, filter: f }]) : undefined;
  }
  if ((m = /^Choose target (.*?)card in a graveyard other than a basic land card\. Search its owner's graveyard, hand, and library for (?:any number of|all) cards with the same name as that card and exile them\. Then that player shuffles\.( .+)?$/s.exec(s)) || (m = /^[Ee]xile target (.*?)card other than a basic land card from an opponent's graveyard\. Search that player's graveyard, hand, and library for any number of cards with the same name as that card and exile them\. Then that player shuffles\.()$/s.exec(s))) { const f = m[1] ? filterOf(m[1].trim()) : card; return f && then(m[2], [{ do: 'extract', who: 'opp', n: 9, filter: f, like: 'grave' }]); }
  if ((m = /^(?:Choose a (?:nonland |noncreature, nonland |creature )?card name\. )[Ss]earch target (?:player|opponent)'s graveyard, hand, and library for (?:all|any number of|up to \w+) cards with that name and exile them\. (?:Then t|T)hat player shuffles(, then draws a card for each card exiled from (?:their|his or her) hand this way)?\.( .+)?$/s.exec(s))) return then(m[2], [{ do: 'extract', who: 'opp', n: 9, filter: { types: ['card'], not: ['land'] }, like: 'name', ...(m[1] ? { draws: true } : {}) }]);
  if ((m = /^(.+?\.) Search its (?:controller|owner)'s graveyard, hand, and library for (?:all|any number of) cards with the same name as that (?:creature|artifact|land|permanent|enchantment|card) and exile them\. Then that player shuffles\.( .+)?$/s.exec(s))) { const e = effectsOf(m[1], ctx); return e && then(m[2], [...e, { do: 'extract', who: 'controller', n: 9, filter: card, like: 'that' }]); }
  // Face down.
  if ((m = /^(.+?\. )?(?:Its controller|That player) manifests dread\.( .+)?$/s.exec(s))) { const e = m[1] ? effectsOf(m[1].trim(), ctx) : []; return e && then(m[2], [...e, { do: 'manifest', n: 1, dread: true, who: 'controller' }]); }
  if ((m = /^(?:You may m|M|m)anifest (?:dread|the top card of your library),? (?:then|and) attach ~ to (?:that creature|it)\.$/.exec(s))) return [{ do: 'manifest', n: 1, ...(/dread/.test(s) ? { dread: true } : {}), who: 'you' }, { do: 'attachMade' }];
  // Not dealing damage.
  if ((m = /^[Yy]ou may (.+?)\. If you do, ~ assigns no combat damage this turn(?: and (.+?))?\.$/s.exec(s)) || (m = /^[Yy]ou may (.+?)\. If you do, (.+?) and ~ assigns no combat damage this turn\.$/s.exec(s))) {
    const pay = /^pay (\{.+)$/.exec(m[1]), a = pay && m[2] ? undefined : effectsOf(`${cap(m[1].replace(/^have it deal/, '~ deals'))}.`, ctx), b = m[2] ? effectsOf(`${cap(m[2])}.`, ctx) : []; if (!b) return;
    if (pay) { const cost = costOf(pay[1]); return cost && !cost.x && b.length ? [{ do: 'idle', then: [{ do: 'pay', cost, then: b }] }] : undefined; }
    return a && [{ do: 'idle', then: [...a, ...b] }];
  }
  // Coins.
  if ((m = /^[Ff]lip (two|three|four|five|six|ten) coins\. (?:For each (?:flip you win|coin that comes up heads|flip you won), (.+?)\.|(.+?) for each (?:flip you win|flip you won|coin that came up heads|coin that comes up heads)\.)$/s.exec(s))) { const e = effectsOf(`${cap(m[2] ?? m[3])}.`, ctx); return e && [{ do: 'coins', n: num(m[1]), each: e }]; }
  if ((m = /^[Ff]lip a coin until you lose a flip\.(?: For each (?:flip you win|flip you won), (.+?)\.| (.+?) for each flip you (?:won|win)\.)?$/s.exec(s))) { const w = m[1] ?? m[2], e = w ? effectsOf(`${cap(w)}.`, ctx) : []; return e && [{ do: 'coins', n: 'until', each: e }]; }
  if ((m = /^[Ff]lip a coin\. If you win the flip, (.+?)\. Otherwise, (.+?)\.$/s.exec(s))) { const a = effectsOf(`${cap(m[1])}.`, ctx), b = effectsOf(`${cap(m[2])}.`, ctx); return a && b && [{ do: 'coin', won: a, lost: b }]; }
  if (/^[Ff]lip a coin\.$/.test(s)) return [{ do: 'coin', won: [], lost: [] }];
  if ((m = /^(.+?), then flip a coin\. (If you (?:win|lose) the flip, .+)$/s.exec(s))) { const a = effectsOf(`${m[1]}.`, ctx), b = effectsOf(`Flip a coin. ${m[2]}`, ctx); return a && b && [...a, ...b]; }
  // Off the top of the library, into exile, for a while.
  if ((m = /^(.*?)[Ee]xile the top (two|three|four|five) cards of your library(?:\.|, then) [Cc]hoose one(?: of them)?\. (?:You may play (?:that card|it) this turn|Until end of turn, you may play (?:that card|it)|(Until the end of your next turn, you may play (?:that card|it)))\.$/s.exec(s))) { const a = m[1].trim() ? effectsOf(m[1].trim(), ctx) : []; return a && [...a, { do: 'quest', by: 'top', n: num(m[2]), rest: 'exile', take: [{ filter: card, n: 1, to: 'play', ...(m[3] ? { next: true } : {}) }] }]; }
  if ((m = /^[Ee]xile cards from the top of your library until you exile a nonland card\. You may cast (?:that card|it) without paying its mana cost(?: if that spell's mana value is (\d+) or less)?\.( If you (?:don't|don't cast (?:it|that card) this way), put (?:that card|it) into your hand\.)?$/.exec(s))) return [{ do: 'quest', by: 'until', rest: 'exile', ...(m[1] ? { under: +m[1] } : {}), ...(m[2] ? { keep: true } : {}), take: [{ filter: { types: ['card'], not: ['land'] }, n: 1, to: 'cast' }] }];
  // A creature that would only come back is exiled.
  if ((m = /^(.+? deals? .+? damage to .+?\.) If (?:that creature|a (?:creature|permanent) dealt damage (?:this way|by ~)) would die this turn, exile it instead\.( .+)?$/s.exec(s))) { const e = effectsOf(m[1], ctx); return e?.[0]?.do === 'damage' ? then(m[2], [{ ...e[0], exile: true }, ...e.slice(1)]) : undefined; }
  if ((m = /^(.+?\.)? ?Exile ~ with (two|three|four|five) time counters on it\.$/s.exec(s))) { const e = m[1] ? effectsOf(m[1], ctx) : []; return e && [...e, { do: 'delay', n: num(m[2]) }]; }
  if ((m = /^Return (target .+? card) from your graveyard to the battlefield with a -1\/-1 counter on it\.$/.exec(s))) { const e = effectsOf(`Return ${m[1]} from your graveyard to the battlefield.`, ctx); return e && [...e, { do: 'counters', n: -1, on: 'made' }]; }
  if ((m = /^Exile (two|three) target (.+?) you control, then return (?:those cards|them) to the battlefield under (?:your|their owner's|their owners') control\.$/.exec(s))) { const f = filterOf(m[2].replace(/, and\/or |, or |, /g, ' or ').replace(/s\b/g, '')); return f && [{ do: 'blink', on: { target: { ...f, who: 'you' }, upTo: num(m[1]) } }]; }
  if ((m = /^Chip (\w+)\. (.+)$/s.exec(s))) { const e = effectsOf(m[2], ctx); return e && [{ do: 'tally', n: -1 }, { do: 'if', cond: { is: 'not', of: { is: 'tally', min: 1 } }, then: [{ do: 'sacSelf' }, ...e] }]; }
  if ((m = /^(.+?\.) Then (if .+?, )((?:reveal cards from|search your library|exile the top|look at the top|mill \w+ cards) .+)$/s.exec(s)) && !/instead/.test(m[3])) { const a = effectsOf(m[1], ctx), k = conditionOf(m[2].slice(3, -2)), b = effectsOf(cap(m[3]), ctx); return a && b && k && [...a, { do: 'if', cond: k, then: b }]; }
  if ((m = /^(.+?\.) Then (if .+)$/s.exec(s)) && !/instead|\b(?:it|its|they|them|that|those|this way)\b/.test(m[2].replace(/that many|under your control|cards in it\b/g, ''))) { const a = effectsOf(m[1], ctx), b = effectsOf(cap(m[2]), ctx); return a && b && [...a, ...b]; }
  return;
}

export function clauses4(s: string, ctx: Ctx, q: (t: string) => Amount | undefined): Effect[] | undefined {
  let m;
  if ((m = /^(?:you )?manifest dread(?: (twice|X times|three times))?$/.exec(s))) { const n = !m[1] ? 1 : m[1] === 'twice' ? 2 : m[1] === 'three times' ? 3 : q('X'); return n === undefined ? undefined : [{ do: 'manifest', n, dread: true, who: 'you' }]; }
  if ((m = /^(?:you may )?manifest the top (?:(\w+) )?cards? of your library$/.exec(s))) { const n = m[1] ? q(m[1]) : 1; return n === undefined ? undefined : [{ do: 'manifest', n, who: 'you' }]; }
  if ((m = /^create an? (tapped )?legendary (.+ token.*)$/.exec(s))) { const e = clause(`create a ${m[1] ?? ''}${m[2]}`, ctx), t = e?.[0]; return t?.do === 'token' ? [{ ...t, token: { ...t.token, legendary: true } }, ...e!.slice(1)] : undefined; }
  if ((m = /^create (twice X|half X, rounded down,) (.+ tokens.*)$/.exec(s))) { const e = clause(`create X ${m[2]}`, ctx), t = e?.[0]; return t && 'n' in t && typeof t.n === 'object' && t.n.of === 'x' ? [{ ...t, n: m[1][0] === 't' ? { ...t.n, times: 2 } : { ...t.n, half: 'down' } } as Effect, ...e!.slice(1)] : undefined; }
  if (s === 'gain twice X life' || s === 'you gain twice X life' || s === 'target player gains twice X life') return [{ do: 'gain', n: { of: 'x', times: 2 }, who: 'you' }];
  if ((m = /^draw half X cards, rounded (up|down)$/.exec(s))) return [{ do: 'draw', n: { of: 'x', times: 1, half: m[1] as 'up' }, who: 'you' }];
  if ((m = /^~ and (.+? you control) each (get .+)$/.exec(s))) { const f = filterOf(m[1]), a = clause(`~ ${m[2].replace(/^get/, 'gets')}`, ctx), b = clause(`${m[1]} ${m[2]}`, ctx); return f && a && b?.every((x) => 'on' in x && typeof x.on === 'object' && 'every' in x.on) ? [...a, ...b.map((x) => ({ ...x, on: { every: { ...f, other: true } } } as Effect))] : undefined; }
  if ((m = /^investigate for each (.+)$/.exec(s))) { const n = amountOf(m[1]); return n === undefined ? undefined : [{ do: 'make', what: 'Clue', n, who: 'you' }]; }
  if (/ target (?:opponent|player) controls\b/.test(s) && !/ target (?:opponent|player) controls.* target /.test(s) && /^(?:exile|destroy|tap|return|creatures|each creature|all creatures|~ deals|put a -1\/-1|gain control of all) ?/.test(s) && !/^(?:creatures|each creature|all creatures) .*\+\d/.test(s)) { const e = clause(s.replace(/ target (?:opponent|player) controls\b/, ' your opponents control'), ctx); return e?.every((x) => 'on' in x ? typeof x.on === 'object' && 'every' in x.on : x.do === 'damage' && typeof x.to === 'object' && 'every' in x.to) ? [{ do: 'focus', then: e }] : undefined; }
  if (s === "exile target opponent's graveyard" || s === "exile target player's graveyard") return [{ do: 'graveExile', who: 'opp' }];
  if (s === "exile all opponents' graveyards" || s === "exile each opponent's graveyard") return [{ do: 'graveExile', who: 'opps' }];
  if (s === "~'s owner shuffles it into their library") return [{ do: 'tuck', on: 'self', how: 'mix' }];
  if (s === 'its owner shuffles it into their library') return [{ do: 'tuck', on: 'that', how: 'mix' }];
  if ((m = /^look at the top (two|three|four|five) cards of target player's library, then put them back in any order$/.exec(s))) return [{ do: 'order', n: num(m[1]) }];
  if ((m = /^put up to one target (.+? card) from your graveyard on top of your library$/.exec(s))) return clause(`put target ${m[1]} from your graveyard on top of your library`, ctx) ?? (filterOf(m[1]) && [{ do: 'regrow', filter: filterOf(m[1])!, n: 1, to: 'top', tapped: false }]);
  if (s === '~ becomes a copy of target land, except it has this ability') return [{ do: 'mirrorLand' }];
  if ((m = /^put (two|three) \+1\/\+1 counters and an? (flying|trample|lifelink|vigilance|menace|first strike|deathtouch|reach) counter on (.+)$/.exec(s))) { const a = clause(`put ${m[1]} +1/+1 counters on ${m[3]}`, ctx), b = clause(`put a ${m[2]} counter on it`, ctx); return a && b && [...a, ...b]; }
  if ((m = /^prevent all (?:combat )?damage that would be dealt (?:this turn )?by creatures (?:your opponents|target opponent) controls?(?: this turn)?$/.exec(s))) return clause('prevent all combat damage that would be dealt this turn', ctx);
  if ((m = /^(target .+? with defender|~) can attack this turn as though it didn't have defender$/.exec(s))) { const on = m[1] === '~' ? 'self' as const : onOf(m[1]); return on ? [{ do: 'pump', p: 0, t: 0, keys: ['bold'], on }] : undefined; }
  if ((m = /^until end of turn, creatures your opponents control lose hexproof and shroud and can't have hexproof or shroud$/.exec(s))) return [{ do: 'unkey', keys: ['hexproof', 'shroud'], on: { every: { types: ['creature'], who: 'opp' } } } as unknown as Effect];
  return;
}

export function statics4(line: string): Static[] | undefined {
  let m; const s = line.trim().replace(/^[A-Z][\w' -]*? — /, '');
  if ((m = /^~ costs \{(\d)\} less to cast if it targets an? (.+?)\.$/.exec(s)) && line !== s + '!') { const f = filterOf(m[2].replace(/^creature that was dealt damage this turn$/, 'creature dealt damage this turn').replace(/^attacking or tapped creature$/, 'tapped creature')); return f && !f.types.includes('spell') && !/ card| spell/.test(m[2]) ? [{ selfCheaper: +m[1], cond: { is: 'aimable', filter: f } }] : undefined; }
  if (s === 'If you would flip a coin, instead flip two coins and ignore one.') return [{ rule: 'luck' }];
  if (s === 'Prevent all combat damage that would be dealt to attacking creatures you control.') return [{ rule: 'safeAttack' }];
  if ((m = /^Permanents you control with counters on them have ward \{(\d)\}\.$/.exec(s))) return [{ filter: { types: ['creature'], who: 'you', countered: true }, ward: +m[1] }];
  if ((m = /^(?:As long as (.+?), )?(~|[Cc]reatures you control|[Ee]ach creature you control with defender|.+? creatures(?: you control)?) can attack as though (?:it|they) didn't have defender\.$/.exec(s))) { const k = m[1] ? conditionOf(m[1]) : undefined; if (m[1] && !k) return; const f = m[2] === '~' ? undefined : filterOf(low(m[2]).replace(/^each /, '')); return m[2] === '~' || f ? [{ ...(f ? { filter: f } : { self: true }), keys: ['bold'], ...(k ? { cond: k } : {}) }] : undefined; }
  if ((m = /^Creatures of the chosen type (?:have|gain) ([a-z ,]+)\.$/.exec(s))) { const k = keysOf(m[1]); return k && [{ filter: { types: ['creature'], chosen: true }, keys: k }]; }
  if (s === "Your opponents can't cast spells with even mana values.") return [{ rule: 'noEven' }];
  if (s === "Your opponents can't block with creatures with even mana values.") return [{ filter: { types: ['creature'], who: 'you' }, bar: { types: ['creature'], even: true } }];
  if ((m = /^~'s power is equal to (.+)\.$/.exec(s))) { const n = amountOf(m[1]); return n !== undefined && !(typeof n === 'object' && /greatest|Power/.test(n.of)) ? [{ self: true, base: n }] : undefined; }
  // One of these a turn from the graveyard.
  if ((m = /^Once during each of your turns, you may cast an? (.+?)(?: spell)?( with mana value \d+ or less)? from your graveyard\.(?: If a spell cast this way would be put into your graveyard, exile it instead\.)?$/.exec(s))) { const f = filterOf(`${m[1].replace(/ spell$/, '').replace(/^permanent spell/, 'permanent')}${m[2] ?? ''}`); return f && [{ raise: f }]; }
  return;
}

/** What's different about a copy, from what follows "except". */
export function twistOf(said: string, type: string): NonNullable<Script['twist']> | undefined {
  const t: NonNullable<Script['twist']> = {}; said = said.replace(/ and this ability$/, ' and has this ability').replace(/ and "/g, ' and has "');
  let rest = said.replace(/(?:it has|has|and) ~'s other abilities/, () => { t.prog = undefined; return 'MINE'; }), quote = ''; rest = rest.replace(/,? ?(?:and )?(?:it has |has )?"([^"]+)"/g, (_a, q: string) => { quote += `${q}\n`; return ''; });
  if (/MINE/.test(rest)) { t.mine = true; rest = rest.replace(/MINE/g, ''); } if (quote) { const p = read({ name: '~', type: type, mana: '', text: quote.trim() } as Card); if (p.unread.length) return undefined; t.prog = p; }
  for (const part of rest.split(/, (?:and )?| and (?=it|has|is|his|her|enters|she|he)/).map((x) => x.replace(/^and /, '').trim()).filter(Boolean)) {
    let k; if (/^(?:its|his|her|their) name is ~$/.test(part)) { t.named = true; continue; } if (/^(?:it |she |he )?(?:has )?this ability$/.test(part)) { t.keep = true; continue; } if (/^(?:it's|is|he's|she's) (?:legendary|legendary and snow|snow) in addition to (?:its|his|her) other types$/.test(part)) continue; if (/^(?:it's|is) an artifact$/.test(part)) { t.artifact = true; t.statue = true; continue; } if ((k = /^(?:it's|he's|she's) (?:an? )?(\d+)\/(\d+)$/.exec(part))) { t.size = [+k[1], +k[2]]; continue; } if (/^(?:it |she |he )?isn't legendary$/.test(part)) { t.plain = true; continue; }
    if ((k = /^(?:it's|is|he's|she's) an? (.+?) in addition to (?:its|his|her) other (?:types|creature types|types and colors|colors and types)$/.exec(part))) { const size = /^(\d+)\/(\d+) /.exec(k[1]); if (size) t.size = [+size[1], +size[2]]; else if (/\d/.test(k[1])) return undefined; if (/\bartifact\b/.test(k[1])) t.artifact = true; t.subs = [...(t.subs ?? []), ...(k[1].match(/\b[A-Z][a-z]+\b/g) ?? [])]; continue; }
    if ((k = /^(?:it |she |he )?has ([a-z ]+)$/.exec(part))) { const keys = keysOf(k[1]); if (!keys) { const p = read({ name: '~', type: type, mana: '', text: cap(k[1]).replace(/ and /, ', ') } as Card); if (t.prog || p.unread.length || !p.triggers.length) return undefined; t.prog = p; continue; } t.keys = [...(t.keys ?? []), ...keys]; continue; }
    if ((k = /^(?:it )?enters with X additional \+1\/\+1 counters on it$/.exec(part))) { t.plusX = true; continue; }
    if ((k = /^(?:it )?enters with (an|one|two|three|four) additional \+1\/\+1 counters? on it$/.exec(part))) { t.plus = num(k[1]); continue; }
    return undefined;
  }
  return t;
}
/** Whole lines. True when one is taken care of. */
export function lines4(l: string, out: Script, c: Card): boolean {
  let m;
  if ((m = /^Suspend(?:s|er) (\d+) (.+)$/.exec(l))) { const cost = costOf(m[2]); if (!cost || cost.x) return l.startsWith('Suspender'); if (l.startsWith('Suspends')) out.castWhen = { is: 'crownless' }; out.actives.push({ cost: { ...cost, exileHand: true }, effects: [{ do: 'delay', n: +m[1] }], from: 'hand' }); return true; }
  if (l === 'You may have ~ enter tapped as a copy of any land on the battlefield.' || l === 'You may have ~ enter as a copy of any land on the battlefield.') { if (/ tapped /.test(l)) out.tapped = true; out.triggers.push({ on: 'enters', self: true, effects: [{ do: 'mirrorLand' }] }); return true; }
  if (/^~ costs \{\d\} less to cast if it targets /.test(l)) { const st = statics4(l); if (!st) return false; out.statics.push(...st); return true; }
  if (/^Whenever .+? enters, UNCAST /.test(l)) { const t = triggerOf(l.replace('UNCAST ', '')); if (!t || t.some((x) => x.on !== 'enters')) return false; out.triggers.push(...t.map((x) => ({ ...x, zone: 'notHand' as const }))); return true; }
  if ((m = /^([^:"]*Sacrifice X [^:"]+): (Target creature gets [+-]X\/-X until end of turn\.)(?: Activate only as a sorcery\.)?$/.exec(l))) { const cost = costOf(m[1]), e = effectsOf(m[2]); if (!cost?.sacX || !e) return false; out.actives.push({ cost, effects: e }); return true; }
  // Boast is once a turn, for a creature that has attacked.
  if ((m = /^Boast — ([^:"]+): (.+)$/s.exec(l))) { const a = read({ ...c, name: '~', text: `${m[1]}: ${m[2]}`, faces: undefined } as Card); if (a.unread.length || a.actives.length !== 1 || a.actives[0].cond) return false; out.actives.push({ ...a.actives[0], once: true, cond: { is: 'charged' } }); return true; }
  // Only from the graveyard.
  if (/, if ~ is in your graveyard, /.test(l)) { const t = triggerOf(l.replace(', if ~ is in your graveyard, ', ', ')); if (!t || t.some((x) => x.effects.some((e) => 'on' in e && e.on === 'self'))) return false; out.triggers.push(...t.map((x) => ({ ...x, grave: true }))); return true; }
  if ((m = /^(White|Blue|Black|Red|Green) spells you cast cost \{[WUBRG]\} more to cast\.$/.exec(l))) { const f = filterOf(`${low(m[1])} spell`); if (!f) return false; out.statics.push({ cheaper: { filter: f, n: -1 } }); return true; }
  // Sides to choose between, each with abilities of its own.
  if ((m = /^As ~ enters, choose (\w+) or (\w+)\.\s*((?:\n?• .+)+)$/s.exec(l))) {
    const paths = [...m[3].matchAll(/• (\w+) — ([^\n]+(?:\n(?!•)[^\n]+)*)/g)].map((k) => ({ name: k[1], prog: read({ ...c, name: '~', text: k[2], mana: '', faces: undefined } as Card) }));
    if (paths.length !== 2 || paths.some((k) => k.prog.unread.length || !(k.prog.triggers.length || k.prog.statics.length || k.prog.actives.length))) return false; out.paths = paths; out.triggers.push({ on: 'enters', self: true, effects: [{ do: 'path' }] }); return true;
  }
  // Copies that aren't quite the same.
  if ((m = /^You may have ~ enter as a copy of (?:any|a|an|another) (.+?)( with mana value less than or equal to the amount of mana spent to cast ~)?(?:, except (.+))?(?:\.|\.")$/.exec(l)) && (m[3] = /\."$/.test(l) ? `${m[3]}."` : m[3], true)) {
    const grave = /^creature card in a graveyard$/.test(m[1]), f = grave ? { types: ['creature'] } : filterOf(m[1].replace(/ on the battlefield/, '')); if (!f || f.types.includes('card')) return false;
    const t = twistOf(m[3] ?? '', c.type); if (!t) return false; if (m[2]) t.within = true; if (grave) t.grave = true;
    out.clone = f; if (Object.keys(t).length) out.twist = t; return true;
  }
  return false;
}
/** Whether everything holds together once the whole card is read. */
export function settle4(out: Script, c: Card): void {
  // X has to be something paid for.
  if (JSON.stringify([out.spell, out.triggers, out.actives, out.loyalty]).includes('"byX"') && (/where X is/.test(c.text ?? '') || !/\{X\}/.test(`${c.mana}${c.text}`) || JSON.stringify([out.triggers, out.loyalty]).includes('"byX"'))) out.unread.push('X targets');
  if (out.spell.some((e) => e.do === 'delay')) out.after = 'exile';
  for (const s of out.statics) if (s.cond?.is === 'aimable') {
    const e = out.spell[0], on = e && 'on' in e ? e.on : e?.do === 'damage' ? e.to : undefined;
    if (e?.do === 'deed') continue;
    if (!e || typeof on !== 'object' || !('target' in on)) { out.unread.push('It costs less for some targets'); continue; }
    // Paid for less, it can only point at what made it cheaper.
    const like = Object.fromEntries(Object.entries(s.cond.filter).filter(([k, v]) => v !== undefined && k !== 'types')) as Partial<Filter>, harm = ['destroy', 'exile', 'bounce', 'damage', 'tuck', 'until', 'steal', 'tap', 'unkey'].includes(e.do) || (e.do === 'pump' && (!!e.minus || (typeof e.t === 'number' && e.t < 0) || (typeof e.p === 'number' && e.p < 0)));
    const target: Filter = { ...on.target, ...like, ...(on.target.who || like.who ? {} : { who: harm ? 'opp' : 'you' }), types: s.cond.filter.types.includes('permanent') ? on.target.types : s.cond.filter.types }, fine = e.do === 'damage' ? { ...e, to: { ...on, target } } : { ...e, on: { ...on, target } };
    s.cond = { is: 'aimable', filter: target }; out.spell = [{ do: 'if', cond: s.cond, then: [fine as Effect], or: [e] }, ...out.spell.slice(1)];
  }
}
