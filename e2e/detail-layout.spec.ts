import { test, expect } from "@playwright/test";
import { stubScript } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 사진 상세 아래쪽 단순화 (v9.2) — 기본은 촬영일·생후 일수 + 아이콘 한 줄, 나머지는 ⓘ ⋯ 패널 */
test("기본 화면은 간단하고, ⓘ·⋯ 를 누르면 펼치고, 다음 사진으로 넘기면 닫힌다", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ role: "admin", albumReady: true, photos: 3, privatePhotos: 0, mediaPatch: { m0: { caption: "첫 하품" } } }) }));
  await page.goto("/app.html#/gallery", { waitUntil: "load" });
  await page.locator('button[aria-label$="사진 열기"]').first().click();
  const d = page.getByRole("dialog", { name: "사진 상세" });
  for (const name of ["좋아요", "즐겨찾기", "⬇️ 다운로드", "사진 정보", "더보기"]) await expect(d.getByRole("button", { name, exact: true })).toBeVisible();
  // 기본에는 메모·관리 버튼·댓글 입력이 안 보인다
  await expect(d.locator(".photo-memo")).toHaveCount(0);
  await expect(d.getByRole("button", { name: "✏️ 수정" })).toHaveCount(0);
  await expect(d.getByRole("button", { name: "🗑️ 삭제" })).toHaveCount(0);
  await expect(d.getByLabel("댓글 내용")).toHaveCount(0);
  // 좁은 화면에서도 가로로 넘치지 않는다
  expect(await page.evaluate(() => { const a = document.querySelector(".detail-actions")!; return a.scrollWidth <= a.clientWidth + 1; })).toBe(true);
  await d.getByRole("button", { name: "사진 정보" }).click();
  await expect(d.locator(".photo-memo")).toHaveText("첫 하품");
  await d.getByRole("button", { name: "더보기" }).click();          // 하나만 열린다
  await expect(d.locator(".photo-memo")).toHaveCount(0);
  await expect(d.getByRole("button", { name: "🗑️ 삭제" })).toBeVisible();
  await d.locator(".detail-cmt-toggle").click();
  await expect(d.getByLabel("댓글 내용")).toBeVisible();
  await d.getByRole("button", { name: "다음 사진" }).click();
  await expect(d.getByRole("button", { name: "🗑️ 삭제" })).toHaveCount(0);
  await expect(d.getByLabel("댓글 내용")).toHaveCount(0);
  // 좋아요는 아이콘 한 번
  await d.getByRole("button", { name: "좋아요", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__E2E.calls.some((c: any) => c.op === "rpc" && c.fn === "toggle_like"))).toBe(true);
});
