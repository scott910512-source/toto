/* ============================================================================
   생활 패턴 — 여러 날의 하루 일과를 겹쳐 본다
   ----------------------------------------------------------------------------
   dayClock 이 하루를 시계에 놓는다면, 여기는 그 하루들을 나란히 놓고
   "어느 시간대에 자주 기록됐나" 를 센다. 화면이 아니라 계산만 둔다.

   지키는 것
   · 추천 시간표가 아니다. 적힌 기록에서 관찰된 것만 말한다.
   · 기록이 없는 날은 0 으로 치지 않는다 — 평균의 분모에서 뺀다.
     (적지 않은 것과 실제로 0 인 것을 구별할 방법이 없다)
   · 오늘은 아직 끝나지 않았다. 지난 날과 섞어 평균 내지 않는다.
   · 표본이 적으면 요약값을 내지 않는다. 아래 두 숫자는 이 화면의 안전선이지
     의학 기준이 아니다.
   ========================================================================== */
import { buildDay, shiftDay, dayRange, dayLabel, clockHm, DAY_MIN, type ClockRecord, type DayClock } from "./dayClock";
import { toDate, ymd } from "./dates";

/** 반복 시간대: 서로 다른 날 이만큼은 봐야 후보로 올린다 */
export const MIN_DAYS = 3;
/** 간격·연결: 쌍이 이만큼은 있어야 가운데값을 낸다 */
export const MIN_PAIRS = 5;
/** 연결: 수유 뒤 이 시간 안에 적힌 것만 '그 수유 뒤' 로 본다 (12시간 뒤 기저귀를 잇지 않는다) */
export const LINK_MAX_MIN = 240;
const MIN_MS = 60000;

export type DayState = "today" | "recorded" | "empty";
export interface RangeDay<R extends ClockRecord = ClockRecord> {
  day: string;
  /** 진행 중 / 기록 있음(다 적었는지는 모른다) / 기록 없음 */
  state: DayState;
  clock: DayClock<R>;
}

/** endDay 까지 days 일치. 오래된 날부터. 기록이 없는 날도 빼지 않는다. minDay(태어난 날) 앞은 없는 날이다 */
export function buildRange<R extends ClockRecord>(records: R[], endDay: string, days: number, now: Date = new Date(), minDay = ""): RangeDay<R>[] {
  const out: RangeDay<R>[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = shiftDay(endDay, -i);
    if (minDay && day < minDay) continue;
    const clock = buildDay(records, day, now);
    out.push({ day, clock, state: clock.status === "today" ? "today" : clock.items.length ? "recorded" : "empty" });
  }
  return out;
}

