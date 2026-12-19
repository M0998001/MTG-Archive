// Turns Scryfall card objects into the compact tables the app downloads.
// Kept separate from the download step so tests can run it on a small sample.

/** Paper formats only. The order is the order shown in the app. */
export const FORMATS = [
  'standard', 'pioneer', 'modern', 'legacy', 'vintage', 'pauper', 'commander',
  'standardbrawl', 'oathbreaker', 'paupercommander', 'duel', 'predh',
  'premodern', 'oldschool',
];

const COLOR_BITS = { W: 1, U: 2, B: 4, R: 8, G: 16, C: 32 };
const RARITY = { common: 'c', uncommon: 'u', rare: 'r', mythic: 'm', special: 's', bonus: 'b' };
const LEGAL = { not_legal: 'n', legal: 'l', banned: 'b', restricted: 'r' };
const LEGAL_RANK = { n: 0, l: 1, r: 2, b: 3 };

// Flags on a card
export const CARD = { reserved: 1, gameChanger: 2, extra: 4, funny: 8, uncommon: 16 };
// Flags on a printing
export const PRINT = {
  promo: 1, fullArt: 2, borderless: 4, showcase: 8, extended: 16, oversized: 32,
  hasBack: 64, oldFrame: 128, textless: 256, notTournament: 512, noImage: 1024, whiteBorder: 2048,
};
export const FINISH = { nonfoil: 1, foil: 2, etched: 4 };

const EXTRA_LAYOUTS = new Set([
  'token', 'double_faced_token', 'emblem', 'planar', 'scheme', 'vanguard', 'art_series',
]);

export function colorMask(list) {
  let m = 0;
  for (const c of list ?? []) m |= COLOR_BITS[c] ?? 0;
  return m;
}

/** Digital-only printings never make it into the app. */
export function isPaper(card) {
  if (card.digital) return false;
  return Array.isArray(card.games) ? card.games.includes('paper') : true;
}

function bestLegality(current, next) {
  return LEGAL_RANK[next] > LEGAL_RANK[current] ? next : current;
}

function defaultPrintScore(p) {
  const f = p.flags;
  let s = 0;
  if (p.lang !== 'en') s -= 1000;
  if (f & PRINT.noImage) s -= 500;
  if (f & PRINT.oversized) s -= 400;
  if (f & PRINT.notTournament) s -= 300;
  if (f & PRINT.promo) s -= 200;
  if (f & (PRINT.borderless | PRINT.showcase | PRINT.textless)) s -= 100;
  if (f & (PRINT.fullArt | PRINT.extended)) s -= 60;
  if (!['core', 'expansion', 'commander', 'masters', 'draft_innovation', 'starter'].includes(p.setType)) s -= 50;
  return s;
}

export class Compactor {
  constructor() {
    this.oracles = new Map();
    this.prints = [];
    this.keywords = [];
    this.keywordIndex = new Map();
    this.skippedDigital = 0;
    this.uncommon = new Set();
  }

  keyword(name) {
    let i = this.keywordIndex.get(name);
    if (i === undefined) {
      i = this.keywords.push(name) - 1;
      this.keywordIndex.set(name, i);
    }
    return i;
  }

