import { describe, it, expect, vi } from "vitest";
import {
  isDeskPath, deskKey, normalizeDeskUrl, isValidDeskKey, createDeskClient,
  estimateUsage, fmtBytes, SUPABASE_FREE_BYTES, VARIANT_BYTES_PER_PHOTO,
  deskError, parseBackupStatus, fmtBackupCounts, deskOrigin, isTrustedDesk, deskHost, DESK_TRUST_KEY, versionAtLeast,
} from "./deskStore";

describe("desk 경로", () => {
  it("접두사로 원본 위치를 가른다", () => {
    expect(isDeskPath("desk:fam-1/2026/12/a_o.jpg")).toBe(true);
    expect(isDeskPath("fam-1/2026/12/a_o.jpg")).toBe(false);
    expect(isDeskPath(null)).toBe(false);
    expect(deskKey("desk:fam-1/a.jpg")).toBe("fam-1/a.jpg");
    expect(deskKey("fam-1/a.jpg")).toBe("fam-1/a.jpg");
  });
  it("키는 가족id/…/파일.확장자 만 받는다", () => {
    expect(isValidDeskKey("fam-1/2026/12/abcd_o.jpg")).toBe(true);
    expect(isValidDeskKey("fam-1/../etc/passwd")).toBe(false);
    expect(isValidDeskKey("/fam-1/a.jpg")).toBe(false);
    expect(isValidDeskKey("fam-1//a.jpg")).toBe(false);
    expect(isValidDeskKey("fam-1/a")).toBe(false);
    expect(isValidDeskKey("fam-1/a.JPEG")).toBe(false);
    expect(isValidDeskKey("x".repeat(201) + ".jpg")).toBe(false);
  });
});

describe("normalizeDeskUrl", () => {
  it("https 만, 끝 슬래시는 떼고, 경로는 남긴다", () => {
    expect(normalizeDeskUrl(" https://toto.tail1234.ts.net/ ")).toBe("https://toto.tail1234.ts.net");
    expect(normalizeDeskUrl("https://home.example.com/photos/")).toBe("https://home.example.com/photos");
    expect(normalizeDeskUrl("http://192.168.0.10:8787")).toBeNull();     // 평문은 거절
    expect(normalizeDeskUrl("http://localhost:8787")).toBe("http://localhost:8787"); // 로컬 테스트만 허용
    expect(normalizeDeskUrl("https://a:b@host")).toBeNull();
    expect(normalizeDeskUrl("https://host/?x=1")).toBeNull();
    expect(normalizeDeskUrl("")).toBeNull();
    expect(normalizeDeskUrl("not a url")).toBeNull();
  });
});

function fakeFetch(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init: init || {} });
    return handler(url, init || {});
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

