// Downloads Scryfall's bulk card file and writes the compact card database to public/data.
// Usage: node scripts/build-cards.mjs [--out dir] [--sample file.json]
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { createGunzip, gzipSync } from 'node:zlib';
import { parseArgs } from 'node:util';
import { Compactor } from './compact.mjs';
import { resolveTags } from './tags.mjs';

const { values: args } = parseArgs({
  options: { out: { type: 'string', default: 'public/data' }, sample: { type: 'string' } },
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

const compactor = new Compactor();
let sets = [];
let tagRows = [];
let updated;
if (args.sample) {
  const sample = JSON.parse(await readFile(args.sample, 'utf8'));
  sample.cards.forEach((c) => compactor.add(c));
  sets = sample.sets ?? [];
  tagRows = sample.tags ?? [];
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
  await new Promise((r) => setTimeout(r, 150));
  sets = (await (await get('https://api.scryfall.com/sets')).json()).data;
}

const { cards, prints, counts } = compactor.finish(sets, resolveTags(tagRows, args.sample ? undefined : console.log));
if (!args.sample && (counts.prints < 80000 || counts.cards < 28000)) {
  // Never replace a good database with a truncated one.
  throw new Error(`Only found ${counts.prints} printings of ${counts.cards} cards. Refusing to publish.`);
}

await mkdir(args.out, { recursive: true });
const files = {};
for (const [name, data] of Object.entries({ cards, prints })) {
  const raw = Buffer.from(JSON.stringify(data));
  const gz = gzipSync(raw, { level: 9 });
  const hash = createHash('sha256').update(raw).digest('hex').slice(0, 10);
  // ".bin" stops hosts from unpacking it on the way: the app does that itself.
  const file = `${name}-${hash}.bin`;
  await writeFile(`${args.out}/${file}`, gz);
  files[name] = { file, bytes: gz.length, raw: raw.length };
}
await writeFile(`${args.out}/meta.json`, JSON.stringify({ schema: 1, updated, counts, files }));
console.log(JSON.stringify({ counts, files }, null, 2));
