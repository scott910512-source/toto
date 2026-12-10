#!/usr/bin/env node
/* 아이패드·아이폰 사파리에서 붙여넣기가 버벅이지 않도록
   004 + 005 를 설명 없이 짧게 합친 파일과, 더 잘게 쪼갠 조각 파일을 만든다.
   006(앨범)은 004·005 다음 단계라 따로 만든다 (006-compact.sql · mobile/006-NN.sql
   · window.TotoSQL.album).

   손으로 관리하면 원본과 어긋나므로 매번 다시 만든다.
   npm run verify 가 다시 만들어 비교한다. */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, unlinkSync } from "node:fs";

const SRC = [
  "supabase/migrations/004_security_fix.sql",
  "supabase/migrations/005_storage_scope.sql",
];
const OUT_DIR = "supabase/migrations/mobile";
const OUT_ONE = "supabase/migrations/004-005-compact.sql";

/** 주석 줄과 빈 줄만 버린다. 줄 안쪽의 -- 는 건드리지 않는다. */
function strip(path) {
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((l) => {
      const s = l.trim();
      return s !== "" && !s.startsWith("--");
    })
    .map((l) => l.trimEnd())
    .join("\n");
}

const HEAD = `-- 또또 아기수첩 · 보안 수정 004 + 005 (짧은 버전)
-- 아이패드/아이폰 사파리에서 붙여넣기가 버벅이지 않도록 설명을 뺀 것입니다.
-- 설명이 달린 원본: ${SRC.join(" · ")}
-- 한 번에 전체 붙여넣고 RUN 하세요. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.
`;

const bodies = SRC.map(strip);
writeFileSync(OUT_ONE, `${HEAD}\n${bodies.join("\n\n")}\n`);

/* ── 조각내기 ─────────────────────────────────────────────────────────────
   한 조각 안에 문장이 끊기면 안 되므로, 최상위 문장 단위로 센다.
   $...$ 달러 인용 안에서는 세미콜론을 문장 끝으로 보지 않는다. */
function statements(sql) {
  const out = [];
  let buf = "";
  let tag = null;                 // 지금 열려 있는 달러 인용 태그
  const lines = sql.split("\n");
  for (const line of lines) {
    buf += (buf ? "\n" : "") + line;
    let i = 0;
    while (i < line.length) {
      if (tag) {
        const end = line.indexOf(tag, i);
        if (end === -1) break;
        i = end + tag.length;
        tag = null;
        continue;
      }
      const m = /\$[A-Za-z_]*\$/.exec(line.slice(i));
      const semi = line.indexOf(";", i);
      if (m && (semi === -1 || i + m.index < semi)) {
        tag = m[0];
        i += m.index + m[0].length;
        continue;
      }
      if (semi === -1) break;
      i = semi + 1;
      if (!tag && i >= line.length) {
        out.push(buf.trim());
        buf = "";
      }
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out.filter(Boolean);
}

const MAX_LINES = 45;             // 한 조각이 이보다 길어지면 새 조각을 시작한다
function chunkify(sqlBodies, maxLines = MAX_LINES) {
  const chunks = [];
  let cur = [];
  for (const st of sqlBodies.flatMap(statements)) {
    const curLines = cur.join("\n").split("\n").length;
    if (cur.length && curLines + st.split("\n").length > maxLines) {
      chunks.push(cur);
      cur = [];
    }
    cur.push(st);
  }
  if (cur.length) chunks.push(cur);
  return chunks;
}
const chunks = chunkify(bodies);

if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });
chunks.forEach((c, i) => {
  const n = String(i + 1).padStart(2, "0");
  const head = `-- 또또 보안 수정 · ${i + 1}/${chunks.length} 조각
-- 붙여넣기가 버벅일 때 쓰는 쪼갠 버전입니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.
`;
  writeFileSync(`${OUT_DIR}/${n}.sql`, `${head}\n${c.join("\n\n")}\n`);
});

/* ── 006 앨범 ─────────────────────────────────────────────────────────────
   004·005 를 적용한 뒤 실행하는 별도 단계. 앱의 DB 수정 카드가 "006 앨범" 으로
   따로 보여줄 수 있게 조각 번호는 004·005 다음(6번부터)으로 이어 붙인다
   (복사 표시를 기억하는 번호가 겹치지 않게). */
