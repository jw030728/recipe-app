"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="community-page">
      <h1>공개 레시피를 불러오지 못했어요</h1>
      <p>연결을 확인한 뒤 다시 시도해 주세요.</p>
      <button onClick={reset}>다시 시도</button>
    </main>
  );
}
