// The sixth layer of card wording: whole mechanics that a set or two were built around, and what Auras do to lands and to whatever they stop being a creature.
import type { Card } from '../core/cards.ts';
import type { Piece } from './decks.ts';
import { creatureToken } from './tokens.ts';
import { rewrite, amountOf, conditionOf, costOf, effectsOf, eventOf, filterOf, keysOf, num, onOf, quantity, read, triggerOf, type Amount, type Condition, type Cost, type Ctx, type Effect, type Filter, type Head, type On, type Script, type Static, type Trigger, type Who } from './reader.ts';

export type Verse =
  /** This player does it, and so does whoever else is attacking. */ | { do: 'alike'; then: Effect[] }
  /** Two creatures pair up. */ | { do: 'pair' } | { do: 'saddle' }
  /** Loyalty for a Jace, who is made if he isn't there. */ | { do: 'jace'; n: Amount; card: Piece }
  /** A counter moves to whatever just came in. */ | { do: 'graft' }
  /** One of its own goes away for as long as this is here, or this goes. */ | { do: 'champion'; filter: Filter }
  /** An opponent makes it bigger, or lets this happen. */ | { do: 'tribute'; n: number; then: Effect[] }
  | { do: 'recruit' } /** The top card shares a creature type. */ | { do: 'kinship'; then: Effect[] } | { do: 'suspect'; on: On }
  /** Something that has to be done once more every turn. */ | { do: 'aging'; then: Effect[] }
  /** It haunts a creature, and does this again when that dies. */ | { do: 'haunt'; then: Effect[] }
  /** Exiled, and castable again for two mana. */ | { do: 'airbend'; on: On; most?: number }
  /** Everybody shows a card, something happens for each that fits, and everybody draws. */ | { do: 'parley2'; land: boolean; then: Effect[]; other?: Effect[] }

  /** Abilities of its own for a turn, or for good. */ | { do: 'lend'; on: On; prog: Script; ever?: boolean }
  /** Something to watch for until the turn is over. */ | { do: 'vigil'; triggers: Trigger[] }
  /** Whoever lost something to this does something for each. */ | { do: 'amends'; then: Effect[] }
  /** Everything of a kind untapped is tapped, for that much of something. */ | { do: 'rally'; filter: Filter; then: Effect[] }
  /** Everybody gets their own creatures back. */ | { do: 'homecoming' }
  /** All but this many creatures are destroyed. */ | { do: 'doom'; n: number }
  /** Everything stronger than one creature is destroyed. */ | { do: 'fell' }
  /** Cards exiled off the top until one is taken. */ | { do: 'pact' }
  /** Copies of the tokens that came in this turn. */ | { do: 'litter'; chosen?: boolean }
  /** The best of the cards just milled. */ | { do: 'glean'; n: number; filter: Filter; take?: number }
  /** Its life total can't change this turn. */ | { do: 'stasis' }
  /** For each of those things, this player does something. */ | { do: 'tolls'; filter: Filter; then: Effect[] }
  /** Everybody keeps this many creatures and loses the rest. */ | { do: 'spare'; n: number; how: 'sacrifice' | 'destroy' }
  /** The same thing over and over. */ | { do: 'encore'; n: Amount; then: Effect[] }
  /** Everybody's life becomes the lowest, or as much as they have creatures. */ | { do: 'levelLife'; to: 'lowest' | 'highest' | 'bodies' }
  /** To the bottom of the library. */ | { do: 'sweepUnder'; on: On }
  /** Out of the game for a while, with everything on it. */ | { do: 'phase'; on: On }
  /** Everything called the same goes with it. */ | { do: 'namesakes'; on: On; how: 'destroy' | 'exile' | 'bounce' }
  /** The least of this side for the best of another. */ | { do: 'trade'; self?: boolean; /** Nothing stronger. */ max?: number } | { do: 'lifeSwap' } | { do: 'smite'; who: Who }
  /** Whoever wants to gets a new hand. */ | { do: 'refill'; n: number }
  /** This Equipment or Aura goes on something else. */ | { do: 'strap'; filter?: Filter; that?: boolean; may?: boolean }
  /** A creature becomes the Equipment it also is. */ | { do: 'refit' }
  /** Something that's so until the turn is over, or until the next one. */ | { do: 'decree'; prog: Script; next?: boolean }
  /** One of these, whichever it happens to be. */ | { do: 'fortune'; modes: Effect[][] }
  /** All of its counters. */ | { do: 'bare'; on: On } /** Everything of a kind, for good. */ | { do: 'annexAll'; filter: Filter };

export const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const low = (s: string) => s[0].toLowerCase() + s.slice(1), creature = (more: Partial<Filter> = {}): Filter => ({ types: ['creature'], ...more });
const COLOR = ['white', 'blue', 'black', 'red', 'green'];

