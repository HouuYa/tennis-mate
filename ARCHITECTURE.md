# Tennis Mate 구조

코드를 처음 보는 개발자를 위한 문서입니다. 화면 사용법은 [README.md](./README.md), 배포 절차는 [DEPLOYMENT.md](./DEPLOYMENT.md), 보안 정책은 [SECURITY.md](./SECURITY.md)에 있습니다.

## 1. 전체 그림

대부분의 일은 브라우저가 처리합니다. 대진표와 순위, 분석도 브라우저에서 계산하며 서버는 기록 보관과 관리자 작업, AI 기능에만 씁니다.

```mermaid
flowchart TB
    subgraph browser["브라우저"]
        UI["화면<br/>components/"]
        CTX["앱 상태<br/>context/AppContext.tsx"]
        CALC["계산<br/>utils/"]
        LS[("localStorage")]
        UI --> CTX
        CTX --> CALC
        CTX --> LS
    end

    CTX -->|구글 시트 방식| GAS["Google Apps Script"] --> SHEET[("사용자의 구글 시트")]
    CTX -->|함께 보기 방식| DB[("Supabase DB")]
    UI -->|관리자| FN["Netlify Functions<br/>admin-auth, admin-ops"] --> DB
    UI -->|규칙 질문| EDGE["Supabase Edge Function<br/>tennis-rag-query"] --> DB
    EDGE --> GEM["Google Gemini"]
    UI -->|경기 분석| GEM
```

## 2. 폴더

| 위치 | 하는 일 |
|---|---|
| `App.tsx` | 저장 방식에 맞는 시작 화면과 탭 표시 |
| `components/` | 화면. 팝업과 전체 화면 창은 `Dialog.tsx`를 함께 씀. 큰 화면은 `laterScreens.tsx`를 거쳐 나중에 불러옴 |
| `context/AppContext.tsx` | 선수, 경기, 저장 상태와 이를 바꾸는 함수 |
| `services/` | 저장 방식별 읽기와 쓰기, Gemini 호출, 관리자 로그인 |
| `utils/` | 대진표, 순위, 공유 글, 임시 저장 등 화면과 무관한 계산 |
| `hooks/` | `useDialog.ts`(창의 초점 이동과 Escape), `useTennisChat.ts`(규칙 질문) |
| `netlify/functions/` | 관리자 로그인과 수정, 삭제 |
| `netlify/lib/adminOps.ts` | 관리자 작업의 실제 처리와 테스트 |
| `supabase/` | DB 변경 이력과 Edge Function |
| `scripts/` | 테니스 규정 PDF를 DB에 올리는 Python 스크립트 |

`components/`의 `AIChatInterface`, `CurrentMatch`, `MatchHistory`, `AdminETLPage`는 지금 쓰지 않는 코드입니다. 이 가운데 `AdminETLPage`는 규칙 자료 관리 화면을 복구할 때 쓰려고 남겨 두었습니다.

## 3. 저장 방식

세 방식은 `services/DataService.ts`의 같은 인터페이스를 구현합니다. 코드에서는 `LOCAL`, `GOOGLE_SHEETS`, `CLOUD`로 구분합니다.

| | `LOCAL` | `GOOGLE_SHEETS` | `CLOUD` |
|---|---|---|---|
| 화면 이름 | 이 폰에만 저장 | 내 구글 시트에 저장 | 모임 기록 함께 보기 |
| 서비스 | `LocalDataService` | `GoogleSheetsDataService` | `SupabaseDataService` |
| 시작 화면 | `GuestSessionManager` | `GoogleSheetsSessionManager` | `CloudSessionManager` |
| 저장 시점 | 바뀔 때마다 | "지금 저장", "모임 마치기" | "지금 저장", "모임 마치기" |
| 선수 구분 | 앱이 만든 id | 이름 | DB의 id |
| 저장한 경기 수정 | 가능 | 지난 기록에서 (새 스크립트 필요) | 다시 저장하면 덮어씀 |
| 저장한 경기 삭제 | 가능 | 시트에서 직접 | 관리자 화면에서 |
| 선수 이름 변경 | 가능 | 저장 전까지 | 관리자 화면에서 |

