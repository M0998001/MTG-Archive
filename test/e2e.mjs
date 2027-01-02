// Drives the built app in a phone-sized browser, with a sample card set and the Supabase stand-in.
// Run: node test/e2e.mjs [--shots dir] [--webkit] (needs psql and a local Postgres). WebKit is the engine Safari uses.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, devices, webkit } from 'playwright';
import { startMock } from './supabase-mock.mjs';

const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
if (shots) mkdirSync(shots, { recursive: true });
const safari = process.argv.includes('--webkit');
const CLOUD = 54400, APP = 8091;
const run = (...a) => execFileSync('node', a, { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, SUPABASE_URL: `http://127.0.0.1:${CLOUD}`, SUPABASE_KEY: 'sb_publishable_test' } });
// Prices copied three hours ago.
run('test/sample.ts', '--write', '/tmp/mtg-sample.json', new Date(Date.now() - 3 * 36e5).toISOString());
run('scripts/build-cards.mjs', '--sample', '/tmp/mtg-sample.json', '--out', '/tmp/mtg-data');
run('scripts/build.mjs');
execFileSync('cp', ['-r', '/tmp/mtg-data', 'dist/data']);
const mock = await startMock(CLOUD);
const server = spawn('node', ['scripts/dev.mjs', '--no-build'], { env: { ...process.env, PORT: String(APP) } });
await new Promise((r) => server.stdout.once('data', r));

