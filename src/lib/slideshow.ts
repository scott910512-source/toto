/* 슬라이드쇼에 넣을 사진 고르기 — 기간 · 함께한 사람 · 사진만/영상 포함 */

export type SlideRange = "all" | "7d" | "30d" | "month" | "custom";
export type SlideKind = "photo" | "all";

export interface SlideOpts {
  range: SlideRange;
  from?: string | null;      // "YYYY-MM-DD" (custom 일 때)
  to?: string | null;        // "YYYY-MM-DD" (custom 일 때, 그날 끝까지 포함)
  people?: string[] | null;  // 비어 있으면 모두. 여러 명이면 그중 한 명이라도 함께한 사진
  kind: SlideKind;
}

export interface SlidePhoto {
  takenAt?: unknown;
  createdAt?: unknown;
  people?: string[] | null;
  type?: string | null;
}

export const SLIDE_RANGES: Array<{ v: SlideRange; l: string }> = [
  { v: "all", l: "전체" }, { v: "7d", l: "최근 7일" }, { v: "30d", l: "최근 30일" },
  { v: "month", l: "이번 달" }, { v: "custom", l: "직접 고르기" },
];

export const DEFAULT_SLIDE_OPTS: SlideOpts = { range: "all", from: null, to: null, people: [], kind: "photo" };

const toMs = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  if (v instanceof Date) return Number.isFinite(v.getTime()) ? v.getTime() : null;
  const o = v as { toDate?: () => Date; seconds?: number };
  if (typeof o.toDate === "function") return o.toDate().getTime();
  if (typeof o.seconds === "number") return o.seconds * 1000;
  const t = new Date(v as string | number).getTime();
  return Number.isFinite(t) ? t : null;
};
const ymdStart = (s: string): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
  return m ? new Date(+m[1]!, +m[2]! - 1, +m[3]!).getTime() : null;
};

/** 기간을 [시작, 끝) 밀리초로. 제한이 없으면 null */
export function rangeBounds(o: SlideOpts, now: Date = new Date()): { from: number | null; to: number | null } {
  const DAY = 86400000;
  switch (o.range) {
    case "7d": return { from: now.getTime() - 7 * DAY, to: null };
    case "30d": return { from: now.getTime() - 30 * DAY, to: null };
    case "month": return { from: new Date(now.getFullYear(), now.getMonth(), 1).getTime(), to: null };
    case "custom": {
      const f = o.from ? ymdStart(o.from) : null;
      const t = o.to ? ymdStart(o.to) : null;
      return { from: f, to: t == null ? null : t + DAY };
    }
    default: return { from: null, to: null };
  }
}

export const isVideoItem = (p: SlidePhoto): boolean => p.type === "video";

/** 조건에 맞는 사진만 (순서는 그대로) */
export function filterSlides<T extends SlidePhoto>(list: T[], o: SlideOpts, now: Date = new Date()): T[] {
  const { from, to } = rangeBounds(o, now);
  const want = (o.people || []).filter(Boolean);
  return (list || []).filter((p) => {
    if (o.kind === "photo" && isVideoItem(p)) return false;
    if (from != null || to != null) {
      const t = toMs(p.takenAt) ?? toMs(p.createdAt);
      if (t == null) return false;
      if (from != null && t < from) return false;
      if (to != null && t >= to) return false;
    }
    if (want.length) {
      const has = p.people || [];
      if (!want.some((w) => has.includes(w))) return false;
    }
    return true;
  });
}

/** 사진에 나온 사람 목록 — 많이 나온 순, 같으면 이름순 */
export function peopleIn(list: SlidePhoto[]): string[] {
  const n = new Map<string, number>();
  for (const p of list || []) for (const who of p.people || []) if (who) n.set(who, (n.get(who) || 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko")).map(([k]) => k);
}

/** 저장된 설정 읽기 (깨졌거나 모르는 값은 기본값) */
export function readSlideOpts(raw: unknown): SlideOpts {
  const o = (raw && typeof raw === "object" ? raw : {}) as Partial<SlideOpts>;
  const range = SLIDE_RANGES.some((r) => r.v === o.range) ? (o.range as SlideRange) : "all";
  const kind: SlideKind = o.kind === "all" ? "all" : "photo";
  const people = Array.isArray(o.people) ? o.people.filter((x): x is string => typeof x === "string" && !!x) : [];
  const ymd = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  return { range, kind, people, from: ymd(o.from), to: ymd(o.to) };
}
