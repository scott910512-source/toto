var TotoCoreBundle = function(exports) {
  "use strict";
  const GESTATION_DAYS = 280;
  const pad2 = (n) => String(n).padStart(2, "0");
  function toDate$1(v) {
    if (v == null || v === "") return null;
    if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
    if (typeof v === "object" && v !== null) {
      const maybe = v;
      if (typeof maybe.toDate === "function") {
        const d2 = maybe.toDate();
        return d2 instanceof Date && !isNaN(d2.getTime()) ? d2 : null;
      }
      if ("seconds" in maybe) {
        return typeof maybe.seconds === "number" ? new Date(maybe.seconds * 1e3) : null;
      }
    }
    const d = new Date(v);
    return isNaN(d.getTime()) ? null : d;
  }
  const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  function daysBetween(from, to) {
    return Math.round((midnight(to).getTime() - midnight(from).getTime()) / 864e5);
  }
  function ymd(v) {
    const d = toDate$1(v);
    return d ? `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}` : "";
  }
  function fmtDot(v) {
    const d = toDate$1(v);
    return d ? `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}` : "";
  }
  function isSameDay(a, b) {
    const x = ymd(a), y = ymd(b);
    return x !== "" && x === y;
  }
  function fmtTime(v) {
    const d = toDate$1(v);
    return d ? d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }) : "-";
  }
  function fmtDate(v) {
    const d = toDate$1(v);
    return d ? d.toLocaleDateString("ko-KR", { month: "long", day: "numeric" }) : "-";
  }
  function fmtDateTime(v) {
    const d = toDate$1(v);
    return d ? `${fmtDate(d)} ${fmtTime(d)}` : "-";
  }
  function ago(v, now = /* @__PURE__ */ new Date()) {
    const d = toDate$1(v);
    if (!d) return "";
    const m = Math.floor((now.getTime() - d.getTime()) / 6e4);
    if (m < 1) return "방금 전";
    if (m < 60) return `${m}분 전`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}시간 ${m % 60}분 전`;
    return `${Math.floor(h / 24)}일 전`;
  }
  function isValidYmd(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const [y, m, d] = s.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
  }
  function toLocalInput(v) {
    var _a;
    const d = (_a = toDate$1(v)) != null ? _a : /* @__PURE__ */ new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  const fromLocalInput = (s) => s ? new Date(s) : /* @__PURE__ */ new Date();
  function babyAge(baby, now = /* @__PURE__ */ new Date()) {
    if (baby.birthDate && isValidYmd(baby.birthDate)) {
      const born = /* @__PURE__ */ new Date(`${baby.birthDate}T00:00:00`);
      const days = daysBetween(born, now);
      if (days >= 0) {
        const weeks = Math.floor(days / 7);
        const months = Math.floor(days / 30.44);
        return { mode: "born", days, weeks, months, label: `생후 ${days + 1}일 (${weeks}주 / 약 ${months}개월)` };
      }
    }
    if (baby.dueDate && isValidYmd(baby.dueDate)) {
      const due = /* @__PURE__ */ new Date(`${baby.dueDate}T00:00:00`);
      const daysLeft = daysBetween(now, due);
      const gaDays = GESTATION_DAYS - daysLeft;
      const w = Math.floor(gaDays / 7);
      const d = gaDays % 7;
      return {
        mode: "pregnant",
        gaDays,
        gaWeeks: w,
        daysLeft,
        label: gaDays > 0 ? `임신 ${w}주 ${d}일` : "출산 예정 정보를 확인하세요"
      };
    }
    return { mode: "unknown", label: "아기 정보를 설정하세요" };
  }
  function dday(baby, when = /* @__PURE__ */ new Date()) {
    const d = toDate$1(when);
    if (!d) return "";
    if (baby.birthDate && isValidYmd(baby.birthDate)) {
      const n = daysBetween(/* @__PURE__ */ new Date(`${baby.birthDate}T00:00:00`), d);
      return n >= 0 ? `D+${n + 1}` : "";
    }
    if (baby.dueDate && isValidYmd(baby.dueDate)) {
      const n = daysBetween(d, /* @__PURE__ */ new Date(`${baby.dueDate}T00:00:00`));
      if (n > 0) return `D-${n}`;
      if (n === 0) return "D-DAY";
      return `D+${-n}`;
    }
    return "";
  }
  const isValidHm = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
  function birthMoment(baby) {
    if (!baby.birthDate || !isValidYmd(baby.birthDate)) return null;
    const t = baby.birthTime && isValidHm(baby.birthTime) ? baby.birthTime : "00:00";
    return /* @__PURE__ */ new Date(`${baby.birthDate}T${t}:00`);
  }
  function sinceBirth(baby, now = /* @__PURE__ */ new Date()) {
    if (!baby.birthTime || !isValidHm(baby.birthTime)) return null;
    const b = birthMoment(baby);
    if (!b) return null;
    const min = Math.floor((now.getTime() - b.getTime()) / 6e4);
    if (min < 0 || min >= 48 * 60) return null;
    const h = Math.floor(min / 60), m = min % 60;
    return h > 0 ? `태어난 지 ${h}시간 ${m}분` : `태어난 지 ${m}분`;
  }
  const clampMinutes = (m) => Math.max(0, Math.min(1440, m));
  function hm(mins) {
    const m = clampMinutes(mins);
    return `${Math.floor(m / 60)}시간 ${Math.round(m % 60)}분`;
  }
  const TABLE = [
    [/Invalid login credentials/i, "이메일 또는 비밀번호가 올바르지 않아요."],
    [/Email not confirmed/i, "이메일 인증이 아직 완료되지 않았어요."],
    [/User already registered|already been registered/i, "이미 가입된 이메일이에요."],
    [/Password should be at least/i, "비밀번호는 10자 이상이어야 해요."],
    [/New password should be different|same_password/i, "예전 비밀번호와 같아요. 다른 비밀번호를 정해주세요."],
    [/otp_expired|link is invalid or has expired|Token has expired/i, "재설정 링크가 만료됐거나 이미 쓴 링크예요. 다시 요청해주세요."],
    [/Auth session missing/i, "로그인 정보가 없어요. 재설정 메일의 링크로 다시 들어와주세요."],
    [/email_address_invalid|Email address .* is invalid/i, "사용할 수 없는 이메일 주소예요."],
    [/email rate limit exceeded|over_email_send_rate_limit/i, "메일 발송 한도를 넘었어요. 잠시 후 다시 시도해주세요."],
    [/초대코드를 찾을 수 없습니다/, "초대코드를 찾을 수 없습니다. 가족에게 코드를 다시 확인해주세요."],
    [/마지막 관리자는 권한을 낮출 수 없습니다/, "마지막 관리자는 권한을 낮출 수 없어요. 다른 관리자를 먼저 지정해주세요."],
    [/권한은 관리자만 변경할 수 있습니다/, "권한은 관리자만 바꿀 수 있어요."],
    [/row-level security|permission denied|violates/i, "권한이 없어요. 관리자에게 문의해주세요."],
    [/JWT expired|token is expired/i, "로그인이 만료됐어요. 다시 로그인해주세요."],
    [/Failed to fetch|NetworkError|network error/i, "네트워크 연결을 확인해주세요."],
    [/Bucket not found|NoSuchBucket/i, "사진 저장소를 찾을 수 없어요. 설정을 확인해주세요."],
    [/Payload too large|entity too large/i, "파일이 너무 커요. 더 작은 사진으로 올려주세요."]
  ];
  function errMsg(e) {
    var _a, _b, _c;
    const raw = (_c = (_b = (_a = e == null ? void 0 : e.message) != null ? _a : e == null ? void 0 : e.error_description) != null ? _b : e == null ? void 0 : e.msg) != null ? _c : typeof e === "string" ? e : "";
    for (const [re, msg] of TABLE) if (re.test(raw)) return msg;
    return raw || "알 수 없는 오류가 발생했어요.";
  }
  class AppError extends Error {
    constructor(message, cause) {
      super(message);
      this.cause = cause;
      this.name = "AppError";
    }
  }
  function jwtRole(k) {
    var _a;
    try {
      const p = k.split(".")[1];
      if (!p) return null;
      const json = JSON.parse(atob(p.replace(/-/g, "+").replace(/_/g, "/")));
      return (_a = json.role) != null ? _a : null;
    } catch {
      return null;
    }
  }
  function diagnoseConfig(url, key) {
    if (!url) return { code: "no-url", msg: "Supabase 주소가 비어 있어요." };
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(url.replace(/\/+$/, "")))
      return { code: "bad-url", msg: "Supabase 주소 형식이 올바르지 않아요. (예: https://xxxx.supabase.co)" };
    if (!key) return { code: "no-key", msg: "anon 키가 비어 있어요." };
    if (/^https?:\/\//i.test(key))
      return { code: "url-as-key", msg: "anon 키 자리에 주소를 넣으셨어요. 키는 eyJ… 또는 sb_publishable_… 입니다." };
    if (/^sb_secret_/i.test(key) || jwtRole(key) === "service_role")
      return { code: "secret-key", msg: "⛔ service_role(비밀) 키가 들어 있어요. 즉시 지우고 anon 키로 바꿔주세요." };
    const jwtOk = /^eyJ[\w-]+\.[\w-]+\.?[\w-]*$/.test(key);
    const newOk = /^sb_publishable_[\w-]{10,}$/i.test(key);
    if (!jwtOk && !newOk)
      return { code: "bad-key", msg: "anon 키 형식이 올바르지 않아요. eyJ… 또는 sb_publishable_… 이어야 합니다." };
    return null;
  }
  const BACKUP_VERSION = 3;
  function verifyBackup(b) {
    const s = b.summary;
    const withImage = b.photos.filter((p) => typeof p.url === "string" && p.url.startsWith("data:")).length;
    if (withImage !== s.photosExpected) {
      return {
        ok: false,
        message: `⚠️ 사진 ${withImage}/${s.photosExpected}장만 담겼어요. ${s.photosExpected - withImage}장 실패 — 다시 시도해주세요.`
      };
    }
    return {
      ok: true,
      message: `백업 완료 · 기록 ${s.records}건 · 사진 ${withImage}/${s.photosExpected}장 · 앨범 ${s.albums}개`
    };
  }
  function inspectBackup(raw) {
    var _a;
    const b = raw;
    const base = { version: 0, records: 0, photos: 0, photosWithImage: 0, albums: 0, users: 0, baby: null };
    if (!b || typeof b !== "object") return { ok: false, reason: "파일을 읽을 수 없어요.", ...base };
    if (!Array.isArray(b.records) && !Array.isArray(b.photos))
      return { ok: false, reason: "백업 파일 형식이 아니에요.", ...base };
    const photos2 = Array.isArray(b.photos) ? b.photos : [];
    const withImage = photos2.filter(
      (p) => typeof p.url === "string" && String(p.url).startsWith("data:")
    ).length;
    return {
      ok: true,
      version: typeof b.version === "number" ? b.version : 1,
      records: Array.isArray(b.records) ? b.records.length : 0,
      photos: photos2.length,
      photosWithImage: withImage,
      albums: Array.isArray(b.albums) ? b.albums.length : 0,
      users: Array.isArray(b.users) ? b.users.length : 0,
      baby: (_a = b.baby) != null ? _a : null
    };
  }
  const SV = {
    /** 서버 기준 '지금' — 기기 시계가 틀어져 있어도 쓰기 시점으로 적는다 */
    serverTimestamp: () => ({ __sv: "ts" }),
    increment: (n) => ({ __sv: "inc", n }),
    arrayUnion: (...v) => ({ __sv: "au", v }),
    arrayRemove: (...v) => ({ __sv: "ar", v })
  };
  function isSV(v) {
    return !!v && typeof v === "object" && typeof v.__sv === "string";
  }
  function applySV(cur, sv, now = /* @__PURE__ */ new Date()) {
    if (sv.__sv === "ts") return now.toISOString();
    if (sv.__sv === "inc") {
      const base = typeof cur === "number" && Number.isFinite(cur) ? cur : Number(cur);
      return (Number.isFinite(base) ? base : 0) + sv.n;
    }
    const arr = Array.isArray(cur) ? cur.slice() : [];
    if (sv.__sv === "au") {
      for (const x of sv.v) if (!arr.includes(x)) arr.push(x);
      return arr;
    }
    if (sv.__sv === "ar") return arr.filter((x) => !sv.v.includes(x));
    return cur;
  }
  function isoOf(v, now = /* @__PURE__ */ new Date()) {
    if (v == null || v === "") return null;
    if (isSV(v)) return now.toISOString();
    if (v instanceof Date) return isNaN(v.getTime()) ? null : v.toISOString();
    if (typeof v === "object") {
      const o = v;
      if (typeof o.seconds === "number") return new Date(o.seconds * 1e3).toISOString();
      if (typeof o.toDate === "function") {
        const d2 = o.toDate();
        return d2 instanceof Date && !isNaN(d2.getTime()) ? d2.toISOString() : null;
      }
      return null;
    }
    const d = new Date(v);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }
  const ROLE_TO_DB = {
    admin: "admin",
    member: "parent",
    viewer: "gallery_only"
  };
  const ROLE_FROM_DB = {
    admin: "admin",
    parent: "member",
    family: "viewer",
    gallery_only: "viewer"
  };
  const REC_COLS = ["type", "at", "created_at", "created_by", "creator_name"];
  const records = {
    table: "records",
    fromDb: (r) => ({
      id: r.id,
      type: r.type,
      at: r.at,
      createdAt: r.created_at,
      createdBy: r.created_by,
      creatorName: r.creator_name,
      ...r.data && typeof r.data === "object" ? r.data : {}
    }),
    split: (o) => {
      const row = {}, data = {};
      for (const [k, v] of Object.entries(o)) {
        if (k === "id") continue;
        else if (k === "type") row.type = v;
        else if (k === "at") row.at = isoOf(v);
        else if (k === "createdAt") row.created_at = isoOf(v);
        else if (k === "createdBy") row.created_by = v;
        else if (k === "creatorName") row.creator_name = v;
        else data[k] = isSV(v) ? v : v && typeof v === "object" && "seconds" in v ? isoOf(v) : v;
      }
      return { row, data };
    }
  };
  const PHOTO_COLS = {
    albumId: "album_id",
    storagePath: "storage_path",
    previewPath: "preview_path",
    thumbPath: "thumb_path",
    caption: "caption",
    category: "category",
    uploaderName: "uploader_name",
    uploadedBy: "uploaded_by",
    takenAt: "captured_at",
    createdAt: "uploaded_at",
    people: "people",
    place: "place",
    gps: "gps",
    vis: "vis",
    giftTo: "gift_to",
    likedBy: "liked_by",
    favorite: "favorite",
    width: "width",
    height: "height",
    bytes: "bytes",
    mime: "mime",
    // 앨범 1차 (006) — tags·duration_sec 는 006 이 있을 때만 화면이 보낸다
    type: "type",
    tags: "tags",
    durationSec: "duration_sec"
  };
  const photos = {
    table: "media",
    fromDb: (r) => ({
      id: r.id,
      albumId: r.album_id || null,
      // 서명 URL 은 조회 뒤에 주입된다 (__url / __thumb)
      url: r.__url || null,
      thumbUrl: r.__thumb || r.__url || null,
      storagePath: r.storage_path,
      previewPath: r.preview_path,
      thumbPath: r.thumb_path,
      caption: r.caption || "",
      category: r.category || "baby",
      uploaderName: r.uploader_name,
      uploadedBy: r.uploaded_by,
      createdAt: r.uploaded_at,
      takenAt: r.captured_at,
      people: r.people || [],
      place: r.place || "",
      gps: r.gps || null,
      vis: r.vis || "public",
      giftTo: Array.isArray(r.gift_to) ? r.gift_to : [],
      likedBy: r.liked_by || [],
      favorite: !!r.favorite,
      width: r.width,
      height: r.height,
      bytes: r.bytes,
      mime: r.mime || null,
      type: r.type === "video" ? "video" : "image",
      tags: Array.isArray(r.tags) ? r.tags : [],
      // 🚩 가리기 요청 (006 15장) — 읽기만. 바꾸는 건 media_flag / media_flag_resolve 함수
      flagBy: r.flag_by || null,
      flagName: r.flag_name || null,
      flagNote: r.flag_note || null,
      flagAt: r.flag_at || null,
      flagPrev: r.flag_prev || null,
      durationSec: typeof r.duration_sec === "number" ? r.duration_sec : r.duration_sec != null && r.duration_sec !== "" && Number.isFinite(Number(r.duration_sec)) ? Number(r.duration_sec) : null
    }),
    split: (o) => {
      const row = {};
      for (const [k, v] of Object.entries(o)) {
        if (k === "id" || k === "url" || k === "thumbUrl") continue;
        const c = PHOTO_COLS[k];
        if (!c) continue;
        row[c] = c === "captured_at" || c === "uploaded_at" ? isoOf(v) : v;
      }
      return { row, data: null };
    }
  };
  const ALBUM_COLS = {
    title: "title",
    emoji: "emoji",
    description: "description",
    coverMediaId: "cover_media_id",
    eventDate: "event_date",
    sortOrder: "sort_order",
    createdBy: "created_by"
  };
  const albums = {
    table: "albums",
    fromDb: (r) => ({
      id: r.id,
      title: r.title,
      emoji: r.emoji || "📁",
      description: r.description || "",
      coverMediaId: r.cover_media_id,
      eventDate: r.event_date,
      sortOrder: r.sort_order || 0,
      createdBy: r.created_by,
      createdAt: r.created_at
    }),
    split: (o) => {
      const row = {};
      for (const [k, v] of Object.entries(o)) if (ALBUM_COLS[k]) row[ALBUM_COLS[k]] = v;
      return { row, data: null };
    }
  };
  const users = {
    table: "profiles",
    fromDb: (r) => ({
      uid: r.id,
      id: r.id,
      email: r.email,
      name: r.display_name,
      role: ROLE_FROM_DB[String(r.role)] || "viewer",
      roleDb: r.role,
      approved: r.approved,
      disabled: r.disabled,
      createdAt: r.created_at,
      loginDays: r.login_days || [],
      letterCount: r.letter_count || 0,
      // 마지막 접속 (touch_login 이 남긴다) — 읽기 전용, split 은 쓰지 않는다
      lastLogin: r.last_login || null
    }),
    split: (o) => {
      const row = {};
      for (const [k, v] of Object.entries(o)) {
        if (k === "name") row.display_name = v;
        else if (k === "role") row.role = ROLE_TO_DB[String(v)] || v;
        else if (k === "approved") row.approved = v;
        else if (k === "disabled") row.disabled = v;
        else if (k === "email") row.email = v;
        else if (k === "loginDays") row.login_days = v;
        else if (k === "letterCount") row.letter_count = v;
      }
      return { row, data: null };
    }
  };
  const MAPPERS = { records, photos, albums, users };
  const FIELD_COL = {
    records: { type: "type", at: "at", createdAt: "created_at", createdBy: "created_by" },
    photos: {
      albumId: "album_id",
      category: "category",
      takenAt: "captured_at",
      createdAt: "uploaded_at",
      uploadedBy: "uploaded_by",
      vis: "vis",
      favorite: "favorite",
      id: "id",
      type: "type"
    },
    albums: { sortOrder: "sort_order", createdBy: "created_by", createdAt: "created_at" },
    users: { role: "role", approved: "approved" }
  };
  function createStore(sb, opts = {}) {
    var _a, _b, _c;
    const debounceMs = (_a = opts.debounceMs) != null ? _a : 120;
    const setT = (_b = opts.setTimeoutFn) != null ? _b : (fn, ms2) => setTimeout(fn, ms2);
    const clearT = (_c = opts.clearTimeoutFn) != null ? _c : (id) => clearTimeout(id);
    let chanSeq = 0;
    const mapperOf = (name) => {
      const M = MAPPERS[name];
      if (!M) throw new Error(`알 수 없는 컬렉션: ${name}`);
      return M;
    };
    const shared = /* @__PURE__ */ new Map();
    const listenTable = (table, onChange) => {
      let entry = shared.get(table);
      if (!entry) {
        const listeners = /* @__PURE__ */ new Set();
        const ch = sb.channel(`w${table}${++chanSeq}`).on("postgres_changes", { event: "*", schema: "public", table }, (payload) => {
          [...listeners].forEach((f) => f(payload));
        }).subscribe();
        entry = { ch, listeners };
        shared.set(table, entry);
      }
      entry.listeners.add(onChange);
      return () => {
        const cur = shared.get(table);
        if (!cur || !cur.listeners.delete(onChange)) return;
        if (cur.listeners.size === 0) {
          shared.delete(table);
          try {
            sb.removeChannel(cur.ch);
          } catch {
          }
        }
      };
    };
    const concerns = (eqs, p) => {
      if (!p || !eqs.length) return true;
      if (p.eventType !== "INSERT" && p.eventType !== "UPDATE") return true;
      const row = p.new;
      if (!row) return true;
      return eqs.every(([col, v]) => !(col in row) || row[col] === v);
    };
    function watchRows(name, build, cb, errCb, eqs = []) {
      const M = mapperOf(name);
      let alive = true;
      let timer = null;
      const run = async () => {
        try {
          const { data, error } = await build(sb.from(M.table).select("*")).then((r) => r);
          if (!alive) return;
          if (error) {
            errCb == null ? void 0 : errCb(error);
            return;
          }
          cb(data || []);
        } catch (e) {
          if (alive) errCb == null ? void 0 : errCb(e);
        }
      };
      const schedule = (payload) => {
        if (!alive || !concerns(eqs, payload)) return;
        if (debounceMs <= 0) {
          void run();
          return;
        }
        if (timer !== null) clearT(timer);
        timer = setT(() => {
          timer = null;
          void run();
        }, debounceMs);
      };
      void run();
      const stop = listenTable(M.table, schedule);
      return () => {
        alive = false;
        if (timer !== null) clearT(timer);
        stop();
      };
    }
    const resolveRow = (row, cur) => {
      const out = { ...row };
      for (const k of Object.keys(out)) {
        if (isSV(out[k])) out[k] = applySV(cur ? cur[k] : null, out[k]);
      }
      return out;
    };
    const resolveJsonb = (data, base) => {
      const merged = { ...base };
      for (const [k, v] of Object.entries(data)) merged[k] = isSV(v) ? applySV(base[k], v) : v;
      return merged;
    };
    function docHandle(name, id) {
      const M = mapperOf(name);
      const readRow = async () => {
        const { data, error } = await sb.from(M.table).select("*").eq("id", id).maybeSingle();
        if (error) throw error;
        return data || null;
      };
      return {
        id,
        get: async () => {
          const r = await readRow();
          return { exists: !!r, id, data: () => r ? M.fromDb(r) : null };
        },
        set: async (obj, opt) => {
          const merge = !!(opt == null ? void 0 : opt.merge);
          const cur = merge ? await readRow() : null;
          const { row, data } = M.split(obj);
          const payload = { ...resolveRow(row, cur), id };
          if (data) {
            const base = merge ? (cur == null ? void 0 : cur.data) || {} : {};
            payload.data = resolveJsonb(data, base);
          }
          const { error } = await sb.from(M.table).upsert(payload, { onConflict: "id" });
          if (error) throw error;
        },
        update: async (obj) => {
          const cur = await readRow();
          const { row, data } = M.split(obj);
          const payload = resolveRow(row, cur);
          if (data && Object.keys(data).length) {
            payload.data = resolveJsonb(data, (cur == null ? void 0 : cur.data) || {});
          }
          const { error } = await sb.from(M.table).update(payload).eq("id", id);
          if (error) throw error;
        },
        delete: async () => {
          const { error } = await sb.from(M.table).delete().eq("id", id);
          if (error) throw error;
        },
        onSnapshot: (cb, errCb) => watchRows(name, (q) => q.eq("id", id), (rows) => {
          const r = rows[0];
          cb({ exists: !!r, id, data: () => r ? M.fromDb(r) : null });
        }, errCb, [["id", id]]),
        /* Firebase 시절의 users/{uid}/savedPhotos 하위 컬렉션.
           Supabase 에서는 saved_photos 테이블 한 장이라, 이름으로 갈라 보낸다. */
        collection: (sub) => {
          if (sub === "savedPhotos") return savedPhotosHandle(id);
          throw new Error(`알 수 없는 하위 컬렉션: ${sub}`);
        }
      };
    }
    const eqsOf = (name, ops) => {
      var _a2;
      const F = FIELD_COL[name] || {};
      const out = [];
      for (const o of ops) {
        if (o.k !== "where" || o.op === "in") continue;
        const v = o.f === "role" ? (_a2 = ROLE_TO_DB[String(o.v)]) != null ? _a2 : o.v : o.v;
        out.push([F[o.f] || o.f, v]);
      }
      return out;
    };
    const applyOps = (q, name, ops) => {
      const F = FIELD_COL[name] || {};
      const eqs = eqsOf(name, ops);
      let out = q;
      let i = 0;
      for (const o of ops) {
        if (o.k === "where" && o.op === "in") {
          if (!out.in) throw new Error('이 연결은 where(…, "in", …) 를 지원하지 않아요.');
          out = out.in(F[o.f] || o.f, Array.isArray(o.v) ? o.v : []);
        } else if (o.k === "where") {
          const [col, v] = eqs[i++];
          out = out.eq(col, v);
        } else if (o.k === "order") {
          out = out.order(F[o.f] || o.f, { ascending: o.dir !== "desc", nullsFirst: false });
        } else if (o.k === "limit") {
          if (o.n > PAGE && out.range) return paged(out, name, ops, o.n);
          out = out.limit(o.n);
        }
      }
      return out;
    };
    const PAGE = 1e3;
    const paged = (first, name, ops, n) => {
      const read = async () => {
        const all = [];
        let q = first;
        for (let from = 0; ; from += PAGE) {
          const want = Math.min(PAGE, n - from);
          const { data, error } = await q.order("id", { ascending: true, nullsFirst: false }).range(from, from + want - 1).then((r) => r);
          if (error) return { data: null, error };
          const seen = new Set(all.map((r) => r.id));
          all.push(...(data || []).filter((r) => !seen.has(r.id)));
          if ((data || []).length < want || from + want >= n) return { data: all, error: null };
          q = applyOps(sb.from(mapperOf(name).table).select("*"), name, ops.filter((x) => x.k !== "limit"));
        }
      };
      return { then: (res) => read().then(res) };
    };
    function collHandle(name) {
      const M = mapperOf(name);
      const make = (ops) => ({
        /** op 은 "==" 와 "in" 만 받는다. 다른 것을 조용히 등호로 바꾸면 엉뚱한 결과가 나온다. */
        where(f, op, v) {
          if (op === "in") {
            if (!Array.isArray(v)) throw new Error(`where(…, "in", …) 에는 배열을 주세요.`);
            return make([...ops, { k: "where", f, v, op: "in" }]);
          }
          if (op !== "==" && op !== "=") {
            throw new Error(`where 는 "==" 만 지원합니다 (받은 값: ${op}). 나머지는 화면에서 걸러주세요.`);
          }
          return make([...ops, { k: "where", f, v }]);
        },
        orderBy: (f, dir) => make([...ops, { k: "order", f, dir }]),
        limit: (n) => make([...ops, { k: "limit", n }]),
        doc: (id) => docHandle(name, id),
        /** opt.id 를 주면 그 id 로 넣는다 — 같은 id 로 두 번 넣으면 DB 가 23505 로 막는다
            (앱이 id 를 먼저 정해 두면 새로고침 뒤 다시 올려도 한 번만 들어간다) */
        add: async (obj, opt) => {
          const { row, data } = M.split(obj);
          const payload = resolveRow(row, null);
          if (opt == null ? void 0 : opt.id) payload.id = opt.id;
          if (data) payload.data = resolveJsonb(data, {});
          const { data: ins, error } = await sb.from(M.table).insert(payload).select("id").single();
          if (error) throw error;
          if (!ins) throw new Error("저장은 됐지만 결과를 받지 못했어요.");
          return { id: String(ins.id) };
        },
        get: async () => {
          const { data, error } = await applyOps(sb.from(M.table).select("*"), name, ops).then((r) => r);
          if (error) throw error;
          return { docs: (data || []).map((r) => ({ id: String(r.id), data: () => M.fromDb(r) })) };
        },
        onSnapshot: (cb, errCb) => watchRows(name, (q) => applyOps(q, name, ops), (rows) => {
          cb({ docs: rows.map((r) => ({ id: String(r.id), data: () => M.fromDb(r) })) });
        }, errCb, eqsOf(name, ops))
      });
      return make([]);
    }
    let myFamilyId = null;
    const loadFamily = async () => {
      const { data } = await sb.from("families").select("*").limit(1).maybeSingle();
      if (data) myFamilyId = String(data.id);
      return data || null;
    };
    function watchFamily(cb, errCb) {
      let alive = true;
      let timer = null;
      const run = async () => {
        try {
          const { data, error } = await sb.from("families").select("*").limit(1).maybeSingle();
          if (!alive) return;
          if (error) {
            errCb == null ? void 0 : errCb(error);
            return;
          }
          if (data) myFamilyId = String(data.id);
          cb({ exists: !!data, data: () => data ? data.baby : null });
        } catch (e) {
          if (alive) errCb == null ? void 0 : errCb(e);
        }
      };
      const schedule = () => {
        if (!alive) return;
        if (debounceMs <= 0) {
          void run();
          return;
        }
        if (timer !== null) clearT(timer);
        timer = setT(() => {
          timer = null;
          void run();
        }, debounceMs);
      };
      void run();
      const stop = listenTable("families", schedule);
      return () => {
        alive = false;
        if (timer !== null) clearT(timer);
        stop();
      };
    }
    const settingsHandle = () => ({
      onSnapshot: watchFamily,
      get: async () => {
        const f = await loadFamily();
        return { exists: !!f, data: () => f ? f.baby : null };
      },
      set: async (obj, opt) => {
        const f = await loadFamily();
        if (!f) throw new Error("가족 정보를 찾을 수 없어요. 다시 로그인해주세요.");
        const base = (opt == null ? void 0 : opt.merge) ? f.baby || {} : {};
        const { error } = await sb.from("families").update({ baby: { ...base, ...obj } }).eq("id", String(f.id));
        if (error) throw error;
      }
    });
    function savedPhotosHandle(uid) {
      const self = {
        // 정렬은 아래에서 savedAt 내림차순으로 고정한다. 체이닝만 받아넘긴다.
        orderBy: () => self,
        limit: () => self,
        where: () => self,
        doc: (mediaId) => ({
          set: async () => {
            const { error } = await sb.from("saved_photos").upsert({ user_id: uid, media_id: mediaId }, { onConflict: "user_id,media_id" });
            if (error) throw error;
          },
          delete: async () => {
            const { error } = await sb.from("saved_photos").delete().eq("user_id", uid).eq("media_id", mediaId);
            if (error) throw error;
          }
        }),
        onSnapshot: (cb, errCb) => {
          let alive = true;
          let timer = null;
          const run = async () => {
            try {
              const { data, error } = await sb.from("saved_photos").select("*").eq("user_id", uid).order("saved_at", { ascending: false, nullsFirst: false }).then((r) => r);
              if (!alive) return;
              if (error) {
                errCb == null ? void 0 : errCb(error);
                return;
              }
              cb({
                docs: (data || []).map((r) => ({
                  id: String(r.media_id),
                  data: () => ({ photoRef: r.media_id, savedAt: r.saved_at })
                }))
              });
            } catch (e) {
              if (alive) errCb == null ? void 0 : errCb(e);
            }
          };
          const schedule = () => {
            if (!alive) return;
            if (debounceMs <= 0) {
              void run();
              return;
            }
            if (timer !== null) clearT(timer);
            timer = setT(() => {
              timer = null;
              void run();
            }, debounceMs);
          };
          void run();
          const stop = listenTable("saved_photos", schedule);
          return () => {
            alive = false;
            if (timer !== null) clearT(timer);
            stop();
          };
        }
      };
      return self;
    }
    const COL = {
      records: () => collHandle("records"),
      photos: () => collHandle("photos"),
      users: () => collHandle("users"),
      albums: () => collHandle("albums"),
      settings: settingsHandle
    };
    return {
      COL,
      /** 컬렉션 핸들 — users/{uid}/savedPhotos 대응 */
      savedPhotosHandle,
      loadFamily,
      familyId: () => myFamilyId,
      resetFamilyId: () => {
        myFamilyId = null;
      },
      /** 서버 기준 '지금' */
      TS: () => SV.serverTimestamp()
    };
  }
  const DESK_PREFIX = "desk:";
  const isDeskPath = (p) => typeof p === "string" && p.startsWith(DESK_PREFIX);
  const deskKey = (p) => isDeskPath(p) ? p.slice(DESK_PREFIX.length) : p;
  function normalizeDeskUrl(input) {
    const s = String(input != null ? input : "").trim();
    if (!s) return null;
    let u;
    try {
      u = new URL(s);
    } catch {
      return null;
    }
    const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
    if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) return null;
    if (u.username || u.password || u.search || u.hash) return null;
    const path = u.pathname.replace(/\/+$/, "");
    return `${u.protocol}//${u.host}${path}`;
  }
  const DESK_KEY_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*(\/[A-Za-z0-9][A-Za-z0-9_-]*)*\.[a-z0-9]{1,5}$/;
  const isValidDeskKey = (k) => typeof k === "string" && k.length <= 200 && DESK_KEY_RE.test(k);
  function createDeskClient(o) {
    var _a, _b, _c;
    const url = normalizeDeskUrl(o.url);
    if (!url) throw new Error("데스크탑 저장소 주소가 올바르지 않아요 (https:// 로 시작해야 해요).");
    const doFetch = (_a = o.fetchFn) != null ? _a : (...a) => fetch(...a);
    const now = (_b = o.nowFn) != null ? _b : () => Date.now();
    const ttl = (_c = o.healthTtlMs) != null ? _c : 3e4;
    let cached = null;
    const objUrl = (key) => {
      if (!isValidDeskKey(key)) throw new Error("사진 경로가 올바르지 않아요.");
      return `${url}/o/${key}`;
    };
    const authed = async () => {
      const t = await o.getToken();
      if (!t) throw new Error("로그인이 필요해요.");
      return { Authorization: `Bearer ${t}` };
    };
    const fail = (res) => deskError(res.status);
    async function health(force = false) {
      const t = now();
      if (!force && cached && t - cached.at < ttl) return cached.h;
      let h;
      try {
        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 6e3) : null;
        let tok = null;
        try {
          tok = await o.getToken();
        } catch {
          tok = null;
        }
        const res = await doFetch(`${url}/health`, {
          method: "GET",
          signal: ctrl == null ? void 0 : ctrl.signal,
          cache: "no-store",
          ...tok ? { headers: { Authorization: `Bearer ${tok}` } } : {}
        });
        if (timer) clearTimeout(timer);
        if (!res.ok) h = { ok: false, error: `HTTP ${res.status}` };
        else {
          const j = await res.json().catch(() => ({}));
          h = { ok: j.ok !== false, used: num$3(j.used), free: num$3(j.free), files: num$3(j.files), version: typeof j.version === "string" ? j.version : void 0 };
        }
      } catch (e) {
        h = { ok: false, error: e instanceof Error && e.name === "AbortError" ? "응답 없음 (꺼져 있거나 주소가 틀려요)" : "연결할 수 없어요" };
      }
      cached = { at: t, h };
      return h;
    }
    async function put(key, body, contentType = "application/octet-stream") {
      var _a2, _b2;
      const waits = (_a2 = o.retryMs) != null ? _a2 : [2e3, 5e3, 1e4];
      const target = objUrl(key), auth = await authed();
      let res;
      for (let i = 0; ; i++) {
        const again = i < waits.length;
        try {
          res = await doFetch(target, {
            method: "PUT",
            headers: { ...auth, "Content-Type": contentType },
            body
          });
          if (res.status !== 429 || !again) break;
        } catch (e) {
          if (!again) throw e;
        }
        await new Promise((ok) => setTimeout(ok, waits[i]));
      }
      if (res.status === 409) {
        const have = await size(key);
        const want = sizeOf(body);
        if (have != null && have === want) return { bytes: have };
        throw deskError(409);
      }
      if (!res.ok) throw fail(res);
      const j = await res.json().catch(() => ({}));
      return { bytes: (_b2 = num$3(j.bytes)) != null ? _b2 : sizeOf(body) };
    }
    async function get(key) {
      const res = await doFetch(objUrl(key), { method: "GET", headers: await authed() });
      if (!res.ok) throw fail(res);
      return res;
    }
    async function size(key) {
      const res = await doFetch(objUrl(key), { method: "HEAD", headers: await authed() });
      if (res.status === 404) return null;
      if (!res.ok) throw fail(res);
      const n = Number(res.headers.get("content-length"));
      return Number.isFinite(n) ? n : null;
    }
    async function del(key) {
      const res = await doFetch(objUrl(key), { method: "DELETE", headers: await authed() });
      if (res.status === 404) return;
      if (!res.ok) throw fail(res);
    }
    async function streamUrl(key) {
      try {
        if (!isValidDeskKey(key)) return null;
        const res = await doFetch(`${url}/sign/${key}`, { method: "POST", headers: await authed() });
        if (!res.ok) return null;
        const j = await res.json().catch(() => ({}));
        return typeof j.path === "string" && j.path.startsWith(`/o/${key}?st=`) ? url + j.path : null;
      } catch {
        return null;
      }
    }
    async function frame(key, kind) {
      var _a2;
      const waits = (_a2 = o.retryMs) != null ? _a2 : [1500, 3e3];
      try {
        for (let i = 0; ; i++) {
          const res = await doFetch(`${objUrl(key)}?frame=${kind}`, { method: "GET", headers: await authed() });
          if (res.status === 429 && i < waits.length) {
            await new Promise((ok) => setTimeout(ok, waits[i]));
            continue;
          }
          if (!res.ok) return null;
          const b = await res.blob();
          return b.size > 100 ? b : null;
        }
      } catch {
        return null;
      }
    }
    async function preview(key, timeoutMs = 4e3) {
      if (!isValidDeskKey(key) || !key.endsWith("_p.jpg")) return { blob: null, down: false };
      const h = await health();
      if (!h.ok) return { blob: null, down: true };
      if (!versionAtLeast(h.version, DESK_PREVIEW_VERSION)) return { blob: null, down: false };
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
      try {
        const res = await doFetch(`${url}/p/${key}`, { method: "GET", headers: await authed(), signal: ctrl == null ? void 0 : ctrl.signal, cache: "no-store" });
        if (!res.ok) return { blob: null, down: res.status >= 500 };
        const b = await res.blob();
        return { blob: b.size > 100 && /^image\//.test(b.type) ? b : null, down: false };
      } catch {
        return { blob: null, down: true };
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
    async function backupStatus() {
      const res = await doFetch(`${url}/backup/status`, { method: "GET", headers: await authed(), cache: "no-store" });
      if (res.status === 404) return { ...parseBackupStatus({}), available: false, enabled: false };
      if (!res.ok) throw fail(res);
      const j = await res.json().catch(() => ({}));
      return parseBackupStatus(j);
    }
    async function backupRun() {
      const res = await doFetch(`${url}/backup/run`, { method: "POST", headers: await authed() });
      if (res.status === 409) return { started: false, running: true };
      if (res.status === 404) throw new Error("이 데스크탑 서버는 백업 기능이 없어요. 서버를 새 버전으로 바꿔 주세요.");
      if (res.status === 503) throw new Error("데스크탑 백업이 꺼져 있어요 (.env 의 백업 계정을 확인해 주세요).");
      if (!res.ok) throw fail(res);
      return { started: true, running: true };
    }
    return { url, health, put, get, size, del, streamUrl, frame, preview, backupStatus, backupRun };
  }
  const DESK_PREVIEW_VERSION = "1.3.0";
  function versionAtLeast(v, min) {
    var _a, _b;
    if (!v || !/^\d+(\.\d+)*$/.test(v)) return false;
    const a = v.split(".").map(Number), b = min.split(".").map(Number);
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const d = ((_a = a[i]) != null ? _a : 0) - ((_b = b[i]) != null ? _b : 0);
      if (d) return d > 0;
    }
    return true;
  }
  function deskError(status) {
    switch (status) {
      case 401:
        return new Error("데스크탑 저장소가 로그인을 받아주지 않았어요. 다시 로그인해 보세요.");
      case 403:
        return new Error("이 사진을 데스크탑에서 다룰 권한이 없어요.");
      case 404:
        return new Error("데스크탑에 그 사진이 없어요.");
      case 409:
        return new Error("데스크탑에 이미 있는 파일이에요 (크기가 달라 덮어쓰지 않았어요).");
      case 413:
        return new Error("사진이 너무 커서 데스크탑이 받지 않았어요.");
      case 415:
        return new Error("데스크탑이 지원하지 않는 파일 형식이에요.");
      case 429:
        return new Error("데스크탑에 올리는 게 많아요. 잠시 후 다시 해 주세요.");
      case 507:
        return new Error("데스크탑 디스크 공간 부족 — 디스크가 가득 찼어요.");
      default:
        return new Error(`데스크탑 저장소 오류 (HTTP ${status})`);
    }
  }
  const strOrNull = (v) => typeof v === "string" && v ? v : typeof v === "number" && Number.isFinite(v) ? new Date(v).toISOString() : null;
  const countsOf = (v) => {
    const out = {};
    if (v && typeof v === "object") {
      for (const [k, n] of Object.entries(v)) {
        if (typeof n === "number" && Number.isFinite(n)) out[k] = n;
      }
    }
    return out;
  };
  function parseBackupStatus(j) {
    var _a, _b, _c, _d;
    const o = j || {};
    const lr = o.lastRun && typeof o.lastRun === "object" ? o.lastRun : null;
    const lastRun = lr ? (_a = strOrNull(lr.finishedAt)) != null ? _a : strOrNull(lr.startedAt) : strOrNull(o.lastRun);
    const okv = lr && typeof lr.ok === "boolean" ? lr.ok : typeof o.ok === "boolean" ? o.ok : null;
    const counts = lr && lr.counts ? countsOf(lr.counts) : countsOf(o.counts);
    const errv = lr && typeof lr.error === "string" && lr.error ? lr.error : typeof o.error === "string" && o.error ? o.error : null;
    return {
      available: true,
      enabled: o.enabled !== false,
      reason: typeof o.reason === "string" && o.reason ? o.reason : null,
      running: o.running === true,
      at: typeof o.at === "string" && o.at ? o.at : null,
      nextRunAt: strOrNull(o.nextRunAt),
      keepDays: (_b = num$3(o.keepDays)) != null ? _b : null,
      lastRun,
      ok: lastRun || lr ? okv : null,
      counts,
      bytes: (_d = (_c = lr ? num$3(lr.bytes) : void 0) != null ? _c : num$3(o.bytes)) != null ? _d : null,
      error: errv
    };
  }
  const COUNT_LABEL = {
    records: ["기록", "건"],
    media: ["사진", "장"],
    photos: ["사진", "장"],
    albums: ["앨범", "개"],
    files: ["파일", "개"],
    downloaded: ["새로 받음", "개"],
    skipped: ["이미 있음", "개"],
    failed: ["실패", "개"]
  };
  function fmtBackupCounts(counts) {
    return Object.entries(counts || {}).map(([k, v]) => {
      const l = COUNT_LABEL[k];
      return l ? `${l[0]} ${v.toLocaleString()}${l[1]}` : `${k} ${v}`;
    }).join(" · ");
  }
  const DESK_TRUST_KEY = "toto-desk-trusted";
  function deskOrigin(input) {
    const u = normalizeDeskUrl(input);
    if (!u) return null;
    try {
      return new URL(u).origin;
    } catch {
      return null;
    }
  }
  function isTrustedDesk(input, trusted) {
    const o = deskOrigin(input);
    return !!o && !!trusted && o === trusted;
  }
  function deskHost(input) {
    const o = deskOrigin(input);
    if (!o) return "";
    try {
      return new URL(o).host;
    } catch {
      return "";
    }
  }
  const num$3 = (v) => typeof v === "number" && Number.isFinite(v) ? v : void 0;
  const sizeOf = (b) => b instanceof Blob ? b.size : b.byteLength;
  const SUPABASE_FREE_BYTES = 1024 ** 3;
  const VARIANT_BYTES_PER_PHOTO = 450 * 1024;
  const TYPICAL_ORIGINAL_BYTES = 3.2 * 1024 * 1024;
  function estimateUsage(photos2, originalsToDesk, limit = SUPABASE_FREE_BYTES) {
    let supabaseBytes = 0, deskBytes = 0, onDesk = 0;
    for (const p of photos2) {
      const b = typeof p.bytes === "number" && p.bytes > 0 ? p.bytes : TYPICAL_ORIGINAL_BYTES;
      supabaseBytes += VARIANT_BYTES_PER_PHOTO;
      if (isDeskPath(p.storagePath)) {
        onDesk++;
        deskBytes += b;
      } else supabaseBytes += b;
    }
    const perPhoto = originalsToDesk ? VARIANT_BYTES_PER_PHOTO : VARIANT_BYTES_PER_PHOTO + TYPICAL_ORIGINAL_BYTES;
    const room = Math.max(0, Math.floor((limit - supabaseBytes) / perPhoto));
    return {
      photos: photos2.length,
      onDesk,
      supabaseBytes,
      deskBytes,
      pct: Math.round(supabaseBytes / limit * 1e3) / 10,
      roomPhotos: room
    };
  }
  function fmtBytes(n) {
    if (n == null || !Number.isFinite(n)) return "-";
    if (n < 1024) return `${n} B`;
    if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
    if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
    if (n < 1024 ** 4) return `${(n / 1024 ** 3).toFixed(2)} GB`;
    return `${(n / 1024 ** 4).toFixed(2)} TB`;
  }
  const TTL_SEC = 60 * 60;
  const RENEW_MS = 2 * 60 * 1e3;
  const CHUNK = 90;
  function createStorage(client, bucket, opts = {}) {
    var _a, _b;
    const now = (_a = opts.nowFn) != null ? _a : () => Date.now();
    const doFetch = (_b = opts.fetchFn) != null ? _b : (...a) => fetch(...a);
    const cache = /* @__PURE__ */ new Map();
    const clear = () => {
      cache.clear();
    };
    async function signPaths(paths) {
      var _a2;
      const t = now();
      const uniq = [...new Set((paths || []).filter((p) => !!p && !isDeskPath(p)))];
      const need = uniq.filter((p) => {
        const c = cache.get(p);
        return !c || c.exp < t + RENEW_MS;
      });
      for (let i = 0; i < need.length; i += CHUNK) {
        const chunk = need.slice(i, i + CHUNK);
        try {
          const { data, error } = await client.storage.from(bucket).createSignedUrls(chunk, TTL_SEC);
          if (error) continue;
          for (const d of data != null ? data : []) {
            const url = (_a2 = d.signedUrl) != null ? _a2 : d.signedURL;
            if (url && d.path) cache.set(d.path, { url, exp: t + TTL_SEC * 1e3 });
          }
        } catch {
        }
      }
      const out = {};
      for (const p of uniq) {
        const c = cache.get(p);
        if (c) out[p] = c.url;
      }
      return out;
    }
    const signOne = async (path) => {
      var _a2;
      if (!path) return null;
      const map = await signPaths([path]);
      return (_a2 = map[path]) != null ? _a2 : null;
    };
    async function fetchSigned(path) {
      let url = await signOne(path);
      if (!url) throw new Error("사진 주소를 받지 못했어요.");
      let res = await doFetch(url);
      if (res.status === 400 || res.status === 403 || res.status === 404) {
        cache.delete(path);
        url = await signOne(path);
        if (url) res = await doFetch(url);
      }
      if (!res.ok) throw new Error(`사진을 불러오지 못했어요 (HTTP ${res.status})`);
      return res;
    }
    async function removeFiles(paths) {
      const list = (Array.isArray(paths) ? paths : [paths]).filter((p) => !!p && !isDeskPath(p));
      if (!list.length) return;
      try {
        await client.storage.from(bucket).remove(list);
      } catch {
      } finally {
        list.forEach((p) => cache.delete(p));
      }
    }
    return {
      signPaths,
      signOne,
      fetchSigned,
      removeFiles,
      clearSignedUrlCache: clear,
      /** 테스트·진단용 */
      cacheSize: () => cache.size
    };
  }
  const isPrivate = (vis) => (vis || "public") === "private";
  function isGiftFor(p, uid) {
    return !!p && !!uid && p.vis === "gift" && Array.isArray(p.giftTo) && p.giftTo.includes(uid);
  }
  function canSeePhoto(p, uid, isAdmin, isParent2 = isAdmin) {
    if (!p) return false;
    if (isAdmin) return true;
    if ((p.vis || "") === "parents") return isParent2;
    if ((p.vis || "") === "pending") return !!uid && p.uploadedBy === uid;
    if ((p.vis || "") === "gift") return isParent2 || isGiftFor(p, uid);
    if (!isPrivate(p.vis)) return true;
    return !!uid && p.uploadedBy === uid;
  }
  function isTucked(p, isParent2) {
    return !!p && isParent2 && (isPrivate(p.vis) || p.vis === "parents");
  }
  function canSeeLetter(l, uid, isAdmin) {
    if (!l) return false;
    if (isAdmin) return true;
    if (!isPrivate(l.vis)) return true;
    return !!uid && l.createdBy === uid;
  }
  function likeCountOf(photo) {
    if (!photo) return 0;
    if (Array.isArray(photo.likedBy)) return photo.likedBy.length;
    return typeof photo.likeCount === "number" && Number.isFinite(photo.likeCount) ? photo.likeCount : 0;
  }
  function likedByMe(photo, uid) {
    if (!photo || !uid || !Array.isArray(photo.likedBy)) return false;
    return photo.likedBy.includes(uid);
  }
  const MEDALS = [
    { id: "login3", icon: "🌱", name: "첫 발걸음", type: "login", goal: 3, desc: "3일 접속" },
    { id: "login10", icon: "🔥", name: "꾸준한 사랑", type: "login", goal: 10, desc: "10일 접속" },
    { id: "login30", icon: "👑", name: "한결같은 마음", type: "login", goal: 30, desc: "30일 접속" },
    { id: "letter1", icon: "💌", name: "첫 편지", type: "letter", goal: 1, desc: "편지 1회" },
    { id: "letter10", icon: "✍️", name: "편지왕", type: "letter", goal: 10, desc: "편지 10회" },
    { id: "letter30", icon: "🏆", name: "마음 부자", type: "letter", goal: 30, desc: "편지 30회" }
  ];
  function medalStats(u) {
    const days = u && Array.isArray(u.loginDays) ? u.loginDays.length : 0;
    const letters = u && typeof u.letterCount === "number" && Number.isFinite(u.letterCount) ? Math.max(0, Math.floor(u.letterCount)) : 0;
    return { login: days, letter: letters };
  }
  function earnedMedals(u) {
    const s = medalStats(u);
    return MEDALS.filter((m) => s[m.type] >= m.goal);
  }
  function medalProgress(u, m) {
    const s = medalStats(u);
    const value = Math.min(s[m.type], m.goal);
    return { value, goal: m.goal, ratio: m.goal > 0 ? value / m.goal : 0 };
  }
  function newMedals(u, seen) {
    const s = new Set(Array.isArray(seen) ? seen : []);
    return earnedMedals(u).filter((m) => !s.has(m.id));
  }
  const KST = 9 * 3600 * 1e3;
  const DAY$2 = 864e5;
  function kstDay(d) {
    return new Date(d.getTime() + KST).toISOString().slice(0, 10);
  }
  function toDate(v) {
    if (v == null || v === "") return null;
    const d = v instanceof Date ? v : new Date(String(v));
    return Number.isFinite(d.getTime()) ? d : null;
  }
  function timeAgo(v, now) {
    const d = toDate(v);
    if (!d) return "-";
    const ms2 = now.getTime() - d.getTime();
    if (ms2 < 6e4) return "방금";
    if (ms2 < 36e5) return `${Math.floor(ms2 / 6e4)}분 전`;
    const dayDiff = Math.round((Date.parse(kstDay(now)) - Date.parse(kstDay(d))) / DAY$2);
    if (dayDiff <= 0) return `${Math.floor(ms2 / 36e5)}시간 전`;
    if (dayDiff === 1) return "어제";
    if (dayDiff < 7) return `${dayDiff}일 전`;
    const k = new Date(d.getTime() + KST);
    return `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일`;
  }
  const ACCESS_HIDDEN = /* @__PURE__ */ new Set([
    "dd3e6bdd-1e09-4100-8030-201ef475b753",
    "d7bab053-849c-48ad-8393-a9312ca44260",
    "104c880d-29bd-4467-8f92-6969c2c0b865"
  ]);
  function accessSummary(users2, now) {
    const today = kstDay(now);
    const days7 = Array.from({ length: 7 }, (_, i) => kstDay(new Date(now.getTime() - (6 - i) * DAY$2)));
    const rows = (users2 || []).filter((u) => !ACCESS_HIDDEN.has(u.uid)).map((u) => {
      const set = new Set(Array.isArray(u.loginDays) ? u.loginDays.map(String) : []);
      const week = days7.map((d) => set.has(d));
      const lastLogin = toDate(u.lastLogin);
      return {
        uid: u.uid,
        name: u.name || "이름없음",
        role: u.role,
        lastLogin,
        ago: timeAgo(lastLogin, now),
        today: set.has(today),
        week,
        weekDays: week.filter(Boolean).length,
        totalDays: set.size
      };
    });
    rows.sort((a, b) => (b.lastLogin ? b.lastLogin.getTime() : -1) - (a.lastLogin ? a.lastLogin.getTime() : -1));
    return { rows, todayCount: rows.filter((r) => r.today).length, weekCount: rows.filter((r) => r.weekDays > 0).length };
  }
  const DEFS = [
    { key: "m1", label: "한 달", emoji: "🌙", months: 1 },
    { key: "d50", label: "50일", emoji: "🌼", days: 50 },
    { key: "d100", label: "100일", emoji: "💯", days: 100 },
    { key: "m6", label: "6개월", emoji: "🌈", months: 6 },
    { key: "d200", label: "200일", emoji: "🌟", days: 200 },
    { key: "d300", label: "300일", emoji: "🍀", days: 300 },
    { key: "y1", label: "첫 돌", emoji: "🎂", months: 12 },
    { key: "y2", label: "두 돌", emoji: "🎉", months: 24 }
  ];
  const parse$1 = (s) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "").trim());
    return m ? [+m[1], +m[2], +m[3]] : null;
  };
  const fmt = (t) => new Date(t).toISOString().slice(0, 10);
  const utc = (y, m, d) => Date.UTC(y, m - 1, d);
  const DAY$1 = 864e5;
  function milestoneDates(birth) {
    const b = parse$1(birth);
    if (!b) return [];
    const [y, m, d] = b;
    return DEFS.map((def2) => {
      let t;
      if (def2.days) t = utc(y, m, d) + (def2.days - 1) * DAY$1;
      else {
        const total = m - 1 + (def2.months || 0);
        const ty = y + Math.floor(total / 12), tm = total % 12 + 1;
        const last = new Date(Date.UTC(ty, tm, 0)).getUTCDate();
        t = utc(ty, tm, Math.min(d, last));
      }
      return { key: def2.key, label: def2.label, emoji: def2.emoji, date: fmt(t) };
    }).sort((a, b2) => a.date.localeCompare(b2.date));
  }
  function milestoneNow(birth, today, celebrateDays = 3) {
    const list = milestoneDates(birth);
    const t = parse$1(today);
    if (!list.length || !t) return { current: null, next: null, dLeft: null };
    const tt = utc(t[0], t[1], t[2]);
    let current = null;
    for (const m of list) {
      const p = parse$1(m.date);
      const mt = utc(p[0], p[1], p[2]);
      if (tt >= mt && tt < mt + celebrateDays * DAY$1) current = m;
    }
    const next = list.find((m) => m.date > today) || null;
    const dLeft = next ? Math.round((Date.parse(next.date) - tt) / DAY$1) : null;
    return { current, next, dLeft };
  }
  function dayCount(birth, day) {
    const b = parse$1(birth), t = parse$1(day);
    if (!b || !t) return null;
    return Math.round((utc(t[0], t[1], t[2]) - utc(b[0], b[1], b[2])) / DAY$1) + 1;
  }
  function tempStage(t) {
    if (t == null || !Number.isFinite(t)) return null;
    if (t < 36) {
      return {
        label: "낮은 편",
        color: "text-sky-600",
        bg: "bg-sky-50 dark:bg-sky-900/30",
        msg: "일반적인 참고 범위(36.5~37.5℃)보다 낮게 적혔어요. 보온 후에도 이어지면 소아과에 문의해보세요."
      };
    }
    if (t <= 37.5) {
      return {
        label: "참고 범위",
        color: "text-teal-600",
        bg: "bg-teal-50 dark:bg-teal-900/30",
        msg: "흔히 말하는 참고 범위(36.5~37.5℃) 안이에요. 아기 모습이 평소와 다르면 수치와 무관하게 진료를 받아보세요."
      };
    }
    if (t < 38) {
      return {
        label: "조금 높음",
        color: "text-amber-600",
        bg: "bg-amber-50 dark:bg-amber-900/30",
        msg: "참고 범위보다 조금 높아요. 경과를 적어두시고, 처짐·수유 거부 같은 변화가 있으면 진료를 받아보세요."
      };
    }
    return {
      label: "38℃ 이상",
      color: "text-rose-600",
      bg: "bg-rose-50 dark:bg-rose-900/30",
      msg: "⚠️ 38℃ 이상으로 적혔어요. 생후 3개월 미만이면 바로 소아과 진료를 권합니다."
    };
  }
  function fhrCheck(bpm) {
    if (bpm == null || bpm === "") return null;
    const v = Number(bpm);
    if (!Number.isFinite(v)) return null;
    if (v >= 120 && v <= 160) {
      return { ok: true, msg: "일반적인 참고 범위(120~160 bpm) 안이에요." };
    }
    return {
      ok: false,
      msg: "⚠️ 참고 범위(120~160 bpm) 밖으로 적혔어요. 진료 때 이 기록을 보여주세요. 판단은 산부인과에서 받아야 합니다."
    };
  }
  function crlGuide(week) {
    if (week == null || week === "") return null;
    const w = Number(week);
    if (!Number.isFinite(w)) return null;
    if (w >= 6 && w <= 13) {
      return { ok: true, msg: "CRL(머리-엉덩이 길이)은 임신 6~13주 주수 측정에 가장 정확합니다." };
    }
    return {
      ok: false,
      msg: "CRL은 보통 6~13주에만 측정합니다. 13주 이후엔 BPD/HC/AC/FL로 주수·체중을 추정합니다."
    };
  }
  const ROLE_LABEL = {
    admin: "관리자",
    member: "구성원",
    viewer: "관람전용",
    family: "가족"
  };
  const roleLabel = (r) => r && ROLE_LABEL[r] || "구성원";
  function createDbHealth() {
    const failed = /* @__PURE__ */ new Map();
    const subs = /* @__PURE__ */ new Set();
    let tick = 0;
    let lastError = null;
    let snapshot = { failedCount: 0, lastError: null, tick: 0 };
    const emit = () => {
      snapshot = { failedCount: failed.size, lastError, tick };
      subs.forEach((f) => f());
    };
    return {
      /** 조회가 실패했다. key 는 조회마다 고유한 이름(예: "records:feeding"). */
      fail(key, e) {
        failed.set(key, e);
        lastError = e;
        emit();
      },
      /** 조회가 성공했다(복구됐다). 실패 목록에 없었다면 아무 일도 없다. */
      ok(key) {
        if (failed.delete(key)) {
          if (failed.size === 0) lastError = null;
          emit();
        }
      },
      /** 구독이 끝났다 — 실패로 남아 배너가 계속 뜨지 않게 지운다. */
      forget(key) {
        if (failed.delete(key)) {
          if (failed.size === 0) lastError = null;
          emit();
        }
      },
      /** 모두 다시 조회하게 한다. */
      retry() {
        failed.clear();
        lastError = null;
        tick++;
        emit();
      },
      /** useSyncExternalStore 용 — 바뀌지 않았으면 같은 객체를 준다. */
      get: () => snapshot,
      subscribe(f) {
        subs.add(f);
        return () => {
          subs.delete(f);
        };
      }
    };
  }
  function isAuthExpired(e) {
    var _a, _b;
    const raw = String((_a = e == null ? void 0 : e.message) != null ? _a : typeof e === "string" ? e : "");
    const code = String((_b = e == null ? void 0 : e.code) != null ? _b : "");
    return /JWT expired|token is expired|invalid JWT|JWSError/i.test(raw) || code === "PGRST301";
  }
  function daysOld(baby, when) {
    const d = toDate$1(when);
    if (!d || !baby.birthDate || !isValidYmd(baby.birthDate)) return null;
    const n = daysBetween(/* @__PURE__ */ new Date(`${baby.birthDate}T00:00:00`), d);
    return n >= 0 ? n + 1 : null;
  }
  function ageTag(baby, when) {
    const n = daysOld(baby, when);
    if (n != null) {
      if (n === 1) return "태어난 날";
      if (n === 100) return "100일";
      if (n === 200) return "200일";
      if (n > 360) {
        const key = ymd(when);
        const y = milestoneDates(baby.birthDate).find((m) => (m.key === "y1" || m.key === "y2") && m.date === key);
        if (y) return y.label;
      }
      return `생후 ${n}일`;
    }
    const d = toDate$1(when);
    if (d && baby.dueDate && isValidYmd(baby.dueDate)) {
      const left = daysBetween(d, /* @__PURE__ */ new Date(`${baby.dueDate}T00:00:00`));
      if (left > 0) return `D-${left}`;
      if (left === 0) return "D-DAY";
    }
    return "";
  }
  function stampText(baby, when) {
    const d = toDate$1(when);
    if (!d) return "";
    const date = `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`;
    return [date, ageTag(baby, d), (baby.name || "").trim()].filter(Boolean).join(" · ");
  }
  const photoDay = (p) => ymd(p.takenAt || p.createdAt);
  function groupByDay(photos2) {
    const m = /* @__PURE__ */ new Map();
    for (const p of photos2) {
      const k = photoDay(p);
      if (!k) continue;
      const arr = m.get(k);
      if (arr) arr.push(p);
      else m.set(k, [p]);
    }
    return m;
  }
  function monthGrid(year, month) {
    const first = new Date(year, month - 1, 1);
    const last = new Date(year, month, 0).getDate();
    const cells = [];
    for (let i = 0; i < first.getDay(); i++) cells.push(null);
    for (let d = 1; d <= last; d++) cells.push(new Date(year, month - 1, d));
    while (cells.length % 7) cells.push(null);
    const weeks = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return weeks;
  }
  function shiftMonth(year, month, by) {
    const d = new Date(year, month - 1 + by, 1);
    return { year: d.getFullYear(), month: d.getMonth() + 1 };
  }
  const WEEKDAYS_KO = ["일", "월", "화", "수", "목", "금", "토"];
  function dayTitle(baby, key, now = /* @__PURE__ */ new Date()) {
    if (!isValidYmd(key)) return "날짜 없음";
    const d = /* @__PURE__ */ new Date(`${key}T12:00:00`);
    const base = `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS_KO[d.getDay()]})`;
    const withYear = d.getFullYear() !== now.getFullYear() ? `${d.getFullYear()}년 ${base}` : base;
    const age = ageTag(baby, d);
    return age ? `${withYear} · ${age}` : withYear;
  }
  function daySections(list) {
    const out = [];
    list.forEach((p, i) => {
      const key = photoDay(p) || "";
      const last = out[out.length - 1];
      if (last && last.key === key) last.items.push({ p, i });
      else out.push({ key, items: [{ p, i }] });
    });
    return out;
  }
  function isParent(profile, isAdmin = false) {
    if (isAdmin) return true;
    if (!profile) return false;
    if (profile.approved === false || profile.disabled) return false;
    const db = profile.roleDb;
    if (typeof db === "string" && db) return db === "admin" || db === "parent";
    return profile.role === "admin" || profile.role === "member";
  }
  function isMissingFunction(err) {
    var _a, _b, _c;
    if (!err) return false;
    const e = err;
    const s = `${String((_a = e.message) != null ? _a : "")} ${String((_b = e.code) != null ? _b : "")} ${String((_c = e.details) != null ? _c : "")}`;
    return /PGRST202|could not find the function|does not exist|42883/i.test(s);
  }
  function albumReadyFrom(res) {
    if (!res || res.error) return false;
    const d = res.data;
    if (d && typeof d === "object" && typeof d.version === "number") return d.version >= 6;
    return res.data != null && res.data !== false;
  }
  function albumVersionFrom(res) {
    if (!albumReadyFrom(res)) return 0;
    const d = res.data;
    return d && typeof d === "object" && typeof d.version === "number" ? d.version : 6;
  }
  const PENDING_VERSION = 7;
  function visOptions(ready) {
    if (!ready) return [{ value: "public", label: "🌐 전체공개" }, { value: "private", label: "🔒 나만보기" }];
    return [
      { value: "parents", label: "👪 부모만" },
      { value: "public", label: "👨‍👩‍👧 초대한 가족" },
      { value: "private", label: "🔒 나만보기" },
      { value: "gift", label: "🎁 지정한 사람만" }
    ];
  }
  const defaultVis = (_ready) => "public";
  function visForDb(vis, ready) {
    const v = String(vis || "public");
    if (v === "private") return "private";
    if (v === "parents") return ready ? "parents" : "public";
    if (v === "gift") return ready ? "gift" : "private";
    return "public";
  }
  const VIS_LABEL = {
    parents: "👪 부모만",
    public: "👨‍👩‍👧 초대한 가족",
    private: "🔒 나만보기",
    pending: "⏳ 승인 대기",
    gift: "🎁 지정한 사람만"
  };
  const MIB = 1024 * 1024;
  const PHOTO_MAX_BYTES = 20 * MIB;
  const VIDEO_MAX_BYTES = 100 * MIB;
  const VIDEO_MAX_SEC = 60;
  const VIDEO_MIMES = ["video/mp4", "video/quicktime"];
  const ALBUM_ACCEPT = "image/*,video/mp4,video/quicktime";
  function mediaKindOf(file) {
    const t = String(file.type || "").toLowerCase();
    const n = String(file.name || "").toLowerCase();
    if (t.startsWith("video/")) return VIDEO_MIMES.includes(t) ? "video" : null;
    if (!t && /\.(mp4|mov)$/.test(n)) return "video";
    if (t.startsWith("image/") || !t) return "image";
    return null;
  }
  function checkMediaLimits(o) {
    if (o.kind === null) return "동영상은 mp4·mov 만 올릴 수 있어요.";
    if (o.kind === "image") {
      if (o.bytes > PHOTO_MAX_BYTES) return `사진이 너무 커요 (${(o.bytes / MIB).toFixed(1)}MB). 20MB 이하만 올릴 수 있어요.`;
      return null;
    }
    if (o.bytes > VIDEO_MAX_BYTES) return `영상이 너무 커요 (${(o.bytes / MIB).toFixed(0)}MB). 100MB 이하만 올릴 수 있어요.`;
    if (o.durationSec != null && Number.isFinite(o.durationSec) && o.durationSec > VIDEO_MAX_SEC + 0.5) {
      return `영상이 너무 길어요 (${fmtDuration(o.durationSec)}). 1분 이하만 올릴 수 있어요.`;
    }
    return null;
  }
  function fmtDuration(sec) {
    const n = typeof sec === "number" ? sec : Number(sec);
    if (!Number.isFinite(n) || n < 0) return "";
    const s = Math.round(n);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }
  function durationForDb(sec) {
    const n = typeof sec === "number" ? sec : Number(sec);
    if (!Number.isFinite(n) || n <= 0) return null;
    return Math.min(61, Math.round(n * 10) / 10);
  }
  function isDuplicateKey(err) {
    var _a, _b;
    if (!err) return false;
    const e = err;
    return String((_a = e.code) != null ? _a : "") === "23505" || /duplicate key/i.test(String((_b = e.message) != null ? _b : ""));
  }
  function newMediaId(rand = defaultUuid) {
    return rand();
  }
  function defaultUuid() {
    const c = globalThis.crypto;
    if (c && typeof c.randomUUID === "function") return c.randomUUID();
    const b = new Uint8Array(16);
    if (c && typeof c.getRandomValues === "function") c.getRandomValues(b);
    else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    b[6] = b[6] & 15 | 64;
    b[8] = b[8] & 63 | 128;
    const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
  const PRESET_TAGS = ["첫 목욕", "배꼽 떨어진 날", "첫 웃음", "첫 외출"];
  function normalizeTag(s) {
    return String(s != null ? s : "").trim().replace(/^#+/, "").replace(/\s+/g, " ").trim().slice(0, 20);
  }
  function cleanTags(tags) {
    const out = [];
    for (const t of Array.isArray(tags) ? tags : []) {
      const n = normalizeTag(t);
      if (n && !out.includes(n)) out.push(n);
      if (out.length >= 10) break;
    }
    return out;
  }
  const isVideo = (p) => !!p && p.type === "video";
  const LIVE_MAX_SEC = 3.5;
  function isLive(p) {
    const n = p ? Number(p.durationSec) : NaN;
    return isVideo(p) && p.durationSec != null && n > 0 && n <= LIVE_MAX_SEC;
  }
  function filterByKind(list, kind) {
    if (kind === "video") return list.filter((p) => isVideo(p));
    if (kind === "image") return list.filter((p) => !isVideo(p));
    return list;
  }
  function cleanMediaIds(ids) {
    const out = [];
    for (const v of Array.isArray(ids) ? ids : []) {
      if (typeof v === "string" && v && !out.includes(v)) out.push(v);
      if (out.length >= 20) break;
    }
    return out;
  }
  function pickLinked(ids, rows) {
    const byId = /* @__PURE__ */ new Map();
    for (const r of rows || []) if (r && typeof r.id === "string") byId.set(r.id, r);
    return cleanMediaIds(ids).map((id) => byId.get(id)).filter((r) => !!r);
  }
  const INVITE_RE = /^[A-Z0-9]{4,12}$/;
  function inviteFromSearch(search) {
    try {
      const v = new URLSearchParams(String(search || "")).get("invite");
      const code = String(v || "").trim().toUpperCase();
      return INVITE_RE.test(code) ? code : null;
    } catch {
      return null;
    }
  }
  function inviteLink(origin, pathname, code) {
    return `${origin}${pathname}?invite=${encodeURIComponent(code)}`;
  }
  function stripInvite(search) {
    const p = new URLSearchParams(String(search || ""));
    p.delete("invite");
    const s = p.toString();
    return s ? `?${s}` : "";
  }
  function inviteExpiryText(expiresAt, now = /* @__PURE__ */ new Date()) {
    if (expiresAt == null || expiresAt === "") return "만료 없음";
    const d = new Date(String(expiresAt));
    if (isNaN(d.getTime())) return "만료 없음";
    const ms2 = d.getTime() - now.getTime();
    if (ms2 <= 0) return "만료됨";
    const days = Math.ceil(ms2 / 864e5);
    return `${d.getMonth() + 1}월 ${d.getDate()}일까지 (${days}일 남음)`;
  }
  function parseInviteInfo(data) {
    var _a, _b;
    const r = Array.isArray(data) ? data[0] : data;
    if (!r || typeof r !== "object") return { code: null, expiresAt: null };
    const code = (_a = r.code) != null ? _a : r.invite_code;
    const exp = (_b = r.expires_at) != null ? _b : r.invite_expires_at;
    return {
      code: typeof code === "string" && code ? code : null,
      expiresAt: typeof exp === "string" && exp ? exp : null
    };
  }
  function groupSqlChunks(chunks) {
    const groups = [];
    for (const c of Array.isArray(chunks) ? chunks : []) {
      if (!c || typeof c.sql !== "string") continue;
      const label = typeof c.label === "string" && c.label.trim() ? c.label.trim() : "004·005 보안 수정";
      let g = groups.find((x) => x.label === label);
      if (!g) {
        g = { label, is006: /006|앨범|album/i.test(label), chunks: [] };
        groups.push(g);
      }
      g.chunks.push(c);
    }
    return groups;
  }
  const sqlPrint = (t) => {
    let h = 2166136261;
    for (let i = 0; i < t.length; i++) {
      h ^= t.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  };
  const sqlDoneKey = (c) => typeof c.label === "string" && c.label.trim() ? `${c.label.trim()}#${c.n}#${sqlPrint(c.sql || "")}` : c.n;
  const Album = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    ALBUM_ACCEPT,
    INVITE_RE,
    LIVE_MAX_SEC,
    MIB,
    PENDING_VERSION,
    PHOTO_MAX_BYTES,
    PRESET_TAGS,
    VIDEO_MAX_BYTES,
    VIDEO_MAX_SEC,
    VIDEO_MIMES,
    VIS_LABEL,
    albumReadyFrom,
    albumVersionFrom,
    checkMediaLimits,
    cleanMediaIds,
    cleanTags,
    defaultVis,
    durationForDb,
    filterByKind,
    fmtDuration,
    groupSqlChunks,
    inviteExpiryText,
    inviteFromSearch,
    inviteLink,
    isDuplicateKey,
    isLive,
    isMissingFunction,
    isParent,
    isVideo,
    mediaKindOf,
    newMediaId,
    normalizeTag,
    parseInviteInfo,
    pickLinked,
    sqlDoneKey,
    stripInvite,
    visForDb,
    visOptions
  }, Symbol.toStringTag, { value: "Module" }));
  const REC_TABS_KEY = (born) => `toto-rec-tabs:${born ? "born" : "pregnant"}`;
  function readPinned(raw, defaults, available) {
    const ok = (ids) => Array.isArray(ids) ? ids.filter((x) => typeof x === "string" && available.includes(x)) : [];
    let parsed = null;
    try {
      parsed = raw ? JSON.parse(raw) : null;
    } catch {
      parsed = null;
    }
    const list = orderLike(Array.from(new Set(ok(parsed))), available);
    if (list.length) return list;
    const d = orderLike(ok(defaults), available);
    return d.length ? d : available.slice(0, 1);
  }
  function togglePinned(pinned, id, available) {
    if (!available.includes(id)) return pinned;
    if (pinned.includes(id)) return pinned.length <= 1 ? pinned : pinned.filter((x) => x !== id);
    return orderLike([...pinned, id], available);
  }
  function tabsToShow(pinned, cur) {
    return cur && !pinned.includes(cur) ? [...pinned, cur] : pinned;
  }
  function orderLike(ids, order) {
    return order.filter((x) => ids.includes(x));
  }
  const RecordTabs = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    REC_TABS_KEY,
    readPinned,
    tabsToShow,
    togglePinned
  }, Symbol.toStringTag, { value: "Module" }));
  const ms = (t) => {
    if (t == null || t === "") return null;
    const v = t instanceof Date ? t.getTime() : new Date(t).getTime();
    return Number.isFinite(v) ? v : null;
  };
  function secondRange(t) {
    const v = ms(t);
    if (v == null) return null;
    const start = Math.floor(v / 1e3) * 1e3;
    return { from: new Date(start).toISOString(), to: new Date(start + 1e3).toISOString() };
  }
  function sameShape(a, b) {
    if (!a.width || !a.height || !b.width || !b.height) return true;
    const ra = a.width / a.height, rb = b.width / b.height;
    return Math.abs(ra - rb) / Math.max(ra, rb) < 0.02;
  }
  function looksSame(a, b) {
    const x = ms(a.takenAt), y = ms(b.takenAt);
    if (x == null || y == null) return false;
    return Math.floor(x / 1e3) === Math.floor(y / 1e3) && sameShape(a, b);
  }
  function findDup(c, existing) {
    for (const e of existing || []) if (looksSame(c, e)) return e.id;
    return null;
  }
  function extraCopies(items, keep) {
    const groups = /* @__PURE__ */ new Map();
    for (const x of items) {
      const at = ms(x.takenAt);
      if (!x.id || !x.bytes || x.bytes < 5e4 || at == null) continue;
      const k = [x.type || "image", x.bytes, x.width || 0, x.height || 0, Math.floor(at / 6e4)].join("|");
      const g = groups.get(k);
      if (g) g.push(x);
      else groups.set(k, [x]);
    }
    const out = [];
    for (const g of groups.values()) {
      if (g.length < 2 || new Set(g.map((x) => x.vis || "public")).size > 1) continue;
      const old = (x) => {
        var _a;
        return (_a = ms(x.createdAt)) != null ? _a : Infinity;
      };
      const sorted = g.slice().sort((a, b) => Number(keep(b)) - Number(keep(a)) || old(a) - old(b));
      out.push(...sorted.slice(1).filter((x) => !keep(x)));
    }
    return out;
  }
  const Dedupe = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    extraCopies,
    findDup,
    looksSame,
    secondRange
  }, Symbol.toStringTag, { value: "Module" }));
  const SLIDE_RANGES = [
    { v: "all", l: "전체" },
    { v: "7d", l: "최근 7일" },
    { v: "30d", l: "최근 30일" },
    { v: "month", l: "이번 달" },
    { v: "custom", l: "직접 고르기" }
  ];
  const DEFAULT_SLIDE_OPTS = { range: "all", from: null, to: null, people: [], kind: "photo" };
  const toMs = (v) => {
    if (v == null || v === "") return null;
    if (v instanceof Date) return Number.isFinite(v.getTime()) ? v.getTime() : null;
    const o = v;
    if (typeof o.toDate === "function") return o.toDate().getTime();
    if (typeof o.seconds === "number") return o.seconds * 1e3;
    const t = new Date(v).getTime();
    return Number.isFinite(t) ? t : null;
  };
  const ymdStart = (s) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
    return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : null;
  };
  function rangeBounds(o, now = /* @__PURE__ */ new Date()) {
    const DAY2 = 864e5;
    switch (o.range) {
      case "7d":
        return { from: now.getTime() - 7 * DAY2, to: null };
      case "30d":
        return { from: now.getTime() - 30 * DAY2, to: null };
      case "month":
        return { from: new Date(now.getFullYear(), now.getMonth(), 1).getTime(), to: null };
      case "custom": {
        const f = o.from ? ymdStart(o.from) : null;
        const t = o.to ? ymdStart(o.to) : null;
        return { from: f, to: t == null ? null : t + DAY2 };
      }
      default:
        return { from: null, to: null };
    }
  }
  const isVideoItem = (p) => p.type === "video";
  function filterSlides(list, o, now = /* @__PURE__ */ new Date()) {
    const { from, to } = rangeBounds(o, now);
    const want = (o.people || []).filter(Boolean);
    return (list || []).filter((p) => {
      var _a;
      if (o.kind === "photo" && isVideoItem(p)) return false;
      if (from != null || to != null) {
        const t = (_a = toMs(p.takenAt)) != null ? _a : toMs(p.createdAt);
        if (t == null) return false;
        if (from != null && t < from) return false;
        if (to != null && t >= to) return false;
      }
      if (want.length) {
        const has = p.people || [];
        if (!want.some((w) => has.includes(w))) return false;
      }
      return true;
    });
  }
  function peopleIn(list) {
    const n = /* @__PURE__ */ new Map();
    for (const p of list || []) for (const who of p.people || []) if (who) n.set(who, (n.get(who) || 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko")).map(([k]) => k);
  }
  function readSlideOpts(raw) {
    const o = raw && typeof raw === "object" ? raw : {};
    const range = SLIDE_RANGES.some((r) => r.v === o.range) ? o.range : "all";
    const kind = o.kind === "all" ? "all" : "photo";
    const people = Array.isArray(o.people) ? o.people.filter((x) => typeof x === "string" && !!x) : [];
    const ymd2 = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
    return { range, kind, people, from: ymd2(o.from), to: ymd2(o.to) };
  }
  const Slides = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    DEFAULT_SLIDE_OPTS,
    SLIDE_RANGES,
    filterSlides,
    isVideoItem,
    peopleIn,
    rangeBounds,
    readSlideOpts
  }, Symbol.toStringTag, { value: "Module" }));
  const THUMB_EST = 25 * 1024;
  const PREVIEW_EST = 200 * 1024;
  const ORIGINAL_EST = 3.2 * 1024 * 1024;
  const EGRESS_FREE = 5 * 1024 ** 3;
  function classifyStorageUrl(url) {
    let u;
    try {
      u = new URL(url);
    } catch {
      return null;
    }
    if (!/\.supabase\.(co|in)$/.test(u.hostname)) return null;
    const m = /^\/storage\/v1\/object\/(?:sign|public|authenticated)\/[^/]+\/(.+)$/.exec(u.pathname);
    if (!m) return null;
    let path = m[1];
    try {
      path = decodeURIComponent(path);
    } catch {
    }
    const kind = /_t\.jpg$/.test(path) ? "thumb" : /_p\.jpg$/.test(path) ? "preview" : "original";
    return { kind, path };
  }
  function estimateBytes(kind, known) {
    if (typeof known === "number" && Number.isFinite(known) && known > 0) return Math.round(known);
    return kind === "thumb" ? THUMB_EST : kind === "preview" ? PREVIEW_EST : ORIGINAL_EST;
  }
  const DAY = 864e5;
  const parse = (s) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || "");
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN;
  };
  function egressView(bytes, cycleStart, today, limit = EGRESS_FREE) {
    const s = parse(cycleStart), t = parse(today);
    if (!Number.isFinite(s) || !Number.isFinite(t)) return null;
    const sd = new Date(s);
    const next = Date.UTC(sd.getUTCFullYear(), sd.getUTCMonth() + 1, sd.getUTCDate());
    const days = Math.round((next - s) / DAY);
    const day = Math.min(days, Math.max(1, Math.round((t - s) / DAY) + 1));
    const b = Math.max(0, Number(bytes) || 0);
    const projected = Math.round(b / day * days);
    const pct = Math.round(b / limit * 1e3) / 10;
    const projectedPct = Math.round(projected / limit * 1e3) / 10;
    const level = pct >= 100 ? "over" : pct >= 80 ? "warn" : projectedPct >= 100 ? "watch" : "ok";
    return { bytes: b, limit, pct, day, days, projected, projectedPct, cycleEnd: new Date(next - DAY).toISOString().slice(0, 10), level };
  }
  const Egress = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    EGRESS_FREE,
    ORIGINAL_EST,
    PREVIEW_EST,
    THUMB_EST,
    classifyStorageUrl,
    egressView,
    estimateBytes
  }, Symbol.toStringTag, { value: "Module" }));
  const REPORT_TYPES = ["feeding", "pump", "sleep", "diaper", "solid", "growth"];
  const REPORT_COUNT = { day: 31, week: 12, month: 12 };
  const num$2 = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  function startOf(d, period) {
    const m = midnight(d);
    if (period === "day") return m;
    if (period === "month") return new Date(m.getFullYear(), m.getMonth(), 1);
    return new Date(m.getFullYear(), m.getMonth(), m.getDate() - (m.getDay() + 6) % 7);
  }
  function shift(start, period, by) {
    if (period === "month") return new Date(start.getFullYear(), start.getMonth() + by, 1);
    const step = period === "week" ? 7 : 1;
    return new Date(start.getFullYear(), start.getMonth(), start.getDate() + by * step);
  }
  function reportSince(period, now = /* @__PURE__ */ new Date()) {
    return shift(startOf(now, period), period, -(REPORT_COUNT[period] - 1));
  }
  function labelOf(from, period) {
    const md = (d) => `${d.getMonth() + 1}/${d.getDate()}`;
    if (period === "day") return `${md(from)} (${WEEKDAYS_KO[from.getDay()]})`;
    if (period === "month") return `${from.getFullYear()}년 ${from.getMonth() + 1}월`;
    return `${md(from)}~${md(new Date(from.getFullYear(), from.getMonth(), from.getDate() + 6))}`;
  }
  const emptyRow = (from, period) => ({
    label: labelOf(from, period),
    from,
    recordedDays: 0,
    breast: { n: 0, min: 0 },
    formula: { n: 0, ml: 0 },
    expressed: { n: 0, ml: 0 },
    otherFeed: { n: 0, ml: 0 },
    milkMl: 0,
    pump: { n: 0, ml: 0 },
    sleep: { n: 0, min: 0, nightMin: 0, napMin: 0, open: 0 },
    diaper: { pee: 0, poo: 0 },
    solid: 0
  });
  function buildReport(records2, period, now = /* @__PURE__ */ new Date()) {
    const since = reportSince(period, now).getTime();
    const live = records2.map((r) => ({ r, at: toDate$1(r.at) })).filter((x) => !!x.at && !x.r.deleted_at && x.at.getTime() >= since && x.at.getTime() <= now.getTime() + 6e4).sort((a, b) => a.at.getTime() - b.at.getTime());
    const rows = [];
    const growth = [];
    if (!live.length) return { period, rows, growth };
    const byKey = /* @__PURE__ */ new Map();
    const last = startOf(now, period).getTime();
    for (let s = startOf(live[0].at, period); s.getTime() <= last; s = shift(s, period, 1)) {
      const row = emptyRow(s, period);
      byKey.set(ymd(s), row);
      rows.unshift(row);
    }
    const days = /* @__PURE__ */ new Set();
    for (const { r, at } of live) {
      const row = byKey.get(ymd(startOf(at, period)));
      if (!row) continue;
      const amount = num$2(r.amount);
      const dur = clampMinutes(num$2(r.durationMin));
      switch (r.type) {
        case "feeding": {
          if (r.kind === "breast") {
            row.breast.n++;
            row.breast.min += dur;
          } else {
            const slot = r.kind === "formula" ? row.formula : r.kind === "expressed" ? row.expressed : row.otherFeed;
            slot.n++;
            slot.ml += amount;
          }
          row.milkMl += amount;
          break;
        }
        case "pump":
          row.pump.n++;
          row.pump.ml += amount;
          break;
        case "sleep": {
          if (!dur) {
            if (!r.end) row.sleep.open++;
            break;
          }
          row.sleep.n++;
          row.sleep.min += dur;
          if (r.naptype === "night") row.sleep.nightMin += dur;
          else row.sleep.napMin += dur;
          break;
        }
        case "diaper": {
          if (r.diaperType === "pee" || r.diaperType === "both") row.diaper.pee++;
          if (r.diaperType === "poo" || r.diaperType === "both") row.diaper.poo++;
          break;
        }
        case "solid":
          row.solid++;
          break;
        case "growth": {
          const g = { date: ymd(at), height: num$2(r.height) || null, weight: num$2(r.weight) || null, head: num$2(r.head) || null };
          if (g.height || g.weight || g.head) growth.push(g);
          continue;
        }
        default:
          continue;
      }
      const key = ymd(at);
      if (!days.has(key)) {
        days.add(key);
        row.recordedDays++;
      }
    }
    return { period, rows, growth };
  }
  const minutesText = (min) => {
    const m = Math.round(min);
    if (m < 60) return `${m}분`;
    return m % 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${Math.floor(m / 60)}시간`;
  };
  const perDay$1 = (total, row) => row.recordedDays ? Math.round(total / row.recordedDays * 10) / 10 : 0;
  const PERIOD_NAME = { day: "일별", week: "주별", month: "월별" };
  function reportToText(report, opts = {}) {
    var _a;
    const now = (_a = opts.now) != null ? _a : /* @__PURE__ */ new Date();
    const born = opts.birthDate ? toDate$1(`${opts.birthDate}T00:00:00`) : null;
    const age = born && daysBetween(born, now) >= 0 ? daysBetween(born, now) + 1 : null;
    const stamp = `${ymd(now)} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
    const lines = [
      `# 아기 육아기록 요약 (${PERIOD_NAME[report.period]})`,
      "",
      `- 만든 시각: ${stamp}`,
      ...age != null ? [`- 아기 나이: 생후 ${age}일`] : [],
      "- 직수는 젖을 직접 물려 먹인 것이라 횟수와 시간만 적었습니다. 모유는 짜 둔 것을 먹인 것입니다. '먹인 양'은 분유·모유·혼합의 합계(mL)입니다.",
      "- 유축은 짜 놓은 것이고 먹인 것이 아닙니다.",
      "- 기록한 것만 셉니다. 빠뜨린 기록이 있을 수 있고, 맨 위 칸은 아직 진행 중입니다.",
      ""
    ];
    if (!report.rows.length) lines.push("이 기간에는 기록이 없습니다.");
    else {
      lines.push(
        "| 기간 | 기록일 | 직수 | 분유 | 모유 | 혼합·기타 | 먹인 양 | 유축 | 잠 (밤잠/낮잠) | 소변 | 대변 | 이유식 |",
        "|---|---|---|---|---|---|---|---|---|---|---|---|",
        ...report.rows.map((r) => [
          "",
          r.label,
          `${r.recordedDays}일`,
          `${r.breast.n}회 ${r.breast.min}분`,
          `${r.formula.n}회 ${r.formula.ml}mL`,
          `${r.expressed.n}회 ${r.expressed.ml}mL`,
          `${r.otherFeed.n}회 ${r.otherFeed.ml}mL`,
          `${r.milkMl}mL`,
          `${r.pump.n}회 ${r.pump.ml}mL`,
          `${minutesText(r.sleep.min)} (${minutesText(r.sleep.nightMin)}/${minutesText(r.sleep.napMin)})`,
          `${r.diaper.pee}`,
          `${r.diaper.poo}`,
          `${r.solid}`,
          ""
        ].join(" | ").trim())
      );
    }
    if (report.growth.length) {
      lines.push(
        "",
        "## 성장",
        "",
        "| 날짜 | 키(cm) | 몸무게(kg) | 머리둘레(cm) |",
        "|---|---|---|---|",
        ...report.growth.map((g) => {
          var _a2, _b, _c;
          return `| ${g.date} | ${(_a2 = g.height) != null ? _a2 : "-"} | ${(_b = g.weight) != null ? _b : "-"} | ${(_c = g.head) != null ? _c : "-"} |`;
        })
      );
    }
    lines.push(
      "",
      "## 해석 요청",
      "",
      "위 기록에서 눈에 띄는 흐름과 변화를 쉬운 말로 정리해 주세요. 기록이 빠졌을 가능성도 함께 짚어 주고, 의학적 진단은 하지 말고 소아과에 물어볼 만한 점이 있으면 알려 주세요."
    );
    return lines.join("\n") + "\n";
  }
  const LOG_TYPES = [...REPORT_TYPES, "health"];
  const SIDE = { left: "왼쪽", right: "오른쪽", both: "양쪽" };
  const FEED$1 = { breast: "직수", formula: "분유", expressed: "모유", mixed: "혼합" };
  function lineOf(r) {
    var _a, _b;
    const amount = num$2(r.amount);
    const dur = clampMinutes(num$2(r.durationMin));
    const side = SIDE[String(r.side)] ? ` (${SIDE[String(r.side)]})` : "";
    switch (r.type) {
      case "feeding":
        return `${(_a = FEED$1[String(r.kind)]) != null ? _a : "수유"}${amount ? ` ${amount}mL` : ""}${dur ? ` ${dur}분` : ""}${side}`;
      case "pump":
        return `유축${amount ? ` ${amount}mL` : ""}${dur ? ` ${dur}분` : ""}${side}`;
      case "sleep": {
        const name = r.naptype === "night" ? "밤잠" : "낮잠";
        return dur ? `${name} ${minutesText(dur)}` : r.end ? "" : `${name} 시작 (끝 기록 없음)`;
      }
      case "diaper":
        return r.diaperType === "pee" ? "소변" : r.diaperType === "poo" ? "대변" : r.diaperType === "both" ? "소변+대변" : "";
      case "solid": {
        const food = String((_b = r.food) != null ? _b : "").replace(/[\r\n|]+/g, " ").trim();
        const react = r.reaction === "bad" ? " (알레르기 반응)" : r.reaction && r.reaction !== "none" && r.reaction !== "good" ? " (반응 있음)" : "";
        return `이유식${food ? ` ${food}` : ""}${react}`;
      }
      case "growth": {
        const parts = [num$2(r.height) && `키 ${num$2(r.height)}cm`, num$2(r.weight) && `몸무게 ${num$2(r.weight)}kg`, num$2(r.head) && `머리둘레 ${num$2(r.head)}cm`];
        return parts.filter(Boolean).join(" ");
      }
      case "health":
        return num$2(r.temp) ? `체온 ${num$2(r.temp)}℃` : "";
      default:
        return "";
    }
  }
  function dailyLog(records2, opts = {}) {
    var _a, _b;
    const now = (_a = opts.now) != null ? _a : /* @__PURE__ */ new Date();
    const born = opts.birthDate ? toDate$1(`${opts.birthDate}T00:00:00`) : null;
    const byDay = /* @__PURE__ */ new Map();
    for (const r of records2) {
      const at = toDate$1(r.at);
      if (!at || r.deleted_at) continue;
      const key = ymd(at);
      if (opts.from && key < opts.from || opts.to && key > opts.to) continue;
      const line = lineOf(r);
      if (!line) continue;
      const list = (_b = byDay.get(key)) != null ? _b : [];
      list.push({ r, at, line });
      byDay.set(key, list);
    }
    const keys = [...byDay.keys()].sort();
    const count = keys.reduce((s, k) => s + byDay.get(k).length, 0);
    const lines = [
      "# 아기 육아기록 (날짜별 전체)",
      "",
      `- 만든 날: ${ymd(now)}`,
      `- 기간: ${keys.length ? `${keys[0]} ~ ${keys[keys.length - 1]}` : "기록 없음"} · ${keys.length}일 · ${count}건`,
      "- 직수는 젖을 직접 물려 먹인 것(시간만 있음), 모유는 짜 둔 것을 먹인 것, 유축은 짜 놓은 것(먹이지 않음)입니다.",
      "- 기록한 것만 있습니다. 빠뜨린 기록이 있을 수 있습니다."
    ];
    for (const key of keys) {
      const list = byDay.get(key).sort((a, b) => a.at.getTime() - b.at.getTime());
      const d = list[0].at;
      const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);
      const sum = buildReport(list.map((x) => x.r), "day", end).rows[0];
      const age = born && daysBetween(born, d) >= 0 ? ` · 생후 ${daysBetween(born, d) + 1}일` : "";
      lines.push("", `## ${key} (${WEEKDAYS_KO[d.getDay()]})${age}`);
      if (sum) {
        lines.push(`합계: 먹인 양 ${sum.milkMl}mL · 직수 ${sum.breast.n}회 ${sum.breast.min}분 · 유축 ${sum.pump.n}회 ${sum.pump.ml}mL · 잠 ${minutesText(sum.sleep.min)} · 소변 ${sum.diaper.pee} · 대변 ${sum.diaper.poo}`);
      }
      for (const x of list) lines.push(`- ${pad2(x.at.getHours())}:${pad2(x.at.getMinutes())} ${x.line}`);
    }
    return { text: lines.join("\n") + "\n", days: keys.length, count };
  }
  const Report = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    LOG_TYPES,
    REPORT_COUNT,
    REPORT_TYPES,
    buildReport,
    dailyLog,
    minutesText,
    perDay: perDay$1,
    reportSince,
    reportToText
  }, Symbol.toStringTag, { value: "Module" }));
  const LANES = ["feeding", "sleep", "diaper", "pump"];
  const DAY_MIN = 1440;
  const MIN_MS$1 = 6e4;
  const DAY_MS = DAY_MIN * MIN_MS$1;
  const angleOfMinute = (minute) => 2 * Math.PI * minute / DAY_MIN;
  function clockPoint(cx, cy, radius, minute) {
    const a = angleOfMinute(minute);
    return { x: cx + radius * Math.sin(a), y: cy - radius * Math.cos(a) };
  }
  const f2 = (n) => (Math.round(n * 100) / 100).toString();
  function arcPath(cx, cy, radius, startMinute, endMinute) {
    const s = Math.max(0, Math.min(DAY_MIN, startMinute));
    const e = Math.max(0, Math.min(DAY_MIN, endMinute));
    if (!(e > s)) return "";
    if (e - s >= DAY_MIN) {
      const top = clockPoint(cx, cy, radius, 0), bottom = clockPoint(cx, cy, radius, DAY_MIN / 2);
      return `M ${f2(top.x)} ${f2(top.y)} A ${f2(radius)} ${f2(radius)} 0 1 1 ${f2(bottom.x)} ${f2(bottom.y)} A ${f2(radius)} ${f2(radius)} 0 1 1 ${f2(top.x)} ${f2(top.y)}`;
    }
    const p0 = clockPoint(cx, cy, radius, s), p1 = clockPoint(cx, cy, radius, e);
    const large = e - s > DAY_MIN / 2 ? 1 : 0;
    return `M ${f2(p0.x)} ${f2(p0.y)} A ${f2(radius)} ${f2(radius)} 0 ${large} 1 ${f2(p1.x)} ${f2(p1.y)}`;
  }
  function sectorPath(cx, cy, radius, startMinute, endMinute) {
    const arc = arcPath(cx, cy, radius, startMinute, endMinute);
    if (!arc) return "";
    if (endMinute - startMinute >= DAY_MIN) return arc + " Z";
    return `M ${f2(cx)} ${f2(cy)} L ${arc.slice(2)} Z`;
  }
  function minuteAt(cx, cy, x, y) {
    const dx = x - cx, dy = y - cy;
    let a = Math.atan2(dx, -dy);
    if (a < 0) a += 2 * Math.PI;
    return { minute: a / (2 * Math.PI) * DAY_MIN, radius: Math.hypot(dx, dy) };
  }
  const circularGap = (a, b) => {
    const d = Math.abs(a - b) % DAY_MIN;
    return Math.min(d, DAY_MIN - d);
  };
  function nearestItem(items, lane, minute, tolerance = 30) {
    let best = null, bestGap = Infinity;
    for (const it of items) {
      if (it.lane !== lane) continue;
      const gap = it.point || it.endMinute == null ? circularGap(it.startMinute, minute) : minute >= it.startMinute && minute <= it.endMinute ? 0 : Math.min(circularGap(it.startMinute, minute), circularGap(it.endMinute, minute));
      if (gap < bestGap) {
        best = it;
        bestGap = gap;
      }
    }
    return bestGap <= tolerance ? best : null;
  }
  function dayRange(day) {
    if (!isValidYmd(day)) return null;
    const start = /* @__PURE__ */ new Date(`${day}T00:00:00`);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
    return { start, end };
  }
  function shiftDay(day, n) {
    const r = dayRange(day);
    if (!r) return day;
    return ymd(new Date(r.start.getFullYear(), r.start.getMonth(), r.start.getDate() + n));
  }
  const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
  function dayLabel(day) {
    const r = dayRange(day);
    return r ? `${r.start.getMonth() + 1}월 ${r.start.getDate()}일 (${WEEK[r.start.getDay()]})` : "";
  }
  function clockHm(minute) {
    const m = Math.max(0, Math.min(DAY_MIN, Math.round(minute)));
    return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
  }
  const num$1 = (v) => {
    const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
    return Number.isFinite(n) ? n : null;
  };
  const keyOf = (r, i) => {
    var _a;
    return `${String((_a = r.type) != null ? _a : "")}_${r.id == null ? "i" + i : String(r.id)}`;
  };
  function unionMs(spans) {
    const s = spans.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
    let total = 0, curA = NaN, curB = NaN;
    for (const [a, b] of s) {
      if (Number.isNaN(curA)) {
        curA = a;
        curB = b;
      } else if (a <= curB) curB = Math.max(curB, b);
      else {
        total += curB - curA;
        curA = a;
        curB = b;
      }
    }
    return Number.isNaN(curA) ? total : total + (curB - curA);
  }
  const median = (xs) => {
    var _a, _b;
    if (!xs.length) return null;
    const s = [...xs].sort((a, b) => a - b), h = Math.floor(s.length / 2);
    const hi = (_a = s[h]) != null ? _a : 0, lo = (_b = s[h - 1]) != null ? _b : hi;
    return s.length % 2 ? hi : Math.round((lo + hi) / 2);
  };
  function buildDay(records2, day, now = /* @__PURE__ */ new Date()) {
    const empty = {
      fedMl: 0,
      bottleCount: 0,
      unmeasured: 0,
      breastCount: 0,
      breastMin: 0,
      gapMedianMin: null,
      gapCount: 0,
      sleepMin: 0,
      sleepCount: 0,
      sleepOverlap: false,
      sleepOngoing: false,
      pee: 0,
      poo: 0,
      diaperChanges: 0,
      pumpCount: 0,
      pumpMl: 0
    };
    const range = dayRange(day);
    const today = ymd(now);
    const status = day === today ? "today" : day > today ? "future" : "past";
    const out = { day, status, nowMinute: null, items: [], summary: empty, untimed: 0, openEnded: 0 };
    if (!range) return out;
    const t0 = range.start.getTime(), t1 = range.end.getTime(), nowMs = now.getTime();
    if (status === "today") out.nowMinute = now.getHours() * 60 + now.getMinutes();
    const minuteIn = (d) => {
      const t = d.getTime();
      if (t <= t0) return 0;
      if (t >= t1) return DAY_MIN;
      return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
    };
    const live = records2.filter((r) => !r.deleted_at);
    const s = out.summary;
    const sleepSpans = [];
    let sleepSum = 0;
    const feedTimes = live.filter((r) => r.type === "feeding").map((r) => {
      var _a, _b;
      return (_b = (_a = toDate$1(r.at)) == null ? void 0 : _a.getTime()) != null ? _b : NaN;
    }).filter((t) => !Number.isNaN(t)).sort((a, b) => a - b);
    const gaps = [];
    live.forEach((r, i) => {
      var _a, _b, _c, _d, _e;
      const type = String((_a = r.type) != null ? _a : "");
      if (type === "sleep") {
        const st = (_b = toDate$1(r.start)) != null ? _b : toDate$1(r.at);
        if (!st) {
          out.untimed++;
          return;
        }
        let en = toDate$1(r.end);
        let ongoing = false;
        if (!en) {
          const dur = num$1(r.durationMin);
          if (dur != null && dur > 0) en = new Date(st.getTime() + Math.min(DAY_MIN, dur) * MIN_MS$1);
          else if (nowMs >= st.getTime() && nowMs - st.getTime() <= DAY_MS) {
            en = now;
            ongoing = true;
          } else {
            if (st.getTime() < t1 && st.getTime() >= t0 - DAY_MS) out.openEnded++;
            return;
          }
        }
        if (!(en.getTime() > st.getTime())) return;
        const a = Math.max(st.getTime(), t0), b = Math.min(en.getTime(), t1);
        if (!(b > a)) return;
        sleepSpans.push([a, b]);
        sleepSum += b - a;
        s.sleepCount++;
        if (ongoing) s.sleepOngoing = true;
        out.items.push({
          key: keyOf(r, i),
          lane: "sleep",
          point: false,
          ongoing,
          startMinute: minuteIn(new Date(a)),
          endMinute: minuteIn(new Date(b)),
          fromPrevDay: st.getTime() < t0,
          toNextDay: en.getTime() > t1,
          startAt: st,
          endAt: ongoing ? null : en,
          totalMin: Math.round((en.getTime() - st.getTime()) / MIN_MS$1),
          inDayMin: Math.round((b - a) / MIN_MS$1),
          gapMin: null,
          record: r
        });
        return;
      }
      if (type !== "feeding" && type !== "diaper" && type !== "pump") return;
      const at = toDate$1(r.at);
      if (!at) {
        out.untimed++;
        return;
      }
      const t = at.getTime();
      if (t < t0 || t >= t1) return;
      let gapMin = null;
      if (type === "feeding") {
        const kind = String((_c = r.kind) != null ? _c : "");
        const amount = num$1(r.amount);
        if (kind === "breast") {
          s.breastCount++;
          s.breastMin += Math.max(0, (_d = num$1(r.durationMin)) != null ? _d : 0);
        } else {
          s.bottleCount++;
          if (amount != null && amount > 0) s.fedMl += amount;
          else s.unmeasured++;
        }
        let prev = NaN;
        for (const ft of feedTimes) {
          if (ft < t) prev = ft;
          else break;
        }
        if (!Number.isNaN(prev)) {
          gapMin = Math.round((t - prev) / MIN_MS$1);
          gaps.push(gapMin);
        }
      } else if (type === "diaper") {
        const k = String((_e = r.diaperType) != null ? _e : "");
        s.diaperChanges++;
        if (k === "pee" || k === "both") s.pee++;
        if (k === "poo" || k === "both") s.poo++;
      } else {
        s.pumpCount++;
        const amount = num$1(r.amount);
        if (amount != null && amount > 0) s.pumpMl += amount;
      }
      out.items.push({
        key: keyOf(r, i),
        lane: type,
        point: true,
        ongoing: false,
        startMinute: minuteIn(at),
        endMinute: null,
        fromPrevDay: false,
        toNextDay: false,
        startAt: at,
        endAt: null,
        totalMin: null,
        inDayMin: null,
        gapMin,
        record: r
      });
    });
    const union = unionMs(sleepSpans);
    s.sleepMin = Math.round(union / MIN_MS$1);
    s.sleepOverlap = sleepSum - union >= MIN_MS$1;
    s.gapMedianMin = median(gaps);
    s.gapCount = gaps.length;
    out.items.sort((x, y) => x.startMinute - y.startMinute || (x.key < y.key ? -1 : x.key > y.key ? 1 : 0));
    return out;
  }
  const DayClock = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    DAY_MIN,
    LANES,
    angleOfMinute,
    arcPath,
    buildDay,
    circularGap,
    clockHm,
    clockPoint,
    dayLabel,
    dayRange,
    minuteAt,
    nearestItem,
    sectorPath,
    shiftDay
  }, Symbol.toStringTag, { value: "Module" }));
  const MIN_DAYS = 3;
  const MIN_PAIRS = 5;
  const LINK_MAX_MIN = 240;
  const MIN_MS = 6e4;
  function buildRange(records2, endDay, days, now = /* @__PURE__ */ new Date(), minDay = "") {
    const out = [];
    for (let i = days - 1; i >= 0; i--) {
      const day = shiftDay(endDay, -i);
      if (minDay && day < minDay) continue;
      const clock = buildDay(records2, day, now);
      out.push({ day, clock, state: clock.status === "today" ? "today" : clock.items.length ? "recorded" : "empty" });
    }
    return out;
  }
  function mergeSpans(spans) {
    const s = spans.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
    const out = [];
    for (const [a, b] of s) {
      const last = out[out.length - 1];
      if (last && a <= last[1]) last[1] = Math.max(last[1], b);
      else out.push([a, b]);
    }
    return out;
  }
  function dayBins(clock, binMin = 60) {
    const n = Math.ceil(DAY_MIN / binMin);
    const z = () => Array.from({ length: n }, () => 0);
    const out = { feed: z(), diaper: z(), sleep: z() };
    const at = (m) => Math.min(n - 1, Math.max(0, Math.floor(m / binMin)));
    const add = (arr, i, v) => {
      var _a;
      arr[i] = ((_a = arr[i]) != null ? _a : 0) + v;
    };
    const spans = [];
    for (const it of clock.items) {
      if (it.lane === "feeding") add(out.feed, at(it.startMinute), 1);
      else if (it.lane === "diaper") add(out.diaper, at(it.startMinute), 1);
      else if (it.lane === "sleep" && it.endMinute != null) spans.push([it.startMinute, it.endMinute]);
    }
    for (const [a, b] of mergeSpans(spans)) {
      for (let i = at(a); i <= at(Math.max(a, b - 1e-9)); i++) {
        const lo = Math.max(a, i * binMin), hi = Math.min(b, (i + 1) * binMin);
        if (hi > lo) add(out.sleep, i, hi - lo);
      }
    }
    return out;
  }
  function hourBins(days, binMin = 60) {
    const n = Math.ceil(DAY_MIN / binMin);
    return Array.from({ length: n }, (_, i) => {
      var _a, _b, _c;
      const b = { start: i * binMin, feedCount: 0, feedDays: 0, sleepMin: 0, sleepDays: 0, diaperCount: 0, diaperDays: 0 };
      for (const d of days) {
        const f = (_a = d.feed[i]) != null ? _a : 0, s = (_b = d.sleep[i]) != null ? _b : 0, p = (_c = d.diaper[i]) != null ? _c : 0;
        b.feedCount += f;
        if (f > 0) b.feedDays++;
        b.sleepMin += s;
        if (s >= binMin / 2) b.sleepDays++;
        b.diaperCount += p;
        if (p > 0) b.diaperDays++;
      }
      b.sleepMin = Math.round(b.sleepMin);
      return b;
    });
  }
  const medianOf = (xs) => {
    var _a, _b;
    if (!xs.length) return null;
    const s = [...xs].sort((a, b) => a - b), h = Math.floor(s.length / 2);
    const hi = (_a = s[h]) != null ? _a : 0, lo = (_b = s[h - 1]) != null ? _b : hi;
    return s.length % 2 ? hi : (lo + hi) / 2;
  };
  const laneDay = (c, lane) => lane === "feeding" ? c.summary.bottleCount + c.summary.breastCount > 0 : c.summary.sleepCount > 0;
  function repeatSlots(all, lane, binMin = 60) {
    const clocks = all.filter((c) => laneDay(c, lane));
    const of = clocks.length;
    if (all.length < MIN_DAYS || of < MIN_DAYS) return [];
    const per = clocks.map((c) => dayBins(c, binMin));
    const bins = hourBins(per, binMin);
    const need = Math.max(MIN_DAYS, Math.ceil(of / 2));
    const ok = bins.map((b) => (lane === "feeding" ? b.feedDays : b.sleepDays) >= need);
    const n = bins.length;
    if (!ok.some(Boolean)) return [];
    const groups = [];
    if (ok.every(Boolean)) groups.push([0, n]);
    else {
      for (let i = 0; i < n; i++) {
        if (!ok[i] || ok[(i + n - 1) % n]) continue;
        let len = 1;
        while (ok[(i + len) % n]) len++;
        groups.push([i, len]);
      }
    }
    return groups.map(([i, len]) => {
      const start = i * binMin, spanMin = Math.min(DAY_MIN, len * binMin);
      const end = spanMin >= DAY_MIN ? DAY_MIN : (start + spanMin - 1) % DAY_MIN + 1;
      const inside = (m) => {
        const off = ((m - start) % DAY_MIN + DAY_MIN) % DAY_MIN;
        return off < spanMin ? off : null;
      };
      let days = 0, count = 0, sleepSum = 0;
      const offs = [];
      clocks.forEach((c, d) => {
        var _a, _b;
        if (lane === "feeding") {
          let seen = false;
          for (const it of c.items) {
            if (it.lane !== "feeding") continue;
            const off = inside(Math.min(it.startMinute, DAY_MIN - 1e-9));
            if (off == null) continue;
            seen = true;
            count++;
            offs.push(off);
          }
          if (seen) days++;
        } else {
          let m = 0;
          for (let k = 0; k < len; k++) m += (_b = (_a = per[d]) == null ? void 0 : _a.sleep[(i + k) % n]) != null ? _b : 0;
          sleepSum += m;
          if (m >= binMin / 2) days++;
        }
      });
      const med = medianOf(offs);
      return {
        lane,
        start,
        end,
        spanMin,
        days,
        of,
        count,
        centerMinute: med == null ? null : Math.round(start + med) % DAY_MIN,
        avgMin: lane === "sleep" ? Math.round(sleepSum / of) : null
      };
    });
  }
  function dist(xs, minN = MIN_PAIRS) {
    var _a, _b;
    const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
    const n = s.length;
    if (n < minN || n === 0) return { n, enough: false, median: null, q1: null, q3: null, min: null, max: null };
    const q = (p) => {
      var _a2, _b2;
      const pos = (n - 1) * p, lo = Math.floor(pos), hi = Math.ceil(pos);
      const a = (_a2 = s[lo]) != null ? _a2 : 0, b = (_b2 = s[hi]) != null ? _b2 : a;
      return Math.round(a + (b - a) * (pos - lo));
    };
    return { n, enough: true, median: q(0.5), q1: q(0.25), q3: q(0.75), min: (_a = s[0]) != null ? _a : null, max: (_b = s[n - 1]) != null ? _b : null };
  }
  const timeOf = (v) => {
    var _a, _b;
    return (_b = (_a = toDate$1(v)) == null ? void 0 : _a.getTime()) != null ? _b : NaN;
  };
  const liveTimes = (records2, type, pick = (r) => r.at) => records2.filter((r) => r.type === type && !r.deleted_at).map((r) => timeOf(pick(r))).filter((t) => !Number.isNaN(t)).sort((a, b) => a - b);
  function feedGaps(records2, from, to) {
    var _a, _b;
    const t = liveTimes(records2, "feeding");
    const out = [];
    for (let i = 1; i < t.length; i++) {
      const cur = (_a = t[i]) != null ? _a : 0, prev = (_b = t[i - 1]) != null ? _b : 0;
      if (cur >= from.getTime() && cur < to.getTime() && cur > prev) out.push(Math.round((cur - prev) / MIN_MS));
    }
    return out;
  }
  function feedLinks(records2, from, to, now = /* @__PURE__ */ new Date()) {
    const feeds = [...new Set(liveTimes(records2, "feeding"))];
    const diapers = liveTimes(records2, "diaper");
    const sleeps = liveTimes(records2, "sleep", (r) => {
      var _a;
      return (_a = r.start) != null ? _a : r.at;
    });
    const first = (xs, a, b) => {
      for (const x of xs) {
        if (x >= b) return null;
        if (x >= a) return x;
      }
      return null;
    };
    const out = { diaper: [], sleep: [] };
    feeds.forEach((f, i) => {
      var _a;
      if (f < from.getTime() || f >= to.getTime()) return;
      const next = Math.min((_a = feeds[i + 1]) != null ? _a : now.getTime(), f + LINK_MAX_MIN * MIN_MS);
      const d = first(diapers, f, next), s = first(sleeps, f, next);
      if (d != null) out.diaper.push(Math.round((d - f) / MIN_MS));
      if (s != null) out.sleep.push(Math.round((s - f) / MIN_MS));
    });
    return out;
  }
  function periodSum(range) {
    const p = {
      days: 0,
      recorded: 0,
      feedDays: 0,
      fedMl: 0,
      bottleCount: 0,
      breastCount: 0,
      breastMin: 0,
      bottleDays: 0,
      breastDays: 0,
      sleepDays: 0,
      sleepMin: 0,
      diaperDays: 0,
      pee: 0,
      poo: 0,
      pumpDays: 0,
      pumpMl: 0,
      pumpCount: 0
    };
    for (const d of range) {
      if (d.state === "today") continue;
      p.days++;
      if (d.state !== "recorded") continue;
      p.recorded++;
      const s = d.clock.summary;
      if (s.bottleCount + s.breastCount > 0) {
        p.feedDays++;
        p.fedMl += s.fedMl;
        p.bottleCount += s.bottleCount;
        p.breastCount += s.breastCount;
        p.breastMin += s.breastMin;
      }
      if (s.bottleCount - s.unmeasured > 0) p.bottleDays++;
      if (s.breastCount > 0) p.breastDays++;
      if (s.sleepCount > 0) {
        p.sleepDays++;
        p.sleepMin += s.sleepMin;
      }
      if (s.diaperChanges > 0) {
        p.diaperDays++;
        p.pee += s.pee;
        p.poo += s.poo;
      }
      if (s.pumpCount > 0) {
        p.pumpDays++;
        p.pumpMl += s.pumpMl;
        p.pumpCount += s.pumpCount;
      }
    }
    return p;
  }
  const perDay = (total, days, digits = 0) => {
    if (!(days > 0)) return null;
    const k = 10 ** digits;
    return Math.round(total / days * k) / k;
  };
  function analyze(records2, today, days, now = /* @__PURE__ */ new Date(), binMin = 60, minDay = "") {
    var _a, _b, _c, _d, _e, _f;
    const range = buildRange(records2, today, days + 1, now, minDay);
    const past = range.filter((d) => d.state !== "today");
    const used = past.filter((d) => d.state === "recorded").map((d) => d.clock);
    const analyzable = used.length;
    const enough = analyzable >= MIN_DAYS;
    const from = (_d = (_c = dayRange((_b = (_a = past[0]) == null ? void 0 : _a.day) != null ? _b : today)) == null ? void 0 : _c.start) != null ? _d : now;
    const to = (_f = (_e = dayRange(today)) == null ? void 0 : _e.start) != null ? _f : now;
    const links = feedLinks(records2, from, to, now);
    const cur = periodSum(past);
    const prev = periodSum(buildRange(records2, shiftDay(today, -days - 1), days, now, minDay));
    return {
      days,
      today,
      binMin,
      range,
      spanDays: past.length,
      analyzable,
      enough,
      feedDaysN: used.filter((c) => laneDay(c, "feeding")).length,
      sleepDaysN: used.filter((c) => laneDay(c, "sleep")).length,
      bins: hourBins(used.map((c) => dayBins(c, binMin)), binMin),
      feedSlots: repeatSlots(used, "feeding", binMin),
      sleepSlots: repeatSlots(used, "sleep", binMin),
      gap: dist(feedGaps(records2, from, to)),
      toDiaper: dist(links.diaper),
      toSleep: dist(links.sleep),
      cur,
      prev,
      comparable: cur.recorded >= MIN_DAYS && prev.recorded >= MIN_DAYS
    };
  }
  const minText = (min) => {
    const m = Math.max(0, Math.round(min));
    return m < 60 ? `${m}분` : m % 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${Math.floor(m / 60)}시간`;
  };
  const slotLabel = (s) => s.spanMin >= DAY_MIN ? "하루 내내" : `${clockHm(s.start)}~${clockHm(s.end)}`;
  const FEED = { breast: "직수", formula: "분유", expressed: "모유", mixed: "혼합" };
  const DIAPER = { pee: "소변", poo: "대변", both: "소변+대변" };
  const numOf = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const hmOf = (d) => clockHm(d.getHours() * 60 + d.getMinutes());
  const RULES = [
    "- 직수는 젖을 직접 물려 먹인 것(시간만 있음), 모유는 짜 둔 것을 먹인 것, 유축은 짜 놓은 것(먹이지 않음)입니다.",
    "- 적힌 기록만 있습니다. 빈 시간은 '기록 없음' 이지 깨어 있었다는 뜻이 아닙니다. 빠뜨린 기록이 있을 수 있습니다."
  ];
  function dayText(clock, opts = {}) {
    var _a, _b, _c, _d, _e;
    const s = clock.summary;
    const lines = [
      "# 아기 하루 일과 (시간별)",
      "",
      `- 날짜: ${clock.day} ${dayLabel(clock.day).replace(/^.*\(/, "(")}${opts.ageLabel ? ` · ${opts.ageLabel}` : ""}`,
      clock.status === "today" ? `- 오늘은 진행 중입니다 (${clockHm((_a = clock.nowMinute) != null ? _a : 0)} 현재). 끝난 날과 바로 비교하지 마세요.` : "- 끝난 날짜입니다.",
      ...RULES,
      "",
      "## 합계",
      feedLine(s),
      s.sleepCount ? `- 기록된 수면 ${minText(s.sleepMin)} (${s.sleepCount}번${s.sleepOngoing ? ", 지금 자는 중" : ""})` : "- 수면: 기록 없음",
      s.diaperChanges ? `- 기저귀 소변 ${s.pee} · 대변 ${s.poo}` : "- 기저귀: 기록 없음",
      s.pumpCount ? `- 유축 ${s.pumpCount}회 ${s.pumpMl}mL (먹인 양과 별개)` : "- 유축: 기록 없음",
      s.gapCount >= 2 ? `- 수유 기록 간격 가운데값 ${minText((_b = s.gapMedianMin) != null ? _b : 0)} (${s.gapCount}쌍)` : "",
      "",
      "## 시간순"
    ].filter((x, i, a) => !(x === "" && a[i - 1] === ""));
    if (!clock.items.length) lines.push("- 기록 없음");
    for (const it of clock.items) {
      const r = it.record;
      if (it.lane === "sleep") {
        const from = `${it.fromPrevDay ? "전날 " : ""}${hmOf(it.startAt)}`;
        const to = it.ongoing ? "자는 중" : `${it.toNextDay ? "다음 날 " : ""}${it.endAt ? hmOf(it.endAt) : ""}`;
        lines.push(`- ${from}~${to} ${r.naptype === "night" ? "밤잠" : "낮잠"} ${minText((_c = it.totalMin) != null ? _c : 0)}`);
      } else if (it.lane === "feeding") {
        const a = numOf(r.amount), d = numOf(r.durationMin);
        lines.push(`- ${hmOf(it.startAt)} ${(_d = FEED[String(r.kind)]) != null ? _d : "수유"}${a ? ` ${a}mL` : ""}${d ? ` ${d}분` : ""}`);
      } else if (it.lane === "diaper") {
        lines.push(`- ${hmOf(it.startAt)} ${(_e = DIAPER[String(r.diaperType)]) != null ? _e : "기저귀"}`);
      } else {
        const a = numOf(r.amount), d = numOf(r.durationMin);
        lines.push(`- ${hmOf(it.startAt)} 유축${a ? ` ${a}mL` : ""}${d ? ` ${d}분` : ""}`);
      }
    }
    if (clock.untimed) lines.push("", `(시각이 없는 기록 ${clock.untimed}건은 뺐습니다)`);
    return lines.join("\n") + "\n";
  }
  function feedLine(s) {
    const parts = [];
    if (s.bottleCount) parts.push(`먹인 양 ${s.fedMl}mL (젖병 ${s.bottleCount}회${s.unmeasured ? `, 그중 양 안 적음 ${s.unmeasured}건` : ""})`);
    if (s.breastCount) parts.push(`직수 ${s.breastCount}회 ${s.breastMin}분`);
    return parts.length ? `- ${parts.join(" · ")}` : "- 수유: 기록 없음";
  }
  const distLine = (name, d) => {
    var _a, _b, _c;
    return d.enough ? `- ${name}: 가운데값 ${minText((_a = d.median) != null ? _a : 0)} (가운데 절반 ${minText((_b = d.q1) != null ? _b : 0)}~${minText((_c = d.q3) != null ? _c : 0)}, ${d.n}쌍)` : `- ${name}: 표본 부족 (${d.n}쌍, ${MIN_PAIRS}쌍부터 요약)`;
  };
  const avgLine = (label, total, days, unit, fmt2 = (n) => `${n}${unit}`) => {
    const v = perDay(total, days);
    return v == null ? `${label} 기록 없음` : `${label} 하루 평균 ${fmt2(v)} (${days}일 기준)`;
  };
  const sumLines = (p) => [
    `  - ${avgLine("먹인 양", p.fedMl, p.bottleDays, "mL")}${p.breastDays ? ` · 직수 기록 ${p.breastDays}일 (양 없음)` : ""}`,
    `  - ${avgLine("기록된 수면", p.sleepMin, p.sleepDays, "", minText)}`,
    `  - ${avgLine("소변", p.pee, p.diaperDays, "회")} · ${avgLine("대변", p.poo, p.diaperDays, "회")}`,
    `  - ${avgLine("유축", p.pumpMl, p.pumpDays, "mL")}`
  ];
  function routineText(a, opts = {}) {
    var _a, _b, _c, _d;
    const now = (_a = opts.now) != null ? _a : /* @__PURE__ */ new Date();
    const first = (_c = (_b = a.range[0]) == null ? void 0 : _b.day) != null ? _c : a.today;
    const lines = [
      "# 아기 생활 패턴 (기록에서 관찰된 것)",
      "",
      `- 만든 날: ${ymd(now)}`,
      `- 기간: ${first} ~ ${shiftDay(a.today, -1)} (${a.spanDays}일, 오늘 제외) · 기록 있는 날 ${a.analyzable}일`,
      "- 기록이 있는 날도 다 적었는지는 확인되지 않았습니다. 아래 숫자는 '관찰 빈도' 입니다.",
      ...RULES,
      "- 추천 시간표가 아닙니다. 진단·수유량이나 수면 일정 처방·정상/위험 판정은 하지 말아 주세요.",
      "",
      "## 날짜별"
    ];
    for (const d of a.range) {
      const s = d.clock.summary;
      const tag = d.state === "today" ? " (오늘 · 진행 중)" : d.state === "empty" ? " — 기록 없음" : "";
      lines.push(d.state === "empty" ? `- ${d.day}${tag}` : `- ${d.day}${tag}: 먹인 양 ${s.bottleCount ? `${s.fedMl}mL` : "기록 없음"}${s.breastCount ? ` · 직수 ${s.breastCount}회` : ""} · 수면 ${s.sleepCount ? minText(s.sleepMin) : "기록 없음"} · 기저귀 ${s.diaperChanges ? `소변 ${s.pee} 대변 ${s.poo}` : "기록 없음"} · 유축 ${s.pumpCount ? `${s.pumpMl}mL` : "기록 없음"}`);
    }
    lines.push("", "## 자주 기록된 시간대");
    if (!a.enough) lines.push(`- 기록 있는 날이 ${a.analyzable}일뿐이라 반복되는 시간대를 말하기 어렵습니다 (${MIN_DAYS}일부터).`);
    else {
      if (!a.feedSlots.length) lines.push("- 수유: 절반 이상의 날에 겹치는 시간대가 없습니다.");
      for (const s of a.feedSlots) lines.push(`- 수유 ${slotLabel(s)}: 수유 기록 ${s.of}일 중 ${s.days}일, ${s.count}건${s.centerMinute != null && s.spanMin < DAY_MIN ? `, 가운데 ${clockHm(s.centerMinute)}` : ""}`);
      if (!a.sleepSlots.length) lines.push("- 수면: 절반 이상의 날에 겹치는 시간대가 없습니다.");
      for (const s of a.sleepSlots) lines.push(`- 수면 ${slotLabel(s)}: 수면 기록 ${s.of}일 중 ${s.days}일, 그 ${s.of}일 평균 ${minText((_d = s.avgMin) != null ? _d : 0)} 기록`);
    }
    lines.push("", `## 시간대별 (기록 있는 ${a.analyzable}일을 합친 값)`);
    for (const b of a.bins) {
      if (!b.feedCount && !b.sleepMin && !b.diaperCount) continue;
      const parts = [
        b.feedCount ? `수유 ${b.feedCount}건 (${b.feedDays}일)` : "",
        b.sleepMin ? `수면 합계 ${minText(b.sleepMin)} (수면 기록 ${a.sleepDaysN}일)` : "",
        b.diaperCount ? `기저귀 ${b.diaperCount}건` : ""
      ].filter(Boolean);
      lines.push(`- ${clockHm(b.start)}~${clockHm(b.start + a.binMin)}: ${parts.join(" · ")}`);
    }
    lines.push("", "## 간격과 순서", distLine("수유 기록 간격", a.gap) + " — 실제 간격이 아니라 기록 사이의 간격입니다", distLine(`수유 → 다음 기저귀 (${LINK_MAX_MIN / 60}시간 안)`, a.toDiaper), distLine(`수유 → 다음 잠 시작 (${LINK_MAX_MIN / 60}시간 안)`, a.toSleep));
    lines.push("", `## 지난 ${a.days}일과 그 앞 ${a.days}일`, `- 지난 ${a.spanDays}일 (기록 있는 날 ${a.cur.recorded}일)`, ...sumLines(a.cur), `- 그 앞 ${a.days}일 (기록 있는 날 ${a.prev.recorded}일)`, ...sumLines(a.prev));
    if (!a.comparable) lines.push(`- 한쪽 기간의 기록 있는 날이 ${MIN_DAYS}일보다 적어 늘었다·줄었다를 말하기 어렵습니다.`);
    return lines.join("\n") + "\n";
  }
  const PLAN_MAX = 12;
  const PLAN_LABEL_MAX = 12;
  function hmToMinute(v) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(v != null ? v : "").trim());
    if (!m) return null;
    const h = Number(m[1]), mi = Number(m[2]);
    return h <= 23 && mi <= 59 ? h * 60 + mi : null;
  }
  function cleanPlans(raw) {
    var _a, _b;
    if (!Array.isArray(raw)) return [];
    const out = [];
    const seen = /* @__PURE__ */ new Set();
    for (const x of raw) {
      if (!x || typeof x !== "object") continue;
      const label = String((_a = x.label) != null ? _a : "").replace(/\s+/g, " ").trim().slice(0, PLAN_LABEL_MAX);
      const minute = typeof x.minute === "number" ? Math.round(x.minute) : NaN;
      const id = String((_b = x.id) != null ? _b : "");
      if (!label || !id || seen.has(id) || !Number.isFinite(minute) || minute < 0 || minute >= DAY_MIN) continue;
      seen.add(id);
      out.push({ id, label, minute });
      if (out.length >= PLAN_MAX) break;
    }
    return out.sort((a, b) => a.minute - b.minute || (a.id < b.id ? -1 : 1));
  }
  const Routine = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    LINK_MAX_MIN,
    MIN_DAYS,
    MIN_PAIRS,
    PLAN_LABEL_MAX,
    PLAN_MAX,
    analyze,
    buildRange,
    cleanPlans,
    dayBins,
    dayText,
    dist,
    feedGaps,
    feedLinks,
    hmToMinute,
    hourBins,
    minText,
    perDay,
    periodSum,
    repeatSlots,
    routineText,
    slotLabel
  }, Symbol.toStringTag, { value: "Module" }));
  const STICKER_LIMIT = 3;
  const STICKER_TOTAL_MAX = 30;
  const SIZE_MIN = 0.08;
  const SIZE_MAX = 0.6;
  const SIZE_DEFAULT = 0.22;
  const FAM_PREFIX = "fam:";
  const STICKER_DIR = "vendor/stickers/";
  const PACK_DATA_MAX = 16e4;
  const PACK_MAX = 60;
  const STICKER_CATS = [
    { id: "fam", label: "또또" },
    { id: "horse", label: "말" },
    { id: "deco", label: "꾸미기" },
    { id: "baby", label: "아기" },
    { id: "text", label: "글자" },
    { id: "t_cry", label: "응애" },
    { id: "t_eat", label: "냠냠" },
    { id: "t_sleep", label: "쿨쿨" },
    { id: "t_happy", label: "기분" },
    { id: "t_daily", label: "하루" },
    { id: "t_praise", label: "칭찬" }
  ];
  const def = (cat, list) => list.map(([key, label]) => ({ key, label, cat }));
  const STICKERS = [
    ...def("horse", [
      ["horse_smile", "웃는 말"],
      ["horse_sleep", "자는 말"],
      ["horse_cry", "우는 말"],
      ["horse_bottle", "젖병 무는 말"],
      ["horse_bath", "목욕하는 말"],
      ["horse_heart", "하트 안은 말"],
      ["horse_yawn", "하품하는 말"],
      ["horse_run", "달리는 말"],
      ["horse_diaper", "기저귀 찬 말"],
      ["horse_surprise", "놀란 말"],
      ["horse_good", "엄지척 말"],
      ["horse_hello", "인사하는 말"],
      ["rocking_horse", "흔들목마"],
      ["xmas", "산타 모자 말"],
      ["newyear", "한복 입은 말"]
    ]),
    ...def("deco", [
      ["heart", "하트"],
      ["star", "별"],
      ["sparkle", "반짝이"],
      ["crown", "왕관"],
      ["ribbon", "리본"],
      ["horseshoe", "편자"],
      ["carrot", "당근"],
      ["hoofprint", "말발굽"],
      ["moon_zzz", "달과 쿨쿨"],
      ["rainbow", "무지개"],
      ["tear", "눈물방울"],
      ["note", "음표"],
      ["snowman", "눈사람"],
      ["cherry_blossom", "벚꽃"]
    ]),
    ...def("baby", [
      ["first_bath", "첫 목욕"],
      ["first_smile", "첫 미소"],
      ["first_outing", "첫 외출"],
      ["first_roll", "첫 뒤집기"],
      ["first_food", "첫 이유식"],
      ["first_step", "첫 걸음"],
      ["hospital", "병원"],
      ["weight", "몸무게"],
      ["cake", "케이크"],
      ["bottle", "젖병"],
      ["pacifier", "쪽쪽이"],
      ["rattle", "딸랑이"]
    ]),
    ...def("text", [
      ["text_toto", "또또"],
      ["text_horse_baby", "말띠 아기"],
      ["text_first", "첫!"],
      ["text_dol", "첫돌"],
      ["text_2026", "2026"],
      ["text_50days", "50일"],
      ["text_100days", "100일"],
      ["badge_dday_blank", "빈 배지"],
      ["bubble_blank", "빈 말풍선"],
      ["txt_ihing", "이히힝"],
      ["txt_dageudak", "다그닥"],
      ["txt_mal_an_deureo", "말 안 들어"],
      ["txt_mallangmal", "말랑 말"],
      ["txt_jilju", "질주 본능"],
      ["txt_malttae", "말띠 파워"],
      ["txt_danggeun", "당근 줘"]
    ]),
    // 말풍선 글자 72개 (v9.28) — 이름은 그림에 적힌 글자 그대로
    ...def("t_cry", [
      ["txt_euaang", "으아앙"],
      ["txt_eungaeae", "응애애"],
      ["txt_hing", "힝..."],
      ["txt_ppijim", "삐짐"],
      ["txt_euaaaang_long", "으아아아아앙"],
      ["txt_heuing", "흐잉"],
      ["txt_anajwo", "안아줘"],
      ["txt_silheo", "싫어!"],
      ["txt_seoreowo", "서러워"],
      ["txt_jjajeung", "짜증 났음"]
    ]),
    ...def("t_eat", [
      ["txt_baegopa", "배고파"],
      ["txt_mamma", "맘마 줘"],
      ["txt_kkeok", "꺼억"],
      ["txt_baebulleo", "배불러"],
      ["txt_deo_jwo", "더 줘"],
      ["txt_kkulkkeok", "꿀꺽꿀꺽"],
      ["txt_jjopjjop", "쫍쫍"],
      ["txt_wansyat", "완샷!"],
      ["txt_gegeo", "게웠음"],
      ["txt_meokbang", "먹방 중"]
    ]),
    ...def("t_sleep", [
      ["txt_kkulljam", "꿀잠"],
      ["txt_jollyeo", "졸려"],
      ["txt_saegeun", "새근새근"],
      ["txt_kkumnara", "꿈나라"],
      ["txt_jamtujeong", "잠투정 중"],
      ["txt_an_jal_geoya", "안 잘 거야"],
      ["txt_tongjam", "통잠 성공"],
      ["txt_kkaesseo", "깼다!"],
      ["txt_swit", "쉿!"]
    ]),
    ...def("t_happy", [
      ["txt_hehe", "헤헤"],
      ["txt_kkareureu", "까르르"],
      ["txt_sinna", "신나!"],
      ["txt_joa", "좋아"],
      ["txt_bangsil", "방실방실"],
      ["txt_haengbok", "행복해"],
      ["txt_gibunjoa", "기분 최고"],
      ["txt_baengeut", "배냇짓"],
      ["txt_yaho", "야호"],
      ["txt_saranghae", "사랑해"]
    ]),
    ...def("t_daily", [
      ["txt_ongal", "옹알옹알"],
      ["txt_abu", "아부부"],
      ["txt_ppung", "뿡!"],
      ["txt_eoheung", "어흥"],
      ["txt_aang", "아앙~"],
      ["txt_euung", "으응?"],
      ["txt_etchwi", "에취"],
      ["txt_ttalkkuk", "딸꾹"],
      ["txt_puu", "푸우"],
      ["txt_mueot", "뭘 봐"],
      ["txt_meong", "멍..."],
      ["txt_ssasseo", "쌌어요"],
      ["txt_eungga", "응가 중"],
      ["txt_gara_jwo", "갈아 줘"],
      ["txt_cheombeong", "첨벙첨벙"],
      ["txt_gaeun", "개운해"]
    ]),
    ...def("t_praise", [
      ["txt_bosong", "뽀송뽀송"],
      ["txt_tongtong", "통통"],
      ["txt_ppojak", "뽀짝"],
      ["txt_simkung", "심쿵"],
      ["txt_gwiyeowo", "귀여워"],
      ["txt_oneul_keot", "오늘의 컷"],
      ["txt_insaeng_shot", "인생샷"],
      ["txt_eomma_dalm", "엄마 닮음"],
      ["txt_appa_dalm", "아빠 닮음"],
      ["txt_jalhaesseo", "잘했어요"]
    ])
  ];
  const KEY_RE = /^[a-z0-9_]{1,40}$/;
  const BUNDLED = new Set(STICKERS.map((s) => s.key));
  const isFamKey = (key) => typeof key === "string" && key.startsWith(FAM_PREFIX) && KEY_RE.test(key.slice(FAM_PREFIX.length));
  const famKey = (name) => FAM_PREFIX + name;
  const famName = (key) => isFamKey(key) ? key.slice(FAM_PREFIX.length) : "";
  const isBundledKey = (key) => typeof key === "string" && BUNDLED.has(key);
  const isStickerKey = (key) => isBundledKey(key) || isFamKey(key);
  const stickerSrc = (key, version = "") => isBundledKey(key) ? `${STICKER_DIR}${key}.webp${version ? `?v=${encodeURIComponent(version)}` : ""}` : null;
  const stickerLabel = (key, pack) => {
    const hit = STICKERS.find((s) => s.key === key);
    if (hit) return hit.label;
    const name = famName(key);
    const p = pack && pack.find((q) => q.key === name);
    return p && p.label || "스티커";
  };
  const num = (v, fallback) => {
    const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
    return Number.isFinite(n) ? n : fallback;
  };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const clamp01 = (v) => clamp(num(v, 0.5), 0, 1);
  const clampSize = (v) => clamp(num(v, SIZE_DEFAULT), SIZE_MIN, SIZE_MAX);
  const clampRot = (v) => clamp(num(v, 0), -180, 180);
  const containBox = (cw, ch, aspect) => {
    if (!(cw > 0) || !(ch > 0) || !(aspect > 0) || !Number.isFinite(aspect)) return null;
    const wide = cw / ch > aspect;
    const width = wide ? ch * aspect : cw;
    const height = wide ? ch : cw / aspect;
    return { left: (cw - width) / 2, top: (ch - height) / 2, width, height };
  };
  const coverSpot = (s, aspect) => {
    const r = aspect > 0 && Number.isFinite(aspect) ? aspect : 1;
    return { x: 0.5 + (s.x - 0.5) * Math.max(1, r), y: 0.5 + (s.y - 0.5) * Math.max(1, 1 / r), size: clampSize(s.size) };
  };
  const stickerPx = (size, box) => clampSize(size) * Math.min(box.width, box.height);
  const pointToFrac = (px, py, box) => ({
    x: clamp01(box.width > 0 ? (px - box.left) / box.width : 0.5),
    y: clamp01(box.height > 0 ? (py - box.top) / box.height : 0.5)
  });
  const normalizeStickers = (rows) => {
    if (!Array.isArray(rows)) return [];
    const out = [];
    for (const r of rows) {
      if (!r || typeof r !== "object" || !r.id || !isStickerKey(r.sticker)) continue;
      out.push({
        id: String(r.id),
        media_id: String(r.media_id || ""),
        user_id: r.user_id ? String(r.user_id) : null,
        author_name: typeof r.author_name === "string" ? r.author_name : null,
        sticker: r.sticker,
        x: clamp01(r.x),
        y: clamp01(r.y),
        size: clampSize(r.size),
        rot: clampRot(r.rot),
        created_at: typeof r.created_at === "string" ? r.created_at : null
      });
    }
    return out.sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")));
  };
  const mineCount = (list, uid) => uid ? list.filter((s) => s.user_id === uid).length : 0;
  const canAddSticker = (list, uid, parent = false) => {
    if (!parent && mineCount(list, uid) >= STICKER_LIMIT) return "limit";
    if (list.length >= STICKER_TOTAL_MAX) return "full";
    return "ok";
  };
  const errText = (e) => {
    const o = e && typeof e === "object" ? e : {};
    return `${o.code || ""} ${o.message || ""} ${o.details || ""}` + (typeof e === "string" ? e : "");
  };
  const isStickerLimitError = (e) => /sticker_limit/.test(errText(e));
  const isStickerFullError = (e) => /sticker_full/.test(errText(e));
  const isNoStickerTable = (e) => /PGRST205|42P01|could not find the table|does not exist/i.test(errText(e));
  const nextSpot = (n) => {
    var _a;
    const spots = [[0.5, 0.5], [0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7], [0.5, 0.25], [0.5, 0.75]];
    const i = Number.isFinite(n) ? (Math.trunc(n) % spots.length + spots.length) % spots.length : 0;
    const [x, y] = (_a = spots[i]) != null ? _a : [0.5, 0.5];
    return { x, y };
  };
  const packKeyFromName = (fileName) => {
    const base = String(fileName || "").replace(/\.[^.]*$/, "").toLowerCase();
    const key = base.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
    return key || "sticker";
  };
  const packDataUrl = (mime, data) => (mime === "image/webp" || mime === "image/png") && typeof data === "string" && /^[A-Za-z0-9+/=]+$/.test(data) && data.length <= PACK_DATA_MAX ? `data:${mime};base64,${data}` : null;
  const PAYWALL = {
    title: "💳 결제가 필요합니다",
    message: `스티커는 사진 한 장에 ${STICKER_LIMIT}개까지 무료예요.
${STICKER_LIMIT + 1}개째부터는 프리미엄 요금제(월 당근 100개 🥕)에 가입해야 해요.`,
    ok: "🥕 당근으로 결제",
    fail: "결제 실패 🐴 또또가 당근을 벌써 다 먹었어요. 하나 떼고 다시 붙여 주세요!"
  };
  const Stickers = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    FAM_PREFIX,
    PACK_DATA_MAX,
    PACK_MAX,
    PAYWALL,
    SIZE_DEFAULT,
    SIZE_MAX,
    SIZE_MIN,
    STICKERS,
    STICKER_CATS,
    STICKER_DIR,
    STICKER_LIMIT,
    STICKER_TOTAL_MAX,
    canAddSticker,
    clamp,
    clamp01,
    clampRot,
    clampSize,
    containBox,
    coverSpot,
    famKey,
    famName,
    isBundledKey,
    isFamKey,
    isNoStickerTable,
    isStickerFullError,
    isStickerKey,
    isStickerLimitError,
    mineCount,
    nextSpot,
    normalizeStickers,
    packDataUrl,
    packKeyFromName,
    pointToFrac,
    stickerLabel,
    stickerPx,
    stickerSrc
  }, Symbol.toStringTag, { value: "Module" }));
  const MAP = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
    "`": "&#96;"
  };
  function escapeHtml(v) {
    if (v == null) return "";
    return String(v).replace(/[&<>"'`]/g, (c) => {
      var _a;
      return (_a = MAP[c]) != null ? _a : c;
    });
  }
  function safeImgSrc(v) {
    const s = String(v != null ? v : "").trim();
    if (!s) return "";
    if (/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(s)) return escapeHtml(s);
    try {
      const u = new URL(s);
      if (u.protocol === "https:") return escapeHtml(u.href);
    } catch {
    }
    return "";
  }
  function maskEmail(v) {
    const s = String(v != null ? v : "").trim();
    const at = s.indexOf("@");
    if (at <= 0) return s ? `${s.slice(0, 3)}…` : "";
    const local = s.slice(0, at);
    const domain = s.slice(at + 1);
    return `${local.slice(0, Math.min(3, Math.max(1, local.length - 1)))}…@${domain.slice(0, 1)}…`;
  }
  const TotoCore = {
    // 날짜·시간
    GESTATION_DAYS,
    pad2,
    toDate: toDate$1,
    midnight,
    daysBetween,
    ymd,
    fmtDot,
    isValidYmd,
    toLocalInput,
    fromLocalInput,
    babyAge,
    dday,
    clampMinutes,
    hm,
    isValidHm,
    birthMoment,
    sinceBirth,
    isSameDay,
    fmtTime,
    fmtDate,
    fmtDateTime,
    ago,
    // 오류 문구
    errMsg,
    AppError,
    // 접속 설정 진단
    diagnoseConfig,
    // 백업
    BACKUP_VERSION,
    verifyBackup,
    inspectBackup,
    // 쓰기 지시(FieldValue 흉내)
    SV,
    isSV,
    applySV,
    isoOf,
    // DB 행 ↔ 화면 객체 변환
    MAPPERS,
    FIELD_COL,
    REC_COLS,
    ROLE_TO_DB,
    ROLE_FROM_DB,
    // DB 접근 계층 (Firestore 문법 → Supabase)
    createStore,
    // 비공개 버킷 서명 URL 캐시 · 파일 지우기
    createStorage,
    // 누구에게 무엇을 보여줄지 (진짜 차단은 DB 가 한다)
    canSeePhoto,
    canSeeLetter,
    likeCountOf,
    likedByMe,
    isGiftFor,
    isTucked,
    // 일·주·월 통계와 AI 용 요약 글
    Report,
    // 하루 일과 — 24시간 생활 시계 (언제 먹고 자고 갈았는지)
    DayClock,
    // 생활 패턴 — 여러 날을 겹쳐 자주 기록된 시간대를 본다
    Routine,
    // 메달
    MEDALS,
    medalStats,
    earnedMedals,
    medalProgress,
    newMedals,
    accessSummary,
    ACCESS_HIDDEN,
    timeAgo,
    // 기념일 (한 달 · 50일 · 100일 …)
    milestoneDates,
    milestoneNow,
    dayCount,
    // 참고 안내 · 등급 이름
    tempStage,
    fhrCheck,
    crlGuide,
    roleLabel,
    ROLE_LABEL,
    // DB 연결 상태 ("불러오지 못함" 을 "없음" 으로 보이지 않게)
    createDbHealth,
    isAuthExpired,
    // 날짜별 사진 · 생후 N일 · 달력
    daysOld,
    ageTag,
    stampText,
    photoDay,
    groupByDay,
    monthGrid,
    shiftMonth,
    WEEKDAYS_KO,
    dayTitle,
    daySections,
    // 데스크탑 저장소 (사진 원본을 집 컴퓨터 하드에)
    isDeskPath,
    deskKey,
    normalizeDeskUrl,
    createDeskClient,
    estimateUsage,
    fmtBytes,
    SUPABASE_FREE_BYTES,
    DESK_PREFIX,
    isValidDeskKey,
    fmtBackupCounts,
    DESK_TRUST_KEY,
    deskOrigin,
    isTrustedDesk,
    deskHost,
    // 앨범 1차 — 역할·공개범위·크기 제한·태그·초대 (docs/앨범-설계.md §4)
    Album,
    RecordTabs,
    Dedupe,
    Slides,
    // 📊 Supabase 전송량 추정
    Egress,
    // 🎀 사진 스티커 — 목록·개수 제한·위치 계산
    Stickers,
    // 인쇄 창처럼 HTML 을 직접 만드는 자리의 이스케이프
    escapeHtml,
    safeImgSrc,
    maskEmail
  };
  if (typeof window !== "undefined") window.TotoCore = TotoCore;
  exports.TotoCore = TotoCore;
  Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
  return exports;
}({});
