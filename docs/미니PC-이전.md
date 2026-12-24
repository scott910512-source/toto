# 또또 사진 저장소 — 지금(윈도우 D:\) → 나중(미니 PC) 옮기기

> 사진 **원본**은 집 컴퓨터 하드에, 앱 화면에는 **폰 화면 크기 미리보기**만.
> 지금은 윈도우 데스크탑 `D:\toto-photos` 에 Docker 로 돌리고,
> 미니 PC(x86, 오렌지파이 아님)가 오면 폴더째 옮긴다.

---

## 0. 한눈에 — 무엇이 어디에 있나

| 무엇 | 어디 | 크기(장당) | 데스크탑이 꺼지면 |
|---|---|---|---|
| 사진·영상 **원본** | 집 컴퓨터 하드 (`D:\toto-photos` → 나중엔 미니 PC 디스크) | 3~4 MB · 영상 ~100 MB | 앱은 미리보기로 대신 보여 줌 |
| 화면용 **미리보기** (긴 변 1280px) | Supabase Storage | 약 0.25 MB | 평소처럼 보임 |
| **썸네일** (400px) | Supabase Storage (+ 폰에 캐시) | 약 0.03 MB | 평소처럼 보임 |
| 기록·편지·설정 | Supabase DB | — | 평소처럼 |
| 매일 백업 (선택) | 집 컴퓨터 `backups/` 날짜 폴더 | — | 켜질 때 바로 한 번 |

- 미리보기 1280px = 아이폰 화면(1179px)에 딱 맞는 크기. 2026-12 v66 부터. 그 전에 올린 사진은 1600px 그대로.
- **데스크탑이 꺼져 있을 때 올린 사진**만 원본이 Supabase 로 간다. 나중에 앱의 **🚚 Supabase 원본을 데스크탑으로** 로 옮기면 된다.
- 비밀 키(`service_role` / `sb_secret_`)는 어디에도 안 쓴다. 공개 키(`sb_publishable_…`)만.

---

## 1단계 — 지금: 윈도우 데스크탑 `D:\toto-photos`

### 1-1. 준비 (한 번만) — Docker 없이 Node.js 로
이 집 윈도우는 버전이 낮아 **Docker Desktop 이 설치되지 않는다** (2026-12-19 확인: Win10 22H2 / Win11 23H2 이상 필요).
저장소 서버는 다른 프로그램이 필요 없는 Node.js 파일 하나라 **Node.js 만 깔면** 된다.

1. **Node.js LTS** 설치: https://nodejs.org → 왼쪽 **LTS** 버튼 → 받은 `.msi` 실행 → 계속 Next (기본값 그대로)
   - 확인: PowerShell 에서 `node -v` → `v22…` 같은 숫자 (20.6 이상이면 됨)
2. 폴더 만들기: `D:\toto-photos` (영문 경로로)

> 나중에 윈도우를 업데이트해서 Docker 를 쓰고 싶으면 1-4 의 "Docker 로" 를 보면 된다. 사진 폴더는 그대로 쓴다.

### 1-2. 서버 받기 (PowerShell)
```powershell
cd D:\
git clone -b claude/baby-care-firebase-app-QPyK0 https://github.com/scott910512-source/toto.git toto-src
cd D:\toto-src\desktop-store
```
> `git` 이 없으면 아래 ZIP 을 받아 `D:\toto-src` 에 풀기 (기본 브랜치엔 이 서버가 없으니 꼭 이 주소로)
> `https://github.com/scott910512-source/toto/archive/refs/heads/claude/baby-care-firebase-app-QPyK0.zip`

