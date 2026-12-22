import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/* app.html 안의 Scriptable D-day 위젯 코드를 꺼내 '설정 읽기' 와 '상태 계산' 만 돌려본다.

   왜: 또또가 태어난 뒤 앱에서 코드를 다시 복사해 붙여넣어도 위젯이 D-6 그대로였다.
   위젯에 한 번 저장한 값이 새 코드의 기본값을 덮었기 때문이다. 이제 코드가
   바뀌었으면(stamp 가 다르면) 새 코드가 이긴다. 그림 그리는 부분(ListWidget 등)은
   iOS 에서만 돌아가므로 '실행' 표시 앞까지만 평가한다. */

const html = readFileSync(resolve(__dirname, "../../app.html"), "utf8");
const m = html.match(/const WIDGET_SRC = `([\s\S]*?)\n`;/);
if (!m) throw new Error("app.html 에서 WIDGET_SRC 를 찾지 못했습니다");
// 템플릿 리터럴 본문을 실제 문자열로 (앱이 하는 것과 같은 평가)
const TEMPLATE = new Function("return `" + m[1] + "`;")() as string;

type Baby = { name?: string; dueDate?: string; birthDate?: string; birthTime?: string };
type State = { mode: string; big: string; sub: string; detail: string; foot: string; progress: number; progressLabel: string };
type Widget = { DEFAULTS: Record<string, string>; loadConfig: () => Record<string, string>; computeState: () => State; BABY: Record<string, string> };

/** 앱의 치환 규칙과 같게 자리표시자를 채운다 (app.html 의 code useMemo 참고) */
function render(b: Baby): string {
  return TEMPLATE
    .split("__NAME__").join(b.name || "아기")
    .split("__DUE__").join(b.dueDate || "")
    .split("__BIRTH__").join(b.birthDate || "")
    .split("__BIRTHTIME__").join(b.birthTime || "")
    .split("__STAMP__").join([b.dueDate || "", b.birthDate || "", b.birthTime || ""].join("|"))
    .split("__APPURL__").join("https://example.test/app.html");
}

/** Scriptable 전역을 흉내 내고, 실행부 앞까지 평가해 함수들을 돌려준다 */
function load(b: Baby, keychain: Record<string, string>): Widget {
  const src = render(b);
  const cut = src.indexOf("// ── 실행");
  if (cut < 0) throw new Error("위젯 코드에서 실행 표시를 찾지 못했습니다");
  const body = src.slice(0, cut) + "\nreturn { DEFAULTS, loadConfig, computeState, BABY };";
  const Keychain = {
    contains: (k: string) => k in keychain,
    get: (k: string) => keychain[k],
    set: (k: string, v: string) => { keychain[k] = v; },
  };
  class Color { constructor(public hex: string, public alpha?: number) {} }
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  return new Function("Keychain", "Color", body)(Keychain, Color) as Widget;
}

const KEY = "toto-dday-config";

describe("D-day 위젯 — 설정 우선순위", () => {
  it("저장값이 없으면 코드에 박힌 값을 쓴다", () => {
    const w = load({ name: "또또", dueDate: "2026-12-14" }, {});
    expect(w.BABY).toMatchObject({ name: "또또", dueDate: "2026-12-14", birthDate: "" });
  });

  it("태어난 뒤 다시 복사한 코드는 위젯의 옛 저장값을 이긴다 (예전 버그)", () => {
    // 출산 전에 위젯에서 '날짜 수정' 으로 저장해 둔 값 (예전 코드라 stamp 가 없다)
    const kc = { [KEY]: JSON.stringify({ name: "또또", dueDate: "2026-12-14", birthDate: "", appUrl: "x" }) };
    const w = load({ name: "또또", dueDate: "2026-12-14", birthDate: "2026-12-08", birthTime: "03:20" }, kc);
    expect(w.BABY.birthDate).toBe("2026-12-08");
    expect(w.BABY.birthTime).toBe("03:20");
  });

  it("같은 코드를 다시 붙여넣은 거면 위젯에서 손으로 고친 값을 지킨다", () => {
    const app: Baby = { name: "또또", dueDate: "2026-12-14" };
    const stamp = ["2026-12-14", "", ""].join("|");
    const kc = { [KEY]: JSON.stringify({ name: "또또", dueDate: "2026-12-14", birthDate: "2026-12-08", stamp }) };
    const w = load(app, kc);
    expect(w.BABY.birthDate).toBe("2026-12-08");   // 위젯에서 직접 넣은 출생일이 남는다
  });

  it("저장값이 깨져 있어도 코드 값으로 뜬다", () => {
    const w = load({ name: "또또", dueDate: "2026-12-14" }, { [KEY]: "{not json" });
    expect(w.BABY.dueDate).toBe("2026-12-14");
  });
});

describe("D-day 위젯 — 상태 계산", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("출생일이 있으면 생후 N일 · 다음 기념일 D-day · 출생 시각", () => {
    vi.setSystemTime(new Date("2026-12-08T15:00:00"));
    const w = load({ name: "또또", dueDate: "2026-12-14", birthDate: "2026-12-08", birthTime: "03:20" }, {});
    const s = w.computeState();
    expect(s.mode).toBe("born");
    expect(s.big).toBe("D+1");
    expect(s.sub).toBe("생후 1일");
    expect(s.detail).toBe("오늘 태어났어요 🎉");
    expect(s.foot).toBe("2026.12.08 03:20 출생");
    expect(s.progressLabel).toBe("100일까지 D-99");

    vi.setSystemTime(new Date("2027-03-17T09:00:00"));   // 생후 100일 (앱 기념일 카드와 같은 날)
    expect(load({ birthDate: "2026-12-08" }, {}).computeState().progressLabel).toBe("100일 🎂");
    vi.setSystemTime(new Date("2027-06-01T09:00:00"));
    const s2 = load({ birthDate: "2026-12-08" }, {}).computeState();
    expect(s2.progressLabel).toMatch(/^200일까지 D-\d+$/);
    expect(s2.foot).toBe("2026.12.08 출생");             // 시각 없으면 날짜만
  });

  it("출생일이 미래면(오타) 예정일 기준 D-day 를 유지한다", () => {
    vi.setSystemTime(new Date("2026-12-08T15:00:00"));
    const s = load({ dueDate: "2026-12-14", birthDate: "2026-12-14" }, {}).computeState();
    expect(s.mode).toBe("pregnant");
    expect(s.big).toBe("D-6");
  });
});