### 모임 하나의 흐름

```mermaid
flowchart TD
    START["첫 화면"] --> MODE{"저장 방식"}
    MODE -->|LOCAL| G["시작 화면"]
    MODE -->|GOOGLE_SHEETS| Q{"연결한 시트가<br/>있나?"}
    MODE -->|CLOUD| C["새 모임 또는<br/>지난 모임 열기"]
    Q -->|없음| CONN["주소 입력,<br/>시험 연결"] --> G
    Q -->|있음| G
    G --> R{"하던 모임이<br/>있나?"}
    R -->|이어서 하기| PLAY
    R -->|새 모임| ARCH["끝난 경기를 보관하고<br/>새 명단으로 시작"] --> PLAY
    C --> PLAY["선수, 경기, 기록 화면"]
    PLAY --> END{"모임 마치기"}
    END -->|LOCAL| STATS["기록 화면"]
    END -->|그 외| SAVE["저장"] --> STATS
```

"끝난 경기를 보관"하는 단계는 `LOCAL`에만 있습니다. 이때 끝난 경기는 `utils/guestRecords.ts`가 지난 기록으로 옮깁니다. 저장 공간이 부족해 옮기지 못하면 하던 모임을 그대로 둡니다.

### 저장이 끊겨도 기록을 지키는 방법

구글 시트와 함께 보기 방식은 경기를 마칠 때마다 서버로 보내지 않습니다. 대신 진행 중인 모임 전체를 브라우저에 임시로 보관하고 서버에 저장된 경기의 id와 점수를 따로 적어 둡니다.

```mermaid
sequenceDiagram
    actor U as 사용자
    participant A as AppContext
    participant L as localStorage
    participant S as 구글 시트 / Supabase

    U->>A: 세트 종료
    A->>L: 임시 기록 갱신
    U->>A: 모임 마치기
    A->>S: 저장하지 않은 경기만 전송
    alt 모두 성공
        S-->>A: 완료
        A->>L: 저장한 경기로 표시
    else 일부 실패
        S-->>A: 실패한 경기
        A->>L: 성공한 경기만 저장한 것으로 표시
        A-->>U: 다시 저장하라고 안내
    end
```

이 판단은 `utils/sessionDraft.ts`에 있습니다. 함께 보기 방식은 점수가 바뀐 경기도 다시 보내지만 시트는 행을 추가만 하므로 이미 보낸 경기를 다시 보내지 않습니다.

시트가 저장을 마쳤는데 응답이 중간에 끊기는 경우는 아직 막지 못합니다. 앱은 실패로 알기 때문에 다시 저장하면 같은 행이 두 번 생길 수 있습니다.

### 브라우저에 남는 값

| 키 | 내용 |
|---|---|
| `tennis-mate-mode` | 고른 저장 방식 |
| `tennis-mate-data-v1` | `LOCAL`의 지금 모임 |
| `tennis-mate-guest-past-v1` | `LOCAL`의 지난 모임 |
| `tennis-mate-guest-locations` | `LOCAL`에서 쓴 장소 |
| `tennis-mate-google-sheets-url` | 연결한 웹 앱 주소 |
| `tennis-mate-draft-GOOGLE_SHEETS` | 시트에 저장하기 전의 모임 |
| `tennis-mate-draft-CLOUD-{모임 id}` | 공용 기록에 저장하기 전의 모임 |
| `tennis-mate-current-session-id` | 열려 있는 공용 모임 |
| `tennis-mate-{guest,sheets,cloud}-session-ready` | 새로고침 뒤 시작 화면을 건너뛸지 여부 |
| `tennis-mate-notes-v1` | 내 노트와 내 이름. 저장 방식이 바뀌어도 그대로 둠 |
| `tennis-mate-gemini-api-key`, `tennis-mate-gemini-model` | 사용자의 Gemini 키와 모델 |

관리자 토큰만 `sessionStorage`의 `tennis-mate-admin-token`에 둡니다. 탭을 닫으면 사라집니다.

키 이름이나 저장 형식을 바꿀 때는 예전 값을 읽는 코드도 함께 넣어야 합니다. 그러지 않으면 이미 쓰는 사람의 기록이 화면에서 사라집니다.

