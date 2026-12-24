import { describe, it, expect } from "vitest";
import {
  isParent, isMissingFunction, albumReadyFrom, albumVersionFrom, visOptions, defaultVis, visForDb,
  mediaKindOf, checkMediaLimits, fmtDuration, durationForDb, isDuplicateKey, newMediaId,
  normalizeTag, cleanTags, PRESET_TAGS, isVideo, filterByKind, cleanMediaIds, pickLinked,
  inviteFromSearch, inviteLink, stripInvite, inviteExpiryText, parseInviteInfo,
  groupSqlChunks, sqlDoneKey, MIB, ALBUM_ACCEPT,
} from "./album";

describe("isParent", () => {
  it("DB 역할 admin·parent 만 부모", () => {
    expect(isParent({ roleDb: "admin" })).toBe(true);
    expect(isParent({ roleDb: "parent", role: "member" })).toBe(true);
    expect(isParent({ roleDb: "family", role: "member" })).toBe(false);
    expect(isParent({ roleDb: "gallery_only", role: "viewer" })).toBe(false);
  });
  it("roleDb 가 없으면 화면 이름으로", () => {
    expect(isParent({ role: "member" })).toBe(true);
    expect(isParent({ role: "admin" })).toBe(true);
    expect(isParent({ role: "viewer" })).toBe(false);
  });
  it("승인 전·차단·없음은 아니다, isAdmin 이면 언제나", () => {
    expect(isParent({ roleDb: "parent", approved: false })).toBe(false);
    expect(isParent({ roleDb: "admin", disabled: true })).toBe(false);
    expect(isParent(null)).toBe(false);
    expect(isParent(null, true)).toBe(true);
  });
});

describe("albumReadyFrom", () => {
  it("함수 없음·오류는 준비 안 됨", () => {
    const miss = { code: "PGRST202", message: "Could not find the function public.album_features" };
    expect(isMissingFunction(miss)).toBe(true);
    expect(isMissingFunction({ message: "function x() does not exist" })).toBe(true);
    expect(isMissingFunction({ message: "permission denied" })).toBe(false);
    expect(isMissingFunction(null)).toBe(false);
    expect(albumReadyFrom({ error: miss })).toBe(false);
    expect(albumReadyFrom({ data: { version: 6 }, error: { message: "x" } })).toBe(false);
    expect(albumReadyFrom(null)).toBe(false);
  });
  it("version 6 이상, 또는 참 값", () => {
    expect(albumReadyFrom({ data: { version: 6 } })).toBe(true);
    expect(albumReadyFrom({ data: { version: 7 } })).toBe(true);
    expect(albumReadyFrom({ data: { version: 5 } })).toBe(false);
    expect(albumReadyFrom({ data: true })).toBe(true);
    expect(albumReadyFrom({ data: false })).toBe(false);
    expect(albumReadyFrom({ data: null })).toBe(false);
  });
});

describe("공개 범위", () => {
  it("준비 전에는 예전 두 칩, 후에는 부모만이 첫째·기본", () => {
    expect(visOptions(false).map((o) => o.value)).toEqual(["public", "private"]);
    expect(visOptions(true).map((o) => o.value)).toEqual(["parents", "public", "private", "gift"]);
    expect(visOptions(true)[0]!.label).toContain("부모만");
    expect(defaultVis(true)).toBe("public");   // v8.6: 기본은 초대한 가족
    expect(defaultVis(false)).toBe("public");
  });
  it("준비 전엔 parents 를 public 으로 바꿔 보낸다", () => {
    expect(visForDb("parents", true)).toBe("parents");
    expect(visForDb("parents", false)).toBe("public");
    expect(visForDb("private", false)).toBe("private");
    expect(visForDb("gift", true)).toBe("gift");
    expect(visForDb("gift", false)).toBe("private");   // 넓히지 않는다
    expect(visForDb(undefined, true)).toBe("public");
    expect(visForDb("weird", true)).toBe("public");
  });
});

