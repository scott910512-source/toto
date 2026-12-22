import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 📊 Supabase 전송량 추정 — 관리자 카드 · 홈 경고 · 앱이 받은 양을 DB 에 더하기 */

const GB = 1024 ** 3;
async function boot(page: Page, seed: Seed, hash = "#/") {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ albumReady: true, photos: 3, privatePhotos: 0, birthDate: "2026-12-08", ...seed }) }));
  await page.goto("/app.html" + hash, { waitUntil: "load" });
  await expect(page.locator("nav")).toBeVisible({ timeout: 20_000 });
}

test("1) 저장 공간 화면에 이번 달 전송량 카드", async ({ page }) => {
  await boot(page, { egress: { bytes: 1.5 * GB } }, "#/more/storage");
  const card = page.locator(".egress-card");
  await expect(card).toContainText("📊 이번 달 전송량");
  await expect(card).toContainText("1.50 GB · 30%");
  await expect(card).toContainText("한도 5.00 GB");
});

test("2) 80% 넘으면 홈에 경고 → 오늘은 그만", async ({ page }) => {
  await boot(page, { egress: { bytes: 4.3 * GB } });
  const a = page.locator(".egress-alert");
  await expect(a).toContainText("Supabase 전송량 86% 사용");
  await a.getByRole("button", { name: "오늘은 그만" }).click();
  await expect(a).toHaveCount(0);
  await page.reload();
  await expect(page.locator("nav")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".egress-card, .egress-alert")).toHaveCount(0);
});

test("3) 적게 쓰면 홈 경고 없음", async ({ page }) => {
  await boot(page, { egress: { bytes: 10 * 1024 * 1024 } });
  await expect(page.getByText(/마지막 수유/)).toBeVisible();
  await expect(page.locator(".egress-alert")).toHaveCount(0);
});

test("4) 006 13장 전이면 다시 적용하라고 알려 준다", async ({ page }) => {
  await boot(page, { egress: false }, "#/more/storage");
  await expect(page.locator(".egress-card")).toContainText("006 SQL 을 다시 적용하면 켜져요");
});

test("5) 앱이 받은 저장소 파일 크기를 DB 에 더한다", async ({ page }) => {
  await boot(page, {});
  await page.evaluate(async () => {
    const m = (window as unknown as { __totoEgress: { add: (n: number) => void; flush: () => Promise<void> } }).__totoEgress;
    m.add(123456);
    await m.flush();
  });
  expect(await page.evaluate(() => (window as unknown as { __egressAdded?: number }).__egressAdded || 0)).toBeGreaterThanOrEqual(123456);
});

test("6) 관람자에겐 경고가 없다", async ({ page }) => {
  await boot(page, { role: "family", egress: { bytes: 4.9 * GB } }, "#/gallery");
  await page.waitForTimeout(800);
  await expect(page.locator(".egress-alert, .egress-card")).toHaveCount(0);
});
