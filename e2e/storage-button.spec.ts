import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 📦 저장 용량 보기 — 사진 탭에서 관리자·부모(엄마)가 바로 본다. 친척·관람전용은 버튼이 없다. */
async function open(page: Page, seed: Seed) {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ photos: 3, privatePhotos: 0, ...seed }) }));
  await page.goto("/app.html#/gallery", { waitUntil: "load" });
  await expect(page.getByRole("button", { name: /님의 사진 열기/ }).first()).toBeVisible({ timeout: 15_000 });
}

for (const role of ["admin", "parent"] as const) {
  test(`${role}: 저장 용량 버튼 → 창에 용량 막대가 나온다`, async ({ page }) => {
    await open(page, { role });
    await page.getByRole("button", { name: "저장 용량 보기" }).click();
    const dlg = page.getByRole("dialog", { name: /저장 용량/ });
    await expect(dlg.getByRole("progressbar", { name: "Supabase 저장 용량" })).toBeVisible();
    await expect(dlg).toContainText("사진 3장");
    // 데스크탑 저장소 설정으로 가는 길은 관리자에게만
    await expect(dlg.getByRole("button", { name: /데스크탑 저장소/ })).toHaveCount(role === "admin" ? 1 : 0);
  });
}

for (const role of ["family", "gallery_only"] as const) {
  test(`${role}: 저장 용량 버튼이 없다`, async ({ page }) => {
    await open(page, { role });
    await expect(page.getByRole("button", { name: "저장 용량 보기" })).toHaveCount(0);
  });
}

/* 🧹 중복 정리 (v9.20) — m0·m1 은 똑같은 사진, m2 는 다른 사진 */
const TWIN = { type: "image", bytes: 90000, width: 100, height: 100, captured_at: "2026-12-10T01:00:00Z", liked_by: [], caption: "", album_id: null, favorite: false, vis: "public" };
const PATCH = { m0: { ...TWIN, uploaded_at: "2026-12-10T05:00:00Z" }, m1: { ...TWIN, uploaded_at: "2026-12-10T03:00:00Z" } };
const dels = async (page: Page) => (await page.evaluate(() => (window as any).__E2E.calls as any[])).filter((c) => c.op === "delete" && c.t === "media");

test("중복 정리: 묻고 나서 나중에 올린 것만 지운다", async ({ page }) => {
  await open(page, { role: "admin", albumReady: true, mediaPatch: PATCH });
  await page.getByRole("button", { name: "저장 용량 보기" }).click();
  const card = page.locator(".dup-clean");
  await expect(card).toContainText("1개");
  await card.getByRole("button", { name: "중복 정리" }).click();
  await page.getByRole("button", { name: "취소" }).click();
  expect(await dels(page)).toHaveLength(0);
  await card.getByRole("button", { name: "중복 정리" }).click();
  await page.getByRole("button", { name: "1개 지우기" }).click();
  await expect(page.getByText("중복 1개를 정리했어요.")).toBeVisible();
  await expect(card).toHaveCount(0);
  const left = await page.evaluate(() => (window as any).__E2E.db.media.map((m: any) => m.id).sort());
  expect(left).toEqual(["m1", "m2"]);
});

test("중복 정리: 집 컴퓨터가 꺼져 원본을 못 지우면 사진을 그대로 둔다", async ({ page }) => {
  await open(page, { role: "admin", albumReady: true, mediaPatch: { ...PATCH, m0: { ...PATCH.m0, storage_path: "desk:fam-1/2026/12/a_o.jpg" } } });
  await page.getByRole("button", { name: "저장 용량 보기" }).click();
  await page.locator(".dup-clean").getByRole("button", { name: "중복 정리" }).click();
  await page.getByRole("button", { name: "1개 지우기" }).click();
  await expect(page.getByText(/1개는 못 지웠어요/)).toBeVisible();
  expect(await dels(page)).toHaveLength(0);
});

test("중복 정리: 관리자가 아니면 안 보인다", async ({ page }) => {
  await open(page, { role: "parent", albumReady: true, mediaPatch: PATCH });
  await page.getByRole("button", { name: "저장 용량 보기" }).click();
  await expect(page.getByRole("progressbar", { name: "Supabase 저장 용량" })).toBeVisible();
  await expect(page.locator(".dup-clean")).toHaveCount(0);
});