/** 겹치는 구간을 합친다 (분) */
function mergeSpans(spans: Array<[number, number]>): Array<[number, number]> {
  const s = spans.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  const out: Array<[number, number]> = [];
  for (const [a, b] of s) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

/** 하루를 시간대 칸으로 나눈 값. 수면은 '시작 횟수' 가 아니라 그 칸에서 실제로 적힌 분이다 */
export interface DayBins { feed: number[]; diaper: number[]; sleep: number[] }
export function dayBins(clock: DayClock, binMin = 60): DayBins {
  const n = Math.ceil(DAY_MIN / binMin);
  const z = (): number[] => Array.from({ length: n }, () => 0);
  const out: DayBins = { feed: z(), diaper: z(), sleep: z() };
  const at = (m: number): number => Math.min(n - 1, Math.max(0, Math.floor(m / binMin)));
  const add = (arr: number[], i: number, v: number): void => { arr[i] = (arr[i] ?? 0) + v; };
  const spans: Array<[number, number]> = [];
  for (const it of clock.items) {
    if (it.lane === "feeding") add(out.feed, at(it.startMinute), 1);
    else if (it.lane === "diaper") add(out.diaper, at(it.startMinute), 1);
    else if (it.lane === "sleep" && it.endMinute != null) spans.push([it.startMinute, it.endMinute]);
  }
  for (const [a, b] of mergeSpans(spans)) {
    for (let i = at(a); i <= at(Math.max(a, b - 1e-9)); i++) {
      const lo = Math.max(a, i * binMin), hi = Math.min(b, (i + 1) * binMin);
      if (hi > lo) add(out.sleep, i, hi - lo);
    }
  }
  return out;
}

export interface HourBin {
  /** 칸이 시작하는 분 */
  start: number;
  /** 수유 기록 건수 · 그 칸에 수유가 한 번이라도 적힌 날 수 */
  feedCount: number; feedDays: number;
  /** 그 칸에서 적힌 수면 분의 합 · 칸의 절반 이상 잔 것으로 적힌 날 수 */
  sleepMin: number; sleepDays: number;
  diaperCount: number; diaperDays: number;
}

/** 여러 날을 칸별로 더한다. 넘겨준 날이 곧 분모다 (기록 있는 지난 날만 넘길 것) */
export function hourBins(days: DayBins[], binMin = 60): HourBin[] {
  const n = Math.ceil(DAY_MIN / binMin);
  return Array.from({ length: n }, (_, i) => {
    const b: HourBin = { start: i * binMin, feedCount: 0, feedDays: 0, sleepMin: 0, sleepDays: 0, diaperCount: 0, diaperDays: 0 };
    for (const d of days) {
      const f = d.feed[i] ?? 0, s = d.sleep[i] ?? 0, p = d.diaper[i] ?? 0;
      b.feedCount += f; if (f > 0) b.feedDays++;
      b.sleepMin += s; if (s >= binMin / 2) b.sleepDays++;
      b.diaperCount += p; if (p > 0) b.diaperDays++;
    }
    b.sleepMin = Math.round(b.sleepMin);
    return b;
  });
}

/** 자주 기록된 시간대 한 묶음. end <= start 면 자정을 넘는다 */
export interface Slot {
  lane: "feeding" | "sleep";
  start: number; end: number; spanMin: number;
  /** 이 시간대에 기록이 있던 날 수 / 그 종류의 기록이 하나라도 있던 날 수 */
  days: number; of: number;
  /** 수유: 건수와 가운데 시각 · 수면: 수면 기록이 있던 날 하루당 적힌 분 */
  count: number;
  centerMinute: number | null;
  avgMin: number | null;
}

const medianOf = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), h = Math.floor(s.length / 2);
  const hi = s[h] ?? 0, lo = s[h - 1] ?? hi;
  return s.length % 2 ? hi : (lo + hi) / 2;
};

/** 그 날 그 종류의 기록이 하나라도 있는가 */
const laneDay = (c: DayClock, lane: "feeding" | "sleep"): boolean =>
  lane === "feeding" ? c.summary.bottleCount + c.summary.breastCount > 0 : c.summary.sleepCount > 0;

/**
 * 이어 붙은 '자주 기록된 칸' 을 한 묶음으로. 23시와 0시는 이웃이다.
 * 기준: 그 종류를 적은 날이 MIN_DAYS 이상이고, 그 칸이 MIN_DAYS 이상 · 그중 절반 이상의 날에서 관찰될 것.
 */
