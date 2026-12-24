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
import { pipeline, Transform } from "node:stream";
import { createBackup } from "./backup.mjs";

export const VERSION = "1.4.1";

const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*(\/[A-Za-z0-9][A-Za-z0-9_-]*)*\.[a-z0-9]{1,5}$/;
const RESERVED_TOP = new Set(["mirror", "backups"]);   // /data 안의 백업 폴더 — 키로 못 쓴다
const PARENT_ROLES = new Set(["admin", "parent"]);
const isParent = (u) => !!u && PARENT_ROLES.has(u.role);
const GUEST_ROLES = new Set(["family", "gallery_only"]);   // 초대 가족 — 영상 재생만 (위치 정보를 가린 것)

/* 영상 파일(mov·mp4)에서 찍은 위치·기기 정보를 가리고 내보내기 (1.4.0)
   아이폰 영상에는 찍은 곳의 좌표가 들어 있다 → 초대 가족에게는 이걸 지운 것만 보낸다.
   원본 파일은 건드리지 않는다. 보낼 때 그 자리만 0 으로 덮는다 — 길이가 그대로라 화면·소리 위치도,
   부분 전송(Range)도 맞는다. 구조를 모르겠으면 null → 부르는 쪽이 보내지 않는다. */

const KEEP_TOP = new Set(["ftyp", "moov", "mdat"]);
const KEEP_MOOV = new Set(["mvhd", "trak", "iods", "clip", "ctab"]);
const KEEP_MDIA = new Set(["mdhd", "hdlr", "minf", "elng"]);
const KEEP_MINF = new Set(["vmhd", "smhd", "gmhd", "nmhd", "hdlr", "dinf", "stbl"]);
const KEEP_STBL = new Set(["stsd", "stts", "stss", "ctts", "cslg", "stsc", "stsz", "stz2", "stco", "co64", "sdtp", "sgpd", "sbgp", "stps", "stsh", "subs", "padb", "saiz", "saio"]);
const KEEP_TRAK = new Set(["tkhd", "tapt", "edts", "tref", "mdia", "load", "clip", "matt", "imap", "txas"]);

/** 가릴 상자들 [{ at, body, end }] — at: 상자 시작, body: 내용 시작. 구조가 이상하면 null */
export async function findPrivateBoxes(file) {
  const fh = await fsp.open(file, "r");
  try {
    const total = (await fh.stat()).size;
    const out = [];
    let count = 0, sawMoov = false;
    const read = async (at, n) => {
      const b = Buffer.alloc(n);
      const { bytesRead } = await fh.read(b, 0, n, at);
      return bytesRead === n ? b : null;
    };
    const boxes = async (from, to) => {
      const list = [];
      let at = from;
      while (at < to) {
        if (++count > 20000) throw new Error("too many boxes");
        if (to - at < 8) {
          const rest = await read(at, to - at);
          if (rest && rest.every((x) => x === 0)) break;   // QuickTime 은 끝에 0 네 바이트를 붙이기도 한다
          throw new Error("short box");
        }
        const h = await read(at, 8);
        if (!h) throw new Error("short read");
        let size = h.readUInt32BE(0), head = 8;
        const type = h.toString("latin1", 4, 8);
        if (size === 1) {
          const big = await read(at + 8, 8);
          if (!big) throw new Error("short read");
          size = Number(big.readBigUInt64BE(0)); head = 16;
        } else if (size === 0) size = to - at;             // 끝까지
        if (!Number.isSafeInteger(size) || size < head || at + size > to) throw new Error("bad size");
        list.push({ type, at, body: at + head, end: at + size });
        at += size;
      }
      return list;
    };
    const handlerOf = async (trak) => {
      const mdia = (await boxes(trak.body, trak.end)).find((b) => b.type === "mdia");
      const hdlr = mdia && (await boxes(mdia.body, mdia.end)).find((b) => b.type === "hdlr");
      const v = hdlr && hdlr.end - hdlr.body >= 12 ? await read(hdlr.body + 8, 4) : null;
      return v ? v.toString("latin1") : null;
    };
    const top0 = await boxes(0, total);
    if (top0.some((b) => b.type === "moof")) return null;    // 조각난 영상 — 조각마다 정보가 숨을 수 있다
    for (const top of top0) {
      if (!KEEP_TOP.has(top.type)) { out.push(top); continue; }
      if (top.type !== "moov") continue;
      sawMoov = true;
      for (const b of await boxes(top.body, top.end)) {
        if (b.type === "cmov" || b.type === "mvex") return null;                // 압축된 목차 — 들여다볼 수 없다
        if (!KEEP_MOOV.has(b.type)) { out.push(b); continue; }
        if (b.type !== "trak") continue;
        const kind = await handlerOf(b);
        if (kind !== "vide" && kind !== "soun") {
          /* 화면·소리가 아닌 줄(아이폰의 시간별 정보)은 목차와 내용 조각을 모두 덮는다 */
          for (const s of await samplesOf(b, boxes, read)) {
            if (s.end > total) return null;
            out.push({ raw: true, at: s.at, body: s.at, end: s.end });
          }
          out.push(b);
          continue;
        }
        for (const c of await boxes(b.body, b.end)) {
          if (!KEEP_TRAK.has(c.type)) out.push(c);
          else if (c.type === "mdia") for (const d of await boxes(c.body, c.end)) {
            if (!KEEP_MDIA.has(d.type)) out.push(d);
            else if (d.type === "minf") for (const m of await boxes(d.body, d.end)) {
              if (!KEEP_MINF.has(m.type)) out.push(m);
              else if (m.type === "stbl") for (const t of await boxes(m.body, m.end)) if (!KEEP_STBL.has(t.type)) out.push(t);
            }
          }
        }
      }
    }
    return sawMoov ? out.sort((a, b) => a.at - b.at) : null;
  } catch { return null; }
  finally { await fh.close().catch(() => {}); }
}

