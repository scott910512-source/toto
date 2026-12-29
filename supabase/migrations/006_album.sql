-- ============================================================================
--  006 · 가족 앨범 1차 (부모만 보기 · 원본은 부모만 · 초대 만료 · 영상)
--  ---------------------------------------------------------------------------
--  · 사진 공개 범위에 '부모만'(vis = 'parents') 을 더한다
--  · 원본 파일은 공개 범위와 상관없이 부모(admin·parent)만 받는다
--    (초대한 가족은 미리보기·썸네일만. 미리보기가 없는 옛 사진만 예외)
--  · 사진 고치기·지우기는 부모만 (친척·조부모 계정은 보기만)
--  · 차단(disabled)된 계정은 DB 에서도 아무것도 못 본다
--  · 초대코드에 만료일을 붙이고, 취소할 수 있게 한다
--  · 태그·영상 길이 칸, 사진 20MB·영상 100MB·60초 제한, 버킷 형식 제한
--  · 앱이 "006 이 적용됐나" 를 물어볼 수 있는 album_features()
--  · 총관리자(가족을 만든 사람)만 관리자·부모를 지정한다. 다른 관리자(예: 엄마)는
--    관람전용·가족으로만 승인·변경하고, 관리자·부모 계정은 건드리지 못한다
--
--  기존 테이블·사진·파일을 지우거나 바꾸지 않습니다. 여러 번 실행해도 안전합니다.
--  기존 사진의 공개 범위 기본값('public')도 그대로 둡니다 — '부모만' 기본은 앱이 넣습니다.
--  실행 순서: schema.sql → schema-v2.sql → schema-v3.sql → 004 → 005 → 이 파일
-- ============================================================================

-- 사전 점검 — 004·005 가 먼저 돌았는지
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

-- ────────────────────────────────────────────────────────────────────────────
-- 1. media 칸 추가 — 태그, 영상 길이
-- ────────────────────────────────────────────────────────────────────────────
alter table public.media add column if not exists tags text[] not null default '{}';
alter table public.media add column if not exists duration_sec numeric;

create index if not exists media_tags_idx on public.media using gin (tags);

-- ────────────────────────────────────────────────────────────────────────────
-- 2. 값 검사 — 새로 넣는 행만 검사한다 (NOT VALID: 옛 행은 그대로 둔다)
--    · 공개 범위: public · private · parents · pending(승인 대기) · gift(지정한 사람만, v9.22)
--    · 영상 길이: 61초 이하 (60초 영상의 반올림 여유)
-- ────────────────────────────────────────────────────────────────────────────
alter table public.media add column if not exists gift_to uuid[];   -- 🎁 vis = 'gift' 일 때 볼 수 있는 사람들
do $checks$
begin
  -- 'gift'·'pending'(관람자가 올려 관리자 승인을 기다리는 사진, 9장)을 나중에 더했다.
  -- 예전 006 으로 만든 제약에는 없으므로 그때만 다시 만든다 (행은 건드리지 않는다).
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

-- 크기 제한: 사진 20 MiB · 영상 100 MiB (bytes 는 원본 크기. 비어 있으면 통과)
-- 검사 제약이 아니라 트리거로 건다. 제약은 NOT VALID 여도 옛 행을 "고칠 때" 다시
-- 검사하므로, 예전에 올린 큰 사진에 좋아요·메모만 바꿔도 실패하게 된다.
-- 트리거는 새로 넣을 때와 크기·종류를 바꿀 때만 본다. 오류 코드는 같은 23514.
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

-- 파일 경로 위조 막기
--   예전에는 다른 집 부모가 media 행을 하나 만들면서 경로를 우리 집 파일로 적으면,
--   can_read_media_path() 가 그 행을 보고 우리 집 파일을 열어 주었다.
--   · 새로 넣는 행의 경로는 반드시 내 가족 폴더(<가족ID>/... 또는 desk:<가족ID>/...)
--   · 이미 있는 행의 경로는 바꿀 수 없다. 단 원본을 데스크탑으로 옮기는
--     '<x>' → 'desk:<x>' 와, 비어 있던 미리보기·썸네일을 내 가족 폴더로 채우는 것만 된다.
--   로그인 없이 돌리는 SQL(대시보드·백업 복원)은 건드리지 않는다.
create or replace function public.media_path_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  fam  text := public.my_family_id()::text;
  ok   boolean;
  col  text;
  oldv text;
  newv text;
begin
  if auth.uid() is null then
    return new;
  end if;
  if fam is null then
    raise exception '가족이 정해지지 않은 계정입니다.' using errcode = 'insufficient_privilege';
  end if;

  foreach col in array array['storage_path', 'preview_path', 'thumb_path'] loop
    newv := case col when 'storage_path' then new.storage_path
                     when 'preview_path' then new.preview_path
                     else new.thumb_path end;
    if tg_op = 'UPDATE' then
      oldv := case col when 'storage_path' then old.storage_path
                       when 'preview_path' then old.preview_path
                       else old.thumb_path end;
      continue when newv is not distinct from oldv;
      -- 원본을 데스크탑으로 옮기는 단계: 같은 키에 desk: 만 붙인다
      continue when col = 'storage_path' and oldv is not null and newv = 'desk:' || oldv;
      if oldv is not null then
        raise exception '사진의 파일 경로는 바꿀 수 없습니다 (%).', col
          using errcode = 'insufficient_privilege';
      end if;
    end if;
    continue when newv is null;
    ok := left(newv, length(fam) + 1) = fam || '/'
       or left(newv, length(fam) + 6) = 'desk:' || fam || '/';
    if not ok then
      raise exception '우리 가족 폴더가 아닌 경로입니다 (%).', col
        using errcode = 'insufficient_privilege';
    end if;
    -- 편지 사진 폴더는 사진 줄로 가리킬 수 없다 (거절할 때 남의 편지 사진이 지워지지 않게 · v9.13)
    if split_part(regexp_replace(newv, '^desk:', ''), '/', 2) = 'letters' then
      raise exception '편지 사진은 사진첩에 넣을 수 없습니다 (%).', col using errcode = 'insufficient_privilege';
    end if;
    -- 다른 사진 줄이 이미 쓰는 파일을 새 줄로 다시 가리킬 수 없다
    -- (부모만으로 바꾼 사진을 다른 부모가 '가족 공개' 줄로 다시 열어 버리는 것을 막는다)
    if exists (
      select 1 from public.media m
       where m.id is distinct from new.id
         and regexp_replace(newv, '^desk:', '') in (
               regexp_replace(coalesce(m.storage_path, ''), '^desk:', ''),
               regexp_replace(coalesce(m.preview_path, ''), '^desk:', ''),
               regexp_replace(coalesce(m.thumb_path, ''), '^desk:', ''))
    ) then
      raise exception '이미 다른 사진이 쓰고 있는 파일입니다 (%).', col
        using errcode = 'insufficient_privilege';
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists media_path_guard_trg on public.media;
create trigger media_path_guard_trg
  before insert or update on public.media
  for each row execute function public.media_path_guard();

-- ────────────────────────────────────────────────────────────────────────────
-- 2-b. 👶 여러 아이 (v9.0) — 한 사람이 여러 가족(아이)에 속한다. 가족마다 역할·승인이 따로.
--      profiles 의 family_id·role·approved·disabled 는 "지금 보고 있는 아이" 의 값이다
--      (그래서 RLS·권한 함수는 그대로). 전환은 switch_family 함수만 한다 (16장).
--      표는 아무도 직접 못 읽고 쓴다 — 함수만.
-- ────────────────────────────────────────────────────────────────────────────
create table if not exists public.family_members (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  family_id  uuid not null references public.families (id) on delete cascade,
  role       text not null default 'gallery_only',
  approved   boolean not null default false,
  disabled   boolean not null default false,
  joined_at  timestamptz not null default now(),
  primary key (user_id, family_id)
);
create index if not exists family_members_family_idx on public.family_members (family_id);
alter table public.family_members enable row level security;
revoke all on public.family_members from public;
do $fmr$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on public.family_members from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on public.family_members from authenticated'; end if;
end $fmr$;
-- 지금 있는 사람은 지금 가족 하나로 시작한다 (다시 실행하면 지금 값으로 맞춘다)
insert into public.family_members (user_id, family_id, role, approved, disabled)
select p.id, p.family_id, coalesce(p.role, 'gallery_only'), coalesce(p.approved, false), coalesce(p.disabled, false)
  from public.profiles p
 where p.family_id is not null and exists (select 1 from public.families f where f.id = p.family_id)
on conflict (user_id, family_id) do update
  set role = excluded.role, approved = excluded.approved, disabled = excluded.disabled;

-- 지금 가족의 값이 바뀌면(승인·역할·차단) 소속 목록에도 그대로 남긴다
create or replace function public.profile_member_sync()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.family_id is null or not exists (select 1 from public.families f where f.id = new.family_id) then return new; end if;
  insert into public.family_members (user_id, family_id, role, approved, disabled)
  values (new.id, new.family_id, coalesce(new.role, 'gallery_only'), coalesce(new.approved, false), coalesce(new.disabled, false))
  on conflict (user_id, family_id) do update
    set role = excluded.role, approved = excluded.approved, disabled = excluded.disabled;
  return new;
end;
$$;
drop trigger if exists profile_delete_guard_trg on public.profiles;
drop trigger if exists profile_member_sync_trg on public.profiles;
create trigger profile_member_sync_trg
  after insert or update of family_id, role, approved, disabled on public.profiles
  for each row execute function public.profile_member_sync();

-- ────────────────────────────────────────────────────────────────────────────
-- 3. 권한 헬퍼 — 차단(disabled)된 계정은 승인돼 있어도 막는다
--    (예전에는 앱 화면만 막고 DB 는 열려 있었다)
-- ────────────────────────────────────────────────────────────────────────────
create or replace function public.is_approved()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select approved and not coalesce(disabled, false)
                     from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.can_view()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select approved and not coalesce(disabled, false)
                     from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.can_upload()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select approved and not coalesce(disabled, false) and role in ('admin','parent')
                     from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select approved and not coalesce(disabled, false) and role = 'admin'
                     from public.profiles where id = auth.uid()), false);
$$;

-- 총관리자 = 가족을 만든 사람(families.created_by).
-- 만든 사람이 비어 있으면(옛 데이터·계정 삭제) 예전처럼 모든 관리자를 총관리자로 본다 — 잠기지 않게.
create or replace function public.is_family_owner()
returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() and coalesce(
    (select f.created_by is null or f.created_by = auth.uid()
       from public.families f where f.id = public.my_family_id()), false);
$$;

-- 앱이 계정 관리 화면에서 버튼을 고를 때 묻는다 (막는 건 아래 트리거)
create or replace function public.family_role_info()
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('owner', public.is_family_owner());
$$;

-- 본인이 차단을 스스로 풀지 못하게: 004 의 자기 강등 차단에 disabled 를 더한다
-- + 총관리자가 아닌 관리자는 관람전용·가족으로만 승인·변경한다
create or replace function public.guard_profile_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare admin_count int;
begin
  if auth.uid() is null then
    return new;
  end if;
  -- 👶 아이 전환(switch_family) — 소속 목록에 있는 값으로만 바꾼다
  if coalesce(current_setting('toto.switching', true), '') = 'on' and new.id = auth.uid() then
    return new;
  end if;

  if new.role is not distinct from old.role
     and new.approved is not distinct from old.approved
     and new.family_id is not distinct from old.family_id
     and new.disabled is not distinct from old.disabled then
    return new;
  end if;

  if not public.is_admin() then
    raise exception '권한은 관리자만 변경할 수 있습니다.';
  end if;

  if new.family_id is distinct from old.family_id then
    raise exception '소속 가족은 여기서 변경할 수 없습니다.';
  end if;

  if new.id <> auth.uid() and not public.is_family_owner() then
    if old.role in ('admin', 'parent') and coalesce(old.approved, false) then
      raise exception '관리자·부모 계정은 총관리자만 바꿀 수 있어요.';
    end if;
    if (new.role is distinct from old.role or (coalesce(new.approved, false) and not coalesce(old.approved, false)))
       and new.role not in ('family', 'gallery_only') then
      raise exception '관람전용·가족으로만 승인할 수 있어요. 관리자·부모 지정은 총관리자만 해요.';
    end if;
  end if;

  if new.id = auth.uid()
     and old.role = 'admin'
     and (new.role <> 'admin' or new.approved = false or coalesce(new.disabled, false)) then
    select count(*) into admin_count
      from public.family_members
     where family_id = old.family_id and role = 'admin' and approved
       and not disabled;
    if admin_count <= 1 then
      raise exception '마지막 관리자는 권한을 낮출 수 없습니다. 다른 관리자를 먼저 지정하세요.';
    end if;
  end if;

  return new;