export function repeatSlots(all: DayClock[], lane: "feeding" | "sleep", binMin = 60): Slot[] {
  /* 잠을 안 적은 날을 '안 잔 날' 로 치지 않는다 — 그 종류를 적은 날만 분모로 */
  const clocks = all.filter((c) => laneDay(c, lane));
  const of = clocks.length;
  if (all.length < MIN_DAYS || of < MIN_DAYS) return [];
  const per = clocks.map((c) => dayBins(c, binMin));
  const bins = hourBins(per, binMin);
  const need = Math.max(MIN_DAYS, Math.ceil(of / 2));
  const ok = bins.map((b) => (lane === "feeding" ? b.feedDays : b.sleepDays) >= need);
  const n = bins.length;
  if (!ok.some(Boolean)) return [];
  const groups: Array<[number, number]> = [];     // [첫 칸, 칸 수]
  if (ok.every(Boolean)) groups.push([0, n]);
  else {
    for (let i = 0; i < n; i++) {
      if (!ok[i] || ok[(i + n - 1) % n]) continue;
      let len = 1;
      while (ok[(i + len) % n]) len++;
      groups.push([i, len]);
    }
  }
  return groups.map(([i, len]) => {
    const start = i * binMin, spanMin = Math.min(DAY_MIN, len * binMin);
    const end = spanMin >= DAY_MIN ? DAY_MIN : ((start + spanMin - 1) % DAY_MIN) + 1;
    const inside = (m: number): number | null => {
      const off = (((m - start) % DAY_MIN) + DAY_MIN) % DAY_MIN;
      return off < spanMin ? off : null;
    };
    let days = 0, count = 0, sleepSum = 0;
    const offs: number[] = [];
    clocks.forEach((c, d) => {
      if (lane === "feeding") {
        let seen = false;
        for (const it of c.items) {
          if (it.lane !== "feeding") continue;
          const off = inside(Math.min(it.startMinute, DAY_MIN - 1e-9));
          if (off == null) continue;
          seen = true; count++; offs.push(off);
        }
        if (seen) days++;
      } else {
        let m = 0;
        for (let k = 0; k < len; k++) m += per[d]?.sleep[(i + k) % n] ?? 0;
        sleepSum += m;
        if (m >= binMin / 2) days++;
      }
    });
    const med = medianOf(offs);
    return {
      lane, start, end, spanMin, days, of, count,
      centerMinute: med == null ? null : Math.round(start + med) % DAY_MIN,
      avgMin: lane === "sleep" ? Math.round(sleepSum / of) : null,
    };
  });
}

/** 분포 요약. 표본이 minN 보다 적으면 n 만 주고 값은 비운다 */
export interface Dist { n: number; enough: boolean; median: number | null; q1: number | null; q3: number | null; min: number | null; max: number | null }
export function dist(xs: number[], minN = MIN_PAIRS): Dist {
  const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  const n = s.length;
  if (n < minN || n === 0) return { n, enough: false, median: null, q1: null, q3: null, min: null, max: null };
  const q = (p: number): number => {
    const pos = (n - 1) * p, lo = Math.floor(pos), hi = Math.ceil(pos);
    const a = s[lo] ?? 0, b = s[hi] ?? a;
    return Math.round(a + (b - a) * (pos - lo));
  };
  return { n, enough: true, median: q(0.5), q1: q(0.25), q3: q(0.75), min: s[0] ?? null, max: s[n - 1] ?? null };
}

const timeOf = (v: unknown): number => toDate(v)?.getTime() ?? NaN;
const liveTimes = (records: ClockRecord[], type: string, pick: (r: ClockRecord) => unknown = (r) => r.at): number[] =>
  records
    .filter((r) => r.type === type && !r.deleted_at)
    .map((r) => timeOf(pick(r)))
    .filter((t) => !Number.isNaN(t))
    .sort((a, b) => a - b);

/**
 * 잇따른 수유 기록 사이의 분. 뒤쪽 수유가 [from, to) 안에 있는 쌍만.
 * 실제 간격이 아니라 '기록 간격' 이다 — 사이에 안 적은 수유가 있으면 길게 나온다.
 */
export function feedGaps(records: ClockRecord[], from: Date, to: Date): number[] {
  const t = liveTimes(records, "feeding");
  const out: number[] = [];
  for (let i = 1; i < t.length; i++) {
    const cur = t[i] ?? 0, prev = t[i - 1] ?? 0;
    if (cur >= from.getTime() && cur < to.getTime() && cur > prev) out.push(Math.round((cur - prev) / MIN_MS));
  }
  return out;
}

