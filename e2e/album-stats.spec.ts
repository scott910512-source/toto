import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 📊 사진 통계 (v9.26) — 총관리자(아빠)만. 진짜로 막는 건 DB (tools/sql-verify.sh) */
const w = (name: string, n: number) => ({ name, n });
const STATS = {
  since: "2026-12-19T03:00:00Z", photos: 350, opened: 120, views: 1540, likes: 33, comments: 12,
  top: {
    views: [{ id: "m1", n: 17, people: 2, who: [w("엄마", 10), w("삼촌", 7)] }, { id: "m0", n: 5, people: 1, who: [w("엄마", 5)] }, { id: "gone", n: 2, people: 1, who: [w("이모", 2)] }],
    kin: [{ id: "m0", n: 7, people: 1, who: [w("삼촌", 7)] }],
    likes: [{ id: "m2", n: 2, people: 2, who: [w("엄마", 1), w("이모", 1)] }],
  },
  people: [{ id: "a", name: "삼촌", views: 7, photos: 1, last_at: null, likes: 0, comments: 0 },
    { id: "b", name: "엄마", views: 15, photos: 2, last_at: new Date().toISOString(), likes: 3, comments: 4 }],
};
async function open(page: Page, hash: string, seed: Seed) {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: stubScript({ albumReady: true, photos: 3, privatePhotos: 0, albumStats: STATS, ...seed }) }));
  await page.goto("/app.html" + hash, { waitUntil: "load" });
}
const menu = (page: Page) => page.getByRole("button", { name: /사진 통계/ });

test("아빠: 더보기에서 열고, 순위를 바꾸고, 사진을 연다", async ({ page }) => {
  await open(page, "#/more", { role: "admin", owner: true });
  await menu(page).click();
  const s = page.locator(".album-stats");
  await expect(s).toContainText("1,540");
  await expect(s).toContainText("350장 중 120장");
  await expect(s.locator(".stat-row")).toHaveCount(3);
  await expect(s.locator(".stat-row").first()).toContainText("17번 · 2명");
  await expect(s.locator(".stat-row").first()).toContainText("엄마 10 · 삼촌 7");
  await expect(s.locator(".stat-row").nth(2)).toBeDisabled();            // 그새 지워진 사진
  await expect(s.locator(".stat-person").first()).toContainText("엄마"); // 많이 본 사람부터
  await s.getByRole("button", { name: "❤️ 좋아요" }).click();
  await expect(s.locator(".stat-row")).toHaveCount(1);
  await expect(s.locator(".stat-row")).toContainText("엄마 · 이모");
  await s.getByRole("button", { name: "💬 댓글" }).click();
  await expect(s).toContainText("아직 댓글이 없어요.");
  await s.getByRole("button", { name: "👵 친척만" }).click();
  await s.locator(".stat-row").first().click();
  await expect(page.getByRole("dialog", { name: "사진 상세" })).toBeVisible();
});

test("엄마(총관리자 아님): 메뉴가 없고 주소로 들어가도 숫자가 없다", async ({ page }) => {
  await open(page, "#/more", { role: "admin", owner: false });
  await expect(page.getByRole("button", { name: /가족 관리/ })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(menu(page)).toHaveCount(0);
  await page.evaluate(() => { location.hash = "#/more/stats"; });
  await expect(page.getByText("총관리자만 볼 수 있어요.")).toBeVisible();
  await expect(page.locator(".album-stats")).toHaveCount(0);
});

test("부모(관리자 아님)에게도 메뉴가 없다", async ({ page }) => {
  await open(page, "#/more", { role: "parent" });
  await expect(page.getByRole("button", { name: /저장한 사진/ })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(menu(page)).toHaveCount(0);
});

test("못 불러오면 다시 불러오기가 나온다", async ({ page }) => {
  await open(page, "#/more/stats", { role: "admin", owner: true, albumStats: undefined });
  await expect(page.getByRole("button", { name: "다시 불러오기" })).toBeVisible({ timeout: 20_000 });
});
