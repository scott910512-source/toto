import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 슬라이드쇼 — 재생 중 메뉴 숨김 · 고르기(기간·함께한 사람·사진만/영상 포함) */

test.describe.configure({ timeout: 60_000 });

const SEED: Seed = {
  role: "admin", birthDate: "2026-12-08", photos: 4, privatePhotos: 0,
  mediaPatch: {
    m0: { people: ["할머니"] },
    m1: { people: ["엄마", "할머니"] },
    m2: { people: ["엄마"], type: "video" },
  },
};

async function openShow(page: Page, seed: Seed = SEED) {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript(seed) }));
  await page.goto("/app.html#/gallery", { waitUntil: "load" });
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: /슬라이드쇼/ }).first().click({ force: true });
  await expect(page.locator(".ss-root")).toBeVisible();
}
const ui = (page: Page) => page.locator(".ss-ui");
// 메뉴 다시 띄우기 — 터치 기기(WebKit iPhone)에선 mouse.move 가 안 먹으니 이벤트를 직접 보낸다
const showMenu = async (page: Page) => {
  await expect(async () => {
    await page.locator(".ss-root").dispatchEvent("mousemove");
    await expect(ui(page)).not.toHaveClass(/ss-hide/, { timeout: 500 });
  }).toPass({ timeout: 8000 });
};
// 메뉴 버튼 누르기 — 재생 중엔 2.5초 뒤 다시 숨으니(느린 WebKit 에선 클릭 전에 숨기도) 띄우고 누르기를 되풀이
const tapUi = async (page: Page, name: string) => {
  await expect(async () => {
    await page.locator(".ss-root").dispatchEvent("mousemove");
    await expect(ui(page)).not.toHaveClass(/ss-hide/, { timeout: 500 });
  }).toPass({ timeout: 10_000 });
  // WebKit 은 재생 중 막대가 "멈춰 있다" 고 보지 않아 click() 이 끝없이 기다린다 — 클릭 이벤트를 직접 보낸다.
  // (숨은 버튼이 안 눌리는 건 1번 테스트의 pointer-events 검사가 맡는다)
  await page.locator(".ss-ui").getByRole("button", { name, exact: true }).dispatchEvent("click");
};
const openSettings = async (page: Page) => {
  await tapUi(page, "설정");
  await expect(page.locator(".ss-panel")).toBeVisible();
};

test("1) 재생 중엔 메뉴가 숨고, 사진이 바뀌어도 다시 나오지 않는다 — 날짜·생후는 남는다", async ({ page }) => {
  await openShow(page);
  await expect(ui(page)).toHaveClass(/ss-hide/, { timeout: 6000 });
  await expect(page.locator(".ss-meta")).toBeVisible();
  await expect(page.locator(".ss-meta")).toHaveClass(/low/);
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(800);
  await expect(ui(page)).toHaveClass(/ss-hide/);
  // 숨은 버튼은 눌리지 않는다 (보이지 않는 버튼이 눌리는 사고 방지)
  await expect(page.locator(".ss-ui.ss-hide .ss-bar")).toHaveCSS("pointer-events", "none");
  await showMenu(page);
});

test("2) 일시정지하면 메뉴가 계속 보인다", async ({ page }) => {
  await openShow(page);
  await tapUi(page, "일시정지");
  await page.waitForTimeout(3500);
  await expect(ui(page)).not.toHaveClass(/ss-hide/);
});

test("3) 함께한 사람으로 고른다 — 여러 명 고르면 그중 한 명이라도, 이 기기에 기억", async ({ page }) => {
  await openShow(page);
  await openSettings(page);
  const panel = page.locator(".ss-panel");
  await expect(panel.locator("h4")).toContainText("3장");          // 사진만(영상 1개 빠짐)
  await panel.getByRole("button", { name: "할머니" }).dispatchEvent("click");
  await expect(panel.locator("h4")).toContainText("2장");
  await panel.getByRole("button", { name: "엄마" }).dispatchEvent("click");
  await expect(panel.locator("h4")).toContainText("2장");          // m0·m1 (m2 는 영상이라 빠짐)
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("toto-ss-filter") || "{}"));
  expect(saved.people).toEqual(["할머니", "엄마"]);
  await panel.getByRole("button", { name: "모두" }).dispatchEvent("click");
  await expect(panel.locator("h4")).toContainText("3장");
});

test("4) 사진만 / 동영상 포함", async ({ page }) => {
  await openShow(page);
  await openSettings(page);
  const panel = page.locator(".ss-panel");
  await expect(panel.getByRole("button", { name: "사진만" })).toHaveAttribute("aria-pressed", "true");
  await panel.getByRole("button", { name: "동영상 포함" }).dispatchEvent("click");
  await expect(panel.locator("h4")).toContainText("4장");
});

test("5) 기간을 직접 골라 맞는 사진이 없으면 알려 주고, 조건을 풀 수 있다", async ({ page }) => {
  await openShow(page);
  await openSettings(page);
  const panel = page.locator(".ss-panel");
  await panel.getByRole("button", { name: "직접 고르기" }).dispatchEvent("click");
  await panel.getByLabel("시작 날짜").fill("2020-01-01");
  await panel.getByLabel("끝 날짜").fill("2020-01-02");
  await expect(page.getByText("고른 조건에 맞는 사진이 없어요")).toBeVisible();
  await page.getByRole("button", { name: "조건 모두 풀기" }).dispatchEvent("click");
  await expect(page.locator(".ss-photo")).toBeVisible();
});
