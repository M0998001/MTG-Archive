-- Deckhold cloud setup.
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
  select lower(replace(name, '_', '')) in ('admin', 'administrator', 'moderator', 'mod', 'support', 'help', 'official', 'staff', 'system', 'mtgarchive', 'deckhold', 'wizards', 'wotc', 'scryfall', 'everyone', 'nobody', 'anonymous', 'deleted')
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

-- 4. Playgroups ---------------------------------------------------------------------------------------------
-- People who play together, and the games they report. Only members see a group. Like friends, everything goes through functions, and
-- nobody is ever told anybody else's account id or email.

create table if not exists public.playgroups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 60),
  -- If the owner's account goes away, whoever has been in the group longest takes over. See group_owner.
  owner      uuid references auth.users (id) on delete set null,
  code       text not null unique check (length(code) between 16 and 64),
  created_at timestamptz not null default now()
);
create table if not exists public.playgroup_members (
  group_id   uuid not null references public.playgroups (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  joined     timestamptz,  -- empty while it's only an invitation
  invited_by uuid references auth.users (id) on delete set null,
  sent       timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists playgroup_members_user on public.playgroup_members (user_id);
create table if not exists public.playgroup_games (
  id       uuid primary key,
  group_id uuid not null references public.playgroups (id) on delete cascade,
  reporter uuid references auth.users (id) on delete set null,
  played   date not null,
  format   text not null check (format ~ '^[a-z0-9]{1,20}$'),
  minutes  int check (minutes between 1 and 1440),
  turns    int check (turns between 1 and 200),
  ending   text check (ending in ('combat', 'commander', 'combo', 'drain', 'poison', 'mill', 'concede', 'other')),
  note     text check (char_length(note) <= 500),
  added    timestamptz not null default now()
);
create index if not exists playgroup_games_group on public.playgroup_games (group_id, played desc, added desc);
-- Who sat where. A player is a member with an account, or a guest who only has a name. An account that's deleted leaves an empty seat.
create table if not exists public.playgroup_seats (
  game_id uuid not null references public.playgroup_games (id) on delete cascade,
  seat    int  not null check (seat between 1 and 8),
  user_id uuid references auth.users (id) on delete set null,
  guest   text check (char_length(guest) between 1 and 30),
  deck    text check (char_length(deck) between 1 and 80),
  cards   uuid[] not null default '{}' check (cardinality(cards) <= 2),
  won     boolean not null default false,
  out_by  int check (out_by between 1 and 8),
  primary key (game_id, seat)
);
create index if not exists playgroup_seats_user on public.playgroup_seats (user_id);
alter table public.playgroups        enable row level security;
alter table public.playgroup_members enable row level security;
alter table public.playgroup_games   enable row level security;
alter table public.playgroup_seats   enable row level security;

create or replace function public.in_group(grp uuid, who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.playgroup_members m where m.group_id = grp and m.user_id = who and m.joined is not null)
$$;
create or replace function public.group_owner(grp uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce((select g.owner from public.playgroups g where g.id = grp and public.in_group(grp, g.owner)),
    (select m.user_id from public.playgroup_members m where m.group_id = grp and m.joined is not null order by m.joined, m.user_id limit 1))
$$;
create or replace function public.new_code() returns text
language sql volatile set search_path = '' as $$ select replace(gen_random_uuid()::text, '-', '') $$;

create or replace function public.make_group(title text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); made uuid;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from public.profiles where user_id = uid) then raise exception 'Choose a username first.'; end if;
  if coalesce(char_length(trim(title)), 0) not between 1 and 60 then raise exception 'Give the playgroup a name of up to 60 characters.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 3));
  if (select count(*) from public.playgroup_members where user_id = uid and joined is not null) >= 50 then raise exception 'You''re in 50 playgroups already. Leave one first.'; end if;
  insert into public.playgroups (name, owner, code) values (trim(title), uid, public.new_code()) returning id into made;
  insert into public.playgroup_members (group_id, user_id, joined) values (made, uid, now());
  return made;
end $$;

create or replace function public.rename_group(grp uuid, title text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if public.group_owner(grp) is distinct from auth.uid() then raise exception 'Only the playgroup''s owner can do that.'; end if;
  if coalesce(char_length(trim(title)), 0) not between 1 and 60 then raise exception 'Give the playgroup a name of up to 60 characters.'; end if;
  update public.playgroups set name = trim(title) where id = grp;
end $$;

-- The groups you're in, and the ones you've been asked to join.
create or replace function public.my_groups() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not signed in'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'joined', m.joined is not null,
      'by', case when m.joined is null then (select p.username from public.profiles p where p.user_id = m.invited_by) end,
      'members', (select count(*) from public.playgroup_members x where x.group_id = g.id and x.joined is not null),
      'games', case when m.joined is not null then (select count(*) from public.playgroup_games x where x.group_id = g.id) end,
      'last', case when m.joined is not null then (select max(x.played) from public.playgroup_games x where x.group_id = g.id) end) order by lower(g.name), g.id)
    from public.playgroup_members m join public.playgroups g on g.id = m.group_id where m.user_id = uid), '[]'::jsonb);
end $$;

-- One group, for the people in it: who they are, and its latest games.
create or replace function public.open_group(grp uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); boss uuid := public.group_owner(grp);
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if not public.in_group(grp, uid) then return null; end if;
  return jsonb_build_object('id', grp, 'name', (select name from public.playgroups where id = grp), 'code', (select code from public.playgroups where id = grp),
    'owner', (select username from public.profiles where user_id = boss), 'mine', boss = uid,
    'members', coalesce((select jsonb_agg(p.username order by lower(p.username)) from public.playgroup_members m join public.profiles p on p.user_id = m.user_id where m.group_id = grp and m.joined is not null), '[]'::jsonb),
    'invited', coalesce((select jsonb_agg(p.username order by lower(p.username)) from public.playgroup_members m join public.profiles p on p.user_id = m.user_id where m.group_id = grp and m.joined is null), '[]'::jsonb),
    'games', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', g.id, 'played', g.played, 'format', g.format, 'minutes', g.minutes, 'turns', g.turns, 'ending', g.ending, 'note', g.note,
        'by', (select username from public.profiles where user_id = g.reporter), 'mine', coalesce(g.reporter = uid, false) or boss = uid,
        'seats', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('seat', s.seat, 'player', p.username, 'guest', s.guest, 'deck', s.deck, 'cards', to_jsonb(s.cards), 'won', s.won, 'outBy', s.out_by)) order by s.seat)
          from public.playgroup_seats s left join public.profiles p on p.user_id = s.user_id where s.game_id = g.id))) order by g.played desc, g.added desc)
      from (select * from public.playgroup_games x where x.group_id = grp order by x.played desc, x.added desc limit 3000) g), '[]'::jsonb));
end $$;

