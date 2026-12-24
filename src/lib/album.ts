/* ============================================================================
   앨범 1차 — 화면이 쓰는 규칙 (docs/앨범-설계.md §4)
   ----------------------------------------------------------------------------
   진짜 차단은 DB(RLS · Storage 정책 · 데스크탑 서버)가 한다. 여기는 화면이
   "무엇을 보여주고 무엇을 보내나" 를 한 곳에서 정하는 자리다. 테스트가 붙는다.

   albumReady: DB 에 006 마이그레이션(album_features RPC)이 있을 때만 새 칼럼
   (tags · duration_sec)과 새 공개 범위(parents)·초대 만료를 쓴다. 없으면 앱은
   예전과 똑같이 동작한다 — 운영 DB 는 사람이 SQL 을 붙여넣어야 바뀐다.
   ========================================================================== */

/* ── 역할 ──────────────────────────────────────────────────────────────── */

/** 화면에 올라오는 프로필 모양 (legacyMappers 의 users.fromDb) */
export interface RoleCarrier {
  /** 화면 이름: admin | member | viewer */
  role?: string | null;
  /** DB 원래 이름: admin | parent | family | gallery_only */
  roleDb?: string | null;
  approved?: boolean | null;
  disabled?: boolean | null;
}

/**
 * 부모(엄마·아빠)인가 = DB role 이 admin 또는 parent.
 * 화면은 예전 이름(admin/member/viewer)을 쓰므로 roleDb 를 먼저 보고,
 * 없으면 화면 이름으로 되짚는다(member = parent). 승인 안 됐거나 차단되면 아니다.
 */
export function isParent(profile: RoleCarrier | null | undefined, isAdmin = false): boolean {
  if (isAdmin) return true;
  if (!profile) return false;
  if (profile.approved === false || profile.disabled) return false;
  const db = profile.roleDb;
  if (typeof db === "string" && db) return db === "admin" || db === "parent";
  return profile.role === "admin" || profile.role === "member";
}

/* ── 기능 확인 (album_features) ────────────────────────────────────────── */

/** 오류가 "그런 함수 없음"(아직 006 을 안 붙임)인가 */
export function isMissingFunction(err: unknown): boolean {
  if (!err) return false;
  const e = err as { message?: unknown; code?: unknown; details?: unknown };
  const s = `${String(e.message ?? "")} ${String(e.code ?? "")} ${String(e.details ?? "")}`;
  return /PGRST202|could not find the function|does not exist|42883/i.test(s);
}

/**
 * album_features() 결과 → 준비됐나.
 * 함수가 없거나(PGRST202) 다른 오류(권한·네트워크)여도 "아직" 으로 본다 —
 * 모르는 상태에서 새 칼럼을 보내면 업로드가 깨진다.
 */
export function albumReadyFrom(res: { data?: unknown; error?: unknown } | null | undefined): boolean {
  if (!res || res.error) return false;
  const d = res.data as { version?: unknown } | null | undefined;
  if (d && typeof d === "object" && typeof d.version === "number") return d.version >= 6;
  return res.data != null && res.data !== false;
}

/** DB 기능 단계 — 006 이 없으면 0, 있으면 version (옛 응답은 6).
    7 부터 관람자 사진 올리기·관리자 승인(pending)을 쓴다. */
export function albumVersionFrom(res: { data?: unknown; error?: unknown } | null | undefined): number {
  if (!albumReadyFrom(res)) return 0;
  const d = (res as { data?: unknown }).data as { version?: unknown } | null | undefined;
  return d && typeof d === "object" && typeof d.version === "number" ? d.version : 6;
}
export const PENDING_VERSION = 7;

/* ── 공개 범위 ─────────────────────────────────────────────────────────── */

/** pending = 관람자가 올려 관리자 승인을 기다리는 사진 (006 9장). 앱이 고르는 값은 아니다 */
export type Vis = "parents" | "public" | "private" | "pending" | "gift";

export interface VisOption { value: Vis; label: string }

