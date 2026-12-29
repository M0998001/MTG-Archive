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
  console.log('Cloud database checks passed');
} finally { await m.close(); }
