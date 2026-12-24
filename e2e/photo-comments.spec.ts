import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 💬 사진 댓글 (006 12장). 누가 볼 수 있고 쓸 수 있는지는 DB 가 막는다 (tools/sql-verify.sh).
   여기선 화면 흐름: 보기 · 쓰기 · 지우기 · 표가 없을 때 숨기기 */

const OTHER = "22222222-2222-2222-2222-222222222222";
const OLD = [
  { id: "c1", media_id: "m0", family_id: "fam-1", user_id: OTHER, author_name: "할머니", body: "아이고 예뻐라", created_at: new Date(Date.now() - 3600_000).toISOString() },
];

async function openPhoto(page: Page, seed: Seed) {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ albumReady: true, photos: 2, privatePhotos: 0, ...seed }) }));
  await page.goto("/app.html#/gallery", { waitUntil: "load" });
  await expect(page.locator("nav")).toBeVisible({ timeout: 20_000 });
  await page.locator('button[aria-label$="사진 열기"]').first().click();
  const d = page.getByRole("dialog", { name: "사진 상세" });
  // 댓글은 접힌 채로 시작 — 펼치는 줄이 있으면 펼친다 (v9.2)
  await d.getByRole("button", { name: "사진 정보" }).waitFor();
  const t = d.locator(".detail-cmt-toggle");
  if (await t.count()) await t.click();
  return d;
}

test("1) 댓글을 보고, 남긴다 (Enter 로도)", async ({ page }) => {
  const d = await openPhoto(page, { role: "family", mediaComments: OLD });
  const box = d.locator(".photo-comments");
  await expect(box).toContainText("💬 댓글 1");
  await expect(box).toContainText("할머니");
  await expect(box).toContainText("아이고 예뻐라");
  await box.getByLabel("댓글 내용").fill("또또 안녕!");
  await box.getByLabel("댓글 내용").press("Enter");
  await expect(box).toContainText("💬 댓글 2");
  await expect(box.locator(".comment-item").last()).toContainText("또또 안녕!");
  const ins = await page.evaluate(() => (window as any).__E2E.calls.filter((c: any) => c.op === "insert" && c.t === "media_comments").map((c: any) => c.row));
  // 앱은 사진과 내용만 보낸다 — 쓴 사람·이름은 DB 가 채운다
  expect(Object.keys(ins[0]).sort()).toEqual(["author_name", "body", "created_at", "family_id", "id", "media_id", "user_id"].sort());
  const sent = await page.evaluate(() => (window as any).__E2E.calls.filter((c: any) => c.op === "insert" && c.t === "media_comments").length);
  expect(sent).toBe(1);
});

test("2) 내 댓글만 지울 수 있다 (관람자)", async ({ page }) => {
  const d = await openPhoto(page, { role: "family", mediaComments: OLD });
  const box = d.locator(".photo-comments");
  await expect(box.getByRole("button", { name: "할머니의 댓글 지우기" })).toHaveCount(0);
  await box.getByLabel("댓글 내용").fill("내가 쓴 것");
  await box.getByRole("button", { name: "등록" }).click();
  await box.getByRole("button", { name: "아부지요의 댓글 지우기" }).click();
  await page.getByRole("dialog", { name: "확인" }).getByRole("button", { name: "삭제" }).click();
  await expect(box).toContainText("💬 댓글 1");
  await expect(box).not.toContainText("내가 쓴 것");
});

test("3) 관리자는 남의 댓글도 지운다", async ({ page }) => {
  const d = await openPhoto(page, { role: "admin", mediaComments: OLD });
  const box = d.locator(".photo-comments");
  await box.getByRole("button", { name: "할머니의 댓글 지우기" }).click();
  await page.getByRole("dialog", { name: "확인" }).getByRole("button", { name: "삭제" }).click();
  await expect(box).toContainText("첫 댓글을 남겨 보세요");
});

test("4) 빈 칸이면 등록이 눌리지 않는다", async ({ page }) => {
  const d = await openPhoto(page, { role: "family" });
  await expect(d.locator(".photo-comments").getByRole("button", { name: "등록" })).toBeDisabled();
});

test("5) DB 에 댓글 표가 없으면(006 재실행 전) 댓글 칸을 숨긴다", async ({ page }) => {
  const d = await openPhoto(page, { role: "admin", comments: false });
  await d.getByRole("button", { name: "사진 정보" }).click();
  await expect(d.getByText("공개 범위", { exact: false })).toBeVisible();
  await expect(d.locator(".detail-cmt-toggle")).toHaveCount(0);
  await expect(d.locator(".photo-comments")).toHaveCount(0);
});

/* m0 의 댓글만 늦게 도착하게 — 느린 인터넷에서 사진을 빨리 넘길 때 */
const SLOW = `;(() => { const make = window.supabase.createClient;
  window.supabase.createClient = (...a) => { const c = make(...a), from = c.from.bind(c);
    c.from = (t) => { const q = from(t); if (t !== "media_comments") return q;
      const eq = q.eq, then = q.then; let slow = false;
      q.eq = function (k, v) { if (k === "media_id" && v === "m0") slow = true; return eq.call(this, k, v); };
      q.then = function (ok, no) { return slow ? new Promise((z) => setTimeout(z, 700)).then(() => then.call(this, ok, no)) : then.call(this, ok, no); };
      return q; };
    return c; }; })();`;