end;
$$;

-- 공개 범위 규칙 하나 — 목록·파일·좋아요가 모두 이것을 쓴다
--   parents → 부모(admin·parent)만 · private·pending → 올린 사람 + admin · 그 밖(public) → 승인된 가족
--   🎁 gift → 부모 + 지정한 사람(gift_to)만. 모르는 값은 아무에게도 안 보인다
create or replace function public.can_see_media_vis(p_vis text, p_uploaded_by uuid, p_gift_to uuid[])
returns boolean
language sql stable set search_path = public as $$
  select public.can_view()
     and case coalesce(p_vis, 'public')
           when 'public'  then true
           when 'parents' then public.can_upload()
           when 'gift'    then public.can_upload() or coalesce(auth.uid() = any(p_gift_to), false)
           when 'private' then coalesce(p_uploaded_by = auth.uid(), false) or public.is_admin()
           when 'pending' then coalesce(p_uploaded_by = auth.uid(), false) or public.is_admin()
           else false
         end;
$$;
-- 예전 이름(값 둘)도 같은 규칙으로 — 지정 사진은 부모에게만 (넓어지지 않는다)
create or replace function public.can_see_media_vis(p_vis text, p_uploaded_by uuid)
returns boolean
language sql stable set search_path = public as $$
  select public.can_see_media_vis(p_vis, p_uploaded_by, null::uuid[]);
$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 4. media 권한 다시 세우기
-- ────────────────────────────────────────────────────────────────────────────
drop policy if exists media_select       on public.media;
drop policy if exists media_update_owner on public.media;
drop policy if exists media_delete_owner on public.media;

create policy media_select on public.media
  for select using (
    family_id = public.my_family_id()
    and public.can_see_media_vis(vis, uploaded_by, gift_to)
  );

-- 고치기·지우기: 부모만. 나만보기는 올린 사람·admin 만 (부모끼리도 못 본다).
create policy media_update_owner on public.media
  for update using (
    family_id = public.my_family_id() and public.can_upload()
    and (coalesce(vis, 'public') <> 'private' or uploaded_by = auth.uid() or public.is_admin())
  )
  with check (
    family_id = public.my_family_id() and public.can_upload()
    and (coalesce(vis, 'public') <> 'private' or uploaded_by = auth.uid() or public.is_admin())
  );

create policy media_delete_owner on public.media
  for delete using (
    family_id = public.my_family_id() and public.can_upload()
    and (coalesce(vis, 'public') <> 'private' or uploaded_by = auth.uid() or public.is_admin())
  );

-- 좋아요·즐겨찾기도 볼 수 없는 사진에는 못 누른다
create or replace function public.toggle_like(p_media uuid)
returns uuid[]
language plpgsql security definer set search_path = public as $$
declare v uuid[];
begin
  if not public.can_view() then raise exception '권한이 없습니다.'; end if;
  update public.media
     set liked_by = case
       when auth.uid() = any(coalesce(liked_by,'{}')) then array_remove(liked_by, auth.uid())
       else array_append(coalesce(liked_by,'{}'), auth.uid()) end
   where id = p_media and family_id = public.my_family_id()
     and public.can_see_media_vis(vis, uploaded_by, gift_to)
   returning liked_by into v;
  if v is null then raise exception '사진을 찾을 수 없습니다.'; end if;
  return v;
end; $$;

create or replace function public.toggle_favorite(p_media uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare v boolean;
begin
  if not public.can_view() then raise exception '권한이 없습니다.'; end if;
  update public.media set favorite = not favorite
   where id = p_media and family_id = public.my_family_id()
     and public.can_see_media_vis(vis, uploaded_by, gift_to)
   returning favorite into v;
  if v is null then raise exception '사진을 찾을 수 없습니다.'; end if;
  return v;
end; $$;

-- ────────────────────────────────────────────────────────────────────────────
-- 5. 파일(Storage) 권한 — 경로 하나를 읽어도 되는지
--    · 공개 범위 규칙은 목록과 같다 (parents 사진은 어떤 파일도 못 받는다)
--    · 원본(storage_path)은 부모만. 단 미리보기가 없는 옛 사진은 원본이
--      유일한 표시 파일이라 볼 수 있는 사람에게 연다.
-- ────────────────────────────────────────────────────────────────────────────
create or replace function public.can_read_media_path(p text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
      from public.media m
     where p in (m.storage_path, m.preview_path, m.thumb_path)
       and m.family_id = public.my_family_id()
       and public.can_see_media_vis(m.vis, m.uploaded_by, m.gift_to)
       and (
         p in (m.preview_path, m.thumb_path)
         -- 미리보기가 없는 옛 사진은 원본을 대신 보여 준다. 영상은 예외 — 영상 원본은
         -- 크고(전송량) 부모만 재생한다. 관람자는 첫 장면(미리보기)만 본다.
         or (nullif(m.preview_path, '') is null and m.type is distinct from 'video')
         or public.can_upload()
       )
  );
$$;

-- 005 의 Storage 정책을 다시 세운다.
--   "media 행이 가리키면 연다" 는 예외는 옛 경로(첫 폴더가 연도 네 자리)에만 쓴다.
--   새 경로는 첫 폴더가 우리 가족 ID 여야 한다 — media 행을 위조해도 남의 폴더는 안 열린다.
drop policy if exists family_media_select on storage.objects;
drop policy if exists family_media_update on storage.objects;
drop policy if exists family_media_delete on storage.objects;

create policy family_media_select on storage.objects
  for select using (
    bucket_id = 'family-media'
    and public.can_view()
    and (
      (
        (storage.foldername(name))[1] = public.my_family_id()::text
        -- 아직 media 행이 없는 업로드 직후 파일은 올린 사람(부모)에게만 열어둔다.
        and (
          public.can_read_media_path(name)
          or (owner = auth.uid() and public.can_upload())
          or public.is_admin()
        )
      )
      or (
        (storage.foldername(name))[1] ~ '^\d{4}$'
        and public.can_read_media_path(name)        -- 옛 경로
      )
    )
  );

create policy family_media_update on storage.objects
  for update using (
    bucket_id = 'family-media'
    and public.can_upload()
    and (
      (storage.foldername(name))[1] = public.my_family_id()::text
      or (
        (storage.foldername(name))[1] ~ '^\d{4}$'
        and public.is_my_family_media_path(name)
      )
    )
  );

-- 지우기: 올린 사람 · 우리 가족 admin · 그 사진을 볼 수 있는 부모
-- (부모가 다른 부모의 사진을 지울 때 파일이 찌꺼기로 남지 않게)
create policy family_media_delete on storage.objects
  for delete using (
    bucket_id = 'family-media'
    and (
      owner = auth.uid()
      or (
        (
          (storage.foldername(name))[1] = public.my_family_id()::text
          or (
            (storage.foldername(name))[1] ~ '^\d{4}$'
            and public.is_my_family_media_path(name)
          )
        )
        and (
          public.is_admin()
          or (public.can_upload() and public.can_read_media_path(name))
        )
      )
    )
  );

-- ────────────────────────────────────────────────────────────────────────────
-- 6. 버킷 제한 — 서버가 크기·형식을 한 번 더 막는다
--    버킷이나 칸이 없는 환경(검사용 DB 등)에서도 실패하지 않는다.
-- ────────────────────────────────────────────────────────────────────────────
do $bucket$
begin
  if to_regclass('storage.buckets') is not null
     and exists (select 1 from information_schema.columns
                  where table_schema = 'storage' and table_name = 'buckets'
                    and column_name = 'file_size_limit')
     and exists (select 1 from information_schema.columns
                  where table_schema = 'storage' and table_name = 'buckets'
                    and column_name = 'allowed_mime_types') then
    execute $u$
      update storage.buckets
         set file_size_limit = 104857600,
             allowed_mime_types = array['image/jpeg','image/png','image/heic','image/heif',
                                        'image/webp','video/mp4','video/quicktime']
       where id = 'family-media'
    $u$;
  end if;
end $bucket$;

-- ────────────────────────────────────────────────────────────────────────────
-- 7. 초대코드 만료 · 취소
--    만료일이 비어 있는 지금의 코드는 계속 유효하다 (갑자기 끊지 않는다).
-- ────────────────────────────────────────────────────────────────────────────
alter table public.families add column if not exists invite_expires_at timestamptz;

-- 🗄 v9.14 저장공간을 쓸 수 있는 가족인가. 초대코드 없이 누구나 새 가족을 만들 수 있어서,
--    모르는 사람이 우리 저장공간(무료 1GB)을 채울 수 있었다 → 새로 생긴 가족은 꺼진 채로 시작한다.
--    켜기(운영자만, SQL): update public.families set storage_ok = true where id = '…';
do $sok$ begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'families' and column_name = 'storage_ok') then
    alter table public.families add column storage_ok boolean not null default true;   -- 지금 있는 가족은 그대로
    alter table public.families alter column storage_ok set default false;
  end if;
end $sok$;
create or replace function public.family_storage_ok()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select storage_ok from public.families where id = public.my_family_id()), false);
$$;

create or replace function public.invite_code_exists(p_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.families
     where invite_code = upper(trim(coalesce(p_code, '')))
       and coalesce(trim(p_code), '') <> ''
       and (invite_expires_at is null or invite_expires_at > now())
  );
$$;

-- 004 와 같다. 만료된 코드도 "없는 코드" 로 보고 가입을 거부한다 (새 가족을 만들지 않는다).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  code   text := upper(trim(coalesce(new.raw_user_meta_data ->> 'invite_code', '')));
  nick   text := left(coalesce(nullif(trim(regexp_replace(new.raw_user_meta_data ->> 'display_name', '[[:cntrl:]]+', ' ', 'g')), ''), split_part(new.email, '@', 1)), 30);
  fid    uuid;
  is_new boolean := false;
begin
  if code <> '' then
    select id into fid from public.families
     where invite_code = code
       and (invite_expires_at is null or invite_expires_at > now());
    if fid is null then
      raise exception '초대코드를 찾을 수 없습니다: %', code
        using errcode = 'check_violation';
    end if;
  else
    insert into public.families (name, invite_code, baby, created_by, storage_ok)
    values (nick || '네', public.gen_invite_code(), '{}'::jsonb, new.id, not exists (select 1 from public.families))
    returning id into fid;
    is_new := true;
  end if;

  insert into public.profiles (id, email, display_name, role, approved, family_id)
  values (
    new.id, new.email, nick,
    case when is_new then 'admin' else 'gallery_only' end,
    is_new,
    fid
  )
  on conflict (id) do update set family_id = excluded.family_id;

  return new;
end;
$$;

-- 가족 정보 중 admin 만 바꿀 수 있는 것
--   families_update 정책은 부모(parent)에게도 열려 있다(아기 정보 수정용).
--   · baby.desk (데스크탑 저장소 주소): 부모가 이걸 바깥 주소로 바꾸면 가족 모두의
--     로그인 토큰이 그 주소로 간다 → admin 만
--   · 초대코드·만료일: RPC(reset_invite_code·revoke_invite)를 거치지 않고 직접
--     바꾸는 것도 admin 만
create or replace function public.guard_family_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if not old.storage_ok and length(new.baby::text) > 100000 then
    raise exception '이 수첩에는 더 적을 수 없어요.' using errcode = 'insufficient_privilege';
  end if;
  if new.storage_ok is distinct from old.storage_ok then
    raise exception '저장공간은 운영자만 켤 수 있습니다.' using errcode = 'insufficient_privilege';
  end if;
  if (new.baby -> 'desk') is distinct from (old.baby -> 'desk')
     or new.invite_code is distinct from old.invite_code
     or new.invite_expires_at is distinct from old.invite_expires_at
     or new.created_by is distinct from old.created_by then
    if not public.is_admin() or old.id is distinct from public.my_family_id() then
      raise exception '이 항목은 관리자만 바꿀 수 있습니다.' using errcode = 'insufficient_privilege';
    end if;
    -- 총관리자 자리는 지금 총관리자만 넘긴다 (다른 관리자가 자기 이름으로 바꾸지 못하게, v9.8)
    if new.created_by is distinct from old.created_by and not public.is_family_owner() then
      raise exception '총관리자는 지금 총관리자만 바꿀 수 있어요.' using errcode = 'insufficient_privilege';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_family_update_trg on public.families;
