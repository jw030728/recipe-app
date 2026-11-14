# Next.js + Capacitor + Supabase 모바일 앱 구조 분석

- 분석 기준일: 2026-11-14 (Asia/Seoul)
- 대상 저장소: `jw030728/recipe-app`
- 기준 리비전: `main`의 `5e89a5c6a3416111371d82451d8cd258eb2ecb3e`

## 1. 권장 방향과 분석 범위

**기존 Vercel용 Next.js 앱은 유지하고, 같은 React 화면과 TypeScript 로직을 사용하는 모바일 전용 정적 Next.js 빌드를 Capacitor에 포함하는 구조를 권장한다.** 서버 처리는 Vercel의 버전이 붙은 HTTPS API에 두고, 인증·데이터 저장에는 Supabase를 사용한다.

현재 화면은 클라이언트 상호작용과 샘플 데이터 중심이므로 재사용 여지가 크다. Next.js 전체를 네이티브에서 실행하는 방식은 아니다. Capacitor 앱에는 HTML·CSS·JavaScript·이미지 등 웹 자산이 들어가며, Node.js와 Next.js 서버 런타임은 포함되지 않는다.[1][3]

이 문서는 설계 제안이다. 이번 변경에는 Capacitor 설치, 패키지·잠금 파일 변경, 디렉터리 이동, Next.js 설정 변경, API 구현, Supabase 연결, 네이티브 프로젝트 생성 또는 배포 설정 변경이 없다. 이후에 나오는 디렉터리·API·명령·환경 변수는 모두 향후 구현안이다.

확인 범위:

- 최신 원격 `main`과 로컬 앱 소스, 의존성, 라우트, 스타일, 테스트, CI 및 기존 구조 문서를 읽었다.
- GitHub 커밋 상태에서 기준 리비전의 `Vercel` 검사가 `success`임을 확인했다. 이는 해당 커밋의 배포 검사 결과이며 현재 운영 사이트의 실시간 가용성 검사는 아니다.
- 저장소에는 `vercel.json`, 추적되는 `.vercel` 설정, Capacitor 설정, `android/`, `ios/`가 없다.
- GitHub 배포 이력 API는 연결 권한 부족으로 HTTP 403을 반환했다. Vercel 콘솔의 Production Branch, Root Directory, Build Command, 환경 변수, 실제 운영 도메인은 확인하지 못했다. 사용자가 운영 중이라고 밝힌 Vercel 배포를 유지 대상으로 전제한다.
- 모바일 정적 내보내기 실험과 실제 Android/iOS 실행은 수행하지 않았다. 아래 호환성 평가는 소스와 공식 문서에 근거하며, 구현 첫 단계에서 별도 실증이 필요하다.

## 2. 현재 프로젝트 분석

### 2.1 기술과 실행 방식

| 구분        | 현재 확인한 내용                                                     | 모바일 전환 시 의미                                            |
| ----------- | -------------------------------------------------------------------- | -------------------------------------------------------------- |
| 프레임워크  | Next.js `16.4.6`, React/React DOM `19.3.1`, App Router               | 웹은 일반 Next.js 빌드 유지, 모바일은 별도의 정적 빌드 필요    |
| 언어·스타일 | TypeScript `5.9.3`, strict 모드, Tailwind CSS `4.3.5`, Lucide React  | React DOM 화면·스타일·아이콘을 WebView에서 재사용 가능         |
| 실행 환경   | Node.js 24 권장, 지원 범위 `>=22.12.0 <25`, npm 잠금 파일            | 네이티브 도구 버전도 도입 시 별도로 고정해야 함                |
| 데이터      | 샘플 레시피 6개, 비동기 `RecipeRepository.list()`                    | 현재는 네트워크 없이 빌드 시 데이터 준비 가능                  |
| 사용자 상태 | React 상태, 브라우저 localStorage                                    | 웹과 앱의 저장 공간은 공유되지 않으며 저장소 어댑터 필요       |
| Supabase    | `@supabase/supabase-js` `2.119.0`, 선택적 브라우저 클라이언트 팩토리 | 실제 인증·DB·RLS·서버 세션은 미구현                            |
| 추천        | 보유 재료 이름의 일치율과 조리 시간으로 정렬                         | 순수 함수 재사용 가능, 실제 AI 연결은 미구현                   |
| 검증        | ESLint, Prettier, Vitest, Playwright, GitHub Actions                 | 기존 웹 검사를 유지하면서 정적 빌드·WebView·실기기 검사를 추가 |

`npm run build`는 현재 `next build`이며 `output: 'export'` 설정은 없다. 이전 빌드에서 `/`가 사전 렌더링되었더라도 `.next`가 Capacitor에 넣을 수 있는 정적 웹 디렉터리라는 뜻은 아니다. 모바일용 `out/index.html`과 자산 생성은 별도 작업이다.

### 2.2 폴더와 의존성 흐름

