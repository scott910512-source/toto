-- 또또 006 앨범 · 19/19 조각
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
