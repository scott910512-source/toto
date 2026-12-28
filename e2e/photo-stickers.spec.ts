import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 🎀 사진 스티커 (006 v9.27). 누가 보고 붙이고 뗄 수 있는지, 3개 제한은 DB 가 막는다
   (media_sticker_guard). 여기선 화면 흐름: 붙이기 · 모두에게 보이기 · 옮기기 · 크기 · 떼기 ·
   4개째의 장난 결제 창 · 가족 스티커 · 표가 없을 때 숨기기 */

const ME = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";
const at = (n: number) => new Date(Date.now() - (10 - n) * 60_000).toISOString();
const stk = (id: string, user: string, sticker: string, x = 0.5, y = 0.5, name = "아부지요") =>
  ({ id, media_id: "m0", family_id: "fam-1", user_id: user, author_name: name, sticker, x, y, size: 0.22, rot: 0, created_at: at(Number(id.slice(1)) || 0) });
// 1×1 투명 PNG
const DOT = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

async function openPhoto(page: Page, seed: Seed) {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ albumReady: true, photos: 2, privatePhotos: 0, ...seed }) }));
  await page.goto("/app.html#/gallery", { waitUntil: "load" });
  await expect(page.locator("nav")).toBeVisible({ timeout: 20_000 });
  await page.locator('button[aria-label$="사진 열기"]').first().click();
  const d = page.getByRole("dialog", { name: "사진 상세" });
  await d.getByRole("button", { name: "사진 정보" }).waitFor();
  return d;
}
const calls = (page: Page, op: string, t: string) =>
  page.evaluate(([o, tb]) => (window as any).__E2E.calls.filter((c: any) => c.op === o && c.t === tb), [op, t]);