```text
src/
├── app/
│   ├── page.tsx                 # async Server Component: 샘플 목록 로드
│   ├── layout.tsx               # 정적 metadata·viewport, 전역 스타일
│   └── globals.css              # 반응형 화면과 safe-area 등
├── components/
│   ├── recipe-app.tsx           # 탐색·저장·냉장고·상세 다이얼로그
│   └── dish-illustration.tsx    # 네트워크가 필요 없는 SVG
├── features/
│   ├── recipes/
│   │   ├── types.ts             # Recipe, RecipeRepository
│   │   ├── repository.ts        # 샘플 구현, structuredClone 반환
│   │   ├── data/recipes.ts
│   │   ├── domain.ts            # 검색·한글 정규화·재료 비교·추천
│   │   └── domain.test.ts
│   └── pantry/
│       ├── domain.ts            # 재료 추가·중복·길이·개수 검증
│       └── domain.test.ts
└── lib/
    ├── use-local-storage.ts     # hydration 후 복원, 저장소 실패 안내
    └── supabase/browser.ts      # 현재 화면에서 호출하지 않는 팩토리
tests/e2e/                       # Chromium 모바일·데스크톱 검사
supabase/README.md               # 도입 안내만 존재, DB 마이그레이션 없음
.github/workflows/ci.yml         # npm ci → 검사·빌드 → Chromium E2E
```

현재 의존성은 `app/page.tsx → recipeRepository.list() → 샘플 데이터 → RecipeApp`이다. `RecipeApp`은 `"use client"` 컴포넌트이며 검색·필터·저장·재료 관리·추천·상세 보기를 수행한다. `/` 한 경로에서 `home | pantry | saved` 상태를 바꾸며, 개별 레시피 URL이나 브라우저 히스토리 기반 화면 전환은 없다.

순수 함수와 타입은 Next.js에 의존하지 않는다. 반면 UI는 `useLocalStorage`를 직접 호출하고 상태·저장·화면 구성이 한 파일에 모여 있어, 저장소와 인증·네트워크 처리의 경계를 추가해야 한다.

## 3. Capacitor 호환성 판정

### 3.1 현재 코드의 판정

| 현재 위치·기능                                   | 판정                              | 근거와 후속 조치                                                                                                                              |
| ------------------------------------------------ | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/page.tsx`의 async Server Component          | 빌드 시 실행 가능                 | 현재는 요청·사용자 정보 없이 샘플 목록만 읽는다. Server Component 자체가 정적 내보내기와 충돌하는 것은 아니다.[1]                             |
| `repository.ts`의 샘플 목록                      | 재사용 가능                       | 정적 데이터를 복제하므로 서버 상주가 필요 없다. 향후 여기에 사용자별 DB 조회를 추가하면 앱 실행 시 최신 데이터가 로드되는 것은 아님           |
| Client Component와 SVG                           | 재사용 가능                       | 브라우저에서 실행되는 React DOM 코드. 네이티브 API는 별도 어댑터에서 호출                                                                     |
| localStorage 훅                                  | 실행 가능하나 저장 전략 보완 필요 | effect 안에서 접근해 빌드 시 `window` 오류를 피한다. OS 정리·앱 삭제·origin 변경·계정 전환에 대응하는 영속 저장 수단은 별도 설계              |
| layout의 metadata·viewport                       | 정적 출력 가능                    | 모바일 status bar, 상단 inset, `viewport-fit`, 키보드 동작은 실기기 확인 필요                                                                 |
| CSS safe-area, `100dvh`, dialog, backdrop-filter | WebView 실증 필요                 | 하단 inset과 모션 감소 처리는 이미 있다. WKWebView의 다이얼로그·스크롤 잠금과 Android edge-to-edge는 Chromium 에뮬레이션만으로 검증할 수 없음 |
| `supabase/browser.ts`                            | 브라우저 SDK는 활용 가능          | 현재 미호출. 네이티브 세션 저장·OAuth 복귀·앱 재개 시 갱신 처리는 추가 필요                                                                   |
| Next.js 설정·산출물                              | 현재 그대로는 패키징 불가         | 정적 내보내기 설정과 `out` 산출물이 없으며 Capacitor 설정도 없음                                                                              |

현재 소스에는 Route Handler/API Route, Server Action, 요청 시점의 `cookies()`·`headers()`, Proxy/Middleware, ISR, `next/image` 기본 최적화, 동적 상세 라우트가 없다. 따라서 **현재 발견한 주요 간격은 모바일 빌드·런타임 경계가 아직 없다는 점**이다. 사용하지 않는 서버 기능을 제거하거나 전체 페이지를 Client Component로 바꿀 필요는 없다.

### 3.2 향후 공유 화면에 넣으면 호환되지 않거나 분리가 필요한 Next.js 기능

| 기능                                                    | Capacitor의 로컬 정적 번들에서의 제약                     | 설계 방향                                                                                                         |
| ------------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 요청별 SSR, 사용자별 Server Component 데이터            | 기기 안에 Next.js 서버가 없음                             | 웹에서만 사용하고 모바일은 인증 후 HTTPS API로 조회                                                               |
| Server Actions                                          | 서버 호출 대상과 런타임이 필요, 정적 export 미지원        | 공유 UI의 변경 작업은 명시적 HTTP API 계약 사용                                                                   |
| 동적인 Route Handler, API Routes, POST/PUT/PATCH/DELETE | 앱 번들 안에서 서버로 실행 불가                           | Vercel에만 배포. 빌드 시 파일을 만드는 정적인 GET 응답과 구분                                                     |
| `cookies()`, 요청 헤더, 서버 세션, Proxy/Middleware     | 로컬 웹 자산 요청에는 해당 서버 계층이 없음               | 웹 전용 진입점·인증 처리와 모바일 세션 어댑터 분리                                                                |
| ISR·요청에 따른 재검증                                  | 설치된 정적 파일이 서버 캐시처럼 갱신되지 않음            | API 데이터 갱신과 캐시 만료로 대체, UI 자산은 앱 릴리스로 갱신                                                    |
| 서버 rewrites·redirects·headers                         | Next.js 서버 설정이 기기 WebView에 적용되지 않음          | API 주소·링크 변환은 클라이언트 설정, 보안 헤더는 실제 API 서버와 네이티브 설정에서 처리                          |
| `next/image` 기본 이미지 최적화                         | 로컬에 `/_next/image` 서버가 없음                         | 도입 시 공개 이미지 CDN/검증된 loader 또는 모바일 unoptimized 옵션 검토. 현재 SVG에는 변경 불필요                 |
| 빌드 시 모르는 `[id]` 경로                              | `generateStaticParams()`로 만들지 않은 페이지 파일이 없음 | 모바일은 정적 상세 진입점과 쿼리 ID를 사용하고 API로 조회                                                         |
| `NEXT_PUBLIC_*` 값                                      | 모바일 빌드 시 JS에 고정됨                                | 앱용 API origin·공개 Supabase 설정을 빌드 환경별 관리. Vercel 런타임 값 변경이 설치된 앱에 자동 반영되지 않음.[2] |

`next export` 명령을 도입하는 방식은 사용하지 않는다. 현재 Next.js에서는 모바일 전용 설정의 `output: 'export'`와 `next build`로 자산을 생성한다.[1]

## 4. 웹·모바일·서버 API 분리 설계

### 4.1 권장 배치

```mermaid
flowchart TD
    Shared["공유 React UI · TypeScript 도메인 · 계약"] --> WebBuild["기존 루트 Next.js 웹 빌드"]
    Shared --> MobileBuild["모바일 전용 Next.js 정적 빌드"]
    WebBuild --> Web["Vercel 웹 · 필요 시 SSR"]
    MobileBuild --> Native["Capacitor Android/iOS · 로컬 out 자산"]
    Web -->|"HTTPS · 사용자 JWT"| API["Vercel /api/v1 · 서버 전용 코드"]
    Native -->|"HTTPS · 사용자 JWT"| API
    Web --> Auth["Supabase Auth"]
    Native --> Auth
    API --> DB["Supabase DB · 사용자별 RLS"]
    API -. "향후 서버에서만 연결" .-> AI["AI 공급자"]
