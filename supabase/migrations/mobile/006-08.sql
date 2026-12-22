-- 또또 006 앨범 · 8/18 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

drop policy if exists media_delete_pending on public.media;

create policy media_delete_pending on public.media
  for delete using (
    family_id = public.my_family_id() and uploaded_by = auth.uid()
    and vis = 'pending' and public.can_submit()
  );

create or replace function public.media_pending_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;                 -- 대시보드·백업 복원
  end if;
  if tg_op = 'INSERT' then
    if not public.can_upload() then
      new.vis := 'pending';     -- 관람자 사진은 앱이 뭘 보내든 승인 대기
      new.album_id := null;     -- 앨범은 부모가 정한다
    elsif new.vis = 'pending' then
      raise exception '승인 대기는 관람자가 올린 사진에만 씁니다.' using errcode = 'insufficient_privilege';
    end if;
    return new;
  end if;
  if new.vis is distinct from old.vis then
    if old.vis = 'pending' and not public.is_admin() then
      raise exception '관람자 사진 승인은 관리자만 할 수 있습니다.' using errcode = 'insufficient_privilege';
    end if;
    if new.vis = 'pending' then
      raise exception '승인 대기로 되돌릴 수 없습니다.' using errcode = 'insufficient_privilege';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists media_pending_guard_trg on public.media;

create trigger media_pending_guard_trg
  before insert or update on public.media
  for each row execute function public.media_pending_guard();

drop policy if exists family_media_insert on storage.objects;

create policy family_media_insert on storage.objects
  for insert with check (
    bucket_id = 'family-media'
    and (public.can_upload() or public.can_submit())
    and (storage.foldername(name))[1] = public.my_family_id()::text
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