const SRC_006 = "supabase/migrations/006_album.sql";
const OUT_006 = "supabase/migrations/006-compact.sql";
const LABEL_006 = "006 앨범";
const body006 = strip(SRC_006);
writeFileSync(OUT_006, `-- 또또 아기수첩 · ${LABEL_006} (짧은 버전)
-- 아이패드/아이폰 사파리에서 붙여넣기가 버벅이지 않도록 설명을 뺀 것입니다.
-- 설명이 달린 원본: ${SRC_006}
-- 004·005 를 먼저 적용한 뒤, 한 번에 전체 붙여넣고 RUN 하세요. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.

${body006}
`);
// 006 은 함수가 길어 45줄로 자르면 조각이 열 개가 넘는다. 90줄(약 3천 자)이면
// 사파리 붙여넣기에도 무리가 없고, 누를 횟수가 절반으로 준다.
const chunks006 = chunkify([body006], 90);
const FIRST_006 = chunks.length + 1;
// 조각 수가 줄었을 때 예전 조각이 남아 있으면 헷갈리므로 먼저 지운다 (생성물만)
for (const f of readdirSync(OUT_DIR)) if (/^006-\d+\.sql$/.test(f)) unlinkSync(`${OUT_DIR}/${f}`);
chunks006.forEach((c, i) => {
  const n = String(i + 1).padStart(2, "0");
  const head = `-- 또또 ${LABEL_006} · ${i + 1}/${chunks006.length} 조각
-- 004·005 조각을 모두 실행한 뒤에 씁니다. 1번부터 순서대로 실행하세요.
-- 조각 하나씩 붙여넣고 RUN → 다음 조각. 여러 번 실행해도 안전합니다.
-- 이 파일은 tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.
`;
  writeFileSync(`${OUT_DIR}/006-${n}.sql`, `${head}\n${c.join("\n\n")}\n`);
});
const album = {
  id: "006",
  label: LABEL_006,
  probe: "album_features",          // 이 RPC 가 있으면 적용된 것
  requires: ["004", "005"],
  chunks: chunks006.map((c, i) => ({
    n: FIRST_006 + i,
    step: "006",
    label: LABEL_006,
    title: `${LABEL_006} ${i + 1}번`,
    sql: `-- 또또 ${LABEL_006} ${i + 1}/${chunks006.length}\n\n${c.join("\n\n")}\n`,
  })),
  all: readFileSync(OUT_006, "utf8"),
};

/* 앱 안에서 바로 복사할 수 있게 조각을 JS 로도 내보낸다.
   아이폰에서 GitHub 을 열어 텍스트를 선택하는 게 제일 고생이라,
   또또 앱 설정에서 한 번 눌러 복사하도록 만든다. */
const forApp = chunks.map((c, i) => ({
  n: i + 1,
  title: `${i + 1}번`,
  sql: `-- 또또 보안 수정 ${i + 1}/${chunks.length}\n\n${c.join("\n\n")}\n`,
}));
writeFileSync(
  "vendor/toto-sql.js",
  `/* 또또 아기수첩 · DB 보안 수정 SQL (앱에서 복사용)\n`
  + `   tools/build-compact-sql.mjs 가 만듭니다 — 손으로 고치지 마세요.\n`
  + `   원본: ${SRC.join(" · ")} · ${SRC_006}\n`
  + `   chunks/all = 004·005 보안 수정, album = 006 앨범(따로 보여줄 다음 단계) */\n`
  + `window.TotoSQL = ${JSON.stringify({ chunks: forApp, all: readFileSync(OUT_ONE, "utf8"), album }, null, 1)};\n`,
);

const one = readFileSync(OUT_ONE, "utf8");
console.log(`✅ ${OUT_ONE} — ${one.length.toLocaleString()}자 · ${one.split("\n").length}줄`);
console.log(`   vendor/toto-sql.js — ${readFileSync("vendor/toto-sql.js", "utf8").length.toLocaleString()}자`);
chunks.forEach((c, i) => {
  const t = readFileSync(`${OUT_DIR}/${String(i + 1).padStart(2, "0")}.sql`, "utf8");
  console.log(`   ${OUT_DIR}/${String(i + 1).padStart(2, "0")}.sql — ${t.split("\n").length}줄 (문장 ${c.length}개)`);
});
console.log(`✅ ${OUT_006} — ${album.all.length.toLocaleString()}자 · ${album.all.split("\n").length}줄`);
chunks006.forEach((c, i) => {
  const f = `${OUT_DIR}/006-${String(i + 1).padStart(2, "0")}.sql`;
  console.log(`   ${f} — ${readFileSync(f, "utf8").split("\n").length}줄 (문장 ${c.length}개)`);
});
