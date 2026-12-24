/* ============================================================================
   하루 일과 — 24시간 생활 시계
   ----------------------------------------------------------------------------
   기록 탭의 통계는 "얼마나" 를 보여준다. 여기는 "언제" 다 — 하루 24시간을
   원에 펴 놓고 수유·수면·기저귀·유축을 실제 시각 자리에 놓는다.

   화면이 아니라 계산만 둔다 (테스트가 붙는 자리).

   지키는 것
   · 시각을 지어내지 않는다. 시각이 없는 기록은 그리지 않고 건수만 센다.
   · 빈 자리는 "기록 없음" 이다. 깨어 있었다는 뜻이 아니다 —
     24시간에서 수면을 빼서 깨어 있는 시간을 만들지 않는다.
   · 합계는 원본 시각으로 계산한다. 그림 길이나 마커 수로 다시 세지 않는다.
   · 유축은 엄마 것이다. 먹인 양에 넣지 않는다. 직수는 양을 재지 않으므로
     0mL 로 적지 않고 횟수·시간만 따로 센다.
   ========================================================================== */
import { toDate, isValidYmd, pad2, ymd } from "./dates";

export type Lane = "feeding" | "sleep" | "diaper" | "pump";
export const LANES: readonly Lane[] = ["feeding", "sleep", "diaper", "pump"];
export const DAY_MIN = 1440;
const MIN_MS = 60000;
const DAY_MS = DAY_MIN * MIN_MS;

/** 화면이 넘겨주는 기록. 종류마다 쓰는 칸이 다르다 */
export interface ClockRecord {
  id?: unknown; type?: unknown; at?: unknown;
  start?: unknown; end?: unknown; durationMin?: unknown;
  amount?: unknown; kind?: unknown; side?: unknown;
  diaperType?: unknown; naptype?: unknown; deleted_at?: unknown;
}

/** 시계 위의 한 조각 — 점(수유·기저귀·유축) 또는 구간(수면) */
export interface ClockItem<R extends ClockRecord = ClockRecord> {
  key: string;
  lane: Lane;
  /** 이 날짜 안에서의 분 (0~1440). 구간은 날짜 경계에서 잘린 값 */
  startMinute: number;
  endMinute: number | null;
  point: boolean;
  /** 끝난 시각이 없고 지금도 이어지는 수면 */
  ongoing: boolean;
  /** 전날에서 넘어왔다 / 다음 날로 넘어간다 */
  fromPrevDay: boolean;
  toNextDay: boolean;
  /** 자르지 않은 원래 시각 */
  startAt: Date;
  endAt: Date | null;
  /** 수면 전체 길이(분) · 그중 이 날짜에 걸친 분 */
  totalMin: number | null;
  inDayMin: number | null;
  /** 수유: 직전 수유 시작부터 이번 시작까지(분). 날짜가 바뀌어도 직전 것을 본다 */
  gapMin: number | null;
  record: R;
}

export interface DaySummary {
  /** 먹인 양 = 분유 + 유축한 모유 + 혼합의 잰 양. 직수·유축은 빠진다 */
  fedMl: number;
  bottleCount: number;
  /** 젖병인데 양을 안 적은 건수 (합계에 안 들어간 것) */
  unmeasured: number;
  breastCount: number;
  breastMin: number;
  /** 수유 기록 간격의 가운데값(분)과 표본 수 */
  gapMedianMin: number | null;
  gapCount: number;
  /** 이 날짜에 걸친 수면(겹치면 한 번만) */
  sleepMin: number;
  sleepCount: number;
  sleepOverlap: boolean;
  sleepOngoing: boolean;
  pee: number;
  poo: number;
  diaperChanges: number;
  pumpCount: number;
  pumpMl: number;
}

export interface DayClock<R extends ClockRecord = ClockRecord> {
  day: string;
  status: "past" | "today" | "future";
  /** 오늘일 때만 — 지금이 몇 분째인지. 과거 날짜에는 시각선을 긋지 않는다 */
  nowMinute: number | null;
  items: ClockItem<R>[];
  summary: DaySummary;
  /** 발생 시각이 없어 어느 자리에도 못 놓은 기록 */
  untimed: number;
  /** 끝난 시각도 길이도 없는데 하루가 넘은 수면 — 지금까지로 늘여 그리지 않는다 */
  openEnded: number;
}

