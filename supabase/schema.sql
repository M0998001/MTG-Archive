-- MTG Archive cloud setup.
-- Paste this whole file into Supabase > SQL Editor and press Run. It is safe to run again after an update.

-- 1. Everything a user logs: collection entries, binders and decks -----------------------------------------

create table if not exists public.records (
  user_id  uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  id       uuid   not null,
  kind     text   not null check (kind in ('entry', 'binder', 'deck', 'goal', 'search', 'tag', 'want')),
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
-- Tables made by an earlier version of this file didn't know about goals, saved searches, tags or wants.
alter table public.records drop constraint if exists records_kind_check;
alter table public.records add constraint records_kind_check check (kind in ('entry', 'binder', 'deck', 'goal', 'search', 'tag', 'want'));
create index if not exists records_kind on public.records (user_id, kind, id) where not deleted;
-- For finding a wanted card in a friend's collection.
create index if not exists records_card on public.records (user_id, (data ->> 'oid')) where kind = 'entry' and not deleted;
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

-- What somebody looking at another person's cards gets to see. Links and friends both go through here, and nobody can call it directly.
-- Only the fields named here are ever sent, so notes and anything added later stay private.
-- Large collections come in pages: pass the last id received to get the next one.
create or replace function public.shared_view(owner uuid, what text, item uuid, shown_name text, after uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
  page jsonb;
  last uuid;
  n int;
  page_size constant int := 2000;
  -- Binders their owner keeps private are left out of the collection, along with what's in them.
  hidden text[] := case when what = 'collection' then array(select r.id::text from public.records r where r.user_id = owner and r.kind = 'binder' and not r.deleted and r.data ->> 'show' = 'private') else '{}' end;
begin
  result := jsonb_build_object('kind', what, 'owner', shown_name, 'updated',
    (select max(r.received) from public.records r where r.user_id = owner
      and (what = 'collection' and r.kind in ('entry', 'binder') or r.id = item or what = 'binder' and r.kind = 'entry' and r.data ->> 'binder' = item::text)));

  if what = 'deck' then
    return result || jsonb_build_object('deck', (
      select jsonb_build_object('id', r.id, 'kind', 'deck', 'name', r.data -> 'name', 'format', r.data -> 'format', 'cards', coalesce((
        -- Only what's needed to show the list, whatever else a line may carry.
        select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('oid', c.line -> 'oid', 'name', c.line -> 'name', 'print', c.line -> 'print', 'qty', c.line -> 'qty', 'board', c.line -> 'board')) order by c.n)
        from jsonb_array_elements(r.data -> 'cards') with ordinality as c (line, n)), '[]'::jsonb), 'added', r.data -> 'added', 'edited', r.data -> 'edited')
      from public.records r where r.user_id = owner and r.id = item and r.kind = 'deck' and not r.deleted));
  end if;

  if after is null then
    result := result || jsonb_build_object('binders', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'kind', 'binder', 'name', r.data -> 'name', 'color', r.data -> 'color', 'order', r.data -> 'order', 'added', r.data -> 'added'))
      from public.records r where r.user_id = owner and r.kind = 'binder' and not r.deleted and (what = 'collection' or r.id = item) and r.id::text <> all (hidden)), '[]'::jsonb));
  end if;

  select jsonb_agg(x.e order by x.id), count(*), (array_agg(x.id order by x.id desc))[1] into page, n, last from (
    select r.id, jsonb_build_object('id', r.id, 'kind', 'entry', 'print', r.data -> 'print', 'oid', r.data -> 'oid', 'name', r.data -> 'name', 'set', r.data -> 'set', 'num', r.data -> 'num',
      'qty', r.data -> 'qty', 'finish', r.data -> 'finish', 'condition', r.data -> 'condition', 'lang', r.data -> 'lang', 'binder', r.data -> 'binder', 'added', r.data -> 'added') as e
    from public.records r
    where r.user_id = owner and r.kind = 'entry' and not r.deleted and (r.data ->> 'qty')::numeric > 0 and (after is null or r.id > after)
      and (what = 'collection' or r.data ->> 'binder' = item::text) and coalesce(r.data ->> 'binder', '') <> all (hidden)
    order by r.id limit page_size) x;
  return result || jsonb_build_object('entries', coalesce(page, '[]'::jsonb), 'next', case when n = page_size then last end);
