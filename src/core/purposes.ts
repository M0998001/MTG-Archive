// What a card does in a deck. The purpose buttons, searches such as "black removal" and deck suggestions all read it from here.
// Which cards have a role comes from Scryfall's community tags. The rules text then says how, so a result can show why it matched.
import { frontType, plain, type Card, type CardDB } from './cards.ts';

/** A card's rules text without reminder text, and with its own name written as ~. */
const ruled = new WeakMap<Card, string>();
function rules(c: Card): string {
  let t = ruled.get(c);
  if (t === undefined) {
    t = plain(c.text).replace(/\([^)]*\)/g, '').replace(/−/g, '-');
    for (const n of new Set([c.name.split(' // ')[0], ...(c.faces ?? []).map((f) => f.name)])) if (n.length > 2) t = t.replaceAll(plain(n), '~');
    ruled.set(c, t);
  }
  return t;
}
const has = (db: CardDB, c: Card, tag: string) => c.tags.some((t) => db.tags[t] === tag);
const isLand = (c: Card) => /\bLand\b/.test(frontType(c));

/** Tries each reason in turn. The first that fits is the one shown. */
const first = (c: Card, list: [RegExp, string][], otherwise: string): string => list.find(([re]) => re.test(rules(c)))?.[1] ?? otherwise;

export interface Kind { id: string; name: string; /** Why this card counts, or undefined if it doesn't. */ why: (db: CardDB, c: Card) => string | undefined }
export interface Purpose extends Kind {
  /** Used on the button. */
  short?: string;
  icon?: string;
  /** Narrower choices. Some are near neighbors the main list leaves out, and those say so. */
  kinds: (Kind & { apart?: boolean })[];
  words: string[];
}

const DESTROY = /\bdestroy (up to \w+ |another |any number of )*(other )?target|\bdestroy (it|that (creature|permanent))/;
const EXILE = /\bexile (up to \w+ |another |any number of )*(other )?target (?!card|player)/;
const RETURNS = /\bexile [^.]*\buntil ~ leaves|\bexile [^.]*\buntil this [^.]* leaves|\bwhen ~ leaves the battlefield, return the exiled|\bphases? out/;
const BOUNCE = /\breturn (up to \w+ |another |any number of )*(other )?target (?!card)[^.]*\bto (its|their) owner'?s'? hands?/;
const DAMAGE = /\bdeals? [^.]*\bdamage\b/;
const SHRINK = /\bgets? -(\d+|x)\/-(\d+|x)|-1\/-1 counter/;
const FIGHT = /\bfights?\b/;

const removal = (db: CardDB, c: Card): string | undefined => {
  if (!has(db, c, 'role:removal')) return undefined;
  return first(c, [[RETURNS, 'Exile for a time'], [DESTROY, 'Destroy'], [EXILE, 'Exile'], [FIGHT, 'Fight'], [DAMAGE, 'Damage'], [SHRINK, 'Shrink'], [BOUNCE, 'Return to hand'], [/\bsacrifices?\b/, 'Sacrifice'], [/\blibrary\b/, 'Into the library'], [/can't (attack|block)|doesn't untap|loses all abilities/, 'Lock down']], 'Removal');
};
const removalBy = (re: RegExp, why: string, not?: RegExp) => (db: CardDB, c: Card) => (has(db, c, 'role:removal') && re.test(rules(c)) && !not?.test(rules(c)) ? why : undefined);

