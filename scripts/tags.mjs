// Which of Scryfall's community tags the app uses, grouped into roles and themes.
// A tag also counts for everything tagged with one of its sub-tags.

export const ROLE_TAGS = {
  ramp: { from: ['ramp'] },
  draw: { from: ['pure-draw', 'draw-engine', 'burst-draw', 'impulsive-draw'] },
  removal: { from: ['spot-removal'] },
  wipe: { from: ['sweeper'] },
  counter: { from: ['counterspell'] },
  tutor: { from: ['tutor'], not: ['tutor-land'] },
  protection: { from: ['protects-creature', 'protects-all'] },
  recursion: { from: ['recursion-creature', 'recursion-permanent', 'regrowth'] },
};

// "makes" cards feed the theme, "pays" cards reward it.
export const THEME_TAGS = {
  tokens: { makes: ['repeatable-token-generator'], pays: ['synergy-token', 'creature-count-matters', 'anthem'] },
  counters: { makes: ['gives-p1-p1-counters', 'gains-p1-p1-counters'], pays: ['counters-matter', 'repeatable-proliferate', 'move-counters'] },
  sacrifice: { makes: ['sacrifice-outlet-creature'], pays: ['sacrifice-matters', 'death-trigger'], not: ['death-trigger-self'] },
  lifegain: { makes: ['repeatable-lifegain'], pays: ['lifegain-matters'] },
  graveyard: { makes: ['mill-self', 'discard-outlet'], pays: ['cards-in-graveyard-matter', 'castable-from-graveyard', 'leaving-graveyard-matters', 'graveyard-fuel'] },
  reanimator: { makes: ['mill-self', 'discard-outlet'], pays: ['reanimate'], not: ['reanimate-self'] },
  artifacts: { makes: ['repeatable-artifact-tokens', 'tutor-artifact'], pays: ['synergy-artifact', 'artifact-count-matters'] },
  enchantments: { makes: ['recursion-enchantment'], pays: ['synergy-enchantment'] },
  equipment: { makes: [], pays: ['synergy-equipment'] },
  auras: { makes: [], pays: ['synergy-aura'] },
  spells: { makes: ['copy-spell'], pays: ['synergy-instant', 'synergy-sorcery', 'synergy-noncreature'] },
  lands: { makes: ['land-ramp', 'extra-land', 'recursion-land'], pays: ['landfall', 'lands-matter', 'land-count-matters'] },
  blink: { makes: ['flicker'], pays: [] },
  mill: { makes: ['mill-opponent', 'mill-each'], pays: ['synergy-mill'] },
  discard: { makes: ['discard'], pays: ['discard-matters'] },
  draw: { makes: ['wheel', 'repeatable-pure-draw'], pays: ['draw-matters', 'second-draw-matters', 'hand-size-matters'] },
  burn: { makes: ['burn-player'], pays: ['synergy-burn', 'pinger', 'burn-player-each'] },
  attacking: { makes: ['gives-haste'], pays: ['attacking-matters', 'gives-saboteur'] },
  energy: { makes: ['energy-generator'], pays: ['counter-fuel-energy'] },
  poison: { makes: ['poison-mechanics', 'poisonous'], pays: ['repeatable-proliferate'] },
  vehicles: { makes: [], pays: ['synergy-vehicle'] },
  legends: { makes: [], pays: ['synergy-legendary'] },
  planeswalkers: { makes: ['protects-planeswalker'], pays: ['synergy-planeswalker'] },
  theft: { makes: ['theft'], pays: [] },
  copying: { makes: ['copy-creature', 'clone'], pays: [] },
  power: { makes: [], pays: ['power-matters'], not: ['power-matters-self'] },
  flying: { makes: [], pays: ['synergy-flying'] },
  treasure: { makes: ['repeatable-treasures'], pays: [] },
  grouphug: { makes: ['group-hug'], pays: [] },
};

// Things the power check looks for. Extra combats are read from the cards' own text instead, because no source tag covers them.
export const POWER_TAGS = {
  extraturn: ['extra-turn'], landdenial: ['mass-land-denial'], overrun: ['overrun'], altwin: ['alternate-win-condition'],
};

/** @returns names of the app's tags and, for each oracle id, the tags it has. */
export function resolveTags(tags, log = () => {}) {
  const byId = new Map(tags.map((t) => [t.id, t]));
  const bySlug = new Map(tags.map((t) => [t.slug, t]));
  const collect = (slugs) => {
    const out = new Set();
    const seen = new Set();
    const walk = (t) => {
      if (!t || seen.has(t.id)) return;
      seen.add(t.id);
      for (const x of t.taggings ?? []) out.add(x.oracle_id);
      for (const c of t.child_ids ?? []) walk(byId.get(c));
    };
    for (const s of slugs) {
      if (!bySlug.has(s)) log(`Tag "${s}" no longer exists on Scryfall.`);
      walk(bySlug.get(s));
    }
    return out;
  };
  const names = [];
  const cards = new Map();
  const put = (name, include, exclude = []) => {
    if (!include.length) return;
    const id = names.push(name) - 1;
    const not = collect(exclude);
    const ids = collect(include);
    for (const oid of ids) {
      if (not.has(oid)) continue;
      const list = cards.get(oid);
      if (list) list.push(id); else cards.set(oid, [id]);
    }
    log(`${name}: ${ids.size}`);
  };
  for (const [k, v] of Object.entries(ROLE_TAGS)) put(`role:${k}`, v.from, v.not);
  for (const [k, v] of Object.entries(THEME_TAGS)) {
    put(`makes:${k}`, v.makes);
    put(`pays:${k}`, v.pays, v.not);
  }
  for (const [k, v] of Object.entries(POWER_TAGS)) put(`power:${k}`, v);
  return { names, cards };
}