/** 올리기·수정 창의 공개 범위 칩. 준비 전에는 예전 두 개 그대로 */
export function visOptions(ready: boolean): VisOption[] {
  if (!ready) return [{ value: "public", label: "🌐 전체공개" }, { value: "private", label: "🔒 나만보기" }];
  return [
    { value: "parents", label: "👪 부모만" },
    { value: "public", label: "👨‍👩‍👧 초대한 가족" },
    { value: "private", label: "🔒 나만보기" },
    { value: "gift", label: "🎁 지정한 사람만" },
  ];
}

/** 새로 올릴 때 기본 공개 범위 — 초대한 가족 모두 (v8.6~).
    숨기고 싶으면 올릴 때 👪 부모만 · 🔒 나만보기를 고르거나, 나중에 🙈 가리기. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const defaultVis = (_ready?: boolean): Vis => "public";

/** 준비 전 DB 에 parents 를 보내면 check 제약에 걸린다 → 보낼 값으로 정리 */
export function visForDb(vis: unknown, ready: boolean): Vis {
  const v = String(vis || "public");
  if (v === "private") return "private";
  if (v === "parents") return ready ? "parents" : "public";
  if (v === "gift") return ready ? "gift" : "private";   // 준비 전이면 넓히지 않는다
  return "public";
}

export const VIS_LABEL: Record<Vis, string> = {
  parents: "👪 부모만", public: "👨‍👩‍👧 초대한 가족", private: "🔒 나만보기", pending: "⏳ 승인 대기",
  gift: "🎁 지정한 사람만",
};

/* ── 크기·길이 제한 ────────────────────────────────────────────────────── */

export const MIB = 1024 * 1024;
export const PHOTO_MAX_BYTES = 20 * MIB;
export const VIDEO_MAX_BYTES = 100 * MIB;
export const VIDEO_MAX_SEC = 60;
export const VIDEO_MIMES = ["video/mp4", "video/quicktime"] as const;
/** 업로드 input 의 accept */
export const ALBUM_ACCEPT = "image/*,video/mp4,video/quicktime";

export type MediaKind = "image" | "video";

/** 파일 종류. 동영상은 mp4·mov 만 받는다 — 그 밖의 동영상은 null(받지 않음) */
export function mediaKindOf(file: { type?: string | null; name?: string | null }): MediaKind | null {
  const t = String(file.type || "").toLowerCase();
  const n = String(file.name || "").toLowerCase();
  if (t.startsWith("video/")) return (VIDEO_MIMES as readonly string[]).includes(t) ? "video" : null;
  if (!t && /\.(mp4|mov)$/.test(n)) return "video";
  if (t.startsWith("image/") || !t) return "image";
  return null;
}

/** 올리기 전에 거른다. 문제가 없으면 null, 있으면 가족에게 보여줄 문구 */
export function checkMediaLimits(o: { kind: MediaKind | null; bytes: number; durationSec?: number | null }): string | null {
  if (o.kind === null) return "동영상은 mp4·mov 만 올릴 수 있어요.";
  if (o.kind === "image") {
    if (o.bytes > PHOTO_MAX_BYTES) return `사진이 너무 커요 (${(o.bytes / MIB).toFixed(1)}MB). 20MB 이하만 올릴 수 있어요.`;
    return null;
  }
  if (o.bytes > VIDEO_MAX_BYTES) return `영상이 너무 커요 (${(o.bytes / MIB).toFixed(0)}MB). 100MB 이하만 올릴 수 있어요.`;
  if (o.durationSec != null && Number.isFinite(o.durationSec) && o.durationSec > VIDEO_MAX_SEC + 0.5) {
    return `영상이 너무 길어요 (${fmtDuration(o.durationSec)}). 1분 이하만 올릴 수 있어요.`;
  }
  return null;
}

