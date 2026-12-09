import { describe, it, expect, vi } from "vitest";
import {
  isDeskPath, deskKey, normalizeDeskUrl, isValidDeskKey, createDeskClient,
  estimateUsage, fmtBytes, SUPABASE_FREE_BYTES, VARIANT_BYTES_PER_PHOTO,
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
