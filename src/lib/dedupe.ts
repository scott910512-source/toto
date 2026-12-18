/* 같은 사진을 두 번 올리는 것 막기 — DB 를 바꾸지 않고 '찍은 시각(초) + 사진 비율' 로 본다.
   · 찍은 시각은 사진 촬영정보(EXIF)에서 읽은 것만 쓴다 (없으면 판단하지 않는다)
   · 저장된 가로·세로는 올릴 때 줄였을 수 있어서(4096px) 크기 대신 비율을 비교한다
   · 연속 촬영은 같은 초·같은 비율일 수 있다 — 그래서 막지 않고 '건너뛰기' 를 기본으로 하되
     '그래도 올리기' 를 고를 수 있게 한다 */

export interface Shot {
  takenAt: Date | string | number | null | undefined;
  width?: number | null;
  height?: number | null;
}

const ms = (t: Shot["takenAt"]): number | null => {
  if (t == null || t === "") return null;
  const v = t instanceof Date ? t.getTime() : new Date(t).getTime();
  return Number.isFinite(v) ? v : null;
};

/** DB 에서 찾을 범위 — 그 초의 시작부터 1초 */
export function secondRange(t: Shot["takenAt"]): { from: string; to: string } | null {
  const v = ms(t);
  if (v == null) return null;
  const start = Math.floor(v / 1000) * 1000;
  return { from: new Date(start).toISOString(), to: new Date(start + 1000).toISOString() };
}

/** 비율이 같은가 (가로·세로가 없으면 판단 보류 = 같다고 본다) */
function sameShape(a: Shot, b: Shot): boolean {
  if (!a.width || !a.height || !b.width || !b.height) return true;
  const ra = a.width / a.height, rb = b.width / b.height;
  return Math.abs(ra - rb) / Math.max(ra, rb) < 0.02;
}

/** 같은 사진으로 보이나 — 같은 초에 찍었고 비율이 같다 */
export function looksSame(a: Shot, b: Shot): boolean {
  const x = ms(a.takenAt), y = ms(b.takenAt);
  if (x == null || y == null) return false;
  return Math.floor(x / 1000) === Math.floor(y / 1000) && sameShape(a, b);
}

/** 이미 있는 것 중 같은 사진의 id (없으면 null) */
export function findDup<T extends Shot & { id: string }>(c: Shot, existing: T[] | null | undefined): string | null {
  for (const e of existing || []) if (looksSame(c, e)) return e.id;
  return null;
}
