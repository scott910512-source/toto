import { describe, it, expect } from "vitest";
import { secondRange, looksSame, findDup, extraCopies } from "./dedupe";

const T = "2026-12-08T06:20:15.000Z";

describe("dedupe", () => {
  it("찾을 범위는 그 초의 시작부터 1초", () => {
    expect(secondRange("2026-12-08T06:20:15.734Z")).toEqual({ from: "2026-12-08T06:20:15.000Z", to: "2026-12-08T06:20:16.000Z" });
    expect(secondRange(null)).toBeNull();
    expect(secondRange("not a date")).toBeNull();
  });
  it("같은 초 · 같은 비율이면 같은 사진 (줄여서 저장된 크기도)", () => {
    expect(looksSame({ takenAt: T, width: 4032, height: 3024 }, { takenAt: "2026-12-08T06:20:15.600Z", width: 4096, height: 3072 })).toBe(true);
  });
  it("다른 초면 다른 사진", () => {
    expect(looksSame({ takenAt: T, width: 4032, height: 3024 }, { takenAt: "2026-12-08T06:20:16.000Z", width: 4032, height: 3024 })).toBe(false);
  });
  it("같은 초라도 세로·가로가 다르면 다른 사진", () => {
    expect(looksSame({ takenAt: T, width: 4032, height: 3024 }, { takenAt: T, width: 3024, height: 4032 })).toBe(false);
  });
  it("크기를 모르면 시각만으로 본다 · 시각이 없으면 판단 안 함", () => {
    expect(looksSame({ takenAt: T }, { takenAt: T, width: 10, height: 20 })).toBe(true);
    expect(looksSame({ takenAt: null, width: 1, height: 1 }, { takenAt: null, width: 1, height: 1 })).toBe(false);
  });
  it("있는 것 중 같은 사진의 id", () => {
    const rows = [{ id: "a", takenAt: "2026-12-08T06:20:14Z", width: 4, height: 3 }, { id: "b", takenAt: T, width: 4, height: 3 }];
    expect(findDup({ takenAt: new Date(T), width: 400, height: 300 }, rows)).toBe("b");
    expect(findDup({ takenAt: "2026-12-09T00:00:00Z" }, rows)).toBeNull();
    expect(findDup({ takenAt: T }, null)).toBeNull();
  });
});

describe("extraCopies — 두 번 올라간 것 정리", () => {
  const row = (id: string, up: number, o = {}) => ({ id, type: "image", bytes: 1781690, width: 3024, height: 4032, takenAt: "2026-12-24T05:17:00Z", createdAt: `2026-12-24T0${up}:00:00Z`, vis: "public", ...o });
  const ids = (xs: Array<{ id: string }>) => xs.map((x) => x.id);
  const none = () => false;
  it("먼저 올린 것을 남기고 나머지를 고른다", () => {
    expect(ids(extraCopies([row("c", 9), row("a", 6), row("b", 8)], none))).toEqual(["b", "c"]);
  });
  it("댓글·좋아요가 있는 것은 늦게 올렸어도 남긴다 · 둘 다 있으면 둘 다 둔다", () => {
    expect(ids(extraCopies([row("a", 6), row("b", 8)], (x) => x.id === "b"))).toEqual(["a"]);
    expect(extraCopies([row("a", 6), row("b", 8)], () => true)).toEqual([]);
  });
  it("같은 분에 연달아 찍은 다른 사진은 건드리지 않는다", () => {
    expect(extraCopies([row("a", 6), row("b", 6, { bytes: 1672548 })], none)).toEqual([]);
    expect(extraCopies([row("a", 6), row("b", 6, { takenAt: "2026-12-24T05:18:00Z" })], none)).toEqual([]);
    expect(extraCopies([row("a", 6), row("b", 6, { type: "video" })], none)).toEqual([]);
  });
  it("보이는 범위가 다르거나 · 크기를 모르거나 · 아주 작으면 그대로 둔다", () => {
    expect(extraCopies([row("a", 6), row("b", 8, { vis: "parents" })], none)).toEqual([]);
    expect(extraCopies([row("a", 6, { bytes: null }), row("b", 8, { bytes: null })], none)).toEqual([]);
    expect(extraCopies([row("a", 6, { bytes: 900 }), row("b", 8, { bytes: 900 })], none)).toEqual([]);
  });
});