end $$;

-- Anyone holding the link can read what it points to, and nothing else.
drop function if exists public.get_share(text);
create or replace function public.get_share(share_token text, after uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.shares;
begin
  select * into s from public.shares where token = share_token;
  if not found then return null; end if;
  return public.shared_view(s.user_id, s.kind, s.target, s.owner_name, after);
end $$;

-- 3. Usernames, friends, and what friends may see -----------------------------------------------------------
-- These tables can't be read or written directly. Everything goes through the functions below, which never send
-- anybody's email or account id to somebody else.

create table if not exists public.profiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  username   text not null check (username ~ '^[A-Za-z][A-Za-z0-9_]{2,19}$'),
  created_at timestamptz not null default now()
);
-- Unique whatever the capitals, so Jace and jace can't be two people.
create unique index if not exists profiles_name on public.profiles (lower(username));

-- One row per pair. It's a request until the other person accepts it.
create table if not exists public.friends (
  asker    uuid not null references auth.users (id) on delete cascade,
  asked    uuid not null references auth.users (id) on delete cascade,
  sent     timestamptz not null default now(),
  accepted timestamptz,
  primary key (asker, asked),
  check (asker <> asked)
);
create unique index if not exists friends_pair on public.friends (least(asker, asked), greatest(asker, asked));
create index if not exists friends_asked on public.friends (asked);

create table if not exists public.blocks (
  user_id uuid not null references auth.users (id) on delete cascade,
  blocked uuid not null references auth.users (id) on delete cascade,
  primary key (user_id, blocked)
);

-- Who may see what. No friend named means every friend, including ones made later.
create table if not exists public.grants (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind    text not null check (kind in ('collection', 'binder', 'deck')),
  target  uuid,
  friend  uuid references auth.users (id) on delete cascade,
  since   timestamptz not null default now(),
  check ((kind = 'collection') = (target is null))
);
create unique index if not exists grants_one on public.grants (user_id, kind,
  coalesce(target, '00000000-0000-0000-0000-000000000000'), coalesce(friend, '00000000-0000-0000-0000-000000000000'));
create index if not exists grants_friend on public.grants (friend);

alter table public.profiles enable row level security;
alter table public.friends  enable row level security;
alter table public.blocks   enable row level security;
alter table public.grants   enable row level security;

create or replace function public.person(name text) returns uuid
language sql stable security definer set search_path = '' as $$
  select user_id from public.profiles where lower(username) = lower(trim(leading '@' from trim(name)))
$$;
create or replace function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friends f where f.accepted is not null and (f.asker, f.asked) in ((a, b), (b, a)))
$$;
create or replace function public.reserved_name(name text) returns boolean
language sql immutable set search_path = '' as $$
  select lower(replace(name, '_', '')) in ('admin', 'administrator', 'moderator', 'mod', 'support', 'help', 'official', 'staff', 'system', 'mtgarchive', 'wizards', 'wotc', 'scryfall', 'everyone', 'nobody', 'anonymous', 'deleted')
$$;

-- For the sign-up form, which has nobody signed in yet.
create or replace function public.username_free(wanted text) returns boolean
language sql stable security definer set search_path = '' as $$
  select wanted ~ '^[A-Za-z][A-Za-z0-9_]{2,19}$' and not public.reserved_name(wanted)
    and not exists (select 1 from public.profiles p where lower(p.username) = lower(wanted) and p.user_id is distinct from auth.uid())
$$;

