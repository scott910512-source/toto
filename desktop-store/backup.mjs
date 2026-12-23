/* ============================================================================
   또또 데스크탑 백업 — 매일 한 번 Supabase 자료를 이 컴퓨터 하드디스크로
   ----------------------------------------------------------------------------
   · 의존성 없음 (Node 20+ 내장 모듈만). server.mjs 가 불러 쓴다.
   · 백업 전용 가족 계정(TOTO_BACKUP_EMAIL/PASSWORD)으로 로그인해 RLS 가 허락하는
     만큼만 읽는다. service_role 키는 쓰지 않는다. anon 키 + 그 계정 토큰뿐.
   · 결과
       /data/backups/YYYY-MM-DD/records.json · media.json · albums.json · family.json
                               backup-YYYY-MM-DD.json  (앱 📥 가져오기 형식 v3, 사진 데이터 없음)
                               manifest.json           (개수 · sha256 · 시각 · 버전)
       /data/backups/last-run.json                      (마지막 실행 결과 — 재시작해도 남음)
       /data/mirror/<storage 경로>                       (Supabase 파일 사본 — 새 것만 받음)
   · 날짜 폴더는 KEEP_DAYS 지나면 지운다. /data/mirror 와 desk 원본은 절대 안 지운다.
   · 시계(now)·fetch 를 주입받는다 — 테스트가 기다리지 않게.
   ========================================================================== */
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

export const BACKUP_FORMAT = 1;          // 이 폴더 구조(manifest) 의 판
export const APP_BACKUP_VERSION = 3;     // src/lib/backupTypes.ts 의 BACKUP_VERSION
const DATE_DIR_RE = /^\d{4}-\d{2}-\d{2}$/;
const MIRROR_SEG_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const DAY = 86_400_000;

/* ── 시간대 계산 (Intl 만 사용) ──────────────────────────────────────── */
const fmtCache = new Map();
function parts(date, tz) {
  const k = tz || "";
  let f = fmtCache.get(k);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz || undefined, hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    });
    fmtCache.set(k, f);
  }
  const o = {};
  for (const p of f.formatToParts(date)) if (p.type !== "literal") o[p.type] = Number(p.value);
  if (o.hour === 24) o.hour = 0;
  return o;
}
const pad = (n) => String(n).padStart(2, "0");
export const localDate = (date, tz) => { const p = parts(date, tz); return `${p.year}-${pad(p.month)}-${pad(p.day)}`; };
const localHM = (date, tz) => { const p = parts(date, tz); return p.hour * 60 + p.minute; };
/** 그 시간대의 벽시계 시각(y,m,d,H,M) → 실제 시각 */
function zonedToUtc(y, m, d, H, M, tz) {
  const want = Date.UTC(y, m - 1, d, H, M);
  let t = want;
  for (let i = 0; i < 3; i++) {
    const p = parts(new Date(t), tz);
    const got = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    t += want - got;
  }
  return new Date(t);
}
function parseAt(s) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || "").trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return 3 * 60 + 30;
  return Number(m[1]) * 60 + Number(m[2]);
}

