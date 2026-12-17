/* 홈어시스턴트 애드온 검사 — 복사본이 원본과 같은지, 설정 변환이 안전한지 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { envFromOptions } from "./ha-addon/options.mjs";
import { VERSION } from "./server.mjs";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const good = {
  supabase_url: "https://abcd.supabase.co/", supabase_anon_key: "sb_publishable_xyz",
  allowed_origins: "https://scott910512-source.github.io", data_dir: "/media/toto",
  max_mb: 100, min_free_mb: 1024, backup_email: "", backup_password: "",
  backup_at: "03:30", keep_days: 30, backup_tz: "Asia/Seoul",
};

test("애드온의 server.mjs · backup.mjs 는 desktop-store 원본과 똑같다 (node tools/sync-ha-addon.mjs)", () => {
  for (const f of ["server.mjs", "backup.mjs"]) assert.equal(read(`./ha-addon/${f}`), read(`./${f}`), f);
});

test("config.yaml 버전은 서버 버전과 같고, 옵션마다 schema 가 있다", () => {
  const y = read("./ha-addon/config.yaml");
  assert.match(y, new RegExp(`^version: "${VERSION.replace(/\./g, "\\.")}"$`, "m"));
  const block = (name) => y.split(new RegExp(`^${name}:\\n`, "m"))[1].split(/^\S/m)[0];
  const keys = (b) => [...b.matchAll(/^  ([a-z_]+):/gm)].map((m) => m[1]).sort();
  assert.deepEqual(keys(block("options")), keys(block("schema")));
  assert.deepEqual(keys(block("options")), Object.keys(good).sort());
  assert.match(y, /^  - aarch64$/m);
});

test("좋은 설정 → 환경변수 (주소 끝 / 제거, 포트 8787)", () => {
  const { env, errors } = envFromOptions(good);
  assert.deepEqual(errors, []);
  assert.equal(env.SUPABASE_URL, "https://abcd.supabase.co");
  assert.equal(env.DATA_DIR, "/media/toto");
  assert.equal(env.PORT, "8787");
  assert.equal(env.TOTO_BACKUP_EMAIL, "");
});

test("사진 폴더는 /media · /share 아래만 — 애드온 /data(HA 백업에 들어감)·.. 는 거절", () => {
  for (const d of ["/data", "/data/photos", "/config/x", "/media/../data", "/", "media/toto"]) {
    assert.ok(envFromOptions({ ...good, data_dir: d }).errors.length > 0, d);
  }
  assert.deepEqual(envFromOptions({ ...good, data_dir: "/share/toto/photos" }).errors, []);
});

test("비밀 키(service_role · sb_secret_)는 거절한다", () => {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const svc = `${b64({ alg: "HS256" })}.${b64({ role: "service_role" })}.sig`;
  for (const k of ["sb_secret_abc", svc]) assert.ok(envFromOptions({ ...good, supabase_anon_key: k }).errors.length > 0, k);
  const anon = `${b64({ alg: "HS256" })}.${b64({ role: "anon" })}.sig`;
  assert.deepEqual(envFromOptions({ ...good, supabase_anon_key: anon }).errors, []);
});

test("주소·키가 비었거나 백업 이메일/비밀번호가 한쪽만 있으면 알려 준다", () => {
  assert.ok(envFromOptions({ ...good, supabase_url: "" }).errors.length);
  assert.ok(envFromOptions({ ...good, supabase_url: "http://abcd.supabase.co" }).errors.length);
  assert.ok(envFromOptions({ ...good, supabase_anon_key: "" }).errors.length);
  assert.ok(envFromOptions({ ...good, backup_email: "a@b.c" }).errors.length);
  assert.deepEqual(envFromOptions({ ...good, backup_email: "a@b.c", backup_password: "pw" }).errors, []);
});
