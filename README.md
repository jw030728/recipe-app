# recipe-app

## 한끼 · recipe-app

내 냉장고 재료로 오늘의 한 끼를 찾는 모바일 중심 반응형 웹앱입니다. Next.js App Router, React, TypeScript, Tailwind CSS를 사용합니다. Supabase의 브라우저·서버 클라이언트와 개발용 연결 검사를 제공하며, 현재 화면은 **로컬 샘플 데이터로만 동작**합니다.

## 현재 구현

- 샘플 레시피 6개, 제목·재료 검색, 종류 필터, 상세 조리 순서
- 인분별 재료 수량·단위·손질 표, 불 조절·출처 참고 시간·완료 상태·주의사항을 구분한 단계 카드
- 조리 자료 링크와 편집한 분량의 범위 표시, 확인되지 않은 시간은 완료 상태 기준으로 안내
- 레시피 저장·해제 및 저장 목록
- 내 냉장고 재료 추가·삭제, 중복·길이·최대 개수 검증
- 재료 입력 아래 로컬 사전 추천, 터치·마우스·방향키·Enter로 선택
- `계란 → 달걀`, `돈육 → 돼지고기` 등 동의어 표준화와 중복 방지, 레시피 검색·비교에 동일 사전 적용
- 보유 재료 일치율에 따른 샘플 추천, 동률이면 출처 참고 시간순(미기재는 뒤)
- 모바일 하단 메뉴, 데스크톱 상단 메뉴, 44px 이상 주요 터치 영역
- 키보드 포커스 표시, 본문 바로가기, 접근 가능한 상세 다이얼로그
- 브라우저 localStorage에 저장 목록·재료 유지, 저장소 차단 시 메모리에서 동작

**AI API, 로그인, 결제, 유료 서비스와 화면의 DB 저장은 구현하지 않았습니다.** Supabase는 기본 클라이언트 구성과 읽기 전용 API 연결 검사까지만 제공합니다. 레시피 추천은 AI가 아닌 표준 재료 이름의 일치 비교입니다. 로컬 사전 36개 식재료의 표준 명칭·동의어를 관리하며, 냉장고의 수량·유통기한은 아직 관리하지 않습니다. 사전에 없는 재료도 직접 추가할 수 있습니다. 최초 재료 3개는 데모용이며, 저장 내용은 현재 브라우저에만 유지됩니다. 모바일 네이티브 앱, PWA, 오프라인 캐시는 아직 구현하지 않았습니다.

레시피의 분량은 표시된 전체 인분 기준입니다. Maangchi·Barilla·Good Food 등 원문 자료를 바탕으로 편집했으며 직접 조리해 실측 검증한 조합은 아닙니다. 출처의 총 참고 시간은 준비·추가 과정의 포함 범위와 함께 표시하고, 단계 시간 미기재 시 임의의 숫자를 만들지 않습니다. 자세한 계량 근거와 Supabase용 데이터 대응은 [조리 자료 문서](docs/recipe-content-sources.md)를 참고하세요.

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