### 1-3. `.env` (메모장: `notepad .env` → "새로 만들까요?" 예)
```
# toto (첫 줄은 이 주석 그대로 — 메모장이 파일 맨 앞에 붙이는 표식이 설정을 망가뜨리지 않게)
SUPABASE_URL=https://cuxcxzqfcnofmuusxsvo.supabase.co
SUPABASE_ANON_KEY=sb_publishable_WlMyDul_E3NJqsD1PmUSGA_wtqjeJAT
PHOTO_DIR=D:/toto-photos
PORT=8787
ALLOWED_ORIGINS=https://scott910512-source.github.io
```
- 이 키는 앱 `supabase-config.js` 에 이미 공개돼 있는 **공개 키**라 괜찮다.
- `.env` 는 저장소에 커밋되지 않는다.
- 매일 백업까지 원하면 `TOTO_BACKUP_EMAIL` · `TOTO_BACKUP_PASSWORD` 추가 (→ `desktop-store/README.md` 5장). 이 비밀번호는 **이 컴퓨터 `.env` 에만**.

### 1-4. 실행 · 확인
**Docker 없이 (지금 이 PC)**
PowerShell 에 붙여넣기 — 창 없이 뒤에서 돌고, 윈도우에 로그인할 때마다 저절로 켜진다.
```powershell
cd D:\toto-src\desktop-store
Invoke-WebRequest "https://raw.githubusercontent.com/scott910512-source/toto/claude/baby-care-firebase-app-QPyK0/desktop-store/windows/setup-auto.ps1" -OutFile windows\setup-auto.ps1 -UseBasicParsing
powershell -ExecutionPolicy Bypass -File windows\setup-auto.ps1
```
→ 초록색 `[toto] OK - version …` 이면 성공. (서버가 죽으면 5초 뒤 알아서 다시 켠다)
- 확인: `http://localhost:8787/health` · 기록: `D:\toto-src\desktop-store\toto-store.log`
- 끄기: `powershell -ExecutionPolicy Bypass -File windows\setup-auto.ps1 -Remove`
- 윈도우가 **로그인돼 있고 절전이 아니어야** 돈다. 방화벽이 물으면 허용(개인 네트워크).
- 창을 보며 켜고 싶으면(문제 찾을 때) 먼저 위의 끄기 → `windows\start-toto-store.bat` 더블클릭.

**Docker 로 (윈도우 업데이트 후 · 또는 다른 PC)**
```powershell
docker compose up -d --build
Invoke-WebRequest http://localhost:8787/health | Select -Expand Content
```
컴퓨터를 껐다 켜도 Docker 가 다시 띄운다 (`restart: unless-stopped`). 둘을 **동시에 켜지는 말 것** (포트 8787 충돌).

### 1-4-b. 서버 새 버전으로 바꾸기 (Docker 없이)
1-4 의 명령을 그대로 한 번 더. 새 파일을 받고, 옛 서버를 끄고, 다시 켠다. 사진·`.env` 는 그대로다.
`http://localhost:8787/health` 의 `version` 이 바뀌었으면 끝.
- **1.3.0** 부터: 크게 보는 사진(미리보기)을 이 PC 가 내준다 → Supabase 전송량(월 5GB) 절약.
  옛 버전이어도 앱은 그대로 되고, 그때는 Supabase 에서 받는다.
- **1.4.0**: 초대 가족도 자기에게 보이는 영상을 재생한다 (앱 v9.11). 찍은 위치·기기 정보는 가리고 보낸다. 원본 받기는 여전히 부모만.
- **1.4.1**: 한 곳에서 요청을 쏟아도 가족은 들어온다 · 멈춘 영상 연결은 2분 뒤 끊는다 · 초대 가족 영상의 숨은 위치 정보를 더 꼼꼼히 가린다.
- **1.3.2**: 편지 사진(Storage 로 옮긴 것, 앱 v9.10)도 매일 백업한다.
- **1.3.1**: 보안 점검 반영 (끊긴 업로드·받기가 서버를 막던 것, 지운 사진 미리보기, 이름만 영상인 파일).
  사진 찍은 위치도 이 버전부터 백업에 들어간다 — 1.3.0 의 새 백업에는 위치가 비어 있다 (DB 에는 그대로 있음).

