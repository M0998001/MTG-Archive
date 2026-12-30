// A stand-in for Supabase, for tests: the same web addresses, backed by a real Postgres running supabase/schema.sql.
// It connects with the usual PG* environment variables, but only to a server on this computer, and only to create
// a database of its own with a random name. That database is dropped at the end. Nothing else on the server is touched.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const TEST_DB = `mtg_archive_test_${randomBytes(6).toString('hex')}`;
const host = process.env.PGHOST ?? '';
if (process.env.PGSERVICE || process.env.PGHOSTADDR || process.env.DATABASE_URL || !(host === '' || host === 'localhost' || host === '127.0.0.1' || host.startsWith('/'))) {
  throw new Error(`These tests only run against a Postgres on this computer, not "${host || 'a service or URL from the environment'}".`);
}
function run(db, sql) {
  return new Promise((resolve, reject) => {
    const p = spawn('psql', ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-d', db], { stdio: 'pipe' });
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
    p.on('close', (c) => (c ? reject(new Error(err.trim())) : resolve(out.trim())));
    p.stdin.end(sql);
  });
}
const psql = (sql) => run(TEST_DB, sql);
const lit = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replaceAll("'", "''")}'`);

export async function startMock(port) {
  await run('postgres', `create database ${TEST_DB}`);
  await psql(`
    create schema auth;
    do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
    do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
    grant usage on schema public, auth to anon, authenticated;
    create table auth.users (id uuid primary key, email text unique);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.sub', true), '')::uuid $$;`);
  const schema = await readFile(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
  await psql(schema);
  await psql(schema); // running it twice must be harmless

  const users = new Map();      // email -> { id, password }
  const access = new Map();     // token -> { id, until }
  const refresh = new Map();    // token -> id
  const ctl = { tokenLife: 3600, refreshes: 0, down: false, requests: [], loseAnswers: 0, beforeAnswer: null };
  const session = (u) => {
    const a = randomUUID(), r = randomUUID();
    access.set(a, { id: u.id, until: Date.now() + ctl.tokenLife * 1000 }); refresh.set(r, u);
    return { access_token: a, refresh_token: r, expires_in: ctl.tokenLife, user: { id: u.id, email: u.email } };
  };
  const as = (sub, sql) => psql(`begin; set local request.sub = ${lit(sub ?? '')}; set local role ${sub ? 'authenticated' : 'anon'}; ${sql}; commit;`);

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*, authorization, apikey, content-type, prefer', 'Access-Control-Allow-Methods': '*' };
    const send = (s, b) => res.writeHead(s, { ...cors, 'Content-Type': 'application/json' }).end(b === undefined ? '' : typeof b === 'string' ? b : JSON.stringify(b));
    if (req.method === 'OPTIONS') return send(204);
    if (ctl.down) return send(503, { message: 'down' });
    let raw = ''; for await (const c of req) raw += c;
    const body = raw ? JSON.parse(raw) : undefined;
    const at = `${req.method} ${url.pathname}`;
    ctl.requests.push(at);
    if (req.headers.apikey !== 'sb_publishable_test') return send(401, { message: 'Invalid API key' });
    const bearer = req.headers.authorization?.replace('Bearer ', '');
    let sub;
    if (bearer) { const a = access.get(bearer); if (!a || a.until < Date.now()) return send(401, { code: 'PGRST303', message: 'JWT expired' }); sub = a.id; }
    try {
      if (at === 'POST /auth/v1/signup') {
        if (users.has(body.email)) return send(422, { error_code: 'user_already_exists', msg: 'User already registered' });
        const u = { id: randomUUID(), email: body.email, password: body.password };
        users.set(u.email, u); await psql(`insert into auth.users values (${lit(u.id)}, ${lit(u.email)})`);
        return send(200, session(u));
      }
      if (at === 'POST /auth/v1/token' && url.searchParams.get('grant_type') === 'password') {
        const u = users.get(body.email);
        return u?.password === body.password ? send(200, session(u)) : send(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
      }
      if (at === 'POST /auth/v1/token') {
        const u = refresh.get(body.refresh_token); refresh.delete(body.refresh_token); ctl.refreshes++;
        return u ? send(200, session(u)) : send(400, { error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' });
      }
      if (at === 'POST /auth/v1/logout') return send(204);
      if (at === 'GET /auth/v1/user') return send(200, { id: sub, email: [...users.values()].find((u) => u.id === sub)?.email });
      if (at === 'PUT /auth/v1/user') { [...users.values()].find((u) => u.id === sub).password = body.password; return send(200, {}); }
      if (at === 'GET /rest/v1/records') {
        const rev = Number(url.searchParams.get('rev').replace('gt.', ''));
        const rows = await as(sub, `select coalesce(json_agg(t), '[]') from (select id, kind, data, modified, deleted, rev, seen from public.records where rev > ${rev} order by rev limit ${Math.min(700, Number(url.searchParams.get('limit')))}) t`);
        if (ctl.beforeAnswer) await ctl.beforeAnswer();
        return send(200, rows);
      }
      if (at === 'POST /rest/v1/rpc/push_records') {
        const answer = await as(sub, `select public.push_records(${lit(body.device)}::uuid, ${lit(JSON.stringify(body.items))}::jsonb)`);
        if (ctl.loseAnswers > 0) { ctl.loseAnswers--; return req.socket.destroy(); }
        return send(200, answer);
      }
      if (at === 'GET /rest/v1/shares') return send(200, await as(sub, `select coalesce(json_agg(t), '[]') from (select token, kind, target, owner_name, created_at from public.shares) t`));
      if (at === 'POST /rest/v1/shares') return send(201, `[${await as(sub, `insert into public.shares (token, kind, target, owner_name) values (${lit(body.token)}, ${lit(body.kind)}, ${lit(body.target)}, ${lit(body.owner_name)}) returning row_to_json(shares)`)}]`);
      if (at === 'DELETE /rest/v1/shares') { await as(sub, `delete from public.shares where token = ${lit(url.searchParams.get('token').replace('eq.', ''))}`); return send(204); }
      if (at === 'POST /rest/v1/rpc/get_share') return send(200, (await as(sub, `select coalesce(public.get_share(${lit(body.share_token)}, ${lit(body.after)}), 'null'::jsonb)`)) || 'null');
      const people = /^POST \/rest\/v1\/rpc\/(username_free|claim_username|my_people|ask_friend|accept_friend|drop_friend|block_person|share_with|my_grants|shared_with_me|trade_matches|open_shared|make_group|rename_group|my_groups|open_group|invite_to_group|answer_group|peek_group|join_group|renew_code|leave_group|remove_member|hand_over_group|delete_group|report_game|drop_game|sync_extras|plan_night|answer_night|drop_night|group_nights|my_nights|offer_trade|answer_trade|withdraw_trade|my_trades|notice_settings|save_device|drop_device|mute_notices|test_notice)$/.exec(at)?.[1];
      if (people) {
        const arg = (v) => (Array.isArray(v) && !/sync_extras|_trade$/.test(at) ? `array[${v.map(lit).join()}]::text[]` : v && typeof v === 'object' ? `${lit(JSON.stringify(v))}::jsonb` : lit(v)), args = Object.entries(body ?? {}).map(([k, v]) => `${k} => ${arg(v)}`).join(', ');
        const nothing = ['drop_friend', 'block_person', 'share_with', 'rename_group', 'leave_group', 'remove_member', 'hand_over_group', 'delete_group', 'report_game', 'drop_game', 'plan_night', 'drop_night', 'offer_trade', 'save_device', 'drop_device', 'mute_notices', 'test_notice'].includes(people);
        const answer = await as(sub, nothing ? `select public.${people}(${args})` : `select coalesce(to_jsonb(public.${people}(${args})), 'null'::jsonb)`);
        return nothing ? send(204) : send(200, answer);
      }
      if (at === 'POST /rest/v1/rpc/delete_account') { await as(sub, 'select public.delete_account()'); return send(204); }
      return send(404, { message: `No mock for ${at}` });
    } catch (e) { return send(400, { message: e.message }); }
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return { ctl, psql, as, users, session: (email) => session(users.get(email)), close: async () => { server.close(); server.closeAllConnections(); await run('postgres', `drop database if exists ${TEST_DB} with (force)`); } };
}
