-- 또또 006 앨범 · 23/25 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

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