create trigger guard_family_update_trg
  before update on public.families
  for each row execute function public.guard_family_update();

-- 부모에게 보여주는 코드도 만료됐으면 숨긴다
create or replace function public.my_invite_code()
returns text
language sql stable security definer set search_path = public as $$
  select case when public.can_upload()
         then (select invite_code from public.families
                where id = public.my_family_id()
                  and (invite_expires_at is null or invite_expires_at > now()))
         else null end;
$$;

-- 새 코드 + 만료일 (기본 7일, 1~30일). admin 만. 인자 없이 부르던 예전 앱도 그대로 된다.
drop function if exists public.reset_invite_code();
create or replace function public.reset_invite_code(p_days int default 7)
returns text
language plpgsql security definer set search_path = public as $$
declare
  c text;
  d int := least(greatest(coalesce(p_days, 7), 1), 30);
begin
  if not public.is_admin() then
    raise exception '관리자만 초대코드를 바꿀 수 있습니다.' using errcode = 'insufficient_privilege';
  end if;
  c := public.gen_invite_code();
  update public.families
     set invite_code = c,
         invite_expires_at = now() + make_interval(days => d)
   where id = public.my_family_id();
  return c;
end; $$;

-- 초대 취소: 코드를 없앤다. admin 만.
create or replace function public.revoke_invite()
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception '관리자만 초대를 취소할 수 있습니다.' using errcode = 'insufficient_privilege';
  end if;
  update public.families
     set invite_code = null, invite_expires_at = null
   where id = public.my_family_id();
  return found;
end; $$;

-- 지금 코드와 만료일 {code, expires_at}. admin 이 아니면 null.
create or replace function public.invite_info()
returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin()
         then (select jsonb_build_object('code', invite_code, 'expires_at', invite_expires_at)
                 from public.families where id = public.my_family_id())
         else null end;
$$;

-- 승인 전·차단된 계정은 가족 정보(초대코드·아기 정보·저장소 주소)를 읽지 못한다
drop policy if exists families_select on public.families;
create policy families_select on public.families
  for select using (id = public.my_family_id() and public.can_view());

-- ────────────────────────────────────────────────────────────────────────────
-- 8. 기능 확인 — 앱은 이것이 있을 때만 부모만·태그·영상 길이·초대 만료를 쓴다
-- ────────────────────────────────────────────────────────────────────────────
-- ────────────────────────────────────────────────────────────────────────────
-- 9. 관람자(가족·관람전용)도 사진을 올린다 — 관리자가 승인해야 가족에게 보인다
--    · 관람자가 올린 사진은 무조건 vis = 'pending' (트리거가 강제한다. 앱이 뭘 보내든)
--    · pending 은 올린 사람과 admin 만 본다 (위 can_see_media_vis)
--    · 승인 = admin 이 공개 범위를 public·parents 로 바꾸는 것. 거절 = 지우기
--    · 원본 파일은 여전히 부모만 받는다 (can_read_media_path 그대로)
-- ────────────────────────────────────────────────────────────────────────────
create or replace function public.can_submit()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select approved and not coalesce(disabled, false) and role in ('family','gallery_only')
                     from public.profiles where id = auth.uid()), false);
$$;

drop policy if exists media_insert on public.media;
create policy media_insert on public.media
  for insert with check (
    family_id = public.my_family_id() and uploaded_by = auth.uid()
    and (public.can_upload() or (public.can_submit() and vis = 'pending'))
  );

-- 관람자는 승인 전의 자기 사진만 지울 수 있다 (올리기 취소)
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

-- 파일 올리기: 부모 + 관람자. 여전히 우리 가족 폴더에만
drop policy if exists family_media_insert on storage.objects;
create policy family_media_insert on storage.objects
  for insert with check (
    bucket_id = 'family-media'
    and (public.can_upload() or public.can_submit())
    and (storage.foldername(name))[1] = public.my_family_id()::text
    and public.family_storage_ok()
  );

-- 관리자에게 "승인 기다리는 사진 N장". 관리자가 아니면 0
create or replace function public.pending_info()
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('count',
    case when public.is_admin()
         then (select count(*) from public.media where family_id = public.my_family_id() and vis = 'pending')
         else 0 end);
$$;

-- ============================================================================
-- 10. 🍼 또또 자동 답장 — 한 사람(아이디)당 하루 5번까지 (한국 날짜 기준)
--     Edge Function toto-reply 가 Gemini 를 부르기 직전에 toto_reply_take() 로
--     한 칸을 쓴다. 표는 아무도 직접 읽고 쓰지 못하고(정책 없음), 아래 두 함수만
--     자기 것(auth.uid())을 센다 → 앱이나 API 로 기록을 지워 늘릴 수 없다.
--     편지를 지워도 오늘 쓴 횟수는 그대로다.
-- ============================================================================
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

-- 오늘 남은 횟수 (0~5)
create or replace function public.toto_reply_left()
returns int
language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then 0 else greatest(0, 5 - (
    select count(*) from public.toto_reply_log
    where user_id = auth.uid()
      and at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul')
  ))::int end;
$$;

-- 한 칸 쓰기: 쓰고 남은 횟수(0~4), 다 썼으면 -1
create or replace function public.toto_reply_take()
returns int
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_n   int;
begin
  if v_uid is null then return -1; end if;
  -- 같은 사람이 동시에 여러 번 불러도 5번을 넘지 않게 줄을 세운다
  perform pg_advisory_xact_lock(hashtext('toto_reply:' || v_uid::text));
  select count(*) into v_n from public.toto_reply_log
   where user_id = v_uid
     and at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul');
  if v_n >= 5 then return -1; end if;
  insert into public.toto_reply_log (user_id) values (v_uid);
  -- 오래된 기록은 정리 (한 달 넘은 것)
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

-- ============================================================================
-- 11. 👀 사진 조회수 — 누가 어떤 사진을 몇 번 봤나 (관리자만 본다)
--     사진을 열 때 앱이 media_view(id) 를 부른다. 볼 수 있는 사진만 센다.
--     같은 사람이 10분 안에 다시 열면(넘겨 보기·되돌아오기) 한 번으로 친다.
--     표는 아무도 직접 읽고 쓰지 못한다(정책 없음) — 두 함수만 쓴다.
-- ============================================================================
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
do $mvr$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.media_views from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on public.media_views from authenticated';
  end if;
end $mvr$;

create or replace function public.media_view(p_media uuid)
returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.can_view() then return; end if;
  -- 우리 가족 사진이고, 내가 볼 수 있는 공개 범위일 때만 센다
  if not exists (select 1 from public.media m
                  where m.id = p_media
                    and m.family_id = public.my_family_id()
                    and public.can_see_media_vis(m.vis, m.uploaded_by, m.gift_to)) then
    return;
  end if;
  insert into public.media_views as v (media_id, user_id) values (p_media, auth.uid())
  on conflict (media_id, user_id) do update
    set n = v.n + case when v.last_at < now() - interval '10 minutes' then 1 else 0 end,
        last_at = now();
end;
$$;

