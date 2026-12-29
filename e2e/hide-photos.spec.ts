import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 🙈 사진 가리기 (관리자) — 여러 장 골라 가족·관람자에게 숨긴다. 실제로 막는 건 DB(RLS). */

async function open(page: Page, seed: Seed) {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript(seed) }));
  await page.goto("/app.html#/gallery", { waitUntil: "load" });
  await expect(page.getByRole("button", { name: /님의 사진 열기/ }).first()).toBeVisible({ timeout: 15_000 });
}
const updates = (page: Page) => page.evaluate(() =>
  (window as any).__E2E.calls.filter((c: any) => c.op === "update" && c.t === "media").map((c: any) => c.patch));

const openHidden = async (page: Page) => { await page.getByRole("button", { name: "앨범 보기" }).click(); await page.locator(".hidden-album").click(); };

test("1) 006 적용 후: 두 장 골라 가리면 '부모만' 으로 바뀌고 어디 있는지 알려 준다", async ({ page }) => {
  await open(page, { role: "admin", photos: 3, privatePhotos: 0, albumReady: true });
  await page.getByRole("button", { name: /사진 가리기/ }).click();
  const cards = page.getByRole("button", { name: /님의 사진 고르기/ });
  await expect(cards).toHaveCount(3);
  await cards.nth(0).click();
  await cards.nth(1).click();
  await expect(cards.nth(0)).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("region", { name: "사진 가리기" })).toContainText("2장 고름");
  await page.getByRole("button", { name: "🙈 2장 가리기" }).click();
  await expect.poll(async () => (await updates(page)).length).toBe(2);
  expect(await updates(page)).toEqual([{ vis: "parents" }, { vis: "parents" }]);
  // 끝나면 모드가 풀리고 다시 사진을 열 수 있다
  await expect(page.getByRole("button", { name: /님의 사진 열기/ }).first()).toBeVisible();

  await expect(page.getByText("앨범 → 🙈 가리기에서 볼 수 있어요")).toBeVisible();
  // 옮겨진 뒤의 화면은 6번에서 본다 (가짜 DB 에는 실시간 알림이 없다)
});

test("2) 006 적용 전: 가리면 '나만보기'(관리자·올린 사람만) — 부모만 값은 보내지 않는다", async ({ page }) => {
  await open(page, { role: "admin", photos: 2, privatePhotos: 0 });
  await page.getByRole("button", { name: /사진 가리기/ }).click();
  await expect(page.getByRole("region", { name: "사진 가리기" })).toContainText("관리자와 올린 사람만");
  await page.getByRole("button", { name: /님의 사진 고르기/ }).first().click();
  await page.getByRole("button", { name: "🙈 1장 가리기" }).click();
  await expect.poll(async () => (await updates(page)).length).toBe(1);
  expect(await updates(page)).toEqual([{ vis: "private" }]);
});

test("3) 관리자가 아니면 가리기 버튼이 없다", async ({ page }) => {
  await open(page, { role: "parent", photos: 2, privatePhotos: 0 });
  await expect(page.getByRole("button", { name: /사진 가리기/ })).toHaveCount(0);
});

test("4) 다이어리에 '탯줄 떨어진 날' 칸이 있다", async ({ page }) => {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ role: "admin", birthDate: "2026-12-08" }) }));
  await page.goto("/app.html#/records/milestone", { waitUntil: "load" });
  await expect(page.getByText("탯줄 떨어진 날").first()).toBeVisible({ timeout: 15_000 });
});

test("5) 부모만 사진 전부 고르기 → 계속 숨길 것만 빼고 다시 보이기 (가리기 앨범에서)", async ({ page }) => {
  await open(page, { role: "admin", photos: 4, privatePhotos: 0, albumReady: true, mediaPatch: { m0: { vis: "parents" }, m1: { vis: "parents" }, m2: { vis: "parents" } } });
  await openHidden(page);
  await page.getByRole("button", { name: "가린 사진 다시 보이기" }).click();
  await page.getByRole("button", { name: /부모만 사진 전부 고르기/ }).click();
  const bar = page.getByRole("region", { name: "가린 사진 다시 보이기" });
  await expect(bar).toContainText("3장 고름");
  await page.getByRole("button", { name: /님의 사진 고르기/ }).nth(0).click();   // 이건 계속 숨긴다
  await expect(bar).toContainText("2장 고름");
  await page.getByRole("button", { name: /2장 다시 보이기/ }).click();
  await expect.poll(async () => (await updates(page)).length).toBe(2);
  expect(await updates(page)).toEqual([{ vis: "public" }, { vis: "public" }]);
});

test("6) 가린 사진은 목록·달력·원래 앨범·홈에 없고 가리기 앨범에만 있다", async ({ page }) => {
  // m0 은 '첫 크리스마스' 앨범에 든 채로 가려졌다
  await open(page, { role: "admin", birthDate: "2026-12-08", photos: 3, privatePhotos: 0, albumReady: true, mediaPatch: { m0: { vis: "parents" }, m1: { vis: "private" } } });
  await expect(page.locator(".photo-card")).toHaveCount(1);
  await page.getByLabel("사진 검색").fill("부모");
  await page.getByLabel("사진 검색").fill("");
  await page.getByRole("button", { name: "앨범 보기" }).click();
  await expect(page.getByRole("button", { name: /첫 크리스마스/ }).first()).toContainText("0장");
  await expect(page.locator(".hidden-album")).toContainText("2장");
  await expect(page.locator(".hidden-album img")).toHaveCount(0);
  await page.locator(".hidden-album").click();
  await expect(page.locator(".photo-card")).toHaveCount(2);
  await expect(page.locator(".photo-card .limited-frame")).toHaveCount(2);
  await page.evaluate(() => { location.hash = "#/dashboard"; });
  await expect(page.locator(".recent-photos img")).toHaveCount(1);
});

test("7) 가족(친척)에게는 가리기 앨범이 없고, 자기가 올린 나만보기는 원래 자리에 있다", async ({ page }) => {
  await open(page, { role: "family", photos: 3, privatePhotos: 1, privateOwner: "me", albumReady: true });
  await expect(page.locator(".photo-card")).toHaveCount(3);
  await page.getByRole("button", { name: "앨범 보기" }).click();
  await expect(page.getByRole("button", { name: /첫 크리스마스/ }).first()).toBeVisible();
  await expect(page.locator(".hidden-album")).toHaveCount(0);
});

test("8) 사진이 전부 가려져 있어도 멈추지 않고 '사진 없음' 으로 끝난다", async ({ page }) => {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: stubScript({ role: "admin", photos: 2, privatePhotos: 0, albumReady: true, mediaPatch: { m0: { vis: "parents" }, m1: { vis: "parents" } } }) }));
  await page.goto("/app.html#/gallery", { waitUntil: "load" });
  await expect(page.getByRole("button", { name: "앨범 보기" })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".photo-card")).toHaveCount(0);
  await expect(page.getByText("찾는 중…")).toHaveCount(0);
  await openHidden(page);
  await expect(page.locator(".photo-card")).toHaveCount(2);
});
