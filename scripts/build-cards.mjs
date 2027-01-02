// Downloads Scryfall's bulk card file and writes the compact card database to public/data.
// Usage: node scripts/build-cards.mjs [--out dir] [--sample file.json] [--live address] [--prices-only] [--no-prices]
// --live says where the app is published, so prices from today aren't fetched twice. --prices-only keeps its cards as they are.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { createGunzip, gunzipSync, gzipSync } from 'node:zlib';
import { parseArgs } from 'node:util';
import { Compactor } from './compact.mjs';
import { Combos, variants } from './combos.mjs';
import { download, lastTaken, pack, unpack } from './prices.mjs';
import { packPrecons, PRECONS } from './precons.mjs';
import { resolveTags } from './tags.mjs';

const { values: args } = parseArgs({
  options: { out: { type: 'string', default: 'public/data' }, sample: { type: 'string' }, live: { type: 'string', default: '' }, 'prices-only': { type: 'boolean' }, 'no-prices': { type: 'boolean' } },
});
const HEADERS = { 'User-Agent': 'MTG-Archive/1.0 (github.com/M0998001/MTG-Archive)', Accept: '*/*' };

async function get(url, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { headers: HEADERS });
      if (res.ok) return res;
      if (i === tries || (res.status < 500 && res.status !== 429)) throw Object.assign(new Error(`${res.status} from ${url}`), { final: true });
    } catch (e) {
      if (e.final || i === tries) throw e;
    }
    await new Promise((r) => setTimeout(r, 2000 * 2 ** i));
  }
}

/** Bulk files hold one record per line, so even the largest can be read without holding it all. */
async function* rowsFrom(url) {
  const res = await get(url);
  let stream = Readable.fromWeb(res.body);
  if (/\.gz($|\?)/.test(url) && res.headers.get('content-encoding') !== 'gzip') stream = stream.pipe(createGunzip());
  for await (const line of createInterface({ input: stream, crlfDelay: Infinity })) {
    const text = line.trim().replace(/,$/, '');
    if (text.length < 3) continue; // "[" and "]"
    yield JSON.parse(text);
  }
}

await mkdir(args.out, { recursive: true });
const pathOf = (file) => `${args.out}/${file}`;
async function write(name, data) {
  const raw = Buffer.from(JSON.stringify(data));
  const gz = gzipSync(raw, { level: 9 });
  const hash = createHash('sha256').update(raw).digest('hex').slice(0, 10);
  // ".bin" stops hosts from unpacking it on the way: the app does that itself.
  const file = `${name}-${hash}.bin`;
  await writeFile(pathOf(file), gz);
  return { file, bytes: gz.length, raw: raw.length };
}

/** What's published now, if anything is. */
let live;
if (args.live) {
  try {
    const meta = await (await get(`${args.live}/meta.json`)).json();
    live = { meta, file: async (f) => Buffer.from(await (await get(`${args.live}/${f.file}`)).arrayBuffer()) };
  } catch (e) { console.warn(`The published data can't be read (${e.message}).`); }
}
const open = async (f) => JSON.parse(gunzipSync(await live.file(f)));

/** Prices never hold up a release. If they can't be had, the ones already published stay, with the date they're from. */
async function prices(tcg, printsFile) {
  let before, old;
  try { if (live?.meta.prices && live.meta.tcg) { old = await open(live.meta.prices); before = unpack(old, await open(live.meta.tcg)); } } catch (e) { console.warn(`Earlier prices can't be read (${e.message}).`); }
  let found = before && new Map([...before].map(([k, [m, l, s]]) => [k, [m, l, s]])), taken = old?.taken;
  try {
    const newest = args.sample ? undefined : await lastTaken(get);
    if (newest && newest !== taken) { found = await download(get, console.log); taken = newest; } else console.log(`Prices from ${taken} are still the newest.`);
  } catch (e) { console.warn(`New prices couldn't be fetched (${e.message}).`); }
  if (!found) return undefined;
  const { data, priced } = pack(tcg, found, before, taken, printsFile, old?.from);
  if (priced < 60000) { console.warn(`Only ${priced} prices were found, so they were left out.`); return undefined; }
  console.log(`${priced} prices from ${taken}`);
  return { ...(await write('prices', data)), taken };
}

