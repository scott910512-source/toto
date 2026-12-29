/* ============================================================================
   app.html 과 src/ 를 잇는 다리
   ----------------------------------------------------------------------------
   문제: app.html(6천 줄)과 src/ 에 같은 로직이 두 벌 있었다. src/ 쪽은 테스트가
        붙어 있는데 정작 운영에서는 app.html 의 사본이 돌아가고 있었다.
        테스트가 통과해도 가족이 쓰는 화면은 고쳐지지 않는 구조다.

   해결: src/ 를 하나의 파일로 묶어 window.TotoCore 로 올리고, app.html 이
        그것을 꺼내 쓴다. app.html 의 사본은 지운다. 이제 한 벌만 남는다.

   왜 이런 방식인가: app.html 은 브라우저에서 Babel 로 바로 컴파일되는 단일
        파일이라 import 를 쓸 수 없다. 화면 코드를 전부 옮기는 건 한 번에 앱을
        새로 쓰는 일이라 위험하다. 그래서 '로직만' 먼저 한 벌로 합친다.
        화면은 그대로 두고, 다음 단계에서 조금씩 옮긴다.

   빌드: npm run build:core → vendor/toto-core.js (저장소에 커밋)
        Pages 가 브랜치를 그대로 내보내므로 빌드 결과물도 함께 둔다.
        어긋나지 않도록 npm run verify 가 다시 빌드해 비교한다.
   ========================================================================== */
import {
  GESTATION_DAYS, pad2, toDate, midnight, daysBetween, ymd, fmtDot, isValidYmd,
  toLocalInput, fromLocalInput, babyAge, dday, clampMinutes, hm, isValidHm, birthMoment, sinceBirth,
  isSameDay, fmtTime, fmtDate, fmtDateTime, ago,
} from "@/lib/dates";
import { errMsg, AppError } from "@/lib/errors";
import { diagnoseConfig } from "@/lib/configDiagnosis";
import { BACKUP_VERSION } from "@/lib/backupTypes";
import { verifyBackup, inspectBackup } from "@/lib/backupInspect";
import { SV, isSV, applySV, isoOf } from "@/lib/fieldValues";
import { MAPPERS, FIELD_COL, REC_COLS, ROLE_TO_DB, ROLE_FROM_DB } from "@/repositories/legacyMappers";
import { createStore } from "@/repositories/legacyStore";
import { createStorage } from "@/lib/storage";
import { canSeePhoto, canSeeLetter, likeCountOf, likedByMe, isGiftFor, isTucked } from "@/lib/visibility";
import { MEDALS, medalStats, earnedMedals, medalProgress, newMedals } from "@/lib/medals";
import { accessSummary, timeAgo, ACCESS_HIDDEN } from "@/lib/access";
import { milestoneDates, milestoneNow, dayCount } from "@/lib/milestones";
import { tempStage, fhrCheck, crlGuide, roleLabel, ROLE_LABEL } from "@/lib/guides";
import { createDbHealth, isAuthExpired } from "@/lib/dbHealth";
import { daysOld, ageTag, stampText, photoDay, groupByDay, monthGrid, shiftMonth, WEEKDAYS_KO, dayTitle, daySections } from "@/lib/photoCalendar";
import {
  isDeskPath, deskKey, normalizeDeskUrl, createDeskClient, estimateUsage, fmtBytes, SUPABASE_FREE_BYTES, DESK_PREFIX, isValidDeskKey,
  fmtBackupCounts, DESK_TRUST_KEY, deskOrigin, isTrustedDesk, deskHost,
} from "@/lib/deskStore";
import * as Album from "@/lib/album";
import * as RecordTabs from "@/lib/recordTabs";
import * as Dedupe from "@/lib/dedupe";
import * as Slides from "@/lib/slideshow";
import * as Egress from "@/lib/egress";
import * as Report from "@/lib/report";
import * as DayClock from "@/lib/dayClock";
import * as Routine from "@/lib/routine";
import * as Stickers from "@/lib/stickers";
import { escapeHtml, safeImgSrc, maskEmail } from "@/lib/html";

export const TotoCore = {
  // 날짜·시간
  GESTATION_DAYS, pad2, toDate, midnight, daysBetween, ymd, fmtDot, isValidYmd,
  toLocalInput, fromLocalInput, babyAge, dday, clampMinutes, hm, isValidHm, birthMoment, sinceBirth,
  isSameDay, fmtTime, fmtDate, fmtDateTime, ago,
  // 오류 문구
  errMsg, AppError,
  // 접속 설정 진단
  diagnoseConfig,
  // 백업
  BACKUP_VERSION, verifyBackup, inspectBackup,
  // 쓰기 지시(FieldValue 흉내)
  SV, isSV, applySV, isoOf,
  // DB 행 ↔ 화면 객체 변환
  MAPPERS, FIELD_COL, REC_COLS, ROLE_TO_DB, ROLE_FROM_DB,
  // DB 접근 계층 (Firestore 문법 → Supabase)
  createStore,
  // 비공개 버킷 서명 URL 캐시 · 파일 지우기
  createStorage,
  // 누구에게 무엇을 보여줄지 (진짜 차단은 DB 가 한다)
  canSeePhoto, canSeeLetter, likeCountOf, likedByMe, isGiftFor, isTucked,
  // 일·주·월 통계와 AI 용 요약 글
  Report,
  // 하루 일과 — 24시간 생활 시계 (언제 먹고 자고 갈았는지)
  DayClock,
  // 생활 패턴 — 여러 날을 겹쳐 자주 기록된 시간대를 본다
  Routine,
  // 메달
  MEDALS, medalStats, earnedMedals, medalProgress, newMedals,
  accessSummary, ACCESS_HIDDEN, timeAgo,
  // 기념일 (한 달 · 50일 · 100일 …)
  milestoneDates, milestoneNow, dayCount,
  // 참고 안내 · 등급 이름
  tempStage, fhrCheck, crlGuide, roleLabel, ROLE_LABEL,
  // DB 연결 상태 ("불러오지 못함" 을 "없음" 으로 보이지 않게)
  createDbHealth, isAuthExpired,
  // 날짜별 사진 · 생후 N일 · 달력
  daysOld, ageTag, stampText, photoDay, groupByDay, monthGrid, shiftMonth, WEEKDAYS_KO, dayTitle, daySections,
  // 데스크탑 저장소 (사진 원본을 집 컴퓨터 하드에)
  isDeskPath, deskKey, normalizeDeskUrl, createDeskClient, estimateUsage, fmtBytes, SUPABASE_FREE_BYTES, DESK_PREFIX, isValidDeskKey,
  fmtBackupCounts, DESK_TRUST_KEY, deskOrigin, isTrustedDesk, deskHost,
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
  escapeHtml, safeImgSrc, maskEmail,
} as const;

declare global {
  interface Window {
    TotoCore?: typeof TotoCore;
  }
}

if (typeof window !== "undefined") window.TotoCore = TotoCore;
