# Supabase 인증·사용자 데이터 운영 준비

이 문서는 PR #5 이후의 이메일 인증·사용자 저장 단계입니다. Next.js 16.4.6 App Router와 기존 모바일 화면, 샘플 레시피 6개, 검색·동의어 사전을 유지합니다. 최초 개인 맞춤 설정과 식단 계획 UI는 다음 단계입니다.

## 적용 상태를 구분하는 기준

| 항목                     | 이번 작업에서의 의미                                                                                               |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| 코드와 SQL 작성          | Git에 변경 파일이 있다는 의미이며 원격 DB 적용을 뜻하지 않음                                                       |
| `npm run check`          | 린트·타입·단위 테스트·프로덕션 빌드. 원격 Auth/DB 성공의 증거가 아님                                               |
| `npm run test:db`        | 격리된 **실제 PostgreSQL 17**에서 마이그레이션·소유권/RLS·가져오기 실행 검증. 원격 Supabase 검증은 아님            |
| `npm run test:auth:e2e`  | 실제 SDK·Next.js·브라우저 쿠키와 **로컬 HTTP 테스트 대역**을 연결. 실제 이메일 발송·운영 Auth·원격 RLS 검증은 아님 |
| `npm run check:supabase` | 실제 프로젝트 Auth 설정 API의 도달·공개 키 수락 검사. 로그인·테이블·RLS 검증은 아님                                |

2026-11-15 원격 읽기 검사에서 Auth 설정 API가 HTTP 200을 반환했고 가입 허용·이메일 인증 필요 설정을 확인했습니다. `profiles`, `pantry_items`, `saved_recipes`, `browser_imports`는 모두 HTTP 404 / `PGRST205`(스키마 캐시에서 테이블 미발견)였습니다. **이번 작업은 원격 SQL을 실행하지 않았으며, 원격 사용자 로그인·이메일 수신·원격 RLS는 아직 검증하지 않았습니다.** 공개 키로 DDL을 수행하지 않으며 관리 키·DB 비밀번호를 코드에 추가하지 않습니다.

## 인증과 서버 경계

- `/auth`: 이메일 가입·로그인·이메일 재발송·비밀번호 재설정 요청. 이메일 존재 여부가 불필요하게 노출되지 않도록 발송 성공 안내를 일반화합니다.
- `/auth/callback`: PKCE 코드를 서버에서 교환합니다. 목적지는 `/`, `/account`, `/auth/update-password`만 허용합니다.
- `/auth/confirm`: 이메일 템플릿의 `token_hash`를 서버에서 검증합니다. `signup`과 `recovery`만 허용하고 목적지는 서버에서 정합니다.
- `/auth/update-password`: Auth 서버가 확인한 사용자만 비밀번호를 변경합니다. 유효한 세션이 없거나 계정이 바뀌면 다시 인증하도록 안내합니다. DB 장애나 SQL 미적용 때문에 비밀번호 재설정 자체가 막히지 않도록 Auth 확인은 DB와 독립적입니다.
- `/account`: 표시 이름, 명시적인 브라우저 자료 가져오기·백업, 로그아웃. 세션 확인·계정 저장소 미준비·실패·재시도 상태를 표시합니다.
- `src/proxy.ts`: Next.js 16 Proxy에서 요청별 SSR 클라이언트로 세션을 갱신합니다. 새 쿠키를 요청과 응답에 모두 전달하고 SDK의 캐시 방지 헤더를 유지합니다.
- `/api/user-data`: 매 요청마다 `auth.getUser()`로 신원을 검증한 후 사용자 자료를 읽거나 변경합니다. 쿠키에 들어 있는 사용자 객체나 `getSession().user`만으로 권한을 판단하지 않습니다.

브라우저와 서버 모두 `@supabase/ssr`와 Publishable key를 사용합니다. 서버 클라이언트는 요청마다 새로 만들고 전역에서 사용자 세션을 공유하지 않습니다. JWT는 Supabase/PostgreSQL의 RLS까지 전달됩니다. 인증·사용자 데이터 요청에는 Secret/service_role 키 우회 경로가 없습니다. PR #10 공개 사진 다운로드에만 서버 전용 키가 추가되었으며, 범위와 설정은 [공개 레시피 문서](public-recipe-sharing.md)를 참고하세요.

