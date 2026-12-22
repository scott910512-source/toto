#!/usr/bin/env node
/* 현재 운영 중인 정적 HTML 들이 깨지지 않았는지 확인한다.
   Vite 로 옮기는 중에도 이 파일들이 실제 서비스이므로, CI 가 매번 검사한다. */
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { readAppSource } from "./app-source.mjs";
import { transform } from "@babel/standalone";

const FILES = ["app.html", "dday.html", "gallery.html", "baby-care.html"];
let failed = 0;

/* 있으면 안 되는 것 — 되돌아오면 바로 잡는다.
   파일마다 성격이 달라 적용 범위를 나눈다. */
const FORBIDDEN = [
  // 모든 파일: 비밀번호 평문 저장
  { re: /localStorage\.setItem\(\s*["']baby-cred["']/, why: "비밀번호를 localStorage 에 저장", files: null },
  // 모든 파일: 실제 service_role 키가 박힌 경우 (주석의 경고 문구는 제외)
  { re: /["']sb_secret_[A-Za-z0-9_-]{10,}["']/, why: "service_role(비밀) 키가 코드에 있음", files: null },
  // app.html 전용: 가입 직후 권한 덮어쓰기 (Supabase 는 DB 트리거가 정한다)
  { re: /role:\s*["']viewer["'],\s*approved:\s*false/, why: "가입 직후 권한 덮어쓰기", files: ["app.html"] },
  // app.html 전용: src/ 에 있는 로직의 사본 (한 벌만 두기로 했다)
  { re: /const toDate = \(v\) =>/, why: "toDate 사본 (vendor/toto-core.js 를 쓴다)", files: ["app.html"] },
  { re: /const errMsg = \(e\) =>/, why: "errMsg 사본 (vendor/toto-core.js 를 쓴다)", files: ["app.html"] },
  { re: /AUTH_ERRORS/, why: "쓰이지 않는 Firebase 오류코드 표", files: ["app.html"] },
  { re: /const isoOf = \(v\) =>/, why: "isoOf 사본 (vendor/toto-core.js 를 쓴다)", files: ["app.html"] },
  { re: /const applySV = \(cur, sv\) =>/, why: "applySV 사본 (vendor/toto-core.js 를 쓴다)", files: ["app.html"] },
  { re: /const MAPPERS = \{/, why: "변환 표 사본 (vendor/toto-core.js 를 쓴다)", files: ["app.html"] },
  { re: /const watchRows = \(/, why: "실시간 구독 사본 (vendor/toto-core.js 를 쓴다)", files: ["app.html"] },
  { re: /const collHandle = \(/, why: "쿼리 빌더 사본 (vendor/toto-core.js 를 쓴다)", files: ["app.html"] },
  { re: /const docHandle = \(/, why: "문서 핸들 사본 (vendor/toto-core.js 를 쓴다)", files: ["app.html"] },
  { re: /const signedUrlCache = new Map/, why: "서명 URL 캐시 사본 (vendor/toto-core.js 를 쓴다)", files: ["app.html"] },
  { re: /const canSeePhoto = /, why: "공개범위 판단 사본 (vendor/toto-core.js 를 쓴다)", files: ["app.html"] },
  { re: /const tempStage = /, why: "체온 단계 사본 (vendor/toto-core.js 를 쓴다)", files: ["app.html"] },
  { re: /const MEDALS = \[/, why: "메달 목록 사본 (vendor/toto-core.js 를 쓴다)", files: ["app.html"] },
  // app.html 전용: 한 손으로 누르기 어려운 크기로 되돌아가는 것
  { re: /className="w-10 h-10 rounded-full hover:bg-slate-100/, why: "44px 보다 작은 다크모드 버튼", files: ["app.html"] },
  { re: /py-1\.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-[56]00/, why: "44px 보다 작은 작은글씨 버튼", files: ["app.html"] },
  // app.html 전용: 프론트가 권한을 직접 쓰는 코드 (DB 트리거가 정해야 한다)
  { re: /upd\.(role|approved|disabled)\s*=/, why: "프론트에서 role/approved/disabled 를 씀", files: ["app.html"] },
  { re: /isAdminEmail\(\s*user\.email\s*\)\s*(\|\||\?)/, why: "이메일만으로 관리자 권한을 줌", files: ["app.html"] },
  // app.html 전용: 12px 아래로 내려간 글씨 (한 손으로 보는 화면이다)
  { re: /text-\[(?:[0-9]|10|11)px\]/, why: "12px 보다 작은 글씨", files: ["app.html"] },
  { re: /fontSize:\s*(?:[0-9]|10|11)\b/, why: "12px 보다 작은 차트 글씨", files: ["app.html"] },
  // app.html 전용: 겁주는 표시 — 무엇이 급한지 구분이 안 된다
  { re: /🚨/u, why: "🚨 경고 표시 (⚠️ 로 통일하기로 했다)", files: ["app.html"] },
  // app.html 전용: 진단하는 말투
  { re: /비정상/, why: "'비정상' 판정 문구 (참고 범위 안내로 쓰기로 했다)", files: ["app.html"] },
];

/* 있어야 하는 것 — 없어지면 사용성·보안이 되돌아간 것이다 */
const REQUIRED = [
  { re: /purgeLegacyCredentials\(\)/, why: "예전 평문 비밀번호 정리", files: ["app.html"] },
  { re: /invite_code_exists/, why: "가입 전 초대코드 확인", files: ["app.html"] },
  { re: /useFocusTrap/, why: "모달 초점 가두기", files: ["app.html"] },
  { re: /addRecordUndoable/, why: "빠른 기록 실행취소", files: ["app.html"] },
  { re: /useHashRoute/, why: "화면 주소 기억 (뒤로가기)", files: ["app.html"] },
  { re: /rpc\(["']toggle_like["']/, why: "좋아요를 DB 함수로 처리 (남의 사진에도 눌러야 한다)", files: ["app.html"] },
  { re: /rpc\(["']touch_login["']/, why: "접속일 기록을 DB 함수로 처리", files: ["app.html"] },
  { re: /vendor\/toto-core\.js/, why: "공용 로직(vendor/toto-core.js) 불러오기", files: ["app.html"] },
  { re: /window\.TotoSQL/, why: "DB 보안 수정 SQL 복사 카드", files: ["app.html"] },
  { re: /h1 className="sr-only"/, why: "스크린리더용 화면 제목", files: ["app.html"] },
  { re: /window\.TotoCore/, why: "공용 로직을 실제로 사용", files: ["app.html"] },
  { re: /createStore\(sb\)/, why: "DB 접근 계층을 공용 모듈에서 가져옴", files: ["app.html"] },
  { re: /createStorage\(sb, BUCKET\)/, why: "Storage 접근을 공용 모듈에서 가져옴", files: ["app.html"] },
];

for (const f of FILES) {
  if (!existsSync(f)) continue;
  const html = readFileSync(f, "utf8");

  for (const rule of FORBIDDEN) {
    if (rule.files && !rule.files.includes(f)) continue;
    if (rule.re.test(html)) { console.error(`❌ ${f}: ${rule.why}`); failed++; }
  }
  for (const rule of REQUIRED) {
    if (rule.files && !rule.files.includes(f)) continue;
    if (!rule.re.test(html)) { console.error(`❌ ${f}: ${rule.why} 가 사라졌습니다`); failed++; }
  }

  const appSrc = readAppSource(html);
  if (appSrc === null) { console.log(`   ${f}: 앱 소스 없음 (건너뜀)`); continue; }
  try {
    transform(appSrc, { presets: [["react", { runtime: "classic" }]] });
    console.log(`✅ ${f} 문법 OK (${appSrc.length.toLocaleString()} chars)`);
  } catch (e) {
    console.error(`❌ ${f} 문법 오류: ${e.message}`);
    failed++;
  }
}

/* 서비스워커가 정적 파일에 HTML 을 돌려주지 않는지 */
if (existsSync("sw.js")) {
  const sw = readFileSync("sw.js", "utf8");
  if (!/req\.mode === "navigate"/.test(sw)) {
    console.error("❌ sw.js: navigate 분기가 없습니다 (정적 파일에 app.html 이 갈 수 있음)");
    failed++;
  } else console.log("✅ sw.js navigate/정적 분리 확인");
  if (!/supabase\\?\.co/.test(sw)) {
    console.error("❌ sw.js: supabase 요청이 캐시될 수 있습니다");
    failed++;
  } else console.log("✅ sw.js supabase 캐시 금지 확인");
}

/* 화면에 찍히는 버전과 서비스워커 캐시 이름이 어긋나면,
   "최신으로 새로고침" 을 눌러도 폰이 예전 화면을 계속 보여준다.
   실제로 한 번 겪은 문제라 검사로 고정한다. */
if (existsSync("app.html") && existsSync("sw.js")) {
  const v = readFileSync("app.html", "utf8").match(/APP_VERSION = "(v\d+(?:\.\d+)?)"/);
  const c = readFileSync("sw.js", "utf8").match(/CACHE = "toto-(v\d+(?:\.\d+)?)"/);
  if (!v || !c) {
    console.error("❌ 버전 표기를 찾지 못했습니다 (APP_VERSION / CACHE)");
    failed++;
  } else if (v[1] !== c[1]) {
    console.error(`❌ 버전 불일치: app.html ${v[1]} ≠ sw.js ${c[1]} — 폰이 최신화되지 않습니다`);
    failed++;
  } else console.log(`✅ 버전 일치 ${v[1]}`);

  /* app.html 이 부르는 vendor 주소의 ?v=NN 도 같아야 한다.
     어긋나면 새 HTML 이 옛 캐시의 코드를 받아 "업데이트했는데 그대로" 가 된다. */
  if (v) {
    const app = readFileSync("app.html", "utf8");
    const urls = [...app.matchAll(/vendor\/([\w.-]+\.(?:js|css))\?v=([\d.]+)/g)];
    const want = v[1].replace(/^v/, "");
    const wrong = urls.filter((u) => u[2] !== want).map((u) => `${u[1]}?v=${u[2]}`);
    const plain = [...app.matchAll(/(?:src|href)="vendor\/([\w.-]+\.(?:js|css))"/g)].map((u) => u[1]);
    if (wrong.length) {
      console.error(`❌ vendor 주소 버전이 ${want} 와 다릅니다 → ${wrong.join(", ")}`);
      failed++;
    } else if (plain.length) {
      console.error(`❌ vendor 주소에 버전이 없습니다 → ${plain.join(", ")} (?v=${want} 를 붙이세요)`);
      failed++;
    } else if (urls.length) {
      console.log(`✅ vendor 주소 버전 ${urls.length}곳 일치 (?v=${want})`);
    }
  }
}

/* 서비스워커가 오프라인용으로 담는 파일이 실제로 있는지.
   없는 파일이 목록에 있으면 그 기기는 오프라인에서 앱이 안 뜨는데,
   런타임에만 드러나고 조용히 지나간다. 커밋 전에 잡는다. */
if (existsSync("sw.js")) {
  const sw = readFileSync("sw.js", "utf8");
  const block = sw.match(/const SHELL = \[([\s\S]*?)\]/);
  if (!block) {
    console.error("❌ sw.js: 오프라인용 파일 목록(SHELL)을 찾지 못했습니다");
    failed++;
  } else {
    /* "./x.png" 와 `./x.js?v=${V}` 둘 다 받는다. ?v= 뒤는 떼고 본다.
       (버전 붙은 주소로 바꾸면서 vendor 파일 3개가 조용히 검사에서 빠졌었다) */
    const files = [...block[1].matchAll(/["`]\.\/([^"`]+)["`]/g)]
      .map((m) => m[1].replace(/\?.*$/, ""));
    const gone = files.filter((f) => !existsSync(f));
    if (gone.length) {
      console.error("❌ sw.js: 오프라인용 목록에 없는 파일이 있습니다 → " + gone.join(", "));
      failed++;
    } else console.log(`✅ 오프라인용 파일 ${files.length}개 모두 존재`);
  }
}

/* vendor/toto-core.js 는 src/ 에서 빌드한 결과물인데 저장소에 커밋된다.
   (Pages 가 브랜치를 그대로 내보내서 배포 시 빌드 단계가 없다)
   소스를 고치고 빌드를 잊으면, 테스트는 통과하는데 가족이 보는 화면은
   예전 코드가 돈다. 그 상황을 막기 위해 다시 빌드해 비교한다. */
if (existsSync("vendor/toto-core.js") && existsSync("src/legacy-bridge.ts")) {
  const before = readFileSync("vendor/toto-core.js", "utf8");
  try {
    execSync("npx vite build --config vite.core.config.ts", { stdio: "pipe" });
    const after = readFileSync("vendor/toto-core.js", "utf8");
    if (before !== after) {
      writeFileSync("vendor/toto-core.js", before);   // 검사가 파일을 바꾸지 않게 되돌린다
      console.error("❌ vendor/toto-core.js 가 src/ 와 어긋납니다 — npm run build:core 후 커밋하세요");
      failed++;
    } else console.log("✅ vendor/toto-core.js 가 src/ 와 일치");
  } catch (e) {
    console.error("❌ 공용 로직 빌드 실패: " + (e.stderr ? String(e.stderr).slice(0, 400) : e.message));
    failed++;
  }
}

/* vendor/app-compiled.js 는 app.html 의 JSX 를 컴파일한 것이다.
   소스만 고치고 다시 만들지 않으면, 가족은 예전 화면을 계속 본다
   (가장 눈에 안 띄는 종류의 사고다). 다시 만들어 비교한다. */
if (existsSync("vendor/app-compiled.js") && existsSync("tools/build-app-bundle.mjs")) {
  const before = readFileSync("vendor/app-compiled.js", "utf8");
  try {
    execSync("node tools/build-app-bundle.mjs", { stdio: "pipe" });
    const after = readFileSync("vendor/app-compiled.js", "utf8");
    if (before !== after) {
      writeFileSync("vendor/app-compiled.js", before);
      console.error("❌ vendor/app-compiled.js 가 app.html 과 어긋납니다 — npm run build:app 후 커밋하세요");
      failed++;
    } else console.log("✅ vendor/app-compiled.js 가 app.html 과 일치");
  } catch (e) {
    console.error("❌ 앱 컴파일 실패: " + (e.stderr ? String(e.stderr).slice(0, 300) : e.message));
    failed++;
  }
}

/* vendor/app.css 도 app.html 에서 만든 것이다. 클래스를 하나 더 쓰고 다시
   만들지 않으면 그 버튼만 스타일이 빠진 채 배포된다. 다시 만들어 비교한다. */
if (existsSync("vendor/app.css") && existsSync("tools/build-css.mjs")) {
  const before = readFileSync("vendor/app.css", "utf8");
  try {
    execSync("node tools/build-css.mjs", { stdio: "pipe" });
    const after = readFileSync("vendor/app.css", "utf8");
    if (before !== after) {
      writeFileSync("vendor/app.css", before);
      console.error("❌ vendor/app.css 가 app.html 과 어긋납니다 — npm run build:css 후 커밋하세요");
      failed++;
    } else console.log("✅ vendor/app.css 가 app.html 과 일치");
  } catch (e) {
    console.error("❌ CSS 빌드 실패: " + (e.stderr ? String(e.stderr).slice(0, 300) : e.message));
    failed++;
  }
}

/* 모바일용 짧은 SQL 은 원본에서 만든 것이라, 원본만 고치고 다시 만들지 않으면
   가족이 예전 SQL 을 돌리게 된다. 다시 만들어 비교한다. */
if (existsSync("tools/build-compact-sql.mjs") && existsSync("supabase/migrations/004-005-compact.sql")) {
  const files = ["supabase/migrations/004-005-compact.sql", "vendor/toto-sql.js",
    ...[1,2,3,4,5].map((n) => `supabase/migrations/mobile/0${n}.sql`)];
  const before = files.filter(existsSync).map((f) => [f, readFileSync(f, "utf8")]);
  try {
    execSync("node tools/build-compact-sql.mjs", { stdio: "pipe" });
    let drift = false;
    for (const [f, old] of before) {
      if (readFileSync(f, "utf8") !== old) { drift = true; writeFileSync(f, old); }
    }
    if (drift) {
      console.error("❌ 모바일용 SQL 이 원본과 어긋납니다 — npm run build:sql 후 커밋하세요");
      failed++;
    } else console.log("✅ 모바일용 SQL 이 원본과 일치");
  } catch (e) {
    console.error("❌ 모바일용 SQL 생성 실패: " + e.message);
    failed++;
  }
}

if (failed) { console.error(`\n${failed}건 실패`); process.exit(1); }
console.log("\n모두 통과");
