import { describe, it, expect } from "vitest";
import { buildDay } from "./dayClock";
import {
  buildRange, dayBins, hourBins, repeatSlots, dist, feedGaps, feedLinks, periodSum, perDay,
  analyze, routineText, dayText, minText, slotLabel, hmToMinute, cleanPlans, MIN_DAYS, MIN_PAIRS, PLAN_MAX, LINK_MAX_MIN,
} from "./routine";

/* 12월 d일 h:m (이 컴퓨터의 시간대) */
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m, 0).toISOString();
const NOW = new Date(2026, 11, 25, 6, 40, 0);
let seq = 0;
const feed = (d: number, h: number, m = 0, extra: Record<string, unknown> = {}) =>
  ({ id: `f${++seq}`, type: "feeding", at: at(d, h, m), kind: "formula", amount: 60, ...extra });
const sleep = (d: number, h: number, m: number, mins: number, extra: Record<string, unknown> = {}) => {
  const st = new Date(2026, 11, d, h, m, 0);
  return { id: `s${++seq}`, type: "sleep", at: st.toISOString(), start: st.toISOString(), end: new Date(st.getTime() + mins * 60000).toISOString(), durationMin: mins, naptype: "night", ...extra };
};
const diaper = (d: number, h: number, m = 0, kind = "pee") => ({ id: `d${++seq}`, type: "diaper", at: at(d, h, m), diaperType: kind });
const pump = (d: number, h: number, m = 0, amount = 100) => ({ id: `u${++seq}`, type: "pump", at: at(d, h, m), amount });

describe("buildRange — 여러 날을 나란히", () => {
  it("기록이 없는 날도 빼지 않고, 오늘은 '진행 중' 으로 따로 표시한다", () => {
    const r = buildRange([feed(23, 6), feed(25, 2)], "2026-12-25", 3, NOW);
    expect(r.map((d) => d.day)).toEqual(["2026-12-23", "2026-12-24", "2026-12-25"]);
    expect(r.map((d) => d.state)).toEqual(["recorded", "empty", "today"]);
  });
});

describe("dayBins · hourBins — 시간대 칸", () => {
  it("수유는 시작한 칸에, 수면은 칸마다 실제로 적힌 분만큼", () => {
    const recs = [feed(24, 6, 15), sleep(23, 23, 30, 120), sleep(24, 13, 50, 20)];
    const b = dayBins(buildDay(recs, "2026-12-24", NOW));
    expect(b.feed[6]).toBe(1);
    expect(b.sleep[0]).toBe(60);
    expect(b.sleep[1]).toBe(30);        // 01:30 에 깼다
    expect(b.sleep[13]).toBe(10);
    expect(b.sleep[14]).toBe(10);
    expect(dayBins(buildDay(recs, "2026-12-23", NOW)).sleep[23]).toBe(30);   // 자정 전 30분은 전날 것
  });
  it("겹쳐 적힌 수면은 한 번만 센다", () => {
    const b = dayBins(buildDay([sleep(24, 1, 0, 120), sleep(24, 2, 0, 120)], "2026-12-24", NOW));
    expect(b.sleep.reduce((s, x) => s + x, 0)).toBe(180);
    expect(b.sleep[2]).toBe(60);
  });
  it("건수와 '기록된 날 수' 를 따로 센다 — 하루에 두 번이어도 날은 하루", () => {
    const days = [20, 21, 22].map((d) => dayBins(buildDay([feed(d, 6, 0), ...(d === 20 ? [feed(d, 6, 40)] : []), sleep(d, 13, 0, d === 22 ? 20 : 60)], `2026-12-${d}`, NOW)));
    const bins = hourBins(days);
    expect(bins).toHaveLength(24);
    expect(bins[6]).toMatchObject({ feedCount: 4, feedDays: 3 });
    expect(bins[13]).toMatchObject({ sleepMin: 140, sleepDays: 2 });   // 20분 잔 날은 '그 칸에서 잤다' 로 치지 않는다
  });
});

