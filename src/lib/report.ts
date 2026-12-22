/* 일·주·월 기록 통계와, 그것을 AI 에게 보여줄 글로 만드는 곳.
   ----------------------------------------------------------------------------
   내보내는 글은 앱 밖(ChatGPT 등)으로 나갈 수 있다. 그래서 여기서는
   **숫자만** 담는다 — 아이·가족 이름, 입력한 사람, 메모, 편지, 병원, 증상,
   약 이름은 넣지 않는다. 출생일 대신 '생후 N일' 만 적는다. */
import { toDate, midnight, daysBetween, ymd, pad2, clampMinutes } from "@/lib/dates";
import { WEEKDAYS_KO } from "@/lib/photoCalendar";

export type Period = "day" | "week" | "month";

/** 통계에 쓰는 기록 종류. 화면이 이 목록으로만 읽어 온다. */
export const REPORT_TYPES = ["feeding", "pump", "sleep", "diaper", "solid", "growth"] as const;

/** 한 번에 보여 주는 칸 수 — 31일 · 12주 · 12개월 */
export const REPORT_COUNT: Record<Period, number> = { day: 31, week: 12, month: 12 };

export interface ReportRecord {
  type?: unknown; at?: unknown; kind?: unknown; amount?: unknown; durationMin?: unknown;
  diaperType?: unknown; naptype?: unknown; end?: unknown; deleted_at?: unknown;
  height?: unknown; weight?: unknown; head?: unknown;
}

export interface ReportRow {
  label: string;
  from: Date;
  /** 이 칸에서 기록이 하나라도 있는 날 수 (하루 평균의 분모) */
  recordedDays: number;
  breast: { n: number; min: number };
  formula: { n: number; ml: number };
  expressed: { n: number; ml: number };
  otherFeed: { n: number; ml: number };
  milkMl: number;
  pump: { n: number; ml: number };
  sleep: { n: number; min: number; nightMin: number; napMin: number; open: number };
  diaper: { pee: number; poo: number };
  solid: number;
}

export interface GrowthPoint { date: string; height: number | null; weight: number | null; head: number | null }

export interface Report {
  period: Period;
  /** 새 것이 앞 */
  rows: ReportRow[];
  growth: GrowthPoint[];
}

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** 그 날이 들어 있는 칸의 첫날 (주는 월요일부터) */
function startOf(d: Date, period: Period): Date {
  const m = midnight(d);
  if (period === "day") return m;
  if (period === "month") return new Date(m.getFullYear(), m.getMonth(), 1);
  return new Date(m.getFullYear(), m.getMonth(), m.getDate() - ((m.getDay() + 6) % 7));
}

function shift(start: Date, period: Period, by: number): Date {
  if (period === "month") return new Date(start.getFullYear(), start.getMonth() + by, 1);
  const step = period === "week" ? 7 : 1;
  return new Date(start.getFullYear(), start.getMonth(), start.getDate() + by * step);
}

/** 읽어 와야 하는 가장 이른 시각 */
export function reportSince(period: Period, now: Date = new Date()): Date {
  return shift(startOf(now, period), period, -(REPORT_COUNT[period] - 1));
}

function labelOf(from: Date, period: Period): string {
  const md = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;
  if (period === "day") return `${md(from)} (${WEEKDAYS_KO[from.getDay()]})`;
  if (period === "month") return `${from.getFullYear()}년 ${from.getMonth() + 1}월`;
  return `${md(from)}~${md(new Date(from.getFullYear(), from.getMonth(), from.getDate() + 6))}`;
}

const emptyRow = (from: Date, period: Period): ReportRow => ({
  label: labelOf(from, period), from, recordedDays: 0,
  breast: { n: 0, min: 0 }, formula: { n: 0, ml: 0 }, expressed: { n: 0, ml: 0 }, otherFeed: { n: 0, ml: 0 },
  milkMl: 0, pump: { n: 0, ml: 0 }, sleep: { n: 0, min: 0, nightMin: 0, napMin: 0, open: 0 },
  diaper: { pee: 0, poo: 0 }, solid: 0,
});

