import { describe, it, expect } from "vitest";
import { readPinned, togglePinned, tabsToShow, REC_TABS_KEY } from "./recordTabs";

const ALL = ["feeding", "sleep", "diaper", "pump", "solid", "med", "growth", "health", "milestone", "prenatal"];

describe("recordTabs", () => {
  it("출산 전/후 저장 키가 다르다", () => {
    expect(REC_TABS_KEY(true)).not.toBe(REC_TABS_KEY(false));
  });
  it("저장값이 없거나 깨졌으면 기본값", () => {
    expect(readPinned(null, ["feeding", "sleep"], ALL)).toEqual(["feeding", "sleep"]);
    expect(readPinned("{oops", ["feeding"], ALL)).toEqual(["feeding"]);
    expect(readPinned("[]", ["diaper"], ALL)).toEqual(["diaper"]);
  });
  it("저장값은 종류 목록 순서로, 모르는 id·중복·권한 없는 것은 뺀다", () => {
    expect(readPinned(JSON.stringify(["growth", "feeding", "bogus", "feeding", "activity"]), ["sleep"], ALL)).toEqual(["feeding", "growth"]);
  });
  it("기본값마저 못 쓰면 첫 종류 하나", () => {
    expect(readPinned(null, ["activity"], ALL)).toEqual(["feeding"]);
  });
  it("넣기·빼기 — 순서 유지, 마지막 하나는 못 뺀다", () => {
    expect(togglePinned(["feeding", "diaper"], "sleep", ALL)).toEqual(["feeding", "sleep", "diaper"]);
    expect(togglePinned(["feeding", "sleep"], "feeding", ALL)).toEqual(["sleep"]);
    expect(togglePinned(["sleep"], "sleep", ALL)).toEqual(["sleep"]);
    expect(togglePinned(["sleep"], "activity", ALL)).toEqual(["sleep"]);
  });
  it("고르지 않은 걸 열어 두면 잠깐 끝에 붙는다", () => {
    expect(tabsToShow(["feeding", "sleep"], "growth")).toEqual(["feeding", "sleep", "growth"]);
    expect(tabsToShow(["feeding", "sleep"], "sleep")).toEqual(["feeding", "sleep"]);
  });
});
