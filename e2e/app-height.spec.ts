import { test, expect } from "@playwright/test";
import { stubScript } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 📱 아이폰 홈 화면 앱에서 하단 메뉴 밑이 비고 홈이 안 내려가던 문제 (v9.1)
   — 앱 높이를 실제 창 높이로 맞추고, 창이 바뀌면 다시 잰다. 본문만 스크롤한다. */
test("앱 셸은 창 높이와 같고, 창이 바뀌면 따라가며, 홈은 끝까지 내려간다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ role: "admin", birthDate: "2026-12-08", records: 30, photos: 6 }) }));
  await page.goto("/app.html#/dashboard", { waitUntil: "load" });
  await expect(page.locator("nav")).toBeVisible({ timeout: 20_000 });
  const shellH = () => page.evaluate(() => Math.round((document.querySelector(".app-shell") as HTMLElement).getBoundingClientRect().height));
  expect(await shellH()).toBe(700);
  // 하단 메뉴가 화면 맨 아래에 붙어 있다 (밑이 비지 않는다)
  const navBottom = await page.evaluate(() => Math.round(document.querySelector(".app-shell nav")!.getBoundingClientRect().bottom));
  expect(navBottom).toBe(700);
  await page.setViewportSize({ width: 390, height: 560 });
  await expect.poll(shellH).toBe(560);
  // 본문(.app-main)만 끝까지 내려가고 문서는 그대로
  const r = await page.evaluate(() => {
    const m = document.querySelector(".app-main") as HTMLElement;
    m.scrollTop = 99999;
    return { main: m.scrollTop, can: m.scrollHeight - m.clientHeight, doc: window.scrollY };
  });
  expect(r.main).toBeGreaterThan(0);
  expect(r.main).toBe(r.can);
  expect(r.doc).toBe(0);
});