/** 한 줄(trak)의 내용 조각들이 파일 어디에 있나 — stco/co64 · stsc · stsz */
async function samplesOf(trak, boxes, read) {
  const inside = async (b, type) => b && (await boxes(b.body, b.end)).find((x) => x.type === type);
  const stbl = await inside(await inside(await inside(trak, "mdia"), "minf"), "stbl");
  if (!stbl) return [];
  const kids = await boxes(stbl.body, stbl.end);
  const body = async (t) => {
    const b = kids.find((x) => x.type === t);
    if (!b) return null;
    if (b.end - b.body > 8 * 1024 * 1024) throw new Error("too big");
    return read(b.body, b.end - b.body);
  };
  const [stsz, stsc, stco, co64] = [await body("stsz"), await body("stsc"), await body("stco"), await body("co64")];
  const offs = stco || co64;
  if (!stsz || !stsc || !offs) throw new Error("no sample table");
  const fixed = stsz.readUInt32BE(4), n = stsz.readUInt32BE(8);
  const chunks = offs.readUInt32BE(4), runs = stsc.readUInt32BE(4);
  const out = [];
  let s = 0, run = 0;
  for (let c = 0; c < chunks && s < n; c++) {
    while (run + 1 < runs && stsc.readUInt32BE(8 + (run + 1) * 12) <= c + 1) run++;
    const per = stsc.readUInt32BE(8 + run * 12 + 4);
    const at = co64 && !stco ? Number(offs.readBigUInt64BE(8 + c * 8)) : offs.readUInt32BE(8 + c * 4);
    let len = 0;
    for (let i = 0; i < per && s < n; i++, s++) len += fixed || stsz.readUInt32BE(12 + s * 4);
    if (len) out.push({ at, end: at + len });
  }
  return out;
}