-- Asks friends to join. Each of them decides.
create or replace function public.invite_to_group(grp uuid, names text[]) returns int
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); n int;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if not public.in_group(grp, uid) then raise exception 'You''re not in this playgroup.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(grp::text, 4));
  if (select count(*) from public.playgroup_members where group_id = grp) + cardinality(names) > 100 then raise exception 'A playgroup can have up to 100 people.'; end if;
  insert into public.playgroup_members (group_id, user_id, invited_by)
  select grp, p.user_id, uid from public.profiles p
  where lower(p.username) = any (select lower(x) from unnest(names) x) and public.are_friends(uid, p.user_id)
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.answer_group(grp uuid, yes boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if yes then update public.playgroup_members set joined = now() where group_id = grp and user_id = auth.uid() and joined is null;
  else delete from public.playgroup_members where group_id = grp and user_id = auth.uid() and joined is null;
  end if;
  return found;
end $$;

-- What an invite link leads to. Whoever has the link may see the group's name and size, and nothing about who is in it.
create or replace function public.peek_group(invite text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', g.name, 'members', (select count(*) from public.playgroup_members m where m.group_id = g.id and m.joined is not null))
  from public.playgroups g where g.code = invite
$$;
create or replace function public.join_group(invite text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); grp uuid;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from public.profiles where user_id = uid) then raise exception 'Choose a username first.'; end if;
  select id into grp from public.playgroups where code = invite;
  if grp is null or exists (select 1 from public.blocks where user_id = public.group_owner(grp) and blocked = uid) then return null; end if;
  if public.in_group(grp, uid) then return grp; end if;
  perform pg_advisory_xact_lock(hashtextextended(grp::text, 4));
  if (select count(*) from public.playgroup_members where group_id = grp and user_id <> uid) >= 100 then raise exception 'A playgroup can have up to 100 people.'; end if;
  if (select count(*) from public.playgroup_members where user_id = uid and joined is not null) >= 50 then raise exception 'You''re in 50 playgroups already. Leave one first.'; end if;
  insert into public.playgroup_members (group_id, user_id, joined) values (grp, uid, now()) on conflict (group_id, user_id) do update set joined = now();
  return grp;
end $$;
-- A new link. The old one stops working.
create or replace function public.renew_code(grp uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare fresh text := public.new_code();
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if public.group_owner(grp) is distinct from auth.uid() then raise exception 'Only the playgroup''s owner can do that.'; end if;
  update public.playgroups set code = fresh where id = grp;
  return fresh;
end $$;

-- Leaving keeps the games someone played, since those belong to everyone who was there. The last one out takes the group with them.
create or replace function public.leave_group(grp uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  perform pg_advisory_xact_lock(hashtextextended(grp::text, 4));
  delete from public.playgroup_members where group_id = grp and user_id = auth.uid();
  if found and not exists (select 1 from public.playgroup_members where group_id = grp and joined is not null) then delete from public.playgroups where id = grp; end if;
end $$;
-- The owner can remove anybody. An invitation can also be taken back by whoever sent it.
create or replace function public.remove_member(grp uuid, name text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); them uuid := public.person(name);
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if them = uid then raise exception 'To take yourself out, leave the playgroup.'; end if;
  if public.group_owner(grp) is not distinct from uid then delete from public.playgroup_members where group_id = grp and user_id = them;
  else delete from public.playgroup_members where group_id = grp and user_id = them and joined is null and invited_by = uid and public.in_group(grp, uid);
  end if;
  if not found then raise exception 'Only the playgroup''s owner can do that.'; end if;
end $$;
create or replace function public.hand_over_group(grp uuid, name text) returns void
language plpgsql security definer set search_path = '' as $$
declare them uuid := public.person(name);
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if public.group_owner(grp) is distinct from auth.uid() then raise exception 'Only the playgroup''s owner can do that.'; end if;
  if them is null or not public.in_group(grp, them) then raise exception 'They''re not in this playgroup.'; end if;
  update public.playgroups set owner = them where id = grp;
end $$;
create or replace function public.delete_group(grp uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if public.group_owner(grp) is distinct from auth.uid() then raise exception 'Only the playgroup''s owner can do that.'; end if;
  delete from public.playgroups where id = grp;
end $$;

-- Writes a game down, or corrects one. The id comes from the device, so a report sent twice because the first answer got lost is still one game.
-- Only its reporter and the group's owner may change it. No winner means a draw.
create or replace function public.report_game(grp uuid, game uuid, body jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); was public.playgroup_games; n int := 0; s jsonb; who uuid; seats jsonb := body -> 'seats'; taken uuid[] := '{}'; before uuid[] := '{}'; winners int := 0;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if not public.in_group(grp, uid) then raise exception 'You''re not in this playgroup.'; end if;
  if jsonb_typeof(seats) is distinct from 'array' or jsonb_array_length(seats) not between 2 and 8 then raise exception 'A game has two to eight players.'; end if;
  if (body ->> 'played')::date not between date '1993-08-05' and current_date + 1 then raise exception 'That date can''t be right.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(game::text, 5));
  select * into was from public.playgroup_games where id = game;
  if found then
    if was.group_id <> grp or uid is distinct from was.reporter and uid is distinct from public.group_owner(grp) then raise exception 'Only whoever reported this game, or the playgroup''s owner, can change it.'; end if;
    before := array(select user_id from public.playgroup_seats where game_id = game and user_id is not null);
    delete from public.playgroup_seats where game_id = game;
    update public.playgroup_games set played = (body ->> 'played')::date, format = coalesce(body ->> 'format', 'commander'), minutes = (body ->> 'minutes')::int, turns = (body ->> 'turns')::int,
      ending = body ->> 'ending', note = nullif(trim(body ->> 'note'), '') where id = game;
  else
    if (select count(*) from public.playgroup_games where group_id = grp) >= 20000 then raise exception 'This playgroup has as many games as it can hold.'; end if;
    insert into public.playgroup_games (id, group_id, reporter, played, format, minutes, turns, ending, note) values (game, grp, uid, (body ->> 'played')::date, coalesce(body ->> 'format', 'commander'),
      (body ->> 'minutes')::int, (body ->> 'turns')::int, body ->> 'ending', nullif(trim(body ->> 'note'), ''));
  end if;
  for s in select value from jsonb_array_elements(seats) loop
    n := n + 1; who := null;
    if s ->> 'player' is not null then
      who := public.person(s ->> 'player');
      if who is null or not (public.in_group(grp, who) or who = any (before)) then raise exception '% isn''t in this playgroup. Add them as a guest instead.', left(s ->> 'player', 30); end if;
      if who = any (taken) then raise exception 'Somebody is at the table twice.'; end if;
      taken := taken || who;
    elsif coalesce(char_length(trim(s ->> 'guest')), 0) not between 1 and 30 and not coalesce((s ->> 'gone')::boolean, false) then raise exception 'Give each guest a name of up to 30 characters.';
    end if;
    if coalesce((s ->> 'won')::boolean, false) then winners := winners + 1; end if;
    insert into public.playgroup_seats (game_id, seat, user_id, guest, deck, cards, won, out_by) values (game, n, who, case when who is null then nullif(trim(s ->> 'guest'), '') end, nullif(trim(s ->> 'deck'), ''),
      array(select x::uuid from jsonb_array_elements_text(case when jsonb_typeof(s -> 'cards') = 'array' then s -> 'cards' else '[]'::jsonb end) x), coalesce((s ->> 'won')::boolean, false),
      case when (s ->> 'outBy')::int between 1 and jsonb_array_length(seats) and (s ->> 'outBy')::int <> n then (s ->> 'outBy')::int end);
  end loop;
  if winners = n then raise exception 'Somebody has to have lost. For a draw, choose no winner.'; end if;
end $$;
create or replace function public.drop_game(game uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare was public.playgroup_games;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into was from public.playgroup_games where id = game;
  if not found then return; end if;
  if not public.in_group(was.group_id, auth.uid()) or auth.uid() is distinct from was.reporter and auth.uid() is distinct from public.group_owner(was.group_id) then raise exception 'Only whoever reported this game, or the playgroup''s owner, can change it.'; end if;
  delete from public.playgroup_games where id = game;
end $$;

-- 5. Game nights --------------------------------------------------------------------------------------------

create table if not exists public.playgroup_nights (
  id       uuid primary key,
  group_id uuid not null references public.playgroups (id) on delete cascade,
  host     uuid references auth.users (id) on delete set null,
  starts   timestamptz not null,
  place    text check (char_length(place) <= 120),
  note     text check (char_length(note) <= 500),
  added    timestamptz not null default now()
);
create index if not exists playgroup_nights_group on public.playgroup_nights (group_id, starts);
create table if not exists public.playgroup_answers (
  night_id uuid not null references public.playgroup_nights (id) on delete cascade,
  user_id  uuid not null references auth.users (id) on delete cascade,
  answer   text not null check (answer in ('yes', 'maybe', 'no')),
  primary key (night_id, user_id)
);
create index if not exists playgroup_answers_user on public.playgroup_answers (user_id);
alter table public.playgroup_nights  enable row level security;
alter table public.playgroup_answers enable row level security;

-- Plans a night, or changes one. Whoever plans it is coming. A new time asks everybody else again.
create or replace function public.plan_night(grp uuid, night uuid, body jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); was public.playgroup_nights; at timestamptz := (body ->> 'starts')::timestamptz;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if not public.in_group(grp, uid) then raise exception 'You''re not in this playgroup.'; end if;
  if at is null or at < now() - interval '1 hour' or at > now() + interval '1 year' then raise exception 'Choose a time in the coming year.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(grp::text, 8));
  select * into was from public.playgroup_nights where id = night;
  if found then
    if was.group_id <> grp or uid is distinct from was.host and uid is distinct from public.group_owner(grp) then raise exception 'Only whoever planned this, or the playgroup''s owner, can change it.'; end if;
    update public.playgroup_nights set starts = at, place = nullif(trim(body ->> 'place'), ''), note = nullif(trim(body ->> 'note'), '') where id = night;
    if was.starts <> at then delete from public.playgroup_answers where night_id = night and user_id <> uid; end if;
  else
    if (select count(*) from public.playgroup_nights where group_id = grp and starts > now()) >= 30 then raise exception 'This playgroup has 30 nights planned already.'; end if;
    insert into public.playgroup_nights (id, group_id, host, starts, place, note) values (night, grp, uid, at, nullif(trim(body ->> 'place'), ''), nullif(trim(body ->> 'note'), ''));
    insert into public.playgroup_answers (night_id, user_id, answer) values (night, uid, 'yes');
  end if;
end $$;
create or replace function public.answer_night(night uuid, reply text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from public.playgroup_nights n where n.id = night and public.in_group(n.group_id, auth.uid())) then return false; end if;
  insert into public.playgroup_answers (night_id, user_id, answer) values (night, auth.uid(), reply) on conflict (night_id, user_id) do update set answer = excluded.answer;
  return true;
end $$;
create or replace function public.drop_night(night uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare was public.playgroup_nights;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into was from public.playgroup_nights where id = night;
  if not found then return; end if;
  if not public.in_group(was.group_id, auth.uid()) or auth.uid() is distinct from was.host and auth.uid() is distinct from public.group_owner(was.group_id) then raise exception 'Only whoever planned this, or the playgroup''s owner, can change it.'; end if;
  delete from public.playgroup_nights where id = night;
end $$;
-- What's coming up, for the people in the group. A night stays until twelve hours after it starts.
create or replace function public.group_nights(grp uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if not public.in_group(grp, uid) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', n.id, 'starts', n.starts, 'place', n.place, 'note', n.note,
      'host', (select username from public.profiles where user_id = n.host), 'mine', coalesce(n.host = uid, false) or public.group_owner(grp) = uid,
      'my', (select a.answer from public.playgroup_answers a where a.night_id = n.id and a.user_id = uid),
      'answers', coalesce((select jsonb_object_agg(p.username, a.answer) from public.playgroup_answers a join public.profiles p on p.user_id = a.user_id where a.night_id = n.id and public.in_group(grp, a.user_id)), '{}'::jsonb))) order by n.starts, n.id)
    from public.playgroup_nights n where n.group_id = grp and n.starts > now() - interval '12 hours'), '[]'::jsonb);
end $$;
-- The next night in each group, for the list of groups.
create or replace function public.my_nights() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  return coalesce((select jsonb_agg(x.n) from (select distinct on (n.group_id) jsonb_strip_nulls(jsonb_build_object('id', n.id, 'group', n.group_id, 'starts', n.starts, 'place', n.place,
      'my', (select a.answer from public.playgroup_answers a where a.night_id = n.id and a.user_id = auth.uid()))) as n
    from public.playgroup_nights n join public.playgroup_members m on m.group_id = n.group_id and m.user_id = auth.uid() and m.joined is not null
    where n.starts > now() - interval '12 hours' order by n.group_id, n.starts, n.id) x), '[]'::jsonb);
end $$;

-- 6. Trades between friends ---------------------------------------------------------------------------------
-- One friend offers, the other accepts, and both collections change in the same moment or not at all.

create table if not exists public.trades (
  id      uuid primary key,
  asker   uuid not null references auth.users (id) on delete cascade,
  asked   uuid not null references auth.users (id) on delete cascade,
  gives   jsonb not null,  -- what the asker hands over: cards, never where they're kept
  gets    jsonb not null,
  picks   jsonb not null,  -- which of the asker's own stacks those come from. Only ever used here.
  note    text check (char_length(note) <= 500),
  state   text not null default 'open' check (state in ('open', 'done', 'declined', 'withdrawn')),
  sent    timestamptz not null default now(),
  settled timestamptz
);
create index if not exists trades_asker on public.trades (asker, sent desc);
create index if not exists trades_asked on public.trades (asked, sent desc);
alter table public.trades enable row level security;

-- Only what's needed to say which card it is, whatever else was sent.
create or replace function public.trade_lines(l jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare x jsonb; res jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(l) is distinct from 'array' or jsonb_array_length(l) > 200 then raise exception 'A trade can have up to 200 different cards on each side.'; end if;
  for x in select value from jsonb_array_elements(l) loop
    if (x ->> 'qty')::int not between 1 and 999 or x ->> 'finish' not in ('nonfoil', 'foil', 'etched') or x ->> 'condition' not in ('NM', 'LP', 'MP', 'HP', 'DMG') or coalesce(char_length(x ->> 'lang'), 0) not between 2 and 5 or coalesce(char_length(x ->> 'name'), 0) not between 1 and 300 then raise exception 'That trade couldn''t be read.'; end if;
    res := res || jsonb_strip_nulls(jsonb_build_object('oid', (x ->> 'oid')::uuid, 'print', (x ->> 'print')::uuid, 'name', x ->> 'name', 'set', left(x ->> 'set', 10), 'num', left(x ->> 'num', 12), 'finish', x ->> 'finish', 'condition', x ->> 'condition', 'lang', x ->> 'lang', 'qty', (x ->> 'qty')::int));
  end loop;
  return res;
end $$;

-- Checks that somebody has what they'd hand over, in the stacks they named, and takes it out if asked to.
create or replace function public.trade_take(who uuid, lines jsonb, picks jsonb, apply boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare p record; e public.records; q int; short text;
begin
  -- The stacks have to add up to exactly what's in the trade.
  select coalesce(a.name, 'A card') into short from
    (select x ->> 'print' as print, x ->> 'finish' as finish, x ->> 'condition' as cond, x ->> 'lang' as lang, min(x ->> 'name') as name, sum((x ->> 'qty')::int) as n from jsonb_array_elements(lines) x group by 1, 2, 3, 4) a
    full join (select r.data ->> 'print' as print, r.data ->> 'finish' as finish, r.data ->> 'condition' as cond, r.data ->> 'lang' as lang, sum((x ->> 'qty')::int) as n from jsonb_array_elements(picks) x
      join public.records r on r.user_id = who and r.id = (x ->> 'id')::uuid and r.kind = 'entry' and not r.deleted and (x ->> 'qty')::int > 0 group by 1, 2, 3, 4) b
      on a.print = b.print and a.finish = b.finish and a.cond = b.cond and a.lang = b.lang
    where a.n is distinct from b.n limit 1;
  if found then raise exception '% isn''t there to trade anymore.', short; end if;
  for p in select (x ->> 'id')::uuid as id, sum((x ->> 'qty')::int)::int as n from jsonb_array_elements(picks) x group by 1 loop
    select * into e from public.records where user_id = who and id = p.id for update;
    q := (e.data ->> 'qty')::int - p.n;
    if q < 0 then raise exception '% isn''t there to trade anymore.', coalesce(e.data ->> 'name', 'A card'); end if;
    if apply then
      -- Counted as copies taken out, so a change made on a phone at the same moment adds up with this one.
      update public.records set data = case when q = 0 and coalesce((e.data ->> 'out')::int, 0) = 0 then null else e.data || jsonb_build_object('qty', q, 'cut', coalesce((e.data ->> 'cut')::int, 0) + p.n) end,
        deleted = q = 0 and coalesce((e.data ->> 'out')::int, 0) = 0, modified = greatest(e.modified + 1, (extract(epoch from now()) * 1000)::bigint), rev = nextval('public.records_rev_seq'), received = clock_timestamp()
      where user_id = who and id = p.id;
    end if;
  end loop;
end $$;

-- Puts cards into somebody's collection, with others just like them if they aren't in a binder, and takes them off their wants.
create or replace function public.trade_give(who uuid, lines jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare x jsonb; e public.records; ms bigint := (extract(epoch from now()) * 1000)::bigint; left_over int;
begin
  for x in select value from jsonb_array_elements(lines) loop
    select * into e from public.records r where r.user_id = who and r.kind = 'entry' and not r.deleted and r.data ->> 'oid' = x ->> 'oid' and r.data ->> 'print' = x ->> 'print' and r.data ->> 'finish' = x ->> 'finish'
      and r.data ->> 'condition' = x ->> 'condition' and r.data ->> 'lang' = x ->> 'lang' and r.data ->> 'binder' is null and not (r.data ?| array['note', 'place', 'tags', 'clash']) and (r.data ->> 'qty')::int > 0 order by r.id limit 1 for update;
    if found then
      update public.records set data = e.data || jsonb_build_object('qty', (e.data ->> 'qty')::int + (x ->> 'qty')::int, 'added', ms), modified = greatest(e.modified + 1, ms), rev = nextval('public.records_rev_seq'), received = clock_timestamp() where user_id = who and id = e.id;
    else
      insert into public.records (user_id, id, kind, data, modified, rev) select who, i, 'entry', x || jsonb_build_object('id', i, 'kind', 'entry', 'binder', null, 'added', ms), ms, nextval('public.records_rev_seq') from gen_random_uuid() i;
    end if;
    select * into e from public.records r where r.user_id = who and r.id = (x ->> 'oid')::uuid and r.kind = 'want' and not r.deleted for update;
    if found then
      left_over := (e.data ->> 'qty')::int - (x ->> 'qty')::int;
      update public.records set data = case when left_over > 0 then e.data || jsonb_build_object('qty', left_over) end, deleted = left_over <= 0, modified = greatest(e.modified + 1, ms), rev = nextval('public.records_rev_seq'), received = clock_timestamp() where user_id = who and id = e.id;
    end if;
  end loop;
end $$;

create or replace function public.offer_trade(trade uuid, friend text, gives jsonb, gets jsonb, picks jsonb, note text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); them uuid := public.person(friend); g jsonb := public.trade_lines(offer_trade.gives); t jsonb := public.trade_lines(offer_trade.gets);
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if them is null or not public.are_friends(uid, them) then raise exception 'You can only trade with friends.'; end if;
  if jsonb_array_length(g) + jsonb_array_length(t) = 0 then raise exception 'Choose at least one card.'; end if;
  if exists (select 1 from public.trades x where x.id = trade and x.asker = uid) then return; end if;  -- sent twice because the first answer got lost
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 9));
  if (select count(*) from public.trades x where x.asker = uid and x.state = 'open') >= 50 then raise exception 'You have 50 offers waiting already. Take some back first.'; end if;
  perform public.trade_take(uid, g, offer_trade.picks, false);
  insert into public.trades (id, asker, asked, gives, gets, picks, note) values (trade, uid, them, g, t, offer_trade.picks, nullif(trim(offer_trade.note), ''));
end $$;

create or replace function public.answer_trade(trade uuid, yes boolean, picks jsonb default '[]') returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); t public.trades;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  select * into t from public.trades where id = trade and asked = uid for update;
  if not found then return 'gone'; end if;
  if t.state <> 'open' then return t.state; end if;
  if not yes then update public.trades set state = 'declined', settled = now() where id = trade; return 'declined'; end if;
  if not public.are_friends(t.asker, uid) then raise exception 'You can only trade with friends.'; end if;
  -- One writer for each collection at a time, always in the same order, so two trades at once can't wait on each other.
  perform pg_advisory_xact_lock(hashtextextended(least(t.asker, uid)::text, 0)); perform pg_advisory_xact_lock(hashtextextended(greatest(t.asker, uid)::text, 0));
  perform public.trade_take(t.asker, t.gives, t.picks, true);
  perform public.trade_take(uid, t.gets, answer_trade.picks, true);
  perform public.trade_give(uid, t.gives);
  perform public.trade_give(t.asker, t.gets);
  update public.trades set state = 'done', settled = now() where id = trade;
  return 'done';
end $$;
create or replace function public.withdraw_trade(trade uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare s text;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  update public.trades set state = 'withdrawn', settled = now() where id = trade and asker = auth.uid() and state = 'open';
  select state into s from public.trades where id = trade and asker = auth.uid();
  return coalesce(s, 'gone');
end $$;
-- Offers that are open, and the latest ones that aren't, each told from this person's side.
create or replace function public.my_trades() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not signed in'; end if;
  return coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', t.id, 'friend', p.username, 'sentByMe', t.asker = uid, 'gives', case when t.asker = uid then t.gives else t.gets end, 'gets', case when t.asker = uid then t.gets else t.gives end,
      'note', t.note, 'state', t.state, 'sent', t.sent, 'settled', t.settled)) order by t.state = 'open' desc, coalesce(t.settled, t.sent) desc)
    from (select * from public.trades x where uid in (x.asker, x.asked) and (x.asker = uid or x.state <> 'withdrawn') order by x.state = 'open' desc, coalesce(x.settled, x.sent) desc limit 150) t
    join public.profiles p on p.user_id = case when t.asker = uid then t.asked else t.asker end
    where t.state <> 'open' or public.are_friends(t.asker, t.asked)), '[]'::jsonb);
