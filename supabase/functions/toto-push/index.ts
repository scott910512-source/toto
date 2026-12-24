/* ============================================================================
   📣 새 소식 알림 — Supabase Edge Function "toto-push"

   새 사진 · 댓글 · 좋아요 · 편지를 올린 사람의 앱이 이 함수를 부르면,
   가족 폰(홈 화면에 설치한 또또 앱)으로 웹 푸시 알림을 보낸다.
   🍼 또또의 편지 답장(reply)은 아기가 조금 뒤에 답한 것처럼 REPLY_DELAY_MS(15초) 쉬었다가 보낸다.

   ⚙️ 보안 설계
     · 받을 사람은 DB 가 정한다 (006 14장 push_claim). 이 함수는 부른 사람의
       로그인 토큰으로 묻기만 한다 — service_role 키는 쓰지 않는다.
       그 사진·편지를 볼 수 있는 같은 가족에게만, 같은 글은 한 번만 간다.
     · 알림을 서명하는 VAPID 비밀 키는 Supabase 함수 비밀값(VAPID_PRIVATE_KEY)에만 둔다.
       앱·저장소에는 공개 키도 넣지 않는다 (앱은 이 함수에게 공개 키를 물어본다).
     · 알림 내용은 기기마다 따로 암호화된다 (RFC 8291 aes128gcm) — 알림 서버는 못 읽는다.

   🔑 필요한 비밀값 (docs/또또-알림.md)
     VAPID_PUBLIC_KEY   앱 → 더보기 → 🔔 알림 → '알림 키 만들기' 에서 만든 값
     VAPID_PRIVATE_KEY  〃
     PUSH_DB_KEY        긴 무작위 글자. DB(push_secret)에는 이 값의 sha256 만 둔다 —
                        받을 기기 정보를 이 함수만 꺼낼 수 있게 (006 14장)
     VAPID_SUBJECT      (선택) 연락처 — 기본은 앱 주소

   요청 (POST, 로그인 토큰 필요)
     {op:"key"}                         → {key}  알림 구독에 쓸 공개 키
     {op:"send", kind, ref, n}          → {sent, failed, gone}  kind = media | comment | like | letter | reply
     {op:"test"}                        → 내 기기들로 시험 알림

   이 파일은 다른 파일을 불러오지 않는다 — 대시보드 에디터에 통째로 붙이거나
   한 줄 import 로 배포할 수 있게.
   ========================================================================== */

// deno-lint-ignore no-explicit-any
declare const Deno: any;

export interface Env {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  PUSH_DB_KEY?: string;
  ALLOWED_ORIGINS?: string;
}
export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;
export interface Target { endpoint: string; p256dh: string; auth: string }
export interface Message { title: string; body: string; url?: string; tag?: string }

/* ── base64url ─────────────────────────────────────────────────────────── */
export function b64u(buf: ArrayBuffer | Uint8Array): string {
  const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]!);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function unb64u(s: string): Uint8Array {
  const t = String(s || "").trim().replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(t + "===".slice((t.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const enc = new TextEncoder();
const concat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};
// WebCrypto 타입이 ArrayBuffer 를 원할 때
const ab = (u: Uint8Array): ArrayBuffer => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;

/* ── VAPID (RFC 8292) ──────────────────────────────────────────────────── */
/** 공개 키(65바이트 raw)와 비밀 키(d 32바이트) → 서명용 키 */
export async function importVapid(publicKey: string, privateKey: string): Promise<CryptoKey> {
  const pub = unb64u(publicKey);
  const d = unb64u(privateKey);
  if (pub.length !== 65 || pub[0] !== 4 || d.length !== 32) throw new Error("VAPID 키 모양이 이상해요");
  return crypto.subtle.importKey("jwk", {
    kty: "EC", crv: "P-256", d: b64u(d), x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), ext: true,
  }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
}

export async function vapidJwt(endpoint: string, key: CryptoKey, subject: string, nowSec: number): Promise<string> {
  const aud = new URL(endpoint).origin;
  const head = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(enc.encode(JSON.stringify({ aud, exp: nowSec + 12 * 3600, sub: subject })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, ab(enc.encode(`${head}.${body}`)));
  return `${head}.${body}.${b64u(sig)}`;   // WebCrypto 서명은 이미 r||s 64바이트 (JWS 형식)
}

/* ── 내용 암호화 (RFC 8291 · RFC 8188 aes128gcm) ───────────────────────── */
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", ab(ikm), "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: ab(salt), info: ab(info) }, k, len * 8));
}

