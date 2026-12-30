// What a playgroup's games add up to. Everything here is worked out from the games themselves, so correcting one corrects the numbers.
export const ENDINGS = { combat: 'Combat damage', commander: 'Commander damage', combo: 'Combo', drain: 'Drain or burn', poison: 'Poison', mill: 'Ran out of cards', concede: 'Everyone else conceded', other: 'Something else' } as const;
export type Ending = keyof typeof ENDINGS;
/** One place at the table, in turn order. A player has an account, a guest only has a name, and an empty seat is someone whose account is gone. */
export interface Seat { seat: number; player?: string; guest?: string; deck?: string; /** The commanders, as card ids. */ cards: string[]; won: boolean; /** The seat that knocked this one out. */ outBy?: number }
export interface Game { id: string; played: string; format: string; minutes?: number; turns?: number; ending?: Ending; note?: string; by?: string; /** This person may change it. */ mine: boolean; seats: Seat[] }

export const seatName = (s: Pick<Seat, 'player' | 'guest'>) => s.player ?? s.guest ?? 'Someone who left';
/** The same for one person in every game. Guests with the same name are taken to be one person. */
export const whoIs = (s: Pick<Seat, 'player' | 'guest'>): string | undefined => (s.player ? `p:${s.player.toLowerCase()}` : s.guest ? `g:${s.guest.trim().toLowerCase()}` : undefined);
export const isDraw = (g: Game) => !g.seats.some((s) => s.won);

export interface Tally { games: number; wins: number; draws: number }
const tally = (): Tally => ({ games: 0, wins: 0, draws: 0 });
const count = (t: Tally, s: Seat, draw: boolean) => { t.games++; if (s.won) t.wins++; else if (draw) t.draws++; };
export const losses = (t: Tally) => t.games - t.wins - t.draws;
export const rate = (t: Tally) => (t.games ? Math.round((t.wins / t.games) * 100) : 0);
/** Won, lost and drawn, in words. */
export const record = (t: Tally) => [`${t.wins} won`, `${losses(t)} lost`, t.draws > 0 && `${t.draws} drawn`].filter(Boolean).join(', ');

export interface DeckTally extends Tally { key: string; deck?: string; cards: string[]; who: string; name: string; last: string }
export interface Rival extends Tally { who: string; name: string; /** Games this rival won with both at the table. */ theirs: number; /** Times they knocked this player out. */ outs: number }
export interface Player extends Tally {
  who: string; name: string; guest: boolean; rating: number;
  /** Wins in a row up to the latest game, and the longest run there has been. */
  streak: number; best: number;
  decks: DeckTally[]; rivals: Rival[]; knocked: number; last: string;
}
export interface Pod {
  games: number; players: Player[]; decks: DeckTally[]; commanders: (Tally & { card: string; players: string[] })[];
  /** By turn order, with how many games had somebody in that seat. */ seats: Tally[];
  endings: { ending: Ending; n: number }[]; minutes?: number; turns?: number; longest?: Game; draws: number;
}

export const START = 1000, SWING = 32;
const chance = (a: number, b: number) => 1 / (1 + 10 ** ((b - a) / 400));
const mean = (l: number[]) => (l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : undefined);
/** Oldest first. `games` arrives newest first, and games of one day keep the order they were reported in. */
const inOrder = (games: Game[]) => games.map((g, i) => ({ g, i })).sort((a, b) => (a.g.played < b.g.played ? -1 : a.g.played > b.g.played ? 1 : b.i - a.i)).map((x) => x.g);
const byWins = (a: Tally, b: Tally) => b.wins - a.wins || rate(b) - rate(a) || b.games - a.games;

