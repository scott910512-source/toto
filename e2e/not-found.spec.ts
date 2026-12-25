import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

/* 주소를 틀리게 열면 깃허브의 404 화면 대신 앱으로 보낸다 (404.html).
   깃허브 페이지처럼: 없는 주소 → 404 상태로 404.html 내용 */
const HTML = readFileSync("404.html", "utf8");
for (const [bad, good] of [
  ["/toto/App.html", "/toto/app.html"],
  ["/toto/app.html/", "/toto/app.html"],
  ["/toto/app.html이거", "/toto/app.html"],
  ["/toto/app/x?invite=ABC#/gallery", "/toto/app.html?invite=ABC#/gallery"],
] as const) {
  test(`${bad} → 앱`, async ({ page }) => {
    await page.route("**/toto/**", (r) => new URL(r.request().url()).pathname === "/toto/app.html"
      ? r.fulfill({ contentType: "text/html", body: "<title>APP</title>" })
      : r.fulfill({ status: 404, contentType: "text/html", body: HTML }));
    await page.goto(bad).catch(() => {});
    await expect(page).toHaveTitle("APP");
    const u = new URL(page.url());
    expect(u.pathname + u.search + u.hash).toBe(good);
  });
}

test("앱 파일까지 없을 때는 계속 맴돌지 않고 버튼을 보여 준다", async ({ page }) => {
  let n = 0;
  await page.route("**/toto/**", (r) => { n++; return r.fulfill({ status: 404, contentType: "text/html", body: HTML }); });
  await page.goto("/toto/app.html");
  await expect(page.getByRole("link", { name: "또또 열기" })).toBeVisible();
  await page.waitForTimeout(500);
  expect(n).toBe(1);
});
