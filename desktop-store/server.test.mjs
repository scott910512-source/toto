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
const TOK = {
  dad: jwt("u-dad"), mom: jwt("u-mom"), aunt: jwt("u-aunt"), viewer: jwt("u-view"), other: jwt("u-other"),
  pending: jwt("u-pend"), expired: jwt("u-dad", 1), pa2: jwt("u-pa2"), bak: jwt("u-bak"),
};

/* 가짜 Supabase: profiles 는 토큰의 sub 에 해당하는 행만, media 는 visibleTo 로 RLS 흉내 */
const PROFILES = {
  "u-dad": { id: "u-dad", approved: true, role: "admin", family_id: "fam-1", disabled: false },
  "u-mom": { id: "u-mom", approved: true, role: "parent", family_id: "fam-1", disabled: false },
  "u-pa2": { id: "u-pa2", approved: true, role: "parent", family_id: "fam-1", disabled: false },
  "u-aunt": { id: "u-aunt", approved: true, role: "family", family_id: "fam-1", disabled: false },
  "u-view": { id: "u-view", approved: true, role: "gallery_only", family_id: "fam-1", disabled: false },
  "u-other": { id: "u-other", approved: true, role: "admin", family_id: "fam-9", disabled: false },
  "u-pend": { id: "u-pend", approved: false, role: "family", family_id: "fam-1", disabled: false },
  "u-bak": { id: "u-bak", approved: true, role: "parent", family_id: "fam-1", disabled: false },
};
const ALL = ["u-dad", "u-mom", "u-pa2", "u-aunt", "u-view", "u-bak"];
// RLS 판정 결과를 visibleTo 로 흉내 낸다
const MEDIA = [
  { id: "m-shared", storage_path: "desk:fam-1/2026/12/shared_o.jpg", uploaded_by: "u-dad", vis: "public", visibleTo: ALL },
  { id: "m-hidden", storage_path: "desk:fam-1/2026/12/hidden_o.jpg", uploaded_by: "u-dad", vis: "private", visibleTo: ["u-dad"] },
  { id: "m-plain", storage_path: "fam-1/2026/12/plain_o.jpg", uploaded_by: "u-dad", vis: "parents", visibleTo: ["u-dad", "u-mom"] },
  ...[["vpub", "public", ALL], ["vpar", "parents", ["u-dad", "u-mom"]], ["vwait", "pending", ["u-dad", "u-view"]], ["vodd", "public", ALL]].map(([n, vis, visibleTo]) => (
    { id: "m-" + n, type: "video", storage_path: `desk:fam-1/2026/12/${n}_o.mov`, uploaded_by: "u-dad", vis, visibleTo })),
  { id: "m-fake", type: "image", storage_path: "desk:fam-1/2026/12/vimg_o.mov", uploaded_by: "u-dad", vis: "public", visibleTo: ALL },
];

const PREVIEWS = [
  { id: "v-pub", preview_path: "fam-1/2026/12/pub_p.jpg", visibleTo: ALL },
  { id: "v-new", preview_path: "fam-1/2026/12/new_p.jpg", visibleTo: ALL },
  { id: "v-par", preview_path: "fam-1/2026/12/par_p.jpg", visibleTo: ["u-dad", "u-mom"] },
  { id: "v-gone", preview_path: "fam-1/2026/12/gone_p.jpg", visibleTo: ALL, gone: true },
  { id: "v-wait", preview_path: "fam-1/2026/12/wait_p.jpg", visibleTo: ["u-dad", "u-view"], vis: "pending" },
];

/* 백업 계정이 보는 자료 */
const BACKUP = {
  families: [{ id: "fam-1", name: "또또네", baby: { name: "또또", birthDate: "2026-12-01" } }],
  records: Array.from({ length: 5 }, (_, i) => ({ id: `r${i}`, type: "feed", at: `2026-12-0${i + 1}T01:00:00Z`, created_at: "2026-12-01T00:00:00Z", created_by: "u-mom", creator_name: "엄마", data: { ml: 100 + i, ...(i === 4 ? { imagePath: "fam-1/letters/r4/a_p.jpg" } : {}) } })),
  media: [
    { id: "p1", type: "image", storage_path: "desk:fam-1/2026/12/p1_o.jpg", preview_path: "fam-1/2026/12/p1_p.jpg", thumb_path: "fam-1/2026/12/p1_t.jpg", vis: "parents", uploaded_at: "2026-12-02T00:00:00Z", uploaded_by: "u-mom" },
    { id: "p2", type: "image", storage_path: "fam-1/2026/12/p2_o.jpg", preview_path: "fam-1/2026/12/p2_p.jpg", thumb_path: "fam-1/2026/12/p2_t.jpg", vis: "public", uploaded_at: "2026-12-03T00:00:00Z", uploaded_by: "u-dad" },
    { id: "p3", type: "video", storage_path: "fam-1/2026/12/p3_o.mp4", preview_path: "fam-1/2026/12/p3_p.jpg", thumb_path: "fam-1/2026/12/broken_t.jpg", vis: "public", uploaded_at: "2026-12-04T00:00:00Z", uploaded_by: "u-dad" },
  ],
  media_private: [{ media_id: "p2", gps: { lat: 37.5, lng: 127 } }],
  albums: [{ id: "a1", title: "첫 목욕", sort_order: 1, created_at: "2026-12-05T00:00:00Z" }],
};
const FILES = {
  "fam-1/2026/12/p1_p.jpg": "P1-PREVIEW", "fam-1/2026/12/p1_t.jpg": "P1-THUMB",
  "fam-1/2026/12/p2_o.jpg": "P2-ORIGINAL", "fam-1/2026/12/p2_p.jpg": "P2-PREVIEW", "fam-1/2026/12/p2_t.jpg": "P2-THUMB",
  "fam-1/letters/r4/a_p.jpg": "LETTER-PIC",
  "fam-1/2026/12/p3_o.mp4": "P3-VIDEO", "fam-1/2026/12/p3_p.jpg": "P3-PREVIEW",
  // broken_t.jpg 는 일부러 실패
};

let supa, srv, base, dir, srvB, baseB, dirB, srvC, baseC, dirC;
const supaCalls = [];
let clock = new Date("2026-12-10T00:00:00Z");   // 서울 09:00

before(async () => {
  supa = http.createServer(async (req, res) => {
    supaCalls.push(`${req.method} ${req.url}`);
    const u = new URL(req.url, "http://x");
    const json = (code, body, headers = {}) => { res.writeHead(code, { "content-type": "application/json", ...headers }); res.end(JSON.stringify(body)); };
    if (!req.headers.apikey && !u.pathname.startsWith("/storage/v1/object/sign/") ) return json(401, {});
    if (u.pathname === "/auth/v1/token" && req.method === "POST") {
      let body = ""; for await (const c of req) body += c;
      const j = JSON.parse(body);
      if (j.email === "bak@toto.test" && j.password === "pw") return json(200, { access_token: TOK.bak });
      return json(400, { error_description: "Invalid login credentials" });
    }
    if (u.pathname.startsWith("/storage/v1/object/sign/family-media/")) {
      const p = decodeURIComponent(u.pathname.slice("/storage/v1/object/sign/family-media/".length));
      if (req.method === "POST") {
        if (req.headers.authorization !== `Bearer ${TOK.bak}`) return json(401, {});
        return json(200, { signedURL: `/object/sign/family-media/${p}?token=t` });
      }
      if (!u.searchParams.get("token") || !(p in FILES)) { res.writeHead(500); return res.end("boom"); }
      res.writeHead(200, { "content-type": "image/jpeg" }); return res.end(FILES[p]);
    }
    const tok = (req.headers.authorization || "").replace("Bearer ", "");
    const sub = Object.values(TOK).includes(tok) && JSON.parse(Buffer.from(tok.split(".")[1], "base64url").toString()).sub;
    if (!sub) return json(401, {});
    const AUTHED = "/storage/v1/object/authenticated/family-media/";
    if (u.pathname.startsWith(AUTHED)) {
      const m = PREVIEWS.find((x) => x.preview_path === u.pathname.slice(AUTHED.length) && x.visibleTo.includes(sub));
      if (!m || m.gone) return json(404, {});
      res.writeHead(200, { "content-type": "image/jpeg" }); return res.end("PULLED-" + m.id);
    }
    const table = u.pathname.replace("/rest/v1/", "");
    let rows = [];
    if (table === "media" && u.searchParams.get("preview_path")) {
      const k = u.searchParams.get("preview_path").replace(/^eq\./, "");
      const noPending = u.searchParams.get("or") === "(vis.is.null,vis.neq.pending)";
      return json(200, PREVIEWS.filter((m) => m.preview_path === k && !(noPending && m.vis === "pending") && m.visibleTo.includes(sub)).map(({ id }) => ({ id })));
    }
    if (table === "profiles") rows = PROFILES[sub] ? [PROFILES[sub]] : [];
    else if (table === "media" && sub !== "u-bak") {
      const or = u.searchParams.get("or") || "";
      const wanted = [...or.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
      rows = MEDIA.filter((m) => wanted.includes(m.storage_path) && m.visibleTo.includes(sub))
        .map(({ id, uploaded_by, vis, type }) => ({ id, uploaded_by, vis, type }));
    } else if (sub === "u-bak" && BACKUP[table]) {
      const all = BACKUP[table];
      const [from, to] = (req.headers.range || `0-${all.length - 1}`).split("-").map(Number);
      if (from >= all.length && all.length) return json(416, {});
      const page = all.slice(from, to + 1);
      return json(200, page, { "content-range": `${from}-${from + page.length - 1}/${all.length}` });
    }
    json(200, rows);
  });
  await new Promise((ok) => supa.listen(0, ok));
  const supabaseUrl = `http://127.0.0.1:${supa.address().port}`;
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "toto-desk-"));
  srv = createServer({
    dataDir: dir, supabaseUrl, anonKey: "anon", minFreeMb: 0,
    allowedOrigins: ["https://scott910512-source.github.io"], maxMb: 1, log: () => {},
  });
  await new Promise((ok) => srv.listen(0, ok));
  base = `http://127.0.0.1:${srv.address().port}`;

  dirB = await fs.mkdtemp(path.join(os.tmpdir(), "toto-bak-"));
  srvB = createServer({
    dataDir: dirB, supabaseUrl, anonKey: "anon", log: () => {}, minFreeMb: 0,
    backup: { email: "bak@toto.test", password: "pw", tz: "Asia/Seoul", at: "03:30", keepDays: 30, now: () => clock, pageSize: 2 },
  });
  await new Promise((ok) => srvB.listen(0, ok));
  baseB = `http://127.0.0.1:${srvB.address().port}`;

  dirC = await fs.mkdtemp(path.join(os.tmpdir(), "toto-nobak-"));
  srvC = createServer({
    dataDir: dirC, supabaseUrl, anonKey: "anon", log: () => {},
    statfsFn: async () => ({ bavail: 100, bsize: 1024 * 1024 }),   // 여유 100 MB → MIN_FREE_MB(1024) 미만
  });
  await new Promise((ok) => srvC.listen(0, ok));
  baseC = `http://127.0.0.1:${srvC.address().port}`;
});
after(async () => {
  srv.close(); srvB.close(); srvC.close(); supa.close();
  for (const d of [dir, dirB, dirC]) await fs.rm(d, { recursive: true, force: true });
});

