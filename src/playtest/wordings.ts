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
  // Older cards say in two lines what newer ones say with "until ~ leaves the battlefield".
  s = s.replace(/^When ~ enters, (?:you may )?exile (.+?)\.\n((?:.*\n)*?)When ~ leaves the battlefield, return the exiled cards? to the battlefield under (?:its|their) owners?'?s? control\.$/m, 'When ~ enters, exile $1 until ~ leaves the battlefield.\n$2').replace(/\n\n/g, '\n').trim();
  s = s.replace(/^~ enters(?: the battlefield)? tapped (with .+ counters? on it.*\.)$/gm, '~ enters tapped.\n~ enters $1');
  s = s.replace(/ Activate no more than (twice|three times) each turn\./g, ' Activate only no more than $1 each turn.');
  // Which card is discarded is up to the pilot here.
  s = s.replace(/\b(Discard (?:a|two) cards?) at random(?=[:,])/g, '$1').replace(/^(As an additional cost to cast ~, discard (?:a|two) cards?) at random\.$/gm, '$1.');
  s = s.replace(/^(?:Converge|Adamant|Morbid|Raid|Delirium|Ferocious|Formidable|Revolt|Spell mastery|Threshold|Void|Hellbent|Corrupted|Celebration|Descend \d|Addendum|Coven|Bloodrush|Undergrowth|Domain|Metalcraft|Fateful hour) — (?=~ enters|If )/gm, '');
  if (/Creature/.test(c.type) && /^Bestow\b/m.test(s)) s = s.split('\n').filter((l) => !/^Enchanted creature /.test(l)).join('\n');
  if (/^(?:Morph|Megamorph|Disguise)\b/m.test(s)) s = s.split('\n').filter((l) => !/^(?:When|As) ~ is turned face up, /.test(l)).join('\n');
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
  if ((m = /^(.+?), ((?:a|an|you|another|~) .+?), or ((?:a|an|you|another|~) .+)$/.exec(e))) { const all = [m[1], m[2], m[3]].map(eventOf); return all.every((x) => x) ? all.flatMap((x) => x!) : undefined; }
  return;
}

