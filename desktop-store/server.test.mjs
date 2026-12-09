/* 가짜 Supabase 를 붙여 서버를 진짜로 띄우고 HTTP 로 두드린다.
   실행: node --test desktop-store/  (npm run test:desk) */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createServer } from "./server.mjs";

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (sub, exp = Math.floor(Date.now() / 1000) + 3600) => `${b64({ alg: "HS256" })}.${b64({ sub, exp })}.sig`;
const TOK = { dad: jwt("u-dad"), mom: jwt("u-mom"), aunt: jwt("u-aunt"), other: jwt("u-other"), pending: jwt("u-pend"), expired: jwt("u-dad", 1) };

/* 가짜 Supabase: profiles 는 토큰의 sub 에 해당하는 행만, media 는 올린 사람 */
const PROFILES = {
  "u-dad": { id: "u-dad", approved: true, role: "admin", family_id: "fam-1", disabled: false },
  "u-mom": { id: "u-mom", approved: true, role: "parent", family_id: "fam-1", disabled: false },
  "u-aunt": { id: "u-aunt", approved: true, role: "family", family_id: "fam-1", disabled: false },
  "u-other": { id: "u-other", approved: true, role: "admin", family_id: "fam-9", disabled: false },
  "u-pend": { id: "u-pend", approved: false, role: "family", family_id: "fam-1", disabled: false },
};
const MEDIA = [{ storage_path: "desk:fam-1/2026/12/mom_o.jpg", uploaded_by: "u-mom" }];
let supa, srv, base, dir;
const supaCalls = [];

before(async () => {
  supa = http.createServer((req, res) => {
    supaCalls.push(req.url);
    const auth = req.headers.authorization || "";
    const tok = auth.replace("Bearer ", "");
    const sub = Object.entries(TOK).find(([, t]) => t === tok)?.[1] && JSON.parse(Buffer.from(tok.split(".")[1], "base64url").toString()).sub;
    if (!sub || !req.headers.apikey) { res.writeHead(401); return res.end("{}"); }
    const u = new URL(req.url, "http://x");
    let rows = [];
    if (u.pathname === "/rest/v1/profiles") rows = PROFILES[sub] ? [PROFILES[sub]] : [];
    if (u.pathname === "/rest/v1/media") {
      const sp = decodeURIComponent((u.searchParams.get("storage_path") || "").replace(/^eq\./, ""));
      rows = MEDIA.filter((m) => m.storage_path === sp);
    }
    res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(rows));
  });
  await new Promise((ok) => supa.listen(0, ok));
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "toto-desk-"));
  srv = createServer({
    dataDir: dir, supabaseUrl: `http://127.0.0.1:${supa.address().port}`, anonKey: "anon",
    allowedOrigins: ["https://scott910512-source.github.io"], maxMb: 1, log: () => {},
  });
  await new Promise((ok) => srv.listen(0, ok));
  base = `http://127.0.0.1:${srv.address().port}`;
});
after(async () => { srv.close(); supa.close(); await fs.rm(dir, { recursive: true, force: true }); });

const req = (method, p, { token, body, headers = {} } = {}) =>
  fetch(base + p, { method, body, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers } });

test("health 는 로그인 없이, 사용량을 준다", async () => {
  const r = await req("GET", "/health");
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.ok, true); assert.equal(typeof j.used, "number"); assert.equal(j.files, 0);
});

test("CORS: 앱 출처는 허용, 모르는 출처는 거절", async () => {
  const ok = await req("OPTIONS", "/o/fam-1/a.jpg", { headers: { Origin: "https://scott910512-source.github.io", "Access-Control-Request-Method": "PUT" } });
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get("access-control-allow-origin"), "https://scott910512-source.github.io");
  assert.match(ok.headers.get("access-control-allow-headers"), /Authorization/);
  const bad = await req("GET", "/health", { headers: { Origin: "https://evil.example" } });
  assert.equal(bad.status, 403);
});

test("토큰 없음 401 · 미승인 401 · 만료 401", async () => {
  const body = Buffer.from("hello");
  assert.equal((await req("PUT", "/o/fam-1/2026/12/a_o.jpg", { body })).status, 401);
  assert.equal((await req("PUT", "/o/fam-1/2026/12/a_o.jpg", { body, token: TOK.pending })).status, 401);
  assert.equal((await req("PUT", "/o/fam-1/2026/12/a_o.jpg", { body, token: TOK.expired })).status, 401);
  assert.equal((await req("PUT", "/o/fam-1/2026/12/a_o.jpg", { body, token: "garbage" })).status, 401);
});

