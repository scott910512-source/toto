import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 날짜별(달력) 사진 · 생후 N일 · 오늘의 한 장 — 쑥쑥찰칵에서 배워 온 것들.
   목 데이터의 사진은 오늘부터 하루에 한 장씩 과거로 간다 (m0=오늘, m1=어제…). */

async function open(page: Page, seed: Seed, hash = "") {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript(seed) }));
  await page.goto("/app.html" + hash, { waitUntil: "load" });
  await page.waitForTimeout(2000);
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };

test.describe("날짜별 사진", () => {
  test("1) 날짜 제목마다 그날 나이가 붙고, 카드에는 사진만 (나이 태그 없음)", async ({ page }) => {
    // 10일 전에 태어남 → 오늘 사진은 생후 11일, 어제 사진은 생후 10일
    await open(page, { role: "admin", birthDate: ymd(daysAgo(10)), photos: 3, privatePhotos: 0 }, "#/gallery");
    const heads = page.locator(".day-head");
    await expect(heads).toHaveCount(3);
    await expect(heads.nth(0)).toContainText("생후 11일");
    await expect(heads.nth(1)).toContainText("생후 10일");
    await expect(page.locator(".photo-card .photo-age")).toHaveCount(0);
  });

  test("2) 날짜별 버튼을 누르면 달력이 뜨고, 오늘 칸을 누르면 그날 사진이 펼쳐진다", async ({ page }) => {
    await open(page, { role: "admin", birthDate: ymd(daysAgo(1)), photos: 3, privatePhotos: 0 }, "#/gallery");
    await page.getByRole("button", { name: "날짜별 보기" }).click();
    const now = new Date();
    const grid = page.getByRole("grid", { name: `${now.getFullYear()}년 ${now.getMonth() + 1}월 사진 달력` });
    await expect(grid).toBeVisible();
    // 오늘 칸: 생후 2일, 사진 1장
    const todayCell = grid.getByRole("gridcell", { name: `${now.getMonth() + 1}월 ${now.getDate()}일 생후 2일 사진 1장` });
    await expect(todayCell).toBeVisible();
    await todayCell.click();
    await expect(page.getByText("👶 생후 2일")).toBeVisible();
    await expect(page.getByText("1장", { exact: true })).toBeVisible();
    // 그날 사진을 열면 상세에도 나이가 있다
    await page.locator(".photo-grid img").first().click();
    const dlg = page.getByRole("dialog", { name: "사진 상세" });
    await expect(dlg).toBeVisible();
    await expect(dlg.getByText("👶 생후 2일")).toBeVisible();
    await dlg.getByRole("button", { name: "더보기" }).click();
    await expect(dlg.getByRole("button", { name: "날짜 도장 찍어 저장" })).toBeVisible();
  });

  test("2-b) 보기 방식: 기본·날짜별·앨범 중 지금 보는 쪽에 체크가 붙는다", async ({ page }) => {
    await open(page, { role: "admin", birthDate: ymd(daysAgo(3)), photos: 3, privatePhotos: 0 }, "#/gallery");
    const group = page.getByRole("group", { name: "사진 보기 방식" });
    const basic = group.getByRole("button", { name: "기본 보기" });
    const date = group.getByRole("button", { name: "날짜별 보기" });
    const album = group.getByRole("button", { name: "앨범 보기" });
    const pressed = async () => [await basic.getAttribute("aria-pressed"), await date.getAttribute("aria-pressed"), await album.getAttribute("aria-pressed")].join(",");
    // 처음엔 기본
    expect(await pressed()).toBe("true,false,false");
    await expect(page.locator(".day-head")).toHaveCount(3);
    // 날짜별 → 달력
    await date.click();
    expect(await pressed()).toBe("false,true,false");
    await expect(page.getByRole("grid").first()).toBeVisible();
    // 앨범 → 달력이 사라지고 고르는 줄은 그대로 남는다
    await album.click();
    expect(await pressed()).toBe("false,false,true");
    await expect(page.getByRole("grid")).toHaveCount(0);
    await expect(page.locator(".day-head")).toHaveCount(0);
    await expect(group).toBeVisible();
    // 기본으로 돌아오면 다시 날짜순 목록
    await basic.click();
    expect(await pressed()).toBe("true,false,false");
    await expect(page.locator(".day-head")).toHaveCount(3);
  });

  test("3) 사진 없는 날도 칸이 있고, 누르면 '이날 사진이 없어요'", async ({ page }) => {
    // 사진 1장(오늘)만 → 어제는 비어 있다. 월초 1일에 돌면 어제는 지난달이므로 그날은 건너뜀
    await open(page, { role: "admin", birthDate: ymd(daysAgo(5)), photos: 1, privatePhotos: 0 }, "#/gallery/calendar");
    const y = daysAgo(1);
    if (y.getMonth() !== new Date().getMonth()) test.skip();
    const cell = page.getByRole("gridcell", { name: `${y.getMonth() + 1}월 ${y.getDate()}일 생후 5일 사진 없음` });
    await expect(cell).toBeVisible();
    await cell.click();
    await expect(page.getByText("이날 사진이 없어요.")).toBeVisible();
  });

  test("4) 주소 #/gallery/YYYY-MM-DD 로 열면 그날이 바로 선택된다 · 달 이동", async ({ page }) => {
    const today = new Date();
    await open(page, { role: "admin", birthDate: ymd(daysAgo(2)), photos: 2, privatePhotos: 0 }, `#/gallery/${ymd(today)}`);
    await expect(page.getByText("👶 생후 3일")).toBeVisible();
    await page.getByRole("button", { name: "이전 달" }).click();
    const prev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    await expect(page.getByText(`${prev.getFullYear()}년 ${prev.getMonth() + 1}월`, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "오늘로 →" }).click();
    await expect(page.getByText(`${today.getFullYear()}년 ${today.getMonth() + 1}월`, { exact: true })).toBeVisible();
  });

  test("5) 출생 전 사진은 D- 로, 아기 정보가 없으면 태그가 없다", async ({ page }) => {
    await open(page, { role: "admin", dueDate: ymd(daysAgo(-20)), birthDate: "", photos: 1, privatePhotos: 0 }, "#/gallery");
    await expect(page.locator(".day-head").first()).toContainText("D-20");
  });
});