const browser = safari ? await webkit.launch() : await chromium.launch({ executablePath: process.env.CHROME || undefined });
const errors = [];
/** @param gallery leave the pictures on, the way the app opens. The other tests read their results from lists. */
const phone = async ({ gallery, offered, ...opts } = {}) => {
  const { defaultBrowserType: _, ...iphone } = devices['iPhone 14'];
  const ctx = await browser.newContext({ ...iphone, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: 'light', ...opts });
  if (!safari) await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `http://localhost:${APP}` });
  // Pictures come from Scryfall; tests run without it and use the stand-in card faces.
  await ctx.route(/scryfall\.io/, (r) => r.abort());
  if (!gallery) await ctx.addInitScript(() => { if (location.protocol === 'http:') for (const [k, v] of [['layout-search', 'list'], ['deck-show', 'list']]) if (!localStorage.getItem(`mtg-archive-pref-${k}`)) localStorage.setItem(`mtg-archive-pref-${k}`, JSON.stringify(v)); });
  // The offer of an account has a step of its own.
  if (!offered) await ctx.addInitScript(() => { if (location.protocol === 'http:') localStorage.setItem('mtg-archive-asked', String(Date.now())); });
  const p = await ctx.newPage();
  p.setDefaultTimeout(9000);
  // When a page is left while it's still loading, WebKit reports each download it cut off, and the engine it stopped, as an error.
  p.on('pageerror', (e) => { if (!safari || !/due to access control checks|^Context is stopped/.test(e.message)) errors.push(`${p.url()} ${e.message}`); });
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|blocked by|due to access control|Blocked by/.test(m.text())) errors.push(m.text()); });
  await p.goto(`http://localhost:${APP}/`);
  await p.getByRole('navigation').first().waitFor();
  return p;
};
const shot = async (p, name, full) => { if (shots) { await p.waitForTimeout(350); await p.screenshot({ path: `${shots}/${name}.png`, fullPage: !!full }); } };
const nav = (p, n) => p.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: n }).click();
/** Wait until a deck with this name is on the device. A reload straight after a tap can come before the save. */
const stored = async (p, name) => { for (let i = 0; i < 60; i++) { if (await p.evaluate((name) => new Promise((ok) => { const r = indexedDB.open('mtg-archive'); r.onsuccess = () => { const q = r.result.transaction('items').objectStore('items').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.some((x) => !x.deleted && x.data?.kind === 'deck' && x.data.name === name)); }; }; }), name)) return; await p.waitForTimeout(50); } throw new Error(`${name} was never saved`); };
/** Go to a part of the app. On a phone, statistics open from the collection. */
const tab = async (p, n) => { if (n !== 'Stats') return nav(p, n); await nav(p, 'Collection'); await p.locator('.header').getByRole('button', { name: 'Stats' }).click(); };
/** Playtest is part of Play. */
const lab = async (p) => { await nav(p, 'Play'); await btn(p, 'Set up a playtest').click(); };
const more = async (p) => { const m = p.locator('.pt-more').first(); if (await m.getAttribute('open') === null) await m.locator('summary').click(); };
/** Open the sheet that puts binders in order. */
const arrange = async () => { await btn(p, 'More for your collection').click(); await btn(p, /^Arrange binders/).click(); };
const btn = (p, n, o = {}) => p.getByRole('button', { name: n, ...o });
const toast = (p, t) => p.locator('.toast', { hasText: t }).waitFor();
const steps = [], skipped = [];
class Skip extends Error {}
/** Starts at the step whose name holds these words, for working on one of the later ones, which stand on their own: E2E_FROM='pick list' node test/e2e.mjs */
let from = process.env.E2E_FROM ?? '';
const step = async (name, f) => { if (from && !name.includes(from)) return; from = ''; try { await f(); steps.push(name); console.log(`ok   ${name}`); } catch (e) { if (e instanceof Skip) { skipped.push(name); console.log(`skip ${name}: ${e.message}`); return; } for (const c of browser.contexts()) for (const g of c.pages()) { console.log('PAGE', g.url(), (await g.locator('body').innerText().catch(()=>'')).slice(0,500).replace(/\n/g,' | ')); } console.log(`FAIL ${name}\n${e.message}`); if (shots) await p.screenshot({ path: `${shots}/fail.png` }); await finish(1); } };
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
  await p.getByRole('heading', { name: 'Every card has a place.' }).waitFor();
  await shot(p, '01-welcome');
});
await step('search, filter and open a card', async () => {
  await tab(p, 'Search');
  await shot(p, '02-search-help');
  await p.getByRole('searchbox').fill('lightning bolt');
  await p.locator('.count', { hasText: '2 cards' }).waitFor();
  await p.locator('.results .row-main').first().click();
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
  await btn(p, /^More filters/).click();
  await p.locator('.sheet').getByRole('button', { name: 'Green', exact: true }).click();
  await btn(p, 'Creature', { exact: true }).click();
  await p.getByLabel('Mana value, at most').fill('3');
  await shot(p, '05-filters');
  await btn(p, /^Show \d+ cards?$/).click();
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
  await p.locator('.album', { hasText: 'Trades' }).waitFor();
  await shot(p, '08-collection', true);
});
await step('browse a binder, select and move cards', async () => {
  await p.locator('.album', { hasText: 'Trades' }).click();
  await btn(p, 'Select', { exact: true }).click();
  await btn(p, /Counterspell/).click();
  await btn(p, 'Move', { exact: true }).click();
  await p.locator('.sheet').getByRole('button', { name: 'Elves' }).click();
  await toast(p, 'Moved 2 cards to Elves');
  await p.locator('.header p', { hasText: '5 cards' }).waitFor();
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
  await p.locator('.album', { hasText: 'Trades' }).waitFor();
  await p.getByPlaceholder('Search your 77 cards').waitFor();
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
  await btn(p, 'Draw a test hand').click(); const hand = () => p.locator('.hand .tile').evaluateAll((l) => l.map((x) => { const r = x.querySelector('.card-img').getBoundingClientRect(); return { name: x.getAttribute('aria-label'), w: Math.round(r.width), h: Math.round(r.height), right: r.right }; }));
  { const l = await hand(); assert.equal(l.length, 7); assert.ok(l.every((x) => Math.abs(x.w - l[0].w) <= 1 && Math.abs(x.h - l[0].h) <= 1 && x.right <= 390), `every card is the same size: ${JSON.stringify(l)}`);
    await p.locator('.hand .tile').first().click(); await btn(p, 'Back').click(); assert.deepEqual((await hand()).map((x) => x.name), l.map((x) => x.name), 'the hand is still there after looking at a card'); }
  // Change the list and the hand goes, because it came from the old one. It comes back if the change is undone, and a new one can be drawn.
  await btn(p, 'Cards', { exact: true }).click(); await p.locator('.deck-group .stepper').last().getByRole('button', { name: 'One fewer' }).click(); await btn(p, 'Stats').first().click(); await p.getByRole('button', { name: 'Draw a test hand' }).waitFor(); assert.equal((await hand()).length, 0);
  await btn(p, 'Cards', { exact: true }).click(); await p.locator('.deck-group .stepper').last().getByRole('button', { name: 'One more' }).click(); await btn(p, 'Stats').first().click(); assert.equal((await hand()).length, 7);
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
  assert.deepEqual(await p.locator('.results .print-line').allInnerTexts(), ['Double Masters #129', 'Magic 2010 #146', 'Limited Edition Beta #162', 'Limited Edition Alpha #161']);
});
await step('looking at printings, filters go by the printing, and missing ones can be exported', async () => {
  await btn(p, /^More filters/).click(); await p.getByLabel('Your copies').selectOption({ label: 'This printing, owned' }); await btn(p, 'Show 1 printing').click();
  await p.locator('.count', { hasText: '1 printing' }).waitFor(); assert.match(await p.locator('.results .row').first().innerText(), /Double Masters #129/);
  await btn(p, /^More filters/).click(); await p.getByLabel('Your copies').selectOption({ label: 'Any printing, owned' }); await btn(p, 'Show 4 printings').click(); await btn(p, /Remove filter Owned/).click();
  await tab(p, 'Stats'); await btn(p, 'Show what’s missing from Double Masters').click(); await p.locator('.count', { hasText: 'printing' }).waitFor();
  assert.equal(await p.locator('.results .qty').count(), 0, 'nothing owned is listed as missing');
  await btn(p, 'Use this list').click(); await shot(p, '24-missing'); await btn(p, /Copy as text/).click(); await toast(p, 'List copied'); await p.getByRole('searchbox').fill('');
});
await step('suggestions come up while typing, and open the right printing or side', async () => {
  const box = p.getByRole('searchbox'), row = (t) => p.locator('.suggest-row', { hasText: t });
  await tab(p, 'Search'); await p.getByRole('heading', { name: 'Explore by purpose' }).waitFor(); assert.equal(await p.locator('.purposes button').count(), 10);
  await box.pressSequentially('light'); await row('Lightning Bolt').first().waitFor(); assert.ok(await p.locator('.suggest-row').count() <= 5); assert.equal(await box.inputValue(), 'light', 'typing is never replaced'); await row('Own 4').waitFor(); await shot(p, '40-suggest');
  await box.fill('M10 146'); await row('Magic 2010 #146').click(); await p.locator('.print-facts', { hasText: 'Magic 2010 #146' }).waitFor(); await btn(p, 'Back').click();
  await box.fill('insectile'); await row('Other side of Delver of Secrets').click(); await btn(p, 'Show front').waitFor(); await btn(p, 'Back').click(); assert.equal(await box.inputValue(), 'insectile');
  await box.fill('black rem'); await row(/^black removal/).click(); assert.equal(await box.inputValue(), 'black removal'); await p.locator('.suggest').waitFor({ state: 'detached' });
});
await step('a purpose, then where to look, then narrower', async () => {
  const box = p.getByRole('searchbox'); await btn(p, 'Clear search').click(); await btn(p, 'Removal', { exact: true }).click();
  await p.locator('.row-why', { hasText: 'Destroy' }).first().waitFor(); const all = await p.locator('.results .row').count(); await shot(p, '41-removal');
  await btn(p, 'My collection').click(); await p.locator('.count', { hasText: '2 cards' }).waitFor(); await p.getByText('6 copies').waitFor(); assert.ok(all > 2);
  await btn(p, 'Damage', { exact: true }).click(); await p.locator('.count', { hasText: '1 card' }).waitFor(); await p.locator('.results .row', { hasText: 'Lightning Bolt' }).waitFor();
  await btn(p, 'Remove filter Removal: damage').click(); await p.getByRole('heading', { name: 'Explore by purpose' }).waitFor(); await btn(p, 'Show everything in my collection').click(); await p.locator('.count', { hasText: '15 cards' }).waitFor();
  await btn(p, 'My decks').click(); await btn(p, 'Show every card in my decks').click(); await p.getByLabel('Deck', { exact: true }).waitFor(); await p.locator('.row-where', { hasText: 'Main deck' }).first().waitFor(); await p.getByText('Not owned').first().waitFor(); await shot(p, '42-decks');
  await btn(p, 'All cards').click(); assert.equal(await box.inputValue(), '');
});
await step('everyday wording becomes conditions that can be taken out', async () => {
  const box = p.getByRole('searchbox'); await box.fill('Black removal I own'); await p.locator('.count', { hasText: '1 card' }).waitFor(); await p.locator('.results .row', { hasText: 'Putrefy' }).waitFor();
  assert.equal(await btn(p, 'My collection').getAttribute('aria-pressed'), 'true', '“I own” says where to look'); await p.keyboard.press('Enter'); await shot(p, '43-phrase');
  await btn(p, 'All cards').click(); assert.equal(await box.inputValue(), 'Black removal'); await btn(p, 'Remove filter Black').click(); assert.equal(await box.inputValue(), 'removal');
  await box.fill('black removel I own'); await p.getByText('doesn’t know the word “removel”').waitFor(); assert.equal(await p.locator('.results').count(), 0); await p.keyboard.press('Enter'); await shot(p, '44-unknown');
  await btn(p, 'Use “removal”').click(); await p.locator('.results .row', { hasText: 'Putrefy' }).waitFor();
  await box.fill('Counterspell'); await p.keyboard.press('Enter'); await btn(p, 'Browse counterspells').click(); await p.locator('.row-why', { hasText: 'Counter' }).first().waitFor();
});
await step('when nothing matches, it says what is in the way and keeps the rest', async () => {
  const box = p.getByRole('searchbox'); await btn(p, 'My collection').click(); await box.fill('red board wipes'); await p.keyboard.press('Enter'); await p.getByRole('heading', { name: 'No owned copies match' }).waitFor();
  await btn(p, /^Without “Board wipes”: 1 card$/).waitFor(); await shot(p, '45-none'); await btn(p, 'Search all cards').click(); await p.getByRole('heading', { name: 'No cards match' }).waitFor(); assert.equal(await box.inputValue(), 'red board wipes');
  await btn(p, /^Without “Red”/).click(); await p.locator('.results .row', { hasText: 'Damnation' }).waitFor(); await btn(p, 'Clear search').click();
});
await step('filters can match all, match any and leave out', async () => {
  await btn(p, /^More filters/).click(); await p.getByLabel('Legal in').selectOption('commander'); await p.getByLabel('Mana value, at most').fill('3');
  await btn(p, 'Match any').click(); for (const n of ['Tokens', 'Mana ramp', 'Card draw']) await p.locator('.sheet').getByRole('button', { name: n, exact: true }).click(); await btn(p, /^Match any \(3\)/).waitFor();
  await btn(p, 'Leave out').click(); await p.locator('.sheet').getByRole('button', { name: 'Land', exact: true }).click(); await p.getByLabel('Any other search term').fill('c:g'); await btn(p, 'Add condition').click(); await shot(p, '46-groups'); await btn(p, /^Show \d+ cards?$/).click();
  const got = await p.locator('.results .row-name b').allInnerTexts(); assert.deepEqual(got, ['Arcane Signet', 'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', 'Night’s Whisper'.replace('’', "'"), 'Sol Ring']); await shot(p, '47-groups-results');
});
await step('a search can be saved, found again, shown as a Smart Binder and deleted, and no card changes', async () => {
  const cards = () => p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('mtg-archive'); r.onsuccess = () => { const q = r.result.transaction('items').objectStore('items').getAll(); q.onsuccess = () => { r.result.close(); ok(JSON.stringify(q.result.filter((x) => x.kind !== 'search').map((x) => [x.id, x.data]))); }; }; }));
  const before = await cards();
  await btn(p, 'Save search').click(); await p.getByLabel('Name', { exact: true }).fill('Cheap helpers'); await p.getByLabel(/Smart Binder/).check(); await btn(p, /Ember/).click(); await shot(p, '48-save'); await btn(p, 'Save', { exact: true }).click(); await toast(p, 'Smart Binder saved');
  await p.getByRole('heading', { name: 'Cheap helpers' }).waitFor(); await p.locator('.count', { hasText: '4 cards' }).waitFor(); await p.waitForTimeout(300);
  await p.reload(); await p.locator('.count', { hasText: '4 cards' }).waitFor();
  await tab(p, 'Collection'); const cover = p.locator('.album', { hasText: 'Cheap helpers' }); await cover.getByText('4 cards now').waitFor(); await shot(p, '49-smart', true); await cover.click();
  await p.getByText('What it looks for').click(); await btn(p, 'Remove left-out filter Land').click(); await btn(p, 'Save changes').click(); await toast(p, 'Search updated'); await btn(p, 'Undo').click(); await p.waitForTimeout(300);
  await btn(p, 'Back').click(); await cover.getByText('4 cards now').waitFor();
  await tab(p, 'Search'); await btn(p, 'Clear search').or(p.getByRole('searchbox')).first().waitFor(); await p.locator('.plain-row', { hasText: 'Cheap helpers' }).or(p.locator('.conditions')).first().waitFor();
  await p.goto(`http://localhost:${APP}/#/searches`); await p.locator('.plain-row', { hasText: 'Cheap helpers' }).click(); await btn(p, 'Search options').click(); await btn(p, /Delete Smart Binder/).click(); await btn(p, 'Delete Smart Binder').last().click(); await toast(p, 'Deleted Cheap helpers');
  assert.equal(await p.locator('.album', { hasText: 'Cheap helpers' }).count(), 0); await p.waitForTimeout(300); assert.equal(await cards(), before);
});
await step('recent searches can be cleared or turned off', async () => {
  await p.goto(`http://localhost:${APP}/#/search`); await p.reload(); await p.getByRole('heading', { name: 'Recent searches' }).waitFor(); await p.locator('.plain-row', { hasText: 'Black removal I own' }).waitFor(); await shot(p, '50-recent', true);
  await btn(p, 'Clear recent searches').click(); await p.getByRole('heading', { name: 'Try a search' }).waitFor(); await btn(p, 'Stop keeping them').click();
  await btn(p, 'Black removal I own').click(); await p.locator('.results .row').first().click(); await btn(p, 'Back').click(); await btn(p, 'Clear search').click(); await p.getByText('Recent searches aren’t being kept.').waitFor(); assert.equal(await p.getByRole('heading', { name: 'Recent searches' }).count(), 0); await btn(p, 'Keep them').click();
});
await step('scanned cards can go to several binders', async () => {
  const idOf = async (q, name) => { await p.goto(`http://localhost:${APP}/#/search`); await p.getByRole('searchbox').fill(q); await p.keyboard.press('Enter'); await p.locator('.count', { hasText: '1 printing' }).waitFor(); await p.locator('.results .row-main', { hasText: name }).first().click(); return new URLSearchParams(p.url().split('?')[1]).get('p'); };
  const ids = [await idOf('M10 146', 'Lightning Bolt'), await idOf('cmr 472', 'Sol Ring'), await idOf('cmr 219', 'Beast Within')], rows = () => p.locator('.tray .row'), sheet = p.locator('.sheet');
  await p.evaluate(([a, b, c]) => localStorage.setItem('mtg-archive-scan-tray:device', JSON.stringify([[a, 'Lightning Bolt', 3], [b, 'Sol Ring', 1], [c, 'Beast Within', 1]].map(([print, name, qty], i) => ({ key: `z${i}`, print, name, qty, finish: 'nonfoil', sure: true, picked: true })))), ids);
  await p.goto(`http://localhost:${APP}/#/scan`); await p.reload(); await rows().first().waitFor(); assert.equal(await rows().count(), 3);
  // Two cards to one binder.
  await btn(p, 'Sort into binders').click(); await rows().filter({ hasText: 'Sol Ring' }).getByRole('button').first().click(); await rows().filter({ hasText: 'Beast Within' }).getByRole('button').first().click(); await p.getByText('2 rows chosen').waitFor(); await btn(p, 'Choose binders').click();
  await sheet.getByLabel('Trades').check(); await sheet.getByLabel('Elves').check(); await p.getByText('Each binder gets its own copy, so 2 scanned cards become 4 logged cards.').waitFor(); await shot(p, '51-binders'); await sheet.getByLabel('Elves').uncheck(); await btn(p, 'Move them').click();
  await p.locator('.tray-group h2', { hasText: 'Trades 2 cards' }).waitFor();
  // One stack divided.
  await rows().filter({ hasText: 'Lightning Bolt' }).getByRole('button').first().click(); await btn(p, /^Goes to Not in a binder/).click(); const step = (n, b) => sheet.getByRole('group', { name: `Copies for ${n}` }).getByRole('button', { name: b });
  for (let i = 0; i < 3; i++) await step('Not in a binder', 'One fewer').click(); await step('Trades', 'One more').click(); await step('Trades', 'One more').click(); await p.getByText('1 copy won’t be logged.').waitFor(); await step('Elves', 'One more').click(); await p.getByText('Every copy has a place.').waitFor(); await shot(p, '52-divide'); await btn(p, 'Use 3 copies').click();
  await p.locator('.tray-group h2', { hasText: 'Elves 1 card' }).waitFor(); await p.locator('.tray-group h2', { hasText: 'Trades 4 cards' }).waitFor(); await shot(p, '53-tray', true);
  await btn(p, 'Add 5 cards').click(); await toast(p, 'Added 5 cards to Trades and Elves'); const undone = btn(p, 'Undo'); await undone.click(); await p.locator('.tray-group').first().waitFor(); assert.equal(await rows().count(), 4); await btn(p, 'Clear').click();
});
await step('the power check gives a score, the bracket rules and the combos behind it', async () => {
  await tab(p, 'Decks'); await p.getByText('Elf Party').click(); await btn(p, 'Power', { exact: true }).click(); await p.getByRole('heading', { name: 'A few more cards first' }).waitFor();
  await p.goto(`http://localhost:${APP}/#/import?to=deck`); await p.getByLabel('Or paste a list').fill('Commander\n1 Lathril, Blade of the Elves\n\nDeck\n20 Forest\n15 Swamp\n1 Demonic Tutor\n1 Sol Ring\n1 Arcane Signet\n1 Kitchen Finks\n1 Elvish Archdruid\n1 Llanowar Elves\n1 Elvish Mystic\n1 Imperious Perfect\n1 Cultivate\n1 Beast Within\n1 Putrefy\n1 Damnation\n1 Harmonize\n1 Beast Whisperer\n1 Craterhoof Behemoth\n50 Relentless Rats'); await p.getByLabel('Deck name').fill('Test of strength'); await btn(p, /^Create deck with/).click();
  await btn(p, 'Power', { exact: true }).click(); await p.locator('.combo', { hasText: 'Kitchen Finks + Elvish Archdruid' }).waitFor(); await p.getByText('1 two-card combo').waitFor(); await p.getByText('1 Game Changer', { exact: true }).waitFor(); await p.getByRole('heading', { name: 'Its cards put it in Bracket 3 or higher' }).waitFor();
  // A combo might be an accident, so the player says whether it's the plan, and the answer stays.
  await p.getByText('It could be Bracket 4').waitFor(); await shot(p, '54-power-ask'); await btn(p, 'Yes, Bracket 4 or higher').click(); await p.getByRole('heading', { name: 'Its cards put it in Bracket 4 or higher' }).waitFor();
  await btn(p, 'No, it’s incidental').click(); await p.getByRole('heading', { name: 'Its cards put it in Bracket 3 or higher' }).waitFor(); assert.equal(await p.getByText('It could be Bracket 4').count(), 0);
  await p.waitForTimeout(300); await p.reload(); await btn(p, 'Power', { exact: true }).click(); await p.locator('.chip[aria-pressed=true]', { hasText: 'No, it’s incidental' }).waitFor();
  await p.locator('.power-score').waitFor(); await p.getByRole('heading', { name: /^Plays like Bracket \d$/ }).waitFor(); await p.getByRole('heading', { name: 'Combos in the deck' }).waitFor(); await p.getByText('What the brackets mean').click(); await p.getByText(/rules of December 14, 2026/).waitFor(); await shot(p, '54-power', true);
  await btn(p, 'Deck options').click(); await btn(p, 'Delete deck').click(); await btn(p, 'Delete deck').last().click(); await toast(p, 'Deleted Test of strength');
});
await step('prices live in their own part, each with its date', async () => {
  await tab(p, 'Collection'); assert.equal(await p.getByText('$').count(), 0, 'no prices outside Value'); await btn(p, 'Stats').first().click(); await btn(p, 'Value', { exact: true }).click();
  await p.getByText(/^TCGplayer market prices, copied/).getByText(/3 hours ago/).waitFor(); await p.getByText('7 cards at market price').or(p.getByText(/cards at market price/)).first().waitFor(); await shot(p, '55-value', true);
  const top = p.locator('.tall-rows .row').first(); assert.match(await top.innerText(), /Black Lotus[\s\S]*\$25,000\.00/); assert.equal(await p.locator('.tall-rows .row', { hasText: 'Serra Angel' }).count(), 0); await p.locator('summary', { hasText: 'with no market price' }).click(); await p.locator('.unpriced li', { hasText: 'Serra Angel' }).getByText('listed from $799.00').waitFor();
  await btn(p, 'My decks').click(); await p.locator('.deck-price', { hasText: 'Elf Party' }).waitFor(); await shot(p, '55-value-decks', true); await btn(p, 'Look up').click(); await p.getByRole('searchbox').fill('sol ring'); await p.locator('.suggest-row').first().click();
  await p.locator('.price-list li', { hasText: 'Commander Legends #472' }).getByText('$1.50').waitFor(); await shot(p, '56-lookup'); await btn(p, 'Check for newer').click(); await toast(p, 'These are the newest there are');
  // Kept for later, with the same date, when there's no connection.
  await p.route(/\/data\//, (r) => r.abort()); await p.reload(); await p.getByText(/3 hours ago/).waitFor(); await p.unroute(/\/data\//);
});
await step('the shelf shows covers, and binders can be pinned, arranged and given another cover', async () => {
  await tab(p, 'Collection'); const names = () => p.locator('.album > b').allInnerTexts().then((l) => l.filter((x) => /Trades|Elves/.test(x)));
  await p.locator('.album').first().waitFor(); assert.deepEqual(await names(), ['Trades', 'Elves']);
  const art = await p.locator('.album').filter({ hasText: /Trades|Elves/ }).locator('i').evaluateAll((l) => Promise.all(l.map((c) => new Promise((ok) => { const m = /url\("(.+?)"\)/.exec(getComputedStyle(c).backgroundImage), i = new Image(); i.onload = () => ok(i.naturalWidth); i.onerror = () => ok(0); i.src = m?.[1] ?? ''; }))));
  assert.deepEqual(art, [1200, 1200], 'cover pictures load');
  await arrange(); await btn(p, 'Pin Elves').click(); await shot(p, '30-arrange'); await btn(p, 'Done').click(); assert.deepEqual(await names(), ['Elves', 'Trades']);
  await arrange(); await btn(p, 'Pin Elves').click(); assert.deepEqual(await names(), ['Trades', 'Elves']); await btn(p, 'Move Elves up').click(); assert.deepEqual(await names(), ['Elves', 'Trades']); await btn(p, 'Move Elves down').click();
  await btn(p, 'List', { exact: true }).click(); await btn(p, 'Done').click(); await p.locator('.divider', { hasText: 'Trades' }).waitFor(); await shot(p, '31-compact', true);
  await arrange(); await btn(p, 'One row').click(); await btn(p, 'Done').click();
  await p.locator('.album', { hasText: 'Trades' }).click(); await btn(p, 'Binder options').click(); await btn(p, /Edit binder/).click();
  await btn(p, /Ember/).click(); await p.getByLabel('Label').fill('Trade'); await shot(p, '32-edit-binder', true); await btn(p, 'Save binder').click(); await toast(p, 'Binder saved');
});
await step('a card can be put in a pocket and found again', async () => {
  await btn(p, /^Lightning Bolt/).first().click(); await btn(p, /Choose its place/).click();
  const sheet = p.locator('.sheet'), pocket = (n) => sheet.getByRole('button', { name: new RegExp(`^Pocket ${n},`) });
  await sheet.getByLabel('Page', { exact: true }).fill('7'); await pocket(5).click(); await btn(p, 'Save this place').click(); await toast(p, '4 copies: Trades, page 7, pocket 5');
  // Reading the place takes no editing, and the card page says it outright.
  await tab(p, 'Search'); await p.getByRole('searchbox').fill('!"Lightning Bolt"'); await btn(p, /^Lightning Bolt/).first().click(); await p.getByText('Trades · Page 7 · Pocket 5').waitFor();
  await btn(p, /Show where these are/).click(); await sheet.getByRole('button', { name: 'Pocket 5, this card is here' }).waitFor(); await shot(p, '33-locate');
  // Move one copy, then take it back.
  await pocket(3).click(); await btn(p, 'Just one copy').click(); await btn(p, 'Move here', { exact: true }).last().click(); await toast(p, 'Lightning Bolt: Trades, page 7, pocket 3'); assert.equal(await p.locator('.card-page .row').count(), 2);
  await btn(p, 'Undo').click(); await p.waitForTimeout(300); assert.equal(await p.locator('.card-page .row').count(), 1);
  // Search results in a list say where the card is.
  await btn(p, 'Back').click(); await p.locator('.row-where', { hasText: 'Trades · Page 7 · Pocket 5' }).waitFor(); await shot(p, '34-search-list'); await btn(p, 'Clear search').click();
});
await step('a half-sorted binder can be filled page by page', async () => {
  await tab(p, 'Collection'); await p.locator('.album', { hasText: 'Trades' }).click(); await btn(p, 'Pages', { exact: true }).click();
  await p.getByText('without a pocket').waitFor(); await p.getByLabel('Page', { exact: true }).fill('7'); await btn(p, /^Pocket 5, holds 4 Lightning Bolt/).waitFor();
  await btn(p, 'Pocket 6, empty').click(); await btn(p, /Serra Angel/).first().click(); await toast(p, 'Serra Angel: page 7, pocket 6'); await shot(p, '35-pages');
  // A pocket that's taken says what's in it before anything is shared.
  await btn(p, /^Pocket 6, holds/).click(); await btn(p, /Serra Angel/).last().click(); await btn(p, /Find or move it/).click();
  const sheet = p.locator('.sheet'); await sheet.getByRole('button', { name: /^Pocket 5,/ }).click(); await p.getByText('Pocket 5 already holds 4 Lightning Bolt').waitFor(); assert.ok(await btn(p, 'Move here', { exact: true }).last().isDisabled()); await shot(p, '36-occupied');
  await btn(p, 'Share this pocket').click(); await btn(p, 'Move here', { exact: true }).last().click(); await p.locator('.pocket-n', { hasText: '5×' }).waitFor(); await btn(p, 'Undo').click(); await btn(p, /^Pocket 6, holds/).waitFor();
  await btn(p, /Show$/).click().catch(() => {}); await btn(p, 'Cards', { exact: true }).click();
});
await step('a goal fills in from owned cards and lists what is missing', async () => {
  await tab(p, 'Collection'); await btn(p, 'Goals', { exact: true }).click(); await btn(p, 'New goal').first().click(); await p.getByLabel('Set', { exact: true }).fill('2xm'); await btn(p, /^Double Masters/).click(); await btn(p, 'One of each printing').click();
  await p.getByText(/^2 of \d+$/).waitFor(); await shot(p, '37-new-goal', true); await btn(p, 'Create goal').click(); await p.getByRole('heading', { name: 'Double Masters' }).waitFor();
  const need = Number(/of (\d+)/.exec(await p.locator('.goal-sum').innerText())[1]); await p.getByText('One of each printing in Double Masters.').waitFor(); assert.equal(await p.locator('.goal-sum ~ .virtual .row').count(), Math.min(need - 2, await p.locator('.goal-sum ~ .virtual .row').count()));
  assert.equal(await p.locator('.row', { hasText: 'Lightning Bolt' }).count(), 0, 'what is owned is not listed as missing'); await shot(p, '38-goal');
  // Looking at a missing card doesn't tick it off. Logging it does.
  await p.locator('.row', { hasText: 'Damnation' }).locator('.row-main').click(); await btn(p, 'Back').click(); await p.getByText(`2 of ${need} collected`).waitFor();
  await p.locator('.row', { hasText: 'Damnation' }).locator('.row-main').click(); await btn(p, 'Add to collection').click(); await btn(p, 'Add 1 copy').click(); await toast(p, 'Added 1 Damnation'); await btn(p, 'Back').click(); await p.getByText(`3 of ${need} collected`).waitFor();
  await btn(p, 'Export the missing list').click(); await btn(p, /Copy as text/).click(); await toast(p, 'List copied');
  await p.locator('.row', { hasText: 'Wrath of God' }).waitFor(); await btn(p, 'Owned', { exact: true }).click(); await p.locator('.row', { hasText: 'Damnation' }).locator('.row-main').click();
  await p.locator('.card-page .row .row-main').click(); await btn(p, 'Remove', { exact: true }).click(); await toast(p, 'Removed');
  await tab(p, 'Collection'); await p.locator('.links button', { hasText: 'Double Masters' }).getByText(`2 / ${need}`).waitFor(); await shot(p, '39-home', true);
});
await step('a goal says when a printing has left the database, and only the user replaces it', async () => {
  await p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('mtg-archive'); r.onsuccess = () => { const t = r.result.transaction('items', 'readwrite'), s = t.objectStore('items'), q = s.getAll(); t.oncomplete = () => { r.result.close(); ok(); }; q.onsuccess = () => {
    const { oid } = q.result.find((x) => x.data?.name === 'Lightning Bolt').data, id = 'aaaaaaaa-0000-4000-8000-00000000000a', lost = (o, print, name, num) => ({ oid: o, print, name, set: 'xyz', num });
    s.put({ id, kind: 'goal', deleted: false, dirty: true, rev: 0, modified: 1, n: 1, data: { id, kind: 'goal', name: 'Old list', added: 1, count: 'prints', variants: false, finish: 'any', list: [lost(oid, 'bbbbbbbb-0000-4000-8000-00000000000b', 'Lightning Bolt', '9'), lost('cccccccc-0000-4000-8000-00000000000c', 'dddddddd-0000-4000-8000-00000000000d', 'Lost Card', '10')] } });
  }; }; }));
  await p.reload(); await p.goto(`http://localhost:${APP}/#/goal/aaaaaaaa-0000-4000-8000-00000000000a`); await p.getByText('0 of 2 collected').waitFor(); await p.getByText('XYZ 10. This card isn’t in the database').waitFor(); await shot(p, '38-goal-lost');
  await btn(p, /^Lightning Bolt XYZ 9/).click(); await shot(p, '38-goal-repair'); await p.locator('.sheet .print-opt').first().click(); await p.getByText(/^Now looking for/).waitFor(); await p.getByText(/of 2 collected/).waitFor();
  await btn(p, 'Goal options').click(); await btn(p, 'Delete goal').click(); await btn(p, 'Delete goal').last().click(); await toast(p, 'Deleted Old list');
});
await step('bars in the statistics open the cards behind them', async () => {
  await tab(p, 'Stats'); const bar = p.getByRole('list', { name: 'Cards by type' }).getByRole('button', { name: /^Creature/ }), n = Number((await bar.locator('.bar-value').innerText()).split(/\s/)[0]);
  await bar.click(); await p.locator('.count', { hasText: `${n} cards` }).waitFor(); await p.getByRole('searchbox').fill('');
});
await step('doubtful scans are checked before they are added', async () => {
  const idOf = async (q, name) => { await p.goto(`http://localhost:${APP}/#/search`); await p.getByRole('searchbox').fill(q); await btn(p, name).click(); return new URLSearchParams(p.url().split('?')[1]).get('p'); };
  const bolt = await idOf('!"Lightning Bolt" unique:prints', /^Lightning Bolt.*Magic 2010/), ring = await idOf('!"Sol Ring" s:cmr unique:prints', /^Sol Ring.*Commander Legends/);
  await p.evaluate(([bolt, ring]) => localStorage.setItem('mtg-archive-scan-tray:device', JSON.stringify([{ key: 'a', print: bolt, qty: 2, finish: 'nonfoil', sure: false, name: 'Lightning Bolt' }, { key: 'b', print: ring, qty: 1, finish: 'nonfoil', sure: true, picked: true, name: 'Sol Ring' }])), [bolt, ring]);
  await p.reload(); await tab(p, 'Scan'); await p.getByText('2 cards could be another printing').waitFor(); await shot(p, '25-scan-check', true);
  await btn(p, 'Add 1 confirmed').click(); await toast(p, 'Added 1 card');
  await btn(p, 'Check 2 cards').click(); await p.locator('.sheet').getByRole('button', { name: /LEA #161/ }).click(); await shot(p, '26-scan-review'); await btn(p, 'This one', { exact: true }).click();
  await btn(p, 'Add 2 cards').click(); await toast(p, 'Added 2 cards'); await btn(p, 'Undo').click(); await btn(p, 'Add 2 cards').waitFor(); await btn(p, 'Clear').click();
  await tab(p, 'Collection'); await p.getByPlaceholder('Search your 78 cards').waitFor();
  await p.getByRole('searchbox').fill('!"Sol Ring"'); await p.locator('.count', { hasText: '4 cards' }).waitFor(); await btn(p, /^Sol Ring/).first().click(); await btn(p, /Edit copies/).click(); await btn(p, 'One fewer').click(); await btn(p, 'Save', { exact: true }).click(); await toast(p, 'Saved');
  await p.getByRole('searchbox').fill(''); await p.getByPlaceholder('Search your 77 cards').waitFor();
});
await step('an import that does not quite match waits for a decision', async () => {
  await p.goto(`http://localhost:${APP}/#/import`); await p.getByLabel('Or paste a list').fill('Name,Set code,Collector number,Quantity\nLightning Bolt,M10,999,1\nSol Ring,CMR,472,1');
  await p.getByText('there is no Lightning Bolt numbered 999', { exact: false }).or(p.getByText('There is no Lightning Bolt numbered 999')).waitFor();
  assert.ok(await btn(p, 'Import 2 cards').isDisabled());
  await btn(p, 'Leave them out').click(); assert.ok(await btn(p, 'Import 1 card').isEnabled()); await shot(p, '22-mismatch', true);
  await p.getByLabel('Or paste a list').fill('Name,Set,Collector Number,Foil Quantity\nLightning Bolt,LEA,161,2'); await p.getByText('doesn’t come in foil', { exact: false }).waitFor(); await p.getByText('Lightning Bolt, LEA, #161, foil').waitFor();
  assert.ok(await btn(p, 'Import 2 cards').isDisabled()); await shot(p, '27-finish', true);
  // A location in the file is used, unless the pocket is taken, which the user hears about first.
  const name = await p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('mtg-archive'); r.onsuccess = () => { const q = r.result.transaction('items').objectStore('items').getAll(); q.onsuccess = () => { r.result.close(); const l = q.result.filter((x) => !x.deleted).map((x) => x.data), e = l.find((x) => x.place?.pocket && x.qty > 0); ok({ ...e.place, binder: l.find((x) => x.id === e.binder).name }); }; }; }));
  await p.getByLabel('Or paste a list').fill(`Name,Set code,Collector number,Quantity,Binder,Page,Side,Pocket\nFireball,LEA,150,1,${name.binder},${name.page},${name.side ?? ''},${name.pocket}`);
  await p.getByText(/1 pocket in the file already holds another card/).waitFor(); assert.ok(await btn(p, 'Import 1 card').isDisabled()); await shot(p, '27-pocket', true); await btn(p, 'Leave the location off').click(); assert.ok(await btn(p, 'Import 1 card').isEnabled());
});
await step('a saved backup can be checked', async () => {
  await p.goto(`http://localhost:${APP}/#/settings`);
  await p.getByLabel('Backup file to check').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'mtg-archive', version: 1, made: '2026-12-01T00:00:00Z', entries: [], binders: [], decks: [] })) });
  await p.getByText('it holds 0 cards, 0 binders and 0 decks').waitFor();
  const real = await p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('mtg-archive'); r.onsuccess = () => { const q = r.result.transaction('items').objectStore('items').getAll(); q.onsuccess = () => { r.result.close(); const l = q.result.filter((x) => !x.deleted).map((x) => x.data), of = (k) => l.filter((x) => x.kind === k); ok({ app: 'mtg-archive', version: 1, made: '2026-12-01T00:00:00Z', entries: of('entry').filter((e) => e.qty > 0), binders: of('binder'), decks: of('deck'), goals: of('goal') }); }; }; }));
  const give = (b) => p.getByLabel('Backup file to check').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(b)) });
  await give(real); await p.getByText('Exact match.').waitFor();
  // And the file the app itself makes, which is what people really have.
  { const [file] = await Promise.all([p.waitForEvent('download'), btn(p, /^Save a full backup/).click()]); const own = JSON.parse(await (await import('node:fs/promises')).readFile(await file.path(), 'utf8')); assert.ok(own.entries.every((e) => e.qty > 0)); await give({ ...real, entries: [], binders: [] }); await p.getByText('it holds 0 cards').first().waitFor(); await give(own); await p.getByText('Exact match.').waitFor(); }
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
  await btn(p, 'Undo').click(); await p.getByPlaceholder('Search your 77 cards').waitFor();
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
  await t.getByPlaceholder('Search your 77 cards').waitFor().catch(async (e) => { throw new Error(`${e.message}\nFirst tab: ${(await p.locator('body').innerText()).slice(0, 200)}\nSecond tab: ${(await t.locator('body').innerText()).slice(0, 300)}`); });
  await t.goto(`http://localhost:${APP}/#/search`); await t.getByRole('searchbox').fill('sol ring'); await t.getByRole('button', { name: /^Sol Ring/ }).first().click();
  await btn(t, 'Add to collection').click(); await btn(t, 'Add 1 copy').click(); await toast(t, 'Added 1');
  await p.goto(`http://localhost:${APP}/#/`); await p.getByPlaceholder('Search your 78 cards').waitFor();
  await btn(t, 'Undo').click(); await p.getByPlaceholder('Search your 77 cards').waitFor();
  // Both tabs add a copy to the same stack at the same moment.
  const at = t.url().split('#')[1]; await p.goto(`http://localhost:${APP}/#${at}`);
  for (const x of [p, t]) { await btn(x, 'Add to collection').click(); await btn(x, 'Add 1 copy').waitFor(); }
  await Promise.all([p, t].map((x) => x.evaluate(() => { [...document.querySelectorAll('.sheet button')].find((b) => b.textContent === 'Add 1 copy').click(); })));
  const all = () => p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('mtg-archive'); r.onsuccess = () => { const q = r.result.transaction('items').objectStore('items').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.filter((x) => !x.deleted && x.kind === 'entry').reduce((n, x) => n + x.data.qty, 0)); }; }; }));
  await p.waitForTimeout(400); assert.equal(await all(), 79, 'both copies are stored');
  await btn(t, 'Undo').click(); await btn(p, 'Undo').click(); await p.waitForTimeout(400); assert.equal(await all(), 77); await t.close();
  await p.goto(`http://localhost:${APP}/#/`); await p.getByPlaceholder('Search your 77 cards').waitFor();
});
await step('two tabs filing, editing and adding at once keep the right number of cards', async () => {
  const t = await p.context().newPage(); t.setDefaultTimeout(9000); const both = [p, t], sheet = (x) => x.locator('.sheet');
  /** What's saved for a card, read from the device rather than the screen: [copies, pocket] for each stack. */
  const saved = (name) => p.evaluate((name) => new Promise((ok) => { const r = indexedDB.open('mtg-archive'); r.onsuccess = () => { const q = r.result.transaction('items').objectStore('items').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.filter((x) => !x.deleted && x.kind === 'entry' && x.data.name === name && x.data.qty).map((x) => [x.data.qty, x.data.place?.pocket ?? 0]).sort()); }; }; }), name);
  /** Click the same button in both tabs together. If one hears from the other first its button may have changed, so it can take another label, or '' for none. */
  const atOnce = (...labels) => Promise.all(both.map((x) => x.evaluate((labels) => { const all = [...document.querySelectorAll('button')]; for (const label of labels) { if (!label) return; const l = all.filter((b) => b.getAttribute('aria-label') === label || b.textContent === label); if (l.length) { l[l.length - 1].click(); return; } } throw new Error(`No “${labels}” among: ${all.slice(-14).map((b) => b.textContent).join(' | ')}`); }, labels)));
  await p.goto(`http://localhost:${APP}/#/search`); await btn(p, 'All cards').click(); await p.getByRole('searchbox').fill('!"Harmonize"'); await btn(p, /^Harmonize/).first().click(); await btn(p, 'Add to collection').click(); await sheet(p).getByRole('button', { name: 'One more' }).click(); await btn(p, 'Add 2 copies').click(); await toast(p, 'Added 2');
  await t.goto(p.url()); await t.reload(); const place = (x) => btn(x, 'Choose where these are kept').click();
  const pick = async (x, pocket, one = true) => { await sheet(x).getByLabel('Binder').selectOption({ label: 'Trades' }); await sheet(x).getByLabel('Page', { exact: true }).fill('20'); await sheet(x).getByRole('button', { name: new RegExp(`^Pocket ${pocket},`) }).click(); if (one) await btn(x, 'Just one copy').click(); };
  // 1. A copy is added while the other tab is choosing a pocket.
  await place(p); await pick(p, 2); await btn(t, 'Add to collection').click(); await btn(t, 'Add 1 copy').click(); await btn(p, 'All 3 copies').waitFor(); await btn(p, 'Save this place').click(); await p.waitForTimeout(300);
  assert.deepEqual(await saved('Harmonize'), [[1, 2], [2, 0]]);
  // 2. Both tabs file one of the two left, at the same moment.
  for (const x of both) await place(x); await pick(p, 5); await pick(t, 6); await atOnce('Save this place'); await p.waitForTimeout(500);
  assert.deepEqual(await saved('Harmonize'), [[1, 2], [1, 5], [1, 6]]); await p.reload(); await t.reload(); await p.getByText('Trades · Page 20 · Pocket 6').waitFor(); for (const x of both) await x.waitForFunction(() => document.querySelectorAll('.card-page .row').length === 3);
  // 3. Copies removed in one tab while the other has them open.
  const row = (x, n) => x.locator('.card-page .row', { hasText: `Pocket ${n}` }).locator('.row-main').click();
  await row(p, 5); await sheet(p).getByLabel('Condition').selectOption('LP'); await sheet(p).getByLabel('Note').fill('from Sam'); await row(t, 5); await btn(t, 'Remove', { exact: true }).click(); await toast(t, 'Removed');
  await p.getByRole('heading', { name: 'These copies were removed' }).waitFor(); await p.getByText('Note: from Sam').waitFor(); await shot(p, '57-removed-elsewhere'); await btn(p, 'Close').last().click(); await p.reload(); await p.locator('.card-page .row').nth(1).waitFor(); assert.deepEqual(await saved('Harmonize'), [[1, 2], [1, 6]]);
  // Moved to another pocket instead: the form shows that first.
  await btn(p, /Show where these are: .*Pocket 6/).click(); await sheet(p).getByRole('button', { name: /^Pocket 8,/ }).click(); await btn(t, /Show where these are: .*Pocket 6/).click(); await sheet(t).getByRole('button', { name: /^Pocket 9,/ }).click(); await btn(t, 'Move here', { exact: true }).last().click(); await toast(t, 'pocket 9');
  await p.getByRole('heading', { name: 'This has changed' }).waitFor(); await shot(p, '58-moved-elsewhere'); await btn(p, 'See where it is').click(); await sheet(p).getByRole('button', { name: 'Pocket 9, this card is here' }).waitFor(); await btn(p, 'Done').click(); assert.deepEqual(await saved('Harmonize'), [[1, 2], [1, 9]]);
  for (const n of [2, 9]) { await row(p, n); await btn(p, 'Remove', { exact: true }).click(); await toast(p, 'Removed'); } assert.deepEqual(await saved('Harmonize'), []);
  // Both tabs edit the same copies, one after the other, from forms opened before either saved. Nothing either of them typed is lost.
  await t.goto(`http://localhost:${APP}/#/`); await p.reload(); await btn(p, 'Add to collection').click(); await sheet(p).getByRole('button', { name: 'One more' }).click(); await btn(p, 'Add 2 copies').click(); await toast(p, 'Added 2'); await t.goto(p.url()); await t.reload();
  const open = (x) => x.locator('.card-page .row .row-main').first().click(), all = () => p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('mtg-archive'); r.onsuccess = () => { const q = r.result.transaction('items').objectStore('items').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.filter((x) => !x.deleted && x.data.name === 'Harmonize' && x.data.kind === 'entry' && x.data.qty).map((x) => x.data)); }; }; }));
  for (const x of both) await open(x); await sheet(t).getByLabel('Condition').selectOption('HP'); await sheet(t).getByLabel('Note').fill('traded'); await btn(t, 'Save', { exact: true }).click(); await toast(t, 'Saved');
  await sheet(p).getByLabel('Condition').selectOption('LP'); await sheet(p).getByLabel('Note').fill('signed'); await p.getByText('Another tab or phone has changed the condition and note').waitFor(); await shot(p, '60-edited-elsewhere'); await btn(p, 'Save', { exact: true }).click(); await toast(p, 'Choose which version is right');
  await p.getByText('signed / traded').or(p.getByText('1 detail was changed differently')).first().waitFor(); await btn(p, 'Choose', { exact: true }).click(); await shot(p, '61-choose-here'); await btn(p, 'Heavily played').click(); await p.waitForTimeout(300);
  { const [e] = await all(); assert.deepEqual([e.note, e.condition, e.clash], ['signed / traded', 'HP', undefined]); }
  // Both answer a question at the same moment, differently: it's asked again, with both answers still there.
  const reload = async () => { for (const x of both) { await x.reload(); await x.locator('.card-page .row').first().waitFor(); } };
  const asleep = async (f) => { for (const x of both) await x.evaluate(() => { BroadcastChannel.prototype.post0 = BroadcastChannel.prototype.postMessage; BroadcastChannel.prototype.postMessage = () => {}; }); await f(); await p.waitForTimeout(500); await reload(); };
  await reload(); for (const x of both) await open(x); await sheet(p).getByRole('button', { name: 'One more' }).click(); for (let i = 0; i < 2; i++) await sheet(t).getByRole('button', { name: 'One more' }).click(); await asleep(() => atOnce('Save'));
  { const [e] = await all(); assert.ok(e.clash?.length === 1 && [3, 4].includes(e.qty)); }
  for (const x of both) await btn(x, 'Choose', { exact: true }).click(); await asleep(() => Promise.all([btn(p, '3 copies').click(), btn(t, '4 copies').click()]));
  { const [e] = await all(); assert.equal(e.clash?.length, 1, 'still a question'); } for (const x of both) await btn(x, 'Choose', { exact: true }).click(); await sheet(p).getByRole('button', { name: '3 copies' }).waitFor(); await sheet(p).getByRole('button', { name: '4 copies' }).waitFor(); await asleep(() => atOnce('3 copies'));
  { const [e] = await all(); assert.deepEqual([e.qty, e.clash], [3, undefined]); }
  // "unsigned" and "signed" are different notes.
  for (const x of both) await open(x); await sheet(t).getByLabel('Note').fill('unsigned'); await btn(t, 'Save', { exact: true }).click(); await toast(t, 'Saved'); await sheet(p).getByLabel('Note').fill('signed'); await btn(p, 'Save', { exact: true }).click(); await toast(p, 'Saved'); await p.waitForTimeout(300); assert.equal((await all())[0].note, 'signed / unsigned');
  await open(p); await sheet(p).getByRole('button', { name: 'One fewer' }).click(); await btn(p, 'Save', { exact: true }).click(); await toast(p, 'Saved'); await p.waitForTimeout(300);
  // Foil in one tab, another printing in the other. Alpha was never made in foil, so it's one card or the other.
  await p.goto(`http://localhost:${APP}/#/search`); await btn(p, 'All cards').click(); await p.getByRole('searchbox').fill('!"Counterspell" s:lea'); await btn(p, /^Counterspell/).first().click(); await btn(p, 'Add to collection').click(); await btn(p, 'Add 1 copy').click(); await toast(p, 'Added 1');
  const at = p.url(), mine = () => p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('mtg-archive'); r.onsuccess = () => { const q = r.result.transaction('items').objectStore('items').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.filter((x) => !x.deleted && x.data.name === 'Counterspell' && x.data.kind === 'entry' && x.data.qty && (x.data.set === 'lea' || x.data.set === 'mh3')).map((x) => x.data)); }; }; }));
  const aRow = (x) => x.locator('.card-page .row', { hasText: /Alpha|Horizons/ }).locator('.row-main').first(); await t.goto(at); await t.reload(); for (const x of both) await aRow(x).click();
  await sheet(p).getByRole('button', { name: /MH3 #303/ }).click(); assert.equal(await sheet(p).getByLabel('Finish').inputValue(), 'foil'); await sheet(t).getByLabel('Condition').selectOption('LP'); await btn(t, 'Save', { exact: true }).click(); await toast(t, 'Saved'); await btn(p, 'Save', { exact: true }).click(); await toast(p, 'Saved'); await p.waitForTimeout(300);
  { const [e] = await mine(); assert.deepEqual([e.set, e.finish, e.condition, e.clash], ['mh3', 'foil', 'LP', undefined], 'a printing brings its own finish'); }
  await aRow(p).click(); await btn(p, 'Remove', { exact: true }).click(); await toast(p, 'Removed');
  // Foil in one tab, Alpha in the other. Alpha was never foil, so the app asks which card it is.
  await p.goto(`http://localhost:${APP}/#/search`); await p.getByRole('searchbox').fill('!"Swords to Plowshares" s:cmr'); await btn(p, /^Swords to Plowshares/).first().click(); await btn(p, 'Add to collection').click(); await btn(p, 'Add 1 copy').click(); await toast(p, 'Added 1'); await t.goto(p.url()); await t.reload(); for (const x of both) await open(x);
  await sheet(p).getByRole('button', { name: /LEA #40/ }).click(); await sheet(t).getByLabel('Finish').selectOption('foil'); await btn(t, 'Save', { exact: true }).click(); await toast(t, 'Saved'); await btn(p, 'Save', { exact: true }).click(); await toast(p, 'Choose which version is right');
  await btn(p, 'Choose', { exact: true }).click(); await sheet(p).getByRole('button', { name: 'Limited Edition Alpha #40, nonfoil' }).waitFor(); await shot(p, '63-which-card'); await sheet(p).getByRole('button', { name: 'Commander Legends #387, foil' }).click(); await p.waitForTimeout(300); assert.equal(await btn(p, 'Choose', { exact: true }).count(), 0);
  await p.reload(); await open(p); assert.equal(await sheet(p).getByLabel('Finish').inputValue(), 'foil'); await btn(p, 'Remove', { exact: true }).click(); await toast(p, 'Removed');
  await p.goto(`http://localhost:${APP}/#/search`); await p.getByRole('searchbox').fill('!"Harmonize"'); await btn(p, /^Harmonize/).first().click(); await t.goto(p.url());
  // One copy taken out in each tab leaves none.
  for (const x of both) { await x.goto(`http://localhost:${APP}/#/`); await x.getByRole('searchbox').fill('Harmonize'); await btn(x, /^Harmonize/).first().click(); await btn(x, 'Remove one copy').waitFor(); }
  await atOnce('Remove one copy', 'Remove from collection'); await p.waitForTimeout(500); assert.equal((await all()).filter((e) => e.qty > 0).length, 0); for (const x of both) { await x.getByRole('searchbox').fill(''); }
  // Four copies filed from three, then the same answer in both tabs.
  await p.goto(`http://localhost:${APP}/#/search`); await btn(p, 'All cards').click(); await p.getByRole('searchbox').fill('!"Harmonize"'); await btn(p, /^Harmonize/).first().click(); await btn(p, 'Add to collection').click(); for (let i = 0; i < 2; i++) await sheet(p).getByRole('button', { name: 'One more' }).click(); await btn(p, 'Add 3 copies').click(); await toast(p, 'Added 3');
  await t.goto(p.url()); await t.reload(); await p.evaluate(() => { window.realPost = BroadcastChannel.prototype.postMessage; }); for (const x of both) await x.evaluate(() => { BroadcastChannel.prototype.postMessage = () => {}; IDBDatabase.prototype.realTx = IDBDatabase.prototype.transaction; });
  // Neither tab hears from the other while they file, as if both were asleep.
  await p.evaluate(() => { IDBDatabase.prototype.transaction = () => { throw new Error('asleep'); }; }); for (const [x, n] of [[p, 3], [t, 4]]) for (let i = 0; i < 2; i++) { await place(x); await pick(x, n); if (i) await btn(x, 'Share this pocket').click(); await btn(x, 'Save this place').click(); await x.waitForTimeout(100); }
  await p.evaluate(() => { IDBDatabase.prototype.transaction = IDBDatabase.prototype.realTx; }); await btn(p, /Try again|Save again/).first().click(); await p.waitForTimeout(500); for (const x of both) await x.reload();
  assert.deepEqual((await all()).map((e) => e.qty).sort(), [-1, 2, 2]); await btn(p, 'Choose', { exact: true }).click(); await btn(t, 'Choose', { exact: true }).click(); await p.getByRole('heading', { name: 'Harmonize: 1 copy too many' }).waitFor(); await shot(p, '62-too-many');
  const which = await sheet(p).getByRole('button', { name: /pocket 3: 1, not 2/ }).evaluate((x) => x.textContent); assert.match(which, /Nonfoil, Near mint, English/); await atOnce(which, ''); await p.waitForTimeout(600);
  assert.deepEqual((await all()).filter((e) => e.qty).map((e) => [e.qty, e.place.pocket]).sort(), [[1, 3], [2, 4]]);
  for (const n of [3, 4]) { await p.reload(); await row(p, n); await btn(p, 'Remove', { exact: true }).click(); await toast(p, 'Removed'); } assert.equal((await all()).filter((e) => e.qty).length, 0);
  // 4. One more of a card for a deck, from each tab.
  await p.goto(`http://localhost:${APP}/#/import?to=deck`); await p.getByLabel('Or paste a list').fill('1 Lightning Bolt\n1 Forest'); await p.getByLabel('Deck name').fill('Both at once'); await btn(p, /^Create deck with/).click(); await p.getByRole('heading', { name: 'Both at once' }).waitFor();
  await t.goto(p.url()); for (const x of both) { await x.getByRole('searchbox').fill('Lightning Bolt'); await btn(x, /^Add Lightning Bolt to Both at once/).first().waitFor(); }
  const name = await btn(p, /^Add Lightning Bolt to Both at once/).first().getAttribute('aria-label'); await atOnce(name, name.replace('1 in deck', '2 in deck')); await p.waitForTimeout(500); await p.reload(); await p.getByRole('searchbox').fill('Lightning Bolt'); await btn(p, /^Add Lightning Bolt to Both at once, 3 in deck/).first().waitFor();
  await p.getByRole('searchbox').fill(''); await btn(p, 'Deck options').click(); await btn(p, 'Delete deck').click(); await btn(p, 'Delete deck').last().click(); await toast(p, 'Deleted'); await t.close();
  // 5. Three binders that could be taken for each other.
  await p.goto(`http://localhost:${APP}/#/import`); await p.getByLabel('Or paste a list').fill(`Quantity,Name,Binder,Binder ID\n1,Forest,Trades (blue),${crypto.randomUUID()}\n2,Forest,Trades (red),${crypto.randomUUID()}\n3,Forest,Trades (blue),${crypto.randomUUID()}`);
  await p.getByText('Use the 3 binders named in the file').waitFor(); await p.getByText('Where the cards will go').click(); assert.deepEqual((await p.locator('.routes li').allInnerTexts()).map((x) => /\d+ cards?/.exec(x)[0]), ['1 card', '2 cards', '3 cards']); await shot(p, '59-routes', true);
  await p.goto(`http://localhost:${APP}/#/`); await p.getByPlaceholder('Search your 77 cards').waitFor();
});
await step('cards logged before this version open unchanged', async () => {
  const o = await phone();
  await o.evaluate(() => new Promise((ok) => { const r = indexedDB.open('mtg-archive'); r.onsuccess = () => { const d = r.result; const from = d.transaction('files').objectStore('files').get('carddb'); from.onsuccess = () => { const w = d.transaction('items', 'readwrite'); const id = '11111111-1111-4111-8111-111111111111';
    w.objectStore('items').put({ id, kind: 'entry', deleted: false, dirty: true, modified: 5, data: { id, kind: 'entry', print: window.OLD_PRINT ?? '', oid: '', qty: 3, finish: 'nonfoil', condition: 'NM', lang: 'en', binder: null, added: 5 } }); w.oncomplete = ok; }; }; }));
  await o.reload(); await o.getByPlaceholder('Search your 3 cards').waitFor(); await o.getByText('3 cards can’t be matched to a printing').waitFor();
  await btn(o, 'Review').click(); await btn(o, /3 Unknown card/).waitFor(); await o.context().close();
});
await step('collection statistics', async () => { await tab(p, 'Stats'); await p.getByRole('heading', { name: 'Set progress' }).waitFor(); await shot(p, '15-stats', true); });
await step('the scanner explains itself when there is no camera', async () => { await tab(p, 'Scan'); await p.getByText(/No camera found|camera is turned off/).waitFor(); await shot(p, '16-scan-none'); });

await step('opening the app offers an account once a day, and it can be put off', async () => {
  const o = await phone({ offered: true }), offer = o.locator('.sheet', { hasText: 'Welcome to Deckhold' }); await offer.waitFor(); await shot(o, '16b-welcome');
  await btn(o, 'Continue without an account').click(); await offer.waitFor({ state: 'detached' }); await o.reload(); await o.getByRole('navigation').first().waitFor(); await o.waitForTimeout(900); assert.equal(await offer.count(), 0, 'not twice in a day');
  await o.evaluate(() => localStorage.setItem('mtg-archive-asked', String(Date.now() - 2 * 864e5))); await o.goto(`http://localhost:${APP}/?n=1#/shared/nothing-here-at-all`); await o.getByText('This link no longer works').waitFor(); assert.equal(await offer.count(), 0, 'a shared page comes first');
  await btn(o, 'Open Deckhold').click(); await offer.waitFor(); await btn(o, 'Close').click(); await offer.waitFor({ state: 'detached' });
  await nav(o, 'Account'); await btn(o, 'Create account').first().waitFor(); await shot(o, '16c-account-tab'); await o.context().close();
});
let link;
await step('create an account and upload what was logged before', async () => {
  await p.goto(`http://localhost:${APP}/#/account`);
  await btn(p, 'Create account').first().click();
  await p.getByText('This device has 77 cards and 1 deck').waitFor();
  await p.getByLabel('Email').fill('me@example.com'); await p.getByLabel('Username').fill('Al'); await p.getByLabel('Password').fill('correct horse');
  await p.locator('form').getByRole('button', { name: 'Create account' }).last().click(); assert.equal(mock.users.size, 0, 'a username that’s too short is refused before anything is made'); await p.getByText('Choose a username with').waitFor(); await p.getByLabel('Username').fill('Alara');
  await shot(p, '17-account', true);
  await p.locator('form').getByRole('button', { name: 'Create account' }).last().click();
  await p.getByText('Synced just now').waitFor();
  assert.equal(await mock.psql("select count(*) from public.records where not deleted and kind='entry' and (data->>'qty')::int > 0"), '15');
});
await step('share a collection with a live link', async () => {
  await tab(p, 'Collection');
  await btn(p, 'More for your collection').click(); await btn(p, /^Sharing/).click(); await btn(p, /^Certain friends, or a link/).click();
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
  assert.ok(!(await f.content()).includes('Grandpa')); assert.ok(!/Page 7|Pocket/.test(await f.content()), 'where cards are kept is never shared');
  await shot(f, '19-shared-dark');
  await f.getByRole('searchbox').fill('t:elf'); await f.locator('.count', { hasText: '9 cards' }).waitFor();
  await tab(f, 'Collection'); await f.getByRole('heading', { name: 'Every card has a place.' }).waitFor();
  await f.context().close();
});
await step('a second phone gets the same collection, and edits travel both ways', async () => {
  const q = await phone({ colorScheme: 'dark' });
  await q.goto(`http://localhost:${APP}/#/account`);
  await q.getByLabel('Email').fill('me@example.com'); await q.getByLabel('Password').fill('wrong');
  await q.locator('form').getByRole('button', { name: 'Sign in' }).last().click();
  await q.getByText('don’t match an account').waitFor();
  await q.getByLabel('Password').fill('correct horse');
  await q.locator('form').getByRole('button', { name: 'Sign in' }).last().click();
  await q.getByText('Synced just now').waitFor();
  await tab(q, 'Collection'); await q.getByPlaceholder('Search your 77 cards').waitFor(); await q.locator('.links button', { hasText: 'Double Masters' }).waitFor(); await q.locator('.album', { hasText: 'Trade' }).first().waitFor(); await shot(q, '40-dark-home', true);
  await q.locator('.links button', { hasText: 'Double Masters' }).click(); await shot(q, '41-dark-goal'); await btn(q, 'Back').click(); await q.locator('.album', { hasText: 'Trade' }).first().click(); await btn(q, /^Lightning Bolt/).first().click(); await btn(q, /Find or move it/).click(); await shot(q, '42-dark-locate'); await btn(q, 'Done').click(); await tab(q, 'Collection');
  await tab(q, 'Decks'); await q.getByText('Elf Party').click(); await btn(q, 'Deck options').click(); await btn(q, /Name, format/).click();
  await q.getByRole('textbox', { name: 'Name' }).fill('Elf Parade'); await btn(q, 'Save deck').click();
  await q.waitForTimeout(2500);
  await p.goto(`http://localhost:${APP}/#/settings`); await btn(p, 'Sync now').click(); await p.waitForTimeout(600);
  await tab(p, 'Decks'); await p.getByText('Elf Parade').waitFor();
  // The same card regraded differently on both phones: both answers are kept, and the user picks.
  const regrade = async (x, grade) => { await tab(x, 'Collection'); await x.getByRole('searchbox').fill('Counterspell'); await btn(x, /^Counterspell/).first().click(); await btn(x, 'Edit copies').click(); await x.getByLabel('Condition').selectOption(grade); await btn(x, 'Save', { exact: true }).click(); await toast(x, 'Saved'); };
  await q.context().setOffline(true); await regrade(q, 'DMG'); await regrade(p, 'HP'); await p.waitForTimeout(2200);
  await q.context().setOffline(false); await q.getByText('1 detail was changed differently').waitFor({ timeout: 15000 }); await btn(q, 'Choose').click(); await shot(q, '28-choose');
  await btn(q, 'Heavily played').click(); await q.getByText('changed differently').waitFor({ state: 'detached' }); await q.waitForTimeout(2200);
  assert.equal(await mock.psql("select string_agg(data->>'condition' || coalesce(data->>'clash',''), ',') from public.records where data->>'name' = 'Counterspell' and not deleted"), 'HP');
  await p.goto(`http://localhost:${APP}/#/settings`); await btn(p, 'Sync now').click(); await p.waitForTimeout(600); await tab(p, 'Collection'); await p.getByRole('searchbox').fill(''); await tab(p, 'Decks');
  // Counted differently on both phones: neither number is dropped, and the two are never added together.
  const recount = async (x, by) => { await tab(x, 'Collection'); await x.getByRole('searchbox').fill('Counterspell'); await btn(x, /^Counterspell/).first().click(); await btn(x, 'Edit copies').click(); for (let i = 0; i < by; i++) await x.locator('.sheet').getByRole('button', { name: 'One more' }).click(); await btn(x, 'Save', { exact: true }).click(); await toast(x, 'Saved'); };
  const held = () => mock.psql("select string_agg(data->>'qty', ',') from public.records where data->>'name' = 'Counterspell' and not deleted"), had = Number(await held());
  await q.context().setOffline(true); await recount(q, 1); await recount(p, 2); await p.waitForTimeout(2200); assert.equal(Number(await held()), had + 2);
  await q.context().setOffline(false); await q.getByText('1 detail was changed differently').waitFor({ timeout: 15000 }); await btn(q, 'Choose').click(); await q.getByRole('heading', { name: 'Counterspell: copies' }).waitFor(); await shot(q, '28-choose-count');
  await btn(q, new RegExp(`^${had + 1} cop`)).click(); await q.getByText('changed differently').waitFor({ state: 'detached' }); await q.waitForTimeout(2200); assert.equal(Number(await held()), had + 1);
  await btn(q, /^Counterspell/).first().click(); await btn(q, 'Remove one copy').click(); await toast(q, 'Now').catch(() => {}); await q.waitForTimeout(2200); assert.equal(Number(await held()), had);
  await p.goto(`http://localhost:${APP}/#/settings`); await btn(p, 'Sync now').click(); await p.waitForTimeout(600); await tab(p, 'Collection'); await p.getByRole('searchbox').fill(''); await tab(p, 'Decks');
  // Offline edits wait, then go out.
  mock.ctl.down = true;
  await p.getByText('Elf Parade').click(); await btn(p, 'Deck options').click(); await btn(p, 'Duplicate').click(); await toast(p, 'duplicated'); await p.waitForTimeout(2000);
  await p.goto(`http://localhost:${APP}/#/account`); await p.getByText('having trouble').waitFor();
  mock.ctl.down = false; await p.goto(`http://localhost:${APP}/#/settings`); await btn(p, 'Sync now').click(); await p.getByText('Synced just now').waitFor(); await p.goto(`http://localhost:${APP}/#/account`);
  assert.equal(await mock.psql("select count(*) from public.records where kind='deck' and not deleted"), '2');
  await q.context().close();
});
await step('two people become friends and share with each other', async () => {
  const f = await phone(); const kept = async (who) => JSON.parse(await mock.psql(`select coalesce(json_agg(kind || ':' || (friend is null) order by kind), '[]') from public.grants where user_id = '${mock.users.get(who).id}'`));
  // Bo opens Alara's invite link with no account yet. Her name is taken, so Bo picks another.
  await f.goto(`http://localhost:${APP}/#/add/Alara`); await f.getByText('Alara invited you').waitFor(); await f.getByLabel('Email').fill('bo@example.com'); await f.getByLabel('Password').fill('correct horse');
  const join = f.locator('form').getByRole('button', { name: 'Create account' }).last(); await f.getByLabel('Username').fill('ALARA'); await join.click(); await f.getByText('That username is taken').waitFor(); assert.equal(mock.users.size, 1);
  await f.getByLabel('Username').fill('Bo_Dega'); await shot(f, '63-invited', true); await join.click();
  await f.locator('.me b', { hasText: 'Bo_Dega' }).waitFor(); assert.equal(await f.getByLabel('Add a friend by username').inputValue(), 'Alara');
  await btn(f, 'Send request').click(); await toast(f, 'Request sent to Alara'); await btn(f, 'Cancel request to Alara').waitFor();
  await f.getByLabel('Add a friend by username').fill('nobody_at_all'); await btn(f, 'Send request').click(); await f.getByText('Nobody can be added by that username').waitFor();
  // Nothing is visible while the request waits.
  await p.reload(); await p.getByText('Synced just now').waitFor(); await btn(p, 'Account, 1 waiting').waitFor(); await p.getByText('Waiting for your answer').waitFor(); await shot(p, '64-request'); await btn(p, 'Accept Bo_Dega').click(); await p.getByRole('heading', { name: 'Friends', exact: true }).waitFor(); await btn(p, /^Bo_Dega Not sharing anything yet/).click(); await p.getByText('Bo_Dega isn’t sharing anything').waitFor(); await btn(p, 'Back').click(); await btn(p, /^Bo_Dega/).waitFor();
  // A deck for Bo alone.
  await tab(p, 'Decks'); await p.getByText('Elf Parade', { exact: true }).click(); await btn(p, 'Share deck').click(); await p.getByLabel('Bo_Dega').check(); await shot(p, '65-share-friends'); await btn(p, 'Save who can see it').click(); await toast(p, 'Shared'); await btn(p, 'Close').click();
  assert.deepEqual(await kept('me@example.com'), ['deck:false']);
  await f.goto(`http://localhost:${APP}/#/friends`); await btn(f, /^Alara Sharing 1 deck/).waitFor(); await shot(f, '66-friend-list'); await btn(f, /^Alara/).click(); await btn(f, /^Elf Parade/).waitFor(); assert.equal(await btn(f, /^Whole collection/).count(), 0); await shot(f, '66-friends', true);
  await btn(f, /^Elf Parade/).click(); await f.getByText('Shared by Alara').waitFor(); await shot(f, '67-friend-deck'); await btn(f, 'Save a copy to my decks').click(); await toast(f, 'Saved to your decks');
  // The whole collection for every friend, seen without notes or places, then taken back while Bo is looking.
  await tab(p, 'Collection'); await btn(p, 'More for your collection').click(); await btn(p, /^Sharing/).click(); await btn(p, /^Certain friends, or a link/).click(); await p.getByLabel(/^All friends/).check(); await btn(p, 'Save who can see it').click(); await toast(p, 'Shared'); await btn(p, 'Close').click();
  await f.goto(`http://localhost:${APP}/#/friends`); await f.reload(); await btn(f, /^Alara Sharing their collection/).click(); await btn(f, /^Whole collection/).click(); await f.getByRole('heading', { name: 'Alara’s collection' }).waitFor(); await f.getByText(/7\d cards/).first().waitFor(); assert.ok(!/Grandpa|Pocket|me@example/.test(await f.content())); const there = f.url();
  await p.goto(`http://localhost:${APP}/#/friends`); await p.reload(); await btn(p, /^Who can see your cards Your collection is public/).click(); await p.getByRole('heading', { name: 'Links' }).waitFor(); await shot(p, '72-sharing', true); await btn(p, 'Private', { exact: true }).click(); await toast(p, 'Your collection is private');
  await f.reload(); await f.getByText('This isn’t shared with you now').waitFor(); assert.equal(f.url(), there);
  // Private, public and trade. Bo wants three cards Alara has: one in a private binder, one loose, one she puts up for trade.
  await f.goto(`http://localhost:${APP}/#/wants`); await f.getByText('What are you looking for?').waitFor(); await f.getByPlaceholder('Add a card you want').fill('lightning bol'); await f.locator('.suggest-row', { hasText: 'Lightning Bolt' }).first().click(); await toast(f, 'Lightning Bolt is on your wants');
  await btn(f, 'Paste a list').click(); await f.getByLabel('Cards you want').fill('2 Counterspell\nImperious Perfect\nNot A Real Card'); await f.getByText('Not recognized, so not added: Not A Real Card').waitFor(); await btn(f, 'Add 3 cards').click(); await f.getByText('3 cards wanted. No friend is showing any of them yet.').waitFor(); await shot(f, '68-wants', true);
  const theirs = async (n) => { await f.waitForTimeout(400); await f.reload(); await f.getByText(n ? `Friends have ${n} of them` : 'No friend is showing any').waitFor(); };
  await p.goto(`http://localhost:${APP}/#/`); await btn(p, /^Private.*Who can see/).click(); await btn(p, 'New trade binder').click(); await p.getByRole('heading', { name: 'Trade binder' }).waitFor(); const box = p.url().split('binder/')[1];
  await p.goto(`http://localhost:${APP}/#/import?to=binder:${box}`); await p.getByLabel('Or paste a list').fill('2 Lightning Bolt'); await btn(p, /^Add 2 cards|^Import 2 cards/).click(); await toast(p, 'Imported 2 cards'); await p.goto(`http://localhost:${APP}/#/settings`); await btn(p, 'Sync now').click(); await p.waitForTimeout(900);
  await theirs(1); await f.getByText(/Alara has .*up for trade in Trade binder/).waitFor(); await shot(f, '69-match', true);
  // Both of them see it, on the wants page and on the card.
  await p.goto(`http://localhost:${APP}/#/account`); await p.reload(); await btn(p, /^Wants.*They want 1 card you have/).click(); await btn(p, 'Friends want (1)').click(); await p.getByText('Bo_Dega wants 1').waitFor(); await shot(p, '70-friends-want', true); await btn(p, /^Lightning Bolt/).click(); await p.getByText('Bo_Dega wants 1.').waitFor(); await shot(p, '71-card-wanted', true);
  await p.goto(`http://localhost:${APP}/#/`); await btn(p, /^Private.*Who can see/).click(); await btn(p, 'Public to friends', { exact: true }).click(); await toast(p, 'Your friends can see your collection'); await p.goto(`http://localhost:${APP}/#/`); await btn(p, /^Public.*Who can see/).waitFor();
  await theirs(3); await p.goto(`http://localhost:${APP}/#/binder/${box}`); await btn(p, 'Binder options').click(); await btn(p, /^Who can see it/).click(); await p.getByLabel('Who can see it').selectOption('private'); await toast(p, 'Trade binder: private'); await btn(p, 'Close').click(); await p.goto(`http://localhost:${APP}/#/settings`); await btn(p, 'Sync now').click(); await p.waitForTimeout(900);
  await f.goto(`http://localhost:${APP}/#/friends`); await f.reload(); await btn(f, /^Alara Sharing their collection/).click(); await btn(f, /^Whole collection/).click(); await f.getByRole('heading', { name: 'Alara’s collection' }).waitFor(); await f.getByLabel('Binder').waitFor(); assert.ok(!/Trade binder/.test(await f.content()), 'a private binder stays out of a public collection');
  await p.goto(`http://localhost:${APP}/#/sharing`); await btn(p, 'Private', { exact: true }).click(); await toast(p, 'Your collection is private');
  await p.goto(`http://localhost:${APP}/#/binder/${box}`); await btn(p, 'Binder options').click(); await btn(p, 'Delete binder').click(); await btn(p, 'Delete the binder and its cards').click(); await btn(p, /^Delete 2 cards/).click(); await p.goto(`http://localhost:${APP}/#/account`); await p.getByRole('heading', { name: 'Sharing' }).waitFor();
  // Renaming, then parting ways.
  await p.goto(`http://localhost:${APP}/#/settings`); await btn(p, 'Change username').click(); await p.getByLabel('New username').fill('Alara_B'); await btn(p, 'Save username').click(); await p.locator('.account-settings b', { hasText: 'Alara_B' }).waitFor();
  await f.goto(`http://localhost:${APP}/#/friends`); await f.reload(); await btn(f, /^Alara_B/).click(); await f.getByRole('heading', { name: 'Alara_B' }).waitFor(); await btn(f, 'Options for Alara_B').click(); await btn(f, 'Remove friend').click(); await btn(f, 'Remove friend').last().click(); await toast(f, 'was removed'); await f.getByText('No friends here yet').waitFor();
  assert.deepEqual(await kept('me@example.com'), []); assert.equal(await mock.psql("select count(*) from public.records where kind='deck' and not deleted and user_id <> (select id from auth.users where email = 'me@example.com')"), '1', 'the copy Bo saved is Bo’s to keep');
  await f.context().close(); await p.goto(`http://localhost:${APP}/#/account`); await p.getByText('Synced just now').waitFor();
});
await step('a life counter needs no account', async () => {
  const q = await phone(); await nav(q, 'Play'); await q.getByText('Sign in to use playgroups').waitFor(); await shot(q, '138-play-guest', true); await btn(q, 'Start a life counter').click(); await btn(q.getByRole('group', { name: 'How many players' }), '3').click(); await q.locator('summary', { hasText: 'Names' }).click(); await q.getByLabel('Player 2').fill('Zoe'); await shot(q, '138-quick', true); await btn(q, 'Start', { exact: true }).click();
  await btn(q, 'Zoe loses 1 life').click(); await q.reload(); assert.equal(await q.getByLabel('Zoe’s life').innerText(), '39', 'it survives a reload'); await btn(q, 'Game menu').click(); await btn(q, /^Leave the table/).click(); await q.getByText('Player 1 at 40, Zoe at 39, Player 3 at 40').waitFor(); await btn(q, 'Back to the game').click(); await btn(q, 'Game menu').click(); await btn(q, 'Finish this game').click(); await btn(q, 'Finish without reporting').click(); await btn(q, 'Start a life counter').waitFor(); await q.context().close();
});
await step('a playgroup reports games and keeps the score', async () => {
  const at = (x) => `http://localhost:${APP}/#/${x}`, joinUp = async (f, name) => { await btn(f, 'Create account').first().click(); await f.getByLabel('Email').fill(`${name}@example.com`); await f.getByLabel('Username').fill(name); await f.getByLabel('Password').fill('correct horse'); await f.locator('form').getByRole('button', { name: 'Create account' }).last().click(); await f.locator('.me b', { hasText: name }).waitFor(); };
  const f = await phone(); await f.goto(at('account')); await joinUp(f, 'Cyrus'); const id = (e) => mock.users.get(e).id;
  await mock.psql(`insert into public.friends (asker, asked, accepted) values ('${id('me@example.com')}', '${id('Cyrus@example.com')}', now())`);
  // Made by one person, with a friend invited.
  await p.goto(at('play')); await p.waitForTimeout(500); await p.reload(); await p.getByRole('heading', { name: 'Playgroups' }).waitFor(); await shot(p, '139-play', true); await btn(p, 'New playgroup').click(); await p.getByLabel('Name', { exact: true }).fill('Friday night'); await p.getByLabel('Cyrus').check(); await shot(p, '140-new-group'); await btn(p, 'Create playgroup').click();
  await p.getByRole('heading', { name: 'Friday night' }).waitFor(); await p.getByText('No games yet').waitFor(); await shot(p, '141-empty-group'); const group = p.url().split('/').pop();
  await f.reload(); await btn(f, 'Play, 1 waiting').click(); await shot(f, '142-invited-group'); await btn(f, 'Join Friday night').click(); await f.getByRole('heading', { name: 'Friday night' }).waitFor(); await f.getByText('2 people, 0 games').waitFor();
  // Someone with only the link makes an account and joins.
  const code = await mock.psql('select code from public.playgroups'), g = await phone(); await g.goto(at(`join/${code}`)); await g.getByText('You’re invited to Friday night').waitFor(); await joinUp(g, 'Dee_Dee'); await btn(g, 'Join Friday night').click(); await g.getByText('3 people, 0 games').waitFor();
  await btn(g, 'People').click(); await g.getByText('Owner').waitFor(); assert.ok(!(await g.content()).includes('@example.com')); await shot(g, '143-people'); await g.context().close();
  // An evening is planned by one, answered by another, moved, and called off.
  await btn(p, 'Plan a game night').click(); await p.getByLabel('Where').fill('Alara’s place'); await p.getByLabel('Note').fill('Bring snacks'); await shot(p, '156-plan'); await btn(p, 'Plan it').click(); await toast(p, 'Planned for'); await p.getByText('Alara’s place').waitFor();
  await f.goto(at('play')); await f.reload(); await f.getByText(/ at 7:00.*are you coming\?/).waitFor(); await btn(f, 'Play, 1 waiting').waitFor(); await btn(f, /^Friday night/).click(); await btn(f, 'Maybe').click(); await f.locator('.answers div', { hasText: 'Maybe' }).getByText('you').waitFor(); await btn(f, 'I’m coming').click(); await f.locator('.answers div', { hasText: 'Coming' }).getByText('you, Alara_B').waitFor(); assert.equal(await btn(f, 'Change', { exact: true }).count(), 0); await shot(f, '157-night', true);
  { const file = f.waitForEvent('download'); await f.evaluate(() => { navigator.canShare = () => false; }); await btn(f, 'Add to calendar').click(); assert.match(await (await import('node:fs/promises')).readFile(await (await file).path(), 'utf8'), /BEGIN:VEVENT[^]*SUMMARY:Magic with Friday night\r\nLOCATION:Alara’s place/); }
  await p.reload(); await p.locator('.answers div', { hasText: 'Coming' }).getByText('you, Cyrus').waitFor(); await btn(p, 'Change', { exact: true }).click(); await p.getByLabel('Time').fill('18:30'); await p.getByText('everyone else is asked again').waitFor(); await btn(p, 'Save changes').click(); await toast(p, 'Game night changed'); await p.locator('.answers div', { hasText: 'No answer' }).getByText('Cyrus').waitFor();
  await btn(p, 'Change', { exact: true }).click(); await btn(p, 'Call it off').click(); await p.getByText('Only people with notifications turned on').waitFor(); await btn(p, 'Call it off').last().click(); await toast(p, 'called off'); await p.locator('.night').waitFor({ state: 'detached' }); await f.goto(at(`group/${group}`));
  // Reporting afterward, with a guest and a deck each.
  await p.route(/rpc\/my_people/, async (r) => { await new Promise((k) => setTimeout(k, 900)); await r.continue(); }); await p.evaluate(() => localStorage.removeItem('mtg-archive-groups')); await p.reload(); await p.getByText('3 people, 0 games').waitFor(); await btn(p, 'Report a game').click(); await btn(p, /^Deck for Alara_B/).waitFor(); await p.unroute(/rpc\/my_people/); await btn(p, 'Report game').click(); await p.getByText('Choose at least two players').waitFor();
  const who = p.getByRole('group', { name: 'Who played' }), won = p.getByRole('group', { name: 'Who won' }), sheet = p.locator('.sheet'); await btn(who, 'Cyrus').click(); await btn(who, 'Dee_Dee').click(); await btn(who, 'Add a guest').click(); await p.getByLabel('Name', { exact: true }).fill('Gus'); await btn(p, 'Add Gus').click();
  await btn(p, /^Deck for Alara_B/).click(); await btn(sheet, /^Elf Parade Lathril/).click(); await btn(p, 'Deck for Alara_B: Elf Parade').waitFor(); await btn(p, /^Deck for Cyrus/).click(); await sheet.getByPlaceholder('Find a commander').fill('Tymna'); await shot(p, '144-deck-sheet'); await sheet.locator('.suggest-row', { hasText: 'Tymna the Weaver' }).click(); await btn(sheet, /^Use /).click();
  await btn(p, 'Move Gus up').click(); await btn(p, 'Report game').click(); await p.getByText('Choose who won, or a draw').waitFor(); await btn(won, 'Alara_B').click(); await p.getByLabel('Turns').fill('9'); await p.getByLabel('Minutes').fill('80'); await p.getByLabel('How it was won').selectOption('combat'); await p.getByLabel('Who knocked out Gus').selectOption({ label: 'Alara_B' }); await p.getByLabel('Note').fill('Elves everywhere'); await shot(p, '145-report', true); await btn(p, 'Report game').click(); await toast(p, 'Game reported');
  await p.getByText('3 people, 1 game').waitFor(); await p.locator('.standings li').first().getByText('Alara_B').waitFor(); assert.equal(await p.locator('.standings li').count(), 4);
  assert.equal(await mock.psql('select string_agg(coalesce(guest, \'-\') || won || coalesce(out_by::text, \'\'), \',\' order by seat) from public.playgroup_seats'), '-true,-false,Gusfalse1,-false');
  // The life counter, on somebody else's phone. It counts, survives a reload and fills in the report.
  await f.goto(at(`table/${group}`)); await btn(f, 'Same table as last time').click(); await btn(f, 'Take Gus out').click(); await btn(f, 'Take Dee_Dee out').click(); await shot(f, '146-setup', true); await btn(f, 'Start', { exact: true }).click(); const life = (n) => f.getByLabel(`${n}’s life`); await life('Cyrus').waitFor(); assert.equal(await f.getByRole('navigation', { name: 'Main' }).count(), 0);
  await btn(f, 'Alara_B loses 1 life').click(); await btn(f, 'Alara_B loses 1 life').click(); await btn(f, 'Cyrus gains 1 life').click(); assert.deepEqual([await life('Alara_B').innerText(), await life('Cyrus').innerText()], ['38', '41']);
  const box = await btn(f, 'Alara_B loses 1 life').boundingBox(); await f.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await f.mouse.down(); await f.waitForTimeout(800); await f.mouse.up(); assert.equal(await life('Alara_B').innerText(), '28', 'holding takes ten');
  await btn(f, 'Pass turn').click(); await btn(f, 'Pass turn').click(); await f.getByText('Round 2, Alara_B’s turn').waitFor(); await f.reload(); await life('Alara_B').waitFor(); assert.equal(await life('Alara_B').innerText(), '28'); await shot(f, '147-counter');
  await btn(f, 'Damage and poison for Alara_B').click(); const cd = f.locator('.sheet').getByRole('group', { name: /^Commander damage from/ }).getByRole('button', { name: 'One more' }); for (let k = 0; k < 21; k++) await cd.click(); await f.getByText('Out at 10').waitFor(); await shot(f, '148-damage'); await btn(f, 'Close').click();
  await f.getByText('Cyrus is the last one standing').waitFor(); assert.equal(await life('Alara_B').innerText(), '7'); await shot(f, '149-over');
  // With no connection the report waits on this device, then goes by itself.
  await f.context().setOffline(true); await btn(f, 'Report', { exact: true }).click(); await btn(f.getByRole('group', { name: 'Who won' }), 'Cyrus').and(f.locator('[aria-pressed="true"]')).waitFor(); assert.equal(await f.getByLabel('How it was won').inputValue(), 'commander'); await btn(f, 'Report game').click(); await toast(f, 'Saved here'); await f.getByText('will be sent when you’re online').waitFor(); await shot(f, '150-waiting');
  await f.context().setOffline(false); for (let k = 0; k < 40 && (await mock.psql('select count(*) from public.playgroup_games')) !== '2'; k++) await f.waitForTimeout(150); assert.equal(await mock.psql('select count(*) from public.playgroup_games'), '2'); await f.reload(); await f.getByText('3 people, 2 games').waitFor(); assert.equal(await f.getByText('will be sent').count(), 0);
  // Everyone sees the same numbers. Only the reporter and the owner can change a game.
  await btn(f, 'Games', { exact: true }).click(); await f.locator('.games li').nth(1).getByRole('button').click(); await f.getByText('Elves everywhere').waitFor(); await f.getByText('Reported by Alara_B').waitFor(); assert.equal(await btn(f, 'Correct it').count(), 0); await shot(f, '151-game'); await btn(f, 'Close').click();
  await p.reload(); await p.getByText('3 people, 2 games').waitFor(); await shot(p, '152-standings'); await p.locator('.standings li', { hasText: 'Cyrus' }).getByRole('button').click(); await p.locator('.sheet').getByText('1 of 2').first().waitFor(); await shot(p, '153-player'); await btn(p, 'Close').click();
  await btn(p, 'Stats', { exact: true }).click(); await p.getByRole('heading', { name: 'How games are won' }).waitFor(); await p.getByText('80 minutes').waitFor(); await shot(p, '154-group-stats', true); await btn(p, 'Games', { exact: true }).click(); await shot(p, '155-games');
  await p.locator('.games li').first().getByRole('button').click(); await btn(p, 'Correct it').click(); await btn(p.getByRole('group', { name: 'Who won' }), 'Draw').click(); await btn(p, 'Save correction').click(); await toast(p, 'Game corrected'); await p.getByText('A draw').waitFor();
  await btn(p, 'Choose which games count').click(); await p.getByLabel('Players at the table').selectOption('4'); await btn(p, 'Show 1 game').click(); assert.equal(await p.locator('.games li').count(), 1); await btn(p, 'Show all games').click(); await p.locator('.games li').first().getByRole('button').click(); await btn(p, 'Delete', { exact: true }).click(); await btn(p, 'Delete game').click(); await toast(p, 'Game deleted'); await p.getByText('3 people, 1 game').waitFor();
  // A quick game that wasn't started from the group can still be reported to it, and a member's username counts as them.
  await p.goto(at('table/quick')); await btn(p.getByRole('group', { name: 'How many players' }), '2').click(); await p.locator('summary', { hasText: 'Names' }).click(); await p.getByLabel('Player 2').fill('dee_dee'); await btn(p, 'Start', { exact: true }).click(); await btn(p, 'Game menu').click(); await btn(p, 'Finish this game').click(); await btn(p, /^Friday night/).click(); await btn(p, /^Deck for Alara_B/).waitFor(); await btn(p, /^Deck for Dee_Dee/).waitFor(); await btn(p.getByRole('group', { name: 'Who won' }), 'Dee_Dee').click(); await btn(p, 'Report game').click(); await toast(p, 'Game reported'); await p.getByText('3 people, 2 games').waitFor(); await btn(p, 'Games', { exact: true }).click(); await p.locator('.games li').first().getByRole('button').click(); await btn(p, 'Delete', { exact: true }).click(); await btn(p, 'Delete game').click(); await p.getByText('3 people, 1 game').waitFor();
  // Leaving keeps the games. Deleting the group takes it away from everyone.
  await btn(f, 'Playgroup options').click(); await btn(f, 'Leave').click(); await btn(f, 'Leave').last().click(); await toast(f, 'You left Friday night'); await f.goto(at(`group/${group}`)); await f.getByText('You’re not in this playgroup').waitFor(); await p.reload(); await p.getByText('2 people, 1 game').waitFor();
  await btn(p, 'Playgroup options').click(); await btn(p, 'Delete playgroup').click(); await btn(p, 'Delete playgroup').last().click(); await toast(p, 'Playgroup deleted'); assert.equal(await mock.psql('select count(*) from public.playgroup_seats'), '0');
  await mock.psql('delete from public.friends'); await f.context().close(); await p.goto(at('account')); await p.getByText('Synced just now').waitFor();
});
await step('a trade moves cards in both collections, and wanted cards come off the list', async () => {
  const at = (x) => `http://localhost:${APP}/#/${x}`, id = (n) => mock.users.get(`${n}@example.com`).id, joinUp = async (name) => { const f = await phone(); await f.goto(at('account')); await btn(f, 'Create account').first().click(); await f.getByLabel('Email').fill(`${name}@example.com`); await f.getByLabel('Username').fill(name); await f.getByLabel('Password').fill('correct horse'); await f.locator('form').getByRole('button', { name: 'Create account' }).last().click(); await f.locator('.me b', { hasText: name }).waitFor(); return f; };
  const add = async (f, list) => { await f.goto(at('import')); await f.getByLabel('Or paste a list').fill(list); await btn(f, /^(Add|Import) \d+ cards?/).click(); await toast(f, 'Imported'); }, want = async (f, list) => { await f.goto(at('wants')); await btn(f, 'Paste a list').first().click(); await f.getByLabel('Cards you want').fill(list); await btn(f, /^Add \d+ cards?/).click(); await toast(f, 'to your wants'); };
  const upload = async (f) => { await f.goto(at('settings')); await btn(f, 'Sync now').click(); await f.waitForTimeout(900); }, holds = (n) => mock.psql(`select string_agg((data->>'name') || (data->>'qty'), ',' order by data->>'name') from public.records where user_id = '${id(n)}' and kind = 'entry' and not deleted`), wants = (n) => mock.psql(`select string_agg((data->>'name') || (data->>'qty'), ',' order by data->>'name') from public.records where user_id = '${id(n)}' and kind = 'want' and not deleted`);
  const v = await joinUp('Vera'), w = await joinUp('Walt'); await add(v, '3 Lightning Bolt\n1 Sol Ring'); await add(w, '2 Counterspell');
  // Adding a wanted card takes it off the wants, and undoing puts it back.
  await want(v, '1 Counterspell\n1 Sol Ring'); await want(w, '3 Lightning Bolt'); await add(w, '1 Lightning Bolt'); await w.goto(at('wants')); assert.equal(await w.getByRole('group', { name: 'How many Lightning Bolt' }).locator('output').innerText(), '2');
  await v.goto(at('search')); await v.getByRole('searchbox').fill('sol ring'); await v.locator('.row', { hasText: 'Sol Ring' }).getByRole('button').first().click(); await btn(v, /^Add to collection/).first().click(); await btn(v, /^Add/).last().click(); await toast(v, 'took it off your wants'); await v.locator('.toast').getByRole('button', { name: 'Undo' }).click(); await v.goto(at('wants')); await v.getByText('2 cards wanted').waitFor(); await v.getByRole('group', { name: 'How many Sol Ring' }).getByRole('button', { name: 'One fewer' }).click();
  await upload(v); await upload(w); await mock.psql(`insert into public.friends (asker, asked, accepted) values ('${id('Vera')}', '${id('Walt')}', now()); insert into public.grants (user_id, kind) values ('${id('Walt')}', 'collection')`);
  // Vera chooses from her cards and from what Walt shows her.
  await v.goto(at('account')); await v.reload(); await btn(v, /^Walt/).click(); await btn(v, 'Trade with Walt').click(); await btn(v, 'Add your cards').click(); await v.locator('.pick-cards .row').first().getByText('Walt').waitFor({ timeout: 2000 }).catch(() => {}); const picking = (n) => v.getByRole('group', { name: `Copies of ${n}` }).last().getByRole('button', { name: 'One more' });
  await picking('Lightning Bolt').click(); await picking('Lightning Bolt').click(); await shot(v, '170-pick'); await btn(v, 'Done, 2 cards chosen').click(); await btn(v, 'Add Walt’s cards').click(); await v.locator('.pick-cards .row').first().getByText('on your wants').waitFor(); await picking('Counterspell').click(); await btn(v, 'Done, 1 card chosen').click(); await btn(v, 'Compare prices').click(); await v.getByText('TCGplayer market prices').or(v.getByText('Prices couldn’t be loaded')).waitFor(); await v.getByLabel('Note').fill('Swap on Friday?'); await shot(v, '171-offer', true);
  await btn(v, 'Send offer').click(); await toast(v, 'Offer sent to Walt'); await v.getByText('Waiting for them').waitFor(); assert.equal(await holds('Vera'), 'Lightning Bolt3,Sol Ring1', 'nothing moves yet');
  // Walt sees it waiting, suggests something else, and Vera accepts that.
  await w.goto(at('account')); await w.reload(); await btn(w, 'Account, 1 waiting').waitFor(); await btn(w, /^Offers 1 offer waiting/).click(); await w.getByText('You get 2 Lightning Bolt').waitFor(); await shot(w, '172-trades'); await btn(w, /^Vera/).click(); await w.getByText('Swap on Friday?').waitFor(); await shot(w, '173-offered', true); await btn(w, 'Suggest something else').click(); await w.getByText('Changing their offer').waitFor(); await w.getByRole('group', { name: 'Copies of Lightning Bolt' }).getByRole('button', { name: 'One fewer' }).click(); await btn(w, 'Send offer').click(); await toast(w, 'Offer sent to Vera');
  await v.reload(); await v.getByText('Declined', { exact: false }).first().waitFor(); await btn(v, /^Walt.*You get Counterspell/).first().click(); await btn(v, 'Accept trade').click(); await toast(v, 'Traded with Walt'); assert.deepEqual([await holds('Vera'), await holds('Walt')], ['Counterspell1,Lightning Bolt2,Sol Ring1', 'Counterspell1,Lightning Bolt2']); assert.deepEqual([await wants('Vera'), await wants('Walt')], ['', 'Lightning Bolt1']);
  await v.goto(at('')); await v.getByPlaceholder(/ 4 /).waitFor(); await v.goto(at('trades')); await shot(v, '174-done'); await btn(v, /^Walt.*Traded/).click(); await btn(v, 'Offer to trade back').waitFor(); await btn(v, 'Close').click();
  // Walt's phone notices by itself, and his own copy agrees.
  await w.goto(at('wants')); await w.reload(); await w.getByText('1 card wanted').waitFor(); await w.waitForTimeout(900); assert.equal(await w.getByRole('group', { name: 'How many Lightning Bolt' }).locator('output').innerText(), '1');
  // What's gone can't be traded, and the message says what's missing.
  await w.goto(at('trade/Vera')); await btn(w, 'Add your cards').click(); await w.getByRole('group', { name: 'Copies of Counterspell' }).last().getByRole('button', { name: 'One more' }).click(); await btn(w, 'Done, 1 card chosen').click(); await btn(w, 'Send offer').click(); await toast(w, 'Offer sent'); await mock.psql(`update public.records set deleted = true, data = null, rev = nextval('public.records_rev_seq') where user_id = '${id('Walt')}' and data->>'name' = 'Counterspell'`);
  await v.reload(); await btn(v, /^Walt.*You get Counterspell/).first().click(); await btn(v, 'Accept trade').click(); await v.getByText('Counterspell isn\'t there to trade anymore').waitFor(); await btn(v, 'Decline', { exact: true }).click(); await toast(v, 'Offer declined'); assert.equal(await holds('Vera'), 'Counterspell1,Lightning Bolt2,Sol Ring1');
  await v.setViewportSize({ width: 1440, height: 900 }); await v.goto(at('trades')); await shot(v, '175-desk-trades'); await v.goto(at('trade/Walt')); await btn(v, 'Add Walt’s cards').waitFor(); await shot(v, '176-desk-trade');
  await mock.psql(`delete from auth.users where id in ('${id('Vera')}', '${id('Walt')}')`);
  await v.context().close(); await w.context().close();
});
await step('a big card goes away with a second tap', async () => {
  const f = await phone(); await f.goto(`http://localhost:${APP}/#/import`); await f.getByLabel('Or paste a list').fill('1 Lightning Bolt\n1 Sol Ring'); await btn(f, /^(Add|Import) 2 cards/).click(); await toast(f, 'Imported'); await f.goto(`http://localhost:${APP}/#/`);
  await btn(f, 'Show names').click(); await btn(f, /^Lightning Bolt/).first().click();
  await btn(f, 'Close Lightning Bolt').waitFor(); await shot(f, '180-big'); await btn(f, 'Close Lightning Bolt').click(); await btn(f, 'Close Lightning Bolt').waitFor({ state: 'detached' });
  // The same on the card's own page, and beside the list on a computer, where choosing it in the list again also works.
  await f.goto(`http://localhost:${APP}/#/search`); await f.getByRole('searchbox').fill('sol ring'); await f.locator('.row', { hasText: 'Sol Ring' }).getByRole('button').first().click(); await btn(f, 'Close Sol Ring').click(); await f.getByRole('searchbox').waitFor(); assert.match(f.url(), /search/);
  await f.goto(`http://localhost:${APP}/#/`); await btn(f, 'Show pictures').click(); await f.setViewportSize({ width: 1440, height: 900 }); const again = f.locator('main [data-print]').first(); const press = async () => { await (await again.evaluate((e) => e.tagName) === 'BUTTON' ? again : again.getByRole('button').first()).click(); };
  await press(); await btn(f, 'Close this card').waitFor(); await f.locator('.side .card-close').click(); await btn(f, 'Close this card').waitFor({ state: 'detached' }); await press(); await btn(f, 'Close this card').waitFor(); await f.waitForTimeout(500); await press(); await btn(f, 'Close this card').waitFor({ state: 'detached' }); await f.context().close();
});
await step('notifications are off until asked for, and each kind can be turned off', async () => {
  const at = (x) => `http://127.0.0.1:${APP}/#/${x}`, ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Denver', ...(safari ? {} : { permissions: ['notifications'] }) });
  // Real delivery needs Apple's or Google's servers, so only the subscription itself is made up.
  await ctx.addInitScript(() => {
    localStorage.setItem('mtg-archive-asked', String(Date.now())); if (!('PushManager' in window)) return;
    const read = () => { const k = localStorage.getItem('fake-push'); return k ? { endpoint: 'https://web.push.apple.com/e2e', options: { applicationServerKey: Uint8Array.from(atob(k), (c) => c.charCodeAt(0)).buffer }, getKey: (n) => new Uint8Array(n === 'auth' ? 16 : 65).buffer, unsubscribe: async () => { localStorage.removeItem('fake-push'); return true; } } : null; };
    PushManager.prototype.getSubscription = async () => read(); PushManager.prototype.subscribe = async (o) => { localStorage.setItem('fake-push', btoa(String.fromCharCode(...o.applicationServerKey))); return read(); };
  });
  const o = await ctx.newPage(); o.setDefaultTimeout(9000); await o.goto(at('settings')); if (!(await o.evaluate(() => 'serviceWorker' in navigator && 'PushManager' in window && Notification.permission === 'granted'))) { await ctx.close(); throw new Skip('this test browser has no notifications'); }
  await o.evaluate(() => navigator.serviceWorker.ready); await mock.psql(`update push.config set public_key = '${Buffer.alloc(65, 4).toString('base64url')}'`); assert.equal(await o.getByRole('heading', { name: 'Notifications' }).count(), 0, 'nothing to turn on without an account');
  await o.goto(at('account')); await btn(o, 'Create account').first().click(); await o.getByLabel('Email').fill('xena@example.com'); await o.getByLabel('Username').fill('Xena'); await o.getByLabel('Password').fill('correct horse'); await o.locator('form').getByRole('button', { name: 'Create account' }).last().click(); await o.locator('.me b', { hasText: 'Xena' }).waitFor();
  const devices = () => mock.psql('select count(*) from push.devices'), id = mock.users.get('xena@example.com').id; await o.goto(at('settings')); const main = o.getByLabel(/^Notifications on this device/); await main.waitFor(); assert.equal(await main.isChecked(), false); assert.equal(await devices(), '0');
  await main.click(); await toast(o, 'Notifications are on'); assert.equal(await devices(), '1'); assert.equal(await mock.psql('select zone from push.prefs'), 'America/Denver'); await o.getByLabel(/^Trades/).uncheck(); await o.getByLabel(/^Trades/).and(o.locator(':enabled')).waitFor(); assert.equal(await mock.psql('select muted::text from push.prefs'), '{trades}'); await shot(o, '181-notices', true);
  await btn(o, 'Send a test').click(); await toast(o, 'Sent.'); assert.equal(await mock.psql('select title from push.queue'), 'Notifications are working');
  // What the phone does when one arrives.
  if (!safari) { const c = await ctx.newCDPSession(o); let reg; c.on('ServiceWorker.workerRegistrationUpdated', (e) => { reg = e.registrations.find((r) => !r.isDeleted) ?? reg; }); await c.send('ServiceWorker.enable'); for (let k = 0; k < 40 && !reg; k++) await o.waitForTimeout(100);
    await c.send('ServiceWorker.deliverPushMessage', { origin: `http://127.0.0.1:${APP}`, registrationId: reg.registrationId, data: JSON.stringify({ title: 'Vera offers you a trade', body: 'You get Opt.', url: 'trades', tag: 't1' }) }); let seen; for (let k = 0; k < 40; k++) { seen = await o.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => [n.title, n.body, n.data.url])); if (seen.length) break; await o.waitForTimeout(100); } assert.deepEqual(seen, [['Vera offers you a trade', 'You get Opt.', 'trades']]); }
  await o.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { open: 'trades' } }))); await o.getByRole('heading', { name: 'Trades', exact: true }).waitFor();
  await o.reload(); await o.goto(at('settings')); await main.waitFor(); assert.ok(await main.isChecked(), 'it’s remembered'); await main.click(); await toast(o, 'off on this device'); assert.equal(await devices(), '0'); assert.equal(await o.evaluate(() => localStorage.getItem('fake-push')), null);
  // Signing out stops them on this device. Friends get the offer to turn them on.
  await main.click(); await toast(o, 'Notifications are on'); await btn(o, 'Sign out').click(); await o.locator('.sheet').getByRole('button', { name: 'Sign out' }).click(); await toast(o, 'Signed out'); for (let k = 0; k < 30 && (await o.evaluate(() => localStorage.getItem('fake-push'))); k++) await o.waitForTimeout(100); assert.equal(await o.evaluate(() => localStorage.getItem('fake-push')), null);
  await mock.psql(`delete from auth.users where id = '${id}'; update push.config set public_key = null`); await ctx.close();
});
await step('work started on a phone carries on at a computer', async () => {
  const at = (x) => `http://localhost:${APP}/#/${x}`, uuid = (s) => { const h = createHash('md5').update(s).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };
  const extras = (kind) => mock.psql(`select count(*) from public.extras where kind = '${kind}' and not gone`), until = async (f, want) => { let x; for (let k = 0; k < 80; k++) { x = await f(); if (x === want) return; await p.waitForTimeout(150); } assert.equal(x, want); };
  // On the phone: two cards scanned and not added, a version of a deck named, and a choice made.
  await p.evaluate((print) => { const who = JSON.parse(localStorage.getItem('mtg-archive-session')).userId; localStorage.setItem(`mtg-archive-scan-tray:${who}`, JSON.stringify([{ key: crypto.randomUUID(), print, name: 'Lightning Bolt', qty: 2, finish: 'nonfoil', sure: true, picked: true, binder: null }])); }, uuid('Lightning Bolt/2xm 129 f'));
  await p.reload(); await p.goto(at('build')); await p.getByLabel(/^I always have enough basic lands/).check(); await tab(p, 'Decks'); await p.locator('.deck-tile', { hasText: 'Elf Parade' }).last().click(); await btn(p, 'Deck options').click(); await btn(p, /^History/).click(); await btn(p, 'Name this version').click(); await p.getByText('It’s kept with your account').waitFor(); await p.getByRole('textbox', { name: 'Name' }).fill('Before the shop'); await btn(p, 'Keep it').click(); await btn(p, /^Before the shop/).waitFor(); const versions = p.url();
  await until(() => extras('scan'), '1'); await until(() => mock.psql("select count(*) from public.extras where data ->> 'name' = 'Before the shop' and not gone"), '1'); await until(() => mock.psql("select data::text from public.extras where id = 'build-basics'"), 'true');
  // At the computer it's all there after signing in.
  const q = await phone({ isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: undefined, viewport: { width: 1440, height: 900 } }); await q.goto(at('account')); await q.getByLabel('Email').fill('me@example.com'); await q.getByLabel('Password').fill('correct horse'); await q.locator('form').getByRole('button', { name: 'Sign in' }).last().click(); await q.locator('button.rail-kept', { hasText: 'Alara_B' }).waitFor(); await shot(q, '160-desk-account');
  await q.goto(at('scan')); await q.locator('.tray .row', { hasText: 'Lightning Bolt' }).waitFor(); await q.getByText('can with your phone, signed in to the same account').waitFor(); await shot(q, '161-desk-scans'); await q.goto(at('build')); assert.ok(await q.getByLabel(/^I always have enough basic lands/).isChecked()); await q.goto(versions); await btn(q, /^Before the shop/).waitFor();
  // Added at the computer, they leave the phone. Taking that back returns them to both.
  await p.goto(at('scan')); await p.locator('.tray .row', { hasText: 'Lightning Bolt' }).waitFor(); await q.goto(at('scan')); await btn(q, 'Add 2 cards').click(); await toast(q, 'Added 2 cards'); await p.locator('.tray .row').waitFor({ state: 'detached' });
  await q.locator('.toast').getByRole('button', { name: 'Undo' }).click(); await q.locator('.tray .row').waitFor(); await p.locator('.tray .row', { hasText: 'Lightning Bolt' }).waitFor();
  // One more copy read on the phone shows up at the computer, and clearing it there clears it here.
  await p.locator('.tray .row').getByRole('button', { name: 'One more' }).click(); await btn(q, 'Add 3 cards').waitFor(); await btn(q, 'Clear').click(); await p.locator('.tray .row').waitFor({ state: 'detached' }); await until(() => extras('scan'), '0');
  // A card added on the phone reaches the computer without anything being pressed.
  await q.goto(at('')); const before = await q.getByRole('searchbox').first().getAttribute('placeholder'), more = before.replace(/\d+/, (n) => +n + 1); await p.goto(at('search')); await p.getByRole('searchbox').fill('sol ring'); await p.locator('.row', { hasText: 'Sol Ring' }).getByRole('button').first().click(); await btn(p, /^Add to collection/).first().click(); await btn(p, /^Add/).last().click(); await q.getByPlaceholder(more).waitFor({ timeout: 25000 });
  await p.goto(at('history')); await p.locator('main button', { hasText: 'Sol Ring' }).first().click(); await p.locator('.sheet').getByRole('button', { name: 'Take this back' }).click(); await q.getByPlaceholder(before).waitFor({ timeout: 25000 }); await p.goto(at('build')); await p.getByLabel(/^I always have enough basic lands/).uncheck(); await until(() => mock.psql("select data::text from public.extras where id = 'build-basics'"), 'false');
  await q.context().close(); await p.goto(at('account')); await p.getByText('Synced just now').waitFor();
});
await step('an expired sign-in renews itself', async () => {
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('mtg-archive-session')); s.expires = 0; localStorage.setItem('mtg-archive-session', JSON.stringify(s)); });
  const n = mock.ctl.refreshes; await p.reload(); await p.getByText('Synced just now').waitFor(); await p.waitForTimeout(500);
  assert.equal(mock.ctl.refreshes, n + 1, 'exactly one renewal');
});
await step('signing out clears the device but not the account', async () => {
  assert.ok(await p.evaluate(() => { localStorage.setItem(`mtg-archive-scan-tray:${JSON.parse(localStorage.getItem('mtg-archive-session')).userId}`, JSON.stringify([{ key: 'k', print: 'x', qty: 1, finish: 'nonfoil', sure: true }])); return true; }));
  await p.route(/sync_extras/, (r) => r.abort()); await p.goto(`http://localhost:${APP}/#/settings`); await p.reload(); await btn(p, 'Sign out').click(); await p.getByText('1 scanned card that hasn’t reached your account').waitFor(); await p.locator('.sheet').getByRole('button', { name: 'Sign out' }).click(); await toast(p, 'Signed out');
  await tab(p, 'Collection'); await p.getByRole('heading', { name: 'Every card has a place.' }).waitFor();
  assert.equal(await mock.psql("select count(*) from public.records where not deleted and kind='entry' and (data->>'qty')::int > 0"), '15');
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
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); await ctx.addInitScript(() => { if (location.protocol === 'http:') localStorage.setItem('mtg-archive-asked', String(Date.now())); });
  const o = await ctx.newPage(); o.setDefaultTimeout(9000);
  await o.goto(`http://127.0.0.1:${APP}/`); await o.getByRole('navigation').waitFor();
  if (!(await o.evaluate(() => 'serviceWorker' in navigator))) throw new Skip('this test browser has no service workers');
  await o.evaluate(async () => { await navigator.serviceWorker.ready; while (!navigator.serviceWorker.controller) await new Promise((r) => setTimeout(r, 50)); });
  await o.goto(`http://127.0.0.1:${APP}/#/settings`); await o.locator('.format-list li', { hasText: 'Search, collection and decks' }).getByText('Ready').waitFor();
  const picture = await o.screenshot({ clip: { x: 0, y: 0, width: 63, height: 88 } }); await ctx.route(/cards\.scryfall\.io/, (r) => r.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: picture }));
  await o.goto(`http://127.0.0.1:${APP}/#/import?to=deck`); await o.getByLabel('Or paste a list').fill('Deck\n4 Delver of Secrets\n4 Lightning Bolt'); await o.getByLabel('Deck name').fill('Trip'); await btn(o, /^Create deck with/).click(); await o.getByRole('heading', { name: 'Trip' }).first().waitFor(); await stored(o, 'Trip'); const deckAt = o.url();
  await btn(o, 'Deck options').click(); await btn(o, /^Artwork for offline/).click(); await btn(o, 'Save 3 pictures').click(); await o.getByText('All 3 pictures saved').or(o.getByRole('alert')).first().waitFor();
  // WebKit's test build sends what the offline helper lets through to the real servers, which don't have these made-up pictures.
  if (safari && !(await o.getByText('All 3 pictures saved').count())) { const said = await o.getByRole('alert').first().innerText(), answer = await o.evaluate((u) => fetch(u, { mode: 'cors', credentials: 'omit', cache: 'no-store' }).then((r) => `${r.status} ${r.headers.get('content-type')}`, (e) => `${e}`), 'https://cards.scryfall.io/normal/front/0/0/00000000-0000-4000-8000-000000000000.jpg'); console.log(`     artwork here said: ${said} A made-up picture got: ${answer}`); assert.match(said, /wouldn’t download|connection was lost/); }
  else await o.getByText('All 3 pictures saved').waitFor();
  await o.keyboard.press('Escape'); await o.locator('.sheet').waitFor({ state: 'detached' }).catch(() => btn(o, 'Close').click());
  // Only what was saved on purpose is left, as after a long time away.
  await o.evaluate(() => caches.delete('card-images-1')); await ctx.unroute(/cards\.scryfall\.io/);
  await ctx.setOffline(true);
  // WebKit's test build can't reload a page while it pretends to be offline. That's the test browser, not the app.
  await o.reload().catch((e) => { if (safari && /internal error/i.test(e.message)) throw new Skip('storage was checked and is ready, but this test browser can’t reload while offline. Check it on an iPhone.'); throw e; });
  await o.getByRole('navigation').waitFor(); await tab(o, 'Search');
  await o.getByRole('searchbox').fill('sol ring'); await o.locator('.count', { hasText: '1 card' }).waitFor();
  // A deck saved beforehand shows its pictures, both faces, at every size. A card logged meanwhile is counted once after reconnecting.
  const seen = (l) => l.evaluate((i) => i.complete && i.naturalWidth === 63), drawn = async (l) => { for (let i = 0; i < 60 && !(await l.count() && await seen(l)); i++) await o.waitForTimeout(100); assert.ok(await seen(l)); };
  await o.goto(deckAt); await o.reload(); await o.getByRole('heading', { name: 'Trip' }).first().waitFor(); await drawn(o.locator('.stack-card img').first()); await btn(o, 'Show the cards another way').click(); await btn(o, /^Pictures/).click(); await drawn(o.locator('.tile img').first());
  // The art behind its name comes from the same saved picture.
  assert.equal(await o.locator('.hero-art').evaluate((x) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i.naturalWidth); i.onerror = () => ok(0); i.src = /url\("([^"]+)"\)/.exec(getComputedStyle(x).backgroundImage)[1]; })), 63); await shot(o, '134-offline-deck');
  await btn(o, /^Delver of Secrets/).first().click(); await btn(o, 'View card').click(); await drawn(o.locator('.card-page .card-large img')); await btn(o, 'Show back').click(); await btn(o, 'Show front').waitFor(); await drawn(o.locator('.card-page .card-large img')); await shot(o, '135-offline-card');
  await btn(o, /^Add to collection/).first().click(); await btn(o, /^Add/).last().click(); await o.waitForTimeout(400); await ctx.setOffline(false); await o.waitForTimeout(400); await o.reload(); await nav(o, 'Collection'); await o.getByPlaceholder('Search your 1 card').waitFor();
  await ctx.close();
});
await step('a pasted deck keeps every line, shows its sections, and only splits where the user agrees', async () => {
  const q = await phone(); await q.goto(`http://localhost:${APP}/#/import?to=deck`); const box = q.getByLabel('Or paste a list'), board = (n) => q.locator('.boards div', { hasText: n }).locator('dd').textContent();
  await box.fill('Island\nAbout Face\nLightning Bolt\n// sold the rest'); await q.getByRole('heading', { name: 'Found 3 cards' }).waitFor(); await q.getByText('1 line isn’t a card').waitFor(); assert.equal(await board('Main deck'), '3');
  const twenty = ['Lightning Bolt', 'Counterspell', 'Serra Angel', 'Llanowar Elves', 'Elvish Mystic', 'Elvish Archdruid', 'Imperious Perfect', 'Elvish Visionary', 'Beast Whisperer', 'Harmonize', 'Cultivate', 'Beast Within', 'Putrefy', 'Damnation', 'Wrath of God', 'About Face', 'Goblin Grenade', 'Tarmogoyf', 'Fireball', 'Kitchen Finks'];
  const list = (n, ...gaps) => twenty.map((c, i) => `${i < 15 ? n : 3} ${c}${gaps.includes(i + 1) ? '\n' : ''}`).join('\n');
  await box.fill(list(3, 8)); await q.getByRole('heading', { name: 'Found 60 cards' }).waitFor(); assert.deepEqual([await board('Main deck'), await q.locator('.boards div').count()], ['60', 1]); assert.equal(await q.getByRole('group', { name: 'Cards after the blank line' }).count(), 0);
  await box.fill(list(4, 8, 15)); await q.getByRole('heading', { name: 'Found 75 cards' }).waitFor(); assert.deepEqual([await board('Main deck'), await board('Sideboard')], ['60', '15']); await q.setViewportSize({ width: 390, height: 1500 }); await shot(q, '70-import-split');
  await btn(q, 'Keep them in the main deck').click(); assert.equal(await board('Main deck'), '75'); await btn(q, 'Put 15 cards in the sideboard').click(); assert.equal(await board('Sideboard'), '15');
  await q.getByLabel('Deck name').fill('Pasted'); await btn(q, 'Create deck with 75 cards').click(); await q.getByText('Pasted').first().waitFor(); await q.getByText('About Face').first().waitFor();
  // ManaBox copies a deck with its headings in square brackets. They're headings, the commander is one, and a land on the back of a spell counts.
  await q.goto('about:blank'); await q.goto(`http://localhost:${APP}/#/import?to=deck`); await box.fill('[COMMANDER]\n1 Lathril, Blade of the Elves\n\n[INSTANTS]\n2 Sample Rebirth // Sample Mire\n\n[LANDS]\n60 Forest\n37 Swamp');
  assert.equal(await board('Command zone'), '1'); assert.equal(await board('Main deck'), '99'); assert.equal(await q.getByText('didn’t match').count(), 0);
  await q.getByLabel('Deck name').fill('From ManaBox'); await btn(q, 'Create deck with 100 cards').click(); await q.getByRole('heading', { name: 'From ManaBox' }).first().waitFor(); await q.getByRole('heading', { name: 'Lands 97 + 2 double-faced' }).waitFor(); await shot(q, '80-manabox-deck');
  await btn(q, 'Stats').click(); await q.getByText('so you have 99 lands in all').waitFor(); await q.context().close();
});
await step('a recovered search looks in the recovered deck, and a deck says which printing it uses', async () => {
  const q = await phone(), uuid = (s) => { const h = createHash('md5').update(s).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; }, id = (n) => `00000000-0000-4000-8000-00000000000${n}`, bolt = { oid: uuid('Lightning Bolt'), print: uuid('Lightning Bolt/2xm 129 f'), name: 'Lightning Bolt', qty: 4, board: 'main' };
  const none = { text: '', filters: {}, any: [], not: [], scope: { in: 'all' }, sort: 'name', desc: false, printings: false, v: 1 }, goal = { kind: 'goal', name: 'Alpha', set: 'lea', count: 'cards', variants: false, finish: 'any', added: 1 };
  const file = (more) => JSON.stringify({ app: 'mtg-archive', version: 1, made: '2026-12-01T00:00:00Z', entries: [], binders: [], decks: [], goals: [], searches: [], ...more }), burn = { id: id(1), kind: 'deck', name: 'Burn', format: 'modern', added: 1, edited: 1, cards: [bolt] }, trade = { ...burn, id: id(2), name: 'Trade', notes: 'paid' };
  const old = file({ decks: [burn, trade], goals: [{ ...goal, id: id(3) }, { ...goal, id: id(4), finish: 'foil' }], searches: [{ id: id(5), kind: 'search', name: 'Bolts', added: 1, rule: { ...none, text: 'lightning bolt', scope: { in: 'decks', deck: id(1) } } }] });
  const now = file({ decks: [{ ...burn, cards: [{ oid: uuid('Island'), name: 'Island', qty: 4, board: 'main' }] }, { ...trade, notes: 'unpaid' }], goals: [{ ...goal, id: id(3) }] });
  const paste = async (text) => { await q.goto(`http://localhost:${APP}/#/import`); await q.getByLabel('Or paste a list').fill(text); };
  await paste(now); await btn(q, 'Restore', { exact: true }).click(); await q.getByRole('heading', { name: 'Collection' }).waitFor();
  await paste(old); await q.getByText('Bolts was made for Burn as it was in the backup', { exact: false }).waitFor(); await q.getByText('Only foils count.', { exact: false }).waitFor(); await q.getByText('These decks have different notes now: Trade', { exact: false }).waitFor();
  await btn(q, 'The deck as it is now').click(); await q.locator('b', { hasText: /^Burn$/ }).waitFor(); await btn(q, 'The deck from the backup').click(); await q.locator('b', { hasText: 'Burn (backup)' }).waitFor();
  await btn(q, 'Bring them back too').click(); await q.setViewportSize({ width: 390, height: 1700 }); await shot(q, '71-restore-choices'); await q.setViewportSize({ width: 390, height: 844 }); await btn(q, 'Restore', { exact: true }).click(); await q.getByRole('heading', { name: 'Collection' }).waitFor();
  await paste(old); await btn(q, 'Nothing to restore').waitFor();
  await q.goto(`http://localhost:${APP}/#/search/${id(5)}`); await q.locator('.results .row', { hasText: 'Lightning Bolt' }).waitFor(); assert.equal(await q.getByLabel('Deck', { exact: true }).locator('option:checked').textContent(), 'Burn (backup)');
  await q.goto(`http://localhost:${APP}/#/search`); await btn(q, 'Bolts Burn (backup)').waitFor(); await btn(q, 'Decks, my decks', { exact: true }).click(); await q.getByRole('searchbox').fill('s:lea lightning'); await q.getByText('Matches LEA #161').waitFor(); await q.getByText('Double Masters #129').waitFor(); await q.locator('.toast').waitFor({ state: 'detached', timeout: 15000 }); await shot(q, '72-deck-printing');
  await btn(q, 'Only printings I used').click(); await q.getByText('Your decks have the card, but not that printing of it.').waitFor(); await shot(q, '73-deck-printing-none'); await btn(q, 'Show 1 card in other printings').click(); await q.getByText('Matches LEA #161').waitFor();
  await q.context().close();
});
await step('Playtest runs a saved Commander mirror and compares matched games without making edits', async () => {
  const q = await phone();
  await q.goto(`http://localhost:${APP}/#/import?to=deck`);
  await q.getByLabel('Or paste a list').fill('Commander\n1 Lathril, Blade of the Elves\n\nDeck\n49 Forest\n50 Swamp');
  await q.getByLabel('Deck name').fill('Test elves');
  await btn(q, /^Create deck with/).click();
  await q.getByRole('heading', { name: 'Test elves' }).first().waitFor();
  await btn(q, 'Deck options').click();
  await btn(q, /^Name, format/).click();
  await q.getByLabel('Format').selectOption({ label: 'Commander' });
  await btn(q, 'Save deck').click();
  await q.locator('.hero p', { hasText: 'Commander' }).waitFor();
  await stored(q, 'Test elves');
  await lab(q);
  await btn(q, '2', { exact: true }).click();
  await q.getByLabel('B · Opponent').selectOption({ label: 'Test elves' });
  assert.equal(await q.getByText('100/100 cards supported · No substitutions').count(), 2);
  assert.equal(await q.getByLabel(/Use simplified mode/).count(), 0);
  await btn(q, 'Start playtest').click();
  // The game opens as a table that plays itself. Every step says what happened, and the cards are on it.
  const table = q.getByRole('dialog', { name: 'Watch the game' }), line = table.getByLabel('Game timeline'); await table.waitFor();
  const was = +await line.inputValue(); await q.waitForFunction((was) => +document.querySelector('.pw input[type=range]').value > was + 1, was);
  await btn(table, 'Pause').click(); const at = +await line.inputValue(); await btn(table, 'Step forward').click(); assert.equal(+await line.inputValue(), at + 1); await btn(table, 'Step back').click(); assert.equal(+await line.inputValue(), at);
  await btn(table, 'Double speed').click(); assert.equal(await btn(table, 'Double speed').getAttribute('aria-pressed'), 'true'); assert.equal(await q.evaluate(() => localStorage.getItem('table-speed')), '2');
  await btn(table, 'Next turn').click(); await btn(table, 'Next turn').click(); await btn(table, 'Next turn').click(); await table.locator('.pw-field .pw-card').first().waitFor(); await shot(q, '80-watch');
  // With the room of a desk, what's happened stands beside the table, and pointing at a card shows it large. Nothing gives away what's next.
  { const log = table.getByRole('complementary', { name: 'What’s happened' }); assert.equal(await log.count(), 0); await q.setViewportSize({ width: 1440, height: 900 }); await log.locator('[aria-current="step"]').waitFor(); const now = +await line.inputValue(); await log.getByText('Point at a card').waitFor(); await table.locator('.pw-field .pw-tile').first().evaluate((x) => x.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }))); await log.locator('.pw-look .card-img, .pw-look .pw-token').first().waitFor(); assert.ok(await log.locator('li').last().locator('[aria-current]').count()); await log.locator('li button').first().click(); assert.ok(+await line.inputValue() < now); await line.fill(String(now)); await q.setViewportSize({ width: 390, height: 844 }); await log.waitFor({ state: 'detached' }); }
  assert.equal(await table.locator('.pw-hand.upper button').count(), 0); await btn(table, 'Show every hand').click(); await table.locator('.pw-hand.upper button').first().waitFor();
  await table.locator('.pw-hand:not(.upper) button').first().click(); await btn(table, 'Back to the table').click();
  await table.locator('.pw-hand:not(.upper) button').first().click(); await btn(table, /Tap to put it back/).click(); await table.locator('.pw-peek').waitFor({ state: 'detached' });
  await line.fill(await line.getAttribute('max')); await table.getByRole('heading', { name: /wins|No winner/ }).waitFor(); await shot(q, '80-watch-end'); await btn(table, 'Game report').click();
  await q.getByRole('heading', { name: 'Game report' }).waitFor();
  await btn(q, 'New game').click();
  // With four at the table, all four sides are on screen, whole, and a close-up of two is one tap away.
  await btn(q, '4', { exact: true }).click(); for (const x of 'BCD') await q.getByLabel(`${x} · Opponent`).selectOption({ label: 'Test elves' });
  await btn(q, 'Start playtest').click(); await table.waitFor(); assert.equal(await table.locator('.pw-cell').count(), 4); await btn(table, 'Pause').click();
  await line.fill(String(Math.floor(+await line.getAttribute('max') / 2))); await q.waitForTimeout(600); await shot(q, '80-watch-four');
  assert.deepEqual(await table.evaluate((t) => [...t.querySelectorAll('.pw-cell')].filter((c) => { const a = c.getBoundingClientRect(), l = c.querySelector('.pw-life').getBoundingClientRect(), w = c.querySelector('.pw-who').getBoundingClientRect(); return l.right > a.right || w.left < a.left || l.bottom > a.bottom + 1 || l.top < a.top - 1; }).length), 0, 'nobody’s life or name is cut off');
  // Whoever loses leaves with everything they own. The last to fall stays, since the game is over.
  { const max = +await line.getAttribute('max'); for (let i = Math.floor(max / 3); i < max && !await table.locator('.pw-gone').count(); i += 2) await line.fill(String(i)); await table.locator('.pw-gone').first().waitFor(); assert.equal(await table.locator('.pw-cell:has(.pw-gone) .pw-tile, .pw-cell:has(.pw-gone) .pw-held, .pw-cell:has(.pw-gone) .pw-pile').count(), 0); await q.waitForTimeout(700); await shot(q, '80-watch-out'); }
  await btn(table, 'Show the whole table').click(); await table.locator('.pw-mid').waitFor(); assert.equal(await table.locator('.pw-cell').count(), 0); assert.equal(await table.locator('.pw-chip').count(), 2);
  await btn(table, 'Show the whole table').click(); assert.equal(await table.locator('.pw-cell').count(), 4); await btn(table, 'Leave the table').click(); await btn(q, 'New game').click(); await btn(q, '2', { exact: true }).click();
  await more(q); await q.getByLabel('Games', { exact: true }).selectOption('10');
  await q.getByLabel('Compare seat A with').selectOption({ label: 'Test elves' });
  assert.equal(await q.getByLabel(/Use simplified mode/).count(), 0);
  await btn(q, 'Compare lists').click();
  await q.getByText('Too close to call · 0.0 points', { exact: true }).waitFor();
  await q.context().close();
});
await step('a precon goes into your decks, and its cards into your collection if you have it', async () => {
  const q = await phone(); await q.goto(`http://localhost:${APP}/#/decks`); await btn(q, 'Add a precon').click(); await q.getByText('Elven Sample').waitFor(); await shot(q, '82-precons');
  await q.getByLabel('Find a precon').fill('burning'); await btn(q, 'See 1 match under 60 cards and other').click(); await q.getByText('Burning Sample').waitFor(); await q.getByLabel('Find a precon').fill('lathril'); await btn(q, 'See 1 match under Commander').click();
  await q.getByText('Elven Sample').click(); const s = q.getByRole('dialog', { name: 'Elven Sample' }); await s.getByText('99 cards, and you own 0 of them').waitFor(); await s.getByText('1 No Such Card isn’t in this app’s card list').waitFor(); await shot(q, '82-precon');
  await s.getByRole('button', { name: 'Add to my decks' }).click(); await q.getByRole('heading', { name: 'Elven Sample' }).first().waitFor(); await q.locator('.standing', { hasText: '0 owned' }).waitFor();
  await q.goto(`http://localhost:${APP}/#/precons`); await q.getByText('Added', { exact: true }).waitFor(); await q.getByRole('button', { name: /^Elven Sample/ }).click(); await s.getByText('You already have a deck with this name').waitFor(); await s.getByLabel(/^I have this deck/).check(); await s.getByRole('button', { name: 'Add deck and cards' }).click();
  await q.getByText('Added Elven Sample, and 99 cards to your collection').waitFor(); await q.locator('.standing', { hasText: '99 owned' }).waitFor(); await btn(q, 'Undo').click(); await q.getByLabel('Find a precon').waitFor();
  await q.goto(`http://localhost:${APP}/#/decks`); await q.getByText('You own 0 of 99').waitFor(); assert.equal(await q.locator('.deck-tile').count(), 1); await q.context().close();
});
await step('prices put search results and a deck in order, and lists from other apps come in whole', async () => {
  const q = await phone(); await q.goto(`http://localhost:${APP}/#/import?to=deck`); const box = q.getByLabel('Or paste a list');
  // Archidekt's layout, with categories, and a list where the commander is only first.
  await box.fill('1x Lathril, Blade of the Elves (fdn) 242 [Commander{top}]\n1x Sol Ring (cmr) 472 [Ramp] ^Have,#37d67a^\n1x Lightning Bolt (2xm) 129 *F* [Maybeboard{noDeck},Removal]\n97x Forest (fdn) 280 [Land]'); assert.equal(await q.getByText('didn’t match').count(), 0); await q.getByText('Found 100 cards').waitFor();
  await box.fill('1 Lathril, Blade of the Elves\n1 Sol Ring\n1 Putrefy\n97 Forest'); await q.getByText('Lathril, Blade of the Elves is read as the commander').waitFor(); await q.getByLabel('Deck name').fill('Priced'); await btn(q, 'Create deck with 100 cards').click(); await q.getByRole('heading', { name: 'Priced' }).first().waitFor();
  assert.equal(await q.getByText('$').count(), 0); await btn(q, 'Show the cards another way').click(); await btn(q, 'By price').click(); await q.getByText('Each kind side by side').click(); await q.locator('.stack-price', { hasText: '$1.50' }).waitFor(); await q.getByText(/^TCGplayer market prices, from/).waitFor(); await shot(q, '83-deck-price');
  await btn(q, 'Show the cards another way').click(); await q.getByText('With what you own').click(); await q.locator('.row-price', { hasText: '$1.50' }).waitFor(); await shot(q, '83-deck-price-list');
  await q.goto(`http://localhost:${APP}/#/search`); await q.getByPlaceholder('Name, set or effect').fill('mv<=2'); await btn(q, /^Sort & layout/).click(); await btn(q, 'Price', { exact: true }).click(); await btn(q, 'Lowest first').click(); await btn(q, 'Close').click(); await q.getByText(/^TCGplayer market price of the cheapest printing/).waitFor();
  const costs = (await q.locator('.cell .row-price').allInnerTexts()).map((t) => +t.replace(/[^\d.]/g, '') || Infinity); assert.ok(costs.filter(isFinite).length > 1, String(costs)); assert.deepEqual(costs, costs.slice().sort((a, b) => a - b)); await shot(q, '83-search-price');
  await btn(q, /^Sort & layout/).click(); await btn(q, 'Pictures', { exact: true }).click(); await btn(q, 'Close').click(); await q.locator('.tile-price', { hasText: '$1.50' }).waitFor(); await shot(q, '83-search-tiles'); await q.context().close();
});
await step('a deck gets a plan of swaps within a budget', async () => {
  const q = await phone(), list = ["Summon: Choco/Mog", "Lightning Bolt", "Black Lotus", "Arcane Signet", "Command Tower", "Counterspell", "Swords to Plowshares", "Serra Angel", "Llanowar Elves", "Elvish Mystic", "Elvish Archdruid", "Imperious Perfect", "Elvish Visionary", "Harmonize", "Cultivate", "Beast Within", "Ezuri, Renegade Leader", "Craterhoof Behemoth", "Putrefy", "Damnation", "Wrath of God", "Demonic Tutor", "Overgrown Tomb", "Woodland Cemetery", "Relentless Rats", "Seven Dwarves", "Delver of Secrets", "Bonecrusher Giant", "Emeritus of Conflict", "Goblin Grenade", "Sample Goblin", "Sample Scholar", "Sample Beast", "Sample Rebirth"];
  await q.goto(`http://localhost:${APP}/#/import`); await q.getByLabel('Or paste a list').fill('1 Beast Whisperer\n1 Sol Ring'); await btn(q, 'Import 2 cards').click(); await q.getByText('Imported 2 cards').waitFor();
  await q.goto('about:blank'); await q.goto(`http://localhost:${APP}/#/import?to=deck`); await q.getByLabel('Or paste a list').fill(`Commander\n1 Lathril, Blade of the Elves\nDeck\n${list.map((n) => `1 ${n}`).join('\n')}\n${99 - list.length} Forest`); await q.getByLabel('Deck name').fill('Needs work'); await btn(q, 'Create deck with 100 cards').click();
  await btn(q, 'Suggest').click(); await q.getByText('Upgrade this deck').click(); await btn(q, 'Only cards I have').click(); const row = q.locator('.swap').first(); await row.waitFor(); await q.getByText('You have one').first().waitFor(); await shot(q, '84-upgrade', true);
  const n = await q.locator('.swap').count(), one = n === 1 ? 'card' : 'cards'; await q.getByLabel(/^Make the changes in a copy/).check(); await btn(q, `Swap ${n} ${one}`).click(); await q.getByRole('heading', { name: 'Needs work upgraded' }).first().waitFor(); await q.getByText(`Swapped ${n} ${one}`).waitFor(); await btn(q, 'Undo').click(); await q.getByRole('heading', { name: 'Needs work', exact: true }).first().waitFor();
  await q.goto(`http://localhost:${APP}/#/decks`); assert.equal(await q.locator('.deck-tile').count(), 1); await q.context().close();
});
await step('Playtest tells a pilot about the winning combos in a saved deck', async () => {
  const q = await phone();
  await q.goto(`http://localhost:${APP}/#/import?to=deck`);
  await q.getByLabel('Or paste a list').fill('Commander\n1 Tymna the Weaver\n1 Thrasios, Triton Hero\n\nDeck\n1 Kitchen Finks\n1 Elvish Archdruid\n96 Forest');
  await q.getByLabel('Deck name').fill('Test combo');
  await btn(q, /^Create deck with/).click();
  await q.getByRole('heading', { name: 'Test combo' }).first().waitFor();
  await btn(q, 'Deck options').click();
  await btn(q, /^Name, format/).click();
  await q.getByLabel('Format').selectOption({ label: 'Commander' });
  await btn(q, 'Save deck').click();
  await q.locator('.hero p', { hasText: 'Commander' }).waitFor();
  await stored(q, 'Test combo');
  await lab(q);
  await q.getByText('1 winning combo known').waitFor();
  await q.getByText(/Tymna the Weaver.*100 cards/).click();
  await q.getByText(/Kitchen Finks \+ Elvish Archdruid|Elvish Archdruid \+ Kitchen Finks/).waitFor(); await shot(q, '81-playtest-combo', true);
  await q.context().close();
});
await step('cards can be added by name, by camera or from a list, from the collection, a binder or a deck', async () => {
  const q = await phone(); await q.goto(`http://localhost:${APP}/#/import`); await q.getByLabel('Or paste a list').fill('Name,Quantity,Binder\nForest,1,Trades'); await btn(q, 'Import 1 card').click(); await q.locator('.album', { hasText: 'Trades' }).waitFor();
  assert.deepEqual(await q.getByRole('navigation').getByRole('button').allInnerTexts(), ['Collection', 'Decks', '', 'Search', 'Play', 'Account']); await shot(q, '80-collection', true);
  // From a binder, by name. The search stays put, and each tap adds one copy that Undo takes back.
  await q.locator('.album', { hasText: 'Trades' }).click(); await btn(q, 'Add cards').click(); await shot(q, '81-add-sheet'); await btn(q, /^Search by name/).click();
  assert.equal(await q.getByLabel('Adding to').locator('option:checked').textContent(), 'Binder: Trades'); await shot(q, '82-adding', true);
  await q.getByRole('searchbox').fill('sol ring'); await btn(q, 'Add Sol Ring to Trades', { exact: true }).click(); await btn(q, 'Add Sol Ring to Trades, 1 there').click(); await btn(q, 'Add Sol Ring to Trades, 2 there').waitFor(); await toast(q, 'Added Sol Ring'); await shot(q, '83-add-results'); await btn(q, 'Undo').last().click(); await btn(q, 'Add Sol Ring to Trades, 1 there').waitFor();
  await btn(q, 'Every printing', { exact: true }).click(); await btn(q, 'Add Sol Ring, Limited Edition Alpha 269, to Trades', { exact: true }).click(); await btn(q, 'Add Sol Ring, Limited Edition Alpha 269, to Trades, 1 there').waitFor(); await btn(q, 'Every printing', { exact: true }).click();
  // A deck made in the collection, filled by name, by scan and from a list.
  await tab(q, 'Decks'); await btn(q, 'New deck').last().click(); await q.getByLabel('Name').fill('Burn'); await q.getByLabel('Format').selectOption('modern'); await btn(q, 'Create deck').click();
  await btn(q, 'Add cards').click(); await btn(q, /^Search by name/).click(); await q.getByRole('searchbox').fill('lightning bolt'); await btn(q, 'Add Lightning Bolt to Burn', { exact: true }).click(); await btn(q, 'Add Lightning Bolt to Burn, 1 there').waitFor();
  await q.locator('.results .row-main', { hasText: 'Lightning Bolt' }).first().click(); await btn(q, 'Add this printing to Burn').click(); await toast(q, 'Added to Burn'); const print = new URLSearchParams(q.url().split('?')[1]).get('p'); await btn(q, 'Back').click(); await btn(q, 'Add Lightning Bolt to Burn, 2 there').waitFor(); const there = q.url();
  await btn(q, 'Done').click(); await q.locator('.standing', { hasText: '2 of 60 cards' }).waitFor(); await q.goto(there); await btn(q, 'Add Lightning Bolt to Burn, 2 there').waitFor();
  await q.evaluate((print) => { const deck = decodeURIComponent(location.hash).match(/deck:([\w-]+)/)[1]; localStorage.setItem('mtg-archive-scan-tray:device', JSON.stringify([{ key: 'a', print, name: 'Lightning Bolt', qty: 2, finish: 'nonfoil', sure: true, picked: true, binder: null, deck }])); }, print);
  const here = q.url().replace('#/search', '#/scan'); await q.goto(here); await q.reload(); await q.getByText('Deck: Burn').first().waitFor(); await q.getByText(/Also log these in my/).waitFor(); await shot(q, '84-scan-deck', true);
  await btn(q, 'Add 2 cards').click(); await toast(q, 'Added 2 cards to Burn'); await q.evaluate(() => { location.hash = '#/'; }); await q.getByPlaceholder('Search your 3 cards').waitFor(); await tab(q, 'Decks'); await q.locator('.deck-tile', { hasText: 'Burn' }).getByText('4 of 60 cards').waitFor(); await shot(q, '85-decks', true);
  await q.locator('.deck-tile').click(); await btn(q, 'Add cards').click(); await btn(q, /^Import a list/).click(); await q.getByLabel('Or paste a list').fill('3 Fireball\n\nSideboard\n2 Counterspell'); await btn(q, 'Add 5 cards to Burn').click(); await q.locator('.standing', { hasText: '7 of 60 cards' }).waitFor(); await q.getByText('Modern, 2 in sideboard').waitFor();
  // Decks have a place of their own.
  await nav(q, 'Collection'); await q.locator('.album', { hasText: 'Trades' }).waitFor(); await nav(q, 'Decks'); await q.locator('.deck-tile').waitFor();
  // Under the clock, iOS blurs a strip about 34 points deep below the safe area. Nothing to read may be in it.
  assert.equal(await q.locator('meta[name="apple-mobile-web-app-status-bar-style"]').getAttribute('content'), 'default');
  await q.evaluate(() => document.documentElement.style.setProperty('--top', '62px')); assert.ok((await q.locator('.header-row').boundingBox()).y >= 96); await shot(q, '86-under-clock');
  await q.context().close();
});
await step('cards meant for a deck or binder that was deleted wait for a new place', async () => {
  const q = await phone(), uuid = (s) => { const h = createHash('md5').update(s).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };
  await q.goto(`http://localhost:${APP}/#/import`); await q.getByLabel('Or paste a list').fill('Name,Quantity,Binder\nForest,1,Trades'); await btn(q, 'Import 1 card').click(); await q.locator('.album', { hasText: 'Trades' }).waitFor();
  await tab(q, 'Decks'); await btn(q, 'New deck').last().click(); await q.getByLabel('Name').fill('Burn'); await btn(q, 'Create deck').click(); await q.getByRole('heading', { name: 'Burn' }).first().waitFor(); const deck = q.url().split('deck/')[1];
  // Logging was left on from an earlier deck, which is when these used to slip into the collection.
  await q.evaluate(([deck, print]) => { localStorage.setItem('mtg-archive-pref-scan-log-deck', 'true'); localStorage.setItem('mtg-archive-scan-tray:device', JSON.stringify([{ key: 'a', print, name: 'Lightning Bolt', qty: 2, finish: 'nonfoil', sure: true, picked: true, binder: null, deck }])); }, [deck, uuid('Lightning Bolt/2xm 129 f')]);
  await btn(q, 'Deck options').click(); await btn(q, /^Delete/).click(); await btn(q, 'Delete deck').last().click(); await q.getByText('No decks yet').waitFor(); await q.waitForTimeout(800); await q.reload();
  await q.goto(`http://localhost:${APP}/#/scan?to=deck:${deck}`); await q.getByText('has been deleted. Nothing here is added').waitFor(); await q.getByText('Choose a place, the last one was deleted').waitFor(); assert.ok(await btn(q, 'Add 0 cards').isDisabled()); await shot(q, '87-deleted-deck', true);
  await q.getByLabel('Put them in').selectOption({ label: 'Binder: Trades' }); await btn(q, 'Add 2 cards').click(); await toast(q, 'Added 2 cards to Trades');
  await q.goto(`http://localhost:${APP}/#/search?to=deck:${deck}`); await q.getByLabel('That deck was deleted. Where should cards go now?').waitFor(); await q.getByRole('searchbox').fill('sol ring'); assert.ok(await btn(q, 'Add Sol Ring to a deck that was deleted').isDisabled()); await q.getByLabel('That deck was deleted. Where should cards go now?').selectOption({ label: 'Binder: Trades' }); await btn(q, 'Add Sol Ring to Trades', { exact: true }).click(); await btn(q, 'Add Sol Ring to Trades, 1 there').waitFor();
  await q.goto(`http://localhost:${APP}/#/import?to=deck:${deck}`); await q.getByLabel('Or paste a list').fill('1 Fireball'); await q.getByText('The deck you chose has been deleted').waitFor(); assert.ok(await btn(q, 'Create deck with 1 card').isDisabled()); await q.getByLabel('Put them in').selectOption({ label: 'A new deck' }); await btn(q, 'Create deck with 1 card').click(); await q.getByText('Fireball').first().waitFor();
  await nav(q, 'Collection'); await q.getByPlaceholder('Search your 4 cards', { exact: true }).waitFor(); await q.context().close();
});
await step('yesterday’s changes can be taken back, and a deck can go back to an earlier version', async () => {
  const q = await phone(); await q.goto(`http://localhost:${APP}/#/import`); await q.getByLabel('Or paste a list').fill('Name,Quantity,Binder\nForest,3,Trades\nSol Ring,1,Trades'); await btn(q, 'Import 4 cards').click(); await q.locator('.album', { hasText: 'Trades' }).waitFor();
  await btn(q, 'Settings').click(); await q.getByText('Everything is saved on this device.').waitFor(); await q.getByText('No backup file yet.').waitFor(); assert.equal(await q.getByText('In your account').count(), 0); await shot(q, '90-safety', true);
  await q.goto(`http://localhost:${APP}/#/import?to=deck`); await q.getByLabel('Or paste a list').fill('4 Llanowar Elves\n4 Elvish Mystic'); await q.getByLabel('Deck name').fill('Elves'); await btn(q, 'Create deck with 8 cards').click(); await q.waitForURL(/#\/deck\//);
  // Two later edits, a day on: one card out, another in, and a note.
  await q.goto(`http://localhost:${APP}/#/import${new URL(q.url()).hash.replace('#/deck/', '?to=deck:')}`); await q.getByLabel('Or paste a list').fill('2 Forest'); await btn(q, 'Add 2 cards to Elves').click(); await q.waitForURL(/#\/deck\//);
  await btn(q, 'Deck options').click(); await btn(q, /^Name, format/).click(); await q.getByLabel('Notes').fill('Won on Friday'); await btn(q, 'Save').click();
  await btn(q, 'Deck options').click(); await btn(q, /^History/).click(); await btn(q, 'Name this version').click(); await q.getByRole('textbox', { name: 'Name' }).fill('With lands'); await btn(q, 'Keep it').click(); await btn(q, /^With lands/).waitFor(); await shot(q, '91-deck-history', true);
  await btn(q, /returns|removes 2/).first().click(); await q.getByText('2 Forest').waitFor(); await q.getByRole('heading', { name: 'The notes are different now' }).waitFor(); await shot(q, '92-deck-restore'); await btn(q, 'Restore this version').click(); await toast(q, 'Earlier version restored');
  await btn(q, /^With lands/).click(); await q.getByText('+2 Forest').waitFor(); await btn(q, 'Close').last().click(); await q.waitForTimeout(600); await q.reload();
  // After closing the app: the restore is itself in the history, and so is everything else.
  await q.goto(`http://localhost:${APP}/#/history`); await btn(q, /^Restore: changed deck Elves/).waitFor(); await btn(q, /^Import: added 4 cards to Trades, made binder Trades/).waitFor(); await shot(q, '93-history', true);
  await btn(q, /^Restore: changed deck Elves/).click(); await q.getByRole('heading', { name: 'Taking it back now' }).waitFor(); await shot(q, '94-take-back'); await btn(q, 'Take this back').click(); await toast(q, 'Change taken back');
  // Opened again, it says it was taken back, and offers only to bring it back.
  await q.goto(`http://localhost:${APP}/#/history`); await btn(q, /^Restore: changed deck Elves.*Taken back/).click(); await q.getByRole('heading', { name: 'Already taken back' }).waitFor(); assert.equal(await btn(q, 'Take this back').count(), 0); await shot(q, '94b-already'); await btn(q, 'Close').last().click();
  // A deleted binder comes back with its cards in it.
  await nav(q, 'Collection'); await q.locator('.album', { hasText: 'Trades' }).click(); await btn(q, 'Binder options').click(); await btn(q, /^Delete/).click(); await shot(q, '95-delete-binder'); await btn(q, /^Delete the binder and its cards/).click(); await q.getByRole('dialog').last().getByRole('button', { name: /Delete/ }).last().click(); await toast(q, 'Deleted Trades');
  await q.goto(`http://localhost:${APP}/#/history`); await btn(q, 'Recently deleted').click(); await btn(q, /Trades/).first().waitFor(); await shot(q, '96-deleted', true); await btn(q, /Trades/).first().click(); await btn(q, 'Take this back').click(); await q.getByText('Nothing deleted').waitFor(); await nav(q, 'Collection'); await q.locator('.album', { hasText: 'Trades' }).getByText('4 cards').waitFor();
  await q.context().close();
});
await step('a scan says what it will change, keeps what isn’t certain, and is never added twice', async () => {
  const q = await phone(), uuid = (s) => { const h = createHash('md5').update(s).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; }, bolt = uuid('Lightning Bolt/2xm 129 f');
  const tray = (rows) => q.evaluate((rows) => localStorage.setItem('mtg-archive-scan-tray:device', JSON.stringify(rows)), rows), row = (key, qty, more = {}) => ({ key, print: bolt, name: 'Lightning Bolt', qty, finish: 'nonfoil', sure: true, picked: true, binder: null, ...more });
  await q.goto(`http://localhost:${APP}/#/decks`); await btn(q, 'New deck').last().click(); await q.getByLabel('Name').fill('Burn'); await btn(q, 'Create deck').click(); await q.waitForURL(/#\/deck\//); const deck = q.url().split('deck/')[1]; await stored(q, 'Burn');
  // 48 scanned, two of them in doubt.
  await tray([row('a', 46), row('b', 2, { sure: false, picked: false })]); await q.reload(); await q.goto(`http://localhost:${APP}/#/scan`); await q.getByText('Adds 46 cards to your collection.').waitFor(); await btn(q, 'Add 46 confirmed').click(); await toast(q, 'Added 46 cards'); await q.reload(); await btn(q, 'Check 2 cards').waitFor(); await btn(q, 'Clear').click();
  // For a deck, then for a deck and the collection. Undo takes both back.
  await tray([row('c', 1, { deck })]); await q.reload(); await q.getByText('Adds 1 card to the deck Burn. Your collection stays the same.').waitFor(); await q.getByRole('checkbox').check(); await q.getByText('Adds 1 card to your collection and 1 card to the deck Burn.').waitFor(); await shot(q, '97-net-effect', true);
  await btn(q, 'Add 1 card').click(); await toast(q, 'Added 1 card to Burn'); await btn(q, 'Undo').click(); await btn(q, 'Add 1 card').waitFor(); await q.getByRole('checkbox').uncheck(); await btn(q, 'Add 1 card').click(); await q.getByText('Cards appear here as they’re read').waitFor();
  // The app closes after the cards are added, and before they leave the tray.
  await tray([row('d', 3)]); await q.evaluate(() => new Promise((ok) => { const r = indexedDB.open('mtg-archive'); r.onsuccess = () => { const t = r.result.transaction('meta', 'readwrite'); t.objectStore('meta').put({ d: 2 }, 'r:x'); t.oncomplete = () => { r.result.close(); ok(); }; }; }));
  await q.reload(); await toast(q, '2 cards had already been added when the app closed'); await btn(q, 'Add 1 card').waitFor(); await q.reload(); await btn(q, 'Add 1 card').waitFor();
  // No room to write the tray down.
  await q.evaluate(() => { const real = Storage.prototype.setItem; window.room = () => { Storage.prototype.setItem = real; }; Storage.prototype.setItem = function (k, v) { if (k.includes('scan-tray')) throw new DOMException('full', 'QuotaExceededError'); real.call(this, k, v); }; });
  await btn(q, 'One more').click(); await q.getByText('These scans are only in memory').waitFor(); await shot(q, '98-only-in-memory', true); await q.evaluate(() => window.room()); await btn(q, 'Try saving again').click(); await q.getByText('These scans are only in memory').waitFor({ state: 'detached' }); await btn(q, 'Clear').click();
  await nav(q, 'Collection'); await q.getByPlaceholder('Search your 46 cards').waitFor(); await tab(q, 'Decks'); await q.locator('.deck-tile').getByText(/, 1 (of \d+ )?card/).waitFor(); await q.context().close();
});
await step('the same list can be compared, so only what’s missing is added', async () => {
  const q = await phone(), csv = (n) => `Name,Set code,Collector number,Quantity,Condition,Binder\nLightning Bolt,2xm,129,${n},NM,Trades\nSol Ring,lea,269,1,NM,Trades`;
  const paste = async (t) => { await q.goto(`http://localhost:${APP}/#/import`); await q.getByLabel('Or paste a list').fill(t); };
  await paste(csv(3)); await btn(q, 'Import 4 cards').click(); await q.locator('.album').first().waitFor();
  await paste(csv(3)); await q.getByText('You already imported this same list').waitFor(); await btn(q, 'Add what’s missing').click(); assert.ok(await btn(q, 'Nothing to add').isDisabled());
  await paste(''); await paste(csv(5)); await btn(q, 'Add what’s missing').click(); await btn(q, 'Add 2 cards', { exact: true }).waitFor(); await shot(q, '99-compare', true); await btn(q, 'Add 2 cards', { exact: true }).click(); await q.getByPlaceholder('Search your 6 cards').waitFor();
  await paste(csv(5).replace(/NM/, 'LP')); await btn(q, 'Add what’s missing').click(); await q.getByText('5 cards are here, but logged differently').waitFor(); await shot(q, '99-compare-near', true); await btn(q, 'They’re the same cards').click(); await btn(q, 'Nothing to add').waitFor(); await btn(q, 'They’re extra, add them').click(); await btn(q, 'Add 5 cards').waitFor(); await q.context().close();
});
await step('one copy of three can be tagged, and a Smart Binder finds it after new names, a backup and a restore', async () => {
  let q = await phone(); const LIST = 'Name,Set code,Collector number,Quantity,Binder,Page,Pocket\nSol Ring,CMR,472,3,Commander,14,6\nLightning Bolt,LEA,161,1,Commander,14,7\nForest,FDN,280,4,,,';
  await q.goto(`http://localhost:${APP}/#/import`); await q.getByLabel('Or paste a list').fill(LIST); await btn(q, 'Import 8 cards').click(); await q.locator('.album', { hasText: 'Commander' }).click();
  await btn(q, /^Sol Ring/).click(); await btn(q, /^Tags/).click(); await q.getByText('3 of 3 copies here').waitFor(); await btn(q, 'One fewer').click(); await btn(q, 'One fewer').click(); await q.getByText('1 of 3 copies here').waitFor();
  await q.getByLabel('New tag').fill('Available for trade'); await btn(q, 'Add tag').click(); await q.getByText('Adds “Available for trade” to 1 copy.').waitFor(); await shot(q, '100-tag-copies', true); await btn(q, 'Tag 1 copy').click(); await toast(q, 'Tagged 1 Sol Ring');
  await q.locator('.header p', { hasText: '4 cards' }).waitFor(); await btn(q, 'Pages', { exact: true }).click(); await q.getByLabel('Page', { exact: false }).first().waitFor(); await q.locator('.pager input').fill('14'); await btn(q, /^Pocket 6, holds 2 Sol Ring, 1 Sol Ring|^Pocket 6, holds 1 Sol Ring, 2 Sol Ring/).waitFor(); await btn(q, 'Cards', { exact: true }).click();
  // Several at once, with the number of copies said first.
  await btn(q, 'Select', { exact: true }).click(); await btn(q, 'Select all 4').click(); await shot(q, '101-selecting', true); await btn(q, 'Tag', { exact: true }).click(); await q.getByText('On 1 of 4 now').waitFor(); await q.getByLabel('New tag').fill('Signed'); await btn(q, 'Add tag').click(); await q.getByText('Adds “Signed” to 4 copies.').waitFor(); await shot(q, '102-tag-many', true); await btn(q, 'Tag 4 cards').click(); await toast(q, 'Tagged 4 cards'); await btn(q, 'Undo').last().click();
  // From the tag to a search, and from that to a Smart Binder.
  await nav(q, 'Collection'); await btn(q, /^Tags/).click(); await btn(q, /^Available for trade/).waitFor(); await shot(q, '103-tags', true); await btn(q, /^Available for trade/).click(); await btn(q, /^See its cards/).click(); await q.locator('.results .row', { hasText: 'Sol Ring' }).waitFor(); await q.getByText('Tagged Available for trade').waitFor(); await shot(q, '104-tag-search', true);
  await btn(q, 'Save search').click(); await q.getByLabel('Name', { exact: true }).fill('Trades'); await q.getByLabel('Show it with my binders').check(); await btn(q, 'Save', { exact: true }).click(); await q.locator('.count', { hasText: '1 card' }).waitFor(); const smart = q.url();
  const still = async (w) => { await w.goto(smart); await w.locator('.results .row', { hasText: 'Sol Ring' }).waitFor(); await w.locator('.scope small', { hasText: '1 copy' }).waitFor(); };
  await q.goto(`http://localhost:${APP}/#/tags`); await btn(q, /^Available for trade/).click(); await btn(q, 'Rename').click(); await q.getByLabel('Name', { exact: true }).fill('signed'); await q.getByText('You already have a tag called Signed.').waitFor(); assert.ok(await btn(q, 'Save name').isDisabled()); await q.getByLabel('Name', { exact: true }).fill('Swaps'); await btn(q, 'Save name').click(); await btn(q, /^Swaps/).waitFor();
  await nav(q, 'Collection'); await q.locator('.album', { hasText: 'Commander' }).click(); await btn(q, 'Binder options').click(); await btn(q, /^Edit binder/).click(); await q.getByLabel('Name', { exact: true }).fill('Good cards'); await q.getByLabel('Where it’s kept').fill('Office, top shelf'); await shot(q, '105-binder-shelf', true); await btn(q, 'Save binder').click(); await q.getByText('4 cards, Office, top shelf').waitFor(); await still(q);
  await nav(q, 'Collection'); await btn(q, 'More for your collection').click(); await btn(q, /^Export/).click(); await q.getByText('go only into a full backup').waitFor(); const [file] = await Promise.all([q.waitForEvent('download'), btn(q, /^Full backup/).click()]); const text = await (await import('node:fs/promises')).readFile(await file.path(), 'utf8'); await q.context().close();
  q = await phone(); await q.goto(`http://localhost:${APP}/#/import`); await q.locator('input[type=file]').first().setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await q.getByText('Tags to bring back: Signed, Swaps.').waitFor(); await btn(q, 'Restore', { exact: true }).click(); await toast(q, 'Backup restored'); await still(q); await q.getByText('Good cards · Page 14 · Pocket 6').waitFor(); await shot(q, '106-smart-restored', true);
  // Without its tag the search stops, rather than finding every card, and can be mended.
  await q.goto(`http://localhost:${APP}/#/tags`); await btn(q, /^Swaps/).click(); await btn(q, 'Delete tag').click(); await q.getByText('It comes off 1 card').waitFor(); await q.getByText('Trades will be paused').waitFor(); await shot(q, '107-delete-tag'); await btn(q, 'Delete tag').last().click(); await q.goto(smart); await q.getByText('This search is paused.').waitFor(); assert.equal(await q.locator('.results').count(), 0); await shot(q, '108-tag-gone', true);
  await q.getByLabel('Use another tag').selectOption({ label: 'Signed' }); await btn(q, 'Save changes').click(); await toast(q, 'Search updated'); await q.evaluate(() => { location.hash = '#/history'; }); await btn(q, /Deleted tag Swaps|deleted tag Swaps/).or(btn(q, /Took a tag off/)).first().waitFor(); await shot(q, '109-tag-history', true); await q.context().close();
});
await step('a pick list follows the shelf, keeps its ticks, and moves cards only when asked', async () => {
  const uid = (c) => `${c === 'm' ? 'c' : c}`.repeat(8) + '-0000-4000-8000-000000000000';
  const q = await phone(); await q.goto(`http://localhost:${APP}/#/import`);
  await q.getByLabel('Or paste a list').fill('Name,Set code,Collector number,Quantity,Binder,Binder layout,Page,Side,Pocket,Divider,Binder ID\n' + [['Sol Ring', 'CMR', 472, 1, 'Main', '9 pockets', 2, 'front', 1, '', uid('m')], ['Harmonize', 'CMR', 233, 1, 'Main', '9 pockets', 1, 'back', 2, '', uid('m')], ['Lightning Bolt', 'LEA', 161, 2, 'Main', '9 pockets', 1, 'front', 5, '', uid('m')], ['Serra Angel', 'LEA', 39, 1, 'Main', '9 pockets', '', '', '', '', uid('m')], ['Counterspell', 'ICE', 64, 1, 'Long box', 'Box', '', '', '', 'Blue', uid('a')], ['Putrefy', 'CMR', 289, 1, 'Long box', 'Box', '', '', '', 'Multicolor', uid('b')], ['Forest', 'FDN', 280, 1, '', '', '', '', '', '', '']].map((r) => r.join()).join('\n'));
  await btn(q, 'Import 8 cards').click(); await q.locator('.album', { hasText: 'Main' }).waitFor(); await btn(q, 'Select', { exact: true }).click(); await btn(q, 'Select all 8').click(); await btn(q, 'Pick list').click(); await q.getByText('8 cards from your selection').waitFor(); await shot(q, '110-make-pick', true); await btn(q, 'Make the list').click();
  const order = async () => (await q.locator('.pick').allInnerTexts()).map((t) => t.split('\n')[0]), titles = async () => (await q.locator('.pick-stop h2').allInnerTexts());
  await q.getByText('0 of 8 found').waitFor(); assert.deepEqual(await order(), ['Lightning Bolt', 'Harmonize', 'Sol Ring', 'Serra Angel', 'Counterspell', 'Putrefy', 'Forest']); const t = await titles(); assert.equal(t.length, 4); assert.equal(t[0], 'Main'); assert.equal(t[3], 'Not in a binder'); assert.notEqual(t[1], t[2]);
  await q.getByText('No pocket chosen').waitFor(); await btn(q, /^Lightning Bolt/).click(); await btn(q, /^Forest/).click(); await q.getByText('3 of 8 found').waitFor(); await shot(q, '111-pick', true);
  // Ticks outlive the app, and change nothing about the cards.
  await q.waitForTimeout(300); await q.reload(); await q.getByText('3 of 8 found').waitFor(); await nav(q, 'Collection'); await q.getByPlaceholder('Search your 8 cards').waitFor(); await btn(q, /^Pick list/).waitFor(); await shot(q, '112-pick-banner'); await btn(q, /^Pick list/).click();
  await btn(q, 'Move the ticked cards').click(); await q.getByLabel('Binder', { exact: true }).selectOption({ label: 'Main' }); await q.getByText('This moves 1 card to Main').waitFor(); await q.getByText('2 cards are there already').waitFor(); await shot(q, '113-move-ticked', true); await btn(q, 'Move 1 card').click(); await toast(q, 'Moved 1 card to Main'); await q.getByText('2 of 7 found').waitFor(); await btn(q, 'Undo').last().click(); await q.getByText('3 of 8 found').waitFor(); assert.equal((await titles()).length, 4);
  await btn(q, 'Finish').click(); await toast(q, 'Your cards are unchanged'); assert.equal(await btn(q, /^Pick list/).count(), 0);
  // For a deck: which copies to fetch, and what isn't owned.
  await q.goto(`http://localhost:${APP}/#/import?to=deck`); await q.getByLabel('Or paste a list').fill('Deck\n4 Lightning Bolt\n1 Sol Ring'); await q.getByLabel('Deck name').fill('Burn'); await btn(q, /^Create deck with/).click(); await q.getByRole('heading', { name: 'Burn' }).first().waitFor(); await btn(q, 'Deck options').click(); await btn(q, /^Pick list/).click(); await q.getByText('2 cards aren’t in your collection').waitFor(); await btn(q, 'Make the list').click(); await q.getByText('0 of 3 found').waitFor(); await q.getByText('2 Lightning Bolt').waitFor(); await shot(q, '114-pick-deck', true);
  // The next free pocket is worked out from what's there, backs included, and fills the gap.
  await nav(q, 'Collection'); await q.locator('.album', { hasText: 'Main' }).click(); await btn(q, /^Serra Angel/).click(); await btn(q, /Choose its place/).click(); await btn(q, /^Next free: page 2, pocket 2/).click(); await btn(q, 'Pocket 2, chosen').waitFor(); await shot(q, '115-next-free', true); await btn(q, 'Save this place').click(); await toast(q, 'Serra Angel: Main, page 2, pocket 2'); await q.context().close();
});
await step('the cards a deck is missing go on the wants list in one tap', async () => {
  const q = await phone(); await q.goto(`http://localhost:${APP}/#/import`); await q.getByLabel('Or paste a list').fill('1 Lightning Bolt\n40 Forest'); await btn(q, /^Import 41 cards/).click(); await q.getByPlaceholder('Search your 41 cards').waitFor();
  await q.goto(`http://localhost:${APP}/#/import?to=deck`); await q.getByLabel('Or paste a list').fill('Deck\n4 Lightning Bolt\n2 Counterspell\n54 Forest'); await q.getByLabel('Deck name').fill('Far off'); await btn(q, /^Create deck with/).click(); await q.getByRole('heading', { name: 'Far off' }).first().waitFor();
  await btn(q, '19 to find').click(); await q.getByText('Far off needs 19 cards you don’t own. 14 are basic lands, which stay off your wants.').waitFor(); await shot(q, '125-missing'); await btn(q, 'Add 5 cards to wants').click(); await toast(q, 'Added 5 cards to your wants'); await q.getByText('Need 3, 3 on your wants').waitFor(); await btn(q, 'Undo').click(); await btn(q, 'Add 5 cards to wants').click(); await toast(q, 'Added 5 cards to your wants'); await shot(q, '125b-added');
  await btn(q, 'All on your wants').click(); await q.getByText('2 cards wanted').waitFor(); await shot(q, '126-wanted', true);
  // One fewer wanted, and the deck tops it back up instead of adding everything again.
  await btn(q.getByRole('group', { name: 'How many Counterspell' }), 'One fewer').click(); await q.goto(`http://localhost:${APP}/#/decks`); await q.getByText('Far off', { exact: true }).click(); await btn(q, 'Deck options').click(); await btn(q, /^Missing cards/).click(); await btn(q, 'Add 1 card to wants').click(); await btn(q, 'All on your wants').waitFor(); await q.context().close();
});
await step('what can I build sorts the lists, shares cards between them, and finds a stand-in', async () => {
  const q = await phone(); await q.goto(`http://localhost:${APP}/#/import`); await q.getByLabel('Or paste a list').fill('4 Lightning Bolt (LEA) 161\n3 Goblin Grenade\n60 Forest\n1 Ezuri, Renegade Leader\n1 Sol Ring'); await btn(q, /^Import 69 cards/).click(); await q.getByPlaceholder('Search your 69 cards').waitFor();
  await q.goto(`http://localhost:${APP}/#/build`); await q.getByText('No deck lists yet').waitFor();
  const add = async (name, format, list) => { await q.goto('about:blank'); await q.goto(`http://localhost:${APP}/#/import?to=deck`); await q.getByLabel('Or paste a list').fill(list); await q.getByLabel('Deck name').fill(name); await btn(q, /^Create deck with/).click(); await q.getByRole('heading', { name }).first().waitFor(); await btn(q, 'Deck options').click(); await btn(q, /^Name, format/).click(); await q.getByLabel('Format').selectOption({ label: format }); await btn(q, 'Save deck').click(); await q.locator('.hero p', { hasText: format }).waitFor(); await stored(q, name); };
  await add('Burn', 'Modern', 'Deck\n4 Lightning Bolt\n56 Forest'); await add('Bolts', 'Modern', 'Deck\n4 Lightning Bolt\n2 Goblin Grenade\n54 Forest'); await add('Goblins', 'Modern', 'Deck\n4 Lightning Bolt\n4 Goblin Grenade\n52 Forest'); await add('Elves', 'Commander', 'Commander\n1 Ezuri, Renegade Leader\n\nDeck\n1 Sol Ring\n50 Forest');
  await nav(q, 'Decks'); await btn(q, /^What can I build/).waitFor(); await shot(q, '120-decks', true); await btn(q, /^What can I build/).click();
  await q.getByText('Your cards can make 2 of 4 decks, one at a time.').waitFor(); const heads = await q.locator('main section h2').allInnerTexts(); assert.deepEqual(heads, ['Ready to build', 'Missing some cards', 'Still a draft', 'What counts']);
  await btn(q, /^Elves/).getByText('52 listed').waitFor(); await btn(q, /^Goblins/).getByText('59 / 60').waitFor(); await shot(q, '121-build', true);
  // Every line of an unfinished list is owned, and it still isn't called ready.
  await btn(q, /^Elves/).click(); await q.getByText('Add 48 more cards to reach 100.').waitFor(); await shot(q, '122-draft', true); await btn(q, 'Close').click();
  // Both can be built, but not at the same time.
  await btn(q, 'All at once').click(); await btn(q, 'Burn', { exact: true }).click(); await btn(q, 'Bolts', { exact: true }).click(); await q.getByText(/Built together, these 2 decks are 54 cards short/).waitFor(); await q.getByText('I always have enough basic lands').click(); await q.getByText(/Built together, these 2 decks are 4 cards short/).waitFor(); await btn(q, 'What Bolts is missing').waitFor(); assert.equal(await btn(q, 'What Burn is missing').count(), 0); await shot(q, '123-together', true);
  await btn(q, 'What Bolts is missing').click(); await q.getByText('Burn uses 4. You own 4 in all').waitFor(); const gapSheet = q.getByRole('dialog', { name: 'Bolts' }); await btn(gapSheet, 'Add 4 cards to wants').click(); await toast(q, 'Added 4 cards to your wants'); await btn(gapSheet, 'All on your wants').waitFor(); await btn(q, 'Undo').click(); await btn(gapSheet, 'Add 4 cards to wants').waitFor(); await shot(q, '124-gaps', true); await btn(q, 'Close').click();
  await btn(q, /^Burn, number 1/).click(); await btn(q, 'Burn', { exact: true }).click(); await btn(q, 'What Burn is missing').waitFor(); assert.equal(await btn(q, 'What Bolts is missing').count(), 0, 'the one chosen first gets its cards');
  // Looking changes nothing. Choosing a stand-in changes only that list, and can be undone.
  const list = () => q.evaluate(() => new Promise((ok) => { const r = indexedDB.open('mtg-archive'); r.onsuccess = () => { const g = r.result.transaction('items').objectStore('items').getAll(); g.onsuccess = () => ok(JSON.stringify(g.result.map((x) => x.data).filter(Boolean))); }; })), before = await list();
  await btn(q, 'One at a time').click(); await btn(q, /^Goblins/).click(); await btn(q, 'Find a replacement for Goblin Grenade').click(); await btn(q, 'All legal', { exact: true }).click(); await q.locator('.gap').first().waitFor(); await shot(q, '125-replace', true); assert.equal(await q.locator('.gap', { hasText: 'Lightning Bolt' }).count(), 0, 'a fifth copy is never offered'); assert.equal(await list(), before);
  const use = btn(q, /instead of Goblin Grenade$/).first(); await use.click(); await toast(q, /^Swapped Goblin Grenade for/); await q.waitForTimeout(300); assert.notEqual(await list(), before); await btn(q, 'Undo').last().click(); await btn(q, /^Goblins/).getByText('59 / 60').waitFor();
  await q.goto(`http://localhost:${APP}/#/goals`); await btn(q, /^2 decks you can build/).waitFor(); await shot(q, '126-worth-a-look', true);
  await q.goto(`http://localhost:${APP}/#/decks`); await q.locator('.deck-tile', { hasText: 'Goblins' }).click(); await q.locator('.row', { hasText: 'Goblin Grenade' }).click(); await btn(q, /^Find a replacement/).click(); await q.getByText('For the copy you don’t have in Goblins').waitFor(); await q.context().close();
});
await step('a deck’s artwork can be saved, stopped, finished later and removed', async () => {
  const q = await phone(), picture = await q.screenshot({ clip: { x: 0, y: 0, width: 63, height: 88 } }), asked = []; let fail = (u) => asked.length > 4;
  await q.context().route(/cards\.scryfall\.io/, (r) => { const u = r.request().url(); if (!u.includes('/normal/')) return r.abort(); asked.push(u); return fail(u) ? r.abort() : r.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: picture }); });
  await q.goto(`http://localhost:${APP}/#/import?to=deck`); await q.getByLabel('Or paste a list').fill('Deck\n4 Lightning Bolt\n4 Delver of Secrets\n20 Island\n20 Forest\n4 Counterspell\n4 Serra Angel\n4 Harmonize'); await q.getByLabel('Deck name').fill('Trip'); await btn(q, /^Create deck with/).click(); await q.getByRole('heading', { name: 'Trip' }).first().waitFor(); await stored(q, 'Trip');
  // Seven cards, one with two faces, however many copies.
  await btn(q, 'Deck options').click(); await btn(q, /^Artwork for offline/).click(); await q.getByText('0 of 8 pictures saved').waitFor(); await q.getByText('Less than 1 MB').waitFor(); await shot(q, '130-art', true); await btn(q, 'Save 8 pictures').click();
  await q.getByText('The connection was lost. What arrived is kept.').waitFor(); await q.getByText('4 of 8 pictures saved').waitFor(); await shot(q, '131-art-lost', true);
  // Opened again later, only the rest is fetched.
  asked.length = 0; fail = () => false; await q.waitForTimeout(200); // WebKit's test browser forgets saved files on reload, even for a page with nothing else on it, so there the deck is only left and opened again.
  if (safari) { const at = q.url(); await btn(q, 'Close').click(); await nav(q, 'Collection'); await q.goto(at); } else await q.reload();
  await btn(q, 'Deck options').click(); await btn(q, /^Artwork for offline/).getByText('4 of 8 pictures saved').waitFor(); await btn(q, /^Artwork for offline/).click(); await btn(q, 'Save the 4 missing pictures').click(); await q.getByText('All 8 pictures saved').waitFor(); assert.equal(asked.length, 4); await shot(q, '132-art-done', true);
  // What the system clears is noticed.
  await q.evaluate(async () => { const c = await caches.open('deck-art-1'); await c.delete((await c.keys())[0]); }); await q.goto(`http://localhost:${APP}/#/settings`); await btn(q, /^Deck artwork/).click(); await btn(q, /^Trip/).getByText('7 of 8 pictures saved').waitFor(); await shot(q, '133-artwork', true);
  await btn(q, 'Remove all artwork').click(); await btn(q, 'Remove artwork', { exact: true }).click(); await toast(q, 'Artwork removed'); await btn(q, /^Trip/).getByText('8 pictures').waitFor(); assert.equal(await q.evaluate(async () => (await (await caches.open('deck-art-1')).keys()).length), 0); await nav(q, 'Decks'); await q.locator('.deck-tile', { hasText: 'Trip' }).waitFor(); await q.context().close();
});
const desk = (opts = {}) => phone({ isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: undefined, viewport: { width: 1440, height: 900 }, ...opts });
/** A computer with the list logged, and two decks that share some cards. */
const deskWithCards = async (opts) => {
  const q = await desk(opts); await q.goto(`http://localhost:${APP}/#/import`); await q.getByLabel('Or paste a list').fill(LIST); await btn(q, /^Import 77 cards/).click(); await q.locator('.album', { hasText: 'Trades' }).waitFor();
  for (const [name, list] of [['Elf Party', '4 Llanowar Elves\n2 Imperious Perfect\n1 Sol Ring\n20 Forest'], ['Burn', '4 Lightning Bolt\n1 Sol Ring\n20 Forest']]) { await q.goto(`http://localhost:${APP}/#/import?to=deck`); await q.getByLabel('Or paste a list').fill(`Deck\n${list}`); await q.getByLabel('Deck name').fill(name); await btn(q, /^Create deck with/).click(); await q.getByRole('heading', { name }).first().waitFor(); }
  return q;
};
const place = (q, name) => q.locator('.rail .place', { hasText: name }), side = (q) => q.locator('.side');
const cells = (q) => q.locator('.page .cell');

await step('the app opens as a gallery, and everything in it still leads somewhere', async () => {
  const q = await phone({ gallery: true }); await q.goto(`http://localhost:${APP}/#/import`); await q.getByLabel('Or paste a list').fill(LIST); await btn(q, /^Import 77 cards/).click();
  // Every card on one wall, three across, under the binders. The number of copies is on the picture.
  const wall = q.locator('.cell .tile'); await wall.first().waitFor(); const at = await wall.evaluateAll((l) => l.slice(0, 4).map((x) => Math.round(x.getBoundingClientRect().top))); assert.ok(at[0] === at[2] && at[3] > at[0], `three to a row: ${at}`);
  assert.equal(await q.locator('.tile', { has: q.locator('.pill-n', { hasText: /^30$/ }) }).getAttribute('aria-label'), 'Forest, Foundations 280, 30 copies'); await shot(q, '300-wall', true);
  await btn(q, /^Newest first\. Sort and layout/).click(); await btn(q, 'Name', { exact: true }).click(); await btn(q, 'High to low, Z to A').waitFor(); await btn(q, 'Low to high, A to Z').click(); await btn(q, 'Close').click(); await btn(q, /^Name\. Sort/).waitFor();
  // By price, dearest first. Prices show only while that's the order, and cards without one come last.
  assert.equal(await q.getByText('$').count(), 0); await btn(q, /^Name\. Sort/).click(); await btn(q, 'Price', { exact: true }).click(); await btn(q, 'Close').click(); await btn(q, /^Top price\. Sort/).waitFor(); await q.getByText(/^TCGplayer market price per copy/).waitFor();
  const costs = async () => (await wall.evaluateAll((l) => l.map((x) => x.querySelector('.tile-price')?.textContent ?? ''))).map((t) => +t.replace(/[$,]/g, '')); { const l = await costs(), n = l.filter(Boolean); assert.ok(n.length > 1, `priced: ${l}`); assert.deepEqual(l.slice(0, n.length), n.slice().sort((a, b) => b - a)); } await q.locator('.wall-head').evaluate((x) => x.scrollIntoView()); await shot(q, '301-wall-price');
  await btn(q, 'Show names').click(); await q.locator('.name-row em').first().waitFor(); await q.locator('.wall-head').evaluate((x) => x.scrollIntoView()); await shot(q, '301-names-price'); await btn(q, 'Show pictures').click();
  await btn(q, /^Top price\. Sort/).click(); await btn(q, 'List', { exact: true }).click(); await btn(q, 'Lowest first').click(); await btn(q, 'Close').click(); await btn(q, /^Lowest price\. Sort/).waitFor(); await q.locator('.wall-head').evaluate((x) => x.scrollIntoView()); await shot(q, '301-list-price'); { const t = (await q.locator('.qty-price b').allInnerTexts()).map((x) => +x.replace(/[$,]/g, '')).filter((x) => x > 0); assert.deepEqual(t, t.slice().sort((a, b) => a - b)); }
  await btn(q, /^Lowest price\. Sort/).click(); await btn(q, 'Pictures', { exact: true }).click(); await btn(q, 'Name', { exact: true }).click(); await btn(q, 'Close').click(); assert.equal(await q.getByText('$').count(), 0);
  // The app says what it's called.
  await q.locator('.header').getByRole('img', { name: 'Deckhold' }).waitFor();
  // Names instead of pictures. A name opens its card's picture, and the choice is kept.
  await btn(q, 'Show names').click(); await btn(q, /^Forest, Foundations 280, 30 copies/).click(); await q.locator('.sheet .peek .card-img').waitFor(); await shot(q, '304-peek'); await q.locator('.sheet').getByRole('link', { name: /^Rulings/ }).waitFor(); await btn(q, 'Card options').click(); await q.locator('.sheet .peek').waitFor({ state: 'detached' }); await q.locator('.sheet').waitFor(); await btn(q, 'Close').click(); assert.equal(await q.locator('.cell .tile').count(), 0); await shot(q, '305-names', true);
  await q.reload(); await q.locator('.name-row').first().waitFor(); await btn(q, 'Show pictures').click(); await wall.first().waitFor();
  // Prices and rulings sit right under a card's picture, in the first screenful.
  await q.locator('.tile', { hasText: 'Lightning Bolt' }).first().or(btn(q, /^Lightning Bolt,/).first()).first().click(); await q.locator('.sheet').getByRole('button', { name: /^Prices/ }).waitFor(); await btn(q, 'View card').click();
  const rulings = q.locator('.card-page').getByRole('link', { name: /^Rulings/ }); await rulings.waitFor(); assert.match(await rulings.getAttribute('href'), /^https:\/\/scryfall\.com\/card\//); await shot(q, '306-card');
  assert.ok(await rulings.evaluate((x) => scrollY === 0 && x.getBoundingClientRect().bottom <= document.querySelector('.dock').getBoundingClientRect().top), 'in reach without scrolling');
  await q.locator('.card-page').getByRole('button', { name: /^Prices/ }).click(); await q.waitForURL(/#\/value\?card=/); await nav(q, 'Collection');
  // Searching puts the binders away until it's cleared.
  await q.getByRole('searchbox').fill('t:elf'); await q.locator('.count', { hasText: '9 cards' }).waitFor(); assert.equal(await q.locator('.shelf').count(), 0); await btn(q, 'Clear search').click(); await q.locator('.shelf').waitFor();
  // In a search of everything, what isn't owned is said and dimmed. A color is one tap.
  await nav(q, 'Search'); await btn(q, 'Red', { exact: true }).click(); await btn(q, /^Lightning Bolt, 4 copies/).getByText('You have 4').waitFor(); await btn(q, /^Fireball, not owned/).getByText('Not owned').waitFor(); await q.locator('.scope h2', { hasText: '1 is yours' }).waitFor(); await shot(q, '301-red', true); await btn(q, 'Red', { exact: true }).click(); await q.getByRole('heading', { name: 'Explore by purpose' }).waitFor();
  // A deck opens on its commander's picture, with each kind of card in a column.
  await q.goto(`http://localhost:${APP}/#/import?to=deck`); await q.getByLabel('Or paste a list').fill('Commander\n1 Lathril, Blade of the Elves\n\nDeck\n60 Forest\n39 Swamp'); await q.getByLabel('Deck name').fill('Woods'); await btn(q, /^Create deck with/).click();
  await q.getByText('Commander: Lathril, Blade of the Elves').waitFor(); await q.locator('.standing', { hasText: '100 cards' }).getByText('Legal').waitFor(); await btn(q, 'Forest, 60 copies').waitFor(); await shot(q, '302-deck', true);
  await btn(q, 'Forest, 60 copies').click({ position: { x: 40, y: 15 } }); await q.locator('.sheet').getByText('Copies in main deck').waitFor(); await btn(q, 'Close').click(); await btn(q, 'Show the cards another way').click(); await btn(q, /^List/).click(); await q.locator('.deck-group .stepper').first().waitFor();
  assert.match(await q.locator('.header').evaluate((x) => x.className), /^header header-over$/); await q.evaluate(() => { document.body.style.minHeight = '2000px'; scrollTo(0, 400); }); await q.locator('.header-past').waitFor(); await q.evaluate(() => scrollTo(0, 0));
  // And one tap puts it at the table.
  await btn(q, 'Playtest this deck').click(); await q.getByRole('heading', { name: 'Playtest', exact: true }).waitFor(); await q.locator('.pt-side strong', { hasText: 'Woods' }).waitFor(); await shot(q, '303-play');
  // The button that starts it is on the screen and in reach, at the top of the page and at the bottom.
  const start = btn(q, 'Start playtest'), reach = () => start.evaluate((x) => { const r = x.getBoundingClientRect(), dock = document.querySelector('.dock').getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.top > 0 && r.bottom <= dock.top && x.contains(hit); });
  assert.ok(await reach(), 'the start button is in reach'); await q.evaluate(() => scrollTo(0, document.body.scrollHeight)); await q.waitForTimeout(200); assert.ok(await reach(), 'and still is at the bottom of the page');
  // A deck that breaks the rules says so beside the button, and its own page still leads here.
  await nav(q, 'Decks'); await q.locator('.deck-tile', { hasText: 'Woods' }).click(); await btn(q, 'Show the cards another way').click(); await btn(q, /^List/).click(); await q.locator('.deck-group .row', { hasText: 'Swamp' }).getByRole('button', { name: 'One fewer' }).click(); await q.getByText('99 of 100 cards').first().waitFor();
  await btn(q, 'Playtest this deck').click(); await q.locator('.pt-stop', { hasText: 'Player A can’t play yet.' }).waitFor(); assert.ok(await start.isDisabled()); await q.context().close();
});
await step('a computer shows binders and decks, the list and the open card side by side', async () => {
  const q = await deskWithCards(); await nav(q, 'Collection'); await place(q, 'Trades').waitFor(); await shot(q, '200-desk-home');
  assert.equal(await q.locator('.dock').count(), 0); for (const n of ['Elves', 'Not in a binder', 'Elf Party', 'Burn']) await place(q, n).waitFor();
  await q.getByText('Pick a card to see it here').waitFor(); await place(q, 'Trades').click(); assert.equal(await place(q, 'Trades').getAttribute('aria-current'), 'page');
  // A card opens beside the list, which stays where it was. Looking at another takes its place, and one step back closes it.
  await btn(q, /^Lightning Bolt/).click(); await side(q).getByRole('heading', { name: 'Lightning Bolt' }).first().waitFor(); await side(q).getByText('4 copies, Foil').first().waitFor(); await shot(q, '201-desk-card'); const at = q.url(); assert.match(at, /binder\/.*[?&]i=card/);
  await btn(q, /^Counterspell/).click(); await side(q).getByRole('heading', { name: 'Counterspell' }).first().waitFor(); assert.equal(await q.locator('.tile-open').count(), 1); await q.goBack(); await q.getByText('Pick a card to see it here').waitFor(); await cells(q).first().waitFor();
  // The address brings it all back, and the actions are the same ones as on a phone.
  await q.goto('about:blank'); await q.goto(at); await side(q).getByRole('heading', { name: 'Lightning Bolt' }).first().waitFor(); await side(q).getByRole('button', { name: 'Remove one copy' }).click(); await toast(q, 'Now 3 copies'); await side(q).getByText('3 copies, Foil').first().waitFor(); await btn(q, 'Undo').click(); await side(q).getByText('4 copies, Foil').first().waitFor();
  await q.keyboard.press('Escape'); await q.getByText('Pick a card to see it here').waitFor();
  // A deck's card can be changed from beside the deck.
  await place(q, 'Burn').click(); await q.locator('.page .row', { hasText: 'Lightning Bolt' }).locator('.row-main').click(); await side(q).getByRole('heading', { name: 'In Burn' }).waitFor(); await shot(q, '202-desk-deck'); await side(q).getByRole('button', { name: 'Move to maybeboard' }).click(); await q.locator('.page .deck-group', { hasText: 'Maybeboard' }).waitFor(); await side(q).getByText('Copies in maybeboard').waitFor(); await btn(q, 'Undo').click();
  await nav(q, 'Search'); await q.getByRole('searchbox').fill('lightning bolt'); await q.locator('.count', { hasText: '2 cards' }).waitFor(); await cells(q).first().locator('button').first().click(); await side(q).locator('.card-page').waitFor(); assert.equal(await q.getByRole('searchbox').inputValue(), 'lightning bolt'); await shot(q, '203-desk-search'); await nav(q, 'Stats'); await q.locator('.bar').first().waitFor(); await shot(q, '204-desk-stats');
  await q.locator('.rail-foot button', { hasText: 'Settings' }).click(); await q.getByLabel('Side by side').uncheck(); await q.locator('.dock').waitFor(); assert.equal(await q.locator('.rail').count(), 0); await q.reload(); await q.locator('.dock').waitFor(); await q.getByLabel('Side by side').check(); await q.locator('.rail').waitFor(); await q.context().close();
});
await step('every width from 320 to 1440 fits, at twice the size too, and narrowing keeps what was being done', async () => {
  const q = await deskWithCards(); await nav(q, 'Collection'); await place(q, 'Trades').click(); const binder = q.url(); await btn(q, /^Counterspell/).click(); await side(q).locator('.card-page').waitFor();
  const fits = async (what) => { await q.waitForTimeout(150); const w = await q.evaluate(() => [document.documentElement.scrollWidth, innerWidth, [...document.querySelectorAll('#root *')].filter((x) => x.getBoundingClientRect().right > innerWidth + 1).slice(0, 3).map((x) => x.className || x.tagName)]); assert.ok(w[0] <= w[1], `${what}: ${w}`); };
  for (const width of [1440, 1120, 1119, 1024, 800]) { await q.setViewportSize({ width, height: 768 }); await fits(width); await side(q).locator('.card-page').waitFor(); await shot(q, `205-desk-${width}`); for (const r of ['', 'search', 'settings', 'stats', 'decks', 'compare', 'history', 'scan', 'import', 'build', 'value']) { await q.goto(`http://localhost:${APP}/#/${r}`); await q.locator('.rail').waitFor(); await fits(`${r || 'home'} at ${width}`); } await q.goto(binder); await btn(q, /^Counterspell/).click(); }
  // Below 1120 the binders and decks are behind a button.
  await q.keyboard.press('Escape'); await btn(q, 'Binders & decks').click(); await shot(q, '206-desk-drawer'); await q.locator('.sheet .place', { hasText: 'Elves' }).click(); await q.getByRole('heading', { name: 'Elves' }).waitFor(); assert.equal(await q.locator('dialog[open]').count(), 0);
  // Selected cards and a half-made choice are still there on a narrow window, and again on a wide one.
  await q.setViewportSize({ width: 1440, height: 900 }); await q.locator('.rail-places').waitFor(); await btn(q, 'Select', { exact: true }).click(); await btn(q, /^Imperious Perfect/).click(); await btn(q, 'Move', { exact: true }).click(); await q.getByText('2 from Elves.').waitFor(); await q.setViewportSize({ width: 390, height: 844 }); await q.locator('.dock').waitFor(); await fits('moving at 390'); await shot(q, '207-desk-narrowed'); await q.locator('.sheet').getByRole('button', { name: /^Trades/ }).waitFor(); await btn(q, 'Close').click(); await q.getByText('2 cards selected').waitFor(); await q.setViewportSize({ width: 1440, height: 900 }); await q.getByText('2 cards selected').waitFor(); await btn(q, 'Done').click();
  // So is a choice about the open card, which fills a narrow window, with nothing behind it to land on.
  await btn(q, /^Beast Whisperer/).click(); await side(q).getByRole('button', { name: /^Tags/ }).click(); await q.getByLabel('New tag').fill('Signed'); await q.setViewportSize({ width: 390, height: 844 }); await q.locator('.dock').waitFor(); assert.equal(await q.getByLabel('New tag').inputValue(), 'Signed'); await btn(q, 'Close', { exact: true }).click(); await q.getByRole('heading', { name: 'Where it’s legal' }).waitFor(); assert.ok(await q.locator('.page').isHidden()); await fits('card at 390'); await shot(q, '208-desk-narrow-card'); await btn(q, 'Back').click(); await q.locator('.page .tile').first().waitFor();
  // Twice as large on a laptop leaves room for the phone's layout, and large text still fits in the wide one.
  await q.setViewportSize({ width: 720, height: 450 }); await q.locator('.dock').waitFor(); await fits('1440 at 200%'); await q.setViewportSize({ width: 1440, height: 900 }); await q.locator('.rail').waitFor(); await btn(q, /^Beast Whisperer/).click(); await q.evaluate(() => { document.documentElement.style.fontSize = '28px'; }); await fits('large text'); await shot(q, '209-desk-large'); await q.context().close();
});
await step('a computer’s keyboard can do everything the mouse can, and dragging is the same as Move and Add', async () => {
  const q = await deskWithCards(); await nav(q, 'Collection'); await place(q, 'Elves').click(); const first = cells(q).first().locator('button').first(), here = () => q.evaluate(() => Number(document.activeElement.closest('.cell')?.dataset.i ?? -1)), selected = () => q.locator('.page [aria-pressed="true"].tile').count();
  await first.focus(); await q.keyboard.press('ArrowRight'); assert.equal(await here(), 1); await q.keyboard.press('Space'); await q.getByText(/card(s)? selected/).waitFor(); assert.equal(await selected(), 1); await q.keyboard.press('Shift+ArrowRight'); await q.keyboard.press('Shift+ArrowRight'); assert.equal(await selected(), 3); await q.keyboard.press('Shift+ArrowLeft'); assert.equal(await selected(), 2, 'a range shrinks again'); await shot(q, '210-desk-range'); await q.keyboard.press('Escape'); assert.equal(await selected(), 0); await btn(q, 'Select', { exact: true }).waitFor(); assert.equal(await here(), 2);
  await q.keyboard.press('Enter'); await side(q).locator('.card-page').waitFor(); await q.waitForFunction(() => document.activeElement?.closest('.side-head')); await q.keyboard.press('Escape'); await q.getByText('Pick a card to see it here').waitFor(); await q.waitForFunction(() => document.activeElement?.closest('.cell')?.dataset.i === '2'); assert.equal(await here(), 2, 'and back where it was');
  // Typing is never taken for a shortcut.
  await q.getByRole('searchbox').fill('elf'); await q.keyboard.press('Space'); assert.equal(await q.getByRole('searchbox').inputValue(), 'elf '); await q.getByRole('searchbox').fill('');
  // Shift and a click take everything between, and dragging one of them takes them all.
  await cells(q).nth(0).locator('button').first().click(); await q.keyboard.down('Shift'); await cells(q).nth(2).locator('button').first().click(); await q.keyboard.up('Shift'); assert.equal(await selected(), 3); const n = Number(/(\d+) cards selected/.exec(await q.locator('.select-bar').innerText())[1]);
  const drop = async (from, to) => { await from.hover(); await q.mouse.down(); const b = await to.boundingBox(); await q.mouse.move(b.x + 40, b.y + b.height / 2, { steps: 6 }); await q.waitForTimeout(80); await q.mouse.move(b.x + 44, b.y + b.height / 2, { steps: 2 }); };
  await drop(cells(q).nth(1).locator('button').first(), place(q, 'Trades')); await place(q, 'Trades').getByText('Move here').waitFor(); await shot(q, '211-desk-drag'); await q.mouse.up(); await toast(q, `Moved ${n} cards to Trades`); await btn(q, 'Undo').click(); await q.waitForFunction(() => document.querySelectorAll('.page .cell').length === 5);
  // On a deck it only writes them on the list. Commander allows one of each.
  if (await btn(q, 'Done').count()) await btn(q, 'Done').click();
  const elves = q.locator('.page').getByRole('button', { name: /^Beast Whisperer/ }); await drop(elves, place(q, 'Burn')); await place(q, 'Burn').getByText('Add to list').waitFor(); await q.mouse.up(); await toast(q, 'Added 1 card to the list for Burn'); await place(q, 'Burn').getByText('26').waitFor(); await place(q, 'Elves').getByText('9', { exact: true }).waitFor(); await btn(q, 'Undo').last().click(); await place(q, 'Burn').getByText('25').waitFor();
  // The same from the keyboard.
  await elves.focus(); await q.keyboard.press('Space'); await q.locator('.select-bar').getByRole('button', { name: 'Add to deck' }).click(); await q.getByText('Your copies stay where they are').waitFor(); await shot(q, '212-desk-list'); await q.locator('.sheet').getByRole('button', { name: /^Burn/ }).click(); await toast(q, 'Added 1 card to the list for Burn');
  await q.context().close();
});
await step('a mouse gets a quick look, a menu and a table, and the keyboard goes anywhere', async () => {
  const q = await deskWithCards(); await q.addInitScript(() => localStorage.setItem('mtg-archive-pref-layout-mine', '"grid"')); await nav(q, 'Collection'); await cells(q).first().waitFor();
  // The column beside the page says what's in the collection until something is pointed at.
  await side(q).getByRole('heading', { name: 'Colors' }).waitFor(); await q.locator('.page .tile', { hasText: 'Lightning Bolt' }).hover(); await side(q).locator('.side-look', { hasText: 'You have 4, in Trades' }).waitFor(); await shot(q, '220-desk-look');
  await q.mouse.move(5, 5); await side(q).getByRole('heading', { name: 'Colors' }).waitFor(); await place(q, 'Burn').click(); await side(q).getByRole('heading', { name: 'Mana curve' }).waitFor(); await nav(q, 'Collection');
  // The other button does the everyday things. Escape gives the keyboard back.
  const bolt = q.locator('.page .tile', { hasText: 'Lightning Bolt' }), menu = q.getByRole('menu'); await bolt.click({ button: 'right' }); await menu.waitFor(); await shot(q, '221-desk-menu'); await q.keyboard.press('ArrowDown'); await q.keyboard.press('Escape'); await menu.waitFor({ state: 'detached' });
  await bolt.click({ button: 'right' }); await q.getByRole('menuitem', { name: 'Add one copy' }).click(); await toast(q, 'Now 5 copies of Lightning Bolt'); await btn(q, 'Undo').click(); await bolt.click({ button: 'right' }); await q.getByRole('menuitem', { name: 'Move to a binder' }).click(); await q.getByText('4 from Trades.').waitFor(); await btn(q, 'Close').click();
  // Cards can be made bigger, which leaves fewer to a row.
  const across = () => cells(q).evaluateAll((l) => l.filter((x) => Math.abs(x.getBoundingClientRect().top - l[0].getBoundingClientRect().top) < 2).length), was = await across(); await q.getByLabel('Card size').fill('4'); await q.waitForFunction((n) => { const l = [...document.querySelectorAll('.page .cell')]; return l.filter((x) => Math.abs(x.getBoundingClientRect().top - l[0].getBoundingClientRect().top) < 2).length < n; }, was);
  // As a table, its headings put it in order.
  await btn(q, 'Show as a table').click(); const names = () => q.locator('.cell .t-name').allInnerTexts(); await btn(q, 'Sort by name').click(); const up = await names(); assert.deepEqual(up, up.slice().sort((a, b) => a.localeCompare(b))); await btn(q, /^Sort by name, lowest/).click(); await q.waitForFunction((n) => document.querySelector('.cell .t-name').textContent !== n, up[0]); assert.deepEqual(await names(), up.slice().reverse()); await shot(q, '222-desk-table');
  await btn(q, /^Name.*Sort and layout/).click(); await btn(q, 'Price', { exact: true }).click(); await btn(q, 'Close').click(); await q.locator('.cell .t-price', { hasText: '$' }).first().waitFor(); await shot(q, '222-desk-price'); await btn(q, 'Sort by price, highest first now').waitFor(); await btn(q, 'Sort by name').click(); await q.locator('.t-price').first().waitFor({ state: 'detached' }); await btn(q, /^Sort by name, lowest/).click();
  // With a card open, the arrow keys take it along.
  await btn(q, /^Swamp/).click(); await side(q).getByRole('heading', { name: 'Swamp' }).first().waitFor(); await q.locator('.page').getByRole('button', { name: /^Swamp/ }).focus(); await q.keyboard.press('ArrowDown'); await side(q).getByRole('heading', { name: 'Sol Ring' }).first().waitFor(); assert.ok(await q.evaluate(() => !!document.activeElement.closest('.cell')), 'the keyboard stays in the list'); await q.goBack(); await side(q).getByRole('heading', { name: 'Colors' }).waitFor();
  // Anywhere from the keyboard.
  await q.keyboard.press('/'); assert.ok(await q.getByRole('searchbox').evaluate((x) => x === document.activeElement)); await q.getByRole('searchbox').evaluate((x) => x.blur()); await q.keyboard.press('?'); await q.getByText('Go to any card, deck, binder or page').waitFor(); await q.keyboard.press('Escape');
  await q.keyboard.press('Control+k'); await q.keyboard.type('elf pa'); await q.getByRole('option').nth(1).waitFor({ state: 'detached' }); await shot(q, '223-desk-jump'); await q.keyboard.press('Enter'); await q.getByRole('heading', { name: 'Elf Party' }).first().waitFor();
  await q.keyboard.press('Control+k'); await q.keyboard.type('counterspell'); await q.getByRole('option', { name: /^Counterspell/ }).waitFor(); await q.keyboard.press('Enter'); await side(q).getByRole('heading', { name: 'Counterspell' }).first().waitFor(); await q.keyboard.press('Escape');
  // A file dropped anywhere is opened, and nothing is added until it's looked at. A picture is turned away.
  const dropFile = (name, type, text) => q.evaluate(([name, type, text]) => { const d = new DataTransfer(); d.items.add(new File([text], name, { type })); for (const k of ['dragover', 'drop']) document.body.dispatchEvent(new DragEvent(k, { dataTransfer: d, bubbles: true, cancelable: true })); }, [name, type, text]);
  await dropFile('photo.png', 'image/png', 'x'); await toast(q, 'That kind of file can’t be read'); await dropFile('more.txt', 'text/plain', '2 Sol Ring\n1 Forest'); await q.getByRole('heading', { name: 'Found 3 cards' }).waitFor(); await q.getByText('more.txt').waitFor(); await dropFile('again.txt', 'text/plain', '1 Sol Ring'); await q.getByRole('heading', { name: 'Found 1 card' }).waitFor();
  // Filters stand to the side, with the cards still in sight.
  await nav(q, 'Collection'); await btn(q, 'Filters').click(); assert.ok(await q.locator('.sheet-aside').evaluate((x) => x.getBoundingClientRect().left > innerWidth / 2)); await q.locator('.sheet').getByRole('button', { name: 'Land', exact: true }).click(); await q.locator('.count', { hasText: '51 cards' }).waitFor(); await q.keyboard.press('Escape'); await q.context().close();
});
await step('if the side-by-side layout breaks, the simple one takes over with everything in it', async () => {
  const q = await deskWithCards({ colorScheme: 'dark' }); await nav(q, 'Collection'); await place(q, 'Elves').click(); await btn(q, /^Beast Whisperer/).click(); await side(q).locator('.card-page').waitFor(); await shot(q, '216-desk-dark'); const had = errors.length;
  await q.route('**/*.js', async (r) => { const a = await r.fetch(), t = await a.text(); await r.fulfill({ response: a, body: t.replaceAll('"rail-kept"', '(()=>{throw new Error("broken on purpose")})()') }); }); await q.reload(); await q.locator('.dock').waitFor(); await toast(q, 'The side-by-side layout ran into a problem'); assert.equal(await q.locator('.rail').count(), 0); await btn(q, 'Back').click(); await q.locator('.page .tile').first().waitFor();
  const odd = errors.splice(had).filter((e) => !/broken on purpose/.test(e)); assert.deepEqual(odd, []); await q.context().close();
});
await step('two decks can be compared, and a pick list prints in full', async () => {
  const q = await deskWithCards(); await place(q, 'Burn').click(); await btn(q, 'Deck options').click(); await btn(q, /^Compare with another deck/).click(); await q.getByText('21 in both.').waitFor(); await q.getByText('4 only in Burn, 6 only in Elf Party.').waitFor(); await q.locator('.compare tr', { hasText: 'Lightning Bolt' }).waitFor(); assert.equal(await q.locator('.compare tr', { hasText: 'Sol Ring' }).count(), 0); await shot(q, '213-compare'); await btn(q, 'The same in both').click(); await q.locator('.compare tr', { hasText: 'Sol Ring' }).waitFor(); await q.setViewportSize({ width: 390, height: 844 }); await q.locator('.dock').waitFor(); await btn(q, 'Differences', { exact: true }).click(); await shot(q, '214-compare-phone'); await q.setViewportSize({ width: 1440, height: 900 }); await q.locator('.rail').waitFor();
  await nav(q, 'Collection'); await btn(q, 'Select', { exact: true }).click(); await btn(q, /^Select all/).click(); await btn(q, 'Pick list').click(); await btn(q, 'Make the list').click(); await q.locator('.pick').first().waitFor(); await q.evaluate(() => { window.print = () => { window.printed = document.querySelectorAll('.paper tbody tr').length; }; }); await btn(q, 'Print the list').click(); await q.waitForFunction(() => window.printed); assert.equal(await q.evaluate(() => window.printed), 15); await q.emulateMedia({ media: 'print' }); await shot(q, '215-paper'); assert.ok(await q.locator('.paper').isVisible()); assert.ok(await q.locator('.rail').isHidden()); await q.context().close();
});
await step('a card reader that can’t be downloaded says so, and can be tried again', async () => {
  for (const part of ['**/lang/**', '**/worker.min.js', '**/tesseract.min.js']) {
    const q = await phone(); await q.route(part, (r) => r.abort()); await q.goto(`http://localhost:${APP}/#/scan`); const picture = { name: 'card.png', mimeType: 'image/png', buffer: await q.screenshot() };
    await q.locator('input[type=file]').setInputFiles(picture); await q.getByText('The card reader could not be loaded').first().waitFor({ timeout: 20000 }); await q.context().close();
  }
});
await step('no page is wider than the phone', async () => {
  await p.goto(`http://localhost:${APP}/#/import`); await p.getByLabel('Or paste a list').fill(LIST); await btn(p, /^Import 77 cards/).click(); await p.locator('.album').first().waitFor();
  // With the largest text the app allows, and on the narrowest iPhone.
  await p.setViewportSize({ width: 320, height: 568 }); // Letters are spread a little as well, because fonts differ in width between devices.
  const big = () => p.evaluate(() => { document.documentElement.style.fontSize = '28px'; if (document.getElementById('wide')) return; const s = document.createElement('style'); s.id = 'wide'; s.textContent = '* { letter-spacing: .07em !important; }'; document.head.append(s); });
  for (const r of ['', 'history', 'tags', 'wants', 'pick', 'build', 'artwork', 'goals', 'search', 'search?to=collection', 'decks', 'stats', 'playtest', 'account', 'settings', 'import', 'scan']) { await p.goto(`http://localhost:${APP}/#/${r}`); await p.getByRole('navigation').waitFor(); await big(); await p.waitForTimeout(150); { const w = await p.evaluate(() => [Math.max(document.documentElement.scrollWidth, innerWidth), [...document.querySelectorAll('#root *')].filter((x) => x.getBoundingClientRect().right > 321).slice(0, 3).map((x) => x.className || x.tagName)]); assert.ok(w[0] <= 320, `${r || 'home'} with large text: ${w}`); } await shot(p, `large-${r || 'home'}`); }
  const fits = async (what) => { await big(); await p.waitForTimeout(150); const w = await p.evaluate(() => [Math.max(document.documentElement.scrollWidth, innerWidth, ...[...document.querySelectorAll('.sheet-body')].map((x) => x.scrollWidth)), [...document.querySelectorAll('#root *')].filter((x) => x.getBoundingClientRect().right > 321 && !x.closest('.narrow, .links, .shelf, .stacks, .text-tabs, .print-scroll, .dock, .header, .toasts')).slice(0, 4).map((x) => x.getAttribute('class') || `${x.tagName} in ${x.parentElement.className}`)]); assert.ok(w[0] <= 320, `${what} with large text: ${w}`); await shot(p, `large-${what}`, true); };
  await p.goto(`http://localhost:${APP}/#/`); await btn(p, 'Add cards').click(); await fits('add'); await btn(p, 'Close').click(); await p.locator('.album').first().waitFor(); await fits('shelf'); await p.locator('.album').first().click(); await btn(p, 'Pages', { exact: true }).click(); await fits('pages');
  await btn(p, 'Pocket 1, empty').click(); await p.locator('.sheet .row-main').first().click(); await fits('locate'); await btn(p, /Save this place|Cancel/).first().click();
  // Tags and pick lists, with long names.
  await p.goto(`http://localhost:${APP}/#/`); await btn(p, 'Select', { exact: true }).click(); await btn(p, /^Select all/).click(); await fits('selecting'); await btn(p, 'Tag', { exact: true }).click(); await p.getByLabel('New tag').fill('Available for trade or perhaps for lending'); await btn(p, 'Add tag').click(); await fits('tag-sheet'); await btn(p, /^Tag \d+ cards/).click();
  await btn(p, 'Select', { exact: true }).click(); await btn(p, /^Select all/).click(); await btn(p, 'Pick list').click(); await fits('pick-sheet'); await btn(p, 'Make the list').click(); await p.locator('.pick').first().waitFor(); await fits('pick-list'); await nav(p, 'Collection'); await fits('pick-banner'); await p.goto(`http://localhost:${APP}/#/tags`); await btn(p, /^Available for trade/).waitFor(); await fits('tags-full');
  await p.goto(`http://localhost:${APP}/#/search`); await p.getByRole('searchbox').fill('removal I own'); await p.keyboard.press('Enter'); await p.locator('.results .row').first().waitFor(); await fits('results'); await p.getByRole('searchbox').fill('light'); await p.locator('.suggest-row').first().waitFor(); await fits('suggestions'); await p.keyboard.press('Enter');
  await btn(p, /^More filters/).click(); await fits('filters'); await btn(p, 'Match any').click(); await fits('match-any'); await btn(p, /^Show/).click(); await btn(p, 'Save search').click(); await fits('save-search'); await btn(p, 'Save', { exact: true }).click(); await btn(p, 'Search options').waitFor(); await fits('saved-search'); await btn(p, 'Search options').click(); await btn(p, 'Syntax help').click(); await fits('syntax-help'); await btn(p, 'Close').click();
  await p.goto(`http://localhost:${APP}/#/value`); await p.locator('.value-total').waitFor(); await fits('value'); await btn(p, 'Look up').click(); await fits('value-lookup');
  // Every part of a deck, with long names in the opening hand, and the other pages a card leads to.
  await p.goto(`http://localhost:${APP}/#/import?to=deck`); await p.getByLabel('Or paste a list').fill('Commander\n1 Lathril, Blade of the Elves\n\nDeck\n35 Delver of Secrets // Insectile Aberration\n34 Emeritus of Conflict // Lightning Bolt\n30 Forest'); await p.getByLabel('Deck name').fill('A deck with quite a long name'); await btn(p, /^Create deck with/).click(); await p.getByRole('heading', { name: 'A deck with quite a long name' }).waitFor(); const deck = p.url();
  const normal = async () => { await p.evaluate(() => { document.documentElement.style.fontSize = ''; document.getElementById('wide')?.remove(); }); };
  const tabs = async (check) => { await p.goto(deck); for (const t of ['Cards', 'Suggest', 'Power', 'Stats', 'Legal']) { await btn(p, new RegExp(`^${t}`)).first().click(); if (t === 'Power') await p.locator('.power-score').waitFor(); if (t === 'Stats') { await btn(p, /^Draw a/).click(); await p.locator('.hand .tile').nth(6).waitFor(); } await check(`deck-${t.toLowerCase()}`); } };
  await tabs(fits);
  await p.goto(`http://localhost:${APP}/#/build`); await p.locator('.build-row').first().click(); await fits('build-gaps'); if (await btn(p, /^Find a replacement/).count()) { await btn(p, /^Find a replacement/).first().click(); await btn(p, 'All legal', { exact: true }).click(); await fits('build-replace'); } await btn(p, 'Close').click(); await btn(p, 'All at once').click(); for (const b of await p.locator('.build-pick > button:first-child').all()) await b.click(); await fits('build-together');
  await p.goto(`http://localhost:${APP}/#/search`); await p.getByRole('searchbox').fill('!"Lightning Bolt"'); await btn(p, /^Lightning Bolt/).first().click(); await p.locator('.card-page').waitFor(); await fits('card');
  await normal(); for (const [width, height] of [[320, 568], [390, 844], [430, 932]]) { await p.setViewportSize({ width, height }); await tabs(async (what) => { await p.waitForTimeout(120); const w = await p.evaluate(() => Math.max(document.documentElement.scrollWidth, innerWidth)); assert.ok(w <= width, `${what} at ${width}: ${w}`); if (what === 'deck-stats') { await p.locator('.hand').scrollIntoViewIfNeeded(); await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await shot(p, `hand-${width}`); } }); }
  await p.setViewportSize({ width: 390, height: 844 });
  for (const r of ['', 'search', 'decks', 'stats', 'playtest', 'account', 'settings', 'import', 'scan']) { await p.goto(`http://localhost:${APP}/#/${r}`); await p.waitForTimeout(80); assert.ok(await p.evaluate(() => Math.max(document.documentElement.scrollWidth, innerWidth)) <= 390, r); }
});
assert.deepEqual(errors, []);
console.log(`${safari ? 'WebKit' : 'Chrome'}: ${steps.length} steps passed, 0 failed, ${skipped.length} skipped${skipped.length ? ` (${skipped.join('; ')})` : ''}`);
await finish(0);
