-- 또또 006 앨범 · 5/14 조각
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

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  code   text := upper(trim(coalesce(new.raw_user_meta_data ->> 'invite_code', '')));
  nick   text := coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1));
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
    insert into public.families (name, invite_code, baby, created_by)
    values (nick || '네', public.gen_invite_code(), '{}'::jsonb, new.id)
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