### 1-5. 밖에서 들어올 https 주소 — Tailscale Funnel (무료)
1. https://tailscale.com/download 설치 · 로그인
2. https://login.tailscale.com/admin/dns → **MagicDNS** · **HTTPS Certificates** 켜기
3. **관리자 권한** PowerShell:
   ```powershell
   tailscale funnel --bg 8787
   ```
   → `https://desktop-dp0gufa.<tailnet>.ts.net` 같은 주소. **이 주소를 적어 둔다.**
4. 폰 LTE 로 `<주소>/health` 열어 `{"ok":true…}` 확인.

### 1-6. 앱에서 켜기 (아빠 계정)
더보기 → **📦 저장 공간**
1. 데스크탑 주소에 1-5 주소 → **🔌 연결 확인** → 🟢
2. **💾 켜기** → 새 사진·영상 원본은 이제 `D:\toto-photos` 로
3. (선택) **🚚 Supabase 원본을 데스크탑으로** → 예전 원본도 옮겨 Supabase 용량 확보.
   데스크탑에 같은 크기로 저장된 걸 확인한 뒤에만 Supabase 쪽을 지운다. 중간에 멈춰도 안전.

> 주소가 바뀌면 `supabase-config.js` 의 `TOTO_HOME_DESKS` 도 고쳐서 올려야 한다 (v9.7).
> 앱은 거기 적힌 주소에만 로그인 정보를 자동으로 보낸다. 안 고치면 관리자에게만 확인 창이 뜬다.

### 1-7. 두 번째 복사본 (꼭)
하드 하나가 죽으면 원본이 다 사라진다. 작업 스케줄러에 매주:
```
robocopy D:\toto-photos E:\toto-photos-backup /MIR /R:1 /W:1
```
(E: = 외장하드. 새벽 백업이 끝난 뒤, 예: 05:00)

---

## 2단계 — 나중: 미니 PC 로 옮기기

미니 PC 는 x86 이라 **홈어시스턴트 OS(HAOS)를 그대로 설치**할 수 있다 → 또또 저장소는 **애드온**으로.
(오렌지파이와 달리 공식 이미지가 있다. HA 를 Docker/리눅스로 돌릴 거면 B 로.)

### 2-0. 옮기기 전 체크리스트
- [ ] 미니 PC 에 HA 설치·복원 끝 (HA 백업 → 새 기기에서 복원)
- [ ] 사진용 디스크: **SSD/외장하드** (eMMC·SD 말고). 지금 `D:\toto-photos` 크기 + 여유
- [ ] 지금 주소(`https://…ts.net`) 와 `.env` 내용 메모
- [ ] 앱 저장 공간 화면에서 "데스크탑 원본 N장 · 사용량" 숫자 메모 (옮긴 뒤 비교)

### 2-A. HAOS + 애드온 (추천)
1. 사진 디스크를 미니 PC 에 연결 → HA **설정 → 시스템 → 저장소** 에서 `/media` 로 연결
2. **설정 → 애드온 → 애드온 스토어 → ⋮ → 저장소** 에 추가
   `https://github.com/scott910512-source/toto#claude/baby-care-firebase-app-QPyK0`
3. **또또 사진 저장소** 설치 → 구성:
   | 항목 | 값 |
   |---|---|
   | supabase_url | `https://cuxcxzqfcnofmuusxsvo.supabase.co` |
   | supabase_anon_key | `sb_publishable_WlMyDul_E3NJqsD1PmUSGA_wtqjeJAT` |
   | data_dir | `/media/toto` |
   | backup_email / backup_password | (쓰던 값, 선택) |
4. **아직 시작하지 말고** 사진 복사 (2-C) → 그다음 **시작** → 로그에 `포트 8787`
5. https 주소: **Tailscale 애드온** → Funnel 로 8787 공개 (또는 Cloudflared 애드온)
6. 자세한 건 `desktop-store/ha-addon/DOCS.md`

