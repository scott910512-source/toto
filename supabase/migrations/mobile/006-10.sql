-- 또또 006 앨범 · 10/19 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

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