### 구글 시트 형식

`Matches` 탭에 한 경기를 한 줄로 적습니다.

| 열 | 이름 | 내용 |
|---|---|---|
| A | `timestamp` | 저장한 시각 |
| B | `date` | 경기한 날짜와 시각 |
| C | `duration` | 경기 시간(분) |
| D, E | `winner1`, `winner2` | 이긴 팀 |
| F, G | `loser1`, `loser2` | 진 팀 |
| H | `score` | `6-4` 형식의 점수 |
| I, J | `winner_score`, `loser_score` | 점수를 숫자로 나눈 값 |
| K | `location` | 장소 |

- 월별 순위와 날짜별 결과는 B열을 기준으로 묶습니다.
- 구글 시트가 `6-4`를 날짜로 바꿀 때가 있어 I, J열을 먼저 읽습니다.
- 읽은 내용은 60초 동안 다시 씁니다. 저장하거나 주소를 바꾸면 바로 비웁니다.
- 예전 스크립트는 최근 100줄만 돌려줍니다. 정확히 100줄이 오면 기록이 잘렸을 수 있다고 화면에 알립니다.
- 스크립트 원본은 `services/appsScript.ts`에 있습니다. 한국어와 영어 설정 안내에도 같은 코드가 있으며, 셋이 다르면 테스트가 실패합니다.

### 시트에 저장한 경기 고치기

스크립트는 각 줄 끝에 `{row: 줄 번호}`를 붙여 보냅니다. 예전 스크립트는 이 값을 보내지 않으므로, 앱은 값이 있는 경기에만 고치기 버튼을 보여 줍니다. 예전 스크립트에 수정 요청을 보내면 빈 줄이 새로 생기기 때문입니다.

```mermaid
sequenceDiagram
    participant A as 앱
    participant G as Apps Script
    participant S as 시트
    A->>G: 줄 번호, 읽었던 내용, 바꿀 칸
    G->>S: 그 줄을 다시 읽기
    alt 읽었던 내용과 같음
        G->>S: 바뀐 칸만 쓰기
        G-->>A: 성공
    else 그사이 고치거나 옮기거나 지움
        G-->>A: ROW_CHANGED, 아무것도 쓰지 않음
    end
    A->>G: 기록 다시 불러오기
```

점수가 뒤집히면 이긴 팀이 D, E열로 가도록 이름도 바꿔 씁니다. 이름은 고른 경기에서만 바뀝니다.

## 4. 대진표

`utils/matchmaking.ts`가 다음 경기에 뛸 네 명과 짝을 정합니다.

```mermaid
flowchart TD
    A["뛸 수 있는 선수"] --> B{"4명 이상?"}
    B -->|아니요| X["만들지 않음"]
    B -->|예| C{"첫 경기 전이고<br/>4~8명인가?"}
    C -->|예| P["미리 짠 순서표"]
    C -->|아니요| D["적게 뛴 순으로 네 명 선택"]
    D --> E["횟수가 같으면<br/>9명 이상은 덜 만난 사람 먼저,<br/>그다음 오래 쉰 사람 먼저"]
    E --> F["가능한 짝 3가지 비교"]
    F --> H["함께 뛴 적이 적은 짝,<br/>같으면 상대한 적이 적은 짝"]
```

늦게 온 선수는 지금까지 가장 적게 뛴 사람과 같은 횟수에서 시작합니다. 0회로 두면 따라잡을 때까지 쉬지 못하고 계속 뛰어야 하거든요.

### 코트 2개

선수가 8명 이상이면 코트를 2개로 늘릴 수 있습니다. `utils/courts.ts`의 `assignCourts`가 빈 코트에 다음 경기를 넣습니다.

```mermaid
flowchart TD
    A["코트가 빔"] --> B{"다음 경기의 선수가<br/>모두 쉬고 있나?"}
    B -->|예| S["그 경기를 시작"]
    B -->|아니요| C{"그다음 경기는?"}
    C -->|모두 쉬고 있음| S
    C -->|뛰는 사람 있음| W["옆 코트가 끝날 때까지 기다림"]
    W -->|"쉬는 선수끼리 먼저 시작"| N["남은 경기를 다시 짜고<br/>쉬는 네 명이 시작"]
```

