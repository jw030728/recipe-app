"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAccount } from "./account-provider";
import type { Turn } from "@/features/cooking-assistant/contracts";
import type { ServingSelection } from "@/features/recipes/servings";
import "./cooking-assistant.css";
export function CookingAssistant(props: {
  authHref?: string;
  recipeId: string;
  title: string;
  servings: ServingSelection;
}) {
  const account = useAccount();
  return (
    <AssistantPanel
      key={`${props.recipeId}:${account.identity ?? "guest"}`}
      {...props}
      authenticated={!!account.identity}
      canSend={account.status === "authenticated"}
    />
  );
}
function AssistantPanel({
  recipeId,
  title,
  servings,
  authenticated,
  canSend,
  authHref = "/auth",
}: {
  recipeId: string;
  title: string;
  servings: ServingSelection;
  authenticated: boolean;
  canSend: boolean;
  authHref?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const pending = useRef(false);
  const abort = useRef<AbortController | null>(null);
  const [dailyLimitEnforced, setDailyLimitEnforced] = useState(false);
  const [mode, setMode] = useState<"mock" | "live" | null>(null);
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/cooking-assistant", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw new Error("설정을 확인하지 못했어요.");
        return r.json();
      })
      .then((data) => {
        setDailyLimitEnforced(data.dailyLimitEnforced === true);
        if (data.mode === "mock" || data.mode === "live") setMode(data.mode);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError(
            "도우미 설정을 확인하지 못했어요. 상세 화면을 다시 열어 주세요.",
          );
      });
    return () => controller.abort();
  }, []);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    const viewport = window.visualViewport;
    const update = () => {
      dialog.current?.style.setProperty(
        "--assistant-height",
        `${viewport?.height ?? window.innerHeight}px`,
      );
      dialog.current?.style.setProperty(
        "--assistant-top",
        `${viewport?.offsetTop ?? 0}px`,
      );
    };
    update();
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [turns, busy]);
  function cancel() {
    abort.current?.abort();
    pending.current = false;
    setBusy(false);
  }
  async function send() {
    if (
      pending.current ||
      !authenticated ||
      !canSend ||
      !mode ||
      !question.trim() ||
      question.length > 300
    )
      return;
    pending.current = true;
    setBusy(true);
    setError("");
    const controller = new AbortController();
    abort.current = controller;
    const submitted = question.trim();
    try {
      const response = await fetch("/api/cooking-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipeId,
          servings,
          question: submitted,
          history: turns.slice(-4),
        }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.message || "답변을 불러오지 못했어요.");
      if (controller.signal.aborted) return;
      setTurns((old) =>
        [...old, { question: submitted, answer: data.answer }].slice(-5),
      );
      setQuestion("");
    } catch (e) {
      if (!controller.signal.aborted)
        setError(e instanceof Error ? e.message : "다시 시도해 주세요.");
    } finally {
      if (!controller.signal.aborted) {
        pending.current = false;
        setBusy(false);
        if (document.hasFocus() && dialog.current?.open)
          input.current?.focus({ preventScroll: true });
      }
    }
  }
  return (
    <>
      <button
        type="button"
        className="assistant-launch"
        onClick={() => dialog.current?.showModal()}
      >
        ✦ AI 조리 도우미
      </button>
      <dialog
        className="assistant-panel"
        ref={dialog}
        aria-labelledby="assistant-title"
        onCancel={(e) => {
          e.stopPropagation();
          cancel();
        }}
        onClose={(e) => {
          e.stopPropagation();
          cancel();
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            cancel();
            dialog.current?.close();
          }
        }}
      >
        <header>
          <div>
            <h2 id="assistant-title">AI 조리 도우미</h2>
            <span>
              {mode === "mock"
                ? "체험 모드 · 외부 AI 호출 없음"
                : mode === "live"
                  ? "AI 조리 안내 · 답변의 정확성을 확인해 주세요"
                  : "설정 확인 중…"}
            </span>
          </div>
          <button
            type="button"
            aria-label="도우미 닫기"
            onClick={() => {
              cancel();
              dialog.current?.close();
            }}
          >
            닫기
          </button>
        </header>
        <p className="assistant-recipe">
          {title} · 현재 {servings}인분
        </p>
        <details className="assistant-hint">
          <summary>체험 안내 · 대화 보관 및 사용 제한</summary>
          <p>
            {mode === "mock" &&
              "미리 준비된 안내입니다. 생성형 AI 답변이 아니에요. "}
            최근 5회 대화만 이 화면에서 유지해요.
            {!dailyLimitEnforced && " 일일 질문 한도는 아직 적용되지 않았어요."}
          </p>
        </details>
        <div
          className="assistant-log"
          role="log"
          aria-label="조리 도우미 대화"
          aria-live="polite"
        >
          {!turns.length && (
            <p>
              ‘중불과 약불의 차이’, ‘재료 목록’, ‘1단계 주의사항’을 물어보세요.
            </p>
          )}
          {turns.map((t, i) => (
            <div key={i}>
              <p className="assistant-question">
                <strong>나</strong>
                <br />
                {t.question}
              </p>
              <p className="assistant-answer">
                <strong>
                  {mode === "mock" ? "체험 도우미" : "조리 도우미"}
                </strong>
                <br />
                {t.answer}
              </p>
            </div>
          ))}
          {busy && <p role="status">답변 준비 중…</p>}
          <div ref={end} />
        </div>
        {error && <p role="alert">{error}</p>}
        {authenticated ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <label htmlFor="assistant-question">질문 (최대 300자)</label>
            <textarea
              id="assistant-question"
              ref={input}
              value={question}
              maxLength={300}
              disabled={busy}
              onChange={(e) => setQuestion(e.target.value)}
              rows={2}
            />
            <div className="assistant-actions">
              <span aria-live="polite">
                {canSend ? `${question.length}/300` : "로그인 확인 중"}
              </span>
              <button
                type="button"
                disabled={busy || !turns.length}
                onClick={() => {
                  setTurns([]);
                  setError("");
                }}
              >
                대화 초기화
              </button>
              <button
                type="submit"
                disabled={busy || !canSend || !mode || !question.trim()}
              >
                {busy ? "전송 중…" : "전송"}
              </button>
            </div>
          </form>
        ) : (
          <p>
            로그인 후 질문할 수 있어요. <Link href={authHref}>로그인하기</Link>
          </p>
        )}
      </dialog>
    </>
  );
}
