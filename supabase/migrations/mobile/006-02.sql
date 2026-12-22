-- 또또 006 앨범 · 2/14 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

create or replace function public.media_path_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  fam  text := public.my_family_id()::text;
  ok   boolean;
  col  text;
  oldv text;
  newv text;
begin
  if auth.uid() is null then
    return new;
  end if;
  if fam is null then
    raise exception '가족이 정해지지 않은 계정입니다.' using errcode = 'insufficient_privilege';
  end if;
  foreach col in array array['storage_path', 'preview_path', 'thumb_path'] loop
    newv := case col when 'storage_path' then new.storage_path
                     when 'preview_path' then new.preview_path
                     else new.thumb_path end;
    if tg_op = 'UPDATE' then
      oldv := case col when 'storage_path' then old.storage_path
                       when 'preview_path' then old.preview_path
                       else old.thumb_path end;
      continue when newv is not distinct from oldv;
      continue when col = 'storage_path' and oldv is not null and newv = 'desk:' || oldv;
      if oldv is not null then
        raise exception '사진의 파일 경로는 바꿀 수 없습니다 (%).', col
          using errcode = 'insufficient_privilege';
      end if;
    end if;
    continue when newv is null;
    ok := left(newv, length(fam) + 1) = fam || '/'
       or left(newv, length(fam) + 6) = 'desk:' || fam || '/';
    if not ok then
      raise exception '우리 가족 폴더가 아닌 경로입니다 (%).', col
        using errcode = 'insufficient_privilege';
    end if;
    if exists (
      select 1 from public.media m
       where m.id is distinct from new.id
         and regexp_replace(newv, '^desk:', '') in (
               regexp_replace(coalesce(m.storage_path, ''), '^desk:', ''),
               regexp_replace(coalesce(m.preview_path, ''), '^desk:', ''),
               regexp_replace(coalesce(m.thumb_path, ''), '^desk:', ''))
    ) then
      raise exception '이미 다른 사진이 쓰고 있는 파일입니다 (%).', col
        using errcode = 'insufficient_privilege';
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists media_path_guard_trg on public.media;

create trigger media_path_guard_trg
  before insert or update on public.media
  for each row execute function public.media_path_guard();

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
