/* 기록 화면 위쪽 탭 — 어떤 기록을 탭으로 꺼내 둘지 사용자가 고른다.
   기기마다 따로(localStorage) 저장하고, 출산 전/후는 따로 기억한다
   (출산 전엔 임신·건강, 태어난 뒤엔 수유·수면·기저귀를 주로 쓰므로). */

export const REC_TABS_KEY = (born: boolean): string => `toto-rec-tabs:${born ? "born" : "pregnant"}`;

/** 저장된 값을 읽는다. 깨졌거나 비었으면 기본값. 쓸 수 없는 종류(권한·없는 id)는 뺀다. */
export function readPinned(raw: string | null | undefined, defaults: string[], available: string[]): string[] {
  const ok = (ids: unknown): string[] =>
    Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string" && available.includes(x)) : [];
  let parsed: unknown = null;
  try { parsed = raw ? JSON.parse(raw) : null; } catch { parsed = null; }
  const list = orderLike(Array.from(new Set(ok(parsed))), available);
  if (list.length) return list;
  const d = orderLike(ok(defaults), available);
  return d.length ? d : available.slice(0, 1);
}

/** 탭에 넣고 빼기. 마지막 하나는 뺄 수 없다. 순서는 기록 종류 목록 순서를 따른다. */
export function togglePinned(pinned: string[], id: string, available: string[]): string[] {
  if (!available.includes(id)) return pinned;
  if (pinned.includes(id)) return pinned.length <= 1 ? pinned : pinned.filter((x) => x !== id);
  return orderLike([...pinned, id], available);
}

/** 위쪽에 보일 탭 — 고른 것 + (고르지 않은 걸 주소로 열었으면) 그것도 잠깐 */
export function tabsToShow(pinned: string[], cur: string | null | undefined): string[] {
  return cur && !pinned.includes(cur) ? [...pinned, cur] : pinned;
}

function orderLike(ids: string[], order: string[]): string[] {
  return order.filter((x) => ids.includes(x));
}
