-- 또또 006 앨범 · 22/23 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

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

revoke all on function public.media_gps_move() from public;

drop trigger if exists media_gps_move_trg on public.media;

create trigger media_gps_move_trg before insert or update of gps on public.media
  for each row execute function public.media_gps_move();

insert into public.media_private (media_id, family_id, gps)
  select id, family_id, gps from public.media
   where gps is not null and jsonb_typeof(gps) = 'object' and family_id is not null
  on conflict (media_id) do nothing;

update public.media m set gps = null
  from public.media_private p
 where p.media_id = m.id and m.gps is not null and p.gps = m.gps;

drop policy if exists family_media_select on storage.objects;

create policy family_media_select on storage.objects
  for select using (
    bucket_id = 'family-media'
    and public.can_view()
    and (
      (
        (storage.foldername(name))[1] = public.my_family_id()::text
        and (
          case when (storage.foldername(name))[2] = 'letters' then
            owner = auth.uid()
            or exists (select 1 from public.records r
                        where r.type = 'letter' and r.id::text = (storage.foldername(objects.name))[3])
          else
            public.can_read_media_path(name)
            or (owner = auth.uid() and public.can_upload())
          end
          or public.is_admin()
        )
      )
      or (
        (storage.foldername(name))[1] ~ '^\d{4}$'
        and public.can_read_media_path(name)
      )
    )
  );
