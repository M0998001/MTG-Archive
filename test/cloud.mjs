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
  console.log('Cloud database checks passed');
} finally { await m.close(); }
