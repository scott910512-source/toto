-- 또또 006 앨범 · 21/24 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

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

do $stg$
begin
  if to_regclass('public.settings') is not null then
    execute 'alter table public.settings enable row level security';
    execute 'drop policy if exists settings_select on public.settings';
    execute 'drop policy if exists settings_write on public.settings';
  end if;
end $stg$;

drop policy if exists records_select on public.records;

create policy records_select on public.records
  for select using (
    family_id = public.my_family_id() and public.can_view()
    and (coalesce(data ->> 'vis', 'public') <> 'private'
         or created_by = auth.uid() or public.is_admin())
    and (public.can_upload() or created_by = auth.uid() or type in ('letter', 'growth'))
  );

drop policy if exists records_update on public.records;

create policy records_update on public.records
  for update using (family_id = public.my_family_id() and (public.is_admin() or created_by = auth.uid()))
  with check (
    family_id = public.my_family_id() and (public.is_admin() or created_by = auth.uid())
    and (public.can_upload() or (public.can_view() and type in ('letter', 'memo')))
  );
