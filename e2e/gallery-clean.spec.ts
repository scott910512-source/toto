import { test, expect, type Page } from "@playwright/test";
import { stubScript } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 갤러리 카드는 사진 + 내 즐겨찾기(⭐) 하나만. 즐겨찾기는 로그인한 사람마다 따로(saved_photos). */
async function open(page: Page) {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ role: "admin", birthDate: "2026-12-08", photos: 3, privatePhotos: 0 }) }));
  await page.goto("/app.html#/gallery", { waitUntil: "load" });
  await expect(page.locator(".photo-card")).toHaveCount(3, { timeout: 15_000 });
}

test("1) 카드에는 올린 사람·좋아요가 없고 ☆ 버튼 하나만", async ({ page }) => {
  await open(page);
  const card = page.locator(".photo-card").first();
  await expect(card.getByRole("button", { name: /좋아요/ })).toHaveCount(0);
  await expect(card.getByText("아부지요")).toHaveCount(0);
  await expect(card.getByRole("button", { name: "즐겨찾기" })).toHaveAttribute("aria-pressed", "false");
});

test("2) ☆ 를 누르면 내 즐겨찾기에 들어가고, '즐겨찾기만' 으로 모아 본다", async ({ page }) => {
  await open(page);
  await page.locator(".photo-card").nth(1).getByRole("button", { name: "즐겨찾기" }).click();
  // 내 계정(saved_photos)에 적힌다
  await expect.poll(() => page.evaluate(() =>
    (window as any).__E2E.calls.filter((c: any) => c.t === "saved_photos" && /insert|upsert/.test(c.op)).length)).toBeGreaterThan(0);
  await expect(page.locator(".photo-card").nth(1).getByRole("button", { name: "즐겨찾기 빼기" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "즐겨찾기만 보기" }).click();
  await expect(page.locator(".photo-card")).toHaveCount(1);
  await page.getByRole("button", { name: "즐겨찾기만 보기" }).click();
  await expect(page.locator(".photo-card")).toHaveCount(3);
});

test("3) 즐겨찾기가 없으면 안내", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "즐겨찾기만 보기" }).click();
  await expect(page.getByText("즐겨찾기한 사진이 없어요.")).toBeVisible();
});

test("4) 더보기 › 저장한 사진에 실제 사진이 보이고, 누르면 크게 열린다", async ({ page }) => {
  await open(page);
  // 이미 즐겨찾기해 둔 사진 (가짜 DB 의 upsert 는 줄을 남기지 않아 직접 넣는다)
  await page.evaluate(() => {
    const db = (window as any).__E2E.db;
    db.saved_photos.push({ user_id: db.profiles[0].id, media_id: db.media[0].id, created_at: new Date().toISOString() });
    location.hash = "#/more/saved";
  });
  await expect(page.getByRole("heading", { name: "🔖 내 저장" })).toBeVisible();
  const img = page.locator(".photo-card img");
  await expect(img).toHaveCount(1);
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  await page.locator('.photo-card button[aria-label$="사진 열기"]').click();
  await expect(page.getByRole("dialog", { name: "사진 상세" }).locator("img").first()).toBeVisible();
});

test("5) 온 가족이 못 보는 사진(부모만·나만보기·승인 대기)만 빨간 테두리 — 홈 최근 사진도", async ({ page }) => {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({
      role: "admin", birthDate: "2026-12-08", albumReady: true, photos: 4, privatePhotos: 0,
      mediaPatch: { m0: { vis: "public" }, m1: { vis: "gift", gift_to: ["x"] }, m2: { vis: "private" }, m3: { vis: "pending" } },
    }) }));
  await page.goto("/app.html#/gallery", { waitUntil: "load" });
  await expect(page.locator(".photo-card")).toHaveCount(3, { timeout: 15_000 })   // 나만보기는 가리기 앨범에만 (v9.31);
  await expect(page.locator(".photo-card .limited-frame")).toHaveCount(2);
  const frame = page.locator(".photo-card .limited-frame").first();
  expect(await frame.evaluate((el) => { const c = getComputedStyle(el); return [c.borderTopWidth, c.borderTopColor]; })).toEqual(["3px", "rgb(239, 68, 68)"]);
  await page.screenshot({ path: "test-results/limited-gallery.png" });
  await page.evaluate(() => { location.hash = "#/dashboard"; });
  await expect(page.locator(".recent-photos img").first()).toBeVisible();
  await expect.poll(() => page.locator(".recent-photos .limited-frame").count()).toBeGreaterThan(0);
  // 온 가족 공개 사진엔 테두리가 없다
  expect(await page.locator(".recent-photos .limited-frame").count()).toBeLessThan(await page.locator(".recent-photos img").count());
});
