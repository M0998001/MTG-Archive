-- MTG Archive cloud setup.
-- Paste this whole file into Supabase > SQL Editor and press Run. It is safe to run again after an update.

-- 1. Everything a user logs: collection entries, binders and decks -----------------------------------------

create table if not exists public.records (
  user_id  uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  id       uuid   not null,
  kind     text   not null check (kind in ('entry', 'binder', 'deck')),
  data     jsonb,
  deleted  boolean not null default false,
  modified bigint not null,          -- when the user made the change, in milliseconds, from their device
  rev      bigint not null default 0, -- order in which the server received it
  primary key (user_id, id),
  constraint records_size check (data is null or octet_length(data::text) < 400000)
);
create index if not exists records_rev  on public.records (user_id, rev);
create index if not exists records_kind on public.records (user_id, kind) where not deleted;
create sequence if not exists public.records_rev_seq;

-- The newest edit wins, whichever device it came from. Each accepted change gets the next number,
-- so a device can ask for "everything after the last number I saw".
create or replace function public.stamp_record() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  if new.modified > now_ms + 300000 then new.modified := now_ms; end if;
  if tg_op = 'UPDATE' and new.modified <= old.modified then return null; end if;
  -- One writer per user at a time, so numbers become visible in order.
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  new.rev := nextval('public.records_rev_seq');
  return new;
end $$;

drop trigger if exists stamp_record on public.records;
create trigger stamp_record before insert or update on public.records
  for each row execute function public.stamp_record();

alter table public.records enable row level security;
drop policy if exists "Own records" on public.records;
create policy "Own records" on public.records for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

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

-- Anyone holding the link can read what it points to, and nothing else. Notes are never included.
create or replace function public.get_share(share_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.shares;
  result jsonb;
begin
  select * into s from public.shares where token = share_token;
  if not found then return null; end if;

  result := jsonb_build_object('kind', s.kind, 'owner', s.owner_name);

  if s.kind = 'deck' then
    return result || jsonb_build_object('deck', (
      select r.data - 'notes' from public.records r
      where r.user_id = s.user_id and r.id = s.target and r.kind = 'deck' and not r.deleted));
  end if;

  return result || jsonb_build_object(
    'binders', coalesce((
      select jsonb_agg(r.data) from public.records r
      where r.user_id = s.user_id and r.kind = 'binder' and not r.deleted
        and (s.kind = 'collection' or r.id = s.target)), '[]'::jsonb),
    'entries', coalesce((
      select jsonb_agg(r.data - 'note') from public.records r
      where r.user_id = s.user_id and r.kind = 'entry' and not r.deleted
        and (s.kind = 'collection' or r.data ->> 'binder' = s.target::text)), '[]'::jsonb));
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
grant select, insert, update, delete on public.records, public.shares to authenticated;
revoke all on sequence public.records_rev_seq from anon, authenticated;

revoke execute on function public.stamp_record()      from public, anon, authenticated;
revoke execute on function public.get_share(text)     from public;
revoke execute on function public.delete_account()    from public, anon;
grant  execute on function public.get_share(text)     to anon, authenticated;
grant  execute on function public.delete_account()    to authenticated;