/* ── 각도 ─────────────────────────────────────────────────────────────────
   0시가 맨 위, 시계 방향. 6시 오른쪽, 12시 아래, 18시 왼쪽. 1분 = 0.25도 */
export const angleOfMinute = (minute: number): number => (2 * Math.PI * minute) / DAY_MIN;

export function clockPoint(cx: number, cy: number, radius: number, minute: number): { x: number; y: number } {
  const a = angleOfMinute(minute);
  return { x: cx + radius * Math.sin(a), y: cy - radius * Math.cos(a) };
}

const f2 = (n: number): string => (Math.round(n * 100) / 100).toString();

/** 원호 경로(SVG path d). 24시간을 다 덮으면 시작점=끝점이라 사라지므로 반원 둘로 그린다 */
export function arcPath(cx: number, cy: number, radius: number, startMinute: number, endMinute: number): string {
  const s = Math.max(0, Math.min(DAY_MIN, startMinute));
  const e = Math.max(0, Math.min(DAY_MIN, endMinute));
  if (!(e > s)) return "";
  if (e - s >= DAY_MIN) {
    const top = clockPoint(cx, cy, radius, 0), bottom = clockPoint(cx, cy, radius, DAY_MIN / 2);
    return `M ${f2(top.x)} ${f2(top.y)} A ${f2(radius)} ${f2(radius)} 0 1 1 ${f2(bottom.x)} ${f2(bottom.y)} A ${f2(radius)} ${f2(radius)} 0 1 1 ${f2(top.x)} ${f2(top.y)}`;
  }
  const p0 = clockPoint(cx, cy, radius, s), p1 = clockPoint(cx, cy, radius, e);
  const large = e - s > DAY_MIN / 2 ? 1 : 0;
  return `M ${f2(p0.x)} ${f2(p0.y)} A ${f2(radius)} ${f2(radius)} 0 ${large} 1 ${f2(p1.x)} ${f2(p1.y)}`;
}

/** 부채꼴 경로 — 오늘의 아직 오지 않은 시간을 옅게 덮는 데 쓴다 */
export function sectorPath(cx: number, cy: number, radius: number, startMinute: number, endMinute: number): string {
  const arc = arcPath(cx, cy, radius, startMinute, endMinute);
  if (!arc) return "";
  if (endMinute - startMinute >= DAY_MIN) return arc + " Z";
  return `M ${f2(cx)} ${f2(cy)} L ${arc.slice(2)} Z`;
}

/** 화면 좌표 → 몇 분 자리인지와 중심에서의 거리 (누른 곳 찾기) */
export function minuteAt(cx: number, cy: number, x: number, y: number): { minute: number; radius: number } {
  const dx = x - cx, dy = y - cy;
  let a = Math.atan2(dx, -dy);
  if (a < 0) a += 2 * Math.PI;
  return { minute: (a / (2 * Math.PI)) * DAY_MIN, radius: Math.hypot(dx, dy) };
}

/** 0시와 24시는 같은 자리다 — 원 위에서의 거리(분) */
export const circularGap = (a: number, b: number): number => {
  const d = Math.abs(a - b) % DAY_MIN;
  return Math.min(d, DAY_MIN - d);
};

/** 누른 자리에서 가장 가까운 조각. 구간은 안쪽을 누르면 0. tolerance 분을 넘으면 없음 */
export function nearestItem<R extends ClockRecord>(items: ClockItem<R>[], lane: Lane, minute: number, tolerance = 30): ClockItem<R> | null {
  let best: ClockItem<R> | null = null, bestGap = Infinity;
  for (const it of items) {
    if (it.lane !== lane) continue;
    const gap = it.point || it.endMinute == null
      ? circularGap(it.startMinute, minute)
      : (minute >= it.startMinute && minute <= it.endMinute ? 0 : Math.min(circularGap(it.startMinute, minute), circularGap(it.endMinute, minute)));
    if (gap < bestGap) { best = it; bestGap = gap; }
  }
  return bestGap <= tolerance ? best : null;
}

