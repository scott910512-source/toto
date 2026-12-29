#!/usr/bin/env bash
# ============================================================================
#  마이그레이션을 진짜 PostgreSQL 에서 돌려보고, 권한이 의도대로인지 확인한다.
#
#  왜: RLS 는 눈으로 읽어서 맞는지 알기 어렵다. 한 줄 예외 때문에 남의 집
#      사진이 열려 있던 일이 실제로 있었다. 그래서 사람이 아니라 DB 에게 묻는다.
#
#  쓰는 곳: 로컬 검사와 CI. 운영 DB 는 건드리지 않는다 (임시 DB 를 새로 만든다).
#  실행:   bash tools/sql-verify.sh
# ============================================================================
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$(pwd)
DB=toto_verify

# 어디서 돌리든 같게 동작하도록 접속 방법을 한 곳에서 정한다.
#   · CI(서비스 컨테이너): PGHOST 가 설정돼 있으면 그대로 붙는다
#   · 로컬/컨테이너: 로컬에 깔린 PostgreSQL 을 postgres 계정으로 쓴다
if [ -n "${PGHOST:-}" ]; then
  run() { psql -v ON_ERROR_STOP=1 -q "$@"; }
else
  run() {
    local args=""
    for a in "$@"; do args="$args \"$a\""; done
    su postgres -c "psql -v ON_ERROR_STOP=1 -q$args"
  }
  pg_isready -q || { service postgresql start >/dev/null 2>&1; for _ in $(seq 1 15); do pg_isready -q && break; sleep 1; done; }
fi
runf() { run -d "$DB" -f "$ROOT/$1" >/dev/null; }

pg_isready -q || { echo "❌ PostgreSQL 에 붙지 못했습니다"; exit 1; }

run -d postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null

echo "▶ 스키마 올리기"
for f in tools/sql-harness.sql supabase/schema.sql supabase/schema-v2.sql \
         supabase/schema-v3.sql supabase/migrations/004_security_fix.sql; do
  runf "$f"
  echo "  ✅ $f"
done

echo "▶ 검사용 데이터 넣기 (두 가족 · 일곱 사람 · 006 전부터 있던 사진 여섯 장)"
runf tools/sql-test-storage.sql
runf tools/sql-test-album-before.sql

A_ADMIN=a0000000-0000-0000-0000-000000000001
A_PARENT=a0000000-0000-0000-0000-000000000002
A_FAMILY=a0000000-0000-0000-0000-000000000003
B_ADMIN=b0000000-0000-0000-0000-000000000001
OLD=2026/05/old_o.jpg
SEC=2026/05/sec_o.jpg
NEW=11111111-1111-1111-1111-111111111111/2026/09/new_o.jpg
ORPHAN=2024/12/orphan_o.jpg

A_GRAND=a0000000-0000-0000-0000-000000000004
A_BLOCKED=a0000000-0000-0000-0000-000000000005
A_PENDING=a0000000-0000-0000-0000-000000000006

# "이 사람이 이 파일을 읽을 수 있나?" — 세션마다 역할을 바꿔 RLS 를 실제로 통과시켜 본다
ask() {   # ask <uid> <경로> → 1/0
  run -At -d "$DB" -f "$ROOT/tools/sql-ask.sql" -v "uid='$1'" -v "obj='$2'" 2>/dev/null | tail -1
}

# 덮어쓰기·삭제는 실제로 시도해 보고 되돌린다(rollback). 바뀐 줄 수가 답이다.
askw() {  # askw <uid> <경로> <update|delete> → 1/0
  run -At -d "$DB" -f "$ROOT/tools/sql-ask-$3.sql" -v "uid='$1'" -v "obj='$2'" 2>/dev/null | tail -1
}

# "이 사람이 이 질의를 하면?" — 결과 글자 하나, 실패면 ERR:<SQLSTATE>. 기본은 되돌린다.
askq() {  # askq <uid> <질의> [authenticated|anon] [rollback|commit]
  run -At -d "$DB" -f "$ROOT/tools/sql-ask-q.sql" -v "uid='$1'" -v "q=$2" \
      -v "r=${3:-authenticated}" -v "end=${4:-rollback}" -v "hk=${HK:-}" 2>/dev/null | tail -1
}
PASSED=0

expect() { # expect <설명> <실제> <기대>
  if [ "$2" = "$3" ]; then echo "  ✅ $1"; PASSED=$((PASSED+1)); else echo "  ❌ $1 — 기대 $3, 실제 $2"; FAILED=$((FAILED+1)); fi
}
FAILED=0

echo "▶ 005 적용 전 — 구멍이 실제로 있는지"
expect "다른집 관리자가 또또네 옛 경로 사진을 읽을 수 있다 (구멍)" "$(ask "$B_ADMIN" "$OLD")" 1
expect "다른집 관리자가 또또네 나만보기까지 읽을 수 있다 (구멍)"   "$(ask "$B_ADMIN" "$SEC")" 1
expect "다른집 관리자는 또또네 새 경로는 못 읽는다"                 "$(ask "$B_ADMIN" "$NEW")" 0

echo "▶ 005 적용"
runf supabase/migrations/005_storage_scope.sql
echo "  ✅ supabase/migrations/005_storage_scope.sql"

echo "▶ 005 적용 후 — 막혔는지, 그리고 우리 가족은 그대로인지"
expect "다른집 관리자는 또또네 옛 경로를 못 읽는다"       "$(ask "$B_ADMIN" "$OLD")" 0
expect "다른집 관리자는 또또네 나만보기를 못 읽는다"      "$(ask "$B_ADMIN" "$SEC")" 0
expect "다른집 관리자는 자기 집 옛 경로는 읽는다"        "$(ask "$B_ADMIN" "2025/01/bold_o.jpg")" 1

expect "또또네 관리자는 옛 경로를 읽는다"                "$(ask "$A_ADMIN" "$OLD")" 1
expect "또또네 관리자는 새 경로를 읽는다"                "$(ask "$A_ADMIN" "$NEW")" 1
expect "또또네 엄마는 옛 경로를 읽는다"                  "$(ask "$A_PARENT" "$OLD")" 1
expect "또또네 친척도 공개 사진은 읽는다"                "$(ask "$A_FAMILY" "$OLD")" 1

echo "▶ 나만보기"
expect "올린 사람(엄마)은 자기 나만보기를 읽는다"        "$(ask "$A_PARENT" "$SEC")" 1
expect "우리 집 관리자는 나만보기를 읽는다"              "$(ask "$A_ADMIN" "$SEC")" 1
expect "우리 집 친척은 남의 나만보기를 못 읽는다"        "$(ask "$A_FAMILY" "$SEC")" 0

echo "▶ 덮어쓰기 · 삭제 (005 가 가족 조건을 채워 넣었다)"
expect "다른집 관리자는 또또네 옛 경로 파일을 덮어쓸 수 없다"  "$(askw "$B_ADMIN" "$OLD" update)" 0
expect "다른집 관리자는 또또네 옛 경로 파일을 지울 수 없다"    "$(askw "$B_ADMIN" "$OLD" delete)" 0
expect "다른집 관리자는 또또네 새 경로 파일도 지울 수 없다"    "$(askw "$B_ADMIN" "$NEW" delete)" 0
expect "올린 사람은 자기 파일을 지울 수 있다"                 "$(askw "$A_ADMIN" "$OLD" delete)" 1
expect "우리 집 관리자는 엄마가 올린 파일도 지울 수 있다"      "$(askw "$A_ADMIN" "$SEC" delete)" 1
expect "친척(업로드 권한 없음)은 덮어쓸 수 없다"              "$(askw "$A_FAMILY" "$OLD" update)" 0

echo "▶ 연결 안 된 찌꺼기 파일"
expect "어느 사진에도 연결되지 않은 파일은 아무도 못 읽는다" "$(ask "$A_ADMIN" "$ORPHAN")" 0


# ════════════════════════════════════════════════════════════════════════════
#  006 · 앨범 — 부모만 · 원본은 부모만 · 차단 · 초대 만료 · 크기 제한 · 경로 위조
# ════════════════════════════════════════════════════════════════════════════
echo "▶ 006 적용 (두 번 — 여러 번 실행해도 안전한지)"
runf supabase/migrations/006_album.sql
runf supabase/migrations/006_album.sql
echo "  ✅ supabase/migrations/006_album.sql ×2"
runf tools/sql-test-album.sql

FA=11111111-1111-1111-1111-111111111111
PAR=f1000000-0000-0000-0000-000000000020        # 부모만 사진 (엄마가 올림)
PUB=f1000000-0000-0000-0000-000000000001        # 공개 사진 (아빠가 올림, 미리보기 있음)
BIG=f1000000-0000-0000-0000-000000000010        # 옛 30 MiB 사진
REC=e1000000-0000-0000-0000-000000000001        # 부모만 사진을 연결한 성장 기록
PAR_O=$FA/2026/12/par_o.jpg; PAR_P=$FA/2026/12/par_p.jpg; PAR_T=$FA/2026/12/par_t.jpg
NEW_P=$FA/2026/09/new_p.jpg; NEW_T=$FA/2026/09/new_t.jpg
OLD_P=2026/05/old_p.jpg
NOPV=2025/03/nopv_o.jpg
seen()   { echo "select count(*) from public.media where id = '$1'"; }
upd()    { echo "with u as (update public.media set caption = caption || '' where id = '$1' returning 1) select count(*) from u"; }
del()    { echo "with d as (delete from public.media where id = '$1' returning 1) select count(*) from d"; }
ins()    { # ins <uid> <type> <bytes> <duration|null> [vis] [path]
  echo "insert into public.media (id, storage_path, type, bytes, duration_sec, vis, uploaded_by) values (gen_random_uuid(), '${6:-$FA/2026/12/x_o.jpg}', '$2', $3, $4, '${5:-parents}', '$1') returning 'ok'"
}

echo "▶ 006 · 부모만(parents) 사진 — 목록"
expect "친척은 부모만 사진 행을 못 본다"             "$(askq "$A_FAMILY" "$(seen $PAR)")" 0
expect "조부모(gallery_only)도 못 본다"              "$(askq "$A_GRAND"  "$(seen $PAR)")" 0
expect "엄마(parent)는 본다"                         "$(askq "$A_PARENT" "$(seen $PAR)")" 1
expect "아빠(admin)는 본다"                          "$(askq "$A_ADMIN"  "$(seen $PAR)")" 1
expect "다른집 관리자는 못 본다"                     "$(askq "$B_ADMIN"  "$(seen $PAR)")" 0
expect "친척은 공개 사진 행은 본다"                  "$(askq "$A_FAMILY" "$(seen $PUB)")" 1
expect "태그가 저장된다"                             "$(askq "$A_PARENT" "select tags[1] from public.media where id = '$PAR'")" "첫 목욕"

echo "▶ 006 · 부모만 사진 — 파일 (썸네일·미리보기·원본)"
expect "친척은 부모만 원본을 못 받는다"              "$(ask "$A_FAMILY" "$PAR_O")" 0
expect "친척은 부모만 미리보기를 못 받는다"          "$(ask "$A_FAMILY" "$PAR_P")" 0
expect "친척은 부모만 썸네일을 못 받는다"            "$(ask "$A_FAMILY" "$PAR_T")" 0
expect "조부모는 부모만 미리보기를 못 받는다"        "$(ask "$A_GRAND"  "$PAR_P")" 0
expect "조부모는 부모만 썸네일을 못 받는다"          "$(ask "$A_GRAND"  "$PAR_T")" 0
expect "엄마는 부모만 원본을 받는다"                 "$(ask "$A_PARENT" "$PAR_O")" 1
expect "아빠는 부모만 미리보기를 받는다"             "$(ask "$A_ADMIN"  "$PAR_P")" 1
expect "다른집 관리자는 부모만 미리보기를 못 받는다" "$(ask "$B_ADMIN"  "$PAR_P")" 0

echo "▶ 006 · 원본은 부모만 (공개 사진도)"
expect "친척은 공개 사진 원본(새 경로)을 못 받는다"  "$(ask "$A_FAMILY" "$NEW")" 0
expect "친척은 공개 사진 미리보기는 받는다"          "$(ask "$A_FAMILY" "$NEW_P")" 1
expect "친척은 공개 사진 썸네일은 받는다"            "$(ask "$A_FAMILY" "$NEW_T")" 1
expect "친척은 공개 사진 원본(옛 경로)을 못 받는다"  "$(ask "$A_FAMILY" "$OLD")" 0
expect "친척은 옛 경로 미리보기는 받는다"            "$(ask "$A_FAMILY" "$OLD_P")" 1
expect "조부모는 공개 사진 원본을 못 받는다"         "$(ask "$A_GRAND"  "$NEW")" 0
expect "미리보기 없는 옛 사진은 친척도 원본을 받는다" "$(ask "$A_FAMILY" "$NOPV")" 1
expect "미리보기 없는 옛 사진은 조부모도 받는다"     "$(ask "$A_GRAND"  "$NOPV")" 1
expect "엄마는 공개 사진 원본을 받는다"              "$(ask "$A_PARENT" "$NEW")" 1
expect "아빠는 옛 경로 원본을 받는다"                "$(ask "$A_ADMIN"  "$OLD")" 1
expect "다른집 관리자는 또또네 미리보기 없는 옛 사진을 못 받는다" "$(ask "$B_ADMIN" "$NOPV")" 0
expect "다른집 관리자는 또또네 공개 미리보기를 못 받는다" "$(ask "$B_ADMIN" "$NEW_P")" 0
expect "나만보기: 친척은 남의 나만보기 미리보기를 못 받는다" "$(ask "$A_FAMILY" "2026/05/sec_p.jpg")" 0
expect "나만보기: 올린 엄마는 자기 원본을 받는다"    "$(ask "$A_PARENT" "$SEC")" 1

echo "▶ 006 · 성장 기록에 연결된 부모만 사진"
expect "친척에게 성장 기록은 보인다"                 "$(askq "$A_FAMILY" "select count(*) from public.records where id = '$REC'")" 1
expect "그 기록의 부모만 사진은 안 보인다"           "$(askq "$A_FAMILY" "select count(*) from public.media where id in (select (jsonb_array_elements_text(data -> 'mediaIds'))::uuid from public.records where id = '$REC')")" 0
expect "엄마에게는 연결된 사진이 보인다"             "$(askq "$A_PARENT" "select count(*) from public.media where id in (select (jsonb_array_elements_text(data -> 'mediaIds'))::uuid from public.records where id = '$REC')")" 1