-- 관리자만: 이 사진을 누가 몇 번 봤나 → {"total": 4, "people": [{"name":"할머니","n":3,"last_at":"…"}, …]}
create or replace function public.media_view_stats(p_media uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.is_admin()
              or not exists (select 1 from public.media m where m.id = p_media and m.family_id = public.my_family_id())
         then null
         else jsonb_build_object(
           'total', coalesce((select sum(v.n) from public.media_views v where v.media_id = p_media), 0),
           'people', coalesce((
             select jsonb_agg(jsonb_build_object('name', coalesce(p.display_name, '이름없음'), 'n', v.n, 'last_at', v.last_at)
                              order by v.n desc, v.last_at desc)
               from public.media_views v
               left join public.profiles p on p.id = v.user_id
              where v.media_id = p_media), '[]'::jsonb))
         end;
$$;

revoke execute on function public.media_view(uuid) from public;
revoke execute on function public.media_view_stats(uuid) from public;
do $mvg$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then   -- Supabase 기본 권한을 닫는다
    execute 'revoke execute on function public.media_view(uuid) from anon';
    execute 'revoke execute on function public.media_view_stats(uuid) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function public.media_view(uuid) to authenticated';
    execute 'grant execute on function public.media_view_stats(uuid) to authenticated';
  end if;
end $mvg$;

-- ============================================================================
-- 12. 💬 사진 댓글 — 그 사진을 볼 수 있는 가족이면 누구나 단다
--     · 읽기·쓰기: 우리 가족이고, 그 사진의 공개 범위로 볼 수 있을 때만
--     · 쓴 사람·이름·가족·시각은 DB 가 정한다 (앱이 보낸 값은 덮어쓴다)
--     · 고치기: 쓴 사람만 (내용만) · 지우기: 쓴 사람 또는 관리자
--     · 길이 1~500자
-- ============================================================================
create table if not exists public.media_comments (
  id          uuid primary key default gen_random_uuid(),
  media_id    uuid not null references public.media (id) on delete cascade,
  family_id   uuid,
  user_id     uuid,
  author_name text,
  body        text not null check (char_length(btrim(body)) between 1 and 500),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz
);
create index if not exists media_comments_media_idx on public.media_comments (media_id, created_at);
-- ↩️ v9.21 답글: 어느 댓글에 단 것인지. 원래 댓글을 지우면 답글도 함께 지운다
--    (답글만 남으면 "누구에게 쓴 것인지" 가 사라져 다른 친척에게 보일 수 있다)
alter table public.media_comments add column if not exists reply_to uuid references public.media_comments (id) on delete cascade;
create index if not exists media_comments_reply_idx on public.media_comments (reply_to) where reply_to is not null;
alter table public.media_comments enable row level security;

create or replace function public.media_comment_guard()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;    -- 대시보드·복원
  if tg_op = 'INSERT' then
    new.user_id     := auth.uid();
    new.family_id   := public.my_family_id();
    new.author_name := coalesce((select display_name from public.profiles where id = auth.uid()), '가족');
    new.created_at  := now();
    new.updated_at  := null;
    -- 답글은 같은 사진의, 내가 볼 수 있는 댓글에만
    if new.reply_to is not null and not exists (
         select 1 from public.media_comments c
          where c.id = new.reply_to and c.media_id = new.media_id and c.family_id = new.family_id
            and public.can_see_comment(c.media_id, c.user_id, c.family_id, c.reply_to)) then
      raise exception '답글을 달 댓글을 찾을 수 없습니다.' using errcode = 'insufficient_privilege';
    end if;
  else
    -- 내용 말고는 못 바꾼다
    new.id := old.id; new.media_id := old.media_id; new.family_id := old.family_id;
    new.user_id := old.user_id; new.author_name := old.author_name; new.created_at := old.created_at;
    new.reply_to := old.reply_to;
    new.updated_at := now();
  end if;
  new.body := btrim(new.body);
  return new;
end;
$$;
drop trigger if exists media_comment_guard on public.media_comments;
create trigger media_comment_guard before insert or update on public.media_comments
  for each row execute function public.media_comment_guard();

-- 이 사진을 내가 볼 수 있나 (댓글 정책이 같이 쓴다)
create or replace function public.can_see_media(p_media uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_view() and exists (
    select 1 from public.media m
     where m.id = p_media
       and m.family_id = public.my_family_id()
       and public.can_see_media_vis(m.vis, m.uploaded_by, m.gift_to));
$$;

-- 🙈 v9.18 친척끼리는 서로의 댓글을 볼 수 없다. 보이는 것:
--    엄마·아빠(관리자·부모)는 전부 · 친척은 자기 댓글, 엄마·아빠 댓글, 자기가 올린 사진에 달린 댓글
--    답글은 더 좁다: 쓴 사람 · 엄마·아빠 · 그 댓글을 쓴 사람만 (사진 올린 친척도 못 본다)
create or replace function public.can_see_comment(p_media uuid, p_author uuid, p_fam uuid, p_reply_to uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    p_author = auth.uid()
    or public.can_upload()
    or case when p_reply_to is not null then
         exists (select 1 from public.media_comments c where c.id = p_reply_to and c.user_id = auth.uid())
       else
         exists (select 1 from public.family_members a
                  where a.user_id = p_author and a.family_id = p_fam and a.approved and not a.disabled and a.role in ('admin', 'parent'))
         or exists (select 1 from public.media m where m.id = p_media and m.uploaded_by = auth.uid())
       end, false);
$$;
drop policy if exists media_comments_select on public.media_comments;
drop policy if exists media_comments_insert on public.media_comments;
drop policy if exists media_comments_update on public.media_comments;
drop policy if exists media_comments_delete on public.media_comments;
create policy media_comments_select on public.media_comments
  for select using (public.can_see_media(media_id) and public.can_see_comment(media_id, user_id, family_id, reply_to));
drop function if exists public.can_see_comment(uuid, uuid, uuid);   -- 답글이 없던 때의 판
create policy media_comments_insert on public.media_comments
  for insert with check (public.can_see_media(media_id));
create policy media_comments_update on public.media_comments
  for update using (user_id = auth.uid() and public.can_see_media(media_id))
  with check (user_id = auth.uid());
create policy media_comments_delete on public.media_comments
  for delete using (
    public.can_see_media(media_id)
    and (user_id = auth.uid() or public.is_admin()));

-- ❤️ 좋아요 누른 사람 이름 — 관리자만 (화면에는 다른 가족에게 숫자만 보인다)
create or replace function public.media_like_names(p_media uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.is_admin() or not public.can_see_media(p_media) then null
         else coalesce((
           select jsonb_agg(coalesce(nullif(p.display_name, ''), '이름없음') order by l.ord)
             from public.media m
             cross join lateral unnest(coalesce(m.liked_by, '{}')) with ordinality l(uid, ord)
             left join public.profiles p on p.id = l.uid
            where m.id = p_media), '[]'::jsonb) end;
$$;
revoke all on public.media_comments from public;
revoke execute on function public.media_like_names(uuid) from public;
revoke execute on function public.can_see_media(uuid) from public;
do $mcg$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.media_comments from anon';
    execute 'revoke execute on function public.media_like_names(uuid) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant select, insert, update, delete on public.media_comments to authenticated';
    execute 'grant execute on function public.can_see_media(uuid) to authenticated';
    execute 'grant execute on function public.media_like_names(uuid) to authenticated';
  end if;
end $mcg$;

-- ============================================================================
-- 13. 📊 Supabase 전송량(Egress) 추정 — 앱이 사진·영상을 받을 때마다 크기를 더한다
--     Supabase 는 브라우저에 실제 전송량을 알려 주지 않는다. 그래서 앱이 받은
--     썸네일·미리보기·원본의 크기를 세어 가족별 · 청구 주기별로 모은다 (추정치).
--     청구 주기 시작일은 아기 설정 billingDay (기본 20일).
--     표는 직접 읽고 쓸 수 없고, 더하기(usage_add)와 보기(usage_info, 관리자)만 된다.
-- ============================================================================
create table if not exists public.usage_meter (
  family_id   uuid not null,
  cycle_start date not null,
  bytes       bigint not null default 0,
  updated_at  timestamptz not null default now(),
  primary key (family_id, cycle_start)
);
alter table public.usage_meter enable row level security;
revoke all on public.usage_meter from public;
do $umr$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.usage_meter from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on public.usage_meter from authenticated';
  end if;
end $umr$;

-- 우리 가족의 지금 청구 주기 시작일 (한국 날짜)
create or replace function public.usage_cycle_start()
returns date
language sql stable security definer set search_path = public as $$
  with d as (
    select least(28, greatest(1, coalesce(
             (select case when (f.baby ->> 'billingDay') ~ '^\d{1,2}$' then (f.baby ->> 'billingDay')::int end
                from public.families f where f.id = public.my_family_id()), 20))) as day,
           (now() at time zone 'Asia/Seoul')::date as today
  )
  select case when extract(day from today)::int >= day
              then (date_trunc('month', today) + (day - 1) * interval '1 day')::date
              else (date_trunc('month', today) - interval '1 month' + (day - 1) * interval '1 day')::date end
    from d;
$$;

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

-- 관리자만: {"cycle_start": "2026-12-20", "bytes": 123, "limit": 5368709120}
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
  -- Supabase 는 새 함수를 anon·authenticated 에 기본으로 열어 둔다 → 직접 닫는다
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

-- ============================================================================
-- 14. 📣 새 소식 알림 (웹 푸시) — 새 사진 · 댓글 · 편지
--     기기마다 알림 구독(push_subs)을 남기고, 글을 올린 사람이 Edge Function
--     "toto-push" 를 부르면 함수가 push_claim 으로 받을 사람을 묻는다.
--     · 받을 사람은 DB 가 정한다: 그 사진·편지를 볼 수 있는 같은 가족만,
--       올린 사람 본인은 빼고, 그 사람이 끈 종류는 빼고.
--     · 같은 글로 두 번 알리지 않는다 (push_log). 30분 지난 글은 안 알린다.
--     · 사진은 한 사람이 2분에 한 번만 (여러 장 올려도 알림 하나).
--     · 표는 직접 읽거나 쓸 수 없다. 아래 함수로만.
--     · 구독 주소(endpoint)는 알림 서버 주소라, 앱 비밀 키(VAPID) 없이는 보낼 수 없다.
-- ============================================================================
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

-- 🔐 v9.7: 받을 기기의 주소·열쇠를 꺼내는 함수(push_claim)와 지우는 함수(push_gone)는
--    알림 함수(toto-push)만 부를 수 있다. 함수가 비밀값 PUSH_DB_KEY 를 x-toto-push 헤더로
--    보내고, DB 는 그 sha256 만 갖고 견준다. 열쇠가 등록돼 있지 않으면 닫힌다.
--    등록: insert into public.push_secret (hash) values (encode(sha256(convert_to('<PUSH_DB_KEY>','UTF8')),'hex'))
--          on conflict (id) do update set hash = excluded.hash;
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

-- 이 기기 알림 켜기 · 종류 고르기 (prefs: {"media":false} 처럼 끈 것만)
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_prefs jsonb default '{}'::jsonb)
returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare v_fam uuid := public.my_family_id();
begin
  if auth.uid() is null or v_fam is null or not public.can_view() then return false; end if;
  -- 진짜 알림 서버(애플·구글·모질라·MS)만 — 아무 주소나 적어 알림 함수가 그리로 보내게 하지 못하게 (v9.14)
  if coalesce(p_endpoint, '') !~ '^https://([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|android\.googleapis\.com|jmt17\.google\.com|push\.services\.mozilla\.com|notify\.windows\.com)/' then
    raise exception '이 브라우저의 알림 주소는 쓸 수 없어요.' using errcode = 'check_violation';
  end if;
  insert into public.push_subs as s (endpoint, user_id, family_id, p256dh, auth, prefs)
  values (p_endpoint, auth.uid(), v_fam, p_p256dh, p_auth, coalesce(p_prefs, '{}'::jsonb))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, family_id = excluded.family_id,
        p256dh = excluded.p256dh, auth = excluded.auth, prefs = excluded.prefs
    -- 남의 기기 주소를 알아도 가져갈 수 없다. 같은 폰에서 계정만 바꾼 때는 열쇠가 같다
    where s.user_id = auth.uid() or (s.p256dh = excluded.p256dh and s.auth = excluded.auth);
  if not found then return false; end if;
  -- 한 사람 기기는 10대까지 (오래된 것부터 정리)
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

-- 이 기기가 켜져 있나 → 켜져 있으면 prefs, 아니면 null
create or replace function public.push_mine(p_endpoint text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select s.prefs from public.push_subs s where s.endpoint = p_endpoint and s.user_id = auth.uid();
$$;

-- 받을 사람이 이 글을 볼 수 있나 (can_see_media_vis 의 '다른 사람' 판)
create or replace function public.push_can_see(p_target uuid, p_fam uuid, p_vis text, p_owner uuid, p_gift_to uuid[])
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    -- 👶 v9.0: 지금 보는 아이가 아니어도 그 가족 소속이면 받는다 (가족마다 역할로)
    select m.approved and not m.disabled
       and case coalesce(p_vis, 'public')
             when 'parents' then m.role in ('admin', 'parent')
             when 'private' then m.user_id = p_owner or m.role = 'admin'
             when 'pending' then m.user_id = p_owner or m.role = 'admin'
             when 'gift' then m.role in ('admin', 'parent') or coalesce(m.user_id = any(p_gift_to), false)
             when 'public' then true
             else false end
      from public.family_members m where m.user_id = p_target and m.family_id = p_fam), false);
$$;

-- 🌙 밤에는 알림 안 보내기 (v9.23) — 가족마다 한 줄. 줄이 없으면 켜짐 · 밤 10시 ~ 아침 8시
--    · 시간·켜고 끄기는 관리자, "이 사람은 밤에도 받기" 는 관리자나 그 사람 본인
--    · 🚩 가리기 요청 · 🙋 가입 승인 요청은 밤에도 관리자에게 간다 · 표는 직접 못 본다, 아래 함수로만
create table if not exists public.push_quiet (
  family_id uuid primary key references public.families (id) on delete cascade,
  enabled   boolean  not null default true,
  from_h    smallint not null default 22 check (from_h between 0 and 23),
  to_h      smallint not null default 8  check (to_h between 0 and 23),
  night     uuid[]   not null default '{}',   -- 밤에도 받는 사람들
  check (from_h <> to_h)
);
alter table public.push_quiet enable row level security;
revoke all on public.push_quiet from public;

-- 지금(p_at) 이 사람에게 알림을 쉬어야 하나
create or replace function public.push_is_quiet(p_fam uuid, p_user uuid, p_at timestamptz default now())
returns boolean
language sql stable security definer set search_path = public as $$
  with q as (
    select coalesce(x.enabled, true) as enabled, coalesce(x.from_h, 22) as f, coalesce(x.to_h, 8) as t, coalesce(x.night, '{}') as night,
           extract(hour from p_at at time zone 'Asia/Seoul')::int as h
      from (select 1) one left join public.push_quiet x on x.family_id = p_fam)
  select enabled and not (p_user = any(night))
     and case when f < t then h >= f and h < t else h >= f or h < t end from q;
$$;

-- 설정 보기: 시간과 내 설정. 사람 목록은 관리자에게만
create or replace function public.push_quiet_info()
returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.can_view() then null else
    jsonb_build_object('enabled', coalesce(x.enabled, true), 'from', coalesce(x.from_h, 22), 'to', coalesce(x.to_h, 8),
      'mine', coalesce(auth.uid() = any(x.night), false),
      'people', case when public.is_admin() then coalesce((
         select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', coalesce(nullif(p.display_name, ''), '이름없음'),
                  'night', coalesce(m.user_id = any(x.night), false),
                  'on', exists (select 1 from public.push_subs s where s.user_id = m.user_id)) order by p.display_name, m.user_id)
           from public.family_members m join public.profiles p on p.id = m.user_id
          where m.family_id = public.my_family_id() and m.approved and not m.disabled), '[]'::jsonb) end) end
    from (select 1) one left join public.push_quiet x on x.family_id = public.my_family_id();
$$;

create or replace function public.push_quiet_set(p_enabled boolean, p_from int, p_to int)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() or public.my_family_id() is null then
    raise exception '관리자만 바꿀 수 있어요.' using errcode = 'insufficient_privilege';
  end if;
  insert into public.push_quiet as q (family_id, enabled, from_h, to_h)
  values (public.my_family_id(), coalesce(p_enabled, true), p_from, p_to)
  on conflict (family_id) do update set enabled = excluded.enabled, from_h = excluded.from_h, to_h = excluded.to_h;
end;
$$;

create or replace function public.push_quiet_person(p_user uuid, p_night boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare v_fam uuid := public.my_family_id();
begin
  if v_fam is null or not public.can_view() or not (public.is_admin() or coalesce(p_user = auth.uid(), false)) then
    raise exception '내 설정만 바꿀 수 있어요.' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.family_members m where m.user_id = p_user and m.family_id = v_fam) then
    raise exception '우리 가족이 아니에요.' using errcode = 'insufficient_privilege';
  end if;
  insert into public.push_quiet (family_id) values (v_fam) on conflict do nothing;
  update public.push_quiet
     set night = case when p_night then array_append(array_remove(night, p_user), p_user) else array_remove(night, p_user) end
   where family_id = v_fam;
