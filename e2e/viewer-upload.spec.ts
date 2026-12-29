import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";
import { readFileSync } from "node:fs";

/* 관람자(가족·관람전용)도 사진을 올린다 → 관리자가 승인해야 가족에게 보인다 (006 9장).
   진짜 차단은 DB 트리거·RLS 가 한다 (tools/sql-verify.sh). 여기선 화면 흐름만 본다.
   실제 아기 사진 대신 앱 아이콘을 쓴다. */
const ICON = readFileSync("icon-192.png");
const OTHER = "22222222-2222-2222-2222-222222222222";
const calls = (page: Page) => page.evaluate(() => (window as any).__E2E.calls as Array<any>);

async function boot(page: Page, seed: Seed) {
  await serveVendorLocally(page);
  await page.route("**/exifr@*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "window.exifr={parse:async()=>null,gps:async()=>null};" }));
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ photos: 3, privatePhotos: 0, albumReady: true, ...seed }) }));
  await page.goto("/app.html#/gallery", { waitUntil: "load" });
  await expect(page.locator("nav")).toBeVisible({ timeout: 20_000 });
}

test("1) 관람자는 + 로 올리고, 공개 범위 대신 '승인 뒤 공개' 안내를 본다 → 승인 대기로 저장", async ({ page }) => {
  test.slow();
  await boot(page, { role: "family" });
  await page.getByRole("button", { name: "사진 업로드" }).click();
  const dlg = page.getByRole("dialog", { name: "📷 사진 업로드" });
  await expect(dlg.locator(".viewer-upload-note")).toContainText("관리자가 승인한 뒤");
  await expect(dlg.getByText("공개 범위")).toHaveCount(0);
  await dlg.locator("input[multiple]").setInputFiles([{ name: "a.png", mimeType: "image/png", buffer: ICON }]);
  await dlg.getByRole("button", { name: "업로드", exact: true }).click();
  await expect(dlg).not.toBeVisible({ timeout: 30_000 });
  const ins = (await calls(page)).filter((c) => c.op === "insert" && c.t === "media");
  expect(ins).toHaveLength(1);
  expect(ins[0].row.vis).toBe("pending");
  expect(ins[0].row.album_id ?? null).toBeNull();
});

test("2) DB 가 예전 006(버전 6)이면 관람자에게 올리기 버튼이 없다", async ({ page }) => {
  await boot(page, { role: "family", albumVersion: 6 });
  await expect(page.getByRole("button", { name: /님의 사진 열기/ }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "사진 업로드" })).toHaveCount(0);
});

test("3) 관리자는 '승인을 기다려요' 를 눌러 모아 보고, 사진에서 승인한다", async ({ page }) => {
  await boot(page, { role: "admin", mediaPatch: { m1: { vis: "pending", uploaded_by: OTHER, uploader_name: "이모" } } });
  const banner = page.locator(".pending-banner");
  await expect(banner).toContainText("1장이 승인을 기다려요");
  await banner.click();
  await expect(page.getByRole("button", { name: /님의 사진 열기/ })).toHaveCount(1);
  await page.getByRole("button", { name: /님의 사진 열기/ }).first().click({ force: true });
  const review = page.getByRole("region", { name: "사진 승인" });
  await expect(review).toContainText("이모");
  await review.getByRole("button", { name: "✓ 승인" }).click();
  await expect.poll(async () => (await calls(page)).some((c) => c.op === "update" && c.t === "media" && c.patch && c.patch.vis === "public")).toBe(true);
});

