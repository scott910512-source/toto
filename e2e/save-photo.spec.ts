import { test, expect, type Page } from "@playwright/test";
import { stubScript } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 💾 사진 저장 (v9.1) — 아이폰에서 '다운로드' 가 아무 반응 없던 문제.
   폰: 받은 뒤 "📲 저장하기" → 공유 창(이미지 저장). 컴퓨터: 파일로 바로. */

const IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

async function openPhoto(page: Page) {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ role: "admin", albumReady: true, photos: 1, privatePhotos: 0 }) }));
  await page.goto("/app.html#/gallery", { waitUntil: "load" });
  await page.locator('button[aria-label$="사진 열기"]').first().click();
  return page.getByRole("dialog", { name: "사진 상세" });
}

test.describe("아이폰", () => {
  test.use({ userAgent: IPHONE_UA });
  test("1) 다운로드 → 받는 동안 '받는 중…' → '저장하기' 를 누르면 공유 창으로 사진 파일을 넘긴다", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __shared: Array<{ name: string; type: string; size: number }> };
      w.__shared = [];
      Object.defineProperty(navigator, "canShare", { configurable: true, value: (d: { files?: File[] }) => !!(d && d.files && d.files.length) });
      Object.defineProperty(navigator, "share", { configurable: true, value: async (d: { files: File[] }) => { for (const f of d.files) w.__shared.push({ name: f.name, type: f.type, size: f.size }); } });
    });
    const d = await openPhoto(page);
    await d.getByRole("button", { name: "⬇️ 다운로드" }).click();
    const sheet = page.getByRole("dialog", { name: "📲 사진 저장" });
    await expect(sheet).toBeVisible();
    await sheet.getByRole("button", { name: "📲 저장하기" }).click();
    await expect(sheet).toHaveCount(0);
    const shared = await page.evaluate(() => (window as unknown as { __shared: Array<{ name: string; size: number }> }).__shared);
    expect(shared).toHaveLength(1);
    expect(shared[0]!.name).toMatch(/^toto_.*\.jpg$/);
    expect(shared[0]!.size).toBeGreaterThan(0);
  });

  test("2) 공유를 못 쓰는 폰이면 파일로 받는다", async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(navigator, "canShare", { configurable: true, value: undefined }); });
    const d = await openPhoto(page);
    const dl = page.waitForEvent("download");
    await d.getByRole("button", { name: "⬇️ 다운로드" }).click();
    expect((await dl).suggestedFilename()).toMatch(/^toto_.*\.jpg$/);
  });
});

test("3) 컴퓨터는 바로 파일로 (저장 창 없이)", async ({ page }) => {
  const d = await openPhoto(page);
  const dl = page.waitForEvent("download");
  await d.getByRole("button", { name: "⬇️ 다운로드" }).click();
  expect((await dl).suggestedFilename()).toMatch(/^toto_.*\.jpg$/);
  await expect(page.getByRole("dialog", { name: "📲 사진 저장" })).toHaveCount(0);
});