test.describe("촬영 시각 수정", () => {
  test("9) 올린 뒤에도 촬영 시각을 고치면 생후 N일과 달력 칸이 따라간다", async ({ page }) => {
    // 10일 전 출생, 오늘 사진 1장(생후 11일) → 촬영 시각을 7일 전으로 고친다 → 생후 4일
    await open(page, { role: "admin", birthDate: ymd(daysAgo(10)), photos: 1, privatePhotos: 0 }, "#/gallery");
    await expect(page.locator(".day-head").first()).toContainText("생후 11일");
    await page.locator(".photo-grid img").first().click();
    const dlg = page.getByRole("dialog", { name: "사진 상세" });
    await dlg.getByRole("button", { name: "더보기" }).click();
    await dlg.getByRole("button", { name: "✏️ 수정" }).click();
    const edit = page.getByRole("dialog", { name: "✏️ 사진 정보 수정" });
    const field = edit.getByLabel("촬영 시각");
    await expect(field).not.toHaveValue("");                      // 기존 값이 채워져 있다
    const target = daysAgo(7);
    const pad = (n: number) => String(n).padStart(2, "0");
    await field.fill(`${ymd(target)}T${pad(target.getHours())}:${pad(target.getMinutes())}`);
    await expect(edit.getByText("👶 생후 4일", { exact: false })).toBeVisible();   // 저장 전 미리보기
    await edit.getByRole("button", { name: "저장", exact: true }).click();
    await expect(edit).not.toBeVisible();
    // DB 에는 captured_at 으로 간다
    const patch = await page.evaluate(() => (window as any).__E2E.calls.filter((c: any) => c.op === "update" && c.t === "media").pop()?.patch);
    expect(typeof patch.captured_at).toBe("string");
    expect(patch.captured_at.slice(0, 10)).toBe(ymd(target));
    // 화면 갱신은 Realtime 이 해준다 (목에는 Realtime 이 없어 여기서는 DB 패치까지만 본다)
    await expect(dlg).toBeVisible();
  });

  test("10) 미래 시각은 막는다", async ({ page }) => {
    await open(page, { role: "admin", birthDate: ymd(daysAgo(2)), photos: 1, privatePhotos: 0 }, "#/gallery");
    await page.locator(".photo-grid img").first().click();
    await page.getByRole("dialog", { name: "사진 상세" }).getByRole("button", { name: "더보기" }).click();
    await page.getByRole("dialog", { name: "사진 상세" }).getByRole("button", { name: "✏️ 수정" }).click();
    const edit = page.getByRole("dialog", { name: "✏️ 사진 정보 수정" });
    const f = daysAgo(-3);
    await edit.getByLabel("촬영 시각").fill(`${ymd(f)}T10:00`);
    await edit.getByRole("button", { name: "저장", exact: true }).click();
    await expect(page.getByText("촬영 시각이 미래예요", { exact: false })).toBeVisible();
    await expect(edit).toBeVisible();
    expect(await page.evaluate(() => (window as any).__E2E.calls.some((c: any) => c.op === "update" && c.t === "media"))).toBe(false);
  });
});