create or replace function public.claim_username(wanted text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if wanted is null or wanted !~ '^[A-Za-z][A-Za-z0-9_]{2,19}$' then return 'bad'; end if;
  if public.reserved_name(wanted) then return 'taken'; end if;
  begin
    insert into public.profiles (user_id, username) values (auth.uid(), wanted)
    on conflict (user_id) do update set username = excluded.username;
  exception when unique_violation then return 'taken';
  end;
  return 'ok';
end $$;

-- Your own name, your friends, and who is waiting for an answer.
create or replace function public.my_people() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not signed in'; end if;
  return jsonb_build_object(
    'username', (select username from public.profiles where user_id = uid),
    'friends',  coalesce((select jsonb_agg(p.username order by lower(p.username)) from public.friends f join public.profiles p on p.user_id = case when f.asker = uid then f.asked else f.asker end where uid in (f.asker, f.asked) and f.accepted is not null), '[]'::jsonb),
    'incoming', coalesce((select jsonb_agg(p.username order by f.sent) from public.friends f join public.profiles p on p.user_id = f.asker where f.asked = uid and f.accepted is null), '[]'::jsonb),
    'outgoing', coalesce((select jsonb_agg(p.username order by f.sent) from public.friends f join public.profiles p on p.user_id = f.asked where f.asker = uid and f.accepted is null), '[]'::jsonb),
    'blocked',  coalesce((select jsonb_agg(p.username order by lower(p.username)) from public.blocks b join public.profiles p on p.user_id = b.blocked where b.user_id = uid), '[]'::jsonb));
end $$;

-- People are only found by their exact username. Somebody who blocked you looks the same as somebody who isn't there.
create or replace function public.ask_friend(name text) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); them uuid := public.person(name); f public.friends;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from public.profiles where user_id = uid) then return 'nameless'; end if;
  if them is null then return 'none'; end if;
  if them = uid then return 'self'; end if;
  perform pg_advisory_xact_lock(hashtextextended(least(uid, them)::text || greatest(uid, them)::text, 1));
  if exists (select 1 from public.blocks where user_id = them and blocked = uid) then return 'none'; end if;
  if exists (select 1 from public.blocks where user_id = uid and blocked = them) then return 'blocked'; end if;
  select * into f from public.friends where (asker, asked) in ((uid, them), (them, uid));
  if found then
    if f.accepted is not null then return 'already'; end if;
    if f.asker = uid then return 'sent'; end if;
    update public.friends set accepted = now() where asker = them and asked = uid;
    return 'friends';
  end if;
  if (select count(*) from public.friends where asker = uid and accepted is null) >= 50 then return 'many'; end if;
  insert into public.friends (asker, asked) values (uid, them);
  return 'sent';
end $$;

create or replace function public.accept_friend(name text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  update public.friends set accepted = now() where asker = public.person(name) and asked = auth.uid() and accepted is null;
  return found;
end $$;

-- Ends a friendship, turns down a request or takes one back. Each stops seeing what was shared with them by name.
create or replace function public.drop_friend(name text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); them uuid := public.person(name);
begin
  if uid is null then raise exception 'Not signed in'; end if;
  delete from public.friends where (asker, asked) in ((uid, them), (them, uid));
  delete from public.grants where (user_id, friend) in ((uid, them), (them, uid));
end $$;

create or replace function public.block_person(name text, blocking boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); them uuid := public.person(name);
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if them is null or them = uid then return; end if;
  if blocking then
    perform pg_advisory_xact_lock(hashtextextended(least(uid, them)::text || greatest(uid, them)::text, 1));
    perform public.drop_friend(name);
    insert into public.blocks (user_id, blocked) values (uid, them) on conflict do nothing;
  else delete from public.blocks where user_id = uid and blocked = them;
  end if;
end $$;

-- Says exactly who among your friends can see one thing, replacing what was said before.
create or replace function public.share_with(what text, item uuid, everyone boolean, names text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if what <> 'collection' and not exists (select 1 from public.records where user_id = uid and id = item and kind = what and not deleted) then raise exception 'That isn''t in your account yet. Sync, then try again.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 2));
  delete from public.grants where user_id = uid and kind = what and target is not distinct from item;
  if everyone then insert into public.grants (user_id, kind, target, friend) values (uid, what, item, null);
  else
    insert into public.grants (user_id, kind, target, friend)
    select distinct uid, what, item, p.user_id from public.profiles p
    where lower(p.username) = any (select lower(x) from unnest(names) x) and public.are_friends(uid, p.user_id);
  end if;
end $$;

create or replace function public.my_grants() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  return coalesce((select jsonb_agg(x.g) from (
    select jsonb_build_object('kind', g.kind, 'target', g.target, 'everyone', bool_or(g.friend is null),
      'names', coalesce(jsonb_agg(p.username order by lower(p.username)) filter (where p.username is not null), '[]'::jsonb)) as g
    from public.grants g left join public.profiles p on p.user_id = g.friend
    where g.user_id = auth.uid() group by g.kind, g.target) x), '[]'::jsonb);
end $$;

-- Everything friends let you see, by name, including binders they've made public or put up for trade. Things they have deleted are left out.
create or replace function public.shared_with_me() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not signed in'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('owner', x.username, 'kind', x.kind, 'target', x.target, 'name', x.name, 'trade', x.trade) order by lower(x.username), x.kind, lower(x.name)) from (
    select p.username, g.kind, g.target, left(coalesce(r.data ->> 'name', ''), 100) as name, coalesce(r.data ->> 'show' = 'trade' and g.kind = 'binder', false) as trade
    from (
      select user_id, kind, target from public.grants where friend = uid or friend is null
      union
      select r.user_id, 'binder', r.id from public.records r where r.kind = 'binder' and not r.deleted and r.data ->> 'show' in ('public', 'trade')
        and r.user_id in (select case when f.asker = uid then f.asked else f.asker end from public.friends f where uid in (f.asker, f.asked) and f.accepted is not null)
    ) g
    join public.profiles p on p.user_id = g.user_id
    left join public.records r on r.user_id = g.user_id and r.id = g.target and r.kind = g.kind and not r.deleted
    where g.user_id <> uid and public.are_friends(g.user_id, uid) and (g.kind = 'collection' or r.id is not null)) x), '[]'::jsonb);