end $$;

-- 7. Notifications ------------------------------------------------------------------------------------------
-- What happens above is written down here for the devices that asked to hear about it. supabase/functions/notify sends it.
-- None of this is reachable from outside except through the functions at the end of this part.

create schema if not exists push;
revoke all on schema push from public, anon, authenticated;
create table if not exists push.config (
  one         boolean primary key default true check (one),
  hook        text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),  -- how the sender proves it was called by this database
  url         text,   -- where the sender is
  api_key     text,   -- the publishable key, which the sender needs to call back
  public_key  text,   -- made by the sender the first time it runs
  private_key jsonb
);
insert into push.config default values on conflict do nothing;
create table if not exists push.devices (
  endpoint text primary key,
  user_id  uuid not null references auth.users (id) on delete cascade,
  p256dh   text not null,
  auth     text not null,
  seen     timestamptz not null default now()
);
create index if not exists devices_user on push.devices (user_id);
create table if not exists push.prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  muted   text[] not null default '{}',
  zone    text not null default 'America/New_York'
);
create table if not exists push.queue (
  id      bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind    text not null check (kind in ('friends', 'trades', 'groups', 'nights', 'test')),
  title   text not null,
  body    text not null default '',
  url     text not null default '',
  tag     text not null,
  made    timestamptz not null default now(),
  taken   timestamptz,
  tries   int not null default 0,
  sent    timestamptz
);
create index if not exists queue_waiting on push.queue (made) where sent is null;
create index if not exists queue_user on push.queue (user_id, made);
alter table public.playgroup_nights add column if not exists reminded timestamptz;

