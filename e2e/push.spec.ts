import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 📣 새 소식 알림 — 기기에서 켜기 · 종류 고르기 · 끄기 · 새 글을 올리면 함수 부르기
   Playwright 는 서비스워커를 막으므로 푸시 구독은 가짜로 흉내 낸다. */

const fakePush = () => {
  let sub: null | { endpoint: string; options: { applicationServerKey: ArrayBuffer }; toJSON: () => unknown; unsubscribe: () => Promise<boolean> } = null;
  const pm = {
    getSubscription: () => Promise.resolve(sub),
    subscribe: (o: { applicationServerKey: Uint8Array }) => {
      const key = o.applicationServerKey;
      sub = {
        endpoint: "https://web.push.apple.com/e2e-device",
        options: { applicationServerKey: key.buffer.slice(key.byteOffset, key.byteOffset + key.byteLength) as ArrayBuffer },
        toJSON: () => ({ endpoint: "https://web.push.apple.com/e2e-device", keys: { p256dh: "BKey".padEnd(87, "x"), auth: "authauthauthauthauth12" } }),
        unsubscribe: () => { sub = null; return Promise.resolve(true); },
      };
      (window as unknown as { __subscribed: number }).__subscribed = ((window as unknown as { __subscribed?: number }).__subscribed || 0) + 1;
      return Promise.resolve(sub);
    },
  };
  // Playwright 의 WebKit 에는 알림 기능이 아예 없다 — 없으면 빈 껍데기를 먼저 만든다
  const w = window as unknown as Record<string, unknown>;
  if (!("PushManager" in window)) w.PushManager = class {};
  if (!("Notification" in window)) w.Notification = class {};
  const fakeReady = { configurable: true, get: () => Promise.resolve({ pushManager: pm }) };
  if ("serviceWorker" in navigator) Object.defineProperty(ServiceWorkerContainer.prototype, "ready", fakeReady);
  else Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: Object.defineProperty(new EventTarget(), "ready", fakeReady) });
  let perm = "default";
  Object.defineProperty(Notification, "permission", { configurable: true, get: () => perm });
  Notification.requestPermission = () => { perm = "granted"; return Promise.resolve("granted" as NotificationPermission); };
};

async function boot(page: Page, seed: Seed, hash = "#/") {
  await page.addInitScript(fakePush);
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript({ albumReady: true, photos: 3, privatePhotos: 0, birthDate: "2026-12-08", ...seed }) }));
  await page.goto("/app.html" + hash, { waitUntil: "load" });
  await expect(page.locator("nav")).toBeVisible({ timeout: 20_000 });
}
const invokes = (page: Page) => page.evaluate(() =>
  (window as unknown as { __E2E: { calls: Array<{ op: string; fn?: string; args?: Record<string, unknown> }> } }).__E2E.calls
    .filter((c) => c.op === "invoke" && c.fn === "toto-push").map((c) => c.args));

test("1) 더보기 → 알림에서 켜고 · 종류를 끄고 · 시험 알림 · 끄기", async ({ page }) => {
  await boot(page, { push: "ok" }, "#/more/push");
  const card = page.locator(".push-card");
  await card.getByRole("button", { name: "🔔 이 기기로 알림 받기" }).click();
  await expect(card.locator(".push-status")).toHaveText("✅ 이 기기로 알림이 와요");
  expect(await page.evaluate(() => (window as unknown as { __subscribed: number }).__subscribed)).toBe(1);
  await card.getByLabel("💬 사진 댓글").uncheck();
  await expect(card.getByLabel("💬 사진 댓글")).not.toBeChecked();
  const subs = await page.evaluate(() => (window as unknown as { __E2E: { pushSubs: Record<string, unknown> } }).__E2E.pushSubs);
  expect(subs["https://web.push.apple.com/e2e-device"]).toEqual({ comment: false });
  await card.getByRole("button", { name: "🔔 시험 알림" }).click();
  await expect(page.getByText("시험 알림을 보냈어요")).toBeVisible();
  await card.getByRole("button", { name: "끄기" }).click();
  await expect(card.getByRole("button", { name: "🔔 이 기기로 알림 받기" })).toBeVisible();
});

