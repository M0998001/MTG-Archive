-- MTG Archive cloud setup.
-- Paste this whole file into Supabase > SQL Editor and press Run. It is safe to run again after an update.

-- 1. Everything a user logs: collection entries, binders and decks -----------------------------------------

create table if not exists public.records (
  user_id  uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  id       uuid   not null,
  kind     text   not null check (kind in ('entry', 'binder', 'deck', 'goal', 'search', 'tag')),
  data     jsonb,
  deleted  boolean not null default false,
  modified bigint not null default 0,  -- when the user made the change, in milliseconds, from their device
  rev      bigint not null default 0,  -- order in which the server accepted it
  primary key (user_id, id),
  constraint records_size check (data is null or octet_length(data::text) < 400000)
);
alter table public.records drop column if exists changes;
alter table public.records add column if not exists seen     jsonb not null default '{}';   -- for each device, the number of its last change that this version includes
alter table public.records add column if not exists received timestamptz not null default now();
create index if not exists records_rev  on public.records (user_id, rev);
-- Tables made by an earlier version of this file didn't know about goals, saved searches or tags.
alter table public.records drop constraint if exists records_kind_check;
alter table public.records add constraint records_kind_check check (kind in ('entry', 'binder', 'deck', 'goal', 'search', 'tag'));
create index if not exists records_kind on public.records (user_id, kind, id) where not deleted;
create sequence if not exists public.records_rev_seq;
drop trigger  if exists stamp_record on public.records;
drop function if exists public.stamp_record();

alter table public.records enable row level security;
drop policy if exists "Own records" on public.records;
create policy "Own records" on public.records for select to authenticated using ((select auth.uid()) = user_id);

-- The only way to write. A change is accepted only if it was made to the version the server has now.
-- Otherwise the server's version is sent back, and the device combines the two and tries again.
-- That way two phones that each add a copy end up with both copies.
-- Each device numbers its changes. The server keeps the last number per device for good, so if an answer gets lost,
-- the device can tell whether its change arrived, no matter how much has happened since.
drop function if exists public.push_records(jsonb);
create or replace function public.push_records(device uuid, items jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  it jsonb;
  cur public.records;
  seq bigint;
  new_data jsonb;
  new_rev bigint;
  answer jsonb := '[]'::jsonb;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if jsonb_array_length(items) > 1000 then raise exception 'Too many changes at once'; end if;
  -- One writer per user at a time, so version numbers become visible in order.
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  for it in select value from jsonb_array_elements(items) loop
    seq := (it ->> 'seq')::bigint;
    new_data := nullif(it -> 'data', 'null'::jsonb);
    select * into cur from public.records where user_id = uid and id = (it ->> 'id')::uuid;
    if found and coalesce((cur.seen ->> device::text)::bigint, 0) >= seq and cur.data is not distinct from new_data then
      -- Sent twice because the first answer got lost. Already done.
      answer := answer || jsonb_build_object('id', cur.id, 'ok', true, 'rev', cur.rev);
    elsif found and (cur.rev <> (it ->> 'rev')::bigint or coalesce((cur.seen ->> device::text)::bigint, 0) >= seq) then
      answer := answer || jsonb_build_object('id', cur.id, 'ok', false, 'kind', cur.kind, 'data', cur.data,
        'deleted', cur.deleted, 'modified', cur.modified, 'rev', cur.rev, 'seen', cur.seen);
    else
      new_rev := nextval('public.records_rev_seq');
      insert into public.records (user_id, id, kind, data, deleted, modified, rev, seen, received)
      values (uid, (it ->> 'id')::uuid, it ->> 'kind', new_data, (it ->> 'deleted')::boolean,
              (it ->> 'modified')::bigint, new_rev, jsonb_build_object(device::text, seq), clock_timestamp())
      on conflict (user_id, id) do update set
        kind = excluded.kind, data = excluded.data, deleted = excluded.deleted, modified = excluded.modified, rev = excluded.rev,
        received = excluded.received, seen = records.seen || excluded.seen;
      answer := answer || jsonb_build_object('id', it ->> 'id', 'ok', true, 'rev', new_rev);
    end if;
  end loop;
  return answer;
end $$;

-- 2. Share links --------------------------------------------------------------------------------------------

create table if not exists public.shares (
  token      text primary key check (length(token) between 16 and 64),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('collection', 'binder', 'deck')),
  target     uuid,
  owner_name text not null default '' check (length(owner_name) <= 40),
  created_at timestamptz not null default now(),
  check ((kind = 'collection') = (target is null))
);
create index if not exists shares_user on public.shares (user_id);

