-- 또또 006 앨범 · 18/22 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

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