describe("createDeskClient", () => {
  const token = async () => "jwt-abc";

  it("주소가 이상하면 만들 때 막는다", () => {
    expect(() => createDeskClient({ url: "ftp://x", getToken: token })).toThrow(/https/);
  });

  it("health 는 30초 캐시, force 면 다시 묻는다", async () => {
    let t = 1_000_000;
    const f = fakeFetch(() => new Response(JSON.stringify({ ok: true, used: 10, free: 20, files: 3 }), { status: 200 }));
    const c = createDeskClient({ url: "https://d.test", getToken: token, fetchFn: f.fn, nowFn: () => t });
    expect(await c.health()).toEqual({ ok: true, used: 10, free: 20, files: 3, version: undefined });
    await c.health();
    expect(f.calls.length).toBe(1);
    t += 31_000;
    await c.health();
    expect(f.calls.length).toBe(2);
    await c.health(true);
    expect(f.calls.length).toBe(3);
    expect(f.calls[0]!.url).toBe("https://d.test/health");
  });

  it("연결이 안 되면 ok=false 와 사유", async () => {
    const f = fakeFetch(() => { throw new TypeError("Failed to fetch"); });
    const c = createDeskClient({ url: "https://d.test", getToken: token, fetchFn: f.fn });
    const h = await c.health();
    expect(h.ok).toBe(false);
    expect(h.error).toMatch(/연결/);
  });

  it("put 은 토큰을 붙여 PUT /o/<key>, 응답의 bytes 를 돌려준다", async () => {
    const f = fakeFetch(() => new Response(JSON.stringify({ bytes: 5 }), { status: 201 }));
    const c = createDeskClient({ url: "https://d.test/", getToken: token, fetchFn: f.fn });
    const r = await c.put("fam-1/2026/12/a_o.jpg", new Uint8Array([1, 2, 3, 4, 5]), "image/jpeg");
    expect(r.bytes).toBe(5);
    const { url, init } = f.calls[0]!;
    expect(url).toBe("https://d.test/o/fam-1/2026/12/a_o.jpg");
    expect(init.method).toBe("PUT");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer jwt-abc");
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe("image/jpeg");
  });

  it("put: 429·끊김이면 쉬었다 다시 올리고, 끝까지 안 되면 실패", async () => {
    let n = 0;
    const f = fakeFetch(() => {
      n++;
      if (n === 1) return new Response("", { status: 429 });
      if (n === 2) throw new TypeError("network");
      return new Response(JSON.stringify({ bytes: 1 }), { status: 201 });
    });
    const c = createDeskClient({ url: "https://d.test", getToken: token, fetchFn: f.fn, retryMs: [1, 1] });
    await expect(c.put("fam-1/a.jpg", new Uint8Array(1))).resolves.toEqual({ bytes: 1 });
    expect(n).toBe(3);
    const busy = createDeskClient({ url: "https://d.test", getToken: token, fetchFn: fakeFetch(() => new Response("", { status: 429 })).fn, retryMs: [1] });
    await expect(busy.put("fam-1/a.jpg", new Uint8Array(1))).rejects.toThrow();
  });

  it("이상한 키는 서버에 보내지도 않는다", async () => {
    const f = fakeFetch(() => new Response("", { status: 200 }));
    const c = createDeskClient({ url: "https://d.test", getToken: token, fetchFn: f.fn });
    await expect(c.put("../../etc/passwd", new Uint8Array(1))).rejects.toThrow(/경로/);
    expect(f.calls.length).toBe(0);
  });

  it("토큰이 없으면 요청 없이 실패", async () => {
    const f = fakeFetch(() => new Response("", { status: 200 }));
    const c = createDeskClient({ url: "https://d.test", getToken: async () => null, fetchFn: f.fn });
    await expect(c.get("fam-1/a.jpg")).rejects.toThrow(/로그인/);
    expect(f.calls.length).toBe(0);
  });

  it("HTTP 상태를 한국어 사유로 바꾼다", async () => {
    const mk = (status: number) => createDeskClient({ url: "https://d.test", getToken: token, fetchFn: fakeFetch(() => new Response("", { status })).fn });
    await expect(mk(401).get("fam-1/a.jpg")).rejects.toThrow(/로그인/);
    await expect(mk(403).get("fam-1/a.jpg")).rejects.toThrow(/권한/);
    await expect(mk(404).get("fam-1/a.jpg")).rejects.toThrow(/없어요/);
    await expect(mk(507).put("fam-1/a.jpg", new Uint8Array(1))).rejects.toThrow(/가득/);
    await expect(mk(500).get("fam-1/a.jpg")).rejects.toThrow(/HTTP 500/);
  });

  it("size 는 HEAD 의 content-length, 없으면 null · del 은 404 를 성공으로 본다", async () => {
    const f = fakeFetch((_u, init) => {
      if (init.method === "HEAD") return new Response(null, { status: 200, headers: { "content-length": "777" } });
      return new Response("", { status: 404 });
    });
    const c = createDeskClient({ url: "https://d.test", getToken: token, fetchFn: f.fn });
    expect(await c.size("fam-1/a.jpg")).toBe(777);
    await expect(c.del("fam-1/a.jpg")).resolves.toBeUndefined();
    const g = createDeskClient({ url: "https://d.test", getToken: token, fetchFn: fakeFetch(() => new Response(null, { status: 404 })).fn });
    expect(await g.size("fam-1/a.jpg")).toBeNull();
  });
});

