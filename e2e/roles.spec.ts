import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 총관리자(가족 만든 사람)만 관리자·부모 지정 — 엄마 같은 다른 관리자는 관람전용·가족으로만.
   막는 건 DB 트리거(sql-verify 가 확인), 여기선 화면이 맞는 버튼만 보이는지와 보내는 값을 본다. */

const PEOPLE = [
  { id: "p-wait", email: "wait@t.com", display_name: "새친척", role: "gallery_only", approved: false, disabled: false, family_id: "fam-1", login_days: [], letter_count: 0 },
  { id: "p-dad", email: "dad@t.com", display_name: "아빠", role: "parent", approved: true, disabled: false, family_id: "fam-1", login_days: [], letter_count: 0 },
  { id: "p-aunt", email: "aunt@t.com", display_name: "이모", role: "family", approved: true, disabled: false, family_id: "fam-1", login_days: [], letter_count: 0 },
];

async function open(page: Page, seed: Seed) {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ role: "admin", albumReady: true, extraProfiles: PEOPLE, ...seed }) }));
  await page.goto("/app.html#/more/family", { waitUntil: "load" });
  await expect(page.getByText("새친척")).toBeVisible({ timeout: 15_000 });
}
const profilePatches = (page: Page) => page.evaluate(() =>
  (window as any).__E2E.calls.filter((c: any) => c.op === "update" && c.t === "profiles").map((c: any) => c.patch));
const row = (page: Page, name: string) => page.locator("li").filter({ hasText: name });

test("1) 총관리자 아닌 관리자(엄마): 관람전용·가족 승인만, 부모 계정은 못 건드린다", async ({ page }) => {
  await open(page, { owner: false });
  await expect(page.getByText(/관람전용.*가족으로만 승인할 수 있어요/)).toBeVisible();
  const wait = row(page, "새친척");
  await expect(wait.getByRole("button", { name: "✓ 관람전용 승인" })).toBeVisible();
  await expect(wait.getByRole("button", { name: "✓ 가족 승인" })).toBeVisible();
  await expect(wait.getByRole("button", { name: "✓ 구성원 승인" })).toHaveCount(0);
  await wait.getByRole("button", { name: "✓ 가족 승인" }).click();
  await expect.poll(async () => (await profilePatches(page)).length).toBe(1);
  expect((await profilePatches(page))[0]).toMatchObject({ approved: true, role: "family" });

  // 부모(아빠) 계정: 등급·차단·삭제 버튼이 없다
  const dad = row(page, "아빠");
  await expect(dad.getByText(/총관리자만 바꿀 수 있어요/)).toBeVisible();
  await expect(dad.getByRole("button", { name: "차단" })).toHaveCount(0);
  await expect(dad.getByRole("button", { name: /삭제/ })).toHaveCount(0);

  // 이모(가족): 관람전용·가족 둘만 고를 수 있고, '가족' 이 눌려 있다
  const aunt = row(page, "이모");
  await expect(aunt.getByRole("button", { name: "가족" })).toHaveAttribute("aria-pressed", "true");
  await expect(aunt.getByRole("button", { name: "관리자" })).toHaveCount(0);
  await expect(aunt.getByRole("button", { name: "구성원" })).toHaveCount(0);
  await aunt.getByRole("button", { name: "관람전용" }).click();
  await expect.poll(async () => (await profilePatches(page)).length).toBe(2);
  expect((await profilePatches(page))[1]).toEqual({ role: "gallery_only" });
});

test("2) 총관리자(아빠): 구성원 승인·관리자 지정까지 그대로", async ({ page }) => {
  await open(page, { owner: true });
  await expect(page.getByText(/가족으로만 승인할 수 있어요/)).toHaveCount(0);
  const wait = row(page, "새친척");
  await expect(wait.getByRole("button", { name: "✓ 구성원 승인" })).toBeVisible();
  const aunt = row(page, "이모");
  for (const r of ["관람전용", "가족", "구성원", "관리자"]) await expect(aunt.getByRole("button", { name: r, exact: true })).toBeVisible();
});

test("3) 006 적용 전(함수 없음): 예전처럼 모두 총관리자", async ({ page }) => {
  await open(page, { albumReady: false, owner: false });
  await expect(row(page, "새친척").getByRole("button", { name: "✓ 구성원 승인" })).toBeVisible();
});
