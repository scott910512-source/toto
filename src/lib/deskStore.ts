/* ============================================================================
   데스크탑 저장소 — 사진 원본을 집 컴퓨터 하드디스크에 두기
   ----------------------------------------------------------------------------
   왜: Supabase 무료 플랜의 파일 저장은 1 GB. 사진 한 장의 용량 90% 가 원본
       (3~4 MB) 이라 300장이면 찬다. 미리보기(0.4 MB)·썸네일만 Supabase 에
       남기고 원본은 24시간 켜져 있는 데스크탑(desktop-store/ 서버)에 두면
       무료로 2,000장 넘게 간다.

   어떻게: media.storage_path 에 "desk:" 접두사를 붙여 원본이 어디 있는지
       표시한다 ("desk:fam-1/2026/12/abcd_o.jpg"). DB 칼럼을 늘리지 않는다.
       갤러리·슬라이드쇼·달력은 미리보기만 쓰므로 데스크탑이 꺼져 있어도
       평소처럼 보인다. 원본이 필요한 것(다운로드·날짜 도장)만 데스크탑에 간다.

   보안: 서버는 앱 로그인 토큰(Supabase JWT)으로 가족을 확인한다. 새 비밀번호
       없음. 이 파일은 토큰을 받는 함수(getToken)만 알고 값은 모른다.
   ========================================================================== */

export const DESK_PREFIX = "desk:";

export const isDeskPath = (p: unknown): p is string =>
  typeof p === "string" && p.startsWith(DESK_PREFIX);

/** "desk:fam-1/a/b.jpg" → "fam-1/a/b.jpg". desk 경로가 아니면 그대로 */
export const deskKey = (p: string): string => (isDeskPath(p) ? p.slice(DESK_PREFIX.length) : p);

/** 데스크탑 서버 주소 정리. https 만 받는다 (집 밖에서도 열리고, 토큰이 평문으로 새지 않게).
    로컬 테스트용 http://localhost 와 http://127.0.0.1 은 허용. 끝의 / 는 뗀다. */
export function normalizeDeskUrl(input: unknown): string | null {
  const s = String(input ?? "").trim();
  if (!s) return null;
  let u: URL;
  try { u = new URL(s); } catch { return null; }
  const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
  if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) return null;
  if (u.username || u.password || u.search || u.hash) return null;
  const path = u.pathname.replace(/\/+$/, "");
  return `${u.protocol}//${u.host}${path}`;
}

export interface DeskHealth {
  ok: boolean;
  /** 데스크탑 디스크 사용량(바이트) — 우리 사진 폴더만 */
  used?: number;
  /** 디스크 여유 공간(바이트) */
  free?: number;
  files?: number;
  version?: string;
  /** 실패 사유 (ok=false 일 때) */
  error?: string;
}

export interface DeskClientOptions {
  url: string;
  /** 현재 로그인 토큰. 없으면 null — 그러면 요청하지 않고 실패로 답한다 */
  getToken: () => Promise<string | null>;
  fetchFn?: typeof fetch;
  nowFn?: () => number;
  /** health 결과를 다시 묻기까지 (ms). 기본 30초 */
  healthTtlMs?: number;
  /** 올리기가 거절(429)·끊김일 때 다시 하기까지 쉬는 시간들 (ms). 기본 2·5·10초 */
  retryMs?: number[];
}

export interface DeskClient {
  url: string;
  health: (force?: boolean) => Promise<DeskHealth>;
  put: (key: string, body: Blob | ArrayBuffer | Uint8Array, contentType?: string) => Promise<{ bytes: number }>;
  get: (key: string) => Promise<Response>;
  size: (key: string) => Promise<number | null>;
  del: (key: string) => Promise<void>;
  /** 영상을 바로 재생할 임시 주소(그 영상만, 10분). 옛 서버거나 실패하면 null → 통째로 받아서 튼다 */
  streamUrl: (key: string) => Promise<string | null>;
  /** 영상 첫 장면 jpg (p=미리보기, t=썸네일). 서버에 ffmpeg 가 없거나 실패하면 null */
  frame: (key: string, kind: "p" | "t") => Promise<Blob | null>;
  /** 크게 보는 미리보기 jpg. 옛 서버(1.3.0 전)·못 봄·시간 초과면 blob=null. down=true 면 서버 자체가 안 된다 */
  preview: (key: string, timeoutMs?: number) => Promise<{ blob: Blob | null; down: boolean }>;
  /** 데스크탑 백업 상태. 옛 서버(404)면 available=false */
  backupStatus: () => Promise<DeskBackupStatus>;
  /** 지금 백업 (admin). 이미 돌고 있으면(409) running=true */
  backupRun: () => Promise<{ started: boolean; running: boolean }>;
}

