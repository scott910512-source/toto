/* 👀 가족 접속 현황 — 오늘·이번 주 누가 들어왔나, 마지막 접속은 언제인가.
   접속 날짜(login_days, 한국 날짜)와 마지막 접속 시각(last_login)은 DB 함수
   touch_login 이 남긴다 (앱을 열 때 하루 한 칸). */

export interface AccessUser {
  uid: string;
  name?: string;
  role?: string;
  loginDays?: unknown;
  lastLogin?: unknown;
}

export interface AccessRow {
  uid: string;
  name: string;
  role?: string;
  lastLogin: Date | null;
  ago: string;
  today: boolean;
  /** 최근 7일 접속 여부 (6일 전 → 오늘) */
  week: boolean[];
  weekDays: number;
  totalDays: number;
}

const KST = 9 * 3600 * 1000;
const DAY = 86400000;

/** 한국 날짜 YYYY-MM-DD */
export function kstDay(d: Date): string {
  return new Date(d.getTime() + KST).toISOString().slice(0, 10);
}

function toDate(v: unknown): Date | null {
  if (v == null || v === "") return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isFinite(d.getTime()) ? d : null;
}

/** "방금" · "5분 전" · "3시간 전" · "어제" · "4일 전" · "12월 1일" · "-" */
export function timeAgo(v: unknown, now: Date): string {
  const d = toDate(v);
  if (!d) return "-";
  const ms = now.getTime() - d.getTime();
  if (ms < 60_000) return "방금";
  if (ms < 3600_000) return `${Math.floor(ms / 60_000)}분 전`;
  const dayDiff = Math.round((Date.parse(kstDay(now)) - Date.parse(kstDay(d))) / DAY);
  if (dayDiff <= 0) return `${Math.floor(ms / 3600_000)}시간 전`;
  if (dayDiff === 1) return "어제";
  if (dayDiff < 7) return `${dayDiff}일 전`;
  const k = new Date(d.getTime() + KST);
  return `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일`;
}

/** 접속 현황 통계에서 빼는 점검용 계정 (Test · 백업담당자 · 확인용).
    계정과 권한은 그대로 두고 이 목록에서만 안 보인다. 이름은 바뀔 수 있어 id 로 고른다. */
export const ACCESS_HIDDEN: ReadonlySet<string> = new Set([
  "dd3e6bdd-1e09-4100-8030-201ef475b753",
  "d7bab053-849c-48ad-8393-a9312ca44260",
  "104c880d-29bd-4467-8f92-6969c2c0b865",
]);

export function accessSummary(users: readonly AccessUser[], now: Date): { rows: AccessRow[]; todayCount: number; weekCount: number } {
  const today = kstDay(now);
  const days7 = Array.from({ length: 7 }, (_, i) => kstDay(new Date(now.getTime() - (6 - i) * DAY)));
  const rows = (users || []).filter((u) => !ACCESS_HIDDEN.has(u.uid)).map((u) => {
    const set = new Set(Array.isArray(u.loginDays) ? u.loginDays.map(String) : []);
    const week = days7.map((d) => set.has(d));
    const lastLogin = toDate(u.lastLogin);
    return {
      uid: u.uid,
      name: u.name || "이름없음",
      role: u.role,
      lastLogin,
      ago: timeAgo(lastLogin, now),
      today: set.has(today),
      week,
      weekDays: week.filter(Boolean).length,
      totalDays: set.size,
    };
  });
  // 최근에 들어온 사람이 위로, 기록이 없는 사람은 아래로
  rows.sort((a, b) => (b.lastLogin ? b.lastLogin.getTime() : -1) - (a.lastLogin ? a.lastLogin.getTime() : -1));
  return { rows, todayCount: rows.filter((r) => r.today).length, weekCount: rows.filter((r) => r.weekDays > 0).length };
}
