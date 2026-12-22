-- 또또 006 앨범 · 8/13 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

create or replace function public.toto_reply_take()
returns int
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_n   int;
begin
  if v_uid is null then return -1; end if;
  perform pg_advisory_xact_lock(hashtext('toto_reply:' || v_uid::text));
  select count(*) into v_n from public.toto_reply_log
   where user_id = v_uid
     and at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul');
  if v_n >= 5 then return -1; end if;
  insert into public.toto_reply_log (user_id) values (v_uid);
  delete from public.toto_reply_log where user_id = v_uid and at < now() - interval '31 days';
  return 4 - v_n;
end;
$$;

revoke execute on function public.toto_reply_left() from public;

revoke execute on function public.toto_reply_take() from public;

do $trg$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function public.toto_reply_left() to authenticated';
    execute 'grant execute on function public.toto_reply_take() to authenticated';
  end if;
end $trg$;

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
  if not exists (select 1 from public.media m
                  where m.id = p_media
                    and m.family_id = public.my_family_id()
                    and public.can_see_media_vis(m.vis, m.uploaded_by)) then
    return;
  end if;
  insert into public.media_views as v (media_id, user_id) values (p_media, auth.uid())
  on conflict (media_id, user_id) do update
    set n = v.n + case when v.last_at < now() - interval '10 minutes' then 1 else 0 end,
        last_at = now();
end;
$$;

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
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function public.media_view(uuid) to authenticated';
    execute 'grant execute on function public.media_view_stats(uuid) to authenticated';
  end if;
end $mvg$;