const THEIRS = " (you don't|your opponents?|an opponent|target player|target opponent|that player|defending player|they)";
const wipe = (db: CardDB, c: Card): string | undefined => (has(db, c, 'role:wipe') ? first(c, [
  // "Each creature you don't control" isn't every creature.
  [new RegExp(`\\b(all|each) (other )?(nonland )?permanents?\\b(?!${THEIRS})`), 'Everything'], [new RegExp(`\\b(all|each) (other )?(\\w+ )?creatures?\\b(?!${THEIRS})`), 'All creatures'],
  [/opponents? controls?|you don't control|each opponent|target player controls/, 'Other players only'], [/all [^.]*\b(artifacts|enchantments|lands|planeswalkers)/, 'Other permanents'],
], 'Board wipe') : undefined);

const counter = (db: CardDB, c: Card) => (has(db, c, 'role:counter') ? 'Counter' : undefined);
/** An instant that changes a fight. */
const trick = (db: CardDB, c: Card) => (/\bInstant\b/.test(c.type) && !has(db, c, 'role:removal') && /target [^.]*\bcreatures?\b[^.]*\b(gets? \+|gains? (first strike|double strike|indestructible|deathtouch|trample|hexproof|protection))/.test(rules(c)) ? 'Combat trick' : undefined);
const disrupt = (_db: CardDB, c: Card) => (/(target (player|opponent)|each opponent)[^.]*\b(discards?|reveals? (their|his or her) hand)|opponents? can't (cast|draw|search|activate)|spells [^.]*opponents? cast cost/.test(rules(c)) ? 'Disrupt' : undefined);

const SENTENCES = /[^.\n]+/g;
/** Makes tokens for you. A token given to someone else, as Beast Within does, doesn't count. */
const makesToken = (c: Card, re = /token/) => (rules(c).match(SENTENCES) ?? []).some((s) => /\bcreates?\b[^.]*\btokens?\b/.test(s) && re.test(s) && !/\b(controller|opponent|player|owner)s? (may )?creates?\b/.test(s));
const draws = (c: Card) => /\bdraws?\b[^.]*\bcards?\b/.test(rules(c));
const PLAYS_EXILED = /\bexile\b[\s\S]*\b(play|cast)\b/;
const LOOKS = /\bdraws?\b[^.]*(\.|,)? ?(then |if you do, )?[^.]*\bdiscards?\b|\bdiscards?\b[^.]*\bdraws?\b|\bscry\b|\bsurveil\b|\blook at the top\b/;
const LAND_WORD = /\b(lands?|plains|islands?|swamps?|mountains?|forests?|gates?)\b/;
const searches = (c: Card) => rules(c).match(/\bsearch(es)? (your|their|his or her) library [^.]*/)?.[0] ?? '';
/** Only someone else gets to search, as with Path to Exile. */
const THEY_SEARCH = /\b(controller|opponents?|that player) (may )?search(es)?\b/;
const ANY_CARD = /for (a|two|three|up to \w+|any number of) cards?\b(?! (named|with|that|from|other))/;
const tutor = (db: CardDB, c: Card, re?: RegExp) => has(db, c, 'role:tutor') && (!re || re.test(searches(c)));
const recursion = (db: CardDB, c: Card) => (has(db, c, 'role:recursion') ? first(c, [[/graveyards?\b[^.]*\bto the battlefield|\bonto the battlefield/, 'Back into play'], [/graveyards?\b[^.]*\bhand/, 'Back to hand'], [/graveyards?\b[^.]*\blibrary/, 'Back to library'], [/\b(cast|play)\b[^.]*graveyard|graveyard[^.]*\b(cast|play)\b/, 'Play from graveyard']], 'Recursion') : undefined);
const GRAVE_HATE = /\bexiles? (all|each|target|up to|any number of|that|two|three|x)[^.]*\bgraveyards?\b|\bexiles? (their|his or her|that player's|each opponent's|all) graveyards?|would be put into (a|an opponent's) graveyard[^.]*exile/;
const protects = (c: Card) => first(c, [[/indestructible/, 'Indestructible'], [/hexproof|shroud/, 'Hexproof'], [/protection from/, 'Protection'], [/phases? out/, 'Phase out'], [/\bward\b/, 'Ward'], [/regenerate/, 'Regenerate'], [/prevent/, 'Prevent damage'], [/counter target/, 'Counter']], 'Protects');
const SELF = ['hexproof', 'shroud', 'indestructible', 'ward', 'protection'];

const ramp = (db: CardDB, c: Card): string | undefined => {
  if (!has(db, c, 'role:ramp')) return undefined;
  if (THEY_SEARCH.test(rules(c)) && !/\badd\b|\byou may search/.test(rules(c))) return undefined;
  // A land that taps for one mana of any color fixes colors. It doesn't get you ahead.
  if (isLand(c) && !/\badd \{[^}]+\}\{/.test(rules(c))) return undefined;
  return first(c, [[/search[^.]*\blibrary\b[^.]*/, 'Finds lands'], [/treasure/, 'Makes Treasure'], [/additional land|lands? [^.]*onto the battlefield/, 'Extra land'], [/\badd\b/, 'Adds mana'], [/cost \{?\w+\}? less/, 'Costs less']], 'Ramp');
};

export const PURPOSES: Purpose[] = [
  { id: 'draw', name: 'Card draw', icon: 'card-draw', words: ['card draw', 'draw', 'draws', 'draw cards', 'draws cards', 'drawing cards', 'card advantage'],
    why: (db, c) => (has(db, c, 'role:draw') ? (draws(c) ? 'Draws cards' : PLAYS_EXILED.test(rules(c)) ? 'Plays from exile' : 'Card draw') : undefined),
    kinds: [
      { id: 'draw-cards', name: 'Draws cards', why: (db, c) => (has(db, c, 'role:draw') && draws(c) ? 'Draws cards' : undefined) },
      { id: 'draw-exile', name: 'Plays from exile', why: (db, c) => (has(db, c, 'role:draw') && !draws(c) && PLAYS_EXILED.test(rules(c)) ? 'Plays from exile' : undefined) },
      { id: 'draw-filter', name: 'Filtering instead', apart: true, why: (db, c) => (!has(db, c, 'role:draw') && LOOKS.test(rules(c)) ? 'Filters cards' : undefined) },
    ] },
  { id: 'ramp', name: 'Mana ramp', icon: 'mana-ramp', words: ['mana ramp', 'ramp', 'extra mana', 'mana acceleration'],
    why: ramp,
    kinds: [
      { id: 'ramp-artifact', name: 'Artifacts', why: (db, c) => (/\bArtifact\b/.test(c.type) ? ramp(db, c) : undefined) },
      { id: 'ramp-creature', name: 'Creatures', why: (db, c) => (/\bCreature\b/.test(c.type) ? ramp(db, c) : undefined) },
      { id: 'ramp-land', name: 'Finds lands', why: (db, c) => { const w = ramp(db, c); return w === 'Finds lands' || w === 'Extra land' ? w : undefined; } },
    ] },
  { id: 'removal', name: 'Removal', icon: 'removal', words: ['removal', 'removal spell', 'removal spells', 'kill spell', 'kill spells', 'spot removal'],
    why: removal,
    kinds: [
      { id: 'removal-destroy', name: 'Destroy', why: removalBy(DESTROY, 'Destroy') },
      { id: 'removal-exile', name: 'Exile', why: removalBy(EXILE, 'Exile', RETURNS) },
      { id: 'removal-damage', name: 'Damage', why: removalBy(DAMAGE, 'Damage') },
      { id: 'removal-shrink', name: 'Shrink', why: removalBy(SHRINK, 'Shrink') },
      { id: 'removal-fight', name: 'Fight', why: removalBy(FIGHT, 'Fight') },
      { id: 'removal-temporary', name: 'Only for a time', apart: true, why: (_db, c) => (BOUNCE.test(rules(c)) ? 'Return to hand' : RETURNS.test(rules(c)) && EXILE.test(rules(c)) ? 'Exile for a time' : undefined) },
    ] },
  { id: 'protection', name: 'Protection', icon: 'protection', words: ['protection', 'protects', 'protection spells'],
    why: (db, c) => (has(db, c, 'role:protection') ? protects(c) : undefined),
    kinds: [
      { id: 'protection-self', name: 'Protects only itself', apart: true, why: (db, c) => (!has(db, c, 'role:protection') && /\b(Creature|Planeswalker|Artifact|Enchantment)\b/.test(c.type) && c.keywords.some((k) => SELF.includes(k.toLowerCase())) ? protects(c) : undefined) },
    ] },
  { id: 'wipe', name: 'Board wipes', icon: 'board-wipes', words: ['board wipe', 'board wipes', 'wipe', 'wipes', 'wrath', 'wraths', 'sweeper', 'sweepers', 'mass removal'],
    why: wipe,
    kinds: [
      { id: 'wipe-creatures', name: 'Creatures', why: (db, c) => (has(db, c, 'role:wipe') && /creatures?\b/.test(rules(c)) ? wipe(db, c) : undefined) },
      { id: 'wipe-other', name: 'Artifacts and others', why: (db, c) => (has(db, c, 'role:wipe') && /\b(all|each)\b[^.]*\b(artifacts?|enchantments?|lands?|planeswalkers?|permanents?)\b/.test(rules(c)) ? wipe(db, c) : undefined) },
      { id: 'wipe-onesided', name: 'Spares your side', why: (db, c) => (wipe(db, c) === 'Other players only' ? 'Other players only' : undefined) },
    ] },
  { id: 'tokens', name: 'Tokens', icon: 'tokens', words: ['token makers', 'token maker', 'makes tokens', 'make tokens', 'creates tokens', 'create tokens', 'tokens', 'making tokens', 'creating tokens'],
    why: (_db, c) => (makesToken(c) ? (makesToken(c, /creature token/) ? 'Creature tokens' : makesToken(c, /treasure/) ? 'Treasure' : 'Makes tokens') : undefined),
    kinds: [
      { id: 'tokens-creature', name: 'Creature tokens', why: (_db, c) => (makesToken(c, /creature token/) ? 'Creature tokens' : undefined) },
      { id: 'tokens-treasure', name: 'Treasure', why: (_db, c) => (makesToken(c, /\btreasure\b/) ? 'Treasure' : undefined) },
      { id: 'tokens-other', name: 'Food, Clues and others', why: (_db, c) => (makesToken(c, /\b(food|clue|blood|map|powerstone|gold|junk|lander)\b/) ? 'Makes tokens' : undefined) },
      { id: 'tokens-payoff', name: 'Better with tokens', apart: true, why: (db, c) => (has(db, c, 'pays:tokens') ? 'Better with tokens' : undefined) },
    ] },
  { id: 'tutor', name: 'Tutors', icon: 'tutors', words: ['tutor', 'tutors', 'search my library', 'searches library'],
    why: (db, c) => (tutor(db, c) ? (ANY_CARD.test(searches(c)) ? 'Finds any card' : /creature/.test(searches(c)) ? 'Finds a creature' : 'Finds a card') : undefined),
    kinds: [
      { id: 'tutor-any', name: 'Any card', why: (db, c) => (tutor(db, c, ANY_CARD) ? 'Finds any card' : undefined) },
      { id: 'tutor-creature', name: 'Creatures', why: (db, c) => (tutor(db, c, /creature/) ? 'Finds a creature' : undefined) },
      { id: 'tutor-artifact', name: 'Artifacts and enchantments', why: (db, c) => (tutor(db, c, /artifact|enchantment|equipment|aura/) ? 'Finds an artifact or enchantment' : undefined) },
      { id: 'tutor-spell', name: 'Instants and sorceries', why: (db, c) => (tutor(db, c, /instant|sorcery/) ? 'Finds a spell' : undefined) },
      { id: 'tutor-land', name: 'Land searches instead', apart: true, why: (_db, c) => (LAND_WORD.test(searches(c)) && !THEY_SEARCH.test(rules(c)) ? 'Finds lands' : undefined) },
    ] },
  { id: 'recursion', name: 'Recursion', icon: 'recursion', words: ['recursion', 'reanimation', 'reanimate'],
    why: recursion,
    kinds: [
      { id: 'recursion-hand', name: 'Back to hand', why: (db, c) => (has(db, c, 'role:recursion') && /graveyards?\b[^.]*\bhand/.test(rules(c)) ? 'Back to hand' : undefined) },
      { id: 'recursion-play', name: 'Back into play', why: (db, c) => (recursion(db, c) === 'Back into play' ? 'Back into play' : undefined) },
    ] },
  { id: 'graveyard', name: 'Graveyard', icon: 'graveyard', words: ['graveyard', 'graveyards', 'graveyard cards', 'graveyard synergy'],
    why: (db, c) => (has(db, c, 'makes:graveyard') ? 'Fills a graveyard' : has(db, c, 'pays:graveyard') ? 'Uses the graveyard' : GRAVE_HATE.test(rules(c)) ? 'Exiles graveyards' : undefined),
    kinds: [
      { id: 'graveyard-fill', name: 'Fills yours', why: (db, c) => (has(db, c, 'makes:graveyard') ? 'Fills a graveyard' : undefined) },
      { id: 'graveyard-use', name: 'Uses it', why: (db, c) => (has(db, c, 'pays:graveyard') ? 'Uses the graveyard' : undefined) },
      { id: 'graveyard-hate', name: 'Exiles it', why: (_db, c) => (GRAVE_HATE.test(rules(c)) ? 'Exiles graveyards' : undefined) },
    ] },
  { id: 'interaction', name: 'Interaction', icon: 'interaction', words: ['interaction', 'interactive', 'answers'],
    why: (db, c) => counter(db, c) ?? removal(db, c) ?? wipe(db, c) ?? disrupt(db, c) ?? trick(db, c),
    kinds: [
      { id: 'counter', name: 'Counterspells', why: counter },
      { id: 'trick', name: 'Combat tricks', why: trick },
      { id: 'disrupt', name: 'Disruption', why: disrupt },
    ] },
];

/** Narrower kinds people ask for by name. */
export const KIND_WORDS: Record<string, string[]> = {
  counter: ['counterspell', 'counterspells', 'counter spells', 'counter magic', 'countermagic'], trick: ['combat trick', 'combat tricks'], disrupt: ['disruption', 'hand disruption'],
  'tutor-land': ['land tutor', 'land tutors', 'land search', 'land searches'], 'graveyard-hate': ['graveyard hate'], 'removal-temporary': ['bounce', 'bounce spells', 'temporary removal'],
  'recursion-play': ['reanimation spells'], 'draw-filter': ['looting', 'looters', 'card filtering'], 'draw-exile': ['impulse draw', 'impulsive draw'], 'wipe-onesided': ['one sided board wipes', 'one sided wipes'],
  'ramp-artifact': ['mana rock', 'mana rocks'], 'ramp-creature': ['mana dork', 'mana dorks'], 'tokens-treasure': ['treasure', 'treasures', 'treasure makers', 'treasure tokens', 'makes treasure'], 'tokens-payoff': ['token payoffs', 'token synergy'],
};

const BY_ID = new Map<string, Kind>(PURPOSES.flatMap((p) => [[p.id, p] as [string, Kind], ...p.kinds.map((k) => [k.id, k] as [string, Kind])]));
const ALIAS: Record<string, string> = { carddraw: 'draw', manaramp: 'ramp', boardwipe: 'wipe', boardwipes: 'wipe', sweeper: 'wipe', token: 'tokens', tutors: 'tutor', counterspell: 'counter', counterspells: 'counter', protect: 'protection', reanimation: 'recursion-play' };
export const purpose = (id: string): Kind | undefined => { const v = id.toLowerCase(); return BY_ID.get(v) ?? BY_ID.get(ALIAS[v.replace(/[-_ ]/g, '')] ?? ''); };
/** The button a purpose or one of its kinds belongs to. */
export const parentOf = (id: string): Purpose | undefined => PURPOSES.find((p) => p.id === id || p.kinds.some((k) => k.id === id));
/** A name that makes sense on its own, such as "Removal: Destroy". */
export function purposeName(id: string): string {
  const p = parentOf(id), k = purpose(id);
  if (!k) return id;
  if (!p || p.id === k.id || p.id === 'interaction') return k.name;
  return `${p.name}: ${k.name.toLowerCase().replace(/ instead$/, '')}`;
}