const reqAt = (b) => (method, p, { token, body, headers = {} } = {}) =>
  fetch(b + p, { method, body, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers } });
const req = (...a) => reqAt(base)(...a);
const reqB = (...a) => reqAt(baseB)(...a);
const reqC = (...a) => reqAt(baseC)(...a);
const exists = (p) => fs.stat(p).then(() => true, () => false);

/* ── 기본 ─────────────────────────────────────────────────────────── */

test("health: 토큰 없으면 {ok, version} 만, 부모 토큰이면 사용량까지", async () => {
  const r = await req("GET", "/health");
  assert.equal(r.status, 200);
  assert.deepEqual(Object.keys(await r.json()).sort(), ["ok", "version"]);
  const fam = await (await req("GET", "/health", { token: TOK.aunt })).json();
  assert.equal(fam.used, undefined);
  const bad = await req("GET", "/health", { token: "garbage" });
  assert.equal(bad.status, 200);
  const j = await (await req("GET", "/health", { token: TOK.mom })).json();
  assert.equal(j.ok, true); assert.equal(typeof j.used, "number"); assert.equal(j.files, 0);
  // 백업 계정 정보는 어디에도 없다
  const jb = JSON.stringify(await (await reqB("GET", "/health")).json());
  assert.ok(!/bak@|pw|backup/i.test(jb), jb);
});

test("CORS: 앱 출처는 허용(POST 포함), 모르는 출처는 거절", async () => {
  const ok = await req("OPTIONS", "/o/fam-1/a.jpg", { headers: { Origin: "https://scott910512-source.github.io", "Access-Control-Request-Method": "PUT" } });
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get("access-control-allow-origin"), "https://scott910512-source.github.io");
  assert.match(ok.headers.get("access-control-allow-headers"), /Authorization/);
  assert.match(ok.headers.get("access-control-allow-methods"), /POST/);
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

test("PUT 은 부모만 — 초대 가족(family·gallery_only)은 403", async () => {
  const body = Buffer.from("x");
  assert.equal((await req("PUT", "/o/fam-1/2026/12/aunt_o.jpg", { body, token: TOK.aunt })).status, 403);
  assert.equal((await req("PUT", "/o/fam-1/2026/12/view_o.jpg", { body, token: TOK.viewer })).status, 403);
  assert.ok(!(await exists(path.join(dir, "fam-1/2026/12/aunt_o.jpg"))));
});

test("올리고 → 본인이 바로 크기 확인(행 없어도) → 받기 · 영상 MIME 허용 · 올린 사람 기록", async () => {
  const body = Buffer.from("JPEGDATA-".repeat(100));
  const put = await req("PUT", "/o/fam-1/2026/12/new_o.jpg", { body, token: TOK.mom, headers: { "Content-Type": "image/jpeg" } });
  assert.equal(put.status, 201);
  assert.deepEqual(await put.json(), { ok: true, bytes: body.length });
  // PUT → HEAD 크기 확인 (media 행은 아직 없다) — 본인은 된다
  const head = await req("HEAD", "/o/fam-1/2026/12/new_o.jpg", { token: TOK.mom });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("content-length"), String(body.length));
  const get = await req("GET", "/o/fam-1/2026/12/new_o.jpg", { token: TOK.mom });
  assert.equal(get.status, 200);
  assert.equal(get.headers.get("content-type"), "image/jpeg");
  assert.equal(Buffer.compare(Buffer.from(await get.arrayBuffer()), body), 0);
  // 다른 부모(관리자 포함)는 행이 보이기 전엔 못 받는다
  assert.equal((await req("HEAD", "/o/fam-1/2026/12/new_o.jpg", { token: TOK.dad })).status, 403);
  const meta = JSON.parse(await fs.readFile(path.join(dir, "fam-1/2026/12/new_o.jpg.meta.json"), "utf8"));
  assert.equal(meta.uid, "u-mom"); assert.equal(meta.bytes, body.length); assert.equal(meta.mime, "image/jpeg");
  // 영상
  const v = await req("PUT", "/o/fam-1/2026/12/clip_o.mp4", { body: Buffer.from("MP4"), token: TOK.mom, headers: { "Content-Type": "video/mp4" } });
  assert.equal(v.status, 201);
  const mov = await req("PUT", "/o/fam-1/2026/12/clip_o.mov", { body: Buffer.from("MOV"), token: TOK.mom, headers: { "Content-Type": "video/quicktime" } });
  assert.equal(mov.status, 201);
  assert.equal((await req("PUT", "/o/fam-1/2026/12/x_o.jpg", { body: Buffer.from("x"), token: TOK.mom, headers: { "Content-Type": "text/html" } })).status, 415);
  assert.equal((await req("PUT", "/o/fam-1/2026/12/x_o.exe", { body: Buffer.from("x"), token: TOK.mom })).status, 415);
  // health 는 meta 를 세지 않는다
  const h = await (await req("GET", "/health", { token: TOK.mom })).json();
  assert.equal(h.files, 3); assert.equal(h.used, body.length + 6);
});

test("덮어쓰기는 409 — 원래 파일·올린 사람 기록이 그대로", async () => {
  const r = await req("PUT", "/o/fam-1/2026/12/new_o.jpg", { body: Buffer.from("EVIL"), token: TOK.dad });
  assert.equal(r.status, 409);
  assert.equal((await fs.readFile(path.join(dir, "fam-1/2026/12/new_o.jpg"), "utf8")).slice(0, 8), "JPEGDATA");
  const meta = JSON.parse(await fs.readFile(path.join(dir, "fam-1/2026/12/new_o.jpg.meta.json"), "utf8"));
  assert.equal(meta.uid, "u-mom");
  const left = await fs.readdir(path.join(dir, "fam-1/2026/12"));
  assert.ok(!left.some((f) => f.endsWith(".part")), left.join(","));
});

