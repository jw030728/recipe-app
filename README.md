# recipe-app

## 한끼 · recipe-app

내 냉장고 재료로 오늘의 한 끼를 찾는 모바일 중심 반응형 웹앱입니다. Next.js App Router, React, TypeScript, Tailwind CSS를 사용합니다. 레시피는 로컬 샘플 6개를 유지하며, **비로그인 자료는 브라우저에, 로그인한 자료는 Supabase의 본인 계정에 저장**합니다. 계정 저장을 사용하려면 체크인된 SQL을 Supabase에 별도로 적용해야 합니다.

## 현재 구현

- 샘플 레시피 6개, 제목·재료 검색, 종류 필터, 상세 조리 순서
- 레시피별 1·2·4인분 선택과 원본 수량을 보존하는 재료 환산, 수량·단위·손질 표
- 불 조절·출처 참고 시간·완료 상태·주의사항을 구분한 기존 단계 카드
- 조리 자료 링크와 편집한 분량의 범위 표시, 확인되지 않은 시간은 완료 상태 기준으로 안내
- 레시피 저장·해제 및 저장 목록
- 내 냉장고 재료 추가·삭제, 중복·길이·최대 개수 검증
- 재료 입력 아래 로컬 사전 추천, 터치·마우스·방향키·Enter로 선택
- `계란 → 달걀`, `돈육 → 돼지고기` 등 동의어 표준화와 중복 방지, 레시피 검색·비교에 동일 사전 적용
- 보유 재료 일치율에 따른 샘플 추천, 동률이면 출처 참고 시간순(미기재는 뒤)
- 모바일 하단 메뉴, 데스크톱 상단 메뉴, 44px 이상 주요 터치 영역
- 키보드 포커스 표시, 본문 바로가기, 접근 가능한 상세 다이얼로그
- 비로그인 localStorage 저장 유지, 저장소 차단 시 방문 중 메모리에서 동작
- Supabase 이메일 가입·로그인·이메일 인증/재발송·비밀번호 재설정·로그아웃, SSR 쿠키 세션
- 로그인 계정별 프로필·냉장고·저장 레시피, DB 소유자 RLS
- 동의 후 브라우저 자료 병합·원본 백업, 트랜잭션과 완료 기록으로 재시도·중복 방지
- 국가별 요리·숙련도·선호 음식·기피 재료·선택적 알레르기 5단계 온보딩, 건너뛰기와 계정별 수정·삭제
- 상단 계정 링크에 프로필 표시 이름 반영, 누락 시 `내 계정` 표시

레시피 추천은 AI가 아닌 표준 재료 이름 일치 비교입니다. 로컬 사전 36개 식재료의 표준 명칭·동의어를 관리하며, 수량·유통기한은 아직 관리하지 않습니다. 사전에 없는 재료도 직접 추가할 수 있습니다. 초기 재료 3개는 비로그인 데모용이며 계정에 자동 복사하지 않습니다. 로그인 자료는 공용 localStorage에 쓰지 않습니다. AI API·결제·유료 SMTP·네이티브 앱·식단 계획·레시피 작성 UI는 이번 단계에서 연결하거나 구현하지 않았습니다. 가구원 수나 사용자 계정의 기본 인분은 수집하지 않습니다.

**원격 SQL 적용과 실제 로그인/RLS 확인은 코드 빌드와 별도입니다.** 기존 [인증·DB 안내](docs/supabase-auth-and-user-data.md)와 신규 [온보딩·인분 조절 안내](docs/onboarding-and-servings.md)를 참고하세요. 이번 작업은 신규 SQL을 원격에 자동 적용하지 않습니다.

원본 재료는 각 레시피의 `base_servings` 기준이며, 상세 화면에서 선택한 1·2·4인분에 맞춰 표시 수량만 환산합니다. 선택값은 계정이나 브라우저 저장소에 남기지 않습니다. 누락·잘못된 기준 인분은 1로 처리하고, 3 등 다른 양수 기준은 보존하면서 초기 선택을 1로 합니다. 조리 단계·불 세기·시간은 자동으로 바꾸지 않습니다. Maangchi·Barilla·Good Food 등 원문 자료를 바탕으로 편집했으며 직접 조리해 실측 검증한 조합은 아닙니다. 출처의 총 참고 시간은 준비·추가 과정의 포함 범위와 함께 표시하고, 단계 시간 미기재 시 임의의 숫자를 만들지 않습니다. 자세한 계량 근거와 Supabase용 데이터 대응은 [조리 자료 문서](docs/recipe-content-sources.md)를 참고하세요.

