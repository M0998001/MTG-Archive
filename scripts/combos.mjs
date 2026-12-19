// Packs Commander Spellbook's combos into one small file for the deck power check.

/** Combos with more cards than this are too unlikely to matter, and rarely played ones with three or four would only add bulk. */
const LEAST_PLAYED = { 1: 0, 2: 0, 3: 25, 4: 400 };

export class Combos {
  oids = []; results = []; templates = []; rows = [];
  #oid = new Map(); #result = new Map(); #template = new Map();
  add(v) {
    if (v.status !== 'OK' && v.status !== 'E') return;
    if (v.legalities && !v.legalities.commander) return;
    const n = v.uses?.length ?? 0;
    if (!(n in LEAST_PLAYED) || (v.popularity ?? 0) < LEAST_PLAYED[n] || v.uses.some((u) => !u.card?.oracleId)) return;
    // What it achieves by itself. Helper results only matter to other combos.
    const made = (v.produces ?? []).filter((p) => p.feature.status === 'S').map((p) => p.feature.name);
    if (!made.length) return;
    const put = (map, list, x) => { let i = map.get(x); if (i === undefined) { i = list.push(x) - 1; map.set(x, i); } return i; };
    this.rows.push([
      v.id, v.popularity ?? 0, v.uses.map((u) => put(this.#oid, this.oids, u.card.oracleId)), made.slice(0, 4).map((x) => put(this.#result, this.results, x)),
      (v.requires ?? []).map((r) => put(this.#template, this.templates, r.template.name)), v.manaValueNeeded ?? 0, v.uses.findIndex((u) => u.mustBeCommander),
    ]);
  }
  finish(updated) {
    this.rows.sort((a, b) => b[1] - a[1]);
    const col = (i) => this.rows.map((r) => r[i]);
    return { updated, oids: this.oids.map((x) => x.replaceAll('-', '')).join(''), results: this.results, templates: this.templates, id: col(0), pop: col(1), cards: col(2), makes: col(3), needs: col(4), mana: col(5), lead: col(6) };
  }
}

/** The file is one long line, {"...":...,"variants":[{...},{...}]}, so pick the variants out as they go by. */
export async function* variants(stream) {
  const decoder = new TextDecoder();
  let buf = '', depth = 0, start = -1, i = 0, quoted = false, escaped = false, inList = false;
  for await (const chunk of stream) {
    buf += decoder.decode(chunk, { stream: true });
    if (!inList) { const at = buf.indexOf('"variants"'); const open = at < 0 ? -1 : buf.indexOf('[', at); if (open < 0) { if (at < 0 && buf.length > 1e6) buf = buf.slice(-20); continue; } inList = true; buf = buf.slice(open + 1); i = 0; }
    for (; i < buf.length; i++) {
      const c = buf.charCodeAt(i);
      if (quoted) { if (escaped) escaped = false; else if (c === 92) escaped = true; else if (c === 34) quoted = false; continue; }
      if (c === 34) quoted = true;
      else if (c === 123) { if (!depth++) start = i; }
      else if (c === 125) { if (!--depth) { yield JSON.parse(buf.slice(start, i + 1)); buf = buf.slice(i + 1); i = -1; start = -1; } }
      else if (c === 93 && !depth) return;
    }
  }
}