export function buildReport(records: ReportRecord[], period: Period, now: Date = new Date()): Report {
  const since = reportSince(period, now).getTime();
  const live = records
    .map((r) => ({ r, at: toDate(r.at) }))
    .filter((x): x is { r: ReportRecord; at: Date } =>
      !!x.at && !x.r.deleted_at && x.at.getTime() >= since && x.at.getTime() <= now.getTime() + 60_000)
    .sort((a, b) => a.at.getTime() - b.at.getTime());

  const rows: ReportRow[] = [];
  const growth: GrowthPoint[] = [];
  if (!live.length) return { period, rows, growth };

  /* 첫 기록이 있는 칸부터 오늘 칸까지. 사이에 빈 칸은 0 으로 남긴다 —
     빼 버리면 '기록이 없던 날' 과 '없는 날' 을 구분할 수 없다. */
  const byKey = new Map<string, ReportRow>();
  const last = startOf(now, period).getTime();
  for (let s = startOf(live[0]!.at, period); s.getTime() <= last; s = shift(s, period, 1)) {
    const row = emptyRow(s, period);
    byKey.set(ymd(s), row);
    rows.unshift(row);
  }

  const days = new Set<string>();
  for (const { r, at } of live) {
    const row = byKey.get(ymd(startOf(at, period)));
    if (!row) continue;
    const amount = num(r.amount);
    const dur = clampMinutes(num(r.durationMin));
    switch (r.type) {
      case "feeding": {
        if (r.kind === "breast") { row.breast.n++; row.breast.min += dur; }
        else {
          const slot = r.kind === "formula" ? row.formula : r.kind === "expressed" ? row.expressed : row.otherFeed;
          slot.n++; slot.ml += amount;
        }
        row.milkMl += amount;
        break;
      }
      case "pump": row.pump.n++; row.pump.ml += amount; break;
      case "sleep": {
        if (!dur) { if (!r.end) row.sleep.open++; break; }
        row.sleep.n++; row.sleep.min += dur;
        if (r.naptype === "night") row.sleep.nightMin += dur; else row.sleep.napMin += dur;
        break;
      }
      case "diaper": {
        if (r.diaperType === "pee" || r.diaperType === "both") row.diaper.pee++;
        if (r.diaperType === "poo" || r.diaperType === "both") row.diaper.poo++;
        break;
      }
      case "solid": row.solid++; break;
      case "growth": {
        const g = { date: ymd(at), height: num(r.height) || null, weight: num(r.weight) || null, head: num(r.head) || null };
        if (g.height || g.weight || g.head) growth.push(g);
        continue;   // 키·몸무게만 잰 날은 '기록한 날' 로 세지 않는다
      }
      default: continue;
    }
    const key = ymd(at);
    if (!days.has(key)) { days.add(key); row.recordedDays++; }
  }
  return { period, rows, growth };
}

