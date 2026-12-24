-- 또또 006 앨범 · 11/20 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

create or replace function public.can_see_media(p_media uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_view() and exists (
    select 1 from public.media m
     where m.id = p_media
       and m.family_id = public.my_family_id()
       and public.can_see_media_vis(m.vis, m.uploaded_by));
$$;

drop policy if exists media_comments_select on public.media_comments;

drop policy if exists media_comments_insert on public.media_comments;

drop policy if exists media_comments_update on public.media_comments;

drop policy if exists media_comments_delete on public.media_comments;

create policy media_comments_select on public.media_comments
  for select using (public.can_see_media(media_id));

create policy media_comments_insert on public.media_comments
  for insert with check (public.can_see_media(media_id));

create policy media_comments_update on public.media_comments
  for update using (user_id = auth.uid() and public.can_see_media(media_id))
  with check (user_id = auth.uid());

create policy media_comments_delete on public.media_comments
  for delete using (
    public.can_see_media(media_id)
    and (user_id = auth.uid() or public.is_admin()));

revoke all on public.media_comments from public;

revoke execute on function public.can_see_media(uuid) from public;

do $mcg$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.media_comments from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant select, insert, update, delete on public.media_comments to authenticated';
    execute 'grant execute on function public.can_see_media(uuid) to authenticated';
  end if;
end $mcg$;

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

create or replace function public.usage_info()
returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.is_admin() then null else jsonb_build_object(
    'cycle_start', public.usage_cycle_start(),
    'bytes', coalesce((select u.bytes from public.usage_meter u
                        where u.family_id = public.my_family_id() and u.cycle_start = public.usage_cycle_start()), 0),
    'limit', 5368709120) end;
$$;
