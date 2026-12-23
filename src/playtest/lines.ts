// Combos a pilot knows about: the ones Commander Spellbook lists that are entirely in its deck.
import type { Combo } from '../core/combos.ts';

/** One combo that ends the game. */
export type Line = {
  cards: { name: string; /** Has to be untapped, and for a creature to have been here since the turn began. */ slow: boolean; /** Paid for with the endless mana the others make. */ last?: boolean }[];
  makes: string;
  /** Mana it takes once its permanents are in play. */ mana: number;
  /** Needs the others to be hurt, rather than winning outright. */ harm: boolean;
};

const OUTRIGHT = /^(?:you )?win the game$|^(?:each opponent|all opponents) loses? the game$|^infinite turns$/i;
const HARM = /^(?:near-)?infinite (?:combat |colorless |noncombat )?(?:damage|life ?loss|lifeloss)(?: to (?:each opponent|any target|all opponents|each player))?$|^infinite creature tokens with haste$/i;

const OWN = [["Thassa's Oracle", 'Demonic Consultation'], ['Gravecrawler', 'Phyrexian Altar']];

/** Cards that turn endless mana into a win, and whether it has to be colored. */
const OUTLETS = new Map([['Walking Ballista', false], ['Torment of Hailfire', true], ['Exsanguinate', true], ['Debt to the Deathless', true], ['Crackle with Power', true], ['Comet Storm', true], ['Fireball', true], ['Finale of Devastation', true]]);
const MANA = /^infinite (?:(colorless)|colored) mana$/i;

/** Only what needs nothing besides its own cards, and really finishes the game. Endless life alone doesn't, and endless mana needs something in the deck to spend it on. */
export function linesOf(complete: Combo[], deck: Iterable<string> = []): Line[] {
  const outlets = [...new Set(deck)].filter((n) => OUTLETS.has(n));
  return complete.flatMap((c) => {
    // These two have rules of their own.
    if (OWN.some((pair) => pair.every((n) => c.cards.some((x) => x.name === n)))) return [];
    if (c.needs.length || c.cards.length < 2) return [];
    const outright = c.makes.find((m) => OUTRIGHT.test(m)), harm = c.makes.find((m) => HARM.test(m)), makes = outright ?? harm;
    const cards = c.cards.map((x) => ({ name: x.name, slow: /\{[TQ]\}/.test(x.text) }));
    if (!makes) {
      const mana = c.makes.filter((m) => MANA.test(m)), colored = mana.some((m) => !/colorless/i.test(m));
      return mana.length ? outlets.filter((n) => (colored || !OUTLETS.get(n)) && !cards.some((x) => x.name === n)).map((name) => ({ cards: [...cards, { name, slow: false, last: true }], makes: mana[0], mana: c.mana, harm: true })) : [];
    }
    return [{ cards, makes, mana: c.mana, harm: !outright }];
  }).slice(0, 60);
}
