-- 또또 006 앨범 · 9/24 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

create trigger media_pending_guard_trg
  before insert or update on public.media
  for each row execute function public.media_pending_guard();

drop policy if exists family_media_insert on storage.objects;

create policy family_media_insert on storage.objects
  for insert with check (
    bucket_id = 'family-media'
    and (public.can_upload() or public.can_submit())
    and (storage.foldername(name))[1] = public.my_family_id()::text
    and public.family_storage_ok()
  );

create or replace function public.pending_info()
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('count',
    case when public.is_admin()
         then (select count(*) from public.media where family_id = public.my_family_id() and vis = 'pending')
         else 0 end);
$$;

create table if not exists public.toto_reply_log (
  id      bigserial primary key,
  user_id uuid not null,
  at      timestamptz not null default now()
);

create index if not exists toto_reply_log_user_at on public.toto_reply_log (user_id, at);

alter table public.toto_reply_log enable row level security;

revoke all on public.toto_reply_log from public;

do $trl$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.toto_reply_log from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on public.toto_reply_log from authenticated';
  end if;
end $trl$;

create or replace function public.toto_reply_left()
returns int
language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then 0 else greatest(0, 5 - (
    select count(*) from public.toto_reply_log
    where user_id = auth.uid()
      and at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul')
  ))::int end;
$$;

create or replace function public.toto_reply_take()
returns int
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_n   int;
begin
  if v_uid is null then return -1; end if;
  perform pg_advisory_xact_lock(hashtext('toto_reply:' || v_uid::text));
  select count(*) into v_n from public.toto_reply_log
   where user_id = v_uid
     and at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul');
  if v_n >= 5 then return -1; end if;
  insert into public.toto_reply_log (user_id) values (v_uid);
  delete from public.toto_reply_log where user_id = v_uid and at < now() - interval '31 days';
  return 4 - v_n;
end;
$$;

revoke execute on function public.toto_reply_left() from public;

revoke execute on function public.toto_reply_take() from public;

do $trg$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then   -- Supabase 기본 권한을 닫는다
    execute 'revoke execute on function public.toto_reply_left() from anon';
    execute 'revoke execute on function public.toto_reply_take() from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function public.toto_reply_left() to authenticated';
    execute 'grant execute on function public.toto_reply_take() to authenticated';
  end if;
end $trg$;

create table if not exists public.media_views (
  media_id uuid not null references public.media (id) on delete cascade,
  user_id  uuid not null,
  n        int  not null default 1,
  first_at timestamptz not null default now(),
  last_at  timestamptz not null default now(),
  primary key (media_id, user_id)
);

alter table public.media_views enable row level security;

revoke all on public.media_views from public;