test("올리고 · 크기 보고 · 받고 — 같은 가족 누구나", async () => {
  const body = Buffer.from("JPEGDATA-".repeat(100));
  const put = await req("PUT", "/o/fam-1/2026/12/dad_o.jpg", { body, token: TOK.dad, headers: { "Content-Type": "image/jpeg" } });
  assert.equal(put.status, 201);
  assert.deepEqual(await put.json(), { ok: true, bytes: body.length });
  const head = await req("HEAD", "/o/fam-1/2026/12/dad_o.jpg", { token: TOK.aunt });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("content-length"), String(body.length));
  const get = await req("GET", "/o/fam-1/2026/12/dad_o.jpg", { token: TOK.mom });
  assert.equal(get.status, 200);
  assert.equal(get.headers.get("content-type"), "image/jpeg");
  assert.equal(Buffer.compare(Buffer.from(await get.arrayBuffer()), body), 0);
  assert.equal(await fs.readFile(path.join(dir, "fam-1/2026/12/dad_o.jpg"), "utf8"), body.toString());
  const h = await (await req("GET", "/health")).json();
  assert.equal(h.files, 1); assert.equal(h.used, body.length);
});

test("다른 가족 폴더는 403, 이상한 키는 400", async () => {
  const body = Buffer.from("x");
  assert.equal((await req("PUT", "/o/fam-1/2026/12/x_o.jpg", { body, token: TOK.other })).status, 403);
  assert.equal((await req("GET", "/o/fam-1/2026/12/dad_o.jpg", { token: TOK.other })).status, 403);
  assert.equal((await req("PUT", "/o/fam-1/../etc/passwd", { body, token: TOK.dad })).status, 400);
  assert.equal((await req("PUT", "/o/fam-1/2026/12/noext", { body, token: TOK.dad })).status, 400);
  assert.equal((await req("GET", "/o/fam-1/2026/12/none_o.jpg", { token: TOK.dad })).status, 404);
});

test("너무 크면 413 이고 반쪽 파일이 남지 않는다", async () => {
  const big = Buffer.alloc(1024 * 1024 + 10, 1);
  const r = await req("PUT", "/o/fam-1/2026/12/big_o.jpg", { body: big, token: TOK.dad });
  assert.equal(r.status, 413);
  const files = await fs.readdir(path.join(dir, "fam-1/2026/12"));
  assert.ok(!files.some((f) => f.startsWith("big_o")), files.join(","));
});

test("삭제: 올린 사람 본인 또는 관리자만", async () => {
  const body = Buffer.from("momphoto");
  assert.equal((await req("PUT", "/o/fam-1/2026/12/mom_o.jpg", { body, token: TOK.mom })).status, 201);
  // 이모(family)가 엄마 사진을 지우려 함 → media 행의 uploaded_by 가 다르다
  assert.equal((await req("DELETE", "/o/fam-1/2026/12/mom_o.jpg", { token: TOK.aunt })).status, 403);
  assert.equal((await req("HEAD", "/o/fam-1/2026/12/mom_o.jpg", { token: TOK.aunt })).status, 200);
  // 본인은 된다
  assert.equal((await req("DELETE", "/o/fam-1/2026/12/mom_o.jpg", { token: TOK.mom })).status, 200);
  assert.equal((await req("HEAD", "/o/fam-1/2026/12/mom_o.jpg", { token: TOK.mom })).status, 404);
  // media 행이 없는 파일(dad_o)은 관리자만 — 이모는 403, 아빠(admin)는 200
  assert.equal((await req("DELETE", "/o/fam-1/2026/12/dad_o.jpg", { token: TOK.aunt })).status, 403);
  assert.equal((await req("DELETE", "/o/fam-1/2026/12/dad_o.jpg", { token: TOK.dad })).status, 200);
  assert.equal((await req("DELETE", "/o/fam-1/2026/12/dad_o.jpg", { token: TOK.dad })).status, 404);
});

test("가족 확인은 5분 캐시 — 같은 토큰으로 연달아 불러도 Supabase 에 한 번만 묻는다", async () => {
  const before = supaCalls.filter((u) => u.startsWith("/rest/v1/profiles")).length;
  await req("GET", "/health", { token: TOK.aunt });
  await req("HEAD", "/o/fam-1/2026/12/none.jpg", { token: TOK.aunt });
  await req("HEAD", "/o/fam-1/2026/12/none.jpg", { token: TOK.aunt });
  const after2 = supaCalls.filter((u) => u.startsWith("/rest/v1/profiles")).length;
  assert.equal(after2 - before, 0);   // 이모는 앞 테스트에서 이미 확인됐다
});
