// The fifth layer of card wording, for lines that hardly any other card shares but that plenty of decks play.
import type { Card } from '../core/cards.ts';
import type { Piece } from './decks.ts';
import { creatureToken } from './tokens.ts';
import { amountOf, clause, conditionOf, costOf, effectsOf, eventOf, filterOf, keysOf, num, onOf, read, type On, type Amount, type Condition, type Ctx, type Effect, type Filter, type Head, type Script, type Static, type Who, type Cost, staticOf, tokenOf } from './reader.ts';
import { statics3 } from './wordings.ts';

export type Saying =
  /** As much life again as each opponent lost this turn. */ | { do: 'reflect' }
  /** The full amount to several targets each. */ | { do: 'volley'; n: Amount; most: Amount; face: boolean; foes?: boolean }
  /** Each opponent's strongest creature. */ | { do: 'topple' }
  /** The best creature card out of each opponent's graveyard. */ | { do: 'reap'; tapped?: boolean }
  /** Everybody keeps no more power than this. */ | { do: 'humble'; n: number }
  /** Smaller, unless it's of one kind of creature. */ | { do: 'spurn'; n: number }
  /** A Role, made on a creature. */ | { do: 'role'; card: Piece; on: On }
  /** A card out of the graveyard, whichever it happens to be. */ | { do: 'lots'; filter: Filter; to: 'hand' | 'field' | 'either' }
  /** Each player is hurt for what they have. */ | { do: 'tax'; filter: Filter; times: number; all: boolean; lose?: boolean }
  /** Out of the graveyard with its other side up. */ | { do: 'disturb' }
  /** Everybody's best creature out of their own graveyard. */ | { do: 'revel' }
  /** A hand goes under the library for as many new cards. */ | { do: 'churn'; who: Who }
  /** Everybody trades their hand in for as many cards as the biggest one had. */ | { do: 'windfall' }
  /** An Equipment moves to somebody better. */ | { do: 'rearm' }
  /** The commander, cast for nothing. */ | { do: 'muster' }
  /** Nobody else casts anything this turn. */ | { do: 'hush' }
  /** Loyalty counters. */ | { do: 'pledge'; n: number; one?: boolean };

const ROLES: Record<string, string> = {
  Wicked: 'Enchanted creature gets +1/+1.\nWhen enchanted creature dies, each opponent loses 1 life.', Monster: 'Enchanted creature gets +1/+1 and has trample.', Royal: 'Enchanted creature gets +1/+1 and has ward {1}.',
  Sorcerer: 'Enchanted creature gets +1/+1.\nWhenever enchanted creature attacks, scry 1.', 'Young Hero': 'Whenever enchanted creature attacks, if its toughness is 3 or less, put a +1/+1 counter on it.',
  Virtuous: 'Enchanted creature gets +1/+1 for each enchantment you control.', Cursed: '',
};
function role(name: string): Piece | undefined {
  if (!(name in ROLES)) return; const prog = read({ name: '~', type: 'Enchantment — Aura Role', mana: '', text: `Enchant creature\n${ROLES[name]}` } as Card);
  if (name === 'Cursed') prog.statics.push({ host: true, base: 1, baseT: 1 });
  return { ...creatureToken(`${name} Role`, 0, ''), kind: 'aura', spell: true, enchantment: true, subtypes: ['Aura', 'Role'], phantom: true, prog, aura: { power: prog.wear?.p ?? 0, toughness: prog.wear?.t ?? 0, keywords: prog.wear?.keys ?? [], draw: false } };
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1), low = (s: string) => s[0].toLowerCase() + s.slice(1), creature = (more: Partial<Filter> = {}): Filter => ({ types: ['creature'], ...more });

