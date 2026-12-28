import { readdirSync } from "node:fs";
import { describe, it, expect } from "vitest";
import * as S from "./stickers";

describe("스티커 목록", () => {
  it("목록과 그림 파일이 꼭 맞고, 아기 얼굴·이름 그림은 앱(공개 저장소)에 없다", () => {
    const files = readdirSync("vendor/stickers").map((f) => f.replace(/\.webp$/, "")).sort();
    expect(files).toEqual(S.STICKERS.map((s) => s.key).sort());
    expect(files.filter((f) => /yugeon|ttotto/.test(f))).toEqual([]);
    expect(new Set(S.STICKERS.map((s) => s.cat + s.label)).size).toBe(S.STICKERS.length);
  });
  it("앱에 든 스티커는 122개이고 이름이 겹치지 않는다", () => {
    expect(S.STICKERS.length).toBe(122);
    expect(new Set(S.STICKERS.map((s) => s.key)).size).toBe(122);
  });
  it("모든 스티커가 아는 묶음에 속한다", () => {
    const cats = new Set(S.STICKER_CATS.map((c) => c.id));
    for (const s of S.STICKERS) expect(cats.has(s.cat)).toBe(true);
  });
  it("주소는 앱에 든 것만 만든다", () => {
    expect(S.stickerSrc("heart")).toBe("vendor/stickers/heart.webp");
    expect(S.stickerSrc("heart", "9.27")).toBe("vendor/stickers/heart.webp?v=9.27");
    expect(S.stickerSrc("fam:smile")).toBeNull();
    expect(S.stickerSrc("../x")).toBeNull();
  });
  it("저장할 수 있는 이름인지 가린다", () => {
    expect(S.isStickerKey("horse_smile")).toBe(true);
    expect(S.isStickerKey("fam:baby_smile")).toBe(true);
    expect(S.isStickerKey("fam:Bad Name")).toBe(false);
    expect(S.isStickerKey("nope")).toBe(false);
    expect(S.isStickerKey(null)).toBe(false);
  });
  it("이름표를 찾는다", () => {
    expect(S.stickerLabel("carrot")).toBe("당근");
    expect(S.stickerLabel("fam:smile", [{ key: "smile", label: "방긋" }])).toBe("방긋");
    expect(S.stickerLabel("fam:none")).toBe("스티커");
  });
});

describe("사진 칸 계산", () => {
  it("가로 사진은 위아래가 남는다", () => {
    expect(S.containBox(400, 400, 2)).toEqual({ left: 0, top: 100, width: 400, height: 200 });
  });
  it("세로 사진은 좌우가 남는다", () => {
    expect(S.containBox(400, 400, 0.5)).toEqual({ left: 100, top: 0, width: 200, height: 400 });
  });
  it("크기를 모르면 null", () => {
    expect(S.containBox(0, 400, 1)).toBeNull();
    expect(S.containBox(400, 400, NaN)).toBeNull();
  });
  it("화면 좌표를 사진 비율로 바꾸고 사진 밖으로 못 나간다", () => {
    const box = { left: 0, top: 100, width: 400, height: 200 };
    expect(S.pointToFrac(200, 200, box)).toEqual({ x: 0.5, y: 0.5 });
    expect(S.pointToFrac(-50, 50, box)).toEqual({ x: 0, y: 0 });
    expect(S.pointToFrac(999, 999, box)).toEqual({ x: 1, y: 1 });
  });
  it("스티커 크기는 사진 짧은 변 기준이고 범위를 지킨다", () => {
    const box = { left: 0, top: 0, width: 400, height: 200 };
    expect(S.stickerPx(0.25, box)).toBe(50);
    expect(S.clampSize(5)).toBe(S.SIZE_MAX);
    expect(S.clampSize(0)).toBe(S.SIZE_MIN);
    expect(S.clampSize("x")).toBe(S.SIZE_DEFAULT);
  });
});