echo "▶ 006 · 공개 사진을 부모만으로 바꾸면 즉시 막힌다"
expect "엄마가 공개 사진을 부모만으로 바꾼다"        "$(askq "$A_PARENT" "with u as (update public.media set vis = 'parents' where id = '$PUB' returning 1) select count(*) from u" authenticated commit)" 1
expect "바로 친척의 목록에서 빠진다"                 "$(askq "$A_FAMILY" "$(seen $PUB)")" 0
expect "바로 친척이 미리보기를 못 받는다"            "$(ask "$A_FAMILY" "$NEW_P")" 0
expect "바로 친척이 썸네일을 못 받는다"              "$(ask "$A_FAMILY" "$NEW_T")" 0
expect "엄마가 다시 공개로 되돌린다"                 "$(askq "$A_PARENT" "with u as (update public.media set vis = 'public' where id = '$PUB' returning 1) select count(*) from u" authenticated commit)" 1
expect "되돌리면 친척이 다시 본다"                   "$(ask "$A_FAMILY" "$NEW_P")" 1

echo "▶ 006 · 차단(disabled)·승인 대기 계정"
expect "차단된 친척은 사진 행을 하나도 못 본다"      "$(askq "$A_BLOCKED" "select count(*) from public.media")" 0
expect "차단된 친척은 기록도 못 본다"                "$(askq "$A_BLOCKED" "select count(*) from public.records")" 0
expect "차단된 친척은 미리보기를 못 받는다"          "$(ask "$A_BLOCKED" "$NEW_P")" 0
expect "차단된 친척은 미리보기 없는 옛 사진도 못 받는다" "$(ask "$A_BLOCKED" "$NOPV")" 0
expect "차단된 친척은 스스로 차단을 못 푼다"         "$(askq "$A_BLOCKED" "with u as (update public.profiles set disabled = false where id = '$A_BLOCKED' returning 1) select count(*) from u")" ERR:P0001
expect "엄마(관리자 아님)도 차단을 못 푼다"          "$(askq "$A_PARENT" "with u as (update public.profiles set disabled = false where id = '$A_BLOCKED' returning 1) select count(*) from u")" 0
expect "아빠(admin)는 차단을 푼다"                   "$(askq "$A_ADMIN" "with u as (update public.profiles set disabled = false where id = '$A_BLOCKED' returning 1) select count(*) from u")" 1
expect "다른집 관리자는 또또네 사람 차단을 못 푼다"  "$(askq "$B_ADMIN" "with u as (update public.profiles set disabled = false where id = '$A_BLOCKED' returning 1) select count(*) from u")" 0
expect "승인 대기 계정은 사진 행을 못 본다"          "$(askq "$A_PENDING" "select count(*) from public.media")" 0
expect "승인 대기 계정은 미리보기 없는 옛 사진을 못 받는다" "$(ask "$A_PENDING" "$NOPV")" 0

echo "▶ 006 · 고치기·지우기는 부모만"
expect "엄마는 아빠가 올린 사진을 고칠 수 있다"      "$(askq "$A_PARENT" "$(upd $PUB)")" 1
expect "엄마는 아빠가 올린 사진을 지울 수 있다"      "$(askq "$A_PARENT" "$(del $PUB)")" 1
expect "엄마는 아빠가 올린 파일도 지울 수 있다"      "$(askw "$A_PARENT" "$NEW" delete)" 1
expect "아빠는 엄마의 부모만 사진을 고칠 수 있다"    "$(askq "$A_ADMIN"  "$(upd $PAR)")" 1
expect "친척은 공개 사진을 고칠 수 없다"             "$(askq "$A_FAMILY" "$(upd $PUB)")" 0
expect "친척은 공개 사진을 지울 수 없다"             "$(askq "$A_FAMILY" "$(del $PUB)")" 0
expect "친척은 파일을 지울 수 없다"                  "$(askw "$A_FAMILY" "$NEW_P" delete)" 0
expect "다른집 관리자는 또또네 사진을 지울 수 없다"  "$(askq "$B_ADMIN"  "$(del $PUB)")" 0
expect "친척은 부모만 사진에 좋아요를 못 누른다"     "$(askq "$A_FAMILY" "select public.toggle_like('$PAR')::text")" ERR:P0001
expect "친척은 부모만 사진 즐겨찾기를 못 누른다"     "$(askq "$A_FAMILY" "select public.toggle_favorite('$PAR')::text")" ERR:P0001
expect "친척은 공개 사진엔 좋아요를 누른다"          "$(askq "$A_FAMILY" "select cardinality(public.toggle_like('$PUB'))::text")" 1
expect "아빠는 부모만 사진에 좋아요를 누른다" "$(askq "$A_ADMIN" "select cardinality(public.toggle_like('$PAR'))::text")" 1

echo "▶ 006 · 크기·길이 제한 (새 행만)"
expect "25 MiB 사진은 거부"                          "$(askq "$A_PARENT" "$(ins $A_PARENT image 26214400 null)")" ERR:23514
expect "19 MiB 사진은 된다"                          "$(askq "$A_PARENT" "$(ins $A_PARENT image 19922944 null)")" ok
expect "120 MiB 영상은 거부"                         "$(askq "$A_PARENT" "$(ins $A_PARENT video 125829120 30)")" ERR:23514
expect "90초 영상은 거부"                            "$(askq "$A_PARENT" "$(ins $A_PARENT video 52428800 90)")" ERR:23514
expect "60초 · 50 MiB 영상은 된다"                   "$(askq "$A_PARENT" "$(ins $A_PARENT video 52428800 60)")" ok
expect "모르는 공개 범위는 거부"                     "$(askq "$A_PARENT" "$(ins $A_PARENT image 1024 null bogus)")" ERR:23514
expect "친척이 공개로 올려도 승인 대기로 들어간다"   "$(askq "$A_FAMILY" "insert into public.media (id, storage_path, type, bytes, vis, uploaded_by) values (gen_random_uuid(), '$FA/2026/12/v0_o.jpg', 'image', 1024, 'public', '$A_FAMILY') returning vis")" pending
expect "옛 30 MiB 사진은 그대로 남아 있다"           "$(askq "$A_PARENT" "$(seen $BIG)")" 1
expect "옛 30 MiB 사진의 메모를 고칠 수 있다"        "$(askq "$A_PARENT" "$(upd $BIG)")" 1
expect "옛 30 MiB 사진에 좋아요를 누를 수 있다"      "$(askq "$A_FAMILY" "select cardinality(public.toggle_like('$BIG'))::text")" 1
expect "옛 사진도 크기를 더 크게 바꾸면 거부"        "$(askq "$A_PARENT" "with u as (update public.media set bytes = 41943040 where id = '$BIG' returning 1) select count(*) from u")" ERR:23514

echo "▶ 006 · 같은 집 안에서 남의 파일을 다시 가리키기 (2차 점검)"
expect "엄마는 부모만 미리보기를 가리키는 새 공개 행을 못 만든다" "$(askq "$A_PARENT" "$(ins $A_PARENT image 1024 null public "$PAR_P")")" ERR:42501
expect "엄마는 desk: 를 붙여서도 못 만든다"          "$(askq "$A_PARENT" "$(ins $A_PARENT image 1024 null public "desk:$PAR_O")")" ERR:42501
expect "아빠도 엄마 사진 썸네일을 다시 가리킬 수 없다" "$(askq "$A_ADMIN"  "$(ins $A_ADMIN image 1024 null public "$PAR_T")")" ERR:42501
expect "새 파일 경로라면 그대로 올라간다"            "$(askq "$A_PARENT" "$(ins $A_PARENT image 1024 null public "$FA/2026/12/fresh_o.jpg")")" ok

echo "▶ 006 · 가족 정보(초대코드·저장소 주소)는 승인된 사람만"
expect "차단된 친척은 가족 정보를 못 읽는다"         "$(askq "$A_BLOCKED" "select count(*) from public.families")" 0
expect "승인 대기 계정은 가족 정보를 못 읽는다"      "$(askq "$A_PENDING" "select count(*) from public.families")" 0
expect "친척은 가족 정보를 읽는다"                   "$(askq "$A_FAMILY"  "select count(*) from public.families")" 1
expect "엄마는 가족 정보를 읽는다"                   "$(askq "$A_PARENT"  "select count(*) from public.families")" 1

echo "▶ 006 · 경로 위조 (다른 집 파일을 가리키는 media 행)"
expect "다른집 관리자는 또또네 새 경로를 가리키는 행을 못 만든다" "$(askq "$B_ADMIN" "$(ins $B_ADMIN image 1024 null public "$NEW")")" ERR:42501
expect "다른집 관리자는 또또네 옛 경로를 가리키는 행을 못 만든다" "$(askq "$B_ADMIN" "$(ins $B_ADMIN image 1024 null public "$OLD")")" ERR:42501
expect "다른집 관리자는 또또네 desk: 경로도 못 만든다" "$(askq "$B_ADMIN" "$(ins $B_ADMIN image 1024 null public "desk:$NEW")")" ERR:42501
expect "미리보기 경로도 검사한다"                    "$(askq "$B_ADMIN" "insert into public.media (id, storage_path, preview_path, uploaded_by) values (gen_random_uuid(), '22222222-2222-2222-2222-222222222222/x_o.jpg', '$OLD_P', '$B_ADMIN') returning 'ok'")" ERR:42501
expect "다른집 관리자는 자기 행의 경로를 또또네 옛 경로로 못 바꾼다" "$(askq "$B_ADMIN" "with u as (update public.media set storage_path = '$OLD' where id = 'f2000000-0000-0000-0000-000000000001' returning 1) select count(*) from u")" ERR:42501
expect "다른집 관리자는 자기 행의 썸네일을 또또네 경로로 못 바꾼다" "$(askq "$B_ADMIN" "with u as (update public.media set thumb_path = '$NEW_T' where id = 'f2000000-0000-0000-0000-000000000001' returning 1) select count(*) from u")" ERR:42501
expect "다른집 관리자는 또또네 옛 경로 사진을 못 받는다 (006 후에도)" "$(ask "$B_ADMIN" "$OLD")" 0
expect "위조 행이 있어도 또또네 새 경로 원본은 안 열린다" "$(ask "$B_ADMIN" "$NEW")" 0
expect "위조 행이 있어도 또또네 새 경로 썸네일은 안 열린다" "$(ask "$B_ADMIN" "$NEW_T")" 0
expect "위조 행이 있어도 덮어쓸 수 없다"             "$(askw "$B_ADMIN" "$NEW" update)" 0
expect "위조 행이 있어도 지울 수 없다"               "$(askw "$B_ADMIN" "$NEW_T" delete)" 0
expect "엄마는 우리 가족 경로로 올릴 수 있다"        "$(askq "$A_PARENT" "$(ins $A_PARENT image 1024 null public "$FA/2026/12/ok_o.jpg")")" ok
expect "원본을 데스크탑으로 옮기기 (x → desk:x) 는 된다" "$(askq "$A_PARENT" "with u as (update public.media set storage_path = 'desk:' || storage_path where id = '$PUB' returning 1) select count(*) from u")" 1
expect "옛 경로 원본도 desk: 로 옮길 수 있다"        "$(askq "$A_ADMIN" "with u as (update public.media set storage_path = 'desk:' || storage_path where id = 'f1000000-0000-0000-0000-000000000002' returning 1) select count(*) from u")" 1
expect "그 밖의 경로 바꾸기는 우리 가족 안에서도 안 된다" "$(askq "$A_PARENT" "with u as (update public.media set storage_path = '$FA/2026/12/other_o.jpg' where id = '$PUB' returning 1) select count(*) from u")" ERR:42501

echo "▶ 006 · 데스크탑 주소(baby.desk)·초대코드는 admin 만"
expect "엄마는 데스크탑 주소를 바꿀 수 없다"         "$(askq "$A_PARENT" "update public.families set baby = jsonb_set(baby, '{desk}', jsonb_build_object('url', 'https://evil.example', 'enabled', true)) where id = '$FA' returning 'ok'")" ERR:42501
expect "엄마는 아기 정보(이름)는 바꿀 수 있다"       "$(askq "$A_PARENT" "update public.families set baby = baby || jsonb_build_object('name', '또또2') where id = '$FA' returning 'ok'")" ok
expect "아빠(admin)는 데스크탑 주소를 바꿀 수 있다"  "$(askq "$A_ADMIN" "update public.families set baby = jsonb_set(baby, '{desk}', jsonb_build_object('url', 'https://desk.example', 'enabled', true)) where id = '$FA' returning 'ok'")" ok
expect "엄마는 초대코드를 직접 바꿀 수 없다"         "$(askq "$A_PARENT" "update public.families set invite_code = 'MOMSET' where id = '$FA' returning 'ok'")" ERR:42501

echo "▶ 006 · 초대코드 만료·취소"
expect "만료일 없는 지금 코드는 계속 유효 (가입 전 확인)" "$(askq "" "select public.invite_code_exists('AAAAAA')::text" anon)" true
expect "만료된 코드는 없는 코드로 본다"              "$(askq "" "select public.invite_code_exists('BBBBBB')::text" anon)" false
expect "만료일 없는 코드로 가입하면 그 가족에 붙는다" "$(askq "" "select public.t_signup('AAAAAA')" anon)" "joined:또또네"
expect "만료된 코드로 가입하면 거부, 새 가족도 안 생긴다" "$(askq "" "select public.t_signup('BBBBBB')" anon)" rejected
expect "틀린 코드로 가입하면 거부, 새 가족도 안 생긴다" "$(askq "" "select public.t_signup('ZZZZZZ')" anon)" rejected
expect "코드 없이 가입하면 새 가족 (004 그대로)"     "$(askq "" "select public.t_signup('')" anon)" newfamily
expect "취소된 코드로 가입하면 거부, 새 가족도 안 생긴다" "$(askq "$A_ADMIN" "with r as (select public.revoke_invite() as x) select public.t_signup('AAAAAA') from r")" rejected
expect "다른집 admin 이 새 코드를 만들면 그 코드로 가입된다" "$(askq "$B_ADMIN" "with r as (select public.reset_invite_code(7) as c) select public.t_signup(c) from r")" "joined:다른집"
expect "새 코드 기본 만료는 7일"                     "$(askq "$A_ADMIN" "select public.t_reset_days(7)::text")" 7
expect "만료는 최대 30일"                            "$(askq "$A_ADMIN" "select public.t_reset_days(99)::text")" 30
expect "인자 없이 부르던 예전 앱도 된다 (7일)"       "$(askq "$A_ADMIN" "select length(public.reset_invite_code())::text")" 6
expect "invite_info: admin 은 코드를 본다"           "$(askq "$A_ADMIN" "select public.invite_info() ->> 'code'")" AAAAAA
expect "invite_info: 만료일 칸이 있다"               "$(askq "$B_ADMIN" "select (public.invite_info() ? 'expires_at')::text")" true
expect "invite_info: 엄마(parent)는 null"            "$(askq "$A_PARENT" "select public.invite_info()::text")" null
expect "invite_info: 친척은 null"                    "$(askq "$A_FAMILY" "select public.invite_info()::text")" null
expect "revoke_invite: 엄마는 못 한다"               "$(askq "$A_PARENT" "select public.revoke_invite()::text")" ERR:42501
expect "revoke_invite: 친척은 못 한다"               "$(askq "$A_FAMILY" "select public.revoke_invite()::text")" ERR:42501
expect "revoke_invite: admin 은 한다"                "$(askq "$A_ADMIN" "select public.revoke_invite()::text")" true
expect "reset_invite_code: 엄마는 못 한다"           "$(askq "$A_PARENT" "select public.reset_invite_code(7)")" ERR:42501
expect "reset_invite_code: 친척은 못 한다"           "$(askq "$A_FAMILY" "select public.reset_invite_code(7)")" ERR:42501
expect "만료된 코드는 my_invite_code 에서 숨긴다"        "$(askq "$B_ADMIN" "select public.my_invite_code()::text")" null

