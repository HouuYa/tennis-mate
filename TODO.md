# Tennis Mate - Roadmap & TODO

## ✅ v1.0.0 MVP (완료 - 2026-01-02)

### 핵심 기능
- [x] **3가지 저장소 모드**
  - [x] Guest Mode (LocalStorage)
  - [x] Google Sheets Mode (BYODB)
  - [x] Cloud Mode (Supabase)
- [x] **Google Sheets 통합**
  - [x] GoogleSheetsDataService 구현
  - [x] 6단계 설정 가이드 모달
  - [x] 연결 테스트 기능
  - [x] 최근 100경기 자동 동기화
  - [x] **일괄 저장 (Batch Save)**: 세션 종료 시 한꺼번에 저장
  - [x] Apps Script 템플릿 제공
- [x] **고급 분석**
  - [x] Best Partnerships 분석
  - [x] Head-to-Head 라이벌 분석
  - [x] 상세 리더보드
- [x] **매치메이킹**
  - [x] 4~8인 라운드 로빈
  - [x] 공정한 휴식 배분
  - [x] 드래그 앤 드롭 순서 변경
- [x] **AI 코치**
  - [x] Gemini API 연동
  - [x] 경기 분석 및 인사이트

---

## ✅ v1.1.0 - Documentation & UX Overhaul (완료 - 2026-01-06)
- [x] **Google Sheets 가이드 개선**
    - [x] 한글/영어 상세 가이드 분리
    - [x] 8단계 상세 스크린샷 가이드
    - [x] URL 검증 예시 및 "Post Office" 메타포 도입
- [x] **UX & 버그 수정**
    - [x] Location 저장 오류 (11컬럼 스키마) 해결
    - [x] 세션 종료 시 일괄 저장 (Batch Save) 안정화
    - [x] 모바일 터치 드래그 앤 드롭 최적화

---

## ✅ v1.1.1 - Session Management & UX (완료 - 2026-01-07)
- [x] **Session Manager 통합**
    - [x] GuestSessionManager 컴포넌트 추가 (날짜/위치 선택)
    - [x] 모든 모드에서 "Back to Mode Selection" 버튼 하단 통일
    - [x] Session Ready Flags 시스템 도입 (`tennis-mate-guest-session-ready`, `tennis-mate-cloud-session-ready`, `tennis-mate-sheets-session-ready`)
- [x] **Mode Persistence**
    - [x] 페이지 새로고침 시에도 선택한 모드 유지
    - [x] 뒤로가기 시 경고 메시지 표시

---

## ✅ v1.1.2 - AI Coach RAG System (완료 - 2026-01-14)
- [x] **RAG (Retrieval-Augmented Generation) 구현**
    - [x] 테니스 규칙 PDF 기반 AI 질문답변 시스템
    - [x] pgvector를 사용한 벡터 유사도 검색
    - [x] Gemini `text-embedding-004` 임베딩 (768차원)
- [x] **Chat Interface**
    - [x] 탭 기반 UI: "Analyze Stats" / "Ask Question"
    - [x] 채팅 히스토리 표시
    - [x] 실시간 질문/답변
    - [x] 출처 표시 (규칙 제목, 유사도)
- [x] **ETL Pipeline**
    - [x] Python 스크립트 작성 (`scripts/upload_tennis_rules.py`)
    - [x] PDF 텍스트 추출 (PyPDF2)
    - [x] 조항별 chunking (영어: Article/Rule, 한글: 제N조)
    - [x] Gemini embeddings 생성
    - [x] Supabase 일괄 업로드
- [x] **Database Setup**
    - [x] Supabase pgvector extension 설정
    - [x] `tennis_rules` 테이블 생성
    - [x] `match_tennis_rules()` RPC 함수
    - [x] ivfflat 인덱스 생성
- [x] **Edge Function**
    - [x] `search-tennis-rules` 함수 작성
    - [x] 사용자 API 키 기반 검색
    - [x] 언어별 필터링 (en/ko)
    - [x] 출처 정보 반환
- [x] **Documentation**
    - [x] RAG 설정 가이드 작성 (`RAG_SETUP_GUIDE_KO.md`)
    - [x] Python ETL 실행 가이드
    - [x] Edge Function 배포 가이드
    - [x] 문제 해결 FAQ

