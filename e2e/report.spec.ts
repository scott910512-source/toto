import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { stubScript } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 📅 하루·주간·월간 통계와 AI 에게 보여줄 내려받기.
   내려받은 글에는 메모·병원·약·이름이 없어야 한다. */

// 자정 직후에 돌려도 "30분 전" 이 오늘이도록 시각을 못박는다
const NOW = Date.parse("2026-12-15T03:00:00Z");
const ago = (h: number) => new Date(NOW - h * 3600000).toISOString();
const rec = (id: string, type: string, hours: number, data: Record<string, unknown>) => ({ id, type, at: ago(hours), created_at: ago(hours), data });

const extraRecords = [
  rec("s1", "feeding", 0.5, { kind: "breast", durationMin: 19 }),
  rec("s2", "feeding", 0.4, { kind: "expressed", amount: 40 }),
  rec("s3", "pump", 0.3, { amount: 80 }),
  rec("s4", "diaper", 0.2, { diaperType: "poo" }),
  rec("s5", "feeding", 49, { kind: "formula", amount: 90 }),
  rec("s6", "feeding", 0.1, { kind: "formula", amount: 777, deleted_at: ago(0) }),
  rec("s7", "memo", 0.1, { text: "비밀메모" }),
  rec("s8", "med", 0.1, { name: "비밀약" }),
];

async function openStats(page: Page) {
  await page.clock.setFixedTime(NOW);
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ birthDate: "2026-12-01", records: 0, extraRecords }) }));
  await page.goto("/app.html", { waitUntil: "load" });
  await page.getByRole("button", { name: "📊 상세 통계 ›" }).click({ timeout: 20_000 });
  await expect(page.getByText("📅 기간별 통계")).toBeVisible();
}

/** 공유 창 대신 내려받기 길을 타게 한다 */
const noShare = (page: Page) => page.addInitScript(() => { Object.defineProperty(navigator, "canShare", { value: undefined, configurable: true }); });
async function saved(page: Page, button: string) {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: button }).click()]);
  return { name: dl.suggestedFilename(), text: readFileSync((await dl.path())!, "utf8") };
}

test("하루·주간·월간 통계를 보고 파일로 받는다", async ({ page }) => {
  await noShare(page);
  await openStats(page);
  const rows = page.locator(".period-row");
  await expect(rows.first()).toContainText("직수 1회 19분");
  for (const unit of ["주간", "월간"]) {
    await page.locator(".period-report").getByText(unit, { exact: true }).click();
    await expect(rows.first()).toContainText("하루 평균");
  }
  const file = await saved(page, "⬇️ 파일로 받기");
  expect(file.name).toContain("월별");
  expect(file.text).toContain("# 아기 육아기록 요약 (월별)");
  expect(file.text).not.toMatch(/비밀|777|2026-12-01|또또/);
});

test("날짜를 골라 전체 기록을 받는다", async ({ page }) => {
  await noShare(page);
  await openStats(page);
  await page.getByRole("button", { name: "기록 불러오기" }).click();
  await expect(page.locator(".log-download")).toContainText("건 준비됐어요");
  const all = await saved(page, "⬇️ 전체 받기");
  expect(all.text).toContain("직수 19분");
  expect(all.text).toContain("분유 90mL");
  expect(all.text).not.toMatch(/비밀|777|또또/);

  const d = new Date(NOW - 49 * 3600000);
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  await page.getByLabel("시작 날짜").fill(day);
  await page.getByLabel("끝 날짜").fill(day);
  await page.getByRole("button", { name: "기록 불러오기" }).click();
  const one = await saved(page, "⬇️ 전체 받기");
  expect(one.text).toContain("분유 90mL");
  expect(one.text).not.toContain("직수 19분");
});