end $$;

-- Cards one friend wants and the other has where the first may see them: a public collection, a public or trade binder, or something
-- shared with them. Both friends are told. A want that nobody has stays with whoever wants it.
create or replace function public.trade_matches() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not signed in'; end if;
  return coalesce((
    with sides as materialized (
      select p.username, s.way, s.wanter, s.owner,
        exists (select 1 from public.grants g where g.user_id = s.owner and g.kind = 'collection' and (g.friend = s.wanter or g.friend is null)) as all_open
      from (select case when f.asker = uid then f.asked else f.asker end as id from public.friends f where uid in (f.asker, f.asked) and f.accepted is not null) them
      cross join lateral (values ('have', uid, them.id), ('want', them.id, uid)) as s (way, wanter, owner)
      join public.profiles p on p.user_id = them.id
    ), binders as materialized (
      select s.way, s.wanter, s.owner, b.id::text as id, left(b.data ->> 'name', 100) as name, coalesce(b.data ->> 'show' = 'trade', false) as trade,
        coalesce(b.data ->> 'show', '') in ('public', 'trade') or s.all_open and coalesce(b.data ->> 'show', '') <> 'private'
          or exists (select 1 from public.grants g where g.user_id = s.owner and g.kind = 'binder' and g.target = b.id and (g.friend = s.wanter or g.friend is null)) as open
      from sides s join public.records b on b.user_id = s.owner and b.kind = 'binder' and not b.deleted
    ), wants as materialized (
      select s.*, w.id, w.id::text as oid, left(w.data ->> 'name', 200) as name, left(w.data ->> 'qty', 6) as qty
      from sides s join public.records w on w.user_id = s.wanter and w.kind = 'want' and not w.deleted
    ), found as (
      select w.username, w.way, w.id, w.name, w.qty,
        jsonb_agg(jsonb_build_object('binder', b.name, 'trade', coalesce(b.trade, false), 'print', left(e.data ->> 'print', 40), 'finish', left(e.data ->> 'finish', 10),
          'condition', left(e.data ->> 'condition', 5), 'lang', left(e.data ->> 'lang', 5), 'qty', left(e.data ->> 'qty', 6)) order by coalesce(b.trade, false) desc, e.id) as spots
      from wants w
      cross join lateral (select r.id, r.data from public.records r where r.user_id = w.owner and r.kind = 'entry' and not r.deleted and r.data ->> 'oid' = w.oid limit 300) e
      left join binders b on b.way = w.way and b.wanter = w.wanter and b.owner = w.owner and b.id = e.data ->> 'binder'
      where coalesce(b.open, w.all_open) and case when jsonb_typeof(e.data -> 'qty') = 'number' then (e.data ->> 'qty')::numeric > 0 else false end
      group by w.username, w.way, w.id, w.name, w.qty
      limit 2000)
    select jsonb_agg(jsonb_build_object('friend', x.username, 'way', x.way, 'oid', x.id, 'name', x.name, 'qty', x.qty, 'spots', x.spots) order by lower(x.name), lower(x.username)) from found x), '[]'::jsonb);
