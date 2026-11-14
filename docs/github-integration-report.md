# GitHub 저장소 연결 및 초기 프로젝트 병합

## 접근과 기존 저장소

- 대상: `https://github.com/jw030728/recipe-app`
- GitHub Connector에서 읽기·쓰기 권한을 확인했고 HTTPS Git 읽기 및 clone이 성공했습니다.
- 기존 원격 브랜치는 `main` 하나입니다.
- 기준 커밋은 `1d4243cd0e0271c900938234a4b198eabc422ea1` (`Initial commit`)입니다.
- 기존 추적 파일은 `README.md` 하나이며 내용은 `# recipe-app`입니다. 기존 앱 소스나 의존성 설정은 없었습니다.
- 저장소에 별도의 `AGENTS.md`는 없었습니다.

## 보존과 병합 방식

기존 `/workspace/recipe-app`의 소스·설정·문서 33개를 별도 압축 파일로 백업하고 SHA-256 해시로 복원 가능 여부를 검증했습니다. 생성물인 `node_modules`, `.next`, 테스트 출력 등은 소스 백업 대상에서 제외했고 원래 작업 디렉터리에 유지했습니다. 백업은 `/workspace/work/backups/recipe-app-before-github-20261114T050631Z/`에 있습니다.

원격을 별도 임시 디렉터리에 clone해 파일과 이력을 먼저 확인한 뒤, 새 `codex/recipe-app-bootstrap` 브랜치의 Git 메타데이터를 현재 개발 폴더에 연결했습니다. 앱 소스 전체를 그대로 유지했으며 checkout/reset으로 개발 파일을 대체하지 않았습니다. 기존 원격 README 제목을 루트에 보존하고 개발한 앱의 README 내용을 이어 붙였습니다. 충돌하는 앱 코드는 없었습니다.

`main`에는 직접 push하거나 병합하지 않습니다. 기능 브랜치와 Pull Request를 통해 초기 구현을 검토할 수 있게 합니다. 최초 접근 오류 기록은 `initial-setup-report.md`에 이력으로 유지합니다.

## 반영 범위

- Next.js·React·TypeScript·Tailwind CSS 개발 환경과 npm 잠금 파일
- 모바일 반응형 레시피 탐색·검색·필터·상세·저장 화면
- 브라우저에 저장하는 냉장고 재료 관리와 재료 기반 샘플 추천
- 화면과 분리된 레시피 타입, 검색·추천·입력 검증 로직
- 미연결 Supabase 클라이언트 팩토리와 환경 변수 예시
- Vitest 단위 테스트, Playwright 모바일·데스크톱 E2E, GitHub Actions
- README, 구조 설명, Supabase 도입 안내와 작업 결과 문서

실제 AI API, Supabase 프로젝트 또는 유료 서비스는 연결하지 않습니다. 실제 iOS/Android 기기와 Safari 검증은 별도 후속 작업입니다.

## 병합 후 재검증

Node.js 24.22.1과 npm 11.9.0에서 잠금 파일로 의존성을 다시 설치한 뒤 다음 검사를 수행했습니다.

| 검사                   | 결과                                  |
| ---------------------- | ------------------------------------- |
| `npm ci`               | 성공                                  |
| `npm run format:check` | 통과                                  |
| `npm run lint`         | 경고 없이 통과                        |
| `npm run typecheck`    | 통과                                  |
| `npm test`             | 단위 테스트 8개 통과                  |
| `npm run build`        | 프로덕션 빌드 통과                    |
| Chromium E2E           | 모바일 7개·데스크톱 7개, 총 14개 통과 |

E2E는 `CI=1 PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:e2e`로 실행해 검증할 빌드의 서버를 새로 띄웠습니다. 320·375·430·768·1280px 가로 넘침, 검색·필터, 저장·복원·해제, 재료 관리·추천, 상세 다이얼로그·포커스 복귀와 저장소 오류 처리를 포함합니다.

`.env.local`, `node_modules`, `.next`, 테스트 결과물은 Git에서 제외됨을 확인했습니다. 초기 앱 소스는 백업 해시와 일치합니다. GitHub Actions의 원격 실행 결과는 해당 PR의 Checks에서 확인할 수 있습니다.