describe("repeatSlots — 자주 기록된 시간대", () => {
  const clocks = (recs: unknown[], days: number[]) => days.map((d) => buildDay(recs as never[], `2026-12-${d}`, NOW));
  it(`기록 있는 날이 ${MIN_DAYS}일보다 적으면 후보를 내지 않는다`, () => {
    const recs = [feed(23, 6), feed(24, 6)];
    expect(repeatSlots(clocks(recs, [23, 24]), "feeding")).toEqual([]);
  });
  it("절반 이상의 날에 겹친 칸만, 이웃한 칸은 한 묶음으로", () => {
    const recs = [20, 21, 22, 23].flatMap((d) => [feed(d, 6, 10 + d), feed(d, 7, 5), ...(d === 20 ? [feed(d, 15, 0)] : [])]);
    const slots = repeatSlots(clocks(recs, [20, 21, 22, 23]), "feeding");
    expect(slots).toHaveLength(1);
    expect(slots[0]).toMatchObject({ start: 360, end: 480, spanMin: 120, days: 4, of: 4, count: 8 });
    expect(slotLabel(slots[0]!)).toBe("06:00~08:00");
    expect(slots[0]!.centerMinute).toBeGreaterThanOrEqual(390);
    expect(slots[0]!.centerMinute).toBeLessThanOrEqual(425);
  });
  it("23시와 0시는 이웃이다 — 자정을 넘는 묶음의 가운데도 자정 근처", () => {
    const recs = [20, 21, 22].flatMap((d) => [feed(d, 23, 50), feed(d, 0, 10)]);
    const slots = repeatSlots(clocks(recs, [20, 21, 22]), "feeding");
    expect(slots).toHaveLength(1);
    expect(slots[0]).toMatchObject({ start: 1380, end: 60, spanMin: 120, days: 3, count: 6 });
    expect(slotLabel(slots[0]!)).toBe("23:00~01:00");
    expect(slots[0]!.centerMinute).toBe(0);
  });
  it("수면은 칸의 절반 이상 잔 날만 세고, 하루 평균 적힌 분을 준다", () => {
    const recs = [20, 21, 22].map((d) => sleep(d, 1, 0, 120));
    const slots = repeatSlots(clocks(recs, [20, 21, 22]), "sleep");
    expect(slots).toHaveLength(1);
    expect(slots[0]).toMatchObject({ lane: "sleep", start: 60, end: 180, days: 3, avgMin: 120, centerMinute: null });
  });
});

