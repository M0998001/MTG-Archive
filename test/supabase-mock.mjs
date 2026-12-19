// A stand-in for Supabase, for tests: the same web addresses, backed by a real Postgres running supabase/schema.sql.
// Uses the usual PG* environment variables to connect. The database it is given is wiped.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

function psql(sql) {
  return new Promise((resolve, reject) => {
    const p = spawn('psql', ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1'], { stdio: 'pipe' });
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
    p.on('close', (c) => (c ? reject(new Error(err.trim())) : resolve(out.trim())));
    p.stdin.end(sql);
  });
}
const lit = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replaceAll("'", "''")}'`);

export async function startMock(port) {
  await psql(`
    drop schema if exists public cascade; create schema public; drop schema if exists auth cascade; create schema auth;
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
  const ctl = { tokenLife: 3600, refreshes: 0, down: false, requests: [] };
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
      if (at === 'GET /rest/v1/records') {
        const rev = Number(url.searchParams.get('rev').replace('gt.', ''));
        return send(200, await as(sub, `select coalesce(json_agg(t), '[]') from (select id, kind, data, modified, deleted, rev from public.records where rev > ${rev} order by rev limit ${Number(url.searchParams.get('limit'))}) t`));
      }
      if (at === 'POST /rest/v1/records') {
        await as(sub, `insert into public.records (id, kind, data, modified, deleted) select id, kind, data, modified, deleted from json_populate_recordset(null::public.records, ${lit(raw)}) on conflict (user_id, id) do update set kind = excluded.kind, data = excluded.data, modified = excluded.modified, deleted = excluded.deleted`);
        return send(201);
      }
      if (at === 'GET /rest/v1/shares') return send(200, await as(sub, `select coalesce(json_agg(t), '[]') from (select token, kind, target, owner_name, created_at from public.shares) t`));
      if (at === 'POST /rest/v1/shares') return send(201, `[${await as(sub, `insert into public.shares (token, kind, target, owner_name) values (${lit(body.token)}, ${lit(body.kind)}, ${lit(body.target)}, ${lit(body.owner_name)}) returning row_to_json(shares)`)}]`);
      if (at === 'DELETE /rest/v1/shares') { await as(sub, `delete from public.shares where token = ${lit(url.searchParams.get('token').replace('eq.', ''))}`); return send(204); }
      if (at === 'POST /rest/v1/rpc/get_share') return send(200, (await as(sub, `select coalesce(public.get_share(${lit(body.share_token)}), 'null'::jsonb)`)) || 'null');
      if (at === 'POST /rest/v1/rpc/delete_account') { await as(sub, 'select public.delete_account()'); return send(204); }
      return send(404, { message: `No mock for ${at}` });
    } catch (e) { return send(400, { message: e.message }); }
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return { ctl, psql, as, users, close: () => server.close() };
}
