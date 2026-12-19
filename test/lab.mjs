import { spawn } from 'node:child_process';
import { build } from 'esbuild';
import { chromium } from 'playwright';
await build({ stdin: { contents: "export * from './test/real-entry.ts'; export * from './src/scan/image.ts'; export {readName} from './src/scan/identify.ts';", resolveDir: '.', loader: 'ts' }, bundle: true, format: 'esm', outfile: 'dist/lab.js', target: 'chrome120' });
const server = spawn('node', ['scripts/dev.mjs', '--no-build'], { env: { ...process.env, PORT: '8093' } });
await new Promise((r) => server.stdout.once('data', r));
const b = await chromium.launch({ executablePath: process.env.CHROME });
const p = await b.newPage(); await p.goto('http://localhost:8093/'); await p.getByRole('navigation').waitFor({ timeout: 60000 });
const r = await p.evaluate(async () => {
  const T = await import('/lab.js'); const { db } = await T.loadCards(() => {});
  const base = new URL('vendor/tesseract/', document.baseURI).href;
  await new Promise((ok) => { const s = document.createElement('script'); s.src = base + 'tesseract.min.js'; s.onload = ok; document.head.append(s); });
  const mk = async (psm) => { const w = await Tesseract.createWorker('eng', 1, { workerPath: base + 'worker.min.js', corePath: base + 'core', langPath: base + 'lang', workerBlobURL: false }); await w.setParameters({ tessedit_pageseg_mode: psm }); return w; };
  const W = { 6: await mk('6'), 7: await mk('7') };
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pools = { modern: [], middle: [], old: [] };
  for (let i = 0; i < db.printCount; i++) { const x = db.printing(i); if (x.lang !== 'en' || x.card.flags & 12 || x.flags & (32 | 1024 | 256) || x.card.layout === 'split' || ['memorabilia', 'funny'].includes(x.set.type)) continue; const y = +x.released.slice(0, 4); pools[y >= 2015 ? 'modern' : y >= 2003 ? 'middle' : 'old'].push(x); }
  const regions = { wide: [.03, .025, .84, .1], mid: [.05, .03, .8, .08], tight: [.05, .036, .8, .062] };
  const tally = {}, sample = [], solved = {};
  for (const [era, N] of [['old', 44], ['middle', 24], ['modern', 36]]) for (let k = 0; k < N; k++) {
    const x = pools[era][Math.floor(rnd() * pools[era].length)];
    const bmp = await createImageBitmap(await (await fetch(T.imageUrl(x, 'large'))).blob());
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1500; const g = c.getContext('2d');
    g.fillStyle = `hsl(${rnd() * 360} 25% ${20 + rnd() * 45}%)`; g.fillRect(0, 0, 1080, 1500);
    const w = 960 * (.97 + rnd() * .06), h = w * 88 / 63; g.filter = `blur(${.4 + rnd() * 1.1}px) brightness(${.7 + rnd() * .45})`; g.translate(540 + (rnd() - .5) * 26, 750 + (rnd() - .5) * 26); g.rotate((rnd() - .5) * .06); g.drawImage(bmp, -w / 2, -h / 2, w, h); g.resetTransform(); g.filter = 'none';
    const bw = 960, bh = bw * 88 / 63, ox = 540 - bw / 2, oy = 750 - bh / 2;
    for (const [rn, [rx, ry, rw, rh]] of Object.entries(regions)) {
      const s = document.createElement('canvas'); s.width = 1000; s.height = Math.round(1000 * (bh * rh) / (bw * rw)); const sg = s.getContext('2d'); sg.drawImage(c, ox + bw * rx, oy + bh * ry, bw * rw, bh * rh, 0, 0, s.width, s.height);
      const im = sg.getImageData(0, 0, s.width, s.height);
      for (const [pn, f] of Object.entries({ plain: () => T.cleanText(T.toGray(im.data, s.width, s.height)), light: () => T.liftText(im.data, s.width, s.height, true), dark: () => T.liftText(im.data, s.width, s.height, false) })) {
        const o = f(); const out = new ImageData(s.width, s.height); for (let i = 0; i < o.data.length; i++) { out.data[i * 4] = out.data[i * 4 + 1] = out.data[i * 4 + 2] = o.data[i]; out.data[i * 4 + 3] = 255; }
        const oc = document.createElement('canvas'); oc.width = s.width; oc.height = s.height; oc.getContext('2d').putImageData(out, 0, 0);
        for (const psm of [6, 7]) { const { data } = await W[psm].recognize(oc); const got = T.readName(db, data.text); const ok = got?.card === x.card; const key = `${rn}/${pn}/${psm}`; const t = ((tally[key] ??= {})[era] ??= [0, 0, 0]); if (ok) t[0]++; if (ok && got.sure) t[1]++; if (!ok && got?.sure) t[2]++; if (ok) (solved[era] ??= {})[k] = ((solved[era][k] ?? '') + key + ' '); if (era === 'old' && k < 8 && rn === 'mid') sample.push(`${x.card.name} ${x.set.code} ${key}: ${data.text.replace(/\s+/g, ' ').slice(0, 70)}`); }
      }
    }
  }
  const keys = Object.keys(tally); const cover = {};
  for (const a of keys) for (const b2 of keys) if (a < b2) { let n = 0; for (const e of Object.values(solved)) for (const s of Object.values(e)) if (s.includes(a + ' ') || s.includes(b2 + ' ')) n++; cover[a + ' + ' + b2] = n; }
  return { tally, any: Object.fromEntries(Object.entries(solved).map(([e, s]) => [e, Object.keys(s).length])), cover: Object.entries(cover).sort((a, b) => b[1] - a[1]).slice(0, 14), sample };
});
for (const [k, v] of Object.entries(r.tally)) console.log('LAB', k.padEnd(16), JSON.stringify(v));
console.log('LAB any', JSON.stringify(r.any)); for (const c of r.cover) console.log('LAB', c.join(' = ')); for (const s of r.sample) console.log('LAB', s);
await b.close(); server.kill(); process.exit(0);
