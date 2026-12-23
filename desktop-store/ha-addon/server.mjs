/* ============================================================================
   또또 데스크탑 저장소 — 사진 원본을 집 컴퓨터 하드디스크에 받아 두는 작은 서버
   ----------------------------------------------------------------------------
   · 의존성 없음 (Node 20+ 내장 모듈만). Docker 로 돌린다 (README.md).
   · 누가 올리고 받을 수 있나: 또또 앱에 로그인한 가족 중 부모(admin·parent)뿐.
       앱이 보내는 Supabase 로그인 토큰을 그대로 Supabase 에 물어 확인한다
       (profiles 를 그 토큰으로 조회 → RLS 가 본인 행만 돌려준다 → approved 여야 함).
       여기엔 service_role 키도, 새 비밀번호도 없다. anon 키만 쓴다.
   · 가족 격리: 키는 반드시 "<family_id>/…" 로 시작해야 한다 (Supabase 의
       005_storage_scope 와 같은 규칙).
   · 경로: PUT/GET/HEAD/DELETE /o/<family>/<yyyy>/<mm>/<file>   GET /health
           GET /p/<미리보기 키>_p.jpg (승인된 가족 — 그 사진이 보이는 사람만)
           GET /backup/status (부모)   POST /backup/run (관리자)   — backup.mjs
   · 원본(GET/HEAD)은 부모만, 그리고 그 키의 media 행이 **그 사람의 토큰으로** 보여야
       한다 (= RLS 가 판정). 행이 아직 없으면(업로드 직후 크기 확인) 30분 안에 직접
       올린 본인만.
   · 올리기(PUT)는 부모만, 덮어쓰기 없음(409). 임시 파일에 다 받은 뒤 link 로 새 이름을
       만든다 (끊기면 반쪽짜리가 남지 않고, 같은 이름이 있으면 실패). 올린 사람은 옆에
       `<파일>.meta.json` 으로 적어 둔다 — 삭제 권한은 DB 행이 아니라 이 기록으로 판단.
   · 삭제는 관리자, 또는 meta 의 올린 사람 본인. meta 없는 옛 파일은 관리자만.
   · 영상 바로 재생: POST /sign/<키>(부모) → 그 영상 하나만 10분 동안 열리는 주소
       (/o/<키>?st=…). <video> 는 로그인 토큰을 못 보내서 필요하다. 서명 비밀값은 메모리에만
       있어 재시작하면 옛 주소는 모두 무효. 사진에는 안 만든다. 부분 전송(Range)도 한다.
   · 영상 첫 장면: GET /o/<키>?frame=p|t (부모) → ffmpeg 가 있으면 jpg, 없으면 501.
       폰이 첫 장면을 못 만들었을 때 앱이 받아 간다.
   · 심볼릭 링크로 /data 밖을 가리켜도 못 나가게 실제 경로(realpath)를 확인한다.
   ========================================================================== */
import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import { execFile } from "node:child_process";
import { pipeline } from "node:stream";
import { createBackup } from "./backup.mjs";

export const VERSION = "1.3.2";

const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*(\/[A-Za-z0-9][A-Za-z0-9_-]*)*\.[a-z0-9]{1,5}$/;
const RESERVED_TOP = new Set(["mirror", "backups"]);   // /data 안의 백업 폴더 — 키로 못 쓴다
const PARENT_ROLES = new Set(["admin", "parent"]);
const isParent = (u) => !!u && PARENT_ROLES.has(u.role);
const OWN_PUT_TTL = 30 * 60 * 1000;
const META_SUFFIX = ".meta.json";
const MIME = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", heic: "image/heic", heif: "image/heif", webp: "image/webp", gif: "image/gif", mp4: "video/mp4", mov: "video/quicktime" };
const PUT_TYPES = new Set([...Object.values(MIME), "application/octet-stream"]);
const VIDEO_EXT = new Set(["mp4", "mov"]);
const FRAME = { p: { side: 1280, q: "3" }, t: { side: 400, q: "5" } };   // 앱의 미리보기·썸네일 크기와 같다

