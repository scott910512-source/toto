import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 비밀번호 재설정 — 메일의 링크로 돌아온 뒤 새 비밀번호를 정하는 길.

   왜: 재설정 메일을 눌러도 localhost 로 갔고(대시보드 Site URL), 앱으로
   돌아왔다 해도 새 비밀번호를 받는 화면이 없었다. 앱은 주소 조각을 화면
   이동에 쓰느라 supabase-js 의 자동 감지를 꺼 둔 상태라, 조각의 토큰을
   직접 읽어 로그인하고 "새 비밀번호" 창을 띄운다. */

type Call = { op: string; args?: Record<string, unknown> };

async function boot(page: Page, seed: Seed, hash: string) {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript(seed) }));
  await page.goto("/app.html" + hash, { waitUntil: "load" });
}
const calls = (page: Page) => page.evaluate(() => (window as any).__E2E.calls as Call[]);
const RECOVERY = "#access_token=tok123&refresh_token=ref456&expires_in=3600&token_type=bearer&type=recovery";

test("1) 재설정 링크로 들어오면 토큰으로 로그인하고 '새 비밀번호' 창이 뜬다 — 토큰은 주소창에서 지운다", async ({ page }) => {
  await boot(page, { loggedOut: true }, RECOVERY);
  const dlg = page.getByRole("dialog", { name: /새 비밀번호 설정/ });
  await expect(dlg).toBeVisible({ timeout: 20_000 });
  expect(await page.evaluate(() => location.hash)).not.toContain("access_token");
  const c = await calls(page);
  expect(c.find((x) => x.op === "setSession")?.args).toMatchObject({ access_token: "tok123", refresh_token: "ref456" });

  await dlg.getByLabel("새 비밀번호 (10자 이상)").fill("newpass123");
  await dlg.getByLabel("새 비밀번호 확인").fill("newpass123");
  await dlg.getByRole("button", { name: "비밀번호 저장" }).click();
  await expect.poll(async () => (await calls(page)).find((x) => x.op === "updateUser")?.args).toEqual({ password: "newpass123" });
  await expect(dlg).toHaveCount(0);
  await expect(page.getByText(/비밀번호를 바꿨어요/)).toBeVisible();
  // 로그인된 앱 화면에 와 있다
  await expect(page.locator("nav")).toBeVisible();
});

test("2) 짧거나 서로 다른 비밀번호는 보내지 않고 알려준다", async ({ page }) => {
  await boot(page, { loggedOut: true }, RECOVERY);
  const dlg = page.getByRole("dialog", { name: /새 비밀번호 설정/ });
  await expect(dlg).toBeVisible({ timeout: 20_000 });
  await dlg.getByLabel("새 비밀번호 (10자 이상)").fill("abc");
  await dlg.getByRole("button", { name: "비밀번호 저장" }).click();
  await expect(dlg.getByRole("alert")).toContainText("10자 이상");
  await dlg.getByLabel("새 비밀번호 (10자 이상)").fill("abcdefghij");
  await dlg.getByLabel("새 비밀번호 확인").fill("abcdeg");
  await dlg.getByRole("button", { name: "비밀번호 저장" }).click();
  await expect(dlg.getByRole("alert")).toContainText("서로 달라요");
  expect((await calls(page)).some((x) => x.op === "updateUser")).toBe(false);
});

test("3) 서버가 거절하면(예전과 같은 비밀번호) 한국어로 보여주고 창은 남는다", async ({ page }) => {
  await boot(page, { loggedOut: true }, RECOVERY);
  const dlg = page.getByRole("dialog", { name: /새 비밀번호 설정/ });
  await expect(dlg).toBeVisible({ timeout: 20_000 });
  await dlg.getByLabel("새 비밀번호 (10자 이상)").fill("samesame12");
  await dlg.getByLabel("새 비밀번호 확인").fill("samesame12");
  await dlg.getByRole("button", { name: "비밀번호 저장" }).click();
  await expect(dlg.getByRole("alert")).toContainText("예전 비밀번호와 같아요");
  await expect(dlg).toBeVisible();
});

test("4) 만료된 링크(#error=…)면 로그인 화면에 안내만 뜬다", async ({ page }) => {
  await boot(page, { loggedOut: true }, "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired");
  await expect(page.getByText(/재설정 링크가 만료됐거나/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("비밀번호를 잊으셨나요?")).toBeVisible();
});

test("5) 더보기 → 내 계정에서도 비밀번호를 바꿀 수 있다", async ({ page }) => {
  await boot(page, {}, "#/more/settings");
  await page.getByRole("button", { name: /비밀번호 변경/ }).click();
  const dlg = page.getByRole("dialog", { name: /비밀번호 변경/ });
  await dlg.getByLabel("새 비밀번호 (10자 이상)").fill("another123");
  await dlg.getByLabel("새 비밀번호 확인").fill("another123");
  await dlg.getByRole("button", { name: "비밀번호 저장" }).click();
  await expect.poll(async () => (await calls(page)).find((x) => x.op === "updateUser")?.args).toEqual({ password: "another123" });
  await expect(dlg).toHaveCount(0);
});

test("6) 평소 주소 조각(#/records)은 재설정으로 오해하지 않는다", async ({ page }) => {
  await boot(page, {}, "#/records/feeding");
  await expect(page.locator("nav")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await calls(page)).some((x) => x.op === "setSession")).toBe(false);
  expect(await page.evaluate(() => location.hash)).toBe("#/records/feeding");
});
