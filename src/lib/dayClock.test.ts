import { describe, it, expect } from "vitest";
import {
  angleOfMinute, clockPoint, arcPath, sectorPath, minuteAt, circularGap, nearestItem,
  dayRange, shiftDay, dayLabel, clockHm, buildDay, DAY_MIN,
} from "./dayClock";

const D = "2026-12-25";
const t = (hm: string, day = D) => new Date(`${day}T${hm}:00`);
const evening = t("22:00");                      // 그날이 거의 끝난 시각
const later = new Date("2026-12-27T10:00:00");   // 지나간 날로 볼 때

describe("각도 — 0시가 위, 시계 방향", () => {
  it("00 · 06 · 12 · 18시는 위 · 오른쪽 · 아래 · 왼쪽", () => {
    const at = (m: number) => { const p = clockPoint(100, 100, 50, m); return [Math.round(p.x), Math.round(p.y)]; };
    expect(at(0)).toEqual([100, 50]);
    expect(at(360)).toEqual([150, 100]);
    expect(at(720)).toEqual([100, 150]);
    expect(at(1080)).toEqual([50, 100]);
    expect(at(1440)).toEqual([100, 50]);       // 24:00 은 00:00 과 같은 자리
  });
  it("1분은 0.25도", () => {
    expect((angleOfMinute(1) * 180) / Math.PI).toBeCloseTo(0.25, 6);
  });
  it("좌표 → 분 (누른 곳 찾기) 은 clockPoint 의 반대다", () => {
    for (const m of [0, 15, 359, 360, 725, 1080, 1439]) {
      const p = clockPoint(170, 170, 104, m);
      const back = minuteAt(170, 170, p.x, p.y);
      expect(circularGap(back.minute, m)).toBeLessThan(0.01);
      expect(back.radius).toBeCloseTo(104, 4);
    }
  });
  it("0시와 24시 사이 거리는 0, 23:50 과 00:10 은 20분", () => {
    expect(circularGap(0, 1440)).toBe(0);
    expect(circularGap(1430, 10)).toBe(20);
  });
});

describe("원호", () => {
  it("절반을 넘으면 큰 호", () => {
    expect(arcPath(100, 100, 50, 0, 360)).toMatch(/A 50 50 0 0 1 150 100$/);
    expect(arcPath(100, 100, 50, 0, 1080)).toMatch(/A 50 50 0 1 1 50 100$/);
  });
  it("24시간 전체는 사라지지 않고 반원 둘이다", () => {
    const d = arcPath(100, 100, 50, 0, DAY_MIN);
    expect(d.match(/A /g)).toHaveLength(2);
    expect(d.startsWith("M 100 50 ")).toBe(true);
    expect(d.endsWith(" 100 50")).toBe(true);
  });
  it("길이가 없으면 빈 글자", () => {
    expect(arcPath(100, 100, 50, 300, 300)).toBe("");
    expect(arcPath(100, 100, 50, 400, 300)).toBe("");
    expect(sectorPath(100, 100, 50, 300, 300)).toBe("");
  });
  it("부채꼴은 중심에서 시작해 닫힌다", () => {
    const d = sectorPath(100, 100, 50, 400, 1440);
    expect(d.startsWith("M 100 100 L ")).toBe(true);
    expect(d.endsWith(" Z")).toBe(true);
  });
});

describe("날짜", () => {
  it("범위 · 이동 · 이름", () => {
    const r = dayRange(D)!;
    expect(r.end.getTime() - r.start.getTime()).toBe(86400000);
    expect(shiftDay(D, -1)).toBe("2026-12-24");
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
    expect(dayLabel(D)).toBe("12월 25일 (금)");
    expect(dayRange("2026-13-40")).toBeNull();
    expect(shiftDay("엉터리", 1)).toBe("엉터리");
  });
  it("분 → 시:분, 하루의 끝은 24:00", () => {
    expect(clockHm(0)).toBe("00:00");
    expect(clockHm(375)).toBe("06:15");
    expect(clockHm(1440)).toBe("24:00");
  });
});

