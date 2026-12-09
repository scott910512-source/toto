/* ============================================================================
   또또 데스크탑 저장소 — 사진 원본을 집 컴퓨터 하드디스크에 받아 두는 작은 서버
   ----------------------------------------------------------------------------
   · 의존성 없음 (Node 20+ 내장 모듈만). Docker 로 돌린다 (README.md).
   · 누가 올리고 받을 수 있나: 또또 앱에 로그인한 가족뿐.
       앱이 보내는 Supabase 로그인 토큰을 그대로 Supabase 에 물어 확인한다
       (profiles 를 그 토큰으로 조회 → RLS 가 본인 행만 돌려준다 → approved 여야 함).
       여기엔 service_role 키도, 새 비밀번호도 없다. anon 키만 쓴다.
   · 가족 격리: 키는 반드시 "<family_id>/…" 로 시작해야 한다 (Supabase 의
       005_storage_scope 와 같은 규칙).
   · 경로: PUT/GET/HEAD/DELETE /o/<family>/<yyyy>/<mm>/<file>   GET /health
   · 저장은 임시 파일에 다 받은 뒤 이름을 바꾼다 (끊기면 반쪽짜리가 남지 않음).
   · 삭제는 올린 사람 또는 관리자만. media 행이 이미 없으면(앱이 먼저 지움) 관리자만.
   ========================================================================== */
import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

export const VERSION = "1.0.0";

const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*(\/[A-Za-z0-9][A-Za-z0-9_-]*)*\.[a-z0-9]{1,5}$/;
const MIME = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", heic: "image/heic", heif: "image/heif", webp: "image/webp", gif: "image/gif", mp4: "video/mp4", mov: "video/quicktime" };