test("1-1) 로그아웃하면 이 기기 알림도 꺼진다", async ({ page }) => {
  await boot(page, { push: "ok" }, "#/more/push");
  await page.locator(".push-card").getByRole("button", { name: "🔔 이 기기로 알림 받기" }).click();
  await expect(page.locator(".push-card .push-status")).toHaveText("✅ 이 기기로 알림이 와요");
  await page.getByRole("button", { name: "로그아웃" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "로그아웃" }).click();
  await expect(page.getByText("로그아웃 되었습니다")).toBeVisible();
  const after = await page.evaluate(async () => {
    const w = window as unknown as { __E2E: { pushSubs: Record<string, unknown> } };
    const reg = await navigator.serviceWorker.ready;
    return { db: Object.keys(w.__E2E.pushSubs).length, device: await reg.pushManager.getSubscription() };
  });
  expect(after).toEqual({ db: 0, device: null });
});

test("2) 키가 없으면 관리자에게 키 만들기 → 두 줄이 보인다", async ({ page }) => {
  await boot(page, { push: "nokey" }, "#/more/push");
  const card = page.locator(".push-card");
  await card.getByRole("button", { name: "🔔 이 기기로 알림 받기" }).click();
  await expect(card.locator(".push-error")).toContainText("알림 키를 넣지 않았어요");
  await card.getByRole("button", { name: "🔑 알림 키 만들기 (처음 한 번)" }).first().click();
  const keys = card.locator(".vapid-keys");
  await expect(keys).toContainText("VAPID_PUBLIC_KEY");
  await expect(keys).toContainText("VAPID_PRIVATE_KEY");
  const codes = await keys.locator("code").allInnerTexts();
  expect(codes[0]).toMatch(/^B[\w-]{86}$/);   // 65바이트 공개 키
  expect(codes[1]).toMatch(/^[\w-]{43}$/);    // 32바이트 비밀 키
});

test("3) 홈의 권유 띠 — 켜기, 또는 나중에(2주)", async ({ page }) => {
  await boot(page, { push: "ok" });
  const bar = page.locator(".push-prompt");
  await expect(bar).toContainText("새 사진·편지가 오면 알려 드릴까요?");
  await bar.getByRole("button", { name: "나중에" }).click();
  await expect(bar).toHaveCount(0);
  await page.reload();
  await expect(page.locator("nav")).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(500);
  await expect(page.locator(".push-prompt")).toHaveCount(0);
});

test("4) 댓글을 달면 알림 함수를 부른다 (받을 사람은 DB 가 정함)", async ({ page }) => {
  await boot(page, { push: "ok" }, "#/gallery");
  await page.locator('button[aria-label$="사진 열기"]').first().click();
  await page.locator(".detail-cmt-toggle").click();
  const box = page.getByLabel("댓글 내용");
  await box.fill("너무 귀엽다");
  await box.press("Enter");
  await expect(page.locator(".comment-item")).toContainText("너무 귀엽다");
  await expect.poll(() => invokes(page)).toContainEqual(expect.objectContaining({ op: "send", kind: "comment" }));
});

test("5) 편지를 쓰면 letter 알림", async ({ page }) => {
  await boot(page, { push: "ok" }, "#/letters");
  await page.getByRole("button", { name: "+ 편지 쓰기" }).click();
  await page.getByPlaceholder("사랑하는 우리 아기에게").fill("또또에게");
  await page.getByPlaceholder(/하고 싶은 이야기/).fill("사랑해");
  await page.getByRole("dialog").getByRole("button", { name: "편지 남기기" }).click();
  await expect.poll(() => invokes(page)).toContainEqual(expect.objectContaining({ op: "send", kind: "letter" }));
});

