import { describe, it, expect } from "vitest";
import { escapeHtml, safeImgSrc, maskEmail } from "./html";

describe("escapeHtml", () => {
  it("태그·따옴표·백틱·& 를 모두 바꾼다", () => {
    expect(escapeHtml(`<img src=x onerror="window.__xss=1">`)).toBe("&lt;img src=x onerror=&quot;window.__xss=1&quot;&gt;");
    expect(escapeHtml(`a&b 'c' \`d\``)).toBe("a&amp;b &#39;c&#39; &#96;d&#96;");
  });
  it("null·undefined 는 빈 문자열, 숫자는 문자열로", () => {
    expect(escapeHtml(null)).toBe("");
    expect(escapeHtml(undefined)).toBe("");
    expect(escapeHtml(3.5)).toBe("3.5");
  });
});

describe("safeImgSrc", () => {
  it("https 와 data:image(png/jpeg/gif/webp) 만 통과", () => {
    expect(safeImgSrc("https://x.supabase.co/storage/v1/a.jpg?token=1&b=2")).toBe("https://x.supabase.co/storage/v1/a.jpg?token=1&amp;b=2");
    expect(safeImgSrc("data:image/png;base64,iVBORw0KGgo=")).toBe("data:image/png;base64,iVBORw0KGgo=");
    expect(safeImgSrc("data:image/jpeg;base64,/9j/4AAQ")).toBe("data:image/jpeg;base64,/9j/4AAQ");
  });
  it("위험한 주소는 빈 문자열", () => {
    expect(safeImgSrc("javascript:alert(1)")).toBe("");
    expect(safeImgSrc("http://x.test/a.jpg")).toBe("");
    expect(safeImgSrc("data:image/svg+xml;base64,PHN2Zz4=")).toBe("");
    expect(safeImgSrc("data:text/html,<script>1</script>")).toBe("");
    expect(safeImgSrc(`x" onerror="alert(1)`)).toBe("");
    expect(safeImgSrc(null)).toBe("");
  });
  it("https 안의 따옴표도 속성 밖으로 못 나간다", () => {
    expect(safeImgSrc(`https://a.test/"onerror=1`)).not.toContain('"');
  });
});

describe("maskEmail", () => {
  it("앞 몇 글자와 도메인 첫 글자만", () => {
    expect(maskEmail("scott.kim@example.com")).toBe("sco…@e…");
    expect(maskEmail("ab@x.com")).toBe("a…@x…");
    expect(maskEmail("a@x.com")).toBe("a…@x…");
  });
  it("이상한 값", () => {
    expect(maskEmail("")).toBe("");
    expect(maskEmail(null)).toBe("");
    expect(maskEmail("noatsign")).toBe("noa…");
  });
});
