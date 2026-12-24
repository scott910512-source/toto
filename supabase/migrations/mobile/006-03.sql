-- 또또 006 앨범 · 3/22 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

create or replace function public.profile_member_sync()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.family_id is null or not exists (select 1 from public.families f where f.id = new.family_id) then return new; end if;
  insert into public.family_members (user_id, family_id, role, approved, disabled)
  values (new.id, new.family_id, coalesce(new.role, 'gallery_only'), coalesce(new.approved, false), coalesce(new.disabled, false))
  on conflict (user_id, family_id) do update
    set role = excluded.role, approved = excluded.approved, disabled = excluded.disabled;
  return new;
end;
$$;

drop trigger if exists profile_delete_guard_trg on public.profiles;

drop trigger if exists profile_member_sync_trg on public.profiles;

create trigger profile_member_sync_trg
  after insert or update of family_id, role, approved, disabled on public.profiles
  for each row execute function public.profile_member_sync();

create or replace function public.is_approved()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select approved and not coalesce(disabled, false)
                     from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.can_view()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select approved and not coalesce(disabled, false)
                     from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.can_upload()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select approved and not coalesce(disabled, false) and role in ('admin','parent')
                     from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select approved and not coalesce(disabled, false) and role = 'admin'
                     from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_family_owner()
returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() and coalesce(
    (select f.created_by is null or f.created_by = auth.uid()
       from public.families f where f.id = public.my_family_id()), false);
$$;

create or replace function public.family_role_info()
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('owner', public.is_family_owner());
$$;