test("6) 사진을 빨리 넘겨도 앞 사진의 댓글이 다음 사진에 붙지 않는다", async ({ page }) => {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: stubScript({ albumReady: true, photos: 2, privatePhotos: 0, role: "family", mediaComments: OLD }) + SLOW }));
  await page.goto("/app.html#/gallery", { waitUntil: "load" });
  await page.locator('button[aria-label$="사진 열기"]').first().click({ timeout: 20_000 });
  const d = page.getByRole("dialog", { name: "사진 상세" });
  await d.locator(".detail-cmt-toggle").click();
  await expect(d.getByText("아이고 예뻐라")).toBeVisible();          // 느려도 제 사진에는 나온다
  const next = d.getByRole("button", { name: "다음 사진" }), prev = d.getByRole("button", { name: "이전 사진" });
  await next.click();
  await prev.click();                                             // 댓글 있는 사진 (늦게 온다)
  await next.click();                                             // 바로 다음 사진
  await page.waitForTimeout(1200);
  await expect(next).toBeDisabled();
  if (await d.locator(".photo-comments").count() === 0) await d.locator(".detail-cmt-toggle").click();
  await expect(d.getByText("첫 댓글을 남겨 보세요")).toBeVisible();
  await expect(d.getByText("아이고 예뻐라")).toHaveCount(0);
});

test("7) 친척에게는 누가 내 댓글을 보는지 알려 주고, 관리자에게는 안 보인다", async ({ page, context }) => {
  const d = await openPhoto(page, { role: "family", mediaComments: [] });
  await expect(d.locator(".cmt-who")).toBeVisible();
  const p2 = await context.newPage();
  const d2 = await openPhoto(p2, { role: "admin", mediaComments: [] });
  await expect(d2.locator(".photo-comments")).toBeVisible();
  await expect(d2.locator(".cmt-who")).toHaveCount(0);
});

/* ↩️ 답글 · ❤️ 누른 사람 (v9.21) */
const at = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const row = (id: string, name: string, body: string, min: number, reply_to: string | null = null) =>
  ({ id, media_id: "m0", family_id: "fam-1", user_id: OTHER, author_name: name, body, created_at: at(min), reply_to });

test("8) 답글은 원래 댓글 바로 밑에 붙고, 어느 댓글인지 같이 보낸다", async ({ page }) => {
  const d = await openPhoto(page, { role: "admin", mediaComments: [row("c1", "이모", "귀여워", 50), row("c2", "할머니", "예뻐라", 40)] });
  const box = d.locator(".photo-comments");
  await box.getByRole("button", { name: "이모님에게 답글 쓰기" }).click();
  await expect(box.locator(".reply-to")).toContainText("이모님에게 답글 · 그분과 엄마·아빠만 봐요");
  await box.getByLabel("댓글 내용").fill("고마워 이모");
  await box.getByRole("button", { name: "등록" }).click();
  await expect(box.locator(".comment-item")).toHaveCount(3);
  await expect(box.locator(".comment-item").nth(1)).toContainText("고마워 이모");     // 할머니 댓글보다 위
  await expect(box.locator(".comment-item").nth(1)).toHaveClass(/comment-reply/);
  await expect(box.locator(".reply-to")).toHaveCount(0);
  await box.getByLabel("댓글 내용").fill("그냥 댓글");
  await box.getByRole("button", { name: "등록" }).click();
  await expect(box.locator(".comment-item")).toHaveCount(4);
  const ins = await page.evaluate(() => (window as any).__E2E.calls.filter((c: any) => c.op === "insert" && c.t === "media_comments").map((c: any) => c.row.reply_to ?? null));
  expect(ins).toEqual(["c1", null]);
});

test("9) 답글 취소 · 답글의 답글 · 원래 댓글이 안 보이는 답글도 화면이 멀쩡하다", async ({ page }) => {
  const d = await openPhoto(page, { role: "family", mediaComments: [row("c1", "아빠", "안녕", 50), row("c2", "이모", "네", 40, "c1"), row("c3", "아빠", "그래", 30, "c2"), row("c4", "엄마", "혼자", 20, "gone")] });
  const items = d.locator(".comment-item");
  await expect(items).toHaveCount(4);
  await expect(items.nth(2)).toContainText("아빠 → 이모");
  await expect(items.nth(3)).toContainText("혼자");
  await d.getByRole("button", { name: "엄마님에게 답글 쓰기" }).click();
  await d.getByRole("button", { name: "답글 취소" }).click();
  await expect(d.locator(".cmt-who")).toBeVisible();
});

test("10) 답글이 달린 댓글을 지울 때는 답글도 지워진다고 알린다", async ({ page }) => {
  const d = await openPhoto(page, { role: "admin", mediaComments: [row("c1", "이모", "귀여워", 50), row("c2", "아빠", "네", 40, "c1")] });
  await d.getByRole("button", { name: "이모의 댓글 지우기" }).click();
  await expect(page.getByRole("dialog", { name: "확인" })).toContainText("답글 1개도 함께 지워져요");
});

for (const role of ["admin", "family"] as const) {
  test(`11) 좋아요 누른 사람 이름 — ${role}`, async ({ page }) => {
    const d = await openPhoto(page, { role, likeNames: ["이모", "할머니"], mediaPatch: { m0: { liked_by: [OTHER, "33333333-3333-3333-3333-333333333333"] } } });
    if (role === "admin") await expect(d.locator(".photo-likers")).toHaveText("❤️ 이모 · 할머니");
    else { await page.waitForTimeout(1200); await expect(d.locator(".photo-likers")).toHaveCount(0); }
  });
}
