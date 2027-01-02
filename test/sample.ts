// A small card set in Scryfall's format for tests and local development.
// Ids, set numbers and popularity are made up. Names and rules text follow the real cards closely enough to test with.
import { createHash } from 'node:crypto';
import { Compactor, FORMATS } from '../scripts/compact.mjs';
import { resolveTags } from '../scripts/tags.mjs';
import { CardDB } from '../src/core/cards.ts';

export const uuid = (s: string) => { const h = createHash('md5').update(s).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };

const SETS: Record<string, [string, string, string]> = {
  lea: ['Limited Edition Alpha', 'core', '1993-08-05'], leb: ['Limited Edition Beta', 'core', '1993-10-04'], ice: ['Ice Age', 'expansion', '1995-06-03'], usg: ["Urza's Saga", 'expansion', '1998-10-12'],
  m10: ['Magic 2010', 'core', '2009-07-17'], m21: ['Core Set 2021', 'core', '2020-07-03'], cmr: ['Commander Legends', 'draft_innovation', '2020-11-20'], '2xm': ['Double Masters', 'masters', '2020-08-07'],
  mh3: ['Modern Horizons 3', 'draft_innovation', '2024-06-14'], fdn: ['Foundations', 'core', '2024-11-15'], znr: ['Zendikar Rising', 'expansion', '2020-09-25'], lcc: ['The Lost Caverns of Ixalan Commander', 'commander', '2023-11-17'],
  eld: ['Throne of Eldraine', 'expansion', '2019-10-04'], isd: ['Innistrad', 'expansion', '2011-09-30'], tfdn: ['Foundations Tokens', 'token', '2024-11-15'], pal: ['Arena Promos', 'promo', '2001-01-01'], vma: ['Vintage Masters', 'masters', '2014-06-16'], neo: ['Kamigawa: Neon Dynasty', 'expansion', '2022-02-18'],
};
// Which formats each kind of card is legal in, by position in FORMATS.
const L: Record<string, string> = {
  all: 'lllllllllllllN'.replace('N', 'n'), eternal: 'nnnllnlnlnllnn', modern: 'nnlllnlnlnlnnn', pauper: 'nnllllllllllln', pioneer: 'nlllLnlnlnlnnn'.toLowerCase(), std: 'lllllnlllnlnnn', none: 'nnnnnnnnnnnnnn',
};
type C = { n: string; m?: string; t: string; o?: string; pt?: string; ci?: string; c?: string; leg?: string; rank?: number; tags?: string[]; sets: string[]; r?: string; k?: string[]; prod?: string; extra?: object; faces?: object[]; layout?: string; ban?: string; restrict?: string };

