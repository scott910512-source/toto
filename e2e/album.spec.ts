import { test, expect, type Page } from "@playwright/test";
import { stubScript, type Seed } from "./fixtures/stub";
import { serveVendorLocally } from "./fixtures/offline";

/* 앨범 1차 (docs/앨범-설계.md §4) — 영상 · 👪 부모만 · 태그 · 파일별 날짜 ·
   실패만 다시 · 중복 방지 · 날짜 머리글 · 사진/영상 거르기 · 가족 권한 ·
   성장 기록 사진 연결 · 초대 만료 · DB 수정 카드 006 · 인쇄 XSS · 재설정 링크 확인.

   albumReady = DB 에 album_features RPC 가 있나 (목은 seed.albumReady).
   없으면 앱은 예전과 똑같아야 한다 — 그것부터 확인한다. */

type Call = { op: string; t?: string; row?: Record<string, any>; path?: string; type?: string; fn?: string; args?: any };
const calls = (page: Page) => page.evaluate(() => (window as any).__E2E.calls as Call[]);
const mediaInserts = async (page: Page) => (await calls(page)).filter((c) => c.op === "insert" && c.t === "media").map((c) => c.row!);

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };
const localInput = (d: Date, hh: string) => `${ymd(d)}T${hh}`;

/* 영상 파일을 브라우저가 실제로 해독하지 않게: 화면 밖 <video> 에 blob 주소를 넣으면
   loadedmetadata → (currentTime 설정) → seeked 를 흉내낸다. 길이는 window.__VID_DUR */
const FAKE_VIDEO = () => {
  const P = HTMLMediaElement.prototype;
  const srcD = Object.getOwnPropertyDescriptor(P, "src")!;
  const timeD = Object.getOwnPropertyDescriptor(P, "currentTime")!;
  const durD = Object.getOwnPropertyDescriptor(P, "duration")!;
  Object.defineProperty(P, "src", {
    configurable: true,
    get() { return (this as any).__fake ?? srcD.get!.call(this); },
    set(v: string) {
      if (this instanceof HTMLVideoElement && !this.isConnected && String(v).startsWith("blob:")) {
        (this as any).__fake = v;
        setTimeout(() => this.dispatchEvent(new Event("loadedmetadata")), 5);
        return;
      }
      srcD.set!.call(this, v);
    },
  });
  Object.defineProperty(P, "duration", {
    configurable: true,
    get() { return (this as any).__fake ? ((window as any).__VID_DUR ?? 12.5) : durD.get!.call(this); },
  });
  Object.defineProperty(P, "currentTime", {
    configurable: true,
    get() { return (this as any).__fake ? ((this as any).__t || 0) : timeD.get!.call(this); },
    set(v: number) {
      if ((this as any).__fake) { (this as any).__t = v; setTimeout(() => this.dispatchEvent(new Event("seeked")), 5); return; }
      timeD.set!.call(this, v);
    },
  });
  const readyD = Object.getOwnPropertyDescriptor(P, "readyState")!;
  Object.defineProperty(P, "readyState", { configurable: true, get() { return (this as any).__fake ? 4 : readyD.get!.call(this); } });
  for (const [k, n] of [["videoWidth", 640], ["videoHeight", 360]] as const) {
    const d = Object.getOwnPropertyDescriptor(HTMLVideoElement.prototype, k)!;
    Object.defineProperty(HTMLVideoElement.prototype, k, { configurable: true, get() { return (this as any).__fake ? n : d.get!.call(this); } });
  }
};

async function open(page: Page, seed: Seed, hash = "", opts: { sql?: string } = {}) {
  await page.addInitScript(FAKE_VIDEO);
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", (r) =>
    r.fulfill({ contentType: "application/javascript", body: stubScript(seed) }));
  if (opts.sql != null) {
    await page.route("**/vendor/toto-sql.js*", (r) => r.fulfill({ contentType: "application/javascript", body: opts.sql! }));
  }
  await page.goto("/app.html" + hash, { waitUntil: "load" });
}

async function openUpload(page: Page) {
  await page.getByRole("button", { name: "사진 업로드" }).first().click();
  const dlg = page.getByRole("dialog", { name: "📷 사진 업로드" });
  await expect(dlg).toBeVisible();
  return dlg;
}

