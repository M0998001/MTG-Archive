// Drives the built app in a phone-sized browser, with a sample card set and the Supabase stand-in.
// Run: node test/e2e.mjs [--shots dir] [--webkit] (needs psql and a local Postgres). WebKit is the engine Safari uses.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, devices, webkit } from 'playwright';
import { startMock } from './supabase-mock.mjs';

const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
if (shots) mkdirSync(shots, { recursive: true });
const safari = process.argv.includes('--webkit');
const CLOUD = 54400, APP = 8091;
const run = (...a) => execFileSync('node', a, { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, SUPABASE_URL: `http://127.0.0.1:${CLOUD}`, SUPABASE_KEY: 'sb_publishable_test' } });
run('test/sample.ts', '--write', '/tmp/mtg-sample.json');
run('scripts/build-cards.mjs', '--sample', '/tmp/mtg-sample.json', '--out', '/tmp/mtg-data');
run('scripts/build.mjs');
execFileSync('cp', ['-r', '/tmp/mtg-data', 'dist/data']);
const mock = await startMock(CLOUD);
const server = spawn('node', ['scripts/dev.mjs', '--no-build'], { env: { ...process.env, PORT: String(APP) } });
await new Promise((r) => server.stdout.once('data', r));

const browser = safari ? await webkit.launch() : await chromium.launch({ executablePath: process.env.CHROME || undefined });
const errors = [];
const phone = async (opts = {}) => {
  const { defaultBrowserType: _, ...iphone } = devices['iPhone 14'];
  const ctx = await browser.newContext({ ...iphone, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: 'light', ...opts });
  if (!safari) await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `http://localhost:${APP}` });
  // Pictures come from Scryfall; tests run without it and use the stand-in card faces.
  await ctx.route(/scryfall\.io/, (r) => r.abort());
  const p = await ctx.newPage();
  p.setDefaultTimeout(9000);
  p.on('pageerror', (e) => errors.push(`${p.url()} ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|blocked by|due to access control|Blocked by/.test(m.text())) errors.push(m.text()); });
  await p.goto(`http://localhost:${APP}/`);
  await p.getByRole('navigation').waitFor();
  return p;
};
const shot = async (p, name, full) => { if (shots) { await p.waitForTimeout(350); await p.screenshot({ path: `${shots}/${name}.png`, fullPage: !!full }); } };
const tab = (p, n) => p.getByRole('navigation').getByRole('button', { name: n }).click();
const btn = (p, n, o = {}) => p.getByRole('button', { name: n, ...o });
const toast = (p, t) => p.locator('.toast', { hasText: t }).waitFor();
const steps = [], skipped = [];
class Skip extends Error {}
const step = async (name, f) => { try { await f(); steps.push(name); console.log(`ok   ${name}`); } catch (e) { if (e instanceof Skip) { skipped.push(name); console.log(`skip ${name}: ${e.message}`); return; } console.log(`FAIL ${name}\n${e.message}`); if (shots) await p.screenshot({ path: `${shots}/fail.png` }); await finish(1); } };
async function finish(code) { await browser.close(); server.kill(); await mock.close(); process.exit(code); }

const p = await phone();
const LIST = `Binder Name,Name,Set code,Collector number,Foil,Quantity,Condition,Language
Trades,Lightning Bolt,2XM,129,foil,4,near_mint,en
Trades,Counterspell,ICE,64,normal,2,light_played,en
Trades,Serra Angel,LEA,39,normal,1,played,en
Elves,Llanowar Elves,M10,189,normal,4,near_mint,en
Elves,Elvish Archdruid,FDN,215,foil,1,near_mint,en
Elves,Imperious Perfect,CMR,236,normal,2,near_mint,en
Elves,Beast Whisperer,FDN,98,normal,1,near_mint,ja
Elves,"Lathril, Blade of the Elves",FDN,242,normal,1,near_mint,en
,Sol Ring,CMR,472,normal,3,near_mint,en
,Black Lotus,LEA,232,normal,1,near_mint,en
,Putrefy,CMR,289,normal,2,near_mint,en
,Forest,FDN,280,normal,30,near_mint,en
,Swamp,FDN,280,normal,20,near_mint,en
,Delver of Secrets // Insectile Aberration,ISD,51,normal,4,near_mint,en
,Overgrown Tomb,2XM,400,normal,1,near_mint,en
,Not A Real Card,XXX,1,normal,1,near_mint,en`;

await step('first visit offers ways to start', async () => {
  await p.getByRole('heading', { name: 'Start your archive' }).waitFor();
  await shot(p, '01-welcome');
});
await step('search, filter and open a card', async () => {
  await tab(p, 'Search');
  await shot(p, '02-search-help');
  await p.getByRole('searchbox').fill('lightning bolt');
  await p.locator('.count', { hasText: '2 cards' }).waitFor();
  await p.locator('.tile').first().click();
  await p.getByRole('heading', { name: 'Where it’s legal' }).waitFor();
  assert.equal(await p.locator('.legality li').count(), 14);
  await shot(p, '03-card', true);
});
await step('add a card to the collection, then undo', async () => {
  await btn(p, 'Add to collection').click();
  await btn(p, 'One more').click();
  await p.getByLabel('Finish').selectOption('foil');
  await shot(p, '04-add-sheet');
  await btn(p, 'Add 2 copies').click();
  await toast(p, 'Added 2 Lightning Bolt');
  await p.locator('.card-page .qty', { hasText: '2×' }).waitFor();
  await btn(p, 'Undo').click();
  await p.getByText('You haven’t logged this card yet.').waitFor();
});
await step('filters narrow results and can be removed', async () => {
  await btn(p, 'Back').click();
  assert.equal(await p.getByRole('searchbox').inputValue(), 'lightning bolt', 'search is remembered when coming back');
  await p.getByRole('searchbox').fill('');
  await btn(p, 'Filters').click();
  await btn(p, 'Green', { exact: true }).click();
  await btn(p, 'Creature', { exact: true }).click();
  await p.getByLabel('Mana value, at most').fill('3');
  await shot(p, '05-filters');
  await btn(p, /^Show \d+ results?$/).click();
  await p.locator('.count').waitFor();
  await shot(p, '06-results');
  await btn(p, /Remove filter Creature/).click();
  await btn(p, /Remove filter Mana value 3 or less/).waitFor();
});
await step('import a spreadsheet with binders', async () => {
  await tab(p, 'Collection');
  await btn(p, 'Import a list').click();
  await p.getByLabel('Or paste a list').fill(LIST);
  await p.getByRole('heading', { name: 'Found 77 cards' }).waitFor();
  await p.getByText('1 line didn’t match a card').waitFor();
  await shot(p, '07-import', true);
  await btn(p, 'Import 77 cards').click();
  await p.locator('.divider', { hasText: 'Trades' }).waitFor();
  await shot(p, '08-collection', true);
});
await step('browse a binder, select and move cards', async () => {
  await p.locator('.divider', { hasText: 'Trades' }).click();
  await btn(p, 'Select', { exact: true }).click();
  await btn(p, /Counterspell/).click();
  await btn(p, 'Move', { exact: true }).click();
  await p.locator('.sheet').getByRole('button', { name: 'Elves' }).click();
  await toast(p, 'Moved 2 cards to Elves');
  await p.locator('.count', { hasText: '5 cards' }).waitFor();
  await shot(p, '09-binder');
});
await step('edit a stack', async () => {
  await btn(p, /Serra Angel/).click();
  await btn(p, 'Edit copies').click();
  await p.getByLabel('Condition').selectOption('HP');
  await p.getByLabel('Note').fill('From Grandpa');
  await btn(p, 'Save', { exact: true }).click();
  await toast(p, 'Saved');
});
await step('everything is still there after closing the app', async () => {
  await p.waitForTimeout(300);
  await p.goto(`http://localhost:${APP}/#/`); await p.reload();
  await p.locator('.divider', { hasText: 'Trades' }).waitFor();
  await p.getByText('77 cards').first().waitFor();
  await btn(p, 'All cards').click();
  await p.getByRole('searchbox').fill('cond:hp');
  await p.locator('.count', { hasText: /^1 card$/ }).waitFor();
  await p.getByRole('searchbox').fill('');
});
await step('build a deck with suggestions', async () => {
  await tab(p, 'Decks');
  await btn(p, 'New deck').last().click();
  await p.getByLabel('Name').fill('Elf Party');
  await btn(p, 'Create deck').click();
  await p.getByLabel('Add a card by name').fill('lathril');
  const ADD = /^Add .* to Elf Party/;
  await btn(p, ADD).click();
  await toast(p, 'is your commander');
  for (const n of ['llanowar', 'archdruid', 'perfect']) { await p.getByLabel('Add a card by name').fill(n); await btn(p, ADD).first().click(); await p.locator('.quick-list').getByRole('button', { name: /1 in deck/ }).waitFor(); }
  await p.getByLabel('Add a card by name').fill('');
  await btn(p, 'Suggest').click();
  await p.getByText('Elf creatures').waitFor();
  await shot(p, '10-suggest-owned', true);
  await btn(p, 'Add 36 I own').waitFor(); await btn(p, 'Add all anyway').click();
  await toast(p, 'basic lands');
  await btn(p, 'Cards I don’t', { exact: true }).click(); assert.equal(await p.getByText(/^You own/).count(), 0); await btn(p, 'All legal', { exact: true }).click();
  await btn(p, /^Removal/).click();
  await p.getByRole('heading', { name: 'Removal to add' }).waitFor();
  await btn(p, ADD).first().click();
  await btn(p, /^Removal/).click();
  await shot(p, '11-suggest-all', true);
  await btn(p, 'Cards', { exact: true }).click();
  await shot(p, '12-deck', true);
  await btn(p, 'Stats').first().click();
  await btn(p, 'Draw a test hand').click();
  await shot(p, '13-deck-stats', true);
  await btn(p, /^Legal/).click();
  await p.getByRole('heading', { name: 'Not legal in Commander yet' }).waitFor();
  await shot(p, '14-deck-legal', true);
});
await step('two printings of one card keep their own lines in a deck', async () => {
  await btn(p, 'Cards', { exact: true }).click();
  await p.locator('.deck-group .row', { hasText: 'Forest' }).first().locator('.row-main').click(); await btn(p, /Choose the printing/).click();
  for (let i = 0; i < 25; i++) await p.locator('.sheet').getByRole('button', { name: 'One fewer' }).click();
  await p.locator('.sheet .print-opt', { hasText: 'LEA' }).click();
  assert.equal(await p.locator('.deck-group .row', { hasText: 'Forest' }).count(), 2);
});
await step('one owned copy is not counted for two printings', async () => {
  await tab(p, 'Search'); await p.getByRole('searchbox').fill('!"Lightning Bolt" unique:prints'); await p.locator('.count', { hasText: '4 printings' }).waitFor();
  assert.deepEqual(await p.locator('.tile').evaluateAll((l) => l.map((t) => t.getAttribute('aria-label'))), ['Lightning Bolt, Double Masters 129, 4 copies', 'Lightning Bolt, Magic 2010 146', 'Lightning Bolt, Limited Edition Beta 162', 'Lightning Bolt, Limited Edition Alpha 161']);
});
await step('looking at printings, filters go by the printing, and missing ones can be exported', async () => {
  await btn(p, 'Filters').click(); await p.getByLabel('Your copies').selectOption({ label: 'This printing, owned' }); await btn(p, 'Show 1 result').click();
  await p.locator('.tile').first().waitFor(); assert.match(await p.locator('.tile').first().getAttribute('aria-label'), /Double Masters 129/);
  await btn(p, 'Filters').click(); await p.getByLabel('Your copies').selectOption({ label: 'Any printing, owned' }); await btn(p, 'Show 4 results').click(); await btn(p, /Remove filter Owned/).click();
  await tab(p, 'Stats'); await btn(p, 'Show what’s missing from Double Masters').click(); await p.locator('.count', { hasText: 'printing' }).waitFor();
  assert.ok(!(await p.locator('.tile').evaluateAll((l) => l.map((t) => t.getAttribute('aria-label')))).some((x) => /copies|copy$/.test(x)), 'nothing owned is listed as missing');
  await btn(p, 'Export this list').click(); await shot(p, '24-missing'); await btn(p, /Copy as text/).click(); await toast(p, 'List copied'); await p.getByRole('searchbox').fill('');
});
await step('doubtful scans are checked before they are added', async () => {
  const idOf = async (q, name) => { await p.goto(`http://localhost:${APP}/#/search`); await p.getByRole('searchbox').fill(q); await btn(p, name).click(); return new URLSearchParams(p.url().split('?')[1]).get('p'); };
  const bolt = await idOf('!"Lightning Bolt" unique:prints', /^Lightning Bolt, Magic 2010/), ring = await idOf('!"Sol Ring" s:cmr unique:prints', /^Sol Ring, Commander Legends/);
  await p.evaluate(([bolt, ring]) => localStorage.setItem('mtg-archive-scan-tray:device', JSON.stringify([{ key: 'a', print: bolt, qty: 2, finish: 'nonfoil', sure: false, name: 'Lightning Bolt' }, { key: 'b', print: ring, qty: 1, finish: 'nonfoil', sure: true, picked: true, name: 'Sol Ring' }])), [bolt, ring]);
  await p.reload(); await tab(p, 'Scan'); await p.getByText('2 cards could be another printing').waitFor(); await shot(p, '25-scan-check', true);
  await btn(p, 'Add 1 confirmed').click(); await toast(p, 'Added 1 card');
  await btn(p, 'Check 2 cards').click(); await p.locator('.sheet').getByRole('button', { name: /LEA #161/ }).click(); await shot(p, '26-scan-review'); await btn(p, 'This one', { exact: true }).click();
  await btn(p, 'Add 2 cards').click(); await toast(p, 'Added 2 cards'); await btn(p, 'Undo').click(); await btn(p, 'Add 2 cards').waitFor(); await btn(p, 'Clear').click();
  await tab(p, 'Collection'); await p.getByText('78 cards').first().waitFor();
  await btn(p, 'All cards').click(); await p.getByRole('searchbox').fill('!"Sol Ring"'); await p.locator('.count', { hasText: '4 cards' }).waitFor(); await btn(p, /^Sol Ring/).first().click(); await btn(p, /Edit copies/).click(); await btn(p, 'One fewer').click(); await btn(p, 'Save', { exact: true }).click(); await toast(p, 'Saved');
  await p.getByRole('searchbox').fill(''); await btn(p, 'Binders').click(); await p.getByText('77 cards').first().waitFor();
});
await step('an import that does not quite match waits for a decision', async () => {
  await p.goto(`http://localhost:${APP}/#/import`); await p.getByLabel('Or paste a list').fill('Name,Set code,Collector number,Quantity\nLightning Bolt,M10,999,1\nSol Ring,CMR,472,1');
  await p.getByText('there is no Lightning Bolt numbered 999', { exact: false }).or(p.getByText('There is no Lightning Bolt numbered 999')).waitFor();
  assert.ok(await btn(p, 'Import 2 cards').isDisabled());
  await btn(p, 'Leave them out').click(); assert.ok(await btn(p, 'Import 1 card').isEnabled()); await shot(p, '22-mismatch', true);
  await p.getByLabel('Or paste a list').fill('Name,Set,Collector Number,Foil Quantity\nLightning Bolt,LEA,161,2'); await p.getByText('doesn’t come in foil', { exact: false }).waitFor(); await p.getByText('Lightning Bolt, LEA, #161, foil').waitFor();
  assert.ok(await btn(p, 'Import 2 cards').isDisabled()); await shot(p, '27-finish', true);
});
await step('a saved backup can be checked', async () => {
  await p.goto(`http://localhost:${APP}/#/settings`);
  await p.getByLabel('Backup file to check').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'mtg-archive', version: 1, made: '2026-12-01T00:00:00Z', entries: [], binders: [], decks: [] })) });
  await p.getByText('it holds 0 cards, 0 binders and 0 decks').waitFor();
  const real = await p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('mtg-archive'); r.onsuccess = () => { const q = r.result.transaction('items').objectStore('items').getAll(); q.onsuccess = () => { r.result.close(); const l = q.result.filter((x) => !x.deleted).map((x) => x.data), of = (k) => l.filter((x) => x.kind === k); ok({ app: 'mtg-archive', version: 1, made: '2026-12-01T00:00:00Z', entries: of('entry'), binders: of('binder'), decks: of('deck') }); }; }; }));
  const give = (b) => p.getByLabel('Backup file to check').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(b)) });
  await give(real); await p.getByText('Exact match.').waitFor();
  await give({ ...real, entries: real.entries.map((e) => (e.note ? { ...e, note: 'changed' } : e)) }); await p.getByText('the totals are the same').waitFor(); await p.getByText('1 Serra Angel: note').waitFor(); await shot(p, '23-settings', true);
});
await step('importing the same list twice gives a warning', async () => {
  await p.goto(`http://localhost:${APP}/#/import`); await p.getByLabel('Or paste a list').fill(LIST);
  await p.getByText('You already imported this same list').waitFor(); await p.getByText('from 77 to 154 cards').waitFor();
});
await step('a backup says what it will change, and restoring can be undone', async () => {
  const text = await p.evaluate(() => new Promise((ok, no) => { const r = indexedDB.open('mtg-archive'); r.onerror = no; r.onsuccess = () => { const q = r.result.transaction('items').objectStore('items').getAll(); q.onsuccess = () => { const l = q.result.filter((x) => !x.deleted).map((x) => x.data); ok(JSON.stringify({ app: 'mtg-archive', version: 1, made: '2026-12-01T00:00:00Z', entries: l.filter((x) => x.kind === 'entry').slice(1), binders: l.filter((x) => x.kind === 'binder'), decks: [] })); }; }; }));
  await p.getByLabel('Or paste a list').fill(text);
  await p.getByRole('heading', { name: /^Backup from/ }).waitFor();
  assert.ok(await btn(p, 'Nothing to restore').isDisabled(), 'everything in it is already here');
  await btn(p, 'Replace everything').first().click();
  await p.getByText('These decks will be removed: Elf Party').waitFor();
  await shot(p, '20-restore', true);
  await btn(p, 'Replace everything').last().click(); await toast(p, 'Backup restored');
  await btn(p, 'Undo').click(); await p.getByText('77 cards').first().waitFor();
  await p.goto(`http://localhost:${APP}/#/settings`); await btn(p, /Before restoring a backup/).waitFor();
});
await step('a failed save is impossible to miss and nothing is lost', async () => {
  await p.goto(`http://localhost:${APP}/#/search`); await p.getByRole('searchbox').fill('serra'); await p.getByRole('button', { name: /^Serra Angel/ }).first().click();
  await p.evaluate(() => { window.realPut = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { throw new DOMException('full', 'QuotaExceededError'); }; });
  await btn(p, 'Add to collection').click(); await btn(p, 'Add 1 copy').click();
  const alert = p.getByRole('alert').filter({ hasText: 'aren’t saved on this device' }); await alert.waitFor(); await shot(p, '21-unsaved');
  await p.evaluate(() => { IDBObjectStore.prototype.put = window.realPut; });
  await btn(p, 'Try again').click(); await alert.waitFor({ state: 'detached' });
  await p.reload(); await p.locator('.card-page .qty').first().waitFor(); assert.equal(await p.locator('.card-page .row').count(), 2);
  await p.locator('.card-page .row', { hasText: 'Near mint' }).count();
  await p.locator('.card-page .row').last().locator('.row-main').click(); await btn(p, 'Remove', { exact: true }).click(); await toast(p, 'Removed');
});
await step('a second tab follows along', async () => {
  const t = await p.context().newPage(); t.setDefaultTimeout(9000); await t.goto(`http://localhost:${APP}/#/`);
  await t.getByText('77 cards').first().waitFor().catch(async (e) => { throw new Error(`${e.message}\nFirst tab: ${(await p.locator('body').innerText()).slice(0, 200)}\nSecond tab: ${(await t.locator('body').innerText()).slice(0, 300)}`); });
  await t.goto(`http://localhost:${APP}/#/search`); await t.getByRole('searchbox').fill('sol ring'); await t.getByRole('button', { name: /^Sol Ring/ }).first().click();
  await btn(t, 'Add to collection').click(); await btn(t, 'Add 1 copy').click(); await toast(t, 'Added 1');
  await p.goto(`http://localhost:${APP}/#/`); await p.getByText('78 cards').first().waitFor();
  await btn(t, 'Undo').click(); await p.getByText('77 cards').first().waitFor();
  // Both tabs add a copy to the same stack at the same moment.
  const at = t.url().split('#')[1]; await p.goto(`http://localhost:${APP}/#${at}`);
  for (const x of [p, t]) { await btn(x, 'Add to collection').click(); await btn(x, 'Add 1 copy').waitFor(); }
  await Promise.all([p, t].map((x) => x.evaluate(() => { [...document.querySelectorAll('.sheet button')].find((b) => b.textContent === 'Add 1 copy').click(); })));
  const all = () => p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('mtg-archive'); r.onsuccess = () => { const q = r.result.transaction('items').objectStore('items').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.filter((x) => !x.deleted && x.kind === 'entry').reduce((n, x) => n + x.data.qty, 0)); }; }; }));
  await p.waitForTimeout(400); assert.equal(await all(), 79, 'both copies are stored');
  await btn(t, 'Undo').click(); await btn(p, 'Undo').click(); await p.waitForTimeout(400); assert.equal(await all(), 77); await t.close();
  await p.goto(`http://localhost:${APP}/#/`); await p.getByText('77 cards').first().waitFor();
});
await step('cards logged before this version open unchanged', async () => {
  const o = await phone();
  await o.evaluate(() => new Promise((ok) => { const r = indexedDB.open('mtg-archive'); r.onsuccess = () => { const d = r.result; const from = d.transaction('files').objectStore('files').get('carddb'); from.onsuccess = () => { const w = d.transaction('items', 'readwrite'); const id = '11111111-1111-4111-8111-111111111111';
    w.objectStore('items').put({ id, kind: 'entry', deleted: false, dirty: true, modified: 5, data: { id, kind: 'entry', print: window.OLD_PRINT ?? '', oid: '', qty: 3, finish: 'nonfoil', condition: 'NM', lang: 'en', binder: null, added: 5 } }); w.oncomplete = ok; }; }; }));
  await o.reload(); await o.getByText('3 cards').first().waitFor(); await o.getByText('3 cards can’t be matched to a printing').waitFor();
  await btn(o, 'Review').click(); await btn(o, /3 Unknown card/).waitFor(); await o.context().close();
});
await step('collection statistics', async () => { await tab(p, 'Stats'); await p.getByRole('heading', { name: 'Set progress' }).waitFor(); await shot(p, '15-stats', true); });
await step('the scanner explains itself when there is no camera', async () => { await tab(p, 'Scan'); await p.getByText(/No camera found|camera is turned off/).waitFor(); await shot(p, '16-scan-none'); });

