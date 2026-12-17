/* 홈어시스턴트 애드온 시작점 — 설정을 읽고 서버를 켠다 */
import fs from "node:fs";
import { envFromOptions } from "./options.mjs";
import { startFromEnv } from "./server.mjs";

const file = process.env.TOTO_OPTIONS || "/data/options.json";
let opts = {};
try { opts = JSON.parse(fs.readFileSync(file, "utf8")); }
catch (e) { console.error(`설정 파일을 읽지 못했어요 (${file}): ${e.message}`); process.exit(1); }

const { env, errors } = envFromOptions(opts);
if (errors.length) {
  console.error("설정을 고쳐 주세요 (애드온 → 구성):");
  for (const m of errors) console.error(" · " + m);
  process.exit(1);
}
fs.mkdirSync(env.DATA_DIR, { recursive: true });
startFromEnv({ ...process.env, ...env });