test("1) 스티커를 붙이면 사진 위에 나타나고, 사진과 그림·자리만 보낸다", async ({ page }) => {
  const d = await openPhoto(page, { role: "family" });
  const btn = d.locator(".detail-stk-btn");
  await expect(btn).toHaveAttribute("aria-label", "스티커 0개 · 붙이기");
  await btn.click();
  const panel = d.locator(".sticker-panel");
  await expect(panel.locator(".sticker-count")).toHaveText("내가 붙인 것 0/3");
  // 관리자가 아니고 가족 스티커도 없으면 '또또' 묶음은 안 보인다
  await expect(panel.getByRole("tab", { name: "또또" })).toHaveCount(0);
  await panel.getByRole("tab", { name: "꾸미기" }).click();
  await panel.getByRole("button", { name: "하트 붙이기" }).click();
  const on = d.locator(".photo-sticker");
  await expect(on).toHaveCount(1);
  await expect(on).toHaveAttribute("data-sticker", "heart");
  await expect(on).toHaveAttribute("src", /vendor\/stickers\/heart\.webp\?v=/);
  await expect(panel.locator(".sticker-count")).toHaveText("내가 붙인 것 1/3");
  await expect(btn).toHaveAttribute("aria-label", "스티커 1개 · 닫기");
  // 그림 파일이 실제로 있다 (깨진 그림이 아니다)
  await expect.poll(() => on.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  const ins = await calls(page, "insert", "media_stickers");
  expect(ins.length).toBe(1);
  expect(ins[0].row).toMatchObject({ media_id: "m0", sticker: "heart", x: 0.5, y: 0.5 });
  // 스티커는 사진(600×800) 안에 놓인다
  const box = await on.boundingBox();
  const layer = await d.locator(".sticker-layer").boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(layer!.x - 1);
  expect(box!.x + box!.width).toBeLessThanOrEqual(layer!.x + layer!.width + 1);
  // 완료를 누르면 판이 닫히고 스티커는 남는다
  await panel.getByRole("button", { name: "완료" }).click();
  await expect(panel).toHaveCount(0);
  await expect(on).toHaveCount(1);
});

test("2) 4개째는 '결제가 필요합니다' — 장난 창만 뜨고 저장하지 않는다", async ({ page }) => {
  const d = await openPhoto(page, { role: "family", mediaStickers: [stk("s1", ME, "heart", 0.3, 0.3), stk("s2", ME, "star", 0.7, 0.3), stk("s3", ME, "carrot", 0.5, 0.7)] });
  await expect(d.locator(".photo-sticker")).toHaveCount(3);
  await d.locator(".detail-stk-btn").click();
  const panel = d.locator(".sticker-panel");
  await expect(panel.locator(".sticker-count")).toHaveText("내가 붙인 것 3/3");
  await panel.getByRole("button", { name: "웃는 말 붙이기" }).click();
  const pay = page.getByRole("dialog", { name: "💳 결제가 필요합니다" });
  await expect(pay).toContainText("3개까지 무료");
  await pay.getByRole("button", { name: "🥕 당근으로 결제" }).click();
  await expect(page.getByText("결제 실패")).toBeVisible();
  await expect(d.locator(".photo-sticker")).toHaveCount(3);
  expect((await calls(page, "insert", "media_stickers")).length).toBe(0);
});

test("3) 남이 붙인 스티커도 보인다. 내 것이 아니면 만질 수 없다 (관람자)", async ({ page }) => {
  const d = await openPhoto(page, { role: "gallery_only", mediaStickers: [stk("s1", OTHER, "crown", 0.5, 0.2, "할머니")] });
  const on = d.locator(".photo-sticker");
  await expect(on).toHaveCount(1);
  await expect(on).toHaveAttribute("alt", "왕관 스티커 · 할머니");
  await expect(on).toHaveAttribute("data-mine", "0");
  // 평소에는 손가락을 받지 않는다 (사진 넘기기가 그대로)
  expect(await on.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
  await d.locator(".detail-stk-btn").click();
  // 붙이기 모드에서도 남의 것은 못 고른다
  expect(await on.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
  // 남이 3개를 붙였어도 나는 3개를 따로 가진다
  await expect(d.locator(".sticker-count")).toHaveText("내가 붙인 것 0/3");
});

test("4) 내 스티커를 끌어 옮기고, 크기를 바꾸고, 뗀다", async ({ page }) => {
  const d = await openPhoto(page, { role: "family", mediaStickers: [stk("s1", ME, "heart", 0.5, 0.5)] });
  const on = d.locator(".photo-sticker");
  await expect(on).toHaveCount(1);
  await d.locator(".detail-stk-btn").click();
  const b0 = (await on.boundingBox())!;
  await page.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2);
  await page.mouse.down();
  await page.mouse.move(b0.x + b0.width / 2 + 40, b0.y + b0.height / 2 - 30, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await calls(page, "update", "media_stickers")).length).toBeGreaterThan(0);
  const b1 = (await on.boundingBox())!;
  expect(b1.x).toBeGreaterThan(b0.x + 20);
  expect(b1.y).toBeLessThan(b0.y - 10);
  const moved = (await page.evaluate(() => (window as any).__E2E.db.media_stickers[0]));
  expect(moved.x).toBeGreaterThan(0.5);
  expect(moved.y).toBeLessThan(0.5);
  expect(moved.x).toBeLessThanOrEqual(1);
  // 크기 — 고른 스티커에만 막대가 보인다
  const range = d.getByLabel("스티커 크기");
  await range.focus();
  for (let i = 0; i < 5; i++) await range.press("ArrowRight");
  await expect.poll(async () => (await page.evaluate(() => (window as any).__E2E.db.media_stickers[0].size))).toBeCloseTo(0.27, 2);
  const b2 = (await on.boundingBox())!;
  expect(b2.width).toBeGreaterThan(b1.width);
  // 떼기
  await d.locator(".sticker-edit").getByRole("button", { name: "떼기" }).click();
  await expect(on).toHaveCount(0);
  expect((await page.evaluate(() => (window as any).__E2E.db.media_stickers.length))).toBe(0);
});

test("5) 관리자는 남의 스티커를 뗄 수 있지만 옮기지는 못한다", async ({ page }) => {
  const d = await openPhoto(page, { role: "admin", mediaStickers: [stk("s1", OTHER, "ribbon", 0.5, 0.5, "이모")] });
  const on = d.locator(".photo-sticker");
  await d.locator(".detail-stk-btn").click();
  expect(await on.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("auto");
  await on.click();
  const edit = d.locator(".sticker-edit");
  await expect(edit).toContainText("이모님이 붙인 스티커예요");
  await expect(d.getByLabel("스티커 크기")).toHaveCount(0);
  await expect(d.getByLabel("스티커 각도")).toHaveCount(0);
  await edit.getByRole("button", { name: "떼기" }).click();
  await expect(on).toHaveCount(0);
  expect((await calls(page, "update", "media_stickers")).length).toBe(0);
});

test("6) 가족 스티커 — 관리자가 올리고, 가족이 붙인다 (그림은 DB 에서 온다)", async ({ page }) => {
  const d = await openPhoto(page, { role: "admin", stickerPack: [{ key: "smile", label: "방긋", mime: "image/png", data: DOT }] });
  await d.locator(".detail-stk-btn").click();
  const panel = d.locator(".sticker-panel");
  // 가족 스티커가 있으면 '또또' 묶음이 맨 앞에 열린다
  await expect(panel.getByRole("tab", { name: "또또" })).toHaveAttribute("aria-selected", "true");
  await panel.getByRole("button", { name: "방긋 붙이기" }).click();
  const on = d.locator(".photo-sticker");
  await expect(on).toHaveAttribute("data-sticker", "fam:smile");
  await expect(on).toHaveAttribute("src", /^data:image\/png;base64,/);
  // 올리기 — 작은 PNG 는 그대로 base64 로 넣는다
  await panel.locator('input[type="file"]').setInputFiles({ name: "Baby Hello.png", mimeType: "image/png", buffer: Buffer.from(DOT, "base64") });
  await expect(page.getByText("가족 스티커 1개를 올렸어요")).toBeVisible();
  const up = await calls(page, "insert", "sticker_pack");
  expect(up.length).toBe(1);
  expect(up[0].row).toMatchObject({ key: "baby_hello", mime: "image/png", data: DOT });
  await expect(panel.locator(".sticker-pick")).toHaveCount(2);
});

test("7) 관람자에게는 올리기 단추가 없다", async ({ page }) => {
  const d = await openPhoto(page, { role: "family", stickerPack: [{ key: "smile", label: "방긋", mime: "image/png", data: DOT }] });
  await d.locator(".detail-stk-btn").click();
  const panel = d.locator(".sticker-panel");
  await expect(panel.getByRole("tab", { name: "또또" })).toHaveAttribute("aria-selected", "true");
  await expect(panel.locator(".sticker-up")).toHaveCount(0);
  await expect(panel.locator(".sticker-manage")).toHaveCount(0);
});

test("8) 스티커 표가 아직 없으면 단추가 안 보인다 (006 을 다시 실행하기 전)", async ({ page }) => {
  const d = await openPhoto(page, { role: "admin", stickers: false });
  await expect(d.locator(".detail-actions")).toBeVisible();
  await expect(d.locator(".detail-stk-btn")).toHaveCount(0);
  await expect(d.locator(".photo-sticker")).toHaveCount(0);
});

test("9) 사진을 앞뒤로 넘겨도 앱이 죽지 않고, 스티커는 제 사진에만 보인다", async ({ page }) => {
  // 큰 사진의 비율을 그릴 때마다 다시 저장하면 끝없이 다시 그려져 죽는다 (React 185) — 실제로 났던 일
  const errs: string[] = [];
  page.on("console", (m) => { if (m.type() === "error" && /React error|Maximum update/.test(m.text())) errs.push(m.text().slice(0, 120)); });
  const d = await openPhoto(page, { role: "family", mediaStickers: [stk("s1", ME, "heart", 0.5, 0.5)] });
  await expect(d.locator(".photo-sticker")).toHaveCount(1);
  const next = d.getByRole("button", { name: "다음 사진" }), prev = d.getByRole("button", { name: "이전 사진" });
  for (let i = 0; i < 3; i++) {
    await next.click();
    await expect(d.getByText(/^2 \/ 2$/)).toBeVisible();
    await expect(d.locator(".photo-sticker")).toHaveCount(0);      // 옆 사진에는 없다
    await prev.click();
    await expect(d.getByText(/^1 \/ 2$/)).toBeVisible();
    await expect(d.locator(".photo-sticker")).toHaveCount(1);
  }
  await expect(d.locator(".detail-actions")).toBeVisible();
  expect(errs).toEqual([]);
});

test("10) 엄마·아빠는 4개째도 결제 창 없이 붙는다", async ({ page }) => {
  const d = await openPhoto(page, { role: "parent", mediaStickers: [stk("s1", ME, "heart", 0.3, 0.3), stk("s2", ME, "star", 0.7, 0.3), stk("s3", ME, "carrot", 0.5, 0.7)] });
  await d.locator(".detail-stk-btn").click();
  await expect(d.locator(".sticker-count")).toHaveText("내가 붙인 것 3개");
  await d.getByRole("button", { name: "웃는 말 붙이기" }).click();
  await expect(d.locator(".photo-sticker")).toHaveCount(4);
  await expect(d.locator(".sticker-count")).toHaveText("내가 붙인 것 4개");
  await expect(page.getByRole("dialog", { name: "💳 결제가 필요합니다" })).toHaveCount(0);
});

test("11) 썸네일에도 같은 자리에 보이고, 붙이고 떼면 바로 바뀐다", async ({ page }) => {
  const d = await openPhoto(page, { role: "admin", stickerPack: [{ key: "smile", label: "방긋", mime: "image/png", data: DOT, created_at: at(1) }],
    mediaStickers: [stk("s1", ME, "heart", 0.5, 0.4), stk("s2", OTHER, "fam:smile", 0.4, 0.5)] });
  const first = page.locator(".photo-card").first(), thumbs = page.locator(".thumb-sticker");
  await expect(thumbs).toHaveCount(2);
  await expect(first.locator(".thumb-sticker")).toHaveCount(2);
  await expect(first.locator('.thumb-sticker[src^="data:image/png"]')).toHaveCount(1);
  // 보이는 자리 = 사진의 (0.5, 0.4)
  const got = await first.evaluate((el) => {
    const im = el.querySelector("button img") as HTMLImageElement, s = el.querySelector('.thumb-sticker[src*="heart"]')!.getBoundingClientRect(), b = im.getBoundingClientRect();
    const r = im.naturalWidth / im.naturalHeight, h = Math.max(b.height, b.width / r);
    return { x: (s.left + s.width / 2 - b.left) / b.width, dy: s.top + s.height / 2 - (b.top + b.height / 2) - (0.4 - 0.5) * h, w: s.width / b.width };
  });
  expect(got.x).toBeCloseTo(0.5, 1); expect(Math.abs(got.dy)).toBeLessThan(2); expect(got.w).toBeCloseTo(0.22, 1);
  // 받은 가족 그림은 기기에 담긴다 (다음엔 다시 안 받는다)
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("totto_sticker_pack") || "{}")).length)).toBe(1);
  // 떼고 붙이면 썸네일도 따라간다. 옆 사진으로 넘겨도 섞이지 않는다
  await d.locator(".detail-stk-btn").click();
  await d.locator('.photo-sticker[data-sticker="heart"]').click();
  await d.locator(".sticker-edit").getByRole("button", { name: "떼기" }).click();
  await expect(thumbs).toHaveCount(1);
  await d.getByRole("button", { name: "다음 사진" }).click();
  await expect(d.getByText(/^2 \/ 2$/)).toBeVisible();
  await page.waitForTimeout(400);
  await expect(first.locator(".thumb-sticker")).toHaveCount(1);
  await expect(thumbs).toHaveCount(1);
});

