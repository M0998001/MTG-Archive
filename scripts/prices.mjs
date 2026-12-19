// TCGplayer's prices, from TCGCSV's nightly copy. They go in a file of their own that the app only opens for the Value screens.
// TCGCSV asks for one sync a day at most, so a copy that is already published is used again until theirs is newer.
const HOME = 'https://tcgcsv.com';
const MAGIC = 1;
export const day = (iso) => Math.floor(new Date(iso).getTime() / 864e5);
const cents = (n) => (typeof n === 'number' && n > 0 ? Math.round(n * 100) : 0);

/** When TCGCSV last copied from TCGplayer. */
export const lastTaken = async (get) => new Date((await (await get(`${HOME}/last-updated.txt`)).text()).trim().replace(/([+-]\d\d)(\d\d)$/, '$1:$2')).toISOString();

/** @returns for each product number and finish, the market price and the cheapest listing, in cents */
export async function download(get, log = () => {}) {
  const groups = (await (await get(`${HOME}/tcgplayer/${MAGIC}/groups`)).json()).results;
  const out = new Map();
  for (const g of groups) {
    const { results } = await (await get(`${HOME}/tcgplayer/${MAGIC}/${g.groupId}/prices`)).json();
    for (const p of results) out.set(`${p.productId}/${p.subTypeName === 'Foil' ? 'f' : 'n'}`, [cents(p.marketPrice), cents(p.lowPrice)]);
    await new Promise((r) => setTimeout(r, 120));
  }
  log(`Prices for ${out.size} products in ${groups.length} sets`);
  return out;
}

/** The three finishes, in the order the app keeps them. An etched card has a product number of its own. */
const slots = (tcg, i) => [tcg.ids[i] && `${tcg.ids[i]}/n`, tcg.ids[i] && `${tcg.ids[i]}/f`, tcg.etched[i] && [`${tcg.etched[i]}/f`, `${tcg.etched[i]}/n`]];

/** What was published before, by product number, so it can be lined up with a newer card list. */
export function unpack(old, oldTcg) {
  const out = new Map();
  oldTcg.ids.forEach((_, i) => slots(oldTcg, i).forEach((key, k) => { if (!key) return; const was = [old.market[k][i] ?? 0, old.low[k][i] ?? 0, old.since[k][i] ?? 0]; for (const x of [key].flat()) if (was[0] || was[1]) out.set(x, was); }));
  return out;
}

/**
 * @param found market price and cheapest listing by product
 * @param before the same from last time, with the day each market price last moved
 */
export function pack(tcg, found, before, taken, prints, from = day(taken)) {
  const today = day(taken), empty = () => [[], [], []];
  // "from" is the first day prices were watched. Nothing is known about changes before it.
  const out = { taken, prints, from, market: empty(), low: empty(), since: empty() };
  let priced = 0;
  tcg.ids.forEach((_, i) => {
    slots(tcg, i).forEach((key, k) => {
      const at = key && [key].flat().find((x) => found.has(x)), now = at ? found.get(at) : undefined, was = at ? before?.get(at) : undefined;
      out.market[k].push(now?.[0] ?? 0);
      // The cheapest listing only matters when nothing has sold lately.
      out.low[k].push(now && !now[0] ? now[1] : 0);
      out.since[k].push(now?.[0] ? (was && was[0] === now[0] && was[2] ? was[2] : now[2] ?? today) : 0);
      if (now?.[0]) priced++;
    });
  });
  return { data: out, priced };
}