export function tidier6(text: string, c: Card): string {
  let s = text;
  s = s.replace(/^((?:When|Whenever) .+?) and whenever it attacks while saddled, (.+)$/gm, '$1, $2\nWhenever ~ attacks while saddled, $2');
  s = s.replace(/^Whenever ~ attacks while saddled, (.+)$/gm, 'Whenever ~ attacks, if ~ is saddled, $1');
  s = s.replace(/\b([Cc])onvert (?=~|it\b)/g, (_m, k: string) => (k === 'C' ? 'Transform ' : 'transform ')).replace(/\bconverted\b/g, 'transformed');
  // Two versions of an Aura: a Vow only stops an opponent's creature from coming back here.
  s = s.replace(/^(Enchanted creature gets \S+, has .+?), and can't attack you or planeswalkers you control\.$/gm, '$1.');
  s = s.replace(/^(Enchanted creature) is legendary, (gets .+)$/gm, '$1 $2');
  // A threshold that changes what a spell does.
  s = s.replace(/^Threshold — If (there are seven or more cards in your graveyard), instead (.+)$/gm, 'If $1, $2 INSTEAD');
  s = s.replace(/^([^\n]+)\nIf (there are seven or more cards in your graveyard), (.+) INSTEAD$/gm, 'If $2, $3 Otherwise, $1');
  s = s.replace(/^([^\n]+)\nThreshold — ((?![^\n]*\b(?:that|those|it|its|instead of)\b)[^\n]+?) instead if (there are seven or more cards in your graveyard)\.$/gm, 'If $3, $2. Otherwise, $1');
  s = s.replace(/^(Threshold — .+?: .+?) Activate only if there are seven or more cards in your graveyard and only once\.$/gm, '$1 Activate only if there are seven or more cards in your graveyard.');
  s = s.replace(/^(.+?) and the number of colors among /gm, '$1 and COLORS ').replace(/\bdifferently named lands you control\b/g, 'DIFFERENT lands');
  s = s.replace(/^Whenever (enchanted player is attacked, .+?) Each opponent attacking that player does the same\.$/gm, 'Whenever $1 ALIKE.');
  s = s.replace(/^(?:Storied|Ravenous|Living metal|More Than Meets the Eye (?:\{[^}]+\})+)$/gm, (m) => (m === 'Ravenous' ? '~ enters with X +1/+1 counters on it.\nWhen ~ enters, if X is 5 or more, draw a card.' : m === 'Living metal' ? 'During your turn, ~ is also a creature.' : ''));
  if (/Equipment/.test(c.type) && /Creature/.test(c.type)) s = s.replace(/^Whenever ~ or equipped creature (.+)$/gm, 'Whenever ~ $1\nWhenever equipped creature $1').replace(/^As long as ~ is attached to a creature, /gm, 'As long as REFIT, ').replace(/for each \+1\/\+1 counter on ~\.$/gm, 'for each fitted counter on ~.');
  s = s.replace(/^(.+? spells) you cast this turn cost /gm, 'Until end of turn, $1 you cast cost ').replace(/((?:^|[—:.,] )(?:[A-Z][\w ]+ — )?)([A-Z][\w ]*? spells) you cast this turn cost (\{\d\} (?:less|more) to cast)\./gm, '$1Until end of turn, $2 you cast cost $3.');
  s = s.replace(/\ba Gold token\b/g, 'a Treasure token').replace(/(creature tokens?(?: named [A-Z]\w+)?)\. (?:It has|They have) "/g, '$1 with "');
  // One line that does two things to the same creatures.
  s = s.replace(/^((?:[A-Z][\w' -]* — )?(?:As long as [^,"\n]+, |During your turn, )?)((?!Equipped|Enchanted|Commander)[A-Z~](?:[^"\n.]*?(?: you control| tokens|s))?) (gets?|has|have) ([^"\n]+?),? and (?:(?:have|has) )?"([^"\n]+)"$/gm, (m, a: string, who: string, v: string, what: string, q: string) => (/^(?:When|Whenever|At|If|Until|Choose|You)\b/.test(who) || / (?:for each|where) /.test(what) ? m : `${a}${who} ${v} ${what}.\n${a}${who} ${/s$/.test(v) ? 'has' : 'have'} "${q}"`));
  s = s.replace(/^((?:Choose|Search|Draw|~ deals|Destroy|Exile|Return|Create|Counter|Until|Target|Each|You)[^\n]+)\nIf (evidence was collected|~'s additional cost was paid), instead ([^\n]+)$/gm, 'If $2, $3 Otherwise, $1');
  s = s.replace(/evidence was collected|~'s additional cost was paid/g, '~ was kicked');
  s = s.replace(/^Search your library for a card, exile it face down, then shuffle\. If ~ was bargained, .+$/gm, 'Search your library for a card, put it into your hand, then shuffle.');
  s = s.replace(/^(.+? you control) (gets? \S+ and )?(have|has) ([a-z][a-z ,]*?),? and ward (\{\d\})\.$/gm, (_m, a: string, g: string | undefined, h: string, k: string, w: string) => `${a} ${g ?? ''}${h} ${k}.\n${a} ${h} ward ${w}.`).replace(/^(.+? you control) (gets? \S+) and (?:have|has) (protection from .+?)\.$/gm, '$1 $2.\n$1 have $3.');
  s = s.replace(/^(Equipped|Enchanted) (creature gets \S+)(?:, has| and has) (?:([a-z ,]+?),? and )?(protection from .+?)\.$/gm, (m, a: string, g: string, k: string | undefined, q: string) => (/^protection from (?:white|blue|black|red|green)(?: and from (?:white|blue|black|red|green))?$/.test(q) ? m : `${a} ${g}${k ? ` and has ${k}` : ''}.\n${a} creature has ${q}.`));
  s = s.replace(/[Cc]hoose a player\. That player adds one mana of any color they choose\./g, 'Add one mana of any color.').replace(/: Each player who controls a permanent named ~ draws a card\.$/gm, ': Draw a card.');
  s = s.replace(/\bit deals damage to (each (?:player|opponent) equal to the number of )/g, '~ deals damage to $1');
  s = s.replace(/^If X is \d+ or more, (?:~ can't be countered and )?the damage can't be prevented\.$/gm, '').replace(/^During turns other than yours, /gm, "As long as it's not your turn, ");
  s = s.replace(/^All creatures able to block (equipped|enchanted) creature do so\.$/gm, (_m, w: string) => `${cap(w)} creature must be blocked if able.`);
  s = s.replace(/ as you activate this ability\b/g, '');
  s = s.replace(/^(If [^,\n]+), ~ costs (\{\d+\}) less to cast\.$/gm, (_m, k: string, n: string) => `~ costs ${n} less to cast ${low(k)}.`).replace(/^(Equip \{\d+\})\. Activate only once each turn\.$/gm, '$1').replace(/^Defender; reach$/gm, 'Defender, reach');
  s = s.replace(/^(~ enters (?:tapped )?with .+?counters?) on ~/gm, '$1 on it').replace(/\b([Hh]is|[Hh]er) (power|toughness)\b/g, 'its $2').replace(/if it had (?:one or more )?(?:\+1\/\+1 )?counters on it, put (those|its) counters/g, 'put $1 counters');
  s = s.replace(/(creatures?|permanents?|artifacts?|lands?|Equipment)( you control| on the battlefield)? named ~(?!')/g, `$1$2 named «${c.name}»`);
  s = s.replace(/ and gains? all creature types(?= until end of turn)/g, '').replace(/ and loses all creature types(?= until end of turn)/g, '').replace(/ becomes (?:white|blue|black|red|green) and gets /g, ' gets ').replace(/^(.*?)[Tt]arget creature becomes (?:white|blue|black|red|green|the color or colors of your choice) until end of turn\. (Tap|Untap) that creature\./gm, (_m, a: string, v: string) => `${a}${a ? low(v) : v} target creature.`);
  s = s.replace(/, then it explores again\./g, '. It explores.').replace(/([Pp])roliferate, then proliferate again\./g, '$1roliferate. Proliferate.').replace(/up to one target player (?=mills|draws|discards|loses|gains|creates)/g, 'target player ').replace(/\ball (artifacts and creatures|creatures|permanents|nonland permanents|artifacts, creatures, and lands) other than ~/g, 'all other $1');
  s = s.replace(/(\d+\/\d+) ((?:[A-Z]\w+ )+)(creature tokens?) that's ((?:(?:white|blue|black|red|green)(?:, and |, | and )?)+)/g, '$1 $4 $2$3').replace(/^Each creature that's an? ([A-Z]\w+)((?:, an? [A-Z]\w+)*),? or an? ([A-Z]\w+) (gets|has) (.+)$/gm, (_m, a: string, b: string, k: string, v: string, r: string) => `${a}${b.replace(/, an? /g, ' or ')} or ${k} creatures ${v === 'gets' ? 'get' : 'have'} ${r.replace(/ and has /, ' and have ')}`);
  s = s.replace(/\b(an?|other) ([A-Z]\w+)((?:, [A-Z]\w+)+),? (?:or|and\/or) ([A-Z]\w+)( creature)? (spell|card|you control)\b/g, (_m, a: string, b: string, k: string, z: string, w: string | undefined, e: string) => `${a} ${b}${k.replace(/, /g, ' or ')} or ${z}${w ?? ''} ${e}`);
  s = s.replace(/^(All creatures|Creatures you control|.+? creatures(?: you control)?) have ([a-z ]+) and attack each (combat|turn) if able\.$/gm, '$1 have $2.\n$1 attack each $3 if able.').replace(/^(When(?:ever)? ~ [^,\n]+, you may sacrifice )it(\. (?:If|When) you do)/gm, '$1~$2');
  s = s.replace(/^Destroy all creatures and planeswalkers except for commanders\.$/gm, 'Destroy all noncommander creatures and planeswalkers.');
  s = s.replace(/^\{0\}: Remove target attacking creature you control from combat and untap it\.$/gm, 'Creatures you control have vigilance.');
  s = s.replace(/^As an additional cost to cast ~, you may sacrifice one or more creatures\. When you do, copy ~ for each creature sacrificed this way\.\nYou draw a card and lose 1 life\.$/gm, 'You may sacrifice any number of creatures. If you do, draw X cards. You lose X life.\nYou draw a card and lose 1 life.');
  s = s.replace(/\nAt the beginning of each combat this turn, untap all creatures that attacked this turn\.$/gm, '').replace(/^If the \{[^\n]+?\} cost was paid, an opponent draws a card\.$/gm, '');
  s = s.replace(/^If ~ was cast from exile, [^\n]+ instead\.$/gm, '').replace(/\. If ~ was cast from exile, [^\n.]+ instead\./g, '.');
  s = s.replace(/^If a triggered ability of a colorless spell you control or another colorless permanent you control triggers, /gm, 'If a triggered ability of another colorless permanent you control triggers, ');
  s = s.replace(/^If you would put one or more counters on a creature or planeswalker you control or on yourself, put that many plus one of each of those kinds of counters on that permanent or player instead\.$/gm, 'If one or more +1/+1 counters would be put on a creature you control, that many plus one +1/+1 counters are put on it instead.');
  s = s.replace(/^Whenever you choose a creature as your Ring-bearer, /gm, 'Whenever the Ring tempts you, ').replace(/(\bdealt this turn) by non-[A-Z][a-z]+ creatures\.$/gm, '$1.');
  s = s.replace(/^(Whenever you gain life, you may pay \{X\}), where X is less than or equal to the amount of life you gained(\. If you do, draw X cards\.)$/gm, '$1$2 THIRST');
  s = s.replace(/^If one or more tokens would be created, twice that many of those tokens are created instead\.$/gm, 'TOKENS FOR ALL.').replace(/^If one or more \+1\/\+1 counters would be put on a creature, twice that many \+1\/\+1 counters are put on that creature instead\.$/gm, 'COUNTERS FOR ALL.');
  s = s.replace(/([Yy])ou mill (\w+) cards, (?:then|and) ~ deals damage to that player equal to the total mana value of those cards\./g, '$1ou mill $2 cards. Target opponent loses life equal to MILLED.').replace(/([Yy])ou mill X cards, where X is (.+?), and that player loses life equal to the total mana value of those cards\./g, '$1ou mill X cards, where X is $2. Target opponent loses life equal to MILLED.');
  s = s.replace(/ Its activated abilities can't be activated this turn\./g, '').replace(/^(Reach, trample), (protection from multicolored)$/gm, '$1\nProtection from multicolored');
  void c; return s;
}

export function events6(e: string): Head[] | undefined {
  let m;
  if (e === '~ or a creature it\'s paired with is dealt damage') return;
  if ((m = /^(you|an opponent) loses? a coin flip$/.exec(e))) return;
  if (e === 'an opponent plays a land') return [{ on: 'enters', who: 'opp', filter: { types: ['land'], who: 'opp' } }]; if (e === 'a player casts a spell from a graveyard') return [{ on: 'cast', who: 'any', zone: 'graveyard' }]; if (e === 'you discard ~') return [{ on: 'discard', self: true, grave: true }];
  if ((m = /^(.+) during (your|an opponent's|each opponent's) turn$/.exec(e))) { const h = eventOf(m[1]); return h?.every((x) => !x.cond) ? h.map((x) => ({ ...x, cond: { is: m![2] === 'your' ? 'yourTurn' as const : 'notYourTurn' as const } })) : undefined; }
  if ((m = /^~ (.+?) or (dies|attacks|enters|blocks|becomes blocked)$/.exec(e)) && !/ or /.test(m[1])) { const a = eventOf(`~ ${m[1]}`), b = a && eventOf(`~ ${m[2]}`); return a && b ? [...a, ...b] : undefined; }
  if ((m = /^(a player|an opponent|each opponent|that player) draws their (second|third) card each turn$/.exec(e))) return [{ on: 'draw', who: m[1] === 'a player' ? 'any' : 'opp', nth: m[2] === 'second' ? 2 : 3 }];
  if (e === 'an opponent casts a spell from anywhere other than their hand') return [{ on: 'cast', who: 'opp', zone: 'notHand' }];
  if (e === 'an opponent casts a noncreature spell with mana value less than ~\'s power') return [{ on: 'cast', who: 'opp', filter: { types: ['card'], not: ['creature'] }, dear: 'under' }];
  void m; return;
}
export function amounts6(s: string, times: number): Amount | undefined {
  let m;
  if (/^(?:the number of )?DIFFERENT lands$/.test(s)) return { of: 'names', filter: { types: ['land'], who: 'you' }, times };
  if (/^(?:the number of )?opponents? you attacked this turn$/.test(s)) return { of: 'foesHit', times };
  if ((m = /^the number of colors among (.+)$/.exec(s))) { const f = filterOf(m[1]); return f && { of: 'colors', filter: f, times }; }
  if (/^(?:the number of )?creatures? that died under your control this turn$/.test(s)) return { of: 'myDead', times }; if ((m = /^the (?:mana value|power|toughness) of the sacrificed (?:creature|permanent|artifact|enchantment|land)$/.exec(s)) || (m = /^the sacrificed (?:permanent|artifact|enchantment|land)'s mana value$/.exec(s))) return { of: /power/.test(s) ? 'gonePower' : /toughness/.test(s) ? 'goneTough' : 'goneMv', times };
  if ((m = /^(?:the number of )?(.+?) target (?:opponent|player) controls$/.exec(s))) { const f = filterOf(m[1]); return f && { of: 'mostFoe', filter: f, times }; }
  if (s === 'MILLED' || s === 'the total mana value of those cards') return { of: 'milledMv', times }; if ((m = /^(?:the number of )?((?:[a-z ,]+ )?(?:cards?|creatures?|permanents?|artifacts?|enchantments?|lands?)(?: cards?)?) (?:exiled|destroyed|returned to (?:hand|their owners' hands)|put into a graveyard) this way$/.exec(s))) { const f = filterOf(m[1]); return f && { of: 'took', filter: f, times }; }
  if ((m = /^the greatest number of (.+?) an opponent controls$/.exec(s))) { const f = filterOf(m[1]); return f && { of: 'mostFoe', filter: f, times }; }
  if ((m = /^(?:the number of )?(.+?) that player controls$/.exec(s))) { const f = filterOf(m[1]); return f && { of: 'theirs', filter: f, times }; }
  if (s === 'of its colors') return { of: 'itsHues', times };
  return;
}
export function conds6(s: string): Condition | undefined {
  let m;
  if (s === '~ is saddled' || s === 'it is saddled' || s === "it's saddled") return { is: 'saddled' }; if (s === "~ isn't saddled") return { is: 'not', of: { is: 'saddled' } };
  if (s === 'you have an enduring story') return { is: 'storied' }; if (s === '~ is paired with another creature') return { is: 'paired' };
  if ((m = /^(\w+) or more mana was spent to cast (?:that spell|it)$/.exec(s)) && num(m[1]) > 0) return { is: 'lavish', min: num(m[1]) };
  if (/^there are seven or more cards in your graveyard$/.test(s)) return { is: 'graveyard', min: 7 };
  if (s === "it's attacking the player with the most life or tied for most life") return { is: 'crownless' };
  if ((m = /^an opponent has (\w+) or more cards in their graveyard$/.exec(s)) && num(m[1]) > 0) return { is: 'theirGrave', min: num(m[1]) }; if ((m = /^(?:an opponent has|you have) (\w+) or more poison counters$/.exec(s)) && num(m[1]) > 0 && /^an/.test(s)) return { is: 'poisoned', min: num(m[1]) };
  if ((m = /^you have exactly (\d+) life$/.exec(s))) return { is: 'and', of: [{ is: 'life', min: +m[1] }, { is: 'lifeAtMost', min: +m[1] }] }; if (/^you(?:'ve)? committed a crime this turn$/.test(s)) return { is: 'criminal' }; if (/^a (?:creature|permanent)(?: you controlled)? left the battlefield(?: under your control)? this turn$/.test(s)) return { is: 'revolt' };
  if (s === 'REFIT') return { is: 'fitted' };
  if (s === '~ is attacking alone' || s === "it's attacking alone") return { is: 'solo' }; if (/^another creature died this turn$/.test(s)) return { is: 'died' }; if (s === "it's not your turn") return { is: 'notYourTurn' };
  if (s === "it's an instant or sorcery spell") return { is: 'piece', filter: { types: ['instant', 'sorcery'] } };
  return;
}

const JACE = '−1: Surveil 1.\n−3: Draw a card.';
let jace: Piece | undefined;
const walker = (): Piece => (jace ??= { ...creatureToken('Jace', 0, ''), kind: 'walker', printedColors: 2, subtypes: ['Jace'], phantom: true, loyalty: 0, prog: read({ name: '~', type: 'Token Planeswalker — Jace', mana: '', text: JACE, loyalty: '0' } as Card) });

const HALF = /^(you|defending player|target player|target opponent|each opponent|each player|that player) mills? half (?:their|your) library, rounded (up|down)$/;
const WHOM = { you: 'you', 'defending player': 'that', 'that player': 'that', 'target player': 'opp', 'target opponent': 'opp', 'each opponent': 'opps', 'each player': 'each' } as const;
/** Everything one of the other rules makes of a line, added to what's there already. */
function join(l: string, out: Script, c: Card): boolean {
  if (/Instant|Sorcery/.test(c.type)) return false; const a = read({ ...c, text: l, faces: undefined }); if (a.unread.length || a.next || a.chapters || a.x && a.x !== out.x) return false; const had = out as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(a)) { if (k === 'x' || k === 'unread' || (Array.isArray(v) && !v.length)) continue; if (Array.isArray(v) && (Array.isArray(had[k]) || had[k] === undefined)) had[k] = [...((had[k] as unknown[]) ?? []), ...v]; else if (had[k] === undefined) had[k] = v; else if (typeof v === 'number' && k === 'immune') had[k] = (had[k] as number) | v; else return false; }
  return true;
}
/** "protection from Demons and from Dragons": what each part stands for. */
export function shields(s: string): { colors: number; types: string[] } | undefined {
  let colors = 0; const types: string[] = [];
  for (const w of s.split(/,? and from |, from |,? and (?!from)|, /)) { const c = COLOR.indexOf(w); if (c >= 0) { colors |= 1 << c; continue; } if (/^(?:each color|all colors|colored spells)$/.test(w)) { colors |= 31; continue; } if (/^(?:everything|multicolored|monocolored|colored)$/.test(w)) { types.push(w); continue; } const own = /^([A-Z][a-z]+) creatures$/.exec(w); if (own) { types.push(own[1]); continue; } const k = /^(artifact|creature|enchantment|instant|land|planeswalker)s$|^(sorceries)$/.exec(w); if (k) { types.push(k[2] ? 'sorcery' : k[1] === 'planeswalker' ? 'walker' : k[1]); continue; } if (/^[A-Z][a-z]+(?:s|ves|men)$|^[A-Z][a-z]+$/.test(w)) { types.push(singular(w)); continue; } return; }
  return { colors, types };
}
const singular = (w: string) => (({ Elves: 'Elf', Dwarves: 'Dwarf', Wolves: 'Wolf', Werewolves: 'Werewolf', Merfolk: 'Merfolk', Faeries: 'Faerie', Allies: 'Ally', Zombies: 'Zombie', Mercenaries: 'Mercenary' }) as Record<string, string>)[w] ?? w.replace(/s$/, '');

export function effects6(raw: string, ctx: Ctx): Effect[] | undefined {
  const s = raw && cap(raw); let m; const then = (rest: string | undefined, e: Effect[]) => { if (!rest?.trim()) return e; const more = effectsOf(cap(rest.trim()), ctx); return more && [...e, ...more]; };
  if ((m = /^(.+?) ALIKE\.$/s.exec(s))) { const e = effectsOf(m[1], ctx); return e && [{ do: 'alike', then: e }]; }
  if ((m = /^(?:You may look|Look) at the top card of your library\. If it shares a creature type with ~, you may reveal it\. If you do, (.+)$/s.exec(s))) { const e = effectsOf(cap(m[1]), ctx); return e && [{ do: 'kinship', then: e }]; }
  // "…. If five or more mana was spent to cast that spell, … instead."
  if ((m = /^(.+?\.) If (\w+ or more mana was spent to cast (?:that spell|it)|it was kicked), (.+?)( instead)?\.$/s.exec(s))) { const k = conditionOf(m[2]), a = effectsOf(m[1], ctx), b = effectsOf(`${cap(m[3].replace(/^instead /, ''))}.`, ctx); return k && a && b && (m[4] || /^instead /.test(m[3]) ? [{ do: 'if', cond: k, then: b, or: a }] : [...a, { do: 'if', cond: k, then: b }]); }
  if ((m = /^You may ((?:blight|collect evidence) \d+|forage)\. (?:If|When) you do, (.+)$/s.exec(s))) { const cost = costOf(cap(m[1])), e = effectsOf(cap(m[2]), ctx); return cost && e && [{ do: 'pay', cost, then: e }]; }
  if ((m = /^Each player reveals the top card of their library\. For each (nonland|land) card revealed this way, (.+?)\.(?: Then (creatures you control get \+1\/\+1 until end of turn) for each nonland card revealed this way\.)? Then each player draws a card\.$/s.exec(s))) { const e = effectsOf(cap(`${m[2]}.`), ctx), o = m[3] ? effectsOf(cap(`${m[3]}.`), ctx) : undefined; return e && (!m[3] || o) && [{ do: 'parley2', land: m[1] === 'land', then: e, ...(o ? { other: o } : {}) }]; }
  if ((m = /^Exile ~, then return it to the battlefield under (?:your|its owner's) control\.$/.exec(s))) return [{ do: 'blink', on: 'self' }];
  if (/ THIRST$/.test(s)) return [{ do: 'thirst' }]; if (s === "Your life total can't change until end of turn." || s === "Until end of turn, your life total can't change, and permanents you control gain hexproof and indestructible.") return [...(/hexproof/.test(s) ? [{ do: 'pump' as const, p: 0, t: 0, keys: ['hexproof', 'indestructible'], on: { every: { types: ['creature'], who: 'you' as const } } }] : []), { do: 'stasis' }];
  if ((m = /^Return to your hand target (.+?) card in your graveyard with lesser mana value\.$/.exec(s))) { const f = filterOf(`${m[1]} card`); return f && [{ do: 'regrow', filter: { ...f, maxX: { of: 'thatMv', times: 1, plus: -1 } }, n: 1, to: 'hand', tapped: false }]; }
  if ((m = /^You may tap X untapped (.+?) you control\. If you do, (.+)$/s.exec(s))) { const f = filterOf(m[1]), e = f && effectsOf(cap(m[2].replace(/ and deals X damage to the player or planeswalker it's attacking\.$/, '. It deals X damage to target opponent.')), ctx); return f && e && [{ do: 'rally', filter: { ...f, types: ['creature'] }, then: e }]; }
  if (s === 'Each player gains control of all creatures they own.') return [{ do: 'homecoming' }]; if ((m = /^Choose up to (two|three) creatures, then destroy the rest\.$/.exec(s))) return [{ do: 'doom', n: num(m[1]) }];
  if (/^Destroy all creatures with power greater than target creature's power\.$/.test(s)) return [{ do: 'fell' }]; if (/^Exile the top card of your library\. You may put that card into your hand unless it has the same name as another card exiled this way\. Repeat this process/.test(s)) return [{ do: 'pact' }];
  if ((m = /^(.+?\.) Then if you have the city's blessing, for each token you control that entered this turn, create a token that's a copy of it\.$/s.exec(s))) { const a = effectsOf(m[1], ctx); return a && [...a, { do: 'if', cond: { is: 'blessing' }, then: [{ do: 'litter' }] }]; }
  if ((m = /^Mill (\w+) cards\. Then (you may pay .+?\. If you do, )?(you may )?put an? ((?:.+? )?card) from among (?:those cards|them|the milled cards) into your hand\.$/s.exec(cap(s)))) { const f = m[4] === 'card' ? { types: ['card'] } : filterOf(m[4]), n = num(m[1]), c = m[2] ? costOf(cap(m[2].replace(/^you may pay /, '').replace(/\. If you do, $/, '').replace(/, pay /, ', Pay '))) : undefined, g: Effect[] | undefined = f && [{ do: 'glean', n, filter: f }]; return g && n > 0 && !(m[2] && !c) ? [{ do: 'mill', n, who: 'you' }, ...(c ? [{ do: 'pay' as const, cost: c, then: g }] : g)] : undefined; }
  if ((m = /^~ deals X damage to any target\. You may cast a spell with mana value X or less from your hand without paying its mana cost\.$/.exec(s))) return [{ do: 'damage', n: { of: 'x', times: 1 }, to: 'any' }, { do: 'freebie', filter: { types: ['card'], maxX: true } }];
  if (/^Choose any target, then choose another target for each time ~ was kicked\. ~ deals X damage to each of them\.$/.test(s)) return [{ do: 'volley', n: { of: 'x', times: 1 }, most: { of: 'kicks', times: 1, plus: 1 }, face: true }];
  if ((m = /^(.+?\.) For each (?:[a-z]+ )*?(?:creature|permanent|land|artifact|enchantment|token|planeswalker)s? (?:destroyed|exiled|put into a graveyard|returned to hand) this way, its (?:controller|owner) (.+)$/s.exec(s))) { const a = effectsOf(m[1], ctx), v = m[2].replace(/^creates /, 'create ').replace(/^(draw|gain|lose|sacrifice|discard|mill|investigate|manifest)s?\b/, '$1').replace(/^may search their library for a basic land card, put (?:it|that card) onto the battlefield tapped(?:, then shuffle)?\.( Then .+)?$/, 'search your library for a basic land card, put it onto the battlefield tapped, then shuffle.'), b = /\bits?\b|that/.test(v.replace(/put it onto/, '')) ? undefined : effectsOf(cap(v), ctx); return a && b && a.some((e) => ['destroy', 'exile', 'bounce'].includes(e.do)) ? [...a, { do: 'amends', then: b }] : undefined; }
  if ((m = /^(.+?\.) For each ((?:nontoken |token )?(?:creature|permanent|land|artifact|enchantment|planeswalker)(?: card)?) (?:destroyed|exiled|put into a graveyard|returned to hand) this way, (?:you )?((?:create|draw|gain|you|put|investigate|add|~|each)\b.+)$/s.exec(s))) { const a = effectsOf(m[1], ctx), f = filterOf(m[2]), b = /\bit\b|that/.test(m[3]) ? undefined : effectsOf(cap(m[3]), ctx); return a && f && b ? [...a, { do: 'tolls', filter: f, then: b }] : undefined; }
  if ((m = /^Each player chooses an? (?:creature|creature or planeswalker) they control(?:\. Destroy the rest\.|, then sacrifices the rest\.)( .+)?$/s.exec(s))) return then(m[1], [{ do: 'spare', n: 1, how: /Destroy/.test(s) ? 'destroy' : 'sacrifice' }]);
  if ((m = /^Choose up to (one|two|three) creatures?(?:\. Destroy|, then destroy) the rest\.$/.exec(s))) return [{ do: 'doom', n: num(m[1]) }];
  if ((m = /^You may (.+?) or (.+?)\. If you do, (.+)$/s.exec(s)) && !/, | and /.test(m[1])) { const a = costOf(cap(m[1].replace(/^pay (?=\{)/, ''))), b = a && costOf(cap(m[2].replace(/^pay (?=\{)/, ''))), e = b && effectsOf(cap(m[3]), ctx); return a && b && e && !a.x && !b.x ? [{ do: 'choose', modes: [[{ do: 'pay', cost: a, then: e }], [{ do: 'pay', cost: b, then: e }]], n: 1, upTo: true }] : undefined; }
  // The better version of something, when a condition is met.
  if ((m = /^(.+?\.) (?:[A-Z][\w' ]* — )?(?:If ([^,]+), )?((?:instead )?[^.]+?)( instead)?(?: if ([^.]+?))?\.$/s.exec(s)) && (m[4] || /^instead /.test(m[3])) && !!m[2] !== !!m[5]) {
    const k = conditionOf((m[2] ?? m[5]).replace(/ as you cast ~$/, '')), now = m[3].replace(/^instead /, ''), was = m[1].split(/(?<=\.) /), a = k && effectsOf(m[1], ctx), swap = k && !/\b(?:that|it|them|those|they|its)\b/i.test(now) ? effectsOf(`${cap(now)}.`, ctx) : undefined;
    if (k && a && swap && /"is":"(?:piece|tookIs|tookMine)"/.test(JSON.stringify(k))) {
      // What the target is has to be known first, so it's chosen first.
      const e = a[0] as { on?: On; to?: On }, on = [e.on, e.to].find((o) => typeof o === 'object' && 'target' in o); if (!on) return [{ do: 'if', cond: k, then: swap, or: a }]; if (/took/.test(JSON.stringify(k))) return;
      const fix = (es: Effect[]) => es.map((x) => { const y = x as { on?: On; to?: On }, hit = (o?: On) => typeof o === 'object' && 'target' in o; return { ...x, ...(hit(y.on) ? { on: 'that' } : {}), ...(hit(y.to) ? { to: 'that' } : {}) } as Effect; });
      return [{ do: 'aim', on: on as On }, { do: 'if', cond: k, then: fix(swap), or: fix(a) }];
    }
    if (k && a && swap) return [{ do: 'if', cond: k, then: swap, or: a }];
    if (k && a) for (let i = was.length - 1; i >= 0; i--) { const t = rewrite(was[i], now); if (!t) continue; const b = effectsOf([...was.slice(0, i), t, ...was.slice(i + 1)].join(' '), ctx); if (b) return [{ do: 'if', cond: k, then: b, or: a }]; }
  }
  // An ability word in front of a sentence says nothing by itself.
  if (ctx.spell && (m = /^(?!Choose|Spree|Flashback)[A-Z][\w' ]{2,24} — ([A-Z~].+)$/s.exec(s))) { const e = effectsOf(m[1], ctx); if (e) return e; }
  if ((m = /^When you next cast an? (.+?) spell this turn, (?:that creature enters with an? additional \+1\/\+1 counter on it|it gains haste until end of turn)\.$/.exec(s))) { const f = filterOf(m[1]); return f && [{ do: 'vigil', triggers: [{ on: 'enters', who: 'you', filter: { ...f, who: 'you' }, once: true, effects: [/haste/.test(s) ? { do: 'pump', p: 0, t: 0, keys: ['haste'], on: 'that' } : { do: 'counters', n: 1, on: 'that' }] }] }]; }
  if ((m = /^[Ff]or each (?:player|opponent), (exile|destroy|tap|goad|gain control of) (?:up to one )?(?:other )?target (.+?) that player controls( until ~ leaves the battlefield| for as long as (?:you control ~|~ remains on the battlefield)| until end of turn)?\.( .+)?$/s.exec(s)) && !(m[1] === 'gain control of' && / as long /.test(m[3] ?? '')) && !/planeswalkers/.test(m[2])) { const f = filterOf(m[2]), brief = m[1] === 'gain control of' && m[3] === ' until end of turn', rest = brief ? (m[4] ?? '').replace(/^ Untap (?:those creatures|them)\. (?:They|Those creatures) gain haste until end of turn\./, '') : m[4]; return f && then(rest?.replace(/^ Goad (?:those creatures|them)\./, ''), [{ do: 'apiece', filter: { ...f, who: 'opp' }, how: m[3] === ' until ~ leaves the battlefield' ? 'until' : m[1] === 'gain control of' ? brief ? 'borrow' : 'steal' : m[1] as 'exile' }, ...(/^ Goad /.test(rest ?? '') ? [{ do: 'apiece' as const, filter: { ...f, who: 'opp' as const }, how: 'goad' as const }] : [])]); }
  if ((m = /^Choose one at random —\s*((?:• .+(?:\n|$))+)$/s.exec(s))) { const all = m[1].split('\n').filter(Boolean).map((l) => effectsOf(l.replace(/^• (?:[A-Z][\w'! ]+ — )?/, '').trim(), ctx)); return all.length > 1 && all.every((e) => e) ? [{ do: 'fortune', modes: all as Effect[][] }] : undefined; }
  if ((m = /^Each (player|opponent) loses (\d+) life for each (.+? card) in (?:their|that player's) graveyard\.$/.exec(s))) { const f = filterOf(m[3]); return f && [{ do: 'tax', filter: f, times: +m[2], all: m[1] === 'player', lose: true, grave: true }]; }
  // A reflexive "When you do" after something that isn't optional always happens.
  if ((m = /^([A-Z][^.]+\.) When you do, (.+)$/s.exec(s)) && !/^(?:You may|If|Pay)\b/.test(m[1])) { const a = effectsOf(m[1], ctx), b = a && effectsOf(cap(m[2]), ctx); return a && b ? [...a, ...b] : undefined; }
  // Triggers that last until the turn is over.
  if ((m = /^(.+?\.) ((?:Whenever|When) [^.]+ this turn, .+|Until end of turn, (?:whenever|when) .+)$/s.exec(s)) && !/\b(?:that creature|it|those)\b/.test(m[2].split(',')[0])) { const a = effectsOf(m[1], ctx), b = a && effects6(m[2], ctx); if (a && b) return [...a, ...b]; }
  if ((m = /^(?:Until end of turn, )?([Ww]hen(?:ever)?) (.+?)( this turn)?, (.+)$/s.exec(s)) && (m[3] || /^Until/.test(s)) && !/\bnext\b/.test(m[2])) { const t = triggerOf(`Whenever ${m[2]}, ${m[4]}`); return t && !t.some((x) => x.host) ? [{ do: 'vigil', triggers: t }] : undefined; }
  { const e = lending(s, ctx); if (e) return e; }
  // Rules that hold for a while.
  if (((m = /^Until (end of turn|your next turn), (.+)$/s.exec(s)) || (m = /^((?!Until)[A-Z][^."]+?) (until your next turn|this turn)( .+?)?\.$/.exec(s))) && !/\btarget\b|\bthat (?:creature|permanent|spell|card)\b|\bthose\b|\bnext\b(?! turn)/.test(s)) {
    const lead = /^Until /.test(s), t = lead ? cap(m[2]) : `${m[1]}${m[3] ?? ''}.`, prog = read({ name: '~', type: 'Enchantment', mana: '', text: t } as Card), next = /your next turn/.test(lead ? m[1] : m[2]);
    if (!prog.unread.length && (prog.statics.length || (next && prog.triggers.length)) && !prog.actives.length && !/"self":true|"on":"self"/.test(JSON.stringify([prog.statics, prog.triggers]))) return [{ do: 'decree', prog, ...(next ? { next } : {}) }];
  }
  if ((m = /^(?:You may t|T)ap (?:it|~)\. (?:When|If) you do, (.+)$/s.exec(s))) { const e = effectsOf(cap(m[1]), ctx); return e && [{ do: 'tap', on: 'self' }, ...e]; }
  if ((m = /^(?:~|It) deals (\d+|X) damage to each of up to (four|five|six|ten|X) (target creatures(?: and\/or planeswalkers)?|targets)\.( .+)?$/s.exec(s))) { const x: Amount = { of: 'x', times: 1 }; return then(m[4], [{ do: 'volley', n: m[1] === 'X' ? x : +m[1], most: m[2] === 'X' ? x : num(m[2]), face: m[3] === 'targets' }]); }
  if ((m = /^Airbend (.+?)\.( .+)?$/s.exec(s))) { const on = m[1] === 'any number of other target nonland permanents you control' ? undefined : onOf(m[1].replace(/ or spell$/, '')); return on && then(m[2], [{ do: 'airbend', on }]); }
  return;
}

/** "Until end of turn, target creature gets +2/+0 and gains "…"." */
function lending(s: string, ctx: Ctx): Effect[] | undefined {
  const lead = /^Until (?:end of turn|your next turn), /.test(s), body = cap(s.replace(/^Until (?:end of turn|your next turn), /, '')), m = /^((?:It|~|That creature|Those creatures|Each creature|(?:Up to \w+ |Any number of |Another |All |Other )?(?:other )?(?:[Tt]arget )?[^".]*?)) ((?:each )?(?:gets?|gains?|has|have)\b[^".]*?)??"([^"]+?)"( until end of turn)?\.?(?: (.+))?$/s.exec(body); if (!m || !m[2] || !/(?:gains?|and|,)\s*$/.test(m[2])) return;
  const prog = given6(m[3]); if (!prog) return; const who = m[1], brief = lead || !!m[4], mid = m[2].replace(/^each /, '').replace(/(?:,? and |, |\s)?(?:gains?)?\s*$/, '').replace(/^gains? *$/, '').trim(), out: Effect[] = [];
  const on: On | undefined = /^(?:It|That creature|Those creatures)$/.test(who) ? 'that' : who === '~' ? 'self' : /[Tt]arget/.test(who) ? onOf(low(who)) : ((f) => f && { every: f })(filterOf(/^[A-Z][a-z]+s?\b/.test(who) && !/^(?:Creatures?|Each|All|Other|Attacking|Permanents|Artifacts?|Colorless|Lands?)\b/.test(who) ? who : low(who)));
  if (!on || (!brief && on !== 'self' && on !== 'that')) return; let to = on;
  if (mid) { const e = effectsOf(`${who} ${mid}${brief ? ' until end of turn' : ''}.`, ctx); if (!e) return; out.push(...e); if (typeof on === 'object' && 'target' in on && on.upTo === 1) to = 'that'; else if (typeof on === 'object' && 'target' in on) return; }
  const back = /^When ~ dies, return it to the battlefield( tapped)? under its owner's control\.$/.exec(m[3]); out.push(back && brief ? { do: 'cheat', on: to, tapped: !!back[1], plus: 0 } : { do: 'lend', on: to, prog, ...(brief ? {} : { ever: true }) });
  if (m[5]) { const more = effectsOf(cap(m[5]), ctx); if (!more) return; out.push(...more); } return out;
}
/** Abilities given to something else. */
export function given6(text: string): Script | undefined {
  const a = read({ name: '~', type: 'Creature', mana: '', text } as Card); if (a.unread.length || a.spell.length || a.next || a.chapters || a.counters !== undefined || a.clone || a.wear) return;
  return a.triggers.length || a.actives.length || a.statics.length || a.keywords.length ? a : undefined;
}

export function clauses6(s: string, _ctx: Ctx, quantity: (t: string) => Amount | undefined): Effect[] | undefined {
  let m;
  if ((m = /^for each opponent, (?:you )?create an? (.+)$/.exec(s))) { const e = effectsOf(`Create a ${m[1]}.`, _ctx); return e?.length === 1 && (e[0].do === 'token' || e[0].do === 'make') ? [{ ...e[0], n: { of: 'opponents', times: 1 } }] : undefined; }
  if ((m = /^you and target opponent each create an? (.+)$/.exec(s))) { const e = effectsOf(`Create a ${m[1]}.`, _ctx), k = e?.length === 1 ? e[0] : undefined; return k && (k.do === 'token' || k.do === 'make' || k.do === 'gadget') ? [k, { ...k, who: 'opp' }] : undefined; }
  if ((m = /^put your choice of (.+?) counter on (it|~|that creature|target creature(?: you control)?)$/.exec(s))) { const on = m[2] === '~' ? 'self' as const : /^target/.test(m[2]) ? onOf(m[2]) : 'that' as const, ks = m[1].replace(/\ban? /g, '').replace(/ counter/g, '').split(/, (?:or )?| or /); return on && ks.every((k) => keysOf(k)) ? [{ do: 'choose', modes: ks.map((key) => [{ do: 'mark' as const, key, on }]), n: 1, upTo: false }] : undefined; }
  if ((m = /^put an? ([a-z ]+?) counter on (each of them|a creature you control)$/.exec(s)) && keysOf(m[1])) return [{ do: 'mark', key: m[1], on: m[2][0] === 'e' ? { every: creature({ who: 'you', other: true }) } : { target: creature({ who: 'you' }), upTo: 1 } }];
  if ((m = /^target creature you control deals damage equal to its power to each opponent$/.exec(s))) return [{ do: 'aim', on: onOf('target creature you control')! }, { do: 'damage', n: { of: 'thatPower', times: 1 }, to: 'opps' }];
  if ((m = /^(?:target creature you control|that creature|it|~|enchanted creature|equipped creature) fights (?:up to one )?(?:another |other )*target (.+)$/.exec(s))) { const f = filterOf(m[1].replace(/^other /, '')); return f && [{ do: 'fight', on: { target: { ...f, who: 'opp' }, upTo: 1, optional: true } }]; }
  if ((m = /^add ((?:\{[WUBRG]\}){2,5})$/.exec(s)) && new Set(m[1].match(/\{.\}/g)).size > 1) return [{ do: 'mana', colors: [...m[1].matchAll(/\{(.)\}/g)].map((k) => 1 << 'WUBRG'.indexOf(k[1])), any: 0, n: 1 }];
  if ((m = /^attach (?:it|~|this Equipment) to (?:up to one )?(that creature|it|target .+|a creature you control)$/.exec(s))) { if (/^(?:that creature|it)$/.test(m[1])) return [{ do: 'strap', that: true }]; const f = filterOf(m[1].replace(/^(?:target|a) /, '')); return f && f.types.every((t) => t === 'creature' || t === 'permanent') ? [{ do: 'strap', filter: f }] : undefined; }
  if ((m = /^create your choice of (.+)$/.exec(s))) { const all = m[1].split(/, (?:or )?| or /).map((t) => effectsOf(`Create ${t}.`, _ctx)); return all.every((e) => e) ? [{ do: 'choose', modes: all as Effect[][], n: 1, upTo: false }] : undefined; }
  if ((m = /^(?:~|it) deals (\d+|X) damage to (?:that (?:artifact|creature|permanent|land|enchantment|spell|planeswalker)|its)(?:'s)? (?:controller|owner)$/.exec(s)) || (m = /^that spell's controller loses (\d+) life$/.exec(s))) { const n = quantity(m[1]); return n === undefined ? undefined : [{ do: 'lose', n, who: /spell/.test(s) ? 'that' : 'controller' }]; }
  if (/^(?:target opponent|an opponent|target opponent chosen at random) gains control of (?:~|it)$/.test(s)) return [{ do: 'handOver' }]; if (/^(?:~|it) becomes prepared$/.test(s)) return [{ do: 'prep' }];
  if ((m = /^(target player|that player|each opponent) loses the game$/.exec(s))) return [{ do: 'smite', who: m[1][0] === 't' && m[1][1] === 'a' ? 'opp' : m[1] === 'that player' ? 'that' : 'opps' }];
  if ((m = /^you gain life equal to (target creature(?: .+?)?)'s (power|toughness)$/.exec(s))) { const on = onOf(m[1]); return on && [{ do: 'aim', on }, { do: 'gain', n: { of: m[2] === 'power' ? 'thatPower' : 'thatTough', times: 1 }, who: 'you' }]; }
  if ((m = /^exile (?:up to )?(two|three|four|five) target cards from (?:a single graveyard|graveyards|a graveyard|target player's graveyard|an opponent's graveyard|target opponent's graveyard)$/.exec(s))) return [{ do: 'graveExile', who: 'opp', many: num(m[1]) }];
  if ((m = /^return (up to )?X (target .+? cards?) from your graveyard to (your hand|the battlefield(?: tapped)?)$/.exec(s))) { const e = effectsOf(`Return ${m[2].replace(/cards$/, 'card')} from your graveyard to ${m[3]}.`, _ctx), n = quantity('X'); return e && n !== undefined ? [{ do: 'encore', n, then: e }] : undefined; }
  if ((m = /^put (?:those|its|its \+1\/\+1) counters on ((?:up to one )?(?:another )?target creature(?: you control)?)$/.exec(s))) { const on = onOf(m[1].replace('another ', '')); return on && [{ do: 'counters', n: { of: 'selfCounters', times: 1 }, on }]; }
  if ((m = /^(~|it|enchanted creature|target creature) gets \+(\d)\/-\2 or -\2\/\+\2 until end of turn$/.exec(s))) { const on = m[1] === '~' ? 'self' as const : m[1] === 'it' ? 'that' as const : /ench/.test(m[1]) ? 'host' as const : onOf(m[1]), k = +m[2]; return on && [{ do: 'choose', modes: [[{ do: 'skew', p: k, t: -k, keys: [], on }], [{ do: 'skew', p: -k, t: k, keys: [], on }]], n: 1, upTo: false }]; }
  if ((m = /^(sacrifice|exile) (?:~|it) unless you (.+)$/.exec(s))) { const cost = costOf(cap(m[2].replace(/^pay (?=\{)/, ''))); return cost && !cost.x && !cost.tap && !cost.sacSelf ? (m[1] === 'exile' ? [{ do: 'lest', cost, or: [{ do: 'exile', on: 'self' }] }] : [{ do: 'echo', cost, every: true }]) : undefined; }
  if (/^prevent all (?:combat )?damage that would be dealt (?:to (?:you|players|you and creatures you control|you and permanents you control) |by (?:attacking creatures|unblocked creatures|creatures|creatures your opponents control|non-[A-Z]\w+ creatures) )?this turn(?: by (?:attacking )?creatures(?: your opponents control)?)?$/.test(s) || /^prevent all combat damage that would be dealt this turn by (?:unblocked|attacking|non-[A-Z]\w+) creatures$/.test(s)) return [{ do: 'fog' }];
  if (/^move a \+1\/\+1 counter from ~ onto target creature$/.test(s)) return [{ do: 'if', cond: { is: 'grown', min: 1 }, then: [{ do: 'counters', n: -1, on: 'self' }, { do: 'counters', n: 1, on: { target: creature({ who: 'you', other: true }), upTo: 1 } }] }];
  if ((m = /^(destroy|exile|return) (target .+?) and all other (?:[a-z]+) with the same name as that [a-z]+(?: to their owners' hands)?$/.exec(s))) { const on = onOf(m[2]); return on && [{ do: 'namesakes', on, how: m[1] === 'return' ? 'bounce' : m[1] as 'exile' }]; }
  if ((m = /^exchange control of (two target creatures|~ and target (?:creature|nonland permanent|creature an opponent controls)|target creature you control and target creature (?:an opponent controls|you don't control))$/.exec(s))) return [{ do: 'trade', ...(m[1][0] === '~' ? { self: true } : {}) }];
  if (/^(?:two target players exchange life totals|you exchange life totals with target (?:player|opponent)|exchange life totals with target (?:player|opponent))$/.test(s)) return [{ do: 'lifeSwap' }];
  if (/^each player returns (?:all|each) creature cards? from their graveyard to the battlefield$/.test(s)) return [{ do: 'revel', all: true }];
  if ((m = /^each player may discard their hand and draw (\w+) cards$/.exec(s)) && num(m[1]) > 0) return [{ do: 'refill', n: num(m[1]) }];
  if ((m = /^(?:~|it) deals (\d+) damage to target player and each creature(?: and planeswalker)? (?:they control|that player controls)$/.exec(s))) return [{ do: 'focus', then: [{ do: 'damage', n: +m[1], to: 'opp' }, { do: 'damage', n: +m[1], to: { every: creature({ who: 'opp' }) } }] }];
  if ((m = /^empower (?:Jace|~) (\w+)$/.exec(s))) { const n = quantity(m[1]); return n === undefined ? undefined : [{ do: 'jace', n, card: walker() }]; }
  if (s === 'recruit' || s === 'you recruit') return [{ do: 'recruit' }]; if (s === 'recruit twice') return [{ do: 'recruit' }, { do: 'recruit' }];
  if ((m = /^suspect (.+)$/.exec(s))) { const on = m[1] === 'it' || m[1] === 'that creature' ? 'that' as const : m[1] === '~' ? 'self' as const : onOf(m[1]); return on && [{ do: 'suspect', on }]; }
  if ((m = /^detain (each )?(.+)$/.exec(s))) { const on = m[1] ? ((f) => f && { every: f })(filterOf(m[2])) : onOf(m[2].replace(/creatures your opponents control/, 'creatures an opponent controls')); return on && [{ do: 'pin', on }]; }
  if ((m = HALF.exec(s))) return [{ do: 'mill', n: 0, who: WHOM[m[1] as 'you'], half: m[2] as 'up' }];
  if ((m = /^(target creature you control|~|it) deals damage equal to its power to any target$/.exec(s))) return [...(m[1] === '~' || m[1] === 'it' ? [] : [{ do: 'aim' as const, on: onOf(m[1])! }]), { do: 'damage', n: { of: m[1] === '~' ? 'selfPower' : 'thatPower', times: 1 }, to: 'any' }];
  if ((m = /^(~|it|target creature(?: you control)?|equipped creature|enchanted creature) gains your choice of (.+?) until end of turn$/.exec(s))) { const on = m[1] === '~' ? 'self' as const : m[1] === 'it' ? 'that' as const : /ed creature/.test(m[1]) ? 'host' as const : onOf(m[1]), ks = m[2].split(/, (?:or )?| or /).map((k) => keysOf(k)); return on && ks.every((k) => k) ? [{ do: 'choose', modes: ks.map((k) => [{ do: 'pump' as const, p: 0, t: 0, keys: k!, on }]), n: 1, upTo: false }] : undefined; }
  if (/^its controller investigates$/.test(s)) return [{ do: 'make', what: 'Clue', n: 1, who: 'controller' }];
  if ((m = /^(proliferate|investigate|manifest dread|the Ring tempts you|venture into the dungeon|earthbend \d|roll a d6|bolster \d) (\w+) times(?:, where X is (.+))?$/.exec(s))) { const n = m[3] ? amountOf(m[3]) : quantity(m[2]), e = effectsOf(cap(`${m[1]}.`), _ctx); return n !== undefined && e ? [{ do: 'encore', n, then: e }] : undefined; }
  if ((m = /^gain control of (?:all|each) (.+)$/.exec(s)) && !/until|for as long|target|this way|you own/.test(m[1])) { const f = filterOf(m[1]); return f && [{ do: 'annexAll', filter: { ...f, who: 'opp' } }]; }
  if ((m = /^(destroy|exile) (four|five|six) target (.+)$/.exec(s))) { const f = filterOf(m[3].replace(/s$/, '')) ?? filterOf(m[3]); return f && [{ do: m[1] as 'destroy', on: { target: f, upTo: num(m[2]) } }]; }
  if ((m = /^put (all|each|target|up to one target) (.+?) on the bottom of (?:its|their) owners?'?s? librar(?:y|ies)$/.exec(s)) && !/ card/.test(m[2])) { const f = filterOf(m[2]); return f && [{ do: 'sweepUnder', on: /target/.test(m[1]) ? { target: f, upTo: 1, optional: /up/.test(m[1]) } : { every: f } }]; }
  if ((m = /^(.+?) phases? out$/.exec(s))) { const w = m[1], on = w === '~' ? 'self' as const : w === 'that creature' || w === 'it' ? 'that' as const : /^any number of (?:other )?target /.test(w) ? ((f) => f && { every: f })(filterOf(w.replace(/^any number of (other )?target /, '$1'))) : /^(?:all|each) /.test(w) ? ((f) => f && { every: f })(filterOf(w.replace(/^(?:all|each) /, ''))) : onOf(w); return on && [{ do: 'phase', on }]; }
  if (/^tap enchanted creature and remove all counters from it$/.test(s)) return [{ do: 'tap', on: 'host' }, { do: 'bare', on: 'host' }]; if ((m = /^remove all counters from (.+)$/.exec(s))) { const on = m[1] === '~' ? 'self' as const : /^(?:it|that creature)$/.test(m[1]) ? 'that' as const : onOf(m[1]); return on && [{ do: 'bare', on }]; }
  if ((m = /^(.+?) (gains?) ((?:firebending|afterlife|annihilator|afflict|mobilize|bushido|toxic|melee|exalted|extort|myriad|mentor|training|cascade)(?: \d+)?) until end of turn$/.exec(s))) { const prog = given6(cap(m[3])), on = m[1] === '~' ? 'self' as const : m[1] === 'it' ? 'that' as const : /target/.test(m[1]) ? onOf(m[1]) : ((f) => f && { every: f })(filterOf(m[1])); return prog && on ? [{ do: 'lend', on, prog }] : undefined; }
  if (/^each player's life total becomes the (?:lowest life total among all players|number of creatures they control)$/.test(s)) return [{ do: 'levelLife', to: /lowest/.test(s) ? 'lowest' : 'bodies' }];
  if ((m = /^(?:~|it) deals X damage to (target creature and each other creature that shares a color with it)$/.exec(s))) return;
  return;
}

export function statics6(line: string): Static[] | undefined {
  let s = line.trim().replace(/^[A-Z][\w' -]*? — /, ''), cond: Condition | undefined, m; if ((m = /^As long as (.+?), (.+)$/.exec(s))) { cond = conditionOf(m[1]); if (!cond) return; s = cap(m[2]); } const more = cond ? { cond } : {};
  if (s === 'During your turn, ~ is also a creature.') return; if (s === 'TOKENS FOR ALL.') return [{ rule: 'tokensAll', ...more }]; if (s === 'COUNTERS FOR ALL.') return [{ rule: 'countersAll', ...more }];
  if (s === "If damage would be dealt to you, prevent that damage." || s === 'Prevent all damage that would be dealt to you.') return [{ rule: 'spared', ...more }]; if (s === "Damage can't be prevented.") return [{ rule: 'sureHit', ...more }]; if (s === "Your life total can't change.") return [{ rule: 'stasis', ...more }]; if (s === "Players can't activate planeswalkers' loyalty abilities.") return [{ rule: 'noLoyalty', ...more }];
  if (/^Your opponents play with their hands revealed\.$|^Players play with their hands revealed\.$/.test(s)) return [{ rule: 'seen', ...more }]; if (s === 'If a player would gain life, that player gains no life instead.') return [{ rule: 'noGainAll', ...more }];
  if ((m = /^(.+?) can't be blocked except by (.+)\.$/.exec(s)) && !/^(?:~|Enchanted|Equipped)/.test(m[1])) { const a = filterOf(low2(m[1])), b = filterOf(low2(m[2])); return a && b && [{ filter: a, only: [b], ...more }]; }
  if ((m = /^Creatures with (flying|power \d or less) can't block creatures you control\.$/.exec(s))) { const f = filterOf(`creatures with ${m[1]}`); return f && [{ filter: creature({ who: 'you' }), bar: f, ...more }]; }
  if ((m = /^~ gets ([+-])X\/([+-])X, where X is (.+)\.$/.exec(s))) { const a = amountOf(m[3]); if (a === undefined || typeof a === 'number') return; const by = (k: string): Amount => ({ ...a, times: a.times * (k === '-' ? -1 : 1) }); return [{ self: true, p: by(m[1]), t: by(m[2]), ...more }]; }
  if ((m = /^(~|.+?) (?:has|have) protection from (.+)\.$/.exec(s)) && !/chosen|your opponents/.test(m[2])) { const k = shields(m[2]), who = /^(?:Enchanted|Equipped) creature$/.test(m[1]) ? { host: true } : m[1] === '~' ? { self: true } : ((f) => f && { filter: f })(filterOf(low2(m[1]))); return !k || !who || ('host' in who && !k.types.length) ? undefined : [{ ...who, ...(k.colors ? { shelter: k.colors } : {}), ...(k.types.length ? { bans: k.types } : {}), ...more }]; }
  if ((m = /^(~|.+?) (?:has|have) ([a-z]+(?: \d+)?|ward \{\d\})\.$/.exec(s)) && !/^(?:(?:Enchanted|Equipped) (?:creature|permanent|land|artifact)|Commander|Spells?)\b|spells|cards/.test(m[1])) { const w = /^ward \{(\d)\}$/.exec(m[2]); if (w) { const f = m[1] === '~' ? undefined : filterOf(low2(m[1])); return m[1] === '~' || f ? [{ ...(f ? { filter: f } : { self: true }), ward: +w[1], ...more }] : undefined; } const g = given6(cap(m[2])), f = m[1] === '~' ? undefined : filterOf(low2(m[1])); if (g && (m[1] === '~' || f)) return [{ ...(f ? { filter: f } : { self: true }), ...(g.ward ? { ward: g.ward } : { grants: g }), ...more }]; }
  if ((m = /^(Planeswalkers|.+? planeswalkers) you control have ((?:"\[[^"]+"(?: and )?)+)$/.exec(s))) { const f = filterOf(low2(`${m[1]} you control`)), a = read({ name: '~', type: 'Planeswalker', mana: '', text: [...m[2].matchAll(/"([^"]+)"/g)].map((q) => q[1].replace(/^\[([^\]]+)\]/, '$1')).join('\n'), loyalty: '1' } as Card); return f && !a.unread.length && a.loyalty.length ? [{ filter: f, grants: a, ...more }] : undefined; }
  if ((m = /^((?:All |Each |Other )?.+?) (?:have|has) "\{T\}: Add (\{[WUBRGC]\}(?: or \{[WUBRG]\})?|one mana of any color)\."$/.exec(s))) { const fs = m[1].replace(/^(?:All|Each) /, '').split(/(?<=^land) and (?=[A-Z])/).map((w) => filterOf(low2(/ you control$/.test(w) || !/ you control/.test(m![1]) ? w : `${w} you control`))); return fs.every((f) => f) ? fs.map((f) => ({ filter: f!, tapFor: /any/.test(m![2]) ? 31 : [...m![2].matchAll(/\{(.)\}/g)].reduce((n, k) => n | (k[1] === 'C' ? 32 : 1 << 'WUBRG'.indexOf(k[1])), 0), ...more })) : undefined; }
  if (/^(?:Any player|Each player|Players) may cast (?:.+ )?spells as though they had flash\.$/.test(s)) return [{ rule: 'flashAll', ...more }];
  if ((m = /^(?:Prevent|prevent) all (combat |noncombat )?damage that would be dealt to (and dealt by )?(.+?)\.$/.exec(s)) && !/this turn|source/.test(s)) {
    const keys = [...(m[1] === 'noncombat ' ? [] : ['unhurt']), ...(m[1] === 'combat ' ? [] : ['untouched']), ...(m[2] ? ['harmless'] : [])], you = /^you and /.test(m[3]), who = m[3].replace(/^you and /, ''); if (you && m[1]) return;
    const f = who === '~' || /^(?:enchanted|equipped) creature$/.test(who) ? undefined : filterOf(low2(cap(who))); if (who !== '~' && !f && !/^(?:enchanted|equipped)/.test(who)) return; return [{ ...(f ? { filter: f } : who === '~' ? { self: true } : { host: true }), keys, ...more }, ...(you ? [{ rule: 'spared' as const, ...more }] : [])];
  }
  if ((m = /^((?:All |Each |Other )?.+?) gets? ([+-])(\d+|X)\/([+-])(\d+|X)(?:, where X is (.+))?\.$/.exec(s)) && !/^(?:~|Enchanted creature|Equipped creature|Enchanted permanent)\b|enchanted player/.test(m[1])) { const f = filterOf(low2(m[1])), a = m[6] ? amountOf(m[6]) : undefined; if (!f || (/X/.test(m[3] + m[5]) && (a === undefined || typeof a === 'number'))) return; const by = (g: string, n: string): Amount => (n === 'X' ? { ...(a as Exclude<Amount, number>), times: (a as { times: number }).times * (g === '-' ? -1 : 1) } : +n * (g === '-' ? -1 : 1)); return [{ filter: f, p: by(m[2], m[3]), t: by(m[4], m[5]), ...more }]; }
  if ((m = /^((?:All |Each |Other )?.+?) (attacks? each (?:combat|turn) if able|can't (?:attack or block|attack|block)|can't be blocked by more than one creature|can't be blocked except by three or more creatures|can't be blocked)\.$/.exec(s)) && !/^(?:~|Enchanted|Equipped)|enchanted player/.test(m[1])) { const f = filterOf(low2(m[1])), v = m[2]; return f && [{ filter: f, keys: /^attack/.test(v) ? ['must attack'] : /more than one/.test(v) ? ['single blocker'] : /three/.test(v) ? ['crowded'] : /be blocked/.test(v) ? ['unblockable'] : [...(/attack/.test(v) ? ["can't attack"] : []), ...(/block$/.test(v) ? ["can't block"] : [])], ...more }]; }
  if ((m = /^Lands you control are (every basic land type|(?:Plains|Islands|Swamps|Mountains|Forests)) in addition to their other (?:land )?types\.$/.exec(s))) return [{ filter: { types: ['land'], who: 'you' }, tapFor: /every/.test(m[1]) ? 31 : 1 << ['Plains', 'Islands', 'Swamps', 'Mountains', 'Forests'].indexOf(m[1]), ...more }];
  if ((m = /^(.+?) spells cost \{(\d)\} (less|more) to cast\.$/.exec(s)) && !/you cast|opponents/.test(s)) { const f = filterOf(`${low2(m[1])} spells`); return f && [{ dearer: { filter: f, n: m[3] === 'less' ? -m[2] : +m[2], all: true }, ...more }]; }
  if (/^If a permanent would be put into a graveyard, exile it instead\.$|^Whenever another card is put into a graveyard from anywhere, exile that card\.$/.test(s)) return [{ rule: 'voidAll', ...more }];
  if (/^You may spend mana as though it were mana of any color\.$/.test(s)) return [{ rule: 'prism', ...more }]; if (/^Whenever you tap a creature for mana, add an additional \{G\}\.$/.test(s)) return [{ rule: 'dorkMana', ...more }];
  if ((m = /^((?:All |Each |Other )?.+?) (?:have|has|gain) "([^"]+)"(?: and "([^"]+)")?$/.exec(s)) && !/^(?:(?:Enchanted|Equipped) (?:creature|permanent|land|artifact|planeswalker)|Commander|Planeswalkers?|Emblem)\b/.test(m[1])) {
    const who = m[1], f = who === '~' ? undefined : filterOf(low2(who)), progs = [m[2], m[3]].filter(Boolean).map((t) => given6(t)); if ((who !== '~' && !f) || progs.some((x) => !x)) return;
    if (progs.some((x) => x!.mana || x!.yields?.length || x!.only)) return; return progs.map((grants) => ({ ...(f ? { filter: f } : { self: true }), grants, ...more }));
  }
  if ((m = /^Enchanted creature can't be blocked except by (.+)\.$/.exec(s))) { const f = filterOf(m[1]); return f && [{ host: true, only: [f], ...more }]; }
  if ((m = /^Creatures enchanted player controls (?:get (-\d+)\/(-\d+)|(attack each combat if able)|lose all abilities and have base power and toughness (\d+)\/(\d+))\.$/.exec(s))) return [{ filter: creature({ who: 'opp' }), prey: true, ...(m[1] ? { p: +m[1], t: +m[2] } : m[3] ? { keys: ['must attack'] } : { base: +m[4], baseT: +m[5], keys: ["can't act"] }), ...more }];
  if ((m = /^If a source would deal damage to enchanted player, it deals double that damage to that player instead\.$/.exec(s))) return [{ dmg: { times: 2, any: true, prey: true }, ...more }];
  return;
}

/** Lower case, unless it's the name of a creature type. */
const low2 = (s: string) => { const w = s.replace(/^(?:All|Each) /, ''); return /^(?:Creatures?|Lands?|Artifacts?|Enchantments?|Permanents?|Tokens?|Other|Another|Nontoken|Legendary|Attacking|Blocking|Tapped|Untapped|White|Blue|Black|Red|Green|Colorless|Multicolored|Nonland|Noncreature|Basic|Nonbasic|Equipped|Enchanted|Modified|Goaded)\b/.test(w) ? low(w) : w; };
const PLOT = /^Enchant (?:(snow|basic) )?(land|Plains|Island|Swamp|Mountain|Forest)( you control)?$/;
/** "Enchanted creature loses all abilities and is a Treefolk with base power and toughness 0/4": everything about whatever it has been turned into. */
function becomes(l: string, out: Script): boolean {
  if (!/^Enchanted (?:creature|permanent) /.test(l) || !/\blose(?:s)? all\b/.test(l)) return false; let said = '';
  let s = l.replace(/^Enchanted (?:creature|permanent) /, '').replace(/\. It (has|loses|can't) /g, ', $1 ').replace(/\.$/, '').replace(/(?:,? and |, )?(?:has |with )?"([^"]+)"/g, (_m, t: string) => { said = t; return ''; }).replace(/ named [A-Z][\w' ]+?(?=$| and | with )/, '');
  s = s.replace(/ in addition to its other (?:colors and )?types/g, ''); const pt = /(?:,? and |, )?(?:it )?(?:has |with )?base power and toughness (\d+)\/(\d+)/.exec(s); if (pt) s = s.replace(pt[0], '');
  s = s.replace(/(?:,? and |, )?(?:it )?loses? all (?:other )?(?:(?:abilities|card types|creature types|colors)(?:, and |, | and )?)+/g, ' , ');
  const keys: string[] = []; let type = '', p = 0, t = 0, still = false;
  for (const part of s.split(/,? and (?=is|has|gets|can't|doesn't)|,/).map((x) => x.trim()).filter(Boolean)) {
    let k;
    if ((k = /^(?:is )?an? (.+)$/.exec(part))) { type = /([A-Z][a-z]+)(?= |$)/.exec(k[1])?.[1] ?? ''; if (/\bland\b/.test(k[1]) || (/\bartifact\b/.test(k[1]) && !/creature/.test(k[1]) && !pt)) still = true; if (/ (?:that|with|for) /.test(k[1])) return false; }
    else if ((k = /^has ([a-z, ]+)$/.exec(part)) && keysOf(k[1])) keys.push(...keysOf(k[1])!);
    else if ((k = /^gets ([+-]\d+)\/([+-]\d+)$/.exec(part))) { p += +k[1]; t += +k[2]; }
    else if (/^can't (?:attack or block|attack|block|become untapped|transform)$/.test(part) || /^doesn't untap during its controller's untap step$/.test(part)) { if (/attack/.test(part)) keys.push("can't attack"); if (/block/.test(part)) keys.push("can't block"); if (/untap/.test(part)) keys.push('frozen'); }
    else return false;
  }
  let prog: Script | undefined; if (said) { prog = read({ name: '~', type: 'Creature', mana: '', text: said } as Card); if (prog.unread.length) return false; if (/Remove a task counter/.test(said)) return false; }
  if (still) keys.push("can't attack", "can't block", 'indestructible');
  const wear = (out.wear ??= { p: 0, t: 0, keys: [], equip: 0 }); wear.p += p; wear.t += t; if (keys.includes('frozen')) wear.keys.push('frozen');
  out.curse = true; out.become = { ...(pt ? { p: +pt[1], t: +pt[2] } : still ? { p: 0, t: 1 } : {}), type: type || 'Creature', text: keys.filter((k) => k !== 'frozen').join('|'), ...(prog ? { prog } : {}) }; return true;
}

/** What an Aura does for the land it's on. */
function tilled(l: string, out: Script): boolean {
  const plot = out.plot!; let m;
  if ((m = /^Whenever enchanted land is tapped for mana, its controller adds an additional (.+)\.$/.exec(l))) {
    const w = m[1]; if (/^(?:\{[WUBRG]\})+$/.test(w)) plot.mana.push(...[...w.matchAll(/\{(.)\}/g)].map((x) => 1 << 'WUBRG'.indexOf(x[1])));
    else if (w === 'one mana of any color') plot.mana.push(31); else if (w === 'two mana in any combination of colors') plot.mana.push(31, 31); else if (w === 'one mana of the chosen color') plot.mana.push(-1); else return false; return true;
  }
  if (/^Enchanted land (?:has (?:shroud|hexproof|indestructible)|is snow|is the chosen color)\.$/.test(l)) return true;
  if (/^Enchanted land is every basic land type in addition to its other types\.$/.test(l)) { plot.wide = true; return true; }
  if ((m = /^Enchanted land has "(.+)"$/.exec(l))) {
    if (m[1] === '{T}: Add one mana of any color.') { plot.wide = true; return true; } if (m[1] === '{T}: Add two mana of any one color.') { plot.mana.push(31); plot.wide = true; return true; }
    const a = read({ name: '~', type: 'Enchantment', mana: '', text: m[1] } as Card); if (a.unread.length || a.actives.length !== 1 || !a.actives[0].cost.tap || a.triggers.length || a.statics.length || /"self"/.test(JSON.stringify(a.actives[0].effects))) return false;
    // Tapping the land for this costs the mana it would have made.
    const x = a.actives[0]; out.actives.push({ ...x, once: true, cost: { ...x.cost, tap: undefined, mana: x.cost.mana + 1 } }); return true;
  }
  return false;
}

export function lines6(l: string, out: Script, c: Card): boolean {
  let m; const aura = /Aura/.test(c.type), spell = /Instant|Sorcery/.test(c.type);
  if (aura && (m = PLOT.exec(l))) { out.plot = { filter: { types: ['land'], ...(m[1] === 'snow' ? { snow: true } : m[1] ? { basic: true } : {}), ...(m[2] === 'land' ? {} : { subs: [m[2]] }) }, mana: [] }; return true; }
  if (aura && out.plot && /enchanted land/i.test(l)) return tilled(l, out);
  if (aura && becomes(l, out)) return true;
  if (/^(?:A deck can have .+ named ~|~ is every nonbasic land type|~ is also an? .+)\.$/.test(l)) return true;
  if (/^Whenever ~ mutates, /.test(l)) { const e = effectsOf(l[20].toUpperCase() + l.slice(21)); if (e) out.triggers.push({ on: 'mutates', self: true, effects: e }); return true; }
  if ( l === '~ is all colors.' || /^(?:You may cast ~ as though it had flash if|~ has flash as long as) .+\.$/.test(l)) return true;
  if (/Equipment/.test(c.type) && (m = /^(?:[A-Z][\w' ]+ — )?Equip(?:—| )(?:worthy )?(?:Pay )?(.+?)\.?(?: This ability costs .+| Activate only once each turn\.)?$/.exec(l)) && !out.wear?.equip) {
    const first = m[1].replace(/ or (?:discard|remove|\{).+$/, ''), cost = costOf(cap(/^\d+ life$/.test(first) ? `Pay ${first}` : first)); if (!cost || cost.x || cost.tap) return false; const w = (out.wear ??= { p: 0, t: 0, keys: [], equip: 0 });
    if (cost.mana && !cost.life && Object.keys(cost).length === 2) { w.equip = cost.mana; if (cost.needs.length) w.needs = cost.needs; } else { w.equip = 99; out.actives.push({ cost, effects: [{ do: 'strap' }], once: true }); } return true;
  }
  if (/Equipment/.test(c.type) && /Creature/.test(c.type) && (m = /^Reconfigure(?:—Pay)? ((?:\{[^}]+\})+)(?: or .+)?$/.exec(l))) { const cost = costOf(m[1]); if (!cost || cost.x) return false; (out.wear ??= { p: 0, t: 0, keys: [], equip: 0 }).equip = 99; out.actives.push({ cost, effects: [{ do: 'refit' }] }); return true; }
  if ((m = /^~ enters with your choice of an? (.+?) counter on it\.$/.exec(l))) { const e = effectsOf(`Put your choice of ${m[1]} counter on ~.`); if (!e) return false; out.triggers.push({ on: 'enters', self: true, effects: e }); return true; }
  if ((m = /^Affinity for (.+)$/.exec(l))) { const f = filterOf(m[1]); if (!f) return false; out.statics.push({ selfCheaper: { of: 'count', filter: { ...f, who: 'you' }, times: 1 } }); return true; }
  if (l === '~ enters with a stun counter on it.') { out.triggers.push({ on: 'enters', self: true, effects: [{ do: 'stun', n: 1, on: 'self' }] }); return true; }
  if (l === "Ward—Pay life equal to ~'s power." && +c.power! > 0) { out.wardLife = +c.power!; return true; } if (l === 'Ward—Discard a card at random.') { out.wardDiscard = 1; return true; }
  if ((m = /^~ can't be the target of (black|white|blue|red|green)(?: or (black|white|blue|red|green))? spells(?: or abilities)?(?: your opponents control| from \w+(?: or \w+)? sources)?\.$/.exec(l))) { out.hexColors = [m[1], m[2]].reduce((n, x) => (x ? n | (1 << COLOR.indexOf(x)) : n), out.hexColors ?? 0); return true; }
  if (aura && (m = /^Prevent all (combat )?damage that would be dealt (to and dealt )?by enchanted creature\.$/.exec(l))) { const w = (out.wear ??= { p: 0, t: 0, keys: [], equip: 0 }); w.keys.push('harmless', ...(m[2] ? ['unhurt'] : [])); if (!m[2]) out.curse = true; return true; }
  if ((m = /^Hexproof from (.+)$/i.exec(l))) { if (/activated and triggered/.test(m[1])) return true; const k = shields(m[1]); if (!k) return false; if (k.colors === 31 || k.types.includes('monocolored') || k.types.includes('everything')) out.keywords.push('hexproof'); else { if (k.colors) out.hexColors = (out.hexColors ?? 0) | k.colors; if (k.types.length) out.hexTypes = [...(out.hexTypes ?? []), ...k.types]; } return true; }
  if ((m = /^Protection from (.+)$/i.exec(l)) && !/chosen|your opponents|mana value/.test(m[1])) { const k = shields(m[1]); if (k) { if (k.colors) out.immune = (out.immune ?? 0) | k.colors; if (k.types.length) out.immuneTo = [...(out.immuneTo ?? []), ...k.types]; return true; } }
  if ((m = /^Ward—Sacrifice an? (?:creature|artifact|land|permanent with .+|.+? or .+)\.$/.exec(l))) { out.wardSac = 1; return true; } if ((m = /^Ward—Blight (\d)\.$/.exec(l))) { out.wardLife = +m[1] * 2; return true; }
  if ((m = /^(Firebending|Mobilize) X, where X is (.+)\.$/.exec(l))) { const n = amountOf(m[2]); if (n === undefined) return false; out.triggers.push({ on: 'attacks', self: true, effects: m[1] === 'Mobilize' ? [{ do: 'token', n, token: { ...creatureToken('Warrior', 1, ''), printedColors: 8 }, tapped: true, who: 'you', attacking: true }, { do: 'later', then: [{ do: 'sacOn', on: 'made' }] }] : [{ do: 'mana', colors: [8], any: 0, n }] }); return true; }
  // Something that happens as soon as it's so. It's looked for every upkeep and at the end of every turn.
  if ((m = /^When (you have (?:\d+|no) .+?|you control (?:no|\w+ or more) .+?|~ has (?:no|\w+ or more) [a-z]+ counters on it|there are no .+? on the battlefield), (.+)$/.exec(l)) && !spell) { const no = /^~ has no ([a-z]+) counters on it$/.exec(m[1]), k = no ? { is: 'not' as const, of: { is: 'tally' as const, min: 1 } } : conditionOf(m[1]), e = effectsOf(cap(m[2])); if (k && e && /"(?:sacSelf|flip|win|sacOn|exile)"/.test(JSON.stringify(e))) { out.triggers.push({ on: 'upkeep', who: 'any', cond: k, effects: e }, { on: 'end', who: 'any', cond: k, effects: e }); return true; } }
  // Several things on one line, and ability words, which say nothing by themselves.
  if (/, /.test(l) && !/[."\n:]/.test(l) && l.length < 140) { const parts = l.split(/, (?!and from )(?=[a-zA-Z])/).filter(Boolean); if (parts.length > 1 && parts.every((k) => !read({ ...c, text: cap(k), faces: undefined }).unread.length)) return parts.every((k) => join(cap(k), out, c)); }
  if ((m = /^(?!Boast|Forecast|Max speed|Eminence|Equip|Exhaust|Power-up|Ward|Kicker|Channel|Level|Choose|Companion|Partner|Suspend|Cycling|Morph|Bestow|Escape|Madness|Craft|Reconfigure|Splice|Prototype|Imprint|Solved|To solve)[A-Z][\w'!, -]{2,34} — ([A-Z~{].+)$/s.exec(l)) && !/Saga|Class|Case|Room/.test(c.type) && !spell) { if (join(m[1], out, c)) return true; }
  if (spell && (m = /^As an additional cost to cast ~, you may (.+)\.$/.exec(l))) { const cost = costOf(cap(m[1].replace(/^pay (?=\{)/, ''))); if (!cost || cost.x || cost.sacX || cost.sacSelf || cost.exileSelf) return false; (out.extras ??= []).push({ cost, kick: true }); return true; }
  if (l === 'During your turn, ~ is also a creature.') { out.sleeps = { cond: { is: 'yourTurn' } }; return true; }
  if (l === 'Soulbond') { out.triggers.push({ on: 'enters', self: true, effects: [{ do: 'pair' }] }, { on: 'enters', who: 'you', filter: creature({ who: 'you', other: true }), effects: [{ do: 'pair' }] }); return true; }
  if ((m = /^As long as ~ is paired with another creature, (?:both creatures|each of those creatures) (have|has|gets) (.+)$/.exec(l))) {
    const text = m[2].replace(/\.$/, ''); let k; if ((k = /^\+(\d)\/\+(\d)$/.exec(text))) { out.statics.push({ mate: true, p: +k[1], t: +k[2] }); return true; }
    const keys = keysOf(text); if (keys) { out.statics.push({ mate: true, keys }); return true; } if (!(k = /^"(.+)"$/.exec(m[2]))) return false;
    const a = read({ name: '~', type: 'Creature', mana: '', text: k[1] } as Card); if (a.unread.length || a.statics.length) return false; const cond = { is: 'paired' as const };
    if (a.triggers.some((t) => t.cond) || a.actives.some((x) => x.cond)) return false;
    out.triggers.push(...a.triggers.map((t) => ({ ...t, cond })), ...a.triggers.map((t) => ({ ...t, mate: true }))); out.actives.push(...a.actives.map((x) => ({ ...x, cond })), ...a.actives.map((x) => ({ ...x, mate: true }))); return true;
  }
  if ((m = /^Saddle (\d+)$/.exec(l))) { out.actives.push({ cost: { needs: [], mana: 0, team: +m[1] }, effects: [{ do: 'saddle' }], once: true }); return true; }
  if ((m = /^Graft (\d+)$/.exec(l)) && /Creature/.test(c.type)) { out.counters = +m[1]; out.triggers.push({ on: 'enters', who: 'any', filter: creature({ other: true }), effects: [{ do: 'graft' }] }); return true; }
  if ((m = /^Champion an? (.+)$/.exec(l))) { const f = filterOf(m[1]); if (!f) return false; out.triggers.push({ on: 'enters', self: true, effects: [{ do: 'champion', filter: { ...f, types: ['creature'], who: 'you', other: true } }] }); return true; }
  if ((m = /^Tribute (\d+)$/.exec(l))) { out.tribute = +m[1]; return true; }
  if (out.tribute && (m = /^When ~ enters, if tribute wasn't paid, (.+)$/.exec(l))) { const e = effectsOf(cap(m[1])); if (!e) return false; out.triggers.push({ on: 'enters', self: true, effects: [{ do: 'tribute', n: out.tribute, then: e }] }); out.tribute = 0; return true; }
  if (l === 'Haunt') { out.haunt = true; return true; }
  if (out.haunt && (m = /^When ~ enters or the creature it haunts dies, (.+)$/.exec(l))) { const e = effectsOf(cap(m[1])); if (!e) return false; out.triggers.push({ on: 'enters', self: true, effects: e }, { on: 'dies', self: true, effects: [{ do: 'haunt', then: e }] }); out.haunt = false; return true; }
  if (out.haunt && spell && (m = /^When the creature ~ haunts dies, (.+)$/.exec(l))) { const e = effectsOf(cap(m[1])); if (!e) return false; out.dirge = e; out.haunt = false; return true; }
  if ((m = /^Cumulative upkeep—(.+)$/.exec(l))) {
    const w = m[1].replace(/\.$/, ''), cost = costOf(cap(w.replace(/^Pay (\{[^ ]+) and (\d+) life$/, '$1, Pay $2 life'))); if (cost && !cost.x && !cost.sacSelf && !cost.tap) { out.triggers.push({ on: 'upkeep', who: 'you', effects: [{ do: 'echo', cost, every: true, age: true }] }); return true; }
    const e = effectsOf(`${w}.`); if (!e || JSON.stringify(e).includes('"self"')) return false; out.triggers.push({ on: 'upkeep', who: 'you', effects: [{ do: 'aging', then: e }] }); return true;
  }
  if ((m = /^Forecast — (.+), Reveal ~ from your hand: (.+?) Activate only during your upkeep and only once each turn\.$/.exec(l)) || (m = /^Forecast — (.+), Reveal ~ from your hand: (.+)$/.exec(l))) { const cost = costOf(m[1]), e = effectsOf(m[2]); if (!cost || cost.x || !e) return false; out.actives.push({ cost, effects: e, from: 'hand', timing: 'upkeep', once: true }); return true; }
  if (spell && (m = /^Beam me up ((?:\{[^}]+\})+)$/.exec(l))) { const cost = costOf(m[1]); if (!cost || cost.x) return false; out.again = { ...cost, exileSelf: true, lift: { filter: creature(), n: 1 } }; return true; }
  if ((m = /^Craft with (an? )?(another )?([a-z ]+?|[A-Z][a-z]+) ((?:\{[^}]+\})+)$/.exec(l)) && !/ that | with |more/.test(m[3])) { const cost = costOf(m[4]), f = filterOf(m[3]); if (!cost || cost.x || !f) return false; out.actives.push({ cost: { ...cost, craft: f }, effects: [{ do: 'flip', again: true }] }); return true; }
  if ((m = /^You may cast ~ from your graveyard(?: by paying 3 life and discarding a card in addition to paying its other costs| by discarding a card in addition to paying its other costs)\.$/.exec(l)) && aura) return false;
  void eventOf; void triggerOf; return false;
}
export function settle6(out: Script, c: Card): void {
  if (/^You may cast spells as though they had flash\.$/m.test(c.text)) out.statics.push({ rule: 'flashAll' });
  // Abilities that name the Equipment itself aren't told apart from ones about its bearer.
  if (/Equipment|Aura/.test(c.type) && out.statics.some((s) => s.grants && s.host) && [...c.text.matchAll(/"([^"]+)"/g)].some((m) => m[1].includes(c.name) || m[1].includes(c.name.split(',')[0]) || /this (?:Equipment|Aura)/.test(m[1]))) out.unread.push('What it gives');
  if (/each (?:player|opponent)[^.\n]*(?:that player|they) controls?\b/.test(c.text) && /"of":"theirs"/.test(JSON.stringify([out.triggers, out.spell, out.actives]))) out.unread.push('What each player has');
  // +1/+1 counters on something that isn't a creature are only ever spent or counted.
  if (!/Creature|Vehicle|Spacecraft/.test(c.type) && out.counters !== undefined && out.tally === undefined && !JSON.stringify(out.actives).includes('"wake"')) {
    out.tally = out.counters; delete out.counters; const swap = <T>(x: T): T => JSON.parse(JSON.stringify(x).replace(/"counters":(\d+)/g, '"tally":$1').replace(/\{"do":"counters","n":(-?\d+|\{[^{}]*\}),"on":"self"\}/g, '{"do":"tally","n":$1}').replace(/"is":"grown"/g, '"is":"tally"').replace(/"of":"selfCounters"/g, '"of":"tally"'));
    out.triggers = swap(out.triggers); out.actives = swap(out.actives); out.statics = swap(out.statics); if (/"do":"graft"|"countered"/.test(JSON.stringify([out.triggers.filter((t) => t.self), out.actives.map((a) => a.cost)]))) out.unread.push('Its counters');
  }
  if (out.tribute || out.haunt) out.unread.push('What it asks for'); delete out.tribute; delete out.haunt;
  if (out.dirge) { out.spell.push({ do: 'haunt', then: out.dirge }); out.after = 'exile'; delete out.dirge; }
  if (out.again) { const cost: Cost = out.again; delete out.again; if (out.spell.length && !out.unread.length && !out.x && !out.spree && !out.extraSac && !out.extraDiscard) out.actives.push({ cost, effects: out.spell, from: 'grave' }); else out.unread.push('Casting it again'); }
}
