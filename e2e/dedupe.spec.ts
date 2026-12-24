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

test.describe("같은 파일 (v9.19)", () => {
  const clip = (n: number, name = "clip.mp4") => ({ name, mimeType: "video/mp4", buffer: Buffer.alloc(n, 1) });
  const base: Seed = { role: "admin", birthDate: "2026-12-08", photos: 2, privatePhotos: 0, albumReady: true };

  test("4) 이미 올린 영상은 건너뛰고, 다른 영상만 올린다", async ({ page }) => {
    const dlg = await open(page, { ...base, mediaPatch: { m0: { type: "video", bytes: 70000 } } });
    await dlg.locator("input[multiple]").setInputFiles([clip(70000), clip(70001, "other.mp4")]);
    await dlg.getByRole("button", { name: "업로드", exact: true }).click();
    await expect(dlg).not.toBeVisible();
    expect((await inserts(page)).map((c) => c.row!.bytes)).toEqual([70001]);
    await expect(page.getByText(/같은 사진 1장은 건너뜀/).first()).toBeVisible();
  });

  test("5) 한 번에 같은 영상을 두 번 골라도 한 번만 올린다", async ({ page }) => {
    const dlg = await open(page, base);
    await dlg.locator("input[multiple]").setInputFiles([clip(70000), clip(70000, "copy.mp4")]);
    await dlg.getByRole("button", { name: "업로드", exact: true }).click();
    await expect(dlg).not.toBeVisible();
    expect(await inserts(page)).toHaveLength(1);
  });

  test("6) 찍은 시각은 초까지 저장한다 — 그래야 다음에 같은 사진을 알아본다", async ({ page }) => {
    const dlg = await open(page, base);
    await dlg.locator("input[multiple]").setInputFiles([file("same.png")]);
    await dlg.getByRole("button", { name: "업로드", exact: true }).click();
    await expect(dlg).not.toBeVisible();
    expect(new Date(String((await inserts(page))[0]!.row!.captured_at)).toISOString()).toBe(SHOT);
    // 바로 다시 고르면 알아본다
    await page.getByRole("button", { name: "사진 업로드" }).first().click();
    const again = page.getByRole("dialog", { name: "📷 사진 업로드" });
    await again.locator("input[multiple]").setInputFiles([file("same.png")]);
    await expect(again.locator(".photo-dup")).toContainText("이미 올린 사진 같아요");
  });

  test("7) 분까지만 저장된 예전 사진도 크기가 똑같으면 건너뛴다", async ({ page }) => {
    // 이 브라우저가 줄여 만든 크기를 먼저 알아낸 뒤, 그 크기의 '예전 사진' 이 있는 것으로 다시 연다
    const big = await page.evaluate(async () => {
      const c = document.createElement("canvas"); c.width = c.height = 500; const x = c.getContext("2d")!; const d = x.createImageData(500, 500);
      let r = 7; for (let i = 0; i < d.data.length; i++) { r = (r * 16807) % 2147483647; d.data[i] = i % 4 === 3 ? 255 : r & 255; }
      x.putImageData(d, 0, 0); return c.toDataURL("image/png").split(",")[1]!;
    });
    const pic = { name: "same-big.png", mimeType: "image/png", buffer: Buffer.from(big, "base64") };
    const put = async (seed: Seed) => {
      const dlg = await open(page, seed);
      await dlg.locator("input[multiple]").setInputFiles([pic]);
      await expect(dlg.locator(".upload-item")).toHaveCount(1);
      await dlg.getByRole("button", { name: "업로드", exact: true }).click();
      await expect(dlg).not.toBeVisible();
      return inserts(page);
    };
    const first = await put(base);
    expect(first).toHaveLength(1);
    const bytes = Number(first[0]!.row!.bytes);
    expect(bytes).toBeGreaterThan(50000);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.goto("about:blank");
    expect(await put({ ...base, mediaPatch: { m0: { type: "image", bytes, captured_at: SHOT.replace(":15.000", ":00.000"), width: 500, height: 500 } } })).toHaveLength(0);
    await expect(page.getByText(/이미 올린 사진이라 1장 모두 건너뛰었어요/).first()).toBeVisible();
  });
});
