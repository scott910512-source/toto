import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 🕐 하루 일과 — 24시간 생활 시계 (v9.24)

   왜: 통계는 "얼마나 먹고 잤나" 만 보여줬다. 부모가 알고 싶은 건 "언제" 다.
   하루를 원에 펴고(0시가 위, 시계 방향) 수유·수면·기저귀·유축을 실제 시각
   자리에 놓는다. 계산은 src/lib/dayClock.ts (단위 테스트), 여기서는 실제
   app.html 이 그 값을 화면에 제대로 놓는지를 본다.

   시각은 고정한다 — "지금" 선과 아직 오지 않은 시간이 시험 시각에 따라
   달라지면 안 된다. */

const at = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m, 0).toISOString();
const NOW = new Date(2026, 11, 25, 6, 40, 0);

/* 12월 25일 06:40 까지의 기록 모양 (실제 그날과 같은 구성) */
const DAY25 = [
  { id: "s1", type: "sleep", at: at(25, 0, 0), data: { naptype: "night", start: at(25, 0, 0), end: at(25, 1, 40), durationMin: 100 } },
  { id: "p1", type: "diaper", at: at(25, 2, 0), data: { diaperType: "pee" } },
  { id: "f1", type: "feeding", at: at(25, 2, 24), data: { kind: "expressed", amount: 50 } },
  { id: "s2", type: "sleep", at: at(25, 2, 26), data: { naptype: "night", start: at(25, 2, 26), end: at(25, 5, 1), durationMin: 155 } },
  { id: "u1", type: "pump", at: at(25, 3, 0), data: { amount: 50, durationMin: 15 } },
  { id: "f2", type: "feeding", at: at(25, 5, 1), data: { kind: "expressed", amount: 70, durationMin: 20 } },
  { id: "p2", type: "diaper", at: at(25, 5, 2), data: { diaperType: "pee" } },
  { id: "s3", type: "sleep", at: at(25, 5, 21), data: { naptype: "night", start: at(25, 5, 21), end: at(25, 6, 15), durationMin: 54 } },
  { id: "u2", type: "pump", at: at(25, 5, 41), data: { amount: 150, durationMin: 20 } },
  { id: "f3", type: "feeding", at: at(25, 6, 15), data: { kind: "formula", amount: 60, durationMin: 20 } },
];
/* 전날: 정각 수유 넷(0·6·12·18시) + 자정을 넘기는 잠 */
const DAY24 = [
  { id: "q0", type: "feeding", at: at(24, 0, 0), data: { kind: "formula", amount: 40 } },
  { id: "q6", type: "feeding", at: at(24, 6, 0), data: { kind: "formula", amount: 40 } },
  { id: "q12", type: "feeding", at: at(24, 12, 0), data: { kind: "breast", durationMin: 10 } },
  { id: "q18", type: "feeding", at: at(24, 18, 0), data: { kind: "formula", amount: 40 } },
];
const MIDNIGHT = { id: "sm", type: "sleep", at: at(24, 23, 30), data: { naptype: "night", start: at(24, 23, 30), end: at(25, 1, 30), durationMin: 120 } };

const rows = (list: Array<Record<string, unknown>>) => list.map((r) => ({ ...r, created_at: r.at }));

async function open(page: Page, seed: Seed = {}) {
  await page.clock.setFixedTime(NOW);
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ birthDate: "2026-12-08", records: 0, ...seed }) }));
  await page.goto("/app.html", { waitUntil: "load" });
  await expect(page.getByText("빠른 입력")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: /하루 일과/ }).click();
  const dlg = page.getByRole("dialog", { name: /하루 일과/ });
  await expect(dlg.locator(".day-clock")).toBeVisible();
  return dlg;
}
const sum = (dlg: ReturnType<Page["getByRole"]>, id: string) => dlg.locator(`[data-day-sum="${id}"]`);

/* 마커 중심이 시계 중심에서 어느 쪽인지 — 화면에 실제로 그려진 좌표로 잰다 */
async function offset(dlg: ReturnType<Page["getByRole"]>, key: string) {
  const svg = (await dlg.locator(".day-clock").boundingBox())!;
  const m = (await dlg.locator(`[data-day-mark="${key}"]`).boundingBox())!;
  return {
    dx: m.x + m.width / 2 - (svg.x + svg.width / 2),
    dy: m.y + m.height / 2 - (svg.y + svg.height / 2),
    size: svg.width,
  };
}