`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`에 본인 프로젝트의 공개 값을 설정하면 `npm run check:supabase`로 실제 API 응답을 검사할 수 있습니다. Vercel 변수는 Codex/로컬에 자동 전달되지 않습니다. 화면은 기존 로컬 데이터를 계속 사용하고 클라이언트는 호출 시 설정 오류를 명확히 안내합니다. Secret key, service_role key, DB 비밀번호는 사용하지 않습니다. `.env.local`은 Git에서 제외됩니다. [브라우저·서버 구분, 연결 검사와 인증 준비](supabase/README.md)를 참고하세요.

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
│   ├── app/                    # Next.js 라우트, 메타데이터, 전역 스타일
│   │   ├── page.tsx            # Repository를 통해 샘플 레시피 로드
│   │   ├── layout.tsx
│   │   └── globals.css
│   ├── components/             # React 화면과 SVG 일러스트
│   │   ├── ingredient-autocomplete.tsx # 접근 가능한 식재료 추천 입력창
│   │   ├── recipe-detail-dialog.tsx # 정량 재료 표·단계별 조리 안내·출처
│   │   ├── recipe-app.tsx      # 탐색·내 냉장고·저장 화면 및 상세
│   │   └── dish-illustration.tsx
│   ├── features/
│   │   ├── ingredients/        # 로컬 사전·타입·순수 검색/표준화·Repository
│   │   ├── recipes/
│   │   │   ├── types.ts        # Recipe, RecipeRepository 계약
│   │   │   ├── presentation.ts # 수량·시간 표시, 추천에 사용하는 재료명
│   │   │   ├── domain.ts       # 검색·재료 비교·추천: 순수 TypeScript
│   │   │   ├── repository.ts   # 현재 샘플 데이터 구현
│   │   │   └── data/recipes.ts
│   │   └── pantry/domain.ts    # 재료 입력 검증과 초기 데모 재료
│   └── lib/
│       ├── use-local-storage.ts
│       └── supabase/           # 환경 검증·브라우저/서버 클라이언트·연결 검사
├── scripts/check-supabase.mjs  # 읽기 전용 원격 연결 검사 CLI
├── supabase/README.md          # 환경 설정·검사 범위·다음 인증 단계
├── tests/e2e/                  # Playwright 모바일·데스크톱 흐름 검증
├── .env.example
├── .nvmrc
├── package.json
└── package-lock.json
```

현재 URL은 `/` 하나이며 하위 화면은 클라이언트 상태로 전환합니다. 기능이 커지면 `app/recipes/[id]`, `app/pantry`, `app/saved`로 분리해 직접 링크와 뒤로가기를 지원할 예정입니다. 비즈니스 타입과 순수 함수는 DOM·React·Next.js에 의존하지 않으므로 향후 공용 패키지로 추출할 수 있습니다. 지금 단계에서는 웹앱 하나만 유지하며 불필요한 모노레포 설정은 추가하지 않았습니다.

## 검사와 테스트

```bash
npm run lint       # ESLint, 경고도 실패 처리
npm run typecheck  # TypeScript strict 검사
npm test           # Vitest 단위 테스트
npm run build      # 실제 프로덕션 빌드
npm run check      # 위 검사들을 순서대로 실행
npm run check:supabase # 공개 환경 변수를 사용한 별도 실제 API 연결 검사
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

Supabase 단위 테스트는 환경 변수 누락·잘못된 키 거부·서버 요청 격리와 연결 검사 응답·실패 처리를 다룹니다. 원격 연결 검사는 별도 명령으로 실행하며 빌드 성공과 구분합니다.

기존 기능의 단위 테스트는 검색·한글 정규화·재료 일치율·정렬·입력 검증과 정량·출처·단계 참조·시간 데이터 계약을 다룹니다. E2E는 Chromium의 모바일/데스크톱 프로필에서 검색, 저장 유지, 재료 관리, 추천, 상세 다이얼로그, 6개 레시피 정량·조리 카드·출처, 손상된 저장값과 저장소 차단을 확인합니다. 화면 폭 320·375·430·768·1280px에서 가로 넘침도 검사합니다. iOS Safari와 실제 Android/iPhone 기기 테스트는 별도로 필요합니다.

GitHub Actions 설정은 포함되어 있지만 원격 저장소에 반영하고 실행하기 전에는 CI 성공을 의미하지 않습니다.

## 다음 개발 단계

1. Supabase 기본 연결 PR 검토·병합, GitHub Actions와 Vercel 배포 확인
2. 회원가입·로그인, 쿠키 세션, 사용자 데이터 스키마·마이그레이션·RLS 정책과 테스트 설계 후 개인 맞춤 설정 구현
3. 레시피·재료 CRUD와 사용자별 저장 목록 연동, 수량·유통기한, 식재료 사전의 Supabase Repository 연동
4. 상세 라우트 분리, 오류·로딩 화면, 실제 기기와 Safari 접근성 검증
5. AI 추천 인터페이스 설계 후 서버 전용 API 구현, 입력 검증·사용량 제한·비용 제한 적용
6. PWA 또는 Capacitor/Expo 방식을 요구사항에 맞게 선택하고 공용 도메인 패키지 추출

Next.js의 서버 기능을 그대로 네이티브 앱에 포함할 수 있는 것은 아닙니다. Capacitor는 웹 빌드 방식과 API 분리를 검토해야 하며, Expo/React Native를 선택하면 화면 컴포넌트는 새로 구현하고 타입·도메인 로직·API 계약을 공유합니다.
