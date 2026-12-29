import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 🙌 쓰기 편하게 (v9.15) */
async function boot(page: Page, seed: Seed, hash = "") {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) => r.fulfill({ contentType: "application/javascript", body: stubScript({ birthDate: "2026-12-01", ...seed }) }));
  await page.goto("/app.html" + hash, { waitUntil: "load" });
}
/** 글자와 뒤 배경의 밝기 차이 (WCAG). 색은 화면이 실제로 그리는 값 */
const contrast = (page: Page, sel: string) => page.locator(sel).first().evaluate((el) => {
  const rgb = (c: string) => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]: number[]) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!); };
  let bg = [255, 255, 255];
  for (let n: Element | null = el; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length === 3 || c[3]! > 0.9) { bg = c; break; } }
  const a = lum(rgb(getComputedStyle(el).color)), b = lum(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
});

test("1) 로그아웃은 한 번 물어보고 나간다", async ({ page }) => {
  await boot(page, {});
  await page.getByRole("button", { name: "로그아웃" }).first().click({ timeout: 20_000 });
  await expect(page.getByText("로그아웃할까요?")).toBeVisible();
  await page.getByRole("button", { name: "취소" }).click();
  await expect(page.getByText("빠른 입력")).toBeVisible();
  await page.getByRole("button", { name: "로그아웃" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "로그아웃" }).click();
  await expect(page.getByText("로그아웃 되었습니다")).toBeVisible();
});

test("2) 화면에 아직 안 불러온 사진도 검색된다", async ({ page }) => {
  await boot(page, { photos: 90, privatePhotos: 0 }, "#/gallery");
  const cards = page.locator(".photo-grid button");
  await expect(cards.first()).toBeVisible({ timeout: 20_000 });
  // 가장 오래된 사진의 메모로 찾는다
  const old = await page.evaluate(async () => {
    const { data } = await (window as any).supabase.createClient("x", "y").from("media").select("*").order("uploaded_at", { ascending: true }).limit(1);
    return data[0].caption as string;
  });
  await page.getByPlaceholder(/검색/).first().fill(old);
  await expect(page.getByText("검색 결과가 없어")).toHaveCount(0);
  await expect(cards.first()).toBeVisible();
});

test("3) 기록 수정·삭제 버튼은 손가락 크기", async ({ page }) => {
  await boot(page, { records: 2 }, "#/records/sleep");
  for (const name of ["기록 수정", "기록 삭제"]) {
    const b = await page.getByRole("button", { name }).first().boundingBox({ timeout: 20_000 });
    expect(b!.width).toBeGreaterThanOrEqual(44); expect(b!.height).toBeGreaterThanOrEqual(44);
  }
});

test("4) 관람 화면: 알림이 있는 탭 이름", async ({ page }) => {
  await boot(page, { role: "family" });
  await page.getByRole("button", { name: /메달·알림/ }).click({ timeout: 20_000 });
  await expect(page.locator(".push-card")).toBeVisible();
});

test("5) 올리기 창: 고른 사진이 작게 보이고 업로드 버튼이 늘 보인다", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await boot(page, { albumReady: true }, "#/gallery");
  await page.getByRole("button", { name: "사진 업로드" }).first().click({ timeout: 20_000 });
  const dlg = page.getByRole("dialog", { name: "📷 사진 업로드" });
  await dlg.locator("input[multiple]").setInputFiles(["icon-192.png", "icon-192.png"]);
  await expect(dlg.locator(".upload-thumb img")).toHaveCount(2);
  expect(await dlg.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);   // 옆으로 넘치지 않는다
  const b = await dlg.getByRole("button", { name: "업로드", exact: true }).boundingBox();
  expect(b!.y + b!.height).toBeLessThanOrEqual(640);
});

for (const dark of [false, true]) test(`6) 흐린 글씨가 없다 (${dark ? "어두운" : "밝은"} 화면)`, async ({ page }) => {
  await page.addInitScript((d) => localStorage.setItem("baby-theme", d ? "dark" : "light"), dark);
  await boot(page, { records: 2 }, "#/records/sleep");
  await expect(page.getByRole("button", { name: "기록 수정" }).first()).toBeVisible({ timeout: 20_000 });
  expect(await contrast(page, "main .text-slate-400")).toBeGreaterThanOrEqual(4.5);
  expect(await contrast(page, "main .bg-teal-700.text-white")).toBeGreaterThanOrEqual(4.5);
});

test("7) 가입 안내: 코드가 없으면 새 수첩, 있으면 승인 안내", async ({ page }) => {
  await boot(page, { loggedOut: true });
  await page.getByRole("button", { name: /가입/ }).first().click({ timeout: 20_000 });
  await expect(page.getByText(/새 수첩이 만들어져요/)).toBeVisible();
  await page.getByLabel("초대코드").fill("ABCDEF");
  await expect(page.getByText(/관리자가 승인한 뒤/)).toBeVisible();
});

test("8) 많이 골라도 화면에 보이는 줄만 그림을 만든다", async ({ page }) => {
  await boot(page, { albumReady: true }, "#/gallery");
  await page.getByRole("button", { name: "사진 업로드" }).first().click({ timeout: 20_000 });
  const dlg = page.getByRole("dialog", { name: "📷 사진 업로드" });
  await dlg.locator("input[multiple]").setInputFiles(Array(60).fill("icon-192.png"));
  await expect(dlg.locator(".upload-item")).toHaveCount(60);
  await expect(dlg.locator(".upload-thumb img").first()).toBeVisible();
  await page.waitForTimeout(800);
  expect(await dlg.locator(".upload-thumb img").count()).toBeLessThan(25);
  await dlg.locator(".upload-item").last().scrollIntoViewIfNeeded();
  await expect(dlg.locator(".upload-item").last().locator("img")).toBeVisible();
});