end;
$$;
revoke execute on function public.push_is_quiet(uuid, uuid, timestamptz) from public;
revoke execute on function public.push_quiet_info() from public;
revoke execute on function public.push_quiet_set(boolean, int, int) from public;
revoke execute on function public.push_quiet_person(uuid, boolean) from public;
do $pqg$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.push_quiet from anon';
    execute 'revoke execute on function public.push_is_quiet(uuid, uuid, timestamptz) from anon';
    execute 'revoke execute on function public.push_quiet_info() from anon';
    execute 'revoke execute on function public.push_quiet_set(boolean, int, int) from anon';
    execute 'revoke execute on function public.push_quiet_person(uuid, boolean) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on public.push_quiet from authenticated';
    execute 'revoke execute on function public.push_is_quiet(uuid, uuid, timestamptz) from authenticated';
    execute 'grant execute on function public.push_quiet_info() to authenticated';
    execute 'grant execute on function public.push_quiet_set(boolean, int, int) to authenticated';
    execute 'grant execute on function public.push_quiet_person(uuid, boolean) to authenticated';
  end if;
end $pqg$;

/* 글을 올린 사람이 부른다 → {title, body, url, tag, targets:[{endpoint,p256dh,auth}]}
   알리지 않을 때는 {skip: 이유}. 같은 글은 한 번만 (부르는 순간 기록된다). */
create or replace function public.push_claim(p_kind text, p_ref uuid, p_n int default 1)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_fam uuid := public.my_family_id();
  v_name text;
  v_vis text; v_owner uuid; v_title text; v_body text; v_url text; v_tag text;
  v_n int := greatest(1, least(coalesce(p_n, 1), 500));
  v_ok boolean;
  v_targets jsonb;
  v_key uuid := p_ref;           -- push_log 열쇠 (좋아요·답장은 따로 만든다)
  v_only uuid;                   -- 이 사람에게만 (답장 = 편지 쓴 사람)
  v_reply_to uuid;               -- 답글이면 원래 댓글을 쓴 사람
  v_is_reply boolean := false;
  v_gift uuid[];                 -- 🎁 지정한 사람들
  v_owner_only boolean := false; -- 관리자 + 올린 사람에게만 (댓글·좋아요)
begin
  if not public.push_from_server() then
    raise exception '알림 함수만 부를 수 있습니다.' using errcode = 'insufficient_privilege';
  end if;
  -- 🙋 가입 승인 요청 — 아직 승인 안 된 사람이 자기 가입을 관리자에게 알린다 (한 사람 한 번)
  if p_kind = 'signup' then
    select p.family_id, coalesce(nullif(p.display_name, ''), '새 가족') into v_fam, v_name
      from public.profiles p
     where p.id = v_uid and p_ref = v_uid and not coalesce(p.approved, false) and not coalesce(p.disabled, false);
    if v_uid is null or v_fam is null then return jsonb_build_object('skip', 'auth'); end if;
    -- 가짜 가입으로 알림을 도배하지 못하게: 한 시간에 가족마다 5번까지 (승인 화면에는 모두 보인다)
    if (select count(*) from public.push_log l join public.family_members m on m.user_id = l.user_id and m.family_id = v_fam
         where l.kind = 'signup' and l.at > now() - interval '1 hour') >= 5 then
      return jsonb_build_object('skip', 'busy');
    end if;
    v_name := left(regexp_replace(v_name, '[[:cntrl:]]+', ' ', 'g'), 20);
    -- 가족마다 한 번 (다른 아이 가족에 들어갈 때도 그 집 관리자에게 간다)
    insert into public.push_log (kind, ref, user_id) values ('signup', md5('signup:' || v_uid::text || ':' || v_fam::text)::uuid, v_uid) on conflict do nothing;
    if not found then return jsonb_build_object('skip', 'dup'); end if;
    select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
      into v_targets
      from public.push_subs s join public.family_members a on a.user_id = s.user_id and a.family_id = v_fam
     where a.role = 'admin' and a.approved and not a.disabled
       and coalesce(s.prefs ->> 'signup', 'true') <> 'false';
    return jsonb_build_object('title', '🙋 가입 승인 요청', 'body', v_name || '님이 가족으로 들어오고 싶어해요. 승인해 주세요',
                              'url', '#/more/family', 'tag', 'signup', 'targets', v_targets);
  end if;
  if v_uid is null or v_fam is null or not public.can_view() then return jsonb_build_object('skip', 'auth'); end if;
  select coalesce(nullif(display_name, ''), '가족') into v_name from public.profiles where id = v_uid;

  if p_kind = 'media' then
    select m.vis, m.uploaded_by, (m.type = 'video'), m.gift_to into v_vis, v_owner, v_ok, v_gift
      from public.media m
     where m.id = p_ref and m.family_id = v_fam and m.uploaded_by = v_uid
       and m.uploaded_at > now() - interval '30 minutes';
    if v_owner is null then return jsonb_build_object('skip', 'not_found'); end if;
    if exists (select 1 from public.push_log l where l.kind = 'media' and l.ref = p_ref) then
      return jsonb_build_object('skip', 'dup');
    end if;
    -- 🎁 지정 사진은 받는 사람이 달라서, 방금 다른 사진을 올렸어도 알린다
    if v_vis <> 'gift' and exists (select 1 from public.push_log l where l.user_id = v_uid and l.kind = 'media' and l.at > now() - interval '2 minutes') then
      return jsonb_build_object('skip', 'cooldown');
    end if;
    if v_vis = 'pending' then
      v_title := '⏳ 승인할 사진이 있어요';
      v_body := v_name || '님이 ' || case when v_n > 1 then v_n || '장을' else '사진을' end || ' 올렸어요';
    elsif v_vis = 'gift' then
      v_title := '🎁 나에게 온 ' || case when v_ok then '영상' else '사진' end;
      v_body := v_name || '님이 골라서 보냈어요. 열어 보세요 🎀';
    else
      v_title := case when v_ok then '🎬 새 영상' else '📸 새 사진' end;
      v_body := v_name || '님이 ' || case when v_ok then '영상' else '사진' end
                || case when v_n > 1 then ' ' || v_n || '개를' else '을' end || ' 올렸어요';
      if not v_ok and v_n > 1 then v_body := v_name || '님이 사진 ' || v_n || '장을 올렸어요'; end if;
    end if;
    v_url := '#/gallery/p-' || p_ref::text; v_tag := 'media';
  elsif p_kind = 'comment' then
    select m.vis, m.uploaded_by, left(c.body, 80), m.id::text, c.reply_to is not null, o.user_id, m.gift_to
      into v_vis, v_owner, v_body, v_url, v_is_reply, v_reply_to, v_gift
      from public.media_comments c join public.media m on m.id = c.media_id
      left join public.media_comments o on o.id = c.reply_to
     where c.id = p_ref and c.family_id = v_fam and c.user_id = v_uid
       and c.created_at > now() - interval '30 minutes';
    if v_body is null then return jsonb_build_object('skip', 'not_found'); end if;
    v_title := case when v_is_reply then '↩️ ' || v_name || '님의 답글' else '💬 ' || v_name || '님의 댓글' end;
    v_url := '#/gallery/p-' || v_url; v_tag := 'comment';     -- 누르면 그 사진이 열린다
    v_owner_only := true;
  elsif p_kind = 'like' then
    -- 지금 좋아요가 눌려 있어야 한다 (취소한 건 안 알린다). 한 사람이 한 사진에 한 번만
    select m.vis, m.uploaded_by, m.gift_to into v_vis, v_owner, v_gift
      from public.media m
     where m.id = p_ref and m.family_id = v_fam and v_uid = any(coalesce(m.liked_by, '{}'))
       and public.can_see_media_vis(m.vis, m.uploaded_by, m.gift_to);
    if v_owner is null then return jsonb_build_object('skip', 'not_found'); end if;
    v_key := md5('like:' || p_ref::text || ':' || v_uid::text)::uuid;
    v_title := '❤️ 좋아요';
    v_body := v_name || '님이 사진에 좋아요를 눌렀어요';
    v_url := '#/gallery/p-' || p_ref::text; v_tag := 'like';
    v_owner_only := true;
  elsif p_kind = 'flag' then
    -- 🚩 가리기 요청 → 관리자에게만. 요청한 사람이 부른다 (15장)
    select m.uploaded_by, coalesce(m.flag_note, ''),
           md5('flag:' || m.id::text || ':' || m.flag_at::text)::uuid
      into v_owner, v_body, v_key
      from public.media m
     where m.id = p_ref and m.family_id = v_fam and m.flag_by = v_uid
       and m.flag_at > now() - interval '30 minutes';
    if v_key is null then return jsonb_build_object('skip', 'not_found'); end if;
    v_title := '🚩 가리기 요청';
    v_body := v_name || '님이 사진을 가려 달라고 했어요' || case when v_body <> '' then ' · ' || left(v_body, 60) else '' end;
    v_vis := 'pending'; v_owner := null;      -- pending + 주인 없음 → 관리자만 볼 수 있음
    v_url := '#/gallery/p-' || p_ref::text; v_tag := 'flag';
  elsif p_kind = 'reply' then
    -- 🍼 또또 답장 → 편지 쓴 사람에게. 부르는 건 편지 쓴 사람(자동 답장) 또는 관리자
    select r.created_by, left(r.data ->> 'reply', 80),
           md5('reply:' || r.id::text || ':' || coalesce(r.data ->> 'replyAt', ''))::uuid
      into v_only, v_body, v_key
      from public.records r
     where r.id = p_ref and r.family_id = v_fam and r.type = 'letter'
       and nullif(r.data ->> 'reply', '') is not null
       and (r.created_by = v_uid or public.is_admin())
       and r.created_at > now() - interval '30 days';
    if v_only is null then return jsonb_build_object('skip', 'not_found'); end if;
    v_title := '🍼 또또가 답장했어요';
    v_vis := 'public'; v_owner := v_only;
    v_url := '#/letters'; v_tag := 'reply';
  elsif p_kind = 'letter' then
    select coalesce(r.data ->> 'vis', 'public'), r.created_by into v_vis, v_owner
      from public.records r
     where r.id = p_ref and r.family_id = v_fam and r.type = 'letter' and r.created_by = v_uid
       and r.created_at > now() - interval '30 minutes';
    if v_owner is null then return jsonb_build_object('skip', 'not_found'); end if;
    v_title := '💌 새 편지';
    v_body := v_name || '님이 아기에게 편지를 썼어요';
    v_url := '#/letters'; v_tag := 'letter';
  else
    return jsonb_build_object('skip', 'kind');
  end if;

  insert into public.push_log (kind, ref, user_id) values (p_kind, v_key, v_uid) on conflict do nothing;
  if not found then return jsonb_build_object('skip', 'dup'); end if;
  delete from public.push_log where at < now() - interval '7 days';

  select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
    into v_targets
    from public.push_subs s
   where exists (select 1 from public.family_members fm where fm.user_id = s.user_id and fm.family_id = v_fam)
     and coalesce(s.prefs ->> p_kind, 'true') <> 'false'
     and public.push_can_see(s.user_id, v_fam, v_vis, v_owner, v_gift)
     and (p_kind = 'flag' or not public.push_is_quiet(v_fam, s.user_id))     -- 🌙 밤에는 쉰다
     and case
           when v_only is not null then s.user_id = v_only            -- 답장: 편지 쓴 사람만 (본인이어도)
           when p_kind = 'media' and v_vis = 'gift' then s.user_id <> v_uid and s.user_id = any(v_gift)   -- 🎁 받는 사람만
           when v_owner_only then s.user_id <> v_uid                  -- 댓글·좋아요: 관리자와 사진 올린 사람
             and (exists (select 1 from public.family_members p where p.user_id = s.user_id and p.family_id = v_fam and p.role = 'admin')
                  or (v_is_reply and s.user_id = v_reply_to)          -- 답글: 원래 댓글 쓴 사람
                  -- 사진 올린 사람. 답글은 그 사람이 부모일 때만 (친척이 올린 사진이어도 답글 내용은 못 본다)
                  or (s.user_id = v_owner and (not v_is_reply or exists (
                        select 1 from public.family_members p where p.user_id = s.user_id and p.family_id = v_fam and p.role = 'parent'))))
           else s.user_id <> v_uid end;

  return jsonb_build_object('title', v_title, 'body', v_body, 'url', v_url, 'tag', v_tag, 'targets', v_targets);
