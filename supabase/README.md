# Supabase 기본 연결 (1단계)

Next.js 16.4.6 App Router / React 19.3.1 / TypeScript 프로젝트입니다. 기존 `@supabase/supabase-js` 2.119.0을 사용하며 서버 경계 표시용 `server-only`만 추가했습니다. 쿠키 기반 인증이 없는 이번 단계에서는 `@supabase/ssr`를 설치하지 않습니다.

기존 레시피·검색·냉장고·저장 기능은 로컬 데이터와 localStorage를 계속 사용합니다. 클라이언트 구성만으로 화면의 데이터 저장 방식이 바뀌지 않습니다. 회원가입·로그인·프로필·테이블·SQL·마이그레이션·AI API는 구현하거나 실행하지 않습니다.

## 환경 변수

프로젝트 루트에서 `.env.example`을 `.env.local`로 복사하고 본인 프로젝트의 두 공개 값을 설정합니다.

```bash
cp .env.example .env.local
```

- `NEXT_PUBLIC_SUPABASE_URL`: Supabase Dashboard에서 확인한 HTTPS Project URL. 대시보드 페이지나 `/rest/v1` 같은 API 경로가 아닌 루트 주소입니다.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: `sb_publishable_`로 시작하는 Publishable key. 두 값은 같은 프로젝트에서 가져옵니다.

Secret key, service_role key, DB 비밀번호는 필요하지 않습니다. 이 구현은 legacy JWT 키도 받지 않습니다. `.env.local`은 Git에서 제외되며 실제 값을 코드·테스트·문서에 넣지 않습니다. Publishable key는 공개 가능한 앱 식별 값이며 사용자 인증이나 데이터 접근 권한을 대신하지 않습니다.

Vercel의 환경 변수는 Codex/로컬에 자동으로 전달되지 않습니다. Vercel에서는 사용하는 환경(Production/Preview/Development)에 모두 필요한 값을 지정하세요. `NEXT_PUBLIC_*`는 브라우저 빌드 시 인라인되므로 값을 변경하면 개발 서버 재시작 또는 Vercel 재배포가 필요합니다. 서울 리전은 Project URL에 반영되므로 SDK에 별도 리전 설정은 하지 않습니다.

## 실행 환경 분리

| 파일                                   | 역할                                                                                                      |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `src/lib/supabase/env.ts`              | 호출 시 공개 환경 변수 검증. 누락된 변수명·잘못된 URL·키 종류를 안내하며 실제 값은 오류에 출력하지 않음   |
| `src/lib/supabase/browser.ts`          | Client Component의 브라우저 실행 시 호출하는 단일 SDK 인스턴스. 서버 호출은 오류 처리                     |
| `src/lib/supabase/server.ts`           | `server-only`로 클라이언트 번들 유입 차단. 호출마다 새 SDK 인스턴스, 세션 저장·자동 갱신·URL 세션 감지 끔 |
| `src/lib/supabase/connection-check.ts` | 개발용 읽기 전용 HTTP 검사, 10초 제한·리다이렉트 거부·오류 본문 비공개                                    |
| `scripts/check-supabase.mjs`           | 터미널에서 환경 검증과 실제 연결 검사 실행                                                                |

환경 검증은 모듈 import 시 실행하지 않습니다. 따라서 Supabase 변수가 없는 CI에서도 기존 샘플 화면의 빌드와 테스트가 가능합니다. 단, 클라이언트 함수를 실제 호출하면 설정 오류를 숨기거나 `null`을 반환하지 않고 `SupabaseConfigurationError`를 던집니다. 향후 호출부에서는 오류 UI를 처리해야 합니다.

브라우저에서는 `createSupabaseBrowserClient()`를 이벤트 핸들러나 `useEffect`처럼 실제 브라우저 실행이 보장되는 위치에서 호출합니다. Client Component도 서버에서 미리 렌더링되므로 렌더 본문에서 바로 호출하지 않습니다. 서버에서는 `createSupabaseServerClient()`를 Server Component/Route Handler 등의 요청 범위에서 사용합니다. 현재 UI는 어느 함수도 호출하지 않습니다.

서버 클라이언트 역시 Publishable key만 사용하며 **미인증 공개 접근**만 제공합니다. 쿠키를 읽거나 사용자의 로그인 상태를 전달하지 않습니다. 사용자별 데이터에 연결할 때는 아래 인증 단계를 먼저 구현해야 합니다. 비밀 키로 우회하는 경로는 없습니다.

## 개발용 실제 연결 검사

```bash
npm run check:supabase
```