echo "▶ 006 · 관람자 사진 올리기 → 관리자 승인"
PEN=f1000000-0000-0000-0000-000000000030
PEN2=f1000000-0000-0000-0000-000000000031
vins() { # vins <uid> <id> <vis> → vis
  echo "insert into public.media (id, storage_path, preview_path, thumb_path, type, bytes, vis, uploaded_by) values ('$2', '$FA/2026/12/$2_o.jpg', '$FA/2026/12/$2_p.jpg', '$FA/2026/12/$2_t.jpg', 'image', 1024, '$3', '$1') returning vis"
}
setvis() { echo "with u as (update public.media set vis = '$2' where id = '$1' returning 1) select count(*) from u"; }
expect "친척이 올린 사진은 승인 대기가 된다"          "$(askq "$A_FAMILY" "$(vins $A_FAMILY $PEN public)" authenticated commit)" pending
expect "올린 친척은 자기 대기 사진을 본다"            "$(askq "$A_FAMILY" "$(seen $PEN)")" 1
expect "조부모는 남의 대기 사진을 못 본다"            "$(askq "$A_GRAND"  "$(seen $PEN)")" 0
expect "엄마(parent)도 대기 사진을 못 본다"           "$(askq "$A_PARENT" "$(seen $PEN)")" 0
expect "아빠(admin)는 대기 사진을 본다"               "$(askq "$A_ADMIN"  "$(seen $PEN)")" 1
expect "다른집 관리자는 못 본다"                      "$(askq "$B_ADMIN"  "$(seen $PEN)")" 0
run -d "$DB" -c "insert into storage.objects (bucket_id, name, owner) values ('family-media', '$FA/2026/12/${PEN}_p.jpg', '$A_FAMILY'), ('family-media', '$FA/2026/12/${PEN}_o.jpg', '$A_FAMILY')" >/dev/null
expect "조부모는 대기 사진 미리보기를 못 받는다"      "$(ask "$A_GRAND"  "$FA/2026/12/${PEN}_p.jpg")" 0
expect "올린 친척은 자기 대기 미리보기를 받는다"      "$(ask "$A_FAMILY" "$FA/2026/12/${PEN}_p.jpg")" 1
expect "올린 친척도 원본은 못 받는다 (원본은 부모만)" "$(ask "$A_FAMILY" "$FA/2026/12/${PEN}_o.jpg")" 0
expect "아빠는 대기 사진 원본을 받는다"               "$(ask "$A_ADMIN"  "$FA/2026/12/${PEN}_o.jpg")" 1
expect "pending_info: 아빠에게 1장"                   "$(askq "$A_ADMIN"  "select public.pending_info() ->> 'count'")" 1
expect "pending_info: 엄마(parent)에겐 0"             "$(askq "$A_PARENT" "select public.pending_info() ->> 'count'")" 0
expect "친척은 스스로 승인 못 한다"                   "$(askq "$A_FAMILY" "$(setvis $PEN public)")" 0
expect "엄마(parent)는 승인 못 한다"                  "$(askq "$A_PARENT" "$(setvis $PEN public)")" 0
expect "부모는 처음부터 승인 대기로 올릴 수 없다"     "$(askq "$A_PARENT" "$(vins $A_PARENT $PEN2 pending)")" ERR:42501
expect "차단된 친척은 올릴 수 없다"                   "$(askq "$A_BLOCKED" "$(vins $A_BLOCKED $PEN2 public)")" ERR:42501
expect "승인 대기 계정은 올릴 수 없다"                "$(askq "$A_PENDING" "$(vins $A_PENDING $PEN2 public)")" ERR:42501
expect "친척은 우리 가족 폴더에 파일을 올린다"        "$(askq "$A_FAMILY" "insert into storage.objects (bucket_id, name, owner) values ('family-media', '$FA/2026/12/up_o.jpg', '$A_FAMILY') returning 'ok'")" ok
expect "친척은 다른 집 폴더에 파일을 못 올린다"       "$(askq "$A_FAMILY" "insert into storage.objects (bucket_id, name, owner) values ('family-media', '22222222-2222-2222-2222-222222222222/x_o.jpg', '$A_FAMILY') returning 'ok'")" ERR:42501
expect "아빠가 승인한다 (공개)"                       "$(askq "$A_ADMIN"  "$(setvis $PEN public)" authenticated commit)" 1
expect "승인 뒤엔 조부모도 본다"                      "$(askq "$A_GRAND"  "$(seen $PEN)")" 1
expect "승인 뒤엔 조부모가 미리보기를 받는다"         "$(ask "$A_GRAND"  "$FA/2026/12/${PEN}_p.jpg")" 1
expect "승인 대기로 되돌릴 수 없다"                   "$(askq "$A_ADMIN"  "$(setvis $PEN pending)")" ERR:42501
expect "승인된 사진은 올린 친척도 못 지운다"          "$(askq "$A_FAMILY" "$(del $PEN)")" 0
expect "친척이 두 번째 사진을 올린다"                 "$(askq "$A_GRAND"  "$(vins $A_GRAND $PEN2 public)" authenticated commit)" pending
expect "남(친척)의 대기 사진은 못 지운다"             "$(askq "$A_FAMILY" "$(del $PEN2)")" 0
expect "올린 사람은 승인 전 사진을 지운다 (취소)"     "$(askq "$A_GRAND"  "$(del $PEN2)")" 1
expect "아빠는 대기 사진을 지운다 (거절)"             "$(askq "$A_ADMIN"  "$(del $PEN2)")" 1

echo "▶ 006 · 관람자는 동영상 원본(재생)을 못 받는다 — 미리보기가 없어도"
VID=f1000000-0000-0000-0000-000000000077; VID_O=$FA/2026/12/vid_o.mp4
run -d "$DB" -c "insert into public.media (id, family_id, storage_path, preview_path, thumb_path, uploaded_by, uploader_name, caption, vis, category, type, bytes) values ('$VID', '$FA', '$VID_O', null, null, '$A_ADMIN', '아부지요', '영상', 'public', 'baby', 'video', 1024)" \
    -c "insert into storage.objects (bucket_id, name, owner) values ('family-media', '$VID_O', '$A_ADMIN')" >/dev/null
expect "친척은 미리보기 없는 영상 원본을 못 받는다"   "$(ask "$A_FAMILY" "$VID_O")" 0
expect "조부모도 영상 원본을 못 받는다"               "$(ask "$A_GRAND"  "$VID_O")" 0
expect "엄마(parent)는 영상 원본을 받는다 (재생)"     "$(ask "$A_PARENT" "$VID_O")" 1
expect "미리보기 없는 옛 사진은 여전히 친척이 받는다" "$(ask "$A_FAMILY" "$NOPV")" 1

echo "▶ 006 · 👀 사진 조회수"
view() { askq "$1" "select public.media_view('$2'); select 'ok'" authenticated commit; }
stat() { askq "$1" "select coalesce(public.media_view_stats('$2') ->> '$3', 'null')"; }
expect "할머니가 공개 사진을 본다"                    "$(view "$A_GRAND"  "$PUB")" ok
expect "할머니가 바로 다시 열어도 한 번"              "$(view "$A_GRAND"  "$PUB")" ok
expect "친척도 본다"                                  "$(view "$A_FAMILY" "$PUB")" ok
expect "아빠는 조회수를 본다 (2명 2회)"               "$(stat "$A_ADMIN"  "$PUB" total)" 2
expect "누가 봤는지 이름이 나온다"                    "$(askq "$A_ADMIN" "select jsonb_array_length(public.media_view_stats('$PUB') -> 'people')")" 2
run -d "$DB" -c "update public.media_views set last_at = now() - interval '11 minutes' where user_id = '$A_GRAND'" >/dev/null
expect "10분 지나 다시 보면 하나 더"                  "$(view "$A_GRAND"  "$PUB")" ok
expect "그래서 3회"                                   "$(stat "$A_ADMIN"  "$PUB" total)" 3
expect "친척은 조회수를 못 본다"                      "$(stat "$A_FAMILY" "$PUB" total)" null
expect "다른집 관리자는 조회수를 못 본다"             "$(stat "$B_ADMIN"  "$PUB" total)" null
expect "친척이 부모만 사진을 열어도 세지 않는다"      "$(view "$A_FAMILY" "$PAR")" ok
expect "부모만 사진 조회수 0"                         "$(stat "$A_ADMIN"  "$PAR" total)" 0
expect "다른집 관리자가 또또네 사진을 열어도 세지 않는다" "$(view "$B_ADMIN" "$PUB")" ok
expect "그래도 3회"                                   "$(stat "$A_ADMIN"  "$PUB" total)" 3
echo "▶ v9.26 · 📊 사진 통계 (총관리자만)"
astat() { askq "$1" "select coalesce((public.album_stats('${3:-{\}}') #>> '{$2}'), 'null')" "${4:-authenticated}"; }
expect "아빠: 모두 3번"                               "$(astat "$A_ADMIN" views)" 3
expect "아빠: 가장 많이 본 사진이 맨 위"              "$(astat "$A_ADMIN" top,views,0,id)" "$PUB"
expect "아빠: 그 사진을 2명이 봤다"                   "$(astat "$A_ADMIN" top,views,0,people)" 2
expect "아빠: 친척만 순위도 3번"                      "$(astat "$A_ADMIN" top,kin,0,n)" 3
expect "빼 달라는 계정은 세지 않는다"                 "$(astat "$A_ADMIN" views "{$A_GRAND}")" 1
expect "사람 목록에서도 빠진다"                       "$(askq "$A_ADMIN" "select count(*) from jsonb_array_elements(public.album_stats(array['$A_GRAND']::uuid[]) -> 'people') x where x ->> 'id' = '$A_GRAND'")" 0
run -d "$DB" -c "update public.media set vis = 'parents' where id = '$PUB'" >/dev/null
expect "가린 사진은 순위에 안 나온다"                 "$(astat "$A_ADMIN" top,views,0,id)" null
run -d "$DB" -c "update public.media set vis = 'public' where id = '$PUB'" >/dev/null
expect "친척은 통계를 못 본다"                        "$(astat "$A_FAMILY" views)" null
expect "부모도 통계를 못 본다"                        "$(astat "$A_PARENT" views)" null
expect "로그인 안 하면 못 부른다"                     "$(astat "" views "{}" anon)" ERR:42501
expect "다른집 관리자에게 또또네 숫자는 안 나온다"    "$(astat "$B_ADMIN" views)" 0
expect "조회 기록 표를 직접 읽을 수 없다"             "$(askq "$A_ADMIN"  "select count(*) from public.media_views")" ERR:42501
expect "조회 기록을 직접 넣을 수 없다"                "$(askq "$A_FAMILY" "insert into public.media_views (media_id, user_id, n) values ('$PUB', '$A_FAMILY', 99) returning 1")" ERR:42501
expect "로그인 전(anon)은 부를 수 없다"               "$(askq "" "select public.media_view('$PUB')" anon)" ERR:42501