describe("buildDay — 수유", () => {
  const recs = [
    { id: "a", type: "feeding", kind: "formula", amount: 60, at: t("06:15") },
    { id: "b", type: "feeding", kind: "expressed", amount: 60, at: t("02:24") },
    { id: "c", type: "feeding", kind: "breast", durationMin: 10, at: t("09:00") },
    { id: "d", type: "pump", amount: 100, at: t("05:41") },
  ];
  it("분유 60 + 모유 60 + 직수 10분 + 유축 100 → 먹인 양 120, 직수·유축은 따로", () => {
    const s = buildDay(recs, D, evening).summary;
    expect(s.fedMl).toBe(120);
    expect(s.bottleCount).toBe(2);
    expect(s.breastCount).toBe(1);
    expect(s.breastMin).toBe(10);
    expect(s.pumpCount).toBe(1);
    expect(s.pumpMl).toBe(100);
    expect(s.unmeasured).toBe(0);
  });
  it("혼합은 적힌 총량만 센다", () => {
    const s = buildDay([{ id: "m", type: "feeding", kind: "mixed", amount: 80, at: t("10:00") }], D, evening).summary;
    expect(s.fedMl).toBe(80);
    expect(s.bottleCount).toBe(1);
  });
  it("젖병인데 양이 없으면 합계에 넣지 않고 건수로 알린다", () => {
    const s = buildDay([{ id: "x", type: "feeding", kind: "formula", at: t("10:00") }], D, evening).summary;
    expect(s.fedMl).toBe(0);
    expect(s.unmeasured).toBe(1);
  });
  it("수유 간격은 직전 수유 시작부터 — 날짜가 바뀌어도 본다", () => {
    const all = [...recs, { id: "y", type: "feeding", kind: "formula", amount: 70, at: t("23:35", "2026-12-24") }];
    const day = buildDay(all, D, evening);
    const gap = (id: string) => day.items.find((i) => i.record.id === id)!.gapMin;
    expect(gap("b")).toBe(169);          // 23:35 → 02:24
    expect(gap("a")).toBe(231);          // 02:24 → 06:15
    expect(gap("c")).toBe(165);          // 06:15 → 09:00
    expect(day.summary.gapCount).toBe(3);
    expect(day.summary.gapMedianMin).toBe(169);
    // 전날 기록은 직전 것을 찾는 데만 쓰고 이 날짜에 그리지 않는다
    expect(day.items.some((i) => i.record.id === "y")).toBe(false);
  });
  it("그 날 첫 수유인데 앞선 수유가 없으면 간격은 없다", () => {
    expect(buildDay(recs, D, evening).items.find((i) => i.record.id === "b")!.gapMin).toBeNull();
  });
  it("지운 기록은 뺀다", () => {
    const s = buildDay([...recs, { id: "z", type: "feeding", kind: "formula", amount: 999, at: t("11:00"), deleted_at: "2026-12-25T02:00:00Z" }], D, evening).summary;
    expect(s.fedMl).toBe(120);
  });
});

describe("buildDay — 기저귀", () => {
  it("소변·대변을 함께 적은 한 건 → 소변 1 · 대변 1 · 교체 1", () => {
    const s = buildDay([{ id: "1", type: "diaper", diaperType: "both", at: t("05:02") }], D, evening).summary;
    expect([s.pee, s.poo, s.diaperChanges]).toEqual([1, 1, 1]);
  });
  it("소변 둘", () => {
    const s = buildDay([
      { id: "1", type: "diaper", diaperType: "pee", at: t("02:00") },
      { id: "2", type: "diaper", diaperType: "pee", at: t("05:02") },
    ], D, evening).summary;
    expect([s.pee, s.poo, s.diaperChanges]).toEqual([2, 0, 2]);
  });
});

