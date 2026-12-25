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

  await dlg.getByRole("group", { name: "보기 방식" }).getByRole("button", { name: /시간표/ }).click();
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

/* ── 주간 · 패턴 · 정해 둔 일정 (v9.25) ─────────────────────────────────────
   하루 시계를 여러 날 겹쳐 "어느 시간대에 자주 적혔나" 를 본다.
   추천 시간표가 아니라 관찰이다 — 분모(기록 있는 날 수)를 항상 같이 보여 주고,
   기록이 적으면 반복 시간대를 정하지 않는다. */
let wseq = 0;
const wk = (type: string, d: number, h: number, m: number, data: Record<string, unknown>) =>
  ({ id: `w${++wseq}`, type, at: at(d, h, m), created_at: at(d, h, m), data });
const napOf = (d: number, h: number, m: number, mins: number) => {
  const st = new Date(2026, 11, d, h, m, 0);
  return wk("sleep", d, h, m, { naptype: "night", start: st.toISOString(), end: new Date(st.getTime() + mins * 60000).toISOString(), durationMin: mins });
};
const dayOf = (d: number) => [
  wk("feeding", d, 3, 0, { kind: "formula", amount: 60 }), wk("feeding", d, 6, 0, { kind: "formula", amount: 60 }),
  wk("feeding", d, 9, 0, { kind: "formula", amount: 60 }), wk("feeding", d, 12, 0, { kind: "formula", amount: 60 }),
  wk("diaper", d, 6, 15, { diaperType: "pee" }), napOf(d, 0, 0, 150), napOf(d, 6, 40, 90),
];
const WEEK = [18, 19, 20, 21, 22, 23, 24].flatMap(dayOf);

async function openTab(page: Page, seed: Seed, tab: "주간" | "패턴") {
  const dlg = await open(page, seed);
  await dlg.getByRole("group", { name: "보는 범위" }).getByRole("button", { name: tab }).click();
  return dlg;
}

