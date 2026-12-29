# Tennis Mate - 배포 가이드

## 📋 필수 요구사항

### 1. Supabase 프로젝트 설정
1. [Supabase](https://supabase.com)에서 새 프로젝트 생성
2. SQL Editor에서 [`supabase_schema.sql`](./supabase_schema.sql) 실행
3. 이어서 [`supabase/migrations/`](./supabase/migrations)의 파일을 날짜순으로 실행 (공개 삭제 권한을 거두는 내용이 들어 있어 건너뛰면 안 됩니다)
4. Project Settings → API Keys에서 URL, Publishable 키(`sb_publishable_...`), Secret 키(`sb_secret_...`) 복사

### 2. Google Gemini API (선택사항)
AI 코치는 사용자가 [Google AI Studio](https://aistudio.google.com/app/apikey)에서 받은 키를 앱에 직접 넣어 씁니다. 배포할 때 준비할 것은 없습니다.

---

## 🚀 Netlify 배포

### Step 1: GitHub 연동
1. GitHub에 코드 푸시
2. [Netlify](https://netlify.com) 로그인
3. **Add new site** → **Import an existing project** → GitHub 선택
4. 리포지토리 선택

### Step 2: 빌드 설정
Netlify가 `netlify.toml`을 자동 감지합니다:
```toml
[build]
  command = "npm install && npm test && npm run build"
  publish = "dist"

[functions]
  directory = "netlify/functions"
```

### Step 3: 환경변수 설정

**Site configuration → Environment variables**에서 다음 변수를 추가하세요:

#### 필수 - Supabase 연동
| Variable | Value | Scopes |
|----------|-------|--------|
| `VITE_SUPABASE_URL` | Supabase 프로젝트 URL (예: `https://xxx.supabase.co`) | All |
| `VITE_SUPABASE_ANON_KEY` | Supabase Publishable 키 (예: `sb_publishable_...`). 예전 anon 키 자리 | All |

#### 필수 - Admin 인증
| Variable | Value | Scopes |
|----------|-------|--------|
| `ADMIN_ID` | Admin 로그인 ID (예: `admin`) | Production, Deploy Previews |
| `ADMIN_PASSWORD` | 강력한 비밀번호 (8자 이상 권장) | Production, Deploy Previews |
| `ADMIN_JWT_SECRET` | 랜덤 문자열 32자 이상 (아래 생성 방법 참고) | Production, Deploy Previews |
| `SUPABASE_SECRET_KEY` | Supabase Secret 키 (`sb_secret_...`). 관리자 수정과 삭제에 사용 | Production, Deploy Previews |

**`ADMIN_JWT_SECRET` 생성 방법:**
```bash
# Mac/Linux
openssl rand -base64 32

# Windows (Node.js)
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

출력된 문자열을 복사하여 사용하세요.

> [!CAUTION]
> `VITE_GEMINI_API_KEY`는 Netlify에 넣지 마세요. `VITE_`로 시작하는 값은 웹사이트 파일에 그대로 들어가므로 방문자가 키를 꺼내 쓸 수 있습니다.

### Step 4: 배포
1. **Deploy site** 클릭
2. 빌드 로그 확인
3. 배포 완료 후 사이트 URL 확인

---

## DB를 바꾸는 순서

이미 쓰고 있는 DB에 [`supabase/migrations/`](./supabase/migrations)의 새 파일을 적용할 때는 앱 배포와 순서를 맞춥니다.

```mermaid
flowchart LR
    A["20261229<br/>active 칸 추가"] --> B["새 버전 배포"] --> C["관리자 화면에서<br/>수정 확인"] --> D["20261230<br/>공개 권한 축소"]
```

- `20261229` 없이 배포하면 함께 보기 방식에서 선수를 추가하지 못합니다.
- `20261230`을 먼저 적용하면 이전 버전에서 경기 삭제와 이름 변경이 멈춥니다. 휴대폰에 이전 화면이 열려 있던 사람은 새로고침해야 합니다.

### 예전 Supabase 키 끄기

Supabase는 2027년 초에 `anon`과 `service_role` 키를 없앨 예정입니다. 웹사이트, GitHub Actions, Edge Function, 규정 업로드 스크립트가 모두 새 키로 동작하는지 확인한 뒤 마지막에 예전 키를 끕니다. 문제가 생기면 다시 켤 수 있습니다. 자세한 내용은 [Supabase 안내](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys)에 있습니다.

---

## 🔧 트러블슈팅

### ❌ 관리자 로그인 시 "서버 설정이 끝나지 않았습니다"

**원인**: `ADMIN_ID`, `ADMIN_PASSWORD`, `ADMIN_JWT_SECRET` 환경변수 누락. 로그인은 되는데 적용할 때 나오면 `SUPABASE_SECRET_KEY` 누락

**해결**:
1. Netlify Dashboard → Site configuration → Environment variables
2. 빠진 변수 추가
3. **Deploys** → **Trigger deploy** → **Clear cache and deploy site**

### ❌ 빌드 실패 - "Failed to resolve entry"

**원인**: 의존성 설치 실패

**해결**:
```bash
# 로컬에서 확인
npm install
npm run build

# Netlify에서 캐시 초기화
Deploys → Trigger deploy → Clear cache and deploy site
```

### ❌ Supabase 연결 실패

**원인**: `VITE_SUPABASE_URL` 또는 `VITE_SUPABASE_ANON_KEY` 오류

**확인**:
1. Supabase Dashboard → Settings → API
2. URL과 Publishable 키가 올바른지 확인 (Secret 키가 아님!)
3. Netlify 환경변수에 올바르게 입력되었는지 확인

### ❌ 관리자 화면에서 수정이나 삭제가 안 됨

**원인**: `SUPABASE_SECRET_KEY`가 없거나 잘못되었습니다.

**해결**: Netlify 환경 변수에 Secret 키를 넣고 다시 배포하세요. DB에 공개 삭제 권한을 추가하면 누구나 선수와 모임을 지울 수 있게 되니 그 방법은 쓰지 마세요.

---

## 🧪 로컬 개발

### 1. 기본 개발 (Frontend만)
```bash
# .env.local 파일 (.env.local.example을 복사해 작성)
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_anon_key
VITE_GEMINI_API_KEY=your_gemini_key

# 개발 서버 실행
npm run dev
```

**⚠️ 제한사항**: Netlify Functions가 실행되지 않아 **Admin 로그인 불가**

### 2. 전체 개발 (Frontend + Netlify Functions)
```bash
# Netlify CLI 설치
npm install -g netlify-cli

# 로그인
netlify login

# 프로젝트 링크 (최초 1회)
netlify link

# .env.local 파일
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_anon_key
VITE_GEMINI_API_KEY=your_gemini_key

# 서버사이드 환경변수 (VITE_ 접두사 없음)
ADMIN_ID=admin
ADMIN_PASSWORD=test123
ADMIN_JWT_SECRET=your_local_secret
SUPABASE_SECRET_KEY=your_secret_key

# 개발 서버 실행 (Frontend + Functions)
netlify dev
```

**✅ Admin 로그인 작동**

---

## 📊 환경변수 요약표

| Variable | 위치 | 필수 | 설명 |
|----------|------|------|------|
| `VITE_SUPABASE_URL` | 클라이언트 | ✅ | Supabase 프로젝트 URL |
| `VITE_SUPABASE_ANON_KEY` | 클라이언트 | ✅ | Supabase Publishable 키 |
| `ADMIN_ID` | 서버 | ✅ | Admin 로그인 ID |
| `ADMIN_PASSWORD` | 서버 | ✅ | Admin 비밀번호 |
| `ADMIN_JWT_SECRET` | 서버 | ✅ | JWT 서명 키 (32자+) |
| `SUPABASE_SECRET_KEY` | 서버 | ✅ | 관리자 수정과 삭제 |
| `VITE_GEMINI_API_KEY` | 클라이언트 | 로컬 전용 | 내 컴퓨터에서 AI를 시험할 때만 사용. 배포 환경에는 넣지 않음 |

**주의**:
- `VITE_` 접두사 = 클라이언트 JS 번들에 포함됨 (공개)
- `VITE_` 없음 = 서버사이드 전용 (비공개)

---

## 🔐 보안 권장사항

### Admin 비밀번호
- ✅ 최소 12자 이상
- ✅ 대소문자, 숫자, 특수문자 조합
- ✅ 비밀번호 관리자 사용 권장
- ❌ 사전 단어 사용 금지

### JWT Secret
- ✅ 랜덤 생성 (`openssl rand -base64 32`)
- ✅ 최소 32자 이상
- ❌ 예측 가능한 문자열 금지

### Supabase RLS
- ⚠️ 조회, 추가, 경기 점수 수정은 공개되어 있습니다. 회원 가입 없이 쓰는 소규모 모임을 전제로 한 설정입니다
- ✅ 선수, 모임, 경기 삭제와 선수 이름, 모임 정보 수정은 관리자만 할 수 있습니다
- 🔒 프로덕션 강화: Supabase Auth 도입 + RLS 정책 변경

---

## 📱 도메인 설정 (선택사항)

### Netlify 커스텀 도메인
1. **Domain settings** → **Add custom domain**
2. 도메인 입력 (예: `tennismate.app`)
3. DNS 설정 (Netlify가 제공하는 네임서버 또는 A/CNAME 레코드)
4. HTTPS 자동 설정 (Let's Encrypt)

---

## 🆘 추가 지원

- **문서**: [ARCHITECTURE.md](./ARCHITECTURE.md), [README.md](./README.md)
- **이슈**: [GitHub Issues](https://github.com/HouuYa/tennis-mate/issues)
- **Supabase 문서**: https://supabase.com/docs
- **Netlify 문서**: https://docs.netlify.com