export function tidier(text: string, c: Card): string {
  let s = text;
  // A full stop inside a quotation still ends the sentence.
  s = s.replace(/(tokens? with [^"\n]*"[^"\n]+\.")(?= [A-Z])/g, '$1.');
  // What a Background gives the commander.
  s = s.replace(/^Commander creatures you own have "(.+)"$/gm, (all, q: string) => {
    if (/^Whenever ~ attacks/.test(q)) return q.replace('Whenever ~ attacks a player, if no opponent has more life than that player, ', 'Whenever a commander you control attacks, if ATOP, ').replace('Whenever ~ attacks', 'Whenever a commander you control attacks').replace(/~'s/g, 'its').replace(/~/g, 'it').replace(/\. It gains/, '. It gains');
    if (/^(?:Whenever|At the beginning of) [^,]+, (?!if )/.test(q) && !/^Whenever ~/.test(q)) return q.replace(/, /, ', if you control a commander, ');
    return /^[A-Z][^~]+ get \S+(?: and have [a-z ]+)?\.$/.test(q) ? `As long as you control a commander, ${low(q)}` : all;
  });
  s = s.replace(/reveal the top X cards of your library, where X is that spell's mana value\. You may cast a spell with mana value X or less from among cards revealed this way without paying its mana cost\. Put the rest on the bottom of your library in a random order\./g, 'SUNBIRD.');
  // Nobody takes up a tempting offer.
  s = s.replace(/^(Tempting [Oo]ffer — .+?) (?:Then e|E)ach opponent may [^.]+\. For each opponent who does, .+$/gm, (_m, a: string) => a.replace(/^Tempting [Oo]ffer — /, ''));
  s = s.replace(/^When (you cast ~|~ enters) and whenever (~ attacks|you cast ~), (.+)$/gm, 'When $1, $3\nWhenever $2, $3');
  s = s.replace(/^Whenever ~ attacks, blocks, or (becomes .+?), (.+)$/gm, 'Whenever ~ attacks or blocks, $2\nWhenever ~ $1, $2');
  s = s.replace(/^(?:Lieutenant — )?As long as (.+?), (~ (?:gets|has) .+?) and (other .+? you control (?:get|have) .+)$/gm, 'As long as $1, $2.\nAs long as $1, $3');
  s = s.replace(/^((?:[A-Z][\w' -]* — )?As long as .+?), (?:~|it) gets ([+-]\d+\/[+-]\d+), has ([a-z ,]+?),? and attacks each combat if able\.$/gm, '$1, ~ gets $2 and has $3.\n$1, ~ attacks each combat if able.');
  s = s.replace(/^(~ (?:has|gets) .+? as long as) it (has|is) /gm, '$1 ~ $2 ').replace(/ becomes a (\d\/\d) creature with all creature types/g, ' becomes a $1 colorless creature with all creature types');
  s = s.replace(/Target opponent chooses one\. Put that card into your hand and the rest into your graveyard\. Then shuffle\./g, 'Target opponent chooses two of those cards. Put the chosen cards into your graveyard and the rest into your hand. Then shuffle.');
  // Being another color or type is left out. Coming back isn't.
  s = s.replace(/(?<=battlefield(?: tapped)?(?: under (?:your|its owner's) control)?)\. (?:That creature|It)(?: is|'s) an? (?:black )?(?:Zombie|Vampire|Spirit|Skeleton) in addition to its other (?:colors and )?types\./g, '.');
  s = s.replace(/\. If it's your main phase, there is an additional combat phase after this phase, followed by an additional main phase\./g, '. After this phase, there is an additional combat phase.');
  s = s.replace(/[Uu]ntil end of turn, (target creature(?: you control)?) gains ([a-z ]+?) and gets (\S+) for each /g, (m, who: string, k: string, n: string) => `${m[0] === 'U' ? cap(who) : who} gets ${n} until end of turn for each `.replace(/^/, `${m[0] === 'U' ? 'T' : 't'}arget creature gains ${k} until end of turn. `).replace(/Target creature(?: you control)? gets/, 'It gets'));
  s = s.replace(/^During your turn, (spells you cast cost .+)$/gm, 'As long as it\'s your turn, $1');
  s = s.replace(/^When ~ enters and when you sacrifice it, (.+)$/gm, 'When ~ enters, $1\nWhen you sacrifice ~, $1');
  s = s.replace(/([Yy])ou gain life and draw cards equal to its power\./g, '$1ou gain life equal to its power. Draw cards equal to its power.');
  s = s.replace(/([Uu])ntil end of turn, ((?:another )?target creature(?: you control)?) gains ([a-z ]+?) and gets (\+X\/\+[X0]), where X is (.+?)\./g, (_m, u: string, who: string, k: string, n: string, x: string) => `${u === 'U' ? cap(who) : who} gets ${n} and gains ${k} until end of turn, where X is ${x}.`);
  s = s.replace(/(If X is \d+ or more, )also /g, '$1').replace(/, they lose (\d+) life and you /g, ', that player loses $1 life and you ');
  s = s.replace(/At the beginning of each opponent's draw step, you /g, "At the beginning of each opponent's upkeep, you ");
  s = s.replace(/([Yy]ou may pay (?:\{[^}]+\})+) and (discard a card|sacrifice an? [a-z ]+?|\d+ life)(?=\. (?:If|When) you do)/g, (_m, a: string, b: string) => `${a}, ${/life$/.test(b) ? 'pay ' : ''}${b}`);
  s = s.replace(/^(Whenever [^,\n]+?) and when(?:ever)? (~ (?:dies|enters|attacks)), (.+)$/gm, '$1, $3\nWhen $2, $3');
  s = s.replace(/((?:play|cast) (?:that card|those cards|it|them|spells from among [a-z ]+?)[^.]*\.) If you cast (?:a|that) (?:spell|card) this way, you may spend mana as though it were mana of any (?:color|type) to cast it\./g, '$1');
  s = s.replace(/\b(an? [A-Z][a-z]+)((?:, [A-Z][a-z]+)+), or ([A-Z][a-z]+) you control/g, (_m, a: string, b: string, k: string) => `${a}${b.replace(/, /g, ' or ')} or ${k} you control`);
  s = s.replace(/^((?:[A-Z][\w' -]* — )?(?:During your turn, |As long as [^,\n]+, )?)~ and (other .+? you control) have ([a-z ,]+)\.$/gm, '$1~ has $3.\n$1$2 have $3.');
  s = s.replace(/^~ enters tapped and doesn't untap during your untap step\.$/gm, "~ enters tapped.\n~ doesn't untap during your untap step.").replace(/ and can be cast as though (?:it|they) had flash\.$/gm, '.');
  s = s.replace(/^~ gets (\+\d+\/\+\d+) for each (.+?) and each (.+?)\.$/gm, '~ gets $1 for each $2.\n~ gets $1 for each $3.');
  s = s.replace(/^(Whenever you cast [^,\n]+?) while (~ is attacking), /gm, '$1, if $2, ').replace(/must be blocked each combat this turn if able/g, 'must be blocked this turn if able').replace(/^(When ~ dies, you may exile )it(\. When you do, )/gm, '$1~$2');
  s = s.replace(/^Whenever one or more (.+? you control) deal damage to your opponents, (.+?) for each opponent dealt damage\.$/gm, 'Whenever one or more $1 deal combat damage to a player, $2.').replace(/^Whenever one or more (.+? you control) deal damage to your opponents, exile the top card of each of those opponents' libraries\./gm, "Whenever one or more $1 deal combat damage to a player, exile the top card of that player's library.");
  s = s.replace(/([Dd]raw cards equal to the sacrificed creature's \w+), then discard cards equal to its (power|toughness)\./g, "$1. Discard cards equal to the sacrificed creature's $2.");
  s = s.replace(/[Pp]ut a \+1\/\+1 counter on (it|that creature)\. If (?:it's|that creature is) an? ([A-Z][a-z]+), put two \+1\/\+1 counters on it instead\./g, "put a +1/+1 counter on $1. If it's a $2, put a +1/+1 counter on it.");
  s = s.replace(/first combat phase of your turn, /g, 'first combat phase of the turn, ').replace(/^Auras, Equipment, and modified creatures you control gain /gm, 'Modified creatures you control gain ');
  s = s.replace(/, they may tap that permanent\. If they don't, you /g, ', you ').replace(/(sacrifices? an? [a-z ]+? of their choice) and you (return|create|draw|gain|put)\b/g, (_m, a: string, v: string) => `${a}. ${v === 'return' || v === 'put' ? cap(v) : `You ${v}`}`);
  s = s.replace(/[Dd]estroy all creatures, then any number of target players each /g, 'Destroy all creatures. Each opponent ').replace(/\bPut a shield counter on a creature you control\./g, 'Put a shield counter on target creature you control.');
  s = s.replace(/^(.*?)[Tt]arget player searches their library for (.+?), puts? (it|them|that card) (onto the battlefield(?: tapped)?|into their hand), then shuffles\./gm, (_m, a: string, b: string, i: string, t: string) => `${a}${a ? 's' : 'S'}earch your library for ${b}, put ${i} ${t.replace('their', 'your')}, then shuffle.`);
  s = s.replace(/[Yy]ou put a creature card from a graveyard onto the battlefield under your control\./g, 'put target creature card from a graveyard onto the battlefield under your control.').replace(/you may remove (an? \S+ counter) from it\. If you do/g, 'you may remove $1 from ~. If you do');
  s = s.replace(/^(When ~ dies, you may exile )it(\. If you do, )/gm, '$1~$2').replace(/^\{T\}: A player of your choice adds /gm, '{T}: Add ').replace(/\bYou and permanents you control gain /g, 'Permanents you control gain ');
  s = s.replace(/^((?:.+? spells|[Ss]pells) you cast(?: with mana value \d+ or (?:greater|less))?) cost (\{\d\}) less to cast and can't be countered\.$/gm, "$1 cost $2 less to cast.\n$1 can't be countered.");
  s = s.replace(/^As long as there are (.+?) counters on ~, (untap all .+? during each other player's untap step\.)$/gm, (_m, n: string, u: string) => `As long as ~ has ${n} counters on it, ${u}`).replace(/exile any number of target players' graveyards/gi, (m) => `${m[0]}xile all graveyards`);
  s = s.replace(/^Your maximum hand size is twenty\.$/gm, 'You have no maximum hand size.').replace(/^Cast ~ only before the combat damage step\.$/gm, '');
  s = s.replace(/^Whenever you tap a land for mana while you're the monarch, add an additional one mana of any color\.$/gm, "As long as you're the monarch, whenever you tap a land for mana, add one mana of any type that land produced.");
  void c; return s;
}

/** The ways of saying what else happens when a spell is countered. Abilities on the stack are never countered here, so only the spells matter. */
export function countered(s: string): string {
  return s.replace(/^Counter target (?:(?:activated|triggered) ability(?:, | or |, or ))+(?=[a-z, ]*spell)/, 'Counter target ').replace(/^(Counter target [^.,]+), then (\w)/, (_m, a: string, b: string) => `${a}. ${b.toUpperCase()}`)
    .replace(/~ deals (\d) damage to that spell's controller/, '~ deals $1 damage to that player').replace(/You get an amount of \{E\} equal to its mana value/, "You get X {E}, where X is that spell's mana value");
}
export function events5(e: string): Head[] | undefined {
  if (e === 'you cast a spell from exile or a land you control enters from exile') return [{ on: 'exilePlay', who: 'you' }];
  let z = /^you play an? (.+?) land or cast an? (.+?) spell$/.exec(e); if (z) { const a = filterOf(`${z[1]} land`), b = filterOf(`${z[2]} spell`); return a && b && [{ on: 'enters', who: 'you', filter: { ...a, who: 'you' } }, { on: 'cast', who: 'you', filter: b }]; }
  if ((z = /^another (nontoken )?permanent leaves the battlefield$/.exec(e))) return [{ on: 'left', who: 'any', filter: { types: ['permanent'], other: true, ...(z[1] ? { token: false } : {}) } }];
  if ((z = /^an? (.+? you control) leaves the battlefield$/.exec(e))) { const f = filterOf(z[1]); return f && [{ on: 'left', who: 'you', filter: f }]; }
  if (e === 'an artifact or creature an opponent controls enters untapped') return [{ on: 'enters', who: 'opp', filter: { types: ['artifact', 'creature'], who: 'opp' } }];
  if (e === "the beginning of each player's draw step") return [{ on: 'upkeep', who: 'any' }];
  if (e === 'an enchantment you control enters and whenever you fully unlock a Room') return [{ on: 'enters', who: 'you', filter: { types: ['enchantment'] } }, { on: 'unlocked', who: 'you' }];
  const x = /^you expend (4|8)$/.exec(e); if (x) return [{ on: 'expended', who: 'you', nth: +x[1] }];
  if (e === 'you roll one or more dice' || e === 'you roll a die') return [{ on: 'rolled', who: 'you' }]; if (e === 'you complete a dungeon') return [{ on: 'delved', who: 'you' }];
  if (e === 'you cast a kicked spell') return [{ on: 'kicked', who: 'you' }];
  if (/^(?:a creature you control|~) explores$/.test(e)) return [{ on: 'explored', ...(e[0] === '~' ? { self: true } : { who: 'you' as const, filter: creature({ who: 'you' }) }) }];
  if (e === 'you play a land or cast a spell') return [{ on: 'enters', who: 'you', filter: { types: ['land'] } }, { on: 'cast', who: 'you' }];
  if (e === 'you cast a spell from your hand') return [{ on: 'cast', who: 'you', zone: 'hand' }];
  if (e === 'a player plays a land') return [{ on: 'enters', who: 'any', filter: { types: ['land'] } }];
  const m = /^a commander you control (attacks|deals combat damage to a player|dies|enters|enters or attacks)$/.exec(e);
  if (m) return eventOf(`a creature you control ${m[1]}`)?.map((h) => (h.filter ? { ...h, filter: { ...h.filter, cmd: true } } : h));
  return;
}
export function amounts5(s: string, times: number): Amount | undefined {
  if (s === "of that spell's colors" || s === "each of that spell's colors" || s === "that spell's colors") return { of: 'pips', times };
  let m; if ((m = /^(?:each )?color among (.+)$/.exec(s))) { const f = filterOf(m[1]); return f && { of: 'colors', filter: f, times }; }
  if ((m = /^the greatest power among (.+)$/.exec(s))) { const f = filterOf(m[1]); return f && !f.types.includes('card') ? { of: 'top', stat: 'p', filter: { ...f, who: f.who ?? 'you' }, times } : undefined; }
  if ((m = /^(?:the number of )?(.+?) on the battlefield$/.exec(s)) && !/ that | with | dies/.test(s)) { const f = filterOf(m[1]); if (f && !f.who) return { of: 'count', filter: f, times }; }
  if (s === 'your devotion to that color') return { of: 'zeal', times };
  return;
}
export function conds5(s: string): Condition | undefined {
  if (s === 'it was attacking') return { is: 'wasAttacking' }; if (s === 'an opponent controls more creatures than you') return { is: 'outmanned' };
  if (/^(?:mana from a Treasure was spent to cast (?:it|that spell|~)|at least one mana from a Treasure was spent to cast (?:it|~))$/.test(s)) return { is: 'gilded' };
  if (/^you(?:'ve)? discarded a card this turn$/.test(s)) return { is: 'tossed' }; if (s === 'a player discarded a card this turn') return { is: 'anyTossed' };
  let y = /^you(?:'ve)? sacrificed an? (.+?) this turn$/.exec(s); if (y) { const f = filterOf(y[1]); return f && { is: 'offered', filter: f }; }
  if ((y = /^you've cast (\w+) or more noncreature spells this turn$/.exec(s)) && num(y[1]) > 0) return { is: 'castNon', min: num(y[1]) };
  if ((y = /^(?:an?(other)? )?(.+?) entered the battlefield under your control this turn$/.exec(s))) { const f = filterOf(y[2]); return f && { is: 'arrived', filter: { ...f, ...(y[1] ? { other: true } : {}) }, min: 1 }; }
  if (s === '~ is in your graveyard') return { is: 'inGrave' };
  if (s === 'you gained and lost life this turn') return { is: 'and', of: [{ is: 'gained' }, { is: 'lostLife' }] };
  if (s === 'you lost life this turn') return { is: 'lostLife' }; if (s === "you didn't lose life this turn" || s === "you haven't lost life this turn") return { is: 'not', of: { is: 'lostLife' } };
  let j = /^a graveyard has (\w+) or more cards in it$/.exec(s); if (j && num(j[1]) > 0) return { is: 'anyGrave', min: num(j[1]) };
  if ((j = /^(~ is in your graveyard) and (.+)$/.exec(s))) { const k = conditionOf(j[2]); return k && { is: 'and', of: [{ is: 'inGrave' }, k] }; }
  if (s === 'your life total is greater than your starting life total') return { is: 'life', min: 41 };
  if (s === 'ATOP') return { is: 'atop' }; if (s === 'you control a commander') return { is: 'commander' };
  const m = /^the sacrificed creature was (legendary|an? (.+))$/.exec(s); if (m) { const f = m[2] ? filterOf(m[2]) : creature({ legendary: true }); return f && { is: 'gone', filter: f }; }
  return;
}

/** "Do this if that. Otherwise, do the other." Either way round. */
function either(s: string, ctx: Ctx): Effect[] | undefined {
  let m; if (!/ Otherwise, /.test(s) || /\n/.test(s)) return; let k, a, b;
  if ((m = /^If ([^.]+?), ([^.]+(?:\. (?!Otherwise)[^.]+)*)\. Otherwise, (.+)$/s.exec(s))) { k = conditionOf(m[1]); a = k && effectsOf(cap(`${m[2]}.`), ctx); b = a && effectsOf(cap(m[3]), ctx); }
  else if ((m = /^([^.]+?) if ([^.]+?)\. Otherwise, (.+)$/s.exec(s))) { k = conditionOf(m[2]); a = k && effectsOf(cap(`${m[1]}.`), ctx); b = a && effectsOf(cap(m[3]), ctx); }
  return k && a && b && ![k].some((x) => x.is === 'times') ? [{ do: 'if', cond: k, then: a, or: b }] : undefined;
}
const MANY = '(up to three|up to two|three|two|one or two|one, two, or three|X|up to X)';
export function effects5(raw: string, ctx: Ctx): Effect[] | undefined {
  const s = raw && cap(raw); let m; const then = (rest: string | undefined, e: Effect[]) => { if (!rest?.trim()) return e; const more = effectsOf(cap(rest.trim()), ctx); return more && [...e, ...more]; };
  if ((m = new RegExp(`^(?:~|It) deals (\\d+|X|five times X|twice X) damage to each of ${MANY} (targets|target creatures(?: and\\/or planeswalkers)?|target creatures your opponents control)\\.( .+)?$`, 's').exec(s))) {
    const x: Amount = { of: 'x', times: 1 }, n: Amount = m[1] === 'X' ? x : /times/.test(m[1]) ? { of: 'x', times: 5 } : /twice/.test(m[1]) ? { of: 'x', times: 2 } : +m[1]; return then(m[4], [{ do: 'volley', n, most: /X/.test(m[2]) ? x : /three/.test(m[2]) ? 3 : 2, face: m[3] === 'targets' }]);
  }
  if ((m = /^(.+?\.) Then discard a card unless (.+?)\.( .+)?$/s.exec(s))) { const a = effectsOf(m[1], ctx), k = conditionOf(m[2]); return a && k && then(m[3], [...a, { do: 'if', cond: { is: 'not', of: k }, then: [{ do: 'discard', n: 1, who: 'you' }] }]); }
  if ((m = /^(.+?)\. If (the sacrificed creature was .+?), (.+?) instead\.$/s.exec(s))) { const k = conditionOf(m[2]), a = effectsOf(`${m[1]}.`, ctx), b = effectsOf(`${cap(m[3])}.`, ctx); return k && a && b && [{ do: 'if', cond: k, then: b, or: a }]; }
  if ((m = /^Exile (?:(up to )?(two|three|one) )?target (.+?), then return (?:it|that card|those cards|them) to the battlefield under (?:its owner's|their owner's|their owners'|your) control\.( .+)?$/s.exec(s))) { const f = filterOf(m[3].replace(/s\b(?= you control|$)/, '')); return f && !f.types.includes('card') ? then(m[4], [{ do: 'blink', on: { target: { ...f, who: f.who ?? 'you' }, upTo: m[2] ? num(m[2]) : 1, ...(m[1] ? { optional: true } : {}) } }]) : undefined; }
  if ((m = /^Goad all creatures your opponents control\. Until your next turn, those creatures can't block\.$/.exec(s))) return [{ do: 'goad', on: { every: creature({ who: 'opp' }) } }, { do: 'pump', p: 0, t: 0, keys: ["can't block"], on: { every: creature({ who: 'opp' }) }, minus: true }];
  const two = either(s, ctx); if (two) return two;
  // What happens the first, second and third time in a turn.
  if ((m = /^(.+?) if this is the first time this ability has resolved this turn\. If it's the second time, (.+?)\. If it's the third time, (.+)$/s.exec(s))) { const e = [`${m[1]}.`, `${m[2]}.`, m[3]].map((t) => effectsOf(cap(t), ctx)); return e.every((x) => x) ? e.map((x, i) => ({ do: 'if' as const, cond: { is: 'times' as const, min: i + 1 }, then: x! })) : undefined; }
  if ((m = /^Create an? 0\/0 (.+? creature token)( with [a-z]+)?\. Put (X|\w+) \+1\/\+1 counters on (?:it|that token)(?:, where X is (.+?))?\.( .+)?$/s.exec(s))) { const t = tokenOf(`0/0 ${m[1]}${m[2] ?? ''}`, true), n = m[3] === 'X' ? m[4] ? amountOf(m[4]) : { of: 'x' as const, times: 1 } : num(m[3]); return t && n !== undefined && n !== -1 ? then(m[5], [{ do: 'token', n: 1, token: t.token, tapped: false, who: 'you', size: n }]) : undefined; }
  if ((m = /^Return (target .+? card(?: with [^.]+?)?) from your graveyard to your hand\. If (.+?), (?:you may )?(?:return|put) (?:that card|it|that .+? card) (?:on)?to the battlefield(?: tapped)? instead\.$/.exec(s))) { const k = conditionOf(m[2]), a = effectsOf(`Return ${m[1]} from your graveyard to your hand.`, ctx), b = effectsOf(`Return ${m[1]} from your graveyard to the battlefield.`, ctx); return k && a && b && [{ do: 'if', cond: k, then: b, or: a }]; }
  if ((m = /^([A-Z][^.]+?) if ([^.]+)\.$/.exec(s)) && !/^(?:You may|If|When)\b/.test(s)) { const k = conditionOf(m[2]), a = k && effectsOf(`${m[1]}.`, ctx); if (k && a && k.is !== 'piece') return [{ do: 'if', cond: k, then: a }]; }
  if ((m = /^Choose one\. If (.+?)(?: as you cast ~)?, (?:you may )?choose (both|two|any number) instead\.\s*((?:• .+(?:\n|$))+)$/s.exec(s))) { const k = conditionOf(m[1]), a = effectsOf(`Choose one —\n${m[3]}`, ctx)?.[0]; return k && a?.do === 'choose' ? [{ do: 'if', cond: k, then: [{ ...a, n: m[2] === 'any number' ? a.modes.length : 2, upTo: true }], or: [a] }] : undefined; }
  if ((m = /^(.+?\. )?If ~ was cast from a graveyard, (.+?)(?: instead)?\.$/s.exec(s)) && ctx.spell) { const swap = / instead\.$/.test(s), a = m[1] ? effectsOf(m[1].trim(), ctx) : [], more = m[2].replace(/^instead /, '').replace(/^create (\w+) of those tokens$/, (_x, n: string) => (m![1] ?? '').trim().replace(/^Create \w+/, `create ${n}`).replace(/\.$/, '')).replace(/^investigate twice$/, 'investigate. Investigate').replace(/ on that creature$/, ` on ${/ on (target .+?)\. $/.exec(m[1] ?? '')?.[1] ?? 'it'}`), b = effectsOf(cap(`${more}.`), ctx); return a && b && !(swap && !a.length) ? swap ? [{ do: 'if', cond: { is: 'fromGrave' }, then: b, or: a }] : [...a, { do: 'if', cond: { is: 'fromGrave' }, then: b }] : undefined; }
  if ((m = /^(.*?)[Cc]reate an? ([A-Z][a-z]+(?: Hero)?) Role token attached to (.+?)\.( .+)?$/s.exec(s)) && !/\bcreate\b/i.test(m[1])) { const card = role(m[2]), a = m[1].trim() ? effectsOf(m[1].trim(), ctx) : [], on = /^(?:it|that creature|that Rat)$/.test(m[3]) ? 'that' as const : onOf(m[3]); if (card && a && on && !(on === 'that' && !ctx.spell && !a.length && false)) return then(m[4], [...a, { do: 'role', card, on }]); }
  if ((m = /^For each creature your opponents control, create a Cursed Role token attached to that creature\.$/.exec(s))) return [{ do: 'role', card: role('Cursed')!, on: { every: creature({ who: 'opp' }) } }];
  if (/^Choose a card at random in your graveyard\. If it's a creature card, put it onto the battlefield\. Otherwise, put it into your hand\.$/.test(s)) return [{ do: 'lots', filter: { types: ['card'] }, to: 'either' }];
  if ((m = /^(Return|Exile) (an?|two) (.+?) at random from your graveyard(?: to (your hand|the battlefield))?\.( .+)?$/s.exec(s)) && (m[1] === 'Exile') === !m[4]) { const f = filterOf(m[3]); return f && m[1] === 'Return' ? then(m[5], Array(num(m[2])).fill({ do: 'lots', filter: f, to: m[4] === 'your hand' ? 'hand' : 'field' })) : undefined; }
  if ((m = /^~ deals (?:X )?damage to (each player|each opponent) equal to (twice )?the number of (.+?) (?:that player|they) controls?\.$/.exec(s))) { const f = filterOf(m[3]); return f && [{ do: 'tax', filter: f, times: m[2] ? 2 : 1, all: m[1] === 'each player' }]; }
  if ((m = /^Each (player|opponent) loses (\d+ )?life (?:equal to|for each) (?:the number of )?(.+?) (?:that player|they) controls?\.$/.exec(s))) { const f = filterOf(m[3]); return f && [{ do: 'tax', filter: f, times: +(m[2] ?? 1), all: m[1] === 'player', lose: true }]; }
  // Two things one after the other, when the second is a story of its own.
  for (const k of s.matchAll(/\. (?=(?:Look at|Reveal|Exile the top|Choose|Search|You may|Counter|Roll|Flip|Each player|Sacrifice|Return|Destroy|Discard|Target|Create|Put|Then) )/g)) { const b = s.slice(k.index + 2).replace(/^Then (\w)/, (_m, w: string) => w.toUpperCase()); if (!/\. /.test(b) || /^(?:Put|Return|You may|Choose|Reveal|Sacrifice|Destroy) (?:it|them|that|those|the rest|one of)\b|\bthis way\b/.test(b)) continue; const a = effectsOf(s.slice(0, k.index + 1), ctx); if (!a) continue; const rest = effectsOf(b, ctx); if (rest) return [...a, ...rest]; }
  if ((m = /^Until end of turn, creatures you control have base power and toughness X\/X, where X is (.+)\.$/.exec(s)) || (m = /^Creatures you control have base power and toughness X\/X until end of turn\.()(?: X can't be 0\.)?$/.exec(s))) { const n = m[1] ? amountOf(m[1]) : { of: 'x' as const, times: 1 }; return n === undefined ? undefined : [{ do: 'resize', n }]; }
  if (/^Reveal a card from your hand or the top card of your library\. If you reveal a creature card this way, put it onto the battlefield\.$/.test(s)) return [{ do: 'drop', filter: creature(), tapped: false }];
  if ((m = /^(Target creature(?: you control)? .+?) and must be blocked this turn if able\.$/.exec(s))) { const a = effectsOf(`${m[1]}.`, ctx); return a && [...a, { do: 'pump', p: 0, t: 0, keys: ['lure'], on: 'that' }]; }
  if (/^Choose two target creatures controlled by different players\. Return those creatures to their owners' hands\.$/.test(s)) return [{ do: 'bounce', on: { target: creature({ who: 'opp' }), upTo: 1 } }, { do: 'bounce', on: { target: creature({ who: 'you' }), upTo: 1 } }];
  if (s === 'SUNBIRD.') return [{ do: 'quest', by: 'top', n: { of: 'thatMv', times: 1 }, rest: 'bottom', take: [{ filter: { types: ['card'], maxX: { of: 'thatMv', times: 1 } }, n: 1, to: 'cast' }] }];
  if ((m = /^That player exiles the top (two|three|four) cards of their library\. Until end of turn, you may play those cards without paying their mana costs\.$/.exec(s))) return [{ do: 'rob', n: num(m[1]), who: 'that', until: 'turn', free: true }];
  if ((m = /^Choose a creature type\. Creatures that aren't of the chosen type get -(\d)\/-\1 until end of turn\.$/.exec(s))) return [{ do: 'spurn', n: +m[1] }];
  if ((m = /^Each player chooses any number of creatures they control with total power (\d) or less, then sacrifices all other creatures they control\.$/.exec(s))) return [{ do: 'humble', n: +m[1] }];
  if ((m = /^For each opponent, (?:you may )?put (?:up to one )?target creature card from that player's graveyard onto the battlefield( tapped)? under your control\.$/.exec(s))) return [{ do: 'reap', ...(m[1] ? { tapped: true } : {}) }];
  return;
}

export function clauses5(s: string, ctx: Ctx, _q: (t: string) => Amount | undefined): Effect[] | undefined {
  let m;
  if (/^(?:your opponents|target player|its controller|that player|each opponent|target opponent) can't cast (?:noncreature )?spells this turn$/.test(s)) return [{ do: 'hush' }];
  if ((m = /^target player mills twice X cards$/.exec(s))) return [{ do: 'mill', n: { of: 'x', times: 2 }, who: 'opp' }];
  if (/^each opponent loses life equal to the life (?:they|that player) lost this turn$/.test(s)) return [{ do: 'reflect' }];
  if (/^each opponent sacrifices a creature with the greatest power among creatures (?:that player|they) controls?$/.test(s)) return [{ do: 'topple' }];
  if ((m = /^create (an?|two|three) (tapped )?(.+? creature tokens? with (?:[a-z, ]+ and )?"~'s power and toughness are each equal to .+")$/.exec(s))) { const t = tokenOf(m[3]); return t && [{ do: 'token', n: num(m[1]), token: t.token, tapped: !!m[2], who: 'you' }]; }
  if ((m = /^gain control of (up to one )?target (.+?)$/.exec(s)) && !/ until | for as long | spell$/.test(s)) { const f = filterOf(m[2]); return f && !f.types.includes('card') ? [{ do: 'steal', on: { target: { ...f, ...(f.who ? {} : { who: 'opp' }) }, upTo: 1, optional: !!m[1] } }] : undefined; }
  if ((m = /^put (.*?target .+?) into (?:its|their) owners?'?s? librar(?:y|ies) (?:second|third) from the top$/.exec(s))) { const on = onOf(m[1]); return on && [{ do: 'tuck', on }]; }
  if (/^each player discards their hand, then draws cards equal to the greatest number of cards a player discarded this way$/.test(s)) return [{ do: 'windfall' }];
  if (/^that player puts the cards in their hand on the bottom of their library in any order, then draws that many cards$/.test(s)) return [{ do: 'churn', who: 'that' }];
  if (/^each player (?:puts|returns) a creature card from their graveyard (?:on)?to the battlefield$/.test(s)) return [{ do: 'revel' }];
  if (/^(?:you may )?cast your commander from the command zone without paying its mana cost$/.test(s)) return [{ do: 'muster' }];
  if (/^return any number of permanent cards with different names from your graveyard to the battlefield$/.test(s)) return [{ do: 'regrow', filter: { types: ['permanent'] }, n: 60, to: 'field', tapped: false }];
  if ((m = /^add an amount of (\{[WUBRGC]\}) equal to (.+)$/.exec(s))) { const n = amountOf(m[2]); return n === undefined ? undefined : [{ do: 'mana', colors: [m[1][1] === 'C' ? 0 : 1 << 'WUBRG'.indexOf(m[1][1])], any: 0, n }]; }
  if ((m = /^draw cards equal to the power of (target creature you control)$/.exec(s))) return [{ do: 'aim', on: onOf(m[1])! }, { do: 'draw', n: { of: 'thatPower', times: 1 }, who: 'you' }];
  if ((m = /^put a \+1\/\+1 counter on (target .+?|~|it) for each (.+)$/.exec(s))) { const on = onOf(m[1]), n = amountOf(m[2]); return on && n !== undefined ? [{ do: 'counters', n, on }] : undefined; }
  if ((m = /^(tap|untap|destroy|exile) (one or two|one, two, or three) target (.+)$/.exec(s))) return clause(`${m[1]} up to ${/three/.test(m[2]) ? 'three' : 'two'} target ${m[3]}`, ctx);
  if ((m = /^(return) (one or two|four|five|six) target (.+)$/.exec(s))) { const f = filterOf(m[3].replace(/ to (?:its|their) owners?'?s? hands?$/, '')); return f && !/card/.test(m[3]) && / to /.test(m[3]) ? [{ do: 'bounce', on: { target: f, upTo: m[2] === 'one or two' ? 2 : num(m[2]), optional: true } }] : undefined; }
  if ((m = /^put up to (two|three|four) target cards from your graveyard on the bottom of your library in any order$/.exec(s))) return [{ do: 'recycle', who: 'you', n: num(m[1]) }];
  if ((m = /^you may play up to (two|three) additional lands this turn$/.exec(s))) return Array(num(m[1])).fill({ do: 'landDrop' });
  if ((m = /^your life total becomes (\d+)$/.exec(s))) return [{ do: 'setLife', n: +m[1] }];
  if ((m = /^(~|it|that creature|target creature(?: you control)?) must be blocked this turn if able$/.exec(s))) { const on = onOf(m[1]); return on && [{ do: 'pump', p: 0, t: 0, keys: ['lure'], on }]; }
  if ((m = /^discard cards equal to (.+)$/.exec(s))) { const n = amountOf(m[1]); return n === undefined ? undefined : [{ do: 'discard', n, who: 'you' }]; }
  if (/^attach target (?:Aura or )?Equipment you control to target (?:.+? )?creature you control$/.test(s)) return [{ do: 'rearm' }];
  if (/^~ deals damage to each player equal to half that player's life total, rounded down$/.test(s)) return [{ do: 'lose', n: 0, who: 'each', half: 'down' }];
  if ((m = /^you and that player each draw (that many|two|three|a) cards?$/.exec(s))) { const n: Amount = m[1] === 'that many' ? { of: 'that', times: 1 } : num(m[1]); return [{ do: 'draw', n, who: 'you' }, { do: 'draw', n, who: 'that' }]; }
  if ((m = /^double (?:target player's|your) life total$/.exec(s))) return [{ do: 'gain', n: { of: 'life', times: 1 }, who: 'you' }];
  if ((m = /^put (an?|two) loyalty counters? on (each|target|a) planeswalker(?: you control)?$/.exec(s))) return [{ do: 'pledge', n: num(m[1]), ...(m[2] === 'each' ? {} : { one: true }) }];
  if ((m = /^put a \+1\/\+1 counter on each creature you control and a loyalty counter on each planeswalker you control$/.exec(s))) return [{ do: 'counters', n: 1, on: { every: creature({ who: 'you' }) } }, { do: 'pledge', n: 1 }];
  if ((m = /^each opponent loses (two|three) times X life$/.exec(s))) return [{ do: 'lose', n: { of: 'x', times: num(m[1]) }, who: 'opps' }];
  if ((m = /^add (\{[WUBRG]\}) for each (.+?) on the battlefield$/.exec(s))) { const f = filterOf(m[2]); return f && [{ do: 'mana', colors: [1 << 'WUBRG'.indexOf(m[1][1])], any: 0, n: { of: 'count', filter: f, times: 1 } }]; }
  if (/^shuffle any number of target cards from your graveyard into your library$/.test(s)) return [{ do: 'recycle', who: 'you' }];
  if ((m = /^(destroy|exile|tap) (?:all|each) (creatures?) that (?:aren't|isn't) enchanted$/.exec(s))) return [{ do: m[1] as 'destroy', on: { every: creature({ unworn: true }) } }];
  if ((m = /^~ deals (\d+|X) damage to each opponent and each creature(?: and planeswalker)? (?:they control|your opponents control)$/.exec(s))) return clause(`~ deals ${m[1]} damage to each opponent`, ctx)?.concat(clause(`~ deals ${m[1]} damage to each creature your opponents control`, ctx) ?? [])?.concat(/planeswalker/.test(s) ? [{ do: 'scald', n: m[1] === 'X' ? { of: 'x', times: 1 } : +m[1] } as Effect] : []);
  if ((m = /^you may put (an? .+? card) from your hand onto the battlefield$/.exec(s))) return clause(`put ${m[1]} from your hand onto the battlefield`, ctx);
  void onOf; return;
}

export function statics5(line: string): Static[] | undefined {
  let s = line.trim().replace(/^[A-Z][\w' -]*? — /, ''), cond: Condition | undefined, m; if ((m = /^As long as (.+?), (.+)$/.exec(s))) { cond = conditionOf(m[1]); if (!cond) return; s = cap(m[2]); } const more = cond ? { cond } : {};
  if (s === 'Spells cost {1} less to cast.') return [{ dearer: { filter: { types: ['card'] }, n: -1, all: true }, ...more }];
  if (s === "Combat damage can't be prevented.") return [{ rule: 'sureHit', ...more }];
  if (s === '~ attacks each combat if able.') return [{ self: true, keys: ['must attack'], ...more }];
  if ((m = /^You may (?:pay \{0\} rather than pay the mana cost for (.+?) spells you cast|cast (.+?) spells without paying their mana costs)\.$/.exec(s)) && !/~/.test(s)) { const f = filterOf((m[1] ?? m[2]).trim()); return f && [{ freeOf: f, ...more }]; }
  if ((m = /^Once (?:during each of your turns|each turn), you may (?:cast an? (?:(.+?) )?spell from your hand(?: or the top of your library)? without paying its mana cost|pay \{0\} rather than pay the mana cost for an? (?:(.+?) )?spell you cast from your hand)\.$/.exec(s))) { const w = m[1] ?? m[2], f = w ? filterOf(w) : { types: ['card'] }; return f && [{ freeOf: f, freeOnce: true, ...more }]; }
  if ((m = /^Spells you cast with mana value (\d+) or greater cost \{(\d)\} less to cast\.$/.exec(s))) return [{ cheaper: { filter: { types: ['card'], minMv: +m[1] }, n: +m[2] }, ...more }];
  if ((m = /^(.+? )?[Ss]pells you cast have affinity for (.+)\.$/.exec(s))) { const f = m[1] ? filterOf(`${low(m[1].trim())} spell`) : { types: ['card'] }, k = filterOf(m[2]); return f && k && [{ cheaper: { filter: f, n: { of: 'count', filter: { ...k, who: 'you' }, times: 1 } }, ...more }]; }
  if ((m = /^You may (play lands and )?cast spells with mana value (\d+) or greater from the top of your library\.$/.exec(s))) return [{ topCast: { types: ['card'], minMv: +m[2] }, ...more }, ...(m[1] ? [{ rule: 'topLands' as const, ...more }] : [])];
  if ((m = /^(?:Each creature|Creatures) (?:that's|that are|you control that are) attacking one of your opponents ha(?:s|ve) ([a-z ,]+)\.$/.exec(s))) { const k = keysOf(m[1]); return k && [{ filter: creature({ who: 'you', attacking: true }), keys: k, ...more }]; }
  if ((m = /^Prevent all combat damage that would be dealt to (.+? you control)\.$/.exec(s))) { const f = filterOf(m[1]); return f && [{ filter: f, keys: ['unhurt'], ...more }]; }
  if (/^If a creature you control attacking causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time\.$/.test(s)) return [{ rule: 'again attacks', ...more }];
  if ((m = /^If one or more (creature|artifact) tokens would be created under your control, those tokens plus an? (?:additional )?(.+? tokens?(?: with [a-z ]+)?) are created instead\.$/.exec(s))) { const t = tokenOf(m[2]); return t && [{ extraTokens: { each: false, token: t.token, of: m[1] }, ...more }]; }
  if (/^[Ww]henever you tap a land for mana, add one mana of any type that land produced\.$/.test(s) && cond) return [{ rule: 'landMana', ...more }];
  if ((m = /^(.+?) spells with (flying|defender) you cast cost \{(\d)\} less to cast\.$/.exec(s))) { const f = filterOf(low(m[1])); return f && [{ cheaper: { filter: { ...f, has: m[2] }, n: +m[3] }, ...more }]; }
  if ((m = /^([A-Z][a-z]+) spells can't be countered\.$/.exec(s))) { const f = filterOf(m[1]); return f?.subs && [{ sureOf: f, ...more }]; }
  if ((m = /^(.+?) spells you cast with mana value (\d+) or greater cost \{(\d)\} less to cast\.$/.exec(s))) { const f = filterOf(low(m[1])) ?? filterOf(m[1]); return f && [{ cheaper: { filter: { ...f, minMv: +m[2] }, n: +m[3] }, ...more }]; }
  if ((m = /^Spells you cast cost \{(\d)\} less to cast for each (.+)\.$/.exec(s))) { const per = amountOf(m[2]); return per !== undefined && typeof per !== 'number' ? [{ cheaper: { filter: { types: ['card'] }, n: { ...per, times: per.times * +m[1] } }, ...more }] : undefined; }
  if ((m = /^Spells you cast cost \{(\d)\} less to cast\.$/.exec(s))) return [{ cheaper: { filter: { types: ['card'] }, n: +m[1] }, ...more }];
  if ((m = /^The first creature spell you cast each turn costs \{(\d)\} less to cast\.$/.exec(s)) && !cond) return [{ cheaper: { filter: creature(), n: +m[1] }, cond: { is: 'firstBody' } }];
  if (/^If one or more creature tokens would be created under your control, that many 4\/4 white Angel creature tokens with flying and vigilance are created instead\.$/.test(s)) return [{ rule: 'visit', ...more }];
  if ((m = /^(?:You may play historic lands and c|You may c)ast historic spells from the top of your library\.$/.exec(s))) return [{ topCast: { types: ['card'], historic: true }, ...more }];
  if ((m = /^(Creatures(?: .+?)?) can't attack you(?: or planeswalkers you control)?\.$/.exec(s))) { const f = filterOf(low(m[1])); return f && [{ keepOff: f, ...more }]; }
  if (s === 'Enchanted creatures you control have shroud.') return [{ filter: creature({ who: 'you', dressed: 'aura' }), keys: ['shroud'], ...more }];
  if (s === '~ can\'t be blocked except by three or more creatures.') return [{ self: true, keys: ['crowded'], ...more }];
  if ((m = /^Abilities you activate that aren't mana abilities cost \{(\d)\} less to activate\.(?: This effect .+)?$/.exec(s))) return [{ abate: { filter: { types: ['permanent'] }, n: +m[1] }, ...more }];
  if ((m = /^[Ss]pells you cast with mana value (\d+) or greater can't be countered\.$/.exec(s))) return [{ sureOf: { types: ['card'], minMv: +m[1] }, ...more }];
  if (/^Each player who has cast a nonartifact spell this turn can't cast additional nonartifact spells\.$/.test(s)) return [{ rule: 'oneOther', ...more }];
  if (/^If a card or token would be put into a graveyard from anywhere, exile it instead\.$/.test(s)) return [{ rule: 'voidAll', ...more }];
  if (/^If a card would be put into an opponent's graveyard from anywhere, exile it instead\.$/.test(s)) return [{ rule: 'voidOpp', ...more }];
  if ((m = /^(Creatures(?: .+?)?|All creatures) don't untap during their controllers' untap steps\.$/.exec(s))) { const f = filterOf(low(m[1].replace(/^All /, ''))); return f && [{ filter: f, keys: ['stuck'], ...more }]; }
  if ((m = /^(Creatures(?: .+?)?) can't attack\.$/.exec(s))) { const f = filterOf(low(m[1])); return f && [{ filter: f, keys: ["can't attack"], ...more }]; }
  if ((m = /^Creatures your opponents control lose ([a-z ]+?) and can't have or gain \1\.$/.exec(s))) return [{ filter: creature({ who: 'opp' }), keys: [`no ${m[1]}`], ...more }];
  if (s === "Activated abilities of creatures can't be activated.") return [{ rule: 'stillAll', ...more }];
  if (s === "Each spell costs {3} more to cast except during its controller's turn.") return [{ dearer: { filter: { types: ['card'] }, n: 3, all: true, away: true }, ...more }];
  if ((m = /^(Equipped|Enchanted) creature has base power and toughness (\d+)\/(\d+)(?: and (?:has|can't be blocked by creatures with power (\d) or less)(?: ([a-z, ]+))?)?\.$/.exec(s))) { const keys = m[5] ? keysOf(m[5].replace(/,? and /, ', ')) : m[4] ? [`daunt ${m[4]}`] : []; return keys && [{ host: true, base: +m[2], baseT: +m[3], keys, ...more }]; }
  return;
}
export function lines5(l: string, out: Script, c: Card): boolean {
  let m; if ((m = /^Disturb ((?:\{[^}]+\})+)$/.exec(l))) { const cost = costOf(m[1]); if (!cost || cost.x) return false; out.actives.push({ cost, effects: [{ do: 'disturb' }], from: 'grave' }); return true; } const spell = /Instant|Sorcery/.test(c.type);
  if (spell && /^~ costs \{\w\} less to cast(?: |,)(?!if it targets)/.test(l)) { const st = staticOf(l) ?? statics3(l); if (!st?.every((x) => x.selfCheaper !== undefined)) return false; out.statics.push(...st); return true; }
  // One cost or another. It's cast for whichever the pilot minds least.
  if (spell && !out.forks && (m = /^As an additional cost to cast ~, (.+)\.$/.exec(l))) {
    const costs = m[1].split(/,? or (?=(?:pay|sacrifice|discard|tap|exile|return) )|, (?=(?:pay|sacrifice|discard|tap|exile|return) )/).map((x) => costOf(cap(x.replace(/^pay (?=\{)/, ''))));
    if (costs.length === 1 && /^(?:sacrifice an? |discard (?:a|two) cards?$)/.test(m[1])) return false;
    if (costs.some((x) => !x || x.x || x.exileSelf || x.sacSelf)) return false; out.forks = costs as Cost[]; return true;
  }
  if ((m = /^Untap (all .+? you control) during each other player's untap step\.$/.exec(l))) { const on = onOf(m[1]); if (!on) return false; out.triggers.push({ on: 'upkeep', who: 'opp', effects: [{ do: 'untap', on }] }); return true; }
  if ((m = /^(.+? you control) have myriad\.$/.exec(l))) { const f = filterOf(low(m[1])); if (!f) return false; out.triggers.push({ on: 'attacks', who: 'you', filter: f, effects: [{ do: 'myriad', on: 'that' }] }); return true; }
  if ((m = /^As long as (.+?), untap (all .+? you control) during each other player's untap step\.$/.exec(l))) { const on = onOf(m[2]), cond = conditionOf(m[1]); if (!on || !cond) return false; out.triggers.push({ on: 'upkeep', who: 'opp', cond, effects: [{ do: 'untap', on }] }); return true; }
  if ((m = /^~ enters with (two|three|four|five|six) stun counters on it\.$/.exec(l))) { out.triggers.push({ on: 'enters', self: true, effects: [{ do: 'stun', n: num(m[1]), on: 'self' }] }); return true; }
  if ((m = /^(.+?) spells you cast(?: from your hand)?(?: with mana value (\d+) or greater)? have "?[Cc]ascade(, cascade)?\.?"?$/.exec(l))) { const f = filterOf(low(m[1])); if (!f) return false; out.triggers.push({ on: 'cast', who: 'you', filter: { ...f, ...(m[2] ? { minMv: +m[2] } : {}) }, ...(/from your hand/.test(l) ? { zone: 'hand' as const } : {}), effects: Array(m[3] ? 2 : 1).fill({ do: 'cascade', of: 'that' }) }); return true; }
  if (/^Prevent all combat damage that would be dealt to and dealt by ~\.$/.test(l) && c.power === '0') { out.keywords.push('unhurt'); return true; }
  if (/^Creature cards you own that aren't on the battlefield have flash\.$/.test(l)) return true;
  if ((m = /^((?:\{[^}]+\})+): Put ~ onto the battlefield from the command zone\.$/.exec(l))) { const cost = costOf(m[1]); if (!cost || cost.x) return false; out.actives.push({ cost, effects: [{ do: 'arrive' }], from: 'command' }); return true; }
  if ((m = /^When you control (\w+) or more (.+?), (.+)$/.exec(l)) && num(m[1]) > 0) { const f = filterOf(m[2]), e = effectsOf(cap(m[3])); if (!f || !e) return false; out.triggers.push({ on: 'enters', who: 'you', filter: { ...f, who: 'you' }, cond: { is: 'control', filter: { ...f, who: 'you' }, min: num(m[1]) }, effects: e }); return true; }
  if (l === 'Myriad, myriad') { for (let i = 0; i < 2; i++) out.triggers.push({ on: 'attacks', self: true, effects: [{ do: 'myriad', on: 'self' }] }); return true; }
  return false;
}
export function settle5(out: Script): void {
  if (!out.forks) return; const costs = out.forks; delete out.forks; if (out.unread.length) return;
  if (out.spree || out.extras?.length || out.counter || out.x || !out.spell.length || /"gone/.test(JSON.stringify(out.spell))) { out.unread.push('Its additional cost'); return; }
  out.extras = costs.map((cost) => ({ cost, effects: out.spell })); out.spree = 'one'; out.spell = [];
}
