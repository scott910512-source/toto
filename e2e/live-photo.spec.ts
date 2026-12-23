import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* ◉ 라이브포토(3.5초 이하 영상)는 꾹 누르면 움직인다 · 초대 가족도 집 서버로 영상을 본다 (v9.11) */
const DESK = "https://desk.test";
const KEY = "fam-1/2026/12/v_o.mov";
async function open(page: Page, seed: Seed, sign: number = 200) {
  const signs: string[] = [];
  await serveVendorLocally(page);
  await page.addInitScript((d) => {
    const w = window as any;
    w.TOTO_HOME_DESKS = [d];
    w.__v = { muted: [], stops: 0, sound: true };
    // 이 브라우저에 코덱이 없어도 되게: 재생은 흉내만 낸다
    window.addEventListener("error", (e) => { if (e.target instanceof HTMLVideoElement && !w.__realError) e.stopImmediatePropagation(); }, true);
    HTMLMediaElement.prototype.play = function () {
      if (!this.muted && !w.__v.sound) return Promise.reject(new DOMException("x", "NotAllowedError"));
      w.__v.muted.push(this.muted); this.dispatchEvent(new Event("playing")); return Promise.resolve();
    };
    HTMLMediaElement.prototype.pause = function () { w.__v.stops++; };
  }, DESK);
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type" };
  await page.route(`${DESK}/**`, (r) => {
    const q = r.request(), u = new URL(q.url());
    if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    if (u.pathname === "/health") return r.fulfill({ status: 200, headers: cors, json: { ok: true, version: "1.4.0" } });
    if (u.pathname.startsWith("/sign/")) { signs.push(`${u.pathname} ${q.headers()["authorization"]}`); return r.fulfill({ status: sign, headers: cors, json: sign === 200 ? { path: `/o/${KEY}?st=gx` } : {} }); }
    return r.fulfill({ status: 404, headers: cors, body: "" });
  });
  await page.route("**/supabase-config.js", (r) => r.fulfill({ contentType: "application/javascript", body: stubScript({ albumReady: true, photos: 2, privatePhotos: 0, deskUrl: DESK, deskEnabled: true, ...seed }) }));
  await page.goto("/app.html#/gallery", { waitUntil: "load" });
  return signs;
}
const vid = (sec: number, more: object = {}) => ({ m0: { type: "video", duration_sec: sec, storage_path: `desk:${KEY}`, uploaded_by: "22222222-2222-2222-2222-222222222222", ...more } });
const openVideo = async (page: Page) => {
  await page.getByRole("button", { name: /님의 영상 열기/ }).first().click();
  return page.getByRole("dialog", { name: "사진 상세" });
};

for (const role of ["family", "gallery_only"] as const) {
  test(`1) 초대 가족(${role})도 집 서버로 영상을 본다 — 자기 로그인으로 묻고, 원본 받기는 없다`, async ({ page }) => {
    const signs = await open(page, { role, mediaPatch: vid(12) });
    const d = await openVideo(page);
    await expect(d.locator("video[controls]")).toHaveAttribute("src", `${DESK}/o/${KEY}?st=gx`);
    expect(signs[0]).toBe(`/sign/${KEY} Bearer e2e-token`);
    await expect(d.locator(".viewer-video-note")).toHaveCount(0);
    await expect(d.getByRole("button", { name: "⬇️ 다운로드" })).toHaveCount(0);
    await expect(page.locator(".video-len")).toHaveText("0:12");
  });
}

test("2) 옛 서버(403)거나 꺼져 있으면 첫 장면과 안내", async ({ page }) => {
  await open(page, { role: "family", mediaPatch: vid(12) }, 403);
  const d = await openVideo(page);
  await expect(d.locator(".viewer-video-note")).toContainText("첫 장면만");
  await expect(d.locator("video")).toHaveCount(0);
});

test("3) 라이브포토: 목록에 표시되고, 꾹 누르는 동안만 움직인다", async ({ page }) => {
  await open(page, { role: "family", mediaPatch: vid(2.9) });
  await expect(page.locator(".video-len")).toHaveText("◉ 라이브포토");
  const d = await openVideo(page);
  const v = d.locator("video.live-video");
  await expect(v).toHaveCSS("opacity", "0");
  await expect(d.locator(".live-btn")).toHaveText("◉ 라이브포토");
  await expect(d.locator("video[controls]")).toHaveCount(0);
  const b = (await d.locator(".live-hold").boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await expect(v).toHaveCSS("opacity", "1");
  await page.mouse.up();
  await expect(v).toHaveCSS("opacity", "0");
  // 짧게 누르거나 밀면 움직이지 않는다
  await page.evaluate(() => { (window as any).__v.muted = []; });
  await page.mouse.down(); await page.mouse.up();
  await page.mouse.down(); await page.mouse.move(b.x + b.width / 2 - 60, b.y + b.height / 2); await page.waitForTimeout(400); await page.mouse.up();
  expect(await page.evaluate(() => (window as any).__v.muted)).toEqual([]);
});

test("4) 단추로도 한 번 재생 · 소리를 못 켜면 소리 없이 · 끝나면 사진으로", async ({ page }) => {
  await open(page, { role: "admin", mediaPatch: vid(3) });
  const d = await openVideo(page);
  const v = d.locator("video.live-video");
  await expect(v).toHaveCount(1);
  await page.evaluate(() => { (window as any).__v.sound = false; });
  await d.locator(".live-btn").click();
  await expect(v).toHaveCSS("opacity", "1");
  expect(await page.evaluate(() => (window as any).__v.muted)).toEqual([true]);
  await v.dispatchEvent("ended");
  await expect(v).toHaveCSS("opacity", "0");
  await expect(d.locator(".live-note")).toBeVisible();
});

test("5) 초대 가족: 재생이 안 되는 파일이면 첫 장면과 안내로", async ({ page }) => {
  await open(page, { role: "family", mediaPatch: vid(2.9) });
  await page.evaluate(() => { (window as any).__realError = true; });
  const d = await openVideo(page);
  await expect(d.locator(".viewer-video-note")).toBeVisible();
  await expect(d.locator("video")).toHaveCount(0);
});
