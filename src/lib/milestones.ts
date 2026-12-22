/* 🎂 기념일 — 한 달 · 50일 · 100일 · 6개월 · 200일 · 300일 · 첫 돌 · 두 돌
   날 수는 우리나라 백일 셈법: 태어난 날이 1일째 → 100일 = 생일 + 99일.
   달·해는 같은 날짜 (1월 31일생의 한 달은 2월 마지막 날). */

export interface Milestone {
  key: string;
  label: string;
  emoji: string;
  /** YYYY-MM-DD */
  date: string;
}

const DEFS: Array<{ key: string; label: string; emoji: string; days?: number; months?: number }> = [
  { key: "m1", label: "한 달", emoji: "🌙", months: 1 },
  { key: "d50", label: "50일", emoji: "🌼", days: 50 },
  { key: "d100", label: "100일", emoji: "💯", days: 100 },
  { key: "m6", label: "6개월", emoji: "🌈", months: 6 },
  { key: "d200", label: "200일", emoji: "🌟", days: 200 },
  { key: "d300", label: "300일", emoji: "🍀", days: 300 },
  { key: "y1", label: "첫 돌", emoji: "🎂", months: 12 },
  { key: "y2", label: "두 돌", emoji: "🎉", months: 24 },
];

const parse = (s: string | null | undefined): [number, number, number] | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "").trim());
  return m ? [+m[1]!, +m[2]!, +m[3]!] : null;
};
const fmt = (t: number) => new Date(t).toISOString().slice(0, 10);
const utc = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d);
const DAY = 86400000;

export function milestoneDates(birth: string | null | undefined): Milestone[] {
  const b = parse(birth);
  if (!b) return [];
  const [y, m, d] = b;
  return DEFS.map((def) => {
    let t: number;
    if (def.days) t = utc(y, m, d) + (def.days - 1) * DAY;
    else {
      const total = m - 1 + (def.months || 0);
      const ty = y + Math.floor(total / 12), tm = (total % 12) + 1;
      const last = new Date(Date.UTC(ty, tm, 0)).getUTCDate();
      t = utc(ty, tm, Math.min(d, last));
    }
    return { key: def.key, label: def.label, emoji: def.emoji, date: fmt(t) };
  }).sort((a, b2) => a.date.localeCompare(b2.date));
}

/** 오늘 축하할 기념일(그날부터 celebrateDays 일 동안)과 다음 기념일까지 남은 날 */
export function milestoneNow(birth: string | null | undefined, today: string, celebrateDays = 3): {
  current: Milestone | null; next: Milestone | null; dLeft: number | null;
} {
  const list = milestoneDates(birth);
  const t = parse(today);
  if (!list.length || !t) return { current: null, next: null, dLeft: null };
  const tt = utc(t[0], t[1], t[2]);
  let current: Milestone | null = null;
  for (const m of list) {
    const p = parse(m.date)!;
    const mt = utc(p[0], p[1], p[2]);
    if (tt >= mt && tt < mt + celebrateDays * DAY) current = m;
  }
  const next = list.find((m) => m.date > today) || null;
  const dLeft = next ? Math.round((Date.parse(next.date) - tt) / DAY) : null;
  return { current, next, dLeft };
}

/** 그 기념일 동안 몇째 날인지 — 태어난 날이 1일 */
export function dayCount(birth: string | null | undefined, day: string): number | null {
  const b = parse(birth), t = parse(day);
  if (!b || !t) return null;
  return Math.round((utc(t[0], t[1], t[2]) - utc(b[0], b[1], b[2])) / DAY) + 1;
}
