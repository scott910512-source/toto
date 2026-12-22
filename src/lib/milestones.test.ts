import { describe, it, expect } from "vitest";
import { milestoneDates, milestoneNow, dayCount } from "./milestones";

describe("기념일 날짜 — 또또 (2026-12-08 생)", () => {
  const m = Object.fromEntries(milestoneDates("2026-12-08").map((x) => [x.key, x.date]));
  it("한 달 = 다음 달 같은 날", () => expect(m.m1).toBe("2027-01-08"));
  it("50일 = 생일 + 49일 (태어난 날이 1일째)", () => expect(m.d50).toBe("2027-01-26"));
  it("100일 = 생일 + 99일", () => expect(m.d100).toBe("2027-03-17"));
  it("6개월 · 첫 돌 · 두 돌", () => {
    expect(m.m6).toBe("2027-06-08");
    expect(m.y1).toBe("2027-12-08");
    expect(m.y2).toBe("2028-12-08");
  });
  it("날짜 순서대로", () => {
    const ds = milestoneDates("2026-12-08").map((x) => x.date);
    expect([...ds].sort()).toEqual(ds);
  });
  it("1월 31일생의 한 달은 2월 마지막 날", () => {
    expect(milestoneDates("2027-01-31").find((x) => x.key === "m1")!.date).toBe("2027-02-28");
  });
  it("생일이 없으면 빈 목록", () => expect(milestoneDates("")).toEqual([]));
});

describe("milestoneNow", () => {
  it("평소엔 다음 기념일까지 D-n", () => {
    const r = milestoneNow("2026-12-08", "2026-12-22");
    expect(r.current).toBeNull();
    expect(r.next!.label).toBe("한 달");
    expect(r.dLeft).toBe(17);
  });
  it("기념일 당일부터 3일 동안 축하", () => {
    expect(milestoneNow("2026-12-08", "2027-01-08").current!.label).toBe("한 달");
    expect(milestoneNow("2026-12-08", "2027-01-10").current!.label).toBe("한 달");
    expect(milestoneNow("2026-12-08", "2027-01-11").current).toBeNull();
  });
  it("100일 당일", () => {
    const r = milestoneNow("2026-12-08", "2027-03-17");
    expect(r.current!.label).toBe("100일");
    expect(r.next!.label).toBe("6개월");
  });
  it("몇째 날 — 태어난 날이 1일", () => {
    expect(dayCount("2026-12-08", "2026-12-08")).toBe(1);
    expect(dayCount("2026-12-08", "2027-03-17")).toBe(100);
  });
});
