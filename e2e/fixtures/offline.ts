import type { Page } from "@playwright/test";

/* app.html 은 React·Babel·Tailwind 를 CDN 에서 받아온다.
   테스트 환경은 외부망이 막혀 있으므로, app.html 을 내려줄 때 CDN 주소만
   같은 출처(/e2e/vendor/...)로 바꿔치기한다.
   앱 코드 자체는 손대지 않으므로, 실제로 배포되는 그 파일을 검증하게 된다.
   같은 출처라 crossorigin/CORS 문제도 생기지 않는다. */

const SWAP: Array<[RegExp, string]> = [
  [/https:\/\/unpkg\.com\/react-dom@[^"']+/g, "/e2e/vendor/react-dom.js"],
  [/https:\/\/unpkg\.com\/react@[^"']+/g, "/e2e/vendor/react.js"],
  [/https:\/\/unpkg\.com\/@babel\/standalone@[^"']+/g, "/e2e/vendor/babel.js"],
  [/https:\/\/cdn\.jsdelivr\.net\/npm\/@babel\/standalone@[^"']+/g, "/e2e/vendor/babel.js"],
  [/https:\/\/unpkg\.com\/prop-types@[^"']+/g, "/e2e/vendor/prop-types.js"],
  [/https:\/\/unpkg\.com\/recharts@[^"']+/g, "/e2e/vendor/recharts.js"],
  [/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@[^"']+/g, "/e2e/vendor/exifr.js"],
  [/https:\/\/cdn\.tailwindcss\.com[^"']*/g, "/e2e/vendor/tailwind.js"],
  [/https:\/\/fonts\.googleapis\.com\/[^"']+/g, "/e2e/vendor/empty.css"],
];

/* 테스트 서버 주소. 여러 작업 사본을 동시에 돌릴 때 E2E_ORIGIN 으로 포트를 바꾼다 */
const ORIGIN = process.env.E2E_ORIGIN || "http://127.0.0.1:4173";

export async function serveVendorLocally(page: Page, htmlPath = "app.html"): Promise<void> {
  await page.route(
    (url) => url.pathname.endsWith(`/${htmlPath}`) && url.origin === ORIGIN,
    async (route) => {
      const res = await route.fetch();
      let html = await res.text();
      for (const [re, local] of SWAP) html = html.replace(re, local);
      await route.fulfill({ response: res, body: html, headers: { "content-type": "text/html; charset=utf-8" } });
    },
  );

  /* 미리 컴파일한 앱(vendor/app-compiled.js)도 같은 치환을 거친다.
     차트 라이브러리처럼 "필요할 때 받는" 주소는 app.html 이 아니라 이 안에
     들어 있어서, 여기서 안 바꾸면 그 요청이 밖으로 나가다 막힌다. */
  await page.route(
    (url) => url.pathname.endsWith("/vendor/app-compiled.js") && url.origin === ORIGIN,
    async (route) => {
      const res = await route.fetch();
      let js = await res.text();
      for (const [re, local] of SWAP) js = js.replace(re, local);
      await route.fulfill({ response: res, body: js, headers: { "content-type": "application/javascript; charset=utf-8" } });
    },
  );

  // 그래도 남은 외부 요청은 테스트가 밖으로 나가지 않도록 막는다
  await page.route((url) => url.origin !== ORIGIN, (r) => r.abort());
}