describe("dist · feedGaps · feedLinks — 간격과 순서", () => {
  it(`쌍이 ${MIN_PAIRS}개보다 적으면 가운데값을 내지 않는다`, () => {
    expect(dist([120, 180, 150, 200])).toMatchObject({ n: 4, enough: false, median: null });
    expect(dist([120, 180, 150, 200, 160])).toMatchObject({ n: 5, enough: true, median: 160, q1: 150, q3: 180, min: 120, max: 200 });
  });
  it("수유 기록 간격: 뒤쪽 수유가 기간 안에 있는 쌍만, 지운 기록은 뺀다", () => {
    const recs = [feed(23, 22), feed(24, 1), feed(24, 4, 30), feed(24, 5, 0, { deleted_at: at(24, 6) }), feed(25, 2)];
    const gaps = feedGaps(recs, new Date(2026, 11, 24), new Date(2026, 11, 25));
    expect(gaps).toEqual([180, 210]);      // 25일 02:00 은 기간 밖
  });
  it("수유 뒤 첫 기저귀·첫 잠. 다음 수유가 먼저 오면 그 연결은 없다", () => {
    const recs = [
      feed(24, 6, 0), diaper(24, 6, 10), sleep(24, 6, 30, 60),
      feed(24, 9, 0),                                         // 뒤에 아무것도 없이 다음 수유
      feed(24, 10, 0), diaper(24, 10, 5), diaper(24, 10, 40),
    ];
    const l = feedLinks(recs, new Date(2026, 11, 24), new Date(2026, 11, 25), NOW);
    expect(l.diaper).toEqual([10, 5]);
    expect(l.sleep).toEqual([30]);
  });
  it("한 기저귀가 두 수유에 붙지 않는다", () => {
    const l = feedLinks([feed(24, 6, 0), feed(24, 6, 5), diaper(24, 6, 10)], new Date(2026, 11, 24), new Date(2026, 11, 25), NOW);
    expect(l.diaper).toEqual([5]);
  });
  it("같은 시각에 적힌 수유 둘(직수+분유)에 기저귀가 두 번 붙지 않는다", () => {
    const l = feedLinks([feed(24, 14, 0, { kind: "breast", amount: undefined }), feed(24, 14, 0), diaper(24, 14, 20)], new Date(2026, 11, 24), new Date(2026, 11, 25), NOW);
    expect(l.diaper).toEqual([20]);
  });
  it(`${LINK_MAX_MIN / 60}시간이 지난 뒤의 기록은 그 수유 뒤라고 잇지 않는다`, () => {
    const l = feedLinks([feed(24, 6, 0), diaper(24, 9, 59), feed(24, 12, 0), diaper(24, 16, 1), sleep(24, 20, 0, 60)], new Date(2026, 11, 24), new Date(2026, 11, 25), NOW);
    expect(l.diaper).toEqual([239]);
    expect(l.sleep).toEqual([]);
  });
  it("자정을 넘겨도 이어서 본다", () => {
    const l = feedLinks([feed(24, 23, 50), sleep(25, 0, 10, 60)], new Date(2026, 11, 24), new Date(2026, 11, 25), NOW);
    expect(l.sleep).toEqual([20]);
  });
});

describe("periodSum — 평균의 분모", () => {
  it("오늘과 기록 없는 날은 분모에서 빠지고, 종류별로 그 기록이 있던 날만 센다", () => {
    const recs = [feed(22, 6), feed(22, 9), sleep(22, 1, 0, 120), feed(23, 6), pump(23, 8), feed(25, 2)];
    const p = periodSum(buildRange(recs, "2026-12-25", 4, NOW));
    expect(p).toMatchObject({ days: 3, recorded: 2, feedDays: 2, fedMl: 180, sleepDays: 1, sleepMin: 120, pumpDays: 1, pumpMl: 100, diaperDays: 0 });
    expect(perDay(p.fedMl, p.feedDays)).toBe(90);
    expect(perDay(p.sleepMin, p.sleepDays)).toBe(120);     // 잠 기록이 없는 23일을 0 으로 치지 않는다
    expect(perDay(p.pee, p.diaperDays)).toBeNull();        // 0 이 아니라 '기록 없음'
  });
  it("직수만 한 날은 먹인 양(mL) 평균을 깎지 않는다", () => {
    const br = (d: number, h: number) => feed(d, h, 0, { kind: "breast", amount: undefined, durationMin: 15 });
    const recs = [feed(22, 6, 0, { amount: 300 }), feed(22, 12, 0, { amount: 300 }), br(23, 6), br(23, 9), br(24, 6)];
    const p = periodSum(buildRange(recs, "2026-12-25", 4, NOW));
    expect(p).toMatchObject({ feedDays: 3, bottleDays: 1, breastDays: 2, fedMl: 600, breastCount: 3 });
    expect(perDay(p.fedMl, p.bottleDays)).toBe(600);       // 200 이 아니다
  });
  it("태어나기 전 날은 기간에 넣지 않는다", () => {
    const a = analyze([feed(23, 6), feed(24, 6)], "2026-12-25", 7, NOW, 60, "2026-12-22");
    expect(a.range.map((d) => d.day)).toEqual(["2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"]);
    expect(a.spanDays).toBe(3);
    expect(a.cur.days).toBe(3);
    expect(routineText(a, { now: NOW })).toContain("기간: 2026-12-22 ~ 2026-12-24 (3일, 오늘 제외)");
  });
  it("잠을 안 적은 날을 '안 잔 날' 로 치지 않는다 — 수면 시간대의 분모는 잠을 적은 날", () => {
    const recs = [19, 20, 21, 22, 23, 24].flatMap((d) => [feed(d, 9), ...(d >= 22 ? [sleep(d, 1, 0, 120)] : [])]);
    const a = analyze(recs, "2026-12-25", 7, NOW);
    expect(a).toMatchObject({ analyzable: 6, feedDaysN: 6, sleepDaysN: 3 });
    expect(a.sleepSlots).toHaveLength(1);
    expect(a.sleepSlots[0]).toMatchObject({ start: 60, end: 180, days: 3, of: 3, avgMin: 120 });   // 60 이 아니다
  });
});