/* ── 날짜 ───────────────────────────────────────────────────────────────── */
/** 그 날짜의 [00:00, 다음 날 00:00). 날짜가 이상하면 null */
export function dayRange(day: string): { start: Date; end: Date } | null {
  if (!isValidYmd(day)) return null;
  const start = new Date(`${day}T00:00:00`);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
  return { start, end };
}

export function shiftDay(day: string, n: number): string {
  const r = dayRange(day);
  if (!r) return day;
  return ymd(new Date(r.start.getFullYear(), r.start.getMonth(), r.start.getDate() + n));
}

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
/** "12월 25일 (금)" */
export function dayLabel(day: string): string {
  const r = dayRange(day);
  return r ? `${r.start.getMonth() + 1}월 ${r.start.getDate()}일 (${WEEK[r.start.getDay()]})` : "";
}

/** 분(0~1440) → "06:15". 하루의 끝은 "24:00" */
export function clockHm(minute: number): string {
  const m = Math.max(0, Math.min(DAY_MIN, Math.round(minute)));
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
}

const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const keyOf = (r: ClockRecord, i: number): string => `${String(r.type ?? "")}_${r.id == null ? "i" + i : String(r.id)}`;

/** 겹치는 구간은 한 번만 센다 */
function unionMs(spans: Array<[number, number]>): number {
  const s = spans.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  let total = 0, curA = NaN, curB = NaN;
  for (const [a, b] of s) {
    if (Number.isNaN(curA)) { curA = a; curB = b; }
    else if (a <= curB) curB = Math.max(curB, b);
    else { total += curB - curA; curA = a; curB = b; }
  }
  return Number.isNaN(curA) ? total : total + (curB - curA);
}

const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), h = Math.floor(s.length / 2);
  const hi = s[h] ?? 0, lo = s[h - 1] ?? hi;
  return s.length % 2 ? hi : Math.round((lo + hi) / 2);
};

/**
 * 하루치 시계 자료를 만든다.
 * records 에는 그 날짜 것만이 아니라 앞뒤 날짜 기록도 섞여 있어야 한다 —
 * 자정을 넘긴 잠과 "직전 수유" 를 찾아야 하기 때문이다.
 */