test("6) 관람자도 메달 탭에서 알림을 켤 수 있다", async ({ page }) => {
  await boot(page, { push: "ok", role: "family" }, "#/medals");
  await page.getByRole("button", { name: /메달/ }).last().click();
  await expect(page.locator(".push-card")).toBeVisible();
});

test("7) 사진 2장을 올리면 알림은 한 번 (첫 장 id · 2장)", async ({ page }) => {
  test.slow();
  const ICON = (await import("node:fs")).readFileSync("icon-192.png");
  await page.route("**/exifr@*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "window.exifr={parse:async()=>null,gps:async()=>null};" }));
  await boot(page, { push: "ok" }, "#/gallery");
  await page.getByRole("button", { name: "사진 업로드" }).click();
  const dlg = page.getByRole("dialog", { name: "📷 사진 업로드" });
  await dlg.locator("input[multiple]").setInputFiles([
    { name: "a.png", mimeType: "image/png", buffer: ICON },
    { name: "b.png", mimeType: "image/png", buffer: Buffer.concat([ICON, Buffer.from([0])]) },
  ]);
  await dlg.getByRole("button", { name: "업로드", exact: true }).click();
  await expect(dlg).not.toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => (await invokes(page)).filter((a) => a && a.op === "send")).toHaveLength(1);
  const sent = (await invokes(page)).find((a) => a && a.op === "send")!;
  expect(sent).toMatchObject({ kind: "media", n: 2 });
  expect(String(sent.ref)).toMatch(/^[0-9a-f-]{36}$/);
});

test("8) 켜기가 실패하면 띠가 그대로 남아 다시 누를 수 있다", async ({ page }) => {
  await boot(page, { push: "nokey" });
  const bar = page.locator(".push-prompt");
  await bar.getByRole("button", { name: "켜기" }).click();
  await expect(page.getByText("관리자가 아직 알림 키를 넣지 않았어요.")).toBeVisible();
  await expect(bar).toBeVisible();
});

test("9) 좋아요를 누르면 like 알림 (사진 id) · 취소하면 다시 부르지 않는다", async ({ page }) => {
  await boot(page, { push: "ok" }, "#/gallery");
  await page.locator('button[aria-label$="사진 열기"]').first().click();
  const like = page.getByRole("button", { name: /^좋아요( 취소)?$/ });   // 사진 아래 🤍/❤️
  await expect(like).toHaveCount(1, { timeout: 15_000 });
  await like.click();
  await expect.poll(async () => (await invokes(page)).filter((a) => a && a.kind === "like")).toHaveLength(1);
  const sent = (await invokes(page)).find((a) => a && a.kind === "like")!;
  expect(sent).toMatchObject({ op: "send", kind: "like" });
  const liked = await page.evaluate(() => (window as unknown as { __E2E: { calls: Array<{ op: string; fn?: string; args?: { p_media?: string } }> } }).__E2E.calls
    .filter((c) => c.op === "rpc" && c.fn === "toggle_like").map((c) => c.args && c.args.p_media));
  expect(String(sent.ref)).toBe(String(liked[0]));

  // 다시 누르면 취소 — 알림 함수는 더 부르지 않는다
  await like.click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __E2E: { calls: Array<{ op: string; fn?: string }> } }).__E2E.calls
    .filter((c) => c.op === "rpc" && c.fn === "toggle_like").length)).toBe(2);
  await page.waitForTimeout(400);
  expect((await invokes(page)).filter((a) => a && a.kind === "like")).toHaveLength(1);
});