echo "▶ 006 · 💬 사진 댓글"
one() { run -At -d "$DB" -c "$1"; }
cmt() { askq "$1" "insert into public.media_comments (media_id, body, user_id, author_name) values ('$2', '$3', '$B_ADMIN', '가짜') returning author_name || '|' || (user_id = '$1')::text" authenticated commit; }
ncmt() { askq "$1" "select count(*) from public.media_comments where media_id = '$2'"; }
expect "할머니가 공개 사진에 댓글 (이름·작성자는 DB 가 채운다)" "$(cmt "$A_GRAND" "$PUB" "너무 예쁘다")" "$(run -At -d "$DB" -c "select display_name from public.profiles where id = '$A_GRAND'")|true"
expect "아빠도 댓글"                                  "$(cmt "$A_ADMIN" "$PUB" "고마워요")" "$(run -At -d "$DB" -c "select display_name from public.profiles where id = '$A_ADMIN'")|true"
expect "친척은 할머니 댓글을 못 보고 아빠 댓글만 본다" "$(askq "$A_FAMILY" "select string_agg(body, ',') from public.media_comments where media_id = '$PUB'")" "고마워요"
expect "할머니는 자기 댓글과 아빠 댓글을 본다"         "$(ncmt "$A_GRAND" "$PUB")" 2
expect "엄마·아빠는 전부 본다"                         "$(ncmt "$A_PARENT" "$PUB")|$(ncmt "$A_ADMIN" "$PUB")" "2|2"
UPB=$(one "select uploaded_by from public.media where id = '$PUB'")
one "update public.media set uploaded_by = '$A_FAMILY' where id = '$PUB'" >/dev/null
expect "자기가 올린 사진에 달린 댓글은 친척도 본다"     "$(ncmt "$A_FAMILY" "$PUB")" 2
one "update public.media set uploaded_by = '$UPB' where id = '$PUB'" >/dev/null
expect "다른집 관리자는 댓글을 못 본다"               "$(ncmt "$B_ADMIN"  "$PUB")" 0
expect "다른집 관리자는 댓글을 못 단다"               "$(cmt "$B_ADMIN" "$PUB" "침입")" ERR:42501
expect "친척은 부모만 사진에 댓글을 못 단다"          "$(cmt "$A_FAMILY" "$PAR" "몰래")" ERR:42501
expect "차단된 친척은 댓글을 못 단다"                 "$(cmt "$A_BLOCKED" "$PUB" "차단")" ERR:42501
expect "빈 댓글은 안 된다"                            "$(cmt "$A_GRAND" "$PUB" "   ")" ERR:23514
expect "501자는 안 된다"                              "$(cmt "$A_GRAND" "$PUB" "$(printf '가%.0s' $(seq 1 501))")" ERR:23514
GC=$(run -At -d "$DB" -c "select id from public.media_comments where user_id = '$A_GRAND' limit 1")
# ↩️ 답글 (v9.21)
rep() { askq "$1" "insert into public.media_comments (media_id, body, reply_to) values ('$2', '$3', '$4') returning 'ok'" authenticated commit; }
sees() { askq "$1" "select count(*) from public.media_comments where body = '$2'"; }
expect "아빠가 할머니 댓글에 답글"                     "$(rep "$A_ADMIN" "$PUB" "답글하나" "$GC")" ok
expect "답글은 할머니·엄마·아빠만 본다 (다른 친척 X)"  "$(sees "$A_GRAND" 답글하나)|$(sees "$A_PARENT" 답글하나)|$(sees "$A_ADMIN" 답글하나)|$(sees "$A_FAMILY" 답글하나)|$(sees "$B_ADMIN" 답글하나)" "1|1|1|0|0"
one "update public.media set uploaded_by = '$A_FAMILY' where id = '$PUB'" >/dev/null
expect "사진을 올린 친척도 답글은 못 본다"             "$(sees "$A_FAMILY" 답글하나)" 0
one "update public.media set uploaded_by = '$UPB' where id = '$PUB'" >/dev/null
RC=$(one "select id from public.media_comments where body = '답글하나'")
expect "할머니가 답글에 또 답글 → 아빠는 보고 친척은 못 본다" "$(rep "$A_GRAND" "$PUB" "답글둘" "$RC")|$(sees "$A_ADMIN" 답글둘)|$(sees "$A_FAMILY" 답글둘)" "ok|1|0"
expect "안 보이는 댓글에는 답글을 못 단다"             "$(rep "$A_FAMILY" "$PUB" "몰래" "$GC")" ERR:42501
expect "다른 사진의 댓글에는 답글을 못 단다"           "$(rep "$A_ADMIN" "$PAR" "엉뚱" "$GC")" ERR:42501
expect "답글을 일반 댓글로 바꿔 공개할 수 없다"        "$(askq "$A_ADMIN" "with u as (update public.media_comments set reply_to = null where id = '$RC' returning reply_to) select count(*) from u where reply_to = '$GC'")" 1
one "delete from public.media_comments where id = '$RC'" >/dev/null
expect "댓글을 지우면 그 답글도 지워진다"              "$(one "select count(*) from public.media_comments where body = '답글둘'")" 0
# ❤️ 누른 사람 이름은 관리자만
LK=$(one "select coalesce(liked_by::text, '') from public.media where id = '$PUB'")
one "update public.media set liked_by = array['$A_GRAND'::uuid] where id = '$PUB'" >/dev/null
lnames() { askq "$1" "select coalesce(public.media_like_names('$PUB')::text, 'null')" "${2:-authenticated}"; }
expect "좋아요 누른 사람 — 관리자만 이름을 본다"       "$(lnames "$A_ADMIN")|$(lnames "$A_PARENT")|$(lnames "$A_FAMILY")|$(lnames "$B_ADMIN")" "[\"$(one "select display_name from public.profiles where id = '$A_GRAND'")\"]|null|null|null"
expect "로그인 전(anon)은 부를 수 없다"                "$(lnames "" anon)" ERR:42501
one "update public.media set liked_by = nullif('$LK', '')::uuid[] where id = '$PUB'" >/dev/null
expect "남의 댓글은 못 고친다"                        "$(askq "$A_FAMILY" "with u as (update public.media_comments set body = '바꿈' where id = '$GC' returning 1) select count(*) from u")" 0
expect "내 댓글은 고친다 (이름은 그대로)"             "$(askq "$A_GRAND" "with u as (update public.media_comments set body = '정말 예쁘다', author_name = '사칭' returning author_name) select count(*) from u where author_name <> '사칭'")" 1
expect "남의 댓글은 못 지운다"                        "$(askq "$A_FAMILY" "with d as (delete from public.media_comments where id = '$GC' returning 1) select count(*) from d")" 0
expect "관리자는 남의 댓글을 지운다"                  "$(askq "$A_ADMIN"  "with d as (delete from public.media_comments where id = '$GC' returning 1) select count(*) from d")" 1
expect "로그인 전(anon)은 못 본다"                    "$(askq "" "select count(*) from public.media_comments" anon)" ERR:42501

echo "▶ 006 · 📊 전송량 추정"
uadd() { askq "$1" "select public.usage_add($2); select 'ok'" authenticated commit; }
expect "할머니 몫 1MB 더하기"                          "$(uadd "$A_GRAND" 1048576)" ok
expect "아빠 몫 2MB 더하기"                            "$(uadd "$A_ADMIN" 2097152)" ok
expect "음수는 무시"                                   "$(uadd "$A_GRAND" -999999)" ok
expect "아빠는 가족 합계를 본다 (3MB)"                 "$(askq "$A_ADMIN"  "select public.usage_info() ->> 'bytes'")" 3145728
expect "한 번에 500MB 넘게는 못 더한다"                "$(uadd "$A_GRAND" 9999999999)" ok
expect "그래서 합계 503MB"                             "$(askq "$A_ADMIN"  "select public.usage_info() ->> 'bytes'")" $((3145728 + 524288000))
expect "친척은 합계를 못 본다"                         "$(askq "$A_FAMILY" "select coalesce(public.usage_info()::text, 'null')")" null
expect "다른집 관리자에겐 0 (가족별)"                  "$(askq "$B_ADMIN"  "select public.usage_info() ->> 'bytes'")" 0
expect "차단된 친척은 더하지 못한다 (조용히 무시)"     "$(uadd "$A_BLOCKED" 1048576)" ok
expect "그래도 503MB"                                  "$(askq "$A_ADMIN"  "select public.usage_info() ->> 'bytes'")" $((3145728 + 524288000))
expect "표를 직접 읽을 수 없다"                        "$(askq "$A_ADMIN"  "select count(*) from public.usage_meter")" ERR:42501
expect "주기 시작일은 청구일(기본 20일)"               "$(askq "$A_ADMIN"  "select extract(day from (public.usage_info() ->> 'cycle_start')::date)")" 20
expect "로그인 전(anon)은 부를 수 없다"                "$(askq "" "select public.usage_add(1)" anon)" ERR:42501

