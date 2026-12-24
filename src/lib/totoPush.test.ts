// @vitest-environment node
import { describe, it, expect } from "vitest";
import { b64u, unb64u, importVapid, vapidJwt, encryptPayload, handle, REPLY_DELAY_MS, type Env } from "../../supabase/functions/toto-push/index";

/* 📣 새 소식 알림 (supabase/functions/toto-push) — VAPID 서명 · 내용 암호화 · 권한 흐름 */

const enc = new TextEncoder();
const ab = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;

async function vapidPair() {
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey));
  const jwk = await crypto.subtle.exportKey("jwk", k.privateKey);
  return { pub: b64u(pub), priv: String(jwk.d), verifyKey: k.publicKey };
}
// 받는 쪽(브라우저) 흉내 — 구독 키와 복호화
async function browser() {
  const k = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const hk = async (salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number) => {
    const key = await crypto.subtle.importKey("raw", ab(ikm), "HKDF", false, ["deriveBits"]);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: ab(salt), info: ab(info) }, key, len * 8));
  };
  const decrypt = async (body: Uint8Array) => {
    const salt = body.slice(0, 16);
    const rs = new DataView(body.buffer, body.byteOffset + 16, 4).getUint32(0);
    const idlen = body[20]!;
    const asPub = body.slice(21, 21 + idlen);
    const ct = body.slice(21 + idlen);
    const asKey = await crypto.subtle.importKey("raw", ab(asPub), { name: "ECDH", namedCurve: "P-256" }, false, []);
    const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: asKey }, k.privateKey, 256));
    const info = new Uint8Array([...enc.encode("WebPush: info\0"), ...pub, ...asPub]);
    const ikm = await hk(auth, ecdh, info, 32);
    const cek = await hk(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
    const nonce = await hk(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
    const key = await crypto.subtle.importKey("raw", ab(cek), "AES-GCM", false, ["decrypt"]);
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: ab(nonce) }, key, ab(ct)));
    expect(plain[plain.length - 1]).toBe(2);           // 마지막 레코드 표시
    return { rs, idlen, text: new TextDecoder().decode(plain.slice(0, -1)) };
  };
  return { p256dh: b64u(pub), auth: b64u(auth), decrypt };
}

describe("base64url", () => {
  it("왕복", () => {
    const u = crypto.getRandomValues(new Uint8Array(65));
    expect(Array.from(unb64u(b64u(u)))).toEqual(Array.from(u));
    expect(b64u(u)).not.toMatch(/[+/=]/);
  });
});

describe("VAPID 서명", () => {
  it("공개 키로 검증되는 ES256 JWT · aud 는 알림 서버 주소", async () => {
    const v = await vapidPair();
    const key = await importVapid(v.pub, v.priv);
    const jwt = await vapidJwt("https://fcm.googleapis.com/fcm/send/abc", key, "https://x.example/", 1_800_000_000);
    const [h, b, s] = jwt.split(".");
    expect(JSON.parse(new TextDecoder().decode(unb64u(h!)))).toEqual({ typ: "JWT", alg: "ES256" });
    const claims = JSON.parse(new TextDecoder().decode(unb64u(b!)));
    expect(claims).toEqual({ aud: "https://fcm.googleapis.com", exp: 1_800_000_000 + 43200, sub: "https://x.example/" });
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, v.verifyKey, ab(unb64u(s!)), ab(enc.encode(`${h}.${b}`)));
    expect(ok).toBe(true);
  });
  it("키 모양이 이상하면 거절", async () => {
    await expect(importVapid("abc", "def")).rejects.toThrow(/VAPID/);
  });
});

describe("내용 암호화 (aes128gcm)", () => {
  it("브라우저가 풀 수 있다 · 헤더 모양", async () => {
    const b = await browser();
    const body = await encryptPayload({ endpoint: "https://x", p256dh: b.p256dh, auth: b.auth }, enc.encode('{"title":"📸 새 사진"}'));
    const r = await b.decrypt(body);
    expect(r.rs).toBe(4096);
    expect(r.idlen).toBe(65);
    expect(JSON.parse(r.text).title).toBe("📸 새 사진");
  });
  it("매번 다른 암호문 (salt · 임시 키)", async () => {
    const b = await browser();
    const t = { endpoint: "https://x", p256dh: b.p256dh, auth: b.auth };
    const a1 = await encryptPayload(t, enc.encode("hi")), a2 = await encryptPayload(t, enc.encode("hi"));
    expect(b64u(a1)).not.toBe(b64u(a2));
  });
  it("구독 키가 이상하면 거절", async () => {
    await expect(encryptPayload({ endpoint: "https://x", p256dh: "AAAA", auth: "AAAA" }, enc.encode("x"))).rejects.toThrow();
  });
});

