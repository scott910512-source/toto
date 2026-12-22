import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 🎂 기념일 카드 — 그날부터 3일 동안, 날 수는 백일 셈법(태어난 날 = 1일) */

// 날짜를 한국 기준으로 만드니 브라우저도 한국 시간으로 (UTC 면 한국 새벽·오전에 하루 어긋난다)
test.use({ timezoneId: "Asia/Seoul" });
const ymdKst = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000 + 9 * 3600000).toISOString().slice(0, 10);

async function boot(page: Page, seed: Seed, hash = "#/") {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ albumReady: true, photos: 3, privatePhotos: 0, ...seed }) }));
  await page.goto("/app.html" + hash, { waitUntil: "load" });
  await expect(page.locator("nav")).toBeVisible({ timeout: 20_000 });
}

test("1) 50일째에 홈에 축하 카드 → 그동안 사진 슬라이드쇼", async ({ page }) => {
  const birth = ymdKst(49);   // 오늘이 50일째
  await boot(page, { birthDate: birth, extraRecords: [
    { id: "g1", family_id: "fam-1", type: "growth", at: birth + "T10:00:00+09:00", created_at: birth + "T10:00:00+09:00", created_by: "x", creator_name: "아빠", data: { weight: 3.2 } },
    { id: "g2", family_id: "fam-1", type: "growth", at: new Date().toISOString(), created_at: new Date().toISOString(), created_by: "x", creator_name: "아빠", data: { weight: 4.05 } },
  ] });
  const card = page.locator(".milestone-card");
  await expect(card).toContainText("또또 50일 축하해요!");
  await expect(card).toContainText("50일째");
  await expect(card).toContainText("3.2kg → 4.05kg (+0.85kg)");
  await card.getByRole("button", { name: "📸 그동안 사진 슬라이드쇼" }).click();
  await expect(page).toHaveURL(/#\/gallery/);
  await expect(page.locator(".ss-root").first()).toBeVisible({ timeout: 10_000 });
  const f = await page.evaluate(() => JSON.parse(localStorage.getItem("toto-ss-filter") || "null"));
  expect(f).toMatchObject({ range: "custom", from: birth, to: ymdKst(0) });
});

test("2) 평소엔 카드 없이 다음 기념일 D-day", async ({ page }) => {
  await boot(page, { birthDate: ymdKst(13) });   // 14일째 → 한 달까지
  await expect(page.locator(".milestone-card")).toHaveCount(0);
  await expect(page.getByText(/🎂 한 달까지 D-\d+/)).toBeVisible();
});

test("3) 관람자도 갤러리 위에서 축하 카드를 본다", async ({ page }) => {
  await boot(page, { role: "family", birthDate: ymdKst(99) }, "#/gallery");   // 100일째
  await expect(page.locator(".milestone-card")).toContainText("또또 100일 축하해요!");
});
