/* 또또 아기수첩 · app.html 의 JSX 를 미리 컴파일한 것입니다.
   tools/build-app-bundle.mjs 가 만듭니다 — 손으로 고치지 마세요.
   원본은 app.html 안의 id="toto-source" 스크립트입니다. */
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* global React, ReactDOM, Recharts, BABY_DEFAULTS */
const {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  createContext,
  useContext
} = React;
/* ── 차트 라이브러리(Recharts 487kB)는 차트가 처음 그려질 때만 받는다 ──────
   첫 로딩 때 받는 외부 파일 중 가장 큰데, 출산 전 홈은 차트를 하나도 안
   그리고 출산 뒤에도 기록 탭 몇 개와 통계 모달에서만 쓴다.
    Recharts 는 '자식의 타입' 으로 축·막대·선을 알아본다. 그래서 자식 자리
   (XAxis 등)는 표시만 하는 빈 컴포넌트로 두고, 차트 프록시가 그릴 때 그
   표시를 진짜 타입으로 바꿔 넘긴다. 호출부는 한 줄도 안 바뀐다. */
const RECHARTS_SRC = "https://unpkg.com/recharts@2.12.7/umd/Recharts.js";
let rechartsLoading = null;
const loadRecharts = () => rechartsLoading || (rechartsLoading = new Promise(resolve => {
  if (window.Recharts) return resolve(window.Recharts);
  const el = document.createElement("script");
  el.crossOrigin = "anonymous";
  el.src = RECHARTS_SRC;
  el.onload = () => resolve(window.Recharts || null);
  el.onerror = () => resolve(null);
  document.head.appendChild(el);
}));
// { rc: 라이브러리 | null, failed: 받다가 실패했는지 }
const useRecharts = () => {
  const [st, setSt] = useState(() => ({
    rc: window.Recharts || null,
    failed: false
  }));
  useEffect(() => {
    if (st.rc) return;
    let alive = true;
    loadRecharts().then(rc => {
      if (alive) setSt({
        rc,
        failed: !rc
      });
    });
    return () => {
      alive = false;
    };
  }, []);
  return st;
};
const ChartFallback = () => /*#__PURE__*/React.createElement("div", {
  style: {
    width: "100%",
    height: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "#94a3b8",
    fontSize: 12
  }
}, "\uCC28\uD2B8\uB97C \uBD88\uB7EC\uC624\uC9C0 \uBABB\uD588\uC5B4\uC694 (\uC778\uD130\uB137 \uC5F0\uACB0 \uD655\uC778)");
const ChartLoading = () => /*#__PURE__*/React.createElement("div", {
  role: "status",
  "aria-live": "polite",
  style: {
    width: "100%",
    height: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "#94a3b8",
    fontSize: 12
  }
}, "\uCC28\uD2B8 \uC900\uBE44 \uC911\u2026");
/* 자식 자리 표시. 직접 그려질 일은 없다 — 차트 프록시가 진짜 타입으로 바꾼다. */
const rcPart = name => {
  const P = () => null;
  P.__rc = name;
  P.displayName = name;
  return P;
};
const XAxis = rcPart("XAxis"),
  YAxis = rcPart("YAxis"),
  Bar = rcPart("Bar"),
  Line = rcPart("Line");
const CartesianGrid = rcPart("CartesianGrid"),
  Tooltip = rcPart("Tooltip"),
  Legend = rcPart("Legend");
const ReferenceLine = rcPart("ReferenceLine"),
  ReferenceArea = rcPart("ReferenceArea");
const realizeParts = (rc, children) => React.Children.map(children, c => {
  if (!c || !c.type || !c.type.__rc) return c;
  const Real = rc[c.type.__rc];
  return Real ? React.createElement(Real, {
    ...c.props,
    key: c.key
  }) : null;
});
const chartProxy = name => {
  const Proxy = props => {
    const {
      rc,
      failed
    } = useRecharts();
    if (failed) return /*#__PURE__*/React.createElement(ChartFallback, null);
    if (!rc) return /*#__PURE__*/React.createElement(ChartLoading, null);
    const Real = rc[name];
    if (!Real) return /*#__PURE__*/React.createElement(ChartFallback, null);
    return /*#__PURE__*/React.createElement(Real, props, realizeParts(rc, props.children));
  };
  Proxy.displayName = name;
  return Proxy;
};
const BarChart = chartProxy("BarChart");
const LineChart = chartProxy("LineChart");
/* 크기를 재서 자식 차트에 width/height 를 넣어주는 컨테이너.
   라이브러리가 아직 없으면 같은 크기의 상자만 두어 자리가 흔들리지 않게 한다. */
const ResponsiveContainer = props => {
  const {
    rc
  } = useRecharts();
  if (!rc || !rc.ResponsiveContainer) return /*#__PURE__*/React.createElement("div", {
    style: {
      width: "100%",
      height: "100%"
    }
  }, props.children);
  const Real = rc.ResponsiveContainer;
  return /*#__PURE__*/React.createElement(Real, props);
};

/* ========================================================================
   0. 유틸리티 & 상수
   ======================================================================== */

// Firebase 설정이 플레이스홀더 그대로인지 확인
const isFirebaseConfigured = () => sbReady;

/* 오류 문구는 vendor/toto-core.js 의 errMsg 가 담당한다.
   예전 표는 Firebase 오류코드(e.code)로 찾게 되어 있었는데, Supabase 로
   옮긴 뒤로는 e.code 를 아무도 넣지 않아 한 번도 맞지 않았다. 그래서
   "Invalid login credentials" 같은 영어가 가족 화면에 그대로 떴다. */

/* 등급 이름과 메달도 vendor/toto-core.js 한 벌만 쓴다.
   메달 숫자는 NaN 이 저장될 수 있던 자리라 테스트로 고정했다. */

/* 날짜·시간·오류문구는 src/ 에 한 벌만 둔다 (vendor/toto-core.js).
   예전에는 여기에 사본이 또 있어서, 테스트를 고쳐도 가족이 보는 화면은
   그대로였다. 이제 같은 코드가 돌아간다.
    함께 고쳐진 것들
   · 나이 계산이 자정 기준이 되어, 오후에 보면 하루 틀어지던 문제가 없다
   · ymd 가 값이 없을 때 '오늘' 이 아니라 빈 문자열을 준다
     (날짜 없는 기록이 오늘 칸에 섞이지 않는다)
   · hm 이 24시간을 넘는 값을 잘라낸다
   · 망가진 날짜에 'Invalid Date' 가 찍히지 않는다 */
const {
  toDate,
  fmtTime,
  fmtDate,
  fmtDateTime,
  fmtDot,
  ymd,
  isSameDay,
  pad2,
  toLocalInput,
  fromLocalInput,
  ago,
  hm,
  babyAge: coreBabyAge,
  dday: coreDday,
  isValidHm,
  birthMoment,
  sinceBirth,
  errMsg,
  diagnoseConfig,
  inspectBackup,
  verifyBackup,
  SV,
  isSV,
  applySV,
  isoOf,
  MAPPERS,
  FIELD_COL,
  ROLE_TO_DB,
  ROLE_FROM_DB,
  canSeePhoto,
  canSeeLetter,
  likeCountOf,
  likedByMe,
  MEDALS,
  medalStats,
  earnedMedals,
  newMedals,
  accessSummary,
  timeAgo,
  milestoneNow,
  dayCount,
  tempStage,
  fhrCheck,
  crlGuide,
  roleLabel,
  createDbHealth,
  isAuthExpired,
  daysOld,
  ageTag,
  stampText,
  photoDay,
  groupByDay,
  monthGrid,
  shiftMonth,
  WEEKDAYS_KO,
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
  dayTitle,
  daySections,
  escapeHtml,
  safeImgSrc,
  maskEmail
} = window.TotoCore;
/* 앨범 1차 규칙 (역할·공개범위·크기 제한·태그·초대) — src/lib/album.ts */
const AL = window.TotoCore.Album;

// 화면에 표시할 빌드 버전 — 폰이 최신인지 바로 확인할 수 있게
const APP_VERSION = "v9.5";

/* ========================================================================
   1. Supabase 초기화 + Firestore 호환 계층
   ------------------------------------------------------------------------
   기존 육아수첩 코드는 Firestore 문법(COL.records().doc(id).update(...))으로
   쓰여 있습니다. 그 4천 줄을 그대로 살리기 위해, 같은 모양의 API를
   Supabase 위에 올렸습니다. 아래 계층만 Supabase를 알고 나머지는 모릅니다.
      records  →  public.records (공통 컬럼 + data jsonb)
     photos   →  public.media   (원본은 Storage, 행에는 경로만)
     users    →  public.profiles
     settings →  public.settings (단일 행 'baby')
     users/{uid}/savedPhotos → public.saved_photos
   ======================================================================== */
const SB_URL = (window.SUPABASE_URL || "").trim();
const SB_KEY = (window.SUPABASE_ANON_KEY || "").trim();
const BUCKET = window.MEDIA_BUCKET || "family-media";
/* 예전 검사는 "주소가 https 로 시작하고 키가 주소가 아니면 통과" 였다.
   service_role(비밀) 키를 넣어도 통과했다. 이제 vendor/toto-core.js 의
   diagnoseConfig 가 무엇이 잘못됐는지 짚어준다. */
const CFG_PROBLEM = diagnoseConfig(SB_URL, SB_KEY);
const sbReady = CFG_PROBLEM === null;
const sb = sbReady ? window.supabase.createClient(SB_URL, SB_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false
  }
}) : null;

/* 📊 Supabase 전송량 추정 — 저장소에서 받은 파일 크기를 모아 1분마다(또는 앱을 내릴 때) DB 에 더한다.
   썸네일·미리보기는 서비스워커가 실제 크기를 알려 주고(캐시 적중은 0), 원본·영상은 여기서 센다.
   usage_add 가 없으면(006 13장 전) 조용히 멈춘다. 추정치라 틀려도 앱 동작엔 영향 없다. */
const EG = window.TotoCore.Egress;
const egressMeter = (() => {
  let pending = 0,
    dead = false,
    started = false,
    busy = false;
  const known = new Map(); // 저장 경로 → 올릴 때 잰 크기
  const add = n => {
    if (!dead && n > 0 && Number.isFinite(n)) pending += n;
  };
  const flush = async () => {
    if (dead || busy || pending < 1 || !sb) return;
    const n = Math.round(pending);
    pending = 0;
    busy = true;
    try {
      const {
        error
      } = await sb.rpc("usage_add", {
        p_bytes: n
      });
      if (error) {
        if (/PGRST202|42883|Could not find|does not exist/i.test(`${error.code} ${error.message}`)) dead = true;else pending += n;
      }
    } catch (e) {
      pending += n;
    }
    busy = false;
  };
  const swOn = () => !!(navigator.serviceWorker && navigator.serviceWorker.controller);
  const start = () => {
    if (started || !sb) return;
    started = true;
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener("message", ev => {
      const d = ev.data;
      if (d && d.type === "toto-egress") add(Number(d.bytes) || 0);
      // 📣 알림을 눌렀는데 창을 옮기지 못했을 때 — 서비스워커가 갈 곳을 알려 준다
      if (d && d.type === "toto-nav" && typeof d.hash === "string" && d.hash.startsWith("#/")) location.hash = d.hash;
    });
    try {
      new PerformanceObserver(list => {
        for (const en of list.getEntries()) {
          const c = EG.classifyStorageUrl(en.name);
          if (!c || en.deliveryType === "cache") continue;
          if (c.kind !== "original" && swOn()) continue; // 서비스워커가 센다
          add(en.encodedBodySize > 0 ? en.encodedBodySize : EG.estimateBytes(c.kind, known.get(c.path)));
        }
      }).observe({
        type: "resource",
        buffered: true
      });
    } catch (e) {/* 오래된 브라우저 */}
    setInterval(flush, 60000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
    });
  };
  return {
    start,
    add,
    flush,
    remember: (path, bytes) => {
      if (path && bytes > 0) known.set(path, bytes);
    }
  };
})();
window.__totoEgress = egressMeter; // E2E·디버그용

/* 쓰기 지시(FieldValue 흉내)와 날짜 변환은 vendor/toto-core.js 한 벌만 쓴다.
   모든 쓰기가 지나가는 길목인데 여기 사본은 테스트가 없었다.
   옮기면서 고쳐진 것: toDate() 가 Date 를 안 돌려주는 값이 오면
   예전 사본은 그 자리에서 죽었다. 이제 null 로 넘어간다. */

/* DB 행 ↔ 화면 객체 변환도 vendor/toto-core.js 한 벌만 쓴다.
   모든 읽기·쓰기가 이 표를 지나간다. 컬럼 이름 하나만 틀려도 기록이
   조용히 비어서 저장되는데, 여기 사본은 테스트가 없었다. */

/* DB 접근 계층도 vendor/toto-core.js 한 벌만 쓴다.
   Firestore 문법(COL.records().where(...).onSnapshot(...))을 Supabase 위에
   흉내내는 계층으로, 모든 읽기·쓰기·실시간 구독이 여기를 지나간다.
   Supabase 클라이언트를 인자로 받게 만들어 가짜 클라이언트로 검증했다.
    옮기면서 고쳐진 것
   · 변경이 몰아칠 때(사진 여러 장 업로드) 바뀐 횟수만큼 전부 다시 읽어
     화면이 여러 번 깜빡였다. 이제 묶어서 한 번만 읽는다.
   · where 에 "==" 이 아닌 조건을 주면 조용히 등호로 바꿔 엉뚱한 결과를
     냈다. 이제 그 자리에서 알려준다.
   · 없는 하위 컬렉션에 null 을 돌려줘서 "null 의 doc" 이라는 엉뚱한
     오류로 터졌다. 이제 무엇이 잘못인지 말해준다.
   · 조회가 예외를 던지면 아무 일도 일어나지 않았다. 이제 오류로 알린다. */
const store = window.TotoCore.createStore(sb);
const COL = store.COL;
const loadFamily = store.loadFamily;

/* ── Firebase Auth 호환 계층 ─────────────────────────────────────────── */
const mapUser = u => u ? {
  uid: u.id,
  email: u.email
} : null;
const auth = {
  onAuthStateChanged: cb => {
    let fired = false;
    sb.auth.getSession().then(({
      data
    }) => {
      if (!fired) {
        fired = true;
        cb(mapUser(data.session && data.session.user));
      }
    });
    const {
      data: sub
    } = sb.auth.onAuthStateChange((_e, sess) => {
      fired = true;
      cb(mapUser(sess && sess.user));
    });
    return () => {
      try {
        sub.subscription.unsubscribe();
      } catch (e) {}
    };
  },
  signInWithEmailAndPassword: async (email, password) => {
    const {
      data,
      error
    } = await sb.auth.signInWithPassword({
      email: String(email).trim(),
      password
    });
    if (error) throw error;
    return {
      user: mapUser(data.user)
    };
  },
  createUserWithEmailAndPassword: async (email, password, meta) => {
    const {
      data,
      error
    } = await sb.auth.signUp({
      email: String(email).trim(),
      password,
      options: meta ? {
        data: meta
      } : undefined
    });
    if (error) throw error;
    if (!data.user) throw new Error("가입은 됐지만 사용자 정보를 받지 못했어요.");
    return {
      user: mapUser(data.user),
      needsConfirm: !data.session
    };
  },
  sendPasswordResetEmail: async email => {
    const {
      error
    } = await sb.auth.resetPasswordForEmail(String(email).trim(), {
      redirectTo: location.origin + location.pathname
    });
    if (error) throw error;
  },
  signOut: () => sb.auth.signOut()
};

/* ── 비밀번호 재설정 링크로 돌아온 경우 ───────────────────────────────
   메일의 링크를 누르면 Supabase 가 앱 주소 뒤에 #access_token=…&type=recovery
   를 붙여 돌려보낸다. 이 앱은 주소 조각(#/records 등)을 화면 이동에 쓰므로
   supabase-js 의 자동 감지(detectSessionInUrl)를 끄고 여기서 직접 읽는다.
   읽자마자 조각을 지워 토큰이 주소창·방문기록에 남지 않게 한다.
   (대시보드의 Site URL / Redirect URLs 에 앱 주소가 있어야 여기로 온다 —
    없으면 localhost 로 보낸다. supabase/README.md 참고) */
/* 📱 앱 높이 (v9.1) — 아이폰 홈 화면 앱에서 100dvh 가 실제 화면보다 작게 잡혀
   하단 메뉴 밑이 비고 본문이 안 내려가는 일이 있다(키보드를 닫은 뒤·앱을 다시 열 때).
   실제 창 높이(innerHeight)를 --app-h 로 넣고, 바뀔 만한 때마다 다시 잰다. */
(() => {
  const set = () => {
    const h = Math.round(window.innerHeight || 0);
    if (h > 200) document.documentElement.style.setProperty("--app-h", h + "px");
  };
  const later = () => {
    set();
    setTimeout(set, 120);
    setTimeout(set, 500);
  };
  set();
  window.addEventListener("resize", set);
  window.addEventListener("orientationchange", later);
  window.addEventListener("pageshow", later);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) later();
  });
  // 키보드를 닫으면 아이폰이 문서를 밀어 올린 채로 두는 일이 있어 제자리로
  document.addEventListener("focusout", () => setTimeout(() => {
    const el = document.activeElement;
    if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
    if (window.scrollY) window.scrollTo(0, 0);
    set();
  }, 150));
})();
const recoveryFromUrl = (() => {
  try {
    const raw = (location.hash || "").replace(/^#\/?/, "");
    if (!/access_token=|error=/.test(raw)) return null;
    const hp = new URLSearchParams(raw);
    if (hp.get("error")) return {
      kind: "error",
      message: hp.get("error_description") || hp.get("error_code") || hp.get("error")
    };
    if (hp.get("access_token") && hp.get("type") === "recovery") {
      return {
        kind: "token",
        access_token: hp.get("access_token"),
        refresh_token: hp.get("refresh_token") || ""
      };
    }
    return null;
  } catch (e) {
    return null;
  }
})();
if (recoveryFromUrl) history.replaceState(null, "", location.pathname + location.search + "#/more");

/* 초대 링크(앱 주소?invite=CODE)로 들어왔으면 코드를 기억하고 주소에서 지운다.
   모양(영문 대문자·숫자 4~12자)이 맞을 때만 쓴다. 가입 화면이 이 값을 채운다. */
const inviteFromUrl = (() => {
  try {
    if (!/[?&]invite=/.test(location.search)) return null;
    const code = AL.inviteFromSearch(location.search);
    history.replaceState(null, "", location.pathname + AL.stripInvite(location.search) + location.hash);
    return code;
  } catch (e) {
    return null;
  }
})();

/* 예전 버전이 localStorage 에 평문으로 남긴 비밀번호를 제거한다.
   (앱을 열 때마다 확인해서, 구버전을 쓰다 온 기기도 즉시 정리되게 한다) */
const purgeLegacyCredentials = () => {
  try {
    ["baby-cred", "baby-remember", "baby-skip-autologin"].forEach(k => localStorage.removeItem(k));
  } catch (e) {/* 저장소를 못 쓰는 환경이면 무시 */}
};
purgeLegacyCredentials();

/* 사진 주소(서명 URL) 캐시와 파일 지우기도 vendor/toto-core.js 한 벌만 쓴다.
    옮기면서 고쳐진 것
   · 사진을 지운 뒤에도 캐시에 남은 주소로 계속 보일 수 있었다.
     이제 지울 때 주소도 함께 버린다.
   · 백업 중 서명 URL 이 만료되면 그 사진은 그냥 실패했다. 사진이 많으면
     뒤쪽이 통째로 빠질 수 있었다. 이제 한 번 다시 받아 재시도한다. */
const photoStore = window.TotoCore.createStorage(sb, BUCKET);
const {
  signPaths,
  signOne,
  fetchSigned,
  removeFiles: removeStorage
} = photoStore;
const TS = () => SV.serverTimestamp();

/* ── DB 연결 상태 ────────────────────────────────────────────────────
   조회가 실패하면(오프라인·로그인 만료·서버 오류) 예전에는 조용히 빈
   목록을 넣어서 모든 화면이 "아직 기록이 없어요" 라고 했다. 가족이
   "기록이 사라졌나" 하고 놀랄 수 있는 문구다. 이제 구독 훅들이 여기에
   알리고, 배너 하나가 "연결하지 못했어요 · 다시 시도" 를 띄운다. */
const dbHealth = createDbHealth();
const useDbHealth = () => React.useSyncExternalStore(dbHealth.subscribe, dbHealth.get);
/* 구독 훅용: 성공/실패를 알리고, 다시 시도 tick 을 돌려준다.
   unmount 되면 실패 목록에서 빠져 배너가 남지 않는다. */
const useDbWatch = key => {
  const {
    tick
  } = useDbHealth();
  useEffect(() => () => dbHealth.forget(key), [key]);
  return {
    tick,
    ok: () => dbHealth.ok(key),
    fail: e => {
      console.error(key, e);
      dbHealth.fail(key, e);
    }
  };
};
/* 오프라인 ↔ 온라인. 연결되면 자동으로 다시 조회한다. */
const useOnline = () => {
  const [on, setOn] = useState(typeof navigator === "undefined" || navigator.onLine !== false);
  useEffect(() => {
    const up = () => {
      setOn(true);
      dbHealth.retry();
    };
    const down = () => setOn(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  return on;
};

/* ── 앨범 1차가 DB 에 있나 (album_features RPC = 006 마이그레이션) ─────────
   있을 때만 새 공개 범위(👪 부모만)·태그·영상 길이·초대 만료를 쓴다. 없으면
   예전과 똑같이 동작한다 — 운영 DB 는 사람이 SQL 을 붙여넣을 때만 바뀐다.
   한 번 묻고 기억한다. DB 수정 카드는 refresh 로 다시 묻는다. */
const albumFeat = (() => {
  let ready = false,
    ver = 0,
    asked = null;
  const subs = new Set();
  const set = v => {
    if (v !== ver) {
      ver = v;
      ready = v > 0;
      subs.forEach(f => f());
    }
  };
  const probe = (refresh = false) => {
    if (!sb) return Promise.resolve(false);
    if (asked && !refresh) return asked;
    asked = Promise.resolve().then(() => sb.rpc("album_features")).then(res => AL.albumVersionFrom(res), () => 0).then(v => {
      set(v);
      return v > 0;
    });
    return asked;
  };
  return {
    probe,
    get: () => ready,
    ver: () => ver,
    subscribe: f => {
      subs.add(f);
      return () => subs.delete(f);
    }
  };
})();
const useAlbumReady = () => {
  const v = React.useSyncExternalStore(albumFeat.subscribe, albumFeat.get);
  useEffect(() => {
    albumFeat.probe();
  }, []);
  return v;
};
/* 관람자 사진 올리기 → 관리자 승인 (006 9장, album_features version 7) */
const usePendingReady = () => {
  const v = React.useSyncExternalStore(albumFeat.subscribe, albumFeat.ver);
  useEffect(() => {
    albumFeat.probe();
  }, []);
  return v >= AL.PENDING_VERSION;
};
/* 관리자에게 '승인 기다리는 사진 N장' — 사진 목록이 바뀌면 다시 센다 */
const usePendingCount = photos => {
  const {
    isAdmin
  } = useAuth();
  const ok = usePendingReady();
  return useMemo(() => isAdmin && ok && photos ? photos.filter(p => p.vis === "pending").length : 0, [isAdmin, ok, photos]);
};
/* 부모(엄마·아빠 = admin·parent)인가. 화면은 예전 등급 이름을 쓰므로 판단은 src 한 벌 */
const useIsParent = () => {
  const {
    profile,
    isAdmin
  } = useAuth();
  return AL.isParent(profile, isAdmin);
};
const signOutApp = async () => {
  purgeLegacyCredentials();
  photoStore.clearSignedUrlCache(); // 다음 사람에게 남의 사진이 보이지 않게
  // 서비스워커가 담아 둔 썸네일·미리보기도 지운다 (sw.js THUMBS)
  // 로그아웃을 기다리게 하지 않는다 — 지우기는 뒤에서 끝난다
  try {
    if (window.caches) caches.delete("toto-thumbs-v1").catch(() => {});
  } catch (e) {/* 무시 */}
  store.resetFamilyId(); // 다음 사람이 남의 가족 폴더에 올리지 않게
  return sb.auth.signOut();
};

/* ========================================================================
   2. 공용 UI 컴포넌트
   ======================================================================== */
const Spinner = ({
  label
}) => /*#__PURE__*/React.createElement("div", {
  className: "flex flex-col items-center justify-center gap-3 py-10",
  role: "status",
  "aria-live": "polite"
}, /*#__PURE__*/React.createElement("div", {
  className: "w-9 h-9 border-[3px] border-teal-400 border-t-transparent rounded-full animate-spin",
  "aria-hidden": "true"
}), label && /*#__PURE__*/React.createElement("p", {
  className: "text-sm text-slate-500 dark:text-slate-400"
}, label));
const Card = ({
  children,
  className = ""
}) => /*#__PURE__*/React.createElement("div", {
  className: `bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 ${className}`
}, children);
const Btn = ({
  children,
  onClick,
  variant = "primary",
  className = "",
  type = "button",
  disabled,
  ...rest
}) => {
  const styles = {
    primary: "bg-teal-500 hover:bg-teal-600 text-white",
    lavender: "bg-violet-400 hover:bg-violet-500 text-white",
    ghost: "bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600",
    danger: "bg-rose-500 hover:bg-rose-600 text-white"
  };
  return /*#__PURE__*/React.createElement("button", _extends({
    type: type,
    onClick: onClick,
    disabled: disabled,
    className: `rounded-xl font-medium px-4 py-3 text-base transition active:scale-[.98] disabled:opacity-50 disabled:active:scale-100 ${styles[variant]} ${className}`
  }, rest), children);
};

// 토스트 알림
const ToastCtx = createContext(null);
const useToast = () => useContext(ToastCtx);
const ToastProvider = ({
  children
}) => {
  const [toasts, setToasts] = useState([]);
  /* push("저장했어요", "success")
     push("기저귀 기록 추가", "success", { undo: () => 지우기 })
       → 8초 동안 "실행취소" 버튼이 함께 뜬다.
         한 손으로 쓰다가 잘못 눌렀을 때 되돌릴 수 있게. */
  const push = useCallback((msg, type = "info", opts = {}) => {
    const id = Date.now() + Math.random();
    const ms = opts.ms || (opts.undo ? 8000 : 3200);
    const drop = () => setToasts(t => t.filter(x => x.id !== id));
    // 같은 글이 이미 떠 있으면 쌓지 않고 바꿔 단다 (여러 번 눌러도 한 줄) · 한 번에 3개까지
    setToasts(t => [...t.filter(x => !(x.msg === msg && x.type === type && !x.undo)), {
      id,
      msg,
      type,
      undo: opts.undo,
      drop
    }].slice(-3));
    setTimeout(drop, ms);
  }, []);
  return /*#__PURE__*/React.createElement(ToastCtx.Provider, {
    value: push
  }, children, /*#__PURE__*/React.createElement(Portal, null, /*#__PURE__*/React.createElement("div", {
    className: "fixed left-1/2 -translate-x-1/2 z-[120] flex flex-col gap-2 w-[92%] max-w-[400px]",
    style: {
      top: "calc(env(safe-area-inset-top) + 1rem)"
    },
    "aria-live": "assertive"
  }, toasts.map(t => /*#__PURE__*/React.createElement("div", {
    key: t.id,
    role: "alert",
    className: `fade-in flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm text-white ${t.type === "error" ? "bg-rose-500" : t.type === "success" ? "bg-teal-500" : "bg-slate-700"}`
  }, /*#__PURE__*/React.createElement("span", {
    className: "flex-1 min-w-0"
  }, t.msg), t.undo && /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => {
      t.drop();
      try {
        t.undo();
      } catch (e) {
        console.error(e);
      }
    },
    className: "shrink-0 -my-1 px-3 py-2 rounded-lg bg-white/25 font-bold whitespace-nowrap"
  }, "\uC2E4\uD589\uCDE8\uC18C"))))));
};

// 라벨 + 입력 묶음
const Field = ({
  label,
  children
}) => /*#__PURE__*/React.createElement("label", {
  className: "block"
}, /*#__PURE__*/React.createElement("span", {
  className: "block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1.5"
}, label), children);
const inputCls = "w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white px-3.5 py-3 text-base focus:outline-none focus:ring-2 focus:ring-teal-400";

// 기록 시간 입력 (기본=지금, 직접 수정 가능)
const DateTimeField = ({
  value,
  onChange,
  label = "기록 시간"
}) => /*#__PURE__*/React.createElement(Field, {
  label: label
}, /*#__PURE__*/React.createElement("div", {
  className: "flex gap-2"
}, /*#__PURE__*/React.createElement("input", {
  className: inputCls,
  type: "datetime-local",
  value: value,
  onChange: e => onChange(e.target.value),
  "aria-label": label
}), /*#__PURE__*/React.createElement("button", {
  type: "button",
  onClick: () => onChange(toLocalInput(new Date())),
  className: "whitespace-nowrap px-3 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-sm"
}, "\uC9C0\uAE08")));

// 선택 칩 그룹 (큰 버튼, 한 손 조작)
const ChipGroup = ({
  options,
  value,
  onChange,
  label
}) => /*#__PURE__*/React.createElement("div", {
  role: "radiogroup",
  "aria-label": label
}, label && /*#__PURE__*/React.createElement("span", {
  className: "block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1.5"
}, label), /*#__PURE__*/React.createElement("div", {
  className: "flex flex-wrap gap-2"
}, options.map(o => {
  const active = value === o.value;
  return /*#__PURE__*/React.createElement("button", {
    key: o.value,
    type: "button",
    role: "radio",
    "aria-checked": active,
    onClick: () => onChange(o.value),
    className: `px-4 min-h-[44px] rounded-full text-sm font-medium border transition ${active ? "bg-teal-500 border-teal-500 text-white" : "bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300"}`
  }, o.label);
})));

// 전체화면 오버레이를 body 최상위로 띄움(내부 스크롤 컨테이너에 갇히는 iOS 버그 회피)
const Portal = ({
  children
}) => ReactDOM.createPortal ? ReactDOM.createPortal(children, document.body) : children;

// 모달 셸
/* 초점이 모달 안에 머물게 한다.
   · 열면 모달 안 첫 요소로 초점을 옮긴다 (스크린리더가 제목부터 읽는다)
   · Tab 이 모달 밖으로 새지 않는다
   · 닫으면 열기 전에 보던 버튼으로 초점을 되돌린다 */
const useFocusTrap = (open, onClose) => {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement;
    const SEL = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
    /* 숨겨진 요소인지 — 레이아웃을 보지 않고 속성과 계산된 스타일만 본다.
       예전에는 offsetParent 가 null 인지로 판단했는데, position: fixed 인
       요소는 브라우저가 offsetParent 를 null 로 주므로 보이는 버튼을 초점
       순서에서 빼 버릴 수 있었다. display 는 물려받지 않아 조상까지 올라간다. */
    const hidden = el => {
      if (el.hasAttribute("hidden") || el.getAttribute("aria-hidden") === "true") return true;
      for (let n = el; n; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (cs.display === "none" || cs.visibility === "hidden") return true;
      }
      return false;
    };
    const focusables = () => {
      const box = ref.current;
      return Array.from(box ? box.querySelectorAll(SEL) : []).filter(el => el === document.activeElement || !hidden(el));
    };
    const t = setTimeout(() => {
      const f = focusables();
      const target = f[0] || ref.current;
      if (target && target.focus) target.focus({
        preventScroll: true
      });
    }, 60);
    const onKey = e => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab") return;
      const f = focusables();
      if (!f.length) {
        e.preventDefault();
        return;
      }
      const first = f[0],
        last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    document.body.style.overflow = "hidden";
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = "";
      // 열기 전 버튼이 사라졌을 수도 있으니 조용히 넘어간다
      if (prev && prev.focus) {
        try {
          prev.focus({
            preventScroll: true
          });
        } catch (e) {/* 무시 */}
      }
    };
  }, [open]);
  return ref;
};
const Modal = ({
  open,
  onClose,
  children,
  title,
  full
}) => {
  const boxRef = useFocusTrap(open, onClose);
  if (!open) return null;
  return /*#__PURE__*/React.createElement(Portal, null, /*#__PURE__*/React.createElement("div", {
    className: "fixed inset-0 z-[100] bg-black/60 flex items-end sm:items-center justify-center fade-in",
    onClick: onClose
  }, /*#__PURE__*/React.createElement("div", _extends({
    ref: boxRef,
    tabIndex: -1,
    onClick: e => e.stopPropagation(),
    role: "dialog",
    "aria-modal": "true"
  }, title ? {
    "aria-labelledby": "modal-title"
  } : {
    "aria-label": "대화상자"
  }, {
    className: `slide-up bg-white dark:bg-slate-800 w-full outline-none ${full ? "h-full max-w-[430px]" : "max-w-[420px] rounded-t-3xl sm:rounded-3xl max-h-[92vh]"} overflow-y-auto`
  }), title && /*#__PURE__*/React.createElement("div", {
    className: "sticky top-0 bg-white dark:bg-slate-800 px-5 py-4 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between z-10"
  }, /*#__PURE__*/React.createElement("h2", {
    id: "modal-title",
    className: "text-lg font-bold text-slate-800 dark:text-white"
  }, title), /*#__PURE__*/React.createElement("button", {
    onClick: onClose,
    "aria-label": "\uB2EB\uAE30",
    className: "text-2xl text-slate-400 hover:text-slate-600 w-11 h-11 -mr-2"
  }, "\xD7")), /*#__PURE__*/React.createElement("div", {
    className: "p-5"
  }, children))));
};

// 앱 내부 확인창 (iOS 홈화면 앱에선 window.confirm이 막혀서 자체 모달 사용)
const ConfirmCtx = createContext(m => Promise.resolve(typeof window !== "undefined" && window.confirm ? window.confirm(m) : true));
const useConfirm = () => useContext(ConfirmCtx);
const ConfirmProvider = ({
  children
}) => {
  const [st, setSt] = useState(null); // { message, opts, resolve }
  const confirm = useCallback((message, opts = {}) => new Promise(resolve => setSt({
    message,
    opts,
    resolve
  })), []);
  const done = v => {
    setSt(s => {
      if (s) s.resolve(v);
      return null;
    });
  };
  return /*#__PURE__*/React.createElement(ConfirmCtx.Provider, {
    value: confirm
  }, children, /*#__PURE__*/React.createElement(Modal, {
    open: !!st,
    onClose: () => done(false),
    title: st && st.opts.title || "확인"
  }, st && /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap"
  }, st.message), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2"
  }, /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    className: "flex-1",
    onClick: () => done(false)
  }, "\uCDE8\uC18C"), /*#__PURE__*/React.createElement(Btn, {
    variant: st.opts.variant || "danger",
    className: "flex-1",
    onClick: () => done(true)
  }, st.opts.ok || "삭제")))));
};

// 의료 면책 배너 (육아 전문가 검토 #1)
const MedicalDisclaimer = () => /*#__PURE__*/React.createElement("div", {
  className: "text-[12px] leading-relaxed text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 rounded-xl p-3"
}, "\uC774 \uC571\uC740 ", /*#__PURE__*/React.createElement("b", null, "\uC801\uC5B4\uB450\uB294 \uC218\uCCA9"), "\uC774\uC5D0\uC694. \uC5EC\uAE30 \uB098\uC624\uB294 \uBC94\uC704\uB294 \uC77C\uBC18\uC801\uC778 \uCC38\uACE0\uAC12\uC774\uB77C, \uC6B0\uB9AC \uC544\uAE30\uC5D0\uAC8C \uB9DE\uB294\uC9C0\uB294 \uC54C \uC218 \uC5C6\uC2B5\uB2C8\uB2E4. \uD310\uB2E8\uACFC \uCC98\uBC29\uC740 \uC758\uB8CC\uC9C4\uC5D0\uAC8C \uBC1B\uC544\uC8FC\uC138\uC694. \uAE09\uD574 \uBCF4\uC774\uBA74 \uAE30\uB2E4\uB9AC\uC9C0 \uB9D0\uACE0 \uC9C4\uB8CC\uBC1B\uB294 \uAC8C \uB9DE\uC2B5\uB2C8\uB2E4.");

/* ========================================================================
   3. 인증 컨텍스트
   ======================================================================== */
const AuthCtx = createContext(null);
const useAuth = () => useContext(AuthCtx);
const AuthProvider = ({
  children
}) => {
  const [user, setUser] = useState(undefined); // undefined=로딩, null=비로그인
  const [profile, setProfile] = useState(null); // users/{uid} 문서
  const toast = useToast();
  // 재설정 링크로 들어왔으면 로그인되는 대로 "새 비밀번호" 창을 띄운다
  const [recovery, setRecovery] = useState(!!(recoveryFromUrl && recoveryFromUrl.kind === "token"));
  const [recoveryEmail, setRecoveryEmail] = useState(null); // 재설정 링크가 가리키는 계정 (창 제목에 가려서 보여준다)
  /* 링크의 세션으로 바꾼 뒤에만 창을 연다 — 다른 계정이 로그인된 기기에서 확인을
     기다리는 동안 그 창이 지금 계정의 비밀번호를 바꾸게 열려 있으면 안 된다 */
  const [recoveryArmed, setRecoveryArmed] = useState(false);
  const confirm = useConfirm();
  useEffect(() => {
    if (!recoveryFromUrl) return;
    if (recoveryFromUrl.kind === "error") {
      toast(/expired|invalid/i.test(recoveryFromUrl.message || "") ? "재설정 링크가 만료됐거나 이미 쓴 링크예요. 로그인 화면에서 다시 요청해주세요." : errMsg(recoveryFromUrl.message), "error", {
        ms: 8000
      });
      return;
    }
    /* 링크 위조 방지: 이 기기에 다른 사람이 로그인해 있으면, 링크가 어느 계정의
       것인지 먼저 보여주고 묻는다. 남이 만든 링크로 내 기기가 그 사람 계정에
       조용히 로그인되면 내가 올린 사진이 그 사람 가족으로 갈 수 있다.
       계정 확인(getUser)은 세션을 바꾸기 전에 토큰만으로 한다. */
    (async () => {
      try {
        let who = null;
        try {
          const {
            data: gu,
            error: guErr
          } = await sb.auth.getUser(recoveryFromUrl.access_token);
          if (!guErr && gu && gu.user) who = gu.user;
        } catch (e) {
          who = null;
        }
        const {
          data: cur
        } = await sb.auth.getSession();
        const curUser = cur && cur.session && cur.session.user;
        if (curUser && (!who || who.id !== curUser.id)) {
          const ok = await confirm(`이 기기에는 ${curUser.email || "다른 계정"} 으로 로그인돼 있어요.\n재설정 링크는 ${who && who.email ? who.email : "알 수 없는"} 계정의 것이에요.\n\n그 계정으로 바꿔 새 비밀번호를 정할까요? 내가 보낸 재설정 메일이 아니면 '취소' 를 누르세요.`, {
            title: "다른 계정의 재설정 링크",
            ok: "그 계정으로 바꾸기",
            variant: "primary"
          });
          if (!ok) {
            setRecovery(false);
            toast("재설정 링크를 쓰지 않았어요. 지금 계정 그대로예요.", "info", {
              ms: 6000
            });
            return;
          }
        }
        setRecoveryEmail(who && who.email || null);
        const {
          error
        } = await sb.auth.setSession({
          access_token: recoveryFromUrl.access_token,
          refresh_token: recoveryFromUrl.refresh_token
        });
        if (error) throw error;
        setRecoveryArmed(true);
      } catch (e) {
        setRecovery(false);
        toast("재설정 링크로 로그인하지 못했어요: " + errMsg(e), "error", {
          ms: 8000
        });
      }
    })();
    // 자동 감지를 켠 환경(다른 흐름)에서도 같은 창이 뜨게 이벤트도 듣는다
    const {
      data: sub
    } = sb.auth.onAuthStateChange(ev => {
      if (ev === "PASSWORD_RECOVERY") {
        setRecovery(true);
        setRecoveryArmed(true);
      }
    });
    return () => {
      try {
        sub.subscription.unsubscribe();
      } catch (e) {}
    };
  }, []);

  // 이메일이 ADMIN_EMAILS 에 있으면 무조건 관리자 (대소문자 무시)
  const isAdminEmail = email => !!email && ADMIN_EMAILS.map(e => e.toLowerCase()).includes(email.toLowerCase());
  useEffect(() => {
    const unsub = auth.onAuthStateChanged(async u => {
      setUser(u);
      if (!u) {
        setProfile(null);
        return;
      }
      // 프로필은 DB 트리거(handle_new_user)가 만든다. 프론트는 만들지 않는다.
      // 여기서 하는 일은 "오늘 들어왔다" 를 남기는 것 하나뿐이다.
      // role/approved/family_id/disabled 는 절대 쓰지 않는다 — DB 가 정한다.
      try {
        await sb.rpc("touch_login");
      } catch (e) {
        console.warn("접속 기록 실패(계속 진행):", e && e.message);
      }
    });
    return () => unsub();
  }, []);

  // 프로필 실시간 구독 (역할 변경 즉시 반영)
  useEffect(() => {
    if (!user) return;
    const unsub = COL.users().doc(user.uid).onSnapshot(s => setProfile(s.data() || null));
    return () => unsub(); // 언마운트 시 리스너 해제 (시니어 검토 #7)
  }, [user && user.uid]);

  // 권한은 DB 가 정한 것만 믿는다. 화면이 스스로 관리자라고 판단하지 않는다.
  const isAdmin = !!(profile && profile.role === "admin" && profile.approved !== false);
  const approved = !!(profile && profile.approved !== false);

  /* ADMIN_EMAILS 는 권한이 아니라 안내용이다.
     "관리자여야 하는데 DB 는 아니라고 한다" 면 조용히 넘기지 않고 알려준다.
     예전에는 여기서 화면이 관리자 메뉴를 열어줬는데, DB 가 거부해서
     눌러도 안 되는 버튼만 보이는 상태였다. */
  const adminMismatch = !!(user && profile && isAdminEmail(user.email) && !isAdmin);
  return /*#__PURE__*/React.createElement(AuthCtx.Provider, {
    value: {
      user,
      profile,
      isAdmin,
      approved,
      adminMismatch
    }
  }, children, /*#__PURE__*/React.createElement(PasswordModal, {
    open: recovery && recoveryArmed && !!user,
    onClose: () => setRecovery(false),
    recovery: true,
    recoveryEmail: recoveryEmail
  }));
};

/* ========================================================================
   4. 설정(아기 정보) 컨텍스트 — 나이/주수 계산
   ======================================================================== */
const BabyCtx = createContext(null);
const BabyReadyCtx = createContext(false);
const useBaby = () => useContext(BabyCtx);
/* 아기 정보가 DB 에서 한 번은 왔는지. 오기 전에는 기본값(임신 중)이라
   태어난 아기네도 홈이 잠깐 출산 전 화면을 그렸다가 바뀌었다. */
const useBabyReady = () => useContext(BabyReadyCtx);
const BabyProvider = ({
  children
}) => {
  const [baby, setBaby] = useState(BABY_DEFAULTS);
  const [ready, setReady] = useState(false);
  const w = useDbWatch("settings");
  useEffect(() => {
    const unsub = COL.settings().onSnapshot(s => {
      w.ok();
      if (s.exists) setBaby({
        ...BABY_DEFAULTS,
        ...s.data()
      });
      setReady(true);
    }, e => {
      w.fail(e);
      setReady(true);
    }); // 못 받으면 기본값으로라도 뜬다 (배너가 알린다)
    return () => unsub();
  }, [w.tick]);
  return /*#__PURE__*/React.createElement(BabyCtx.Provider, {
    value: baby
  }, /*#__PURE__*/React.createElement(BabyReadyCtx.Provider, {
    value: ready
  }, children));
};

// 단위 설정 (저장은 항상 ml, 표시/입력만 변환)
const OZ = 29.5735;
const useUnits = () => {
  const baby = useBaby();
  const vol = (baby && baby.units && baby.units.vol) === "oz" ? "oz" : "ml";
  return {
    vol,
    volLabel: vol === "oz" ? "oz" : "ml",
    volToMl: v => v === "" || v == null ? null : vol === "oz" ? Math.round(Number(v) * OZ) : Number(v),
    mlToVol: ml => ml == null ? null : vol === "oz" ? +(ml / OZ).toFixed(1) : Math.round(ml),
    fmtVol: ml => ml == null ? "" : vol === "oz" ? +(ml / OZ).toFixed(1) + "oz" : Math.round(ml) + "ml"
  };
};

/* ── 데스크탑 저장소 (사진 원본을 집 컴퓨터 하드에) ─────────────────────
   설정(baby.desk = { url, enabled })에 주소가 있으면 클라이언트를 만든다.
   enabled 가 꺼져 있어도 클라이언트는 둔다 — 이미 데스크탑에 있는 원본은
   계속 받을 수 있어야 하니까. 로직은 src/lib/deskStore.ts, 서버는 desktop-store/. */
const deskToken = async () => {
  try {
    const {
      data
    } = await sb.auth.getSession();
    return data && data.session && data.session.access_token || null;
  } catch (e) {
    return null;
  }
};
const deskClients = new Map();
const deskClientFor = url => {
  const u = normalizeDeskUrl(url);
  if (!u) return null;
  if (!deskClients.has(u)) {
    try {
      deskClients.set(u, createDeskClient({
        url: u,
        getToken: deskToken
      }));
    } catch (e) {
      return null;
    }
  }
  return deskClients.get(u);
};
/* 이 기기가 확인한 데스크탑 주소(출처)만 믿는다.
   데스크탑 주소는 가족 설정(families.baby)에 있어서, 누가 그 값을 바꾸면(가져오기
   파일·DB) 앱이 로그인 토큰을 엉뚱한 서버로 보낼 수 있다. 그래서 주소가 이 기기에서
   확인한 것과 다르면 한 번 묻고, 확인 전에는 데스크탑을 끈 것처럼 동작한다
   (업로드는 Supabase 로, 다운로드는 미리보기로). 관리자가 저장 공간 화면에서
   주소를 넣은 것은 확인한 것으로 본다. 판단은 src/lib/deskStore.ts. */
const deskTrust = (() => {
  const read = () => {
    try {
      return localStorage.getItem(DESK_TRUST_KEY) || null;
    } catch (e) {
      return null;
    }
  };
  let cur = read();
  const subs = new Set();
  let declined = null; // 이번에 "아니요" 한 출처 — 다시 묻지 않는다
  return {
    get: () => cur,
    /* 다시 그리기용 — 믿는 출처나 "아니요" 가 바뀌면 값이 바뀐다 */
    snap: () => `${cur || ""}|${declined || ""}`,
    subscribe: f => {
      subs.add(f);
      return () => subs.delete(f);
    },
    trust: url => {
      const o = deskOrigin(url);
      if (!o) return;
      try {
        localStorage.setItem(DESK_TRUST_KEY, o);
      } catch (e) {/* 저장 못 해도 이번엔 믿는다 */}
      cur = o;
      declined = null;
      subs.forEach(f => f());
    },
    decline: url => {
      declined = deskOrigin(url);
      subs.forEach(f => f());
    },
    declined: url => !!declined && declined === deskOrigin(url)
  };
})();
const useDeskTrusted = () => {
  React.useSyncExternalStore(deskTrust.subscribe, deskTrust.snap);
  return deskTrust.get();
};
const useDesk = () => {
  const baby = useBaby();
  const cfg = baby && baby.desk || {};
  const trustedOrigin = useDeskTrusted();
  const {
    isAdmin
  } = useAuth();
  // 초대 가족(family·gallery_only)은 원본·백업을 못 받는다(서버가 403) — 아예 부르지 않는다
  const parent = useIsParent();
  /* 주소(baby.desk)는 관리자만 바꿀 수 있다(DB 006 guard_family_update). 그래서 확인 질문은
     관리자에게만 하고, 관리자 아닌 부모는 관리자가 정한 주소를 그대로 쓴다 (v9.0) */
  const trusted = isTrustedDesk(cfg.url, trustedOrigin) || parent && !isAdmin && !!deskOrigin(cfg.url);
  const client = useMemo(() => trusted && parent ? deskClientFor(cfg.url) : null, [cfg.url, trusted, parent]);
  return {
    url: cfg.url || "",
    enabled: !!(cfg.enabled && client),
    client,
    trusted,
    untrusted: !!(cfg.url && deskOrigin(cfg.url) && !trusted)
  };
};

/* 주소가 바뀌었으면 한 번 묻는다 — 확인하기 전에는 토큰을 보내지 않는다 */
const DeskTrustPrompt = () => {
  const baby = useBaby();
  const url = baby && baby.desk && baby.desk.url || "";
  const trustedOrigin = useDeskTrusted();
  const {
    isAdmin
  } = useAuth();
  const need = isAdmin && !!deskOrigin(url) && !isTrustedDesk(url, trustedOrigin) && !deskTrust.declined(url);
  return /*#__PURE__*/React.createElement(Modal, {
    open: need,
    onClose: () => deskTrust.decline(url),
    title: "\uD83D\uDCBE \uB370\uC2A4\uD06C\uD0D1 \uC800\uC7A5\uC18C \uD655\uC778"
  }, /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-700 dark:text-slate-200 leading-relaxed"
  }, "\uB370\uC2A4\uD06C\uD0D1 \uC800\uC7A5\uC18C \uC8FC\uC18C\uAC00 ", /*#__PURE__*/React.createElement("b", {
    className: "break-all"
  }, deskHost(url)), " \uB85C \uBC14\uB00C\uC5C8\uC5B4\uC694. \uC774 \uC8FC\uC18C\uB85C \uB85C\uADF8\uC778 \uC815\uBCF4\uB97C \uBCF4\uB0BC\uAE4C\uC694?"), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 leading-relaxed"
  }, "\uC6B0\uB9AC \uC9D1 \uB370\uC2A4\uD06C\uD0D1 \uC8FC\uC18C\uAC00 \uB9DE\uC744 \uB54C\uB9CC \uB20C\uB7EC \uC8FC\uC138\uC694. \uC544\uB2C8\uBA74 \uB370\uC2A4\uD06C\uD0D1\uC744 \uC4F0\uC9C0 \uC54A\uACE0 \uC0AC\uC9C4\uC740 Supabase \uC5D0 \uC62C\uB77C\uAC00\uC694."), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2"
  }, /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    className: "flex-1",
    onClick: () => deskTrust.decline(url)
  }, "\uC544\uB2C8\uC694"), /*#__PURE__*/React.createElement(Btn, {
    className: "flex-1",
    onClick: () => deskTrust.trust(url)
  }, "\uB124, \uC6B0\uB9AC \uC9D1\uC774\uC5D0\uC694"))));
};

/* 나이·주수 계산은 vendor/toto-core.js 한 벌만 쓴다.
   예전 사본은 Date.now() 에서 바로 빼서, 오후에 열면 하루가 틀어졌다.
   지금은 자정 기준으로 센다. 출생일이 미래면(오타) 임신 중으로 본다. */
/* 수유 3시간 경고를 켜는 날 — 조리원에서는 수유를 조리원이 관리해서 앱 기록이 비어 있다.
   아기 설정 feedAlertFrom(YYYY-MM-DD)이 있으면 그날부터, 없으면 조리원 퇴소일 2026-12-24 부터. */
const FEED_ALERT_FROM_DEFAULT = "2026-12-24";
const feedAlertOn = (baby, nowMs) => ymd(new Date(nowMs)) >= String(baby && baby.feedAlertFrom || FEED_ALERT_FROM_DEFAULT);
const useBabyAge = () => {
  const baby = useBaby();
  const now = useNow(60000); // 자정을 넘기면 화면도 따라간다
  return useMemo(() => coreBabyAge(baby, new Date(now)), [baby, ymd(new Date(now))]);
};

/* ========================================================================
   5. records 컬렉션 실시간 구독 훅 (타입별)
   ======================================================================== */
// 현재 시각을 주기적으로 갱신 (경과시간 실시간 표시용)
const useNow = (intervalMs = 30000) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
};
const useRecords = (type, max = 200) => {
  const [items, setItems] = useState(null);
  const w = useDbWatch("records:" + type);
  useEffect(() => {
    // 타입별 단일 필드 equality 쿼리(자동 색인, 복합 색인 불필요) → 해당 타입만 가져옴
    const unsub = COL.records().where("type", "==", type).limit(max).onSnapshot(snap => {
      w.ok();
      const arr = snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      }));
      arr.sort((a, b) => (toDate(b.at) || 0) - (toDate(a.at) || 0)); // 최신순 클라이언트 정렬
      /* 지운 기록(data.deleted_at — HA 카드/서버가 붙이는 표시)은 기본 배열에서 뺀다.
         홈·통계·"마지막 수유 경과"가 전부 이 배열을 쓰므로 한 번에 맞는다.
         기록 목록만 지운 행도 보여주려고 .all 에 전체를 달아 둔다(열거되지 않는 속성). */
      const live = arr.filter(r => !r.deleted_at);
      Object.defineProperty(live, "all", {
        value: arr,
        enumerable: false
      });
      setItems(live);
    },
    /* 빈 목록을 넣되 배너가 "불러오지 못함" 을 알린다 — 스피너가 영영
       돌지도, "없어요" 만 보이지도 않게 */
    err => {
      w.fail(err);
      setItems([]);
    });
    return () => unsub();
  }, [type, max, w.tick]);
  return items;
};
const addRecord = async (type, data, user, profile) => {
  return COL.records().add({
    type,
    ...data,
    createdBy: user.uid,
    creatorName: profile && profile.name || (user.email || "").split("@")[0],
    at: data.at || TS(),
    // 기록 대상 시각
    createdAt: TS() // 서버 생성 시각
  });
};
const deleteRecord = id => COL.records().doc(id).delete();

/* 한 번 누르면 바로 저장되는 기록(기저귀·직전수유 반복·수면 시작)은
   잘못 누르기 쉽다. 저장 후 8초 동안 "실행취소" 를 띄워, 누르면 지운다.
   확인창을 앞에 세우면 빠른 기록의 의미가 없으므로 뒤에 두었다. */
/* 🍼 또또 자동 답장 — Supabase Edge Function "toto-reply" 가 Gemini 로 답장을 만들어
   편지에 적는다. Gemini 키는 Supabase 함수 비밀값에만 있고 앱에는 없다.
   함수는 부른 사람의 로그인으로 편지를 읽고 써서 RLS 가 그대로 지킨다.
   (supabase/functions/toto-reply, 설치: docs/또또-자동답장.md) */
const askTotoReply = async (letterId, force) => {
  if (!sb || !sb.functions) throw new Error("서버에 연결할 수 없어요.");
  const {
    data,
    error
  } = await sb.functions.invoke("toto-reply", {
    body: {
      letterId,
      force: !!force
    }
  });
  if (error) {
    let msg = error && error.message || "";
    try {
      const j = error.context && typeof error.context.json === "function" ? await error.context.json() : null;
      if (j && j.error) msg = j.error === "gemini" ? "Gemini 오류: " + (j.message || "알 수 없음") : j.message || j.error;
    } catch (e) {}
    if (msg === "no_key") msg = "Gemini 키가 아직 없어요. Supabase 함수 비밀값 GEMINI_API_KEY 를 넣어 주세요.";else if (/Failed to send|404|not found|NOT_FOUND/i.test(msg)) msg = "또또 답장 함수(toto-reply)가 아직 설치되지 않았어요. docs/또또-자동답장.md 를 봐 주세요.";
    throw new Error(msg || "또또가 답장하지 못했어요.");
  }
  return data || {};
};
const addRecordUndoable = async (type, data, user, profile, toast, msg) => {
  const ref = await addRecord(type, data, user, profile);
  const id = ref && ref.id;
  toast(msg, "success", id ? {
    undo: async () => {
      try {
        await deleteRecord(id);
        toast("되돌렸어요.", "info");
      } catch (e) {
        toast("되돌리지 못했어요: " + errMsg(e), "error");
      }
    }
  } : undefined);
};
const updateRecordAt = (id, date) => COL.records().doc(id).update({
  at: date
});

/* ========================================================================
   6. 로그인 화면
   ======================================================================== */
const Login = () => {
  const toast = useToast();
  // 초대 링크로 왔으면 가입 화면에 코드를 채워 연다
  const [mode, setMode] = useState(inviteFromUrl ? "signup" : "login"); // login | signup
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [name, setName] = useState("");
  const [invite, setInvite] = useState(inviteFromUrl || "");
  const [remember, setRemember] = useState(localStorage.getItem("baby-remember") !== "0");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const autoTried = useRef(false);

  // 이메일만 기억한다. 비밀번호는 저장하지 않는다.
  // 로그인 유지는 Supabase 세션(persistSession + autoRefreshToken)이 담당한다.
  useEffect(() => {
    purgeLegacyCredentials(); // 예전 버전이 남긴 평문 비밀번호 제거
    const savedEmail = localStorage.getItem("toto-email");
    if (savedEmail) setEmail(savedEmail);
  }, []);
  const submit = async e => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      if (mode === "signup") {
        if (!name.trim()) {
          setErr("닉네임을 입력해주세요.");
          setBusy(false);
          return;
        }
        // 초대코드를 넣었다면 먼저 존재하는 코드인지 확인한다.
        // (없는 코드로 가입하면 엉뚱한 새 가족이 만들어지므로 여기서 막는다)
        const codeIn = invite.trim().toUpperCase();
        if (codeIn) {
          const {
            data: ok,
            error: chkErr
          } = await sb.rpc("invite_code_exists", {
            p_code: codeIn
          });
          if (chkErr) throw chkErr;
          if (!ok) {
            setErr("초대코드를 찾을 수 없습니다. 가족에게 코드를 다시 확인해주세요.");
            setBusy(false);
            return;
          }
        }
        await auth.createUserWithEmailAndPassword(email.trim(), pw, {
          display_name: name.trim(),
          invite_code: codeIn
        });
        // ⚠️ role/approved/family_id/disabled 는 프론트에서 절대 건드리지 않는다.
        //    DB 트리거(handle_new_user)가 정하고, 여기서는 조회만 한다.
        toast(codeIn ? "가입 완료! 관리자 승인 후 이용할 수 있어요." : "가입 완료! 바로 사용하실 수 있어요.", "success");
      } else {
        await auth.signInWithEmailAndPassword(email.trim(), pw);
      }
      // 이메일만 기억 (비밀번호는 절대 저장하지 않음)
      if (remember) localStorage.setItem("toto-email", email.trim());else localStorage.removeItem("toto-email");
    } catch (ex) {
      setErr(errMsg(ex));
    } finally {
      setBusy(false);
    }
  };
  const resetPw = async () => {
    if (!email.trim()) {
      setErr("비밀번호를 재설정할 이메일을 입력하세요.");
      return;
    }
    try {
      await auth.sendPasswordResetEmail(email.trim());
      toast("재설정 메일을 보냈어요. 메일의 링크를 누르면 이 앱으로 돌아와 새 비밀번호를 정합니다.", "success", {
        ms: 7000
      });
    } catch (ex) {
      setErr(errMsg(ex));
    }
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "app-shell justify-center px-6 py-10 bg-warm overflow-y-auto"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-center mb-8"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-6xl mb-3",
    "aria-hidden": "true"
  }, "\uD83C\uDF7C"), /*#__PURE__*/React.createElement("h1", {
    className: "text-2xl font-bold text-slate-800 dark:text-white"
  }, "\uC544\uAE30\uC218\uCCA9"), /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-500 dark:text-slate-400 mt-1"
  }, "\uC6B0\uB9AC \uAC00\uC871\uC774 \uD568\uAED8 \uC4F0\uB294 \uC721\uC544 \uAE30\uB85D")), /*#__PURE__*/React.createElement(Card, {
    className: "p-6"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2 mb-5 bg-slate-100 dark:bg-slate-700 rounded-xl p-1"
  }, [{
    v: "login",
    l: "로그인"
  }, {
    v: "signup",
    l: "회원가입"
  }].map(t => /*#__PURE__*/React.createElement("button", {
    key: t.v,
    type: "button",
    onClick: () => {
      setMode(t.v);
      setErr("");
    },
    className: `flex-1 min-h-[44px] rounded-lg text-sm font-medium ${mode === t.v ? "bg-white dark:bg-slate-800 text-teal-600 shadow-sm" : "text-slate-500"}`
  }, t.l))), /*#__PURE__*/React.createElement("form", {
    onSubmit: submit,
    className: "space-y-4"
  }, mode === "signup" && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Field, {
    label: "\uB2C9\uB124\uC784"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: name,
    onChange: e => setName(e.target.value),
    placeholder: "\uC608: \uC774\uBAA8, \uC0BC\uCD0C",
    maxLength: 20
  })), /*#__PURE__*/React.createElement(Field, {
    label: "\uCD08\uB300\uCF54\uB4DC (\uC788\uB294 \uACBD\uC6B0\uC5D0\uB9CC)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls + " tracking-[0.3em] uppercase text-center font-bold",
    value: invite,
    onChange: e => setInvite(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12)),
    placeholder: "______",
    maxLength: 12,
    autoCapitalize: "characters",
    autoCorrect: "off",
    "aria-label": "\uCD08\uB300\uCF54\uB4DC"
  })), /*#__PURE__*/React.createElement("div", {
    className: "text-[12px] leading-relaxed bg-teal-50 dark:bg-teal-900/20 rounded-xl p-3 text-slate-600 dark:text-slate-300 -mt-1"
  }, invite.length >= 4 ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("b", {
    className: "text-teal-600 dark:text-teal-400"
  }, "\uAC00\uC871\uC73C\uB85C \uD569\uB958\uD569\uB2C8\uB2E4."), /*#__PURE__*/React.createElement("br", null), "\uCD08\uB300\uD55C \uBD84\uC774 \uC2B9\uC778\uD558\uBA74 \uC0AC\uC9C4\uACFC \uAE30\uB85D\uC744 \uBCFC \uC218 \uC788\uC5B4\uC694.") : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("b", {
    className: "text-teal-600 dark:text-teal-400"
  }, "\uC6B0\uB9AC \uC544\uAE30 \uC218\uCCA9\uC744 \uC0C8\uB85C \uB9CC\uB4ED\uB2C8\uB2E4."), /*#__PURE__*/React.createElement("br", null), "\uCD08\uB300\uCF54\uB4DC\uB97C \uBC1B\uC73C\uC168\uB2E4\uBA74 \uC704\uC5D0 \uC785\uB825\uD558\uC138\uC694. \uBE44\uC6CC\uB450\uBA74 \uB0B4 \uC544\uAE30 \uC804\uC6A9 \uACF5\uAC04\uC774 \uC0C8\uB85C \uC0DD\uAE30\uACE0, \uB2E4\uB978 \uAC00\uC871\uC758 \uAE30\uB85D\uACFC\uB294 \uC644\uC804\uD788 \uBD84\uB9AC\uB429\uB2C8\uB2E4."))), /*#__PURE__*/React.createElement(Field, {
    label: "\uC774\uBA54\uC77C"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "email",
    autoComplete: "username",
    inputMode: "email",
    value: email,
    onChange: e => setEmail(e.target.value),
    placeholder: "email@example.com",
    "aria-label": "\uC774\uBA54\uC77C"
  })), /*#__PURE__*/React.createElement(Field, {
    label: "\uBE44\uBC00\uBC88\uD638"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "password",
    autoComplete: mode === "signup" ? "new-password" : "current-password",
    value: pw,
    onChange: e => setPw(e.target.value),
    placeholder: mode === "signup" ? "6자 이상" : "비밀번호",
    "aria-label": "\uBE44\uBC00\uBC88\uD638"
  })), mode === "login" && /*#__PURE__*/React.createElement("label", {
    className: "flex items-center gap-2 cursor-pointer select-none"
  }, /*#__PURE__*/React.createElement("input", {
    type: "checkbox",
    checked: remember,
    onChange: e => setRemember(e.target.checked),
    className: "w-5 h-5 rounded accent-teal-500"
  }), /*#__PURE__*/React.createElement("span", {
    className: "text-sm text-slate-600 dark:text-slate-300"
  }, "\uC774\uBA54\uC77C \uAE30\uC5B5\uD558\uAE30")), err && /*#__PURE__*/React.createElement("p", {
    role: "alert",
    className: "text-sm text-rose-500 bg-rose-50 dark:bg-rose-900/30 rounded-lg px-3 py-2"
  }, "\u26A0\uFE0F ", err), /*#__PURE__*/React.createElement(Btn, {
    type: "submit",
    disabled: busy,
    className: "w-full"
  }, busy ? "처리 중..." : mode === "signup" ? invite.length >= 4 ? "가족으로 합류하기" : "내 아기 수첩 만들기" : "로그인"), mode === "login" && /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: resetPw,
    className: "w-full min-h-[44px] text-sm text-slate-400 hover:text-teal-500"
  }, "\uBE44\uBC00\uBC88\uD638\uB97C \uC78A\uC73C\uC168\uB098\uC694?"))), /*#__PURE__*/React.createElement("p", {
    className: "text-center text-xs text-slate-400 mt-6 leading-relaxed"
  }, mode === "signup" ? "가입하면 관리자 승인 후 사용할 수 있어요.\n처음엔 사진 관람만 가능하며, 관리자가 권한을 올려줄 수 있어요." : "이메일·비밀번호는 이 기기에 저장돼 다음에 자동 로그인됩니다."));
};

/* ========================================================================
   7. 헤더 + 다크모드
   ======================================================================== */
const useDarkMode = () => {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem("baby-theme");
    if (saved) return saved === "dark";
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  });
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("baby-theme", dark ? "dark" : "light");
  }, [dark]);
  return [dark, setDark];
};

// 닉네임 변경 모달 (본인이 직접 설정)
const NicknameModal = ({
  open,
  onClose
}) => {
  const {
    user,
    profile
  } = useAuth();
  const toast = useToast();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setName(profile && profile.name || "");
  }, [open, profile && profile.name]);
  const save = async () => {
    const n = name.trim();
    if (!n) {
      toast("닉네임을 입력해주세요.", "error");
      return;
    }
    setBusy(true);
    try {
      await COL.users().doc(user.uid).set({
        name: n
      }, {
        merge: true
      });
      toast("닉네임을 변경했어요.", "success");
      onClose();
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  return /*#__PURE__*/React.createElement(Modal, {
    open: open,
    onClose: onClose,
    title: "\uB2C9\uB124\uC784 \uC124\uC815"
  }, /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-500 dark:text-slate-400"
  }, "\uAE30\uB85D\xB7\uC0AC\uC9C4\xB7\uD3B8\uC9C0\uC5D0 \uD45C\uC2DC\uB420 \uB0B4 \uC774\uB984\uC774\uC5D0\uC694. \uC790\uC720\uB86D\uAC8C \uBC14\uAFC0 \uC218 \uC788\uC5B4\uC694."), /*#__PURE__*/React.createElement(Field, {
    label: "\uB2C9\uB124\uC784"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: name,
    onChange: e => setName(e.target.value),
    placeholder: "\uC608: \uC5C4\uB9C8, \uC544\uBE60, \uC678\uD560\uBA38\uB2C8",
    maxLength: 20
  })), /*#__PURE__*/React.createElement(Btn, {
    onClick: save,
    disabled: busy,
    className: "w-full"
  }, busy ? "저장 중..." : "저장")));
};

/* 비밀번호 바꾸기. 재설정 링크로 들어왔을 때(recovery)와 더보기에서 직접
   바꿀 때 같은 창을 쓴다. 재설정 흐름에서는 닫아도 로그인은 돼 있으므로,
   닫으면 "다음에 더보기에서 바꿀 수 있다" 고 알려준다. */
const PasswordModal = ({
  open,
  onClose,
  recovery = false,
  recoveryEmail = null
}) => {
  const toast = useToast();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  useEffect(() => {
    if (open) {
      setPw("");
      setPw2("");
      setErr(null);
      setBusy(false);
    }
  }, [open]);
  const save = async () => {
    if (pw.length < 6) {
      setErr("비밀번호는 6자 이상이어야 해요.");
      return;
    }
    if (pw !== pw2) {
      setErr("두 비밀번호가 서로 달라요.");
      return;
    }
    setErr(null);
    setBusy(true);
    try {
      const {
        error
      } = await sb.auth.updateUser({
        password: pw
      });
      if (error) throw error;
      toast("비밀번호를 바꿨어요. 다음 로그인부터 새 비밀번호를 쓰세요 🔑", "success", {
        ms: 6000
      });
      onClose();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const close = () => {
    if (recovery) toast("비밀번호는 바꾸지 않았어요. 더보기 → 내 계정에서 언제든 바꿀 수 있어요.", "info", {
      ms: 6000
    });
    onClose();
  };
  return /*#__PURE__*/React.createElement(Modal, {
    open: open,
    onClose: close,
    title: recovery ? recoveryEmail ? `🔑 ${maskEmail(recoveryEmail)} 계정의 새 비밀번호 설정` : "🔑 새 비밀번호 설정" : "🔑 비밀번호 변경"
  }, /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-500 dark:text-slate-400"
  }, recovery ? "재설정 링크로 들어오셨어요. 새 비밀번호를 정해주세요." : "지금 로그인한 계정의 비밀번호를 바꿔요."), /*#__PURE__*/React.createElement(Field, {
    label: "\uC0C8 \uBE44\uBC00\uBC88\uD638 (6\uC790 \uC774\uC0C1)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "password",
    autoComplete: "new-password",
    value: pw,
    onChange: e => setPw(e.target.value)
  })), /*#__PURE__*/React.createElement(Field, {
    label: "\uC0C8 \uBE44\uBC00\uBC88\uD638 \uD655\uC778"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "password",
    autoComplete: "new-password",
    value: pw2,
    onChange: e => setPw2(e.target.value)
  })), err && /*#__PURE__*/React.createElement("p", {
    role: "alert",
    className: "text-xs text-rose-500"
  }, err), /*#__PURE__*/React.createElement(Btn, {
    onClick: save,
    disabled: busy,
    className: "w-full"
  }, busy ? "저장 중..." : "비밀번호 저장")));
};

// PWA 설치 유도 배너 (이미 설치/standalone이면 숨김)
const isStandalone = () => window.matchMedia && window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent || "");
const InstallBanner = () => {
  const [bip, setBip] = useState(window.__bipEvent || null);
  const [dismissed, setDismissed] = useState(localStorage.getItem("baby-install-dismiss") === "1");
  useEffect(() => {
    const onBip = e => {
      e.preventDefault();
      window.__bipEvent = e;
      setBip(e);
    };
    const onInstalled = () => {
      setDismissed(true);
      window.__bipEvent = null;
    };
    window.addEventListener("beforeinstallprompt", onBip);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBip);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  if (isStandalone() || dismissed) return null;
  const close = () => {
    setDismissed(true);
    localStorage.setItem("baby-install-dismiss", "1");
  };
  const install = async () => {
    if (!bip) return;
    bip.prompt();
    try {
      await bip.userChoice;
    } catch (e) {}
    window.__bipEvent = null;
    setBip(null);
  };
  if (!bip && !isIOS()) return null; // 설치 불가 환경(데스크톱 브라우저 등)
  return /*#__PURE__*/React.createElement("div", {
    className: "bg-teal-50 dark:bg-slate-700/60 border-b border-teal-100 dark:border-slate-700 px-4 py-2.5 flex items-center gap-3"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-xl",
    "aria-hidden": "true"
  }, "\uD83D\uDCF2"), /*#__PURE__*/React.createElement("p", {
    className: "flex-1 text-xs text-slate-600 dark:text-slate-200 leading-snug"
  }, bip ? "홈 화면에 앱처럼 설치할 수 있어요." : "공유 버튼 → ‘홈 화면에 추가’로 앱처럼 쓸 수 있어요."), bip && /*#__PURE__*/React.createElement("button", {
    onClick: install,
    className: "text-xs px-3.5 min-h-[44px] rounded-lg bg-teal-500 text-white font-medium whitespace-nowrap"
  }, "\uC124\uCE58"), /*#__PURE__*/React.createElement("button", {
    onClick: close,
    "aria-label": "\uB2EB\uAE30",
    className: "text-slate-400 text-lg w-11 h-11 -mr-2 shrink-0"
  }, "\xD7"));
};

/* ========================================================================
   👶 여러 아이 (v9.0) — 한 계정이 여러 아이(가족)를 본다.
   소속·역할은 DB 소속 목록(006 16장)에 있고, 전환은 switch_family 함수만 한다.
   앱은 역할을 직접 정하지 않는다. 전환하면 새로 불러온다(모든 구독을 그 아이로).
   ======================================================================== */
const KID_ROLE = {
  admin: "관리자",
  parent: "부모",
  family: "가족",
  gallery_only: "관람"
};
const useMyFamilies = (tick = 0) => {
  const [st, setSt] = useState({
    list: null,
    off: false
  });
  useEffect(() => {
    let alive = true;
    if (!sb) {
      setSt({
        list: [],
        off: true
      });
      return;
    }
    sb.rpc("my_families").then(({
      data,
      error
    }) => {
      if (!alive) return;
      if (error) setSt({
        list: [],
        off: true
      });else setSt({
        list: Array.isArray(data) ? data : [],
        off: false
      });
    }, () => alive && setSt({
      list: [],
      off: true
    }));
    return () => {
      alive = false;
    };
  }, [tick]);
  return st;
};
const switchFamily = async id => {
  const {
    error
  } = await sb.rpc("switch_family", {
    p_family: id
  });
  if (error) throw error;
  try {
    sessionStorage.clear();
  } catch (e) {}
  history.replaceState(null, "", location.pathname + location.search + "#/dashboard");
  location.reload();
};
const KidsPanel = ({
  showJoin = true
}) => {
  const toast = useToast();
  const [tick, setTick] = useState(0);
  const {
    list,
    off
  } = useMyFamilies(tick);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async f => {
    if (busy || f.current) return;
    setBusy(true);
    try {
      await switchFamily(f.id);
    } catch (e) {
      toast(errMsg(e), "error");
      setBusy(false);
    }
  };
  const join = async () => {
    const c = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,12}$/.test(c)) {
      toast("초대코드는 영문·숫자 4~12자예요.", "error");
      return;
    }
    setBusy(true);
    try {
      const {
        error
      } = await sb.rpc("join_family", {
        p_code: c
      });
      if (error) throw error;
      try {
        sessionStorage.clear();
      } catch (e) {}
      history.replaceState(null, "", location.pathname + location.search + "#/dashboard");
      location.reload();
    } catch (e) {
      toast(errMsg(e), "error");
      setBusy(false);
      setTick(n => n + 1);
    }
  };
  if (off) return /*#__PURE__*/React.createElement("p", {
    className: "kids-off text-sm text-slate-500 dark:text-slate-400"
  }, "\uC5EC\uB7EC \uC544\uC774 \uBCF4\uAE30\uB294 \uAD00\uB9AC\uC790\uAC00 DB \uB97C \uC5C5\uB370\uC774\uD2B8\uD558\uBA74 \uC4F8 \uC218 \uC788\uC5B4\uC694 (006 SQL 16\uC7A5).");
  return /*#__PURE__*/React.createElement("div", {
    className: "kids-panel space-y-3"
  }, !list ? /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-400"
  }, "\uBD88\uB7EC\uC624\uB294 \uC911\u2026") : /*#__PURE__*/React.createElement("ul", {
    className: "space-y-2",
    "aria-label": "\uB0B4 \uC544\uC774 \uBAA9\uB85D"
  }, list.map(f => /*#__PURE__*/React.createElement("li", {
    key: f.id
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => go(f),
    disabled: busy,
    "aria-current": f.current ? "true" : undefined,
    className: `kid-item w-full min-h-[52px] flex items-center gap-3 rounded-xl px-3 py-2 text-left border ${f.current ? "border-teal-400 bg-teal-50 dark:bg-teal-900/30" : "border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800"}`
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-2xl",
    "aria-hidden": "true"
  }, "\uD83D\uDC76"), /*#__PURE__*/React.createElement("span", {
    className: "flex-1 min-w-0"
  }, /*#__PURE__*/React.createElement("span", {
    className: "block font-bold text-slate-800 dark:text-white truncate"
  }, f.baby), /*#__PURE__*/React.createElement("span", {
    className: "block text-[12px] text-slate-500 dark:text-slate-400"
  }, KID_ROLE[f.role] || f.role, f.disabled ? " · 🚫 차단됨" : !f.approved ? " · ⏳ 승인 대기" : "", f.birthDate ? ` · ${f.birthDate}` : "")), f.current ? /*#__PURE__*/React.createElement("span", {
    className: "text-teal-600 dark:text-teal-300 text-sm font-bold"
  }, "\uC9C0\uAE08 \uBCF4\uB294 \uC911") : /*#__PURE__*/React.createElement("span", {
    className: "text-slate-400 text-sm"
  }, "\uC804\uD658 \u203A"))))), showJoin && /*#__PURE__*/React.createElement("div", {
    className: "kids-join rounded-xl bg-slate-50 dark:bg-slate-900 p-3 space-y-2"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200"
  }, "\u2795 \uB2E4\uB978 \uC544\uC774 \uCD94\uAC00"), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-500 dark:text-slate-400"
  }, "\uADF8 \uC9D1 \uAD00\uB9AC\uC790\uC5D0\uAC8C \uBC1B\uC740 \uCD08\uB300\uCF54\uB4DC\uB97C \uB123\uC73C\uBA74, \uADF8 \uC9D1 \uC2B9\uC778 \uB300\uAE30\uB85C \uB4E4\uC5B4\uAC00\uC694. \uC2B9\uC778\uB418\uBA74 \uC5EC\uAE30\uC11C \uACE8\uB77C \uBCFC \uC218 \uC788\uC5B4\uC694."), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: code,
    onChange: e => setCode(e.target.value),
    maxLength: 12,
    autoCapitalize: "characters",
    placeholder: "\uCD08\uB300\uCF54\uB4DC",
    "aria-label": "\uC544\uC774 \uCD08\uB300\uCF54\uB4DC",
    onKeyDown: e => {
      if (e.key === "Enter") join();
    }
  }), /*#__PURE__*/React.createElement(Btn, {
    className: "shrink-0 text-sm",
    disabled: busy || !code.trim(),
    onClick: join
  }, "\uCD94\uAC00"))));
};
// 왼쪽 위 아기 이름 → 아이 목록
const KidsModal = ({
  open,
  onClose
}) => /*#__PURE__*/React.createElement(Modal, {
  open: open,
  onClose: onClose,
  title: "\uD83D\uDC76 \uC544\uC774 \uBC14\uAFB8\uAE30"
}, open && /*#__PURE__*/React.createElement(KidsPanel, null));

/* 관리자: 우리 가족 소속인데 지금 다른 아이를 보고 있는 사람 — 계정 목록엔 안 보이므로 여기서.
   승인·역할·차단·빼기는 member_set / member_remove 함수가 규칙대로 한다 (총관리자 아니면 가족·관람만) */
const FamilyOthersCard = ({
  owner
}) => {
  const toast = useToast();
  const confirm = useConfirm();
  const [list, setList] = useState(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    sb.rpc("family_others").then(({
      data,
      error
    }) => {
      if (alive) setList(error ? [] : data || []);
    }, () => alive && setList([]));
    return () => {
      alive = false;
    };
  }, [tick]);
  if (!list || list.length === 0) return null;
  const set = async (u, patch, msg) => {
    try {
      const v = {
        role: u.role,
        approved: u.approved,
        disabled: u.disabled,
        ...patch
      };
      const {
        data,
        error
      } = await sb.rpc("member_set", {
        p_user: u.uid,
        p_role: v.role,
        p_approved: v.approved,
        p_disabled: v.disabled
      });
      if (error) throw error;
      if (data !== true) throw new Error("지금은 바꿀 수 없어요. 새로고침 후 다시 해 주세요.");
      toast(msg, "success");
      setTick(n => n + 1);
    } catch (e) {
      toast(errMsg(e), "error");
    }
  };
  const remove = async u => {
    if (!(await confirm(`${u.name}님을 우리 가족에서 뺄까요? 그분의 다른 아이 정보는 그대로예요.`, {
      ok: "빼기"
    }))) return;
    try {
      const {
        error
      } = await sb.rpc("member_remove", {
        p_user: u.uid
      });
      if (error) throw error;
      toast("우리 가족에서 뺐어요.", "success");
      setTick(n => n + 1);
    } catch (e) {
      toast(errMsg(e), "error");
    }
  };
  return /*#__PURE__*/React.createElement(Card, {
    className: "family-others p-4 space-y-3"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white"
  }, "\uD83D\uDC76 \uB2E4\uB978 \uC544\uC774\uB97C \uBCF4\uACE0 \uC788\uB294 \uAC00\uC871"), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-500 dark:text-slate-400"
  }, "\uC6B0\uB9AC \uAC00\uC871\uC774\uC9C0\uB9CC \uC9C0\uAE08\uC740 \uB2E4\uB978 \uC544\uC774 \uD654\uBA74\uC5D0 \uC788\uB294 \uBD84\uB4E4\uC774\uC5D0\uC694. \uC704 \uACC4\uC815 \uBAA9\uB85D\uC5D4 \uC548 \uBCF4\uC5EC\uC11C \uC5EC\uAE30\uC11C \uAD00\uB9AC\uD574\uC694."), /*#__PURE__*/React.createElement("ul", {
    className: "space-y-2"
  }, list.map(u => {
    const locked = !owner && u.approved && (u.role === "admin" || u.role === "parent");
    return /*#__PURE__*/React.createElement("li", {
      key: u.uid,
      className: "other-member rounded-xl border border-slate-200 dark:border-slate-600 p-3 space-y-2"
    }, /*#__PURE__*/React.createElement("p", {
      className: "text-sm text-slate-700 dark:text-slate-200"
    }, /*#__PURE__*/React.createElement("b", null, u.name), " \xB7 ", KID_ROLE[u.role] || u.role, u.disabled ? " · 🚫 차단" : !u.approved ? " · ⏳ 승인 대기" : ""), !locked && /*#__PURE__*/React.createElement("div", {
      className: "flex flex-wrap gap-2"
    }, !u.approved && /*#__PURE__*/React.createElement(Btn, {
      className: "text-sm py-2",
      onClick: () => set(u, {
        approved: true,
        role: "family"
      }, `${u.name}님을 가족으로 승인했어요.`)
    }, "\uAC00\uC871\uC73C\uB85C \uC2B9\uC778"), !u.approved && /*#__PURE__*/React.createElement(Btn, {
      variant: "ghost",
      className: "text-sm py-2",
      onClick: () => set(u, {
        approved: true,
        role: "gallery_only"
      }, `${u.name}님을 관람으로 승인했어요.`)
    }, "\uAD00\uB78C\uC73C\uB85C \uC2B9\uC778"), owner && u.approved && u.role !== "parent" && /*#__PURE__*/React.createElement(Btn, {
      variant: "ghost",
      className: "text-sm py-2",
      onClick: () => set(u, {
        role: "parent"
      }, "부모로 바꿨어요.")
    }, "\uBD80\uBAA8\uB85C"), u.approved && /*#__PURE__*/React.createElement(Btn, {
      variant: "ghost",
      className: "text-sm py-2",
      onClick: () => set(u, {
        disabled: !u.disabled
      }, u.disabled ? "차단을 풀었어요." : "차단했어요.")
    }, u.disabled ? "차단 해제" : "차단"), /*#__PURE__*/React.createElement(Btn, {
      variant: "danger",
      className: "text-sm py-2",
      onClick: () => remove(u)
    }, "\uBE7C\uAE30")));
  })));
};

// 승인 대기·차단 화면에서 — 다른 아이가 있으면 그쪽으로 돌아갈 수 있게
const OtherKids = () => {
  const {
    list
  } = useMyFamilies();
  if (!list || list.length < 2) return null;
  return /*#__PURE__*/React.createElement("div", {
    className: "other-kids mt-5 w-full max-w-sm text-left"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-500 dark:text-slate-400 mb-2"
  }, "\uB2E4\uB978 \uC544\uC774 \uBCF4\uAE30"), /*#__PURE__*/React.createElement(KidsPanel, {
    showJoin: false
  }));
};
const Header = ({
  dark,
  setDark
}) => {
  const {
    profile
  } = useAuth();
  const baby = useBaby();
  const toast = useToast();
  const [kidsOpen, setKidsOpen] = useState(false);
  return /*#__PURE__*/React.createElement("header", {
    className: "sticky top-0 z-30 bg-white/90 dark:bg-slate-800/90 backdrop-blur border-b border-slate-100 dark:border-slate-700"
  }, /*#__PURE__*/React.createElement("div", {
    className: "px-4 h-14 flex items-center justify-between"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => setKidsOpen(true),
    className: "kids-switch flex items-center gap-2 min-w-0 min-h-[44px] text-left",
    "aria-label": `${baby.name} — 아이 바꾸기`
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-2xl",
    "aria-hidden": "true"
  }, "\uD83C\uDF7C"), /*#__PURE__*/React.createElement("span", {
    className: "min-w-0"
  }, /*#__PURE__*/React.createElement("span", {
    className: "block font-bold text-slate-800 dark:text-white leading-tight truncate"
  }, baby.name, " ", /*#__PURE__*/React.createElement("span", {
    className: "text-slate-400 text-xs",
    "aria-hidden": "true"
  }, "\u25BE")), /*#__PURE__*/React.createElement("span", {
    className: "block text-[12px] text-slate-400 leading-tight"
  }, "\uC544\uAE30\uC218\uCCA9"))), /*#__PURE__*/React.createElement(KidsModal, {
    open: kidsOpen,
    onClose: () => setKidsOpen(false)
  }), /*#__PURE__*/React.createElement("div", {
    className: "flex items-center gap-1"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => setDark(!dark),
    "aria-label": dark ? "라이트 모드로 전환" : "다크 모드로 전환",
    className: "w-11 h-11 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700 text-xl"
  }, dark ? "☀️" : "🌙"), /*#__PURE__*/React.createElement("span", {
    className: "text-xs font-medium text-slate-600 dark:text-slate-300 leading-tight mr-1 truncate max-w-[90px]"
  }, profile ? profile.name : "..."), /*#__PURE__*/React.createElement("button", {
    onClick: () => {
      signOutApp();
      toast("로그아웃 되었습니다.");
    },
    "aria-label": "\uB85C\uADF8\uC544\uC6C3",
    className: "text-xs px-3 min-h-[44px] rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300"
  }, "\uB85C\uADF8\uC544\uC6C3"))));
};

/* ========================================================================
   8. 대시보드
   ======================================================================== */
// 빠른 메모
const QuickMemoModal = ({
  open,
  onClose
}) => {
  const {
    user,
    profile
  } = useAuth();
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setText("");
  }, [open]);
  const save = async () => {
    if (!text.trim()) {
      toast("메모를 입력하세요.", "error");
      return;
    }
    setBusy(true);
    try {
      await addRecord("memo", {
        text: text.trim(),
        at: TS()
      }, user, profile);
      toast("메모를 저장했어요.", "success");
      onClose();
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  return /*#__PURE__*/React.createElement(Modal, {
    open: open,
    onClose: onClose,
    title: "\uD83D\uDCDD \uBE60\uB978 \uBA54\uBAA8"
  }, /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement("textarea", {
    className: inputCls,
    rows: "4",
    value: text,
    onChange: e => setText(e.target.value),
    placeholder: "\uC608: \uD2B8\uB9BC \uC798\uD568 / \uCF67\uBB3C \uC57D\uAC04 / \uAE30\uBD84 \uC88B\uC74C",
    autoFocus: true
  }), /*#__PURE__*/React.createElement(Btn, {
    onClick: save,
    disabled: busy,
    className: "w-full"
  }, busy ? "저장 중..." : "메모 저장")));
};

/* 홈에서 수유·유축을 한 번에 적는 창.
   아기를 안고 한 손으로 누르는 상황이라 종류·쪽·양만 큰 버튼으로 고르고
   시각은 '지금' 으로 둔다. 시각을 고치거나 자세히 적으려면 기록 탭으로.
   기본값은 직전 기록(종류·양)과, 직수면 지난번 반대쪽을 미리 골라 둔다. */
const QUICK_ML = ["30", "60", "90", "120", "150", "180"];
const QUICK_OZ = ["1", "2", "3", "4", "5", "6"];
const QUICK_MIN = ["5", "10", "15", "20", "30"];
// 유축은 시작 시각으로 남긴다 — 끝내고 적으므로 걸린 분만큼 앞당긴다
const pumpStartAt = min => new Date(Date.now() - Math.min(1440, Math.max(0, min || 0)) * 60000);
const QuickFeedModal = ({
  open,
  onClose,
  mode = "feeding",
  recent
}) => {
  const {
    user,
    profile
  } = useAuth();
  const toast = useToast();
  const units = useUnits();
  const isPump = mode === "pump";
  const last = recent && recent[0];
  const lastBreast = recent && recent.find(r => r.kind === "breast" && r.side);
  const suggestSide = lastBreast ? lastBreast.side === "left" ? "right" : "left" : "left";
  const [kind, setKind] = useState("breast");
  const [side, setSide] = useState("left");
  const [amount, setAmount] = useState("");
  const [dur, setDur] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setKind(last && last.kind ? last.kind : "breast");
    setSide(isPump ? last && last.side || "both" : suggestSide);
    setAmount(last && last.amount ? String(units.mlToVol(last.amount)) : "");
    setDur("");
    setBusy(false);
  }, [open]);
  const presets = (units.vol === "oz" ? QUICK_OZ : QUICK_ML).map(v => ({
    value: v,
    label: v + units.volLabel
  }));
  const needAmount = isPump || kind !== "breast";
  const save = async () => {
    setBusy(true);
    try {
      const amt = amount ? units.volToMl(amount) : null;
      const d = dur ? Number(dur) : null;
      if (isPump) {
        await addRecordUndoable("pump", {
          side,
          amount: amt,
          durationMin: d,
          at: d ? pumpStartAt(d) : TS()
        }, user, profile, toast, `유축 기록 추가${amt ? ` · ${units.fmtVol(amt)}` : ""}`);
      } else {
        const label = {
          breast: "직수",
          expressed: "모유",
          formula: "분유",
          mixed: "혼합"
        }[kind] || "수유";
        await addRecordUndoable("feeding", {
          kind,
          side: kind === "breast" ? side : null,
          amount: amt,
          durationMin: d,
          at: TS()
        }, user, profile, toast, `${label} 수유 기록 추가${amt ? ` · ${units.fmtVol(amt)}` : ""}`);
      }
      onClose();
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  return /*#__PURE__*/React.createElement(Modal, {
    open: open,
    onClose: onClose,
    title: isPump ? "🤱 유축 (지금)" : "🍼 수유 (지금)"
  }, /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, !isPump && /*#__PURE__*/React.createElement(ChipGroup, {
    label: "\uC218\uC720 \uC885\uB958",
    value: kind,
    onChange: setKind,
    options: [{
      value: "breast",
      label: "🤱 직수"
    }, {
      value: "expressed",
      label: "🍼 모유"
    }, {
      value: "formula",
      label: "🍼 분유"
    }, {
      value: "mixed",
      label: "🥛 혼합"
    }]
  }), (isPump || kind === "breast") && /*#__PURE__*/React.createElement(ChipGroup, {
    label: isPump ? "유축 위치" : "수유 위치",
    value: side,
    onChange: setSide,
    options: [{
      value: "left",
      label: "왼쪽"
    }, {
      value: "right",
      label: "오른쪽"
    }, {
      value: "both",
      label: "양쪽"
    }]
  }), needAmount && /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement(ChipGroup, {
    label: `${isPump ? "유축량" : "수유량"} (${units.volLabel})`,
    value: amount,
    onChange: setAmount,
    options: presets
  }), /*#__PURE__*/React.createElement("input", {
    className: inputCls + " mt-2",
    type: "number",
    inputMode: "decimal",
    value: amount,
    onChange: e => setAmount(e.target.value),
    placeholder: "\uC9C1\uC811 \uC785\uB825",
    "aria-label": `${isPump ? "유축량" : "수유량"} 직접 입력`
  })), /*#__PURE__*/React.createElement(ChipGroup, {
    label: "\uAC78\uB9B0 \uC2DC\uAC04 (\uBD84, \uC120\uD0DD)",
    value: dur,
    onChange: v => setDur(v === dur ? "" : v),
    options: QUICK_MIN.map(v => ({
      value: v,
      label: v + "분"
    }))
  }), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uC2DC\uAC01\uC740 \uC9C0\uAE08\uC73C\uB85C \uC800\uC7A5\uB3FC\uC694. \uC2DC\uAC04\uC744 \uBC14\uAFB8\uB824\uBA74 \uAE30\uB85D \uD0ED\uC5D0\uC11C \uC801\uC5B4\uC8FC\uC138\uC694."), /*#__PURE__*/React.createElement(Btn, {
    onClick: save,
    disabled: busy,
    className: "w-full"
  }, busy ? "저장 중..." : isPump ? "유축 기록 저장" : "수유 기록 저장")));
};

/* 통계·내려받기용 읽기. 서버가 한 번에 1000줄까지만 주므로 나눠 읽는다. */
const fetchReportRecords = async (types, since, until) => {
  const all = [];
  for (let from = 0; from < 20000; from += 1000) {
    let q = sb.from("records").select("type,at,data").in("type", [...types]).gte("at", since);
    if (until) q = q.lt("at", until);
    const {
      data,
      error
    } = await q.order("at", {
      ascending: false
    }).range(from, from + 999);
    if (error) throw error;
    (data || []).forEach(r => all.push({
      ...(r.data || {}),
      type: r.type,
      at: r.at
    }));
    if (!data || data.length < 1000) break;
  }
  return all;
};
const copyReport = async (text, toast) => {
  try {
    await navigator.clipboard.writeText(text);
    toast("복사했어요. AI 대화창에 붙여 넣으세요.", "success");
  } catch (e) {
    toast("복사하지 못했어요. 파일로 받아 주세요.", "error");
  }
};
const saveReport = async (text, name) => {
  const file = new File([text], name, {
    type: "text/plain;charset=utf-8"
  });
  /* 아이폰은 공유 창으로 넘겨야 '파일에 저장' 이나 ChatGPT 로 보낼 수 있다 */
  if (navigator.canShare && navigator.canShare({
    files: [file]
  })) {
    try {
      await navigator.share({
        files: [file]
      });
      return;
    } catch (e) {
      if (e && e.name === "AbortError") return;
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

/* 🗂 고른 날짜의 전체 기록 받기. 먼저 불러온 뒤 복사·저장한다 —
   아이폰은 누른 직후가 아니면 공유 창과 복사를 막는다. */
const LogDownload = () => {
  const RP = window.TotoCore.Report;
  const baby = useBaby();
  const toast = useToast();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState(null);
  const load = async () => {
    if (from && to && from > to) {
      toast("시작 날짜가 끝 날짜보다 늦어요.", "error");
      return;
    }
    setBusy(true);
    setLog(null);
    try {
      const since = new Date(`${from || "2000-01-01"}T00:00:00`);
      let until = null;
      if (to) {
        until = new Date(`${to}T00:00:00`);
        until.setDate(until.getDate() + 1);
      }
      const recs = await fetchReportRecords(RP.LOG_TYPES, since.toISOString(), until && until.toISOString());
      if (recs.length >= 20000) toast("기록이 너무 많아 최근 20,000건만 담았어요.", "error");
      setLog(RP.dailyLog(recs, {
        from,
        to,
        birthDate: baby && baby.birthDate
      }));
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const pick = set => e => {
    set(e.target.value);
    setLog(null);
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "log-download space-y-2"
  }, /*#__PURE__*/React.createElement("h4", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200"
  }, "\uD83D\uDDC2 \uB0A0\uC9DC\uBCC4 \uC804\uCCB4 \uAE30\uB85D"), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-2"
  }, /*#__PURE__*/React.createElement("label", {
    className: "text-[12px] text-slate-400"
  }, "\uC2DC\uC791 (\uBE44\uC6B0\uBA74 \uCC98\uC74C\uBD80\uD130)", /*#__PURE__*/React.createElement("input", {
    type: "date",
    className: inputCls,
    value: from,
    onChange: pick(setFrom),
    "aria-label": "\uC2DC\uC791 \uB0A0\uC9DC"
  })), /*#__PURE__*/React.createElement("label", {
    className: "text-[12px] text-slate-400"
  }, "\uB05D (\uBE44\uC6B0\uBA74 \uC624\uB298\uAE4C\uC9C0)", /*#__PURE__*/React.createElement("input", {
    type: "date",
    className: inputCls,
    value: to,
    onChange: pick(setTo),
    "aria-label": "\uB05D \uB0A0\uC9DC"
  }))), /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    onClick: load,
    disabled: busy,
    className: "w-full text-sm py-2.5"
  }, busy ? "불러오는 중…" : "기록 불러오기"), log && (log.count === 0 ? /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-400"
  }, "\uADF8 \uAE30\uAC04\uC5D0\uB294 \uAE30\uB85D\uC774 \uC5C6\uC5B4\uC694.") : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-teal-600 dark:text-teal-400",
    role: "status"
  }, log.days, "\uC77C \xB7 ", log.count, "\uAC74 \uC900\uBE44\uB410\uC5B4\uC694."), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-2"
  }, /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    onClick: () => copyReport(log.text, toast),
    className: "text-sm py-2.5"
  }, "\uD83D\uDCCB \uC804\uCCB4 \uBCF5\uC0AC"), /*#__PURE__*/React.createElement(Btn, {
    onClick: () => saveReport(log.text, `육아기록_날짜별_${ymd(new Date())}.txt`),
    className: "text-sm py-2.5"
  }, "\u2B07\uFE0F \uC804\uCCB4 \uBC1B\uAE30")))));
};

/* 📅 일·주·월 통계 + AI 에게 보여줄 요약 내려받기.
   숫자만 담는다 (이름·메모·병원·약은 읽지도 않거나 버린다 — src/lib/report.ts). */
const PeriodReport = () => {
  const RP = window.TotoCore.Report;
  const baby = useBaby();
  const toast = useToast();
  const [period, setPeriod] = useState("day");
  const [records, setRecords] = useState(null);
  const [failed, setFailed] = useState("");
  useEffect(() => {
    let alive = true;
    setRecords(null);
    setFailed("");
    (async () => {
      try {
        const all = await fetchReportRecords(RP.REPORT_TYPES, RP.reportSince(period).toISOString());
        if (alive) setRecords(all);
      } catch (e) {
        if (alive) {
          setRecords([]);
          setFailed(errMsg(e));
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [period]);
  const report = records && !failed ? RP.buildReport(records, period) : null;
  const text = () => RP.reportToText(report, {
    birthDate: baby && baby.birthDate
  });
  const copy = () => copyReport(text(), toast);
  const save = () => saveReport(text(), `육아기록_${{
    day: "일별",
    week: "주별",
    month: "월별"
  }[period]}_${ymd(new Date())}.txt`);
  const many = period !== "day";
  return /*#__PURE__*/React.createElement("div", {
    className: "period-report space-y-2"
  }, /*#__PURE__*/React.createElement("h4", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200"
  }, "\uD83D\uDCC5 \uAE30\uAC04\uBCC4 \uD1B5\uACC4"), /*#__PURE__*/React.createElement(ChipGroup, {
    label: "\uBB36\uB294 \uB2E8\uC704",
    value: period,
    onChange: setPeriod,
    options: [{
      value: "day",
      label: "하루"
    }, {
      value: "week",
      label: "주간"
    }, {
      value: "month",
      label: "월간"
    }]
  }), !records ? /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-400"
  }, "\uBD88\uB7EC\uC624\uB294 \uC911\u2026") : failed ? /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-rose-500",
    role: "alert"
  }, "\uBD88\uB7EC\uC624\uC9C0 \uBABB\uD588\uC5B4\uC694. ", failed) : !report.rows.length ? /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-400"
  }, "\uC774 \uAE30\uAC04\uC5D0\uB294 \uAE30\uB85D\uC774 \uC5C6\uC5B4\uC694.") : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "max-h-80 overflow-y-auto space-y-2"
  }, report.rows.map(r => /*#__PURE__*/React.createElement("div", {
    key: r.label,
    className: "period-row bg-slate-50 dark:bg-slate-700/40 rounded-xl p-3 text-sm text-slate-600 dark:text-slate-300 space-y-0.5"
  }, /*#__PURE__*/React.createElement("p", {
    className: "font-bold text-slate-700 dark:text-slate-100"
  }, r.label, many && /*#__PURE__*/React.createElement("span", {
    className: "font-normal text-slate-400"
  }, " \xB7 \uAE30\uB85D ", r.recordedDays, "\uC77C")), /*#__PURE__*/React.createElement("p", null, "\uD83C\uDF7C \uBA39\uC778 \uC591 ", /*#__PURE__*/React.createElement("b", null, r.milkMl, "mL"), " \xB7 \uC9C1\uC218 ", r.breast.n, "\uD68C ", r.breast.min, "\uBD84"), /*#__PURE__*/React.createElement("p", null, "\uBD84\uC720 ", r.formula.n, "\uD68C ", r.formula.ml, "mL \xB7 \uBAA8\uC720 ", r.expressed.n, "\uD68C ", r.expressed.ml, "mL"), /*#__PURE__*/React.createElement("p", null, "\uD83E\uDD31 \uC720\uCD95 ", r.pump.n, "\uD68C ", r.pump.ml, "mL"), /*#__PURE__*/React.createElement("p", null, "\uD83D\uDE34 \uC7A0 ", RP.minutesText(r.sleep.min), " \xB7 \uD83D\uDCA7 \uC18C\uBCC0 ", r.diaper.pee, " \xB7 \uD83D\uDCA9 \uB300\uBCC0 ", r.diaper.poo), many && /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-teal-600 dark:text-teal-400"
  }, "\uD558\uB8E8 \uD3C9\uADE0 ", RP.perDay(r.milkMl, r), "mL \xB7 \uC720\uCD95 ", RP.perDay(r.pump.ml, r), "mL \xB7 \uC18C\uBCC0 ", RP.perDay(r.diaper.pee, r), " \xB7 \uB300\uBCC0 ", RP.perDay(r.diaper.poo, r))))), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-2"
  }, /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    onClick: copy,
    className: "text-sm py-2.5"
  }, "\uD83D\uDCCB AI\uC6A9 \uBCF5\uC0AC"), /*#__PURE__*/React.createElement(Btn, {
    onClick: save,
    className: "text-sm py-2.5"
  }, "\u2B07\uFE0F \uD30C\uC77C\uB85C \uBC1B\uAE30")), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uC22B\uC790\uB9CC \uB2F4\uC544\uC694. \uC774\uB984\xB7\uBA54\uBAA8\xB7\uBCD1\uC6D0\xB7\uC57D \uAE30\uB85D\uC740 \uBE60\uC838\uC694.")));
};

// 상세 통계 (수면 패턴 · 시간대별 수유 · 주간/월간 리포트)
const StatsModal = ({
  open,
  onClose
}) => {
  const feedings = useRecords("feeding", 400);
  const sleeps = useRecords("sleep", 400);
  const diapers = useRecords("diaper", 400);
  if (!open) return null;
  const clamp = r => Math.min(1440, Math.max(0, r.durationMin || 0));
  const cut14 = Date.now() - 14 * 86400000;
  const hourly = Array.from({
    length: 24
  }, (_, h) => ({
    h: h + "시",
    수유: 0
  }));
  (feedings || []).forEach(r => {
    const d = toDate(r.at);
    if (d && d.getTime() >= cut14) hourly[d.getHours()].수유++;
  });
  const done = (sleeps || []).filter(r => r.end);
  const napMin = done.filter(r => r.naptype !== "night").reduce((s, r) => s + clamp(r), 0);
  const nightMin = done.filter(r => r.naptype === "night").reduce((s, r) => s + clamp(r), 0);
  const nights = done.filter(r => r.naptype === "night");
  const avgHour = (arr, fn) => {
    const hs = arr.map(fn).filter(h => h != null);
    return hs.length ? hs.reduce((a, b) => a + b, 0) / hs.length : null;
  };
  const fmtHH = h => h == null ? "-" : `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.round(h % 1 * 60) % 60).padStart(2, "0")}`;
  const avgBed = avgHour(nights, r => {
    const d = toDate(r.start);
    return d ? d.getHours() + d.getMinutes() / 60 : null;
  });
  const avgWake = avgHour(nights, r => {
    const d = toDate(r.end);
    return d ? d.getHours() + d.getMinutes() / 60 : null;
  });
  const napRatio = napMin + nightMin ? Math.round(napMin / (napMin + nightMin) * 100) : 0;
  const report = days => {
    const c = Date.now() - days * 86400000;
    const f = (feedings || []).filter(r => toDate(r.at) >= c).length;
    const dp = (diapers || []).filter(r => toDate(r.at) >= c).length;
    const sl = done.filter(r => toDate(r.at) >= c).reduce((s, r) => s + clamp(r), 0) / 60;
    return {
      f: (f / days).toFixed(1),
      dp: (dp / days).toFixed(1),
      sl: (sl / days).toFixed(1)
    };
  };
  const r7 = report(7),
    r30 = report(30);
  return /*#__PURE__*/React.createElement(Modal, {
    open: open,
    onClose: onClose,
    title: "\uD83D\uDCCA \uC0C1\uC138 \uD1B5\uACC4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "space-y-5"
  }, /*#__PURE__*/React.createElement(PeriodReport, null), /*#__PURE__*/React.createElement(LogDownload, null), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h4", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200 mb-2"
  }, "\uD558\uB8E8 \uD3C9\uADE0 (\uC8FC\uAC04 / \uC6D4\uAC04)"), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-3 gap-2 text-center"
  }, [["🍼 수유", r7.f + "회", r30.f + "회"], ["😴 수면", r7.sl + "h", r30.sl + "h"], ["👶 기저귀", r7.dp + "회", r30.dp + "회"]].map(([l, a, b]) => /*#__PURE__*/React.createElement("div", {
    key: l,
    className: "bg-slate-50 dark:bg-slate-700/40 rounded-xl py-2"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, l), /*#__PURE__*/React.createElement("p", {
    className: "text-sm font-bold text-teal-600"
  }, a), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uC6D4 ", b))))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h4", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200 mb-2"
  }, "\uD83D\uDE34 \uC218\uBA74 \uD328\uD134"), /*#__PURE__*/React.createElement("div", {
    className: "text-sm text-slate-600 dark:text-slate-300 space-y-1"
  }, /*#__PURE__*/React.createElement("p", null, "\uB0AE\uC7A0 ", hm(napMin), " \xB7 \uBC24\uC7A0 ", hm(nightMin), " ", /*#__PURE__*/React.createElement("span", {
    className: "text-slate-400"
  }, "(\uB0AE\uC7A0 \uBE44\uC728 ", napRatio, "%)")), /*#__PURE__*/React.createElement("p", null, "\uD3C9\uADE0 \uCDE8\uCE68 ", /*#__PURE__*/React.createElement("b", null, fmtHH(avgBed)), " \xB7 \uD3C9\uADE0 \uAE30\uC0C1 ", /*#__PURE__*/React.createElement("b", null, fmtHH(avgWake))))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h4", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200 mb-2"
  }, "\uD83C\uDF7C \uC2DC\uAC04\uB300\uBCC4 \uC218\uC720 (\uCD5C\uADFC 14\uC77C)"), /*#__PURE__*/React.createElement("div", {
    style: {
      width: "100%",
      height: 170
    }
  }, /*#__PURE__*/React.createElement(ResponsiveContainer, null, /*#__PURE__*/React.createElement(BarChart, {
    data: hourly,
    margin: {
      top: 5,
      right: 5,
      left: -24,
      bottom: 0
    }
  }, /*#__PURE__*/React.createElement(CartesianGrid, {
    strokeDasharray: "3 3",
    stroke: "#e2e8f0"
  }), /*#__PURE__*/React.createElement(XAxis, {
    dataKey: "h",
    tick: {
      fontSize: 12
    },
    interval: 2
  }), /*#__PURE__*/React.createElement(YAxis, {
    tick: {
      fontSize: 12
    },
    allowDecimals: false
  }), /*#__PURE__*/React.createElement(Tooltip, null), /*#__PURE__*/React.createElement(Bar, {
    dataKey: "\uC218\uC720",
    fill: "#14b8a6",
    radius: [3, 3, 0, 0]
  })))), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uC790\uC8FC \uBA39\uB294 \uC2DC\uAC04\uB300\uB97C \uD30C\uC545\uD574 \uC218\uC720 \uB9AC\uB4EC\uC744 \uC7A1\uC544\uBCF4\uC138\uC694."))));
};

/* 🐣 태어났어요 — 출생일·시각을 아기 정보에 넣는 창.
   D-day 와 홈 화면은 '아기 정보의 출생일' 로만 바뀐다. 다이어리의 "세상에
   온 날" 을 적어도 D-day 는 그대로였고, 실제로 그 둘을 헷갈렸다
   (2026-12-08). 그래서 출산 전 홈 맨 위에 이 버튼을 두고, 날짜와 시각을
   한 번에 받는다. 시각은 선택이지만 첫 이틀 "태어난 지 N시간" 에 쓴다.
   다이어리 "세상에 온 날" 이 비어 있으면 같은 시각으로 함께 적어 둔다. */
const BornModal = ({
  open,
  onClose,
  birthGrowth
}) => {
  const {
    user,
    profile
  } = useAuth();
  const toast = useToast();
  const baby = useBaby();
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [weight, setWeight] = useState("");
  const [height, setHeight] = useState("");
  const [head, setHead] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  useEffect(() => {
    if (!open) return;
    const n = new Date();
    setDate(baby.birthDate || ymd(n));
    setTime(baby.birthTime || `${pad2(n.getHours())}:${pad2(n.getMinutes())}`);
    // 이미 적은 출생 측정값이 있으면 채워서 고칠 수 있게
    setWeight(birthGrowth && birthGrowth.weight != null ? String(birthGrowth.weight) : "");
    setHeight(birthGrowth && birthGrowth.height != null ? String(birthGrowth.height) : "");
    setHead(birthGrowth && birthGrowth.head != null ? String(birthGrowth.head) : "");
    setErr(null);
    setBusy(false);
  }, [open]);
  const num = v => v === "" ? null : Number(v);
  const save = async () => {
    if (!date) {
      setErr("출생일을 골라주세요.");
      return;
    }
    if (date > ymd(new Date())) {
      setErr("출생일이 오늘보다 뒤예요. 날짜를 확인해주세요.");
      return;
    }
    if (time && !isValidHm(time)) {
      setErr("시각은 00:00~23:59 사이로 적어주세요.");
      return;
    }
    for (const [v, nm, lo, hi] of [[weight, "몸무게", 0.3, 10], [height, "키", 20, 80], [head, "머리둘레", 20, 50]]) {
      if (v !== "" && !(Number(v) >= lo && Number(v) <= hi)) {
        setErr(`${nm}가 이상해요 (${lo}~${hi} 사이). 단위를 확인해주세요.`);
        return;
      }
    }
    setErr(null);
    setBusy(true);
    try {
      await COL.settings().set({
        birthDate: date,
        birthTime: time || ""
      }, {
        merge: true
      });
      const bornAt = new Date(`${date}T${time && isValidHm(time) ? time : "00:00"}:00`);
      /* 출생 몸무게·키는 성장 기록의 첫 점(생후 0일)이다 — 따로 두면 성장
         곡선이 출생부터 그려지지 않는다. 그날 기록이 이미 있으면 그 기록을 고친다. */
      if (weight !== "" || height !== "" || head !== "") {
        const vals = {
          weight: num(weight),
          height: num(height),
          head: num(head)
        };
        if (birthGrowth) await COL.records().doc(birthGrowth.id).update({
          ...vals,
          at: bornAt
        });else await addRecord("growth", {
          ...vals,
          at: bornAt
        }, user, profile);
      }
      // 다이어리 첫 칸이 비어 있으면 같은 시각으로 채운다 (있으면 손대지 않는다)
      try {
        const snap = await COL.records().where("type", "==", "milestone").get();
        const has = snap.docs.some(d => d.data().slot === "born");
        if (!has) await addRecord("milestone", {
          title: "세상에 온 날",
          note: null,
          image: null,
          slot: "born",
          at: bornAt
        }, user, profile);
      } catch (e) {
        console.warn("다이어리 자동 기록 실패(계속 진행):", e && e.message);
      }
      toast(`${baby.name} 태어난 걸 축하해요 🎉 홈이 생후 화면으로 바뀌어요.`, "success", {
        ms: 6000
      });
      onClose();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return /*#__PURE__*/React.createElement(Modal, {
    open: open,
    onClose: onClose,
    title: "\uD83D\uDC23 \uD0DC\uC5B4\uB0AC\uC5B4\uC694!"
  }, /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-500 dark:text-slate-400"
  }, "\uCD9C\uC0DD\uC77C\uC744 \uB123\uC73C\uBA74 D-day \uAC00 \"\uC0DD\uD6C4 N\uC77C\" \uB85C \uBC14\uB00C\uACE0 \uC218\uC720\xB7\uC218\uBA74 \uBE60\uB978 \uC785\uB825\uC774 \uD648\uC5D0 \uB098\uC640\uC694."), /*#__PURE__*/React.createElement(Field, {
    label: "\uCD9C\uC0DD\uC77C"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls + " w-full",
    type: "date",
    value: date,
    max: ymd(new Date()),
    onChange: e => setDate(e.target.value)
  })), /*#__PURE__*/React.createElement(Field, {
    label: "\uCD9C\uC0DD \uC2DC\uAC01 (\uC120\uD0DD)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls + " w-full",
    type: "time",
    value: time,
    onChange: e => setTime(e.target.value)
  })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("p", {
    className: "text-sm font-medium text-slate-600 dark:text-slate-300 mb-1.5"
  }, "\uD0DC\uC5B4\uB0A0 \uB54C \uC7B0 \uAC83 (\uC120\uD0DD \xB7 \uC131\uC7A5 \uAE30\uB85D \uCCAB \uC904\uC5D0 \uB4E4\uC5B4\uAC00\uC694)"), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-3 gap-2"
  }, /*#__PURE__*/React.createElement(Field, {
    label: "\uBAB8\uBB34\uAC8C (kg)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "number",
    inputMode: "decimal",
    step: "0.01",
    value: weight,
    onChange: e => setWeight(e.target.value),
    placeholder: "3.2"
  })), /*#__PURE__*/React.createElement(Field, {
    label: "\uD0A4 (cm)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "number",
    inputMode: "decimal",
    step: "0.1",
    value: height,
    onChange: e => setHeight(e.target.value),
    placeholder: "50"
  })), /*#__PURE__*/React.createElement(Field, {
    label: "\uBA38\uB9AC\uB458\uB808 (cm)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "number",
    inputMode: "decimal",
    step: "0.1",
    value: head,
    onChange: e => setHead(e.target.value),
    placeholder: "34"
  })))), err && /*#__PURE__*/React.createElement("p", {
    role: "alert",
    className: "text-xs text-rose-500"
  }, err), /*#__PURE__*/React.createElement(Btn, {
    onClick: save,
    disabled: busy,
    className: "w-full"
  }, busy ? "저장 중..." : "🎉 출생 기록 저장"), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uB098\uC911\uC5D0 \uB354\uBCF4\uAE30 \u2192 \uC544\uAE30 \uC815\uBCF4\uC5D0\uC11C \uACE0\uCE60 \uC218 \uC788\uC5B4\uC694.")));
};

/* 홈은 시기에 따라 전혀 다른 화면이다. 예전에는 한 컴포넌트가 출산 후에
   쓰는 7개 기록 구독을 전부 연 뒤 출산 전 화면을 그렸다 — 지금 또또네가
   매일 여는 화면이 필요도 없는 조회 6개가 끝나길 기다렸다.
   이제 시기만 고르고, 각 화면이 제 것만 구독한다. */
const Dashboard = ({
  go,
  onCapture,
  openUpload
}) => {
  const ageInfo = useBabyAge();
  const ready = useBabyReady();
  // 아기 정보가 오기 전에 고르면 태어난 아기네도 출산 전 홈이 잠깐 떴다
  if (!ready) return /*#__PURE__*/React.createElement(Spinner, {
    label: "\uBD88\uB7EC\uC624\uB294 \uC911..."
  });
  return ageInfo.mode === "born" ? /*#__PURE__*/React.createElement(BornHome, {
    go: go,
    onCapture: onCapture,
    openUpload: openUpload
  }) : /*#__PURE__*/React.createElement(PregnantHome, {
    go: go,
    onCapture: onCapture
  });
};
const PregnantHome = ({
  go,
  onCapture
}) => {
  const ageInfo = useBabyAge();
  const baby = useBaby();
  const {
    isAdmin
  } = useAuth();
  const prenatals = useRecords("prenatal", 20); // 출산 전 홈에 보여줄 초음파 기록
  const [memoOpen, setMemoOpen] = useState(false);
  const [bornOpen, setBornOpen] = useState(false);
  const lastUs = prenatals && prenatals.length ? prenatals[0] : null;

  /* ── 출산 전 홈 ──────────────────────────────────────────────────
     볼 게 D-day 와 초음파뿐인 시기다. 그 둘을 크게 앞에 둔다.
     수유·수면·기저귀 화면은 사라진 게 아니라 '기록' 탭에 그대로 있다. */
  return /*#__PURE__*/React.createElement("div", {
    className: "tablet-home p-4 space-y-4 pb-safe"
  }, /*#__PURE__*/React.createElement("h1", {
    className: "sr-only"
  }, "\uD648"), /*#__PURE__*/React.createElement(Card, {
    className: "p-6 text-center bg-gradient-to-br from-violet-50 to-teal-50 dark:from-slate-800 dark:to-slate-800"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-500 dark:text-slate-400"
  }, baby.name), ageInfo.daysLeft > 0 ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("p", {
    className: "text-5xl font-black text-violet-500 mt-1 tabular-nums"
  }, "D-", ageInfo.daysLeft), /*#__PURE__*/React.createElement("p", {
    className: "text-base font-bold text-slate-700 dark:text-slate-200 mt-2"
  }, ageInfo.label), baby.dueDate && /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 mt-1"
  }, fmtDate(new Date(baby.dueDate)), " \uCD9C\uC0B0 \uC608\uC815")) : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("p", {
    className: "text-3xl font-black text-violet-500 mt-1"
  }, ageInfo.label), /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-500 mt-2"
  }, "\uC608\uC815\uC77C\uC774 \uC9C0\uB0AC\uC5B4\uC694. \uACE7 \uB9CC\uB098\uC694 \uD83D\uDC9C"))), isAdmin ? /*#__PURE__*/React.createElement(Btn, {
    variant: "primary",
    onClick: () => setBornOpen(true),
    className: "w-full text-base py-4"
  }, "\uD83D\uDC23 ", baby.name, " \uD0DC\uC5B4\uB0AC\uC5B4\uC694!") : /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 text-center"
  }, "\uC544\uAE30\uAC00 \uD0DC\uC5B4\uB098\uBA74 \uAD00\uB9AC\uC790(\uC5C4\uB9C8\xB7\uC544\uBE60)\uAC00 \uCD9C\uC0DD\uC77C\uC744 \uB123\uC5B4\uC694. \uADF8\uB7EC\uBA74 \uD648\uC774 \uBC14\uB01D\uB2C8\uB2E4."), /*#__PURE__*/React.createElement(BornModal, {
    open: bornOpen,
    onClose: () => setBornOpen(false)
  }), /*#__PURE__*/React.createElement("button", {
    className: "w-full text-left",
    onClick: () => go("records", "prenatal")
  }, /*#__PURE__*/React.createElement(Card, {
    className: "p-4 active:scale-[.99] transition"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white"
  }, "\uD83D\uDD2C \uCD5C\uADFC \uCD08\uC74C\uD30C"), /*#__PURE__*/React.createElement("span", {
    className: "text-[12px] text-teal-600 dark:text-teal-400"
  }, "\uC804\uCCB4 \uBCF4\uAE30 \u203A")), lastUs ? /*#__PURE__*/React.createElement("div", {
    className: "mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600 dark:text-slate-300"
  }, /*#__PURE__*/React.createElement("span", null, /*#__PURE__*/React.createElement("b", null, lastUs.week, "\uC8FC")), lastUs.efw != null && /*#__PURE__*/React.createElement("span", null, "\uCD94\uC815\uCCB4\uC911 ", lastUs.efw, "g"), lastUs.fhr != null && /*#__PURE__*/React.createElement("span", null, "\uC2EC\uBC15 ", lastUs.fhr, "bpm"), /*#__PURE__*/React.createElement("span", {
    className: "text-slate-400"
  }, fmtDate(lastUs.at))) : /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-400 mt-2"
  }, "\uC544\uC9C1 \uC5C6\uC5B4\uC694. \uAC80\uC9C4 \uB2E4\uB140\uC624\uBA74 \uC801\uC5B4\uB450\uBA74 \uC88B\uC544\uC694."))), /*#__PURE__*/React.createElement(Card, {
    className: "quick-panel p-3"
  }, /*#__PURE__*/React.createElement("div", {
    className: "quick-heading mb-2"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm font-semibold"
  }, "\uBE60\uB978 \uC785\uB825"), /*#__PURE__*/React.createElement("button", {
    className: "quick-camera",
    onClick: onCapture
  }, "\uD83D\uDCF7 \uC0AC\uC9C4 \uCC0D\uAE30")), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-3 gap-2"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => go("records", "prenatal"),
    className: "flex flex-col items-center gap-1 py-3 rounded-xl bg-teal-50 dark:bg-teal-900/30 active:scale-95 transition"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-xl",
    "aria-hidden": "true"
  }, "\uD83D\uDD2C"), /*#__PURE__*/React.createElement("span", {
    className: "text-[12px] text-slate-600 dark:text-slate-300"
  }, "\uCD08\uC74C\uD30C")), /*#__PURE__*/React.createElement("button", {
    onClick: () => setMemoOpen(true),
    className: "flex flex-col items-center gap-1 py-3 rounded-xl bg-violet-50 dark:bg-violet-900/30 active:scale-95 transition"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-xl",
    "aria-hidden": "true"
  }, "\uD83D\uDCDD"), /*#__PURE__*/React.createElement("span", {
    className: "text-[12px] text-slate-600 dark:text-slate-300"
  }, "\uBA54\uBAA8")), /*#__PURE__*/React.createElement("button", {
    onClick: () => go("letters"),
    className: "flex flex-col items-center gap-1 py-3 rounded-xl bg-rose-50 dark:bg-rose-900/30 active:scale-95 transition"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-xl",
    "aria-hidden": "true"
  }, "\uD83D\uDC8C"), /*#__PURE__*/React.createElement("span", {
    className: "text-[12px] text-slate-600 dark:text-slate-300"
  }, "\uD3B8\uC9C0")))), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-3"
  }, /*#__PURE__*/React.createElement(Btn, {
    variant: "primary",
    onClick: () => go("records", "milestone")
  }, "\uD83D\uDCD6 \uB2E4\uC774\uC5B4\uB9AC"), /*#__PURE__*/React.createElement(Btn, {
    variant: "lavender",
    onClick: () => go("records", "health")
  }, "\uD83E\uDE7A \uAC74\uAC15 \uAE30\uB85D")), /*#__PURE__*/React.createElement(QuickMemoModal, {
    open: memoOpen,
    onClose: () => setMemoOpen(false)
  }), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 text-center px-4 leading-relaxed"
  }, "\uC218\uC720\xB7\uC218\uBA74\xB7\uAE30\uC800\uADC0 \uAE30\uB85D\uC740 \uD0DC\uC5B4\uB09C \uB4A4 \uD648\uC5D0 \uB098\uD0C0\uB098\uC694.", /*#__PURE__*/React.createElement("br", null), "\uC9C0\uAE08\uB3C4 '\uAE30\uB85D' \uD0ED\uC5D0\uC11C \uBBF8\uB9AC \uC368\uBCFC \uC218 \uC788\uC5B4\uC694."));
};
const BornHome = ({
  go,
  onCapture,
  openUpload
}) => {
  const {
    user,
    profile
  } = useAuth();
  const parent = useIsParent();
  const toast = useToast();
  const units = useUnits();
  const [statsOpen, setStatsOpen] = useState(false);
  const feedings = useRecords("feeding");
  const sleeps = useRecords("sleep");
  const diapers = useRecords("diaper");
  const pumps = useRecords("pump", 50);
  const solids = useRecords("solid", 50);
  const meds = useRecords("med", 50);
  const growths = useRecords("growth", 50);
  // 최근 사진 — 최근 12장만 받아 볼 수 있는 것 3장을 고른다
  const recentPhotos = usePhotos(12);
  const ageInfo = useBabyAge();
  const baby = useBaby();
  const {
    isAdmin
  } = useAuth();
  const [bornOpen, setBornOpen] = useState(false);
  // 출생일에 잰 성장 기록 = 출생 몸무게·키
  const birthGrowth = (growths || []).find(r => baby.birthDate && ymd(toDate(r.at)) === baby.birthDate) || null;
  const now = useNow(30000);
  const [memoOpen, setMemoOpen] = useState(false);
  const [feedOpen, setFeedOpen] = useState(false);
  const [pumpOpen, setPumpOpen] = useState(false);
  const [qbusy, setQbusy] = useState(false);

  // 홈 빠른 입력
  /* 수면은 한 버튼이 시작·기상을 겸한다. 자는 중이면 '기상', 아니면 '수면
     시작'. 낮/밤은 시각으로 고른다(저녁 7시~아침 7시는 밤잠) — 밤에 아기
     재우며 종류를 고르게 하지 않는다. 기록 탭의 수면 타이머와 같은 기록이다. */
  const ongoingSleep = sleeps && sleeps.find(r => !r.end);
  const quickSleep = async () => {
    setQbusy(true);
    try {
      if (ongoingSleep) {
        const startD = toDate(ongoingSleep.start);
        if (!startD) {
          toast("시작 시각 기록 중이에요. 잠시 후 다시 눌러주세요.", "error");
          return;
        }
        const min = Math.min(24 * 60, Math.max(1, Math.round((Date.now() - startD) / 60000)));
        await COL.records().doc(ongoingSleep.id).update({
          end: TS(),
          durationMin: min
        });
        toast(`일어났어요 😊 · ${hm(min)} 잤어요`, "success");
      } else {
        const h = new Date().getHours();
        const naptype = h >= 19 || h < 7 ? "night" : "nap";
        await addRecordUndoable("sleep", {
          naptype,
          start: TS(),
          end: null,
          at: TS()
        }, user, profile, toast, `수면 시작 😴 (${napKindLabel(naptype)})`);
      }
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setQbusy(false);
    }
  };
  const quickDiaper = async t => {
    setQbusy(true);
    try {
      await addRecordUndoable("diaper", {
        diaperType: t,
        color: null,
        at: TS()
      }, user, profile, toast, "기저귀 기록 추가");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setQbusy(false);
    }
  };
  const quickRepeatFeed = async () => {
    const lf = feedings && feedings[0];
    if (!lf) {
      go("records", "feeding");
      return;
    }
    setQbusy(true);
    try {
      await addRecordUndoable("feeding", {
        kind: lf.kind,
        side: lf.side || null,
        amount: lf.amount || null,
        durationMin: lf.durationMin || null,
        at: TS()
      }, user, profile, toast, "직전 수유와 동일하게 기록");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setQbusy(false);
    }
  };
  if (!feedings || !sleeps || !diapers) return /*#__PURE__*/React.createElement(Spinner, {
    label: "\uBD88\uB7EC\uC624\uB294 \uC911..."
  });
  const today = new Date();
  const tF = feedings.filter(r => isSameDay(r.at, today));
  const tD = diapers.filter(r => isSameDay(r.at, today));
  // 자정 넘긴 밤잠도 포함: 시작 또는 종료가 오늘인 완료 수면
  const tS = sleeps.filter(r => r.end && (isSameDay(r.at, today) || isSameDay(r.end, today)));
  const clampMin = r => Math.min(24 * 60, Math.max(0, r.durationMin || 0)); // 잘못 저장된 값 보정
  const sleepMin = tS.reduce((s, r) => s + clampMin(r), 0);

  // 마지막 수유 & 다음 예상 (최근 간격 평균 기반)
  const lastFeed = feedings[0];
  const lastFeedDate = lastFeed ? toDate(lastFeed.at) : null;
  const intervals = [];
  for (let i = 0; i < Math.min(feedings.length - 1, 6); i++) {
    const d = toDate(feedings[i].at) - toDate(feedings[i + 1].at);
    if (d > 0) intervals.push(d);
  }
  const avgMs = intervals.length ? Math.max(5400000, intervals.reduce((a, b) => a + b, 0) / intervals.length) : 3 * 3600000;
  const nextFeed = lastFeedDate ? new Date(lastFeedDate.getTime() + avgMs) : null;
  // 3시간 초과(임상 권고) 경고 — 조리원에 있는 동안은 수유를 조리원이 챙겨서 기록이 없다 → 시작일부터
  const overdue = feedAlertOn(baby, now) && lastFeedDate && now - lastFeedDate.getTime() > 3 * 3600000;

  // 최근 7일 통계
  const weekly = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = ymd(d);
    const sl = sleeps.filter(r => r.end && (ymd(r.at) === key || r.end && ymd(r.end) === key)).reduce((s, r) => s + clampMin(r), 0) / 60;
    weekly.push({
      day: d.toLocaleDateString("ko-KR", {
        weekday: "short"
      }),
      수유: feedings.filter(r => ymd(r.at) === key).length,
      기저귀: diapers.filter(r => ymd(r.at) === key).length,
      수면: +sl.toFixed(1)
    });
  }
  const avg = k => weekly.reduce((s, d) => s + d[k], 0) / 7;

  // 최근 사진 3장 — 초음파 제외, 내가 볼 수 있는 것만, 촬영일 최신순
  const recent = (recentPhotos || []).filter(p => p.category !== "ultrasound" && p.vis !== "pending" && canSeePhoto(p, user.uid, isAdmin, parent)).sort((a, b) => (toDate(b.takenAt || b.createdAt) || 0) - (toDate(a.takenAt || a.createdAt) || 0)).slice(0, 3);

  /* ── 출산 후 홈 ───────────────────────────────────────────────── */
  return /*#__PURE__*/React.createElement("div", {
    className: "tablet-home p-4 space-y-4 pb-safe"
  }, /*#__PURE__*/React.createElement("h1", {
    className: "sr-only"
  }, "\uD648"), /*#__PURE__*/React.createElement(Card, {
    className: "p-5 bg-gradient-to-br from-teal-50 to-violet-50 dark:from-slate-800 dark:to-slate-800"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-500 dark:text-slate-400"
  }, baby.name), /*#__PURE__*/React.createElement("p", {
    className: "text-2xl font-bold text-slate-800 dark:text-white mt-0.5"
  }, ageInfo.label), (() => {
    // 첫 이틀은 시간 단위가 더 와닿는다 — 출생 시각이 있을 때만
    const since = sinceBirth(baby, new Date(now));
    const born = birthMoment(baby);
    return /*#__PURE__*/React.createElement(React.Fragment, null, since && /*#__PURE__*/React.createElement("p", {
      className: "text-sm text-violet-500 mt-0.5 font-medium"
    }, since), born && /*#__PURE__*/React.createElement("p", {
      className: "text-[12px] text-slate-400 mt-1"
    }, "\uD83D\uDC23 ", fmtDot(born), baby.birthTime ? ` ${fmtTime(born)}` : "", " \uCD9C\uC0DD"), birthGrowth && (birthGrowth.weight != null || birthGrowth.height != null) ? /*#__PURE__*/React.createElement("p", {
      className: "text-[12px] text-slate-400"
    }, "\u2696\uFE0F ", [birthGrowth.weight != null && `${birthGrowth.weight}kg`, birthGrowth.height != null && `${birthGrowth.height}cm`, birthGrowth.head != null && `머리 ${birthGrowth.head}cm`].filter(Boolean).join(" · "), isAdmin && /*#__PURE__*/React.createElement("button", {
      onClick: () => setBornOpen(true),
      className: "ml-2 underline min-h-[44px]",
      "aria-label": "\uCD9C\uC0DD \uC815\uBCF4 \uACE0\uCE58\uAE30"
    }, "\uACE0\uCE58\uAE30")) : isAdmin && growths && ageInfo.days <= 60 && /*#__PURE__*/React.createElement("button", {
      onClick: () => setBornOpen(true),
      className: "mt-1 text-[12px] text-teal-600 dark:text-teal-400 underline min-h-[44px]"
    }, "\u2696\uFE0F \uCD9C\uC0DD \uBAB8\uBB34\uAC8C\xB7\uD0A4 \uC801\uAE30"));
  })(), (() => {
    // 다가오는 기념일 D-day (한 달 · 50일 · 100일 · 6개월 · 200일 · 300일 · 돌) — 축하 중엔 아래 카드가 대신한다
    const r = milestoneNow(baby.birthDate, ymd(new Date(now)));
    return r.next && !r.current ? /*#__PURE__*/React.createElement("p", {
      className: "text-sm text-teal-600 mt-1 font-medium"
    }, "\uD83C\uDF82 ", r.next.label, "\uAE4C\uC9C0 D-", r.dLeft) : null;
  })()), /*#__PURE__*/React.createElement(MilestoneCard, null), isAdmin && /*#__PURE__*/React.createElement(EgressAlert, null), /*#__PURE__*/React.createElement(Card, {
    className: `p-4 ${overdue ? "ring-2 ring-amber-400" : ""}`
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-500 dark:text-slate-400"
  }, "\uB9C8\uC9C0\uB9C9 \uC218\uC720"), /*#__PURE__*/React.createElement("p", {
    className: "font-bold text-slate-800 dark:text-white"
  }, lastFeedDate ? ago(lastFeedDate) : "기록 없음")), /*#__PURE__*/React.createElement("div", {
    className: "text-right"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-500 dark:text-slate-400"
  }, "\uB2E4\uC74C \uC608\uC0C1"), /*#__PURE__*/React.createElement("p", {
    className: `font-bold ${overdue ? "text-amber-500" : "text-teal-500"}`
  }, nextFeed ? fmtTime(nextFeed) : "-"))), overdue && /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-amber-600 dark:text-amber-400 mt-2 bg-amber-50 dark:bg-amber-900/30 rounded-lg px-3 py-2"
  }, "\uB9C8\uC9C0\uB9C9 \uC218\uC720\uC5D0\uC11C 3\uC2DC\uAC04\uC774 \uC9C0\uB0AC\uC5B4\uC694. \uC2E0\uC0DD\uC544\uB294 \uBCF4\uD1B5 2~3\uC2DC\uAC04 \uAC04\uACA9\uC73C\uB85C \uBA39\uB294\uB2E4\uACE0 \uD574\uC694. \uC798 \uC790\uACE0 \uC788\uB2E4\uBA74 \uAE68\uC6B0\uC9C0 \uC54A\uC544\uB3C4 \uAD1C\uCC2E\uC2B5\uB2C8\uB2E4.")), /*#__PURE__*/React.createElement(Card, {
    className: "quick-panel p-3"
  }, /*#__PURE__*/React.createElement("div", {
    className: "quick-heading mb-2"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm font-semibold"
  }, "\uBE60\uB978 \uC785\uB825"), /*#__PURE__*/React.createElement("button", {
    className: "quick-camera",
    onClick: onCapture
  }, "\uD83D\uDCF7 \uC0AC\uC9C4 \uCC0D\uAE30")), (() => {
    const qcls = bg => `flex flex-col items-center gap-1 py-2.5 rounded-xl ${bg} active:scale-95 transition disabled:opacity-50`;
    const lbl = "text-[12px] text-slate-600 dark:text-slate-300";
    const sleepStart = ongoingSleep && toDate(ongoingSleep.start);
    const sleepMin = sleepStart ? Math.max(0, Math.floor((now - sleepStart) / 60000)) : null;
    return /*#__PURE__*/React.createElement("div", {
      className: "grid grid-cols-4 gap-2"
    }, /*#__PURE__*/React.createElement("button", {
      disabled: qbusy,
      onClick: quickSleep,
      "aria-label": ongoingSleep ? "기상 (수면 종료)" : "수면 시작",
      className: qcls(ongoingSleep ? "bg-violet-100 dark:bg-violet-900/50 ring-2 ring-violet-300 dark:ring-violet-600" : "bg-violet-50 dark:bg-violet-900/30")
    }, /*#__PURE__*/React.createElement("span", {
      className: "text-xl",
      "aria-hidden": "true"
    }, ongoingSleep ? "😊" : "😴"), /*#__PURE__*/React.createElement("span", {
      className: lbl
    }, ongoingSleep ? "기상" : "수면시작"), sleepMin != null && /*#__PURE__*/React.createElement("span", {
      className: "text-[12px] text-violet-500 -mt-1 tabular-nums"
    }, sleepMin < 60 ? `${sleepMin}분` : hm(sleepMin))), /*#__PURE__*/React.createElement("button", {
      disabled: qbusy,
      onClick: () => setFeedOpen(true),
      className: qcls("bg-teal-50 dark:bg-teal-900/30")
    }, /*#__PURE__*/React.createElement("span", {
      className: "text-xl",
      "aria-hidden": "true"
    }, "\uD83C\uDF7C"), /*#__PURE__*/React.createElement("span", {
      className: lbl
    }, "\uC218\uC720")), /*#__PURE__*/React.createElement("button", {
      disabled: qbusy,
      onClick: () => quickDiaper("pee"),
      className: qcls("bg-sky-50 dark:bg-sky-900/30")
    }, /*#__PURE__*/React.createElement("span", {
      className: "text-xl",
      "aria-hidden": "true"
    }, "\uD83D\uDCA7"), /*#__PURE__*/React.createElement("span", {
      className: lbl
    }, "\uC18C\uBCC0")), /*#__PURE__*/React.createElement("button", {
      disabled: qbusy,
      onClick: () => quickDiaper("poo"),
      className: qcls("bg-amber-50 dark:bg-amber-900/30")
    }, /*#__PURE__*/React.createElement("span", {
      className: "text-xl",
      "aria-hidden": "true"
    }, "\uD83D\uDCA9"), /*#__PURE__*/React.createElement("span", {
      className: lbl
    }, "\uB300\uBCC0")), /*#__PURE__*/React.createElement("button", {
      disabled: qbusy,
      onClick: quickRepeatFeed,
      className: qcls("bg-teal-50 dark:bg-teal-900/30")
    }, /*#__PURE__*/React.createElement("span", {
      className: "text-xl",
      "aria-hidden": "true"
    }, "\uD83D\uDD01"), /*#__PURE__*/React.createElement("span", {
      className: lbl
    }, "\uC218\uC720\uBC18\uBCF5")), /*#__PURE__*/React.createElement("button", {
      disabled: qbusy,
      onClick: () => setPumpOpen(true),
      className: qcls("bg-rose-50 dark:bg-rose-900/30")
    }, /*#__PURE__*/React.createElement("span", {
      className: "text-xl",
      "aria-hidden": "true"
    }, "\uD83E\uDD31"), /*#__PURE__*/React.createElement("span", {
      className: lbl
    }, "\uC720\uCD95")), /*#__PURE__*/React.createElement("button", {
      onClick: () => setMemoOpen(true),
      className: qcls("bg-violet-50 dark:bg-violet-900/30")
    }, /*#__PURE__*/React.createElement("span", {
      className: "text-xl",
      "aria-hidden": "true"
    }, "\uD83D\uDCDD"), /*#__PURE__*/React.createElement("span", {
      className: lbl
    }, "\uBA54\uBAA8")), /*#__PURE__*/React.createElement("button", {
      onClick: () => go("records"),
      className: qcls("bg-slate-100 dark:bg-slate-700")
    }, /*#__PURE__*/React.createElement("span", {
      className: "text-xl",
      "aria-hidden": "true"
    }, "\uD83D\uDCCB"), /*#__PURE__*/React.createElement("span", {
      className: lbl
    }, "\uC804\uCCB4\uAE30\uB85D")));
  })()), /*#__PURE__*/React.createElement(Card, {
    className: "recent-photos p-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between mb-2"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white"
  }, "\uD83D\uDCF8 \uCD5C\uADFC \uC0AC\uC9C4 ", /*#__PURE__*/React.createElement("span", {
    className: "text-sm font-medium text-violet-500 ml-1"
  }, ageTag(baby, today))), /*#__PURE__*/React.createElement("button", {
    onClick: () => go("gallery"),
    className: "text-xs text-teal-600 dark:text-teal-400 min-h-[44px] px-2 -mr-2"
  }, "\uC568\uBC94 \uBCF4\uAE30 \u203A")), !recentPhotos ? /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-400"
  }, "\uBD88\uB7EC\uC624\uB294 \uC911\u2026") : recent.length === 0 ? /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-500 dark:text-slate-400 leading-relaxed mb-3"
  }, "\uC544\uC9C1 \uC0AC\uC9C4\uC774 \uC5C6\uC5B4\uC694.", /*#__PURE__*/React.createElement("br", null), "\uD558\uB8E8 \uD55C \uC7A5, \uC465\uC465 \uC790\uB77C\uB294 \uBAA8\uC2B5\uC744 \uB0A8\uACA8\uC694.") : /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-3 gap-1.5 mb-3"
  }, recent.map(p => /*#__PURE__*/React.createElement("button", {
    key: p.id,
    onClick: () => go("gallery", photoDay(p) || "calendar"),
    className: "relative aspect-square rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-700",
    "aria-label": `${photoDay(p)} ${AL.isVideo(p) ? "영상" : "사진"} 보기`
  }, p.thumbUrl || p.url ? /*#__PURE__*/React.createElement("img", {
    src: p.thumbUrl || p.url,
    alt: p.caption || "최근 사진",
    className: "w-full h-full object-cover"
  }) : /*#__PURE__*/React.createElement("span", {
    className: "absolute inset-0 flex items-center justify-center text-2xl",
    "aria-hidden": "true"
  }, AL.isVideo(p) ? "🎬" : "🖼️"), /*#__PURE__*/React.createElement(LimitedFrame, {
    photo: p,
    className: "rounded-lg"
  }), AL.isVideo(p) && /*#__PURE__*/React.createElement("span", {
    className: "absolute bottom-1 right-1 text-[12px] bg-black/60 text-white rounded-full px-1.5"
  }, "\u25B6 ", AL.fmtDuration(p.durationSec)), ageTag(baby, p.takenAt || p.createdAt) && /*#__PURE__*/React.createElement("span", {
    className: "absolute top-1 left-1 text-[12px] bg-black/50 text-white rounded-full px-1.5"
  }, ageTag(baby, p.takenAt || p.createdAt))))), parent ? /*#__PURE__*/React.createElement("button", {
    onClick: () => openUpload && openUpload(),
    className: "w-full min-h-[44px] rounded-xl bg-teal-500 text-white text-sm font-semibold active:scale-95 transition"
  }, "\uD83D\uDCF7 \uC0AC\uC9C4 \uC62C\uB9AC\uAE30") : null), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-3 gap-3"
  }, [{
    icon: "🍼",
    n: tF.length,
    unit: "회",
    label: "수유",
    tab: "feeding"
  }, {
    icon: "😴",
    n: (sleepMin / 60).toFixed(1),
    unit: "시간",
    label: "수면",
    tab: "sleep"
  }, {
    icon: "👶",
    n: tD.length,
    unit: "회",
    label: "기저귀",
    tab: "diaper"
  }].map(s => /*#__PURE__*/React.createElement("button", {
    key: s.label,
    onClick: () => go("records", s.tab),
    "aria-label": `${s.label} 오늘 ${s.n}${s.unit}`
  }, /*#__PURE__*/React.createElement(Card, {
    className: "p-3 text-center active:scale-95 transition"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-2xl",
    "aria-hidden": "true"
  }, s.icon), /*#__PURE__*/React.createElement("p", {
    className: "text-lg font-bold text-slate-800 dark:text-white mt-1"
  }, s.n, /*#__PURE__*/React.createElement("span", {
    className: "text-xs font-normal text-slate-400 ml-0.5"
  }, s.unit)), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, s.label))))), (() => {
    const td = [...tF, ...tD, ...(pumps || []).filter(r => isSameDay(r.at, today)), ...(solids || []).filter(r => isSameDay(r.at, today)), ...(meds || []).filter(r => isSameDay(r.at, today)), ...tS].sort((a, b) => toDate(b.at) - toDate(a.at)).slice(0, 20);
    const line = r => {
      if (r.type === "feeding") return `${{
        breast: "직수",
        expressed: "모유",
        formula: "분유",
        mixed: "혼합"
      }[r.kind] || "수유"}${r.amount ? ` ${units.fmtVol(r.amount)}` : ""}`;
      if (r.type === "diaper") return {
        pee: "소변",
        poo: "대변",
        both: "소변+대변"
      }[r.diaperType] || "기저귀";
      if (r.type === "sleep") return `수면 ${r.durationMin ? hm(Math.min(1440, r.durationMin)) : ""}`;
      if (r.type === "pump") return `유축${r.amount ? ` ${units.fmtVol(r.amount)}` : ""}`;
      if (r.type === "solid") return `이유식 ${r.food || ""}`;
      if (r.type === "med") return `투약 ${r.name || ""}`;
      return REC_LABEL[r.type] || "기록";
    };
    return /*#__PURE__*/React.createElement(Card, {
      className: "p-4"
    }, /*#__PURE__*/React.createElement("h3", {
      className: "font-bold text-slate-800 dark:text-white mb-2"
    }, "\uD83D\uDCCB \uC624\uB298 \uD0C0\uC784\uB77C\uC778"), td.length === 0 ? /*#__PURE__*/React.createElement("p", {
      className: "text-sm text-slate-400 text-center py-3"
    }, "\uC624\uB298 \uAE30\uB85D\uC774 \uC544\uC9C1 \uC5C6\uC5B4\uC694.") : /*#__PURE__*/React.createElement("ul", {
      className: "space-y-2"
    }, td.map(r => /*#__PURE__*/React.createElement("li", {
      key: r.type + "_" + r.id,
      className: "flex items-center gap-2.5 text-sm"
    }, /*#__PURE__*/React.createElement("span", {
      className: "text-xs text-slate-400 tabular-nums w-12 shrink-0"
    }, fmtTime(r.at)), /*#__PURE__*/React.createElement("span", {
      "aria-hidden": "true"
    }, REC_ICON[r.type]), /*#__PURE__*/React.createElement("span", {
      className: "flex-1 text-slate-700 dark:text-slate-200 truncate"
    }, line(r))))));
  })(), /*#__PURE__*/React.createElement(QuickMemoModal, {
    open: memoOpen,
    onClose: () => setMemoOpen(false)
  }), /*#__PURE__*/React.createElement(BornModal, {
    open: bornOpen,
    onClose: () => setBornOpen(false),
    birthGrowth: birthGrowth
  }), /*#__PURE__*/React.createElement(QuickFeedModal, {
    open: feedOpen,
    onClose: () => setFeedOpen(false),
    mode: "feeding",
    recent: feedings
  }), /*#__PURE__*/React.createElement(QuickFeedModal, {
    open: pumpOpen,
    onClose: () => setPumpOpen(false),
    mode: "pump",
    recent: pumps
  }), /*#__PURE__*/React.createElement(StatsModal, {
    open: statsOpen,
    onClose: () => setStatsOpen(false)
  }), /*#__PURE__*/React.createElement(Card, {
    className: "p-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between mb-1"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white"
  }, "\uCD5C\uADFC 7\uC77C \uD1B5\uACC4"), /*#__PURE__*/React.createElement("button", {
    onClick: () => setStatsOpen(true),
    className: "text-xs text-teal-600 dark:text-teal-400 min-h-[44px] px-2 -mr-2"
  }, "\uD83D\uDCCA \uC0C1\uC138 \uD1B5\uACC4 \u203A")), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-3 gap-2 my-3 text-center"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("p", {
    className: "text-lg font-bold text-teal-500"
  }, avg("수유").toFixed(1)), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uD558\uB8E8 \uD3C9\uADE0 \uC218\uC720")), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("p", {
    className: "text-lg font-bold text-violet-500"
  }, avg("수면").toFixed(1), "h"), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uD558\uB8E8 \uD3C9\uADE0 \uC218\uBA74")), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("p", {
    className: "text-lg font-bold text-amber-500"
  }, avg("기저귀").toFixed(1)), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uD558\uB8E8 \uD3C9\uADE0 \uAE30\uC800\uADC0"))), /*#__PURE__*/React.createElement("div", {
    style: {
      width: "100%",
      height: 160
    }
  }, /*#__PURE__*/React.createElement(ResponsiveContainer, null, /*#__PURE__*/React.createElement(BarChart, {
    data: weekly,
    margin: {
      top: 5,
      right: 5,
      left: -22,
      bottom: 0
    }
  }, /*#__PURE__*/React.createElement(CartesianGrid, {
    strokeDasharray: "3 3",
    stroke: "#e2e8f0"
  }), /*#__PURE__*/React.createElement(XAxis, {
    dataKey: "day",
    tick: {
      fontSize: 12
    }
  }), /*#__PURE__*/React.createElement(YAxis, {
    tick: {
      fontSize: 12
    }
  }), /*#__PURE__*/React.createElement(Tooltip, null), /*#__PURE__*/React.createElement(Legend, {
    wrapperStyle: {
      fontSize: 12
    }
  }), /*#__PURE__*/React.createElement(Bar, {
    dataKey: "\uC218\uC720",
    fill: "#14b8a6",
    radius: [4, 4, 0, 0]
  }), /*#__PURE__*/React.createElement(Bar, {
    dataKey: "\uAE30\uC800\uADC0",
    fill: "#f59e0b",
    radius: [4, 4, 0, 0]
  }))))));
};

/* ========================================================================
   8-b. 활동로그 (기록 탭의 '활동로그' 서브메뉴 · 관리자 전용)
   ======================================================================== */
const REC_LABEL = {
  feeding: "수유 기록",
  sleep: "수면 기록",
  diaper: "기저귀 기록",
  pump: "유축 기록",
  solid: "이유식 기록",
  med: "투약 기록",
  growth: "성장 기록",
  health: "건강 기록",
  milestone: "다이어리",
  letter: "편지",
  photo: "사진",
  memo: "메모"
};
const REC_ICON = {
  feeding: "🍼",
  sleep: "😴",
  diaper: "👶",
  pump: "🤱",
  solid: "🥣",
  med: "💊",
  growth: "📏",
  health: "🩺",
  milestone: "🎉",
  letter: "💌",
  photo: "🖼️",
  memo: "📝"
};
const ActivityLog = ({
  limit = 60
}) => {
  const feedings = useRecords("feeding", 60);
  const sleeps = useRecords("sleep", 60);
  const diapers = useRecords("diaper", 60);
  const pumps = useRecords("pump", 30);
  const solids = useRecords("solid", 30);
  const meds = useRecords("med", 30);
  const growths = useRecords("growth", 40);
  const healths = useRecords("health", 40);
  const milestones = useRecords("milestone", 30);
  const letters = useRecords("letter", 40);
  const photos = usePhotos(40);
  const loading = !feedings || !sleeps || !diapers;
  const photoActs = (photos || []).map(p => ({
    ...p,
    type: "photo",
    at: p.createdAt,
    creatorName: p.uploaderName
  }));
  const feed = [...(feedings || []), ...(sleeps || []), ...(diapers || []), ...(pumps || []), ...(solids || []), ...(meds || []), ...(growths || []), ...(healths || []), ...(milestones || []), ...(letters || []), ...photoActs].sort((a, b) => toDate(b.createdAt || b.at) - toDate(a.createdAt || a.at)).slice(0, limit);
  const labelOf = r => REC_LABEL[r.type] || "기록";
  const iconOf = r => REC_ICON[r.type] || "📋";
  return /*#__PURE__*/React.createElement("div", {
    className: "space-y-3"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-400 px-1"
  }, "\uB204\uAC00 \uBB34\uC5C7\uC744 \uAE30\uB85D\uD588\uB294\uC9C0 \uD55C\uB208\uC5D0 (\uAD00\uB9AC\uC790 \uC804\uC6A9)"), loading ? /*#__PURE__*/React.createElement(Spinner, null) : feed.length === 0 ? /*#__PURE__*/React.createElement(Card, {
    className: "p-6 text-center text-sm text-slate-400"
  }, "\uC544\uC9C1 \uD65C\uB3D9\uC774 \uC5C6\uC5B4\uC694.") : /*#__PURE__*/React.createElement(Card, {
    className: "p-2"
  }, /*#__PURE__*/React.createElement("ul", {
    className: "divide-y divide-slate-100 dark:divide-slate-700"
  }, feed.map(r => /*#__PURE__*/React.createElement("li", {
    key: r.type + "_" + r.id,
    className: "flex items-center gap-3 px-2 py-2.5 text-sm"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-lg",
    "aria-hidden": "true"
  }, iconOf(r)), /*#__PURE__*/React.createElement("span", {
    className: "flex-1 text-slate-700 dark:text-slate-200 truncate"
  }, /*#__PURE__*/React.createElement("b", null, r.creatorName), "\uB2D8 \xB7 ", labelOf(r)), /*#__PURE__*/React.createElement("span", {
    className: "text-[12px] text-slate-400 whitespace-nowrap"
  }, ago(r.createdAt || r.at)))))));
};

/* ========================================================================
   9. 수유 기록
   ======================================================================== */
const FeedingTracker = () => {
  const babyInfo = useBaby(); // 수유 3시간 경고 시작일
  const {
    user,
    profile
  } = useAuth();
  const toast = useToast();
  const units = useUnits();
  const items = useRecords("feeding");
  const [kind, setKind] = useState("breast"); // breast/formula/mixed
  const [side, setSide] = useState("left");
  const [amount, setAmount] = useState("");
  const [dur, setDur] = useState("");
  const [at, setAt] = useState(toLocalInput(new Date()));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await addRecord("feeding", {
        kind,
        side: kind === "breast" ? side : null,
        amount: amount ? units.volToMl(amount) : null,
        durationMin: dur ? Number(dur) : null,
        at: fromLocalInput(at)
      }, user, profile);
      setAmount("");
      setDur("");
      setAt(toLocalInput(new Date()));
      toast("수유 기록을 추가했어요.", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const now = useNow(30000); // 30초마다 경과시간 갱신
  const last = items && items[0];
  const lastDate = last && toDate(last.at);
  const elapsedMin = lastDate ? Math.floor((now - lastDate) / 60000) : null;
  const overdue = feedAlertOn(babyInfo, now) && elapsedMin != null && elapsedMin > 180;
  const kindLabel = {
    breast: "직수",
    expressed: "모유",
    formula: "분유",
    mixed: "혼합"
  };

  // 좌/우 자동 추천: 지난 직수 반대쪽 (직수 첫 선택 시)
  const lastBreast = items && items.find(r => r.kind === "breast" && r.side);
  const suggestSide = lastBreast ? lastBreast.side === "left" ? "right" : lastBreast.side === "right" ? "left" : "left" : null;
  useEffect(() => {
    if (kind === "breast" && suggestSide) setSide(suggestSide);
  }, [kind, suggestSide]);

  // 직전 수유와 동일하게 한 번 더 (야간 빠른 입력)
  const repeatLast = async () => {
    if (!last) return;
    setBusy(true);
    try {
      await addRecord("feeding", {
        kind: last.kind,
        side: last.side || null,
        amount: last.amount || null,
        durationMin: last.durationMin || null,
        at: TS()
      }, user, profile);
      toast("직전 수유와 동일하게 기록했어요.", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, lastDate && /*#__PURE__*/React.createElement(Card, {
    className: `p-4 text-center ${overdue ? "ring-2 ring-amber-400" : ""}`
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-500 dark:text-slate-400"
  }, "\uB9C8\uC9C0\uB9C9 \uC218\uC720 \uACBD\uACFC"), /*#__PURE__*/React.createElement("p", {
    className: `text-2xl font-bold ${overdue ? "text-amber-500" : "text-teal-500"}`
  }, hm(elapsedMin)), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, kindLabel[last.kind], last.amount ? ` ${units.fmtVol(last.amount)}` : "", " \xB7 ", fmtTime(last.at)), overdue && /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-amber-600 dark:text-amber-400 mt-1"
  }, "\u26A0\uFE0F 3\uC2DC\uAC04 \uCD08\uACFC \u2014 \uC218\uC720 \uC2DC\uAC04\uC744 \uD655\uC778\uD574\uC8FC\uC138\uC694"), /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    onClick: repeatLast,
    disabled: busy,
    className: "w-full mt-3 text-sm py-2.5"
  }, "\uD83D\uDD01 \uC9C1\uC804\uACFC \uB3D9\uC77C\uD558\uAC8C \uD55C \uBC88 \uB354")), /*#__PURE__*/React.createElement(Card, {
    className: "p-4 space-y-4"
  }, /*#__PURE__*/React.createElement(ChipGroup, {
    label: "\uC218\uC720 \uC885\uB958",
    value: kind,
    onChange: setKind,
    options: [{
      value: "breast",
      label: "🤱 직수"
    }, {
      value: "expressed",
      label: "🍼 모유"
    }, {
      value: "formula",
      label: "🍼 분유"
    }, {
      value: "mixed",
      label: "🥛 혼합"
    }]
  }), kind === "breast" && /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement(ChipGroup, {
    label: "\uC218\uC720 \uC704\uCE58",
    value: side,
    onChange: setSide,
    options: [{
      value: "left",
      label: "왼쪽"
    }, {
      value: "right",
      label: "오른쪽"
    }, {
      value: "both",
      label: "양쪽"
    }]
  }), suggestSide && /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-teal-500 mt-1"
  }, "\uD83D\uDCA1 \uC9C0\uB09C\uBC88 ", lastBreast.side === "left" ? "왼쪽" : lastBreast.side === "right" ? "오른쪽" : "양쪽", " \u2192 \uC774\uBC88\uC5D4 ", /*#__PURE__*/React.createElement("b", null, suggestSide === "left" ? "왼쪽" : "오른쪽"), " \uCD94\uCC9C")), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-3"
  }, /*#__PURE__*/React.createElement(Field, {
    label: `수유량 (${units.volLabel})`
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "number",
    inputMode: "decimal",
    value: amount,
    onChange: e => setAmount(e.target.value),
    placeholder: units.vol === "oz" ? "4" : "120"
  })), /*#__PURE__*/React.createElement(Field, {
    label: "\uC2DC\uAC04 (\uBD84)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "number",
    inputMode: "numeric",
    value: dur,
    onChange: e => setDur(e.target.value),
    placeholder: "15"
  }))), /*#__PURE__*/React.createElement(DateTimeField, {
    value: at,
    onChange: setAt
  }), /*#__PURE__*/React.createElement(Btn, {
    onClick: save,
    disabled: busy,
    className: "w-full"
  }, busy ? "저장 중..." : "수유 기록 저장")), /*#__PURE__*/React.createElement(RecordList, {
    items: items,
    render: r => /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("span", {
      className: "font-medium text-slate-800 dark:text-white"
    }, kindLabel[r.kind], r.side && ` · ${{
      left: "왼쪽",
      right: "오른쪽",
      both: "양쪽"
    }[r.side]}`), r.amount ? ` · ${units.fmtVol(r.amount)}` : "", r.durationMin ? ` · ${r.durationMin}분` : "")
  }));
};

/* ========================================================================
   10. 수면 기록 (원탭 시작/종료 + 7일 그래프)
   ======================================================================== */
const SleepTracker = () => {
  const {
    user,
    profile
  } = useAuth();
  const toast = useToast();
  const items = useRecords("sleep");
  const now = useNow(20000); // 경과(분) 갱신용
  const [napKind, setNapKind] = useState("nap");
  const [busy, setBusy] = useState(false);
  // 직접 입력 모드
  const [manKind, setManKind] = useState("nap");
  const [manStart, setManStart] = useState(toLocalInput(new Date()));
  const [manEnd, setManEnd] = useState(toLocalInput(new Date()));
  const ongoing = items && items.find(r => !r.end);
  const manualSave = async () => {
    const s = fromLocalInput(manStart),
      e = fromLocalInput(manEnd);
    if (e <= s) {
      toast("일어난 시간이 잠든 시간보다 뒤여야 해요.", "error");
      return;
    }
    const min = Math.max(1, Math.round((e - s) / 60000));
    setBusy(true);
    try {
      await addRecord("sleep", {
        naptype: manKind,
        start: s,
        end: e,
        durationMin: min,
        at: s
      }, user, profile);
      toast(`수면 기록 추가 · ${hm(min)}`, "success");
      setManStart(toLocalInput(new Date()));
      setManEnd(toLocalInput(new Date()));
    } catch (ex) {
      toast(errMsg(ex), "error");
    } finally {
      setBusy(false);
    }
  };
  const start = async () => {
    setBusy(true);
    try {
      await addRecordUndoable("sleep", {
        naptype: napKind,
        start: TS(),
        end: null,
        at: TS()
      }, user, profile, toast, "수면을 시작했어요 😴");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const stop = async () => {
    if (!ongoing) return;
    const startD = toDate(ongoing.start);
    if (!startD) {
      toast("시작 시각 기록 중이에요. 잠시 후 다시 눌러주세요.", "error");
      return;
    }
    setBusy(true);
    try {
      // 잘못된 값 방지: 0~24시간 범위로 보정
      const min = Math.min(24 * 60, Math.max(1, Math.round((Date.now() - startD) / 60000)));
      await COL.records().doc(ongoing.id).update({
        end: TS(),
        durationMin: min
      });
      toast(`수면 종료 · ${hm(min)}`, "success");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };

  // 잘못된 값(이전 버그로 저장된 큰 수면시간) 방지: 0~24시간으로 보정
  const dur = r => Math.min(24 * 60, Math.max(0, r.durationMin || 0));
  // 최근 7일 합계
  const chartData = useMemo(() => {
    if (!items) return [];
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = ymd(d);
      const total = items.filter(r => r.end && ymd(r.at) === key).reduce((s, r) => s + dur(r), 0);
      days.push({
        day: d.toLocaleDateString("ko-KR", {
          weekday: "short"
        }),
        hours: +(total / 60).toFixed(1)
      });
    }
    return days;
  }, [items]);
  const todayMin = items ? items.filter(r => r.end && isSameDay(r.at, new Date())).reduce((s, r) => s + dur(r), 0) : 0;
  const todayH = todayMin / 60;
  // 수면 안전: 신생아 14~17시간 권장 (육아 전문가 검토 #3)
  const sleepWarn = todayH > 0 && (todayH < 11 ? "부족" : todayH > 19 ? "과다" : null);
  return /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement(Card, {
    className: "p-5 text-center"
  }, ongoing ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-violet-500"
  }, "\uD83D\uDE34 \uC218\uBA74 \uC911 \xB7 ", napKindLabel(ongoing.naptype)), /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-400 mt-1"
  }, fmtTime(ongoing.start), " \uC2DC\uC791"), (() => {
    const startD = toDate(ongoing.start);
    if (!startD) return /*#__PURE__*/React.createElement("p", {
      className: "text-2xl font-bold text-violet-400 my-3",
      "aria-live": "polite"
    }, "\uCE21\uC815 \uC2DC\uC791 \uC911\u2026");
    const min = Math.max(0, Math.floor((now - startD) / 60000));
    const h = Math.floor(min / 60),
      m = min % 60;
    return /*#__PURE__*/React.createElement("p", {
      className: "text-4xl font-bold text-violet-500 my-2 tabular-nums",
      "aria-live": "polite"
    }, h > 0 ? `${h}시간 ` : "", m, "\uBD84 \uACBD\uACFC");
  })(), /*#__PURE__*/React.createElement(Btn, {
    variant: "lavender",
    onClick: stop,
    disabled: busy,
    className: "w-full"
  }, "\uD83D\uDE0A \uAE30\uC0C1 (\uC218\uBA74 \uC885\uB8CC)")) : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(ChipGroup, {
    value: napKind,
    onChange: setNapKind,
    options: [{
      value: "nap",
      label: "🌤️ 낮잠"
    }, {
      value: "night",
      label: "🌙 밤잠"
    }]
  }), /*#__PURE__*/React.createElement(Btn, {
    variant: "primary",
    onClick: start,
    disabled: busy,
    className: "w-full mt-3"
  }, "\uD83D\uDE34 \uC218\uBA74 \uC2DC\uC791 (\uD0C0\uC774\uBA38)"))), !ongoing && /*#__PURE__*/React.createElement(Card, {
    className: "p-4 space-y-3"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white"
  }, "\u23F1\uFE0F \uC2DC\uAC04 \uC9C1\uC811 \uC785\uB825"), /*#__PURE__*/React.createElement(ChipGroup, {
    value: manKind,
    onChange: setManKind,
    options: [{
      value: "nap",
      label: "🌤️ 낮잠"
    }, {
      value: "night",
      label: "🌙 밤잠"
    }]
  }), /*#__PURE__*/React.createElement(DateTimeField, {
    value: manStart,
    onChange: setManStart,
    label: "\uC7A0\uB4E0 \uC2DC\uAC04"
  }), /*#__PURE__*/React.createElement(DateTimeField, {
    value: manEnd,
    onChange: setManEnd,
    label: "\uC77C\uC5B4\uB09C \uC2DC\uAC04"
  }), /*#__PURE__*/React.createElement(Btn, {
    variant: "lavender",
    onClick: manualSave,
    disabled: busy,
    className: "w-full"
  }, busy ? "저장 중..." : "수면 기록 저장")), /*#__PURE__*/React.createElement(Card, {
    className: "p-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between mb-1"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white"
  }, "\uC624\uB298 \uCD1D \uC218\uBA74"), /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-teal-500"
  }, hm(todayMin))), sleepWarn && /*#__PURE__*/React.createElement("p", {
    className: `text-xs rounded-lg px-3 py-2 mt-1 ${sleepWarn === "부족" ? "text-amber-600 bg-amber-50 dark:bg-amber-900/30" : "text-sky-600 bg-sky-50 dark:bg-sky-900/30"}`
  }, sleepWarn === "부족" ? "기록된 수면이 평균보다 적어요." : "기록된 수면이 평균보다 많아요.", " \uC2E0\uC0DD\uC544\uB294 \uBCF4\uD1B5 \uD558\uB8E8 14~17\uC2DC\uAC04 \uC794\uB2E4\uACE0 \uD574\uC694. \uC801\uC9C0 \uBABB\uD55C \uB0AE\uC7A0\uC774 \uC788\uC73C\uBA74 \uC2E4\uC81C\uC640 \uB2E4\uB97C \uC218 \uC788\uC2B5\uB2C8\uB2E4.")), /*#__PURE__*/React.createElement(Card, {
    className: "p-4"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white mb-3"
  }, "\uCD5C\uADFC 7\uC77C \uC218\uBA74 (\uC2DC\uAC04)"), /*#__PURE__*/React.createElement("div", {
    style: {
      width: "100%",
      height: 180
    }
  }, /*#__PURE__*/React.createElement(ResponsiveContainer, null, /*#__PURE__*/React.createElement(BarChart, {
    data: chartData,
    margin: {
      top: 5,
      right: 5,
      left: -20,
      bottom: 0
    }
  }, /*#__PURE__*/React.createElement(CartesianGrid, {
    strokeDasharray: "3 3",
    stroke: "#e2e8f0"
  }), /*#__PURE__*/React.createElement(XAxis, {
    dataKey: "day",
    tick: {
      fontSize: 12
    }
  }), /*#__PURE__*/React.createElement(YAxis, {
    tick: {
      fontSize: 12
    }
  }), /*#__PURE__*/React.createElement(Tooltip, {
    formatter: v => [`${v}시간`, "수면"]
  }), /*#__PURE__*/React.createElement(ReferenceLine, {
    y: 14,
    stroke: "#34d399",
    strokeDasharray: "4 4",
    label: {
      value: "참고 14h",
      fontSize: 12,
      fill: "#34d399"
    }
  }), /*#__PURE__*/React.createElement(Bar, {
    dataKey: "hours",
    fill: "#a78bfa",
    radius: [6, 6, 0, 0]
  }))))), /*#__PURE__*/React.createElement(RecordList, {
    items: items,
    render: r => /*#__PURE__*/React.createElement(React.Fragment, null, napKindLabel(r.naptype), " \xB7 ", r.end ? hm(r.durationMin || 0) : /*#__PURE__*/React.createElement("span", {
      className: "text-violet-500"
    }, "\uC9C4\uD589 \uC911"))
  }));
};
const napKindLabel = t => t === "night" ? "🌙 밤잠" : "🌤️ 낮잠";

/* ========================================================================
   11. 기저귀 기록
   ======================================================================== */
const DiaperTracker = () => {
  const {
    user,
    profile
  } = useAuth();
  const toast = useToast();
  const items = useRecords("diaper");
  const [type, setType] = useState("pee");
  const [color, setColor] = useState("");
  const [at, setAt] = useState(toLocalInput(new Date()));
  const [busy, setBusy] = useState(false);

  // 눈여겨볼 색상/혈변 안내 키워드 (육아 전문가 검토 #6)
  const ABNORMAL = ["피", "혈", "빨강", "빨간", "검정", "검은", "흰", "하양", "회색"];
  const colorWarn = color && ABNORMAL.some(k => color.includes(k));
  const save = async () => {
    setBusy(true);
    try {
      await addRecord("diaper", {
        diaperType: type,
        color: color || null,
        at: fromLocalInput(at)
      }, user, profile);
      setColor("");
      setAt(toLocalInput(new Date()));
      toast("기저귀 기록을 추가했어요.", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const today = items ? items.filter(r => isSameDay(r.at, new Date())) : [];
  // 24시간 소변 없음 경고 (육아 전문가 검토 #6)
  const lastPee = items && items.find(r => r.diaperType === "pee" || r.diaperType === "both");
  const noPee24 = lastPee && Date.now() - toDate(lastPee.at) > 24 * 3600000;

  // 최근 7일 트렌드 (소변=pee+both, 대변=poo+both, 총합=전체)
  const trend = useMemo(() => {
    if (!items) return [];
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = ymd(d);
      const dayItems = items.filter(r => ymd(r.at) === key);
      days.push({
        day: d.toLocaleDateString("ko-KR", {
          weekday: "short"
        }),
        소변: dayItems.filter(r => r.diaperType === "pee" || r.diaperType === "both").length,
        대변: dayItems.filter(r => r.diaperType === "poo" || r.diaperType === "both").length,
        총합: dayItems.length
      });
    }
    return days;
  }, [items]);
  const peeCnt = today.filter(r => r.diaperType === "pee" || r.diaperType === "both").length;
  const pooCnt = today.filter(r => r.diaperType === "poo" || r.diaperType === "both").length;
  return /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-3 gap-2"
  }, /*#__PURE__*/React.createElement(Card, {
    className: "p-3 text-center"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-400"
  }, "\uC624\uB298 \uC18C\uBCC0"), /*#__PURE__*/React.createElement("p", {
    className: "text-xl font-bold text-sky-500"
  }, peeCnt, "\uD68C")), /*#__PURE__*/React.createElement(Card, {
    className: "p-3 text-center"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-400"
  }, "\uC624\uB298 \uB300\uBCC0"), /*#__PURE__*/React.createElement("p", {
    className: "text-xl font-bold text-amber-600"
  }, pooCnt, "\uD68C")), /*#__PURE__*/React.createElement(Card, {
    className: "p-3 text-center"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-400"
  }, "\uCD1D\uD569"), /*#__PURE__*/React.createElement("p", {
    className: "text-xl font-bold text-slate-800 dark:text-white"
  }, today.length, "\uD68C"))), /*#__PURE__*/React.createElement(Card, {
    className: "p-4"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white mb-2"
  }, "\uCD5C\uADFC 7\uC77C \uD2B8\uB80C\uB4DC"), /*#__PURE__*/React.createElement("div", {
    style: {
      width: "100%",
      height: 180
    }
  }, /*#__PURE__*/React.createElement(ResponsiveContainer, null, /*#__PURE__*/React.createElement(BarChart, {
    data: trend,
    margin: {
      top: 5,
      right: 5,
      left: -24,
      bottom: 0
    }
  }, /*#__PURE__*/React.createElement(CartesianGrid, {
    strokeDasharray: "3 3",
    stroke: "#e2e8f0"
  }), /*#__PURE__*/React.createElement(XAxis, {
    dataKey: "day",
    tick: {
      fontSize: 12
    }
  }), /*#__PURE__*/React.createElement(YAxis, {
    tick: {
      fontSize: 12
    },
    allowDecimals: false
  }), /*#__PURE__*/React.createElement(Tooltip, null), /*#__PURE__*/React.createElement(Legend, {
    wrapperStyle: {
      fontSize: 12
    }
  }), /*#__PURE__*/React.createElement(Bar, {
    dataKey: "\uC18C\uBCC0",
    fill: "#38bdf8",
    radius: [3, 3, 0, 0]
  }), /*#__PURE__*/React.createElement(Bar, {
    dataKey: "\uB300\uBCC0",
    fill: "#d97706",
    radius: [3, 3, 0, 0]
  }), /*#__PURE__*/React.createElement(Bar, {
    dataKey: "\uCD1D\uD569",
    fill: "#a78bfa",
    radius: [3, 3, 0, 0]
  }))))), noPee24 && /*#__PURE__*/React.createElement("div", {
    role: "alert",
    className: "text-xs text-rose-600 bg-rose-50 dark:bg-rose-900/30 rounded-xl px-3 py-2.5"
  }, "\u26A0\uFE0F 24\uC2DC\uAC04 \uB118\uAC8C \uC18C\uBCC0 \uAE30\uB85D\uC774 \uC5C6\uC5B4\uC694. \uC801\uB294 \uAC78 \uC78A\uC73C\uC2E0 \uAC8C \uC544\uB2C8\uB77C\uBA74 \uC18C\uC544\uACFC\uC5D0 \uBB38\uC758\uD574\uBCF4\uC138\uC694."), /*#__PURE__*/React.createElement(Card, {
    className: "p-4 space-y-4"
  }, /*#__PURE__*/React.createElement(ChipGroup, {
    label: "\uC885\uB958",
    value: type,
    onChange: setType,
    options: [{
      value: "pee",
      label: "💧 소변"
    }, {
      value: "poo",
      label: "💩 대변"
    }, {
      value: "both",
      label: "💧💩 둘 다"
    }]
  }), /*#__PURE__*/React.createElement(Field, {
    label: "\uC0C9\uC0C1 \uBA54\uBAA8 (\uC120\uD0DD)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: color,
    onChange: e => setColor(e.target.value),
    placeholder: "\uB178\uB780\uC0C9, \uD669\uAE08\uC0C9 \uB4F1"
  })), colorWarn && /*#__PURE__*/React.createElement("p", {
    role: "alert",
    className: "text-xs text-rose-600 bg-rose-50 dark:bg-rose-900/30 rounded-lg px-3 py-2"
  }, "\u26A0\uFE0F \uB208\uC5EC\uACA8\uBCFC \uC0C9(\uBE68\uAC15\xB7\uD770\uC0C9\xB7\uAC80\uC740\uC0C9)\uC73C\uB85C \uC801\uD614\uC5B4\uC694. \uC0AC\uC9C4\uC744 \uCC0D\uC5B4\uB450\uACE0 \uC18C\uC544\uACFC\uC5D0 \uBCF4\uC5EC\uC8FC\uC138\uC694."), /*#__PURE__*/React.createElement(DateTimeField, {
    value: at,
    onChange: setAt
  }), /*#__PURE__*/React.createElement(Btn, {
    onClick: save,
    disabled: busy,
    className: "w-full"
  }, busy ? "저장 중..." : "기저귀 기록")), /*#__PURE__*/React.createElement(Card, {
    className: "p-4"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white mb-2"
  }, "\uD83D\uDCA9 \uB300\uBCC0 \uC0C9\uC0C1 \uAC00\uC774\uB4DC"), /*#__PURE__*/React.createElement("div", {
    className: "space-y-1.5"
  }, [{
    c: "#caa15a",
    n: "노랑/황금색",
    s: "흔한 색 (모유)",
    ok: true
  }, {
    c: "#8a6d3b",
    n: "갈색/연갈색",
    s: "흔한 색 (분유·이유식)",
    ok: true
  }, {
    c: "#3b7a3b",
    n: "초록색",
    s: "자주 보이는 색 (전유/철분)",
    ok: true
  }, {
    c: "#9b1c1c",
    n: "빨강(혈변)",
    s: "⚠️ 진료 권함",
    ok: false
  }, {
    c: "#1a1a1a",
    n: "검정색",
    s: "⚠️ 진료 권함 (태변 이후)",
    ok: false
  }, {
    c: "#e5e5e5",
    n: "흰색/회색",
    s: "⚠️ 즉시 진료",
    ok: false
  }].map(g => /*#__PURE__*/React.createElement("div", {
    key: g.n,
    className: "flex items-center gap-2.5 text-xs"
  }, /*#__PURE__*/React.createElement("span", {
    className: "w-5 h-5 rounded-full border border-slate-200 dark:border-slate-600 shrink-0",
    style: {
      background: g.c
    }
  }), /*#__PURE__*/React.createElement("span", {
    className: "font-medium text-slate-700 dark:text-slate-200 w-24 shrink-0"
  }, g.n), /*#__PURE__*/React.createElement("span", {
    className: g.ok ? "text-slate-500 dark:text-slate-400" : "text-rose-600 font-medium"
  }, g.s)))), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 mt-2"
  }, "\uC0C9\uB9CC\uC73C\uB85C\uB294 \uC54C \uC218 \uC5C6\uC5B4\uC694. \uB208\uC5EC\uACA8\uBCFC \uC0C9\uC774 \uC774\uC5B4\uC9C0\uBA74 \uC18C\uC544\uACFC\uC5D0 \uBCF4\uC5EC\uC8FC\uC138\uC694.")), /*#__PURE__*/React.createElement(RecordList, {
    items: items,
    render: r => /*#__PURE__*/React.createElement(React.Fragment, null, {
      pee: "💧 소변",
      poo: "💩 대변",
      both: "💧💩 둘 다"
    }[r.diaperType], r.color && ` · ${r.color}`)
  }));
};

/* ========================================================================
   12. 성장 기록 (WHO 백분위 곡선 포함)
   ----------------------------------------------------------------------
   WHO Child Growth Standards 근사값 (월령: P3 / P50 / P97), 0~24개월. 참고용.
   ======================================================================== */
// [month, P3, P50, P97]
const WHO = {
  male: {
    weight: [[0, 2.5, 3.3, 4.4], [1, 3.4, 4.5, 5.8], [2, 4.3, 5.6, 7.1], [3, 5.0, 6.4, 8.0], [4, 5.6, 7.0, 8.7], [5, 6.0, 7.5, 9.3], [6, 6.4, 7.9, 9.8], [9, 7.1, 8.9, 11.0], [12, 7.7, 9.6, 12.0], [18, 8.8, 10.9, 13.7], [24, 9.7, 12.2, 15.3]],
    height: [[0, 46.3, 49.9, 53.4], [1, 51.1, 54.7, 58.4], [2, 54.7, 58.4, 62.2], [3, 57.6, 61.4, 65.3], [6, 63.3, 67.6, 71.9], [9, 67.5, 72.0, 76.5], [12, 71.0, 75.7, 80.5], [18, 76.9, 82.3, 87.7], [24, 81.7, 87.8, 93.9]]
  },
  female: {
    weight: [[0, 2.4, 3.2, 4.2], [1, 3.2, 4.2, 5.5], [2, 3.9, 5.1, 6.6], [3, 4.5, 5.8, 7.5], [4, 5.0, 6.4, 8.2], [5, 5.4, 6.9, 8.8], [6, 5.7, 7.3, 9.3], [9, 6.5, 8.2, 10.5], [12, 7.0, 8.9, 11.5], [18, 8.1, 10.2, 13.2], [24, 9.0, 11.5, 14.8]],
    height: [[0, 45.6, 49.1, 52.7], [1, 50.0, 53.7, 57.4], [2, 53.2, 57.1, 61.1], [3, 55.8, 59.8, 63.9], [6, 61.2, 65.7, 70.3], [9, 65.3, 70.1, 75.0], [12, 68.9, 74.0, 79.2], [18, 74.9, 80.7, 86.5], [24, 80.0, 86.4, 92.9]]
  }
};
// 선형보간으로 특정 월령의 [P3,P50,P97] 구하기
const whoAt = (rows, m) => {
  if (m <= rows[0][0]) return rows[0].slice(1);
  if (m >= rows[rows.length - 1][0]) return rows[rows.length - 1].slice(1);
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i],
      b = rows[i + 1];
    if (m >= a[0] && m <= b[0]) {
      const t = (m - a[0]) / (b[0] - a[0]);
      return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * t);
    }
  }
  return rows[rows.length - 1].slice(1);
};
// 측정값의 대략적 백분위 추정 (P3/P50/P97 구간 선형 근사)
const estPercentile = (rows, m, v) => {
  if (v == null) return null;
  const [p3, p50, p97] = whoAt(rows, m);
  let pct;
  if (v <= p3) pct = 3 * (v / p3);else if (v <= p50) pct = 3 + (50 - 3) * (v - p3) / (p50 - p3);else if (v <= p97) pct = 50 + (97 - 50) * (v - p50) / (p97 - p50);else pct = 97 + (v - p97) / p97 * 100;
  return Math.max(0, Math.min(100, Math.round(pct)));
};

/* ── 성장 기록 ↔ 앨범 사진 (records.data.mediaIds) ─────────────────────
   파일을 복사하지 않고 media id 만 적는다. 보여줄 때는 media 를 id 로 다시
   조회한다 — RLS 가 못 보게 하는 사진(부모만·나만보기)은 조회되지 않아 그냥
   빠진다. 연결이 공개 범위를 넓히지 않는다. */
const useMediaByIds = ids => {
  const key = AL.cleanMediaIds(ids).join(",");
  const {
    user,
    isAdmin
  } = useAuth();
  const parent = useIsParent();
  const [rows, setRows] = useState(null);
  useEffect(() => {
    const list = key ? key.split(",") : [];
    if (!list.length) {
      setRows([]);
      return;
    }
    let alive = true;
    COL.photos().where("id", "in", list).get().then(async snap => {
      const got = snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      })).filter(p => p.vis !== "pending" && canSeePhoto(p, user.uid, isAdmin, parent));
      const map = await signPaths(got.flatMap(p => [p.thumbPath, p.previewPath]));
      if (alive) setRows(AL.pickLinked(list, got.map(p => ({
        ...p,
        thumbUrl: map[p.thumbPath] || map[p.previewPath] || null
      }))));
    }).catch(() => {
      if (alive) setRows([]);
    });
    return () => {
      alive = false;
    };
  }, [key, parent]);
  return rows;
};
const LinkedThumbs = ({
  ids,
  size = "w-12 h-12"
}) => {
  const rows = useMediaByIds(ids);
  if (!rows || !rows.length) return null;
  return /*#__PURE__*/React.createElement("div", {
    className: "linked-photos flex flex-wrap gap-1.5 mt-1",
    "aria-label": `연결한 사진 ${rows.length}장`
  }, rows.map(p => /*#__PURE__*/React.createElement("span", {
    key: p.id,
    className: `linked-thumb relative ${size} rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-700 inline-block`
  }, p.thumbUrl ? /*#__PURE__*/React.createElement("img", {
    src: p.thumbUrl,
    alt: p.caption || "연결한 사진",
    className: "w-full h-full object-cover"
  }) : /*#__PURE__*/React.createElement("span", {
    className: "absolute inset-0 flex items-center justify-center",
    "aria-hidden": "true"
  }, AL.isVideo(p) ? "🎬" : "🖼️"))));
};
const MediaPickerList = ({
  value,
  onDone,
  onCancel
}) => {
  const {
    user,
    isAdmin
  } = useAuth();
  const parent = useIsParent();
  const photos = usePhotos(120);
  const [sel, setSel] = useState(AL.cleanMediaIds(value));
  const list = (photos || []).filter(p => p.category !== "ultrasound" && p.vis !== "pending" && canSeePhoto(p, user.uid, isAdmin, parent));
  const toggle = id => setSel(s => s.includes(id) ? s.filter(x => x !== id) : AL.cleanMediaIds([...s, id]));
  return /*#__PURE__*/React.createElement("div", {
    className: "space-y-3"
  }, !photos ? /*#__PURE__*/React.createElement(Spinner, null) : list.length === 0 ? /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-400 text-center py-6"
  }, "\uC568\uBC94\uC5D0 \uC0AC\uC9C4\uC774 \uC544\uC9C1 \uC5C6\uC5B4\uC694.") : /*#__PURE__*/React.createElement("div", {
    className: "media-picker grid grid-cols-3 gap-1.5 max-h-[50vh] overflow-y-auto"
  }, list.map(p => {
    const on = sel.includes(p.id);
    return /*#__PURE__*/React.createElement("button", {
      key: p.id,
      type: "button",
      onClick: () => toggle(p.id),
      "aria-pressed": on,
      "aria-label": `${photoDay(p)} ${p.caption || (AL.isVideo(p) ? "영상" : "사진")}`,
      className: `relative aspect-square rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-700 ${on ? "ring-4 ring-teal-400" : ""}`
    }, (p.thumbUrl || p.url) && /*#__PURE__*/React.createElement("img", {
      src: p.thumbUrl || p.url,
      alt: "",
      className: "w-full h-full object-cover"
    }), on && /*#__PURE__*/React.createElement("span", {
      className: "absolute top-1 right-1 w-6 h-6 rounded-full bg-teal-500 text-white text-sm flex items-center justify-center",
      "aria-hidden": "true"
    }, "\u2713"));
  })), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uD30C\uC77C\uC744 \uBCF5\uC0AC\uD558\uC9C0 \uC54A\uACE0 \uC5F0\uACB0\uB9CC \uD574\uC694. \uC0AC\uC9C4\uC744 \uBABB \uBCF4\uB294 \uAC00\uC871\uC5D0\uAC8C\uB294 \uAE30\uB85D\uB9CC \uBCF4\uC774\uACE0 \uC0AC\uC9C4\uC740 \uC548 \uBCF4\uC5EC\uC694."), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2"
  }, /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    className: "flex-1",
    onClick: onCancel
  }, "\uCDE8\uC18C"), /*#__PURE__*/React.createElement(Btn, {
    className: "flex-1",
    onClick: () => onDone(sel)
  }, "\uC5F0\uACB0 (", sel.length, ")")));
};

/* 성장 기록 입력·수정 칸에 붙는 "📷 사진 연결" */
const PhotoLinkField = ({
  value,
  onChange
}) => {
  const [open, setOpen] = useState(false);
  const ids = AL.cleanMediaIds(value);
  return /*#__PURE__*/React.createElement("div", {
    className: "photo-link"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center gap-2"
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => setOpen(true),
    className: "min-h-[44px] px-3 rounded-xl bg-violet-50 dark:bg-violet-900/30 text-violet-600 dark:text-violet-300 text-sm font-medium"
  }, "\uD83D\uDCF7 \uC0AC\uC9C4 \uC5F0\uACB0", ids.length ? ` (${ids.length})` : ""), ids.length > 0 && /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => onChange([]),
    className: "min-h-[44px] px-2 text-[12px] text-slate-400"
  }, "\uC5F0\uACB0 \uC9C0\uC6B0\uAE30")), /*#__PURE__*/React.createElement(LinkedThumbs, {
    ids: ids
  }), /*#__PURE__*/React.createElement(Modal, {
    open: open,
    onClose: () => setOpen(false),
    title: "\uD83D\uDCF7 \uC0AC\uC9C4 \uC5F0\uACB0"
  }, open && /*#__PURE__*/React.createElement(MediaPickerList, {
    value: ids,
    onCancel: () => setOpen(false),
    onDone: v => {
      onChange(v);
      setOpen(false);
    }
  })));
};
const GrowthTracker = () => {
  const {
    user,
    profile
  } = useAuth();
  const toast = useToast();
  const baby = useBaby();
  const items = useRecords("growth", 100);
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [head, setHead] = useState("");
  const [at, setAt] = useState(toLocalInput(new Date()));
  const [busy, setBusy] = useState(false);
  const [mediaIds, setMediaIds] = useState([]); // 연결한 앨범 사진
  const [metric, setMetric] = useState("weight"); // weight | height

  const save = async () => {
    if (!height && !weight && !head) {
      toast("측정값을 하나 이상 입력하세요.", "error");
      return;
    }
    setBusy(true);
    try {
      await addRecord("growth", {
        height: height ? Number(height) : null,
        weight: weight ? Number(weight) : null,
        head: head ? Number(head) : null,
        at: fromLocalInput(at),
        ...(mediaIds.length ? {
          mediaIds: AL.cleanMediaIds(mediaIds)
        } : {})
      }, user, profile);
      setHeight("");
      setWeight("");
      setHead("");
      setAt(toLocalInput(new Date()));
      setMediaIds([]);
      toast("성장 기록을 추가했어요.", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };

  // 월령 계산 (출생일 기준)
  const ageMonthsAt = d => baby.birthDate ? (toDate(d) - new Date(baby.birthDate)) / (86400000 * 30.4375) : null;
  const whoRows = baby.sex && WHO[baby.sex] ? WHO[baby.sex][metric] : null;

  // 차트 데이터: WHO 곡선 점 + 아기 측정점을 월령(x) 기준으로 병합
  const chartData = useMemo(() => {
    if (!whoRows) return null;
    const rows = whoRows.map(r => ({
      m: r[0],
      p3: r[1],
      p50: r[2],
      p97: r[3]
    }));
    const pts = [];
    (items || []).forEach(r => {
      const v = r[metric];
      const m = ageMonthsAt(r.at);
      if (v != null && m != null && m >= 0 && m <= 24) pts.push({
        m: +m.toFixed(2),
        baby: v
      });
    });
    return [...rows, ...pts].sort((a, b) => a.m - b.m);
  }, [items, metric, whoRows, baby.birthDate]);

  // 최신 측정의 백분위
  const measured = items ? items.filter(r => r[metric] != null) : [];
  const latest = measured[0];
  const prev = measured[1];
  const trend = latest && prev ? +(latest[metric] - prev[metric]).toFixed(2) : null; // 직전 대비 변화
  const latestM = latest ? ageMonthsAt(latest.at) : null;
  const pct = whoRows && latest && latestM != null && latestM >= 0 && latestM <= 24 ? estPercentile(whoRows, latestM, latest[metric]) : null;

  // 백업: 성별/출생일 없을 때 날짜 기준 단순 그래프
  const simpleData = useMemo(() => items ? [...items].reverse().map(r => ({
    date: fmtDate(r.at),
    weight: r.weight,
    height: r.height
  })) : [], [items]);
  const unit = metric === "weight" ? "kg" : "cm";
  return /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement(Card, {
    className: "p-4 space-y-3"
  }, /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-3 gap-2"
  }, /*#__PURE__*/React.createElement(Field, {
    label: "\uD0A4 (cm)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "number",
    inputMode: "decimal",
    value: height,
    onChange: e => setHeight(e.target.value),
    placeholder: "50"
  })), /*#__PURE__*/React.createElement(Field, {
    label: "\uBAB8\uBB34\uAC8C (kg)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "number",
    inputMode: "decimal",
    value: weight,
    onChange: e => setWeight(e.target.value),
    placeholder: "3.4"
  })), /*#__PURE__*/React.createElement(Field, {
    label: "\uBA38\uB9AC\uB458\uB808"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "number",
    inputMode: "decimal",
    value: head,
    onChange: e => setHead(e.target.value),
    placeholder: "35"
  }))), /*#__PURE__*/React.createElement(DateTimeField, {
    value: at,
    onChange: setAt,
    label: "\uCE21\uC815 \uC2DC\uAC04"
  }), /*#__PURE__*/React.createElement(PhotoLinkField, {
    value: mediaIds,
    onChange: setMediaIds
  }), /*#__PURE__*/React.createElement(Btn, {
    onClick: save,
    disabled: busy,
    className: "w-full"
  }, busy ? "저장 중..." : "성장 기록 추가")), /*#__PURE__*/React.createElement(Card, {
    className: "p-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between mb-1"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white"
  }, "WHO \uC131\uC7A5 \uBC31\uBD84\uC704"), /*#__PURE__*/React.createElement(ChipGroup, {
    value: metric,
    onChange: setMetric,
    options: [{
      value: "weight",
      label: "몸무게"
    }, {
      value: "height",
      label: "키"
    }]
  })), !whoRows ? /*#__PURE__*/React.createElement("div", {
    className: "text-sm text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-700/40 rounded-xl p-3 my-2"
  }, "WHO \uBC31\uBD84\uC704 \uACE1\uC120\uC744 \uBCF4\uB824\uBA74 ", /*#__PURE__*/React.createElement("b", null, "\uC124\uC815 \u2192 \uC544\uAE30 \uC815\uBCF4"), "\uC5D0\uC11C ", /*#__PURE__*/React.createElement("b", null, "\uCD9C\uC0DD\uC77C"), "\uACFC ", /*#__PURE__*/React.createElement("b", null, "\uC131\uBCC4"), "\uC744 \uC785\uB825\uD574\uC8FC\uC138\uC694.") : /*#__PURE__*/React.createElement(React.Fragment, null, pct != null && /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-500 dark:text-slate-400 mb-2"
  }, "\uCD5C\uADFC ", metric === "weight" ? "몸무게" : "키", " ", /*#__PURE__*/React.createElement("b", null, latest[metric], unit), trend != null && /*#__PURE__*/React.createElement("b", {
    className: trend > 0 ? "text-teal-600" : trend < 0 ? "text-rose-500" : "text-slate-400"
  }, " ", trend > 0 ? "▲" : trend < 0 ? "▼" : "—", Math.abs(trend), unit), " · 또래 약 ", /*#__PURE__*/React.createElement("b", {
    className: "text-teal-600"
  }, pct, "\uBC31\uBD84\uC704"), (pct < 3 || pct > 97) && /*#__PURE__*/React.createElement("span", {
    className: "text-amber-600"
  }, " \xB7 \uAC80\uC9C4 \uB54C \uD568\uAED8 \uBCF4\uC5EC\uC8FC\uC138\uC694")), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 mb-2"
  }, "\uD68C\uC0C9 \uACE1\uC120: WHO 3/50/97 \uBC31\uBD84\uC704(\uCC38\uACE0\uC6A9) \xB7 \uC810\uC120: \uC6B0\uB9AC \uC544\uAE30"), /*#__PURE__*/React.createElement("div", {
    style: {
      width: "100%",
      height: 220
    }
  }, /*#__PURE__*/React.createElement(ResponsiveContainer, null, /*#__PURE__*/React.createElement(LineChart, {
    data: chartData,
    margin: {
      top: 5,
      right: 8,
      left: -20,
      bottom: 0
    }
  }, /*#__PURE__*/React.createElement(CartesianGrid, {
    strokeDasharray: "3 3",
    stroke: "#e2e8f0"
  }), /*#__PURE__*/React.createElement(XAxis, {
    dataKey: "m",
    type: "number",
    domain: [0, 24],
    ticks: [0, 3, 6, 9, 12, 18, 24],
    tick: {
      fontSize: 12
    },
    label: {
      value: "개월",
      position: "insideBottomRight",
      fontSize: 12,
      offset: -2
    }
  }), /*#__PURE__*/React.createElement(YAxis, {
    tick: {
      fontSize: 12
    },
    domain: ["auto", "auto"]
  }), /*#__PURE__*/React.createElement(Tooltip, {
    formatter: (v, n) => [v + unit, {
      p3: "3백분위",
      p50: "50백분위",
      p97: "97백분위",
      baby: "우리아기"
    }[n] || n],
    labelFormatter: l => `${l}개월`
  }), /*#__PURE__*/React.createElement(Line, {
    type: "monotone",
    dataKey: "p97",
    stroke: "#cbd5e1",
    strokeWidth: 1,
    dot: false,
    connectNulls: true
  }), /*#__PURE__*/React.createElement(Line, {
    type: "monotone",
    dataKey: "p50",
    stroke: "#94a3b8",
    strokeWidth: 1,
    strokeDasharray: "4 3",
    dot: false,
    connectNulls: true
  }), /*#__PURE__*/React.createElement(Line, {
    type: "monotone",
    dataKey: "p3",
    stroke: "#cbd5e1",
    strokeWidth: 1,
    dot: false,
    connectNulls: true
  }), /*#__PURE__*/React.createElement(Line, {
    type: "monotone",
    dataKey: "baby",
    stroke: "#14b8a6",
    strokeWidth: 2.5,
    dot: {
      r: 4
    },
    connectNulls: true
  })))))), !whoRows && /*#__PURE__*/React.createElement(Card, {
    className: "p-4"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white mb-2"
  }, metric === "weight" ? "몸무게" : "키", " \uCD94\uC774 (", unit, ")"), /*#__PURE__*/React.createElement("div", {
    style: {
      width: "100%",
      height: 180
    }
  }, /*#__PURE__*/React.createElement(ResponsiveContainer, null, /*#__PURE__*/React.createElement(LineChart, {
    data: simpleData,
    margin: {
      top: 5,
      right: 5,
      left: -20,
      bottom: 0
    }
  }, /*#__PURE__*/React.createElement(CartesianGrid, {
    strokeDasharray: "3 3",
    stroke: "#e2e8f0"
  }), /*#__PURE__*/React.createElement(XAxis, {
    dataKey: "date",
    tick: {
      fontSize: 12
    }
  }), /*#__PURE__*/React.createElement(YAxis, {
    tick: {
      fontSize: 12
    },
    domain: ["auto", "auto"]
  }), /*#__PURE__*/React.createElement(Tooltip, null), /*#__PURE__*/React.createElement(Line, {
    type: "monotone",
    dataKey: metric,
    stroke: "#14b8a6",
    strokeWidth: 2,
    dot: {
      r: 3
    },
    connectNulls: true
  }))))), /*#__PURE__*/React.createElement(RecordList, {
    items: items,
    render: r => /*#__PURE__*/React.createElement(React.Fragment, null, r.height ? `키 ${r.height}cm ` : "", r.weight ? `몸무게 ${r.weight}kg ` : "", r.head ? `머리 ${r.head}cm` : ""),
    extra: r => r.mediaIds && r.mediaIds.length ? /*#__PURE__*/React.createElement(LinkedThumbs, {
      ids: r.mediaIds
    }) : null
  }));
};

/* ========================================================================
   13. 건강 기록 (체온 + 증상 + 예방접종)
   ======================================================================== */
/* 체온·심박·CRL 안내는 vendor/toto-core.js 한 벌만 쓴다.
   숫자 경계가 한 칸 밀리면 열이 나는 아기를 괜찮다고 보여주게 되므로
   경계마다 테스트를 붙였다 (38.0 이 '조금 높음' 이 되지 않는지 등). */

// 예방접종 표준 일정 (질병관리청 표준예방접종일정 기준 요약)
const VACCINES = [{
  age: "출생~4주",
  items: ["B형간염 1차", "BCG(결핵)"]
}, {
  age: "1개월",
  items: ["B형간염 2차"]
}, {
  age: "2개월",
  items: ["DTaP 1차", "IPV(폴리오) 1차", "Hib 1차", "폐렴구균 1차", "로타바이러스 1차"]
}, {
  age: "4개월",
  items: ["DTaP 2차", "IPV 2차", "Hib 2차", "폐렴구균 2차", "로타바이러스 2차"]
}, {
  age: "6개월",
  items: ["DTaP 3차", "IPV 3차", "Hib 3차", "폐렴구균 3차", "B형간염 3차", "로타바이러스 3차(해당 백신)", "인플루엔자(매년)"]
}, {
  age: "12~15개월",
  items: ["MMR 1차", "수두", "Hib 4차", "폐렴구균 4차", "A형간염 1차", "일본뇌염 1차"]
}, {
  age: "15~18개월",
  items: ["DTaP 4차"]
}, {
  age: "24~35개월",
  items: ["A형간염 2차", "일본뇌염 추가"]
}, {
  age: "만 4~6세",
  items: ["DTaP 5차", "IPV 4차", "MMR 2차"]
}];
const HealthLog = () => {
  const {
    user,
    profile
  } = useAuth();
  const toast = useToast();
  const items = useRecords("health", 100);
  const [temp, setTemp] = useState("");
  const [symptom, setSymptom] = useState("");
  const [hospital, setHospital] = useState("");
  const [at, setAt] = useState(toLocalInput(new Date()));
  const [busy, setBusy] = useState(false);
  const [vacDone, setVacDone] = useState({});

  // 예방접종 체크 상태 settings/baby 에 저장 (공유)
  useEffect(() => {
    const unsub = COL.settings().onSnapshot(s => setVacDone(s.data() && s.data().vaccines || {}));
    return () => unsub();
  }, []);
  const toggleVac = async name => {
    const next = {
      ...vacDone,
      [name]: !vacDone[name]
    };
    try {
      await COL.settings().set({
        vaccines: next
      }, {
        merge: true
      });
    } catch (e) {
      toast(errMsg(e), "error");
    }
  };
  const stage = temp ? tempStage(Number(temp)) : null;
  const save = async () => {
    if (!temp && !symptom && !hospital) {
      toast("기록할 내용을 입력하세요.", "error");
      return;
    }
    setBusy(true);
    try {
      await addRecord("health", {
        temp: temp ? Number(temp) : null,
        symptom: symptom || null,
        hospital: hospital || null,
        at: fromLocalInput(at)
      }, user, profile);
      setTemp("");
      setSymptom("");
      setHospital("");
      setAt(toLocalInput(new Date()));
      toast("건강 기록을 추가했어요.", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement(MedicalDisclaimer, null), /*#__PURE__*/React.createElement(Card, {
    className: "p-4 space-y-3"
  }, /*#__PURE__*/React.createElement(Field, {
    label: "\uCCB4\uC628 (\u2103)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "number",
    inputMode: "decimal",
    step: "0.1",
    value: temp,
    onChange: e => setTemp(e.target.value),
    placeholder: "36.8"
  })), stage && /*#__PURE__*/React.createElement("p", {
    role: "alert",
    className: `text-sm rounded-lg px-3 py-2 ${stage.bg} ${stage.color}`
  }, /*#__PURE__*/React.createElement("b", null, stage.label), " \xB7 ", stage.msg), /*#__PURE__*/React.createElement(Field, {
    label: "\uC99D\uC0C1 \uBA54\uBAA8"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: symptom,
    onChange: e => setSymptom(e.target.value),
    placeholder: "\uCF67\uBB3C, \uAE30\uCE68 \uB4F1"
  })), /*#__PURE__*/React.createElement(Field, {
    label: "\uBCD1\uC6D0 \uBC29\uBB38 \uAE30\uB85D"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: hospital,
    onChange: e => setHospital(e.target.value),
    placeholder: "\u25CB\u25CB\uC18C\uC544\uACFC \uBC29\uBB38, \uCC98\uBC29 \uB4F1"
  })), /*#__PURE__*/React.createElement(DateTimeField, {
    value: at,
    onChange: setAt,
    label: "\uAE30\uB85D \uC2DC\uAC04"
  }), /*#__PURE__*/React.createElement(Btn, {
    onClick: save,
    disabled: busy,
    className: "w-full"
  }, busy ? "저장 중..." : "건강 기록 추가")), items && items.some(r => r.temp) && /*#__PURE__*/React.createElement(Card, {
    className: "p-4"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white mb-2"
  }, "\uCCB4\uC628 \uCD94\uC774 (\u2103)"), /*#__PURE__*/React.createElement("div", {
    style: {
      width: "100%",
      height: 170
    }
  }, /*#__PURE__*/React.createElement(ResponsiveContainer, null, /*#__PURE__*/React.createElement(LineChart, {
    data: [...items].filter(r => r.temp).reverse().map(r => ({
      date: fmtDate(r.at),
      temp: r.temp
    })),
    margin: {
      top: 5,
      right: 5,
      left: -20,
      bottom: 0
    }
  }, /*#__PURE__*/React.createElement(CartesianGrid, {
    strokeDasharray: "3 3",
    stroke: "#e2e8f0"
  }), /*#__PURE__*/React.createElement(XAxis, {
    dataKey: "date",
    tick: {
      fontSize: 12
    }
  }), /*#__PURE__*/React.createElement(YAxis, {
    domain: [35, 40],
    tick: {
      fontSize: 12
    }
  }), /*#__PURE__*/React.createElement(Tooltip, null), /*#__PURE__*/React.createElement(ReferenceLine, {
    y: 38,
    stroke: "#f43f5e",
    strokeDasharray: "4 4",
    label: {
      value: "발열 38℃",
      fontSize: 12,
      fill: "#f43f5e"
    }
  }), /*#__PURE__*/React.createElement(ReferenceLine, {
    y: 37.5,
    stroke: "#f59e0b",
    strokeDasharray: "4 4"
  }), /*#__PURE__*/React.createElement(Line, {
    type: "monotone",
    dataKey: "temp",
    stroke: "#14b8a6",
    strokeWidth: 2,
    dot: {
      r: 3
    }
  }))))), /*#__PURE__*/React.createElement(Card, {
    className: "p-4"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white mb-1"
  }, "\uC608\uBC29\uC811\uC885 \uCCB4\uD06C\uB9AC\uC2A4\uD2B8"), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 mb-3"
  }, "\uC9C8\uBCD1\uAD00\uB9AC\uCCAD \uD45C\uC900\uC608\uBC29\uC811\uC885\uC77C\uC815 \uAE30\uC900 (\uCC38\uACE0\uC6A9)"), /*#__PURE__*/React.createElement("div", {
    className: "space-y-3"
  }, VACCINES.map(g => /*#__PURE__*/React.createElement("div", {
    key: g.age
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-xs font-semibold text-teal-600 dark:text-teal-400 mb-1.5"
  }, g.age), /*#__PURE__*/React.createElement("div", {
    className: "space-y-1.5"
  }, g.items.map(v => {
    const key = `${g.age}|${v}`;
    const done = !!vacDone[key];
    return /*#__PURE__*/React.createElement("label", {
      key: key,
      className: "flex items-center gap-2.5 cursor-pointer"
    }, /*#__PURE__*/React.createElement("input", {
      type: "checkbox",
      checked: done,
      onChange: () => toggleVac(key),
      className: "w-5 h-5 rounded accent-teal-500",
      "aria-label": `${v} 접종 완료`
    }), /*#__PURE__*/React.createElement("span", {
      className: `text-sm ${done ? "line-through text-slate-400" : "text-slate-700 dark:text-slate-200"}`
    }, v));
  })))))), /*#__PURE__*/React.createElement(RecordList, {
    items: items,
    render: r => /*#__PURE__*/React.createElement(React.Fragment, null, r.temp ? `🌡️ ${r.temp}℃ ` : "", r.symptom ? `· ${r.symptom} ` : "", r.hospital ? `· 🏥 ${r.hospital}` : "")
  }));
};

/* ========================================================================
   14. 임신 초기 기록 (초음파 + 검사 + 타임라인)
   ======================================================================== */
// CRL 유효 주수 안내 (육아 전문가 검토 #1)
/* ========================================================================
   13-b. 유축 / 투약 / 이유식 / 마일스톤 / 메모 (신규 기록 종류)
   ======================================================================== */
const PumpTracker = () => {
  const {
    user,
    profile
  } = useAuth();
  const toast = useToast();
  const units = useUnits();
  const items = useRecords("pump", 100);
  const [side, setSide] = useState("both");
  const [amount, setAmount] = useState("");
  const [dur, setDur] = useState("");
  const [at, setAt] = useState(toLocalInput(new Date()));
  const [picked, setPicked] = useState(false); // 시각을 직접 골랐는지
  const [busy, setBusy] = useState(false);
  const last = items && items[0];
  const save = async () => {
    setBusy(true);
    try {
      const d = dur ? Number(dur) : null;
      const isNow = !picked || Math.abs(Date.now() - fromLocalInput(at).getTime()) < 2 * 60000;
      await addRecord("pump", {
        side,
        amount: amount ? units.volToMl(amount) : null,
        durationMin: d,
        at: isNow ? pumpStartAt(d) : fromLocalInput(at)
      }, user, profile);
      setAmount("");
      setDur("");
      setAt(toLocalInput(new Date()));
      setPicked(false);
      toast("유축 기록을 추가했어요.", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const sideL = {
    left: "왼쪽",
    right: "오른쪽",
    both: "양쪽"
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement(Card, {
    className: "p-4 space-y-3"
  }, /*#__PURE__*/React.createElement(ChipGroup, {
    label: "\uC720\uCD95 \uC704\uCE58",
    value: side,
    onChange: setSide,
    options: [{
      value: "left",
      label: "왼쪽"
    }, {
      value: "right",
      label: "오른쪽"
    }, {
      value: "both",
      label: "양쪽"
    }]
  }), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-3"
  }, /*#__PURE__*/React.createElement(Field, {
    label: `유축량 (${units.volLabel})`
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "number",
    inputMode: "decimal",
    value: amount,
    onChange: e => setAmount(e.target.value),
    placeholder: units.vol === "oz" ? "3" : "80"
  })), /*#__PURE__*/React.createElement(Field, {
    label: "\uC2DC\uAC04 (\uBD84)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "number",
    inputMode: "numeric",
    value: dur,
    onChange: e => setDur(e.target.value),
    placeholder: "15"
  }))), /*#__PURE__*/React.createElement(DateTimeField, {
    value: at,
    onChange: v => {
      setAt(v);
      setPicked(true);
    },
    label: "\uC2DC\uC791 \uC2DC\uAC01"
  }), /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-500 dark:text-slate-400"
  }, "\uC9C0\uAE08 \uC800\uC7A5\uD558\uBA74 \uC801\uC740 \uC2DC\uAC04(\uBD84)\uB9CC\uD07C \uC55E\uB2F9\uACA8 \uC2DC\uC791 \uC2DC\uAC01\uC73C\uB85C \uB0A8\uACA8\uC694."), /*#__PURE__*/React.createElement(Btn, {
    onClick: save,
    disabled: busy,
    className: "w-full"
  }, busy ? "저장 중..." : "유축 기록 저장")), /*#__PURE__*/React.createElement(RecordList, {
    items: items,
    render: r => /*#__PURE__*/React.createElement(React.Fragment, null, "\uD83E\uDD31 ", sideL[r.side] || "", r.amount ? ` · ${units.fmtVol(r.amount)}` : "", r.durationMin ? ` · ${r.durationMin}분` : "")
  }));
};
const MedTracker = () => {
  const {
    user,
    profile
  } = useAuth();
  const toast = useToast();
  const items = useRecords("med", 100);
  const [name, setName] = useState("");
  const [dose, setDose] = useState("");
  const [at, setAt] = useState(toLocalInput(new Date()));
  const [busy, setBusy] = useState(false);
  const presets = ["해열제(타이레놀)", "해열제(부루펜)", "항생제", "유산균", "비타민D", "감기약"];
  const save = async () => {
    if (!name.trim()) {
      toast("약 이름을 입력하세요.", "error");
      return;
    }
    setBusy(true);
    try {
      await addRecord("med", {
        name: name.trim(),
        dose: dose || null,
        at: fromLocalInput(at)
      }, user, profile);
      setName("");
      setDose("");
      setAt(toLocalInput(new Date()));
      toast("투약 기록을 추가했어요.", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  // 해열제 4시간 간격 안내
  const lastFever = items && items.find(r => /해열|타이레놀|부루펜/.test(r.name || ""));
  const feverGapH = lastFever ? (Date.now() - toDate(lastFever.at)) / 3600000 : null;
  return /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement(MedicalDisclaimer, null), feverGapH != null && feverGapH < 4 && /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-amber-600 bg-amber-50 dark:bg-amber-900/30 rounded-lg px-3 py-2"
  }, "\u23F1\uFE0F \uB9C8\uC9C0\uB9C9 \uD574\uC5F4\uC81C\uC5D0\uC11C ", feverGapH.toFixed(1), "\uC2DC\uAC04 \uC9C0\uB0AC\uC5B4\uC694. \uBCF4\uD1B5 4~6\uC2DC\uAC04 \uAC04\uACA9\uC73C\uB85C \uC4F4\uB2E4\uACE0 \uD558\uC9C0\uB9CC, \uAC04\uACA9\xB7\uC6A9\uB7C9\uC740 \uCC98\uBC29\uC744 \uB530\uB77C\uC8FC\uC138\uC694."), /*#__PURE__*/React.createElement(Card, {
    className: "p-4 space-y-3"
  }, /*#__PURE__*/React.createElement(Field, {
    label: "\uC57D \uC774\uB984"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: name,
    onChange: e => setName(e.target.value),
    placeholder: "\uC608: \uD574\uC5F4\uC81C(\uD0C0\uC774\uB808\uB180)"
  })), /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap gap-1.5"
  }, presets.map(p => /*#__PURE__*/React.createElement("button", {
    key: p,
    type: "button",
    onClick: () => setName(p),
    className: "text-xs px-3 min-h-[44px] rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
  }, p))), /*#__PURE__*/React.createElement(Field, {
    label: "\uC6A9\uB7C9 (\uC120\uD0DD)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: dose,
    onChange: e => setDose(e.target.value),
    placeholder: "\uC608: 4ml, 1\uC815"
  })), /*#__PURE__*/React.createElement(DateTimeField, {
    value: at,
    onChange: setAt
  }), /*#__PURE__*/React.createElement(Btn, {
    onClick: save,
    disabled: busy,
    className: "w-full"
  }, busy ? "저장 중..." : "투약 기록 저장")), /*#__PURE__*/React.createElement(RecordList, {
    items: items,
    render: r => /*#__PURE__*/React.createElement(React.Fragment, null, "\uD83D\uDC8A ", r.name, r.dose ? ` · ${r.dose}` : "")
  }));
};
const SolidTracker = () => {
  const {
    user,
    profile
  } = useAuth();
  const toast = useToast();
  const items = useRecords("solid", 100);
  const [food, setFood] = useState("");
  const [amount, setAmount] = useState("");
  const [reaction, setReaction] = useState("none");
  const [note, setNote] = useState("");
  const [at, setAt] = useState(toLocalInput(new Date()));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!food.trim()) {
      toast("음식 이름을 입력하세요.", "error");
      return;
    }
    setBusy(true);
    try {
      await addRecord("solid", {
        food: food.trim(),
        amount: amount || null,
        reaction,
        note: note || null,
        at: fromLocalInput(at)
      }, user, profile);
      setFood("");
      setAmount("");
      setReaction("none");
      setNote("");
      setAt(toLocalInput(new Date()));
      toast("이유식 기록을 추가했어요.", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement(Card, {
    className: "p-4 space-y-3"
  }, /*#__PURE__*/React.createElement(Field, {
    label: "\uC74C\uC2DD (\uC0C8 \uC74C\uC2DD\uC740 \uC54C\uB808\uB974\uAE30 \uAD00\uCC30)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: food,
    onChange: e => setFood(e.target.value),
    placeholder: "\uC608: \uC300\uBBF8\uC74C, \uC0AC\uACFC, \uACC4\uB780\uB178\uB978\uC790"
  })), /*#__PURE__*/React.createElement(Field, {
    label: "\uC591 (\uC120\uD0DD)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: amount,
    onChange: e => setAmount(e.target.value),
    placeholder: "\uC608: 30g, 5\uC2A4\uD47C"
  })), /*#__PURE__*/React.createElement(ChipGroup, {
    label: "\uBC18\uC751(\uC54C\uB808\uB974\uAE30)",
    value: reaction,
    onChange: setReaction,
    options: [{
      value: "none",
      label: "👍 별일 없음"
    }, {
      value: "mild",
      label: "🟡 약간(발진 등)"
    }, {
      value: "bad",
      label: "🔴 심함"
    }]
  }), reaction !== "none" && /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-rose-600 bg-rose-50 dark:bg-rose-900/30 rounded-lg px-3 py-2"
  }, "\u26A0\uFE0F \uADF8 \uC74C\uC2DD\uC744 \uC7A0\uC2DC \uBA48\uCD94\uACE0, \uC5B4\uB5A4 \uBC18\uC751\uC774\uC5C8\uB294\uC9C0 \uC801\uC5B4 \uC18C\uC544\uACFC\uC5D0 \uBCF4\uC5EC\uC8FC\uC138\uC694. \uC228\uC26C\uAE30\uAC00 \uD798\uB4E4\uC5B4 \uBCF4\uC774\uBA74 \uBC14\uB85C \uC751\uAE09\uC2E4\uB85C \uAC00\uC138\uC694."), /*#__PURE__*/React.createElement(Field, {
    label: "\uBA54\uBAA8 (\uC120\uD0DD)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: note,
    onChange: e => setNote(e.target.value),
    placeholder: "\uC798 \uBA39\uC74C / \uBC49\uC74C \uB4F1"
  })), /*#__PURE__*/React.createElement(DateTimeField, {
    value: at,
    onChange: setAt
  }), /*#__PURE__*/React.createElement(Btn, {
    onClick: save,
    disabled: busy,
    className: "w-full"
  }, busy ? "저장 중..." : "이유식 기록 저장")), /*#__PURE__*/React.createElement(RecordList, {
    items: items,
    render: r => /*#__PURE__*/React.createElement(React.Fragment, null, "\uD83E\uDD63 ", r.food, r.amount ? ` · ${r.amount}` : "", r.reaction && r.reaction !== "none" ? r.reaction === "bad" ? " · 🔴알레르기" : " · 🟡반응" : "")
  }));
};

// 📖 첫돌 다이어리 슬롯 (처음 순간 + 귀여운 문구)
const DIARY_SLOTS = [{
  key: "born",
  icon: "🐣",
  title: "세상에 온 날",
  quote: "네가 우리에게 온 그날, 온 세상이 반짝였어 ✨"
}, {
  key: "cord",
  icon: "🩹",
  title: "탯줄 떨어진 날",
  quote: "배꼽 도장 쾅! 이제 진짜 엄마 아빠 품 아기 💛"
}, {
  key: "smile",
  icon: "😊",
  title: "첫 미소",
  quote: "너의 첫 미소에 온 세상이 환해졌어 ☺️"
}, {
  key: "neck",
  icon: "🙆",
  title: "목 가누기",
  quote: "혼자 고개를 든 날, 참 대견했어 💪"
}, {
  key: "rollover",
  icon: "🔄",
  title: "첫 뒤집기",
  quote: "데굴— 세상을 뒤집은 날! 🌍"
}, {
  key: "tooth",
  icon: "🦷",
  title: "첫 이",
  quote: "하얀 이가 쏙, 앙증맞은 이앓이 🦷"
}, {
  key: "babble",
  icon: "💬",
  title: "첫 옹알이",
  quote: "옹알옹알, 너의 첫 이야기 🎵"
}, {
  key: "sit",
  icon: "🪑",
  title: "혼자 앉기",
  quote: "혼자 앉아 세상을 바라본 날 👀"
}, {
  key: "crawl",
  icon: "🐛",
  title: "기어다니기",
  quote: "온 집이 너의 놀이터가 됐어 🏠"
}, {
  key: "stand",
  icon: "🧍",
  title: "잡고 서기",
  quote: "두 발로 우뚝, 한 뼘 더 컸구나 🌱"
}, {
  key: "word",
  icon: "🗣️",
  title: "첫 단어",
  quote: "세상에서 가장 예쁜 첫 말 💛"
}, {
  key: "walk",
  icon: "👣",
  title: "첫 걸음",
  quote: "한 걸음, 두 걸음… 큰 세상으로 👣"
}, {
  key: "birthday",
  icon: "🎂",
  title: "첫 생일 (돌)",
  quote: "우리 아기, 첫 번째 생일 축하해 🎉"
}];
const DiaryEntryModal = ({
  entry,
  onClose
}) => {
  const {
    user,
    profile,
    isAdmin
  } = useAuth();
  const baby = useBaby();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [image, setImage] = useState(null);
  const [at, setAt] = useState(toLocalInput(new Date()));
  const [busy, setBusy] = useState(false);
  const fileRef = useRef();
  const slot = entry && entry.slot;
  const rec = entry && entry.record;
  useEffect(() => {
    if (!entry) return;
    setTitle(rec ? rec.title || "" : slot ? slot.title : "");
    setNote(rec ? rec.note || "" : "");
    setImage(rec ? rec.image || null : null);
    setAt(rec ? toLocalInput(rec.at) : toLocalInput(new Date()));
  }, [entry && (rec ? rec.id : slot ? slot.key : "free")]);
  const pickImage = async e => {
    const f = (e.target.files || [])[0];
    if (!f) return;
    try {
      setBusy(true);
      setImage(await compressToDataURL(f));
    } catch (ex) {
      toast(errMsg(ex), "error");
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (!title.trim()) {
      toast("제목을 입력하세요.", "error");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        title: title.trim(),
        note: note || null,
        image: image || null,
        slot: slot ? slot.key : null,
        at: fromLocalInput(at)
      };
      if (rec) await COL.records().doc(rec.id).update(payload);else await addRecord("milestone", payload, user, profile);
      /* "세상에 온 날" 을 적었는데 아기 정보에 출생일이 없으면 같이 넣는다.
         D-day 와 홈은 아기 정보의 출생일로만 바뀐다 — 여기만 적고 왜
         D-day 가 그대로냐고 물었다 (2026-12-08). 이미 있으면 건드리지 않는다. */
      let extra = "";
      if (slot && slot.key === "born" && isAdmin && !baby.birthDate && payload.at <= new Date()) {
        const d = payload.at;
        await COL.settings().set({
          birthDate: ymd(d),
          birthTime: `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
        }, {
          merge: true
        });
        extra = " 출생일·시각도 아기 정보에 넣었어요 — 홈이 바뀌어요 🐣";
      }
      toast("다이어리에 담았어요 📖" + extra, "success", extra ? {
        ms: 6000
      } : undefined);
      onClose();
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  return /*#__PURE__*/React.createElement(Modal, {
    open: !!entry,
    onClose: onClose,
    title: slot ? `${slot.icon} ${slot.title}` : "🎉 순간 기록"
  }, entry && /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, slot && /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-violet-500 bg-violet-50 dark:bg-violet-900/20 rounded-xl p-3"
  }, slot.quote), /*#__PURE__*/React.createElement("input", {
    ref: fileRef,
    type: "file",
    accept: "image/*",
    onChange: pickImage,
    className: "hidden"
  }), image ? /*#__PURE__*/React.createElement("div", {
    className: "relative"
  }, /*#__PURE__*/React.createElement("img", {
    src: image,
    alt: "",
    className: "w-full rounded-xl"
  }), /*#__PURE__*/React.createElement("button", {
    onClick: () => setImage(null),
    "aria-label": "\uC0AC\uC9C4 \uC81C\uAC70",
    className: "absolute top-0 right-0 w-11 h-11 flex items-center justify-center text-white text-lg"
  }, /*#__PURE__*/React.createElement("span", {
    className: "w-8 h-8 rounded-full bg-black/50 flex items-center justify-center",
    "aria-hidden": "true"
  }, "\xD7"))) : /*#__PURE__*/React.createElement("button", {
    onClick: () => fileRef.current.click(),
    className: "w-full border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-2xl py-6 text-slate-400 hover:border-teal-400"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-3xl mb-1"
  }, "\uD83D\uDCF7"), /*#__PURE__*/React.createElement("p", {
    className: "text-sm"
  }, "\uC0AC\uC9C4 \uCD94\uAC00")), !slot && /*#__PURE__*/React.createElement(Field, {
    label: "\uC81C\uBAA9"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: title,
    onChange: e => setTitle(e.target.value),
    placeholder: "\uC608: \uCCAB \uBB3C\uB180\uC774"
  })), /*#__PURE__*/React.createElement(Field, {
    label: "\uD55C\uB9C8\uB514 (\uC120\uD0DD)"
  }, /*#__PURE__*/React.createElement("textarea", {
    className: inputCls,
    rows: "2",
    value: note,
    onChange: e => setNote(e.target.value),
    placeholder: "\uADF8\uB0A0\uC758 \uAE30\uC5B5\uC744 \uB0A8\uACA8\uBCF4\uC138\uC694"
  })), /*#__PURE__*/React.createElement(DateTimeField, {
    value: at,
    onChange: setAt,
    label: "\uB0A0\uC9DC"
  }), /*#__PURE__*/React.createElement(Btn, {
    onClick: save,
    disabled: busy,
    className: "w-full"
  }, busy ? "저장 중..." : "📖 다이어리에 담기")));
};
const DiaryTracker = () => {
  const {
    user
  } = useAuth();
  const toast = useToast();
  const baby = useBaby();
  const items = useRecords("milestone", 200);
  const [entry, setEntry] = useState(null);
  const bySlot = {};
  (items || []).forEach(r => {
    if (r.slot && !bySlot[r.slot]) bySlot[r.slot] = r;
  });
  const free = (items || []).filter(r => !r.slot);
  const ageAt = d => daysOld(baby, d); // 태어난 날이 1일
  const doneCount = DIARY_SLOTS.filter(s => bySlot[s.key]).length;
  const printBook = () => {
    const filled = DIARY_SLOTS.map(sl => ({
      sl,
      r: bySlot[sl.key]
    })).filter(x => x.r);
    if (filled.length === 0) {
      toast("먼저 다이어리를 채워주세요 📖", "error");
      return;
    }
    /* 이 창은 앱과 같은 출처라 로그인 세션을 읽을 수 있다. 끼워 넣는 값은 전부
       이스케이프하고, 그림 주소는 https: / data:image/ 만 받는다 (src/lib/html.ts). */
    const esc = escapeHtml;
    const pages = filled.map(({
      sl,
      r
    }) => {
      const age = ageAt(r.at);
      const src = safeImgSrc(r.image);
      const media = src ? `<img src="${src}" style="width:100%;height:55vh;object-fit:cover;border-radius:18px"/>` : `<div style="font-size:130px;padding:80px 0">${esc(sl.icon)}</div>`;
      return `<div class="page">${media}<h2>${esc(sl.icon)} ${esc(sl.title)}</h2><p class="q">${esc(sl.quote)}</p><p class="d">${r.at ? esc(fmtDate(r.at)) : ""}${age != null ? ` · 생후 ${esc(age)}일` : ""}</p>${r.note ? `<p class="n">${esc(r.note)}</p>` : ""}</div>`;
    }).join("");
    const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(baby.name)} 첫돌 다이어리</title><style>@page{margin:0}body{font-family:'Noto Sans KR',sans-serif;margin:0;background:#fdfbf7;color:#334155}.cover{height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;background:linear-gradient(135deg,#7dd3c0,#a78bfa);color:#fff;page-break-after:always}.cover h1{font-size:44px;margin:8px}.page{min-height:100vh;box-sizing:border-box;padding:32px;text-align:center;page-break-after:always;display:flex;flex-direction:column;justify-content:center}.page h2{font-size:26px;margin:18px 0 6px}.q{color:#7c3aed;font-size:16px;margin:0}.d{color:#64748b;font-size:14px;margin-top:8px}.n{margin-top:14px;font-size:15px;white-space:pre-wrap}</style></head><body><div class="cover"><div style="font-size:90px">🍼</div><h1>${esc(baby.name)}</h1><p style="font-size:22px">첫돌 다이어리</p></div>${pages}<script>window.onload=function(){setTimeout(function(){window.print()},400)}<\/script></body></html>`;
    const w = window.open("", "_blank");
    if (w) {
      w.document.write(html);
      w.document.close();
    } else toast("팝업이 차단됐어요. 허용해주세요.", "error");
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white"
  }, "\uD83D\uDCD6 \uCCAB\uB3CC \uB2E4\uC774\uC5B4\uB9AC"), /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-400"
  }, "\uCC98\uC74C \uC21C\uAC04\uC744 \uC0AC\uC9C4\xB7\uD55C\uB9C8\uB514\uC640 \uD568\uAED8 \xB7 ", doneCount, "/", DIARY_SLOTS.length)), /*#__PURE__*/React.createElement(Btn, {
    onClick: printBook,
    variant: "lavender",
    className: "text-sm py-2 px-3"
  }, "\uD83D\uDCD6 \uCC45\uC73C\uB85C")), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-2.5"
  }, DIARY_SLOTS.map(sl => {
    const r = bySlot[sl.key];
    return /*#__PURE__*/React.createElement("button", {
      key: sl.key,
      onClick: () => setEntry({
        slot: sl,
        record: r
      }),
      className: `text-left rounded-2xl border overflow-hidden active:scale-[.98] transition ${r ? "border-teal-200 dark:border-teal-800" : "border-dashed border-slate-200 dark:border-slate-700"}`
    }, r && r.image ? /*#__PURE__*/React.createElement("img", {
      src: r.image,
      alt: "",
      className: "w-full h-24 object-cover"
    }) : /*#__PURE__*/React.createElement("div", {
      className: `h-24 flex items-center justify-center text-3xl ${r ? "bg-teal-50 dark:bg-teal-900/20" : "bg-slate-50 dark:bg-slate-700/40"}`
    }, sl.icon), /*#__PURE__*/React.createElement("div", {
      className: "p-2"
    }, /*#__PURE__*/React.createElement("p", {
      className: "text-sm font-bold text-slate-700 dark:text-slate-200 truncate"
    }, sl.title), r ? /*#__PURE__*/React.createElement("p", {
      className: "text-[12px] text-teal-500"
    }, fmtDate(r.at), ageAt(r.at) != null ? ` · 생후 ${ageAt(r.at)}일` : "") : /*#__PURE__*/React.createElement("p", {
      className: "text-[12px] text-slate-400"
    }, "\uAE30\uB85D\uD558\uAE30 \u203A")));
  })), /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between pt-1"
  }, /*#__PURE__*/React.createElement("h4", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200"
  }, "\u2728 \uADF8 \uBC16\uC758 \uC21C\uAC04"), /*#__PURE__*/React.createElement("button", {
    onClick: () => setEntry({
      slot: null,
      record: null
    }),
    className: "text-xs text-teal-600 dark:text-teal-400"
  }, "+ \uCD94\uAC00")), free.length > 0 && /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-2.5"
  }, free.map(r => /*#__PURE__*/React.createElement("button", {
    key: r.id,
    onClick: () => setEntry({
      slot: null,
      record: r
    }),
    className: "text-left rounded-2xl border border-slate-100 dark:border-slate-700 overflow-hidden active:scale-[.98]"
  }, r.image ? /*#__PURE__*/React.createElement("img", {
    src: r.image,
    alt: "",
    className: "w-full h-24 object-cover"
  }) : /*#__PURE__*/React.createElement("div", {
    className: "h-24 flex items-center justify-center text-3xl bg-slate-50 dark:bg-slate-700/40"
  }, "\uD83C\uDF89"), /*#__PURE__*/React.createElement("div", {
    className: "p-2"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200 truncate"
  }, r.title), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-teal-500"
  }, fmtDate(r.at)))))), /*#__PURE__*/React.createElement(DiaryEntryModal, {
    entry: entry,
    onClose: () => setEntry(null)
  }));
};
const PrenatalTracker = ({
  openUpload
}) => {
  const {
    user,
    profile,
    isAdmin
  } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const items = useRecords("prenatal", 100);
  const photos = usePhotos(200);
  const parent = useIsParent();
  const usPhotos = (photos || []).filter(p => p.category === "ultrasound" && canSeePhoto(p, user.uid, isAdmin, parent)).sort((a, b) => toDate(b.takenAt || b.createdAt) - toDate(a.takenAt || a.createdAt));
  const [detail, setDetail] = useState(null);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({
    week: "",
    crl: "",
    bpd: "",
    hc: "",
    ac: "",
    fl: "",
    efw: "",
    fhr: "",
    afi: "",
    note: ""
  });
  const [at, setAt] = useState(toLocalInput(new Date()));
  const [busy, setBusy] = useState(false);
  const set = k => e => setF(p => ({
    ...p,
    [k]: e.target.value
  }));
  const crl = crlGuide(f.week);
  const fhr = fhrCheck(f.fhr);
  const save = async () => {
    if (!f.week) {
      toast("임신 주수를 입력하세요.", "error");
      return;
    }
    setBusy(true);
    try {
      const data = {};
      Object.keys(f).forEach(k => {
        data[k] = f[k] === "" ? null : k === "note" ? f[k] : Number(f[k]);
      });
      await addRecord("prenatal", {
        ...data,
        at: fromLocalInput(at)
      }, user, profile);
      setOpen(false);
      setF({
        week: "",
        crl: "",
        bpd: "",
        hc: "",
        ac: "",
        fl: "",
        efw: "",
        fhr: "",
        afi: "",
        note: ""
      });
      setAt(toLocalInput(new Date()));
      toast("초음파 기록을 추가했어요.", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const sorted = items ? [...items].sort((a, b) => (a.week || 0) - (b.week || 0)) : null;
  return /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement(MedicalDisclaimer, null), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-3"
  }, /*#__PURE__*/React.createElement(Btn, {
    onClick: () => setOpen(true)
  }, "\uD83D\uDD2C \uCD08\uC74C\uD30C \uAE30\uB85D"), /*#__PURE__*/React.createElement(Btn, {
    variant: "lavender",
    onClick: openUpload
  }, "\uD83D\uDCF7 \uCD08\uC74C\uD30C \uC0AC\uC9C4")), usPhotos.length > 0 && /*#__PURE__*/React.createElement(Card, {
    className: "p-3"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200 mb-2 px-1"
  }, "\uD83D\uDDBC\uFE0F \uCD08\uC74C\uD30C \uC0AC\uC9C4 ", usPhotos.length, "\uC7A5"), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-3 gap-2"
  }, usPhotos.map((p, i) => /*#__PURE__*/React.createElement("button", {
    key: p.id,
    onClick: () => setDetail(i),
    className: "block",
    "aria-label": "\uCD08\uC74C\uD30C \uC0AC\uC9C4 \uC5F4\uAE30"
  }, /*#__PURE__*/React.createElement("img", {
    src: p.url,
    alt: p.caption || "초음파",
    loading: "lazy",
    className: "w-full aspect-square object-cover rounded-lg bg-slate-100 dark:bg-slate-700"
  }))))), detail != null && /*#__PURE__*/React.createElement(PhotoDetail, {
    list: usPhotos,
    index: detail,
    setIndex: setDetail,
    uid: user.uid,
    saved: new Set(),
    onClose: () => setDetail(null)
  }), !sorted ? /*#__PURE__*/React.createElement(Spinner, null) : sorted.length === 0 ? /*#__PURE__*/React.createElement(Card, {
    className: "p-6 text-center text-sm text-slate-400"
  }, "\uC544\uC9C1 \uCD08\uC74C\uD30C \uAE30\uB85D\uC774 \uC5C6\uC5B4\uC694.") : /*#__PURE__*/React.createElement("div", {
    className: "space-y-3"
  }, sorted.map(r => {
    const fc = fhrCheck(r.fhr);
    return /*#__PURE__*/React.createElement(Card, {
      key: r.id,
      className: "p-4"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center justify-between mb-2"
    }, /*#__PURE__*/React.createElement("span", {
      className: "text-base font-bold text-violet-500"
    }, "\uC784\uC2E0 ", r.week, "\uC8FC"), /*#__PURE__*/React.createElement("span", {
      className: "text-xs text-slate-400"
    }, fmtDate(r.at), " \xB7 ", r.creatorName)), /*#__PURE__*/React.createElement("div", {
      className: "grid grid-cols-3 gap-x-2 gap-y-1 text-sm text-slate-600 dark:text-slate-300"
    }, r.crl != null && /*#__PURE__*/React.createElement("span", null, "CRL ", r.crl, "mm"), r.bpd != null && /*#__PURE__*/React.createElement("span", null, "BPD ", r.bpd, "mm"), r.hc != null && /*#__PURE__*/React.createElement("span", null, "HC ", r.hc, "mm"), r.ac != null && /*#__PURE__*/React.createElement("span", null, "AC ", r.ac, "mm"), r.fl != null && /*#__PURE__*/React.createElement("span", null, "FL ", r.fl, "mm"), r.fhr != null && /*#__PURE__*/React.createElement("span", null, "\uC2EC\uBC15 ", r.fhr, "bpm"), r.afi != null && /*#__PURE__*/React.createElement("span", null, "AFI ", r.afi), r.efw != null && /*#__PURE__*/React.createElement("span", {
      className: "col-span-3"
    }, "\uCD94\uC815\uCCB4\uC911 ", r.efw, "g ", /*#__PURE__*/React.createElement("span", {
      className: "text-[12px] text-amber-500"
    }, "(\xB115~20% \uC624\uCC28)"))), fc && !fc.ok && /*#__PURE__*/React.createElement("p", {
      className: "text-xs text-rose-500 mt-2"
    }, fc.msg), r.note && /*#__PURE__*/React.createElement("p", {
      className: "text-sm text-slate-500 dark:text-slate-400 mt-2 border-t border-slate-100 dark:border-slate-700 pt-2"
    }, r.note), (isAdmin || r.createdBy === user.uid) && /*#__PURE__*/React.createElement("button", {
      onClick: async () => {
        if (await confirm("이 기록을 삭제할까요?")) deleteRecord(r.id);
      },
      className: "text-xs text-rose-400 mt-2"
    }, "\uC0AD\uC81C"));
  })), /*#__PURE__*/React.createElement(Modal, {
    open: open,
    onClose: () => setOpen(false),
    title: "\uD83D\uDD2C \uCD08\uC74C\uD30C \uAE30\uB85D \uCD94\uAC00"
  }, /*#__PURE__*/React.createElement("div", {
    className: "space-y-3"
  }, /*#__PURE__*/React.createElement(DateTimeField, {
    value: at,
    onChange: setAt,
    label: "\uAC80\uC0AC \uB0A0\uC9DC\xB7\uC2DC\uAC04"
  }), /*#__PURE__*/React.createElement(Field, {
    label: "\uC784\uC2E0 \uC8FC\uC218 *"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "number",
    inputMode: "numeric",
    value: f.week,
    onChange: set("week"),
    placeholder: "12"
  })), crl && /*#__PURE__*/React.createElement("p", {
    className: `text-xs rounded-lg px-3 py-2 ${crl.ok ? "text-teal-600 bg-teal-50 dark:bg-teal-900/30" : "text-amber-600 bg-amber-50 dark:bg-amber-900/30"}`
  }, crl.msg), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-3"
  }, /*#__PURE__*/React.createElement(Field, {
    label: "CRL (mm)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "number",
    inputMode: "decimal",
    value: f.crl,
    onChange: set("crl")
  })), /*#__PURE__*/React.createElement(Field, {
    label: "BPD (mm)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "number",
    inputMode: "decimal",
    value: f.bpd,
    onChange: set("bpd")
  })), /*#__PURE__*/React.createElement(Field, {
    label: "HC (mm)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "number",
    inputMode: "decimal",
    value: f.hc,
    onChange: set("hc")
  })), /*#__PURE__*/React.createElement(Field, {
    label: "AC (mm)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "number",
    inputMode: "decimal",
    value: f.ac,
    onChange: set("ac")
  })), /*#__PURE__*/React.createElement(Field, {
    label: "FL (mm)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "number",
    inputMode: "decimal",
    value: f.fl,
    onChange: set("fl")
  })), /*#__PURE__*/React.createElement(Field, {
    label: "\uCD94\uC815\uCCB4\uC911 (g)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "number",
    inputMode: "decimal",
    value: f.efw,
    onChange: set("efw")
  })), /*#__PURE__*/React.createElement(Field, {
    label: "\uC2EC\uBC15\uC218 (bpm)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "number",
    inputMode: "numeric",
    value: f.fhr,
    onChange: set("fhr")
  })), /*#__PURE__*/React.createElement(Field, {
    label: "AFI (\uC591\uC218)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    type: "number",
    inputMode: "decimal",
    value: f.afi,
    onChange: set("afi")
  }))), fhr && /*#__PURE__*/React.createElement("p", {
    className: `text-xs rounded-lg px-3 py-2 ${fhr.ok ? "text-teal-600 bg-teal-50 dark:bg-teal-900/30" : "text-rose-600 bg-rose-50 dark:bg-rose-900/30"}`
  }, fhr.msg), /*#__PURE__*/React.createElement(Field, {
    label: "\uC18C\uACAC / \uBA54\uBAA8"
  }, /*#__PURE__*/React.createElement("textarea", {
    className: inputCls,
    rows: "3",
    value: f.note,
    onChange: set("note"),
    placeholder: "\uAC80\uC0AC \uAE30\uB85D(\uD608\uC561\xB7\uAE30\uD615\uC544\xB7\uC784\uB2F9\uAC80\uC0AC \uACB0\uACFC \uB4F1)\uB3C4 \uD568\uAED8 \uB0A8\uACA8\uBCF4\uC138\uC694"
  })), /*#__PURE__*/React.createElement(Btn, {
    onClick: save,
    disabled: busy,
    className: "w-full"
  }, busy ? "저장 중..." : "기록 저장"))));
};

/* ========================================================================
   15. 공용 기록 리스트 (입력자/시각/삭제)
   ======================================================================== */
// 기록 종류별 수정 가능한 필드 정의
const numOrNull = v => v === "" || v == null ? null : Number(v);
const renderEditFields = (e, upd) => {
  const set = k => ev => upd({
    ...e,
    [k]: ev.target.value
  });
  switch (e.type) {
    case "feeding":
      return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(ChipGroup, {
        label: "\uC218\uC720 \uC885\uB958",
        value: e.kind,
        onChange: v => upd({
          ...e,
          kind: v
        }),
        options: [{
          value: "breast",
          label: "🤱 직수"
        }, {
          value: "expressed",
          label: "🍼 모유"
        }, {
          value: "formula",
          label: "🍼 분유"
        }, {
          value: "mixed",
          label: "🥛 혼합"
        }]
      }), e.kind === "breast" && /*#__PURE__*/React.createElement(ChipGroup, {
        label: "\uC704\uCE58",
        value: e.side || "left",
        onChange: v => upd({
          ...e,
          side: v
        }),
        options: [{
          value: "left",
          label: "왼쪽"
        }, {
          value: "right",
          label: "오른쪽"
        }, {
          value: "both",
          label: "양쪽"
        }]
      }), /*#__PURE__*/React.createElement("div", {
        className: "grid grid-cols-2 gap-3"
      }, /*#__PURE__*/React.createElement(Field, {
        label: "\uC218\uC720\uB7C9 (ml)"
      }, /*#__PURE__*/React.createElement("input", {
        className: inputCls,
        type: "number",
        value: e.amount ?? "",
        onChange: set("amount")
      })), /*#__PURE__*/React.createElement(Field, {
        label: "\uC2DC\uAC04 (\uBD84)"
      }, /*#__PURE__*/React.createElement("input", {
        className: inputCls,
        type: "number",
        value: e.durationMin ?? "",
        onChange: set("durationMin")
      }))));
    case "diaper":
      return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(ChipGroup, {
        label: "\uC885\uB958",
        value: e.diaperType,
        onChange: v => upd({
          ...e,
          diaperType: v
        }),
        options: [{
          value: "pee",
          label: "💧 소변"
        }, {
          value: "poo",
          label: "💩 대변"
        }, {
          value: "both",
          label: "💧💩 둘 다"
        }]
      }), /*#__PURE__*/React.createElement(Field, {
        label: "\uC0C9\uC0C1 \uBA54\uBAA8"
      }, /*#__PURE__*/React.createElement("input", {
        className: inputCls,
        value: e.color ?? "",
        onChange: set("color")
      })));
    case "growth":
      return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
        className: "grid grid-cols-3 gap-2"
      }, /*#__PURE__*/React.createElement(Field, {
        label: "\uD0A4 (cm)"
      }, /*#__PURE__*/React.createElement("input", {
        className: inputCls,
        type: "number",
        value: e.height ?? "",
        onChange: set("height")
      })), /*#__PURE__*/React.createElement(Field, {
        label: "\uBAB8\uBB34\uAC8C (kg)"
      }, /*#__PURE__*/React.createElement("input", {
        className: inputCls,
        type: "number",
        value: e.weight ?? "",
        onChange: set("weight")
      })), /*#__PURE__*/React.createElement(Field, {
        label: "\uBA38\uB9AC\uB458\uB808"
      }, /*#__PURE__*/React.createElement("input", {
        className: inputCls,
        type: "number",
        value: e.head ?? "",
        onChange: set("head")
      }))), /*#__PURE__*/React.createElement(PhotoLinkField, {
        value: e.mediaIds || [],
        onChange: v => upd({
          ...e,
          mediaIds: v
        })
      }));
    case "health":
      return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Field, {
        label: "\uCCB4\uC628 (\u2103)"
      }, /*#__PURE__*/React.createElement("input", {
        className: inputCls,
        type: "number",
        step: "0.1",
        value: e.temp ?? "",
        onChange: set("temp")
      })), /*#__PURE__*/React.createElement(Field, {
        label: "\uC99D\uC0C1 \uBA54\uBAA8"
      }, /*#__PURE__*/React.createElement("input", {
        className: inputCls,
        value: e.symptom ?? "",
        onChange: set("symptom")
      })), /*#__PURE__*/React.createElement(Field, {
        label: "\uBCD1\uC6D0 \uBC29\uBB38"
      }, /*#__PURE__*/React.createElement("input", {
        className: inputCls,
        value: e.hospital ?? "",
        onChange: set("hospital")
      })));
    case "sleep":
      return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(ChipGroup, {
        label: "\uAD6C\uBD84",
        value: e.naptype || "nap",
        onChange: v => upd({
          ...e,
          naptype: v
        }),
        options: [{
          value: "nap",
          label: "🌤️ 낮잠"
        }, {
          value: "night",
          label: "🌙 밤잠"
        }]
      }), /*#__PURE__*/React.createElement(DateTimeField, {
        value: e.start || "",
        onChange: v => upd({
          ...e,
          start: v
        }),
        label: "\uC7A0\uB4E0 \uC2DC\uAC04"
      }), e.end !== undefined && /*#__PURE__*/React.createElement(DateTimeField, {
        value: e.end || "",
        onChange: v => upd({
          ...e,
          end: v
        }),
        label: "\uC77C\uC5B4\uB09C \uC2DC\uAC04"
      }));
    default:
      return null;
  }
};
const buildEditUpdate = e => {
  const at = fromLocalInput(e.at);
  switch (e.type) {
    case "feeding":
      return {
        at,
        kind: e.kind,
        side: e.kind === "breast" ? e.side || "left" : null,
        amount: numOrNull(e.amount),
        durationMin: numOrNull(e.durationMin)
      };
    case "diaper":
      return {
        at,
        diaperType: e.diaperType,
        color: e.color || null
      };
    case "growth":
      return {
        at,
        height: numOrNull(e.height),
        weight: numOrNull(e.weight),
        head: numOrNull(e.head),
        mediaIds: AL.cleanMediaIds(e.mediaIds)
      };
    case "health":
      return {
        at,
        temp: numOrNull(e.temp),
        symptom: e.symptom || null,
        hospital: e.hospital || null
      };
    case "sleep":
      {
        const s = e.start ? fromLocalInput(e.start) : at;
        const en = e.end ? fromLocalInput(e.end) : null;
        const durationMin = en ? Math.max(1, Math.round((en - s) / 60000)) : null;
        return {
          at: s,
          start: s,
          end: en,
          durationMin,
          naptype: e.naptype || "nap"
        };
      }
    default:
      return {
        at
      };
  }
};
const RecordList = ({
  items,
  render,
  extra
}) => {
  const {
    user,
    isAdmin
  } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(null); // 수정 중인 기록(복사본)
  if (!items) return /*#__PURE__*/React.createElement(Spinner, null);
  const rows = items.all || items; // .all = 지운 기록 포함(useRecords 가 달아 줌)
  if (rows.length === 0) return /*#__PURE__*/React.createElement(Card, {
    className: "p-6 text-center text-sm text-slate-400"
  }, "\uC544\uC9C1 \uAE30\uB85D\uC774 \uC5C6\uC5B4\uC694.");
  const restore = async id => {
    try {
      await COL.records().doc(id).update({
        deleted_at: null
      });
      toast("기록을 되살렸어요.", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    }
  };
  const saveEdit = async () => {
    try {
      await COL.records().doc(editing.id).update(buildEditUpdate(editing));
      toast("기록을 수정했어요.", "success");
      setEditing(null);
    } catch (e) {
      toast(errMsg(e), "error");
    }
  };
  return /*#__PURE__*/React.createElement(Card, {
    className: "p-2"
  }, /*#__PURE__*/React.createElement("ul", {
    className: "divide-y divide-slate-100 dark:divide-slate-700"
  }, rows.slice(0, 50).map(r => {
    const mine = isAdmin || r.createdBy === user.uid;
    if (r.deleted_at) return /*#__PURE__*/React.createElement("li", {
      key: r.id,
      className: "flex items-center gap-2 px-2 py-3",
      style: {
        opacity: 0.6
      },
      "data-deleted": "1"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex-1 min-w-0"
    }, /*#__PURE__*/React.createElement("p", {
      className: "text-sm text-slate-500 dark:text-slate-400 truncate line-through"
    }, render(r)), /*#__PURE__*/React.createElement("p", {
      className: "text-[12px] text-slate-400"
    }, /*#__PURE__*/React.createElement("span", {
      className: "inline-block rounded-full bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-300 px-2 py-0.5 mr-1"
    }, "\uC0AD\uC81C\uB428"), fmtDateTime(r.at), " \xB7 ", r.creatorName)), mine && /*#__PURE__*/React.createElement("button", {
      onClick: () => restore(r.id),
      "aria-label": "\uAE30\uB85D \uBCF5\uAD6C",
      className: "min-h-[44px] text-sm text-teal-600 dark:text-teal-300 px-3 rounded-lg border border-teal-200 dark:border-teal-800"
    }, "\u21A9 \uBCF5\uAD6C"));
    return /*#__PURE__*/React.createElement("li", {
      key: r.id,
      className: "flex items-center gap-2 px-2 py-3"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex-1 min-w-0"
    }, /*#__PURE__*/React.createElement("p", {
      className: "text-sm text-slate-700 dark:text-slate-200 truncate"
    }, render(r)), /*#__PURE__*/React.createElement("p", {
      className: "text-[12px] text-slate-400"
    }, fmtDateTime(r.at), " \xB7 ", r.creatorName), extra && extra(r)), mine && /*#__PURE__*/React.createElement("button", {
      onClick: () => setEditing({
        ...r,
        at: toLocalInput(r.at),
        ...(r.start != null ? {
          start: toLocalInput(r.start)
        } : {}),
        ...(r.end != null ? {
          end: toLocalInput(r.end)
        } : {
          end: r.type === "sleep" ? "" : undefined
        })
      }),
      "aria-label": "\uAE30\uB85D \uC218\uC815",
      className: "text-slate-300 hover:text-teal-500 text-base px-1"
    }, "\u270F\uFE0F"), mine && /*#__PURE__*/React.createElement("button", {
      onClick: async () => {
        if (await confirm("삭제할까요?")) deleteRecord(r.id);
      },
      "aria-label": "\uAE30\uB85D \uC0AD\uC81C",
      className: "text-slate-300 hover:text-rose-500 text-base px-1"
    }, "\uD83D\uDDD1\uFE0F"));
  })), /*#__PURE__*/React.createElement(Modal, {
    open: !!editing,
    onClose: () => setEditing(null),
    title: "\uAE30\uB85D \uC218\uC815"
  }, editing && /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, renderEditFields(editing, setEditing), editing.type !== "sleep" && /*#__PURE__*/React.createElement(DateTimeField, {
    value: editing.at,
    onChange: v => setEditing({
      ...editing,
      at: v
    })
  }), /*#__PURE__*/React.createElement(Btn, {
    onClick: saveEdit,
    className: "w-full"
  }, "\uC800\uC7A5"))));
};

/* ========================================================================
   16. 육아 기록 탭 (서브탭 라우팅)
   ======================================================================== */
/* 기록 종류는 11개나 된다. 전부 한 줄에 펼치면 세 줄로 접히고,
   지금 시기에 쓸 일 없는 것까지 섞여 무엇을 눌러야 할지 알기 어려웠다.
   그래서 시기에 맞는 3~4개만 앞에 두고, 나머지는 '＋ 다른 기록' 안에 넣었다.
   — 기능은 하나도 없애지 않았다. 주소(#/records/pump)도 그대로 동작한다. */
const REC_ALL = [{
  id: "feeding",
  label: "🍼 수유"
}, {
  id: "sleep",
  label: "😴 수면"
}, {
  id: "diaper",
  label: "👶 기저귀"
}, {
  id: "pump",
  label: "🤱 유축"
}, {
  id: "solid",
  label: "🥣 이유식"
}, {
  id: "med",
  label: "💊 투약"
}, {
  id: "growth",
  label: "📏 성장"
}, {
  id: "health",
  label: "🩺 건강"
}, {
  id: "milestone",
  label: "📖 다이어리"
}, {
  id: "prenatal",
  label: "🔬 임신"
}, {
  id: "activity",
  label: "📜 활동로그",
  adminOnly: true
}];
const REC_PRIMARY_BORN = ["feeding", "sleep", "diaper"];
const REC_PRIMARY_PREGNANT = ["prenatal", "health", "milestone"];
const RT = window.TotoCore.RecordTabs;
const Records = ({
  sub,
  setSub,
  openUpload
}) => {
  const {
    isAdmin
  } = useAuth();
  const baby = useBaby();
  const born = !!(baby && baby.birthDate);
  const [moreOpen, setMoreOpen] = useState(false);
  const all = REC_ALL.filter(t => !t.adminOnly || isAdmin);
  const allIds = all.map(t => t.id);
  const defaults = born ? REC_PRIMARY_BORN : REC_PRIMARY_PREGNANT;
  /* 탭으로 꺼내 둘 기록 — 여러 개를 고를 수 있고 이 기기에 기억한다 (출산 전/후 따로) */
  const key = RT.REC_TABS_KEY(born);
  const [pinnedRaw, setPinnedRaw] = useState(() => {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  });
  useEffect(() => {
    try {
      setPinnedRaw(localStorage.getItem(key));
    } catch (e) {
      setPinnedRaw(null);
    }
  }, [key]);
  const pinned = RT.readPinned(pinnedRaw, defaults, allIds);
  const togglePin = id => {
    const next = RT.togglePinned(pinned, id, allIds);
    const raw = JSON.stringify(next);
    try {
      localStorage.setItem(key, raw);
    } catch (e) {/* 저장 못 해도 지금 화면엔 반영 */}
    setPinnedRaw(raw);
  };

  // 관리자만 보던 활동로그를 비관리자가 주소로 열지 못하게 보정
  const cur = !sub || sub === "activity" && !isAdmin ? pinned[0] : sub;
  // 고르지 않은 걸 주소로 열었으면 잠깐 끝에 붙여 보여준다
  const tabs = RT.tabsToShow(pinned, cur).map(id => all.find(t => t.id === id)).filter(Boolean);
  const tabRow = useRef(null);
  return /*#__PURE__*/React.createElement("div", {
    className: "p-4 space-y-4 pb-safe"
  }, /*#__PURE__*/React.createElement("h1", {
    className: "sr-only"
  }, "\uAE30\uB85D"), /*#__PURE__*/React.createElement("div", {
    ref: tabRow,
    className: "rec-tabs flex flex-wrap gap-1.5",
    role: "tablist",
    "aria-label": "\uC721\uC544 \uAE30\uB85D \uC885\uB958"
  }, tabs.map(t => /*#__PURE__*/React.createElement("button", {
    key: t.id,
    role: "tab",
    "aria-selected": cur === t.id,
    onClick: () => setSub(t.id),
    className: `shrink-0 whitespace-nowrap px-3.5 min-h-[44px] rounded-full text-sm font-medium transition ${cur === t.id ? "bg-teal-500 text-white" : "bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-300 border border-slate-200 dark:border-slate-700"}`
  }, t.label)), /*#__PURE__*/React.createElement("button", {
    onClick: () => setMoreOpen(true),
    "aria-haspopup": "dialog",
    "aria-label": "\uB2E4\uB978 \uAE30\uB85D \xB7 \uD0ED \uACE0\uB974\uAE30",
    className: "shrink-0 whitespace-nowrap px-3.5 min-h-[44px] rounded-full text-sm font-medium bg-white dark:bg-slate-800 text-teal-600 dark:text-teal-400 border border-dashed border-teal-300 dark:border-teal-600"
  }, "\uFF0B \uB2E4\uB978 \uAE30\uB85D")), /*#__PURE__*/React.createElement(Modal, {
    open: moreOpen,
    onClose: () => setMoreOpen(false),
    title: "\uB2E4\uB978 \uAE30\uB85D"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-500 dark:text-slate-300 mb-3"
  }, "\uCCB4\uD06C\uD55C \uAE30\uB85D\uC774 \uC704\uC5D0 ", /*#__PURE__*/React.createElement("b", null, "\uD0ED"), "\uC73C\uB85C \uB098\uC640\uC694. \uC5EC\uB7EC \uAC1C \uACE8\uB77C \uB450\uACE0 \uD0ED\uC73C\uB85C \uBC14\uAFD4 \uAC00\uBA70 \uC4F0\uC138\uC694. (\uC774 \uAE30\uAE30\uC5D0 \uAE30\uC5B5\uD574\uC694)"), /*#__PURE__*/React.createElement("ul", {
    className: "space-y-1.5"
  }, all.map(t => {
    const on = pinned.includes(t.id);
    const last = on && pinned.length <= 1;
    return /*#__PURE__*/React.createElement("li", {
      key: t.id,
      className: "flex items-center gap-1.5"
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => togglePin(t.id),
      disabled: last,
      "aria-pressed": on,
      "aria-label": `${t.label} 탭에 ${on ? "보이는 중" : "안 보임"}`,
      className: `rec-pin flex-1 flex items-center gap-2 px-3 min-h-[48px] rounded-2xl text-base font-medium text-left ${on ? "bg-teal-50 dark:bg-teal-900/40 text-teal-800 dark:text-teal-200 border border-teal-300 dark:border-teal-700" : "bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-200 border border-transparent"} ${last ? "opacity-70" : ""}`
    }, /*#__PURE__*/React.createElement("span", {
      "aria-hidden": "true",
      className: `w-6 h-6 rounded-md flex items-center justify-center text-sm ${on ? "bg-teal-500 text-white" : "bg-white dark:bg-slate-600 border border-slate-300 dark:border-slate-500"}`
    }, on ? "✓" : ""), t.label), /*#__PURE__*/React.createElement("button", {
      onClick: () => {
        setSub(t.id);
        setMoreOpen(false);
      },
      "aria-label": `${t.label} 바로 열기`,
      className: "shrink-0 px-3 min-h-[48px] min-w-[44px] rounded-2xl text-sm text-slate-500 dark:text-slate-300 bg-slate-50 dark:bg-slate-700"
    }, "\uC5F4\uAE30 \u203A"));
  })), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 mt-3"
  }, born ? "처음엔 태어난 뒤 자주 쓰는 수유·수면·기저귀가 골라져 있어요." : "처음엔 출산 전에 자주 쓰는 임신·건강·다이어리가 골라져 있어요."), /*#__PURE__*/React.createElement("button", {
    onClick: () => setMoreOpen(false),
    className: "mt-3 w-full min-h-[48px] rounded-2xl bg-teal-500 text-white font-medium"
  }, "\uC644\uB8CC")), cur === "feeding" && /*#__PURE__*/React.createElement(FeedingTracker, null), cur === "sleep" && /*#__PURE__*/React.createElement(SleepTracker, null), cur === "diaper" && /*#__PURE__*/React.createElement(DiaperTracker, null), cur === "pump" && /*#__PURE__*/React.createElement(PumpTracker, null), cur === "solid" && /*#__PURE__*/React.createElement(SolidTracker, null), cur === "med" && /*#__PURE__*/React.createElement(MedTracker, null), cur === "growth" && /*#__PURE__*/React.createElement(GrowthTracker, null), cur === "health" && /*#__PURE__*/React.createElement(HealthLog, null), cur === "milestone" && /*#__PURE__*/React.createElement(DiaryTracker, null), cur === "prenatal" && /*#__PURE__*/React.createElement(PrenatalTracker, {
    openUpload: openUpload
  }), cur === "activity" && isAdmin && /*#__PURE__*/React.createElement(ActivityLog, null));
};

/* ========================================================================
   17. 이미지 압축 → base64 데이터URL (Firestore 무료 저장용) — 시니어 검토 #5
      Firestore 문서 1MB 한도 안에 들어가도록 화질/크기를 점진 축소
   ======================================================================== */
// 한 번에 고를 수 있는 사진·영상 수 (예전 5장·10개 → 50 → 일괄 등록용으로 200)
const MAX_ALBUM_FILES = 200;
/* 여러 개를 limit 개씩 동시에 처리한다 (한 장씩 하면 회선이 놀아서 느리다) */
const runPool = async (list, limit, fn) => {
  let next = 0;
  await Promise.all(Array.from({
    length: Math.min(limit, list.length)
  }, async () => {
    while (next < list.length) await fn(list[next++]);
  }));
};
const MAX_PHOTO_BYTES = 900 * 1024; // base64 길이 상한 (1MB 한도 대비 여유)
const compressToDataURL = file => new Promise((resolve, reject) => {
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    URL.revokeObjectURL(url);
    const render = (maxDim, q) => {
      let {
        width,
        height
      } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round(height * maxDim / width);
          width = maxDim;
        } else {
          width = Math.round(width * maxDim / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, width, height); // 투명 PNG 대비 흰 배경
      ctx.drawImage(img, 0, 0, width, height);
      return canvas.toDataURL("image/jpeg", q);
    };
    let maxDim = 1000,
      quality = 0.72;
    let dataUrl = render(maxDim, quality);
    // 1MB 안에 들어갈 때까지 점진적으로 줄이기
    let guard = 0;
    while (dataUrl.length > MAX_PHOTO_BYTES && guard < 10) {
      guard++;
      if (quality > 0.4) quality -= 0.1;else {
        maxDim = Math.round(maxDim * 0.85);
        quality = 0.6;
      }
      dataUrl = render(maxDim, quality);
    }
    if (dataUrl.length > MAX_PHOTO_BYTES) {
      reject(new Error("사진 용량이 너무 커요. 더 작은 사진을 사용해주세요."));
      return;
    }
    resolve(dataUrl);
  };
  // HEIC 등 브라우저가 못 읽는 형식
  img.onerror = () => {
    URL.revokeObjectURL(url);
    reject(new Error("이 사진 형식을 읽을 수 없어요. (HEIC라면 설정에서 '호환성 우선'으로 촬영하거나 JPG로 변환해주세요)"));
  };
  img.src = url;
});

/* ── 사진을 Storage 에 올리기 (원본 무손실 + 감상용 + 썸네일) ──────────
   원본은 재인코딩하지 않고 그대로 올립니다. 리사이즈본 생성이 실패해도
   (HEIC 등 브라우저가 못 여는 형식) 원본은 이미 안전하게 저장됩니다. */
const makeVariant = (file, maxSide, quality) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    const w = img.naturalWidth,
      h = img.naturalHeight;
    const scale = Math.min(1, maxSide / Math.max(w, h));
    const cw = Math.max(1, Math.round(w * scale)),
      ch = Math.max(1, Math.round(h * scale));
    const c = document.createElement("canvas");
    c.width = cw;
    c.height = ch;
    c.getContext("2d").drawImage(img, 0, 0, cw, ch);
    c.toBlob(b => b ? resolve({
      blob: b,
      width: w,
      height: h
    }) : reject(new Error("변환 실패")), "image/jpeg", quality);
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    reject(new Error("이미지를 읽을 수 없어요"));
  };
  img.src = url;
});

/* desk: 데스크탑 저장소 (useDesk 결과). enabled 면 원본은 데스크탑으로,
   미리보기·썸네일은 늘 Supabase 로. 데스크탑이 꺼져 있거나 실패하면 예전처럼
   Supabase 에 원본을 올리고 fellBack 에 이유를 적어 돌려준다. */
/* 화면용 미리보기 긴 변 — 폰 화면(아이폰 1179px)에 맞췄다. 원본은 데스크탑(또는 Storage)에 그대로 */
const PREVIEW_PX = 1280;
const uploadPhotoFile = async (file, onStep, desk = null) => {
  const now = new Date();
  // Storage 정책상 경로 첫 칸이 가족 id 여야 한다 (<familyId>/YYYY/MM/xxx)
  if (!store.familyId()) await loadFamily();
  const familyId = store.familyId();
  if (!familyId) throw new Error("가족 정보를 찾을 수 없어요. 다시 로그인해주세요.");
  const base = `${familyId}/${now.getFullYear()}/${pad2(now.getMonth() + 1)}/${(crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now()).replace(/-/g, "").slice(0, 16)}`;
  const ext = (((file.name || "").split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg").slice(0, 5);
  const key = `${base}_o.${ext}`;
  let storagePath = key,
    onDesk = false,
    fellBack = null;
  if (onStep) onStep(25);
  if (desk && desk.enabled && desk.client) {
    const h = await desk.client.health();
    if (!h.ok) fellBack = h.error || "데스크탑이 꺼져 있어요";else {
      try {
        await desk.client.put(key, file, file.type || "image/jpeg");
        onDesk = true;
        storagePath = DESK_PREFIX + key;
      } catch (e) {
        fellBack = e && e.message || "데스크탑 저장 실패";
      }
    }
  }
  if (!onDesk) {
    const up = await sb.storage.from(BUCKET).upload(key, file, {
      contentType: file.type || "image/jpeg"
    });
    if (up.error) throw up.error;
  }
  let previewPath = null,
    thumbPath = null,
    width = null,
    height = null;
  try {
    if (onStep) onStep(55);
    const pv = await makeVariant(file, PREVIEW_PX, 0.85); // 폰 화면 해상도 — 빨리 뜨고 Supabase 용량도 덜 쓴다
    width = pv.width;
    height = pv.height;
    const p = `${base}_p.jpg`;
    if (!(await sb.storage.from(BUCKET).upload(p, pv.blob, {
      contentType: "image/jpeg"
    })).error) previewPath = p;
    if (onStep) onStep(80);
    const th = await makeVariant(file, 400, 0.8);
    const t = `${base}_t.jpg`;
    if (!(await sb.storage.from(BUCKET).upload(t, th.blob, {
      contentType: "image/jpeg"
    })).error) thumbPath = t;
  } catch (e) {/* 원본은 이미 저장됨 — 리사이즈본만 생략 */}

  /* 원본이 데스크탑에만 있고 미리보기도 못 만들었으면(HEIC 등) 화면에 보일 게
     없다 → Supabase 에도 원본을 올려 예전 방식으로 돌아간다. */
  if (onDesk && !previewPath) {
    const up = await sb.storage.from(BUCKET).upload(key, file, {
      contentType: file.type || "image/jpeg"
    });
    if (!up.error) {
      storagePath = key;
      onDesk = false;
      fellBack = "미리보기를 만들 수 없는 형식";
      desk.client.del(key).catch(() => {});
    }
  }
  return {
    storagePath,
    previewPath,
    thumbPath,
    width,
    height,
    bytes: file.size,
    mime: file.type,
    __onDesk: onDesk,
    __fellBack: fellBack
  };
};

/* 원본 받기 — 데스크탑에 있으면 거기서, 꺼져 있으면 미리보기로 대신.
   original=false 면 미리보기(PREVIEW_PX)를 준 것이니 호출한 쪽이 알려준다. */
const fetchOriginalBlob = async (p, desk) => {
  if (isDeskPath(p.storagePath)) {
    const client = desk && desk.client || null;
    let why = "";
    if (client) {
      try {
        // 데스크탑이 느리거나 꺼져 있으면 20초 기다리고 미리보기로
        const res = await Promise.race([client.get(deskKey(p.storagePath)), new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 20000))]);
        return {
          blob: await res.blob(),
          original: true
        };
      } catch (e) {
        why = e && e.message === "timeout" ? "응답 없음" : String(e && e.message || "오류").slice(0, 60);
      }
    } else why = "이 기기에서 데스크탑 연결 전";
    if (!p.url) throw new Error("데스크탑이 꺼져 있어 원본을 받을 수 없어요.");
    const r = await fetch(p.url);
    if (!r.ok) throw new Error("사진을 불러오지 못했어요.");
    return {
      blob: await r.blob(),
      original: false,
      why
    };
  }
  if (p.storagePath) {
    const res = await fetchSigned(p.storagePath);
    return {
      blob: await res.blob(),
      original: true
    };
  }
  if (!p.url) throw new Error("원본을 찾을 수 없어요.");
  const r = await fetch(p.url);
  if (!r.ok) throw new Error("사진을 불러오지 못했어요.");
  return {
    blob: await r.blob(),
    original: false
  };
};

/* 💾 사진 저장 (v9.1) — 아이폰·안드로이드는 공유 창의 '이미지 저장' 으로 사진첩에,
   컴퓨터는 파일로. 아이폰은 사진을 받는 동안 '누른 직후' 가 지나 공유 창을 막으므로,
   받은 뒤 "저장하기" 버튼을 한 번 더 누르게 한다 (SaveSheet). 주소는 바로 지우지 않는다
   — 사파리는 클릭 직후 지우면 아무 일도 안 일어난다. */
const saveSheet = {
  file: null,
  subs: new Set(),
  set(f) {
    this.file = f;
    this.subs.forEach(x => x());
  }
};
const isTouchPhone = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || "") || navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
const canShareFile = file => {
  try {
    return !!(navigator.share && navigator.canShare && navigator.canShare({
      files: [file]
    }));
  } catch (e) {
    return false;
  }
};
const saveAsFile = (blob, name) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};
const saveBlob = (blob, name) => {
  const file = new File([blob], name, {
    type: blob.type || "image/jpeg"
  });
  if (isTouchPhone() && canShareFile(file)) {
    saveSheet.set(file);
    return "sheet";
  }
  saveAsFile(file, name);
  return "file";
};
const SaveSheet = () => {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump(n => n + 1);
    saveSheet.subs.add(f);
    return () => {
      saveSheet.subs.delete(f);
    };
  }, []);
  const file = saveSheet.file;
  const close = () => saveSheet.set(null);
  const share = async () => {
    try {
      await navigator.share({
        files: [file]
      });
      close();
    } catch (e) {
      if (e && e.name === "AbortError") return;
      saveAsFile(file, file.name);
      close();
    }
  };
  return /*#__PURE__*/React.createElement(Modal, {
    open: !!file,
    onClose: close,
    title: "\uD83D\uDCF2 \uC0AC\uC9C4 \uC800\uC7A5"
  }, /*#__PURE__*/React.createElement("div", {
    className: "save-sheet space-y-3"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-600 dark:text-slate-300"
  }, "\uC0AC\uC9C4\uC744 \uBC1B\uC558\uC5B4\uC694. \uC544\uB798 \uBC84\uD2BC\uC744 \uB204\uB974\uACE0 ", /*#__PURE__*/React.createElement("b", null, "'\uC774\uBBF8\uC9C0 \uC800\uC7A5'"), "\uC744 \uACE0\uB974\uBA74 \uC0AC\uC9C4\uCCA9\uC5D0 \uB4E4\uC5B4\uAC00\uC694."), /*#__PURE__*/React.createElement(Btn, {
    className: "w-full",
    onClick: share
  }, "\uD83D\uDCF2 \uC800\uC7A5\uD558\uAE30"), /*#__PURE__*/React.createElement("button", {
    className: "w-full min-h-[44px] text-sm text-slate-500 underline",
    onClick: () => {
      saveAsFile(file, file.name);
      close();
    }
  }, "\uD30C\uC77C\uB85C \uBC1B\uAE30")));
};

/* base64 dataURL → File (백업 가져오기에서 사용) */
const dataUrlToFile = (dataUrl, name) => {
  const [head, b64] = String(dataUrl).split(",");
  const mime = (head.match(/data:([^;]+)/) || [])[1] || "image/jpeg";
  const bin = atob(b64 || "");
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new File([arr], name || "photo.jpg", {
    type: mime
  });
};

/* ========================================================================
   17-b. 사진 EXIF에서 촬영일·GPS 추출 (없으면 null)
   ======================================================================== */
// exifr 지연 로드 (부팅 차단 방지). 실패하면 null 반환 → EXIF만 생략, 앱은 정상.
let _exifrPromise = null;
const loadExifr = () => {
  if (window.exifr) return Promise.resolve(window.exifr);
  if (_exifrPromise) return _exifrPromise;
  _exifrPromise = new Promise(resolve => {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/exifr@7.1.3/dist/full.umd.js";
    s.crossOrigin = "anonymous";
    s.onload = () => resolve(window.exifr || null);
    s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
  return _exifrPromise;
};
const readPhotoMeta = async file => {
  const meta = {
    takenAt: null,
    gps: null
  };
  try {
    const exifr = await loadExifr();
    if (exifr) {
      const tags = await exifr.parse(file, {
        pick: ["DateTimeOriginal", "CreateDate"]
      }).catch(() => null);
      if (tags) meta.takenAt = tags.DateTimeOriginal || tags.CreateDate || null;
      const g = await exifr.gps(file).catch(() => null);
      if (g && g.latitude != null && g.longitude != null) {
        meta.gps = {
          lat: +g.latitude.toFixed(6),
          lng: +g.longitude.toFixed(6)
        };
      }
    }
  } catch (e) {/* EXIF 없거나 읽기 실패 시 무시 */}
  return meta;
};

/* 같은 사진 두 번 올리기 막기 — 찍은 시각(촬영정보, 초 단위) + 사진 비율로 본다 (src/lib/dedupe.ts) */
const DD = window.TotoCore.Dedupe;
const imageSize = file => new Promise(resolve => {
  try {
    const u = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(u);
      resolve({
        width: img.naturalWidth || null,
        height: img.naturalHeight || null
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(u);
      resolve({
        width: null,
        height: null
      });
    };
    img.src = u;
  } catch (e) {
    resolve({
      width: null,
      height: null
    });
  }
});
/* 이미 올린 같은 사진의 id. 찍은 시각을 모르거나 조회가 실패하면 null (올리기를 막지 않는다) */
const findUploadedDup = async (takenAt, size) => {
  const r = DD.secondRange(takenAt);
  if (!r) return null;
  try {
    const {
      data,
      error
    } = await sb.from("media").select("id,captured_at,width,height").gte("captured_at", r.from).lt("captured_at", r.to).limit(10);
    if (error || !Array.isArray(data)) return null;
    return DD.findDup({
      takenAt,
      ...size
    }, data.map(x => ({
      id: x.id,
      takenAt: x.captured_at,
      width: x.width,
      height: x.height
    })));
  } catch (e) {
    return null;
  }
};
/* 사진 묶음을 살펴 [이미 올렸음 | 이번에 두 번 골랐음 | null] 을 돌려준다 */
const checkDups = async shots => {
  const out = new Array(shots.length).fill(null);
  // 조회를 한 장씩 기다리면 장수만큼 느려진다 → 8개씩
  await runPool(shots.map((_, i) => i), 8, async i => {
    const s = shots[i];
    if (!s || !s.takenAt) return;
    const twice = shots.slice(0, i).some(p => p && p.takenAt && DD.looksSame(s, p));
    out[i] = twice ? "batch" : (await findUploadedDup(s.takenAt, s)) ? "uploaded" : null;
  });
  return out;
};

/* ========================================================================
   18. 사진 업로드 모달
   ======================================================================== */
const ALL_CATS = [{
  value: "ultrasound",
  label: "초음파"
}, {
  value: "baby",
  label: "아기사진"
}, {
  value: "milestone",
  label: "성장기록"
}];
const LegacyUploadModal = ({
  open,
  onClose,
  captured = null,
  defaultCategory = "baby"
}) => {
  const [albumId, setAlbumId] = useState(null);
  const [previews, setPreviews] = useState([]); // 선택한 파일 미리보기 URL
  // 초음파 업로드는 임신 페이지에서만 → 갤러리 업로드는 아기사진/성장기록만
  const catOptions = defaultCategory === "ultrasound" ? ALL_CATS.filter(c => c.value === "ultrasound") : ALL_CATS.filter(c => c.value !== "ultrasound");
  const {
    user,
    profile
  } = useAuth();
  const baby = useBaby();
  const desk = useDesk();
  const toast = useToast();
  const [files, setFiles] = useState([]);
  const [category, setCategory] = useState(defaultCategory);
  const [caption, setCaption] = useState("");
  const [people, setPeople] = useState([]); // 함께한 사람 이름들
  const [personInput, setPersonInput] = useState("");
  const [place, setPlace] = useState(""); // 장소/지역 (검색용)
  const [takenAt, setTakenAt] = useState(""); // 촬영 시각 (EXIF 우선)
  const [found, setFound] = useState([]); // 사진마다 촬영정보에서 읽은 시각 (없으면 null) — 화면에 보여 준다
  const [dups, setDups] = useState([]); // 사진마다 "uploaded"(이미 올림) · "batch"(두 번 고름) · null
  const [force, setForce] = useState([]); // 중복이어도 '그래도 올리기' 를 고른 사진
  const [reading, setReading] = useState(false);
  const [shareOriginal, setShareOriginal] = useState(false);
  const [retry, setRetry] = useState(false);
  const locked = useRef(false);
  const selection = useRef(0);
  const [vis, setVis] = useState("public"); // public(전체공개) | private(나만보기)
  const [familyNames, setFamilyNames] = useState([]);
  const [progress, setProgress] = useState(null); // {done,total,pct}
  const inputRef = useRef();
  const camRef = useRef();
  useEffect(() => {
    if (!open) return;
    setFiles(captured ? [captured] : []);
    setShareOriginal(false);
    setRetry(false);
    setAlbumId(null);
    setCaption("");
    setCategory(defaultCategory);
    setProgress(null);
    setPeople([]);
    setPersonInput("");
    setPlace("");
    setTakenAt(toLocalInput(new Date()));
    setVis("public");
    const token = ++selection.current;
    if (captured) readPhotoMeta(captured).then(m => {
      if (selection.current === token && m.takenAt) setTakenAt(toLocalInput(m.takenAt));
    });
    // 가족 이름 후보 불러오기 (인물 태그용)
    COL.users().get().then(s => setFamilyNames(s.docs.map(d => d.data().name).filter(Boolean))).catch(() => setFamilyNames([]));
  }, [open]);

  // 미리보기 URL 은 파일이 바뀔 때만 만들고, 바뀌거나 닫힐 때 반드시 해제한다
  // (render 마다 만들면 URL 이 계속 쌓여 메모리를 잡아먹는다)
  useEffect(() => {
    const urls = files.map(f => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach(u => {
      try {
        URL.revokeObjectURL(u);
      } catch (e) {}
    });
  }, [files]);
  const pick = async e => {
    const all = Array.from(e.target.files || []);
    const list = all.slice(0, MAX_ALBUM_FILES); // 한 번에 MAX_ALBUM_FILES 장
    if (!list.length) return;
    if (all.length > list.length) toast(`한 번에 ${MAX_ALBUM_FILES}장까지예요. 앞의 ${MAX_ALBUM_FILES}장만 골랐어요.`, "info");
    const token = ++selection.current;
    setFiles(list);
    setRetry(false);
    setTakenAt(toLocalInput(new Date()));
    setFound([]);
    setDups([]);
    setForce([]);
    // 사진마다 촬영정보(EXIF)에서 찍은 시각을 읽는다. 첫 사진 시각은 위 칸에 채운다.
    setReading(true);
    const out = [],
      shots = [];
    for (const f of list) {
      const m = await readPhotoMeta(f);
      const at = m.takenAt ? new Date(m.takenAt) : null;
      out.push(at);
      shots.push(at ? {
        takenAt: at,
        ...(await imageSize(f))
      } : null);
    }
    const d = await checkDups(shots);
    if (selection.current !== token) return;
    setFound(out);
    setDups(d);
    setReading(false);
    const first = out.find(Boolean);
    if (first) setTakenAt(toLocalInput(first));
  };
  const togglePerson = name => setPeople(p => p.includes(name) ? p.filter(x => x !== name) : [...p, name]);
  const addPerson = () => {
    const n = personInput.trim();
    if (n && !people.includes(n)) setPeople(p => [...p, n]);
    setPersonInput("");
  };
  const upload = async () => {
    if (files.length === 0) {
      toast("사진을 선택하세요.", "error");
      return;
    }
    if (locked.current) return;
    locked.current = true;
    let completed = 0,
      saved = 0,
      skipped = 0,
      fellBack = null;
    setProgress({
      done: 0,
      total: files.length,
      pct: 0
    });
    const takenDate = fromLocalInput(takenAt);
    try {
      for (let i = 0; i < files.length; i++) {
        // 이미 올린(또는 이번에 두 번 고른) 사진은 건너뛴다 — '그래도 올리기' 를 고르면 올린다
        if (dups[i] && !force[i]) {
          completed++;
          skipped++;
          continue;
        }
        // 원본은 Storage 에 그대로, 화면용 축소본은 따로 생성
        const file = files[i];
        const meta = await readPhotoMeta(file);
        let payload = file;
        if (!shareOriginal) {
          const clean = await makeVariant(file, 4096, 0.94);
          payload = new File([clean.blob], "family-photo.jpg", {
            type: "image/jpeg"
          });
        }
        const {
          __onDesk,
          __fellBack,
          ...up
        } = await uploadPhotoFile(payload, pct => setProgress({
          done: i,
          total: files.length,
          pct
        }), desk);
        if (__fellBack) fellBack = __fellBack;
        await COL.photos().add({
          uploadedBy: user.uid,
          uploaderName: profile && profile.name || (user.email || "").split("@")[0],
          caption: caption || "",
          category,
          albumId,
          people,
          place: place || "",
          gps: shareOriginal ? meta.gps || null : null,
          // 한 장이면 위 칸(직접 고친 값 포함). 여러 장이면 사진마다 촬영정보, 없으면 위 칸 시각
          // (예전엔 파일 수정 시각을 썼는데, 아이폰에선 그게 '지금' 이라 올린 날로 들어갔다)
          takenAt: files.length === 1 && !retry ? takenDate : meta.takenAt || takenDate,
          vis,
          createdAt: TS(),
          ...up
        });
        completed++;
        saved++;
        setProgress({
          done: i,
          total: files.length,
          pct: 100
        });
      }
      if (saved) toast(`${saved}장 업로드 완료!` + (skipped ? ` (같은 사진 ${skipped}장은 건너뜀)` : ""), "success");else toast(`이미 올린 사진이라 ${skipped}장 모두 건너뛰었어요.`, "info");
      if (fellBack) toast(`데스크탑에 못 올려 Supabase 에 원본을 저장했어요 (${fellBack})`, "error");
      onClose();
    } catch (e) {
      setFiles(files.slice(completed));
      setFound(found.slice(completed));
      setDups(dups.slice(completed));
      setForce(force.slice(completed));
      setRetry(true);
      toast(completed + "장 저장됨 · " + errMsg(e), "error");
    } finally {
      locked.current = false;
      setProgress(null);
    }
  };
  return /*#__PURE__*/React.createElement(Modal, {
    open: open,
    onClose: () => {
      if (!locked.current) onClose();
    },
    title: "\uD83D\uDCF7 \uC0AC\uC9C4 \uC5C5\uB85C\uB4DC"
  }, /*#__PURE__*/React.createElement("fieldset", {
    disabled: !!progress,
    className: "photo-upload-fields space-y-4"
  }, /*#__PURE__*/React.createElement("input", {
    ref: inputRef,
    type: "file",
    accept: "image/*",
    multiple: true,
    onChange: pick,
    className: "hidden"
  }), /*#__PURE__*/React.createElement("input", {
    ref: camRef,
    type: "file",
    accept: "image/*",
    capture: "environment",
    onChange: pick,
    className: "hidden"
  }), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-3"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => inputRef.current.click(),
    className: "border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-2xl py-6 text-center text-slate-400 hover:border-teal-400 hover:text-teal-500 transition"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-3xl mb-1",
    "aria-hidden": "true"
  }, "\uD83D\uDDBC\uFE0F"), /*#__PURE__*/React.createElement("p", {
    className: "text-sm"
  }, "\uC568\uBC94\uC5D0\uC11C \uC120\uD0DD")), /*#__PURE__*/React.createElement("button", {
    onClick: () => camRef.current.click(),
    className: "border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-2xl py-6 text-center text-slate-400 hover:border-teal-400 hover:text-teal-500 transition"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-3xl mb-1",
    "aria-hidden": "true"
  }, "\uD83D\uDCF7"), /*#__PURE__*/React.createElement("p", {
    className: "text-sm"
  }, "\uC0AC\uC9C4 \uCD2C\uC601"))), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 text-center"
  }, "\uD55C \uBC88\uC5D0 ", MAX_ALBUM_FILES, "\uC7A5\uAE4C\uC9C0 \uC62C\uB9B4 \uC218 \uC788\uC5B4\uC694"), previews.length > 0 && /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-3 gap-2"
  }, previews.map((src, i) => /*#__PURE__*/React.createElement("img", {
    key: src,
    src: src,
    alt: `선택한 사진 ${i + 1}`,
    className: "w-full aspect-square object-cover rounded-lg"
  }))), catOptions.length > 1 ? /*#__PURE__*/React.createElement(ChipGroup, {
    label: "\uCE74\uD14C\uACE0\uB9AC",
    value: category,
    onChange: setCategory,
    options: catOptions
  }) : /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-500 dark:text-slate-400"
  }, "\uD83D\uDCC1 \uCE74\uD14C\uACE0\uB9AC: ", /*#__PURE__*/React.createElement("b", null, "\uCD08\uC74C\uD30C"), " (\uC784\uC2E0 \uAE30\uB85D \uC804\uC6A9)"), /*#__PURE__*/React.createElement(Field, {
    label: "\uCEA1\uC158"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: caption,
    onChange: e => setCaption(e.target.value),
    placeholder: "\uC0AC\uC9C4 \uC124\uBA85"
  })), /*#__PURE__*/React.createElement(ChipGroup, {
    label: "\uACF5\uAC1C \uBC94\uC704",
    value: vis,
    onChange: setVis,
    options: [{
      value: "public",
      label: "🌐 전체공개"
    }, {
      value: "private",
      label: "🔒 나만보기"
    }]
  }), /*#__PURE__*/React.createElement(AlbumPicker, {
    value: albumId,
    onChange: setAlbumId
  }), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 -mt-1"
  }, "\uB098\uB9CC\uBCF4\uAE30\uB294 \uBCF8\uC778\uACFC \uAD00\uB9AC\uC790(\uC5C4\uB9C8\xB7\uC544\uBE60)\uB9CC \uBCFC \uC218 \uC788\uC5B4\uC694."), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
    className: "block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1.5"
  }, "\uD568\uAED8\uD55C \uC0AC\uB78C"), /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap gap-2 mb-2"
  }, familyNames.map(n => /*#__PURE__*/React.createElement("button", {
    key: n,
    type: "button",
    onClick: () => togglePerson(n),
    className: `px-3 min-h-[44px] rounded-full text-sm border ${people.includes(n) ? "bg-violet-400 border-violet-400 text-white" : "bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300"}`
  }, people.includes(n) ? "✓ " : "", n))), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: personInput,
    onChange: e => setPersonInput(e.target.value),
    onKeyDown: e => e.key === "Enter" && (e.preventDefault(), addPerson()),
    placeholder: "\uC9C1\uC811 \uCD94\uAC00 (\uC608: \uC774\uBAA8, \uC0BC\uCD0C)",
    "aria-label": "\uC0AC\uB78C \uC9C1\uC811 \uCD94\uAC00"
  }), /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: addPerson,
    className: "whitespace-nowrap px-3 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-sm"
  }, "\uCD94\uAC00")), people.filter(n => !familyNames.includes(n)).length > 0 && /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap gap-2 mt-2"
  }, people.filter(n => !familyNames.includes(n)).map(n => /*#__PURE__*/React.createElement("span", {
    key: n,
    className: "px-3 min-h-[44px] rounded-full text-sm bg-violet-400 text-white inline-flex items-center gap-1"
  }, n, /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => togglePerson(n),
    "aria-label": `${n} 제거`,
    className: "w-11 h-11 -mr-3 flex items-center justify-center text-base"
  }, "\xD7"))))), /*#__PURE__*/React.createElement(Field, {
    label: "\uC7A5\uC18C / \uC9C0\uC5ED"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: place,
    onChange: e => setPlace(e.target.value),
    placeholder: "\uC608: \uC11C\uC6B8 \uD560\uBA38\uB2C8\uB301, \uC81C\uC8FC \uC5EC\uD589"
  })), /*#__PURE__*/React.createElement("label", {
    className: "flex items-center gap-2 text-sm"
  }, /*#__PURE__*/React.createElement("input", {
    type: "checkbox",
    checked: shareOriginal,
    onChange: e => setShareOriginal(e.target.checked)
  }), "\uC704\uCE58 \uC815\uBCF4 \uD3EC\uD568 \uC6D0\uBCF8 \uC800\uC7A5"), /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-500"
  }, "\uAE30\uBCF8\uAC12\uC740 \uC704\uCE58 \uC815\uBCF4\uB97C \uC81C\uAC70\uD55C JPG\uC608\uC694. \uC6D0\uBCF8\uC744 \uC120\uD0DD\uD558\uBA74 \uC0AC\uC9C4\uC5D0 \uB4E4\uC5B4 \uC788\uB294 \uC704\uCE58\uB3C4 \uD568\uAED8 \uC800\uC7A5\uB3FC\uC694."), /*#__PURE__*/React.createElement(DateTimeField, {
    value: takenAt,
    onChange: setTakenAt,
    label: "\uCD2C\uC601 \uC2DC\uAC01"
  }), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, takenAt && ageTag(baby, fromLocalInput(takenAt)) && /*#__PURE__*/React.createElement("span", {
    className: "text-violet-500 font-medium mr-2"
  }, "\uD83D\uDC76 ", ageTag(baby, fromLocalInput(takenAt))), "\uC0AC\uC9C4\uC5D0 \uB4E4\uC5B4 \uC788\uB294 \uCD2C\uC601\uC815\uBCF4\uB85C \uB0A0\uC9DC\uB97C \uC790\uB3D9\uC73C\uB85C \uB123\uC5B4\uC694. \uD2C0\uB9AC\uBA74 \uC704\uC5D0\uC11C \uACE0\uCE58\uC138\uC694."), files.length > 0 && /*#__PURE__*/React.createElement("ul", {
    className: "photo-dates text-[12px] space-y-0.5",
    "aria-live": "polite"
  }, reading && /*#__PURE__*/React.createElement("li", {
    className: "text-slate-400"
  }, "\uD83D\uDCF7 \uCC0D\uC740 \uB0A0\uC9DC \uC77D\uB294 \uC911\u2026"), !reading && found.length === files.length && files.map((f, i) => /*#__PURE__*/React.createElement("li", {
    key: i,
    className: found[i] ? "text-teal-700 dark:text-teal-300" : "text-amber-700 dark:text-amber-300"
  }, files.length > 1 ? `${i + 1}번 · ` : "", found[i] ? /*#__PURE__*/React.createElement(React.Fragment, null, "\uD83D\uDCF7 ", found[i].toLocaleString("ko-KR", {
    month: "long",
    day: "numeric",
    weekday: "short",
    hour: "numeric",
    minute: "2-digit"
  }), " \uC5D0 \uCC0D\uC740 \uC0AC\uC9C4", ageTag(baby, found[i]) ? ` · ${ageTag(baby, found[i])}` : "") : /*#__PURE__*/React.createElement(React.Fragment, null, "\u26A0\uFE0F \uCD2C\uC601\uC815\uBCF4\uAC00 \uC5C6\uC5B4\uC694 \u2192 \uC704 '\uCD2C\uC601 \uC2DC\uAC01'\uC73C\uB85C \uB4E4\uC5B4\uAC00\uC694"), dups[i] && /*#__PURE__*/React.createElement("span", {
    className: "photo-dup flex items-center gap-2 mt-0.5 text-rose-600 dark:text-rose-300"
  }, /*#__PURE__*/React.createElement("span", null, "\uD83D\uDD01 ", dups[i] === "batch" ? "위에서 이미 고른 사진이에요" : "이미 올린 사진 같아요", " \u2192 ", force[i] ? "그래도 올려요" : "건너뛰어요"), /*#__PURE__*/React.createElement("button", {
    type: "button",
    "aria-pressed": !!force[i],
    onClick: () => setForce(f => {
      const n = [...f];
      n[i] = !n[i];
      return n;
    }),
    className: "px-2 min-h-[44px] rounded-lg border border-rose-200 dark:border-rose-700 text-[12px]"
  }, force[i] ? "건너뛰기" : "그래도 올리기"))))), progress && /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    className: "flex justify-between text-xs text-slate-500 mb-1"
  }, /*#__PURE__*/React.createElement("span", null, "\uC5C5\uB85C\uB4DC \uC911 ", progress.done + 1, "/", progress.total), /*#__PURE__*/React.createElement("span", null, progress.pct, "%")), /*#__PURE__*/React.createElement("div", {
    className: "w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden"
  }, /*#__PURE__*/React.createElement("div", {
    className: "h-full bg-teal-500 transition-all",
    style: {
      width: `${progress.pct}%`
    },
    role: "progressbar",
    "aria-valuenow": progress.pct,
    "aria-valuemin": "0",
    "aria-valuemax": "100"
  }))), /*#__PURE__*/React.createElement(Btn, {
    onClick: upload,
    disabled: !!progress,
    className: "w-full"
  }, progress ? "업로드 중..." : retry ? "남은 사진 다시 올리기 (" + files.length + "장)" : "업로드")));
};

/* ========================================================================
   18-b. 앨범 1차 올리기 (006 이 있을 때만) — 사진·영상, 장마다 촬영일·생후 N일,
         메모 · 태그 · 공개 범위, 파일별 진행률, 실패한 것만 다시
   ------------------------------------------------------------------------
   · 행 id 를 고를 때 정한다(crypto.randomUUID). 같은 id 로 두 번 들어가면 DB 가
     23505 로 막고 우리는 "이미 올라감" 으로 본다 → 다시 올려도 한 번만 등록.
   · 크기·길이 제한은 올리기 전에 안내한다(사진 20MB, 영상 100MB·60초).
     규칙은 src/lib/album.ts, DB 도 같은 제한을 건다(006).
   · 영상은 0.1초 지점 한 장면을 jpg 로 떠서 미리보기(PREVIEW_PX)·썸네일(400)로 쓴다.
   ======================================================================== */
const grabFrame = (video, maxSide, quality) => new Promise(resolve => {
  const w = video.videoWidth,
    h = video.videoHeight;
  if (!w || !h) {
    resolve(null);
    return;
  }
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  try {
    c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
  } catch (e) {
    resolve(null);
    return;
  }
  try {
    c.toBlob(b => resolve(b || null), "image/jpeg", quality);
  } catch (e) {
    resolve(null);
  }
});
/* 영상 길이와 첫 장면. 못 읽으면(코덱 등) duration/frame 이 null — 그래도 올릴 수는 있다 */
const readVideoMeta = file => new Promise(resolve => {
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  let done = false,
    duration = null,
    width = null,
    height = null;
  const finish = frame => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    try {
      URL.revokeObjectURL(url);
    } catch (e) {/* 무시 */}
    resolve({
      duration,
      width,
      height,
      frame
    });
  };
  let timer = setTimeout(() => finish(null), 10000);
  v.addEventListener("loadedmetadata", () => {
    duration = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : null;
    width = v.videoWidth || null;
    height = v.videoHeight || null;
    /* 길이는 읽었다. 첫 장면은 4초만 더 기다린다 — 아이폰은 여기서 끝내 안 주는 일이 잦아
       영상 하나에 10초씩 멈췄다. 못 만들면 데스크탑이 대신 만든다 (uploadVideoFile). */
    clearTimeout(timer);
    timer = setTimeout(() => finish(null), 4000);
    let shot = false;
    const shoot = async () => {
      if (shot || done || !v.videoWidth || v.readyState < 2) return; // 아직 그릴 화면이 없다
      shot = true;
      const preview = await grabFrame(v, PREVIEW_PX, 0.85);
      const thumb = preview ? await grabFrame(v, 400, 0.8) : null;
      try {
        v.pause();
      } catch (e) {/* 무시 */}
      finish(preview ? {
        preview,
        thumb
      } : null);
    };
    for (const ev of ["seeked", "loadeddata", "timeupdate"]) v.addEventListener(ev, shoot);
    try {
      v.currentTime = Math.min(0.1, duration ? duration / 2 : 0.1);
    } catch (e) {
      finish(null);
    }
    /* 아이폰 사파리는 재생을 시작해야 화면을 읽어 온다 (소리 없이·playsInline 이라 허용된다) */
    try {
      const pr = v.play();
      if (pr && pr.catch) pr.catch(() => {});
    } catch (e) {/* 무시 */}
  }, {
    once: true
  });
  v.addEventListener("error", () => finish(null), {
    once: true
  });
  v.src = url;
});

/* 영상 올리기 — 원본은 데스크탑(켜져 있으면) 또는 Storage, 첫 장면 jpg 는 Supabase */
const uploadVideoFile = async (file, frame, onStep, desk = null) => {
  const now = new Date();
  if (!store.familyId()) await loadFamily();
  const familyId = store.familyId();
  if (!familyId) throw new Error("가족 정보를 찾을 수 없어요. 다시 로그인해주세요.");
  const base = `${familyId}/${now.getFullYear()}/${pad2(now.getMonth() + 1)}/${AL.newMediaId().replace(/-/g, "").slice(0, 16)}`;
  const mime = file.type || "video/mp4";
  const ext = mime === "video/quicktime" ? "mov" : "mp4";
  const key = `${base}_o.${ext}`;
  let storagePath = key,
    onDesk = false,
    fellBack = null;
  if (onStep) onStep(20);
  if (desk && desk.enabled && desk.client) {
    const h = await desk.client.health();
    if (!h.ok) fellBack = h.error || "데스크탑이 꺼져 있어요";else {
      try {
        await desk.client.put(key, file, mime);
        onDesk = true;
        storagePath = DESK_PREFIX + key;
      } catch (e) {
        fellBack = e && e.message || "데스크탑 저장 실패";
      }
    }
  }
  if (!onDesk) {
    const up = await sb.storage.from(BUCKET).upload(key, file, {
      contentType: mime
    });
    if (up.error) throw up.error;
  }
  let previewPath = null,
    thumbPath = null;
  if (onStep) onStep(70);
  if (onDesk && !(frame && frame.preview)) {
    /* 폰이 첫 장면을 못 만들었다 → 방금 원본을 받은 데스크탑이 만들어 준다 (없으면 썸네일 없이) */
    const pv = await desk.client.frame(key, "p");
    if (pv) frame = {
      ...(frame || {}),
      preview: pv,
      thumb: await desk.client.frame(key, "t")
    };
  }
  if (frame && frame.preview) {
    const p = `${base}_p.jpg`;
    if (!(await sb.storage.from(BUCKET).upload(p, frame.preview, {
      contentType: "image/jpeg"
    })).error) previewPath = p;
    if (frame.thumb) {
      const t = `${base}_t.jpg`;
      if (!(await sb.storage.from(BUCKET).upload(t, frame.thumb, {
        contentType: "image/jpeg"
      })).error) thumbPath = t;
    }
  }
  return {
    storagePath,
    previewPath,
    thumbPath,
    width: frame && frame.width || null,
    height: frame && frame.height || null,
    bytes: file.size,
    mime,
    __onDesk: onDesk,
    __fellBack: fellBack
  };
};

/* 태그 칩 — 정해진 것 + 직접 입력 */
const TagPicker = ({
  value,
  onChange
}) => {
  const [input, setInput] = useState("");
  const tags = value || [];
  const toggle = t => onChange(tags.includes(t) ? tags.filter(x => x !== t) : AL.cleanTags([...tags, t]));
  const add = () => {
    const n = AL.normalizeTag(input);
    if (n) onChange(AL.cleanTags([...tags, n]));
    setInput("");
  };
  const custom = tags.filter(t => !AL.PRESET_TAGS.includes(t));
  return /*#__PURE__*/React.createElement("div", {
    role: "group",
    "aria-label": "\uD0DC\uADF8"
  }, /*#__PURE__*/React.createElement("span", {
    className: "block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1.5"
  }, "\uD0DC\uADF8"), /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap gap-2 mb-2"
  }, AL.PRESET_TAGS.map(t => /*#__PURE__*/React.createElement("button", {
    key: t,
    type: "button",
    onClick: () => toggle(t),
    "aria-pressed": tags.includes(t),
    className: `px-3 min-h-[44px] rounded-full text-sm border ${tags.includes(t) ? "bg-violet-400 border-violet-400 text-white" : "bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300"}`
  }, tags.includes(t) ? "✓ " : "", t)), custom.map(t => /*#__PURE__*/React.createElement("span", {
    key: t,
    className: "px-3 min-h-[44px] rounded-full text-sm bg-violet-400 text-white inline-flex items-center gap-1"
  }, "#", t, /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => toggle(t),
    "aria-label": `${t} 태그 빼기`,
    className: "w-11 h-11 -mr-3 flex items-center justify-center text-base"
  }, "\xD7")))), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: input,
    onChange: e => setInput(e.target.value),
    maxLength: 20,
    onKeyDown: e => e.key === "Enter" && (e.preventDefault(), add()),
    placeholder: "\uC9C1\uC811 \uC785\uB825 (\uC608: \uCCAB \uB4A4\uC9D1\uAE30)",
    "aria-label": "\uD0DC\uADF8 \uC9C1\uC811 \uC785\uB825"
  }), /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: add,
    className: "whitespace-nowrap px-3 min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-sm"
  }, "\uCD94\uAC00")));
};

/* asViewer: 관람자(가족·관람전용)가 올린다 — 공개 범위·앨범·원본 저장은 고르지 않고 늘 '승인 대기'.
   DB 트리거가 어차피 pending 으로 바꾸지만, 화면도 같은 말을 한다. 데스크탑 저장소도 안 쓴다(부모 전용). */
const AlbumUploadModal = ({
  open,
  onClose,
  captured = null,
  defaultCategory = "baby",
  asViewer = false
}) => {
  const catOptions = defaultCategory === "ultrasound" ? ALL_CATS.filter(c => c.value === "ultrasound") : ALL_CATS.filter(c => c.value !== "ultrasound");
  const {
    user,
    profile
  } = useAuth();
  const baby = useBaby();
  const deskAll = useDesk();
  const desk = asViewer ? null : deskAll;
  const toast = useToast();
  const [items, setItems] = useState([]); // [{id, file, kind, preview, frame, takenAt, dur, gps, err, status, pct, failMsg}]
  const [category, setCategory] = useState(defaultCategory);
  const [caption, setCaption] = useState(""); // 한 줄 메모
  const [tags, setTags] = useState([]);
  const [vis, setVis] = useState(AL.defaultVis(true));
  const [albumId, setAlbumId] = useState(null);
  const [place, setPlace] = useState("");
  const [shareOriginal, setShareOriginal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const locked = useRef(false);
  const selection = useRef(0);
  const inputRef = useRef();
  const camRef = useRef();
  const [readCount, setReadCount] = useState({
    done: 0,
    total: 0
  });
  const patch = (id, o) => setItems(arr => arr.map(it => it.id === id ? {
    ...it,
    ...o
  } : it));
  const intake = async list => {
    const token = ++selection.current;
    setReading(true);
    const picked = list.slice(0, MAX_ALBUM_FILES);
    const out = new Array(picked.length);
    let done = 0;
    setReadCount({
      done: 0,
      total: picked.length
    });
    await runPool(picked.map((_, i) => i), 4, async index => {
      const file = picked[index];
      const kind = AL.mediaKindOf(file);
      const it = {
        id: AL.newMediaId(),
        file,
        kind,
        frame: null,
        dur: null,
        gps: null,
        status: "ready",
        pct: 0,
        failMsg: null,
        takenAt: toLocalInput(file.lastModified ? new Date(file.lastModified) : new Date())
      };
      if (kind === "image") {
        const m = await readPhotoMeta(file);
        if (m.takenAt) it.takenAt = toLocalInput(m.takenAt);
        it.gps = m.gps || null;
        it.shot = m.takenAt ? {
          takenAt: new Date(m.takenAt),
          ...(await imageSize(file))
        } : null;
      } else if (kind === "video") {
        const m = await readVideoMeta(file);
        it.dur = m.duration;
        if (m.frame) {
          it.frame = {
            ...m.frame,
            width: m.width,
            height: m.height
          };
        }
      }
      it.err = AL.checkMediaLimits({
        kind,
        bytes: file.size || 0,
        durationSec: it.dur
      });
      out[index] = it;
      done++;
      if (selection.current === token) setReadCount({
        done,
        total: picked.length
      });
    });
    // 같은 사진 두 번 막기 — 이미 올렸거나 이번에 두 번 고른 사진은 기본으로 건너뛴다
    const d = await checkDups(out.map(x => x.err ? null : x.shot || null));
    out.forEach((x, i) => {
      x.dup = d[i];
      x.force = false;
    });
    if (selection.current !== token) return;
    setItems(out);
    setReading(false);
    const bad = out.filter(x => x.err);
    if (bad.length) toast(bad[0].err + (bad.length > 1 ? ` 외 ${bad.length - 1}개` : ""), "error", {
      ms: 6000
    });
    if (list.length > MAX_ALBUM_FILES) toast(`한 번에 ${MAX_ALBUM_FILES}개까지예요. 앞의 ${MAX_ALBUM_FILES}개만 골랐어요.`, "info");
  };
  useEffect(() => {
    if (!open) return;
    setItems([]);
    setCategory(defaultCategory);
    setCaption("");
    setTags([]);
    setVis(AL.defaultVis(true));
    setAlbumId(null);
    setPlace("");
    setShareOriginal(false);
    setBusy(false);
    if (captured) intake([captured]);
  }, [open]);
  const pick = e => {
    const list = Array.from(e.target.files || []);
    e.target.value = "";
    if (list.length) intake(list);
  };
  const uploadOne = async it => {
    const onStep = pct => patch(it.id, {
      pct
    });
    let up;
    if (it.kind === "video") {
      up = await uploadVideoFile(it.file, it.frame, onStep, desk);
    } else {
      let payload = it.file;
      if (!shareOriginal) {
        const clean = await makeVariant(it.file, 4096, 0.94);
        payload = new File([clean.blob], "family-photo.jpg", {
          type: "image/jpeg"
        });
      }
      up = await uploadPhotoFile(payload, onStep, desk);
    }
    const {
      __onDesk,
      __fellBack,
      ...cols
    } = up;
    const when = fromLocalInput(it.takenAt);
    const row = {
      uploadedBy: user.uid,
      uploaderName: profile && profile.name || (user.email || "").split("@")[0],
      caption: caption.trim(),
      category,
      albumId: asViewer ? null : albumId,
      people: [],
      place: place || "",
      gps: shareOriginal && it.kind === "image" ? it.gps || null : null,
      takenAt: isNaN(when.getTime()) ? new Date() : when,
      vis: asViewer ? "pending" : AL.visForDb(vis, true),
      tags: AL.cleanTags(tags),
      type: it.kind,
      ...(it.kind === "video" ? {
        durationSec: AL.durationForDb(it.dur)
      } : {}),
      createdAt: TS(),
      ...cols
    };
    try {
      await COL.photos().add(row, {
        id: it.id
      });
    } catch (e) {
      if (!AL.isDuplicateKey(e)) throw e; /* 같은 id 가 이미 있다 = 지난번에 올라갔다 */
    }
    return __fellBack;
  };
  const upload = async () => {
    const todo = items.filter(it => !it.err && it.status !== "done" && !(it.dup && !it.force));
    const skipped = items.filter(it => !it.err && it.status !== "done" && it.dup && !it.force).length;
    if (!todo.length) {
      if (skipped) {
        toast(`이미 올린 사진이라 ${skipped}장 모두 건너뛰었어요.`, "info");
        onClose();
        return;
      }
      toast(items.length ? "올릴 수 있는 파일이 없어요." : "사진이나 영상을 골라 주세요.", "error");
      return;
    }
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    let ok = 0,
      fail = 0,
      fellBack = null;
    const doneIds = [];
    await runPool(todo, 3, async it => {
      patch(it.id, {
        status: "up",
        pct: 5,
        failMsg: null
      });
      try {
        const fb = await uploadOne(it);
        if (fb) fellBack = fb;
        patch(it.id, {
          status: "done",
          pct: 100
        });
        ok++;
        doneIds.push(it.id);
      } catch (e) {
        patch(it.id, {
          status: "fail",
          failMsg: errMsg(e)
        });
        fail++;
      }
    });
    locked.current = false;
    setBusy(false);
    // 📣 가족에게 알림 — 이번에 올라간 것 중 첫 장으로 한 번만 (받을 사람·문구는 DB 가 정한다)
    if (doneIds.length) notifyPush("media", doneIds[0], doneIds.length);
    if (fellBack) toast(`데스크탑에 못 올려 Supabase 에 원본을 저장했어요 (${fellBack})`, "error");
    if (!fail) {
      toast(`${ok}개 올렸어요!` + (asViewer ? " 관리자가 승인하면 가족에게 보여요." : "") + (skipped ? ` (같은 사진 ${skipped}장은 건너뜀)` : ""), "success");
      onClose();
    } else toast(`${ok}개 저장 · ${fail}개 실패 — 실패한 것만 다시 올릴 수 있어요`, "error", {
      ms: 6000
    });
  };
  const failed = items.filter(it => it.status === "fail").length;
  const pending = items.filter(it => !it.err && it.status !== "done" && !(it.dup && !it.force)).length;
  return /*#__PURE__*/React.createElement(Modal, {
    open: open,
    onClose: () => {
      if (!locked.current) onClose();
    },
    title: "\uD83D\uDCF7 \uC0AC\uC9C4 \uC5C5\uB85C\uB4DC"
  }, /*#__PURE__*/React.createElement("fieldset", {
    disabled: busy,
    className: "photo-upload-fields album-upload space-y-4"
  }, /*#__PURE__*/React.createElement("input", {
    ref: inputRef,
    type: "file",
    accept: AL.ALBUM_ACCEPT,
    multiple: true,
    onChange: pick,
    className: "hidden",
    "aria-label": "\uC0AC\uC9C4\xB7\uC601\uC0C1 \uACE0\uB974\uAE30"
  }), /*#__PURE__*/React.createElement("input", {
    ref: camRef,
    type: "file",
    accept: "image/*",
    capture: "environment",
    onChange: pick,
    className: "hidden"
  }), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-3"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => inputRef.current.click(),
    className: "border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-2xl py-6 text-center text-slate-400 hover:border-teal-400 hover:text-teal-500 transition"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-3xl mb-1",
    "aria-hidden": "true"
  }, "\uD83D\uDDBC\uFE0F"), /*#__PURE__*/React.createElement("p", {
    className: "text-sm"
  }, "\uC0AC\uC9C4\xB7\uC601\uC0C1 \uC120\uD0DD")), /*#__PURE__*/React.createElement("button", {
    onClick: () => camRef.current.click(),
    className: "border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-2xl py-6 text-center text-slate-400 hover:border-teal-400 hover:text-teal-500 transition"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-3xl mb-1",
    "aria-hidden": "true"
  }, "\uD83D\uDCF7"), /*#__PURE__*/React.createElement("p", {
    className: "text-sm"
  }, "\uC0AC\uC9C4 \uCD2C\uC601"))), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 text-center"
  }, "\uD55C \uBC88\uC5D0 ", MAX_ALBUM_FILES, "\uAC1C \xB7 \uC0AC\uC9C4 20MB \xB7 \uC601\uC0C1(mp4\xB7mov) 100MB\xB71\uBD84\uAE4C\uC9C0"), reading && /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 text-center",
    role: "status"
  }, "\uD30C\uC77C\uC744 \uC77D\uB294 \uC911\u2026 ", readCount.done, "/", readCount.total), items.some(it => it.dup && it.status !== "done") && /*#__PURE__*/React.createElement("div", {
    className: "upload-dup-summary flex items-center justify-between gap-2 rounded-xl bg-amber-50 dark:bg-amber-900/20 p-2 text-[12px] text-amber-800 dark:text-amber-200"
  }, /*#__PURE__*/React.createElement("span", null, items.length, "\uAC1C \uC911 ", items.filter(it => it.dup && !it.force && it.status !== "done").length, "\uAC1C\uB294 \uC774\uBBF8 \uC788\uC5B4\uC11C \uAC74\uB108\uB6F0\uC5B4\uC694"), /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: "px-3 min-h-[44px] shrink-0 rounded-lg border border-amber-300 dark:border-amber-700",
    onClick: () => setItems(arr => arr.map(it => it.dup ? {
      ...it,
      force: true
    } : it))
  }, "\uC804\uBD80 \uC62C\uB9AC\uAE30")), items.length > 0 && /*#__PURE__*/React.createElement("ul", {
    className: "upload-items space-y-1"
  }, items.map((it, i) => {
    const when = it.takenAt ? fromLocalInput(it.takenAt) : null;
    const age = when ? ageTag(baby, when) : "";
    return /*#__PURE__*/React.createElement("li", {
      key: it.id,
      className: `upload-item rounded-lg border px-2 py-1 ${it.err || it.status === "fail" ? "border-rose-200 bg-rose-50/60 dark:bg-rose-900/20" : "border-slate-100 dark:border-slate-700"}`,
      "data-status": it.err ? "rejected" : it.status,
      "aria-label": `${i + 1}번째 ${it.kind === "video" ? "영상" : "사진"}`
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center gap-2"
    }, /*#__PURE__*/React.createElement("span", {
      className: "w-7 shrink-0 text-right text-sm font-bold text-slate-400"
    }, i + 1), it.kind === "video" && /*#__PURE__*/React.createElement("span", {
      className: "shrink-0",
      "aria-hidden": "true"
    }, "\uD83C\uDFAC"), it.err ? /*#__PURE__*/React.createElement("p", {
      className: "flex-1 min-w-0 text-[12px] text-rose-600 dark:text-rose-300",
      role: "alert"
    }, it.err) : /*#__PURE__*/React.createElement("input", {
      className: inputCls + " flex-1 min-w-0 !py-1 !px-2 !text-[13px]",
      type: "datetime-local",
      value: it.takenAt,
      onChange: e => patch(it.id, {
        takenAt: e.target.value
      }),
      "aria-label": `${i + 1}번째 촬영 시각`,
      disabled: it.status === "done"
    }), age && !it.err && /*#__PURE__*/React.createElement("span", {
      className: "shrink-0 text-[12px] text-violet-500 font-medium"
    }, "\uD83D\uDC76 ", age), it.status !== "done" && it.status !== "up" && /*#__PURE__*/React.createElement("button", {
      type: "button",
      onClick: () => setItems(arr => arr.filter(x => x.id !== it.id)),
      "aria-label": `${i + 1}번째 빼기`,
      className: "w-11 h-11 shrink-0 flex items-center justify-center text-lg text-slate-400"
    }, "\xD7")), !it.err && (it.kind === "video" || it.status === "up" || it.status === "done" || it.status === "fail" || it.dup) && /*#__PURE__*/React.createElement("div", {
      className: "pl-9 flex flex-wrap items-center gap-x-2 text-[12px]"
    }, it.kind === "video" && /*#__PURE__*/React.createElement("span", {
      className: "text-slate-400"
    }, "\u25B6 ", AL.fmtDuration(it.dur)), it.status === "up" && /*#__PURE__*/React.createElement("span", {
      className: "text-teal-600 dark:text-teal-400",
      role: "progressbar",
      "aria-valuenow": it.pct,
      "aria-valuemin": "0",
      "aria-valuemax": "100",
      "aria-label": `${i + 1}번째 올리는 중`
    }, "\u2B06\uFE0F \uC62C\uB9AC\uB294 \uC911 ", it.pct, "%"), it.status === "done" && /*#__PURE__*/React.createElement("span", {
      className: "text-teal-600 dark:text-teal-400"
    }, "\u2705 \uC62C\uB9BC"), it.status === "fail" && /*#__PURE__*/React.createElement("span", {
      className: "text-rose-600 dark:text-rose-300"
    }, "\u26A0\uFE0F \uC2E4\uD328 \xB7 ", it.failMsg), it.dup && it.status !== "done" && /*#__PURE__*/React.createElement("span", {
      className: "photo-dup flex items-center gap-2 text-rose-600 dark:text-rose-300"
    }, /*#__PURE__*/React.createElement("span", null, "\uD83D\uDD01 ", it.dup === "batch" ? "위에서 이미 고른 사진" : "이미 올린 사진 같아요", " \u2192 ", it.force ? "그래도 올려요" : "건너뛰어요"), /*#__PURE__*/React.createElement("button", {
      type: "button",
      "aria-pressed": !!it.force,
      onClick: () => patch(it.id, {
        force: !it.force
      }),
      className: "px-2 min-h-[44px] rounded-lg border border-rose-200 dark:border-rose-700"
    }, it.force ? "건너뛰기" : "그래도 올리기"))));
  })), /*#__PURE__*/React.createElement(Field, {
    label: "\uD55C \uC904 \uBA54\uBAA8"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: caption,
    onChange: e => setCaption(e.target.value),
    maxLength: 120,
    placeholder: "\uC608: \uCC98\uC74C\uC73C\uB85C \uB208\uC744 \uB9DE\uCD98 \uB0A0"
  })), /*#__PURE__*/React.createElement(TagPicker, {
    value: tags,
    onChange: setTags
  }), asViewer ? /*#__PURE__*/React.createElement("p", {
    className: "viewer-upload-note text-sm rounded-xl bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-200 p-3 leading-relaxed"
  }, "\u23F3 \uC62C\uB9B0 \uC0AC\uC9C4\uC740 ", /*#__PURE__*/React.createElement("b", null, "\uAD00\uB9AC\uC790\uAC00 \uC2B9\uC778\uD55C \uB4A4"), " \uAC00\uC871\uC5D0\uAC8C \uBCF4\uC5EC\uC694. \uADF8 \uC804\uC5D0\uB294 \uB098\uC640 \uAD00\uB9AC\uC790\uB9CC \uBCFC \uC218 \uC788\uC5B4\uC694.") : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(ChipGroup, {
    label: "\uACF5\uAC1C \uBC94\uC704",
    value: vis,
    onChange: setVis,
    options: AL.visOptions(true)
  }), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 -mt-2 leading-relaxed"
  }, "\uD83D\uDC6A \uBD80\uBAA8\uB9CC: \uC5C4\uB9C8\xB7\uC544\uBE60\uB9CC \uBD10\uC694 \xB7 \uD83D\uDC68\u200D\uD83D\uDC69\u200D\uD83D\uDC67 \uCD08\uB300\uD55C \uAC00\uC871: \uC2B9\uC778\uD55C \uAC00\uC871 \uBAA8\uB450 \xB7 \uC6D0\uBCF8 \uD30C\uC77C\uC740 \uB298 \uC5C4\uB9C8\xB7\uC544\uBE60\uB9CC \uBC1B\uC744 \uC218 \uC788\uC5B4\uC694.")), catOptions.length > 1 ? /*#__PURE__*/React.createElement(ChipGroup, {
    label: "\uCE74\uD14C\uACE0\uB9AC",
    value: category,
    onChange: setCategory,
    options: catOptions
  }) : /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-500 dark:text-slate-400"
  }, "\uD83D\uDCC1 \uCE74\uD14C\uACE0\uB9AC: ", /*#__PURE__*/React.createElement("b", null, "\uCD08\uC74C\uD30C"), " (\uC784\uC2E0 \uAE30\uB85D \uC804\uC6A9)"), !asViewer && /*#__PURE__*/React.createElement(AlbumPicker, {
    value: albumId,
    onChange: setAlbumId
  }), /*#__PURE__*/React.createElement(Field, {
    label: "\uC7A5\uC18C / \uC9C0\uC5ED"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: place,
    onChange: e => setPlace(e.target.value),
    placeholder: "\uC608: \uC11C\uC6B8 \uD560\uBA38\uB2C8\uB301"
  })), !asViewer && /*#__PURE__*/React.createElement("label", {
    className: "flex items-center gap-2 text-sm min-h-[44px]"
  }, /*#__PURE__*/React.createElement("input", {
    type: "checkbox",
    checked: shareOriginal,
    onChange: e => setShareOriginal(e.target.checked)
  }), "\uC0AC\uC9C4 \uC704\uCE58 \uC815\uBCF4 \uD3EC\uD568 \uC6D0\uBCF8 \uC800\uC7A5"), /*#__PURE__*/React.createElement(Btn, {
    onClick: upload,
    disabled: busy || reading || !pending,
    className: "w-full"
  }, busy ? "올리는 중..." : failed ? `실패한 ${failed}개 다시 올리기` : "업로드")));
};

/* 006 이 있으면 새 올리기 창, 없으면 예전 창 그대로 */
const UploadModal = props => {
  const ready = useAlbumReady();
  return ready ? /*#__PURE__*/React.createElement(AlbumUploadModal, props) : /*#__PURE__*/React.createElement(LegacyUploadModal, props);
};

/* ========================================================================
   19. 좋아요 / 저장 훅 (트랜잭션, 계정별) — 시니어 검토 #2
   ======================================================================== */
// 좋아요는 사진 문서의 likedBy 배열로 관리 (색인/추가 규칙 불필요, 동시성 안전)
const isLikedBy = (photo, uid) => !!photo && (photo.likedBy || []).includes(uid);
/* 누구에게 무엇을 보여줄지도 vendor/toto-core.js 한 벌만 쓴다.
   진짜 차단은 DB(RLS)가 하고, 이건 화면 정리용이다.
   옮기면서 고쳐진 것: 로그인 전(uid 없음)에 올린 사람도 비어 있는
   나만보기 사진이 보일 수 있었다. 이제 막는다. */
// 공개 범위: 관리자/작성자/본인 또는 전체공개(기본)면 볼 수 있음 (이전 데이터는 vis 없음 → 공개 취급)
const isPrivate = x => x && x.vis === "private";
const useMySaved = uid => {
  const [saved, setSaved] = useState(new Set());
  const [docs, setDocs] = useState([]);
  useEffect(() => {
    if (!uid) return;
    const unsub = COL.users().doc(uid).collection("savedPhotos").orderBy("savedAt", "desc").onSnapshot(snap => {
      setSaved(new Set(snap.docs.map(d => d.id)));
      setDocs(snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      })));
    });
    return () => unsub();
  }, [uid]);
  /* saved_photos 는 실시간 알림 대상이 아니라, 누른 즉시 화면에 반영한다 (toggleSave 가 알린다) */
  useEffect(() => {
    const on = e => {
      const {
        id,
        saved: isOn
      } = e.detail || {};
      if (!id) return;
      setSaved(prev => {
        const n = new Set(prev);
        isOn ? n.add(id) : n.delete(id);
        return n;
      });
      setDocs(prev => isOn ? [{
        id,
        photoRef: id,
        savedAt: new Date()
      }, ...prev.filter(d => d.id !== id)] : prev.filter(d => d.id !== id));
    };
    window.addEventListener("toto-saved", on);
    return () => window.removeEventListener("toto-saved", on);
  }, []);
  return {
    saved,
    docs
  };
};

// 좋아요 토글 — likedBy 배열에 arrayUnion/arrayRemove (원자적, 동시성 안전)
// 좋아요는 "남의 사진"에도 눌러야 하는데, media 수정 권한은 올린 사람에게만 있다.
// 그래서 DB 함수(toggle_like)를 통해 승인된 가족 누구나 누를 수 있게 한다.
const toggleLike = async (photo, uid) => {
  const {
    data,
    error
  } = await sb.rpc("toggle_like", {
    p_media: photo.id
  });
  if (error) throw error;
  // 📣 새로 누른 경우만 (취소는 알리지 않음) — 받을 사람(관리자 + 올린 사람)은 DB 가 정한다
  if (Array.isArray(data) && data.includes(uid)) notifyPush("like", photo.id);
};

/* 즐겨찾기 넣기/빼기 — 내 계정(saved_photos)에만. 지금 상태는 화면이 이미 안다(useMySaved).
   예전엔 ref.get() 으로 물었는데 Supabase 쪽엔 get 이 없어 조용히 실패하고 있었다. */
const toggleSave = async (photo, uid, isSaved) => {
  const ref = COL.users().doc(uid).collection("savedPhotos").doc(photo.id);
  if (isSaved) await ref.delete();else await ref.set({
    savedAt: TS(),
    photoRef: photo.id,
    url: photo.url,
    caption: photo.caption || "",
    category: photo.category
  });
  window.dispatchEvent(new CustomEvent("toto-saved", {
    detail: {
      id: photo.id,
      saved: !isSaved
    }
  }));
};

/* ========================================================================
   20. 사진 카드 + 갤러리
   ======================================================================== */
/* 갤러리 카드 — 사진만 깔끔하게. 날짜·생후 N일은 위 날짜 제목에, 올린 사람·좋아요는
   사진을 열면 보인다. 카드에는 내 즐겨찾기(⭐, 로그인한 사람마다 따로) 하나만. */
/* 💬 사진별 댓글 수 + 안 읽은 댓글(N) — 갤러리 카드에 쓴다.
   댓글 표(006 12장)에서 사진 id·쓴 사람·시각만 가볍게 한 번 읽고 모든 카드가 함께 쓴다.
   "읽음" 은 이 기기에 사진별 마지막으로 본 시각을 둔다 (처음 켠 때 이전 댓글은 읽은 것으로). */
const CSEEN_KEY = uid => `toto-cseen:${uid}`;
const cStats = {
  map: new Map(),
  seen: null,
  uid: null,
  subs: new Set(),
  at: 0,
  busy: false
};
const cSeenLoad = uid => {
  if (cStats.uid === uid && cStats.seen) return cStats.seen;
  let v = null;
  try {
    v = JSON.parse(localStorage.getItem(CSEEN_KEY(uid)) || "null");
  } catch (e) {}
  if (!v || typeof v !== "object" || !v.base) {
    v = {
      base: new Date().toISOString(),
      m: {}
    };
    try {
      localStorage.setItem(CSEEN_KEY(uid), JSON.stringify(v));
    } catch (e) {}
  }
  cStats.uid = uid;
  cStats.seen = v;
  return v;
};
const cStatsEmit = () => cStats.subs.forEach(f => f());
const cStatsLoad = async (force = false) => {
  if (!sb || cStats.busy || !force && Date.now() - cStats.at < 30000) return;
  cStats.busy = true;
  try {
    const {
      data,
      error
    } = await sb.from("media_comments").select("media_id,user_id,created_at").order("created_at", {
      ascending: false
    }).limit(3000);
    if (error) return;
    const map = new Map();
    for (const r of data || []) {
      const e = map.get(r.media_id) || {
        n: 0,
        last: {}
      };
      e.n += 1;
      // 다른 사람이 쓴 것 중 가장 최근 (내 댓글은 안 읽음이 아니다)
      if (r.created_at && (!e.lastOther || r.created_at > e.lastOther) && r.user_id !== cStats.uid) e.lastOther = r.created_at;
      map.set(r.media_id, e);
    }
    cStats.map = map;
    cStats.at = Date.now();
    cStatsEmit();
  } catch (e) {/* 댓글 표가 없으면 조용히 */} finally {
    cStats.busy = false;
  }
};
const markCommentsSeen = (uid, mediaId) => {
  if (!uid || !mediaId) return;
  const v = cSeenLoad(uid);
  v.m[mediaId] = new Date().toISOString();
  const ids = Object.keys(v.m);
  if (ids.length > 2000) for (const k of ids.slice(0, ids.length - 2000)) delete v.m[k];
  try {
    localStorage.setItem(CSEEN_KEY(uid), JSON.stringify(v));
  } catch (e) {}
  cStatsEmit();
};
const useCommentStat = (uid, mediaId) => {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump(n => n + 1);
    cStats.subs.add(f);
    if (uid) {
      cSeenLoad(uid);
      cStatsLoad();
    }
    return () => {
      cStats.subs.delete(f);
    };
  }, [uid]);
  const e = cStats.map.get(mediaId);
  if (!e) return {
    n: 0,
    unread: false
  };
  const seen = uid ? cSeenLoad(uid) : null;
  const seenAt = seen ? seen.m[mediaId] || seen.base : null;
  return {
    n: e.n,
    unread: !!(e.lastOther && seenAt && e.lastOther > seenAt)
  };
};

/* 🔔 #/gallery/p-<사진 id> — 알림을 누르면 여기로 온다. 주소에서 바로 걷어 두고
   갤러리가 그려지면 가져간다 (take). 갤러리가 다시 그려지면 아직 못 연 것을 다시 가져간다. */
const deepLink = {
  id: null,
  grab() {
    const m = /^#\/gallery\/p-([0-9a-zA-Z_-]{1,64})$/.exec(location.hash || "");
    if (!m) return;
    this.id = m[1];
    history.replaceState(null, "", location.pathname + location.search + "#/gallery");
  },
  take() {
    this.grab();
    return this.id;
  }
};
deepLink.grab();
window.addEventListener("hashchange", () => deepLink.grab());

/* 온 가족이 보는 사진이 아니면(🔒 나만보기·👪 부모만·⏳ 승인 대기·🚩 가리기 요청) 빨간 테두리 (v9.4) */
const isLimited = p => !!p && (isPrivate(p) || p.vis === "parents" || p.vis === "pending");
const LimitedFrame = ({
  photo,
  className = "rounded-xl"
}) => isLimited(photo) ? /*#__PURE__*/React.createElement("span", {
  className: `limited-frame absolute inset-0 z-[5] border-[3px] border-red-500 pointer-events-none ${className}`,
  "aria-hidden": "true"
}) : null;
const PhotoCard = ({
  photo,
  saved,
  uid,
  onOpen,
  picked
}) => {
  const cs = useCommentStat(uid, photo.id);
  const picking = picked !== undefined; // 가리기 모드: 누르면 열지 않고 고른다
  const toast = useToast();
  const video = AL.isVideo(photo);
  const hidden = photo.vis === "pending" ? photo.flagAt ? "🚩" : "⏳" : isPrivate(photo) ? "🔒" : photo.vis === "parents" ? "👪" : null;
  return /*#__PURE__*/React.createElement("div", {
    className: "photo-card relative group"
  }, hidden && /*#__PURE__*/React.createElement("span", {
    className: "absolute top-1 left-1 z-10 text-[12px] bg-black/45 text-white rounded-full px-1 py-0.5 pointer-events-none",
    title: hidden === "⏳" ? "승인 대기" : hidden === "🚩" ? "가리기 요청" : hidden === "🔒" ? "나만보기" : "부모만",
    "aria-label": hidden === "⏳" ? "승인 대기" : hidden === "🚩" ? "가리기 요청" : undefined
  }, hidden), /*#__PURE__*/React.createElement("button", {
    onClick: onOpen,
    className: `block w-full relative${picked ? " ring-4 ring-rose-400 rounded-xl" : ""}`,
    "aria-pressed": picking ? !!picked : undefined,
    "aria-label": picking ? `${photo.uploaderName}님의 ${video ? "영상" : "사진"} 고르기` : `${photo.uploaderName}님의 ${video ? "영상" : "사진"} 열기`
  }, picked && /*#__PURE__*/React.createElement("span", {
    className: "absolute inset-0 z-10 rounded-xl bg-rose-500/30 flex items-center justify-center text-white text-3xl pointer-events-none",
    "aria-hidden": "true"
  }, "\u2713"), photo.thumbUrl || photo.url ? /*#__PURE__*/React.createElement("img", {
    src: photo.thumbUrl || photo.url,
    alt: photo.caption || `${photo.uploaderName}님이 올린 ${video ? "영상" : "사진"}`,
    loading: "lazy",
    className: "w-full aspect-square object-cover rounded-xl bg-slate-100 dark:bg-slate-700"
  }) : /*#__PURE__*/React.createElement("span", {
    className: "w-full aspect-square rounded-xl bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-3xl",
    "aria-hidden": "true"
  }, video ? "🎬" : "🖼️"), video && /*#__PURE__*/React.createElement("span", {
    className: "video-badge absolute inset-0 flex items-center justify-center pointer-events-none",
    "aria-hidden": "true"
  }, /*#__PURE__*/React.createElement("span", {
    className: "w-10 h-10 rounded-full bg-black/40 text-white text-base flex items-center justify-center"
  }, "\u25B6")), cs.n > 0 && /*#__PURE__*/React.createElement("span", {
    className: "comment-badge absolute top-1 right-1 z-10 flex items-center gap-0.5 text-[12px] bg-black/55 text-white rounded-full px-1.5 py-0.5 pointer-events-none tabular-nums",
    "aria-label": `댓글 ${cs.n}개${cs.unread ? ", 새 댓글 있음" : ""}`
  }, "\uD83D\uDCAC ", cs.n, cs.unread && /*#__PURE__*/React.createElement("span", {
    className: "comment-new ml-0.5 bg-rose-500 text-white rounded-full px-1 font-bold leading-tight",
    "aria-hidden": "true"
  }, "N")), /*#__PURE__*/React.createElement(LimitedFrame, {
    photo: photo
  }), video && photo.durationSec != null && /*#__PURE__*/React.createElement("span", {
    className: "video-len absolute bottom-1 left-1 text-[12px] bg-black/55 text-white rounded-full px-1.5 tabular-nums"
  }, AL.fmtDuration(photo.durationSec))), !picking &&
  /*#__PURE__*/
  /* 겉보기는 작게, 누르는 자리는 44px */
  React.createElement("button", {
    onClick: () => toggleSave(photo, uid, !!saved).catch(() => toast("즐겨찾기를 저장하지 못했어요. 다시 눌러 주세요.", "error")),
    "aria-pressed": !!saved,
    "aria-label": saved ? "즐겨찾기 빼기" : "즐겨찾기",
    className: "fav-btn absolute bottom-0 right-0 z-10 w-11 h-11 flex items-end justify-end p-1.5"
  }, /*#__PURE__*/React.createElement("span", {
    "aria-hidden": "true",
    className: `text-xl leading-none ${saved ? "drop-shadow" : "text-white [text-shadow:0_1px_3px_rgba(0,0,0,.7)]"}`
  }, saved ? "⭐" : "☆")));
};

// 사진 컬렉션 실시간 구독 (갤러리/슬라이드쇼 공용)
/* 앨범 목록 (실시간) */
const useAlbums = () => {
  const [albums, setAlbums] = useState(null);
  useEffect(() => {
    const unsub = COL.albums().orderBy("sortOrder").limit(100).onSnapshot(snap => setAlbums(snap.docs.map(d => ({
      id: d.id,
      ...d.data()
    }))), e => {
      console.error(e);
      setAlbums([]);
    });
    return () => unsub();
  }, []);
  return albums;
};

/* 앨범 선택 드롭다운 (업로드·사진수정에서 공용) */
const AlbumPicker = ({
  value,
  onChange,
  label = "앨범"
}) => {
  const albums = useAlbums();
  return /*#__PURE__*/React.createElement(Field, {
    label: label
  }, /*#__PURE__*/React.createElement("select", {
    className: inputCls,
    value: value || "",
    onChange: e => onChange(e.target.value || null)
  }, /*#__PURE__*/React.createElement("option", {
    value: ""
  }, "\uC568\uBC94 \uC5C6\uC74C"), (albums || []).map(a => /*#__PURE__*/React.createElement("option", {
    key: a.id,
    value: a.id
  }, a.emoji, " ", a.title))));
};

/* 비공개 버킷이라 표시용 서명 URL 을 따로 발급받아 붙인다 (갤러리·저장한 사진 공용).
   영상 원본은 <img> 로 못 그린다 — 표시용 주소는 미리보기(첫 프레임)만 쓴다 */
const withPhotoUrls = async rows => {
  const map = await signPaths(rows.flatMap(p => AL.isVideo(p) ? [p.thumbPath, p.previewPath] : [p.thumbPath, p.previewPath, p.storagePath]));
  return rows.map(p => AL.isVideo(p) ? {
    ...p,
    url: map[p.previewPath] || map[p.thumbPath] || null,
    thumbUrl: map[p.thumbPath] || map[p.previewPath] || null
  } : {
    ...p,
    url: map[p.previewPath] || map[p.storagePath] || map[p.thumbPath] || null,
    thumbUrl: map[p.thumbPath] || map[p.previewPath] || map[p.storagePath] || null
  });
};
const usePhotos = (max = 300) => {
  const [photos, setPhotos] = useState(null);
  const w = useDbWatch("photos");
  useEffect(() => {
    let alive = true;
    const unsub = COL.photos().orderBy("createdAt", "desc").limit(max).onSnapshot(async snap => {
      w.ok();
      const rows = snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      }));
      for (const p of rows) egressMeter.remember(p.storagePath, p.bytes);
      const withUrls = await withPhotoUrls(rows);
      if (alive) setPhotos(withUrls);
    }, e => {
      w.fail(e);
      if (alive) setPhotos([]);
    });
    return () => {
      alive = false;
      unsub();
    };
  }, [max, w.tick]);
  return photos;
};

/* ========================================================================
   20-c. 앨범 — 사진을 주제별로 묶어보기
   ======================================================================== */
const AlbumGrid = ({
  photos,
  onOpen,
  onBack
}) => {
  const {
    isAdmin,
    profile
  } = useAuth();
  const albums = useAlbums();
  const toast = useToast();
  const confirm = useConfirm();
  const canEdit = isAdmin || profile && profile.role === "member";
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [emoji, setEmoji] = useState("📁");
  const [busy, setBusy] = useState(false);

  // 앨범별 사진 수 · 대표사진
  const stat = useMemo(() => {
    const m = {};
    (photos || []).forEach(p => {
      if (!p.albumId) return;
      if (!m[p.albumId]) m[p.albumId] = {
        n: 0,
        cover: null
      };
      m[p.albumId].n++;
      if (!m[p.albumId].cover) m[p.albumId].cover = p.thumbUrl || p.url;
    });
    return m;
  }, [photos]);
  const create = async () => {
    if (!title.trim()) {
      toast("앨범 이름을 입력하세요.", "error");
      return;
    }
    setBusy(true);
    try {
      await COL.albums().add({
        title: title.trim(),
        emoji: emoji || "📁",
        sortOrder: 50
      });
      toast("앨범을 만들었어요.", "success");
      setTitle("");
      setEmoji("📁");
      setCreating(false);
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const remove = async a => {
    if (!(await confirm(`'${a.title}' 앨범을 지울까요?\n사진은 지워지지 않고 '앨범 없음'이 됩니다.`, {
      ok: "삭제"
    }))) return;
    try {
      await COL.albums().doc(a.id).delete();
      toast("앨범을 지웠어요.", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    }
  };
  const unfiled = (photos || []).filter(p => !p.albumId).length;
  return /*#__PURE__*/React.createElement("div", {
    className: "space-y-3"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between"
  }, onBack ? /*#__PURE__*/React.createElement("button", {
    onClick: onBack,
    className: "text-sm text-teal-600 dark:text-teal-400"
  }, "\u2190 \uC804\uCCB4 \uC0AC\uC9C4") : /*#__PURE__*/React.createElement("span", {
    className: "text-sm font-bold text-slate-600 dark:text-slate-300"
  }, "\uD83D\uDCDA \uC568\uBC94"), canEdit && /*#__PURE__*/React.createElement("button", {
    onClick: () => setCreating(c => !c),
    className: "text-sm text-teal-600 dark:text-teal-400 min-h-[44px] px-2 -mr-2"
  }, "\uFF0B \uC0C8 \uC568\uBC94")), creating && canEdit && /*#__PURE__*/React.createElement(Card, {
    className: "p-4 space-y-3"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls + " w-20 text-center",
    value: emoji,
    maxLength: 4,
    onChange: e => setEmoji(e.target.value),
    "aria-label": "\uC774\uBAA8\uC9C0"
  }), /*#__PURE__*/React.createElement("input", {
    className: inputCls + " flex-1",
    value: title,
    placeholder: "\uC568\uBC94 \uC774\uB984 (\uC608: \uCCAB \uD06C\uB9AC\uC2A4\uB9C8\uC2A4)",
    onChange: e => setTitle(e.target.value)
  })), /*#__PURE__*/React.createElement(Btn, {
    onClick: create,
    disabled: busy,
    className: "w-full"
  }, busy ? "만드는 중…" : "만들기")), !albums ? /*#__PURE__*/React.createElement(Spinner, null) : /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-2.5"
  }, albums.map(a => {
    const st = stat[a.id] || {
      n: 0,
      cover: null
    };
    return /*#__PURE__*/React.createElement("div", {
      key: a.id,
      className: "relative"
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => onOpen(a),
      className: "w-full text-left rounded-2xl overflow-hidden bg-white dark:bg-slate-800 shadow-sm active:scale-[.98] transition"
    }, /*#__PURE__*/React.createElement("div", {
      className: "aspect-square bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-4xl overflow-hidden"
    }, st.cover ? /*#__PURE__*/React.createElement("img", {
      src: st.cover,
      alt: "",
      className: "w-full h-full object-cover"
    }) : a.emoji), /*#__PURE__*/React.createElement("div", {
      className: "p-2.5"
    }, /*#__PURE__*/React.createElement("p", {
      className: "text-sm font-bold text-slate-700 dark:text-slate-200 truncate"
    }, a.emoji, " ", a.title), /*#__PURE__*/React.createElement("p", {
      className: "text-xs text-slate-400"
    }, st.n, "\uC7A5"))), canEdit && /*#__PURE__*/React.createElement("button", {
      onClick: () => remove(a),
      "aria-label": "\uC568\uBC94 \uC0AD\uC81C",
      className: "absolute top-0 right-0 w-11 h-11 flex items-center justify-center group"
    }, /*#__PURE__*/React.createElement("span", {
      className: "w-6 h-6 rounded-full bg-black/25 group-hover:bg-black/60 text-white/70 group-hover:text-white text-xs leading-none flex items-center justify-center transition",
      "aria-hidden": "true"
    }, "\xD7")));
  }), unfiled > 0 && /*#__PURE__*/React.createElement("button", {
    onClick: () => onOpen(null),
    className: "text-left rounded-2xl overflow-hidden bg-white dark:bg-slate-800 shadow-sm active:scale-[.98] transition"
  }, /*#__PURE__*/React.createElement("div", {
    className: "aspect-square bg-slate-50 dark:bg-slate-700/40 flex items-center justify-center text-4xl"
  }, "\uD83D\uDDC2\uFE0F"), /*#__PURE__*/React.createElement("div", {
    className: "p-2.5"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200"
  }, "\uC568\uBC94 \uC5C6\uC74C"), /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-400"
  }, unfiled, "\uC7A5")))), albums && albums.length === 0 && /*#__PURE__*/React.createElement(Card, {
    className: "p-8 text-center text-sm text-slate-400"
  }, "\uC544\uC9C1 \uC568\uBC94\uC774 \uC5C6\uC5B4\uC694."));
};

/* ========================================================================
   20-d. 날짜별(달력) 보기 — 쑥쑥찰칵 식 "하루 한 칸"
   ------------------------------------------------------------------------
   · 달력 칸마다 그날 첫 사진이 썸네일로, 장수가 배지로 붙는다
   · 칸을 누르면 그날 사진이 아래에 "12월 9일 (수) · 생후 2일" 로 펼쳐진다
   · 사진 없는 날도 칸이 보인다 — 빈 날이 보여야 "오늘 한 장" 생각이 난다
   · 사진은 최신순으로 60장씩 받아오므로, 보고 있는 달이 아직 안 받아진
     범위면 더 받아오라고 부모(Gallery)에게 알린다
   ======================================================================== */
const PhotoCalendar = ({
  photos,
  uid,
  saved,
  initialDay,
  canMore,
  onNeedMore,
  canUpload,
  openUpload
}) => {
  const baby = useBaby();
  const today = ymd(new Date());
  const start = initialDay && /^\d{4}-\d{2}-\d{2}$/.test(initialDay) ? initialDay : today;
  const [ym, setYm] = useState({
    year: +start.slice(0, 4),
    month: +start.slice(5, 7)
  });
  const [day, setDay] = useState(initialDay && /^\d{4}-\d{2}-\d{2}$/.test(initialDay) ? initialDay : null);
  const [detail, setDetail] = useState(null);
  const byDay = useMemo(() => groupByDay(photos || []), [photos]);
  const weeks = useMemo(() => monthGrid(ym.year, ym.month), [ym.year, ym.month]);
  const monthKey = `${ym.year}-${pad2(ym.month)}`;
  const monthStat = useMemo(() => {
    let n = 0,
      days = 0;
    byDay.forEach((arr, k) => {
      if (k.startsWith(monthKey)) {
        n += arr.length;
        days++;
      }
    });
    return {
      n,
      days
    };
  }, [byDay, monthKey]);

  // 보고 있는 달보다 오래된 사진이 아직 안 받아졌으면 더 받아온다
  const oldest = photos && photos.length ? photoDay(photos[photos.length - 1]) : "";
  useEffect(() => {
    if (canMore && oldest && oldest > `${monthKey}-01`) onNeedMore();
  }, [canMore, oldest, monthKey]);
  const dayList = day ? byDay.get(day) || [] : [];
  const dayDate = day ? new Date(`${day}T12:00:00`) : null;
  const dayTitle = dayDate ? `${dayDate.getMonth() + 1}월 ${dayDate.getDate()}일 (${WEEKDAYS_KO[dayDate.getDay()]})` : "";
  const dayAge = dayDate ? ageTag(baby, dayDate) : "";
  const isThisMonth = monthKey === today.slice(0, 7);
  return /*#__PURE__*/React.createElement("div", {
    className: "space-y-3 fade-in"
  }, /*#__PURE__*/React.createElement(Card, {
    className: "p-3"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => setYm(v => shiftMonth(v.year, v.month, -1)),
    "aria-label": "\uC774\uC804 \uB2EC",
    className: "w-11 h-11 rounded-xl text-xl text-slate-500 dark:text-slate-300"
  }, "\u2039"), /*#__PURE__*/React.createElement("div", {
    className: "text-center"
  }, /*#__PURE__*/React.createElement("p", {
    className: "font-bold text-slate-800 dark:text-white"
  }, ym.year, "\uB144 ", ym.month, "\uC6D4"), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, monthStat.n ? `${monthStat.days}일 · ${monthStat.n}장` : "사진 없음")), /*#__PURE__*/React.createElement("button", {
    onClick: () => setYm(v => shiftMonth(v.year, v.month, 1)),
    "aria-label": "\uB2E4\uC74C \uB2EC",
    className: "w-11 h-11 rounded-xl text-xl text-slate-500 dark:text-slate-300"
  }, "\u203A")), !isThisMonth && /*#__PURE__*/React.createElement("button", {
    onClick: () => {
      setYm({
        year: +today.slice(0, 4),
        month: +today.slice(5, 7)
      });
      setDay(today);
    },
    className: "w-full text-xs text-teal-600 dark:text-teal-400 min-h-[44px]"
  }, "\uC624\uB298\uB85C \u2192"), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-7 gap-1 mt-1",
    role: "grid",
    "aria-label": `${ym.year}년 ${ym.month}월 사진 달력`
  }, WEEKDAYS_KO.map((w, i) => /*#__PURE__*/React.createElement("div", {
    key: w,
    className: `text-center text-[12px] py-1 ${i === 0 ? "text-rose-400" : i === 6 ? "text-sky-400" : "text-slate-400"}`
  }, w)), weeks.flat().map((d, i) => {
    if (!d) return /*#__PURE__*/React.createElement("div", {
      key: "e" + i,
      "aria-hidden": "true"
    });
    const k = ymd(d);
    const arr = byDay.get(k) || [];
    const cover = arr[0];
    const isToday = k === today;
    const isBirth = baby.birthDate === k;
    const future = k > today;
    const age = daysOld(baby, d);
    const label = `${d.getMonth() + 1}월 ${d.getDate()}일${age != null ? ` 생후 ${age}일` : ""}${arr.length ? ` 사진 ${arr.length}장` : " 사진 없음"}`;
    return /*#__PURE__*/React.createElement("button", {
      key: k,
      role: "gridcell",
      "aria-label": label,
      "aria-selected": day === k,
      disabled: future && !arr.length,
      onClick: () => setDay(day === k ? null : k),
      className: `relative aspect-square rounded-lg overflow-hidden text-left ${cover ? "" : "bg-slate-50 dark:bg-slate-700/60"} ${day === k ? "ring-2 ring-violet-400" : isToday ? "ring-2 ring-teal-400" : ""} ${future ? "opacity-40" : ""}`
    }, cover && /*#__PURE__*/React.createElement("img", {
      src: cover.thumbUrl || cover.url,
      alt: "",
      loading: "lazy",
      className: "absolute inset-0 w-full h-full object-cover"
    }), /*#__PURE__*/React.createElement("span", {
      className: `absolute top-0.5 left-1 text-[12px] font-semibold tabular-nums ${cover ? "text-white drop-shadow" : isToday ? "text-teal-600 dark:text-teal-300" : "text-slate-500 dark:text-slate-300"}`
    }, d.getDate()), isBirth && /*#__PURE__*/React.createElement("span", {
      className: "absolute bottom-0.5 left-1 text-[12px]",
      "aria-hidden": "true"
    }, "\uD83D\uDC23"), arr.length > 1 && /*#__PURE__*/React.createElement("span", {
      className: "absolute bottom-0.5 right-1 text-[12px] bg-black/60 text-white rounded-full px-1 leading-4"
    }, arr.length));
  }))), day && /*#__PURE__*/React.createElement("div", {
    className: "space-y-2"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between px-1"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200"
  }, dayTitle, dayAge && /*#__PURE__*/React.createElement("span", {
    className: "ml-2 text-violet-500 font-semibold"
  }, "\uD83D\uDC76 ", dayAge)), /*#__PURE__*/React.createElement("span", {
    className: "text-xs text-slate-400"
  }, dayList.length, "\uC7A5")), dayList.length === 0 ? /*#__PURE__*/React.createElement(Card, {
    className: "p-6 text-center text-sm text-slate-400"
  }, "\uC774\uB0A0 \uC0AC\uC9C4\uC774 \uC5C6\uC5B4\uC694.", canUpload && day === today && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("br", null), /*#__PURE__*/React.createElement("button", {
    onClick: openUpload,
    className: "mt-2 text-teal-600 dark:text-teal-400 font-medium min-h-[44px]"
  }, "\uD83D\uDCF7 \uC624\uB298 \uD55C \uC7A5 \uB0A8\uAE30\uAE30"))) : /*#__PURE__*/React.createElement("div", {
    className: "photo-grid grid grid-cols-3 gap-2"
  }, dayList.map((p, i) => /*#__PURE__*/React.createElement(PhotoCard, {
    key: p.id,
    photo: p,
    uid: uid,
    saved: saved.has(p.id),
    onOpen: () => setDetail(i)
  })))), !day && /*#__PURE__*/React.createElement("p", {
    className: "text-center text-xs text-slate-400"
  }, "\uB0A0\uC9DC\uB97C \uB204\uB974\uBA74 \uADF8\uB0A0 \uC0AC\uC9C4\uC774 \uC544\uB798\uC5D0 \uBCF4\uC5EC\uC694"), detail != null && /*#__PURE__*/React.createElement(PhotoDetail, {
    list: dayList,
    index: detail,
    setIndex: setDetail,
    uid: uid,
    saved: saved,
    onClose: () => setDetail(null)
  }));
};
const Gallery = ({
  openUpload,
  canUpload = true,
  sub = null
}) => {
  const {
    user,
    isAdmin
  } = useAuth();
  const parent = useIsParent();
  const ready = useAlbumReady();
  const baby = useBaby();
  const [kind, setKind] = useState("all"); // 전체 | 사진 | 영상 (앨범 1차)
  const [lim, setLim] = useState(60); // 무한스크롤: 60장씩 늘려가며 로딩
  const photos = usePhotos(lim);
  /* 주소로도 연다 — #/gallery/calendar 또는 #/gallery/2026-12-09 (홈 '오늘의 한 장' 에서) */
  const calSub = sub && !/^p-/.test(sub) ? sub : null; // #/gallery/p-<id> 는 사진 바로 열기
  const [calView, setCalView] = useState(!!calSub);
  useEffect(() => {
    if (calSub) {
      setCalView(true);
      setAlbumView(false);
      setAlbum(undefined);
    }
  }, [calSub]);
  /* 🔔 알림을 누르면 #/gallery/p-<사진 id> 로 온다 → 그 사진을 바로 연다 */
  // 갤러리가 로그인·권한 확인 중에 한 번 더 그려져도 잃지 않게 바깥(deepLink)에 잡아 둔다
  const [deepId, setDeepIdState] = useState(() => deepLink.take());
  const setDeepId = v => {
    deepLink.id = null;
    setDeepIdState(v);
  };
  useEffect(() => {
    const on = () => {
      const id = deepLink.take();
      if (id) setDeepIdState(id);
    };
    on();
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const [cat, setCat] = useState("all");
  const [sort, setSort] = useState("recent");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [uploader, setUploader] = useState("all"); // 관리자 업로더별 필터
  const [detail, setDetail] = useState(null); // index
  const [showSlide, setShowSlide] = useState(false);
  // 🎂 기념일 카드의 "그동안 사진 보기" — 갤러리를 열면서(또는 이미 열려 있으면) 바로 슬라이드쇼
  useEffect(() => {
    const open = () => {
      try {
        sessionStorage.removeItem("toto-open-slide");
      } catch (e) {}
      setShowSlide(true);
    };
    try {
      if (sessionStorage.getItem("toto-open-slide")) open();
    } catch (e) {}
    window.addEventListener("toto-open-slide", open);
    return () => window.removeEventListener("toto-open-slide", open);
  }, []);
  const deepPhoto = deepId && photos ? photos.find(p => p.id === deepId) || null : null;
  useEffect(() => {
    if (deepPhoto) deepLink.id = null;
  }, [deepPhoto]); // 열었으면 다시 안 연다
  useEffect(() => {
    if (!deepId || !photos || deepPhoto) return;
    if (lim < 2000) {
      setLim(2000);
      return;
    } // 오래된 사진이면 더 불러와서 찾는다
    toast("그 사진은 볼 수 없거나 지워졌어요.", "info");
    setDeepId(null);
  }, [deepId, photos, deepPhoto, lim]);
  const [usageOpen, setUsageOpen] = useState(false); // 📦 저장 용량 (관리자·부모)
  const [favOnly, setFavOnly] = useState(false); // ⭐ 내 즐겨찾기만
  const [pendingOnly, setPendingOnly] = useState(false); // ⏳ 승인 기다리는 사진만 (관리자)
  const [grouped, setGrouped] = useState(false); // 월별 묶어보기
  const [filterOpen, setFilterOpen] = useState(false); // 조건은 접어둔다
  const [albumView, setAlbumView] = useState(false); // 앨범 목록 보기
  const [album, setAlbum] = useState(undefined); // undefined=전체, null=앨범없음, {..}=특정앨범
  const {
    saved
  } = useMySaved(user.uid);
  /* 🙈 가리기 모드 (관리자) — 여러 장을 골라 가족·관람자에게 안 보이게.
     실제로 막는 건 DB(RLS)다: 부모만(006 적용 후) 또는 나만보기(적용 전)로 바꾼다. */
  const toast = useToast();
  const [hideMode, setHideMode] = useState(false);
  const [picked, setPicked] = useState(() => new Set());
  const [hiding, setHiding] = useState(false);
  const togglePick = id => setPicked(s => {
    const n = new Set(s);
    n.has(id) ? n.delete(id) : n.add(id);
    return n;
  });
  const endHide = () => {
    setHideMode(false);
    setPicked(new Set());
  };
  const applyVis = async vis => {
    if (!picked.size) return;
    setHiding(true);
    let ok = 0;
    for (const id of picked) {
      try {
        await COL.photos().doc(id).update({
          vis
        });
        ok++;
      } catch (e) {
        toast(errMsg(e), "error");
        break;
      }
    }
    setHiding(false);
    if (ok) toast(vis === "public" ? `${ok}장을 다시 가족에게 보이게 했어요.` : `${ok}장을 가렸어요. 가족·관람자에겐 안 보여요.`, "success");
    endHide();
  };
  const hideVis = ready ? "parents" : "private";
  /* 👪 부모만 전부 고르기 — 예전엔 올릴 때 기본이 '부모만' 이라 가린 것과 섞여 있다.
     전부 고른 뒤, 계속 숨길 사진만 눌러 빼고 '다시 보이기' 를 누르면 된다. */
  const pickAllParents = async () => {
    try {
      const {
        data,
        error
      } = await sb.from("media").select("id").eq("vis", "parents").limit(5000);
      if (error) throw error;
      setPicked(new Set((data || []).map(r => r.id)));
      setLim(n => Math.max(n, 1000)); // 고른 사진이 화면에 다 보이게
      toast(`부모만 ${(data || []).length}장을 골랐어요. 계속 숨길 사진만 눌러서 빼 주세요.`, "info", {
        ms: 6000
      });
    } catch (e) {
      toast(errMsg(e), "error");
    }
  };
  /* 보기 방식은 셋 중 하나다: 기본(날짜순 목록) · 날짜별(달력) · 앨범(앨범 목록이나 그 안).
     예전에는 '앨범' 은 다른 화면으로 넘어가고 '날짜별' 은 껐다 켜는 버튼이라
     지금 무엇을 보고 있는지 한눈에 안 보였다. */
  const mode = calView ? "date" : albumView || album !== undefined ? "album" : "basic";
  const pickMode = m => {
    if (m !== mode && hideMode) endHide();
    setCalView(m === "date");
    setAlbumView(m === "album");
    setAlbum(undefined);
  };
  const cardProps = (p, i) => hideMode ? {
    picked: picked.has(p.id),
    onOpen: () => togglePick(p.id)
  } : {
    onOpen: () => setDetail(i)
  };
  const sentinel = useRef(null);
  const canMore = photos && photos.length >= lim; // 더 있을 가능성

  // 관리자용: 업로더 목록
  const uploaders = useMemo(() => {
    const m = new Map();
    (photos || []).forEach(p => {
      if (p.uploadedBy) m.set(p.uploadedBy, p.uploaderName || "이름없음");
    });
    return [...m.entries()];
  }, [photos]);

  // 바닥 근처에 닿으면 더 로딩
  useEffect(() => {
    if (!sentinel.current) return;
    const io = new IntersectionObserver(es => {
      if (es[0].isIntersecting && canMore) setLim(n => n + 60);
    }, {
      rootMargin: "300px"
    });
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, [canMore]);
  const list = useMemo(() => {
    if (!photos) return [];
    // 초음파는 임신 페이지에서 별도 관리 → 갤러리에서 제외 + 공개범위 필터
    let l = photos.filter(p => p.category !== "ultrasound" && canSeePhoto(p, user.uid, isAdmin, parent));
    if (cat !== "all") l = l.filter(p => p.category === cat);
    l = AL.filterByKind(l, kind);
    if (isAdmin && uploader !== "all") l = l.filter(p => p.uploadedBy === uploader);
    if (album !== undefined) l = l.filter(p => album ? p.albumId === album.id : !p.albumId);
    if (favOnly) l = l.filter(p => saved.has(p.id));
    if (pendingOnly) l = l.filter(p => p.vis === "pending");
    const kw = q.trim().toLowerCase();
    if (kw) {
      l = l.filter(p => (p.caption || "").toLowerCase().includes(kw) || (p.place || "").toLowerCase().includes(kw) || (p.uploaderName || "").toLowerCase().includes(kw) || (p.people || []).some(n => (n || "").toLowerCase().includes(kw)) || (p.tags || []).some(t => (t || "").toLowerCase().includes(kw)));
    }
    const dayOf = p => toDate(p.takenAt || p.createdAt);
    if (from) l = l.filter(p => {
      const d = dayOf(p);
      return d && ymd(d) >= from;
    });
    if (to) l = l.filter(p => {
      const d = dayOf(p);
      return d && ymd(d) <= to;
    });
    if (sort === "likes") l = [...l].sort((a, b) => likeCountOf(b) - likeCountOf(a));else l = [...l].sort((a, b) => toDate(b.takenAt || b.createdAt) - toDate(a.takenAt || a.createdAt));
    return l;
  }, [photos, cat, sort, q, from, to, uploader, isAdmin, parent, user.uid, album, kind, favOnly, saved, pendingOnly]);
  const pendingCount = usePendingCount(photos);
  useEffect(() => {
    if (!pendingCount) setPendingOnly(false);
  }, [pendingCount]);
  const cats = [{
    v: "all",
    l: "전체"
  }, {
    v: "baby",
    l: "아기사진"
  }, {
    v: "milestone",
    l: "성장기록"
  }];

  /* 조건을 접어두면 뭐가 걸려 있는지 잊는다. 개수를 버튼에 붙여 보여준다. */
  const activeCount = (cat !== "all" ? 1 : 0) + (from ? 1 : 0) + (to ? 1 : 0) + (sort !== "recent" ? 1 : 0) + (uploader !== "all" ? 1 : 0) + (grouped ? 1 : 0);
  const resetFilters = () => {
    setCat("all");
    setFrom("");
    setTo("");
    setSort("recent");
    setUploader("all");
    setGrouped(false);
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "tablet-gallery p-4 space-y-3 pb-safe"
  }, /*#__PURE__*/React.createElement("h1", {
    className: "sr-only"
  }, "\uC0AC\uC9C4"), /*#__PURE__*/React.createElement("div", {
    className: "view-mode grid grid-cols-3 gap-2",
    role: "group",
    "aria-label": "\uC0AC\uC9C4 \uBCF4\uAE30 \uBC29\uC2DD"
  }, [{
    v: "basic",
    l: "기본",
    a: "기본 보기"
  }, {
    v: "date",
    l: "날짜별",
    a: "날짜별 보기"
  }, {
    v: "album",
    l: "앨범",
    a: "앨범 보기"
  }].map(o => {
    const on = mode === o.v;
    return /*#__PURE__*/React.createElement("button", {
      key: o.v,
      onClick: () => pickMode(o.v),
      "aria-pressed": on,
      "aria-label": o.a,
      className: `min-h-[44px] rounded-xl text-sm font-medium border flex items-center justify-center gap-2 ${on ? "bg-teal-50 dark:bg-slate-700 border-teal-500 text-teal-700 dark:text-teal-200" : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"}`
    }, /*#__PURE__*/React.createElement("span", {
      "aria-hidden": "true",
      className: `view-check inline-flex items-center justify-center w-[18px] h-[18px] rounded border text-[12px] leading-none ${on ? "bg-teal-500 border-teal-500 text-white" : "bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-500 text-transparent"}`
    }, "\u2713"), o.l);
  })), albumView && /*#__PURE__*/React.createElement(AlbumGrid, {
    photos: photos,
    onOpen: a => {
      setAlbum(a);
      setAlbumView(false);
    }
  }), !albumView && album !== undefined && /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between bg-white dark:bg-slate-800 rounded-2xl p-3 shadow-sm"
  }, /*#__PURE__*/React.createElement("div", {
    className: "min-w-0"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200 truncate"
  }, album ? `${album.emoji} ${album.title}` : "🗂️ 앨범 없음"), /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-400"
  }, list.length, "\uC7A5")), /*#__PURE__*/React.createElement("button", {
    onClick: () => {
      setAlbum(undefined);
      setAlbumView(true);
    },
    className: "text-xs text-teal-600 dark:text-teal-400 whitespace-nowrap min-h-[44px] px-2 -mr-2"
  }, "\u2190 \uC568\uBC94 \uBAA9\uB85D")), !albumView && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls + " flex-1",
    value: q,
    onChange: e => setQ(e.target.value),
    placeholder: "\uD83D\uDD0D \uC0AC\uB78C\xB7\uC7A5\uC18C\xB7\uC124\uBA85 \uAC80\uC0C9",
    "aria-label": "\uC0AC\uC9C4 \uAC80\uC0C9"
  }), /*#__PURE__*/React.createElement("button", {
    onClick: () => setFilterOpen(v => !v),
    "aria-expanded": filterOpen,
    "aria-label": `필터${activeCount ? ` (${activeCount}개 적용됨)` : ""}`,
    className: `whitespace-nowrap px-3.5 rounded-xl text-sm font-medium border ${activeCount ? "bg-teal-500 border-teal-500 text-white" : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"}`
  }, "\uD544\uD130", activeCount ? ` ${activeCount}` : "")), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => setFavOnly(v => !v),
    "aria-pressed": favOnly,
    "aria-label": "\uC990\uACA8\uCC3E\uAE30\uB9CC \uBCF4\uAE30",
    className: `flex-1 min-h-[44px] rounded-xl text-sm font-medium border ${favOnly ? "bg-amber-400 border-amber-400 text-white" : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"}`
  }, "\u2B50 \uC990\uACA8\uCC3E\uAE30"), /*#__PURE__*/React.createElement("button", {
    onClick: () => setShowSlide(true),
    "aria-label": "\uC2AC\uB77C\uC774\uB4DC\uC1FC \uC2DC\uC791",
    className: "flex-1 min-h-[44px] rounded-xl bg-violet-400 text-white text-sm font-medium"
  }, "\u25B6 \uC2AC\uB77C\uC774\uB4DC\uC1FC")), ready && /*#__PURE__*/React.createElement("div", {
    className: "kind-filter grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-700 rounded-xl p-1",
    role: "tablist",
    "aria-label": "\uC0AC\uC9C4\xB7\uC601\uC0C1 \uBCF4\uAE30"
  }, [{
    v: "all",
    l: "전체"
  }, {
    v: "image",
    l: "사진"
  }, {
    v: "video",
    l: "영상"
  }].map(o => /*#__PURE__*/React.createElement("button", {
    key: o.v,
    role: "tab",
    "aria-selected": kind === o.v,
    onClick: () => setKind(o.v),
    className: `min-h-[44px] rounded-lg text-sm font-medium ${kind === o.v ? "bg-white dark:bg-slate-800 text-teal-600 shadow-sm" : "text-slate-500 dark:text-slate-300"}`
  }, o.l))), pendingCount > 0 && /*#__PURE__*/React.createElement("button", {
    onClick: () => setPendingOnly(v => !v),
    "aria-pressed": pendingOnly,
    className: `pending-banner w-full min-h-[44px] rounded-xl px-3 text-sm font-medium text-left border ${pendingOnly ? "bg-amber-400 border-amber-400 text-white" : "bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200"}`
  }, pendingOnly ? `⏳ 승인 기다리는 사진 ${pendingCount}장만 보는 중 · 전체 보기` : `⏳ 가족이 올린 사진 ${pendingCount}장이 승인을 기다려요 · 보기`), parent && !calView && /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => setUsageOpen(true),
    "aria-label": "\uC800\uC7A5 \uC6A9\uB7C9 \uBCF4\uAE30",
    className: "flex-1 min-h-[44px] rounded-xl text-sm font-medium border bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
  }, "\uD83D\uDCE6 \uC800\uC7A5 \uC6A9\uB7C9"), isAdmin && /*#__PURE__*/React.createElement("button", {
    onClick: () => hideMode ? endHide() : setHideMode(true),
    "aria-pressed": hideMode,
    "aria-label": hideMode ? "가리기 끝내기" : "사진 가리기 (가족·관람자에게 숨기기)",
    className: `flex-1 min-h-[44px] rounded-xl text-sm font-medium border ${hideMode ? "bg-rose-500 border-rose-500 text-white" : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"}`
  }, hideMode ? "🙈 가리기 끝" : "🙈 사진 가리기")), hideMode && /*#__PURE__*/React.createElement("div", {
    className: "hide-bar sticky top-2 z-20 rounded-2xl bg-rose-50 dark:bg-slate-800 border border-rose-200 dark:border-rose-900 p-3 space-y-2 shadow-sm",
    role: "region",
    "aria-label": "\uC0AC\uC9C4 \uAC00\uB9AC\uAE30"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-rose-700 dark:text-rose-300"
  }, "\uAC00\uB9B4 \uC0AC\uC9C4\uC744 \uB20C\uB7EC \uACE0\uB974\uC138\uC694 \xB7 ", /*#__PURE__*/React.createElement("b", null, picked.size, "\uC7A5"), " \uACE0\uB984", /*#__PURE__*/React.createElement("br", null), /*#__PURE__*/React.createElement("span", {
    className: "text-[12px] text-slate-500 dark:text-slate-400"
  }, ready ? "가리면 👪 부모만 볼 수 있어요." : "가리면 🔒 관리자와 올린 사람만 볼 수 있어요. (DB 006 적용 후엔 '부모만')")), ready && /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    className: "w-full text-sm",
    disabled: hiding,
    onClick: pickAllParents
  }, "\uD83D\uDC6A \uBD80\uBAA8\uB9CC \uC0AC\uC9C4 \uC804\uBD80 \uACE0\uB974\uAE30 (\uAC00\uB9B0 \uAC83\uB9CC \uBE7C\uACE0 \uD480 \uB54C)"), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2"
  }, /*#__PURE__*/React.createElement(Btn, {
    variant: "danger",
    className: "flex-1",
    disabled: !picked.size || hiding,
    onClick: () => applyVis(hideVis)
  }, "\uD83D\uDE48 ", picked.size, "\uC7A5 \uAC00\uB9AC\uAE30"), /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    className: "flex-1",
    disabled: !picked.size || hiding,
    onClick: () => applyVis("public")
  }, "\uD83D\uDC68\u200D\uD83D\uDC69\u200D\uD83D\uDC67 \uB2E4\uC2DC \uBCF4\uC774\uAE30"))), calView && photos && /*#__PURE__*/React.createElement(PhotoCalendar, {
    photos: list,
    uid: user.uid,
    saved: saved,
    initialDay: sub,
    canMore: canMore,
    onNeedMore: () => setLim(n => n + 60),
    canUpload: canUpload,
    openUpload: openUpload
  }), calView && !photos && /*#__PURE__*/React.createElement(Spinner, null), !calView && filterOpen && /*#__PURE__*/React.createElement(Card, {
    className: "p-3 space-y-3 fade-in"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex gap-1.5 overflow-x-auto no-scrollbar",
    role: "tablist",
    "aria-label": "\uCE74\uD14C\uACE0\uB9AC \uD544\uD130"
  }, cats.map(c => /*#__PURE__*/React.createElement("button", {
    key: c.v,
    role: "tab",
    "aria-selected": cat === c.v,
    onClick: () => setCat(c.v),
    className: `whitespace-nowrap px-3 py-2 rounded-full text-[12px] font-medium ${cat === c.v ? "bg-teal-500 text-white" : "bg-white dark:bg-slate-700 text-slate-500 dark:text-slate-300 border border-slate-200 dark:border-slate-600"}`
  }, c.l))), /*#__PURE__*/React.createElement("div", {
    className: "flex items-center gap-2"
  }, /*#__PURE__*/React.createElement("input", {
    type: "date",
    className: inputCls + " py-2 text-sm",
    value: from,
    onChange: e => setFrom(e.target.value),
    "aria-label": "\uC2DC\uC791 \uB0A0\uC9DC"
  }), /*#__PURE__*/React.createElement("span", {
    className: "text-slate-400"
  }, "~"), /*#__PURE__*/React.createElement("input", {
    type: "date",
    className: inputCls + " py-2 text-sm",
    value: to,
    onChange: e => setTo(e.target.value),
    "aria-label": "\uB05D \uB0A0\uC9DC"
  })), isAdmin && uploaders.length > 0 && /*#__PURE__*/React.createElement("select", {
    value: uploader,
    onChange: e => setUploader(e.target.value),
    "aria-label": "\uC5C5\uB85C\uB354\uBCC4 \uBCF4\uAE30",
    className: inputCls + " py-2 text-sm"
  }, /*#__PURE__*/React.createElement("option", {
    value: "all"
  }, "\uD83D\uDC65 \uC804\uCCB4 \uC5C5\uB85C\uB354"), uploaders.map(([uid, nm]) => /*#__PURE__*/React.createElement("option", {
    key: uid,
    value: uid
  }, nm))), /*#__PURE__*/React.createElement("div", {
    className: "flex items-center gap-2"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => setSort(sort === "recent" ? "likes" : "recent"),
    className: "flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-200 text-sm font-medium"
  }, sort === "recent" ? "최신순 ↓" : "좋아요순 ❤️"), /*#__PURE__*/React.createElement("button", {
    onClick: () => setGrouped(g => !g),
    className: "flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-200 text-sm font-medium"
  }, grouped ? "전체 보기" : "📅 월별 보기")), (activeCount > 0 || q) && /*#__PURE__*/React.createElement("button", {
    onClick: () => {
      resetFilters();
      setQ("");
    },
    className: "w-full py-2.5 rounded-xl text-sm text-slate-500 dark:text-slate-300"
  }, "\uC870\uAC74 \uBAA8\uB450 \uC9C0\uC6B0\uAE30")), calView ? null : !photos ? /*#__PURE__*/React.createElement(Spinner, null) : list.length === 0 ? /*#__PURE__*/React.createElement(Card, {
    className: "p-8 text-center text-sm text-slate-400"
  }, favOnly ? /*#__PURE__*/React.createElement(React.Fragment, null, "\uC990\uACA8\uCC3E\uAE30\uD55C \uC0AC\uC9C4\uC774 \uC5C6\uC5B4\uC694.", /*#__PURE__*/React.createElement("br", null), "\uC0AC\uC9C4 \uC624\uB978\uCABD \uC544\uB798 \u2606 \uB97C \uB204\uB974\uBA74 \uC5EC\uAE30 \uBAA8\uC5EC\uC694.") : q || from || to ? "검색 결과가 없어요." : /*#__PURE__*/React.createElement(React.Fragment, null, "\uC544\uC9C1 \uC0AC\uC9C4\uC774 \uC5C6\uC5B4\uC694.", /*#__PURE__*/React.createElement("br", null), canUpload ? "아래 + 버튼으로 추가해보세요." : "가족이 올린 사진이 여기에 보여요.")) : /*#__PURE__*/React.createElement(React.Fragment, null, grouped ? (() => {
    const g = [];
    let cur = null;
    list.forEach((p, i) => {
      const d = toDate(p.takenAt || p.createdAt);
      const key = d ? `${d.getFullYear()}년 ${d.getMonth() + 1}월` : "날짜 없음";
      if (!cur || cur.key !== key) {
        cur = {
          key,
          items: []
        };
        g.push(cur);
      }
      cur.items.push({
        p,
        i
      });
    });
    return g.map(grp => /*#__PURE__*/React.createElement("div", {
      key: grp.key,
      className: "mb-3"
    }, /*#__PURE__*/React.createElement("p", {
      className: "text-sm font-bold text-slate-600 dark:text-slate-300 mb-1.5 px-1"
    }, grp.key, " ", /*#__PURE__*/React.createElement("span", {
      className: "text-xs font-normal text-slate-400"
    }, "(", grp.items.length, ")")), /*#__PURE__*/React.createElement("div", {
      className: "photo-grid grid grid-cols-3 gap-2"
    }, grp.items.map(({
      p,
      i
    }) => /*#__PURE__*/React.createElement(PhotoCard, _extends({
      key: p.id,
      photo: p,
      uid: user.uid,
      saved: saved.has(p.id)
    }, cardProps(p, i)))))));
  })() : sort === "likes" ? /*#__PURE__*/React.createElement("div", {
    className: "photo-grid grid grid-cols-3 gap-2"
  }, list.map((p, i) => /*#__PURE__*/React.createElement(PhotoCard, _extends({
    key: p.id,
    photo: p,
    uid: user.uid,
    saved: saved.has(p.id)
  }, cardProps(p, i))))) : (/* 기본: 촬영일별 묶음 — "12월 9일 (수) · 생후 2일" */
  daySections(list).map(sec => /*#__PURE__*/React.createElement("section", {
    key: sec.key || "none",
    className: "day-section mb-3",
    "aria-label": dayTitle(baby, sec.key)
  }, /*#__PURE__*/React.createElement("h2", {
    className: "day-head text-sm font-bold text-slate-600 dark:text-slate-300 mb-1.5 px-1"
  }, dayTitle(baby, sec.key), " ", /*#__PURE__*/React.createElement("span", {
    className: "text-xs font-normal text-slate-400"
  }, sec.items.length)), /*#__PURE__*/React.createElement("div", {
    className: "photo-grid grid grid-cols-3 gap-2"
  }, sec.items.map(({
    p,
    i
  }) => /*#__PURE__*/React.createElement(PhotoCard, _extends({
    key: p.id,
    photo: p,
    uid: user.uid,
    saved: saved.has(p.id)
  }, cardProps(p, i)))))))), /*#__PURE__*/React.createElement("div", {
    ref: sentinel,
    className: "h-8 flex items-center justify-center"
  }, canMore && /*#__PURE__*/React.createElement("span", {
    className: "text-xs text-slate-400"
  }, "\uB354 \uBD88\uB7EC\uC624\uB294 \uC911\u2026")))), canUpload && /*#__PURE__*/React.createElement("button", {
    onClick: openUpload,
    "aria-label": "\uC0AC\uC9C4 \uC5C5\uB85C\uB4DC",
    className: "gallery-add fixed bottom-24 right-1/2 translate-x-[195px] sm:right-[calc(50%-215px)] w-14 h-14 rounded-full bg-teal-500 text-white text-3xl shadow-lg flex items-center justify-center active:scale-95 z-20"
  }, "+"), detail != null && /*#__PURE__*/React.createElement(PhotoDetail, {
    list: list,
    index: detail,
    setIndex: setDetail,
    uid: user.uid,
    saved: saved,
    onClose: () => setDetail(null)
  }), deepPhoto && detail == null && /*#__PURE__*/React.createElement(PhotoDetail, {
    list: [deepPhoto],
    index: 0,
    setIndex: () => {},
    uid: user.uid,
    saved: saved,
    onClose: () => setDeepId(null)
  }), showSlide && /*#__PURE__*/React.createElement(Slideshow, {
    photos: (album !== undefined ? list : photos).filter(p => p.vis !== "pending"),
    onClose: () => setShowSlide(false)
  }), usageOpen && /*#__PURE__*/React.createElement(StorageUsageModal, {
    open: usageOpen,
    onClose: () => setUsageOpen(false)
  }));
};

/* ========================================================================
   20-b. 슬라이드쇼 · 디지털 액자 (가로모드 최적화)
   ------------------------------------------------------------------------
   · 레터박스를 같은 사진의 블러 확대본으로 채워 세로 사진도 가로 화면에서
     자연스럽게 보이도록 함 (사진은 크롭하지 않음)
   · 유리 컨트롤 바: 이전 / 재생·정지 / 다음 / 좋아요 / 원본 저장 /
     액자 모드 / 설정
   · Wake Lock 으로 재생 중 화면이 꺼지지 않게 하고, 앱을 나갔다 오면 재획득
   ======================================================================== */
const SS_SEC = [3, 5, 7, 10, 15, 30];
const SS_ORDER = [{
  v: "recent",
  l: "최신순"
}, {
  v: "old",
  l: "오래된순"
}, {
  v: "random",
  l: "랜덤"
}];
const ssGet = (k, d) => {
  try {
    const v = localStorage.getItem(k);
    return v == null ? d : JSON.parse(v);
  } catch (e) {
    return d;
  }
};
const ssSet = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch (e) {}
};
const SL = window.TotoCore.Slides;
const Slideshow = ({
  photos,
  onClose
}) => {
  const {
    user,
    isAdmin
  } = useAuth();
  const toast = useToast();
  const baby = useBaby();
  const desk = useDesk();
  const parent = useIsParent();
  // 고르기 설정 — 기간 · 함께한 사람 · 사진만/영상 포함 (이 기기에 기억)
  const [opts, setOpts] = useState(() => SL.readSlideOpts(ssGet("toto-ss-filter", null)));
  const setOpt = patch => setOpts(o => {
    const n = {
      ...o,
      ...patch
    };
    ssSet("toto-ss-filter", n);
    return n;
  });
  const [muted, setMuted] = useState(true);
  const [sec, setSec] = useState(() => ssGet("toto-ss-sec", 7));
  const [order, setOrder] = useState(() => ssGet("toto-ss-order", "recent"));
  const [fit, setFit] = useState(() => ssGet("toto-ss-fit", "contain"));
  const [frame, setFrame] = useState(false);
  const [panel, setPanel] = useState(false);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [prog, setProg] = useState(0);
  const [ui, setUi] = useState(true);
  const [busy, setBusy] = useState(false);
  const rootRef = useRef(null);
  const hideT = useRef(null);
  const wakeRef = useRef(null);

  // 전체공개 사진만 (초음파/나만보기 제외) → 고르기 설정(기간·사람·영상)
  const base = useMemo(() => (photos || []).filter(p => !isPrivate(p) && p.category !== "ultrasound" && p.url), [photos]);
  const people = useMemo(() => SL.peopleIn(base), [base]);
  const picked = useMemo(() => SL.filterSlides(base, opts), [base, opts]);
  const deck = useMemo(() => {
    let l = [...picked].sort((a, b) => toDate(b.takenAt || b.createdAt) - toDate(a.takenAt || a.createdAt));
    if (order === "old") l.reverse();else if (order === "random") {
      for (let i = l.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [l[i], l[j]] = [l[j], l[i]];
      }
    }
    return l.slice(0, 200);
  }, [picked, order]);
  useEffect(() => {
    if (idx >= deck.length && deck.length) setIdx(0);
  }, [deck.length, idx]);
  const cur = deck[idx];

  /* 영상 — 부모는 원본을 받아 소리 없이 재생하고, 끝나면 다음으로 넘어간다.
     원본을 못 받으면(초대 가족·데스크탑 꺼짐) 첫 장면을 사진처럼 보여 준다. */
  const curIsVideo = !!cur && SL.isVideoItem(cur);
  const [vsrc, setVsrc] = useState(null);
  useEffect(() => {
    setVsrc(null);
    if (!cur || !curIsVideo || !parent || !cur.storagePath) return;
    let alive = true,
      objUrl = null;
    (async () => {
      try {
        if (isDeskPath(cur.storagePath)) {
          const su = desk.client ? await desk.client.streamUrl(deskKey(cur.storagePath)) : null;
          if (su) {
            if (alive) setVsrc(su);
            return;
          }
          const {
            blob,
            original
          } = await fetchOriginalBlob(cur, desk);
          if (!original) return;
          objUrl = URL.createObjectURL(blob);
          if (alive) setVsrc(objUrl);
        } else {
          const u = await signOne(cur.storagePath);
          if (alive && u) setVsrc(u);
        }
      } catch (e) {/* 첫 장면만 보여 준다 */}
    })();
    return () => {
      alive = false;
      if (objUrl) {
        try {
          URL.revokeObjectURL(objUrl);
        } catch (e) {}
      }
    };
  }, [cur && cur.id, curIsVideo, parent, desk.client]);
  const playingVideo = curIsVideo && !!vsrc;

  // 그날 나이 (출생 전이면 D-, 출생 후면 "생후 N일" — 갤러리 카드와 같은 글자)
  const ddayOf = when => ageTag(baby, when);
  const dotDate = v => {
    const d = toDate(v);
    return d ? `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}` : "";
  };
  const go = useCallback(d => {
    setIdx(i => (i + d + deck.length) % deck.length);
    setProg(0);
  }, [deck.length]);

  // 자동 전환 + 진행 게이지
  useEffect(() => {
    if (!playing || deck.length <= 1 || playingVideo) return;
    const t0 = Date.now();
    const tick = setInterval(() => setProg(Math.min(1, (Date.now() - t0) / (sec * 1000))), 100);
    const next = setTimeout(() => go(1), sec * 1000);
    return () => {
      clearInterval(tick);
      clearTimeout(next);
    };
  }, [idx, playing, deck.length, sec, go, playingVideo]);

  // 다음 사진 미리 받아두기 (전환 시 흰 화면 방지)
  useEffect(() => {
    [1, 2, 3].forEach(d => {
      const p = deck[(idx + d) % (deck.length || 1)];
      if (p && p.url) {
        const im = new Image();
        im.src = p.url;
      }
    });
  }, [idx, deck]);

  // Wake Lock + 전체화면 + 키보드
  useEffect(() => {
    let cancelled = false;
    const acquire = async () => {
      if (!("wakeLock" in navigator) || document.visibilityState !== "visible") return;
      try {
        const l = await navigator.wakeLock.request("screen");
        if (cancelled) {
          l.release().catch(() => {});
          return;
        }
        wakeRef.current = l;
        l.addEventListener && l.addEventListener("release", () => {
          wakeRef.current = null;
        });
      } catch (e) {
        wakeRef.current = null;
      }
    };
    acquire();
    const onVis = () => {
      if (document.visibilityState === "visible" && !wakeRef.current) acquire();
    };
    document.addEventListener("visibilitychange", onVis);
    const el = rootRef.current;
    try {
      if (el && el.requestFullscreen) el.requestFullscreen().catch(() => {});else if (el && el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    } catch (e) {}
    const onKey = e => {
      if (e.key === "Escape") onClose();else if (e.key === "ArrowRight") go(1);else if (e.key === "ArrowLeft") go(-1);else if (e.key === " ") {
        e.preventDefault();
        setPlaying(p => !p);
      } else if (e.key.toLowerCase() === "f") setFrame(f => !f);
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      cancelled = true;
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onVis);
      document.body.style.overflow = "";
      const l = wakeRef.current;
      wakeRef.current = null;
      if (l) l.release().catch(() => {});
      try {
        if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});else if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen();
      } catch (e) {}
    };
  }, [go, onClose]);

  /* 메뉴 자동 숨김 — 재생 중에는 손대지 않으면 2.5초 뒤 숨긴다 (사진이 바뀌어도 다시 나오지 않는다).
     화면을 누르면 다시 나온다. 일시정지했거나 설정 창이 열려 있으면 계속 보인다. */
  const poke = useCallback(() => {
    setUi(true);
    clearTimeout(hideT.current);
    if (playing && !panel) hideT.current = setTimeout(() => setUi(false), frame ? 2000 : 2500);
  }, [frame, playing, panel]);
  useEffect(() => {
    poke();
    return () => clearTimeout(hideT.current);
  }, [poke]);
  const save = (k, v, setter) => {
    setter(v);
    ssSet(k, v);
  };
  const download = async () => {
    if (!cur) return;
    setBusy(true);
    try {
      const ext = ((cur.storagePath || "x.jpg").split(".").pop() || "jpg").split("?")[0];
      const name = `${baby.name || "photo"}_${dotDate(cur.takenAt || cur.createdAt).replace(/\./g, "")}_${String(cur.id).slice(0, 6)}.${ext}`;
      try {
        // 원본 (데스크탑에 있으면 거기서, 꺼져 있으면 미리보기)
        const {
          blob,
          original
        } = await fetchOriginalBlob(cur, desk);
        if (!original && isDeskPath(cur.storagePath)) toast("데스크탑에서 원본을 못 받아 미리보기로 저장했어요.", "error");
        if (saveBlob(blob, name) === "file") toast("원본을 저장했어요 ⬇️", "success");
      } catch (e) {
        if (!cur.url) throw e;
        window.open(cur.url, "_blank");
        toast("새 탭에서 사진을 길게 눌러 저장해주세요.");
      }
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const like = async () => {
    if (!cur) return;
    try {
      await toggleLike(cur, user.uid);
    } catch (e) {
      toast(errMsg(e), "error");
    }
  };
  if (!photos) {
    return /*#__PURE__*/React.createElement(Portal, null, /*#__PURE__*/React.createElement("div", {
      className: "ss-root"
    }, /*#__PURE__*/React.createElement("div", {
      className: "ss-empty"
    }, /*#__PURE__*/React.createElement(Spinner, null))));
  }
  if (base.length === 0) {
    return /*#__PURE__*/React.createElement(Portal, null, /*#__PURE__*/React.createElement("div", {
      className: "ss-root"
    }, /*#__PURE__*/React.createElement("div", {
      className: "ss-empty"
    }, /*#__PURE__*/React.createElement("p", null, "\uD45C\uC2DC\uD560 \uC804\uCCB4\uACF5\uAC1C \uC0AC\uC9C4\uC774 \uC5C6\uC5B4\uC694."), /*#__PURE__*/React.createElement(Btn, {
      variant: "ghost",
      onClick: onClose
    }, "\uB2EB\uAE30"))));
  }
  const filterPanel = /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "ss-row"
  }, /*#__PURE__*/React.createElement("div", {
    className: "ss-lb"
  }, "\uAE30\uAC04"), /*#__PURE__*/React.createElement("div", {
    className: "ss-chips"
  }, SL.SLIDE_RANGES.map(r => /*#__PURE__*/React.createElement("button", {
    key: r.v,
    className: `ss-chip${opts.range === r.v ? " sel" : ""}`,
    "aria-pressed": opts.range === r.v,
    onClick: () => {
      setOpt({
        range: r.v
      });
      setIdx(0);
    }
  }, r.l))), opts.range === "custom" && /*#__PURE__*/React.createElement("div", {
    className: "ss-dates"
  }, /*#__PURE__*/React.createElement("input", {
    type: "date",
    value: opts.from || "",
    "aria-label": "\uC2DC\uC791 \uB0A0\uC9DC",
    onChange: e => {
      setOpt({
        from: e.target.value || null
      });
      setIdx(0);
    }
  }), /*#__PURE__*/React.createElement("span", null, "~"), /*#__PURE__*/React.createElement("input", {
    type: "date",
    value: opts.to || "",
    "aria-label": "\uB05D \uB0A0\uC9DC",
    onChange: e => {
      setOpt({
        to: e.target.value || null
      });
      setIdx(0);
    }
  }))), people.length > 0 && /*#__PURE__*/React.createElement("div", {
    className: "ss-row"
  }, /*#__PURE__*/React.createElement("div", {
    className: "ss-lb"
  }, "\uD568\uAED8\uD55C \uC0AC\uB78C (\uC5EC\uB7EC \uBA85 \uACE0\uB974\uBA74 \uADF8\uC911 \uD55C \uBA85\uC774\uB77C\uB3C4 \uB098\uC628 \uC0AC\uC9C4)"), /*#__PURE__*/React.createElement("div", {
    className: "ss-chips"
  }, /*#__PURE__*/React.createElement("button", {
    className: `ss-chip${!(opts.people || []).length ? " sel" : ""}`,
    "aria-pressed": !(opts.people || []).length,
    onClick: () => {
      setOpt({
        people: []
      });
      setIdx(0);
    }
  }, "\uBAA8\uB450"), people.map(who => {
    const on = (opts.people || []).includes(who);
    return /*#__PURE__*/React.createElement("button", {
      key: who,
      className: `ss-chip${on ? " sel" : ""}`,
      "aria-pressed": on,
      onClick: () => {
        setOpt({
          people: on ? opts.people.filter(x => x !== who) : [...(opts.people || []), who]
        });
        setIdx(0);
      }
    }, who);
  }))), /*#__PURE__*/React.createElement("div", {
    className: "ss-row"
  }, /*#__PURE__*/React.createElement("div", {
    className: "ss-lb"
  }, "\uBCF4\uAE30"), /*#__PURE__*/React.createElement("div", {
    className: "ss-chips"
  }, [{
    v: "photo",
    l: "사진만"
  }, {
    v: "all",
    l: "동영상 포함"
  }].map(o => /*#__PURE__*/React.createElement("button", {
    key: o.v,
    className: `ss-chip${opts.kind === o.v ? " sel" : ""}`,
    "aria-pressed": opts.kind === o.v,
    onClick: () => {
      setOpt({
        kind: o.v
      });
      setIdx(0);
    }
  }, o.l)))));
  if (deck.length === 0 || !cur) {
    return /*#__PURE__*/React.createElement(Portal, null, /*#__PURE__*/React.createElement("div", {
      className: "ss-root",
      role: "dialog",
      "aria-modal": "true",
      "aria-label": "\uC2AC\uB77C\uC774\uB4DC\uC1FC"
    }, /*#__PURE__*/React.createElement("button", {
      className: "ss-close",
      onClick: onClose,
      "aria-label": "\uC2AC\uB77C\uC774\uB4DC\uC1FC \uB2EB\uAE30"
    }, /*#__PURE__*/React.createElement("svg", {
      viewBox: "0 0 24 24"
    }, /*#__PURE__*/React.createElement("path", {
      d: "M6 6l12 12M18 6L6 18"
    }))), /*#__PURE__*/React.createElement("div", {
      className: "ss-panel ss-panel-center"
    }, /*#__PURE__*/React.createElement("h4", null, "\uACE0\uB978 \uC870\uAC74\uC5D0 \uB9DE\uB294 \uC0AC\uC9C4\uC774 \uC5C6\uC5B4\uC694"), filterPanel, /*#__PURE__*/React.createElement("button", {
      className: "ss-chip",
      onClick: () => {
        setOpt({
          ...SL.DEFAULT_SLIDE_OPTS
        });
        setIdx(0);
      }
    }, "\uC870\uAC74 \uBAA8\uB450 \uD480\uAE30"))));
  }
  const liked = isLikedBy(cur, user.uid);
  const RING = 97.4;
  const uiCls = ui ? "ss-ui" : "ss-ui ss-hide";
  return /*#__PURE__*/React.createElement(Portal, null, /*#__PURE__*/React.createElement("div", {
    ref: rootRef,
    className: "ss-root",
    role: "dialog",
    "aria-modal": "true",
    "aria-label": "\uC2AC\uB77C\uC774\uB4DC\uC1FC",
    onMouseMove: poke,
    onTouchStart: poke,
    onClick: poke
  }, /*#__PURE__*/React.createElement("div", {
    className: "ss-backdrop",
    style: {
      backgroundImage: `url("${cur.url}")`
    }
  }), /*#__PURE__*/React.createElement("div", {
    className: "ss-vignette"
  }), /*#__PURE__*/React.createElement("div", {
    className: "ss-photowrap"
  }, playingVideo ? /*#__PURE__*/React.createElement("video", {
    key: cur.id,
    src: vsrc,
    poster: cur.url,
    autoPlay: true,
    muted: muted,
    playsInline: true,
    onEnded: () => {
      if (playing) go(1);
    },
    className: `ss-photo ss-enter${fit === "cover" ? " ss-fill" : ""}`,
    "aria-label": cur.caption || "영상"
  }) : /*#__PURE__*/React.createElement("img", {
    key: cur.id,
    src: cur.url,
    alt: cur.caption || "사진",
    className: `ss-photo ss-enter${fit === "cover" ? " ss-fill" : ""}`
  })), /*#__PURE__*/React.createElement("div", {
    className: `ss-meta${ui ? "" : " low"}`
  }, cur.caption && /*#__PURE__*/React.createElement("p", {
    className: "ss-cap"
  }, cur.caption), /*#__PURE__*/React.createElement("div", {
    className: "ss-sub"
  }, ddayOf(cur.takenAt || cur.createdAt) && /*#__PURE__*/React.createElement("span", {
    className: "ss-dday"
  }, ddayOf(cur.takenAt || cur.createdAt)), /*#__PURE__*/React.createElement("span", null, dotDate(cur.takenAt || cur.createdAt)), cur.uploaderName && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("span", null, "\xB7"), /*#__PURE__*/React.createElement("span", null, cur.uploaderName)), curIsVideo && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("span", null, "\xB7"), /*#__PURE__*/React.createElement("span", null, "\uD83C\uDFAC \uC601\uC0C1")))), /*#__PURE__*/React.createElement("div", {
    className: uiCls,
    "aria-hidden": !ui
  }, /*#__PURE__*/React.createElement("button", {
    className: "ss-close",
    onClick: onClose,
    "aria-label": "\uC2AC\uB77C\uC774\uB4DC\uC1FC \uB2EB\uAE30"
  }, /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 24 24"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M6 6l12 12M18 6L6 18"
  }))), !frame && /*#__PURE__*/React.createElement("div", {
    className: "ss-counter"
  }, /*#__PURE__*/React.createElement("span", {
    className: "ss-count"
  }, idx + 1, " / ", deck.length), /*#__PURE__*/React.createElement("svg", {
    className: "ss-ring",
    viewBox: "0 0 36 36"
  }, /*#__PURE__*/React.createElement("circle", {
    className: "bg",
    cx: "18",
    cy: "18",
    r: "15.5"
  }), /*#__PURE__*/React.createElement("circle", {
    className: "fg",
    cx: "18",
    cy: "18",
    r: "15.5",
    strokeDasharray: RING,
    strokeDashoffset: RING * (1 - prog)
  }))), !frame && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("button", {
    className: "ss-side l",
    onClick: e => {
      e.stopPropagation();
      go(-1);
    },
    "aria-label": "\uC774\uC804 \uC0AC\uC9C4"
  }, /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 24 24"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M15 18l-6-6 6-6"
  }))), /*#__PURE__*/React.createElement("button", {
    className: "ss-side r",
    onClick: e => {
      e.stopPropagation();
      go(1);
    },
    "aria-label": "\uB2E4\uC74C \uC0AC\uC9C4"
  }, /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 24 24"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M9 18l6-6-6-6"
  }))), /*#__PURE__*/React.createElement("div", {
    className: "ss-strip"
  }, deck.slice(0, 24).map((p, i) => /*#__PURE__*/React.createElement("img", {
    key: p.id,
    src: p.thumbUrl || p.url,
    alt: "",
    className: `ss-thumb${i === idx ? " cur" : ""}`,
    onClick: e => {
      e.stopPropagation();
      setIdx(i);
      setProg(0);
    }
  })))), /*#__PURE__*/React.createElement("div", {
    className: "ss-bar",
    onClick: e => e.stopPropagation()
  }, /*#__PURE__*/React.createElement("button", {
    className: "ss-btn",
    onClick: () => go(-1),
    "aria-label": "\uC774\uC804"
  }, /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 24 24"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M19 20L9 12l10-8zM5 19V5"
  }))), /*#__PURE__*/React.createElement("button", {
    className: "ss-btn play",
    onClick: () => setPlaying(p => !p),
    "aria-label": playing ? "일시정지" : "재생"
  }, playing ? /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 24 24"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M9 5.5h2.2v13H9zM12.8 5.5H15v13h-2.2z"
  })) : /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 24 24"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M8 5.2l11 6.8-11 6.8z"
  }))), /*#__PURE__*/React.createElement("button", {
    className: "ss-btn",
    onClick: () => go(1),
    "aria-label": "\uB2E4\uC74C"
  }, /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 24 24"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M5 4l10 8-10 8zM19 5v14"
  }))), playingVideo && /*#__PURE__*/React.createElement("button", {
    className: "ss-btn",
    onClick: () => setMuted(m => !m),
    "aria-label": muted ? "소리 켜기" : "소리 끄기"
  }, muted ? /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 24 24"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M11 5L6 9H2v6h4l5 4zM23 9l-6 6M17 9l6 6"
  })) : /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 24 24"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M11 5L6 9H2v6h4l5 4zM15.5 8.5a5 5 0 010 7M19 5a10 10 0 010 14"
  }))), /*#__PURE__*/React.createElement("span", {
    className: "ss-sep"
  }), /*#__PURE__*/React.createElement("button", {
    className: `ss-btn${liked ? " on" : ""}`,
    onClick: like,
    "aria-label": liked ? "좋아요 취소" : "좋아요"
  }, /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 24 24"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 00-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 000-7.8z"
  }))), /*#__PURE__*/React.createElement("button", {
    className: "ss-btn",
    onClick: download,
    disabled: busy,
    "aria-label": "\uC6D0\uBCF8 \uC800\uC7A5"
  }, /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 24 24"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"
  }))), /*#__PURE__*/React.createElement("span", {
    className: "ss-sep"
  }), /*#__PURE__*/React.createElement("button", {
    className: `ss-btn${frame ? " act" : ""}`,
    onClick: () => {
      setFrame(f => !f);
      setPanel(false);
    },
    "aria-label": "\uC561\uC790 \uBAA8\uB4DC"
  }, /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 24 24"
  }, /*#__PURE__*/React.createElement("rect", {
    x: "3",
    y: "3",
    width: "18",
    height: "18",
    rx: "2"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M3 15l5-5 4 4 3-3 6 6"
  }))), !frame && /*#__PURE__*/React.createElement("button", {
    className: "ss-btn",
    onClick: () => setPanel(s => !s),
    "aria-label": "\uC124\uC815"
  }, /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 24 24"
  }, /*#__PURE__*/React.createElement("circle", {
    cx: "12",
    cy: "12",
    r: "3"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09A1.65 1.65 0 008 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H2a2 2 0 110-4h.09A1.65 1.65 0 004.6 8a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06A1.65 1.65 0 009 3.68 1.65 1.65 0 0010 2.17V2a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06A1.65 1.65 0 0019.4 8c.14.36.4.66.74.85H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z"
  })))), panel && !frame && /*#__PURE__*/React.createElement("div", {
    className: "ss-panel",
    onClick: e => e.stopPropagation()
  }, /*#__PURE__*/React.createElement("h4", null, "\uC2AC\uB77C\uC774\uB4DC\uC1FC \uC124\uC815 \xB7 ", deck.length, "\uC7A5"), filterPanel, /*#__PURE__*/React.createElement("div", {
    className: "ss-row"
  }, /*#__PURE__*/React.createElement("div", {
    className: "ss-lb"
  }, "\uC804\uD658 \uC2DC\uAC04"), /*#__PURE__*/React.createElement("div", {
    className: "ss-chips"
  }, SS_SEC.map(v => /*#__PURE__*/React.createElement("button", {
    key: v,
    className: `ss-chip${sec === v ? " sel" : ""}`,
    onClick: () => save("toto-ss-sec", v, setSec)
  }, v, "\uCD08")))), /*#__PURE__*/React.createElement("div", {
    className: "ss-row"
  }, /*#__PURE__*/React.createElement("div", {
    className: "ss-lb"
  }, "\uC21C\uC11C"), /*#__PURE__*/React.createElement("div", {
    className: "ss-chips"
  }, SS_ORDER.map(o => /*#__PURE__*/React.createElement("button", {
    key: o.v,
    className: `ss-chip${order === o.v ? " sel" : ""}`,
    onClick: () => {
      save("toto-ss-order", o.v, setOrder);
      setIdx(0);
    }
  }, o.l)))), /*#__PURE__*/React.createElement("div", {
    className: "ss-row"
  }, /*#__PURE__*/React.createElement("div", {
    className: "ss-lb"
  }, "\uD654\uBA74 \uB9DE\uCDA4"), /*#__PURE__*/React.createElement("div", {
    className: "ss-chips"
  }, [{
    v: "contain",
    l: "전체 보기"
  }, {
    v: "cover",
    l: "채우기"
  }].map(o => /*#__PURE__*/React.createElement("button", {
    key: o.v,
    className: `ss-chip${fit === o.v ? " sel" : ""}`,
    onClick: () => save("toto-ss-fit", o.v, setFit)
  }, o.l)))), /*#__PURE__*/React.createElement("p", {
    className: "ss-note"
  }, "wakeLock" in navigator ? "✅ 재생 중에는 화면이 꺼지지 않아요." : "⚠️ 이 기기에서는 화면 자동 잠금 설정을 확인해주세요.")))));
};

/* ========================================================================
   21. 사진 상세 모달 (스와이프/이전·다음/다운로드/삭제)
   ======================================================================== */
/* 💬 사진 댓글 — 그 사진을 볼 수 있는 가족이면 누구나 (006 12장).
   누가 썼는지·이름·시각은 DB 가 채우고, 볼 수 없는 사진에는 읽기·쓰기 모두 막힌다.
   표가 아직 없으면(006 을 다시 실행하지 않았으면) 아무것도 안 보인다. */
/* 라인 아이콘 (Lucide 모양, 24px 기준) — 사진 상세 아래쪽에 쓴다 (v9.2) */
const LI = {
  heart: /*#__PURE__*/React.createElement("path", {
    d: "M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"
  }),
  msg: /*#__PURE__*/React.createElement("path", {
    d: "M7.9 20A9 9 0 1 0 4 16.1L2 22Z"
  }),
  eye: /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"
  }), /*#__PURE__*/React.createElement("circle", {
    cx: "12",
    cy: "12",
    r: "3"
  })),
  eyeOff: /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M9.88 9.88a3 3 0 1 0 4.24 4.24"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M2 2l20 20"
  })),
  star: /*#__PURE__*/React.createElement("path", {
    d: "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"
  }),
  download: /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M7 10l5 5 5-5"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M12 15V3"
  })),
  info: /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("circle", {
    cx: "12",
    cy: "12",
    r: "10"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M12 16v-4"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M12 8h.01"
  })),
  more: /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("circle", {
    cx: "12",
    cy: "12",
    r: "1"
  }), /*#__PURE__*/React.createElement("circle", {
    cx: "19",
    cy: "12",
    r: "1"
  }), /*#__PURE__*/React.createElement("circle", {
    cx: "5",
    cy: "12",
    r: "1"
  })),
  pencil: /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"
  }), /*#__PURE__*/React.createElement("path", {
    d: "m15 5 4 4"
  })),
  calendar: /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M8 2v4"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M16 2v4"
  }), /*#__PURE__*/React.createElement("rect", {
    width: "18",
    height: "18",
    x: "3",
    y: "4",
    rx: "2"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M3 10h18"
  })),
  flag: /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M4 22v-7"
  })),
  trash: /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", {
    d: "M3 6h18"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M10 11v6"
  }), /*#__PURE__*/React.createElement("path", {
    d: "M14 11v6"
  })),
  chevron: /*#__PURE__*/React.createElement("path", {
    d: "m6 9 6 6 6-6"
  })
};
const Ico = ({
  n,
  size = 22,
  fill = "none",
  className = ""
}) => /*#__PURE__*/React.createElement("svg", {
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: fill,
  stroke: "currentColor",
  strokeWidth: "2",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": "true",
  className: className
}, LI[n]);

/* 댓글 — 접힌 채로 시작 (v9.2). 펼쳐서 읽어야 '읽음'(카드의 N 꺼짐) */
const PhotoComments = ({
  mediaId,
  open,
  setOpen,
  count = 0
}) => {
  const {
    user,
    isAdmin
  } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [list, setList] = useState(null);
  const [off, setOff] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => new Date());
  const load = async id => {
    const {
      data,
      error
    } = await sb.from("media_comments").select("id,user_id,author_name,body,created_at,updated_at").eq("media_id", id).order("created_at", {
      ascending: true,
      nullsFirst: false
    }).limit(200);
    if (error) {
      if (/PGRST205|42P01|does not exist|could not find the table/i.test(`${error.code || ""} ${error.message || ""}`)) setOff(true);else setList([]);
      return;
    }
    setList((data || []).slice().sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))));
  };
  useEffect(() => {
    if (open && list) markCommentsSeen(user && user.uid, mediaId); // 이 사진 댓글을 봤다 → 카드의 N 이 꺼진다
  }, [open, list, mediaId]);
  useEffect(() => {
    setList(null);
    setOff(false);
    setText("");
    if (mediaId && sb) load(mediaId).catch(() => setList([]));
  }, [mediaId]);
  if (off || !sb) return null;
  const send = async () => {
    const body = text.trim();
    if (!body) return;
    if (body.length > 500) {
      toast("댓글은 500자까지 쓸 수 있어요.", "error");
      return;
    }
    setBusy(true);
    try {
      const {
        data: made,
        error
      } = await sb.from("media_comments").insert({
        media_id: mediaId,
        body
      }).select("id").single();
      if (error) throw error;
      if (made && made.id) notifyPush("comment", made.id);
      setText("");
      await load(mediaId);
      cStatsLoad(true);
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const remove = async c => {
    if (!(await confirm("이 댓글을 지울까요?"))) return;
    try {
      const {
        error
      } = await sb.from("media_comments").delete().eq("id", c.id);
      if (error) throw error;
      await load(mediaId);
      cStatsLoad(true);
    } catch (e) {
      toast(errMsg(e), "error");
    }
  };
  const n = list ? list.length : count;
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => setOpen(!open),
    "aria-expanded": open,
    "aria-controls": "detail-comments",
    className: "detail-cmt-toggle w-full min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-slate-700/60 flex items-center justify-between text-sm text-slate-600 dark:text-slate-300"
  }, /*#__PURE__*/React.createElement("span", null, open ? "댓글 접기" : n > 0 ? `댓글 ${n}개 보기` : "댓글 달기"), /*#__PURE__*/React.createElement(Ico, {
    n: "chevron",
    size: 18,
    className: open ? "rotate-180 transition-transform" : "transition-transform"
  })), open && /*#__PURE__*/React.createElement("div", {
    id: "detail-comments",
    className: "photo-comments pt-1 space-y-2"
  }, /*#__PURE__*/React.createElement("h4", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200"
  }, "\uD83D\uDCAC \uB313\uAE00 ", list ? list.length : ""), list == null ? /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uBD88\uB7EC\uC624\uB294 \uC911\u2026") : list.length === 0 ? /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uCCAB \uB313\uAE00\uC744 \uB0A8\uACA8 \uBCF4\uC138\uC694 \uD83D\uDC9B") : /*#__PURE__*/React.createElement("ul", {
    className: "space-y-1.5"
  }, list.map(c => /*#__PURE__*/React.createElement("li", {
    key: c.id,
    className: "comment-item text-sm bg-slate-50 dark:bg-slate-700/40 rounded-lg px-3 py-2"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between gap-2"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-[12px] font-medium text-slate-600 dark:text-slate-300"
  }, c.author_name || "가족", " \xB7 ", /*#__PURE__*/React.createElement("span", {
    className: "font-normal text-slate-400"
  }, timeAgo(c.created_at, now))), (c.user_id === user.uid || isAdmin) && /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => remove(c),
    "aria-label": `${c.author_name || "가족"}의 댓글 지우기`,
    className: "text-[12px] text-slate-400 min-h-[32px] px-1"
  }, "\uC9C0\uC6B0\uAE30")), /*#__PURE__*/React.createElement("p", {
    className: "text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words"
  }, c.body)))), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls + " flex-1 py-2 text-sm",
    value: text,
    maxLength: 500,
    onChange: e => setText(e.target.value),
    onKeyDown: e => {
      if (e.key === "Enter" && !e.nativeEvent.isComposing) {
        e.preventDefault();
        send();
      }
    },
    placeholder: "\uB313\uAE00 \uB2EC\uAE30\u2026",
    "aria-label": "\uB313\uAE00 \uB0B4\uC6A9"
  }), /*#__PURE__*/React.createElement(Btn, {
    onClick: send,
    disabled: busy || !text.trim(),
    className: "text-sm py-2 px-4"
  }, busy ? "…" : "등록"))));
};
const PhotoDetail = ({
  list,
  index,
  setIndex,
  uid,
  saved,
  onClose
}) => {
  const {
    user,
    isAdmin
  } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [editOpen, setEditOpen] = useState(false);
  const p = list[index];
  const touch = useRef(null);
  /* 아래 패널 — 하나만 연다: info(사진 정보) · more(더보기) · views(누가 봤나). 댓글은 따로 접는다.
     다른 사진으로 넘기면 다 닫는다 (바로 감상) */
  const [panel, setPanel] = useState(null);
  const [cmtOpen, setCmtOpen] = useState(false);
  const pid = p && p.id;
  useEffect(() => {
    setPanel(null);
    setCmtOpen(false);
  }, [pid]);
  const togglePanel = k => setPanel(x => x === k ? null : k);
  const cstat = useCommentStat(uid, pid);
  const parent = useIsParent();
  const ready = useAlbumReady();
  const deskForVideo = useDesk();
  /* 영상 재생 — 원본은 부모만 받는다(§2). Storage 면 서명 URL, 데스크탑이면
     받아서 blob 주소로. 초대 가족은 첫 프레임 미리보기만 본다. */
  const [videoSrc, setVideoSrc] = useState(null);
  const [videoErr, setVideoErr] = useState(null);
  const [noStream, setNoStream] = useState(null); // 바로 재생이 안 된 영상 id → 통째로 받아서 튼다
  const isVid = !!p && AL.isVideo(p);
  useEffect(() => {
    setVideoSrc(null);
    setVideoErr(null);
    if (!p || !isVid || !parent || !p.storagePath) return;
    let alive = true,
      objUrl = null;
    (async () => {
      try {
        if (isDeskPath(p.storagePath)) {
          /* 데스크탑 영상 — 다 받을 때까지 기다리지 않게 10분짜리 주소로 바로 튼다 (옛 서버면 null) */
          const su = deskForVideo.client && noStream !== p.id ? await deskForVideo.client.streamUrl(deskKey(p.storagePath)) : null;
          if (su) {
            if (alive) setVideoSrc(su);
            return;
          }
          const {
            blob,
            original
          } = await fetchOriginalBlob(p, deskForVideo);
          if (!original) throw new Error("데스크탑이 꺼져 있어 영상을 열 수 없어요.");
          objUrl = URL.createObjectURL(blob);
          if (alive) setVideoSrc(objUrl);
        } else {
          const u = await signOne(p.storagePath);
          if (!u) throw new Error("영상 주소를 받지 못했어요.");
          if (alive) setVideoSrc(u);
        }
      } catch (e) {
        if (alive) setVideoErr(errMsg(e));
      }
    })();
    return () => {
      alive = false;
      if (objUrl) {
        try {
          URL.revokeObjectURL(objUrl);
        } catch (e) {}
      }
    };
  }, [p && p.id, isVid, parent, deskForVideo.client, noStream]);
  /* 👀 조회수 — 사진을 1초 넘게 보면 센다 (DB 가 10분 안에 다시 연 것은 한 번으로).
     관리자는 누가 몇 번 봤는지 본다. 006 11장이 없으면 조용히 넘어간다. */
  const [views, setViews] = useState(null);
  useEffect(() => {
    setViews(null);
    if (!p || !p.id || !sb) return;
    let alive = true;
    const t = setTimeout(async () => {
      try {
        await sb.rpc("media_view", {
          p_media: p.id
        });
      } catch (e) {/* 세지 못해도 보기는 그대로 */}
      if (!isAdmin) return;
      try {
        const {
          data,
          error
        } = await sb.rpc("media_view_stats", {
          p_media: p.id
        });
        if (alive && !error && data && typeof data === "object") setViews(data);
      } catch (e) {/* 없으면 안 보인다 */}
    }, 1000);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [p && p.id, isAdmin]);
  // 훅은 모두 이른 return 위에 (사진이 지워져 p 가 사라져도 훅 순서가 같게)
  const baby = useBaby();
  const desk = useDesk();
  const [stamping, setStamping] = useState(false);
  /* 넘기기가 느리던 것 — 넘긴 뒤에야 큰 미리보기를 받기 시작했다.
     ① 갤러리에서 이미 받아 둔 썸네일을 바로 깔고 큰 사진이 오면 덮는다
     ② 앞뒤 사진을 미리 받아 둔다 ③ 손가락을 따라 사진이 움직인다 */
  const [loadedId, setLoadedId] = useState(null);
  const [drag, setDrag] = useState(0);
  const [visBusy, setVisBusy] = useState(false);
  const preloads = useRef([]);
  useEffect(() => {
    preloads.current = [index + 1, index - 1] // 둘만 — 안 넘기면 전송량만 쓴다
    .map(i => list[i]).filter(q => q && q.url).map(q => {
      const im = new Image();
      im.decoding = "async";
      im.src = q.url;
      return im;
    });
  }, [index, list]);
  if (!p) return null;
  /* 앨범 1차(006)가 있으면: 편집·삭제·공개범위·원본·날짜 도장은 부모만.
     나만보기는 올린 사람·관리자만 고친다. 없으면 예전처럼 올린 사람 또는 관리자. */
  const canEdit = ready ? parent && (p.vis !== "private" || isAdmin || p.uploadedBy === user.uid) : isAdmin || p.uploadedBy === user.uid;
  const canOriginal = ready ? parent : true;
  const age = ageTag(baby, p.takenAt || p.createdAt);
  const onDesk = isDeskPath(p.storagePath);
  const prev = () => setIndex(i => i > 0 ? i - 1 : i);
  const next = () => setIndex(i => i < list.length - 1 ? i + 1 : i);
  const onTouchStart = e => {
    touch.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      h: null
    };
  };
  const onTouchMove = e => {
    const t = touch.current;
    if (!t) return;
    const dx = e.touches[0].clientX - t.x,
      dy = e.touches[0].clientY - t.y;
    if (t.h == null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) t.h = Math.abs(dx) > Math.abs(dy);
    if (!t.h) return;
    const edge = dx > 0 && index === 0 || dx < 0 && index === list.length - 1;
    setDrag(edge ? dx / 3 : dx); // 끝에서는 덜 끌려온다
  };
  const onTouchEnd = e => {
    const t = touch.current;
    touch.current = null;
    setDrag(0);
    if (!t || t.h === false) return;
    const dx = e.changedTouches[0].clientX - t.x;
    if (dx > 50) prev();else if (dx < -50) next();
  };
  const full = loadedId === p.id;
  const markLoaded = () => setLoadedId(p.id);
  const catLabel = {
    ultrasound: "초음파",
    baby: "아기사진",
    milestone: "성장기록"
  }[p.category] || p.category;
  /* ⏳ 승인 대기 = 관람자가 올린 사진. 승인·거절은 관리자, 취소는 올린 사람.
     🙈 가리기 = 관리자가 이 자리에서 바로 (갤러리의 '사진 가리기' 와 같은 값) */
  const isPending = p.vis === "pending";
  // 🚩 가리기 요청 (006 15장) — 누군가 요청해 임시로 숨겨진 사진. 관리자가 판단한다
  const flagged = isPending && !!p.flagAt;
  const myPending = isPending && !flagged && p.uploadedBy === user.uid && !isAdmin;
  const [flagOpen, setFlagOpen] = useState(false);
  const [flagNote, setFlagNote] = useState("");
  useEffect(() => {
    setFlagOpen(false);
    setFlagNote("");
  }, [p.id]);
  const canFlag = ready && !isAdmin && (p.vis === "public" || p.vis === "parents");
  const sendFlag = async () => {
    if (visBusy) return;
    setVisBusy(true);
    try {
      const {
        data,
        error
      } = await sb.rpc("media_flag", {
        p_media: p.id,
        p_note: flagNote.trim()
      });
      if (error) throw /PGRST202|Could not find/.test(error.message || "") ? new Error("아직 준비 중이에요. 관리자가 DB 를 업데이트해야 해요.") : error;
      if (data !== true) throw new Error("이미 숨겨졌거나 요청할 수 없는 사진이에요.");
      notifyPush("flag", p.id);
      toast("가리기를 요청했어요. 관리자가 확인할 때까지 숨겨져요.", "success");
      onClose();
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setVisBusy(false);
    }
  };
  const resolveFlag = async action => {
    if (visBusy) return;
    setVisBusy(true);
    try {
      const {
        error
      } = await sb.rpc("media_flag_resolve", {
        p_media: p.id,
        p_action: action
      });
      if (error) throw error;
      toast(action === "hide" ? "가렸어요. 👪 부모만 볼 수 있어요." : "다시 가족에게 보이게 했어요.", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setVisBusy(false);
    }
  };
  const hiddenNow = p.vis === "parents" || p.vis === "private";
  const hideVis = ready ? "parents" : "private";
  const changeVis = async (vis, msg) => {
    if (visBusy) return;
    if (vis === "public" && p.vis === "private" && p.uploadedBy !== user.uid && !(await confirm("올린 사람이 '나만보기'로 둔 사진이에요. 가족에게 보이게 할까요?"))) return;
    setVisBusy(true);
    try {
      await COL.photos().doc(p.id).update({
        vis
      });
      toast(msg, "success");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setVisBusy(false);
    }
  };
  const [dlBusy, setDlBusy] = useState(false);
  const download = async () => {
    if (dlBusy) return;
    setDlBusy(true);
    try {
      // 원본을 받는다 (데스크탑에 있으면 거기서). 꺼져 있으면 미리보기로 대신하고 알려준다.
      const {
        blob,
        original,
        why
      } = await fetchOriginalBlob(p, desk);
      // 원본을 못 받으면 미리보기(첫 장면 jpg)라 확장자도 jpg
      const ext = isVid && original ? ((p.storagePath || "").split(".").pop() || "mp4").split("?")[0].slice(0, 5) : "jpg";
      const how = saveBlob(blob, `toto_${photoDay(p) || "photo"}_${String(p.id).slice(0, 6)}.${ext}`);
      if (!original && onDesk) toast(`데스크탑에서 원본을 못 받아 미리보기(${PREVIEW_PX}px)로 저장했어요${why ? ` (${why})` : ""}.`, "error", {
        ms: 6000
      });else if (how === "file") toast("저장했어요 ⬇️", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setDlBusy(false);
    }
  };
  /* 날짜 도장 — "2026.12.09 · 생후 2일 · 또또" 를 오른쪽 아래에 찍어 저장.
     쑥쑥찰칵의 핵심 기능. 원본은 그대로 두고 내려받는 사본에만 찍는다.
     서명 URL 은 다른 출처라 <img> 를 바로 그리면 캔버스가 오염되므로
     blob 으로 받아 그린다. */
  const downloadStamped = async () => {
    if (stamping) return;
    setStamping(true);
    try {
      const res = await fetch(p.url);
      const blob = await res.blob();
      const src = URL.createObjectURL(blob);
      const img = await new Promise((ok, no) => {
        const i = new Image();
        i.onload = () => ok(i);
        i.onerror = () => no(new Error("이미지를 열 수 없어요"));
        i.src = src;
      });
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(src);
      const text = stampText(baby, p.takenAt || p.createdAt) || fmtDot(p.createdAt);
      const fs = Math.max(22, Math.round(Math.min(c.width, c.height) / 26));
      ctx.font = `600 ${fs}px -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif`;
      ctx.textAlign = "right";
      ctx.textBaseline = "alphabetic";
      ctx.shadowColor = "rgba(0,0,0,.65)";
      ctx.shadowBlur = Math.round(fs / 3);
      ctx.shadowOffsetY = Math.round(fs / 12);
      ctx.fillStyle = "rgba(255,255,255,.96)";
      ctx.fillText(text, c.width - fs, c.height - fs);
      const out = await new Promise(r => c.toBlob(r, "image/jpeg", 0.92));
      if (!out) throw new Error("사진을 만들 수 없어요");
      const how = saveBlob(out, `toto_${photoDay(p) || "photo"}${age ? "_" + age.replace(/\s+/g, "") : ""}.jpg`);
      if (how === "file") toast("날짜 도장을 찍어 저장했어요 🏷️", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setStamping(false);
    }
  };
  const remove = async () => {
    if (!(await confirm(myPending ? "올린 사진을 취소할까요? (지워져요)" : isPending ? "이 사진을 거절할까요? (지워져요)" : "이 사진을 삭제할까요?"))) return;
    try {
      await removeStorage([p.storagePath, p.previewPath, p.thumbPath]); // desk: 경로는 건너뛴다
      let deskLeft = false;
      if (onDesk) {
        // 데스크탑 원본은 서버에 따로 지우라고 한다. 꺼져 있으면 파일만 남는다(사진은 지워짐).
        try {
          if (desk.client) await desk.client.del(deskKey(p.storagePath));else deskLeft = true;
        } catch (e) {
          deskLeft = true;
        }
      }
      await COL.photos().doc(p.id).delete();
      toast(deskLeft ? "삭제됐어요. 데스크탑이 꺼져 있어 그쪽 파일은 남아 있어요." : "삭제되었습니다.", "success");
      onClose();
    } catch (e) {
      toast(errMsg(e), "error");
    }
  };
  return /*#__PURE__*/React.createElement(Portal, null, /*#__PURE__*/React.createElement("div", {
    className: "fixed inset-0 z-[90] bg-black flex flex-col fade-in",
    role: "dialog",
    "aria-modal": "true",
    "aria-label": "\uC0AC\uC9C4 \uC0C1\uC138",
    style: {
      paddingTop: "env(safe-area-inset-top)"
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex justify-between items-center p-3 text-white"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-sm"
  }, index + 1, " / ", list.length), /*#__PURE__*/React.createElement("button", {
    onClick: onClose,
    "aria-label": "\uB2EB\uAE30",
    className: "text-3xl w-11 h-11 bg-white/15 rounded-full flex items-center justify-center"
  }, "\xD7")), /*#__PURE__*/React.createElement("div", {
    className: "flex-1 min-h-0 flex items-center justify-center relative overflow-hidden",
    onTouchStart: onTouchStart,
    onTouchMove: onTouchMove,
    onTouchEnd: onTouchEnd
  }, /*#__PURE__*/React.createElement("button", {
    onClick: prev,
    "aria-label": "\uC774\uC804 \uC0AC\uC9C4",
    disabled: index === 0,
    className: "absolute left-2 text-white text-4xl w-12 h-12 disabled:opacity-20 z-10"
  }, "\u2039"), isVid && videoSrc ? /*#__PURE__*/React.createElement("video", {
    key: p.id,
    src: videoSrc,
    poster: p.url || undefined,
    controls: true,
    playsInline: true,
    preload: "metadata",
    onError: () => {
      if (!String(videoSrc).startsWith("blob:") && isDeskPath(p.storagePath) && noStream !== p.id) setNoStream(p.id);
    },
    className: "max-h-full max-w-full",
    "aria-label": p.caption || "영상"
  }) : p.url ? /*#__PURE__*/React.createElement("div", {
    className: "absolute inset-0",
    style: {
      transform: drag ? `translateX(${drag}px)` : undefined,
      transition: drag ? "none" : "transform .18s ease-out"
    }
  }, p.thumbUrl && p.thumbUrl !== p.url && !full && /*#__PURE__*/React.createElement("img", {
    key: "t" + p.id,
    src: p.thumbUrl,
    alt: "",
    "aria-hidden": "true",
    className: "detail-thumb absolute inset-0 w-full h-full object-contain"
  }), /*#__PURE__*/React.createElement("img", {
    key: p.id,
    src: p.url,
    alt: p.caption || (isVid ? "영상 미리보기" : "사진"),
    decoding: "async",
    ref: el => {
      if (el && el.complete && el.naturalWidth && !full) markLoaded();
    },
    onLoad: markLoaded,
    className: "absolute inset-0 w-full h-full object-contain"
  })) : /*#__PURE__*/React.createElement("span", {
    className: "text-5xl",
    "aria-hidden": "true"
  }, isVid ? "🎬" : "🖼️"), /*#__PURE__*/React.createElement("button", {
    onClick: next,
    "aria-label": "\uB2E4\uC74C \uC0AC\uC9C4",
    disabled: index === list.length - 1,
    className: "absolute right-2 text-white text-4xl w-12 h-12 disabled:opacity-20 z-10"
  }, "\u203A")), /*#__PURE__*/React.createElement("div", {
    className: "bg-white dark:bg-slate-800 p-4 space-y-3 shrink-0 overflow-y-auto",
    style: {
      maxHeight: "42vh",
      paddingBottom: "calc(env(safe-area-inset-bottom) + 1rem)"
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "detail-head flex items-start justify-between gap-2"
  }, /*#__PURE__*/React.createElement("div", {
    className: "min-w-0"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-base font-bold text-slate-800 dark:text-white leading-snug"
  }, fmtDateTime(p.takenAt || p.createdAt)), age ? /*#__PURE__*/React.createElement("p", {
    className: "text-[13px] font-medium text-violet-500 dark:text-violet-300"
  }, "\uD83D\uDC76 ", age) : /*#__PURE__*/React.createElement("p", {
    className: "text-[13px] text-slate-400"
  }, catLabel)), /*#__PURE__*/React.createElement("div", {
    className: "flex items-center shrink-0 -mr-2"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => togglePanel("info"),
    "aria-label": "\uC0AC\uC9C4 \uC815\uBCF4",
    "aria-expanded": panel === "info",
    "aria-controls": "detail-info",
    className: `w-11 h-11 rounded-full flex items-center justify-center ${panel === "info" ? "bg-slate-100 dark:bg-slate-700" : ""} text-slate-700 dark:text-slate-200`
  }, /*#__PURE__*/React.createElement(Ico, {
    n: "info"
  })), (canEdit || canOriginal && !isVid || isAdmin && !isPending || canFlag) && /*#__PURE__*/React.createElement("button", {
    onClick: () => togglePanel("more"),
    "aria-label": "\uB354\uBCF4\uAE30",
    "aria-expanded": panel === "more",
    "aria-controls": "detail-more",
    className: `w-11 h-11 rounded-full flex items-center justify-center ${panel === "more" ? "bg-slate-100 dark:bg-slate-700" : ""} text-slate-700 dark:text-slate-200`
  }, /*#__PURE__*/React.createElement(Ico, {
    n: "more"
  })))), panel === "info" && /*#__PURE__*/React.createElement("div", {
    id: "detail-info",
    className: "detail-info rounded-xl bg-slate-50 dark:bg-slate-900 p-3 space-y-1.5 text-[13px] text-slate-600 dark:text-slate-300",
    role: "region",
    "aria-label": "\uC0AC\uC9C4 \uC815\uBCF4"
  }, p.caption && /*#__PURE__*/React.createElement("p", {
    className: "photo-memo text-sm text-slate-800 dark:text-slate-100"
  }, p.caption), /*#__PURE__*/React.createElement("p", null, "\uD83D\uDCC5 \uCD2C\uC601 ", p.takenAt ? fmtDateTime(p.takenAt) : "정보 없음"), /*#__PURE__*/React.createElement("p", null, "\u2B06\uFE0F \uC62C\uB9BC ", fmtDateTime(p.createdAt), " \xB7 ", p.uploaderName), /*#__PURE__*/React.createElement("p", null, "\uD83D\uDDC2 ", catLabel, ready && p.vis ? ` · 공개 범위: ${AL.VIS_LABEL[p.vis] || p.vis}` : ""), p.people && p.people.length > 0 && /*#__PURE__*/React.createElement("p", null, "\uD83D\uDC68\u200D\uD83D\uDC69\u200D\uD83D\uDC67 \uD568\uAED8: ", p.people.join(", ")), p.place && /*#__PURE__*/React.createElement("p", null, "\uD83D\uDCCD ", p.place, p.gps && /*#__PURE__*/React.createElement("a", {
    href: `https://maps.google.com/?q=${p.gps.lat},${p.gps.lng}`,
    target: "_blank",
    rel: "noopener",
    className: "text-teal-500 ml-1 underline"
  }, "\uC9C0\uB3C4")), p.tags && p.tags.length > 0 && /*#__PURE__*/React.createElement("div", {
    className: "photo-tags flex flex-wrap gap-1.5 pt-0.5"
  }, p.tags.map(t => /*#__PURE__*/React.createElement("span", {
    key: t,
    className: "text-[12px] px-2 py-1 rounded-full bg-violet-50 dark:bg-violet-900/30 text-violet-600 dark:text-violet-300"
  }, "#", t))), onDesk && /*#__PURE__*/React.createElement("p", null, "\uD83D\uDCBE \uC6D0\uBCF8\uC740 \uC9D1 \uB370\uC2A4\uD06C\uD0D1\uC5D0 \uC788\uC5B4\uC694 \xB7 \uC5EC\uAE30 \uBCF4\uC774\uB294 \uAC74 \uBBF8\uB9AC\uBCF4\uAE30"), !canEdit && !myPending && /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, ready ? "수정·삭제·원본 받기는 엄마·아빠만 할 수 있어요." : "수정·삭제는 사진을 올린 사람 또는 관리자만 할 수 있어요.")), panel === "more" && /*#__PURE__*/React.createElement("div", {
    id: "detail-more",
    className: "detail-more rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden",
    role: "group",
    "aria-label": "\uB354\uBCF4\uAE30 \uBA54\uB274"
  }, canEdit && /*#__PURE__*/React.createElement("button", {
    onClick: () => {
      setPanel(null);
      setEditOpen(true);
    },
    "aria-label": "\u270F\uFE0F \uC218\uC815",
    className: "w-full min-h-[48px] px-4 flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
  }, /*#__PURE__*/React.createElement(Ico, {
    n: "pencil",
    size: 20
  }), "\uC0AC\uC9C4 \uC815\uBCF4 \uC218\uC815"), canOriginal && !isVid && /*#__PURE__*/React.createElement("button", {
    onClick: downloadStamped,
    disabled: stamping,
    "aria-label": "\uB0A0\uC9DC \uB3C4\uC7A5 \uCC0D\uC5B4 \uC800\uC7A5",
    className: "w-full min-h-[48px] px-4 flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50"
  }, /*#__PURE__*/React.createElement(Ico, {
    n: "calendar",
    size: 20
  }), stamping ? "만드는 중…" : "날짜 도장 찍어 저장"), isAdmin && !isPending && /*#__PURE__*/React.createElement("button", {
    className: "detail-hide w-full min-h-[48px] px-4 flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700",
    disabled: visBusy,
    "aria-label": hiddenNow ? "가리기 풀기 (가족에게 다시 보이기)" : "이 사진 가리기 (가족·관람자에게 숨기기)",
    onClick: () => {
      setPanel(null);
      if (hiddenNow) changeVis("public", "가리기를 풀었어요. 가족에게 다시 보여요.");else changeVis(hideVis, ready ? "가렸어요. 👪 부모만 볼 수 있어요." : "가렸어요. 🔒 관리자와 올린 사람만 봐요.");
    }
  }, /*#__PURE__*/React.createElement(Ico, {
    n: hiddenNow ? "eye" : "eyeOff",
    size: 20
  }), hiddenNow ? "가리기 풀기" : "가리기 (가족에게 숨기기)"), canFlag && /*#__PURE__*/React.createElement("button", {
    onClick: () => {
      setPanel(null);
      setFlagOpen(true);
    },
    "aria-label": "\uD83D\uDEA9 \uC774 \uC0AC\uC9C4 \uAC00\uB9AC\uAE30 \uC694\uCCAD",
    className: "flag-ask w-full min-h-[48px] px-4 flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
  }, /*#__PURE__*/React.createElement(Ico, {
    n: "flag",
    size: 20
  }), "\uAC00\uB9AC\uAE30 \uC694\uCCAD"), canEdit && /*#__PURE__*/React.createElement("button", {
    onClick: () => {
      setPanel(null);
      remove();
    },
    "aria-label": "\uD83D\uDDD1\uFE0F \uC0AD\uC81C",
    className: "w-full min-h-[48px] px-4 flex items-center gap-3 text-sm text-rose-600 dark:text-rose-400 border-t border-slate-100 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-900/20"
  }, /*#__PURE__*/React.createElement(Ico, {
    n: "trash",
    size: 20
  }), "\uC0AC\uC9C4 \uC0AD\uC81C")), isVid && !parent && /*#__PURE__*/React.createElement("p", {
    className: "viewer-video-note text-[12px] text-slate-400"
  }, "\uD83C\uDFAC \uB3D9\uC601\uC0C1 \uBCF4\uAE30\uB294 \uCD94\uD6C4 \uC81C\uACF5\uB420 \uC608\uC815\uC785\uB2C8\uB2E4. \uC9C0\uAE08\uC740 \uCCAB \uC7A5\uBA74\uB9CC \uBCF4\uC5EC\uC694."), isVid && parent && videoErr && /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-rose-500"
  }, "\uD83C\uDFAC ", videoErr), flagged && isAdmin && /*#__PURE__*/React.createElement("div", {
    className: "flag-review rounded-xl bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 p-3 space-y-2",
    role: "region",
    "aria-label": "\uAC00\uB9AC\uAE30 \uC694\uCCAD \uCC98\uB9AC"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-rose-800 dark:text-rose-200"
  }, "\uD83D\uDEA9 ", /*#__PURE__*/React.createElement("b", null, p.flagName || "가족"), "\uB2D8\uC774 \uAC00\uB9AC\uAE30\uB97C \uC694\uCCAD\uD588\uC5B4\uC694", p.flagAt ? ` · ${timeAgo(p.flagAt, new Date())}` : "", ". \uC9C0\uAE08\uC740 \uC784\uC2DC\uB85C \uC228\uACA8\uC838 \uC788\uC5B4\uC694."), p.flagNote && /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-600 dark:text-slate-300"
  }, "\u201C", p.flagNote, "\u201D"), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2"
  }, /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    className: "flex-1 text-sm py-2.5",
    disabled: visBusy,
    onClick: () => resolveFlag("restore")
  }, "\uD83D\uDC40 \uB2E4\uC2DC \uBCF4\uC774\uAE30"), /*#__PURE__*/React.createElement(Btn, {
    className: "flex-1 text-sm py-2.5",
    disabled: visBusy,
    onClick: () => resolveFlag("hide")
  }, "\uD83D\uDE48 \uAC00\uB9AC\uAE30"), /*#__PURE__*/React.createElement(Btn, {
    variant: "danger",
    className: "flex-1 text-sm py-2.5",
    disabled: visBusy,
    onClick: remove
  }, "\uD83D\uDDD1 \uC0AD\uC81C"))), flagged && !isAdmin && /*#__PURE__*/React.createElement("p", {
    className: "flag-mine rounded-xl bg-rose-50 dark:bg-rose-900/20 p-3 text-sm text-rose-800 dark:text-rose-200"
  }, "\uD83D\uDEA9 \uAC00\uB9AC\uAE30 \uC694\uCCAD\uC774 \uB4E4\uC5B4\uC640 \uAD00\uB9AC\uC790\uAC00 \uD655\uC778\uD558\uACE0 \uC788\uC5B4\uC694. \uADF8\uB3D9\uC548 \uAC00\uC871\uC5D0\uAC8C\uB294 \uC548 \uBCF4\uC5EC\uC694."), isPending && !flagged && isAdmin && /*#__PURE__*/React.createElement("div", {
    className: "pending-review rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 p-3 space-y-2",
    role: "region",
    "aria-label": "\uC0AC\uC9C4 \uC2B9\uC778"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-amber-800 dark:text-amber-200"
  }, "\u23F3 ", /*#__PURE__*/React.createElement("b", null, p.uploaderName || "가족"), "\uB2D8\uC774 \uC62C\uB9B0 \uC0AC\uC9C4\uC774\uC5D0\uC694. \uC2B9\uC778\uD558\uBA74 \uAC00\uC871\uC5D0\uAC8C \uBCF4\uC5EC\uC694."), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2"
  }, /*#__PURE__*/React.createElement(Btn, {
    className: "flex-1 text-sm py-2.5",
    disabled: visBusy,
    onClick: () => changeVis("public", "승인했어요. 이제 가족 모두에게 보여요.")
  }, "\u2713 \uC2B9\uC778"), ready && /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    className: "flex-1 text-sm py-2.5",
    disabled: visBusy,
    onClick: () => changeVis("parents", "부모만 보게 승인했어요.")
  }, "\uD83D\uDC6A \uBD80\uBAA8\uB9CC \uC2B9\uC778"), /*#__PURE__*/React.createElement(Btn, {
    variant: "danger",
    className: "flex-1 text-sm py-2.5",
    disabled: visBusy,
    onClick: remove
  }, "\u2715 \uAC70\uC808"))), myPending && /*#__PURE__*/React.createElement("div", {
    className: "pending-mine flex items-center gap-2 rounded-xl bg-amber-50 dark:bg-amber-900/20 p-3"
  }, /*#__PURE__*/React.createElement("p", {
    className: "flex-1 text-sm text-amber-800 dark:text-amber-200"
  }, "\u23F3 \uAD00\uB9AC\uC790 \uC2B9\uC778\uC744 \uAE30\uB2E4\uB9AC\uACE0 \uC788\uC5B4\uC694. \uC2B9\uC778 \uC804\uC5D0\uB294 \uB098\uC640 \uAD00\uB9AC\uC790\uB9CC \uBD10\uC694."), /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    className: "text-sm py-2.5 shrink-0",
    onClick: remove
  }, "\uC62C\uB9AC\uAE30 \uCDE8\uC18C")), canFlag && flagOpen && /*#__PURE__*/React.createElement("div", {
    className: "flag-form rounded-xl bg-slate-50 dark:bg-slate-900 p-3 space-y-2",
    role: "region",
    "aria-label": "\uAC00\uB9AC\uAE30 \uC694\uCCAD"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-600 dark:text-slate-300"
  }, "\uC694\uCCAD\uD558\uBA74 \uBC14\uB85C \uAC00\uC871\uC5D0\uAC8C \uC548 \uBCF4\uC774\uACE0, \uAD00\uB9AC\uC790(\uC5C4\uB9C8\xB7\uC544\uBE60)\uAC00 \uBCF4\uACE0 \uB2E4\uC2DC \uBCF4\uC774\uAE30\xB7\uAC00\uB9AC\uAE30\xB7\uC0AD\uC81C \uC911\uC5D0\uC11C \uC815\uD574\uC694."), /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: flagNote,
    onChange: e => setFlagNote(e.target.value),
    maxLength: 200,
    placeholder: "\uC774\uC720 (\uC120\uD0DD) \u2014 \uC608: \uC81C\uAC00 \uB208 \uAC10\uACE0 \uB098\uC654\uC5B4\uC694",
    "aria-label": "\uAC00\uB9AC\uAE30 \uC694\uCCAD \uC774\uC720"
  }), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2"
  }, /*#__PURE__*/React.createElement(Btn, {
    variant: "danger",
    className: "flex-1 text-sm py-2.5",
    disabled: visBusy,
    onClick: sendFlag
  }, "\uD83D\uDEA9 \uAC00\uB9AC\uAE30 \uC694\uCCAD"), /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    className: "flex-1 text-sm py-2.5",
    onClick: () => setFlagOpen(false)
  }, "\uCDE8\uC18C"))), /*#__PURE__*/React.createElement("div", {
    className: "detail-actions flex items-center border-t border-slate-100 dark:border-slate-700 pt-1 -mx-2"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => toggleLike(p, uid),
    "aria-label": isLikedBy(p, uid) ? "좋아요 취소" : "좋아요",
    "aria-pressed": isLikedBy(p, uid),
    className: "min-h-[44px] min-w-[44px] px-2 flex items-center gap-1.5 text-slate-700 dark:text-slate-200"
  }, /*#__PURE__*/React.createElement(Ico, {
    n: "heart",
    fill: isLikedBy(p, uid) ? "currentColor" : "none",
    className: isLikedBy(p, uid) ? "text-rose-500" : ""
  }), /*#__PURE__*/React.createElement("span", {
    className: "text-sm tabular-nums"
  }, likeCountOf(p))), ready && /*#__PURE__*/React.createElement("button", {
    onClick: () => setCmtOpen(v => !v),
    "aria-label": `댓글 ${cstat.n}개 ${cmtOpen ? "접기" : "보기"}`,
    "aria-expanded": cmtOpen,
    "aria-controls": "detail-comments",
    className: "min-h-[44px] min-w-[44px] px-2 flex items-center gap-1.5 text-slate-700 dark:text-slate-200"
  }, /*#__PURE__*/React.createElement(Ico, {
    n: "msg"
  }), /*#__PURE__*/React.createElement("span", {
    className: "text-sm tabular-nums"
  }, cstat.n), cstat.unread && /*#__PURE__*/React.createElement("span", {
    className: "w-2 h-2 rounded-full bg-rose-500",
    "aria-hidden": "true"
  })), isAdmin && views && /*#__PURE__*/React.createElement("button", {
    onClick: () => togglePanel("views"),
    "aria-label": `조회 ${views.total || 0}회 · 누가 봤는지`,
    "aria-expanded": panel === "views",
    className: "min-h-[44px] min-w-[44px] px-2 flex items-center gap-1.5 text-slate-700 dark:text-slate-200"
  }, /*#__PURE__*/React.createElement(Ico, {
    n: "eye"
  }), /*#__PURE__*/React.createElement("span", {
    className: "text-sm tabular-nums"
  }, views.total || 0)), /*#__PURE__*/React.createElement("span", {
    className: "flex-1"
  }), /*#__PURE__*/React.createElement("button", {
    onClick: () => toggleSave(p, uid, saved.has(p.id)).catch(() => {}),
    "aria-pressed": saved.has(p.id),
    "aria-label": saved.has(p.id) ? "즐겨찾기 빼기" : "즐겨찾기",
    className: "w-11 h-11 flex items-center justify-center text-slate-700 dark:text-slate-200"
  }, /*#__PURE__*/React.createElement(Ico, {
    n: "star",
    fill: saved.has(p.id) ? "currentColor" : "none",
    className: saved.has(p.id) ? "text-amber-400" : ""
  })), canOriginal && /*#__PURE__*/React.createElement("button", {
    onClick: download,
    disabled: dlBusy,
    "aria-label": "\u2B07\uFE0F \uB2E4\uC6B4\uB85C\uB4DC",
    "aria-busy": dlBusy,
    className: "w-11 h-11 flex items-center justify-center text-slate-700 dark:text-slate-200 disabled:opacity-50"
  }, dlBusy ? /*#__PURE__*/React.createElement("span", {
    className: "w-5 h-5 rounded-full border-2 border-slate-300 border-t-teal-500 animate-spin",
    "aria-hidden": "true"
  }) : /*#__PURE__*/React.createElement(Ico, {
    n: "download"
  }))), panel === "views" && isAdmin && views && /*#__PURE__*/React.createElement("p", {
    className: "photo-views text-[12px] text-slate-500 dark:text-slate-300 px-1"
  }, "\uD83D\uDC40 \uC870\uD68C ", views.total || 0, "\uD68C", (views.people || []).length ? " · " + views.people.slice(0, 6).map(v => `${v.name} ${v.n}`).join(" · ") : ""), ready && /*#__PURE__*/React.createElement(PhotoComments, {
    mediaId: p.id,
    open: cmtOpen,
    setOpen: setCmtOpen,
    count: cstat.n
  })), canEdit && /*#__PURE__*/React.createElement(EditPhotoModal, {
    open: editOpen,
    onClose: () => setEditOpen(false),
    photo: p
  })));
};

/* ========================================================================
   21-b. 사진 정보 수정 모달 (등록자 또는 관리자)
   ======================================================================== */
const EditPhotoModal = ({
  open,
  onClose,
  photo
}) => {
  const toast = useToast();
  const [caption, setCaption] = useState("");
  const [category, setCategory] = useState("baby");
  const [people, setPeople] = useState([]);
  const [personInput, setPersonInput] = useState("");
  const [place, setPlace] = useState("");
  const [vis, setVis] = useState("public");
  const [albumId, setAlbumId] = useState(null);
  const [takenAt, setTakenAt] = useState(""); // 촬영 시각 — 날짜별 달력·생후 N일이 이걸 본다
  const [busy, setBusy] = useState(false);
  const baby = useBaby();
  const ready = useAlbumReady();
  const [tags, setTags] = useState([]);
  useEffect(() => {
    if (!open || !photo) return;
    setCaption(photo.caption || "");
    setCategory(photo.category || "baby");
    setPeople(photo.people || []);
    setPersonInput("");
    setPlace(photo.place || "");
    setVis(photo.vis === "private" ? "private" : ready && photo.vis === "parents" ? "parents" : "public");
    setTags(photo.tags || []);
    setAlbumId(photo.albumId || null);
    setTakenAt(toLocalInput(photo.takenAt || photo.createdAt));
  }, [open, photo && photo.id]);
  const addPerson = () => {
    const n = personInput.trim();
    if (n && !people.includes(n)) setPeople(p => [...p, n]);
    setPersonInput("");
  };
  const save = async () => {
    // 비워 두면 원래 값 유지. 미래 시각은 오타로 보고 막는다.
    const when = takenAt ? fromLocalInput(takenAt) : null;
    if (when && isNaN(when.getTime())) {
      toast("촬영 시각을 확인해 주세요.", "error");
      return;
    }
    if (when && when.getTime() > Date.now() + 5 * 60000) {
      toast("촬영 시각이 미래예요. 날짜를 확인해 주세요.", "error");
      return;
    }
    setBusy(true);
    try {
      await COL.photos().doc(photo.id).update({
        caption,
        category,
        people,
        place,
        placeLower: (place || "").toLowerCase(),
        vis: AL.visForDb(vis, ready),
        albumId,
        ...(when ? {
          takenAt: when
        } : {}),
        ...(ready ? {
          tags: AL.cleanTags(tags)
        } : {})
      });
      toast("사진 정보를 수정했어요.", "success");
      onClose();
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  return /*#__PURE__*/React.createElement(Modal, {
    open: open,
    onClose: onClose,
    title: "\u270F\uFE0F \uC0AC\uC9C4 \uC815\uBCF4 \uC218\uC815"
  }, /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement(ChipGroup, {
    label: "\uACF5\uAC1C \uBC94\uC704",
    value: vis,
    onChange: setVis,
    options: AL.visOptions(ready)
  }), ready && /*#__PURE__*/React.createElement(TagPicker, {
    value: tags,
    onChange: setTags
  }), /*#__PURE__*/React.createElement(AlbumPicker, {
    value: albumId,
    onChange: setAlbumId
  }), /*#__PURE__*/React.createElement(ChipGroup, {
    label: "\uCE74\uD14C\uACE0\uB9AC",
    value: category,
    onChange: setCategory,
    options: [{
      value: "ultrasound",
      label: "초음파"
    }, {
      value: "baby",
      label: "아기사진"
    }, {
      value: "milestone",
      label: "성장기록"
    }]
  }), /*#__PURE__*/React.createElement(DateTimeField, {
    value: takenAt,
    onChange: setTakenAt,
    label: "\uCD2C\uC601 \uC2DC\uAC01"
  }), takenAt && ageTag(baby, fromLocalInput(takenAt)) && /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-violet-500 font-medium -mt-2"
  }, "\uD83D\uDC76 ", ageTag(baby, fromLocalInput(takenAt)), " \xB7 \uB2EC\uB825\uC5D0\uC11C \uC774 \uB0A0\uC9DC \uCE78\uC5D0 \uB4E4\uC5B4\uAC00\uC694"), /*#__PURE__*/React.createElement(Field, {
    label: "\uCEA1\uC158"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: caption,
    onChange: e => setCaption(e.target.value),
    placeholder: "\uC0AC\uC9C4 \uC124\uBA85"
  })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
    className: "block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1.5"
  }, "\uD568\uAED8\uD55C \uC0AC\uB78C"), people.length > 0 && /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap gap-2 mb-2"
  }, people.map(n => /*#__PURE__*/React.createElement("span", {
    key: n,
    className: "px-3 py-1.5 rounded-full text-sm bg-violet-400 text-white flex items-center gap-1"
  }, n, /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => setPeople(p => p.filter(x => x !== n)),
    "aria-label": `${n} 제거`,
    className: "w-11 h-11 -mr-3 flex items-center justify-center text-base"
  }, "\xD7")))), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: personInput,
    onChange: e => setPersonInput(e.target.value),
    onKeyDown: e => e.key === "Enter" && (e.preventDefault(), addPerson()),
    placeholder: "\uC774\uB984 \uCD94\uAC00"
  }), /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: addPerson,
    className: "whitespace-nowrap px-3 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-sm"
  }, "\uCD94\uAC00"))), /*#__PURE__*/React.createElement(Field, {
    label: "\uC7A5\uC18C / \uC9C0\uC5ED"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: place,
    onChange: e => setPlace(e.target.value),
    placeholder: "\uC608: \uC11C\uC6B8 \uD560\uBA38\uB2C8\uB301"
  })), /*#__PURE__*/React.createElement(Btn, {
    onClick: save,
    disabled: busy,
    className: "w-full"
  }, busy ? "저장 중..." : "저장")));
};

/* ========================================================================
   22. 내 저장 탭
   ======================================================================== */
const Saved = () => {
  const {
    user,
    isAdmin
  } = useAuth();
  const parent = useIsParent();
  const {
    docs
  } = useMySaved(user.uid);
  const [photos, setPhotos] = useState({}); // id -> 최신 photo
  const [loaded, setLoaded] = useState(false);
  const [detail, setDetail] = useState(null);

  // 저장한 사진의 최신 메타(좋아요 수 등)를 photos에서 가져옴 (삭제/실패해도 멈추지 않게 .catch)
  useEffect(() => {
    let active = true;
    setLoaded(false);
    if (docs.length === 0) {
      setPhotos({});
      setLoaded(true);
      return;
    }
    Promise.all(docs.map(d => COL.photos().doc(d.photoRef || d.id).get().catch(() => null))).then(snaps => withPhotoUrls(snaps.filter(s => s && s.exists).map(s => ({
      id: s.id,
      ...s.data()
    })))).then(rows => {
      if (!active) return;
      const m = {};
      rows.forEach(p => {
        m[p.id] = p;
      });
      setPhotos(m);
      setLoaded(true);
    }).catch(() => {
      if (active) setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [docs.map(d => d.id).join(",")]);
  const list = docs.map(d => photos[d.photoRef || d.id]).filter(Boolean).filter(p => p.category !== "ultrasound" && canSeePhoto(p, user.uid, isAdmin, parent)); // 초음파는 임신 페이지에서만
  const savedSet = new Set(docs.map(d => d.id));
  return /*#__PURE__*/React.createElement("div", {
    className: "p-4 space-y-3 pb-safe"
  }, /*#__PURE__*/React.createElement("h1", {
    className: "sr-only"
  }, "\uC800\uC7A5\uD55C \uC0AC\uC9C4"), /*#__PURE__*/React.createElement("h2", {
    className: "font-bold text-lg text-slate-800 dark:text-white"
  }, "\uD83D\uDD16 \uB0B4 \uC800\uC7A5"), !loaded ? /*#__PURE__*/React.createElement(Spinner, null) : list.length === 0 ? /*#__PURE__*/React.createElement(Card, {
    className: "p-8 text-center text-sm text-slate-400"
  }, "\uC800\uC7A5\uD55C \uC0AC\uC9C4\uC774 \uC5C6\uC5B4\uC694.", /*#__PURE__*/React.createElement("br", null), "\uC0AC\uC9C4\uC758 \u2606 \uB97C \uB204\uB974\uBA74 \uC5EC\uAE30\uC5D0 \uBAA8\uC5EC\uC694.") : /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-3 gap-2"
  }, list.map((p, i) => /*#__PURE__*/React.createElement(PhotoCard, {
    key: p.id,
    photo: p,
    uid: user.uid,
    saved: savedSet.has(p.id),
    onOpen: () => setDetail(i)
  }))), detail != null && /*#__PURE__*/React.createElement(PhotoDetail, {
    list: list,
    index: detail,
    setIndex: setDetail,
    uid: user.uid,
    saved: savedSet,
    onClose: () => setDetail(null)
  }));
};

// 관리자 답장 입력 (편지 작성자와 관리자만 답장을 봄)
const ReplyBox = ({
  letter,
  onSaved
}) => {
  const {
    profile
  } = useAuth();
  const toast = useToast();
  const [text, setText] = useState(letter.reply || "");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setText(letter.reply || "");
  }, [letter.id]);
  const save = async () => {
    if (!text.trim()) {
      toast("답장을 입력해주세요.", "error");
      return;
    }
    setBusy(true);
    try {
      // 직접 쓴 답장 — 또또 자동 답장 표시를 지운다
      const r = {
        reply: text.trim(),
        replyBy: profile && profile.name || "관리자",
        replyAt: TS(),
        replyAuto: false
      };
      await COL.records().doc(letter.id).update(r);
      toast("답장을 남겼어요 💜", "success");
      onSaved && onSaved({
        ...r,
        replyAt: new Date()
      });
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  // 🍼 또또가 (다시) 답장 — 관리자만. 지금 답장을 바꾼다
  const regen = async () => {
    setBusy(true);
    try {
      const r = await askTotoReply(letter.id, true);
      if (!r.reply) throw new Error("또또가 답장하지 못했어요.");
      setText(r.reply);
      toast("🍼 또또가 답장했어요!" + (typeof r.left === "number" ? ` (오늘 ${r.left}번 남음)` : ""), "success");
      onSaved && onSaved({
        reply: r.reply,
        replyBy: r.replyBy,
        replyAt: r.replyAt ? new Date(r.replyAt) : new Date(),
        replyAuto: true,
        replyStage: r.replyStage
      });
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "border-t border-slate-100 dark:border-slate-700 pt-3"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-xs font-medium text-violet-500 mb-1.5"
  }, "\uD83D\uDC9C \uB2F5\uC7A5 \uC4F0\uAE30 (\uC791\uC131\uC790\uB9CC \uBCFC \uC218 \uC788\uC5B4\uC694)"), /*#__PURE__*/React.createElement("textarea", {
    className: inputCls,
    rows: "3",
    value: text,
    onChange: e => setText(e.target.value),
    placeholder: "\uB530\uB73B\uD55C \uB2F5\uC7A5\uC744 \uB0A8\uACA8\uBCF4\uC138\uC694...",
    "aria-label": "\uB2F5\uC7A5 \uB0B4\uC6A9"
  }), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2 mt-2"
  }, /*#__PURE__*/React.createElement(Btn, {
    variant: "lavender",
    onClick: save,
    disabled: busy,
    className: "flex-1 text-sm py-2.5"
  }, busy ? "저장 중..." : letter.reply ? "✍️ 직접 답장 수정" : "✍️ 직접 답장"), /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    onClick: regen,
    disabled: busy,
    className: "flex-1 text-sm py-2.5"
  }, letter.reply ? "🍼 또또가 다시 답장" : "🍼 또또가 답장")), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 mt-1.5"
  }, "\uC0C8 \uD3B8\uC9C0\uC5D0\uB294 \uB610\uB610\uAC00 \uC790\uB3D9 \uB2F5\uC7A5\uD574\uC694 \u2014 10\uAC1C\uC6D4 \uC804\uAE4C\uC9C0\uB294 \uC6B8\uC74C\xB7\uC6C3\uC74C \uC18C\uB9AC\uB85C\uB9CC. \uC9C1\uC811 \uC4F0\uBA74 \uADF8 \uB2F5\uC7A5\uC73C\uB85C \uBC14\uB00C\uC5B4\uC694."));
};

/* ========================================================================
   22-b. 💌 편지 (아기에게 보내는 편지 + 이미지 첨부)
      records 컬렉션에 type:"letter" 로 저장 (보안규칙/리스너 재사용)
   ======================================================================== */
const Letters = () => {
  const {
    user,
    profile,
    isAdmin
  } = useAuth();
  const confirm = useConfirm();
  const all = useRecords("letter", 100);
  const visible = all && all.filter(l => canSeeLetter(l, user.uid, isAdmin)); // 공개 범위 필터
  const [who, setWho] = useState("all"); // 등록자별 필터
  const items = visible && (who === "all" ? visible : visible.filter(l => l.createdBy === who));
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState(null); // 수정할 편지
  const [viewing, setViewing] = useState(null); // 열람할 편지
  const baby = useBaby();
  const toast = useToast();
  /* 바로 바뀐 것처럼 보이게 (가족 정보 실시간 갱신이 늦거나 없어도).
     새 편지에 답장할지는 함수가 DB 의 값을 보고 정한다 */
  const [autoLocal, setAutoLocal] = useState(null);
  const autoOn = autoLocal != null ? autoLocal : !(baby && baby.autoReply === false);
  const toggleAuto = async () => {
    try {
      await COL.settings().set({
        autoReply: !autoOn
      }, {
        merge: true
      });
      setAutoLocal(!autoOn);
      toast(autoOn ? "또또 자동 답장을 껐어요." : "🍼 또또 자동 답장을 켰어요.", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    }
  };
  // 또또 답장이 나중에 도착하면(실시간 갱신) 열어 둔 편지에도 반영
  useEffect(() => {
    if (!viewing || !all) return;
    const f = all.find(l => l.id === viewing.id);
    if (f && f.reply && f.reply !== viewing.reply) setViewing(f);
  }, [all]);

  // 등록자 목록 (보이는 편지 기준)
  const authors = useMemo(() => {
    const m = new Map();
    (visible || []).forEach(l => {
      if (l.createdBy) m.set(l.createdBy, l.creatorName || "이름없음");
    });
    return [...m.entries()];
  }, [visible]);
  const openNew = () => {
    setEditing(null);
    setEditorOpen(true);
  };
  const openEdit = l => {
    setEditing(l);
    setEditorOpen(true);
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "p-4 space-y-4 pb-safe"
  }, /*#__PURE__*/React.createElement("h1", {
    className: "sr-only"
  }, "\uD3B8\uC9C0"), /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h2", {
    className: "font-bold text-lg text-slate-800 dark:text-white"
  }, "\uD83D\uDC8C \uD3B8\uC9C0"), /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-400"
  }, "\uC6B0\uB9AC \uC544\uAE30\uC5D0\uAC8C \uB9C8\uC74C\uC744 \uB0A8\uACA8\uBCF4\uC138\uC694")), /*#__PURE__*/React.createElement(Btn, {
    onClick: openNew,
    className: "text-sm py-2 px-3"
  }, "+ \uD3B8\uC9C0 \uC4F0\uAE30")), isAdmin && /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: toggleAuto,
    "aria-pressed": autoOn,
    className: "w-full text-left text-xs rounded-xl px-3 py-2 " + (autoOn ? "bg-violet-50 text-violet-600 dark:bg-violet-900/30 dark:text-violet-200" : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300")
  }, "\uD83C\uDF7C \uB610\uB610 \uC790\uB3D9 \uB2F5\uC7A5 ", autoOn ? "켜짐" : "꺼짐", " \xB7 ", /*#__PURE__*/React.createElement("span", {
    className: "underline"
  }, autoOn ? "끄기" : "켜기"), /*#__PURE__*/React.createElement("span", {
    className: "block text-[12px] opacity-80 mt-0.5"
  }, "\uC0C8 \uD3B8\uC9C0\uC5D0 \uB610\uB610\uAC00 \uB2F5\uC7A5\uD574\uC694 \xB7 10\uAC1C\uC6D4 \uC804\uAE4C\uC9C0\uB294 \uBBF8\uB9AC \uB9CC\uB4E0 \uC6B8\uC74C\xB7\uC6C3\uC74C 30\uAC00\uC9C0 \uC911 \uD558\uB098, \uADF8 \uB4A4\uC5D4 \uB098\uC774\uC5D0 \uB9DE\uB294 \uB9D0\uD22C (\uAD00\uB9AC\uC790\uB9CC \uBC14\uAFC0 \uC218 \uC788\uC5B4\uC694)")), authors.length > 1 && /*#__PURE__*/React.createElement("select", {
    value: who,
    onChange: e => setWho(e.target.value),
    "aria-label": "\uB4F1\uB85D\uC790\uBCC4 \uBCF4\uAE30",
    className: inputCls + " py-2 text-sm"
  }, /*#__PURE__*/React.createElement("option", {
    value: "all"
  }, "\u270D\uFE0F \uC804\uCCB4 \uB4F1\uB85D\uC790"), authors.map(([uid, nm]) => /*#__PURE__*/React.createElement("option", {
    key: uid,
    value: uid
  }, nm))), !items ? /*#__PURE__*/React.createElement(Spinner, null) : items.length === 0 ? /*#__PURE__*/React.createElement(Card, {
    className: "p-8 text-center text-sm text-slate-400"
  }, "\uC544\uC9C1 \uD3B8\uC9C0\uAC00 \uC5C6\uC5B4\uC694.", /*#__PURE__*/React.createElement("br", null), "\uCCAB \uD3B8\uC9C0\uB97C \uB0A8\uACA8\uBCF4\uC138\uC694 \uD83D\uDC9B") : /*#__PURE__*/React.createElement("div", {
    className: "space-y-3"
  }, items.map(l => /*#__PURE__*/React.createElement(Card, {
    key: l.id,
    className: "overflow-hidden active:scale-[.99] transition"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => setViewing(l),
    className: "block w-full text-left"
  }, l.image && /*#__PURE__*/React.createElement("img", {
    src: l.image,
    alt: "",
    className: "w-full max-h-48 object-cover"
  }), /*#__PURE__*/React.createElement("div", {
    className: "p-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between mb-1 gap-2"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white truncate"
  }, isPrivate(l) && "🔒 ", l.title || "(제목 없음)"), /*#__PURE__*/React.createElement("div", {
    className: "flex items-center gap-1 shrink-0"
  }, l.reply && (isAdmin || l.createdBy === user.uid) && /*#__PURE__*/React.createElement("span", {
    className: "text-[12px] bg-violet-100 text-violet-600 dark:bg-violet-900/40 rounded-full px-1.5 py-0.5"
  }, l.replyAuto ? "🍼 답장" : "💜 답장"), l.image && /*#__PURE__*/React.createElement("span", {
    className: "text-xs text-slate-300"
  }, "\uD83D\uDDBC\uFE0F"))), /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-500 dark:text-slate-300 line-clamp-2",
    style: {
      display: "-webkit-box",
      WebkitLineClamp: 2,
      WebkitBoxOrient: "vertical",
      overflow: "hidden"
    }
  }, l.body), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 mt-2"
  }, "\uD83D\uDC9B ", l.creatorName, " \xB7 ", fmtDateTime(l.at), isPrivate(l) && " · 나만보기")))))), /*#__PURE__*/React.createElement(Modal, {
    open: !!viewing,
    onClose: () => setViewing(null),
    title: "\uD83D\uDC8C \uD3B8\uC9C0"
  }, viewing && /*#__PURE__*/React.createElement("div", {
    className: "space-y-3"
  }, viewing.image && /*#__PURE__*/React.createElement("img", {
    src: viewing.image,
    alt: "\uCCA8\uBD80 \uC774\uBBF8\uC9C0",
    className: "w-full rounded-xl"
  }), /*#__PURE__*/React.createElement("h3", {
    className: "text-lg font-bold text-slate-800 dark:text-white"
  }, viewing.title || "(제목 없음)"), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uD83D\uDC9B ", viewing.creatorName, " \xB7 ", fmtDateTime(viewing.at)), /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed"
  }, viewing.body), viewing.reply && (isAdmin || viewing.createdBy === user.uid) && /*#__PURE__*/React.createElement("div", {
    className: "bg-violet-50 dark:bg-violet-900/20 rounded-xl p-3"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-violet-500 mb-1"
  }, viewing.replyAuto ? "🍼" : "💜", " ", viewing.replyBy || "관리자", "\uC758 \uB2F5\uC7A5 \xB7 ", fmtDateTime(viewing.replyAt)), /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap"
  }, viewing.reply)), isAdmin && /*#__PURE__*/React.createElement(ReplyBox, {
    letter: viewing,
    onSaved: r => setViewing({
      ...viewing,
      ...r
    })
  }), (isAdmin || viewing.createdBy === user.uid) && /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2 pt-2"
  }, /*#__PURE__*/React.createElement(Btn, {
    variant: "lavender",
    className: "flex-1 text-sm py-2.5",
    onClick: () => {
      const l = viewing;
      setViewing(null);
      openEdit(l);
    }
  }, "\u270F\uFE0F \uC218\uC815"), /*#__PURE__*/React.createElement(Btn, {
    variant: "danger",
    className: "flex-1 text-sm py-2.5",
    onClick: async () => {
      if (await confirm("이 편지를 삭제할까요?")) {
        deleteRecord(viewing.id);
        if (viewing.createdBy) COL.users().doc(viewing.createdBy).update({
          letterCount: SV.increment(-1)
        }).catch(() => {});
        setViewing(null);
      }
    }
  }, "\uD83D\uDDD1\uFE0F \uC0AD\uC81C")))), /*#__PURE__*/React.createElement(LetterEditor, {
    open: editorOpen,
    onClose: () => setEditorOpen(false),
    letter: editing
  }));
};

// 편지 작성/수정 모달
const LetterEditor = ({
  open,
  onClose,
  letter
}) => {
  const {
    user,
    profile
  } = useAuth();
  const toast = useToast();
  const baby = useBaby();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [image, setImage] = useState(null); // dataURL
  const [vis, setVis] = useState("private"); // 편지는 기본 나만보기
  const [busy, setBusy] = useState(false);
  const fileRef = useRef();
  const camRef = useRef();
  useEffect(() => {
    if (!open) return;
    setTitle(letter && letter.title || "");
    setBody(letter && letter.body || "");
    setImage(letter && letter.image || null);
    setVis(letter ? letter.vis === "public" ? "public" : "private" : "private");
    setBusy(false);
  }, [open, letter && letter.id]);
  const pickImage = async e => {
    const f = (e.target.files || [])[0];
    if (!f) return;
    try {
      setBusy(true);
      setImage(await compressToDataURL(f));
    } catch (ex) {
      toast(errMsg(ex), "error");
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (!body.trim() && !title.trim()) {
      toast("내용을 입력해주세요.", "error");
      return;
    }
    setBusy(true);
    try {
      if (letter) {
        await COL.records().doc(letter.id).update({
          title,
          body,
          image: image || null,
          vis
        });
        toast("편지를 수정했어요.", "success");
      } else {
        const ref = await addRecord("letter", {
          title,
          body,
          image: image || null,
          vis,
          at: TS()
        }, user, profile);
        if (ref && ref.id) notifyPush("letter", ref.id); // 📣 가족에게 (나만보기면 관리자에게만)
        // 🍼 또또 자동 답장 — 기다리지 않는다. 함수가 없거나 실패해도 편지는 이미 저장됐다
        if (ref && ref.id && !(baby && baby.autoReply === false)) {
          askTotoReply(ref.id, false).then(r => {
            if (r && r.reply) {
              notifyPush("reply", ref.id);
              toast("🍼 또또가 답장했어요! 편지를 열어 보세요." + (typeof r.left === "number" ? ` (오늘 ${r.left}번 남음)` : ""), "success");
            }
          }) // 📣 답장 알림은 서버가 ~15초 뒤에 보낸다
          .catch(() => {});
        }
        // 편지 횟수 +1 (메달용)
        await COL.users().doc(user.uid).update({
          letterCount: SV.increment(1)
        }).catch(() => {});
        toast("편지를 남겼어요 💛", "success");
      }
      onClose();
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  return /*#__PURE__*/React.createElement(Modal, {
    open: open,
    onClose: onClose,
    title: letter ? "✏️ 편지 수정" : "💌 편지 쓰기"
  }, /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement(ChipGroup, {
    label: "\uACF5\uAC1C \uBC94\uC704",
    value: vis,
    onChange: setVis,
    options: [{
      value: "private",
      label: "🔒 나만보기"
    }, {
      value: "public",
      label: "🌐 전체공개"
    }]
  }), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 -mt-1"
  }, "\uB098\uB9CC\uBCF4\uAE30\uB294 \uBCF8\uC778\uACFC \uAD00\uB9AC\uC790(\uC5C4\uB9C8\xB7\uC544\uBE60)\uB9CC \uBCFC \uC218 \uC788\uC5B4\uC694."), /*#__PURE__*/React.createElement(Field, {
    label: "\uC81C\uBAA9"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: title,
    onChange: e => setTitle(e.target.value),
    placeholder: "\uC0AC\uB791\uD558\uB294 \uC6B0\uB9AC \uC544\uAE30\uC5D0\uAC8C"
  })), /*#__PURE__*/React.createElement(Field, {
    label: "\uB0B4\uC6A9"
  }, /*#__PURE__*/React.createElement("textarea", {
    className: inputCls,
    rows: "7",
    value: body,
    onChange: e => setBody(e.target.value),
    placeholder: "\uC624\uB298 \uB108\uC5D0\uAC8C \uD558\uACE0 \uC2F6\uC740 \uC774\uC57C\uAE30\uB97C \uC801\uC5B4\uBCF4\uC138\uC694..."
  })), /*#__PURE__*/React.createElement("input", {
    ref: fileRef,
    type: "file",
    accept: "image/*",
    onChange: pickImage,
    className: "hidden"
  }), /*#__PURE__*/React.createElement("input", {
    ref: camRef,
    type: "file",
    accept: "image/*",
    capture: "environment",
    onChange: pickImage,
    className: "hidden"
  }), image ? /*#__PURE__*/React.createElement("div", {
    className: "relative"
  }, /*#__PURE__*/React.createElement("img", {
    src: image,
    alt: "\uCCA8\uBD80 \uBBF8\uB9AC\uBCF4\uAE30",
    className: "w-full rounded-xl"
  }), /*#__PURE__*/React.createElement("button", {
    onClick: () => setImage(null),
    "aria-label": "\uC774\uBBF8\uC9C0 \uC81C\uAC70",
    className: "absolute top-0 right-0 w-11 h-11 flex items-center justify-center text-white text-lg"
  }, /*#__PURE__*/React.createElement("span", {
    className: "w-8 h-8 rounded-full bg-black/50 flex items-center justify-center",
    "aria-hidden": "true"
  }, "\xD7"))) : /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-3"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => fileRef.current.click(),
    className: "border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-2xl py-5 text-center text-slate-400 hover:border-teal-400 hover:text-teal-500 transition"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-2xl mb-1",
    "aria-hidden": "true"
  }, "\uD83D\uDDBC\uFE0F"), /*#__PURE__*/React.createElement("p", {
    className: "text-sm"
  }, "\uC0AC\uC9C4 \uCCA8\uBD80")), /*#__PURE__*/React.createElement("button", {
    onClick: () => camRef.current.click(),
    className: "border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-2xl py-5 text-center text-slate-400 hover:border-teal-400 hover:text-teal-500 transition"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-2xl mb-1",
    "aria-hidden": "true"
  }, "\uD83D\uDCF7"), /*#__PURE__*/React.createElement("p", {
    className: "text-sm"
  }, "\uC0AC\uC9C4 \uCD2C\uC601"))), /*#__PURE__*/React.createElement(Btn, {
    onClick: save,
    disabled: busy,
    className: "w-full"
  }, busy ? "저장 중..." : letter ? "수정 저장" : "편지 남기기")));
};

/* ========================================================================
   22-d. 🏅 메달 (성과 배지)
   ======================================================================== */
const MedalGrid = ({
  u
}) => {
  const s = medalStats(u);
  return /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-3 gap-2",
    role: "list",
    "aria-label": `메달 · 접속 ${s.login}일 · 편지 ${s.letter}회`
  }, MEDALS.map(m => {
    const val = s[m.type];
    const got = val >= m.goal;
    const pct = Math.min(100, Math.round(val / m.goal * 100));
    return /*#__PURE__*/React.createElement("div", {
      key: m.id,
      role: "listitem",
      className: `rounded-xl p-2 text-center border ${got ? "bg-amber-50 border-amber-200 dark:bg-amber-900/20 dark:border-amber-800" : "bg-slate-50 border-slate-100 dark:bg-slate-700/40 dark:border-slate-700"}`
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-2xl",
      "aria-hidden": "true",
      style: got ? {} : {
        filter: "grayscale(1)",
        opacity: 0.45
      }
    }, m.icon), /*#__PURE__*/React.createElement("p", {
      className: "text-[12px] font-medium text-slate-700 dark:text-slate-200 mt-0.5 leading-tight"
    }, m.name), /*#__PURE__*/React.createElement("p", {
      className: "text-[12px] text-slate-400"
    }, m.desc), /*#__PURE__*/React.createElement("div", {
      className: "h-1 bg-slate-200 dark:bg-slate-600 rounded mt-1 overflow-hidden",
      role: "progressbar",
      "aria-label": `${m.name} 진행`,
      "aria-valuemin": 0,
      "aria-valuemax": m.goal,
      "aria-valuenow": Math.min(val, m.goal)
    }, /*#__PURE__*/React.createElement("div", {
      className: "h-full bg-amber-400",
      style: {
        width: pct + "%"
      }
    })), /*#__PURE__*/React.createElement("p", {
      className: "text-[12px] text-slate-400 mt-0.5"
    }, Math.min(val, m.goal), "/", m.goal));
  }));
};
/* 🎂 기념일 축하 카드 — 한 달 · 50일 · 100일 · 6개월 · 200일 · 300일 · 돌.
   그날부터 3일 동안 홈(관람자는 갤러리 위)에 뜬다. 날 수는 백일 셈법(태어난 날 = 1일). */
const MilestoneCard = () => {
  const baby = useBaby();
  const now = useNow(60000);
  const r = milestoneNow(baby && baby.birthDate, ymd(new Date(now)));
  if (!r.current) return null;
  return /*#__PURE__*/React.createElement(MilestoneCardBody, {
    baby: baby,
    m: r.current
  });
};
const MilestoneCardBody = ({
  baby,
  m
}) => {
  const growths = useRecords("growth", 60); // 축하하는 3일 동안만 읽는다
  const name = baby && baby.name || "아기";
  const ws = (growths || []).filter(g => g.weight != null && Number.isFinite(Number(g.weight))).sort((a, b) => (toDate(a.at) || 0) - (toDate(b.at) || 0));
  const first = ws[0],
    last = ws[ws.length - 1];
  const gain = first && last && first !== last ? Math.round((Number(last.weight) - Number(first.weight)) * 100) / 100 : null;
  const openSlides = () => {
    ssSet("toto-ss-filter", {
      range: "custom",
      from: baby.birthDate,
      to: m.date,
      people: [],
      kind: "photo"
    });
    try {
      sessionStorage.setItem("toto-open-slide", "1");
    } catch (e) {}
    window.dispatchEvent(new Event("toto-open-slide"));
    if (!/^#\/gallery/.test(location.hash) && document.querySelector(".app-shell nav")) location.hash = "#/gallery";
  };
  return /*#__PURE__*/React.createElement(Card, {
    className: "milestone-card p-5 text-center bg-gradient-to-br from-amber-50 via-rose-50 to-violet-50 dark:from-slate-800 dark:to-slate-800 ring-2 ring-amber-200 dark:ring-amber-700"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-5xl",
    "aria-hidden": "true"
  }, m.emoji), /*#__PURE__*/React.createElement("h2", {
    className: "text-xl font-bold text-slate-800 dark:text-white mt-1"
  }, name, " ", m.label, " \uCD95\uD558\uD574\uC694! \uD83C\uDF89"), /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-500 dark:text-slate-300 mt-1"
  }, fmtDot(new Date(baby.birthDate + "T00:00:00")), " \u2192 ", fmtDot(new Date(m.date + "T00:00:00")), " \xB7 ", dayCount(baby.birthDate, m.date), "\uC77C\uC9F8"), first && last && first !== last && /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-600 dark:text-slate-200 mt-2"
  }, "\u2696\uFE0F ", first.weight, "kg \u2192 ", /*#__PURE__*/React.createElement("b", null, last.weight, "kg"), gain != null && gain > 0 ? ` (+${gain}kg)` : ""), /*#__PURE__*/React.createElement(Btn, {
    onClick: openSlides,
    className: "w-full mt-3"
  }, "\uD83D\uDCF8 \uADF8\uB3D9\uC548 \uC0AC\uC9C4 \uC2AC\uB77C\uC774\uB4DC\uC1FC"));
};

/* 🎉 새 메달 축하 팝업 (모든 역할 공통)
   예전엔 토스트였고 처음 열 때는 건너뛰어서, 앱을 여는 순간 생기는 접속 메달은
   한 번도 축하받지 못했다. 이제 이 기기에서 아직 축하하지 않은 메달을 하나씩
   팝업으로 보여 준다 (본 메달은 기기에 기억 — 꺼도 다시 안 뜬다). */
const MedalWatcher = () => {
  const {
    user,
    profile
  } = useAuth();
  const key = user ? "toto-medals-seen:" + user.uid : null;
  const readSeen = () => {
    try {
      const v = JSON.parse(localStorage.getItem(key) || "null");
      return Array.isArray(v) ? v : null;
    } catch (e) {
      return null;
    }
  };
  const [queue, setQueue] = useState([]);
  useEffect(() => {
    if (!profile || !key) return;
    const fresh = newMedals(profile, readSeen());
    if (fresh.length) setQueue(q => [...q, ...fresh.filter(m => !q.some(x => x.id === m.id))]);
  }, [key, profile && (profile.loginDays || []).length, profile && profile.letterCount]);
  const cur = queue[0];
  const done = () => {
    if (!cur) return;
    try {
      const seen = readSeen() || [];
      if (!seen.includes(cur.id)) localStorage.setItem(key, JSON.stringify([...seen, cur.id]));
    } catch (e) {/* 저장 못 해도 닫는다 */}
    setQueue(q => q.slice(1));
  };
  if (!cur) return null;
  return /*#__PURE__*/React.createElement(Modal, {
    open: true,
    onClose: done,
    title: "\uD83C\uDF89 \uC0C8 \uBA54\uB2EC!"
  }, /*#__PURE__*/React.createElement("div", {
    className: "medal-pop text-center space-y-2 py-2"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-6xl",
    "aria-hidden": "true"
  }, cur.icon), /*#__PURE__*/React.createElement("p", {
    className: "text-lg font-bold text-slate-800 dark:text-white"
  }, cur.name), /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-500 dark:text-slate-300"
  }, cur.desc, " \uB2EC\uC131! \uB610\uB610\uAC00 \uACE0\uB9C8\uC6CC\uD574\uC694 \uD83D\uDC9B"), /*#__PURE__*/React.createElement(Btn, {
    onClick: done,
    className: "w-full mt-3"
  }, queue.length > 1 ? `고마워요 · 다음 메달 (${queue.length - 1})` : "고마워요 🎉")));
};
const MyMedals = () => {
  const {
    profile
  } = useAuth();
  const s = medalStats(profile);
  return /*#__PURE__*/React.createElement(Card, {
    className: "p-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between mb-3"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white"
  }, "\uD83C\uDFC5 \uB0B4 \uBA54\uB2EC"), /*#__PURE__*/React.createElement("span", {
    className: "text-xs text-slate-400"
  }, "\uC811\uC18D ", s.login, "\uC77C \xB7 \uD3B8\uC9C0 ", s.letter, "\uD68C")), /*#__PURE__*/React.createElement(MedalGrid, {
    u: profile
  }));
};

/* 👀 가족 접속 현황 — 누가 오늘·이번 주에 들어왔나, 마지막 접속은 언제인가.
   하루 한 번 앱을 열 때 DB 가 남긴 날짜(login_days)와 시각(last_login)으로 센다 */
const AccessOverview = ({
  users,
  onOpen
}) => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  const s = accessSummary(users || [], now);
  const WD = ["일", "월", "화", "수", "목", "금", "토"];
  const labels = Array.from({
    length: 7
  }, (_, i) => WD[new Date(now.getTime() - (6 - i) * 86400000 + 9 * 3600000).getUTCDay()]);
  return /*#__PURE__*/React.createElement(Card, {
    className: "access-overview p-4 space-y-3"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white"
  }, "\uD83D\uDC40 \uC811\uC18D \uD604\uD669"), /*#__PURE__*/React.createElement("span", {
    className: "text-xs text-slate-500 dark:text-slate-300"
  }, "\uC624\uB298 ", /*#__PURE__*/React.createElement("b", null, s.todayCount), "\uBA85 \xB7 \uC774\uBC88 \uC8FC ", /*#__PURE__*/React.createElement("b", null, s.weekCount), "\uBA85")), /*#__PURE__*/React.createElement("div", {
    className: "space-y-1.5"
  }, s.rows.map(r => /*#__PURE__*/React.createElement("div", {
    key: r.uid,
    className: "access-row"
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => onOpen && onOpen((users || []).find(u => u.uid === r.uid)),
    className: "w-full flex items-center gap-2 text-left min-h-[44px]",
    "aria-label": `${r.name} 마지막 접속 ${r.ago}, 최근 7일 중 ${r.weekDays}일`
  }, /*#__PURE__*/React.createElement("span", {
    className: "w-2 h-2 rounded-full shrink-0 " + (r.today ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"),
    "aria-hidden": "true"
  }), /*#__PURE__*/React.createElement("span", {
    className: "text-sm text-slate-700 dark:text-slate-200 truncate flex-1"
  }, r.name), /*#__PURE__*/React.createElement("span", {
    className: "flex gap-0.5 shrink-0",
    "aria-hidden": "true"
  }, r.week.map((on, i) => /*#__PURE__*/React.createElement("span", {
    key: i,
    title: labels[i],
    className: "w-3 h-3 rounded-sm " + (on ? "bg-teal-400" : "bg-slate-100 dark:bg-slate-700")
  }))), /*#__PURE__*/React.createElement("span", {
    className: "text-[12px] text-slate-500 dark:text-slate-400 w-16 text-right shrink-0"
  }, r.ago))))), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uCE78 7\uAC1C = \uCD5C\uADFC 7\uC77C (", labels[0], "\u2192", labels[6], "). \uC571\uC744 \uC5F0 \uB0A0\uB9CC \uCE60\uD574\uC838\uC694. \uC774\uB984\uC744 \uB204\uB974\uBA74 \uC790\uC138\uD788 \uBD10\uC694."));
};

// 사용자별 현황 (접속기록 + 활동기록)
const UserStatusModal = ({
  open,
  onClose,
  u
}) => {
  const [recs, setRecs] = useState(null);
  const [photoN, setPhotoN] = useState(0);
  useEffect(() => {
    if (!open || !u) return;
    setRecs(null);
    setPhotoN(0);
    Promise.all([COL.records().where("createdBy", "==", u.uid).limit(300).get(), COL.photos().where("uploadedBy", "==", u.uid).limit(300).get()]).then(([rs, ps]) => {
      setRecs(rs.docs.map(d => ({
        id: d.id,
        ...d.data()
      })).filter(r => !r.deleted_at));
      setPhotoN(ps.size);
    }).catch(() => setRecs([]));
  }, [open, u && u.uid]);
  if (!u) return null;
  const cnt = t => (recs || []).filter(r => r.type === t).length;
  const recentDays = (u.loginDays || []).slice().sort().reverse().slice(0, 14);
  const recent = [...(recs || [])].sort((a, b) => toDate(b.createdAt || b.at) - toDate(a.createdAt || a.at)).slice(0, 12);
  const TLABEL = {
    feeding: "🍼 수유",
    sleep: "😴 수면",
    diaper: "👶 기저귀",
    pump: "🤱 유축",
    solid: "🥣 이유식",
    med: "💊 투약",
    growth: "📏 성장",
    health: "🩺 건강",
    milestone: "📖 다이어리",
    letter: "💌 편지",
    prenatal: "🔬 초음파"
  };
  return /*#__PURE__*/React.createElement(Modal, {
    open: open,
    onClose: onClose,
    title: `${u.name} 현황`
  }, /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-400"
  }, u.email, " \xB7 ", roleLabel(u.role))), /*#__PURE__*/React.createElement(MedalGrid, {
    u: u
  }), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h4", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200 mb-1"
  }, "\uD83D\uDDD3\uFE0F \uC811\uC18D \uAE30\uB85D \xB7 \uCD1D ", (u.loginDays || []).length, "\uC77C", u.lastLogin ? ` · 마지막 ${timeAgo(u.lastLogin, new Date())}` : ""), recentDays.length === 0 ? /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-400"
  }, "\uAE30\uB85D \uC5C6\uC74C") : /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap gap-1"
  }, recentDays.map(d => /*#__PURE__*/React.createElement("span", {
    key: d,
    className: "text-[12px] bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 rounded px-1.5 py-0.5"
  }, d.slice(5))))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h4", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200 mb-1"
  }, "\uD83D\uDCCA \uD65C\uB3D9 \uAE30\uB85D"), recs == null ? /*#__PURE__*/React.createElement(Spinner, null) : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-4 gap-2 text-center"
  }, [["feeding", "수유"], ["sleep", "수면"], ["diaper", "기저귀"], ["pump", "유축"], ["solid", "이유식"], ["med", "투약"], ["growth", "성장"], ["health", "건강"], ["milestone", "다이어리"], ["letter", "편지"]].map(([t, l]) => /*#__PURE__*/React.createElement("div", {
    key: t,
    className: "bg-slate-50 dark:bg-slate-700/40 rounded-lg py-1.5"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200"
  }, t === "letter" ? u.letterCount || cnt("letter") : cnt(t)), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, l))), /*#__PURE__*/React.createElement("div", {
    className: "bg-slate-50 dark:bg-slate-700/40 rounded-lg py-1.5"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200"
  }, photoN), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uC0AC\uC9C4"))), recent.length > 0 && /*#__PURE__*/React.createElement("ul", {
    className: "mt-3 divide-y divide-slate-100 dark:divide-slate-700"
  }, recent.map(r => /*#__PURE__*/React.createElement("li", {
    key: r.id,
    className: "flex items-center justify-between py-1.5 text-xs"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-slate-600 dark:text-slate-300"
  }, TLABEL[r.type] || r.type), /*#__PURE__*/React.createElement("span", {
    className: "text-slate-400"
  }, fmtDateTime(r.createdAt || r.at)))))))));
};

/* ========================================================================
   23. 설정 탭 (관리자 계정 관리 + 아기 정보)
   ======================================================================== */
/* 새 버전이 준비되면 위에 띄우는 배너 — 사용자가 설정을 뒤지지 않아도 되게 */
const UpdateBanner = () => {
  const [ready, setReady] = useState(!!window.__swWaiting);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const on = () => setReady(true);
    window.addEventListener("toto:update-ready", on);
    return () => window.removeEventListener("toto:update-ready", on);
  }, []);
  if (!ready) return null;
  const apply = () => {
    setBusy(true);
    try {
      if (window.__swWaiting) window.__swWaiting.postMessage({
        type: "SKIP_WAITING"
      });else location.reload();
    } catch (e) {
      location.reload();
    }
    // 혹시 신호가 먹히지 않으면 직접 새로고침
    setTimeout(() => location.reload(), 2500);
  };
  return /*#__PURE__*/React.createElement(Portal, null, /*#__PURE__*/React.createElement("div", {
    className: "fixed left-0 right-0 z-[150] px-4",
    style: {
      top: "calc(env(safe-area-inset-top) + 10px)"
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "max-w-[430px] mx-auto flex items-center gap-3 rounded-2xl bg-slate-900/95 text-white px-4 py-3 shadow-lg backdrop-blur"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-sm flex-1"
  }, "\uC0C8 \uBC84\uC804\uC774 \uC788\uC2B5\uB2C8\uB2E4"), /*#__PURE__*/React.createElement("button", {
    onClick: apply,
    disabled: busy,
    className: "text-sm font-bold bg-teal-400 text-slate-900 rounded-xl px-3.5 min-h-[44px] disabled:opacity-60"
  }, busy ? "적용 중…" : "업데이트"))));
};

/* ── DB 연결 배너 ──────────────────────────────────────────────────
   조회가 하나라도 실패해 있으면 머리글 아래에 띄운다. 오프라인이면 그
   말을 하고, 연결되면 자동으로 다시 조회한다. 로그인 만료는 "다시 시도"
   로 안 풀리므로 로그아웃 버튼을 준다. */
const DbHealthBanner = () => {
  const {
    failedCount,
    lastError
  } = useDbHealth();
  const online = useOnline();
  if (failedCount === 0 && online) return null;
  const expired = failedCount > 0 && isAuthExpired(lastError);
  const text = !online ? "오프라인이에요. 연결되면 다시 불러올게요." : expired ? "로그인이 만료됐어요. 다시 로그인해 주세요." : "서버에 연결하지 못했어요. 보이는 기록이 전부가 아닐 수 있어요.";
  return /*#__PURE__*/React.createElement("div", {
    role: "alert",
    className: "shrink-0 px-4 pt-2"
  }, /*#__PURE__*/React.createElement("div", {
    className: "max-w-[430px] mx-auto flex items-center gap-3 rounded-2xl bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-200 px-4 py-2.5 text-sm"
  }, /*#__PURE__*/React.createElement("span", {
    "aria-hidden": "true"
  }, online ? "⚠️" : "📴"), /*#__PURE__*/React.createElement("span", {
    className: "flex-1 leading-snug"
  }, text), online && (expired ? /*#__PURE__*/React.createElement("button", {
    onClick: () => signOutApp(),
    className: "font-bold text-amber-700 dark:text-amber-200 min-h-[44px] px-2 -mr-2 shrink-0"
  }, "\uB85C\uADF8\uC544\uC6C3") : /*#__PURE__*/React.createElement("button", {
    onClick: () => dbHealth.retry(),
    className: "font-bold text-amber-700 dark:text-amber-200 min-h-[44px] px-2 -mr-2 shrink-0"
  }, "\uB2E4\uC2DC \uC2DC\uB3C4"))));
};

/* ========================================================================
   D-day 위젯 — Scriptable 코드와 전체화면 링크를 우리 아기 값으로 만들어 준다
   ======================================================================== */
/* 아이폰에서 Supabase SQL 편집기에 긴 SQL 을 붙여넣으면 사파리가 버벅여
   아예 안 들어간다. GitHub 을 열어 텍스트를 선택하는 것도 고생이다.
   그래서 조각을 앱 안에 두고 한 번 눌러 복사하게 한다.
   SQL 자체는 공개 저장소에 있는 것과 같고 비밀값이 아니다. */
const SQL_DONE_KEY = "toto-sql-done";
const DbFixCard = () => {
  const toast = useToast();
  const pack = typeof window !== "undefined" && window.TotoSQL || null;
  const [open, setOpen] = useState(false);
  const [show, setShow] = useState(null); // 클립보드가 막혔을 때 보여줄 조각
  const [done, setDone] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(SQL_DONE_KEY) || "[]");
    } catch (e) {
      return [];
    }
  });

  /* 적용 상태: null=확인중 · true=적용됨 · false=아직 · "unknown"=확인 실패
     '복사 버튼을 눌렀는지' 로 판단하면, 다른 기기에서 적용했을 때 거짓말을
     한다. 그래서 그 함수가 DB 에 있는지 직접 불러본다. */
  const [applied, setApplied] = useState({
    s004: null,
    s005: null,
    s006: null
  });
  useEffect(() => {
    let alive = true;
    const probe = async (fn, args) => {
      try {
        const {
          error
        } = await sb.rpc(fn, args);
        if (!error) return true;
        const m = (error.message || "") + " " + (error.code || "");
        // 함수가 없을 때 PostgREST 는 PGRST202 / "Could not find the function" 로 답한다
        if (/PGRST202|could not find the function|does not exist/i.test(m)) return false;
        return "unknown"; // 권한·네트워크 문제는 '아직'이라고 단정하지 않는다
      } catch (e) {
        return "unknown";
      }
    };
    (async () => {
      const [s004, s005, s006a, s006b, s006c, s006d, s006e, s006f, s006g] = await Promise.all([probe("invite_code_exists", {
        p_code: ""
      }), probe("can_read_media_path", {
        p: ""
      }),
      // 006 에 나중에 더한 함수들로 묻는다 — 예전 006 만 적용했으면 다시 실행하라고 보인다
      probe("pending_info", undefined),
      // 9장 관람자 사진 승인
      probe("toto_reply_left", undefined),
      // 10장 또또 답장 하루 5번
      probe("media_view_stats", {
        p_media: null
      }),
      // 11장 사진 조회수
      probe("usage_info", undefined),
      // 13장 전송량 추정
      probe("push_self", undefined),
      // 14장 새 소식 알림
      probe("media_flag_resolve", {
        p_media: null,
        p_action: "restore"
      }),
      // 15장 가리기 요청
      (async () => {
        // 12장 사진 댓글 (표)
        try {
          const {
            error
          } = await sb.from("media_comments").select("id").limit(1);
          if (!error) return true;
          return /PGRST205|42P01|could not find the table|does not exist/i.test(`${error.code || ""} ${error.message || ""}`) ? false : "unknown";
        } catch (e) {
          return "unknown";
        }
      })()]);
      const parts = [s006a, s006b, s006c, s006d, s006e, s006f, s006g];
      const s006 = parts.every(v => v === true) ? true : parts.some(v => v === false) ? false : "unknown";
      // 006 이 막 적용됐으면 앱 전체가 새 기능을 쓰도록 다시 묻는다
      if (s006 === true) albumFeat.probe(true);
      if (alive) setApplied({
        s004,
        s005,
        s006
      });
    })();
    return () => {
      alive = false;
    };
  }, []);
  if (!pack || !pack.chunks || !pack.chunks.length) return null;

  /* 조각 묶기: label 이 없는 옛 조각 = 004·005, pack.album(또는 label 에 006) = 앨범 단계.
     모르는 label 의 조각이 오면 그 이름 그대로 따로 보여준다 (src/lib/album.ts). */
  const groups = AL.groupSqlChunks(pack.chunks);
  const baseChunks = (groups.find(g => g.label === "004·005 보안 수정") || {
    chunks: []
  }).chunks;
  const albumPack = pack.album && Array.isArray(pack.album.chunks) && pack.album.chunks.length ? {
    label: pack.album.label || "006 앨범",
    chunks: pack.album.chunks.map(c => ({
      ...c,
      label: c.label || pack.album.label || "006 앨범"
    })),
    all: pack.album.all || null
  } : (() => {
    const g = groups.find(x => x.is006);
    return g ? {
      label: g.label,
      chunks: g.chunks,
      all: null
    } : null;
  })();
  const otherGroups = groups.filter(g => g.label !== "004·005 보안 수정" && !(g.is006 && albumPack));
  const mark = n => {
    setDone(prev => {
      const next = prev.includes(n) ? prev : [...prev, n];
      try {
        localStorage.setItem(SQL_DONE_KEY, JSON.stringify(next));
      } catch (e) {/* 무시 */}
      return next;
    });
  };
  const copy = async chunk => {
    try {
      await navigator.clipboard.writeText(chunk.sql);
      mark(AL.sqlDoneKey(chunk));
      toast(chunk.title + " 복사했어요. Supabase 에 붙여넣고 RUN 하세요.", "success");
    } catch (e) {
      setShow(chunk);
      toast("아래 상자를 길게 눌러 전체 선택 후 복사해주세요.", "info");
    }
  };
  const checking = applied.s004 === null || applied.s005 === null;
  const bothApplied = applied.s004 === true && applied.s005 === true;
  const unknown = !checking && !bothApplied && applied.s004 !== false && applied.s005 !== false;
  return /*#__PURE__*/React.createElement(Card, {
    className: "p-4 space-y-3"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white"
  }, "\uD83D\uDEE0 DB \uBCF4\uC548 \uC218\uC815"), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 mt-0.5 leading-relaxed"
  }, "\uC544\uC9C1 \uC801\uC6A9\uD558\uC9C0 \uC54A\uC740 \uBCF4\uC548 \uC218\uC815 \uB450 \uAC00\uC9C0\uAC00 \uC788\uC5B4\uC694. \uC870\uAC01\uC744 \uD558\uB098\uC529 \uBCF5\uC0AC\uD574 Supabase SQL \uD3B8\uC9D1\uAE30\uC5D0 \uBD99\uC5EC\uB123\uACE0 RUN \uD558\uBA74 \uB429\uB2C8\uB2E4. \uC5EC\uB7EC \uBC88 \uB20C\uB7EC\uB3C4, \uC911\uAC04\uC5D0 \uB04A\uACA8\uB3C4 \uC548\uC804\uD569\uB2C8\uB2E4.")), checking ? /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 bg-slate-50 dark:bg-slate-900/40 rounded-xl p-2.5"
  }, "\uC801\uC6A9\uB410\uB294\uC9C0 DB \uC5D0 \uD655\uC778\uD558\uB294 \uC911\u2026") : bothApplied ? /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-900/20 rounded-xl p-2.5 leading-relaxed"
  }, "\u2705 ", /*#__PURE__*/React.createElement("b", null, "\uB450 \uAC00\uC9C0 \uBAA8\uB450 \uC801\uC6A9\uB3FC \uC788\uC5B4\uC694."), " \uB354 \uD558\uC2E4 \uC77C\uC740 \uC5C6\uC2B5\uB2C8\uB2E4.", /*#__PURE__*/React.createElement("br", null), "\uC61B \uC0AC\uC9C4 \uACBD\uB85C\uAC00 \uAC00\uC871\uBCC4\uB85C \uB098\uB258\uC5C8\uACE0, \uCD08\uB300\uCF54\uB4DC\uB97C \uD2C0\uB9AC\uBA74 \uAC00\uC785\uC774 \uB9C9\uD799\uB2C8\uB2E4.") : unknown ? /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-500 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/40 rounded-xl p-2.5 leading-relaxed"
  }, "\uC801\uC6A9\uB410\uB294\uC9C0 \uD655\uC778\uD558\uC9C0 \uBABB\uD588\uC5B4\uC694(\uC5F0\uACB0 \uBB38\uC81C\uC77C \uC218 \uC788\uC5B4\uC694). \uC544\uB798 \uD655\uC778 \uCFFC\uB9AC\uB97C Supabase \uC5D0\uC11C \uC9C1\uC811 \uB3CC\uB824\uBCF4\uC2DC\uBA74 \uD655\uC2E4\uD569\uB2C8\uB2E4.") : /*#__PURE__*/React.createElement("div", {
    className: "text-[12px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 rounded-xl p-2.5 space-y-1.5 leading-relaxed"
  }, /*#__PURE__*/React.createElement("p", null, applied.s004 === false && applied.s005 === false ? "아직 둘 다 적용되지 않았어요." : applied.s004 === false ? "가입 보안 수정(004)이 아직 적용되지 않았어요." : "사진 권한 수정(005)이 아직 적용되지 않았어요."), applied.s004 === false && /*#__PURE__*/React.createElement("p", null, "\xB7 \uCD08\uB300\uCF54\uB4DC\uB97C \uD2C0\uB9AC\uAC8C \uC801\uACE0 \uAC00\uC785\uD558\uBA74 \uC5C9\uB6B1\uD55C \uC0C8 \uAC00\uC871\uC774 \uB9CC\uB4E4\uC5B4\uC9D1\uB2C8\uB2E4."), applied.s005 === false && /*#__PURE__*/React.createElement("p", null, "\xB7 \uB2E4\uB978 \uAC00\uC871\uC774 \uC6B0\uB9AC \uC9D1 \uC608\uC804 \uC0AC\uC9C4 \uACBD\uB85C\uB97C \uC5F4 \uC218 \uC788\uC2B5\uB2C8\uB2E4.")), !bothApplied && /*#__PURE__*/React.createElement("a", {
    href: "https://supabase.com/dashboard/project/_/sql/new",
    target: "_blank",
    rel: "noopener noreferrer",
    className: "block text-center py-3 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium"
  }, "Supabase SQL \uD3B8\uC9D1\uAE30 \uC5F4\uAE30 \u2197"), /*#__PURE__*/React.createElement("div", {
    className: bothApplied ? "hidden" : "grid grid-cols-5 gap-1.5"
  }, baseChunks.map(c => {
    const ok = done.includes(c.n);
    return /*#__PURE__*/React.createElement("button", {
      key: c.n,
      onClick: () => copy(c),
      "aria-label": c.title + " SQL 복사" + (ok ? " (복사했음)" : ""),
      className: `py-3 rounded-xl text-sm font-bold ${ok ? "bg-teal-500 text-white" : "bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200"}`
    }, ok ? "✓" : c.n);
  })), !bothApplied && /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "1\uBC88\uBD80\uD130 \uC21C\uC11C\uB300\uB85C \uBCF5\uC0AC \u2192 \uBD99\uC5EC\uB123\uAE30 \u2192 RUN"), /*#__PURE__*/React.createElement("button", {
    onClick: () => setOpen(v => !v),
    "aria-expanded": open,
    className: "w-full min-h-[44px] text-[12px] text-slate-500 dark:text-slate-300"
  }, open ? "접기" : bothApplied ? "그래도 SQL 을 보고 싶다면" : "한 번에 다 하기 · 직접 복사하기"), open && /*#__PURE__*/React.createElement("div", {
    className: "space-y-2"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => copy({
      n: 0,
      title: "전체",
      sql: pack.all
    }),
    className: "w-full py-3 rounded-xl bg-violet-400 text-white text-sm font-medium"
  }, "\uC804\uCCB4 \uD55C \uBC88\uC5D0 \uBCF5\uC0AC (\uBC84\uBC85\uC774\uBA74 \uC870\uAC01\uC73C\uB85C \uD558\uC138\uC694)"), done.length > 0 && /*#__PURE__*/React.createElement("button", {
    onClick: () => {
      setDone([]);
      try {
        localStorage.removeItem(SQL_DONE_KEY);
      } catch (e) {}
    },
    className: "w-full py-2.5 text-[12px] text-slate-400"
  }, "\uBCF5\uC0AC \uD45C\uC2DC \uC9C0\uC6B0\uAE30")), show && /*#__PURE__*/React.createElement("div", {
    className: "space-y-2"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-500 dark:text-slate-300"
  }, show.title, " \u2014 \uAE38\uAC8C \uB20C\uB7EC \uC804\uCCB4 \uC120\uD0DD \uD6C4 \uBCF5\uC0AC"), /*#__PURE__*/React.createElement("textarea", {
    readOnly: true,
    value: show.sql,
    onFocus: e => e.target.select(),
    className: "w-full h-40 text-[12px] font-mono p-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200"
  }), /*#__PURE__*/React.createElement("button", {
    onClick: () => {
      mark(AL.sqlDoneKey(show));
      setShow(null);
    },
    className: "w-full py-2.5 text-[12px] text-slate-500 dark:text-slate-300"
  }, "\uBCF5\uC0AC\uD588\uC5B4\uC694")), /*#__PURE__*/React.createElement("div", {
    className: "dbfix-006 border-t border-slate-100 dark:border-slate-700 pt-3 space-y-2"
  }, /*#__PURE__*/React.createElement("h4", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200"
  }, "\uD83D\uDCF8 ", albumPack ? albumPack.label : "006 앨범"), /*#__PURE__*/React.createElement("p", {
    className: "dbfix-006-status text-[12px] leading-relaxed text-slate-500 dark:text-slate-300",
    role: "status"
  }, applied.s006 === null ? "006 앨범: 적용됐는지 확인하는 중…" : applied.s006 === true ? "✅ 006 앨범이 적용돼 있어요 · 영상 · 👪 부모만 공개 · 태그 · 초대 만료 · ⏳ 관람자 사진 승인 · 🍼 또또 답장(하루 5번) · 👀 사진 조회수 · 💬 사진 댓글 · 📊 전송량 추정 · 🔔 새 소식 알림 · 🚩 가리기 요청을 쓸 수 있어요." : applied.s006 === false ? "006 앨범: 아직 DB 에 없거나 예전 판이에요. 붙여넣으면(다시 실행해도 안전) 영상 · 👪 부모만 공개 · 태그 · 초대 만료 · ⏳ 관람자 사진 승인 · 🍼 또또 답장(하루 5번) · 👀 사진 조회수 · 💬 사진 댓글 · 📊 전송량 추정 · 🔔 새 소식 알림 · 🚩 가리기 요청이 켜져요." : "006 앨범: 적용됐는지 확인하지 못했어요 (연결 문제일 수 있어요)."), albumPack && applied.s006 !== true && /*#__PURE__*/React.createElement(React.Fragment, null, !bothApplied && /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-amber-700 dark:text-amber-300"
  }, "\uC704\uC758 004\xB7005 \uB97C \uBA3C\uC800 \uC801\uC6A9\uD55C \uB4A4\uC5D0 \uD558\uC138\uC694."), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-5 gap-1.5"
  }, albumPack.chunks.map(c => {
    const ok = done.includes(AL.sqlDoneKey(c));
    return /*#__PURE__*/React.createElement("button", {
      key: AL.sqlDoneKey(c),
      onClick: () => copy(c),
      "aria-label": `${albumPack.label} ${c.n}번 SQL 복사${ok ? " (복사했음)" : ""}`,
      className: `py-3 rounded-xl text-sm font-bold ${ok ? "bg-teal-500 text-white" : "bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200"}`
    }, ok ? "✓" : c.n);
  })), albumPack.all && /*#__PURE__*/React.createElement("button", {
    onClick: () => copy({
      n: "006-all",
      title: albumPack.label + " 전체",
      sql: albumPack.all
    }),
    className: "w-full py-3 rounded-xl bg-violet-400 text-white text-sm font-medium"
  }, albumPack.label, " \uC804\uCCB4 \uD55C \uBC88\uC5D0 \uBCF5\uC0AC"))), otherGroups.map(g => /*#__PURE__*/React.createElement("div", {
    key: g.label,
    className: "dbfix-other border-t border-slate-100 dark:border-slate-700 pt-3 space-y-2"
  }, /*#__PURE__*/React.createElement("h4", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200"
  }, g.label), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-5 gap-1.5"
  }, g.chunks.map(c => {
    const ok = done.includes(AL.sqlDoneKey(c));
    return /*#__PURE__*/React.createElement("button", {
      key: AL.sqlDoneKey(c),
      onClick: () => copy(c),
      "aria-label": `${g.label} ${c.n}번 SQL 복사${ok ? " (복사했음)" : ""}`,
      className: `py-3 rounded-xl text-sm font-bold ${ok ? "bg-teal-500 text-white" : "bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200"}`
    }, ok ? "✓" : c.n);
  })))));
};
const DdayWidgetCard = () => {
  const baby = useBaby();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const appUrl = location.origin + location.pathname;
  const ddayUrl = appUrl.replace(/[^/]*$/, "dday.html") + "?name=" + encodeURIComponent(baby.name || "아기") + "&due=" + encodeURIComponent(baby.dueDate || "") + "&birth=" + encodeURIComponent(baby.birthDate || "");
  const code = useMemo(() => WIDGET_SRC.split("__NAME__").join((baby.name || "아기").replace(/"/g, "")).split("__DUE__").join(baby.dueDate || "").split("__BIRTH__").join(baby.birthDate || "").split("__BIRTHTIME__").join(baby.birthTime || "")
  // 아기 정보가 바뀌면 stamp 도 바뀐다 → 위젯이 새 코드로 알아본다
  .split("__STAMP__").join([baby.dueDate || "", baby.birthDate || "", baby.birthTime || ""].join("|")).split("__APPURL__").join(appUrl), [baby.name, baby.dueDate, baby.birthDate, baby.birthTime, appUrl]);
  const copy = async (text, msg) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(msg, "success");
    } catch (e) {
      // 클립보드가 막힌 경우: 선택해서 직접 복사하도록 보여준다
      setOpen(true);
      toast("아래 상자를 길게 눌러 전체 선택 후 복사해주세요.", "info");
    }
  };
  const noDate = !baby.dueDate && !baby.birthDate;
  return /*#__PURE__*/React.createElement(Card, {
    className: "p-4 space-y-3"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white"
  }, "\uD83D\uDCF1 D-day \uC704\uC82F"), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 mt-0.5"
  }, "\uD3F0\xB7\uD0DC\uBE14\uB9BF \uD648\uD654\uBA74\uC5D0 ", /*#__PURE__*/React.createElement("b", null, baby.name || "아기"), " D-day \uB97C \uB744\uC6C1\uB2C8\uB2E4. \uC6B0\uB9AC \uC544\uAE30 \uB0A0\uC9DC\uAC00 \uC774\uBBF8 \uCC44\uC6CC\uC838 \uC788\uC5B4\uC694.")), noDate && /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 rounded-xl p-2.5"
  }, "\u26A0\uFE0F \uC704\uCABD ", /*#__PURE__*/React.createElement("b", null, "\uC544\uAE30 \uC815\uBCF4"), "\uC5D0\uC11C \uCD9C\uC0B0\uC608\uC815\uC77C(\uB610\uB294 \uCD9C\uC0DD\uC77C)\uC744 \uBA3C\uC800 \uC785\uB825\uD574\uC8FC\uC138\uC694."), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-2"
  }, /*#__PURE__*/React.createElement(Btn, {
    variant: "lavender",
    className: "text-sm py-2.5",
    onClick: () => copy(code, "복사했어요! Scriptable 에 붙여넣으세요 📋")
  }, "\uD83D\uDCCB \uC704\uC82F \uCF54\uB4DC \uBCF5\uC0AC"), /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    className: "text-sm py-2.5",
    onClick: () => copy(ddayUrl, "링크를 복사했어요 🔗")
  }, "\uD83D\uDD17 \uC804\uCCB4\uD654\uBA74 \uB9C1\uD06C")), /*#__PURE__*/React.createElement("details", {
    className: "text-[12px] text-slate-500 dark:text-slate-400"
  }, /*#__PURE__*/React.createElement("summary", {
    className: "cursor-pointer select-none py-1 text-teal-600 dark:text-teal-400"
  }, "\uC124\uCE58 \uBC29\uBC95 \uBCF4\uAE30"), /*#__PURE__*/React.createElement("ol", {
    className: "list-decimal pl-4 space-y-1 mt-2 leading-relaxed"
  }, /*#__PURE__*/React.createElement("li", null, "App Store \uC5D0\uC11C ", /*#__PURE__*/React.createElement("b", null, "Scriptable"), " \uC124\uCE58 (\uBB34\uB8CC)"), /*#__PURE__*/React.createElement("li", null, "\uC571 \uC5F4\uACE0 \uC624\uB978\uCABD \uC704 ", /*#__PURE__*/React.createElement("b", null, "\uFF0B"), " \u2192 \uC704\uC5D0\uC11C \uBCF5\uC0AC\uD55C \uCF54\uB4DC ", /*#__PURE__*/React.createElement("b", null, "\uBD99\uC5EC\uB123\uAE30")), /*#__PURE__*/React.createElement("li", null, "\uC67C\uCABD \uC704 \u2699\uFE0F \u2192 Name \uC5D0 ", /*#__PURE__*/React.createElement("b", null, baby.name || "아기", " D-day"), " \uC785\uB825 \u2192 Done"), /*#__PURE__*/React.createElement("li", null, /*#__PURE__*/React.createElement("b", null, "\uD648\uD654\uBA74"), " \uBE48 \uACF3 \uAE38\uAC8C \uB204\uB974\uAE30 \u2192 ", /*#__PURE__*/React.createElement("b", null, "\uFF0B"), " \u2192 Scriptable \uAC80\uC0C9"), /*#__PURE__*/React.createElement("li", null, "\uC88C\uC6B0\uB85C \uBC00\uC5B4 ", /*#__PURE__*/React.createElement("b", null, "\uC81C\uC77C \uD070 \uD06C\uAE30"), " \uC120\uD0DD \u2192 \uC704\uC82F \uCD94\uAC00"), /*#__PURE__*/React.createElement("li", null, "\uCD94\uAC00\uB41C \uC704\uC82F \uAE38\uAC8C \uB204\uB974\uAE30 \u2192 ", /*#__PURE__*/React.createElement("b", null, "\uC704\uC82F \uD3B8\uC9D1"), " \u2192 Script \uB97C \uBC29\uAE08 \uB9CC\uB4E0 \uAC83\uC73C\uB85C")), /*#__PURE__*/React.createElement("p", {
    className: "mt-2 text-slate-400"
  }, "\xB7 \uC7A0\uAE08\uD654\uBA74 \uC704\uC82F\uC740 iOS \uAC00 \uD06C\uAE30\uB97C \uACE0\uC815\uD574\uC11C \uC791\uAC8C \uB098\uC635\uB2C8\uB2E4. \uD06C\uAC8C \uBCF4\uB824\uBA74 \uD648\uD654\uBA74\uC5D0 \uC62C\uB9AC\uC138\uC694.", /*#__PURE__*/React.createElement("br", null), "\xB7 \uC544\uAE30\uAC00 \uD0DC\uC5B4\uB098\uBA74 \uCD9C\uC0DD\uC77C\uC744 \uB123\uC740 \uB4A4 ", /*#__PURE__*/React.createElement("b", null, "\uC704\uC82F \uCF54\uB4DC \uBCF5\uC0AC"), " \u2192 Scriptable \uC758 \uAE30\uC874 \uC2A4\uD06C\uB9BD\uD2B8\uB97C \uC5F4\uC5B4 \uC804\uCCB4 \uC120\uD0DD \u2192 \uBD99\uC5EC\uB123\uAE30. \uC0C8 \uCF54\uB4DC\uAC00 \uC704\uC82F\uC758 \uC61B \uC800\uC7A5\uAC12\uBCF4\uB2E4 \uC6B0\uC120\uC774\uB77C \uBC14\uB85C D+ \uB85C \uBC14\uB01D\uB2C8\uB2E4.", /*#__PURE__*/React.createElement("br", null), "\xB7 ", /*#__PURE__*/React.createElement("b", null, "\uC804\uCCB4\uD654\uBA74 \uB9C1\uD06C"), "\uB294 Safari \uB85C \uC5F4\uACE0 [\uACF5\uC720 \u2192 \uD648 \uD654\uBA74\uC5D0 \uCD94\uAC00] \uD558\uBA74 \uD654\uBA74 \uC804\uCCB4\uB97C D-day \uAC00 \uCC44\uC6C1\uB2C8\uB2E4.")), open && /*#__PURE__*/React.createElement("div", {
    className: "space-y-2"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uC544\uB798 \uC0C1\uC790\uB97C \uAE38\uAC8C \uB20C\uB7EC ", /*#__PURE__*/React.createElement("b", null, "\uC804\uCCB4 \uC120\uD0DD \u2192 \uBCF5\uC0AC"), " \uD558\uC138\uC694."), /*#__PURE__*/React.createElement("textarea", {
    readOnly: true,
    value: code,
    onFocus: e => e.target.select(),
    className: inputCls + " font-mono text-[12px] leading-snug h-40"
  }), /*#__PURE__*/React.createElement("button", {
    onClick: () => setOpen(false),
    className: "text-xs text-slate-400"
  }, "\uB2EB\uAE30")));
};

/* ========================================================================
   23-b. 저장 공간 — Supabase 용량 추정 · 데스크탑 저장소 · 원본 옮기기
   ------------------------------------------------------------------------
   · 용량: media.bytes(원본 크기) 합 + 장당 미리보기·썸네일 추정. 정확한 값은
     Supabase 대시보드에 있고, 여기는 "얼마나 남았나" 감을 준다.
   · 데스크탑: 주소(https) 저장 → 연결 확인 → "새 사진 원본을 데스크탑에".
   · 옮기기: Supabase 원본을 한 장씩 데스크탑으로 복사하고, 같은 크기로
     저장된 것을 확인한 뒤에만 Supabase 쪽을 지운다. 미리보기가 없는 사진은
     건너뛴다(옮기면 화면에 보일 게 없어진다). 중간에 멈춰도 안전.
   ======================================================================== */
/* 🗄️ 데스크탑 백업 상태 — GET /backup/status, 지금 백업 POST /backup/run (admin) */
const DeskBackupCard = ({
  client
}) => {
  const toast = useToast();
  const {
    isAdmin
  } = useAuth();
  const [st, setSt] = useState(null); // null=확인 중, {…}=상태, {failed:msg}
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(false);
  useEffect(() => {
    let alive = true;
    client.backupStatus().then(r => {
      if (alive) setSt(r);
    }).catch(e => {
      if (alive) setSt({
        failed: errMsg(e)
      });
    });
    return () => {
      alive = false;
    };
  }, [client, tick]);
  if (st && st.available === false) return null; // 옛 서버 (404)
  const run = async () => {
    setRunning(true);
    try {
      const r = await client.backupRun();
      toast(r.started ? "데스크탑 백업을 시작했어요. 몇 분 걸릴 수 있어요." : "이미 백업하고 있어요. 끝나면 여기에 보여요.", r.started ? "success" : "info");
      setTimeout(() => setTick(t => t + 1), 1500);
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setRunning(false);
    }
  };
  const counts = st && !st.failed ? fmtBackupCounts(st.counts) : "";
  return /*#__PURE__*/React.createElement(Card, {
    className: "p-4 space-y-2 storage-backup"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white"
  }, "\uD83D\uDDC4\uFE0F \uB370\uC2A4\uD06C\uD0D1 \uBC31\uC5C5"), !st ? /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-400"
  }, "\uD655\uC778 \uC911\u2026") : st.failed ? /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-rose-500",
    role: "status"
  }, "\uBC31\uC5C5 \uC0C1\uD0DC\uB97C \uBC1B\uC9C0 \uBABB\uD588\uC5B4\uC694 \xB7 ", st.failed) : /*#__PURE__*/React.createElement("div", {
    className: "space-y-1",
    role: "status"
  }, !st.enabled && /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-amber-600 dark:text-amber-400"
  }, "\uBC31\uC5C5\uC774 \uAEBC\uC838 \uC788\uC5B4\uC694", st.reason ? ` · ${st.reason}` : ""), st.running && /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-teal-600 dark:text-teal-400"
  }, "\uC9C0\uAE08 \uBC31\uC5C5\uD558\uB294 \uC911\u2026"), st.lastRun ? /*#__PURE__*/React.createElement("p", {
    className: `text-sm ${st.ok === false ? "text-rose-500" : "text-slate-600 dark:text-slate-300"}`
  }, st.ok === false ? "⚠️ 실패" : "✅ 완료", " \xB7 \uB9C8\uC9C0\uB9C9 ", ago(st.lastRun), counts ? ` · ${counts}` : "", st.bytes != null ? ` · ${fmtBytes(st.bytes)}` : "") : /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-500 dark:text-slate-400"
  }, "\uC544\uC9C1 \uD55C \uBC88\uB3C4 \uBC31\uC5C5\uD558\uC9C0 \uC54A\uC558\uC5B4\uC694."), st.error && /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-rose-500"
  }, st.error), st.at && /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uB9E4\uC77C ", st.at, "\uC5D0 \uC790\uB3D9\uC73C\uB85C \uD574\uC694", st.keepDays ? ` · 날짜별 묶음은 ${st.keepDays}일 보관` : "", " \xB7 \uC0AC\uC9C4 \uD30C\uC77C\uC740 \uC9C0\uC6B0\uC9C0 \uC54A\uC544\uC694.")), isAdmin && st && !st.failed && st.enabled && /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    onClick: run,
    disabled: running || st.running,
    className: "w-full text-sm py-2.5"
  }, running ? "요청 중…" : "🗄️ 지금 백업"));
};

/* 📦 저장 용량 카드 — 더보기 '저장 공간' 과 사진 탭 버튼이 같이 쓴다 */
/* ========================================================================
   📣 새 소식 알림 (웹 푸시) — 006 14장 + Edge Function "toto-push"
   · 기기마다 켠다 (홈 화면에 설치한 앱 · 아이폰은 iOS 16.4+ 에서 홈 화면 앱만)
   · 받을 사람은 DB 가 정한다. 앱은 "새 글을 올렸다"고 함수에 알리기만 한다.
   ======================================================================== */
const PUSH_KINDS = [{
  k: "media",
  l: "📸 새 사진·영상"
}, {
  k: "comment",
  l: "💬 사진 댓글"
}, {
  k: "letter",
  l: "💌 새 편지"
}, {
  k: "flag",
  l: "🚩 가리기 요청",
  admin: true
}, {
  k: "signup",
  l: "🙋 가입 승인 요청",
  admin: true
}, {
  k: "like",
  l: "❤️ 좋아요"
}, {
  k: "reply",
  l: "🍼 또또 답장"
}];
const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const b64uToBytes = s => {
  const t = String(s || "").replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(t + "===".slice((t.length + 3) % 4));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
};
const bytesToB64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
// 함수 오류를 사람 말로
const pushErr = async (error, data) => {
  let j = data || null;
  try {
    if (!j && error && error.context && typeof error.context.json === "function") j = await error.context.json();
  } catch (e) {}
  const code = j && j.error;
  if (code === "no_key") return {
    code,
    msg: "관리자가 아직 알림 키를 넣지 않았어요."
  };
  if (code === "no_sql") return {
    code,
    msg: "006 SQL(14장 알림)을 다시 적용해 주세요."
  };
  if (/not found|404|Failed to send/i.test(String(error && error.message || ""))) return {
    code: "no_fn",
    msg: "알림 함수(toto-push)가 아직 없어요. docs/또또-알림.md 를 보고 올려 주세요."
  };
  return {
    code: code || "err",
    msg: j && (j.message || j.error) || error && error.message || "알림 요청이 실패했어요"
  };
};
// 새 글을 올린 뒤 부른다 — 실패해도 조용히 (함수가 없으면 이번 세션은 더 부르지 않는다)
let pushOff = false;
const notifyPush = (kind, ref, n = 1) => {
  if (pushOff || !sb || !ref) return;
  sb.functions.invoke("toto-push", {
    body: {
      op: "send",
      kind,
      ref: String(ref),
      n
    }
  }).then(async ({
    error,
    data
  }) => {
    if (!error) return;
    const e = await pushErr(error, data);
    if (e.code === "no_fn" || e.code === "no_key" || e.code === "no_sql") pushOff = true;
  }, () => {});
};
/* 🙋 가입 승인 요청 — 승인 대기 화면이 뜨면 관리자에게 한 번 알린다 (DB 가 한 사람 한 번만) */
const SignupPing = () => {
  const {
    user
  } = useAuth();
  const uid = user && user.uid;
  useEffect(() => {
    if (uid) notifyPush("signup", uid);
  }, [uid]);
  return null;
};
// 이 기기의 서비스워커 (테스트·막힌 환경에선 4초 안에 안 오면 null)
const swReg = () => Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 4000))]);
const usePushState = () => {
  const [st, setSt] = useState({
    loading: true
  }); // {supported, perm, on, prefs, endpoint}
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    (async () => {
      if (!pushSupported()) {
        alive && setSt({
          supported: false
        });
        return;
      }
      const reg = await swReg();
      if (!reg || !reg.pushManager) {
        alive && setSt({
          supported: false,
          noSw: true
        });
        return;
      }
      const sub = await reg.pushManager.getSubscription().catch(() => null);
      let prefs = null;
      if (sub && sb) {
        const {
          data,
          error
        } = await sb.rpc("push_mine", {
          p_endpoint: sub.endpoint
        });
        prefs = error ? null : data;
      }
      if (alive) setSt({
        supported: true,
        perm: Notification.permission,
        on: !!(sub && prefs),
        prefs: prefs || {},
        endpoint: sub && sub.endpoint
      });
    })().catch(() => alive && setSt({
      supported: false
    }));
    return () => {
      alive = false;
    };
  }, [tick]);
  return [st, () => setTick(t => t + 1)];
};
const turnPushOn = async (prefs = {}) => {
  const perm = await Notification.requestPermission(); // 누른 직후에 먼저 묻는다 (아이폰)
  if (perm !== "granted") throw new Error(perm === "denied" ? "알림이 차단돼 있어요. 휴대폰 설정 → 알림에서 또또를 허용해 주세요." : "알림을 허용해야 받을 수 있어요.");
  const {
    data,
    error
  } = await sb.functions.invoke("toto-push", {
    body: {
      op: "key"
    }
  });
  if (error || !data || !data.key) throw new Error((await pushErr(error, data)).msg);
  const reg = await swReg();
  if (!reg) throw new Error("앱을 홈 화면에 설치한 뒤 거기서 열어 주세요.");
  let sub = await reg.pushManager.getSubscription();
  const want = data.key;
  if (sub && sub.options && sub.options.applicationServerKey && bytesToB64u(sub.options.applicationServerKey) !== want) {
    await sub.unsubscribe().catch(() => {});
    sub = null;
  }
  if (!sub) sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: b64uToBytes(want)
  });
  const j = sub.toJSON();
  const r = await sb.rpc("push_subscribe", {
    p_endpoint: j.endpoint,
    p_p256dh: j.keys.p256dh,
    p_auth: j.keys.auth,
    p_prefs: prefs
  });
  if (r.error) throw new Error(/PGRST202|Could not find/.test(r.error.message || "") ? "006 SQL(14장 알림)을 다시 적용해 주세요." : errMsg(r.error));
  if (r.data !== true) throw new Error("승인된 가족만 알림을 받을 수 있어요.");
};

// 🔑 관리자: VAPID 키 만들기 — 브라우저에서 만들고 화면에만 보여 준다 (어디에도 저장하지 않는다)
const VapidMaker = () => {
  const toast = useToast();
  const [keys, setKeys] = useState(null);
  const make = async () => {
    const k = await crypto.subtle.generateKey({
      name: "ECDSA",
      namedCurve: "P-256"
    }, true, ["sign", "verify"]);
    const pub = bytesToB64u(await crypto.subtle.exportKey("raw", k.publicKey));
    const jwk = await crypto.subtle.exportKey("jwk", k.privateKey);
    setKeys({
      pub,
      priv: jwk.d
    });
  };
  const copy = t => navigator.clipboard.writeText(t).then(() => toast("복사했어요", "success"), () => toast("복사가 안 돼요. 길게 눌러 복사해 주세요.", "error"));
  if (!keys) return /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    className: "w-full text-sm",
    onClick: make
  }, "\uD83D\uDD11 \uC54C\uB9BC \uD0A4 \uB9CC\uB4E4\uAE30 (\uCC98\uC74C \uD55C \uBC88)");
  return /*#__PURE__*/React.createElement("div", {
    className: "vapid-keys space-y-2 bg-amber-50 dark:bg-slate-900 rounded-xl p-3"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-amber-700 dark:text-amber-300"
  }, "Supabase \u2192 Edge Functions \u2192 Secrets \uC5D0 \uC544\uB798 \uB450 \uC904\uC744 \uB123\uC5B4 \uC8FC\uC138\uC694. \uBE44\uBC00 \uD0A4\uB294 \uC774 \uD654\uBA74\uC5D0\uB9CC \uBCF4\uC774\uACE0 \uC5B4\uB514\uC5D0\uB3C4 \uC800\uC7A5\uB418\uC9C0 \uC54A\uC544\uC694. \uB2E8\uD1A1\uBC29 \uB4F1\uC5D0 \uC62C\uB9AC\uC9C0 \uB9C8\uC138\uC694."), [["VAPID_PUBLIC_KEY", keys.pub], ["VAPID_PRIVATE_KEY", keys.priv]].map(([n, v]) => /*#__PURE__*/React.createElement("div", {
    key: n,
    className: "space-y-1"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] font-bold text-slate-600 dark:text-slate-300"
  }, n), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2 items-center"
  }, /*#__PURE__*/React.createElement("code", {
    className: "flex-1 min-w-0 text-[12px] break-all bg-white dark:bg-slate-800 rounded-lg p-2 select-all"
  }, v), /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    className: "text-sm shrink-0",
    onClick: () => copy(v),
    "aria-label": `${n} 복사`
  }, "\uBCF5\uC0AC")))));
};
const PushCard = () => {
  const toast = useToast();
  const {
    isAdmin
  } = useAuth();
  const [st, refresh] = usePushState();
  const [busy, setBusy] = useState(false);
  const [lastErr, setLastErr] = useState(null);
  const run = async fn => {
    setBusy(true);
    setLastErr(null);
    try {
      await fn();
    } catch (e) {
      const m = e && e.message || "실패했어요";
      setLastErr(m);
      toast(m, "error");
    }
    setBusy(false);
    refresh();
  };
  const on = () => run(async () => {
    await turnPushOn({});
    toast("이 기기로 알림이 와요 🔔", "success");
  });
  const off = () => run(async () => {
    if (st.endpoint) await sb.rpc("push_unsubscribe", {
      p_endpoint: st.endpoint
    });
    const reg = await swReg();
    const sub = reg && (await reg.pushManager.getSubscription());
    if (sub) await sub.unsubscribe().catch(() => {});
    toast("이 기기 알림을 껐어요", "info");
  });
  const setPref = (k, v) => run(async () => {
    await turnPushOn({
      ...(st.prefs || {}),
      [k]: v
    });
  });
  const test = () => run(async () => {
    const {
      data,
      error
    } = await sb.functions.invoke("toto-push", {
      body: {
        op: "test"
      }
    });
    if (error) throw new Error((await pushErr(error, data)).msg);
    toast(data && data.sent ? "시험 알림을 보냈어요. 곧 와요!" : "보낼 기기가 없어요. 알림을 다시 켜 주세요.", data && data.sent ? "success" : "error");
  });
  return /*#__PURE__*/React.createElement(Card, {
    className: "push-card p-4 space-y-3"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h3", {
    className: "text-base font-bold text-slate-800 dark:text-white"
  }, "\uD83D\uDD14 \uC0C8 \uC18C\uC2DD \uC54C\uB9BC"), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-500 dark:text-slate-400 mt-0.5"
  }, "\uC0C8 \uC0AC\uC9C4\xB7\uD3B8\uC9C0, \uB610\uB610 \uB2F5\uC7A5\uC774 \uC624\uBA74 \uC774 \uAE30\uAE30\uB85C \uC54C\uB824 \uB4DC\uB824\uC694. \uB313\uAE00\xB7\uC88B\uC544\uC694\uB294 \uB0B4\uAC00 \uC62C\uB9B0 \uC0AC\uC9C4\uB9CC \uC640\uC694(\uAD00\uB9AC\uC790\uB294 \uBAA8\uB450). \uAE30\uAE30\uB9C8\uB2E4 \uB530\uB85C \uCF1C\uC694.")), st.loading ? /*#__PURE__*/React.createElement(Spinner, null) : !st.supported ? /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-500"
  }, st.noSw ? "앱을 홈 화면에 설치한 뒤, 홈 화면의 또또 아이콘으로 열어서 켜 주세요." : "이 브라우저는 알림을 지원하지 않아요. 아이폰은 iOS 16.4 이상에서 홈 화면에 추가한 앱으로 열어 주세요.") : st.on ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("p", {
    className: "push-status text-sm font-bold text-teal-600 dark:text-teal-400"
  }, "\u2705 \uC774 \uAE30\uAE30\uB85C \uC54C\uB9BC\uC774 \uC640\uC694"), /*#__PURE__*/React.createElement("div", {
    className: "space-y-1"
  }, PUSH_KINDS.filter(x => !x.admin || isAdmin).map(({
    k,
    l
  }) => {
    const checked = (st.prefs || {})[k] !== false;
    return /*#__PURE__*/React.createElement("label", {
      key: k,
      className: "flex items-center gap-3 min-h-[44px] text-sm text-slate-700 dark:text-slate-200"
    }, /*#__PURE__*/React.createElement("input", {
      type: "checkbox",
      className: "w-5 h-5 accent-teal-600",
      checked: checked,
      disabled: busy,
      onChange: e => setPref(k, e.target.checked)
    }), l);
  })), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2"
  }, /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    className: "flex-1 text-sm",
    onClick: test,
    disabled: busy
  }, "\uD83D\uDD14 \uC2DC\uD5D8 \uC54C\uB9BC"), /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    className: "flex-1 text-sm",
    onClick: off,
    disabled: busy
  }, "\uB044\uAE30"))) : /*#__PURE__*/React.createElement(React.Fragment, null, st.perm === "denied" && /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-rose-500"
  }, "\uC54C\uB9BC\uC774 \uCC28\uB2E8\uB3FC \uC788\uC5B4\uC694. \uD734\uB300\uD3F0 \uC124\uC815 \u2192 \uC54C\uB9BC \u2192 \uB610\uB610\uC5D0\uC11C \uD5C8\uC6A9\uD55C \uB4A4 \uB2E4\uC2DC \uB20C\uB7EC \uC8FC\uC138\uC694."), /*#__PURE__*/React.createElement(Btn, {
    className: "w-full",
    onClick: on,
    disabled: busy
  }, busy ? "켜는 중…" : "🔔 이 기기로 알림 받기")), lastErr && /*#__PURE__*/React.createElement("p", {
    className: "push-error text-[12px] text-rose-500"
  }, lastErr), isAdmin && (lastErr || "").includes("알림 키") && /*#__PURE__*/React.createElement(VapidMaker, null), isAdmin && !(lastErr || "").includes("알림 키") && /*#__PURE__*/React.createElement("details", {
    className: "text-[12px] text-slate-500"
  }, /*#__PURE__*/React.createElement("summary", {
    className: "cursor-pointer min-h-[32px]"
  }, "\uAD00\uB9AC\uC790: \uC54C\uB9BC \uC124\uC815 \uBC29\uBC95"), /*#__PURE__*/React.createElement("p", {
    className: "mt-1"
  }, "\u2460 \uC544\uB798\uC5D0\uC11C \uD0A4\uB97C \uB9CC\uB4E4\uC5B4 Supabase \uBE44\uBC00\uAC12\uC5D0 \uB123\uACE0 \u2461 toto-push \uD568\uC218\uB97C \uC62C\uB9AC\uACE0 \u2462 006 SQL \uC744 \uB2E4\uC2DC \uC801\uC6A9\uD558\uBA74 \uB3FC\uC694. \uC790\uC138\uD55C \uAC74 docs/\uB610\uB610-\uC54C\uB9BC.md."), /*#__PURE__*/React.createElement("div", {
    className: "mt-2"
  }, /*#__PURE__*/React.createElement(VapidMaker, null))));
};

// 처음 한 번 권하는 띠 — 알림을 아직 안 켠 기기에서, '나중에' 누르면 2주 동안 안 보인다
const PushPrompt = () => {
  const {
    user
  } = useAuth();
  const key = "toto-push-later2"; // 2: 실패로 숨겨졌던 띠를 다시 보이게 (v84)
  const [later, setLater] = useState(() => {
    try {
      return Number(localStorage.getItem(key) || 0) > Date.now();
    } catch (e) {
      return false;
    }
  });
  const [st, refresh] = usePushState();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!user || later || st.loading || !st.supported || st.on || st.perm === "denied") return null;
  const dismiss = () => {
    try {
      localStorage.setItem(key, String(Date.now() + 14 * 86400000));
    } catch (e) {}
    setLater(true);
  };
  const on = async () => {
    setBusy(true);
    try {
      await turnPushOn({});
      toast("이 기기로 알림이 와요 🔔", "success");
    } catch (e) {
      toast(e && e.message || "실패했어요", "error");
    } // 실패하면 숨기지 않는다 — 고친 뒤 다시 누를 수 있게
    setBusy(false);
    refresh();
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "push-prompt mx-4 mt-3 flex items-center gap-2 bg-teal-50 dark:bg-slate-800 rounded-2xl p-3"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-xl",
    "aria-hidden": "true"
  }, "\uD83D\uDD14"), /*#__PURE__*/React.createElement("p", {
    className: "flex-1 min-w-0 text-sm text-slate-700 dark:text-slate-200"
  }, "\uC0C8 \uC0AC\uC9C4\xB7\uD3B8\uC9C0\uAC00 \uC624\uBA74 \uC54C\uB824 \uB4DC\uB9B4\uAE4C\uC694?"), /*#__PURE__*/React.createElement(Btn, {
    className: "text-sm shrink-0",
    onClick: on,
    disabled: busy
  }, "\uCF1C\uAE30"), /*#__PURE__*/React.createElement("button", {
    onClick: dismiss,
    className: "text-sm text-slate-400 min-h-[44px] px-2 shrink-0"
  }, "\uB098\uC911\uC5D0"));
};

/* 📊 전송량 — 로그인하면 세기 시작 */
const EgressStarter = () => {
  const {
    user
  } = useAuth();
  useEffect(() => {
    if (user) egressMeter.start();
  }, [user]);
  return null;
};
// 관리자: 이번 청구 주기 추정 전송량 (usage_info). 없으면(006 13장 전) null
const useEgress = () => {
  const [info, setInfo] = useState(undefined); // undefined=읽는 중, null=없음
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!sb) {
      setInfo(null);
      return;
    }
    let alive = true;
    egressMeter.flush().finally(() => sb.rpc("usage_info").then(({
      data,
      error
    }) => {
      if (alive) setInfo(error || !data ? null : data);
    }, () => alive && setInfo(null)));
    return () => {
      alive = false;
    };
  }, [tick]);
  const now = useNow(60000);
  const view = info ? EG.egressView(Number(info.bytes) || 0, String(info.cycle_start), ymd(new Date(now)), Number(info.limit) || EG.EGRESS_FREE) : null;
  return {
    info,
    view,
    refresh: () => setTick(t => t + 1)
  };
};
const EGRESS_TIP = "원본을 데스크탑 저장소로 옮기거나, 영상은 엄마·아빠만 보게 하면 줄어요.";
const EgressCard = () => {
  const {
    info,
    view,
    refresh
  } = useEgress();
  if (info === undefined) return /*#__PURE__*/React.createElement(Card, {
    className: "egress-card p-4"
  }, /*#__PURE__*/React.createElement(Spinner, null));
  if (!view) return /*#__PURE__*/React.createElement(Card, {
    className: "egress-card p-4 space-y-1"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200"
  }, "\uD83D\uDCCA \uC774\uBC88 \uB2EC \uC804\uC1A1\uB7C9 (Egress)"), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-500"
  }, "\uC544\uC9C1 \uC138\uC9C0 \uC54A\uC544\uC694. \uB354\uBCF4\uAE30 \u2192 \uD83D\uDEE0 DB \uBCF4\uC548 \uC218\uC815\uC5D0\uC11C 006 SQL \uC744 \uB2E4\uC2DC \uC801\uC6A9\uD558\uBA74 \uCF1C\uC838\uC694."));
  const pct = Math.min(100, view.pct);
  const bar = view.level === "over" ? "bg-rose-500" : view.level === "warn" ? "bg-amber-400" : view.level === "watch" ? "bg-amber-300" : "bg-teal-500";
  const md = d => String(d).slice(5).replace("-", "/");
  return /*#__PURE__*/React.createElement(Card, {
    className: "egress-card p-4 space-y-2"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-baseline justify-between gap-2"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200"
  }, "\uD83D\uDCCA \uC774\uBC88 \uB2EC \uC804\uC1A1\uB7C9 (Egress)"), /*#__PURE__*/React.createElement("span", {
    className: `egress-pct text-sm font-bold tabular-nums ${view.level === "ok" ? "text-teal-600 dark:text-teal-400" : view.level === "over" ? "text-rose-500" : "text-amber-500"}`
  }, "\uC57D ", fmtBytes(view.bytes), " \xB7 ", view.pct, "%")), /*#__PURE__*/React.createElement("div", {
    className: "h-2.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden",
    role: "progressbar",
    "aria-valuenow": Math.round(pct),
    "aria-valuemin": 0,
    "aria-valuemax": 100,
    "aria-label": "Supabase \uC804\uC1A1\uB7C9"
  }, /*#__PURE__*/React.createElement("div", {
    className: `h-full ${bar}`,
    style: {
      width: `${pct}%`
    }
  })), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-500 dark:text-slate-400"
  }, md(info.cycle_start), " ~ ", md(view.cycleEnd), " \uC911 ", view.day, "\uC77C\uC9F8 \xB7 \uC774 \uC18D\uB3C4\uBA74 \uC8FC\uAE30 \uB05D\uC5D0 \uC57D ", /*#__PURE__*/React.createElement("b", null, fmtBytes(view.projected)), " (", view.projectedPct, "%) \xB7 \uD55C\uB3C4 ", fmtBytes(view.limit)), view.level !== "ok" && /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-amber-600 dark:text-amber-400"
  }, view.level === "over" ? "한도를 넘었어요. " : view.level === "warn" ? "한도의 80%를 넘었어요. " : "이 속도면 한도를 넘어요. ", EGRESS_TIP), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uC571\uC774 \uBC1B\uC740 \uC0AC\uC9C4\xB7\uC601\uC0C1 \uD06C\uAE30\uB97C \uC13C \uCD94\uC815\uCE58\uC608\uC694 (\uC774 \uAE30\uB2A5\uC744 \uCF20 \uB4A4\uBD80\uD130). \uC815\uD655\uD55C \uAC12\uC740 Supabase \uB300\uC2DC\uBCF4\uB4DC \u2192 Usage.", /*#__PURE__*/React.createElement("button", {
    onClick: refresh,
    className: "ml-1 underline min-h-[32px]"
  }, "\uC0C8\uB85C\uACE0\uCE68")));
};
// 홈 경고 — 80% 를 넘었거나 이 속도면 넘을 때 (관리자, 하루 한 번 닫기)
const EgressAlert = () => {
  const {
    view
  } = useEgress();
  const key = "toto-egress-hide:" + ymd(new Date());
  const [hidden, setHidden] = useState(() => {
    try {
      return !!localStorage.getItem(key);
    } catch (e) {
      return false;
    }
  });
  if (!view || view.level === "ok" || hidden) return null;
  const hide = () => {
    try {
      localStorage.setItem(key, "1");
    } catch (e) {}
    setHidden(true);
  };
  return /*#__PURE__*/React.createElement(Card, {
    className: `egress-alert p-4 ring-2 ${view.level === "over" ? "ring-rose-300" : "ring-amber-300"}`
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-start gap-2"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-2xl",
    "aria-hidden": "true"
  }, "\uD83D\uDCCA"), /*#__PURE__*/React.createElement("div", {
    className: "flex-1 min-w-0"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm font-bold text-slate-800 dark:text-white"
  }, view.level === "over" ? "Supabase 전송량 한도를 넘었어요" : view.level === "warn" ? `Supabase 전송량 ${view.pct}% 사용` : `전송량이 빨라요 — 이 속도면 ${view.projectedPct}%`), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-500 dark:text-slate-400 mt-0.5"
  }, "\uC57D ", fmtBytes(view.bytes), " / ", fmtBytes(view.limit), " \xB7 ", view.day, "/", view.days, "\uC77C\uC9F8. ", EGRESS_TIP), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2 mt-2"
  }, /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    className: "text-sm",
    onClick: () => {
      location.hash = "#/more/storage";
    }
  }, "\uC790\uC138\uD788 \u203A"), /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    className: "text-sm",
    onClick: hide
  }, "\uC624\uB298\uC740 \uADF8\uB9CC")))));
};
const UsageCard = ({
  usage
}) => {
  const pct = usage ? Math.min(100, usage.pct) : 0;
  const barCls = pct >= 90 ? "bg-rose-500" : pct >= 70 ? "bg-amber-400" : "bg-teal-500";
  return /*#__PURE__*/React.createElement(Card, {
    className: "p-4 space-y-2 storage-usage"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white"
  }, "\uD83D\uDCE6 \uC800\uC7A5 \uC6A9\uB7C9"), !usage ? /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-400"
  }, "\uACC4\uC0B0 \uC911\u2026") : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "flex items-baseline justify-between"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-sm text-slate-600 dark:text-slate-300"
  }, "Supabase (\uBB34\uB8CC 1 GB)"), /*#__PURE__*/React.createElement("span", {
    className: `text-sm font-bold tabular-nums ${pct >= 90 ? "text-rose-500" : pct >= 70 ? "text-amber-500" : "text-teal-600 dark:text-teal-400"}`
  }, "\uC57D ", fmtBytes(usage.supabaseBytes), " \xB7 ", usage.pct, "%")), /*#__PURE__*/React.createElement("div", {
    className: "h-2.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden",
    role: "progressbar",
    "aria-valuenow": Math.round(pct),
    "aria-valuemin": 0,
    "aria-valuemax": 100,
    "aria-label": "Supabase \uC800\uC7A5 \uC6A9\uB7C9"
  }, /*#__PURE__*/React.createElement("div", {
    className: `h-full ${barCls} transition-all`,
    style: {
      width: `${pct}%`
    }
  })), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-500 dark:text-slate-400"
  }, "\uC0AC\uC9C4 ", usage.photos, "\uC7A5", usage.onDesk ? ` (원본이 데스크탑에 ${usage.onDesk}장 · ${fmtBytes(usage.deskBytes)})` : "", " \xB7 \uC9C0\uAE08 \uBC29\uC2DD\uC774\uBA74 \uC57D ", /*#__PURE__*/React.createElement("b", null, usage.roomPhotos.toLocaleString(), "\uC7A5"), " \uB354 \uC62C\uB9B4 \uC218 \uC788\uC5B4\uC694"), pct >= 80 && /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-amber-600 dark:text-amber-400"
  }, "\uAC70\uC758 \uCC3C\uC5B4\uC694. \uC544\uB798 \uB370\uC2A4\uD06C\uD0D1 \uC800\uC7A5\uC18C\uB97C \uCF1C\uACE0 \uC6D0\uBCF8\uC744 \uC62E\uAE30\uBA74 \uACF5\uAC04\uC774 \uD06C\uAC8C \uBE44\uC5B4\uC694."), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uCD94\uC815\uCE58\uC608\uC694 (\uC6D0\uBCF8 \uD06C\uAE30 + \uC7A5\uB2F9 \uBBF8\uB9AC\uBCF4\uAE30 0.45 MB). \uC815\uD655\uD55C \uAC12\uC740 Supabase \uB300\uC2DC\uBCF4\uB4DC \u2192 Settings \u2192 Usage.")));
};

/* 사진 탭의 '저장 용량' 버튼으로 여는 창 (관리자·부모) */
const StorageUsageModal = ({
  open,
  onClose
}) => {
  const desk = useDesk();
  const {
    isAdmin
  } = useAuth();
  const [rows, setRows] = useState(null);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    setRows(null);
    COL.photos().limit(5000).get().then(sn => {
      if (alive) setRows(sn.docs.map(d => ({
        id: d.id,
        ...d.data()
      })));
    }).catch(() => {
      if (alive) setRows([]);
    });
    return () => {
      alive = false;
    };
  }, [open]);
  const usage = rows ? estimateUsage(rows, desk.enabled) : null;
  return /*#__PURE__*/React.createElement(Modal, {
    open: open,
    onClose: onClose,
    title: "\uD83D\uDCE6 \uC800\uC7A5 \uC6A9\uB7C9"
  }, /*#__PURE__*/React.createElement("div", {
    className: "space-y-3"
  }, /*#__PURE__*/React.createElement(UsageCard, {
    usage: usage
  }), isAdmin && /*#__PURE__*/React.createElement(EgressCard, null), isAdmin && /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    className: "w-full text-sm",
    onClick: () => {
      onClose();
      location.hash = "#/more/storage";
    }
  }, "\uB370\uC2A4\uD06C\uD0D1 \uC800\uC7A5\uC18C \xB7 \uC6D0\uBCF8 \uC62E\uAE30\uAE30 \u203A")));
};
const StorageCards = () => {
  const toast = useToast();
  const confirm = useConfirm();
  const baby = useBaby();
  const desk = useDesk();
  const savedUrl = baby.desk && baby.desk.url || "";
  const savedOn = !!(baby.desk && baby.desk.enabled);
  const [url, setUrl] = useState(savedUrl);
  const [health, setHealth] = useState(null); // null=아직, {ok,...}
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rows, setRows] = useState(null); // 모든 사진 행 (용량 계산)
  const [tick, setTick] = useState(0);
  const [mig, setMig] = useState(null); // {done,total,ok,fail,skip,freed,running}
  const stopRef = useRef(false);
  useEffect(() => setUrl(savedUrl), [savedUrl]);
  useEffect(() => {
    let alive = true;
    COL.photos().limit(5000).get().then(s => {
      if (alive) setRows(s.docs.map(d => ({
        id: d.id,
        ...d.data()
      })));
    }).catch(() => {
      if (alive) setRows([]);
    });
    return () => {
      alive = false;
    };
  }, [tick]);
  useEffect(() => {
    let alive = true;
    if (desk.client) desk.client.health().then(h => alive && setHealth(h));else setHealth(null);
    return () => {
      alive = false;
    };
  }, [desk.client]);
  const usage = rows ? estimateUsage(rows, desk.enabled) : null;
  const pct = usage ? Math.min(100, usage.pct) : 0;
  const barCls = pct >= 90 ? "bg-rose-500" : pct >= 70 ? "bg-amber-400" : "bg-teal-500";
  // 옮길 수 있는 것: Supabase 에 원본이 있고 미리보기가 있는 사진
  const movable = (rows || []).filter(p => p.storagePath && !isDeskPath(p.storagePath) && p.previewPath && isValidDeskKey(p.storagePath));
  const noPreview = (rows || []).filter(p => p.storagePath && !isDeskPath(p.storagePath) && !p.previewPath).length;
  const check = async () => {
    const u = normalizeDeskUrl(url);
    if (!u) {
      toast("https:// 로 시작하는 주소를 넣어 주세요.", "error");
      return;
    }
    setChecking(true);
    try {
      deskTrust.trust(u); // 관리자가 직접 넣은 주소 = 이 기기에서 확인한 주소
      const h = await deskClientFor(u).health(true);
      setHealth(h);
      toast(h.ok ? `데스크탑과 연결됐어요 ✅${h.free != null ? ` · 여유 ${fmtBytes(h.free)}` : ""}` : `연결 실패: ${h.error}`, h.ok ? "success" : "error");
    } finally {
      setChecking(false);
    }
  };
  const save = async enabled => {
    const trimmed = url.trim();
    const u = trimmed ? normalizeDeskUrl(trimmed) : null;
    if (trimmed && !u) {
      toast("https:// 로 시작하는 주소를 넣어 주세요.", "error");
      return;
    }
    setSaving(true);
    try {
      if (u) deskTrust.trust(u);
      await COL.settings().set({
        desk: {
          url: u || "",
          enabled: !!(u && enabled)
        }
      }, {
        merge: true
      });
      toast(u && enabled ? "이제 새 사진 원본은 데스크탑에 저장돼요 💾" : u ? "주소를 저장했어요. 원본은 아직 Supabase 에 올라가요." : "데스크탑 저장소를 지웠어요.", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setSaving(false);
    }
  };
  const migrate = async () => {
    if (!desk.client) return;
    const h = await desk.client.health(true);
    setHealth(h);
    if (!h.ok) {
      toast(`데스크탑에 연결할 수 없어요 (${h.error})`, "error");
      return;
    }
    const ok = await confirm(`Supabase 에 있는 원본 ${movable.length}장을 데스크탑으로 옮길까요?\n\n여러 장씩 복사하고, 데스크탑에 같은 크기로 저장된 것을 확인한 뒤에만 Supabase 쪽 원본을 지워요. 미리보기·썸네일은 그대로 둬서 갤러리는 바뀌지 않아요. 중간에 멈춰도 안전해요.`, {
      ok: "옮기기",
      variant: "lavender"
    });
    if (!ok) return;
    stopRef.current = false;
    const list = [...movable].sort((a, b) => toDate(a.createdAt) - toDate(b.createdAt));
    const st = {
      done: 0,
      total: list.length,
      ok: 0,
      fail: 0,
      freed: 0,
      running: true
    };
    setMig({
      ...st
    });
    await runPool(list, 4, async p => {
      if (stopRef.current) return;
      try {
        const key = p.storagePath;
        const res = await fetchSigned(key);
        const blob = await res.blob();
        if (!blob.size) throw new Error("빈 파일");
        await desk.client.put(key, blob, blob.type || "image/jpeg");
        const sz = await desk.client.size(key);
        if (sz !== blob.size) throw new Error(`크기가 달라요 (${sz} ≠ ${blob.size})`);
        await COL.photos().doc(p.id).update({
          storagePath: DESK_PREFIX + key
        });
        await removeStorage([key]); // 여기까지 와야 Supabase 쪽을 지운다
        st.ok++;
        st.freed += blob.size;
      } catch (e) {
        st.fail++;
        console.warn("원본 옮기기 실패", p.id, e);
      }
      st.done++;
      setMig({
        ...st
      });
    });
    st.running = false;
    setMig({
      ...st
    });
    setTick(t => t + 1);
    toast(`${st.ok}장 옮김${st.fail ? ` · ${st.fail}장 실패(다음에 다시)` : ""} · Supabase ${fmtBytes(st.freed)} 비움`, st.fail ? "error" : "success");
  };
  const deskOn = savedOn && desk.client;
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(UsageCard, {
    usage: usage
  }), /*#__PURE__*/React.createElement(EgressCard, null), /*#__PURE__*/React.createElement(Card, {
    className: "p-4 space-y-3 storage-desk"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white"
  }, "\uD83D\uDCBE \uB370\uC2A4\uD06C\uD0D1 \uC800\uC7A5\uC18C"), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 mt-0.5"
  }, "24\uC2DC\uAC04 \uCF1C \uB454 \uC9D1 \uCEF4\uD4E8\uD130 \uD558\uB4DC\uB514\uC2A4\uD06C\uC5D0 \uC0AC\uC9C4 ", /*#__PURE__*/React.createElement("b", null, "\uC6D0\uBCF8"), "\uC744 \uB46C\uC694. \uBBF8\uB9AC\uBCF4\uAE30\uB294 Supabase \uC5D0 \uB0A8\uC544 \uB370\uC2A4\uD06C\uD0D1\uC774 \uAEBC\uC838 \uC788\uC5B4\uB3C4 \uAC24\uB7EC\uB9AC\uB294 \uADF8\uB300\uB85C\uC608\uC694. \uC124\uCE58\uBC95\uC740 \uC800\uC7A5\uC18C\uC758 ", /*#__PURE__*/React.createElement("code", null, "desktop-store/README.md"), ".")), /*#__PURE__*/React.createElement(Field, {
    label: "\uB370\uC2A4\uD06C\uD0D1 \uC8FC\uC18C (https)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: url,
    onChange: e => setUrl(e.target.value),
    placeholder: "https://toto.tailxxxx.ts.net",
    inputMode: "url",
    autoCapitalize: "off",
    autoCorrect: "off",
    "aria-label": "\uB370\uC2A4\uD06C\uD0D1 \uC8FC\uC18C"
  })), health && /*#__PURE__*/React.createElement("p", {
    className: `text-sm ${health.ok ? "text-teal-600 dark:text-teal-400" : "text-rose-500"}`,
    role: "status"
  }, health.ok ? `🟢 연결됨${health.files != null ? ` · 원본 ${health.files}장` : ""}${health.used != null ? ` · ${fmtBytes(health.used)} 사용` : ""}${health.free != null ? ` · 여유 ${fmtBytes(health.free)}` : ""}` : `🔴 연결 안 됨 · ${health.error}`), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-2"
  }, /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    onClick: check,
    disabled: checking || !url.trim(),
    className: "text-sm py-2.5"
  }, checking ? "확인 중…" : "🔌 연결 확인"), deskOn ? /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    onClick: () => save(false),
    disabled: saving,
    className: "text-sm py-2.5"
  }, "\u23F8 \uC6D0\uBCF8 \uC800\uC7A5 \uB044\uAE30") : /*#__PURE__*/React.createElement(Btn, {
    onClick: () => save(true),
    disabled: saving || !url.trim(),
    className: "text-sm py-2.5"
  }, "\uD83D\uDCBE \uCF1C\uAE30 (\uC0C8 \uC6D0\uBCF8\uC744 \uB370\uC2A4\uD06C\uD0D1\uC5D0)")), deskOn && /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-teal-600 dark:text-teal-400"
  }, "\u2705 \uC0C8\uB85C \uC62C\uB9AC\uB294 \uC0AC\uC9C4\uC758 \uC6D0\uBCF8\uC740 \uB370\uC2A4\uD06C\uD0D1\uC5D0 \uC800\uC7A5\uB3FC\uC694. \uB370\uC2A4\uD06C\uD0D1\uC774 \uAEBC\uC838 \uC788\uC73C\uBA74 \uADF8\uB54C\uB9CC Supabase \uC5D0 \uC62C\uB77C\uAC00\uC694."), savedUrl && url.trim() !== savedUrl && /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    onClick: () => save(savedOn),
    disabled: saving,
    className: "w-full text-sm py-2.5"
  }, "\uC8FC\uC18C\uB9CC \uC800\uC7A5"), savedUrl && !url.trim() && /*#__PURE__*/React.createElement(Btn, {
    variant: "danger",
    onClick: () => save(false),
    disabled: saving,
    className: "w-full text-sm py-2.5"
  }, "\uB370\uC2A4\uD06C\uD0D1 \uC800\uC7A5\uC18C \uC9C0\uC6B0\uAE30 (\uC774\uBBF8 \uC62E\uAE34 \uC6D0\uBCF8\uC740 \uB370\uC2A4\uD06C\uD0D1\uC5D0 \uADF8\uB300\uB85C)")), desk.client && /*#__PURE__*/React.createElement(DeskBackupCard, {
    client: desk.client
  }), desk.client && /*#__PURE__*/React.createElement(Card, {
    className: "p-4 space-y-3 storage-migrate"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white"
  }, "\uD83D\uDE9A Supabase \uC6D0\uBCF8\uC744 \uB370\uC2A4\uD06C\uD0D1\uC73C\uB85C"), !rows ? /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-400"
  }, "\uC138\uB294 \uC911\u2026") : /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-600 dark:text-slate-300"
  }, "\uC62E\uAE38 \uC218 \uC788\uB294 \uC6D0\uBCF8 ", /*#__PURE__*/React.createElement("b", null, movable.length, "\uC7A5"), noPreview ? ` (미리보기 없는 ${noPreview}장은 건너뜀)` : ""), mig && /*#__PURE__*/React.createElement("div", {
    className: "space-y-1"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-500"
  }, mig.running ? "옮기는 중" : "끝", " \xB7 ", mig.done, " / ", mig.total, " \xB7 \uC131\uACF5 ", mig.ok, mig.fail ? ` · 실패 ${mig.fail}` : "", " \xB7 ", fmtBytes(mig.freed), " \uBE44\uC6C0"), /*#__PURE__*/React.createElement("div", {
    className: "h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden"
  }, /*#__PURE__*/React.createElement("div", {
    className: "h-full bg-teal-500 transition-all",
    style: {
      width: `${mig.total ? mig.done / mig.total * 100 : 0}%`
    }
  }))), mig && mig.running ? /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    onClick: () => {
      stopRef.current = true;
    },
    className: "w-full text-sm py-2.5"
  }, "\u23F9 \uC5EC\uAE30\uAE4C\uC9C0\uB9CC (\uC548\uC804\uD558\uAC8C \uBA48\uCDA4)") : /*#__PURE__*/React.createElement(Btn, {
    variant: "lavender",
    onClick: migrate,
    disabled: !movable.length || !(health && health.ok),
    className: "w-full text-sm py-2.5"
  }, "\uD83D\uDE9A ", movable.length, "\uC7A5 \uC62E\uAE30\uAE30"), !(health && health.ok) && /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uB370\uC2A4\uD06C\uD0D1\uC774 \uC5F0\uACB0\uB3FC \uC788\uC5B4\uC57C \uC62E\uAE38 \uC218 \uC788\uC5B4\uC694. \uC704\uC5D0\uC11C \uC5F0\uACB0 \uD655\uC778\uC744 \uB20C\uB7EC \uBCF4\uC138\uC694.")));
};

/* focus 가 주어지면 그 섹션만 보여준다 (더보기에서 들어온 경우).
   focus 가 없으면 예전처럼 전부 보여준다. */
const Settings = ({
  focus = null,
  dark: darkProp,
  setDark: setDarkProp
} = {}) => {
  const {
    user,
    profile,
    isAdmin
  } = useAuth();
  const albumReady = useAlbumReady();
  const show = name => !focus || focus === name;
  const toast = useToast();
  const confirm = useConfirm();
  const baby = useBaby();
  const [users, setUsers] = useState(null);
  const [babyForm, setBabyForm] = useState({
    name: baby.name,
    birthDate: baby.birthDate || "",
    birthTime: baby.birthTime || "",
    dueDate: baby.dueDate || "",
    sex: baby.sex || "",
    unitsVol: baby.units && baby.units.vol || "ml"
  });
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupProg, setBackupProg] = useState(null);
  const [nickOpen, setNickOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [statusUser, setStatusUser] = useState(null); // 현황보기 대상

  useEffect(() => setBabyForm({
    name: baby.name,
    birthDate: baby.birthDate || "",
    birthTime: baby.birthTime || "",
    dueDate: baby.dueDate || "",
    sex: baby.sex || "",
    unitsVol: baby.units && baby.units.vol || "ml"
  }), [baby]);
  useEffect(() => {
    if (!isAdmin) return;
    const unsub = COL.users().onSnapshot(snap => setUsers(snap.docs.map(d => ({
      uid: d.id,
      ...d.data()
    }))));
    return () => unsub();
  }, [isAdmin]);

  /* 총관리자(가족을 만든 사람)만 관리자·부모를 지정한다. 다른 관리자(예: 엄마)는
     관람전용·가족으로만. 실제로 막는 건 DB 트리거이고, 여기선 버튼만 고른다.
     함수가 없으면(006 적용 전) 예전처럼 모두 총관리자. */
  const [owner, setOwner] = useState(true);
  useEffect(() => {
    if (!isAdmin) return;
    let alive = true;
    sb.rpc("family_role_info").then(({
      data,
      error
    }) => {
      if (alive && !error && data && typeof data.owner === "boolean") setOwner(data.owner);
    }, () => {});
    return () => {
      alive = false;
    };
  }, [isAdmin]);
  const roleKey = u => u.roleDb === "family" ? "family" : u.role; // 화면에선 가족도 viewer 라 DB 이름으로 가른다
  const lockedForMe = u => !owner && u.approved !== false && (u.role === "admin" || u.role === "member");
  const saveBaby = async () => {
    try {
      const {
        unitsVol,
        ...rest
      } = babyForm;
      await COL.settings().set({
        ...rest,
        units: {
          vol: unitsVol || "ml"
        }
      }, {
        merge: true
      });
      toast("아기 정보를 저장했어요.", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    }
  };
  const setRole = async (u, role) => {
    try {
      await COL.users().doc(u.uid).update({
        role
      });
      toast(`${u.name}님을 ${roleLabel(role)}(으)로 변경했어요.`, "success");
    } catch (e) {
      toast(errMsg(e), "error");
    }
  };
  const toggleDisabled = async u => {
    // 관리자 계정은 차단 불가 (잠금 방지)
    if (u.role === "admin" && !u.disabled) {
      toast("관리자 계정은 차단할 수 없어요.", "error");
      return;
    }
    // 클라이언트 SDK로는 Auth disabled 직접 변경 불가 → Firestore 플래그로 표시(앱 차단용)
    try {
      await COL.users().doc(u.uid).update({
        disabled: !u.disabled
      });
      toast(u.disabled ? "차단 해제했어요." : "차단했어요.", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    }
  };
  const resetPw = async u => {
    try {
      await auth.sendPasswordResetEmail(u.email);
      toast(`${u.name}님께 재설정 메일 발송`, "success");
    } catch (e) {
      toast(errMsg(e), "error");
    }
  };
  const deleteUser = async u => {
    if (u.uid === user.uid) {
      toast("본인 계정은 여기서 삭제할 수 없어요.", "error");
      return;
    }
    if (!(await confirm(`'${u.name}' (${u.email}) 계정을 삭제할까요?\n앱 목록에서 제거됩니다. (로그인 계정 자체는 Supabase 대시보드 → Authentication → Users 에서 삭제)`, {
      ok: "삭제"
    }))) return;
    try {
      await COL.users().doc(u.uid).delete();
      toast("계정을 삭제했어요.", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    }
  };
  const approveUser = async (u, role) => {
    try {
      await COL.users().doc(u.uid).update({
        approved: true,
        disabled: false,
        role: role || u.role || "viewer"
      });
      toast(`${u.name}님을 승인했어요.`, "success");
    } catch (e) {
      toast(errMsg(e), "error");
    }
  };

  // 데이터 내보내기/백업
  const download = (content, filename, mime) => {
    const blob = new Blob([content], {
      type: mime
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const fetchAllRecords = async () => {
    const snap = await COL.records().limit(3000).get();
    return snap.docs.map(d => ({
      id: d.id,
      ...d.data()
    })).filter(r => !r.deleted_at).sort((a, b) => toDate(a.at) - toDate(b.at));
  };
  const detailOf = r => {
    switch (r.type) {
      case "feeding":
        return `${{
          breast: "직수",
          expressed: "모유",
          formula: "분유",
          mixed: "혼합"
        }[r.kind] || ""}${r.side ? "/" + {
          left: "왼쪽",
          right: "오른쪽",
          both: "양쪽"
        }[r.side] : ""}${r.amount ? " " + r.amount + "ml" : ""}${r.durationMin ? " " + r.durationMin + "분" : ""}`;
      case "sleep":
        return `${r.naptype === "night" ? "밤잠" : "낮잠"} ${r.durationMin ? Math.min(1440, r.durationMin) + "분" : ""}`;
      case "diaper":
        return {
          pee: "소변",
          poo: "대변",
          both: "소변+대변"
        }[r.diaperType] || "";
      case "pump":
        return `${{
          left: "왼쪽",
          right: "오른쪽",
          both: "양쪽"
        }[r.side] || ""}${r.amount ? " " + r.amount + "ml" : ""}`;
      case "solid":
        return `${r.food || ""}${r.amount ? " " + r.amount : ""}${r.reaction && r.reaction !== "none" ? " [반응:" + r.reaction + "]" : ""}`;
      case "med":
        return `${r.name || ""}${r.dose ? " " + r.dose : ""}`;
      case "growth":
        return `${r.height ? "키" + r.height + "cm " : ""}${r.weight ? "몸무게" + r.weight + "kg " : ""}${r.head ? "머리" + r.head + "cm" : ""}`;
      case "health":
        return `${r.temp ? r.temp + "℃ " : ""}${r.symptom || ""} ${r.hospital || ""}`.trim();
      case "milestone":
        return `${r.title || ""} ${r.note || ""}`.trim();
      case "letter":
        return `${r.title || ""}`;
      case "memo":
        return r.text || "";
      default:
        return "";
    }
  };
  const exportCSV = async () => {
    try {
      const recs = await fetchAllRecords();
      const rows = [["종류", "날짜", "시간", "입력자", "상세"]];
      recs.forEach(r => {
        const d = toDate(r.at);
        rows.push([REC_LABEL[r.type] || r.type, d ? ymd(d) : "", d ? fmtTime(d) : "", r.creatorName || "", detailOf(r).replace(/[\n,]/g, " ")]);
      });
      const csv = "﻿" + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
      download(csv, `아기수첩_${ymd(new Date())}.csv`, "text/csv;charset=utf-8");
      toast("CSV로 내보냈어요.", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    }
  };
  /* 사진 한 장의 원본을 받아 base64 로 만든다 (Storage → data URL) */
  const fetchPhotoData = async p => {
    const path = p.storagePath || p.previewPath || p.thumbPath;
    if (!path) return null;
    // fetchSigned 는 주소가 만료되면 한 번 새로 받아 다시 시도한다.
    // 사진이 많아 백업이 오래 걸리면 도중에 만료되기 때문이다.
    const res = await fetchSigned(path);
    const blob = await res.blob();
    return await new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = () => reject(new Error("읽기 실패"));
      fr.readAsDataURL(blob);
    });
  };
  const backupJSON = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    setBackupProg({
      label: "준비 중",
      done: 0,
      total: 0
    });
    try {
      const [recs, photoSnap, userSnap, albumSnap] = await Promise.all([fetchAllRecords(), COL.photos().limit(3000).get(), COL.users().get().catch(() => ({
        docs: []
      })), COL.albums().limit(200).get().catch(() => ({
        docs: []
      }))]);
      const metas = photoSnap.docs.map(d => ({
        id: d.id,
        ...d.data()
      })).sort((a, b) => toDate(a.createdAt) - toDate(b.createdAt));
      const users = userSnap.docs.map(d => ({
        uid: d.id,
        ...d.data()
      }));
      const albums = albumSnap.docs.map(d => ({
        id: d.id,
        ...d.data()
      }));

      // 사진 원본을 하나씩 받아 담는다 (이게 없으면 복원할 때 사진이 사라진다)
      const photos = [];
      const failed = [];
      for (let i = 0; i < metas.length; i++) {
        setBackupProg({
          label: "사진 담는 중",
          done: i,
          total: metas.length
        });
        const p = metas[i];
        try {
          const dataUrl = await fetchPhotoData(p);
          if (dataUrl) photos.push({
            ...p,
            url: dataUrl
          });else failed.push(p.id);
        } catch (e) {
          failed.push(p.id);
        }
      }
      setBackupProg({
        label: "파일 만드는 중",
        done: metas.length,
        total: metas.length
      });
      const data = {
        exportedAt: new Date().toISOString(),
        version: 3,
        baby,
        records: recs,
        photos,
        users,
        albums,
        summary: {
          records: recs.length,
          photos: photos.length,
          photosExpected: metas.length,
          albums: albums.length,
          users: users.length,
          failedPhotoIds: failed
        }
      };
      const json = JSON.stringify(data);
      download(json, `또또백업_${ymd(new Date())}.json`, "application/json");

      // 무결성 확인 — 담긴 수가 DB 수와 맞는지 비교해서 그대로 알려준다
      const mb = (json.length / 1048576).toFixed(1);
      if (failed.length) {
        toast(`⚠️ 사진 ${photos.length}/${metas.length}장만 담겼어요. ${failed.length}장 실패 — 다시 시도해주세요.`, "error");
      } else {
        toast(`백업 완료 · 기록 ${recs.length}건 · 사진 ${photos.length}/${metas.length}장 · 앨범 ${albums.length}개 (${mb}MB)`, "success");
      }
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBackupBusy(false);
      setBackupProg(null);
    }
  };
  const printSummary = async () => {
    try {
      const recs = await fetchAllRecords();
      /* 이 창은 앱과 같은 출처라 로그인 세션을 읽을 수 있다 — 가족 누구나 쓰는
         메모·이름이 그대로 HTML 로 들어가면 관리자가 인쇄할 때 스크립트가 돈다.
         끼워 넣는 값은 전부 escapeHtml (src/lib/html.ts). */
      const e = escapeHtml;
      const rowsHtml = recs.slice(-500).reverse().map(r => {
        const d = toDate(r.at);
        return `<tr><td>${e(REC_LABEL[r.type] || r.type)}</td><td>${d ? e(ymd(d) + " " + fmtTime(d)) : ""}</td><td>${e(r.creatorName || "")}</td><td>${e(detailOf(r))}</td></tr>`;
      }).join("");
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>아기수첩 기록</title><style>body{font-family:sans-serif;padding:16px}h1{font-size:18px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #ccc;padding:4px 6px;text-align:left}th{background:#f1f5f9}</style></head><body><h1>🍼 ${e(baby.name)} 육아 기록 (${e(ymd(new Date()))})</h1><table><thead><tr><th>종류</th><th>일시</th><th>입력자</th><th>상세</th></tr></thead><tbody>${rowsHtml}</tbody></table><script>window.onload=function(){window.print()}<\/script></body></html>`;
      const w = window.open("", "_blank");
      if (w) {
        w.document.write(html);
        w.document.close();
      } else toast("팝업이 차단됐어요. 허용해주세요.", "error");
    } catch (e) {
      toast(errMsg(e), "error");
    }
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "p-4 space-y-4 pb-safe"
  }, show("settings") && /*#__PURE__*/React.createElement(Card, {
    className: "p-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-start justify-between"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white mb-2"
  }, "\uB0B4 \uACC4\uC815"), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-1.5"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => setNickOpen(true),
    className: "text-xs px-3 min-h-[44px] rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
  }, "\u270F\uFE0F \uB2C9\uB124\uC784 \uBCC0\uACBD"), /*#__PURE__*/React.createElement("button", {
    onClick: () => setPwOpen(true),
    className: "text-xs px-3 min-h-[44px] rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
  }, "\uD83D\uDD11 \uBE44\uBC00\uBC88\uD638 \uBCC0\uACBD"))), /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-700 dark:text-slate-200"
  }, /*#__PURE__*/React.createElement("b", null, profile && profile.name), " ", /*#__PURE__*/React.createElement("span", {
    className: "text-slate-400"
  }, "(\uB2C9\uB124\uC784)")), /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-400 mt-0.5"
  }, user.email), /*#__PURE__*/React.createElement("span", {
    className: `inline-block mt-1.5 text-xs px-2 py-0.5 rounded-full ${isAdmin ? "bg-violet-100 text-violet-600 dark:bg-violet-900/40" : "bg-slate-100 text-slate-500 dark:bg-slate-700"}`
  }, isAdmin ? "관리자" : roleLabel(profile && profile.role))), /*#__PURE__*/React.createElement(NicknameModal, {
    open: nickOpen,
    onClose: () => setNickOpen(false)
  }), /*#__PURE__*/React.createElement(PasswordModal, {
    open: pwOpen,
    onClose: () => setPwOpen(false)
  }), !focus && /*#__PURE__*/React.createElement(MyMedals, null), show("baby") && /*#__PURE__*/React.createElement(Card, {
    className: "p-4 space-y-3"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white"
  }, "\uC544\uAE30 \uC815\uBCF4 ", isAdmin ? "" : "(관리자만 수정)"), /*#__PURE__*/React.createElement(Field, {
    label: "\uC774\uB984"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls,
    value: babyForm.name,
    disabled: !isAdmin,
    onChange: e => setBabyForm({
      ...babyForm,
      name: e.target.value
    })
  })), /*#__PURE__*/React.createElement(Field, {
    label: "\uCD9C\uC0B0 \uC608\uC815\uC77C"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls + " w-full",
    type: "date",
    value: babyForm.dueDate,
    disabled: !isAdmin,
    onChange: e => setBabyForm({
      ...babyForm,
      dueDate: e.target.value
    })
  })), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-2 gap-3"
  }, /*#__PURE__*/React.createElement(Field, {
    label: "\uCD9C\uC0DD\uC77C (\uD0DC\uC5B4\uB09C \uB4A4 \uC785\uB825)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls + " w-full",
    type: "date",
    value: babyForm.birthDate,
    disabled: !isAdmin,
    onChange: e => setBabyForm({
      ...babyForm,
      birthDate: e.target.value
    })
  })), /*#__PURE__*/React.createElement(Field, {
    label: "\uCD9C\uC0DD \uC2DC\uAC01 (\uC120\uD0DD)"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls + " w-full",
    type: "time",
    value: babyForm.birthTime,
    disabled: !isAdmin,
    onChange: e => setBabyForm({
      ...babyForm,
      birthTime: e.target.value
    })
  }))), isAdmin ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(ChipGroup, {
    label: "\uC131\uBCC4 (WHO \uC131\uC7A5\uACE1\uC120\uC6A9)",
    value: babyForm.sex,
    onChange: v => setBabyForm({
      ...babyForm,
      sex: v
    }),
    options: [{
      value: "male",
      label: "👦 남아"
    }, {
      value: "female",
      label: "👧 여아"
    }]
  }), /*#__PURE__*/React.createElement(ChipGroup, {
    label: "\uC218\uC720\uB7C9 \uB2E8\uC704",
    value: babyForm.unitsVol,
    onChange: v => setBabyForm({
      ...babyForm,
      unitsVol: v
    }),
    options: [{
      value: "ml",
      label: "ml"
    }, {
      value: "oz",
      label: "oz (온스)"
    }]
  })) : /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-500 dark:text-slate-400"
  }, "\uC131\uBCC4: ", babyForm.sex === "male" ? "남아" : babyForm.sex === "female" ? "여아" : "미설정", " \xB7 \uC218\uC720\uB7C9: ", babyForm.unitsVol), isAdmin && /*#__PURE__*/React.createElement(Btn, {
    onClick: saveBaby,
    className: "w-full"
  }, "\uC800\uC7A5")), isAdmin && show("backup") && /*#__PURE__*/React.createElement(Card, {
    className: "p-4 space-y-3"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white"
  }, "\uB370\uC774\uD130 \uB0B4\uBCF4\uB0B4\uAE30"), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uC18C\uC544\uACFC \uC9C4\uB8CC\xB7\uAE30\uB85D \uBCF4\uAD00\uC6A9\uC73C\uB85C \uB0B4\uBCF4\uB0BC \uC218 \uC788\uC5B4\uC694."), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-3 gap-2"
  }, /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    onClick: exportCSV,
    className: "text-sm py-2.5"
  }, "\uD83D\uDCC4 CSV"), /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    onClick: printSummary,
    className: "text-sm py-2.5"
  }, "\uD83D\uDDA8\uFE0F \uC778\uC1C4/PDF"), /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    onClick: backupJSON,
    disabled: backupBusy,
    className: "text-sm py-2.5"
  }, backupBusy ? "백업 중…" : "💾 백업"), isAdmin && /*#__PURE__*/React.createElement(Btn, {
    variant: "lavender",
    onClick: () => setImportOpen(true),
    className: "text-sm py-2.5"
  }, "\uD83D\uDCE5 \uAC00\uC838\uC624\uAE30")), backupProg && /*#__PURE__*/React.createElement("div", {
    className: "mt-2 space-y-1"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-500"
  }, backupProg.label, " ", backupProg.total ? `${backupProg.done} / ${backupProg.total}` : ""), /*#__PURE__*/React.createElement("div", {
    className: "h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden"
  }, /*#__PURE__*/React.createElement("div", {
    className: "h-full bg-teal-500 transition-all",
    style: {
      width: `${backupProg.total ? backupProg.done / backupProg.total * 100 : 5}%`
    }
  }))), isAdmin && /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 mt-2"
  }, "\uD83D\uDCE5 \uAC00\uC838\uC624\uAE30 \u2014 \uBC31\uC5C5(JSON)\uC744 \uC774\uACF3\uC73C\uB85C \uB418\uC0B4\uB9BD\uB2C8\uB2E4. \uBC31\uC5C5\uC5D0\uB294 \uC0AC\uC9C4 \uC6D0\uBCF8\uC774 \uD568\uAED8 \uB2F4\uAE41\uB2C8\uB2E4.")), /*#__PURE__*/React.createElement(ImportModal, {
    open: importOpen,
    onClose: () => setImportOpen(false)
  }), isAdmin && show("storage") && /*#__PURE__*/React.createElement(StorageCards, null), isAdmin && show("dbfix") && /*#__PURE__*/React.createElement(DbFixCard, null), show("widget") && /*#__PURE__*/React.createElement(DdayWidgetCard, null), show("settings") && /*#__PURE__*/React.createElement(Card, {
    className: "p-4 space-y-2"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-sm text-slate-600 dark:text-slate-300"
  }, "\uC571 \uBC84\uC804"), /*#__PURE__*/React.createElement("span", {
    className: "text-sm font-bold text-teal-600 dark:text-teal-400"
  }, APP_VERSION)), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uD654\uBA74\uC774 \uC608\uC804 \uADF8\uB300\uB85C\uBA74 \uC544\uB798 \uBC84\uD2BC\uC744 \uB20C\uB7EC \uC800\uC7A5\uB41C \uD654\uBA74\uC744 \uC9C0\uC6B0\uACE0 \uC0C8\uB85C \uBC1B\uC544\uC624\uC138\uC694."), /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    className: "w-full text-sm py-2.5",
    onClick: async () => {
      try {
        if (window.caches) {
          const ks = await caches.keys();
          await Promise.all(ks.map(k => caches.delete(k)));
        }
        if (navigator.serviceWorker) {
          const rs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(rs.map(r => r.unregister()));
        }
      } catch (e) {/* 무시 */}
      location.reload(true);
    }
  }, "\uD83D\uDD04 \uCD5C\uC2E0\uC73C\uB85C \uC0C8\uB85C\uACE0\uCE68")), isAdmin && show("family") && users && /*#__PURE__*/React.createElement(AccessOverview, {
    users: users.filter(u => u.approved !== false && !u.disabled),
    onOpen: setStatusUser
  }), isAdmin && show("family") && /*#__PURE__*/React.createElement(FamilyOthersCard, {
    owner: owner
  }), isAdmin && show("family") && /*#__PURE__*/React.createElement(Card, {
    className: "p-4 space-y-3"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "font-bold text-slate-800 dark:text-white"
  }, "\uACC4\uC815 \uAD00\uB9AC ", /*#__PURE__*/React.createElement("span", {
    className: "text-[12px] font-normal text-slate-400"
  }, owner ? "(총관리자)" : "(관람전용·가족만 승인)")), /*#__PURE__*/React.createElement(Btn, {
    onClick: () => setAddOpen(true),
    className: "text-sm py-2 px-3"
  }, "\uD83D\uDC8C \uAC00\uC871 \uCD08\uB300")), albumReady && /*#__PURE__*/React.createElement(InviteManager, null), !owner && /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-700/50 rounded-lg px-3 py-2"
  }, "\uC0C8 \uAC00\uC871\uC740 ", /*#__PURE__*/React.createElement("b", null, "\uAD00\uB78C\uC804\uC6A9"), "\uC774\uB098 ", /*#__PURE__*/React.createElement("b", null, "\uAC00\uC871"), "\uC73C\uB85C\uB9CC \uC2B9\uC778\uD560 \uC218 \uC788\uC5B4\uC694. \uAD00\uB9AC\uC790\xB7\uAD6C\uC131\uC6D0(\uBD80\uBAA8) \uC9C0\uC815\uC740 \uCD1D\uAD00\uB9AC\uC790\uB9CC \uD574\uC694."), !users ? /*#__PURE__*/React.createElement(Spinner, null) : /*#__PURE__*/React.createElement("ul", {
    className: "space-y-2"
  }, [...users].sort((a, b) => (a.approved === false ? -1 : 1) - (b.approved === false ? -1 : 1)).map(u => {
    const pending = u.approved === false && u.role !== "admin";
    return /*#__PURE__*/React.createElement("li", {
      key: u.uid,
      className: `border rounded-xl p-3 ${pending ? "border-amber-300 bg-amber-50/50 dark:bg-amber-900/20" : "border-slate-100 dark:border-slate-700"}`
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center justify-between"
    }, /*#__PURE__*/React.createElement("div", {
      className: "min-w-0"
    }, /*#__PURE__*/React.createElement("p", {
      className: "font-medium text-slate-800 dark:text-white truncate"
    }, u.name, " ", u.uid === user.uid && /*#__PURE__*/React.createElement("span", {
      className: "text-[12px] text-teal-500"
    }, "(\uB098)"), " ", u.disabled && /*#__PURE__*/React.createElement("span", {
      className: "text-xs text-rose-400"
    }, "(\uCC28\uB2E8\uB428)")), /*#__PURE__*/React.createElement("p", {
      className: "text-xs text-slate-400 truncate"
    }, u.email, " ", /*#__PURE__*/React.createElement("span", {
      className: "text-slate-300"
    }, "#", (u.uid || "").slice(-4)))), /*#__PURE__*/React.createElement("span", {
      className: `text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${pending ? "bg-amber-200 text-amber-700" : u.role === "admin" ? "bg-violet-100 text-violet-600 dark:bg-violet-900/40" : u.role === "viewer" ? "bg-amber-100 text-amber-600 dark:bg-amber-900/40" : "bg-slate-100 text-slate-500 dark:bg-slate-700"}`
    }, pending ? "승인대기" : roleLabel(roleKey(u)))), /*#__PURE__*/React.createElement("div", {
      className: "flex items-center justify-between mt-1"
    }, /*#__PURE__*/React.createElement("p", {
      className: "text-[12px] text-slate-400"
    }, "\uD83C\uDFC5 \uC811\uC18D ", medalStats(u).login, "\uC77C \xB7 \u270D\uFE0F \uD3B8\uC9C0 ", medalStats(u).letter, "\uD68C \xB7 ", earnedMedals(u).map(m => m.icon).join(" ") || "메달 없음"), /*#__PURE__*/React.createElement("button", {
      onClick: () => setStatusUser(u),
      className: "text-[12px] text-teal-600 dark:text-teal-400 whitespace-nowrap shrink-0 min-h-[44px] px-2 -mr-2"
    }, "\uD604\uD669\uBCF4\uAE30 \u203A")), pending ? /*#__PURE__*/React.createElement("div", {
      className: "flex flex-wrap gap-1.5 mt-2"
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => approveUser(u, "viewer"),
      className: "text-xs px-3 min-h-[44px] rounded-lg bg-teal-500 text-white font-medium"
    }, "\u2713 \uAD00\uB78C\uC804\uC6A9 \uC2B9\uC778"), /*#__PURE__*/React.createElement("button", {
      onClick: () => approveUser(u, "family"),
      className: "text-xs px-3 min-h-[44px] rounded-lg bg-sky-500 text-white font-medium"
    }, "\u2713 \uAC00\uC871 \uC2B9\uC778"), owner && /*#__PURE__*/React.createElement("button", {
      onClick: () => approveUser(u, "member"),
      className: "text-xs px-3 min-h-[44px] rounded-lg bg-violet-400 text-white font-medium"
    }, "\u2713 \uAD6C\uC131\uC6D0 \uC2B9\uC778"), /*#__PURE__*/React.createElement("button", {
      onClick: () => toggleDisabled(u),
      className: "text-xs px-3 min-h-[44px] rounded-lg bg-amber-100 text-amber-600"
    }, "\uAC70\uC808(\uCC28\uB2E8)"), u.uid !== user.uid && /*#__PURE__*/React.createElement("button", {
      onClick: () => deleteUser(u),
      className: "text-xs px-3 min-h-[44px] rounded-lg bg-rose-100 text-rose-600"
    }, "\uD83D\uDDD1\uFE0F \uC0AD\uC81C")) : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
      className: "mt-2"
    }, /*#__PURE__*/React.createElement("span", {
      className: "block text-[12px] text-slate-400 mb-1"
    }, "\uB4F1\uAE09"), u.role === "admin" ? /*#__PURE__*/React.createElement("span", {
      className: "inline-block text-xs px-3 py-1.5 rounded-lg bg-violet-100 text-violet-600 dark:bg-violet-900/40"
    }, "\uD83D\uDC51 \uAD00\uB9AC\uC790 (\uACE0\uC815)") : lockedForMe(u) ? /*#__PURE__*/React.createElement("span", {
      className: "inline-block text-xs px-3 py-1.5 rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-700"
    }, roleLabel(roleKey(u)), " \xB7 \uCD1D\uAD00\uB9AC\uC790\uB9CC \uBC14\uAFC0 \uC218 \uC788\uC5B4\uC694") : /*#__PURE__*/React.createElement("div", {
      className: "flex flex-wrap gap-1.5"
    }, (owner ? ["viewer", "family", "member", "admin"] : ["viewer", "family"]).map(r => /*#__PURE__*/React.createElement("button", {
      key: r,
      onClick: () => setRole(u, r),
      "aria-pressed": roleKey(u) === r,
      className: `text-xs px-3 min-h-[44px] rounded-lg border ${roleKey(u) === r ? "bg-teal-500 border-teal-500 text-white" : "bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300"}`
    }, roleLabel(r))))), /*#__PURE__*/React.createElement("div", {
      className: "flex flex-wrap gap-1.5 mt-2"
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => resetPw(u),
      className: "text-xs px-3 min-h-[44px] rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
    }, "\uBE44\uBC88 \uC7AC\uC124\uC815"), (u.role !== "admin" || u.disabled) && !lockedForMe(u) && /*#__PURE__*/React.createElement("button", {
      onClick: () => toggleDisabled(u),
      className: "text-xs px-3 min-h-[44px] rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
    }, u.disabled ? "차단 해제" : "차단"), u.uid !== user.uid && !lockedForMe(u) && /*#__PURE__*/React.createElement("button", {
      onClick: () => deleteUser(u),
      className: "text-xs px-3 min-h-[44px] rounded-lg bg-rose-100 text-rose-600 dark:bg-rose-900/40"
    }, "\uD83D\uDDD1\uFE0F \uC0AD\uC81C"))));
  })), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 leading-relaxed"
  }, "\u203B \uC5EC\uAE30\uC11C ", /*#__PURE__*/React.createElement("b", null, "\uCC28\uB2E8\xB7\uC0AD\uC81C"), "\uD558\uBA74 \uADF8 \uC0AC\uB78C\uC740 \uC571\uC5D0 \uB4E4\uC5B4\uC640\uB3C4 \uC544\uBB34\uAC83\uB3C4 \uBABB \uBD10\uC694(\uAC00\uC871 \uB370\uC774\uD130 \uC811\uADFC\uC774 \uB9C9\uD798). \uB85C\uADF8\uC778 \uACC4\uC815 \uC790\uCCB4\uAE4C\uC9C0 \uC9C0\uC6B0\uB824\uBA74 ", /*#__PURE__*/React.createElement("b", null, "Supabase \uB300\uC2DC\uBCF4\uB4DC \u2192 Authentication \u2192 Users"), "\uC5D0\uC11C \uC9C0\uC6B0\uC138\uC694. \uBCF4\uC548\uC0C1 \uC571\uC5D0\uC11C\uB294 \uBABB \uC9C0\uC6CC\uC694.")), /*#__PURE__*/React.createElement(AddAccountModal, {
    open: addOpen,
    onClose: () => setAddOpen(false)
  }), /*#__PURE__*/React.createElement(UserStatusModal, {
    open: !!statusUser,
    onClose: () => setStatusUser(null),
    u: statusUser
  }));
};

/* 초대 코드 관리 (006 이 있을 때) — 만료일 · 새 코드(7일) · 초대 취소 · 링크 공유.
   링크는 앱 주소 + ?invite=코드 (사진 링크가 아니다). 가입 화면이 코드를 채운다.
   회수는 계정 관리의 차단·등급 변경으로 한다. */
const InviteManager = () => {
  const toast = useToast();
  const confirm = useConfirm();
  const [info, setInfo] = useState(null); // {code, expiresAt} · null=불러오는 중
  const [busy, setBusy] = useState(false);
  const load = async () => {
    try {
      const {
        data,
        error
      } = await sb.rpc("invite_info");
      if (error) throw error;
      setInfo(AL.parseInviteInfo(data));
    } catch (e) {
      setInfo({
        code: null,
        expiresAt: null,
        failed: errMsg(e)
      });
    }
  };
  useEffect(() => {
    load();
  }, []);
  const reset = async () => {
    if (!(await confirm("새 초대 코드를 만들까요? (7일 동안 쓸 수 있어요)\n예전 코드는 더 이상 쓸 수 없게 됩니다.", {
      ok: "새 코드",
      variant: "primary"
    }))) return;
    setBusy(true);
    try {
      const {
        error
      } = await sb.rpc("reset_invite_code", {
        p_days: 7
      });
      if (error) throw error;
      await load();
      toast("새 초대 코드를 만들었어요 (7일).", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const revoke = async () => {
    if (!(await confirm("초대를 취소할까요?\n지금 코드로는 더 가입할 수 없어요. 이미 가입한 가족은 그대로예요.", {
      ok: "초대 취소"
    }))) return;
    setBusy(true);
    try {
      const {
        error
      } = await sb.rpc("revoke_invite");
      if (error) throw error;
      await load();
      toast("초대를 취소했어요.", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const code = info && info.code;
  const link = code ? AL.inviteLink(location.origin, location.pathname, code) : "";
  const share = async () => {
    if (!link) return;
    const text = `또또 가족 앱에 초대합니다 👶\n아래 링크를 열고 가입하면 초대 코드가 채워져 있어요.\n${link}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: "또또 가족 앱",
          text,
          url: link
        });
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      toast("초대 링크를 복사했어요. 붙여넣어 보내세요!", "success");
    } catch (e) {
      toast("복사가 안 되면 링크를 길게 눌러 복사해 주세요.", "error");
    }
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "invite-card bg-slate-50 dark:bg-slate-900/40 rounded-2xl p-3 space-y-2"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center justify-between gap-2"
  }, /*#__PURE__*/React.createElement("div", {
    className: "min-w-0"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400"
  }, "\uCD08\uB300 \uCF54\uB4DC"), /*#__PURE__*/React.createElement("p", {
    className: "invite-code text-xl font-bold tracking-[0.25em] text-teal-600 dark:text-teal-300"
  }, !info ? "…" : code || "없음")), /*#__PURE__*/React.createElement("p", {
    className: "invite-expiry text-[12px] text-slate-500 dark:text-slate-300 text-right"
  }, !info ? "" : info.failed ? "불러오지 못했어요" : code ? AL.inviteExpiryText(info.expiresAt) : "초대 취소됨 · 새 코드를 만들면 다시 초대할 수 있어요")), link && /*#__PURE__*/React.createElement("input", {
    className: inputCls + " text-xs",
    value: link,
    readOnly: true,
    onFocus: e => e.target.select(),
    "aria-label": "\uCD08\uB300 \uB9C1\uD06C"
  }), /*#__PURE__*/React.createElement("div", {
    className: "grid grid-cols-3 gap-1.5"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: share,
    disabled: !code || busy,
    className: "text-xs px-2 min-h-[44px] rounded-lg bg-teal-500 text-white font-medium disabled:opacity-40"
  }, "\uD83D\uDC8C \uCD08\uB300 \uB9C1\uD06C \uACF5\uC720"), /*#__PURE__*/React.createElement("button", {
    onClick: reset,
    disabled: busy,
    className: "text-xs px-2 min-h-[44px] rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
  }, "\uC0C8 \uCF54\uB4DC (7\uC77C)"), /*#__PURE__*/React.createElement("button", {
    onClick: revoke,
    disabled: !code || busy,
    className: "text-xs px-2 min-h-[44px] rounded-lg bg-rose-100 text-rose-600 disabled:opacity-40"
  }, "\uCD08\uB300 \uCDE8\uC18C")), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 leading-relaxed"
  }, "\uAC00\uC785\uD55C \uAC00\uC871\uC740 ", /*#__PURE__*/React.createElement("b", null, "\uC2B9\uC778"), "\uD574\uC57C \uC0AC\uC9C4\uC744 \uBCFC \uC218 \uC788\uC5B4\uC694. \uACF5\uC720\uD558\uB294 \uAC74 \uC571 \uC8FC\uC18C\uC640 \uCF54\uB4DC\uBFD0\uC774\uC5D0\uC694(\uC0AC\uC9C4 \uB9C1\uD06C \uC544\uB2D8)."));
};

// 가족 초대 모달
//  Supabase 는 클라이언트에서 남의 계정을 만들 수 없습니다(세션이 바뀜).
//  대신 가족이 직접 가입하고 관리자가 승인하는 흐름을 씁니다.
const AddAccountModal = ({
  open,
  onClose
}) => {
  const toast = useToast();
  const confirm = useConfirm();
  const url = location.origin + location.pathname;
  const [code, setCode] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    sb.rpc("my_invite_code").then(({
      data
    }) => setCode(data || null)).catch(() => setCode(null));
  }, [open]);
  const reset = async () => {
    if (!(await confirm("초대코드를 새로 만들까요?\n예전 코드는 더 이상 쓸 수 없게 됩니다.", {
      ok: "새로 만들기",
      variant: "primary"
    }))) return;
    setBusy(true);
    try {
      const {
        data,
        error
      } = await sb.rpc("reset_invite_code");
      if (error) throw error;
      setCode(data);
      toast("새 초대코드를 만들었어요.", "success");
    } catch (e) {
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };
  // 가입 링크 — 열면 가입 화면이 뜨고 초대코드가 이미 들어가 있다 (앱 주소?invite=코드)
  const link = code ? AL.inviteLink(location.origin, location.pathname, code) : "";
  const msg = code ? `또또 가족 앱에 초대합니다 👶\n\n${link}\n\n1) 위 링크를 열면 가입 화면에 초대코드(${code})가 이미 들어가 있어요\n2) 이메일·비밀번호 정하고 가입\n\n가입 후 제가 승인하면 바로 사진을 보실 수 있어요.` : `또또 가족 앱에 초대합니다 👶\n\n${url}`;
  const copy = async t => {
    try {
      await navigator.clipboard.writeText(t);
      toast("복사했어요. 붙여넣기 하세요!", "success");
    } catch (e) {
      toast("복사가 안 되면 주소를 길게 눌러 복사해주세요.", "error");
    }
  };
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "또또 가족 앱",
          text: msg
        });
        return;
      } catch (e) {/* 취소 */}
    }
    copy(msg);
  };
  return /*#__PURE__*/React.createElement(Modal, {
    open: open,
    onClose: onClose,
    title: "\uAC00\uC871 \uCD08\uB300"
  }, /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "bg-teal-50 dark:bg-teal-900/20 rounded-2xl p-4"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm font-bold text-teal-700 dark:text-teal-300 mb-1"
  }, "\uCD08\uB300\uB294 3\uB2E8\uACC4\uC608\uC694"), /*#__PURE__*/React.createElement("ol", {
    className: "text-sm text-slate-600 dark:text-slate-300 space-y-1 list-decimal pl-4"
  }, /*#__PURE__*/React.createElement("li", null, "\uC544\uB798 ", /*#__PURE__*/React.createElement("b", null, "\uAC00\uC785 \uB9C1\uD06C"), "\uB97C \uBCF4\uB0B4\uC8FC\uC138\uC694"), /*#__PURE__*/React.createElement("li", null, "\uAC00\uC871\uC774 \uB9C1\uD06C\uB97C \uC5F4\uBA74 \uCD08\uB300\uCF54\uB4DC\uAC00 \uC774\uBBF8 \uB4E4\uC5B4\uAC00 \uC788\uC5B4\uC694 \u2192 \uC774\uBA54\uC77C\xB7\uBE44\uBC00\uBC88\uD638 \uB4F1\uB85D"), /*#__PURE__*/React.createElement("li", null, "\uC5EC\uAE30 ", /*#__PURE__*/React.createElement("b", null, "\uACC4\uC815 \uAD00\uB9AC"), " \uC5D0\uC11C ", /*#__PURE__*/React.createElement("b", null, "\uC2B9\uC778"), " \uD558\uACE0 \uB4F1\uAE09 \uC9C0\uC815"))), /*#__PURE__*/React.createElement("div", {
    className: "bg-slate-900 dark:bg-slate-950 rounded-2xl p-4 text-center"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 mb-1.5"
  }, "\uC6B0\uB9AC \uAC00\uC871 \uCD08\uB300\uCF54\uB4DC"), /*#__PURE__*/React.createElement("p", {
    className: "text-3xl font-bold tracking-[0.35em] text-teal-300 pl-[0.35em]"
  }, code || "······"), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2 justify-center mt-3"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => code && copy(code),
    disabled: !code,
    className: "text-xs px-3 min-h-[44px] rounded-lg bg-white/10 text-white disabled:opacity-40"
  }, "\uCF54\uB4DC \uBCF5\uC0AC"), /*#__PURE__*/React.createElement("button", {
    onClick: reset,
    disabled: busy,
    className: "text-xs px-3 min-h-[44px] rounded-lg bg-white/10 text-white/70 disabled:opacity-40"
  }, "\uC0C8\uB85C \uB9CC\uB4E4\uAE30"))), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 leading-relaxed -mt-1"
  }, "\uC774 \uCF54\uB4DC\uB97C \uB123\uACE0 \uAC00\uC785\uD574\uC57C ", /*#__PURE__*/React.createElement("b", null, "\uC6B0\uB9AC \uC544\uAE30"), " \uAE30\uB85D\uC5D0 \uD569\uB958\uD569\uB2C8\uB2E4. \uCF54\uB4DC \uC5C6\uC774 \uAC00\uC785\uD558\uBA74 \uADF8\uBD84\uC758 ", /*#__PURE__*/React.createElement("b", null, "\uC0C8 \uC544\uAE30 \uC218\uCCA9"), "\uC774 \uB530\uB85C \uB9CC\uB4E4\uC5B4\uC838\uC694."), /*#__PURE__*/React.createElement(Field, {
    label: "\uAC00\uC785 \uB9C1\uD06C (\uCD08\uB300\uCF54\uB4DC\uAC00 \uB4E4\uC5B4\uAC00 \uC788\uC5B4\uC694)"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex gap-2"
  }, /*#__PURE__*/React.createElement("input", {
    className: inputCls + " flex-1 text-xs",
    value: link || "초대코드를 불러오는 중…",
    readOnly: true,
    onFocus: e => e.target.select(),
    "aria-label": "\uCD08\uB300\uCF54\uB4DC\uAC00 \uB4E4\uC5B4\uAC04 \uAC00\uC785 \uB9C1\uD06C"
  }), /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    className: "px-3 text-sm",
    onClick: () => link && copy(link),
    disabled: !link
  }, "\uB9C1\uD06C \uBCF5\uC0AC"))), /*#__PURE__*/React.createElement(Btn, {
    onClick: share,
    className: "w-full"
  }, "\uD83D\uDC8C \uCD08\uB300 \uBA54\uC2DC\uC9C0 \uBCF4\uB0B4\uAE30"), /*#__PURE__*/React.createElement("p", {
    className: "text-[12px] text-slate-400 leading-relaxed"
  }, "\uAC00\uC871\uC774 \uBE44\uBC00\uBC88\uD638\uB97C \uC9C1\uC811 \uC815\uD558\uB2C8 \uB354 \uC548\uC804\uD574\uC694. \uAC00\uC785\uD558\uBA74 ", /*#__PURE__*/React.createElement("b", null, "\uAD00\uB78C\uC804\uC6A9 \xB7 \uC2B9\uC778\uB300\uAE30"), " \uC0C1\uD0DC\uB85C \uC2DC\uC791\uD558\uACE0, \uC2B9\uC778 \uC804\uC5D0\uB294 \uC0AC\uC9C4\uC774 \uD55C \uC7A5\uB3C4 \uBCF4\uC774\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.")));
};

/* ========================================================================
   24. 하단 네비게이션
   ======================================================================== */
/* 주소창에 현재 화면을 남긴다.
   · 모바일 Safari 에서 뒤로가기가 앱을 벗어나지 않고 이전 탭으로 간다
   · 새로고침해도 보던 화면이 그대로 열린다
   예) #/records/feeding, #/gallery, #/more/saved */
const useHashRoute = (fallback = "/dashboard") => {
  const read = () => (location.hash || "#" + fallback).slice(1) || fallback;
  const [path, setPath] = useState(read);
  useEffect(() => {
    const on = () => setPath(read());
    window.addEventListener("hashchange", on);
    if (!location.hash) history.replaceState(null, "", "#" + fallback);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const nav = useCallback((p, {
    replace = false
  } = {}) => {
    const next = "#" + (p.startsWith("/") ? p : "/" + p);
    if (location.hash === next) {
      setPath(next.slice(1));
      return;
    }
    if (replace) {
      history.replaceState(null, "", next);
      setPath(next.slice(1));
    } else location.hash = next;
  }, []);
  const parts = path.split("/").filter(Boolean);
  return {
    path,
    nav,
    tab: parts[0] || fallback.slice(1),
    sub: parts[1] || null
  };
};

/* 하단 메뉴는 5개까지만 둔다. 430px 에서 6개는 글자가 너무 작아진다.
   나머지는 '더보기' 안으로 — 기능을 없애지는 않는다. */
const MORE_ITEMS = [{
  id: "saved",
  icon: "🔖",
  label: "저장한 사진",
  desc: "나중에 볼 사진 모음"
}, {
  id: "medals",
  icon: "🏅",
  label: "메달",
  desc: "접속·편지 기록"
}, {
  id: "family",
  icon: "👥",
  label: "가족 관리",
  desc: "승인 · 권한 · 초대",
  adminOnly: true
}, {
  id: "baby",
  icon: "👶",
  label: "아기 정보",
  desc: "이름 · 출산예정일"
}, {
  id: "push",
  icon: "🔔",
  label: "알림",
  desc: "새 사진·댓글·편지 알림"
}, {
  id: "kids",
  icon: "👶",
  label: "아이 추가·전환",
  desc: "초대코드로 다른 아이도 보기"
}, {
  id: "widget",
  icon: "📱",
  label: "D-day 위젯",
  desc: "홈화면에 띄우기"
}, {
  id: "backup",
  icon: "💾",
  label: "데이터 백업",
  desc: "내보내기 · 가져오기",
  adminOnly: true
}, {
  id: "storage",
  icon: "📦",
  label: "저장 공간",
  desc: "용량 · 데스크탑 하드에 원본",
  adminOnly: true
}, {
  id: "dbfix",
  icon: "🛠",
  label: "DB 보안 수정",
  desc: "Supabase 에 붙여넣을 SQL",
  adminOnly: true
}, {
  id: "settings",
  icon: "⚙️",
  label: "설정",
  desc: "화면 · 단위 · 계정"
}];
const MoreMenu = ({
  nav
}) => {
  const {
    isAdmin,
    profile
  } = useAuth();
  const items = MORE_ITEMS.filter(m => !m.adminOnly || isAdmin);
  return /*#__PURE__*/React.createElement("div", {
    className: "p-4 space-y-4 pb-safe"
  }, /*#__PURE__*/React.createElement("div", {
    className: "px-1"
  }, /*#__PURE__*/React.createElement("h1", {
    className: "text-xl font-bold text-slate-800 dark:text-white"
  }, "\uB354\uBCF4\uAE30"), /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-400 mt-0.5"
  }, profile && profile.name || "", "\uB2D8")), /*#__PURE__*/React.createElement("div", {
    className: "space-y-2"
  }, items.map(m => /*#__PURE__*/React.createElement("button", {
    key: m.id,
    onClick: () => nav("/more/" + m.id),
    className: "w-full flex items-center gap-3 bg-white dark:bg-slate-800 rounded-2xl p-4 shadow-sm active:scale-[.99] transition text-left"
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-2xl w-9 text-center",
    "aria-hidden": "true"
  }, m.icon), /*#__PURE__*/React.createElement("span", {
    className: "flex-1 min-w-0"
  }, /*#__PURE__*/React.createElement("span", {
    className: "block text-base font-bold text-slate-800 dark:text-white"
  }, m.label), /*#__PURE__*/React.createElement("span", {
    className: "block text-sm text-slate-400 mt-0.5"
  }, m.desc)), /*#__PURE__*/React.createElement("span", {
    className: "text-slate-300 text-lg",
    "aria-hidden": "true"
  }, "\u203A")))));
};
const BottomNav = ({
  tab,
  setTab
}) => {
  const navs = [{
    id: "dashboard",
    icon: "🏠",
    label: "홈"
  }, {
    id: "records",
    icon: "📋",
    label: "기록"
  }, {
    id: "gallery",
    icon: "🖼️",
    label: "사진"
  }, {
    id: "letters",
    icon: "💌",
    label: "편지"
  }, {
    id: "more",
    icon: "⋯",
    label: "더보기"
  }];
  return /*#__PURE__*/React.createElement("nav", {
    className: "shrink-0 bg-white/95 dark:bg-slate-800/95 backdrop-blur border-t border-slate-100 dark:border-slate-700 nav-safe",
    "aria-label": "\uC8FC\uC694 \uBA54\uB274"
  }, /*#__PURE__*/React.createElement("div", {
    className: "max-w-[430px] mx-auto flex"
  }, navs.map(n => {
    const active = tab === n.id;
    return /*#__PURE__*/React.createElement("button", {
      key: n.id,
      onClick: () => setTab(n.id),
      "aria-current": active ? "page" : undefined,
      className: `flex-1 flex flex-col items-center justify-center gap-0.5 py-2 min-h-[56px] ${active ? "text-teal-500" : "text-slate-500 dark:text-slate-400"}`
    }, /*#__PURE__*/React.createElement("span", {
      className: "text-[22px] leading-none",
      "aria-hidden": "true"
    }, n.icon), /*#__PURE__*/React.createElement("span", {
      className: "text-[12px] font-medium"
    }, n.label));
  })));
};

/* ========================================================================
   24-b. 관람전용 앱 셸 (갤러리 / 편지 / 메달)
   ======================================================================== */
const ViewerApp = ({
  dark,
  setDark
}) => {
  const [tab, setTab] = useState("gallery");
  // 🔔 알림 링크(#/gallery/p-…)로 오면 갤러리 탭으로 — 사진은 갤러리가 연다
  useEffect(() => {
    const on = () => {
      if (/^#\/gallery\/p-/.test(location.hash || "")) setTab("gallery");
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const pendingReady = usePendingReady(); // 006 9장이 있으면 사진을 올려 승인받을 수 있다
  const [upOpen, setUpOpen] = useState(false);
  const navs = [{
    id: "gallery",
    icon: "🖼️",
    label: "갤러리"
  }, {
    id: "letters",
    icon: "💌",
    label: "편지"
  }, {
    id: "medals",
    icon: "🏅",
    label: "메달"
  }];
  return /*#__PURE__*/React.createElement("div", {
    className: "app-shell tablet-shell bg-warm"
  }, /*#__PURE__*/React.createElement(Header, {
    dark: dark,
    setDark: setDark
  }), /*#__PURE__*/React.createElement(MedalWatcher, null), /*#__PURE__*/React.createElement(EgressStarter, null), /*#__PURE__*/React.createElement(PushPrompt, null), /*#__PURE__*/React.createElement(DbHealthBanner, null), /*#__PURE__*/React.createElement("main", {
    className: "app-main"
  }, /*#__PURE__*/React.createElement("div", {
    className: "px-4 pt-3"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-400"
  }, "\uAD00\uB78C \uACC4\uC815 \xB7 \uC0AC\uC9C4 \uAC10\uC0C1 \u2764\uFE0F \xB7 \uD3B8\uC9C0 \uC791\uC131 \xB7 \uBA54\uB2EC \uC218\uC9D1", pendingReady ? " · 사진 올리기(관리자 승인 후 공개)" : "", "\uC774 \uAC00\uB2A5\uD574\uC694")), tab === "gallery" && /*#__PURE__*/React.createElement("div", {
    className: "px-4 pt-3"
  }, /*#__PURE__*/React.createElement(MilestoneCard, null)), tab === "gallery" && /*#__PURE__*/React.createElement(Gallery, {
    canUpload: pendingReady,
    openUpload: () => setUpOpen(true)
  }), pendingReady && /*#__PURE__*/React.createElement(UploadModal, {
    open: upOpen,
    onClose: () => setUpOpen(false),
    asViewer: true
  }), tab === "letters" && /*#__PURE__*/React.createElement(Letters, null), tab === "medals" && /*#__PURE__*/React.createElement("div", {
    className: "p-4 pb-safe space-y-4"
  }, /*#__PURE__*/React.createElement(MyMedals, null), /*#__PURE__*/React.createElement(PushCard, null))), /*#__PURE__*/React.createElement("nav", {
    className: "shrink-0 bg-white/95 dark:bg-slate-800/95 backdrop-blur border-t border-slate-100 dark:border-slate-700 nav-safe",
    "aria-label": "\uC8FC\uC694 \uBA54\uB274"
  }, /*#__PURE__*/React.createElement("div", {
    className: "max-w-[430px] mx-auto flex"
  }, navs.map(n => /*#__PURE__*/React.createElement("button", {
    key: n.id,
    onClick: () => setTab(n.id),
    "aria-current": tab === n.id ? "page" : undefined,
    className: `flex-1 flex flex-col items-center gap-0.5 py-2.5 ${tab === n.id ? "text-teal-500" : "text-slate-400"}`
  }, /*#__PURE__*/React.createElement("span", {
    className: "text-xl",
    "aria-hidden": "true"
  }, n.icon), /*#__PURE__*/React.createElement("span", {
    className: "text-[12px] font-medium"
  }, n.label))))));
};

/* ========================================================================
   백업 가져오기 — 기존 Firebase 백업(JSON)을 Supabase 로 옮긴다.
   · 기록/설정은 그대로, 사진은 base64 를 Storage 에 업로드
   · 원래 작성자 이름(creatorName)은 보존하고 소유권만 현재 관리자에게 귀속
     (예전 계정 admin@baby.app 등은 실제 도메인이 아니라 재가입이 불가)
   ======================================================================== */
const fsTime = v => {
  if (!v) return null;
  if (typeof v === "object" && v.seconds != null) return new Date(v.seconds * 1000);
  const d = new Date(v);
  return isNaN(d) ? null : d;
};
const ImportModal = ({
  open,
  onClose
}) => {
  const {
    user,
    profile,
    isAdmin
  } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState([]);
  const [prog, setProg] = useState(null);
  const [done, setDone] = useState(false);
  const fileRef = useRef();
  const say = m => setLog(l => [...l, m]);
  const pick = async e => {
    const f = (e.target.files || [])[0];
    if (!f) return;
    setErr("");
    setData(null);
    setLog([]);
    setDone(false);
    try {
      const j = JSON.parse(await f.text());
      if (!j || !Array.isArray(j.records) && !Array.isArray(j.photos)) throw new Error("형식이 맞지 않아요.");
      if (!Array.isArray(j.photos)) {
        setErr("이 백업에는 사진이 없습니다(구버전). 육아수첩에서 백업을 다시 받아주세요.");
      }
      setData(j);
    } catch (ex) {
      setErr("파일을 읽지 못했어요: " + (ex.message || ex));
    }
  };
  const run = async () => {
    if (!data || !user) return;
    setBusy(true);
    setLog([]);
    setDone(false);
    let okR = 0,
      okP = 0,
      skip = 0,
      bad = 0;
    try {
      // 1) 아기 설정 — 실패해도 기록·사진 가져오기는 계속한다
      if (data.baby) {
        try {
          const bb = {
            ...data.baby
          };
          delete bb.units;
          // 데스크탑 주소는 가져오지 않는다 — 파일 하나로 로그인 토큰이 남의 서버로 가게 할 수 있다
          delete bb.desk;
          await COL.settings().set(bb, {
            merge: true
          });
          say(`✅ 아기 정보 (${bb.name || "이름없음"}) 반영`);
        } catch (e) {
          say(`⚠️ 아기 정보 반영 실패 (계속 진행): ${errMsg(e)}`);
        }
      }

      // 2) 기록
      const recs = (data.records || []).filter(r => r && r.type);
      for (let i = 0; i < recs.length; i++) {
        const r = recs[i];
        setProg({
          label: "기록",
          done: i,
          total: recs.length
        });
        try {
          const {
            id,
            type,
            at,
            createdAt,
            createdBy,
            creatorName,
            ...rest
          } = r;
          // 날짜형 필드를 Date 로 되살린다
          Object.keys(rest).forEach(k => {
            if (rest[k] && typeof rest[k] === "object" && rest[k].seconds != null) rest[k] = fsTime(rest[k]);
          });
          await COL.records().add({
            type,
            ...rest,
            at: fsTime(at) || new Date(),
            createdAt: fsTime(createdAt) || fsTime(at) || new Date(),
            createdBy: user.uid,
            // 소유권은 현재 계정
            creatorName: creatorName || "가족" // 표시 이름은 원본 유지
          });
          okR++;
        } catch (e) {
          bad++;
        }
      }
      say(`✅ 기록 ${okR}건 가져옴${bad ? ` (실패 ${bad}건)` : ""}`);

      // 3) 사진 (base64 → Storage)
      const photos = (data.photos || []).filter(p => p && typeof p.url === "string" && p.url.startsWith("data:"));
      const noData = (data.photos || []).length - photos.length;
      for (let i = 0; i < photos.length; i++) {
        const p = photos[i];
        setProg({
          label: "사진",
          done: i,
          total: photos.length
        });
        try {
          const file = dataUrlToFile(p.url, `${p.id || "photo"}.jpg`);
          const up = await uploadPhotoFile(file);
          await COL.photos().add({
            uploadedBy: user.uid,
            uploaderName: p.uploaderName || "가족",
            caption: p.caption || "",
            category: p.category || "baby",
            people: p.people || [],
            place: p.place || "",
            gps: p.gps || null,
            vis: p.vis || "public",
            takenAt: fsTime(p.takenAt) || fsTime(p.createdAt) || new Date(),
            createdAt: fsTime(p.createdAt) || new Date(),
            ...up
          });
          okP++;
        } catch (e) {
          bad++;
        }
      }
      say(`✅ 사진 ${okP}장 가져옴${noData ? ` (원본 없는 ${noData}장 건너뜀)` : ""}`);
      if (skip) say(`⏭️ ${skip}건 건너뜀`);
      setProg(null);
      setDone(true);
      toast(`가져오기 완료 · 기록 ${okR}건 · 사진 ${okP}장`, "success");
    } catch (e) {
      say("❌ " + errMsg(e));
      toast(errMsg(e), "error");
    } finally {
      setBusy(false);
      setProg(null);
    }
  };
  if (!isAdmin) return null;
  const nRec = data ? (data.records || []).length : 0;
  const nPho = data ? (data.photos || []).length : 0;
  const nUsr = data ? (data.users || []).length : 0;
  return /*#__PURE__*/React.createElement(Modal, {
    open: open,
    onClose: busy ? () => {} : onClose,
    title: "\uBC31\uC5C5 \uAC00\uC838\uC624\uAE30"
  }, /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, !data && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-600 dark:text-slate-300"
  }, "\uAE30\uC874 \uC721\uC544\uC218\uCCA9\uC5D0\uC11C \uBC1B\uC740 ", /*#__PURE__*/React.createElement("b", null, "JSON \uBC31\uC5C5"), "\uC744 \uC120\uD0DD\uD558\uBA74 \uAE30\uB85D\xB7\uC0AC\uC9C4\xB7\uC544\uAE30 \uC815\uBCF4\uB97C \uC774\uACF3\uC73C\uB85C \uC62E\uAE41\uB2C8\uB2E4."), /*#__PURE__*/React.createElement("input", {
    ref: fileRef,
    type: "file",
    accept: "application/json,.json",
    onChange: pick,
    className: "hidden"
  }), /*#__PURE__*/React.createElement("button", {
    onClick: () => fileRef.current && fileRef.current.click(),
    className: "w-full border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-2xl py-8 text-slate-400 hover:border-teal-400"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-3xl mb-1"
  }, "\uD83D\uDCC2"), /*#__PURE__*/React.createElement("p", {
    className: "text-sm"
  }, "\uBC31\uC5C5 \uD30C\uC77C \uC120\uD0DD"))), err && /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-rose-500 bg-rose-50 dark:bg-rose-900/20 rounded-xl p-3"
  }, err), data && !done && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Card, {
    className: "p-4 space-y-1 bg-slate-50 dark:bg-slate-700/40"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-sm font-bold text-slate-700 dark:text-slate-200"
  }, "\uAC00\uC838\uC62C \uB0B4\uC6A9"), /*#__PURE__*/React.createElement("p", {
    className: "text-sm text-slate-600 dark:text-slate-300"
  }, "\uD83D\uDCCB \uAE30\uB85D ", nRec, "\uAC74 \xB7 \uD83D\uDCF7 \uC0AC\uC9C4 ", nPho, "\uC7A5 \xB7 \uD83D\uDC65 \uACC4\uC815 ", nUsr, "\uAC1C"), data.baby && /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-400"
  }, "\uC544\uAE30: ", data.baby.name, data.baby.dueDate ? ` · 출산예정 ${data.baby.dueDate}` : ""), /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-400"
  }, "\uB0B4\uBCF4\uB0B8 \uB0A0\uC9DC: ", data.exportedAt ? fmtDateTime(data.exportedAt) : "-")), /*#__PURE__*/React.createElement("div", {
    className: "bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-3 text-xs text-amber-800 dark:text-amber-200 space-y-1"
  }, /*#__PURE__*/React.createElement("p", null, "\xB7 \uD3B8\uC9C0\xB7\uC0AC\uC9C4\uC758 ", /*#__PURE__*/React.createElement("b", null, "\uC6D0\uB798 \uC791\uC131\uC790 \uC774\uB984\uC740 \uADF8\uB300\uB85C"), " \uBCF4\uC785\uB2C8\uB2E4."), /*#__PURE__*/React.createElement("p", null, "\xB7 \uB2E4\uB9CC \uC218\uC815\xB7\uC0AD\uC81C \uAD8C\uD55C\uC740 ", /*#__PURE__*/React.createElement("b", null, profile && profile.name || "현재 계정"), " \uC5D0\uAC8C \uADC0\uC18D\uB429\uB2C8\uB2E4."), /*#__PURE__*/React.createElement("p", null, "\xB7 \uC5EC\uB7EC \uBC88 \uB204\uB974\uBA74 ", /*#__PURE__*/React.createElement("b", null, "\uC911\uBCF5\uC73C\uB85C \uB4E4\uC5B4\uAC11\uB2C8\uB2E4."), " \uD55C \uBC88\uB9CC \uC2E4\uD589\uD558\uC138\uC694.")), /*#__PURE__*/React.createElement(Btn, {
    onClick: run,
    disabled: busy,
    className: "w-full tap-lg"
  }, busy ? "가져오는 중…" : `⬆️ ${nRec + nPho}건 가져오기`)), prog && /*#__PURE__*/React.createElement("div", {
    className: "space-y-1"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-slate-500"
  }, prog.label, " ", prog.done, " / ", prog.total), /*#__PURE__*/React.createElement("div", {
    className: "h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden"
  }, /*#__PURE__*/React.createElement("div", {
    className: "h-full bg-teal-500 transition-all",
    style: {
      width: `${prog.total ? prog.done / prog.total * 100 : 0}%`
    }
  }))), log.length > 0 && /*#__PURE__*/React.createElement("div", {
    className: "bg-slate-50 dark:bg-slate-700/40 rounded-xl p-3 space-y-1"
  }, log.map((l, i) => /*#__PURE__*/React.createElement("p", {
    key: i,
    className: "text-xs text-slate-600 dark:text-slate-300"
  }, l))), done && /*#__PURE__*/React.createElement(Btn, {
    variant: "ghost",
    onClick: onClose,
    className: "w-full tap-lg"
  }, "\uB2EB\uAE30")));
};

/* Scriptable 위젯 원본 (scriptable/toto-dday.js 에서 자동 생성).
   __NAME__ 등 자리표시자를 우리 아기 값으로 바꿔서 복사해 준다. */
const WIDGET_SRC = `// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: pink; icon-glyph: baby-carriage;
/* ===========================================================================
   또또 D-day 위젯 · Scriptable (iOS / iPadOS)
   ---------------------------------------------------------------------------
   아이패드·아이폰 홈화면에 또또 출산까지 남은 날을 띄웁니다.
   태어난 뒤에는 birthDate 만 채우면 자동으로 "생후 N일 (D+N)" 로 바뀝니다.

   [설치]
   1) App Store 에서 Scriptable 설치 (무료)
   2) Scriptable 앱 → 우측 상단 + → 이 파일 내용 전체 붙여넣기
   3) 이름을 "또또 D-day" 로 저장
   4) ★ 크게 보려면 반드시 [홈화면] 에 추가하세요.
      홈화면 빈 곳 길게 누르기 → 왼쪽 위 + → Scriptable →
      좌우로 밀어서 [제일 큰 것] 선택 → 위젯 추가
      · 아이패드: 가로로 아주 긴 것(extraLarge)이 제일 큽니다
      · 잠금화면 위젯은 iOS 가 크기를 고정해서 못 키웁니다(작게 나오는 게 정상)
   5) 추가된 위젯 길게 누르기 → "위젯 편집" → Script = 또또 D-day
      (Run Script 로 두면 탭했을 때 앱이 열립니다)
   =========================================================================== */

// ── 처음 값 (Scriptable 앱에서 ▶︎ 실행하면 화면에서 바꿀 수 있습니다) ────────
const DEFAULTS = {
  name: "__NAME__",
  dueDate: "__DUE__",
  birthDate: "__BIRTH__",
  birthTime: "__BIRTHTIME__",
  appUrl: "__APPURL__",
  stamp: "__STAMP__",     // 앱이 이 코드를 만들 때의 아기 정보 요약 — 바뀌면 새 코드로 본다
};
// ───────────────────────────────────────────────────────────────────────────

/* 저장된 설정 — 앱에서 ▶︎ 로 실행해 입력하면 기기에 보관되고,
   위젯은 그 값을 씁니다. 아기가 태어나면 앱에서 코드를 다시 복사해
   붙여넣거나, 여기서 출생일만 다시 넣으면 D+ 로 바뀝니다. */
const STORE_KEY = "toto-dday-config";

const loadConfig = () => {
  try {
    if (Keychain.contains(STORE_KEY)) {
      const saved = JSON.parse(Keychain.get(STORE_KEY));
      /* 앱에서 새로 복사한 코드(stamp 가 다름)가 저장값보다 우선한다.
         예전에는 저장값이 이겨서, 태어난 뒤 코드를 다시 붙여넣어도 D- 그대로였다.
         같은 코드를 다시 붙여넣은 거면(stamp 같음) 위젯에서 손으로 고친 값을 지킨다. */
      if (saved.stamp === DEFAULTS.stamp) return { ...DEFAULTS, ...saved };
      return { ...saved, ...DEFAULTS };
    }
  } catch (e) { /* 저장값이 깨졌으면 기본값 사용 */ }
  return { ...DEFAULTS };
};
const saveConfig = (c) => {
  try { Keychain.set(STORE_KEY, JSON.stringify(c)); return true; }
  catch (e) { return false; }
};

const BABY = loadConfig();

/* YYYY-MM-DD 인지, 진짜 존재하는 날짜인지 확인 */
const isValidDate = (s) => {
  if (!s) return true;                       // 비워두는 건 허용(출생일)
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
};

/* 앱에서 ▶︎ 실행했을 때 뜨는 입력 화면 */
async function editConfig() {
  const a = new Alert();
  a.title = "D-day 위젯 설정";
  a.message = "날짜는 2026-12-14 처럼 입력하세요.\\n아기가 태어났으면 출생일을 채우면 D+ 로 바뀝니다.";
  a.addTextField("아기 이름", BABY.name || "");
  a.addTextField("출산 예정일 (YYYY-MM-DD)", BABY.dueDate || "");
  a.addTextField("출생일 (없으면 비워두기)", BABY.birthDate || "");
  a.addAction("저장");
  a.addCancelAction("취소");

  const picked = await a.present();
  if (picked !== 0) return false;            // 취소

  const name = (a.textFieldValue(0) || "").trim().slice(0, 20) || "아기";
  const due = (a.textFieldValue(1) || "").trim();
  const birth = (a.textFieldValue(2) || "").trim();

  if (!isValidDate(due) || !isValidDate(birth)) {
    const e = new Alert();
    e.title = "날짜 형식을 확인해주세요";
    e.message = "2026-12-14 형식이어야 합니다.\\n입력한 값: " +
      (isValidDate(due) ? birth : due);
    e.addAction("확인");
    await e.present();
    return await editConfig();               // 다시 입력받기
  }
  if (!due && !birth) {
    const e = new Alert();
    e.title = "날짜가 필요해요";
    e.message = "출산 예정일 또는 출생일 중 하나는 입력해주세요.";
    e.addAction("확인");
    await e.present();
    return await editConfig();
  }

  BABY.name = name; BABY.dueDate = due; BABY.birthDate = birth;
  const ok = saveConfig({ name, dueDate: due, birthDate: birth, birthTime: BABY.birthTime, appUrl: BABY.appUrl, stamp: DEFAULTS.stamp });
  if (!ok) {
    const e = new Alert();
    e.title = "저장하지 못했어요";
    e.message = "이번 실행에만 반영됩니다. 다시 시도해주세요.";
    e.addAction("확인");
    await e.present();
  }
  return true;
}

const C = {
  from: new Color("#7dd3c0"),
  to: new Color("#a78bfa"),
  white: new Color("#ffffff"),
  soft: new Color("#ffffff", 0.72),
  faint: new Color("#ffffff", 0.34),
  track: new Color("#ffffff", 0.22),
};

/* 자정 기준으로 날짜 차이를 센다 (시각 때문에 하루 틀어지는 것 방지) */
const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const daysBetween = (a, b) => Math.round((midnight(b) - midnight(a)) / 86400000);

function computeState() {
  const today = new Date();

  if (BABY.birthDate) {
    const born = new Date(BABY.birthDate + "T00:00:00");
    const days = daysBetween(born, today);
    if (days >= 0) {
      const weeks = Math.floor(days / 7);
      const months = Math.floor(days / 30.44);
      // 다가오는 기념일 — 앱 홈과 같은 순서
      // (태어난 날이 1일이라 100일은 99일 뒤, 생일은 같은 날짜)
      const bday = (y) => daysBetween(born, new Date(born.getFullYear() + y, born.getMonth(), born.getDate()));
      const ms = [[99, "100일"], [199, "200일"], [bday(1), "첫 생일"], [bday(2), "두 번째 생일"]];
      const up = ms.find((m) => m[0] >= days);
      const t = /^\\d{2}:\\d{2}$/.test(BABY.birthTime || "") ? " " + BABY.birthTime : "";
      return {
        mode: "born",
        big: \`D+\${days + 1}\`,
        sub: \`생후 \${days + 1}일\`,
        detail: days === 0 ? "오늘 태어났어요 🎉"
              : months >= 1 ? \`\${weeks}주 · 약 \${months}개월\`
              : \`\${weeks}주 \${days % 7}일\`,
        foot: \`\${BABY.birthDate.replace(/-/g, ".")}\${t} 출생\`,
        progress: up ? Math.min(1, days / up[0]) : 1,
        progressLabel: !up ? ""
                     : up[0] === days ? \`\${up[1]} 🎂\`
                     : \`\${up[1]}까지 D-\${up[0] - days}\`,
      };
    }
  }

  if (BABY.dueDate) {
    const due = new Date(BABY.dueDate + "T00:00:00");
    const left = daysBetween(today, due);
    const gaDays = 280 - left;               // 임신 주수 = 40주(280일) - 남은 일수
    const w = Math.floor(gaDays / 7), d = gaDays % 7;
    return {
      mode: "pregnant",
      big: left > 0 ? \`D-\${left}\` : left === 0 ? "D-DAY" : \`D+\${-left}\`,
      sub: gaDays > 0 ? \`임신 \${w}주 \${d}일\` : "곧 만나요",
      detail: left > 0 ? \`출산까지 \${left}일\` : left === 0 ? "오늘이 예정일이에요" : \`예정일 \${-left}일 지남\`,
      foot: \`\${BABY.dueDate.replace(/-/g, ".")} 예정\`,
      progress: Math.max(0, Math.min(1, gaDays / 280)),
      progressLabel: \`\${Math.min(100, Math.round((gaDays / 280) * 100))}%\`,
    };
  }

  return { mode: "unknown", big: "—", sub: "날짜를 설정하세요", detail: "", foot: "", progress: 0, progressLabel: "" };
}

/* 진행 막대를 이미지로 그린다 (Scriptable 에 프로그레스 뷰가 없어서) */
function progressBar(ratio, width, height) {
  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;

  const r = height / 2;
  ctx.setFillColor(C.track);
  ctx.fillPath(roundedRectPath(0, 0, width, height, r));

  const w = Math.max(height, width * Math.max(0, Math.min(1, ratio)));
  ctx.setFillColor(C.white);
  ctx.fillPath(roundedRectPath(0, 0, w, height, r));

  return ctx.getImage();
}
function roundedRectPath(x, y, w, h, r) {
  const p = new Path();
  p.addRoundedRect(new Rect(x, y, w, h), r, r);
  return p;
}

/* ── 잠금화면 위젯 (accessory*) ─────────────────────────────────────────────
   iOS 가 크기를 고정하고 색도 단색으로 강제하므로, 여기서는 배경/색을 쓰지 않고
   글자만 최대한 크게 넣는다. 크게 보고 싶으면 홈화면 위젯을 쓰세요. */
function buildAccessory(size) {
  const s = computeState();
  const w = new ListWidget();
  w.url = BABY.appUrl;
  w.setPadding(0, 0, 0, 0);

  if (size === "accessoryInline") {
    // 시계 위 한 줄 — 아이콘+텍스트만 가능
    w.addText(\`🍼 \${BABY.name} \${s.big} · \${s.sub}\`);
    return w;
  }

  if (size === "accessoryCircular") {
    // 원형 — 숫자만
    const st = w.addStack();
    st.layoutVertically();
    st.centerAlignContent();
    const n = st.addText(s.big.replace("D", ""));   // "-88"
    n.font = Font.boldSystemFont(20);
    n.centerAlignText();
    n.minimumScaleFactor = 0.5;
    n.lineLimit = 1;
    const l = st.addText("또또");
    l.font = Font.systemFont(9);
    l.centerAlignText();
    return w;
  }

  // accessoryRectangular — 잠금화면에서 제일 큰 것 (약 160x72pt)
  const t1 = w.addText(\`🍼 \${BABY.name}\`);
  t1.font = Font.semiboldSystemFont(12);
  t1.lineLimit = 1;
  const t2 = w.addText(s.big);
  t2.font = Font.boldSystemFont(30);
  t2.lineLimit = 1;
  t2.minimumScaleFactor = 0.5;
  const t3 = w.addText(s.sub);
  t3.font = Font.systemFont(11);
  t3.lineLimit = 1;
  t3.minimumScaleFactor = 0.7;
  return w;
}

/* 크기별 타이포 — 숫자를 최대한 크게.
   가로로 긴 위젯(medium / extraLarge)은 [큰 숫자 | 설명] 가로 배치로 바꿔서
   높이를 숫자에 전부 몰아준다. (iPad 위젯 pt: small 141 · medium 305x141 ·
   large 305x305 · extraLarge 634x305) */
const SIZING = {
  small:      { pad: 12, wide: false, head: 17, big: 56,  sub: 15, det: 0,  foot: 0,  bar: 0,   barH: 0 },
  medium:     { pad: 14, wide: true,  head: 20, big: 78,  sub: 19, det: 14, foot: 12, bar: 0,   barH: 0 },
  large:      { pad: 20, wide: false, head: 30, big: 128, sub: 30, det: 19, foot: 14, bar: 250, barH: 10 },
  extraLarge: { pad: 26, wide: true,  head: 40, big: 190, sub: 42, det: 26, foot: 18, bar: 300, barH: 13 },
};

function buildWidget(size) {
  const s = computeState();
  const z = SIZING[size] || SIZING.medium;
  const w = new ListWidget();

  const g = new LinearGradient();
  g.colors = [C.from, C.to];
  g.locations = [0, 1];
  g.startPoint = new Point(0, 0);
  g.endPoint = new Point(1, 1);
  w.backgroundGradient = g;
  w.url = BABY.appUrl;
  w.setPadding(z.pad, z.pad + 2, z.pad, z.pad + 2);

  const bigText = (host) => {
    const t = host.addText(s.big);
    t.font = Font.boldSystemFont(z.big);
    t.textColor = C.white;
    t.minimumScaleFactor = 0.45;
    t.lineLimit = 1;
    return t;
  };
  const nameRow = (host, big) => {
    const r = host.addStack();
    r.centerAlignContent();
    const i = r.addText("🍼");
    i.font = Font.systemFont(z.head);
    r.addSpacer(6);
    const n = r.addText(BABY.name);
    n.font = Font.boldSystemFont(z.head);
    n.textColor = C.white;
    n.lineLimit = 1;
    n.minimumScaleFactor = 0.6;
    if (big) {
      r.addSpacer();
      const b = r.addText(s.mode === "pregnant" ? "임신 중" : "육아 중");
      b.font = Font.systemFont(Math.max(11, z.head * 0.5));
      b.textColor = C.faint;
    }
    return r;
  };

  if (z.wide) {
    // ── 가로 배치: [ 큰 숫자 ][ 이름/부제/상세 ] ──
    const row = w.addStack();
    row.centerAlignContent();

    const left = row.addStack();
    left.layoutVertically();
    left.centerAlignContent();
    bigText(left);

    row.addSpacer(size === "extraLarge" ? 28 : 14);

    const right = row.addStack();
    right.layoutVertically();
    nameRow(right, false);
    right.addSpacer(size === "extraLarge" ? 8 : 3);
    const sub = right.addText(s.sub);
    sub.font = Font.mediumSystemFont(z.sub);
    sub.textColor = C.soft;
    sub.lineLimit = 1;
    sub.minimumScaleFactor = 0.6;
    if (z.det && s.detail) {
      const det = right.addText(s.detail);
      det.font = Font.systemFont(z.det);
      det.textColor = C.faint;
      det.lineLimit = 1;
      det.minimumScaleFactor = 0.7;
    }
    if (z.bar) {
      right.addSpacer(10);
      const bar = right.addImage(progressBar(s.progress, z.bar * 3, z.barH * 3));
      bar.imageSize = new Size(z.bar, z.barH);
      bar.cornerRadius = z.barH / 2;
    }
    if (z.foot) {
      right.addSpacer(6);
      const f = right.addText(s.foot + (s.progressLabel ? "  ·  " + s.progressLabel : ""));
      f.font = Font.systemFont(z.foot);
      f.textColor = C.faint;
      f.lineLimit = 1;
      f.minimumScaleFactor = 0.7;
    }
    row.addSpacer();
    return w;
  }

  // ── 세로 배치 (small / large) ──
  nameRow(w, size !== "small");
  w.addSpacer(size === "small" ? 2 : 6);
  bigText(w);
  const sub = w.addText(s.sub);
  sub.font = Font.mediumSystemFont(z.sub);
  sub.textColor = C.soft;
  sub.lineLimit = 1;
  sub.minimumScaleFactor = 0.6;
  if (z.det && s.detail) {
    const det = w.addText(s.detail);
    det.font = Font.systemFont(z.det);
    det.textColor = C.faint;
    det.lineLimit = 1;
  }
  if (z.bar) {
    w.addSpacer();
    const bar = w.addImage(progressBar(s.progress, z.bar * 3, z.barH * 3));
    bar.imageSize = new Size(z.bar, z.barH);
    bar.cornerRadius = z.barH / 2;
  } else {
    w.addSpacer();
  }
  if (z.foot) {
    w.addSpacer(7);
    const foot = w.addStack();
    const f1 = foot.addText(s.foot);
    f1.font = Font.systemFont(z.foot);
    f1.textColor = C.faint;
    f1.lineLimit = 1;
    if (s.progressLabel) {
      foot.addSpacer();
      const f2 = foot.addText(s.progressLabel);
      f2.font = Font.systemFont(z.foot);
      f2.textColor = C.faint;
      f2.lineLimit = 1;
    }
  }
  return w;
}

// ── 실행 ────────────────────────────────────────────────────────────────────
const family = config.widgetFamily || "medium";
const isAccessory = String(family).indexOf("accessory") === 0;   // 잠금화면 위젯

if (config.runsInWidget) {
  // 홈/잠금화면 위젯: 저장된 값으로 그리기만 한다
  Script.setWidget(isAccessory ? buildAccessory(family) : buildWidget(family));
} else {
  // Scriptable 앱에서 ▶︎ 로 실행: 설정을 고칠 수 있게 물어본 뒤 미리보기
  const menu = new Alert();
  menu.title = BABY.name + " D-day";
  menu.message = (function () {
    const s = computeState();
    return s.big + " · " + s.sub + "\\n" +
      (BABY.birthDate ? "출생일 " + BABY.birthDate : "출산예정일 " + (BABY.dueDate || "미설정"));
  })();
  menu.addAction("✏️ 날짜 수정");
  menu.addAction("👀 미리보기");
  menu.addCancelAction("닫기");

  const pick = await menu.present();
  if (pick === 0) {
    const changed = await editConfig();
    if (changed) {
      const done = new Alert();
      const s = computeState();
      done.title = "저장했어요";
      done.message = BABY.name + " · " + s.big + "\\n" + s.sub +
        "\\n\\n홈화면 위젯은 잠시 뒤 자동으로 바뀝니다.";
      done.addAction("확인");
      await done.present();
    }
  }
  if (pick === 0 || pick === 1) {
    const w = isAccessory ? buildAccessory(family) : buildWidget(family);
    if (family === "small") await w.presentSmall();
    else if (family === "large" || family === "extraLarge") await w.presentLarge();
    else await w.presentMedium();
  }
}
Script.complete();
`;

/* ========================================================================
   25. 메인 앱 셸
   ======================================================================== */
/* 더보기 하위 화면. 기존 Settings 안의 카드들을 주제별로 나눠 보여준다.
   기능을 없애지 않고 위치만 정리한 것이다. */
const MoreDetail = ({
  section,
  nav,
  dark,
  setDark
}) => {
  const item = MORE_ITEMS.find(m => m.id === section);
  const title = item ? `${item.icon} ${item.label}` : "더보기";
  return /*#__PURE__*/React.createElement("div", {
    className: "pb-safe"
  }, /*#__PURE__*/React.createElement("div", {
    className: "flex items-center gap-2 px-4 pt-4"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => nav("/more"),
    "aria-label": "\uB354\uBCF4\uAE30\uB85C \uB3CC\uC544\uAC00\uAE30",
    className: "w-11 h-11 -ml-2 flex items-center justify-center text-2xl text-slate-500 dark:text-slate-300"
  }, "\u2039"), /*#__PURE__*/React.createElement("h1", {
    className: "text-lg font-bold text-slate-800 dark:text-white"
  }, title)), section === "saved" && /*#__PURE__*/React.createElement(Saved, null), section === "medals" && /*#__PURE__*/React.createElement("div", {
    className: "p-4"
  }, /*#__PURE__*/React.createElement(MyMedals, null)), section === "push" && /*#__PURE__*/React.createElement("div", {
    className: "p-4"
  }, /*#__PURE__*/React.createElement(PushCard, null)), section === "kids" && /*#__PURE__*/React.createElement("div", {
    className: "p-4"
  }, /*#__PURE__*/React.createElement(Card, {
    className: "p-4"
  }, /*#__PURE__*/React.createElement(KidsPanel, null))), (section === "family" || section === "baby" || section === "widget" || section === "backup" || section === "dbfix" || section === "settings" || section === "storage") && /*#__PURE__*/React.createElement(Settings, {
    focus: section,
    dark: dark,
    setDark: setDark
  }));
};
const MainApp = () => {
  const {
    profile,
    isAdmin,
    approved
  } = useAuth();
  const [dark, setDark] = useDarkMode();
  const {
    nav,
    tab,
    sub
  } = useHashRoute("/dashboard");
  const [uploadOpen, setUploadOpen] = useState(false);
  const homeCamera = useRef(null);
  const [captured, setCaptured] = useState(null);
  const [uploadCat, setUploadCat] = useState("baby");

  // 기본 하위탭은 Records 가 시기(출산 전/후)에 맞게 고른다
  const recSub = tab === "records" ? sub : null;
  const setRecSub = v => nav("/records/" + v);
  const setTab = t => nav("/" + t);
  const go = (t, s2) => nav("/" + t + (s2 ? "/" + s2 : ""));
  const openUpload = (cat = "baby") => {
    setUploadCat(cat);
    setUploadOpen(true);
  };

  // 비활성화된 계정 차단 (관리자는 차단되지 않음 → 잠금 방지)
  if (profile && profile.disabled && !isAdmin) {
    return /*#__PURE__*/React.createElement("div", {
      className: "app-shell items-center justify-center text-center p-8 bg-warm overflow-y-auto"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-5xl mb-3"
    }, "\uD83D\uDEAB"), /*#__PURE__*/React.createElement("p", {
      className: "text-slate-700 dark:text-white font-bold"
    }, "\uBE44\uD65C\uC131\uD654\uB41C \uACC4\uC815\uC785\uB2C8\uB2E4."), /*#__PURE__*/React.createElement("p", {
      className: "text-sm text-slate-400 mt-1"
    }, "\uAD00\uB9AC\uC790\uC5D0\uAC8C \uBB38\uC758\uD558\uC138\uC694."), /*#__PURE__*/React.createElement(OtherKids, null), /*#__PURE__*/React.createElement(Btn, {
      variant: "ghost",
      className: "mt-5",
      onClick: () => signOutApp()
    }, "\uB85C\uADF8\uC544\uC6C3"));
  }

  // 승인 대기 (자가 회원가입 후 관리자 승인 전)
  if (profile && !approved) {
    return /*#__PURE__*/React.createElement("div", {
      className: "app-shell items-center justify-center text-center p-8 bg-warm overflow-y-auto"
    }, /*#__PURE__*/React.createElement(SignupPing, null), /*#__PURE__*/React.createElement("div", {
      className: "text-5xl mb-3"
    }, "\u23F3"), /*#__PURE__*/React.createElement("p", {
      className: "text-slate-700 dark:text-white font-bold"
    }, "\uC2B9\uC778 \uB300\uAE30 \uC911\uC774\uC5D0\uC694"), /*#__PURE__*/React.createElement("p", {
      className: "text-sm text-slate-400 mt-2 leading-relaxed"
    }, "\uAD00\uB9AC\uC790(\uC5C4\uB9C8\xB7\uC544\uBE60)\uAC00 \uC2B9\uC778\uD558\uBA74", /*#__PURE__*/React.createElement("br", null), "\uBC14\uB85C \uC0AC\uC6A9\uD560 \uC218 \uC788\uC5B4\uC694.", /*#__PURE__*/React.createElement("br", null), "\uC2B9\uC778 \uD6C4 \uB2E4\uC2DC \uB4E4\uC5B4\uC624\uBA74 \uB429\uB2C8\uB2E4."), /*#__PURE__*/React.createElement("p", {
      className: "text-xs text-slate-400 mt-3"
    }, profile.name, " \xB7 ", profile.email), /*#__PURE__*/React.createElement(OtherKids, null), /*#__PURE__*/React.createElement(Btn, {
      variant: "ghost",
      className: "mt-5",
      onClick: () => signOutApp()
    }, "\uB85C\uADF8\uC544\uC6C3"));
  }

  // 관람전용(이모·삼촌): 갤러리 + 편지 + 메달
  const isViewer = profile && profile.role === "viewer" && !isAdmin;
  if (isViewer) return /*#__PURE__*/React.createElement(ViewerApp, {
    dark: dark,
    setDark: setDark
  });
  return /*#__PURE__*/React.createElement("div", {
    className: "app-shell tablet-shell bg-warm"
  }, /*#__PURE__*/React.createElement(Header, {
    dark: dark,
    setDark: setDark
  }), /*#__PURE__*/React.createElement(MedalWatcher, null), /*#__PURE__*/React.createElement(EgressStarter, null), /*#__PURE__*/React.createElement(PushPrompt, null), /*#__PURE__*/React.createElement(InstallBanner, null), /*#__PURE__*/React.createElement(DbHealthBanner, null), /*#__PURE__*/React.createElement(DeskTrustPrompt, null), /*#__PURE__*/React.createElement("main", {
    className: "app-main"
  }, tab === "dashboard" && /*#__PURE__*/React.createElement(Dashboard, {
    go: go,
    onCapture: () => homeCamera.current?.click(),
    openUpload: () => openUpload("baby")
  }), tab === "records" && /*#__PURE__*/React.createElement(Records, {
    sub: recSub,
    setSub: setRecSub,
    openUpload: () => openUpload("ultrasound")
  }), tab === "gallery" && /*#__PURE__*/React.createElement(Gallery, {
    openUpload: () => openUpload("baby"),
    sub: sub
  }), tab === "letters" && /*#__PURE__*/React.createElement(Letters, null), tab === "more" && !sub && /*#__PURE__*/React.createElement(MoreMenu, {
    nav: nav
  }), tab === "more" && sub && /*#__PURE__*/React.createElement(MoreDetail, {
    section: sub,
    nav: nav,
    dark: dark,
    setDark: setDark
  }), tab === "saved" && /*#__PURE__*/React.createElement(Saved, null), tab === "settings" && /*#__PURE__*/React.createElement(Settings, null)), /*#__PURE__*/React.createElement(BottomNav, {
    tab: tab,
    setTab: setTab
  }), /*#__PURE__*/React.createElement("input", {
    ref: homeCamera,
    className: "hidden",
    type: "file",
    accept: "image/*",
    capture: "environment",
    onChange: e => {
      const f = e.target.files?.[0];
      e.target.value = "";
      if (f) {
        setCaptured(f);
        openUpload("baby");
      }
    }
  }), /*#__PURE__*/React.createElement(UploadModal, {
    open: uploadOpen,
    captured: captured,
    onClose: () => {
      setUploadOpen(false);
      setCaptured(null);
    },
    defaultCategory: uploadCat
  }));
};

/* ========================================================================
   26. 루트 게이트 (설정 미입력 / 로그인 분기)
   ======================================================================== */
/* 무엇이 잘못됐는지 말해준다. 예전에는 원인과 무관하게 같은 문구만 떴고,
   안내도 Firebase 시절 그대로여서 어디를 봐야 하는지 알 수 없었다. */
const ConfigNeeded = () => /*#__PURE__*/React.createElement("div", {
  className: "app-shell items-center justify-center text-center p-8 bg-warm overflow-y-auto"
}, /*#__PURE__*/React.createElement("div", {
  className: "text-6xl mb-4"
}, "\u2699\uFE0F"), /*#__PURE__*/React.createElement("h1", {
  className: "text-xl font-bold text-slate-800 dark:text-white"
}, "\uC811\uC18D \uC124\uC815\uC744 \uD655\uC778\uD574\uC8FC\uC138\uC694"), CFG_PROBLEM && /*#__PURE__*/React.createElement("p", {
  className: `mt-3 text-sm font-medium ${CFG_PROBLEM.code === "secret-key" ? "text-rose-600" : "text-amber-700 dark:text-amber-300"}`
}, CFG_PROBLEM.msg), /*#__PURE__*/React.createElement("p", {
  className: "text-sm text-slate-500 dark:text-slate-400 mt-3 leading-relaxed"
}, /*#__PURE__*/React.createElement("code", {
  className: "bg-slate-100 dark:bg-slate-700 px-1 rounded"
}, "supabase-config.js"), " \uC758", /*#__PURE__*/React.createElement("br", null), "\uC8FC\uC18C\uC640 ", /*#__PURE__*/React.createElement("b", null, "anon"), " \uD0A4\uB97C \uCC44\uC6CC\uC8FC\uC138\uC694."), /*#__PURE__*/React.createElement("p", {
  className: "text-[12px] text-slate-400 mt-4 leading-relaxed"
}, "Supabase \uB300\uC2DC\uBCF4\uB4DC \u2192 Project Settings \u2192 API", /*#__PURE__*/React.createElement("br", null), "\xB7 Project URL \u2192 ", /*#__PURE__*/React.createElement("code", null, "SUPABASE_URL"), /*#__PURE__*/React.createElement("br", null), "\xB7 anon / publishable \uD0A4 \u2192 ", /*#__PURE__*/React.createElement("code", null, "SUPABASE_ANON_KEY"), /*#__PURE__*/React.createElement("br", null), /*#__PURE__*/React.createElement("b", null, "service_role \uD0A4\uB294 \uC808\uB300 \uB123\uC9C0 \uB9C8\uC138\uC694."), " \uADF8 \uD0A4\uB294 \uBAA8\uB4E0 \uAC00\uC871\uC758 \uC0AC\uC9C4\uACFC \uAE30\uB85D\uC744 \uC5F4 \uC218 \uC788\uC2B5\uB2C8\uB2E4."));
const Root = () => {
  const {
    user
  } = useAuth();
  if (user === undefined) return /*#__PURE__*/React.createElement("div", {
    className: "app-shell items-center justify-center bg-warm"
  }, /*#__PURE__*/React.createElement(Spinner, {
    label: "\uBD88\uB7EC\uC624\uB294 \uC911..."
  }));
  if (!user) return /*#__PURE__*/React.createElement(Login, null);
  return /*#__PURE__*/React.createElement(BabyProvider, null, /*#__PURE__*/React.createElement(MainApp, null));
};

/* ========================================================================
   27. 렌더
   ======================================================================== */
// 한 화면의 오류가 앱 전체를 끄지 않도록 보호
class ErrorBoundary extends React.Component {
  constructor(p) {
    super(p);
    this.state = {
      err: null
    };
  }
  static getDerivedStateFromError(err) {
    return {
      err
    };
  }
  componentDidCatch(err, info) {
    console.error("ErrorBoundary:", err, info);
  }
  render() {
    if (this.state.err) {
      return /*#__PURE__*/React.createElement("div", {
        className: "app-shell items-center justify-center text-center p-8 bg-warm overflow-y-auto",
        style: {
          minHeight: "100vh"
        }
      }, /*#__PURE__*/React.createElement("div", {
        className: "text-5xl mb-3"
      }, "\uD83D\uDE4F"), /*#__PURE__*/React.createElement("p", {
        className: "font-bold text-slate-800 dark:text-white"
      }, "\uC77C\uC2DC\uC801\uC778 \uC624\uB958\uAC00 \uBC1C\uC0DD\uD588\uC5B4\uC694"), /*#__PURE__*/React.createElement("pre", {
        className: "text-[12px] text-slate-400 mt-2 whitespace-pre-wrap max-w-full overflow-auto"
      }, this.state.err && (this.state.err.message || String(this.state.err))), /*#__PURE__*/React.createElement("button", {
        onClick: () => this.setState({
          err: null
        }),
        className: "mt-4 px-5 py-3 rounded-xl bg-teal-500 text-white"
      }, "\uB2E4\uC2DC \uC2DC\uB3C4"), /*#__PURE__*/React.createElement("button", {
        onClick: () => location.reload(),
        className: "mt-2 px-5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-sm"
      }, "\uC0C8\uB85C\uACE0\uCE68"));
    }
    return this.props.children;
  }
}

/* "관리자 이메일인데 DB 는 관리자가 아니라고 한다" 를 알려준다.
   예전에는 화면이 스스로 관리자 권한을 줘 버려서, 눌러도 안 되는 버튼만
   보이고 왜 안 되는지 알 수 없었다. 이제는 무엇을 해야 하는지 적어준다. */
const AdminMismatchBanner = () => {
  const {
    adminMismatch,
    profile
  } = useAuth();
  if (!adminMismatch) return null;
  const role = profile && profile.role || "알 수 없음";
  return /*#__PURE__*/React.createElement("div", {
    role: "alert",
    className: "mx-4 mt-3 rounded-xl bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 p-3 text-[12px] leading-relaxed text-amber-800 dark:text-amber-200"
  }, /*#__PURE__*/React.createElement("b", null, "\uAD00\uB9AC\uC790 \uAD8C\uD55C\uC774 \uC11C\uBC84\uC5D0 \uBC18\uC601\uB418\uC5B4 \uC788\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4."), " \uC9C0\uAE08 \uAD8C\uD55C\uC740 ", /*#__PURE__*/React.createElement("b", null, role), " \uC774\uC5D0\uC694.", /*#__PURE__*/React.createElement("br", null), "\uD654\uBA74\uB9CC \uAD00\uB9AC\uC790\uB85C \uBCF4\uC774\uAC8C \uD558\uBA74 \uB20C\uB7EC\uB3C4 \uB3D9\uC791\uD558\uC9C0 \uC54A\uC73C\uBBC0\uB85C, \uADF8\uB807\uAC8C \uD558\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4. \uB2E4\uB978 \uAD00\uB9AC\uC790\uC5D0\uAC8C \uAD8C\uD55C \uBCC0\uACBD\uC744 \uC694\uCCAD\uD558\uAC70\uB098, Supabase \uC5D0\uC11C profiles \uC758 role \uC744 \uD655\uC778\uD574\uC8FC\uC138\uC694.");
};
const App = () => {
  if (!sbReady) return /*#__PURE__*/React.createElement(ToastProvider, null, /*#__PURE__*/React.createElement(ConfigNeeded, null));
  return /*#__PURE__*/React.createElement(ErrorBoundary, null, /*#__PURE__*/React.createElement(ToastProvider, null, /*#__PURE__*/React.createElement(ConfirmProvider, null, /*#__PURE__*/React.createElement(AuthProvider, null, /*#__PURE__*/React.createElement(UpdateBanner, null), /*#__PURE__*/React.createElement(SaveSheet, null), /*#__PURE__*/React.createElement(AdminMismatchBanner, null), /*#__PURE__*/React.createElement(Root, null)))));
};
ReactDOM.createRoot(document.getElementById("root")).render(/*#__PURE__*/React.createElement(App, null));
;window.__TOTO_PRECOMPILED = true;
