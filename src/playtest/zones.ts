import { oracle, consult, maniac, altar, crawler } from './finishes.ts';
import { shuffle, type Piece } from './decks.ts';

export type Zones = {
  library: Piece[]; hand: Piece[]; graveyard: Piece[]; exile: Piece[]; command: Piece[];
  rnd: () => number;
};

export function mill(p: Zones, amount: number) {
  const cards = p.library.splice(0,amount);
  p.graveyard.push(...cards);
  return cards.length;
}

// Pilots always opt to move their commander back to the command zone.
export function leave(p: Zones, c: Piece, to: 'graveyard'|'hand'|'exile'|'library' = 'graveyard') {
  if (c.cmd) p.command.push(c);
  else p[to].push(c);
}

export const recovery = new Set(['revive','victimize','returnBody','regrow','returnSpell']);
const rating = (c: Piece) => c.kind === 'body' ? c.p + c.t + c.cost : c.kind === 'land' ? 0 : c.cost + 2;

// Select targets before the spell is put on the stack. Cards remain in the graveyard until resolution.
export function graveTargets(p: Zones, c: Piece, life: number): Piece[] {
  if (!recovery.has(c.kind)) return [];
  const candidates = p.graveyard.filter(x => {
    if (c.kind === 'regrow') return true;
    if (c.kind === 'returnSpell') return x.spell;
    if (c.name === 'Reanimate' && life <= x.cost) return false;
    return x.kind === 'body';
  });
  return candidates.sort((a,b) => rating(b)-rating(a)).slice(0,c.kind === 'victimize' ? 2 : 1);
}

export const tutors = new Set(['tutor','topTutor','bury']);
// Inspect library contents only when resolving a legal search. Order cannot influence the choice.
export function searchLibrary(p: Zones, spell: Piece, lands: number) {
  const bury = spell.kind === 'bury';
  const eligible = p.library.filter(c => {
    if (bury || spell.name === 'Worldly Tutor') return c.kind === 'body';
    if (spell.name === 'Mystical Tutor') return c.spell;
    if (spell.name === 'Enlightened Tutor') return c.craft;
    return true;
  });
  function score(c: Piece) {
    if (bury) return rating(c);
    if (c.name===consult && p.hand.some(x=>x.name===oracle || x.name===maniac)) return 130;
    if (c.name===oracle && p.hand.some(x=>x.name===consult)) return 130;
    if (c.name===altar && p.hand.concat(p.graveyard).some(x=>x.name===crawler)) return 120;
    if (c.name===crawler && p.hand.some(x=>x.name===altar)) return 120;
    if (lands < 4 && c.kind === 'land') return 100;
    if (c.kind === 'revive' && p.graveyard.some(x => x.kind === 'body')) return 50;
    return rating(c) - Math.max(0,c.cost-lands-1)*4 - (tutors.has(c.kind) ? 30 : 0);
  }
  const chosen = eligible.sort((a,b) => score(b)-score(a) || a.name.localeCompare(b.name,'en'))
    .slice(0,spell.name === 'Buried Alive' ? 3 : 1);
  for (const card of chosen) p.library.splice(p.library.indexOf(card),1);
  p.library = shuffle(p.library,p.rnd);
  if (bury) p.graveyard.push(...chosen);
  else if (spell.kind === 'topTutor') p.library.unshift(...chosen);
  else p.hand.push(...chosen);
  return chosen.map(c => c.name);
}