export function addUp(games: Game[]): Pod {
  const players = new Map<string, Player & { d: Map<string, DeckTally>; r: Map<string, Rival> }>(), commanders = new Map<string, Tally & { card: string; players: Set<string> }>(), seats: Tally[] = [], endings = new Map<Ending, number>();
  let draws = 0, longest: Game | undefined;
  for (const g of inOrder(games)) {
    const draw = isDraw(g), here: { s: Seat; p: Player & { d: Map<string, DeckTally>; r: Map<string, Rival> } }[] = [];
    if (draw) draws++;
    if (g.ending) endings.set(g.ending, (endings.get(g.ending) ?? 0) + 1);
    if (g.minutes && g.minutes > (longest?.minutes ?? 0)) longest = g;
    g.seats.forEach((s, i) => {
      count((seats[i] ??= tally()), s, draw);
      for (const card of new Set(s.cards)) { const c = commanders.get(card) ?? { ...tally(), card, players: new Set<string>() }; count(c, s, draw); c.players.add(seatName(s)); commanders.set(card, c); }
      const who = whoIs(s);
      if (!who) return;
      const p = players.get(who) ?? { ...tally(), who, name: seatName(s), guest: !s.player, rating: START, streak: 0, best: 0, decks: [], rivals: [], knocked: 0, last: g.played, d: new Map(), r: new Map() };
      players.set(who, p); here.push({ s, p });
      count(p, s, draw); p.name = seatName(s); p.last = g.played;
      p.streak = s.won ? p.streak + 1 : 0; p.best = Math.max(p.best, p.streak);
      if (s.deck || s.cards.length) {
        const key = `${who}|${(s.deck ?? '').trim().toLowerCase()}|${s.deck ? '' : [...s.cards].sort()}`, d = p.d.get(key) ?? { ...tally(), key, who, name: p.name, deck: s.deck, cards: s.cards, last: g.played };
        count(d, s, draw); d.last = g.played; if (s.cards.length) d.cards = s.cards; p.d.set(key, d);
      }
    });
    // Each winner takes points from each loser, more from someone rated higher. A draw evens people out. Losing to the same winner says nothing about two losers.
    const change = new Map<string, number>(), k = SWING / Math.max(1, here.length - 1);
    for (const a of here) for (const b of here) {
      if (a === b) continue;
      const r = a.p.r.get(b.p.who) ?? { ...tally(), who: b.p.who, name: b.p.name, theirs: 0, outs: 0 };
      count(r, a.s, draw); if (b.s.won) r.theirs++; if (a.s.outBy && g.seats[a.s.outBy - 1] === b.s) { r.outs++; b.p.knocked++; } r.name = b.p.name; a.p.r.set(b.p.who, r);
      if (a.s.won === b.s.won && !draw) continue;
      change.set(a.p.who, (change.get(a.p.who) ?? 0) + k * ((draw ? .5 : a.s.won ? 1 : 0) - chance(a.p.rating, b.p.rating)));
    }
    for (const { p } of here) p.rating += change.get(p.who) ?? 0;
  }
  const list = [...players.values()].map(({ d, r, ...p }) => ({ ...p, rating: Math.round(p.rating), decks: [...d.values()].sort(byWins), rivals: [...r.values()].sort((a, b) => b.games - a.games || a.name.localeCompare(b.name)) })).sort((a, b) => b.rating - a.rating || byWins(a, b) || a.name.localeCompare(b.name));
  return {
    games: games.length, draws, longest, seats, players: list, decks: list.flatMap((p) => p.decks).sort(byWins),
    commanders: [...commanders.values()].map((c) => ({ ...c, players: [...c.players] })).sort((a, b) => b.games - a.games || byWins(a, b)),
    endings: [...endings].map(([ending, n]) => ({ ending, n })).sort((a, b) => b.n - a.n), minutes: mean(games.flatMap((g) => g.minutes ?? [])), turns: mean(games.flatMap((g) => g.turns ?? [])),
  };
}
export interface Narrow { format: string; size: string; since: string }
export const ALL: Narrow = { format: '', size: '', since: '' };
/** @param today a date as it's written in a game, such as 2026-12-29 */
export function narrowed(games: Game[], by: Narrow, today: string): Game[] {
  const from = by.since === 'year' ? `${today.slice(0, 4)}-01-01` : by.since ? new Date(Date.parse(today) - Number(by.since) * 86_400_000).toISOString().slice(0, 10) : '';
  return games.filter((g) => (!by.format || g.format === by.format) && (!by.size || g.seats.length === Number(by.size)) && g.played >= from);
}
/** Who gives this player the most trouble: at least two wins over them, and more than they've had back. */
export function nemesis(p: Player): Rival | undefined {
  return [...p.rivals].filter((r) => r.theirs >= 2 && r.theirs > r.wins).sort((a, b) => b.theirs - a.theirs || b.outs - a.outs)[0];
}
/** What someone has brought before, most recent first. */
export function broughtBefore(games: Game[], who: string | undefined): { deck?: string; cards: string[] }[] {
  const seen = new Set<string>(), out: { deck?: string; cards: string[] }[] = [];
  for (const g of games) for (const s of g.seats) {
    const key = `${(s.deck ?? '').toLowerCase()}|${s.deck ? '' : s.cards}`;
    if (!who || whoIs(s) !== who || key === '|' || seen.has(key)) continue;
    seen.add(key); out.push({ deck: s.deck, cards: s.cards });
  }
  return out;
}