- 끝나지 않은 경기의 `courtNumber`는 뛰고 있는 코트 번호입니다. 0이면 대기 중입니다.
- 대진표는 두 경기씩 묶어 짭니다. 한 묶음에는 같은 사람이 두 번 나오지 않습니다.
- 1개에서 2개로 바꾸면 시작하지 않은 경기를 다시 짭니다. 2번 코트 경기에 점수가 있으면 1개로 줄일 수 없습니다.
- 코트 수는 이 폰의 모임 기록과 공유 링크에 들어갑니다. 공용 기록에는 끝난 경기의 코트 번호만 남습니다.

먼저 간 선수는 지우지 않고 `active: false`로 바꿉니다. 이미 뛴 경기와 순위에 이름이 남아야 하기 때문입니다. 함께 보기 방식에서는 `session_players.active`에도 적어 다른 폰에서 같은 명단이 보입니다.

## 5. 순위와 분석

- 승점은 승리 2점, 무승부 1점입니다. 승점이 같으면 게임 득실, 경기 수 순으로 비교합니다.
- 승률순에서는 3경기 이상 뛴 선수만 순위에 넣습니다.
- 통계는 저장하지 않고 경기 기록에서 매번 계산합니다(`utils/statsUtils.ts`). 점수를 고치면 순위도 따라 바뀝니다.
- 지난 기록(`RecordsView`)과 선수별 분석(`AnalyticsView`)은 `getAllRecords()`를 함께 씁니다. 저장하지 않은 오늘 경기도 합쳐서 돌려줍니다.
- 공유 링크는 명단, 경기, 날짜, 장소, 코트별 진행 중인 경기를 주소의 `#` 뒤에 담습니다. 이 부분은 서버로 가지 않아 접속 기록에 이름이 남지 않습니다.
- 링크를 열면(`utils/shareLink.ts`) 받은 모임이 하던 모임을 대신합니다. 시작 시각이 같은 경기가 하나라도 있으면 같은 모임으로 봅니다. 다른 모임이면 끝난 경기를 지난 기록으로 옮깁니다. 이름이 같은 선수는 이 폰에 있던 ID를 다시 씁니다.

## 6. 공용 데이터베이스

```mermaid
erDiagram
    sessions ||--o{ session_players : "참가"
    players ||--o{ session_players : "참가"
    sessions ||--o{ matches : "경기"

    players {
        uuid id PK
        text name
        timestamptz created_at
    }
    sessions {
        uuid id PK
        timestamptz played_at
        text location
        text status
    }
    session_players {
        uuid session_id PK,FK
        uuid player_id PK,FK
        boolean active
        timestamptz joined_at
    }
    matches {
        uuid id PK
        uuid session_id FK
        jsonb team_a
        jsonb team_b
        int score_a
        int score_b
        boolean is_finished
        timestamptz played_at
        timestamptz end_time
    }
```

`team_a`와 `team_b`에는 `{player1Id, player2Id}`가 들어갑니다. 외래 키가 아니므로 선수를 지워도 경기에는 id가 남습니다. 선수를 합칠 때 경기 기록을 먼저 고치는 이유입니다.

### 권한

앱에는 회원 가입이 없습니다. 웹사이트에 들어 있는 공개 키로 누구나 아래 작업을 할 수 있습니다.

| 테이블 | 조회 | 추가 | 수정 | 삭제 |
|---|---|---|---|---|
| `players` | 공개 | 공개 | 관리자 | 관리자 |
| `sessions` | 공개 | 공개 | 관리자 | 관리자 |
| `session_players` | 공개 | 공개 | 공개 | 관리자 |
| `matches` | 공개 | 공개 | 공개 | 관리자 |

