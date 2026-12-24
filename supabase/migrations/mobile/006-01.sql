-- 또또 006 앨범 · 1/23 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

do $preflight$
begin
  if to_regclass('public.media') is null or to_regclass('public.families') is null then
    raise exception '먼저 schema.sql → schema-v2.sql → schema-v3.sql 을 실행하세요.';
  end if;
  if to_regprocedure('public.invite_code_exists(text)') is null then
    raise exception '먼저 migrations/004_security_fix.sql 을 실행하세요.';
  end if;
  if to_regprocedure('public.can_read_media_path(text)') is null then
    raise exception '먼저 migrations/005_storage_scope.sql 을 실행하세요.';
  end if;
end $preflight$;

alter table public.media add column if not exists tags text[] not null default '{}';

alter table public.media add column if not exists duration_sec numeric;

create index if not exists media_tags_idx on public.media using gin (tags);

alter table public.media add column if not exists gift_to uuid[];   -- 🎁 vis = 'gift' 일 때 볼 수 있는 사람들
do $checks$
begin
  if exists (select 1 from pg_constraint
              where conrelid = 'public.media'::regclass and conname = 'media_vis_check'
                and pg_get_constraintdef(oid) not like '%gift%') then
    alter table public.media drop constraint media_vis_check;
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.media'::regclass and conname = 'media_vis_check') then
    alter table public.media add constraint media_vis_check
      check (vis in ('public', 'private', 'parents', 'pending', 'gift')) not valid;
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.media'::regclass and conname = 'media_duration_sec_check') then
    alter table public.media add constraint media_duration_sec_check
      check (duration_sec is null or (duration_sec >= 0 and duration_sec <= 61)) not valid;
  end if;
end $checks$;

create or replace function public.media_size_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and new.bytes is not distinct from old.bytes
     and new.type  is not distinct from old.type then
    return new;
  end if;
  if new.bytes is not null
     and new.bytes > (case when new.type = 'video' then 104857600 else 20971520 end) then
    raise exception '파일이 너무 커요 (사진 20MB · 영상 100MB 까지): % bytes', new.bytes
      using errcode = 'check_violation', constraint = 'media_bytes_limit';
  end if;
  return new;
end;
$$;

drop trigger if exists media_size_guard_trg on public.media;

create trigger media_size_guard_trg
  before insert or update on public.media
  for each row execute function public.media_size_guard();