## 개발 환경과 실행

- Node.js 24 LTS 권장 (`.nvmrc`), 지원 범위 `>=22.12.0 <25`
- npm 사용, `package-lock.json`으로 의존성 버전 고정
- Next.js 16.4.6, React 19.3.1, Tailwind CSS 4

ESLint는 현재 Next.js 설정에 포함된 플러그인들의 peer dependency 호환 범위에 맞춰 9.x를 사용합니다. 플러그인들이 ESLint 10을 지원하면 함께 올려야 합니다. 설치 시 ESLint 9 지원 종료 안내가 표시될 수 있습니다.

```bash
# 프로젝트 루트에서 실행
nvm use  # nvm을 사용하는 경우
npm ci
npm run dev
```

기본 주소는 `http://localhost:3000`입니다. 샘플 모드에는 환경 변수나 API 키가 필요하지 않습니다. Codex Cloud에서는 실행 환경이 제공하는 포트 미리보기/전달 주소로 접속합니다. 휴대폰에서 `localhost`는 휴대폰 자신을 가리키므로, 외부에서 접근 가능한 개발 서버 주소를 사용해야 합니다.

Cloud에서 기본 npm 캐시 경로에 쓸 수 없다면 홈 디렉터리나 권한 설정을 바꾸지 말고 작업 공간의 캐시를 사용하세요.

```bash
npm --cache /workspace/work/npm-cache ci
```

선택적 환경 변수 템플릿:

```bash
cp .env.example .env.local
```

`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`에 본인 프로젝트의 공개 값을 설정하면 `npm run check:supabase`로 실제 API 응답을 검사할 수 있습니다. Vercel 변수는 Codex/로컬에 자동 전달되지 않습니다. 레시피는 로컬 카탈로그를 유지하고 로그인 사용자 자료만 DB에 연결합니다. 클라이언트는 호출 시 설정 오류를 명확히 안내합니다. 일반 인증·DB 요청은 Publishable key와 RLS를 사용합니다. 공개 사진 프록시에만 서버 전용 Secret key가 필요하며 브라우저에는 노출하지 않습니다. service_role key와 DB 비밀번호는 사용하지 않습니다. `.env.local`은 Git에서 제외됩니다. [브라우저·서버 구분, 연결 검사와 인증·SQL 설정](supabase/README.md)를 참고하세요.

프로덕션 실행:

```bash
npm run build
npm run start
```

## 폴더 구조

```text
recipe-app/
├── .github/workflows/ci.yml     # 린트·타입·단위 테스트·빌드·E2E
├── docs/architecture.md        # 계층별 책임과 모바일 확장 방향
├── src/
│   ├── proxy.ts                # 쿠키 세션 갱신과 private/no-store 응답
│   ├── app/                    # /auth, /account, /onboarding, /api/user-data, 기존 홈
│   │   ├── page.tsx            # Repository를 통해 샘플 레시피 로드
│   │   ├── layout.tsx
│   │   └── globals.css
│   ├── components/             # 기존 화면·SVG, 인증 폼·계정·자료 이전 UI
│   │   ├── ingredient-autocomplete.tsx # 접근 가능한 식재료 추천 입력창
│   │   ├── recipe-detail-dialog.tsx # 정량 재료 표·단계별 조리 안내·출처
│   │   ├── recipe-app.tsx      # 탐색·내 냉장고·저장 화면 및 상세
│   │   └── dish-illustration.tsx
│   ├── features/
│   │   ├── auth/               # 인증 입력·오류·허용 리다이렉트
│   │   ├── account/            # 사용자 Repository·요청 계약·브라우저 이전
│   │   ├── preferences/        # 온보딩 선택지·검증·표준화·사용자별 저장
│   │   ├── ingredients/        # 로컬 사전·타입·순수 검색/표준화·Repository
│   │   ├── recipes/
│   │   │   ├── types.ts        # Recipe, RecipeRepository 계약
│   │   │   ├── presentation.ts # 수량·시간 표시, 추천에 사용하는 재료명
│   │   │   ├── servings.ts     # 기준 인분·초기 선택·표시 수량 환산
│   │   │   ├── measurement.ts  # 분수·컵 용량·mL·오차 정책: 표시 전용 순수 함수
│   │   │   ├── domain.ts       # 검색·재료 비교·추천: 순수 TypeScript
│   │   │   ├── repository.ts   # 현재 샘플 데이터 구현
│   │   │   └── data/recipes.ts
│   │   └── pantry/domain.ts    # 재료 입력 검증과 초기 데모 재료
│   └── lib/
│       ├── use-local-storage.ts
│       └── supabase/           # 환경 검증·브라우저/서버 클라이언트·연결 검사
├── scripts/check-supabase.mjs  # 읽기 전용 원격 연결 검사 CLI
├── supabase/
│   ├── migrations/            # 운영에 별도 적용할 SQL
│   ├── tests/                 # 일회용 PostgreSQL RLS 검사 전용 SQL
│   ├── verify-user-data.sql   # 기존 사용자 저장 구조 점검
│   └── verify-user-preferences.sql # 신규 설정 구조 점검
├── tests/e2e/                  # Playwright 모바일·데스크톱 흐름 검증
├── .env.example
├── .nvmrc
├── package.json
└── package-lock.json
```

