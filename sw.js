/* 또또 아기수첩 · 서비스워커
   ---------------------------------------------------------------------------
   요청 종류별로 다르게 처리한다.

     화면 이동(navigate)  : 네트워크 우선 → 실패하면 캐시된 앱 화면
     JS/CSS/이미지/폰트   : 캐시 우선 + 뒤에서 갱신 (없으면 그냥 네트워크 오류)
     Supabase(인증·사진)  : 캐시 금지 — 기기에 토큰·가족 사진이 남지 않도록
       단, 썸네일(_t.jpg)·미리보기(_p.jpg)만은 예외 — 같은 사진을 볼 때마다 다시
       받으면 Supabase 전송량(무료 5GB/월)이 금방 찬다. 주소의 토큰은 매번 바뀌므로
       토큰을 뗀 경로로 담는다. 원본은 담지 않는다. 로그아웃하면 통째로 지운다.

   ⚠️ 정적 파일 요청에 앱 화면(app.html)을 돌려주지 않는다.
      예전에는 .js 가 실패하면 HTML 이 돌아와서 앱이 이상하게 깨졌다.
   배포할 때 CACHE 버전을 올리면 이전 캐시가 정리된다. */
const CACHE = "toto-v9.33";

/* app.html 이 vendor/*.js?v=NN 으로 부르므로, 미리 담을 때도 같은 주소를
   써야 한다. 주소가 다르면 오프라인에서 못 찾는다.
   버전은 캐시 이름에서 떼어 쓴다 — verify 가 APP_VERSION 과 같은지 본다. */
const V = CACHE.replace(/^.*-v/, "");

const SHELL = [
  "./app.html",
  // 앱이 이 파일 없이는 못 뜬다 (날짜·오류문구·설정진단). 셸에 포함한다.
  `./vendor/toto-core.js?v=${V}`,
  // 미리 컴파일한 앱. 없으면 Babel 로 되돌아가 느려진다.
  `./vendor/app-compiled.js?v=${V}`,
  `./vendor/app.css?v=${V}`,
  `./vendor/toto-sql.js?v=${V}`,
  "./dday.html",
  "./supabase-config.js",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png",
];

/* 썸네일 캐시 — 앱 버전이 바뀌어도 남긴다 (activate 가 지우지 않게 이름을 따로) */
const THUMBS = "toto-thumbs-v1";
const THUMBS_MAX = 1500;            // 썸네일 20KB·미리보기 200KB 안팎 → 넉넉히 잡아도 수백 MB 를 넘지 않게
const THUMB_RE = /^\/storage\/v1\/object\/sign\/family-media\/.+_[tp]\.jpg$/;
const isThumb = (u) => /\.supabase\.(co|in)$/.test(u.hostname) && THUMB_RE.test(u.pathname);

/* 📊 네트워크로 받은 썸네일·미리보기 크기를 앱에 알려 준다 (Supabase 전송량 추정용).
   캐시에서 꺼낸 건 전송이 없으니 안 센다. */
async function reportEgress(clientId, res) {
  try {
    let n = Number(res.headers.get("content-length")) || 0;
    if (!n) n = (await res.clone().blob()).size;
    if (!n) return;
    const c = clientId ? await self.clients.get(clientId) : null;
    const target = c || (await self.clients.matchAll({ type: "window" }))[0];
    if (target) target.postMessage({ type: "toto-egress", bytes: n });
  } catch (e) { /* 못 세도 그만 */ }
}

async function thumbFirst(req, clientId) {
  const u = new URL(req.url);
  const key = u.origin + u.pathname;          // ?token= 은 뗀다
  const c = await caches.open(THUMBS);
  const hit = await c.match(key);
  if (hit) return hit;
  // <img> 는 no-cors(불투명 응답)라 담으면 용량이 부풀고 상태도 모른다 → cors 로 다시 받는다
  const res = await fetch(req.url, { mode: "cors", credentials: "omit" });
  if (res.status === 200) {
    reportEgress(clientId, res);
    await c.put(key, res.clone());
    trimThumbs(c);
  }
  return res;
}
let trimming = false;
async function trimThumbs(c) {
  if (trimming) return;
  trimming = true;
  try {
    const keys = await c.keys();              // 넣은 순서 — 오래된 것부터 지운다
    for (let i = 0; i < keys.length - THUMBS_MAX; i++) await c.delete(keys[i]);
  } finally { trimming = false; }
}

/* 캐시하면 안 되는 요청 — 인증 토큰과 가족 사진 signed URL */
const BYPASS = /supabase\.co|supabase\.in|identitytoolkit|securetoken|google-analytics|googletagmanager/;

