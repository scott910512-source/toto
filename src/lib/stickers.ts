/* 🎀 사진 스티커 — 사진 위에 붙이는 작은 그림 (v9.27)

   · 그림 파일: 누구나 봐도 되는 것(말·소품·글자)은 vendor/stickers/<key>.webp 로 앱에 들어 있다.
     아기 얼굴·이름이 들어간 것은 저장소(공개)에 넣지 않고 DB 의 sticker_pack 표에 둔다
     (가족만 읽는다). 그런 스티커의 key 는 "fam:<이름>" 이다.
   · 위치: x·y 는 사진 너비·높이에 대한 비율(0~1, 스티커 가운데),
     size 는 사진 짧은 변에 대한 스티커 너비 비율. 화면 크기가 달라도 같은 자리에 보인다.
   · 한 사람이 사진 한 장에 3개까지. 막는 것은 DB(006 media_sticker_guard)이고 여기는 안내용. */

export const STICKER_LIMIT = 3;
export const STICKER_TOTAL_MAX = 30;
export const SIZE_MIN = 0.08;
export const SIZE_MAX = 0.6;
export const SIZE_DEFAULT = 0.22;
export const FAM_PREFIX = "fam:";
export const STICKER_DIR = "vendor/stickers/";
/** 가족 스티커 한 장의 최대 크기 (base64 글자 수) — DB 검사와 같은 값 */
export const PACK_DATA_MAX = 160000;
export const PACK_MAX = 60;

export interface StickerDef { key: string; label: string; cat: string }
export interface StickerRow {
  id: string; media_id: string; user_id: string | null; author_name?: string | null;
  sticker: string; x: number; y: number; size: number; rot: number; created_at?: string | null;
}
export interface Box { left: number; top: number; width: number; height: number }

export const STICKER_CATS: ReadonlyArray<{ id: string; label: string }> = [
  { id: "fam", label: "또또" },
  { id: "horse", label: "말" },
  { id: "deco", label: "꾸미기" },
  { id: "baby", label: "아기" },
  { id: "text", label: "글자" },
];

const def = (cat: string, list: Array<[string, string]>): StickerDef[] => list.map(([key, label]) => ({ key, label, cat }));

/** 앱에 들어 있는 스티커 (vendor/stickers/<key>.webp) */
export const STICKERS: ReadonlyArray<StickerDef> = [
  ...def("horse", [
    ["horse_smile", "웃는 말"], ["horse_sleep", "자는 말"], ["horse_cry", "우는 말"], ["horse_bottle", "젖병 무는 말"],
    ["horse_bath", "목욕하는 말"], ["horse_heart", "하트 안은 말"], ["horse_yawn", "하품하는 말"], ["horse_run", "달리는 말"],
    ["horse_diaper", "기저귀 찬 말"], ["horse_surprise", "놀란 말"], ["horse_good", "엄지척 말"], ["horse_hello", "인사하는 말"],
    ["rocking_horse", "흔들목마"], ["xmas", "산타 모자 말"], ["newyear", "한복 입은 말"],
  ]),
  ...def("deco", [
    ["heart", "하트"], ["star", "별"], ["sparkle", "반짝이"], ["crown", "왕관"], ["ribbon", "리본"],
    ["horseshoe", "편자"], ["carrot", "당근"], ["hoofprint", "말발굽"], ["moon_zzz", "달과 쿨쿨"], ["rainbow", "무지개"],
    ["tear", "눈물방울"], ["note", "음표"], ["snowman", "눈사람"], ["cherry_blossom", "벚꽃"],
  ]),
  ...def("baby", [
    ["first_bath", "첫 목욕"], ["first_smile", "첫 미소"], ["first_outing", "첫 외출"], ["first_roll", "첫 뒤집기"],
    ["first_food", "첫 이유식"], ["first_step", "첫 걸음"], ["hospital", "병원"], ["weight", "몸무게"],
    ["cake", "케이크"], ["bottle", "젖병"], ["pacifier", "쪽쪽이"], ["rattle", "딸랑이"],
  ]),
  ...def("text", [
    ["text_toto", "또또"], ["text_horse_baby", "말띠 아기"], ["text_first", "첫!"], ["text_dol", "첫돌"],
    ["text_2026", "2026"], ["text_50days", "50일"], ["text_100days", "100일"],
    ["badge_dday_blank", "빈 배지"], ["bubble_blank", "빈 말풍선"],
  ]),
];

const KEY_RE = /^[a-z0-9_]{1,40}$/;
const BUNDLED = new Set(STICKERS.map((s) => s.key));

export const isFamKey = (key: unknown): boolean => typeof key === "string" && key.startsWith(FAM_PREFIX) && KEY_RE.test(key.slice(FAM_PREFIX.length));
export const famKey = (name: string): string => FAM_PREFIX + name;
export const famName = (key: string): string => (isFamKey(key) ? key.slice(FAM_PREFIX.length) : "");
export const isBundledKey = (key: unknown): boolean => typeof key === "string" && BUNDLED.has(key);
/** 저장해도 되는 key 인가 (DB 의 check 와 같은 모양) */
export const isStickerKey = (key: unknown): boolean => isBundledKey(key) || isFamKey(key);

/** 앱에 들어 있는 스티커의 주소. 가족 스티커(fam:)는 주소가 없다 — DB 에서 받은 자료로 그린다 */
export const stickerSrc = (key: string, version = ""): string | null =>
  isBundledKey(key) ? `${STICKER_DIR}${key}.webp${version ? `?v=${encodeURIComponent(version)}` : ""}` : null;

