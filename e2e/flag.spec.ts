import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 🚩 가리기 요청 — 가족이 요청하면 바로 임시로 숨고, 관리자가 다시 보이기·가리기·삭제를 고른다.
   실제로 숨기는 건 DB(006 15장, tools/sql-verify.sh). 여기선 화면 흐름만 본다. */

async function boot(page: Page, seed: Seed) {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ albumReady: true, photos: 3, privatePhotos: 0, ...seed }) }));
  await page.goto("/app.html#/gallery", { waitUntil: "load" });
  await expect(page.getByRole("button", { name: /님의 (사진|영상) 열기/ }).first()).toBeVisible({ timeout: 20_000 });
}
const rpcs = (page: Page, fn: string) => page.evaluate((f) =>
  (window as unknown as { __E2E: { calls: Array<{ op: string; fn?: string; args?: Record<string, unknown> }> } }).__E2E.calls
    .filter((c) => (c.op === "rpc" || c.op === "invoke") && c.fn === f).map((c) => c.args), fn);

test("1) 가족은 사진을 열어 이유와 함께 가리기 요청 → 창이 닫히고 관리자 알림을 부른다", async ({ page }) => {
  await boot(page, { role: "family", push: "ok" });
  await page.getByRole("button", { name: /님의 사진 열기/ }).first().click();
  await page.getByRole("button", { name: "더보기" }).click();
  await page.getByRole("button", { name: "🚩 이 사진 가리기 요청" }).click();
  await page.getByLabel("가리기 요청 이유").fill("제가 눈 감고 나왔어요");
  await page.getByRole("region", { name: "가리기 요청" }).getByRole("button", { name: "🚩 가리기 요청" }).click();
  await expect(page.getByText("가리기를 요청했어요. 관리자가 확인할 때까지 숨겨져요.")).toBeVisible();
  const [args] = await rpcs(page, "media_flag");
  expect(args).toMatchObject({ p_note: "제가 눈 감고 나왔어요" });
  await expect.poll(() => rpcs(page, "toto-push")).toContainEqual(expect.objectContaining({ op: "send", kind: "flag", ref: args!.p_media }));
});

test("2) 관리자는 요청 버튼 대신 처리 상자를 본다 — 다시 보이기 · 가리기 · 삭제", async ({ page }) => {
  await boot(page, { role: "admin", mediaPatch: { m0: { vis: "pending", flag_at: new Date().toISOString(), flag_by: "x", flag_name: "할머니", flag_note: "눈 감았어요", flag_prev: "public" } } });
  await expect(page.getByLabel("가리기 요청").first()).toBeVisible();          // 목록의 🚩 표시
  await page.getByRole("button", { name: /님의 사진 열기/ }).first().click();
  const box = page.getByRole("region", { name: "가리기 요청 처리" });
  await expect(box).toContainText("할머니님이 가리기를 요청했어요");
  await expect(box).toContainText("“눈 감았어요”");
  await expect(page.getByRole("button", { name: "🚩 이 사진 가리기 요청" })).toHaveCount(0);
  await box.getByRole("button", { name: "🙈 가리기" }).click();
  await expect(page.getByText("가렸어요. 👪 부모만 볼 수 있어요.")).toBeVisible();
  expect(await rpcs(page, "media_flag_resolve")).toEqual([{ p_media: "m0", p_action: "hide" }]);
});

test("3) 관리자 '다시 보이기'", async ({ page }) => {
  await boot(page, { role: "admin", mediaPatch: { m0: { vis: "pending", flag_at: new Date().toISOString(), flag_name: "고모", flag_prev: "public" } } });
  await page.getByRole("button", { name: /님의 사진 열기/ }).first().click();
  await page.getByRole("region", { name: "가리기 요청 처리" }).getByRole("button", { name: "👀 다시 보이기" }).click();
  await expect(page.getByText("다시 가족에게 보이게 했어요.")).toBeVisible();
  expect(await rpcs(page, "media_flag_resolve")).toEqual([{ p_media: "m0", p_action: "restore" }]);
});

test("4) 가족에게는 요청 버튼이 보인다 (관리자 처리 상자는 없다)", async ({ page }) => {
  await boot(page, { role: "family" });
  await page.getByRole("button", { name: /님의 사진 열기/ }).first().click();
  await page.getByRole("button", { name: "더보기" }).click();
  await expect(page.getByRole("button", { name: "🚩 이 사진 가리기 요청" })).toBeVisible();
  await expect(page.getByRole("region", { name: "가리기 요청 처리" })).toHaveCount(0);
});
