// Other ways to play a card: for less, from the graveyard, face down, in the middle of combat, or a turn later.
import type { Cost, Filter } from './reader.ts';

export type Way = {
  k: 'dash' | 'blitz' | 'evoke' | 'warp' | 'spectacle' | 'surge' | 'prowl' | 'freerunning' | 'madness' | 'foretell' | 'plot' | 'miracle' | 'escape' | 'jump' | 'retrace' | 'harmonize' | 'mayhem' | 'ninjutsu' | 'sneak' | 'prototype' | 'impending' | 'rebound' | 'morph' | 'web';
  /** What it costs. Without one, what the card itself does. */ cost?: Cost;
  /** That much less than the card's own cost. */ less?: number;
  /** Cards exiled from the graveyard with it, or turns until it wakes up. */ n?: number;
  /** A card of this color from the hand pays for it. */ pitch?: number;
  /** Its size when it's played this way. */ p?: number; t?: number;
  /** From the command zone as well. */ boss?: boolean; /** From the graveyard. */ grave?: boolean;
  /** Gets a +1/+1 counter as it's turned up, or has ward while it's down. */ mega?: boolean; cloaked?: boolean;
};
/** Something in play that lets other cards be played that way. */
export type Lent = { filter: Filter; way: Way };

const COLOR = ['white', 'blue', 'black', 'red', 'green'], N = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const NAME: Record<string, Way['k']> = { 'Dash': 'dash', 'Blitz': 'blitz', 'Evoke': 'evoke', 'Warp': 'warp', 'Spectacle': 'spectacle', 'Surge': 'surge', 'Prowl': 'prowl', 'Freerunning': 'freerunning', 'Madness': 'madness', 'Foretell': 'foretell', 'Plot': 'plot', 'Miracle': 'miracle', 'Harmonize': 'harmonize', 'Mayhem': 'mayhem', 'Ninjutsu': 'ninjutsu', 'Commander ninjutsu': 'ninjutsu', 'Sneak': 'sneak', 'Morph': 'morph', 'Megamorph': 'morph', 'Disguise': 'morph', 'Web-slinging': 'web' };

/** What a line like "Dash {2}{R}" lets a card do. */
export function wayOf(line: string, costOf: (s: string) => Cost | undefined): Way | undefined {
  const l = line.trim().replace(/\.$/, ''); let m; const plain = (s: string) => { const c = costOf(s); return c && !c.x && !c.tap ? c : undefined; };
  if ((m = /^([A-Z][a-z]+(?:[ -][a-z]+)?) ((?:\{[^}]+\})+)$/.exec(l)) && NAME[m[1]]) { const cost = plain(m[2]); return cost && { k: NAME[m[1]], cost, ...(m[1][0] === 'C' ? { boss: true } : {}), ...(m[1] === 'Megamorph' ? { mega: true } : {}), ...(m[1] === 'Disguise' ? { cloaked: true } : {}) }; }
  if ((m = /^([A-Z][a-z]+(?:[ -][a-z]+)?)—(.+)$/.exec(l)) && NAME[m[1]] && !/ card from your hand$/.test(l)) { const cost = plain(m[2]); return cost && { k: NAME[m[1]], cost }; }
  if ((m = /^Evoke—Exile an? (white|blue|black|red|green) card from your hand$/.exec(l))) return { k: 'evoke', pitch: 1 << COLOR.indexOf(m[1]), cost: { needs: [], mana: 0 } };
  if ((m = /^Escape—((?:\{[^}]+\})+), Exile (\w+) other cards from your graveyard$/.exec(l)) && N.includes(m[2])) { const cost = plain(m[1]); return cost && { k: 'escape', cost, n: N.indexOf(m[2]) }; }
  if ((m = /^Prototype ((?:\{[^}]+\})+) — (\d+)\/(\d+)$/.exec(l))) { const cost = plain(m[1]); return cost && { k: 'prototype', cost, p: +m[2], t: +m[3] }; }
  if ((m = /^Impending (\d)—((?:\{[^}]+\})+)$/.exec(l))) { const cost = plain(m[2]); return cost && { k: 'impending', cost, n: +m[1] }; }
  if (l === 'Jump-start') return { k: 'jump' }; if (l === 'Retrace') return { k: 'retrace' }; if (l === 'Rebound') return { k: 'rebound' };
  return;
}
/** "Each creature card in your hand has ninjutsu {2}{U}{B}." */
export function lentOf(line: string, costOf: (s: string) => Cost | undefined, filterOf: (s: string) => Filter | undefined): Lent[] | undefined {
  const l = line.trim().replace(/\.$/, ''); let m;
  const f = (s: string) => filterOf(s.replace(/^[A-Z]/, (c) => (/^(?:Artifact|Creature|Enchantment|Nonland|Instant|Permanent)\b/.test(s) ? c.toLowerCase() : c)).replace(/\bnonland cards?\b/, 'card').replace(/ card$/, ' card'));
  if ((m = /^(?:Each )?(.+?)(?: you cast)? (?:from your hand |in your (?:hand|graveyard) |you own that isn't on the battlefield )?(?:has|have|gain) (ninjutsu|miracle|blitz|madness|warp|mayhem|foretell|freerunning|prowl|evoke) ((?:\{[^}]+\})+)(?: as you cast them)?$/.exec(l))) {
    const cost = costOf(m[3]); if (!cost || cost.x) return; const way: Way = { k: m[2] as Way['k'], cost }, all = m[1].split(' and ').length === 2 && /cards and /.test(m[1]) ? m[1].split(' and ') : [m[1]], out = all.map((x) => f(x.replace(/ without foretell$/, ''))); return out.every(Boolean) ? out.map((filter) => ({ filter: filter!, way })) : undefined;
  }
  if ((m = /^(?:Each )?(.+?)(?: you cast)?(?: with (mana value \d or greater))?(?: in your (?:hand|graveyard)| you own that isn't on the battlefield)?(?: without foretell)? has (miracle|blitz|madness|mayhem|foretell)\. (?:Its|The) \w+ cost is equal to its mana cost(?: reduced by \{(\d)\})?$/.exec(l))) {
    const filter = f(m[1].replace(/ without foretell$/, '')); return filter && [{ filter: { ...filter, ...(m[2] ? { minMv: +/\d/.exec(m[2])![0] } : {}) }, way: { k: m[3] as Way['k'], ...(m[4] ? { less: +m[4] } : {}) } }];
  }
  if ((m = /^Each (.+? card) in your graveyard has escape\. The escape cost is equal to the card's mana cost plus exile (\w+) other cards from your graveyard$/.exec(l)) && N.includes(m[2])) { const filter = f(m[1]); return filter && [{ filter, way: { k: 'escape', n: N.indexOf(m[2]) } }]; }
  return;
}