describe("analyze — 한 번에", () => {
  const week = [18, 19, 20, 21, 22, 23, 24].flatMap((d) => [
    feed(d, 3, 0), feed(d, 6, 0), feed(d, 9, 0), feed(d, 12, 0),
    diaper(d, 6, 15), sleep(d, 0, 0, 150), sleep(d, 6, 40, 90),
  ]);
  it("지난 7일 + 오늘. 오늘은 패턴에 섞지 않는다", () => {
    const a = analyze([...week, feed(25, 2), feed(25, 6)], "2026-12-25", 7, NOW);
    expect(a.range).toHaveLength(8);
    expect(a.range[7]!.state).toBe("today");
    expect(a.analyzable).toBe(7);
    expect(a.enough).toBe(true);
    expect(a.bins[6]).toMatchObject({ feedCount: 7, feedDays: 7 });
    expect(a.bins[2]!.feedCount).toBe(0);                  // 오늘 02:00 수유는 안 들어간다
    expect(a.feedSlots.map(slotLabel)).toEqual(["03:00~04:00", "06:00~07:00", "09:00~10:00", "12:00~13:00"]);
    expect(a.sleepSlots.map(slotLabel)).toEqual(["00:00~03:00", "07:00~08:00"]);   // 02:30 에 깼다 — 2시 칸의 절반
    expect(a.gap).toMatchObject({ enough: true, median: 180 });
    expect(a.toDiaper).toMatchObject({ n: 7, median: 15 });
    expect(a.toSleep).toMatchObject({ n: 7, median: 40 });    // 12:00 수유 → 12시간 뒤 잠은 잇지 않는다
    expect(a.cur).toMatchObject({ days: 7, recorded: 7, fedMl: 1680, sleepMin: 1680 });
    expect(a.prev.recorded).toBe(0);
    expect(a.comparable).toBe(false);                      // 앞 기간에 기록이 없다
  });
  it("실제 기록이 2일뿐이면 반복 시간대를 정하지 않는다", () => {
    const a = analyze([feed(23, 6), feed(24, 6), sleep(23, 1, 0, 120), sleep(24, 1, 0, 120)], "2026-12-25", 7, NOW);
    expect(a.analyzable).toBe(2);
    expect(a.enough).toBe(false);
    expect(a.feedSlots).toEqual([]);
    expect(a.sleepSlots).toEqual([]);
    expect(routineText(a, { now: NOW })).toContain("기록 있는 날이 2일뿐이라");
  });
  it("앞 기간에도 기록이 있으면 비교할 수 있다", () => {
    const before = [11, 12, 13].flatMap((d) => [feed(d, 6, 0, { amount: 40 })]);
    const a = analyze([...before, ...week], "2026-12-25", 7, NOW);
    expect(a.prev).toMatchObject({ days: 7, recorded: 3, feedDays: 3, fedMl: 120 });
    expect(a.comparable).toBe(true);
  });
});

