"use client";
import Link from "next/link";
import { useEffect, useState, useRef } from "react";
import { useAccount } from "./account-provider";
import { LatestRequest } from "@/features/community/latest-request";
import type { InteractionState } from "@/features/community/interactions";
export function CommunityInteractions({
  id,
  compact = false,
  authHref = "/auth",
}: {
  id: string;
  compact?: boolean;
  authHref?: string;
}) {
  const account = useAccount();
  const owner = account.data?.user.id ?? "guest";
  return (
    <InteractionPanel
      key={`${id}:${owner}`}
      id={id}
      owner={owner}
      compact={compact}
      authHref={authHref}
    />
  );
}
function InteractionPanel({
  id,
  owner,
  compact,
  authHref,
}: {
  id: string;
  owner: string;
  compact: boolean;
  authHref: string;
}) {
  const [state, setState] = useState<InteractionState | null>(null),
    [offset, setOffset] = useState(0),
    [body, setBody] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const reader = useRef<LatestRequest<InteractionState> | null>(null);
  const writing = useRef(false);
  const [pendingAction, setPendingAction] = useState("");
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    const request = new LatestRequest<InteractionState>(
      async (signal) => {
        const r = await fetch(
          `/api/community/interactions?id=${id}&offset=${offset}`,
          { cache: "no-store", signal },
        );
        if (!r.ok) throw Error();
        return r.json();
      },
      (data) => {
        setState(data);
        setMessage("");
      },
      () => {
        setState(null);
        setMessage("반응을 불러오지 못했어요. 다시 시도해 주세요.");
      },
    );
    reader.current = request;
    const load = () => {
      if (!writing.current) void request.refresh();
    };
    load();
    const timer = setInterval(load, 30000);
    window.addEventListener("focus", load);
    return () => {
      mounted.current = false;
      request.invalidate();
      clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [id, offset]);
  async function write(action: string, comment?: string) {
    if (writing.current || !mounted.current) return;
    writing.current = true;
    setPendingAction(action);
    reader.current?.invalidate();
    setBusy(true);
    const before = state;
    if (state && ["like", "unlike", "save", "unsave"].includes(action)) {
      setState({
        ...state,
        liked:
          action === "like" ? true : action === "unlike" ? false : state.liked,
        likes: Math.max(
          0,
          state.likes +
            (action === "like" && !state.liked
              ? 1
              : action === "unlike" && state.liked
                ? -1
                : 0),
        ),
        saved:
          action === "save" ? true : action === "unsave" ? false : state.saved,
      });
    }
    let failure = "";
    try {
      const r = await fetch("/api/community/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action, owner, body, comment }),
      });
      if (!r.ok)
        throw Error("처리하지 못했어요. 로그인과 공개 상태를 확인해 주세요.");
      if (!mounted.current) return;
      if (action === "comment") setBody("");
    } catch {
      if (mounted.current) setState(before);
      failure =
        "처리 결과를 확인하지 못했어요. 로그인과 공개 상태를 확인한 뒤 다시 시도해 주세요.";
    } finally {
      if (mounted.current) {
        // Reconcile after success or ambiguous failure; retain the write lock until this read settles.
        await reader.current?.refresh();
        if (mounted.current) {
          if (failure) setMessage(failure);
          window.dispatchEvent(new Event("hankki:reactions-changed"));
          if (action === "save" || action === "unsave")
            window.dispatchEvent(new Event("hankki:saved-changed"));
          setBusy(false);
        }
      }
      writing.current = false;
    }
  }
  if (compact)
    return <span aria-label="좋아요 수">♡ {state?.likes ?? "—"}</span>;
  return (
    <section className="community-reactions" aria-label="레시피 반응과 댓글">
      <h3>함께 요리해요</h3>
      {busy && (
        <p role="status">서버에 반영 중이에요. 아직 완료되지 않았어요.</p>
      )}
      {state ? (
        <>
          {!state.ownRecipe && (
            <div className="public-save-callout">
              <p>마음에 드는 요리를 내 저장 목록에 모아보세요.</p>
              <button
                className="public-save-button"
                disabled={busy}
                aria-pressed={state.saved}
                onClick={() =>
                  owner === "guest"
                    ? setMessage("로그인하면 내 레시피에 저장할 수 있어요.")
                    : void write(state.saved ? "unsave" : "save")
                }
              >
                {busy &&
                (pendingAction === "save" || pendingAction === "unsave")
                  ? state.saved
                    ? "저장 선택 · 확인 중"
                    : "저장 해제 · 확인 중"
                  : state.saved
                    ? "✓ 저장됨 · 저장 해제"
                    : "＋ 내 레시피에 저장"}
              </button>
              {owner === "guest" && message.includes("로그인하면") && (
                <p role="status">
                  로그인하면 내 레시피에 저장할 수 있어요.{" "}
                  <Link href={authHref}>로그인하기</Link>
                </p>
              )}
              {state.saved && !busy && (
                <p>메인페이지의 ‘저장한 레시피’에서 다시 볼 수 있어요.</p>
              )}
            </div>
          )}
          <p>좋아요 {state.likes}개</p>
          <div className="reaction-actions">
            {owner === "guest" ? (
              <Link href={authHref}>로그인하고 좋아요·저장·댓글 남기기</Link>
            ) : (
              <>
                <button
                  disabled={busy}
                  aria-pressed={state.liked}
                  onClick={() => void write(state.liked ? "unlike" : "like")}
                >
                  <span aria-hidden="true">{state.liked ? "♥" : "♡"}</span>{" "}
                  {state.liked ? "좋아요 취소" : "좋아요"}
                </button>
              </>
            )}
          </div>
          <h3>댓글</h3>
          {owner !== "guest" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void write("comment");
              }}
            >
              <label>
                댓글 내용
                <textarea
                  value={body}
                  maxLength={1000}
                  onChange={(e) => setBody(e.target.value)}
                  required
                  rows={3}
                />
              </label>
              <button disabled={busy || !body.trim()} type="submit">
                댓글 등록
              </button>
              <p>최대 1,000자 · 모두에게 공개되는 댓글이에요.</p>
            </form>
          )}
          {!state.comments.length && <p>아직 댓글이 없어요.</p>}
          <ul>
            {state.comments.map((c) => (
              <li key={c.id}>
                <strong>{c.author}</strong>{" "}
                <time dateTime={c.createdAt}>
                  {new Date(c.createdAt).toLocaleString("ko-KR")}
                </time>
                <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                  {c.body}
                </p>
                {c.mine && (
                  <button
                    disabled={busy}
                    onClick={() => void write("delete-comment", c.id)}
                  >
                    댓글 삭제
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div className="reaction-actions">
            <button
              disabled={!offset || busy}
              onClick={() => {
                setState(null);
                setOffset(Math.max(0, offset - 20));
              }}
            >
              이전 댓글
            </button>
            <button
              disabled={state.comments.length < 20 || busy}
              onClick={() => {
                setState(null);
                setOffset(offset + 20);
              }}
            >
              다음 댓글
            </button>
          </div>
        </>
      ) : (
        <p>반응을 확인하고 있어요.</p>
      )}
      {message && (
        <p role="status">
          {message}{" "}
          <button
            onClick={() => {
              if (!writing.current) void reader.current?.refresh();
            }}
          >
            다시 시도
          </button>
        </p>
      )}
    </section>
  );
}
