import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 🛡 연결이 끊긴 채 열거나 실수로 눌러도 데이터가 망가지지 않는다 (v9.13) */
async function boot(page: Page, seed: Seed, hash = "", after = "") {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) => r.fulfill({ contentType: "application/javascript", body: stubScript({ birthDate: "2026-12-01", ...seed }) + after }));
  await page.goto("/app.html" + hash, { waitUntil: "load" });
}
const calls = (page: Page) => page.evaluate(() => (window as any).__E2E.calls as any[]);

test("1) 아기 정보를 못 받으면 임신 화면 대신 다시 시도 — 연결되면 원래 홈", async ({ page }) => {
  await boot(page, {}, "", "window.__E2E.dbError = 'Failed to fetch';");
  await expect(page.getByText("아기 정보를 불러오지 못했어요")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: /태어났어요/ })).toHaveCount(0);
  await expect(page.getByText(/임신 \d+주/)).toHaveCount(0);
  await page.evaluate(() => { (window as any).__E2E.dbError = null; });
  await page.locator(".home-failed").getByRole("button", { name: "다시 시도" }).click();
  await expect(page.getByText("빠른 입력")).toBeVisible();
});

test("2) 직전이 분유 60ml 여도 직수에는 양이 들어가지 않는다 · 분유면 그대로", async ({ page }) => {
  await boot(page, { records: 0, extraRecords: [{ id: "f1", type: "feeding", at: new Date().toISOString(), created_at: new Date().toISOString(), data: { kind: "formula", amount: 60 } }] } as any);
  const feeds = async () => (await calls(page)).filter((c) => c.op === "insert" && c.row?.type === "feeding").map((c) => c.row.data);
  await expect(page.getByText("빠른 입력")).toBeVisible({ timeout: 20_000 });
  for (const kind of ["직수", "분유"]) {
    await page.getByRole("button", { name: "수유", exact: true }).first().click();
    const d = page.getByRole("dialog");
    await d.getByRole("radio", { name: kind }).or(d.getByText(kind)).first().click();
    await d.getByRole("button", { name: "수유 기록 저장" }).click();
    await expect(d).toHaveCount(0);
  }
  const [a, b] = await feeds();
  expect(a).toMatchObject({ kind: "breast", amount: null });
  expect(b).toMatchObject({ kind: "formula", amount: 60 });
});

test("3) 쓰던 편지는 바깥을 눌러도 그대로 · × 는 물어본다 · 빈 편지는 바로 닫힌다", async ({ page }) => {
  await boot(page, { records: 0 }, "#/letters");
  await page.getByRole("button", { name: "+ 편지 쓰기" }).click({ timeout: 20_000 });
  const box = page.getByPlaceholder("오늘 너에게 하고 싶은 이야기를 적어보세요...");
  await page.mouse.click(5, 5);
  await expect(box).toHaveCount(0);                      // 아무것도 안 썼으면 그냥 닫힌다
  await page.getByRole("button", { name: "+ 편지 쓰기" }).click();
  await box.fill("길게 쓴 편지");
  await page.mouse.click(5, 5);
  await expect(box).toHaveValue("길게 쓴 편지");
  await page.getByRole("dialog").getByRole("button", { name: "닫기" }).first().click();
  await expect(page.getByText("쓰던 편지가 있어요")).toBeVisible();
  await page.getByRole("button", { name: "취소" }).click();
  await expect(box).toHaveValue("길게 쓴 편지");
  await page.getByRole("dialog").getByRole("button", { name: "닫기" }).first().click();
  await page.getByRole("dialog").last().getByRole("button", { name: "닫기" }).last().click();
  await expect(box).toHaveCount(0);
});

test("4) 편지를 지울 때 그 편지 폴더가 아닌 파일은 지우지 않는다", async ({ page }) => {
  await boot(page, { records: 0, extraRecords: [{ id: "L1", type: "letter", at: "2026-12-20T00:00:00Z", created_at: "2026-12-20T00:00:00Z", data: { title: "수상한 편지", body: "x", vis: "public", imagePath: "fam-1/2026/12/a_o.jpg" } }] } as any, "#/letters");
  await page.getByText("수상한 편지").click({ timeout: 20_000 });
  await page.getByRole("button", { name: "🗑️ 삭제" }).click();
  await page.getByRole("dialog").last().getByRole("button").last().click();
  await expect.poll(async () => (await calls(page)).filter((c) => c.op === "delete" && c.t === "records").length).toBe(1);
  await page.waitForTimeout(300);
  expect((await calls(page)).filter((c) => c.op === "removeFiles")).toEqual([]);
});
