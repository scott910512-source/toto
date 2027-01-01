import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 🎬 기념 영상 (v9.32 · v9.33 홈 위에 바로) — 업데이트 뒤 처음 들어오면 한 번만 저절로 열린다 */

const MOVIE = "e7821f96-d5dd-489a-8c09-63115aae8aa7";
const SEEN = "toto-year-movie-2026-2";
const asMovie = { m1: { id: MOVIE, type: "video", mime: "video/mp4", duration_sec: 60, caption: "기념 영상" } };

async function boot(page: Page, seed: Seed, hash = "#/dashboard") {
  await serveVendorLocally(page);
  await page.clock.install({ time: new Date("2027-01-02T10:00:00+09:00") });
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ albumReady: true, photos: 3, privatePhotos: 0, ...seed }) }));
  await page.goto("/app.html" + hash, { waitUntil: "load" });
  await expect(page.locator("nav")).toBeVisible({ timeout: 20_000 });
}
const detail = (page: Page) => page.getByRole("dialog", { name: "사진 상세" });

test("1) 처음 들어오면 홈 위에 기념 영상이 열리고, 닫은 뒤 다시 들어오면 안 열린다", async ({ page }) => {
  await boot(page, { role: "family", mediaPatch: asMovie });
  await expect(detail(page)).toBeVisible();
  expect(await page.evaluate(() => location.hash)).toBe("#/dashboard");   // 홈 위에 바로 뜬다 (사진 탭으로 안 옮긴다)
  // 닫기 전에 앱을 다시 열면 또 뜬다 (아직 안 본 것)
  expect(await page.evaluate((k) => localStorage.getItem(k), SEEN)).toBeNull();
  await page.goto("/app.html#/dashboard", { waitUntil: "load" });
  await expect(detail(page)).toBeVisible();
  await detail(page).getByRole("button", { name: "닫기" }).click();
  await expect(detail(page)).toHaveCount(0);
  expect(await page.evaluate((k) => !!localStorage.getItem(k), SEEN)).toBe(true);
  await page.goto("/app.html#/dashboard", { waitUntil: "load" });
  await expect(page.locator("nav")).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(3500);
  await expect(detail(page)).toHaveCount(0);
  expect(await page.evaluate(() => location.hash)).toBe("#/dashboard");
});

test("2) 그 영상이 없으면 아무 일도 없다 (표시도 안 남긴다)", async ({ page }) => {
  await boot(page, { role: "family" });
  await page.waitForTimeout(3500);
  await expect(detail(page)).toHaveCount(0);
  expect(await page.evaluate(() => location.hash)).toBe("#/dashboard");
  expect(await page.evaluate((k) => localStorage.getItem(k), SEEN)).toBeNull();
});

test("3) 알림으로 다른 사진을 보러 왔으면 그 사진을 열고, 기념 영상은 다음으로 미룬다", async ({ page }) => {
  await boot(page, { role: "family", mediaPatch: asMovie }, "#/gallery/p-m2");
  await expect(detail(page)).toBeVisible();
  await page.waitForTimeout(3500);
  await expect(detail(page)).toBeVisible();
  await expect(detail(page).locator("video")).toHaveCount(0);
  expect(await page.evaluate((k) => localStorage.getItem(k), SEEN)).toBeNull();
});

test("4) 초대 가족(관람자)에게도 열린다", async ({ page }) => {
  await boot(page, { role: "viewer", mediaPatch: asMovie });
  await expect(detail(page)).toBeVisible();
});
