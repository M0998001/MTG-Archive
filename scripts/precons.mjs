// Packs the decks Wizards has sold ready to play. The lists are kept by github.com/taw/magic-preconstructed-decks-data, in MTGJSON's set codes.
export const PRECONS = 'https://raw.githubusercontent.com/taw/magic-preconstructed-decks-data/master/decks_v2.json';

/** Paper decks that are played as they come. Boosters, drops, land packs, half decks and decks that only exist online aren't. */
const KINDS = new Set(['Commander Deck', 'Theme Deck', 'Intro Pack', 'Planeswalker Deck', 'Duel Deck', 'Event Deck', 'Modern Event Deck', 'Challenger Deck', 'Pioneer Challenger Deck', 'Starter Deck', 'Starter Kit', 'Spellslinger Starter Kit',
  'Welcome Deck', 'Game Night Deck', 'Guild Kit', 'Brawl Deck', 'Clash Pack', 'Premium Deck', 'Enhanced Deck', 'Advanced Deck', 'Planechase Deck', 'Archenemy Deck', 'World Championship Deck', 'Pro Tour Deck', 'Dandan Deck']);
const formatOf = (f) => (/\bcommander\b/.test(f ?? '') ? 'commander' : f === 'brawl' ? 'standardbrawl' : f === 'modern' || f === 'pioneer' ? f : 'casual');

/** Cards in two parts are numbered by their first part there, as 71a, where the card itself is 71. */
const numberOf = (c) => (c.name.includes(' // ') ? c.number.replace(/(\d)a$/, '$1') : c.number);

/**
 * Each deck is [name, kind, set, date, format, commanders, main deck, sideboard]. Cards are pairs of numbers: twice the place in `cards`, plus one
 * for a foil, then how many. `cards` has "set number name".
 */
export function packPrecons(raw) {
  const cards = new Map(), sets = new Map(), kinds = new Map();
  const at = (m, k) => { if (!m.has(k)) m.set(k, m.size); return m.get(k); };
  const line = (list) => (list ?? []).flatMap((c) => [at(cards, `${c.set_code.toLowerCase()} ${numberOf(c)} ${c.name}`) * 2 + (c.foil ? 1 : 0), c.count]);
  const count = (list) => (list ?? []).reduce((n, c) => n + c.count, 0);
  const decks = raw.filter((d) => KINDS.has(d.type) && count(d.cards) + count(d.commander) >= 30)
    .sort((a, b) => b.release_date.localeCompare(a.release_date) || a.name.localeCompare(b.name))
    .map((d) => [d.name, at(kinds, d.type), at(sets, d.set_name), d.release_date, formatOf(d.format), line(d.commander), line(d.cards), line(d.sideboard)]);
  return { v: 1, kinds: [...kinds.keys()], sets: [...sets.keys()], cards: [...cards.keys()], decks };
}