test("10) 또또가 답장하면 reply 알림 (편지 id)", async ({ page }) => {
  await boot(page, { push: "ok", totoReply: "ok" }, "#/letters");
  await page.getByRole("button", { name: "+ 편지 쓰기" }).click();
  await page.getByPlaceholder(/하고 싶은 이야기/).fill("또또야 사랑해");
  await page.getByRole("dialog").getByRole("button", { name: "편지 남기기" }).click();
  await expect(page.getByText("🍼 또또가 답장했어요!")).toBeVisible();
  await expect.poll(async () => (await invokes(page)).filter((a) => a && a.kind === "reply")).toHaveLength(1);
  const all = await invokes(page);
  const letter = all.find((a) => a && a.kind === "letter")!;
  const reply = all.find((a) => a && a.kind === "reply")!;
  expect(reply).toMatchObject({ op: "send", kind: "reply" });
  expect(String(reply.ref)).toBe(String(letter.ref));
  expect(String(reply.ref)).toMatch(/^n/);
});

test("11) 켜면 ❤️ 좋아요 · 🍼 또또 답장도 고를 수 있다", async ({ page }) => {
  await boot(page, { push: "ok" }, "#/more/push");
  const card = page.locator(".push-card");
  await expect(card).toContainText("내가 올린 사진");
  await card.getByRole("button", { name: "🔔 이 기기로 알림 받기" }).click();
  await expect(card.locator(".push-status")).toHaveText("✅ 이 기기로 알림이 와요");
  await expect(card.getByLabel("❤️ 좋아요")).toBeChecked();
  await expect(card.getByLabel("🍼 또또 답장")).toBeChecked();
  await card.getByLabel("❤️ 좋아요").uncheck();
  await expect(card.getByLabel("❤️ 좋아요")).not.toBeChecked();
  const subs = await page.evaluate(() => (window as unknown as { __E2E: { pushSubs: Record<string, unknown> } }).__E2E.pushSubs);
  expect(subs["https://web.push.apple.com/e2e-device"]).toEqual({ like: false });
});

/* 🌙 밤에는 알림 안 보내기 (v9.23) — 실제로 안 보내는 건 DB (tools/sql-verify.sh) */
const QUIET = { enabled: true, from: 22, to: 8, mine: false, people: [
  { id: "aunt", name: "이모", night: false, on: true }, { id: "uncle", name: "삼촌", night: false, on: false }] };
const quietDb = (page: Page) => page.evaluate(() => (window as any).__E2E.db.quiet);

test("🌙 관리자: 시간을 바꾸고, 교대근무하는 사람만 밤에도 받게 한다", async ({ page }) => {
  await boot(page, { push: "ok", role: "admin", quiet: QUIET }, "#/more/push");
  const box = page.locator(".quiet-hours");
  await expect(box).toContainText("밤 10시 ~ 아침 8시");
  await expect(box).toContainText("삼촌 · 알림을 안 켠 분");
  await box.getByLabel("이모").check();
  await expect(box.getByLabel("이모")).toBeChecked();
  await expect(box.getByLabel("삼촌")).not.toBeChecked();
  await box.getByLabel("다시 시작").selectOption("7");
  await expect(box).toContainText("밤 10시 ~ 아침 7시");
  await box.getByLabel("다시 시작").selectOption("22");      // 시작과 같은 시각은 안 된다
  await expect(page.getByText("시작과 끝 시각을 다르게")).toBeVisible();
  await box.getByLabel(/밤에는 쉬기/).uncheck();
  await expect(box.locator(".quiet-people")).toHaveCount(0);
  const db = await quietDb(page);
  expect([db.enabled, db.from, db.to, db.people[0].night]).toEqual([false, 22, 7, true]);
});

test("🌙 친척: 내 것만 켜고 끈다 · 다른 사람 목록은 안 보인다", async ({ page }) => {
  await boot(page, { push: "ok", role: "family", quiet: QUIET });
  await page.locator("nav").getByRole("button", { name: /메달/ }).click();
  const box = page.locator(".quiet-hours");
  await expect(box).toContainText("밤 10시 ~ 아침 8시에는 알림이 오지 않아요");
  await expect(box.getByRole("checkbox")).toHaveCount(1);
  await box.getByLabel("나는 밤에도 받을래요").check();
  await expect(box.getByLabel("나는 밤에도 받을래요")).toBeChecked();
  expect((await quietDb(page)).mine).toBe(true);
});
