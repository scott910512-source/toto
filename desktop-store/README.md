# 또또 데스크탑 저장소 — 사진 원본을 집 컴퓨터 하드디스크에

Supabase 무료 플랜은 사진 파일을 **1 GB** 까지만 받아 줍니다. 사진 한 장의 용량
90% 가 원본(3~4 MB)이라 300장이면 찹니다. 이 서버를 24시간 켜 둔 집 컴퓨터
(홈어시스턴트 돌리는 데스크탑)에서 돌리면 **원본만 하드디스크로** 가고,
Supabase 에는 미리보기(0.4 MB)·썸네일·기록만 남아 **무료로 2,000장 넘게** 갑니다.

| | 어디에 | 데스크탑이 꺼져 있으면 |
|---|---|---|
| 갤러리·슬라이드쇼·날짜별 달력 | Supabase 미리보기 | 평소처럼 보임 |
| 기록·편지·설정 | Supabase DB | 평소처럼 |
| ⬇️ 원본 다운로드 | **데스크탑** | 미리보기(1600px)로 대신 저장하고 알려줌 |
| 새 사진 업로드 | 원본→데스크탑, 미리보기→Supabase | 그때만 원본도 Supabase 로 (알려줌) |

보안: 서버는 또또 앱의 **로그인 토큰**(Supabase JWT)을 Supabase 에 물어 가족인지
확인합니다. 새 비밀번호도, `service_role` 키도 없습니다. `anon` 키만 씁니다.
가족이 아니면 올리지도 받지도 못하고, 삭제는 올린 사람 본인과 관리자만 됩니다.
주소는 **https** 만 허용합니다 (토큰이 평문으로 새지 않게).

---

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
#  → {"ok":true,"version":"1.0.0","used":0,"files":0,"free":1998765432832}
```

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

## 5. 꼭 해야 하는 것 — 두 번째 복사본

데스크탑 하드 하나에만 두면 그 디스크가 죽는 날 원본이 사라집니다. 다음 중 하나를 해 두세요.

- **외장하드 미러링** (가장 쉬움)
  - Windows 작업 스케줄러에 매주: `robocopy D:\또또사진 E:\또또사진백업 /MIR /R:1 /W:1`
  - 리눅스 cron 에 매주: `rsync -a --delete /mnt/hdd/toto/ /mnt/usb/toto-backup/`
- Supabase 쪽 미리보기·기록은 지금처럼 GitHub Actions 가 매일 백업합니다 (`docs/백업.md`).
  데스크탑 원본은 그 백업에 **안 들어갑니다** — 백업 파일에는 미리보기가 대신 담깁니다.

## 6. 자주 묻는 것

- **얼마나 들어가나?** 하드 여유 공간만큼. 더보기 → 저장 공간에 "여유 N TB" 로 보입니다.
- **집 인터넷이 느리면?** 업로드는 폰 → 데스크탑으로 원본 3~4 MB 가 올라갑니다. 보통 가정
  회선이면 1~2초. 보는 건 Supabase 미리보기라 데스크탑 회선과 무관합니다.
- **데스크탑을 바꾸면?** `PHOTO_DIR` 폴더를 통째로 새 컴퓨터로 옮기고 같은 주소로 띄우면 됩니다.
  주소가 바뀌면 앱의 저장 공간에서 주소만 바꾸세요 (DB 에는 경로만 있고 주소는 없습니다).
- **그만 쓰고 싶으면?** 저장 공간에서 **⏸ 원본 저장 끄기**. 이미 데스크탑에 있는 원본은 그대로
  다운로드되고, 새 사진은 다시 Supabase 로 갑니다.
- **사진을 지우면?** 앱에서 지울 때 데스크탑에도 지우라고 보냅니다. 데스크탑이 꺼져 있었으면
  그 파일만 남는데(사진은 지워짐), 하드 용량만 조금 먹을 뿐 밖에서 보이지는 않습니다.

## 7. 서버 명세 (개발용)

| 요청 | 인증 | 설명 |
|---|---|---|
| `GET /health` | 없음 | `{ok, version, used, files, free}` |
| `PUT /o/<family>/<yyyy>/<mm>/<file>` | Bearer 토큰 | 본문을 그대로 저장 (임시 파일 → 이름 바꾸기). 201 `{ok,bytes}` |
| `GET` / `HEAD` 같은 경로 | Bearer | 파일 / 크기만 |
| `DELETE` 같은 경로 | Bearer | 올린 사람 또는 관리자 |

토큰 확인: `GET {SUPABASE_URL}/rest/v1/profiles?id=eq.<sub>` 를 **그 토큰으로** 호출 →
RLS 가 본인 행만 돌려줌 → `approved` 이고 `family_id` 가 키의 첫 칸과 같아야 함. 5분 캐시.
오류: 400 키 형식 · 401 로그인 · 403 다른 가족/권한 · 404 없음 · 413 `MAX_MB` 초과 · 507 디스크 가득.

테스트: `npm run test:desk` (가짜 Supabase 를 붙여 진짜 HTTP 로 두드린다).
앱 쪽 로직은 `src/lib/deskStore.ts`, 화면 흐름은 `e2e/desk-store.spec.ts`.
