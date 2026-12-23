import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { stubScript } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 💌 편지 사진은 Storage 로 (v9.10) — 옛 편지는 옮기고, 새 편지는 처음부터 경로만 남긴다 */
const JPG = "data:image/jpeg;base64," + Buffer.from("old-letter-photo").toString("base64");
const letter = (data: object) => ({ id: "11111111-2222-4333-8444-555555555555", type: "letter", at: "2026-12-20T00:00:00Z", created_at: "2026-12-20T00:00:00Z", data: { title: "사진 편지", body: "안녕", vis: "private", ...data } });
async function boot(page: Page, data: object | null, seed: object = {}, before?: string) {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ records: 0, extraRecords: data ? [letter(data)] : [], ...seed } as any) + (before || "") }));
  await page.goto("/app.html#/letters", { waitUntil: "load" });
  await expect(page.getByRole("heading", { name: "💌 편지" })).toBeVisible({ timeout: 20_000 });
}
const rows = (page: Page) => page.evaluate(() => (window as any).__E2E.db.records.filter((r: any) => r.type === "letter").map((r: any) => ({ id: r.id, ...r.data })));
const ops = (page: Page, op: string) => page.evaluate((o) => (window as any).__E2E.calls.filter((c: any) => c.op === o), op);
const PATH = "fam-1/letters/11111111-2222-4333-8444-555555555555/m_p.jpg";

test("1) 편지함을 열면 옛 편지 속 사진을 올리고, 확인한 뒤 글에서 뺀다", async ({ page }) => {
  await boot(page, { image: JPG });
  await expect.poll(async () => (await rows(page))[0]).toMatchObject({ image: null, imagePath: PATH, title: "사진 편지", body: "안녕", vis: "private" });
  expect(await ops(page, "upload")).toMatchObject([{ path: PATH, size: 16, type: "image/jpeg" }]);
});

test("2) 올린 파일이 다르거나 올리지 못하면 원래 사진을 그대로 둔다", async ({ page }) => {
  await boot(page, { image: JPG }, {}, "window.__E2E.badUpload = true;");
  await expect.poll(async () => (await ops(page, "upload")).length).toBe(1);
  await page.waitForTimeout(500);
  expect((await rows(page))[0]).toMatchObject({ image: JPG });
  await expect(page.locator(".letter-img")).toHaveAttribute("src", JPG);
});

test("3) 남의 편지는 초대 가족이 옮기지 않는다", async ({ page }) => {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ role: "gallery_only", records: 0, extraRecords: [{ ...letter({ image: JPG, vis: "public" }), created_by: "someone-else" }] } as any) }));
  await page.goto("/app.html", { waitUntil: "load" });
  await page.getByRole("button", { name: "편지" }).click();
  await expect(page.locator(".letter-img")).toHaveAttribute("src", JPG);
  await page.waitForTimeout(500);
  expect(await ops(page, "upload")).toEqual([]);
});

test("4) 새 편지: 사진은 따로 올리고 경로만 저장한다", async ({ page }) => {
  await boot(page, null);
  await page.getByRole("button", { name: "+ 편지 쓰기" }).click();
  const d = page.getByRole("dialog");
  await d.getByPlaceholder("오늘 너에게 하고 싶은 이야기를 적어보세요...").fill("사진 있는 편지");
  const png = { name: "a.png", mimeType: "image/png", buffer: readFileSync("icon-192.png") };
  await d.locator('input[type="file"]').first().setInputFiles(png);
  await expect(d.getByAltText("첨부 미리보기")).toBeVisible();
  await d.getByRole("button", { name: "편지 남기기" }).click();
  await expect(page.getByText("편지를 남겼어요 💛")).toBeVisible();
  const [a] = await rows(page);
  expect(a.image).toBeNull();
  expect(a.imagePath).toMatch(new RegExp(`^fam-1/letters/${a.id}/[0-9a-f]{8}_p\\.jpg$`));
});

test("4-b) 고치며 사진을 바꾸면 옛 파일을 지운다", async ({ page }) => {
  const png = { name: "a.png", mimeType: "image/png", buffer: readFileSync("icon-192.png") };
  await boot(page, { image: null, imagePath: PATH });
  await page.getByText("사진 편지").click();
  await page.getByRole("button", { name: "✏️ 수정" }).click();
  const e = page.getByRole("dialog");
  await e.getByRole("button", { name: "이미지 제거" }).click();
  await e.locator('input[type="file"]').first().setInputFiles(png);
  await e.getByRole("button", { name: "수정 저장" }).click();
  await expect.poll(async () => (await ops(page, "removeFiles")).map((c: any) => c.paths)).toEqual([[PATH]]);
  const now = (await rows(page))[0];
  expect(now.imagePath).not.toBe(PATH);
});

test("4-c) 편지를 지우면 사진 파일도 지운다", async ({ page }) => {
  await boot(page, { image: null, imagePath: PATH });
  await page.getByText("사진 편지").click();
  await page.getByRole("button", { name: "🗑️ 삭제" }).click();
  await page.getByRole("dialog").last().getByRole("button").last().click();
  await expect.poll(async () => (await ops(page, "removeFiles")).map((c: any) => c.paths)).toEqual([[PATH]]);
  expect(await rows(page)).toEqual([]);
});

test("5) 글만 고치면 사진은 그대로 · 올리기가 실패해도 편지는 저장된다", async ({ page }) => {
  await boot(page, { image: null, imagePath: PATH }, {}, "window.__E2E.failUpload = [1];");
  await page.getByText("사진 편지").click();
  await page.getByRole("button", { name: "✏️ 수정" }).click();
  const e = page.getByRole("dialog");
  await e.getByPlaceholder("오늘 너에게 하고 싶은 이야기를 적어보세요...").fill("고친 글");
  await e.getByRole("button", { name: "수정 저장" }).click();
  await expect.poll(async () => (await rows(page))[0]).toMatchObject({ body: "고친 글", image: null, imagePath: PATH });
  expect(await ops(page, "removeFiles")).toEqual([]);

  await page.getByRole("button", { name: "+ 편지 쓰기" }).click();
  const d = page.getByRole("dialog");
  await d.getByPlaceholder("오늘 너에게 하고 싶은 이야기를 적어보세요...").fill("실패 편지");
  await d.locator('input[type="file"]').first().setInputFiles({ name: "a.png", mimeType: "image/png", buffer: readFileSync("icon-192.png") });
  await d.getByRole("button", { name: "편지 남기기" }).click();
  await expect(page.getByText("편지를 남겼어요 💛")).toBeVisible();
});
