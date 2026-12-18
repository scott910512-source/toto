import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 🐣 태어났어요 — 출생일·시각을 아기 정보에 넣는 길.

   왜: 또또가 태어난 날(2026-12-08) 다이어리의 "세상에 온 날" 에 적었는데
   D-day 가 그대로였다. 홈과 D-day 는 아기 정보의 출생일로만 바뀌는데, 그
   칸은 더보기 깊숙이 있었다. 이제 출산 전 홈 맨 위 버튼 하나로 날짜+시각을
   넣고, 다이어리에 먼저 적어도 출생일이 따라 들어간다. */

type Call = { op: string; t?: string; patch?: Record<string, unknown>; row?: Record<string, unknown> };

async function boot(page: Page, seed: Seed = {}, hash = "") {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript(seed) }));
  await page.goto("/app.html" + hash, { waitUntil: "load" });
  await expect(page.locator("nav")).toBeVisible({ timeout: 20_000 });
}
const calls = (page: Page) => page.evaluate(() => (window as any).__E2E.calls as Call[]);
const familyPatch = async (page: Page) =>
  (await calls(page)).filter((c) => c.op === "update" && c.t === "families").map((c) => (c.patch as { baby: Record<string, unknown> }).baby);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

test("1) 출산 전 홈 맨 위에 '태어났어요' 버튼 — 오늘 날짜·지금 시각이 미리 들어 있고, 저장하면 아기 정보에 들어간다", async ({ page }) => {
  await boot(page, { birthDate: "" });
  await expect(page.getByText(/^D-\d+$/)).toBeVisible();
  await page.getByRole("button", { name: /태어났어요/ }).click();
  const dlg = page.getByRole("dialog", { name: /태어났어요/ });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByLabel("출생일")).toHaveValue(today());
  await expect(dlg.getByLabel(/출생 시각/)).toHaveValue(/^\d{2}:\d{2}$/);

  await dlg.getByLabel(/출생 시각/).fill("03:20");
  await dlg.getByRole("button", { name: /출생 기록 저장/ }).click();

  await expect.poll(async () => (await familyPatch(page)).length).toBe(1);
  expect((await familyPatch(page))[0]).toMatchObject({ birthDate: today(), birthTime: "03:20" });
  // 다이어리 "세상에 온 날" 이 비어 있었으니 같은 시각으로 함께 적힌다
  const ms = (await calls(page)).filter((c) => c.op === "insert" && c.t === "records" && c.row?.type === "milestone");
  expect(ms).toHaveLength(1);
  expect((ms[0]!.row!.data as Record<string, unknown>).slot).toBe("born");
  await expect(dlg).toHaveCount(0);
  await expect(page.getByText(/태어난 걸 축하해요/)).toBeVisible();
});

test("2) 미래 날짜는 막는다 (예정일을 출생일 칸에 넣는 실수)", async ({ page }) => {
  await boot(page, { birthDate: "" });
  await page.getByRole("button", { name: /태어났어요/ }).click();
  const dlg = page.getByRole("dialog", { name: /태어났어요/ });
  await dlg.getByLabel("출생일").fill("2099-01-01");
  await dlg.getByRole("button", { name: /출생 기록 저장/ }).click();
  await expect(dlg.getByRole("alert")).toContainText("오늘보다 뒤");
  expect(await familyPatch(page)).toHaveLength(0);
});

test("3) 관리자가 아니면 버튼 대신 안내만 보인다", async ({ page }) => {
  await boot(page, { birthDate: "", role: "parent" });   // family 는 갤러리만 보는 앱이라 홈이 없다
  await expect(page.getByText(/^D-\d+$/)).toBeVisible();
  await expect(page.getByRole("button", { name: /태어났어요/ })).toHaveCount(0);
  await expect(page.getByText(/관리자\(엄마·아빠\)가 출생일을 넣어요/)).toBeVisible();
});

test("4) 다이어리 '세상에 온 날' 을 먼저 적어도 출생일·시각이 아기 정보에 따라 들어간다", async ({ page }) => {
  await boot(page, { birthDate: "" }, "#/records/milestone");
  await page.getByRole("button", { name: /세상에 온 날/ }).first().click();
  const dlg = page.getByRole("dialog", { name: /세상에 온 날/ });
  await expect(dlg).toBeVisible();
  await dlg.getByLabel("날짜").fill("2026-12-08T03:20");
  await dlg.getByRole("button", { name: /다이어리에 담기/ }).click();

  await expect.poll(async () => (await familyPatch(page)).length).toBe(1);
  expect((await familyPatch(page))[0]).toMatchObject({ birthDate: "2026-12-08", birthTime: "03:20" });
  await expect(page.getByText(/출생일·시각도 아기 정보에 넣었어요/)).toBeVisible();
});

test("5) 출생일이 이미 있으면 다이어리는 아기 정보를 건드리지 않는다", async ({ page }) => {
  await boot(page, { birthDate: "2026-12-01", birthTime: "10:00" }, "#/records/milestone");
  await page.getByRole("button", { name: /세상에 온 날/ }).first().click();
  const dlg = page.getByRole("dialog", { name: /세상에 온 날/ });
  await dlg.getByRole("button", { name: /다이어리에 담기/ }).click();
  await expect(dlg).toHaveCount(0);
  expect(await familyPatch(page)).toHaveLength(0);
});

