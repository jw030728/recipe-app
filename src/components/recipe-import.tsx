"use client";
import { useEffect, useRef, useState } from "react";
import type { RecipeDraft } from "@/features/my-recipes/domain";
type Result = {
  draft: RecipeDraft;
  rawIngredients: string[];
  rawSteps: string[];
  warnings: string[];
  method: string;
  image: string;
  resolvedUrl?: string;
};
export function RecipeImport({
  owner,
  existing,
  onEdit,
}: {
  owner: string;
  existing: string[];
  onEdit: (draft: RecipeDraft) => void;
}) {
  const [opened, setOpened] = useState(false),
    [url, setUrl] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [result, setResult] = useState<Result | null>(null);
  const pending = useRef(false),
    controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setResult(null);
    const abort = new AbortController();
    controller.current = abort;
    try {
      const r = await fetch("/api/recipe-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, expectedUserId: owner }),
        signal: abort.signal,
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.message || "가져오지 못했어요.");
      if (!abort.signal.aborted) setResult(data);
    } catch (e) {
      if (!abort.signal.aborted) setError((e as Error).message);
    } finally {
      if (controller.current === abort) {
        pending.current = false;
        setBusy(false);
      }
    }
  }
  const normalized = (value: string) => {
    try {
      const u = new URL(value);
      u.hash = "";
      return u.href;
    } catch {
      return value;
    }
  };
  let sourceLink = "";
  try {
    const value = new URL(url);
    if (
      ["http:", "https:"].includes(value.protocol) &&
      !value.username &&
      !value.password
    )
      sourceLink = value.href;
  } catch {}
  if (!opened)
    return (
      <button onClick={() => setOpened(true)}>링크로 레시피 가져오기</button>
    );
  return (
    <section
      className="ui-card recipe-import"
      aria-label="링크로 레시피 가져오기"
    >
      <h2>링크로 레시피 가져오기</h2>
      <p>
        로그인·동적 렌더링·접근 제한이 있는 사이트는 지원하지 않을 수 있어요.
        자동 저장하거나 이미지를 복제하지 않아요.
      </p>
      <form onSubmit={submit}>
        <label>
          레시피 URL
          <input
            type="url"
            value={url}
            required
            maxLength={2048}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://..."
          />
        </label>
        <button disabled={busy} type="submit">
          {busy ? "가져오는 중…" : "가져오기"}
        </button>
        <button
          type="button"
          onClick={() => {
            controller.current?.abort();
            pending.current = false;
            setBusy(false);
            setResult(null);
            setOpened(false);
          }}
        >
          가져오기 취소
        </button>
      </form>
      {url.trim() &&
        existing.some(
          (value) => value && normalized(value) === normalized(url),
        ) && (
          <p role="status">
            같은 출처 URL의 레시피가 이미 있어요. 중복 저장 여부를 확인하세요.
          </p>
        )}
      {error && (
        <div role="alert">
          <p>
            {error} URL을 확인하고 다시 가져오거나 아래 새 레시피 작성 버튼으로
            직접 입력해 주세요.
          </p>
          {sourceLink && (
            <a href={sourceLink} target="_blank" rel="noopener noreferrer">
              원본 사이트 열기
            </a>
          )}
        </div>
      )}
      {result && (
        <div role="region" aria-label="가져온 레시피 미리보기">
          <h3>{result.draft.title}</h3>
          <p>{result.draft.description}</p>
          <p>
            원본 기준 {result.draft.base_servings}인분 · 시간{" "}
            {result.draft.minutes ? `${result.draft.minutes}분` : "미확인"}
          </p>
          <p>
            분류 {result.draft.category || "미확인"} · 난이도{" "}
            {result.draft.difficulty || "미확인"}
          </p>
          <p>
            출처 {result.draft.source?.site} ·{" "}
            {result.draft.source?.author || "작성자 미확인"}
          </p>
          <a
            href={result.draft.source?.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            원본 레시피 열기
          </a>
          {result.resolvedUrl &&
            result.resolvedUrl !== result.draft.source?.url && (
              <p>최종 페이지: {result.resolvedUrl}</p>
            )}
          <ul>
            {result.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
          <h4>재료: 원문 → 변환</h4>
          <ul>
            {result.draft.ingredients.map((i, n) => (
              <li key={n}>
                {result.rawIngredients[n] || "미추출"} →{" "}
                {i.name || "이름 미확인"} / {i.quantity || "수량 미확인"}{" "}
                {i.unit}
              </li>
            ))}
          </ul>
          <h4>조리 순서</h4>
          <ol>
            {result.rawSteps.map((s, n) => (
              <li key={n}>{s}</li>
            ))}
          </ol>
          {result.image && (
            <p>
              원본 이미지 정보(미저장):{" "}
              <span style={{ overflowWrap: "anywhere" }}>{result.image}</span>
            </p>
          )}
          <button
            type="button"
            onClick={() => {
              onEdit(result.draft);
              setOpened(false);
              setResult(null);
            }}
          >
            확인하고 편집하기
          </button>
          <p>
            수량이 없는 재료·빈 단계는 편집기에서 직접 입력해야 저장할 수
            있어요. 선택한 사진은 기존 저장 흐름으로 처리해요.
          </p>
        </div>
      )}
    </section>
  );
}
