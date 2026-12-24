-- 또또 006 앨범 · 10/20 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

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
  if exists (select 1 from pg_roles where rolname = 'anon') then   -- Supabase 기본 권한을 닫는다
    execute 'revoke execute on function public.media_view(uuid) from anon';
    execute 'revoke execute on function public.media_view_stats(uuid) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function public.media_view(uuid) to authenticated';
    execute 'grant execute on function public.media_view_stats(uuid) to authenticated';
  end if;
end $mvg$;

create table if not exists public.media_comments (
  id          uuid primary key default gen_random_uuid(),
  media_id    uuid not null references public.media (id) on delete cascade,
  family_id   uuid,
  user_id     uuid,
  author_name text,
  body        text not null check (char_length(btrim(body)) between 1 and 500),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz
);

create index if not exists media_comments_media_idx on public.media_comments (media_id, created_at);

alter table public.media_comments enable row level security;

create or replace function public.media_comment_guard()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;    -- 대시보드·복원
  if tg_op = 'INSERT' then
    new.user_id     := auth.uid();
    new.family_id   := public.my_family_id();
    new.author_name := coalesce((select display_name from public.profiles where id = auth.uid()), '가족');
    new.created_at  := now();
    new.updated_at  := null;
  else
    new.id := old.id; new.media_id := old.media_id; new.family_id := old.family_id;
    new.user_id := old.user_id; new.author_name := old.author_name; new.created_at := old.created_at;
    new.updated_at := now();
  end if;
  new.body := btrim(new.body);
  return new;
end;
$$;

drop trigger if exists media_comment_guard on public.media_comments;

create trigger media_comment_guard before insert or update on public.media_comments
  for each row execute function public.media_comment_guard();
