// Known combos from Commander Spellbook, looked up against a deck.
import type { Card, CardDB } from './cards.ts';

export interface Combo {
  id: string;
  cards: Card[];
  /** What it achieves, such as "Infinite damage". */
  makes: string[];
  /** Anything else it needs, such as "Sacrifice outlet". */
  needs: string[];
  mana: number;
  /** How many decks are known to play it. */
  popularity: number;
}
export interface RawCombos { updated: string; oids: string; results: string[]; templates: string[]; id: string[]; pop: number[]; cards: number[][]; makes: number[][]; needs: number[][]; mana: number[]; lead: number[] }

/** Ends the game, or stops everyone else from playing it. */
const WINS = /win the game|lose the game|loses? the game|infinite (damage|life ?loss|lifeloss|mill|combat|turns|poison|.*\bdamage)|lock|near-infinite/i;
const LOOPS = /infinite|win the game|loses? the game|lock\b|\blocks?\b/i;
export const wins = (c: Combo) => c.makes.some((m) => WINS.test(m));
/** Two cards that loop, lock or win by themselves, which is what the bracket rules mean by a two-card combo. */
export const twoCard = (c: Combo) => c.cards.length === 2 && !c.needs.length && c.makes.some((m) => LOOPS.test(m));

export class ComboDB {
  readonly updated: string;
  private cards: (Card | undefined)[];
  private byCard = new Map<string, number[]>();
  private r: RawCombos;
  constructor(r: RawCombos, db: CardDB) {
    this.r = r;
    this.updated = r.updated;
    const hex = (i: number) => { const s = r.oids.substr(i * 32, 32); return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`; };
    this.cards = Array.from({ length: r.oids.length / 32 }, (_, i) => db.card(hex(i)));
    r.cards.forEach((l, i) => { for (const c of l) { const oid = this.cards[c]?.oid; if (!oid) continue; const at = this.byCard.get(oid); if (at) at.push(i); else this.byCard.set(oid, [i]); } });
  }
  get count() { return this.r.id.length; }
  private combo(i: number): Combo {
    const { r } = this;
    return { id: r.id[i], cards: r.cards[i].map((c) => this.cards[c]!), makes: r.makes[i].map((x) => r.results[x]), needs: r.needs[i].map((x) => r.templates[x]), mana: r.mana[i], popularity: r.pop[i] };
  }
  /** @param lead oracle ids of the deck's commanders, since some combos only work from the command zone */
  find(oids: Set<string>, lead: Set<string> = new Set()): { complete: Combo[]; /** Short of exactly one card. */ almost: { combo: Combo; missing: Card }[] } {
    const complete: Combo[] = [], almost: { combo: Combo; missing: Card }[] = [], seen = new Set<number>();
    for (const oid of oids) for (const i of this.byCard.get(oid) ?? []) {
      if (seen.has(i)) continue;
      seen.add(i);
      const l = this.r.cards[i].map((c) => this.cards[c]);
      if (l.some((c) => !c)) continue;
      const boss = this.r.lead[i];
      if (boss >= 0 && !lead.has(l[boss]!.oid)) continue;
      const out = l.filter((c) => !oids.has(c!.oid));
      if (!out.length) complete.push(this.combo(i));
      else if (out.length === 1 && l.length > 1) almost.push({ combo: this.combo(i), missing: out[0]! });
    }
    const by = (a: Combo, b: Combo) => a.cards.length + a.needs.length - b.cards.length - b.needs.length || +wins(b) - +wins(a) || b.popularity - a.popularity;
    return { complete: complete.sort(by), almost: almost.sort((a, b) => by(a.combo, b.combo)) };
  }
}
