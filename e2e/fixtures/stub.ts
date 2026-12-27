/* 실제 Supabase 대신 쓰는 목(mock).
   E2E 에서 진짜 가족 데이터를 건드리지 않으면서 화면 흐름을 검증한다. */

export type Seed = {
  role?: "admin" | "parent" | "family" | "gallery_only";
  approved?: boolean;
  babyName?: string;
  dueDate?: string;
  birthDate?: string;
  /** 출생 시각 HH:MM (선택) */
  birthTime?: string;
  records?: number;
  photos?: number;
  privatePhotos?: number;
  /** 나만보기 사진을 올린 사람 — 본인이 아니면 못 봐야 한다 */
  privateOwner?: "me" | "other";
  /** 로그인한 사람의 이메일. ADMIN_EMAILS 와의 불일치를 재현할 때 쓴다 */
  email?: string;
  /** 로그인하지 않은 상태로 시작 (로그인 화면을 보려면) */
  loggedOut?: boolean;
  /** 로그인 시 Supabase 가 돌려줄 오류 원문 (영어가 한국어로 바뀌는지 확인) */
  signInError?: string;
  /** DB 보안 수정이 적용돼 있는지 — false 면 해당 함수가 없는 것처럼 답한다 */
  migrated?: boolean;
  /** 기록·사진·가족 조회가 이 오류로 실패한다 (빈 문자열이면 정상).
      테스트 중 window.__E2E.dbError 를 바꾸면 그 뒤 조회부터 반영된다. */
  dbError?: string;
  /** 30분 전에 시작해 아직 안 끝난 수면 한 건을 넣는다 (홈 '기상' 버튼용) */
  ongoingSleep?: boolean;
  /** 데스크탑 저장소 주소 (아기 설정 baby.desk.url). 테스트는 page.route 로 가짜 서버를 댄다 */
  deskUrl?: string;
  /** 새 사진 원본을 데스크탑에 (baby.desk.enabled) */
  deskEnabled?: boolean;
  /** 처음 N장의 원본을 이미 데스크탑에 있는 것("desk:" 경로)으로 만든다 */
  deskPhotos?: number;
  /** 006 앨범 마이그레이션이 적용됐나 — album_features·invite_info·revoke_invite 가 생긴다 */
  albumReady?: boolean;
  /** album_features 의 version — 7 부터 관람자 사진 승인(pending_info). 기본 7 */
  albumVersion?: number;
  /** media 행 일부를 바꾼다 (id → 칼럼들). 예: { m0: { vis: "parents" } } */
  mediaPatch?: Record<string, Record<string, unknown>>;
  /** records 에 더 넣을 행 (그대로 들어간다) */
  extraRecords?: Array<Record<string, unknown>>;
  /** 👶 006 16장 my_families 결과 (없으면 함수 없음) */
  kids?: Array<Record<string, unknown>> | null;
  /** family_others 결과 */
  kidOthers?: Array<Record<string, unknown>>;
  /** 총관리자(가족을 만든 사람)인가 — 006 의 family_role_info. 기본 true */
  owner?: boolean;
  /** profiles 에 더 넣을 행 (그대로 들어간다) */
  extraProfiles?: Array<Record<string, unknown>>;
  /** 초대 코드 만료 (ISO). 없으면 만료 없음 */
  inviteExpiresAt?: string;
  /** 재설정 링크(access_token)가 가리키는 계정 — 지금 로그인한 사람과 다르면 묻는다 */
  recoveryUser?: { id: string; email: string };
  /** 🍼 toto-reply Edge Function — "ok" 면 또또 답장을 돌려주고 편지에 적는다.
      없으면 함수가 배포되지 않은 것처럼 실패한다 */
  totoReply?: "ok" | "off" | "none" | "limit";
  /** 006 10장(또또 답장 하루 5번, toto_reply_left)이 DB 에 있나. 기본 true (albumReady 일 때) */
  replyLimit?: boolean;
  /** 006 11장(사진 조회수)이 DB 에 있나. 기본 true (albumReady 일 때) */
  viewCounts?: boolean;
  /** 미리 있는 조회 기록 { media_id, user_id, name, n } */
  mediaViews?: Array<{ media_id: string; user_id: string; name: string; n: number }>;
  /** 006 12장(사진 댓글)이 DB 에 있나. 기본 true (albumReady 일 때) */
  comments?: boolean;
  /** 006 13장 전송량 추정 — { bytes, cycle_start }. false 면 함수가 없다. 기본 0 바이트, 이번 달 20일 */
  egress?: { bytes: number; cycle_start?: string } | false;
  /** 📣 toto-push 함수 — "ok" 면 키를 주고 보낸 척, "nokey" 면 비밀값 없음, 기본 "none"(함수 없음) */
  push?: "ok" | "nokey" | "none";
  /** 미리 있는 댓글 */
  mediaComments?: Array<Record<string, unknown>>;
  /** 006 v9.27(사진 스티커)이 DB 에 있나. 기본 true (albumReady 일 때) */
  stickers?: boolean;
  /** 미리 붙어 있는 스티커 { id, media_id, user_id, author_name, sticker, x, y, size, rot, created_at } */
  mediaStickers?: Array<Record<string, unknown>>;
  /** 미리 있는 가족 스티커 { key, label, mime, data } */
  stickerPack?: Array<Record<string, unknown>>;
  /** 좋아요 누른 사람 이름 (관리자만) */
  likeNames?: string[];
  /** 🌙 밤 알림 설정 (null = DB 에 아직 없음) */
  quiet?: { enabled: boolean; from: number; to: number; mine: boolean; people: { id: string; name: string; night: boolean; on: boolean }[] } | null;
  /** 🎁 지정할 수 있는 가족 */
  giftPeople?: { id: string; name: string }[];
  albumStats?: Record<string, unknown> | null;   // 📊 총관리자에게만 돌려준다
  /** 로그인한 사람의 접속 날짜(login_days)·마지막 접속 */
  loginDays?: string[];
  lastLogin?: string;
};