```

- **웹:** 현재 루트 프로젝트의 빌드 명령과 Vercel 진입점을 유지한다. SEO·공개 상세 페이지·필요한 SSR은 계속 웹에서 사용할 수 있다.
- **모바일:** 모바일 전용 라우트 트리만 정적 빌드하고 Capacitor의 `webDir`를 그 앱의 `out`으로 지정한다. `.next`나 웹 서버 코드를 복사하지 않는다.
- **서버:** 향후 루트 `src/app/api/v1/**/route.ts`에 API를 구현한다. 모바일 전용 빌드는 이 경로를 포함하지 않는다. 단순히 같은 라우트 트리 전체에 export 환경 변수만 켜면 동적 API 때문에 빌드가 막힐 수 있다.
- **Supabase:** 초기에는 Auth를 클라이언트에서 사용하고 업무 데이터 CRUD는 공통 Vercel API를 경유하는 방식을 권장한다. API 계약·검증·관측을 한곳에서 유지하기 쉽다. 향후 직접 Supabase CRUD를 허용하려면 RLS와 클라이언트 계약을 별도로 검토한다.

운영 앱이 Vercel 웹 URL을 `server.url`로 직접 로드하도록 구성하지 않는다. Capacitor 공식 문서는 이 설정을 live reload용이며 production 용도가 아니라고 명시한다.[4] 웹 화면의 서버 의존성을 숨기는 해결책으로 사용하지 않고, 배포된 정적 자산과 HTTPS API를 분리한다.

### 4.2 재사용을 위한 목표 폴더 구조

아래는 **향후 구현할 구조**다. 현재 루트 웹앱을 `apps/web`으로 옮기는 작업은 우선 요구하지 않는다.

```text
recipe-app/
├── src/
│   ├── app/                       # 기존 Vercel 웹 진입점 유지
│   │   └── api/v1/                # 미래의 서버 API, 모바일 빌드 제외
│   └── ...                        # 이동 단계에서는 기존 import 호환 유지
├── apps/
│   └── mobile/
│       ├── app/                   # 정적으로 출력 가능한 얇은 라우트 셸
│       ├── next.config.ts         # 모바일에만 output: 'export'
│       ├── capacitor.config.ts    # webDir: 'out', 운영 server.url 없음
│       ├── android/               # 향후 생성할 네이티브 프로젝트
│       └── ios/
├── packages/
│   ├── domain/                    # Recipe·재료 타입, 순수 함수, 테스트
│   ├── contracts/                 # API DTO·오류·런타임 검증 계약
│   ├── ui/                        # 화면·카드·다이얼로그·디자인 스타일
│   ├── application/               # 화면 상태·비동기 로딩·유스케이스
│   ├── data/                      # 공통 HTTP Repository·인증 헤더 처리
│   └── platform/                  # 저장소·세션·링크 인터페이스와 어댑터
├── next.config.ts                 # 기존 웹 빌드 방식 유지
└── package.json / package-lock.json
```

추후 npm workspace를 도입하더라도 Vercel의 프로젝트 Root Directory를 자동으로 바꾸지 않는다. 루트 빌드는 웹만, 모바일 패키지 빌드는 정적 클라이언트만 생성하도록 명령을 분리한다. 서버와 API가 들어 있는 루트 설정에 전역 `output: 'export'`를 적용하지 않는다.

공유 모듈은 한 번에 모두 이동하지 않는다. 먼저 `domain`과 타입·계약을 추출하고, 이후 UI와 상태·어댑터를 순차 분리한다. 기존 경로는 필요하면 re-export로 유지한다. 각 단계에서 웹의 기능과 출력물을 비교한다. 루트 TypeScript·ESLint의 현재 glob이 새 모바일/패키지 파일까지 포함하는 문제, Tailwind의 공유 패키지 스캔 경로, Next.js `transpilePackages`, 중복 React 설치 여부도 함께 처리한다. 웹과 모바일의 React 버전은 맞추고 UI 패키지는 React를 peer dependency로 둔다.

| 기존 코드                                                    | 재사용 방식                   | 필요한 보완                                                                  |
| ------------------------------------------------------------ | ----------------------------- | ---------------------------------------------------------------------------- |
| `features/recipes/types.ts`, `domain.ts`, `pantry/domain.ts` | 공통 domain/계약으로 추출     | 기존 검색·추천·입력 검증과 테스트 유지                                       |
| 샘플 데이터·Repository                                       | 데모·테스트용 구현으로 유지   | 운영용 HTTP Repository를 별도로 구현, 실제 데이터로 전환할 때 샘플 모드 명시 |
| `RecipeApp`, 카드·상세, SVG, CSS                             | React DOM UI로 공유           | 데이터 로딩·인증·저장 구현은 주입하고 컴포넌트별 책임 분리                   |
| `useLocalStorage`                                            | 웹 어댑터로 유지              | 비동기 저장소 포트와 초기 복원 상태, 네이티브 구현 추가                      |
| `supabase/browser.ts`                                        | 클라이언트 팩토리 기반 활용   | 세션 저장·PKCE·redirect 설정을 플랫폼별로 구성                               |
| `app/page.tsx`, metadata                                     | 플랫폼별 얇은 셸              | 웹 서버 렌더와 모바일 클라이언트 부트스트랩은 별도                           |
| 단위·E2E 테스트                                              | 공통 로직과 웹 회귀 검사 유지 | 모바일 정적 산출물·WKWebView·네이티브 브리지 검사는 별도 추가                |

핵심 의존 방향은 `UI/application → domain·contracts·ports`다. HTTP·저장소 어댑터가 해당 포트를 구현한다. 서버용 Supabase 권한·AI 키·Node.js 모듈이 공유 UI로 import되지 않도록 서버 전용 모듈 경계를 둔다. Capacitor 플러그인은 웹 SSR에서 바로 실행하지 않고 네이티브 부트스트랩 이후 필요한 구현만 로드한다.

### 4.3 API 계약 제안

| 미래 API                                                   | 역할                              | 접근·제약                                                      |
| ---------------------------------------------------------- | --------------------------------- | -------------------------------------------------------------- |
| `GET /api/v1/recipes?query=&category=&cursor=&limit=`      | 목록·검색·페이지 처리             | 공개 레시피만 익명 조회 허용 검토, limit 상한 적용             |
| `GET /api/v1/recipes/{id}`                                 | 새로 추가된 레시피도 ID로 조회    | 공개 여부·소유권 검증, 없는 ID는 404                           |
| `GET /api/v1/pantry`                                       | 사용자 냉장고 목록                | 인증 필수, 클라이언트가 보낸 user ID를 신뢰하지 않음           |
| `POST /api/v1/pantry`, `PATCH/DELETE /api/v1/pantry/{id}`  | 재료 추가·수량·유통기한·삭제      | 소유권·중복·단위·버전 검증. 기존 이름 기반 동작은 전환 시 유지 |
| `GET /api/v1/saved`, `PUT/DELETE /api/v1/saved/{recipeId}` | 저장 목록과 저장·해제             | 사용자별 RLS, 같은 요청 반복 시 결과가 안정적인 설계           |
| `POST /api/v1/recommendations`                             | 우선 기존 규칙 추천, 향후 AI 확장 | 인증·입력 상한·사용량 제한. AI 호출은 별도 구현 시점에만 도입  |

DTO, 페이지 토큰, `INVALID_INPUT / UNAUTHORIZED / FORBIDDEN / NOT_FOUND / CONFLICT / RATE_LIMITED` 등 오류 코드와 HTTP 상태를 공통 계약으로 정의한다. 에러 응답에는 추적 ID를 넣되 내부 SQL·토큰·비밀 키를 노출하지 않는다. 모바일 앱은 서버보다 늦게 업데이트되므로 `/v1`은 추가적인 필드 확장을 우선하고 구버전 앱 호환 기간을 둔다.

웹의 API base는 같은 origin의 `/api/v1`, 모바일은 별도의 공개 빌드 설정인 `NEXT_PUBLIC_API_BASE_URL`에 담긴 안정적인 HTTPS 운영 주소를 사용한다. 구체적인 도메인은 현재 운영 설정 확인 후 정하며 PR 미리보기 URL을 출시 앱에 고정하지 않는다. 공개 API 주소는 비밀이 아니지만 AI 키·Supabase secret/service_role 키는 앱 번들에 넣지 않는다.

사용자 데이터 응답은 `private, no-store` 등으로 공용 캐시를 피한다. 공개 레시피 캐시와 사용자 냉장고·저장 목록 캐시를 구분한다. AI 응답 시간이 함수 실행 한도를 넘는 경우에는 이후 작업 큐·작업 ID 방식으로 분리하며, 초기 CRUD를 위해 새 서버 서비스를 추가하지 않는다.

### 4.4 인증·권한·CORS

권장 기본 API 인증은 웹·모바일 모두 Supabase 사용자 access token을 `Authorization: Bearer ...`로 보내는 방식이다. 서버는 `supabase.auth.getClaims()` 등 공식 검증 수단으로 서명·만료·발급자 및 필요한 claim을 검증하고, 확인된 사용자 권한으로 Supabase에 접근한다.[9] 일반 사용자 CRUD에는 공개 키와 사용자 JWT를 사용해 RLS가 작동하도록 한다. service_role로 모든 요청을 우회 처리한 뒤 UI에서만 사용자 구분을 하는 설계는 피한다.[10]

웹에서 향후 SSR 쿠키 세션을 사용한다면 그 처리는 웹 전용 셸에 둔다. 모바일 인증을 Vercel 도메인의 브라우저 쿠키 공유나 WebView의 제3자 쿠키 동작에 의존시키지 않는다. 쿠키 기반 변경 API를 추가하는 경우에는 그 경로의 CSRF·SameSite 정책을 별도로 설계한다.

CORS는 다음 원칙을 적용한다.

- 실제 Capacitor 버전·설정으로 관찰한 origin을 allowlist로 관리한다. 기본값의 예는 iOS `capacitor://localhost`, Android `https://localhost`이며 실제 기기에서 확인한다.[4]
- 운영 웹 origin과 명시적으로 승인한 개발 origin만 허용한다. 임의의 `*.vercel.app`, `Origin: null`, 모든 origin을 허용하는 방식으로 해결하지 않는다.
- `OPTIONS` preflight는 토큰 없이 처리하고 필요한 메서드 및 `Authorization`, `Content-Type` 등 실제 요청 헤더만 허용한다. origin에 따라 응답이 달라지면 `Vary: Origin`을 사용한다.
- origin 허용은 인증 수단이 아니다. 브라우저 밖에서는 origin을 위조할 수 있으므로 JWT·소유권·RLS 검증을 항상 적용한다.
- Supabase의 로그인 redirect allowlist와 Vercel API의 CORS allowlist는 서로 다른 설정으로 관리한다.

