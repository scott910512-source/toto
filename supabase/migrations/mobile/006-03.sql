-- 또또 006 앨범 · 3/7 조각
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
  if new.id = auth.uid()
     and old.role = 'admin'
     and (new.role <> 'admin' or new.approved = false or coalesce(new.disabled, false)) then
    select count(*) into admin_count
      from public.profiles
     where family_id = old.family_id and role = 'admin' and approved
       and not coalesce(disabled, false);
    if admin_count <= 1 then
      raise exception '마지막 관리자는 권한을 낮출 수 없습니다. 다른 관리자를 먼저 지정하세요.';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.can_see_media_vis(p_vis text, p_uploaded_by uuid)
returns boolean
language sql stable set search_path = public as $$
  select public.can_view()
     and case coalesce(p_vis, 'public')
           when 'parents' then public.can_upload()
           when 'private' then coalesce(p_uploaded_by = auth.uid(), false) or public.is_admin()
           else true
         end;
$$;

drop policy if exists media_select       on public.media;

drop policy if exists media_update_owner on public.media;

drop policy if exists media_delete_owner on public.media;

create policy media_select on public.media
  for select using (
    family_id = public.my_family_id()
    and public.can_see_media_vis(vis, uploaded_by)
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