export function buildDay<R extends ClockRecord>(records: R[], day: string, now: Date = new Date()): DayClock<R> {
  const empty: DaySummary = {
    fedMl: 0, bottleCount: 0, unmeasured: 0, breastCount: 0, breastMin: 0, gapMedianMin: null, gapCount: 0,
    sleepMin: 0, sleepCount: 0, sleepOverlap: false, sleepOngoing: false,
    pee: 0, poo: 0, diaperChanges: 0, pumpCount: 0, pumpMl: 0,
  };
  const range = dayRange(day);
  const today = ymd(now);
  const status: DayClock["status"] = day === today ? "today" : day > today ? "future" : "past";
  const out: DayClock<R> = { day, status, nowMinute: null, items: [], summary: empty, untimed: 0, openEnded: 0 };
  if (!range) return out;
  const t0 = range.start.getTime(), t1 = range.end.getTime(), nowMs = now.getTime();
  if (status === "today") out.nowMinute = now.getHours() * 60 + now.getMinutes();

  /* 날짜 안의 분 — 벽시계 기준. 경계 밖은 0 / 1440 으로 자른다 */
  const minuteIn = (d: Date): number => {
    const t = d.getTime();
    if (t <= t0) return 0;
    if (t >= t1) return DAY_MIN;
    return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
  };

  const live = records.filter((r) => !r.deleted_at);
  const s = out.summary;
  const sleepSpans: Array<[number, number]> = [];
  let sleepSum = 0;

  /* 직전 수유를 찾으려면 날짜와 상관없이 수유를 시각순으로 봐야 한다 */
  const feedTimes = live
    .filter((r) => r.type === "feeding")
    .map((r) => toDate(r.at)?.getTime() ?? NaN)
    .filter((t) => !Number.isNaN(t))
    .sort((a, b) => a - b);
  const gaps: number[] = [];

  live.forEach((r, i) => {
    const type = String(r.type ?? "");
    if (type === "sleep") {
      const st = toDate(r.start) ?? toDate(r.at);
      if (!st) { out.untimed++; return; }
      let en = toDate(r.end);
      let ongoing = false;
      if (!en) {
        const dur = num(r.durationMin);
        if (dur != null && dur > 0) en = new Date(st.getTime() + Math.min(DAY_MIN, dur) * MIN_MS);   // 길이만 적힌 예전 기록
        else if (nowMs >= st.getTime() && nowMs - st.getTime() <= DAY_MS) { en = now; ongoing = true; }
        else {
          /* 끝도 길이도 없고 하루가 넘었다 — 지금까지 잔 것으로 늘이지 않는다 */
          if (st.getTime() < t1 && st.getTime() >= t0 - DAY_MS) out.openEnded++;
          return;
        }
      }
      if (!(en.getTime() > st.getTime())) return;
      const a = Math.max(st.getTime(), t0), b = Math.min(en.getTime(), t1);
      if (!(b > a)) return;
      sleepSpans.push([a, b]);
      sleepSum += b - a;
      s.sleepCount++;
      if (ongoing) s.sleepOngoing = true;
      out.items.push({
        key: keyOf(r, i), lane: "sleep", point: false, ongoing,
        startMinute: minuteIn(new Date(a)), endMinute: minuteIn(new Date(b)),
        fromPrevDay: st.getTime() < t0, toNextDay: en.getTime() > t1,
        startAt: st, endAt: ongoing ? null : en,
        totalMin: Math.round((en.getTime() - st.getTime()) / MIN_MS),
        inDayMin: Math.round((b - a) / MIN_MS),
        gapMin: null, record: r,
      });
      return;
    }
    if (type !== "feeding" && type !== "diaper" && type !== "pump") return;
    const at = toDate(r.at);
    if (!at) { out.untimed++; return; }
    const t = at.getTime();
    if (t < t0 || t >= t1) return;
    let gapMin: number | null = null;
    if (type === "feeding") {
      const kind = String(r.kind ?? "");
      const amount = num(r.amount);
      if (kind === "breast") {
        s.breastCount++;
        s.breastMin += Math.max(0, num(r.durationMin) ?? 0);
      } else {
        s.bottleCount++;
        if (amount != null && amount > 0) s.fedMl += amount; else s.unmeasured++;
      }
      /* 같은 시각 기록이 둘이어도 "직전" 은 그보다 앞선 시각이다 */
      let prev = NaN;
      for (const ft of feedTimes) { if (ft < t) prev = ft; else break; }
      if (!Number.isNaN(prev)) { gapMin = Math.round((t - prev) / MIN_MS); gaps.push(gapMin); }
    } else if (type === "diaper") {
      const k = String(r.diaperType ?? "");
      s.diaperChanges++;
      if (k === "pee" || k === "both") s.pee++;
      if (k === "poo" || k === "both") s.poo++;
    } else {
      s.pumpCount++;
      const amount = num(r.amount);
      if (amount != null && amount > 0) s.pumpMl += amount;
    }
    out.items.push({
      key: keyOf(r, i), lane: type, point: true, ongoing: false,
      startMinute: minuteIn(at), endMinute: null,
      fromPrevDay: false, toNextDay: false, startAt: at, endAt: null,
      totalMin: null, inDayMin: null, gapMin, record: r,
    });
  });

  const union = unionMs(sleepSpans);
  s.sleepMin = Math.round(union / MIN_MS);
  s.sleepOverlap = sleepSum - union >= MIN_MS;
  s.gapMedianMin = median(gaps);
  s.gapCount = gaps.length;
  /* 같은 시각이어도 화면이 매번 달라지지 않게 키로 한 번 더 줄 세운다 */
  out.items.sort((x, y) => x.startMinute - y.startMinute || (x.key < y.key ? -1 : x.key > y.key ? 1 : 0));
  return out;
}