/** start 부터 흘러가는 내용 위에 가림막을 덮는다 */
export function maskStream(list, start) {
  let pos = start;
  const FREE = Buffer.from("free", "latin1");
  return new Transform({
    transform(chunk, _enc, cb) {
      const from = pos, to = pos + chunk.length;
      pos = to;
      let out = chunk;
      for (const b of list) {
        if (b.at >= to || b.end <= from) continue;
        if (out === chunk) out = Buffer.from(chunk);
        if (!b.raw) for (let i = 0; i < 4; i++) { const p = b.at + 4 + i; if (p >= from && p < to) out[p - from] = FREE[i]; }
        const a = Math.max(b.body, from), z = Math.min(b.end, to);
        if (z > a) out.fill(0, a - from, z - from);
      }
      cb(null, out);
    },
  });
}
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
  /* g = 초대 가족용 주소 (위치 정보를 가리고 보낸다). 서명에 들어 있어 떼어 낼 수 없다 */
  const signOf = (key, exp, g) => crypto.createHmac("sha256", signSecret).update(`${g ? "guest" : "full"}\n${key}\n${exp}`).digest("base64url");
  const makeSigned = (key, g) => { const exp = Date.now() + signTtl; return { st: `${g ? "g" : ""}${exp}.${signOf(key, exp, g)}`, exp }; };
  /** null: 안 통함 · { guest } */
  const signedOk = (key, st) => {
    const m = /^(g?)(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(String(st || ""));
    if (!m) return null;
    const exp = Number(m[2]), t = Date.now(), guest = m[1] === "g";
    if (!(exp > t) || exp > t + signTtl + 1000) return null;
    const a = Buffer.from(m[3]), b = Buffer.from(signOf(key, exp, guest));
    return a.length === b.length && crypto.timingSafeEqual(a, b) ? { guest } : null;
  };
  const masks = new Map();   // key → { mtimeMs, size, list }
  async function maskFor(key, file) {
    const st = await fsp.stat(file);
    const c = masks.get(key);
    if (c && c.mtimeMs === st.mtimeMs && c.size === st.size) return c.list;
    const list = await findPrivateBoxes(file);
    masks.delete(key); masks.set(key, { mtimeMs: st.mtimeMs, size: st.size, list });
    if (masks.size > 300) masks.delete(masks.keys().next().value);
    return list;
  }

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
  const maxAsking = Math.max(1, Number(cfg.maxLookups || 60));
  const maxAskingPer = Math.max(1, Number(cfg.maxLookupsPerClient || 8));   // 한 곳에서 가짜 토큰을 쏟아도 가족은 들어온다
  const askingBy = new Map();   // 접속한 곳 → 묻는 중인 수
  const maxStreams = Math.max(1, Number(cfg.maxVideosPerClient || 12));
  const streams = new Map();    // 접속한 곳 → 보내는 중인 영상 수
  const sendIdleMs = Math.max(100, Number(cfg.sendIdleMs || 120000));   // 받는 쪽이 멈추면 끊는다 (이어 보기는 앱이 다시 부른다)
  /* 접속한 곳: 같은 PC 의 Tailscale 이 붙여 준 주소만 믿는다 (맨 끝 값 — 앞쪽은 손님이 적을 수 있다) */
  const clientOf = (req) => {
    const ip = String(req.socket.remoteAddress || "");
    if (!/^(::1|127\.|::ffff:127\.)/.test(ip)) return ip;
    return String(req.headers["x-forwarded-for"] || "").split(",").pop().trim().slice(0, 64) || ip;
  };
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
  async function identify(token, from = "") {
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
    const mine = askingBy.get(from) || 0;
    if (mine >= maxAskingPer) throw Object.assign(new Error("busy"), { status: 503 });
    askingBy.set(from, mine + 1);
    const p = lookUp(token, h, uid, exp).finally(() => {
      asking.delete(h);
      const n = (askingBy.get(from) || 1) - 1;
      if (n > 0) askingBy.set(from, n); else askingBy.delete(from);
    });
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
  /** 초대 가족이 그 영상을 봐도 되나 — 그 사람 토큰으로 영상 행이 보이고, 승인 대기가 아니어야 한다 */
  async function canSeeVideo(user, key) {
    const ck = `${user.th}\nv:${key}`;
    const c = decisions.get(ck);
    if (c && Date.now() - c.at < c.ttl) return c.ok;
    const res = await doFetch(`${supabaseUrl}/rest/v1/media?select=id,type,vis&or=${mediaFilter(key)}`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${user.token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(askMs),
    });
    if (!res.ok) return false;
    const rows = await res.json().catch(() => null);
    const ok = Array.isArray(rows) && rows.some((r) => r && r.type === "video" && r.vis !== "pending");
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
    const user = await identify(bearer(req), clientOf(req));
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
  async function serveFile(req, res, key, file, mask = null) {
    if (req.method === "GET" && VIDEO_EXT.has(key.split(".").pop())) {
      const from = clientOf(req), n = streams.get(from) || 0;
      if (n >= maxStreams) return send(res, 503, { error: "busy" });
      streams.set(from, n + 1);
      res.once("close", () => { const k = (streams.get(from) || 1) - 1; if (k > 0) streams.set(from, k); else streams.delete(from); });
    }
    res.setTimeout(sendIdleMs, () => res.destroy());
    const flow = (opt) => (mask && mask.length
      ? pipeline(fs.createReadStream(file, opt), maskStream(mask, (opt && opt.start) || 0), res, () => {})
      : pipeline(fs.createReadStream(file, opt), res, () => {}));   // 받다 끊기면 파일도 닫는다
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
      flow({ start, end });
      return;
    }
    res.writeHead(200, { ...head, "Content-Length": st.size });
    if (req.method === "HEAD") return res.end();
    flow();
  }

  async function handle(req, res) {
    const allowed = cors(req, res);
    if (req.method === "OPTIONS") { res.writeHead(allowed ? 204 : 403); res.end(); return; }
    if (!allowed) return send(res, 403, { error: "origin not allowed" });
    const url = new URL(req.url, "http://x");

    if (url.pathname === "/health" && (req.method === "GET" || req.method === "HEAD")) {
      // 토큰 없이는 살아 있는지만. 사용량·여유 공간은 부모 토큰이 있을 때만. 백업 계정 정보는 절대 안 넣는다.
      const t = bearer(req);
      const u = t ? await identify(t, clientOf(req)).catch(() => null) : null;
      return send(res, 200, await health(isParent(u)));
    }

    if (url.pathname === "/backup/status" || url.pathname === "/backup/run") {
      const isRun = url.pathname === "/backup/run";
      if (req.method !== (isRun ? "POST" : "GET")) return send(res, 405, { error: "method not allowed" });
      const user = await identify(bearer(req), clientOf(req));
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
      const ok = isVideo ? signedOk(key, st) : null;
      if (!ok) return send(res, 403, { error: "bad link" });
      if (!(await realParentOk(file))) return send(res, 400, { error: "bad key" });
      if (!ok.guest) return serveFile(req, res, key, file);
      const mask = await exactFile(file, key).then((e) => (e ? maskFor(key, file) : null)).catch(() => null);
      if (!mask) return send(res, 404, { error: "no such photo" });
      return serveFile(req, res, key, file, mask);
    }

    const user = await identify(bearer(req), clientOf(req));
    if (!user) return send(res, 401, { error: "login required" });
    if (!key.startsWith(user.familyId + "/")) return send(res, 403, { error: "not your family" });
    if (!isParent(user) && !(isSign && GUEST_ROLES.has(user.role))) return send(res, 403, { error: "parents only" });
    if (!(await realParentOk(file))) return send(res, 400, { error: "bad key" });

    if (isSign) {
      if (req.method !== "POST") return send(res, 405, { error: "method not allowed" });
      if (!isVideo) return send(res, 400, { error: "video only" });
      const guest = !isParent(user);
      if (!(await (guest ? canSeeVideo(user, key) : canReadOriginal(user, key, file)))) return send(res, 403, { error: "not visible" });
      try { if (!(await exactFile(file, key)) || !(await fsp.stat(file)).isFile()) throw new Error("x"); }
      catch { return send(res, 404, { error: "no such photo" }); }
      // 위치 정보를 가릴 수 없는 파일이면 초대 가족에게는 주지 않는다
      if (guest && !(await maskFor(key, file).catch(() => null))) return send(res, 422, { error: "cannot clean" });
      const s = makeSigned(key, guest);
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