레시피 탐색·냉장고·저장은 `/` 안에서 상태로 전환하고, 인증은 `/auth`, 계정은 `/account`, 신규 온보딩은 `/onboarding`, 설정 편집은 `/account/preferences`를 사용합니다. 기능이 커지면 `app/recipes/[id]`, `app/pantry`, `app/saved`로 분리해 직접 링크와 뒤로가기를 지원할 예정입니다. 비즈니스 타입과 순수 함수는 DOM·React·Next.js에 의존하지 않으므로 향후 공용 패키지로 추출할 수 있습니다. 지금 단계에서는 웹앱 하나만 유지하며 불필요한 모노레포 설정은 추가하지 않았습니다.

## 검사와 테스트

```bash
npm run lint       # ESLint, 경고도 실패 처리
npm run typecheck  # TypeScript strict 검사
npm test           # Vitest 단위 테스트
npm run build      # 실제 프로덕션 빌드
npm run check      # 위 검사들을 순서대로 실행
npm run check:supabase # 공개 환경 변수를 사용한 별도 실제 API 연결 검사
npm run test:db    # Docker의 실제 PostgreSQL로 기존·신규 SQL/RLS/병합 검사
npm run test:auth:e2e # 로컬 HTTP 대역과 실제 SDK·SSR 쿠키·인증·온보딩 검사
npm run format     # Prettier로 코드 정리
npm run format:check

# E2E: 먼저 프로덕션 빌드 필요
npx playwright install chromium
npm run test:e2e
```

설치된 Chromium을 쓰는 Cloud 환경에서는 별도 브라우저 다운로드 대신 다음 명령을 사용할 수 있습니다.

```bash
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:e2e
```

Playwright는 `npm run start`를 자동 실행합니다. 로컬에서 3000번 포트가 이미 열려 있으면 해당 서버를 재사용하므로 검증할 프로젝트인지 확인하세요. CI에서는 항상 새 서버를 실행합니다. 실패 시 `test-results/`에 추적 정보가 남습니다.

Supabase 단위 테스트는 환경 변수·쿠키·서버 요청 격리, 콜백 목적지 제한, 검증된 사용자 ID, CSRF, 계정 변경·원본 보존·취향 검증과 알레르기 동의를 다룹니다. 인분 단위 테스트는 정상·누락·잘못된 기준, 1·2·4 선택, 정수·소수·범위·정성적 수량과 원본 불변을 검사합니다. `test:db`는 네트워크 격리된 임시 PostgreSQL 컨테이너에서 실제 정책을 실행합니다. `test:auth:e2e`는 로컬 HTTP 대역을 사용하므로 실제 Supabase 이메일 발송·원격 RLS 검증이 아닙니다. 이 명령은 테스트 값으로 `.next`를 빌드하므로 일반 실행 전 `npm run build`를 다시 실행하세요. 상세 실행 조건과 원격 수용 검사는 [인증·DB 문서](docs/supabase-auth-and-user-data.md) 및 [온보딩·인분 문서](docs/onboarding-and-servings.md)를 참고하세요.

