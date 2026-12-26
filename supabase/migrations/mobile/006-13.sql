-- 또또 006 앨범 · 13/24 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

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

do $pss$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on public.push_secret from %I', r);
      execute format('revoke execute on function public.push_from_server() from %I', r);
    end if;
  end loop;
end $pss$;

create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_prefs jsonb default '{}'::jsonb)
returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare v_fam uuid := public.my_family_id();
begin
  if auth.uid() is null or v_fam is null or not public.can_view() then return false; end if;
  if coalesce(p_endpoint, '') !~ '^https://([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|android\.googleapis\.com|jmt17\.google\.com|push\.services\.mozilla\.com|notify\.windows\.com)/' then
    raise exception '이 브라우저의 알림 주소는 쓸 수 없어요.' using errcode = 'check_violation';
  end if;
  insert into public.push_subs as s (endpoint, user_id, family_id, p256dh, auth, prefs)
  values (p_endpoint, auth.uid(), v_fam, p_p256dh, p_auth, coalesce(p_prefs, '{}'::jsonb))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, family_id = excluded.family_id,
        p256dh = excluded.p256dh, auth = excluded.auth, prefs = excluded.prefs
    where s.user_id = auth.uid() or (s.p256dh = excluded.p256dh and s.auth = excluded.auth);
  if not found then return false; end if;
  delete from public.push_subs d
   where d.user_id = auth.uid()
     and d.endpoint not in (select x.endpoint from public.push_subs x where x.user_id = auth.uid()
                             order by x.created_at desc limit 10);
  return true;
end;
$$;

create or replace function public.push_unsubscribe(p_endpoint text)
returns void
language sql volatile security definer set search_path = public as $$
  delete from public.push_subs where endpoint = p_endpoint and user_id = auth.uid();
$$;