  add(c) {
    if (c.object && c.object !== 'card') return;
    const faces = c.card_faces ?? [];
    const oid = c.oracle_id ?? faces[0]?.oracle_id;
    // Pauper Commander allows any creature ever printed at uncommon, on paper or Magic Online, so note it before dropping digital cards.
    if (oid && c.rarity === 'uncommon' && (isPaper(c) || c.games?.includes('mtgo'))) this.uncommon.add(oid);
    if (!isPaper(c)) { this.skippedDigital++; return; }
    if (!oid) return;

    const legal = FORMATS.map((f) => LEGAL[c.legalities?.[f]] ?? 'n');
    let o = this.oracles.get(oid);
    if (!o) {
      // Reversible cards print the same card on both sides: treat them as that one card.
      const reversible = c.layout === 'reversible_card';
      const src = reversible ? { ...c, ...faces[0], layout: 'normal' } : c;
      const useFaces = !reversible && faces.length > 1;
      const extra = EXTRA_LAYOUTS.has(c.layout) || /\b(Token|Emblem|Plane|Phenomenon|Scheme|Vanguard|Dungeon)\b/.test(src.type_line ?? '')
        || (src.type_line ?? '') === 'Card' || (src.type_line ?? '').startsWith('Card //');
      o = {
        rec: {
          i: oid,
          n: src.name,
          t: src.type_line ?? '',
          v: src.cmc ?? 0,
          c: colorMask(src.colors ?? faces[0]?.colors),
          d: colorMask(c.color_identity),
        },
        legal,
        prints: 0,
        rank: c.edhrec_rank,
      };
      const r = o.rec;
      if (src.layout && src.layout !== 'normal') r.l = src.layout;
      if (useFaces) {
        r.f = faces.map((f) => {
          const out = { n: f.name, t: f.type_line ?? '' };
          if (f.mana_cost) out.m = f.mana_cost;
          if (f.oracle_text) out.o = f.oracle_text;
          if (f.power != null) out.p = f.power;
          if (f.toughness != null) out.q = f.toughness;
          if (f.loyalty != null) out.y = f.loyalty;
          if (f.defense != null) out.e = f.defense;
          if (f.colors) out.c = colorMask(f.colors);
          return out;
        });
      } else {
        if (src.mana_cost) r.m = src.mana_cost;
        if (src.oracle_text) r.o = src.oracle_text;
        if (src.power != null) r.p = src.power;
        if (src.toughness != null) r.q = src.toughness;
        if (src.loyalty != null) r.y = src.loyalty;
        if (src.defense != null) r.e = src.defense;
      }
      if (c.keywords?.length) r.k = c.keywords.map((k) => this.keyword(k));
      const w = colorMask(c.produced_mana);
      if (w) r.w = w;
      let x = 0;
      if (c.reserved) x |= CARD.reserved;
      if (c.game_changer) x |= CARD.gameChanger;
      if (extra) x |= CARD.extra;
      if (c.set_type === 'funny' && legal.every((l) => l === 'n')) x |= CARD.funny;
      if (x) r.x = x;
      this.oracles.set(oid, o);
    } else {
      for (let i = 0; i < legal.length; i++) o.legal[i] = bestLegality(o.legal[i], legal[i]);
      if (c.edhrec_rank != null) o.rank = c.edhrec_rank;
      // A card is only "funny" if every printing of it is.
      if (o.rec.x & CARD.funny && !(c.set_type === 'funny' && o.legal.every((l) => l === 'n'))) {
        o.rec.x &= ~CARD.funny;
        if (!o.rec.x) delete o.rec.x;
      }
    }

    const fx = c.frame_effects ?? [];
    let flags = 0;
    if (c.promo) flags |= PRINT.promo;
    if (c.full_art) flags |= PRINT.fullArt;
    if (c.border_color === 'borderless') flags |= PRINT.borderless;
    if (fx.includes('showcase')) flags |= PRINT.showcase;
    if (fx.includes('extendedart')) flags |= PRINT.extended;
    if (c.oversized) flags |= PRINT.oversized;
    if (!c.image_uris && faces[1]?.image_uris) flags |= PRINT.hasBack;
    if (c.frame === '1993' || c.frame === '1997') flags |= PRINT.oldFrame;
    if (c.border_color === 'white') flags |= PRINT.whiteBorder;
    if (c.textless) flags |= PRINT.textless;
    if (c.border_color === 'gold' || c.border_color === 'silver') flags |= PRINT.notTournament;
    if (c.image_status === 'missing' || c.image_status === 'placeholder') flags |= PRINT.noImage;
    let finishes = 0;
    for (const f of c.finishes ?? ['nonfoil']) finishes |= FINISH[f] ?? 0;

    o.prints++;
    this.prints.push({
      id: c.id, oid, set: c.set, setName: c.set_name, setType: c.set_type, cn: c.collector_number,
      rarity: RARITY[c.rarity] ?? 'c', finishes: finishes || 1, flags, lang: c.lang ?? 'en',
      artist: c.artist ?? '', released: c.released_at ?? '', flavor: c.flavor_name,
      ill: c.illustration_id ?? faces[0]?.illustration_id ?? '',
      tcg: c.tcgplayer_id ?? 0, tcgEtched: c.tcgplayer_etched_id ?? 0,
    });
  }