기존 기능의 단위 테스트는 검색·한글 정규화·재료 일치율·정렬·입력 검증과 정량·출처·단계 참조·시간 데이터 계약을 다룹니다. E2E는 Chromium의 모바일/데스크톱 프로필에서 검색, 저장 유지, 재료 관리, 추천, 상세 다이얼로그, 6개 레시피 정량·조리 카드·출처, 손상된 저장값과 저장소 차단을 확인합니다. 화면 폭 320·375·430·768·1280px에서 가로 넘침도 검사합니다. iOS Safari와 실제 Android/iPhone 기기 테스트는 별도로 필요합니다.

GitHub Actions 설정은 포함되어 있지만 원격 저장소에 반영하고 실행하기 전에는 CI 성공을 의미하지 않습니다.

인분 계산과 계량 표시를 분리했습니다. 컵 용량 기준을 보존하면서 분수·혼합분수와 작은 부피의 mL를 표시합니다. 원본 수량·조리 단계는 그대로이며 새 SQL이나 패키지는 필요하지 않습니다. [계량 기준·오차 허용 범위·6개 레시피 예시와 확인 방법](docs/kitchen-measurement-display.md)을 참고하세요.

## 다음 개발 단계

1. 온보딩·인분 PR 검토, 신규 설정 SQL 별도 적용, 실제 계정 A/B와 RLS 수용 검사 후 사용자 확인을 받아 병합·배포
2. 온보딩 항목 최종 확정 후 설정 버전·검증·DB 제약을 함께 갱신하고 개인화 활용 범위 설계
3. 냉장고 수량·유통기한과 식단 계획, 레시피·식재료 Repository의 DB 확장
4. 상세 URL·뒤로가기, 실제 기기와 Safari 접근성 검증
5. AI 추천의 서버 API 검증·사용량/비용 제한 설계 후 공급자 연결
6. Capacitor의 웹 번들·서버 API 배포 경계와 모바일 인증 콜백 구현

Next.js의 서버 기능을 그대로 네이티브 앱에 포함할 수 있는 것은 아닙니다. Capacitor는 웹 빌드 방식과 API 분리를 검토해야 하며, Expo/React Native를 선택하면 화면 컴포넌트는 새로 구현하고 타입·도메인 로직·API 계약을 공유합니다.

## 나만의 레시피

로그인 후 계정 화면의 **나만의 레시피 관리**에서 개인 레시피를 작성·수정·삭제합니다. 재료 자동완성, 1·2·4인분과 공통 계량 표시를 재사용하며 사진은 비공개 Storage로 보관합니다. 운영에서는 신규 SQL을 별도로 적용해야 합니다. [구조·마이그레이션·사진 정책·수용 검사](docs/private-recipes.md)를 참고하세요.

## 공개 레시피 공유

PR #10의 화면·RLS·사진 프록시와 수동 운영 적용 순서는 [공개 레시피 공유 안내](docs/public-recipe-sharing.md)를 참고하세요. 신규 SQL 적용과 서버 전용 환경 변수 설정은 배포 전에 필요합니다.

## AI 조리 도우미 체험

레시피 상세 화면의 **AI 조리 도우미**는 로그인 후 사용할 수 있는 규칙 기반 Mock입니다. 외부 AI API·키·과금 없이 동작하며, `COOKING_ASSISTANT_MODE`의 기본값은 `mock`입니다. 신규 SQL은 없습니다. 서버 일일 10회 한도는 아직 적용하지 않았으며, 실제 AI 활성화 전에 공유 DB 사용량 제한을 구현해야 합니다. [기능·권한 경계·테스트·실제 AI 연결 준비](docs/cooking-assistant-mock.md)를 참고하세요.

## 작성 중 임시 초안

나만의 레시피 작성·수정 내용은 계정과 레시피별로 이 기기에 임시 저장하며, 다시 열 때 복구하거나 폐기할 수 있습니다. 사진은 다시 선택해야 합니다. 공용 기기에서는 초안을 폐기해 주세요. [복구 방식·보관 기간·브라우저 이탈 경고 제한](docs/recipe-draft-recovery.md)을 참고하세요.

URL로 외부 레시피를 가져와 검토·편집 후 비공개 보관하는 기능은 [URL 레시피 가져오기 안내](docs/recipe-url-import.md)를 참고하세요. 운영 반영 전 신규 SQL과 실제 사이트 연결 수용 검사가 필요합니다.
