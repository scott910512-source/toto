-- 또또 006 앨범 · 18/19 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

do $grants$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'grant execute on function public.album_features() to anon';
    execute 'grant execute on function public.invite_code_exists(text) to anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function public.album_features() to authenticated';
    execute 'grant execute on function public.family_role_info() to authenticated';
    execute 'grant execute on function public.pending_info() to authenticated';
    execute 'grant execute on function public.invite_info() to authenticated';
    execute 'grant execute on function public.revoke_invite() to authenticated';
    execute 'grant execute on function public.reset_invite_code(int) to authenticated';
  end if;
end $grants$;

do $stg$
begin
  if to_regclass('public.settings') is not null then
    execute 'alter table public.settings enable row level security';
    execute 'drop policy if exists settings_select on public.settings';
    execute 'drop policy if exists settings_write on public.settings';
  end if;
end $stg$;

drop policy if exists records_select on public.records;

create policy records_select on public.records
  for select using (
    family_id = public.my_family_id() and public.can_view()
    and (coalesce(data ->> 'vis', 'public') <> 'private'
         or created_by = auth.uid() or public.is_admin())
    and (public.can_upload() or created_by = auth.uid() or type in ('letter', 'growth'))
  );

drop policy if exists records_update on public.records;

create policy records_update on public.records
  for update using (family_id = public.my_family_id() and (public.is_admin() or created_by = auth.uid()))
  with check (
    family_id = public.my_family_id() and (public.is_admin() or created_by = auth.uid())
    and (public.can_upload() or (public.can_view() and type in ('letter', 'memo')))
  );

create or replace function public.records_author_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if tg_op = 'UPDATE' then
    new.creator_name := old.creator_name;
    new.created_by := old.created_by;
  else
    new.creator_name := coalesce((select nullif(trim(display_name), '') from public.profiles where id = auth.uid()), new.creator_name);
  end if;
  return new;
end $$;

revoke all on function public.records_author_guard() from public;

drop trigger if exists records_author_guard_trg on public.records;

create trigger records_author_guard_trg before insert or update on public.records
  for each row execute function public.records_author_guard();

create table if not exists public.media_private (
  media_id  uuid primary key references public.media(id) on delete cascade deferrable initially deferred,
  family_id uuid not null,
  gps       jsonb not null
);

alter table public.media_private enable row level security;

drop policy if exists media_private_select on public.media_private;

create policy media_private_select on public.media_private
  for select using (
    family_id = public.my_family_id() and public.can_upload()
    and exists (select 1 from public.media m where m.id = media_id)   -- 그 사진이 보이는 사람만 (media 의 RLS)
  );

do $mp$
begin
  revoke all on public.media_private from public;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.media_private from anon, authenticated';
    execute 'grant select on public.media_private to authenticated';
  end if;
end $mp$;

create or replace function public.media_gps_move()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.gps is null then return new; end if;
  if jsonb_typeof(new.gps) = 'object' and new.family_id is not null then
    if tg_op = 'INSERT' then
      insert into public.media_private (media_id, family_id, gps) values (new.id, new.family_id, new.gps)
        on conflict (media_id) do nothing;     -- 남의 사진 번호로 넣어 덮어쓰지 못하게
    else
      insert into public.media_private (media_id, family_id, gps) values (new.id, new.family_id, new.gps)
        on conflict (media_id) do update set gps = excluded.gps;
    end if;
  end if;
  new.gps := null;
  return new;
end $$;