test("원본 GET/HEAD: 초대 가족은 403, 부모라도 RLS 로 행이 안 보이면 403, 보이면 200", async () => {
  for (const k of ["shared_o.jpg", "hidden_o.jpg", "plain_o.jpg"]) await fs.writeFile(path.join(dir, "fam-1/2026/12", k), "ORIG-" + k);
  // 가족(family·gallery_only) — 행이 보여도 원본은 못 받는다
  assert.equal((await req("GET", "/o/fam-1/2026/12/shared_o.jpg", { token: TOK.aunt })).status, 403);
  assert.equal((await req("HEAD", "/o/fam-1/2026/12/shared_o.jpg", { token: TOK.viewer })).status, 403);
  // 부모: 공개 행은 된다
  assert.equal((await req("GET", "/o/fam-1/2026/12/shared_o.jpg", { token: TOK.mom })).status, 200);
  // 나만보기(아빠) — 엄마에겐 행이 안 보임 → 403, 아빠는 200
  assert.equal((await req("GET", "/o/fam-1/2026/12/hidden_o.jpg", { token: TOK.mom })).status, 403);
  assert.equal((await req("GET", "/o/fam-1/2026/12/hidden_o.jpg", { token: TOK.dad })).status, 200);
  // desk: 접두사 없이 storage_path 에 키 그대로 적힌 행도 찾는다
  assert.equal((await req("GET", "/o/fam-1/2026/12/plain_o.jpg", { token: TOK.mom })).status, 200);
  assert.equal((await req("GET", "/o/fam-1/2026/12/plain_o.jpg", { token: TOK.pa2 })).status, 403);
  // media 조회는 or=(…) 로, 키를 따옴표로 감싸 인코딩해서
  const q = supaCalls.filter((c) => c.includes("/rest/v1/media?")).pop();
  assert.match(q, /select=id,uploaded_by,vis&or=(?:%28|\()storage_path\.eq\.%22desk%3Afam-1%2F2026%2F12%2F/);
});

test("원본 열람 결정은 잠깐 캐시된다 (같은 토큰·키로 두 번째는 Supabase 를 안 부른다)", async () => {
  const n = () => supaCalls.filter((c) => c.includes("/rest/v1/media?")).length;
  await req("HEAD", "/o/fam-1/2026/12/shared_o.jpg", { token: TOK.pa2 });
  const a = n();
  await req("HEAD", "/o/fam-1/2026/12/shared_o.jpg", { token: TOK.pa2 });
  assert.equal(n(), a);
});

test("다른 가족 폴더는 403, 이상한 키는 400", async () => {
  const body = Buffer.from("x");
  assert.equal((await req("PUT", "/o/fam-1/2026/12/x_o.jpg", { body, token: TOK.other })).status, 403);
  assert.equal((await req("GET", "/o/fam-1/2026/12/shared_o.jpg", { token: TOK.other })).status, 403);
  assert.equal((await req("PUT", "/o/fam-1/../etc/passwd", { body, token: TOK.dad })).status, 400);
  assert.equal((await req("PUT", "/o/fam-1%2F..%2F..%2Fetc%2Fx.jpg", { body, token: TOK.dad })).status, 400);
  assert.equal((await req("PUT", "/o/fam-1%252f..%252fx.jpg", { body, token: TOK.dad })).status, 400);
  assert.equal((await req("PUT", "/o/fam-1%5C..%5Cx.jpg", { body, token: TOK.dad })).status, 400);
  assert.equal((await req("GET", "/o/fam-1/%E0%A4%A.jpg", { token: TOK.dad })).status, 400);
  assert.equal((await req("PUT", "/o/fam-1/2026/12/noext", { body, token: TOK.dad })).status, 400);
  assert.equal((await req("GET", "/o/fam-1/2026/12/new_o.jpg.meta.json", { token: TOK.mom })).status, 400);
  assert.equal((await req("GET", "/o/mirror/fam-1/x.jpg", { token: TOK.dad })).status, 400);
  assert.equal((await req("GET", "/o/fam-1/2026/12/none_o.jpg", { token: TOK.dad })).status, 403);
});

test("심볼릭 링크로 /data 밖으로 못 나간다 (폴더 링크·파일 링크 둘 다)", async () => {
  const outside = await fs.mkdtemp(path.join(os.tmpdir(), "toto-outside-"));
  try {
    await fs.writeFile(path.join(outside, "secret.jpg"), "SECRET");
    await fs.mkdir(path.join(dir, "fam-1"), { recursive: true });
    await fs.symlink(outside, path.join(dir, "fam-1", "escape"));
    // 폴더 링크를 통한 쓰기·읽기
    assert.equal((await req("PUT", "/o/fam-1/escape/new.jpg", { body: Buffer.from("x"), token: TOK.dad })).status, 400);
    assert.equal((await req("PUT", "/o/fam-1/escape/sub/new.jpg", { body: Buffer.from("x"), token: TOK.dad })).status, 400);
    assert.ok(!(await exists(path.join(outside, "new.jpg"))));
    assert.ok(!(await exists(path.join(outside, "sub"))));
    // 파일 링크: 행이 보이는(own PUT 기록) 키라도 실제 파일이 밖이면 404
    await fs.symlink(path.join(outside, "secret.jpg"), path.join(dir, "fam-1/2026/12/link_o.jpg"));
    MEDIA.push({ id: "m-link", storage_path: "desk:fam-1/2026/12/link_o.jpg", uploaded_by: "u-dad", vis: "public", visibleTo: ALL });
    const r = await req("GET", "/o/fam-1/2026/12/link_o.jpg", { token: TOK.dad });
    assert.equal(r.status, 404);
    assert.notEqual(await r.text(), "SECRET");
  } finally { await fs.rm(outside, { recursive: true, force: true }); }
});

test("너무 크면 413 이고 반쪽 파일이 남지 않는다", async () => {
  const big = Buffer.alloc(1024 * 1024 + 10, 1);
  const r = await req("PUT", "/o/fam-1/2026/12/big_o.jpg", { body: big, token: TOK.dad });
  assert.equal(r.status, 413);
  const files = await fs.readdir(path.join(dir, "fam-1/2026/12"));
  assert.ok(!files.some((f) => f.startsWith("big_o")), files.join(","));
});

test("여유 공간이 MIN_FREE_MB 밑이면 507", async () => {
  const r = await reqC("PUT", "/o/fam-1/2026/12/z_o.jpg", { body: Buffer.from("x"), token: TOK.dad });
  assert.equal(r.status, 507);
  assert.ok(!(await exists(path.join(dirC, "fam-1/2026/12/z_o.jpg"))));
});

/** 본문을 다 보내지 않고 붙잡아 두는 PUT */
function stalledPut(key, token) {
  const u = new URL(base);
  const r = http.request({ host: u.hostname, port: u.port, method: "PUT", path: `/o/${key}`, headers: { Authorization: `Bearer ${token}`, "Content-Length": 10, "Content-Type": "image/jpeg" } });
  const done = new Promise((ok) => { r.on("response", (res) => { res.resume(); ok(res.statusCode); }); r.on("error", () => ok(0)); });
  r.write("12345");
  return { finish: () => { r.end("67890"); return done; }, done };
}
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

test("동시 업로드 제한: 한 사람 8개, 전체 12개 — 넘으면 429", async () => {
  const dad = Array.from({ length: 8 }, (_, i) => stalledPut(`fam-1/2026/12/d${i}_o.jpg`, TOK.dad));
  await pause(200);
  assert.equal((await req("PUT", "/o/fam-1/2026/12/c3_o.jpg", { body: Buffer.from("x"), token: TOK.dad })).status, 429);
  const mom = Array.from({ length: 4 }, (_, i) => stalledPut(`fam-1/2026/12/m${i}_o.jpg`, TOK.mom));
  await pause(200);
  assert.equal((await req("PUT", "/o/fam-1/2026/12/c6_o.jpg", { body: Buffer.from("x"), token: TOK.pa2 })).status, 429);
  assert.deepEqual(await Promise.all([...dad, ...mom].map((u) => u.finish())), Array(12).fill(201));
  // 풀리면 다시 된다
  assert.equal((await req("PUT", "/o/fam-1/2026/12/c3_o.jpg", { body: Buffer.from("x"), token: TOK.dad })).status, 201);
});

test("멈춘 업로드는 끊어서 자리를 돌려준다", async () => {
  const d = await fs.mkdtemp(path.join(os.tmpdir(), "toto-idle-"));
  const s = createServer({
    dataDir: d, supabaseUrl: `http://127.0.0.1:${supa.address().port}`, anonKey: "anon", minFreeMb: 0,
    maxPutsPerUser: 1, idleMs: 300, log: () => {},
  });
  await new Promise((ok) => s.listen(0, ok));
  const url = `http://127.0.0.1:${s.address().port}/o/fam-1/2026/12/`;
  const put = (name) => fetch(url + name, { method: "PUT", headers: { Authorization: `Bearer ${TOK.dad}`, "Content-Type": "image/jpeg" }, body: Buffer.from("x") });
  try {
    const r = http.request({ host: "127.0.0.1", port: s.address().port, method: "PUT", path: "/o/fam-1/2026/12/s1_o.jpg", headers: { Authorization: `Bearer ${TOK.dad}`, "Content-Length": 10, "Content-Type": "image/jpeg" } });
    const closed = new Promise((ok) => { r.on("error", ok); r.on("close", ok); r.on("response", (res) => res.resume()); });
    r.write("12345");                       // 반만 보내고 멈춘다
    await pause(100);
    assert.equal((await put("s2_o.jpg")).status, 429);
    await closed;
    await pause(200);
    assert.equal((await put("s2_o.jpg")).status, 201);
    const left = await fs.readdir(path.join(d, "fam-1", "2026", "12"));
    assert.deepEqual(left.filter((f) => f.startsWith("s1_") || f.endsWith(".part")), []);
  } finally { s.closeAllConnections?.(); s.close(); await fs.rm(d, { recursive: true, force: true }); }
});

test("삭제: 관리자 또는 meta 의 올린 사람만 — 위조된 media 행으로는 못 지운다", async () => {
  // 엄마가 올린 new_o.jpg — pa2(다른 부모)가 자기 이름으로 desk: 행을 위조해 넣었다고 치자
  MEDIA.push({ id: "m-forged", storage_path: "desk:fam-1/2026/12/new_o.jpg", uploaded_by: "u-pa2", vis: "public", visibleTo: ["u-pa2"] });
  assert.equal((await req("DELETE", "/o/fam-1/2026/12/new_o.jpg", { token: TOK.pa2 })).status, 403);
  assert.equal((await req("DELETE", "/o/fam-1/2026/12/new_o.jpg", { token: TOK.aunt })).status, 403);
  assert.ok(await exists(path.join(dir, "fam-1/2026/12/new_o.jpg")));
  // 본인은 된다 — meta 도 같이 지워진다
  assert.equal((await req("DELETE", "/o/fam-1/2026/12/new_o.jpg", { token: TOK.mom })).status, 200);
  assert.ok(!(await exists(path.join(dir, "fam-1/2026/12/new_o.jpg.meta.json"))));
  assert.equal((await req("DELETE", "/o/fam-1/2026/12/new_o.jpg", { token: TOK.mom })).status, 403); // meta 없음 → 관리자만
  // meta 없는 옛 파일(shared_o) — 부모라도 관리자만
  assert.equal((await req("DELETE", "/o/fam-1/2026/12/shared_o.jpg", { token: TOK.mom })).status, 403);
  assert.equal((await req("DELETE", "/o/fam-1/2026/12/shared_o.jpg", { token: TOK.dad })).status, 200);
  assert.equal((await req("DELETE", "/o/fam-1/2026/12/shared_o.jpg", { token: TOK.dad })).status, 404);
  // 지운 뒤엔 같은 이름으로 다시 올릴 수 있다
  assert.equal((await req("PUT", "/o/fam-1/2026/12/shared_o.jpg", { body: Buffer.from("again"), token: TOK.dad })).status, 201);
});

test("가족 확인은 1분 캐시 — 같은 토큰으로 연달아 불러도 Supabase 에 한 번만 묻는다", async () => {
  const before2 = supaCalls.filter((u) => u.includes("/rest/v1/profiles")).length;
  await req("GET", "/health", { token: TOK.aunt });
  await req("HEAD", "/o/fam-1/2026/12/none.jpg", { token: TOK.aunt });
  await req("HEAD", "/o/fam-1/2026/12/none.jpg", { token: TOK.aunt });
  const after2 = supaCalls.filter((u) => u.includes("/rest/v1/profiles")).length;
  assert.equal(after2 - before2, 0);   // 이모는 앞 테스트에서 이미 확인됐다
});

test("실패한 토큰도 잠깐 기억 — 가짜 토큰을 연달아 보내도 Supabase 에 한 번만 묻는다", async () => {
  const fake = jwt("u-nobody-" + Date.now());
  const n = () => supaCalls.filter((u) => u.includes("/rest/v1/profiles")).length;
  const b = n();
  for (let i = 0; i < 3; i++) assert.equal((await req("HEAD", "/o/fam-1/2026/12/none.jpg", { token: fake })).status, 401);
  assert.equal(n() - b, 1);
});

/* ── 백업 ─────────────────────────────────────────────────────────── */

test("백업 꺼짐: 계정이 없으면 status 가 그렇게 말하고, run 은 503", async () => {
  const s = await (await reqC("GET", "/backup/status", { token: TOK.mom })).json();
  assert.equal(s.enabled, false); assert.equal(s.running, false); assert.equal(s.lastRun, null);
  assert.equal(s.nextRunAt, null); assert.match(s.reason, /TOTO_BACKUP_EMAIL/);
  assert.equal((await reqC("POST", "/backup/run", { token: TOK.dad })).status, 503);
  assert.equal(srvC.backup.tick(), null);
});

test("백업 권한: status 는 부모, run 은 관리자만", async () => {
  assert.equal((await reqB("GET", "/backup/status")).status, 401);
  assert.equal((await reqB("GET", "/backup/status", { token: TOK.aunt })).status, 403);
  assert.equal((await reqB("GET", "/backup/status", { token: TOK.viewer })).status, 403);
  assert.equal((await reqB("GET", "/backup/status", { token: TOK.mom })).status, 200);
  assert.equal((await reqB("POST", "/backup/run", { token: TOK.mom })).status, 403);
  assert.equal((await reqB("POST", "/backup/run", { token: TOK.aunt })).status, 403);
  assert.equal((await reqB("GET", "/backup/run", { token: TOK.dad })).status, 405);
  const s = await (await reqB("GET", "/backup/status", { token: TOK.mom })).json();
  assert.equal(s.enabled, true); assert.equal(s.keepDays, 30); assert.equal(s.lastRun, null);
  // 지금 서울 09:00 → 다음은 내일 03:30 KST = 2026-12-10T18:30Z
  assert.equal(s.nextRunAt, "2026-12-10T18:30:00.000Z");
});

test("백업 실행: 날짜 폴더 JSON + manifest + 미러, desk: 건너뜀, 실패 하나는 버팀, 오래된 폴더 정리", async () => {
  const bdir = path.join(dirB, "backups");
  await fs.mkdir(path.join(bdir, "2026-10-01"), { recursive: true });
  await fs.writeFile(path.join(bdir, "2026-10-01", "records.json"), "[]");
  await fs.mkdir(path.join(bdir, "2026-11-20"), { recursive: true });   // 30일 안 — 남는다
  await fs.mkdir(path.join(dirB, "mirror/fam-1/old"), { recursive: true });
  await fs.writeFile(path.join(dirB, "mirror/fam-1/old/keep_t.jpg"), "OLD");
  await fs.mkdir(path.join(dirB, "fam-1/2026/12"), { recursive: true });
  await fs.writeFile(path.join(dirB, "fam-1/2026/12/p1_o.jpg"), "DESK-ORIGINAL");

  const r = await reqB("POST", "/backup/run", { token: TOK.dad });
  assert.equal(r.status, 202);
  assert.deepEqual(await r.json(), { ok: true, started: true });
  assert.equal((await reqB("POST", "/backup/run", { token: TOK.dad })).status, 409);
  const running = await (await reqB("GET", "/backup/status", { token: TOK.mom })).json();
  assert.equal(running.running, true);
  const info = await srvB.backup.whenIdle();
  assert.equal(info.ok, true, info.error);

  const day = path.join(bdir, "2026-12-10");
  const read = async (f) => JSON.parse(await fs.readFile(path.join(day, f), "utf8"));
  assert.equal((await read("records.json")).length, 5);            // 페이지 2개씩 3번
  assert.equal((await read("media.json")).length, 3);
  assert.equal((await read("albums.json")).length, 1);
  assert.equal((await read("family.json")).id, "fam-1");
  const app = await read("backup-2026-12-10.json");
  assert.equal(app.version, 3); assert.equal(app.records.length, 5); assert.equal(app.records[0].ml, 100);
  assert.equal(app.photos.length, 3); assert.equal(app.photos[0].url, ""); assert.equal(app.photos[0].storagePath, "desk:fam-1/2026/12/p1_o.jpg");
  assert.equal(app.baby.name, "또또");
  assert.deepEqual(app.photos.find((p) => p.id === "p2").gps, { lat: 37.5, lng: 127 });   // 위치는 따로 있는 표에서 합친다
  const man = await read("manifest.json");
  assert.deepEqual(man.counts, { records: 5, media: 3, albums: 1, files: 9, downloaded: 8, skipped: 0, failed: 1 });
  assert.ok(man.startedAt && man.finishedAt && man.app.includes("toto-desktop-store"));
  const crypto = await import("node:crypto");
  for (const f of ["records.json", "media.json", "albums.json", "family.json", "backup-2026-12-10.json"]) {
    const buf = await fs.readFile(path.join(day, f));
    assert.equal(man.files[f].sha256, crypto.createHash("sha256").update(buf).digest("hex"), f);
  }
  // 미러: Supabase 파일만, desk: 는 안 받는다
  const m = (p) => path.join(dirB, "mirror", p);
  assert.equal(await fs.readFile(m("fam-1/2026/12/p2_o.jpg"), "utf8"), "P2-ORIGINAL");
  assert.equal(await fs.readFile(m("fam-1/2026/12/p1_t.jpg"), "utf8"), "P1-THUMB");
  assert.equal(await fs.readFile(m("fam-1/2026/12/p3_o.mp4"), "utf8"), "P3-VIDEO");
  assert.ok(!(await exists(m("fam-1/2026/12/p1_o.jpg"))));
  assert.ok(!(await exists(m("fam-1/2026/12/broken_t.jpg"))));
  assert.ok(!supaCalls.some((c) => c.includes("p1_o.jpg")), "desk 원본은 Supabase 에 묻지도 않는다");
  // 정리: 오래된 날짜 폴더만 지우고 미러·원본은 그대로
  assert.ok(!(await exists(path.join(bdir, "2026-10-01"))));
  assert.ok(await exists(path.join(bdir, "2026-11-20")));
  assert.ok(await exists(path.join(dirB, "mirror/fam-1/old/keep_t.jpg")));
  assert.ok(await exists(path.join(dirB, "fam-1/2026/12/p1_o.jpg")));
  // 상태 + 재시작해도 남는 기록
  const s = await (await reqB("GET", "/backup/status", { token: TOK.mom })).json();
  assert.equal(s.running, false);
  assert.equal(s.lastRun.ok, true);
  assert.deepEqual(s.lastRun.counts, { records: 5, media: 3, albums: 1, files: 9, downloaded: 8, skipped: 0, failed: 1 });
  assert.ok(s.lastRun.bytes > 0 && s.lastRun.startedAt && s.lastRun.finishedAt);
  assert.equal(s.ok, true); assert.deepEqual(s.counts, s.lastRun.counts);
  const persisted = JSON.parse(await fs.readFile(path.join(bdir, "last-run.json"), "utf8"));
  assert.equal(persisted.ok, true); assert.equal(persisted.date, "2026-12-10");
  assert.ok(!JSON.stringify(persisted).includes("bak@toto.test"));
  // health 의 사용량은 백업·미러를 세지 않는다 (원본 1개)
  const h = await (await reqB("GET", "/health", { token: TOK.dad })).json();
  assert.equal(h.files, 1);
});

test("두 번째 실행은 이미 받은 미러 파일을 건너뛴다", async () => {
  const signsBefore = supaCalls.filter((c) => c.startsWith("POST /storage/v1/object/sign/")).length;
  const r = srvB.backup.run();
  assert.equal(r.started, true);
  const info = await r.promise;
  assert.equal(info.ok, true);
  assert.deepEqual(info.counts, { records: 5, media: 3, albums: 1, files: 9, downloaded: 0, skipped: 8, failed: 1 });
  const signs = supaCalls.filter((c) => c.startsWith("POST /storage/v1/object/sign/")).length - signsBefore;
  assert.equal(signs, 1);   // 실패했던 파일만 다시 시도
});

test("스케줄러: BACKUP_AT 에 하루 한 번, 시작 2분 뒤 오늘 것이 없으면 한 번", async () => {
  const d = await fs.mkdtemp(path.join(os.tmpdir(), "toto-sched-"));
  let now = new Date("2026-12-11T00:00:00Z");   // 서울 12-11 09:00
  const s = createServer({
    dataDir: d, supabaseUrl: `http://127.0.0.1:${supa.address().port}`, anonKey: "anon", log: () => {},
    backup: { email: "bak@toto.test", password: "pw", tz: "Asia/Seoul", at: "03:30", now: () => now },
  });
  try {
    const b = s.backup;
    assert.equal(b.tick(), null);                     // 막 시작 — 아직
    now = new Date(now.getTime() + 2 * 60_000);
    const r1 = b.tick();                              // 2분 뒤, 오늘 것 없음 → 실행
    assert.ok(r1 && r1.started);
    await r1.promise;
    assert.ok(await exists(path.join(d, "backups/2026-12-11/manifest.json")));
    now = new Date(now.getTime() + 60_000);
    assert.equal(b.tick(), null);                     // 따라잡기는 한 번뿐
    now = new Date("2026-12-11T18:29:00Z");           // 서울 12-12 03:29
    assert.equal(b.tick(), null);
    now = new Date("2026-12-11T18:30:00Z");           // 03:30
    const r2 = b.tick();
    assert.ok(r2 && r2.started);
    assert.equal(b.tick(), null);                     // 돌고 있는 동안은 또 안 돈다
    await r2.promise;
    now = new Date("2026-12-11T18:31:00Z");
    assert.equal(b.tick(), null);                     // 오늘은 이미 했다
    assert.ok(await exists(path.join(d, "backups/2026-12-12/records.json")));
    assert.equal(b.status().nextRunAt, "2026-12-12T18:30:00.000Z");
  } finally { s.close(); await fs.rm(d, { recursive: true, force: true }); }
});

test("백업 계정 비밀번호가 틀리면 실패로 남지만 서버는 그대로", async () => {
  const d = await fs.mkdtemp(path.join(os.tmpdir(), "toto-badpw-"));
  const s = createServer({
    dataDir: d, supabaseUrl: `http://127.0.0.1:${supa.address().port}`, anonKey: "anon", log: () => {},
    backup: { email: "bak@toto.test", password: "wrong" },
  });
  try {
    const info = await s.backup.run().promise;
    assert.equal(info.ok, false);
    assert.match(info.error, /로그인 실패/);
    assert.ok(!info.error.includes("bak@toto.test"));
    assert.equal(s.backup.status().lastRun.ok, false);
  } finally { s.close(); await fs.rm(d, { recursive: true, force: true }); }
});

/* ── 영상: 부분 전송 · 임시 주소 · 첫 장면 ─────────────────────────── */
const VKEY = "fam-1/2026/12/vrange_o.mp4";
const VBODY = Buffer.from("0123456789ABCDEF");
const putVideo = (r, key = VKEY) => r("PUT", `/o/${key}`, { token: TOK.dad, body: VBODY, headers: { "Content-Type": "video/mp4" } });

test("영상: 부분 전송(Range) — 다 받기 전에 재생할 수 있게 나눠 준다", async () => {
  assert.equal((await putVideo(req)).status, 201);
  const all = await req("GET", `/o/${VKEY}`, { token: TOK.dad });
  assert.equal(all.status, 200);
  assert.equal(all.headers.get("accept-ranges"), "bytes");
  assert.equal(await all.text(), "0123456789ABCDEF");
  const cases = [["bytes=4-7", "4567", "bytes 4-7/16"], ["bytes=-3", "DEF", "bytes 13-15/16"], ["bytes=10-", "ABCDEF", "bytes 10-15/16"], ["bytes=5-999", "56789ABCDEF", "bytes 5-15/16"]];
  for (const [range, text, cr] of cases) {
    const r = await req("GET", `/o/${VKEY}`, { token: TOK.dad, headers: { Range: range } });
    assert.equal(r.status, 206, range);
    assert.equal(r.headers.get("content-range"), cr);
    assert.equal(r.headers.get("content-type"), "video/mp4");
    assert.equal(await r.text(), text);
  }
  const past = await req("GET", `/o/${VKEY}`, { token: TOK.dad, headers: { Range: "bytes=99-" } });
  assert.equal(past.status, 416);
  assert.equal(past.headers.get("content-range"), "bytes */16");
  const odd = await req("GET", `/o/${VKEY}`, { token: TOK.dad, headers: { Range: "bytes=a-b" } });
  assert.equal(odd.status, 200);   // 못 알아듣는 Range 는 통째로
  const head = await req("HEAD", `/o/${VKEY}`, { token: TOK.dad });
  assert.equal(head.headers.get("content-length"), "16");
});

test("영상 임시 주소: 부모만 받고, 그 영상 하나만 토큰 없이 읽는다", async () => {
  assert.equal((await req("POST", `/sign/${VKEY}`)).status, 401);
  assert.equal((await req("POST", `/sign/${VKEY}`, { token: TOK.viewer })).status, 403);   // 관람 계정
  assert.equal((await req("POST", `/sign/${VKEY}`, { token: TOK.other })).status, 403);    // 다른 가족
  assert.equal((await req("POST", `/sign/${VKEY}`, { token: TOK.mom })).status, 403);      // media 행이 안 보이는 부모
  assert.equal((await req("GET", `/sign/${VKEY}`, { token: TOK.dad })).status, 405);
  assert.equal((await req("POST", "/sign/fam-1/2026/12/shared_o.jpg", { token: TOK.dad })).status, 400);   // 사진에는 안 만든다
  assert.equal((await req("POST", "/sign/fam-1/2026/12/nofile_o.mp4", { token: TOK.dad })).status, 403);

  const j = await (await req("POST", `/sign/${VKEY}`, { token: TOK.dad })).json();
  assert.match(j.path, /^\/o\/fam-1\/2026\/12\/vrange_o\.mp4\?st=\d{13}\.[\w-]{43}$/);
  assert.ok(j.expiresAt > Date.now() && j.expiresAt <= Date.now() + 600_000);
  const ok = await fetch(base + j.path, { headers: { Range: "bytes=0-3" } });
  assert.equal(ok.status, 206);
  assert.equal(await ok.text(), "0123");
  assert.equal((await fetch(base + j.path, { method: "HEAD" })).status, 200);

  const st = j.path.split("?st=")[1];
  assert.equal((await putVideo(req, "fam-1/2026/12/vrange2_o.mp4")).status, 201);
  assert.equal((await fetch(`${base}/o/fam-1/2026/12/vrange2_o.mp4?st=${st}`)).status, 403);   // 다른 영상에는 안 통한다
  assert.equal((await fetch(`${base}/o/fam-1/2026/12/shared_o.jpg?st=${st}`)).status, 403);
  const [exp, sig] = st.split(".");
  assert.equal((await fetch(`${base}/o/${VKEY}?st=${Number(exp) + 60000}.${sig}`)).status, 403);   // 기한을 늘려 보기
  assert.equal((await fetch(`${base}/o/${VKEY}?st=${exp}.${sig.slice(0, -1)}${sig.endsWith("A") ? "B" : "A"}`)).status, 403);
  assert.equal((await fetch(`${base}/o/${VKEY}?st=`)).status, 403);
  assert.equal((await fetch(base + j.path, { method: "DELETE" })).status, 405);   // 읽기만
  assert.equal((await fetch(base + j.path, { method: "PUT", body: "x" })).status, 405);
  assert.equal((await req("GET", `/o/${VKEY}`)).status, 401);   // 서명 없이는 여전히 로그인이 필요

  // 다시 켠 서버(비밀값이 새로 생김)는 옛 주소를 받지 않고, 기한이 지나면 끝
  const s2 = createServer({ dataDir: dir, supabaseUrl: `http://127.0.0.1:${supa.address().port}`, anonKey: "anon", minFreeMb: 0, log: () => {}, signTtlSec: 1 });
  await new Promise((ok2) => s2.listen(0, ok2));
  const b2 = `http://127.0.0.1:${s2.address().port}`;
  try {
    assert.equal((await fetch(b2 + j.path)).status, 403);
    const k = await (await reqAt(b2)("POST", `/sign/${VKEY}`, { token: TOK.dad })).json();
    assert.equal((await fetch(b2 + k.path)).status, 200);
    await pause(1200);
    assert.equal((await fetch(b2 + k.path)).status, 403);
  } finally { s2.close(); }
});

test("영상 첫 장면: ffmpeg 결과를 jpg 로 주고, 없으면 501", async () => {
  const calls = []; let mode = "ok";
  const jpg = (n) => Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(200, n)]);
  const s3 = createServer({
    dataDir: dir, supabaseUrl: `http://127.0.0.1:${supa.address().port}`, anonKey: "anon", minFreeMb: 0, log: () => {},
    frameFn: async (file, side, q, at) => {
      calls.push({ file: path.basename(file), side, at });
      if (mode === "enoent") throw Object.assign(new Error("spawn ffmpeg ENOENT"), { code: "ENOENT" });
      if (mode === "fail") throw new Error("Invalid data");
      if (mode === "short" && at > 0) return Buffer.alloc(0);
      return jpg(side === 400 ? 1 : 2);
    },
  });
  await new Promise((ok) => s3.listen(0, ok));
  const r3 = reqAt(`http://127.0.0.1:${s3.address().port}`);
  try {
    const key = "fam-1/2026/12/frame_o.mov";
    assert.equal((await r3("PUT", `/o/${key}`, { token: TOK.dad, body: VBODY, headers: { "Content-Type": "video/quicktime" } })).status, 201);
    const t = await r3("GET", `/o/${key}?frame=t`, { token: TOK.dad });
    assert.equal(t.status, 200);
    assert.equal(t.headers.get("content-type"), "image/jpeg");
    assert.equal((await t.arrayBuffer()).byteLength, 202);
    assert.deepEqual(calls.at(-1), { file: "frame_o.mov", side: 400, at: 0.1 });
    await r3("GET", `/o/${key}?frame=p`, { token: TOK.dad });
    assert.equal(calls.at(-1).side, 1280);
    assert.equal((await r3("GET", `/o/${key}?frame=x`, { token: TOK.dad })).status, 400);
    assert.equal((await r3("GET", "/o/fam-1/2026/12/shared_o.jpg?frame=p", { token: TOK.dad })).status, 400);   // 사진은 아니다
    assert.equal((await r3("GET", `/o/${key}?frame=p`)).status, 401);
    assert.equal((await r3("GET", `/o/${key}?frame=p`, { token: TOK.viewer })).status, 403);
    assert.equal((await r3("GET", "/o/fam-1/2026/12/gone_o.mp4?frame=p", { token: TOK.dad })).status, 403);
    mode = "short"; calls.length = 0;   // 0.1초보다 짧은 영상 → 맨 앞에서 다시
    assert.equal((await r3("GET", `/o/${key}?frame=t`, { token: TOK.dad })).status, 200);
    assert.deepEqual(calls.map((c) => c.at), [0.1, 0]);
    mode = "enoent";
    assert.equal((await r3("GET", `/o/${key}?frame=t`, { token: TOK.dad })).status, 501);
    mode = "fail";
    assert.equal((await r3("GET", `/o/${key}?frame=t`, { token: TOK.dad })).status, 422);
  } finally { s3.close(); }
});

