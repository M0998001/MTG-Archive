// The card database: decoding the downloaded tables and looking things up in them.

export const CARD = { reserved: 1, gameChanger: 2, extra: 4, funny: 8, uncommon: 16 } as const;
export const PRINT = {
  promo: 1, fullArt: 2, borderless: 4, showcase: 8, extended: 16, oversized: 32,
  hasBack: 64, oldFrame: 128, textless: 256, notTournament: 512, noImage: 1024, whiteBorder: 2048,
} as const;
export const FINISH_BIT = { nonfoil: 1, foil: 2, etched: 4 } as const;
export type Finish = keyof typeof FINISH_BIT;
export const FINISHES: Finish[] = ['nonfoil', 'foil', 'etched'];

export const COLORS = ['W', 'U', 'B', 'R', 'G'] as const;
export type Color = (typeof COLORS)[number];
export const COLOR_BIT: Record<string, number> = { W: 1, U: 2, B: 4, R: 8, G: 16, C: 32 };
export const COLOR_NAME: Record<string, string> = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green', C: 'Colorless' };
export const RARITIES = ['common', 'uncommon', 'rare', 'mythic', 'special', 'bonus'] as const;
export type Rarity = (typeof RARITIES)[number];
const RARITY_CODE: Record<string, number> = { c: 0, u: 1, r: 2, m: 3, s: 4, b: 5 };

export interface Face {
  name: string; type: string; mana: string; text: string;
  power?: string; toughness?: string; loyalty?: string; defense?: string; colors: number;
}
export type LegalState = 'legal' | 'not_legal' | 'banned' | 'restricted';

export interface Card {
  index: number;
  oid: string;
  name: string;
  layout: string;
  type: string;
  mana: string;
  mv: number;
  colors: number;
  identity: number;
  text: string;
  power?: string; toughness?: string; loyalty?: string; defense?: string;
  keywords: string[];
  /** App tags such as "role:ramp", as indexes into CardDB.tags. */
  tags: number[];
  legal: string;
  /** EDHREC rank: lower is more widely played. */
  rank?: number;
  produces: number;
  flags: number;
  faces?: Face[];
  defaultPrint: number;
  /** Printing indexes, newest first. */
  prints: number[];
}

export interface SetInfo { code: string; name: string; type: string; released: string; size: number; icon: string; parent?: string }

export interface Printing {
  index: number;
  id: string;
  card: Card;
  set: SetInfo;
  number: string;
  rarity: Rarity;
  finishes: number;
  flags: number;
  artist: string;
  lang: string;
  released: string;
  /** Printings that share this number use the same artwork. */
  art: number;
  flavorName?: string;
}