end;
$$;

drop function if exists public.push_can_see(uuid, uuid, text, uuid);   -- 🎁 가 없던 때의 판

-- "🔔 시험 알림" — 내 기기들로만
create or replace function public.push_self()
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
    from public.push_subs s where s.user_id = auth.uid() and public.can_view();
$$;

-- 알림 서버가 "없는 구독"(404·410)이라고 하면 함수가 지운다 — 같은 가족 것만
create or replace function public.push_gone(p_endpoint text)
returns void
language sql volatile security definer set search_path = public as $$
  delete from public.push_subs s where s.endpoint = p_endpoint and public.push_from_server() and public.can_view()
     and exists (select 1 from public.family_members m where m.user_id = s.user_id and m.family_id = public.my_family_id());
$$;

revoke execute on function public.push_subscribe(text, text, text, jsonb) from public;
revoke execute on function public.push_unsubscribe(text) from public;
revoke execute on function public.push_mine(text) from public;
revoke execute on function public.push_can_see(uuid, uuid, text, uuid, uuid[]) from public;
revoke execute on function public.push_claim(text, uuid, int) from public;
revoke execute on function public.push_self() from public;
revoke execute on function public.push_gone(text) from public;
do $psg$
begin
  -- Supabase 기본 권한(anon·authenticated 에 열림)을 직접 닫는다. push_can_see 는 내부용
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function public.push_subscribe(text, text, text, jsonb) from anon';
    execute 'revoke execute on function public.push_unsubscribe(text) from anon';
    execute 'revoke execute on function public.push_mine(text) from anon';
    execute 'revoke execute on function public.push_can_see(uuid, uuid, text, uuid, uuid[]) from anon';
    execute 'revoke execute on function public.push_claim(text, uuid, int) from anon';
    execute 'revoke execute on function public.push_self() from anon';
    execute 'revoke execute on function public.push_gone(text) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke execute on function public.push_can_see(uuid, uuid, text, uuid, uuid[]) from authenticated';
    execute 'grant execute on function public.push_subscribe(text, text, text, jsonb) to authenticated';
    execute 'grant execute on function public.push_unsubscribe(text) to authenticated';
    execute 'grant execute on function public.push_mine(text) to authenticated';
    execute 'grant execute on function public.push_claim(text, uuid, int) to authenticated';
    execute 'grant execute on function public.push_self() to authenticated';
    execute 'grant execute on function public.push_gone(text) to authenticated';
  end if;
end $psg$;

-- ============================================================================
-- 15. 🚩 가리기 요청 — 가족·관람자 누구나 "이 사진 가려 주세요" 를 누르면
--     바로 임시로 숨겨지고(⏳ 승인 대기와 같은 자리: 올린 사람·관리자만 봄),
--     관리자가 보고 👀 다시 보이기 · 🙈 가리기(부모만) · 🗑 삭제 중에서 고른다.
--     · 누가 언제 왜 요청했는지 사진에 남긴다 (flag_by · flag_at · flag_note · flag_prev)
--     · 한 사람이 하루 30장까지
-- ============================================================================
alter table public.media add column if not exists flag_by   uuid;
alter table public.media add column if not exists flag_name text;
alter table public.media add column if not exists flag_note text;
alter table public.media add column if not exists flag_prev text;
alter table public.media add column if not exists flag_at   timestamptz;

-- 🎁 지정 사진(gift)의 받는 사람도 여기서 정리한다 (v9.22)
-- 9장의 승인 대기 지킴이에 "방금 가리기 요청한 것" 만 예외로 더한다
-- 받을 사람 정리: 우리 가족의 승인된 사람만 남긴다. 아무도 없으면 저장하지 않는다
create or replace function public.gift_clean(p_fam uuid, p_to uuid[])
returns uuid[]
language plpgsql stable security definer set search_path = public as $$
declare v uuid[];
begin
  select array_agg(m.user_id order by m.user_id) into v from public.family_members m
   where m.family_id = p_fam and m.approved and not m.disabled and m.user_id = any(coalesce(p_to, '{}'));
  if v is null then raise exception '사진을 받을 사람을 골라 주세요.' using errcode = 'check_violation'; end if;
  return v;
end;
$$;
revoke execute on function public.gift_clean(uuid, uuid[]) from public;

-- 고를 수 있는 사람들 (엄마·아빠가 아닌 가족) — 부모만 부른다
create or replace function public.gift_people()
returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.can_upload() then null
         else coalesce((
           select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', coalesce(nullif(p.display_name, ''), '이름없음')) order by p.display_name, m.user_id)
             from public.family_members m join public.profiles p on p.id = m.user_id
            where m.family_id = public.my_family_id() and m.approved and not m.disabled and m.role not in ('admin', 'parent')), '[]'::jsonb) end;
$$;
revoke execute on function public.gift_people() from public;
do $gpg$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function public.gift_people() from anon';
    execute 'revoke execute on function public.gift_clean(uuid, uuid[]) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function public.gift_people() to authenticated';
    execute 'revoke execute on function public.gift_clean(uuid, uuid[]) from authenticated';
  end if;
end $gpg$;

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
      new.gift_to := null;      -- 받을 사람도 부모만 정한다
    elsif new.vis = 'pending' then
      raise exception '승인 대기는 관람자가 올린 사진에만 씁니다.' using errcode = 'insufficient_privilege';
    end if;
    new.flag_by := null; new.flag_name := null; new.flag_note := null; new.flag_prev := null; new.flag_at := null;
    if new.vis = 'gift' then
      new.gift_to := public.gift_clean(new.family_id, new.gift_to);
    else
      new.gift_to := null;
    end if;
    return new;
  end if;
  -- 이 기능을 모르는 예전 화면이 🎁 사진을 고치면 '공개' 로 보낸다 → 받는 사람을 함께 비운 경우에만 공개로 바꾼다
  if old.vis = 'gift' and coalesce(new.vis, 'public') = 'public' and new.gift_to is not distinct from old.gift_to then
    new.vis := 'gift';
  end if;
  if new.vis = 'gift' then
    if new.gift_to is distinct from old.gift_to or old.vis not in ('gift', 'pending') or new.gift_to is null then
      new.gift_to := public.gift_clean(new.family_id, new.gift_to);
    end if;
  elsif new.vis = 'pending' then
    new.gift_to := old.gift_to;                 -- 🚩 가리기 요청 → 다시 보이기 때 그대로 돌아온다
  else
    new.gift_to := null;
  end if;
  -- 가리기 요청 기록은 media_flag 함수만 바꾼다 (관리자는 지울 수 있다)
  if (new.flag_by, new.flag_at, new.flag_note, new.flag_prev, new.flag_name)
     is distinct from (old.flag_by, old.flag_at, old.flag_note, old.flag_prev, old.flag_name)
     and coalesce(current_setting('toto.flagging', true), '') <> 'on'
     and not (public.is_admin() and new.flag_at is null) then
    raise exception '가리기 요청 기록은 직접 바꿀 수 없습니다.' using errcode = 'insufficient_privilege';
  end if;
  if new.vis is distinct from old.vis then
    if old.vis = 'pending' and not public.is_admin() then
      raise exception '관람자 사진 승인은 관리자만 할 수 있습니다.' using errcode = 'insufficient_privilege';
    end if;
    if new.vis = 'pending' and coalesce(current_setting('toto.flagging', true), '') <> 'on' then
      raise exception '승인 대기로 되돌릴 수 없습니다.' using errcode = 'insufficient_privilege';
    end if;
  end if;
  return new;
end;
$$;

-- 가리기 요청 → true. 이미 숨겨져 있거나(승인 대기·나만보기) 못 보는 사진이면 false
create or replace function public.media_flag(p_media uuid, p_note text default null)
returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_fam uuid := public.my_family_id();
  v_n int;
begin
  if v_uid is null or v_fam is null or not public.can_view() then return false; end if;
  select count(*) into v_n from public.media
   where flag_by = v_uid and flag_at > now() - interval '1 day';
  if v_n >= 30 then
    raise exception '가리기 요청은 하루 30장까지예요.' using errcode = 'check_violation';
  end if;
  perform set_config('toto.flagging', 'on', true);
  update public.media m
     set flag_prev = m.vis, vis = 'pending', flag_by = v_uid, flag_at = now(),
         flag_name = (select coalesce(nullif(display_name, ''), '가족') from public.profiles where id = v_uid),
         flag_note = nullif(left(btrim(coalesce(p_note, '')), 200), '')
   where m.id = p_media and m.family_id = v_fam
     and m.vis in ('public', 'parents', 'gift')
     and public.can_see_media_vis(m.vis, m.uploaded_by, m.gift_to);
  get diagnostics v_n = row_count;
  perform set_config('toto.flagging', 'off', true);
  return v_n = 1;
end;
$$;

-- 관리자 판단: restore(요청 전으로) · hide(👪 부모만). 삭제는 앱의 원래 삭제로
create or replace function public.media_flag_resolve(p_media uuid, p_action text)
returns text
language plpgsql volatile security definer set search_path = public as $$
declare v_vis text;
begin
  if not public.is_admin() then
    raise exception '관리자만 할 수 있어요.' using errcode = 'insufficient_privilege';
  end if;
  if p_action not in ('restore', 'hide') then
    raise exception '알 수 없는 처리예요.' using errcode = 'check_violation';
  end if;
  update public.media m
     set vis = case when p_action = 'hide' then 'parents'
                    else coalesce(nullif(m.flag_prev, 'pending'), 'public') end,
         flag_by = null, flag_name = null, flag_note = null, flag_prev = null, flag_at = null
   where m.id = p_media and m.family_id = public.my_family_id() and m.flag_at is not null
  returning m.vis into v_vis;
  return v_vis;
end;
$$;

revoke execute on function public.media_flag(uuid, text) from public;
revoke execute on function public.media_flag_resolve(uuid, text) from public;
do $mfg$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function public.media_flag(uuid, text) from anon';
    execute 'revoke execute on function public.media_flag_resolve(uuid, text) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function public.media_flag(uuid, text) to authenticated';
    execute 'grant execute on function public.media_flag_resolve(uuid, text) to authenticated';
  end if;
end $mfg$;

-- ============================================================================
-- 16. 👶 여러 아이 (v9.0) — 소속 목록(2-b 장의 family_members) 으로
--     · my_families()          내가 속한 아이 목록 (왼쪽 위에서 고른다)
--     · switch_family(가족)    그 아이로 전환 — profiles 의 가족·역할을 소속 목록 값으로
--     · join_family(초대코드)  다른 아이 가족에 들어가기 → 그 집 승인 대기로 전환
--     · family_others()        (관리자) 우리 가족인데 지금 다른 아이를 보고 있는 사람
--     · member_set / member_remove  (관리자) 그 사람 승인·역할·차단 / 우리 가족에서 빼기
-- ============================================================================
create or replace function public.my_families()
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', f.id, 'name', f.name,
           'baby', coalesce(nullif(f.baby ->> 'name', ''), f.name),
           'birthDate', f.baby ->> 'birthDate',
           'role', m.role, 'approved', m.approved, 'disabled', m.disabled,
           'current', f.id = p.family_id)
         order by (f.id = p.family_id) desc, m.joined_at), '[]'::jsonb)
    from public.family_members m
    join public.families f on f.id = m.family_id
    join public.profiles p on p.id = m.user_id
   where m.user_id = auth.uid();
$$;

create or replace function public.switch_family(p_family uuid)
returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare m public.family_members%rowtype;
begin
  if auth.uid() is null then return false; end if;
  select * into m from public.family_members where user_id = auth.uid() and family_id = p_family;
  if not found then
    raise exception '그 아이 가족에 속해 있지 않아요.' using errcode = 'insufficient_privilege';
  end if;
  perform set_config('toto.switching', 'on', true);
  update public.profiles
     set family_id = m.family_id, role = m.role, approved = m.approved, disabled = m.disabled
   where id = auth.uid();
  perform set_config('toto.switching', 'off', true);
  return true;
end;
$$;

