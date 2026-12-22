import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 🎉 새 메달 팝업 · 👀 가족 접속 현황 · 사진 조회수 (006 11장).
   진짜 막는 건 DB (tools/sql-verify.sh). 여기선 화면만 본다. */

const kst = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000 + 9 * 3600000).toISOString().slice(0, 10);

async function boot(page: Page, seed: Seed, hash = "#/") {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ albumReady: true, ...seed }) }));
  await page.goto("/app.html" + hash, { waitUntil: "load" });
  await expect(page.locator("nav")).toBeVisible({ timeout: 20_000 });
}

test("1) 메달을 따면 첫 화면에서 축하 팝업 — 한 번 보면 다시 안 뜬다", async ({ page }) => {
  await boot(page, { loginDays: [kst(2), kst(1), kst(0)] });
  const pop = page.getByRole("dialog", { name: "🎉 새 메달!" });
  await expect(pop).toBeVisible();
  await expect(pop).toContainText("첫 발걸음");
  await expect(pop).toContainText("3일 접속 달성");
  await pop.getByRole("button", { name: "고마워요 🎉" }).click();
  await expect(pop).toHaveCount(0);
  await page.reload();
  await expect(page.locator("nav")).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(500);
  await expect(page.getByRole("dialog", { name: "🎉 새 메달!" })).toHaveCount(0);
});

test("2) 메달이 없으면 팝업도 없다", async ({ page }) => {
  await boot(page, {});
  await page.waitForTimeout(500);
  await expect(page.getByRole("dialog", { name: "🎉 새 메달!" })).toHaveCount(0);
});

test("3) 관리자는 가족 접속 현황을 본다 — 오늘·이번 주·마지막 접속", async ({ page }) => {
  await boot(page, {
    role: "admin", loginDays: [kst(0)], lastLogin: new Date().toISOString(),
    extraProfiles: [
      { id: "p-g", email: "g@t.com", display_name: "할머니", role: "family", approved: true, disabled: false, family_id: "fam-1",
        login_days: [kst(3)], last_login: new Date(Date.now() - 3 * 86400000).toISOString(), letter_count: 0 },
      { id: "p-o", email: "o@t.com", display_name: "삼촌", role: "gallery_only", approved: true, disabled: false, family_id: "fam-1",
        login_days: [], letter_count: 0 },
    ],
  }, "#/more/family");
  const card = page.locator(".access-overview");
  await expect(card).toContainText("오늘 1명 · 이번 주 2명");
  const rows = card.locator(".access-row");
  await expect(rows.nth(0)).toContainText("방금");
  await expect(rows.nth(1)).toContainText("할머니");
  await expect(rows.nth(1)).toContainText("3일 전");
  await expect(rows.nth(2)).toContainText("삼촌");
  await rows.nth(1).getByRole("button").click();
  await expect(page.getByRole("dialog", { name: "할머니 현황" })).toContainText("마지막 3일 전");
});

test("4) 관람자에게는 접속 현황이 없다", async ({ page }) => {
  await boot(page, { role: "family" }, "#/gallery");
  await expect(page.locator(".access-overview")).toHaveCount(0);
});

test("5) 사진을 열면 조회를 남기고, 관리자는 누가 봤는지 본다", async ({ page }) => {
  await boot(page, { role: "admin", photos: 2, privatePhotos: 0, mediaViews: [{ media_id: "m0", user_id: "p-g", name: "할머니", n: 3 }] }, "#/gallery");
  await page.locator('button[aria-label$="사진 열기"]').first().click();
  const d = page.getByRole("dialog", { name: "사진 상세" });
  await d.getByRole("button", { name: /누가 봤는지/ }).click({ timeout: 5000 });
  await expect(d.locator(".photo-views")).toContainText("👀 조회 4회 · 할머니 3 · 아부지요 1", { timeout: 5000 });
  const calls = await page.evaluate(() => (window as any).__E2E.calls.filter((c: any) => c.op === "rpc" && c.fn === "media_view").map((c: any) => c.args));
  expect(calls[0]).toEqual({ p_media: "m0" });
});

test("6) 관람자도 조회는 남기지만 조회수는 못 본다", async ({ page }) => {
  await boot(page, { role: "family", photos: 2, privatePhotos: 0 }, "#/gallery");
  await page.locator('button[aria-label$="사진 열기"]').first().click();
  const d = page.getByRole("dialog", { name: "사진 상세" });
  await expect.poll(() => page.evaluate(() => (window as any).__E2E.calls.some((c: any) => c.fn === "media_view"))).toBe(true);
  await expect(d.locator(".photo-views")).toHaveCount(0);
});