create or replace function push.name(who uuid) returns text language sql stable set search_path = '' as $$ select coalesce((select username from public.profiles where user_id = who), 'Someone') $$;
-- "2 Sol Ring, Opt and 3 more"
create or replace function push.cards(l jsonb) returns text language sql immutable set search_path = '' as $$
  select coalesce((select string_agg(case when (v ->> 'qty')::int > 1 then (v ->> 'qty') || ' ' else '' end || split_part(v ->> 'name', ' // ', 1), ', ' order by n) from jsonb_array_elements(l) with ordinality x(v, n) where n <= 3), 'nothing')
    || coalesce((select ' and ' || sum((v ->> 'qty')::int) || ' more' from jsonb_array_elements(l) with ordinality x(v, n) where n > 3 having count(*) > 0), '')
$$;
-- Calls the sender. If it can't be called, the message waits for the next look, every quarter of an hour.
create or replace function push.wake() returns void language plpgsql security definer set search_path = '' as $$
declare c push.config;
begin
  select * into c from push.config;
  if c.url is null or not exists (select 1 from pg_extension where extname = 'pg_net') then return; end if;
  execute 'select net.http_post(url := $1, body := $2, timeout_milliseconds := 30000)' using c.url, jsonb_build_object('hook', c.hook, 'key', c.api_key);