/** 초 → "m:ss" (영상 칸 길이 표시) */
export function fmtDuration(sec: unknown): string {
  const n = typeof sec === "number" ? sec : Number(sec);
  if (!Number.isFinite(n) || n < 0) return "";
  const s = Math.round(n);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** DB 에 넣을 영상 길이 (check: ≤ 61). 소수 첫째 자리까지 */
export function durationForDb(sec: unknown): number | null {
  const n = typeof sec === "number" ? sec : Number(sec);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(61, Math.round(n * 10) / 10);
}

/* ── 중복 방지 ─────────────────────────────────────────────────────────── */

/** 같은 id 로 두 번 넣었을 때의 오류(23505)인가 — 그러면 이미 올라간 것이다 */
export function isDuplicateKey(err: unknown): boolean {
  if (!err) return false;
  const e = err as { code?: unknown; message?: unknown };
  return String(e.code ?? "") === "23505" || /duplicate key/i.test(String(e.message ?? ""));
}

/** 행 id — 앱이 먼저 정한다 (새로고침 뒤 다시 올려도 한 번만 들어가게) */
export function newMediaId(rand: () => string = defaultUuid): string {
  return rand();
}
function defaultUuid(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string; getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const b = new Uint8Array(16);
  if (c && typeof c.getRandomValues === "function") c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/* ── 태그 ──────────────────────────────────────────────────────────────── */

export const PRESET_TAGS = ["첫 목욕", "배꼽 떨어진 날", "첫 웃음", "첫 외출"] as const;

/** 직접 입력한 태그 정리: 앞뒤 공백, # 떼기, 20자, 빈 것 버림 */
export function normalizeTag(s: unknown): string {
  return String(s ?? "").trim().replace(/^#+/, "").replace(/\s+/g, " ").trim().slice(0, 20);
}

/** 태그 목록 정리 — 중복 제거, 최대 10개 */
export function cleanTags(tags: unknown): string[] {
  const out: string[] = [];
  for (const t of Array.isArray(tags) ? tags : []) {
    const n = normalizeTag(t);
    if (n && !out.includes(n)) out.push(n);
    if (out.length >= 10) break;
  }
  return out;
}

/* ── 사진 탭 ───────────────────────────────────────────────────────────── */

export type KindFilter = "all" | "image" | "video";

export const isVideo = (p: { type?: unknown } | null | undefined): boolean => !!p && p.type === "video";

/** 라이브 포토를 '비디오로 저장'한 것처럼 아주 짧은 영상 — 사진처럼 두고 꾹 누르면 움직인다 */
export const LIVE_MAX_SEC = 3.5;
export function isLive(p: { type?: unknown; durationSec?: unknown } | null | undefined): boolean {
  const n = p ? Number(p.durationSec) : NaN;
  return isVideo(p) && p!.durationSec != null && n > 0 && n <= LIVE_MAX_SEC;
}

export function filterByKind<T extends { type?: unknown }>(list: T[], kind: KindFilter): T[] {
  if (kind === "video") return list.filter((p) => isVideo(p));
  if (kind === "image") return list.filter((p) => !isVideo(p));
  return list;
}

/* ── 성장 기록 ↔ 사진 ──────────────────────────────────────────────────── */

/** records.data.mediaIds 정리 — 문자열만, 중복 없이, 최대 20개 */
export function cleanMediaIds(ids: unknown): string[] {
  const out: string[] = [];
  for (const v of Array.isArray(ids) ? ids : []) {
    if (typeof v === "string" && v && !out.includes(v)) out.push(v);
    if (out.length >= 20) break;
  }
  return out;
}

/** 연결해 둔 순서대로, 조회된(=볼 수 있는) 것만 */
export function pickLinked<T extends { id?: unknown }>(ids: unknown, rows: T[]): T[] {
  const byId = new Map<string, T>();
  for (const r of rows || []) if (r && typeof r.id === "string") byId.set(r.id, r);
  return cleanMediaIds(ids).map((id) => byId.get(id)).filter((r): r is T => !!r);
}

/* ── 초대 ──────────────────────────────────────────────────────────────── */

/** 초대 코드 모양: 영문 대문자·숫자 4~12자 */
export const INVITE_RE = /^[A-Z0-9]{4,12}$/;

/** 주소의 ?invite=CODE → 코드(모양이 맞을 때만). 소문자로 와도 대문자로 받는다 */
export function inviteFromSearch(search: string | null | undefined): string | null {
  try {
    const v = new URLSearchParams(String(search || "")).get("invite");
    const code = String(v || "").trim().toUpperCase();
    return INVITE_RE.test(code) ? code : null;
  } catch {
    return null;
  }
}

/** 초대 링크 — 앱 주소 + ?invite=코드 (사진 링크가 아니다) */
export function inviteLink(origin: string, pathname: string, code: string): string {
  return `${origin}${pathname}?invite=${encodeURIComponent(code)}`;
}

/** search 에서 invite 만 뺀 문자열 ("" 또는 "?a=b") */
export function stripInvite(search: string | null | undefined): string {
  const p = new URLSearchParams(String(search || ""));
  p.delete("invite");
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** 만료 안내 — "12월 17일까지 (7일 남음)" · 지났으면 "만료됨" · 없으면 "만료 없음" */
export function inviteExpiryText(expiresAt: unknown, now: Date = new Date()): string {
  if (expiresAt == null || expiresAt === "") return "만료 없음";
  const d = new Date(String(expiresAt));
  if (isNaN(d.getTime())) return "만료 없음";
  const ms = d.getTime() - now.getTime();
  if (ms <= 0) return "만료됨";
  const days = Math.ceil(ms / 86_400_000);
  return `${d.getMonth() + 1}월 ${d.getDate()}일까지 (${days}일 남음)`;
}

/** invite_info() 결과 정리 — {code, expires_at} 또는 배열 한 행 */
export function parseInviteInfo(data: unknown): { code: string | null; expiresAt: string | null } {
  const r = (Array.isArray(data) ? data[0] : data) as { code?: unknown; expires_at?: unknown; invite_code?: unknown; invite_expires_at?: unknown } | null | undefined;
  if (!r || typeof r !== "object") return { code: null, expiresAt: null };
  const code = r.code ?? r.invite_code;
  const exp = r.expires_at ?? r.invite_expires_at;
  return {
    code: typeof code === "string" && code ? code : null,
    expiresAt: typeof exp === "string" && exp ? exp : null,
  };
}

/* ── DB 수정 카드: SQL 조각 묶기 ───────────────────────────────────────── */

export interface SqlChunk { n: number; title: string; sql: string; label?: string }
export interface SqlGroup { label: string; is006: boolean; chunks: SqlChunk[] }

/** 조각을 label 별로 묶는다. label 이 없는 옛 조각은 "004·005 보안 수정" */
export function groupSqlChunks(chunks: unknown): SqlGroup[] {
  const groups: SqlGroup[] = [];
  for (const c of Array.isArray(chunks) ? (chunks as SqlChunk[]) : []) {
    if (!c || typeof c.sql !== "string") continue;
    const label = typeof c.label === "string" && c.label.trim() ? c.label.trim() : "004·005 보안 수정";
    let g = groups.find((x) => x.label === label);
    if (!g) { g = { label, is006: /006|앨범|album/i.test(label), chunks: [] }; groups.push(g); }
    g.chunks.push(c);
  }
  return groups;
}

/** SQL 내용이 바뀌면 키도 바뀌게 하는 짧은 지문 (FNV-1a) */
const sqlPrint = (t: string): string => {
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
};
/** 복사 표시 키 — 옛 조각은 숫자 그대로(예전 기록과 호환), label 이 있으면 "label#n#지문".
    지문이 있어야 SQL 이 새로 바뀌었을 때(006 에 9장을 더한 것처럼) 예전 ✓ 가 남아
    "이미 했다" 고 착각하지 않는다. */
export const sqlDoneKey = (c: SqlChunk): string | number =>
  typeof c.label === "string" && c.label.trim() ? `${c.label.trim()}#${c.n}#${sqlPrint(c.sql || "")}` : c.n;
