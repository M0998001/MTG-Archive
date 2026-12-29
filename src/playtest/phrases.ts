// More ways cards say things. reader.ts asks here after its own rules, so everything in this file is something it didn't already know.
import { clauses5, conds5, effects5, events5, type Saying } from './sayings.ts';
import { conds8, effects8, events8, type Refrain } from './refrains.ts';
import { clauses7, conds7, effects7, events7, type Stanza } from './stanzas.ts';
import { clauses6, conds6, effects6, events6, given6, type Verse } from './verses.ts';
import { clauses4, conds4, effects4, events4, type Idiom } from './idioms.ts';
import { mask } from './mana.ts';
import type { Card } from '../core/cards.ts';
import type { Piece } from './decks.ts';
import { creatureToken } from './tokens.ts';
import { quests, type Quest } from './quests.ts';
import { clauses3, conds3, effects3, events3 } from './wordings.ts';
import { amountOf, clause, COLOR, conditionOf, costOf, effectsOf, eventOf, filterOf, keysOf, num, onOf, quantity, read, sentence, whoOf, triggerOf, type Active, type Addition, type Amount, type Cost, type Condition, type Script, type Static, type Trigger, type Ctx, type Effect, type Event, type Filter, type Head, type On, type Who } from './reader.ts';

const creature = (more: Partial<Filter> = {}): Filter => ({ types: ['creature'], ...more });

