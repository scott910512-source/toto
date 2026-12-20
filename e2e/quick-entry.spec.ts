import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 출산 후 홈의 '빠른 입력' — 아기 안고 한 손으로 수면·수유·유축을 적는다.

   왜: 출산 직전에 "잠잔 거, 먹인 거를 퀵메뉴로 바로 등록하고 싶다" 는 요청.
   예전 빠른 입력은 소변·대변·수유반복·메모만 있어서 첫 수유와 수면은
   기록 탭까지 들어가야 했다. 저장되는 모양(type·data)은 기록 탭의
   화면과 같아야 한다 — 통계와 타임라인이 그 모양을 읽는다. */

type Call = { op: string; t?: string; row?: { type?: string; data?: Record<string, unknown> }; patch?: Record<string, unknown> };

async function bornHome(page: Page, seed: Seed = {}) {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ birthDate: "2026-12-01", ...seed }) }));
  await page.goto("/app.html", { waitUntil: "load" });
  await expect(page.getByText("빠른 입력")).toBeVisible({ timeout: 20_000 });
}
const calls = (page: Page) => page.evaluate(() => (window as any).__E2E.calls as Call[]);
const inserted = async (page: Page, type: string) =>
  (await calls(page)).filter((c) => c.op === "insert" && c.t === "records" && c.row?.type === type).map((c) => c.row!.data!);

test("1) 수면시작 한 번이면 끝나지 않은 수면 기록이 생긴다 (기록 탭 타이머와 같은 모양)", async ({ page }) => {
  await bornHome(page);
  await page.getByRole("button", { name: "수면 시작" }).click();
  await expect.poll(async () => (await inserted(page, "sleep")).length).toBe(1);
  const d = (await inserted(page, "sleep"))[0]!;
  expect(d.end).toBeNull();
  expect(["nap", "night"]).toContain(d.naptype);
  expect(d.start).toBeTruthy();
  // 잘못 눌렀을 때를 위한 실행취소
  await expect(page.getByRole("button", { name: "실행취소" })).toBeVisible();
});

test("2) 자는 중이면 같은 자리가 '기상' 이고, 누르면 그 기록에 끝시각·분이 채워진다", async ({ page }) => {
  await bornHome(page, { ongoingSleep: true });
  const wake = page.getByRole("button", { name: "기상 (수면 종료)" });
  await expect(wake).toBeVisible();
  await expect(wake).toContainText("30분");          // 경과 시간이 보인다
  await expect(page.getByRole("button", { name: "수면 시작" })).toHaveCount(0);
  await wake.click();
  await expect.poll(async () => (await calls(page)).filter((c) => c.op === "update" && c.t === "records").length).toBe(1);
  const patch = (await calls(page)).find((c) => c.op === "update" && c.t === "records")!.patch!;
  const data = patch.data as Record<string, unknown>;
  expect(data.end).toBeTruthy();
  expect(data.durationMin).toBe(30);
  // 새 수면을 만들지 않았다
  expect(await inserted(page, "sleep")).toHaveLength(0);
});

test("3) 수유: 분유 120ml 를 세 번 눌러 저장하면 기록 탭과 같은 모양으로 들어간다", async ({ page }) => {
  await bornHome(page);
  await page.getByRole("button", { name: "수유", exact: true }).click();
  const dlg = page.getByRole("dialog", { name: /수유 \(지금\)/ });
  await expect(dlg).toBeVisible();
  // 직수가 기본 — 쪽 선택이 보이고 양은 묻지 않는다
  await expect(dlg.getByRole("radiogroup", { name: "수유 위치" })).toBeVisible();
  await expect(dlg.getByRole("radiogroup", { name: /수유량/ })).toHaveCount(0);

  await dlg.getByRole("radio", { name: /분유/ }).click();
  await dlg.getByRole("radio", { name: "120ml" }).click();
  await dlg.getByRole("button", { name: "수유 기록 저장" }).click();

  await expect.poll(async () => (await inserted(page, "feeding")).length).toBe(1);
  const d = (await inserted(page, "feeding"))[0]!;
  expect(d).toMatchObject({ kind: "formula", side: null, amount: 120, durationMin: null });
  await expect(dlg).toHaveCount(0);
});

