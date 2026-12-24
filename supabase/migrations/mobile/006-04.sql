-- 또또 006 앨범 · 4/23 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

create or replace function public.guard_profile_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare admin_count int;
begin
  if auth.uid() is null then
    return new;
  end if;
  if coalesce(current_setting('toto.switching', true), '') = 'on' and new.id = auth.uid() then
    return new;
  end if;
  if new.role is not distinct from old.role
     and new.approved is not distinct from old.approved
     and new.family_id is not distinct from old.family_id
     and new.disabled is not distinct from old.disabled then
    return new;
  end if;
  if not public.is_admin() then
    raise exception '권한은 관리자만 변경할 수 있습니다.';
  end if;
  if new.family_id is distinct from old.family_id then
    raise exception '소속 가족은 여기서 변경할 수 없습니다.';
  end if;
  if new.id <> auth.uid() and not public.is_family_owner() then
    if old.role in ('admin', 'parent') and coalesce(old.approved, false) then
      raise exception '관리자·부모 계정은 총관리자만 바꿀 수 있어요.';
    end if;
    if (new.role is distinct from old.role or (coalesce(new.approved, false) and not coalesce(old.approved, false)))
       and new.role not in ('family', 'gallery_only') then
      raise exception '관람전용·가족으로만 승인할 수 있어요. 관리자·부모 지정은 총관리자만 해요.';
    end if;
  end if;
  if new.id = auth.uid()
     and old.role = 'admin'
     and (new.role <> 'admin' or new.approved = false or coalesce(new.disabled, false)) then
    select count(*) into admin_count
      from public.family_members
     where family_id = old.family_id and role = 'admin' and approved
       and not disabled;
    if admin_count <= 1 then
      raise exception '마지막 관리자는 권한을 낮출 수 없습니다. 다른 관리자를 먼저 지정하세요.';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.can_see_media_vis(p_vis text, p_uploaded_by uuid, p_gift_to uuid[])
returns boolean
language sql stable set search_path = public as $$
  select public.can_view()
     and case coalesce(p_vis, 'public')
           when 'public'  then true
           when 'parents' then public.can_upload()
           when 'gift'    then public.can_upload() or coalesce(auth.uid() = any(p_gift_to), false)
           when 'private' then coalesce(p_uploaded_by = auth.uid(), false) or public.is_admin()
           when 'pending' then coalesce(p_uploaded_by = auth.uid(), false) or public.is_admin()
           else false
         end;
$$;

create or replace function public.can_see_media_vis(p_vis text, p_uploaded_by uuid)
returns boolean
language sql stable set search_path = public as $$
  select public.can_see_media_vis(p_vis, p_uploaded_by, null::uuid[]);
$$;

drop policy if exists media_select       on public.media;

drop policy if exists media_update_owner on public.media;

drop policy if exists media_delete_owner on public.media;

create policy media_select on public.media
  for select using (
    family_id = public.my_family_id()
    and public.can_see_media_vis(vis, uploaded_by, gift_to)
  );

create policy media_update_owner on public.media
  for update using (
    family_id = public.my_family_id() and public.can_upload()
    and (coalesce(vis, 'public') <> 'private' or uploaded_by = auth.uid() or public.is_admin())
  )
  with check (
    family_id = public.my_family_id() and public.can_upload()
    and (coalesce(vis, 'public') <> 'private' or uploaded_by = auth.uid() or public.is_admin())
  );

create policy media_delete_owner on public.media
  for delete using (
    family_id = public.my_family_id() and public.can_upload()
    and (coalesce(vis, 'public') <> 'private' or uploaded_by = auth.uid() or public.is_admin())
  );