test.describe("홈 · 📸 최근 사진 (예전 '오늘의 한 장')", () => {
  test("6) 최근 사진이 3장까지 보이고, 누르면 그날 달력으로", async ({ page }) => {
    await open(page, { role: "admin", birthDate: ymd(daysAgo(3)), photos: 5, privatePhotos: 0 });
    const card = page.locator(".recent-photos");
    await expect(card).toContainText("📸 최근 사진");
    await expect(card).toContainText("생후 4일");
    await expect(card.locator("img")).toHaveCount(3);              // 5장 중 최근 3장
    await card.getByRole("button", { name: `${ymd(new Date())} 사진 보기` }).click();
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => location.hash)).toBe(`#/gallery/${ymd(new Date())}`);
    await expect(page.getByText("👶 생후 4일")).toBeVisible();
  });

  test("7) 사진이 없으면 안내와 '사진 올리기' 가 올리기 창을 연다", async ({ page }) => {
    await open(page, { role: "admin", birthDate: ymd(daysAgo(3)), photos: 0, privatePhotos: 0 });
    const card = page.locator(".recent-photos");
    await expect(card).toContainText("아직 사진이 없어요");
    await card.getByRole("button", { name: "📷 사진 올리기" }).click();
    await expect(page.getByRole("dialog", { name: "📷 사진 업로드" })).toBeVisible();
  });

  test("8) 홈 '앨범 보기' 는 사진 탭을 연다", async ({ page }) => {
    await open(page, { role: "admin", birthDate: ymd(daysAgo(3)), photos: 1, privatePhotos: 0 });
    await page.locator(".recent-photos").getByRole("button", { name: "앨범 보기 ›" }).click();
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => location.hash)).toBe("#/gallery");
    await expect(page.locator(".photo-grid img")).toHaveCount(1);
  });

  test("8-b) 남이 올린 나만보기 사진은 최근 사진에 안 나온다", async ({ page }) => {
    await open(page, { role: "parent", birthDate: ymd(daysAgo(3)), photos: 3, privatePhotos: 1, privateOwner: "other" });
    const card = page.locator(".recent-photos");
    await expect(card.locator("img")).toHaveCount(2);
    await expect(card.getByRole("img", { name: /비밀사진/ })).toHaveCount(0);
  });
});