OAuth는 외부 인증 브라우저와 PKCE, 앱으로 돌아오는 링크를 조합한다. 모바일 클라이언트에서 flow를 시작하고 verifier를 보관한 뒤, 복귀 URL의 code를 **같은 클라이언트의 저장소**를 사용하는 `exchangeCodeForSession`으로 교환한다. 브라우저에서 만든 verifier가 별도 앱 저장소로 자동 전달된다고 가정하지 않는다.[8] 콜백 scheme·host·path와 취소·중복 복귀를 검증하고 code·토큰을 로그로 남기지 않는다. 사용자 액세스/리프레시 토큰은 검토된 Keychain/Keystore 기반 어댑터로 저장하고, 앱 재개 시 갱신·로그아웃·만료 상태를 처리한다.

### 4.5 저장소·오프라인·링크와 탐색

- **일반 상태:** 웹은 기존 localStorage 동작을 유지하고, 네이티브의 작은 비밀이 아닌 설정·데이터에는 Preferences를 검토한다. Preferences는 암호화된 토큰 저장소나 데이터베이스가 아니다. 데이터가 커지거나 검색·변경 큐가 필요하면 별도 SQLite 구현을 검토한다.[5]
- **이관:** 현재 `hankki:pantry:v1`, `hankki:saved:v1`과 웹 동작은 유지한다. 네이티브 origin과 웹 origin의 저장소는 자동 공유되지 않는다. 로그인 기반 동기화를 제공하고 기존 익명 데이터의 합치기는 사용자 선택·중복 제거·반복 요청 처리 규칙을 둔다. 계정 전환·로그아웃 시 다른 사용자 캐시가 노출되지 않게 한다.
- **비동기 초기화:** 저장소 포트를 Promise 기반으로 설계하고 `복원 중/인증 확인 중/조회 중/실패/완료`를 구분한다. 현재 훅의 복원 전 변경 방지 동작을 이어받아 초기값으로 기존 데이터를 덮어쓰지 않는다.
- **오프라인:** 번들에 포함된 화면이 열린다는 것과 API 데이터가 오프라인에서 사용 가능하다는 것은 다르다. 첫 단계는 마지막 정상 조회 캐시를 읽기 전용으로 제공하고 변경은 연결 복구 후 안내한다. 변경 큐는 서버 ID·멱등성 키·충돌 처리·계정별 분리가 준비된 뒤 도입한다.
- **레시피 링크:** 빌드 시 알 수 없는 새 레시피 ID를 지원하려면 모바일의 고정된 `/` 또는 `/recipe` 진입점에 `?id=...`를 전달해 API로 읽는다. 웹은 필요 시 `/recipes/[id]` 서버 페이지를 제공하되 네이티브 링크 수신 시 로컬 정적 경로로 변환한다. 웹 URL을 그대로 앱 내부 경로로 열어 정적 파일 404가 나게 하지 않는다.
- **앱 링크:** iOS Universal Links, Android App Links와 Vercel의 `public/.well-known` association 파일을 향후 준비한다. 서명 인증서·앱 ID를 연결하고 웹 fallback을 유지한다. `appUrlOpen`뿐 아니라 cold start의 launch URL도 처리하며, 초기화 전 링크는 대기시킨다.[6]
- **뒤로가기:** 현재 탭 이동은 history를 만들지 않는다. Android에서는 상세 다이얼로그 닫기 → 화면/히스토리 복귀 → 루트 종료 정책 순서를 정의한다. iOS의 제스처·모달 닫기와도 일관되게 검증한다. 기존 웹 탐색 동작을 먼저 회귀 검사한다.

