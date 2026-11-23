# Supabase 인증과 사용자 저장

기존 공개 SDK 설정에 `@supabase/ssr` 이메일 인증과 쿠키 세션을 추가했습니다. Next.js 16 App Router와 기존 로컬 레시피/식재료 사전은 유지합니다. 비로그인 자료는 브라우저에, 로그인한 자료는 본인 계정의 DB에 저장합니다.

**원격 SQL은 자동 적용되지 않습니다.** 이번 PR은 신규 `user_preferences` 마이그레이션을 제공하며 기존 사용자 저장 SQL은 보존합니다. 원격 적용 여부는 사용자가 적용한 프로젝트에서 따로 확인해야 합니다. 로컬 PostgreSQL에서의 RLS 성공을 원격 RLS 성공으로 해석하지 않습니다.

기존 Dashboard 설정·인증·사용자 저장은 [인증·사용자 DB 안내](../docs/supabase-auth-and-user-data.md)에 있습니다. 신규 설정 스키마·알레르기 동의·SQL 적용 순서·원격 수용 검사는 [온보딩·인분 조절 안내](../docs/onboarding-and-servings.md)를 참고하세요.

- 기존 사용자 저장 SQL: `migrations/20261115070000_user_data.sql` — 미적용 프로젝트에만 먼저 실행
- 신규 취향 설정 SQL: `migrations/20261116070000_user_preferences.sql` — 위 구조가 있는 프로젝트에 별도 적용
- 적용 후 구조 확인: `verify-user-data.sql`, `verify-user-preferences.sql` (읽기 전용, 정책 동작 증명과 별도)
- 이미 적용한 SQL을 다시 실행하거나 기존 데이터를 지워 맞추지 않습니다. 앱 빌드·배포는 SQL을 실행하지 않습니다.
- 격리된 컨테이너에서만 사용할 SQL: `tests/` — Supabase에 적용하지 않음

## 환경 변수와 실행

Git에서 제외된 `.env.local` 또는 실행 환경에 같은 프로젝트의 공개 값만 설정합니다.

```text
NEXT_PUBLIC_SUPABASE_URL=<HTTPS Project URL>
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<sb_publishable_로 시작하는 Publishable key>
```

Vercel 변수는 Codex에 자동 전달되지 않습니다. 공개 변수 변경 시 재빌드/재배포가 필요합니다. Secret key·service_role key·DB 비밀번호는 이 앱에서 필요하지 않습니다. 실제 값을 Git에 넣지 않습니다. SSR 세션의 사용자 토큰과 RLS로 사용자 접근을 제한합니다.

```bash
npm run check
npm run test:db          # Docker: 기존·신규 SQL과 실제 PostgreSQL RLS 검사
npm run test:auth:e2e    # Chromium: 로컬 HTTP 대역과 SDK·쿠키·인증·온보딩 검사
npm run build           # 인증 E2E의 테스트 빌드 이후 일반 환경으로 복원
npm run test:e2e         # 기존 샘플 기능 검사
npm run check:supabase  # 실제 원격 Auth 설정 API의 읽기 전용 연결 검사
```

Codex Node 24의 프록시 환경에서는 `NODE_USE_ENV_PROXY=1 npm run check:supabase`를 사용합니다. TLS 검증은 유지합니다. 연결 검사 성공은 Auth API의 응답·공개 키 수락만 의미하며 DB 쿼리·로그인·원격 RLS를 검증하지 않습니다. 키 누락/잘못된 키·URL은 명시적 설정 오류가 되지만 비로그인 레시피 화면의 빌드를 막지 않습니다.

## URL 레시피 가져오기 (PR #28)

`migrations/20261124090000_recipe_import.sql`은 출처 JSONB 검증·가져온 레시피 비공개 강제·계정별 가져오기 한도 RPC를 추가합니다. 운영 자동 적용은 하지 않습니다. 적용 순서와 제한은 [URL 레시피 가져오기](../docs/recipe-url-import.md), 읽기 전용 확인은 `tests/verify-recipe-import.sql`을 참조하세요. `tests/recipe-import.sql`은 운영에 실행하지 않는 격리 검증용입니다.
