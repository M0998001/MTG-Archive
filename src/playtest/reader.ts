// Reads a card's rules text into abilities the interpreter can play. A line is either understood completely or reported as unread:
// nothing is guessed at. Cards with their own hand-written handling never come here.
import { wayOf, type Lent, type Way } from './ways.ts';
import { gates } from './gates.ts';
import { amounts5, clauses5, countered, lines5, settle5, statics5, tidier } from './sayings.ts';
import { amounts6, clauses6, lines6, settle6, statics6, tidier6 } from './verses.ts';
import { amounts8, lines8, nearly, statics8, tidier8 } from './refrains.ts';
import { amounts7, lines7, settle7, spare7, statics7, tidier7 } from './stanzas.ts';
import { amounts4, clauses4, lines4, plainer, settle4, statics4 } from './idioms.ts';
import { amounts3, clauses3, lines3, statics3, tidy } from './wordings.ts';
import type { Card } from '../core/cards.ts';
import type { Piece } from './decks.ts';
import { mask } from './mana.ts';
import { creatureToken } from './tokens.ts';
import { moreClauses, moreConditions, moreEffects, moreEvents, enchants, more, spendOn, worn, yieldOf, type Extra, type Yield } from './phrases.ts';

/** What an object has to be. Every part that's given has to hold. */
export interface Filter {
  /** Like the creature it's attached to, or like a card exiled with it. */ akin?: 'hue' | 'kind' | 'exiled'; /** Face down. */ masked?: boolean; /** Of the color chosen as the source came in. */ tint?: boolean; /** Mana for the abilities of these, or of anything. */ able?: true | Filter; /** Mana for things with {X} in what they cost. */ ex?: boolean; /** Mana for spells from somewhere other than the hand. */ zoned?: 'away' | 'grave' | 'exile'; /** A spell pointed at a creature or at something else in play. */ aims?: boolean; /** With an Adventure. */ tale?: boolean; /** It makes mana. */ rocky?: boolean; /** Power or toughness X or less. */ maxXp?: true | Amount; maxXt?: true | Amount; /** Nothing its controller has beats it at this. */ apex?: 'p' | 't' | 'mv';
  /** Any one of these. 'permanent' and 'card' are anything. */
  types: string[]; subs?: string[]; not?: string[]; all?: string[];
  who?: 'you' | 'opp'; other?: boolean; token?: boolean; legendary?: boolean; basic?: boolean; colors?: number; notColors?: number; colorless?: boolean;
  /** Of the creature type chosen as the source came in. */ chosen?: boolean; /** Of the card type chosen then. */ kind?: boolean; /** With an Aura, an Equipment, or either on it. */ dressed?: 'any' | 'gear' | 'aura'; historic?: boolean; /** With counters, Auras or Equipment on it. */ modified?: boolean;
  /** Only for casting a spell with kicker paid, for power-ups, or for things face down. */ kicked?: boolean; powered?: boolean; down?: boolean; /** It dealt damage this turn. */ bled?: boolean; /** The color this player's deck has most of, or second most. */ ranked?: number; /** Or anything of this subtype, creature or not. */ either?: string; /** This much mana value, or an X in the cost. */ bigX?: number; /** Aimed at something of this player's. */ atMine?: boolean; /** It died this turn. */ fell?: boolean; /** Points at exactly one thing. */ aimedOne?: boolean; /** With three or more players left. */ crowded?: boolean; /** Mana that only turns things face up. */ upturn?: boolean; /** It has flash. */ swift?: boolean; /** Aimed at a player. */ atYou?: boolean; /** Colorless, though it takes colored mana. */ devoid?: boolean; /** This is what it's blocking. */ faced?: boolean; /** Not whatever this is attached to. */ nohost?: boolean; /** Mana value exactly that, not up to it. */ exact?: boolean; /** Commanders. */ cmd?: boolean; /** Snow permanents. */ snow?: boolean; /** In play since this turn. */ fresh?: boolean; /** Power and toughness together, or either of them. */ maxSum?: number; eitherMax?: number; eitherMin?: number; goaded?: boolean; /** Belongs to somebody else. */ foreign?: boolean; /** With exactly this name, or any other. */ named?: string; /** The same name as the source. */ alias?: boolean; /** Exactly this big. */ size?: [number, number]; /** Tougher than it's strong. */ stout?: boolean; /** No counters on it. */ spotless?: boolean; /** In the graveyard since it went there this turn: from anywhere, or from play. */ late?: 'any' | 'play' | 'library' | 'away'; /** Without any abilities. */ bland?: boolean; /** Printed power or toughness 1. */ runt?: boolean; /** Has a flood counter. */ flooded?: boolean; /** Exactly two colors. */ duo?: boolean; /** Given counters this turn. */ swelled?: boolean; /** At least so many +1/+1 counters on it. */ minPlus?: number; /** It has hurt this player this turn. */ stinger?: boolean; unnamed?: string; /** -1/-1 counters on it. */ withered?: boolean; /** Anything but a commander. */ nocmd?: boolean;
  /** Mana value, power or toughness exactly this. */ lucky?: number; /** Mana value X or less. True means the X that was paid. */ maxX?: true | Amount; tapped?: boolean; attacking?: boolean; minMv?: number; maxMv?: number; minPow?: number; maxPow?: number; maxTough?: number; minTough?: number; has?: string; lacks?: string; countered?: boolean; /** No counters at all. */ bare?: boolean; /** No Auras on it. */ unworn?: boolean; /** Mana value an even number. */ even?: boolean; /** Mana value no more than the cards in its controller's graveyard. */ loch?: boolean; /** Attacked this turn. */ charged?: boolean; /** Dealt damage this turn. */ hurt?: boolean; /** Attacking or blocking, or only blocking. */ fighting?: boolean; blocking?: boolean; /** Two or more colors, or exactly one. */ multi?: boolean; /** All of these colors. */ every?: number; /** An X in its cost. */ xful?: boolean;
}
export type Amount = number | (({ of: 'ambitious' | 'expend' | 'preyGrave' | /** Players who have lost, opponents with full graveyards, and damage outside combat. */ 'gone10' | 'dice' | 'loreAll' | 'wielder' | 'halfLife' | 'cageP' | 'fullGraves' | 'scorch' | 'taxed'; times: number; plus?: number } | { of: 'pairOf'; a: Amount; b: Amount; /** The bigger of the two, not both. */ best?: boolean; times: number; plus?: number } | { of: 'myPlus' | 'kinOwn' | 'helped' | 'plusOn' | 'hoard' | 'allHands' | 'likeName' | 'earth' | 'allPlus' | 'thatSpent' | 'tribe' | 'castsMv' | 'ownSpent' | 'thatCounters' | 'thatX' | 'fallenReal' | 'handGap' | 'wounds' | 'theirSpells' | 'theirCasts' | 'kinOfThat' | 'thatGap' | 'myAttack' | 'biggerHands'; times: number; plus?: number } | { of: 'count'; filter: Filter; times: number } | { of: 'foesWith' | 'theirLeast'; filter: Filter; times: number } | { of: 'top'; stat: 'p' | 't' | 'mv'; filter: Filter; times: number } | { of: 'life'; times: number } | { of: 'grave'; filter: Filter; times: number } | { of: 'x' | 'that' | 'hand' | 'opponents' | 'domain' | 'selfPower' | 'thatPower' | 'thatMv' | 'thatTough' | 'gonePower' | 'goneTough' | 'goneMv' | 'greatest' | 'selfCounters' | 'selfTough' | 'tally' | 'xp' | 'speed' | 'oppLost' | 'attackers' | 'died' | 'gainedLife' | 'kicks' | 'party' | 'charged' | 'auras' | 'gear' | 'worn' | 'hues' | 'theirCards' | 'library' | 'drawn' | 'kin' | 'minted' | 'spellings' | 'castings' | 'lastMv' | 'lastPower' | 'theirLoss'; times: number } | { of: 'colors' | 'held'; filter: Filter; times: number } | { of: 'graves'; filter: Filter; /** Only opponents'. */ foes?: boolean; /** In exile, not in graveyards. */ exiled?: boolean; times: number } | { of: 'both'; parts: Amount[]; times: number } | { of: 'yardOf'; filter: Filter; /** Of exile instead. */ away?: boolean; times: number } | { of: 'foeHand' | 'zeal' | 'foesHit' | 'itsHues' | 'milledMv' | 'myDead'; times: number } | { of: 'took'; filter: Filter; times: number } | { of: 'graveTop'; stat: 'p' | 't' | 'mv'; filter: Filter; /** Everybody's. */ all?: boolean; times: number } | { of: 'tossed' | 'foeHands' | 'cmdMv' | 'cmdCasts' | 'hadPlus' | 'powers' | /** The chapter a Saga is on. */ 'lore'; times: number } | { of: 'milledN'; filter: Filter; times: number } | { of: 'mostFoe' | 'theirs'; filter: Filter; times: number } | { of: 'names'; filter: Filter; times: number } | { of: 'pips' | 'theirDraws' | 'youDrew' | 'youLost' | 'venom'; times: number } | { of: 'given' | 'values'; filter: Filter; /** In the graveyard. */ grave?: boolean; times: number } | { of: 'sorts'; who: 'you' | 'opps' | 'all'; times: number } | { of: 'foes'; how: 'lost' | 'richer' | 'fewer' | /** Under half of what they began with. */ 'halved'; times: number } | { of: 'sum'; stat: 'p' | 't' | 'mv'; filter: Filter; times: number } | { of: 'devotion'; colors: number; times: number }) & { /** Added afterwards. */ plus?: number; half?: 'up' | 'down' });
export type Who = /** The enchanted player. */ 'prey' | 'others' | 'you' | 'opps' | 'opp' | 'each' | 'that' | 'controller';
export type On = 'self' | 'that' | /** What it's attached to. */ 'host' | /** Tokens this just created. */ 'made' | { target: Filter; upTo: number; optional?: boolean; /** As many as X. */ byX?: boolean } | { every: Filter };
export type Effect =
  | Extra
  | { do: 'draw' | 'lose' | 'gain' | 'discard' | 'mill'; n: Amount; who: Who; /** Half their life instead of a number. */ half?: 'up' | 'down' }
  | { do: 'damage'; /** Not the same target as the last one. */ other?: boolean; /** Whatever it kills is exiled. */ exile?: boolean; n: Amount; to: 'any' | 'opp' | 'opps' | 'others' | 'each' | 'that' | On; any?: boolean }
  | { do: 'token'; n: Amount; token: Piece; tapped: boolean; who: Who; /** Joins the attack that's under way. */ attacking?: boolean; /** Its power and toughness, when they're worked out as it's made. */ size?: Amount; /** Only its power. */ thin?: boolean }
  | { do: 'make'; what: 'Treasure' | 'Food' | 'Clue'; n: Amount; tapped?: boolean; who: Who }
  | { do: 'destroy' | 'exile' | 'bounce' | 'tap' | 'untap' | 'until' | 'steal' | 'blink' | 'fight'; on: On }
  | { do: 'counters'; n: Amount; on: On }
  | { do: 'pump'; p: Amount; t: Amount; keys: string[]; on: On; minus?: boolean }
  | { do: 'scry' | 'surveil'; n: Amount }
  | { do: 'search'; filter: Filter; n: number; to: 'hand' | 'field' | 'top' | 'grave'; tapped: boolean }
  | { do: 'edict'; /** Only what costs the most. */ top?: boolean; /** Exiled, not sacrificed. */ away?: boolean; /** Only whoever lost life this turn. */ lost?: boolean; filter: Filter; n: Amount; who: Who }
  | { do: 'regrow'; filter: Filter; n: number; to: 'hand' | 'field' | 'top'; tapped: boolean; anyone?: boolean }
  | { do: 'mana'; colors: number[]; any: number; n: Amount; /** What it can be spent on. */ only?: Filter }
  | { do: 'sacOn'; on: On } | { do: 'later'; then: Effect[] } | { do: 'flip'; again?: boolean; dead?: boolean; tapped?: boolean } | { do: 'adapt'; n: Amount; once?: boolean } | { do: 'combat'; /** Everything untaps as it starts. */ fresh?: boolean } | { do: 'turn' }
  | { do: 'goad'; on: On } | { do: 'emblem'; card: Piece } | { do: 'copySpell' } | { do: 'level' } | { do: 'mark'; key: string; on: On } | { do: 'discover'; n: Amount } | { do: 'explore'; on: On } | { do: 'populate'; n: number } | { do: 'bolster'; n: Amount } | { do: 'harvest' } | { do: 'torment'; n: Amount } | { do: 'exileTop'; n: Amount; who: Who }
  | { do: 'double'; on: On; /** Power, or power and toughness, instead of counters. */ size?: 'p' | 'pt' } | { do: 'reveal' }
  | { do: 'evolve' | 'storm' | 'monarch' | 'attach' } | { do: 'arm'; token: Piece } | { do: 'amass'; n: Amount; type: string } | { do: 'drop'; filter: Filter; tapped: boolean; all?: boolean; /** Attacking as it comes in. */ charging?: boolean } | { do: 'bite'; on: On } | { do: 'connive'; on: On; n?: Amount } | { do: 'untapLands'; n: number } | { do: 'copy'; on: On; n: Amount; plain: boolean; keys?: string[]; /** What's different about the copy. */ cut?: Partial<Piece> }
  | { do: 'cascade'; /** For the spell that set it off. */ of?: 'that' } | { do: 'proliferate' | 'sacSelf' | 'selfHand' | 'selfField' | 'shuffleGrave' }
  | { do: 'impulse'; n: Amount } | { do: 'landDrop' } | { do: 'poison'; n: Amount; who: Who }
  | { do: 'look'; n: number; filter: Filter; to: 'hand' | 'field'; bin: boolean; take?: number; /** Every card that fits, not one. */ all?: boolean }
  | { do: 'choose'; /** Each only once a turn. */ fresh?: boolean; /** Or only once at all. */ ever?: boolean; /** The same one can be picked again. */ again?: boolean; modes: Effect[][]; n: number; upTo: boolean }
  | { do: 'if'; cond: Condition; then: Effect[]; or?: Effect[] }
  | { do: 'pay'; cost: Cost; then: Effect[] } | { do: 'echo'; cost: Cost; /** Due every time, not once. */ every?: boolean; /** Costs more each time. */ age?: boolean } | { do: 'freeze'; on: On }
  | { do: 'parade'; filter: Filter } | { do: 'mindRead'; n: number } | { do: 'dig' } | { do: 'setLife'; n: number; /** One's own, whatever it is. */ mine?: boolean } | { do: 'piles'; n: Amount } | { do: 'copySelf' } | { do: 'relearn' } | { do: 'dawn' } | { do: 'council' }
  | { do: 'recite'; max: number } | { do: 'oddity' } | { do: 'resize'; n: Amount } | { do: 'palisade' } | { do: 'court'; n: number; more: number } | { do: 'sap'; n: number; on: On } | { do: 'erode'; n: number; min: number; hi: number; lo: number } | { do: 'mindMill'; times: number } | { do: 'breach'; n: number } | { do: 'soon'; then: Effect[] } | { do: 'order'; n: number } | { do: 'renown'; n: number } | { do: 'mentor' } | { do: 'training' } | { do: 'duress'; filter: Filter; who: Who; /** Exiled, not discarded. */ away?: boolean } | { do: 'tuck'; how?: 'low' | 'mix'; on: On } | { do: 'win' } | { do: 'confide'; /** Each opponent pays instead, and this player gains it. */ drain: boolean } | { do: 'kin'; what: 'draw' | 'raise' } | { do: 'xp' } | { do: 'tempt' } | { do: 'cull'; n: number } | { do: 'solace' } | { do: 'flames' } | { do: 'nauseam' } | { do: 'wave' } | { do: 'banishThat' } | { do: 'tire' } | { do: 'sneak' } | { do: 'compost' } | { do: 'roll' } | { do: 'bigHand' } | { do: 'tally'; n: Amount } | { do: 'fog' } | { do: 'dust'; filter: Filter } | { do: 'rekindle'; key: string } | { do: 'putBack'; n: number; /** On the bottom. */ under?: boolean } | { do: 'necro' } | { do: 'handOver' } | { do: 'swine'; token: Piece } | { do: 'fit' } | { do: 'exert' } | { do: 'primal' } | { do: 'urza' } | { do: 'strip'; n: number; on: On } | { do: 'flit'; on: On } | { do: 'armAll' } | { do: 'scarab' } | { do: 'mirror' } | { do: 'parley' } | { do: 'meren' } | { do: 'snatch' } | { do: 'feldon' } | { do: 'share'; keys: string[] } | { do: 'sift'; n: number; filter: Filter } | { do: 'salvage'; filter: Filter } | { do: 'wheel'; /** Or as many as went. */ n: number | 'same'; who: Who; plus?: number; /** The cards go back into the library, not the graveyard. */ back?: 'hand' | 'all' } | { do: 'orDiscard'; n: number; who: Who }
  | { do: 'graveExile'; filter?: Filter; who: Who; /** Only a card or so. */ one?: boolean; many?: number };
export type Condition =
  | /** At least two opponents are still in. */ { is: 'crowd' }
  | /** So many turns into the game. */ { is: 'turnN'; min: number } | /** The spell costs as much as there are counters. */ { is: 'mvTally' } | /** Somebody has less life. */ { is: 'ahead' } | /** Nothing is left on it. */ { is: 'spentOut' } | /** It came in as a spell. */ { is: 'inAsSpell' } | /** It cost more than there are experience counters. */ { is: 'beyond' } | /** An opponent's spell or ability did it. */ { is: 'foulPlay' } | /** Nobody is the monarch. */ { is: 'kingless' } | /** What it's attached to has so many +1/+1 counters. */ { is: 'hostPlus'; min: number } | /** It's a creature right now. */ { is: 'alive' } | /** It hasn't dealt damage since it came in. */ { is: 'unhurting' } | /** It hurt an opponent this turn. */ { is: 'stang' } | /** So many kinds of permanent among the cards in the graveyard. */ { is: 'permTypes'; min: number } | /** One of these hurt a player in combat this turn. */ { is: 'stungBy'; filter: Filter; any?: boolean } | /** Its power is exactly this. */ { is: 'exactly'; n: number } | /** Somebody else like that is attacking with it. */ { is: 'escorted'; filter: Filter; min: number } | /** Just so much. */ { is: 'justSo'; n: number } | /** The Ring-bearer, or somebody other than it. */ { is: 'bearing'; other?: boolean; min?: number } | /** A counter went on it, or on any of one's creatures, this turn. */ { is: 'grew'; self?: boolean } | /** It's waiting in the command zone. */ { is: 'atHome' } | /** A creature card went to the graveyard this turn. */ { is: 'mourning' } | /** Power, compared with the source's. */ { is: 'weaker' } | /** Whatever died had no toughness left. */ { is: 'shriveled' } | /** So much damage at once. */ { is: 'hardHit'; min: number } | /** That much damage was done to it this turn. */ { is: 'battered'; min: number }
  | { is: 'revolt' | 'untapped' | 'tapped' | 'equipped' | 'enchanted' | 'attacking' | 'charged' | 'modified' | 'monstrous' | 'renowned' | 'newcomer' | 'fromHand' | 'fromGrave' | 'fullest' | 'monarch' | 'initiative' | 'descended' | 'noncreature' | 'spellcast' | 'criminal' | 'lifeMoved' | 'exhumed' | 'void' | 'poorer' | 'fewerCards' }
  | { is: 'handMost' | 'grown' | 'theirHand' | 'theirGrave' | 'poisoned' | 'deaths' | 'assault' | 'power' | 'manaValues' | 'coven' | 'totalPower'; min: number }
  | { is: 'outdrawn' | 'tidied' | 'saddled' | 'storied' | 'paired' | 'solo' | 'fitted' } | { is: 'lavish'; min: number } | { is: 'tookMine' } | { is: 'atLeast'; n: Amount; min: number } | { is: 'nomana'; colored?: boolean } | { is: 'topIs'; filter: Filter } | { is: 'inExile' } | { is: 'commonest'; color: number } | { is: 'hadPlus'; minus?: boolean } | { is: 'uncast' } | { is: 'foeTossed' } | { is: 'irradiated' } | { is: 'tookIs'; filter: Filter } | { is: 'allTotal' | 'allGraves' | 'casted' | 'names' | 'namesake'; filter: Filter; min: number } | { is: 'anyHand' | 'allLife' | /** Of whatever set this off. */ 'itsPower'; min: number }
  | { is: 'harassed' | 'inGrave' | 'lostLife' | 'wasAttacking' | 'gilded' | 'outmanned' | 'tossed' | 'anyTossed' } | { is: 'offered' | 'chargedOf'; filter: Filter } | { is: 'castNon'; min: number } | { is: 'firstOf'; filter: Filter } | { is: 'anyGrave'; min: number } | { is: 'delved' | 'empty' | 'atop' | 'firstBody' } | { is: 'gone'; filter: Filter } | { is: 'party' | 'chargedN' | 'drainedN' | 'lostN' | 'castIs'; min: number } | { is: 'theirMonarch' } | { is: 'spent'; colors: number; min: number } | { is: 'inHand' | 'allHave' | 'piece' | 'aimable'; filter: Filter }
  | { is: 'buried' | 'arrived' | 'controlExact'; filter: Filter; min: number } | { is: 'host'; filter: Filter } | { is: 'or' | 'and'; of: Condition[] }
  | { is: 'raided'; min: number } | { is: 'fourCaged' } | { is: 'interredN'; filter: Filter; min: number }
  | { is: 'control'; filter: Filter; min: number; opp?: boolean; none?: boolean; /** Anywhere at all. */ all?: boolean } | { is: 'hostVs'; subs?: string[] } | { is: 'exiled7' | 'hostSolo' | 'armed2' | 'delirium' | 'selfNontoken' | 'gained' | 'opponentLost' | 'died' | 'attacked' | 'yourTurn' | 'commander' | 'notYourTurn' | 'landfell' | 'kicked' | 'wasCast' | 'firstCombat' | 'madeToken' | 'behind' | 'blessing' | 'virgin' | 'twoAuras' | 'quiet' | 'busy' | 'crownless' | 'fresh' | 'theirOff' | 'theirs' } | { is: 'times' | 'tally' | 'x' | 'handIs' | 'speed'; min: number } | { is: 'not'; of: Condition } | { is: 'fewer'; filter: Filter } | { is: 'most'; stat: 'p' | 'mv'; filter: Filter }
  | { is: 'life' | 'hand' | 'anyLife' | 'gainedN' | 'oppLife' | 'oppLands' | 'graveyard' | 'lifeAtMost' | 'drawn' | 'cast'; min: number };