describe("파일 종류·제한", () => {
  it("mp4·mov 만 동영상, 나머지 동영상은 거절", () => {
    expect(ALBUM_ACCEPT).toBe("image/*,video/mp4,video/quicktime");
    expect(mediaKindOf({ type: "image/jpeg" })).toBe("image");
    expect(mediaKindOf({ type: "video/mp4" })).toBe("video");
    expect(mediaKindOf({ type: "video/quicktime" })).toBe("video");
    expect(mediaKindOf({ type: "video/webm" })).toBeNull();
    expect(mediaKindOf({ type: "", name: "a.MOV" })).toBe("video");
    expect(mediaKindOf({ type: "", name: "a.heic" })).toBe("image");
    expect(mediaKindOf({ type: "application/pdf" })).toBeNull();
  });
  it("사진 20MB, 영상 100MB·60초", () => {
    expect(checkMediaLimits({ kind: "image", bytes: 20 * MIB })).toBeNull();
    expect(checkMediaLimits({ kind: "image", bytes: 21 * MIB })).toMatch(/사진이 너무 커요.*20MB/);
    expect(checkMediaLimits({ kind: "video", bytes: 100 * MIB, durationSec: 60 })).toBeNull();
    expect(checkMediaLimits({ kind: "video", bytes: 101 * MIB })).toMatch(/영상이 너무 커요.*100MB/);
    expect(checkMediaLimits({ kind: "video", bytes: MIB, durationSec: 75 })).toMatch(/너무 길어요 \(1:15\)/);
    expect(checkMediaLimits({ kind: "video", bytes: MIB, durationSec: 60.4 })).toBeNull();
    expect(checkMediaLimits({ kind: null, bytes: 1 })).toMatch(/mp4·mov/);
  });
  it("길이 표시·DB 값", () => {
    expect(fmtDuration(0)).toBe("0:00");
    expect(fmtDuration(9.6)).toBe("0:10");
    expect(fmtDuration(75)).toBe("1:15");
    expect(fmtDuration("x")).toBe("");
    expect(fmtDuration(-1)).toBe("");
    expect(durationForDb(12.345)).toBe(12.3);
    expect(durationForDb(90)).toBe(61);
    expect(durationForDb(0)).toBeNull();
    expect(durationForDb(NaN)).toBeNull();
  });
});

