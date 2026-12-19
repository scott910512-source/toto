# 또또 데스크탑 저장소 — 사진 원본을 집 컴퓨터 하드디스크에

Supabase 무료 플랜은 사진 파일을 **1 GB** 까지만 받아 줍니다. 사진 한 장의 용량
90% 가 원본(3~4 MB)이라 300장이면 찹니다. 이 서버를 24시간 켜 둔 집 컴퓨터
(홈어시스턴트 돌리는 데스크탑)에서 돌리면 **원본만 하드디스크로** 가고,
Supabase 에는 폰 화면 크기 미리보기(1280px · 약 0.25 MB)·썸네일·기록만 남아 **무료로 3,000장 넘게** 갑니다.

| | 어디에 | 데스크탑이 꺼져 있으면 |
|---|---|---|
| 갤러리·슬라이드쇼·날짜별 달력 | Supabase 미리보기 | 평소처럼 보임 |
| 기록·편지·설정 | Supabase DB | 평소처럼 |
| ⬇️ 원본 다운로드 | **데스크탑** | 미리보기(1280px)로 대신 저장하고 알려줌 |
| 새 사진 업로드 | 원본→데스크탑, 미리보기→Supabase | 그때만 원본도 Supabase 로 (알려줌) |

보안: 서버는 또또 앱의 **로그인 토큰**(Supabase JWT)을 Supabase 에 물어 가족인지
확인합니다. 새 비밀번호도, `service_role` 키도 없습니다. `anon` 키만 씁니다.
원본을 올리고 받는 건 **부모(관리자·부모 계정)만**, 그것도 그 사진을 앱에서 볼 수 있을 때만
(사진의 공개 범위를 Supabase 가 그 사람 토큰으로 판정). 초대한 가족은 앱에서 미리보기로 봅니다.
삭제는 올린 사람 본인과 관리자만, 같은 이름으로 덮어쓰기는 안 됩니다.
주소는 **https** 만 허용합니다 (토큰이 평문으로 새지 않게).

---

## 홈어시스턴트 · 오렌지파이에서 쓰기

**HAOS(홈어시스턴트 OS)가 돌아가는 기기** — 애드온으로 설치합니다.
설치 방법은 [`ha-addon/DOCS.md`](ha-addon/DOCS.md) 를 보세요.
애드온 스토어 → 저장소에 `https://github.com/scott910512-source/toto#claude/baby-care-firebase-app-QPyK0` 추가 → **또또 사진 저장소** 설치.

**오렌지파이 4 Pro** — 2026년 12월 기준 이 보드용 **공식 HAOS 이미지는 없습니다**.
보통 Orange Pi 공식 Debian/Ubuntu 이미지 위에 Docker 를 깔고,
홈어시스턴트는 **Container** 방식, 또또 저장소는 위 2장의 `docker compose` 로 함께 띄웁니다
(이 경우 애드온 스토어는 없지만, Tailscale·cloudflared 도 Docker 로 띄울 수 있습니다).
HAOS 애드온을 꼭 쓰고 싶으면 공식 지원 기기(라즈베리파이 5, Home Assistant Green 등)나 x86 미니PC 를 쓰세요.
어느 쪽이든 **사진은 SD카드·eMMC 말고 USB SSD/외장하드**에 두세요.

## 1. 준비물