## 5. Vercel 배포를 유지하는 적용 원칙

1. 이번 PR에는 이 Markdown 파일만 추가한다. `src/`, 루트 빌드 명령, `next.config.ts`, 패키지·잠금 파일, CI, Vercel 설정은 수정하지 않는다.
2. 구현 전에 Vercel 콘솔의 실제 Production Branch·Root Directory·환경 변수·정상 URL·현재 성공 배포를 확인해 기록한다. GitHub 기본 브랜치가 `main`이라는 사실만으로 Vercel Production Branch도 같다고 단정하지 않는다.
3. 향후에도 웹 빌드와 모바일 export 명령·출력 디렉터리를 분리한다. 웹의 정상 Next.js 서버 산출물과 모바일의 `out`을 서로 덮어쓰지 않는다.
4. 구현 PR별로 웹 빌드·E2E와 Vercel 미리보기의 실제 화면을 확인하고, 기존 운영 설정을 유지한 상태에서 검토·병합한다. 이 문서 PR의 push로 기존 연동의 preview/CI가 실행될 수 있지만 별도 배포 호출이나 설정 변경은 하지 않는다.
5. 서버 API 변경은 먼저 구버전 클라이언트와 호환되게 배포한다. 웹 배포를 되돌려도 이미 설치된 앱은 남으므로 API 호환성·DB 마이그레이션의 되돌리기 방안을 함께 관리한다.

