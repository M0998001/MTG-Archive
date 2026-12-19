// Checks supabase/schema.sql against a real Postgres. Run: node test/cloud.mjs (needs psql and a local Postgres)
import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
import { startMock } from './supabase-mock.mjs';

const m = await startMock(54399);
try {
  const a = id(), b = id();
  await m.psql(`insert into auth.users values ('${a}','a@x'),('${b}','b@x')`);
  const push = async (who, ...items) => JSON.parse(await m.as(who, `select public.push_records('${JSON.stringify(items.map((i) => ({ deleted: i.data === null, modified: 100, rev: 0, change: id(), ...i })))}'::jsonb)`));
  const rows = async (who) => JSON.parse(await m.as(who, `select coalesce(json_agg(r order by rev),'[]') from public.records r`));
  const denied = async (p, why) => assert.rejects(p, /denied|violates row-level|Not signed in/, why);
  const binder = id(), other = id(), e1 = id(), e2 = id(), deck = id();
  const entry = (i, more) => ({ id: i, kind: 'entry', data: { id: i, kind: 'entry', qty: 1, ...more } });

  const first = await push(a, { id: binder, kind: 'binder', data: { id: binder, name: 'Trades' } }, { id: other, kind: 'binder', data: { id: other, name: 'Secret' } },
    entry(e1, { binder, note: 'private note', hidden: 'private field' }), entry(e2, { binder: other, qty: 9 }), { id: deck, kind: 'deck', data: { id: deck, name: 'Elves', notes: 'private plan', cards: [] } });
  assert.ok(first.every((r) => r.ok));
  assert.equal((await rows(b)).length, 0, 'other users see nothing');
  await push(b, entry(e1, { qty: 77 }));
  assert.equal((await rows(a)).find((r) => r.id === e1).data.qty, 1, 'the same id in another account is a separate record');
  for (const [who, sql, why] of [
    [b, `insert into public.records (user_id,id,kind,data) values ('${a}','${id()}','entry','{}')`, 'writing into another account'],
    [a, `insert into public.records (id,kind,data) values ('${id()}','entry','{}')`, 'writing around push_records'],
    [a, 'update public.records set rev = 0', 'editing records directly'],
    [null, 'select * from public.records', 'signed-out reading'], [null, 'select * from public.shares', 'signed-out listing of links'],
    [null, `select public.push_records('[]')`, 'signed-out writing'], [null, 'select public.delete_account()', 'signed-out account deletion'],
  ]) await denied(m.as(who, sql), why);

  // Conflicts: a change made to an old version comes back with the current one.
  const rev = first[2].rev, change = id();
  const [ok] = await push(a, { ...entry(e1, { binder, qty: 2 }), rev, change });
  assert.ok(ok.ok && ok.rev > rev);
  const [late] = await push(a, { ...entry(e1, { binder, qty: 5 }), rev });
  assert.deepEqual([late.ok, late.data.qty, late.rev, late.changes.includes(change)], [false, 2, ok.rev, true]);
  const [again] = await push(a, { ...entry(e1, { binder, qty: 2 }), rev, change });
  assert.deepEqual([again.ok, again.rev], [true, ok.rev], 'sending the same change twice does nothing the second time');
  await push(a, { ...entry(e1, { binder, qty: 6, note: 'private note' }), rev: ok.rev });

  const share = async (who, kind, target) => { const t = id().replaceAll('-', ''); await m.as(who, `insert into public.shares (token,kind,target,owner_name) values ('${t}','${kind}',${target ? `'${target}'` : 'null'},'Al')`); return t; };
  const open = async (t, after) => JSON.parse((await m.as(null, `select public.get_share('${t}'${after ? `,'${after}'` : ''})`)) || 'null');
  const sb = await share(a, 'binder', binder), sc = await share(a, 'collection'), sd = await share(a, 'deck', deck);
  let got = await open(sb);
  assert.deepEqual([got.entries.length, got.entries[0].qty, got.binders.length, got.owner, !!got.updated], [1, 6, 1, 'Al', true], 'a binder link shows only that binder');
  assert.ok(!/private|Secret/.test(JSON.stringify(got)) && !JSON.stringify(got).includes(a), 'no notes, unknown fields, other binders or account ids');
  assert.equal((await open(sc)).entries.length, 2);
  got = await open(sd); assert.equal(got.deck.name, 'Elves'); assert.ok(!('notes' in got.deck));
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