const land = (n: string, c: string): C => ({ n, t: `Basic Land — ${n}`, o: `({T}: Add {${c}}.)`, ci: c, c: '', leg: 'all', prod: c, sets: ['lea 290', 'm10 240', 'fdn 280'], r: 'common' });
export const CARDS: C[] = [
  land('Plains', 'W'), land('Island', 'U'), land('Swamp', 'B'), land('Mountain', 'R'), land('Forest', 'G'),
  { n: 'Delver of Secrets // Delver of Secrets', t: 'Card // Card', ci: '', leg: 'none', sets: ['tfdn 51 back'], r: 'common', layout: 'art_series', faces: [{ name: 'Delver of Secrets', type_line: 'Card', mana_cost: '', oracle_text: '', colors: [] }, { name: 'Delver of Secrets', type_line: 'Card', mana_cost: '', oracle_text: '', colors: [] }] },
  { n: 'Summon: Choco/Mog', m: '{W}', t: 'Enchantment Creature — Saga Bird Moogle', pt: '2/2', leg: 'none', rank: 20009, sets: ['usg 909'], r: 'common' },
  { n: 'Lightning Bolt', m: '{R}', t: 'Instant', o: 'Lightning Bolt deals 3 damage to any target.', leg: 'pauper', rank: 60, tags: ['spot-removal', 'burn-any'], sets: ['lea 161', 'leb 162', 'm10 146', '2xm 129 f'], r: 'common' },
  { n: 'Black Lotus', m: '{0}', t: 'Artifact', o: '{T}, Sacrifice Black Lotus: Add three mana of any one color.', leg: 'none', restrict: 'vintage', ban: 'legacy commander duel', rank: 9000, tags: ['ramp'], sets: ['lea 232', 'vma 4 digital'], r: 'rare', prod: 'WUBRG', extra: { reserved: true } },
  { n: 'Sol Ring', m: '{1}', t: 'Artifact', o: '{T}: Add {C}{C}.', leg: 'none', restrict: 'vintage', ban: 'legacy oathbreaker duel', rank: 1, tags: ['ramp'], sets: ['lea 269', 'cmr 472', 'lcc 311'], r: 'uncommon', prod: 'C', extra: {} },
  { n: 'Arcane Signet', m: '{2}', t: 'Artifact', o: "{T}: Add one mana of any color in your commander's color identity.", leg: 'eternal', rank: 2, tags: ['ramp'], sets: ['eld 331', 'cmr 297', 'lcc 299'], r: 'common', prod: 'WUBRG' },
  { n: 'Command Tower', t: 'Land', o: "{T}: Add one mana of any color in your commander's color identity.", leg: 'eternal', rank: 3, sets: ['cmr 350', 'lcc 322'], r: 'common', prod: 'WUBRG', c: '' },
  { n: 'Counterspell', m: '{U}{U}', t: 'Instant', o: 'Counter target spell.', leg: 'pauper', rank: 15, tags: ['counterspell'], sets: ['lea 54', 'ice 64', 'mh3 303 foil'], r: 'uncommon' },
  { n: 'Swords to Plowshares', m: '{W}', t: 'Instant', o: 'Exile target creature. Its controller gains life equal to its power.', leg: 'eternal', rank: 6, tags: ['spot-removal'], sets: ['lea 40', 'ice 54', 'cmr 387'], r: 'uncommon' },
  { n: 'Serra Angel', m: '{3}{W}{W}', t: 'Creature — Angel', o: 'Flying, vigilance', pt: '4/4', leg: 'all', rank: 5200, sets: ['lea 39', 'fdn 147'], r: 'uncommon', k: ['Flying', 'Vigilance'] },
  { n: 'Llanowar Elves', m: '{G}', t: 'Creature — Elf Druid', o: '{T}: Add {G}.', pt: '1/1', leg: 'all', rank: 40, tags: ['ramp', 'mana-dork'], sets: ['lea 210', 'm10 189', 'fdn 227'], r: 'common', prod: 'G' },
  { n: 'Elvish Mystic', m: '{G}', t: 'Creature — Elf Druid', o: '{T}: Add {G}.', pt: '1/1', leg: 'modern', rank: 80, tags: ['ramp', 'mana-dork'], sets: ['cmr 224'], r: 'common', prod: 'G' },
  { n: 'Elvish Archdruid', m: '{1}{G}{G}', t: 'Creature — Elf Druid', o: 'Other Elf creatures you control get +1/+1.\n{T}: Add {G} for each Elf you control.', pt: '2/2', leg: 'std', rank: 900, tags: ['ramp', 'anthem', 'creature-count-matters'], sets: ['m10 176', 'fdn 215'], r: 'rare', prod: 'G' },
  { n: 'Imperious Perfect', m: '{2}{G}', t: 'Creature — Elf Warrior', o: 'Other Elves you control get +1/+1.\n{G}, {T}: Create a 1/1 green Elf Warrior creature token.', pt: '2/2', leg: 'modern', rank: 1900, tags: ['anthem', 'repeatable-token-generator'], sets: ['cmr 236'], r: 'uncommon' },
  { n: 'Elvish Visionary', m: '{1}{G}', t: 'Creature — Elf Shaman', o: 'When Elvish Visionary enters, draw a card.', pt: '1/1', leg: 'all', rank: 1500, tags: ['pure-draw'], sets: ['m10 180'], r: 'common' },
  { n: 'Beast Whisperer', m: '{2}{G}{G}', t: 'Creature — Elf Druid', o: 'Whenever you cast a creature spell, draw a card.', pt: '2/3', leg: 'std', rank: 70, tags: ['draw-engine', 'repeatable-pure-draw'], sets: ['fdn 98'], r: 'rare' },
  { n: 'Harmonize', m: '{2}{G}{G}', t: 'Sorcery', o: 'Draw three cards.', leg: 'pauper', rank: 160, tags: ['pure-draw', 'burst-draw'], sets: ['cmr 233'], r: 'uncommon' },
  { n: 'Cultivate', m: '{2}{G}', t: 'Sorcery', o: 'Search your library for up to two basic land cards, reveal those cards, put one onto the battlefield tapped and the other into your hand, then shuffle.', leg: 'pauper', rank: 12, tags: ['ramp', 'land-ramp', 'tutor', 'tutor-land'], sets: ['m21 177', 'cmr 428'], r: 'uncommon' },
  { n: 'Beast Within', m: '{2}{G}', t: 'Instant', o: 'Destroy target permanent. Its controller creates a 3/3 green Beast creature token.', leg: 'eternal', rank: 14, tags: ['spot-removal'], sets: ['cmr 219'], r: 'uncommon' },
  { n: 'Ezuri, Renegade Leader', m: '{1}{G}{G}', t: 'Legendary Creature — Elf Warrior', o: '{G}: Regenerate another target Elf.\n{2}{G}{G}{G}: Elf creatures you control get +3/+3 and gain trample until end of turn.', pt: '2/2', leg: 'modern', rank: 2500, sets: ['cmr 226'], r: 'rare' },
  { n: 'Lathril, Blade of the Elves', m: '{2}{B}{G}', t: 'Legendary Creature — Elf Noble', o: 'Menace\nWhenever Lathril deals combat damage to a player, create that many 1/1 green Elf Warrior creature tokens.\n{T}, Tap ten untapped Elves you control: Each opponent loses 10 life and you gain 10 life.', pt: '2/3', leg: 'std', rank: 1800, tags: ['repeatable-token-generator'], sets: ['fdn 242'], r: 'mythic', k: ['Menace'] },
  { n: 'Craterhoof Behemoth', m: '{5}{G}{G}{G}', t: 'Creature — Beast', o: 'Haste\nWhen Craterhoof Behemoth enters, creatures you control gain trample and get +X/+X until end of turn, where X is the number of creatures you control.', pt: '5/5', leg: 'modern', rank: 300, tags: ['overrun', 'creature-count-matters'], sets: ['2xm 159'], r: 'mythic', k: ['Haste'] },
  { n: 'Putrefy', m: '{1}{B}{G}', t: 'Instant', o: "Destroy target artifact or creature. It can't be regenerated.", leg: 'modern', rank: 450, tags: ['spot-removal'], sets: ['cmr 289'], r: 'uncommon' },
  { n: 'Damnation', m: '{2}{B}{B}', t: 'Sorcery', o: "Destroy all creatures. They can't be regenerated.", leg: 'modern', rank: 210, tags: ['sweeper'], sets: ['2xm 87'], r: 'rare' },
  { n: 'Wrath of God', m: '{2}{W}{W}', t: 'Sorcery', o: "Destroy all creatures. They can't be regenerated.", leg: 'eternal', rank: 180, tags: ['sweeper'], sets: ['lea 45', '2xm 37'], r: 'rare' },
  { n: 'Demonic Tutor', m: '{1}{B}', t: 'Sorcery', o: 'Search your library for a card, put that card into your hand, then shuffle.', leg: 'none', restrict: 'vintage', ban: 'legacy duel', rank: 22, tags: ['tutor'], sets: ['lea 105'], r: 'uncommon', extra: { game_changer: true } },
  { n: "Night's Whisper", m: '{1}{B}', t: 'Sorcery', o: 'You draw two cards and you lose 2 life.', leg: 'pauper', rank: 90, tags: ['pure-draw'], sets: ['2xm 100'], r: 'common' },
  { n: 'Overgrown Tomb', t: 'Land — Swamp Forest', o: "({T}: Add {B} or {G}.)\nAs Overgrown Tomb enters, you may pay 2 life. If you don't, it enters tapped.", ci: 'BG', c: '', leg: 'pioneer', rank: 25, sets: ['2xm 400'], r: 'rare', prod: 'BG' },
  { n: 'Woodland Cemetery', t: 'Land', o: 'Woodland Cemetery enters tapped unless you control a Swamp or a Forest.\n{T}: Add {B} or {G}.', ci: 'BG', c: '', leg: 'pioneer', rank: 55, sets: ['isd 249'], r: 'rare', prod: 'BG' },
  { n: 'Relentless Rats', m: '{1}{B}{B}', t: 'Creature — Rat', o: 'Relentless Rats gets +1/+1 for each other creature on the battlefield named Relentless Rats.\nA deck can have any number of cards named Relentless Rats.', pt: '2/2', leg: 'modern', rank: 3000, sets: ['m10 111'], r: 'uncommon' },
  { n: 'Seven Dwarves', m: '{2}{R}', t: 'Creature — Dwarf', o: 'Seven Dwarves gets +1/+1 for each other creature named Seven Dwarves you control.\nA deck can have up to seven cards named Seven Dwarves.', pt: '2/2', leg: 'modern', rank: 4000, sets: ['eld 141'], r: 'common' },
  { n: 'Delver of Secrets // Insectile Aberration', t: 'Creature — Human Wizard // Creature — Human Insect', ci: 'U', leg: 'pauper', rank: 2200, sets: ['isd 51 back'], r: 'common', layout: 'transform', k: ['Flying', 'Transform'], m: '{U}',
    faces: [{ name: 'Delver of Secrets', mana_cost: '{U}', type_line: 'Creature — Human Wizard', oracle_text: 'At the beginning of your upkeep, look at the top card of your library. You may reveal that card. If an instant or sorcery card is revealed this way, transform Delver of Secrets.', power: '1', toughness: '1', colors: ['U'] }, { name: 'Insectile Aberration', mana_cost: '', type_line: 'Creature — Human Insect', oracle_text: 'Flying', power: '3', toughness: '2', colors: ['U'] }] },
  { n: 'Bonecrusher Giant // Stomp', t: 'Creature — Giant // Instant — Adventure', ci: 'R', leg: 'pioneer', rank: 1200, sets: ['eld 115'], r: 'rare', layout: 'adventure', m: '{2}{R}',
    faces: [{ name: 'Bonecrusher Giant', mana_cost: '{2}{R}', type_line: 'Creature — Giant', oracle_text: 'Whenever Bonecrusher Giant becomes the target of a spell, Bonecrusher Giant deals 2 damage to that spell’s controller.', power: '4', toughness: '3', colors: ['R'] }, { name: 'Stomp', mana_cost: '{1}{R}', type_line: 'Instant — Adventure', oracle_text: "Damage can't be prevented this turn. Stomp deals 2 damage to any target.", colors: ['R'] }] },
  { n: 'Emeritus of Conflict // Lightning Bolt', t: 'Creature — Human Wizard // Instant', ci: 'R', leg: 'eternal', rank: 5000, sets: ['fdn 900'], r: 'rare', layout: 'prepare', m: '{1}{R}',
    faces: [{ name: 'Emeritus of Conflict', mana_cost: '{1}{R}', type_line: 'Creature — Human Wizard', oracle_text: 'Haste', power: '2', toughness: '2', colors: ['R'] }, { name: 'Lightning Bolt', mana_cost: '{R}', type_line: 'Instant', oracle_text: 'Lightning Bolt deals 3 damage to any target.', colors: ['R'] }] },
  { n: 'Goblin Grenade', m: '{R}', t: 'Sorcery', o: 'As an additional cost to cast this spell, sacrifice a Goblin.\nGoblin Grenade deals 5 damage to any target.', leg: 'modern', rank: 4000, tags: ['burn-player', 'spot-removal'], sets: ['m10 139'], r: 'uncommon' },
  { n: 'Sample Goblin', m: '{R}', t: 'Creature — Goblin Scout', o: 'Haste', pt: '1/1', leg: 'modern', rank: 9000, sets: ['m10 140'], r: 'common' },
  { n: 'Sample Scholar // Sample, the Awakened', t: 'Legendary Creature — Human Wizard // Legendary Planeswalker — Sample', ci: 'U', leg: 'eternal', rank: 8000, sets: ['isd 901 back'], r: 'mythic', layout: 'transform', m: '{1}{U}',
    faces: [{ name: 'Sample Scholar', mana_cost: '{1}{U}', type_line: 'Legendary Creature — Human Wizard', oracle_text: '', power: '1', toughness: '1', colors: ['U'] }, { name: 'Sample, the Awakened', mana_cost: '', type_line: 'Legendary Planeswalker — Sample', oracle_text: '+1: Draw a card.', loyalty: '4', colors: ['U'] }] },
  { n: 'Sample Beast // Sample Roar', t: 'Creature — Beast // Sorcery', ci: 'U', leg: 'eternal', rank: 8000, sets: ['znr 902 back'], r: 'rare', layout: 'modal_dfc', m: '{2}{U}',
    faces: [{ name: 'Sample Beast', mana_cost: '{2}{U}', type_line: 'Creature — Beast', oracle_text: '', power: '3', toughness: '3', colors: ['U'] }, { name: 'Sample Roar', mana_cost: '{U}', type_line: 'Sorcery', oracle_text: 'Draw a card.', colors: ['U'] }] },
  { n: 'Sample Rebirth // Sample Mire', t: 'Instant // Land', ci: 'B', leg: 'eternal', rank: 8001, sets: ['znr 903 back'], r: 'uncommon', layout: 'modal_dfc', m: '{B}', prod: 'B',
    faces: [{ name: 'Sample Rebirth', mana_cost: '{B}', type_line: 'Instant', oracle_text: 'You lose 2 life.', colors: ['B'] }, { name: 'Sample Mire', mana_cost: '', type_line: 'Land', oracle_text: 'This land enters tapped.\n{T}: Add {B}.', colors: [] }] },
  { n: 'Tymna the Weaver', m: '{1}{W}{B}', t: 'Legendary Creature — Human Cleric', o: 'Lifelink\nAt the beginning of each of your postcombat main phases, you may pay X life, where X is the number of opponents that were dealt combat damage this turn. If you do, draw X cards.\nPartner (You can have two commanders if both have partner.)', pt: '2/2', leg: 'eternal', rank: 1600, sets: ['cmr 540'], r: 'rare', k: ['Lifelink', 'Partner'] },
  { n: 'Thrasios, Triton Hero', m: '{G}{U}', t: 'Legendary Creature — Merfolk Wizard', o: '{4}: Scry 1, then reveal the top card of your library. If it’s a land card, put it onto the battlefield tapped. Otherwise, draw a card.\nPartner (You can have two commanders if both have partner.)', pt: '1/3', leg: 'eternal', rank: 1700, sets: ['cmr 541'], r: 'rare', k: ['Scry', 'Partner'] },
  { n: 'Jace, the Mind Sculptor', m: '{2}{U}{U}', t: 'Legendary Planeswalker — Jace', o: "+2: Look at the top card of target player's library. You may put that card on the bottom of that player's library.\n0: Draw three cards, then put two cards from your hand on top of your library in any order.\n−1: Return target creature to its owner's hand.", leg: 'eternal', rank: 1400, sets: ['2xm 56'], r: 'mythic', extra: { loyalty: '3' } },
  { n: 'Tarmogoyf', m: '{1}{G}', t: 'Creature — Lhurgoyf', o: "Tarmogoyf's power is equal to the number of card types among cards in all graveyards and its toughness is equal to that number plus 1.", pt: '*/1+*', leg: 'modern', rank: 2600, sets: ['2xm 185'], r: 'mythic' },
  { n: 'Fireball', m: '{X}{R}', t: 'Sorcery', o: 'This spell costs {1} more to cast for each target beyond the first.\nFireball deals X damage divided evenly, rounded down, among any number of targets.', leg: 'pauper', rank: 6000, tags: ['spot-removal'], sets: ['lea 150', 'm10 136'], r: 'uncommon' },
  { n: 'Æther Vial', m: '{1}', t: 'Artifact', o: 'At the beginning of your upkeep, you may put a charge counter on Aether Vial.', leg: 'eternal', rank: 700, sets: ['2xm 233'], r: 'rare' },
  { n: 'Boros Charm', m: '{R}{W}', t: 'Instant', o: 'Choose one —\n• Boros Charm deals 4 damage to target player or planeswalker.\n• Permanents you control gain indestructible until end of turn.\n• Target creature gains double strike until end of turn.', leg: 'modern', rank: 130, tags: ['protects-all'], sets: ['cmr 268', 'fdn 655'], r: 'uncommon' },
  { n: 'Kitchen Finks', m: '{1}{G/W}{G/W}', t: 'Creature — Ouphe', o: 'When Kitchen Finks enters, you gain 2 life.\nPersist', pt: '3/2', leg: 'modern', rank: 3800, sets: ['cmr 999'], r: 'uncommon', k: ['Persist'] },
  { n: 'Common Black Removal', m: '{1}{B}', t: 'Enchantment', o: 'You lose 1 life.', leg: 'none', rank: 20000, sets: ['2xm 543'], r: 'common' },
  { n: 'Sample Assault', m: '{3}{R}', t: 'Sorcery', o: 'Untap all creatures that attacked this turn. After this main phase, there is an additional combat phase followed by an additional main phase.', leg: 'eternal', rank: 20001, sets: ['usg 901'], r: 'rare' },
  { n: 'Sample Hourglass', m: '{4}{U}', t: 'Sorcery', o: 'Take an extra turn after this one. Exile Sample Hourglass.', leg: 'eternal', rank: 20002, tags: ['extra-turn'], sets: ['usg 902'], r: 'rare' },
  { n: 'Sample Sundial', m: '{5}{U}', t: 'Sorcery', o: 'Take an extra turn after this one.', leg: 'eternal', rank: 20003, tags: ['extra-turn'], sets: ['usg 903'], r: 'rare' },
  { n: 'Sample Triumph', m: '{6}{W}', t: 'Enchantment', o: 'At the beginning of your upkeep, if you have 60 or more life, you win the game.', leg: 'eternal', rank: 20004, tags: ['alternate-win-condition'], sets: ['usg 904'], r: 'rare' },
  { n: 'Sample Sentry', m: '{1}{U}', t: 'Legendary Creature — Wall', o: 'Defender', pt: '0/4', leg: 'eternal', rank: 20005, sets: ['usg 905'], r: 'rare', k: ['Defender'] },
  { n: 'About Face', m: '{R}', t: 'Instant', o: "Switch target creature's power and toughness until end of turn.", leg: 'eternal', rank: 20007, sets: ['usg 907'], r: 'common' },
  { n: '1996 World Champion', m: '{W}{U}{B}{R}{G}', t: 'Legendary Creature', pt: '*/*', leg: 'none', rank: 20008, sets: ['usg 908'], r: 'mythic' },
  { n: 'Sample Relic', m: '{4}', t: 'Artifact', o: 'Whenever you cast a spell, scry 1.', leg: 'eternal', rank: 20006, sets: ['usg 906'], r: 'rare' },
  { n: 'Elf Warrior', t: 'Token Creature — Elf Warrior', pt: '1/1', ci: 'G', c: 'G', leg: 'none', sets: ['tfdn 12'], r: 'common', layout: 'token' },
  // Last, so the cards above keep their places, which the practice games are seeded from.
  { n: 'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', t: 'Enchantment — Saga // Enchantment Creature — Goblin Shaman', ci: 'R', leg: 'eternal', sets: ['neo 141 back'], r: 'rare', layout: 'transform', m: '{2}{R}',
    faces: [{ name: 'Fable of the Mirror-Breaker', mana_cost: '{2}{R}', type_line: 'Enchantment — Saga', oracle_text: '(As this Saga enters and after your draw step, add a lore counter.)', colors: ['R'] }, { name: 'Reflection of Kiki-Jiki', mana_cost: '', type_line: 'Enchantment Creature — Goblin Shaman', oracle_text: '{1}, {T}: Create a token that is a copy of another target nonlegendary creature you control.', power: '2', toughness: '2', colors: ['R'] }] },
];

