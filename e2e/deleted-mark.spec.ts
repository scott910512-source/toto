import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 집 컴퓨터(HA 카드)가 지운 기록은 행을 없애지 않고 data.deleted_at 만 붙인다.
   앱은 그걸 알아야 한다:
     · 통계·홈·"마지막 수유 경과" 에서는 빠지고
     · 기록 목록에서는 흐리게 "삭제됨" 으로 남고 "복구" 만 있다. */

type Call = { op: string; t?: string; id?: string; patch?: Record<string, any> };
const calls = (page: Page) => page.evaluate(() => (window as any).__E2E.calls as Call[]);

async function openFeeding(page: Page, seed: Seed) {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ birthDate: "2026-12-01", ...seed }) }));
  await page.goto("/app.html#/records/feeding", { waitUntil: "load" });
  await expect(page.getByText("수유 기록 저장")).toBeVisible({ timeout: 20_000 });
}

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const rec = (id: string, h: number, amount: number, extra: Record<string, unknown> = {}) =>
  ({ id, type: "feeding", at: hoursAgo(h), created_at: hoursAgo(h), data: { kind: "formula", amount, ...extra } });

test.describe("지운 기록 표시", () => {
  test("1) 지운 행은 '삭제됨' + 복구만, 정상 행은 그대로", async ({ page }) => {
    await openFeeding(page, { role: "admin", extraRecords: [rec("live", 1, 30), rec("gone", 2, 80, { deleted_at: hoursAgo(1.5) })] });
    const gone = page.locator('li[data-deleted="1"]');
    await expect(gone).toHaveCount(1);
    await expect(gone).toContainText("삭제됨");
    await expect(gone.getByRole("button", { name: "기록 복구" })).toBeVisible();
    await expect(gone.getByRole("button", { name: "기록 삭제" })).toHaveCount(0);   // 완전 삭제 버튼 없음
    await expect(gone.getByRole("button", { name: "기록 수정" })).toHaveCount(0);
    await expect(gone.locator("p").first()).toHaveCSS("text-decoration-line", "line-through");
    // 정상 행은 수정·삭제가 그대로 있다
    const live = page.locator("ul > li").filter({ hasNotText: "삭제됨" });
    await expect(live).toHaveCount(1);
    await expect(live.getByRole("button", { name: "기록 수정" })).toBeVisible();
    await expect(live.getByRole("button", { name: "기록 삭제" })).toBeVisible();
  });

  test("2) '마지막 수유 경과' 는 지운 기록을 무시한다 (가장 최근 기록이 지워졌을 때)", async ({ page }) => {
    // 가장 최근(30분 전) 80ml 가 지워졌다 → 마지막은 3시간 전 30ml 여야 한다
    await openFeeding(page, { role: "admin", extraRecords: [rec("old", 3, 30), rec("gone", 0.5, 80, { deleted_at: hoursAgo(0.2) })] });
    const card = page.locator("text=마지막 수유 경과").locator("xpath=ancestor::*[contains(@class,'text-center')][1]");
    await expect(card).toContainText("30");
    await expect(card).not.toContainText("80");
    await expect(card).toContainText("3시간");
  });

  test("3) 복구 → deleted_at 을 비우는 update 한 번, 완전 삭제(delete)는 없다", async ({ page }) => {
    await openFeeding(page, { role: "admin", extraRecords: [rec("gone", 2, 80, { deleted_at: hoursAgo(1.5) })] });
    await page.getByRole("button", { name: "기록 복구" }).click();
    await expect.poll(async () => (await calls(page)).filter((c) => c.t === "records" && c.op === "update").length).toBe(1);
    const all = await calls(page);
    const up = all.find((c) => c.t === "records" && c.op === "update")!;
    expect(JSON.stringify(up)).toContain('"deleted_at":null');
    expect(all.some((c) => c.t === "records" && c.op === "delete")).toBe(false);
  });

  test("4) 지운 게 하나도 없으면 예전과 똑같다", async ({ page }) => {
    await openFeeding(page, { role: "admin", extraRecords: [rec("a", 1, 30), rec("b", 2, 40)] });
    await expect(page.locator('li[data-deleted="1"]')).toHaveCount(0);
    await expect(page.getByRole("button", { name: "기록 삭제" })).toHaveCount(2);
  });
});
