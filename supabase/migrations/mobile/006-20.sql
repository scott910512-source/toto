-- 또또 006 앨범 · 20/24 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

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