if (args['prices-only'] && live?.meta.tcg) {
  const { meta } = live;
  for (const f of [...Object.values(meta.files), meta.tcg, meta.combos, meta.precons].filter(Boolean)) await writeFile(pathOf(f.file), await live.file(f));
  const next = await prices(await open(meta.tcg), meta.files.prints.file);
  if (next) meta.prices = next; else if (meta.prices) await writeFile(pathOf(meta.prices.file), await live.file(meta.prices));
  await writeFile(pathOf('meta.json'), JSON.stringify(meta));
  console.log(JSON.stringify(meta, null, 2));
  process.exit(0);
}

const compactor = new Compactor();
const combos = new Combos();
let sets = [];
let tagRows = [];
let updated;
if (args.sample) {
  const sample = JSON.parse(await readFile(args.sample, 'utf8'));
  sample.cards.forEach((c) => compactor.add(c));
  sets = sample.sets ?? [];
  tagRows = sample.tags ?? [];
  (sample.combos ?? []).forEach((v) => combos.add(v));
  updated = sample.updated ?? new Date().toISOString();
} else {
  const bulk = await (await get('https://api.scryfall.com/bulk-data')).json();
  const item = bulk.data.find((d) => d.type === 'default_cards');
  updated = item.updated_at;
  console.log(`Downloading ${item.name} (${updated})`);
  for await (const card of rowsFrom(item.jsonl_download_uri ?? item.download_uri)) compactor.add(card);
  const tagItem = bulk.data.find((d) => d.type === 'oracle_tags');
  if (tagItem) for await (const t of rowsFrom(tagItem.jsonl_download_uri)) tagRows.push(t);
  else console.warn('Scryfall no longer lists card tags. Suggestions will fall back to popularity.');
  try {
    const res = await get('https://json.commanderspellbook.com/variants.json.gz');
    const stream = Readable.fromWeb(res.body);
    for await (const v of variants(res.headers.get('content-encoding') === 'gzip' ? stream : stream.pipe(createGunzip()))) combos.add(v);
    console.log(`${combos.rows.length} combos from Commander Spellbook`);
  } catch (e) { console.warn(`Combos couldn't be fetched (${e.message}).`); }
  await new Promise((r) => setTimeout(r, 150));
  sets = (await (await get('https://api.scryfall.com/sets')).json()).data;
}

const { cards, prints, counts, tcg } = compactor.finish(sets, resolveTags(tagRows, args.sample ? undefined : console.log));
if (!args.sample && (counts.prints < 80000 || counts.cards < 28000)) {
  // Never replace a good database with a truncated one.
  throw new Error(`Only found ${counts.prints} printings of ${counts.cards} cards. Refusing to publish.`);
}

const files = { cards: await write('cards', cards), prints: await write('prints', prints) };
const meta = { schema: 1, updated, counts, files, tcg: await write('tcg', tcg) };
if (combos.rows.length) meta.combos = { ...(await write('combos', combos.finish(updated))), count: combos.rows.length };
else if (live?.meta.combos) { await writeFile(pathOf(live.meta.combos.file), await live.file(live.meta.combos)); meta.combos = live.meta.combos; }
// Decks sold ready to play. Like combos, the ones already published stay if the list can't be had.
let precons;
try { precons = packPrecons(args.sample ? JSON.parse(await readFile(args.sample, 'utf8')).precons ?? [] : await (await get(PRECONS)).json()); } catch (e) { console.warn(`Precons couldn't be fetched (${e.message}).`); }
if (precons && precons.decks.length >= (args.sample ? 1 : 500)) { meta.precons = { ...(await write('precons', precons)), count: precons.decks.length }; console.log(`${precons.decks.length} precons`); }
else if (live?.meta.precons) { await writeFile(pathOf(live.meta.precons.file), await live.file(live.meta.precons)); meta.precons = live.meta.precons; }
if (args.sample) { const p = JSON.parse(await readFile(args.sample, 'utf8')).prices; if (p) meta.prices = { ...(await write('prices', pack(tcg, new Map(Object.entries(p.found)), new Map(Object.entries(p.before ?? {})), p.taken, files.prints.file, p.from).data)), taken: p.taken }; }
else if (!args['no-prices']) meta.prices = await prices(tcg, files.prints.file);
await writeFile(pathOf('meta.json'), JSON.stringify(meta));
console.log(JSON.stringify({ counts, files, combos: meta.combos, precons: meta.precons, prices: meta.prices }, null, 2));