const party = /^(?:the number of )?creatures? in your party$/;
export function amounts3(s: string, times: number): Amount | undefined {
  if (party.test(s)) return { of: 'party', times };
  if (/^(?:the number of )?creatures? (?:that attacked|you attacked with) this turn$/.test(s)) return { of: 'charged', times };
  if (/^(?:the number of )?Auras? attached to (?:it|~)$/.test(s)) return { of: 'auras', times };
  if (/^(?:the number of )?Equipment attached to (?:it|~)$/.test(s)) return { of: 'gear', times };
  if (/^(?:the number of )?(?:Auras? and Equipment|Aura and Equipment) attached to (?:it|~)$/.test(s)) return { of: 'worn', times };
  if (/^(?:the number of )?colors? of mana spent to cast (?:it|~)$/.test(s)) return { of: 'hues', times };
  if (/^(?:the number of )?cards? in (?:that player's|their|target opponent's|target player's) hand$/.test(s)) return { of: 'theirCards', times };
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
  if (s === "you've cast two or more spells this turn") return { is: 'cast', min: 2 };
  return;
}

/** Protection from kinds of things rather than colors. */
const FROM: Record<string, string[]> = { artifacts: ['artifact'], creatures: ['creature'], enchantments: ['enchantment'], multicolored: ['multicolored'], monocolored: ['monocolored'], everything: ['everything'], instants: ['instant'], sorceries: ['sorcery'], 'instants and from sorceries': ['instant', 'sorcery'], 'all colors': ['colored'], 'each color': ['colored'], 'colored spells': [], planeswalkers: ['walker'], lands: ['land'] };
export function clauses3(s: string, ctx: Ctx, q: (t: string) => Amount | undefined): Effect[] | undefined {
  let m;
  if (/^(?:you may )?have /.test(s)) { const t = s.replace(/^(?:you may )?have (.+?) (gain|get|deal|become|enter|tap|untap|fight)\b/, '$1 $2s').replace('becomess', 'becomes'); return t !== s ? clause(t, ctx) : undefined; }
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
  if ((m = /^(?:until end of turn, )?(target .+?|enchanted creature|~|creatures you control) (?:gets? \+(\d)\/\+(\d) and )?gains? "When (?:~|this creature) dies, return (?:it|~|that card) to the battlefield (tapped )?under its owner's control(?: with (an?|two|three) \+1\/\+1 counters? on it)?\.?"(?: until end of turn)?$/.exec(s))) {
    const on = m[1] === 'creatures you control' ? { every: creature({ who: 'you' }) } : onOf(m[1]); return on ? [...(m[2] ? [{ do: 'pump', p: +m[2], t: +m[3], keys: [], on } as Effect] : []), { do: 'cheat', on: typeof on === 'object' && 'target' in on ? { ...on, target: { ...on.target, who: 'you' } } : on, tapped: !!m[4], plus: m[5] ? num(m[5]) : 0 }] : undefined;
  }
  if ((m = /^(it|~|.+?) gets? \+(\d+)\/\+(\d+) until end of turn for each (.+)$/.exec(s))) { const on = onOf(m[1]), per = amountOf(m[4]); return on && per !== undefined && typeof per !== 'number' ? [{ do: 'pump', p: +m[2] ? { ...per, times: per.times * +m[2] } : 0, t: +m[3] ? { ...per, times: per.times * +m[3] } : 0, keys: [], on }] : undefined; }
  if ((m = /^add (\{[WUBRGC]\})(?: or (\{[WUBRGC]\}))? for each (.+)$/.exec(s.replace(/\{[a-z]\}/g, (x) => x.toUpperCase())))) { const per = amountOf(m[3]); return per === undefined ? undefined : [{ do: 'mana', colors: [mask(m[1] + (m[2] ?? ''))], any: 0, n: per }]; }
  if ((m = /^(that player|target player|target opponent|each opponent|~'s controller) (?:discards|draws|loses) .+$/.exec(s))) return;
  if ((m = /^for each opponent, (exile|destroy|tap|gain control of|return) up to one target (.+?) that player controls( until ~ leaves the battlefield| to its owner's hand| until end of turn)?$/.exec(s))) {
    const f = filterOf(m[2]); if (!f || m[1] === 'gain control of' || (m[1] === 'return') !== / hand/.test(m[3] ?? '')) return;
    return [{ do: 'apiece', filter: { ...f, who: 'opp' }, how: /until ~/.test(m[3] ?? '') ? 'until' : m[1] === 'return' ? 'bounce' : m[1] as 'exile' }];
  }
  if ((m = /^put an? \+1\/\+1 counter on (~|it) for each (.+)$/.exec(s))) { const per = amountOf(m[2]); return per !== undefined && typeof per !== 'number' ? [{ do: 'counters', n: per, on: m[1] === '~' ? 'self' : 'that' }] : undefined; }
  if (/^each other player /.test(s)) return clause(s.replace(/^each other player/, 'each opponent'), ctx);
  if ((m = /^double (target .+?|~)'s power(?: until end of turn)?$/.exec(s))) { const on = m[1] === '~' ? 'self' as const : onOf(m[1]); return on ? [{ do: 'double', on, size: 'p' }] : undefined; }
  if ((m = /^up to (one|two|three) target (.+?) phases? out$/.exec(s)) || (m = /^target (.+?) phases out$/.exec(s))) { const f = filterOf(m[2] ?? m[1]); return f && !f.types.includes('card') ? [{ do: 'away', on: { target: f, upTo: m[2] ? num(m[1]) : 1, optional: !!m[2] } }] : undefined; }
  void q; return;
}

/** Effects that take more than one sentence. */
export function effects3(s: string, ctx: Ctx): Effect[] | undefined {
  let m; const then = (rest: string | undefined, e: Effect[]) => { if (!rest?.trim()) return e; const more = effectsOf(rest.trim(), ctx); return more && [...e, ...more]; };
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
    case '~ can\'t be blocked by more than one creature.': return [{ self: true, keys: ['single blocker'], ...more }];
  }
  if ((m = /^(.+?) (?:can't|cannot) be blocked by (.+)\.$/.exec(s))) { const f = DODGE(m[2]), on = m[1] === '~' ? { self: true } : /creatures? you control$|^[A-Z][a-z]+s you control$/.test(m[1]) ? filterOf(m[1]) && { filter: filterOf(m[1])! } : undefined; return f && on ? [{ ...on, bar: f, ...more }] : undefined; }
  if ((m = /^(.+?) can't be blocked except by (.+)\.$/.exec(s)) && !/or more/.test(m[2])) { const f = m[2].split(/ and\/or /).map((x) => filterOf(x)), on = m[1] === '~' ? { self: true } : /creatures? you control$/.test(m[1]) ? filterOf(m[1]) && { filter: filterOf(m[1])! } : undefined; return f.every((x) => x) && on ? [{ ...on, only: f as Filter[], ...more }] : undefined; }
  if ((m = /^~ can't attack unless defending player controls an? (.+)\.$/.exec(s))) { const f = filterOf(m[1]); return f && [{ self: true, keys: ["can't attack"], cond: { is: 'not', of: { is: 'allHave', filter: f } } }]; }
  if ((m = /^~ can't attack unless (.+)\.$/.exec(s))) { const k = conditionOf(m[1]); return k && [{ self: true, keys: ["can't attack"], cond: { is: 'not', of: k } }]; }
  if ((m = /^(.+?) spells you cast cost \{(\d)\} more to cast\.$/.exec(s))) { const f = filterOf(m[1]); return f && [{ cheaper: { filter: f, n: -m[2] }, ...more }]; }
  if ((m = /^The (first|second|third) (?:(.+?) )?spell you cast each turn costs \{(\d)\} less to cast\.$/.exec(s))) { const f = m[2] ? filterOf(m[2]) : { types: ['card'] }; return f && !m[2] && !cond ? [{ cheaper: { filter: f, n: +m[3] }, cond: { is: 'castIs', min: { first: 0, second: 1, third: 2 }[m[1] as 'first'] } }] : undefined; }
  if ((m = /^(.+?) gets? ([+-])(\d+)\/([+-])(\d+)(?: for each (.+?))?(?: and ha(?:s|ve) (.+?))?\.$/.exec(s))) {
    const on: Pick<Static, 'self' | 'filter'> | undefined = m[1] === '~' ? { self: true } : /^(?:Enchanted|Equipped)/.test(m[1]) ? undefined : (() => { const f = filterOf(low(m[1]).replace(/^all /, '').replace(/^([a-z]+)(?= creatures)/, (w) => (/^(?:white|blue|black|red|green|other|non\w+|attacking|blocking|tapped|untapped|token|nontoken|artifact|legendary|enchantment|colorless|multicolored|commander)$/.test(w) ? w : cap(w)))); return f && (/creatures?\b|[A-Z][a-z]+s\b/.test(m[1])) && !f.types.includes('card') ? { filter: f } : undefined; })();
    const per = m[6] ? amountOf(m[6]) : 1, keys = m[7] ? keysOf(m[7]) : []; if (!on || !keys || per === undefined || (m[1] !== '~' && /\bit\b/.test(m[6] ?? ''))) return; const a = +(m[2] + m[3]), b = +(m[4] + m[5]); if (per !== 1 && typeof per === 'number') return;
    const by = (n: number): Amount => (per === 1 ? n : n ? { ...(per as Exclude<Amount, number>), times: (per as { times: number }).times * n } : 0);
    return [{ ...on, p: by(a), t: by(b), ...(keys.length ? { keys } : {}), ...more }];
  }
  if ((m = /^(.+?) spells you control can't be countered\.$/.exec(s))) { const f = filterOf(low(m[1]).replace(/ and /g, ' or ')); return f && [{ sureOf: f, ...more }]; }
  if ((m = /^Spells your opponents cast that target ~ cost \{(\d)\} more to cast\.$/.exec(s))) return [{ self: true, ward: +m[1], ...more }];
  if ((m = /^~ costs \{(\d)\} less to cast for each (.+)\.$/.exec(s))) { const per = amountOf(m[2]); return per !== undefined && typeof per !== 'number' ? [{ selfCheaper: { ...per, times: per.times * +m[1] } }] : undefined; }
  if ((m = /^~ costs \{(\d)\} more to cast if (.+)\.$/.exec(s))) { const k = conditionOf(m[2]); return k && [{ selfCheaper: -m[1], cond: k }]; }
  return;
}

/** Abilities the pilots never choose to use, because there's never a reason to: recoloring things, renaming land types, putting itself back on the library. */
const IDLE = /^(?:~ becomes the color of your choice until end of turn|~ becomes the color or colors of your choice until end of turn|~ becomes the creature type of your choice until end of turn|~ becomes colorless until end of turn|~ becomes (?:white|blue|black|red|green) until end of turn|[Tt]arget (?:creature|permanent|spell|spell or permanent) becomes (?:the color of your choice|colorless|white|blue|black|red|green|the creature type of your choice)(?: until end of turn)?|[Tt]arget land(?: you control)? becomes (?:the basic land type of your choice|an? (?:Plains|Island|Swamp|Mountain|Forest)) until end of turn|[Pp]ut ~ on (?:the )?(?:top|bottom) of its owner's library|~ loses (?:flying|defender) until end of turn)$/;

/** Whole lines. True when one is taken care of. */
export function lines3(l: string, out: Script, c: Card): boolean {
  let m; const spell = /Instant|Sorcery/.test(c.type), upkeep = (e: Effect[]) => { out.triggers.push({ on: 'upkeep', who: 'you', effects: e }); return true; };
  if (l === 'Read ahead' || l === 'Banding' || /"bands with other/.test(l) || /^~ saddles Mounts and crews Vehicles as though /.test(l) || /^~ crews Vehicles as though /.test(l)) return true;
  if (/^You may cast ~ as though it had flash if you pay .+ more to cast it\.$/.test(l) || /^You may cast ~ as though it had flash\. If you cast it any time a sorcery couldn't have been cast, /.test(l)) return true;
  if (/^Flashback—/.test(l) || /^(?:Each creature|Creatures|A creature|Creature|Equipped creature|Enchanted creature)(?: you control)? can block an additional creature each combat\.$/.test(l)) return !spell || /^Flashback/.test(l);
  if ((m = /^(?:[A-Z][\w' -]*? — )?[^:"]+: (.+?)\.(?: Activate only .+)?$/.exec(l)) && IDLE.test(m[1])) return true;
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
    if ((m = /^Counter target (?:spell|spell or ability|instant or sorcery spell|activated or triggered ability|spell, activated ability, or triggered ability) that targets (?:a|an|one or more) (?:(.+?) you control|creatures? you control)(?: unless its controller pays \{(\d)\})?\.$/.exec(l)) || (m = /^Counter target (?:spell|spell or ability) that targets (you or a (?:permanent|creature) you control)\.$/.exec(l))) { out.spell.push({ do: 'spoil', filter: /creature|undefined/.test(m[1] ?? 'creature') ? creature() : { types: ['permanent'] } }); return true; }
  }
  return false;
}
export type Costs = Cost; export type Where = On;