describe("글로 내보내기", () => {
  it("루틴 분석: 기간·분모·표본 수·한계를 적고 이름은 없다", () => {
    const recs = [18, 19, 20, 21, 22, 23, 24].flatMap((d) => [feed(d, 6, 0, { memo: "비밀메모", name: "홍길동" }), feed(d, 9, 0), sleep(d, 0, 0, 120)]);
    const t = routineText(analyze(recs, "2026-12-25", 7, NOW), { now: NOW });
    expect(t).toContain("기간: 2026-12-18 ~ 2026-12-24 (7일, 오늘 제외) · 기록 있는 날 7일");
    expect(t).toContain("수유 06:00~07:00: 수유 기록 7일 중 7일, 7건, 가운데 06:00");
    expect(t).toContain("- 00:00~01:00: 수면 합계 7시간 (수면 기록 7일)");
    expect(t).not.toContain("직수 0회");
    expect(t).not.toContain("소변 0");
    expect(t).toContain("수유 기록 간격: 가운데값 3시간");
    expect(t).toContain("수유 → 다음 기저귀 (4시간 안): 표본 부족 (0쌍");
    expect(t).toContain("2026-12-25 (오늘 · 진행 중)");
    expect(t).toContain("추천 시간표가 아닙니다");
    expect(t).not.toContain("비밀메모");
    expect(t).not.toContain("홍길동");
  });
  it("시간별 일과: 시각순으로, 없는 것은 '기록 없음'", () => {
    const recs = [sleep(24, 23, 30, 120), feed(25, 2, 24, { kind: "expressed", amount: 50 }), diaper(25, 2, 0), pump(25, 3, 0, 50)];
    const t = dayText(buildDay(recs, "2026-12-25", NOW));
    expect(t).toContain("날짜: 2026-12-25 (금)");
    expect(t).toContain("오늘은 진행 중입니다 (06:40 현재)");
    expect(t).toContain("- 먹인 양 50mL (젖병 1회)\n");            // 직수가 없으면 '직수 0회' 를 적지 않는다
    expect(dayText(buildDay([feed(24, 6, 0, { kind: "breast", amount: undefined, durationMin: 12 })], "2026-12-24", NOW))).toContain("- 직수 1회 12분\n");
    expect(t).toContain("- 전날 23:30~01:30 밤잠 2시간");
    expect(t).toContain("- 02:24 모유 50mL");
    expect(t).toContain("- 03:00 유축 50mL");
    expect(t.indexOf("02:00 소변")).toBeLessThan(t.indexOf("02:24 모유"));
    expect(dayText(buildDay([], "2026-12-20", NOW))).toContain("- 수유: 기록 없음");
  });
  it("분 표시", () => {
    expect([minText(45), minText(60), minText(309)]).toEqual(["45분", "1시간", "5시간 9분"]);
  });
});

describe("부모가 정한 일정", () => {
  it("시각 읽기", () => {
    expect([hmToMinute("19:30"), hmToMinute("00:00"), hmToMinute("24:00"), hmToMinute("7시"), hmToMinute("")]).toEqual([1170, 0, null, null, null]);
  });
  it("저장된 값을 다시 고른다 — 이상한 것은 버리고 시각순으로", () => {
    const raw = [
      { id: "b", label: "  목욕   시간  ", minute: 1170 },
      { id: "a", label: "산책", minute: 600 },
      { id: "a", label: "중복", minute: 700 },
      { id: "c", label: "", minute: 100 },
      { id: "d", label: "범위 밖", minute: 1440 },
      { id: "e", label: "시각 없음", minute: null }, { id: "g", label: "글자 시각", minute: "600" },
      null, "글자",
    ];
    expect(cleanPlans(raw)).toEqual([{ id: "a", label: "산책", minute: 600 }, { id: "b", label: "목욕 시간", minute: 1170 }]);
    expect(cleanPlans(undefined)).toEqual([]);
    expect(cleanPlans(Array.from({ length: 30 }, (_, i) => ({ id: `p${i}`, label: "일정", minute: i })))).toHaveLength(PLAN_MAX);
  });
});