SSR 쿠키는 host-only, `Path=/`, `SameSite=Lax`, 운영 `Secure`입니다. 브라우저 SDK가 쿠키를 읽어야 하므로 `HttpOnly`로 강제하지 않습니다. SDK의 쿠키 분할과 갱신을 그대로 사용하며 별도 토큰 localStorage를 구현하지 않습니다. 운영에는 HTTPS를 사용합니다. `NEXT_PUBLIC_APP_URL`은 선택적이며, **로컬 production-build 검사에서만** `http://localhost:포트` 또는 `http://127.0.0.1:포트`로 명시하면 Secure 쿠키의 HTTP 예외를 허용합니다. 일반 공개 HTTP 호스트는 이 예외를 받을 수 없습니다. 운영은 기존 두 Supabase 변수만으로 Secure 기본값을 사용합니다.

개인 데이터·인증 콜백·쿠키 갱신 응답은 `private, no-store`로 캐시하지 않습니다. 인증 토큰·코드·이메일 토큰 해시를 로그나 오류 URL에 다시 출력하지 않습니다. 콜백 응답은 `Referrer-Policy: no-referrer`입니다. POST API는 같은 Origin의 JSON만 받고 최대 256KB로 제한합니다. 화면에서 알고 있던 계정 ID(`expectedUserId`)는 서버 신원과 일치하는지 확인하는 용도로만 사용하며, 저장 소유자 ID는 항상 서버에서 확인한 사용자로 정합니다.

로그아웃·계정 변경·만료 시 이전 계정의 데이터와 늦게 도착한 응답을 제거합니다. DB 장애를 비로그인 상태로 오인해 계정 데이터를 localStorage에 저장하지 않습니다. 저장 성공 안내는 DB 쓰기와 최신 자료 읽기가 모두 완료된 뒤 표시합니다. 로그아웃은 현재 기기 세션(`scope: local`)을 종료하며 다른 기기는 별도입니다.

## SQL: 적용할 파일과 순서

원격에 적용할 파일은 **`supabase/migrations/20261115070000_user_data.sql` 하나**입니다. `supabase/tests/`의 SQL은 격리된 테스트 컨테이너용입니다. 테스트용 `auth.users`, 역할, `auth.uid()`를 만드는 `bootstrap.sql`을 Supabase에 적용하면 안 됩니다.

1. 저장소 브랜치·PR 검토와 검사 결과를 확인하고, Supabase 프로젝트가 의도한 서울 리전 프로젝트인지 확인합니다. 현재 운영 DB의 백업/복구 수단을 확인합니다.
2. Dashboard의 SQL Editor에서 새 쿼리를 열고 마이그레이션 파일 전체를 한 번 실행합니다. 파일 내부의 `BEGIN`/`COMMIT`으로 테이블·RLS·권한·트리거를 함께 적용합니다. 기존 테이블과 이름이 충돌하면 중단해 기존 스키마를 검토하며 삭제하거나 덮어쓰지 않습니다.
3. `supabase/verify-user-data.sql`로 테이블·RLS 활성화·정책·권한·함수를 확인합니다. 이는 구조 검사이며, SQL Editor의 관리자 SELECT 성공을 사용자 RLS 성공으로 해석하지 않습니다.
4. 별도의 실제 테스트 계정 A/B로 아래 수용 검사를 진행합니다. 실제 이메일 수신·재설정·타 사용자 접근 차단 확인 전에는 원격 인증/RLS 검증 완료라고 표시하지 않습니다.
5. 사용자 확인 후 main 병합·Vercel 운영 배포를 진행합니다. 이 마이그레이션은 추가 방식이고 기존 샘플 화면이 새 테이블을 요구하지 않아 코드 배포보다 먼저 적용할 수 있습니다. 이번 작업은 main 병합·운영 배포를 실행하지 않습니다.

Supabase CLI로 관리하려면 연결 대상과 dry-run을 확인한 뒤 `supabase db push`로 같은 파일을 적용할 수 있습니다. Dashboard에서 수동 실행하면 CLI 마이그레이션 이력에는 자동 등록되지 않습니다. 두 방식을 중복 실행하지 말고 적용 일시·대상·버전을 기록해 이력을 맞추세요. DB 비밀번호·관리 토큰을 Git에 넣지 않습니다. 앱은 SQL을 자동 실행하지 않습니다.

### 스키마와 RLS