describe("각도", () => {
  it("-180~180 도 안에 두고, 이상한 값은 똑바로", () => {
    expect([S.clampRot(45), S.clampRot("-30"), S.clampRot(999), S.clampRot(-999), S.clampRot(NaN), S.clampRot(null)]).toEqual([45, -30, 180, -180, 0, 0]);
  });
});
describe("개수 제한", () => {
  const row = (user_id: string) => ({ user_id });
  it("한 사람 3개까지", () => {
    expect(S.STICKER_LIMIT).toBe(3);
    expect(S.canAddSticker([row("a"), row("a")], "a")).toBe("ok");
    expect(S.canAddSticker([row("a"), row("a"), row("a")], "a")).toBe("limit");
  });
  it("엄마·아빠는 3개를 넘겨도 되지만, 사진 한 장 30개는 그대로", () => {
    expect(S.canAddSticker(Array.from({ length: 12 }, () => row("a")), "a", true)).toBe("ok");
    expect(S.canAddSticker(Array.from({ length: S.STICKER_TOTAL_MAX }, () => row("a")), "a", true)).toBe("full");
  });
  it("네모 썸네일에서도 사진의 같은 곳에 놓인다", () => {
    const at = (x: number, y: number, r: number) => { const c = S.coverSpot({ x, y, size: 0.2 }, r); return [c.x, c.y, c.size].map((v) => Math.round(v * 1000) / 1000); };
    expect(at(0.5, 0.5, 0.75)).toEqual([0.5, 0.5, 0.2]);
    expect(at(0.25, 0.5, 2)).toEqual([0, 0.5, 0.2]);        // 가로 사진: 왼쪽 1/4 이 썸네일의 왼쪽 끝
    expect(at(0.5, 0.875, 0.75)).toEqual([0.5, 1, 0.2]);    // 세로 사진: 아래쪽이 잘린다
    expect(at(0.3, 0.3, NaN)).toEqual([0.3, 0.3, 0.2]);
  });
  it("남이 붙인 것은 내 개수에 안 들어간다", () => {
    expect(S.canAddSticker([row("b"), row("b"), row("b")], "a")).toBe("ok");
    expect(S.mineCount([row("b"), row("a")], "a")).toBe(1);
    expect(S.mineCount([row("a")], null)).toBe(0);
  });
  it("사진 한 장 전체가 가득 차면 full", () => {
    const many = Array.from({ length: S.STICKER_TOTAL_MAX }, (_, i) => row("u" + i));
    expect(S.canAddSticker(many, "a")).toBe("full");
  });
  it("DB 가 막은 오류를 알아본다", () => {
    expect(S.isStickerLimitError({ code: "23514", message: "sticker_limit: 스티커는 3개까지" })).toBe(true);
    expect(S.isStickerFullError({ message: "sticker_full: 가득" })).toBe(true);
    expect(S.isStickerLimitError({ message: "다른 오류" })).toBe(false);
    expect(S.isNoStickerTable({ code: "PGRST205", message: "Could not find the table" })).toBe(true);
    expect(S.isNoStickerTable({ code: "42501", message: "permission denied" })).toBe(false);
  });
  it("결제 안내에 개수가 들어 있다", () => {
    expect(S.PAYWALL.title).toContain("결제가 필요합니다");
    expect(S.PAYWALL.message).toContain("3개까지");
  });
});

describe("DB 행 다듬기", () => {
  it("모르는 스티커·깨진 행을 버리고 값을 범위 안으로 넣는다", () => {
    const out = S.normalizeStickers([
      { id: "2", media_id: "m", user_id: "a", sticker: "heart", x: 2, y: -1, size: 9, rot: 999, created_at: "2026-12-27T02:00:00Z" },
      { id: "1", media_id: "m", user_id: "b", sticker: "fam:smile", x: "0.25", y: 0.75, size: 0.3, rot: 0, created_at: "2026-12-27T01:00:00Z" },
      { id: "3", media_id: "m", user_id: "a", sticker: "unknown_one", x: 0.5, y: 0.5, size: 0.2 },
      null,
      { sticker: "heart" },
    ]);
    expect(out.map((s) => s.id)).toEqual(["1", "2"]);
    expect(out[0]).toMatchObject({ x: 0.25, y: 0.75, size: 0.3, sticker: "fam:smile" });
    expect(out[1]).toMatchObject({ x: 1, y: 0, size: S.SIZE_MAX, rot: 180 });
  });
  it("배열이 아니면 빈 목록", () => {
    expect(S.normalizeStickers(null)).toEqual([]);
  });
});

describe("가족 스티커", () => {
  it("파일 이름에서 스티커 이름을 만든다", () => {
    expect(S.packKeyFromName("Baby Smile-01.PNG")).toBe("baby_smile_01");
    expect(S.packKeyFromName("말랑.png")).toBe("sticker");
    expect(S.packKeyFromName("a".repeat(80) + ".webp").length).toBe(40);
  });
  it("자료 주소는 허용한 형식만 만든다", () => {
    expect(S.packDataUrl("image/webp", "AAAA")).toBe("data:image/webp;base64,AAAA");
    expect(S.packDataUrl("image/svg+xml", "AAAA")).toBeNull();
    expect(S.packDataUrl("image/png", "<script>")).toBeNull();
    expect(S.packDataUrl("image/png", "A".repeat(S.PACK_DATA_MAX + 1))).toBeNull();
  });
  it("새 스티커 자리는 돌아가며 정해진다", () => {
    expect(S.nextSpot(0)).toEqual({ x: 0.5, y: 0.5 });
    expect(S.nextSpot(1)).not.toEqual(S.nextSpot(0));
    expect(S.nextSpot(7)).toEqual(S.nextSpot(0));
  });
});