echo "▶ 006 · 📣 새 소식 알림"
EP=https://web.push.apple.com/send
expect "열쇠가 등록되기 전에는 닫혀 있다"              "$(HK=test-key askq "$A_ADMIN" "select public.push_claim('media', '$A_ADMIN', 1)")" ERR:42501
run -At -d "$DB" -c "insert into public.push_secret (hash) values (encode(sha256(convert_to('test-key', 'UTF8')), 'hex')) on conflict (id) do update set hash = excluded.hash" >/dev/null
expect "열쇠 없이(앱에서 바로)는 받을 기기를 못 꺼낸다" "$(HK= askq "$A_ADMIN" "select public.push_claim('media', '$A_ADMIN', 1)")" ERR:42501
expect "틀린 열쇠도 안 된다"                           "$(HK=wrong askq "$A_ADMIN" "select public.push_claim('media', '$A_ADMIN', 1)")" ERR:42501
expect "승인 대기자가 관리자 기기를 못 꺼낸다"         "$(HK= askq "$A_PENDING" "select public.push_claim('signup', '$A_PENDING', 1)")" ERR:42501
expect "열쇠 표는 못 읽는다"                           "$(askq "$A_ADMIN" "select hash from public.push_secret")" ERR:42501
expect "옛 settings 표는 다른 가족 관리자가 못 읽는다"  "$(askq "$B_ADMIN" "select count(*) from public.settings")" 0
expect "우리 가족도 안 읽는다 (안 쓰는 표) · 자료는 남아 있다" "$(askq "$A_ADMIN" "select count(*) from public.settings")|$(run -At -d "$DB" -c "select count(*) from public.settings")" "0|1"
one "insert into public.push_quiet (family_id, enabled) select id, false from public.families on conflict (family_id) do update set enabled = false" >/dev/null   # 검사가 밤에 돌아도 같은 결과
HK=test-key    # 여기부터는 알림 함수가 부르는 것처럼
KEY_P=$(printf 'B%.0s' $(seq 1 87)); KEY_A=$(printf 'a%.0s' $(seq 1 22))
psub() { askq "$1" "select public.push_subscribe('$EP/$2', '$KEY_P', '$KEY_A', ${3:-jsonb_build_object()})" authenticated commit; }
expect "아빠 폰 알림 켜기"                             "$(psub "$A_ADMIN"  admin)" true
expect "엄마 폰 알림 켜기"                             "$(psub "$A_PARENT" parent)" true
expect "친척 폰 (댓글 알림은 끔)"                      "$(psub "$A_FAMILY" family "jsonb_build_object('comment', false)")" true
expect "할머니 폰"                                     "$(psub "$A_GRAND"  grand)" true
expect "다른집 관리자 폰"                              "$(psub "$B_ADMIN"  other)" true
expect "남의 기기 주소를 다른 열쇠로 못 가져간다"      "$(askq "$B_ADMIN" "select public.push_subscribe('$EP/admin', '${KEY_P/B/C}', '$KEY_A')" authenticated commit)" false
expect "〃 아빠 기기는 그대로 아빠 것"                 "$(askq "$A_ADMIN" "select coalesce(public.push_mine('$EP/admin')::text, 'null')")" "{}"
expect "같은 폰에서 계정만 바꾸면(열쇠 같음) 옮겨진다"  "$(psub "$B_ADMIN" admin)|$(psub "$A_ADMIN" admin)" "true|true"
expect "차단된 친척은 못 켠다"                         "$(psub "$A_BLOCKED" blocked)" false
expect "http 주소는 안 된다"                           "$(askq "$A_GRAND" "select public.push_subscribe('http://x/y', '$KEY_P', '$KEY_A')" authenticated commit)" ERR:23514
expect "구독 표를 직접 읽을 수 없다"                   "$(askq "$A_ADMIN" "select count(*) from public.push_subs")" ERR:42501
expect "내 기기 설정 보기"                             "$(askq "$A_FAMILY" "select public.push_mine('$EP/family') ->> 'comment'")" false
expect "남의 기기 설정은 안 보인다"                    "$(askq "$A_GRAND" "select coalesce(public.push_mine('$EP/family')::text, 'null')")" null
newm() { # newm <id> <올린 사람> <vis> <type>
  run -At -d "$DB" -c "insert into public.media (id, storage_path, type, vis, uploaded_by, family_id) values ('$1', '$FA/2026/12/$1_o.jpg', '${4:-image}', '$3', '$2', '$FA')" >/dev/null
}
claim() { askq "$1" "with c as (select public.push_claim('$2', '$3', ${4:-1}) j) select coalesce(j ->> 'skip', jsonb_array_length(j -> 'targets')::text) from c" authenticated commit; }
claimt() { askq "$1" "select string_agg(t ->> 'endpoint', ',' order by t ->> 'endpoint') from jsonb_array_elements(public.push_claim('$2', '$3', 1) -> 'targets') t" authenticated commit; }
claimj() { askq "$1" "select public.push_claim('$2', '$3', ${4:-1}) ->> '$5'" authenticated commit; }
M1=c1000000-0000-0000-0000-000000000001; M2=c1000000-0000-0000-0000-000000000002
M3=c1000000-0000-0000-0000-000000000003; M4=c1000000-0000-0000-0000-000000000004
newm $M1 "$A_PARENT" public; newm $M2 "$A_PARENT" public; newm $M3 "$A_ADMIN" parents; newm $M4 "$A_GRAND" pending
expect "엄마가 공개 사진 3장 → 문구"                   "$(claimj "$A_PARENT" media $M1 3 body)" "$(run -At -d "$DB" -c "select display_name from public.profiles where id = '$A_PARENT'")님이 사진 3장을 올렸어요"
expect "같은 사진은 두 번 안 알린다"                   "$(claim "$A_PARENT" media $M1)" dup
expect "2분 안에 또 올리면 알림 하나로 (cooldown)"     "$(claim "$A_PARENT" media $M2)" cooldown
run -At -d "$DB" -c "update public.push_log set at = now() - interval '5 minutes'" >/dev/null
expect "공개 사진 → 아빠·친척·할머니 3명 (나·다른집 빼고)" "$(claim "$A_PARENT" media $M2)" 3
expect "남이 올린 사진으로는 못 알린다"                "$(claim "$A_ADMIN" media $M1)" not_found
expect "부모만 사진 → 엄마 1명"                        "$(claim "$A_ADMIN" media $M3)" 1
expect "승인 대기 사진 → 관리자(아빠) 1명"             "$(claim "$A_GRAND" media $M4)" 1
expect "승인 대기 문구"                                "$(run -At -d "$DB" -c "delete from public.push_log where ref = '$M4'" >/dev/null; claimj "$A_GRAND" media $M4 1 title)" "⏳ 승인할 사진이 있어요"
run -At -d "$DB" -c "update public.media set uploaded_at = now() - interval '2 hours' where id = '$M2'; delete from public.push_log where ref = '$M2'" >/dev/null
expect "30분 지난 사진은 안 알린다"                    "$(claim "$A_PARENT" media $M2)" not_found
CM=$(run -At -d "$DB" -c "insert into public.media_comments (media_id, family_id, user_id, author_name, body) values ('$M1', '$FA', '$A_GRAND', '할머니', '예쁘다') returning id")
expect "할머니 댓글(엄마 사진) → 아빠·엄마 (관리자 + 올린 사람만)" "$(claim "$A_GRAND" comment "$CM")" 2
expect "같은 댓글은 두 번 안 알린다"                   "$(claim "$A_GRAND" comment "$CM")" dup
CM2=$(run -At -d "$DB" -c "insert into public.media_comments (media_id, family_id, user_id, author_name, body) values ('$M3', '$FA', '$A_PARENT', '엄마', '귀엽다') returning id")
expect "엄마 댓글(아빠 사진) → 아빠 1명 (나는 빼고)"   "$(claim "$A_PARENT" comment "$CM2")" 1
M5=c1000000-0000-0000-0000-000000000005; newm $M5 "$A_ADMIN" public
run -At -d "$DB" -c "update public.push_subs set prefs = '{}'::jsonb where endpoint = '$EP/family'" >/dev/null   # 친척도 댓글 알림 켬
CM3=$(run -At -d "$DB" -c "insert into public.media_comments (media_id, family_id, user_id, author_name, body) values ('$M5', '$FA', '$A_GRAND', '할머니', '멋지다') returning id")
expect "할머니 댓글(아빠 사진) → 아빠만 (엄마·친척은 안 올린 사람)" "$(claim "$A_GRAND" comment "$CM3")" 1
CM4=$(run -At -d "$DB" -c "insert into public.media_comments (media_id, family_id, user_id, author_name, body) values ('$M5', '$FA', '$A_ADMIN', '아빠', '고마워요') returning id")
expect "아빠가 자기 사진에 댓글 → 아무에게도 안 간다"  "$(claim "$A_ADMIN" comment "$CM4")" 0
expect "남의 댓글로는 못 알린다"                       "$(claim "$A_PARENT" comment "$CM3")" not_found
M6=c1000000-0000-0000-0000-000000000006; newm $M6 "$A_FAMILY" public
crow() { one "insert into public.media_comments (media_id, family_id, user_id, author_name, body, reply_to) values ('$1', '$FA', '$2', '가족', '$3', $4) returning id"; }
CM6=$(crow $M6 "$A_GRAND" "귀엽다" null); CR6=$(crow $M6 "$A_ADMIN" "고마워요" "'$CM6'")
expect "답글 → 댓글 쓴 할머니만 (사진 올린 친척에게 안 샌다)" "$(claimt "$A_ADMIN" comment "$CR6")" "$EP/grand"
run -At -d "$DB" -c "update public.push_subs set prefs = jsonb_build_object('comment', false) where endpoint = '$EP/family'" >/dev/null
# 🎁 지정한 사람만 (v9.22) — 할머니에게만 준다
G1=c1000000-0000-0000-0000-0000000000a1; G2=c1000000-0000-0000-0000-0000000000a2; G3=c1000000-0000-0000-0000-0000000000a3
gput() { askq "$1" "insert into public.media (id, storage_path, preview_path, thumb_path, type, vis, uploaded_by, family_id, gift_to) values ('$2', '$FA/2026/12/$2_o.jpg', '$FA/2026/12/$2_p.jpg', '$FA/2026/12/$2_t.jpg', 'image', 'gift', '$1', '$FA', $3) returning 'ok'" authenticated commit; }
gsee() { askq "$1" "select count(*) from public.media where id = '$G1'"; }
gfile() { askq "$1" "select public.can_read_media_path('$FA/2026/12/${G1}_$2.jpg')::text"; }
expect "엄마가 할머니에게만 사진 등록"                 "$(gput "$A_PARENT" $G1 "array['$A_GRAND'::uuid]")" ok
expect "할머니·엄마·아빠만 본다 (다른 친척·다른집·차단 X)" "$(gsee "$A_GRAND")|$(gsee "$A_PARENT")|$(gsee "$A_ADMIN")|$(gsee "$A_FAMILY")|$(gsee "$B_ADMIN")|$(gsee "$A_BLOCKED")" "1|1|1|0|0|0"
expect "파일도 할머니만 (미리보기·썸네일), 다른 친척은 X" "$(gfile "$A_GRAND" p)|$(gfile "$A_GRAND" t)|$(gfile "$A_FAMILY" p)|$(gfile "$A_FAMILY" t)|$(gfile "$A_FAMILY" o)" "true|true|false|false|false"
expect "다른 친척은 좋아요·댓글도 못 단다"             "$(askq "$A_FAMILY" "select public.toggle_like('$G1')")|$(cmt "$A_FAMILY" $G1 "몰래")" "ERR:P0001|ERR:42501"
expect "할머니는 좋아요를 누른다 (지정은 그대로)"      "$(askq "$A_GRAND" "select cardinality(public.toggle_like('$G1'))" authenticated commit)|$(one "select vis || gift_to::text from public.media where id = '$G1'")" "1|gift{$A_GRAND}"
expect "알림은 방금 다른 사진을 올렸어도 할머니에게만" "$(claimt "$A_PARENT" media $G1)" "$EP/grand"
expect "받을 사람이 없으면 저장되지 않는다"            "$(gput "$A_PARENT" $G2 "null")|$(gput "$A_PARENT" $G2 "array['$B_ADMIN'::uuid]")|$(gput "$A_PARENT" $G2 "array['$A_BLOCKED'::uuid]")" "ERR:23514|ERR:23514|ERR:23514"
expect "친척이 올리면 지정해도 승인 대기가 된다"       "$(askq "$A_FAMILY" "insert into public.media (id, storage_path, type, vis, uploaded_by, family_id, gift_to) values ('$G3', '$FA/2026/12/${G3}_o.jpg', 'image', 'pending', '$A_FAMILY', '$FA', array['$A_GRAND'::uuid]) returning vis || coalesce(gift_to::text, '-')" authenticated commit)" "pending-"
expect "할머니는 받는 사람을 못 바꾼다"                "$(askq "$A_GRAND" "with u as (update public.media set gift_to = gift_to || '$A_FAMILY'::uuid where id = '$G1' returning 1) select count(*) from u")" 0
expect "예전 화면이 공개로 저장해도 지정이 풀리지 않는다" "$(askq "$A_PARENT" "update public.media set caption = '글', vis = 'public' where id = '$G1' returning vis" authenticated commit)" gift
expect "가리기 요청 → 관리자만, 다시 보이기 → 할머니에게만" "$(askq "$A_GRAND" "select public.media_flag('$G1')::text" authenticated commit)|$(gsee "$A_GRAND")|$(askq "$A_ADMIN" "select public.media_flag_resolve('$G1', 'restore')" authenticated commit)|$(gsee "$A_GRAND")|$(gsee "$A_FAMILY")" "true|0|gift|1|0"
expect "받는 사람을 비우고 공개로 바꾸면 모두 본다"    "$(askq "$A_PARENT" "update public.media set vis = 'public', gift_to = null where id = '$G1' returning vis" authenticated commit)|$(gsee "$A_FAMILY")" "public|1"
expect "부모만으로 바꾸면 받은 사람 기록도 지워진다"    "$(askq "$A_PARENT" "update public.media set vis = 'gift', gift_to = array['$A_GRAND'::uuid] where id = '$G1' returning vis" authenticated commit)|$(askq "$A_PARENT" "update public.media set vis = 'parents' where id = '$G1' returning coalesce(gift_to::text, '-')" authenticated commit)|$(gsee "$A_GRAND")" "gift|-|0"
gppl() { askq "$1" "select coalesce(public.gift_people()::text, 'null')" "${2:-authenticated}"; }
expect "고를 사람 목록은 부모만 (친척은 null · 로그인 전 X)" "$(gppl "$A_FAMILY")|$(gppl "" anon)|$(askq "$A_PARENT" "select (public.gift_people()::text like '%$A_GRAND%' and public.gift_people()::text not like '%$A_ADMIN%' and public.gift_people()::text not like '%$B_ADMIN%' and public.gift_people()::text not like '%$A_BLOCKED%')::text")" "null|ERR:42501|true"
one "delete from public.media where id in ('$G1', '$G3')" >/dev/null
likem() { run -At -d "$DB" -c "update public.media set liked_by = array_append(coalesce(liked_by, '{}'), '$2'::uuid) where id = '$1'" >/dev/null; }
expect "좋아요 안 누르고는 못 알린다"                  "$(claim "$A_GRAND" like $M1)" not_found
likem $M1 "$A_GRAND"
expect "할머니 좋아요(엄마 사진) → 아빠·엄마 (친척은 안 올린 사람)" "$(claim "$A_GRAND" like $M1)" 2
expect "같은 사람·같은 사진 좋아요는 한 번만"          "$(claim "$A_GRAND" like $M1)" dup
likem $M1 "$A_ADMIN"
expect "좋아요 제목"                                   "$(claimj "$A_ADMIN" like $M1 1 title)" "❤️ 좋아요"
likem $M1 "$A_PARENT"
expect "엄마가 자기 사진에 좋아요 → 아빠만 (나는 빼고)" "$(claim "$A_PARENT" like $M1)" 1
likem $M5 "$A_ADMIN"
expect "아빠가 자기 사진에 좋아요 → 아무에게도 안 간다" "$(claim "$A_ADMIN" like $M5)" 0
likem $M5 "$A_FAMILY"; run -At -d "$DB" -c "update public.media set liked_by = array_remove(liked_by, '$A_FAMILY'::uuid) where id = '$M5'" >/dev/null
expect "좋아요 취소한 사진은 안 알린다"                "$(claim "$A_FAMILY" like $M5)" not_found
likem $M3 "$B_ADMIN"
expect "다른집 사람의 좋아요로는 못 알린다"            "$(claim "$B_ADMIN" like $M3)" not_found
LR=$(run -At -d "$DB" -c "insert into public.records (type, family_id, created_by, data) values ('letter', '$FA', '$A_GRAND', jsonb_build_object('vis', 'public', 'text', '또또야 보고싶어', 'reply', '할머니 안녕하세요! 저도 보고 싶어요 ' || repeat('🍼', 100), 'replyAt', '2026-12-22T00:00:00Z')) returning id")
expect "또또 답장 → 편지 쓴 할머니 1명 (본인이어도)"   "$(claim "$A_GRAND" reply "$LR")" 1
expect "같은 답장은 두 번 안 알린다"                   "$(claim "$A_GRAND" reply "$LR")" dup
rat() { run -At -d "$DB" -c "update public.records set data = data || jsonb_build_object('replyAt', '$2') where id = '$1'" >/dev/null; }
rat "$LR" 2026-12-22T00:01:00Z
expect "관리자가 부른 답장 알림도 할머니 기기로만"     "$(askq "$A_ADMIN" "select public.push_claim('reply', '$LR', 1) -> 'targets' -> 0 ->> 'endpoint'" authenticated commit)" "$EP/grand"
rat "$LR" 2026-12-22T00:02:00Z
expect "답장 문구 = 답장 앞 80자"                      "$(claimj "$A_GRAND" reply "$LR" 1 body)" "$(run -At -d "$DB" -c "select left(data ->> 'reply', 80) from public.records where id = '$LR'")"
rat "$LR" 2026-12-22T00:03:00Z
expect "답장 제목"                                     "$(claimj "$A_ADMIN" reply "$LR" 1 title)" "🍼 또또가 답장했어요"
rat "$LR" 2026-12-22T00:04:00Z
expect "새 답장(replyAt 바뀜)은 관리자가 불러도 1명"   "$(claim "$A_ADMIN" reply "$LR")" 1
rat "$LR" 2026-12-22T00:05:00Z
expect "편지 쓴 사람·관리자가 아니면 못 부른다"       "$(claim "$A_FAMILY" reply "$LR")" not_found
expect "다른집은 우리 편지로 못 부른다"               "$(claim "$B_ADMIN" reply "$LR")" not_found
LN=$(run -At -d "$DB" -c "insert into public.records (type, family_id, created_by, data) values ('letter', '$FA', '$A_GRAND', jsonb_build_object('vis', 'public', 'text', '답장 아직')) returning id")
expect "답장 없는 편지는 안 알린다"                    "$(claim "$A_GRAND" reply "$LN")" not_found
LP=$(run -At -d "$DB" -c "insert into public.records (type, family_id, created_by, data) values ('letter', '$FA', '$A_GRAND', jsonb_build_object('vis', 'private')) returning id")
LO=$(run -At -d "$DB" -c "insert into public.records (type, family_id, created_by, data) values ('letter', '$FA', '$A_FAMILY', jsonb_build_object('vis', 'public')) returning id")
expect "나만보기 편지 → 관리자만"                      "$(claim "$A_GRAND" letter "$LP")" 1
expect "공개 편지 → 아빠·엄마·할머니"                  "$(claim "$A_FAMILY" letter "$LO")" 3
expect "편지가 아닌 기록으로는 못 알린다"              "$(claim "$A_ADMIN" letter "$REC")" not_found
expect "모르는 종류"                                   "$(claim "$A_ADMIN" hack "$M1")" kind
expect "다른집은 우리 사진으로 못 알린다"              "$(claim "$B_ADMIN" media $M3)" not_found
expect "시험 알림은 내 기기로만"                       "$(askq "$A_ADMIN" "select jsonb_array_length(public.push_self())")" 1
expect "다른집은 우리 구독을 못 지운다"                "$(askq "$B_ADMIN" "select public.push_gone('$EP/grand'); select count(*) from public.push_subs" authenticated commit)" ERR:42501
expect "열쇠 없이는 같은 가족도 남의 구독을 못 지운다" "$(HK= askq "$A_ADMIN" "select public.push_gone('$EP/grand')" authenticated commit)|$(askq "$A_GRAND" "select coalesce(public.push_mine('$EP/grand')::text, 'null')")" "null|{}"
expect "할머니 구독 그대로"                            "$(askq "$A_GRAND" "select coalesce(public.push_mine('$EP/grand')::text, 'null')")" "{}"
expect "없는 구독은 같은 가족이 지운다"                "$(askq "$A_ADMIN" "select public.push_gone('$EP/grand'); select coalesce(public.push_mine('$EP/grand')::text, 'null')" authenticated commit)" null
expect "알림 끄기"                                     "$(askq "$A_FAMILY" "select public.push_unsubscribe('$EP/family'); select coalesce(public.push_mine('$EP/family')::text, 'null')" authenticated commit)" null
expect "로그인 전(anon)은 못 부른다"                   "$(askq "" "select public.push_claim('media', '$M1', 1)" anon)" ERR:42501
run -At -d "$DB" -c "grant execute on all functions in schema public to anon, authenticated" >/dev/null   # Supabase 기본 권한 흉내
runf supabase/migrations/006_album.sql
expect "Supabase 기본 권한이 있어도 anon 은 알림 함수를 못 부른다" "$(askq "" "select public.push_self()" anon)" ERR:42501
expect "〃 전송량 함수도"                                         "$(askq "" "select public.usage_info()" anon)" ERR:42501
expect "push_can_see 는 내부용 (로그인해도 못 부른다)"            "$(askq "$A_ADMIN" "select public.push_can_see('$A_ADMIN', '$FA', 'public', null, null)")" ERR:42501