/**
 * 수유 뒤에 처음 적힌 기저귀 / 잠 시작까지의 분.
 * 다음 수유가 먼저 오면 그 수유의 연결은 거기서 끝난다 (없음). 그래서 한 기록이
 * 두 수유에 붙지 않는다. 날짜가 바뀌어도 이어서 보되, LINK_MAX_MIN 을 넘으면 잇지 않는다.
 */
export function feedLinks(records: ClockRecord[], from: Date, to: Date, now: Date = new Date()): { diaper: number[]; sleep: number[] } {
  /* 같은 시각에 적힌 수유 둘(직수+분유)은 한 번의 수유 자리로 본다 — 안 그러면 뒤의 기저귀가 둘 다에 붙는다 */
  const feeds = [...new Set(liveTimes(records, "feeding"))];
  const diapers = liveTimes(records, "diaper");
  const sleeps = liveTimes(records, "sleep", (r) => r.start ?? r.at);
  const first = (xs: number[], a: number, b: number): number | null => {
    for (const x of xs) { if (x >= b) return null; if (x >= a) return x; }
    return null;
  };
  const out = { diaper: [] as number[], sleep: [] as number[] };
  feeds.forEach((f, i) => {
    if (f < from.getTime() || f >= to.getTime()) return;
    const next = Math.min(feeds[i + 1] ?? now.getTime(), f + LINK_MAX_MIN * MIN_MS);
    const d = first(diapers, f, next), s = first(sleeps, f, next);
    if (d != null) out.diaper.push(Math.round((d - f) / MIN_MS));
    if (s != null) out.sleep.push(Math.round((s - f) / MIN_MS));
  });
  return out;
}

/** 기간 합계. 평균은 종류별로 '그 종류 기록이 있던 날' 로 나눈다 */
export interface PeriodSum {
  days: number; recorded: number;
  feedDays: number; fedMl: number; bottleCount: number; breastCount: number; breastMin: number;
  /** 젖병 양을 잰 기록이 있던 날 — 먹인 양(mL) 평균은 이걸로 나눈다. 직수만 한 날을 0mL 로 치지 않는다 */
  bottleDays: number;
  /** 직수 기록이 있던 날 */
  breastDays: number;
  sleepDays: number; sleepMin: number;
  diaperDays: number; pee: number; poo: number;
  pumpDays: number; pumpMl: number; pumpCount: number;
}
export function periodSum(range: RangeDay[]): PeriodSum {
  const p: PeriodSum = {
    days: 0, recorded: 0, feedDays: 0, fedMl: 0, bottleCount: 0, breastCount: 0, breastMin: 0, bottleDays: 0, breastDays: 0,
    sleepDays: 0, sleepMin: 0, diaperDays: 0, pee: 0, poo: 0, pumpDays: 0, pumpMl: 0, pumpCount: 0,
  };
  for (const d of range) {
    if (d.state === "today") continue;            // 오늘은 섞지 않는다
    p.days++;
    if (d.state !== "recorded") continue;
    p.recorded++;
    const s = d.clock.summary;
    if (s.bottleCount + s.breastCount > 0) { p.feedDays++; p.fedMl += s.fedMl; p.bottleCount += s.bottleCount; p.breastCount += s.breastCount; p.breastMin += s.breastMin; }
    if (s.bottleCount - s.unmeasured > 0) p.bottleDays++;
    if (s.breastCount > 0) p.breastDays++;
    if (s.sleepCount > 0) { p.sleepDays++; p.sleepMin += s.sleepMin; }
    if (s.diaperChanges > 0) { p.diaperDays++; p.pee += s.pee; p.poo += s.poo; }
    if (s.pumpCount > 0) { p.pumpDays++; p.pumpMl += s.pumpMl; p.pumpCount += s.pumpCount; }
  }
  return p;
}
/** 하루 평균. 나눌 날이 없으면 null (0 이 아니다) */
export const perDay = (total: number, days: number, digits = 0): number | null => {
  if (!(days > 0)) return null;
  const k = 10 ** digits;
  return Math.round((total / days) * k) / k;
};