test("6) 출산 후 홈에 출생일·시각이 보이고, 첫 이틀은 '태어난 지 N시간' 도 보인다", async ({ page }) => {
  const d = new Date(Date.now() - 5 * 3600000 - 25 * 60000);   // 5시간 25분 전
  const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  await boot(page, { birthDate: ymd, birthTime: hm });
  await expect(page.getByText("빠른 입력")).toBeVisible();
  await expect(page.getByText(/태어난 지 5시간 2[456]분/)).toBeVisible();
  await expect(page.getByText(/🐣 \d{4}\.\d{2}\.\d{2} .+ 출생/)).toBeVisible();
});

test("7) 더보기 → 아기 정보에 출생 시각 칸이 있고 저장에 함께 실린다", async ({ page }) => {
  await boot(page, { birthDate: "2026-12-08" }, "#/more/baby");
  const time = page.getByLabel(/출생 시각/);
  await expect(time).toBeVisible();
  await time.fill("03:20");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect.poll(async () => (await familyPatch(page)).length).toBe(1);
  expect((await familyPatch(page))[0]).toMatchObject({ birthDate: "2026-12-08", birthTime: "03:20" });
});

test("8) 태어났어요 창에서 몸무게·키·머리둘레를 넣으면 그 시각의 성장 기록으로 들어간다", async ({ page }) => {
  await boot(page, { birthDate: "" });
  await page.getByRole("button", { name: /태어났어요/ }).click();
  const dlg = page.getByRole("dialog", { name: /태어났어요/ });
  await expect(dlg.getByLabel("출생일")).toHaveValue(today());   // 미리 채우기가 끝난 뒤에 입력한다
  await dlg.getByLabel(/출생 시각/).fill("03:20");
  // WebKit 은 창이 열린 직후 입력이 지워질 때가 있어, 값이 남을 때까지 다시 넣는다
  for (const [label, v] of [["몸무게 (kg)", "3.24"], ["키 (cm)", "50.5"]] as const) {
    const el = dlg.getByLabel(label);
    await expect(async () => {
      await el.fill(v);
      await expect(el).toHaveValue(v, { timeout: 1000 });
    }).toPass({ timeout: 10_000 });
  }
  await dlg.getByRole("button", { name: /출생 기록 저장/ }).click();
  await expect.poll(async () => (await familyPatch(page)).length).toBe(1);
  const g = (await calls(page)).filter((c) => c.op === "insert" && c.t === "records" && c.row?.type === "growth");
  expect(g).toHaveLength(1);
  expect(g[0]!.row!.data).toMatchObject({ weight: 3.24, height: 50.5, head: null });
  expect(String(g[0]!.row!.at)).toContain(today());
});

test("9) 몸무게 단위를 틀리면(g 로 적음) 저장하지 않고 알려준다", async ({ page }) => {
  await boot(page, { birthDate: "" });
  await page.getByRole("button", { name: /태어났어요/ }).click();
  const dlg = page.getByRole("dialog", { name: /태어났어요/ });
  // 창이 열리며 날짜·시각을 미리 채우는 중에 입력하면 지워질 수 있다 (WebKit 에서 가끔) — 채워진 뒤에 넣는다
  await expect(dlg.getByLabel("출생일")).toHaveValue(today());
  // WebKit 은 미리 채우기와 겹치면 입력이 지워질 때가 있어, 값이 남을 때까지 다시 넣는다
  const w = dlg.getByLabel("몸무게 (kg)");
  await expect(async () => {
    await w.fill("3240");
    await expect(w).toHaveValue("3240", { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await dlg.getByRole("button", { name: /출생 기록 저장/ }).click();
  await expect(dlg.getByRole("alert")).toContainText("몸무게가 이상해요");
  expect(await familyPatch(page)).toHaveLength(0);
});

test("10) 출산 후 홈: 출생 측정값이 없으면 '적기' 버튼, 적으면 홈에 보인다", async ({ page }) => {
  await boot(page, { birthDate: today(), birthTime: "03:20" });
  await expect(page.getByText("빠른 입력")).toBeVisible();
  await page.getByRole("button", { name: /출생 몸무게·키 적기/ }).click();
  const dlg = page.getByRole("dialog", { name: /태어났어요/ });
  await expect(dlg.getByLabel("출생일")).toHaveValue(today());   // 이미 넣은 날짜·시각이 채워져 있다
  await expect(dlg.getByLabel(/출생 시각/)).toHaveValue("03:20");
  await dlg.getByLabel("몸무게 (kg)").fill("3.2");
  await dlg.getByRole("button", { name: /출생 기록 저장/ }).click();
  await expect(dlg).toHaveCount(0);
  const g = (await calls(page)).filter((c) => c.op === "insert" && c.t === "records" && c.row?.type === "growth");
  expect(g).toHaveLength(1);
});
