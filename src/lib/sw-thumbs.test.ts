/* sw.js 썸네일 캐시 — 서비스워커를 가짜 환경(vm)에서 돌려 본다.
   · 썸네일·미리보기는 토큰을 뗀 경로로 담고, 두 번째부터는 네트워크를 안 탄다
   · 원본·인증 요청·다른 주소는 담지 않는다
   · 앱 버전이 바뀌어도(activate) 썸네일 캐시는 남는다 */
import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import vm from "node:vm";

type Res = { status: number; body: string; clone(): Res };
const mkRes = (body: string, status = 200): Res => ({ status, body, clone() { return mkRes(body, status); } });

function load(netStatus = 200) {
  const stores = new Map<string, Map<string, Res>>();
  const fetches: Array<{ url: string; init?: Record<string, unknown> }> = [];
  const listeners: Record<string, (e: unknown) => void> = {};
  const cacheOf = (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name)!;
    return {
      match: async (k: string) => m.get(k),
      put: async (k: string, r: Res) => { m.set(k, r); },
      keys: async () => [...m.keys()],
      delete: async (k: string) => m.delete(k),
    };
  };
  const ctx = {
    self: {
      location: { origin: "https://app.test" },
      addEventListener: (t: string, f: (e: unknown) => void) => { listeners[t] = f; },
      clients: { claim: async () => {} },
      skipWaiting: () => {},
    },
    caches: {
      open: async (n: string) => cacheOf(n),
      keys: async () => [...stores.keys()],
      delete: async (n: string) => stores.delete(n),
      match: async () => undefined,
    },
    fetch: async (url: string, init?: Record<string, unknown>) => { fetches.push({ url, init }); return mkRes("net:" + url, netStatus); },
    URL, console, Response: { error: () => mkRes("", 0) },
  };
  vm.runInNewContext(readFileSync("sw.js", "utf8"), ctx);
  const fire = async (url: string, headers: Record<string, string> = {}) => {
    let p = null as Promise<Res> | null;
    listeners.fetch!({
      request: { url, method: "GET", mode: "no-cors", headers: { has: (h: string) => h in headers } },
      respondWith: (x: Promise<Res>) => { p = x; },
    });
    return p ? await p : null;     // null = 서비스워커가 손대지 않음
  };
  return { stores, fetches, fire, listeners };
}

const SUPA = "https://abcd.supabase.co/storage/v1/object/sign/family-media/fam/2026/12/x";

describe("sw.js 썸네일 캐시", () => {
  let sw: ReturnType<typeof load>;
  beforeEach(() => { sw = load(); });

  it("썸네일은 두 번째부터 네트워크를 안 탄다 (토큰이 달라도)", async () => {
    const a = await sw.fire(`${SUPA}_t.jpg?token=AAA`);
    const b = await sw.fire(`${SUPA}_t.jpg?token=BBB`);
    expect(a!.status).toBe(200);
    expect(b!.body).toBe(a!.body);
    expect(sw.fetches).toHaveLength(1);
    expect(sw.fetches[0]!.init).toMatchObject({ mode: "cors", credentials: "omit" });
    expect([...sw.stores.get("toto-thumbs-v1")!.keys()]).toEqual([`${SUPA}_t.jpg`]);
  });

  it("미리보기(_p)도 담는다", async () => {
    await sw.fire(`${SUPA}_p.jpg?token=1`);
    await sw.fire(`${SUPA}_p.jpg?token=2`);
    expect(sw.fetches).toHaveLength(1);
  });

  it("원본·인증 헤더 요청·다른 주소는 손대지 않는다", async () => {
    expect(await sw.fire(`${SUPA}_o.jpg?token=1`)).toBeNull();
    expect(await sw.fire(`${SUPA}.mp4?token=1`)).toBeNull();
    expect(await sw.fire(`${SUPA}_t.jpg?token=1`, { authorization: "Bearer x" })).toBeNull();
    expect(await sw.fire(`https://evil.test/storage/v1/object/sign/family-media/a_t.jpg`)).toBeNull();
    expect(sw.stores.has("toto-thumbs-v1")).toBe(false);
  });

  it("실패 응답(403·404)은 담지 않는다 — 다음엔 다시 받는다", async () => {
    const bad = load(403);
    await bad.fire(`${SUPA}_t.jpg?token=1`);
    await bad.fire(`${SUPA}_t.jpg?token=2`);
    expect(bad.fetches).toHaveLength(2);
    expect(bad.stores.get("toto-thumbs-v1")?.size ?? 0).toBe(0);
  });

  it("앱 버전이 바뀌어도(activate) 썸네일 캐시는 남는다", async () => {
    await sw.fire(`${SUPA}_t.jpg?token=1`);
    sw.stores.set("toto-v1", new Map());
    let done = null as Promise<unknown> | null;
    sw.listeners.activate!({ waitUntil: (p: Promise<unknown>) => { done = p; } });
    await done;
    expect(sw.stores.has("toto-thumbs-v1")).toBe(true);
    expect(sw.stores.has("toto-v1")).toBe(false);
  });
});
