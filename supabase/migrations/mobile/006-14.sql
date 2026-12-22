-- 또또 006 앨범 · 14/14 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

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
     and m.vis in ('public', 'parents')
     and public.can_see_media_vis(m.vis, m.uploaded_by);
  get diagnostics v_n = row_count;
  perform set_config('toto.flagging', 'off', true);
  return v_n = 1;
end;
$$;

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
