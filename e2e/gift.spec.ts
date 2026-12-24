import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 🎁 지정한 사람만 (v9.22). 누가 볼 수 있는지는 DB 가 막는다 (tools/sql-verify.sh).
   여기선 화면: 리본 장식 · 받을 사람 고르기 · 실수로 넓어지지 않기 */
const PEOPLE = [{ id: "aunt", name: "이모" }, { id: "gran", name: "할머니" }];
async function open(page: Page, seed: Seed) {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: stubScript({ albumReady: true, photos: 3, privatePhotos: 0, giftPeople: PEOPLE, ...seed }) }));
  await page.goto("/app.html#/gallery", { waitUntil: "load" });
  await expect(page.locator(".photo-card").first()).toBeVisible({ timeout: 20_000 });
}
const ME = "11111111-1111-1111-1111-111111111111";   // 가짜 DB 의 로그인한 사람
const calls = (page: Page, op: string) => page.evaluate((o) => (window as any).__E2E.calls.filter((c: any) => c.op === o && c.t === "media").map((c: any) => c.row || c.patch), op);

test("1) 받은 사람: 카드와 크게 보기에 리본이 달리고 빨간 테두리는 없다", async ({ page }) => {
  await open(page, { role: "family", mediaPatch: { m0: { vis: "gift", gift_to: [ME] } } });
  await expect(page.locator(".photo-card .gift-frame")).toHaveCount(1);
  await expect(page.locator(".gift-tag")).toHaveText("🎁 나에게만");
  await expect(page.locator(".limited-frame")).toHaveCount(0);
  await page.locator(".photo-card", { has: page.locator(".gift-tag") }).locator('button[aria-label$="열기"]').click();
  const d = page.getByRole("dialog", { name: "사진 상세" });
  await expect(d.locator(".gift-stage .gift-bow")).toBeVisible();
  await expect(d.locator(".gift-mine")).toContainText("나에게만 보낸 사진이에요");
  await d.getByRole("button", { name: "다음 사진" }).click();
  await expect(d.locator(".gift-stage")).toHaveCount(0);
});

test("2) 아빠: 빨간 테두리 + 🎁, 열면 누구에게 준 것인지 보인다", async ({ page }) => {
  await open(page, { role: "admin", mediaPatch: { m0: { vis: "gift", gift_to: ["aunt"] } } });
  await expect(page.locator(".limited-frame")).toHaveCount(1);
  await expect(page.locator(".gift-frame")).toHaveCount(0);
  await page.locator(".photo-card", { has: page.locator(".limited-frame") }).locator('button[aria-label$="열기"]').click();
  await expect(page.locator(".gift-to")).toContainText("이모에게만 보이는 사진이에요");
});

test("3) 올리기: 사람을 안 고르면 안 올라가고, 고르면 그 사람만 보낸다", async ({ page }) => {
  await open(page, { role: "admin" });
  await page.getByRole("button", { name: "사진 업로드" }).first().click();
  const dlg = page.getByRole("dialog", { name: "📷 사진 업로드" });
  await dlg.locator("input[multiple]").setInputFiles("icon-192.png");
  await dlg.getByRole("radio", { name: "🎁 지정한 사람만" }).click();
  await dlg.getByRole("button", { name: "업로드", exact: true }).click();
  await expect(page.getByText("사진을 받을 사람을 골라 주세요")).toBeVisible();
  expect(await calls(page, "insert")).toHaveLength(0);
  await dlg.locator(".gift-picker").getByRole("button", { name: "이모" }).click();
  await dlg.getByRole("button", { name: "업로드", exact: true }).click();
  await expect(dlg).not.toBeVisible();
  const [row] = await calls(page, "insert");
  expect([row.vis, row.gift_to]).toEqual(["gift", ["aunt"]]);
});

test("4) 수정: 글만 고쳐도 지정한 사람이 그대로이고, 공개로 바꿀 때만 비운다", async ({ page }) => {
  await open(page, { role: "admin", mediaPatch: { m0: { vis: "gift", gift_to: ["aunt"] } } });
  const row = () => page.evaluate(() => { const m = (window as any).__E2E.db.media.find((x: any) => x.id === "m0"); return [m.vis, m.gift_to]; });
  const edit = async () => {
    await page.locator('.photo-card button[aria-label$="열기"]').first().click();
    await page.getByRole("button", { name: "더보기", exact: true }).last().click();
    await page.getByRole("button", { name: "✏️ 수정" }).click();
    return page.getByRole("dialog", { name: "✏️ 사진 정보 수정" });
  };
  const dlg = await edit();
  await expect(dlg.locator(".gift-picker").getByRole("button", { name: "이모" })).toHaveAttribute("aria-pressed", "true");
  await dlg.getByPlaceholder("사진 설명").fill("새 글");
  await dlg.getByRole("button", { name: "저장" }).click();
  await expect(dlg).not.toBeVisible();
  expect(await row()).toEqual(["gift", ["aunt"]]);
  await page.getByRole("button", { name: "더보기", exact: true }).last().click();
  await page.getByRole("button", { name: "✏️ 수정" }).click();
  await dlg.getByRole("radio", { name: /초대한 가족/ }).click();
  await dlg.getByRole("button", { name: "저장" }).click();
  await expect(dlg).not.toBeVisible();
  expect(await row()).toEqual(["public", null]);
});