echo "▶ 006 · 🌙 밤에는 알림 안 보내기"
one "delete from public.push_quiet where family_id = '$FA'" >/dev/null
qat() { one "select string_agg(case when public.push_is_quiet('$FA', '$A_GRAND', ('2026-12-24 ' || t || '+09')::timestamptz) then 'X' else 'O' end, '' order by o) from unnest(array['21:59','22:00','23:59','00:00','07:59','08:00','12:00']) with ordinality x(t, o)"; }
expect "기본은 밤 10시 ~ 아침 8시 (한국 시각)"          "$(qat)" OXXXXOO
qset() { askq "$1" "select public.push_quiet_set($2, $3, $4)::text" authenticated commit; }
qper() { askq "$1" "select public.push_quiet_person('$2', $3)::text" authenticated commit; }
expect "시간은 관리자만 바꾼다"                         "$(qset "$A_PARENT" false 1 2)|$(qset "$A_FAMILY" false 1 2)" "ERR:42501|ERR:42501"
expect "같은 시각은 안 된다"                            "$(qset "$A_ADMIN" true 5 5)" ERR:23514
expect "낮 시간대도 된다 (12시~13시)"                   "$(qset "$A_ADMIN" true 12 13)|$(qat)" "|OOOOOOX"
expect "남의 설정은 못 바꾼다 · 다른집 관리자도 못 한다" "$(qper "$A_FAMILY" "$A_GRAND" true)|$(qper "$B_ADMIN" "$A_FAMILY" true)" "ERR:42501|ERR:42501"
expect "표는 직접 못 본다 · 로그인 전엔 못 부른다"      "$(askq "$A_ADMIN" "select count(*) from public.push_quiet")|$(askq "" "select public.push_quiet_info()" anon)" "ERR:42501|ERR:42501"
expect "사람 목록은 관리자에게만"                       "$(askq "$A_FAMILY" "select coalesce(public.push_quiet_info() ->> 'people', 'null')")|$(askq "$A_ADMIN" "select (jsonb_array_length(public.push_quiet_info() -> 'people') >= 4)::text")" "null|true"
# 지금 시각이 들어가는 시간대로 맞춰 실제로 안 가는지 본다
HN=$(one "select extract(hour from now() at time zone 'Asia/Seoul')::int")
qset "$A_ADMIN" true $HN $(((HN + 2) % 24)) >/dev/null
psub "$A_FAMILY" family >/dev/null; psub "$A_GRAND" grand >/dev/null; psub "$A_ADMIN" admin >/dev/null   # 앞 검사에서 지운 기기 다시 켜기
MQ1=c1000000-0000-0000-0000-0000000000b1; MQ2=c1000000-0000-0000-0000-0000000000b2; MQ3=c1000000-0000-0000-0000-0000000000b3
newm $MQ1 "$A_PARENT" public; newm $MQ2 "$A_PARENT" public; newm $MQ3 "$A_PARENT" public
one "update public.push_log set at = now() - interval '5 minutes'" >/dev/null
expect "쉬는 시간에는 아무에게도 안 간다"               "$(claim "$A_PARENT" media $MQ1)" 0
expect "할머니만 '밤에도 받기' (관리자가 켬)"           "$(qper "$A_ADMIN" "$A_GRAND" true)" ""
one "update public.push_log set at = now() - interval '5 minutes'" >/dev/null
expect "→ 할머니에게만 간다"                            "$(claimt "$A_PARENT" media $MQ2)" "$EP/grand"
expect "본인이 직접 켜고 끈다 (친척 켬 · 할머니 끔)"    "$(qper "$A_FAMILY" "$A_FAMILY" true)$(qper "$A_GRAND" "$A_GRAND" false)$(askq "$A_FAMILY" "select public.push_quiet_info() ->> 'mine'")" true
one "update public.push_log set at = now() - interval '5 minutes'" >/dev/null
expect "→ 이번에는 친척에게만 간다"                     "$(claimt "$A_PARENT" media $MQ3)" "$EP/family"
askq "$A_GRAND" "select public.media_flag('$MQ3')" authenticated commit >/dev/null
expect "🚩 가리기 요청은 밤에도 관리자에게 간다"        "$(claimt "$A_GRAND" flag $MQ3)" "$EP/admin"
one "delete from public.media where id in ('$MQ1', '$MQ2', '$MQ3')" >/dev/null
one "update public.push_quiet set enabled = false, night = '{}'" >/dev/null

echo "▶ 006 · 🙋 가입 승인 요청 알림"
expect "승인 대기 중인 사람이 자기 가입을 알린다 → 아빠 1명" "$(claim "$A_PENDING" signup $A_PENDING)" 1
expect "기록이 한 줄 남는다"                            "$(run -At -d "$DB" -c "select count(*) from public.push_log where kind = 'signup'")" 1
expect "두 번째부터는 안 보낸다"                       "$(claim "$A_PENDING" signup $A_PENDING)" dup
expect "남의 id 로는 못 보낸다"                        "$(claim "$A_PENDING" signup $A_ADMIN)" auth
expect "이미 승인된 사람은 못 보낸다"                  "$(claim "$A_FAMILY" signup $A_FAMILY)" auth
expect "차단된 사람은 못 보낸다"                       "$(claim "$A_BLOCKED" signup $A_BLOCKED)" auth
expect "로그인 전(anon)은 못 부른다"                   "$(askq "" "select public.push_claim('signup', '$A_PENDING')" anon)" ERR:42501

echo "▶ 006 · 🚩 가리기 요청"
F1=c1000000-0000-0000-0000-0000000000f1; F2=c1000000-0000-0000-0000-0000000000f2; F3=c1000000-0000-0000-0000-0000000000f3
newm $F1 "$A_ADMIN" public; newm $F2 "$A_PARENT" parents; newm $F3 "$A_ADMIN" private
flag() { askq "$1" "select public.media_flag('$2', '${3:-}')" authenticated commit; }
expect "할머니가 공개 사진 가리기 요청"                 "$(flag "$A_GRAND" $F1 "눈 감은 사진이에요")" true
expect "→ 바로 승인 대기로 (임시로 숨김)"               "$(run -At -d "$DB" -c "select vis || '|' || flag_prev || '|' || flag_note from public.media where id = '$F1'")" "pending|public|눈 감은 사진이에요"
expect "요청한 할머니도 이제 못 본다"                    "$(askq "$A_GRAND"  "$(seen $F1)")" 0
expect "친척도 못 본다"                                  "$(askq "$A_FAMILY" "$(seen $F1)")" 0
expect "관리자는 본다"                                   "$(askq "$A_ADMIN"  "$(seen $F1)")" 1
expect "관리자 승인 대기 수에 잡힌다"                    "$(askq "$A_ADMIN"  "select (public.pending_info() ->> 'count')::int >= 1")" true
expect "엄마도 자기 부모만 사진에 요청할 수 있다"        "$(flag "$A_PARENT" $F2 "")" true
expect "관리자에게 알림 (엄마가 요청 → 아빠 1명)"        "$(claim "$A_PARENT" flag $F2)" 1
expect "남이 요청한 걸로는 알림 못 보낸다"               "$(claim "$A_FAMILY" flag $F1)" not_found
expect "이미 숨겨진 사진은 요청 안 됨"                   "$(flag "$A_FAMILY" $F1)" false
expect "나만보기 사진은 (못 보니) 요청 안 됨"            "$(flag "$A_GRAND" $F3)" false
expect "다른집은 요청 못 한다"                           "$(flag "$B_ADMIN" $PUB)" false
expect "엄마가 자기 사진을 직접 승인 대기로 못 바꾼다"   "$(askq "$A_PARENT" "update public.media set vis = 'pending' where id = '$M1' returning 1" authenticated)" ERR:42501
expect "엄마가 요청 기록을 직접 못 고친다"               "$(askq "$A_PARENT" "update public.media set flag_note = '가짜' where id = '$M1' returning 1" authenticated)" ERR:42501
expect "관리자 아닌 사람은 처리 못 한다"                 "$(askq "$A_PARENT" "select public.media_flag_resolve('$F1', 'restore')" authenticated commit)" ERR:42501
expect "관리자 '다시 보이기' → 요청 전(공개)으로"        "$(askq "$A_ADMIN"  "select public.media_flag_resolve('$F1', 'restore')" authenticated commit)" public
expect "→ 요청 기록은 지워진다"                          "$(run -At -d "$DB" -c "select coalesce(flag_by::text, 'none') from public.media where id = '$F1'")" none
expect "다시 친척에게 보인다"                            "$(askq "$A_FAMILY" "$(seen $F1)")" 1
expect "관리자 '가리기' → 부모만"                        "$(askq "$A_ADMIN"  "select public.media_flag_resolve('$F2', 'hide')" authenticated commit)" parents
expect "요청 없는 사진은 처리할 게 없다"                 "$(askq "$A_ADMIN"  "select coalesce(public.media_flag_resolve('$F1', 'hide'), 'none')" authenticated commit)" none
expect "이상한 처리는 거절"                              "$(askq "$A_ADMIN"  "select public.media_flag_resolve('$F1', 'nuke')" authenticated commit)" ERR:23514
expect "로그인 전(anon)은 요청 못 한다"                  "$(askq "" "select public.media_flag('$F1', '')" anon)" ERR:42501

echo "▶ 006 · 🍼 또또 답장 하루 5번 (아이디당)"
take() { askq "$1" "select public.toto_reply_take()" authenticated commit; }
expect "처음엔 5번 남음"                              "$(askq "$A_FAMILY" "select public.toto_reply_left()")" 5
expect "1번째 → 4 남음"                               "$(take "$A_FAMILY")" 4
expect "2번째 → 3 남음"                               "$(take "$A_FAMILY")" 3
expect "3번째 → 2 남음"                               "$(take "$A_FAMILY")" 2
expect "4번째 → 1 남음"                               "$(take "$A_FAMILY")" 1
expect "5번째 → 0 남음"                               "$(take "$A_FAMILY")" 0
expect "6번째는 거절 (-1)"                            "$(take "$A_FAMILY")" -1
expect "다 쓰면 남은 횟수 0"                          "$(askq "$A_FAMILY" "select public.toto_reply_left()")" 0
expect "다른 사람(아빠)은 따로 센다"                  "$(askq "$A_ADMIN"  "select public.toto_reply_left()")" 5
expect "기록 표를 직접 읽을 수 없다"                  "$(askq "$A_FAMILY" "select count(*) from public.toto_reply_log")" ERR:42501
expect "기록을 지워 횟수를 늘릴 수 없다"              "$(askq "$A_FAMILY" "delete from public.toto_reply_log returning 1")" ERR:42501
expect "남의 이름으로 기록을 넣을 수 없다"            "$(askq "$A_FAMILY" "insert into public.toto_reply_log (user_id) values ('$A_GRAND') returning 1")" ERR:42501
expect "로그인 전(anon)은 쓸 수 없다"                 "$(askq "" "select public.toto_reply_take()" anon)" ERR:42501
run -d "$DB" -c "update public.toto_reply_log set at = at - interval '1 day' where user_id = '$A_FAMILY'" >/dev/null
expect "다음 날(한국 날짜)이 되면 다시 5번"           "$(askq "$A_FAMILY" "select public.toto_reply_left()")" 5

echo "▶ 006 · 기능 확인 · 버킷"
expect "album_features() → version 7 (로그인 전에도)" "$(askq "" "select public.album_features() ->> 'version'" anon)" 7
expect "버킷 크기 제한 100 MiB"                       "$(run -At -d "$DB" -c "select file_size_limit from storage.buckets where id = 'family-media'")" 104857600
expect "버킷 형식 제한에 영상(mov) 포함"              "$(run -At -d "$DB" -c "select ('video/quicktime' = any(allowed_mime_types))::text from storage.buckets where id = 'family-media'")" true

echo "▶ 006 · 총관리자(가족 만든 아빠)만 관리자·부모 지정 — 엄마도 관리자일 때"
run -d "$DB" -c "update public.families set created_by = '$A_ADMIN' where id = '$FA'" \
    -c "update public.profiles set role = 'admin' where id = '$A_PARENT'" >/dev/null
prof() { # prof <id> <set 절> → 바뀐 줄 수
  echo "with u as (update public.profiles set $2 where id = '$1' returning 1) select count(*) from u"
}
expect "family_role_info: 아빠는 총관리자"            "$(askq "$A_ADMIN"  "select public.family_role_info() ->> 'owner'")" true
expect "family_role_info: 엄마(관리자)는 아님"        "$(askq "$A_PARENT" "select public.family_role_info() ->> 'owner'")" false
expect "엄마(관리자)도 사진 통계는 못 본다"         "$(askq "$A_PARENT" "select coalesce(public.album_stats()::text, 'null')")" null
expect "엄마는 대기 계정을 관람전용으로 승인한다"     "$(askq "$A_PARENT" "$(prof $A_PENDING "approved = true, role = 'gallery_only'")")" 1
expect "엄마는 대기 계정을 가족으로 승인한다"         "$(askq "$A_PARENT" "$(prof $A_PENDING "approved = true, role = 'family'")")" 1
expect "엄마는 대기 계정을 부모로 승인 못 한다"       "$(askq "$A_PARENT" "$(prof $A_PENDING "approved = true, role = 'parent'")")" ERR:P0001
expect "엄마는 대기 계정을 관리자로 승인 못 한다"     "$(askq "$A_PARENT" "$(prof $A_PENDING "approved = true, role = 'admin'")")" ERR:P0001
expect "엄마는 친척을 관리자로 못 올린다"             "$(askq "$A_PARENT" "$(prof $A_FAMILY "role = 'admin'")")" ERR:P0001
expect "엄마는 친척을 관람전용으로 바꾼다"            "$(askq "$A_PARENT" "$(prof $A_FAMILY "role = 'gallery_only'")")" 1
expect "엄마는 친척을 차단한다"                       "$(askq "$A_PARENT" "$(prof $A_FAMILY "disabled = true")")" 1
expect "엄마는 아빠 등급을 못 바꾼다"                 "$(askq "$A_PARENT" "$(prof $A_ADMIN "role = 'gallery_only'")")" ERR:P0001
expect "엄마는 아빠를 차단 못 한다"                   "$(askq "$A_PARENT" "$(prof $A_ADMIN "disabled = true")")" ERR:P0001
expect "엄마도 닉네임은 바꾼다 (권한 아닌 수정)"      "$(askq "$A_PARENT" "$(prof $A_ADMIN "display_name = display_name")")" 1
expect "아빠는 대기 계정을 부모로 승인한다"           "$(askq "$A_ADMIN"  "$(prof $A_PENDING "approved = true, role = 'parent'")")" 1
expect "아빠는 엄마 등급을 바꾼다"                   "$(askq "$A_ADMIN"  "$(prof $A_PARENT "role = 'parent'")")" 1
expect "다른집 관리자는 또또네 계정을 못 바꾼다"      "$(askq "$B_ADMIN"  "$(prof $A_PENDING "approved = true, role = 'gallery_only'")")" 0
expect "엄마(관리자)가 총관리자 자리를 못 가져간다"    "$(askq "$A_PARENT" "update public.families set created_by = '$A_PARENT' where id = '$FA'")" ERR:42501
expect "총관리자를 비우는 것도 못 한다"                "$(askq "$A_PARENT" "update public.families set created_by = null where id = '$FA'")" ERR:42501
expect "총관리자는 자리를 넘길 수 있다"                "$(askq "$A_ADMIN" "with u as (update public.families set created_by = '$A_PARENT' where id = '$FA' returning 1) select count(*) from u")" 1
run -d "$DB" -c "update public.families set created_by = null where id = '$FA'" >/dev/null
expect "만든 사람이 비어 있으면 예전처럼 관리자 모두 총관리자" "$(askq "$A_PARENT" "$(prof $A_PENDING "approved = true, role = 'parent'")")" 1
run -d "$DB" -c "update public.profiles set role = 'parent' where id = '$A_PARENT'" >/dev/null

