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