// The life counter -------------------------------------------------------------------------------------------

export interface Place { player?: string; guest?: string; deck?: string; cards: string[]; life: number; poison: number; /** Commander damage taken, by seat and which of that seat's commanders. */ hurt: Record<string, number>; gone?: boolean; outBy?: number }
export interface Table { /** Empty for a game that isn't for a playgroup, or not yet. */ group: string; format: string; start: number; began: number; round: number; active: number; places: Place[] }
export const lifeFor = (format: string) => ({ commander: 40, predh: 40, oathbreaker: 20, paupercommander: 30, standardbrawl: 25, duel: 20 } as Record<string, number>)[format] ?? 20;
/** Why someone is out of the game, or nothing if they're still in it. */
export function outWhy(p: Place): 'life' | 'poison' | 'commander' | 'conceded' | undefined {
  return p.gone ? 'conceded' : Object.values(p.hurt).some((n) => n >= 21) ? 'commander' : p.poison >= 10 ? 'poison' : p.life <= 0 ? 'life' : undefined;
}
/** Commander damage is damage, so life goes down with it, and comes back if it's corrected. */
export function strike(p: Place, from: string, n: number): Place {
  const was = p.hurt[from] ?? 0, now = Math.max(0, n);
  return { ...p, life: p.life - (now - was), hurt: { ...p.hurt, [from]: now } };
}
/** The next player still in the game. A new round starts when the turn passes the first seat. */
export function passTurn(t: Table): Table {
  const n = t.places.length;
  for (let k = 1; k <= n; k++) { const i = (t.active + k) % n; if (!outWhy(t.places[i])) return { ...t, active: i, round: t.active + k >= n ? t.round + 1 : t.round }; }
  return t;
}
/** What the table says about how the game went, for the report. */
export function outcome(t: Table, now: number): { seats: Seat[]; minutes: number; turns: number; ending?: Ending } {
  const left = t.places.filter((p) => !outWhy(p)), why = new Set(t.places.map(outWhy).filter(Boolean)), sole = left.length === 1 ? left[0] : undefined;
  const from = (p: Place) => { const k = Object.entries(p.hurt).find(([, n]) => n >= 21)?.[0]; return k ? Number(k.split('.')[0]) + 1 : p.outBy; };
  return {
    seats: t.places.map((p, i) => ({ seat: i + 1, player: p.player, guest: p.guest, deck: p.deck, cards: p.cards, won: p === sole, ...(outWhy(p) && from(p) ? { outBy: from(p) } : {}) })),
    minutes: Math.min(1440, Math.max(1, Math.round((now - t.began) / 60_000))), turns: Math.min(200, t.round),
    ending: sole && why.size === 1 ? ({ commander: 'commander', poison: 'poison', conceded: 'concede', life: undefined } as const)[[...why][0]!] : undefined,
  };
}

export interface Spot { col: number; row: number; across: number; down: number; /** How far the seat is turned to face its player. */ turn: 0 | 90 | -90 | 180 }
/** Where each seat goes when the device lies in the middle of the table, going round it clockwise from the bottom. */
export function seating(n: number, sideways: boolean): { spots: Spot[]; cols: number; rows: number } {
  if (sideways) {
    const near = Math.ceil(n / 2), far = n - near;
    return { cols: near * far, rows: 2, spots: Array.from({ length: n }, (_, i) => (i < near ? { col: (near - 1 - i) * far + 1, row: 2, across: far, down: 1, turn: 0 } : { col: (i - near) * near + 1, row: 1, across: near, down: 1, turn: 180 })) };
  }
  if (n === 2) return { cols: 1, rows: 2, spots: [{ col: 1, row: 2, across: 1, down: 1, turn: 0 }, { col: 1, row: 1, across: 1, down: 1, turn: 180 }] };
  const odd = n % 2, h = (n - odd) / 2;
  return { cols: 2, rows: h + odd, spots: Array.from({ length: n }, (_, i): Spot => { const k = i - odd; return k < 0 ? { col: 1, row: h + 1, across: 2, down: 1, turn: 0 } : k < h ? { col: 1, row: h - k, across: 1, down: 1, turn: 90 } : { col: 2, row: k - h + 1, across: 1, down: 1, turn: -90 }; }) };
}