export const minutesText = (min: number): string => {
  const m = Math.round(min);
  if (m < 60) return `${m}분`;
  return m % 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${Math.floor(m / 60)}시간`;
};

/** 하루 평균 — 기록한 날로 나눈다 */
export const perDay = (total: number, row: ReportRow): number =>
  row.recordedDays ? Math.round((total / row.recordedDays) * 10) / 10 : 0;

const PERIOD_NAME: Record<Period, string> = { day: "일별", week: "주별", month: "월별" };

/** AI 에게 붙여 넣거나 파일로 건넬 글 (Markdown) */
export function reportToText(report: Report, opts: { now?: Date; birthDate?: string | null } = {}): string {
  const now = opts.now ?? new Date();
  const born = opts.birthDate ? toDate(`${opts.birthDate}T00:00:00`) : null;
  const age = born && daysBetween(born, now) >= 0 ? daysBetween(born, now) + 1 : null;   // 태어난 날이 1일
  const stamp = `${ymd(now)} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  const lines: string[] = [
    `# 아기 육아기록 요약 (${PERIOD_NAME[report.period]})`,
    "",
    `- 만든 시각: ${stamp}`,
    ...(age != null ? [`- 아기 나이: 생후 ${age}일`] : []),
    "- 직수는 젖을 직접 물려 먹인 것이라 횟수와 시간만 적었습니다. 모유는 짜 둔 것을 먹인 것입니다. '먹인 양'은 분유·모유·혼합의 합계(mL)입니다.",
    "- 유축은 짜 놓은 것이고 먹인 것이 아닙니다.",
    "- 기록한 것만 셉니다. 빠뜨린 기록이 있을 수 있고, 맨 위 칸은 아직 진행 중입니다.",
    "",
  ];
  if (!report.rows.length) lines.push("이 기간에는 기록이 없습니다.");
  else {
    lines.push(
      "| 기간 | 기록일 | 직수 | 분유 | 모유 | 혼합·기타 | 먹인 양 | 유축 | 잠 (밤잠/낮잠) | 소변 | 대변 | 이유식 |",
      "|---|---|---|---|---|---|---|---|---|---|---|---|",
      ...report.rows.map((r) => [
        "", r.label, `${r.recordedDays}일`,
        `${r.breast.n}회 ${r.breast.min}분`,
        `${r.formula.n}회 ${r.formula.ml}mL`,
        `${r.expressed.n}회 ${r.expressed.ml}mL`,
        `${r.otherFeed.n}회 ${r.otherFeed.ml}mL`,
        `${r.milkMl}mL`,
        `${r.pump.n}회 ${r.pump.ml}mL`,
        `${minutesText(r.sleep.min)} (${minutesText(r.sleep.nightMin)}/${minutesText(r.sleep.napMin)})`,
        `${r.diaper.pee}`, `${r.diaper.poo}`, `${r.solid}`, "",
      ].join(" | ").trim()),
    );
  }
  if (report.growth.length) {
    lines.push("", "## 성장", "", "| 날짜 | 키(cm) | 몸무게(kg) | 머리둘레(cm) |", "|---|---|---|---|",
      ...report.growth.map((g) => `| ${g.date} | ${g.height ?? "-"} | ${g.weight ?? "-"} | ${g.head ?? "-"} |`));
  }
  lines.push("", "## 해석 요청", "",
    "위 기록에서 눈에 띄는 흐름과 변화를 쉬운 말로 정리해 주세요. 기록이 빠졌을 가능성도 함께 짚어 주고, 의학적 진단은 하지 말고 소아과에 물어볼 만한 점이 있으면 알려 주세요.");
  return lines.join("\n") + "\n";
}

/* ── 날짜별 전체 기록 ─────────────────────────────────────────────────
   기록 한 건을 한 줄로. 통계와 같은 원칙으로 이름·메모·병원·증상·약은 뺀다. */

/** 날짜별 전체 기록에서 읽는 종류 (체온은 여기서만) */
export const LOG_TYPES = [...REPORT_TYPES, "health"] as const;

export interface LogRecord extends ReportRecord { side?: unknown; temp?: unknown; food?: unknown; reaction?: unknown }

const SIDE: Record<string, string> = { left: "왼쪽", right: "오른쪽", both: "양쪽" };
const FEED: Record<string, string> = { breast: "직수", formula: "분유", expressed: "모유", mixed: "혼합" };

