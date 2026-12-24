-- 또또 006 앨범 · 14/23 조각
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