export type Event = 'enters' | /** A Saga got a lore counter. */ 'lored' | /** A coin flip was lost. */ 'flopped' | /** Everybody finished voting. */ 'voted' | /** An Equipment was attached. */ 'worn' | /** A clash was won. */ 'clashWon' | /** A gift was given. */ 'gifted' | /** A spell of this player's was countered. */ 'thwarted' | 'mentored' | /** A permanent went into a library. */ 'libraried' | /** Somebody foraged. */ 'foraged' | /** A die landed on its highest side. */ 'maxed' | /** It was tapped to pay for teamwork. */ 'teamed' | /** Something turned into its other side. */ 'changed' | /** Life was paid for something. */ 'lifepaid' | /** Day became night, or the other way round. */ 'dusk' | /** Water, earth, fire or air. */ 'bent' | /** Cards were exiled from wherever they were. */ 'vanished' | /** A creature was dealt damage outside combat. */ 'blow' | /** A coin was flipped. */ 'coined' | /** Becoming the monarch. */ 'crowned' | /** An opponent took something. */ 'robbed' | /** Cards went from the library into exile. */ 'depart' | /** Another card became part of it. */ 'mutates' | /** Somebody slipped in for an attacker. */ 'ninja' | /** Its first damage to a player made it better. */ 'renowned' | /** An ability that isn't for mana. */ 'used' | /** A planeswalker's ability. */ 'loyal' | /** One that can only be used once. */ 'exhausted' | /** Modes are chosen. */ 'dilemma' | /** A time counter comes off while it's in exile. */ 'ticked' | /** An opponent's doing made this player discard it. */ 'mugged' | /** Exiled instead of dying. */ 'banished' | /** The last chapter of a Saga. */ 'concluded' | /** An opponent's creature is tapped by this player. */ 'subdued' | 'fought' | /** Damage is dealt to this player. */ 'stung' | 'energized' | 'evolved' | 'connived' | 'dies' | 'attacks' | 'hits' | 'cast' | 'upkeep' | 'end' | 'combat' | 'main' | 'gain' | 'draw' | 'discard' | 'sacrifice' | 'loses' | 'wearerAttacks' | 'wearerHits' | 'wearerDies' | 'youAttack' | 'counted' | 'hurt' | 'created' | 'main2' | 'blocked' | 'blocks' | 'targeted' | 'struck' | 'interred' | 'unburied' | 'tapped' | 'countered' | 'exilePlay' | 'tempted' | 'left' | 'searches' | 'untapped' | 'maims' | 'meets' | 'crime' | 'scryed' | 'surveiled' | 'burnt' | 'cycled' | 'monstrous' | 'crews' | 'crewed' | 'proliferated' | 'unblocked' | 'milled' | 'withered' | 'flipped' | 'expended' | 'unlocked' | 'explored' | 'rolled' | 'delved' | 'kicked' | 'excess' | 'fallen' | 'turned' | /** Turned face up. */ 'unmasked';
export interface Trigger {
  /** Works from the command zone too. */ eminent?: boolean; /** It came in tapped. */ bent?: boolean; /** The spell cost more than this creature's power, or than either number. */ dear?: 'power' | 'either' | /** Less than its power. */ 'under';
  on: Event; self?: boolean; /** Works from the graveyard. */ grave?: boolean; /** Another object set this off. */ filter?: Filter; who?: 'you' | 'opp' | 'any'; /** One trigger however many did it at once. */ batch?: boolean; nth?: number; once?: boolean;
  /** "~ or another": the source counts as well as the filter. */ also?: boolean; min?: number;
  /** The only attacker, or one of at least this many. */ alone?: boolean; pack?: number; /** The creature on the other side of the block, and which side this one is on. */ foe?: Filter; side?: 'blocks' | 'blocked';
  /** Where the spell was cast from, or the creature came from. */ zone?: 'hand' | 'notHand' | 'graveyard' | 'exile' | /** Anywhere but the graveyard. */ 'away'; /** The spell targets a creature. */ aims?: 'any' | 'own'; /** The attack is on this player. */ toward?: boolean;
  /** It's about whatever this is attached to. */ host?: boolean; /** Or about the creature it's paired with. */ mate?: boolean; /** Something this dealt damage to this turn. */ victim?: boolean; /** Done to an opponent. */ foes?: boolean; /** By or to the enchanted player. */ prey?: boolean;
  cond?: Condition; effects: Effect[]; /** How many counters its backup is worth. */ backup?: number;
}
export interface Cost { /** For casting something face down. */ down?: boolean; /** A power-up. */ power?: boolean; /** A card that costs as much as the spell it stops. */ match?: boolean; /** All of its +1/+1 counters, or as many as it's got. */ shedX?: boolean; /** What's sacrificed is exiled instead. */ sacAway?: boolean; /** +1/+1 counters taken off whichever creatures have them. */ spread?: number; /** A -1/-1 counter on itself. */ wound?: boolean; /** Or that many taken off it. */ mend?: number; /** -1/-1 counters on a creature of one's own. */ blight?: number; /** Cards exiled from the graveyard with this much mana value between them. */ evidence?: number; /** Three cards from the graveyard, or a Food. */ forage?: boolean; /** It won't untap next time. */ exert?: boolean; /** The whole hand. */ empty?: boolean; /** Something else like this, exiled from the table or the graveyard. */ craft?: Filter; energy?: number; /** Mana from snow permanents. */ snow?: number; /** Creatures tapped with this much power between them. */ team?: number; /** It goes back to hand. */ home?: boolean; /** A counter off any creature. */ strip?: boolean; /** This card, from the hand. */ discardSelf?: boolean; exileHand?: boolean; /** Lands or other things returned to hand. */ lift?: { filter: Filter; n: number }; /** Untapped artifacts tapped for it. */ gear?: number; /** It goes away without being sacrificed. */ gone?: boolean; /** Only creatures like this can be tapped for it. */ crowdOf?: Filter; /** Only a card like this can be discarded. */ discardOf?: Filter; mill?: number; /** As many of these as it takes. */ sacX?: Filter; /** Counters of its own kind taken off. */ tally?: number; /** Untapped creatures tapped for it. */ crowd?: number; /** Cards exiled from the graveyard. */ grave?: { filter: Filter; n: number }; needs: number[]; mana: number; tap?: boolean; untap?: boolean; life?: number; sacSelf?: boolean; sac?: Filter; sacN?: number; discard?: number; exileSelf?: boolean; counters?: number; x?: number }
export interface Active { /** All of its mana has to be the chosen color. */ tinted?: boolean; /** What it's attached to does this. */ host?: boolean; /** The creature it's paired with does this. */ mate?: boolean; cost: Cost; /** Costs less for these. */ less?: Amount; effects: Effect[]; once?: boolean | number; /** Only at this moment. */ timing?: 'upkeep' | 'end'; /** Counters a spell. */ counter?: { filter: Filter; tax?: number }; /** Once for as long as it's there. */ ever?: boolean; /** A copy of a spell, cast rather than activated. */ spell?: string; cond?: Condition; /** Only its place matters: from the graveyard or the hand. */ from?: 'grave' | 'hand' | 'command' }
export interface Static {
  /** Only this many of these untap. */ untapCap?: { filter: Filter; n: number }; /** Equipping costs less. */ equipLess?: number; /** Or no more than this. */ equipAt?: number; /** Less to put on this. */ equipMe?: number; /** Crewing takes this much. */ crewAt?: number; /** What each creature attacking this player costs its controller. */ toll?: { n: Amount; walkers?: boolean; only?: boolean }; /** Nothing stronger can block it. */ outclass?: boolean; /** Opponents keep this many fewer cards, or this player does. */ shrink?: number; shrinkOwn?: number; /** Opponents can't cast these. */ gag?: Filter; /** Nor can this player. */ gagOwn?: Filter;
  /** Other cards can be played these ways. */ gives?: Lent[];
  /** Cards in the graveyard can help pay for these. */ helpDelve?: Filter;
  /** Cards like this in the hand can be cycled for this. */ cycles?: { filter: Filter; needs: number[]; mana: number }; /** Cards like this in the graveyard have these abilities, some of them for what the card itself costs. */ rises?: { filter: Filter; prog: Script; own?: boolean }; /** Lands add more for everybody. */ richAll?: boolean; /** Scrying is drawing. */ /** Any color of mana pays for these. */ anyPay?: Filter; /** Nonbasic lands, or all of them, make only this. */ moonlit?: number; moonAll?: boolean; /** Only creatures like this lend theirs. */ borrowOf?: string; /** Tap for this, but only for some things. */ tapOnly?: { colors: number; n: number; only: Filter }; /** Unspent mana is kept, as this color; only green of green. */ hoard?: { color: number; only?: boolean }; /** Takes these colors off what it costs. */ pips?: { filter: Filter; off: number[] }; /** Artifacts can help pay for these. */ helpGear?: Filter; /** Only the first of them each turn. */ helpFirst?: boolean; /** Only for spells from there. */ helpFrom?: 'exile'; /** As often as wanted. */ raiseAll?: boolean; /** Only for no more than there are counters on it. */ freeTally?: boolean; /** For everybody. */ freeAll?: boolean; /** So many more +1/+1 counters whenever it gets any. */ swell?: number; /** What this color's damage outside combat can't be less than: its own power. */ dmgFloor?: number; /** The activated abilities of others, as its own. */ borrows?: 'legends' | 'foelands' | 'cage' | 'top' | 'plus' | 'mine' | 'foes' | 'graves' | 'grave'; /** Creatures', unless it says otherwise. */ borrowKind?: 'artifact' | 'land'; /** These tap for this much at once. */ tapN?: { colors: number; n: number }; /** Its triggers, or those of what it's on, happen again: only that, or what's attached to it as well. */ echoed?: 'one' | 'both'; /** Triggers set off by these coming in, or leaving, happen again. */ againWhen?: { filter: Filter; left?: boolean };
  /** Castable from the hand for nothing, one each turn or any number. */ freeOf?: Filter; freeOnce?: boolean; /** Only the first spell of a player's own turn. */ freeFirst?: boolean; /** Castable from the graveyard, one each turn. */ raise?: Filter; /** What that takes besides mana. */ fee?: { life?: number; exile?: number; land?: boolean; /** It won't come back again. */ last?: boolean; /** Exiled for 2 life when it goes; lands can be played too. */ saint?: boolean; /** So can lands milled this turn. */ milled?: boolean; /** Only what costs no more than there are counters. */ tally?: boolean; /** Legendary and artifact lands too. */ old?: boolean }; /** It takes things given up as it's cast, for less mana. */ immuneMv?: number; /** Paid for in life. */ freeLife?: boolean; /** Once each turn. */ topOnce?: boolean; /** It costs a counter from a creature. */ topToll?: boolean | 'sacrifice'; /** It comes with a Food. */ topFood?: boolean; /** So much energy instead of mana. */ freeEnergy?: number; sacless?: 'dargo' | 'creature' | 'permanent'; /** Hands shrink by the kinds of cards in the graveyard. */ shrinkTypes?: boolean; /** Creatures like these have this type as well. */ sub?: { filter: Filter; kind: string; /** Cards everywhere. */ all?: boolean }; /** These can't block those, whoever has them. */ clumsy?: { who: Filter; whom: Filter }; /** Ward that changes. */ wardOf?: Amount; /** Can't be blocked by these, or by anything else. */ bar?: Filter; /** Can't block these. */ shun?: Filter; /** Takes some off any damage its controller would be dealt. */ shield?: { n: number; /** Only outside combat. */ calm?: boolean; /** Only from this kind. */ kind?: string; /** Only from creatures. */ creature?: boolean; colors?: number; foe?: boolean; artifact?: boolean }; /** Takes that damage itself. */ scapegoat?: boolean; only?: Filter[]; /** Spells like this can't be countered. */ sureOf?: Filter;
  /** For what it's attached to. */ host?: boolean; /** For it and the creature it's paired with. */ mate?: boolean; /** Only for the player it's on. */ prey?: boolean; /** Costs opponents this much more to target. */ ward?: number; /** Has to attack somebody else. */ goads?: boolean;
  filter?: Filter; self?: boolean; p?: Amount; t?: Amount; keys?: string[]; cond?: Condition; /** Abilities these have as well. */ grants?: Script;
  /** Power and toughness are this, rather than changed by it. */ base?: Amount; baseT?: Amount;
  cheaper?: { filter: Filter; n: Amount; /** Only from somewhere other than the hand. */ from?: 'grave' | 'exile' | 'away' }; selfCheaper?: Amount;
  /** Costs more, for opponents or for everyone. */ dearer?: { filter: Filter; n: number; all: boolean; /** Only when it isn't their turn. */ away?: boolean };
  /** Damage from this side is changed. */ dmg?: { /** Only from what this is attached to. */ host?: boolean; times?: number; plus?: number; combat?: boolean; colors?: number; creature?: boolean; any?: boolean; perm?: boolean; /** Half of what's coming at this side is prevented. */ half?: boolean; /** Only its own. */ me?: boolean; /** Only this one's. */ by?: Piece; /** And as much as its power, or its counters. */ plusOf?: 'power' | 'tally'; /** Only from these. */ of?: Filter; /** Only to the player it's on. */ prey?: boolean };
  /** Triggers of these happen again. */ againOf?: Filter; /** These can tap for this. */ tapFor?: number; /** Lands of this basic type give more of this color. */ rich?: { type: number; color: number };
  /** Tokens come with these. */ extraTokens?: { token?: Piece; each: boolean; /** Only with these. */ of?: string };
  /** At most this many creatures can attack this player, or anybody, or block at all. */ attackCap?: number; capAll?: boolean; blockCap?: number;
  /** Opponents' permanents that enter tapped. */ arrive?: Filter; /** Everybody's, not only opponents'. */ arriveAll?: boolean; /** Spells castable from the top of the library. */ topCast?: Filter;
  /** Works from the command zone too, and only for other cards. */ eminent?: boolean; /** Colored pips of permanent spells that 2 life can pay for. */ defile?: number; /** Every such pip, on every spell. */ allPips?: boolean; /** Creatures like this enter with this many more +1/+1 counters. */ grow?: { filter: Filter; n: Amount }; /** Untapped artifacts can tap for this color. */ smith?: number; /** Only those that aren't tokens. */ smithReal?: boolean; /** Abilities of these cost less. */ abate?: { filter: Filter; n: number; /** Only power-ups, and only other creatures'. */ power?: boolean }; /** Protection from these colors, or from these kinds of things. */ shelter?: number; bans?: string[]; /** These can't attack this player. */ keepOff?: Filter; /** Spells creatures can help pay for. */ helpOf?: Filter; rule?: 'enforced' | 'blanket' | 'scrivener' | 'storage' | 'chains' | 'weirding' | 'dragonBoast' | 'enterprise' | 'academy' | 'resistance' | 'gauntlet' | 'swans' | 'purity' | 'battletide' | 'dampingMatrix' | 'sunglasses' | 'wellLaid' | 'kaldra' | 'publicEnemy' | 'catalyst' | 'evenScore' | 'evening' | 'openBook' | 'eonHub' | 'sanction' | 'crumbling' | 'earnest' | 'swath' | 'sylex' | 'thunderblust' | 'miasma' | 'progenitus' | 'coil' | 'field7' | 'hushed' | 'limb' | 'forsaken' | 'hoard' | 'jester' | 'dynastic' | 'embalm' | 'suppress' | 'dovescape' | 'dreamHalls' | 'unravel' | 'floor7' | 'cosmos' | 'leafcaller' | 'nevermore' | 'thaumaturge' | 'kraken' | 'frenzy' | 'exquisite' | 'soulscar' | 'dakkon' | 'proctor' | 'silenced9' | 'evidenceWard' | 'persecutor' | 'skyguard' | 'arachne' | 'zabaz' | 'nexos' | 'tazri' | 'steward' | 'ninjaTeen' | 'elfMana' | 'titheTax' | 'again unmasked' | 'tamerWard' | 'architect' | 'sureFlash' | 'powerArt' | 'kasmina' | 'blockTax' | 'tokenMana' | 'strongBack' | 'furnace' | 'witherAll' | 'averna' | 'hinata' | 'gwyn' | 'splendor' | 'skywatch' | 'exhaustedCurse' | 'karolus' | 'chaos' | 'cultWard' | 'agatha' | 'tallyPlus' | 'gatesUp' | 'unlockLess' | 'censorSpell' | 'castigated' | 'preyDouble' | 'purified' | 'wardBones' | 'wardLands' | 'discoverTwice' | 'devout' | 'painted' | 'fitPow3' | 'fitTough4' | 'fitLegend' | 'immerwolf' | 'cheapCycle' | 'keepHand' | 'sharks' | 'octopuses' | 'ubaMask' | 'truceAll' | 'jinnie' | 'censor' | 'noSearch' | 'noSearchAll' | 'agent' | 'voidOwn' | 'lavinia' | 'twinCopy' | 'hunger' | 'plenty' | 'freeEquip' | 'trini' | 'foreseen' | 'worship' | 'graveLock' | 'sunMana' | 'richTreasure' | 'smallOnly' | 'standfast' | 'counterToll' | 'spareTreasure' | 'mySpell' | 'buttsAll' | 'truce' | 'priest' | 'ensnare' | 'oneDrawAll' | 'alms' | 'suffer' | 'luckyDie' | 'eruth' | 'steadfast' | 'implacable' | 'again hits' | 'again draw' | 'barbs' | 'lichDraw' | 'orb' | 'skinner' | 'stunt' | 'twiceLoyal' | 'buttsBig' | 'fist' | 'noLands' | 'noBodies' | 'hushed' | 'twins' | 'spared' | 'stasis' | 'noLoyalty' | 'seen' | 'tokensAll' | 'countersAll' | 'prism' | 'dorkMana' | 'flare' | 'bitter' | 'guard' | 'oneOther' | 'voidAll' | 'voidOpp' | 'stillAll' | 'visit' | 'noEven' | 'luck' | 'muteAll' | 'inert' | 'inertAll' | 'drawTwice' | 'noExtra' | 'sorcerous' | 'moon' | 'deathless' | 'pilfer' | 'sureHit' | 'tally2' | 'landEach' | 'freeHand' | 'oneDraw' | 'bleed2' | 'quickTap' | 'emptyWin' | 'landsUp' | 'flashAll' | 'smallHand' | 'swings' | 'graveOfEach' | 'graveForLand' | 'mill4' | 'extraVote' | 'thriceMana' | 'again casts' | 'mute' | 'mill2' | 'again lands' | 'counters2' | 'twiceMana' | 'wasteMana' | 'oneSpell' | 'oneNoncreature' | 'handOnly' | 'stillBodies' | 'banish' | 'safeAttack' | 'sureEvery' | 'handAll' | 'again enters' | 'again dies' | 'again attacks' | 'carth' | 'gamma' | 'rooms' | 'twoHeads' | 'contract' | 'surveilMore' | 'artisan' | 'graveShut' | 'tomik' | 'parnesse' | 'basicPlus' | 'landwatch' | 'valeyard' | 'errant' | 'avacyn7' | 'landPlus' | 'landPlusIf' | 'riddler' | 'ascended' | 'locket' | 'deified' | 'mythic' | 'talentGuard' | 'lurker' | 'arbiterTax' | 'noExtraAll' | 'jaceToll' | 'toughCrew' | 'graced' | 'gray' | 'masamune' | 'erdwal' | 'ashaya' | 'toph' | 'nabber' | 'interrupter' | 'cage' | 'leng' | 'shrugYou' | 'oneWalker' | 'firstGadget' | 'sphere' | 'prelate' | 'valorBan' | 'mccoy' | 'guardian' | 'tam' | 'bleedMe' | 'masako' | 'twicePower' | 'cycleFree' | 'chargeTwice' | 'stillLands' | 'valkmira' | 'wasteLand' | 'manaBurn' | 'tyvar' | 'willow' | 'mila' | 'nineLives' | 'barbsNon' | 'energyTwice' | 'energyPlus' | 'ascension' | 'aboleth' | 'basicThrice' | 'again hurt' | 'iroh' | 'djeru' | 'blighted' | 'zeroLife' | 'lichGain' | 'lichMirror' | 'onePoison' | 'drySwamp' | 'flitwing' | 'hooded' | 'unlife' | 'rainbow' | 'stillOpp' | 'nowhere' | 'seas' | 'jailer' | 'frozenFast' | 'solemn' | 'artful' | 'artfulAll' | 'charmedAll' | 'mirrormind' | 'arbiter' | 'visitor' | 'plotLess' | 'topSnow' | 'melira' | 'archive' | 'kadena' | 'again gain' | 'multiplied' | 'glass' | 'esix' | 'pramikon' | 'rebbec' | 'zagras' | 'graveSeal' | 'brightAll' | 'dryFeet' | 'choosy' | 'lifeSupport' | 'bestOf3' | 'umbral' | 'phial' | 'phialLife' | 'tombs' | 'taxLife' | 'mighty' | 'scryMore' | 'noDraws' | 'bottomDraw' | 'tokens3' | 'landMana' | 'rockMana' | 'graveLands' | 'topLands' | 'sureBodies' | 'sureAll' | 'butts' | 'proliferate2' | 'hexproof' | 'noDraw' | 'lifePlus' | 'hand' | 'land' | 'noGain' | 'noGainAll' | 'life2' | 'tokens2' | 'counters1';
}
/** Something extra that can be paid for as a spell is cast. */
export interface Addition { cost: Cost; /** It can't be cast without one of these. */ must?: boolean; /** "If it was kicked." */ kick?: boolean; /** Again and again. */ many?: boolean; /** Another mode, every mode, or just these effects. */ modes?: 'more' | 'all'; effects?: Effect[]; /** A copy of the spell. */ copy?: boolean; /** Back to the hand afterwards. */ buy?: boolean }
export interface Script {
  /** The line that works for as long as it stays tapped, as printed. */ held?: string;
  /** Discarding it can return a creature card to the hand. */ tossed?: boolean;
  /** Other ways to play it. */ ways?: Way[];
  /** What its mana does for a spell it pays for. */ riders?: { filter: Filter; then: Effect[] }[]; /** Free while this is so. */ freeIf?: Condition; /** Something given up as it's cast makes it cheaper. */ trade?: { k: 'BARGAIN' | 'COUNTERS' | 'ARTIFACT'; n: number }; /** What it counters as it's turned face up. */ unveil?: { filter: Filter; tax?: number; then: Effect[] }; /** It changes the target of a spell. */ swerve?: boolean; /** Copies it makes aren't legendary. */ plainCopies?: boolean; /** What a spell that changes targets does after. */ after2?: Effect[]; /** X is no more than the number of players. */ capX?: boolean; /** What a counterspell costs besides mana: one of these. */ toll?: Cost[]; /** Whatever it hurts is exiled instead of dying. */ sears?: boolean; /** The first time, it comes back every turn. */ paradigm?: boolean; /** Kept while a card is being read. */ lends?: string;
  /** Mana can't be spent on it. */ noMana?: boolean; /** It can't be cast from anywhere but the graveyard. */ graveOnly?: boolean; /** Poison counters whoever targets it has to take. */ wardPoison?: number;
  /** Castable from the graveyard, always or while this is so. */ recast?: true | Condition; /** Cards to discard for that. */ recastToss?: number; /** Shield counters it comes in with. */ shields?: number; /** Exiled instead of dying. */ fleeting?: boolean; /** Cards from the graveyard it costs as well. */ extraGrave?: { filter: Filter; n: number }; /** The only time it can be cast. */ castWhen?: 'attacked' | Condition;
  yields?: Yield[]; extras?: Addition[]; /** It does nothing without at least one of those, or exactly one. */ spree?: 'some' | 'one';
  /** A god: a creature only with this much devotion. */ sleeps?: { colors: number; min: number; cond?: undefined } | { /** Or only while this is so. */ cond: Condition }; /** "Start your engines!" */ water?: boolean; racer?: boolean; crew?: number; day?: 'day' | 'night'; /** Goes on an opponent's creature. */ curse?: boolean; curseTap?: boolean; /** It takes the creature. */ annex?: boolean; /** What it can go on. */ onto?: Filter; /** It goes on an opponent, not on anything they have. */ prey?: boolean;
  /** What it can enter as a copy of. */ clone?: Filter; /** What's different about the copy. */ twist?: { keys?: string[]; plus?: number; plain?: boolean; subs?: string[]; artifact?: boolean; prog?: Script; /** Worth no more than was paid. */ within?: boolean; /** From a graveyard. */ grave?: boolean; /** It keeps the rest of what it says itself. */ mine?: boolean; /** Its own name, so the legend rule leaves it alone. */ named?: boolean; /** And the ability that made it one. */ keep?: boolean; size?: [number, number]; plusX?: boolean; /** An artifact, and nothing else. */ statue?: boolean }; /** Named sides, one of them chosen as it enters. */ paths?: { name: string; prog: Script }[]; /** Instead of staying in the graveyard: itself, or everything there, goes back to the library. */ bury?: 'self' | 'all'; wardDiscard?: number; wardSac?: number;
  triggers: Trigger[]; actives: Active[]; statics: Static[]; spell: Effect[]; loyalty: { cost: number | 'x'; effects: Effect[] }[]; keywords: string[];
  /** An Aura that works as an ordinary enchantment. */ loose?: boolean; /** A typical size, for one that depends on something the reader can't measure. */ size?: { p: number; t: number }; /** Where the spell goes instead of the graveyard. */ after?: 'exile' | 'library'; storm?: boolean; /** Mana that keeps it from being destroyed. */ regen?: Cost; /** Counters it enters with only sometimes. */ countersIf?: { n: number; cond: Condition }; /** Colors that cost a life. */ pain?: number; /** Its spell can be copied once. */ prepared?: boolean; /** Scry this much at the first upkeep, from the opening hand. */ foresee?: number; /** The game can begin with it on the battlefield. */ early?: boolean; /** What it does at the first upkeep, out of the opening hand. */ overture?: Effect[]; sure?: boolean; tapped?: boolean | Condition | 'pay' | 'late'; payLife?: number; ward?: number; wardLife?: number; counters?: Amount; flashback?: { needs: number[]; mana: number }; x: number;
  /** What countering costs a spree spell. */ spreeMore?: { needs: number[]; mana: number };
  /** Named counters it enters with. */ tally?: Amount;
  /** Mana from its own tap ability that only pays for some spells. */ only?: { colors: number; amount: number; filter: Filter };
  /** Mana from its own tap ability. */ mana?: { colors: number; amount: number; chosen?: boolean };
  /** Pay this much and tap for a mana of any color. */ filter?: number;
  /** Comes back as an enchantment and nothing else. */ endures?: boolean | 'artifact'; /** Can be sacrificed for mana. */ burst?: { colors: number; amount: number };
  /** What an Aura makes of the creature. */ become?: { /** Its own size, if there's none given. */ p?: number; t?: number; type: string; text: string; prog?: Script };
  /** What an Aura does for a land: the mana it adds, and whether it can make any color. -1 is the color chosen. */ plot?: { filter: Filter; mana: number[]; wide?: boolean };
  /** Colors and kinds of things that can't target it. */ hexColors?: number; hexTypes?: string[];
  /** Kept while a card is being read. */ tribute?: number; haunt?: boolean; dirge?: Effect[]; again?: Cost;
  /** A Class's next level. */ next?: { cost: Cost; prog: Script; gain: Effect[]; /** The other half of a Room. */ door?: string };
  choose?: 'type' | 'color'; chapters?: Effect[][]; aura?: boolean; immune?: number; /** Creature types it has protection from. */ immuneTo?: string[]; help?: 'delve' | 'convoke' | 'improvise';
  /** X is as much of this as its player cares to give up. */ xBy?: 'life' | 'discard' | 'grave'; /** Only while it's being read. */ soft?: Condition; persist?: 'plus' | 'minus'; counter?: { filter: Filter; /** -1 is X: whatever's left. */ tax?: number; /** Worked out as it's asked for. */ taxOf?: Amount; /** Nothing helps while this is so. */ sure?: Condition; or?: boolean; /** What else happens when it's used to counter. */ also?: Effect[]; /** Where the countered spell goes instead of the graveyard. */ to?: 'exile' | 'hand' | 'library' }; /** A creature that counters a spell as it comes in. */ snare?: { filter: Filter; tax?: number; then: Effect[] }; extraSac?: Filter; extraDiscard?: number; wear?: { p: number; t: number; keys: string[]; equip: number; needs?: number[]; immune?: number };
  /** Additional costs to choose between, while the card is being read. */ forks?: Cost[]; unread: string[];
}

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
export const num = (s: string) => (/^\d+$/.test(s) ? +s : s === 'thirty' ? 30 : s === 'a' || s === 'an' ? 1 : WORDS.indexOf(s));
/** Counters that already mean something of their own. */
export const NOTALLY = new RegExp(`^(?:loyalty|lore|stun|shield|time|age|poison|energy|experience|level|rad|fade|finality|slumber|dream|bounty|vow|fuse|${['flying','reach','vigilance','trample','haste','lifelink','deathtouch','first','double','menace','indestructible','hexproof','decayed'].join('|')})$`);
export const N = '(a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|\\d+|X|that many|that much)';
export const COLOR = ['white', 'blue', 'black', 'red', 'green'];
export const KEYWORDS = ['flying', 'reach', 'vigilance', 'trample', 'haste', 'lifelink', 'deathtouch', 'first strike', 'double strike', 'menace', 'defender', 'indestructible', 'hexproof', 'shroud', 'infect', 'wither', 'fear', 'shadow', 'changeling', 'islandwalk', 'swampwalk', 'forestwalk', 'mountainwalk', 'plainswalk', 'banding'];
const KEYSET = new Set([...KEYWORDS, 'prot players', 'big butts', 'extra block', 'many blocks', 'must attack', 'horsemanship', 'lure', 'stuck', 'sky guard', 'needs company', 'attacks alone', 'undying', 'persist', 'decayed', 'skulk', 'intimidate', 'toxic 1', 'toxic 2', 'toxic 3']);
/** Lines that change nothing here: deck building, and choices this pilot makes the same way regardless. */
const NOTHING = /^(?:~ can be your commander\.|Partner(?:[ —–-].*)?|Choose a Background|Doctor's companion|Friends forever|Devoid|If ~ was bargained, it enters with .+|~ can block (?:an additional creature each combat|any number of creatures)\.|A deck can have any number of cards named .*|You may look at the top card of your library any time\.|You may cast (?:.+ )?spells as though they had flash\.|~ can't be regenerated\.|Play with the top card of your library revealed\.|(?:If .+?, )?[Yy]ou may .+ rather than pay ~'s mana cost(?: if .+)?\.|~ is the chosen type in addition to its other types\.|Dredge \d+|Companion .*|Umbra armor|As ~ enters, choose a number between 1 and 10\.|Creatures you control can boast twice during each of your turns rather than once\.)$/;

const TYPES = ['creature', 'artifact', 'enchantment', 'planeswalker', 'land', 'permanent', 'card', 'instant', 'sorcery', 'spell', 'battle'];
const PLURAL = new Map(Object.entries({ Aurochs: 'Aurochs', Elves: 'Elf', Wolves: 'Wolf', Werewolves: 'Werewolf', Dwarves: 'Dwarf', Mice: 'Mouse', Allies: 'Ally', Mercenaries: 'Mercenary', Oxen: 'Ox', Fungi: 'Fungus', Sorceries: 'Sorcery', Harpies: 'Harpy', Faeries: 'Faerie', Zombies: 'Zombie', Eldrazi: 'Eldrazi', Merfolk: 'Merfolk', Cyclopes: 'Cyclops', Phoenixes: 'Phoenix', Octopuses: 'Octopus', Homunculi: 'Homunculus', Pegasi: 'Pegasus' }));
const single = (w: string) => /(?:x|ch|sh)es$/.test(w) ? w.slice(0, -2) : PLURAL.get(w) ?? (/(?:ss|us|^Plains)$/.test(w) ? w : w.replace(/s$/, ''));

/** "nontoken creature you control with power 3 or less", in any of the ways cards say such things. */
const OUTLAWS = ['Assassin', 'Mercenary', 'Pirate', 'Rogue', 'Warlock'];
export function filterOf(text: string): Filter | undefined {
  let s = ` ${text.trim().replace(/ and\/or /g, ' or ')} `;
  const f: Filter = { types: [] };
  const cut = (re: RegExp, then: (m: RegExpExecArray) => void) => { const m = re.exec(s); if (m) { s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length); then(m); } };
  cut(/ (?:with |that has |that have )(?:a |one or more )?\+1\/\+1 counters? on (?:it|them) /, () => { f.countered = true; });
  cut(/ with mana value less than or equal to (the number of .+?|the amount of .+?|~'s power)(?= from | $)/, (m) => { const most = amountOf(m[1]); if (most !== undefined && typeof most === 'object') f.maxX = most; else s += ' that '; });
  cut(/ (\d+)\/(\d+) (?=creatures? )/, (m) => { f.size = [+m[1], +m[2]]; }); cut(/ that (?:dealt damage to you this turn|has dealt damage to you this turn) /, () => { f.stinger = true; });
  cut(/ that (?:isn't|aren't) (?:an? )?([A-Z][a-z]+(?:, [A-Z][a-z]+)*,? or [A-Z][a-z]+) /, (m) => { f.not = [...(f.not ?? []), ...m[1].split(/,? or |, /)]; });
  cut(/ with (?:a |one or more )?counters? on (?:it|them) /, () => { f.countered = true; });
  cut(/ with \{X\} in its mana cost /, () => { f.xful = true; }); cut(/ with decayed /, () => { f.has = 'decayed'; });
  cut(/ with power (\d+) or (less|greater) /, (m) => { if (m[2] === 'less') f.maxPow = +m[1]; else f.minPow = +m[1]; });
  cut(/ with toughness (\d+) or less /, (m) => { f.maxTough = +m[1]; });
  cut(/ with toughness (\d+) or greater /, (m) => { f.minTough = +m[1]; });
  cut(/ with (?:mana value|converted mana cost) (\d+) or (less|greater) /, (m) => { if (m[2] === 'less') f.maxMv = +m[1]; else f.minMv = +m[1]; });
  cut(/ with mana value (\d+), \d+, or (\d+) /, (m) => { f.minMv = +m[1]; f.maxMv = +m[2]; }); cut(/ with toughness greater than its power /, () => { f.stout = true; }); cut(/ that's an? ([A-Z][a-z]+(?:, [A-Z][a-z]+)*,? or [A-Z][a-z]+) /, (m) => { f.subs = m[1].split(/,? or |, /); }); cut(/ with mana value less than or equal to that creature's power /, () => { f.maxX = { of: 'thatPower', times: 1 }; });
  cut(/ that (?:was|were) put there from (the battlefield|anywhere|their library|your library) this turn /, (m) => { f.late = m[1] === 'the battlefield' ? 'play' : m[1] === 'anywhere' ? 'any' : 'library'; }); cut(/ that was milled this turn /, () => { f.late = 'library'; }); cut(/ with power (\d+), \d+, or (\d+) /, (m) => { f.minPow = +m[1]; f.maxPow = +m[2]; }); cut(/ that's an? ([A-Z][a-z]+) or an? ([A-Z][a-z]+) /, (m) => { f.subs = [m[1], m[2]]; }); cut(/ with no counters on it /, () => { f.spotless = true; });
  cut(/ with mana value (\d+) exactly /, (m) => { f.maxMv = f.minMv = +m[1]; });
  cut(/ with mana value (?:equal to )?X (?!or )/, () => { f.maxX = true; f.exact = true; });
  cut(/ with (?:mana value|converted mana cost) X or less /, () => { f.maxX = true; });
  cut(/ (with|without) (flying|defender|trample|deathtouch|lifelink|haste|first strike|double strike|menace|vigilance|reach|islandwalk|infect|shadow|fear|toxic|changeling|horsemanship|banding|flanking|intimidate|indestructible) /, (m) => { if (m[1] === 'with') f.has = m[2]; else f.lacks = m[2]; });
  cut(/ (?:you control|under your control|you own) /, () => { f.who = 'you'; });
  cut(/ (?:an opponent controls|your opponents control|you don't control|you don’t control|opponents control|defending player controls|that player controls|target opponent controls|under an opponent's control|an opponent owns) /, () => { f.who = 'opp'; });
  if ((!f.who && /^ (?:enchanted|equipped) (?:creature|permanent|artifact|land) $/.test(s)) || /(?:enchanted|equipped) (?:creature|permanent)s? or /.test(s)) return;
  cut(/ (?:that's|that are|that is|who are) (enchanted or equipped|equipped or enchanted|equipped|enchanted)(?= )/, (m) => { f.dressed = m[1].includes(' or ') ? 'any' : m[1] === 'equipped' ? 'gear' : 'aura'; });
  cut(/ (enchanted or equipped|equipped|enchanted)(?= (?:[A-Z][a-z]+|creatures?) )/, (m) => { f.dressed = m[1].includes(' or ') ? 'any' : m[1] === 'equipped' ? 'gear' : 'aura'; });
  cut(/ (?:that|which) entered (?:the battlefield )?this turn /, () => { f.fresh = true; }); cut(/ with total power and toughness (\d+) or less /, (m) => { f.maxSum = +m[1]; }); cut(/ with power or toughness (\d+) or (less|greater) /, (m) => { if (m[2] === 'less') f.eitherMax = +m[1]; else f.eitherMin = +m[1]; }); cut(/ goaded /, () => { f.goaded = true; }); cut(/ (not )?named «([^»]+)» /, (m) => { if (m[1]) f.unnamed = m[2]; else f.named = m[2]; }); cut(/ with (?:a|one or more) -1\/-1 counters? on (?:it|them) /, () => { f.withered = true; }); cut(/ that (?:was|were) dealt damage this turn /, () => { f.hurt = true; }); cut(/ noncommander /, () => { f.nocmd = true; });
  cut(/ attacking or blocking /, () => { f.fighting = true; });
  cut(/ that's one or more colors /, () => { f.colors = 31; });
  cut(/ with (?:the )?greatest (power|toughness|mana value)(?: among creatures(?: you control| on the battlefield| they control| your opponents control)?)? /, (m) => { f.apex = m[1] === 'power' ? 'p' : m[1] === 'toughness' ? 't' : 'mv'; });
  cut(/ with (power|toughness) X or less /, (m) => { if (m[1] === 'power') f.maxXp = true; else f.maxXt = true; });
  cut(/ that's (white|blue|black|red|green) or (white|blue|black|red|green) /, (m) => { f.colors = (1 << COLOR.indexOf(m[1])) | (1 << COLOR.indexOf(m[2])); });
  cut(/ dealt damage this turn /, () => { f.hurt = true; });
  cut(/ with a mana ability /, () => { f.rocky = true; });
  cut(/ without an Aura /, () => { f.unworn = true; }); cut(/ with mana value equal to the number of [a-z]+ counters on ~ /, () => { f.maxX = { of: 'tally', times: 1 }; f.exact = true; });
  cut(/ of the chosen color /, () => { f.tint = true; }); cut(/ (?:that has|that have|with) an Adventure /, () => { f.tale = true; });
  cut(/ of the chosen type /, () => { f.chosen = true; });
  cut(/ nonhistoric /, () => { f.not = [...(f.not ?? []), 'historic']; });
  cut(/ historic /, () => { f.historic = true; f.types = []; });
  s = s.trim().replace(/^(?:the|each|all|any|every) /, '');
  if (/ (?:with|that|who|from|named|among|if|on|and\/or|for|whose|enchanted|equipped|attached|chosen) ?/.test(` ${s} `)) return;
  const words = s.replace(/,/g, ' ').split(/\s+/).filter((w) => w && !['or', 'and', 'a', 'an', 'target', 'card', 'cards', 'spell', 'spells'].includes(w)), said = s.split(/\W+/);
  const named = words.length ? words : said.some((w) => /^(card|spell)s?$/.test(w)) ? ['card'] : [];
  if (!named.length) { if ((f.historic || f.chosen) && !s) { f.types = ['card']; return f; } return; }
  const joined = /^(?:nontoken |token |legendary |other |another )*artifact creatures?$/i.test(s) || /^enchantment creatures?$/i.test(s);
  for (const w of named) {
    const low = w.toLowerCase(), one = low === 'sorceries' ? 'sorcery' : low.replace(/s$/, ''), non = /^non-?(.+)$/.exec(low)?.[1];
    if (low === 'other' || low === 'another') f.other = true;
    else if (low === 'nontoken') f.token = false;
    else if (one === 'token') f.token = true;
    else if (low === 'legendary') f.legendary = true;
    else if (low === 'nonlegendary') f.legendary = false;
    else if (low === 'basic') f.basic = true;
    else if (low === 'nonbasic') f.basic = false;
    else if (low === 'attacking') f.attacking = true;
    else if (low === 'blocking') f.blocking = true;
    else if (low === 'modified') f.modified = true;
    else if (one === 'outlaw') (f.subs ??= []).push(...OUTLAWS); else if (non === 'outlaw') (f.not ??= []).push(...OUTLAWS);
    else if (low === 'snow') { if (/\bsnow (?:and|or)\b/.test(s)) return; f.snow = true; }
    else if (low === 'multicolored') f.multi = true;
    else if (low === 'monocolored') f.multi = false;
    else if (one === 'commander') f.cmd = true;
    else if (low === 'tapped') f.tapped = true;
    else if (low === 'untapped') f.tapped = false;
    else if (low === 'colorless') f.colorless = true;
    else if (COLOR.includes(low)) f.colors = (f.colors ?? 0) | (1 << COLOR.indexOf(low));
    else if (non && COLOR.includes(non)) f.notColors = (f.notColors ?? 0) | (1 << COLOR.indexOf(non));
    else if (non && TYPES.includes(non)) (f.not ??= []).push(non);
    else if (non && /^non-[A-Z]/.test(w)) (f.not ??= []).push(single(w.slice(4)));
    else if (TYPES.includes(one)) f.types.push(one);
    else if (/^[A-Z][a-z']+(?:-[A-Z]?[a-z']+)*$/.test(w) && !/^(?:When|Whenever|If|Then|You|Each|Target|Choose|Until|Its?|That|Those|They)$/.test(w)) (f.subs ??= []).push(single(w));
    else return;
  }
  if (joined) { f.all = f.types; f.types = ['creature']; }
  // "Creature or Vehicle" is either one, not a creature that's also a Vehicle.
  if (f.subs?.length === 1 && f.types.length === 1 && f.types[0] !== 'card' && /\b(?:[Cc]reatures?|[Aa]rtifacts?|[Ll]ands?|[Ee]nchantments?|[Pp]ermanents?)(?: cards?| spells?)? (?:or|and) (?:an? |another |other )?[A-Z]|\b[A-Z][a-z]+s? (?:or|and) (?:an? |another |other )?(?:creature|artifact|land|enchantment)s?\b/.test(s)) { f.either = f.subs[0]; delete f.subs; }
  // "Goblin creatures" are creatures that are Goblins, not creatures or Goblins.
  if (f.subs && f.types.length && f.types.every((t) => t === 'creature' || t === 'permanent' || t === 'land' || t === 'artifact')) { /* both have to hold */ } else if (f.subs && f.types.length) return;
  if (!f.types.length) f.types = f.not?.length && !f.subs ? ['card'] : f.token && !f.subs ? ['permanent'] : f.subs ? ['permanent'] : f.historic || f.chosen || f.cmd || f.legendary !== undefined || f.basic !== undefined || f.colors || f.colorless || f.multi !== undefined || f.not || said.some((w) => /^(card|spell)s?$/.test(w)) ? ['card'] : [];
  return f.types.length ? f : undefined;
}

export function amountOf(text: string): Amount | undefined {
  let s = text.trim().replace(/\.$/, ''), times = 1; if (/^(?:the number of )?card types among cards in your graveyard$/.test(s)) return { of: 'sorts', who: 'you', times: 1 };
  const twice = /^twice /.exec(s); if (twice) { times = 2; s = s.slice(6); }
  let m;
  if ((m = /^(the number of .+?) plus (the number of .+)$/.exec(s))) { const a = amountOf(m[1]), b = amountOf(m[2]); return a !== undefined && b !== undefined ? { of: 'pairOf', a, b, times } : undefined; }
  if ((m = /^(\w+) plus (.+)$/.exec(s)) && num(m[1]) > 0) { const a = amountOf(m[2]); return a !== undefined && typeof a !== 'number' ? { ...a, plus: num(m[1]) } : undefined; }
  if ((m = /^half (.+?),? rounded (up|down)$/.exec(s))) { const a = amountOf(m[1]); return a !== undefined && typeof a !== 'number' ? { ...a, half: m[2] as 'up' } : undefined; }
  if (/^(?:~'s power|its power|this creature's power)$/.test(s)) return { of: s.startsWith('its') ? 'thatPower' : 'selfPower', times };
  if (/^(?:that (?:creature|permanent|card|spell)'s power)$/.test(s)) return { of: 'thatPower', times };
  if (/^(?:the number of )?basic land types? among lands you control$/.test(s)) return { of: 'domain', times };
  if (/^(?:its toughness|that creature's toughness)$/.test(s)) return { of: 'thatTough', times };
  if ((m = /^the sacrificed creature's (power|toughness|mana value)$/.exec(s))) return { of: m[1] === 'power' ? 'gonePower' : m[1] === 'toughness' ? 'goneTough' : 'goneMv', times };
  if (/^(?:its mana value|that (?:creature|permanent|card|spell)'s mana value)$/.test(s)) return { of: 'thatMv', times };
  if (/^(?:the number of )?creatures? that died this turn$/.test(s)) return { of: 'died', times };
  if (/^the amount of life you gained this turn$/.test(s)) return { of: 'gainedLife', times };
  if (/^the (?:greatest|highest) power among creatures you control$/.test(s)) return { of: 'greatest', times };
  if ((m = /^the greatest (mana value|toughness) among (.+)$/.exec(s))) { const f = filterOf(m[2]); return f && f.who === 'you' ? { of: 'top', stat: m[1] === 'toughness' ? 't' : 'mv', filter: f, times } : undefined; }
  if ((m = /^(?:the number of )?([a-z]+) counters? on (?:~|it)$/.exec(s)) && !NOTALLY.test(m[1])) return { of: 'tally', times };
  if (/^(?:cards? discarded|(?:creatures?|permanents?|lands?) destroyed) this way$/.test(s)) return { of: 'that', times };
  if (/^(?:the number of )?times? (?:~|it) was kicked$/.test(s)) return { of: 'kicks', times };
  if (s === 'your speed') return { of: 'speed', times };
  if (s === "~'s toughness") return { of: 'selfTough', times };
  if (/^(?:the number of )?experience counters? you have$/.test(s)) return { of: 'xp', times };
  if (/^1 life your opponents have lost this turn$/.test(s)) return { of: 'oppLost', times };
  if (/^your life total$/.test(s)) return { of: 'life', times };
  if (/^(?:the number of )?(?:cards? in your hand)$/.test(s)) return { of: 'hand', times };
  if (/^(?:the number of )?(?:opponents? you have|opponents?)$/.test(s)) return { of: 'opponents', times };
  if (/^(?:the number of )?\+1\/\+1 counters? on (?:~|it)$/.test(s)) return { of: 'selfCounters', times };
  if (/^(?:the amount of life (?:you gained|lost this way|you lost)|that much|that many|the damage dealt|the (?:total )?life lost this way)$/.test(s)) return { of: 'that', times };
  if (/^(?:the number of )?(?:attacking creatures?|creatures? attacking)$/.test(s)) return { of: 'attackers', times };
  if ((m = /^your devotion to (white|blue|black|red|green)$/.exec(s))) return { of: 'devotion', colors: 1 << COLOR.indexOf(m[1]), times };
  if ((m = /^(?:the number of )?(.+?)s? in your graveyard$/.exec(s))) { const f = filterOf(m[1].replace(/ cards?$/, '') === m[1] ? m[1] : /^cards?$/.test(m[1]) ? 'card' : m[1]); return f && { of: 'grave', filter: f, times }; }
  if ((m = /^(?:the number of )?(.+ you control|creatures? on the battlefield|.+ your opponents control)$/.exec(s)) && !/^the (?:total|combined) /.test(s)) { const f = filterOf(m[1].replace(' on the battlefield', '')); if (f) return { of: 'count', filter: f, times }; }
  return amounts3(s, times) ?? amounts4(s, times) ?? amounts5(s, times) ?? amounts6(s, times) ?? amounts7(s, times) ?? amounts8(s, times);
}
export const quantity = (s: string): Amount | undefined => (s === 'X' ? { of: 'x', times: 1 } : s === 'that many' || s === 'that much' ? { of: 'that', times: 1 } : s === 'twice X' || s === 'three times X' ? { of: 'x', times: s[1] === 'w' ? 2 : 3 } : num(s) >= 0 ? num(s) : undefined);

export function keysOf(s: string): string[] | undefined {
  const l = s.toLowerCase().replace(/ and /g, ', ').split(/,\s*/).map((x) => x.trim()).filter(Boolean);
  return l.length && l.every((k) => KEYSET.has(k)) ? l : undefined;
}
export function costOf(s: string): Cost | undefined {
  const c: Cost = { needs: [], mana: 0 };
  for (const part of s.split(/, (?![^{]*\})/)) {
    let m;
    if ((m = /^Blight (\d)$/i.exec(part))) { c.blight = +m[1]; continue; }
    if ((m = /^Collect evidence (\d+)$/i.exec(part))) { c.evidence = +m[1]; continue; }
    if (/^Forage$/i.test(part)) { c.forage = true; continue; }
    if ((m = /^Remove (two|three|four) (?:\+1\/\+1 )?counters from among (?:creatures|artifacts|permanents|artifacts and creatures) you control$/i.exec(part))) { c.spread = num(m[1].toLowerCase()); continue; }
    if (/^Put a -1\/-1 counter on ~$/i.test(part)) { c.wound = true; continue; }
    if ((m = /^Tap (two|three|four|five) untapped (artifact creatures|tokens|creature tokens) you control$/i.exec(part))) { const f = filterOf(m[2]); if (!f) return; c.crowd = num(m[1].toLowerCase()); c.crowdOf = { ...f, types: ['creature'] }; continue; }
    if ((m = /^Sacrifice ~ and (?:an? )?(.+)$/i.exec(part)) && !/ and |,|X|Blood/.test(m[1])) { const f = filterOf(m[1]); if (!f) return; c.sacSelf = true; c.sac = { ...f, other: true }; c.sacN = 1; continue; }
    if (/^Exert ~$/i.test(part)) { c.exert = true; continue; }
    if (/^Tap another untapped artifact you control$/i.test(part)) { c.gear = 1; continue; }
    if (/^Discard your hand$/i.test(part)) { c.empty = true; continue; }
    if ((m = /^Pay ((?:\{E\})+)$/i.exec(part))) { c.energy = (c.energy ?? 0) + m[1].length / 3; continue; }
    if ((m = /^Pay (\w+) \{E\}$/i.exec(part)) && num(m[1]) > 0) { c.energy = (c.energy ?? 0) + num(m[1]); continue; }
    if (/^Return ~ to its owner's hand$/i.test(part)) { c.home = true; continue; }
    if (/^Remove a (?:\+1\/\+1 )?counter from a (?:creature|(?:nonland )?permanent) you control$/i.test(part)) { c.strip = true; continue; }
    if (/^Discard ~$/i.test(part)) { c.discardSelf = true; continue; }
    if (/^Exile ~ from your hand$/i.test(part)) { c.exileHand = true; continue; }
    if ((m = /^Return (an?|two|three) (.+?) you control to (?:its|their) owner's hand$/i.exec(part))) { const f = filterOf(m[2]); if (!f) return; c.lift = { filter: f, n: num(m[1].toLowerCase()) }; continue; }
    if ((m = /^Tap (an|two|three|four|five) untapped artifacts? you control$/i.exec(part))) { c.gear = num(m[1].toLowerCase()); continue; }
    if (/^(?:\{[^}]+\})+$/.test(part)) {
      for (const [, x] of part.matchAll(/\{([^}]+)\}/g)) {
        if (x === 'T') c.tap = true; else if (x === 'Q') c.untap = true; else if (x === 'E') c.energy = (c.energy ?? 0) + 1; else if (/^\d+$/.test(x)) c.mana += +x; else if (x === 'S') { c.snow = (c.snow ?? 0) + 1; c.mana++; } else if (x === 'X') c.x = (c.x ?? 0) + 1;
        else if (/^[WUBRGC](?:\/[WUBRG])?$/.test(x)) { c.needs.push(mask(x.replace('/', ''))); c.mana++; } else if (/^[WUBRG]\/P$/.test(x)) c.life = (c.life ?? 0) + 2; else return;
      }
    } else if ((m = /^Tap (an|two|three|four|five) untapped creatures? you control$/i.exec(part))) c.crowd = num(m[1].toLowerCase());
    else if ((m = /^Tap (two|three) untapped artifacts or creatures you control$/i.exec(part))) { c.crowd = num(m[1].toLowerCase()); c.crowdOf = { types: ['creature'] }; }
    else if ((m = /^Remove (a|one|two|three) -1\/-1 counters? from ~$/.exec(part))) c.mend = num(m[1]);
    else if ((m = /^Remove (a|two) counters? from ~$/.exec(part))) c.mend = num(m[1]);
    else if ((m = /^Return another (.+?) you control to its owner's hand$/i.exec(part))) { const f = filterOf(m[1]); if (!f) return; c.lift = { filter: { ...f, other: true }, n: 1 }; }
    else if ((m = /^Tap (an|another|two|three|four|five|seven) untapped (.+?) you control$/i.exec(part)) && !/artifact|land|permanent|enchantment|Equipment|Gate/i.test(m[2])) { const f = filterOf(m[2]); if (!f) return; c.crowd = /^another$/i.test(m[1]) ? 1 : num(m[1].toLowerCase()); c.crowdOf = f; }
    else if (part === 'MATCH') c.match = true;
    else if (/^Remove (?:X|any number of) \+1\/\+1 counters from ~$/.test(part)) c.shedX = true;
    else if ((m = /^Sacrifice X (.+)$/.exec(part))) { const f = filterOf(m[1]); if (!f) return; c.sacX = f; }
    else if ((m = /^Remove (an?|one|two|three|four|five|six|eight|ten) ([a-z]+) counters? from ~$/i.exec(part)) && !NOTALLY.test(m[2])) c.tally = num(m[1].toLowerCase());
    else if ((m = /^Mill (a|two|three) cards?$/i.exec(part))) c.mill = num(m[1].toLowerCase());
    else if ((m = /^Discard an? (.+?) card$/i.exec(part))) { const f = filterOf(m[1]); if (!f) return; c.discard = 1; c.discardOf = f; }
    else if (/^Sacrifice ~$/i.test(part)) c.sacSelf = true;
    else if ((m = /^Exile (an?|two|three|four|five|six) (.+?) from your graveyard$/i.exec(part))) { const f = filterOf(m[2]); if (!f) return; c.grave = { filter: f, n: num(m[1].toLowerCase()) }; }
    else if (/^Exile ~(?: from your graveyard)?$/i.test(part)) c.exileSelf = true;
    else if ((m = /^Pay (\d+) life$/i.exec(part))) c.life = (c.life ?? 0) + +m[1];
    else if ((m = /^Discard (a|two|three|four) cards?$/i.exec(part))) c.discard = num(m[1].toLowerCase());
    else if ((m = /^Remove (an?|one|two|three|four|five|six) ([a-z]+) counters? from ~ and sacrifice it$/i.exec(part)) && !NOTALLY.test(m[2])) { c.tally = num(m[1].toLowerCase()); c.sacSelf = true; }
    else if ((m = /^Remove (a|one|two|three|four|five|six) \+1\/\+1 counters? from ~$/i.exec(part))) c.counters = num(m[1]);
    else if ((m = /^Exile (?:(another|two|three) |an? )(untapped )?(.+?) you control$/i.exec(part)) && !m[2] && !/ from | graveyard| hand/.test(m[3])) { const f = filterOf(m[3]); if (!f) return; c.sac = /^another$/i.test(m[1] ?? '') ? { ...f, other: true } : f; c.sacN = /^t/i.test(m[1] ?? '') ? num(m[1].toLowerCase()) : 1; c.sacAway = true; }
    else if ((m = /^Tap (two|three|four|five) untapped artifacts and\/or creatures you control$/i.exec(part))) { c.crowd = num(m[1].toLowerCase()); c.crowdOf = { types: ['creature'] }; }
    else if (/ and (?:an? |two )/.test(part)) return;
    else if ((m = new RegExp(`^Sacrifice (?:(two|three|four|five|six|seven|eight|nine|ten) )?(.+)$`, 'i').exec(part))) { const f = filterOf(m[2]); if (!f) return; c.sac = f; c.sacN = m[1] ? num(m[1]) : 1; } else return;
  }
  return c;
}
export function conditionOf(s: string): Condition | undefined {
  let m; s = s.trim();
  if (/^(?:~|it|he|she) was (?:kicked|bargained)$/.test(s) || /^(?:the gift was promised|~'s \w+ cost was paid)$/.test(s)) return { is: 'kicked' };
  if ((m = /^a player has (\d+) or less life$/.exec(s))) return { is: 'anyLife', min: +m[1] };
  if ((m = /^(an opponent controls .+?) and (you control .+)$/.exec(s))) { const a = conditionOf(m[1]), b = conditionOf(m[2]); return a && b && { is: 'and', of: [a, b] }; }
  if (/^your opponents control eight or more lands$/.test(s)) return { is: 'oppLands', min: 8 };
  if ((m = /^you(?:'ve)? gained (\d+) or more life this turn$/.exec(s))) return { is: 'gainedN', min: +m[1] };
  if ((m = /^you control the (.+?) with the greatest (power|mana value)(?: or tied for the greatest (?:power|mana value))?$/.exec(s))) { const f = filterOf(m[1]); return f && { is: 'most', stat: m[2] === 'power' ? 'p' : 'mv', filter: f }; }
  if ((m = /^(?:this|it)(?: is|'s) the (second|third|fourth) time(?: this ability has resolved this turn)?$/.exec(s))) return { is: 'times', min: { second: 2, third: 3, fourth: 4 }[m[1]]! };
  if ((m = /^X is (\d+) or more$/.exec(s))) return { is: 'x', min: +m[1] };
  if ((m = /^you have exactly (\w+) cards in (?:your )?hand$/.exec(s)) && num(m[1]) > 0) return { is: 'handIs', min: num(m[1]) };
  if ((m = /^that player controls more (.+?) than you$/.exec(s))) { const f = filterOf(m[1]); return f && { is: 'fewer', filter: f }; }
  if ((m = /^(?:~|it) has (\w+) or more ([a-z]+) counters on it$/.exec(s) ?? /^there are (\w+) or more ([a-z]+) counters on ~$/.exec(s)) && num(m[1]) > 0 && !NOTALLY.test(m[2])) return { is: 'tally', min: num(m[1]) };
  if (/^it wasn't put onto the battlefield with this ability$/.test(s)) return { is: 'fresh' };
  if (/^it's that player's turn$/.test(s)) return { is: 'theirs' };
  if (/^it isn't that player's turn$/.test(s)) return { is: 'theirOff' };
  if (/^you created a token this turn$/.test(s)) return { is: 'madeToken' };
  if (/^it's the first combat phase of the turn$/.test(s)) return { is: 'firstCombat' };
  if (/^(?:an opponent controls more lands than you|you control fewer lands than (?:an|each|target) opponent)$/.test(s)) return { is: 'behind' };
  if (/^you have the city's blessing$/.test(s)) return { is: 'blessing' };
  if (/^you've cast nothing all game$/.test(s)) return { is: 'virgin' }; if (/^no spells were cast last turn$/.test(s)) return { is: 'quiet' };
  if (/^a player cast two or more spells last turn$/.test(s)) return { is: 'busy' };
  if ((m = /^you control no (?:other )?(.+)$/.exec(s))) { const f = filterOf(`${/ no other /.test(s) ? 'other ' : ''}${m[1]}`); return f && { is: 'control', filter: f, min: 1, none: true }; }
  if (/^you cast (?:it|him|her|them)$/.test(s)) return { is: 'wasCast' };
  if (/^it isn't a token$/.test(s)) return { is: 'selfNontoken' };
  if ((m = /^an opponent has (\d+) or less life$/.exec(s))) return { is: 'oppLife', min: +m[1] };
  if (/^you gained life this turn$/.test(s)) return { is: 'gained' };
  if (/^(?:an opponent|a player) lost life this turn$/.test(s)) return { is: 'opponentLost' };
  if (/^a creature died(?: under your control)? this turn$/.test(s)) return { is: 'died' };
  if (/^there are four or more card types among cards in your graveyard$/.test(s)) return { is: 'delirium' };
  if (/^you attacked (?:this turn|with a creature this turn)$/.test(s)) return { is: 'attacked' };
  if (/^it's your turn$/.test(s)) return { is: 'yourTurn' };
  if (/^it's not your turn$/.test(s)) return { is: 'notYourTurn' };
  if (/^you control (?:your|a) commander$/.test(s)) return { is: 'commander' };
  if (/^you had a land enter the battlefield under your control this turn$/.test(s)) return { is: 'landfell' };
  if ((m = /^you have (\d+) or more life$/.exec(s))) return { is: 'life', min: +m[1] };
  if ((m = /^you have (\d+) or less life$/.exec(s))) return { is: 'lifeAtMost', min: +m[1] };
  if ((m = /^you have (\w+) or more cards in hand$/.exec(s)) && num(m[1]) > 0) return { is: 'hand', min: num(m[1]) };
  if ((m = /^(?:there are )?(\w+) or more cards (?:are )?in your graveyard$/.exec(s)) && num(m[1]) > 0) return { is: 'graveyard', min: num(m[1]) };
  if ((m = /^you've drawn (\w+) or more cards this turn$/.exec(s)) && num(m[1]) > 0) return { is: 'drawn', min: num(m[1]) };
  if ((m = /^you've cast (\w+) or more spells this turn$/.exec(s)) && num(m[1]) > 0) return { is: 'cast', min: num(m[1]) };
  if ((m = /^(you|an opponent) controls? (?:(\w+) or more |(an?|another) )(.+)$/.exec(s))) { const min = m[2] ? num(m[2]) : 1, f = filterOf((m[3] === 'another' ? 'another ' : '') + m[4]); return f && min > 0 ? { is: 'control', filter: f, min, ...(m[1] === 'you' ? {} : { opp: true }) } : moreConditions(s); }
  return moreConditions(s);
}

export const whoOf = (s: string): Who | undefined => ({ 'enchanted player': 'prey', 'enchanted opponent': 'prey', you: 'you', 'each other opponent': 'others', 'each opponent': 'opps', 'target opponent': 'opp', 'target player': 'opp', 'each player': 'each', 'that player': 'that', they: 'that', 'its controller': 'controller', "that creature's controller": 'controller', "that permanent's controller": 'controller', "that spell's controller": 'controller', 'an opponent': 'opp', 'each other player': 'opps', 'defending player': 'that', 'its owner': 'controller' } as Record<string, Who>)[s.toLowerCase()];
/** A spell on the stack or a card somewhere else, rather than anything on the battlefield. */
const loose = (f: Filter, s: string) => (/\b(?:spells?|cards?|ability)\b/.test(s) || /^(?:player|opponent)/.test(s)) || f.types.some((t) => t === 'card' || t === 'spell' || t === 'instant' || t === 'sorcery');
/** "target creature", "up to two target creatures", "each creature you control", "~", "it". */
export function onOf(s: string): On | undefined {
  s = s.trim();
  if (s === '~') return 'self';
  if (/^(?:enchanted|equipped) (?:creature|permanent|artifact)$/.test(s)) return 'host';
  if (/^(?:it|them|that (?:creature|permanent|token|card|artifact|enchantment|land)|those (?:creatures|tokens|permanents)|he|she|they)$/.test(s)) return 'that';
  let m;
  if ((m = /^((?:[A-Za-z][a-z]+s, )+)and ([A-Z][a-z]+s) you control$/.exec(s))) { const f = filterOf(`${(m[1] + m[2]).split(/, /).map((w) => w[0].toUpperCase() + w.slice(1)).join(' or ')} you control`); return f && { every: f }; }
  if ((m = /^target (.+) other than ~$/.exec(s))) return onOf(`another target ${m[1]}`);
  if ((m = /^(?:(up to )?(one|two|three|four|five|X) )?(other |another )?target (.+)$/.exec(s.replace(/^any number of (?:other )?target/, 'up to five target')))) { const f = filterOf(m[4]); if (!f || loose(f, m[4])) return; if (m[2] === 'X') { if (m[3]) f.other = true; return { target: f, upTo: 99, byX: true, ...(m[1] ? { optional: true } : {}) }; } if (m[3]) f.other = true; return { target: f, upTo: m[2] ? num(m[2]) : 1, optional: !!m[1] }; }
  if ((m = /^(?:each|all) (.+)$/.exec(s))) { const f = filterOf(m[1]); return f && !loose(f, m[1]) ? { every: f } : undefined; }
  if (/^(?:[a-z]+ )*(?:[A-Z][a-z]+ )?(?:creatures|permanents|artifacts|enchantments|lands|tokens|[A-Z][a-z]+s) (?:you control|your opponents control)$/.test(s)) { const f = filterOf(s); return f && { every: f }; }
  return;
}
export function tokenOf(s: string, frail = false): { token: Piece; attacking?: boolean; /** X/X. */ sized?: boolean } | undefined {
  const joins = /^(?:attacking )| that(?:'s|'re| are) (?:tapped and )?attacking$/; if (joins.test(s)) { const t = tokenOf(s.replace(joins, '')); return t && { ...t, attacking: true }; }
  s = s.trim().replace(/( tokens?) with ((?:[a-z ,]+? and )?)(prowess|firebending \d|training|mentor|melee|exalted|toxic \d|ward \{\d\}|afflict \d|annihilator \d|bushido \d|flanking|battle cry|persist|undying|skulk)$/, (_, a: string, b: string, c: string) => `${a} with ${b}"${c[0].toUpperCase()}${c.slice(1)}"`);
  if (/ with decayed$/.test(s)) { const t = tokenOf(s.replace(/ with decayed$/, '')); return t && { ...t, token: { ...t.token, text: "can't block|decayed", prog: read({ name: '~', type: 'Creature', mana: '', text: 'Whenever ~ attacks, sacrifice it at the beginning of the next end step.' } as Card) } }; }
  const said = / with (?:([a-z, 0-9]+?),? and )?"(.+)"$/.exec(s.trim());
  if (said) {
    if (/^~'s power and toughness are each equal to /.test(said[2]) && !/^[\dX]+\//.test(s)) s = `0/0 ${s.trim()}`, said.index += 4;
    // A token with rules of its own.
    const t = tokenOf(s.trim().slice(0, said.index) + (said[1] ? ` with ${said[1]}` : ''), true), prog = t && read({ name: '~', type: 'Creature', mana: '', text: / with '/.test(said[2]) ? said[2].replace(/ with '(.+)'$/, ' with "$1"') : said[2] } as Card); if (t && /^~ (?:saddles|crews) .*as though its power were \d greater\.?$/.test(said[2])) return t;
    return t && prog && !prog.unread.length && (prog.triggers.length || prog.statics.length || prog.actives.length || prog.burst || prog.keywords.length || (prog.mana && prog.mana.amount === 1 && !prog.mana.chosen)) ? { ...t, token: { ...t.token, prog, ...(prog.mana ? { colors: prog.mana.colors } : {}) } } : undefined;
  }
  const m = /^(\d+|X)\/(\d+|X) ((?:(?:white|blue|black|red|green|colorless)(?:, | and |, and )?)+) ((?:[A-Z][\w'-]*(?: |$))+)?(?:(enchantment artifact|artifact enchantment|artifact|enchantment|land) )?creature tokens?(?: named ([~\w' ]+?))?(?: with ([a-z, ]+))?$/.exec(s.trim());
  const sized = m?.[1] === 'X' && m[2] === 'X';
  if (!m || (!sized && (m[1] === 'X' || m[2] === 'X')) || !m[4] || (+m[2] < 1 && !frail)) return;
  const keys = m[7] ? keysOf(m[7]) : []; if (!keys) return;
  const colors = COLOR.reduce((n, c, i) => (m[3].includes(c) ? n | (1 << i) : n), 0), name = m[4].trim();
  return { ...(sized ? { sized } : {}), token: { ...creatureToken(name, sized ? 0 : +m[1], keys.join('|')), ...(m[6] && m[6] !== '~' ? { name: m[6] } : {}), ...(m[5] === 'land' ? { colors: ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'].reduce((n, k, i) => (name.includes(k) ? n | (1 << i) : n), 0) } : {}), t: sized ? 0 : +m[2], printedColors: colors, white: !!(colors & 1), black: !!(colors & 4), artifact: /artifact/.test(m[5] ?? ''), craft: !!m[5], enchantment: /enchantment/.test(m[5] ?? '') } };
}

export type Ctx = { spell: boolean };
/** Other ways to pay for or play a card. They're always allowed, never required, and this pilot always says no. */
const DECLINED = /^(?:Enlist|Devour|Amplify|Unleash|Reinforce|Provoke|Recover|Cipher|Outlast|Impending|Kicker|Multikicker|Buyback|Foretell|Madness|Evoke|Ninjutsu|Commander ninjutsu|Mutate|Morph|Megamorph|Disguise|Plot|Unearth|Encore|Squad|Offspring|Dash|Blitz|Entwine|Replicate|Spectacle|Surge|Miracle|Retrace|Jump-start|Bestow|Transmute|Scavenge|Embalm|Eternalize|Escape|Warp|Freerunning|Sneak|Mayhem|Harmonize|Splice onto \w+|Bargain|Casualty|Gift|Assist|Emerge|Prowl|Awaken|Improvise|Rebound|Cycling|\w+cycling|Basic landcycling|Conspire|Overload|Strive|Suspend|Prototype|Web-slinging|Demonstrate|Compleated)(?:[ —–-].*)?$/;
/** One clause. */
export function clause(raw: string, ctx: Ctx): Effect[] | undefined { const plainly = raw.trim().replace(/\.$/, '').replace(/^then /i, '').replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()); return clauses(raw, ctx) ?? clauses4(plainly, ctx, quantity) ?? clauses3(raw.trim().replace(/\.$/, '').replace(/^then /i, '').replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()), ctx, quantity) ?? clauses5(plainly, ctx, quantity) ?? clauses6(plainly, ctx, quantity); }
function clauses(raw: string, ctx: Ctx): Effect[] | undefined {
  if (/\beach (?:player|opponent)\b.*(?:equal to|for each).*\b(?:that player|they) controls?\b/.test(raw)) return;
  const e = plainly(raw, ctx); if (e) return e;
  // What the rules above don't know, said the same plain way: no capital, no full stop, and X worked out.
  let s = raw.trim().replace(/\.$/, '').replace(/^then /i, '').replace(/^,\s*/, '').replace(/^(?:You may|you may) (?=\w)/, ''), x: Amount | undefined, m;
  if (!s) return; s = s.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
  if ((m = /^(.*?),? where X is (.+)$/.exec(s))) { x = amountOf(m[2]); if (x === undefined) return; s = m[1]; }
  else if ((m = /^((?:~|it) deals) damage equal to (.+?) to (.+)$/.exec(s))) { x = amountOf(s[0] === '~' ? m[2].replace(/^its /, "~'s ") : m[2]); if (x === undefined) return; s = `${m[1]} X damage to ${m[3]}`; }
  else if ((m = /^((?:~|it) deals) damage to (.+?) equal to (.+)$/.exec(s))) { x = amountOf(m[3]); if (x === undefined) return; s = `${m[1]} X damage to ${m[2]}`; }
  else if ((m = /^(put a number of (.+?) counters on .+?) equal to (.+)$/.exec(s))) { x = amountOf(m[3]); if (x === undefined || (/ each /.test(m[1]) && /^(?:that|its)/.test(m[3]))) return; s = m[1].replace('a number of', 'X'); }
  else if ((m = /^(.+? (?:mills?|draws?|loses?|gains?|discards?)) (cards|life) equal to (.+)$/.exec(s))) { x = amountOf(m[3]); if (x === undefined) return; s = `${m[1]} X ${m[2]}`; }
  else if ((m = /^(.+?) for each (.+)$/.exec(s)) && !/"/.test(s)) { const per = amountOf(m[2]), one = /([+-])(\d)\/([+-])(\d)/.exec(m[1]); if (per === undefined || typeof per === 'number') return; if (one) { const k = Math.max(+one[2], +one[4]); if ((+one[2] && +one[2] !== k) || (+one[4] && +one[4] !== k)) return; x = { ...per, times: k }; s = m[1].replace(one[0], `${one[1]}${+one[2] ? 'X' : 0}/${one[3]}${+one[4] ? 'X' : 0}`); } else { const lead = /\b(an?|one|two|three|\d+)\b/.exec(m[1]); if (!lead) return; x = { ...per, times: per.times * num(lead[1]) }; s = m[1].slice(0, lead.index) + 'X' + m[1].slice(lead.index + lead[1].length); s = s.replace(/\bX (card|counter|token)\b/, 'X $1s'); } }
  return moreClauses(s, ctx, (t) => { const v = quantity(t); return typeof v === 'object' && v.of === 'x' && x !== undefined ? x : v; }) ?? (x !== undefined && s !== raw ? plainly(s, ctx, x) : undefined);
}
function plainly(raw: string, ctx: Ctx, given?: Amount): Effect[] | undefined {
  let s = raw.trim().replace(/\.$/, '').replace(/^then /i, '').replace(/^,\s*/, ''), m;
  if (!s) return [];
  // An optional part is only taken when it helps.
  if ((m = /^you may (?=\w)(?!play |choose |look )/i.exec(s))) { const inner = clause(s.slice(m[0].length), ctx) ?? sentence(s.slice(m[0].length), ctx); return inner && (inner.length ? [{ do: 'choose', modes: [inner], n: 1, upTo: true }] : []); }
  s = s.replace(/^(?:You may|you may) (?=\w)/, '').replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
  // "Dragons you control" keeps its capital: it's a kind of creature.
  if (/^[a-z]+s (?:you control|your opponents control|and other)/.test(s) && !/^(?:creatures|permanents|artifacts|lands|enchantments|tokens) /.test(s)) s = s[0].toUpperCase() + s.slice(1);
  if (s === "return target creature card with mana value less than or equal to ~'s power from your graveyard to the battlefield") return [{ do: 'regrow', filter: { types: ['creature'], maxX: { of: 'selfPower', times: 1 } }, n: 1, to: 'field', tapped: false }];
  s = s.replace(/^you (?=(?:scry|surveil) )/, '');
  s = s.replace(/target spell or permanent/, 'target permanent').replace(/^create a number of (.+? tokens) equal to (.+)$/, 'create X $1, where X is $2').replace(/^put its counters on (.+)$/, 'put X +1/+1 counters on $1, where X is the number of +1/+1 counters on ~');
  if ((m = /^untap up to (two|three|four|five|six|seven) lands$/.exec(s))) return [{ do: 'untapLands', n: num(m[1]) }];
  if ((m = /^(?:target creature you control|~|it) deals damage equal to its power to (target .+)$/.exec(s))) { const on = onOf(m[1].replace(/ or planeswalker/, '')); return on && typeof on === 'object' && 'target' in on && on.target.who === 'opp' ? [{ do: 'bite', on }] : undefined; }
  if ((m = /^~ deals (\d+) damage to target creature and (\d+) damage to (target player(?: or planeswalker)?|target opponent|that creature's controller|you)$/.exec(s))) { const a = clause(`~ deals ${m[1]} damage to target creature`, ctx); return a && [...a, m[3] === 'you' ? { do: 'lose', n: +m[2], who: 'you' } : m[3].startsWith('that') ? { do: 'lose', n: +m[2], who: 'controller' } : { do: 'damage', n: +m[2], to: 'opp' }]; }
  if ((m = /^~ deals (\d+) damage to any target and (\d+) damage to you$/.exec(s))) return [{ do: 'damage', n: +m[1], to: 'any' }, { do: 'lose', n: +m[2], who: 'you' }];
  if ((m = /^~ deals (\d+) damage divided as you choose among (?:any number of|one or two|one, two, or three) targets$/.exec(s))) return [{ do: 'spread', n: +m[1], face: true, most: /three/.test(s) ? 3 : /two/.test(s) ? 2 : 99 }];
  if ((m = /^tap (target .+?|up to \w+ target .+?) and put a stun counter on (?:it|each of them)$/.exec(s))) { const on = onOf(m[1]); return on && [{ do: 'freeze', on }]; }
  if ((m = /^put (target creature|target nonland permanent) on top of its owner's library$/.exec(s))) { const on = onOf(m[1]); return on && [{ do: 'tuck', on }]; }
  if ((m = /^put an? \+1\/\+1 counter on each of (up to \w+ (?:other )?target .+)$/.exec(s))) { const on = onOf(m[1]); return on && [{ do: 'counters', n: 1, on }]; }
  if ((m = /^support (\d)$/.exec(s))) return [{ do: 'counters', n: 1, on: { target: { types: ['creature'], who: 'you', other: true }, upTo: +m[1], optional: true } }];
  if (/^cast (?:spells|sorcery spells) this turn as though they had flash$/.test(s) || /^(?:it's|it becomes|~ becomes) an? (?!copy)[^,]+ in addition to its other types$/.test(s)) return [];
  if ((m = new RegExp(`^put ${N} ([a-z]+) counters? on (?:~|it)$`).exec(s)) && !NOTALLY.test(m[2])) { const n = quantity(m[1]); return n === undefined ? undefined : [{ do: 'tally', n }]; }
  if ((m = /^exile target (?:(.+?) )?card from (?:a|target player's|an opponent's) graveyard$/.exec(s))) { const f = m[1] ? filterOf(m[1]) : undefined; return m[1] && !f ? undefined : [{ do: 'graveExile', who: 'opp', one: true, ...(f ? { filter: f } : {}) }]; }
  if ((m = /^each player sacrifices all (.+?) they control(?: that are one or more colors)?$/.exec(s))) { const f = filterOf(m[1]); return f && [{ do: 'dust', filter: / one or more colors$/.test(s) ? { ...f, colors: 31 } : f }]; }
  if (s === 'each opponent sacrifices a creature or planeswalker with the greatest mana value among creatures and planeswalkers they control') return [{ do: 'edict', filter: { types: ['creature', 'planeswalker'] }, n: 1, who: 'opps', top: true }];
  if ((m = /^return (?:it|that card) to the battlefield under its owner's control with an? (\w+) counter on it$/.exec(s)) && KEYSET.has(m[1])) return [{ do: 'rekindle', key: m[1] }];
  if ((m = /^put (\w+) cards? from your hand on top of your library(?: in any order)?$/.exec(s)) && num(m[1]) > 0) return [{ do: 'putBack', n: num(m[1]) }];
  if (s === 'attach it to target creature you control' || s === 'attach that equipment to target creature you control') return [{ do: 'fit' }];
  if (/^an opponent gains control of ~$/.test(s)) return [{ do: 'handOver' }];
  if (/^prevent all combat damage that would be dealt this turn$/.test(s)) return [{ do: 'fog' }];
  if (/^(?:the )?Ring tempts you$/i.test(s)) return [{ do: 'tempt' }];
  if (s === 'attach any number of Auras and Equipment you control to target permanent or player') return [{ do: 'armAll' }];
  if ((m = /^remove (?:up to )?(\w+) counters? from (target permanent|target creature|target creature an opponent controls)$/.exec(s)) && num(m[1]) > 0) return [{ do: 'strip', n: num(m[1]), on: { target: { types: ['creature'], who: 'opp' }, upTo: 1, optional: true } }];
  if (/^sacrifice (?:it|~) unless it escaped$/.test(s)) return [{ do: 'sacSelf' }];
  if ((m = /^sacrifice (?:~|it) unless you sacrifice an? (.+)$/.exec(s))) { const f = filterOf(m[1]); return f && [{ do: 'echo', cost: { needs: [], mana: 0, sac: f, sacN: 1 }, every: true }]; }
  if ((m = /^(?:~|it) deals (\d+) damage to any target and (\d+) damage to each of up to two other targets$/.exec(s))) return [{ do: 'damage', n: +m[1], to: 'any' }, { do: 'damage', n: +m[2], to: 'any', other: true }, { do: 'damage', n: +m[2], to: 'any', other: true }];
  if ((m = /^~ deals (\S+) damage to each of your opponents$/.exec(s))) return clause(`~ deals ${m[1]} damage to each opponent`, ctx);
  if (/^play that card until your next end step$/.test(s)) return [{ do: 'impulse', n: 0 }];
  if ((m = /^(?:each player )?chooses up to (\w+) creatures they control, then sacrifices the rest$/.exec(s))) return [{ do: 'cull', n: num(m[1]) }];
  if (/^(?:its|their) controller may search their library for a basic land card, put it onto the battlefield tapped, then shuffle$/.test(s)) return [{ do: 'solace' }];
  if (s === 'exile that card from your graveyard') return [{ do: 'banishThat' }];
  if (s === 'up to one target player puts all the cards from their graveyard on the bottom of their library in a random order') return [{ do: 'compost' }];
  if (s === 'you have no maximum hand size for the rest of the game') return [{ do: 'bigHand' }];
  if (s === 'put that card onto the battlefield under your control') return [{ do: 'snatch' }];
  if (s === 'destroy all creatures you don\'t control and all planeswalkers you don\'t control') return [{ do: 'destroy', on: { every: { types: ['creature', 'planeswalker'], who: 'opp' } } }];
  if (s === 'two target players each draw a card') return [{ do: 'draw', n: 1, who: 'you' }, { do: 'draw', n: 1, who: 'opp' }];
  if ((m = /^distribute (two|three|four|five|X) \+1\/\+1 counters among (?:one or two|one, two, or three|any number of|up to \w+) target creatures( you control)?$/.exec(s))) return clause(`put ${m[1]} +1/+1 counters on target creature${m[2] ?? ''}`, ctx);
  if ((m = /^for each ([^,]+), (create an? .+)$/.exec(s))) return clause(`${m[2]} for each ${m[1]}`, ctx);
  if (s === 'you get an experience counter' || s === 'get an experience counter') return [{ do: 'xp' }];
  if (/^(?:it|~) deals that much damage to each other opponent$/.test(s)) return [{ do: 'damage', n: { of: 'that', times: 1 }, to: 'others' }];
  if (s === 'put a permanent card with equal or lesser mana value from your hand onto the battlefield') return [{ do: 'drop', filter: { types: ['permanent'], maxX: { of: 'thatMv', times: 1 } }, tapped: false }];
  if (s === 'put that card from a graveyard onto the battlefield under your control') return [{ do: 'snatch' }];
  if ((m = /^cast (?:target )?(.+?) card from your graveyard this turn$/.exec(s))) { const f = filterOf(m[1]); return f && [{ do: 'salvage', filter: f }]; }
  if (s === "look at the top card of target player's library") return [];
  if (s === 'learn') return [{ do: 'pay', cost: { needs: [], mana: 0, discard: 1 }, then: [{ do: 'draw', n: 1, who: 'you' }] }];
  if ((m = /^look at the top (\w+) cards of your library, then put them back in any order$/.exec(s)) && num(m[1]) > 0) return [{ do: 'order', n: num(m[1]) }];
  if ((m = /^search your library for (an? .+? card), reveal it, then shuffle and put that card on top$/.exec(s))) return clause(`search your library for ${m[1]}, reveal it, then shuffle and put it on top`, ctx) ?? (() => { const f = filterOf(m![1].replace(/^an? /, '').replace(/ card$/, '')); return f && [{ do: 'search' as const, filter: f, n: 1, to: 'top' as const, tapped: false }]; })();
  if ((m = /^destroy target creature with toughness (\d) or greater$/.exec(s))) return [{ do: 'destroy', on: { target: { types: ['creature'], minTough: +m[1] }, upTo: 1, optional: false } }];
  if ((m = /^sacrifice (?:~|it) unless you pay ((?:\{[^}]+\})+)$/.exec(s))) { const cost = costOf(m[1]); return cost && !cost.x ? [{ do: 'echo', cost, every: true }] : undefined; }
  if ((m = /^(.+? deals) damage equal to (.+?) to ((?:any|each|target|that|defending|you\b|up to).*)$/.exec(s)) && !/^target (?:creature|permanent)/.test(m[3])) return clause(`${m[1].replace(/^(?:he|she) /, '~ ')} X damage to ${m[3]}, where X is ${m[2]}`, ctx);
  if (/^(?:look at target player's hand|look at the top card of your library|exile ~|shuffle ~ into its owner's library)$/.test(s) && ctx.spell) return [];
  if (/^(?:shuffle|(?:you may )?choose new targets for the cop(?:y|ies)|reveal (?:it|that card|them)|it can't be regenerated|they can't be regenerated)$/.test(s)) return [];
  // "..., where X is ..." and "... equal to ..." and "... for each ...".
  let x: Amount | undefined = given;
  if ((m = /^(.*?),? where X is (.+)$/.exec(s))) { x = amountOf(m[2]); if (x === undefined) return; s = m[1]; if (/(?:power|toughness) X or less/.test(s)) { const most = x; return clause(s, ctx)?.map((e) => JSON.parse(JSON.stringify(e).replace(/"(maxX[pt])":true/g, (_w, k: string) => `"${k}":${JSON.stringify(most)}`)) as Effect); } if (/mana value X or less/.test(s)) { const most = x; return clause(s, ctx)?.map((e) => ('filter' in e && e.filter?.maxX ? { ...e, filter: { ...e.filter, maxX: most } } as Effect : e)); } }
  else if ((m = /^(.+?) for each (.+)$/.exec(s)) && !/^(?:exile|add \{)/.test(s) && !/"[^"]* for each /.test(s)) { const per = amountOf(m[2]); if (per === undefined || typeof per === 'number') return; const lead = /\b(a|an|one|two|three|four|five|\d+)\b(?! target)/.exec(m[1]); if (!lead && !/\+\d/.test(m[1])) return; if (/[+-]\d+\/[+-]\d+/.test(m[1])) { const q = /([+-])(\d+)\/([+-])(\d+)/.exec(m[1])!; if (q[1] === '-' || q[3] === '-') return; const inner = clause(m[1], ctx); if (inner?.length !== 1 || inner[0].do !== 'pump') return; return [{ ...inner[0], p: +q[2] ? { ...per, times: per.times * +q[2] } : 0, t: +q[4] ? { ...per, times: per.times * +q[4] } : 0 }]; } if (!lead) return; x = { ...per, times: per.times * num(lead[1]) }; s = m[1].slice(0, lead.index) + 'X' + m[1].slice(lead.index + lead[1].length); }
  else if ((m = /^(.+?) equal to (.+)$/.exec(s))) { x = amountOf(m[2]); if (x === undefined) return; s = m[1].replace(/(cards?|life|damage|counters?)\b/, (w) => `X ${w}`).replace(/a number of X /, 'X ').replace(/\bdraws? X cards\b/, (w) => w); }
  const q = (t: string) => { const v = quantity(t); return typeof v === 'object' && v.of === 'x' && x !== undefined ? x : v; };

  if ((m = new RegExp(`^(?:(you|each opponent|target opponent|target player|each player|that player|its controller|each other player|they) )?draws? ${N} (?:additional )?cards?$`, 'i').exec(s))) { const n = q(m[2]), who = whoOf(m[1] ?? 'you'); if (n === undefined || !who) return; return [{ do: 'draw', n, who: m[1]?.toLowerCase() === 'target player' ? 'you' : who }]; }
  if ((m = /^(you|each opponent|target opponent|target player|each player|that player|defending player|they) loses? half (?:their|your) life,? rounded (up|down)$/i.exec(s))) { const who = whoOf(m[1]); return who ? [{ do: 'lose', n: 1, who, half: m[2] as 'up' }] : undefined; }
  if ((m = new RegExp(`^(?:(you|each opponent|target opponent|target player|each player|that player|its controller|that creature's controller|defending player|they|an opponent) )?(loses?|gains?) ${N} life$`, 'i').exec(s))) { const n = q(m[3]), who = whoOf(m[1] ?? 'you'); if (n === undefined || !who) return; const gain = m[2].startsWith('gain'); return [{ do: gain ? 'gain' : 'lose', n, who: gain && m[1]?.toLowerCase() === 'target player' ? 'you' : who }]; }
  if ((m = new RegExp(`^(?:(you|each opponent|target opponent|target player|each player|that player|defending player|they) )?discards? ${N} cards?(?: at random)?$`, 'i').exec(s))) { const n = q(m[2]), who = whoOf(m[1] ?? 'you'); return n === undefined || !who ? undefined : [{ do: 'discard', n, who }]; }
  if ((m = new RegExp(`^(?:(you|each opponent|target opponent|target player|each player|that player|defending player|they) )?mills? ${N} cards?$`, 'i').exec(s))) { const n = q(m[2]), who = whoOf(m[1] ?? 'you'); return n === undefined || !who ? undefined : [{ do: 'mill', n, who }]; }
  if ((m = new RegExp(`^(?:~|it|that creature) deals ${N} damage to (.+)$`).exec(s) ?? new RegExp(`^deals? ${N} damage to (.+)$`).exec(s))) {
    const n = q(m[1]); if (n === undefined) return; const t = m[2];
    const to = ({ 'any target': 'any', 'any other target': 'any', 'target player or planeswalker': 'opp', 'target opponent or planeswalker': 'opp', 'target opponent': 'opp', 'target player': 'opp', 'each opponent': 'opps', 'each player': 'each', 'that player': 'that', 'defending player': 'that' } as Record<string, 'any' | 'opp' | 'opps' | 'each' | 'that'>)[t];
    if (to) return [{ do: 'damage', n, to }];
    if (t === 'you') return [{ do: 'lose', n, who: 'you' }];
    if (t === 'each creature and each player') return [{ do: 'damage', n, to: { every: { types: ['creature'] } } }, { do: 'damage', n, to: 'each' }];
    if ((m = /^each opponent and (.+)$/.exec(t))) { const on = onOf(m[1]); return on && [{ do: 'damage', n, to: on }, { do: 'damage', n, to: 'opps' }]; }
    const on = onOf(t); return on && on !== 'self' ? [{ do: 'damage', n, to: on }] : undefined;
  }
  s = s.replace(/^target player creates (an?|two|three) (tapped )?(Treasure|Food|Clue) /, 'create $1 $2$3 ').replace('$2', '');
  if ((m = /^have (that player|target player|target opponent|each opponent) (lose|discard|mill) (.+)$/.exec(s))) return clause(`${m[1]} ${m[2]}s ${m[3]}`, ctx);
  if (/^create a token that's a copy of (?:it|~)$/.test(s)) return [{ do: 'copySelf' }];
  if ((m = /^target player's life total becomes (\d+)$/.exec(s))) return [{ do: 'setLife', n: +m[1] }];
  if ((m = /^(target attacking creature|~|it|target creature you control) connives (X|\d+)$/.exec(s))) { const on = onOf(m[1]), n = m[2] === 'X' ? q('X') : +m[2]; return on && n !== undefined ? [{ do: 'connive', on, n }] : undefined; }
  if (s === 'there is an additional beginning phase after this phase') return [{ do: 'dawn' }];
  if ((m = /^until your next turn, (up to one target creature|target creature) gets -(\d+)\/-0$/.exec(s))) { const on = onOf(m[1]); return on && [{ do: 'sap', n: +m[2], on }]; }
  if ((m = /^target player mills (two|three|four|five) times X cards$/.exec(s))) return [{ do: 'mindMill', times: num(m[1]) }];
  if (s === 'you win the game') return [{ do: 'win' }];
  if ((m = /^that player loses (\d+) life unless they discard a card$/.exec(s))) return [{ do: 'orDiscard', n: +m[1], who: 'that' }];
  if ((m = /^you and target opponent each draw (\w+) cards?$/.exec(s)) && num(m[1]) > 0) return [{ do: 'draw', n: num(m[1]), who: 'you' }, { do: 'draw', n: num(m[1]), who: 'opp' }];
  if (/^untap all creatures (?:you control )?that attacked this turn$/.test(s)) return [{ do: 'untap', on: { every: { types: ['creature'], who: 'you', charged: true } } }];
  if (/^after this main phase, there are two additional combat phases$/.test(s)) return [{ do: 'combat' }, { do: 'combat' }];
  if (s === 'destroy all creatures with no counters on them') return [{ do: 'destroy', on: { every: { types: ['creature'], bare: true } } }];
  if ((m = /^search your library for an? (.+?) card and an? (.+?) card, put them (onto the battlefield tapped|onto the battlefield|into your hand), then shuffle$/.exec(s))) { const a = clause(`search your library for a ${m[1]} card, put it ${m[3]}, then shuffle`, ctx), b = clause(`search your library for a ${m[2]} card, put it ${m[3]}, then shuffle`, ctx); return a && b && [...a, ...b]; }
  if ((m = new RegExp(`^(?:(you|each opponent|each player|that player|its controller|target opponent) )?creates? ${N} (tapped )?(Treasure|Food|Clue) tokens?$`, 'i').exec(s))) { const n = q(m[2]), who = whoOf(m[1] ?? 'you'); return n === undefined || !who ? undefined : [{ do: 'make', what: m[4] as 'Treasure', n, tapped: !!m[3], who }]; }
  if ((m = new RegExp(`^(?:(you|each opponent|each player|that player|its controller|that creature's controller|target opponent) )?creates? ${N} (tapped (?:and )?)?(.+)$`, 'i').exec(s))) { const n = q(m[2]), who = whoOf(m[1] ?? 'you'), t = tokenOf(m[4]); return n === undefined || !who || !t ? (/cop(?:y|ies)/.test(s) ? copyOf(s, q) : undefined) : [{ do: 'token', n, token: t.token, tapped: !!m[3] || !!t.attacking, who, ...(t.sized ? { size: q('X')! } : {}), ...(t.attacking ? { attacking: true } : {}) }]; }
  if ((m = /^investigate(?: (twice))?$/.exec(s))) return [{ do: 'make', what: 'Clue', n: m[1] ? 2 : 1, who: 'you' }];
  if ((m = /^(destroy|exile) (.+?)(?: until ~ leaves the battlefield)?$/.exec(s)) && !/graveyard|library|hand/.test(m[2])) { const on = onOf(m[2]); if (!on || on === 'self') return on === 'self' && m[1] === 'exile' && ctx.spell ? [] : undefined; const until = / until ~ leaves the battlefield$/.test(s); return [{ do: until ? 'until' : (m[1] as 'destroy'), on }]; }
  if ((m = /^return (.+?) to (?:its owner's|their owners'|their owner's|your) hands?$/.exec(s)) && !/graveyard/.test(m[1])) { if (m[1] === '~') return [{ do: 'bounce', on: 'self' }]; const mine = /^an?(?:other)? /.test(m[1]) ? filterOf(m[1]) : undefined, on = onOf(m[1]) ?? (mine && !loose(mine, m[1]) ? { target: mine, upTo: 1 } : undefined); return on ? [{ do: 'bounce', on }] : undefined; }
  if ((m = /^(tap|untap) (.+)$/.exec(s))) { const on = onOf(m[2]); return on ? [{ do: m[1] as 'tap', on }] : undefined; }
  if ((m = /^gain control of (target .+)$/.exec(s))) { const on = onOf(m[1]); return typeof on === 'object' && 'target' in on && on.target.types.join() === 'creature' ? [{ do: 'steal', on }] : undefined; }
  if ((m = /^(~|it|target creature you control|that creature) fights (up to one )?(?:another )?(target .+)$/.exec(s))) { const on = onOf(m[3]); return on ? [{ do: 'fight', on }] : undefined; }
  if ((m = new RegExp(`^put ${N} \\+1/\\+1 counters? on (.+)$`).exec(s))) { const n = q(m[1]), on = onOf(m[2]); return n === undefined || !on ? undefined : [{ do: 'counters', n, on }]; }
  if ((m = new RegExp(`^put ${N} -1/-1 counters? on (.+)$`).exec(s))) { const n = q(m[1]), on = onOf(m[2]); return typeof n !== 'number' || !on ? undefined : [{ do: 'counters', n: -n, on }]; }
  // Firebreathing that weakens the body.
  if ((m = /^(~|it) gets \+(\d+)\/-(\d+) until end of turn$/.exec(s))) return [{ do: 'pump', p: +m[2], t: -+m[3], keys: [], on: 'self' }];
  if ((m = /^(.+?) (?:gets?) ([+-])(\d+|X)\/([+-])(\d+|X)(?: and (?:gains?|has|have) (.+?))? until end of turn$/.exec(s))) { const on = onOf(m[1]), keys = m[6] ? keysOf(m[6]) : [], p = q(m[3]), t = q(m[5]); if (!on || !keys || p === undefined || t === undefined) return; const minus = m[2] === '-' || m[4] === '-'; if (minus && ((m[2] === '+' && m[3] !== '0') || (m[4] === '+' && m[5] !== '0'))) return; return [{ do: 'pump', p, t, keys, on, ...(minus ? { minus: true } : {}) }]; }
  if ((m = /^(.+?) (?:gains?|has|have) (.+?) until end of turn$/.exec(s))) { const on = onOf(m[1]), keys = keysOf(m[2]); return on && keys ? [{ do: 'pump', p: 0, t: 0, keys, on }] : undefined; }
  if ((m = /^(.+?) can't be blocked this turn$/.exec(s))) { const on = onOf(m[1]); return on ? [{ do: 'pump', p: 0, t: 0, keys: ['unblockable'], on }] : undefined; }
  if ((m = new RegExp(`^(scry|surveil) ${N}$`).exec(s))) { const n = q(m[2]); return n === undefined ? undefined : [{ do: m[1] as 'scry', n }]; }
  if (/^evolve$/.test(s)) return [{ do: 'evolve' }];
  if ((m = /^(~|it|target creature you control|that creature) connives$/.exec(s))) { const on = onOf(m[1]); return on && [{ do: 'connive', on }]; }
  if ((m = /^untap up to (two|three|four|five) lands$/.exec(s))) return [{ do: 'untapLands', n: num(m[1]) }];
  if ((m = /^goad (.+)$/.exec(s))) { const on = onOf(m[1]); return on ? [{ do: 'goad', on }] : undefined; }
  if ((m = /^(?:until your next turn, )?(creatures your opponents control) attack each combat if able and attack a player other than you if able(?: until your next turn)?$/.exec(s))) return [{ do: 'goad', on: { every: { types: ['creature'], who: 'opp' } } }];
  if ((m = /^you get an emblem with "(.+)"$/.exec(raw.trim().replace(/\.$/, '').replace(/^Y/, 'y')))) { const e = read({ name: '~', type: 'Enchantment', mana: '', text: m[1] } as Card); return e.unread.length || !(e.triggers.length || e.statics.length) ? undefined : [{ do: 'emblem', card: { ...creatureToken('Emblem', 0, ''), kind: 'emblem', spell: true, subtypes: [], prog: e } }]; }
  if (/^copy (?:that spell|it)$/.test(s)) return [{ do: 'copySpell' }];
  if ((m = /^discover (\d+|X)$/.exec(s))) { const n = q(m[1]); return n === undefined ? undefined : [{ do: 'discover', n }]; }
  if ((m = /^(~|it|that creature|target creature you control) explores$/.exec(s))) { const on = onOf(m[1]); return on && [{ do: 'explore', on }]; }
  if ((m = /^populate(?: (twice))?$/.exec(s))) return [{ do: 'populate', n: m[1] ? 2 : 1 }];
  if ((m = /^bolster (\d+|X)$/.exec(s))) { const n = q(m[1]); return n === undefined ? undefined : [{ do: 'bolster', n }]; }
  if (/^for each token you control, create a token that's a copy of that permanent$/.test(s)) return [{ do: 'harvest' }];
  if ((m = new RegExp(`^(defending player|that player|each opponent|target opponent) exiles the top ${N} cards of their library$`).exec(s))) { const n = q(m[2]), who = whoOf(m[1]); return n === undefined || !who ? undefined : [{ do: 'exileTop', n, who }]; }
  if ((m = /^put an? ([a-z ]+) counter on (.+)$/.exec(s)) && KEYSET.has(m[1])) { const on = onOf(m[2]); return on ? [{ do: 'mark', key: m[1], on }] : undefined; }
  if (/^if it would leave the battlefield, exile it instead of putting it anywhere else$/.test(s)) return [];
  if ((m = /^(?:put|return) (target .+?) card from your graveyard (?:on|to the) top of your library$/.exec(s))) { const f = filterOf(m[1].replace(/^target /, '')) ?? undefined; return f && [{ do: 'regrow', filter: f, n: 1, to: 'top', tapped: false }]; }
  if ((m = /^(search .+?) with mana value equal to ([^,]+)(,.*)$/.exec(s))) { const most = amountOf(m[2]); return most === undefined ? undefined : clause(`${m[1]} with mana value X or less${m[3]}`, ctx)?.map((e) => ('filter' in e && e.filter?.maxX ? { ...e, filter: { ...e.filter, maxX: most, exact: true } } as Effect : e)); }
  if (/^(?:take|you take) an extra turn after this one$/.test(s)) return [{ do: 'turn' }];
  if (/^(?:after this (?:main |combat )?phase, )?there(?:'s| is) an additional combat phase(?: after this phase| followed by an additional main phase)?$/.test(s)) return [{ do: 'combat' }];
  if (/^transform (?:~|it)$/.test(s)) return [{ do: 'flip' }];
  if ((m = /^return (?:~|it) to the battlefield (tapped and )?transformed under (?:its owner's|your) control$/.exec(s))) return [{ do: 'flip', dead: true, tapped: !!m[1] }];
  if ((m = /^(adapt|monstrosity) (\d+|X)$/.exec(s))) { const n = q(m[2]); return n === undefined ? undefined : [{ do: 'adapt', n, ...(m[1] === 'monstrosity' ? { once: true } : {}) }]; }
  if (/^sacrifice (?:it|them|that token|those tokens|the tokens?)$/.test(s)) return [{ do: 'sacOn', on: 'that' }];
  if (/^(?:it|they|that token|those tokens|the token) gains? haste$/.test(s)) return [{ do: 'pump', p: 0, t: 0, keys: ['haste'], on: 'that' }];
  if ((m = /^(.+?) can't block this turn$/.exec(s))) { const on = onOf(m[1]); return on ? [{ do: 'pump', p: 0, t: 0, keys: ["can't block"], on, minus: true }] : undefined; }
  if (/^target player puts a \+1\/\+1 counter on each creature they control$/.test(s)) return [{ do: 'counters', n: 1, on: { every: { types: ['creature'], who: 'you' } } }];
  if (/^(?:you don't lose this mana as steps and phases end|until end of turn, you don't lose this mana as steps and phases end)$/.test(s)) return [];
  if ((m = /^add ((?:\{[WUBRGC]\})+) for each (.+)$/.exec(raw.trim().replace(/\.$/, '').replace(/^A/, 'a')))) { const per = amountOf(m[2]); return per === undefined ? undefined : [{ do: 'mana', colors: [...m[1].matchAll(/\{(.)\}/g)].map((z) => mask(z[1])), any: 0, n: per }]; }
  if (/^you become the monarch$/.test(s)) return [{ do: 'monarch' }];
  if (/^attach (?:it|~) to target creature you control$/.test(s)) return [{ do: 'attach' }];
  if ((m = new RegExp(`^amass (Orcs|Zombies) ${N}$`).exec(s))) { const n = q(m[2]); return n === undefined ? undefined : [{ do: 'amass', n, type: m[1].slice(0, -1).replace(/ie$/, 'ie') }]; }
  if ((m = /^double the number of \+1\/\+1 counters on (.+)$/.exec(s))) { const on = onOf(m[1]); return on ? [{ do: 'double', on }] : undefined; }
  if ((m = /^double (?:(~|target creature|its|that creature)'?s? power( and toughness)?|the power( and toughness)? of (.+?)) until end of turn$/.exec(s))) { const on = onOf(m[4] ?? (m[1] === 'its' ? 'it' : m[1])); return on ? [{ do: 'double', on, size: m[2] || m[3] ? 'pt' : 'p' }] : undefined; }
  if ((m = /^put any number of (.+?) cards from your hand onto the battlefield$/.exec(s))) { const f = filterOf(m[1]); return f && [{ do: 'drop', filter: f, tapped: false, all: true }]; }
  if ((m = /^put an? (.+?)(?: card)? from your hand onto the battlefield( tapped)?$/.exec(s))) { const f = filterOf(m[1]); return f && [{ do: 'drop', filter: f, tapped: !!m[2] }]; }
  if ((m = /^(?:~|it|target creature you control|that creature) deals damage equal to its power to (target .+)$/.exec(raw.trim().replace(/\.$/, '').replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())))) { const on = onOf(m[1].replace(/ or planeswalker/, '')); return on ? [{ do: 'bite', on }] : undefined; }
  if (s === 'proliferate') return [{ do: 'proliferate' }];
  if (/^sacrifice ~$/.test(s)) return [{ do: 'sacSelf' }];
  if (/^play an additional land this turn$/.test(s)) return [{ do: 'landDrop' }];
  if (/^return ~ to your hand$/.test(s) || /^return ~ from your graveyard to your hand$/.test(s)) return [{ do: 'selfHand' }];
  if (/^return ~ from your graveyard to the battlefield(?: tapped)?$/.test(s)) return [{ do: 'selfField' }];
  if ((m = new RegExp(`^(?:search your library for|search your library and\\/or graveyard for) (?:up to )?${N} (.+?)(?:, reveal (?:it|that card|them|those cards))?,? (?:and )?put (?:it|that card|them|those cards|the card) (into your hand|onto the battlefield|into your graveyard|on top)( tapped)?(?:,? then shuffle)?$`).exec(s) ?? new RegExp(`^search your library for ${N} (.+?), reveal it, then shuffle and put that card (on top)$`).exec(s))) {
    if (/ and (?:an? |up to)/.test(m[2])) return;
    const n = num(m[1]), f = filterOf(m[2].replace(/ cards?$/, '') || 'card') ?? (/^cards?$/.test(m[2]) ? { types: ['card'] } : undefined); if (n < 1 || !f) return;
    return [{ do: 'search', filter: f, n, to: ({ 'into your hand': 'hand', 'onto the battlefield': 'field', 'into your graveyard': 'grave', 'on top': 'top' } as const)[m[3] as 'on top'], tapped: !!m[4] }];
  }
  s = s.replace(/^((?:.+ )?sacrifices? )another /, '$1a another ');
  if ((m = new RegExp(`^(?:(each opponent|target opponent|target player|each player|that player|defending player|each other player|you) )?sacrifices? ${N} (.+?)(?: of their choice)?$`).exec(s))) { const n = q(m[2]), who = whoOf(m[1] ?? 'you'), f = filterOf(m[3]); return n === undefined || !who || !f ? undefined : [{ do: 'edict', filter: f, n, who }]; }
  if ((m = /^return (?:(up to )?(one|two|three) )?(target |an? |all )(.+?) (?:card |cards )?from (your graveyard|a graveyard) to (your hand|the battlefield)( tapped)?(?: under your control)?$/.exec(s) ?? /^put (?:(up to )?(one|two|three) )?(target )(.+?) card from (your graveyard|a graveyard) onto (the battlefield)( tapped)?(?: under your control)?$/.exec(s))) { const f = filterOf(m[4].replace(/ ?cards?$/, '') || 'card') ?? undefined; if (!f) return; return [{ do: 'regrow', filter: f, n: m[3] === 'all ' ? 99 : m[2] ? num(m[2]) : 1, to: m[6] === 'your hand' ? 'hand' : 'field', tapped: !!m[7], ...(m[5] === 'a graveyard' ? { anyone: true } : {}) }]; }
  if ((m = /^add ((?:\{[WUBRGC]\})+)$/.exec(s))) return [{ do: 'mana', colors: [...m[1].matchAll(/\{(.)\}/g)].map((z) => mask(z[1])), any: 0, n: 1 }];
  if ((m = /^add (X|one|two|three) mana in any combination of \{([WUBRG])\} and\/or \{([WUBRG])\}$/.exec(s))) { const n = q(m[1]); return n === undefined ? undefined : [{ do: 'mana', colors: [mask(m[2] + m[3])], any: 0, n }]; }
  if ((m = /^add (X|one|two|three) mana (?:of any(?: one)? color|in any combination of colors)$/.exec(s))) { const n = q(m[1]); return n === undefined ? undefined : [{ do: 'mana', colors: [], any: 1, n }]; }
  if ((m = /^exile the top (?:(\w+) cards|card) of your library(?:, then you may play (?:it|them|that card|those cards)(?: this turn)?| and you may play (?:it|them) this turn)?$/.exec(s))) { const n = m[1] ? q(m[1]) : 1; return n === undefined ? undefined : [{ do: 'impulse', n }]; }
  if (/^(?:until (?:end of turn|the end of your next turn), )?(?:you may )?play (?:it|them|that card|those cards)(?: this turn| until the end of your next turn)?$/.test(s) || /^you may play (?:it|them|that card|those cards) this turn$/.test(s)) return [{ do: 'impulse', n: 0 }];
  if ((m = new RegExp(`^(?:(each opponent|target opponent|target player|that player|each player) )gets? ${N} poison counters?$`).exec(s))) { const n = q(m[2]), who = whoOf(m[1]); return n === undefined || !who ? undefined : [{ do: 'poison', n, who }]; }
  if (/^exile (?:target card from a graveyard|up to (?:one|two|three) target cards from (?:a single graveyard|graveyards))$/.test(s)) return [{ do: 'graveExile', who: 'opp', one: true }];
  if (/^exile target player's graveyard$/.test(s)) return [{ do: 'graveExile', who: 'opp' }];
  if (/^exile each opponent's graveyard$/.test(s) || /^exile all graveyards$/.test(s)) return [{ do: 'graveExile', who: 'opps' }];
  if (/^cascade$/.test(s)) return [{ do: 'cascade' }];
  return;
}
function copyOf(s: string, q: (t: string) => Amount | undefined): Effect[] | undefined {
  const m = /^create (a|two|three|X) tokens? that(?:'s a copy|(?:'re| are) copies) of (target creature you control|another target creature you control|target creature|another target creature|target nontoken creature you control|target token you control|~|it|that creature)(, except (?:(?:it isn't|they aren't|the token isn't|it's not) legendary(?: and (?:it has|has) (?:haste|flying))?|(?:it|the token) has (?:haste|flying)(?: and (?:it isn't|isn't) legendary)?))?$/.exec(s.replace('target nonlegendary creature you control', 'target creature you control')); if (!m) return;
  const n = q(m[1]), on = onOf(m[2]); return n === undefined || !on ? undefined : [{ do: 'copy', n, on, plain: /legendary/.test(m[3] ?? ''), ...(/haste|flying/.test(m[3] ?? '') ? { keys: [/haste/.test(m[3]!) ? 'haste' : 'flying'] } : {}) }];
}
/** A sentence, joined up from clauses. The subject carries over: "target opponent discards a card and loses 2 life". */
export function sentence(s: string, ctx: Ctx): Effect[] | undefined {
  const early = /^(?:Until|until) end of turn, (.+?)\.?$/.exec(s); if (early && !/until end of turn$/.test(early[1])) { const e = sentence(`${early[1].replace(/ and gains? /g, ' and gain ')} until end of turn`, ctx); if (e) return e; }
  // "Creatures you control gain flying and get +1/+1 until end of turn."
  const both = /^(.+? )gains? (.+?) and gets? ([+-]\S+) until end of turn(.*)$/.exec(s); if (both) return sentence(`${both[1]}gets ${both[3]} and gains ${both[2]} until end of turn${both[4]}`, ctx);
  if (/^(?:The|the) (?:copy|token) can|^This effect /.test(s)) return;
  const whole = clause(s, ctx); if (whole) return whole;
  const subject = /^(?:Then |then )?(you|You|[Ee]ach opponent|[Tt]arget opponent|[Tt]arget player|[Ee]ach player|[Tt]hat player|[Ii]ts controller|~|[Tt]arget creature(?: you control)?|[Cc]reatures you control|[Ii]t)\b/.exec(s)?.[1];
  // "Loses X life and you scry X, where X is ...": it's the same X in both halves.
  const shared = /^(.+?) and ((?:you|then|~) .+|[a-z]+ .+), where X is (.+?)\.?$/.exec(s); if (shared && /\bX\b/.test(shared[1]) && /\bX\b/.test(shared[2])) { const a = sentence(`${shared[1]}, where X is ${shared[3]}`, ctx), b = sentence(`${shared[2]}, where X is ${shared[3]}`, ctx); if (a && b) return [...a, ...b]; }
  for (const m of [...s.matchAll(/,? and (?=[a-z~])|, then |, (?=[a-z~])/g)].reverse()) {
    const left = s.slice(0, m.index), right = s.slice(m.index! + m[0].length), a = sentence(left, ctx); if (!a) continue;
    const until = / until end of turn\.?$/.test(right) && !/ until end of turn/.test(left) ? undefined : null;
    if (until === undefined) continue;
    // "loses 1 life and draws a card": the verb says whose it is.
    const theirs = subject && !/^you$/i.test(subject) && /^(?:draws|loses|gains|discards|mills|sacrifices|creates|gets|deals|fights) /.test(right);
    const b = theirs ? sentence(`${subject} ${right}`, ctx) : sentence(right, ctx) ?? (/^create /i.test(left) && /^(?:an?|two|three|four|five|X) /.test(right) ? sentence(`create ${right}`, ctx) : undefined) ?? (subject && !/^you\b/i.test(right) ? sentence(`${subject} ${right}`, ctx) : undefined);
    // One player is targeted, so it's the same one for all of it.
    if (b && /^target player$/i.test(subject ?? '') && a.some((e) => (e.do === 'draw' || e.do === 'gain') && e.who === 'you')) return [...a, ...b.map((e) => ('who' in e && e.who === 'opp' ? { ...e, who: 'you' as const } : e))];
    if (b) return [...a, ...b];
  }
  return;
}
const points = (e: Effect) => ('on' in e && e.on === 'that') || (e.do === 'damage' && e.to === 'that');
/** What a stretch of text does, or nothing if any of it isn't understood. */
export function effectsOf(text: string, ctx: Ctx = { spell: false }): Effect[] | undefined { const e = known(text, ctx) ?? moreEffects(text.trim(), ctx); return e && fused(e); }
/** Exiled and brought straight back is one thing, and so is exiled until the end of the turn. */
function fused(all: Effect[]): Effect[] {
  const at = all.findIndex((e, i) => { const next = all[i + 1], back = next?.do === 'later' ? next.then[0] : next; return e.do === 'exile' && typeof e.on === 'object' && 'target' in e.on && back?.do === 'revive' && back.to === 'field'; }); if (at < 0) return all;
  const out = all[at] as unknown as { on: On }, next = all[at + 1], back = (next.do === 'later' ? next.then[0] : next) as Extract<Effect, { do: 'revive' }>, on = out.on as { target: Filter; upTo: number; optional?: boolean; /** As many as X. */ byX?: boolean }, rest = all.slice(at + 2), plus: Effect[] = back.plus ? [{ do: 'counters', n: back.plus, on: 'made' }] : [];
  return [...all.slice(0, at), ...(next.do === 'later' ? [{ do: 'away' as const, on, ...(back.plus ? { plus: back.plus } : {}) }] : [{ do: 'blink' as const, on: { ...on, target: { ...on.target, who: 'you' as const } } }, ...plus]), ...rest];
}
function known(text: string, ctx: Ctx): Effect[] | undefined {
  let s = text.trim(), m;
  if ((m = /^(?:[Cc]hoose (one|two|three|one or both|one or more|up to one|up to two|any number)(?: [—–-]|\. If you control a commander as you cast this spell, you may choose both instead\.|\.)?)\s*((?:• .+(?:\n|$))+)$/s.exec(s))) {
    let modes = m[2].split('\n').filter(Boolean).map((l) => l.replace(/^• (?:[A-Z][\w' ]+ — )?/, '')).map((l) => effectsOf(l, ctx));
    // A mode nobody here can read is left out, and the card is marked as simplified rather than left unplayable.
    if (modes.some((x) => !x)) { if (!reading8 || strict8 || m[1] !== 'one' || modes.every((x) => !x)) return; nearly.add(reading8); modes = modes.filter((x) => x); }
    return [{ do: 'choose', modes: modes as Effect[][], n: ({ one: 1, two: 2, three: 3, 'one or both': 2, 'one or more': modes.length, 'up to one': 1, 'up to two': 2, 'any number': modes.length } as Record<string, number>)[m[1]], upTo: /or|up|any/.test(m[1]) }];
  }
  if ((m = /^[Yy]ou may pay ((?:\{[^}]+\})+|\d+ life)\. (?:If|When) you do, (.+)$/s.exec(s)) ?? (m = /^[Yy]ou may (sacrifice (?:a|an|another) [^.]+|discard a card)\. (?:If|When) you do, (.+)$/s.exec(s))) { const cost = costOf(/life$/.test(m[1]) ? `Pay ${m[1]}` : m[1]), then = effectsOf(m[2], ctx); return cost && then ? [{ do: 'pay', cost, then }] : undefined; }
  if ((m = /^[Rr]eveal the top (\w+) cards of your library(, where X is [^.]+)?\. An opponent separates those cards into two piles\. Put one pile into your hand and the other into your graveyard\.$/.exec(s))) { const n = m[1] === 'X' ? m[2] && amountOf(m[2].slice(13)) : num(m[1]); return n !== undefined && n !== '' && !(typeof n === 'number' && n < 1) ? [{ do: 'piles', n }] : undefined; }
  if ((m = /^[Ee]ach player mills that many cards\. For each player, you may cast a card that player milled this way without paying its mana cost\.$/.exec(s))) return [{ do: 'parade', filter: { types: ['creature'] } }];
  if ((m = /^[Yy]ou may reveal your hand\. If cards with at least (\w+) different mana values are revealed this way, that player loses the game\.$/.exec(s))) return [{ do: 'mindRead', n: num(m[1]) }];
  if (/^[Tt]hat player exiles cards from the top of their library until they exile an instant or sorcery card\. You may cast that card without paying its mana cost\. Then that player puts the exiled cards that weren't cast this way on the bottom of their library in a random order\.$/.test(s)) return [{ do: 'dig' }];
  if (/^[Tt]arget instant or sorcery card in your graveyard gains flashback until end of turn\. The flashback cost is equal to (?:that card's|its) mana cost\.$/.test(s)) return [{ do: 'relearn' }];
  if (/^[Ss]tarting with you, each player votes for evidence or bribery\. For each evidence vote, investigate\. For each bribery vote, create a Treasure token\.$/.test(s)) return [{ do: 'council' }];
  if ((m = /^[Ee]xile up to one target nonland card of each card type from your graveyard\. Copy those cards\. You may cast any number of spells with total mana value (\d+) or less from among the copies without paying their mana costs\.$/.exec(s))) return [{ do: 'recite', max: +m[1] }];
  if (/^[Rr]eveal the top card of your library\. You may cast it without paying its mana cost if its mana value is odd\. If you don't cast it, draw a card\.$/.test(s)) return [{ do: 'oddity' }];
  if (/^[Uu]ntil end of turn, creatures you control have base power and toughness X\/X and gain all creature types\.$/.test(s)) return [{ do: 'resize', n: { of: 'x', times: 1 } }];
  if (/^[Cc]hoose a creature type\. Return all creatures that aren't of the chosen type to their owners' hands\.$/.test(s)) return [{ do: 'palisade' }];
  if ((m = /^[Aa]ny number of target players each mill (\w+) cards\. If you're the monarch, each of those players mills (\w+) cards instead\.$/.exec(s)) && num(m[1]) > 0 && num(m[2]) > 0) return [{ do: 'court', n: num(m[1]), more: num(m[2]) }];
  if ((m = /^[Tt]arget player mills (\w+) cards\. Then if a graveyard has (\w+) or more cards in it, you draw (\w+) cards\. Otherwise, you draw a card\.$/.exec(s))) return [{ do: 'erode', n: num(m[1]), min: num(m[2]), hi: num(m[3]), lo: 1 }];
  if ((m = /^[Ee]ach player mills (\w+) cards\. For each player, choose a creature or planeswalker card in that player's graveyard\. Put those cards onto the battlefield under your control\. Then each creature you control becomes a Phyrexian in addition to its other types\.$/.exec(s))) return [{ do: 'breach', n: num(m[1]) }];
  if ((m = /^[Rr]eveal the top card of your library and put (?:that card|it) into your hand\. (You lose life equal to its mana value|Each opponent loses X life and you gain X life, where X is that card's mana value)\.$/.exec(s))) return [{ do: 'confide', drain: m[1].startsWith('Each') }];
  if ((m = /^(?:(Each player) )?[Dd]iscards? (?:their|your) hand(?:,? then| and) draws? (\w+) cards?\.$/.exec(s)) && num(m[2]) > 0) return [{ do: 'wheel', n: num(m[2]), who: m[1] ? 'each' : 'you' }];
  if ((m = /^Each player shuffles (?:their hand( and graveyard)?|the cards from their hand) into their library, then draws (seven|that many) cards\.$/.exec(s))) return [{ do: 'wheel', who: 'each', n: m[2] === 'seven' ? 7 : 'same', back: m[1] ? 'all' : 'hand' }];
  if ((m = /^(?:You may )?[Dd]iscard (?:all the cards in )?your hand(?:, then|\. If you do,) draw that many cards( plus one)?\.$/.exec(s))) return [{ do: 'wheel', who: 'you', n: 'same', ...(m[1] ? { plus: 1 } : {}) }];
  if ((m = /^(Target player|Target opponent|Each opponent) mills half their library, rounded (up|down)\.$/.exec(s))) return [{ do: 'mill', n: 0, who: whoOf(m[1].toLowerCase())!, half: m[2] as 'up' }];
  if ((m = /^Choose a creature type\. (Draw a card for each permanent you control of that type|Return all creature cards of the chosen type from your graveyard to the battlefield|Creatures you control of the chosen type get \+(\d)\/\+(\d) until end of turn)\.$/.exec(s)) && !m[2]) return [{ do: 'kin', what: m[1][0] === 'D' ? 'draw' : 'raise' }];
  s = s.replace(/^(~ deals \S+ damage to each opponent) and each creature( and planeswalker)? they control\./, (_, a: string, b?: string) => (b ? _ : `${a}. ~ deals ${a.split(' ')[2]} damage to each creature your opponents control.`));
  s = s.replace(/^(~ deals \S+ damage to each creature without flying) and each player\./, (_, a: string) => `${a}. ~ deals ${a.split(' ')[2]} damage to each player.`);
  if (/^[Ee]ach player exiles cards from the top of their library until they exile a nonland card\. You may cast any number of spells from among the nonland cards exiled this way without paying their mana costs\.$/.test(s)) return [{ do: 'primal' }];
  if (/^[Ss]huffle your library, then exile the top card\. Until end of turn, you may play that card without paying its mana cost\.$/.test(s)) return [{ do: 'urza' }];
  if (/^[Ee]xile target creature card from a graveyard\. Create a token that's a copy of it, except it's a 4\/4 black Zombie\.$/.test(s)) return [{ do: 'scarab' }];
  if (/^[Cc]reate a token that's a copy of another target creature you control\. It gains haste and "When (?:~|this creature|this token) dies, draw a card\." Sacrifice it at the beginning of the next end step\.$/.test(s)) return [{ do: 'mirror' }];
  if (/^[Ee]ach player reveals the top card of their library\. For each nonland card revealed this way, add \{G\} and you gain 1 life\. Then each player draws a card\.$/.test(s)) return [{ do: 'parley' }];
  if (/^(?:[Ii]f it's your main phase, )?there's an additional combat phase after this phase\. At the beginning of that combat, untap all creatures you control\.$/.test(s)) return [{ do: 'combat', fresh: true }];
  if ((m = /^[Ee]xile (up to one other target nonland permanent)\. At the beginning of the next end step, return that card to the battlefield under its owner's control\. If it entered under your control, put a \+1\/\+1 counter on ~\.$/.exec(s))) return [{ do: 'flit', on: { target: { types: ['permanent'], not: ['land'], who: 'opp' }, upTo: 1, optional: true } }];
  if ((m = /^(Create X .+?\.) If X is (\d+) or more, destroy all other creatures\.$/.exec(s))) { const e = effectsOf(m[1], ctx); return e && [{ do: 'if', cond: { is: 'x', min: +m[2] }, then: [{ do: 'destroy', on: { every: { types: ['creature'] } } }] }, ...e]; }
  if ((m = /^([Ll]ook at the top \w+ cards of your library.+? (?:library|graveyard)(?: in (?:any|a random) order)?\.) ((?:Proliferate|You gain|Create|Then|Draw|Each).+)$/.exec(s))) { const a = effectsOf(m[1], ctx), b = effectsOf(m[2], ctx); if (a && b) return [...a, ...b]; }
  if (/^[Ss]acrifice a creature\. If you can't, sacrifice ~\.$/.test(s)) return [{ do: 'echo', cost: { needs: [], mana: 0, sac: { types: ['creature'], other: true }, sacN: 1 }, every: true }];
  if (/^[Ee]ach instant and sorcery card in your graveyard gains flashback until end of turn\. The flashback cost is equal to its mana cost\.$/.test(s)) return [{ do: 'flames' }];
  if (/^[Rr]eveal the top card of your library and put that card into your hand\. You lose life equal to its mana value\. You may repeat this process any number of times\.$/.test(s)) return [{ do: 'nauseam' }];
  if (/^[Rr]eveal the top X cards of your library\. You may put any number of permanent cards with mana value X or less from among them onto the battlefield\. Then put all cards revealed this way that weren't put onto the battlefield into your graveyard\.$/.test(s)) return [{ do: 'wave' }];
  if (/^(?:[Yy]ou may p|[Pp])ut a creature card from your hand onto the battlefield\. That creature gains haste\. Sacrifice (?:the|that) creature at the beginning of the next end step\.$/.test(s)) return [{ do: 'sneak' }];
  if (/^[Rr]oll a d20\. Draw cards equal to the result\. You have no maximum hand size for the rest of the game\.$/.test(s)) return [{ do: 'roll' }, { do: 'bigHand' }];
  if (/^[Rr]eveal the top card of your library\. If it's a land card, put it onto the battlefield( tapped)?\. Otherwise, put (?:that card|it) into your hand\.$/.test(s)) return [{ do: 'reveal' }];
  if (/^Any number of target players each lose 2 life and sacrifice a creature of their choice\. You add \{B\}\{B\} and draw a card\.$/.test(s)) return effectsOf('Each opponent loses 2 life. Each opponent sacrifices a creature. Add {B}{B}. Draw a card.', ctx);
  if (/^[Ee]ach player discards all the cards in their hand, then draws that many cards minus one\.$/.test(s)) return [{ do: 'wheel', who: 'each', n: 'same', plus: -1 }];
  if (/^Choose any number of target creatures you control\. For each of them, create a token that's a copy of that creature, except it has haste\. Exile those tokens at the beginning of the next end step\.$/.test(s)) return effectsOf("Create a token that's a copy of target creature you control, except it has haste. Sacrifice it at the beginning of the next end step.", ctx);
  s = s.replace(/^[Rr]eveal (the top \w+ cards of your library\. You may put an? )/, 'Look at $1').replace(/ If it would leave the battlefield, exile it instead of putting it anywhere else\./, '');
  if (/^[Ee]xile the top card of your library face down\. Put that card into your hand at the beginning of your next end step\.$/.test(s)) return [{ do: 'necro' }];
  if (/^[Ee]xile X target creatures\. For each creature exiled this way, its controller creates a (.+)\.$/.test(s)) { const t = tokenOf(/creates a (.+)\.$/.exec(s)![1]); return t && [{ do: 'swine', token: t.token }]; }
  if ((m = /^Tempting offer — (.+?\.) Each opponent may .+$/s.exec(s))) return effectsOf(m[1], ctx);
  if ((m = /^[Cc]hoose one that hasn't been chosen(?: this turn)? —\s*((?:• .+(?:\n|$))+)$/s.exec(s)) && /this turn/.test(s)) { const e = wholeModes(() => effectsOf(`Choose one —\n${m![1]}`, ctx)); return e?.[0]?.do === 'choose' ? [{ ...e[0], fresh: true }] : undefined; }
  if ((m = /^Choose (two|three|four|five)\. You may choose the same mode more than once\.\s*((?:• .+(?:\n|$))+)$/s.exec(s))) { const e = wholeModes(() => effectsOf(`Choose one —\n${m![2]}`, ctx)); return e?.[0]?.do === 'choose' ? [{ ...e[0], n: num(m[1]), upTo: false, again: true }] : undefined; }
  if (/^[Ww]hen you do, untap all other creatures you control and after this phase, there is an additional combat phase\.$/.test(s)) return [{ do: 'exert' }];
  s = s.replace(/^[Ee]ach player may draw a card, then each player who drew a card this way gains 1 life\./, 'Each player draws a card. Each player gains 1 life.');
  s = s.replace(/^[Yy]ou may have target player lose (\d+) life\. If you do, (.)/, (_, n: string, c: string) => `Target opponent loses ${n} life. ${c.toUpperCase()}`);
  if (/^[Cc]hoose target creature card in your graveyard\. If that card's mana value is less than or equal to the number of experience counters you have, return it to the battlefield\. Otherwise, put it into your hand\.$/.test(s)) return [{ do: 'meren' }];
  if (/^[Cc]reate a token that's a copy of target creature card in your graveyard, except it's an artifact in addition to its other types\. It gains haste\. Sacrifice it at the beginning of the next end step\.$/.test(s)) return [{ do: 'feldon' }];
  if ((m = /^[Cc]reatures you control gain (.+?) until end of turn if a creature you control has \1\. The same is true for (.+)\.$/.exec(s))) return [{ do: 'share', keys: [m[1], ...m[2].replace(/,? and /, ', ').split(/, /)] }];
  if ((m = /^[Mm]ill (\w+) cards\. (?:Then )?(?:[Yy]ou may p|[Pp])ut an? (.+?) card from among (?:them|the milled cards|those cards) into your hand\.$/.exec(s)) && num(m[1]) > 0) { const f = filterOf(m[2]); return f && [{ do: 'sift', n: num(m[1]), filter: f }]; }
  s = s.replace(/^([Yy]ou draw a card and target opponent) may draw a card\./, '$1 draws a card.');
  if ((m = /^[Cc]hoose target (.+?) card in your graveyard\. You may cast that card this turn\.$/.exec(s))) { const f = filterOf(m[1]); return f && [{ do: 'salvage', filter: f }]; }
  s = s.replace(/^(?:You may draw|you may draw) a card\. If you do, discard a card\./, 'Draw a card, then discard a card.');
  s = s.replace(/^((?:You may )?[Ss]earch your library for an? .+? card with mana value )(\d), reveal (?:it|that card), put it into your hand, then shuffle\.$/, (_, a: string, b: string) => `${a}${b} exactly, reveal it, put it into your hand, then shuffle.`);
  s = s.replace(/ If a creature is destroyed this way, you gain life equal to its (power|toughness|mana value)\./, ' You gain life equal to its $1.');
  s = s.replace(/^(Search your library for [^.]+?)(, where X is [^.]+)?\. Put that card (into your hand|onto the battlefield)( tapped)?, then shuffle\./, (_, a: string, b = '', c: string, d = '') => `${a}, put that card ${c}${d}, then shuffle${b}.`);
  s = s.replace(/creature (tokens?)\. (?:They have|It has) "(.+?)"$/, 'creature $1 with "$2"');
  if ((m = /^[Tt]ap (.*?target .+?)\. (?:It|That creature|They|Those creatures) (?:doesn't|don't) untap during (?:its|their) controllers?'?s? next untap steps?\.( .+)?$/.exec(s))) { const on = onOf(m[1]), rest = m[2] ? effectsOf(m[2].trim(), ctx) : []; return on && rest && [{ do: 'freeze', on }, ...rest]; }
  if ((m = /^[Dd]raw a card at the beginning of the next turn's upkeep\.$/.exec(s))) return [{ do: 'soon', then: [{ do: 'draw', n: 1, who: 'you' }] }];
  if ((m = /^(.+?) [Dd]raw a card at the beginning of the next turn's upkeep\.$/s.exec(s))) { const e = effectsOf(m[1], ctx); return e && [...e, { do: 'soon', then: [{ do: 'draw', n: 1, who: 'you' }] }]; }
  if ((m = /^(.+ deals .+ damage to .+?)\. If (?:that creature|a creature dealt damage this way|that creature or planeswalker) would die this turn, exile it instead\.$/.exec(s))) { const e = effectsOf(`${m[1]}.`, ctx), hit = e?.length === 1 && e[0].do === 'damage' ? e[0] : undefined; return hit ? [{ ...hit, exile: true }] : undefined; }
  if ((m = /^(Target opponent|Target player) reveals their hand\. You choose an? (.+?) from it\. That player discards that card\.$/i.exec(s))) { const f = filterOf(m[2].replace(/ card$/, '').replace('noncreature, nonland', 'noncreature nonland')); return f && [{ do: 'duress', filter: f, who: 'opp' }]; }
  if ((m = /^[Gg]ain control of (target creature) until end of turn\. Untap (?:that creature|it)\. (.+)$/.exec(s))) return effectsOf(`Untap target creature and gain control of it until end of turn. ${m[2]}`, ctx);
  if ((m = /^[Rr]eveal the top (\w+) cards of your library\. Put all (.+?) (?:revealed this way|from among them) (into your hand|onto the battlefield) and the rest (on the bottom of your library|into your graveyard)(?: in (?:a random|any) order)?\.$/.exec(s)) && num(m[1]) > 0) { const f = filterOf(m[2].replace(/ cards(?= |$)/, '')); return f && [{ do: 'look', n: num(m[1]), filter: f, to: m[3] === 'into your hand' ? 'hand' : 'field', bin: /graveyard/.test(m[4]), all: true }]; }
  s = s.replace(/ and attacks? this (?:turn|combat) if able\./, ', must attack.').replace(/ gains haste until end of turn, must attack\./, ' gains haste and must attack until end of turn.');
  if (/^Repeat the following process X times\. Each opponent loses 3 life unless that player sacrifices a nonland permanent of their choice or discards a card\.$/.test(s)) return [{ do: 'torment', n: { of: 'x', times: 1 } }];
  if ((m = /^[Ll]ook at the top (\w+) cards of your library(?:, then put|\. Put) (one|two|three) of them into your hand and the rest (on the bottom of your library|into your graveyard)(?: in (?:any|a random) order)?\.$/.exec(s)) && num(m[1]) > 0) return [{ do: 'look', n: num(m[1]), filter: { types: ['card'] }, to: 'hand', bin: /graveyard/.test(m[3]), take: num(m[2]) }];
  if ((m = /^[Ll]ook at the top (\w+) cards of your library\. (?:You may reveal|Put|You may put) (an?|one) (?:(.+?) )?(?:card )?(?:from among them|of them|of those cards)(?: and put (?:it|that card))?,? ?(into your hand|onto the battlefield)( tapped)?(?:\.| and) ?(?:Put )?the rest (?:on the bottom(?: of your library)?|into your graveyard)(?: in (?:a random|any) order)?\.$/.exec(s))) {
    const n = num(m[1]), f = m[3] && !/^cards?$/.test(m[3]) ? filterOf(m[3].replace(/ card$/, '')) : { types: ['card'] };
    return n > 0 && f ? [{ do: 'look', n, filter: f, to: m[4] === 'into your hand' ? 'hand' : 'field', bin: /graveyard/.test(s) }] : undefined;
  }
  if (/^Scry (\d), then reveal the top card of your library\. If it's a land card, put it onto the battlefield tapped\. Otherwise, draw a card\.$/.test(s)) return [{ do: 'scry', n: +s[5] }, { do: 'reveal' }];
  if ((m = /^(?:[Yy]ou may )?[Ee]xile ((?:up to one |any number of )?(?:another |other )?target .+?(?: you control| you own)?), then return (?:it|that card|those cards) to the battlefield under (?:its owner's|your|their owner's) control\.$/.exec(s))) { const on = onOf(m[1]); return on && typeof on === 'object' && 'target' in on && on.target.who === 'you' ? [{ do: 'blink', on }] : undefined; }
  if (/^(?:[Yy]ou may )?[Ee]xile ~, then return it to the battlefield transformed under (?:its owner's|your) control\.$/.test(s)) return [{ do: 'flip', again: true }];
  const out: Effect[] = [], said: { text: string; at: number }[] = [];
  for (let part of s.split(/(?<=\.)\s+(?=[A-Z~])/)) {
    // "Put a counter on ~. It gains flying": it is what was just spoken of.
    const last = out[out.length - 1]; if (last && 'on' in last && last.on === 'self') part = part.replace(/^It\b/, '~');
    let e: Effect[] | undefined, late = false;
    part = part.replace(/^At the beginning of the next end step, (.)/, (_, c: string) => { late = true; return c.toUpperCase(); }).replace(/ at the beginning of the next end step\.$/, () => { late = true; return '.'; });
    if ((m = /^If (.+?), (?:instead )?(.+?)(?: instead)?\.?$/s.exec(part)) && /\binstead\b/.test(part)) {
      // "If ..., it deals 4 damage instead": one or the other, never both.
      const cond = conditionOf(m[1]), before = said.at(-1); if (!cond || JSON.stringify(cond).includes('"piece"') || !before || late) return; const was = out.splice(before.at), swap = rewrite(before.text, m[2]), now = (swap && sentence(swap, ctx)) ?? sentence(m[2], ctx); if (!now || !was.length) return; out.push({ do: 'if', cond, then: now, or: was }); continue;
    }
    said.push({ text: part, at: out.length });
    if ((m = /^If (.+?), (.+?)(?: instead)?\.?$/s.exec(part))) { const cond = conditionOf(m[1]); if (cond?.is === 'kicked' && !sentence(m[2], ctx)) { e = [{ do: 'never' }]; out.push(...e); continue; } const then = cond && sentence(m[2], ctx); e = then && [{ do: 'if', cond: cond!, then }]; } else if ((m = /^(.+) if (.+?)\.?$/.exec(part)) && conditionOf(m[2])) { const then = sentence(m[1], ctx); e = then && [{ do: 'if', cond: conditionOf(m[2])!, then }]; } else e = sentence(part, ctx);
    if (!e) return;
    // "It" and "them" are whatever was just named. When that's something new, like a token, this can't follow it.
    if (last && e.some(points)) {
      if ('on' in last && typeof last.on === 'object' && 'every' in last.on) { const all = last.on; e = e.map((x) => (points(x) && 'on' in x ? { ...x, on: all } as Effect : x)); }
      else if (last.do === 'token' || (last.do === 'regrow' && last.to === 'field') || last.do === 'copy' || (last.do === 'pump' && last.on === 'made')) e = e.map((x) => (points(x) && 'on' in x ? { ...x, on: 'made' } as Effect : x));
      else if (['make', 'search', 'regrow', 'drop', 'arm', 'amass', 'look', 'selfField', 'edict'].includes(last.do) || ('on' in last && typeof last.on === 'object' && 'target' in last.on && last.on.upTo > 1)) return;
    }
    if (late) e = [{ do: 'later', then: e }];
    // "Exile the top card. You may play it this turn." is one thing said twice.
    for (const x of e) { if (x.do === 'impulse' && x.n === 0) { if (!out.some((y) => y.do === 'impulse')) return; } else out.push(x); }
  }
  // A card exiled without permission to play it just goes away, which isn't what was meant.
  if (out.some((x) => x.do === 'impulse') && !/\bplay\b/.test(s)) return;
  return out;
}

export function triggerOf(line: string): Trigger[] | undefined {
  let s = line.replace(/^[A-Z][\w'’ !-]*? — (?=When|Whenever|At the)/, ''), once = false, m;
  s = s.replace(/ This ability triggers only once each turn\.| Do this only once each turn\./, () => { once = true; return ''; });
  if (!(m = /^(When|Whenever|At) (.+)$/s.exec(s))) return;
  // The event ends at the first comma after which everything parses.
  const body = m[2];
  for (const c of body.matchAll(/,\s+/g)) {
    const ev = body.slice(0, c.index); let rest = body.slice(c.index! + c[0].length), cond: Condition | undefined;
    const heads = eventOf(ev); if (!heads) continue;
    rest = rest.replace(/^if it's your main phase, (?=there's an additional combat phase)/, '');
    const iff = /^if (.+?), (.+)$/s.exec(rest);
    if (iff) { cond = conditionOf(iff[1]); if (!cond) return; rest = iff[2]; }
    const effects = effectsOf(rest); if (!effects) continue;
    return heads.map((h) => ({ ...h, ...(cond ? { cond } : {}), ...(once ? { once: true } : {}), effects }));
  }
  return;
}
export type Head = Omit<Trigger, 'effects'>;
export function eventOf(e: string): Head[] | undefined { return events(e) ?? moreEvents(e); }
function events(e: string): Head[] | undefined {
  e = e.replace('noncreature, nonland', 'noncreature nonland');
  const two = /^(~ enters) and whenever (.+)$/.exec(e); if (two) { const a = eventOf(two[1]), b = eventOf(two[2]); return a && b && [...a, ...b]; }
  if (e === 'an opponent casts a spell with mana value, power, or toughness equal to the chosen number') return [{ on: 'cast', who: 'opp', filter: { types: ['card'], lucky: 2 } }];
  if (e.includes(',')) return moreEvents(e);
  let m; const self = (on: Event): Head => ({ on, self: true });
  switch (e) {
    case '~ enters': case '~ enters the battlefield': return [self('enters')];
    case '~ dies': case '~ is put into a graveyard from the battlefield': return [self('dies')];
    case '~ attacks': return [self('attacks')];
    case '~ enters or attacks': case '~ enters the battlefield or attacks': return [self('enters'), self('attacks')];
    case '~ enters or deals combat damage to a player': return [self('enters'), self('hits')];
    case '~ attacks or blocks': return [self('attacks'), self('blocks')];
    case 'an opponent sacrifices a nontoken permanent or discards a permanent card': return [{ on: 'sacrifice', who: 'opp', filter: { types: ['permanent'], token: false } }, { on: 'discard', who: 'opp', filter: { types: ['permanent'] } }];
    case 'the Ring tempts you': return [{ on: 'tempted', who: 'you' }];
    case 'a spell or ability you control counters a spell': return [{ on: 'countered', who: 'you' }];
    case 'you play a card from exile': return [{ on: 'exilePlay', who: 'you' }];
    case 'an opponent searches their library': return [{ on: 'searches', who: 'opp' }];
    case '~ leaves the battlefield': return [self('left')];
    case 'a token you control leaves the battlefield': return [{ on: 'left', filter: { types: ['permanent'], who: 'you', token: true } }];
    case 'a creature you control leaves the battlefield': case 'another creature you control leaves the battlefield': return [{ on: 'left', filter: { types: ['creature'], who: 'you', ...(/another/.test(e) ? { other: true } : {}) } }];
    case 'a creature you control without flying dies': return [{ on: 'dies', filter: { types: ['creature'], who: 'you', lacks: 'flying' } }];
    case '~ becomes tapped': return [self('tapped')];
    case 'a player draws their second card during their turn': return [{ on: 'draw', who: 'any', nth: 2, cond: { is: 'theirs' } }];
    case 'a player casts their second spell during their turn': return [{ on: 'cast', who: 'any', nth: 2, cond: { is: 'theirs' } }];
    case 'one or more cards leave your graveyard': return [{ on: 'unburied', who: 'you', batch: true }];
    case 'a player draws a card': return [{ on: 'draw', who: 'any' }];
    case 'another creature is put into your graveyard from the battlefield': return [{ on: 'dies', filter: { types: ['creature'], who: 'you', other: true } }];
    case '~ enters or dies': return [self('enters'), self('dies')];
    case '~ attacks or dies': return [self('attacks'), self('dies')];
    case '~ deals combat damage to a player or battle': case '~ deals combat damage to a player': case '~ deals combat damage to an opponent': case '~ deals damage to an opponent': case '~ deals damage to a player': case '~ deals combat damage to a player or planeswalker': return [self('hits')];
    case 'equipped creature attacks': return [{ on: 'wearerAttacks' }];
    case 'enchanted creature deals damage to an opponent': case 'enchanted creature deals combat damage to an opponent': case 'enchanted creature deals damage to a player': case 'equipped creature deals combat damage to a player': case 'equipped creature deals combat damage to a player or battle': case 'enchanted creature deals combat damage to a player': return [{ on: 'wearerHits' }];
    case 'equipped creature dies': case 'enchanted creature dies': return [{ on: 'wearerDies' }];
    case 'enchanted creature attacks': return [{ on: 'wearerAttacks' }];
    case 'the beginning of your upkeep': return [{ on: 'upkeep', who: 'you' }];
    case 'the beginning of each upkeep': case "the beginning of each player's upkeep": return [{ on: 'upkeep', who: 'any' }];
    case "the beginning of each opponent's upkeep": return [{ on: 'upkeep', who: 'opp' }];
    case 'the beginning of your end step': return [{ on: 'end', who: 'you' }];
    case 'the beginning of each end step': return [{ on: 'end', who: 'any' }];
    case 'the beginning of combat on your turn': return [{ on: 'combat', who: 'you' }];
    case 'the beginning of each combat': return [{ on: 'combat', who: 'any' }];
    case 'the beginning of your first main phase': case 'the beginning of your precombat main phase': case 'the beginning of your draw step': return [{ on: 'main', who: 'you' }];
    case 'the beginning of the end step': return [{ on: 'end', who: 'any' }];
    case '~ becomes blocked': return [self('blocked')]; case '~ becomes blocked by a creature': return [{ ...self('meets'), side: 'blocked' }];
    case '~ blocks': case '~ blocks a creature': return [self('blocks')];
    case '~ blocks or becomes blocked': return [self('blocks'), self('blocked')];
    case '~ becomes the target of a spell': return [self('targeted')];
    case 'you cast a spell that targets ~': return [{ ...self('targeted'), who: 'you' }];
    case 'you cycle or discard a card': case 'you cycle or discard another card': return [{ on: 'discard', who: 'you' }];
    case 'you gain life': return [{ on: 'gain', who: 'you' }];
    case '~ is dealt damage': return [self('hurt')];
    case 'you create a token': return [{ on: 'created', who: 'you' }];
    case 'you create one or more tokens': return [{ on: 'created', who: 'you', batch: true }];
    case 'the beginning of each of your postcombat main phases': case 'the beginning of your postcombat main phase': case 'the beginning of your second main phase': return [{ on: 'main2', who: 'you' }];
    case 'you cast ~': return [self('cast')];
    case 'you cast or copy an instant or sorcery spell': return [{ on: 'cast', who: 'you', filter: { types: ['instant', 'sorcery'] } }];
    case "the beginning of each player's draw step": return [{ on: 'main', who: 'any' }];
    case "the beginning of each opponent's end step": return [{ on: 'end', who: 'opp' }];
    case 'you lose life': return [{ on: 'loses', who: 'you' }];
    case '~ enters or is put into a graveyard from the battlefield': return [self('enters'), self('dies')];
    case '~ or another creature you control dies': return [{ on: 'dies', filter: { types: ['creature'], who: 'you' }, also: true }];
    case 'an opponent loses life': return [{ on: 'loses', who: 'opp' }];
    case 'you draw a card': return [{ on: 'draw', who: 'you' }];
    case 'an opponent draws a card': return [{ on: 'draw', who: 'opp' }];
    case 'you draw your second card each turn': return [{ on: 'draw', who: 'you', nth: 2 }];
    case 'an opponent draws their second card each turn': return [{ on: 'draw', who: 'opp', nth: 2 }];
    case 'you discard a card': return [{ on: 'discard', who: 'you' }];
    case 'you discard one or more cards': return [{ on: 'discard', who: 'you', batch: true }];
    case 'an opponent discards a card': return [{ on: 'discard', who: 'opp' }];
    case 'you attack': return [{ on: 'youAttack', who: 'you', min: 1 }];
    case '~ attacks for the first time each turn': return [{ on: 'attacks', self: true, once: true }];
    case 'a player casts their second spell each turn': return [{ on: 'cast', who: 'any', nth: 2 }];
    case 'a player attacks with three or more creatures': return [{ on: 'youAttack', who: 'any', min: 3 }];
    case 'you cast your second spell each turn': return [{ on: 'cast', who: 'you', nth: 2 }];
    case 'an opponent casts their second spell each turn': return [{ on: 'cast', who: 'opp', nth: 2 }];
    case 'one or more creatures you control deal combat damage to a player': return [{ on: 'hits', filter: { types: ['creature'], who: 'you' }, batch: true }];
    case 'one or more +1/+1 counters are put on ~': case 'you put one or more +1/+1 counters on ~': return [self('counted')];
  }
  if ((m = /^a player attacks with (\w+) or more creatures$/.exec(e)) && num(m[1]) > 0) return [{ on: 'youAttack', who: 'any', min: num(m[1]) }];
  if ((m = /^((?:~ or )?an(?:other)? .+?) enters or dies$/.exec(e))) { const a = eventOf(`${m[1]} enters`), b = eventOf(`${m[1]} dies`); return a && b && [...a, ...b]; }
  if ((m = /^(~ .+?) while (you control .+)$/.exec(e))) { const a = eventOf(m[1]), cond = conditionOf(m[2]); return a && cond && a.map((h) => ({ ...h, cond })); }
  if ((m = /^one or more (.+? )?cards are put into your graveyard from anywhere$/.exec(e))) { const f = m[1] ? filterOf(m[1]) : { types: ['card'] }; return f && [{ on: 'interred', who: 'you', filter: f, batch: true }]; }
  if ((m = /^one or more (.+?) cards leave your graveyard$/.exec(e))) { const f = filterOf(m[1]); return f && [{ on: 'unburied', who: 'you', filter: f, batch: true }]; }
  if ((m = /^(an? .+? you control) becomes tapped$/.exec(e))) { const f = filterOf(m[1]); return f && [{ on: 'tapped', filter: f }]; }
  if ((m = /^you cast a creature spell with power (\d) or greater$/.exec(e))) return [{ on: 'cast', who: 'you', filter: { types: ['creature'], minPow: +m[1] } }];
  if ((m = /^(an? .+?) deals (?:combat )?damage to you$/.exec(e))) { const f = filterOf(m[1]); return f && [{ on: 'struck', filter: f }]; }
  if ((m = /^one or more (.+) you control attack$/.exec(e))) { const f = filterOf(m[1]); return f && [{ on: 'youAttack', who: 'you', filter: f, batch: true }]; }
  if ((m = /^you attack with one or more (.+)$/.exec(e))) { const f = filterOf(m[1]); return f && [{ on: 'youAttack', who: 'you', filter: f, batch: true }]; }
  if ((m = /^you attack with (\w+) or more creatures$/.exec(e)) && num(m[1]) > 0) return [{ on: 'youAttack', who: 'you', min: num(m[1]) }];
  if ((m = /^(you cast|an opponent casts|a player casts) (?:your first |an? |another )?(.+?)(?: spell)?(?: during your turn)?$/.exec(e)) && !/\b(?:during|from|first|with|that|if)\b/.test(e.replace(/ with mana value \d+ or (?:less|greater)/, ''))) { const f = /^(?:spell)?$/.test(m[2]) || / casts? (?:a|another) spell$/.test(e) ? { types: ['card'] } : filterOf(m[2] === 'creature' ? 'creature' : m[2]); return f && [{ on: 'cast', who: m[1] === 'you cast' ? 'you' : m[1] === 'an opponent casts' ? 'opp' : 'any', filter: f }]; }
  if ((m = /^(you|a player|an opponent) discards? (?:an? )(.+) card$/.exec(e))) { const f = filterOf(m[2]); return f && [{ on: 'discard', who: m[1] === 'you' ? 'you' : m[1] === 'a player' ? 'any' : 'opp', filter: f }]; }
  if ((m = /^(you|a player|an opponent) sacrifices? (?:an? |another )(.+)$/.exec(e))) { const f = filterOf((/ another /.test(e) ? 'another ' : '') + m[2]); return f && [{ on: 'sacrifice', who: m[1] === 'you' ? 'you' : m[1] === 'a player' ? 'any' : 'opp', filter: f }]; }
  e = e.replace(/(?:is|are) put into (?:a graveyard|graveyards) from the battlefield$/, 'dies');
  if ((m = /^(~ or )?(one or more |another |an? )(.+?) (enters?|dies?|die|attacks?|deals? combat damage to (?:a player|an opponent))(?: the battlefield)?( under your control)?$/.exec(e))) {
    const f = filterOf(`${m[2] === 'another ' ? 'another ' : ''}${m[3]}${m[5] ?? ''}`); if (!f) return;
    const v = m[4], on: Event = v.startsWith('enter') ? 'enters' : v.startsWith('die') ? 'dies' : v.startsWith('attack') ? 'attacks' : 'hits';
    return [{ on, filter: f, ...(m[2].startsWith('one') ? { batch: true } : {}), ...(m[1] ? { also: true } : {}) }];
  }
  return moreEvents(e);
}

export function staticOf(line: string): Static[] | undefined {
  let s = line.trim().replace(/^[A-Z][\w' -]*? — /, ''), cond: Condition | undefined, m;
  if ((m = /^As long as (.+?), (.+)$/.exec(s))) { cond = conditionOf(m[1]); if (!cond) return; s = m[2]; } else if ((m = /^(.+?) as long as (.+?)\.$/.exec(s))) { cond = conditionOf(m[2]); if (!cond) return; s = `${m[1]}.`; }
  s = s.replace(/ during your turn\.$/, () => { cond = { is: 'yourTurn' }; return '.'; }).replace(/^During your turn, /, () => { cond = { is: 'yourTurn' }; return ''; });
  const more = cond ? { cond } : {};
  if ((m = /^Activated abilities of (.+? you control) cost \{(\d)\} less to activate\.(?: This effect can't reduce the mana in that cost to less than one mana\.)?$/.exec(s))) { const f = filterOf(m[1]); return f && [{ abate: { filter: f, n: +m[2] }, ...more }]; }
  s = s.replace(/^(Creatures you control) also (?=get|have)/, '$1 ');
  if ((m = /^Tap an untapped artifact you control: Add \{([WUBRGC])\}\.$/.exec(s))) return [{ smith: mask(m[1]), ...more }];
  switch (s) {
    case '~ attacks each combat if able.': return [{ self: true, keys: ['must attack'], ...more }];
    case 'If you casting or copying an instant or sorcery spell causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.': return [{ rule: 'again casts', ...more }];
    case "Permanents entering don't cause abilities of permanents your opponents control to trigger.": return [{ rule: 'mute', ...more }];
    case 'If an opponent would mill one or more cards, they mill that many cards plus four instead.': return [{ rule: 'mill4', ...more }];
    case 'While voting, you may vote an additional time.': return [{ rule: 'extraVote', ...more }];
    case 'If an opponent would mill one or more cards, they mill twice that many cards instead.': return [{ rule: 'mill2', ...more }];
    case "Creatures you control with power or toughness 1 or less can't be blocked.": return [{ filter: { types: ['creature'], who: 'you', maxPow: 1 }, keys: ['unblockable'], ...more }, { filter: { types: ['creature'], who: 'you', maxTough: 1 }, keys: ['unblockable'], ...more }];
    case 'If a land entering causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.': return [{ rule: 'again lands', ...more }];
    case 'If one or more +1/+1 counters would be put on a creature you control, twice that many +1/+1 counters are put on that creature instead.': case 'If one or more +1/+1 counters would be put on a creature you control, twice that many +1/+1 counters are put on it instead.': return [{ rule: 'counters2', ...more }];
    case 'If you tap a permanent for mana, it produces twice as much of that mana instead.': return [{ rule: 'twiceMana', ...more }];
    case 'If you tap a permanent for mana, it produces three times as much of that mana instead.': return [{ rule: 'thriceMana', ...more }];
    case 'If a source would deal damage to you or a permanent you control, prevent half that damage, rounded up.': return [{ dmg: { half: true }, ...more }];
    case 'Whenever you tap a permanent for {C}, add an additional {C}.': return [{ rule: 'wasteMana', ...more }];
    case "Each player can't cast more than one spell each turn.": return [{ rule: 'oneSpell', ...more }];
    case "Each player can't cast more than one noncreature spell each turn.": return [{ rule: 'oneNoncreature', ...more }];
    case "Your opponents can't cast spells from anywhere other than their hands.": return [{ rule: 'handOnly', ...more }];
    case "Activated abilities of creatures your opponents control can't be activated.": return [{ rule: 'stillBodies', ...more }];
    case 'If a creature an opponent controls would die, exile it instead.': return [{ rule: 'banish', ...more }];
    case 'Prevent all damage that would be dealt to attacking creatures you control.': return [{ rule: 'safeAttack', ...more }];
    case "Spells can't be countered.": return [{ rule: 'sureEvery', ...more }];
    case 'Players have no maximum hand size.': return [{ rule: 'handAll', ...more }];
    case 'If a permanent entering causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.': case 'If an artifact or creature entering causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.': return [{ rule: 'again enters', ...more }];
    case 'If a creature dying causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.': return [{ rule: 'again dies', ...more }];
    case 'If a creature attacking causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.': return [{ rule: 'again attacks', ...more }];
    case 'If one or more creature tokens would be created under your control, three times that many of those tokens are created instead.': return [{ rule: 'tokens3', ...more }];
    case 'Whenever you tap a land for mana, add one mana of any type that land produced.': return [{ rule: 'landMana', ...more }];
    case 'Whenever you tap a nonland permanent for mana, add one mana of any type that permanent produced.': return [{ rule: 'rockMana', ...more }];
    case 'You may cast spells from your hand without paying their mana costs.': return [{ rule: 'freeHand', ...more }];
    case "Each opponent can't draw more than one card each turn.": return [{ rule: 'oneDraw', ...more }];
    case 'If an opponent would lose life during your turn, they lose twice that much life instead.': return [{ rule: 'bleed2', ...more }];
    case 'You may activate abilities of creatures you control as though those creatures had haste.': return [{ rule: 'quickTap', ...more }];
    case 'If you would draw a card while your library has no cards in it, you win the game instead.': return [{ rule: 'emptyWin', ...more }];
    case 'Lands you control enter untapped.': return [{ rule: 'landsUp', ...more }];
    case 'Creatures you control have flying, first strike, vigilance, trample, haste, and protection from black and from red.': return [{ filter: { types: ['creature'], who: 'you' }, keys: ['flying', 'first strike', 'vigilance', 'trample', 'haste'], shelter: 12, ...more }];
    case 'Each creature you control gets +1/+0 for each time it has attacked this turn.': return [{ rule: 'swings', ...more }];
    case 'Each instant and sorcery card in your graveyard has flashback. The flashback cost is equal to that card\'s mana cost.': return [{ rule: 'flashAll', ...more }];
    case "Each opponent's maximum hand size is reduced by seven.": return [{ rule: 'smallHand', ...more }];
    case 'Creatures your opponents control have base toughness 1.': return [{ filter: { types: ['creature'], who: 'opp' }, baseT: 1, ...more }];
    case 'Each other creature you control enters with a number of additional +1/+1 counters on it equal to ~\'s toughness.': return [{ grow: { filter: { types: ['creature'], who: 'you', other: true }, n: { of: 'selfTough', times: 1 } }, ...more }];
    case 'During each of your turns, you may play a land and cast a permanent spell of each permanent type from your graveyard.': case 'you may play a land and cast a permanent spell of each permanent type from your graveyard.': return [{ rule: 'graveOfEach', ...more }, { rule: 'graveLands', ...more }];
    case 'nonland permanent cards in your graveyard have retrace.': case 'Nonland permanent cards in your graveyard have retrace.': return [{ rule: 'graveForLand', ...more }];
    case "Creatures you control with power 2 or less can't be blocked by creatures with power 3 or greater.": return [{ filter: { types: ['creature'], who: 'you', maxPow: 2 }, keys: ['dodge 3'], ...more }];
    case 'You may play lands from your graveyard.': return [{ rule: 'graveLands', ...more }];
    case 'You may play lands from the top of your library.': return [{ rule: 'topLands', ...more }];
    case "Creature spells you control can't be countered.": return [{ rule: 'sureBodies', ...more }];
    case "Spells you control can't be countered.": return [{ rule: 'sureAll', ...more }];
    case 'Each creature you control assigns combat damage equal to its toughness rather than its power.': return [{ rule: 'butts', ...more }];
    case 'If you would proliferate, proliferate twice instead.': return [{ rule: 'proliferate2', ...more }];
    case 'You have no maximum hand size.': return [{ rule: 'hand', ...more }];
    case 'Each player may play an additional land on each of their turns.': return [{ rule: 'landEach', ...more }];
    case 'You may play an additional land on each of your turns.': return [{ rule: 'land', ...more }];
    case "Your opponents can't gain life.": return [{ rule: 'noGain', ...more }];
    case "Players can't gain life.": return [{ rule: 'noGainAll', ...more }];
    case 'If you would gain life, you gain twice that much life instead.': return [{ rule: 'life2', ...more }];
    case 'If one or more tokens would be created under your control, twice that many of those tokens are created instead.': case 'If an effect would create one or more tokens under your control, it creates twice that many of those tokens instead.': return [{ rule: 'tokens2', ...more }];
  }
  if (/^If (?:one or more|a) \+1\/\+1 counters? would be put on (?:a|an artifact or) creature you control, (?:that many plus one|it gets that many plus one) \+1\/\+1 counters are put on (?:it|that creature) instead\.$/.test(s)) return [{ rule: 'counters1', ...more }];
  if ((m = /^~ (?:gets \+(\d+)\/\+(\d+)(?: and has (.+?))?|has (.+?))\.$/.exec(s))) { const keys = m[3] ?? m[4] ? keysOf(m[3] ?? m[4]) : []; return keys && [{ self: true, p: +(m[1] ?? 0), t: +(m[2] ?? 0), keys, ...more }]; }
  if ((m = /^~ gets \+(\d+)\/\+(\d+) for each (.+)\.$/.exec(s))) { const n = amountOf(m[3]); return n !== undefined && typeof n === 'object' ? [{ self: true, p: +m[1] ? { ...n, times: +m[1] } : 0, t: +m[2] ? { ...n, times: +m[2] } : 0, ...more }] : undefined; }
  if ((m = /^~ gets \+X\/\+(X|0), where X is (.+)\.$/.exec(s))) { const n = amountOf(m[2]); return n !== undefined && !(typeof n === 'object' && n.of === 'greatest') ? [{ self: true, p: n, t: m[1] === 'X' ? n : 0, ...more }] : undefined; }
  if ((m = /^~'s power and toughness are each equal to (.+)\.$/.exec(s))) { const n = amountOf(m[1]); return n !== undefined && !(typeof n === 'object' && /greatest|Power/.test(n.of)) ? [{ self: true, base: n, baseT: n }] : undefined; }
  if ((m = /^~'s power is equal to (.+)\.$/.exec(s))) { const n = amountOf(m[1]); return n !== undefined && !(typeof n === 'object' && /greatest|Power/.test(n.of)) ? [{ self: true, base: n }] : undefined; }
  if ((m = /^(.+?) can't be blocked\.$/.exec(s)) && m[1] !== '~') { const f = filterOf(m[1]); return f?.who === 'you' ? [{ filter: f, keys: ['unblockable'], ...more }] : undefined; }
  if ((m = /^((?:Other |All |Each )?.+?) attacks? each combat if able\.$/.exec(s))) { const f = filterOf(m[1].replace(/^(?:All|Each) /, '')); return f && [{ filter: f, keys: ['must attack'], ...more }]; }
  if (s === "~ doesn't untap during your untap step.") return [{ self: true, keys: ['stuck'], ...more }];
  if (s === '~ can block only creatures with flying.') return [{ self: true, keys: ['sky guard'], ...more }];
  if (s === '~ must be blocked if able.') return [{ self: true, keys: ['lure'], ...more }];
  if (s === '~ can attack only alone.') return [{ self: true, keys: ['attacks alone'], ...more }];
  if (s === "~ can't attack or block alone." || s === "~ can't attack alone.") return [{ self: true, keys: ['needs company'], ...more }];
  if ((m = /^~ can't be blocked by creatures with power (\d) or greater\.$/.exec(s))) return [{ self: true, keys: [`dodge ${m[1]}`], ...more }];
  if ((m = /^~ can't block creatures with power (\d) or greater\.$/.exec(s))) return [{ self: true, keys: [`timid ${m[1]}`], ...more }];
  if ((m = /^~ can't be blocked by (white|blue|black|red|green) creatures\.$/.exec(s))) return [{ self: true, keys: [`shun ${1 << COLOR.indexOf(m[1])}`], ...more }];
  if (s === "Creatures with power less than ~'s power can't block it.") return [{ self: true, keys: ['overawe'], ...more }];
  if ((m = /^~ can't be blocked except by creatures with flying( or reach)?\.$/.exec(s))) return [{ self: true, keys: [m[1] ? 'aloft' : 'alone aloft'], ...more }];
  if ((m = /^Affinity for (.+)$/.exec(s))) { const f = filterOf(m[1]); return f && [{ selfCheaper: { of: 'count', filter: { ...f, who: 'you' }, times: 1 } }]; }
  if (s === 'STORY LESS.') return [{ selfCheaper: { of: 'fullGraves', times: 3 } }];
  if (s === 'Undaunted') return [{ selfCheaper: { of: 'opponents', times: 1 } }];
  if ((m = /^For each \{([WUBRG])\} in a cost, you may pay 2 life rather than pay that mana\.$/.exec(s))) return [{ defile: mask(m[1]), allPips: true, ...more }];
  if ((m = /^(?:Each|All) (other )?(.+? you control(?: of the chosen type)?) enters? with (an|two|three) additional \+1\/\+1 counters? on it(?: for each (.+?))?\.$/.exec(s))) { const f = filterOf((m[1] ?? '') + m[2]), per = m[4] ? amountOf(m[4].replace(/ already control$/, ' control')) : num(m[3]); return f && per !== undefined && (typeof per === 'number' || m[3] === 'an') ? [{ grow: { filter: f, n: per }, ...more }] : undefined; }
  if (s === "~ can't be blocked.") return [{ self: true, keys: ['unblockable'], ...more }];
  if ((m = /^~ can't be blocked by creatures with power (\d) or less\.$/.exec(s))) return [{ self: true, keys: [`daunt ${m[1]}`], ...more }];
  if (s === "~ can't be blocked except by two or more creatures.") return [{ self: true, keys: ['menace'], ...more }];
  if ((m = /^~ can't (attack or block|attack|block) unless (.+)\.$/.exec(s))) { const of = conditionOf(m[2]); return of && [{ self: true, keys: [...(/attack/.test(m[1]) ? ['defender'] : []), ...(/block/.test(m[1]) ? ["can't block"] : [])], cond: { is: 'not', of } }]; }
  if ((m = /^(.+ you control(?: of the chosen type)?) gets? \+(\d)\/\+(\d) for each (.+)\.$/.exec(s))) { const f = filterOf(m[1]), n = amountOf(m[4]); if (f && n !== undefined && typeof n === 'object' && !/greatest|top|Power/.test(n.of)) return [{ filter: f, p: +m[2] ? { ...n, times: +m[2] } : 0, t: +m[3] ? { ...n, times: +m[3] } : 0, ...more }]; }
  if (s === "~ can't block.") return [{ self: true, keys: ["can't block"], ...more }];
  if ((m = /^(.+?) (?:gets?) \+(\d+)\/\+(\d+)(?: and ha(?:ve|s) (.+?))?\.$/.exec(s)) ?? (m = /^(.+?)( )?( )?ha(?:ve|s) (.+?)\.$/.exec(s))) { const f = filterOf(m[1].replace(/^(?:All|Each) /, '')), keys = m[4] ? keysOf(m[4]) : []; if (f?.subs?.some((t) => /^(?:All|Each|Enchanted|Equipped|Attacking|Blocking|Nontoken|Face|Creatures?|Tapped|Untapped|Fortified)$/.test(t))) return; if (f?.who === 'you' && keys && !(f.minPow || f.maxPow)) return [{ filter: f, p: +(m[2] ?? 0) || 0, t: +(m[3] ?? 0) || 0, keys, ...more }]; if (f && !f.who && f.subs && keys && !f.minPow && !f.maxPow) return [{ filter: { ...f, types: ['creature'] }, p: +(m[2] ?? 0) || 0, t: +(m[3] ?? 0) || 0, keys, ...more }]; if (f?.who || !/^(?:All|Each|Other) /.test(s)) return; }
  if ((m = /^(.+?) spells you cast cost \{(\d+)\} less to cast\.$/.exec(s))) { const f = m[1] === 'Spells' ? { types: ['card'] } : filterOf(m[1].replace(/^([A-Z][a-z]+)(?= (?:and|or|spells)|$| [a-z])/, (w) => (TYPES.includes(w.toLowerCase()) || COLOR.includes(w.toLowerCase()) || w === 'Colorless' || w === 'Legendary' || w === 'Noncreature' ? w.toLowerCase() : w))); return f ? [{ cheaper: { filter: f, n: +m[2] }, ...more }] : undefined; }
  if ((m = /^~ costs \{(\d+|X)\} less to cast(?: if (.+?)|, where X is (.+?))?\.$/.exec(s))) { const n = m[1] === 'X' ? (m[3] ? amountOf(m[3]) : undefined) : +m[1], when = m[2] ? conditionOf(m[2]) : undefined; return n === undefined || (m[2] && !when) ? undefined : [{ selfCheaper: n, ...(when ? { cond: when } : {}) }]; }
  if ((m = /^(.+?) spells you cast cost \{1\} less to cast for each (.+)\.$/.exec(s))) { const f = filterOf(m[1].toLowerCase()), n = amountOf(m[2]); return f && n !== undefined ? [{ cheaper: { filter: f, n }, ...more }] : undefined; }
  if ((m = /^(.+? )?[Ss]pells( your opponents cast)? cost \{(\d)\} more to cast\.$/.exec(s))) { const f = m[1] ? filterOf(m[1].trim().toLowerCase()) : { types: ['card'] }; return f && [{ dearer: { filter: f, n: +m[3], all: !m[2] }, ...more }]; }
  if ((m = /^(.+?) (?:your opponents control |played by your opponents )enter tapped\.$/.exec(s))) { const both = m[1] === 'Creatures and nonbasic lands', f = both ? { types: ['creature'] } : filterOf(m[1].toLowerCase()); return f && [{ arrive: f, ...more }, ...(both ? [{ arrive: { types: ['land'], basic: false }, ...more }] : [])]; }
  if (s === 'You may cast creature spells of the chosen type from the top of your library.') return [{ topCast: { types: ['creature'], chosen: true }, ...more }];
  if ((m = /^You may (play lands and )?cast (?:(.+?) )?spells from the top of your library\.$/.exec(s))) { const f = m[2] ? filterOf(m[2]) : { types: ['card'] }; return f && [{ topCast: f, ...more }, ...(m[1] ? [{ rule: 'topLands' as const, ...more }] : [])]; }
  if ((m = /^If (?:an?) ((?:white|blue|black|red|green) )?(source|creature)( you control)? would deal (combat |noncombat )?damage to (an opponent|an opponent or a permanent an opponent controls|a permanent or player), (?:it|that source) deals (double that damage|twice that much damage|triple that damage|that much damage plus (\d+))(?: to that (?:permanent or player|player or permanent|player))? instead\.$/.exec(s))) {
    return [{ dmg: { ...(m[7] ? { plus: +m[7] } : { times: m[6].startsWith('triple') ? 3 : 2 }), ...(m[4] ? { combat: m[4] === 'combat ' } : {}), ...(m[1] ? { colors: 1 << COLOR.indexOf(m[1].trim()) } : {}), ...(m[2] === 'creature' ? { creature: true } : {}), ...(m[3] ? {} : { any: true }), ...(m[5] === 'an opponent' ? {} : { perm: true }) }, ...more }];
  }
  if ((m = /^If a triggered ability of (?:an? )?(.+?) triggers, that ability triggers an additional time\.$/.exec(s))) { const f = filterOf(m[1]); return f?.who === 'you' ? [{ againOf: f, ...more }] : undefined; }
  if ((m = /^(.+? you control) have "\{T\}: Add (\{[WUBRGC]\}|one mana of any color)\."$/.exec(s))) { const f = filterOf(m[1]); return f && !(f.types.join() === 'land' && (f.subs || f.basic !== undefined)) ? [{ filter: f, tapFor: /any/.test(m[2]) ? 31 : mask(m[2]), ...more }] : undefined; }
  if ((m = /^Whenever you tap an? (Plains|Island|Swamp|Mountain|Forest) for mana, add an additional \{([WUBRG])\}\.$/.exec(s))) return [{ rich: { type: 1 << ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'].indexOf(m[1]), color: mask(m[2]) }, ...more }];
  if ((m = /^If one or more tokens would be created under your control, those tokens plus (an additional Food token|that many (.+?)) are created instead\.$/.exec(s))) { const t = m[2] ? tokenOf(m[2]) : undefined; return m[2] && !t ? undefined : [{ extraTokens: { each: !!m[2], ...(t ? { token: t.token } : {}) }, ...more }]; }
  if ((m = /^~'s toughness is equal to (.+)\.$/.exec(s))) { const n = amountOf(m[1]); return n !== undefined && !(typeof n === 'object' && /greatest|Power/.test(n.of)) ? [{ self: true, baseT: n }] : undefined; }
  if (s === 'You have hexproof.') return [{ rule: 'hexproof', ...more }];
  if (s === 'Skip your draw step.') return [{ rule: 'noDraw', ...more }];
  if ((m = /^If you would gain life, you gain that much life plus (\d) instead\.$/.exec(s))) return Array.from({ length: +m[1] }, () => ({ rule: 'lifePlus' as const, ...more }));
  if ((m = /^(?:All |Each )?(.+?) (?:gets?|have|has) (?:([+-])(\d+)\/([+-])(\d+)(?: and ha(?:ve|s) (.+?))?|(.+?))\.$/.exec(s)) && (/^(?:All|Each|Other) /.test(s) || /opponents? controls?/.test(m[1]))) { const f = filterOf(m[1]), keys = m[6] ?? m[7] ? keysOf(m[6] ?? m[7]) : []; if (f && f.who !== 'you' && keys) return [{ filter: f, p: +`${m[2] ?? ''}${m[3] ?? 0}`, t: +`${m[4] ?? ''}${m[5] ?? 0}`, keys, ...more }]; }
  if ((m = /^~ costs \{1\} less to cast for each (.+)\.$/.exec(s))) { const n = amountOf(m[1]); return n !== undefined && typeof n === 'object' ? [{ selfCheaper: n }] : undefined; }
  return;
}

/** "Counter target creature spell unless its controller pays {2}. Its controller loses 2 life." */
export function counterOf(s: string): { filter: Filter; tax?: number; taxOf?: Amount; to?: 'exile' | 'hand' | 'library'; then: Effect[] } | undefined {
  if (s === 'Counter target MINED spell.') return { filter: { types: ['card'], atMine: true }, then: [] };
  if (s === 'Counter target ATMINE spell.') return { filter: { types: ['instant'], either: 'Aura', atMine: true }, then: [] };
  const m0 = /^Counter target (AIMED|CROWDED) spell\.(?: (DEED \w+\.))?$/.exec(s); if (m0) return { filter: m0[1] === 'AIMED' ? { types: ['card'], aimedOne: true } : { types: ['instant', 'sorcery'], crowded: true }, then: m0[2] ? effectsOf(m0[2], { spell: true }) ?? [] : [] };
  if (s === 'Counter target ATYOU spell.') return { filter: { types: ['card'], atYou: true }, then: [] };
  s = countered(s);
  const m = /^Counter target (.+?)(?: unless its controller pays ((?:\{\d+\}|\{[WUBRG]\})+|\{X\}))?\.(?:\s+(.+))?$/s.exec(s.trim()); if (!m || / unless its controller pays /.test(m[1])) { const v = /^(Counter target .+? unless its controller pays) (?:\{X\}, where X is ([^.]+)|\{(\d)\} for each ([^.]+)|\{(\d)\} plus an additional \{(\d)\} for each ([^.]+))\.(.*)$/s.exec(s.trim()); if (!v) return; const each = v[4] ?? v[7] ?? '', of = amountOf(v[2] ?? `the number of ${each}`) ?? amountOf(`the number of ${each.replace(/^((?:[a-z]+ )*[A-Za-z]+)(?= (?:in|you|on|among)\b)/, (w) => (w.endsWith('s') ? w : w.endsWith('y') ? `${w.slice(0, -1)}ies` : `${w}s`))}`), base = of !== undefined && counterOf(`${v[1]} {1}.${v[8]}`); if (!base || typeof of !== 'object') return; const k = +(v[3] ?? v[6] ?? 1); return { ...base, taxOf: { ...of, times: of.times * k, plus: (of.plus ?? 0) * k + +(v[5] ?? 0) } }; }
  let kind = m[1].replace(/(?:,? (?:or|and\/or)|,) (?:target )?(?:activated or triggered ability|(?:activated|triggered) ability|ability|activated ability, or triggered ability)$/g, '').replace(/, activated ability$/, '').replace(/ or ability(?= that targets)/, '').replace(/ that targets (?:you or )?(?:only )?(?:a single |an? )?(?:creature|permanent|creature or player|nontoken creature|creature or planeswalker)(?: you control)?$/, '?').replace(/ (?:that targets|from) .+$/, '!'), to: 'exile' | 'hand' | 'library' | undefined, rest = m[3] ?? '';
  const aims = kind.includes('?'); if (/!|ability/.test(kind)) return; const tax = m[2] === '{X}' ? -1 : m[2] ? [...m[2].matchAll(/\{(\d+|.)\}/g)].reduce((n, x) => n + (/\d/.test(x[1]) ? +x[1] : 1), 0) : 0;
  rest = rest.replace(/^If that spell is countered this way, (exile it instead of putting it into its owner's graveyard|put it into its owner's hand instead of into that player's graveyard|put it on (?:the )?(?:top|top or bottom|bottom) of its owner's library instead of (?:into that player's graveyard|putting it into that player's graveyard))\.\s*/, (_, w: string) => { to = w.startsWith('exile') ? 'exile' : /hand/.test(w) ? 'hand' : 'library'; return ''; });
  if (aims) kind = kind.replace('?', '');
  const filter = /^(?:spell|spells)$/.test(kind) ? { types: ['card'] } : filterOf(kind.replace(/ ?spell$/, '').replace('noncreature, nonland', 'noncreature nonland')), then = rest ? effectsOf(rest, { spell: true }) : []; kind = '';
  if (filter?.maxX) return;
  return filter && then ? { filter: aims ? { ...filter, aims: true } : filter, ...(tax ? { tax } : {}), ...(to ? { to } : {}), then } : undefined;
}
const NAMES = /[.*+?^${}()|[\]\\]/g;
/** The rules text with reminders gone, and every way a card names itself as "~". */
export function plain(c: Card): string {
  let s = c.text.replace(/\s?\([^()]*\)/g, '').replace(/’/g, "'");
  const names = [c.name]; if (/Legendary/.test(c.type)) { const first = c.name.split(',')[0]; names.push(first, first.split(' of the ')[0], first.split(' the ')[0]); const of = first.split(' of ')[0]; if (/ /.test(of) || of.length > 5) names.push(of); const w = first.split(' ')[0]; if (w.length > 3 && !((/Creature/.test(c.type) ? c.type : '').split('—')[1] ?? '').split(/\s+/).includes(w) && !/^(?:Lady|Lord|King|Queen|Captain|Doctor|Mount|Professor|General|Flash)$/.test(w)) names.push(w); const all = first.split(' '); if (all.length > 2 && /^(?:Captain|Doctor|Professor|General|King|Queen|Lord|Lady|Commander|Agent|Sergeant)$/.test(w)) names.push(`${w} ${all[all.length - 1]}`); }
  for (const n of new Set(names)) if (n.length > 2 || /^[A-Z]{2}$/.test(n)) s = s.replace(new RegExp(`(?<![\\w'-])${n.replace(NAMES, '\\$&')}(?![\\w-])`, 'g'), '~');
  return s.replace(/\b[Tt]his (?:creature|artifact|enchantment|land|Equipment|Aura|permanent|token|Vehicle|Saga|Class|Case|Spacecraft|Planet|Room|Siege|spell|planeswalker|card)\b/g, '~').split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
}

/** A Class: each level adds to what the ones before it gave. */
function levels(c: Card): Script {
  const parts: { cost?: Cost; lines: string[] }[] = [{ lines: [] }], unread: string[] = [];
  for (const l of plain(c).replace(/\u2060/g, '').split('\n')) { const m = /^((?:\{[^}]+\})+): Level \d$/.exec(l); if (m) { const cost = costOf(m[1]); if (!cost) unread.push(l); parts.push({ cost, lines: [] }); } else parts[parts.length - 1].lines.push(l); }
  const made = parts.map(({ cost, lines }) => {
    const gain: Effect[] = [], rest = lines.filter((l) => { const m = /^When ~ becomes level \d, (.+)$/.exec(/becomes level|^You may play cards exiled with ~, and/.test(l) ? tidier8(l, c).replace(/\u2060/g, '').trim() : l), e = m && effectsOf(m[1][0].toUpperCase() + m[1].slice(1)); if (e) gain.push(...e); return !e; });
    const s = read({ ...c, type: 'Enchantment', text: rest.join('\n') }); unread.push(...s.unread); return { cost, gain, s };
  });
  // From the top level down, so that each one knows the next.
  let next: Script['next'];
  for (let i = made.length - 1; i >= 0; i--) {
    const upTo = made.slice(0, i + 1).map((x) => x.s), prog: Script = { ...made[0].s, triggers: upTo.flatMap((x) => x.triggers), actives: upTo.flatMap((x) => x.actives), statics: upTo.flatMap((x) => x.statics), ...(next ? { next } : {}), unread };
    if (!i) return prog;
    next = { cost: made[i].cost ?? { needs: [], mana: 99 }, prog, gain: made[i].gain };
  }
  return made[0].s;
}
/** Everything the reader makes of one card face. `unread` lists the lines it couldn't take in. */
/** A token named after the card that makes it, under the card's own name. */
function christen(x: unknown, name: string): void { if (Array.isArray(x)) for (const y of x) christen(y, name); else if (x && typeof x === 'object') { const o = x as Record<string, unknown>; for (const k in o) if (k === 'token') { const t = o[k] as Piece; if (t?.name?.includes('~')) o[k] = { ...t, name: t.name.replace('~', name) }; } else christen(o[k], name); } }
/** The card being read, for notes about simplifications made along the way. */
let reading8: string | undefined, strict8 = false;
/** Modes read for a chooser that needs every one of them. */
function wholeModes<T>(go: () => T): T { const was = strict8; strict8 = true; try { return go(); } finally { strict8 = was; } }
export function read(c: Card): Script { reading8 = c.name; const out = readAll(c); reading8 = undefined; { const held = c.text.split('\n').find((l) => / remains tapped/.test(l)); if (held) out.held = held.replace(new RegExp(c.name.split(' // ')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), '~').replace(/\bthis (?:creature|artifact|permanent|enchantment|land)\b/g, '~').replace(/^\w[^—\n]* — /, '').replace(/^\{[^:\n]*: /, '').replace(/^Whenever [^,\n]*, /, ''); } if (/waterbend/i.test(c.text)) out.water = true; if (/named|token/.test(c.text)) christen([out.spell, out.triggers, out.actives, out.loyalty, out.chapters], c.name.split(',')[0]); return out; }
function readAll(c: Card): Script {
  if (/\bClass\b/.test(c.type)) return levels(c);
  const gated = gates(c); if (gated) return gated;
  const spell = /\b(?:Instant|Sorcery)\b/.test(c.type), out: Script = { triggers: [], actives: [], statics: [], spell: [], loyalty: [], keywords: [], x: (c.mana.match(/\{X\}/g) ?? []).length, unread: [] };
  // Modes belong to the line above them.
  const lines: string[] = []; const smooth = (t: string) => plainer(tidy(tidier(tidier6(tidier7(t, c), c), c), c), c); let whole = smooth(plain(c)); { const said = tidier8(whole, c); if (said !== whole) whole = smooth(said); if (/^LOOSE\.$/m.test(whole)) { whole = whole.replace(/^LOOSE\.\n?/gm, '').replace(/^Enchant [^\n.]*\n?/m, ''); c = { ...c, type: c.type.replace(/ — .*$/, '') }; out.loose = true; } { const m = /^SIZE (\d+)\/(\d+)\.$/m.exec(whole); if (m) { whole = whole.replace(/^SIZE [^\n]*\n?/m, ''); out.size = { p: +m[1], t: +m[2] }; } } if (/^ANYX\.$/m.test(whole)) { whole = whole.replace(/^ANYX\.\n?/gm, ''); out.x = 0; } }
  for (const l of whole.split('\n')) if (l.startsWith('•') && lines.length) lines[lines.length - 1] += `\n${l}`; else { const mix = /^(.+?), (protection from (?:white|blue|black|red|green)(?:,? and from (?:white|blue|black|red|green))?)$/i.exec(l); const lent = /^(Equipped|Enchanted) creature (?:(gets \S+)(?: and has (.+?),?)? and |has )?(?:has )?"(?:Whenever|When) (?:~|this creature) (attacks|dies|deals combat damage to a player), ([^~"]+)"$/.exec(l), pair = /^(As ~ enters, choose a creature type\.) (~ enters with .+)$/.exec(l);
    if (mix && keysOf(mix[1])) lines.push(mix[1], mix[2]);
    else if (lent && !/\b(?:it|its)\b/.test(lent[5])) { if (lent[2]) lines.push(`${lent[1]} creature ${lent[2]}${lent[3] ? ` and has ${lent[3]}` : ''}.`); lines.push(`Whenever ${lent[1].toLowerCase()} creature ${lent[4]}, ${lent[5]}`); }
    else if (pair) lines.push(pair[1], pair[2]); else lines.push(l); }
  const text: string[] = [];
  for (const l of lines) {
    let m;
    if ((m = /^(?:If ~ was kicked, it enters with|~ enters with) (an?|one|two|three|four|five|six|eight) \+1\/\+1 counters? on it(?: if it was kicked)?( and with ([a-z ]+))?\.$/.exec(l)) && /kicked/.test(l)) { out.countersIf = { n: num(m[1]), cond: { is: 'kicked' } }; if (m[3] && keysOf(m[3])) out.statics.push({ self: true, keys: keysOf(m[3])!, cond: { is: 'kicked' } }); continue; }
    if (/^~ enters with an? \+1\/\+1 counter on it for each time it was kicked\.$/.test(l)) { out.counters = { of: 'kicks', times: 1 }; continue; }
    if (!l || NOTHING.test(l)) continue;
    if (spell && (m = /^When MUGGED, (DEED \w+\.)$/.exec(l))) { const e = effectsOf(m[1]); if (e) { out.triggers.push({ on: 'mugged', self: true, grave: true, effects: e } as Trigger); continue; } }
    if ((m = /^When you cycle ~, (.+)$/.exec(l))) { const e = effectsOf(m[1][0].toUpperCase() + m[1].slice(1)); if (e) { out.triggers.push({ on: 'cycled', self: true, effects: e }); continue; } }
    const keys = keysOf(l.replace(/\.$/, '')); if (keys) { for (const k of keys) if (k === 'undying') out.persist = 'plus'; else if (k === 'persist') out.persist = 'minus'; else out.keywords.push(k); continue; }
    if (more(l, out, c) || lines3(l, out, c) || lines4(l, out, c) || lines5(l, out, c) || lines6(l, out, c) || lines7(l, out, c) || lines8(l, out, c)) continue;
    if (/^You may cast ~ from your graveyard using its blitz ability\.$/.test(l)) { const b = (c.text ?? '').split('\n').map((x) => wayOf(x.replace(/ \([^)]*\)$/, ''), costOf)).find((x) => x?.k === 'blitz'); if (b) { (out.ways ??= []).push({ ...b, grave: true }); continue; } }
    if (l === 'ASMOR WAY.') { (out.ways ??= []).push({ k: 'spectacle', cost: costOf('{B/R}')!, tossed: true }); continue; }
    { const w = wayOf(l, costOf); if (w) { (out.ways ??= []).push(w); continue; } }
    if (l === 'Flash' || DECLINED.test(l)) continue;
    if (l === 'ARIXMETHES.') { out.sleeps = { cond: { is: 'not', of: { is: 'tally', min: 1 } } }; continue; }
    if (l === 'ARVINOX SLEEPS.') { out.sleeps = { cond: { is: 'control', filter: { types: ['permanent'], who: 'you', foreign: true }, min: 3 } }; continue; }
    if (l === 'THRONE DRAW.') { out.actives.push({ tinted: true, cost: { needs: [], mana: 3, tap: true }, effects: [{ do: 'draw', n: 2, who: 'you' }] }); continue; }
    if (l === 'CHEAP LEGEND.') { out.statics.push({ selfCheaper: 2, cond: { is: 'aimable', filter: { types: ['creature'], who: 'you', legendary: true } } }); continue; }
    if (l === 'HAWKEYE.') { out.triggers.push({ on: 'cast', who: 'you', filter: { types: ['card'] }, aims: 'any', effects: [{ do: 'counters', n: 1, on: 'self' }, { do: 'scry', n: 1 }] }); continue; }
    { const d = /^DUSK( GRAVE)?: (.+)$/s.exec(l), e = d && effectsOf(d[2].replace(/\u2060/g, '')); if (d && e) { out.triggers.push({ on: 'dusk', who: 'any', ...(d[1] ? { grave: true } : {}), effects: e }); continue; } }
    { const e = /^SPREE COUNTER ((?:\{[^}]+\})+)(?: TAX (\d))?\.$/.exec(l), cost = e && costOf(e[1]); if (e && cost) { out.spree = 'some'; out.counter = { filter: { types: ['card'] }, or: true, ...(e[2] ? { tax: +e[2] } : {}) }; out.spreeMore = { needs: cost.needs, mana: cost.mana }; continue; } }
    if ((m = /^HAND COUNTER ([^:]+): (.+)$/.exec(l))) { const cost = costOf(m[1]), stop = counterOf(m[2]); if (cost && stop) { out.actives.push({ cost, effects: stop.then, from: 'hand', counter: { filter: stop.filter, ...(stop.tax ? { tax: stop.tax } : {}) } }); continue; } }
    if (l === 'HOGAAK.') { out.noMana = true; for (const from of ['hand', 'grave', 'command'] as const) out.actives.push({ from, cost: { needs: [], mana: 0 }, effects: [{ do: 'deed', k: 'hogaak' }], ...(from === 'grave' ? { timing: undefined } : {}) }); continue; }
    if (l === 'WARD POISON.') { out.wardPoison = 5; continue; } if (l === 'FONT.') { out.triggers.push({ on: 'lifepaid', who: 'you', effects: [{ do: 'deed', k: 'fontpay' }] }); continue; }
    if (l === 'TINDER.') { out.actives.push({ cost: { needs: [8], mana: 1, sacSelf: true }, effects: [{ do: 'damage', n: 2, to: { target: { types: ['creature'], who: 'opp', attacking: true, faced: true }, upTo: 1, optional: false } }] }); continue; }
    if (l === 'LABYRINTH.') { out.actives.push({ cost: { needs: [], mana: 4, tap: true }, effects: [{ do: 'pump', p: 0, t: 0, keys: ['harmless', 'unhurt'], on: { target: { types: ['creature'], who: 'opp', fighting: true }, upTo: 1, optional: false } }] }); continue; }
    if (l === 'GRAVE ONLY.') { out.recast = true; out.graveOnly = true; continue; }
    if (l === 'ROCCO FEED.') { out.triggers.push({ on: 'exilePlay', who: 'any', effects: [{ do: 'deed', k: 'roccofeed' }] }); continue; }
    if (l === 'GIDEON PING.') { out.triggers.push({ on: 'loyal', who: 'opp', effects: [{ do: 'deed', k: 'gideonping' }] }); continue; }
    if (l === 'SYMBIOTE.') { out.triggers.push({ on: 'mutates', who: 'you', effects: [{ do: 'deed', k: 'b_symb' }] }); continue; }
    if (l === 'NATURAL TOP.') { out.triggers.push({ on: 'maxed', who: 'you', effects: [{ do: 'draw', n: 1, who: 'you' }] }); continue; }
    if (l === 'TEAMED HILL.') { out.triggers.push({ on: 'teamed', self: true, effects: [{ do: 'deed', k: 'teamedhill' }] }); continue; }
    if (l === 'SNEAKED IN.') { out.triggers.push({ on: 'ninja', self: true, effects: [{ do: 'deed', k: 'sneakedin' }] }); continue; }
    if (/^VOTED \w+\.$/.test(l)) { out.triggers.push({ on: 'voted', who: 'any', effects: [{ do: 'deed', k: l.slice(6, -1) }] }); continue; }
    if (/^TRADE [A-Z]+ \d\.$/.test(l)) { const [, k, n] = l.slice(0, -1).split(' '); out.trade = { k: k as 'BARGAIN' | 'COUNTERS' | 'ARTIFACT', n: +n }; continue; }
    if (l.startsWith('UNVEIL ')) { const c = counterOf(l.slice(7)); if (c) out.unveil = { filter: c.filter, tax: c.tax, then: c.then }; else out.unread.push(l); continue; }
    if (l === 'AMBITIOUS.') { out.counters = { of: 'ambitious', times: 1 } as Amount; continue; }
    if (l === 'ROUSING.') { const d = (k: string): Effect[] => [{ do: 'deed', k }]; out.triggers.push({ on: 'enters', self: true, effects: d('k_rouse') }, { on: 'enters', filter: { types: ['land', 'artifact', 'enchantment'] }, effects: d('k_rouse') }, { on: 'upkeep', who: 'any', effects: d('k_rouse') }, { on: 'left', self: true, effects: d('k_unrouse') }); continue; }
    if (l === 'PHOENIX.') { out.actives.push({ from: 'grave', cost: { needs: [8], mana: 1 }, effects: [{ do: 'deed', k: 'k_phoenix' }] }); continue; }
    if (l === 'NECROLOGIA.') { out.actives.push({ from: 'hand', timing: 'end', cost: { needs: [4, 4], mana: 5 }, effects: [{ do: 'deed', k: 'k_necro' }] }); continue; }
    if (l === 'SUPERION.') { out.noMana = true; out.actives.push({ from: 'hand', cost: { needs: [], mana: 0 }, effects: [{ do: 'deed', k: 'k_superion' }] }); continue; }
    if (l === 'SAHIR TOLL.') { out.triggers.push({ eminent: true, on: 'upkeep', who: 'you', effects: [{ do: 'deed', k: 'k_sahirtoll' }] }); continue; }
    if (/^WORN \w+\.$/.test(l)) { const k = l.slice(5, -1), un: Effect[] = [{ do: 'deed', k: 'k_unshape' }]; out.triggers.push({ on: 'worn', self: true, effects: [{ do: 'deed', k }] }, { on: 'upkeep', who: 'any', effects: un }, { on: 'end', who: 'any', effects: un }, { on: 'left', self: true, effects: un }); continue; }
    if (/^TURNED \w+\.$/.test(l)) { out.triggers.push({ on: 'changed', who: 'you', effects: [{ do: 'deed', k: l.slice(7, -1) }] }); continue; }
    if (l === 'STARTLED.') { out.actives.push({ from: 'grave', cost: { needs: [2, 2], mana: 5 }, effects: [{ do: 'deed', k: 'l_startled' }] }); continue; }
    if (l === 'LIBRARIED.') { out.triggers.push({ on: 'libraried', who: 'any', effects: [{ do: 'deed', k: 'm_tucked' }] }); continue; }
    if (l === 'FORAGED.') { out.triggers.push({ on: 'foraged', who: 'you', effects: [{ do: 'deed', k: 'm_foraged' }] }); continue; }
    if (l === 'DOYEN.') { out.triggers.push({ on: 'maims', who: 'you', filter: { types: ['creature'] }, effects: [{ do: 'deed', k: 'm_doyen' }] }); continue; }
    if (l === 'ALTERED.') { const un: Effect[] = [{ do: 'deed', k: 'k_unshape' }]; out.triggers.push({ on: 'enters', self: true, effects: [{ do: 'deed', k: 'm_alter' }] }, { on: 'upkeep', who: 'any', effects: un }, { on: 'left', self: true, effects: un }); continue; }
    if (l === 'ENERGY FIELD.') { out.statics.push({ rule: 'field7' } as Static); out.triggers.push({ on: 'interred', who: 'you', filter: { types: ['card'] }, effects: [{ do: 'sacSelf' } as unknown as Effect] }); continue; }
    if (l === 'TOSSED.') { out.tossed = true; continue; }
    if (l === 'THWARTED.') { out.triggers.push({ on: 'thwarted', who: 'you', effects: [{ do: 'draw', n: 1, who: 'you' } as Effect] }); continue; }
    if (l === 'DELVER.') { out.statics.push({ rule: 'rooms', cond: conditionOf('you control a commander')! } as Static); continue; }
    if (l === 'DISCOVERY.') { out.statics.push({ selfCheaper: { of: 'theirSpells', times: 1 } } as Static); continue; }
    if (l === 'BOOKWURM.') { out.actives.push({ from: 'grave', cost: { needs: [16], mana: 3 }, effects: [{ do: 'deed', k: 'q_bookwurm' }] as Effect[] }); continue; }
    if (l === 'PROCTOR POTENTIAL.') { out.actives.push({ from: 'grave', cost: { needs: [1, 2], mana: 2 }, effects: [{ do: 'selfField' }, { do: 'mark', key: 'finality', on: 'made' }] as Effect[], cond: { is: 'tidied' } }); continue; }
    if (l === 'BARRAGE.') { out.actives.push({ from: 'grave', cost: { needs: [8, 8], mana: 5 }, effects: [{ do: 'selfHand' }] as Effect[], cond: conditionOf('you attacked this turn')! }); continue; }
    if (l === 'HAMMER.') { out.actives.push({ from: 'grave', cost: { needs: [8, 8, 8], mana: 5 }, effects: [{ do: 'selfHand' }] as Effect[], timing: 'upkeep' }); continue; }
    if (l === 'EVEN SCORE.') { out.statics.push({ rule: 'evenScore', selfCheaper: 3, cond: { is: 'outdrawn' } } as Static); continue; }
    if (l === 'FONT OF MAGIC.') { out.statics.push({ cheaper: { filter: { types: ['instant', 'sorcery'] }, n: { of: 'taxed', times: 1 } } } as Static); continue; }
    if (l === 'SAGA WATCH.') { out.triggers.push({ on: 'lored', who: 'you', effects: [{ do: 'deed', k: 'sagawatch' }] }); continue; }
    if (l === 'MINOTAUR LOSS.') { out.triggers.push({ on: 'flopped', who: 'you', effects: [{ do: 'deed', k: 'minoloss' }] }); continue; }
    if (l === 'INQUISITOR.') { out.triggers.push({ on: 'changed', who: 'you', effects: [{ do: 'deed', k: 'inquisit' }] }); continue; }
    if (l === 'NEERDIV.') { out.triggers.push({ on: 'used', who: 'you', effects: [{ do: 'deed', k: 'neerdivuse' }] }); continue; }
    if (l === 'FELL ONLY.') { if (out.clone) out.clone = { ...out.clone, fell: true }; else out.unread.push(l); continue; }
    if (l === 'SIDAR.') { out.triggers.push({ eminent: true, on: 'youAttack', who: 'you', filter: { types: ['permanent'], subs: ['Knight'] }, batch: true, effects: [{ do: 'draw', n: 1, who: 'you' }, { do: 'discard', n: 1, who: 'you' }] }); continue; }
    if (l === 'HYDRO.') { out.sleeps = { cond: { is: 'yourTurn' } }; (out.yields ??= []).push({ colors: 2, amount: 1, tap: true, cost: 0, cond: { is: 'not', of: { is: 'yourTurn' } } }); continue; }
    if ((m = /^As long as your devotion to (white|blue|black|red|green)(?: and (white|blue|black|red|green))? is less than (\w+), ~ isn't a creature\.$/.exec(l))) { out.sleeps = { colors: [m[1], m[2]].reduce((n, x) => (x ? n | (1 << COLOR.indexOf(x)) : n), 0), min: num(m[3]) }; continue; }
    if ((m = /^Crew (\d+)$/.exec(l))) { out.crew = +m[1]; continue; }
    if (l === 'Daybound' || l === 'Nightbound') { out.day = l === 'Daybound' ? 'day' : 'night'; continue; }
    if (l === 'Ascend') continue;
    if (/^When ~ dies, if it was a creature, return it to the battlefield under its owner's control\. It's an enchantment\.$/.test(l)) { out.endures = true; continue; }
    if (l === 'STONE TROLLS.') { out.endures = 'artifact'; continue; }
    if ((m = /^Sacrifice ~: Add ((?:\{C\})+|\{[WUBRG]\}|one mana of any color)\.$/.exec(l)) && /Creature/.test(c.type)) { out.burst = { colors: /any/.test(m[1]) ? 31 : mask(m[1]), amount: /any/.test(m[1]) ? 1 : (m[1].match(/\{/g) ?? []).length }; continue; }
    if ((m = /^(Equipped|Enchanted) creature (?:gets \+(\d+)\/\+(\d+) and )?has (?:([a-z, ]+?),? and )?"Whenever ~ deals (?:combat )?damage to (?:a player|an opponent), (.+)"$/.exec(l))) {
      const e = effectsOf(m[5][0].toUpperCase() + m[5].slice(1)), k = m[4] ? keysOf(m[4]) : [];
      if (e && k && !/"self"|"that"/.test(JSON.stringify(e))) { const w = (out.wear ??= { p: 0, t: 0, keys: [], equip: 0 }); w.p += +(m[2] ?? 0); w.t += +(m[3] ?? 0); w.keys.push(...k); out.triggers.push({ on: 'wearerHits', effects: e }); continue; }
    }
    if (/Aura/.test(c.type) && (m = /^Enchanted creature (?:loses all abilities and is|is) an? (.+?) (?:creature )?with base power and toughness (\d+)\/(\d+)(?:(?: and has (indestructible|defender|haste))?, and it loses all other abilities, card types, and creature types)?\.$/.exec(l)) && /loses all/.test(l)) {
      out.curse = true; (out.wear ??= { p: 0, t: 0, keys: [], equip: 0 }); out.become = { p: +m[2], t: +m[3], type: single(/([A-Z][a-z]+)/.exec(m[1])?.[1] ?? 'Creature'), text: m[4] ?? '' }; continue;
    }
    if ((m = /^Protection from ([A-Z][a-z]+s)(?: and from ([A-Z][a-z]+s))?$/.exec(l))) { out.immuneTo = [m[1], m[2]].filter(Boolean).map(single); continue; }
    if ((m = /^You may have ~ enter as a copy of (?:any|a|another) (creature|artifact|artifact or creature|enchantment|artifact or enchantment|nonland permanent|creature you control|other creature)(?: on the battlefield)?\.$/.exec(l))) { const f = filterOf(m[1]); if (f) { out.clone = f; continue; } }
    if (/^When ~ is put into a graveyard from anywhere, (?:its owner shuffles|shuffle) their graveyard into their library\.$/.test(l)) { out.bury = 'all'; continue; }
    if (/^(?:If ~ would be put into a graveyard from anywhere, reveal ~ and shuffle it into its owner's library instead|When ~ is put into a graveyard from anywhere, shuffle it into its owner's library)\.$/.test(l)) { out.bury = 'self'; continue; }
    if ((m = /^Ward—Discard (a|two) cards?\.$/.exec(l))) { out.wardDiscard = num(m[1]); continue; }
    if ((m = /^Ward—Sacrifice (a|two|three) (?:nonland )?permanents?\.$/.exec(l))) { out.wardSac = num(m[1]); continue; }
    if (/Aura/.test(c.type) && (m = /^Enchanted creature (?:gets -(\d+)\/-(\d+)(?: and (can't (?:attack or )?block))?|(can't attack or block|can't attack|can't block)(, and its activated abilities can't be activated)?|(doesn't untap during its controller's untap step))\.$/.exec(l))) { const w = (out.wear ??= { p: 0, t: 0, keys: [], equip: 0 }), no = m[3] ?? m[4] ?? ''; w.p -= +(m[1] ?? 0); w.t -= +(m[2] ?? 0); if (/attack/.test(no)) w.keys.push("can't attack"); if (/block/.test(no)) w.keys.push("can't block"); if (m[5]) w.keys.push("can't act"); if (m[6]) w.keys.push('frozen'); out.curse = true; continue; }
    if (/^When ~ enters, tap enchanted creature\.$/.test(l)) { out.curseTap = true; continue; }
    if ((m = /^Equipped creature (?:gets \+(\d+)\/\+(\d+) and )?has protection from (white|blue|black|red|green)(?: and from (white|blue|black|red|green))?\.$/.exec(l))) { const w = (out.wear ??= { p: 0, t: 0, keys: [], equip: 0 }); w.p += +(m[1] ?? 0); w.t += +(m[2] ?? 0); w.immune = [m[3], m[4]].reduce((n, x) => (x ? n | (1 << COLOR.indexOf(x)) : n), 0); continue; }
    if (l === 'Delve' || l === 'Convoke' || l === 'Improvise') { out.help = l === 'Delve' ? 'delve' : l === 'Convoke' ? 'convoke' : 'improvise'; continue; }
    if (l === 'Storm') { out.storm = true; continue; }
    if (/^As ~ enters, choose a creature type\.$/.test(l)) { out.choose = 'type'; continue; }
    if (/^~ enters tapped\. As it enters, choose a color other than \w+\.$/.test(l)) { out.choose = 'color'; out.tapped = true; continue; }
    if (/^As ~ enters, choose a color\.$/.test(l)) { out.choose = 'color'; continue; }
    if (/^~ enters tapped\. As it enters, choose a color\.$/.test(l)) { out.choose = 'color'; out.tapped = true; continue; }
    if (/^Enchant (?:creature(?: you control)?)$/.test(l)) { out.aura = true; continue; }
    if (/^Enchant (?:player|opponent)$/.test(l)) { out.prey = true; continue; }
    if ((m = /^Enchant (.+)$/.exec(l)) && /Aura/.test(c.type)) { const f = enchants(m[1]); if (f) { out.aura = true; out.onto = f; if (f.who === 'opp') out.curse = true; continue; } }
    if (/^Equip (?:legendary creature|[A-Z][a-z]+(?: or [A-Z][a-z]+)?|commander|.+?creature) (?:\{[^}]+\})+$/.test(l) && /^Equip (?:\{[^}]+\})+$/m.test(plain(c))) continue;
    if ((m = /^((?:VI|IV|V|I{1,3})(?:, (?:VI|IV|V|I{1,3}))*) — (?:[A-Z][\w' ]+ — )?(.+)$/s.exec(l)) && /Saga/.test(c.type)) { const e = effectsOf(m[2]); if (e) { for (const r of m[1].split(', ')) (out.chapters ??= [])[['I', 'II', 'III', 'IV', 'V', 'VI'].indexOf(r)] = e; continue; } out.unread.push(l); continue; }
    if ((m = /^[Pp]rotection from (white|blue|black|red|green)(?: and from (white|blue|black|red|green))?$/.exec(l))) { out.immune = (out.immune ?? 0) | [m[1], m[2]].reduce((n, x) => (x ? n | (1 << COLOR.indexOf(x)) : n), 0); continue; }
    // Several keywords on a line, some with costs of their own.
    const parts = l.split(/, (?=[a-z]|[A-Z])/); if (parts.length <= 5 && parts.every((k) => word(k, out, false))) { parts.forEach((k) => word(k, out, true)); continue; }
    if (/^SAC LESS /.test(l)) { out.statics.push({ sacless: l.slice(9, -1) as 'creature', selfCheaper: { of: 'expend', times: 1 } }); continue; }
    if (l === 'When you cast ~, DEED sacless.') { out.spell.unshift({ do: 'deed', k: 'sacless' }); continue; }
    if (l === 'STORY LESS.') { out.statics.push({ selfCheaper: { of: 'fullGraves', times: 3 } }); continue; }
    if (l === 'Affinity for artifacts') { out.statics.push({ selfCheaper: { of: 'count', filter: { types: ['artifact'], who: 'you' }, times: 1 } }); continue; }
    if (/^~ can't be countered\.$/.test(l)) { out.sure = true; continue; }
    if ((m = /^(?:[A-Z][a-z]+ — )?~ enters with an? \+1\/\+1 counter on it if (.+)\.$/.exec(l))) { const cond = conditionOf(m[1]); if (cond) { out.countersIf = { n: 1, cond }; continue; } }
    if ((m = /^\{T\}(?:, Pay 1 life)?: Add (.+?)\.( ~ deals 1 damage to you\.)?$/.exec(l)) && (/Pay 1 life/.test(l) || m[2]) && /^(?:one mana of any color|\{[WUBRG]\}(?: or \{[WUBRG]\})?)$/.test(m[1])) { out.pain = /any/.test(m[1]) ? 31 : mask(m[1]); continue; }
    if ((m = /^Eminence — As long as ~ is in the command zone or on the battlefield, other (\w+) spells you cast cost \{(\d)\} less to cast\.$/.exec(l))) { const f = filterOf(m[1]); if (f) { out.statics.push({ eminent: true, cheaper: { filter: f, n: +m[2] } }); continue; } }
    if ((m = /^As an additional cost to cast (white|blue|black|red|green) permanent spells, you may pay 2 life\. Those spells cost \{[WUBRG]\} less to cast if you paid life this way\. This effect reduces only the amount of \w+ mana you pay\.$/.exec(l))) { out.statics.push({ defile: 1 << COLOR.indexOf(m[1]) }); continue; }
    if ((m = /^You may reveal ~ from your opening hand\. If you do, scry (\d) at the beginning of your first upkeep\.$/.exec(l))) { out.foresee = +m[1]; continue; }
    if (/^If ~ is in your opening hand, you may begin the game with (?:him|her|it) on the battlefield\.$/.test(l)) { out.early = true; continue; }
    if ((m = /^You may reveal ~ from your opening hand\. If you do, at the beginning of (?:the|your) first upkeep, (.+)$/.exec(l))) { const e = effectsOf(m[1][0].toUpperCase() + m[1].slice(1), {} as never); if (e) { out.overture = e; continue; } }
    if (l === '~ enters prepared.') { out.prepared = true; continue; }
    if (/^~ enters(?: the battlefield)? tapped\.$/.test(l)) { out.tapped = true; continue; }
    if ((m = /^~ enters(?: the battlefield)? tapped unless (.+)\.$/.exec(l))) { const cond = conditionOf(m[1]); if (cond) { out.tapped = cond; continue; } }
    if ((m = /^If you control two or more other lands, ~ enters tapped\.$/.exec(l))) { out.tapped = 'late'; continue; }
    if ((m = /^As ~ enters, you may pay (\d+) life\. If you don't, it enters tapped\.$/.exec(l))) { out.tapped = 'pay'; out.payLife = +m[1]; continue; }
    if ((m = new RegExp(`^~ enters(?: the battlefield)? with ${N} \\+1/\\+1 counters? on it( for each .+)?\\.$`).exec(l))) { const n = quantity(m[1]), per = m[2] ? amountOf(m[2].slice(10)) : undefined; if (n !== undefined && !(m[2] && (per === undefined || typeof per === 'number' || typeof n !== 'number'))) { out.counters = m[2] ? { ...(per as Exclude<Amount, number>), times: n as number } : n; continue; } }
    if ((m = /^Equip ((?:\{(?:\d+|[WUBRG])\})+)$/.exec(l))) { const k = costOf(m[1])!, w = (out.wear ??= { p: 0, t: 0, keys: [], equip: 0 }); w.equip = k.mana; if (k.needs.length) w.needs = k.needs; continue; }
    if (l === 'Living weapon' || l === 'For Mirrodin!' || l === 'Job select') { out.triggers.push({ on: 'enters', self: true, effects: [{ do: 'arm', token: l === 'Living weapon' ? { ...creatureToken('Phyrexian Germ', 0, ''), printedColors: 4, black: true } : l === 'Job select' ? { ...creatureToken('Hero', 1, ''), printedColors: 0 } : { ...creatureToken('Rebel', 2, ''), printedColors: 8 } }] }); continue; }
    if ((m = /^Enchanted creature (?:gets \+(\d+)\/\+(\d+)(?: and has (.+?))?|has (.+?))\.$/.exec(l)) && /Aura/.test(c.type)) { const k = m[3] ?? m[4] ? keysOf(m[3] ?? m[4]) : []; if (k) { const w = (out.wear ??= { p: 0, t: 0, keys: [], equip: 0 }); w.p += +(m[1] ?? 0); w.t += +(m[2] ?? 0); w.keys.push(...k); continue; } }
    if ((m = /^Equipped creature (?:gets \+(\d+)\/\+(\d+)(?: and has (.+?))?|has (.+?))\.$/.exec(l))) { const k = m[3] ?? m[4] ? keysOf(m[3] ?? m[4]) : []; if (k) { const w = (out.wear ??= { p: 0, t: 0, keys: [], equip: 0 }); w.p += +(m[1] ?? 0); w.t += +(m[2] ?? 0); w.keys.push(...k); continue; } }
    if ((m = /^([+−–-]\d+|0|[−–-]X): (.+)$/s.exec(l)) && /Planeswalker/.test(c.type)) { const e = effectsOf(m[2]); if (e && /X/.test(m[1]) && (e.every((x) => x.do === 'mindMill') || unknown(e))) { out.loyalty.push({ cost: 'x', effects: e }); continue; } if (e && !/X/.test(m[1]) && !unknown(e)) { out.loyalty.push({ cost: +m[1].replace(/[−–]/, '-'), effects: e }); continue; } out.unread.push(l); continue; }
    if ((m = /^Flashback ((?:\{[^}]+\})+)$/.exec(l))) { const k = costOf(m[1]); if (k && !k.x) { out.flashback = { needs: k.needs, mana: k.mana }; continue; } }
    if (spell && !/^\{[^:]+, Exile ~ from your graveyard: /.test(l)) {
      if (/(?:^|\. )Exile ~\.$/.test(l)) out.after = 'exile'; else if (/(?:^|\. )Shuffle ~ into its owner's library\.$/.test(l)) out.after = 'library';
      if ((m = /^As an additional cost to cast ~, sacrifice (?:an? )(.+)\.$/.exec(l))) { const f = m[1] === 'creature that dealt damage this turn' ? { types: ['creature'], bled: true } as Filter : filterOf(m[1]); if (f) { out.extraSac = f; continue; } }
      if ((m = /^As an additional cost to cast ~, discard (a|two) cards?\.$/.exec(l))) { out.extraDiscard = num(m[1]); continue; }
      text.push(l); continue;
    }
    if ((m = /^(?:If ~ hasn't been exerted this turn, y|Y)ou may exert (?:~|it) as it attacks\.(?: When you do, (.+))?$/.exec(l)) && m[1]) { const e = effectsOf(m[1][0].toUpperCase() + m[1].slice(1)) ?? effectsOf(`When you do, ${m[1]}`); if (e) { out.triggers.push({ on: 'attacks', self: true, once: true, effects: [...e, { do: 'tire' }] }); continue; } }
    if ((m = /^When ~ enters, counter target spell with mana value 4 or less\. DEED (\w+)\.\u2060?$/.exec(l))) { out.snare = { filter: counterOf('Counter target spell with mana value 4 or less.')!.filter, then: [{ do: 'deed', k: m[1] } as Effect] }; continue; }
    if ((m = /^When ~ enters, counter target spell\. DEED (\w+)\.\u2060?$/.exec(l)) && /^Flash\b/m.test(c.text)) { out.snare = { filter: { types: ['card'] }, then: [{ do: 'deed', k: m[1] } as Effect] }; continue; }
    if (/^When ~ enters, counter target spell with mana value X or less, where X is the number of Faeries you control\.$/.test(l) && /^Flash\b/m.test(c.text)) { out.snare = { filter: { types: ['card'], maxX: { of: 'count', filter: { types: ['creature'], subs: ['Faerie'], who: 'you' }, times: 1, plus: 1 } }, then: [] }; continue; }
    if ((m = /^When ~ enters, (?:you may )?counter target (.+)$/s.exec(l)) && /^Flash\b/m.test(c.text)) { const k = counterOf(`Counter target ${m[1]}`); if (k && !k.to) { out.snare = { filter: k.filter, ...(k.tax ? { tax: k.tax } : {}), then: k.then }; continue; } }
    const trig = triggerOf(l)?.map((t) => ((t.on === 'wearerDies' || (t.on === 'dies' && t.self)) && t.effects.some((e) => e.do === 'bounce' && e.on === 'self') ? { ...t, effects: t.effects.map((e): Effect => (e.do === 'bounce' && e.on === 'self' ? { do: 'selfHand' } : e)) } : t));
    if (trig) {
      const does = (f: (e: Effect) => boolean) => trig.some((t) => deep(t.effects).some(f)), back = does((e) => e.do === 'selfField' || e.do === 'selfHand');
      // Coming back from the graveyard, attaching and copying are only followed where it's clear what they're about.
      const lost = (does((e) => e.do === 'attach') && !trig.every((t) => t.self)) || (does((e) => e.do === 'copy' && e.on === 'self') && !/Creature/.test(c.type)) ||
        (does((e) => e.do === 'copy' && e.on === 'that') && !trig.every((t) => t.self || t.filter?.subs || t.filter?.types.join() === 'creature'));
      if (!lost && (out.x || !unknown(trig))) { out.triggers.push(...trig.map((t) => (back && !(t.self && t.on === 'dies') && t.on !== 'wearerDies' ? { ...t, grave: true } : t))); continue; }
    }
    if (c.type.includes('Land') || !c.type.includes('Planeswalker')) {
      if ((m = /^\{(\d)\}, \{T\}: Add one mana of any color\.$/.exec(l)) && /Land|Artifact/.test(c.type) && !/Creature|Vehicle/.test(c.type)) { out.filter = +m[1]; continue; }
      if ((m = /^\{T\}: Add ((?:\{[WUBRGC]\})+|\{[WUBRGC]\} or \{[WUBRGC]\}|(?:one|two|three) mana (?:of any(?: one)? color|in any combination of colors))\. Spend this mana only (.+?)\.$/.exec(l)) && !out.only) {
        const any = / mana /.test(m[1]), f = spendOn(m[2]), n = any ? num(m[1].split(' ')[0]) : / or /.test(m[1]) ? 1 : (m[1].match(/\{/g) ?? []).length;
        if (f && (any || new Set(m[1].match(/\{.\}/g)).size === 1 || / or /.test(m[1])) && (!out.mana || (out.mana.amount === 1 && !out.mana.chosen))) { out.only = { colors: any ? 31 : mask(m[1]), amount: n, filter: f }; continue; }
      }
      if ((m = /^\{T\}: Add (\{[WUBRG]\}) or one mana of the chosen color\.$/.exec(l)) && out.choose === 'color' && !out.mana) { out.mana = { colors: mask(m[1]), amount: 1, chosen: true }; continue; }
      if (/^\{T\}: Add (?:\{C\} or )?one mana of the chosen color\.$/.test(l) && out.choose === 'color') { const had = out.mana; out.mana = { colors: (had?.colors ?? 0) | (/\{C\}/.test(l) ? 32 : 0), amount: 1, chosen: true }; continue; }
      if ((m = /^\{T\}: Add ((?:\{[WUBRGC]\})+|\{[WUBRGC]\}(?:, \{[WUBRGC]\})*,? or \{[WUBRGC]\}|one mana of any color|two mana of any one color)\.(?: ~ deals (\d) damage to you\.)?$/.exec(l))) {
        // Two different symbols from one tap, or a tap that hurts, are only right on the cards handled by name.
        const pips = m[1].match(/\{[WUBRGC]\}/g) ?? []; if (m[2] || (!/ or /.test(m[1]) && new Set(pips).size > 1)) { const y = yieldOf(l, c.type); if (y) (out.yields ??= []).push(y); else out.unread.push(l); continue; }
        const any = /any/.test(m[1]), or = / or /.test(m[1]), all = any ? 31 : mask(m[1]), amount = any ? (/^two/.test(m[1]) ? 2 : 1) : or ? 1 : (m[1].match(/\{/g) ?? []).length;
        if (!out.mana && !(amount > 3)) { out.mana = { colors: all, amount }; continue; }
        if (out.mana?.amount === 1 && amount === 1) { out.mana.colors |= all; continue; }
      }
      if (/: Add /.test(l) && !spell) { const y = yieldOf(l, c.type); if (y) { (out.yields ??= []).push(y); continue; } }
      if ((m = /^(\{[^:]+\}): Regenerate ~\.$/.exec(l)) && !out.regen) { const cost = costOf(m[1]); if (cost && !cost.tap && !cost.x) { out.regen = cost; continue; } }
      if ((m = /^(?:(?!Forecast|Max speed|Equip|Level|Astral)[A-Z][\w' -]* — )?([^:]+): (.+)$/s.exec(l)) && !/^Boast/.test(l)) {
        const cost = costOf(m[1]); let body = m[2], once: boolean | number = false, cond: Condition | undefined, ok = true, timing: 'upkeep' | undefined, forever = false;
        body = body.replace(/ Any player may activate this ability\.$/, '');
        body = body.replace(/ Activate only (.+?)\.$/, (_, w: string) => { if (/^as an instant$/.test(w)) { /* any time is fine */ } else if (/^as a sorcery( and only once each turn)?$/.test(w)) { if (/once/.test(w)) once = true; } else if (/^once each turn$/.test(w)) once = true; else if (/^no more than (?:twice|three times) each turn$/.test(w)) once = /twice/.test(w) ? 2 : 3; else if (/^during your upkeep(?: and only once each turn)?$/.test(w)) { timing = 'upkeep'; } else if (/^(?:only )?once$/.test(w)) forever = true; else if (/^if .+ and only (?:as a sorcery|during your turn)$/.test(w)) { cond = conditionOf(w.slice(3).replace(/ and only .+$/, '')); if (!cond) ok = false; } else if (/^if .+ and only once each turn$/.test(w)) { once = true; cond = conditionOf(w.slice(3).replace(/ and only .+$/, '')); if (!cond) ok = false; } else if (/^during your turn( and only once each turn)?$/.test(w)) { if (/once/.test(w)) once = true; } else if (/^(?:as a sorcery and only |during your turn and only )?if /.test(w)) { w = w.replace(/^.*?(?=if )/, ''); cond = conditionOf(w.slice(3)); if (!cond) ok = false; } else ok = false; return ''; });
        const grave = /from your graveyard/.test(l) && /^(?:Return ~ from your graveyard)/.test(body), stop = cost && ok ? counterOf(body) : undefined;
        if (cond?.is === 'buried' && /~ is in your graveyard/.test(l)) ok = false;
        if (cost && stop && !stop.to && !cost.x && !cost.discardSelf) { out.actives.push({ cost, effects: stop.then, counter: { filter: stop.filter, ...(stop.tax ? { tax: stop.tax } : {}) }, ...(once ? { once } : {}), ...(cond ? { cond } : {}) }); continue; }
        const e = cost && ok ? effectsOf(body) : undefined, plus = { ...(timing ? { timing } : {}), ...(forever ? { ever: true } : {}) };
        if (cost && e && (cost.discardSelf || cost.exileHand)) { if (!cost.x && !unknown(e) && !e.every((x) => x.do === 'mana')) { out.actives.push({ cost, effects: e, from: 'hand', ...plus, ...(cond ? { cond } : {}) }); continue; } out.unread.push(l); continue; }
        // A permanent that exiles itself does it as part of the cost.
        if (cost?.exileSelf && !grave && !/graveyard/.test(m[1])) { delete cost.exileSelf; cost.gone = true; }
        // Mana that costs more than a tap isn't something this pilot can plan around, so it isn't claimed.
        if (cost && e && (cost.x ? cost.x <= 2 && unknown(e) : cost.shedX ? unknown(e) : !unknown(e)) && !(deep(e).some((x) => x.do === 'mana') && !(cost.tap && e.length > 1 && e[0].do !== 'mana' && !e.some((x) => x.do === 'untap')) && !(once && !cost.tap && !cost.mana && e.every((x) => x.do === 'mana'))) ) { if (/graveyard/.test(m[1].replace(/Exile [^,]*cards? from your graveyard/, (w) => (/^Exile (?:~|this card) /.test(w) ? w : ''))) || grave) { out.actives.push({ cost, effects: e, from: 'grave', ...plus, ...(cond ? { cond } : {}) }); } else out.actives.push({ cost, effects: e, ...plus, ...(/^(?:Exhaust|Power-up)/.test(l) ? { ever: true, ...(l.startsWith('Power') ? { cost: { ...cost, power: true } } : {}) } : {}), ...(once ? { once } : {}), ...(cond ? { cond } : {}) }); continue; }
      }
    }
    if ((m = new RegExp(`^~ enters with ${N} ([a-z]+) counters? on it(?: for each (.+))?\\.$`).exec(l)) && !NOTALLY.test(m[2]) && out.tally === undefined) { const per = m[3] ? amountOf(m[3]) : m[1] === 'X' ? { of: 'x' as const, times: 1 } : num(m[1]); if (per !== undefined && (typeof per === 'number' ? per > 0 : num(m[1]) === 1 || m[1] === 'X')) { out.tally = per; continue; } }
    if ((m = /^Spells your opponents cast that target ~ cost an additional (\d) life to cast\.$/.exec(l)) && word(`Ward—Pay ${m[1]} life`, out, false)) { word(`Ward—Pay ${m[1]} life`, out, true); continue; }
    const st = staticOf(l) ?? statics3(l) ?? statics4(l) ?? statics5(l) ?? statics6(l) ?? statics7(l) ?? statics8(l); if (st && !st.some((s) => !s.self && s.cond && JSON.stringify(s.cond).includes('"is":"piece"'))) { out.statics.push(...st); continue; }
    if (/Aura|Equipment/.test(c.type) && worn(l, out)) continue;
    if (spare7(l, out, c)) continue;
    out.unread.push(l);
  }
  if (spell && text.length) {
    let all = text.join(' ').replace(/ • /g, '\n• '), m;
    if (text.length === 1) all = text[0];
    if ((m = /^Choose one —\s*• Counter target spell with mana value less than or equal to the number of cards in its controller's graveyard\.\s*• Destroy target creature with mana value less than or equal to the number of cards in its controller's graveyard\.$/.exec(all))) {
      out.counter = { filter: { types: ['card'], loch: true }, or: true }; out.spell = [{ do: 'destroy', on: { target: { types: ['creature'], loch: true }, upTo: 1, optional: false } }];
    } else if (/Instant/.test(c.type) && /^Counter target /.test(all) && counterOf(all)) { const k = counterOf(all)!; out.counter = { filter: k.filter, ...(k.tax ? { tax: k.tax } : {}), ...(k.to ? { to: k.to } : {}) }; out.spell = k.then;
    } else if ((m = /^Counter target (.+?)(?: unless its controller pays \{(\d+)\})?\.\s*(.*)$/s.exec(all)) && !m[1].includes('ability')) {
      const f = m[1] === 'spell' ? { types: ['card'] } : filterOf(m[1].replace(/ ?spell$/, '')), rest = m[3] ? effectsOf(m[3], { spell: true }) : [];
      if (f && rest) { out.counter = { filter: f, ...(m[2] ? { tax: +m[2] } : {}) }; out.spell = rest; } else out.unread.push(...text);
    } else if (/Instant/.test(c.type) && (m = /^Choose (one|two|three|one or both|one or more)(?:\.? —|\.)(?: You may choose the same mode more than once\.)?\s*((?:• .+(?:\n|$))+)$/s.exec(all)) && /• (?:[A-Z][\w' ]+ — )?Counter target /.test(all)) {
      // One of the modes stops a spell. It waits for that, and does what else it can at the same time.
      const lines = m[2].split('\n').filter(Boolean).map((l) => l.replace(/^• (?:[A-Z][\w' ]+ — )?/, '').trim()), stops = lines.map((l) => counterOf(l)), many = ({ one: 1, two: 2, three: 3, 'one or both': 2, 'one or more': lines.length } as Record<string, number>)[m[1]];
      const other = lines.filter((l, i) => !stops[i] && !/^Counter target (?:activated|triggered|activated or triggered) ability\.$/.test(l)).map((l) => effectsOf(l, { spell: true })), stop = stops.find((k) => k && !k.then.length);
      if (stop && other.every((e) => e)) { const again = /same mode/.test(all); out.counter = { filter: stop.filter, ...(stop.tax ? { tax: stop.tax } : {}), or: true, ...(many > 1 && other.length ? { also: [{ do: 'choose', modes: other as Effect[][], n: many - 1, upTo: /or/.test(m[1]), ...(again ? { again: true } : {}) }] } : {}) }; if (other.length >= (again ? 1 : /or/.test(m[1]) ? 1 : many)) out.spell = [{ do: 'choose', modes: other as Effect[][], n: many, upTo: /or/.test(m[1]), ...(again ? { again: true } : {}) }]; } else out.unread.push(...text);
    } else { const e = effectsOf(all, { spell: true }); if (e && !out.x && !out.xBy && unknown(e)) out.unread.push(...text); else if (e) out.spell = e; else for (const t of text) { const one = effectsOf(t, { spell: true }); if (one) out.spell.push(...one); else out.unread.push(t); } }
  }
  // Kicking only counts when the card says what it does. Otherwise the pilot doesn't.
  if (out.extras?.some((e) => e.kick) && !/"kicked"|"kicks"/.test(JSON.stringify([out.spell, out.triggers, out.counters, out.countersIf, out.statics]))) out.extras = out.extras.filter((e) => !e.kick);
  if (out.extras?.some((e) => e.modes) && out.spell[0]?.do !== 'choose') out.extras = out.extras.filter((e) => !e.modes);
  if (out.extras && !out.extras.length) delete out.extras;
  if (JSON.stringify(out.spell).includes('"never"') && out.spell.every((e) => e.do === 'never')) out.unread.push(...text);
  if (out.filter && !out.mana && !/Land/.test(c.type)) out.mana = { colors: 0, amount: 1 };
  // The painless half is what makes this safe to plan around.
  if (out.pain && (!/Land/.test(c.type) || !out.mana || !(out.mana.colors & 32) || out.mana.amount > 1)) { (out.yields ??= []).push({ colors: out.pain, amount: 1, tap: true, cost: 0, life: 1 }); delete out.pain; }
  // Without a mana cost it can only be suspended, and that isn't done here.
  if (!c.mana && /^Suspend/m.test(c.text) && !out.castWhen) out.unread.push('Suspend');
  settle7(out, c.mana); settle6(out, c); settle5(out, spell); settle4(out, c);
  if (out.storm && !spell) out.unread.push('Storm');
  if (out.wear && !/Equipment|Aura/.test(c.type)) out.unread.push('Attached abilities');
  if (out.triggers.some((t) => t.host) && !/Equipment|Aura/.test(c.type)) out.unread.push('Attached abilities');
  if (/Equipment/.test(c.type) && !/Planeswalker/.test(c.type) && !out.wear?.equip && !/^Equip \{0\}/m.test(c.text)) out.unread.push('How to equip it');
  if (/Aura/.test(c.type) && out.aura && !out.wear && out.triggers.some((t) => t.on === 'wearerHits' || t.on === 'wearerDies' || t.on === 'wearerAttacks')) out.wear = { p: 0, t: 0, keys: [], equip: 0 };
  if (/Aura/.test(c.type) && out.aura && !out.wear && !out.unread.length && (out.triggers.length || out.actives.length || out.statics.some((s) => s.host))) out.wear = { p: 0, t: 0, keys: [], equip: 0 };
  if (/Aura/.test(c.type) && !(out.prey && !out.unread.length && (out.triggers.length || out.statics.length)) && (!out.aura || !out.wear) && !out.plot) out.unread.push('What the Aura does');
  if (out.curse && /Aura/.test(c.type) && /Enchant [^\n]*you control$/m.test(plain(c)) && !/doesn't untap/.test(c.text)) out.unread.push('What the Aura does');
  // Without a word against it, tapping the creature or hurting it is only meant for somebody else's.
  if (/Aura/.test(c.type) && !out.curse && out.triggers.some((t) => !/its$/.test(t.on) && t.on !== 'maims' && t.on !== 'meets' && deep(t.effects).some((e) => ('on' in e && (e.on === 'host' || (e.on === 'that' && t.host)) && ['destroy', 'exile', 'tap', 'bounce'].includes(e.do)) || (e.do === 'lose' && (e.who === 'that' || e.who === 'controller')) || (e.do === 'damage' && e.to === 'that')))) out.curse = true;
  if (/Battle(?! — Siege$)|Case|Room/.test(c.type) || (/Vehicle/.test(c.type) && !out.crew && !out.sleeps)) out.unread.push(c.type);
  if (/Saga/.test(c.type) && (!out.chapters?.length || Array.from(out.chapters).some((x) => !x))) out.unread.push('Chapters');
  if (c.type.includes('Planeswalker') && !/^(?:\d+|X)$/.test(c.loyalty ?? '')) out.unread.push('Starting loyalty');
  return out;
}
/** The same sentence with other numbers in it: "it deals 5 damage", "that creature gets -5/-5". */
export function rewrite(was: string, now: string): string | undefined {
  let m; const n = now.trim().replace(/\.$/, '');
  if ((m = /^(?:~|it) deals (\d+|X|twice X) damage(?: to (?:it|that .+|each of them))?$/.exec(n)) && /deals (?:\d+|X) damage/.test(was)) return was.replace(/deals (?:\d+|X) damage/, `deals ${m[1]} damage`);
  if ((m = /^(?:~|it) deals (\d+) damage to (.+)$/.exec(n)) && /deals \d+ damage to /.test(was)) return `~ deals ${m[1]} damage to ${m[2]}.`;
  if ((m = /^(?:that creature|it|those creatures|they) gets? ([+-]\d+\/[+-]\d+)(?: and gains? .+?)? until end of turn$/.exec(n)) && /gets? [+-]\d+\/[+-]\d+/.test(was)) return was.replace(/[+-]\d+\/[+-]\d+/, m[1]);
  if ((m = /^(?:put|create) (\w+) (?:of (?:them|those tokens)|\+1\/\+1 counters on (?:it|that creature|~))(?: into your hand)?$/i.exec(n)) && /\b(?:put|create)s? (?:an?|one|two|three)\b/i.test(was)) return was.replace(/\b(put|create) (?:an?|one|two|three)\b/i, (_, v: string) => `${v} ${m![1]}`).replace(/(\+1\/\+1 counter|token)\b(?!s)/, '$1s').replace(/\bput (two|three) of them/, 'put $1 of them');
  if ((m = /^(?:you )?(draw|scry|surveil|mill|investigate|proliferate) (\w+)(?: cards?)?$/i.exec(n)) && new RegExp(`\\b${m[1]}s? \\w+`, 'i').test(was)) return was.replace(new RegExp(`\\b(${m[1]}s?) \\w+( cards?)?`, 'i'), (_, v: string, c?: string) => `${v} ${m![2]}${c ? ' cards' : ''}`);
  return;
}
/** Whether it needs an X that somebody paid for. */
const unknown = (e: unknown) => /"of":"x"|"do":"hellkite"|"(?:maxX[pt]?|plusX|x)":true/.test(JSON.stringify(e, (_k, v) => (v && ((v.do === 'die' && v.then) || v.do === 'whirl' || v.do === 'offering' || v.do === 'rally' || (v.do === 'pay' && v.cost?.x)) ? { ...v, then: [] } : v)));
/** Every effect, including those inside choices and conditions. */
const deep = (es: Effect[]): Effect[] => es.flatMap((e) => [e, ...(e.do === 'choose' ? e.modes.flatMap(deep) : e.do === 'if' ? deep([...e.then, ...(e.or ?? [])]) : e.do === 'pay' || e.do === 'later' || e.do === 'wide' || e.do === 'focus' || e.do === 'idle' ? deep(e.then) : e.do === 'die' ? deep(e.then ?? e.table!.flatMap((t) => t.e)) : e.do === 'coins' ? deep(e.each) : [])]);
/** A keyword with a meaning of its own. */
function word(k: string, out: Script, keep: boolean): boolean {
  const low = k.toLowerCase().trim().replace(/\.$/, ''); let m;
  const yes = (f: () => void) => { if (keep) f(); return true; };
  if (KEYSET.has(low)) return yes(() => out.keywords.push(low));
  if (low === 'flash') return true;
  if ((m = /^ward \{(\d)\}$/.exec(low))) return yes(() => { out.ward = +m![1]; });
  if ((m = /^ward—pay (\d) life$/.exec(low))) return yes(() => { out.wardLife = +m![1]; });
  if (low === 'prowess') return yes(() => out.triggers.push({ on: 'cast', who: 'you', filter: { types: ['card'], not: ['creature'] }, effects: [{ do: 'pump', p: 1, t: 1, keys: [], on: 'self' }] }));
  if (low === 'persist') return yes(() => { out.persist = 'minus'; });
  if (low === 'undying') return yes(() => { out.persist = 'plus'; });
  if (low === 'cascade') return yes(() => out.triggers.push({ on: 'cast', self: true, effects: [{ do: 'cascade' }] }));
  if (low === 'exalted') return yes(() => out.keywords.push('exalted'));
  if ((m = /^Echo ((?:\{[^}]+\})+)$/.exec(k))) { const cost = costOf(m[1]); return cost ? yes(() => out.triggers.push({ on: 'upkeep', who: 'you', effects: [{ do: 'echo', cost }] })) : false; }
  if ((m = /^bushido (\d)$/.exec(low))) return yes(() => { for (const on of ['blocks', 'blocked'] as const) out.triggers.push({ on, self: true, effects: [{ do: 'pump', p: +m![1], t: +m![1], keys: [], on: 'self' }] }); });
  if (low === 'flanking' || (/^rampage \d$/.test(low))) return yes(() => out.keywords.push(low));
  if ((m = /^afflict (\d)$/.exec(low))) return yes(() => out.triggers.push({ on: 'blocked', self: true, effects: [{ do: 'lose', n: +m![1], who: 'that' }] }));
  if ((m = /^renown (\d)$/.exec(low))) return yes(() => out.triggers.push({ on: 'hits', self: true, effects: [{ do: 'renown', n: +m![1] }] }));
  if ((m = /^backup (\d)$/.exec(low))) return yes(() => out.triggers.push({ on: 'enters', self: true, effects: [{ do: 'counters', n: +m![1], on: 'self' }], backup: +m![1] }));
  if ((m = /^bloodthirst (\d)$/.exec(low))) return yes(() => { out.countersIf = { n: +m![1], cond: { is: 'opponentLost' } }; });
  if (low === 'riot') return yes(() => { out.counters = 1; });
  if (low === 'mentor') return yes(() => out.triggers.push({ on: 'attacks', self: true, effects: [{ do: 'mentor' }] }));
  if (low === 'training') return yes(() => out.triggers.push({ on: 'attacks', self: true, effects: [{ do: 'training' }] }));
  if (low === 'ingest') return yes(() => out.triggers.push({ on: 'hits', self: true, effects: [{ do: 'exileTop', n: 1, who: 'that' }] }));
  if ((m = /^soulshift (\d)$/.exec(low))) return yes(() => out.triggers.push({ on: 'dies', self: true, effects: [{ do: 'regrow', filter: { types: ['permanent'], subs: ['Spirit'], maxMv: +m![1] }, n: 1, to: 'hand', tapped: false }] }));
  if ((m = /^Cumulative upkeep ((?:\{[^}]+\})+)$/i.exec(k))) { const cost = costOf(m[1]); return cost && !cost.x ? yes(() => out.triggers.push({ on: 'upkeep', who: 'you', effects: [{ do: 'echo', cost, every: true, age: true }] })) : false; }
  if (low === 'extort') return yes(() => out.triggers.push({ on: 'cast', who: 'you', filter: { types: ['card'] }, effects: [{ do: 'pay', cost: { needs: [], mana: 1 }, then: [{ do: 'lose', n: 1, who: 'opps' }, { do: 'gain', n: { of: 'opponents', times: 1 }, who: 'you' }] }] }));
  if ((m = /^toxic (\d+)$/.exec(low))) return yes(() => out.keywords.push(low));
  if ((m = /^annihilator (\d)$/.exec(low))) return yes(() => out.triggers.push({ on: 'attacks', self: true, effects: [{ do: 'edict', filter: { types: ['permanent'] }, n: +m![1], who: 'that' }] }));
  if ((m = /^afterlife (\d)$/.exec(low))) return yes(() => out.triggers.push({ on: 'dies', self: true, effects: [{ do: 'token', n: +m![1], token: { ...creatureToken('Spirit', 1, 'flying'), printedColors: 5, white: true, black: true }, tapped: false, who: 'you' }] }));
  if ((m = /^fabricate (\d)$/.exec(low))) return yes(() => out.triggers.push({ on: 'enters', self: true, effects: [{ do: 'token', n: +m![1], token: { ...creatureToken('Servo', 1, ''), printedColors: 0, artifact: true, craft: true }, tapped: false, who: 'you' }] }));
  if (low === 'evolve') return yes(() => out.triggers.push({ on: 'enters', filter: { types: ['creature'], who: 'you', other: true }, effects: [{ do: 'evolve' }] }));
  if (low === 'skulk' || low === 'intimidate') return yes(() => out.keywords.push(low));
  if ((m = /^modular (\d+)$/.exec(low))) return yes(() => { out.counters = +m![1]; out.triggers.push({ on: 'dies', self: true, effects: [{ do: 'deed', k: 'modular1' }] }); });
  if ((m = /^mobilize (\d)$/.exec(low))) return yes(() => out.triggers.push({ on: 'attacks', self: true, effects: [{ do: 'token', n: +m![1], token: { ...creatureToken('Warrior', 1, ''), printedColors: 8 }, tapped: true, who: 'you', attacking: true }, { do: 'later', then: [{ do: 'sacOn', on: 'made' }] }] }));
  if (low === 'dethrone') return yes(() => out.triggers.push({ on: 'attacks', self: true, effects: [{ do: 'if', cond: { is: 'crownless' }, then: [{ do: 'counters', n: 1, on: 'self' }] }] }));
  if (low === 'melee') return yes(() => out.triggers.push({ on: 'attacks', self: true, effects: [{ do: 'pump', p: 1, t: 1, keys: [], on: 'self' }] }));
  if (low === 'battle cry') return yes(() => out.triggers.push({ on: 'attacks', self: true, effects: [{ do: 'pump', p: 1, t: 0, keys: [], on: { every: { types: ['creature'], who: 'you', other: true, attacking: true } } }] }));
  return false;
}
/** Whether everything on the card is understood, and there's something there to play. */
export const readable = (s: Script) => !s.unread.length;
