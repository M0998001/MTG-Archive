// Times the built app with a collection of 10,000 stacks and 100 decks, with the processor slowed to a quarter to stand in for a phone.
// That's a guide for comparing one version with the next. It isn't a measurement of an iPhone.
//   node test/big.mjs [--save big-collection.json]     after "npm run cards" and "npm run build"
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const save = process.argv.includes('--save') ? process.argv[process.argv.indexOf('--save') + 1] : '';
await build({ stdin: { contents: "export { loadCards } from './src/core/loader.ts'; export { bigBackup } from './test/big.ts';", resolveDir: '.', loader: 'ts' }, bundle: true, format: 'esm', outfile: 'dist/big-test.js', target: 'chrome120' });
const PORT = process.env.PORT ?? '8093', server = spawn('node', ['scripts/dev.mjs', '--no-build'], { env: { ...process.env, PORT } });
await new Promise((r) => server.stdout.once('data', r));
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined }), ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await ctx.addInitScript(() => { if (location.protocol === 'http:') localStorage.setItem('mtg-archive-asked', String(Date.now())); });
const p = await ctx.newPage(), errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.setDefaultTimeout(120000);
await ctx.route(/scryfall\.io/, (r) => r.abort());
const at = (h) => `http://localhost:${PORT}/#/${h}`, btn = (name, o) => p.getByRole('button', { name, ...o }), took = {};
/** From an action to the screen that answers it, drawn. */
const time = async (what, go, there) => { const t = performance.now(); await go(); await there().waitFor(); await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); took[what] = Math.round(performance.now() - t); };
let code = 0;
try {
  await p.goto(at('')); await p.getByRole('navigation').waitFor();
  const text = await p.evaluate(async () => { const T = await import('/big-test.js'); const { db } = await T.loadCards(() => {}); return T.bigBackup(db); });
  if (save) await writeFile(save, text);
  const all = JSON.parse(text), copies = all.entries.reduce((n, e) => n + e.qty, 0);
  console.log(`${all.entries.length} stacks, ${copies} cards, ${all.binders.length} binders, ${all.decks.length} decks, ${(text.length / 1e6).toFixed(1)} MB as a backup`);
  const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await p.goto(at('import'));
  await time('read the backup', () => p.locator('input[type=file]').first().setInputFiles({ name: 'big.json', mimeType: 'application/json', buffer: Buffer.from(text) }), () => btn('Restore', { exact: true }));
  await time('restore it', () => btn('Restore', { exact: true }).click(), () => p.getByText('Backup restored'));
  await time('open the app', async () => { await p.goto('about:blank'); await p.goto(at('')); }, () => p.getByPlaceholder(`Search your ${copies.toLocaleString('en-US')} cards`));
  await time('show all cards', () => p.locator('.wall-head').scrollIntoViewIfNeeded(), () => p.locator('.cell .tile').first());
  await time('select all', async () => { await btn('Select', { exact: true }).click(); await btn(/^Select all/).click(); }, () => p.getByText(`${copies} cards selected`).or(p.getByText(`${copies.toLocaleString('en-US')} cards selected`)));
  await time('open tags for all', () => btn('Tag', { exact: true }).click(), () => p.getByLabel('New tag')); await btn('Close').click();
  await time('pick list, the summary', () => btn('Pick list', { exact: true }).click(), () => btn('Make the list'));
  await time('pick list, the page', () => btn('Make the list').click(), () => p.locator('.pick').first());
  await time('tick one card', () => p.locator('.pick .row').first().locator('button').first().click(), () => p.locator('.pick-found').first());
  await p.goto(at('')); await btn('Decks', { exact: true }).waitFor();
  await time('show 100 decks', () => btn('Decks', { exact: true }).click(), () => p.locator('.deck-tile').last());
  await time('what can I build', () => btn(/^What can I build/).click(), () => p.locator('.build-row').first());
  await time('ten decks at once', async () => { await btn('All at once').click(); for (const b of (await p.locator('.build-pick > button:first-child').all()).slice(0, 10)) await b.click(); }, () => p.getByText(/(^Built together|of these lists|can be built at once)/));
  await time('history', () => p.evaluate(() => { location.hash = '#/history'; }), () => p.getByText(/^Restore/).first());
  await time('statistics', () => p.evaluate(() => { location.hash = '#/stats'; }), () => p.locator('.bar').first());
  // Thirty everyday searches, typed into the real box. The app waits a moment after typing, and that's part of the time.
  await p.goto(at('search')); const box = p.getByRole('searchbox'); await box.waitFor();
  const everyday = ['bolt', 'sol ring', 'elves', 'counter', 'black removal I own', 'red creatures under 3 mana', 't:elf', 'c:u t:instant', 'own', 'dragon', 'o:"draw a card"', 'mv<=2 c:g', 'lands', 'angel', 'artifacts', 'is:foil', 'card draw', 'f:modern c:r', 'goblin', 'zombie', 'r:mythic', 'board wipes', 'ramp', 's:lea', 't:planeswalker', 'green ramp I own', 'forest', 'vampire', 'a:guay', 'blue counterspells'];
  const run = (list) => p.evaluate(async (list) => {
    const input = document.querySelector('input[type=search]'), set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set, frame = () => new Promise(requestAnimationFrame), shown = () => document.querySelector('main .count')?.textContent + (document.querySelector('.results')?.textContent.slice(0, 200) ?? ''), out = [];
    for (const q of list) {
      const before = shown(), t = performance.now(); let seen = t; set.call(input, q); input.dispatchEvent(new Event('input', { bubbles: true }));
      while (shown() === before && performance.now() - t < 3000) await frame();
      await frame(); seen = performance.now(); out.push([q, Math.round(seen - t)]); await new Promise((r) => setTimeout(r, 400));
    }
    return out;
  }, list);
  await run(everyday.slice(0, 5)); const every = await run(everyday), times = every.filter(([, t]) => t < 3000), sorted = times.map((x) => x[1]).sort((a, b) => a - b);
  took['a search, typical'] = sorted[Math.floor(sorted.length / 2)]; took['a search, 95th of 100'] = sorted[Math.ceil(sorted.length * 0.95) - 1];
  if (times.length < every.length) console.log(`Not timed, because the answer looked the same as the one before: ${every.filter(([, t]) => t >= 3000).map(([q]) => q).join(', ')}`);
  for (const [k, v] of Object.entries(took)) console.log(`${String(v).padStart(7)} ms  ${k}`);
  console.log(`Slowest searches: ${[...times].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([q, t]) => `${q} ${t}`).join(', ')}`);
  // On a computer: pick 100 of the 10,000 with the mouse, move them once, and take it back.
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await p.close();
  const desk = await browser.newContext({ viewport: { width: 1440, height: 900 } }), q = (await desk.addInitScript(() => { if (location.protocol === 'http:') localStorage.setItem('mtg-archive-asked', String(Date.now())); }), await desk.newPage()), b = (name, o) => q.getByRole('button', { name, ...o }); q.on('pageerror', (e) => errors.push(e.message)); q.setDefaultTimeout(60000); await desk.route(/scryfall\.io/, (r) => r.abort());
  await q.goto(at('import')); await q.locator('input[type=file]').first().setInputFiles({ name: 'big.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await b('Restore', { exact: true }).click(); await q.getByText('Backup restored').waitFor();
  const kept = () => q.evaluate(() => new Promise((ok) => { const r = indexedDB.open('mtg-archive'); r.onsuccess = () => { const g = r.result.transaction('items').objectStore('items').getAll(); g.onsuccess = () => { r.result.close(); ok(Object.fromEntries(g.result.filter((x) => x.data?.kind === 'entry' && !x.deleted && x.data.qty > 0).map((x) => [x.data.id, [x.data.binder, x.data.qty, x.data.place ?? null]]))); }; }; }));
  const before = await kept(); await q.goto(at('')); await q.locator('.page .tile').first().waitFor();
  const cell = (i) => q.locator(`.page [data-i="${i}"] button`), into = all.binders.find((x) => all.binders.filter((y) => y.name === x.name).length === 1), reach = async (i) => { while (!(await cell(i).count())) { await q.mouse.move(600, 600); await q.mouse.wheel(0, 900); await q.waitForTimeout(60); } };
  await b('Select', { exact: true }).click(); await cell(0).click(); await reach(99); const t0 = performance.now(); await cell(99).click({ modifiers: ['Shift'] }); await q.getByText(/Select all/).waitFor();
  const picked = Number(/([\d,]+) cards? selected/.exec(await q.locator('.select-bar').innerText())[1].replace(/,/g, '')); await q.locator('.select-bar').getByRole('button', { name: 'Move', exact: true }).click(); await q.locator('.sheet').getByRole('button', { name: new RegExp(`^${into.name}(?!\\d)`) }).first().click(); await q.getByText(/^Moved /).waitFor(); const spent = Math.round(performance.now() - t0);
  const after = await kept(), moved = Object.keys(before).filter((id) => after[id]?.[0] !== before[id][0] || !after[id]), sum = (o) => Object.values(o).reduce((n, e) => n + e[1], 0);
  assert.equal(sum(after), sum(before), 'no card is lost or made'); assert.ok(moved.length <= 100 && moved.length > 80, `${moved.length} moved`); assert.ok(moved.every((id) => !after[id] || after[id][0] === into.id), 'all to the binder that was chosen'); const going = moved.reduce((n, id) => n + before[id][1], 0); assert.ok(going <= picked);
  await b('Undo').click(); await q.waitForTimeout(800); assert.deepEqual(await kept(), before, 'undo puts every one back where it was');
  console.log(`On a computer, ${moved.length} of the 100 picked stacks moved in ${spent} ms (the others were there already), and undo put each one back`);
  // Where someone was in a long list survives the window changing size.
  await reach(300); await cell(300).scrollIntoViewIfNeeded(); const there = await cell(300).getAttribute('aria-label'); await cell(300).focus(); for (const width of [390, 1000, 1440]) { await q.setViewportSize({ width, height: 844 }); await q.waitForTimeout(300); const box = await cell(300).boundingBox(); assert.ok(box && box.y > -300 && box.y < 844, `still in sight at ${width}: ${JSON.stringify(box)}`); assert.equal(await cell(300).getAttribute('aria-label'), there); }
  assert.deepEqual(errors, []);
} catch (e) { code = 1; console.log(took); console.error(e.message.slice(0, 900)); await p.screenshot({ path: '/tmp/big-fail.png' }).catch(() => {}); }
await browser.close(); server.kill(); process.exit(code);
