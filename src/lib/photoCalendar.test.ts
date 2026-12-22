import { describe, it, expect } from "vitest";
import { milestoneDates } from "./milestones";
import { ageTag, daysOld, stampText, groupByDay, monthGrid, shiftMonth, photoDay, dayTitle, daySections } from "./photoCalendar";

const born = { name: "또또", birthDate: "2026-12-08", birthTime: "14:20", dueDate: "2026-12-14" };
const at = (s: string) => new Date(`${s}T10:30:00`);

describe("daysOld / ageTag", () => {
  it("태어난 날은 1일, 다음 날은 생후 2일", () => {
    expect(daysOld(born, at("2026-12-08"))).toBe(1);
    expect(ageTag(born, at("2026-12-08"))).toBe("태어난 날");
    expect(ageTag(born, at("2026-12-09"))).toBe("생후 2일");
    expect(ageTag(born, at("2026-12-22"))).toBe("생후 15일");
  });
  it("출생 시각이 늦어도 그날 찍은 사진은 1일이다 (시각 무시, 날짜만)", () => {
    expect(daysOld(born, new Date("2026-12-08T01:00:00"))).toBe(1);
  });
  it("기념일은 이름으로", () => {
    expect(ageTag(born, at("2027-03-17"))).toBe("100일");
    expect(ageTag(born, at("2027-12-08"))).toBe("첫 돌");
    expect(ageTag(born, at("2028-12-08"))).toBe("두 돌");      // 2028 은 윤년
    // 기념일 카드(milestoneDates)와 같은 날이다
    for (const m of milestoneDates(born.birthDate).filter((x) => ["d100", "d200", "y1", "y2"].includes(x.key)))
      expect(ageTag(born, at(m.date))).toBe(m.label);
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
    expect(stampText(born, at("2026-12-09"))).toBe("2026.12.09 · 생후 2일 · 또또");
  });
  it("이름이 없으면 빼고, 날짜가 없으면 빈 글자", () => {
    expect(stampText({ birthDate: "2026-12-08" }, at("2026-12-09"))).toBe("2026.12.09 · 생후 2일");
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

describe("dayTitle / daySections", () => {
  const now = new Date("2026-12-10T09:00:00");
  it("날짜·요일·생후 N일", () => {
    expect(dayTitle(born, "2026-12-09", now)).toBe("12월 9일 (수) · 생후 2일");
    expect(dayTitle(born, "2026-12-08", now)).toBe("12월 8일 (화) · 태어난 날");
    expect(dayTitle({}, "2026-12-09", now)).toBe("12월 9일 (수)");
    expect(dayTitle(born, "2027-03-17", now)).toBe("2027년 3월 17일 (수) · 100일");
    expect(dayTitle(born, "", now)).toBe("날짜 없음");
  });
  it("같은 날끼리 묶고 원래 위치를 기억한다", () => {
    const list = [
      { id: "a", takenAt: "2026-12-09T10:00:00" },
      { id: "b", takenAt: "2026-12-09T08:00:00" },
      { id: "c", takenAt: "2026-12-08T20:00:00" },
    ];
    const s = daySections(list);
    expect(s.map((x) => [x.key, x.items.map((it) => `${it.p.id}${it.i}`)])).toEqual([
      ["2026-12-09", ["a0", "b1"]],
      ["2026-12-08", ["c2"]],
    ]);
    expect(daySections([])).toEqual([]);
  });
});