export function createServer(cfg) {
  const dataDir = path.resolve(cfg.dataDir);
  const supabaseUrl = String(cfg.supabaseUrl || "").replace(/\/+$/, "");
  const anonKey = cfg.anonKey;
  const origins = new Set((cfg.allowedOrigins || []).map((s) => s.trim()).filter(Boolean));
  const maxBytes = Math.max(1, Number(cfg.maxMb || 100)) * 1024 * 1024;
  const doFetch = cfg.fetchFn || ((...a) => fetch(...a));
  const log = cfg.log || ((...a) => console.log(new Date().toISOString(), ...a));
  if (!supabaseUrl || !anonKey) throw new Error("SUPABASE_URL 과 SUPABASE_ANON_KEY 가 필요해요");
  fs.mkdirSync(dataDir, { recursive: true });

  /* ── 토큰 → 가족 확인 (5분 캐시) ─────────────────────────────────── */
  const who = new Map(); // tokenHash → { at, user }
  const WHO_TTL = 5 * 60 * 1000;
  async function identify(token) {
    if (!token) return null;
    const h = crypto.createHash("sha256").update(token).digest("hex");
    const c = who.get(h);
    if (c && Date.now() - c.at < WHO_TTL) return c.user;
    let uid = null;
    try {
      const payload = JSON.parse(Buffer.from(token.split(".")[1] || "", "base64url").toString("utf8"));
      uid = payload && typeof payload.sub === "string" ? payload.sub : null;
      if (payload && typeof payload.exp === "number" && payload.exp * 1000 < Date.now()) return null;
    } catch { return null; }
    if (!uid) return null;
    // 토큰으로 직접 조회 — 토큰이 가짜면 Supabase 가 401, 남의 행은 RLS 가 숨긴다
    const res = await doFetch(`${supabaseUrl}/rest/v1/profiles?select=id,approved,role,family_id,disabled&id=eq.${encodeURIComponent(uid)}`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${token}`, Accept: "application/json" },
    });
    if (!res.ok) return null;
    const rows = await res.json().catch(() => []);
    const row = Array.isArray(rows) ? rows.find((r) => r && r.id === uid) : null;
    if (!row || !row.approved || row.disabled || !row.family_id) return null;
    const user = { uid, familyId: String(row.family_id), role: String(row.role || ""), token };
    who.set(h, { at: Date.now(), user });
    if (who.size > 500) { const k = who.keys().next().value; who.delete(k); }
    return user;
  }

  /** 이 사진을 지워도 되나 — media 행의 uploaded_by 가 본인이거나 관리자 */
  async function canDelete(user, key) {
    if (user.role === "admin") return true;
    const sp = encodeURIComponent("desk:" + key);
    const res = await doFetch(`${supabaseUrl}/rest/v1/media?select=uploaded_by&storage_path=eq.${sp}`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${user.token}`, Accept: "application/json" },
    });
    if (!res.ok) return false;
    const rows = await res.json().catch(() => []);
    return Array.isArray(rows) && rows.length > 0 && rows.every((r) => r.uploaded_by === user.uid);
  }

  /* ── 디스크 사용량 (60초 캐시) ───────────────────────────────────── */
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
        if (e.isDirectory()) stack.push(p);
        else if (e.isFile() && !e.name.endsWith(".part")) { try { used += (await fsp.stat(p)).size; files++; } catch { /* 지워진 파일 */ } }
      }
    }
    return { used, files };
  }
  async function health() {
    if (Date.now() - usage.at > 60_000) { const r = await du(dataDir); usage = { at: Date.now(), ...r }; }
    let free = null;
    try { const s = await fsp.statfs(dataDir); free = Number(s.bavail) * Number(s.bsize); } catch { /* 지원 안 하면 생략 */ }
    return { ok: true, version: VERSION, used: usage.used, files: usage.files, free };
  }
  const bumpUsage = (delta, nfiles) => { usage.used = Math.max(0, usage.used + delta); usage.files = Math.max(0, usage.files + nfiles); };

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
      res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, PUT, DELETE, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
      res.setHeader("Access-Control-Expose-Headers", "Content-Length");
      res.setHeader("Access-Control-Max-Age", "600");
      return true;
    }
    return !o; // Origin 없는 요청(curl, 백업 스크립트)은 통과
  };
  const safePath = (key) => {
    if (!KEY_RE.test(key) || key.length > 200) return null;
    const p = path.resolve(dataDir, key);
    return p.startsWith(dataDir + path.sep) ? p : null;
  };
  const bearer = (req) => { const a = req.headers.authorization || ""; return a.startsWith("Bearer ") ? a.slice(7).trim() : null; };

  async function handle(req, res) {
    const allowed = cors(req, res);
    if (req.method === "OPTIONS") { res.writeHead(allowed ? 204 : 403); res.end(); return; }
    if (!allowed) return send(res, 403, { error: "origin not allowed" });
    const url = new URL(req.url, "http://x");

    if (url.pathname === "/health" && (req.method === "GET" || req.method === "HEAD")) {
      return send(res, 200, await health());
    }
    if (!url.pathname.startsWith("/o/")) return send(res, 404, { error: "not found" });

    const key = decodeURIComponent(url.pathname.slice(3));
    const file = safePath(key);
    if (!file) return send(res, 400, { error: "bad key" });

    const user = await identify(bearer(req));
    if (!user) return send(res, 401, { error: "login required" });
    if (!key.startsWith(user.familyId + "/")) return send(res, 403, { error: "not your family" });

    if (req.method === "PUT") {
      const declared = Number(req.headers["content-length"] || 0);
      if (declared > maxBytes) return send(res, 413, { error: "too large" });
      await fsp.mkdir(path.dirname(file), { recursive: true });
      const tmp = `${file}.${crypto.randomBytes(4).toString("hex")}.part`;
      let n = 0, over = false;
      try {
        await new Promise((ok, no) => {
          const ws = fs.createWriteStream(tmp, { flags: "wx" });
          req.on("data", (c) => { n += c.length; if (n > maxBytes && !over) { over = true; req.destroy(); } });
          req.on("error", no); ws.on("error", no); ws.on("finish", ok);
          req.pipe(ws);
        });
        if (over) throw Object.assign(new Error("too large"), { status: 413 });
        let before = 0;
        try { before = (await fsp.stat(file)).size; } catch { /* 새 파일 */ }
        await fsp.rename(tmp, file);
        bumpUsage(n - before, before ? 0 : 1);
        log("PUT", key, n, user.uid.slice(0, 8));
        return send(res, 201, { ok: true, bytes: n });
      } catch (e) {
        await fsp.rm(tmp, { force: true }).catch(() => {});
        if (e && e.code === "ENOSPC") return send(res, 507, { error: "disk full" });
        if (e && e.status === 413) return send(res, 413, { error: "too large" });
        log("PUT 실패", key, e && e.message);
        return send(res, 500, { error: "write failed" });
      }
    }

    if (req.method === "GET" || req.method === "HEAD") {
      let st;
      try { st = await fsp.stat(file); } catch { return send(res, 404, { error: "no such photo" }); }
      if (!st.isFile()) return send(res, 404, { error: "no such photo" });
      const ext = key.split(".").pop();
      res.writeHead(200, {
        "Content-Type": MIME[ext] || "application/octet-stream", "Content-Length": st.size,
        "Cache-Control": "private, max-age=3600", "Last-Modified": st.mtime.toUTCString(),
      });
      if (req.method === "HEAD") return res.end();
      fs.createReadStream(file).on("error", () => res.destroy()).pipe(res);
      return;
    }

    if (req.method === "DELETE") {
      if (!(await canDelete(user, key))) return send(res, 403, { error: "not yours" });
      let st = null;
      try { st = await fsp.stat(file); } catch { return send(res, 404, { error: "no such photo" }); }
      await fsp.unlink(file);
      bumpUsage(-st.size, -1);
      log("DELETE", key, user.uid.slice(0, 8));
      return send(res, 200, { ok: true });
    }

    return send(res, 405, { error: "method not allowed" });
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((e) => { log("오류", e && e.message); if (!res.headersSent) send(res, 500, { error: "server error" }); else res.destroy(); });
  });
  server.requestTimeout = 10 * 60 * 1000;   // 큰 원본을 느린 회선으로 올릴 수 있게
  return server;
}

/* ── 직접 실행 ─────────────────────────────────────────────────────── */
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const env = process.env;
  const server = createServer({
    dataDir: env.DATA_DIR || "/data",
    supabaseUrl: env.SUPABASE_URL,
    anonKey: env.SUPABASE_ANON_KEY,
    allowedOrigins: (env.ALLOWED_ORIGINS || "https://scott910512-source.github.io").split(","),
    maxMb: env.MAX_MB || 100,
  });
  const port = Number(env.PORT || 8787);
  server.listen(port, () => console.log(`또또 데스크탑 저장소 v${VERSION} · 포트 ${port} · 폴더 ${env.DATA_DIR || "/data"}`));
  const stop = () => server.close(() => process.exit(0));
  process.on("SIGTERM", stop); process.on("SIGINT", stop);
}
