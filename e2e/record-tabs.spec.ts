import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 기록 탭 고르기 (여러 개를 탭으로 꺼내 두기) · 사진 올릴 때 찍은 날짜 보여 주기 */

type Call = { op: string; t?: string; row?: Record<string, unknown> };
const calls = (page: Page) => page.evaluate(() => (window as any).__E2E.calls as Call[]);

async function open(page: Page, seed: Seed, hash: string) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript(seed) }));
  await page.goto("/app.html" + hash, { waitUntil: "load" });
  await page.waitForTimeout(1500);
  return { errors };
}
const BORN: Seed = { role: "admin", birthDate: "2026-12-08", photos: 0, privatePhotos: 0 };
const tablist = (page: Page) => page.getByRole("tablist", { name: "육아 기록 종류" });
const sheet = async (page: Page) => {
  await page.getByRole("button", { name: /다른 기록/ }).click();
  const dlg = page.getByRole("dialog", { name: "다른 기록" });
  await expect(dlg).toBeVisible();
  return dlg;
};

test("1) 여러 기록을 골라 탭으로 꺼내 두고, 탭으로 바꿔 가며 쓴다 — 새로고침해도 남는다", async ({ page }) => {
  const { errors } = await open(page, BORN, "#/records");
  await expect(tablist(page).getByRole("tab")).toHaveText(["🍼 수유", "😴 수면", "👶 기저귀"]);

  const dlg = await sheet(page);
  await dlg.getByRole("button", { name: /성장 탭에 안 보임/ }).click();
  await dlg.getByRole("button", { name: /투약 탭에 안 보임/ }).click();
  await expect(dlg.getByRole("button", { name: /성장 탭에 보이는 중/ })).toHaveAttribute("aria-pressed", "true");
  await dlg.getByRole("button", { name: "완료" }).click();

  // 기록 종류 순서대로 붙는다
  await expect(tablist(page).getByRole("tab")).toHaveText(["🍼 수유", "😴 수면", "👶 기저귀", "💊 투약", "📏 성장"]);
  await tablist(page).getByRole("tab", { name: "📏 성장" }).click();
  await expect(tablist(page).getByRole("tab", { name: "📏 성장" })).toHaveAttribute("aria-selected", "true");
  await expect(page).toHaveURL(/#\/records\/growth/);
  await tablist(page).getByRole("tab", { name: "💊 투약" }).click();
  await expect(page).toHaveURL(/#\/records\/med/);

  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(1500);
  await expect(tablist(page).getByRole("tab")).toHaveText(["🍼 수유", "😴 수면", "👶 기저귀", "💊 투약", "📏 성장"]);
  expect(errors).toEqual([]);
});

test("2) 탭에서 빼기 — 마지막 하나는 뺄 수 없다", async ({ page }) => {
  await open(page, BORN, "#/records");
  const dlg = await sheet(page);
  await dlg.getByRole("button", { name: /수유 탭에 보이는 중/ }).click();
  await dlg.getByRole("button", { name: /수면 탭에 보이는 중/ }).click();
  const last = dlg.getByRole("button", { name: /기저귀 탭에 보이는 중/ });
  await expect(last).toBeDisabled();
  await dlg.getByRole("button", { name: "완료" }).click();
  await page.evaluate(() => { location.hash = "#/records"; });
  await expect(tablist(page).getByRole("tab")).toHaveText(["👶 기저귀"]);
});

test("3) '열기 ›' 는 탭에 고정하지 않고 바로 연다 (잠깐 끝에 붙는다)", async ({ page }) => {
  await open(page, BORN, "#/records");
  const dlg = await sheet(page);
  await dlg.getByRole("button", { name: "🤱 유축 바로 열기" }).click();
  await expect(dlg).not.toBeVisible();
  await expect(page).toHaveURL(/#\/records\/pump/);
  await expect(tablist(page).getByRole("tab", { name: "🤱 유축" })).toHaveAttribute("aria-selected", "true");
  // 다른 탭으로 가면 고정 안 한 유축은 사라진다
  await tablist(page).getByRole("tab", { name: "😴 수면" }).click();
  await expect(tablist(page).getByRole("tab", { name: "🤱 유축" })).toHaveCount(0);
});

test("4) 출산 전 고른 탭과 태어난 뒤 고른 탭은 따로 기억한다", async ({ page }) => {
  await open(page, BORN, "#/records");
  const dlg = await sheet(page);
  await dlg.getByRole("button", { name: /성장 탭에 안 보임/ }).click();
  await dlg.getByRole("button", { name: "완료" }).click();
  const saved = await page.evaluate(() => [localStorage.getItem("toto-rec-tabs:born"), localStorage.getItem("toto-rec-tabs:pregnant")]);
  expect(JSON.parse(saved[0]!)).toContain("growth");
  expect(saved[1]).toBeNull();
});

test("5) 사진을 고르면 사진마다 찍은 날짜를 보여 주고, 촬영정보가 없으면 위 '촬영 시각' 으로 넣는다", async ({ page }) => {
  await open(page, BORN, "#/gallery");
  await page.getByRole("button", { name: "사진 업로드" }).first().click();
  const dlg = page.getByRole("dialog", { name: "📷 사진 업로드" });
  await expect(dlg).toBeVisible();
  await dlg.locator("input[multiple]").setInputFiles(["icon-192.png", "icon-512.png"]);
  const list = dlg.locator(".photo-dates");
  await expect(list).toContainText("1번 · ⚠️ 촬영정보가 없어요");
  await expect(list).toContainText("2번 · ⚠️ 촬영정보가 없어요");

  // 촬영정보가 없는 사진은 '지금'(파일 시각)이 아니라 위 칸 시각으로 들어간다
  await dlg.getByLabel("촬영 시각").fill("2026-12-09T12:00");
  await dlg.getByRole("button", { name: "업로드", exact: true }).click();
  await expect(dlg).not.toBeVisible();
  const rows = (await calls(page)).filter((c) => c.op === "insert" && c.t === "media").map((c) => c.row!);
  expect(rows).toHaveLength(2);
  for (const r of rows) expect(String(r.captured_at)).toMatch(/^2026-12-09/);
});
