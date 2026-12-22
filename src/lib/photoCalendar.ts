/* ============================================================================
   날짜별 사진 — "생후 N일" 과 달력
   ----------------------------------------------------------------------------
   쑥쑥찰칵 같은 육아 사진 앱의 핵심은 "오늘 생후 며칠인지" 가 사진마다 붙어
   있다는 것. 사진이 몇 백 장 쌓여도 날짜(달력)로 찾고, 한 장에는 그날의
   나이가 찍힌다. 화면이 아니라 계산만 여기에 둔다 — 테스트가 붙는 자리.
   ========================================================================== */
import type { BabyInfo } from "@/types/models";
import { toDate, daysBetween, isValidYmd, ymd, pad2 } from "./dates";
import { milestoneDates } from "./milestones";

/** 그 날이 생후 며칠째인지 — 태어난 날이 1일 (기념일·잠금화면 위젯과 같은 셈). 출생일이 없거나 그 전이면 null */
export function daysOld(baby: BabyInfo, when: unknown): number | null {
  const d = toDate(when);
  if (!d || !baby.birthDate || !isValidYmd(baby.birthDate)) return null;
  const n = daysBetween(new Date(`${baby.birthDate}T00:00:00`), d);
  return n >= 0 ? n + 1 : null;
}

/**
 * 사진 옆에 붙는 나이 글자.
 * 태어난 날 → "태어난 날", 100일/200일/첫 돌/두 돌은 그 이름으로(기념일 카드와 같은 날),
 * 그 외는 "생후 N일". 출생 전이고 예정일이 있으면 "D-N" (임신 중 사진).
 */
export function ageTag(baby: BabyInfo, when: unknown): string {
  const n = daysOld(baby, when);
  if (n != null) {
    if (n === 1) return "태어난 날";
    if (n === 100) return "100일";
    if (n === 200) return "200일";
    if (n > 360) {                       // 돌은 날 수가 아니라 같은 날짜 (윤년)
      const key = ymd(when);
      const y = milestoneDates(baby.birthDate).find((m) => (m.key === "y1" || m.key === "y2") && m.date === key);
      if (y) return y.label;
    }
    return `생후 ${n}일`;
  }
  const d = toDate(when);
  if (d && baby.dueDate && isValidYmd(baby.dueDate)) {
    const left = daysBetween(d, new Date(`${baby.dueDate}T00:00:00`));
    if (left > 0) return `D-${left}`;
    if (left === 0) return "D-DAY";
  }
  return "";
}

/** 사진에 찍는 도장 글자 — "2026.12.09 · 생후 2일 · 또또" */
export function stampText(baby: BabyInfo, when: unknown): string {
  const d = toDate(when);
  if (!d) return "";
  const date = `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`;
  return [date, ageTag(baby, d), (baby.name || "").trim()].filter(Boolean).join(" · ");
}

/** 사진의 날짜 — 촬영 시각이 있으면 그것, 없으면 올린 시각 */
export const photoDay = (p: { takenAt?: unknown; createdAt?: unknown }): string =>
  ymd(p.takenAt || p.createdAt);

/** 날짜(yyyy-mm-dd) → 그날 사진들. 날짜가 없는 사진은 뺀다 */
export function groupByDay<T extends { takenAt?: unknown; createdAt?: unknown }>(photos: T[]): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const p of photos) {
    const k = photoDay(p);
    if (!k) continue;
    const arr = m.get(k);
    if (arr) arr.push(p); else m.set(k, [p]);
  }
  return m;
}

/**
 * 달력 한 달. 일요일부터 시작하는 주 단위, 빈 칸은 null.
 * month 는 1~12.
 */
export function monthGrid(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month - 1, 1);
  const last = new Date(year, month, 0).getDate();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < first.getDay(); i++) cells.push(null);
  for (let d = 1; d <= last; d++) cells.push(new Date(year, month - 1, d));
  while (cells.length % 7) cells.push(null);
  const weeks: (Date | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** 달 이동 (month 1~12). 12월 다음은 다음 해 1월 */
export function shiftMonth(year: number, month: number, by: number): { year: number; month: number } {
  const d = new Date(year, month - 1 + by, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

export const WEEKDAYS_KO = ["일", "월", "화", "수", "목", "금", "토"] as const;

/** 날짜 머리글 — "12월 9일 (수) · 생후 2일". 나이를 모르면 날짜만. 올해가 아니면 연도도 */
export function dayTitle(baby: BabyInfo, key: string, now: Date = new Date()): string {
  if (!isValidYmd(key)) return "날짜 없음";
  const d = new Date(`${key}T12:00:00`);
  const base = `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS_KO[d.getDay()]})`;
  const withYear = d.getFullYear() !== now.getFullYear() ? `${d.getFullYear()}년 ${base}` : base;
  const age = ageTag(baby, d);
  return age ? `${withYear} · ${age}` : withYear;
}

/**
 * 이미 정렬된 목록을 촬영일별 묶음으로 (순서 유지). 각 항목에 원래 위치 i 를
 * 붙여 둔다 — 상세 화면이 전체 목록의 몇 번째인지 알아야 좌우로 넘긴다.
 */
export function daySections<T extends { takenAt?: unknown; createdAt?: unknown }>(list: T[]): Array<{ key: string; items: Array<{ p: T; i: number }> }> {
  const out: Array<{ key: string; items: Array<{ p: T; i: number }> }> = [];
  list.forEach((p, i) => {
    const key = photoDay(p) || "";
    const last = out[out.length - 1];
    if (last && last.key === key) last.items.push({ p, i });
    else out.push({ key, items: [{ p, i }] });
  });
  return out;
}
