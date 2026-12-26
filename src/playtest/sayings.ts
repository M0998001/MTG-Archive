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
  /** Each player is hurt for what they have. */ | { do: 'tax'; filter: Filter; times: number; all: boolean; lose?: boolean; /** Cards in the graveyard, not things in play. */ grave?: boolean }
  /** Out of the graveyard with its other side up. */ | { do: 'disturb' }
  /** Everybody's best creature out of their own graveyard. */ | { do: 'revel'; all?: boolean }
  /** A hand goes under the library for as many new cards. */ | { do: 'churn'; who: Who }
  /** Everybody trades their hand in for as many cards as the biggest one had. */ | { do: 'windfall' }
  /** Everything goes but the creatures of one type. */ | { do: 'raze' }
  /** Any number of things given up, for that much of something. */ | { do: 'offering'; filter: Filter; then: Effect[] }
  /** An Equipment moves to somebody better. */ | { do: 'rearm' }
  /** The commander, cast for nothing. */ | { do: 'muster' }
  /** Nobody else casts anything this turn. */ | { do: 'hush' }
  /** Loyalty counters. */ | { do: 'pledge'; n: number; one?: boolean; /** This one, or all but this one. */ self?: boolean; rest?: boolean }
  /** Control of a creature for as long as this is around. */ | { do: 'charm'; on: On };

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
  s = s.replace(/^(.+? you control) gets? (\+\d+\/\+\d+) and ha(ve|s) ward (\{\d\})\.$/gm, (_m, a: string, n: string, h: string, w: string) => `${a} get${h === 's' ? 's' : ''} ${n}.\n${a} ha${h} ward ${w}.`);
  s = s.replace(/^Each (other )?creature you control that's an? ([A-Z][a-z]+) or (?:an? )?([A-Z][a-z]+) (gets|has) (.+)$/gm, (_m, o: string, a: string, b: string, v: string, r: string) => `${o ? 'Other ' : ''}${a} or ${b} creatures you control ${v === 'gets' ? 'get' : 'have'} ${r.replace(/ and has /, ' and have ')}`);
  s = s.replace(/^(.+? creatures you control) enter with (an|two|three) additional \+1\/\+1 counters? on them\.$/gm, 'Each $1 enters with $2 additional +1/+1 counters on it.').replace(/^If you would create one or more tokens, instead create those tokens plus an additional Food token\.$/gm, 'If one or more tokens would be created under your control, those tokens plus an additional Food token are created instead.');
  s = s.replace(/sacrifices a creature with the least power among creatures (?:they|that player) controls?/g, 'sacrifices a creature').replace(/^At the beginning of each other player's draw step, that player draws an additional card\.$/gm, "At the beginning of each opponent's upkeep, that player draws a card.");
  s = s.replace(/^You may activate this ability only during your turn\.$/gm, '').replace(/[Cc]hoose a creature type\. Destroy all creatures that aren't of the chosen type\./g, 'PALISADE.');
  s = s.replace(/( with counters on it dies, .*)for each counter on it/g, '$1for each LOST counter');
  s = s.replace(/^Each other (.+?) you control has ward /gm, 'Other $1s you control have ward ');
  s = s.replace(/^(Target creature) becomes (?:white|blue|black|red|green) until end of turn\. Untap that creature\.$/gm, 'Untap target creature.').replace(/^(Target creature) becomes (?:white|blue|black|red|green) and gains ([a-z ]+) until end of turn\.$/gm, '$1 gains $2 until end of turn.');
  s = s.replace(/untap each creature you control\. If it's your main phase, there is an additional combat phase after this phase\./g, 'untap each creature you control. After this phase, there is an additional combat phase.').replace(/each opponent also (discards|loses)/g, 'each opponent $1');
  s = s.replace(/return (?:him|her) to the battlefield transformed under (?:his|her) owner's control/g, "return it to the battlefield transformed under its owner's control").replace(/, (?:he|she) connives\./g, ', ~ connives.').replace(/put (?:him|her) into (?:his|her) owner's library/g, "put it into its owner's library").replace(/, remove those counters and transform it\./g, ', transform ~.');
  s = s.replace(/target ([a-z]+) card that isn't an? ([A-Z][a-z]+)/g, 'target non-$2 $1 card').replace(/it deals (\d) damage to target opponent or planeswalker and \1 damage to up to one target creature that player or that planeswalker's controller controls\./g, 'it deals $1 damage to target opponent. ~ deals $1 damage to up to one target creature an opponent controls.');
  s = s.replace(/^(?:[A-Z][\w' ]* — )?As ~ transforms into ~, /gm, 'When ~ transforms into ~, ').replace(/(If ~ was|if ~ was|unless ~ was) cast using teamwork/g, '$1 kicked').replace(/^(.+?)\. Also (.+?) if ~ was kicked\.$/gm, (_m, a: string, b: string) => `${a}. If ~ was kicked, ${b}.`).replace(/^Draw three cards\. Then discard a card unless ~ was kicked\.$/gm, 'Draw three cards. If ~ was not kicked, discard a card.');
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
  if (e === 'you gain life for the first time during each of your turns') return [{ on: 'gain', who: 'you', once: true, cond: { is: 'yourTurn' } } as Head];
  let v = /^(you cast an? .+?) from your hand$/.exec(e); if (v) { const h = eventOf(v[1]); return h?.every((x) => x.on === 'cast' && !x.zone) ? h.map((x) => ({ ...x, zone: 'hand' as const })) : undefined; }
  if ((v = /^an? ((?:nontoken )?(?:creature|artifact|enchantment)(?: token)?) leaves the battlefield$/.exec(e))) { const f = filterOf(v[1]); return f && [{ on: 'left', who: 'any', filter: f }]; }
  if ((v = /^(an? .+? you control) with defender blocks$/.exec(e))) return eventOf(`${v[1]} blocks`)?.map((h) => ({ ...h, filter: { ...(h.filter ?? creature({ who: 'you' })), has: 'defender' } }));
  if (e === '~ transforms into ~') return [{ on: 'turned', self: true }]; if (e === '~ enters or transforms into ~') return [{ on: 'enters', self: true }, { on: 'turned', self: true }];
  if (e === 'you cast a spell from exile or a land you control enters from exile') return [{ on: 'exilePlay', who: 'you' }];
  let z = /^you play an? (.+?) land or cast an? (.+?) spell$/.exec(e); if (z) { const a = filterOf(`${z[1]} land`), b = filterOf(`${z[2]} spell`); return a && b && [{ on: 'enters', who: 'you', filter: { ...a, who: 'you' } }, { on: 'cast', who: 'you', filter: b }]; }
  if ((z = /^another (nontoken )?permanent leaves the battlefield$/.exec(e))) return [{ on: 'left', who: 'any', filter: { types: ['permanent'], other: true, ...(z[1] ? { token: false } : {}) } }];
  if ((z = /^an? (.+? you control) leaves the battlefield$/.exec(e))) { const f = filterOf(z[1]); return f && [{ on: 'left', who: 'you', filter: f }]; }
  if (e === 'an artifact or creature an opponent controls enters untapped') return [{ on: 'enters', who: 'opp', filter: { types: ['artifact', 'creature'], who: 'opp' } }];
  if (e === "the beginning of each player's draw step") return [{ on: 'upkeep', who: 'any' }];
  if (e === 'an enchantment you control enters and whenever you fully unlock a Room') return [{ on: 'enters', who: 'you', filter: { types: ['enchantment'] } }, { on: 'unlocked', who: 'you' }];
  const x = /^you expend (4|6|8)$/.exec(e); if (x) return [{ on: 'expended', who: 'you', nth: +x[1] }];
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
  if (/^poison counters? your opponents have$/.test(s)) return { of: 'venom', times };
  { const k = /^(?:the number of )?different mana values? among (.+?)(?: cards)?( in your graveyard)?$/.exec(s) ?? /^permanent sacrificed this turn()$/.exec(s), f = k && (k[1] ? filterOf(k[1]) : { types: ['card'] }); if (f) return k![1] ? { of: 'values', filter: f, ...(k![2] ? { grave: true } : {}), times } : { of: 'given', filter: f, times }; }
  if (/^(?:the )?life you(?:'ve| have)? lost this turn$/.test(s)) return { of: 'youLost', times }; if (/^(?:the number of )?spells? you(?:'ve| have) cast this turn$/.test(s)) return { of: 'castings', times };
  { const k = /^(?:the number of )?(other |another )?(?:attacking (.+?)|(.+?) attacking)$/.exec(s), f = k && filterOf(k[2] ?? k[3]); if (f) return { of: 'count', filter: { ...f, attacking: true, ...(k![1] ? { other: true } : {}) }, times }; }
  if (/^(?:the number of )?cards? your opponents have drawn this turn$/.test(s)) return { of: 'theirDraws', times }; if (/^(?:the number of )?cards? you(?:'ve| have) drawn this turn$/.test(s)) return { of: 'youDrew', times };
  if (/^(?:the number of )?(?:[a-z]+ )?(?:creatures?|permanents?|artifacts?|lands?|enchantments?) sacrificed this way$/.test(s)) return { of: 'x', times };
  if (s === "of that spell's colors" || s === "each of that spell's colors" || s === "that spell's colors") return { of: 'pips', times };
  let m; if ((m = /^(?:each )?color among (.+)$/.exec(s))) { const f = filterOf(m[1]); return f && { of: 'colors', filter: f, times }; }
  if ((m = /^the greatest power among (.+)$/.exec(s))) { const f = filterOf(m[1]); return f && !f.types.includes('card') ? { of: 'top', stat: 'p', filter: { ...f, who: f.who ?? 'you' }, times } : undefined; }
  if ((m = /^(?:the number of )?(.+?) on the battlefield$/.exec(s)) && !/ that | with | dies/.test(s)) { const f = filterOf(m[1]); if (f && !f.who) return { of: 'count', filter: f, times }; }
  if (s === 'your devotion to that color') return { of: 'zeal', times };
  return;
}
export function conds5(s: string): Condition | undefined {
  const beheld = /^an? (.+?) was beheld$/.exec(s) ?? /^you revealed an? (.+?) card or (?:controlled|chose) an? \1 as you cast ~$/.exec(s) ?? /^you revealed an? (.+?) card this way or you control an? \1$/.exec(s);
  if (beheld) { const f = filterOf(beheld[1]); return f && shown(f); }
  if (s === 'it was attacking') return { is: 'wasAttacking' }; if (s === 'an opponent controls more creatures than you') return { is: 'outmanned' };
  if (/^(?:mana from a Treasure was spent to cast (?:it|that spell|~)|at least one mana from a Treasure was spent to cast (?:it|~))$/.test(s)) return { is: 'gilded' };
  if (/^you(?:'ve)? discarded a card this turn$/.test(s)) return { is: 'tossed' }; if (s === 'a player discarded a card this turn') return { is: 'anyTossed' };
  let y = /^you(?:'ve)? sacrificed an? (.+?) this turn$/.exec(s); if (y) { const f = filterOf(y[1]); return f && { is: 'offered', filter: f }; }
  if ((y = /^you've cast (\w+) or more noncreature spells this turn$/.exec(s)) && num(y[1]) > 0) return { is: 'castNon', min: num(y[1]) };
  if ((y = /^(?:an?(other)? )?(.+?) entered the battlefield under your control this turn$/.exec(s))) { const f = filterOf(y[2]); return f && { is: 'arrived', filter: { ...f, ...(y[1] ? { other: true } : {}) }, min: 1 }; }
  if (s === '~ is in your graveyard') return { is: 'inGrave' };
  if (s === 'you gained and lost life this turn') return { is: 'and', of: [{ is: 'gained' }, { is: 'lostLife' }] };
  let d = /^you don't control (an? .+)$/.exec(s); if (d) { const k = conditionOf(`you control ${d[1]}`); return k && { is: 'not', of: k }; }
  if ((d = /^(?:its|that (?:creature|permanent|spell)'s) mana value (?:was|is) (\d+) or (less|greater)$/.exec(s)) || (d = /^that (?:creature|permanent) had mana value (\d+) or (less|greater)$/.exec(s))) return { is: 'piece', filter: { types: ['card'], ...(d[2] === 'less' ? { maxMv: +d[1] } : { minMv: +d[1] }) } };
  if (/^you(?:'ve)? lost life this turn$/.test(s)) return { is: 'lostLife' };
  let g = /^you have (\w+) or more cards in your graveyard$/.exec(s); if (g && num(g[1]) > 0) return { is: 'graveyard', min: num(g[1]) };
  if (/^you control a creature with the greatest power among creatures on the battlefield$/.test(s)) return { is: 'most', stat: 'p', filter: creature() };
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
/** One of these in hand to show, or in play to point at. */
const shown = (f: Filter): Condition => ({ is: 'or', of: [{ is: 'inHand', filter: f }, { is: 'control', filter: { ...f, who: 'you' }, min: 1 }] });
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
  if ((m = /^[Yy]ou may (behold an? (.+?)|reveal an? (.+?) card from your hand)\. (?:If|When) you do(?: or if you control another (.+?))?, (.+)$/s.exec(s))) { const f = filterOf(m[2] ?? m[3]), e = f && effectsOf(cap(m[5]), ctx); return f && e && [{ do: 'if', cond: m[2] || m[4] ? shown({ ...f, ...(m[4] ? { other: true } : {}) }) : { is: 'inHand', filter: f }, then: e }]; }
  if ((m = /^(?:[Yy]ou may s|S|s)acrifice any number of (other )?([^.]+?)(, then (?=[^.]+\.$)|\. If you do, |\. When you do, |\. )(.+)$/s.exec(s)) && !/ with |reveal|search|each /.test(m[2])) { const f = filterOf(m[2].replace(/s,? and\/or /g, 's or ').replace(/^permanents you control$/, 'permanents')), t = cap(m[4]).replace(/ this way$/, '').replace(/\b(that many|that much)\b/g, 'X').replace(/^Each opponent loses that/, 'Each opponent loses X'), e = f && /\bX\b|sacrificed this way/.test(t) ? effectsOf(t, ctx) : undefined; return f && e && [{ do: 'offering', filter: { ...f, who: undefined, ...(m[1] ? { other: true } : {}) }, then: e }]; }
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
  if (/^Destroy all creatures\. You gain life equal to the number of creatures you controlled that were destroyed this way\.$/.test(s)) return [{ do: 'gain', n: { of: 'count', filter: creature({ who: 'you' }), times: 1 }, who: 'you' }, { do: 'destroy', on: { every: creature() } }];
  if (/^Destroy all creatures\. Each player loses life equal to the number of creatures they controlled that were destroyed this way\.$/.test(s)) return [{ do: 'tax', filter: creature(), times: 1, all: true, lose: true }, { do: 'destroy', on: { every: creature() } }];
  if ((m = /^Search your library for an? (.+?) card, put it onto the battlefield, attach it to a creature you control, then shuffle\.$/.exec(s))) { const f = filterOf(m[1]); return f && [{ do: 'search', filter: f, n: 1, to: 'field', tapped: false }, { do: 'rearm' }]; }
  if (/^Tap all creatures target player controls\. Those creatures don't untap during that player's next untap step\.$/.test(s)) return [{ do: 'focus', then: [{ do: 'freeze', on: { every: creature({ who: 'opp' }) } }] }];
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
  if ((m = /^your life total becomes (\d+)$/.exec(s))) return [{ do: 'setLife', n: +m[1], mine: true }];
  if ((m = /^(~|it|that creature|target creature(?: you control)?) must be blocked this turn if able$/.exec(s))) { const on = onOf(m[1]); return on && [{ do: 'pump', p: 0, t: 0, keys: ['lure'], on }]; }
  if ((m = /^discard cards equal to (.+)$/.exec(s))) { const n = amountOf(m[1]); return n === undefined ? undefined : [{ do: 'discard', n, who: 'you' }]; }
  if (/^attach target (?:Aura or )?Equipment(?: you control)? to target (?:.+? )?creature(?: you control)?$/.test(s)) return [{ do: 'rearm' }];
  if (/^~ deals damage to each player equal to half that player's life total, rounded down$/.test(s)) return [{ do: 'lose', n: 0, who: 'each', half: 'down' }];
  if ((m = /^you and that player each draw (that many|two|three|a) cards?$/.exec(s))) { const n: Amount = m[1] === 'that many' ? { of: 'that', times: 1 } : num(m[1]); return [{ do: 'draw', n, who: 'you' }, { do: 'draw', n, who: 'that' }]; }
  if ((m = /^gain control of (up to one )?target (.+?) for as long as (?:you control ~|~ remains on the battlefield|~ is on the battlefield)$/.exec(s))) { const f = filterOf(m[2]); return f && /^(?:creature|artifact|enchantment|permanent)$/.test(f.types.join()) ? [{ do: 'charm', on: { target: { ...f, who: 'opp' }, upTo: 1, optional: !!m[1] } }] : undefined; }
  if ((m = /^for each opponent, gain control of (?:up to one )?target (.+?) that player controls( until end of turn)?$/.exec(s)) && !m[2]) { const f = filterOf(m[1]); return f && [{ do: 'apiece', filter: { ...f, who: 'opp' }, how: 'steal' }]; }
  if (/^you and target opponent each create a Treasure token$/.test(s)) return [{ do: 'make', what: 'Treasure', n: 1, who: 'you' }, { do: 'make', what: 'Treasure', n: 1, who: 'opp' }];
  if ((m = /^investigate X times(?:, where X is (.+))?$/.exec(s))) { const n: Amount | undefined = m[1] ? amountOf(m[1]) : { of: 'x', times: 1 }; return n === undefined ? undefined : [{ do: 'make', what: 'Clue', n, who: 'you' }]; }
  if ((m = /^put a loyalty counter on ~$/.exec(s))) return [{ do: 'pledge', n: 1, self: true }];
  if (/^put a \+1\/\+1 counter on each creature you control and a loyalty counter on each other planeswalker you control$/.test(s)) return [{ do: 'counters', n: 1, on: { every: creature({ who: 'you' }) } }, { do: 'pledge', n: 1, rest: true }];
  if ((m = /^put a shield counter on each of up to (two|three) target creatures$/.exec(s))) return [{ do: 'mark', key: 'shield', on: { target: creature({ who: 'you' }), upTo: num(m[1]), optional: true } }];
  if ((m = /^(destroy|exile) (up to one target [^,]+?) and (up to one target [^,]+?)$/.exec(s))) { const a = onOf(m[2]), b = onOf(m[3]); return a && b && [{ do: m[1] as 'destroy', on: a }, { do: m[1] as 'destroy', on: b }]; }
  if ((m = /^for each (.+?), create (an? (?:tapped )?)(.+)$/.exec(s)) && !/ of (?:them|those)|opponent|player/.test(m[1])) { const n = amountOf(m[1]), a = n !== undefined && typeof n !== 'number' ? clause(`create a ${/tapped/.test(m[2]) ? 'tapped ' : ''}${m[3]}`, ctx) : undefined; return a?.length === 1 && a[0].do === 'token' ? [{ ...a[0], n: n! }] : a?.length === 1 && a[0].do === 'make' ? [{ ...a[0], n: n! }] : undefined; }
  if ((m = /^(?:~|it) deals (?:X )?damage to each creature and planeswalker your opponents control(?: equal to (.+))?$/.exec(s)) || (m = /^~ deals (X|\d+) damage to each creature and planeswalker your opponents control$/.exec(s))) { const n: Amount | undefined = !m[1] || m[1] === 'X' ? { of: 'x', times: 1 } : /^\d+$/.test(m[1]) ? +m[1] : amountOf(m[1]); return n === undefined ? undefined : [{ do: 'damage', n, to: { every: { types: ['creature', 'planeswalker'], who: 'opp' } } }]; }
  if (/^gain life equal to the power of target creature you control$/.test(s)) return [{ do: 'aim', on: onOf('target creature you control')! }, { do: 'gain', n: { of: 'thatPower', times: 1 }, who: 'you' }];
  if (/^it deals damage equal to its power to the player(?: or planeswalker)? it's attacking$/.test(s)) return [{ do: 'damage', n: { of: 'thatPower', times: 1 }, to: 'opp' }];
  if (s === 'PALISADE') return [{ do: 'raze' }];
  if (/^investigate that many times$/.test(s)) return [{ do: 'make', what: 'Clue', n: { of: 'that', times: 1 }, who: 'you' }];
  if ((m = /^(?:you may )?cast an? (?:(.+?) )?spell from your hand without paying its mana cost$/.exec(s))) { const f = m[1] ? filterOf(`${m[1]} spell`) : { types: ['card'] }; return f && [{ do: 'freebie', filter: f }]; }
  if ((m = /^return another (target .+? card(?: .+?)?) from your graveyard to (.+)$/.exec(s))) return clause(`return ${m[1]} from your graveyard to ${m[2]}`, ctx);
  if ((m = /^return (target .+? card(?: .+?)?) from your graveyard to the battlefield with (a|one|two|three) (?:additional )?\+1\/\+1 counters? on it$/.exec(s))) { const a = clause(`return ${m[1]} from your graveyard to the battlefield`, ctx); return a && [...a, { do: 'counters', n: num(m[2]), on: 'made' }]; }
  if (/^tap or untap (?:another )?target permanent$/.test(s) && / another /.test(s)) return clause('tap or untap target permanent', ctx);
  if (/^transform ~ at the beginning of the next upkeep$/.test(s)) return [{ do: 'soon', then: [{ do: 'flip' }] }];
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
  if (s === "Your opponents can't cast spells during your turn.") return [{ rule: 'guard', ...more }];
  if ((m = /^If (?:an? )?(.+?) (?:source )?you control(?: with an? (odd|even) mana value)? would deal damage(?: to a permanent or player)?, it deals (?:double that|twice that much) damage(?: to that permanent or player)? instead\.$/.exec(s)) && !m[2]) { const g = m[1].replace(/ source$/, ''), f = g === 'source' ? undefined : filterOf(/spell$/.test(g) ? g : g); return f && !f.countered ? [{ dmg: { times: 2, of: f, perm: true }, ...more }] : undefined; }
  if ((m = /^The first (.+?) spell you cast each turn costs \{(\d)\} less to cast\.$/.exec(s))) { const f = filterOf(`${m[1]} spell`); return f && !/face-down|kicked/.test(m[1]) ? [{ cheaper: { filter: f, n: +m[2] }, cond: { is: 'firstOf', filter: f } }] : undefined; }
  if ((m = /^Each creature you control has ([a-z ]+) if it's white, ([a-z ]+) if it's blue, ([a-z ]+) if it's black, ([a-z ]+) if it's red, and ([a-z ]+) if it's green\.$/.exec(s))) return m.slice(1).map((k, i) => ({ filter: creature({ who: 'you', colors: 1 << i }), keys: [k], ...more }));
  if ((m = /^(.+? )?[Ss]pells you cast from (your graveyard|exile|your graveyard or from exile|anywhere other than your hand) cost \{(\d)\} less to cast\.$/.exec(s))) { const f = m[1] ? filterOf(`${low(m[1].trim())} spell`) : { types: ['card'] }; return f && [{ cheaper: { filter: f, n: +m[3], from: m[2] === 'your graveyard' ? 'grave' : m[2] === 'exile' ? 'exile' : 'away' }, ...more }]; }
  if ((m = /^(.+? )?[Ss]pells you cast have convoke\.$/.exec(s))) { const f = m[1] ? filterOf(`${low(m[1].trim())} spell`) : { types: ['card'] }; return f && [{ helpOf: f, ...more }]; }
  if (s === 'If an opponent would gain life, that player loses that much life instead.') return [{ rule: 'bitter', ...more }];
  if ((m = /^(Creatures(?: .+?)?|.+? you control|.+? your opponents control) can't block\.$/.exec(s)) && !/~/.test(s)) { const f = filterOf(low(m[1])); return f && [{ filter: f, keys: ["can't block"], ...more }]; }
  if ((m = /^You may (play lands and )?cast spells with mana value (\d+) or greater from the top of your library\.$/.exec(s))) return [{ topCast: { types: ['card'], minMv: +m[2] }, ...more }, ...(m[1] ? [{ rule: 'topLands' as const, ...more }] : [])];
  if ((m = /^(?:Each creature|Creatures) (?:that's|that are|you control that are) attacking one of your opponents ha(?:s|ve) ([a-z ,]+)\.$/.exec(s))) { const k = keysOf(m[1]); return k && [{ filter: creature({ who: 'you', attacking: true }), keys: k, ...more }]; }
  if ((m = /^Prevent all combat damage that would be dealt to (.+? you control)\.$/.exec(s))) { const f = filterOf(m[1]); return f && [{ filter: f, keys: ['unhurt'], ...more }]; }
  if (/^If a creature you control attacking causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time\.$/.test(s)) return [{ rule: 'again attacks', ...more }];
  if ((m = /^If one or more (creature|artifact) tokens would be created under your control, those tokens plus an? (?:additional )?(.+? tokens?(?: with [a-z ]+)?) are created instead\.$/.exec(s))) { const t = tokenOf(m[2]); return t && [{ extraTokens: { each: false, token: t.token, of: m[1] }, ...more }]; }
  if (/^[Ww]henever you tap a land for mana, add one mana of any type that land produced\.$/.test(s) && cond) return [{ rule: 'landMana', ...more }];
  if ((m = /^(.+?) spells with (flying|defender) you cast cost \{(\d)\} less to cast\.$/.exec(s))) { const f = filterOf(low(m[1])); return f && [{ cheaper: { filter: { ...f, has: m[2] }, n: +m[3] }, ...more }]; }
  if ((m = /^([A-Z][a-z]+) spells can't be countered\.$/.exec(s))) { const f = filterOf(m[1]); return f?.subs && [{ sureOf: f, ...more }]; }
  if ((m = /^Each creature spell you cast with toughness greater than its power costs \{(\d)\} less to cast\.$/.exec(s))) return [{ cheaper: { filter: { types: ['creature'], stout: true }, n: +m[1] }, ...more }];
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
  if (!out.forks && (m = /^As an additional cost to cast ~, (?!you may |behold )(.+)\.$/.exec(l))) {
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
  if ((m = /^(.+: .+?) This ability costs \{1\} less to activate for each (.+?)\.$/s.exec(l))) { const less = amountOf(m[2]), a = read({ ...c, name: '~', text: m[1], faces: undefined } as Card); if (less === undefined || a.unread.length || a.actives.length !== 1) return false; out.actives.push({ ...a.actives[0], less }); return true; }
  // Showing a card costs nothing, so it's always done. What it buys is asked about later.
  if (/^As an additional cost to cast ~, you may (?:behold an? [A-Z][a-z]+|reveal an? [A-Z][a-z]+ card from your hand(?: or choose an? [A-Z][a-z]+ you control)?)\.$/.test(l)) return true;
  if ((m = /^As an additional cost to cast ~, behold an? (.+?) or pay \{(\d)\}\.$/.exec(l))) { const f = filterOf(m[1]); if (!f) return false; out.statics.push({ selfCheaper: -+m[2], cond: { is: 'not', of: shown(f) } }); return true; }
  if ((m = /^As ~ enters, you may (behold an? (.+?)|reveal an? (.+?) card from your hand)\. (?:If you don't, ~ enters tapped|~ enters tapped unless you revealed an? \3 card this way or you control an? \3)\.$/.exec(l))) { const f = filterOf(m[2] ?? m[3]); if (!f) return false; out.tapped = shown(f); return true; }
  if ((m = /^Teamwork (\d+)$/.exec(l))) { (out.extras ??= []).push({ cost: { needs: [], mana: 0, team: +m[1] }, kick: true }); return true; }
  if (/^Creature cards you own that aren't on the battlefield have flash\.$/.test(l)) return true;
  if ((m = /^((?:\{[^}]+\})+): Put ~ onto the battlefield from the command zone\.$/.exec(l))) { const cost = costOf(m[1]); if (!cost || cost.x) return false; out.actives.push({ cost, effects: [{ do: 'arrive' }], from: 'command' }); return true; }
  if ((m = /^When you control (\w+) or more (.+?), (.+)$/.exec(l)) && num(m[1]) > 0) { const f = filterOf(m[2]), e = effectsOf(cap(m[3])); if (!f || !e) return false; out.triggers.push({ on: 'enters', who: 'you', filter: { ...f, who: 'you' }, cond: { is: 'control', filter: { ...f, who: 'you' }, min: num(m[1]) }, effects: e }); return true; }
  if (l === 'Whenever a player taps a land for mana, that player adds one mana of any type that land produced.') { out.statics.push({ rule: 'flare' }); return true; }
  // Keywords that do something, handed out to everybody.
  if ((m = /^(?:Lieutenant — |[A-Z][\w ]* — )?(As long as you control your commander, )?(.+? you control) have (?:([a-z ,]+) and )?(melee|prowess|afflict \d|exalted|convoke)\.$/.exec(l))) {
    const f = filterOf(low(m[2])), keys = m[3] ? keysOf(m[3]) : [], cond = m[1] ? { is: 'commander' as const } : undefined, more = cond ? { cond } : {}; if (!f || !keys || /spells/.test(m[2])) return false; if (keys.length) out.statics.push({ filter: f, keys, ...more });
    if (m[4] === 'exalted') { if (!f.types.includes('creature') && !f.subs) return false; out.statics.push({ filter: f, keys: ['exalted'], ...more }); }
    else if (m[4] === 'melee') out.triggers.push({ on: 'attacks', who: 'you', filter: f, ...more, effects: [{ do: 'pump', p: 1, t: 1, keys: [], on: 'that' }] });
    else if (m[4] === 'prowess') out.triggers.push({ on: 'cast', who: 'you', filter: { types: ['card'], not: ['creature'] }, ...more, effects: [{ do: 'pump', p: 1, t: 1, keys: [], on: { every: f } }] });
    else if (m[4].startsWith('afflict')) out.triggers.push({ on: 'blocked', who: 'you', filter: f, ...more, effects: [{ do: 'lose', n: +m[4].slice(8), who: 'that' }] });
    else return false; return true;
  }
  if (l === 'Myriad, myriad') { for (let i = 0; i < 2; i++) out.triggers.push({ on: 'attacks', self: true, effects: [{ do: 'myriad', on: 'self' }] }); return true; }
  return false;
}
export function settle5(out: Script, spell = true): void {
  if (!out.forks) return; const costs = out.forks; delete out.forks; if (out.unread.length) return;
  const plain = (k: Cost) => Object.keys(k).every((x) => ['needs', 'mana', 'life', 'sac', 'sacN', 'discard', 'discardOf', 'lift', 'crowd', 'crowdOf', 'grave', 'gear'].includes(x)); if (out.counter && !out.counter.or && !out.x && costs.every(plain)) { out.toll = costs; return; }
  if (!spell && !out.extras?.length && !out.spree && !out.x && costs.every(plain)) { out.extras = costs.map((cost) => ({ cost, must: true })); return; }
  if (out.spree || out.extras?.length || out.counter || out.x || !out.spell.length || /"gone/.test(JSON.stringify(out.spell))) { out.unread.push('Its additional cost'); return; }
  out.extras = costs.map((cost) => ({ cost, effects: out.spell })); out.spree = 'one'; out.spell = [];
}
