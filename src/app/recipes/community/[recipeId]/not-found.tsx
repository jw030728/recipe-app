import Link from "next/link";
export default function NotFound() {
  return (
    <main className="community-page">
      <h1>레시피를 찾을 수 없어요</h1>
      <p>공개되지 않았거나 삭제된 레시피예요.</p>
      <Link href="/recipes/community">공개 레시피 둘러보기</Link>
    </main>
  );
}
