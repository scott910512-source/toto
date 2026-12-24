-- 또또 006 앨범 · 14/22 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

create or replace function public.push_mine(p_endpoint text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select s.prefs from public.push_subs s where s.endpoint = p_endpoint and s.user_id = auth.uid();
$$;

create or replace function public.push_can_see(p_target uuid, p_fam uuid, p_vis text, p_owner uuid, p_gift_to uuid[])
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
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