test("8) 주간: 지난 7일 + 오늘이 나란히, 기록 없는 날도 빠지지 않고, 날짜를 누르면 그 날 시계로", async ({ page }) => {
  const recs = [...WEEK.filter((r) => new Date(r.at).getDate() !== 21), ...rows(DAY25)];
  const dlg = await openTab(page, { extraRecords: recs }, "주간");
  const week = dlg.locator(".day-week");
  await expect(week).toHaveAttribute("data-analyzable", "6");
  await expect(week.locator("[data-week-day]")).toHaveCount(8);
  await expect(week.locator('[data-week-day="2026-12-25"]')).toHaveAttribute("data-state", "today");
  await expect(week.locator('[data-week-day="2026-12-21"]')).toHaveAttribute("data-state", "empty");
  await expect(week.locator('[data-week-day="2026-12-25"] .week-future')).toHaveCount(1);
  await expect(week.locator('[data-week-day="2026-12-24"] .week-future')).toHaveCount(0);
  await expect(week.locator(".pattern-denominator")).toContainText("지난 7일 중 기록 있는 날 6일");
  // 날짜별 목록 — 오늘이 맨 위, 없는 날은 '기록 없음'
  const list = week.locator(".week-list button");
  await expect(list).toHaveCount(8);
  await expect(list.first()).toContainText("진행 중");
  await expect(list.filter({ hasText: "21일" })).toContainText("기록 없음");
  for (const b of await list.all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  // 칸을 누르면 숫자가 나온다 (06시대)
  const heat = week.locator(".hour-heat svg");
  await heat.scrollIntoViewIfNeeded();
  const hb = (await heat.boundingBox())!;
  await page.mouse.click(hb.x + ((44 + 6.5 * 12) / 340) * hb.width, hb.y + hb.height * 0.2);
  await expect(week.locator(".heat-detail")).toContainText("06:00~07:00 · 수유 6건 (6일 중 6일)");
  // 칸이 좁으니 단추로도 옮길 수 있다
  await week.getByRole("button", { name: /뒤 시간대/ }).click();
  await expect(week.locator(".heat-detail")).toContainText("07:00~08:00 · 수유 0건");
  // 달이 바뀌지 않아도 맨 앞에 몇 월인지 적는다
  await expect(week.locator(".week-raster .week-month").first()).toHaveText("12월");
  // 14일로 넓히면 15칸
  await dlg.getByRole("radio", { name: "14일" }).click();
  await expect(dlg.locator(".day-week [data-week-day]")).toHaveCount(15);
  // 그 날 시계로
  await dlg.locator(".week-list button").filter({ hasText: "24일" }).click();
  await expect(dlg.locator(".day-routine")).toHaveAttribute("data-tab", "day");
  await expect(dlg.locator(".day-date")).toHaveText("12월 24일 (목)");
  await expect(sum(dlg, "fed")).toHaveText("240ml");
});

test("9) 작은 시계 8개 — 같은 방향·같은 색, 누르면 그 날로", async ({ page }) => {
  const dlg = await openTab(page, { extraRecords: [...WEEK, ...rows(DAY25)] }, "주간");
  await dlg.getByRole("button", { name: /작은 시계/ }).click();
  await expect(dlg.locator(".mini-clock")).toHaveCount(8);
  await expect(dlg.locator('[data-mini-day="2026-12-24"]')).toContainText("12/24 (목)");
  await expect(dlg.locator('[data-mini-day="2026-12-24"]')).toContainText("4시간 0분");
  await expect(dlg.locator('[data-mini-day="2026-12-25"]')).toContainText("오늘");
  await dlg.locator('[data-mini-day="2026-12-23"]').click();
  await expect(dlg.locator(".day-date")).toHaveText("12월 23일 (수)");
});

test("10) 패턴: 자주 기록된 시간대·간격·순서를 분모와 함께, 이름 없이", async ({ page }) => {
  const dlg = await openTab(page, { extraRecords: [...WEEK, ...rows(DAY25)] }, "패턴");
  const pat = dlg.locator(".day-pattern");
  await expect(pat).toHaveAttribute("data-enough", "true");
  await expect(pat.locator(".routine-ring")).toBeVisible();
  await expect(pat.locator(".routine-ring [data-ring-feed]")).toHaveCount(4);
  await expect(pat.locator('.slot-list [data-slot="feeding"]')).toHaveCount(4);
  await expect(pat.locator('.slot-list [data-slot="feeding"]').nth(1)).toContainText("06:00~07:00");
  await expect(pat.locator('.slot-list [data-slot="feeding"]').nth(1)).toContainText("7일 중 7일 · 7건 · 가운데 06:00");
  await expect(pat.locator('.slot-list [data-slot="sleep"]').first()).toContainText("00:00~03:00");
  const links = pat.locator(".link-list li");
  await expect(links.nth(0)).toContainText("가운데값 3시간");
  await expect(links.nth(1)).toContainText("가운데값 15분");
  await expect(links.nth(1)).toContainText("7쌍");      // 24일 12:00 수유 → 14시간 뒤 기저귀는 잇지 않는다 (4시간 안만)
  await expect(links.nth(1)).toContainText("4시간 안");
  // 앞 기간에는 기록이 없다 — 늘었다·줄었다를 말하지 않는다
  await expect(pat.locator(".period-compare tbody tr").first()).toContainText("240ml (7일)");
  await expect(pat.locator(".period-compare tbody tr").first()).toContainText("기록 없음");
  await expect(pat.locator(".compare-note")).toContainText("말하기 어려워요");
  // 복사될 글
  await pat.getByText("복사될 내용 미리 보기").click();
  const text = await pat.locator(".pattern-text").innerText();
  expect(text).toContain("기간: 2026-12-18 ~ 2026-12-24 (7일, 오늘 제외) · 기록 있는 날 7일");
  expect(text).toContain("추천 시간표가 아닙니다");
  expect(text).toContain("2026-12-25 (오늘 · 진행 중)");
  expect(text).not.toContain("또또");
  expect(text).not.toContain("아부지요");
  expect(text).not.toContain("직수 0회");          // 없는 것을 0 으로 적지 않는다
});

test("11) 기록 있는 날이 2일뿐이면 반복 시간대를 정하지 않는다", async ({ page }) => {
  const dlg = await openTab(page, { extraRecords: [...dayOf(23), ...dayOf(24)] }, "패턴");
  const pat = dlg.locator(".day-pattern");
  await expect(pat).toHaveAttribute("data-enough", "false");
  await expect(pat.locator(".pattern-short")).toContainText("기록 있는 날이 2일이에요");
  await expect(pat.locator(".routine-ring")).toHaveCount(0);
  await expect(pat.locator(".slot-list")).toHaveCount(0);
  await expect(pat.locator(".link-list li").nth(1)).toContainText("아직 2쌍이라 요약하지 않아요");
});

test("12) 정해 둔 일정: 점선으로만 보이고 합계는 그대로 · 지우면 사라진다", async ({ page }) => {
  const dlg = await open(page, { extraRecords: rows(DAY25) });
  const plans = dlg.locator(".day-plans");
  await expect(plans).toContainText("정해 둔 일정이 없어요");
  await plans.getByLabel("일정 이름").fill("목욕");
  await plans.getByLabel("일정 시각").fill("19:30");
  await plans.getByRole("button", { name: "일정 넣기" }).click();
  await expect(plans.locator("[data-plan]")).toHaveCount(1);
  await expect(plans.locator("[data-plan]")).toContainText("19:30");
  await expect(plans.locator("[data-plan]")).toContainText("목욕");
  const mark = dlg.locator(".day-clock [data-plan-mark]");
  await expect(mark).toHaveCount(1);
  await expect(mark).toHaveAttribute("data-minute", "1170");
  // 기록이 아니다 — 합계도 기록 개수도 그대로
  await expect(sum(dlg, "fed")).toHaveText("180ml");
  await expect(dlg.locator(".day-list button")).toHaveCount(10);
  // 다른 날에도 같은 시각에 보인다
  await dlg.getByRole("button", { name: "전날", exact: true }).click();
  await expect(dlg.locator(".day-clock [data-plan-mark]")).toHaveCount(1);
  // 가까운 일정 둘 — 시간표에서 이름표가 서로 비켜 선다
  await plans.getByLabel("일정 이름").fill("약");
  await plans.getByLabel("일정 시각").fill("19:40");
  await plans.getByRole("button", { name: "일정 넣기" }).click();
  await expect(plans.locator("[data-plan]")).toHaveCount(2);
  await dlg.getByRole("group", { name: "보기 방식" }).getByRole("button", { name: /시간표/ }).click();
  const tags = dlg.locator(".day-table [data-plan-mark]");
  await expect(tags).toHaveCount(2);
  await expect(tags.nth(0)).toHaveAttribute("data-side", "left");
  await expect(tags.nth(1)).toHaveAttribute("data-side", "right");
  // (WebKit 은 SVG 글자의 boundingBox 를 엉뚱하게 돌려준다 — 화면 좌표를 직접 잰다)
  const [b1, b2] = await tags.locator("text").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width }; }));
  expect(b1!.width).toBeGreaterThan(10);
  expect(b1!.right).toBeLessThan(b2!.left);
  await dlg.getByRole("group", { name: "보기 방식" }).getByRole("button", { name: /시계/ }).click();
  await plans.getByRole("button", { name: "약 일정 지우기" }).click();
  await expect(dlg.locator(".day-clock [data-plan-mark]")).toHaveCount(1);
  await plans.getByRole("button", { name: "목욕 일정 지우기" }).click();
  await expect(dlg.locator(".day-clock [data-plan-mark]")).toHaveCount(0);
  await expect(plans).toContainText("정해 둔 일정이 없어요");
});