describe("중복 방지", () => {
  it("23505 / duplicate key 는 이미 올라간 것", () => {
    expect(isDuplicateKey({ code: "23505" })).toBe(true);
    expect(isDuplicateKey({ message: 'duplicate key value violates unique constraint "media_pkey"' })).toBe(true);
    expect(isDuplicateKey({ code: "42501" })).toBe(false);
    expect(isDuplicateKey(null)).toBe(false);
  });
  it("id 는 uuid 모양", () => {
    expect(newMediaId(() => "fixed")).toBe("fixed");
    expect(newMediaId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe("태그", () => {
  it("정리·중복 제거·10개", () => {
    expect(PRESET_TAGS).toContain("첫 목욕");
    expect(normalizeTag("  ##첫   외출 ")).toBe("첫 외출");
    expect(normalizeTag("x".repeat(30))).toHaveLength(20);
    expect(cleanTags(["첫 목욕", "#첫 목욕", "", null, "a"])).toEqual(["첫 목욕", "a"]);
    expect(cleanTags(Array.from({ length: 15 }, (_, i) => `t${i}`))).toHaveLength(10);
    expect(cleanTags("not array")).toEqual([]);
  });
});

describe("사진/영상 거르기", () => {
  const list = [{ id: "a", type: "image" }, { id: "b", type: "video" }, { id: "c" }];
  it("종류별", () => {
    expect(isVideo(list[1])).toBe(true);
    expect(isVideo(null)).toBe(false);
    expect(filterByKind(list, "all")).toHaveLength(3);
    expect(filterByKind(list, "video").map((p) => p.id)).toEqual(["b"]);
    expect(filterByKind(list, "image").map((p) => p.id)).toEqual(["a", "c"]);
  });
});

describe("성장 기록 사진 연결", () => {
  it("mediaIds 정리", () => {
    expect(cleanMediaIds(["a", "a", 3, "", "b"])).toEqual(["a", "b"]);
    expect(cleanMediaIds(Array.from({ length: 30 }, (_, i) => `m${i}`))).toHaveLength(20);
    expect(cleanMediaIds(null)).toEqual([]);
  });
  it("못 보는 사진(조회 안 된 것)은 빠지고 순서는 연결 순서", () => {
    const rows = [{ id: "c" }, { id: "a" }];
    expect(pickLinked(["a", "b", "c"], rows).map((r) => r.id)).toEqual(["a", "c"]);
    expect(pickLinked(undefined, rows)).toEqual([]);
  });
});

describe("초대", () => {
  it("?invite= 는 4~12자 영문 대문자·숫자만", () => {
    expect(inviteFromSearch("?invite=abcd12")).toBe("ABCD12");
    expect(inviteFromSearch("?x=1&invite=TOTO2026")).toBe("TOTO2026");
    expect(inviteFromSearch("?invite=AB")).toBeNull();
    expect(inviteFromSearch("?invite=ABCDEFGHIJKLM")).toBeNull();
    expect(inviteFromSearch("?invite=<script>")).toBeNull();
    expect(inviteFromSearch("")).toBeNull();
  });
  it("링크 만들기·빼기", () => {
    expect(inviteLink("https://a.test", "/app.html", "TOTO1")).toBe("https://a.test/app.html?invite=TOTO1");
    expect(stripInvite("?invite=X1234")).toBe("");
    expect(stripInvite("?a=1&invite=X1234")).toBe("?a=1");
  });
  it("만료 안내", () => {
    const now = new Date(2026, 11, 10, 12);
    expect(inviteExpiryText(new Date(2026, 11, 17, 12).toISOString(), now)).toBe("12월 17일까지 (7일 남음)");
    expect(inviteExpiryText(new Date(2026, 11, 9).toISOString(), now)).toBe("만료됨");
    expect(inviteExpiryText(null, now)).toBe("만료 없음");
    expect(inviteExpiryText("bad", now)).toBe("만료 없음");
  });
  it("invite_info 결과 모양", () => {
    expect(parseInviteInfo({ code: "AB12", expires_at: "2026-12-17T00:00:00Z" })).toEqual({ code: "AB12", expiresAt: "2026-12-17T00:00:00Z" });
    expect(parseInviteInfo([{ invite_code: "CD34", invite_expires_at: null }])).toEqual({ code: "CD34", expiresAt: null });
    expect(parseInviteInfo(null)).toEqual({ code: null, expiresAt: null });
  });
});

describe("DB 수정 카드 SQL 묶기", () => {
  it("label 별로, 옛 조각은 004·005", () => {
    const g = groupSqlChunks([
      { n: 1, title: "a", sql: "x" },
      { n: 2, title: "b", sql: "y" },
      { n: 6, title: "c", sql: "z", label: "006 앨범" },
      { n: 7, title: "d", sql: "w", label: "006 앨범" },
      { n: 9, title: "e" },
    ]);
    expect(g.map((x) => [x.label, x.is006, x.chunks.length])).toEqual([
      ["004·005 보안 수정", false, 2],
      ["006 앨범", true, 2],
    ]);
    expect(groupSqlChunks(null)).toEqual([]);
  });
  it("복사 표시 키는 옛 숫자 그대로", () => {
    expect(sqlDoneKey({ n: 3, title: "", sql: "" })).toBe(3);
    expect(String(sqlDoneKey({ n: 6, title: "", sql: "", label: "006 앨범" }))).toMatch(/^006 앨범#6#/);
  });
  it("같은 번호라도 SQL 이 바뀌면 복사 표시가 새로 시작된다", () => {
    const a = sqlDoneKey({ n: 6, title: "", sql: "-- old", label: "006 앨범" });
    expect(sqlDoneKey({ n: 6, title: "", sql: "-- old", label: "006 앨범" })).toBe(a);
    expect(sqlDoneKey({ n: 6, title: "", sql: "-- new", label: "006 앨범" })).not.toBe(a);
  });
});

describe("albumVersionFrom", () => {
  it("006 이 없으면 0, 있으면 version, 숫자가 없으면 6", () => {
    expect(albumVersionFrom({ error: { code: "PGRST202" } })).toBe(0);
    expect(albumVersionFrom({ data: { version: 7 } })).toBe(7);
    expect(albumVersionFrom({ data: { version: 6 } })).toBe(6);
    expect(albumVersionFrom({ data: true })).toBe(6);
    expect(albumVersionFrom(null)).toBe(0);
  });
});