/* 큰 파일은 디스크에 만들지 않고 브라우저 안에서 만들어 넣는다 */
async function putFiles(page: Page, specs: Array<{ name: string; type: string; mb: number }>) {
  await page.getByRole("dialog", { name: "📷 사진 업로드" }).locator("input[multiple]").evaluate((el, list) => {
    const dt = new DataTransfer();
    for (const s of list) dt.items.add(new File([new Uint8Array(Math.round(s.mb * 1024 * 1024))], s.name, { type: s.type, lastModified: Date.now() - 3600_000 }));
    (el as HTMLInputElement).files = dt.files;
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }, specs);
}

test.describe("준비 전 (006 없음) — 예전과 똑같이", () => {
  test("1) 예전 올리기 창 · 전체공개 · 태그·길이를 보내지 않는다 · 사진/영상 탭·초대 만료 없음", async ({ page }) => {
    await open(page, { role: "admin", photos: 2, privatePhotos: 0, albumReady: false }, "#/gallery");
    await expect(page.locator(".photo-grid").first()).toBeVisible();
    await expect(page.locator(".kind-filter")).toHaveCount(0);
    const dlg = await openUpload(page);
    await expect(dlg.getByRole("radio", { name: "👪 부모만" })).toHaveCount(0);
    await expect(dlg.getByRole("group", { name: "태그" })).toHaveCount(0);
    await expect(dlg.getByRole("radio", { name: "🌐 전체공개" })).toHaveAttribute("aria-checked", "true");
    await dlg.locator("input[multiple]").setInputFiles("icon-192.png");
    await dlg.getByRole("button", { name: "업로드", exact: true }).click();
    await expect(dlg).not.toBeVisible();
    const [row] = await mediaInserts(page);
    expect(row!.vis).toBe("public");
    expect(row).not.toHaveProperty("tags");
    expect(row).not.toHaveProperty("duration_sec");

    await page.goto("/app.html#/more/family");
    await expect(page.getByRole("button", { name: /가족 초대/ })).toBeVisible();
    await expect(page.locator(".invite-card")).toHaveCount(0);
  });
});

