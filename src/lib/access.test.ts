import { describe, it, expect } from "vitest";
import { accessSummary, timeAgo, kstDay, ACCESS_HIDDEN } from "./access";
import { newMedals } from "./medals";

const NOW = new Date("2026-12-21T12:00:00+09:00");

describe("timeAgo — 마지막 접속", () => {
  it.each([
    ["2026-12-21T11:59:30+09:00", "방금"],
    ["2026-12-21T11:15:00+09:00", "45분 전"],
    ["2026-12-21T01:00:00+09:00", "11시간 전"],
    ["2026-12-20T23:30:00+09:00", "어제"],
    ["2026-12-17T09:00:00+09:00", "4일 전"],
    ["2026-12-01T09:00:00+09:00", "12월 1일"],
  ])("%s → %s", (at, want) => expect(timeAgo(at, NOW)).toBe(want));
  it("없거나 이상하면 -", () => {
    expect(timeAgo(null, NOW)).toBe("-");
    expect(timeAgo("x", NOW)).toBe("-");
  });
  it("한국 날짜로 센다", () => expect(kstDay(new Date("2026-12-20T16:00:00Z"))).toBe("2026-12-21"));
});

describe("accessSummary — 오늘·이번 주", () => {
  const s = accessSummary([
    { uid: "a", name: "할머니", loginDays: ["2026-12-21", "2026-12-19", "2026-12-01"], lastLogin: "2026-12-21T08:00:00+09:00" },
    { uid: "b", name: "이모", loginDays: ["2026-12-16"], lastLogin: "2026-12-16T08:00:00+09:00" },
    { uid: "c", name: "삼촌", loginDays: ["2026-12-14"], lastLogin: "2026-12-14T08:00:00+09:00" },
    { uid: "d", name: "새가족" },
  ], NOW);
  it("최근 접속 순, 기록 없는 사람은 맨 아래", () => expect(s.rows.map((r) => r.name)).toEqual(["할머니", "이모", "삼촌", "새가족"]));
  it("오늘 1명 · 이번 주(7일) 2명", () => {
    expect(s.todayCount).toBe(1);
    expect(s.weekCount).toBe(2);
  });
  it("7일 막대: 6일 전 → 오늘", () => {
    expect(s.rows[0]!.week).toEqual([false, false, false, false, true, false, true]);
    expect(s.rows[0]!.weekDays).toBe(2);
    expect(s.rows[0]!.totalDays).toBe(3);
    expect(s.rows[1]!.week[1]).toBe(true);     // 12/16 = 5일 전
  });
});

describe("newMedals — 아직 축하 안 한 메달", () => {
  const u = { loginDays: ["1", "2", "3"], letterCount: 1 };
  it("처음이면 딴 메달 모두", () => expect(newMedals(u, null).map((m) => m.id)).toEqual(["login3", "letter1"]));
  it("본 것은 빼고", () => expect(newMedals(u, ["login3"]).map((m) => m.id)).toEqual(["letter1"]));
  it("다 봤으면 없음", () => expect(newMedals(u, ["login3", "letter1"])).toEqual([]));
});

describe("accessSummary — 점검용 계정", () => {
  it("목록에도 오늘·이번 주 인원에도 안 들어간다", () => {
    const at = "2026-12-21T08:00:00+09:00";
    const s = accessSummary([
      { uid: "a", name: "할머니", loginDays: ["2026-12-21"], lastLogin: at },
      ...[...ACCESS_HIDDEN].map((uid) => ({ uid, name: "Test", loginDays: ["2026-12-21"], lastLogin: at })),
    ], NOW);
    expect(s.rows.map((r) => r.uid)).toEqual(["a"]);
    expect([s.todayCount, s.weekCount]).toEqual([1, 1]);
  });
});