test("1) 오늘: 기록이 실제 시각에 놓이고 합계는 기록 탭과 같은 수다", async ({ page }) => {
  const dlg = await open(page, { extraRecords: rows(DAY25) });
  await expect(dlg.locator(".day-routine")).toHaveAttribute("data-status", "today");
  await expect(dlg.locator(".day-date")).toHaveText("12월 25일 (금)");
  await expect(sum(dlg, "fed")).toHaveText("180ml");
  await expect(sum(dlg, "sleep")).toHaveText("5시간 9분");
  await expect(sum(dlg, "diaper")).toHaveText("소변 2 · 대변 0");
  await expect(sum(dlg, "pump")).toHaveText("200ml");            // 먹인 양에는 안 들어간다
  await expect(dlg.getByText("젖병 3회 · 직수 0회")).toBeVisible();
  // 레인마다 제 개수
  await expect(dlg.locator('.day-clock [data-lane="feeding"]')).toHaveCount(3);
  await expect(dlg.locator('.day-clock [data-lane="diaper"]')).toHaveCount(2);
  await expect(dlg.locator('.day-clock [data-lane="pump"]')).toHaveCount(2);
  await expect(dlg.locator(".day-clock [data-day-arc]")).toHaveCount(3);
  // 02:26~05:01 잠은 146분~301분 자리
  const arc = dlg.locator('.day-clock [data-day-arc="sleep_s2"]');
  await expect(arc).toHaveAttribute("data-start", "146");
  await expect(arc).toHaveAttribute("data-end", "301");
  // 오늘이므로 지금 선과 아직 안 온 시간이 있다
  await expect(dlg.locator(".day-clock .day-now")).toHaveCount(1);
  await expect(dlg.locator(".day-clock .day-future")).toHaveCount(1);
  await expect(dlg.locator(".day-clock")).toContainText("지금 06:40");
  await expect(dlg.locator(".day-clock")).toContainText("생후 18일");
  // 목록은 시각순
  const first = dlg.locator(".day-list button").first();
  await expect(first).toContainText("00:00 ~ 01:40");
  await expect(dlg.locator(".day-list button")).toHaveCount(10);
});

test("2) 지난 날: 0·6·12·18시가 위·오른쪽·아래·왼쪽이고 지금 선은 없다", async ({ page }) => {
  const dlg = await open(page, { extraRecords: rows([...DAY24, ...DAY25]) });
  await dlg.getByRole("button", { name: "전날", exact: true }).click();
  await expect(dlg.locator(".day-date")).toHaveText("12월 24일 (목)");
  await expect(dlg.locator(".day-routine")).toHaveAttribute("data-status", "past");
  await expect(dlg.locator(".day-now")).toHaveCount(0);
  await expect(dlg.locator(".day-future")).toHaveCount(0);

  const top = await offset(dlg, "feeding_q0"), right = await offset(dlg, "feeding_q6");
  const bottom = await offset(dlg, "feeding_q12"), left = await offset(dlg, "feeding_q18");
  const r = (128 / 340) * top.size;                 // 수유 레인 반지름
  expect(Math.abs(top.dx)).toBeLessThan(2);     expect(top.dy).toBeCloseTo(-r, 0);
  expect(right.dx).toBeCloseTo(r, 0);           expect(Math.abs(right.dy)).toBeLessThan(2);
  expect(Math.abs(bottom.dx)).toBeLessThan(2);  expect(bottom.dy).toBeCloseTo(r, 0);
  expect(left.dx).toBeCloseTo(-r, 0);           expect(Math.abs(left.dy)).toBeLessThan(2);

  // 직수는 양이 없다 — 먹인 양은 분유 셋만, 직수는 따로
  await expect(sum(dlg, "fed")).toHaveText("120ml");
  await expect(dlg.getByText("젖병 3회 · 직수 1회 10분")).toBeVisible();
  // 다음 날로는 오늘까지만
  await dlg.getByRole("button", { name: "다음 날" }).click();
  await expect(dlg.getByRole("button", { name: "다음 날" })).toBeDisabled();
});

