-- ============================================================================
--  006 을 올린 "뒤" 넣는 데이터와 검사 도우미 (sql-verify.sh 가 부른다)
--
--  · ⑦ 부모만(parents) 사진 — 새 경로, 원본·미리보기·썸네일 파일 모두
--  · 그 사진을 연결한 성장 기록
--  · 다른집 초대코드는 어제 만료
--  · 위조된 행 하나: 다른집 이름으로 또또네 새 경로 썸네일을 가리킨다.
--    (006 트리거 때문에 앱으로는 못 만든다. DB 주인 권한으로 억지로 넣어,
--     Storage 정책이 그래도 막는지 본다)
--  · 검사 도우미 t_try · t_signup · t_reset_days (검사 DB 에만 있다)
-- ============================================================================

\set ON_ERROR_STOP on

insert into public.media (id, family_id, storage_path, preview_path, thumb_path,
                          uploaded_by, uploader_name, caption, vis, category, type, bytes, tags)
values
  ('f1000000-0000-0000-0000-000000000020', '11111111-1111-1111-1111-111111111111',
   '11111111-1111-1111-1111-111111111111/2026/12/par_o.jpg',
   '11111111-1111-1111-1111-111111111111/2026/12/par_p.jpg',
   '11111111-1111-1111-1111-111111111111/2026/12/par_t.jpg',
   'a0000000-0000-0000-0000-000000000002', '엄마', '부모만 사진', 'parents', 'baby',
   'image', 2097152, '{첫 목욕}'),
  ('f2000000-0000-0000-0000-000000000099', '22222222-2222-2222-2222-222222222222',
   '11111111-1111-1111-1111-111111111111/2026/09/new_o.jpg',
   null,
   '11111111-1111-1111-1111-111111111111/2026/09/new_t.jpg',
   'b0000000-0000-0000-0000-000000000001', '다른엄마', '위조된 행', 'public', 'baby',
   'image', 1024, '{}');

insert into storage.objects (bucket_id, name, owner) values
  ('family-media', '11111111-1111-1111-1111-111111111111/2026/12/par_o.jpg', 'a0000000-0000-0000-0000-000000000002'),
  ('family-media', '11111111-1111-1111-1111-111111111111/2026/12/par_p.jpg', 'a0000000-0000-0000-0000-000000000002'),
  ('family-media', '11111111-1111-1111-1111-111111111111/2026/12/par_t.jpg', 'a0000000-0000-0000-0000-000000000002');

insert into public.records (id, family_id, type, data, created_by)
values ('e1000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
        'growth', '{"weight": 3.4, "mediaIds": ["f1000000-0000-0000-0000-000000000020"]}',
        'a0000000-0000-0000-0000-000000000002');

update public.families set invite_expires_at = now() - interval '1 day'
 where id = '22222222-2222-2222-2222-222222222222';

-- 질의 하나를 지금 역할로 실행해 첫 값을 글자로. 실패하면 ERR:<SQLSTATE>.
create or replace function public.t_try(q text) returns text
language plpgsql as $$
declare v text;
begin
  execute q into v;
  return coalesce(v, 'null');
exception when others then
  return 'ERR:' || sqlstate;
end $$;

-- 이 초대코드로 누가 가입하면 어떻게 되나 (DB 주인 권한으로 auth.users 에 넣어 본다)
--   joined:<가족 이름> · rejected · newfamily · rejected+newfamily(있으면 안 됨)
create or replace function public.t_signup(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare
  n0 int; n1 int; uid uuid := gen_random_uuid(); fname text;
begin
  select count(*) into n0 from public.families;
  begin
    insert into auth.users (id, email, raw_user_meta_data)
    values (uid, uid::text || '@t.com', jsonb_build_object('invite_code', p_code));
  exception when others then
    select count(*) into n1 from public.families;
    return case when n1 = n0 then 'rejected' else 'rejected+newfamily' end;
  end;
  select count(*) into n1 from public.families;
  if n1 > n0 then return 'newfamily'; end if;
  select f.name into fname
    from public.profiles p join public.families f on f.id = p.family_id
   where p.id = uid;
  return 'joined:' || coalesce(fname, '?');
end $$;

-- reset_invite_code(p_days) 를 부르고 만료까지 며칠 남았는지 (반올림)
create or replace function public.t_reset_days(p_days int) returns int
language plpgsql as $$
declare e timestamptz;
begin
  perform public.reset_invite_code(p_days);
  select (public.invite_info() ->> 'expires_at')::timestamptz into e;
  return round(extract(epoch from e - now()) / 86400)::int;
end $$;