export function createServer(cfg) {
  const dataDir = path.resolve(cfg.dataDir);
  const supabaseUrl = String(cfg.supabaseUrl || "").replace(/\/+$/, "");
  const anonKey = cfg.anonKey;
  const origins = new Set((cfg.allowedOrigins || []).map((s) => s.trim()).filter(Boolean));
  const maxBytes = Math.max(1, Number(cfg.maxMb || 100)) * 1024 * 1024;
  const minFree = Math.max(0, Number(cfg.minFreeMb ?? 1024)) * 1024 * 1024;
  const maxPuts = Math.max(1, Number(cfg.maxPuts || 12));
  const maxPutsPerUser = Math.max(1, Number(cfg.maxPutsPerUser || 8));
  const idleMs = Math.max(100, Number(cfg.idleMs || 60000));   // 이만큼 한 바이트도 안 오면 끊는다
  const doFetch = cfg.fetchFn || ((...a) => fetch(...a));
  const log = cfg.log || ((...a) => console.log(new Date().toISOString(), ...a));
  const statfs = cfg.statfsFn || ((p) => fsp.statfs(p));
  if (!supabaseUrl || !anonKey) throw new Error("SUPABASE_URL 과 SUPABASE_ANON_KEY 가 필요해요");
  fs.mkdirSync(dataDir, { recursive: true });
  const realDataDir = fs.realpathSync(dataDir);
  const backup = createBackup({
    dataDir, supabaseUrl, anonKey, fetchFn: doFetch, log, appVersion: `toto-desktop-store ${VERSION}`,
    ...(cfg.backup || {}),
  });
  const tokenHash = (t) => crypto.createHash("sha256").update(t).digest("hex");

  /* ── 영상 임시 주소 (서명) ─────────────────────────────────────────
     <video> 는 Authorization 을 못 보낸다 → 부모가 확인된 뒤 그 키 하나에만 통하는
     짧은 주소를 준다. 비밀값은 켤 때마다 새로 만들고 어디에도 적지 않는다. */
  const signSecret = crypto.randomBytes(32);
  const signTtl = Math.max(1, Number(cfg.signTtlSec || 600)) * 1000;
  const signOf = (key, exp) => crypto.createHmac("sha256", signSecret).update(`${key}\n${exp}`).digest("base64url");
  const makeSigned = (key) => { const exp = Date.now() + signTtl; return { st: `${exp}.${signOf(key, exp)}`, exp }; };
  const signedOk = (key, st) => {
    const m = /^(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(String(st || ""));
    if (!m) return false;
    const exp = Number(m[1]), t = Date.now();
    if (!(exp > t) || exp > t + signTtl + 1000) return false;
    const a = Buffer.from(m[2]), b = Buffer.from(signOf(key, exp));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  };

  /* ── 영상 첫 장면 (ffmpeg) ─────────────────────────────────────────
     셸을 거치지 않고(execFile) 검증된 파일 경로만 넘긴다. 20초·8MB 제한, 동시에 4개까지.
     형식을 mov/mp4 로 못박는다 — 이름만 .mp4 인 재생목록이 이 컴퓨터의 다른 파일을 열지 못하게. */
  const ffmpegPath = cfg.ffmpegPath || "ffmpeg";
  let framing = 0;
  const grab = cfg.frameFn || ((file, side, q, at) => new Promise((ok, no) => {
    const vf = `scale='if(gt(iw,ih),min(${side},iw),-2)':'if(gt(iw,ih),-2,min(${side},ih))'`;
    execFile(ffmpegPath, ["-v", "error", "-nostdin", "-ss", String(at), "-protocol_whitelist", "file", "-f", "mov", "-i", file, "-frames:v", "1", "-vf", vf, "-q:v", q, "-f", "image2pipe", "-vcodec", "mjpeg", "pipe:1"],
      { encoding: "buffer", maxBuffer: 8 * 1024 * 1024, timeout: 20000, windowsHide: true }, (e, out) => (e ? no(e) : ok(out)));
  }));
  async function frameOf(file, kind) {
    const f = FRAME[kind];
    let out = await grab(file, f.side, f.q, 0.1);
    if (!out || out.length < 100) out = await grab(file, f.side, f.q, 0);   // 0.1초보다 짧은 영상
    return out && out.length >= 100 ? out : null;
  }

  /* ── 토큰 → 가족 확인 (1분 캐시, 실패도 잠깐 기억) ───────────────────
     차단된 계정이 캐시 덕에 오래 버티지 않도록 짧게 둔다. 가짜 토큰을 계속
     보내 Supabase 조회를 반복시키지 못하게 실패도 20초 기억한다. */
  const who = new Map(); // tokenHash → { at, user, exp } — 확인된 사람
  const bad = new Map(); // 같은 모양, 실패한 토큰 — 따로 둬서 가짜가 몰려와도 진짜 가족이 안 밀려난다
  const asking = new Map(); // tokenHash → Promise (같은 토큰은 한 번만 묻는다)
  const maxAsking = Math.max(1, Number(cfg.maxLookups || 20));
  const askMs = Math.max(50, Number(cfg.lookupMs || 5000));
  const WHO_TTL = 60 * 1000;
  const WHO_FAIL_TTL = 20 * 1000;
  const remember = (h, user, exp) => {
    const m = user ? who : bad;
    (user ? bad : who).delete(h);
    m.delete(h); m.set(h, { at: Date.now(), user, exp });
    if (m.size > 500) m.delete(m.keys().next().value);
    return user;
  };
  async function identify(token) {
    if (!token) return null;
    const h = tokenHash(token);
    const c = who.get(h) || bad.get(h);
    if (c) {
      const ttl = c.user ? WHO_TTL : WHO_FAIL_TTL;
      if (Date.now() - c.at < ttl && !(c.exp && c.exp * 1000 < Date.now())) return c.user;
      if (c.exp && c.exp * 1000 < Date.now()) return remember(h, null, c.exp);
    }
    let uid = null, exp = 0;
    try {
      const payload = JSON.parse(Buffer.from(token.split(".")[1] || "", "base64url").toString("utf8"));
      uid = payload && typeof payload.sub === "string" ? payload.sub : null;
      exp = payload && typeof payload.exp === "number" ? payload.exp : 0;
      if (exp && exp * 1000 < Date.now()) return null;
    } catch { return remember(h, null, 0); }
    if (!uid) return remember(h, null, 0);
    const same = asking.get(h);
    if (same) return same;
    if (asking.size >= maxAsking) throw Object.assign(new Error("busy"), { status: 503 });
    const p = lookUp(token, h, uid, exp).finally(() => asking.delete(h));
    asking.set(h, p);
    return p;
  }
  /** 토큰으로 직접 조회 — 토큰이 가짜면 Supabase 가 401, 남의 행은 RLS 가 숨긴다 */
  async function lookUp(token, h, uid, exp) {
    const res = await doFetch(`${supabaseUrl}/rest/v1/profiles?select=id,approved,role,family_id,disabled&id=eq.${encodeURIComponent(uid)}`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(askMs),   // Supabase 가 멈춰도 요청이 쌓이지 않게
    });
    if (!res.ok) return remember(h, null, exp);
    const rows = await res.json().catch(() => []);
    const row = Array.isArray(rows) ? rows.find((r) => r && r.id === uid) : null;
    if (!row || !row.approved || row.disabled || !row.family_id) return remember(h, null, exp);
    return remember(h, { uid, familyId: String(row.family_id), role: String(row.role || ""), token, th: h }, exp);
  }

  /* ── 올린 사람 기록 (<file>.meta.json) ──────────────────────────── */
  const metaOf = (file) => file + META_SUFFIX;
  async function readMeta(file) {
    try {
      const m = JSON.parse(await fsp.readFile(metaOf(file), "utf8"));
      return m && typeof m.uid === "string" ? m : null;
    } catch { return null; }
  }

  /* ── 원본 열람 권한 ─────────────────────────────────────────────────
     media 행을 사용자 토큰으로 조회 → 보이면 허락 (RLS 가 vis·가족·승인을 판정).
     결정은 (토큰 해시, 키) 로 잠깐 캐시: 허락 60초, 거절 10초.
     행이 없어도 30분 안에 본인이 PUT 한 키면 허락 (PUT → HEAD 크기 확인 → DB 기록). */
  const ownPuts = new Map();   // uid\nkey → 시각
  const decisions = new Map(); // th\nkey → { at, ok, ttl }
  const dropDecisions = (key) => { for (const k of decisions.keys()) if (k.endsWith(`\n${key}`)) decisions.delete(k); };
  const notePut = (user, key) => {
    const t = Date.now();
    ownPuts.set(`${user.uid}\n${key}`, t);
    for (const [k, at] of ownPuts) { if (t - at > OWN_PUT_TTL || ownPuts.size > 5000) ownPuts.delete(k); else break; }
    dropDecisions(key);
  };
  const forgetKey = (key) => {
    dropDecisions(key);
    for (const k of ownPuts.keys()) if (k.endsWith(`\n${key}`)) ownPuts.delete(k);
  };
  /** PostgREST or=() 안의 값은 큰따옴표로 감싼다 (: , . ( ) 가 예약 문자). 키는 KEY_RE 를 통과한 것뿐. */
  const mediaFilter = (key) => encodeURIComponent(`(storage_path.eq."desk:${key}",storage_path.eq."${key}")`);
  async function canReadOriginal(user, key, file) {
    if (!isParent(user)) return false;
    const at = ownPuts.get(`${user.uid}\n${key}`);
    if (at && Date.now() - at < OWN_PUT_TTL) return true;
    const ck = `${user.th}\n${key}`;
    const c = decisions.get(ck);
    if (c && Date.now() - c.at < c.ttl) return c.ok;
    const res = await doFetch(`${supabaseUrl}/rest/v1/media?select=id,uploaded_by,vis&or=${mediaFilter(key)}`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${user.token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(askMs),
    });
    if (!res.ok) return false;   // Supabase 오류는 캐시하지 않는다
    const rows = await res.json().catch(() => null);
    let ok = Array.isArray(rows) && rows.length > 0;
    if (!ok) {
      // 서버가 재시작돼 메모리 기록이 사라졌어도, 30분 안에 본인이 올린 파일이면 허락
      const m = await readMeta(file);
      if (m && m.uid === user.uid && Date.now() - Date.parse(m.at) < OWN_PUT_TTL) return true;
    }
    decisions.set(ck, { at: Date.now(), ok, ttl: ok ? 60_000 : 10_000 });
    if (decisions.size > 2000) decisions.delete(decisions.keys().next().value);
    return ok;
  }

  /* ── 미리보기 (GET /p/<키>_p.jpg) ───────────────────────────────────
     Supabase 전송량을 아끼려고, 크게 보는 사진을 집에서 내준다 (1.3.0).
     · 볼 수 있는 사람은 Supabase 와 같다: 그 사람 토큰으로 media 행이 보여야 한다 (RLS).
       승인 대기 사진은 안 준다 (1.3.1) — 예전 사진의 경로를 적은 대기 행으로 지운 사진을
       다시 꺼내지 못하게. 올린 사람의 대기 사진은 앱이 Supabase 에서 받는다.
       그래서 초대 가족도 자기에게 보이는 사진의 미리보기는 받는다. 원본은 여전히 부모만.
     · 파일은 매일 백업이 받아 둔 /data/mirror 사본. 아직 없으면 그 사람 토큰으로
       Supabase 에서 한 번만 받아 같은 자리에 둔다 (다음 백업은 이미 있음으로 건너뛴다). */
  const mirrorDir = path.join(dataDir, "mirror");
  const bucket = cfg.bucket || (cfg.backup && cfg.backup.bucket) || "family-media";
  const PREVIEW_MAX = 5 * 1024 * 1024;
  const pulling = new Map();   // key → Promise<Buffer|null> (여럿이 동시에 열어도 한 번만 받는다)
  async function canSeePreview(user, key) {
    const ck = `${user.th}\np:${key}`;
    const c = decisions.get(ck);
    if (c && Date.now() - c.at < c.ttl) return c.ok;
    const res = await doFetch(`${supabaseUrl}/rest/v1/media?select=id&limit=1&preview_path=eq.${encodeURIComponent(key)}&or=(vis.is.null,vis.neq.pending)`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${user.token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(askMs),
    });
    if (!res.ok) return false;   // Supabase 오류는 캐시하지 않는다
    const rows = await res.json().catch(() => null);
    const ok = Array.isArray(rows) && rows.length > 0;
    decisions.set(ck, { at: Date.now(), ok, ttl: ok ? 60_000 : 10_000 });
    if (decisions.size > 2000) decisions.delete(decisions.keys().next().value);
    return ok;
  }
  async function pullPreview(user, key, file) {
    const res = await doFetch(`${supabaseUrl}/storage/v1/object/authenticated/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${user.token}` },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok || !/^image\//.test(res.headers.get("content-type") || "") || Number(res.headers.get("content-length") || 0) > PREVIEW_MAX) {
      await res.body?.cancel().catch(() => {});
      return null;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length || buf.length > PREVIEW_MAX) return null;
    /* 저장은 못 해도(디스크 부족 등) 이번 요청에는 내준다 */
    const tmp = `${file}.${crypto.randomBytes(4).toString("hex")}.part`;
    try {
      const free = minFree > 0 ? await freeBytes() : null;
      if (free == null || free - buf.length >= minFree) {
        await fsp.mkdir(path.dirname(file), { recursive: true });
        if (await realParentOk(file)) { await fsp.writeFile(tmp, buf, { flag: "wx" }); await fsp.rename(tmp, file); }
      }
    } catch (e) { await fsp.rm(tmp, { force: true }).catch(() => {}); log("미리보기 저장 실패", key, e && (e.code || e.message)); }
    return buf;
  }
  async function handlePreview(req, res, url) {
    if (req.method !== "GET") return send(res, 405, { error: "method not allowed" });
    let key;
    try { key = decodeURIComponent(url.pathname.slice(3)); } catch { return send(res, 400, { error: "bad key" }); }
    if (!safePath(key) || !/_p\.jpg$/.test(key)) return send(res, 400, { error: "bad key" });
    const file = path.join(mirrorDir, key);
    const user = await identify(bearer(req));
    if (!user) return send(res, 401, { error: "login required" });
    if (!key.startsWith(user.familyId + "/")) return send(res, 403, { error: "not your family" });
    if (!(await canSeePreview(user, key))) return send(res, 403, { error: "not visible" });
    if (!(await realParentOk(file))) return send(res, 400, { error: "bad key" });
    res.setHeader("X-Content-Type-Options", "nosniff");
    const st = await fsp.stat(file).catch(() => null);
    if (st && st.isFile() && st.size > 0) return serveFile(req, res, key, file);
    let p = pulling.get(key);
    if (!p) { p = pullPreview(user, key, file).finally(() => pulling.delete(key)); pulling.set(key, p); }
    const buf = await p.catch((e) => { log("미리보기 받기 실패", key, e && e.message); return null; });
    if (!buf) return send(res, 404, { error: "no preview" });
    res.writeHead(200, { "Content-Type": "image/jpeg", "Content-Length": buf.length, "Cache-Control": "private, no-store" });
    res.end(buf);
  }

  /** 지워도 되나 — 관리자, 또는 meta 에 적힌 올린 사람 본인. (DB 행은 위조될 수 있어 안 본다) */
  async function canDelete(user, file) {
    if (!isParent(user)) return false;
    if (user.role === "admin") return true;
    const m = await readMeta(file);
    return !!m && m.uid === user.uid;
  }

  /* ── 디스크 사용량 (60초 캐시) — 원본만 센다 (meta·임시·백업·미러 제외) ── */
  let usage = { at: 0, used: 0, files: 0 };
  async function du(dir) {
    let used = 0, files = 0;
    const stack = [dir];
    while (stack.length) {
      const d = stack.pop();
      let ents = [];
      try { ents = await fsp.readdir(d, { withFileTypes: true }); } catch { continue; }
      for (const e of ents) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) { if (!(d === dir && RESERVED_TOP.has(e.name))) stack.push(p); }
        else if (e.isFile() && !e.name.endsWith(".part") && !e.name.endsWith(META_SUFFIX)) {
          try { used += (await fsp.stat(p)).size; files++; } catch { /* 지워진 파일 */ }
        }
      }
    }
    return { used, files };
  }
  async function freeBytes() {
    try { const s = await statfs(dataDir); return Number(s.bavail) * Number(s.bsize); } catch { return null; }
  }
  async function health(full) {
    if (!full) return { ok: true, version: VERSION };
    if (Date.now() - usage.at > 60_000) { const r = await du(dataDir); usage = { at: Date.now(), ...r }; }
    return { ok: true, version: VERSION, used: usage.used, files: usage.files, free: await freeBytes() };
  }
  const bumpUsage = (delta, nfiles) => { usage.used = Math.max(0, usage.used + delta); usage.files = Math.max(0, usage.files + nfiles); };

  /* ── 동시 업로드 제한 ─────────────────────────────────────────────── */
  let putsAll = 0;
  const putsBy = new Map();

  /* ── 요청 처리 ───────────────────────────────────────────────────── */
  const send = (res, status, body, headers = {}) => {
    const data = body == null ? "" : typeof body === "string" ? body : JSON.stringify(body);
    res.writeHead(status, { "Content-Type": typeof body === "string" ? "text/plain; charset=utf-8" : "application/json", "Content-Length": Buffer.byteLength(data), "Cache-Control": "no-store", ...headers });
    res.end(data);
  };
  const cors = (req, res) => {
    const o = req.headers.origin;
    if (o && (origins.has("*") || origins.has(o))) {
      res.setHeader("Access-Control-Allow-Origin", o);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, PUT, POST, DELETE, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Range");
      res.setHeader("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges");
      res.setHeader("Access-Control-Max-Age", "600");
      return true;
    }
    return !o; // Origin 없는 요청(curl, 백업 스크립트)은 통과
  };
  const safePath = (key) => {
    if (typeof key !== "string" || key.length > 200 || !KEY_RE.test(key)) return null;
    if (/%2f|%5c|\\|\.\./i.test(key) || key.endsWith(META_SUFFIX)) return null;   // 정규식이 막지만 한 번 더
    if (RESERVED_TOP.has(key.split("/")[0])) return null;
    const p = path.resolve(dataDir, key);
    return p.startsWith(dataDir + path.sep) ? p : null;
  };
  const insideData = (real) => real === realDataDir || real.startsWith(realDataDir + path.sep);
  /** 실제 파일이 /data 안에 있고, 이름이 대소문자까지 키와 같은가.
      Windows 는 대소문자를 안 가려서, 권한은 다른 이름으로 묻고 파일은 원래 것을 여는 틈이 생긴다 */
  async function exactFile(file, key) {
    const real = await fsp.realpath(file);
    return insideData(real) && real.endsWith(path.sep + key.split("/").join(path.sep));
  }
  /** 이미 있는 가장 깊은 조상 폴더의 실제 경로가 /data 안인가 (심볼릭 링크 탈출 방지) */
  async function realParentOk(file) {
    let d = path.dirname(file);
    for (;;) {
      try { return insideData(await fsp.realpath(d)); }
      catch (e) {
        if (!e || e.code !== "ENOENT") return false;
        const up = path.dirname(d);
        if (up === d || !(up === dataDir || up.startsWith(dataDir + path.sep))) return false;
        d = up;
      }
    }
  }
  const bearer = (req) => { const a = req.headers.authorization || ""; return a.startsWith("Bearer ") ? a.slice(7).trim() : null; };

  async function handlePut(req, res, user, key, file) {
    const ext = key.split(".").pop();
    const ctype = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
    if (!MIME[ext] || (ctype && !PUT_TYPES.has(ctype) && !/^image\/[a-z0-9.+-]+$/.test(ctype))) return send(res, 415, { error: "unsupported type" });
    const declared = Number(req.headers["content-length"] || 0);
    if (declared > maxBytes) return send(res, 413, { error: "too large" });
    if (minFree > 0) {
      const free = await freeBytes();
      if (free != null && free - declared < minFree) return send(res, 507, { error: "disk almost full" });
    }
    if (fs.existsSync(file)) return send(res, 409, { error: "exists" });
    const mine = putsBy.get(user.uid) || 0;
    if (putsAll >= maxPuts || mine >= maxPutsPerUser) return send(res, 429, { error: "too many uploads" }, { "Retry-After": "5" });
    putsAll++; putsBy.set(user.uid, mine + 1);
    const tmp = `${file}.${crypto.randomBytes(4).toString("hex")}.part`;
    let n = 0, over = false, linked = false;
    try {
      await fsp.mkdir(path.dirname(file), { recursive: true });
      if (!(await realParentOk(file))) return send(res, 400, { error: "bad key" });
      if (req.destroyed) throw new Error("aborted");   // 폴더를 만드는 사이 끊겼다 — 끝나는 신호가 다시 안 온다
      await new Promise((ok, no) => {
        const ws = fs.createWriteStream(tmp, { flags: "wx" });
        /* 폰이 중간에 멈추면(화면 꺼짐·회선 끊김) 연결이 남아 업로드 자리를 계속 차지한다 → 끊는다 */
        let idle = null;
        const arm = () => { clearTimeout(idle); idle = setTimeout(() => req.destroy(new Error("stalled")), idleMs); };
        /* 임시 파일이 닫힌 다음에 끝낸다 — 그래야 뒤에서 지울 때 남지 않는다 */
        const fail = (e) => { clearTimeout(idle); ws.destroy(); if (ws.closed) no(e); else ws.once("close", () => no(e)); };
        arm();
        req.on("data", (c) => { arm(); n += c.length; if (n > maxBytes && !over) { over = true; req.destroy(); } });
        req.on("close", () => { if (!req.complete) fail(new Error("aborted")); });
        req.on("error", fail); ws.on("error", fail); ws.on("finish", () => { clearTimeout(idle); ok(); });
        req.pipe(ws);
      });
      if (over) throw Object.assign(new Error("too large"), { status: 413 });
      await fsp.link(tmp, file);   // 같은 이름이 있으면 EEXIST — 덮어쓰지 않는다
      linked = true;
      await fsp.rm(tmp, { force: true });
      const meta = { uid: user.uid, at: new Date().toISOString(), bytes: n, mime: MIME[ext] };
      const mtmp = `${metaOf(file)}.${crypto.randomBytes(4).toString("hex")}.part`;
      await fsp.writeFile(mtmp, JSON.stringify(meta));
      await fsp.rename(mtmp, metaOf(file));
      bumpUsage(n, 1);
      notePut(user, key);
      log("PUT", key, n, user.uid.slice(0, 8));
      return send(res, 201, { ok: true, bytes: n });
    } catch (e) {
      await fsp.rm(tmp, { force: true }).catch(() => {});
      if (linked) { bumpUsage(n, 1); notePut(user, key); log("PUT meta 실패", key, e && e.message); return send(res, 201, { ok: true, bytes: n }); }
      if (e && e.code === "EEXIST") return send(res, 409, { error: "exists" });
      if (e && e.code === "ENOSPC") return send(res, 507, { error: "disk full" });
      if (e && e.status === 413) return send(res, 413, { error: "too large" });
      log("PUT 실패", key, e && e.message);
      return send(res, 500, { error: "write failed" });
    } finally {
      putsAll--;
      const m = (putsBy.get(user.uid) || 1) - 1;
      if (m > 0) putsBy.set(user.uid, m); else putsBy.delete(user.uid);
    }
  }

  /** 파일 내보내기 — 부분 전송(Range) 지원. 영상은 이게 있어야 다 받기 전에 재생된다 */
  async function serveFile(req, res, key, file) {
    let st;
    try {
      if (!(await exactFile(file, key))) return send(res, 404, { error: "no such photo" });
      st = await fsp.stat(file);
    } catch { return send(res, 404, { error: "no such photo" }); }
    if (!st.isFile()) return send(res, 404, { error: "no such photo" });
    const ext = key.split(".").pop();
    const head = {
      "Content-Type": MIME[ext] || "application/octet-stream", "Accept-Ranges": "bytes",
      "Cache-Control": "private, no-store", "Last-Modified": st.mtime.toUTCString(),
    };
    const r = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || "").trim());
    if (r && (r[1] || r[2])) {
      let start, end;
      if (r[1] === "") { const n = Number(r[2]); start = Math.max(0, st.size - n); end = n > 0 ? st.size - 1 : -1; }
      else { start = Number(r[1]); end = r[2] === "" ? st.size - 1 : Math.min(Number(r[2]), st.size - 1); }
      if (!(start <= end) || start >= st.size) {
        res.writeHead(416, { ...head, "Content-Range": `bytes */${st.size}`, "Content-Length": 0 });
        return res.end();
      }
      res.writeHead(206, { ...head, "Content-Length": end - start + 1, "Content-Range": `bytes ${start}-${end}/${st.size}` });
      if (req.method === "HEAD") return res.end();
      pipeline(fs.createReadStream(file, { start, end }), res, () => {});   // 받다 끊기면 파일도 닫는다
      return;
    }
    res.writeHead(200, { ...head, "Content-Length": st.size });
    if (req.method === "HEAD") return res.end();
    pipeline(fs.createReadStream(file), res, () => {});
  }

  async function handle(req, res) {
    const allowed = cors(req, res);
    if (req.method === "OPTIONS") { res.writeHead(allowed ? 204 : 403); res.end(); return; }
    if (!allowed) return send(res, 403, { error: "origin not allowed" });
    const url = new URL(req.url, "http://x");

    if (url.pathname === "/health" && (req.method === "GET" || req.method === "HEAD")) {
      // 토큰 없이는 살아 있는지만. 사용량·여유 공간은 부모 토큰이 있을 때만. 백업 계정 정보는 절대 안 넣는다.
      const t = bearer(req);
      const u = t ? await identify(t).catch(() => null) : null;
      return send(res, 200, await health(isParent(u)));
    }

    if (url.pathname === "/backup/status" || url.pathname === "/backup/run") {
      const isRun = url.pathname === "/backup/run";
      if (req.method !== (isRun ? "POST" : "GET")) return send(res, 405, { error: "method not allowed" });
      const user = await identify(bearer(req));
      if (!user) return send(res, 401, { error: "login required" });
      if (isRun ? user.role !== "admin" : !isParent(user)) return send(res, 403, { error: "not allowed" });
      if (!isRun) return send(res, 200, backup.status());
      if (!backup.enabled) return send(res, 503, { error: "backup disabled" });
      const r = backup.run();
      if (!r.started) return send(res, 409, { error: "already running" });
      log("백업 요청", user.uid.slice(0, 8));
      return send(res, 202, { ok: true, started: true });
    }

    if (url.pathname.startsWith("/p/")) return handlePreview(req, res, url);

    const isSign = url.pathname.startsWith("/sign/");
    if (!isSign && !url.pathname.startsWith("/o/")) return send(res, 404, { error: "not found" });

    let key;
    try { key = decodeURIComponent(url.pathname.slice(isSign ? 6 : 3)); } catch { return send(res, 400, { error: "bad key" }); }
    const file = safePath(key);
    if (!file) return send(res, 400, { error: "bad key" });
    const isVideo = VIDEO_EXT.has(key.split(".").pop());

    /* 임시 주소로 온 요청 — 로그인 토큰 없이, 그 영상 하나만, 읽기만 */
    const st = isSign ? null : url.searchParams.get("st");
    if (st != null) {
      if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, { error: "method not allowed" });
      if (!isVideo || !signedOk(key, st)) return send(res, 403, { error: "bad link" });
      if (!(await realParentOk(file))) return send(res, 400, { error: "bad key" });
      return serveFile(req, res, key, file);
    }

    const user = await identify(bearer(req));
    if (!user) return send(res, 401, { error: "login required" });
    if (!key.startsWith(user.familyId + "/")) return send(res, 403, { error: "not your family" });
    if (!isParent(user)) return send(res, 403, { error: "parents only" });
    if (!(await realParentOk(file))) return send(res, 400, { error: "bad key" });

    if (isSign) {
      if (req.method !== "POST") return send(res, 405, { error: "method not allowed" });
      if (!isVideo) return send(res, 400, { error: "video only" });
      if (!(await canReadOriginal(user, key, file))) return send(res, 403, { error: "not visible" });
      try { if (!(await exactFile(file, key)) || !(await fsp.stat(file)).isFile()) throw new Error("x"); }
      catch { return send(res, 404, { error: "no such photo" }); }
      const s = makeSigned(key);
      return send(res, 200, { path: `/o/${key}?st=${s.st}`, expiresAt: s.exp });
    }

    if (req.method === "PUT") return handlePut(req, res, user, key, file);

    if (req.method === "GET" || req.method === "HEAD") {
      if (!(await canReadOriginal(user, key, file))) return send(res, 403, { error: "not visible" });
      const kind = url.searchParams.get("frame");
      if (kind != null) {
        if (req.method !== "GET" || !isVideo || !FRAME[kind]) return send(res, 400, { error: "bad frame request" });
        try { if (!(await exactFile(file, key)) || !(await fsp.stat(file)).isFile()) throw new Error("x"); }
        catch { return send(res, 404, { error: "no such photo" }); }
        if (framing >= 4) return send(res, 429, { error: "busy" }, { "Retry-After": "2" });
        framing++;
        let out = null;
        try { out = await frameOf(file, kind); }
        catch (e) {
          if (e && e.code === "ENOENT") return send(res, 501, { error: "no ffmpeg" });
          log("첫 장면 실패", key, e && (e.code || e.message));
        } finally { framing--; }
        if (!out) return send(res, 422, { error: "no frame" });
        res.writeHead(200, { "Content-Type": "image/jpeg", "Content-Length": out.length, "Cache-Control": "private, no-store" });
        return res.end(out);
      }
      return serveFile(req, res, key, file);
    }

    if (req.method === "DELETE") {
      if (!(await canDelete(user, file))) return send(res, 403, { error: "not yours" });
      let st = null;
      try { st = await fsp.lstat(file); if (!st.isSymbolicLink() && !(await exactFile(file, key))) throw new Error("x"); } catch { return send(res, 404, { error: "no such photo" }); }
      if (!st.isFile()) return send(res, 404, { error: "no such photo" });
      await fsp.unlink(file);
      await fsp.rm(metaOf(file), { force: true }).catch(() => {});
      bumpUsage(-st.size, -1);
      forgetKey(key);
      log("DELETE", key, user.uid.slice(0, 8));
      return send(res, 200, { ok: true });
    }

    return send(res, 405, { error: "method not allowed" });
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      const busy = e && (e.status === 503 || e.name === "TimeoutError");
      if (!busy) log("오류", e && e.message);
      if (res.headersSent) res.destroy();
      else if (busy) send(res, 503, { error: "busy" }, { "Retry-After": "2" });
      else send(res, 500, { error: "server error" });
    });
  });
  server.requestTimeout = 10 * 60 * 1000;   // 큰 원본을 느린 회선으로 올릴 수 있게
  server.backup = backup;
  server.on("close", () => backup.stop());
  return server;
}

