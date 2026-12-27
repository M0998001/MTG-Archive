// Other ways to play a card: for less, from the graveyard, face down, in the middle of combat, or a turn later.
import type { Cost, Filter } from './reader.ts';

export type Way = {
  k: 'dash' | 'blitz' | 'evoke' | 'warp' | 'spectacle' | 'surge' | 'prowl' | 'freerunning' | 'madness' | 'foretell' | 'plot' | 'miracle' | 'escape' | 'jump' | 'retrace' | 'harmonize' | 'mayhem' | 'ninjutsu' | 'sneak' | 'prototype' | 'impending' | 'rebound' | 'morph' | 'web' | 'mutate' | 'emerge';
  /** What it costs. Without one, what the card itself does. */ cost?: Cost;
  /** Only after discarding a card. */ tossed?: boolean;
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
const NAME: Record<string, Way['k']> = { 'Dash': 'dash', 'Blitz': 'blitz', 'Evoke': 'evoke', 'Warp': 'warp', 'Spectacle': 'spectacle', 'Surge': 'surge', 'Prowl': 'prowl', 'Freerunning': 'freerunning', 'Madness': 'madness', 'Foretell': 'foretell', 'Plot': 'plot', 'Miracle': 'miracle', 'Harmonize': 'harmonize', 'Mutate': 'mutate', 'Emerge': 'emerge', 'Mayhem': 'mayhem', 'Ninjutsu': 'ninjutsu', 'Commander ninjutsu': 'ninjutsu', 'Sneak': 'sneak', 'Morph': 'morph', 'Megamorph': 'morph', 'Disguise': 'morph', 'Web-slinging': 'web' };

/** What a line like "Dash {2}{R}" lets a card do. */
export function wayOf(line: string, costOf: (s: string) => Cost | undefined): Way | undefined {
  const l = line.trim().replace(/\.$/, ''); let m; const plain = (s: string) => { const c = costOf(s); return c && !c.x && !c.tap ? c : undefined; };
  if (l === 'Foretell {X}{X}{W}') return { k: 'foretell', cost: { needs: [1], mana: 1 } }; if (l === 'Madness {X}{R}') return { k: 'madness', cost: { needs: [8], mana: 1 } }; if (l === 'Madness {X}{B}{B}') return { k: 'madness', cost: { needs: [4, 4], mana: 2 } };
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

/** The rest of a card: its Adventure, its other half or face, or the same words read another way for another cost. */
export type Alt<P> = { k: 'tale' | 'half' | 'back' | 'later' | 'overload' | 'cleave' | 'awaken' | 'bestow' | 'gift'; cost: Cost; piece: P };
/** What the text says when the card is played for its overload, cleave, awaken or bestow cost. */
const GIFT: Record<string, string> = { 'a card': 'target opponent draws a card', 'a tapped Fish': 'target opponent creates a tapped 1/1 blue Fish creature token', 'a Food': 'target opponent creates a Food token', 'a Treasure': 'target opponent creates a Treasure token', 'an Octopus': 'target opponent creates an 8/8 blue Octopus creature token' };
export function rewritten(text: string, usual = '', permanent = false): { k: 'overload' | 'cleave' | 'awaken' | 'bestow' | 'gift'; mana: string; text: string; type?: string } | undefined {
  const s = text.replace(/ \([^)]*\)/g, '').replace(/^\([^)]*\)\n?/gm, ''), rest = (re: RegExp) => s.split('\n').filter((l) => !re.test(l)).join('\n'); let m;
  if ((m = /^Overload ((?:\{[^}]+\})+)$/m.exec(s))) return { k: 'overload', mana: m[1], text: rest(/^Overload /).replace(/\b[Uu]p to one target\b/g, 'each').replace(/^Target\b/gm, 'Each').replace(/\btarget\b/g, 'each') };
  if ((m = /^Cleave ((?:\{[^}]+\})+)$/m.exec(s))) return { k: 'cleave', mana: m[1], text: rest(/^Cleave /).replace(/ ?\[[^\]]*\]/g, '') };
  if ((m = /^Awaken (\d+)—((?:\{[^}]+\})+)$/m.exec(s))) return { k: 'awaken', mana: m[2], text: `${rest(/^Awaken /)}\nEarthbend ${m[1]}.` };
  if ((m = /^Gift (.+)$/m.exec(s)) && GIFT[m[1]]) { const t = GIFT[m[1]];
    const said = rest(/^Gift /).replace(/[^.\n]+\. If the gift was promised, instead /g, '\u0001').replace(/(?:Then )?[Ii]f the gift was promised, /g, '\u0001').replace(/ ?If the gift wasn't promised, [^\n.]+\./g, '').replace(/ if the gift was promised, \u0001/g, ' ').replace(/(, )\u0001/g, '$1').replace(/\u0001(\w)/g, (_m, x: string) => x.toUpperCase());
    return { k: 'gift', mana: usual, text: permanent ? `${said}\nWhen this creature enters, ${t}.` : `${said}\n${t[0].toUpperCase()}${t.slice(1)}.` }; }
  if ((m = /^Bestow ((?:\{[^}]+\})+)$/m.exec(s))) return { k: 'bestow', mana: m[1], type: 'Enchantment — Aura', text: `Enchant creature\n${s.split('\n').flatMap((l) => { const both = /^This creature and enchanted creature each get (.+)$/.exec(l); return both ? both[1].split(/ and (?=\+\d)/).map((b) => `Enchanted creature gets ${b.replace(/\.$/, '')}.`) : [l]; }).filter((l) => /^Enchanted creature |^You control enchanted creature/.test(l) || (/^(?:Whenever|At the beginning|Landfall|Constellation)/.test(l) && !/\bthis creature\b/.test(l))).join('\n')}` };
  return;
}
