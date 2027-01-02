// Checks the built app against the full card database and real card pictures. Needs internet access.
// Run after "npm run cards" and "npm run build":
//   node test/real.mjs [--cards 120]                     reads photos made from random real cards
//   node test/real.mjs --make-video f.mjpeg --card 2xm/129   films one card
//       --play swap: taken away and an identical copy put down. --play shake: one card, blurred and jostled.
//   node test/real.mjs --video f.mjpeg                   points the Scan screen's camera at that film
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { build } from 'esbuild';
import { chromium, devices } from 'playwright';

const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const COUNT = Number(arg('--cards', 120)), video = arg('--video', '');
await build({ entryPoints: ['test/real-entry.ts'], bundle: true, format: 'esm', outfile: 'dist/real-test.js', target: 'chrome120', define: { __READER__: JSON.stringify((await import('node:fs')).readdirSync('dist/vendor')[0]) } });
const server = spawn('node', ['scripts/dev.mjs', '--no-build'], { env: { ...process.env, PORT: '8092' } });
await new Promise((r) => server.stdout.once('data', r));
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: video ? ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${video}`] : [] });
const { defaultBrowserType: _, ...iphone } = devices['iPhone 14'];
const ctx = await browser.newContext({ ...iphone, viewport: { width: 390, height: 844 }, permissions: video ? ['camera'] : [] }); await ctx.addInitScript(() => { if (location.protocol === 'http:') localStorage.setItem('mtg-archive-asked', String(Date.now())); });
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
const finish = async (code) => { await browser.close(); server.kill(); process.exit(code); };
try {
  await p.goto('http://localhost:8092/');
  await p.getByRole('navigation').waitFor({ timeout: 60000 });
  if (!video && !process.argv.includes('--make-video')) {
    // These commanders and their supported singleton pools are absent from the tiny app fixture.
    await p.getByRole('navigation').getByRole('button', { name: 'Play' }).click(); await p.getByRole('button', { name: 'Set up a playtest' }).click();
    await p.getByRole('button',{name:'2',exact:true}).click();
    for (const [left,right] of [
      ['Elf alliance','Goblin uprising'],
      ['Zombie revival','Empty libraries'],
      ['Sacrifice and drain','Zombie revival'],
      ['Armored knight','Goblin uprising'],
      ['Aura mastery','Armored knight'],
      ['Life and victory','Sacrifice and drain'],
      ['Poison and proliferation','Life and victory'],
    ]) {
      await p.getByLabel('Strategy A').selectOption({label:left});
      await p.getByLabel('Strategy B').selectOption({label:right});
      for (let bracket=1;bracket<=5;bracket++) {
        for (const seat of ['A','B']) await p.getByLabel('Bracket '+seat).selectOption(String(bracket));
        await p.getByRole('button',{name:'Reroll B'}).click();
        assert.equal(await p.getByText('100/100 cards supported · No substitutions').count(),2);
        if(left==='Poison and proliferation') {
          for(const card of ['Jace Beleren','Ajani, Caller of the Pride','Prologue to Phyresis','Glistener Elf'])
            assert.ok(await p.getByText('1 × '+card,{exact:true}).count()>=1);
        }
        if(left==='Life and victory') {
          for(const card of ['Felidar Sovereign','Test of Endurance','Approach of the Second Sun'])
            assert.equal(await p.getByText('1 × '+card,{exact:true}).count(),1);
        }
        if(left==='Sacrifice and drain') {
          for(const card of ["Thassa's Oracle",'Demonic Consultation','Phyrexian Altar'])
            assert.equal(await p.getByText('1 × '+card,{exact:true}).count(),bracket>=4?1:0);
        }
        await p.getByRole('button',{name:'Start playtest'}).click();
        const line=p.locator('.pw').getByLabel('Game timeline'); await line.waitFor(); const end=+await line.getAttribute('max');
        // Every card on the table has a face, whichever game it is.
        for(const part of [.3,.6,.9]) { await line.fill(String(Math.floor(end*part))); assert.equal(await p.locator('.pw button.pw-card .pw-token').count(),0,left+' '+bracket+': '+(await p.locator('.pw button.pw-card .pw-token').allInnerTexts()).join()); }
        await line.fill(String(end)); await p.getByRole('button',{name:'Game report'}).click();
        await p.getByRole('heading',{name:'Game report'}).waitFor();
        assert.equal(await p.getByText(/combat damage to players from equipped creatures/).count(),2);
        assert.equal(await p.getByText(/life drained from opponents/).count(),2);
        assert.equal(await p.locator('summary').filter({hasText:/^Graveyard/}).count(),2);
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        const responses=p.locator('details').filter({has:p.locator('summary').filter({hasText:/^Review responses/})});
        if(await responses.count()) {
          await responses.locator('summary').click();
          await responses.locator('button').first().click();
          await p.getByRole('heading',{name:'Watch the table'}).waitFor();
          await p.getByRole('button',{name:'Skip to report'}).click();
          await p.getByRole('heading',{name:'Game report'}).waitFor();
        }
        await p.getByRole('button',{name:'New game'}).click();
      }
      console.log('Playtest: five matches',left,'vs',right);
    }
    await p.getByRole('navigation').getByRole('button',{name:'Collection'}).click();
  }
  if (video) {
    await p.getByRole('navigation').getByRole('button', { name: 'Scan cards' }).click();
    const t = Date.now();
    await p.locator('.tray .row').first().waitFor({ timeout: 45000 }).catch(async (e) => {
      console.log('Nothing scanned.', await p.evaluate(() => { const v = document.querySelector('video'), b = (s) => JSON.stringify(document.querySelector(s)?.getBoundingClientRect()); return `${v?.videoWidth}x${v?.videoHeight} stage ${b('.stage')} guide ${b('.guide')} ${document.querySelector('.scan-status')?.textContent}`; }));
      throw e;
    });
    const row = await p.locator('.tray .row').first().innerText();
    console.log(`Camera scan took ${Date.now() - t} ms from opening the screen: ${row.replace(/\s+/g, ' ')}`);
    const [name, set, play] = (await import('node:fs')).readFileSync(`${video}.txt`, 'utf8').split('|');
    assert.ok(row.includes(name), `expected ${name}`);
    assert.ok(row.includes(set) || row.includes('Check edition'), `expected ${set}, or a warning to check it`);
    const count = () => p.locator('.tray .stepper output').first().innerText().then(Number);
    if (play === 'swap') {
      await p.waitForFunction(() => Number(document.querySelector('.tray .stepper output')?.textContent) >= 2, null, { timeout: 40000 });
      console.log('An identical second copy was counted');
    } else {
      await p.waitForTimeout(play === 'shake' ? 24000 : 4000);
      assert.equal(await count(), 1, 'one card is counted once');
    }
    assert.equal(await p.locator('.tray .row').count(), 1);
    await finish(0);
  }

  const film = arg('--make-video', '');
  if (film) {
    const [set, number] = arg('--card', '2xm/129').split('/');
    // Chrome's stand-in camera is a wide 1920 by 1080 picture. The card sits where the on-screen frame falls in it, trembling a little.
    const play = arg('--play', 'still');
    const frames = await p.evaluate(async ([set, number, play]) => {
      const T = await import('/real-test.js');
      const { db } = await T.loadCards(() => {});
      const print = /^\d/.test(number) ? db.printBySetNumber(set, number) : db.byName(number).prints.map((i) => db.printing(i)).find((x) => x.set.code === set);
      const bmp = await createImageBitmap(await (await fetch(T.imageUrl(print, 'large'))).blob());
      const c = document.createElement('canvas'); c.width = 1920; c.height = 1080;
      const g = c.getContext('2d'); const out = [`${print.card.name}|${print.set.name}`];
      const N = play === 'still' ? 24 : 300;
      for (let k = 0; k < N; k++) {
        g.filter = 'none'; g.fillStyle = '#5b4a3a'; g.fillRect(0, 0, 1920, 1080);
        // The film loops, so each kind of motion sits in the middle of it.
        const mid = k > 120 && k < 220;
        if (play === 'swap' && mid) { const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.6)); out.push(btoa(Array.from(new Uint8Array(await b.arrayBuffer()), (x) => String.fromCharCode(x)).join(''))); continue; }
        g.filter = play === 'shake' && mid ? 'blur(9px) brightness(0.9)' : 'blur(0.7px) brightness(0.9)'; g.setTransform(1, 0, 0, 1, 960 + 3 * Math.sin(k), 500 + 3 * Math.cos(k)); g.rotate(0.012);
        const w = 668, h = (w * 88) / 63; g.drawImage(bmp, -w / 2, -h / 2, w, h); g.resetTransform();
        const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
        out.push(btoa(Array.from(new Uint8Array(await b.arrayBuffer()), (x) => String.fromCharCode(x)).join('')));
      }
      return out;
    }, [set, number, play]);
    (await import('node:fs')).writeFileSync(film, Buffer.concat(frames.slice(1).map((f) => Buffer.from(f, 'base64'))));
    (await import('node:fs')).writeFileSync(`${film}.txt`, `${frames[0]}|${play}`);
    console.log(`Filmed ${frames[0]}`);
    await finish(0);
  }

  // Decks of known strength, with the real combo list, and today's prices.
  const rated = await p.evaluate(async (decks) => {
    const T = await import('/real-test.js'), { db, meta } = await T.loadCards(() => {});
    const combos = await T.loadExtra('combos', meta), prices = await T.loadExtra('prices', meta), book = new T.ComboDB(combos.data, db), out = {};
    // Count distinct legal cards by EDHREC rank separately from deck slots (including basics).
    const legal=db.cards.filter(c=>db.legality(c,'commander')==='legal' && c.rank>0).sort((a,b)=>a.rank-b.rank || a.name.localeCompare(b.name,'en'));
    const gaps=legal.map(c=>T.piece(c).proxy);
    const coverage=Object.fromEntries([100,500,1000,legal.length].map(n=>[n,gaps.slice(0,n).filter(x=>!x).length]));
    const missing=legal.slice(0,100).filter((c,i)=>gaps[i]).map(c=>c.name);
    const nextGaps=legal.slice(100,500).filter((c,i)=>gaps[i+100]).map(c=>c.name);
    const slots={};
    for (const [name, d] of Object.entries(decks)) {
      const cards = [...d.lead.map((n) => [n, 'command']), ...d.main.map((n) => [n, 'main'])].flatMap(([n, board]) => { const c = db.byName(n); return c ? [{ oid: c.oid, qty: 1, board }] : []; });
      const id = d.lead.reduce((m, n) => m | (db.byName(n)?.identity ?? 0), 0), basics = [['Plains', 1], ['Island', 2], ['Swamp', 4], ['Mountain', 8], ['Forest', 16]].filter(([, b]) => id & b), left = 100 - cards.length;
      basics.forEach(([n], i) => { const qty = Math.floor(left / basics.length) + (i < left % basics.length ? 1 : 0); if (qty > 0) cards.push({ oid: db.byName(n).oid, qty, board: 'main' }); });
      slots[name]=cards.reduce((n,row)=>n+(T.piece(db.card(row.oid)).proxy?0:row.qty),0);
      const t = performance.now(), x = T.powerOf(db, { format: 'commander', cards }, book);
      out[name] = { score: x.score, like: x.like, floor: x.floor.bracket, most: x.floor.most, turn: x.plays.turn, finished: x.plays.finished, checked: x.checked, combos: x.combos.length, why: x.floor.rules.map((r) => r.text), ms: Math.round(performance.now() - t) };
    }
    const flagged = db.cards.filter((c) => c.flags & 2).map((c) => c.name.split(' // ')[0]);
    const P = prices.data && new T.Prices(prices.data), of = (s, n, f) => P?.of(db.printBySetNumber(s, n), f).market;
    const combats = db.cards.filter((c) => /additional combat phase/i.test(c.text)).length;
    return { coverage, missing, nextGaps, slots, out, combats, blind: T.blindSpots(db), combos: book.count, gone: T.LISTED.filter((n) => !flagged.includes(n)), unlisted: flagged.filter((n) => !T.LISTED.includes(n)), prices: P && { taken: P.taken.toISOString(), hours: Math.round(T.hoursOld(P.taken)), count: prices.data.market.map((l) => l.filter(Boolean).length), bolt: of('m10', '146', 'nonfoil'), foil: of('m10', '146', 'foil'), bytes: meta.prices.bytes } };
  }, JSON.parse((await import('node:fs')).readFileSync('test/decks/strong.json', 'utf8')));
  console.log('Playtest coverage',JSON.stringify(rated.coverage),JSON.stringify(rated.slots));
  console.log('Playtest top 100 gaps',rated.missing.join(' | '));
  for(let i=0;i<rated.nextGaps.length;i+=25) console.log('Playtest gaps 101–500',rated.nextGaps.slice(i,i+25).join(' | '));
  for (const [n, x] of Object.entries(rated.out)) console.log(`POWER ${n}: ${JSON.stringify(x)}`);
  console.log(`POWER ${rated.combos} combos. Game Changers without a group: ${rated.unlisted.join(', ') || 'none'}. No longer listed: ${rated.gone.join(', ') || 'none'}`);
  console.log(`PRICES ${JSON.stringify(rated.prices ?? 'none')}`);
  { const [a, b, c, d] = Object.values(rated.out); assert.ok(a.score >= 8.5 && b.score >= 9 && a.floor === 5 && b.floor === 5, 'tournament decks'); assert.ok(c.score >= 5.5 && c.score <= 8, 'a tuned deck'); assert.ok(d.score <= 4 && d.floor === 1, 'a weak deck'); assert.ok(rated.combos > 5000); }
  // Every precon, against every real card: the printing it names has to be the card it names.
  const sold = await p.evaluate(async () => {
    const T = await import('/real-test.js'), { db, meta } = await T.loadCards(() => {}), { data: raw } = await T.loadExtra('precons', meta), list = T.preconList(raw), lost = new Map(), off = new Map(), odd = []; let cards = 0, commander = 0;
    for (const x of list) { const l = T.preconCards(db, raw, x.at); for (const c of l) { cards++; if (!c.card) lost.set(c.name, x.name); }
      if (x.format === 'commander') { commander++; const d = T.checkDeck(db, T.asDeck(l), 'commander'); if (!d.legal) odd.push(`${x.name} (${x.date}): ${d.issues.slice(0, 2).map((i) => i.text).join('; ')}`); } }
    for (const r of raw.cards) { const [set, num] = r.split(' '), name = r.split(' ').slice(2).join(' '), q = db.printBySetNumber(set, num); if (!q || q.card.name.split(' // ')[0] !== name.split(' // ')[0]) off.set(`${set} ${num} ${name}`, q?.card.name ?? 'nothing'); }
    return { decks: list.length, commander, cards, refs: raw.cards.length, lost: [...lost], off: off.size, offs: [...off].slice(0, 40), odd };
  });
  console.log(`PRECONS ${sold.decks} decks, ${sold.commander} for Commander, ${sold.cards} lines. ${sold.off} of ${sold.refs} printings found by name instead: ${sold.offs.map((x) => x.join(' -> ')).join(' | ')}`);
  // Upgrades for real precons: within budget, legal, and worth reading through.
  const better = await p.evaluate(async () => {
    const T = await import('/real-test.js'), { db, meta } = await T.loadCards(() => {}), { data: raw } = await T.loadExtra('precons', meta), { data: cents } = await T.loadExtra('prices', meta), prices = new T.Prices(cents), list = T.preconList(raw), out = [];
    const memo = new Map(), price = (c) => { if (!memo.has(c)) memo.set(c, prices.cheapest(c.prints.map((i) => db.printing(i)))?.market); return memo.get(c); };
    for (const [name, budget] of [['Squirreled Away', 2500], ['Mardu Surge', 2500], ['Jump Scare!', 5000], ['World Shaper', 2500], ['Living Energy', 10000], ['Calling All Angels', 2500]]) {
      const x = list.find((l) => l.name === name); if (!x) { out.push({ name, gone: true }); continue; }
      const deck = { format: 'commander', cards: T.asDeck(T.preconCards(db, raw, x.at)) }, t = performance.now(), swaps = T.upgrades(db, deck, { free: new Map(), price, budget }), next = T.applySwaps(deck, swaps), check = T.checkDeck(db, next.cards, 'commander');
      out.push({ name, budget, ms: Math.round(performance.now() - t), spent: swaps.reduce((n, s) => n + s.cents, 0), legal: check.legal, count: check.count, swaps: swaps.map((s) => `${s.out.name} -> ${s.in.name} $${s.cents / 100} (${s.why}; ${s.brings})`) });
    }
    return out;
  });
  for (const b of better) { console.log(`UPGRADE ${b.name}: ${JSON.stringify({ ...b, swaps: undefined })}`); for (const s of b.swaps ?? []) console.log(`UPGRADE   ${s}`); if (!b.gone) assert.ok(b.spent <= b.budget && b.legal && b.count === 100 && b.swaps.length > 2, b.name); }
  console.log(`PRECONS unknown cards: ${sold.lost.map((x) => x.join(' in ')).join(' | ') || 'none'}`); console.log(`PRECONS not legal as sold: ${sold.odd.join(' | ') || 'none'}`);
  assert.ok(sold.decks > 800 && sold.commander > 190); assert.ok(sold.off < sold.refs * 0.005, 'printings'); assert.ok(sold.lost.length < 30, 'unknown cards'); assert.ok(sold.odd.length < sold.commander * 0.15, 'legal');
  console.log(`POWER signals missing: ${rated.blind.join(', ') || 'none'}. Cards with extra combats: ${rated.combats}`); assert.deepEqual(rated.blind, []); assert.ok(rated.combats > 30);
  if (rated.prices) assert.ok(rated.prices.count[0] > 60000 && rated.prices.bolt > 20 && rated.prices.foil > rated.prices.bolt, 'prices look like prices');

  // Search with every real card and a collection of 10,000 stacks.
  const found = await p.evaluate(async () => {
    const T = await import('/real-test.js'), { db } = await T.loadCards(() => {});
    let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const entries = [], count = (k) => { const m = new Map(); for (const e of entries) m.set(e[k], (m.get(e[k]) ?? 0) + e.qty); return m; };
    while (entries.length < 10000) { const x = db.printing(Math.floor(rnd() * db.printCount)); if (x.card.flags & 12) continue; const foil = !(x.finishes & 1) || (x.finishes & 2 && rnd() < 0.2); entries.push({ id: `e${entries.length}`, kind: 'entry', print: x.id, oid: x.card.oid, qty: rnd() < 0.2 ? 3 : 1, finish: foil ? (x.finishes & 2 ? 'foil' : 'etched') : 'nonfoil', condition: 'NM', lang: 'en', binder: null, added: entries.length }); }
    const env = { db, entries, owned: count('oid'), ownedPrints: count('print'), inDecks: new Map(), decks: [], binders: [], binderName: () => 'none' };
    const ms = (f) => { const t = performance.now(), r = f(); return [r, Math.round(performance.now() - t)]; };
    const [, firstMs] = ms(() => { T.suggestCards(db, 'zz'); T.openRule({ ...T.NEW_RULE, text: 'black removal' }, env); });
    const purposes = {};
    for (const k of T.PURPOSES.flatMap((x) => [x, ...x.kinds])) {
      const l = db.cards.filter((c) => !(c.flags & 12) && k.why(db, c) !== undefined), why = {};
      for (const c of l) { const w = k.why(db, c); why[w] = (why[w] ?? 0) + 1; }
      purposes[k.id] = { n: l.length, why, some: [...l].sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9)).filter((_, i) => i % 9 === 0).slice(0, 14).map((c) => `${c.name} (${k.why(db, c)})`) };
    }
    const CHECK = { draw: ['Rhystic Study', "Night's Whisper", 'Harmonize', '-Serra Angel'], 'draw-exile': ['Light Up the Stage'], 'draw-filter': ['Faithless Looting', '-Harmonize'], ramp: ['Sol Ring', 'Cultivate', 'Llanowar Elves', 'Arcane Signet', '-Command Tower', '-City of Brass', '-Path to Exile'],
      removal: ['Doom Blade', 'Murder', 'Go for the Throat', 'Swords to Plowshares', 'Lightning Bolt', '-Damnation', '-Serra Angel'], 'removal-destroy': ['Doom Blade', 'Murder', '-Swords to Plowshares'], 'removal-exile': ['Swords to Plowshares', 'Path to Exile', '-Banishing Light'], 'removal-temporary': ['Unsummon', 'Banishing Light', '-Murder'],
      protection: ['Heroic Intervention', 'Lightning Greaves', 'Swiftfoot Boots'], 'protection-self': ['Carnage Tyrant', '-Heroic Intervention'], 'tokens-treasure': ['Dockside Extortionist', '-Raise the Alarm'], wipe: ['Wrath of God', 'Damnation', 'Blasphemous Act', 'Toxic Deluge', '-Murder'], 'wipe-onesided': ['Plague Wind', 'Cyclonic Rift', '-Wrath of God', "-Chandra's Ignition"],
      tokens: ['Raise the Alarm', 'Bitterblossom', 'Dockside Extortionist', '-Beast Within', '-Pongify'], tutor: ['Demonic Tutor', 'Worldly Tutor', 'Enlightened Tutor', '-Cultivate', '-Rampant Growth'], 'tutor-any': ['Demonic Tutor', '-Worldly Tutor', "-Behemoth's Herald"], 'tutor-creature': ['Worldly Tutor'], 'tutor-land': ['Rampant Growth', 'Evolving Wilds', 'Crop Rotation', '-Path to Exile', '-Demonic Tutor'],
      recursion: ['Eternal Witness', 'Reanimate', 'Regrowth'], 'recursion-hand': ['Regrowth', '-Reanimate'], 'recursion-play': ['Reanimate', '-Regrowth'], graveyard: ["Stitcher's Supplier", 'Bojuka Bog', 'Rest in Peace'], 'graveyard-hate': ['Bojuka Bog', 'Rest in Peace', "-Stitcher's Supplier"], interaction: ['Counterspell', 'Duress', 'Giant Growth', 'Murder', '-Llanowar Elves'], counter: ['Counterspell', '-Murder'], trick: ['Giant Growth'], disrupt: ['Duress', 'Thoughtseize'] };
    const wrong = Object.entries(CHECK).flatMap(([id, l]) => l.flatMap((x) => { const no = x[0] === '-', c = db.byName(no ? x.slice(1) : x); return !c ? [`${id}: no card ${x}`] : (T.purpose(id).why(db, c) !== undefined) === no ? [`${id}: ${x}`] : []; }));
    const read = {};
    { const asked = { ...T.NEW_RULE, text: 'black removal I own' }, own = T.openRule(asked, env).reading.parts.find((x) => x.query === 'is:owned'), o = T.openRule(T.dropPart(asked, own), env); read['(own taken out)'] = [o.reading.kind, T.searchIn({ in: 'all' }, o.compiled, env).length]; }
    for (const text of ['black removal I own', 'black removal', 'common black removal', 'legendary dragons for commander', 'red creatures under 3 mana', 'up to 3 mana red creatures', 'foils I have duplicates of', 'lands producing red and green', 'Counterspell', 'counterspells', 'dragon', 'dragons', 'elves', 'ramp', 'removal', 'draw', 'tokens', 'tutor', 'tutors', 'board wipes', 'protection', 'blue dragon', 'red elemental', 'white angels with flying', 'commander legal elves', 'instants or sorceries from alpha', 'mana rocks', 'treasure', 'light', 'sol ring', 'bolt lightning', 'M10 146', 'insectile aberration', 'fire // ice', 'lightnig bolt', 'fblthp', 'graveyard hate', 'cheap goblins', 'legendary creatures in modern', 'wrath', 'bounce', 'spare foils', 't:elf c:g -is:owned']) {
      const rule = { ...T.NEW_RULE, text }, [o, a] = ms(() => T.openRule(rule, env)), [rows, b] = ms(() => (o.stopped ? [] : T.searchIn(rule.scope, o.compiled, env))), [sug, d] = ms(() => T.suggestCards(db, text));
      read[text] = [o.reading.kind, o.reading.parts.map((x) => x.label).join(' + ') || o.query, rows.length, `${a}+${b} ms`, o.reading.unknown.map((x) => `?${x.word}~${x.near ?? ''}`).join(' '), o.reading.offers.map((x) => x.label).join(' / '), `${d} ms`, sug.map((x) => `${x.card.name}${x.back ? ' (back)' : ''}${x.guess ? '?' : ''}`).join('; ')];
    }
    const big = { mine: ms(() => T.searchIn({ in: 'mine' }, T.openRule(T.NEW_RULE, env).compiled, env).length), mineRemoval: ms(() => T.searchIn({ in: 'mine' }, T.openRule({ ...T.NEW_RULE, text: 'removal' }, env).compiled, env).length), printings: ms(() => T.searchIn({ in: 'all' }, T.openRule({ ...T.NEW_RULE, text: 's:lea -is:owned unique:prints' }, env).compiled, env).length) };
    return { firstMs, purposes, wrong, read, big };
  });
  console.log(`SEARCH first use ${found.firstMs} ms, 10,000 stacks ${JSON.stringify(found.big)}`);
  for (const [id, x] of Object.entries(found.purposes)) console.log(`PURPOSE ${id}: ${x.n} ${JSON.stringify(x.why)} ${x.some.join('; ')}`);
  for (const [t, x] of Object.entries(found.read)) console.log(`READ ${t} => ${x.join(' | ')}`);
  console.log(`PURPOSE MISSES ${found.wrong.join(', ') || 'none'}`);
  assert.deepEqual(found.wrong, [], 'well-known cards are filed under the right purpose');
  for (const [id, x] of Object.entries(found.purposes)) assert.ok(x.n >= 12, `${id} finds too little`);
  for (const t of ['light', 'bolt lightning']) assert.match(found.read[t][7], /Lightning Bolt/, t);
  for (const [t, want] of Object.entries({ elves: 'phrase', dragons: 'phrase', removal: 'phrase', ramp: 'phrase', draw: 'phrase', tutor: 'phrase', Counterspell: 'name', 'blue dragon': 'name', 'sol ring': 'name', 'bolt lightning': 'name' })) assert.equal(found.read[t][0], want, t);
  assert.deepEqual([found.read['black removal'][0], found.read['common black removal'][0], found.read['(own taken out)'][0]], ['phrase', 'name', 'phrase']); assert.ok(found.read['(own taken out)'][1] > 100);
  assert.equal(found.read['legendary dragons for commander'][0], 'phrase'); assert.ok(found.read['legendary dragons for commander'][2] > 30 && !found.read['legendary dragons for commander'][4], 'every word is understood');
  assert.ok(found.read['commander legal elves'][2] > 300); assert.match(found.read['fire // ice'][7], /^Fire \/\/ Ice/);

  // Every real card, pasted as a list: by name alone, by its front name, with a quantity, and every printing by set and number.
  const pasted = await p.evaluate(async () => {
    const T = await import('/real-test.js'), { db } = await T.loadCards(() => {}), out = {}, cards = db.cards.filter((c) => !(c.flags & 4)), prints = Array.from({ length: db.printCount }, (_, i) => db.printing(i)).filter((x) => !(x.card.flags & 4));
    const ways = { name: [cards, (c) => c.name, (c, r) => r.card.name === c.name], front: [cards.filter((c) => !(c.flags & 8)), (c) => c.name.split(' // ')[0], (c, r) => !(r.card.flags & 4) && r.card.name.split(' // ').includes(c.name.split(' // ')[0])], counted: [cards, (c) => `2 ${c.name}`, (c, r, q) => r.card.name === c.name && q === 2],
      printing: [prints, (x) => `1 ${x.card.name.split(' // ')[0]} (${x.set.code.toUpperCase()}) ${x.number}`, (x, r) => r.id === x.id] };
    for (const [way, [all, text, right]] of Object.entries(ways)) {
      const t = performance.now(), r = T.importAny(db, all.map(text).join('\n')), at = new Map([...r.rows, ...r.badQty, ...r.aside].map((x) => [x.line, x]));
      const bad = all.map((x, i) => [text(x), at.get(i + 1), x]).filter(([, x, want]) => !x?.print || !right(want, x.print, x.qty) || (way !== 'counted' && x.qty !== 1));
      out[way] = { n: all.length, gone: all.filter((_, i) => !at.has(i + 1)).map(text).slice(0, 40), bad: bad.length, some: bad.slice(0, 40).map(([s, x]) => `${s} => ${x?.print ? `${x.qty} ${x.print.card.name} ${x.print.set.code} ${x.print.number}` : 'nothing'}`), ms: Math.round(performance.now() - t) };
    }
    return out;
  });
  for (const [way, x] of Object.entries(pasted)) console.log(`PASTED ${way}: ${x.n} lines in ${x.ms} ms, ${x.bad} read wrongly. ${x.some.join('; ')} GONE: ${x.gone.join('; ') || 'none'}`);
  for (const [way, x] of Object.entries(pasted)) assert.deepEqual(x.gone, [], `${way}: no line disappears`);
  // New sets bring odd names and numbers, so a handful is reported rather than stopping a release.
  for (const [way, x] of Object.entries(pasted)) assert.ok(x.bad <= 10, `${way}: names are read as the right card`);
  if (process.argv.includes('--search')) await finish(0);

  const out = await p.evaluate(async (COUNT) => {
    const T = await import('/real-test.js');
    // The picture site drops a connection now and then. Try a few times before calling it a failure, and say which picture it was.
    const picture = async (url) => { for (let n = 1; ; n++) try { return await fetch(url, n > 1 ? { cache: 'reload' } : {}); } catch (e) { if (n === 5) throw new Error(`${url}: ${e.message}, ${n} times`); await new Promise((ok) => setTimeout(ok, n * 3000)); } };
    const t0 = performance.now();
    const { db } = await T.loadCards(() => {});
    const loadMs = performance.now() - t0;
    const env = { db, owned: new Map(), inDecks: new Map(), ownedPrints: new Map() };
    const timed = {};
    const search = (q, o) => { const t = performance.now(); const c = T.compileQuery(q, env); const r = T.searchCards(c, env, o); timed[q] = [r.length, Math.round(performance.now() - t)]; return r; };
    search('bolt'); search('o:"draw a card" c:u mv<=2'); search('t:elf f:commander'); search('s:lea'); search('a:guay', { printings: true }); search('is:reserved'); search('banned:commander'); search('t:land produces:g -t:basic'); search('is:commander id=wubrg');
    // Goals for real sets: every card, every ordinary printing, every printing.
    const goals = {};
    for (const set of ['lea', 'fdn', 'dmu', '2xm']) { const t = performance.now(), n = (count, variants) => T.goalRows(db, { set, count, variants, finish: 'any' }, []).length; goals[set] = [n('cards', false), n('prints', false), n('prints', true), `${Math.round(performance.now() - t)} ms`]; }
    { const list = db.cards.filter((c) => !(c.flags & 12)).slice(0, 2000).map((c) => ({ oid: c.oid })), mine = list.map((x, i) => ({ id: `g${i}`, kind: 'entry', oid: x.oid, print: db.defaultPrinting(db.card(x.oid)).id, qty: 1, finish: 'nonfoil' })), run = (l) => { const t = performance.now(); T.goalRows(db, { list: l, count: 'cards', variants: false, finish: 'both' }, mine); return Math.round((performance.now() - t) * 10) / 10; }; timed['a goal of 2,000 cards, then again'] = [run(list), run(list)]; }
    const ti = performance.now(); T.nameIndex(db); const indexMs = performance.now() - ti;

    const mk = (name) => db.byName(name);
    const decks = { 'Lathril, Blade of the Elves': ['Llanowar Elves', 'Elvish Archdruid', 'Beast Whisperer'], "Atraxa, Praetors' Voice": ['Doubling Season', 'Deepglow Skate'], 'Krenko, Mob Boss': ['Goblin Chieftain'], 'Sythis, Harvest\'s Hand': ['Enchantress\'s Presence'] };
    const suggestions = {};
    for (const [c, rest] of Object.entries(decks)) {
      const deck = { format: 'commander', cards: [{ oid: mk(c).oid, qty: 1, board: 'command' }, ...rest.map((n) => ({ oid: mk(n).oid, qty: 1, board: 'main' }))] };
      const t = performance.now(); const a = T.analyze(db, deck); const s = T.suggest(db, deck, a, { owned: new Map(), ownedOnly: false, limit: 14 });
      suggestions[c] = { ms: Math.round(performance.now() - t), tribe: a.tribe, themes: a.themes.map((x) => x.id), top: s.map((x) => x.card.name) };
    }
    const deck60 = { format: 'modern', cards: ['Lightning Bolt', 'Monastery Swiftspear', 'Lava Spike'].map((n) => ({ oid: mk(n).oid, qty: 4, board: 'main' })) };
    { const a = T.analyze(db, deck60); suggestions['Modern burn'] = { themes: a.themes.map((x) => x.id), top: T.suggest(db, deck60, a, { owned: new Map(), ownedOnly: false, limit: 14 }).map((x) => x.card.name) }; suggestions['Modern burn'].cheapDamage = suggestions['Modern burn'].top.filter((n) => { const c = mk(n); return c.mv <= 2 && /deals? .*damage/i.test(c.text); }).length; }

    // What could stand in for well-known cards, to read through, and checked for the rules that can't bend.
    const sizes = []; for (const name of ['Lightning Bolt', 'Forest', 'Sol Ring', 'Counterspell', 'Atraxa, Praetors\' Voice', 'Serra Angel', 'Command Tower', 'Beast Within', 'Delver of Secrets', 'Llanowar Elves', 'Rhystic Study', 'Cultivate']) { const r = await picture(T.imageUrl(db.defaultPrinting(mk(name)), 'normal')); sizes.push(r.ok ? (await r.blob()).size : 0); }
    const stand = {};
    for (const [format, lead, rest, olds] of [
      ['commander', 'Lathril, Blade of the Elves', ['Llanowar Elves', 'Elvish Archdruid', 'Beast Whisperer', 'Cultivate', 'Putrefy', 'Command Tower', 'Elvish Mystic', 'Imperious Perfect'], ['Assassin\'s Trophy', 'Demonic Tutor', 'Overgrown Tomb', 'Priest of Titania', 'Toxic Deluge', 'Sol Ring']],
      ['commander', "Atraxa, Praetors' Voice", ['Doubling Season', 'Deepglow Skate', 'Evolution Sage', 'Farseek'], ['Swords to Plowshares', 'Rhystic Study', 'Counterspell', 'Beast Within', 'Teferi\'s Protection', 'Breeding Pool']],
      ['modern', '', ['Monastery Swiftspear', 'Lava Spike', 'Rift Bolt', 'Mountain'], ['Lightning Bolt', 'Goblin Guide', 'Sacred Foundry']]]) for (const old of olds) {
      const four = format === 'modern' ? 4 : 1, line = { oid: mk(old).oid, qty: four, board: 'main' }, deck = { format, cards: [...(lead ? [{ oid: mk(lead).oid, qty: 1, board: 'command' }] : []), line, ...rest.map((n) => ({ oid: mk(n).oid, qty: four, board: 'main' }))] };
      const t = performance.now(), r = T.replacements(db, deck, line, four, { free: new Map(), from: 'all', limit: 6 });
      const id = lead ? mk(lead).identity : 63, bad = r.filter((x) => x.card === mk(old) || x.card.identity & ~id || db.legality(x.card, format) !== 'legal').map((x) => x.card.name);
      stand[`${old} (${format})`] = { ms: Math.round(performance.now() - t), bad, top: r.map((x) => `${x.card.name}: ${[...x.keeps, ...x.loses.map((l) => `- ${l}`)].join('; ')}`) };
    }

    // Photos: real card pictures, tilted, shifted, dimmed, softened and made grainy.
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const BOX = { x: 60, y: 750 - (960 * 88) / 63 / 2, w: 960, h: (960 * 88) / 63 };
    const photo = async (x) => {
        const blob = await (await picture(T.imageUrl(x, 'large'))).blob();
        const bmp = await createImageBitmap(blob);
        const c = document.createElement('canvas'); c.width = 1080; c.height = 1500; const g = c.getContext('2d');
        g.fillStyle = `hsl(${rnd() * 360} 25% ${20 + rnd() * 45}%)`; g.fillRect(0, 0, 1080, 1500);
        const w = 960 * (0.97 + rnd() * 0.06), h = w * 88 / 63;
        g.filter = `blur(${0.4 + rnd() * 1.1}px) brightness(${0.7 + rnd() * 0.45})`;
        g.translate(540 + (rnd() - 0.5) * 26, 750 + (rnd() - 0.5) * 26); g.rotate((rnd() - 0.5) * 0.06);
        g.drawImage(bmp, -w / 2, -h / 2, w, h); g.resetTransform(); g.filter = 'none';
        const im = g.getImageData(0, 0, 1080, 1500); for (let i = 0; i < im.data.length; i += 4) { const e = (rnd() - 0.5) * 22; im.data[i] += e; im.data[i + 1] += e; im.data[i + 2] += e; } g.putImageData(im, 0, 0);
        return c;
    };
    const pools = { modern: [], middle: [], old: [] };
    for (let i = 0; i < db.printCount; i++) {
      const x = db.printing(i);
      if (x.lang !== 'en' || x.card.flags & 12 || x.flags & (32 | 1024 | 256) || x.card.layout === 'split' || x.set.type === 'memorabilia' || x.set.type === 'funny') continue;
      const y = +x.released.slice(0, 4); pools[y >= 2015 ? 'modern' : y >= 2003 ? 'middle' : 'old'].push(x);
    }
    const res = {}; const misses = []; let ms = 0, n = 0;
    for (const [era, share] of [['modern', 0.5], ['middle', 0.25], ['old', 0.25]]) {
      const r = (res[era] = { n: 0, name: 0, sureRight: 0, sureWrong: 0, exact: 0, wrongPrint: 0, warned: 0, twinOffered: 0, silent: 0, confirmed: 0, confirmedWrong: 0 });
      for (let k = 0; k < COUNT * share; k++) {
        const x = pools[era][Math.floor(rnd() * pools[era].length)];
        const c = await photo(x);
        const t = performance.now(); const got = await T.read(db, c, BOX); ms += performance.now() - t; n++;
        r.n++;
        const right = typeof got !== 'string' && got.print.card === x.card;
        if (right) r.name++;
        if (typeof got !== 'string' && got.sure) { if (right) r.sureRight++; else r.sureWrong++; }
        // Every wrong printing counts as wrong. What matters is whether the user was told: by "Check the set", or by being offered the look-alike.
        if (right && got.print.id === x.id) r.exact++;
        else if (right) { r.wrongPrint++; if (!got.printSure) r.warned++; else if (T.lookalikes(db, got.print).some((l) => l.id === x.id)) r.twinOffered++; else r.silent++; }
        // What "Add confirmed" would put in the collection without anyone looking.
        if (typeof got !== 'string' && got.sure && got.printSure && !T.lookalikes(db, got.print).length) { r.confirmed++; if (got.print.id !== x.id) r.confirmedWrong++; }
        if (!right || got.print.id !== x.id) misses.push(`${era} ${x.card.name} (${x.set.code} ${x.number}, ${x.card.prints.length} prints) got ${typeof got === 'string' ? got : `${got.print.card.name} (${got.print.set.code} ${got.print.number}) score ${got.score.toFixed(2)} sure ${got.sure}/${got.printSure} | ${got.text.replace(/\s+/g, ' ').slice(0, 130)}`}`);
        await new Promise((z) => setTimeout(z, 30));
      }
    }
    // Cards that were once logged as a look-alike without a word. Always the same ones, so a fix can't quietly come undone.
    const fixed = [];
    for (const [set, number] of [['psos', '105p'], ['plst', 'MH3-45'], ['plst', 'XLN-17'], ['pmh3', '189s'], ['psnc', '30p'], ['plst', 'ELD-34'], ['pvow', '262p'], ['piko', '259s'], ['plst', 'M3C-316'], ['plst', 'IMA-206'], ['plst', 'RIX-141'], ['pmh2', '138s'], ['pdmu', '206s'], ['7ed', '72★']]) {
      const x = db.printBySetNumber(set, number);
      if (!x) { fixed.push(`${set} ${number}: no longer in the database`); continue; }
      const c = await photo(x), got = await T.read(db, c, BOX);
      const told = typeof got !== 'string' && (got.print.id === x.id || !got.printSure || !got.sure || T.lookalikes(db, got.print).some((l) => l.id === x.id));
      fixed.push(`${told || typeof got === 'string' ? 'ok' : 'SILENT'} ${set} ${number}: ${typeof got === 'string' ? got : `${got.print.set.code} ${got.print.number}${got.printSure ? '' : ', check'}`}`);
    }
    return { goals, fixed, loadMs: Math.round(loadMs), indexMs: Math.round(indexMs), timed, suggestions, stand, sizes, res, misses, avgMs: Math.round(ms / n) };
  }, COUNT);
  console.log(JSON.stringify({ ...out, misses: undefined, fixed: undefined }, null, 1));
  console.log(out.misses.join('\n'));
  for (const [set, [cards, plain, all]] of Object.entries(out.goals)) assert.ok(cards > 100 && cards <= plain && plain <= all, `goal for ${set}`);
  console.log(out.fixed.map((f) => `FIXED ${f}`).join('\n'));
  const sum = (k) => Object.values(out.res).reduce((n, r) => n + r[k], 0);
  console.log(`TOTAL of ${sum('n')}: ${sum('name')} right name, ${sum('exact')} exact printing, ${sum('wrongPrint')} wrong printing (${sum('warned')} said to check, ${sum('twinOffered')} offered the look-alike, ${sum('silent')} silent)`);
  console.log(`Added without a check: ${sum('confirmed')} of ${sum('n')}, ${sum('confirmedWrong')} of them wrong. The other ${sum('n') - sum('confirmed')} wait for the user.`);
  assert.ok(!out.fixed.some((f) => f.startsWith('SILENT')), 'a known look-alike was logged without a word');
  for (const [era, r] of Object.entries(out.res)) {
    assert.ok(r.sureWrong <= r.n * 0.04, `${era}: too many confident mistakes`);
    assert.ok(r.silent <= r.n * 0.04, `${era}: too many wrong printings without a word`);
    assert.ok(r.name / r.n >= { modern: 0.85, middle: 0.8, old: 0.7 }[era], `${era}: too many unread names`);
  }
  // Suggestions are partly taste, but a plain burn deck and an Elf deck should be offered obvious company.
  const among = (deck, names) => names.filter((n) => out.suggestions[deck].top.includes(n)).length;
  assert.ok(among('Lathril, Blade of the Elves', ['Priest of Titania', 'Imperious Perfect', 'Leaf-Crowned Visionary', 'Elvish Warmaster', 'Marwyn, the Nurturer', 'Elvish Champion', 'Canopy Tactician', 'Timberwatch Elf']) >= 2, 'Elf suggestions');
  console.log(`\nA deck picture takes ${Math.round(out.sizes.reduce((a, b) => a + b, 0) / out.sizes.length / 1000)} kB on average, ${Math.min(...out.sizes)} to ${Math.max(...out.sizes)}`); assert.ok(out.sizes.every((n) => n > 5000), 'every picture arrives');
  for (const [old, x] of Object.entries(out.stand)) { console.log(`\nInstead of ${old}, ${x.ms} ms\n  ${x.top.join('\n  ')}`); assert.deepEqual(x.bad, [], old); assert.ok(x.top.length, `${old} has something in its place`); }
  assert.ok(out.suggestions['Modern burn'].cheapDamage >= 8, 'a burn deck should mostly be offered cheap damage');
  assert.ok(out.timed['banned:commander'][0] > 30 && out.timed['s:lea'][0] > 250 && out.timed['is:reserved'][0] > 500);
  assert.deepEqual(errors, []);
  await finish(0);
} catch (e) { console.error(e); await finish(1); }