/* 출산 전 화면 테스트용 예정일 — 오늘에서 40일 뒤.
   예전엔 "2026-12-14" 로 박아 두어서 그날이 지나자 출산 전 화면 테스트가 모두 깨졌다. */
export const FUTURE_DUE = (() => {
  const d = new Date(); d.setDate(d.getDate() + 40);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
})();

export function stubScript(seed: Seed = {}): string {
  const s: Required<Seed> = {
    role: "admin", approved: true, babyName: "또또",
    dueDate: FUTURE_DUE, birthDate: "", birthTime: "", records: 2, photos: 3,
    privatePhotos: 1, privateOwner: "me", email: "me@t.com",
    loggedOut: false, signInError: "", migrated: true, dbError: "",
    ongoingSleep: false, deskUrl: "", deskEnabled: false, deskPhotos: 0,
    albumReady: false, stickers: true, mediaStickers: [], stickerPack: [], albumStats: null, albumVersion: 7, mediaPatch: {}, extraRecords: [], owner: true, extraProfiles: [], inviteExpiresAt: "", recoveryUser: { id: "", email: "" }, totoReply: "none", replyLimit: true, viewCounts: true, mediaViews: [], comments: true, mediaComments: [], likeNames: [], giftPeople: [], quiet: null, loginDays: [], lastLogin: "", egress: { bytes: 0 }, push: "none", kids: null, kidOthers: [],
    ...seed,
  };

  return `
(function () {
  var now = Date.now();
  var UID = "11111111-1111-1111-1111-111111111111";
  var OTHER = "22222222-2222-2222-2222-222222222222";
  var SEED = ${JSON.stringify(s)};
  window.__E2E = { calls: [], reads: [], db: null, dbError: SEED.dbError };
  /* 조회 실패를 흉내낸다. 로그인 자료(profiles)는 멀쩡해야 앱이 뜨므로 제외. */
  function readErr(t) {
    if (t === "media_comments" && (!SEED.albumReady || SEED.comments === false)) {
      return { code: "PGRST205", message: "Could not find the table 'public.media_comments' in the schema cache" };
    }
    if ((t === "media_stickers" || t === "sticker_pack") && (!SEED.albumReady || SEED.stickers === false)) {
      return { code: "PGRST205", message: "Could not find the table 'public." + t + "' in the schema cache" };
    }
    if (!window.__E2E.dbError || t === "profiles") return null;
    return { message: window.__E2E.dbError, code: /JWT/.test(window.__E2E.dbError) ? "PGRST301" : "" };
  }

  function pic(label, bg) {
    return "data:image/svg+xml;utf8," + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800">' +
      '<rect width="100%" height="100%" fill="' + bg + '"/>' +
      '<text x="50%" y="52%" font-size="90" text-anchor="middle">' + label + '</text></svg>');
  }
  var COLORS = ["#7dd3c0", "#a78bfa", "#fbbf24", "#fb7185", "#60a5fa"];

  var MEDIA = [];
  for (var i = 0; i < SEED.photos; i++) {
    var isPriv = i < SEED.privatePhotos;
    var owner = (isPriv && SEED.privateOwner === "other") ? OTHER : UID;
    MEDIA.push({
      id: "m" + i, family_id: "fam-1", album_id: i === 0 ? "a1" : null,
      storage_path: (i < (SEED.deskPhotos || 0) ? "desk:" : "") + "fam-1/2026/09/x" + i + "_o.jpg",
      preview_path: "fam-1/2026/09/x" + i + "_p.jpg",
      thumb_path: "fam-1/2026/09/x" + i + "_t.jpg",
      type: "image", category: "baby",
      caption: isPriv ? ("비밀사진" + i) : ("사진" + i),
      uploader_name: owner === UID ? "아부지요" : "엄마", uploaded_by: owner,
      uploaded_at: new Date(now - i * 86400000).toISOString(),
      captured_at: new Date(now - i * 86400000).toISOString(),
      people: [], place: "", gps: null,
      vis: isPriv ? "private" : "public",
      liked_by: [], favorite: false, width: 600, height: 800, bytes: 1000,
      __u: pic(isPriv ? "🔒" : "👶", COLORS[i % 5])
    });
  }

  var RECORDS = [];
  for (var r = 0; r < SEED.records; r++) {
    RECORDS.push({
      id: "r" + r, family_id: "fam-1",
      type: r === 0 ? "letter" : "sleep",
      at: new Date(now - r * 3600000).toISOString(),
      created_at: new Date(now - r * 3600000).toISOString(),
      created_by: UID, creator_name: "아부지요",
      data: r === 0
        ? { title: "사랑하는 또또에게", body: "건강하게 나와줘", vis: "public" }
        : { naptype: "night", durationMin: 480,
            start: new Date(now - r * 3600000 - 480 * 60000).toISOString(),
            end: new Date(now - r * 3600000).toISOString() }
    });
  }
  if (SEED.ongoingSleep) {
    var st = new Date(now - 30 * 60000).toISOString();
    RECORDS.push({
      id: "sleeping", family_id: "fam-1", type: "sleep", at: st, created_at: st,
      created_by: UID, creator_name: "아부지요",
      data: { naptype: "nap", start: st, end: null }
    });
  }

  MEDIA.forEach(function (m) { if (SEED.mediaPatch && SEED.mediaPatch[m.id]) Object.assign(m, SEED.mediaPatch[m.id]); });
  (SEED.extraRecords || []).forEach(function (r) { RECORDS.push(Object.assign({ family_id: "fam-1", created_by: UID, creator_name: "아부지요" }, r)); });

  var PATH = {};
  MEDIA.forEach(function (m) {
    PATH[m.thumb_path] = m.__u; PATH[m.preview_path] = m.__u;
    if (m.storage_path.indexOf("desk:") !== 0) PATH[m.storage_path] = m.__u;   // 데스크탑 원본은 Supabase 에 없다
  });

  var DB = {
    profiles: [{
      id: UID, email: SEED.email, display_name: "아부지요", role: SEED.role,
      approved: SEED.approved, disabled: false, login_days: SEED.loginDays, last_login: SEED.lastLogin || null, letter_count: 0,
      family_id: "fam-1", created_at: new Date(now).toISOString()
    }].concat(SEED.extraProfiles || []),
    records: RECORDS,
    media: MEDIA,
    albums: [{ id: "a1", family_id: "fam-1", title: "첫 크리스마스", emoji: "🎄", sort_order: 1, created_at: "" }],
    families: [{
      id: "fam-1", name: "또또네", invite_code: "AB3K9Z", invite_expires_at: SEED.inviteExpiresAt || null,
      baby: { name: SEED.babyName, birthDate: SEED.birthDate, birthTime: SEED.birthTime, dueDate: SEED.dueDate, sex: "male", vaccines: {},
        desk: SEED.deskUrl ? { url: SEED.deskUrl, enabled: !!SEED.deskEnabled } : undefined }
    }],
    saved_photos: [],
    media_comments: (SEED.mediaComments || []).slice(),
    media_stickers: (SEED.mediaStickers || []).slice(),   // 🎀 사진 스티커 (v9.27)
    sticker_pack: (SEED.stickerPack || []).slice(),
    media_private: (SEED.mediaPrivate || []).slice(),   // 📍 찍은 위치 — 부모만 (v9.9)
    settings: [{ id: "baby", data: {} }]
  };
  window.__E2E.db = DB;

  /* RLS 를 흉내낸다: 나만보기 사진은 올린 사람과 관리자만 조회된다 */
  function visibleRows(t) {
    var rows = (DB[t] || []).slice();
    if (t === "media") {
      var isAdmin = SEED.role === "admin" && SEED.approved;
      var isParent = (SEED.role === "admin" || SEED.role === "parent") && SEED.approved;
      rows = rows.filter(function (m) {
        if (m.vis === "parents") return isParent;          // 006: 부모만
        if (m.vis === "pending") return m.uploaded_by === UID || isAdmin;   // 006 9장: 승인 대기
        return m.vis !== "private" || m.uploaded_by === UID || isAdmin;
      });
    }
    if (t === "media_private" && !(SEED.role === "admin" || SEED.role === "parent")) rows = [];
    if (!SEED.approved && (t === "media" || t === "records")) rows = [];
    return rows;
  }

  function qb(t) {
    var rows = visibleRows(t), pend = null, eqs = {};
    /* 어떤 조회가 나갔는지 남긴다 — "홈이 필요한 것만 읽나" 를 센다 */
    function noteRead() { window.__E2E.reads.push({ t: t, eq: eqs }); }
    var api = {
      select: function () { return api; },
      eq: function (c, v) {
        if (pend === "del") {
          DB[t] = (DB[t] || []).filter(function (r) { return r[c] !== v; });
          window.__E2E.calls.push({ op: "delete", t: t });
          return Promise.resolve({ error: null });
        }
        if (pend && pend.u) {
          (DB[t] || []).forEach(function (r) { if (r[c] === v) Object.assign(r, pend.u); });
          window.__E2E.calls.push({ op: "update", t: t, patch: pend.u });
          return Promise.resolve({ error: null });
        }
        rows = rows.filter(function (r) { return r[c] === v; });
        eqs[c] = v;
        return api;
      },
      in: function (c, vs) { rows = rows.filter(function (r) { return vs.indexOf(r[c]) >= 0; }); eqs[c] = vs; return api; },
      // 시각 범위 (같은 사진 찾기가 쓴다) — 날짜 글자 모양이 달라도 시각으로 비교한다
      gte: function (c, v) { rows = rows.filter(function (r) { return r[c] != null && new Date(r[c]).getTime() >= new Date(v).getTime(); }); return api; },
      lt: function (c, v) { rows = rows.filter(function (r) { return r[c] != null && new Date(r[c]).getTime() < new Date(v).getTime(); }); return api; },
      order: function () { return api; },
      limit: function (n) { rows = rows.slice(0, n); return api; },
      range: function (a, b) { rows = rows.slice(a, b + 1); return api; },
      maybeSingle: function () { noteRead(); var e = readErr(t); return Promise.resolve({ data: e ? null : (rows[0] || null), error: e }); },
      single: function () { return Promise.resolve({ data: rows[0] || null, error: null }); },
      insert: function (o) {
        var row = Object.assign({ id: "n" + Math.random().toString(36).slice(2, 8), family_id: "fam-1" }, o);
        // 💬 댓글: 진짜 DB 트리거처럼 쓴 사람·이름·시각을 채운다 (006 12장)
        if (t === "media_comments") Object.assign(row, { user_id: UID, author_name: "아부지요", created_at: new Date().toISOString() });
        // 🎀 스티커: 붙인 사람·이름·시각은 DB 가 채운다 (006 v9.27)
        if (t === "media_stickers") Object.assign(row, { user_id: UID, author_name: "아부지요", rot: 0, created_at: new Date().toISOString() });
        var dup = o && o.id && (DB[t] || []).some(function (r) { return r.id === o.id; });
        var res;
        if (dup) {
          // 진짜 Postgres 처럼 같은 id 는 막는다
          window.__E2E.calls.push({ op: "insertDup", t: t, row: row });
          res = { data: null, error: { code: "23505", message: 'duplicate key value violates unique constraint "media_pkey"' } };
        } else {
          (DB[t] = DB[t] || []).push(row);
          window.__E2E.calls.push({ op: "insert", t: t, row: row });
          res = { data: { id: row.id }, error: null };
          // 저장은 됐는데 응답이 끊긴 상황 (다시 올리면 23505 가 와야 한다)
          if (window.__E2E.insertLost > 0 && t === "media") { window.__E2E.insertLost--; res = { data: null, error: { message: "Failed to fetch" } }; }
        }
        return { select: function () { return { single: function () { return Promise.resolve(res); } }; } };
      },
      upsert: function (o) { window.__E2E.calls.push({ op: "upsert", t: t, row: o }); return Promise.resolve({ error: null }); },
      update: function (o) { pend = { u: o }; return api; },
      delete: function () { pend = "del"; return api; },
      then: function (res, rej) { noteRead(); var e = readErr(t); return Promise.resolve({ data: e ? null : rows, error: e }).then(res, rej); }
    };
    return api;
  }

  var AUTH_CBS = [];
  window.supabase = { createClient: function () { return {
    auth: {
      getSession: function () {
        // access_token: 데스크탑 저장소가 가족 확인에 쓴다 (Authorization: Bearer …)
        return Promise.resolve({ data: { session: SEED.loggedOut ? null : { user: { id: UID, email: SEED.email }, access_token: "e2e-token" } } });
      },
      onAuthStateChange: function (cb) {
        AUTH_CBS.push(cb);
        return { data: { subscription: { unsubscribe: function () { AUTH_CBS = AUTH_CBS.filter(function (f) { return f !== cb; }); } } } };
      },
      /* 재설정 링크의 토큰으로 로그인 — 진짜처럼 SIGNED_IN 을 알린다 */
      setSession: function (s) {
        window.__E2E.calls.push({ op: "setSession", args: s });
        SEED.loggedOut = false;
        var sess = { user: { id: UID, email: SEED.email } };
        AUTH_CBS.slice().forEach(function (f) { f("SIGNED_IN", sess); });
        return Promise.resolve({ data: { session: sess }, error: null });
      },
      updateUser: function (a) {
        window.__E2E.calls.push({ op: "updateUser", args: a });
        if (a && a.password === "samesame12") return Promise.resolve({ data: null, error: { message: "New password should be different from the old password." } });
        return Promise.resolve({ data: { user: { id: UID } }, error: null });
      },
      signInWithPassword: function (a) {
        window.__E2E.calls.push({ op: "signIn", args: a });
        if (SEED.signInError) return Promise.resolve({ data: null, error: { message: SEED.signInError } });
        return Promise.resolve({ data: { user: { id: UID } }, error: null });
      },
      getUser: function (jwt) {
        window.__E2E.calls.push({ op: "getUser", jwt: jwt });
        var ru = SEED.recoveryUser && SEED.recoveryUser.id ? SEED.recoveryUser : { id: UID, email: SEED.email };
        return Promise.resolve({ data: { user: ru }, error: null });
      },
      signUp: function (a) { window.__E2E.calls.push({ op: "signUp", args: a }); return Promise.resolve({ data: { user: { id: UID }, session: {} }, error: null }); },
      resetPasswordForEmail: function () { return Promise.resolve({ error: null }); },
      signOut: function () { window.__E2E.calls.push({ op: "signOut" }); return Promise.resolve({ error: window.__E2E.signOutError ? { message: "Failed to fetch" } : null }); }
    },
    from: qb,
    rpc: function (fn, args) {
      window.__E2E.calls.push({ op: "rpc", fn: fn, args: args });
      var FAM = DB.families[0];
      if (fn === "my_invite_code") return Promise.resolve({ data: FAM.invite_code, error: null });
      // 006 앨범 — 적용 전이면 이 함수들이 없다 (PGRST202)
      if (fn === "pending_info") {
        if (!SEED.albumReady || SEED.albumVersion < 7) {
          return Promise.resolve({ data: null, error: { code: "PGRST202", message: "Could not find the function public.pending_info without parameters in the schema cache" } });
        }
        var pc = SEED.role === "admin" ? DB.media.filter(function (m) { return m.vis === "pending"; }).length : 0;
        return Promise.resolve({ data: { count: pc }, error: null });
      }
      /* 006 11장 — 사진 조회수 (같은 사람은 한 번만 센다고 보고 단순하게) */
      if (fn.indexOf("push_quiet_") === 0) {   // 🌙 밤 알림
        if (!SEED.quiet) return Promise.resolve({ data: null, error: { code: "PGRST202", message: "Could not find the function public." + fn } });
        var QT = DB.quiet = DB.quiet || JSON.parse(JSON.stringify(SEED.quiet));
        if (fn === "push_quiet_set") { QT.enabled = args.p_enabled; QT.from = args.p_from; QT.to = args.p_to; }
        if (fn === "push_quiet_person") {
          QT.people.forEach(function (x) { if (x.id === args.p_user) x.night = args.p_night; });
          if (args.p_user === UID) QT.mine = args.p_night;
        }
        return Promise.resolve({ data: fn === "push_quiet_info" ? Object.assign({}, QT, { people: SEED.role === "admin" ? QT.people : null }) : null, error: null });
      }
      if (fn === "album_stats") {   // 📊 총관리자만
        if (!SEED.albumStats) return Promise.resolve({ data: null, error: { code: "PGRST202", message: "Could not find the function public." + fn } });
        return Promise.resolve({ data: SEED.role === "admin" && SEED.owner ? SEED.albumStats : null, error: null });
      }
      if (fn === "gift_people") {   // 🎁 부모만
        return Promise.resolve({ data: SEED.role === "admin" || SEED.role === "parent" ? SEED.giftPeople : null, error: null });
      }
      if (fn === "media_like_names") {   // ❤️ 관리자만 (12장)
        return Promise.resolve({ data: SEED.role === "admin" ? (SEED.likeNames || []) : null, error: null });
      }
      if (fn === "media_view" || fn === "media_view_stats") {
        if (!SEED.albumReady || SEED.viewCounts === false) {
          return Promise.resolve({ data: null, error: { code: "PGRST202", message: "Could not find the function public." + fn + " in the schema cache" } });
        }
        DB.media_views = DB.media_views || (SEED.mediaViews || []).slice();
        var mid = args && args.p_media;
        if (fn === "media_view") {
          var row = DB.media_views.filter(function (v) { return v.media_id === mid && v.user_id === UID; })[0];
          if (!row) DB.media_views.push({ media_id: mid, user_id: UID, name: "아부지요", n: 1 });
          return Promise.resolve({ data: null, error: null });
        }
        if (SEED.role !== "admin") return Promise.resolve({ data: null, error: null });
        var mine = DB.media_views.filter(function (v) { return v.media_id === mid; });
        return Promise.resolve({ data: { total: mine.reduce(function (a, v) { return a + v.n; }, 0),
          people: mine.map(function (v) { return { name: v.name, n: v.n, last_at: new Date().toISOString() }; }) }, error: null });
      }
      /* 006 13장 — 전송량 추정. usage_add 로 더한 값은 window.__egressAdded 에 남긴다 */
      if (fn === "usage_add" || fn === "usage_info") {
        if (!SEED.albumReady || SEED.egress === false) {
          return Promise.resolve({ data: null, error: { code: "PGRST202", message: "Could not find the function public." + fn + " in the schema cache" } });
        }
        var eg = SEED.egress || { bytes: 0 };
        DB.egress = DB.egress == null ? eg.bytes : DB.egress;
        if (fn === "usage_add") {
          DB.egress += Number(args && args.p_bytes) || 0;
          window.__egressAdded = (window.__egressAdded || 0) + (Number(args && args.p_bytes) || 0);
          return Promise.resolve({ data: null, error: null });
        }
        if (SEED.role !== "admin") return Promise.resolve({ data: null, error: null });
        var cs = eg.cycle_start || (function () { var d = new Date(Date.now() + 9 * 3600000); var y = d.getUTCFullYear(), m = d.getUTCMonth(); if (d.getUTCDate() < 20) { m -= 1; if (m < 0) { m = 11; y -= 1; } } return y + "-" + String(m + 1).padStart(2, "0") + "-20"; })();
        return Promise.resolve({ data: { cycle_start: cs, bytes: DB.egress, limit: 5368709120 }, error: null });
      }
      /* 006 16장 — 👶 여러 아이 */
      if (fn === "my_families" || fn === "switch_family" || fn === "join_family" || fn === "family_others" || fn === "member_set" || fn === "member_remove") {
        if (!SEED.kids) return Promise.resolve({ data: null, error: { code: "PGRST202", message: "Could not find the function public." + fn } });
        if (fn === "my_families") return Promise.resolve({ data: SEED.kids, error: null });
        if (fn === "switch_family") return Promise.resolve({ data: true, error: null });
        if (fn === "join_family") return args.p_code === "BBBBBB"
          ? Promise.resolve({ data: "fam-2", error: null })
          : Promise.resolve({ data: null, error: { code: "23514", message: "초대코드를 찾을 수 없거나 만료됐어요." } });
        if (fn === "family_others") return Promise.resolve({ data: SEED.kidOthers || [], error: null });
        return Promise.resolve({ data: true, error: null });
      }
      /* 006 15장 — 🚩 가리기 요청 */
      if (fn === "media_flag" || fn === "media_flag_resolve") {
        if (!SEED.albumReady) return Promise.resolve({ data: null, error: { code: "PGRST202", message: "Could not find the function public." + fn } });
        var fm = DB.media.filter(function (m) { return m.id === (args && args.p_media); })[0];
        if (fn === "media_flag") {
          if (!fm || (fm.vis !== "public" && fm.vis !== "parents")) return Promise.resolve({ data: false, error: null });
          Object.assign(fm, { flag_prev: fm.vis, vis: "pending", flag_by: UID, flag_name: "아부지요", flag_note: (args.p_note || null), flag_at: new Date().toISOString() });
          return Promise.resolve({ data: true, error: null });
        }
        if (SEED.role !== "admin") return Promise.resolve({ data: null, error: { code: "42501", message: "관리자만 할 수 있어요." } });
        if (!fm || !fm.flag_at) return Promise.resolve({ data: null, error: null });
        fm.vis = args.p_action === "hide" ? "parents" : (fm.flag_prev || "public");
        fm.flag_by = fm.flag_name = fm.flag_note = fm.flag_prev = fm.flag_at = null;
        return Promise.resolve({ data: fm.vis, error: null });
      }
      /* 006 14장 — 알림 구독 (기기 하나) */
      if (fn.indexOf("push_") === 0) {
        if (!SEED.albumReady) return Promise.resolve({ data: null, error: { code: "PGRST202", message: "Could not find the function public." + fn } });
        DB.pushSubs = DB.pushSubs || {};
        if (fn === "push_subscribe") { DB.pushSubs[args.p_endpoint] = args.p_prefs || {}; window.__E2E.pushSubs = DB.pushSubs; return Promise.resolve({ data: true, error: null }); }
        if (fn === "push_unsubscribe") { delete DB.pushSubs[args.p_endpoint]; return Promise.resolve({ data: null, error: null }); }
        if (fn === "push_mine") return Promise.resolve({ data: DB.pushSubs[args.p_endpoint] || null, error: null });
        return Promise.resolve({ data: null, error: null });
      }
      if (fn === "toto_reply_left") {
        if (!SEED.albumReady || SEED.albumVersion < 7 || SEED.replyLimit === false) {
          return Promise.resolve({ data: null, error: { code: "PGRST202", message: "Could not find the function public.toto_reply_left without parameters in the schema cache" } });
        }
        return Promise.resolve({ data: 5, error: null });
      }
      if (fn === "album_features" || fn === "invite_info" || fn === "revoke_invite" || fn === "family_role_info") {
        if (!SEED.albumReady) {
          return Promise.resolve({ data: null, error: { code: "PGRST202", message: "Could not find the function public." + fn + " without parameters in the schema cache" } });
        }
        if (fn === "album_features") return Promise.resolve({ data: { version: SEED.albumVersion }, error: null });
        if (fn === "family_role_info") return Promise.resolve({ data: { owner: !!SEED.owner }, error: null });
        if (fn === "invite_info") return Promise.resolve({ data: SEED.role === "admin" ? { code: FAM.invite_code, expires_at: FAM.invite_expires_at } : null, error: null });
        if (fn === "revoke_invite") { FAM.invite_code = null; FAM.invite_expires_at = null; return Promise.resolve({ data: null, error: null }); }
      }
      if (fn === "reset_invite_code") {
        var days = (args && args.p_days) || 7;
        FAM.invite_code = "NEW" + days + "DY";
        FAM.invite_expires_at = SEED.albumReady ? new Date(now + days * 86400000).toISOString() : null;
        return Promise.resolve({ data: FAM.invite_code, error: null });
      }
      // 보안 수정으로 생기는 함수들 — 적용 전이면 PostgREST 가 PGRST202 로 답한다
      if (fn === "invite_code_exists" || fn === "can_read_media_path") {
        if (!SEED.migrated) {
          return Promise.resolve({
            data: null,
            error: { code: "PGRST202", message: "Could not find the function public." + fn + " in the schema cache" },
          });
        }
        if (fn === "can_read_media_path") return Promise.resolve({ data: true, error: null });
      }
      if (fn === "invite_code_exists") return Promise.resolve({ data: String((args || {}).p_code) === "AB3K9Z", error: null });
      if (fn === "toggle_like") {   // 진짜 함수처럼 넣고/빼고 새 liked_by 를 돌려준다
        var lm = MEDIA.find(function (m) { return m.id === (args || {}).p_media; });
        if (!lm) return Promise.resolve({ data: [UID], error: null });
        var lb = (lm.liked_by || []).slice();
        lm.liked_by = lb.indexOf(UID) >= 0 ? lb.filter(function (x) { return x !== UID; }) : lb.concat([UID]);
        return Promise.resolve({ data: lm.liked_by.slice(), error: null });
      }
      return Promise.resolve({ data: true, error: null });
    },
    /* 🍼 Edge Function (toto-reply). 진짜 함수처럼 편지 data 에 답장을 합친다 */
    functions: { invoke: function (name, opt) {
      var body = (opt && opt.body) || {};
      window.__E2E.calls.push({ op: "invoke", fn: name, args: body });
      if (name === "toto-push") {
        if (SEED.push === "nokey") return Promise.resolve({ data: null, error: { message: "Edge Function returned a non-2xx status code",
          context: { json: function () { return Promise.resolve({ error: "no_key", message: "VAPID 비밀값이 없어요" }); } } } });
        if (SEED.push !== "ok") return Promise.resolve({ data: null, error: { message: "Failed to send a request to the Edge Function" } });
        if (body.op === "key") return Promise.resolve({ data: { key: "BPx8Ck0Hfb0yzlXEd-0aWTH1kjOFYP9bFUSzAhJOnFJ4oB3Zuo8YRS1G9Pq14l0hDRXm5n0sGjJ3hpQqNd8dGM8" }, error: null });
        return Promise.resolve({ data: { sent: 1, failed: 0, gone: 0, total: 1 }, error: null });
      }
      var fb = (DB.families[0] && DB.families[0].baby) || {};
      if (SEED.totoReply === "off" || (fb.autoReply === false && !body.force)) return Promise.resolve({ data: { skipped: "off" }, error: null });
      if (SEED.totoReply === "limit") return Promise.resolve({ data: null, error: { message: "Edge Function returned a non-2xx status code",
        context: { json: function () { return Promise.resolve({ error: "limit", message: "오늘 또또 답장은 5번까지예요. 내일 다시 해 주세요." }); } } } });
      if (SEED.totoReply !== "ok") return Promise.resolve({ data: null, error: { message: "Failed to send a request to the Edge Function" } });
      var row = DB.records.filter(function (x) { return x.id === body.letterId; })[0];
      if (!row) return Promise.resolve({ data: null, error: { message: "편지를 찾을 수 없어요" } });
      if (row.data && row.data.reply && !body.force) return Promise.resolve({ data: { skipped: "has_reply" }, error: null });
      var rep = { reply: body.force ? "(방긋) 아빠 또 왔다 🍼" : "(꼼지락꼼지락) 응애… 🍼", replyBy: "또또",
        replyAt: new Date().toISOString(), replyAuto: true, replyStage: "newborn", left: 3 };
      row.data = Object.assign({}, row.data, rep);
      return Promise.resolve({ data: rep, error: null });
    } },
    channel: function () { return { on: function () { return this; }, subscribe: function () { return this; } }; },
    removeChannel: function () {},
    storage: { from: function () { return {
      createSignedUrls: function (ps) {
        return Promise.resolve({ data: ps.map(function (p) { return { path: p, signedUrl: PATH[p] || "" }; }), error: null });
      },
      upload: function (p, f) {
        var o = arguments[2];
        window.__E2E.uploadN = (window.__E2E.uploadN || 0) + 1;
        window.__E2E.calls.push({ op: "upload", path: p, size: f && f.size, type: o && o.contentType, n: window.__E2E.uploadN });
        // 실패 흉내: window.__E2E.failUpload = [N, …] 번째 업로드가 실패한다
        if ((window.__E2E.failUpload || []).indexOf(window.__E2E.uploadN) >= 0) return Promise.resolve({ data: null, error: { message: "Failed to fetch" } });
        if (/\\/letters\\//.test(p)) PATH[p] = URL.createObjectURL(window.__E2E.badUpload ? new Blob(["x"]) : f);   // 💌 올린 편지 사진은 다시 받을 수 있다
        return Promise.resolve({ data: { path: p }, error: null });
      },
      remove: function (ps) { window.__E2E.calls.push({ op: "removeFiles", paths: ps }); return Promise.resolve({ error: null }); }
    }; } }
  }; } };

  window.SUPABASE_URL = "https://cuxcxzqfcnofmuusxsvo.supabase.co";
  window.SUPABASE_ANON_KEY = "sb_publishable_E2ETESTKEY123456";
  window.MEDIA_BUCKET = "family-media";
})();
`;
}