/** A made-up TCGplayer product number for a printing. */
export const product = (n: string, s: string) => parseInt(uuid(`tcg/${n}/${s.split(' ').slice(0, 2).join(' ')}`).slice(0, 6), 16) + 1;
/** Three made-up precons, as the list of them has them. One card's number is wrong and one card doesn't exist. */
export const samplePrecons = () => {
  const c = (name: string, set_code: string, number: string, count = 1, foil = false) => ({ name, set_code, number, count, foil });
  return [
    { name: 'Elven Sample', type: 'Commander Deck', format: 'commander', set_name: 'Sample Commander', release_date: '2026-10-02', commander: [c('Lathril, Blade of the Elves', 'fdn', '242', 1, true)], cards: [c('Lightning Bolt', 'm10', '146'), c('Sol Ring', 'lcc', '9999'), c('No Such Card', 'lea', '1'), c('Forest', 'm10', '240', 96)], sideboard: [] },
    { name: 'Burning Sample', type: 'Theme Deck', format: 'standard', set_name: 'Magic 2010', release_date: '2009-07-17', commander: [], cards: [c('Lightning Bolt', 'm10', '146', 4), c('Mountain', 'm10', '240', 56)], sideboard: [c('Fireball', 'm10', '1', 2)] },
    { name: 'A box of things', type: 'Box Set', format: null, set_name: 'Magic 2010', release_date: '2009-07-17', commander: [], cards: [c('Forest', 'm10', '240', 60)], sideboard: [] },
  ];
};
/** Two made-up combos, in Commander Spellbook's format. */
export const sampleCombos = () => [['1-2', ['Kitchen Finks', 'Elvish Archdruid'], 'Infinite damage', [], 900], ['3-4', ['Llanowar Elves', 'Æther Vial', 'Imperious Perfect'], 'Infinite colored mana', ['Sacrifice Outlet'], 60], ['5-6', ['Lightning Bolt', 'Counterspell'], 'Put a card into your hand', [], 10]].map(([id, uses, makes, needs, popularity]) => ({ id, status: 'OK', legalities: { commander: true }, popularity, uses: (uses as string[]).map((n) => ({ card: { oracleId: uuid(n), name: n }, mustBeCommander: false })), produces: [{ feature: { name: makes, status: 'S' } }], requires: (needs as string[]).map((name) => ({ template: { name } })), manaValueNeeded: 2 }));
export const TAKEN = '2026-12-18T20:04:47.000Z';
const DAY = Math.floor(Date.parse(TAKEN) / 864e5);
/** Prices in cents. Serra Angel has never sold, and Sol Ring's price hasn't moved for a week. */
export const samplePrices = (taken = TAKEN) => ({ taken, from: DAY - 20, found: { [`${product('Lightning Bolt', 'm10 146')}/n`]: [173, 75], [`${product('Lightning Bolt', 'm10 146')}/f`]: [1250, 784], [`${product('Lightning Bolt', '2xm 129')}/f`]: [400, 300], [`${product('Sol Ring', 'cmr 472')}/n`]: [150, 90], [`${product('Black Lotus', 'lea 232')}/n`]: [2500000, 0], [`${product('Serra Angel', 'lea 39')}/n`]: [0, 79900], [`${product('Putrefy', 'cmr 289')}/n`]: [25, 10], [`${product('Beast Within', 'cmr 219')}/n`]: [200, 100] }, before: { [`${product('Sol Ring', 'cmr 472')}/n`]: [150, 80, DAY - 7], [`${product('Putrefy', 'cmr 289')}/n`]: [25, 10, DAY - 20], [`${product('Lightning Bolt', 'm10 146')}/n`]: [160, 70, DAY - 9] } });
export function scryfallCards(): any[] {
  return CARDS.flatMap((c) => c.sets.map((s) => {
    const [set, cn, ...flags] = s.split(' ');
    const [name, type, date] = SETS[set];
    const colors = c.c !== undefined ? [...c.c] : [...new Set((c.m ?? '').match(/[WUBRG]/g) ?? [...(c.ci ?? '')])];
    const ci = c.ci !== undefined ? [...c.ci] : [...new Set(`${c.m ?? ''}${c.o ?? ''}`.match(/(?<=[{/])[WUBRG](?=[}/])/g) ?? [])];
    const legal = L[c.leg ?? 'none'];
    const legalities = Object.fromEntries(FORMATS.map((f: string, i: number) => [f, (c.ban ?? '').split(' ').includes(f) ? 'banned' : (c.restrict ?? '').split(' ').includes(f) ? 'restricted' : legal[i] === 'l' || (c.n === 'Sol Ring' && f === 'commander') || (c.n === 'Demonic Tutor' && f === 'commander') ? 'legal' : 'not_legal']));
    const mv = [...(c.m ?? '').matchAll(/\{([^}]+)\}/g)].reduce((n, [, x]) => n + (/^\d+$/.test(x) ? +x : x === 'X' ? 0 : 1), 0);
    const [power, toughness] = c.pt?.split('/') ?? [];
    return {
      object: 'card', id: uuid(`${c.n}/${s}`), oracle_id: uuid(c.n), name: c.n, lang: 'en', released_at: date, layout: c.layout ?? 'normal', image_status: 'highres_scan',
      ...(flags.includes('back') ? {} : { image_uris: { normal: 'x' } }), mana_cost: c.faces ? undefined : c.m ?? '', cmc: mv, type_line: c.t, ...(c.faces ? { card_faces: c.faces.map((f) => ({ ...f, ...(flags.includes('back') ? { image_uris: { normal: 'x' } } : {}) })) } : { oracle_text: c.o ?? '', power, toughness, colors }),
      color_identity: ci, keywords: c.k ?? [], produced_mana: c.prod ? [...c.prod] : undefined, legalities, games: flags.includes('digital') ? ['mtgo'] : ['paper'], digital: flags.includes('digital'),
      finishes: flags.includes('foil') ? ['foil'] : set.length === 3 && +date.slice(0, 4) > 1999 ? ['nonfoil', 'foil'] : ['nonfoil'], set, set_name: name, set_type: type, collector_number: cn, rarity: c.r ?? 'common', artist: 'Sample Artist', illustration_id: uuid(`art/${c.n}/${flags.includes('f') ? 2 : 1}`),
      border_color: 'black', frame: +date.slice(0, 4) < 1997 ? '1993' : '2015', full_art: false, edhrec_rank: c.rank, tcgplayer_id: product(c.n, s), reserved: false, ...c.extra,
    };
  }));
}
export function sampleTags() {
  const m = new Map<string, string[]>();
  for (const c of CARDS) for (const t of c.tags ?? []) m.set(t, [...(m.get(t) ?? []), uuid(c.n)]);
  return [...m].map(([slug, ids]) => ({ id: uuid(`tag/${slug}`), slug, child_ids: [], parent_ids: [], taggings: ids.map((oracle_id) => ({ oracle_id })) }));
}
export const sampleSets = () => Object.entries(SETS).map(([code, [name, set_type, released_at]]) => ({ code, name, set_type, released_at, icon_svg_uri: `https://svgs.scryfall.io/sets/${code}.svg?1`, card_count: 300 }));
export function sampleDB(): CardDB { return sampleParts().db; }
export function sampleParts() {
  const c = new Compactor();
  for (const x of scryfallCards()) c.add(x);
  const r = c.finish(sampleSets() as never, resolveTags(sampleTags()) as never);
  return { db: new CardDB(JSON.parse(JSON.stringify(r.cards)), JSON.parse(JSON.stringify(r.prints))), tcg: r.tcg };
}
if (process.argv[2] === '--write') {
  const { writeFile } = await import('node:fs/promises');
  await writeFile(process.argv[3], JSON.stringify({ cards: scryfallCards(), sets: sampleSets(), tags: sampleTags(), combos: sampleCombos(), precons: samplePrecons(), prices: samplePrices(process.argv[4]), updated: '2026-12-18T22:06:38Z' }));
}
