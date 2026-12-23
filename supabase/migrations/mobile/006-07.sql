-- 또또 006 앨범 · 7/19 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

create or replace function public.guard_family_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if (new.baby -> 'desk') is distinct from (old.baby -> 'desk')
     or new.invite_code is distinct from old.invite_code
     or new.invite_expires_at is distinct from old.invite_expires_at
     or new.created_by is distinct from old.created_by then
    if not public.is_admin() or old.id is distinct from public.my_family_id() then
      raise exception '이 항목은 관리자만 바꿀 수 있습니다.' using errcode = 'insufficient_privilege';
    end if;
    if new.created_by is distinct from old.created_by and not public.is_family_owner() then
      raise exception '총관리자는 지금 총관리자만 바꿀 수 있어요.' using errcode = 'insufficient_privilege';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_family_update_trg on public.families;

create trigger guard_family_update_trg
  before update on public.families
  for each row execute function public.guard_family_update();

create or replace function public.my_invite_code()
returns text
language sql stable security definer set search_path = public as $$
  select case when public.can_upload()
         then (select invite_code from public.families
                where id = public.my_family_id()
                  and (invite_expires_at is null or invite_expires_at > now()))
         else null end;
$$;

drop function if exists public.reset_invite_code();

create or replace function public.reset_invite_code(p_days int default 7)
returns text
language plpgsql security definer set search_path = public as $$
declare
  c text;
  d int := least(greatest(coalesce(p_days, 7), 1), 30);
begin
  if not public.is_admin() then
    raise exception '관리자만 초대코드를 바꿀 수 있습니다.' using errcode = 'insufficient_privilege';
  end if;
  c := public.gen_invite_code();
  update public.families
     set invite_code = c,
         invite_expires_at = now() + make_interval(days => d)
   where id = public.my_family_id();
  return c;
end; $$;

create or replace function public.revoke_invite()
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception '관리자만 초대를 취소할 수 있습니다.' using errcode = 'insufficient_privilege';
  end if;
  update public.families
     set invite_code = null, invite_expires_at = null
   where id = public.my_family_id();
  return found;
end; $$;

create or replace function public.invite_info()
returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin()
         then (select jsonb_build_object('code', invite_code, 'expires_at', invite_expires_at)
                 from public.families where id = public.my_family_id())
         else null end;
$$;

drop policy if exists families_select on public.families;

create policy families_select on public.families
  for select using (id = public.my_family_id() and public.can_view());

create or replace function public.can_submit()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select approved and not coalesce(disabled, false) and role in ('family','gallery_only')
                     from public.profiles where id = auth.uid()), false);
$$;

drop policy if exists media_insert on public.media;

create policy media_insert on public.media
  for insert with check (
    family_id = public.my_family_id() and uploaded_by = auth.uid()
    and (public.can_upload() or (public.can_submit() and vis = 'pending'))
  );