export interface DeskBackupStatus {
  /** 서버가 백업 기능을 갖고 있나 (옛 서버는 404) */
  available: boolean;
  /** 백업이 켜져 있나 (.env 에 백업 계정이 없으면 false, reason 에 이유) */
  enabled: boolean;
  reason: string | null;
  running: boolean;
  /** 매일 도는 시각 "03:30" */
  at: string | null;
  nextRunAt: string | null;
  keepDays: number | null;
  /** 마지막으로 끝난(없으면 시작한) 시각 (ISO) — 한 번도 안 돌았으면 null */
  lastRun: string | null;
  ok: boolean | null;
  counts: Record<string, number>;
  bytes: number | null;
  error: string | null;
}

/** 서버가 받는 키 형태 — 가족id/연/월/파일.확장자. ".." 같은 건 애초에 안 만든다 */
export const DESK_KEY_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*(\/[A-Za-z0-9][A-Za-z0-9_-]*)*\.[a-z0-9]{1,5}$/;
export const isValidDeskKey = (k: unknown): k is string =>
  typeof k === "string" && k.length <= 200 && DESK_KEY_RE.test(k);

export function createDeskClient(o: DeskClientOptions): DeskClient {
  const url = normalizeDeskUrl(o.url);
  if (!url) throw new Error("데스크탑 저장소 주소가 올바르지 않아요 (https:// 로 시작해야 해요).");
  const doFetch = o.fetchFn ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const now = o.nowFn ?? (() => Date.now());
  const ttl = o.healthTtlMs ?? 30_000;
  let cached: { at: number; h: DeskHealth } | null = null;

  const objUrl = (key: string): string => {
    if (!isValidDeskKey(key)) throw new Error("사진 경로가 올바르지 않아요.");
    return `${url}/o/${key}`;
  };
  const authed = async (): Promise<Record<string, string>> => {
    const t = await o.getToken();
    if (!t) throw new Error("로그인이 필요해요.");
    return { Authorization: `Bearer ${t}` };
  };
  const fail = (res: Response): Error => deskError(res.status);

  async function health(force = false): Promise<DeskHealth> {
    const t = now();
    if (!force && cached && t - cached.at < ttl) return cached.h;
    let h: DeskHealth;
    try {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 6000) : null;
      /* 서버는 토큰이 없으면 {ok, version} 만 준다(사용량·장수는 가족에게만).
         토큰이 있으면 같이 보낸다. 없으면 그냥 묻는다 — 살아 있는지는 알 수 있다. */
      let tok: string | null = null;
      try { tok = await o.getToken(); } catch { tok = null; }
      const res = await doFetch(`${url}/health`, {
        method: "GET", signal: ctrl?.signal, cache: "no-store",
        ...(tok ? { headers: { Authorization: `Bearer ${tok}` } } : {}),
      });
      if (timer) clearTimeout(timer);
      if (!res.ok) h = { ok: false, error: `HTTP ${res.status}` };
      else {
        const j = (await res.json().catch(() => ({}))) as Partial<DeskHealth>;
        h = { ok: j.ok !== false, used: num(j.used), free: num(j.free), files: num(j.files), version: typeof j.version === "string" ? j.version : undefined };
      }
    } catch (e) {
      h = { ok: false, error: e instanceof Error && e.name === "AbortError" ? "응답 없음 (꺼져 있거나 주소가 틀려요)" : "연결할 수 없어요" };
    }
    cached = { at: t, h };
    return h;
  }

  async function put(key: string, body: Blob | ArrayBuffer | Uint8Array, contentType = "application/octet-stream") {
    /* 여러 장을 한꺼번에 보내면 데스크탑이 잠깐 거절(429)하거나 회선이 끊길 수 있다 → 쉬었다 다시 */
    const waits = o.retryMs ?? [2000, 5000, 10000];
    const target = objUrl(key), auth = await authed();   // 이상한 키·로그인 없음은 다시 해도 같다
    let res: Response;
    for (let i = 0; ; i++) {
      const again = i < waits.length;
      try {
        res = await doFetch(target, {
          method: "PUT", headers: { ...auth, "Content-Type": contentType }, body: body as BodyInit,
        });
        if (res.status !== 429 || !again) break;
      } catch (e) {
        if (!again) throw e;
      }
      await new Promise((ok) => setTimeout(ok, waits[i]));
    }
    /* 409 = 그 키에 이미 파일이 있다 (지난번 올리기가 응답만 못 받은 경우 등).
       크기가 같으면 같은 파일로 보고 끝, 다르면 덮어쓰지 않고 실패로 알린다. */
    if (res.status === 409) {
      const have = await size(key);
      const want = sizeOf(body);
      if (have != null && have === want) return { bytes: have };
      throw deskError(409);
    }
    if (!res.ok) throw fail(res);
    const j = (await res.json().catch(() => ({}))) as { bytes?: unknown };
    return { bytes: num(j.bytes) ?? sizeOf(body) };
  }

  async function get(key: string): Promise<Response> {
    const res = await doFetch(objUrl(key), { method: "GET", headers: await authed() });
    if (!res.ok) throw fail(res);
    return res;
  }

  async function size(key: string): Promise<number | null> {
    const res = await doFetch(objUrl(key), { method: "HEAD", headers: await authed() });
    if (res.status === 404) return null;
    if (!res.ok) throw fail(res);
    const n = Number(res.headers.get("content-length"));
    return Number.isFinite(n) ? n : null;
  }

  async function del(key: string): Promise<void> {
    const res = await doFetch(objUrl(key), { method: "DELETE", headers: await authed() });
    if (res.status === 404) return;          // 이미 없으면 그만
    if (!res.ok) throw fail(res);
  }

  async function streamUrl(key: string): Promise<string | null> {
    try {
      if (!isValidDeskKey(key)) return null;
      const res = await doFetch(`${url}/sign/${key}`, { method: "POST", headers: await authed() });
      if (!res.ok) return null;
      const j = (await res.json().catch(() => ({}))) as { path?: unknown };
      // 서버가 준 경로가 바로 그 키의 것일 때만 쓴다
      return typeof j.path === "string" && j.path.startsWith(`/o/${key}?st=`) ? url + j.path : null;
    } catch { return null; }
  }

  async function frame(key: string, kind: "p" | "t"): Promise<Blob | null> {
    const waits = o.retryMs ?? [1500, 3000];
    try {
      for (let i = 0; ; i++) {
        const res = await doFetch(`${objUrl(key)}?frame=${kind}`, { method: "GET", headers: await authed() });
        if (res.status === 429 && i < waits.length) { await new Promise((ok) => setTimeout(ok, waits[i])); continue; }
        if (!res.ok) return null;
        const b = await res.blob();
        return b.size > 100 ? b : null;
      }
    } catch { return null; }
  }

  async function preview(key: string, timeoutMs = 4000): Promise<{ blob: Blob | null; down: boolean }> {
    if (!isValidDeskKey(key) || !key.endsWith("_p.jpg")) return { blob: null, down: false };
    const h = await health();
    if (!h.ok) return { blob: null, down: true };
    if (!versionAtLeast(h.version, DESK_PREVIEW_VERSION)) return { blob: null, down: false };
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await doFetch(`${url}/p/${key}`, { method: "GET", headers: await authed(), signal: ctrl?.signal, cache: "no-store" });
      if (!res.ok) return { blob: null, down: res.status >= 500 };
      const b = await res.blob();
      return { blob: b.size > 100 && /^image\//.test(b.type) ? b : null, down: false };
    } catch { return { blob: null, down: true }; }
    finally { if (timer) clearTimeout(timer); }
  }

  async function backupStatus(): Promise<DeskBackupStatus> {
    const res = await doFetch(`${url}/backup/status`, { method: "GET", headers: await authed(), cache: "no-store" });
    if (res.status === 404) return { ...parseBackupStatus({}), available: false, enabled: false };
    if (!res.ok) throw fail(res);
    const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return parseBackupStatus(j);
  }

  async function backupRun(): Promise<{ started: boolean; running: boolean }> {
    const res = await doFetch(`${url}/backup/run`, { method: "POST", headers: await authed() });
    if (res.status === 409) return { started: false, running: true };
    if (res.status === 404) throw new Error("이 데스크탑 서버는 백업 기능이 없어요. 서버를 새 버전으로 바꿔 주세요.");
    if (res.status === 503) throw new Error("데스크탑 백업이 꺼져 있어요 (.env 의 백업 계정을 확인해 주세요).");
    if (!res.ok) throw fail(res);
    return { started: true, running: true };
  }

  return { url, health, put, get, size, del, streamUrl, frame, preview, backupStatus, backupRun };
}