test.describe("올리기 (006 있음)", () => {
  test("2) 기본은 👨‍👩‍👧 초대한 가족 (v8.6) · 메모 · 태그(정해진 것 + 직접) 가 그대로 저장된다 · id 는 앱이 정한 uuid", async ({ page }) => {
    await open(page, { role: "admin", photos: 0, privatePhotos: 0, albumReady: true }, "#/gallery");
    const dlg = await openUpload(page);
    await expect(dlg.getByRole("radio", { name: "👨‍👩‍👧 초대한 가족" })).toHaveAttribute("aria-checked", "true");
    await dlg.locator("input[multiple]").setInputFiles("icon-192.png");
    await dlg.getByLabel("한 줄 메모").fill("처음으로 눈을 맞춘 날");
    await dlg.getByRole("button", { name: "첫 목욕" }).click();
    await expect(dlg.getByRole("button", { name: /첫 목욕/ })).toHaveAttribute("aria-pressed", "true");
    await dlg.getByLabel("태그 직접 입력").fill("#첫 뒤집기");
    await dlg.getByLabel("태그 직접 입력").press("Enter");
    await expect(dlg.getByRole("button", { name: "첫 뒤집기 태그 빼기" })).toBeVisible();
    await dlg.getByRole("button", { name: "업로드", exact: true }).click();
    await expect(dlg).not.toBeVisible();
    const [row] = await mediaInserts(page);
    expect(row).toMatchObject({ vis: "public", caption: "처음으로 눈을 맞춘 날", tags: ["첫 목욕", "첫 뒤집기"], type: "image" });
    expect(row).not.toHaveProperty("duration_sec");
    expect(row!.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  test("3) 파일마다 촬영 시각을 고치면 생후 N일이 따라가고 그대로 저장된다", async ({ page }) => {
    const born = daysAgo(2);
    await open(page, { role: "admin", photos: 0, privatePhotos: 0, albumReady: true, birthDate: ymd(born) }, "#/gallery");
    const dlg = await openUpload(page);
    await dlg.locator("input[multiple]").setInputFiles(["icon-192.png", "icon-512.png"]);
    await expect(dlg.locator("li.upload-item")).toHaveCount(2);
    await dlg.getByLabel("1번째 촬영 시각").fill(localInput(daysAgo(1), "10:00"));
    await dlg.getByLabel("2번째 촬영 시각").fill(localInput(born, "09:30"));
    await expect(dlg.getByRole("listitem", { name: "1번째 사진" })).toContainText("👶 생후 2일");
    await expect(dlg.getByRole("listitem", { name: "2번째 사진" })).toContainText("👶 태어난 날");
    await dlg.getByRole("button", { name: "업로드", exact: true }).click();
    await expect(dlg).not.toBeVisible();
    const rows = await mediaInserts(page);
    expect(rows).toHaveLength(2);
    const days = await page.evaluate((rs) => rs.map((r: any) => { const d = new Date(r.captured_at); return `${d.getDate()} ${d.getHours()}:${d.getMinutes()}`; }), rows);
    expect(days.sort()).toEqual([`${daysAgo(1).getDate()} 10:0`, `${born.getDate()} 9:30`].sort());   // 여러 장을 같이 올려서 순서는 바뀔 수 있다
  });

  test("4) 영상: 길이를 읽고 첫 장면을 미리보기·썸네일로, 원본은 type=video · duration_sec · mime 과 함께", async ({ page }) => {
    await open(page, { role: "admin", photos: 0, privatePhotos: 0, albumReady: true }, "#/gallery");
    const dlg = await openUpload(page);
    await expect(dlg.locator("input[multiple]")).toHaveAttribute("accept", "image/*,video/mp4,video/quicktime");
    await dlg.locator("input[multiple]").setInputFiles({ name: "clip.mp4", mimeType: "video/mp4", buffer: Buffer.alloc(4096, 1) });
    const item = dlg.getByRole("listitem", { name: "1번째 영상" });
    await expect(item).toContainText("▶ 0:13");
    await expect(item.locator("video")).toHaveCount(0);   // 고르는 목록에서 영상을 틀지 않는다 (느려서) — 작은 첫 장면만
    await dlg.getByRole("button", { name: "업로드", exact: true }).click();
    await expect(dlg).not.toBeVisible();
    const ups = (await calls(page)).filter((c) => c.op === "upload");
    expect(ups.find((u) => /_o\.mp4$/.test(u.path!))?.type).toBe("video/mp4");
    expect(ups.some((u) => /_p\.jpg$/.test(u.path!))).toBe(true);
    expect(ups.some((u) => /_t\.jpg$/.test(u.path!))).toBe(true);
    const [row] = await mediaInserts(page);
    expect(row).toMatchObject({ type: "video", duration_sec: 12.5, mime: "video/mp4", vis: "public", width: 640, height: 360 });
    expect(row!.storage_path).toMatch(/_o\.mp4$/);
    expect(row!.preview_path).toMatch(/_p\.jpg$/);
  });

  test("5) 너무 큰 사진(20MB↑)·영상(100MB↑)·긴 영상(60초↑)은 고를 때 거르고 보내지 않는다", async ({ page }) => {
    await open(page, { role: "admin", photos: 0, privatePhotos: 0, albumReady: true }, "#/gallery");
    await page.evaluate(() => { (window as any).__VID_DUR = 75; });
    const dlg = await openUpload(page);
    await putFiles(page, [
      { name: "big.jpg", type: "image/jpeg", mb: 21 },
      { name: "big.mp4", type: "video/mp4", mb: 101 },
      { name: "long.mov", type: "video/quicktime", mb: 1 },
    ]);
    const items = dlg.locator("li.upload-item");
    await expect(items).toHaveCount(3);
    await expect(items.nth(0)).toHaveAttribute("data-status", "rejected");
    await expect(items.nth(0)).toContainText("사진이 너무 커요");
    await expect(items.nth(1)).toContainText("영상이 너무 커요");
    await expect(items.nth(2)).toContainText("영상이 너무 길어요 (1:15)");
    await expect(dlg.getByRole("button", { name: "업로드", exact: true })).toBeDisabled();
    expect((await calls(page)).some((c) => c.op === "upload")).toBe(false);
  });

  test("6) 하나가 실패하면 실패한 것만 다시 올린다", async ({ page }) => {
    await open(page, { role: "admin", photos: 0, privatePhotos: 0, albumReady: true }, "#/gallery");
    await page.evaluate(() => { (window as any).__E2E.failUpload = [1]; });   // 첫 원본 업로드가 실패
    const dlg = await openUpload(page);
    await dlg.locator("input[multiple]").setInputFiles(["icon-192.png", "icon-512.png"]);
    await dlg.getByRole("button", { name: "업로드", exact: true }).click();
    await expect(dlg.getByRole("listitem", { name: "1번째 사진" })).toHaveAttribute("data-status", "fail");
    await expect(dlg.getByRole("listitem", { name: "2번째 사진" })).toHaveAttribute("data-status", "done");
    expect(await mediaInserts(page)).toHaveLength(1);
    await dlg.getByRole("button", { name: "실패한 1개 다시 올리기" }).click();
    await expect(dlg).not.toBeVisible();
    const rows = await mediaInserts(page);
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((r) => r.id)).size).toBe(2);
    const originals = (await calls(page)).filter((c) => c.op === "upload" && /_o\./.test(c.path!));
    expect(originals).toHaveLength(3);          // 실패 1 + 성공 1 + 다시 1 (성공한 것은 다시 안 보낸다)
  });

  test("7) 저장됐는데 응답만 끊겼으면, 다시 올려도 한 번만 등록된다 (23505 = 성공)", async ({ page }) => {
    await open(page, { role: "admin", photos: 0, privatePhotos: 0, albumReady: true }, "#/gallery");
    await page.evaluate(() => { (window as any).__E2E.insertLost = 1; });
    const dlg = await openUpload(page);
    await dlg.locator("input[multiple]").setInputFiles("icon-192.png");
    await dlg.getByRole("button", { name: "업로드", exact: true }).click();
    await expect(dlg.getByRole("listitem", { name: "1번째 사진" })).toHaveAttribute("data-status", "fail");
    await dlg.getByRole("button", { name: "실패한 1개 다시 올리기" }).click();
    await expect(dlg).not.toBeVisible();
    const c = await calls(page);
    const first = c.find((x) => x.op === "insert" && x.t === "media")!;
    const dup = c.find((x) => x.op === "insertDup" && x.t === "media")!;
    expect(dup.row!.id).toBe(first.row!.id);
    const n = await page.evaluate((id) => (window as any).__E2E.db.media.filter((m: any) => m.id === id).length, first.row!.id);
    expect(n).toBe(1);
  });
});

test.describe("사진 탭", () => {
  test("8) 촬영일 머리글(생후 N일) · 영상 칸 ▶ m:ss · 전체/사진/영상", async ({ page }) => {
    await open(page, {
      role: "admin", photos: 3, privatePhotos: 0, albumReady: true, birthDate: ymd(daysAgo(3)),
      mediaPatch: { m1: { type: "video", duration_sec: 75, caption: "첫 웃음 영상" } },
    }, "#/gallery");
    const heads = page.locator(".day-head");
    await expect(heads).toHaveCount(3);
    await expect(heads.nth(0)).toContainText("생후 4일");
    await expect(heads.nth(1)).toContainText("생후 3일");
    await expect(heads.nth(0)).toHaveText(/\d+월 \d+일 \([일월화수목금토]\)/);
    await expect(page.locator(".video-len")).toHaveText("1:15");
    await expect(page.locator(".video-badge")).toHaveCount(1);

    const tabs = page.getByRole("tablist", { name: "사진·영상 보기" });
    await tabs.getByRole("tab", { name: "영상" }).click();
    await expect(page.locator('button[aria-label$="영상 열기"]')).toHaveCount(1);
    await expect(page.locator('button[aria-label$="사진 열기"]')).toHaveCount(0);
    await tabs.getByRole("tab", { name: "사진" }).click();
    await expect(page.locator('button[aria-label$="사진 열기"]')).toHaveCount(2);
    await expect(page.locator('button[aria-label$="영상 열기"]')).toHaveCount(0);
    await tabs.getByRole("tab", { name: "전체" }).click();
    await expect(page.locator('button[aria-label$="열기"][aria-label*="님의"]')).toHaveCount(3);
  });

  test("9) 부모는 영상을 재생하고 메모·태그를 본다", async ({ page }) => {
    await open(page, {
      role: "admin", photos: 1, privatePhotos: 0, albumReady: true,
      mediaPatch: { m0: { type: "video", duration_sec: 12, caption: "첫 웃음", tags: ["첫 웃음"], storage_path: "fam-1/2026/12/v_o.mp4" } },
    }, "#/gallery");
    await page.locator('button[aria-label$="영상 열기"]').click();
    const d = page.getByRole("dialog", { name: "사진 상세" });
    await expect(d.locator("video[controls]")).toHaveCount(1);
    await d.getByRole("button", { name: "사진 정보" }).click();
    await expect(d.locator(".photo-memo")).toHaveText("첫 웃음");
    await expect(d.locator(".photo-tags")).toContainText("첫 웃음");
    await expect(d.getByRole("button", { name: "⬇️ 다운로드" })).toBeVisible();
    await d.getByRole("button", { name: "더보기" }).click();
    await expect(d.getByRole("button", { name: "✏️ 수정" })).toBeVisible();
    await expect(d.getByRole("button", { name: "날짜 도장 찍어 저장" })).toHaveCount(0);   // 영상엔 도장 없음
  });

  test("10) 초대 가족(family)은 수정·삭제·원본 받기가 없고, 영상은 첫 장면과 안내만", async ({ page }) => {
    await open(page, {
      role: "family", photos: 2, privatePhotos: 0, albumReady: true,
      mediaPatch: { m0: { type: "video", duration_sec: 12, uploaded_by: "22222222-2222-2222-2222-222222222222" } },
    }, "#/gallery");
    await page.locator('button[aria-label$="영상 열기"]').click();
    const d = page.getByRole("dialog", { name: "사진 상세" });
    await expect(d.getByText("지금은 첫 장면만 볼 수 있어요", { exact: false })).toBeVisible();
    await expect(d.locator("video")).toHaveCount(0);
    await d.getByRole("button", { name: "더보기" }).click();     // 가족은 '가리기 요청'만
    await expect(d.getByRole("button", { name: "🚩 이 사진 가리기 요청" })).toBeVisible();
    for (const name of ["⬇️ 다운로드", "✏️ 수정", "🗑️ 삭제", "날짜 도장 찍어 저장"]) {
      await expect(d.getByRole("button", { name })).toHaveCount(0);
    }
    await d.getByRole("button", { name: "사진 정보" }).click();
    await expect(d.getByText("수정·삭제·원본 받기는 엄마·아빠만", { exact: false })).toBeVisible();
    // 사진도 마찬가지 (본인이 올린 사진이라도)
    await d.getByRole("button", { name: "다음 사진" }).click();
    await expect(d.getByRole("button", { name: "⬇️ 다운로드" })).toHaveCount(0);
    await expect(d.getByRole("button", { name: "✏️ 수정" })).toHaveCount(0);
    expect((await calls(page)).some((c) => c.op === "upload" || c.op === "update")).toBe(false);
  });

  test("11) 👪 부모만 사진은 초대 가족에게 오지 않는다 (RLS)", async ({ page }) => {
    await open(page, { role: "family", photos: 3, privatePhotos: 0, albumReady: true, mediaPatch: { m1: { vis: "parents" } } }, "#/gallery");
    await expect(page.locator('button[aria-label$="사진 열기"]')).toHaveCount(2);
  });

  test("12) 홈 '📸 최근 사진' 에 영상도 영상이라고 나온다 · 사진 올리기", async ({ page }) => {
    await open(page, { role: "admin", photos: 4, privatePhotos: 0, albumReady: true, birthDate: ymd(daysAgo(3)), mediaPatch: { m0: { type: "video", duration_sec: 5 } } });
    const card = page.locator(".recent-photos");
    await expect(card.getByRole("button", { name: `${ymd(new Date())} 영상 보기` })).toBeVisible();
    await expect(card.getByRole("button", { name: / 사진 보기$/ })).toHaveCount(2);
    await card.getByRole("button", { name: "📷 사진 올리기" }).click();
    await expect(page.getByRole("dialog", { name: "📷 사진 업로드" }).getByRole("radio", { name: "👪 부모만" })).toBeVisible();
  });
});

test.describe("성장 기록 ↔ 사진", () => {
  test("13) '📷 사진 연결' 로 골라 저장하면 mediaIds 만 적는다", async ({ page }) => {
    await open(page, { role: "admin", photos: 3, privatePhotos: 0 }, "#/records/growth");
    await page.getByRole("button", { name: "📷 사진 연결" }).click();
    const pick = page.getByRole("dialog", { name: "📷 사진 연결" });
    await pick.locator(".media-picker button").nth(1).click();
    await expect(pick.locator(".media-picker button").nth(1)).toHaveAttribute("aria-pressed", "true");
    await pick.getByRole("button", { name: "연결 (1)" }).click();
    await expect(page.getByRole("button", { name: "📷 사진 연결 (1)" })).toBeVisible();
    await expect(page.locator(".photo-link .linked-thumb")).toHaveCount(1);
    await page.getByLabel(/몸무게/).first().fill("4.2");
    await page.getByRole("button", { name: "성장 기록 추가" }).click();
    await expect.poll(async () => (await calls(page)).find((c) => c.op === "insert" && c.t === "records")?.row?.data?.mediaIds).toEqual(["m1"]);
  });

  test("14) 볼 수 없는 사진(남의 나만보기)은 연결돼 있어도 안 보인다", async ({ page }) => {
    const at = new Date(Date.now() - 3600_000).toISOString();
    await open(page, {
      role: "parent", photos: 3, privatePhotos: 1, privateOwner: "other",
      extraRecords: [{ id: "g1", type: "growth", at, created_at: at, data: { weight: 4.1, mediaIds: ["m0", "m1", "m2"] } }],
    }, "#/records/growth");
    const linked = page.locator(".linked-photos");
    await expect(linked).toHaveAttribute("aria-label", "연결한 사진 2장");
    await expect(linked.getByRole("img", { name: /비밀사진/ })).toHaveCount(0);
    // id 로 다시 조회한다 (파일을 복사하지 않는다)
    expect(await page.evaluate(() => (window as any).__E2E.reads.some((r: any) => r.t === "media" && Array.isArray(r.eq.id)))).toBe(true);
  });
});

test.describe("가족 초대", () => {
  test("15) 코드·만료일이 보이고, 링크 공유 · 새 코드(7일) · 초대 취소", async ({ page }) => {
    const exp = new Date(Date.now() + 5 * 86400000 - 60_000);
    await page.addInitScript(() => {
      (navigator as any).share = (d: unknown) => { (window as any).__shared = d; return Promise.resolve(); };
    });
    await open(page, { role: "admin", photos: 0, privatePhotos: 0, albumReady: true, inviteExpiresAt: exp.toISOString() }, "#/more/family");
    const card = page.locator(".invite-card");
    await expect(card.locator(".invite-code")).toHaveText("AB3K9Z");
    await expect(card.locator(".invite-expiry")).toHaveText(`${exp.getMonth() + 1}월 ${exp.getDate()}일까지 (5일 남음)`);
    await expect(card.getByLabel("초대 링크")).toHaveValue(/\/app\.html\?invite=AB3K9Z$/);

    await card.getByRole("button", { name: "💌 초대 링크 공유" }).click();
    await expect.poll(() => page.evaluate(() => (window as any).__shared?.url)).toMatch(/\?invite=AB3K9Z$/);

    await card.getByRole("button", { name: "새 코드 (7일)" }).click();
    await page.getByRole("dialog", { name: "확인" }).getByRole("button", { name: "새 코드", exact: true }).click();
    await expect(card.locator(".invite-code")).toHaveText("NEW7DY");
    await expect(card.locator(".invite-expiry")).toContainText("(7일 남음)");
    expect((await calls(page)).find((c) => c.fn === "reset_invite_code")?.args).toEqual({ p_days: 7 });

    await card.getByRole("button", { name: "초대 취소" }).click();
    await page.getByRole("dialog", { name: "확인" }).getByRole("button", { name: "초대 취소" }).click();
    await expect(card.locator(".invite-code")).toHaveText("없음");
    await expect(card.locator(".invite-expiry")).toContainText("초대 취소됨");
    expect((await calls(page)).some((c) => c.fn === "revoke_invite")).toBe(true);
  });

  test("16) ?invite= 링크로 열면 가입 화면에 코드가 채워지고, 주소에서는 지운다", async ({ page }) => {
    await serveVendorLocally(page);
    await page.route("**/supabase-config.js", (r) =>
      r.fulfill({ contentType: "application/javascript", body: stubScript({ loggedOut: true }) }));
    await page.goto("/app.html?invite=ab3k9z", { waitUntil: "load" });
    await expect(page.getByLabel("초대코드")).toHaveValue("AB3K9Z");
    expect(await page.evaluate(() => location.search)).toBe("");
  });

  test("17) 모양이 이상한 ?invite= 는 무시한다", async ({ page }) => {
    await serveVendorLocally(page);
    await page.route("**/supabase-config.js", (r) =>
      r.fulfill({ contentType: "application/javascript", body: stubScript({ loggedOut: true }) }));
    await page.goto("/app.html?invite=%3Cscript%3E", { waitUntil: "load" });
    await expect(page.getByRole("button", { name: /로그인/ }).first()).toBeVisible();
    await expect(page.getByLabel("초대코드")).toHaveCount(0);
  });
});

test.describe("DB 수정 카드 · 006", () => {
  const SQL = `window.TotoSQL = {
    chunks: [{ n: 1, title: "1번", sql: "-- a" }, { n: 2, title: "2번", sql: "-- b" }],
    all: "-- all",
    album: { id: "006", label: "006 앨범", probe: "album_features", requires: ["004", "005"],
      chunks: [{ n: 6, step: "006", label: "006 앨범", title: "6번", sql: "-- six" }, { n: 7, step: "006", label: "006 앨범", title: "7번", sql: "-- seven" }],
      all: "-- album all" } };`;

  test("18) 아직이면 006 단계 조각과 '전체 한 번에' 가 따로 보인다", async ({ page, context }) => {
    // WebKit 은 clipboard 권한을 모른다 — 없으면 앱이 SQL 을 화면에 펼쳐 보여 주고, 그래도 체크가 남는다
    await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
    await open(page, { role: "admin", photos: 0, privatePhotos: 0, albumReady: false }, "#/more/dbfix", { sql: SQL });
    const box = page.locator(".dbfix-006");
    await expect(box.locator(".dbfix-006-status")).toContainText("006 앨범: 아직 DB 에 없거나 예전 판이에요");
    await expect(box.getByRole("button", { name: "006 앨범 6번 SQL 복사" })).toBeVisible();
    await expect(box.getByRole("button", { name: "006 앨범 전체 한 번에 복사" })).toBeVisible();
    await box.getByRole("button", { name: "006 앨범 6번 SQL 복사" }).click();
    await expect(box.getByRole("button", { name: "006 앨범 6번 SQL 복사 (복사했음)" })).toBeVisible();
    await expect(page.locator(".dbfix-other")).toHaveCount(0);
  });

  test("19-b) 예전 006(관람자 사진 승인 전)만 적용돼 있으면 다시 실행하라고 조각을 보인다", async ({ page }) => {
    await open(page, { role: "admin", photos: 0, privatePhotos: 0, albumReady: true, albumVersion: 6 }, "#/more/dbfix", { sql: SQL });
    const box = page.locator(".dbfix-006");
    await expect(box.locator(".dbfix-006-status")).toContainText("예전 판");
    await expect(box.getByRole("button", { name: "006 앨범 6번 SQL 복사" })).toBeVisible();
  });

  test("19-c) 006 10장(또또 답장 하루 5번)이 없으면 다시 실행하라고 조각을 보인다", async ({ page }) => {
    await open(page, { role: "admin", photos: 0, privatePhotos: 0, albumReady: true, replyLimit: false }, "#/more/dbfix", { sql: SQL });
    const box = page.locator(".dbfix-006");
    await expect(box.locator(".dbfix-006-status")).toContainText("예전 판");
    await expect(box.locator(".dbfix-006-status")).toContainText("또또 답장(하루 5번)");
    await expect(box.getByRole("button", { name: "006 앨범 6번 SQL 복사" })).toBeVisible();
  });

  test("19) 적용돼 있으면 ✅ 만 보이고 조각은 숨긴다", async ({ page }) => {
    await open(page, { role: "admin", photos: 0, privatePhotos: 0, albumReady: true }, "#/more/dbfix", { sql: SQL });
    const box = page.locator(".dbfix-006");
    await expect(box.locator(".dbfix-006-status")).toContainText("✅ 006 앨범이 적용돼 있어요");
    await expect(box.getByRole("button", { name: /SQL 복사/ })).toHaveCount(0);
  });
});

test.describe("보안", () => {
  test("20) 인쇄 창에 메모·이름의 HTML 이 실행되지 않는다 (opener·popup 모두)", async ({ page, context }) => {
    await context.addInitScript(() => { window.print = () => { (window as any).__printed = 1; }; });
    const at = new Date(Date.now() - 600_000).toISOString();
    const evil = `<img src=x onerror="window.__xss=1">`;
    await open(page, {
      role: "admin", photos: 0, privatePhotos: 0,
      extraRecords: [{ id: "x1", type: "memo", at, created_at: at, creator_name: `<img src=x onerror="window.__xss=2">`, data: { text: evil } }],
    }, "#/more/backup");
    const popupP = page.waitForEvent("popup");
    await page.getByRole("button", { name: "🖨️ 인쇄/PDF" }).click();
    const popup = await popupP;
    await popup.waitForLoadState();
    await expect(popup.locator("table")).toContainText(evil);          // 글자로 보인다
    await expect(popup.locator("td img")).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(await popup.evaluate(() => (window as any).__xss)).toBeUndefined();
    expect(await page.evaluate(() => (window as any).__xss)).toBeUndefined();
  });

  test("21) 다른 계정이 로그인된 기기에 재설정 링크가 오면, 그 계정 이메일을 보여주고 묻는다 — 취소하면 그대로", async ({ page }) => {
    await open(page, { role: "admin", recoveryUser: { id: "33333333-3333-3333-3333-333333333333", email: "stranger@evil.test" } },
      "#access_token=tok123&refresh_token=ref456&expires_in=3600&token_type=bearer&type=recovery");
    const dlg = page.getByRole("dialog", { name: "다른 계정의 재설정 링크" });
    await expect(dlg).toBeVisible({ timeout: 20_000 });
    await expect(dlg).toContainText("stranger@evil.test");
    await expect(dlg).toContainText("me@t.com");
    await dlg.getByRole("button", { name: "취소" }).click();
    await expect(page.getByText("재설정 링크를 쓰지 않았어요", { exact: false })).toBeVisible();
    const c = await calls(page);
    expect(c.some((x) => x.op === "getUser" && (x as any).jwt === "tok123")).toBe(true);
    expect(c.some((x) => x.op === "setSession")).toBe(false);
    await expect(page.getByRole("dialog", { name: /새 비밀번호/ })).toHaveCount(0);
  });

  test("21-b) '그 계정으로 바꾸기' 를 눌러야 세션을 바꾸고, 그 뒤에야 새 비밀번호 창이 뜬다", async ({ page }) => {
    await open(page, { role: "admin", recoveryUser: { id: "33333333-3333-3333-3333-333333333333", email: "stranger@evil.test" } },
      "#access_token=tok123&refresh_token=ref456&expires_in=3600&token_type=bearer&type=recovery");
    const dlg = page.getByRole("dialog").filter({ hasText: "stranger@evil.test" });
    await expect(dlg).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("dialog")).toHaveCount(1);                 // 비밀번호 창은 아직
    expect((await calls(page)).some((x) => x.op === "setSession")).toBe(false);
    await dlg.getByRole("button", { name: "그 계정으로 바꾸기" }).click();
    await expect(page.getByRole("dialog", { name: "🔑 str…@e… 계정의 새 비밀번호 설정" })).toBeVisible();
    expect((await calls(page)).some((x) => x.op === "setSession")).toBe(true);
  });

  test("22) 같은 계정이면 묻지 않고, 로그아웃 상태면 창 제목에 가린 이메일을 보여준다", async ({ page }) => {
    await open(page, { loggedOut: true, recoveryUser: { id: "11111111-1111-1111-1111-111111111111", email: "scott.kim@example.com" } },
      "#access_token=tok123&refresh_token=ref456&expires_in=3600&token_type=bearer&type=recovery");
    await expect(page.getByRole("dialog", { name: "🔑 sco…@e… 계정의 새 비밀번호 설정" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("dialog", { name: "다른 계정의 재설정 링크" })).toHaveCount(0);
  });
});
