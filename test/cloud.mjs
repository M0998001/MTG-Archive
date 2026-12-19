// Checks supabase/schema.sql against a real Postgres. Run: node test/cloud.mjs (needs psql and PG* variables)
import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
import { startMock } from './supabase-mock.mjs';

const m = await startMock(54399);
const a = id(), b = id();
await m.psql(`insert into auth.users values ('${a}','a@x'),('${b}','b@x')`);
const put = (who, rid, kind, data, mod, del = false) => m.as(who, `insert into public.records (id,kind,data,modified,deleted) values ('${rid}','${kind}',${data ? `'${JSON.stringify(data)}'` : 'null'},${mod},${del}) on conflict (user_id,id) do update set data=excluded.data, modified=excluded.modified, deleted=excluded.deleted`);
const rows = async (who) => JSON.parse(await m.as(who, `select coalesce(json_agg(r order by rev),'[]') from public.records r`));
const denied = async (p, why) => assert.rejects(p, /denied|violates row-level/, why);
const binder = id(), other = id(), e1 = id(), e2 = id(), deck = id();

await put(a, binder, 'binder', { id: binder, name: 'Trades' }, 100);
await put(a, other, 'binder', { id: other, name: 'Secret' }, 100);
await put(a, e1, 'entry', { id: e1, binder, qty: 1, note: 'private note' }, 100);
await put(a, e2, 'entry', { id: e2, binder: other, qty: 9 }, 100);
await put(a, deck, 'deck', { id: deck, name: 'Elves', notes: 'private plan' }, 100);

assert.equal((await rows(a)).length, 5);
assert.equal((await rows(b)).length, 0, 'other users see nothing');
await put(b, e1, 'entry', { id: e1, qty: 77 }, 999);
assert.equal((await rows(a)).find((r) => r.id === e1).data.qty, 1, 'the same id in another account is a separate record');
await denied(m.as(b, `insert into public.records (user_id,id,kind,data,modified) values ('${a}','${id()}','entry','{}',5)`), 'writing into another account');
assert.equal(await m.as(b, `with u as (update public.records set deleted=true where user_id='${a}' returning 1) select count(*) from u`), '0');
await denied(m.as(null, 'select * from public.records'), 'signed-out reading');
await denied(m.as(null, 'select * from public.shares'), 'signed-out listing of share links');
await denied(m.as(null, 'select public.delete_account()'), 'signed-out account deletion');

const rev = (await rows(a)).at(-1).rev;
await put(a, e1, 'entry', { id: e1, binder, qty: 5 }, 50);
assert.equal((await rows(a)).find((r) => r.id === e1).data.qty, 1, 'an older edit does not overwrite a newer one');
await put(a, e1, 'entry', { id: e1, binder, qty: 6, note: 'private note' }, 200);
const now = (await rows(a)).find((r) => r.id === e1);
assert.equal(now.data.qty, 6); assert.ok(now.rev > rev, 'accepted edits move to the end of the line');
await put(a, id(), 'deck', { name: 'clock' }, Date.now() + 9e9);
assert.ok((await rows(a)).at(-1).modified <= Date.now() + 1000, 'a device with a fast clock cannot lock others out');

const share = (who, kind, target) => { const t = id().replaceAll('-', ''); return m.as(who, `insert into public.shares (token,kind,target,owner_name) values ('${t}','${kind}',${target ? `'${target}'` : 'null'},'Al')`).then(() => t); };
const open = async (t) => JSON.parse((await m.as(null, `select public.get_share('${t}')`)) || 'null');
const sb = await share(a, 'binder', binder), sc = await share(a, 'collection'), sd = await share(a, 'deck', deck);
let got = await open(sb);
assert.deepEqual([got.entries.length, got.binders.length, got.owner], [1, 1, 'Al'], 'a binder link shows only that binder');
assert.ok(!JSON.stringify(got).includes('private') && !JSON.stringify(got).includes('Secret') && !JSON.stringify(got).includes(a), 'no notes, other binders or account ids');
assert.equal((await open(sc)).entries.length, 2);
got = await open(sd); assert.equal(got.deck.name, 'Elves'); assert.ok(!('notes' in got.deck));
assert.equal((await open(await share(b, 'deck', deck))).deck, null, "a link can't point at someone else's deck");
await m.as(b, `delete from public.shares where token='${sb}'`);
assert.ok(await open(sb), 'others cannot turn off a link');
await m.as(a, `delete from public.shares where token='${sb}'`);
assert.equal(await open(sb), null, 'a link stops working when turned off');
await put(a, deck, 'deck', null, Date.now(), true);
assert.equal((await open(sd)).deck, null, 'a deleted deck is no longer shared');
await m.as(a, 'select public.delete_account()');
assert.equal(await m.psql(`select count(*) from public.records where user_id='${a}'`), '0');
assert.equal(await open(sc), null);
assert.equal((await rows(b)).length, 1, 'deleting one account leaves others alone');
m.close();
console.log('Cloud database checks passed');