exception when others then raise warning 'Notifications: %', sqlerrm;
end $$;
-- Writes a message to everyone named who has a device and wants this kind. {when} becomes the time where they are.
-- The same thing twice in ten minutes is said once, and nobody gets more than 30 an hour.
create or replace function push.tell(who uuid[], what text, title text, body text, url text, tag text, at timestamptz default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into push.queue (user_id, kind, title, body, url, tag)
  select m.u, what, m.t, m.b, tell.url, tell.tag from (
    select u, left(tell.title, 120) as t, left(replace(tell.body, '{when}', coalesce(to_char(tell.at at time zone coalesce(p.zone, 'America/New_York'), 'FMDay, FMMon FMDD at FMHH12:MI AM'), '')), 300) as b
    from (select distinct unnest(who) as u) w left join push.prefs p on p.user_id = w.u
    where exists (select 1 from push.devices d where d.user_id = w.u) and not (what = any (coalesce(p.muted, '{}')))) m
  where not exists (select 1 from push.queue q where q.user_id = m.u and q.tag = tell.tag and q.title = m.t and q.body = m.b and q.made > now() - interval '10 minutes')
    and (select count(*) from push.queue q where q.user_id = m.u and q.made > now() - interval '1 hour') < 30;
  if found then perform push.wake(); end if;
end $$;

-- A message is never worth failing the thing it's about, so whatever goes wrong here is only noted.
create or replace function push.on_friend() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return null; end if;
  if new.accepted is null and tg_op = 'INSERT' then perform push.tell(array[new.asked], 'friends', push.name(new.asker) || ' wants to be friends', 'Open the app to answer.', 'account', 'friend-' || new.asker);
  elsif new.accepted is not null and tg_op = 'UPDATE' and old.accepted is null then perform push.tell(array[new.asker], 'friends', push.name(new.asked) || ' accepted your friend request', '', 'friend/' || push.name(new.asked), 'friend-' || new.asked); end if;
  return null;
exception when others then raise warning 'Notifications: %', sqlerrm; return null;
end $$;
create or replace function push.on_member() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or new.joined is not null then return null; end if;
  perform push.tell(array[new.user_id], 'groups', push.name(new.invited_by) || ' invited you to a playgroup', (select g.name from public.playgroups g where g.id = new.group_id), 'play', 'group-' || new.group_id);
  return null;
exception when others then raise warning 'Notifications: %', sqlerrm; return null;
end $$;
create or replace function push.on_night() returns trigger language plpgsql security definer set search_path = '' as $$
declare n public.playgroup_nights := case when tg_op = 'DELETE' then old else new end; uid uuid := auth.uid(); grp text; them uuid[]; spot text := coalesce(', ' || n.place, '');
begin
  if uid is null or n.starts < now() then return null; end if;
  select g.name into grp from public.playgroups g where g.id = n.group_id;
  if not found then return null; end if;  -- the whole group is going away
  select array_agg(m.user_id) into them from public.playgroup_members m where m.group_id = n.group_id and m.joined is not null and m.user_id <> uid;
  if tg_op = 'INSERT' then perform push.tell(them, 'nights', 'Game night: ' || grp, '{when}' || spot || '. ' || push.name(uid) || ' asks if you''re coming.', 'group/' || n.group_id, 'night-' || n.id, n.starts);
  elsif tg_op = 'DELETE' then perform push.tell(them, 'nights', 'Called off: ' || grp, 'The game night on {when} isn''t happening.', 'group/' || n.group_id, 'night-' || n.id, n.starts);
  elsif old.starts <> new.starts then perform push.tell(them, 'nights', 'New time: ' || grp, 'Game night is now {when}' || spot || '. Are you coming?', 'group/' || n.group_id, 'night-' || n.id, n.starts); end if;
  return null;
exception when others then raise warning 'Notifications: %', sqlerrm; return null;
end $$;
create or replace function push.on_trade() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return null; end if;
  if tg_op = 'INSERT' then perform push.tell(array[new.asked], 'trades', push.name(new.asker) || ' offers you a trade', 'You get ' || push.cards(new.gives) || '. You give ' || push.cards(new.gets) || '.', 'trades', 'trade-' || new.id);
  elsif new.state = 'done' and old.state = 'open' then perform push.tell(array[new.asker], 'trades', push.name(new.asked) || ' accepted your trade', 'You got ' || push.cards(new.gets) || '. You gave ' || push.cards(new.gives) || '.', 'trades', 'trade-' || new.id);
  -- Someone who suggests something else declines the first offer as well. Their suggestion says enough.
  elsif new.state = 'declined' and old.state = 'open' and not exists (select 1 from public.trades t where t.asker = new.asked and t.asked = new.asker and t.state = 'open' and t.sent > now() - interval '2 minutes') then
    perform push.tell(array[new.asker], 'trades', push.name(new.asked) || ' declined your trade', 'You offered ' || push.cards(new.gives) || ' for ' || push.cards(new.gets) || '.', 'trades', 'trade-' || new.id);
  end if;
  return null;
exception when others then raise warning 'Notifications: %', sqlerrm; return null;
end $$;
create or replace trigger push_friend after insert or update on public.friends for each row execute function push.on_friend();
create or replace trigger push_member after insert on public.playgroup_members for each row execute function push.on_member();
create or replace trigger push_night after insert or update or delete on public.playgroup_nights for each row execute function push.on_night();
create or replace trigger push_trade after insert or update on public.trades for each row execute function push.on_trade();

-- Every quarter of an hour: reminds people the day before, tries again what couldn't be sent, and forgets what's old.
create or replace function push.tick() returns void language plpgsql set search_path = '' as $$
declare n record;
begin
  -- A night planned at the last minute was just announced, so it needs no reminder.
  for n in update public.playgroup_nights set reminded = now() where reminded is null and starts between now() + interval '1 hour' and now() + interval '24 hours' and added < now() - interval '12 hours' returning * loop
    perform push.tell((select array_agg(m.user_id) from public.playgroup_members m where m.group_id = n.group_id and m.joined is not null and not exists (select 1 from public.playgroup_answers a where a.night_id = n.id and a.user_id = m.user_id and a.answer = 'no')),
      'nights', 'Reminder: ' || (select g.name from public.playgroups g where g.id = n.group_id), 'Game night is {when}' || coalesce(', ' || n.place, '') || '.', 'group/' || n.group_id, 'night-' || n.id, n.starts);
  end loop;
  delete from push.queue where made < now() - interval '2 days';
  delete from push.devices where seen < now() - interval '180 days';
  if exists (select 1 from push.queue where sent is null and tries < 4 and made > now() - interval '6 hours') then perform push.wake(); end if;
end $$;
create or replace function push.on_moved() returns trigger language plpgsql set search_path = '' as $$ begin new.reminded := null; return new; end $$;
create or replace trigger push_moved before update of starts on public.playgroup_nights for each row when (old.starts is distinct from new.starts) execute function push.on_moved();

-- For the app: this device, and what its owner wants to hear about.
create or replace function public.notice_settings() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  return jsonb_build_object('key', (select public_key from push.config), 'muted', coalesce((select to_jsonb(muted) from push.prefs where user_id = auth.uid()), '[]'), 'devices', (select count(*) from push.devices where user_id = auth.uid()));
end $$;
create or replace function public.save_device(endpoint text, p256dh text, auth text, zone text) returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not signed in'; end if;
  -- Only the services phones and browsers really use, so this can't be pointed at anything else.
  if length(endpoint) > 1000 or endpoint !~ '^https://([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)/' or p256dh !~ '^[A-Za-z0-9_-]{87}$' or save_device.auth !~ '^[A-Za-z0-9_-]{22}$' then raise exception 'This browser''s notifications aren''t supported.'; end if;
  insert into push.devices as d (endpoint, user_id, p256dh, auth) values (save_device.endpoint, uid, save_device.p256dh, save_device.auth) on conflict on constraint devices_pkey do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, seen = now();
  delete from push.devices d where d.user_id = uid and d.endpoint not in (select x.endpoint from push.devices x where x.user_id = uid order by x.seen desc limit 10);
  insert into push.prefs (user_id, zone) values (uid, case when exists (select 1 from pg_timezone_names z where z.name = save_device.zone) then save_device.zone else 'America/New_York' end) on conflict (user_id) do update set zone = excluded.zone;
end $$;
create or replace function public.drop_device(endpoint text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from push.devices d where d.endpoint = drop_device.endpoint and d.user_id = auth.uid();
end $$;
create or replace function public.mute_notices(kinds text[]) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  insert into push.prefs (user_id, muted) select auth.uid(), array(select distinct k from unnest(kinds) k where k in ('friends', 'trades', 'groups', 'nights') order by k) on conflict (user_id) do update set muted = excluded.muted;
end $$;
create or replace function public.test_notice() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  perform push.tell(array[auth.uid()], 'test', 'Notifications are working', 'Sent ' || to_char(now() at time zone coalesce((select zone from push.prefs where user_id = auth.uid()), 'America/New_York'), 'FMHH12:MI:SS AM') || '.', 'settings', 'test');
end $$;

-- For the sender, which has no account. Each checks the secret first.
create or replace function public.push_take(hook text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c push.config; res jsonb;
begin
  select * into c from push.config;
  if push_take.hook is distinct from c.hook then raise exception 'Not for visitors'; end if;
  with mine as (update push.queue set taken = now(), tries = tries + 1 where id in (
      select id from push.queue where sent is null and tries < 4 and made > now() - interval '6 hours' and (taken is null or taken < now() - interval '2 minutes') order by id limit 100 for update skip locked) returning *)
  select jsonb_agg(jsonb_build_object('id', q.id, 'endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth, 'message', jsonb_build_object('title', q.title, 'body', q.body, 'url', q.url, 'tag', q.tag)) order by q.id) into res from mine q join push.devices d on d.user_id = q.user_id;
  return jsonb_build_object('keys', case when c.private_key is not null then jsonb_build_object('publicKey', c.public_key, 'privateKey', c.private_key) end, 'jobs', coalesce(res, '[]'::jsonb));
end $$;
create or replace function public.push_setup(hook text, public_key text, private_key jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  if push_setup.hook is distinct from (select c.hook from push.config c) then raise exception 'Not for visitors'; end if;
  update push.config c set public_key = push_setup.public_key, private_key = push_setup.private_key where c.private_key is null;
end $$;
create or replace function public.push_done(hook text, sent bigint[], gone text[]) returns void language plpgsql security definer set search_path = '' as $$
begin
  if push_done.hook is distinct from (select c.hook from push.config c) then raise exception 'Not for visitors'; end if;
  update push.queue q set sent = now() where q.id = any (push_done.sent);
  delete from push.devices d where d.endpoint = any (push_done.gone);
end $$;
revoke all on all tables    in schema push from public, anon, authenticated;
revoke all on all functions in schema push from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then create extension if not exists pg_net; end if;
  if exists (select 1 from pg_extension where extname = 'pg_cron') or exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('notifications', '*/15 * * * *', 'select push.tick()');
  end if;
end $$;

-- 8. What else follows an account ---------------------------------------------------------------------------
-- Work in progress and choices: scans that haven't been added yet, the pick list in use, named versions of a deck, and a few settings.
-- These are simpler than cards. Each is one row, the last change wins, and nobody but their owner can reach them, through one function.

create table if not exists public.extras (
  user_id uuid    not null references auth.users (id) on delete cascade,
  kind    text    not null check (kind in ('scan', 'pick', 'version', 'pref')),
  id      text    not null check (char_length(id) between 1 and 80),
  data    jsonb   check (data is null or octet_length(data::text) < 400000),
  gone    boolean not null default false,
  how     text    check (how in ('added')),  -- a scan that's gone because it was added to the collection, not thrown away
  device  uuid    not null,
  rev     bigint  not null,
  primary key (user_id, kind, id)
);
create index if not exists extras_rev on public.extras (user_id, rev);
create sequence if not exists public.extras_rev_seq;
alter table public.extras enable row level security;

-- Takes what changed on a device, and answers with how each of those stands now and what changed elsewhere.
-- `items` is a list of {kind, id, data, gone, how, rev}, where rev is the version the change was made to, or 0 if the device never saw one.
create or replace function public.sync_extras(device uuid, items jsonb, after bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); it jsonb; cur public.extras; r bigint; is_gone boolean; echo jsonb := '[]'::jsonb; page jsonb; top bigint; n int;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if jsonb_array_length(items) > 500 then raise exception 'Too many changes at once'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 6));
  for it in select value from jsonb_array_elements(items) loop
    r := coalesce((it ->> 'rev')::bigint, 0); is_gone := coalesce((it ->> 'gone')::boolean, false);
    select * into cur from public.extras e where e.user_id = uid and e.kind = it ->> 'kind' and e.id = it ->> 'id';
    -- A scan that was dealt with on another device stays gone, unless this device knew that and brought it back.
    -- A device that never saw the current one, such as one that just signed in, takes it instead of replacing it.
    if not found or cur.rev = r or (cur.gone or r > 0) and not (cur.gone and cur.kind = 'scan') then
      if cur.id is null or cur.gone <> is_gone or cur.data is distinct from (case when is_gone then null else it -> 'data' end) then
        insert into public.extras (user_id, kind, id, data, gone, how, device, rev)
        values (uid, it ->> 'kind', it ->> 'id', case when is_gone then null else it -> 'data' end, is_gone, case when is_gone then it ->> 'how' end, sync_extras.device, nextval('public.extras_rev_seq'))
        on conflict (user_id, kind, id) do update set data = excluded.data, gone = excluded.gone, how = excluded.how, device = excluded.device, rev = excluded.rev
        returning * into cur;
      end if;
    end if;
    echo := echo || jsonb_build_object('kind', cur.kind, 'id', cur.id, 'data', cur.data, 'gone', cur.gone, 'how', cur.how, 'here', cur.device = sync_extras.device, 'rev', cur.rev);
  end loop;
  if (select count(*) from public.extras e where e.user_id = uid and not e.gone) > 10000 then raise exception 'There''s too much waiting in this account. Add or clear some scans.'; end if;
  -- A device that's starting fresh has no use for what's gone.
  select jsonb_agg(jsonb_build_object('kind', x.kind, 'id', x.id, 'data', x.data, 'gone', x.gone, 'rev', x.rev) order by x.rev), max(x.rev), count(*) into page, top, n
    from (select * from public.extras e where e.user_id = uid and e.rev > after and (after > 0 or not e.gone) order by e.rev limit 500) x;
  return jsonb_build_object('echo', echo, 'rows', coalesce(page, '[]'::jsonb), 'after', coalesce(top, after), 'more', n = 500);
end $$;

-- 9. A copy of everything, once a week ---------------------------------------------------------------------
-- Kept inside the database, for when something is deleted or damaged by mistake. A person's copies go with their account.
-- A playgroup's stay up to five weeks after it's deleted, so it can be brought back. Nobody can reach any of this through the app.
-- To bring something back, run one of these in the SQL Editor:
--   select id, taken, what, name from backup.copies order by taken desc;
--   select backup.bring_back(<id>);

create schema if not exists backup;
revoke all on schema backup from public, anon, authenticated;
create table if not exists backup.copies (
  id       bigint generated always as identity primary key,
  taken    timestamptz not null default now(),
  -- The last week it was looked at and found unchanged.
  still    timestamptz not null default now(),
  what     text not null check (what in ('person', 'group')),
  user_id  uuid references auth.users (id) on delete cascade,
  group_id uuid,
  name     text,
  mark     text not null,
  data     jsonb not null
);
create index if not exists copies_user  on backup.copies (user_id, taken desc);
create index if not exists copies_group on backup.copies (group_id, taken desc);
alter table backup.copies enable row level security;
create table if not exists backup.runs (at timestamptz primary key default now(), people int not null, groups int not null, saved int not null);
alter table backup.runs enable row level security;

create or replace function backup.person(uid uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'profile', (select to_jsonb(p) from public.profiles p where p.user_id = uid),
    'records', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'data', r.data, 'modified', r.modified) order by r.id) from public.records r where r.user_id = uid and not r.deleted), '[]'),
    'extras', coalesce((select jsonb_agg(jsonb_build_object('kind', e.kind, 'id', e.id, 'data', e.data) order by e.kind, e.id) from public.extras e where e.user_id = uid and not e.gone and e.kind in ('version', 'pref')), '[]'),
    'grants', coalesce((select jsonb_agg(to_jsonb(g) order by g.kind, g.target, g.friend) from public.grants g where g.user_id = uid), '[]'),
    'friends', coalesce((select jsonb_agg(to_jsonb(f) order by f.asker, f.asked) from public.friends f where uid in (f.asker, f.asked) and f.accepted is not null), '[]'))