test("12) 내 스티커를 돌리고 똑바로 되돌린다. 크기를 바꾸고 바로 돌려도 둘 다 저장된다", async ({ page }) => {
  const d = await openPhoto(page, { role: "family", mediaStickers: [stk("s1", ME, "heart", 0.4, 0.4), stk("s2", OTHER, "star", 0.7, 0.7, "이모")] });
  await d.locator(".detail-stk-btn").click();
  const heart = d.locator('.photo-sticker[data-sticker="heart"]');
  await heart.click();
  const set = (label: string, v: string) => d.getByLabel(label).fill(v);
  await set("스티커 크기", "40");
  await set("스티커 각도", "45");
  await expect(heart).toHaveCSS("transform", /matrix\(0\.707/);
  const row = () => page.evaluate(() => { const s = (window as any).__E2E.db.media_stickers.find((x: any) => x.id === "s1"); return [s.size, s.rot]; });
  await expect.poll(row).toEqual([0.4, 45]);
  expect(await calls(page, "update", "media_stickers")).toHaveLength(1);      // 막대를 끄는 동안 여러 번 저장하지 않는다
  // 썸네일도 같이 돌아간다
  await expect(page.locator('.thumb-sticker[src*="heart"]')).toHaveCSS("transform", /matrix\(0\.707/);
  await d.getByRole("button", { name: "똑바로" }).click();
  await expect.poll(row).toEqual([0.4, 0]);
  await expect(d.getByRole("button", { name: "똑바로" })).toBeDisabled();
});