---

## ✅ v1.2.0 - RAG Mobile Optimization (완료 - 2026-02-11)
- [x] **tennis-rag-query Production Function**
    - [x] Mobile-optimized answer length (max 400 tokens)
    - [x] Citation numbers [1], [2], [3] in answer text
    - [x] Automatic language detection (Korean/English)
    - [x] Bilingual prompt templates
    - [x] Professional, concise tone
    - [x] API key security (headers, error sanitization)
- [x] **Frontend Alignment**
    - [x] Updated TennisRulesChatModal.tsx to call tennis-rag-query
    - [x] Updated AIChatInterface.tsx endpoint
    - [x] Matched request/response structure with deployed function
- [x] **Documentation Updates**
    - [x] TENNIS_RAG_INTEGRATION_PLAN.md with mermaid diagrams
    - [x] RAG_SETUP_GUIDE_KO.md simplified user guide
    - [x] HISTORY.md changelog entry
- [x] **Code Cleanup**
    - [x] Removed unused search-tennis-rules folder
- [x] **Korean UI 개선**
    - [x] ModeSelection 페이지에 각 모드별 한국어 설명 추가
    - [x] GitHub 링크 하단 추가
    - [x] Location Picker 한국어 에러 메시지
- [x] **UX 개선**
    - [x] 위치 권한 거부 시 warning toast로 변경
    - [x] Cloud Mode "이전 세션 계속하기" 옵션
    - [x] GoogleSheetsGuide에 실제 스크린샷 이미지 추가
- [x] **Mobile Readability Enhancement**
    - [x] HTML formatting for tennis rules answers (ul, li, p, hr, h3, sup tags)
    - [x] Proper bullet point indentation on mobile browsers
    - [x] Remove duplicate Sources rendering from frontend
- [x] **Security Improvements**
    - [x] DOMPurify integration for XSS protection
    - [x] Sanitize LLM-generated HTML before rendering
- [x] **Build System Migration**
    - [x] Migrate from Tailwind CDN to local build
    - [x] Install @tailwindcss/typography plugin
    - [x] Create tailwind.config.js with custom typography styles
    - [x] Create postcss.config.js and index.css
    - [x] Replace custom CSS with prose classes
    - [x] Downgrade to Tailwind v3.4.0 for build stability
- [x] **Prompt Optimization**
    - [x] Update similarity format: (XX% match) → (Similarity: 0.XXX)
    - [x] Improve LLM reliability by removing calculation step

---

## ✅ v1.3.0 - Cloud Mode Fixes & Admin Dashboard (완료 - 2026-02-16)
- [x] **Admin Dashboard**
    - [x] AdminPage 컴포넌트 신규 구현 (1,377 lines)
    - [x] ~~환경변수 기반 인증~~ → 서버사이드 Netlify Function + JWT 인증 (v1.3.1)
    - [x] sessionStorage 기반 세션 유지
    - [x] Players / Sessions / Quick Entry 3개 섹션
    - [x] Pending Operations 패턴 (Undo/Commit 일괄 처리)
    - [x] Player: 이름 변경, 삭제, 중복 병합 (Merge)
    - [x] Session: 위치 편집, 삭제
    - [x] Match: 점수 편집, 삭제
    - [x] Quick Entry: 기존/새 세션에 경기 빠른 입력
    - [x] Player Deduplication: 동일 이름 플레이어 자동 감지
- [x] **Supabase RLS 진단 & 수정**
    - [x] RLS Diagnostic Tool: SELECT/INSERT/UPDATE/DELETE 자동 테스트
    - [x] `.select()` 체이닝으로 RLS silent failure 감지
    - [x] 필수 RLS 정책 문서화 (모든 테이블 public delete 정책)
- [x] **AdminETLPage**: 테니스 규칙 PDF ETL 관리 인터페이스
- [x] **Bug Fixes**
    - [x] Player 삭제 복원 리스트 추가
    - [x] Score 리셋 버그 수정
    - [x] 기본 admin 계정 하드코딩 제거 (보안)