$$;
create or replace function backup.playgroup(grp uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'group', (select to_jsonb(g) from public.playgroups g where g.id = grp),
    'members', coalesce((select jsonb_agg(to_jsonb(m) order by m.user_id) from public.playgroup_members m where m.group_id = grp), '[]'),
    'games', coalesce((select jsonb_agg(to_jsonb(g) order by g.id) from public.playgroup_games g where g.group_id = grp), '[]'),
    'seats', coalesce((select jsonb_agg(to_jsonb(s) order by s.game_id, s.seat) from public.playgroup_seats s join public.playgroup_games g on g.id = s.game_id where g.group_id = grp), '[]'),
    'nights', coalesce((select jsonb_agg(to_jsonb(n) order by n.id) from public.playgroup_nights n where n.group_id = grp and n.starts > now()), '[]'))
$$;

-- Something that hasn't changed isn't copied again. Five copies of each are kept.
create or replace function backup.take() returns int
language plpgsql set search_path = '' as $$
declare who uuid; it jsonb; m text; n_people int := 0; n_groups int := 0; n int := 0; last backup.copies; keep int := case when pg_database_size(current_database()) > 350000000 then 2 else 5 end;
begin
  perform pg_advisory_xact_lock(hashtextextended('backup', 7));
  for who in select id from auth.users loop
    it := backup.person(who); m := md5(it::text); n_people := n_people + 1; last := null;
    select * into last from backup.copies c where c.user_id = who order by c.taken desc, c.id desc limit 1;
    if last.mark = m then update backup.copies set still = now() where id = last.id;
    elsif last.id is not null or it ->> 'profile' is not null or it -> 'records' <> '[]' then
      insert into backup.copies (what, user_id, name, mark, data) values ('person', who, it -> 'profile' ->> 'username', m, it); n := n + 1;
    end if;
  end loop;
  for who in select id from public.playgroups loop
    it := backup.playgroup(who); m := md5(it::text); n_groups := n_groups + 1; last := null;
    select * into last from backup.copies c where c.group_id = who order by c.taken desc, c.id desc limit 1;
    if last.mark = m then update backup.copies set still = now() where id = last.id;
    else insert into backup.copies (what, group_id, name, mark, data) values ('group', who, it -> 'group' ->> 'name', m, it); n := n + 1;
    end if;
  end loop;
  delete from backup.copies c where c.id in (select x.id from (select y.id, row_number() over (partition by y.user_id, y.group_id order by y.taken desc, y.id desc) as k from backup.copies y) x where x.k > keep)
    or c.what = 'group' and c.still < now() - interval '35 days' and not exists (select 1 from public.playgroups g where g.id = c.group_id);
  insert into backup.runs (people, groups, saved) values (n_people, n_groups, n) on conflict (at) do nothing;
  delete from backup.runs where at < now() - interval '1 year';
  return n;
