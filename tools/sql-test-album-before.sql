-- ============================================================================
--  006 을 올리기 "전" 에 있던 것처럼 넣는 데이터 (sql-verify.sh 가 부른다)
--
--  · 또또네에 세 사람 더: 조부모(gallery_only) · 차단된 친척 · 승인 대기
--  · 옛 행 두 개
--      ⑤ 30 MiB 사진 — 006 의 크기 제한보다 크지만, 이미 있던 행은 그대로 남고
--        좋아요·메모도 계속 돼야 한다
--      ⑥ 미리보기가 없는 옛 사진 — 원본이 유일한 표시 파일
--  · 앞서 넣은 사진들의 미리보기·썸네일 파일
-- ============================================================================

\set ON_ERROR_STOP on

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000004', 'grandA@t.com'),
  ('a0000000-0000-0000-0000-000000000005', 'blockedA@t.com'),
  ('a0000000-0000-0000-0000-000000000006', 'pendingA@t.com');

update public.profiles set family_id = '11111111-1111-1111-1111-111111111111',
       role = 'gallery_only', approved = true
 where id = 'a0000000-0000-0000-0000-000000000004';
update public.profiles set family_id = '11111111-1111-1111-1111-111111111111',
       role = 'family', approved = true, disabled = true
 where id = 'a0000000-0000-0000-0000-000000000005';
update public.profiles set family_id = '11111111-1111-1111-1111-111111111111',
       role = 'family', approved = false
 where id = 'a0000000-0000-0000-0000-000000000006';

insert into public.media (id, family_id, storage_path, preview_path, thumb_path,
                          uploaded_by, uploader_name, caption, vis, category, type, bytes)
values
  ('f1000000-0000-0000-0000-000000000010', '11111111-1111-1111-1111-111111111111',
   '2025/02/big_o.jpg', '2025/02/big_p.jpg', '2025/02/big_t.jpg',
   'a0000000-0000-0000-0000-000000000001', '아부지요', '옛 30MB 사진', 'public', 'baby',
   'image', 31457280),
  ('f1000000-0000-0000-0000-000000000011', '11111111-1111-1111-1111-111111111111',
   '2025/03/nopv_o.jpg', null, null,
   'a0000000-0000-0000-0000-000000000001', '아부지요', '미리보기 없는 옛 사진', 'public', 'baby',
   'image', 1048576);

insert into storage.objects (bucket_id, name, owner) values
  ('family-media', '11111111-1111-1111-1111-111111111111/2026/09/new_p.jpg', 'a0000000-0000-0000-0000-000000000001'),
  ('family-media', '11111111-1111-1111-1111-111111111111/2026/09/new_t.jpg', 'a0000000-0000-0000-0000-000000000001'),
  ('family-media', '2026/05/old_p.jpg', 'a0000000-0000-0000-0000-000000000001'),
  ('family-media', '2026/05/sec_p.jpg', 'a0000000-0000-0000-0000-000000000002'),
  ('family-media', '2025/03/nopv_o.jpg', 'a0000000-0000-0000-0000-000000000001');