| 테이블                   | 키·역할                                                | 접근                                                 |
| ------------------------ | ------------------------------------------------------ | ---------------------------------------------------- |
| `profiles`               | `user_id → auth.users.id`, 표시 이름·생성/수정 시각    | 본인 CRUD                                            |
| `pantry_items`           | `(user_id, ingredient_key)` 복합 PK, 표준 ID·이름·시각 | 본인 CRUD, 최대 50개                                 |
| `saved_recipes`          | `(user_id, recipe_id)` 복합 PK                         | 본인 CRUD                                            |
| `browser_imports`        | `(user_id, import_id)` 완료 트랜잭션 기록              | 본인 SELECT/INSERT만, 임의 수정·삭제 금지            |
| `ingredient_definitions` | 현재 로컬 사전과 같은 ID·표준 명칭·동의어 36개         | 공유 읽기 전용; 비로그인 읽기 허용, 사용자 쓰기 금지 |

개인 테이블은 모두 RLS를 켜고 `authenticated`만 허용합니다. 정책의 `USING`과 `WITH CHECK`에 `(select auth.uid()) = user_id`를 사용해 타인 자료 조회·수정·삭제와 소유권 변경을 차단합니다. `anon`의 개인 테이블 권한은 회수합니다. 키만으로 사용자 권한을 얻을 수 없습니다.

프로필은 Auth 사용자 생성 트리거로 만들고 기존 Auth 사용자도 백필합니다. 표시 이름은 검증한 프로필 API로만 편집하며 임의 가입 메타데이터를 권한 정보로 사용하지 않습니다. 트리거의 `SECURITY DEFINER`는 프로필 초기화에만 쓰며 빈 `search_path`와 명시적 스키마를 사용합니다. 가져오기 RPC는 **SECURITY INVOKER**로 호출자의 RLS를 그대로 적용합니다. Auth 사용자 삭제 시 개인 자료는 FK로 함께 삭제됩니다. 계정 삭제 UI는 이번 범위에 포함하지 않습니다.

DB 트리거가 `계란 → 달걀`, `돈육 → 돼지고기`를 정규화하고 표준 ID로 중복을 막습니다. 사전 밖 이름도 NFC·공백·대소문자 비교 키로 유지합니다. 로컬 사전을 바꾸면 SQL 사전도 별도 마이그레이션으로 갱신해야 합니다. 로컬 DB 테스트가 두 사전이 동일한지도 확인합니다. 수량·유통기한은 아직 관리하지 않습니다.

레시피 전체 데이터는 기존 로컬 카탈로그를 유지하므로 저장 목록은 기존 문자열 ID를 저장합니다. 예전/미표시 레시피 ID도 유효한 길이 범위에서 보존하고 현재 카탈로그의 화면에서는 해당하는 레시피만 표시합니다. 향후 DB 레시피 카탈로그를 추가할 때 이 ID를 유지하고 기존 저장값을 연결해야 합니다.

`database.types.ts`는 체크인한 마이그레이션에 대응해 작성한 타입이며, 원격에서 생성했다는 의미가 아닙니다. 원격 적용 후 Supabase CLI의 타입 생성 결과와 대조하세요.

## 기존 브라우저 자료 이전

비로그인 사용자는 기존 `hankki:pantry:v1`, `hankki:saved:v1`을 계속 사용합니다. 로그인한 자료는 DB에서만 읽고 쓰며, 계정 자료를 공용 localStorage 키에 복사하지 않습니다.

가져오기는 `/account`에서 본인 자료 여부 확인·동의 후 실행합니다. 명시적으로 저장된 브라우저 자료만 읽으며 데모 초기 재료는 자동 가져오기하지 않습니다. 원본 키를 삭제하거나 가져오기로 덮어쓰지 않습니다. 기존 비로그인 모드의 동의어 복원 기능은 그대로 유지합니다.

