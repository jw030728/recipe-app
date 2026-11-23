import Link from "next/link";
export function LibraryNavigation({
  authored = false,
}: {
  authored?: boolean;
}) {
  return (
    <nav
      className="collection-destinations library-segments"
      aria-label="보관함 메뉴"
    >
      <Link
        className="ui-card"
        href="/?view=saved"
        aria-current={!authored ? "page" : undefined}
      >
        <strong>저장한 레시피</strong>
        <span>기본·공개 레시피 저장 목록</span>
      </Link>
      <Link
        className="ui-card"
        href="/my-recipes"
        aria-current={authored ? "page" : undefined}
      >
        <strong>내가 작성한 레시피</strong>
        <span>나만의 레시피 관리 및 새 레시피 작성</span>
      </Link>
    </nav>
  );
}
