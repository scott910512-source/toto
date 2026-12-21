import { test, expect, type Page } from "@playwright/test";
import { stubScript } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";
import { readFileSync } from "node:fs";

/* 일괄 등록 — 한 번에 200장까지 (예전엔 5장·10개 → 50장). 실제 아기 사진 대신 앱 아이콘을 쓴다. */
const ICON = readFileSync("icon-192.png");
const files = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `bulk${i}.png`, mimeType: "image/png", buffer: ICON }));
const mediaInserts = (page: Page) => page.evaluate(() =>
  (window as any).__E2E.calls.filter((c: any) => c.op === "insert" && c.t === "media").length);

async function open(page: Page, albumReady: boolean) {
  await serveVendorLocally(page);
  await page.route("**/exifr@*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "window.exifr={parse:async()=>null,gps:async()=>null};" }));
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ role: "admin", photos: 1, privatePhotos: 0, albumReady }) }));
  await page.goto("/app.html#/gallery", { waitUntil: "load" });
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "사진 업로드" }).first().click();
  const dlg = page.getByRole("dialog", { name: "📷 사진 업로드" });
  await expect(dlg).toBeVisible();
  return dlg;
}

for (const albumReady of [false, true]) {
  test.describe(albumReady ? "006 올리기 창" : "예전 올리기 창", () => {
    test("1) 12장을 한 번에 골라 모두 올린다 (예전엔 5장에서 잘림)", async ({ page }) => {
      test.slow();
      const dlg = await open(page, albumReady);
      await expect(dlg).toContainText("한 번에 200");
      await dlg.locator("input[multiple]").setInputFiles(files(12));
      await dlg.getByRole("button", { name: "업로드", exact: true }).click();
      await expect(dlg).not.toBeVisible({ timeout: 60_000 });
      expect(await mediaInserts(page)).toBe(12);
    });

    test("2) 200장이 넘으면 앞의 200장만 고르고 알려 준다", async ({ page }) => {
      test.slow();
      const dlg = await open(page, albumReady);
      await dlg.locator("input[multiple]").setInputFiles(files(202));
      await expect(page.getByText(/200(장|개)까지예요/).first()).toBeVisible({ timeout: 90_000 });
    });
  });
}