function lineOf(r: LogRecord): string {
  const amount = num(r.amount);
  const dur = clampMinutes(num(r.durationMin));
  const side = SIDE[String(r.side)] ? ` (${SIDE[String(r.side)]})` : "";
  switch (r.type) {
    case "feeding":
      return `${FEED[String(r.kind)] ?? "수유"}${amount ? ` ${amount}mL` : ""}${dur ? ` ${dur}분` : ""}${side}`;
    case "pump": return `유축${amount ? ` ${amount}mL` : ""}${dur ? ` ${dur}분` : ""}${side}`;
    case "sleep": {
      const name = r.naptype === "night" ? "밤잠" : "낮잠";
      return dur ? `${name} ${minutesText(dur)}` : r.end ? "" : `${name} 시작 (끝 기록 없음)`;
    }
    case "diaper":
      return r.diaperType === "pee" ? "소변" : r.diaperType === "poo" ? "대변" : r.diaperType === "both" ? "소변+대변" : "";
    case "solid": {
      const food = String(r.food ?? "").replace(/[\r\n|]+/g, " ").trim();
      const react = r.reaction === "bad" ? " (알레르기 반응)" : r.reaction && r.reaction !== "none" && r.reaction !== "good" ? " (반응 있음)" : "";
      return `이유식${food ? ` ${food}` : ""}${react}`;
    }
    case "growth": {
      const parts = [num(r.height) && `키 ${num(r.height)}cm`, num(r.weight) && `몸무게 ${num(r.weight)}kg`, num(r.head) && `머리둘레 ${num(r.head)}cm`];
      return parts.filter(Boolean).join(" ");
    }
    case "health": return num(r.temp) ? `체온 ${num(r.temp)}℃` : "";
    default: return "";
  }
}

export interface DailyLog { text: string; days: number; count: number }

/** from·to 는 'YYYY-MM-DD' (비우면 끝까지). 날짜는 오래된 것부터. */
export function dailyLog(records: LogRecord[], opts: { from?: string; to?: string; now?: Date; birthDate?: string | null } = {}): DailyLog {
  const now = opts.now ?? new Date();
  const born = opts.birthDate ? toDate(`${opts.birthDate}T00:00:00`) : null;
  const byDay = new Map<string, { r: LogRecord; at: Date; line: string }[]>();
  for (const r of records) {
    const at = toDate(r.at);
    if (!at || r.deleted_at) continue;
    const key = ymd(at);
    if ((opts.from && key < opts.from) || (opts.to && key > opts.to)) continue;
    const line = lineOf(r);
    if (!line) continue;
    const list = byDay.get(key) ?? [];
    list.push({ r, at, line });
    byDay.set(key, list);
  }
  const keys = [...byDay.keys()].sort();
  const count = keys.reduce((s, k) => s + byDay.get(k)!.length, 0);
  const lines = [
    "# 아기 육아기록 (날짜별 전체)",
    "",
    `- 만든 날: ${ymd(now)}`,
    `- 기간: ${keys.length ? `${keys[0]} ~ ${keys[keys.length - 1]}` : "기록 없음"} · ${keys.length}일 · ${count}건`,
    "- 직수는 젖을 직접 물려 먹인 것(시간만 있음), 모유는 짜 둔 것을 먹인 것, 유축은 짜 놓은 것(먹이지 않음)입니다.",
    "- 기록한 것만 있습니다. 빠뜨린 기록이 있을 수 있습니다.",
  ];
  for (const key of keys) {
    const list = byDay.get(key)!.sort((a, b) => a.at.getTime() - b.at.getTime());
    const d = list[0]!.at;
    const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);
    const sum = buildReport(list.map((x) => x.r), "day", end).rows[0];
    const age = born && daysBetween(born, d) >= 0 ? ` · 생후 ${daysBetween(born, d) + 1}일` : "";
    lines.push("", `## ${key} (${WEEKDAYS_KO[d.getDay()]})${age}`);
    if (sum) {
      lines.push(`합계: 먹인 양 ${sum.milkMl}mL · 직수 ${sum.breast.n}회 ${sum.breast.min}분 · 유축 ${sum.pump.n}회 ${sum.pump.ml}mL · 잠 ${minutesText(sum.sleep.min)} · 소변 ${sum.diaper.pee} · 대변 ${sum.diaper.poo}`);
    }
    for (const x of list) lines.push(`- ${pad2(x.at.getHours())}:${pad2(x.at.getMinutes())} ${x.line}`);
  }
  return { text: lines.join("\n") + "\n", days: keys.length, count };
}