end $$;

create or replace function public.open_shared(owner_name text, what text, item uuid default null, after uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); them uuid := public.person(owner_name);
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if them is null or not public.are_friends(them, uid) then return null; end if;
  if not exists (select 1 from public.grants g where g.user_id = them and g.kind = what and g.target is not distinct from item and (g.friend = uid or g.friend is null))
    and not (what = 'binder' and exists (select 1 from public.records r where r.user_id = them and r.id = item and r.kind = 'binder' and not r.deleted and r.data ->> 'show' in ('public', 'trade'))) then return null; end if;
  return public.shared_view(them, what, item, (select username from public.profiles where user_id = them), after);
end $$;

-- 4. Let users delete their own account and everything in it ------------------------------------------------

create or replace function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- 5. Permissions --------------------------------------------------------------------------------------------

revoke all on public.records, public.shares, public.profiles, public.friends, public.blocks, public.grants from anon, authenticated;
grant select on public.records to authenticated;
grant select, insert, update, delete on public.shares to authenticated;
revoke all on sequence public.records_rev_seq from anon, authenticated;

revoke execute on function public.push_records(uuid, jsonb) from public, anon;
revoke execute on function public.get_share(text, uuid)    from public;
revoke execute on function public.delete_account()         from public, anon;
grant  execute on function public.push_records(uuid, jsonb) to authenticated;
grant  execute on function public.get_share(text, uuid)    to anon, authenticated;
grant  execute on function public.delete_account()         to authenticated;

-- Only used inside the functions above.
revoke execute on function public.shared_view(uuid, text, uuid, text, uuid) from public, anon, authenticated;
revoke execute on function public.person(text)                              from public, anon, authenticated;
revoke execute on function public.are_friends(uuid, uuid)                   from public, anon, authenticated;
revoke execute on function public.reserved_name(text)                       from public, anon, authenticated;

revoke execute on function public.username_free(text)                       from public;
grant  execute on function public.username_free(text)                       to anon, authenticated;
revoke execute on function public.claim_username(text) from public, anon;
grant  execute on function public.claim_username(text) to authenticated;
revoke execute on function public.my_people() from public, anon;
grant  execute on function public.my_people() to authenticated;
revoke execute on function public.ask_friend(text) from public, anon;
grant  execute on function public.ask_friend(text) to authenticated;
revoke execute on function public.accept_friend(text) from public, anon;
grant  execute on function public.accept_friend(text) to authenticated;
revoke execute on function public.drop_friend(text) from public, anon;
grant  execute on function public.drop_friend(text) to authenticated;
revoke execute on function public.block_person(text, boolean) from public, anon;
grant  execute on function public.block_person(text, boolean) to authenticated;
revoke execute on function public.share_with(text, uuid, boolean, text[]) from public, anon;
grant  execute on function public.share_with(text, uuid, boolean, text[]) to authenticated;
revoke execute on function public.my_grants() from public, anon;
grant  execute on function public.my_grants() to authenticated;
revoke execute on function public.shared_with_me() from public, anon;
grant  execute on function public.shared_with_me() to authenticated;
revoke execute on function public.open_shared(text, text, uuid, uuid) from public, anon;
grant  execute on function public.open_shared(text, text, uuid, uuid) to authenticated;
revoke execute on function public.trade_matches() from public, anon;
grant  execute on function public.trade_matches() to authenticated;