echo "▶ 006 · 👶 여러 아이 (v9.0)"
FA2=11111111-1111-1111-1111-111111111111; FB2=22222222-2222-2222-2222-222222222222
run -d "$DB" -c "update public.families set invite_code = 'AAAAAA', invite_expires_at = null where id = '$FA2'; update public.families set invite_code = 'BBBBBB', invite_expires_at = null where id = '$FB2'" >/dev/null
fams() { askq "$1" "select jsonb_array_length(public.my_families())"; }
cur()  { run -At -d "$DB" -c "select family_id || '|' || role || '|' || approved || '|' || disabled from public.profiles where id = '$1'"; }
G0=$(cur "$A_GRAND")
expect "처음엔 다들 아이 하나"                          "$(fams "$A_GRAND")" 1
expect "소속 목록은 지금 값과 같다"                     "$(run -At -d "$DB" -c "select count(*) from public.family_members m join public.profiles p on p.id = m.user_id and p.family_id = m.family_id where m.role = p.role and m.approved = p.approved")" "$(run -At -d "$DB" -c "select count(*) from public.profiles where family_id is not null")"
expect "표를 직접 읽지 못한다"                          "$(askq "$A_GRAND" "select count(*) from public.family_members")" ERR:42501
expect "이상한 코드는 거절"                             "$(askq "$A_GRAND" "select public.join_family('ZZZZZZ')" authenticated commit)" ERR:23514
expect "할머니가 다른집 코드로 들어간다 → 그 집으로 전환"  "$(askq "$A_GRAND" "select public.join_family('bbbbbb')" authenticated commit)" $FB2
expect "→ 다른집에선 승인 대기 (관람)"                  "$(cur "$A_GRAND")" "$FB2|gallery_only|false|false"
expect "→ 승인 전이라 아무것도 못 본다"                 "$(askq "$A_GRAND" "select public.can_view()")" false
expect "→ 또또네 사진도 이제 안 보인다"                 "$(askq "$A_GRAND" "select count(*) from public.media where family_id = '$FA2'")" 0
expect "아이 목록은 둘"                                 "$(fams "$A_GRAND")" 2
expect "다른집 관리자에게 가입 알림이 간다"             "$(claim "$A_GRAND" signup $A_GRAND)" 1
expect "또또네 관리자 화면: 다른 아이 보는 사람 1명"     "$(askq "$A_ADMIN" "select jsonb_array_length(public.family_others())")" 1
expect "다른집 관리자에겐 그런 사람 없음"               "$(askq "$B_ADMIN" "select jsonb_array_length(public.family_others())")" 0
expect "다른집 관리자가 평소처럼 승인한다"              "$(askq "$B_ADMIN" "$(prof $A_GRAND "approved = true, role = 'family'")" authenticated commit)" 1
expect "→ 이제 다른집 사진을 본다"                      "$(askq "$A_GRAND" "select public.can_view()")" true
expect "또또네로 다시 전환 → 원래 역할 그대로"          "$(askq "$A_GRAND" "select public.switch_family('$FA2')" authenticated commit >/dev/null; cur "$A_GRAND")" "$G0"
expect "다른집에선 가족, 또또네에선 원래대로 (따로)"    "$(askq "$A_GRAND" "select string_agg(role || ':' || approved, ',' order by baby) from jsonb_to_recordset(public.my_families()) as x(baby text, role text, approved boolean)")" "$(echo "$G0" | cut -d'|' -f2):true,family:true"
expect "안 속한 가족으로는 전환 못 한다"                "$(askq "$A_FAMILY" "select public.switch_family('$FB2')" authenticated commit)" ERR:42501
expect "가족을 직접 바꾸는 건 여전히 막힌다"            "$(askq "$A_GRAND" "$(prof $A_GRAND "family_id = '$FB2'")")" ERR:P0001
expect "역할을 직접 올리는 것도 막힌다"                 "$(askq "$A_GRAND" "$(prof $A_GRAND "role = 'admin'")")" ERR:P0001
expect "다른집 새 소식 알림은 또또네를 보는 중에도 온다" "$(run -At -d "$DB" -c "select public.push_can_see('$A_GRAND', '$FB2', 'public', null, null)")" t
expect "다른집 부모만 사진 알림은 안 온다 (가족 역할)"   "$(run -At -d "$DB" -c "select public.push_can_see('$A_GRAND', '$FB2', 'parents', null, null)")" f
expect "다른집 관리자: 또또네 보는 할머니를 차단"       "$(askq "$B_ADMIN" "select public.member_set('$A_GRAND', 'family', true, true)" authenticated commit)" true
expect "→ 다른집으로 가면 못 본다"                      "$(askq "$A_GRAND" "select public.switch_family('$FB2')" authenticated commit >/dev/null; askq "$A_GRAND" "select public.can_view()")" false
expect "→ 또또네로 오면 본다 (가족마다 따로)"           "$(askq "$A_GRAND" "select public.switch_family('$FA2')" authenticated commit >/dev/null; askq "$A_GRAND" "select public.can_view()")" true
expect "지금 그 집을 보는 사람은 member_set 으로 못 바꾼다" "$(askq "$A_ADMIN" "select public.member_set('$A_FAMILY', 'admin', true, false)" authenticated commit)" false
expect "엄마(총관리자 아님)는 관리자로 못 올린다"       "$(askq "$B_ADMIN" "select public.switch_family('$FB2')" authenticated commit >/dev/null; run -d "$DB" -c "update public.family_members set role = 'parent', approved = true where user_id = '$A_PARENT' and family_id = '$FA2'" >/dev/null; askq "$A_GRAND" "select public.switch_family('$FB2')" authenticated commit >/dev/null; askq "$A_PARENT" "select public.member_set('$A_GRAND', 'admin', true, false)" authenticated commit)" ERR:42501
expect "관리자 아닌 사람은 member_set 못 한다"          "$(askq "$A_FAMILY" "select public.member_set('$A_GRAND', 'family', true, false)" authenticated commit)" ERR:42501
expect "또또네에서 할머니 빼기 (다른집 보는 중)"        "$(askq "$A_ADMIN" "select public.member_remove('$A_GRAND')" authenticated commit)" true
expect "→ 이제 또또네로 전환 못 한다"                   "$(askq "$A_GRAND" "select public.switch_family('$FA2')" authenticated commit)" ERR:42501
expect "다시 초대코드로 들어오면 또또네 승인 대기"      "$(askq "$A_GRAND" "select public.join_family('AAAAAA')" authenticated commit >/dev/null; cur "$A_GRAND" | cut -d'|' -f2-)" "gallery_only|false|false"
expect "또또네 관리자가 승인 (원래 등급으로 되돌림)"    "$(askq "$A_ADMIN" "$(prof $A_GRAND "approved = true, role = '$(echo "$G0" | cut -d'|' -f2)'")" authenticated commit)" 1
expect "또또네로 돌아오면 원래 값 그대로"                "$(askq "$A_GRAND" "select public.switch_family('$FA2')" authenticated commit >/dev/null; cur "$A_GRAND")" "$G0"
expect "다른집은 차단된 채 남아 있다"                   "$(run -At -d "$DB" -c "select disabled from public.family_members where user_id = '$A_GRAND' and family_id = '$FB2'")" t
expect "로그인 전(anon)은 못 부른다"                    "$(askq "" "select public.my_families()" anon)" ERR:42501
expect "로그인 전(anon)은 들어가기 못 한다"             "$(askq "" "select public.join_family('AAAAAA')" anon)" ERR:42501

echo "▶ v9.9 · 초대 가족은 돌봄 기록을 못 읽고, 기록을 꾸며내지 못한다"
one() { run -At -d "$DB" -c "$1"; }
RM=$(one "insert into public.records (type, family_id, created_by, creator_name, data) values ('med', '$FA', '$A_PARENT', '엄마', jsonb_build_object('name', '비타민D')) returning id")
RO=$(one "insert into public.records (type, family_id, created_by, creator_name, data) values ('memo', '$FA', '$A_FAMILY', '고모', '{}') returning id")
RL=$(one "insert into public.records (type, family_id, created_by, creator_name, data) values ('letter', '$FA', '$A_FAMILY', '고모', jsonb_build_object('body', '안녕')) returning id")
upd() { echo "with u as (update public.records set $2 where id = '$1' returning 1) select count(*) from u"; }
expect "친척은 투약 기록을 못 읽는다"                 "$(askq "$A_FAMILY" "select count(*) from public.records where id = '$RM'")" 0
expect "친척에게 보이는 남의 기록은 편지·성장뿐"      "$(askq "$A_FAMILY" "select count(*) from public.records where created_by is distinct from '$A_FAMILY' and type not in ('letter','growth')")" 0
expect "친척은 성장 기록은 계속 본다 (백일 카드)"      "$(askq "$A_FAMILY" "select count(*) from public.records where id = '$REC'")" 1
expect "친척은 자기가 쓴 메모는 본다"                 "$(askq "$A_FAMILY" "select count(*) from public.records where id = '$RO'")" 1
expect "조부모도 공개 편지는 본다"                    "$(askq "$A_GRAND" "select count(*) from public.records where id = '$RL'")" 1
expect "엄마는 투약 기록을 본다"                      "$(askq "$A_PARENT" "select count(*) from public.records where id = '$RM'")" 1
expect "아빠도 투약 기록을 본다"                      "$(askq "$A_ADMIN" "select count(*) from public.records where id = '$RM'")" 1
expect "친척은 자기 편지를 고칠 수 있다"              "$(askq "$A_FAMILY" "$(upd $RL "data = jsonb_build_object('body', '또 안녕')")")" 1
expect "친척은 편지를 투약 기록으로 못 바꾼다"        "$(askq "$A_FAMILY" "$(upd $RL "type = 'med'")")" ERR:42501
expect "친척이 이름을 바꿔 적어도 그대로"             "$(askq "$A_FAMILY" "with u as (update public.records set creator_name = '유건이아빠' where id = '$RL' returning creator_name) select creator_name from u")" 고모
expect "새 편지의 이름은 서버가 적는다"               "$(askq "$A_FAMILY" "with i as (insert into public.records (type, family_id, created_by, creator_name, data) values ('letter', '$FA', '$A_FAMILY', '유건이아빠', '{}') returning creator_name) select creator_name = (select display_name from public.profiles where id = '$A_FAMILY') from i")" true
expect "엄마는 자기 기록을 고칠 수 있다"              "$(askq "$A_PARENT" "$(upd $RM "data = jsonb_build_object('name', '철분')")")" 1
expect "관리자는 가져오기에서 원래 이름을 살린다"     "$(askq "$A_ADMIN" "with i as (insert into public.records (type, family_id, created_by, creator_name, data) values ('memo', '$FA', '$A_ADMIN', '비서', '{}') returning creator_name) select creator_name from i")" 비서
one "delete from public.records where id in ('$RM', '$RO', '$RL')" >/dev/null

