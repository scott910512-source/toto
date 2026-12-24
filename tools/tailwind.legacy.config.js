/* app.html 전용 Tailwind 설정 (tools/build-css.mjs 가 쓴다).

   루트의 tailwind.config.js 는 새 구조(web/ + src/) 용이라 따로 둔다.
   darkMode 는 app.html 이 <html class="dark"> 를 직접 켜고 끄므로 'class'. */
export default {
  content: ["./app.html"],
  darkMode: "class",
  /* 글자색만 진하게 — 값은 app.html 의 :root / .dark 에 있다 (배경·테두리 색은 그대로) */
  theme: { extend: { textColor: {
    slate: { 400: "var(--t-dim)" }, teal: { 500: "var(--t-teal)", 600: "var(--t-teal2)" },
    violet: { 500: "var(--t-violet)" }, rose: { 500: "var(--t-rose)" },
  } } },
  plugins: [],
};
