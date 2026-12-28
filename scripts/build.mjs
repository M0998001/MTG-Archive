// Bundles the app into dist/. Run scripts/build-cards.mjs first to include the card database.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const out = 'dist';
await rm(out, { recursive: true, force: true });
await cp('public', out, { recursive: true });

// Named after its version, so phones keep their saved copy until it really changes.
const t = 'node_modules/tesseract.js/dist';
const reader = existsSync(t) ? `tesseract-${JSON.parse(await readFile('node_modules/tesseract.js/package.json', 'utf8')).version}` : 'none';

const workerBuild = await build({
  entryPoints: { playtest: 'src/playtest/worker.ts' }, bundle: true, minify: true, format: 'iife',
  target: ['safari16.4', 'chrome111', 'firefox121'], outdir: `${out}/assets`, entryNames: '[name]-[hash]', metafile: true,
});
const worker = Object.keys(workerBuild.metafile.outputs)[0].slice(out.length + 1);
const result = await build({
  entryPoints: { app: 'src/main.tsx', style: 'src/playtest/style.css' },
  bundle: true, minify: true, sourcemap: true, format: 'esm', splitting: true, chunkNames: 'part-[hash]', target: ['safari16.4', 'chrome111', 'firefox121'],
  jsx: 'automatic', outdir: `${out}/assets`, entryNames: '[name]-[hash]', metafile: true,
  external: ['../fonts/*'], define: { __PLAYTEST__: JSON.stringify(worker), 'process.env.NODE_ENV': '"production"', __READER__: JSON.stringify(reader), __VERSION__: JSON.stringify(`${(process.env.GITHUB_SHA ?? 'local').slice(0, 7)}, ${new Date().toISOString().slice(0, 10)}`) },
});
const files = Object.keys(result.metafile.outputs).map((f) => f.slice(out.length + 1));
const js = files.find((f) => /app-.*\.js$/.test(f)), css = files.find((f) => /style-.*\.css$/.test(f)), parts = files.filter((f) => /\/part-.*\.js$/.test(f));

// Cloud settings can come from the repository's Actions variables instead of the file.
const config = JSON.parse(await readFile('public/config.json', 'utf8'));
if (process.env.SUPABASE_URL) config.supabaseUrl = process.env.SUPABASE_URL;
if (process.env.SUPABASE_KEY) config.supabaseKey = process.env.SUPABASE_KEY;
if (/^sb_secret_/.test(config.supabaseKey) || isServiceRole(config.supabaseKey)) throw new Error('That is a secret Supabase key. It must never be published. Use the publishable key instead.');
await writeFile(`${out}/config.json`, JSON.stringify(config));
function isServiceRole(key) {
  try { return JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role === 'service_role'; } catch { return false; }
}

const html = (await readFile('public/index.html', 'utf8')).replace(' %CLOUD%', config.supabaseUrl ? ` ${new URL(config.supabaseUrl).origin}` : '').replace('%CSS%', css).replace('%JS%', js);
await writeFile(`${out}/index.html`, html);

// The scanner's text reader is served from our own site, so it works offline and sends nothing elsewhere.
if (reader !== 'none') {
  const v = `${out}/vendor/${reader}`;
  await mkdir(`${v}/core`, { recursive: true });
  await mkdir(`${v}/lang`, { recursive: true });
  for (const f of ['tesseract.min.js', 'worker.min.js']) await cp(`${t}/${f}`, `${v}/${f}`);
  const { readdir } = await import('node:fs/promises');
  for (const f of await readdir('node_modules/tesseract.js-core')) if (/lstm\.wasm\.js$/.test(f)) await cp(`node_modules/tesseract.js-core/${f}`, `${v}/core/${f}`);
  await cp('node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', `${v}/lang/eng.traineddata.gz`);
} else console.warn('tesseract.js is not installed, so this build has no card scanner.');

// Playtest arrives in a part of its own after the rest has started, but it's saved with everything else so it works offline.
const shell = ['./', js, ...parts, css, worker, 'config.json', 'manifest.webmanifest', 'icons/small.svg', 'icons/icon-180.png', 'icons/icon-192.png',
  'brand/wordmark-on-dark.svg', 'fonts/hanken-grotesk-latin-wght-normal.woff2', 'fonts/hanken-grotesk-latin-ext-wght-normal.woff2', 'art/meridian.webp', 'art/ember.webp', 'art/vesper.webp'];
const version = createHash('sha256').update(html).update(await readFile('src/sw.js')).update(JSON.stringify(config)).digest('hex').slice(0, 10);
await writeFile(`${out}/sw.js`, (await readFile('src/sw.js', 'utf8')).replace('%VERSION%', version).replace('%READER%', reader).replace('%FILES%', JSON.stringify(shell)));
if (!existsSync(`${out}/data/meta.json`)) console.warn('No card database found. Run "npm run cards" first.');
console.log(`Built ${js}, ${parts.length} parts and ${css}`);