const NO_TAGS: number[] = [];
const hex = (s: string) => `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;

export function plain(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").replace(/Æ/g, 'Ae').replace(/æ/g, 'ae').toLowerCase();
}

export class CardDB {
  cards: Card[] = [];
  sets: SetInfo[] = [];
  formats: string[];
  keywords: string[];
  tags: string[];
  printCount: number;
  private p: any;
  private byOid = new Map<string, Card>();
  private idMap?: Map<string, number>;
  private nameMap?: Map<string, Card>;
  private setMap?: Map<string, SetInfo>;
  private cnMap?: Map<string, number>;
  private cache: (Printing | undefined)[];

  constructor(cardsRaw: any, printsRaw: any) {
    this.formats = cardsRaw.formats;
    this.keywords = cardsRaw.keywords;
    this.tags = cardsRaw.tags ?? [];
    this.p = printsRaw;
    const none = 'n'.repeat(this.formats.length);
    this.cards = cardsRaw.cards.map((r: any, index: number): Card => {
      const faces: Face[] | undefined = r.f?.map((f: any) => ({
        name: f.n, type: f.t, mana: f.m ?? '', text: f.o ?? '', power: f.p, toughness: f.q,
        loyalty: f.y, defense: f.e, colors: f.c ?? r.c,
      }));
      const front = faces?.[0];
      const split = r.l === 'split' || r.l === 'aftermath' || r.l === 'adventure' || r.l === 'flip';
      return {
        index, oid: r.i, name: r.n, layout: r.l ?? 'normal', type: r.t,
        mana: r.m ?? (split && r.l !== 'flip' ? faces!.map((f) => f.mana).filter(Boolean).join(' // ') : front?.mana ?? ''),
        mv: r.v, colors: r.c, identity: r.d,
        text: r.o ?? faces?.map((f) => f.text).filter(Boolean).join('\n//\n') ?? '',
        power: r.p ?? front?.power, toughness: r.q ?? front?.toughness,
        loyalty: r.y ?? front?.loyalty ?? faces?.[1]?.loyalty, defense: r.e ?? front?.defense,
        keywords: (r.k ?? []).map((k: number) => this.keywords[k]),
        tags: r.T ?? NO_TAGS, legal: r.g ?? none, rank: r.r, produces: r.w ?? 0, flags: r.x ?? 0,
        faces, defaultPrint: r.D, prints: [],
      };
    });
    for (const c of this.cards) this.byOid.set(c.oid, c);
    const o: number[] = printsRaw.o;
    for (let i = 0; i < o.length; i++) this.cards[o[i]].prints.push(i);
    this.sets = printsRaw.sets.map((s: any): SetInfo => ({
      code: s.c, name: s.n, type: s.y, released: s.d, size: s.z, icon: s.i ?? s.c, parent: s.p,
    }));
    this.printCount = o.length;
    this.cache = new Array(o.length);
  }

  printing(i: number): Printing {
    const hit = this.cache[i];
    if (hit) return hit;
    const p = this.p;
    const set = this.sets[p.s[i]];
    return (this.cache[i] = {
      index: i, id: hex(p.id.substr(i * 32, 32)), card: this.cards[p.o[i]], set, number: p.n[i],
      rarity: RARITIES[RARITY_CODE[p.r[i]] ?? 0], finishes: p.f[i], flags: p.x[i], artist: p.artists[p.a[i]],
      lang: p.langs[p.l[i]], released: p.d[i] ?? set.released, art: p.g[i], flavorName: p.v[i],
    });
  }

  setCodeOf(i: number): string { return this.sets[this.p.s[i]].code; }

  card(oid: string): Card | undefined { return this.byOid.get(oid); }

  printById(id: string): Printing | undefined {
    if (!this.idMap) {
      this.idMap = new Map();
      for (let i = 0; i < this.printCount; i++) this.idMap.set(this.p.id.substr(i * 32, 32), i);
    }
    const i = this.idMap.get(id.replaceAll('-', '').toLowerCase());
    return i === undefined ? undefined : this.printing(i);
  }

  defaultPrinting(c: Card): Printing { return this.printing(c.defaultPrint); }

  set(code: string): SetInfo | undefined {
    if (!this.setMap) this.setMap = new Map(this.sets.map((s) => [s.code, s]));
    return this.setMap.get(code.toLowerCase());
  }

  printBySetNumber(set: string, number: string): Printing | undefined {
    if (!this.cnMap) {
      this.cnMap = new Map();
      for (let i = 0; i < this.printCount; i++) {
        this.cnMap.set(`${this.sets[this.p.s[i]].code}/${String(this.p.n[i]).toLowerCase()}`, i);
      }
    }
    const key = `${set.toLowerCase()}/${number.toLowerCase()}`;
    const i = this.cnMap.get(key) ?? this.cnMap.get(key.replace(/\/0+(?=\d)/, '/'));
    return i === undefined ? undefined : this.printing(i);
  }

  /** Exact name lookup. Accepts a full double-faced name, its front face, or a flavor name. */
  byName(name: string): Card | undefined {
    if (!this.nameMap) {
      const m = (this.nameMap = new Map());
      const put = (k: string, c: Card) => {
        const key = plain(k).trim();
        const old = m.get(key);
        // Real cards win over tokens, art cards and joke cards of the same name, whichever comes first.
        if (!old || (old.flags & (CARD.extra | CARD.funny)) > (c.flags & (CARD.extra | CARD.funny))) m.set(key, c);
      };
      for (const c of this.cards) put(c.name, c);
      for (const c of this.cards) if (c.faces) put(c.faces[0].name, c);
      for (const i of Object.keys(this.p.v)) {
        const k = plain(this.p.v[i]);
        if (!m.has(k)) m.set(k, this.cards[this.p.o[+i]]);
      }
    }
    // A few names have a slash of their own, such as Summon: Choco/Mog.
    const own = plain(name).trim(), key = own.replace(/\s*\/{1,2}\s*/g, ' // ');
    return this.nameMap.get(own) ?? this.nameMap.get(key) ?? this.nameMap.get(key.split(' // ')[0]);
  }

  /** Alternate names printed on some versions of a card. */
  flavorNames(): [string, Card][] {
    return Object.keys(this.p.v).map((i) => [this.p.v[i], this.cards[this.p.o[+i]]]);
  }

  legality(c: Card, format: string): LegalState {
    const i = this.formats.indexOf(format);
    return ({ l: 'legal', b: 'banned', r: 'restricted' } as const)[c.legal[i] as 'l' | 'b' | 'r'] ?? 'not_legal';
  }
}

export function imageUrl(p: Printing, size: 'small' | 'normal' | 'large' | 'art_crop' = 'normal', face: 'front' | 'back' = 'front'): string {
  return `https://cards.scryfall.io/${size}/${face}/${p.id[0]}/${p.id[1]}/${p.id}.jpg`;
}
export const hasBack = (p: Printing) => !!(p.flags & PRINT.hasBack);
export const isExtra = (c: Card) => !!(c.flags & CARD.extra);

export function colorsOf(mask: number): Color[] { return COLORS.filter((c) => mask & COLOR_BIT[c]); }
export function frontType(c: Card): string { return c.type.split(' // ')[0]; }

export const TYPES = ['Creature', 'Planeswalker', 'Battle', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Land'] as const;
export type MainType = (typeof TYPES)[number] | 'Other';
/** The one heading a card is filed under. An artifact creature is a creature; a land is always a land. */
export function mainType(c: Card): MainType {
  const t = frontType(c);
  if (/\bLand\b/.test(t)) return 'Land';
  for (const k of TYPES) if (t.includes(k)) return k;
  return 'Other';
}
/** A spell with a land on its other side that can be played instead, such as Malakir Rebirth. Cards that only turn into a land later don't count. */
export const landOnBack = (c: Card) => c.layout === 'modal_dfc' && !/\bLand\b/.test(frontType(c)) && /\bLand\b/.test(c.type);
/** Whether it can be your land for the turn, from either side. */
export const playsAsLand = (c: Card) => /\bLand\b/.test(frontType(c)) || landOnBack(c);
export function subtypes(type: string): string[] {
  return type.split(' // ').flatMap((t) => (t.split('—')[1] ?? '').trim().split(/\s+/)).filter(Boolean);
}