- 24시간 켜 두는 컴퓨터 + 여유 있는 하드디스크
- **Docker** — Windows 면 [Docker Desktop](https://www.docker.com/products/docker-desktop/), 리눅스면 `docker` + `docker compose`
- 밖(폰·조부모댁)에서 들어올 **https 주소** — 아래 3번

> 홈어시스턴트를 **HA OS(가상머신)** 로 돌리고 있다면 그 VM 안이 아니라
> **윈도우/리눅스 호스트 쪽**에 Docker 로 띄우세요. HA OS 는 임의 컨테이너를 못 돌립니다.
> (HA 를 Docker 로 돌리고 있으면 그 옆에 같이 띄우면 됩니다.)

## 2. 서버 띄우기 (5분)

```bash
# 1) 저장소 받기 (이미 있으면 생략)
git clone https://github.com/scott910512-source/toto.git
cd toto/desktop-store

# 2) 접속 정보
cp .env.example .env
#    .env 를 열어 SUPABASE_ANON_KEY 에 앱의 supabase-config.js 에 있는 sb_publishable_… 키를,
#    PHOTO_DIR 에 사진 둘 폴더를 적는다 (Windows 예: D:/또또사진, 리눅스 예: /mnt/hdd/toto)

# 3) 실행
docker compose up -d --build

# 4) 확인
curl http://localhost:8787/health
#  → {"ok":true,"version":"1.1.0"}
#    (사용량·여유 공간은 앱이 부모 계정 토큰을 붙여 물을 때만 나옵니다)
```

**Docker 가 안 깔리는 윈도우**(Win10 22H2 / Win11 23H2 미만)면 Node.js LTS 만 깔고
`windows/start-toto-store.bat` 을 실행하세요 (`.env` 의 `PHOTO_DIR` 을 그대로 씁니다). 자세히: `docs/미니PC-이전.md`.

Windows 에서 `git` 이 없으면 GitHub 에서 **Code → Download ZIP** 으로 받아
`desktop-store` 폴더만 써도 됩니다. PowerShell 에서 `curl` 대신
`Invoke-WebRequest http://localhost:8787/health | Select -Expand Content`.

컴퓨터를 껐다 켜도 `restart: unless-stopped` 라 Docker 가 다시 띄웁니다.
Windows 는 Docker Desktop 설정에서 **"Start Docker Desktop when you sign in"** 을 켜 두세요.

## 3. 밖에서 열기 (https 주소 만들기)

셋 중 하나. 공유기 포트를 열지 않아도 되는 **A** 를 추천합니다.

### A. Tailscale Funnel (무료 · 도메인 없어도 됨 · 추천)
1. 데스크탑에 [Tailscale](https://tailscale.com/download) 설치, 로그인
2. 관리자 페이지 → DNS → **MagicDNS** 와 **HTTPS Certificates** 켜기
3. 터미널에서
   ```bash
   tailscale funnel --bg 8787
   ```
   → `https://<컴퓨터이름>.<tailnet>.ts.net` 주소가 나옵니다. 이게 데스크탑 주소.
4. 폰(LTE)에서 그 주소 뒤에 `/health` 를 붙여 열어 `{"ok":true…}` 가 보이면 끝.

### B. Cloudflare Tunnel (무료 · 내 도메인이 있을 때)
```bash
docker run -d --name toto-tunnel --restart unless-stopped \
  cloudflare/cloudflared:latest tunnel --no-autoupdate run --token <터널 토큰>
```
Cloudflare Zero Trust → Tunnels 에서 터널을 만들고 `photos.내도메인` →
`http://host.docker.internal:8787` (리눅스는 `http://172.17.0.1:8787`) 로 연결합니다.

### C. 홈어시스턴트에 이미 DuckDNS + Let's Encrypt 가 있을 때
HA 의 Nginx Proxy Manager / Caddy 애드온에서 `photos.내아이디.duckdns.org` 를
데스크탑 `:8787` 로 넘기고 공유기에서 443 포트만 그쪽으로 열어 둡니다.

## 4. 앱에서 켜기

또또 앱 → **더보기 → 📦 저장 공간** (관리자만)
1. **데스크탑 주소** 에 3번에서 만든 https 주소 입력 → **🔌 연결 확인** → 🟢 연결됨
2. **💾 켜기** → 이제부터 새 사진의 원본은 데스크탑으로 갑니다
3. (선택) **🚚 Supabase 원본을 데스크탑으로** — 이미 올린 사진들의 원본을 한 장씩
   복사하고, 데스크탑에 같은 크기로 저장된 걸 확인한 뒤에만 Supabase 쪽을 지웁니다.
   미리보기는 그대로라 갤러리는 안 바뀝니다. 중간에 멈춰도 안전합니다.

## 5. 백업 — 데스크탑에 매일 쌓이게

`.env` 에 백업 계정을 적어 두면 서버가 **매일 한 번**(기본 새벽 3시 30분) Supabase 에
로그인해 기록과 사진을 이 컴퓨터로 내려받습니다. 켜 두기만 하면 손댈 일이 없습니다.

### 폴더 모양 (`PHOTO_DIR` = 컨테이너 안의 `/data`)

```
/data/
├─ <가족id>/2026/12/…_o.jpg          ← 데스크탑 원본 (앱이 올린 것, 이미 여기 있음)
│                 …_o.jpg.meta.json   ← 누가 올렸는지 (삭제 권한 확인용)
├─ mirror/<가족id>/2026/12/…         ← Supabase 파일 사본 (썸네일·미리보기·Supabase 원본)
│                                       새 것만 받고, 이미 있으면 건너뜀. 절대 안 지움
└─ backups/
   ├─ 2026-12-10/
   │   ├─ records.json  media.json  albums.json  family.json   ← DB 행 그대로
   │   ├─ backup-2026-12-10.json   ← 앱 📥 가져오기 형식(v3). 사진 데이터는 비어 있음
   │   └─ manifest.json            ← 개수 · 파일별 sha256 · 시작/끝 시각 · 서버 버전
   ├─ 2026-12-11/ …
   └─ last-run.json                ← 마지막 실행 결과 (껐다 켜도 남음)
```

- 날짜 폴더는 `KEEP_DAYS`(기본 30일)가 지나면 지웁니다. **미러와 원본은 지우지 않습니다**
  (앱에서 지운 사진도 미러에는 남습니다 — 실수로 지운 사진을 되찾을 수 있게).
- 파일 하나가 실패해도 백업은 끝까지 가고, 실패 수만 셉니다. 다음 날 다시 시도합니다.
- 컴퓨터를 켠 지 2분 뒤 오늘 백업이 없으면 한 번 바로 돌립니다 (새벽에 꺼져 있었을 때).

### 켜는 법

1. 앱에서 **백업 전용 가족 계정**을 하나 만들고(초대 코드로 가입) 관리자가 **승인**합니다.
   역할은 **부모**로 — 그래야 👪 부모만 사진과 원본까지 담깁니다. (🔒 나만보기 사진은
   올린 사람만 보므로 이 계정 백업에는 안 들어갑니다. 그것까지 원하면 관리자 계정을 쓰세요.)
2. `.env` 에 적습니다.
   ```
   TOTO_BACKUP_EMAIL=backup@우리집.메일
   TOTO_BACKUP_PASSWORD=그 계정 비밀번호
   BACKUP_AT=03:30
   KEEP_DAYS=30
   BACKUP_TZ=Asia/Seoul
   ```
   이 비밀번호는 **이 컴퓨터의 `.env` 에만** 있습니다. 저장소(`.env` 는 커밋 안 됨)에도,
   앱에도, `/health` 에도 나오지 않습니다. `service_role` 키는 여기서도 안 씁니다.
3. `docker compose up -d` 로 다시 띄우면 로그에 `백업 켜짐 · 매일 03:30 …` 이 보입니다.
   비워 두면 `백업 꺼짐` 이고 사진 저장은 그대로 됩니다.
4. 앱의 저장 공간 화면(또는 `GET /backup/status`)에서 마지막 백업 시각·개수를 확인하고,
   관리자는 **지금 백업**(`POST /backup/run`)을 누를 수 있습니다.

### 되살리기

- **기록·앨범·아기 정보**: 앱 → 더보기 → 💾 데이터 백업 → **📥 가져오기** 에
  `backups/날짜/backup-날짜.json` 을 넣습니다. 앱이 손으로 내보낸 백업과 같은 형식(v3)이라
  그대로 들어갑니다. 이 파일엔 사진 데이터가 없어서 가져오기는 사진을 "원본 없는 N장
  건너뜀" 으로 넘깁니다.
- **사진**: 파일은 이미 이 컴퓨터에 있습니다 — 원본은 `/data/<가족id>/…`, Supabase 에 있던
  미리보기·썸네일·원본은 `/data/mirror/<가족id>/…`. 필요한 사진을 앱의 **사진 올리기**로
  다시 올리거나, Supabase 프로젝트를 통째로 새로 만들 땐 `mirror/` 를 Storage 의
  `family-media` 버킷에 같은 경로로 올리고 `media.json` 행을 되넣으면 예전 그대로 연결됩니다.
- `manifest.json` 의 sha256 으로 파일이 망가지지 않았는지 확인할 수 있습니다
  (`sha256sum records.json`).

## 6. 꼭 해야 하는 것 — 두 번째 복사본

데스크탑 하드 하나에만 두면 그 디스크가 죽는 날 원본·미러·백업이 함께 사라집니다.
**`/data` 폴더 전체**(원본 + `mirror/` + `backups/`)를 다른 디스크로 복사해 두세요.

- **외장하드 미러링** (가장 쉬움)
  - Windows 작업 스케줄러에 매주: `robocopy D:\또또사진 E:\또또사진백업 /MIR /R:1 /W:1`
  - 리눅스 cron 에 매주: `rsync -a --delete /mnt/hdd/toto/ /mnt/usb/toto-backup/`
  - 새벽 백업이 끝난 뒤(예: 05:00)에 돌리면 그날 백업까지 함께 복사됩니다.
- GitHub Actions 의 암호화 백업(90일, `docs/백업.md`)은 **집 밖 사본**으로 그대로 둡니다.
  데스크탑 원본은 그 백업에 **안 들어갑니다** — 거기엔 미리보기가 대신 담깁니다.

## 7. 자주 묻는 것

- **얼마나 들어가나?** 하드 여유 공간만큼. 더보기 → 저장 공간에 "여유 N TB" 로 보입니다.
- **집 인터넷이 느리면?** 업로드는 폰 → 데스크탑으로 원본 3~4 MB 가 올라갑니다. 보통 가정
  회선이면 1~2초. 보는 건 Supabase 미리보기라 데스크탑 회선과 무관합니다.
- **데스크탑을 바꾸면?** `PHOTO_DIR` 폴더를 통째로 새 컴퓨터로 옮기고 같은 주소로 띄우면 됩니다.
  주소가 바뀌면 앱의 저장 공간에서 주소만 바꾸세요 (DB 에는 경로만 있고 주소는 없습니다).
- **그만 쓰고 싶으면?** 저장 공간에서 **⏸ 원본 저장 끄기**. 이미 데스크탑에 있는 원본은 그대로
  다운로드되고, 새 사진은 다시 Supabase 로 갑니다.
- **사진을 지우면?** 앱에서 지울 때 데스크탑에도 지우라고 보냅니다. 데스크탑이 꺼져 있었으면
  그 파일만 남는데(사진은 지워짐), 하드 용량만 조금 먹을 뿐 밖에서 보이지는 않습니다.

## 8. 서버 명세 (개발용)

"부모" = `role in (admin, parent)`. 초대 가족(`family`, `gallery_only`)은 `/o/…` 와 백업 API 모두 403.

| 요청 | 인증 | 설명 |
|---|---|---|
| `GET /health` | 없음 / Bearer(선택) | 토큰 없음·부모 아님 → `{ok, version}`. 부모 토큰 → `{ok, version, used, files, free}` (원본만 셈) |
| `PUT /o/<family>/<yyyy>/<mm>/<file>` | Bearer · 부모 | 임시 파일 → `link` 로 새 이름(덮어쓰기 없음). 201 `{ok,bytes}` · 409 이미 있음 · 415 형식 · 429 동시 업로드 초과(전체 4·한 사람 2) · 507 여유 < `MIN_FREE_MB`. 옆에 `<file>.meta.json` `{uid,at,bytes,mime}` |
| `GET` / `HEAD` 같은 경로 | Bearer · 부모 | 그 키의 media 행(`storage_path = 'desk:'‖key` 또는 `= key`)이 **그 토큰으로** 보여야 함. 행이 아직 없으면 30분 안에 직접 올린 본인만 |
| `DELETE` 같은 경로 | Bearer · 부모 | 관리자, 또는 `.meta.json` 의 올린 사람 본인. meta 없는 옛 파일은 관리자만 |
| `GET /backup/status` | Bearer · 부모 | 아래 |
| `POST /backup/run` | Bearer · 관리자 | 202 `{ok:true,started:true}` · 409 이미 도는 중 · 503 백업 꺼짐 |

`GET /backup/status` 응답:
```json
{ "enabled": true, "running": false, "at": "03:30", "keepDays": 30,
  "nextRunAt": "2026-12-10T18:30:00.000Z",
  "lastRun": { "startedAt": "…", "finishedAt": "…", "ok": true, "error": null,
               "counts": { "records": 5, "media": 3, "albums": 1, "files": 8,
                           "downloaded": 7, "skipped": 0, "failed": 1 },
               "bytes": 123456 },
  "ok": true, "counts": { … }, "bytes": 123456, "error": null }
```
`lastRun` 은 한 번도 안 돌았으면 `null`. 끝의 `ok·counts·bytes·error` 는 `lastRun` 과 같은 값
(설계 문서 §5 의 평평한 모양). 꺼져 있으면 `enabled:false`, `reason`, `nextRunAt:null`.
`counts.files` = 미러 대상 파일 수, `bytes` = 그 실행에서 쓴 JSON + 새로 받은 파일 바이트.
파일 몇 개 실패는 `ok:true` + `failed>0`, 로그인·DB 읽기 실패는 `ok:false` + `error`.

토큰 확인: `GET {SUPABASE_URL}/rest/v1/profiles?id=eq.<sub>` 를 **그 토큰으로** 호출 →
RLS 가 본인 행만 돌려줌 → `approved` 이고 `family_id` 가 키의 첫 칸과 같아야 함. 5분 캐시.
원본 열람: `GET /rest/v1/media?select=id,uploaded_by,vis&or=(storage_path.eq."desk:<key>",storage_path.eq."<key>")`
를 그 토큰으로 — 결정은 (토큰, 키) 마다 허락 60초 · 거절 10초 캐시.
경로 안전: 키 형식 검사, `%2f`·`\`·`..` 거절, `mirror/`·`backups/` 키 금지, 실제 경로(realpath)가
`/data` 밖이면(심볼릭 링크) 거절.
오류: 400 키 형식 · 401 로그인 · 403 다른 가족/권한 · 404 없음 · 409 이미 있음 · 413 `MAX_MB` 초과 ·
415 형식 · 429 동시 업로드 · 507 디스크 가득.

환경 변수: `SUPABASE_URL` `SUPABASE_ANON_KEY` `ALLOWED_ORIGINS` `MAX_MB`(100) `MIN_FREE_MB`(1024) `PORT`
`DATA_DIR`(/data) · 백업 `TOTO_BACKUP_EMAIL` `TOTO_BACKUP_PASSWORD` `BACKUP_AT`(03:30) `KEEP_DAYS`(30)
`BACKUP_TZ`(compose 기본 Asia/Seoul) `MEDIA_BUCKET`(family-media).

테스트: `npm run test:desk` (가짜 Supabase 를 붙여 진짜 HTTP 로 두드린다).
앱 쪽 로직은 `src/lib/deskStore.ts`, 화면 흐름은 `e2e/desk-store.spec.ts`.
