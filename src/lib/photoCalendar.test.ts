import { describe, it, expect } from "vitest";
import { ageTag, daysOld, stampText, groupByDay, monthGrid, shiftMonth, photoDay } from "./photoCalendar";

const born = { name: "또또", birthDate: "2026-12-08", birthTime: "14:20", dueDate: "2026-12-14" };
const at = (s: string) => new Date(`${s}T10:30:00`);

describe("daysOld / ageTag", () => {
  it("태어난 날은 0일, 다음 날은 생후 1일", () => {
    expect(daysOld(born, at("2026-12-08"))).toBe(0);
    expect(ageTag(born, at("2026-12-08"))).toBe("태어난 날");
    expect(ageTag(born, at("2026-12-09"))).toBe("생후 1일");
  });
  it("출생 시각이 늦어도 그날 찍은 사진은 0일이다 (시각 무시, 날짜만)", () => {
    expect(daysOld(born, new Date("2026-12-08T01:00:00"))).toBe(0);
  });
  it("기념일은 이름으로", () => {
    expect(ageTag(born, at("2027-03-18"))).toBe("100일");
    expect(ageTag(born, at("2027-12-08"))).toBe("첫 돌");
  });
  it("출생 전 사진은 예정일 기준 D-", () => {
    expect(ageTag(born, at("2026-12-01"))).toBe("D-13");
    expect(ageTag({ dueDate: "2026-12-14" }, at("2026-12-14"))).toBe("D-DAY");
  });
  it("아기 정보가 없으면 빈 글자", () => {
    expect(ageTag({}, at("2026-12-09"))).toBe("");
    expect(ageTag(born, null)).toBe("");
    expect(ageTag({ birthDate: "2026-13-40" }, at("2026-12-09"))).toBe("");
  });
});

describe("stampText", () => {
  it("날짜 · 나이 · 이름 순", () => {
    expect(stampText(born, at("2026-12-09"))).toBe("2026.12.09 · 생후 1일 · 또또");
  });
  it("이름이 없으면 빼고, 날짜가 없으면 빈 글자", () => {
    expect(stampText({ birthDate: "2026-12-08" }, at("2026-12-09"))).toBe("2026.12.09 · 생후 1일");
    expect(stampText(born, undefined)).toBe("");
  });
});

describe("groupByDay", () => {
  it("촬영 시각을 우선하고, 없으면 올린 시각으로 묶는다", () => {
    const ps = [
      { id: "a", takenAt: at("2026-12-09"), createdAt: at("2026-12-10") },
      { id: "b", createdAt: at("2026-12-09") },
      { id: "c", takenAt: at("2026-12-10") },
      { id: "d" },                                   // 날짜 없음 → 제외
    ];
    const g = groupByDay(ps);
    expect([...g.keys()].sort()).toEqual(["2026-12-09", "2026-12-10"]);
    expect(g.get("2026-12-09")!.map((p) => p.id)).toEqual(["a", "b"]);
    expect(photoDay(ps[3]!)).toBe("");
  });
});

describe("monthGrid", () => {
  it("2026년 12월은 화요일에 시작해 5주", () => {
    const g = monthGrid(2026, 12);
    expect(g.length).toBe(5);
    expect(g[0]!.slice(0, 2)).toEqual([null, null]);        // 일·월 빈칸
    expect(g[0]![2]!.getDate()).toBe(1);
    expect(g[4]![4]!.getDate()).toBe(31);
    expect(g[4]![5]).toBeNull();
    g.forEach((w) => expect(w.length).toBe(7));
  });
  it("2월 윤년도 맞다", () => {
    const g = monthGrid(2028, 2);
    const days = g.flat().filter(Boolean) as Date[];
    expect(days.length).toBe(29);
  });
});

describe("shiftMonth", () => {
  it("해를 넘긴다", () => {
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2027, 1, -1)).toEqual({ year: 2026, month: 12 });
  });
});