echo "▶ v9.9 · 사진 위치(GPS)는 부모만"
GP=f9000000-0000-0000-0000-000000000001; GS=f9000000-0000-0000-0000-000000000002
gins() { echo "with i as (insert into public.media (id, family_id, storage_path, type, bytes, vis, uploaded_by, gps) values ('$1', '$2', '$2/2026/12/$1_o.jpg', 'image', 1024, '$3', '$4', jsonb_build_object('lat', 37.5, 'lng', 127.0)) returning gps) select coalesce(gps::text, 'null') from i"; }
gsee() { echo "select count(*) from public.media_private where media_id = '$1'"; }
expect "엄마가 올린 사진 행에는 위치가 안 남는다"      "$(askq "$A_PARENT" "$(gins $GP "$FA" public "$A_PARENT")" authenticated commit)" null
expect "부모는 위치를 읽는다"                         "$(askq "$A_ADMIN" "select gps ->> 'lat' from public.media_private where media_id = '$GP'")" 37.5
expect "친척은 사진은 보지만"                         "$(askq "$A_FAMILY" "$(seen $GP)")" 1
expect "→ 위치는 못 읽는다"                           "$(askq "$A_FAMILY" "$(gsee $GP)")" 0
expect "조부모도 못 읽는다"                           "$(askq "$A_GRAND" "$(gsee $GP)")" 0
expect "다른집 관리자도 못 읽는다"                    "$(askq "$B_ADMIN" "$(gsee $GP)")" 0
expect "로그인 전에는 표를 못 연다"                   "$(askq "" "$(gsee $GP)" anon)" ERR:42501
expect "부모도 표에 직접 못 쓴다"                     "$(askq "$A_PARENT" "with u as (update public.media_private set gps = '{}' returning 1) select count(*) from u")" ERR:42501
askq "$A_ADMIN" "$(gins $GS "$FA" private "$A_ADMIN")" authenticated commit >/dev/null
expect "아빠의 나만보기 위치는 엄마에게 안 보인다"     "$(askq "$A_PARENT" "$(gsee $GS)")" 0
FB9=$(one "select family_id from public.profiles where id = '$B_ADMIN'")
expect "남의 사진 번호로 위치를 덮어쓰지 못한다"       "$(askq "$B_ADMIN" "with i as (insert into public.media (id, family_id, storage_path, type, bytes, vis, uploaded_by, gps) values ('$GP', '$FB9', '$FB9/2026/12/x_o.jpg', 'image', 1, 'public', '$B_ADMIN', jsonb_build_object('lat', 1)) on conflict (id) do nothing returning 1) select count(*) from i" authenticated commit >/dev/null; one "select gps ->> 'lat' from public.media_private where media_id = '$GP'")" 37.5
expect "위치를 고치면 옮겨 적힌다"                    "$(askq "$A_PARENT" "with u as (update public.media set gps = jsonb_build_object('lat', 35) where id = '$GP' returning gps) select coalesce(gps::text, 'null') from u" authenticated commit) $(one "select gps ->> 'lat' from public.media_private where media_id = '$GP'")" "null 35"
one "delete from public.media where id in ('$GP', '$GS')" >/dev/null
expect "사진을 지우면 위치도 지워진다"                "$(one "select count(*) from public.media_private where media_id in ('$GP', '$GS')")" 0
echo "▶ v9.10 · 편지 사진은 그 편지를 볼 수 있는 사람만"
LV=$(one "insert into public.records (type, family_id, created_by, data) values ('letter', '$FA', '$A_FAMILY', jsonb_build_object('vis', 'private')) returning id")
LW=$(one "insert into public.records (type, family_id, created_by, data) values ('letter', '$FA', '$A_ADMIN', jsonb_build_object('vis', 'public')) returning id")
MM=$(one "insert into public.records (type, family_id, created_by, data) values ('memo', '$FA', '$A_ADMIN', jsonb_build_object('vis', 'public')) returning id")
PV="$FA/letters/$LV/a_p.jpg"; PW="$FA/letters/$LW/a_p.jpg"; PM="$FA/letters/$MM/a_p.jpg"
for x in "$PV $A_FAMILY" "$PW $A_ADMIN" "$PM $A_ADMIN"; do set -- $x; one "insert into storage.objects (bucket_id, name, owner) values ('family-media', '$1', '$2')" >/dev/null; done
expect "나만보기 편지 사진: 쓴 친척은 본다"           "$(ask "$A_FAMILY" "$PV")" 1
expect "관리자도 본다"                                "$(ask "$A_ADMIN" "$PV")" 1
expect "조부모는 못 본다"                             "$(ask "$A_GRAND" "$PV")" 0
expect "관리자 아닌 부모도 못 본다"                   "$(run -d "$DB" -c "update public.profiles set role = 'parent' where id = '$A_PARENT'" >/dev/null; ask "$A_PARENT" "$PV")" 0
expect "다른집 관리자도 못 본다"                      "$(ask "$B_ADMIN" "$PV")" 0
expect "전체공개 편지 사진은 친척도 본다"             "$(ask "$A_FAMILY" "$PW")" 1
expect "전체공개라도 다른집은 못 본다"                "$(ask "$B_ADMIN" "$PW")" 0
expect "차단된 친척은 못 본다"                        "$(ask "$A_BLOCKED" "$PW")" 0
expect "편지가 아닌 기록 번호로는 안 열린다"          "$(ask "$A_GRAND" "$PM")" 0
one "update public.records set data = jsonb_build_object('vis', 'private') where id = '$LW'" >/dev/null
expect "나만보기로 바꾸면 바로 닫힌다"                "$(ask "$A_FAMILY" "$PW")" 0
one "insert into public.media (id, family_id, storage_path, preview_path, type, bytes, vis, uploaded_by) values ('$GP', '$FA', '$FA/2026/12/z_o.jpg', '$PV', 'image', 1, 'public', '$A_GRAND')" >/dev/null
expect "사진 행에 경로를 적어도 안 열린다"            "$(ask "$A_GRAND" "$PV")" 0
expect "남은 남의 편지 사진을 못 지운다"              "$(askw "$A_GRAND" "$PW" delete)" 0
expect "쓴 친척은 자기 편지 사진을 지울 수 있다"      "$(askw "$A_FAMILY" "$PV" delete)" 1
one "delete from public.media where id = '$GP'" >/dev/null
one "delete from public.records where id in ('$LV', '$LW', '$MM')" >/dev/null

echo "▶ v9.14 · 모르는 사람이 만든 새 가족은 저장공간을 못 쓴다"
NU=e0000000-0000-0000-0000-00000000000e
one "insert into auth.users (id, email, raw_user_meta_data) values ('$NU', 'nu@t.com', jsonb_build_object('display_name', repeat('가', 200) || chr(10) || '광고'))" >/dev/null
NF=$(one "select family_id from public.profiles where id = '$NU'")
expect "이름은 30자에서 자른다"                        "$(one "select length(display_name) from public.profiles where id = '$NU'")" 30
expect "원래 있던 가족은 켜져 있다"                   "$(one "select storage_ok from public.families where id = '$FA'")" t
expect "새 가족은 꺼져 있다"                          "$(one "select storage_ok from public.families where id = '$NF'")" f
nup() { askq "$NU" "insert into storage.objects (bucket_id, name, owner) values ('family-media', '$NF/2026/12/x_o.jpg', '$NU') returning 'ok'"; }
expect "새 가족은 파일을 못 올린다"                   "$(nup)" ERR:42501
expect "스스로 켜지 못한다"                           "$(askq "$NU" "with u as (update public.families set storage_ok = true where id = '$NF' returning 1) select count(*) from u")" ERR:42501
expect "기록은 그대로 쓴다"                           "$(askq "$NU" "insert into public.records (type, created_by, data) values ('memo', '$NU', jsonb_build_object('text', 'hi')) returning 'ok'")" ok
expect "아주 큰 기록은 못 쓴다"                       "$(askq "$NU" "insert into public.records (type, created_by, data) values ('memo', '$NU', jsonb_build_object('text', repeat('a', 30000))) returning 'ok'")" ERR:42501
expect "우리 가족은 큰 기록도 그대로 쓴다"            "$(askq "$A_ADMIN" "insert into public.records (type, created_by, data) values ('memo', '$A_ADMIN', jsonb_build_object('text', repeat('a', 30000))) returning 'ok'")" ok
expect "아기 정보 칸도 채우지 못한다"                 "$(askq "$NU" "with u as (update public.families set baby = jsonb_build_object('n', repeat('a', 200000)) where id = '$NF' returning 1) select count(*) from u")" ERR:42501
one "update public.families set storage_ok = true where id = '$NF'" >/dev/null
expect "운영자가 켜 주면 올라간다"                    "$(nup)" ok
one "delete from auth.users where id = '$NU'" >/dev/null

echo "▶ v9.29 · 🎀 스티커 — 친척 3개, 엄마·아빠 제한 없음, 사진 한 장 30개"
stk() { askq "$1" "with u as (insert into public.media_stickers (media_id, sticker) select '$2', 'heart' from generate_series(1, $3) returning 1) select count(*) from u" authenticated commit; }
expect "친척은 3개까지 붙인다"                        "$(stk "$A_FAMILY" "$PUB" 1)$(stk "$A_FAMILY" "$PUB" 1)$(stk "$A_FAMILY" "$PUB" 1)" 111
expect "친척의 4개째는 막힌다"                        "$(stk "$A_FAMILY" "$PUB" 1)" ERR:23514
for i in 1 2 3 4 5; do R=$(stk "$A_ADMIN" "$PUB" 1); M=$(stk "$A_PARENT" "$PUB" 1); done
expect "아빠와 엄마는 5개째도 붙인다"                 "$R|$M" "1|1"
expect "친척은 부모만 사진에 못 붙인다"               "$(stk "$A_FAMILY" "$PAR" 1)" ERR:42501
expect "다른집 관리자는 못 붙인다"                    "$(stk "$B_ADMIN" "$PUB" 1)" ERR:42501
one "insert into public.media_stickers (media_id, family_id, sticker) select '$PUB', '$FA', 'star' from generate_series(1, 17)" >/dev/null
expect "아빠도 한 장에 30개는 못 넘긴다"              "$(stk "$A_ADMIN" "$PUB" 1)" ERR:23514
one "delete from public.media_stickers where media_id = '$PUB'" >/dev/null

echo "▶ v9.14 · 알림 주소는 진짜 알림 서버만"
subto() { askq "$A_GRAND" "select public.push_subscribe('$1', '$KEY_P', '$KEY_A')"; }
for h in fcm.googleapis.com/fcm/send/x updates.push.services.mozilla.com/wpush/v2/x wns2-par02p.notify.windows.com/w/x web.push.apple.com/Qx; do
  expect "된다: ${h%%/*}"                             "$(subto "https://$h")" true
done
for h in evil.example/x web.push.apple.com.evil.example/x evil.example/web.push.apple.com/x evilpush.apple.com/x user@evil.example/fcm.googleapis.com/ fcm.googleapis.com:8443/x; do
  expect "안 된다: $h"                                "$(subto "https://$h")" ERR:23514
done
for i in 1 2 3 4 5 6; do
  U=e1000000-0000-0000-0000-00000000000$i
  one "insert into auth.users (id, email, raw_user_meta_data) values ('$U', 'sp$i@t.com', jsonb_build_object('invite_code', (select invite_code from public.families where id = (select family_id from public.profiles where id = '$B_ADMIN')), 'display_name', repeat('나', 28)))" >/dev/null
  one "insert into public.push_log (kind, ref, user_id) select 'signup', gen_random_uuid(), '$U' where $i < 6" >/dev/null
done
expect "한 시간에 5번 넘으면 가입 알림을 멈춘다"      "$(claim "$U" signup $U)" busy
one "update public.push_log set at = now() - interval '2 hours' where kind = 'signup'" >/dev/null
expect "시간이 지나면 다시 가고 이름은 20자까지"      "$(claimj "$U" signup $U 1 body)" "$(printf '나%.0s' $(seq 1 20))님이 가족으로 들어오고 싶어해요. 승인해 주세요"

echo "▶ v9.13 · 편지에 남의 사진 경로를 적을 수 없다"
LX=$(one "select gen_random_uuid()")
lins() { askq "$1" "insert into public.records (id, type, family_id, created_by, data) values ('$LX', '$2', '$FA', '$1', jsonb_build_object('vis', 'private', 'imagePath', '$3')) returning 'ok'"; }
expect "친척: 자기 편지 폴더는 된다"                  "$(lins "$A_FAMILY" letter "$FA/letters/$LX/a_p.jpg")" ok
expect "친척: 가족 사진 경로는 안 된다"               "$(lins "$A_FAMILY" letter "$FA/2026/12/a_o.jpg")" ERR:42501
expect "친척: 다른 편지 폴더는 안 된다"               "$(lins "$A_FAMILY" letter "$FA/letters/$A_ADMIN/a_p.jpg")" ERR:42501
expect "친척: .. 로 빠져나가지 못한다"                "$(lins "$A_FAMILY" letter "$FA/letters/$LX/../../2026/a_o.jpg")" ERR:42501
expect "관리자도 가족 사진 경로는 못 적는다"          "$(lins "$A_ADMIN" letter "$FA/2026/12/a_o.jpg")" ERR:42501
expect "편지가 아닌 기록에는 못 적는다"               "$(lins "$A_ADMIN" memo "$FA/letters/$LX/a_p.jpg")" ERR:42501
one "insert into public.records (id, type, family_id, created_by, data) values ('$LX', 'letter', '$FA', '$A_FAMILY', jsonb_build_object('vis', 'private'))" >/dev/null
lupd() { askq "$1" "with u as (update public.records set data = data || jsonb_build_object('imagePath', '$2') where id = '$LX' returning 1) select count(*) from u"; }
expect "나중에 고쳐서 적는 것도 막는다"               "$(lupd "$A_FAMILY" "$FA/2026/12/a_o.jpg")" ERR:42501
expect "나중에 자기 폴더로 적는 것은 된다"            "$(lupd "$A_FAMILY" "$FA/letters/$LX/m_p.jpg")" 1
expect "관리자가 옛 편지 사진을 옮기는 것도 된다"     "$(lupd "$A_ADMIN" "$FA/letters/$LX/m_p.jpg")" 1
one "delete from public.records where id = '$LX'" >/dev/null
expect "사진 줄로 편지 사진을 가리킬 수 없다"         "$(askq "$A_ADMIN" "insert into public.media (family_id, storage_path, preview_path, type, bytes, vis, uploaded_by) values ('$FA', '$FA/2026/12/q_o.jpg', '$FA/letters/$LX/a_p.jpg', 'image', 1, 'public', '$A_ADMIN') returning 'ok'")" ERR:42501

# 이미 있던 위치 옮기기: 트리거를 잠시 끄고 옛 행을 흉내 낸 뒤 006 을 다시 실행한다 (아래 휴대폰용 SQL 이 그 역할)
one "alter table public.media disable trigger media_gps_move_trg" >/dev/null
one "insert into public.media (id, family_id, storage_path, type, bytes, vis, uploaded_by, gps) values ('$GP', '$FA', '$FA/2026/12/old9_o.jpg', 'image', 1024, 'public', '$A_ADMIN', jsonb_build_object('lat', 33))" >/dev/null
one "alter table public.media enable trigger media_gps_move_trg" >/dev/null

echo "▶ 006 · 휴대폰용 짧은 SQL 도 같은 결과인지 (006-compact · 조각을 차례로 다시 실행)"
runf supabase/migrations/006-compact.sql
for f in supabase/migrations/mobile/006-*.sql; do runf "$f"; done
echo "  ✅ 006-compact.sql · mobile/006-*.sql 실행됨"
expect "다시 실행한 뒤에도 친척은 부모만 미리보기를 못 받는다" "$(ask "$A_FAMILY" "$PAR_P")" 0
expect "다시 실행한 뒤에도 친척은 공개 원본을 못 받는다"       "$(ask "$A_FAMILY" "$NEW")" 0
expect "다시 실행한 뒤에도 경로 위조는 막힌다" "$(askq "$B_ADMIN" "$(ins $B_ADMIN image 1024 null public "$OLD")")" ERR:42501
expect "다시 실행한 뒤에도 album_features 가 있다" "$(askq "" "select public.album_features() ->> 'version'" anon)" 7
expect "다시 실행한 뒤에도 관람자 사진은 승인 대기" "$(askq "$A_GRAND" "insert into public.media (id, storage_path, type, bytes, vis, uploaded_by) values (gen_random_uuid(), '$FA/2026/12/v9_o.jpg', 'image', 1024, 'public', '$A_GRAND') returning vis")" pending
expect "예전에 저장된 위치도 옮겨지고 비워진다" "$(one "select coalesce(m.gps::text, 'null') || ' ' || (p.gps ->> 'lat') from public.media m join public.media_private p on p.media_id = m.id where m.id = '$GP'")" "null 33"

echo
if [ "$FAILED" -gt 0 ]; then echo "❌ ${FAILED}건 실패 (${PASSED}건 통과)"; exit 1; fi
echo "✅ 권한 검사 ${PASSED}건 전부 통과"
run -d postgres -c "drop database if exists $DB" >/dev/null