/* 캐시해도 되는 다른 주소 — 버전 고정된 공개 라이브러리·글꼴뿐.
   그 밖의 외부 주소(데스크탑 저장소 등)는 가족 사진 원본이 오가므로 담지 않는다. */
const CDN_OK = new Set(["unpkg.com", "cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"]);
const mayCache = (req) => {
  if (req.headers.has("authorization")) return false;
  const u = new URL(req.url);
  return u.origin === self.location.origin || CDN_OK.has(u.hostname);
};

/* 앱이 이 둘 없이는 못 뜬다. 나머지(아이콘 등)는 없어도 화면은 나온다. */
const MUST = ["./app.html", `./vendor/toto-core.js?v=${V}`, `./vendor/app-compiled.js?v=${V}`, `./vendor/app.css?v=${V}`];

self.addEventListener("install", (e) => {
  /* 한 장씩 담는다.
     예전에는 addAll 로 한 번에 담았는데, addAll 은 하나만 실패해도 전체가
     취소된다. 그걸 catch 로 삼키고 있었으니 아이콘 하나가 빠지면 오프라인이
     통째로 죽고 아무도 모르는 상태였다. */
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    const failed = [];
    await Promise.all(SHELL.map(async (url) => {
      try {
        const res = await fetch(url, { cache: "reload" });
        if (res && res.status === 200) await c.put(url, res.clone());
        else failed.push(url + " (HTTP " + (res && res.status) + ")");
      } catch (err) {
        failed.push(url + " (" + (err && err.message) + ")");
      }
    }));
    if (failed.length) {
      // 조용히 넘기지 않는다. 개발자 도구에서 바로 보이게 남긴다.
      console.error("[sw] 오프라인용 파일을 담지 못했습니다:", failed);
    }
    const missing = [];
    for (const m of MUST) if (!(await c.match(m))) missing.push(m);
    if (missing.length) console.error("[sw] 이게 없으면 오프라인에서 앱이 안 뜹니다:", missing);
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== THUMBS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* 앱이 "지금 바꿔줘" 하고 보내는 신호 */
self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
});

/* 📣 새 소식 알림 — toto-push 함수가 보낸 내용(암호화는 브라우저가 풀어 준다) */
self.addEventListener("push", (e) => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch (err) { m = { body: e.data ? e.data.text() : "" }; }
  const title = String(m.title || "또또 소식").slice(0, 80);
  e.waitUntil(self.registration.showNotification(title, {
    body: String(m.body || "").slice(0, 200),
    icon: "icon-192.png",
    badge: "icon-192.png",
    tag: String(m.tag || "toto"),
    renotify: true,
    data: { url: typeof m.url === "string" && m.url.startsWith("#/") ? m.url : "#/" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const hash = (e.notification.data && e.notification.data.url) || "#/";
  const target = new URL("app.html" + hash, self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.startsWith(self.registration.scope)) {
        await w.focus();
        try { await w.navigate(target); } catch (err) { w.postMessage({ type: "toto-nav", hash }); }
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});

/* 정상 응답만 캐시에 넣는다 (404·500 을 캐시하면 앱이 계속 깨진 걸 본다) */
const cacheable = (res) => res && res.status === 200 && (res.type === "basic" || res.type === "cors");

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method === "GET" && !req.headers.has("authorization") && isThumb(new URL(req.url))) {
    e.respondWith(thumbFirst(req, e.clientId || e.resultingClientId).catch(() => fetch(req)));
    return;
  }
  if (req.method !== "GET" || BYPASS.test(req.url)) return;
  // 화면 이동이 아닌데 허용 목록 밖이면 서비스워커가 손대지 않는다 (브라우저가 직접 받음)
  if (req.mode !== "navigate" && !mayCache(req)) return;

  // ── 화면 이동: 네트워크 우선, 끊기면 캐시된 앱 화면 ──────────────────
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (cacheable(res)) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const hit = await caches.match(req);
          if (hit) return hit;
          const url = new URL(req.url);
          // 어느 화면을 보려던 건지에 맞춰 돌려준다
          const shell = url.pathname.endsWith("dday.html") ? "./dday.html" : "./app.html";
          return (await caches.match(shell)) || Response.error();
        })
    );
    return;
  }

  // ── 그 밖의 파일: 캐시 우선 + 뒤에서 갱신 ────────────────────────────
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(req);
      const net = fetch(req)
        .then((res) => {
          if (cacheable(res)) cache.put(req, res.clone()).catch(() => {});
          return res;
        })
        .catch((err) => {
          // 캐시에도 없으면 그대로 실패시킨다.
          // (여기서 app.html 을 돌려주면 .js 자리에 HTML 이 들어가 앱이 깨진다)
          if (hit) return hit;
          throw err;
        });
      return hit || net;
    })
  );
});