/** 미리보기(/p/…)를 내주는 첫 서버 판 */
export const DESK_PREVIEW_VERSION = "1.3.0";
/** "1.10.0" ≥ "1.3.0" — 숫자로 견준다. 모르면 false */
export function versionAtLeast(v: string | undefined, min: string): boolean {
  if (!v || !/^\d+(\.\d+)*$/.test(v)) return false;
  const a = v.split(".").map(Number), b = min.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) return d > 0;
  }
  return true;
}

/** 서버 응답 코드 → 가족에게 보여줄 문구 */
export function deskError(status: number): Error {
  switch (status) {
    case 401: return new Error("데스크탑 저장소가 로그인을 받아주지 않았어요. 다시 로그인해 보세요.");
    case 403: return new Error("이 사진을 데스크탑에서 다룰 권한이 없어요.");
    case 404: return new Error("데스크탑에 그 사진이 없어요.");
    case 409: return new Error("데스크탑에 이미 있는 파일이에요 (크기가 달라 덮어쓰지 않았어요).");
    case 413: return new Error("사진이 너무 커서 데스크탑이 받지 않았어요.");
    case 415: return new Error("데스크탑이 지원하지 않는 파일 형식이에요.");
    case 429: return new Error("데스크탑에 올리는 게 많아요. 잠시 후 다시 해 주세요.");
    case 507: return new Error("데스크탑 디스크 공간 부족 — 디스크가 가득 찼어요.");
    default: return new Error(`데스크탑 저장소 오류 (HTTP ${status})`);
  }
}

