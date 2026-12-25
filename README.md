# Tennis Mate (테니스 메이트)

테니스 복식 모임의 대진표를 짜고 점수를 기록하는 모바일 웹앱입니다. 선수 이름만 넣으면 모두가 고르게 뛰는 순서를 만들어 주고 모임이 끝나면 순위와 경기 결과를 카카오톡에 붙여 넣을 글로 정리해 줍니다.

**[앱 열기](https://tennis-scoring-mate.netlify.app)** | [구조 설명](./ARCHITECTURE.md) | [배포 방법](./DEPLOYMENT.md) | [변경 내역](./HISTORY.md) | [할 일](./TODO.md)

![저장할 곳 고르기, 선수 추가, 점수 입력, 순위와 결과 화면](./files/app-screens.png)

## 사용 순서

```mermaid
flowchart LR
    A["저장할 곳<br/>고르기"] --> B["모임 시작<br/>날짜, 장소"]
    B --> C["선수 추가<br/>4명 이상"]
    C --> D["대진표<br/>만들기"]
    D --> E["점수 입력"]
    E -->|다음 경기| E
    E --> F["모임 마치기"]
    F --> G["순위 확인,<br/>결과 보내기"]
```

모임 도중에 누가 먼저 가면 선수 화면에서 빼면 됩니다. 남은 경기는 앱이 다시 짭니다.

## 저장할 곳 고르기

첫 화면에서 기록을 남길 곳을 고릅니다.

| | 이 폰에만 저장 | 내 구글 시트에 저장 | 모임 기록 함께 보기 |
|---|---|---|---|
| 준비 | 없음 | 처음 한 번 시트 연결 (PC 필요) | 없음 |
| 기록 위치 | 이 폰의 브라우저 | 본인 구글 시트 | 앱 공용 데이터베이스 |
| 인터넷 | 앱을 연 뒤에는 필요 없음 | 연결하고 저장할 때 필요 | 필요 |
| 볼 수 있는 사람 | 이 폰을 쓰는 사람 | 시트를 공유받은 사람과 웹 앱 주소를 아는 사람 | 앱을 쓰는 누구나 |
| 주의할 점 | 브라우저 데이터를 지우면 기록도 사라짐 | 저장한 경기는 시트에서 직접 수정 | 누구나 기록을 고칠 수 있음 |

"이 폰에만 저장"을 쓴다면 기록 화면의 **백업 파일 저장**을 가끔 눌러 두세요. 폰을 바꿀 때도 이 파일을 가져오면 지난 기록까지 옮겨집니다.

구글 시트는 [한국어 안내](./GOOGLE_SHEETS_SETUP_GUIDE_KO.md)나 [영어 안내](./GOOGLE_SHEETS_SETUP_GUIDE_EN.md)를 보고 연결합니다. 앱 안의 "연결 방법 보기"에도 같은 순서가 있습니다. 2026년 12월 전에 연결했다면 앱에서 최근 100경기까지만 보입니다. 새 코드를 붙여 넣고 다시 배포하면 전부 보입니다.

## 주요 기능

**대진표**
- 출전 횟수를 고르게 맞춥니다. 4~8명은 미리 짜 둔 순서표를 쓰고 9명부터는 경기마다 가장 적게 뛴 사람을 먼저 넣습니다.
- 같은 파트너와 되풀이해서 만나지 않게 짝을 고릅니다.
- 늦게 온 선수를 넣거나 먼저 간 선수를 빼고 이어서 진행할 수 있습니다.

**기록**
- 오늘 순위는 물론 월별, 전체 기간 순위도 승점순이나 승률순으로 봅니다.
- 순위표에서 이름을 누르면 승률 변화, 잘 맞는 파트너, 상대 전적이 나옵니다.
- 새 모임을 만들지 않고 지난 기록만 열어 볼 수 있습니다.
- 결과를 글로 복사하거나 메신저로 바로 보냅니다.

**AI 코치** (본인의 Gemini API 키 필요)
- 경기 기록을 읽고 누가 잘했는지, 어떤 짝이 좋았는지 설명합니다.
- 테니스 규칙을 물으면 규정집에서 찾은 조항을 근거로 답합니다. 지금은 영문 규정만 등록되어 있습니다.

규칙 질문만 따로 쓰려면 [테니스 규칙 챗봇](https://tennis-rules-rag.netlify.app)을 여세요. 소스는 [Tennis_Rules_RAG](https://github.com/HouuYa/Tennis_Rules_RAG)에 있습니다.

**관리자**
- 지난 경기 입력, 이름이 겹친 선수 합치기, 잘못된 점수나 장소 수정을 한 화면에서 처리합니다.

## 개발 환경 만들기

Node.js 20 이상이 필요합니다.

```bash
git clone https://github.com/HouuYa/tennis-mate.git
cd tennis-mate
npm install
cp .env.local.example .env.local
npm run dev
```

브라우저에서 `http://localhost:3000`을 엽니다. "이 폰에만 저장"과 "내 구글 시트에 저장"은 `.env.local`을 비워 둬도 동작합니다.

| 하려는 일 | 필요한 값 |
|---|---|
| 모임 기록 함께 보기 | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |
| 관리자 화면 | 위 두 값과 `ADMIN_ID`, `ADMIN_PASSWORD`, `ADMIN_JWT_SECRET`, `SUPABASE_SECRET_KEY` |
| 내 컴퓨터에서 AI 시험 | `VITE_GEMINI_API_KEY` |

> [!WARNING]
> 이름이 `VITE_`로 시작하는 값은 웹사이트 파일에 그대로 들어가 누구나 볼 수 있습니다. 비밀번호나 비밀 키에는 붙이지 마세요. `VITE_GEMINI_API_KEY`도 배포 환경에는 넣지 않습니다.

관리자 로그인은 서버 함수를 쓰므로 `npm run dev` 대신 `netlify dev`로 실행해야 확인할 수 있습니다.

```bash
npm test        # 단위 테스트
npm run build   # 배포용 파일 만들기
```

## 기술

React 19, TypeScript, Vite, Tailwind CSS로 화면을 만들었습니다. 공용 기록은 Supabase에, 관리자 기능은 Netlify Functions에, AI 기능은 Google Gemini에 맡깁니다. 자세한 흐름은 [ARCHITECTURE.md](./ARCHITECTURE.md)에 그림으로 정리했습니다.

## 문의와 기여

버그나 제안은 [Issues](https://github.com/HouuYa/tennis-mate/issues)에 남겨 주세요. 코드를 보낼 때는 새 브랜치에서 작업한 뒤 Pull Request를 열면 됩니다.

MIT License