- [x] **인증 아키텍처 문서화**
    - [x] Admin 인증은 Supabase Auth와 무관 (프론트엔드 전용)
    - [x] RLS 정책은 `USING (true)` — Guest Mode 호환

---

## ✅ v1.3.1 - Admin Auth Security Fix (완료 - 2026-02-17)
- [x] **서버사이드 Admin 인증** (Gemini Code Assist 보안 리뷰 대응)
    - [x] Netlify Function (`netlify/functions/admin-auth.ts`) 생성
    - [x] `jose` 라이브러리로 JWT 생성/검증 (HS256, 4시간 만료)
    - [x] `VITE_ADMIN_*` → `ADMIN_*` (서버 전용 환경변수, 번들에 미포함)
    - [x] `services/adminAuthService.ts` 클라이언트 인증 래퍼
    - [x] `AdminPage.tsx` 인증 플로우 서버사이드로 마이그레이션
- [x] **RLS 보안 문서화**
    - [x] `supabase_schema.sql`에 의도적 설계 설명 추가
    - [x] `ARCHITECTURE.md` 인증 아키텍처 재작성
    - [x] `HISTORY.md`에서 하드코딩된 비밀번호 제거

---

## ✅ v1.4.0 - Dynamic Gemini Model Selection & API Key UX (완료 - 2026-02-19)
- [x] **동적 Gemini 모델 선택** (`services/geminiService.ts`)
    - [x] `fetchAvailableModels(apiKey)`: `/v1beta/models` API 실시간 조회
    - [x] preview·gemma·비generateContent 모델 자동 필터링
    - [x] `KNOWN_DEPRECATION_DATES` 맵으로 종료 예정 모델 감지
    - [x] `FALLBACK_GEMINI_MODELS` 자동 폴백 (fetch 실패·키 없음)
    - [x] `GeminiModelId` 교차 타입으로 자동완성 유지 + 동적 ID 허용
    - [x] `encodeURIComponent(apiKey)` URL 안전 처리
- [x] **2단계 API 키 설정 모달** (`components/GeminiApiKeySettings.tsx`)
    - [x] Step 1 (키 입력): API 키 입력 → 검증 → 다음 단계로 이동
    - [x] Step 2 (모델 선택): "✅ 인증 완료" 배지 + 동적 모델 드롭다운 + "저장 후 시작"
    - [x] `forceKeyStep={true}` prop: 기존 키 있어도 Step 1부터 강제 시작
    - [x] "← 키 변경" 버튼: Step 2 → Step 1 복귀
- [x] **채팅 헤더 API 키 변경 기능** (`components/TennisRulesChatModal.tsx`)
    - [x] 모델 드롭다운 옆 "키 변경" 버튼 추가
    - [x] 클릭 시 기존 키 초기화 + Step 1부터 설정 모달 팝업
    - [x] 새 키 저장 후 `handleApiKeyUpdated()` 호출로 모델 목록 자동 갱신
- [x] **ModelSwitcher 개선** (`components/ModelSwitcher.tsx`)
    - [x] `models?: DynamicGeminiModel[]` prop (동적 목록 우선, 없으면 폴백)
    - [x] 🟠 "Retiring MM/YYYY" 배지 (종료 임박 모델)
    - [x] 🟡 "Deprecated" 배지 + 비활성화 (종료된 모델)
    - [x] `isNearEOL()` 내부에서 동적 날짜 계산 (`Date.now()` 기반)
- [x] **Code Review 반영** (Gemini Code Assist)
    - [x] `useTennisChat`: `DEFAULT_GEMINI_MODEL` import + 모델 유효성 검사
    - [x] `useTennisChat`: `React.Dispatch` → `Dispatch<SetStateAction<>>` 직접 import
    - [x] `ModelSwitcher`: 모듈 레벨 stale 날짜 상수 제거

---

## 🔧 v1.5.0 - 기록 보호·보안·모바일 개선 (PR #47 머지 - 2026-12-24)

> `[x]`는 코드 작성과 로컬 테스트까지 끝난 항목입니다.