export const stickerLabel = (key: string, pack?: ReadonlyArray<{ key: string; label?: string | null }>): string => {
  const hit = STICKERS.find((s) => s.key === key);
  if (hit) return hit.label;
  const name = famName(key);
  const p = pack && pack.find((q) => q.key === name);
  return (p && p.label) || "스티커";
};

const num = (v: unknown, fallback: number): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : fallback;
};
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const clamp01 = (v: unknown): number => clamp(num(v, 0.5), 0, 1);
export const clampSize = (v: unknown): number => clamp(num(v, SIZE_DEFAULT), SIZE_MIN, SIZE_MAX);

/** object-contain 으로 놓인 사진이 실제로 차지하는 네모. aspect = 너비/높이 */
export const containBox = (cw: number, ch: number, aspect: number): Box | null => {
  if (!(cw > 0) || !(ch > 0) || !(aspect > 0) || !Number.isFinite(aspect)) return null;
  const wide = cw / ch > aspect;
  const width = wide ? ch * aspect : cw;
  const height = wide ? ch : cw / aspect;
  return { left: (cw - width) / 2, top: (ch - height) / 2, width, height };
};

/** 스티커 너비(px) */
export const stickerPx = (size: unknown, box: Box): number => clampSize(size) * Math.min(box.width, box.height);

/** 사진 칸 안의 좌표(px, 칸의 왼쪽 위 기준) → 사진에 대한 비율. 사진 밖으로는 못 나간다 */
export const pointToFrac = (px: number, py: number, box: Box): { x: number; y: number } => ({
  x: clamp01(box.width > 0 ? (px - box.left) / box.width : 0.5),
  y: clamp01(box.height > 0 ? (py - box.top) / box.height : 0.5),
});

/** DB 행을 화면이 쓰는 모양으로. 모르는 스티커·깨진 행은 버린다 */
export const normalizeStickers = (rows: unknown): StickerRow[] => {
  if (!Array.isArray(rows)) return [];
  const out: StickerRow[] = [];
  for (const r of rows as Array<Record<string, unknown>>) {
    if (!r || typeof r !== "object" || !r.id || !isStickerKey(r.sticker)) continue;
    out.push({
      id: String(r.id), media_id: String(r.media_id || ""), user_id: r.user_id ? String(r.user_id) : null,
      author_name: typeof r.author_name === "string" ? r.author_name : null,
      sticker: r.sticker as string, x: clamp01(r.x), y: clamp01(r.y), size: clampSize(r.size),
      rot: clamp(num(r.rot, 0), -180, 180), created_at: typeof r.created_at === "string" ? r.created_at : null,
    });
  }
  return out.sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")));
};

export const mineCount = (list: ReadonlyArray<{ user_id: string | null }>, uid: string | null | undefined): number =>
  (uid ? list.filter((s) => s.user_id === uid).length : 0);

/** 더 붙일 수 있나: ok · limit(내 3개를 다 씀) · full(사진 한 장 전체가 가득) */
export const canAddSticker = (list: ReadonlyArray<{ user_id: string | null }>, uid: string | null | undefined): "ok" | "limit" | "full" => {
  if (mineCount(list, uid) >= STICKER_LIMIT) return "limit";
  if (list.length >= STICKER_TOTAL_MAX) return "full";
  return "ok";
};

const errText = (e: unknown): string => {
  const o = (e && typeof e === "object" ? e : {}) as { code?: unknown; message?: unknown; details?: unknown };
  return `${o.code || ""} ${o.message || ""} ${o.details || ""}` + (typeof e === "string" ? e : "");
};
export const isStickerLimitError = (e: unknown): boolean => /sticker_limit/.test(errText(e));
export const isStickerFullError = (e: unknown): boolean => /sticker_full/.test(errText(e));
/** 표가 아직 없다 (006 을 다시 실행하지 않았다) — 기능을 조용히 숨긴다 */
export const isNoStickerTable = (e: unknown): boolean => /PGRST205|42P01|could not find the table|does not exist/i.test(errText(e));

/** 새 스티커를 놓을 자리 — 가운데에서 조금씩 비켜 놓아 겹쳐 보이지 않게 */
export const nextSpot = (n: number): { x: number; y: number } => {
  const spots: ReadonlyArray<readonly [number, number]> = [[0.5, 0.5], [0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7], [0.5, 0.25], [0.5, 0.75]];
  const i = Number.isFinite(n) ? ((Math.trunc(n) % spots.length) + spots.length) % spots.length : 0;
  const [x, y] = spots[i] ?? [0.5, 0.5];
  return { x, y };
};

/** 올린 파일 이름 → 가족 스티커 이름 (영문 소문자·숫자·밑줄, 40자) */
export const packKeyFromName = (fileName: string): string => {
  const base = String(fileName || "").replace(/\.[^.]*$/, "").toLowerCase();
  const key = base.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
  return key || "sticker";
};

/** 가족 스티커 자료(base64) → <img> 주소 */
export const packDataUrl = (mime: unknown, data: unknown): string | null =>
  (mime === "image/webp" || mime === "image/png") && typeof data === "string" && /^[A-Za-z0-9+/=]+$/.test(data) && data.length <= PACK_DATA_MAX
    ? `data:${mime};base64,${data}` : null;

/** 💳 4개째를 붙이려 할 때의 장난 안내 */
export const PAYWALL = {
  title: "💳 결제가 필요합니다",
  message: `스티커는 사진 한 장에 ${STICKER_LIMIT}개까지 무료예요.\n${STICKER_LIMIT + 1}개째부터는 프리미엄 요금제(월 당근 100개 🥕)에 가입해야 해요.`,
  ok: "🥕 당근으로 결제",
  fail: "결제 실패 🐴 또또가 당근을 벌써 다 먹었어요. 하나 떼고 다시 붙여 주세요!",
} as const;