test("미리보기: 보이는 가족에게만 백업 사본을 준다 — 초대 가족도, 원본은 여전히 부모만", async () => {
  await fs.mkdir(path.join(dir, "mirror/fam-1/2026/12"), { recursive: true });
  await fs.writeFile(path.join(dir, "mirror/fam-1/2026/12/pub_p.jpg"), "MIRROR-PUB");
  await fs.writeFile(path.join(dir, "mirror/fam-1/2026/12/par_p.jpg"), "MIRROR-PAR");
  const pulls = () => supaCalls.filter((c) => c.includes("/object/authenticated/")).length;
  const n0 = pulls();
  for (const token of [TOK.dad, TOK.mom, TOK.aunt, TOK.viewer]) {
    const r = await req("GET", "/p/fam-1/2026/12/pub_p.jpg", { token });
    assert.equal(r.status, 200); assert.equal(r.headers.get("content-type"), "image/jpeg");
    assert.equal(await r.text(), "MIRROR-PUB");
  }
  assert.equal(pulls(), n0);                                   // Supabase 에서 안 받았다
  assert.equal((await req("GET", "/p/fam-1/2026/12/par_p.jpg", { token: TOK.mom })).status, 200);
  for (const token of [TOK.aunt, TOK.viewer]) assert.equal((await req("GET", "/p/fam-1/2026/12/par_p.jpg", { token })).status, 403);
  assert.equal((await req("GET", "/p/fam-1/2026/12/pub_p.jpg", { token: TOK.other })).status, 403);   // 남의 가족
  for (const token of [undefined, TOK.pending, TOK.expired, "junk"]) assert.equal((await req("GET", "/p/fam-1/2026/12/pub_p.jpg", { token })).status, 401);
});

