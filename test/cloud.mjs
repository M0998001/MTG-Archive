// Checks supabase/schema.sql against a real Postgres. Run: node test/cloud.mjs (needs psql and a local Postgres)
import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
import { startMock } from './supabase-mock.mjs';

const m = await startMock(54399);
try {
  const a = id(), b = id();
  await m.psql(`insert into auth.users values ('${a}','a@x'),('${b}','b@x')`);
  const phone = id(), other2 = id(); let n = 0;
  const pushFrom = async (who, device, ...items) => JSON.parse(await m.as(who, `select public.push_records('${device}', '${JSON.stringify(items.map((i) => ({ deleted: i.data === null, modified: 100, rev: 0, seq: ++n, ...i })))}'::jsonb)`));
  const push = (who, ...items) => pushFrom(who, phone, ...items);
  const rows = async (who) => JSON.parse(await m.as(who, `select coalesce(json_agg(r order by rev),'[]') from public.records r`));
  const denied = async (p, why) => assert.rejects(p, /denied|violates row-level|Not signed in/, why);
  const binder = id(), other = id(), e1 = id(), e2 = id(), deck = id();
  const entry = (i, more) => ({ id: i, kind: 'entry', data: { id: i, kind: 'entry', qty: 1, ...more } });

  const first = await push(a, { id: binder, kind: 'binder', data: { id: binder, name: 'Trades', shelf: 'private shelf' } }, { id: other, kind: 'binder', data: { id: other, name: 'Secret' } },
    entry(e1, { binder, place: { page: 7, pocket: 5 }, note: 'private note', tags: ['private tag'], hidden: 'private field' }), entry(e2, { binder: other, qty: 9 }), { id: deck, kind: 'deck', data: { id: deck, name: 'Elves', notes: 'private plan', meant: { loops: true }, cards: [{ oid: e1, print: e2, qty: 4, board: 'main', name: 'Forest', id: 'line', counted: { id: 'private', qty: 4 }, out: 2 }, { oid: e2, qty: 1, board: 'side' }] } });
  assert.ok(first.every((r) => r.ok));
  assert.equal((await rows(b)).length, 0, 'other users see nothing');
  await push(b, entry(e1, { qty: 77 }));
  assert.equal((await rows(a)).find((r) => r.id === e1).data.qty, 1, 'the same id in another account is a separate record');
  for (const [who, sql, why] of [
    [b, `insert into public.records (user_id,id,kind,data) values ('${a}','${id()}','entry','{}')`, 'writing into another account'],
    [a, `insert into public.records (id,kind,data) values ('${id()}','entry','{}')`, 'writing around push_records'],
    [a, 'update public.records set rev = 0', 'editing records directly'],
    [null, 'select * from public.records', 'signed-out reading'], [null, 'select * from public.shares', 'signed-out listing of links'],
    [null, `select public.push_records('${id()}', '[]')`, 'signed-out writing'], [null, 'select public.delete_account()', 'signed-out account deletion'],
  ]) await denied(m.as(who, sql), why);

  // Conflicts: a change made to an old version comes back with the current one.
  const rev = first[2].rev, seq = ++n;
  const [ok] = await push(a, { ...entry(e1, { binder, qty: 2 }), rev, seq });
  assert.ok(ok.ok && ok.rev > rev);
  const [late] = await push(a, { ...entry(e1, { binder, qty: 5 }), rev });
  assert.deepEqual([late.ok, late.data.qty, late.rev, late.seen[phone]], [false, 2, ok.rev, seq]);
  const [again] = await push(a, { ...entry(e1, { binder, qty: 2 }), rev, seq });
  assert.deepEqual([again.ok, again.rev], [true, ok.rev], 'sending the same change twice does nothing the second time');
  // Another phone makes a great many changes. The record of what the first phone sent must outlast them.
  let at = ok.rev;
  for (let k = 0; k < 60; k++) { const [r] = await pushFrom(a, other2, { ...entry(e1, { binder, qty: 3 + k }), rev: at }); assert.ok(r.ok); at = r.rev; }
  const [old] = await push(a, { ...entry(e1, { binder, qty: 2 }), rev, seq });
  assert.deepEqual([old.ok, old.data.qty, old.seen[phone]], [false, 62, seq]);
  await push(a, { ...entry(e1, { binder, qty: 6, note: 'private note', tags: ['private tag'] }), rev: at });

  const share = async (who, kind, target) => { const t = id().replaceAll('-', ''); await m.as(who, `insert into public.shares (token,kind,target,owner_name) values ('${t}','${kind}',${target ? `'${target}'` : 'null'},'Al')`); return t; };
  // A saved search syncs like anything else, and never reaches a shared link.
  const look = id(); assert.ok((await push(a, { id: look, kind: 'search', data: { id: look, kind: 'search', name: 'Secret search', rule: { v: 1, text: 'private wording' } } }))[0].ok);
  const label = id(); assert.ok((await push(a, { id: label, kind: 'tag', data: { id: label, kind: 'tag', name: 'private tag name' } }))[0].ok, 'a tag syncs too');
  const open = async (t, after) => JSON.parse((await m.as(null, `select public.get_share('${t}'${after ? `,'${after}'` : ''})`)) || 'null');
  const sb = await share(a, 'binder', binder), sc = await share(a, 'collection'), sd = await share(a, 'deck', deck);
  let got = await open(sb);
  assert.deepEqual([got.entries.length, got.entries[0].qty, got.binders.length, got.owner, !!got.updated], [1, 6, 1, 'Al', true], 'a binder link shows only that binder');
  assert.ok(!/private|Secret/.test(JSON.stringify(got)) && !JSON.stringify(got).includes(a), 'no notes, unknown fields, other binders or account ids');
  assert.equal((await open(sc)).entries.length, 2); assert.ok(!/Secret search|private/.test(JSON.stringify(await open(sc))), 'saved searches, tags and shelves stay private');
  got = await open(sd); assert.equal(got.deck.name, 'Elves'); assert.ok(!('notes' in got.deck));
  assert.deepEqual(got.deck.cards, [{ oid: e1, print: e2, qty: 4, board: 'main', name: 'Forest' }, { oid: e2, qty: 1, board: 'side' }], 'a deck link carries the list and nothing else');
  { const gone = id(), owed = id(); await push(a, entry(gone, { binder: null, qty: 0, out: 2 }), entry(owed, { binder: null, qty: -1, out: 3 })); assert.equal((await open(sc)).entries.length, 2, 'emptied stacks stay private'); }
  assert.equal((await open(await share(b, 'deck', deck))).deck, null, "a link can't point at someone else's deck");

  // Big collections arrive in pages with nothing missed or repeated.
  for (let k = 0; k < 5; k++) await push(a, ...Array.from({ length: 900 }, () => entry(id(), { binder: null })));
  const seen = new Set(); let pages = 0;
  for (let next = null; pages === 0 || next; pages++) { const g = await open(sc, next); for (const e of g.entries) { assert.ok(!seen.has(e.id)); seen.add(e.id); } next = g.next; }
  assert.deepEqual([seen.size, pages], [4502, 3]);

  await m.as(b, `delete from public.shares where token='${sb}'`);
  assert.ok(await open(sb), 'others cannot turn off a link');
  await m.as(a, `delete from public.shares where token='${sb}'`);
  assert.equal(await open(sb), null, 'a link stops working when turned off');
  await push(a, { id: deck, kind: 'deck', data: null, rev: first[4].rev });
  assert.equal((await open(sd)).deck, null, 'a deleted deck is no longer shared');
  await m.as(a, 'select public.delete_account()');
  assert.equal(await m.psql(`select count(*) from public.records where user_id='${a}'`), '0');
  assert.equal(await open(sc), null);
  assert.equal((await rows(b)).length, 1, 'deleting one account leaves others alone');

  // Usernames: one person each, whatever the capitals.
  const [ann, ben, cat, dan] = [id(), id(), id(), id()], call = async (who, sql) => { const out = await m.as(who, `select ${sql}`); try { return JSON.parse(out); } catch { return out; } };
  await m.psql(`insert into auth.users values ${[ann, ben, cat, dan].map((u, i) => `('${u}','${'abcd'[i]}@friends')`).join()}`);
  assert.equal(await call(null, "public.username_free('Ann')"), 't');
  assert.deepEqual([await call(ann, "public.claim_username('Ann')"), await call(ben, "public.claim_username('ANN')"), await call(ben, "public.claim_username('b')"), await call(ben, "public.claim_username('Ben; drop')"), await call(ben, "public.claim_username('Admin_')"), await call(ben, "public.claim_username(null)")], ['ok', 'taken', 'bad', 'bad', 'taken', 'bad']);
  assert.deepEqual([await call(null, "public.username_free('ann')"), await call(ann, "public.username_free('ann')"), await call(null, "public.username_free('no spaces')")], ['f', 't', 'f']);
  assert.equal(await call(dan, "public.ask_friend('Ann')"), 'nameless', 'a name comes first');
  for (const [u, n2] of [[ben, 'Ben'], [cat, 'Cat'], [dan, 'Dan']]) assert.equal(await call(u, `public.claim_username('${n2}')`), 'ok');
  const people = (u) => call(u, 'public.my_people()');

  // Nobody signed out, and nobody going around the functions.
  for (const f of ["claim_username('x')", 'my_people()', "ask_friend('Ann')", "accept_friend('Ann')", "drop_friend('Ann')", "block_person('Ann', true)", "share_with('collection', null, true, '{}')", 'my_grants()', 'shared_with_me()', "open_shared('Ann', 'collection')"]) await denied(m.as(null, `select public.${f}`), `signed out: ${f}`);
  for (const t of ['profiles', 'friends', 'blocks', 'grants']) for (const u of [ann, null]) await denied(m.as(u, `select * from public.${t}`), `reading ${t}`);
  await denied(m.as(ben, `insert into public.grants (user_id, kind, friend) values ('${ann}', 'collection', '${ben}')`), 'letting yourself in');
  await denied(m.as(ben, `insert into public.friends (asker, asked, accepted) values ('${ann}', '${ben}', now())`), 'accepting for somebody else');
  for (const f of [`shared_view('${ann}', 'collection', null, '', null)`, "person('Ann')", `are_friends('${ann}', '${ben}')`]) await denied(m.as(ben, `select public.${f}`), `inner function ${f}`);

  // Friends: a request does nothing until it's accepted.
  const box = id(), box2 = id(), list = id(), c1 = id(), c2 = id();
  await push(ann, { id: box, kind: 'binder', data: { id: box, name: 'Trades', shelf: 'private shelf' } }, { id: box2, kind: 'binder', data: { id: box2, name: 'Secret' } }, entry(c1, { binder: box, note: 'private note' }), entry(c2, { binder: box2, qty: 3 }), { id: list, kind: 'deck', data: { id: list, name: 'Elves', notes: 'private plan', cards: [] } });
  await call(ann, "public.share_with('collection', null, true, '{}')");
  const look2 = (u, kind, target, owner = 'Ann') => call(u, `coalesce(public.open_shared('${owner}', '${kind}', ${target ? `'${target}'` : 'null'}), 'null')`);
  assert.equal(await look2(ben, 'collection'), null, 'every friend means friends only');
  assert.deepEqual([await call(ben, "public.ask_friend('@ann')"), await call(ben, "public.ask_friend('Ann')"), await call(ben, "public.ask_friend('nobody_here')"), await call(ben, "public.ask_friend('Ben')")], ['sent', 'sent', 'none', 'self']);
  assert.deepEqual([(await people(ann)).incoming, (await people(ben)).outgoing, (await people(ben)).friends], [['Ben'], ['Ann'], []]);
  assert.equal(await look2(ben, 'collection'), null); assert.deepEqual(await call(ben, 'public.shared_with_me()'), []);
  assert.equal(await call(ben, "public.accept_friend('Ann')"), 'f', 'you can’t accept your own request');
  assert.equal(await look2(ben, 'collection'), null);
  assert.equal(await call(ann, "public.accept_friend('Ben')"), 't');
  assert.deepEqual([(await people(ann)).friends, (await people(ben)).friends], [['Ben'], ['Ann']]);
  assert.equal((await look2(ben, 'collection')).entries.length, 2);

  // Sharing one thing with one person shows that thing and nothing else.
  await call(ann, "public.share_with('collection', null, false, '{}')");
  assert.equal(await look2(ben, 'collection'), null, 'taking it back works right away');
  await call(cat, "public.ask_friend('Ann')"); await call(ann, "public.ask_friend('Cat')"); assert.deepEqual((await people(cat)).friends, ['Ann'], 'asking back is accepting');
  await call(ann, `public.share_with('binder', '${box}', false, '{ben,Dan}')`); await call(ann, `public.share_with('deck', '${list}', true, '{}')`);
  assert.deepEqual((await call(ann, 'public.my_grants()')).sort((x, y) => x.kind.localeCompare(y.kind)), [{ kind: 'binder', target: box, everyone: false, names: ['Ben'] }, { kind: 'deck', target: list, everyone: true, names: [] }], 'only friends can be named');
  const seen2 = await look2(ben, 'binder', box); assert.deepEqual([seen2.owner, seen2.entries.length, seen2.binders.length], ['Ann', 1, 1]);
  assert.ok(!/private|Secret/.test(JSON.stringify(seen2)) && !JSON.stringify(seen2).includes(ann));
  assert.deepEqual([await look2(cat, 'binder', box), await look2(ben, 'binder', box2), await look2(ben, 'collection'), await look2(dan, 'deck', list)], [null, null, null, null]);
  assert.equal((await look2(cat, 'deck', list)).deck.name, 'Elves');
  const mine = await call(ben, 'public.shared_with_me()'); assert.deepEqual(mine.map((x) => [x.owner, x.kind, x.name]), [['Ann', 'binder', 'Trades'], ['Ann', 'deck', 'Elves']]); assert.ok(!JSON.stringify(mine).includes(ann) && !JSON.stringify(await people(ben)).includes(ann) && !/@friends/.test(JSON.stringify(await people(ben))), 'no ids or emails');
  await assert.rejects(call(ben, `public.share_with('deck', '${list}', true, '{}')`), /isn't in your account/, 'only your own things can be shared');

  // A new name takes effect everywhere, and the old one leads nowhere.
  assert.equal(await call(ann, "public.claim_username('Annie')"), 'ok'); assert.equal(await call(dan, "public.claim_username('Ann')"), 'ok');
  assert.equal(await look2(ben, 'deck', list), null); assert.equal((await look2(ben, 'deck', list, 'Annie')).deck.name, 'Elves');

  // Leaving and blocking.
  await call(ben, "public.drop_friend('Annie')");
  assert.deepEqual([await look2(ben, 'binder', box, 'Annie'), await call(ben, 'public.shared_with_me()')], [null, []]);
  await call(ben, "public.ask_friend('Annie')"); await call(ann, "public.accept_friend('Ben')"); assert.equal(await look2(ben, 'binder', box, 'Annie'), null, 'being friends again doesn’t bring back what was shared by name');
  await call(ann, "public.block_person('Ben', true)");
  assert.deepEqual([await call(ben, "public.ask_friend('Annie')"), (await people(ann)).friends, (await people(ann)).blocked, await call(ann, "public.ask_friend('Ben')"), await look2(ben, 'deck', list, 'Annie')], ['none', ['Cat'], ['Ben'], 'blocked', null]);
  await call(ann, "public.block_person('Ben', false)"); assert.equal(await call(ben, "public.ask_friend('Annie')"), 'sent');
  await push(ann, { id: list, kind: 'deck', data: null, rev: (await rows(ann)).find((r) => r.id === list).rev }); assert.deepEqual(await call(cat, 'public.shared_with_me()'), [], 'a deleted deck leaves the list');
  await m.as(ann, 'select public.delete_account()');
  assert.deepEqual([(await people(cat)).friends, (await people(ben)).outgoing, await m.psql('select count(*) from public.grants'), await call(null, "public.username_free('Annie')")], [[], [], '0', 't']);

  // Private, public and trade binders, and cards friends want from each other.
  const [eve, fay, gus] = [id(), id(), id()]; await m.psql(`insert into auth.users values ${[eve, fay, gus].map((u, i) => `('${u}','${'efg'[i]}@friends')`).join()}`);
  for (const [u, n2] of [[eve, 'Eve'], [fay, 'Fay'], [gus, 'Gus']]) await call(u, `public.claim_username('${n2}')`);
  await call(fay, "public.ask_friend('Eve')"); await call(eve, "public.accept_friend('Fay')");
  const [bolt, ring, elf, bear] = [id(), id(), id(), id()], [bPriv, bPub, bTrade, bPlain] = [id(), id(), id(), id()];
  const bind = (i, name, show) => ({ id: i, kind: 'binder', data: { id: i, kind: 'binder', name, shelf: 'private shelf', ...(show ? { show } : {}) } }), want = (o, name, qty = 1) => ({ id: o, kind: 'want', data: { id: o, kind: 'want', name, qty } });
  const has = (o, binder, name, qty = 1) => { const i = id(); return entry(i, { oid: o, binder, name, qty, print: i, finish: 'foil', condition: 'NM', note: 'private note' }); };
  await push(eve, bind(bPriv, 'Kept'), bind(bPub, 'Shown', 'public'), bind(bTrade, 'Swaps', 'trade'), bind(bPlain, 'Plain'), has(bolt, bPriv, 'Bolt'), has(ring, bTrade, 'Ring', 2), has(elf, bPlain, 'Elf'), has(bear, null, 'Bear'));
  const setShow = async (i, name, show) => { const row = (await rows(eve)).find((x) => x.id === i); assert.ok((await push(eve, { ...bind(i, name, show), rev: row.rev }))[0].ok); };
  await setShow(bPriv, 'Kept', 'private');
  await push(fay, want(bolt, 'Bolt'), want(ring, 'Ring', 3), want(elf, 'Elf'), want(bear, 'Bear')); await push(gus, want(ring, 'Ring'));
  const pairs = async (u) => (await call(u, 'public.trade_matches()')).map((x) => `${x.way} ${x.name} ${x.friend} ${x.spots.map((y) => `${y.binder ?? '-'}${y.trade ? '*' : ''}${y.qty}`)}`);
  // The collection is private, so only what's in the trade binder can be seen, by both of them and by nobody else.
  assert.deepEqual(await pairs(fay), ['have Ring Eve Swaps*2']); assert.deepEqual(await pairs(eve), ['want Ring Fay Swaps*2']); assert.deepEqual(await pairs(gus), [], 'not a friend');
  assert.deepEqual((await call(fay, 'public.shared_with_me()')).map((x) => [x.kind, x.name, x.trade]), [['binder', 'Shown', false], ['binder', 'Swaps', true]]);
  assert.equal((await look2(fay, 'binder', bTrade, 'Eve')).entries.length, 1); assert.deepEqual([await look2(fay, 'binder', bPlain, 'Eve'), await look2(fay, 'binder', bPriv, 'Eve'), await look2(fay, 'collection', null, 'Eve'), await look2(gus, 'binder', bTrade, 'Eve')], [null, null, null, null]);
  // Public: everything but the private binder, for friends and for links alike.
  await call(eve, "public.share_with('collection', null, true, '{}')");
  assert.deepEqual(await pairs(fay), ['have Bear Eve -1', 'have Elf Eve Plain1', 'have Ring Eve Swaps*2']); assert.deepEqual(await pairs(eve), ['want Bear Fay -1', 'want Elf Fay Plain1', 'want Ring Fay Swaps*2']);
  const all2 = await look2(fay, 'collection', null, 'Eve'); assert.deepEqual([all2.entries.map((e) => e.name).sort(), all2.binders.map((b2) => b2.name).sort()], [['Bear', 'Elf', 'Ring'], ['Plain', 'Shown', 'Swaps']]); assert.ok(!/Kept|Bolt|private/.test(JSON.stringify(all2)));
  const open2 = await open(await share(eve, 'collection')); assert.ok(!/Kept|Bolt|private/.test(JSON.stringify(open2))); assert.equal(open2.entries.length, 3);
  assert.ok(!JSON.stringify([await call(fay, 'public.trade_matches()'), await call(eve, 'public.trade_matches()')]).match(new RegExp(`private|${eve}|${fay}|@friends`)), 'no notes, ids or emails');
  // Sharing the private binder with one person by name is still a choice.
  await call(eve, `public.share_with('binder', '${bPriv}', false, '{Fay}')`); assert.ok((await pairs(fay)).includes('have Bolt Eve Kept1')); await call(eve, `public.share_with('binder', '${bPriv}', false, '{}')`);
  // Nothing a friend writes can break the other's list.
  await push(fay, { id: id(), kind: 'entry', data: { oid: ring, qty: 'lots', binder: 'nowhere' } }, { id: id(), kind: 'want', data: { name: { a: 1 }, qty: [] } }, { id: id(), kind: 'binder', data: { show: ['trade'], name: 5 } }); await push(eve, want(ring, 'Ring')); assert.equal((await pairs(eve)).length, 3);
  await denied(m.as(null, 'select public.trade_matches()'), 'signed out');
  await call(fay, "public.drop_friend('Eve')"); assert.deepEqual([await pairs(eve), await pairs(fay), await look2(fay, 'binder', bTrade, 'Eve')], [[], [], null], 'it ends with the friendship');

  // Playgroups: made by one person, joined only by saying yes or by the link, and seen by nobody else.
  const [ivy, jon, kai, lea] = [id(), id(), id(), id()]; await m.psql(`insert into auth.users values ${[ivy, jon, kai, lea].map((u, i) => `('${u}','${'ijkl'[i]}@group')`).join()}`);
  await assert.rejects(call(ivy, "public.make_group('Nameless')"), /username first/); for (const [u, n2] of [[ivy, 'Ivy'], [jon, 'Jon'], [kai, 'Kai'], [lea, 'Lea']]) await call(u, `public.claim_username('${n2}')`);
  await call(jon, "public.ask_friend('Ivy')"); await call(ivy, "public.accept_friend('Jon')");
  const grp = await call(ivy, "public.make_group('  Friday night ')"), page = (u) => call(u, `coalesce(public.open_group('${grp}'), 'null')`), mineOf = (u) => call(u, 'public.my_groups()'), no = async (u, f, why) => assert.rejects(call(u, `public.${f}`), why);
  await no(ivy, "make_group('   ')", /name of up to 60/); assert.equal(await call(ivy, `public.invite_to_group('${grp}', '{Jon,Kai,nobody}')`), 1, 'only friends can be asked');
  assert.deepEqual((await mineOf(jon)).map((g) => [g.name, g.joined, g.by, g.members]), [['Friday night', false, 'Ivy', 1]]); assert.equal(await page(jon), null, 'an invitation shows nothing yet'); assert.deepEqual(await mineOf(kai), []);
  await no(jon, `report_game('${grp}', '${id()}', '{}')`, /not in this playgroup/); assert.equal(await call(kai, `public.answer_group('${grp}', true)`), 'f', 'nobody can accept what they weren’t sent'); assert.equal(await call(jon, `public.answer_group('${grp}', true)`), 't');
  const code = (await page(ivy)).code; assert.deepEqual(await call(null, `public.peek_group('${code}')`), { name: 'Friday night', members: 2 }); assert.equal(await call(kai, `public.join_group('${code}')`), grp); assert.equal(await call(kai, `public.join_group('${code}')`), grp, 'twice is once');
  assert.deepEqual([(await page(kai)).members, (await page(kai)).owner, (await page(kai)).mine, (await page(ivy)).mine], [['Ivy', 'Jon', 'Kai'], 'Ivy', false, true]);
  await no(kai, `renew_code('${grp}')`, /owner/); const code2 = await call(ivy, `public.renew_code('${grp}')`); assert.equal(await call(lea, `coalesce(public.join_group('${code}')::text, 'none')`), 'none'); assert.equal(await call(null, `coalesce(public.peek_group('${code}')::text, 'none')`), 'none');
  await call(ivy, "public.block_person('Lea', true)"); assert.equal(await call(lea, `coalesce(public.join_group('${code2}')::text, 'none')`), 'none', 'someone the owner blocked');
  // Games.
  const report = (u, g, body) => call(u, `public.report_game('${grp}', '${g}', '${JSON.stringify(body)}'::jsonb)`), g1 = id(), elfLord = id();
  const table = { played: '2026-12-20', format: 'commander', minutes: 75, turns: 9, ending: 'combat', note: ' Close one ', seats: [{ player: 'jon', deck: 'Elves', cards: [elfLord], won: true }, { player: 'Kai', deck: 'Rats', outBy: 1 }, { guest: 'Kai’s brother', outBy: 3 }] };
  await report(jon, g1, table); await report(jon, g1, table);
  const [seen3, ...rest3] = (await page(kai)).games; assert.equal(rest3.length, 0, 'sent twice is one game');
  assert.deepEqual(seen3, { id: g1, played: '2026-12-20', format: 'commander', minutes: 75, turns: 9, ending: 'combat', note: 'Close one', by: 'Jon', mine: false, seats: [{ seat: 1, player: 'Jon', deck: 'Elves', cards: [elfLord], won: true }, { seat: 2, player: 'Kai', deck: 'Rats', cards: [], won: false, outBy: 1 }, { seat: 3, guest: 'Kai’s brother', cards: [], won: false }] });
  for (const [change, why] of [[{ seats: table.seats.slice(0, 1) }, /two to eight/], [{ seats: [{ player: 'Jon' }, { player: 'JON' }] }, /twice/], [{ seats: [{ player: 'Lea' }, { player: 'Jon' }] }, /isn't in this playgroup/], [{ seats: [{ guest: ' ' }, { player: 'Jon' }] }, /guest a name/], [{ seats: [{ player: 'Jon', won: true }, { player: 'Kai', won: true }] }, /have lost/], [{ played: '1990-01-01' }, /date/], [{ played: '2999-01-01' }, /date/], [{ ending: 'magic' }, /check/], [{ minutes: 0 }, /check/], [{ note: 'x'.repeat(501) }, /check/]]) await assert.rejects(report(jon, id(), { ...table, ...change }), why);
  assert.equal((await page(ivy)).games.length, 1, 'a report that’s turned down leaves nothing behind');
  await assert.rejects(report(kai, g1, table), /Only whoever reported/); await no(kai, `drop_game('${g1}')`, /Only whoever reported/); await report(ivy, g1, { ...table, seats: [table.seats[0], { player: 'Kai', won: false }], ending: null }); assert.deepEqual([(await page(kai)).games[0].seats.length, (await page(kai)).games[0].ending, (await page(kai)).games[0].by], [2, undefined, 'Jon']);
  // People who aren't in it, signed out or going around the functions.
  assert.equal(await page(lea), null); await no(lea, `invite_to_group('${grp}', '{Ivy}')`, /not in this/); await no(lea, `delete_group('${grp}')`, /owner/); await no(lea, `drop_game('${g1}')`, /Only whoever/); await no(jon, `remove_member('${grp}', 'Kai')`, /owner/); await no(jon, `rename_group('${grp}', 'Mine')`, /owner/); await no(jon, `hand_over_group('${grp}', 'Jon')`, /owner/);
  for (const f of ["make_group('x')", 'my_groups()', `open_group('${grp}')`, `join_group('${code2}')`, `report_game('${grp}', '${id()}', '{}')`, `drop_game('${g1}')`, `leave_group('${grp}')`, `delete_group('${grp}')`]) await denied(m.as(null, `select public.${f}`), `signed out: ${f}`);
  for (const t of ['playgroups', 'playgroup_members', 'playgroup_games', 'playgroup_seats']) for (const u of [ivy, null]) await denied(m.as(u, `select * from public.${t}`), `reading ${t}`); await denied(m.as(lea, `insert into public.playgroup_members (group_id, user_id, joined) values ('${grp}', '${lea}', now())`), 'letting yourself in');
  for (const f of [`in_group('${grp}', '${ivy}')`, `group_owner('${grp}')`, 'new_code()']) await denied(m.as(ivy, `select public.${f}`), `inner function ${f}`);
  assert.ok(!JSON.stringify([await page(kai), await mineOf(kai)]).match(new RegExp(`${ivy}|${jon}|${kai}|@group`)), 'no ids or emails');
  // Names follow people, leaving keeps the games, and the group outlives its owner's account.
  await call(kai, "public.claim_username('Kai_2')"); assert.equal((await page(ivy)).games[0].seats[1].player, 'Kai_2'); await call(kai, `public.leave_group('${grp}')`); assert.equal(await page(kai), null); assert.equal((await page(ivy)).games[0].seats[1].player, 'Kai_2');
  await report(jon, g1, { ...table, seats: [table.seats[0], { player: 'Kai_2' }] }); await assert.rejects(report(jon, id(), { ...table, seats: [{ player: 'Jon' }, { player: 'Kai_2' }] }), /isn't in/); await m.as(kai, 'select public.delete_account()'); assert.deepEqual((await page(jon)).games[0].seats[1], { seat: 2, cards: [], won: false }, 'a deleted account leaves an empty seat');
  await m.as(ivy, 'select public.delete_account()'); assert.deepEqual([(await page(jon)).owner, (await page(jon)).mine, (await page(jon)).games.length], ['Jon', true, 1]); await m.as(jon, 'select public.delete_account()'); assert.equal(await m.psql('select (select count(*) from public.playgroups) + (select count(*) from public.playgroup_seats)'), '0');

  // Work in progress follows its owner from one device to another, and nobody else sees it.
  const [mia, ned, ph, pc] = [id(), id(), id(), id()]; await m.psql(`insert into auth.users values ('${mia}','m@extras'),('${ned}','n@extras')`);
  const ex = async (who, dev, items, after = 0) => call(who, `public.sync_extras('${dev}', '${JSON.stringify(items)}'::jsonb, ${after})`), scan = (i, qty, rev = 0, more) => ({ kind: 'scan', id: i, data: { print: 'p', qty }, rev, ...more });
  let x1 = await ex(mia, ph, [scan('a', 1), scan('b', 2), { kind: 'pref', id: 'build-basics', data: true, rev: 0 }]); assert.deepEqual(x1.echo.map((r) => [r.id, r.gone, r.here]), [['a', false, true], ['b', false, true], ['build-basics', false, true]]);
  let x2 = await ex(mia, pc, []); assert.deepEqual([x2.rows.map((r) => r.id), x2.more], [['a', 'b', 'build-basics'], false]); assert.deepEqual((await ex(ned, pc, [])).rows, [], 'other people’s aren’t sent');
  const revOf = (x, i) => [...x.rows, ...x.echo].find((r) => r.id === i).rev;
  // Added on the computer. The phone, still holding an older look, can't bring it back, and is told how it went.
  const done1 = await ex(mia, pc, [{ kind: 'scan', id: 'a', gone: true, how: 'added', rev: revOf(x2, 'a') }], x2.after); assert.ok(done1.echo[0].gone);
  const late1 = await ex(mia, ph, [scan('a', 5, revOf(x1, 'a'))], x1.after); assert.deepEqual([late1.echo[0].gone, late1.echo[0].how, late1.echo[0].here], [true, 'added', false]);
  const back1 = await ex(mia, ph, [scan('a', 1, late1.echo[0].rev)], late1.after); assert.equal(back1.echo[0].gone, false, 'undoing it, knowing it was gone, does');
  // The last change wins, but a device that just arrived takes what's there.
  assert.equal((await ex(mia, pc, [{ kind: 'pref', id: 'build-basics', data: false, rev: 0 }])).echo[0].data, true); assert.equal((await ex(mia, pc, [{ kind: 'pref', id: 'build-basics', data: false, rev: 1 }])).echo[0].data, false);
  const same1 = await ex(mia, ph, [scan('b', 2, revOf(x1, 'b'))]); assert.equal(same1.echo[0].rev, revOf(x1, 'b'), 'sending the same again changes nothing'); assert.ok((await ex(mia, id(), [])).rows.every((r) => !r.gone));
  const many = Array.from({ length: 500 }, (_, i) => scan(`m${i}`, 1)); await ex(mia, ph, many); await ex(mia, ph, many.map((s) => ({ ...s, id: `n${s.id}` }))); { let at = 0, n = 0, r; do { r = await ex(mia, pc, [], at); n += r.rows.length; at = r.after; } while (r.more); assert.equal(n, 1003); }
  await assert.rejects(ex(mia, ph, [{ kind: 'secret', id: 'x', data: 1, rev: 0 }]), /check/); await denied(m.as(null, `select public.sync_extras('${ph}', '[]', 0)`), 'signed out'); for (const u of [mia, null]) await denied(m.as(u, 'select * from public.extras'), 'reading it directly');
  await m.as(mia, 'select public.delete_account()'); assert.equal(await m.psql('select count(*) from public.extras'), '0');

  // The weekly copy: taken once for each change, kept to five, and enough to bring back what was lost without touching anything newer.
  const [olga, pia] = [id(), id()], card9 = id(), deck9 = id(), kept9 = id(), take = () => m.psql('select backup.take()'), copies = async (where) => JSON.parse(await m.psql(`select coalesce(json_agg(c order by id), '[]') from (select id, what, name from backup.copies where ${where}) c`));
  await m.psql(`insert into auth.users values ('${olga}','o@copy'),('${pia}','p@copy')`); await call(olga, "public.claim_username('Olga')"); await call(pia, "public.claim_username('Pia')"); await call(olga, "public.ask_friend('Pia')"); await call(pia, "public.accept_friend('Olga')");
  await push(olga, entry(card9, { qty: 3 }), entry(kept9, { qty: 1 }), { id: deck9, kind: 'deck', data: { id: deck9, name: 'Lost deck' } }); const g9 = await call(olga, "public.make_group('Sundays')"); await call(olga, `public.invite_to_group('${g9}', '{Pia}')`); await call(pia, `public.answer_group('${g9}', true)`);
  const game9 = id(), body9 = JSON.stringify({ played: '2026-12-20', seats: [{ player: 'Olga', won: true, deck: 'Elves' }, { player: 'Pia' }, { guest: 'Guest' }] }); await call(olga, `public.report_game('${g9}', '${game9}', '${body9}'::jsonb)`);
  assert.ok(Number(await take()) >= 3); assert.equal(await take(), '0', 'nothing changed, so nothing is copied'); const [mine9] = await copies(`user_id = '${olga}'`), [grp9] = await copies(`group_id = '${g9}'`); assert.deepEqual([mine9.name, grp9.name], ['Olga', 'Sundays']);
  // A deck and a card are deleted by mistake, another card changes, and the group goes.
  const at9 = async (i) => (await rows(olga)).find((r) => r.id === i); await push(olga, { id: deck9, kind: 'deck', data: null, rev: (await at9(deck9)).rev }, { id: card9, kind: 'entry', data: null, rev: (await at9(card9)).rev }, { ...entry(kept9, { qty: 9 }), rev: (await at9(kept9)).rev }); await call(olga, `public.delete_group('${g9}')`); const top9 = Math.max(...(await rows(olga)).map((r) => Number(r.rev)));
  assert.equal(await m.psql(`select backup.bring_back(${mine9.id})`), 'Brought back 2 things.'); const now9 = await rows(olga); assert.deepEqual([(await at9(deck9)).data.name, (await at9(card9)).data.qty, (await at9(kept9)).data.qty], ['Lost deck', 3, 9]); assert.ok(now9.filter((r) => Number(r.rev) > top9).length === 2, 'devices are told');
  assert.equal(await m.psql(`select backup.bring_back(${grp9.id})`), 'Brought back 1 games and the playgroup itself.'); const again9 = await call(pia, `public.open_group('${g9}')`); assert.deepEqual([again9.owner, again9.members, again9.games[0].seats.length, again9.games[0].seats[0].deck], ['Olga', ['Olga', 'Pia'], 3, 'Elves']);
  assert.equal(await m.psql(`select backup.bring_back(${grp9.id})`), 'Brought back 0 games.', 'twice does nothing more'); await call(pia, `public.leave_group('${g9}')`); await m.psql(`select backup.bring_back(${grp9.id})`); assert.deepEqual((await call(olga, `public.open_group('${g9}')`)).members, ['Olga'], 'someone who left stays gone');
  for (let k = 0; k < 7; k++) { await push(olga, { ...entry(kept9, { qty: 20 + k }), rev: (await at9(kept9)).rev }); await take(); } assert.equal((await copies(`user_id = '${olga}'`)).length, 5);
  for (const u of [olga, null]) for (const q of ['select * from backup.copies', 'select backup.take()', 'select backup.bring_back(1)', `select backup.person('${olga}')`]) await denied(m.as(u, q), q);
  await call(olga, `public.delete_group('${g9}')`); await m.as(olga, 'select public.delete_account()'); assert.equal((await copies(`user_id = '${olga}'`)).length, 0, 'an account takes its copies with it'); assert.ok((await copies(`group_id = '${g9}'`)).length); await m.psql(`update backup.copies set still = now() - interval '36 days' where group_id = '${g9}'`); await take(); assert.equal((await copies(`group_id = '${g9}'`)).length, 0, 'a deleted group’s copies go in the end');
  console.log('Cloud database checks passed');
} finally { await m.close(); }