export interface Analysis<R extends ClockRecord = ClockRecord> {
  days: number; today: string; binMin: number;
  /** 지난 days 일 + 오늘 (오래된 날부터) — 주간 그림용 */
  range: RangeDay<R>[];
  /** 지난 날 수 (태어나기 전 날은 뺀 값 — days 보다 작을 수 있다) */
  spanDays: number;
  /** 그중 기록이 있는 지난 날 수 — 패턴의 분모 */
  analyzable: number;
  /** 그중 수유 / 수면 기록이 하나라도 있던 날 수 */
  feedDaysN: number; sleepDaysN: number;
  /** 반복 시간대를 말해도 되는가 */
  enough: boolean;
  bins: HourBin[];
  feedSlots: Slot[]; sleepSlots: Slot[];
  gap: Dist; toDiaper: Dist; toSleep: Dist;
  /** 지난 days 일과 그 앞 days 일 */
  cur: PeriodSum; prev: PeriodSum;
  /** 두 기간 모두 기록 있는 날이 MIN_DAYS 이상인가 */
  comparable: boolean;
}

/**
 * 지난 days 일(오늘 제외)의 패턴 + 오늘.
 * records 는 2*days+1 일치가 있어야 앞 기간 비교까지 된다.
 */
export function analyze<R extends ClockRecord>(records: R[], today: string, days: number, now: Date = new Date(), binMin = 60, minDay = ""): Analysis<R> {
  const range = buildRange(records, today, days + 1, now, minDay);
  const past = range.filter((d) => d.state !== "today");
  const used = past.filter((d) => d.state === "recorded").map((d) => d.clock);
  const analyzable = used.length;
  const enough = analyzable >= MIN_DAYS;
  const from = dayRange(past[0]?.day ?? today)?.start ?? now;
  const to = dayRange(today)?.start ?? now;
  const links = feedLinks(records, from, to, now);
  const cur = periodSum(past);
  const prev = periodSum(buildRange(records, shiftDay(today, -days - 1), days, now, minDay));
  return {
    days, today, binMin, range, spanDays: past.length, analyzable, enough,
    feedDaysN: used.filter((c) => laneDay(c, "feeding")).length,
    sleepDaysN: used.filter((c) => laneDay(c, "sleep")).length,
    bins: hourBins(used.map((c) => dayBins(c, binMin)), binMin),
    feedSlots: repeatSlots(used, "feeding", binMin),
    sleepSlots: repeatSlots(used, "sleep", binMin),
    gap: dist(feedGaps(records, from, to)),
    toDiaper: dist(links.diaper),
    toSleep: dist(links.sleep),
    cur, prev,
    comparable: cur.recorded >= MIN_DAYS && prev.recorded >= MIN_DAYS,
  };
}

/* ── 글로 내보내기 (AI 에게 보여줄 때) ─────────────────────────────────────
   숫자와 시각만 담는다. 이름·메모는 읽지도 않는다. */