describe("buildDay — 수면", () => {
  it("23:30~01:30 은 전날 30분 · 다음 날 90분으로 나뉘고 원호도 잘린다", () => {
    const r = [{ id: "s", type: "sleep", naptype: "night", start: t("23:30", "2026-12-24"), end: t("01:30"), durationMin: 120, at: t("23:30", "2026-12-24") }];
    const prev = buildDay(r, "2026-12-24", later), next = buildDay(r, D, later);
    expect(prev.summary.sleepMin).toBe(30);
    expect(next.summary.sleepMin).toBe(90);
    expect([prev.items[0]!.startMinute, prev.items[0]!.endMinute]).toEqual([1410, 1440]);
    expect([next.items[0]!.startMinute, next.items[0]!.endMinute]).toEqual([0, 90]);
    expect(prev.items[0]!.toNextDay).toBe(true);
    expect(next.items[0]!.fromPrevDay).toBe(true);
    expect(next.items[0]!.totalMin).toBe(120);
    expect(next.items[0]!.inDayMin).toBe(90);
  });
  it("겹치는 잠 01~03 · 02~04 는 3시간이고 겹침을 알린다", () => {
    const s = buildDay([
      { id: "1", type: "sleep", start: t("01:00"), end: t("03:00"), at: t("01:00") },
      { id: "2", type: "sleep", start: t("02:00"), end: t("04:00"), at: t("02:00") },
    ], D, evening).summary;
    expect(s.sleepMin).toBe(180);
    expect(s.sleepOverlap).toBe(true);
    expect(s.sleepCount).toBe(2);
  });
  it("05:00 부터 자는 중, 지금 06:40 → 오늘 100분, 끝난 것으로 확정하지 않는다", () => {
    const day = buildDay([{ id: "s", type: "sleep", start: t("05:00"), end: null, at: t("05:00") }], D, t("06:40"));
    expect(day.summary.sleepMin).toBe(100);
    expect(day.summary.sleepOngoing).toBe(true);
    expect(day.items[0]!.ongoing).toBe(true);
    expect(day.items[0]!.endAt).toBeNull();
    expect(day.items[0]!.endMinute).toBe(400);
    expect(day.nowMinute).toBe(400);
  });
  it("끝난 시각 없이 길이만 적힌 예전 기록은 시작 + 길이로 그린다", () => {
    const day = buildDay([{ id: "s", type: "sleep", naptype: "night", durationMin: 155, at: t("02:26") }], D, evening);
    expect(day.summary.sleepMin).toBe(155);
    expect(day.items[0]!.ongoing).toBe(false);
    expect([day.items[0]!.startMinute, day.items[0]!.endMinute]).toEqual([146, 301]);
  });
  it("끝도 길이도 없이 하루가 넘은 잠은 지금까지로 늘이지 않는다", () => {
    const day = buildDay([{ id: "s", type: "sleep", start: t("05:00"), end: null, at: t("05:00") }], D, later);
    expect(day.summary.sleepMin).toBe(0);
    expect(day.items).toHaveLength(0);
    expect(day.openEnded).toBe(1);
  });
  it("하루를 다 덮는 잠은 0~1440 한 조각", () => {
    const day = buildDay([{ id: "s", type: "sleep", start: t("20:00", "2026-12-24"), end: t("03:00", "2026-12-26"), at: t("20:00", "2026-12-24") }], D, later);
    expect([day.items[0]!.startMinute, day.items[0]!.endMinute]).toEqual([0, 1440]);
    expect(day.summary.sleepMin).toBe(1440);
    expect(arcPath(170, 170, 104, day.items[0]!.startMinute, day.items[0]!.endMinute!).match(/A /g)).toHaveLength(2);
  });
  it("수면 0분인 날은 조각이 없다 — 0 이 아니라 기록 없음으로 보여줄 수 있게", () => {
    const day = buildDay([], "2026-12-23", later);
    expect(day.items).toHaveLength(0);
    expect(day.summary.sleepCount).toBe(0);
  });
});

