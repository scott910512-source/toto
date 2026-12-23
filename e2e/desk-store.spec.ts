import { test, expect, type Page, type Route } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";
import fs from "node:fs";

/* 데스크탑 저장소 — 사진 원본을 집 컴퓨터 하드에.
   진짜 서버(desktop-store/server.mjs)는 node --test 로 따로 검증하고,
   여기서는 앱이 서버를 올바르게 부르는지 가짜 서버(page.route)로 본다. */

const DESK = "https://desk.test";
type Call = { method: string; path: string; auth: string | null; size: number };

/** 가짜 데스크탑 서버. 올린 파일 크기를 기억해 HEAD 에 돌려준다 (옮기기의 크기 확인용). */
type DeskOpts = { down?: boolean; free?: number; backup?: Record<string, unknown> | null; backupRunning?: boolean; frames?: boolean; version?: string; home?: boolean };
async function fakeDesk(page: Page, opts: DeskOpts = {}) {
  const calls: Call[] = [];
  const files = new Map<string, number>();
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, HEAD, PUT, POST, DELETE, OPTIONS", "Access-Control-Allow-Headers": "Authorization, Content-Type, x-body-size", "Access-Control-Expose-Headers": "Content-Length" };
  await page.addInitScript((desk: string) => {
    const orig = window.fetch.bind(window);
    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      const u = String(input);
      if (u.startsWith(desk) && init && init.body != null) {
        const b = init.body as Blob | ArrayBuffer | ArrayBufferView;
        const size = b instanceof Blob ? b.size : "byteLength" in b ? b.byteLength : 0;
        init = { ...init, headers: { ...(init.headers as Record<string, string>), "x-body-size": String(size) } };
      }
      return orig(input, init);
    };
  }, DESK);
  await page.route(`${DESK}/**`, async (route: Route) => {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();
    if (method === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    // WebKit 은 Blob 본문을 가로채기에 안 보여준다(postDataBuffer=null). 그래서 페이지의
    // fetch 를 감싸 본문 크기를 x-body-size 헤더로 같이 보내게 했다 (open 의 addInitScript).
    const body = req.postDataBuffer();
    const size = body ? body.length : Number(req.headers()["x-body-size"] || 0);
    calls.push({ method, path: url.pathname, auth: req.headers()["authorization"] || null, size });
    if (opts.down) return route.fulfill({ status: 503, headers: cors, body: "down" });
    if (url.pathname === "/health") return route.fulfill({ status: 200, headers: { ...cors, "Content-Type": "application/json" }, body: JSON.stringify({ ok: true, used: 12345678, free: opts.free ?? 2 * 1024 ** 4, files: files.size, version: opts.version ?? "1.0.0" }) });
    if (!req.headers()["authorization"]) return route.fulfill({ status: 401, headers: cors, body: "{}" });
    const json = (status: number, o: unknown) => route.fulfill({ status, headers: { ...cors, "Content-Type": "application/json" }, body: JSON.stringify(o) });
    if (url.pathname === "/backup/status") return opts.backup ? json(200, opts.backup) : json(404, { error: "not found" });
    if (url.pathname === "/backup/run" && method === "POST") return opts.backupRunning ? json(409, { error: "running" }) : json(202, { ok: true });
    if (url.pathname.startsWith("/p/")) return route.fulfill({ status: 200, headers: { ...cors, "Content-Type": "image/jpeg" }, body: fs.readFileSync("icon-192.png") });
    const key = url.pathname.replace(/^\/o\//, "");
    // 영상 첫 장면 (ffmpeg 가 있는 서버) — 없으면 501
    if (method === "GET" && url.searchParams.has("frame")) {
      calls.push({ method: "FRAME", path: `${url.pathname}?frame=${url.searchParams.get("frame")}`, auth: req.headers()["authorization"] || null, size: 0 });
      return opts.frames ? route.fulfill({ status: 200, headers: { ...cors, "Content-Type": "image/jpeg" }, body: Buffer.alloc(300, 7) }) : json(501, { error: "no ffmpeg" });
    }
    if (method === "PUT") { files.set(key, size); return route.fulfill({ status: 201, headers: { ...cors, "Content-Type": "application/json" }, body: JSON.stringify({ ok: true, bytes: size }) }); }
    if (method === "HEAD") { const n = files.get(key); return n == null ? route.fulfill({ status: 404, headers: cors }) : route.fulfill({ status: 200, headers: { ...cors, "Content-Length": String(n) }, body: "" }); }
    if (method === "GET") return route.fulfill({ status: 200, headers: { ...cors, "Content-Type": "image/jpeg" }, body: Buffer.from("ORIGINAL-JPEG-BYTES") });
    if (method === "DELETE") { files.delete(key); return route.fulfill({ status: 200, headers: { ...cors, "Content-Type": "application/json" }, body: "{\"ok\":true}" }); }
    return route.fulfill({ status: 405, headers: cors });
  });
  return { calls, files };
}

/* 가짜 데스크탑은 serveVendorLocally 뒤에 등록해야 한다 — 그 픽스처가 바깥 주소를
   전부 막는데(오프라인 보장), Playwright 는 나중에 등록한 route 를 먼저 맞춰 본다. */
/* trusted: 이 기기가 데스크탑 주소를 이미 확인했나 (toto-desk-trusted). 확인 전에는 토큰을 안 보낸다 */
async function open(page: Page, seed: Seed, hash = "", desk: DeskOpts | null = {}, trusted = true) {
  await serveVendorLocally(page);
  if (trusted) await page.addInitScript((d: string) => { try { localStorage.setItem("toto-desk-trusted", d); } catch (e) { /* 무시 */ } }, DESK);
  // 앱에 적힌 우리 집 주소 (진짜로는 supabase-config.js)
  if (desk && desk.home) await page.addInitScript((d: string) => { (window as unknown as { TOTO_HOME_DESKS: string[] }).TOTO_HOME_DESKS = [d]; }, DESK);
  const fake = desk ? await fakeDesk(page, desk) : null;
  await page.route("**/supabase-config.js", (r) => r.fulfill({ contentType: "application/javascript", body: stubScript(seed) }));
  await page.goto("/app.html" + hash, { waitUntil: "load" });
  await page.waitForTimeout(2000);
  return fake!;
}
const calls = (page: Page) => page.evaluate(() => (window as unknown as { __E2E: { calls: Array<Record<string, unknown>> } }).__E2E.calls);

test.describe("저장 공간 화면", () => {
  test("1) 용량 추정이 보이고, 주소를 넣어 연결 확인 → 켜기 하면 설정에 저장된다", async ({ page }) => {
    const desk = await open(page, { role: "admin", photos: 3, privatePhotos: 0 }, "#/more/storage", {});
    const usage = page.locator(".storage-usage");
    await expect(usage).toContainText("저장 용량");
    await expect(usage).toContainText("사진 3장");
    await expect(usage.getByRole("progressbar")).toBeVisible();

    const card = page.locator(".storage-desk");
    await card.getByLabel("데스크탑 주소").fill("https://desk.test/");
    await card.getByRole("button", { name: "🔌 연결 확인" }).click();
    await expect(card.getByRole("status")).toContainText("🟢 연결됨");
    await expect(card.getByRole("status")).toContainText("여유 2.00 TB");
    expect(desk.calls.some((c) => c.method === "GET" && c.path === "/health")).toBe(true);

    await card.getByRole("button", { name: /켜기/ }).click();
    await page.waitForTimeout(500);
    const upd = (await calls(page)).filter((c) => c.op === "update" && c.t === "families").pop() as { patch: { baby: { desk: unknown } } } | undefined;
    expect(upd?.patch.baby.desk).toEqual({ url: "https://desk.test", enabled: true });
  });

  test("2) http 주소는 거절한다 (토큰이 평문으로 새면 안 된다)", async ({ page }) => {
    await open(page, { role: "admin", photos: 0, privatePhotos: 0 }, "#/more/storage");
    const card = page.locator(".storage-desk");
    await card.getByLabel("데스크탑 주소").fill("http://192.168.0.10:8787");
    await card.getByRole("button", { name: "🔌 연결 확인" }).click();
    await expect(page.getByText("https:// 로 시작하는 주소", { exact: false })).toBeVisible();
    expect((await calls(page)).some((c) => c.op === "update" && c.t === "families")).toBe(false);
  });

  test("3) 관리자가 아니면 저장 공간 메뉴가 없다", async ({ page }) => {
    await open(page, { role: "parent", photos: 0, privatePhotos: 0 }, "#/more");
    await expect(page.getByText("저장 공간")).toHaveCount(0);
  });
});

test.describe("업로드", () => {
  test("4) 켜져 있으면 원본은 데스크탑으로, 미리보기·썸네일은 Supabase 로", async ({ page }) => {
    const desk = await open(page, { role: "admin", photos: 0, privatePhotos: 0, deskUrl: DESK, deskEnabled: true }, "#/gallery", {});
    await page.getByRole("button", { name: "사진 업로드" }).click();
    const dlg = page.getByRole("dialog", { name: "📷 사진 업로드" });
    await dlg.locator("input[multiple]").setInputFiles("icon-192.png");
    await dlg.getByRole("button", { name: "업로드", exact: true }).click();
    await expect(dlg).not.toBeVisible();

    const put = desk.calls.find((c) => c.method === "PUT");
    expect(put).toBeTruthy();
    expect(put!.path).toMatch(/^\/o\/fam-1\/\d{4}\/\d{2}\/[a-z0-9]+_o\.jpg$/);
    expect(put!.auth).toBe("Bearer e2e-token");
    expect(put!.size).toBeGreaterThan(100);

    const c = await calls(page);
    const ups = c.filter((x) => x.op === "upload").map((x) => String(x.path));
    expect(ups.some((p) => /_o\./.test(p))).toBe(false);       // 원본은 Supabase 에 안 간다
    expect(ups.some((p) => /_p\.jpg$/.test(p))).toBe(true);
    expect(ups.some((p) => /_t\.jpg$/.test(p))).toBe(true);
    const ins = c.find((x) => x.op === "insert" && x.t === "media") as { row: { storage_path: string; preview_path: string } };
    expect(ins.row.storage_path).toBe("desk:" + put!.path.replace(/^\/o\//, ""));
    expect(ins.row.preview_path).toMatch(/_p\.jpg$/);
  });

  test("4-2) 영상: 폰이 첫 장면을 못 만들면 데스크탑이 만들어 주고, 그걸 미리보기·썸네일로 올린다", async ({ page }) => {
    const desk = await open(page, { role: "admin", photos: 0, privatePhotos: 0, albumReady: true, deskUrl: DESK, deskEnabled: true }, "#/gallery", { frames: true });
    await page.getByRole("button", { name: "사진 업로드" }).click();
    const dlg = page.getByRole("dialog", { name: "📷 사진 업로드" });
    // 진짜 영상이 아니라서 브라우저가 첫 장면을 못 읽는다 (아이폰에서 생기던 일과 같은 결과)
    await dlg.locator("input[multiple]").setInputFiles({ name: "clip.mp4", mimeType: "video/mp4", buffer: Buffer.alloc(4096, 1) });
    await expect(dlg.getByRole("listitem", { name: "1번째 영상" })).toBeVisible({ timeout: 15000 });   // 못 읽는 영상은 10초까지 기다린다
    await dlg.getByRole("button", { name: "업로드", exact: true }).click();
    await expect(dlg).not.toBeVisible();

    const put = desk.calls.find((c) => c.method === "PUT")!;
    expect(put.path).toMatch(/_o\.mp4$/);
    const asked = desk.calls.filter((c) => c.method === "FRAME").map((c) => c.path);
    expect(asked).toEqual([`${put.path}?frame=p`, `${put.path}?frame=t`]);
    const c = await calls(page);
    const ups = c.filter((x) => x.op === "upload").map((x) => String(x.path));
    expect(ups.some((p) => /_o\./.test(p))).toBe(false);
    expect(ups.filter((p) => /_[pt]\.jpg$/.test(p))).toHaveLength(2);
    const ins = c.find((x) => x.op === "insert" && x.t === "media") as { row: { storage_path: string; preview_path: string; thumb_path: string; type: string } };
    expect(ins.row.type).toBe("video");
    expect(ins.row.storage_path).toBe("desk:" + put.path.replace(/^\/o\//, ""));
    expect(ins.row.preview_path).toMatch(/_p\.jpg$/);
    expect(ins.row.thumb_path).toMatch(/_t\.jpg$/);
  });

  test("4-3) 영상: 데스크탑에 ffmpeg 가 없으면(501) 예전처럼 첫 장면 없이 올라간다", async ({ page }) => {
    const desk = await open(page, { role: "admin", photos: 0, privatePhotos: 0, albumReady: true, deskUrl: DESK, deskEnabled: true }, "#/gallery", {});
    await page.getByRole("button", { name: "사진 업로드" }).click();
    const dlg = page.getByRole("dialog", { name: "📷 사진 업로드" });
    await dlg.locator("input[multiple]").setInputFiles({ name: "clip.mov", mimeType: "video/quicktime", buffer: Buffer.alloc(4096, 1) });
    await expect(dlg.getByRole("listitem", { name: "1번째 영상" })).toBeVisible({ timeout: 15000 });
    await dlg.getByRole("button", { name: "업로드", exact: true }).click();
    await expect(dlg).not.toBeVisible();
    expect(desk.calls.filter((c) => c.method === "FRAME")).toHaveLength(1);   // p 가 없으면 t 는 묻지 않는다
    const ins = (await calls(page)).find((x) => x.op === "insert" && x.t === "media") as { row: { storage_path: string; preview_path: string | null } };
    expect(ins.row.storage_path).toMatch(/^desk:.*_o\.mov$/);
    expect(ins.row.preview_path).toBeNull();
  });

  test("5) 데스크탑이 꺼져 있으면 예전처럼 Supabase 에 원본을 올리고 알려준다", async ({ page }) => {
    const desk = await open(page, { role: "admin", photos: 0, privatePhotos: 0, deskUrl: DESK, deskEnabled: true }, "#/gallery", { down: true });
    await page.getByRole("button", { name: "사진 업로드" }).click();
    const dlg = page.getByRole("dialog", { name: "📷 사진 업로드" });
    await dlg.locator("input[multiple]").setInputFiles("icon-192.png");
    await dlg.getByRole("button", { name: "업로드", exact: true }).click();
    await expect(page.getByText("데스크탑에 못 올려", { exact: false })).toBeVisible();
    expect(desk.calls.some((c) => c.method === "PUT")).toBe(false);
    const c = await calls(page);
    expect(c.some((x) => x.op === "upload" && /_o\./.test(String(x.path)))).toBe(true);
    const ins = c.find((x) => x.op === "insert" && x.t === "media") as { row: { storage_path: string } };
    expect(ins.row.storage_path.startsWith("desk:")).toBe(false);
  });

  test("6) 꺼져 있을 때(enabled=false)는 주소가 있어도 Supabase 에 올린다", async ({ page }) => {
    const desk = await open(page, { role: "admin", photos: 0, privatePhotos: 0, deskUrl: DESK, deskEnabled: false }, "#/gallery", {});
    await page.getByRole("button", { name: "사진 업로드" }).click();
    const dlg = page.getByRole("dialog", { name: "📷 사진 업로드" });
    await dlg.locator("input[multiple]").setInputFiles("icon-192.png");
    await dlg.getByRole("button", { name: "업로드", exact: true }).click();
    await expect(dlg).not.toBeVisible();
    expect(desk.calls.length).toBe(0);
    expect((await calls(page)).some((x) => x.op === "upload" && /_o\./.test(String(x.path)))).toBe(true);
  });
});

test.describe("데스크탑에 있는 사진", () => {
  test("7) 갤러리에는 미리보기로 보이고, 상세에 표시가 있고, 다운로드는 데스크탑에서 토큰으로 받는다", async ({ page }) => {
    const desk = await open(page, { role: "admin", photos: 2, privatePhotos: 0, deskUrl: DESK, deskPhotos: 1 }, "#/gallery", {});
    await expect(page.locator(".photo-grid img")).toHaveCount(2);     // desk 원본도 미리보기로 보인다
    await page.locator(".photo-grid img").first().click();
    const dlg = page.getByRole("dialog", { name: "사진 상세" });
    await dlg.getByRole("button", { name: "사진 정보" }).click();
    await expect(dlg).toContainText("원본은 집 데스크탑에 있어요");
    const dl = page.waitForEvent("download");
    await dlg.getByRole("button", { name: "⬇️ 다운로드" }).click();
    await dl;
    const get = desk.calls.find((c) => c.method === "GET" && c.path.startsWith("/o/"));
    expect(get).toBeTruthy();
    expect(get!.path).toBe("/o/fam-1/2026/09/x0_o.jpg");
    expect(get!.auth).toBe("Bearer e2e-token");
  });

  test("8) 삭제하면 데스크탑에도 지우라고 하고, Supabase 에는 미리보기·썸네일만 지운다", async ({ page }) => {
    const desk = await open(page, { role: "admin", photos: 1, privatePhotos: 0, deskUrl: DESK, deskPhotos: 1 }, "#/gallery", {});
    await page.locator(".photo-grid img").first().click();
    const dlg = page.getByRole("dialog", { name: "사진 상세" });
    await dlg.getByRole("button", { name: "더보기" }).click();
    await dlg.getByRole("button", { name: /삭제/ }).click();
    await page.getByRole("dialog", { name: "확인" }).getByRole("button", { name: "삭제" }).click();
    await expect(dlg).not.toBeVisible();
    const del = desk.calls.find((c) => c.method === "DELETE");
    expect(del?.path).toBe("/o/fam-1/2026/09/x0_o.jpg");
    const rm = (await calls(page)).find((c) => c.op === "removeFiles") as { paths: string[] };
    expect(rm.paths.some((p) => p.startsWith("desk:"))).toBe(false);
    expect(rm.paths).toEqual(expect.arrayContaining(["fam-1/2026/09/x0_p.jpg", "fam-1/2026/09/x0_t.jpg"]));
  });
});

test.describe("원본 옮기기", () => {
  test("9) 복사 → 크기 확인 → DB 경로 바꾸기 → Supabase 원본 삭제, 그 순서로만", async ({ page }) => {
    const desk = await open(page, { role: "admin", photos: 2, privatePhotos: 0, deskUrl: DESK, deskEnabled: true }, "#/more/storage", {});
    const mig = page.locator(".storage-migrate");
    await expect(mig).toContainText("옮길 수 있는 원본 2장");
    await mig.getByRole("button", { name: "🚚 2장 옮기기" }).click();
    await page.getByRole("dialog", { name: "확인" }).getByRole("button", { name: "옮기기", exact: true }).click();
    await expect(mig).toContainText("끝 · 2 / 2 · 성공 2", { timeout: 15_000 });

    const puts = desk.calls.filter((c) => c.method === "PUT").map((c) => c.path).sort();
    expect(puts).toEqual(["/o/fam-1/2026/09/x0_o.jpg", "/o/fam-1/2026/09/x1_o.jpg"]);
    expect(desk.calls.filter((c) => c.method === "HEAD").length).toBe(2);
    const c = await calls(page);
    const upd = c.filter((x) => x.op === "update" && x.t === "media").map((x) => (x.patch as { storage_path: string }).storage_path).sort();
    expect(upd).toEqual(["desk:fam-1/2026/09/x0_o.jpg", "desk:fam-1/2026/09/x1_o.jpg"]);
    const removed = c.filter((x) => x.op === "removeFiles").flatMap((x) => x.paths as string[]).sort();
    expect(removed).toEqual(["fam-1/2026/09/x0_o.jpg", "fam-1/2026/09/x1_o.jpg"]);   // 미리보기·썸네일은 안 지운다
    // 순서: 각 사진마다 update 가 removeFiles 보다 먼저
    const seq = c.filter((x) => (x.op === "update" && x.t === "media") || x.op === "removeFiles").map((x) => x.op);
    expect(seq).toEqual(["update", "removeFiles", "update", "removeFiles"]);
  });

  test("9-b) 가족 폴더가 아닌 옛 경로는 옮길 수 있는 것으로 세지 않는다", async ({ page }) => {
    await open(page, { role: "admin", photos: 3, privatePhotos: 0, deskUrl: DESK, deskEnabled: true, mediaPatch: { m0: { storage_path: "2026/06/old_o.jpg" } } }, "#/more/storage", {});
    await expect(page.locator(".storage-migrate")).toContainText("옮길 수 있는 원본 2장");
  });

  test("10) 데스크탑이 꺼져 있으면 옮기기 버튼이 막혀 있다", async ({ page }) => {
    await open(page, { role: "admin", photos: 2, privatePhotos: 0, deskUrl: DESK, deskEnabled: true }, "#/more/storage", { down: true });
    const mig = page.locator(".storage-migrate");
    await expect(mig.getByRole("button", { name: /옮기기/ })).toBeDisabled();
    await expect(page.locator(".storage-desk").getByRole("status")).toContainText("🔴 연결 안 됨");
  });
});

test.describe("데스크탑 주소 확인 (토큰을 보내도 되는 곳인가)", () => {
  test("11) 이 기기가 확인하지 않은 주소면 먼저 묻고, '아니요' 면 Supabase 로 올린다", async ({ page }) => {
    const desk = await open(page, { role: "admin", photos: 0, privatePhotos: 0, deskUrl: DESK, deskEnabled: true }, "#/gallery", {}, false);
    const ask = page.getByRole("dialog", { name: "💾 데스크탑 저장소 확인" });
    await expect(ask).toContainText("데스크탑 저장소 주소가 desk.test 로 바뀌었어요. 이 주소로 로그인 정보를 보낼까요?");
    await ask.getByRole("button", { name: "아니요" }).click();
    await expect(ask).toHaveCount(0);
    await page.getByRole("button", { name: "사진 업로드" }).click();
    const dlg = page.getByRole("dialog", { name: "📷 사진 업로드" });
    await dlg.locator("input[multiple]").setInputFiles("icon-192.png");
    await dlg.getByRole("button", { name: "업로드", exact: true }).click();
    await expect(dlg).not.toBeVisible();
    expect(desk.calls.length).toBe(0);                       // 토큰은 한 번도 안 나갔다
    expect((await calls(page)).some((x) => x.op === "upload" && /_o\./.test(String(x.path)))).toBe(true);
  });

  test("11-b) 관리자 아닌 부모에겐 묻지 않는다 — 관리자가 정한 주소를 쓴다 (v9.0)", async ({ page }) => {
    const desk = await open(page, { role: "parent", photos: 0, privatePhotos: 0, deskUrl: DESK, deskEnabled: true }, "#/gallery", { home: true }, false);
    await page.getByRole("button", { name: "사진 업로드" }).click();
    await expect(page.getByRole("dialog", { name: "💾 데스크탑 저장소 확인" })).toHaveCount(0);
    const dlg = page.getByRole("dialog", { name: "📷 사진 업로드" });
    await dlg.locator("input[multiple]").setInputFiles("icon-192.png");
    await dlg.getByRole("button", { name: "업로드", exact: true }).click();
    await expect(dlg).not.toBeVisible();
    expect(desk.calls.some((c) => c.method === "PUT")).toBe(true);
  });

  test("12) '네' 를 누르면 기억하고 그때부터 데스크탑에 올린다", async ({ page }) => {
    const desk = await open(page, { role: "admin", photos: 0, privatePhotos: 0, deskUrl: DESK, deskEnabled: true }, "#/gallery", {}, false);
    const ask = page.getByRole("dialog", { name: "💾 데스크탑 저장소 확인" });
    await ask.getByRole("button", { name: "네, 우리 집이에요" }).click();
    expect(await page.evaluate(() => localStorage.getItem("toto-desk-trusted"))).toBe(DESK);
    await page.getByRole("button", { name: "사진 업로드" }).click();
    const dlg = page.getByRole("dialog", { name: "📷 사진 업로드" });
    await dlg.locator("input[multiple]").setInputFiles("icon-192.png");
    await dlg.getByRole("button", { name: "업로드", exact: true }).click();
    await expect(dlg).not.toBeVisible();
    expect(desk.calls.some((c) => c.method === "PUT" && c.auth === "Bearer e2e-token")).toBe(true);
  });

  test("13) 확인한 주소와 다른 주소로 바뀌면 다시 묻고, 그 전에는 다운로드도 미리보기로", async ({ page }) => {
    await page.addInitScript(() => { try { localStorage.setItem("toto-desk-trusted", "https://old-desk.test"); } catch (e) { /* 무시 */ } });
    const desk = await open(page, { role: "admin", photos: 1, privatePhotos: 0, deskUrl: DESK, deskPhotos: 1 }, "#/gallery", {}, false);
    const ask = page.getByRole("dialog", { name: "💾 데스크탑 저장소 확인" });
    await expect(ask).toBeVisible();
    await ask.getByRole("button", { name: "아니요" }).click();
    await page.locator(".photo-grid img").first().click();
    const dlg = page.getByRole("dialog", { name: "사진 상세" });
    const dl = page.waitForEvent("download");
    await dlg.getByRole("button", { name: "⬇️ 다운로드" }).click();
    await dl;
    expect(desk.calls.some((c) => c.path.startsWith("/o/"))).toBe(false);
  });

  test("14) 관리자가 저장 공간에서 주소를 넣으면 확인한 것으로 본다", async ({ page }) => {
    await open(page, { role: "admin", photos: 0, privatePhotos: 0 }, "#/more/storage", {}, false);
    const card = page.locator(".storage-desk");
    await card.getByLabel("데스크탑 주소").fill("https://desk.test/");
    await card.getByRole("button", { name: "🔌 연결 확인" }).click();
    await expect(card.getByRole("status")).toContainText("🟢 연결됨");
    expect(await page.evaluate(() => localStorage.getItem("toto-desk-trusted"))).toBe(DESK);
  });
});

test.describe("🗄️ 데스크탑 백업", () => {
  const status = {
    enabled: true, running: false, at: "03:30", keepDays: 30, nextRunAt: new Date(Date.now() + 3600e3).toISOString(),
    lastRun: { startedAt: new Date(Date.now() - 3 * 3600e3 - 60e3).toISOString(), finishedAt: new Date(Date.now() - 3 * 3600e3).toISOString(), ok: true, error: null,
      counts: { records: 12, media: 5, albums: 1 }, bytes: 1048576 },
  };
  test("15) 마지막 백업 시각·개수를 보여주고, 지금 백업은 POST /backup/run", async ({ page }) => {
    const desk = await open(page, { role: "admin", photos: 0, privatePhotos: 0, deskUrl: DESK, deskEnabled: true }, "#/more/storage", { backup: status });
    const card = page.locator(".storage-backup");
    await expect(card).toContainText("🗄️ 데스크탑 백업");
    await expect(card.getByRole("status")).toContainText("✅ 완료 · 마지막 3시간");
    await expect(card.getByRole("status")).toContainText("기록 12건 · 사진 5장 · 앨범 1개");
    await expect(card).toContainText("매일 03:30");
    const st = desk.calls.find((c) => c.path === "/backup/status");
    expect(st?.auth).toBe("Bearer e2e-token");
    await card.getByRole("button", { name: "🗄️ 지금 백업" }).click();
    await expect(page.getByText("데스크탑 백업을 시작했어요", { exact: false })).toBeVisible();
    expect(desk.calls.some((c) => c.method === "POST" && c.path === "/backup/run" && c.auth === "Bearer e2e-token")).toBe(true);
  });

  test("16) 이미 돌고 있으면(409) 그렇게 알려준다", async ({ page }) => {
    await open(page, { role: "admin", photos: 0, privatePhotos: 0, deskUrl: DESK, deskEnabled: true }, "#/more/storage", { backup: { ...status, lastRun: null }, backupRunning: true });
    const card = page.locator(".storage-backup");
    await expect(card).toContainText("아직 한 번도 백업하지 않았어요");
    await card.getByRole("button", { name: "🗄️ 지금 백업" }).click();
    await expect(page.getByText("이미 백업하고 있어요", { exact: false })).toBeVisible();
  });

  test("17) 옛 서버(404)면 백업 칸을 숨긴다", async ({ page }) => {
    await open(page, { role: "admin", photos: 0, privatePhotos: 0, deskUrl: DESK, deskEnabled: true }, "#/more/storage", { backup: null });
    await expect(page.locator(".storage-desk")).toBeVisible();
    await page.waitForTimeout(800);
    await expect(page.locator(".storage-backup")).toHaveCount(0);
  });

  test("18) 연결 확인(/health)에도 토큰을 보낸다", async ({ page }) => {
    const desk = await open(page, { role: "admin", photos: 0, privatePhotos: 0, deskUrl: DESK, deskEnabled: true }, "#/more/storage", {});
    await expect(page.locator(".storage-desk").getByRole("status")).toContainText("🟢 연결됨");
    expect(desk.calls.find((c) => c.path === "/health")?.auth).toBe("Bearer e2e-token");
  });
});

test.describe("크게 보는 사진은 집에서 먼저 (v9.6)", () => {
  const big = (page: Page) => page.getByRole("dialog", { name: "사진 상세" }).locator("img:not(.detail-thumb)").first();
  const previews = (d: { calls: Call[] }) => d.calls.filter((c) => c.method === "GET" && c.path.startsWith("/p/"));

  test("초대 가족도 집에서 받는다 — 로그인 토큰으로, 다시 열면 또 받지 않는다", async ({ page }) => {
    const desk = await open(page, { role: "family", albumReady: true, photos: 2, privatePhotos: 0, deskUrl: DESK, deskEnabled: true }, "#/gallery", { version: "1.3.0", home: true }, false);
    await page.locator(".photo-card button").first().click();
    await expect(big(page)).toHaveAttribute("src", /^blob:/);
    await expect.poll(() => big(page).evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
    await expect.poll(() => previews(desk).length).toBe(2);              // 이 사진 + 옆 사진
    expect(previews(desk).every((c) => c.auth === "Bearer e2e-token" && /_p\.jpg$/.test(c.path))).toBe(true);
    await page.getByRole("dialog", { name: "사진 상세" }).getByRole("button", { name: "다음 사진" }).click();
    await expect(big(page)).toHaveAttribute("src", /^blob:/);
    await page.waitForTimeout(300);
    expect(previews(desk)).toHaveLength(2);
    // 원본은 여전히 청하지 않는다
    expect(desk.calls.some((c) => c.path.startsWith("/o/"))).toBe(false);
  });

  for (const [name, opts] of [["꺼져 있으면", { down: true }], ["옛 서버면", { version: "1.2.0" }]] as const) {
    test(`${name} 예전처럼 Supabase 에서 받는다`, async ({ page }) => {
      const desk = await open(page, { role: "admin", albumReady: true, photos: 2, privatePhotos: 0, deskUrl: DESK, deskEnabled: true }, "#/gallery", opts);
      await page.locator(".photo-card button").first().click();
      await expect(big(page)).toHaveAttribute("src", /^(?!blob:).+/);
      await expect.poll(() => big(page).evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
      expect(previews(desk)).toHaveLength(0);
    });
  }

  test("관리자가 주소를 확인하기 전에는 집에 토큰을 보내지 않는다", async ({ page }) => {
    const desk = await open(page, { role: "admin", albumReady: true, photos: 2, privatePhotos: 0, deskUrl: DESK, deskEnabled: true }, "#/gallery", { version: "1.3.0" }, false);
    await page.getByRole("dialog", { name: "💾 데스크탑 저장소 확인" }).getByRole("button", { name: "아니요" }).click();
    await page.locator(".photo-card button").first().click();
    await expect(big(page)).toHaveAttribute("src", /^(?!blob:).+/);
    expect(desk.calls).toHaveLength(0);
  });

  for (const role of ["family", "gallery_only", "parent"] as const) {
    test(`앱에 없는 주소면 토큰을 보내지 않는다 (${role})`, async ({ page }) => {
      const desk = await open(page, { role, albumReady: true, photos: 2, privatePhotos: 0, deskUrl: DESK, deskEnabled: true }, "#/gallery", { version: "1.3.0" }, false);
      await page.locator(".photo-card button").first().click();
      await expect(big(page)).toHaveAttribute("src", /^(?!blob:).+/);
      await page.waitForTimeout(500);
      expect(desk.calls).toHaveLength(0);
      await expect(page.getByRole("dialog", { name: "💾 데스크탑 저장소 확인" })).toHaveCount(0);
    });
  }

  test("우리 집 주소면 관리자에게도 묻지 않는다", async ({ page }) => {
    const desk = await open(page, { role: "admin", albumReady: true, photos: 2, privatePhotos: 0, deskUrl: DESK, deskEnabled: true }, "#/gallery", { version: "1.3.0", home: true }, false);
    await expect(page.getByRole("dialog", { name: "💾 데스크탑 저장소 확인" })).toHaveCount(0);
    await page.locator(".photo-card button").first().click();
    await expect(big(page)).toHaveAttribute("src", /^blob:/);
    expect(previews(desk).length).toBeGreaterThan(0);
  });

  test("슬라이드쇼도 집에서 받는다", async ({ page }) => {
    const desk = await open(page, { role: "admin", albumReady: true, photos: 3, privatePhotos: 0, deskUrl: DESK, deskEnabled: true }, "#/gallery", { version: "1.3.0" });
    // 느린 CI 의 WebKit 은 흐린 배경·움직임을 그리느라 4초를 넘겨 Supabase 로 물러난다 — 꾸밈만 끈다
    await page.addStyleTag({ content: ".ss-backdrop,.ss-vignette{display:none!important} .ss-root *{animation:none!important;transition:none!important}" });
    await page.getByRole("button", { name: /슬라이드쇼/ }).first().click();
    await expect(page.locator(".ss-photo")).toHaveAttribute("src", /^blob:/, { timeout: 8000 });
    await expect.poll(() => previews(desk).length).toBe(3);
  });
});
