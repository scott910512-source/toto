-- 또또 006 앨범 · 7/21 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  code   text := upper(trim(coalesce(new.raw_user_meta_data ->> 'invite_code', '')));
  nick   text := left(coalesce(nullif(trim(regexp_replace(new.raw_user_meta_data ->> 'display_name', '[[:cntrl:]]+', ' ', 'g')), ''), split_part(new.email, '@', 1)), 30);
  fid    uuid;
  is_new boolean := false;
begin
  if code <> '' then
    select id into fid from public.families
     where invite_code = code
       and (invite_expires_at is null or invite_expires_at > now());
    if fid is null then
      raise exception '초대코드를 찾을 수 없습니다: %', code
        using errcode = 'check_violation';
    end if;
  else
    insert into public.families (name, invite_code, baby, created_by, storage_ok)
    values (nick || '네', public.gen_invite_code(), '{}'::jsonb, new.id, not exists (select 1 from public.families))
    returning id into fid;
    is_new := true;
  end if;
  insert into public.profiles (id, email, display_name, role, approved, family_id)
  values (
    new.id, new.email, nick,
    case when is_new then 'admin' else 'gallery_only' end,
    is_new,
    fid
  )
  on conflict (id) do update set family_id = excluded.family_id;
  return new;
end;
$$;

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
  if not old.storage_ok and length(new.baby::text) > 100000 then
    raise exception '이 수첩에는 더 적을 수 없어요.' using errcode = 'insufficient_privilege';
  end if;
  if new.storage_ok is distinct from old.storage_ok then
    raise exception '저장공간은 운영자만 켤 수 있습니다.' using errcode = 'insufficient_privilege';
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