test("미리보기: 사본이 없으면 한 번만 받아 두고 나눠 준다", async () => {
  const pulls = () => supaCalls.filter((c) => c.includes("/object/authenticated/") && c.includes("new_p.jpg")).length;
  const rs = await Promise.all([TOK.aunt, TOK.dad, TOK.viewer].map((token) => req("GET", "/p/fam-1/2026/12/new_p.jpg", { token })));
  for (const r of rs) { assert.equal(r.status, 200); assert.equal(await r.text(), "PULLED-v-new"); }
  assert.equal(await (await req("GET", "/p/fam-1/2026/12/new_p.jpg", { token: TOK.mom })).text(), "PULLED-v-new");
  assert.equal(pulls(), 1);
  assert.equal(await fs.readFile(path.join(dir, "mirror/fam-1/2026/12/new_p.jpg"), "utf8"), "PULLED-v-new");
  assert.equal((await req("GET", "/p/fam-1/2026/12/gone_p.jpg", { token: TOK.dad })).status, 404);
});

test("미리보기: _p.jpg 만, 읽기만, 폴더 밖으로 못 나간다", async () => {
  for (const k of ["fam-1/2026/12/shared_o.jpg", "fam-1/2026/12/x_t.jpg", "fam-1%2F..%2F..%2Fx_p.jpg", "mirror/fam-1/2026/12/pub_p.jpg", "backups/x_p.jpg"])
    assert.equal((await req("GET", `/p/${k}`, { token: TOK.dad })).status, 400, k);
  for (const m of ["PUT", "DELETE", "POST"]) assert.equal((await req(m, "/p/fam-1/2026/12/pub_p.jpg", { token: TOK.dad })).status, 405);
});

