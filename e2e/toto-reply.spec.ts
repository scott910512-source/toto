import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 🍼 또또 자동 답장 — 새 편지를 쓰면 toto-reply 함수를 부르고,
   관리자는 또또가 다시 답장하게 하거나 직접 쓸 수 있고, 자동 답장을 끌 수 있다.
   (Gemini 는 부르지 않는다: 가짜 클라이언트의 functions.invoke 가 답한다) */

async function boot(page: Page, seed: Seed = {}) {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ records: 3, ...seed }) }));
  await page.goto("/app.html", { waitUntil: "load" });
  await expect(page.locator("nav")).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => { location.hash = "#/letters"; });
  await expect(page.getByText("사랑하는 또또에게")).toBeVisible();
}
const invokes = (page: Page) => page.evaluate(() =>
  (window as any).__E2E.calls.filter((c: any) => c.op === "invoke" && c.fn === "toto-reply").map((c: any) => ({ fn: c.fn, ...c.args })));
const dialog = (page: Page) => page.getByRole("dialog");

async function writeLetter(page: Page, body: string) {
  await page.getByRole("button", { name: "+ 편지 쓰기" }).click();
  await dialog(page).getByPlaceholder("오늘 너에게 하고 싶은 이야기를 적어보세요...").fill(body);
  await dialog(page).getByRole("button", { name: /남기기|저장|보내기/ }).last().click();
}

test("1) 새 편지를 쓰면 또또 답장 함수를 부르고, 답장이 오면 알린다", async ({ page }) => {
  await boot(page, { totoReply: "ok" });
  await writeLetter(page, "또또야 사랑해");
  await expect.poll(() => invokes(page)).toHaveLength(1);
  const [c] = await invokes(page);
  expect(c.fn).toBe("toto-reply");
  expect(c.force).toBe(false);
  expect(c.letterId).toMatch(/^n/);       // 방금 저장된 편지의 id
  await expect(page.getByText("🍼 또또가 답장했어요!")).toBeVisible();
  await expect(page.getByText("(오늘 3번 남음)")).toBeVisible();
});

test("2) 함수가 아직 설치 안 됐어도 편지는 저장되고 오류 창이 뜨지 않는다", async ({ page }) => {
  await boot(page);
  await writeLetter(page, "설치 전 편지");
  await expect(page.getByText("편지를 남겼어요 💛")).toBeVisible();
  await expect.poll(() => invokes(page)).toHaveLength(1);
  await expect(page.getByText(/설치되지 않았어요/)).toHaveCount(0);
});

test("3) 관리자는 또또가 다시 답장하게 하거나 직접 쓴다", async ({ page }) => {
  await boot(page, { totoReply: "ok" });
  await page.getByText("사랑하는 또또에게").click();
  await dialog(page).getByRole("button", { name: "🍼 또또가 답장" }).click();
  await expect(dialog(page).getByText("🍼 또또의 답장")).toBeVisible();
  await expect(dialog(page).getByText("(방긋) 아빠 또 왔다 🍼").first()).toBeVisible();
  expect((await invokes(page))[0]).toMatchObject({ letterId: "r0", force: true });

  // 직접 고쳐 쓰면 💜 내 이름의 답장이 되고 자동 표시가 지워진다
  await dialog(page).getByLabel("답장 내용").fill("아빠가 직접 쓴 답장");
  await dialog(page).getByRole("button", { name: "✍️ 직접 답장 수정" }).click();
  await expect(dialog(page).getByText(/💜 .+의 답장/)).toBeVisible();
  const row = await page.evaluate(() => (window as any).__E2E.calls.filter((c: any) => c.op === "update" || c.op === "upsert").pop());
  expect(JSON.stringify(row)).toContain('"replyAuto":false');
});

test("4) 관리자는 자동 답장을 끌 수 있고, 끄면 새 편지에 또또가 답장하지 않는다", async ({ page }) => {
  await boot(page, { totoReply: "ok" });
  const t = page.getByRole("button", { name: /또또 자동 답장 켜짐/ });
  await expect(t).toHaveAttribute("aria-pressed", "true");
  await t.click();
  await expect(page.getByRole("button", { name: /또또 자동 답장 꺼짐/ })).toBeVisible();
  await writeLetter(page, "끈 뒤 편지");
  await expect(page.getByText("편지를 남겼어요 💛")).toBeVisible();
  // DB 에 꺼짐이 저장됐고, 함수는 그 값을 보고 답장하지 않는다
  expect(await page.evaluate(() => (window as any).__E2E.db.families[0].baby.autoReply)).toBe(false);
  await page.waitForTimeout(300);
  await expect(page.getByText("🍼 또또가 답장했어요!")).toHaveCount(0);
  const replied = await page.evaluate(() => (window as any).__E2E.db.records.filter((r: any) => r.type === "letter" && r.data && r.data.reply).length);
  expect(replied).toBe(0);
});

test("5) 가족(관리자 아님)은 자동 답장 스위치와 답장 쓰기를 못 본다", async ({ page }) => {
  await boot(page, { role: "parent", totoReply: "ok" });
  await expect(page.getByRole("button", { name: /또또 자동 답장/ })).toHaveCount(0);
  await page.getByText("사랑하는 또또에게").click();
  await expect(dialog(page).getByRole("button", { name: /또또가/ })).toHaveCount(0);
});

test("6) 하루 5번을 다 쓰면 '다시 답장' 에 이유를 알려 준다", async ({ page }) => {
  await boot(page, { totoReply: "limit" });
  await page.getByText("사랑하는 또또에게").click();
  await dialog(page).getByRole("button", { name: "🍼 또또가 답장" }).click();
  await expect(page.getByText("오늘 또또 답장은 5번까지예요. 내일 다시 해 주세요.")).toBeVisible();
});