  /**
   * @param sets Scryfall set objects, used for icons, sizes and release dates.
   * @param tags Result of resolveTags.
   */
  finish(sets = [], tags = { names: [], cards: new Map() }) {
    const setInfo = new Map(sets.map((s) => [s.code, s]));
    const cnValue = (cn) => parseInt(cn.replace(/^\D+/, ''), 10) || 0;
    const prints = this.prints.sort((a, b) =>
      (a.released < b.released ? 1 : a.released > b.released ? -1 : 0)
      || (a.set < b.set ? -1 : a.set > b.set ? 1 : 0)
      || cnValue(a.cn) - cnValue(b.cn)
      || (a.cn < b.cn ? -1 : 1));

    // Order cards by name so that plain listings come out alphabetical without sorting.
    const oracles = [...this.oracles.values()].sort((a, b) => (a.rec.n < b.rec.n ? -1 : a.rec.n > b.rec.n ? 1 : 0));
    const oIndex = new Map(oracles.map((o, i) => [o.rec.i, i]));

    const setIndex = new Map();
    const outSets = [];
    const artists = [];
    const artistIndex = new Map();
    const langs = [];
    const langIndex = new Map();
    const intern = (map, list, v) => {
      let i = map.get(v);
      if (i === undefined) { i = list.push(v) - 1; map.set(v, i); }
      return i;
    };

    const cols = { id: [], o: [], s: [], n: [], r: [], f: [], x: [], a: [], l: [], g: [], d: {}, v: {} };
    const best = new Map();
    prints.forEach((p, i) => {
      let s = setIndex.get(p.set);
      if (s === undefined) {
        const info = setInfo.get(p.set);
        const icon = info?.icon_svg_uri?.match(/\/sets\/([^/.?]+)\.svg/)?.[1];
        const rec = {
          c: p.set, n: info?.name ?? p.setName, y: info?.set_type ?? p.setType,
          d: info?.released_at ?? p.released, z: info?.printed_size ?? info?.card_count ?? 0,
        };
        if (icon && icon !== p.set) rec.i = icon;
        if (info?.parent_set_code) rec.p = info.parent_set_code;
        s = outSets.push(rec) - 1;
        setIndex.set(p.set, s);
      }
      const oi = oIndex.get(p.oid);
      cols.id.push(p.id.replaceAll('-', ''));
      cols.o.push(oi);
      cols.s.push(s);
      cols.n.push(p.cn);
      cols.r.push(p.rarity);
      cols.f.push(p.finishes);
      cols.x.push(p.flags);
      cols.a.push(intern(artistIndex, artists, p.artist));
      cols.l.push(intern(langIndex, langs, p.lang));
      if (p.released !== outSets[s].d) cols.d[i] = p.released;
      if (p.flavor) cols.v[i] = p.flavor;
      const score = defaultPrintScore(p);
      const b = best.get(oi);
      if (!b || score > b.score) best.set(oi, { score, i });
    });
    // Art ids only need to say "same art as", so number them in order of appearance.
    const seen = new Map();
    cols.g = prints.map((p) => {
      if (!p.ill) return -1;
      let n = seen.get(p.ill);
      if (n === undefined) { n = seen.size; seen.set(p.ill, n); }
      return n;
    });

    const cards = oracles.map((o, i) => {
      const r = { ...o.rec, g: o.legal.join(''), D: best.get(i).i };
      if (/^n+$/.test(r.g)) delete r.g;
      if (this.uncommon.has(r.i)) r.x = (r.x ?? 0) | CARD.uncommon;
      if (o.rank != null) r.r = o.rank;
      const t = tags.cards.get(r.i);
      if (t) r.T = t;
      return r;
    });
    return {
      // TCGplayer's product numbers in the same order as the printings. Only the price refresh needs them.
      tcg: { ids: prints.map((p) => p.tcg), etched: prints.map((p) => p.tcgEtched) },
      cards: { formats: FORMATS, keywords: this.keywords, tags: tags.names, cards },
      prints: {
        ...cols, id: cols.id.join(''), r: cols.r.join(''), l: cols.l, langs, artists, sets: outSets,
      },
      counts: {
        cards: cards.filter((c) => !((c.x ?? 0) & CARD.extra)).length,
        all: cards.length, prints: prints.length, sets: outSets.length, skippedDigital: this.skippedDigital,
      },
    };
  }
}
