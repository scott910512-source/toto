/* ============================================================================
   HTML 문자열을 직접 만드는 자리(인쇄 창 등)에서 쓰는 안전장치.

   왜: 인쇄/PDF 창은 window.open("") 에 document.write 로 그린다. 그 창은
   앱과 같은 출처라 localStorage 의 로그인 세션을 읽을 수 있다. 가족 누구나
   쓸 수 있는 메모·이름에 <img onerror=…> 를 넣어 두면 관리자가 인쇄를 누르는
   순간 실행돼 세션을 훔칠 수 있었다. 그래서 끼워 넣는 값은 전부 여기를
   지나가게 한다. React 화면은 스스로 이스케이프하므로 해당 없음.
   ========================================================================== */

const MAP: Record<string, string> = {
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "`": "&#96;",
};

/** 본문·속성 어디에 넣어도 안전하게 (따옴표까지 바꾼다) */
export function escapeHtml(v: unknown): string {
  if (v == null) return "";
  return String(v).replace(/[&<>"'`]/g, (c) => MAP[c] ?? c);
}

/**
 * <img src> 에 넣어도 되는 주소만 돌려준다 (이스케이프까지 해서).
 * https: 와 data:image/(png|jpeg|gif|webp) 만. 그 밖(javascript:, http:, svg 등)은 "".
 */
export function safeImgSrc(v: unknown): string {
  const s = String(v ?? "").trim();
  if (!s) return "";
  if (/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(s)) return escapeHtml(s);
  try {
    const u = new URL(s);
    if (u.protocol === "https:") return escapeHtml(u.href);
  } catch {
    /* 주소가 아니면 버린다 */
  }
  return "";
}

/** "scott.kim@example.com" → "sco…@e…" — 누구 계정인지 알아볼 만큼만 */
export function maskEmail(v: unknown): string {
  const s = String(v ?? "").trim();
  const at = s.indexOf("@");
  if (at <= 0) return s ? `${s.slice(0, 3)}…` : "";
  const local = s.slice(0, at);
  const domain = s.slice(at + 1);
  return `${local.slice(0, Math.min(3, Math.max(1, local.length - 1)))}…@${domain.slice(0, 1)}…`;
}