end $$;

-- Puts back what's missing. Whatever is there now stays as it is, so this can't undo anything newer.
create or replace function backup.bring_back(copy_id bigint) returns text
language plpgsql set search_path = '' as $$
declare c backup.copies; n int := 0; m int := 0;
begin
  select * into c from backup.copies where id = copy_id;
  if not found then return 'There''s no copy with that number.'; end if;
  if c.what = 'group' then
    insert into public.playgroups select (x).* from (select jsonb_populate_record(null::public.playgroups, c.data -> 'group' || jsonb_build_object('owner', (select u.id from auth.users u where u.id = (c.data -> 'group' ->> 'owner')::uuid))) as x) q on conflict do nothing;
    get diagnostics m = row_count;
    -- Someone who left on purpose isn't put back into a group that's still there.
    if m > 0 then insert into public.playgroup_members select (x).* from (select jsonb_populate_record(null::public.playgroup_members, v || jsonb_build_object('invited_by', null)) as x from jsonb_array_elements(c.data -> 'members') v) q where exists (select 1 from auth.users u where u.id = (x).user_id) on conflict do nothing; end if;
    insert into public.playgroup_games select (x).* from (select jsonb_populate_record(null::public.playgroup_games, v || jsonb_build_object('reporter', (select u.id from auth.users u where u.id = (v ->> 'reporter')::uuid))) as x from jsonb_array_elements(c.data -> 'games') v) q on conflict do nothing;
    get diagnostics n = row_count;
    insert into public.playgroup_seats select (x).* from (select jsonb_populate_record(null::public.playgroup_seats, v || jsonb_build_object('user_id', (select u.id from auth.users u where u.id = (v ->> 'user_id')::uuid))) as x from jsonb_array_elements(c.data -> 'seats') v) q
      where not exists (select 1 from public.playgroup_seats s where s.game_id = (x).game_id) on conflict do nothing;
    if m > 0 then insert into public.playgroup_nights select (x).* from (select jsonb_populate_record(null::public.playgroup_nights, v || jsonb_build_object('host', (select u.id from auth.users u where u.id = (v ->> 'host')::uuid))) as x from jsonb_array_elements(coalesce(c.data -> 'nights', '[]')) v) q where (x).starts > now() on conflict do nothing; end if;
    return format('Brought back %s games%s.', n, case when m > 0 then ' and the playgroup itself' else '' end);
  end if;
  perform pg_advisory_xact_lock(hashtextextended(c.user_id::text, 0));
  -- Each gets a new number, so every device hears about it.
  insert into public.records (user_id, id, kind, data, modified, rev)
  select c.user_id, (v ->> 'id')::uuid, v ->> 'kind', v -> 'data', (v ->> 'modified')::bigint, nextval('public.records_rev_seq') from jsonb_array_elements(c.data -> 'records') v
  on conflict (user_id, id) do update set data = excluded.data, kind = excluded.kind, deleted = false, modified = (extract(epoch from now()) * 1000)::bigint, rev = excluded.rev, received = now() where public.records.deleted;
  get diagnostics n = row_count;
  insert into public.extras (user_id, kind, id, data, device, rev) select c.user_id, v ->> 'kind', v ->> 'id', v -> 'data', gen_random_uuid(), nextval('public.extras_rev_seq') from jsonb_array_elements(c.data -> 'extras') v where v ->> 'kind' = 'version'
  on conflict (user_id, kind, id) do update set data = excluded.data, gone = false, how = null, device = excluded.device, rev = excluded.rev where public.extras.gone;
  return format('Brought back %s things.', n);
