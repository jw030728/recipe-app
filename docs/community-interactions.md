# PR #12 공개 레시피 상호작용

최신 main(PR #11 병합)에서 구현. 기존 샘플 저장은 유지하며 공개 레시피 저장은 홈의 저장 목록에 별도 영역으로 표시한다. 직접 작성한 레시피는 마이 레시피에서 관리하고 본인 레시피의 공개 저장 버튼은 숨긴다.

- recipe_likes / community_saves: (user_id, recipe_id) 복합 기본키로 중복 방지.
- recipe_comments: UUID, 작성자, 레시피, 본문, 작성 시각. 공백 제외 1~1,000자. 댓글 수정 권한 없음.
- 사용자·레시피 FK ON DELETE CASCADE. 공개 상태는 부모 레시피를 참조하고 insert 시 공유 잠금으로 비공개 전환과의 경쟁을 제어한다.
- 원시 테이블은 익명 조회 불가. authenticated도 현재 공개 레시피의 본인 행만 SELECT/INSERT/DELETE. UPDATE 권한 없음. 레시피 작성자도 타인의 댓글 삭제 불가.
- community_state RPC는 좋아요 합계, 본인 상태, 20개 댓글(표시 이름·본문·시각·본인 여부)만 제공한다. 사용자 UUID·이메일은 반환하지 않는다.
- community_write는 auth.uid() 기반으로만 작성하며 공개 여부를 다시 확인한다. like/save는 명시적 등록/취소여서 재시도 시 반전되지 않는다.
- saved_community_recipes는 현재 공개된 본인 저장 항목만 기존 공개 DTO로 반환한다. 24개씩 조회한다.
- API는 쿠키 세션, 동일 Origin, 현재 계정 ID, 요청 크기·형식을 확인한다. 비공개·삭제 레시피 상태는 404. 모든 응답 no-store. 서버 Secret key는 사용하지 않는다.
- 댓글은 React 일반 텍스트 렌더링으로 XSS 방지. 계정 변경 시 컴포넌트를 초기화하며 포커스 복귀/30초 주기로 재검증한다. 이미 전달된 내용의 사본은 회수할 수 없지만 이후 요청은 차단한다.
- 기존 Storage 및 사진 프록시 변경 없음. 신규 패키지 없음.

## 운영 적용

운영 Supabase SQL은 자동 실행하지 않았다. 기존 마이그레이션을 모두 적용한 다음 `supabase/migrations/20261117120000_community_interactions.sql`을 승인 후 한 번 적용한다. SQL Editor에서는 전체를 BEGIN/COMMIT으로 감싸 실행 권장. `supabase/tests/verify-community-interactions.sql`로 구조·정책·함수 권한을 읽기 전용 확인한다. 추가 환경 변수는 없다. 기존 공개 사진 서버 키 설정은 유지한다.

`supabase/tests/community-interactions.sql`은 격리 PostgreSQL 테스트 전용이며 운영에 실행하지 않는다. `npm run test:db`는 신규 마이그레이션·RLS 및 이전 정책을 함께 검사한다. HTTP fixture 기반 E2E는 실제 Supabase 운영 검증과 구분한다.

## 배포 후 확인

1. A가 공개 레시피를 작성하고 B가 좋아요·저장·댓글 작성. 새로고침과 다른 기기에서 상태 확인.
2. 익명 방문자는 합계와 댓글만 읽고, 작성 버튼 위치의 로그인 안내 확인.
3. A가 B의 댓글을 삭제할 수 없는지 확인. B는 본인 댓글 삭제 가능.
4. HTML 모양 댓글이 일반 글자로 표시되는지, 공백·1,000자 초과 입력이 거부되는지 확인.
5. 21개 이상 댓글에서 이전/다음 페이지 확인.
6. 공개→비공개 전환 후 API 상태 404, 댓글·저장 내용 숨김, 기존 사진 프록시 차단 확인.
7. 레시피 삭제 후 좋아요·저장·댓글 FK 정리 확인. 샘플 레시피 저장과 냉장고·인분·계량·온보딩 회귀 확인.

## 검증 기록

로컬 Lint·TypeScript·프로덕션 빌드, 단위 테스트 206개, 격리 PostgreSQL 검사 142개, 기본 화면 모바일/데스크톱 E2E 54개, 인증·상호작용 E2E 50개가 통과했다. 실제 운영 Supabase에는 마이그레이션을 적용하지 않았으며 운영 계정·Storage를 변경하지 않았다.