### 기록 보호
- [x] Cloud/Sheets 진행 중 기록을 이 폰에 임시 보관 (새로고침해도 유지)
- [x] 저장하지 않은 경기 수 표시, "지금 저장" 버튼, 나가기·모드 변경 전 경고
- [x] 저장 실패를 화면에 표시하고 실패한 경기만 다시 저장
- [x] Google Sheets 저장 실패 감지, 같은 경기 중복 저장 방지
- [x] Cloud 세션을 이어서 열 때 서버 기록과 이 폰의 미저장 기록 합치기
- [x] 진행 중 점수가 탭 이동·새로고침에 초기화되던 문제 수정

### 대진
- [x] 9명 이상에서 일부 선수가 한 번도 못 뛰던 문제 수정 (출전 횟수 차이 1경기 이내)
- [x] 7명 대진표를 1인 4경기, 파트너 중복 없음으로 교체
- [x] 9명 이상에서 같은 네 명끼리만 만나지 않도록 섞기

### 공유 링크
- [x] 한글 이름이 있으면 링크가 만들어지지 않던 문제 수정
- [x] 받은 링크가 열리지 않던 문제 수정, 기존 기록을 덮어쓰기 전 확인

### 모바일 화면
- [x] 점수 버튼 확대, 글자 대비·크기 개선, 화면 문구 한국어 통일
- [x] 0:0 종료·경기 삭제 전 확인, 수정/삭제 버튼 항상 표시
- [x] 완성본 통합 검증 (모바일 크기의 Chrome, 새로고침, 저장 실패, 공유 링크)
- [ ] 실제 아이폰(Safari)에서 확인
- [x] 진행 중인 경기를 화면 위쪽에 표시
- [x] Gemini API 키 설정 화면 한국어·접근성 개선