## 6. 출시까지의 단계별 구현 계획

| 단계                       | 향후 작업                                                                                                | 완료 판단 기준                                                                         |
| -------------------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| 0. 설계 검토·기준선 확보   | 이 문서 PR 검토, 운영 Vercel 설정·URL·웹 화면·기능 기준선 기록, Android/iOS 지원 버전과 앱 ID 결정       | 기존 기능 목록과 운영 기준선, 개발·스테이징·운영 구분이 명확함                         |
| 1. 정적 클라이언트 실증    | 별도 모바일 타깃에서 현재 샘플 화면 정적 빌드, 서버 import 경계·공유 CSS·정적 경로 확인                  | `out/index.html`과 로컬 자산만으로 UI 사용 가능, 서버 기능 제외, 웹 빌드·미리보기 유지 |
| 2. 공통 코드 경계 정리     | 타입·도메인·UI·상태·저장소/네트워크 포트를 순차 추출, 기존 경로 호환 유지                                | 기존 단위 테스트와 웹 E2E 통과, 웹·모바일이 같은 구현을 사용함                         |
| 3. Supabase와 Vercel API   | 스키마·마이그레이션·사용자 인증·RLS·API v1·실제 Repository·데이터 이관 구현                              | 비로그인/타인 데이터 접근 차단 테스트, 웹·모바일 동일 계약, 오류·로딩 상태 확인        |
| 4. Capacitor 도입          | 이때 처음 Core/CLI/Android/iOS 버전 고정·설치, 모바일 앱에 네이티브 프로젝트 생성, webDir·sync·빌드 분리 | Android debug와 iOS simulator에서 번들 실행, 운영 server.url 없음, 웹에 영향 없음      |
| 5. 네이티브 연동           | 안전한 세션 저장, PKCE·링크·cold start·뒤로가기·앱 재개, 캐시·기기 inset·키보드 처리                     | 실제 Android와 iPhone에서 로그인·새 레시피 링크·재실행·오프라인·로그아웃 검증          |
| 6. 품질·보안·릴리스 자동화 | 정적 산출물 검사, API/RLS 통합 테스트, 실기기 회귀, 성능·접근성, 플랫폼별 서명 빌드                      | 실패 시 릴리스 차단, 민감 정보 미포함, 기존 API 버전 호환, 서명 산출물 재현 가능       |
| 7. 스토어 사전 배포        | Android 내부/비공개 테스트와 TestFlight, 아이콘·스크린샷·개인정보·삭제 기능·검토 계정·서명 준비          | 스토어별 최신 제출 요건과 테스트 계정 요구 충족, 실제 설치·업데이트·데이터 유지 확인   |
| 8. 정식 출시·운영          | 검토 후 단계적 출시, API 지연·오류·세션 만료 관측, 구버전 지원·롤백 훈련                                 | 웹 운영 유지, 신규/기존 앱 모두 정상 동작, 장애 대응 경로 확보                         |