표는 `20261230_restrict_public_match_delete_and_player_update.sql`까지 적용한 상태입니다. 이 파일은 새 버전을 배포한 뒤에 적용합니다. 순서는 [DEPLOYMENT.md](./DEPLOYMENT.md#db를-바꾸는-순서)에 있습니다.

`supabase_schema.sql`을 다시 실행하면 삭제 권한이 전부 공개로 돌아갑니다. 새 DB를 만들 때는 이 파일을 실행한 뒤 `supabase/migrations/`를 날짜순으로 적용하세요.

## 7. 관리자

```mermaid
sequenceDiagram
    actor M as 관리자
    participant P as AdminPage
    participant AU as admin-auth
    participant OP as admin-ops
    participant DB as Supabase

    M->>P: 아이디, 비밀번호
    P->>AU: 로그인
    AU-->>P: 4시간짜리 토큰
    M->>P: 고칠 내용 모으기
    Note over P: 적용 전에는 화면에만 반영
    M->>P: 적용
    opt 합치기나 삭제가 있을 때
        P->>DB: 전체 기록 조회
        DB-->>P: 네 테이블
        P-->>M: 백업 파일 내려받기
    end
    loop 작업마다
        P->>OP: 토큰과 작업 하나
        OP->>OP: 토큰 확인
        OP->>DB: 비밀 키로 수정
        OP-->>P: 성공 또는 이유
    end
    P-->>M: 결과를 확인할 때까지 표시
```

비밀번호와 비밀 키는 Netlify 환경 변수에만 있습니다. 비밀 키는 DB 권한 규칙을 건너뛰므로 `admin-ops` 밖에서 쓰지 않습니다. 작업 종류는 이름 변경, 선수 삭제, 선수 합치기, 장소 수정, 모임 삭제, 점수 수정, 경기 삭제, 백업으로 되돌리기입니다.

화면은 토큰의 만료 시각만 보고 로그인 여부를 정합니다. 실제 권한은 작업할 때마다 `admin-ops`가 확인합니다. 로그인은 한 곳에서 3분에 10번까지만 받습니다.

백업을 만들지 못하면 아무것도 적용하지 않습니다(`utils/adminBackup.ts`). 파일에는 `players`, `sessions`, `session_players`, `matches`의 모든 행이 들어갑니다. 

되돌릴 때는 **백업** 메뉴에서 파일을 고릅니다. 먼저 지금 기록을 새 파일로 저장하고 `players`, `sessions`, `session_players`, `matches` 순으로 다시 넣습니다. id가 같은 행은 백업한 때의 내용으로 덮어쓰고 그 뒤에 생긴 행은 그대로 둡니다. 중간에 끊겨도 같은 파일로 다시 하면 됩니다.

두 선수가 같은 경기에 나온 적이 있으면 합치기를 거절합니다. 한 경기에 같은 사람이 두 번 들어가게 되기 때문입니다.

## 8. AI 기능

사용자가 자기 Gemini 키를 앱에 넣어야 쓸 수 있습니다. 키는 그 브라우저에만 보관합니다.

- **경기 분석**: 브라우저가 경기 기록을 Gemini로 직접 보냅니다(`services/geminiService.ts`).
- **내 노트 돌아보기**: 브라우저가 최근 노트 30개와 그날 내 경기를 Gemini로 직접 보냅니다. 아래에서 따로 설명합니다.
- **규칙 질문**: `tennis-rag-query`가 질문과 가까운 규정을 찾아 Gemini에 함께 넘깁니다.

```mermaid
sequenceDiagram
    actor U as 사용자
    participant A as 앱
    participant E as tennis-rag-query
    participant G as Gemini
    participant D as Supabase DB

    U->>A: 규칙 질문
    A->>E: 질문, 사용자 키, 모델
    E->>G: 질문을 벡터로 변환
    G-->>E: 벡터
    E->>D: 가까운 규정 최대 5개 검색
    D-->>E: 규정 조각
    E->>G: 질문과 규정
    G-->>E: 답변
    E-->>A: 답변과 출처
    A->>A: HTML 정화 후 표시
```

### 내 노트

앱에 회원 로그인이 없어서 노트를 시트나 공용 기록에 올리면 다른 사람도 읽을 수 있습니다. 그래서 노트는 localStorage에만 두고, 사용자가 **AI로 돌아보기**를 누를 때만 Gemini로 보냅니다.

```mermaid
flowchart LR
    N["내 노트<br/>(이 폰)"] --> R["reviewData<br/>날짜와 이름으로 묶고<br/>승패를 셈"]
    M["경기 기록<br/>(getAllRecords)"] --> R
    R -->|버튼을 누를 때만| G["Gemini"]
    G --> V["돌아본 글"]
```

- 선수 id는 저장 방식마다 달라서 사용자가 적은 이름으로 내 경기를 찾습니다.
- 승패는 `utils/notes.ts`가 세어 넘깁니다. AI에게 맡기면 틀릴 수 있기 때문입니다.
- 보관용 파일은 사람이 읽을 수 있는 txt이며 앱이 다시 읽습니다. 파일에는 id가 없어서 날짜와 내용이 같은 노트는 건너뜁니다.
- 기록을 불러오지 못하거나 이름이 없으면 노트만 보내고 화면에 그렇게 알립니다.

### 모델 고르기

모델 이름을 코드에 적어 두면 Google이 그 모델을 내릴 때마다 앱을 고쳐야 합니다. 그래서 목록은 사용자의 키로 Google에서 불러옵니다.

```mermaid
flowchart TD
    A["Google에 모델 목록 요청"] --> B["긴 글을 읽고 추론하는<br/>모델만 남김"]
    B --> C{"고른 모델이<br/>목록에 있나?"}
    C -->|예| D["그 모델로 답변"]
    C -->|아니요| E["기본 모델로 바꿈"] --> D
    D --> F{"모델 없음(404)?"}
    F -->|예| E
    F -->|아니요| G["답변 표시"]
```

기본 모델은 `gemini-flash-lite-latest`입니다. `-latest`가 붙은 이름은 Google이 최신 버전으로 연결해 줍니다.

규정은 `tennis_rules` 테이블에 있으며 [Tennis_Rules_RAG](https://github.com/HouuYa/Tennis_Rules_RAG)와 같이 씁니다. 이 테이블이나 함수를 바꿀 때는 두 앱을 모두 확인하세요.

## 9. 화면을 고칠 때

- 색과 글꼴은 `tailwind.config.js`에 이름을 붙여 두었습니다(`paper`, `ink`, `court` 등). 화면 코드에 색상 값을 직접 쓰지 않습니다.
- 글자와 배경의 명암비는 4.5:1 이상, 누르는 곳의 크기는 44px 이상으로 맞춥니다.
- 창을 새로 만들 때는 `Dialog`를 씁니다. 초점 이동, Escape로 닫기, 닫은 뒤 원래 버튼으로 돌아가기가 들어 있습니다.
- 폭 360px 화면에서 먼저 확인합니다.

### 큰 화면은 나중에 불러오기

관리자, 지난 기록, 선수별 분석, AI 화면은 첫 화면이 뜬 뒤에 받습니다. 앱을 열고 2초 뒤에 미리 받아 두므로 코트에서 인터넷이 끊겨도 열립니다. 새로 만드는 큰 화면은 `components/laterScreens.tsx`에 추가하세요. 화면을 그리다 오류가 나면 `ErrorScreen`이 안내와 새로고침 버튼을 보여 줍니다.

### 홈 화면에 추가

`public/manifest.webmanifest`와 `public/icons/`가 앱 이름과 아이콘을 정합니다. 크롬 계열에서는 브라우저의 설치 창을 띄웁니다. 그럴 수 없는 폰에서는 `InstallApp`이 방법을 안내합니다(`utils/install.ts`). 서비스 워커는 없으므로 앱을 열 때는 인터넷이 필요합니다.

## 10. 테스트와 배포

`npm test`는 `utils`, `services`, `netlify`의 단위 테스트를 실행합니다. GitHub에서 `main`을 대상으로 Pull Request를 열면 Netlify가 미리보기 사이트를 만듭니다. 합치면 운영 사이트에 배포됩니다. Netlify는 빌드하기 전에 테스트를 실행하며 하나라도 실패하면 배포하지 않습니다.

운영 DB와 미리보기 사이트의 DB는 같습니다. 미리보기에서 저장하거나 지운 내용은 실제 기록에 그대로 반영됩니다.

GitHub Actions의 `keep-supabase-alive.yml`은 하루 세 번 DB를 조회해 무료 요금제의 일시 중지를 막습니다.
