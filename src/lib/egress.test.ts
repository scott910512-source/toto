import { describe, it, expect } from "vitest";
import { classifyStorageUrl, estimateBytes, egressView, EGRESS_FREE, THUMB_EST, ORIGINAL_EST } from "./egress";

const S = "https://cuxcxzqfcnofmuusxsvo.supabase.co/storage/v1/object/sign/family-media/";
describe("classifyStorageUrl", () => {
  it("썸네일 · 미리보기 · 원본", () => {
    expect(classifyStorageUrl(S + "fam/a_t.jpg?token=x")).toEqual({ kind: "thumb", path: "fam/a_t.jpg" });
    expect(classifyStorageUrl(S + "fam/a_p.jpg?token=x")!.kind).toBe("preview");
    expect(classifyStorageUrl(S + "fam/a.mp4?token=x")).toEqual({ kind: "original", path: "fam/a.mp4" });
  });
  it("한글 경로는 풀어서", () => expect(classifyStorageUrl(S + "fam/%EB%98%90.jpg")!.path).toBe("fam/또.jpg"));
  it("Supabase 저장소가 아니면 null", () => {
    expect(classifyStorageUrl("https://desktop-x.ts.net/files/a.jpg")).toBeNull();
    expect(classifyStorageUrl("https://cuxcxzqfcnofmuusxsvo.supabase.co/rest/v1/media")).toBeNull();
    expect(classifyStorageUrl("엉터리")).toBeNull();
  });
});

describe("estimateBytes", () => {
  it("알면 그 크기, 모르면 종류별 추정", () => {
    expect(estimateBytes("original", 1234)).toBe(1234);
    expect(estimateBytes("original", null)).toBe(ORIGINAL_EST);
    expect(estimateBytes("thumb", 0)).toBe(THUMB_EST);
  });
});

describe("egressView — 청구 주기 12/20 ~ 1/19", () => {
  it("주기 3일째 1.5GB → 30%, 이 속도면 넘친다(watch)", () => {
    const v = egressView(1.5 * 1024 ** 3, "2026-12-20", "2026-12-22")!;
    expect(v.day).toBe(3); expect(v.days).toBe(31);
    expect(v.pct).toBe(30);
    expect(v.projectedPct).toBeGreaterThan(100);
    expect(v.level).toBe("watch");
    expect(v.cycleEnd).toBe("2027-01-19");
  });
  it("80% 넘으면 warn, 100% 넘으면 over", () => {
    expect(egressView(EGRESS_FREE * 0.85, "2026-12-20", "2027-01-18")!.level).toBe("warn");
    expect(egressView(EGRESS_FREE * 1.01, "2026-12-20", "2027-01-18")!.level).toBe("over");
  });
  it("천천히 쓰면 ok", () => expect(egressView(100 * 1024 ** 2, "2026-12-20", "2027-01-10")!.level).toBe("ok"));
  it("날짜가 이상하면 null", () => expect(egressView(1, "", "2026-12-22")).toBeNull());
});