test("3) 자정을 넘긴 잠은 두 날짜에 나뉜다 (전날 30분 · 다음 날 90분)", async ({ page }) => {
  const dlg = await open(page, { extraRecords: rows([MIDNIGHT]) });
  const arc = dlg.locator('.day-clock [data-day-arc="sleep_sm"]');
  await expect(arc).toHaveAttribute("data-start", "0");
  await expect(arc).toHaveAttribute("data-end", "90");
  await expect(sum(dlg, "sleep")).toHaveText("1시간 30분");
  await expect(dlg.locator(".day-list button").first()).toContainText("전날 23:30 ~ 01:30");
  await dlg.getByRole("button", { name: "전날", exact: true }).click();
  await expect(arc).toHaveAttribute("data-start", "1410");
  await expect(arc).toHaveAttribute("data-end", "1440");
  await expect(sum(dlg, "sleep")).toHaveText("0시간 30분");
  await expect(dlg.locator(".day-list button").first()).toContainText("23:30 ~ 다음 날 01:30");
});

test("4) 마커를 누르면 상세가 뜨고, 시간표로 바꿔도 날짜·선택이 남는다", async ({ page }) => {
  const dlg = await open(page, { extraRecords: rows(DAY25) });
  const mark = dlg.locator('.day-clock [data-day-mark="feeding_f3"]');
  const b = (await mark.boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  const picked = dlg.locator(".day-picked");
  await expect(picked).toContainText("06:15");
  await expect(picked).toContainText("분유 · 60ml · 20분");
  await expect(picked).toContainText("직전 수유 기록부터 1시간 14분");   // 05:01 → 06:15

  await dlg.getByRole("button", { name: /시간표/ }).click();
  await expect(dlg.locator(".day-table")).toBeVisible();
  await expect(dlg.locator(".day-clock")).toHaveCount(0);
  await expect(dlg.locator(".day-date")).toHaveText("12월 25일 (금)");
  await expect(picked).toContainText("06:15");
  await expect(dlg.locator('.day-table [data-lane="feeding"]')).toHaveCount(3);

  // 유축을 끄면 그 레인과 요약만 빠진다 (엄마 것이라 따로 본다)
  await dlg.getByRole("group", { name: "보일 활동" }).getByRole("button", { name: /유축/ }).click();
  await expect(dlg.locator('.day-table [data-lane="pump"]')).toHaveCount(0);
  await expect(sum(dlg, "pump")).toHaveCount(0);
  await expect(sum(dlg, "fed")).toHaveText("180ml");
});

test("5) 목록에서 고른 뒤 '기록 탭에서 고치기' 는 그 기록 화면으로 간다 · 누르는 자리는 44px", async ({ page }) => {
  const dlg = await open(page, { extraRecords: rows(DAY25) });
  for (const btn of await dlg.locator(".day-list button").all()) {
    expect((await btn.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await dlg.locator(".day-list button").filter({ hasText: "02:26 ~ 05:01" }).click();
  await expect(dlg.locator(".day-picked")).toContainText("밤잠 · 2시간 35분");
  await dlg.getByRole("button", { name: /기록 탭에서 고치기/ }).click();
  await expect(page.getByRole("dialog", { name: /하루 일과/ })).toHaveCount(0);
  await expect(page).toHaveURL(/#\/records\/sleep/);
});

test("6) 기록이 없는 날은 0 으로 채우지 않고 '기록 없음' 이다", async ({ page }) => {
  const dlg = await open(page, { extraRecords: rows(DAY25) });
  await dlg.getByRole("button", { name: "전날", exact: true }).click();
  await expect(sum(dlg, "fed")).toHaveText("기록 없음");
  await expect(sum(dlg, "sleep")).toHaveText("기록 없음");
  await expect(dlg.locator(".day-empty")).toHaveText("이 날은 기록이 없어요.");
  await expect(dlg.locator(".day-clock [data-day-mark]")).toHaveCount(0);
  await dlg.getByRole("button", { name: "오늘로 돌아가기" }).click();
  await expect(dlg.locator(".day-date")).toHaveText("12월 25일 (금)");
});

test("7) 시계가 휴대폰 화면 폭을 넘지 않는다", async ({ page }) => {
  const dlg = await open(page, { extraRecords: rows(DAY25) });
  const svg = (await dlg.locator(".day-clock").boundingBox())!;
  const vw = page.viewportSize()!.width;
  expect(svg.x).toBeGreaterThanOrEqual(0);
  expect(svg.x + svg.width).toBeLessThanOrEqual(vw);
  expect(Math.abs(svg.width - svg.height)).toBeLessThan(1);
});