/* ── 1.3.1 보안 점검 ───────────────────────────────────────────────── */
const extra = async (cfg, fn) => {
  const d = await fs.mkdtemp(path.join(os.tmpdir(), "toto-131-"));
  const s = createServer({ dataDir: d, supabaseUrl: `http://127.0.0.1:${supa.address().port}`, anonKey: "anon", minFreeMb: 0, log: () => {}, ...cfg });
  await new Promise((ok) => s.listen(0, ok));
  try { await fn(reqAt(`http://127.0.0.1:${s.address().port}`), d, s.address().port); }
  finally { s.closeAllConnections?.(); s.close(); await fs.rm(d, { recursive: true, force: true }); }
};

test("미리보기: 승인 대기 사진은 사본이 있어도 안 준다 (지운 사진 다시 꺼내기 막기)", async () => {
  await fs.writeFile(path.join(dir, "mirror/fam-1/2026/12/wait_p.jpg"), "OLD-DELETED");
  for (const token of [TOK.dad, TOK.viewer]) assert.equal((await req("GET", "/p/fam-1/2026/12/wait_p.jpg", { token })).status, 403);
});

test("업로드를 시작하자마자 끊어도 자리가 새지 않고 임시 파일도 안 남는다", async () => {
  await extra({ maxPutsPerUser: 2, idleMs: 60000 }, async (r, d, port) => {
    for (let i = 0; i < 24; i++) {
      await new Promise((ok) => {
        const c = http.request({ host: "127.0.0.1", port, method: "PUT", path: `/o/fam-1/2026/12/cut${i}_o.jpg`, headers: { Authorization: `Bearer ${TOK.dad}`, "Content-Length": 1000, "Content-Type": "image/jpeg" } });
        c.on("error", ok); c.on("close", ok);
        c.write("x"); setTimeout(() => c.destroy(), i % 6);
      });
    }
    await pause(200);
    const rs = await Promise.all([1, 2].map((n) => r("PUT", `/o/fam-1/2026/12/ok${n}_o.jpg`, { token: TOK.dad, body: Buffer.from("x") })));
    assert.deepEqual(rs.map((x) => x.status), [201, 201]);
    const left = await fs.readdir(path.join(d, "fam-1/2026/12"));
    assert.deepEqual(left.filter((f) => f.startsWith("cut") || f.endsWith(".part")), []);
  });
});

