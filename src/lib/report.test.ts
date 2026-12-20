import { describe, it, expect } from "vitest";
import { buildReport, reportToText, reportSince, perDay, dailyLog } from "./report";

// 2026-12-20 은 일요일
const now = new Date(2026, 11, 20, 15, 0);
const at = (m: number, d: number, h = 12) => new Date(2026, m - 1, d, h, 0).toISOString();

const records = [
  { type: "feeding", kind: "breast", durationMin: 19, at: at(12, 20, 12) },
  { type: "feeding", kind: "expressed", amount: 40, at: at(12, 20, 13) },
  { type: "feeding", kind: "formula", amount: 90, at: at(12, 19, 22) },
  { type: "feeding", kind: "formula", amount: 500, at: at(12, 19, 23), deleted_at: at(12, 19, 23) },
  { type: "pump", amount: 80, at: at(12, 20, 10) },
  { type: "sleep", naptype: "night", durationMin: 420, end: at(12, 20, 6), at: at(12, 19, 23) },
  { type: "sleep", naptype: "nap", end: null, at: at(12, 20, 14) },
  { type: "diaper", diaperType: "both", at: at(12, 14, 9) },
  { type: "growth", weight: 3.4, at: at(12, 13) },
  { type: "memo", text: "비밀 메모", at: at(12, 20) },
  { type: "feeding", kind: "formula", amount: 60, at: at(12, 1) },
];

describe("buildReport", () => {
  it("일별: 종류를 나눠 세고 지운 기록은 뺀다", () => {
    const r = buildReport(records, "day", now);
    expect(r.rows[0]!.label).toBe("12/20 (일)");
    expect(r.rows[0]!.breast).toEqual({ n: 1, min: 19 });
    expect(r.rows[0]!.expressed).toEqual({ n: 1, ml: 40 });
    expect(r.rows[0]!.milkMl).toBe(40);
    expect(r.rows[0]!.pump).toEqual({ n: 1, ml: 80 });
    expect(r.rows[0]!.sleep.open).toBe(1);
    expect(r.rows[1]!.formula).toEqual({ n: 1, ml: 90 });   // 지운 500 은 없음
    expect(r.rows[1]!.sleep).toMatchObject({ n: 1, min: 420, nightMin: 420 });
  });

  it("주별: 월요일부터 묶고, 둘 다 기저귀는 양쪽에 센다", () => {
    const r = buildReport(records, "week", now);
    expect(r.rows[0]!.label).toBe("12/14~12/20");
    expect(r.rows[0]!.diaper).toEqual({ pee: 1, poo: 1 });
    expect(r.rows[0]!.recordedDays).toBe(3);
    expect(perDay(r.rows[0]!.milkMl, r.rows[0]!)).toBe(43.3);
  });

  it("월별: 성장 기록은 따로 모은다", () => {
    const r = buildReport(records, "month", now);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]!.milkMl).toBe(190);
    expect(r.growth).toEqual([{ date: "2026-12-13", height: null, weight: 3.4, head: null }]);
  });

  it("사이의 빈 날은 0 으로 남긴다", () => {
    const r = buildReport(records, "day", now);
    expect(r.rows).toHaveLength(20);
    expect(r.rows.find((x) => x.label.startsWith("12/17"))!.recordedDays).toBe(0);
  });

  it("읽어 올 시작 시각", () => {
    expect(reportSince("month", now)).toEqual(new Date(2026, 0, 1));
    expect(reportSince("day", now)).toEqual(new Date(2026, 10, 20));
  });
});

describe("reportToText", () => {
  it("숫자만 담고 메모·이름은 넣지 않는다", () => {
    const text = reportToText(buildReport(records, "week", now), { now, birthDate: "2026-12-01" });
    expect(text).toContain("생후 19일");
    expect(text).toContain("| 12/14~12/20 | 3일 | 1회 19분 |");
    expect(text).not.toContain("비밀 메모");
    expect(text).not.toContain("2026-12-01");
  });

  it("기록이 없으면 없다고 적는다", () => {
    expect(reportToText(buildReport([], "day", now), { now })).toContain("기록이 없습니다");
  });
});

describe("dailyLog", () => {
  it("날짜 순으로 한 건씩 적고, 지운 기록·메모는 뺀다", () => {
    const sick = { type: "health", temp: 36.8, symptom: "비밀증상", hospital: "비밀병원", at: at(12, 20, 9) };
    const log = dailyLog([...records, sick], { now });
    expect(log.text).toContain("## 2026-12-20 (일)");
    expect(log.text).toContain("- 12:00 직수 19분");
    expect(log.text).toContain("- 13:00 유축모유 40mL");
    expect(log.text).toContain("- 09:00 체온 36.8℃");
    expect(log.text).not.toMatch(/500mL|비밀/);
    expect(log.text.indexOf("2026-12-01")).toBeLessThan(log.text.indexOf("## 2026-12-20"));
  });

  it("고른 날짜만 담는다", () => {
    const log = dailyLog(records, { from: "2026-12-19", to: "2026-12-19", now });
    expect(log.days).toBe(1);
    expect(log.text).toContain("분유 90mL");
    expect(log.text).not.toContain("직수 19분");
  });
});
