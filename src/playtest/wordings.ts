// A third layer of card wording. phrases.ts asks here last, so this only sees what nothing else understood.
import { mask } from './mana.ts';
import type { Card } from '../core/cards.ts';
import { amountOf, clause, COLOR, conditionOf, costOf, effectsOf, eventOf, filterOf, keysOf, num, onOf, type Amount, type Condition, type Cost, type Ctx, type Effect, type Filter, type Head, type On, type Script, type Static } from './reader.ts';

const cap = (s: string) => s[0].toUpperCase() + s.slice(1), low = (s: string) => s[0].toLowerCase() + s.slice(1);
const creature = (more: Partial<Filter> = {}): Filter => ({ types: ['creature'], ...more });
const COUNTS = '(an?|one|two|three|four|five|six|seven|eight|ten|\\d+)';

/** Small rewrites, before a card is taken line by line. */
export function tidy(text: string, c: Card): string {
  let s = text;
  if (/Legendary/.test(c.type)) s = s.replace(/ on (?:him|her)\b/g, ' on ~').replace(/, (?:he|she) deals /g, ', ~ deals ');
  s = s.replace(/\b(create|creates) ([A-Z][\w' -]*(?:, [\w' -]+?)?), (an? (?:tapped )?legendary )/g, '$1 $3');
  // "Creatures you control have prowess" and the like are one trigger that does it for all of them.
  s = s.replace(/^((?:Other )?(?:[A-Z][a-z]+s|[Cc]reatures|[a-z]+ creatures|[A-Z][a-z]+ creatures) you control) have prowess\.$/gm, 'Whenever you cast a noncreature spell, $1 get +1/+1 until end of turn.').replace(/, Other /g, ', other ').replace(/, Creatures you control get/g, ', creatures you control get');
  // "Exploit" is a sacrifice as it enters, and the line about exploiting is what follows from it.
  if (/^Exploit$/m.test(s)) { const then = /^When(?:ever)? ~ exploits a creature, (.+)$/m.exec(s); if (then) s = s.replace(/^Exploit\n?/m, '').replace(then[0], `When ~ enters, you may sacrifice a creature. If you do, ${then[1]}`); }
  // Things opponents may do instead: they'd rather let it happen.
  s = s.replace(/\b([Tt]arget opponent|[Tt]hat player|[Aa]n opponent|[Tt]arget player) may ([^."]+)\. If (?:they don't|the player doesn't|that player doesn't|no one does), ([a-z])/g, (_, _w: string, _d: string, c0: string) => c0.toUpperCase());
  s = s.replace(/((?:~|it) deals \S+ damage to (?:that player|each opponent|target opponent)|(?:each opponent|that player|target opponent) loses \S+ life) unless (?:they|that player|he or she) (?:sacrifices?|discards?|pays?) [^."]+\./g, '$1.');
  // Older cards say in two lines what newer ones say with "until ~ leaves the battlefield".
  s = s.replace(/^When ~ enters, (?:you may )?exile (.+?)\.\n((?:.*\n)*?)When ~ leaves the battlefield, return the exiled cards? to the battlefield under (?:its|their) owners?'?s? control\.$/m, 'When ~ enters, exile $1 until ~ leaves the battlefield.\n$2').replace(/\n\n/g, '\n').trim();
  s = s.replace(/^~ enters(?: the battlefield)? tapped (with .+ counters? on it.*\.)$/gm, '~ enters tapped.\n~ enters $1');
  s = s.replace(/ Activate no more than (twice|three times) each turn\./g, ' Activate only no more than $1 each turn.');
  // Which card is discarded is up to the pilot here.
  s = s.replace(/\b(Discard (?:a|two) cards?) at random(?=[:,])/g, '$1').replace(/^(As an additional cost to cast ~, discard (?:a|two) cards?) at random\.$/gm, '$1.');
  s = s.replace(/^(?:Converge|Adamant|Morbid|Raid|Delirium|Ferocious|Formidable|Revolt|Spell mastery|Threshold|Void|Hellbent|Corrupted|Celebration|Descend \d|Addendum|Coven|Bloodrush|Undergrowth|Domain|Metalcraft|Fateful hour) — (?=~ enters|If )/gm, '');
  if (/Instant|Sorcery/.test(c.type)) s = s.replace(/^(?:Converge|Adamant|Morbid|Raid|Delirium|Ferocious|Formidable|Revolt|Spell mastery|Threshold|Void|Hellbent|Corrupted|Celebration|Addendum|Coven|Undergrowth|Domain|Metalcraft|Fateful hour|Strive|Lieutenant|Rally|Landfall|Vivid|Will of the council|Descend \d) — /gm, '');
  s = s.replace(/\bIf you cast ~ during your main phase, you may exile/g, 'You may exile').replace(/^X can't be 0\.$\n?/m, '');
  // "Add A. If C, add B instead." is two mana abilities.
  s = s.replace(/^(\{T\}): Add ([^.]+)\. If ([^.]+), add ([^.]+) instead\.$/gm, '$1: Add $4. Activate only if $3.\n$1: Add $2.');
  if (/Creature/.test(c.type) && /^Bestow\b/m.test(s)) s = s.split('\n').filter((l) => !/^Enchanted creature /.test(l)).join('\n');
  if (/^(?:Morph|Megamorph|Disguise)\b/m.test(s)) s = s.replace(/^As ~ is turned face up, /gm, 'When ~ is turned face up, ');
  return s;
}

export function events3(e: string): Head[] | undefined {
  let m;
  switch (e) {
    case '~ attacks and isn\'t blocked': return [{ on: 'unblocked', self: true }];
    case 'one or more creatures attack': return [{ on: 'youAttack', who: 'any', min: 1 }];
    case 'an opponent attacks you with two or more creatures, draws their second card each turn, or casts their second spell each turn': return [{ on: 'youAttack', who: 'opp', toward: true, min: 2 }, { on: 'draw', who: 'opp', nth: 2 }, { on: 'cast', who: 'opp', nth: 2 }];
    case 'a permanent you control enters tapped': return [{ on: 'enters', filter: { types: ['permanent'], who: 'you' }, bent: true }];
    case 'an artifact or creature an opponent controls enters untapped': return;
  }
  if ((m = /^you cast an? (.+?) spell or an? (.+ you control) enters$/.exec(e))) { const f = filterOf(m[1]), h = filterOf(m[2]); return f && h ? [{ on: 'cast', who: 'you', filter: f }, { on: 'enters', filter: h }] : undefined; }
  if ((m = /^you draw your (second|third|fourth|fifth|sixth) card each turn$/.exec(e))) return [{ on: 'draw', who: 'you', nth: { second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6 }[m[1] as 'third'] }];
  if (e === 'an opponent loses life for the first time during each of their turns') return [{ on: 'loses', who: 'opp', once: true, cond: { is: 'theirs' } }];
  if ((m = /^you attack a player with one or more (.+)$/.exec(e))) { const f = filterOf(`${m[1]} you control`); return f && [{ on: 'youAttack', who: 'you', filter: f, batch: true }]; }
  if (/^~ attacks (?:an opponent|a player|a player or planeswalker)$/.test(e)) return [{ on: 'attacks', self: true }];
  if (e === '~ attacks for the first time each turn') return [{ on: 'attacks', self: true, once: true }];
  if ((m = /^(?:one or more|an?) (.+?) cards? (?:are|is) put into your graveyard from your library$/.exec(e))) { const f = filterOf(m[1]); return f && [{ on: 'milled', who: 'you', filter: f, ...(/^one/.test(e) ? { batch: true } : {}) }]; }
  if ((m = /^a player mills one or more (.+?) cards$/.exec(e))) { const f = filterOf(m[1]); return f && [{ on: 'milled', who: 'any', filter: f, batch: true }]; }
  if (/^you put one or more -1\/-1 counters on a creature$/.test(e)) return [{ on: 'withered', who: 'you' }];
  if ((m = /^another (.+?) you own dies$/.exec(e))) return eventOf(`another ${m[1]} you control dies`);
  if (e === '~ dies or is put into exile from the battlefield') return [{ on: 'dies', self: true }];
  if (e === 'an opponent draws a card except the first one they draw in each of their draw steps') return [{ on: 'draw', who: 'opp' }];
  if ((m = /^(.+?), ((?:a|an|you|another|~) .+?), or ((?:a|an|you|another|~) .+)$/.exec(e))) { const all = [m[1], m[2], m[3]].map(eventOf); return all.every((x) => x) ? all.flatMap((x) => x!) : undefined; }
  return;
}

const party = /^(?:the number of )?creatures? in your party$/;
export function amounts3(s: string, times: number): Amount | undefined {
  let m;
  if (party.test(s)) return { of: 'party', times };
  if (/^(?:the number of )?creatures? (?:that attacked|you attacked with) this turn$/.test(s)) return { of: 'charged', times };
  if (/^(?:the number of )?Auras? attached to (?:it|~)$/.test(s)) return { of: 'auras', times };
  if (/^(?:the number of )?Equipment attached to (?:it|~)$/.test(s)) return { of: 'gear', times };
  if (/^(?:the number of )?(?:Auras? and Equipment|Aura and Equipment) attached to (?:it|~)$/.test(s)) return { of: 'worn', times };
  if (/^(?:the number of )?colors? of mana spent to cast (?:it|~)$/.test(s)) return { of: 'hues', times };
  if (/^(?:the number of )?cards? in (?:that player's|their|target opponent's|target player's) hand$/.test(s)) return { of: 'theirCards', times };
  if (/^(?:the number of )?tokens? you(?:'ve)? created this turn$/.test(s)) return { of: 'minted', times };
  if (/^(?:the number of )?instant and sorcery spells? you've cast this turn$/.test(s)) return { of: 'spellings', times };
  if (/^the greatest power among other creatures you control$/.test(s)) return { of: 'greatest', times };
  if ((m = /^colors? among (.+)$/.exec(s))) { const f = filterOf(m[1]); return f && { of: 'colors', filter: f, times }; }
  if (/^(?:the number of )?other attacking creatures?$/.test(s)) return { of: 'attackers', times, plus: -1 };
  if (/^that card's power$/.test(s)) return { of: 'lastPower', times };
  if (/^the amount of life they lost this turn$/.test(s)) return { of: 'theirLoss', times };
  if (/^the mana value of that (?:spell|card|creature|permanent)$/.test(s)) return { of: 'thatMv', times };
  if (/^other instant (?:and|or) sorcery spells? you've cast(?: before it)? this turn$/.test(s)) return { of: 'spellings', times, plus: -1 };
  if (/^that card's mana value$/.test(s)) return { of: 'lastMv', times };
  if (/^(?:the number of )?.+ you control (?:with|that are|that's) .+$/.test(s)) { const f = filterOf(s.replace(/^the number of /, '')); return f && { of: 'count', filter: f, times }; }
  if (/^counters? on (?:it|~)$/.test(s)) return { of: 'tally', times };
  if (/^(?:the number of )?cards? in your library$/.test(s)) return { of: 'library', times };
  if (/^(?:the number of )?cards? you've drawn this turn$/.test(s)) return { of: 'drawn', times };
  if (/^the damage dealt this way$/.test(s)) return { of: 'that', times };
  if ((m = /^the (?:total|combined) (mana value|power|toughness) of (.+)$/.exec(s))) { const f = filterOf(m[2]); return f && f.who !== 'opp' ? { of: 'sum', stat: m[1] === 'power' ? 'p' : m[1] === 'toughness' ? 't' : 'mv', filter: f, times } : undefined; }
  if ((m = /^(.+) minus one$/.exec(s))) { const a = amountOf(m[1]); return a !== undefined && typeof a !== 'number' && a.plus === undefined ? { ...a, plus: -1 } : undefined; }
  if (/^(?:the number of )?creatures? blocking it$/.test(s)) return { of: 'that', times };
  return;
}

export function conds3(s: string): Condition | undefined {
  let m;
  if ((m = /^(?:at least )?(?:(one|two|three|four|five) )?(white|blue|black|red|green) mana was spent to cast (?:it|~|this spell)$/.exec(s))) return { is: 'spent', colors: 1 << COLOR.indexOf(m[2]), min: m[1] ? num(m[1]) : 1 };
  if ((m = /^((?:\{[WUBRG]\})+) was spent to cast (?:it|~)$/.exec(s)) && new Set(m[1].match(/\{.\}/g)).size === 1) return { is: 'spent', colors: mask(m[1]), min: m[1].length / 3 };
  if ((m = /^you attacked with (\w+) or more creatures this turn$/.exec(s))) return { is: 'chargedN', min: num(m[1]) };
  if ((m = /^an opponent (?:was dealt|lost) (\w+) or more (?:damage|life) this turn$/.exec(s)) && num(m[1]) > 0) return { is: 'drainedN', min: num(m[1]) };
  if ((m = /^(?:~|it) has (\w+) or more ([a-z]+) counters on it$/.exec(s)) && num(m[1]) > 0 && m[2] !== 'lore') return { is: 'tally', min: num(m[1]) };
  if ((m = /^you have an? (.+?) card in your hand$/.exec(s))) { const f = filterOf(m[1]); return f && { is: 'inHand', filter: f }; }
  if (s === 'any of those creatures have power or toughness equal to the drawn card\'s mana value') return;
  if ((m = /^defending player controls an? (.+)$/.exec(s))) { const f = filterOf(m[1]); return f && { is: 'allHave', filter: f }; }
  if ((m = /^(.+?) or ((?:you|~|it|an opponent|there) .+)$/.exec(s))) { const a = conditionOf(m[1]), b = conditionOf(m[2]); return a && b && { is: 'or', of: [a, b] }; }
  if ((m = /^you control at least (\w+) other (.+)$/.exec(s)) && num(m[1]) > 0) { const f = filterOf(`other ${m[2]} you control`); return f && { is: 'control', filter: { ...f, who: undefined }, min: num(m[1]) }; }
  if ((m = /^~ has fewer than (\w+) \+1\/\+1 counters on it$/.exec(s))) return { is: 'not', of: { is: 'grown', min: num(m[1]) } };
  if (s === 'it attacked this turn' || s === '~ attacked this turn') return { is: 'charged' };
  if (s === 'an opponent is the monarch') return { is: 'theirMonarch' };
  if ((m = /^a player lost (\w+) or more life this turn$/.exec(s)) && num(m[1]) > 0) return { is: 'lostN', min: num(m[1]) };
  if ((m = /^it didn't have (\w+)$/.exec(s))) return { is: 'piece', filter: { types: ['card'], lacks: m[1] } };
  if (s === "you've drawn more than one card this turn") return { is: 'drawn', min: 2 };
  if ((m = /^you've drawn (\w+) or more cards this turn$/.exec(s)) && num(m[1]) > 0) return { is: 'drawn', min: num(m[1]) };
  if ((m = /^(?:it was|that card was|it's|that card is) an? (.+?)(?: card)?$/.exec(s))) { const f = filterOf(m[1]); return f && !['dressed', 'tapped', 'attacking', 'countered', 'token', 'charged', 'hurt', 'fighting'].some((k) => f[k as 'tapped'] !== undefined) ? { is: 'piece', filter: f } : undefined; }
  if (s === "you've cast two or more spells this turn") return { is: 'cast', min: 2 };
  return;
}

/** Protection from kinds of things rather than colors. */
const FROM: Record<string, string[]> = { artifacts: ['artifact'], creatures: ['creature'], enchantments: ['enchantment'], multicolored: ['multicolored'], monocolored: ['monocolored'], everything: ['everything'], instants: ['instant'], sorceries: ['sorcery'], 'instants and from sorceries': ['instant', 'sorcery'], 'all colors': ['colored'], 'each color': ['colored'], 'colored spells': [], planeswalkers: ['walker'], lands: ['land'] };
export function clauses3(s: string, ctx: Ctx, q: (t: string) => Amount | undefined): Effect[] | undefined {
  let m;
  if (/^(?:you may )?have /.test(s)) { const t = s.replace(/^(?:you may )?have (.+?) (gain|get|deal|become|enter|tap|untap|fight)\b/, '$1 $2s').replace('becomess', 'becomes'); return t !== s ? clause(t, ctx) : undefined; }
  { const k = /^copy target instant or sorcery spell with mana value (\d) or less$/.exec(s); if (k) return [{ do: 'twin', max: +k[1] }]; }
  switch (s) {
    case 'put target card from your graveyard on top of your library': case 'put target card from a graveyard on top of its owner\'s library': return [{ do: 'regrow', filter: { types: ['card'] }, n: 1, to: 'top', tapped: false }];
    case 'gain control of all artifacts that player controls': return [{ do: 'plunder', filter: { types: ['artifact'] } }];
    case 'gain control of all creatures that player controls': return [{ do: 'plunder', filter: creature() }];
    case 'you may play the exiled card without paying its mana cost': case 'you may play that card without paying its mana cost': return [{ do: 'unhide' }];
    case 'harness ~': return [{ do: 'build', how: 'harness' }];
    case 'defending player gets a poison counter': return [{ do: 'poison', n: 1, who: 'that' }];
    case 'all creatures able to block ~ this turn do so': return [{ do: 'pump', p: 0, t: 0, keys: ['lure'], on: 'self' }];
    case 'all creatures able to block target creature this turn do so': return [{ do: 'pump', p: 0, t: 0, keys: ['lure'], on: { target: creature({ who: 'you' }), upTo: 1 } }];
    case 'search your library for a card, then shuffle and put that card on top': return [{ do: 'search', filter: { types: ['card'] }, n: 1, to: 'top', tapped: false }];
    case 'put a shield counter on it': case 'put a shield counter on ~': return [{ do: 'mark', key: 'shield', on: s.endsWith('~') ? 'self' : 'that' }];
    case 'copy target instant or sorcery spell': case 'copy target instant or sorcery spell you control': case 'copy target instant spell or sorcery spell': return [{ do: 'twin' }];
    case 'when you next cast an instant or sorcery spell this turn, copy that spell': return [{ do: 'twin', next: true }];
    case 'you may choose new targets for the copy': return [];
  }
  if ((m = /^(?:until end of turn, )?target commander (.+)$/.exec(s))) { const e = clause(`target creature you control ${m[1]}${/^until/.test(s) ? ' until end of turn' : ''}`, ctx); return e?.map((x) => ('on' in x && typeof x.on === 'object' && 'target' in x.on ? { ...x, on: { ...x.on, target: { ...x.on.target, cmd: true } } } as Effect : x)); }
  if ((m = /^you may cast a (?:(.+?) )?spell with mana value (\d+) or less from your hand without paying its mana cost$/.exec(s))) { const f = m[1] ? filterOf(m[1]) : { types: ['card'] }; return f && [{ do: 'freebie', filter: { ...f, maxMv: +m[2] } }]; }
  if ((m = /^put an? shield counter on (.+)$/.exec(s))) { const on = onOf(m[1]); return on ? [{ do: 'mark', key: 'shield', on }] : undefined; }
  if ((m = /^(?:target player shuffles|shuffle) (?:up to )?(\w+) target cards from (?:their|your) graveyard into (?:their|your) library$/.exec(s)) && num(m[1]) > 0) return [{ do: 'recycle', who: 'you', n: num(m[1]) }];
  if ((m = /^destroy all (\w+) and (\w+)$/.exec(s)) || (m = /^destroy all (\w+), (\w+), and (\w+)$/.exec(s))) { const f = m.slice(1).map((x) => filterOf(x)); return f.every((x) => x && x.types.length === 1 && !x.subs && x.types[0] !== 'card') ? [{ do: 'destroy', on: { every: { types: f.map((x) => x!.types[0]) } } }] : undefined; }
  if ((m = /^sacrifice (?:~|it) unless (?:you )?(.+)$/.exec(s))) {
    const cond = conditionOf(m[1]); if (cond) return [{ do: 'if', cond: { is: 'not', of: cond }, then: [{ do: 'sacSelf' }] }];
    if (/^discard a card at random$/.test(m[1])) m[1] = 'discard a card'; const cost = costOf(cap(m[1])); return cost && !cost.x && !cost.sacX && !cost.tap ? [{ do: 'echo', cost, every: true }] : undefined;
  }
  if ((m = /^destroy that creature at end of combat$/.exec(s))) return [{ do: 'after', then: [{ do: 'destroy', on: 'that' }] }];
  if ((m = /^(?:until end of turn, )?(target .+?|enchanted creature|~|creatures you control) (?:gets? \+(\d)\/\+(\d) and )?gains? "When (?:~|this creature) dies, return (?:it|~|that card) to the battlefield (tapped )?under its owner's control(?: with (an?|two|three) \+1\/\+1 counters? on it)?( and you create a Treasure token)?\.?"(?: until end of turn)?$/.exec(s))) {
    const on = m[1] === 'creatures you control' ? { every: creature({ who: 'you' }) } : onOf(m[1]); return on ? [...(m[2] ? [{ do: 'pump', p: +m[2], t: +m[3], keys: [], on } as Effect] : []), { do: 'cheat', on: typeof on === 'object' && 'target' in on ? { ...on, target: { ...on.target, who: 'you' } } : on, tapped: !!m[4], plus: m[5] ? num(m[5]) : 0, ...(m[6] ? { gold: true } : {}) }] : undefined;
  }
  if ((m = /^(it|~|.+?) gets? \+(\d+)\/\+(\d+) until end of turn for each (.+)$/.exec(s))) { const on = onOf(m[1]), per = amountOf(m[4]); return on && per !== undefined && typeof per !== 'number' ? [{ do: 'pump', p: +m[2] ? { ...per, times: per.times * +m[2] } : 0, t: +m[3] ? { ...per, times: per.times * +m[3] } : 0, keys: [], on }] : undefined; }
  if ((m = /^add (\{[WUBRGC]\})(?: or (\{[WUBRGC]\}))? for each (.+)$/.exec(s.replace(/\{[a-z]\}/g, (x) => x.toUpperCase())))) { const per = amountOf(m[3]); return per === undefined ? undefined : [{ do: 'mana', colors: [mask(m[1] + (m[2] ?? ''))], any: 0, n: per }]; }
  if ((m = /^(that player|target player|target opponent|each opponent|~'s controller) (?:discards|draws|loses) .+$/.exec(s))) return;
  if ((m = /^for each opponent, (exile|destroy|tap|gain control of|return) up to one target (.+?) that player controls( until ~ leaves the battlefield| to its owner's hand| until end of turn)?$/.exec(s))) {
    const f = filterOf(m[2]); if (!f || m[1] === 'gain control of' || (m[1] === 'return') !== / hand/.test(m[3] ?? '')) return;
    return [{ do: 'apiece', filter: { ...f, who: 'opp' }, how: /until ~/.test(m[3] ?? '') ? 'until' : m[1] === 'return' ? 'bounce' : m[1] as 'exile' }];
  }
  if ((m = /^put an? \+1\/\+1 counter on (~|it) for each (.+)$/.exec(s))) { const per = amountOf(m[2]); return per !== undefined && typeof per !== 'number' ? [{ do: 'counters', n: per, on: m[1] === '~' ? 'self' : 'that' }] : undefined; }
  if ((m = /^(.+?) gets? \+X\/-X(?: until end of turn)?$/.exec(s))) { const on = onOf(m[1]), n = q('X'); return on && n !== undefined ? [{ do: 'pump', p: 0, t: n, keys: [], on, minus: true }, { do: 'pump', p: n, t: 0, keys: [], on: 'that' }] : undefined; }
  if (/^exile up to one target card from an opponent's graveyard$/.test(s)) return [{ do: 'graveExile', who: 'opp', one: true }];
  if (/^(?:target player searches their library for a card, then shuffles and puts that card on top)$/.test(s)) return [{ do: 'search', filter: { types: ['card'] }, n: 1, to: 'top', tapped: false }];
  if ((m = /^return (?:that card|it) to (?:the battlefield( tapped)? under (your|its owner's) control|its owner's hand|your hand)(?: with (an?|two|three) (?:additional )?\+1\/\+1 counters? on it)?$/.exec(s))) return [{ do: 'revive', to: /battlefield/.test(s) ? 'field' : 'hand', ...(m[1] ? { tapped: true } : {}), ...(m[3] ? { plus: num(m[3]) } : {}) }];
  if ((m = /^return (?:up to one )?target (.+?) card with mana value less than or equal to ~'s power from your graveyard to (the battlefield|your hand)$/.exec(s))) { const f = filterOf(m[1]); return f && [{ do: 'regrow', filter: { ...f, maxX: { of: 'selfPower', times: 1 } }, n: 1, to: m[2] === 'your hand' ? 'hand' : 'field', tapped: false }]; }
  if ((m = /^put an? (.+?) card from your hand onto the battlefield tapped and attacking$/.exec(s))) { const f = filterOf(m[1]); return f && [{ do: 'drop', filter: f, tapped: true, charging: true }]; }
  if ((m = /^create (a|two|three|four|five|X) (?:tapped )?tokens? that(?:'s a copy|are copies|'re copies) of (target .+?|another target .+?|that creature|it), except (?:(?:it's|they're) not legendary and )?(?:it's|they're) an? (\d+)\/(\d+) (.+?)(?: in addition to (?:its|their) other .+?)?(?:,? and (?:it|they) ha(?:s|ve) (.+))?$/.exec(s.replace('that are copies', 'thatare copies').replace("that's a copy", "that's a copy")))) {
    const n = q(m[1] === 'a' ? 'a' : m[1]), on = onOf(m[2]), keys = m[6] ? keysOf(m[6]) : [], hue = COLOR.reduce((k, w, i) => (new RegExp(`\\b${w}\\b`).test(m![5]) ? k | (1 << i) : k), 0); if (n === undefined || !on || !keys) return; return [{ do: 'copy', on, n, plain: /not legendary/.test(s), ...(keys.length ? { keys } : {}), cut: { p: +m[3], t: +m[4], ...(hue ? { printedColors: hue } : {}) } }];
  }
  if ((m = /^(proliferate|investigate|scry \d|surveil \d|populate) (twice|three times)$/.exec(s))) { const e = clause(m[1], ctx); return e && Array.from({ length: m[2] === 'twice' ? 2 : 3 }, () => e).flat(); }
  if ((m = /^untap (it|~|that creature) and (all .+ you control|each .+ you control)$/.exec(s))) { const a = onOf(m[1]), b = onOf(m[2]); return a && b && [{ do: 'untap', on: a }, { do: 'untap', on: b }]; }
  if ((m = /^create (half )?(X|that many) (tapped )?(Food|Clue|Treasure) tokens(?:, rounded (up|down))?$/.exec(s))) { const n = q(m[2]); return typeof n === 'object' ? [{ do: 'make', what: m[4] as 'Food', n: m[1] ? { ...n, half: (m[5] ?? 'down') as 'up' } : n, ...(m[3] ? { tapped: true } : {}), who: 'you' }] : undefined; }
  if ((m = /^put target (.+?) card from a graveyard onto the battlefield under (?:its owner's|your) control( tapped)?$/.exec(s))) { const f = filterOf(m[1]); return f && [{ do: 'regrow', filter: f, n: 1, to: 'field', tapped: !!m[2], ...(/your control/.test(s) ? { anyone: true } : {}) }]; }
  if ((m = /^distribute (?:up to )?(that many|X|two|three|four|five|six|seven|eight|ten) \+1\/\+1 counters among (?:any number of|one or two|one, two, or three|up to \w+) (other )?target creatures(?: you control)?$/.exec(s))) { const n = q(m[1]); return n === undefined ? undefined : [{ do: 'counters', n, on: { target: creature({ who: 'you', ...(m[2] ? { other: true } : {}) }), upTo: 1 } }]; }
  if ((m = /^double the number of each kind of counter on (?:up to (one|two|three) )?(?:other )?target (?:creatures?|artifact, creature, or land|creatures and\/or artifacts you control|permanents?)(?: you control)?$/.exec(s))) return [{ do: 'double', on: { target: creature({ who: 'you' }), upTo: m[1] ? num(m[1]) : 1, optional: true } }];
  if ((m = /^return (it|that card) to your hand unless target opponent pays (\d+) life$/.exec(s))) return [{ do: 'revive', to: 'hand' }];
  if ((m = /^each opponent blights (\d)$/.exec(s))) return [{ do: 'blight', n: +m[1], who: 'opps' }];
  if ((m = /^copy it for each (.+)$/.exec(s))) { const n = amountOf(m[1]); return n !== undefined ? [{ do: 'gale', n }] : undefined; }
  if ((m = /^(put .+ onto the battlefield tapped and attacking) (?:that opponent|that player|defending player)$/.exec(s))) return clause(m[1], ctx);
  if (/ also gains /.test(s)) return clause(s.replace(' also gains ', ' gains ').replace(/^that creature/, 'it'), ctx);
  // "Target creature gains trample and gets +X/+X": the other way around is the same thing.
  if ((m = /^(.+?) gains? (.+?) and gets ([+-]\S+)( until end of turn)?(.*)$/.exec(s)) && !/"/.test(s)) return clause(`${m[1]} gets ${m[3]} and gains ${m[2]}${m[4] ?? ''}${m[5]}`, ctx);
  if ((m = /^put (an? [^,]+? counters?)(?:, (an? [^,]+? counters?))*,? and (an? [^,]+? counters?) on (target .+|~|it)$/.exec(s))) { const all = s.slice(4, s.lastIndexOf(' on ')).split(/, (?:and )?| and /), first = clause(`put ${all[0]} on ${m[4]}`, ctx), more = all.slice(1).map((c) => clause(`put ${c} on ${m![4] === '~' ? '~' : 'it'}`, ctx)); return first && more.every((x) => x) ? [...first, ...more.flatMap((x) => x!)] : undefined; }
  if ((m = /^put (an?|one|two|three|X) (?:([+-]1\/[+-]1) )counters? on an? (.+? you control)$/.exec(s))) { const f = filterOf(m[3]), n = q(m[1]); return f && n !== undefined && !(m[2] !== '+1/+1' && typeof n !== 'number') ? [{ do: 'counters', n: m[2] === '+1/+1' ? n : -(n as number), on: { target: f, upTo: 1 } }] : undefined; }
  if ((m = /^put X -1\/-1 counters on (.+)$/.exec(s))) { const on = onOf(m[1]), n = q('X'); return on && typeof n === 'object' ? [{ do: 'counters', n: { ...n, times: -n.times }, on }] : undefined; }
  if ((m = /^create a token that's a copy of (it|~|that creature|target .+?|another target .+?), except (?:it's|the token is|the token's) (?:an? .+? in addition to its other (?:types|creature types)|legendary)$/.exec(s)) && !/\d\/\d/.test(s)) return clause(`create a token that's a copy of ${m[1]}`, ctx);
  if ((m = /^create a token that's a copy of ((?:another )?target (?:artifact|enchantment|nonland permanent|permanent|artifact or creature|artifact or enchantment|creature or artifact)(?: you control)?)$/.exec(s))) { const on = onOf(m[1]); return on && typeof on === 'object' && 'target' in on ? [{ do: 'mimic', on }] : undefined; }
  if ((m = /^(exile|destroy|return|tap) (all|each) (.+?) (?:that (?:aren't|isn't|are not|is not|'s not)|that's not) (?:an? )?(\w+)( to (?:its|their) owners?'? ?s?'? hands?)?$/.exec(s))) {
    const f = filterOf(m[3].replace(/^(\w+)s$/, '$1s')), w = m[4].replace(/s$/, ''); if (!f || (m[1] === 'return') !== !!m[5]) return; const lack: Partial<Filter> | undefined = w === 'legendary' ? { legendary: false } : /^[A-Z]/.test(w) ? { not: [...(f.not ?? []), w] } : /^(?:artifact|enchantment|creature|land)$/.test(w) ? { not: [...(f.not ?? []), w] } : (COLOR.includes(w) ? { notColors: 1 << COLOR.indexOf(w) } : undefined); return lack && [{ do: m[1] === 'return' ? 'bounce' : m[1] as 'exile', on: { every: { ...f, ...lack } } }];
  }
  if ((m = /^return each creature without a \+1\/\+1 counter on it to its owner's hand$/.exec(s))) return [{ do: 'bounce', on: { every: creature({ bare: true }) } }];
  if ((m = /^put up to (two|three|four) (.+?) cards from your hand onto the battlefield( tapped)?$/.exec(s))) { const f = filterOf(m[2]); return f && Array.from({ length: num(m[1]) }, () => ({ do: 'drop' as const, filter: f, tapped: !!m![3] })); }
  if (s === 'if target player has fewer than nine poison counters, they get a number of poison counters equal to the difference') return [{ do: 'poison', n: 9, who: 'opp' }];
  if ((m = /^(target .+?) becomes an? .+ in addition to its other (?:types|creature types)$/.exec(s)) && !/copy|\d\/\d/.test(s)) { const on = onOf(m[1]); return on && [{ do: 'aim', on }]; }
  if ((m = /^until your next turn, you may cast (?:sorcery )?spells as though they had flash$/.exec(s))) return [{ do: 'never' }];
  if (/^each other player /.test(s)) return clause(s.replace(/^each other player/, 'each opponent'), ctx);
  if ((m = /^double (target .+?|~)'s power(?: until end of turn)?$/.exec(s))) { const on = m[1] === '~' ? 'self' as const : onOf(m[1]); return on ? [{ do: 'double', on, size: 'p' }] : undefined; }
  if ((m = /^up to (one|two|three) target (.+?) phases? out$/.exec(s)) || (m = /^target (.+?) phases out$/.exec(s))) { const f = filterOf(m[2] ?? m[1]); return f && !f.types.includes('card') ? [{ do: 'away', on: { target: f, upTo: m[2] ? num(m[1]) : 1, optional: !!m[2] } }] : undefined; }
  void q; return;
}

/** Effects that take more than one sentence. */
export function effects3(s: string, ctx: Ctx): Effect[] | undefined {
  let m;
  if (/^(?:R|r)eveal the top card of your library and put that card into your hand\. Each opponent loses life equal to that card's mana value\.$/.test(s)) return [{ do: 'quest', by: 'top', n: 1, rest: 'top', take: [{ filter: { types: ['card'] }, n: 1, to: 'hand' }] }, { do: 'lose', n: { of: 'lastMv', times: 1 }, who: 'opps' }];
  if ((m = /^[Ee]xile cards from the top of your library until you exile an? (.*?)nonland card with lesser mana value\. You may cast (?:that card|it) without paying its mana cost\. (?:Then p|P)ut (?:the rest|the exiled cards) on the bottom of your library in a random order\.$/.exec(s))) { const f = m[1].trim() ? filterOf(`${m[1].trim()} card`) : { types: ['card'] }; return f && [{ do: 'quest', by: 'until', rest: 'bottom', take: [{ filter: { ...f, not: ['land'], maxX: { of: 'thatMv', times: 1, plus: -1 } }, n: 1, to: 'cast' }] }]; }
  if ((m = /^You may discard your hand\. If you do, draw (\w+) cards\.$/.exec(s))) return [{ do: 'choose', modes: [[{ do: 'wheel', n: num(m[1]), who: 'you' }]], n: 1, upTo: true }];
  if (/^Target player draws cards equal to half the number of cards in their library and loses half their life\. Round up each time\.$/.test(s)) return [{ do: 'draw', n: { of: 'library', times: 1, half: 'up' }, who: 'you' }, { do: 'lose', n: 1, half: 'up', who: 'you' }];
  if (/^You gain half X life and draw half X cards\. Round down each time\.$/.test(s)) return [{ do: 'gain', n: { of: 'x', times: 1, half: 'down' }, who: 'you' }, { do: 'draw', n: { of: 'x', times: 1, half: 'down' }, who: 'you' }];
  if ((m = /^(.+? )?Shuffle ~ and your graveyard into (?:their owner's|your) library\.$/s.exec(s))) { const e = m[1] ? effectsOf(m[1].trim(), ctx) : []; return e && [...e, { do: 'recycle', who: 'you' }, { do: 'tuck', on: 'self' }]; }
  if ((m = /^Untap all creatures and gain control of them until end of turn\. They gain haste until end of turn\.$/.exec(s))) return [{ do: 'borrow', on: { every: creature() }, keys: ['haste'] }];
  if ((m = /^You may have that player lose (\d+) life\. If you do, (.+)$/s.exec(s))) { const e = effectsOf(cap(m[2]), ctx); return e && [{ do: 'lose', n: +m[1], who: 'that' }, ...e]; }
  if ((m = /^Search your library for a creature or land card and reveal it\. Put it onto the battlefield tapped if it's a land card\. Otherwise, put it into your hand\. Then shuffle\.$/.exec(s))) return [{ do: 'choose', modes: [[{ do: 'search', filter: { types: ['land'] }, n: 1, to: 'field', tapped: true }], [{ do: 'search', filter: creature(), n: 1, to: 'hand', tapped: false }]], n: 1, upTo: false }];
  if ((m = /^Exile target card from a graveyard\. If it was a (creature|land|noncreature) card, (.+)$/s.exec(s))) { const f = filterOf(m[1]), e = effectsOf(cap(m[2]), ctx); return f && e && [{ do: 'scour', filter: f, then: e }]; }
  if ((m = /^You may pay \{X\}, where X is less than or equal to the amount of life you gained\. If you do, draw X cards\.$/.exec(s))) return [{ do: 'thirst' }];
  if (/^Each opponent chooses a permanent they control of each permanent type and sacrifices the rest\.$/.test(s)) return [{ do: 'razed' }];
  if (/^For each creature your opponents control, create a 4\/4 green Phyrexian Beast creature token\. Each of those tokens fights a different one of those creatures\.$/.test(s)) return [{ do: 'predation' }];
  if (/^Destroy target creature\. If that creature dies this way, its controller creates two tokens that are copies of that creature, except their power is half that creature's power and their toughness is half that creature's toughness\. Round up each time\.$/.test(s)) return [{ do: 'halve' }];
  if ((m = /^(Return target nonland permanent to its owner's hand\.) Then that permanent's controller may sacrifice a land of their choice\. If the player does, they may copy ~ and may choose a new target for that copy\.$/.exec(s))) return effectsOf(m[1], ctx);
  if ((m = /^Choose one\. If (.+?), (?:you may )?choose (two|both) instead\.\s*((?:• .+(?:\n|$))+)$/s.exec(s)) || (m = /^Choose one\. If (.+?), (?:you may )?choose (two|both)(?: instead)?\.\s*((?:• .+(?:\n|$))+)$/s.exec(s))) { const cond = conditionOf(m[1].replace(/ as you cast ~$/, '')), e = effectsOf(`Choose one —\n${m[3]}`, ctx); return cond && e?.[0]?.do === 'choose' ? [{ do: 'if', cond, then: [{ ...e[0], n: 2, upTo: m[2] === 'two' }], or: e }] : undefined; }
  if ((m = /^Return (?:up to )?(\w+|any number of) (?:target )?(.+?) cards? with (different names|total mana value (\d+) or less) from your graveyard to the (battlefield|hand)( tapped)?\.$/.exec(s))) { const f = filterOf(m[2]), n = m[1] === 'any number of' ? 99 : num(m[1]); return f && n > 0 ? [{ do: 'quest', by: 'grave', rest: 'bottom', take: [{ filter: f, n, to: m[5] === 'hand' ? 'hand' : 'field', ...(m[6] ? { tapped: true } : {}) }], ...(m[4] ? { total: +m[4] } : { apart: true }) }] : undefined; }
  if ((m = /^(Create a token that's a copy of (?:another )?target .+?)(?:, except it's an artifact in addition to its other types)?\. (?:It|That token) gains haste(?: until end of turn)?\. (?:Sacrifice|Exile) (?:it|that token) at the beginning of the next end step\.$/.exec(s))) { const e = effectsOf(`${m[1]}.`, ctx); return e?.length === 1 ? [...e, { do: 'pump', p: 0, t: 0, keys: ['haste'], on: 'made' }, { do: 'later', then: [{ do: 'sacOn', on: 'made' }] }] : undefined; }
  const then = (rest: string | undefined, e: Effect[]) => { if (!rest?.trim()) return e; const more = effectsOf(rest.trim(), ctx); return more && [...e, ...more]; };
  if (/^For each token you control, create a token that's a copy of that permanent\.$/.test(s)) return [{ do: 'harvest' }];
  if ((m = /^Look at the top three cards of your library\. Put one of them into your hand, put one of them on the bottom of your library, and exile one of them\. You may play the exiled card this turn\.$/.exec(s))) return [{ do: 'iterate' }];
  if ((m = /^(.+?) You may choose new targets for the cop(?:y|ies)\.( .+)?$/s.exec(s)) && /^(?:Copy|When you next)/.test(s)) { const e = effectsOf(m[1], ctx); return e && then(m[2], e); }
  if ((m = /^Copy target instant or sorcery spell, then return it to its owner's hand\.$/.exec(s))) return [{ do: 'twin', back: true }];
  if ((m = /^Draw (two|three|four) cards\. Then discard (two|three) cards unless you discard an? (.+?) card\.( .+)?$/s.exec(s))) { const f = filterOf(m[3]); return f && then(m[4], [{ do: 'draw', n: num(m[1]), who: 'you' }, { do: 'shed', n: num(m[2]), filter: f }]); }
  if ((m = /^(Return target .+?|Destroy target .+?|Exile target .+?|Counter target .+?)\. (?:Then if|If) (.+?), (.+)$/s.exec(s))) return;
  if ((m = /^(.+?) if (you attacked with .+?|an opponent was dealt .+?|you control .+?|there are .+?|you have .+?|~ has .+?)\.$/s.exec(s)) && /^You may play the exiled card/.test(s)) { const cond = conditionOf(m[2]), e = effectsOf(`${m[1]}.`, ctx); return cond && e && [{ do: 'if', cond, then: e }]; }
  if ((m = /^(.+?\.) Then if (.+?), (you may play the exiled card without paying its mana cost)\.$/s.exec(s)) || (m = /^(You may mill .+?\.) Then if (.+?), (.+)\.$/s.exec(s))) { const e = effectsOf(m[1], ctx), cond = conditionOf(m[2]), t = effectsOf(`${cap(m[3])}.`, ctx); return e && cond && t && [...e, { do: 'if', cond, then: t }]; }
  if ((m = /^Exile target card that's an instant or sorcery from your graveyard\. For each card exiled this way, copy it, and you may cast the copy without paying its mana cost\. Exile ~\.$/.exec(s)) || (m = /^Exile target instant or sorcery card from your graveyard\. Copy (?:it|that card)\. You may cast the copy without paying its mana cost\.$/.exec(s))) return [{ do: 'recall', from: 'grave' }];
  if ((m = /^You may copy the exiled card\. If you do, you may cast the copy without paying its mana cost\.$/.exec(s))) return [{ do: 'recall', from: 'imprint' }];
  return;
}

const DODGE = (w: string): Filter | undefined => (w === 'more than one creature' ? undefined : filterOf(w));
export function statics3(line: string): Static[] | undefined {
  let s = line.trim().replace(/^[A-Z][\w' -]*? — /, ''), cond: Condition | undefined, m;
  if ((m = /^As long as (.+?), (.+)$/.exec(s))) { cond = conditionOf(m[1]); if (!cond) return; s = cap(m[2]); } else if ((m = /^(.+?) as long as (.+?)\.$/.exec(s))) { cond = conditionOf(m[2]); if (!cond) return; s = `${m[1]}.`; }
  const more = cond ? { cond } : {};
  switch (s) {
    case 'You have hexproof.': return [{ rule: 'hexproof', ...more }];
    case 'You, planeswalkers you control, and other creatures you control have hexproof.': return [{ rule: 'hexproof', ...more }, { filter: creature({ who: 'you', other: true }), keys: ['hexproof'], ...more }];
    case "Creatures entering don't cause abilities to trigger.": case "Creatures entering the battlefield don't cause abilities to trigger.": return [{ rule: 'muteAll', ...more }];
    case "Activated abilities of artifacts can't be activated.": return [{ rule: 'inertAll', ...more }, { rule: 'inert', ...more }];
    case "Activated abilities of artifacts can't be activated unless they're mana abilities.": return [{ rule: 'inert', ...more }];
    case 'If you would draw a card, draw two cards instead.': return [{ rule: 'drawTwice', ...more }];
    case 'If an opponent would begin an extra turn, that player skips that turn instead.': return [{ rule: 'noExtra', ...more }];
    case "Each opponent can cast spells only any time they could cast a sorcery.": return [{ rule: 'sorcerous', ...more }];
    case 'Combat damage that would be dealt by creatures you control can\'t be prevented.': return [{ rule: 'sureHit', ...more }];
    case 'Nonbasic lands are Mountains.': return [{ rule: 'moon', ...more }];
    case "You can't lose the game and your opponents can't win the game.": return [{ rule: 'deathless', ...more }];
    case 'If a permanent entering the battlefield causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.': return [{ rule: 'again enters', ...more }];
    case 'If an opponent would draw a card except the first one they draw in each of their draw steps, instead that player skips that draw and you draw a card.': return [{ rule: 'pilfer', ...more }];
    case 'If you would put one or more counters on a permanent or player, put twice that many of each of those kinds of counters on that permanent or player instead.': return [{ rule: 'counters2', ...more }, { rule: 'tally2', ...more }];
    case 'Each creature gets +1/+1 for each other creature on the battlefield that shares at least one creature type with it.': return [{ filter: creature(), p: { of: 'kin', times: 1 }, t: { of: 'kin', times: 1 }, ...more }];
    case '~ can\'t be blocked by more than one creature.': return [{ self: true, keys: ['single blocker'], ...more }];
  }
  if ((m = /^(.+?) (?:can't|cannot) be blocked by (.+)\.$/.exec(s))) { const f = DODGE(m[2]), on = m[1] === '~' ? { self: true } : /creatures? you control$|^[A-Z][a-z]+s you control$/.test(m[1]) ? filterOf(m[1]) && { filter: filterOf(m[1])! } : undefined; return f && on ? [{ ...on, bar: f, ...more }] : undefined; }
  if ((m = /^(.+?) can't be blocked except by (.+)\.$/.exec(s)) && !/or more/.test(m[2])) { const f = m[2].split(/ and\/or /).map((x) => filterOf(x)), on = m[1] === '~' ? { self: true } : /creatures? you control$/.test(m[1]) ? filterOf(m[1]) && { filter: filterOf(m[1])! } : undefined; return f.every((x) => x) && on ? [{ ...on, only: f as Filter[], ...more }] : undefined; }
  if ((m = /^~ can't attack unless defending player controls an? (.+)\.$/.exec(s))) { const f = filterOf(m[1]); return f && [{ self: true, keys: ["can't attack"], cond: { is: 'not', of: { is: 'allHave', filter: f } } }]; }
  if ((m = /^~ can't attack unless (.+)\.$/.exec(s))) { const k = conditionOf(m[1]); return k && [{ self: true, keys: ["can't attack"], cond: { is: 'not', of: k } }]; }
  if ((m = /^(.+?) spells you cast cost \{(\d)\} more to cast\.$/.exec(s))) { const f = filterOf(m[1]); return f && [{ cheaper: { filter: f, n: -m[2] }, ...more }]; }
  if ((m = /^(.+?) spells you cast cost \{(\d)\} less to cast for each (.+)\.$/.exec(s))) { const f = filterOf(m[1]), per = amountOf(m[3]); return f && per !== undefined && typeof per !== 'number' ? [{ cheaper: { filter: f, n: { ...per, times: per.times * +m[2] } }, ...more }] : undefined; }
  if ((m = /^(.+?) get \+X\/\+X, where X is (.+)\.$/.exec(s))) { const f = filterOf(low(m[1]).replace(/^([a-z]+)(?= creatures)/, (w) => (/^(?:legendary|other|artifact|token|nontoken|enchantment|attacking)$/.test(w) ? w : cap(w)))), n = amountOf(m[2]); return f && n !== undefined && !/\b(?:it|its)\b/.test(m[2]) ? [{ filter: f, p: n, t: n, ...more }] : undefined; }
  if ((m = /^The (first|second|third) (?:(.+?) )?spell you cast each turn costs \{(\d)\} less to cast\.$/.exec(s))) { const f = m[2] ? filterOf(m[2]) : { types: ['card'] }; return f && !m[2] && !cond ? [{ cheaper: { filter: f, n: +m[3] }, cond: { is: 'castIs', min: { first: 0, second: 1, third: 2 }[m[1] as 'first'] } }] : undefined; }
  if ((m = /^(.+?) gets? ([+-])(\d+)\/([+-])(\d+)(?: for each (.+?))?(?: and ha(?:s|ve) (.+?))?\.$/.exec(s))) {
    const on: Pick<Static, 'self' | 'filter'> | undefined = m[1] === '~' ? { self: true } : /^(?:Enchanted|Equipped)/.test(m[1]) ? undefined : (() => { const f = filterOf(low(m[1]).replace(/^all /, '').replace(/^([a-z]+)(?= creatures)/, (w) => (/^(?:white|blue|black|red|green|other|non\w+|attacking|blocking|tapped|untapped|token|nontoken|artifact|legendary|enchantment|colorless|multicolored|commander)$/.test(w) ? w : cap(w)))); return f && (/creatures?\b|[A-Z][a-z]+s\b/.test(m[1])) && !f.types.includes('card') ? { filter: f } : undefined; })();
    const per = m[6] ? amountOf(m[6]) : 1, keys = m[7] ? keysOf(m[7]) : []; if (!on || !keys || per === undefined || (m[1] !== '~' && /\bit\b/.test(m[6] ?? ''))) return; const a = +(m[2] + m[3]), b = +(m[4] + m[5]); if (per !== 1 && typeof per === 'number') return;
    const by = (n: number): Amount => (per === 1 ? n : n ? { ...(per as Exclude<Amount, number>), times: (per as { times: number }).times * n } : 0);
    return [{ ...on, p: by(a), t: by(b), ...(keys.length ? { keys } : {}), ...more }];
  }
  if ((m = /^(.+?) spells you control can't be countered\.$/.exec(s))) { const f = filterOf(low(m[1]).replace(/ and /g, ' or ')); return f && [{ sureOf: f, ...more }]; }
  if (/^(?:Spells your opponents cast that target (?:one or more )?commanders? you control cost \{(\d)\} more to cast|Commanders you control have ward \{\d\})\.$/.test(s)) return [{ filter: creature({ who: 'you', cmd: true }), ward: +/\{(\d)\}/.exec(s)![1], ...more }];
  if ((m = /^(.+? you control) have ward \{(\d)\}\.$/.exec(s))) { const f = filterOf(low(m[1]).replace(/^([a-z]+)(?= (?:and|you))/, cap).replace(/ and /g, ' or ')) ?? filterOf(m[1].replace(/^Other /, 'other ').replace(/ and /g, ' or ')); return f && (f.types.join() === 'creature' || (f.subs && f.types.every((t) => t === 'permanent'))) ? [{ filter: f, ward: +m[2], ...more }] : undefined; }
  if ((m = /^(.+?) you control have toxic (\d)\.$/.exec(s))) { const f = filterOf(`${m[1].replace(/^Other /, 'other ')} you control`); return f && [{ filter: f, keys: [`toxic ${m[2]}`], ...more }]; }
  if ((m = /^Spells your opponents cast that target ~ cost \{(\d)\} more to cast\.$/.exec(s))) return [{ self: true, ward: +m[1], ...more }];
  if ((m = /^~ costs \{X\} less to cast, where X is (.+)\.$/.exec(s))) { const per = amountOf(m[1]); return per !== undefined && typeof per !== 'number' ? [{ selfCheaper: per }] : undefined; }
  if ((m = /^Spells you cast of the chosen type cost \{(\d)\} less to cast\.$/.exec(s))) return [{ cheaper: { filter: { types: ['card'], kind: true }, n: +m[1] }, ...more }];
  if ((m = /^~ costs \{(\d)\} less to cast for each (.+)\.$/.exec(s))) { const per = amountOf(m[2]); return per !== undefined && typeof per !== 'number' ? [{ selfCheaper: { ...per, times: per.times * +m[1] } }] : undefined; }
  if ((m = /^~ costs \{(\d)\} more to cast if (.+)\.$/.exec(s))) { const k = conditionOf(m[2]); return k && [{ selfCheaper: -m[1], cond: k }]; }
  return;
}

/** Abilities the pilots never choose to use, because there's never a reason to: recoloring things, renaming land types, putting itself back on the library. */
const IDLE = /^(?:~ becomes the color of your choice until end of turn|~ becomes the color or colors of your choice until end of turn|~ becomes the creature type of your choice until end of turn|~ becomes colorless until end of turn|~ becomes (?:white|blue|black|red|green) until end of turn|[Tt]arget nonland permanent becomes an artifact in addition to its other types until end of turn|[Tt]arget (?:creature|permanent|spell|spell or permanent) becomes (?:the color of your choice|colorless|white|blue|black|red|green|the creature type of your choice)(?: until end of turn)?|[Tt]arget land(?: you control)? becomes (?:the basic land type of your choice|an? (?:Plains|Island|Swamp|Mountain|Forest)) until end of turn|[Pp]ut ~ on (?:the )?(?:top|bottom) of its owner's library|~ loses (?:flying|defender) until end of turn)$/;

/** Whole lines. True when one is taken care of. */
export function lines3(l: string, out: Script, c: Card): boolean {
  let m; const spell = /Instant|Sorcery/.test(c.type), upkeep = (e: Effect[]) => { out.triggers.push({ on: 'upkeep', who: 'you', effects: e }); return true; };
  if ((m = /^Eminence — At the beginning of combat on your turn, if ~ is in the command zone or on the battlefield, (.+)$/.exec(l))) { const e = effectsOf(cap(m[1])); if (!e) return false; out.triggers.push({ on: 'combat', who: 'you', eminent: true, effects: e }); return true; }
  if ((m = /^Eminence — Whenever another nontoken (.+?) you control enters, if ~ is in the command zone or on the battlefield, (.+)$/.exec(l))) { const f = filterOf(m[1]), e = effectsOf(cap(m[2])); if (!f || !e) return false; out.triggers.push({ on: 'enters', filter: { ...f, who: 'you', other: true, token: false }, eminent: true, effects: e }); return true; }
  if ((m = /^Eminence — Whenever you cast another (.+?) spell, if ~ is in the command zone or on the battlefield, (.+)$/.exec(l))) { const f = filterOf(m[1]), e = effectsOf(cap(m[2])); if (!f || !e) return false; out.triggers.push({ on: 'cast', who: 'you', filter: { ...f, other: true }, eminent: true, effects: e }); return true; }
  if ((m = /^(.+?) spells you cast have storm\.$/.exec(l))) { const f = filterOf(low(m[1]).replace(/ and /g, ' or ')); if (!f) return false; out.triggers.push({ on: 'cast', who: 'you', filter: f, effects: [{ do: 'gale', n: { of: 'castings', times: 1, plus: -1 } }] }); return true; }
  if ((m = /^Ward—(?:\{(\d)\}, )?Pay (\d+) life\.$/.exec(l)) && (m[1] || +m[2] > 9)) { if (m[1]) out.ward = +m[1]; out.wardLife = +m[2]; return true; }
  if (l === 'Fuse' || /^When ~ dies or is put into exile from the battlefield, you may put it into its owner's library third from the top\.$/.test(l)) return true;
  if ((m = /^You may cast ~ from your graveyard by discarding (a|two|three) cards? in addition to paying its other costs\.$/.exec(l))) { out.recast = true; out.recastToss = m[1] === 'a' ? 1 : m[1] === 'two' ? 2 : 3; return true; }
  if ((m = /^You may cast ~ from your graveyard(?: or from exile)?(?: (?:as long as|if) (.+))?\.$/.exec(l))) { const k = m[1] ? conditionOf(m[1]) : true; if (!k) return false; out.recast = k; return true; }
  if ((m = /^You can't cast ~ unless (.+)\.$/.exec(l))) { const k = conditionOf(m[1]); if (!k) return false; out.castWhen = k; return true; }
  if ((m = /^~ enters with (?:X|a number of) \+1\/\+1 counters on (?:it|~),? (?:where X is|equal to) (.+)\.$/.exec(l)) && out.counters === undefined) { const n = amountOf(m[1]); if (n === undefined || typeof n === 'number') return false; out.counters = n; return true; }
  if ((m = /^(?:The (first|second) )?(.*?)(?:[Ss]pells?) you cast( from exile| from your graveyard)?( each turn)?(?: with mana value (\d+) or greater)? ha(?:ve|s) cascade\.$/.exec(l))) {
    const f = m[2].trim() ? filterOf(`${low(m[2].trim())} spell`.replace(/^([a-z])/, (w) => w)) ?? filterOf(`${m[2].trim()} spell`) : { types: ['card'] }; if (!f || (!!m[1] !== !!m[4])) return false;
    out.triggers.push({ on: 'cast', who: 'you', filter: { ...f, ...(m[5] ? { minMv: +m[5] } : {}) }, ...(m[1] ? (m[3] || m[2].trim() ? { once: true } : { nth: m[1] === 'first' ? 1 : 2 }) : {}), ...(m[3] ? { zone: m[3] === ' from exile' ? 'exile' : 'graveyard' } : {}), effects: [{ do: 'cascade', of: 'that' }] }); return true;
  }
  if (l === 'As ~ enters, choose artifact, creature, enchantment, instant, or sorcery.') { out.triggers.push({ on: 'enters', self: true, effects: [{ do: 'nameKind' }] }); return true; }
  if ((m = /^Untap (~|all creatures you control|all permanents you control|all other creatures you control|all artifacts you control|all lands you control|each creature you control) during each other player's untap step\.$/.exec(l))) { const on = m[1] === '~' ? 'self' as const : onOf(m[1].replace(/^each/, 'all')); if (!on) return false; out.triggers.push({ on: 'upkeep', who: 'opp', effects: [{ do: 'untap', on }] }); return true; }
  if (/^When ~ dies, put it on the bottom of its owner's library\.$/.test(l)) { out.triggers.push({ on: 'dies', self: true, effects: [{ do: 'sink' }] }); return true; }
  if ((m = /^((?:\{[^}]+\})+): Put ~ from your hand onto the battlefield(?: tapped)?\.$/.exec(l))) { const cost = costOf(m[1]); if (!cost || cost.x) return false; out.actives.push({ cost: { ...cost, exileHand: true }, effects: [{ do: 'arrive' }], from: 'hand' }); return true; }
  if ((m = /^~ enters with an? ([a-z]+) counter on it for each (.+?) of the chosen type\.$/.exec(l)) && out.tally === undefined) { const f = filterOf(m[2]); if (!f) return false; out.tally = { of: 'count', filter: { ...f, chosen: true }, times: 1 }; return true; }
  if (l === 'Read ahead' || l === 'Banding' || /"bands with other/.test(l) || /^~ saddles Mounts and crews Vehicles as though /.test(l) || /^~ crews Vehicles as though /.test(l)) return true;
  if (/^You may cast ~ as though it had flash if you pay .+ more to cast it\.$/.test(l) || /^You may cast ~ as though it had flash\. If you cast it any time a sorcery couldn't have been cast, /.test(l)) return true;
  if (/^Flashback—/.test(l) || /^(?:Each creature|Creatures|A creature|Creature|Equipped creature|Enchanted creature)(?: you control)? can block an additional creature each combat\.$/.test(l)) return !spell || /^Flashback/.test(l);
  if ((m = /^(?:[A-Z][\w' -]*? — )?[^:"]+: (.+?)\.(?: Activate only .+)?$/.exec(l)) && IDLE.test(m[1])) return true;
  if (/^\{1\}: Add one mana of any color\. Activate only once each turn\.$/.test(l)) return true;
  if ((m = /^(Vanishing|Fading) (\d+)$/.exec(l)) && out.tally === undefined) { out.tally = +m[2]; return upkeep([{ do: 'wane', fade: m[1] === 'Fading' }]); }
  if (l === 'Sunburst' || /^~ enters with an? \+1\/\+1 counter on it for each color of mana spent to cast (?:it|~)\.$/.test(l)) { if (/Creature/.test(c.type)) out.counters = { of: 'hues', times: 1 }; else out.tally = { of: 'hues', times: 1 }; return true; }
  if (l === 'Undaunted') { out.statics.push({ selfCheaper: { of: 'opponents', times: 1 } }); return true; }
  if ((m = /^Firebending (\d+)$/.exec(l))) { out.triggers.push({ on: 'attacks', self: true, effects: [{ do: 'spark', n: +m[1] }] }); return true; }
  if (l === 'Increment') { out.triggers.push({ on: 'cast', who: 'you', dear: 'either', effects: [{ do: 'counters', n: 1, on: 'self' }] }); return true; }
  if (/^Whenever you cast a spell, if the amount of mana spent to cast (?:that spell|it) is greater than ~'s power, put a \+1\/\+1 counter on ~\.$/.test(l)) { out.triggers.push({ on: 'cast', who: 'you', dear: 'power', effects: [{ do: 'counters', n: 1, on: 'self' }] }); return true; }
  if (l === 'Myriad') { out.triggers.push({ on: 'attacks', self: true, effects: [{ do: 'myriad', on: 'self' }] }); return true; }
  if (l === 'Equipped creature has myriad.') { out.wear ??= { p: 0, t: 0, keys: [], equip: 0 }; out.triggers.push({ on: 'attacks', host: true, effects: [{ do: 'myriad', on: 'that' }] }); return true; }
  if ((m = /^Protection from (.+)$/i.exec(l)) && FROM[m[1]]?.length) { out.immuneTo = [...(out.immuneTo ?? []), ...FROM[m[1]]]; return true; }
  if ((m = /^Cumulative upkeep—Pay (\d+) life\.$/.exec(l))) return upkeep([{ do: 'echo', cost: { needs: [], mana: 0, life: +m[1] }, every: true, age: true }]);
  if ((m = /^~ enters with an? shield counter on it\.$/.exec(l))) { out.shields = 1; return true; }
  if ((m = /^As an additional cost to cast ~, exile (an?|two|three) (.+?) cards? from your graveyard\.$/.exec(l))) { const f = filterOf(m[2]); if (!f) return false; out.extraGrave = { filter: f, n: num(m[1]) }; return true; }
  if (!spell && (m = /^As an additional cost to cast ~, (sacrifice|discard) an? (.+)\.$/.exec(l))) { if (m[1] === 'discard') { if (m[2] !== 'card') return false; out.extraDiscard = 1; return true; } const f = filterOf(m[2]); if (!f) return false; out.extraSac = f; return true; }
  if ((m = /^As an additional cost to cast ~, reveal an? (.+?) card from your hand or pay \{(\d)\}\.$/.exec(l))) { const f = filterOf(m[1]); if (!f) return false; out.statics.push({ selfCheaper: -m[2], cond: { is: 'not', of: { is: 'inHand', filter: f } } }); return true; }
  if ((m = /^As ~ enters, you may reveal an? (.+?) card from your hand\. If you don't, ~ enters tapped\.$/.exec(l))) { const f = filterOf(m[1]); if (!f) return false; out.tapped = { is: 'inHand', filter: f }; return true; }
  if (/^Cast ~ only during the declare attackers step and only if you've been attacked this step\.$/.test(l)) { out.castWhen = 'attacked'; return true; }
  if ((m = /^Cast ~ only if (.+)\.$/.exec(l))) { const k = conditionOf(m[1]); if (!k) return false; out.castWhen = k; return true; }
  if ((m = /^~ enters with (an?|one|two|three|four|five) \+1\/\+1 counters? on it if (.+)\.$/.exec(l)) || ((m = /^If (.+), ~ enters with (an?|one|two|three|four|five) \+1\/\+1 counters? on it\.$/.exec(l)) && (m = [m[0], m[2], m[1]] as unknown as RegExpExecArray))) { const k = conditionOf(m[2]); if (!k || out.countersIf) return false; out.countersIf = { n: num(m[1]), cond: k }; return true; }
  if ((m = /^Hideaway (\d+)$/.exec(l))) { out.triggers.push({ on: 'enters', self: true, effects: [{ do: 'hide', n: +m[1] }] }); return true; }
  if ((m = /^(?:Imprint — )?When ~ enters, you may exile an? (instant|instant or sorcery) card with mana value (\d) or less from your hand\.$/.exec(l))) { out.triggers.push({ on: 'enters', self: true, effects: [{ do: 'imprint', filter: { types: m[1].split(' or '), maxMv: +m[2] } }] }); return true; }
  if (l === 'All creatures able to block ~ do so.') { out.keywords.push('lure'); return true; }
  if (/^Prevent all combat damage that would be dealt to ~\.$/.test(l) || /^Prevent all damage that would be dealt to ~ by creatures\.$/.test(l)) { out.keywords.push('unhurt'); return true; }
  if (/^Prevent all damage that would be dealt to ~\.$/.test(l)) { out.keywords.push('unhurt', 'untouched'); return true; }
  if (/^If ~ would die, exile it instead\.$/.test(l)) { out.fleeting = true; return true; }
  if ((m = new RegExp(`^~ enters with ${COUNTS} time counters on it\\.$`).exec(l)) && out.tally === undefined) { out.tally = num(m[1]); return true; }
  if (spell && /Instant/.test(c.type)) {
    // Spells that answer something aimed at the pilot's side.
    if (/^(?:Return target spell to its owner's hand|Exile (?:target spell|any number of target spells))\.$/.test(l)) { out.counter = { filter: { types: ['card'] }, to: /^Return/.test(l) ? 'hand' : 'exile' }; return true; }
    if ((m = /^Counter target (?:spell|spell or ability|instant or sorcery spell|activated or triggered ability|spell, activated ability, or triggered ability) that targets (?:a|an|one or more) (?:(.+?) you control|creatures? you control)(?: unless its controller pays \{(\d)\})?\.$/.exec(l)) || (m = /^Counter target (?:spell|spell or ability) that targets (you or a (?:permanent|creature) you control)\.$/.exec(l))) { out.spell.push({ do: 'spoil', filter: /creature|undefined/.test(m[1] ?? 'creature') ? creature() : { types: ['permanent'] } }); return true; }
  }
  return false;
}
export type Costs = Cost; export type Where = On;