test("받다가 끊으면 파일을 닫는다", { skip: process.platform !== "linux" }, async () => {
  await extra({ maxMb: 20 }, async (r, d, port) => {
    assert.equal((await r("PUT", "/o/fam-1/2026/12/big_o.jpg", { token: TOK.dad, body: Buffer.alloc(16 * 1024 * 1024) })).status, 201);
    const open = async () => {
      let n = 0;
      for (const f of await fs.readdir("/proc/self/fd")) if ((await fs.readlink(`/proc/self/fd/${f}`).catch(() => "")).includes("big_o.jpg")) n++;
      return n;
    };
    for (const range of [null, null, "bytes=0-", "bytes=5-"]) {
      await new Promise((ok) => {
        const c = http.get({ host: "127.0.0.1", port, path: "/o/fam-1/2026/12/big_o.jpg", headers: { Authorization: `Bearer ${TOK.dad}`, ...(range ? { Range: range } : {}) } }, (res) => { res.once("data", () => { c.destroy(); ok(); }); res.on("error", () => {}); });
        c.on("error", () => {});
      });
    }
    await pause(200);
    assert.equal(await open(), 0);
  });
});

test("실제 파일 이름이 키와 다르면(윈도우 대소문자) 안 준다", async () => {
  await extra({}, async (r, d) => {
    const at = path.join(d, "fam-1/2026/12");
    assert.equal((await r("PUT", "/o/fam-1/2026/12/real_o.mov", { token: TOK.dad, body: Buffer.from("x"), headers: { "Content-Type": "video/quicktime" } })).status, 201);
    // 리눅스는 대소문자를 가리므로, 다른 이름이 같은 파일을 여는 상황을 폴더 안 링크로 흉내 낸다
    await fs.symlink(path.join(at, "real_o.mov"), path.join(at, "REAL_o.mov"));
    await fs.copyFile(path.join(at, "real_o.mov.meta.json"), path.join(at, "REAL_o.mov.meta.json"));
    assert.equal((await r("GET", "/o/fam-1/2026/12/real_o.mov", { token: TOK.dad })).status, 200);
    assert.equal((await r("GET", "/o/fam-1/2026/12/REAL_o.mov", { token: TOK.dad })).status, 404);
    assert.equal((await r("GET", "/o/fam-1/2026/12/REAL_o.mov?frame=t", { token: TOK.dad })).status, 404);
    assert.equal((await r("POST", "/sign/fam-1/2026/12/REAL_o.mov", { token: TOK.dad })).status, 404);
  });
});

test("Supabase 가 멈춰도 요청이 쌓이지 않는다 — 넘치면 503, 진짜 가족은 가짜에 안 밀린다", async () => {
  let hang = false;
  const fetchFn = (u, o) => (hang ? new Promise((_, no) => o.signal.addEventListener("abort", () => no(o.signal.reason))) : fetch(u, o));
  await extra({ fetchFn, maxLookups: 3, lookupMs: 200 }, async (r) => {
    assert.equal((await r("HEAD", "/o/fam-1/2026/12/none.jpg", { token: TOK.aunt })).status, 403);
    for (let i = 0; i < 510; i += 3) await Promise.all([0, 1, 2].map((k) => r("HEAD", "/o/fam-1/2026/12/none.jpg", { token: jwt(`fake-${i + k}`) })));
    hang = true;
    assert.equal((await r("HEAD", "/o/fam-1/2026/12/none.jpg", { token: TOK.aunt })).status, 403);   // 아직 기억한다
    const st = (await Promise.all(Array.from({ length: 8 }, (_, i) => r("HEAD", "/o/fam-1/2026/12/none.jpg", { token: jwt(`slow-${i}`) })))).map((x) => x.status);
    assert.deepEqual(st, Array(8).fill(503));
    hang = false;
    assert.equal((await r("HEAD", "/o/fam-1/2026/12/none.jpg", { token: jwt("later") })).status, 401);   // 풀리면 다시 묻는다
  });
});

test("첫 장면: 진짜 mp4 는 되고, 이름만 mp4 인 재생목록은 다른 파일을 못 연다", async (t) => {
  const { execFileSync } = await import("node:child_process");
  try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); } catch { return t.skip("ffmpeg 없음"); }
  await extra({ maxMb: 20 }, async (r, d) => {
    const real = path.join(d, "src.mp4");
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=duration=1:size=320x240:rate=10", "-pix_fmt", "yuv420p", real]);
    const put = (k, body) => r("PUT", `/o/fam-1/2026/12/${k}`, { token: TOK.dad, body, headers: { "Content-Type": "video/mp4" } });
    assert.equal((await put("good_o.mp4", await fs.readFile(real))).status, 201);
    assert.equal((await r("GET", "/o/fam-1/2026/12/good_o.mp4?frame=t", { token: TOK.dad })).status, 200);
    await put("evil_o.mp4", Buffer.from(`ffconcat version 1.0\nfile good_o.mp4\n`));
    await put("evil2_o.mp4", Buffer.from(`#EXTM3U\n#EXT-X-TARGETDURATION:1\n#EXTINF:1,\n${real}\n#EXT-X-ENDLIST\n`));
    for (const k of ["evil_o.mp4", "evil2_o.mp4"]) assert.equal((await r("GET", `/o/fam-1/2026/12/${k}?frame=t`, { token: TOK.dad })).status, 422, k);
  });
});

/* ── 초대 가족 영상 (1.4.0) ─────────────────────────────────────────── */
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const box = (type, ...body) => { const b = Buffer.concat(body.map((x) => (typeof x === "string" ? Buffer.from(x, "latin1") : x))); return Buffer.concat([u32(b.length + 8), Buffer.from(type, "latin1"), b]); };
const GPS = "+37.5665+126.9780/";
/** 아이폰 영상 흉내: 목차가 뒤에 있고, 위치가 moov/meta · moov/udta · 시간별 정보 줄 · 맨 바깥 uuid 에 들어 있다 */
function iphoneMov() {
  const ftyp = box("ftyp", "qt  ", u32(0), "qt  ");
  const media = "PICTURE-AND-SOUND";
  const mdat = box("mdat", media, `TIMED${GPS}`, "TAIL");
  const at = ftyp.length + 8;
  const trak = (kind, off, size, extra = []) => box("trak", box("tkhd", "TKHD"), box("mdia", box("mdhd", "MDHD"), box("hdlr", u32(0), "mhlr", kind, u32(0)),
    box("minf", box("stbl", box("stsz", u32(0), u32(0), u32(1), u32(size)), box("stsc", u32(0), u32(1), u32(1), u32(1), u32(1)), box("stco", u32(0), u32(1), u32(off))))), ...extra);
  const moov = box("moov", box("mvhd", "MVHD"), trak("vide", at, media.length, [box("udta", `t${GPS}`)]), trak("meta", at + media.length, 5 + GPS.length),
    box("udta", box("\xa9xyz", GPS)), box("meta", `com.apple.quicktime.location.ISO6709${GPS}Apple iPhone`));
  return Buffer.concat([ftyp, mdat, moov, box("uuid", `xmp${GPS}`)]);
}
const putMov = (r, n, body) => r("PUT", `/o/fam-1/2026/12/${n}_o.mov`, { token: TOK.dad, body, headers: { "Content-Type": "video/quicktime" } });