/** What sets a trigger off. */
export function moreEvents(e: string): Head[] | undefined { return moreEvents2(e) ?? events3(e) ?? events4(e) ?? events5(e) ?? events6(e) ?? events7(e) ?? events8(e); }
function moreEvents2(e: string): Head[] | undefined {
  let m; const self = (on: Event, more: Partial<Head> = {}): Head => ({ on, self: true, ...more });
  // "~ enters and at the beginning of your upkeep": two events, one ability.
  if ((m = /^(.+?) and (?:when|whenever|at(?= the)) (.+)$/.exec(e))) { const a = eventOf(m[1]), b = eventOf(m[2]); return a && b && [...a, ...b]; }
  // Two people on one card: "~ enter", "~ attack".
  if ((m = /^~ (enter|attack|die|deal|block|become)\b(.*)$/.exec(e))) return eventOf(`~ ${m[1]}${m[1] === 'die' ? 's' : 's'}${m[2]}`);
  if ((m = /^(?:enchanted|equipped) creature (.+)$/.exec(e)) && !/^(?:dies|leaves|attacks$|deals (?:combat )?damage to (?:a player|an opponent))/.test(m[1])) { const h = eventOf(`~ ${m[1]}`); if (h?.every((x) => x.self)) return h.map(({ self: _, ...x }) => ({ ...x, host: true })); }
  // Curses: one opponent, chosen as it comes in.
  if (/\benchanted (?:player|opponent)\b/.test(e)) {
    e = e.replace(/enchanted opponent/g, 'enchanted player'); const at = (on: Event, more: Partial<Head> = {}): Head[] => [{ on, who: 'opp', prey: true, ...more }];
    switch (e) {
      case "the beginning of enchanted player's upkeep": return at('upkeep'); case "the beginning of enchanted player's end step": return at('end'); case "the beginning of enchanted player's draw step": case "the beginning of enchanted player's first main phase": return at('main');
      case 'enchanted player is attacked': return [{ on: 'youAttack', min: 1, who: 'any', prey: true, toward: true }]; case 'a creature attacks enchanted player': return [{ on: 'attacks', filter: creature(), prey: true, toward: true }]; case 'one or more creatures attack enchanted player': return [{ on: 'youAttack', min: 1, who: 'any', prey: true, toward: true }];
      case 'enchanted player loses life': return at('loses'); case 'enchanted player draws a card': return at('draw'); case 'enchanted player discards a card': return at('discard');
    }
    if ((m = /^enchanted player casts an? (.+?)(?: spell)?$/.exec(e))) { const f = m[1] === 'spell' ? { types: ['card'] } : filterOf(m[1]); return f && at('cast', { filter: f }); }
    if ((m = /^enchanted player casts their (second|third) spell each turn$/.exec(e))) return at('cast', { nth: m[1] === 'second' ? 2 : 3 });
    return;
  }
  switch (e) {
    case '~ becomes untapped': return [self('untapped')];
    case '~ becomes monstrous': return [self('monstrous')];
    case '~ enters or becomes monstrous': return [self('enters'), self('monstrous')];
    case '~ enters or leaves the battlefield': return [self('enters'), self('left')];
    case '~ deals combat damage to a creature': case '~ deals damage to a creature': return [self('maims')];
    case '~ deals combat damage': case '~ deals damage': return [self('maims'), self('hits')];
    case '~ is dealt combat damage': return [self('hurt')];
    case '~ attacks alone': return [self('attacks', { alone: true })];
    case '~ attacks a player': return [self('attacks')];
    case '~ enters untapped': return [self('enters', { cond: { is: 'untapped' } })];
    case '~ enters from a graveyard': return [self('enters', { zone: 'graveyard' })];
    case '~ becomes the target of a spell or ability': return [self('targeted')];
    case '~ becomes the target of a spell or ability for the first time each turn': return [self('targeted', { once: true })];
    case '~ becomes the target of a spell or ability an opponent controls': return [self('targeted', { who: 'opp' })];
    case '~ becomes the target of a spell or ability you control for the first time each turn': return [self('targeted', { who: 'you', once: true })];
    case '~ becomes the target of a spell you control': return [self('targeted', { who: 'you' })];
    case 'you or a permanent you control becomes the target of a spell or ability an opponent controls': return [{ on: 'targeted', who: 'opp', filter: { types: ['permanent'], who: 'you' } }];
    case "the beginning of each player's end step": return [{ on: 'end', who: 'any' }];
    case "the beginning of combat on each opponent's turn": return [{ on: 'combat', who: 'opp' }];
    case "the beginning of combat on each player's turn": return [{ on: 'combat', who: 'any' }];
    case "the beginning of each player's first main phase": case "the beginning of each player's precombat main phase": return [{ on: 'main', who: 'any' }];
    case 'the beginning of each of your main phases': return [{ on: 'main', who: 'you' }, { on: 'main2', who: 'you' }];
    case "the beginning of the upkeep of enchanted creature's controller": case "the beginning of the upkeep of enchanted permanent's controller": return [{ on: 'upkeep', who: 'any', host: true }];
    case "the beginning of enchanted creature's controller's end step": case "the beginning of the end step of enchanted creature's controller": return [{ on: 'end', who: 'any', host: true }];
    case 'you commit a crime': return [{ on: 'crime', who: 'you' }];
    case 'an opponent commits a crime': return [{ on: 'crime', who: 'opp' }];
    case 'you scry': return [{ on: 'scryed', who: 'you' }];
    case 'you surveil': return [{ on: 'surveiled', who: 'you' }];
    case 'you scry or surveil': return [{ on: 'scryed', who: 'you' }, { on: 'surveiled', who: 'you' }];
    case 'you proliferate': return [{ on: 'proliferated', who: 'you' }];
    case 'a source you control deals noncombat damage to an opponent': return [{ on: 'burnt', who: 'you' }];
    case 'an opponent is dealt noncombat damage': return [{ on: 'burnt', who: 'any', foes: true }];
    case 'a player cycles a card': return [{ on: 'cycled', who: 'any' }];
    case 'you cycle a card': case 'you cycle another card': return [{ on: 'cycled', who: 'you' }];
    case 'you cycle ~': return [self('cycled')];
    case 'you cast or cycle ~': return [self('cast'), self('cycled')];
    case 'you sacrifice ~': return [self('sacrifice')];
    case 'you attack a player': return [{ on: 'youAttack', who: 'you', min: 1 }];
    case 'one or more creatures attack you': return [{ on: 'youAttack', who: 'opp', toward: true, min: 1 }];
    case 'a creature attacks you or a planeswalker you control': case 'a creature attacks you': return [{ on: 'attacks', filter: creature({ who: 'opp' }), toward: true }];
    case 'a creature you control attacks alone': return [{ on: 'attacks', filter: creature({ who: 'you' }), alone: true }];
    case 'enchanted creature is dealt damage': return [{ on: 'hurt', host: true }];
    case 'enchanted creature deals damage': case 'enchanted creature deals combat damage': case 'equipped creature deals combat damage': return [{ on: 'maims', host: true }, { on: 'hits', host: true }];
    case 'enchanted creature becomes the target of a spell or ability': case 'enchanted permanent becomes the target of a spell or ability': return [{ on: 'targeted', host: true }];
    case 'enchanted creature becomes tapped': return [{ on: 'tapped', host: true }];
    case 'enchanted creature blocks': return [{ on: 'blocks', host: true }];
    case 'enchanted creature becomes blocked': case 'equipped creature becomes blocked': return [{ on: 'blocked', host: true }];
    case 'equipped creature attacks alone': return [{ on: 'attacks', host: true, alone: true }];
    case 'equipped creature blocks or becomes blocked by a creature': return [{ on: 'meets', host: true }];
    case 'you gain life for the first time each turn': return [{ on: 'gain', who: 'you', once: true }];
    case 'an opponent gains life': return [{ on: 'gain', who: 'opp' }];
    case 'you gain or lose life during your turn': return [{ on: 'gain', who: 'you', cond: { is: 'yourTurn' } }, { on: 'loses', who: 'you', cond: { is: 'yourTurn' } }];
    case 'you cast a spell during an opponent\'s turn': case 'you cast a spell during another player\'s turn': return [{ on: 'cast', who: 'you', cond: { is: 'notYourTurn' } }];
    case "you cast your first spell during each opponent's turn": case "you cast your first spell during each other player's turn": return [{ on: 'cast', who: 'you', nth: 1, cond: { is: 'notYourTurn' } }];
    case 'you cast your first spell each turn': return [{ on: 'cast', who: 'you', nth: 1 }];
    case 'you cast your third spell each turn': return [{ on: 'cast', who: 'you', nth: 3 }];
    case 'a player casts their first spell each turn': return [{ on: 'cast', who: 'any', nth: 1 }];
    case 'you cast a spell from anywhere other than your hand': return [{ on: 'cast', who: 'you', zone: 'notHand' }];
    case 'you cast a spell from your graveyard': return [{ on: 'cast', who: 'you', zone: 'graveyard' }];
    case 'you cast a spell from exile': return [{ on: 'cast', who: 'you', zone: 'exile' }];
    case 'you cast an instant or sorcery spell from your hand': return [{ on: 'cast', who: 'you', zone: 'hand', filter: { types: ['instant', 'sorcery'] } }];
    case 'you cast an instant or sorcery spell that targets a creature': case 'you cast an instant or sorcery spell that targets a creature or player': return [{ on: 'cast', who: 'you', filter: { types: ['instant', 'sorcery'] }, aims: 'any' }];
    case 'you cast a spell that targets a creature you control': return [{ on: 'cast', who: 'you', aims: 'own' }];
    case 'you cast an instant or sorcery spell that targets a creature you control': return [{ on: 'cast', who: 'you', filter: { types: ['instant', 'sorcery'] }, aims: 'own' }];
    case 'you play a land': return [{ on: 'enters', filter: { types: ['land'], who: 'you' } }];
    case 'your commander enters or attacks': case 'a commander you control enters or attacks': return [{ on: 'enters', filter: creature({ who: 'you', cmd: true }) }, { on: 'attacks', filter: creature({ who: 'you', cmd: true }) }];
    case 'a creature is dealt damage': return [{ on: 'hurt', filter: creature() }];
    case 'a creature an opponent controls becomes tapped': return [{ on: 'tapped', filter: creature({ who: 'opp' }) }];
    case 'a creature blocks': return [{ on: 'blocks', filter: creature() }];
    case 'a creature dealt damage by ~ this turn dies': return [{ on: 'dies', filter: creature(), victim: true }];
    case 'a creature dealt damage by equipped creature this turn dies': return [{ on: 'dies', filter: creature(), victim: true, host: true }];
    case '~ crews a Vehicle': return [self('crews')];
    case '~ becomes crewed': return [self('crewed')];
    case '~ becomes crewed for the first time each turn': return [self('crewed', { once: true })];
    case 'a player discards a card': return [{ on: 'discard', who: 'any' }];
    case 'you clash and win': return [{ on: 'clashWon', who: 'you' }];
    case 'you give a gift': return [{ on: 'gifted', who: 'you' }];
    case 'a card is put into your graveyard from anywhere': return [{ on: 'interred', who: 'you' }];
    case 'a card leaves your graveyard': return [{ on: 'unburied', who: 'you' }];
    case "a card is put into an opponent's graveyard from anywhere": return [{ on: 'interred', who: 'opp' }];
    case "one or more cards are put into an opponent's graveyard from anywhere": return [{ on: 'interred', who: 'opp', batch: true }];
    case 'you put one or more +1/+1 counters on a creature you control': case 'one or more +1/+1 counters are put on a creature you control': case 'one or more +1/+1 counters are put on another creature you control': return [{ on: 'counted', filter: creature({ who: 'you', ...(/another/.test(e) ? { other: true } : {}) }) }];
    case 'a +1/+1 counter is put on ~': return [self('counted')];
  }
  if ((m = /^~ and at least (one|two|three) other creatures? attacks?$/.exec(e))) return [self('attacks', { pack: num(m[1]) + 1 })];
  if ((m = /^~ (blocks or becomes blocked by|blocks|becomes blocked by) an? (.+)$/.exec(e))) { const f = filterOf(m[2]); return f && f.types.join() === 'creature' ? [self('meets', { foe: f, ...(m[1].startsWith('blocks or') ? {} : { side: m[1] === 'blocks' ? 'blocks' as const : 'blocked' as const }) })] : undefined; }
  if ((m = /^(an? .+? you control) (becomes blocked|becomes untapped|is dealt damage|blocks)$/.exec(e))) { const f = filterOf(m[1]); return f && [{ on: ({ 'becomes blocked': 'blocked', 'becomes untapped': 'untapped', 'is dealt damage': 'hurt', blocks: 'blocks' } as const)[m[2] as 'blocks'], filter: f }]; }
  if ((m = /^(an? .+? you control) attacks alone$/.exec(e))) { const f = filterOf(m[1]); return f && [{ on: 'attacks', filter: f, alone: true }]; }
  if ((m = /^(an? .+? you control|another .+? you control) becomes the target of a (?:spell|spell or ability)( an opponent controls| you control)?(?: for the first time each turn)?$/.exec(e))) { const f = filterOf(m[1]); return f && [{ on: 'targeted', filter: f, ...(m[2] ? { who: m[2] === ' you control' ? 'you' as const : 'opp' as const } : {}) }]; }
  if ((m = /^a (.+?) enchanted or equipped creature you control attacks$/.exec(e))) return;
  if ((m = /^you cast (?:a|an) (.+?) spell from (exile|your graveyard|your hand|anywhere other than your hand)$/.exec(e))) { const f = filterOf(m[1]); return f && [{ on: 'cast', who: 'you', filter: f, zone: ({ exile: 'exile', 'your graveyard': 'graveyard', 'your hand': 'hand' } as const)[m[2] as 'exile'] ?? 'notHand' }]; }
  if ((m = /^you cast your first (.+?) spell each turn$/.exec(e))) { const f = filterOf(m[1]); return f && [{ on: 'cast', who: 'you', filter: f, once: true }]; }
  if ((m = /^an opponent casts their first (.+?) spell each turn$/.exec(e))) { const f = filterOf(m[1]); return f && [{ on: 'cast', who: 'opp', filter: f, once: true }]; }
  if ((m = /^you attack while creatures you control have total power (\d+) or greater$/.exec(e))) return [{ on: 'youAttack', who: 'you', min: 1, cond: { is: 'totalPower', min: +m[1] } }];
  if ((m = /^you cast a (white|blue|black|red|green) spell or an? (\w+) you control enters$/.exec(e))) { const f = filterOf(`${m[2]} you control`); return f && [{ on: 'cast', who: 'you', filter: { types: ['card'], colors: 1 << COLOR.indexOf(m[1]) } }, { on: 'enters', filter: f }]; }
  if ((m = /^you cast a spell that's (both )?(white|blue|black|red|green)(, | or | and |, or )?(white|blue|black|red|green)?(?:, or (white|blue|black|red|green))?$/.exec(e))) { const n = [m[2], m[4], m[5]].reduce((k, c) => (c ? k | (1 << COLOR.indexOf(c)) : k), 0); return [{ on: 'cast', who: 'you', filter: { types: ['card'], ...(m[1] ? { every: n } : { colors: n }) } }]; }
  if ((m = /^you cast a spell with \{X\} in its mana cost$/.exec(e))) return [{ on: 'cast', who: 'you', filter: { types: ['card'], xful: true } }];
  if ((m = /^one or more (.+? you control) attack a player$/.exec(e))) { const f = filterOf(m[1]); return f && [{ on: 'youAttack', who: 'you', filter: f, batch: true }]; }
  if ((m = /^(two|three|four) or more creatures you control attack a player$/.exec(e))) return [{ on: 'youAttack', who: 'you', min: num(m[1]) }];
  if ((m = /^one or more (.+? you control) deal (?:combat )?damage to (?:a player|your opponents|one or more players)$/.exec(e))) { const f = filterOf(m[1]); return f && [{ on: 'hits', filter: f, batch: true }]; }
  if ((m = /^an? (.+?) is put into (your|an opponent's) graveyard from the battlefield$/.exec(e))) { const f = filterOf(m[1]); return f && [{ on: 'dies', filter: { ...f, who: m[2] === 'your' ? 'you' : 'opp' } }]; }
  if ((m = /^(?:an? )?(.+?) card is put into (your|an opponent's) graveyard from anywhere$/.exec(e))) { const f = filterOf(m[1]); return f && [{ on: 'interred', who: m[2] === 'your' ? 'you' : 'opp', filter: f }]; }
  if ((m = /^~ or another (.+? you control) leaves the battlefield$/.exec(e))) { const f = filterOf(m[1]); return f && [{ on: 'left', filter: f, also: true }]; }
  if ((m = /^one or more other creatures you control leave the battlefield$/.exec(e))) return [{ on: 'left', filter: creature({ who: 'you', other: true }), batch: true }];
  if ((m = /^you discard one or more (.+?) cards$/.exec(e))) { const f = filterOf(m[1]); return f && [{ on: 'discard', who: 'you', filter: f, batch: true }]; }
  if ((m = /^(an? .+?) or (an? .+?) you control attacks alone$/.exec(e))) { const f = filterOf(`${m[1]} or ${m[2].replace(/^an? /, '')} you control`); return f && [{ on: 'attacks', filter: f, alone: true }]; }
  return;
}

/** Whether something is so. */
export function moreConditions(s: string): Condition | undefined { return moreConditions2(s) ?? conds3(s) ?? conds4(s) ?? conds5(s) ?? conds6(s) ?? conds7(s) ?? conds8(s); }
function moreConditions2(s: string): Condition | undefined {
  let m;
  switch (s) {
    case 'a permanent left the battlefield under your control this turn': case 'a permanent you controlled left the battlefield this turn': return { is: 'revolt' };
    case '~ is untapped': case "it's untapped": case 'it is untapped': return { is: 'untapped' };
    case '~ is tapped': case "it's tapped": return { is: 'tapped' };
    case '~ is equipped': case "it's equipped": return { is: 'equipped' };
    case '~ is enchanted': case "it's enchanted": return { is: 'enchanted' };
    case '~ is attacking': case "it's attacking": case '~ attacked this turn': return { is: s.endsWith('turn') ? 'charged' : 'attacking' };
    case "it's modified": case '~ is modified': return { is: 'modified' };
    case '~ is monstrous': case "it's monstrous": return { is: 'monstrous' };
    case '~ is renowned': case "it's renowned": return { is: 'renowned' };
    case '~ entered this turn': case '~ entered the battlefield this turn': return { is: 'newcomer' };
    case 'it was cast': case '~ was cast': return { is: 'wasCast' };
    case 'you cast it from your hand': case 'you cast ~ from your hand': case 'it was cast from your hand': return { is: 'fromHand' };
    case 'you cast it from your graveyard': case 'it was cast from your graveyard': return { is: 'fromGrave' };
    case 'you have no cards in hand': return { is: 'handIs', min: 0 };
    case 'you have one or fewer cards in hand': return { is: 'handMost', min: 1 };
    case 'you have more cards in hand than each opponent': return { is: 'fullest' };
    case "you're the monarch": return { is: 'monarch' };
    case 'you have the initiative': return { is: 'initiative' };
    case 'you descended this turn': return { is: 'descended' };
    case "you've cast a noncreature spell this turn": return { is: 'noncreature' };
    case "you've cast an instant or sorcery spell this turn": return { is: 'spellcast' };
    case "you've cast another spell this turn": return { is: 'cast', min: 1 };
    case "you haven't cast a spell from your hand this turn": return { is: 'not', of: { is: 'cast', min: 1 } };
    case 'you have max speed': return { is: 'speed', min: 4 };
    case "you've committed a crime this turn": return { is: 'criminal' };
    case 'you gained or lost life this turn': return { is: 'lifeMoved' };
    case 'you gained life this turn': return { is: 'gained' };
    case 'a card left your graveyard this turn': return { is: 'exhumed' };
    case "it's not a token": return { is: 'selfNontoken' };
    case 'no creatures are on the battlefield': return { is: 'control', filter: creature(), min: 1, none: true, all: true };
    case 'an artifact entered the battlefield under your control this turn': return { is: 'arrived', filter: { types: ['artifact'] }, min: 1 };
    case 'another creature entered the battlefield under your control this turn': return { is: 'arrived', filter: creature({ other: true }), min: 1 };
    case 'it has a +1/+1 counter on it': case '~ has a +1/+1 counter on it': case '~ has one or more +1/+1 counters on it': case 'it has one or more +1/+1 counters on it': return { is: 'grown', min: 1 };
    case 'you control exactly one creature': return { is: 'controlExact', filter: creature(), min: 1 };
    case "that player has no cards in hand": return { is: 'theirHand', min: 0 };
    case 'an opponent lost life this turn': return { is: 'opponentLost' };
    case 'a nonland permanent left the battlefield this turn or a spell was warped this turn': return { is: 'void' };
    case 'an opponent has more life than you': return { is: 'poorer' };
    case 'you have less life than an opponent': return { is: 'poorer' };
    case 'your life total is less than your starting life total': return { is: 'lifeAtMost', min: 39 };
    case 'an opponent has more cards in hand than you': return { is: 'fewerCards' };
  }
  if ((m = /^you control (\w+) or more creatures with different powers$/.exec(s))) return { is: 'coven', min: num(m[1]) };
  if ((m = /^creatures you control have total power (\d+) or greater$/.exec(s))) return { is: 'totalPower', min: +m[1] };
  if ((m = /^(?:there are |you have )?(\w+) or more (.+?) cards? (?:are )?in your graveyard$/.exec(s)) && num(m[1]) > 0) { const f = filterOf(m[2].replace(' and/or ', ' or ')); return f && { is: 'buried', filter: f, min: num(m[1]) }; }
  if ((m = /^(?:there's|there is) an? (.+?) card in your graveyard$/.exec(s))) { const f = filterOf(m[1]); return f && { is: 'buried', filter: f, min: 1 }; }
  if ((m = /^(\w+) or more nonland permanents entered the battlefield under your control this turn$/.exec(s))) return { is: 'arrived', filter: { types: ['permanent'], not: ['land'] }, min: num(m[1]) };
  if ((m = /^an opponent has (\w+) or more cards in their graveyard$/.exec(s))) return { is: 'theirGrave', min: num(m[1]) };
  if ((m = /^an opponent has (\w+) or more poison counters$/.exec(s))) return { is: 'poisoned', min: num(m[1]) };
  if ((m = /^that player has (\w+) or fewer cards in hand$/.exec(s))) return { is: 'theirHand', min: num(m[1]) };
  if ((m = /^you have at least (\d+) life more than your starting life total$/.exec(s))) return { is: 'life', min: 40 + +m[1] };
  if ((m = /^(\w+) or more creatures died this turn$/.exec(s))) return { is: 'deaths', min: num(m[1]) };
  if (/^hARASSED$/.test(s)) return { is: 'harassed' }; if (/^[fF]OUR CAGED$/.test(s)) return { is: 'fourCaged' }; if (/^sKELETONS CLEAR$/.test(s)) return { is: 'not', of: { is: 'control', filter: { types: ['creature'], subs: ['Skeleton'], has: 'suspected' }, min: 1 } }; if (/^tHREE RAIDED$/.test(s)) return { is: 'raided', min: 3 }; if (/^tHREE BURIED$/.test(s)) return { is: 'interredN', filter: { types: ['creature'] }, min: 3 };
  if ((m = /^you attacked with creatures with total power (\d+) or greater this combat$/.exec(s))) return { is: 'assault', min: +m[1] };
  if ((m = /^~'s power is (\d+) or greater$/.exec(s))) return { is: 'power', min: +m[1] };
  if ((m = /^there are (\w+) or more mana values among cards in your graveyard$/.exec(s))) return { is: 'manaValues', min: num(m[1]) };
  if ((m = /^there are (\w+) or more card types among cards in your graveyard$/.exec(s))) return num(m[1]) === 4 ? { is: 'delirium' } : undefined;
  if ((m = /^~ has (\w+) or more \+1\/\+1 counters on it$/.exec(s))) return { is: 'grown', min: num(m[1]) };
  if ((m = /^you control (?:an? |another )(.+?) or (?:an? )?(.+)$/.exec(s))) { const a = conditionOf(`you control a ${m[1]}`), b = conditionOf(/^(?:you|there) /.test(m[2]) ? m[2] : `you control a ${m[2]}`); return a && b && { is: 'or', of: [a, b] }; }
  if ((m = /^you control (\w+) or more (.+)$/.exec(s)) && num(m[1]) > 0) { const f = filterOf(m[2]); return f && { is: 'control', filter: f, min: num(m[1]) }; }
  if ((m = /^(?:equipped|enchanted) creature is an? (.+)$/.exec(s))) { const f = filterOf(m[1]); return f && { is: 'host', filter: f }; }
  if ((m = /^(?:enchanted|equipped) creature is (legendary|white|blue|black|red|green|multicolored|tapped|untapped)$/.exec(s))) { const f = filterOf(`${m[1]} creature`); return f && { is: 'host', filter: f }; }
  if ((m = /^(.+?) and (you .+|~ .+|it's .+)$/.exec(s))) { const a = conditionOf(m[1]), b = conditionOf(m[2]); return a && b && { is: 'and', of: [a, b] }; }
  return;
}

/** Artifact tokens with an ability of their own. */
const GADGETS: Record<string, string> = {
  Blood: '{1}, {T}, Discard a card, Sacrifice ~: Draw a card.', Map: '{1}, {T}, Sacrifice ~: Target creature you control explores. Activate only as a sorcery.', Vibranium: '{T}: Add {C}.', Junk: '{T}, Sacrifice ~: Exile the top card of your library. You may play that card this turn. Activate only as a sorcery.',
  Heartwood: '{T}: Add {R} or {G}.', Lander: '{2}, {T}, Sacrifice ~: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.', Mutagen: '{1}, {T}, Sacrifice ~: Put a +1/+1 counter on target creature. Activate only as a sorcery.',
};
export function gadget(name: string, text = GADGETS[name]): Piece {
  return { name, subtypes: [name], artifact: true, craft: true, kind: 'engine', prog: read({ name: '~', type: 'Artifact', mana: '', text } as Card), printedColors: 0, colors: 0, needs: [], typed: 0, entry: 'ready', basic: false, cost: 0, p: 0, t: 0, text: '', cmd: false, black: false, proxy: false };
}
const stone = (): Piece => ({ ...gadget('Powerstone', '{T}: Add {C}. Spend this mana only to cast artifact spells.'), kind: 'rock', colors: 0 });
const every = (f: Filter): On => ({ every: f });
/** Creatures of some kind, on either side unless it says. */
function crowdOf(s: string): On | undefined {
  const on = onOf(s); if (on) return on;
  const t = s.replace(/^(?:all|each) /, ''), up = /^[a-z]+(?: creatures?| tokens?)/.test(t) && !/^(?:white|blue|black|red|green|colorless|multicolored|attacking|blocking|tapped|untapped|other|nontoken|artifact|legendary|creature|enchantment|non\w+|token|commander) /.test(t) ? t[0].toUpperCase() + t.slice(1) : t;
  if (!/\b(?:creatures?|tokens?|permanents?|lands|artifacts|[A-Z][a-z]+s)\b/.test(up) || /\btarget\b/.test(up)) return;
  const f = filterOf(up.replace(/ (?:that player|defending player) controls$/, ' an opponent controls').replace(/creatures$/, 'creatures').replace(/^creature /, 'creature ')); return f && !f.types.includes('card') ? every(f) : undefined;
}
const PLAYER = "(?:(enchanted player|you|each opponent|target opponent|target player|each player|that player|its controller|that creature's controller|defending player|they|its owner) )?";

/** One clause. `s` starts in lower case and has no full stop. */
export function moreClauses(s: string, ctx: Ctx, q: (t: string) => Amount | undefined): Effect[] | undefined { return moreClauses2(s, ctx, q) ?? clauses3(s, ctx, q) ?? clauses4(s, ctx, q) ?? clauses5(s, ctx, q) ?? clauses6(s, ctx, q) ?? clauses7(s, ctx, q); }
function moreClauses2(s: string, ctx: Ctx, q: (t: string) => Amount | undefined): Effect[] | undefined {
  let m;
  switch (s) {
    case "look at target opponent's hand": case "look at target player's hand": case 'target opponent reveals their hand': case 'target player reveals their hand': case 'that player reveals their hand': case "look at the top card of target opponent's library": case "look at that player's hand": case 'reveal it': case 'reveal your hand': case "look at an opponent's hand": case 'look at the top card of your library': return [];
    case 'your speed increases by 1': case 'increase your speed by 1': return [{ do: 'rev' }];
    case 'transform it': case 'you may transform it': return [{ do: 'flip' }];
    case '~ becomes prepared': return [{ do: 'prep' }];
    case 'shuffle your library': return [{ do: 'reshuffle' }];
    case 'choose a creature type': return [{ do: 'nameType' }];
    case 'tap or untap target creature': return [{ do: 'choose', modes: [[{ do: 'tap', on: { target: creature({ who: 'opp' }), upTo: 1 } }], [{ do: 'untap', on: { target: creature({ who: 'you', tapped: true }), upTo: 1 } }]], n: 1, upTo: true }];
    case 'tap or untap target permanent': case 'tap or untap target nonland permanent': case 'tap or untap target artifact, creature, or land': return [{ do: 'choose', modes: [[{ do: 'tap', on: { target: creature({ who: 'opp' }), upTo: 1 } }], [{ do: 'untap', on: { target: { types: ['permanent'], who: 'you' }, upTo: 1 } }]], n: 1, upTo: true }];
    case 'put target card from a graveyard on the bottom of its owner\'s library': case 'put up to one target card from a graveyard on the bottom of its owner\'s library': return [{ do: 'graveExile', who: 'opp', one: true }];
    case 'exile up to one target card from a graveyard': return [{ do: 'graveExile', who: 'opp', one: true }];
    case 'put target card from your graveyard on the bottom of your library': return [{ do: 'recycle', who: 'you', n: 1 }];
    case 'target player shuffles their graveyard into their library': return [{ do: 'recycle', who: 'you' }];
    case 'shuffle your graveyard into your library': return [{ do: 'recycle', who: 'you' }];
    case 'create a tapped powerstone token': case 'create a tapped Powerstone token': return [{ do: 'gadget', card: stone(), n: 1, tapped: true, who: 'you' }];
    case 'regenerate ~': return [{ do: 'brace', on: 'self' }];
    case 'you lose the game': return [{ do: 'lose', n: 999, who: 'you' }];
    case 'target player takes an extra turn after this one': return [{ do: 'turn' }];
    case 'target opponent gains control of ~': return [{ do: 'handOver' }];
    case 'remove all counters from ~': return [{ do: 'strip', n: 99, on: 'self' }];
    case 'attach ~ to it': return [{ do: 'attachMade' }];
    case 'exile all graveyards': return [{ do: 'graveExile', who: 'opps' }];
    case 'exile the bottom card of your library': return [];
    case 'suspect it': return [{ do: 'mark', key: 'menace', on: 'that' }, { do: 'mark', key: "can't block", on: 'that' }];
    case 'detain target creature an opponent controls': return [{ do: 'pin', on: { target: creature({ who: 'opp' }), upTo: 1 } }];
    case 'goad it': case 'goad that creature': return [{ do: 'goad', on: 'that' }];
    case "target player can't gain life this turn": case "your opponents can't gain life this turn": case "players can't gain life this turn": case "damage can't be prevented this turn": case "target opponent can't cast spells this turn": return [];
  }
  if ((m = new RegExp(`^${PLAYER}(?:creates?|incubates?) (?:(an?|one|two|three|four|five|X|that many|\\d+) )?(tapped )?(Blood|Map|Junk|Lander|Mutagen|Vibranium) tokens?$`).exec(s))) { const who = whoOf(m[1] ?? 'you'), n = q(m[2] ?? 'a'); return who && n !== undefined ? [{ do: 'gadget', card: gadget(m[4]), n, tapped: !!m[3], who }] : undefined; }
  if ((m = /^create (an?|two|three|X|that many) (tapped )?Powerstone tokens?$/.exec(s))) { const n = q(m[1]); return n === undefined ? undefined : [{ do: 'gadget', card: stone(), n, tapped: !!m[2], who: 'you' }]; }
  if ((m = /^incubate (\d+|X)$/.exec(s))) { const n = m[1] === 'X' ? undefined : +m[1]; if (!n) return; return [{ do: 'gadget', card: { ...gadget('Incubator', '{2}: Proliferate.'), prog: { ...gadget('Incubator', '{2}: Proliferate.').prog!, actives: [{ cost: { needs: [], mana: 2, gone: true }, effects: [{ do: 'token', n: 1, token: { ...creatureToken('Phyrexian', n, ''), printedColors: 0, artifact: true, craft: true }, tapped: false, who: 'you' }] }] } }, n: 1, who: 'you' }]; }
  if ((m = new RegExp(`^${PLAYER}gets? ((?:\\{E\\})+)$`).exec(s)) && (!m[1] || m[1] === 'you')) return [{ do: 'energy', n: m[2].length / 3 }];
  if ((m = /^get (X|that many|\w+) \{E\}$/.exec(s.replace(/^you /, '')))) { const n = q(m[1]); return n === undefined ? undefined : [{ do: 'energy', n }]; }
  if ((m = new RegExp(`^${PLAYER}(mills?|discards?|loses?|draws?) (an?|one|two|three|four|five|six|seven|\\d+|X|that many|that much) (cards?|life)(?: at random)?$`, 'i').exec(s)) && m[1]) {
    const who = whoOf(m[1].toLowerCase()) ?? (/owner|controller/.test(m[1]) ? 'controller' : undefined), n = q(m[3]); if (!who || n === undefined) return; const v = m[2].toLowerCase().replace(/s$/, '');
    if (v === 'lose' ? m[4] !== 'life' : m[4] === 'life') return; return [{ do: v === 'draw' ? 'draw' : v as 'mill', n, who } as Effect];
  }
  if ((m = new RegExp(`^${PLAYER}discards? (?:their|your) hand$`).exec(s))) { const who = whoOf(m[1] ?? 'you'); return who ? [{ do: 'discard', n: 99, who }] : undefined; }
  if ((m = /^(~|target attacking or blocking creature|.+?) (?:each )?gets? ([+-])(\d+|X)\/([+-])(\d+|X) until end of turn$/.exec(s)) || (m = /^(.+?) (?:each )?gets? ([+-])(\d+|X)\/([+-])(\d+|X) and (?:gains?|has|have) (.+?) until end of turn$/.exec(s))) {
    const on = crowdOf(m[1]), keys = m[6] ? keysOf(m[6]) : [], a = q(m[3]), b = q(m[5]); if (!on || !keys || a === undefined || b === undefined) return;
    if (m[2] !== m[4] && m[3] !== '0' && m[5] !== '0') return typeof a === 'number' && typeof b === 'number' ? [{ do: 'skew', p: m[2] === '-' ? -a : a, t: m[4] === '-' ? -b : b, keys, on }] : undefined;
    return [{ do: 'pump', p: a, t: b, keys, on, ...(m[2] === '-' && m[3] !== '0' || m[4] === '-' && m[5] !== '0' ? { minus: true } : {}) }];
  }
  if ((m = /^(.+?) (?:each )?gains? (.+?) until (?:end of turn|your next turn)$/.exec(s)) || (m = /^(.+?) gains? (.+)$/.exec(s))) {
    if (/^protection from (?:the|a) color of your choice$/.test(m[2])) { const on = crowdOf(m[1]); return on && [{ do: 'shelterFrom', on }]; }
    if ((/until your next turn$/.test(s) || !/ until /.test(s)) && !/^(?:haste)$/.test(m[2]) && !/until your next turn$/.test(s)) return;
    const on = crowdOf(m[1]), keys = keysOf(m[2].replace(/,? and can't be blocked$/, '')); return on && keys ? [{ do: 'pump', p: 0, t: 0, keys, on }] : undefined;
  }
  if ((m = /^(.+?) can't (attack or block|attack|block|be blocked) this turn$/.exec(s))) { const on = crowdOf(m[1]); return on ? [{ do: 'pump', p: 0, t: 0, keys: m[2] === 'be blocked' ? ['unblockable'] : m[2] === 'attack' ? ["can't attack"] : ["can't block"], on, ...(m[2] === 'be blocked' ? {} : { minus: true }) }] : undefined; }
  if (s === "creatures without flying can't block this turn") return [{ do: 'pump', p: 0, t: 0, keys: ["can't block"], on: every(creature({ who: 'opp', lacks: 'flying' })), minus: true }];
  if ((m = /^(.+?) can't be blocked this turn except by .+$/.exec(s))) return;
  if ((m = /^(.+?) loses? (.+?) until end of turn$/.exec(s))) { const on = crowdOf(m[1]), keys = m[2] === 'all abilities' ? ['all'] : keysOf(m[2]); return on && keys ? [{ do: 'unkey', keys, on }] : undefined; }
  if ((m = /^(?:until end of turn, )?(.+?) (?:has|have|becomes?) (?:a )?(?:base power and toughness )?(\d+)\/(\d+)(?: until end of turn)?$/.exec(s)) && (/until end of turn/.test(s))) { const on = crowdOf(m[1]); return on ? [{ do: 'rebase', p: +m[2], t: +m[3], on }] : undefined; }
  if ((m = /^switch (.+?)(?:'s)? power and toughness until end of turn$/.exec(s))) { const on = crowdOf(m[1]); return on ? [{ do: 'swap', on }] : undefined; }
  if ((m = /^(.+?) doesn't untap during its controller's next untap step$/.exec(s)) || (m = /^(those creatures|they|.+?) don't untap during (?:their|your) (?:controllers?'? |controller's )?next untap steps?$/.exec(s))) { const on = crowdOf(m[1]); return on ? [{ do: 'ice', on }] : undefined; }
  if ((m = /^put (an?|one|two|three|four|five|X) stun counters? on (.+)$/.exec(s))) { const n = q(m[1]), on = crowdOf(m[2].replace(/^(?:each of them|them|each of those .+)$/, 'it')); return n !== undefined && on ? [{ do: 'stun', n, on }] : undefined; }
  if ((m = /^put (.+?) on (?:the )?(top|bottom|top or bottom|their choice of the top or bottom) of (?:its|their) owner's library$/.exec(s))) { const on = onOf(m[1]); return on && typeof on === 'object' && 'target' in on ? [{ do: 'tuck', on, ...(/^bottom|or bottom/.test(m[2]) ? { how: 'low' as const } : {}) }] : undefined; }
  if ((m = /^(target .+?)'s owner (?:puts it on (?:their choice of )?the (?:top or bottom|bottom|top) of their library|shuffles it into their library)$/.exec(s))) { const on = onOf(m[1]); return on && [{ do: 'tuck', on, ...(/shuffles it into their library$/.test(s) ? { how: 'mix' as const } : /bottom of their library$/.test(s) ? { how: 'low' as const } : {}) }]; }
  if ((m = /^put (?:an?|one|two|three|four|five|X|that many) \+1\/\+1 counters? on (.+)$/.exec(s))) { const n = q(/^put (\S+(?: many)?) /.exec(s)![1]), on = crowdOf(m[1].replace(/^each of (?=up to|them|those)/, '')); return n !== undefined && on ? [{ do: 'counters', n, on }] : undefined; }
  if ((m = /^put (an?|one|two|three|four|five) -1\/-1 counters? on (.+)$/.exec(s))) { const n = q(m[1]), on = crowdOf(m[2].replace(/^each of (?=up to|them|those)/, '')); return typeof n === 'number' && on ? [{ do: 'counters', n: -n, on }] : undefined; }
  if ((m = /^remove an? \+1\/\+1 counter from (~|it|target creature)$/.exec(s))) { const on = m[1] === 'target creature' ? { target: creature({ who: 'opp' }), upTo: 1 } : 'self' as const; return [{ do: 'strip', n: 1, on }]; }
  if ((m = /^(?:~|it|that creature) deals? (\d+|X|that much) damage to (.+)$/.exec(s))) {
    const n = q(m[1]), t = m[2]; if (n === undefined) return; let k;
    if (/^its controller$|^that creature's controller$|^that permanent's controller$|^that land's controller$/.test(t)) return [{ do: 'lose', n, who: 'controller' }];
    if (t === 'them' || t === 'that player or that planeswalker\'s controller' || t === 'that player or planeswalker' || t === 'the defending player' || t === 'defending player or planeswalker') return [{ do: 'damage', n, to: 'that' }];
    if (t === 'any target and you gain that much life') return;
    if ((k = /^each of (?:up to )?(two|three|four|any number of) (?:other )?target (.+)$/.exec(t))) { const f = /^(?:targets|creatures and\/or planeswalkers|creatures and\/or players)$/.test(k[2]) ? creature() : filterOf(k[2]); return f && [{ do: 'damage', n, to: { target: { ...f, who: f.who ?? 'opp' }, upTo: k[1].startsWith('any') ? 5 : num(k[1]), optional: true } }]; }
    if ((k = /^(each creature.*?|each other creature.*?) and each (player|opponent|planeswalker)(?: and each planeswalker)?$/.exec(t))) { const on = crowdOf(k[1]); return on && [{ do: 'damage', n, to: on }, ...(k[2] === 'planeswalker' ? [{ do: 'scald' as const, n }] : [{ do: 'damage' as const, n, to: k[2] === 'player' ? 'each' as const : 'opps' as const }])]; }
    if ((k = /^(target .+?) and (\d+) damage to (.+)$/.exec(t))) { const a = clause(`~ deals ${m[1]} damage to ${k[1]}`, ctx), b = clause(`~ deals ${k[2]} damage to ${k[3]}`, ctx); return a && b && [...a, ...b]; }
    const on = crowdOf(t.replace(/^target (?:creature|attacking creature) or planeswalker$/, 'target creature')); return on && on !== 'self' ? [{ do: 'damage', n, to: on }] : undefined;
  }
  if ((m = /^(.+?) deals? damage to (?:itself|themselves) equal to its power$/.exec(s))) { const on = crowdOf(m[1]); return on ? [{ do: 'selfHurt', on }] : undefined; }
  if ((m = /^regenerate (.+)$/.exec(s))) { const on = crowdOf(m[1]), f = typeof on === 'object' ? ('target' in on ? on.target : on.every) : undefined; return on && !(f && !f.subs && !f.types.includes('creature')) ? [{ do: 'brace', on }] : undefined; }
  if ((m = /^(untap|tap) (.+)$/.exec(s)) && !/ and /.test(m[2])) { const on = crowdOf(m[2].replace(/ target (?:player|opponent) controls$/, m[1] === 'tap' ? ' your opponents control' : ' you control').replace(/ (?:that player|defending player) controls$/, ' an opponent controls')); return on ? [{ do: m[1] as 'tap', on }] : undefined; }
  if ((m = /^(destroy|exile) (.+)$/.exec(s)) && !/graveyard|library|hand|that was|dealt damage/.test(m[2])) { const on = crowdOf(m[2]); return on && on !== 'self' ? [{ do: m[1] as 'destroy', on }] : undefined; }
  if ((m = /^destroy (target creature(?: an opponent controls)?) that was dealt damage this turn$/.exec(s))) return [{ do: 'destroy', on: { target: creature({ who: 'opp', hurt: true }), upTo: 1 } }];
  if ((m = /^return (.+?) to (?:its owner's|their owners'|their owner's|your) hands?$/.exec(s)) && !/graveyard/.test(m[1])) { const on = m[1] === 'enchanted creature' ? 'host' as const : crowdOf(m[1]); return on ? [{ do: 'bounce', on }] : undefined; }
  if ((m = /^gain control of (target .+?|all .+?)( until end of turn)?$/.exec(s))) { const on = crowdOf(m[1]); if (!on || typeof on !== 'object') return; const f = 'target' in on ? on.target : on.every; return f.types.join() === 'creature' ? (m[2] ? [{ do: 'borrow', on, keys: [] }] : 'target' in on ? [{ do: 'steal', on }] : undefined) : undefined; }
  if ((m = /^choose (up to one )?(target .+)$/.exec(s)) || (m = /^choose ()(any target)$/.exec(s))) { if (m[2] === 'any target') return; const on = onOf((m[1] ?? '') + m[2]); return on && typeof on === 'object' && 'target' in on ? [{ do: 'aim', on }] : undefined; }
  if ((m = /^prevent the next (\d+|X) damage that would be dealt to (any target|target creature|you|~|target creature you control|target creature or player|you or target planeswalker you control) this turn$/.exec(s)) || (m = /^prevent the next (\d+) damage that would be dealt to (target .+? creature) this turn$/.exec(s))) { const n = q(m[1]); return n === undefined ? undefined : [{ do: 'fend', n, to: m[2] === '~' ? 'self' : /^you/.test(m[2]) ? 'you' : /^target creature|creature$/.test(m[2]) && !/player/.test(m[2]) ? 'creature' : 'any' }]; }
  if ((m = /^the next time an? (?:(white|blue|black|red|green|artifact) )?source of your choice would deal damage to (?:you|any target) this turn, prevent that damage$/.exec(s))) return [{ do: 'circle', colors: m[1] && m[1] !== 'artifact' ? 1 << COLOR.indexOf(m[1]) : 0, ...(m[1] === 'artifact' ? { artifact: true } : {}) }];
  if (/^(?:you )?venture into the dungeon$/.test(s)) return [{ do: 'venture' }];
  if (/^(?:you )?take the initiative$/.test(s)) return [{ do: 'initiative' }];
  if ((m = /^blight (\d)$/.exec(s))) return [{ do: 'blight', n: +m[1] }];
  if ((m = /^amass ([A-Z][a-z]+)s (\d+|X)$/.exec(s))) { const n = q(m[2]); return n === undefined ? undefined : [{ do: 'amass', n, type: m[1] }]; }
  if ((m = /^amass (\d+|X)$/.exec(s))) { const n = q(m[1]); return n === undefined ? undefined : [{ do: 'amass', n, type: 'Zombie' }]; }
  if ((m = /^put (?:a|one|two|three) ([a-z]+) counters? on (?:enchanted|equipped) creature$/.exec(s)) && keysOf(m[1])) return [{ do: 'mark', key: m[1], on: 'host' }];
  if ((m = /^(.+?) at end of combat$/.exec(s))) { const e = sentence(m[1], ctx); return e && [{ do: 'after', then: e }]; }
  if ((m = /^(?:it|~|they) endures? (\d+)$/.exec(s))) return [{ do: 'choose', modes: [[{ do: 'counters', n: +m[1], on: 'self' }], [{ do: 'token', n: 1, token: { ...creatureToken('Spirit', +m[1], ''), printedColors: 1, white: true }, tapped: false, who: 'you' }]], n: 1, upTo: false }];
  if ((m = /^add (one|two|three|four|five|X) mana (?:of any one color|of any type)$/.exec(s))) { const n = q(m[1]); return n === undefined ? undefined : [{ do: 'mana', colors: [], any: 1, n }]; }
  if ((m = /^add (two|three|four|five|six|X) \{([WUBRGC])\}$/.exec(s))) { const n = q(m[1]); return n === undefined ? undefined : [{ do: 'mana', colors: [mask(m[2])], any: 0, n }]; }
  if ((m = /^add \{([WUBRGC])\}(?:, \{([WUBRGC])\})?,? or \{([WUBRGC])\}$/.exec(s))) return [{ do: 'mana', colors: [mask(m[1] + (m[2] ?? '') + m[3])], any: 0, n: 1 }];
  if ((m = /^add (two|three|four|five) mana in any combination of colors$/.exec(s))) return [{ do: 'mana', colors: [], any: 1, n: num(m[1]) }];
  if ((m = /^(target .+?) phases out$/.exec(s)) || (m = /^(~) phases out$/.exec(s))) return;
  if ((m = /^each player sacrifices an? (.+?)(?: of their choice)?$/.exec(s))) { const f = filterOf(m[1]); return f && [{ do: 'edict', filter: f, n: 1, who: 'each' }]; }
  if ((m = /^exile (target .+?) card from your graveyard$/.exec(s))) return;
  if ((m = /^exile (target .+?) and return it to the battlefield under its owner's control$/.exec(s))) { const on = onOf(m[1]); return on && typeof on === 'object' && 'target' in on && on.target.who === 'you' ? [{ do: 'blink', on }] : undefined; }
  if ((m = /^return another target (.+?) card from your graveyard to your hand$/.exec(s))) { const f = filterOf(m[1]); return f && [{ do: 'regrow', filter: f, n: 1, to: 'hand', tapped: false }]; }
  if ((m = /^put target (.+?) card from an opponent's graveyard onto the battlefield under your control$/.exec(s))) { const f = filterOf(m[1]); return f && [{ do: 'regrow', filter: f, n: 1, to: 'field', tapped: false, anyone: true }]; }
  if ((m = /^put any number of target (.+?) cards from your graveyard on top of your library$/.exec(s))) { const f = filterOf(m[1]); return f && [{ do: 'regrow', filter: f, n: 2, to: 'top', tapped: false }]; }
  if ((m = /^return (?:all|each) (.+?) cards? from your graveyard to (your hand|the battlefield)( tapped)?$/.exec(s))) { const f = filterOf(m[1]); return f && [{ do: 'regrow', filter: f, n: 99, to: m[2] === 'your hand' ? 'hand' : 'field', tapped: !!m[3] }]; }
  if ((m = /^return (?:up to )?(X|four|five) (?:target )?(.+?) cards? from your graveyard to (your hand|the battlefield)( tapped)?$/.exec(s))) { const f = filterOf(m[2]), n = q(m[1]); return f && typeof n === 'number' ? [{ do: 'regrow', filter: f, n, to: m[3] === 'your hand' ? 'hand' : 'field', tapped: !!m[4] }] : undefined; }
  if ((m = /^~ becomes? an? (\d+)\/(\d+) (.+?creature)( with .+?)? until end of turn$/.exec(s)) || (m = /^until end of turn, ~ becomes? an? (\d+)\/(\d+) (.+?creature)( with .+)?$/.exec(s))) { const w = wakes(m[3], m[4] ?? '', +m[1], +m[2]); return w && [w]; }
  if (s === '~ becomes an artifact creature until end of turn' || s === '~ becomes a creature until end of turn') return;
  if (/^(?:it's|they're) still (?:a land|lands|an artifact)$/.test(s)) return [];
  if ((m = /^earthbend (\d+|X)$/.exec(s))) { const n = q(m[1]); return n === undefined ? undefined : [{ do: 'earthbend', n }]; }
  if ((m = /^you (?:gain|lose) life equal to (.+)$/.exec(s))) return;
  if ((m = /^search your library for (?:up to )?(\w+) (.+?) cards?, (?:reveal (?:them|it|those cards), )?put (?:them|those cards|it|that card) (into your hand|onto the battlefield)( tapped)?$/.exec(s))) { const n = num(m[1]), f = filterOf(m[2]); return n > 0 && f ? [{ do: 'search', filter: f, n, to: m[3] === 'into your hand' ? 'hand' : 'field', tapped: !!m[4] }] : undefined; }
  if ((m = /^search your library for (?:a|up to (?:two|three|four)|any number of) cards? named ~, reveal (?:it|them|that card), put (?:it|them|that card) into your hand$/.exec(s))) return [{ do: 'namesake', n: /any number/.test(s) ? 9 : /two/.test(s) ? 2 : /three/.test(s) ? 3 : 1 }];
  return;
}
/** What a land or artifact turns into for a turn. */
export function wakes(type: string, more: string, p: number, t: number): Extract<Effect, { do: 'wake' }> | undefined {
  const kinds = type.replace(/ creature$/, '').replace(/^creature$/, ''), subtypes = [...kinds.matchAll(/[A-Z][a-z]+(?:-[A-Z]?[a-z]+)*/g)].map((x) => x[0]); let keys: string[] | undefined = [], prog: Piece['prog'];
  if (more) {
    more = more.replace(/^ with /, ''); if (/^all creature types$/.test(more)) subtypes.push('Shapeshifter'); else if (/^[a-z ]+ and all creature types$/.test(more)) { keys = keysOf(more.replace(/ and all creature types$/, '')); if (!keys) return; subtypes.push('Shapeshifter'); return { do: 'wake', p, t, keys: [...keys, 'changeling'], colors: 0, subtypes, artifact: false }; }
    else if (/^ward \{\d\}$/.test(more)) prog = { triggers: [], actives: [], statics: [{ self: true, ward: +more[6] }], spell: [], loyalty: [], keywords: [], x: 0, unread: [] };
    else { const said = /^(?:(.+?),? and )?"(.+)"$/.exec(more), k = said ? said[1] ?? '' : more; keys = k ? keysOf(k) : []; if (said) { prog = read({ name: '~', type: 'Creature', mana: '', text: said[2] } as Card); if (prog.unread.length) return; } }
  }
  if (!keys) return; const colors = COLOR.reduce((n, c, i) => (new RegExp(`\\b${c}\\b`).test(kinds) ? n | (1 << i) : n), 0);
  return { do: 'wake', p, t, keys: /all creature types/.test(more) ? ['changeling'] : keys, colors, subtypes, artifact: /\bartifact\b/.test(kinds), ...(prog ? { prog } : {}) };
}

const REST = /(?:[.,]| and)? ?(?:[Tt]hen )?(?:(?:[Pp]ut|[Ss]huffle) )?(?:the rest(?: of (?:those|the revealed) cards)?|the other|all other cards revealed this way|the others) (on the bottom of your library|into your graveyard|back on top of your library|on top of your library|into your library|into your hand)(?: in (?:any|a random) order)?\.?$/;
const PILE = { 'on the bottom of your library': 'bottom', 'into your graveyard': 'grave', 'back on top of your library': 'top', 'on top of your library': 'top', 'into your library': 'shuffle', 'into your hand': 'hand' } as const;
/** Several sentences that only make sense together. */
export function moreEffects(s: string, ctx: Ctx): Effect[] | undefined { return moreEffects2(s, ctx) ?? effects3(s, ctx) ?? quests(s, ctx) ?? effects4(s, ctx) ?? effects5(s, ctx) ?? effects6(s, ctx) ?? effects7(s, ctx) ?? effects8(s, ctx); }
function moreEffects2(s: string, ctx: Ctx): Effect[] | undefined {
  let m; const then = (rest: string | undefined, first: Effect[]): Effect[] | undefined => { if (!rest?.trim()) return first; const e = effectsOf(rest.trim(), ctx); return e && [...first, ...e]; };
  const quant = (t: string | undefined, where?: string): Amount | undefined => (t === undefined ? 1 : t === 'X' && where ? amountOf(where.replace(/^, where X is /, '')) : quantity(t));
  s = s.replace(/ If you search your library this way, shuffle\.$/, '');
  if ((m = /^(?:[Yy]ou may )?[Gg]ain control of (target .+?|up to one target .+?|all creatures.*?) until end of turn\. Untap (?:that creature|it|them|those creatures|that permanent)\. (?:It|They|That creature|Those creatures) (?:gets? \+(\d+)\/\+\d+ and )?gains? (.+?) until end of turn\.( .+)?$/.exec(s)) || (m = /^[Uu]ntap (target .+?) and gain control of it until end of turn\. (?:It|That creature) (?:gets? \+(\d+)\/\+\d+ and )?gains? (.+?) until end of turn\.( .+)?$/.exec(s))) {
    const on = crowdOf(m[1].replace(/ or planeswalker|nonland permanent|permanent/, (x) => (x.includes('permanent') ? 'creature' : ''))), keys = keysOf(m[3]); return on && keys ? then(m[4], [{ do: 'borrow', on, keys, ...(m[2] ? { p: +m[2] } : {}) }]) : undefined;
  }
  if ((m = /^(Target opponent|Target player|That player|Each opponent|Defending player|target opponent|target player|that player|each opponent) reveals their hand\. (?:You (?:may )?choose|Choose|you choose) (?:an? |one of those )?(.+?)(?: cards?)?(?: from it| revealed this way)?\. (?:If you do, )?(That player discards|that player discards|Exile|exile|They discard|Each of those players discards) (?:that|those|the chosen) cards?\.( .+)?$/s.exec(s))) {
    const f = m[2] === 'card' || m[2] === 'of them' ? { types: ['card'] } : filterOf(m[2].replace('noncreature, nonland', 'noncreature nonland').replace(/ card$/, '')), who = whoOf(m[1].toLowerCase()); return f && who ? then(m[4], [{ do: 'duress', filter: f, who, ...(/xile/.test(m[3]) ? { away: true } : {}) }]) : undefined;
  }
  if ((m = /^[Ff]lip a coin\. (?:If|When) you win the flip, (.+?)\.(?: (?:If|When) you lose the flip, (.+?)\.)?$/s.exec(s))) { const a = effectsOf(cap(m[1]) + '.', ctx), b = m[2] ? effectsOf(cap(m[2]) + '.', ctx) : []; return a && b && [{ do: 'coin', won: a, lost: b }]; }
  if ((m = /^[Ff]lip a coin\. (?:If|When) you lose the flip, (.+?)\.(?: (?:If|When) you win the flip, (.+?)\.)?$/s.exec(s))) { const a = m[2] ? effectsOf(cap(m[2]) + '.', ctx) : [], b = effectsOf(cap(m[1]) + '.', ctx); return a && b && [{ do: 'coin', won: a, lost: b }]; }
  if ((m = /^(.*?)(?:[Cc]lash with an opponent|, then clash with an opponent)\. If you win, (.+?)\.$/s.exec(s))) { const a = m[1].trim() ? effectsOf(m[1].trim().replace(/[^.]$/, '$&.'), ctx) : [], b = effectsOf(cap(m[2]) + '.', ctx); return a && b && [...a, { do: 'clash', then: b }]; }
  // The top of the library, and what happens to it.
  if ((m = /^(?:[Yy]ou may )?(?:[Ll]ook at|[Rr]eveal) the top card of your library\. If (?:it's|that card is|it's a card of the chosen type) ?(?:an? )?(.*?)(?: card)?(?: that shares a creature type with a creature you control)?,? (?:you may )?(?:reveal it and )?put (?:it|that card) (onto the battlefield|into your hand)( tapped)?\.(?: (?:Otherwise|If you don't(?: put (?:the|that) card [\w ]+?)?), (?:you may )?put (?:it|that card) (into your hand|into your graveyard|on the bottom of your library)\.)?( .+)?$/s.exec(s))) {
    const f = filterOf(m[1]); return f ? then(m[5], [{ do: 'peek', n: 1, take: [{ filter: f, n: 1, to: m[2] === 'into your hand' ? 'hand' : 'field', tapped: !!m[3] }], rest: m[4] ? PILE[m[4] as 'into your hand'] : 'top' }]) : undefined;
  }
  if ((m = /^(?:[Yy]ou may )?[Rr]eveal cards from the top of your library until you reveal (an?|X|two|three) (.+?) cards?(, where X is [^.]+)?\. (?:You may )?[Pp]ut (?:that card|those (?:.+? )?cards?|it) (into your hand|onto the battlefield)( tapped)?(?: and put|, then put|, then shuffle| and shuffle| and|\. Put|\. Then shuffle) (?:the rest|all other cards revealed this way|the rest of the revealed cards) (on the bottom of your library|into your graveyard|into your library)(?: in (?:a random|any) order)?\.( .+)?$/s.exec(s))) {
    const f = filterOf(m[2]), many = quant(m[1], m[3]); return f && many !== undefined ? then(m[7], [{ do: 'peek', n: 99, until: true, take: [{ filter: f, n: many, to: m[4] === 'into your hand' ? 'hand' : 'field', tapped: !!m[5] }], rest: PILE[m[6] as 'into your graveyard'] }]) : undefined;
  }
  if ((m = /^(?:[Yy]ou may )?(Look at|look at|Reveal|reveal|Mill) (?:the top )?(\w+) cards(?: of your library)?(, where X is [^.]+?)?(?:\.|,? then) (.+)$/s.exec(s)) && (m[2] === 'X' || num(m[2]) > 1)) {
    const n = quant(m[2], m[3]) ?? undefined; let body = m[4], rest: 'bottom' | 'grave' | 'top' | 'shuffle' | 'hand' = m[1] === 'Mill' ? 'grave' : 'top', after = ''; if (n === undefined) return;
    if (m[1] !== 'Mill') { const at = body.split(/(?<=\.)\s+(?=[A-Z])/); for (let i = at.length; i > 0; i--) { const head = at.slice(0, i).join(' '), r = REST.exec(head); if (r) { rest = PILE[r[1] as 'into your hand']; body = head.slice(0, r.index); after = at.slice(i).join(' '); break; } if (i === 1) return; } } else { const at = body.split(/(?<=\.)\s+(?=[A-Z])/); body = at[0]; after = at.slice(1).join(' '); }
    const take: Extract<Effect, { do: 'peek' }>['take'] = [];
    for (const part of body.split(/(?<=\.)\s+(?=[A-Z])/)) {
      const t = part.replace(/\.$/, '').replace(/^(?:Then )?(?:You may |you may )?/, ''); let k;
      if ((k = /^[Pp]ut (one|two|three|four) of (?:them|those cards) into your hand$/.exec(t))) take.push({ filter: { types: ['card'] }, n: num(k[1]), to: 'hand' });
      else if ((k = /^[Pp]ut (one|two|three|four) of (?:them|those cards) into your hand,? (?:and )?(?:one|the other)(?: of them)? (?:on the bottom of your library|into your graveyard)$/.exec(t))) take.push({ filter: { types: ['card'] }, n: num(k[1]), to: 'hand' });
      else if ((k = /^(?:reveal|put|choose|Reveal|Put|Choose) (up to (\w+)|any number of|an?|one|two|three|all) (.+?)(?: cards?)? from among (?:them|those cards|the revealed cards|the milled cards|cards revealed this way|the cards milled this way)(?:,? (?:and )?put (?:it|them|that card|those cards|the revealed cards?))? (into your hand|onto the battlefield)( tapped)?$/.exec(t))) {
        const kinds = k[3].split(/ (?:card )?and\/or (?:an? |up to one )/), fs = kinds.length > 1 && kinds.every((x) => !/ /.test(x)) ? kinds.map((x) => filterOf(x)) : [k[3] === 'card' || k[3] === 'cards' ? { types: ['card'] } : filterOf(k[3])], many = /^(?:any|all)/.test(k[1]) ? 99 : k[2] ? num(k[2]) : num(k[1]);
        if (fs.some((f) => !f) || (many < 1)) return; for (const f of fs) take.push({ filter: f!, n: many, to: k[4] === 'into your hand' ? 'hand' : 'field', tapped: !!k[5] });
      } else return;
    }
    return take.length ? then(after, [{ do: 'peek', n, take, rest, ...(m[1] === 'Mill' ? { mill: true } : {}) }]) : undefined;
  }
  if ((m = /^(?:[Yy]ou may )?[Ee]xile the top (?:(\w+) cards|card) of (your library|target opponent's library|that player's library|each opponent's library|each player's library|defending player's library|target player's library)(, where X is [^.]+?)?(?: face down)?(?:\.|,? and|, then) (?:(?:[Yy]ou may look at and|During your turn,?|Until end of turn,|Until the end of your next turn,|This turn,|until end of turn,) ?)?(?:[Yy]ou may )?(play|cast) (?:it|that card|those cards|them|(?:the )?cards? exiled this way|(?:any number of )?spells from among (?:them|those cards))( this turn| until the end of your next turn| until end of turn| for as long as (?:it|they) remains? exiled| until your next end step| until your next turn)?( without paying (?:its|their) mana costs?)?(?:,? and (?:you may spend mana as though it were mana of any (?:color|type) to cast (?:it|that spell|those spells|them)|mana of any type can be spent to cast (?:it|that spell|them|those spells)))?\.( .+)?$/s.exec(s))) {
    const n = quant(m[1], m[3]), who = ({ 'your library': 'you', "target opponent's library": 'opp', "target player's library": 'opp', "that player's library": 'that', "defending player's library": 'that', "each opponent's library": 'opps', "each player's library": 'each' } as Record<string, Who>)[m[2]], when = m[5] ?? '';
    if (n === undefined || (m[4] === 'cast' && !when && !/ntil |his turn/.test(s) && !m[6])) return;
    return then(m[7], [{ do: 'rob', n, who, until: /as long as/.test(when) ? 'ever' : /next turn/.test(when) || /ntil the end of your next turn/.test(s) ? 'next' : 'turn', ...(m[6] ? { free: true } : {}), ...(m[4] === 'cast' ? { spells: true } : {}) }]);
  }
  // Out and back at the end of the turn.
  if ((m = /^(?:[Yy]ou may )?[Ee]xile (~|another target .+?|target .+?|up to one (?:other )?target .+?)\. (?:Return (?:it|that card|~) to the battlefield (?:tapped )?under (?:its owner's|your) control at the beginning of the next end step|At the beginning of the next end step, return (?:it|that card|~) to the battlefield (?:tapped )?under (?:its owner's|your) control)\.( .+)?$/s.exec(s))) { const on = onOf(m[1]); return on ? then(m[2], [{ do: 'away', on }]) : undefined; }
  if ((m = /^(.+? (?:deals|deal) .+? damage .+?)\. (?:If (?:that creature|it|a creature dealt damage this way|the creature|that permanent) would die this turn, exile it instead)\.( .+)?$/s.exec(s))) { const e = effectsOf(`${m[1]}.`, ctx); return e && then(m[2], e.map((x) => (x.do === 'damage' ? { ...x, exile: true } : x))); }
  if ((m = /^(.+?)\. (?:If you do|When you do), (.+)$/s.exec(s)) && /^(?:[Yy]ou may )?(?:pay|sacrifice|discard|exile|tap|mill|remove|return)\b/i.test(m[1])) { const cost = costOf(cap(m[1].replace(/^[Yy]ou may /, '').replace(/^pay (?=\{)/, ''))), e = effectsOf(cap(m[2]), ctx); return cost && !cost.x && !cost.sacX && e ? [{ do: 'pay', cost, then: e }] : undefined; }
  if ((m = /^((?:[Yy]ou may )?(?:pay|sacrifice|discard) .+?)\. If you do, (.+?)\. (?:If you don't|Otherwise), (.+)$/s.exec(s))) return;
  if ((m = /^[Cc]hoose (target .+?)\. (?:That (?:creature|permanent)|It) (.+)$/s.exec(s))) { const e = effectsOf(`${cap(m[1])} ${m[2]}`, ctx); if (e) return e; }
  if ((m = /^(.+?) Activate only as a sorcery\.$/s.exec(s))) return effectsOf(m[1], ctx);
  return;
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** A way to make mana that isn't just a tap for a symbol. */
export interface Yield { colors: number; amount: Amount; /** All of one color, or one of each. */ one?: boolean; pair?: boolean; /** Any type its controller's lands make, or any color the commander has. */ mirror?: 'lands' | 'commander' | 'gates' | 'legends' | 'exiled'; tap: boolean; cost: number; input?: number; life?: number; cond?: Condition; sac?: 'self' | Filter; crowd?: number; /** Only creatures like this. */ crowdOf?: Filter; /** A card discarded for it. */ discard?: number; tally?: number; /** However many counters it has, all of them. */ tallyAll?: boolean; plus?: number; /** -1/-1 counters taken off it. */ mend?: number; /** Cards exiled from the graveyard. */ grave?: { filter: Filter; n: number }; energy?: number; mill?: number; also?: Effect[]; only?: Filter }
/** What mana with a string attached can be spent on. */
export function spendOn(raw: string): Filter | undefined {
  let w = raw.replace(/^to (?:foretell a card from your hand|pay a disturb cost|turn permanents face up) or /, 'to ').replace(/, unlock a door, or turn a permanent face up$/, '').replace(/ or activate an equip ability$/, '').replace(/, activate an ability of (.+?), or pay a cost that contains \{C\}$/, ' or activate an ability of $1').replace(/ or cast a spell with morph$/, '');
  if (/^to (?:activate power-up abilities|POWER UP)$/.test(w)) return { types: ['nothing'], powered: true }; if (w === 'to MASK') return { types: ['nothing'], upturn: true, down: true };
  if (w === 'to cast DEVOID') return { types: ['card'], devoid: true };
  { const b = /^to cast (creature )?spells with mana value (\d) or greater or (?:creature )?spells with \{X\} in their mana costs$/.exec(w); if (b) return { types: [b[1] ? 'creature' : 'card'], bigX: +b[2] }; }
  if (w === 'to turn permanents face up') return { types: ['nothing'], upturn: true };
  if (/^on (?:costs|a cost) that contains? \{X\}$/.test(w)) return { types: ['card'], ex: true }; const none: Filter = { types: ['nothing'] };
  const what = (t: string | undefined): true | Filter | undefined => (t ? filterOf(t.replace(/^(?:an? )/, '').replace(/ sources?$/, '')) ?? filterOf(t.replace(/^(?:an? )/, '').replace(/ source(s?)$/, ' permanent$1')) : true);
  let m = /^to activate (?:an ability|abilities)(?: of (.+?))?(?: or (?:to )?cast (.+))?$/.exec(w); let able: true | Filter | undefined;
  if (m) { able = what(m[1]); if (!able) return; if (!m[2]) return { ...none, able }; w = `to cast ${m[2]}`; }
  if ((m = /^(to cast .+?),? (?:or|and) (?:to )?activate (?:an ability|abilities)(?: of (.+))?$/.exec(w))) { able = what(m[2]); if (!able) return; w = m[1]; }
  if (!(m = /^to cast (?:an? )?(.+)$/.exec(w))) return; w = m[1]; let zoned: Filter['zoned'];
  if ((m = /^spells?(?: with flashback)? from (exile|your graveyard|a graveyard|anywhere other than your hand)$/.exec(w))) { zoned = m[1] === 'exile' ? 'exile' : m[1][0] === 'y' || m[1][0] === 'a' && m[1][1] === ' ' ? 'grave' : 'away'; w = 'spells'; }
  const two = /^(.+?) or (?:spells? with \{X\} in (?:their|its) mana costs?)$/.exec(w); if (two) return;
  if (/^spells?$/.test(w)) return { types: ['card'], ...(zoned ? { zoned } : {}), ...(able ? { able } : {}) }; if (/^KICKED spells?$/i.test(w)) return { types: ['card'], kicked: true }; if (/kicked|face-down|don't own|devoid|without/.test(w)) return;
  const f = filterOf(w.replace(/^your commander$/, 'commander').replace(/ spells? of the chosen type$/, ' of the chosen type').replace(/ spells?$/, '').replace(/ and\/or /g, ' or ').replace(/instant and sorcery/, 'instant or sorcery')) ?? filterOf(w);
  return f && { ...f, ...(able ? { able } : {}) };
}
export function yieldOf(l: string, type: string): Yield | undefined {
  let m = /^(?:[A-Z][\w' -]*? — )?([^:"]+): Add (.+)$/s.exec(l); if (!m) return; let rest = `Add ${m[2]}`, cond: Condition | undefined, only: Filter | undefined;
  rest = rest.replace(/^Add (two|three|four|five|six) (\{[WUBRGC]\})\./, 'Add $1 $2.').replace(/ Activate only (.+?)\.$/, (_, w: string) => { w = w.replace(/ or if /g, ' or '); if (/^as an instant$/.test(w)) return ''; const k = w.startsWith('if ') ? conditionOf(w.slice(3)) : undefined; if (k) cond = k; else return ' !'; return ''; });
  const pay = costOf(m[1]); if (!pay || pay.x || pay.wound || pay.strip || pay.spread || pay.untap || pay.blight || pay.discardOf || (pay.discard ?? 0) > 1 || pay.discardSelf || pay.exileSelf || pay.exileHand || pay.lift || pay.gear || pay.sacX || (pay.sacN ?? 1) > 1 || (pay.crowdOf && pay.tap)) return; if ((pay.crowd ?? 0) > 1 && pay.tap) return; if (!pay.tap && !pay.sacSelf && !pay.sac && !pay.counters && !pay.tally && !pay.energy && !pay.life && !pay.crowd && !pay.discard) return; if (!pay.tap && pay.mana && (pay.crowd || pay.discard || (pay.life && !pay.sac && !pay.sacSelf))) return; if (!pay.tap && !pay.sac && pay.life && +(/Creature/.test(type) ? 0 : 1)) return;
  if (pay.needs.length > 1 && !(pay.needs.length === 2 && pay.needs[0] === pay.needs[1])) return;
  rest = rest.replace(/ Spend this mana only (.+?)\.$/, (_, w: string) => { const f = spendOn(w); if (f) only = f; else return ' !'; return ''; });
  if (rest.includes('!') || (only && !pay.tap)) return;
  let glass: Yield['mirror']; rest = rest.replace(/ MIRROR (GATES|LEGENDS|EXILED)\./, (_, w: string) => { glass = w.toLowerCase() as 'gates'; return ''; });
  const y: Omit<Yield, 'colors' | 'amount'> = { ...(glass ? { mirror: glass } : {}), tap: !!pay.tap, cost: pay.mana, ...(pay.needs[0] ? { input: pay.needs[0] } : {}), ...(pay.life ? { life: pay.life } : {}), ...(cond ? { cond } : {}), ...(only ? { only } : {}), ...(pay.sacSelf ? { sac: 'self' as const } : pay.sac ? { sac: pay.sac } : {}), ...(pay.crowd ? { crowd: pay.crowd } : {}), ...(pay.crowdOf ? { crowdOf: pay.crowdOf } : {}), ...(pay.discard ? { discard: 1 } : {}), ...(pay.tally ? { tally: pay.tally } : {}), ...(pay.counters ? { plus: pay.counters } : {}), ...(pay.mend ? { mend: pay.mend } : {}), ...(pay.grave ? { grave: pay.grave } : {}), ...(pay.energy ? { energy: pay.energy } : {}), ...(pay.mill ? { mill: pay.mill } : {}) };
  const parts = rest.split(/(?<=\.)\s+(?=[A-Z~])/), first = parts[0].slice(4).replace(/\.$/, ''); let also: Effect[] = [], life = y.life ?? 0, k;
  for (const t of parts.slice(1)) { if ((k = /^~ deals (\d) damage to you\.$/.exec(t)) || (k = /^You lose (\d) life\.$/.exec(t))) { life += +k[1]; continue; } if (/^~ doesn't untap during your next untap step\.$/.test(t)) { also.push({ do: 'ice', on: 'self' }); continue; } const e = effectsOf(t); if (!e || e.some((x) => x.do === 'mana' || x.do === 'if' || x.do === 'choose')) return; also = also.concat(e); }
  const out = (colors: number, amount: Amount, more: Partial<Yield> = {}): Yield => ({ ...y, ...(life ? { life } : {}), colors, amount, ...(also.length ? { also } : {}), ...more });
  const each = /^(.+?) for each (.+)$/.exec(first), where = /^(.+?), where X is (.+)$/.exec(first); let base = first, per: Amount | undefined;
  if (each || where) { base = (each ?? where)![1]; per = amountOf((each ?? where)![2]); if (per === undefined || typeof per === 'number') return; }
  if ((k = /^an amount of \{([WUBRGC])\} equal to (.+)$/.exec(first))) { const a = amountOf(k[2]); return a === undefined ? undefined : out(mask(k[1]), a); }
  if (/^(?:\{[WUBRGC]\})+$/.test(base)) { const pips = [...base.matchAll(/\{(.)\}/g)].map((x) => x[1]), kinds = new Set(pips); if (per && typeof per === 'object') return pips.length === 1 ? out(mask(pips[0]), per) : kinds.size === 1 ? out(mask(pips[0]), { ...per, times: per.times * pips.length }) : undefined; if (kinds.size === 1) return out(mask(pips[0]), pips.length); return pips.length === kinds.size ? out(mask([...kinds].join('')), pips.length, { pair: true }) : undefined; }
  if (/^\{[WUBRGC]\}(?:, \{[WUBRGC]\})*,? or \{[WUBRGC]\}$/.test(base)) return out(mask(base), per ?? 1);
  if ((k = /^(one|two|three|four|five|six|seven|X) (?:mana of any(?: one)? color|mana in any combination of colors|mana of different colors)$/.exec(base))) return k[1] === 'X' ? per === undefined ? undefined : out(31, per, / one /.test(base) ? { one: true } : {}) : per && typeof per === 'object' ? out(31, { ...per, times: per.times * num(k[1]) }, { one: true }) : out(31, num(k[1]), / one /.test(base) && k[1] !== 'one' ? { one: true } : {});
  if ((k = /^X \{([WUBRG])\} or X \{([WUBRG])\}$/.exec(base))) return per === undefined ? undefined : out(mask(k[1] + k[2]), per, { one: true });
  if ((k = /^(two|three|four|X|six) \{([WUBRGC])\}$/.exec(base))) return k[1] === 'X' ? per === undefined ? undefined : out(mask(k[2]), per) : out(mask(k[2]), num(k[1]));
  if ((k = /^(two|three|four|five|X) mana in any combination of ((?:\{[WUBRG]\}(?:, | and\/or |, and\/or )?)+)$/.exec(base))) return k[1] === 'X' ? per === undefined ? undefined : out(mask(k[2]), per) : out(mask(k[2]), num(k[1]));
  if (/^one mana of any (?:type|color) that a land you control could produce$/.test(first)) return out(31, 1, { mirror: 'lands' });
  if (/^one mana of any color in your commander's color identity$/.test(first)) return out(31, 1, { mirror: 'commander' });
  void type; return;
}
const BLANK_COST = (): Cost => ({ needs: [], mana: 0 });
/** Keywords that let more be paid, or that work from the graveyard. True when the whole line is taken care of. */
export function more(l: string, out: Script, c: Card): boolean {
  let m; const spell = /Instant|Sorcery/.test(c.type), add = (a: Addition) => { (out.extras ??= []).push(a); return true; }, bill = (t: string) => { const k = costOf(t); return k && !k.x && !k.tap ? k : undefined; };
  if (l === 'Start your engines!') { out.racer = true; return true; }
  if ((m = /^(Kicker|Multikicker|Buyback|Entwine|Escalate|Replicate|Offspring|Squad)(?: |—)(.+)$/.exec(l))) {
    if (m[1] === 'Kicker' && / and\/or /.test(m[2])) return true;
    const cost = bill(m[2].replace(/\.$/, '')); if (!cost) return true;
    switch (m[1]) {
      case 'Kicker': return add({ cost, kick: true }); case 'Multikicker': return add({ cost, kick: true, many: true }); case 'Buyback': return add({ cost, buy: true }); case 'Entwine': return add({ cost, modes: 'all' }); case 'Escalate': return add({ cost, modes: 'more', many: true }); case 'Replicate': return spell ? add({ cost, copy: true, many: true }) : false;
      default: return spell ? false : add({ cost, effects: [{ do: 'likeness', small: m[1] === 'Offspring' }], ...(m[1] === 'Squad' ? { many: true } : {}) });
    }
  }
  if (l === 'Bargain') return add({ cost: { ...BLANK_COST(), sac: { types: ['artifact', 'enchantment'] }, sacN: 1 }, kick: true });
  if ((m = /^Casualty (\d)$/.exec(l)) && spell) return add({ cost: { ...BLANK_COST(), sac: creature({ minPow: +m[1] }), sacN: 1 }, copy: true });
  if (l === 'Spree') { out.spree = 'some'; return true; } if (l.startsWith('Tiered')) { out.spree = 'one'; const lines = l.split('\n').slice(1).map((x) => /^• [^—]+ — ((?:\{[^}]+\})+) — (.+)$/.exec(x)); if (!lines.length || lines.some((x) => !x || !bill(x[1]) || !effectsOf(x[2], { spell: true }))) return false; for (const x of lines) add({ cost: bill(x![1])!, effects: effectsOf(x![2], { spell: true })! }); return true; }
  if ((m = /^\+ ((?:\{[^}]+\})+) — (.+)$/s.exec(l)) && out.spree) { const cost = bill(m[1]), effects = effectsOf(m[2], { spell: true }); if (!cost || !effects) { out.unread.push(l); return true; } return add({ cost, effects }); }
  // From the graveyard.
  if ((m = /^(Unearth|Embalm|Eternalize|Encore|Scavenge) ((?:\{[^}]+\})+)$/.exec(l))) {
    const cost = bill(m[2]); if (!cost) return true; const by: Record<string, Effect> = { Unearth: { do: 'unearth' }, Embalm: { do: 'likeness', from: 'grave' }, Eternalize: { do: 'likeness', from: 'grave', size: 4 }, Encore: { do: 'likeness', from: 'grave', brief: true }, Scavenge: { do: 'counters', n: +(c.power ?? 0) || 1, on: { target: creature({ who: 'you' }), upTo: 1 } } };
    out.actives.push({ cost: m[1] === 'Unearth' ? cost : { ...cost, exileSelf: true }, effects: [by[m[1]]], from: 'grave' }); return true;
  }
  return false;
}
/** What an Aura can go on, as a creature the pilot would pick. Lands, players and the rest are other things altogether. */
export function enchants(what: string): Filter | undefined {
  if (/^(?:nonland )?permanent$/.test(what)) return creature();
  if (/^(?:artifact, creature, or planeswalker|creature or (?:planeswalker|Vehicle|land)|(?:artifact|enchantment|land) or creature|creature, land, or planeswalker|creature or (?:artifact|enchantment))( you control)?$/.test(what)) return creature(/ you control$/.test(what) ? { who: 'you' } : {});
  const f = /\bcreature\b/.test(what) && !/ (?:put|card|with another|that|modified)\b/.test(what) ? filterOf(what) : undefined; return f && f.types.join() === 'creature' && f.tapped === undefined && !f.countered ? f : undefined;
}
/** "Equipped creature gets +2/+2 and has flying": everything a line gives, takes from or says about whatever this is attached to. */
export function worn(line: string, out: Script): boolean {
  let s = line.replace(/\b([Ee]n)chanted (?:permanent|artifact)\b/g, '$1chanted creature').replace(/\b([Ee])quipped creature\b/g, (_, e: string) => (e === 'E' ? 'Enchanted creature' : 'enchanted creature')).replace(/^[A-Z][\w' -]*? — (?=As long|Enchanted|During)/, ''), m, cond: Condition | undefined;
  if (/^You control enchanted creature\.$/.test(s)) { out.annex = true; out.curse = true; out.wear ??= bare(); return true; }
  if ((m = /^As long as (.+?), (.+)$/.exec(s))) { cond = conditionOf(m[1]); if (!cond) return false; s = m[2].replace(/^it\b/, 'Enchanted creature').replace(/an additional (?=[+-])/, ''); } else if ((m = /^(.+?) as long as (.+?)\.$/.exec(s)) && !/"/.test(s)) { cond = conditionOf(m[2]); if (!cond) return false; s = `${m[1]}.`; }
  s = s.replace(/^During your turn, e/, () => { cond = { is: 'yourTurn' }; return 'E'; });
  if (!(m = /^Enchanted creature (.+?)\.?(?: This effect doesn't remove (?:~|this Aura)\.)?$/s.exec(s))) return false;
  let rest = m[1].replace(/\.$/, ''); const said: string[] = []; rest = rest.replace(/(?:,? and |, )?(?:has )?(?:and )?"([^"]+)"/g, (_, t: string) => { said.push(t); return ''; });
  const wear = { p: 0, t: 0, keys: [] as string[], immune: 0 }, given: Static[] = [], more = cond ? { cond } : {}, grants: Trigger[] = [], acts: Active[] = []; let curse = false;
  const parts = rest.trim() ? rest.split(/(?:,? and |, )(?=(?:has|is|gets|can't|doesn't|loses|attacks|assigns|must|gains|can|its) )/) : [];
  for (const part of parts) {
    let k; const p = part.trim();
    if ((k = /^gets ([+-])(\d+|X)\/([+-])(\d+|X)(?: for each (.+)|, where X is (.+))?$/.exec(p))) {
      const per = k[5] ?? k[6] ? amountOf((k[5] ?? k[6])!) : undefined, sign = (x: string) => (x === '-' ? -1 : 1); if ((k[5] || k[6]) && (per === undefined || typeof per === 'number') || (!per && /X/.test(p))) return false;
      const down = (k[1] === '-' && k[2] !== '0') || (k[3] === '-' && k[4] !== '0'); if (down && !((k[1] === '+' && +k[2] > 1))) curse = true;
      if (per) { const by = (n: string, g: string): Amount => (n === '0' ? 0 : { ...(per as Exclude<Amount, number>), times: sign(g) * (n === 'X' ? 1 : +n) * (per as { times: number }).times }); given.push({ host: true, p: by(k[2], k[1]), t: by(k[4], k[3]), ...more }); } else if (cond) given.push({ host: true, p: sign(k[1]) * +k[2], t: sign(k[3]) * +k[4], ...more }); else { wear.p += sign(k[1]) * +k[2]; wear.t += sign(k[3]) * +k[4]; } continue;
    }
    if ((k = /^(?:has|gains) (.+)$/.exec(p))) {
      const keys: string[] = []; for (const w of k[1].replace(/,? and (?!from )/g, ', ').split(/, /)) { let j; if (keysOf(w)) keys.push(...keysOf(w)!); else if ((j = /^ward \{(\d)\}$/.exec(w))) given.push({ host: true, ward: +j[1], ...more }); else if ((j = /^protection from (white|blue|black|red|green)(?: and from (white|blue|black|red|green))?$/.exec(w))) given.push({ host: true, shelter: [j[1], j[2]].reduce((n, c) => (c ? n | (1 << COLOR.indexOf(c)) : n), 0), ...more }); else if ((j = /^annihilator (\d)$/.exec(w))) grants.push({ on: 'attacks', host: true, effects: [{ do: 'edict', filter: { types: ['permanent'] }, n: +j[1], who: 'that' }] }); else if (/^(?:exalted|toxic \d|skulk|intimidate|flanking|rampage \d)$/.test(w)) keys.push(w); else return false; }
      if (cond) { if (keys.length) given.push({ host: true, keys, ...more }); } else wear.keys.push(...keys); continue;
    }
    const key = ({ "can't be blocked": 'unblockable', 'attacks each combat if able': 'must attack', 'must be blocked if able': 'lure', "can't block": "can't block", "can't attack": "can't attack", "doesn't untap during its controller's untap step": 'frozen', "can't be the target of spells or abilities your opponents control": 'hexproof', "can't be the target of spells or abilities": 'shroud', 'can attack as though it had haste': 'haste', "can't be blocked except by creatures with flying or reach": 'aloft', "can't be blocked except by creatures with flying": 'alone aloft', "can't be blocked by more than one creature": 'single blocker', 'can block only creatures with flying': 'sky guard' } as Record<string, string>)[p];
    if (key) { if (/^(?:can't (?:block|attack)|frozen)$/.test(key)) curse = true; if (cond) given.push({ host: true, keys: [key], ...more }); else wear.keys.push(key); continue; }
    if (p === "can't attack or block") { curse = true; if (cond) given.push({ host: true, keys: ["can't attack", "can't block"], ...more }); else wear.keys.push("can't attack", "can't block"); continue; }
    if (p === "its activated abilities can't be activated") { curse = true; if (cond) return false; wear.keys.push("can't act"); continue; }
    if ((k = /^can't be blocked by (white|blue|black|red|green) creatures$/.exec(p))) { given.push({ host: true, keys: [`shun ${1 << COLOR.indexOf(k[1])}`], ...more }); continue; }
    if (p === 'is goaded') { curse = true; given.push({ host: true, keys: ['must attack'], goads: true, ...more }); continue; }
    if (/^is an? .+ in addition to its other (?:creature )?types$/.test(p) || /^is an? .+ in addition to its other colors and types$/.test(p)) continue;
    if (p === 'is every creature type') { wear.keys.push('changeling'); continue; }
    return false;
  }
  for (const t of said) {
    if (/[Ss]acrifice ~|[Rr]eturn ~|[Ee]xile ~|[Tt]ransform ~/.test(t) || cond) { const own = given6(t); if (!own || own.mana || own.yields?.length || own.only) return false; given.push({ host: true, grants: own, ...more }); continue; } const q = cap(t.replace(/~/g, 'enchanted creature')); let k;
    const hit = triggerOf(q); if (hit) { grants.push(...hit); continue; }
    if ((k = /^\{T\}: Add (\{[WUBRGC]\}|one mana of any color)\.$/.exec(q))) { given.push({ host: true, tapFor: /any/.test(k[1]) ? 31 : mask(k[1]) }); continue; }
    if ((k = /^([^:]+): (.+)$/s.exec(q))) { const cost = costOf(k[1]); let body = k[2], once = false; body = body.replace(/ Activate only (once each turn|as a sorcery)\.$/, (_, w: string) => { once = w.startsWith('once'); return ''; }); const e = cost && effectsOf(body); if (cost && e && !cost.x && !/"of":"x"/.test(JSON.stringify(e)) && !e.some((x) => x.do === 'mana')) { acts.push({ cost, effects: e, host: true, ...(once ? { once } : {}) }); continue; } }
    const own = given6(t); if (own && !own.mana && !own.yields?.length && !own.only) { given.push({ host: true, grants: own, ...more }); continue; }
    return false;
  }
  const w = (out.wear ??= bare()); w.p += wear.p; w.t += wear.t; w.keys.push(...wear.keys); if (curse) out.curse = true; out.statics.push(...given); out.triggers.push(...grants); out.actives.push(...acts); return true;
}
const bare = () => ({ p: 0, t: 0, keys: [] as string[], equip: 0 });

export type Extra =
  | Quest | Idiom | Saying | Verse | Stanza | Refrain
  | { do: 'gadget'; card: Piece; n: Amount; tapped?: boolean; who: Who }
  /** Control for a turn, untapped and with haste. */ | { do: 'borrow'; on: On; keys: string[]; p?: number }
  /** Cards from the top of the library: some of them somewhere, and the rest somewhere else. */
  | { do: 'peek'; n: Amount; /** Keep going until enough of them turn up. */ until?: boolean; take: { filter: Filter; n: Amount; to: 'hand' | 'field'; tapped?: boolean }[]; rest: 'bottom' | 'grave' | 'top' | 'shuffle' | 'hand'; mill?: boolean }
  | { do: 'coin'; won: Effect[]; lost: Effect[] } | { do: 'clash'; then: Effect[] } | { do: 'after'; then: Effect[] }
  | { do: 'swap' | 'selfHurt' | 'ice' | 'pin' | 'aim' | 'shelterFrom' | 'brace'; on: On } | { do: 'away'; on: On; plus?: number } | { do: 'rebase'; p: number; t: number; on: On } | { do: 'skew'; p: number; t: number; keys: string[]; on: On } | { do: 'unkey'; keys: string[]; on: On } | { do: 'stun'; n: Amount; on: On }
  | { do: 'recycle'; who: 'you'; n?: number } | { do: 'nameType' } | { do: 'energy'; n: Amount } | { do: 'reshuffle' } | { do: 'prep' } | { do: 'earthbend'; n: Amount } | { do: 'namesake'; n: number }
  | { do: 'rob'; n: Amount; who: Who; until: 'turn' | 'next' | 'ever'; free?: boolean; /** Spells, not lands. */ spells?: boolean }
  | { do: 'fend'; n: Amount; /** Damage to what. */ to: 'any' | 'creature' | 'you' | 'self' } | { do: 'circle'; colors: number; artifact?: boolean } | { do: 'never' } /** Copies of the card itself: smaller, bigger, or only for a turn. */ | { do: 'likeness'; small?: boolean; from?: 'grave'; size?: number; brief?: boolean } | { do: 'unearth' } /** Another level, more charge from a creature's power, or a solved case. */ | { do: 'build'; how: 'level' | 'station' | 'solve' | 'harness' } | { do: 'rev' } /** A copy of an instant or sorcery: the next one, or one on its way. */ | { do: 'twin'; /** Nothing that costs more. */ max?: number; next?: boolean; back?: boolean } | { do: 'plunder'; filter: Filter } | { do: 'hide'; n: number } | { do: 'unhide' } | { do: 'freebie'; filter: Filter } /** It comes back if it dies this turn. */ | { do: 'cheat'; on: On; tapped: boolean; plus: number; gold?: boolean } | { do: 'apiece'; filter: Filter; how: 'exile' | 'until' | 'destroy' | 'tap' | 'bounce' | 'steal' | 'goad' | 'borrow' | 'copy' } | { do: 'iterate' } | { do: 'shed'; n: number; filter: Filter } | { do: 'recall'; from: 'grave' | 'imprint' } | { do: 'imprint'; filter: Filter } | { do: 'wane'; fade: boolean } | { do: 'spark'; n: number } | { do: 'myriad'; on: On } | { do: 'spoil'; filter: Filter } | { do: 'mimic'; on: On } | { do: 'scour'; filter: Filter; then: Effect[] } | { do: 'thirst' } | { do: 'razed' } | { do: 'predation' } | { do: 'halve' } | { do: 'nameKind' } | { do: 'sink' } | { do: 'arrive' } /** Copies of the spell that set this off. */ | { do: 'gale'; n: Amount } /** Whatever just died comes back. */ | { do: 'revive'; to: 'field' | 'hand'; tapped?: boolean; plus?: number } | { do: 'attachMade' } /** Damage to planeswalkers. */ | { do: 'scald'; n: Amount } | { do: 'venture'; under?: boolean } | { do: 'initiative' } | { do: 'blight'; who?: 'opps'; n: Amount }
  | { do: 'wake'; /** Worked out as it's done. */ size?: Amount; p: number; t: number; keys: string[]; colors: number; subtypes: string[]; artifact: boolean; prog?: Piece['prog'] };