const strOrNull = (v: unknown): string | null =>
  typeof v === "string" && v ? v : typeof v === "number" && Number.isFinite(v) ? new Date(v).toISOString() : null;
const countsOf = (v: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  if (v && typeof v === "object") {
    for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
      if (typeof n === "number" && Number.isFinite(n)) out[k] = n;
    }
  }
  return out;
};

/**
 * /backup/status 응답 정리 — 모르는 값은 버린다.
 * 서버: {enabled, running, at, keepDays, nextRunAt, reason?,
 *        lastRun: {startedAt, finishedAt, ok, error, counts, bytes} | null, ok, counts, bytes, error}
 * lastRun 이 객체면 그 안의 값이 우선, 옛 모양(lastRun 이 시각 문자열)도 받는다.
 */
export function parseBackupStatus(j: Record<string, unknown> | null | undefined): DeskBackupStatus {
  const o = j || {};
  const lr = o.lastRun && typeof o.lastRun === "object" ? (o.lastRun as Record<string, unknown>) : null;
  const lastRun = lr ? (strOrNull(lr.finishedAt) ?? strOrNull(lr.startedAt)) : strOrNull(o.lastRun);
  const okv = lr && typeof lr.ok === "boolean" ? lr.ok : typeof o.ok === "boolean" ? o.ok : null;
  const counts = lr && lr.counts ? countsOf(lr.counts) : countsOf(o.counts);
  const errv = lr && typeof lr.error === "string" && lr.error ? lr.error : typeof o.error === "string" && o.error ? o.error : null;
  return {
    available: true,
    enabled: o.enabled !== false,
    reason: typeof o.reason === "string" && o.reason ? o.reason : null,
    running: o.running === true,
    at: typeof o.at === "string" && o.at ? o.at : null,
    nextRunAt: strOrNull(o.nextRunAt),
    keepDays: num(o.keepDays) ?? null,
    lastRun,
    ok: lastRun || lr ? okv : null,
    counts,
    bytes: (lr ? num(lr.bytes) : undefined) ?? num(o.bytes) ?? null,
    error: errv,
  };
}

const COUNT_LABEL: Record<string, [string, string]> = {
  records: ["기록", "건"], media: ["사진", "장"], photos: ["사진", "장"], albums: ["앨범", "개"],
  files: ["파일", "개"], downloaded: ["새로 받음", "개"], skipped: ["이미 있음", "개"], failed: ["실패", "개"],
};
/** {records: 3, media: 5} → "기록 3건 · 사진 5장" */
export function fmtBackupCounts(counts: Record<string, number> | null | undefined): string {
  return Object.entries(counts || {})
    .map(([k, v]) => { const l = COUNT_LABEL[k]; return l ? `${l[0]} ${v.toLocaleString()}${l[1]}` : `${k} ${v}`; })
    .join(" · ");
}