/* ── 함수 흐름 — 가짜 Supabase · 가짜 알림 서버 ─────────────────────────── */
const ORIGIN = "https://scott910512-source.github.io";
async function world(opts: { claim?: unknown; claimStatus?: number; pushStatus?: number[] } = {}) {
  const v = await vapidPair();
  const b1 = await browser(), b2 = await browser();
  const env: Env = { SUPABASE_URL: "https://db.example", SUPABASE_ANON_KEY: "anon", VAPID_PUBLIC_KEY: v.pub, VAPID_PRIVATE_KEY: v.priv, PUSH_DB_KEY: "db-key" };
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const pushed: Array<{ endpoint: string; headers: Record<string, string>; body: Uint8Array }> = [];
  const targets = [
    { endpoint: "https://web.push.apple.com/a", p256dh: b1.p256dh, auth: b1.auth },
    { endpoint: "https://web.push.apple.com/b", p256dh: b2.p256dh, auth: b2.auth },
  ];
  const order: string[] = [];
  const slept: number[] = [];
  const sleep = async (ms: number) => { slept.push(ms); order.push(`sleep:${ms}`); };
  const fetchFn = async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    order.push(url.startsWith("https://web.push.apple.com/") ? "push" : url.replace(/^.*\/rpc\//, "rpc:"));
    if (url.includes("/rpc/push_claim")) {
      return new Response(JSON.stringify(opts.claim ?? { title: "📸 새 사진", body: "엄마님이 사진 3장을 올렸어요", url: "#/gallery", tag: "media", targets }), { status: opts.claimStatus ?? 200 });
    }
    if (url.includes("/rpc/push_self")) return new Response(JSON.stringify(targets.slice(0, 1)), { status: 200 });
    if (url.includes("/rpc/push_gone")) return new Response("null", { status: 200 });
    if (url.startsWith("https://web.push.apple.com/")) {
      pushed.push({ endpoint: url, headers: init!.headers as Record<string, string>, body: new Uint8Array(init!.body as ArrayBuffer) });
      const idx = url.endsWith("/a") ? 0 : 1;   // 동시에 보내니 순서 대신 주소로
      return new Response("", { status: (opts.pushStatus || [])[idx] ?? 201 });
    }
    return new Response("{}", { status: 404 });
  };
  const call = (body: unknown, auth = "Bearer user-token") => handle(new Request("https://fn.example/toto-push", {
    method: "POST", headers: { Origin: ORIGIN, Authorization: auth, apikey: "anon", "Content-Type": "application/json" }, body: JSON.stringify(body),
  }), env, fetchFn, () => new Date("2026-12-22T10:00:00Z"), sleep);
  return { env, v, b1, b2, calls, pushed, call, order, slept };
}

describe("toto-push 함수", () => {
  it("공개 키 묻기", async () => {
    const w = await world();
    const r = await w.call({ op: "key" });
    expect(await r.json()).toEqual({ key: w.v.pub });
    expect(r.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
  });
  it("보내기: 부른 사람 토큰으로 push_claim → 기기마다 암호화해 보낸다", async () => {
    const w = await world();
    const r = await w.call({ op: "send", kind: "media", ref: "c1000000-0000-0000-0000-000000000001", n: 3 });
    expect(await r.json()).toEqual({ sent: 2, failed: 0, gone: 0, total: 2 });
    const claim = w.calls.find((c) => c.url.includes("push_claim"))!;
    expect((claim.init!.headers as Record<string, string>).Authorization).toBe("Bearer user-token");
    expect((claim.init!.headers as Record<string, string>)["x-toto-push"]).toBe("db-key");
    // DB 열쇠는 DB 로만 간다 — 알림 서버로 새지 않는다
    expect(JSON.stringify(w.calls.filter((c) => !c.url.startsWith("https://db.example")).map((c) => c.init!.headers))).not.toContain("db-key");
    expect(JSON.parse(String(claim.init!.body))).toEqual({ p_kind: "media", p_ref: "c1000000-0000-0000-0000-000000000001", p_n: 3 });
    expect(w.pushed).toHaveLength(2);
    expect(w.pushed[0]!.headers.Authorization).toMatch(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/);
    expect(w.pushed[0]!.headers["Content-Encoding"]).toBe("aes128gcm");
    const toA = w.pushed.find((p) => p.endpoint.endsWith("/a"))!;
    const got = JSON.parse((await w.b1.decrypt(toA.body)).text);
    expect(got).toEqual({ title: "📸 새 사진", body: "엄마님이 사진 3장을 올렸어요", url: "#/gallery", tag: "media" });
  });
  it("없는 구독(410)은 지우라고 DB 에 알린다", async () => {
    const w = await world({ pushStatus: [410, 500] });
    const r = await w.call({ op: "send", kind: "comment", ref: "c1000000-0000-0000-0000-000000000001" });
    expect(await r.json()).toEqual({ sent: 0, failed: 1, gone: 1, total: 2 });
    const g = w.calls.find((c) => c.url.includes("push_gone"))!;
    expect(JSON.parse(String(g.init!.body))).toEqual({ p_endpoint: "https://web.push.apple.com/a" });
  });
  it("DB 가 건너뛰라고 하면 보내지 않는다", async () => {
    const w = await world({ claim: { skip: "dup" } });
    const r = await w.call({ op: "send", kind: "letter", ref: "c1000000-0000-0000-0000-000000000001" });
    expect(await r.json()).toEqual({ skip: "dup", sent: 0 });
    expect(w.pushed).toHaveLength(0);
  });
  it("🍼 편지 답장(reply): push_claim 먼저 → 15초 쉬고 → 보낸다", async () => {
    const w = await world();
    const r = await w.call({ op: "send", kind: "reply", ref: "c1000000-0000-0000-0000-000000000001" });
    expect(await r.json()).toEqual({ sent: 2, failed: 0, gone: 0, total: 2 });
    expect(REPLY_DELAY_MS).toBe(15000);
    expect(w.slept).toEqual([15000]);
    expect(w.order.slice(0, 2)).toEqual(["rpc:push_claim", "sleep:15000"]);
    expect(w.order.indexOf("sleep:15000")).toBeLessThan(w.order.indexOf("push"));
    expect(w.pushed).toHaveLength(2);
  });
  it("답장이라도 DB 가 건너뛰라면 기다리지 않는다", async () => {
    const w = await world({ claim: { skip: "dup" } });
    const r = await w.call({ op: "send", kind: "reply", ref: "c1000000-0000-0000-0000-000000000001" });
    expect(await r.json()).toEqual({ skip: "dup", sent: 0 });
    expect(w.slept).toEqual([]);
  });
  it("좋아요(like)는 바로 보낸다", async () => {
    const w = await world();
    const r = await w.call({ op: "send", kind: "like", ref: "c1000000-0000-0000-0000-000000000001" });
    expect(await r.json()).toEqual({ sent: 2, failed: 0, gone: 0, total: 2 });
    expect(w.slept).toEqual([]);
    const claim = w.calls.find((c) => c.url.includes("push_claim"))!;
    expect(JSON.parse(String(claim.init!.body)).p_kind).toBe("like");
  });
  it("시험 알림은 내 기기로", async () => {
    const w = await world();
    const r = await w.call({ op: "test" });
    expect((await r.json()).sent).toBe(1);
    expect(JSON.parse((await w.b1.decrypt(w.pushed[0]!.body)).text).title).toBe("🔔 시험 알림");
  });
  it("로그인 없이 · 이상한 종류 · 이상한 id · 14장 없음", async () => {
    const w = await world();
    expect((await w.call({ op: "send" }, "")).status).toBe(401);
    expect((await w.call({ op: "send", kind: "hack", ref: "c1000000-0000-0000-0000-000000000001" })).status).toBe(400);
    expect((await w.call({ op: "send", kind: "media", ref: "1; drop" })).status).toBe(400);
    const w2 = await world({ claimStatus: 404 });
    const r = await w2.call({ op: "send", kind: "media", ref: "c1000000-0000-0000-0000-000000000001" });
    expect(r.status).toBe(503);
    expect((await r.json()).error).toBe("no_sql");
  });
  it("비밀값이 없으면 no_key", async () => {
    const w = await world();
    const r = await handle(new Request("https://fn/x", { method: "POST", headers: { Authorization: "Bearer t", apikey: "anon" }, body: "{}" }),
      { SUPABASE_URL: "https://db.example", SUPABASE_ANON_KEY: "anon" }, async () => new Response("{}"));
    expect(r.status).toBe(503);
    expect((await r.json()).error).toBe("no_key");
    expect(w).toBeTruthy();
  });
});

describe("알림 주소는 진짜 알림 서버만", () => {
  it("비슷하게 흉내 낸 주소는 거른다", async () => {
    const { PUSH_HOST } = await import("../../supabase/functions/toto-push/index");
    for (const ok of ["https://web.push.apple.com/Q", "https://fcm.googleapis.com/fcm/send/a", "https://updates.push.services.mozilla.com/w", "https://wns2-par02p.notify.windows.com/w/"]) expect(PUSH_HOST.test(ok)).toBe(true);
    for (const no of ["https://evil.example/", "https://web.push.apple.com.evil.example/", "https://evilpush.apple.com/", "https://a@evil.example/web.push.apple.com/", "http://web.push.apple.com/", "https://fcm.googleapis.com:99/"]) expect(PUSH_HOST.test(no)).toBe(false);
  });
});