단계 1~3은 현재 Cloud에서 진행할 수 있다. Android 네이티브 빌드에는 선택한 Capacitor 버전과 맞는 JDK·SDK·Gradle이 필요하다. iOS 빌드·시뮬레이터·서명에는 macOS와 Xcode가 필요하므로 Linux Codex Cloud만으로 완료할 수 없다. 별도 Mac 또는 macOS CI 실행 환경을 준비해야 한다.[7] 이 분석 작업에서 개발자 계정 가입이나 유료 빌드 서비스 연결은 수행하지 않는다.

확인한 Capacitor 문서는 v8 기준이며 Node.js 22 이상, Xcode 26.0 이상, Android Studio 2025.2.1 이상을 안내한다.[7] 현재 Node.js 24는 이 범위에 들어가지만 도입 시점의 최신 지원 버전과 플러그인 호환성을 다시 확인해 고정한다. Google Play의 현재 일반 모바일 신규 앱 제출 기준은 Android 16/API 36 이상이다.[12] 이 기준은 `minSdkVersion`과 다르며, 실제 출시일의 target API·Xcode/SDK·개발자 계정별 테스트 요구를 다시 확인해야 한다.

## 7. 예상 문제와 대응

| 문제·발생 조건                                    | 영향                                                 | 대응·검증                                                                                                                        |
| ------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 루트 앱 전체에 export 설정 적용                   | Vercel 서버 기능 또는 동적 API 빌드 실패             | 모바일 전용 라우트 트리·빌드 타깃 분리, 웹은 일반 Next.js 빌드 유지                                                              |
| 서버에서 가져온 레시피가 앱 빌드에 고정됨         | 새 데이터·개인 데이터 갱신 불가, 개인 정보 포함 가능 | 공개 초기 데이터만 정적 포함, 사용자 데이터는 로그인 후 API 조회                                                                 |
| 상대 `/api` 또는 Vercel preview URL을 앱에서 사용 | 기기 localhost로 잘못 요청하거나 preview 만료로 실패 | 운영 HTTPS API base를 빌드 시 고정, 스테이징과 구분해 테스트                                                                     |
| WebView origin·preflight 처리 누락                | 브라우저에서는 되지만 앱 API 호출 실패               | 실제 origin 관찰, allowlist·OPTIONS·Authorization 허용 검증                                                                      |
| OAuth 콜백·PKCE verifier·세션 저장 불일치         | 로그인 실패, 재실행 시 로그아웃                      | 네이티브 인증 어댑터, 동일 클라이언트 code 교환, cold/warm start·취소·만료 검증                                                  |
| localStorage를 영구 저장 또는 토큰 금고로 취급    | 데이터 유실·세션 노출·사용자 캐시 혼합               | 일반 상태와 비밀 저장 분리, 서버 동기화·계정별 캐시·검증된 보안 저장                                                             |
| 새로운 동적 상세 경로를 정적으로 만들지 않음      | 새 레시피 링크에서 404                               | 고정된 모바일 진입점 + ID 조회, 웹 링크를 로컬 경로로 변환                                                                       |
| 같은 API가 사용자 데이터를 공용 캐시              | 다른 사용자 데이터 노출                              | 응답 캐시 정책·토큰·RLS·사용자별 키 검증                                                                                         |
| WKWebView/Android의 inset·키보드·뒤로가기 차이    | 입력창·하단 메뉴 가림, 모달에서 앱 종료              | status bar·edge-to-edge·viewport·Keyboard/App 어댑터와 실기기 테스트                                                             |
| 공유 패키지 이동 후 CSS 누락·중복 React           | 스타일 손실·invalid hook 오류                        | Tailwind 소스 범위·workspace 의존성·peer dependency·서버 경계 검사                                                               |
| 앱 구버전과 API·DB 동시 변경                      | 웹은 정상이나 설치된 앱에서 장애                     | API 버전·호환 기간·추가 우선 스키마 변경, 점진적 전환                                                                            |
| 릴리스 자산·외부 URL을 과도하게 허용              | XSS·임의 탐색을 통한 네이티브 권한 오용              | HTTPS·탐색 제한·외부 링크 분리·필요 권한만 허용, API 키와 토큰 로그 검사                                                         |
| 단순 웹 포장 수준으로 출시                        | App Store 최소 기능성 심사 위험                      | 오프라인 레시피·냉장고 이용 등 제품 가치와 완성도를 확보하고 실제 사용 흐름을 검증. 플러그인 수가 심사 통과를 보장하지 않음.[11] |
| 저장소 플러그인·회원 기능의 제출 요건 누락        | 심사 반려                                            | Privacy Manifest·개인정보 처리방침·데이터 공개 항목·계정 삭제·필요한 로그인 동등 옵션 검토.[5][11]                               |
| macOS·인증서·서명 키 준비 지연                    | iOS 빌드와 양 플랫폼 제출 지연                       | 네이티브 도입 전에 담당 계정·실행 환경·키 백업·권한·갱신 절차 확보                                                               |