/* ── 데스크탑 주소 확인 (로그인 토큰을 보내도 되는 곳인가) ──────────────────
   데스크탑 주소는 families.baby 에 있다. 누군가 그 값을 바꾸면(가져오기 파일,
   DB 조작) 앱이 로그인 토큰을 엉뚱한 서버로 보낼 수 있다. 그래서 이 기기에서
   한 번 확인한 출처(origin)만 믿는다. 확인 전에는 데스크탑을 끈 것처럼 동작한다. */
export const DESK_TRUST_KEY = "toto-desk-trusted";

/** 주소 → 출처 ("https://host:port"). 올바르지 않으면 null */
export function deskOrigin(input: unknown): string | null {
  const u = normalizeDeskUrl(input);
  if (!u) return null;
  try { return new URL(u).origin; } catch { return null; }
}

/** 이 기기가 확인한 출처와 같은가 */
export function isTrustedDesk(input: unknown, trusted: string | null | undefined): boolean {
  const o = deskOrigin(input);
  return !!o && !!trusted && o === trusted;
}

/** 확인 창에 보여줄 호스트 이름 */
export function deskHost(input: unknown): string {
  const o = deskOrigin(input);
  if (!o) return "";
  try { return new URL(o).host; } catch { return ""; }
}

const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const sizeOf = (b: Blob | ArrayBuffer | Uint8Array): number =>
  b instanceof Blob ? b.size : b.byteLength;

/* ── 저장 용량 추정 ──────────────────────────────────────────────────────
   media.bytes 는 원본 크기만 적혀 있다. 미리보기(1600px, ~0.4 MB)·썸네일
   (400px, ~0.04 MB)은 장당 평균으로 더한다. 정확한 값은 Supabase 대시보드에
   있고, 여기는 "얼마나 남았나" 감을 주는 추정이다. */
export const SUPABASE_FREE_BYTES = 1024 ** 3;             // 무료 플랜 파일 저장 1 GB
export const VARIANT_BYTES_PER_PHOTO = 450 * 1024;        // 미리보기+썸네일 추정
export const TYPICAL_ORIGINAL_BYTES = 3.2 * 1024 * 1024;  // 폰 사진 원본 추정

export interface UsageEstimate {
  photos: number;
  onDesk: number;                 // 원본이 데스크탑에 있는 장수
  supabaseBytes: number;          // Supabase 에 있는 추정 바이트
  deskBytes: number;              // 데스크탑에 있는 원본 바이트 (bytes 칼럼 합)
  pct: number;                    // Supabase 1 GB 대비 % (0~100 넘을 수 있음)
  /** 지금 방식대로 더 올릴 수 있는 대략의 장수 (원본 위치에 따라 다르다) */
  roomPhotos: number;
}

export function estimateUsage(
  photos: Array<{ storagePath?: string | null; bytes?: number | null }>,
  originalsToDesk: boolean,
  limit = SUPABASE_FREE_BYTES,
): UsageEstimate {
  let supabaseBytes = 0, deskBytes = 0, onDesk = 0;
  for (const p of photos) {
    const b = typeof p.bytes === "number" && p.bytes > 0 ? p.bytes : TYPICAL_ORIGINAL_BYTES;
    supabaseBytes += VARIANT_BYTES_PER_PHOTO;
    if (isDeskPath(p.storagePath)) { onDesk++; deskBytes += b; }
    else supabaseBytes += b;
  }
  const perPhoto = originalsToDesk ? VARIANT_BYTES_PER_PHOTO : VARIANT_BYTES_PER_PHOTO + TYPICAL_ORIGINAL_BYTES;
  const room = Math.max(0, Math.floor((limit - supabaseBytes) / perPhoto));
  return {
    photos: photos.length, onDesk, supabaseBytes, deskBytes,
    pct: Math.round((supabaseBytes / limit) * 1000) / 10,
    roomPhotos: room,
  };
}

/** 123456789 → "117.7 MB" */
export function fmtBytes(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "-";
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  if (n < 1024 ** 4) return `${(n / 1024 ** 3).toFixed(2)} GB`;
  return `${(n / 1024 ** 4).toFixed(2)} TB`;
}