/* ── 파일 쓰기 ──────────────────────────────────────────────────────── */
async function writeAtomic(file, data) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${crypto.randomBytes(4).toString("hex")}.part`;
  try {
    await fsp.writeFile(tmp, data);
    await fsp.rename(tmp, file);
  } catch (e) {
    await fsp.rm(tmp, { force: true }).catch(() => {});
    throw e;
  }
}
const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

/* ── 앱 백업(v3) 모양으로 — src/repositories/legacyMappers.ts 의 fromDb 와 같은 변환 ── */
const mapRecord = (r) => ({
  id: r.id, type: r.type, at: r.at, createdAt: r.created_at,
  createdBy: r.created_by, creatorName: r.creator_name,
  ...(r.data && typeof r.data === "object" ? r.data : {}),
});
const mapPhoto = (r) => ({
  id: r.id, albumId: r.album_id || null, url: "", thumbUrl: null,
  storagePath: r.storage_path, previewPath: r.preview_path, thumbPath: r.thumb_path,
  caption: r.caption || "", category: r.category || "baby",
  uploaderName: r.uploader_name, uploadedBy: r.uploaded_by,
  createdAt: r.uploaded_at, takenAt: r.captured_at,
  people: r.people || [], place: r.place || "", gps: r.gps || null,
  vis: r.vis || "public", likedBy: r.liked_by || [], favorite: !!r.favorite,
  width: r.width, height: r.height, bytes: r.bytes, type: r.type,
  ...(r.tags !== undefined ? { tags: r.tags || [] } : {}),
  ...(r.duration_sec !== undefined ? { durationSec: r.duration_sec } : {}),
});
const mapAlbum = (r) => ({
  id: r.id, title: r.title, emoji: r.emoji || "📁", description: r.description || "",
  coverMediaId: r.cover_media_id, eventDate: r.event_date,
  sortOrder: r.sort_order || 0, createdBy: r.created_by, createdAt: r.created_at,
});

/** storage 경로를 미러 폴더 안의 안전한 파일 경로로. 이상하면 null */
function mirrorFile(mirrorDir, p) {
  if (typeof p !== "string" || !p || p.length > 300 || p.startsWith("desk:")) return null;
  const segs = p.split("/");
  if (!segs.every((s) => MIRROR_SEG_RE.test(s) && s !== "." && s !== ".." && !s.includes(".."))) return null;
  const f = path.resolve(mirrorDir, ...segs);
  return f.startsWith(mirrorDir + path.sep) ? f : null;
}

export function createBackup(cfg) {
  const dataDir = path.resolve(cfg.dataDir);
  const backupsDir = path.join(dataDir, "backups");
  const mirrorDir = path.join(dataDir, "mirror");
  const lastRunFile = path.join(backupsDir, "last-run.json");
  const supabaseUrl = String(cfg.supabaseUrl || "").replace(/\/+$/, "");
  const anonKey = cfg.anonKey;
  const bucket = cfg.bucket || "family-media";
  const email = cfg.email ? String(cfg.email).trim() : "";
  const password = cfg.password ? String(cfg.password) : "";
  const enabled = !!(email && password && supabaseUrl && anonKey);
  const atMin = parseAt(cfg.at || "03:30");
  const atStr = `${pad(Math.floor(atMin / 60))}:${pad(atMin % 60)}`;
  const keepDays = Math.max(1, Math.floor(Number(cfg.keepDays || 30)) || 30);
  const tz = cfg.tz || undefined;
  if (tz) parts(new Date(), tz);   // 잘못된 시간대면 여기서 바로 오류
  const now = cfg.now || (() => new Date());
  const doFetch = cfg.fetchFn || ((...a) => fetch(...a));
  const log = cfg.log || ((...a) => console.log(new Date().toISOString(), ...a));
  const pageSize = cfg.pageSize || 1000;
  const concurrency = cfg.concurrency || 3;
  const appVersion = cfg.appVersion || "toto-desktop-store";
  const startedAt = now().getTime();

  let running = null;            // 실행 중인 Promise
  let lastRun = null;            // { startedAt, finishedAt, ok, error, counts, bytes, date }
  let catchupDone = false;
  let timer = null;
  try { lastRun = JSON.parse(fs.readFileSync(lastRunFile, "utf8")); } catch { /* 처음 */ }

  /* ── Supabase ── */
  const readErr = async (res) => {
    try { const j = await res.json(); return j.message || j.error_description || j.msg || j.error || `HTTP ${res.status}`; }
    catch { return `HTTP ${res.status}`; }
  };
  async function signIn() {
    const res = await doFetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    // 오류 문구에 계정 정보를 넣지 않는다 (상태 화면에 그대로 보이므로)
    if (!res.ok) throw new Error(`백업 계정 로그인 실패: ${await readErr(res)}`);
    const j = await res.json().catch(() => ({}));
    if (!j.access_token) throw new Error("로그인 응답에 토큰이 없어요");
    return j.access_token;
  }
  async function fetchAll(token, table, query) {
    const rows = [];
    let total = -1;
    for (let from = 0; ; from += pageSize) {
      const res = await doFetch(`${supabaseUrl}/rest/v1/${table}?${query}`, {
        headers: {
          apikey: anonKey, Authorization: `Bearer ${token}`, Accept: "application/json",
          Range: `${from}-${from + pageSize - 1}`, "Range-Unit": "items", Prefer: "count=exact",
        },
      });
      if (res.status === 416) break;    // 범위를 넘었다 — 끝
      if (!res.ok) throw new Error(`${table} 읽기 실패: ${await readErr(res)}`);
      const page = await res.json();
      if (!Array.isArray(page)) throw new Error(`${table} 응답이 목록이 아니에요`);
      const m = /\/(\d+|\*)$/.exec(res.headers.get("content-range") || "");
      if (m && m[1] !== "*") total = Number(m[1]);
      rows.push(...page);
      if (page.length < pageSize) break;
      if (total >= 0 && rows.length >= total) break;
    }
    if (total >= 0 && rows.length !== total) throw new Error(`${table}: ${total}행이어야 하는데 ${rows.length}행만 읽었어요`);
    return rows;
  }
  const encPath = (p) => p.split("/").map(encodeURIComponent).join("/");
  async function download(token, p, file) {
    const sign = await doFetch(`${supabaseUrl}/storage/v1/object/sign/${bucket}/${encPath(p)}`, {
      method: "POST",
      headers: { apikey: anonKey, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ expiresIn: 300 }),
    });
    if (!sign.ok) throw Object.assign(new Error(`서명 실패: ${await readErr(sign)}`), { status: sign.status });
    const j = await sign.json().catch(() => ({}));
    const s = j.signedURL || j.signedUrl;
    if (!s) throw new Error("서명 응답이 비어 있어요");
    const url = /^https?:/.test(s) ? s : `${supabaseUrl}/storage/v1${s.startsWith("/") ? "" : "/"}${s}`;
    const res = await doFetch(url);
    if (!res.ok) throw new Error(`내려받기 실패: HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length) throw new Error("빈 파일");
    await writeAtomic(file, buf);
    return buf.length;
  }

  /* ── 한 번 실행 ── */
  async function runOnce() {
    const t0 = now();
    const date = localDate(t0, tz);
    const counts = { records: 0, media: 0, albums: 0, files: 0, downloaded: 0, skipped: 0, failed: 0 };
    let bytes = 0;
    const info = { date, startedAt: t0.toISOString(), finishedAt: null, ok: false, error: null, counts, bytes: 0 };
    log("백업 시작", date);
    try {
      let token = await signIn();
      let tokenAt = Date.now();

      const fam = await fetchAll(token, "families", "select=*");
      if (!fam.length) throw new Error("백업 계정으로 가족 정보를 읽을 수 없어요 (승인된 가족 계정인지 확인)");
      const [records, media, albums, spots] = await Promise.all([
        fetchAll(token, "records", "select=*&order=at.asc,id.asc"),
        fetchAll(token, "media", "select=*&order=uploaded_at.asc,id.asc"),
        fetchAll(token, "albums", "select=*&order=sort_order.asc,id.asc"),
        // 사진 위치는 부모만 읽는 표에 따로 있다. 표가 없는 옛 DB 면 비운다 — 다른 오류는 백업 실패로 알린다
        fetchAll(token, "media_private", "select=media_id,gps&order=media_id.asc").catch((e) => {
          if (/media_private.*(schema cache|does not exist)/.test(String(e && e.message))) return [];
          throw e;
        }),
      ]);
      const gpsOf = new Map(spots.map((s) => [s.media_id, s.gps]));
      for (const m of media) if (gpsOf.has(m.id)) m.gps = gpsOf.get(m.id);
      counts.records = records.length; counts.media = media.length; counts.albums = albums.length;
      const family = fam[0];

      // 1) 날짜 폴더에 JSON — 파일마다 임시 파일 → 이름 바꾸기, manifest 는 맨 마지막
      const dir = path.join(backupsDir, date);
      const exportedAt = now().toISOString();
      const photos = media.map(mapPhoto);
      const appFile = {
        exportedAt, version: APP_BACKUP_VERSION,
        baby: (family && family.baby) || {},
        records: records.map(mapRecord), photos, albums: albums.map(mapAlbum), users: [],
        summary: {
          records: records.length, photos: photos.length, photosExpected: photos.length,
          albums: albums.length, users: 0, failedPhotoIds: [],
        },
        source: "desktop-store",   // 사진 데이터(url)는 비어 있다 — 파일은 /data/mirror 에
      };
      const outputs = {
        "records.json": records, "media.json": media, "albums.json": albums, "family.json": family,
        [`backup-${date}.json`]: appFile,
      };
      const files = {};
      for (const [name, val] of Object.entries(outputs)) {
        const buf = Buffer.from(JSON.stringify(val, null, 1));
        await writeAtomic(path.join(dir, name), buf);
        files[name] = { bytes: buf.length, sha256: sha256(buf) };
        bytes += buf.length;
      }

      // 2) Supabase 파일 미러 — 없는 것만, 동시에 3개까지
      const want = new Map();   // storage 경로 → 파일
      const paths = media.map((m) => [m.thumb_path, m.preview_path, m.storage_path]);
      paths.push(records.map((r) => r.data && r.data.imagePath));   // 💌 편지 사진
      for (const list of paths) {
        for (const p of list) {
          if (!p || String(p).startsWith("desk:") || want.has(p)) continue;   // desk 원본은 이미 /data/<key>
          const f = mirrorFile(mirrorDir, String(p));
          if (!f) { counts.failed++; log("미러 건너뜀(경로 이상)", String(p).slice(0, 80)); continue; }
          want.set(String(p), f);
        }
      }
      counts.files = want.size;
      const queue = [...want.entries()];
      const relogin = async () => {
        if (Date.now() - tokenAt > 45 * 60 * 1000) { token = await signIn(); tokenAt = Date.now(); }
      };
      async function worker() {
        for (let item = queue.shift(); item; item = queue.shift()) {
          const [p, f] = item;
          try {
            const st = await fsp.stat(f).catch(() => null);
            if (st && st.isFile() && st.size > 0) { counts.skipped++; continue; }
            await relogin();
            let n;
            try { n = await download(token, p, f); }
            catch (e) {
              if (e && e.status === 401) { token = await signIn(); tokenAt = Date.now(); n = await download(token, p, f); }
              else throw e;
            }
            counts.downloaded++; bytes += n;
          } catch (e) {
            counts.failed++;
            log("미러 실패", p.slice(0, 80), e && e.message);
          }
        }
      }
      await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker));

      // 3) manifest
      const finishedAt = now().toISOString();
      const manifest = {
        format: BACKUP_FORMAT, app: appVersion, appBackupVersion: APP_BACKUP_VERSION,
        date, startedAt: info.startedAt, finishedAt,
        counts: { ...counts }, files,
      };
      const mbuf = Buffer.from(JSON.stringify(manifest, null, 1));
      await writeAtomic(path.join(dir, "manifest.json"), mbuf);
      bytes += mbuf.length;

      // 4) 오래된 날짜 폴더 정리 (미러·원본은 손대지 않는다)
      await prune();

      Object.assign(info, { finishedAt, ok: true, bytes });
      log("백업 끝", date, JSON.stringify(counts));
    } catch (e) {
      Object.assign(info, { finishedAt: now().toISOString(), ok: false, error: String((e && e.message) || e).slice(0, 300), bytes });
      log("백업 실패", info.error);
    }
    lastRun = info;
    await writeAtomic(lastRunFile, JSON.stringify(info, null, 1)).catch((e) => log("last-run 저장 실패", e && e.message));
    return info;
  }

  /** KEEP_DAYS 보다 오래된 날짜 폴더만 지운다. backups/ 바깥은 보지도 않는다. */
  async function prune() {
    const cutoff = localDate(new Date(now().getTime() - keepDays * DAY), tz);
    let ents = [];
    try { ents = await fsp.readdir(backupsDir, { withFileTypes: true }); } catch { return []; }
    const removed = [];
    for (const e of ents) {
      if (!e.isDirectory() || !DATE_DIR_RE.test(e.name) || e.name >= cutoff) continue;
      await fsp.rm(path.join(backupsDir, e.name), { recursive: true, force: true });
      removed.push(e.name);
    }
    if (removed.length) log("오래된 백업 정리", removed.join(","));
    return removed;
  }

  /** 지금 실행. 이미 돌고 있으면 { started:false } */
  function run() {
    if (!enabled) return { started: false, reason: "disabled" };
    if (running) return { started: false, reason: "running", promise: running };
    running = runOnce().finally(() => { running = null; });
    return { started: true, promise: running };
  }

  function nextRunAt() {
    if (!enabled) return null;
    const t = now();
    const p = parts(t, tz);
    let cand = zonedToUtc(p.year, p.month, p.day, Math.floor(atMin / 60), atMin % 60, tz);
    const ranToday = lastRun && lastRun.date === localDate(t, tz) && localHM(new Date(lastRun.startedAt), tz) >= atMin;
    if (cand.getTime() <= t.getTime() - 60_000 || ranToday) {
      const nx = parts(new Date(cand.getTime() + 36 * 3600_000), tz);   // 다음날(서머타임 안전)
      cand = zonedToUtc(nx.year, nx.month, nx.day, Math.floor(atMin / 60), atMin % 60, tz);
    }
    return cand.toISOString();
  }

  /** 1분마다 불린다. 정해진 시각(5분 안쪽)이면 하루 한 번, 시작 2분 뒤 오늘 것이 없으면 한 번. */
  function tick() {
    if (!enabled || running) return null;
    const t = now();
    const today = localDate(t, tz);
    const hm = localHM(t, tz);
    const doneToday = lastRun && lastRun.date === today && localHM(new Date(lastRun.startedAt), tz) >= atMin;
    if (hm >= atMin && hm < atMin + 5 && !doneToday) { catchupDone = true; return run(); }
    if (!catchupDone && t.getTime() - startedAt >= 2 * 60_000) {
      catchupDone = true;
      if (!fs.existsSync(path.join(backupsDir, today, "manifest.json"))) return run();
    }
    return null;
  }

  function start() {
    if (!enabled || timer) return;
    timer = setInterval(() => { try { tick(); } catch (e) { log("스케줄 오류", e && e.message); } }, 60_000);
    timer.unref?.();
  }
  function stop() { if (timer) clearInterval(timer); timer = null; }

  function status() {
    const lr = lastRun ? {
      startedAt: lastRun.startedAt, finishedAt: lastRun.finishedAt, ok: !!lastRun.ok, error: lastRun.error || null,
      counts: lastRun.counts || null, bytes: lastRun.bytes || 0,
    } : null;
    return {
      enabled, running: !!running,
      ...(enabled ? {} : { reason: "TOTO_BACKUP_EMAIL / TOTO_BACKUP_PASSWORD 가 없어 백업이 꺼져 있어요" }),
      at: atStr, keepDays, nextRunAt: nextRunAt(),
      lastRun: lr,
      // 설계 문서 §5 의 평평한 모양도 함께 (lastRun 과 같은 값)
      ok: lr ? lr.ok : null, counts: lr ? lr.counts : null, bytes: lr ? lr.bytes : 0, error: lr ? lr.error : null,
    };
  }

  return { enabled, run, tick, start, stop, status, prune, nextRunAt, whenIdle: () => running || Promise.resolve(lastRun) };
}
