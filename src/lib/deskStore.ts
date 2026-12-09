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
}

export interface DeskClient {
  url: string;
  health: (force?: boolean) => Promise<DeskHealth>;
  put: (key: string, body: Blob | ArrayBuffer | Uint8Array, contentType?: string) => Promise<{ bytes: number }>;
  get: (key: string) => Promise<Response>;
  size: (key: string) => Promise<number | null>;
  del: (key: string) => Promise<void>;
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
  const fail = (res: Response): Error => {
    if (res.status === 401) return new Error("데스크탑 저장소가 로그인을 받아주지 않았어요. 다시 로그인해 보세요.");
    if (res.status === 403) return new Error("이 사진을 데스크탑에서 다룰 권한이 없어요.");
    if (res.status === 404) return new Error("데스크탑에 그 사진이 없어요.");
    if (res.status === 413) return new Error("사진이 너무 커서 데스크탑이 받지 않았어요.");
    if (res.status === 507) return new Error("데스크탑 디스크가 가득 찼어요.");
    return new Error(`데스크탑 저장소 오류 (HTTP ${res.status})`);
  };

  async function health(force = false): Promise<DeskHealth> {
    const t = now();
    if (!force && cached && t - cached.at < ttl) return cached.h;
    let h: DeskHealth;
    try {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 6000) : null;
      const res = await doFetch(`${url}/health`, { method: "GET", signal: ctrl?.signal, cache: "no-store" });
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
    const res = await doFetch(objUrl(key), {
      method: "PUT", headers: { ...(await authed()), "Content-Type": contentType }, body: body as BodyInit,
    });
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

  return { url, health, put, get, size, del };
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
