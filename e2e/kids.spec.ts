import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 👶 여러 아이 (v9.0) — 왼쪽 위 이름에서 아이 고르기 · 초대코드로 추가 · 관리자 화면.
   실제 권한(전환·승인·역할)은 DB 가 한다 (tools/sql-verify.sh 여러 아이). */

const KIDS = [
  { id: "fam-1", name: "또또네", baby: "또또", birthDate: "2026-12-08", role: "admin", approved: true, disabled: false, current: true },
  { id: "fam-2", name: "콩이네", baby: "콩이", birthDate: "2025-03-01", role: "family", approved: true, disabled: false, current: false },
  { id: "fam-3", name: "별이네", baby: "별이", role: "gallery_only", approved: false, disabled: false, current: false },
];

async function boot(page: Page, seed: Seed, hash = "#/dashboard") {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ albumReady: true, photos: 1, privatePhotos: 0, ...seed }) }));
  await page.goto("/app.html" + hash, { waitUntil: "load" });
  await expect(page.locator("nav")).toBeVisible({ timeout: 20_000 });
}
const rpc = (page: Page, fn: string) => page.evaluate((f) =>
  (window as unknown as { __E2E: { calls: Array<{ op: string; fn?: string; args?: unknown }> } }).__E2E.calls
    .filter((c) => c.op === "rpc" && c.fn === f).map((c) => c.args), fn);

test("1) 왼쪽 위 이름을 누르면 아이 목록 — 다른 아이를 고르면 전환하고 새로 불러온다", async ({ page }) => {
  await boot(page, { role: "admin", kids: KIDS });
  await page.locator(".kids-switch").click();
  const list = page.getByRole("list", { name: "내 아이 목록" });
  await expect(list.locator(".kid-item")).toHaveCount(3);
  await expect(list.locator(".kid-item").nth(0)).toContainText("지금 보는 중");
  await expect(list.locator(".kid-item").nth(1)).toContainText("콩이");
  await expect(list.locator(".kid-item").nth(1)).toContainText("가족");
  await expect(list.locator(".kid-item").nth(2)).toContainText("⏳ 승인 대기");
  const nav = page.waitForEvent("framenavigated");
  await list.locator(".kid-item").nth(1).click();
  await nav;
  // 새로 불러온 뒤 기록은 사라지므로 주소로 확인 — 홈으로 간다
  await expect(page).toHaveURL(/#\/dashboard$/);
  await expect(page.locator("nav")).toBeVisible({ timeout: 20_000 });
});

test("2) 지금 아이를 다시 누르면 아무 일도 없다", async ({ page }) => {
  await boot(page, { role: "admin", kids: KIDS });
  await page.locator(".kids-switch").click();
  await page.locator(".kid-item").first().click();
  expect(await rpc(page, "switch_family")).toEqual([]);
});

test("3) 더보기 → 아이 추가: 틀린 코드는 알려 주고, 맞는 코드는 그 집 승인 대기로", async ({ page }) => {
  await boot(page, { role: "admin", kids: KIDS.slice(0, 1) }, "#/more/kids");
  const input = page.getByLabel("아이 초대코드");
  await input.fill("zzzz");
  await page.getByRole("button", { name: "추가" }).click();
  await expect(page.getByText("초대코드를 찾을 수 없거나 만료됐어요.")).toBeVisible();
  expect(await rpc(page, "join_family")).toEqual([{ p_code: "ZZZZ" }]);
  await input.fill("bbbbbb");
  const nav = page.waitForEvent("framenavigated");
  await input.press("Enter");
  await nav;
  await expect(page).toHaveURL(/#\/dashboard$/);
  await expect(page.locator("nav")).toBeVisible({ timeout: 20_000 });
});

test("4) 006 16장 전이면 안내만 (이름 누르면)", async ({ page }) => {
  await boot(page, { role: "admin" });
  await page.locator(".kids-switch").click();
  await expect(page.locator(".kids-off")).toContainText("006 SQL 16장");
});

test("5) 관리자: 다른 아이를 보고 있는 가족을 승인·빼기", async ({ page }) => {
  await boot(page, { role: "admin", kids: KIDS, kidOthers: [
    { uid: "u-x", name: "이모", email: "x@t.com", role: "gallery_only", approved: false, disabled: false },
  ] }, "#/more/family");
  const card = page.locator(".family-others");
  await expect(card).toContainText("이모");
  await expect(card).toContainText("⏳ 승인 대기");
  await card.getByRole("button", { name: "가족으로 승인" }).click();
  await expect(page.getByText("이모님을 가족으로 승인했어요.")).toBeVisible();
  expect(await rpc(page, "member_set")).toEqual([{ p_user: "u-x", p_role: "family", p_approved: true, p_disabled: false }]);
});

test("6) 다른 아이를 볼 수 없는(관리자 아님) 사람에겐 그 카드가 없다", async ({ page }) => {
  await boot(page, { role: "parent", kids: KIDS, kidOthers: [{ uid: "u-x", name: "이모", role: "family", approved: true, disabled: false }] }, "#/more");
  await expect(page.locator(".family-others")).toHaveCount(0);
});

test("7) 승인 대기 화면에서 다른 아이로 돌아갈 수 있다", async ({ page }) => {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ role: "gallery_only", approved: false, photos: 0, privatePhotos: 0, kids: [
      { id: "fam-3", baby: "별이", role: "gallery_only", approved: false, disabled: false, current: true },
      { id: "fam-1", baby: "또또", role: "family", approved: true, disabled: false, current: false },
    ] }) }));
  await page.goto("/app.html", { waitUntil: "load" });
  await expect(page.getByText("승인 대기 중이에요")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".other-kids .kid-item")).toHaveCount(2);
  await expect(page.locator(".other-kids")).not.toContainText("다른 아이 추가");
});