- 표준 명칭과 동의어를 정규화하고 사용자 직접 입력 재료와 미표시 레시피 ID를 보존합니다.
- 정렬·중복 제거한 논리 데이터의 SHA-256으로 안정적인 가져오기 ID를 만듭니다. 원본 순서·동의어 표기가 달라도 같은 ID입니다.
- 실행 전 localStorage에 자료별 계정 소유 기록을 남겨 다른 계정이 실수로 같은 원본을 가져오지 못하게 합니다. 이 기록은 사고 방지 장치이며 DB 권한을 부여하는 근거가 아닙니다.
- RPC는 기존 DB 자료와 합집합으로 병합합니다. 완료 기록과 모든 삽입을 한 트랜잭션으로 처리하고 복합 PK로 중복을 막습니다.
- 응답 손실·새로고침 후 같은 ID로 재시도해도 완료 기록이 있어 다시 삽입하지 않습니다. 사용자가 나중에 지운 항목을 재시도로 복원하지 않습니다.
- 합친 재료가 50개를 넘거나 자료가 잘못되면 부분 저장 없이 전체 실패합니다. DB 자료를 정리한 후 같은 원본으로 다시 시도할 수 있습니다.
- 손상된 자료·저장소 차단·다른 계정의 이전 기록은 가져오기를 중단합니다. 원본은 유지하고 백업 버튼으로 원본 문자열을 JSON 파일로 내려받을 수 있습니다. 이 백업에는 브라우저 냉장고·저장 목록만 포함하며 인증 쿠키는 포함하지 않습니다.

## Supabase Dashboard와 Vercel 설정

1. Auth → Providers/Sign In 설정에서 Email 로그인을 켜고 **Confirm email을 활성화**합니다. 현재 공개 설정 조회에서는 이미 이메일 인증 필요 상태였습니다. 앱의 새 비밀번호 최소 길이는 8자이며 Dashboard 정책도 8자 이상으로 맞춥니다. 선택한 강도 정책과 이메일·비밀번호 Auth의 가입 허용 여부를 확인하세요.
2. Auth → URL Configuration의 Site URL을 실제 **HTTPS 운영 origin**으로 설정합니다. Vercel Preview URL이나 localhost를 운영 Site URL로 바꾸지 않습니다.
3. 사용하는 운영/개발 origin에 맞춰 Redirect URLs를 정확히 등록합니다. 코드가 이메일 요청에 넣는 주소는 아래 두 형태입니다.

   ```text
   https://<운영호스트>/auth/callback?next=%2Faccount
   https://<운영호스트>/auth/callback?next=%2Fauth%2Fupdate-password
   http://localhost:3000/auth/callback?next=%2Faccount
   http://localhost:3000/auth/callback?next=%2Fauth%2Fupdate-password
   ```

   `127.0.0.1`로 실행하면 그 origin도 별도로 등록합니다. Preview 인증을 시험할 때는 신뢰하는 해당 Preview origin만 추가하거나 별도 개발 Supabase 프로젝트를 사용합니다. 운영에 전체 도메인 와일드카드를 열지 않습니다. 네이티브 앱의 딥링크는 모바일 단계에서 별도로 설계합니다.

4. 기본 메일 템플릿의 `{{ .ConfirmationURL }}`는 PKCE 콜백을 사용합니다. 요청했던 브라우저의 verifier 쿠키가 필요합니다. 다른 기기에서도 링크를 완료하려면 메일 템플릿을 다음 `token_hash` 방식으로 설정할 수 있습니다.

   ```html
   <!-- Confirm signup -->
   <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup"
     >이메일 인증</a
   >
   <!-- Reset password -->
   <a
     href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery"
     >비밀번호 재설정</a
   >
   ```

   이 템플릿은 Site URL로 이동하므로 Preview/개발 검사는 별도 프로젝트의 Site URL을 사용하는 것이 안전합니다. 링크는 일회성이며 만료·이미 사용됨·메일 보안 스캐너의 선접속으로 실패하면 새 메일을 요청합니다. 메일 공급자의 링크 추적 기능도 확인하세요.

5. 실제 사용자에게 메일을 보낼 때 Supabase 기본 발송 제한·수신자 제한과 SMTP 설정을 확인합니다. 기본 발송만으로 모든 주소에 전달된다고 가정하지 않습니다. 운영용 SMTP 공급자 설정은 Dashboard에서 진행하며 앱/브라우저에 SMTP 비밀번호를 넣지 않습니다. 이번 작업에서 유료 SMTP나 외부 서비스를 연결하지 않았습니다.
6. Vercel에는 기존 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`를 사용하는 환경별로 등록합니다. 변경하면 다시 빌드/배포합니다. 관리 키·DB 비밀번호는 추가하지 않습니다. main 병합과 운영 배포는 사용자 확인 후 진행합니다.

## 실행 가능한 검사와 실제 운영 수용 검사

```bash
npm run check
npm run format:check

# Docker 필요. 네트워크·외부 포트 없는 일회용 PostgreSQL 컨테이너만 생성/삭제.
npm run test:db