test("4) 직수는 쪽을 골라 저장하고, 양은 비어 있다", async ({ page }) => {
  await bornHome(page);
  await page.getByRole("button", { name: "수유", exact: true }).click();
  const dlg = page.getByRole("dialog", { name: /수유 \(지금\)/ });
  await dlg.getByRole("radio", { name: "오른쪽" }).click();
  await dlg.getByRole("radio", { name: "15분" }).click();
  await dlg.getByRole("button", { name: "수유 기록 저장" }).click();
  await expect.poll(async () => (await inserted(page, "feeding")).length).toBe(1);
  expect((await inserted(page, "feeding"))[0]).toMatchObject({ kind: "breast", side: "right", amount: null, durationMin: 15 });
});

test("5) 유축: 양을 직접 적어 저장한다", async ({ page }) => {
  await bornHome(page);
  await page.getByRole("button", { name: "유축", exact: true }).click();
  const dlg = page.getByRole("dialog", { name: /유축 \(지금\)/ });
  await expect(dlg).toBeVisible();
  await dlg.getByRole("radio", { name: "왼쪽" }).click();
  await dlg.getByRole("spinbutton", { name: "유축량 직접 입력" }).fill("75");
  await dlg.getByRole("button", { name: "유축 기록 저장" }).click();
  await expect.poll(async () => (await inserted(page, "pump")).length).toBe(1);
  expect((await inserted(page, "pump"))[0]).toMatchObject({ side: "left", amount: 75 });
});

test("5-2) 유축: 걸린 분을 고르면 시작 시각으로 저장한다", async ({ page }) => {
  await bornHome(page);
  await page.getByRole("button", { name: "유축", exact: true }).click();
  const dlg = page.getByRole("dialog", { name: /유축 \(지금\)/ });
  await dlg.getByRole("radio", { name: "15분" }).click();
  const before = Date.now();
  await dlg.getByRole("button", { name: "유축 기록 저장" }).click();
  await expect.poll(async () => (await inserted(page, "pump")).length).toBe(1);
  const call = (await calls(page)).find((c) => c.op === "insert" && c.t === "records" && c.row?.type === "pump");
  const lag = before - new Date(String((call!.row as { at?: string }).at)).getTime();
  expect(lag).toBeGreaterThan(14 * 60000);
  expect(lag).toBeLessThan(16 * 60000);
});

test("6) 소변·대변·메모·전체기록 버튼은 그대로 있다", async ({ page }) => {
  await bornHome(page);
  for (const n of ["소변", "대변", "수유반복", "메모", "전체기록"]) {
    await expect(page.getByRole("button", { name: n, exact: true })).toBeVisible();
  }
  await page.getByRole("button", { name: "전체기록", exact: true }).click();
  await expect(page.getByRole("tablist", { name: "육아 기록 종류" })).toBeVisible();
});

test("직수와 모유는 다른 것: 모유(짜 둔 것)는 쪽 없이 양을 적어 저장한다", async ({ page }) => {
  await bornHome(page);
  await page.getByRole("button", { name: "수유", exact: true }).click();
  const dlg = page.getByRole("dialog", { name: /수유 \(지금\)/ });
  await dlg.getByRole("radio", { name: /모유/ }).click();
  await expect(dlg.getByRole("radiogroup", { name: "수유 위치" })).toHaveCount(0);
  await dlg.getByRole("radio", { name: "60ml" }).click();
  await dlg.getByRole("button", { name: "수유 기록 저장" }).click();
  await expect.poll(async () => (await inserted(page, "feeding")).length).toBe(1);
  expect((await inserted(page, "feeding"))[0]).toMatchObject({ kind: "expressed", side: null, amount: 60 });
});
