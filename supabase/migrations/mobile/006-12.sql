-- 또또 006 앨범 · 12/20 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

create or replace function public.usage_add(p_bytes bigint)
returns void
language plpgsql volatile security definer set search_path = public as $$
declare v_fam uuid := public.my_family_id();
begin
  if auth.uid() is null or v_fam is null or not public.can_view() then return; end if;
  if p_bytes is null or p_bytes <= 0 then return; end if;
  insert into public.usage_meter as u (family_id, cycle_start, bytes)
  values (v_fam, public.usage_cycle_start(), least(p_bytes, 524288000))   -- 한 번에 500MB 까지만
  on conflict (family_id, cycle_start) do update
    set bytes = u.bytes + excluded.bytes, updated_at = now();
end;
$$;

create or replace function public.usage_info()
returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.is_admin() then null else jsonb_build_object(
    'cycle_start', public.usage_cycle_start(),
    'bytes', coalesce((select u.bytes from public.usage_meter u
                        where u.family_id = public.my_family_id() and u.cycle_start = public.usage_cycle_start()), 0),
    'limit', 5368709120) end;
$$;

revoke execute on function public.usage_cycle_start() from public;

revoke execute on function public.usage_add(bigint) from public;

revoke execute on function public.usage_info() from public;

do $umg$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function public.usage_cycle_start() from anon';
    execute 'revoke execute on function public.usage_add(bigint) from anon';
    execute 'revoke execute on function public.usage_info() from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke execute on function public.usage_cycle_start() from authenticated';
    execute 'grant execute on function public.usage_add(bigint) to authenticated';
    execute 'grant execute on function public.usage_info() to authenticated';
  end if;
end $umg$;

create table if not exists public.push_subs (
  endpoint    text primary key check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  family_id   uuid not null,
  p256dh      text not null check (length(p256dh) between 40 and 200),
  auth        text not null check (length(auth) between 10 and 100),
  prefs       jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  last_ok     timestamptz
);

create index if not exists push_subs_family_idx on public.push_subs (family_id);

create table if not exists public.push_log (
  kind     text not null,
  ref      uuid not null,
  user_id  uuid,
  at       timestamptz not null default now(),
  primary key (kind, ref)
);

create index if not exists push_log_user_idx on public.push_log (user_id, kind, at desc);

alter table public.push_subs enable row level security;

alter table public.push_log  enable row level security;

revoke all on public.push_subs from public;

revoke all on public.push_log  from public;

do $psr$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.push_subs from anon';
    execute 'revoke all on public.push_log from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on public.push_subs from authenticated';
    execute 'revoke all on public.push_log from authenticated';
  end if;
end $psr$;

create table if not exists public.push_secret (
  id   boolean primary key default true check (id),
  hash text not null check (hash ~ '^[0-9a-f]{64}$')
);

alter table public.push_secret enable row level security;

revoke all on public.push_secret from public;

create or replace function public.push_from_server()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select s.hash = encode(sha256(convert_to(
             nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-toto-push', 'UTF8')), 'hex')
      from public.push_secret s), false);
$$;

revoke execute on function public.push_from_server() from public;