Node.js 내장 환경 파일·TypeScript 로딩을 사용하여 추가 실행기 패키지는 필요하지 않습니다. 지원 범위는 프로젝트와 동일한 Node.js `>=22.12.0 <25`이며 24 LTS를 권장합니다. 이 명령은 `.env` 다음 `.env.local`을 읽고, 이미 설정된 프로세스 환경 변수를 우선합니다. Next.js의 `.env.development` 등 모드별 파일은 이 명령에서 자동으로 읽지 않습니다.

프록시를 사용하는 Codex 환경의 Node.js 24에서는 다음처럼 실행할 수 있습니다. 일반 Vercel/로컬 환경에 강제하는 설정이 아닙니다. TLS 검증은 유지합니다.

```bash
NODE_USE_ENV_PROXY=1 npm run check:supabase
```

검사는 `GET /auth/v1/settings`에 공개 `apikey` 헤더를 전송합니다. SDK에는 이 공개 설정 조회용 메서드가 없어 HTTP로 직접 검사하며, 앱용 클라이언트는 공식 SDK를 사용합니다. 테이블 조회나 쓰기, 가입, 로그인, Auth 설정 변경은 하지 않습니다. HTTP 성공과 Auth 설정 응답 형식을 모두 확인한 경우에만 PASS/종료 코드 0을 반환합니다. 설정 누락, 401/403 등 HTTP 오류, 잘못된 응답, 네트워크 오류, 시간 초과는 FAIL/종료 코드 1입니다. 값이나 응답 본문은 로그에 출력하지 않습니다.

이 검사의 성공은 **해당 프로젝트의 Auth API 도달과 Publishable key 수락**을 의미합니다. DB 쿼리 성공, 스키마, RLS, 로그인, 다른 사용자의 접근 차단까지 검증한 것은 아닙니다. SDK 객체 생성이나 네트워크 요청이 없는 `getSession()` 성공만으로 실제 연결되었다고 판정하지 않습니다. 정상 빌드 역시 실제 원격 연결의 증거가 아닙니다.

검사는 수동 개발 명령이며 CI·빌드·공개 웹 라우트에 연결하지 않습니다. 운영 웹에 진단 화면이나 공개 점검 API를 추가하지 않습니다. 자동 단위 테스트는 원격 서비스 대신 모의 HTTP 응답으로 성공·권한 오류·응답 오류·네트워크·시간 제한 및 클라이언트 격리를 검증합니다.

## 다음 단계: 회원가입·로그인과 사용자 데이터

이번 기본 연결에는 테이블이나 새로운 Auth 설정이 필요하지 않습니다. 프로젝트가 활성 상태이고 Publishable key가 유효하며 필요한 Vercel 환경에 값이 있어야 합니다. 다음 작업에서 아래를 설계하고 구현합니다.

1. 로그인 방식과 이메일 확인·복구 흐름을 결정하고 Supabase Auth Site URL 및 허용 Redirect URL에 운영/개발 주소를 정확히 등록합니다. Capacitor 콜백은 모바일 단계에서 별도로 설계합니다.
2. `@supabase/ssr`를 도입해 브라우저·서버가 쿠키 기반 세션을 공유하도록 전환합니다. Next.js 16 Proxy의 세션 갱신, 쿠키 옵션, 서버에서의 검증된 사용자 확인과 오류 처리를 함께 구현합니다. 현재 서버 클라이언트를 인증 사용자 접근에 그대로 사용하지 않습니다.
3. 사용자 데이터의 소유자 ID를 `auth.users`에 연결하는 스키마와 마이그레이션을 설계합니다. 모든 사용자 테이블에 RLS를 켜고 `anon`/`authenticated` 정책과 `auth.uid()` 소유권 검사를 적용한 뒤 데이터 접근을 붙입니다. 미인증·다른 사용자 접근 차단 및 정상 사용자 접근을 테스트합니다.
4. 로그인 후 기존 localStorage 냉장고·저장 목록의 가져오기 여부, 중복 처리와 로그아웃·계정 전환 시 격리를 결정합니다. Repository 계약을 유지하며 Supabase 저장소 구현을 추가합니다.
5. 인증·사용자 데이터 설계 이후 가구원 수, 선호 국가 요리, 식습관 등의 최초 개인 맞춤 설정을 별도 구현합니다.

공식 참고: [JavaScript 초기화](https://supabase.com/docs/reference/javascript/initializing), [API keys와 RLS 역할](https://supabase.com/docs/guides/api/api-keys), [SSR 클라이언트와 쿠키](https://supabase.com/docs/guides/auth/server-side/creating-a-client), [Next.js 환경 변수](https://nextjs.org/docs/app/guides/environment-variables).