test("초대 가족 영상: 보이는 것만 재생하고, 찍은 위치는 가려서 준다", async () => {
  await extra({}, async (r, d, port) => {
    const b = `http://127.0.0.1:${port}`;
    const src = iphoneMov();
    for (const n of ["vpub", "vpar", "vwait", "vimg"]) assert.equal((await putMov(r, n, src)).status, 201);
    const sign = (n, token) => r("POST", `/sign/fam-1/2026/12/${n}_o.mov`, { token });
    for (const token of [TOK.aunt, TOK.viewer]) {
      const j = await (await sign("vpub", token)).json();
      assert.match(j.path, /\?st=g\d{13}\./);
      const got = Buffer.from(await (await fetch(b + j.path)).arrayBuffer());
      assert.equal(got.length, src.length);
      assert.ok(!got.includes("37.5665") && !got.includes("iPhone"));
      for (const keep of ["PICTURE-AND-SOUND", "TAIL", "MVHD", "TKHD", "stco"]) assert.ok(got.includes(keep), keep);
      // 어디서 잘라 받아도 같은 내용 — 조각으로 위치를 꺼낼 수 없다
      const parts = [];
      for (let i = 0; i < src.length; i += 7) parts.push(Buffer.from(await (await fetch(b + j.path, { headers: { Range: `bytes=${i}-${Math.min(i + 6, src.length - 1)}` } })).arrayBuffer()));
      assert.deepEqual(Buffer.concat(parts), got);
      // 'g' 를 떼어 원본 주소로 바꿀 수 없다
      assert.equal((await fetch(b + j.path.replace("?st=g", "?st="))).status, 403);
      assert.equal((await sign("vpar", token)).status, 403);     // 부모만
      assert.equal((await sign("vwait", token)).status, 403);    // 승인 대기
      assert.equal((await sign("vimg", token)).status, 403);     // 영상 행이 아님
      for (const m of ["GET", "HEAD", "DELETE"]) assert.equal((await r(m, "/o/fam-1/2026/12/vpub_o.mov", { token })).status, 403, m);   // 원본은 여전히 부모만
      assert.equal((await r("GET", "/o/fam-1/2026/12/vpub_o.mov?frame=p", { token })).status, 403);
      assert.equal((await r("POST", "/sign/fam-1/2026/12/shared_o.jpg", { token })).status, 400);
    }
    for (const token of [TOK.other]) assert.equal((await sign("vpub", token)).status, 403);
    for (const token of [undefined, TOK.pending, TOK.expired]) assert.equal((await sign("vpub", token)).status, 401);
    // 부모는 예전처럼 원본 그대로
    const p = await (await sign("vpub", TOK.mom)).json();
    assert.deepEqual(Buffer.from(await (await fetch(b + p.path)).arrayBuffer()), src);
    assert.deepEqual(await fs.readFile(path.join(d, "fam-1/2026/12/vpub_o.mov")), src);   // 파일은 그대로
  });
});

test("초대 가족 영상: 구조를 알 수 없으면 주지 않는다", async () => {
  const good = iphoneMov();
  for (const bad of [Buffer.from("not a video"), good.subarray(0, good.length - 5), Buffer.concat([box("ftyp", "qt  "), box("mdat", GPS)]), box("moov", box("cmov", GPS)),
    Buffer.concat([good, box("moof", GPS)]), Buffer.concat([box("ftyp", "qt  "), box("moov", box("mvhd", "MVHD"), box("mvex", GPS))])]) {
    await extra({}, async (r) => {
      assert.equal((await putMov(r, "vodd", bad)).status, 201);
      assert.equal((await r("POST", "/sign/fam-1/2026/12/vodd_o.mov", { token: TOK.aunt })).status, 422);
      assert.equal((await r("POST", "/sign/fam-1/2026/12/vodd_o.mov", { token: TOK.dad })).status, 200);
    });
  }
});

test("초대 가족 영상: 진짜 mov 를 가려도 화면·소리가 똑같다", async (t) => {
  const { execFileSync } = await import("node:child_process");
  try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); } catch { return t.skip("ffmpeg 없음"); }
  await extra({ maxMb: 20 }, async (r, d, port) => {
    const b = `http://127.0.0.1:${port}`;
    const real = path.join(d, "src.mov"), out = path.join(d, "out.mov");
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=duration=2:size=320x240:rate=15", "-f", "lavfi", "-i", "sine=duration=2", "-pix_fmt", "yuv420p",
      "-metadata", `com.apple.quicktime.location.ISO6709=${GPS}`, "-metadata", `location=${GPS}`, "-movflags", "use_metadata_tags", real]);
    const src = await fs.readFile(real);
    assert.ok(src.includes("37.5665"));
    await putMov(r, "vpub", src);
    const j = await (await r("POST", "/sign/fam-1/2026/12/vpub_o.mov", { token: TOK.viewer })).json();
    const got = Buffer.from(await (await fetch(b + j.path)).arrayBuffer());
    assert.ok(!got.includes("37.5665"));
    await fs.writeFile(out, got);
    const md5 = (f) => execFileSync("ffmpeg", ["-v", "error", "-i", f, "-map", "0:v", "-map", "0:a", "-f", "md5", "-"]).toString();
    assert.equal(md5(out), md5(real));
  });
});

test("초대 가족 영상: 빈칸(free·skip·wide)과 알려지지 않은 칸에 숨은 위치도 가린다", async () => {
  const media = "PICTURE";
  const head = Buffer.concat([box("ftyp", "qt  "), box("wide", `w${GPS}`), box("free", `f${GPS}`)]);
  const trak = box("trak", box("tkhd", "TKHD"), box("mdia", box("mdhd", "MDHD"), box("hdlr", u32(0), "mhlr", "vide", u32(0)),
    box("minf", box("vmhd", "VMHD"), box("udta", `m${GPS}`), box("stbl", box("stco", u32(0), u32(0)), box("skip", `s${GPS}`)))));
  const src = Buffer.concat([head, box("mdat", media), box("moov", box("mvhd", "MVHD"), box("free", `v${GPS}`), trak)]);
  await extra({}, async (r, _d, port) => {
    assert.equal((await putMov(r, "vpub", src)).status, 201);
    const j = await (await r("POST", "/sign/fam-1/2026/12/vpub_o.mov", { token: TOK.aunt })).json();
    const got = Buffer.from(await (await fetch(`http://127.0.0.1:${port}${j.path}`)).arrayBuffer());
    assert.equal(got.length, src.length);
    assert.ok(!got.includes("37.5665"));
    for (const keep of [media, "VMHD", "stco", "TKHD"]) assert.ok(got.includes(keep), keep);
  });
});

test("한 곳에서 가짜 토큰을 쏟아도 다른 곳의 가족은 들어온다 · 접속한 곳을 속이지 못한다", async () => {
  const fetchFn = (u, o) => (/slow/.test(Buffer.from(String(o?.headers?.Authorization || "").split(".")[1] || "", "base64url").toString())
    ? new Promise((_, no) => o.signal.addEventListener("abort", () => no(o.signal.reason))) : fetch(u, o));
  await extra({ fetchFn, maxLookups: 20, maxLookupsPerClient: 3, lookupMs: 700 }, async (r) => {
    const hit = (t, from) => r("HEAD", "/o/fam-1/2026/12/none.jpg", { token: t, headers: { "X-Forwarded-For": from } });
    const bad = Promise.allSettled(Array.from({ length: 10 }, (_, i) => hit(jwt(`slow-${i}`), `10.0.0.${i}, 6.6.6.6`)));   // 앞쪽은 손님이 지어낸 값
    await new Promise((z) => setTimeout(z, 150));
    assert.equal((await hit(jwt("another"), "6.6.6.6")).status, 503);
    assert.equal((await hit(TOK.dad, "7.7.7.7")).status, 403);   // 로그인은 됐다 (없는 사진이라 403)
    await bad;
    assert.equal((await hit(jwt("another"), "6.6.6.6")).status, 401);   // 끝나면 풀린다
  });
});

test("받다가 멈춘 영상은 끊고, 한 곳에서 너무 많이 열지 못한다", async () => {
  await extra({ maxMb: 40, maxVideosPerClient: 2, sendIdleMs: 400 }, async (r, d, port) => {
    assert.equal((await putMov(r, "vpub", Buffer.concat([box("ftyp", "qt  "), box("mdat", Buffer.alloc(30 * 1024 * 1024, 1)), box("moov", box("mvhd", "MVHD"))]))).status, 201);
    const j = await (await r("POST", "/sign/fam-1/2026/12/vpub_o.mov", { token: TOK.dad })).json();
    const open = () => new Promise((ok, no) => { http.get(`http://127.0.0.1:${port}${j.path}`, { agent: false }, (res) => { res.on("error", () => {}); ok(res); }).on("error", no); });
    const a = await open(), b = await open();       // 받기 시작하고 읽지 않는다
    assert.equal((await open()).statusCode, 503);
    await new Promise((z) => setTimeout(z, 1300));
    const c = await open();
    assert.equal(c.statusCode, 200);                // 멈춘 둘은 끊겨서 자리가 났다
    let n = 0; for await (const x of c) n += x.length;
    assert.equal(n, Number(c.headers["content-length"]));   // 정상으로 받는 것은 끝까지
    a.destroy(); b.destroy();
  });
});