let link;
await step('create an account and upload what was logged before', async () => {
  await p.goto(`http://localhost:${APP}/#/settings`);
  await btn(p, 'Create account').first().click();
  await p.getByText('This device has 77 cards and 1 deck').waitFor();
  await p.getByLabel('Email').fill('me@example.com'); await p.getByLabel('Password').fill('correct horse');
  await shot(p, '17-account', true);
  await p.locator('form').getByRole('button', { name: 'Create account' }).last().click();
  await p.getByText('Synced just now').waitFor();
  assert.equal(await mock.psql("select count(*) from public.records where not deleted and kind='entry'"), '15');
});
await step('share a collection with a live link', async () => {
  await tab(p, 'Collection');
  await btn(p, 'Import, export and share').click();
  await btn(p, /Share collection/).click();
  await p.getByLabel('Your name on the page').fill('Al');
  await btn(p, 'Create link').click();
  link = await p.locator('.share-url').innerText();
  await shot(p, '18-share');
  await btn(p, 'Close').click();
});
await step('a friend opens the link without an account', async () => {
  const f = await phone({ colorScheme: 'dark' });
  // On a slow connection the page can be ready before the cloud settings are.
  await f.route('**/config.json', async (r) => { await new Promise((t) => setTimeout(t, 1200)); await r.continue(); });
  await f.goto(link); await f.reload();
  await f.getByRole('heading', { name: 'Al’s collection' }).waitFor();
  await f.getByText('77 cards').first().waitFor();
  assert.ok(!(await f.content()).includes('Grandpa'));
  await shot(f, '19-shared-dark');
  await f.getByRole('searchbox').fill('t:elf'); await f.locator('.count', { hasText: '9 cards' }).waitFor();
  await tab(f, 'Collection'); await f.getByRole('heading', { name: 'Start your archive' }).waitFor();
  await f.context().close();
});
await step('a second phone gets the same collection, and edits travel both ways', async () => {
  const q = await phone();
  await q.goto(`http://localhost:${APP}/#/settings`);
  await q.getByLabel('Email').fill('me@example.com'); await q.getByLabel('Password').fill('wrong');
  await q.locator('form').getByRole('button', { name: 'Sign in' }).last().click();
  await q.getByText('don’t match an account').waitFor();
  await q.getByLabel('Password').fill('correct horse');
  await q.locator('form').getByRole('button', { name: 'Sign in' }).last().click();
  await q.getByText('Synced just now').waitFor();
  await tab(q, 'Collection'); await q.getByText('77 cards').first().waitFor();
  await tab(q, 'Decks'); await q.getByText('Elf Party').click(); await btn(q, 'Deck options').click(); await btn(q, /Name, format/).click();
  await q.getByRole('textbox', { name: 'Name' }).fill('Elf Parade'); await btn(q, 'Save deck').click();
  await q.waitForTimeout(2500);
  await p.goto(`http://localhost:${APP}/#/settings`); await btn(p, 'Sync now').click(); await p.waitForTimeout(600);
  await tab(p, 'Decks'); await p.getByText('Elf Parade').waitFor();
  // The same card regraded differently on both phones: both answers are kept, and the user picks.
  const regrade = async (x, grade) => { await tab(x, 'Collection'); await btn(x, 'All cards').click(); await x.getByRole('searchbox').fill('Counterspell'); await btn(x, /^Counterspell/).first().click(); await btn(x, 'Edit copies').click(); await x.getByLabel('Condition').selectOption(grade); await btn(x, 'Save', { exact: true }).click(); await toast(x, 'Saved'); };
  await q.context().setOffline(true); await regrade(q, 'DMG'); await regrade(p, 'HP'); await p.waitForTimeout(2200);
  await q.context().setOffline(false); await q.getByText('1 detail was changed differently').waitFor({ timeout: 15000 }); await btn(q, 'Choose').click(); await shot(q, '28-choose');
  await btn(q, 'Heavily played').click(); await q.getByText('changed differently').waitFor({ state: 'detached' }); await q.waitForTimeout(2200);
  assert.equal(await mock.psql("select string_agg(data->>'condition' || coalesce(data->>'clash',''), ',') from public.records where data->>'name' = 'Counterspell' and not deleted"), 'HP');
  await p.goto(`http://localhost:${APP}/#/settings`); await btn(p, 'Sync now').click(); await p.waitForTimeout(600); await tab(p, 'Collection'); await p.getByRole('searchbox').fill(''); await tab(p, 'Decks');
  // Offline edits wait, then go out.
  mock.ctl.down = true;
  await p.getByText('Elf Parade').click(); await btn(p, 'Deck options').click(); await btn(p, 'Duplicate').click(); await toast(p, 'duplicated'); await p.waitForTimeout(2000);
  await p.goto(`http://localhost:${APP}/#/settings`); await p.getByText('having trouble').waitFor();
  mock.ctl.down = false; await btn(p, 'Sync now').click(); await p.getByText('Synced just now').waitFor();
  assert.equal(await mock.psql("select count(*) from public.records where kind='deck'"), '2');
  await q.context().close();
});
await step('an expired sign-in renews itself', async () => {
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('mtg-archive-session')); s.expires = 0; localStorage.setItem('mtg-archive-session', JSON.stringify(s)); });
  const n = mock.ctl.refreshes; await p.reload(); await p.getByText('Synced just now').waitFor(); await p.waitForTimeout(500);
  assert.equal(mock.ctl.refreshes, n + 1, 'exactly one renewal');
});
await step('signing out clears the device but not the account', async () => {
  assert.ok(await p.evaluate(() => { localStorage.setItem(`mtg-archive-scan-tray:${JSON.parse(localStorage.getItem('mtg-archive-session')).userId}`, JSON.stringify([{ key: 'k', print: 'x', qty: 1, finish: 'nonfoil', sure: true }])); return true; }));
  await p.reload(); await btn(p, 'Sign out').click(); await p.getByText('1 scanned card you haven’t added yet').waitFor(); await p.locator('.sheet').getByRole('button', { name: 'Sign out' }).click(); await toast(p, 'Signed out');
  await tab(p, 'Collection'); await p.getByRole('heading', { name: 'Start your archive' }).waitFor();
  assert.equal(await mock.psql("select count(*) from public.records where not deleted and kind='entry'"), '15');
});
await step('a reset link changes only the password', async () => {
  const s = mock.session('me@example.com');
  await p.goto(`http://localhost:${APP}/?r=1#access_token=${s.access_token}&refresh_token=${s.refresh_token}&type=recovery`);
  await p.getByRole('heading', { name: 'Choose a new password' }).waitFor(); await p.getByLabel('New password').fill('battery staple'); await btn(p, 'Save password').click(); await toast(p, 'Password changed');
  await p.locator('form').getByRole('button', { name: 'Sign in' }).last().waitFor();
  assert.equal(await p.evaluate(() => localStorage.getItem('mtg-archive-session')), null);
});
await step('opens and searches with no connection', async () => {
  // The offline helper is switched off on "localhost" so it can't get in the way of development.
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const o = await ctx.newPage(); o.setDefaultTimeout(9000);
  await o.goto(`http://127.0.0.1:${APP}/`); await o.getByRole('navigation').waitFor();
  if (!(await o.evaluate(() => 'serviceWorker' in navigator))) throw new Skip('this test browser has no service workers');
  await o.evaluate(async () => { await navigator.serviceWorker.ready; while (!navigator.serviceWorker.controller) await new Promise((r) => setTimeout(r, 50)); });
  await o.goto(`http://127.0.0.1:${APP}/#/settings`); await o.locator('.format-list li', { hasText: 'Search, collection and decks' }).getByText('Ready').waitFor();
  await ctx.setOffline(true);
  // WebKit's test build can't reload a page while it pretends to be offline. That's the test browser, not the app.
  await o.reload().catch((e) => { if (safari && /internal error/i.test(e.message)) throw new Skip('storage was checked and is ready, but this test browser can’t reload while offline. Check it on an iPhone.'); throw e; });
  await o.getByRole('navigation').waitFor(); await tab(o, 'Search');
  await o.getByRole('searchbox').fill('sol ring'); await o.locator('.count', { hasText: '1 card' }).waitFor();
  await ctx.close();
});
await step('no page is wider than the phone', async () => {
  for (const r of ['', 'search', 'decks', 'stats', 'settings', 'import', 'scan']) { await p.goto(`http://localhost:${APP}/#/${r}`); await p.waitForTimeout(80); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), r); }
});
assert.deepEqual(errors, []);
console.log(`${safari ? 'WebKit' : 'Chrome'}: ${steps.length} steps passed, 0 failed, ${skipped.length} skipped${skipped.length ? ` (${skipped.join('; ')})` : ''}`);
await finish(0);
