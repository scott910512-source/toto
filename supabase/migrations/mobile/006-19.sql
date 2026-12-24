-- 또또 006 앨범 · 19/21 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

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