export interface EncryptOpts { salt?: Uint8Array; serverKeys?: CryptoKeyPair }

export async function encryptPayload(t: Target, payload: Uint8Array, opts: EncryptOpts = {}): Promise<Uint8Array> {
  const uaPublic = unb64u(t.p256dh);
  const authSecret = unb64u(t.auth);
  if (uaPublic.length !== 65 || authSecret.length < 16) throw new Error("구독 키 모양이 이상해요");
  const as = opts.serverKeys || await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", as.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", ab(uaPublic), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, as.privateKey, 256));
  const ikm = await hkdf(authSecret, ecdh, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const salt = opts.salt || crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", ab(cek), "AES-GCM", false, ["encrypt"]);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: ab(nonce) }, key, ab(concat(payload, new Uint8Array([2])))));
  const rs = new Uint8Array([0, 0, 16, 0]);   // 레코드 크기 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, sealed);
}

/** 진짜 알림 서버만 (DB 의 push_subscribe 와 같은 목록) */
export const PUSH_HOST = /^https:\/\/([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|android\.googleapis\.com|jmt17\.google\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//;

/** 한 기기로 보내기 → 알림 서버의 상태 코드 */
export async function sendOne(t: Target, msg: Message, vapid: { key: CryptoKey; publicKey: string; subject: string },
  fetchFn: FetchFn, nowSec: number): Promise<number> {
  const body = await encryptPayload(t, enc.encode(JSON.stringify(msg)));
  const jwt = await vapidJwt(t.endpoint, vapid.key, vapid.subject, nowSec);
  const r = await fetchFn(t.endpoint, {
    method: "POST",
    headers: {
      Authorization: `vapid t=${jwt}, k=${vapid.publicKey}`,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "86400",
      Urgency: "normal",
    },
    body: ab(body),
    redirect: "manual",                    // 다른 주소로 넘기면 따라가지 않는다
    signal: AbortSignal.timeout(8000),     // 답하지 않는 서버가 가족 알림까지 붙잡지 못하게
  });
  return r.status;
}

const json = (status: number, obj: unknown, cors: Record<string, string>) =>
  new Response(JSON.stringify(obj), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });

const KINDS = ["media", "comment", "like", "letter", "reply", "flag", "signup"];
/** 🍼 또또 자동 답장 알림은 바로 오지 않고 조금 뒤에 — 아기가 생각하고 답한 느낌 (함수 제한 시간보다 한참 짧게) */
export const REPLY_DELAY_MS = 15000;
export type SleepFn = (ms: number) => Promise<void>;

export async function handle(req: Request, env: Env, fetchFn: FetchFn = fetch, now: () => Date = () => new Date(),
  sleep: SleepFn = (ms) => new Promise((r) => setTimeout(r, ms))): Promise<Response> {
  const origins = (env.ALLOWED_ORIGINS || "https://scott910512-source.github.io").split(",").map((s) => s.trim()).filter(Boolean);
  const origin = req.headers.get("Origin") || "";
  const cors: Record<string, string> = origins.includes(origin) ? {
    "Access-Control-Allow-Origin": origin, "Vary": "Origin",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  } : {};
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json(405, { error: "POST 만 받아요" }, cors);

  const base = String(env.SUPABASE_URL || "").replace(/\/+$/, "");
  const anon = String(req.headers.get("apikey") || env.SUPABASE_ANON_KEY || "");
  if (!base || !anon) return json(500, { error: "SUPABASE_URL/ANON_KEY 가 없어요" }, cors);
  const pub = String(env.VAPID_PUBLIC_KEY || "").trim();
  const priv = String(env.VAPID_PRIVATE_KEY || "").trim();
  if (!pub || !priv) return json(503, { error: "no_key", message: "VAPID_PUBLIC_KEY · VAPID_PRIVATE_KEY 비밀값이 없어요 (docs/또또-알림.md)" }, cors);

  const authz = req.headers.get("Authorization") || "";
  const token = authz.startsWith("Bearer ") ? authz.slice(7).trim() : "";
  if (!token || token === anon) return json(401, { error: "로그인이 필요해요" }, cors);

  let input: { op?: unknown; kind?: unknown; ref?: unknown; n?: unknown } = {};
  try { input = await req.json(); } catch { /* 빈 본문 */ }
  const op = String(input.op || "");
  if (op === "key") return json(200, { key: pub }, cors);

  let vapidKey: CryptoKey;
  try { vapidKey = await importVapid(pub, priv); } catch (e) {
    return json(503, { error: "bad_key", message: (e as Error).message }, cors);
  }
  const subject = String(env.VAPID_SUBJECT || "").trim() || "https://scott910512-source.github.io/toto/";

  // 부른 사람의 토큰으로 DB 에 묻는다 → 권한은 DB 가 정한다
  // PUSH_DB_KEY 는 "알림 함수가 부른다"는 표시 — 없으면 DB 가 받을 기기를 안 알려 준다
  const dbKey = String(env.PUSH_DB_KEY || "").trim();
  const asUser: Record<string, string> = {
    apikey: anon, Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(dbKey ? { "x-toto-push": dbKey } : {}),
  };
  const rpc = async (fn: string, args: unknown) => {
    const r = await fetchFn(`${base}/rest/v1/rpc/${fn}`, { method: "POST", headers: asUser, body: JSON.stringify(args) });
    return { ok: r.ok, status: r.status, data: await r.json().catch(() => null) };
  };

  let msg: Message;
  let targets: Target[];
  if (op === "test") {
    const r = await rpc("push_self", {});
    if (!r.ok) return json(r.status === 401 ? 401 : 503, { error: r.status === 401 ? "로그인이 만료됐어요" : "no_sql", message: "006 SQL 14장(알림)을 적용해 주세요" }, cors);
    targets = Array.isArray(r.data) ? r.data : [];
    msg = { title: "🔔 시험 알림", body: "이 기기로 또또 소식이 와요 💛", url: "#/", tag: "test" };
  } else if (op === "send") {
    const kind = String(input.kind || "");
    const ref = String(input.ref || "");
    const n = Math.max(1, Math.min(500, Math.floor(Number(input.n) || 1)));
    if (!KINDS.includes(kind)) return json(400, { error: "종류가 이상해요" }, cors);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ref)) return json(400, { error: "id 가 이상해요" }, cors);
    const r = await rpc("push_claim", { p_kind: kind, p_ref: ref, p_n: n });
    if (!r.ok) return json(r.status === 401 ? 401 : 503, { error: r.status === 401 ? "로그인이 만료됐어요" : "no_sql", message: "006 SQL 14장(알림)을 적용해 주세요" }, cors);
    const c = (r.data || {}) as { skip?: string; title?: string; body?: string; url?: string; tag?: string; targets?: Target[] };
    if (c.skip) return json(200, { skip: c.skip, sent: 0 }, cors);
    targets = Array.isArray(c.targets) ? c.targets : [];
    msg = { title: String(c.title || "또또 소식"), body: String(c.body || ""), url: c.url || "#/", tag: c.tag || kind };
    if (kind === "reply") await sleep(REPLY_DELAY_MS);   // 확인(중복 막기)은 먼저, 보내기는 조금 뒤에
  } else {
    return json(400, { error: "op 가 이상해요" }, cors);
  }

  const nowSec = Math.floor(now().getTime() / 1000);
  let sent = 0, failed = 0, gone = 0;
  const results = await Promise.all(targets.slice(0, 200).map(async (t) => {
    try {
      if (!PUSH_HOST.test(String(t.endpoint))) return 0;
      return await sendOne(t, msg, { key: vapidKey, publicKey: pub, subject }, fetchFn, nowSec);
    } catch { return 0; }
  }));
  for (let i = 0; i < results.length; i++) {
    const s = results[i]!;
    if (s >= 200 && s < 300) sent++;
    else if (s === 404 || s === 410) {
      gone++;
      await rpc("push_gone", { p_endpoint: targets[i]!.endpoint }).catch(() => null);
    } else failed++;
  }
  return json(200, { sent, failed, gone, total: targets.length }, cors);
}

if (typeof Deno !== "undefined" && Deno.serve) {
  Deno.serve((req: Request) => handle(req, {
    SUPABASE_URL: Deno.env.get("SUPABASE_URL"),
    SUPABASE_ANON_KEY: Deno.env.get("SUPABASE_ANON_KEY"),
    VAPID_PUBLIC_KEY: Deno.env.get("VAPID_PUBLIC_KEY"),
    VAPID_PRIVATE_KEY: Deno.env.get("VAPID_PRIVATE_KEY"),
    VAPID_SUBJECT: Deno.env.get("VAPID_SUBJECT"),
    PUSH_DB_KEY: Deno.env.get("PUSH_DB_KEY"),
    ALLOWED_ORIGINS: Deno.env.get("ALLOWED_ORIGINS"),
  }));
}