/* ── 환경변수로 켜기 (docker · 직접 실행 · 홈어시스턴트 애드온 공용) ── */
export function startFromEnv(env = process.env) {
  const server = createServer({
    // Docker 는 DATA_DIR=/data. Docker 없이(Windows node) 돌릴 땐 .env 의 PHOTO_DIR 을 그대로 쓴다
    dataDir: env.DATA_DIR || env.PHOTO_DIR || "/data",
    supabaseUrl: env.SUPABASE_URL,
    anonKey: env.SUPABASE_ANON_KEY,
    allowedOrigins: (env.ALLOWED_ORIGINS || "https://scott910512-source.github.io").split(","),
    maxMb: env.MAX_MB || 100,
    ffmpegPath: env.FFMPEG_PATH || undefined,
    minFreeMb: env.MIN_FREE_MB ?? 1024,
    backup: {
      email: env.TOTO_BACKUP_EMAIL, password: env.TOTO_BACKUP_PASSWORD,
      at: env.BACKUP_AT || "03:30", keepDays: env.KEEP_DAYS || 30, tz: env.BACKUP_TZ || undefined,
      bucket: env.MEDIA_BUCKET || "family-media",
    },
  });
  const port = Number(env.PORT || 8787);
  // HOST=127.0.0.1 이면 이 컴퓨터 안(테일스케일)에서만 받는다. 비우면 예전처럼 전부 (도커·애드온)
  server.listen(port, env.HOST || undefined, () => {
    console.log(`또또 데스크탑 저장소 v${VERSION} · 포트 ${port} · 폴더 ${env.DATA_DIR || env.PHOTO_DIR || "/data"}`);
    const b = server.backup.status();
    console.log(b.enabled ? `백업 켜짐 · 매일 ${b.at} · ${b.keepDays}일 보관 · 다음 ${b.nextRunAt}` : "백업 꺼짐 (TOTO_BACKUP_EMAIL/PASSWORD 없음)");
    server.backup.start();
  });
  const stop = () => server.close(() => process.exit(0));
  process.on("SIGTERM", stop); process.on("SIGINT", stop);
  return server;
}

/* ── 직접 실행 ─────────────────────────────────────────────────────── */
// Windows 경로(D:\…)도 맞게 비교하려면 pathToFileURL 로 바꾼다 (file:// + 경로 이어 붙이기는 Windows 에서 어긋난다)
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  startFromEnv(process.env);
}