describe("buildDay — 날짜 상태 · 시각 없는 기록 · 순서", () => {
  it("지난 날짜에는 지금 시각선이 없다", () => {
    const day = buildDay([], "2026-12-24", t("06:40"));
    expect(day.status).toBe("past");
    expect(day.nowMinute).toBeNull();
    expect(buildDay([], "2026-12-26", t("06:40")).status).toBe("future");
    expect(buildDay([], D, t("06:40")).status).toBe("today");
  });
  it("발생 시각이 없으면 어디에도 놓지 않고 건수만 센다", () => {
    const day = buildDay([
      { id: "1", type: "feeding", kind: "formula", amount: 50, at: null },
      { id: "2", type: "sleep", durationMin: 60 },
    ], D, evening);
    expect(day.items).toHaveLength(0);
    expect(day.untimed).toBe(2);
    expect(day.summary.fedMl).toBe(0);
  });
  it("같은 시각의 수면·수유·기저귀는 각자 제 레인에 그대로 — 시각을 옮기지 않는다", () => {
    const day = buildDay([
      { id: "f", type: "feeding", kind: "formula", amount: 60, at: t("05:00") },
      { id: "d", type: "diaper", diaperType: "pee", at: t("05:00") },
      { id: "s", type: "sleep", start: t("05:00"), end: t("06:00"), at: t("05:00") },
    ], D, evening);
    expect(day.items.map((i) => i.lane).sort()).toEqual(["diaper", "feeding", "sleep"]);
    expect(day.items.every((i) => i.startMinute === 300)).toBe(true);
    // 순서는 키로 고정된다
    expect(day.items.map((i) => i.key)).toEqual(["diaper_d", "feeding_f", "sleep_s"]);
  });
  it("가까운 조각 찾기 — 레인이 다르면 안 잡히고, 구간은 안쪽이면 잡힌다", () => {
    const day = buildDay([
      { id: "f1", type: "feeding", kind: "formula", amount: 60, at: t("05:01") },
      { id: "f2", type: "feeding", kind: "formula", amount: 60, at: t("06:15") },
      { id: "s", type: "sleep", start: t("02:26"), end: t("05:01"), at: t("02:26") },
    ], D, evening);
    expect(nearestItem(day.items, "feeding", 310)!.record.id).toBe("f1");
    expect(nearestItem(day.items, "feeding", 370)!.record.id).toBe("f2");
    expect(nearestItem(day.items, "feeding", 600)).toBeNull();
    expect(nearestItem(day.items, "sleep", 200)!.record.id).toBe("s");
    expect(nearestItem(day.items, "diaper", 301)).toBeNull();
  });
  it("12월 25일 06:40 까지의 실제 기록 모양 → 180mL · 젖병 3 · 직수 0 · 수면 5시간 9분 · 소변 2 · 유축 2회 200mL", () => {
    const recs = [
      { id: "s1", type: "sleep", naptype: "night", start: t("00:00"), end: t("01:40"), durationMin: 100, at: t("00:00") },
      { id: "p1", type: "diaper", diaperType: "pee", at: t("02:00") },
      { id: "f1", type: "feeding", kind: "expressed", amount: 50, at: t("02:24") },
      { id: "s2", type: "sleep", naptype: "night", start: t("02:26"), end: t("05:01"), durationMin: 155, at: t("02:26") },
      { id: "u1", type: "pump", amount: 50, durationMin: 15, at: t("03:00") },
      { id: "f2", type: "feeding", kind: "expressed", amount: 70, durationMin: 20, at: t("05:01") },
      { id: "p2", type: "diaper", diaperType: "pee", at: t("05:02") },
      { id: "s3", type: "sleep", naptype: "night", start: t("05:21"), end: t("06:15"), durationMin: 54, at: t("05:21") },
      { id: "u2", type: "pump", amount: 150, durationMin: 20, at: t("05:41") },
      { id: "f3", type: "feeding", kind: "formula", amount: 60, durationMin: 20, at: t("06:15") },
    ];
    const day = buildDay(recs, D, t("06:40"));
    const s = day.summary;
    expect(s.fedMl).toBe(180);
    expect([s.bottleCount, s.breastCount]).toEqual([3, 0]);
    expect(s.sleepMin).toBe(309);
    expect([s.pee, s.poo]).toEqual([2, 0]);
    expect([s.pumpCount, s.pumpMl]).toEqual([2, 200]);
    expect(day.items).toHaveLength(10);
    expect(day.nowMinute).toBe(400);
  });
});