### 2-B. 리눅스(Ubuntu 등) + Docker
```bash
git clone -b claude/baby-care-firebase-app-QPyK0 https://github.com/scott910512-source/toto.git
cd toto/desktop-store && cp .env.example .env   # 1-3 과 같은 값, PHOTO_DIR=/mnt/ssd/toto
docker compose up -d --build
```
https 는 Tailscale(`tailscale funnel --bg 8787`) 그대로.

### 2-C. 사진 폴더 옮기기 (핵심)
**폴더 구조를 그대로** 옮기면 된다. DB 에는 `desk:<가족id>/2026/12/…` 처럼 **경로만** 있고 주소는 없다.

1. 윈도우에서 서버 잠깐 멈춤 (옮기는 동안 새 원본이 안 생기게):
   ```powershell
   cd D:\toto-src\desktop-store; docker compose stop
   ```
   - Docker 없이 돌리고 있으면: 검은 창(toto photo store)을 닫고, `shell:startup` 의 바로가기도 지운다.
   - 이 사이에 올린 사진은 원본이 Supabase 로 간다 → 나중에 🚚 로 옮기면 됨.
2. `D:\toto-photos` **안의 모든 것**(가족id 폴더 · `mirror/` · `backups/` · `*.meta.json` 포함)을
   새 디스크의 `data_dir`(`/media/toto` 또는 `/mnt/ssd/toto`) **바로 아래로** 복사.
   - 외장하드로 옮겨 꽂거나, HA 의 **Samba share** 애드온을 켜고 네트워크로 `robocopy D:\toto-photos \\<미니PC>\media\toto /E`
   - `.meta.json` 을 빼먹으면 삭제 권한 확인이 안 된다 — **숨김·작은 파일까지 전부**.
3. 개수 확인: 윈도우 `(Get-ChildItem D:\toto-photos -Recurse -File).Count` ↔ 리눅스 `find /media/toto -type f | wc -l`
4. 새 서버 시작 → `<새 주소>/health` 확인

### 2-D. 앱 주소 바꾸기
더보기 → 📦 저장 공간 → 데스크탑 주소를 **새 https 주소**로 → 🔌 연결 확인 → 🟢
- 0-체크리스트에 메모한 "원본 N장·사용량" 과 같은지 비교.
- 아무 사진이나 열어 **⬇️ 다운로드** → 원본이 받아지면 끝.
- 주소를 Tailscale 기기 이름만 바꿔 **같은 주소**로 만들면 앱은 손댈 것도 없다.

### 2-E. 정리
- 1~2주 써 보고 이상 없으면 윈도우 쪽 서버 끄기 (검은 창 닫기 · `shell:startup` 바로가기 삭제, Docker 였다면 `docker compose down`) · Tailscale Funnel 끄기 (`tailscale funnel reset`)
- `D:\toto-photos` 는 **바로 지우지 말고** 한동안 백업으로 둔다.
- 1-7 의 주간 복사를 미니 PC 쪽으로 다시 설정 (`rsync -a /media/toto/ /media/usb-backup/toto/`).

### 문제가 생기면 (되돌리기)
- 새 서버가 안 뜨면 앱 주소만 예전 주소로 돌리고 윈도우에서 `start-toto-store.bat` 다시 실행 (Docker 였다면 `docker compose start`). 원본은 그대로 있다.
- 앱이 "데스크탑이 꺼져 있어요" 라고 해도 사진 보기는 계속 된다 (미리보기는 Supabase).

---

## 3. 이 구성과 관련된 파일

| 파일 | 내용 |
|---|---|
| `desktop-store/README.md` | 서버 설명 · 백업 · 서버 명세 |
| `desktop-store/ha-addon/DOCS.md` | 홈어시스턴트 애드온 설치 |
| `desktop-store/.env.example` | 설정 견본 |
| `desktop-store/windows/start-toto-store.bat` | Docker 없이 윈도우에서 켜기 (Node.js) |
| `app.html` `PREVIEW_PX` | 화면용 미리보기 크기 (1280) |
| `src/lib/deskStore.ts` | 앱 ↔ 저장소 통신 |