# Chromium 필요. 로컬 HTTP Auth 대역 + 별도 3101번 웹 서버.
npm run test:auth:e2e

# 위 명령은 테스트 환경 변수로 .next를 다시 빌드하므로 일반 실행 전 원래 설정으로 복원.
npm run build
npm run test:e2e

# 선택적 원격 API 도달 검사 (Codex Node 24 프록시 환경)
NODE_USE_ENV_PROXY=1 npm run check:supabase
```

실제 프로젝트를 Codex Node 24 개발 서버에서 테스트할 때 프록시가 필요하면 `NODE_USE_ENV_PROXY=1 npm run dev`로 실행합니다. Vercel에 이 개발용 설정을 강제하지 않으며 TLS 검증을 끄지 않습니다.

CI는 일반 검사·기존 E2E·PostgreSQL RLS·인증 E2E를 실행하고 원격 자격 증명은 요구하지 않습니다. 테스트 대역/부트스트랩은 앱 번들이나 운영 라우트에 포함하지 않습니다. 실제 브라우저/서버 SDK가 쿠키를 읽고 쓰는 것은 검사하지만 테스트 대역이 운영 Supabase의 발송·JWT 검증·RLS를 대신 증명하지 않습니다.

원격 적용 후에는 실제 이메일을 받을 수 있는 전용 테스트 계정 A/B와 별도 브라우저 프로필을 사용합니다.

1. 가입 메일 수신·링크 인증·재발송·로그인 실패/성공·새로고침 유지·로그아웃을 확인합니다.
2. 재설정 메일을 받고 실제 링크로 비밀번호를 변경한 뒤 새 비밀번호로 다시 로그인합니다. 만료/재사용 링크는 재요청 안내가 나와야 합니다.
3. A의 프로필·냉장고·저장을 만든 뒤 새로고침과 다른 기기에서 같은 계정으로 확인합니다. B에서는 A의 자료가 보이면 안 됩니다.
4. **UI 필터 확인과 DB RLS 확인은 별도입니다.** 개발용 Supabase SDK의 A/B 사용자 JWT로 PostgREST에 직접 요청해 타인의 `user_id` SELECT는 0행, 타인 INSERT/소유권 변경은 권한 오류, UPDATE/DELETE는 0행인지 확인합니다. 유효한 본인 CRUD도 함께 확인합니다. SQL Editor 관리자 세션이나 Secret/service_role 키로 이 검사를 하면 RLS를 우회하므로 증거가 되지 않습니다.
5. 비로그인 Publishable key로 개인 테이블에 접근할 때 거부되는지, 직접 RPC 호출도 거부되는지 확인합니다. 공유 재료 사전의 읽기만 공개입니다.
6. 브라우저 자료를 백업하고 명시적으로 가져온 뒤 원본 유지·동의어 중복 방지·재시도·계정 전환 차단을 확인합니다. 네트워크 실패 시 실제 DB 반영 여부를 재조회하고 원본을 지우지 않습니다.

## 다음 개인 맞춤 설정과 식단 계획 확장

현재 프로필에는 표시 이름과 시각만 있습니다. 선호 국가·가구 인원·음식 취향·요리 숙련도·알레르기 등을 이번 단계에서 수집하거나 추정하지 않습니다.

다음 단계에서는 `user_preferences(user_id PK/FK)`를 사용자 프로필과 1:1로 연결하고, 입력 범위·동의·초기 설정 완료 버전/시각을 정의합니다. 식단 계획은 `meal_plans(user_id, id, 날짜/끼니)`와 항목 테이블을 별도로 설계합니다. 항목 FK에도 소유자 ID를 포함해 다른 사용자의 계획을 연결할 수 없게 하고 모든 사용자 테이블에 동일한 소유자 RLS와 정책 테스트를 추가합니다. 현재 문자열 레시피 ID와 표준 식재료 ID를 유지하며 스키마·UI는 별도 PR로 구현합니다.

공식 참고: [SSR 클라이언트와 Proxy](https://supabase.com/docs/guides/auth/server-side/creating-a-client?queryGroups=framework&framework=nextjs), [SSR 쿠키 주의사항](https://supabase.com/docs/guides/auth/server-side/advanced-guide), [이메일·비밀번호 인증](https://supabase.com/docs/guides/auth/passwords), [사용자 프로필 트리거](https://supabase.com/docs/guides/auth/managing-user-data), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).