export const minText = (min: number): string => {
  const m = Math.max(0, Math.round(min));
  return m < 60 ? `${m}분` : m % 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${Math.floor(m / 60)}시간`;
};
export const slotLabel = (s: Slot): string =>
  s.spanMin >= DAY_MIN ? "하루 내내" : `${clockHm(s.start)}~${clockHm(s.end)}`;

const FEED: Record<string, string> = { breast: "직수", formula: "분유", expressed: "모유", mixed: "혼합" };
const DIAPER: Record<string, string> = { pee: "소변", poo: "대변", both: "소변+대변" };
const numOf = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
const hmOf = (d: Date): string => clockHm(d.getHours() * 60 + d.getMinutes());

const RULES = [
  "- 직수는 젖을 직접 물려 먹인 것(시간만 있음), 모유는 짜 둔 것을 먹인 것, 유축은 짜 놓은 것(먹이지 않음)입니다.",
  "- 적힌 기록만 있습니다. 빈 시간은 '기록 없음' 이지 깨어 있었다는 뜻이 아닙니다. 빠뜨린 기록이 있을 수 있습니다.",
];

/** 하루의 시간별 일과 */
export function dayText(clock: DayClock, opts: { now?: Date; ageLabel?: string } = {}): string {
  const s = clock.summary;
  const lines = [
    "# 아기 하루 일과 (시간별)",
    "",
    `- 날짜: ${clock.day} ${dayLabel(clock.day).replace(/^.*\(/, "(")}${opts.ageLabel ? ` · ${opts.ageLabel}` : ""}`,
    clock.status === "today" ? `- 오늘은 진행 중입니다 (${clockHm(clock.nowMinute ?? 0)} 현재). 끝난 날과 바로 비교하지 마세요.` : "- 끝난 날짜입니다.",
    ...RULES,
    "",
    "## 합계",
    feedLine(s),
    s.sleepCount ? `- 기록된 수면 ${minText(s.sleepMin)} (${s.sleepCount}번${s.sleepOngoing ? ", 지금 자는 중" : ""})` : "- 수면: 기록 없음",
    s.diaperChanges ? `- 기저귀 소변 ${s.pee} · 대변 ${s.poo}` : "- 기저귀: 기록 없음",
    s.pumpCount ? `- 유축 ${s.pumpCount}회 ${s.pumpMl}mL (먹인 양과 별개)` : "- 유축: 기록 없음",
    s.gapCount >= 2 ? `- 수유 기록 간격 가운데값 ${minText(s.gapMedianMin ?? 0)} (${s.gapCount}쌍)` : "",
    "",
    "## 시간순",
  ].filter((x, i, a) => !(x === "" && a[i - 1] === ""));
  if (!clock.items.length) lines.push("- 기록 없음");
  for (const it of clock.items) {
    const r = it.record;
    if (it.lane === "sleep") {
      const from = `${it.fromPrevDay ? "전날 " : ""}${hmOf(it.startAt)}`;
      const to = it.ongoing ? "자는 중" : `${it.toNextDay ? "다음 날 " : ""}${it.endAt ? hmOf(it.endAt) : ""}`;
      lines.push(`- ${from}~${to} ${r.naptype === "night" ? "밤잠" : "낮잠"} ${minText(it.totalMin ?? 0)}`);
    } else if (it.lane === "feeding") {
      const a = numOf(r.amount), d = numOf(r.durationMin);
      lines.push(`- ${hmOf(it.startAt)} ${FEED[String(r.kind)] ?? "수유"}${a ? ` ${a}mL` : ""}${d ? ` ${d}분` : ""}`);
    } else if (it.lane === "diaper") {
      lines.push(`- ${hmOf(it.startAt)} ${DIAPER[String(r.diaperType)] ?? "기저귀"}`);
    } else {
      const a = numOf(r.amount), d = numOf(r.durationMin);
      lines.push(`- ${hmOf(it.startAt)} 유축${a ? ` ${a}mL` : ""}${d ? ` ${d}분` : ""}`);
    }
  }
  if (clock.untimed) lines.push("", `(시각이 없는 기록 ${clock.untimed}건은 뺐습니다)`);
  return lines.join("\n") + "\n";
}

/** 없는 것을 0 으로 적지 않는다 — 직수만 한 날에 "먹인 양 0mL", 젖병만 준 날에 "직수 0회" 가 나오지 않게 */
function feedLine(s: DayClock["summary"]): string {
  const parts: string[] = [];
  if (s.bottleCount) parts.push(`먹인 양 ${s.fedMl}mL (젖병 ${s.bottleCount}회${s.unmeasured ? `, 그중 양 안 적음 ${s.unmeasured}건` : ""})`);
  if (s.breastCount) parts.push(`직수 ${s.breastCount}회 ${s.breastMin}분`);
  return parts.length ? `- ${parts.join(" · ")}` : "- 수유: 기록 없음";
}

const distLine = (name: string, d: Dist): string =>
  d.enough
    ? `- ${name}: 가운데값 ${minText(d.median ?? 0)} (가운데 절반 ${minText(d.q1 ?? 0)}~${minText(d.q3 ?? 0)}, ${d.n}쌍)`
    : `- ${name}: 표본 부족 (${d.n}쌍, ${MIN_PAIRS}쌍부터 요약)`;
const avgLine = (label: string, total: number, days: number, unit: string, fmt: (n: number) => string = (n) => `${n}${unit}`): string => {
  const v = perDay(total, days);
  return v == null ? `${label} 기록 없음` : `${label} 하루 평균 ${fmt(v)} (${days}일 기준)`;
};
const sumLines = (p: PeriodSum): string[] => [
  `  - ${avgLine("먹인 양", p.fedMl, p.bottleDays, "mL")}${p.breastDays ? ` · 직수 기록 ${p.breastDays}일 (양 없음)` : ""}`,
  `  - ${avgLine("기록된 수면", p.sleepMin, p.sleepDays, "", minText)}`,
  `  - ${avgLine("소변", p.pee, p.diaperDays, "회")} · ${avgLine("대변", p.poo, p.diaperDays, "회")}`,
  `  - ${avgLine("유축", p.pumpMl, p.pumpDays, "mL")}`,
];

/** 기간의 패턴 요약 */
export function routineText(a: Analysis, opts: { now?: Date; birthDate?: string | null } = {}): string {
  const now = opts.now ?? new Date();
  const first = a.range[0]?.day ?? a.today;
  const lines = [
    "# 아기 생활 패턴 (기록에서 관찰된 것)",
    "",
    `- 만든 날: ${ymd(now)}`,
    `- 기간: ${first} ~ ${shiftDay(a.today, -1)} (${a.spanDays}일, 오늘 제외) · 기록 있는 날 ${a.analyzable}일`,
    "- 기록이 있는 날도 다 적었는지는 확인되지 않았습니다. 아래 숫자는 '관찰 빈도' 입니다.",
    ...RULES,
    "- 추천 시간표가 아닙니다. 진단·수유량이나 수면 일정 처방·정상/위험 판정은 하지 말아 주세요.",
    "",
    "## 날짜별",
  ];
  for (const d of a.range) {
    const s = d.clock.summary;
    const tag = d.state === "today" ? " (오늘 · 진행 중)" : d.state === "empty" ? " — 기록 없음" : "";
    lines.push(d.state === "empty"
      ? `- ${d.day}${tag}`
      : `- ${d.day}${tag}: 먹인 양 ${s.bottleCount ? `${s.fedMl}mL` : "기록 없음"}${s.breastCount ? ` · 직수 ${s.breastCount}회` : ""} · 수면 ${s.sleepCount ? minText(s.sleepMin) : "기록 없음"} · 기저귀 ${s.diaperChanges ? `소변 ${s.pee} 대변 ${s.poo}` : "기록 없음"} · 유축 ${s.pumpCount ? `${s.pumpMl}mL` : "기록 없음"}`);
  }
  lines.push("", "## 자주 기록된 시간대");
  if (!a.enough) lines.push(`- 기록 있는 날이 ${a.analyzable}일뿐이라 반복되는 시간대를 말하기 어렵습니다 (${MIN_DAYS}일부터).`);
  else {
    if (!a.feedSlots.length) lines.push("- 수유: 절반 이상의 날에 겹치는 시간대가 없습니다.");
    for (const s of a.feedSlots) lines.push(`- 수유 ${slotLabel(s)}: 수유 기록 ${s.of}일 중 ${s.days}일, ${s.count}건${s.centerMinute != null && s.spanMin < DAY_MIN ? `, 가운데 ${clockHm(s.centerMinute)}` : ""}`);
    if (!a.sleepSlots.length) lines.push("- 수면: 절반 이상의 날에 겹치는 시간대가 없습니다.");
    for (const s of a.sleepSlots) lines.push(`- 수면 ${slotLabel(s)}: 수면 기록 ${s.of}일 중 ${s.days}일, 그 ${s.of}일 평균 ${minText(s.avgMin ?? 0)} 기록`);
  }
  lines.push("", `## 시간대별 (기록 있는 ${a.analyzable}일을 합친 값)`);
  for (const b of a.bins) {
    if (!b.feedCount && !b.sleepMin && !b.diaperCount) continue;
    const parts = [
      b.feedCount ? `수유 ${b.feedCount}건 (${b.feedDays}일)` : "",
      b.sleepMin ? `수면 합계 ${minText(b.sleepMin)} (수면 기록 ${a.sleepDaysN}일)` : "",
      b.diaperCount ? `기저귀 ${b.diaperCount}건` : "",
    ].filter(Boolean);
    lines.push(`- ${clockHm(b.start)}~${clockHm(b.start + a.binMin)}: ${parts.join(" · ")}`);
  }
  lines.push("", "## 간격과 순서", distLine("수유 기록 간격", a.gap) + " — 실제 간격이 아니라 기록 사이의 간격입니다", distLine(`수유 → 다음 기저귀 (${LINK_MAX_MIN / 60}시간 안)`, a.toDiaper), distLine(`수유 → 다음 잠 시작 (${LINK_MAX_MIN / 60}시간 안)`, a.toSleep));
  lines.push("", `## 지난 ${a.days}일과 그 앞 ${a.days}일`, `- 지난 ${a.spanDays}일 (기록 있는 날 ${a.cur.recorded}일)`, ...sumLines(a.cur), `- 그 앞 ${a.days}일 (기록 있는 날 ${a.prev.recorded}일)`, ...sumLines(a.prev));
  if (!a.comparable) lines.push(`- 한쪽 기간의 기록 있는 날이 ${MIN_DAYS}일보다 적어 늘었다·줄었다를 말하기 어렵습니다.`);
  return lines.join("\n") + "\n";
}

/* ── 부모가 직접 정한 일정 ─────────────────────────────────────────────────
   실제 기록이 아니다. 통계 어디에도 더하지 않는다. 매일 같은 시각에 점선으로만 보인다. */
export interface DayPlan { id: string; label: string; minute: number }
export const PLAN_MAX = 12;
export const PLAN_LABEL_MAX = 12;

/** "19:30" → 1170. 이상하면 null */
export function hmToMinute(v: unknown): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? "").trim());
  if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2]);
  return h <= 23 && mi <= 59 ? h * 60 + mi : null;
}

/** 저장된 값을 믿지 않고 다시 고른다 (다른 기기·옛 버전이 쓴 값일 수 있다) */
export function cleanPlans(raw: unknown): DayPlan[] {
  if (!Array.isArray(raw)) return [];
  const out: DayPlan[] = [];
  const seen = new Set<string>();
  for (const x of raw as Array<Record<string, unknown> | null>) {
    if (!x || typeof x !== "object") continue;
    const label = String(x.label ?? "").replace(/\s+/g, " ").trim().slice(0, PLAN_LABEL_MAX);
    const minute = typeof x.minute === "number" ? Math.round(x.minute) : NaN;
    const id = String(x.id ?? "");
    if (!label || !id || seen.has(id) || !Number.isFinite(minute) || minute < 0 || minute >= DAY_MIN) continue;
    seen.add(id);
    out.push({ id, label, minute });
    if (out.length >= PLAN_MAX) break;
  }
  return out.sort((a, b) => a.minute - b.minute || (a.id < b.id ? -1 : 1));
}