회원가입을 제공하면 앱 내 계정 삭제와 관련 서버 데이터 정리도 출시 범위에 포함한다. 소셜 로그인을 추가하면 Apple의 Login Services 요건과 예외를 검토한다.[11] Google Play Data safety 및 Apple 개인정보 항목은 실제 사용하는 Supabase·분석·오류 수집·AI 기능을 기준으로 작성한다. 출시 단계의 계정·서명·스토어 정책 확인을 지금 서비스를 연결해야 한다는 의미로 해석하지 않는다.

## 8. 구현 단계의 검증 기준

- **웹 회귀:** 현재 검색·필터·상세·저장·재료 추가/삭제·추천·저장소 오류 처리와 반응형 동작을 계속 검증한다. 기존 Vitest 8개와 Chromium E2E 14개가 출발점이며 네이티브 검증을 대신하지 않는다.
- **모바일 산출물:** 정적 export 성공, `index.html`·JS·CSS·이미지 경로, 새 ID 진입, 새로고침·오프라인 시작, 서버/API 코드와 비밀 키 미포함을 확인한다. 정적 자산을 제공하는 테스트 서버로 export 결과를 검사하고 `next start` 검사와 구분한다.
- **서버·데이터:** JWT·RLS·타인 데이터 접근, preflight·허용 origin, 입력 검증·페이지 상한·삭제·동기화·캐시·구버전 계약을 검증한다.
- **실제 기기:** iPhone WKWebView와 Android WebView에서 인증 브라우저 복귀, 재실행·프로세스 종료, 네트워크 전환, 세션 만료, 키보드·safe-area·뒤로가기·스크린리더·성능을 확인한다.
- **운영·릴리스:** 서명된 AAB와 IPA, 앱 업데이트 시 저장값 유지, 설치 앱과 웹의 같은 계정 데이터 동기화, Vercel 웹 유지 및 API 롤백 호환성을 확인한다. UI 자산의 원격 교체/OTA 서비스는 초기 설계에 포함하지 않는다.

이번 문서 PR은 기존 추적 파일의 해시와 Git diff를 비교해 애플리케이션·설정 무변경을 확인하고 Markdown 형식을 검사한다. 실제 export나 Capacitor 빌드가 통과했다고 주장하지 않는다. 기존 CI가 PR 이벤트로 실행되는 경우 그 결과는 별도로 확인한다.

## 9. 공식 자료

아래 자료는 분석 기준일에 읽은 공식 문서다. 특히 스토어 제출 조건과 네이티브 도구 버전은 구현·출시 시점에 다시 확인한다.

1. [Next.js Static Exports: 지원 기능과 제약](https://nextjs.org/docs/app/guides/static-exports)
2. [Next.js Environment Variables: 공개 값의 빌드 시 고정](https://nextjs.org/docs/app/guides/environment-variables)
3. [Capacitor Workflow: 웹 자산 빌드·sync·네이티브 빌드](https://capacitorjs.com/docs/basics/workflow)
4. [Capacitor Configuration: webDir, origin 설정, server.url 제약](https://capacitorjs.com/docs/config)
5. [Capacitor Preferences: 저장 범위와 Apple Privacy Manifest](https://capacitorjs.com/docs/apis/preferences)
6. [Capacitor Deep Links: Universal Links와 App Links](https://capacitorjs.com/docs/guides/deep-links)
7. [Capacitor Environment Setup: Node.js·Android·macOS/Xcode](https://capacitorjs.com/docs/getting-started/environment-setup)
8. [Supabase PKCE Flow](https://supabase.com/docs/guides/auth/sessions/pkce-flow), [Native Mobile Deep Linking](https://supabase.com/docs/guides/auth/native-mobile-deep-linking)
9. [Supabase JWT와 검증](https://supabase.com/docs/guides/auth/jwts)
10. [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
11. [Apple App Review Guidelines: 4.2·4.8·5.1.1](https://developer.apple.com/app-store/review/guidelines/)
12. [Google Play Target API Level Requirements](https://support.google.com/googleplay/android-developer/answer/11926878)