create or replace function public.join_family(p_code text)
returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_fam uuid;
  v_n int;
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception '로그인이 필요해요.' using errcode = 'insufficient_privilege';
  end if;
  if v_code !~ '^[A-Z0-9]{4,12}$' then
    raise exception '초대코드 모양이 아니에요.' using errcode = 'check_violation';
  end if;
  select id into v_fam from public.families
   where invite_code = v_code and (invite_expires_at is null or invite_expires_at > now());
  if v_fam is null then
    raise exception '초대코드를 찾을 수 없거나 만료됐어요.' using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.family_members where user_id = auth.uid() and family_id = v_fam) then
    select count(*) into v_n from public.family_members where user_id = auth.uid();
    if v_n >= 10 then
      raise exception '아이는 10명까지 볼 수 있어요.' using errcode = 'check_violation';
    end if;
    insert into public.family_members (user_id, family_id, role, approved, disabled)
    values (auth.uid(), v_fam, 'gallery_only', false, false);
  end if;
  perform public.switch_family(v_fam);     -- 그 집 승인 대기 화면으로 (관리자에게 알림)
  return v_fam;
end;
$$;

create or replace function public.family_others()
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'uid', p.id, 'name', coalesce(nullif(p.display_name, ''), split_part(p.email, '@', 1)),
           'email', p.email, 'role', m.role, 'approved', m.approved, 'disabled', m.disabled)
         order by m.approved, m.joined_at), '[]'::jsonb)
    from public.family_members m join public.profiles p on p.id = m.user_id
   where public.is_admin() and m.family_id = public.my_family_id()
     and p.family_id is distinct from m.family_id;
$$;

-- 다른 아이를 보고 있는 사람의 이 가족 값 바꾸기 — 6장 지킴이와 같은 규칙
create or replace function public.member_set(p_user uuid, p_role text, p_approved boolean, p_disabled boolean)
returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare
  v_fam uuid := public.my_family_id();
  m public.family_members%rowtype;
begin
  if not public.is_admin() then
    raise exception '관리자만 할 수 있어요.' using errcode = 'insufficient_privilege';
  end if;
  if p_role not in ('admin', 'parent', 'family', 'gallery_only') then
    raise exception '알 수 없는 역할이에요.' using errcode = 'check_violation';
  end if;
  select * into m from public.family_members where user_id = p_user and family_id = v_fam;
  if not found or p_user = auth.uid() then return false; end if;
  if exists (select 1 from public.profiles where id = p_user and family_id = v_fam) then
    return false;                         -- 지금 이 아이를 보고 있으면 원래 화면(profiles)에서
  end if;
  if not public.is_family_owner() then
    if m.role in ('admin', 'parent') and m.approved then
      raise exception '관리자·부모 계정은 총관리자만 바꿀 수 있어요.' using errcode = 'insufficient_privilege';
    end if;
    if p_role not in ('family', 'gallery_only') then
      raise exception '관람전용·가족으로만 승인할 수 있어요. 관리자·부모 지정은 총관리자만 해요.' using errcode = 'insufficient_privilege';
    end if;
  end if;
  update public.family_members
     set role = p_role, approved = coalesce(p_approved, false), disabled = coalesce(p_disabled, false)
   where user_id = p_user and family_id = v_fam;
  return true;
end;
$$;

create or replace function public.member_remove(p_user uuid)
returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare
  v_fam uuid := public.my_family_id();
  m public.family_members%rowtype;
begin
  if not public.is_admin() then
    raise exception '관리자만 할 수 있어요.' using errcode = 'insufficient_privilege';
  end if;
  select * into m from public.family_members where user_id = p_user and family_id = v_fam;
  if not found or p_user = auth.uid() then return false; end if;
  if exists (select 1 from public.profiles where id = p_user and family_id = v_fam) then return false; end if;
  if not public.is_family_owner() and m.role in ('admin', 'parent') and m.approved then
    raise exception '관리자·부모 계정은 총관리자만 뺄 수 있어요.' using errcode = 'insufficient_privilege';
  end if;
  delete from public.family_members where user_id = p_user and family_id = v_fam;
  return true;
end;
$$;

revoke execute on function public.my_families() from public;
revoke execute on function public.switch_family(uuid) from public;
revoke execute on function public.join_family(text) from public;
revoke execute on function public.family_others() from public;
revoke execute on function public.member_set(uuid, text, boolean, boolean) from public;
revoke execute on function public.member_remove(uuid) from public;
revoke execute on function public.profile_member_sync() from public;
do $famxvi$
declare f text;
begin
  foreach f in array array['public.my_families()', 'public.switch_family(uuid)', 'public.join_family(text)',
                           'public.family_others()', 'public.member_set(uuid, text, boolean, boolean)', 'public.member_remove(uuid)'] loop
    if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke execute on function ' || f || ' from anon'; end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'grant execute on function ' || f || ' to authenticated'; end if;
  end loop;
  foreach f in array array['public.profile_member_sync()'] loop
    if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke execute on function ' || f || ' from anon'; end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke execute on function ' || f || ' from authenticated'; end if;
  end loop;
end $famxvi$;

create or replace function public.album_features()
returns jsonb
language sql immutable set search_path = public as $$
  select '{"version": 7}'::jsonb;
$$;

do $grants$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'grant execute on function public.album_features() to anon';
    execute 'grant execute on function public.invite_code_exists(text) to anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function public.album_features() to authenticated';
    execute 'grant execute on function public.family_role_info() to authenticated';
    execute 'grant execute on function public.pending_info() to authenticated';
    execute 'grant execute on function public.invite_info() to authenticated';
    execute 'grant execute on function public.revoke_invite() to authenticated';
    execute 'grant execute on function public.reset_invite_code(int) to authenticated';
  end if;
end $grants$;

-- ============================================================================
--  확인:
--    select public.album_features();                     -- {"version": 7}
--    select id, created_by from public.families;         -- created_by = 총관리자
--    select id, name, invite_code, invite_expires_at from public.families;
--    select conname from pg_constraint where conrelid = 'public.media'::regclass;
--    select id, file_size_limit, allowed_mime_types from storage.buckets;
-- ============================================================================

-- ============================================================================
-- 🔐 v9.7 보안 점검 — 옛 settings 표(v2 의 아기 정보)는 가족 구분 없이 can_view() 로
--    열려 있어서, 새로 가입해 자기 가족을 만든 남도 읽을 수 있었다. 지금은 아무 데서도
--    안 쓴다(families.baby 로 옮겼다). 읽기 정책만 없앤다 — 자료는 지우지 않는다.
-- ============================================================================
do $stg$
begin
  if to_regclass('public.settings') is not null then
    execute 'alter table public.settings enable row level security';
    execute 'drop policy if exists settings_select on public.settings';
    execute 'drop policy if exists settings_write on public.settings';
  end if;
end $stg$;

-- ============================================================================
-- 🔐 v9.9 보안 점검 — ① 초대 가족은 돌봄 기록을 못 읽는다 ② 기록 위조 막기 ③ 사진 위치
-- ============================================================================
-- ① 초대 가족(family·gallery_only)의 앱이 읽는 건 편지와 성장 기록(백일 카드)뿐이다.
--    화면에서만 숨기던 수유·투약·메모 등을 DB 에서도 막는다. 자기가 쓴 것은 계속 보인다.
drop policy if exists records_select on public.records;
create policy records_select on public.records
  for select using (
    family_id = public.my_family_id() and public.can_view()
    and (coalesce(data ->> 'vis', 'public') <> 'private'
         or created_by = auth.uid() or public.is_admin())
    and (public.can_upload() or created_by = auth.uid() or type in ('letter', 'growth'))
  );

-- ② 편지로 넣은 뒤 투약 기록으로 바꾸는 길을 막는다 (넣을 때와 같은 종류 제한을 고칠 때도)
drop policy if exists records_update on public.records;
create policy records_update on public.records
  for update using (family_id = public.my_family_id() and (public.is_admin() or created_by = auth.uid()))
  with check (
    family_id = public.my_family_id() and (public.is_admin() or created_by = auth.uid())
    and (public.can_upload() or (public.can_view() and type in ('letter', 'memo')))
  );

--    쓴 사람 이름은 서버가 적는다. 관리자(백업 가져오기)와 서버 작업(로그인 없음)은 그대로 둔다.
create or replace function public.records_author_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if tg_op = 'UPDATE' then
    new.creator_name := old.creator_name;
    new.created_by := old.created_by;
  else
    new.creator_name := coalesce((select nullif(trim(display_name), '') from public.profiles where id = auth.uid()), new.creator_name);
  end if;
  return new;
end $$;
revoke all on function public.records_author_guard() from public;
drop trigger if exists records_author_guard_trg on public.records;
create trigger records_author_guard_trg before insert or update on public.records
  for each row execute function public.records_author_guard();

-- ③ 사진을 찍은 위치(GPS)는 부모만 읽는 표로 옮긴다. media 행은 초대 가족도 읽기 때문이다.
--    앱이 예전처럼 media.gps 로 보내도 아래 트리거가 옮겨 적고 비운다.
create table if not exists public.media_private (
  media_id  uuid primary key references public.media(id) on delete cascade deferrable initially deferred,
  family_id uuid not null,
  gps       jsonb not null
);
alter table public.media_private enable row level security;
drop policy if exists media_private_select on public.media_private;
create policy media_private_select on public.media_private
  for select using (
    family_id = public.my_family_id() and public.can_upload()
    and exists (select 1 from public.media m where m.id = media_id)   -- 그 사진이 보이는 사람만 (media 의 RLS)
  );
do $mp$
begin
  revoke all on public.media_private from public;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.media_private from anon, authenticated';
    execute 'grant select on public.media_private to authenticated';
  end if;
end $mp$;

create or replace function public.media_gps_move()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.gps is null then return new; end if;
  if jsonb_typeof(new.gps) = 'object' and new.family_id is not null then
    if tg_op = 'INSERT' then
      insert into public.media_private (media_id, family_id, gps) values (new.id, new.family_id, new.gps)
        on conflict (media_id) do nothing;     -- 남의 사진 번호로 넣어 덮어쓰지 못하게
    else
      insert into public.media_private (media_id, family_id, gps) values (new.id, new.family_id, new.gps)
        on conflict (media_id) do update set gps = excluded.gps;
    end if;
  end if;
  new.gps := null;
  return new;
end $$;
revoke all on function public.media_gps_move() from public;
drop trigger if exists media_gps_move_trg on public.media;
create trigger media_gps_move_trg before insert or update of gps on public.media
  for each row execute function public.media_gps_move();

--    이미 있던 위치: 먼저 옮겨 적고, 옮겨진 것이 확인된 행만 비운다 (여러 번 돌려도 같다)
insert into public.media_private (media_id, family_id, gps)
  select id, family_id, gps from public.media
   where gps is not null and jsonb_typeof(gps) = 'object' and family_id is not null
  on conflict (media_id) do nothing;
update public.media m set gps = null
  from public.media_private p
 where p.media_id = m.id and m.gps is not null and p.gps = m.gps;

-- ============================================================================
-- 💌 v9.10 편지 사진을 Storage 로 — <가족>/letters/<편지 id>/<이름>_p.jpg
--    볼 수 있는 사람은 그 편지를 볼 수 있는 사람과 똑같다 (아래 exists 는 records 의 RLS 를 거친다).
--    letters 폴더는 media 행으로는 열리지 않는다 — 사진 행에 남의 편지 사진 경로를 적어도 소용없게.
-- ============================================================================
drop policy if exists family_media_select on storage.objects;
create policy family_media_select on storage.objects
  for select using (
    bucket_id = 'family-media'
    and public.can_view()
    and (
      (
        (storage.foldername(name))[1] = public.my_family_id()::text
        and (
          case when (storage.foldername(name))[2] = 'letters' then
            owner = auth.uid()
            or exists (select 1 from public.records r
                        where r.type = 'letter' and r.id::text = (storage.foldername(objects.name))[3])
          else
            public.can_read_media_path(name)
            or (owner = auth.uid() and public.can_upload())
          end
          or public.is_admin()
        )
      )
      or (
        (storage.foldername(name))[1] ~ '^\d{4}$'
        and public.can_read_media_path(name)
      )
    )
  );