test("4) 관람자는 남의 승인 대기 사진을 못 보고, 자기 것은 ⏳ 와 '올리기 취소' 를 본다", async ({ page }) => {
  await boot(page, { role: "family", mediaPatch: { m1: { vis: "pending", uploaded_by: OTHER }, m2: { vis: "pending" } } });
  await expect(page.getByRole("button", { name: /님의 사진 열기/ })).toHaveCount(2);   // m0 + 내 m2
  await expect(page.locator('[title="승인 대기"]')).toHaveCount(1);
  await page.locator('[title="승인 대기"]').locator("..").click({ force: true });
  const dlg = page.getByRole("dialog", { name: "사진 상세" });
  await expect(dlg.locator(".pending-mine")).toContainText("승인을 기다리고");
  await dlg.getByRole("button", { name: "올리기 취소" }).click();
  await page.getByRole("dialog", { name: "확인" }).getByRole("button", { name: /삭제|확인|네/ }).click();
  await expect.poll(async () => (await calls(page)).some((c) => c.op === "delete" && c.t === "media")).toBe(true);
});

test("5) 관리자는 사진 상세에서 바로 가리고, 가린 사진은 '가리기 풀기' 로 되돌린다", async ({ page }) => {
  await boot(page, { role: "admin", mediaPatch: { m1: { vis: "parents" } } });
  await page.getByRole("button", { name: /님의 사진 열기/ }).first().click({ force: true });
  const dlg = page.getByRole("dialog", { name: "사진 상세" });
  await dlg.getByRole("button", { name: "더보기" }).click();
  await dlg.getByRole("button", { name: /이 사진 가리기/ }).click();
  await expect.poll(async () => (await calls(page)).some((c) => c.op === "update" && c.t === "media" && c.patch && c.patch.vis === "parents")).toBe(true);
  await expect(dlg).toHaveCount(0);        // 가리기 앨범으로 옮겨져서 창이 닫힌다
  await page.getByRole("button", { name: "앨범 보기" }).click();
  await page.locator(".hidden-album").click();
  await page.getByRole("button", { name: /님의 사진 열기/ }).first().click({ force: true });
  await dlg.getByRole("button", { name: "더보기" }).click();
  await dlg.getByRole("button", { name: /가리기 풀기/ }).click();
  await expect.poll(async () => (await calls(page)).some((c) => c.op === "update" && c.t === "media" && c.patch && c.patch.vis === "public")).toBe(true);
});

test("6) 부모(관리자 아님)에겐 가리기·승인 버튼이 없다", async ({ page }) => {
  await boot(page, { role: "parent" });
  await page.getByRole("button", { name: /님의 사진 열기/ }).first().click({ force: true });
  const dlg = page.getByRole("dialog", { name: "사진 상세" });
  await expect(dlg).toBeVisible();
  await dlg.getByRole("button", { name: "더보기" }).click();
  // 바로 가리기는 관리자만. 부모는 '가리기 요청'(006 15장)만 한다
  await expect(dlg.getByRole("button", { name: /^(🙈 가리기|👀 가리기 풀기)$|이 사진 가리기 \(/ })).toHaveCount(0);
  await expect(dlg.getByRole("button", { name: "🚩 이 사진 가리기 요청" })).toBeVisible();
  await expect(page.locator(".pending-banner")).toHaveCount(0);
});

/* 영상은 집 서버가 틀어 준다 (live-photo.spec). 집 서버가 없으면 첫 장면만 — Storage 정책도 원본을 막는다 */
test("7) 집 서버가 없으면 관람자는 첫 장면과 안내만 본다 (원본 주소를 요청하지 않는다)", async ({ page }) => {
  await boot(page, { role: "family", mediaPatch: { m0: { type: "video", duration_sec: 12 } } });
  await page.getByRole("button", { name: /님의 영상 열기/ }).first().click();
  const dlg = page.getByRole("dialog", { name: "사진 상세" });
  await expect(dlg.locator(".viewer-video-note")).toContainText("지금은 첫 장면만 볼 수 있어요");
  await expect(dlg.locator("video")).toHaveCount(0);
});

test("8) 부모에게는 그 안내가 없다", async ({ page }) => {
  await boot(page, { role: "parent", mediaPatch: { m0: { type: "video", duration_sec: 12 } } });
  await page.getByRole("button", { name: /님의 영상 열기/ }).first().click();
  const dlg = page.getByRole("dialog", { name: "사진 상세" });
  await expect(dlg).toBeVisible();
  await expect(dlg.locator(".viewer-video-note")).toHaveCount(0);
});
