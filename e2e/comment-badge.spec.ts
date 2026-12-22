import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 💬 갤러리 카드의 댓글 수 · 안 읽은 댓글 N · 알림을 누르면 그 사진으로 (v8.9) */

const ME = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";
const ago = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
const C = (id: string, media: string, user: string, min: number) =>
  ({ id, media_id: media, family_id: "fam-1", user_id: user, author_name: user === ME ? "아부지요" : "할머니", body: "댓글 " + id, created_at: ago(min) });

async function boot(page: Page, seed: Seed, hash = "#/gallery", seenBase = "2000-01-01T00:00:00.000Z") {
  await serveVendorLocally(page);
  await page.addInitScript(([k, base]) => {
    try { if (!localStorage.getItem(String(k))) localStorage.setItem(String(k), JSON.stringify({ base, m: {} })); } catch (e) { /* */ }
  }, [`toto-cseen:${ME}`, seenBase]);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ albumReady: true, photos: 3, privatePhotos: 0, ...seed }) }));
  await page.goto("/app.html" + hash, { waitUntil: "load" });
  await expect(page.locator("nav")).toBeVisible({ timeout: 20_000 });
}
const card = (page: Page, i: number) => page.locator(".photo-card").nth(i);

test("1) 카드에 댓글 수, 남이 쓴 안 읽은 댓글엔 N — 열어 보면 N 이 꺼진다", async ({ page }) => {
  await boot(page, { role: "family", mediaComments: [C("c1", "m0", OTHER, 5), C("c2", "m0", ME, 3), C("c3", "m1", ME, 2)] });
  await expect(card(page, 0).locator(".comment-badge")).toHaveAttribute("aria-label", "댓글 2개, 새 댓글 있음");
  await expect(card(page, 0).locator(".comment-new")).toHaveText("N");
  // 내 댓글만 있으면 N 은 없다
  await expect(card(page, 1).locator(".comment-badge")).toHaveAttribute("aria-label", "댓글 1개");
  await expect(card(page, 1).locator(".comment-new")).toHaveCount(0);
  // 댓글 없는 사진은 표시 없음
  await expect(card(page, 2).locator(".comment-badge")).toHaveCount(0);
  await card(page, 0).getByRole("button", { name: /님의 사진 열기/ }).click();
  const d = page.getByRole("dialog", { name: "사진 상세" });
  await d.locator(".detail-cmt-toggle").click();
  await expect(d.locator(".photo-comments")).toContainText("💬 댓글 2");
  await page.getByRole("dialog", { name: "사진 상세" }).getByRole("button", { name: "닫기" }).click();
  await expect(card(page, 0).locator(".comment-new")).toHaveCount(0);
  await expect(card(page, 0).locator(".comment-badge")).toHaveAttribute("aria-label", "댓글 2개");
});

test("2) 처음 쓰는 기기는 예전 댓글을 읽은 것으로 본다 (N 폭탄 없음)", async ({ page }) => {
  await boot(page, { role: "family", mediaComments: [C("c1", "m0", OTHER, 60)] }, "#/gallery", new Date().toISOString());
  await expect(card(page, 0).locator(".comment-badge")).toHaveAttribute("aria-label", "댓글 1개");
});

test("3) 알림 링크 #/gallery/p-<id> 로 오면 그 사진이 바로 열린다", async ({ page }) => {
  await boot(page, { role: "family", mediaComments: [C("c1", "m2", OTHER, 5)] }, "#/gallery/p-m2");
  const d = page.getByRole("dialog", { name: "사진 상세" });
  await expect(d).toBeVisible();
  await d.locator(".detail-cmt-toggle").click();
  await expect(d.locator(".photo-comments")).toContainText("댓글 c1");
  expect(await page.evaluate(() => location.hash)).toBe("#/gallery");
  await page.getByRole("dialog", { name: "사진 상세" }).getByRole("button", { name: "닫기" }).click();
  await expect(d).toHaveCount(0);
  await expect(page.locator(".calendar-view, [aria-label='달력']")).toHaveCount(0);
});

test("4) 이미 앱이 열려 있을 때 알림을 눌러도 (해시만 바뀌어도) 연다", async ({ page }) => {
  await boot(page, { role: "family" }, "#/dashboard");
  await page.evaluate(() => { location.hash = "#/gallery/p-m1"; });
  await expect(page.getByRole("dialog", { name: "사진 상세" })).toBeVisible();
});

test("5) 없는 사진이면 알려 주고 닫는다", async ({ page }) => {
  await boot(page, { role: "family" }, "#/gallery/p-nope");
  await expect(page.getByText("그 사진은 볼 수 없거나 지워졌어요.")).toBeVisible();
  await expect(page.getByRole("dialog", { name: "사진 상세" })).toHaveCount(0);
});
