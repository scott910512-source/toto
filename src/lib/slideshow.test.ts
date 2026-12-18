import { describe, it, expect } from "vitest";
import { filterSlides, peopleIn, rangeBounds, readSlideOpts, DEFAULT_SLIDE_OPTS } from "./slideshow";

const NOW = new Date(2026, 11, 18, 12, 0, 0);
const at = (d: number) => new Date(2026, 11, d, 9, 0, 0).toISOString();
const L = [
  { id: "a", takenAt: at(18), people: ["엄마", "아빠"], type: "image" },
  { id: "b", takenAt: at(15), people: ["할머니"], type: "image" },
  { id: "c", takenAt: at(8), people: ["엄마"], type: "video" },
  { id: "d", takenAt: new Date(2026, 10, 30).toISOString(), people: [], type: "image" },
  { id: "e", takenAt: null, createdAt: at(17), people: null, type: "image" },
];
const ids = (l: Array<{ id: string }>) => l.map((x) => x.id);

describe("slideshow", () => {
  it("기본: 전체 기간 · 모든 사람 · 사진만", () => {
    expect(ids(filterSlides(L, DEFAULT_SLIDE_OPTS, NOW))).toEqual(["a", "b", "d", "e"]);
  });
  it("영상 포함", () => {
    expect(ids(filterSlides(L, { ...DEFAULT_SLIDE_OPTS, kind: "all" }, NOW))).toEqual(["a", "b", "c", "d", "e"]);
  });
  it("최근 7일 · 이번 달 (찍은 시각이 없으면 올린 시각)", () => {
    expect(ids(filterSlides(L, { ...DEFAULT_SLIDE_OPTS, range: "7d", kind: "all" }, NOW))).toEqual(["a", "b", "e"]);
    expect(ids(filterSlides(L, { ...DEFAULT_SLIDE_OPTS, range: "month", kind: "all" }, NOW))).toEqual(["a", "b", "c", "e"]);
  });
  it("직접 고르기는 끝 날짜 하루 끝까지 포함", () => {
    const o = { ...DEFAULT_SLIDE_OPTS, range: "custom" as const, from: "2026-12-08", to: "2026-12-15", kind: "all" as const };
    expect(ids(filterSlides(L, o, NOW))).toEqual(["b", "c"]);
    expect(rangeBounds({ ...o, from: null, to: null }, NOW)).toEqual({ from: null, to: null });
  });
  it("함께한 사람 — 고른 사람 중 한 명이라도 있으면", () => {
    expect(ids(filterSlides(L, { ...DEFAULT_SLIDE_OPTS, people: ["엄마"], kind: "all" }, NOW))).toEqual(["a", "c"]);
    expect(ids(filterSlides(L, { ...DEFAULT_SLIDE_OPTS, people: ["아빠", "할머니"] }, NOW))).toEqual(["a", "b"]);
  });
  it("사람 목록은 많이 나온 순", () => {
    expect(peopleIn(L)).toEqual(["엄마", "아빠", "할머니"]);
  });
  it("저장된 설정이 깨졌으면 기본값", () => {
    expect(readSlideOpts(null)).toEqual(DEFAULT_SLIDE_OPTS);
    expect(readSlideOpts({ range: "x", kind: "z", people: [1, "엄마"], from: "bad" })).toEqual({ ...DEFAULT_SLIDE_OPTS, people: ["엄마"] });
  });
});
