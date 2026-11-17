"use client";
import { useState } from "react";
export function ShareRecipeLink({ id }: { id: string }) {
  const [message, setMessage] = useState(""),
    [fallback, setFallback] = useState("");
  return (
    <span>
      <button
        type="button"
        onClick={async () => {
          const url = new URL(
            `/recipes/community/${id}`,
            window.location.origin,
          ).href;
          try {
            await navigator.clipboard.writeText(url);
            setMessage("링크를 복사했어요.");
            setFallback("");
          } catch {
            setFallback(url);
            setMessage("아래 링크를 선택해 복사해 주세요.");
          }
        }}
      >
        공유 링크 복사
      </button>
      <span role="status">{message}</span>
      {fallback && (
        <input
          aria-label="공유 주소"
          readOnly
          value={fallback}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </span>
  );
}