alter table public.shares enable row level security;
drop policy if exists "Own shares" on public.shares;
create policy "Own shares" on public.shares for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Anyone holding the link can read what it points to, and nothing else.
-- Only the fields named here are ever sent, so notes and anything added later stay private.
-- Large collections come in pages: pass the last id received to get the next one.
drop function if exists public.get_share(text);
create or replace function public.get_share(share_token text, after uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.shares;
  result jsonb;
  page jsonb;
  last uuid;
  n int;
  page_size constant int := 2000;
begin
  select * into s from public.shares where token = share_token;
  if not found then return null; end if;

  result := jsonb_build_object('kind', s.kind, 'owner', s.owner_name, 'updated',
    (select max(r.received) from public.records r where r.user_id = s.user_id
      and (s.kind = 'collection' and r.kind in ('entry', 'binder') or r.id = s.target or s.kind = 'binder' and r.kind = 'entry' and r.data ->> 'binder' = s.target::text)));

  if s.kind = 'deck' then
    return result || jsonb_build_object('deck', (
      select jsonb_build_object('id', r.id, 'kind', 'deck', 'name', r.data -> 'name', 'format', r.data -> 'format', 'cards', coalesce((
        -- Only what's needed to show the list, whatever else a line may carry.
        select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('oid', c.line -> 'oid', 'name', c.line -> 'name', 'print', c.line -> 'print', 'qty', c.line -> 'qty', 'board', c.line -> 'board')) order by c.n)
        from jsonb_array_elements(r.data -> 'cards') with ordinality as c (line, n)), '[]'::jsonb), 'added', r.data -> 'added', 'edited', r.data -> 'edited')
      from public.records r where r.user_id = s.user_id and r.id = s.target and r.kind = 'deck' and not r.deleted));
  end if;

  if after is null then
    result := result || jsonb_build_object('binders', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'kind', 'binder', 'name', r.data -> 'name', 'color', r.data -> 'color', 'order', r.data -> 'order', 'added', r.data -> 'added'))
      from public.records r where r.user_id = s.user_id and r.kind = 'binder' and not r.deleted and (s.kind = 'collection' or r.id = s.target)), '[]'::jsonb));
  end if;

  select jsonb_agg(x.e order by x.id), count(*), (array_agg(x.id order by x.id desc))[1] into page, n, last from (
    select r.id, jsonb_build_object('id', r.id, 'kind', 'entry', 'print', r.data -> 'print', 'oid', r.data -> 'oid', 'name', r.data -> 'name', 'set', r.data -> 'set', 'num', r.data -> 'num',
      'qty', r.data -> 'qty', 'finish', r.data -> 'finish', 'condition', r.data -> 'condition', 'lang', r.data -> 'lang', 'binder', r.data -> 'binder', 'added', r.data -> 'added') as e
    from public.records r
    where r.user_id = s.user_id and r.kind = 'entry' and not r.deleted and (r.data ->> 'qty')::numeric > 0 and (after is null or r.id > after)
      and (s.kind = 'collection' or r.data ->> 'binder' = s.target::text)
    order by r.id limit page_size) x;
  return result || jsonb_build_object('entries', coalesce(page, '[]'::jsonb), 'next', case when n = page_size then last end);
end $$;

-- 3. Let users delete their own account and everything in it ------------------------------------------------

create or replace function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- 4. Permissions --------------------------------------------------------------------------------------------

revoke all on public.records, public.shares from anon, authenticated;
grant select on public.records to authenticated;
grant select, insert, update, delete on public.shares to authenticated;
revoke all on sequence public.records_rev_seq from anon, authenticated;

revoke execute on function public.push_records(uuid, jsonb) from public, anon;
revoke execute on function public.get_share(text, uuid)    from public;
revoke execute on function public.delete_account()         from public, anon;
grant  execute on function public.push_records(uuid, jsonb) to authenticated;
grant  execute on function public.get_share(text, uuid)    to anon, authenticated;
grant  execute on function public.delete_account()         to authenticated;
