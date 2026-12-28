-- 또또 006 앨범 · 24/25 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

do $asg$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function public.album_stats(uuid[]) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function public.album_stats(uuid[]) to authenticated';
  end if;
end $asg$;

create table if not exists public.media_stickers (
  id          uuid primary key default gen_random_uuid(),
  media_id    uuid not null references public.media (id) on delete cascade,
  family_id   uuid,
  user_id     uuid,
  author_name text,
  sticker     text not null check (sticker ~ '^(fam:)?[a-z0-9_]{1,40}$'),
  x           real not null default 0.5  check (x between 0 and 1),
  y           real not null default 0.5  check (y between 0 and 1),
  size        real not null default 0.22 check (size between 0.05 and 0.8),
  rot         real not null default 0    check (rot between -180 and 180),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz
);

create index if not exists media_stickers_media_idx on public.media_stickers (media_id, created_at);

alter table public.media_stickers enable row level security;

create or replace function public.media_sticker_guard()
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
    perform pg_advisory_xact_lock(hashtext(new.media_id::text || ':' || auth.uid()::text));
    if not public.can_upload() and (select count(*) from public.media_stickers s
         where s.media_id = new.media_id and s.user_id = auth.uid()) >= 3 then
      raise exception 'sticker_limit: 스티커는 사진 한 장에 3개까지 붙일 수 있어요.' using errcode = 'check_violation';
    end if;
    if (select count(*) from public.media_stickers s where s.media_id = new.media_id) >= 30 then
      raise exception 'sticker_full: 이 사진에는 스티커가 가득 찼어요.' using errcode = 'check_violation';
    end if;
  else
    new.id := old.id; new.media_id := old.media_id; new.family_id := old.family_id;
    new.user_id := old.user_id; new.author_name := old.author_name;
    new.sticker := old.sticker; new.created_at := old.created_at;
    new.updated_at := now();
  end if;
  return new;
end;
$$;

revoke all on function public.media_sticker_guard() from public;

drop trigger if exists media_sticker_guard on public.media_stickers;

create trigger media_sticker_guard before insert or update on public.media_stickers
  for each row execute function public.media_sticker_guard();

drop policy if exists media_stickers_select on public.media_stickers;

drop policy if exists media_stickers_insert on public.media_stickers;

drop policy if exists media_stickers_update on public.media_stickers;

drop policy if exists media_stickers_delete on public.media_stickers;

create policy media_stickers_select on public.media_stickers
  for select using (public.can_see_media(media_id));

create policy media_stickers_insert on public.media_stickers
  for insert with check (public.can_see_media(media_id));

create policy media_stickers_update on public.media_stickers
  for update using (user_id = auth.uid() and public.can_see_media(media_id))
  with check (user_id = auth.uid());

create policy media_stickers_delete on public.media_stickers
  for delete using (
    public.can_see_media(media_id)
    and (user_id = auth.uid() or public.is_admin()));

create table if not exists public.sticker_pack (
  family_id  uuid not null,
  key        text not null check (key ~ '^[a-z0-9_]{1,40}$'),
  label      text check (label is null or char_length(label) <= 40),
  mime       text not null check (mime in ('image/webp', 'image/png')),
  data       text not null check (char_length(data) between 1 and 160000 and data ~ '^[A-Za-z0-9+/=]+$'),
  created_by uuid,
  created_at timestamptz not null default now(),
  primary key (family_id, key)
);

alter table public.sticker_pack enable row level security;
