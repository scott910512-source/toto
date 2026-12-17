/* 홈어시스턴트 애드온 설정(/data/options.json) → 서버 환경변수
   사진은 애드온 전용 /data 가 아니라 /media 또는 /share 아래에 둔다.
   /data 는 홈어시스턴트 백업에 통째로 들어가서, 사진을 넣으면 HA 백업이 수십 GB 가 된다. */
import path from "node:path";

export const ALLOWED_ROOTS = ["/media/", "/share/"];

export function envFromOptions(o = {}) {
  const errors = [];
  const str = (v) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v));
  const supabaseUrl = str(o.supabase_url).replace(/\/+$/, "");
  const anonKey = str(o.supabase_anon_key);
  const dataDir = path.posix.normalize(str(o.data_dir) || "/media/toto");

  if (!/^https:\/\/[^/]+$/.test(supabaseUrl)) errors.push("supabase_url 은 https://xxxx.supabase.co 형식이어야 해요.");
  if (!anonKey) errors.push("supabase_anon_key (공개 키 sb_publishable_… 또는 anon 키) 를 넣어 주세요.");
  if (/^sb_secret_/.test(anonKey) || /service_role/.test(anonKey) || roleOfJwt(anonKey) === "service_role") {
    errors.push("supabase_anon_key 에 비밀 키(service_role / sb_secret_)를 넣으면 안 돼요. 공개 키를 넣어 주세요.");
  }
  if (!ALLOWED_ROOTS.some((r) => dataDir.startsWith(r)) || dataDir.includes("..")) {
    errors.push("data_dir 은 /media/… 또는 /share/… 아래여야 해요 (예: /media/toto).");
  }
  const email = str(o.backup_email), password = str(o.backup_password);
  if (Boolean(email) !== Boolean(password)) errors.push("백업을 쓰려면 backup_email 과 backup_password 를 둘 다 넣어 주세요 (안 쓰면 둘 다 비워 두세요).");

  const env = {
    SUPABASE_URL: supabaseUrl,
    SUPABASE_ANON_KEY: anonKey,
    ALLOWED_ORIGINS: str(o.allowed_origins) || "https://scott910512-source.github.io",
    DATA_DIR: dataDir,
    MAX_MB: String(o.max_mb ?? 100),
    MIN_FREE_MB: String(o.min_free_mb ?? 1024),
    TOTO_BACKUP_EMAIL: email,
    TOTO_BACKUP_PASSWORD: password,
    BACKUP_AT: str(o.backup_at) || "03:30",
    KEEP_DAYS: String(o.keep_days ?? 30),
    BACKUP_TZ: str(o.backup_tz) || "Asia/Seoul",
    PORT: "8787",
  };
  return { env, errors };
}

function roleOfJwt(t) {
  try { return JSON.parse(Buffer.from(String(t).split(".")[1] || "", "base64url").toString("utf8")).role || null; }
  catch { return null; }
}