### 보안
- [x] 테니스 규정 테이블의 공개 쓰기 권한 제거 (운영 DB 적용 완료)
- [x] `.env`가 Git에서 제외되지 않던 `.gitignore` 수정, `.env.local.example` 추가
- [x] 규정 챗봇(Tennis_Rules_RAG) 답변 HTML 정화, 관리자 인증 강화 (코드 완료, Tennis_Rules_RAG PR #4)

### 배포
- [x] tennis-mate PR #47 머지
- [x] `tennis-etl` Edge Function 재배포 (운영 v10, 빈 키 거부)
- [x] Tennis_Rules_RAG PR #4 머지·배포, PR #5(`.env.local` 지원) 머지

---

## 🎨 v1.6.0 - 밝은 화면으로 재디자인 (2026-12-24)
- [x] 색과 글꼴을 `tailwind.config.js` 토큰으로 정리 (paper, surface, ink, court 등). 새 화면은 이 토큰만 사용
- [x] 진행 중인 경기를 코트 모양으로 표시, 앱을 다시 열면 진행 중인 경기로 바로 이동
- [x] 모임 시작·시트 연결 안내를 팝업에서 전체 화면으로 변경, 남아 있던 영어 화면 한국어화
- [x] 순위표를 기록 화면 맨 위로, 데이터 초기화는 선수 화면 한 곳으로 정리
- [x] 규정 챗봇(Tennis_Rules_RAG)과 관리 화면도 같은 디자인으로 변경

---

## 🛡️ Admin 개선 (예정)

### 우선순위: HIGH
- [x] **관리자 비밀번호 교체** (Netlify·Supabase, 2026-12-24). 예전 비밀번호는 공개 저장소 Tennis_Rules_RAG의 커밋 기록에 남아 있으므로 재사용 금지
- [x] **서버에서 관리자 권한 확인**: 수정·삭제를 Netlify Function `admin-ops`로 이전 (2026-12-25 배포와 동작 확인)
- [x] **DB 쓰기 권한(RLS) 축소**: `20261224_restrict_public_admin_writes.sql` 운영 DB에 적용 (2026-12-25. 선수·세션 삭제, 세션 수정). 경기 삭제와 선수 이름 수정도 2026-12-29에 관리자 전용으로 변경
- [ ] **Supabase 새 API 키로 전환** (코드와 Edge Function 재배포 완료. 예전 키 끄기가 남음, 기존 `anon`·`service_role` 키는 2027년 초 폐기 예정): 앱의 `VITE_SUPABASE_ANON_KEY`, keep-alive, 규정 관리 화면, Edge Function 2개, 규정 업로드 스크립트
- [x] **로그인 시도 횟수 제한**, `admin-auth`를 다른 도메인에서 부르지 못하게 변경 (2026-12-29)
- [x] **DB 변경 적용**: `20261229_add_session_players_active.sql`, `20261230_restrict_public_match_delete_and_player_update.sql` (2026-12-29)
- [ ] 웹사이트 보안 헤더 추가
- [ ] 경기가 1000건이 넘는 선수도 합칠 수 있게 나눠 처리
- [ ] **규정 ETL 화면 복구**: `AdminETLPage`가 부르는 `etl-tennis-rules`가 배포되어 있지 않음. 관리자 인증을 넣은 뒤 배포하거나, 배포된 `tennis-etl`을 쓰도록 변경. 그때까지 기록 화면의 "규칙 자료 관리" 버튼은 숨김

### 우선순위: MEDIUM
- [x] 새 Cloud 세션마다 기본 선수 5명이 DB에 새로 쌓이는 문제 수정 (빈 명단으로 시작하고 등록된 선수 목록을 먼저 표시)
- [x] 이미 등록된 이름을 직접 입력하면 새 선수를 만들지 않고 기존 선수를 사용
- [x] 선수 병합: 모임 참가 기록도 함께 이전, 같은 경기에 나온 두 선수는 병합 차단, 적용 버튼을 화면 아래에 항상 표시
- [x] 참가 명단에서 빠진 선수가 있는 모임을 열면 이름과 순위가 빠지던 문제 수정
- [x] 중복 선수 병합 (2026-12-25, 선수 41명 → 26명, 경기 36건 유지)
- [ ] 경기 없는 세션 4개 정리 (삭제 전 백업)
- [x] 운영 DB에 시험용 선수를 넣고 지우던 권한 진단 제거
- [x] Admin 화면 모바일 터치 크기·글자 대비·한국어 문구 개선

---

## 📊 선수별 분석·AI 분석 점검 (2026-12-25)
- [x] 이번 모임에 끝난 경기가 없으면 "전체 기간"을 먼저 표시
- [x] 전체 기간 분석에 아직 저장하지 않은 이번 모임 경기도 포함
- [x] 기록을 불러오지 못하면 다른 선수의 숫자 대신 오류와 "다시 불러오기" 표시
- [x] 상대 전적에는 실제로 맞붙은 상대만 경기 수와 함께 표시, 패배 수 표시
- [x] AI 분석에 누가 누구와 뛰었는지 전달 (이전에는 점수만 보내 짝 분석의 근거가 없었음), 한국어 답변과 오류 안내
- [x] 모델 목록을 Google에서 불러오고, 없어진 모델은 기본 모델로 교체 (2026-12-29)

---

## 💡 추가 기능 제안 (2026-12-25, 우선순위 순)
- [x] **기록만 보기**: 첫 화면 "지난 기록 보기"에서 새 모임을 만들지 않고 순위·분석·날짜별 결과 열기
- [x] **전체 기간·월별 순위표**: 승점순·승률순 (승률순은 3경기 이상만 순위에 포함)
- [ ] **같은 날 경기를 한 모임으로 묶기**: 새로 입력하는 경기는 한 모임에 이어서 저장되고, 지난 기록 화면은 날짜별로 묶어 보여 줌. 이미 나뉘어 저장된 모임은 DB에 그대로 남아 있음
- [x] **순위표에서 선수 이름을 누르면 바로 선수별 분석 열기**
- [x] **모임 결과를 글로 공유**: 모두·순위만·경기만 골라 미리 보고 복사하거나 바로 보내기
- [x] **관리자 로그인 하나로 정리**: 지난 경기 입력, 선수 정리, 모임 정리를 "관리자" 화면에 모으고 적용 결과를 확인할 때까지 표시
- [ ] **모임 결과를 이미지로 공유**: 순위와 경기 결과를 카카오톡에 올리기 좋은 그림 한 장으로 저장
- [ ] **실력 균형 대진**: 누적 승률로 양 팀 전력을 비슷하게 구성
- [x] **병합 되돌리기용 백업**: 병합·삭제 직전 데이터를 파일로 내려받기 (2026-12-29)
- [x] 백업 파일로 공용 기록을 되돌리는 화면 (2026-12-29)
- [ ] 실제 아이폰과 안드로이드에서 홈 화면에 추가, 관리자 백업 파일 저장 확인

---

## 📱 "이 폰에만 저장"·"내 구글 시트에 저장" 개선 (2026-12-25)

### 이 폰에만 저장
- [x] 새 모임을 시작하면 지난 모임이 지워지던 문제 수정. 끝난 경기는 지난 기록으로 보관
- [x] 지난 기록, 월별 순위, 선수별 분석을 이 방식에서도 제공
- [x] 백업을 파일로 저장하고 다시 가져오기 (지난 모임 포함)
- [x] 저장 공간이 부족하면 알림 표시
- [x] 기본으로 들어 있던 예시 선수 5명 제거

### 내 구글 시트에 저장
- [x] 주소를 저장하기 전에 연결 시험, 잘못된 주소의 이유와 해결 방법 표시
- [x] 연결할 때마다 지난 100경기를 불러오던 과정 제거
- [x] 저장한 날이 아닌 경기한 날짜로 기록 분류
- [x] 100경기 제한 제거 (이미 연결한 사람은 새 코드로 다시 배포해야 적용)
- [x] 실제 시험용 시트에서 연결, 저장, 불러오기 확인 (2026-12-29)
- [ ] 경기가 100개 넘는 실제 시트에서 모두 불러오는지 확인
- [x] 시트에 저장한 경기를 앱에서 고치기 (점수, 날짜, 장소, 이름). 이미 연결한 사람은 시트 코드를 한 번 바꿔야 함 (2026-12-29)
- [ ] 실제 시트에 새 코드를 넣고 경기 고치기 확인
- [ ] 시트 방식의 백업을 다른 폰에서 가져와 저장하면 같은 경기가 두 번 들어갈 수 있음

### 두 방식 공통
- [x] 지난번 선수 그대로 시작, 여러 명 한꺼번에 추가, 같은 이름 중복 방지
- [x] 먼저 간 선수를 빼면 남은 경기를 다시 구성
- [x] 창을 열고 닫을 때 키보드 초점 이동, 점수 버튼과 알림을 화면 낭독기가 읽도록 개선
- [ ] 실제 폰에서 백업 파일 저장과 가져오기 확인

### 다른 폰에서 이어서 하기 (2026-12-26)
- [x] 링크에 날짜와 장소 포함, 받는 폰에서 하던 모임은 지난 기록으로 보관
- [x] 링크를 주고받아도 같은 선수가 둘로 나뉘지 않도록 수정
- [ ] 실제 카카오톡에서 링크를 보내고 다른 브라우저로 열어 보기

---

## 👤 개인별 기록 관리 (다음 작업)

지금 내 노트는 쓴 폰에만 남습니다. 로그인을 붙이면 다른 폰이나 PC에서도 이어 쓸 수 있습니다. 로그인하지 않아도 지금 기능은 모두 그대로 씁니다.

- [ ] 로그인 방법 확정 (카카오 로그인을 먼저 검토. 구글 로그인은 카카오톡 안에서 연 화면에서 막힐 수 있음)
- [ ] Supabase의 카카오 로그인에 필요한 조건 확인 (이메일 동의 항목, 앱 심사 여부)
- [ ] 카카오 개발자 사이트에 앱 등록, Supabase에 키 입력 (운영자가 직접)
- [ ] 노트 보관용 표 추가. 본인 노트만 읽고 쓰도록 RLS 적용
- [ ] 로그인하면 폰에 있던 노트를 계정으로 옮기기
- [ ] 계정에 내 선수 이름을 연결해 어느 기기에서든 내 승률과 전적 보기
- [ ] 노트 삭제와 계정 삭제 기능
- [ ] 데이터베이스 관리자는 노트를 볼 수 있다는 점을 포함한 개인정보 안내

---

## 🧰 품질·운영 개선 (예정)
- [x] `npm audit` 취약점 정리 (배포에 포함되는 패키지 0건, 2026-12-29)
- [x] 첫 화면 용량 줄이기: 차트·AI·관리자 화면을 나중에 불러오기 (2026-12-29)
- [x] 배포 전에 테스트 자동 실행 (2026-12-29)
- [ ] 기존 TypeScript 오류 정리 후 타입 검사도 자동 실행
- [ ] 한국어 테니스 규정 등록 (운영 DB에는 영문 85개 조각만 있음)
- [ ] `match_tennis_rules` 함수의 `search_path` 고정 (Supabase 보안 점검 경고)
- [ ] `tennis-rag-query` 코드가 두 저장소에 따로 있음. 한 곳을 원본으로 정하기
- [ ] Supabase keep-alive가 GitHub 스케줄 중지로 멈추지 않도록 보완
- [x] README의 깨진 규정 챗봇 링크 수정 (2026-12-25)

---

## 🔜 v2.1.0 - Core Features Enhancement (예정)

### 우선순위: HIGH

#### 📈 Advanced Analytics 데이터 소스 선택 (진행 중)
- [x] Plan 작성 및 TODO 업데이트
- [x] `SupabaseDataService`에 특정 플레이어의 모든 경기 기록(`All-Time`)을 가져오는 함수 추가
- [x] `AnalyticsView`에 데이터 소스 선택(Current Session, Recent 100, All Time) 토글 UI 추가
- [x] 선택된 데이터 소스에 따라 Win Rates, Partner Stats & Rivals 동적으로 분석하여 표시
- [x] LOCATION옆에도 from global list를 PLAYERS 처럼 supabase DB에서 가져오는 기능 추가 및 UI 수정

### 코드 리뷰 및 향후 업그레이드 계획 (단기/중장기)

**단기 (Short-term):**
- [x] **기능 중복 최소화:** `StatsView`와 `AnalyticsView`, 그리고 `StatsAnalysisModal`의 UI 진입점과 역할을 명확하게 분리 (수동 분석 vs AI 분석).
- [x] **데이터 소스 선택 토글:** Advanced Analytics에서 현재 세션(Current Session) 혹은 전체 기간(All-Time, Supabase DB 연동)을 선택하여 분석할 수 있는 옵션 제공.
- [x] **최적화:** `recalculatePlayerStats` 가 매치 업데이트 시마다 불필요하게 반복 계산되지 않도록 Memoization 도입 (및 `useMemo`를 통한 파생 스탯 최적화).

**중기 (Medium-term):**
- [ ] **DB 최적화:** Stats(경기 수, 승률 등)를 매치마다 런타임에 재계산하는 대신, `players` 혹은 별도의 `player_stats` 테이블에 캐싱하여 DB 로드 속도 향상.
- [x] **차트/시각화 강화:** CSS 기반 Bar 영역 표시 외에 Recharts나 Chart.js 같은 라이브러리를 통해 상세 분석(월별 추이, 승률 그래프 등) 추가.

**장기 (Long-term):**
- **실시간(Real-time) 동기화:** WebSocket 기반으로 여러 사용자가 같은 세션을 볼 때 매치 생성/완료 시 즉각적으로 통계가 업데이트되도록 아키텍처 개선.
- **토너먼트 자동화:** 승률 기반으로 자동으로 대진표(Bracket)를 생성하는 기능 구현 (`v3.0.0` 계획과 연계).

### 우선순위: HIGH

#### 📍 한글 주소 지원 (Korean Address Support)
- [ ] Reverse geocoding API 연동 (한글 주소 반환)
- [ ] 현재 위치 기반 자동 입력

#### 🎾 Tie-break 스코어 지원
- [ ] "7-6 (4)" 형식의 스코어 입력 UI
- [ ] Tie-break 점수 저장 및 표시
- [ ] 통계에 Tie-break 경기 구분

#### 🖼️ 플레이어 아바타
- [ ] 프로필 사진 업로드
- [ ] 색상/이니셜 기반 아바타 생성
- [ ] 아바타 표시 (리더보드, 매치 카드)

### 우선순위: MEDIUM

#### 📱 PWA 지원
- [ ] Service Worker 설정
- [ ] 오프라인 모드
- [x] 홈 화면 추가 (2026-12-29, 오프라인 실행은 아직 안 됨)
- [ ] 푸시 알림 (매치 시작 알림)

#### 🔔 알림 시스템
- [ ] 매치 시작/종료 알림
- [ ] 내 차례 알림
- [ ] 브라우저 알림 권한 요청

#### 🌐 다국어 지원
- [ ] i18n 라이브러리 도입
- [ ] 영어 번역
- [ ] 언어 선택 UI

---

## 🎯 v2.2.0 - Multi-Court & Advanced Features (예정)

### 우선순위: HIGH

#### 🏟️ 다중 코트 지원
- [x] 2개 코트 동시 진행 (2026-12-29)
- [x] 코트별 매치 할당 (자동)
- [ ] 코트 간 플레이어 이동
- [x] 8~10명 인원 대응

#### 📊 통계 강화
- [ ] 승률 추이 그래프 (시간별)
- [ ] 파트너별 승률 히트맵
- [ ] 월별/주별 통계
- [ ] PDF 리포트 생성

### 우선순위: MEDIUM

#### 🔐 인증 & 권한
- [ ] Google/Apple 소셜 로그인
- [ ] 관리자/일반 사용자 구분
- [ ] Supabase RLS 정책 강화
- [ ] 세션 공유 권한 관리

#### 💾 데이터 마이그레이션
- [ ] Guest → Sheets 마이그레이션
- [ ] Guest → Cloud 마이그레이션
- [ ] Sheets → Cloud 마이그레이션
- [ ] 데이터 백업/복원 기능

---

## 🚀 v3.0.0 - Next Generation (장기)

### 실시간 동기화
- [ ] WebSocket 연동
- [ ] 다중 사용자 실시간 업데이트
- [ ] Conflict Resolution

### 팀 대항전 모드
- [ ] 고정 팀 설정
- [ ] 팀 포인트 시스템
- [ ] 팀 랭킹

### 토너먼트 시스템
- [ ] 싱글 엘리미네이션 브라켓
- [ ] 더블 엘리미네이션
- [ ] 스위스 시스템
- [ ] 자동 시드 배정

### 모바일 네이티브 앱
- [ ] React Native 포팅
- [ ] iOS App Store 출시
- [ ] Android Play Store 출시
- [ ] 푸시 알림 네이티브 지원

### AI 기능 확장
- [x] 내 노트를 쓰고 경기 기록과 함께 AI로 돌아보기 (2026-12-29)
- [ ] 실제 아이폰과 안드로이드에서 노트 파일(txt) 저장, 보내기, 가져오기 확인
- [ ] 경기 예측 (승률 예측)
- [ ] 팀 조합 추천 AI
- [ ] 음성 명령 지원
- [ ] 자동 스코어 인식 (OCR)

---

## 🐛 알려진 이슈 (Known Issues)

### 해결 예정
- [ ] 구글 시트에 이미 저장된 경기의 응답이 끊긴 뒤 다시 저장하면 같은 행이 두 번 생길 수 있음
- [ ] Safari 브라우저에서 드래그 앤 드롭 간헐적 버그
- [ ] 무승부 경기의 통계 계산 방식 개선 필요

---

## 💡 아이디어 백로그 (Ideas)

### 커뮤니티 기능
- [ ] 클럽 랭킹 시스템
- [ ] 플레이어 프로필 페이지
- [ ] 경기 하이라이트 공유
- [ ] 챌린지 시스템

### 게임화 요소
- [ ] 배지/업적 시스템
- [ ] 레벨 시스템
- [ ] 일일 미션
- [ ] 시즌 리워드

### 분석 도구
- [ ] 플레이 스타일 분석
- [ ] 약점 분석
- [ ] 개선 제안
- [ ] 트레이닝 플랜

---

## 📝 참고 문서

- [Supabase Documentation](https://supabase.com/docs)
- [Google Apps Script](https://developers.google.com/apps-script)
- [Google AI Studio](https://aistudio.google.com/app/apikey)

---

## 🎯 기여 가이드

우선순위가 높은 항목부터 작업하면 좋습니다:
1. v2.1.0의 HIGH 우선순위 항목
2. v2.1.0의 MEDIUM 우선순위 항목
3. v2.2.0 항목
4. v3.0.0 장기 계획

풀 리퀘스트는 언제나 환영합니다! 🙌
