import { describe, it, expect } from "vitest";
import { secondRange, looksSame, findDup } from "./dedupe";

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
