import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";
import { readFileSync } from "node:fs";

/* 같은 사진 두 번 올리기 막기 — 찍은 시각(촬영정보) + 비율.
   테스트 환경엔 exifr(CDN)이 없어서, 파일 이름으로 찍은 시각을 돌려주는 가짜를 끼운다.
   (실제 아기 사진은 쓰지 않는다 — 앱 아이콘 파일로 시험한다) */

const SHOT = "2026-12-08T06:20:15.000Z";
const FAKE_EXIFR = `window.exifr = {
  parse: async (f) => (/^(same|twin)/.test(f.name) ? { DateTimeOriginal: new Date("${SHOT}") } : /^new/.test(f.name) ? { DateTimeOriginal: new Date("2026-12-10T01:00:00.000Z") } : null),
  gps: async () => null,
};`;

type Call = { op: string; t?: string; row?: Record<string, unknown> };
const inserts = async (page: Page) =>
  (await page.evaluate(() => (window as any).__E2E.calls as Call[])).filter((c) => c.op === "insert" && c.t === "media");

async function open(page: Page, seed: Seed) {
  await serveVendorLocally(page);
  await page.route("**/exifr@*/**", (r) => r.fulfill({ contentType: "application/javascript", body: FAKE_EXIFR }));
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript(seed) }));
  await page.goto("/app.html#/gallery", { waitUntil: "load" });
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "사진 업로드" }).first().click();
  const dlg = page.getByRole("dialog", { name: "📷 사진 업로드" });
  await expect(dlg).toBeVisible();
  return dlg;
}
// 이미 올린 사진 m0: 같은 시각에 찍은 192×192 (icon-192.png 와 같은 비율)
const SEED: Seed = { role: "admin", birthDate: "2026-12-08", photos: 2, privatePhotos: 0,
  mediaPatch: { m0: { captured_at: SHOT, width: 192, height: 192 } } };
const ICON = readFileSync("icon-192.png");
const file = (name: string) => ({ name, mimeType: "image/png", buffer: ICON });

for (const albumReady of [false, true]) {
  test.describe(albumReady ? "006 올리기 창" : "예전 올리기 창", () => {
    test("1) 이미 올린 사진은 알려 주고 기본으로 건너뛴다 — 새 사진만 올라간다", async ({ page }) => {
      const dlg = await open(page, { ...SEED, albumReady });
      await dlg.locator("input[multiple]").setInputFiles([file("same.png"), file("new.png")]);
      await expect(dlg.locator(".photo-dup")).toHaveCount(1);
      await expect(dlg.locator(".photo-dup")).toContainText("이미 올린 사진 같아요 → 건너뛰어요");
      await dlg.getByRole("button", { name: "업로드", exact: true }).click();
      await expect(dlg).not.toBeVisible();
      const rows = await inserts(page);
      expect(rows).toHaveLength(1);
      expect(String(rows[0]!.row!.captured_at)).toMatch(/^2026-12-10T01:00/);
      await expect(page.getByText(/같은 사진 1장은 건너뜀/).first()).toBeVisible();
    });

    test("2) '그래도 올리기' 를 누르면 올린다", async ({ page }) => {
      const dlg = await open(page, { ...SEED, albumReady });
      await dlg.locator("input[multiple]").setInputFiles([file("same.png")]);
      const btn = dlg.getByRole("button", { name: "그래도 올리기" });
      await btn.click();
      await expect(dlg.getByRole("button", { name: "건너뛰기" })).toHaveAttribute("aria-pressed", "true");
      await expect(dlg.locator(".photo-dup")).toContainText("그래도 올려요");
      await dlg.getByRole("button", { name: "업로드", exact: true }).click();
      await expect(dlg).not.toBeVisible();
      expect(await inserts(page)).toHaveLength(1);
    });

    test("3) 한 번에 같은 사진을 두 번 고르면 두 번째를 건너뛴다", async ({ page }) => {
      const dlg = await open(page, { role: "admin", birthDate: "2026-12-08", photos: 0, privatePhotos: 0, albumReady });
      await dlg.locator("input[multiple]").setInputFiles([file("same.png"), file("twin.png")]);
      await expect(dlg.locator(".photo-dup")).toHaveCount(1);
      await expect(dlg.locator(".photo-dup")).toContainText("이미 고른 사진");
    });
  });
}
