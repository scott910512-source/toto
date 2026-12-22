/* 📊 Supabase 전송량(Egress) 추정
   Supabase 는 브라우저에 실제 전송량을 알려 주지 않는다 (Timing-Allow-Origin 없음).
   그래서 앱이 Supabase 저장소에서 받은 파일을 세어 크기를 어림한다.
   - 썸네일(_t)·미리보기(_p): 서비스워커가 네트워크로 받을 때 실제 크기를 알려 준다
     (캐시에서 꺼낸 건 전송량이 0 이라 안 센다). 서비스워커가 없으면 아래 추정치.
   - 원본·영상: 올릴 때 저장한 크기(bytes)를 쓰고, 모르면 추정치. */

export const THUMB_EST = 25 * 1024;
export const PREVIEW_EST = 200 * 1024;
export const ORIGINAL_EST = 3.2 * 1024 * 1024;
export const EGRESS_FREE = 5 * 1024 ** 3;   // 무료 플랜 한 달 5 GB

export type StorageKind = "thumb" | "preview" | "original";

/** Supabase 저장소 주소면 {종류, 경로}. 아니면 null */
export function classifyStorageUrl(url: string): { kind: StorageKind; path: string } | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (!/\.supabase\.(co|in)$/.test(u.hostname)) return null;
  const m = /^\/storage\/v1\/object\/(?:sign|public|authenticated)\/[^/]+\/(.+)$/.exec(u.pathname);
  if (!m) return null;
  let path = m[1]!;
  try { path = decodeURIComponent(path); } catch { /* 그대로 */ }
  const kind: StorageKind = /_t\.jpg$/.test(path) ? "thumb" : /_p\.jpg$/.test(path) ? "preview" : "original";
  return { kind, path };
}

export function estimateBytes(kind: StorageKind, known?: number | null): number {
  if (typeof known === "number" && Number.isFinite(known) && known > 0) return Math.round(known);
  return kind === "thumb" ? THUMB_EST : kind === "preview" ? PREVIEW_EST : ORIGINAL_EST;
}

const DAY = 86400000;
const parse = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || "");
  return m ? Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!) : NaN;
};

export interface EgressView {
  bytes: number; limit: number; pct: number;
  /** 주기 며칠째 (1부터) / 주기 길이 */
  day: number; days: number;
  /** 지금 속도면 주기 끝에 얼마나 */
  projected: number; projectedPct: number;
  cycleEnd: string;
  level: "ok" | "watch" | "warn" | "over";
}

/** 청구 주기(시작일 ~ 다음 달 같은 날 전날) 안에서 지금까지 쓴 양과 예상치 */
export function egressView(bytes: number, cycleStart: string, today: string, limit: number = EGRESS_FREE): EgressView | null {
  const s = parse(cycleStart), t = parse(today);
  if (!Number.isFinite(s) || !Number.isFinite(t)) return null;
  const sd = new Date(s);
  const next = Date.UTC(sd.getUTCFullYear(), sd.getUTCMonth() + 1, sd.getUTCDate());
  const days = Math.round((next - s) / DAY);
  const day = Math.min(days, Math.max(1, Math.round((t - s) / DAY) + 1));
  const b = Math.max(0, Number(bytes) || 0);
  const projected = Math.round((b / day) * days);
  const pct = Math.round((b / limit) * 1000) / 10;
  const projectedPct = Math.round((projected / limit) * 1000) / 10;
  const level = pct >= 100 ? "over" : pct >= 80 ? "warn" : projectedPct >= 100 ? "watch" : "ok";
  return { bytes: b, limit, pct, day, days, projected, projectedPct, cycleEnd: new Date(next - DAY).toISOString().slice(0, 10), level };
}
