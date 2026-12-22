-- 또또 006 앨범 · 4/13 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

create policy media_delete_owner on public.media
  for delete using (
    family_id = public.my_family_id() and public.can_upload()
    and (coalesce(vis, 'public') <> 'private' or uploaded_by = auth.uid() or public.is_admin())
  );

create or replace function public.toggle_like(p_media uuid)
returns uuid[]
language plpgsql security definer set search_path = public as $$
declare v uuid[];
begin
  if not public.can_view() then raise exception '권한이 없습니다.'; end if;
  update public.media
     set liked_by = case
       when auth.uid() = any(coalesce(liked_by,'{}')) then array_remove(liked_by, auth.uid())
       else array_append(coalesce(liked_by,'{}'), auth.uid()) end
   where id = p_media and family_id = public.my_family_id()
     and public.can_see_media_vis(vis, uploaded_by)
   returning liked_by into v;
  if v is null then raise exception '사진을 찾을 수 없습니다.'; end if;
  return v;
end; $$;

create or replace function public.toggle_favorite(p_media uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare v boolean;
begin
  if not public.can_view() then raise exception '권한이 없습니다.'; end if;
  update public.media set favorite = not favorite
   where id = p_media and family_id = public.my_family_id()
     and public.can_see_media_vis(vis, uploaded_by)
   returning favorite into v;
  if v is null then raise exception '사진을 찾을 수 없습니다.'; end if;
  return v;
end; $$;

create or replace function public.can_read_media_path(p text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
      from public.media m
     where p in (m.storage_path, m.preview_path, m.thumb_path)
       and m.family_id = public.my_family_id()
       and public.can_see_media_vis(m.vis, m.uploaded_by)
       and (
         p in (m.preview_path, m.thumb_path)
         or (nullif(m.preview_path, '') is null and m.type is distinct from 'video')
         or public.can_upload()
       )
  );
$$;

drop policy if exists family_media_select on storage.objects;

drop policy if exists family_media_update on storage.objects;

drop policy if exists family_media_delete on storage.objects;

create policy family_media_select on storage.objects
  for select using (
    bucket_id = 'family-media'
    and public.can_view()
    and (
      (
        (storage.foldername(name))[1] = public.my_family_id()::text
        and (
          public.can_read_media_path(name)
          or (owner = auth.uid() and public.can_upload())
          or public.is_admin()
        )
      )
      or (
        (storage.foldername(name))[1] ~ '^\d{4}$'
        and public.can_read_media_path(name)        -- 옛 경로
      )
    )
  );

create policy family_media_update on storage.objects
  for update using (
    bucket_id = 'family-media'
    and public.can_upload()
    and (
      (storage.foldername(name))[1] = public.my_family_id()::text
      or (
        (storage.foldername(name))[1] ~ '^\d{4}$'
        and public.is_my_family_media_path(name)
      )
    )
  );
