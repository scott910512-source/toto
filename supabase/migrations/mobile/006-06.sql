-- 또또 006 앨범 · 6/20 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

create policy family_media_delete on storage.objects
  for delete using (
    bucket_id = 'family-media'
    and (
      owner = auth.uid()
      or (
        (
          (storage.foldername(name))[1] = public.my_family_id()::text
          or (
            (storage.foldername(name))[1] ~ '^\d{4}$'
            and public.is_my_family_media_path(name)
          )
        )
        and (
          public.is_admin()
          or (public.can_upload() and public.can_read_media_path(name))
        )
      )
    )
  );

do $bucket$
begin
  if to_regclass('storage.buckets') is not null
     and exists (select 1 from information_schema.columns
                  where table_schema = 'storage' and table_name = 'buckets'
                    and column_name = 'file_size_limit')
     and exists (select 1 from information_schema.columns
                  where table_schema = 'storage' and table_name = 'buckets'
                    and column_name = 'allowed_mime_types') then
    execute $u$
      update storage.buckets
         set file_size_limit = 104857600,
             allowed_mime_types = array['image/jpeg','image/png','image/heic','image/heif',
                                        'image/webp','video/mp4','video/quicktime']
       where id = 'family-media'
    $u$;
  end if;
end $bucket$;

alter table public.families add column if not exists invite_expires_at timestamptz;

do $sok$ begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'families' and column_name = 'storage_ok') then
    alter table public.families add column storage_ok boolean not null default true;   -- 지금 있는 가족은 그대로
    alter table public.families alter column storage_ok set default false;
  end if;
end $sok$;

create or replace function public.family_storage_ok()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select storage_ok from public.families where id = public.my_family_id()), false);
$$;

create or replace function public.invite_code_exists(p_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.families
     where invite_code = upper(trim(coalesce(p_code, '')))
       and coalesce(trim(p_code), '') <> ''
       and (invite_expires_at is null or invite_expires_at > now())
  );
$$;