describe("데스크탑 새 기능 (토큰·백업·409)", () => {
  const token = async () => "jwt-abc";
  const hdr = (init: RequestInit) => (init.headers || {}) as Record<string, string>;

  it("health 는 토큰이 있으면 같이 보내고, 줄어든 {ok, version} 응답도 받는다", async () => {
    const f = fakeFetch(() => new Response(JSON.stringify({ ok: true, version: "1.2.0" }), { status: 200 }));
    const c = createDeskClient({ url: "https://d.test", getToken: token, fetchFn: f.fn });
    const h = await c.health();
    expect(h).toEqual({ ok: true, used: undefined, free: undefined, files: undefined, version: "1.2.0" });
    expect(hdr(f.calls[0]!.init).Authorization).toBe("Bearer jwt-abc");
  });

  it("health 는 토큰이 없어도(또는 토큰 함수가 터져도) 묻는다", async () => {
    const f = fakeFetch(() => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const c = createDeskClient({ url: "https://d.test", getToken: async () => null, fetchFn: f.fn });
    expect((await c.health()).ok).toBe(true);
    expect(hdr(f.calls[0]!.init).Authorization).toBeUndefined();
    const g = fakeFetch(() => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const d = createDeskClient({ url: "https://d.test", getToken: async () => { throw new Error("x"); }, fetchFn: g.fn });
    expect((await d.health()).ok).toBe(true);
  });

  it("PUT 409 → HEAD 크기가 같으면 성공, 다르면 실패", async () => {
    const mk = (len: string) => fakeFetch((_u, init) => {
      if (init.method === "PUT") return new Response("", { status: 409 });
      return new Response(null, { status: 200, headers: { "content-length": len } });
    });
    const same = mk("3");
    const c = createDeskClient({ url: "https://d.test", getToken: token, fetchFn: same.fn });
    expect(await c.put("fam-1/a.jpg", new Uint8Array(3))).toEqual({ bytes: 3 });
    expect(same.calls.map((x) => x.init.method)).toEqual(["PUT", "HEAD"]);
    const diff = mk("9");
    const d = createDeskClient({ url: "https://d.test", getToken: token, fetchFn: diff.fn });
    await expect(d.put("fam-1/a.jpg", new Uint8Array(3))).rejects.toThrow(/이미 있는/);
  });

  it("deskError 는 서버 코드마다 한국어", () => {
    expect(deskError(409).message).toMatch(/이미 있는 파일/);
    expect(deskError(415).message).toMatch(/지원하지 않는 파일 형식/);
    expect(deskError(429).message).toMatch(/많아요/);
    expect(deskError(507).message).toMatch(/공간 부족/);
    expect(deskError(418).message).toMatch(/HTTP 418/);
  });

  it("backupStatus: 토큰을 붙이고, 404 면 available=false", async () => {
    const body = {
      enabled: true, running: false, at: "03:30", keepDays: 14, nextRunAt: "2026-12-11T03:30:00Z",
      lastRun: { startedAt: "2026-12-10T03:30:00Z", finishedAt: "2026-12-10T03:31:00Z", ok: true, error: null,
        counts: { records: 12, media: 5, albums: 1, files: 6, downloaded: 2, skipped: 4, failed: 0 }, bytes: 2048 },
    };
    const f = fakeFetch(() => new Response(JSON.stringify(body), { status: 200 }));
    const c = createDeskClient({ url: "https://d.test", getToken: token, fetchFn: f.fn });
    const s = await c.backupStatus();
    expect(f.calls[0]!.url).toBe("https://d.test/backup/status");
    expect(hdr(f.calls[0]!.init).Authorization).toBe("Bearer jwt-abc");
    expect(s).toMatchObject({ available: true, enabled: true, at: "03:30", keepDays: 14, lastRun: "2026-12-10T03:31:00Z", ok: true, bytes: 2048 });
    expect(s.counts.records).toBe(12);
    const n = createDeskClient({ url: "https://d.test", getToken: token, fetchFn: fakeFetch(() => new Response("", { status: 404 })).fn });
    expect((await n.backupStatus()).available).toBe(false);
    const e = createDeskClient({ url: "https://d.test", getToken: token, fetchFn: fakeFetch(() => new Response("", { status: 403 })).fn });
    await expect(e.backupStatus()).rejects.toThrow(/권한/);
  });

  it("backupRun: 202 시작 · 409 이미 진행 중 · 503/404 는 사유", async () => {
    const mk = (status: number) => createDeskClient({ url: "https://d.test", getToken: token, fetchFn: fakeFetch(() => new Response("", { status })).fn });
    expect(await mk(202).backupRun()).toEqual({ started: true, running: true });
    expect(await mk(409).backupRun()).toEqual({ started: false, running: true });
    await expect(mk(503).backupRun()).rejects.toThrow(/꺼져/);
    await expect(mk(404).backupRun()).rejects.toThrow(/백업 기능이 없어요/);
    const f = fakeFetch(() => new Response("", { status: 202 }));
    await createDeskClient({ url: "https://d.test", getToken: token, fetchFn: f.fn }).backupRun();
    expect(f.calls[0]!.init.method).toBe("POST");
    expect(f.calls[0]!.url).toBe("https://d.test/backup/run");
  });
});

describe("parseBackupStatus / fmtBackupCounts", () => {
  it("lastRun 이 null 이면 아직 안 한 것", () => {
    const s = parseBackupStatus({ enabled: false, reason: "no-account", lastRun: null });
    expect(s).toMatchObject({ enabled: false, reason: "no-account", lastRun: null, ok: null, counts: {}, bytes: null });
  });
  it("옛 모양(lastRun 문자열 + 위층 counts)도 받는다, 이상한 값은 버린다", () => {
    const s = parseBackupStatus({ lastRun: "2026-12-01T00:00:00Z", ok: false, error: "boom", counts: { photos: 3, bad: "x" }, keepDays: "7" });
    expect(s).toMatchObject({ lastRun: "2026-12-01T00:00:00Z", ok: false, error: "boom", counts: { photos: 3 }, keepDays: null });
    expect(parseBackupStatus(null).enabled).toBe(true);
  });
  it("개수를 한국어로", () => {
    expect(fmtBackupCounts({ records: 3, media: 5, failed: 1 })).toBe("기록 3건 · 사진 5장 · 실패 1개");
    expect(fmtBackupCounts({ odd: 2 })).toBe("odd 2");
    expect(fmtBackupCounts(null)).toBe("");
  });
});

describe("데스크탑 주소 확인", () => {
  it("출처만 비교한다", () => {
    expect(DESK_TRUST_KEY).toBe("toto-desk-trusted");
    expect(deskOrigin("https://home.example.com/photos/")).toBe("https://home.example.com");
    expect(deskOrigin("http://evil.example.com")).toBeNull();
    expect(isTrustedDesk("https://home.example.com/x", "https://home.example.com")).toBe(true);
    expect(isTrustedDesk("https://evil.example.com", "https://home.example.com")).toBe(false);
    expect(isTrustedDesk("https://home.example.com", null)).toBe(false);
    expect(isTrustedDesk("garbage", "garbage")).toBe(false);
    expect(deskHost("https://home.example.com:8443/p")).toBe("home.example.com:8443");
    expect(deskHost("nope")).toBe("");
  });
});

describe("estimateUsage", () => {
  it("원본이 데스크탑에 있으면 Supabase 에는 미리보기 몫만 센다", () => {
    const MB = 1024 ** 2;
    const u = estimateUsage([
      { storagePath: "fam-1/a_o.jpg", bytes: 3 * MB },
      { storagePath: "desk:fam-1/b_o.jpg", bytes: 4 * MB },
      { storagePath: "fam-1/c_o.jpg", bytes: null },         // 크기 모름 → 평균치
    ], false);
    expect(u.photos).toBe(3);
    expect(u.onDesk).toBe(1);
    expect(u.deskBytes).toBe(4 * MB);
    expect(u.supabaseBytes).toBe(3 * MB + 3.2 * MB + 3 * VARIANT_BYTES_PER_PHOTO);
    expect(u.pct).toBeCloseTo((u.supabaseBytes / SUPABASE_FREE_BYTES) * 100, 0);
  });
  it("원본을 데스크탑으로 보내면 남은 장수가 훨씬 많다", () => {
    const a = estimateUsage([], false);
    const b = estimateUsage([], true);
    expect(a.roomPhotos).toBeLessThan(400);
    expect(b.roomPhotos).toBeGreaterThan(2000);
  });
});

describe("fmtBytes", () => {
  it("단위를 고른다", () => {
    expect(fmtBytes(500)).toBe("500 B");
    expect(fmtBytes(20 * 1024)).toBe("20 KB");
    expect(fmtBytes(3.25 * 1024 ** 2)).toBe("3.3 MB");
    expect(fmtBytes(1.5 * 1024 ** 3)).toBe("1.50 GB");
    expect(fmtBytes(2 * 1024 ** 4)).toBe("2.00 TB");
    expect(fmtBytes(null)).toBe("-");
  });
});

describe("영상 — 바로 재생 주소와 첫 장면", () => {
  const KEY = "fam-1/2026/12/v_o.mov";
  const token = async () => "tok";
  it("서명 주소: 서버가 준 그 키의 경로만 쓴다", async () => {
    const f = fakeFetch((_url, init) => {
      expect(init.method).toBe("POST");
      expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
      return new Response(JSON.stringify({ path: `/o/${KEY}?st=1234567890123.abc`, expiresAt: 1 }), { status: 200 });
    });
    const c = createDeskClient({ url: "https://d.test/photos", getToken: token, fetchFn: f.fn });
    expect(await c.streamUrl(KEY)).toBe(`https://d.test/photos/o/${KEY}?st=1234567890123.abc`);
    expect(f.calls[0]?.url).toBe(`https://d.test/photos/sign/${KEY}`);
  });
  it("서명 주소: 옛 서버(404)·엉뚱한 경로·끊김·이상한 키는 null", async () => {
    const mk = (h: Parameters<typeof fakeFetch>[0]) => createDeskClient({ url: "https://d.test", getToken: token, fetchFn: fakeFetch(h).fn });
    expect(await mk(() => new Response("{}", { status: 404 })).streamUrl(KEY)).toBeNull();
    expect(await mk(() => new Response(JSON.stringify({ path: "/o/fam-9/other_o.mov?st=1.a" }), { status: 200 })).streamUrl(KEY)).toBeNull();
    expect(await mk(() => new Response(JSON.stringify({ path: "https://evil.test/x" }), { status: 200 })).streamUrl(KEY)).toBeNull();
    expect(await mk(() => { throw new TypeError("net"); }).streamUrl(KEY)).toBeNull();
    expect(await mk(() => new Response("{}", { status: 200 })).streamUrl("../x.mov")).toBeNull();
  });
  it("첫 장면: jpg 를 받고, 바쁘면(429) 다시, 없으면(501) null", async () => {
    let n = 0;
    const f = fakeFetch(() => {
      n++;
      if (n === 1) return new Response("{}", { status: 429 });
      return new Response(new Uint8Array(300), { status: 200, headers: { "Content-Type": "image/jpeg" } });
    });
    const c = createDeskClient({ url: "https://d.test", getToken: token, fetchFn: f.fn, retryMs: [1] });
    const b = await c.frame(KEY, "t");
    expect(b && b.size).toBe(300);
    expect(f.calls.map((x) => x.url)).toEqual([`https://d.test/o/${KEY}?frame=t`, `https://d.test/o/${KEY}?frame=t`]);
    const none = createDeskClient({ url: "https://d.test", getToken: token, fetchFn: fakeFetch(() => new Response("{}", { status: 501 })).fn });
    expect(await none.frame(KEY, "p")).toBeNull();
    const tiny = createDeskClient({ url: "https://d.test", getToken: token, fetchFn: fakeFetch(() => new Response("x", { status: 200 })).fn });
    expect(await tiny.frame(KEY, "p")).toBeNull();
  });
});

describe("집에서 받는 미리보기", () => {
  const KEY = "fam-1/2026/12/a_p.jpg";
  const setup = (version: string | undefined, photo: () => Response | Promise<Response>) => {
    const urls: string[] = [];
    const fetchFn = (async (u: string, init: RequestInit) => {
      urls.push(String(u));
      if (String(u).endsWith("/health")) return new Response(JSON.stringify({ ok: true, version }), { status: 200 });
      expect((init.headers as Record<string, string>).Authorization).toBe("Bearer t");
      return photo();
    }) as unknown as typeof fetch;
    return { urls, c: createDeskClient({ url: "https://desk.test", getToken: async () => "t", fetchFn }) };
  };
  const jpg = () => new Response(new Uint8Array(300), { status: 200, headers: { "Content-Type": "image/jpeg" } });

  it("1.3.0 서버면 /p/<키> 로 받는다", async () => {
    const { urls, c } = setup("1.3.0", jpg);
    const r = await c.preview(KEY);
    expect(r.blob?.size).toBe(300); expect(r.down).toBe(false);
    expect(urls).toEqual(["https://desk.test/health", `https://desk.test/p/${KEY}`]);
  });
  it("옛 서버·원본 키면 사진을 청하지 않는다", async () => {
    const old = setup("1.2.0", jpg);
    expect(await old.c.preview(KEY)).toEqual({ blob: null, down: false });
    expect(old.urls).toEqual(["https://desk.test/health"]);
    const o = setup("1.3.0", jpg);
    expect((await o.c.preview("fam-1/2026/12/a_o.jpg")).blob).toBeNull();
    expect(o.urls).toEqual([]);
  });
  it("못 보는 사진(403)은 그 사진만, 끊김·500 은 서버가 안 되는 것", async () => {
    expect(await setup("1.3.0", () => new Response("{}", { status: 403 })).c.preview(KEY)).toEqual({ blob: null, down: false });
    expect(await setup("1.3.0", () => new Response("{}", { status: 500 })).c.preview(KEY)).toEqual({ blob: null, down: true });
    expect(await setup("1.3.0", () => { throw new TypeError("Failed to fetch"); }).c.preview(KEY)).toEqual({ blob: null, down: true });
  });
  it("그림이 아니면(오류 화면 등) 쓰지 않는다", async () => {
    const html = () => new Response("<html>".repeat(50), { status: 200, headers: { "Content-Type": "text/html" } });
    expect((await setup("1.3.0", html).c.preview(KEY)).blob).toBeNull();
  });
  it("판 번호는 숫자로 견준다", () => {
    expect(["1.3.0", "1.10.0", "2.0"].every((v) => versionAtLeast(v, "1.3.0"))).toBe(true);
    expect(["1.2.9", "0.9", "", undefined, "x"].some((v) => versionAtLeast(v, "1.3.0"))).toBe(false);
  });
});