end $$;
revoke all on all tables    in schema backup from public, anon, authenticated;
revoke all on all functions in schema backup from public, anon, authenticated;

-- Sundays at 8:17 in the morning, UTC. Where the scheduler isn't available, take a copy by hand with: select backup.take();
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('weekly-backup', '17 8 * * 0', 'select backup.take()');
  end if;
end $$;

-- 10. Let users delete their own account and everything in it ------------------------------------------------

create or replace function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  -- A playgroup with nobody else in it goes too.
  delete from public.playgroups g where public.in_group(g.id, auth.uid()) and not exists (select 1 from public.playgroup_members m where m.group_id = g.id and m.joined is not null and m.user_id <> auth.uid());
  delete from auth.users where id = auth.uid();
end $$;

-- 11. Permissions --------------------------------------------------------------------------------------------

revoke all on public.records, public.shares, public.profiles, public.friends, public.blocks, public.grants,
  public.playgroups, public.playgroup_members, public.playgroup_games, public.playgroup_seats, public.extras,
  public.playgroup_nights, public.playgroup_answers, public.trades from anon, authenticated;
revoke all on sequence public.extras_rev_seq from anon, authenticated;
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
revoke execute on function public.make_group(text) from public, anon;
grant  execute on function public.make_group(text) to authenticated;
revoke execute on function public.rename_group(uuid, text) from public, anon;
grant  execute on function public.rename_group(uuid, text) to authenticated;
revoke execute on function public.my_groups() from public, anon;
grant  execute on function public.my_groups() to authenticated;
revoke execute on function public.open_group(uuid) from public, anon;
grant  execute on function public.open_group(uuid) to authenticated;
revoke execute on function public.invite_to_group(uuid, text[]) from public, anon;
grant  execute on function public.invite_to_group(uuid, text[]) to authenticated;
revoke execute on function public.answer_group(uuid, boolean) from public, anon;
grant  execute on function public.answer_group(uuid, boolean) to authenticated;
revoke execute on function public.join_group(text) from public, anon;
grant  execute on function public.join_group(text) to authenticated;
revoke execute on function public.renew_code(uuid) from public, anon;
grant  execute on function public.renew_code(uuid) to authenticated;
revoke execute on function public.leave_group(uuid) from public, anon;
grant  execute on function public.leave_group(uuid) to authenticated;
revoke execute on function public.remove_member(uuid, text) from public, anon;
grant  execute on function public.remove_member(uuid, text) to authenticated;
revoke execute on function public.hand_over_group(uuid, text) from public, anon;
grant  execute on function public.hand_over_group(uuid, text) to authenticated;
revoke execute on function public.delete_group(uuid) from public, anon;
grant  execute on function public.delete_group(uuid) to authenticated;
revoke execute on function public.report_game(uuid, uuid, jsonb) from public, anon;
grant  execute on function public.report_game(uuid, uuid, jsonb) to authenticated;
revoke execute on function public.drop_game(uuid) from public, anon;
grant  execute on function public.drop_game(uuid) to authenticated;
revoke execute on function public.peek_group(text) from public;
grant  execute on function public.peek_group(text) to anon, authenticated;
-- Only used inside the functions above.
revoke execute on function public.in_group(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.group_owner(uuid) from public, anon, authenticated;
revoke execute on function public.new_code() from public, anon, authenticated;
revoke execute on function public.sync_extras(uuid, jsonb, bigint) from public, anon;
grant  execute on function public.sync_extras(uuid, jsonb, bigint) to authenticated;
revoke execute on function public.plan_night(uuid, uuid, jsonb) from public, anon;
grant  execute on function public.plan_night(uuid, uuid, jsonb) to authenticated;
revoke execute on function public.answer_night(uuid, text) from public, anon;
grant  execute on function public.answer_night(uuid, text) to authenticated;
revoke execute on function public.drop_night(uuid) from public, anon;
grant  execute on function public.drop_night(uuid) to authenticated;
revoke execute on function public.group_nights(uuid) from public, anon;
grant  execute on function public.group_nights(uuid) to authenticated;
revoke execute on function public.my_nights() from public, anon;
grant  execute on function public.my_nights() to authenticated;
revoke execute on function public.offer_trade(uuid, text, jsonb, jsonb, jsonb, text) from public, anon;
grant  execute on function public.offer_trade(uuid, text, jsonb, jsonb, jsonb, text) to authenticated;
revoke execute on function public.answer_trade(uuid, boolean, jsonb) from public, anon;
grant  execute on function public.answer_trade(uuid, boolean, jsonb) to authenticated;
revoke execute on function public.withdraw_trade(uuid) from public, anon;
grant  execute on function public.withdraw_trade(uuid) to authenticated;
revoke execute on function public.my_trades() from public, anon;
grant  execute on function public.my_trades() to authenticated;
revoke execute on function public.trade_lines(jsonb) from public, anon, authenticated;
revoke execute on function public.trade_take(uuid, jsonb, jsonb, boolean) from public, anon, authenticated;
revoke execute on function public.trade_give(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.notice_settings() from public, anon;
grant  execute on function public.notice_settings() to authenticated;
revoke execute on function public.save_device(text, text, text, text) from public, anon;
grant  execute on function public.save_device(text, text, text, text) to authenticated;
revoke execute on function public.drop_device(text) from public, anon;
grant  execute on function public.drop_device(text) to authenticated;
revoke execute on function public.mute_notices(text[]) from public, anon;
grant  execute on function public.mute_notices(text[]) to authenticated;
revoke execute on function public.test_notice() from public, anon;
grant  execute on function public.test_notice() to authenticated;
-- The sender has no account. The secret is what lets it in.
revoke execute on function public.push_take(text) from public, authenticated;
grant  execute on function public.push_take(text) to anon;
revoke execute on function public.push_setup(text, text, jsonb) from public, authenticated;
grant  execute on function public.push_setup(text, text, jsonb) to anon;
revoke execute on function public.push_done(text, bigint[], text[]) from public, authenticated;
grant  execute on function public.push_done(text, bigint[], text[]) to anon;
