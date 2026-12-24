-- 또또 006 앨범 · 20/20 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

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