-- ============================================================================
-- 🛡 v9.13 편지의 사진 경로는 바로 그 편지 폴더만 — <가족>/letters/<편지 id>/…
--    편지에 가족 사진 경로를 적어 두면, 관리자가 그 편지를 지울 때 사진까지 지워질 수 있었다.
-- ============================================================================
create or replace function public.records_image_path_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare p text := new.data->>'imagePath';
begin
  if auth.uid() is null or p is null then return new; end if;
  if tg_op = 'UPDATE' and p is not distinct from old.data->>'imagePath' then return new; end if;
  if new.type = 'letter' and p ~ '^[A-Za-z0-9_./-]+$' and position('..' in p) = 0
     and left(p, length(new.family_id::text || '/letters/' || new.id::text || '/')) = new.family_id::text || '/letters/' || new.id::text || '/' then
    return new;
  end if;
  raise exception '편지 사진 경로가 올바르지 않습니다.' using errcode = 'insufficient_privilege';
end $$;
revoke all on function public.records_image_path_guard() from public;
drop trigger if exists records_image_path_guard_trg on public.records;
create trigger records_image_path_guard_trg before insert or update on public.records
  for each row execute function public.records_image_path_guard();

-- 🗄 v9.14 저장공간을 켜지 않은 가족은 기록으로도 DB 를 채우지 못하게 (한 건 20KB · 3000건)
create or replace function public.records_size_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.family_storage_ok() then return new; end if;
  if pg_column_size(new.data) > 20000 or length(new.data::text) > 20000 then
    raise exception '이 수첩은 아직 사진을 담을 수 없어요.' using errcode = 'insufficient_privilege';
  end if;
  if tg_op = 'INSERT' and (select count(*) from public.records where family_id = public.my_family_id()) >= 3000 then
    raise exception '이 수첩에는 더 적을 수 없어요.' using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;
revoke all on function public.records_size_guard() from public;
drop trigger if exists records_size_guard_trg on public.records;
create trigger records_size_guard_trg before insert or update on public.records
  for each row execute function public.records_size_guard();

-- ============================================================================
-- 📊 v9.26 사진 통계 — 총관리자(가족을 만든 사람)만. 다른 관리자(엄마)에게도 null 이다.
--    많이 본·좋아요·댓글 많은 사진 10장씩과 사람별 숫자. 사진 자체는 앱이 평소 권한(RLS)으로 읽는다.
--    p_skip: 세지 않을 계정(테스트·백업용)
-- ============================================================================
create or replace function public.album_stats(p_skip uuid[] default '{}')
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare fam uuid := public.my_family_id(); skip uuid[] := coalesce(p_skip, '{}'); r jsonb;
begin
  if auth.uid() is null or fam is null or not coalesce(public.is_family_owner(), false) then return null; end if;
  with m as (
    select x.id, x.vis, x.captured_at, x.liked_by from public.media x
     where x.family_id = fam and coalesce(x.category, '') <> 'ultrasound'
       and public.can_see_media_vis(x.vis, x.uploaded_by, x.gift_to)
  ), who as (
    select f.user_id id, coalesce(nullif(p.display_name, ''), '이름없음') name, f.role in ('admin', 'parent') par
      from public.family_members f left join public.profiles p on p.id = f.user_id
     where f.family_id = fam and f.approved and not f.disabled and not (f.user_id = any(skip))
  ), v as (
    select w.media_id, w.user_id, w.n, w.first_at, w.last_at, u.name, u.par
      from public.media_views w join m on m.id = w.media_id join who u on u.id = w.user_id
  ), l as (
    select m.id media_id, u.id user_id, u.name from m cross join lateral unnest(coalesce(m.liked_by, '{}')) k(uid) join who u on u.id = k.uid
  ), c as (
    select k.media_id, k.user_id, u.name from public.media_comments k join m on m.id = k.media_id join who u on u.id = k.user_id
  ), hits as (
    select 'views' kind, media_id, user_id, name, n::bigint n from v
    union all select 'kin', media_id, user_id, name, n from v where not par
    union all select 'likes', media_id, user_id, name, 1 from l
    union all select 'comments', media_id, user_id, name, count(*) from c group by media_id, user_id, name
  ), sums as (
    select kind, media_id, sum(n) n, count(*) people,
           jsonb_agg(jsonb_build_object('name', name, 'n', n) order by n desc, name) who
      from hits group by kind, media_id
  ), ranked as (
    select s.*, row_number() over (partition by s.kind order by s.n desc, s.people desc, m.captured_at desc nulls last, m.id) rn
      from sums s join m on m.id = s.media_id
     where coalesce(m.vis, 'public') not in ('parents', 'private')   -- 가린 사진은 순위에 안 보인다 (v9.31)
  ), tops as (
    select kind, jsonb_agg(jsonb_build_object('id', media_id, 'n', n, 'people', people, 'who', who) order by rn) list
      from ranked where rn <= 10 group by kind
  )
  select jsonb_build_object(
    'since',  (select min(first_at) from v),
    'photos', (select count(*) from m),
    'opened', (select count(distinct media_id) from v),
    'views',  (select coalesce(sum(n), 0) from v),
    'likes',  (select count(*) from l),
    'comments', (select count(*) from c),
    'top',    (select coalesce(jsonb_object_agg(kind, list), '{}'::jsonb) from tops),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name,
        'views',    (select coalesce(sum(v.n), 0) from v where v.user_id = u.id),
        'photos',   (select count(*) from v where v.user_id = u.id),
        'last_at',  (select max(v.last_at) from v where v.user_id = u.id),
        'likes',    (select count(*) from l where l.user_id = u.id),
        'comments', (select count(*) from c where c.user_id = u.id))), '[]'::jsonb) from who u)
  ) into r;
  return r;
end $$;
revoke all on function public.album_stats(uuid[]) from public;
do $asg$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function public.album_stats(uuid[]) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function public.album_stats(uuid[]) to authenticated';
  end if;
end $asg$;

-- ============================================================================
-- 🎀 v9.27 사진 스티커 — 사진 위에 작은 그림을 붙인다
--    · 보기: 그 사진을 볼 수 있는 가족 모두
--    · 붙이기: 그 사진을 볼 수 있으면 누구나. 한 사람이 사진 한 장에 3개까지(엄마·아빠는 제한 없음, v9.29), 사진 한 장에 모두 30개까지
--    · 옮기기·크기: 붙인 사람만 · 떼기: 붙인 사람 또는 관리자
--    · 붙인 사람·이름·가족·시각은 DB 가 정한다 (앱이 보낸 값은 덮어쓴다)
--    · x·y 는 사진 너비·높이에 대한 비율(0~1, 스티커 가운데), size 는 사진 짧은 변에 대한 비율
--    · sticker 는 앱에 든 그림 이름, 또는 'fam:<이름>' = 아래 sticker_pack 의 가족 스티커
-- ============================================================================
create table if not exists public.media_stickers (
  id          uuid primary key default gen_random_uuid(),
  media_id    uuid not null references public.media (id) on delete cascade,
  family_id   uuid,
  user_id     uuid,
  author_name text,
  sticker     text not null check (sticker ~ '^(fam:)?[a-z0-9_]{1,40}$'),
  x           real not null default 0.5  check (x between 0 and 1),
  y           real not null default 0.5  check (y between 0 and 1),
  size        real not null default 0.22 check (size between 0.05 and 0.8),
  rot         real not null default 0    check (rot between -180 and 180),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz
);
create index if not exists media_stickers_media_idx on public.media_stickers (media_id, created_at);
alter table public.media_stickers enable row level security;

create or replace function public.media_sticker_guard()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;    -- 대시보드·복원
  if tg_op = 'INSERT' then
    new.user_id     := auth.uid();
    new.family_id   := public.my_family_id();
    new.author_name := coalesce((select display_name from public.profiles where id = auth.uid()), '가족');
    new.created_at  := now();
    new.updated_at  := null;
    -- 같은 사람이 동시에 눌러도 3개를 넘지 않게 줄을 세운다
    perform pg_advisory_xact_lock(hashtext(new.media_id::text || ':' || auth.uid()::text));
    if not public.can_upload() and (select count(*) from public.media_stickers s
         where s.media_id = new.media_id and s.user_id = auth.uid()) >= 3 then
      raise exception 'sticker_limit: 스티커는 사진 한 장에 3개까지 붙일 수 있어요.' using errcode = 'check_violation';
    end if;
    if (select count(*) from public.media_stickers s where s.media_id = new.media_id) >= 30 then
      raise exception 'sticker_full: 이 사진에는 스티커가 가득 찼어요.' using errcode = 'check_violation';
    end if;
  else
    -- 자리·크기·기울기 말고는 못 바꾼다
    new.id := old.id; new.media_id := old.media_id; new.family_id := old.family_id;
    new.user_id := old.user_id; new.author_name := old.author_name;
    new.sticker := old.sticker; new.created_at := old.created_at;
    new.updated_at := now();
  end if;
  return new;
end;
$$;
revoke all on function public.media_sticker_guard() from public;
drop trigger if exists media_sticker_guard on public.media_stickers;
create trigger media_sticker_guard before insert or update on public.media_stickers
  for each row execute function public.media_sticker_guard();

drop policy if exists media_stickers_select on public.media_stickers;
drop policy if exists media_stickers_insert on public.media_stickers;
drop policy if exists media_stickers_update on public.media_stickers;
drop policy if exists media_stickers_delete on public.media_stickers;
create policy media_stickers_select on public.media_stickers
  for select using (public.can_see_media(media_id));
create policy media_stickers_insert on public.media_stickers
  for insert with check (public.can_see_media(media_id));
create policy media_stickers_update on public.media_stickers
  for update using (user_id = auth.uid() and public.can_see_media(media_id))
  with check (user_id = auth.uid());
create policy media_stickers_delete on public.media_stickers
  for delete using (
    public.can_see_media(media_id)
    and (user_id = auth.uid() or public.is_admin()));

-- 🧸 가족 스티커 — 아기 얼굴·이름이 든 그림은 앱(공개 저장소)에 넣지 않고 여기 둔다.
--    읽기: 우리 가족(승인된 사람) · 넣기·지우기: 관리자만 · 한 가족 60개까지
--    data 는 작은 그림(256px)의 base64 글자다. 지우면 그 스티커를 붙인 자리도 함께 지운다.
create table if not exists public.sticker_pack (
  family_id  uuid not null,
  key        text not null check (key ~ '^[a-z0-9_]{1,40}$'),
  label      text check (label is null or char_length(label) <= 40),
  mime       text not null check (mime in ('image/webp', 'image/png')),
  data       text not null check (char_length(data) between 1 and 160000 and data ~ '^[A-Za-z0-9+/=]+$'),
  created_by uuid,
  created_at timestamptz not null default now(),
  primary key (family_id, key)
);
alter table public.sticker_pack enable row level security;

create or replace function public.sticker_pack_guard()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    delete from public.media_stickers s
     where s.family_id = old.family_id and s.sticker = 'fam:' || old.key;
    return old;
  end if;
  if auth.uid() is null then return new; end if;    -- 대시보드·복원
  new.family_id  := public.my_family_id();
  new.created_by := auth.uid();
  new.created_at := now();
  if (select count(*) from public.sticker_pack p where p.family_id = new.family_id) >= 60 then
    raise exception 'sticker_pack_full: 가족 스티커는 60개까지 담을 수 있어요.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function public.sticker_pack_guard() from public;
drop trigger if exists sticker_pack_guard on public.sticker_pack;
create trigger sticker_pack_guard before insert or delete on public.sticker_pack
  for each row execute function public.sticker_pack_guard();

drop policy if exists sticker_pack_select on public.sticker_pack;
drop policy if exists sticker_pack_insert on public.sticker_pack;
drop policy if exists sticker_pack_delete on public.sticker_pack;
create policy sticker_pack_select on public.sticker_pack
  for select using (family_id = public.my_family_id() and public.can_view());
create policy sticker_pack_insert on public.sticker_pack
  for insert with check (family_id = public.my_family_id() and public.is_admin());
create policy sticker_pack_delete on public.sticker_pack
  for delete using (family_id = public.my_family_id() and public.is_admin());

revoke all on public.media_stickers from public;
revoke all on public.sticker_pack from public;
do $stk$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.media_stickers from anon';
    execute 'revoke all on public.sticker_pack from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant select, insert, update, delete on public.media_stickers to authenticated';
    execute 'grant select, insert, delete on public.sticker_pack to authenticated';
  end if;
end $stk$;
