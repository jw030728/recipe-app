"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAccount } from "./account-provider";
import type { InteractionState } from "@/features/community/interactions";
import type { PublicRecipe } from "@/features/community/types";
export function CommunityInteractions({
  id,
  compact = false,
}: {
  id: string;
  compact?: boolean;
}) {
  const account = useAccount();
  const owner = account.data?.user.id ?? "guest";
  return (
    <InteractionPanel
      key={`${id}:${owner}`}
      id={id}
      owner={owner}
      compact={compact}
    />
  );
}
function InteractionPanel({
  id,
  owner,
  compact,
}: {
  id: string;
  owner: string;
  compact: boolean;
}) {
  const [state, setState] = useState<InteractionState | null>(null),
    [offset, setOffset] = useState(0),
    [revision, setRevision] = useState(0),
    [body, setBody] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const load = async () => {
      try {
        const r = await fetch(
          `/api/community/interactions?id=${id}&offset=${offset}`,
          { cache: "no-store", signal: controller.signal },
        );
        if (!r.ok) throw Error("반응을 불러오지 못했어요.");
        const data = await r.json();
        if (active) {
          setState(data);
          setMessage("");
        }
      } catch {
        if (active) {
          setState(null);
          setMessage("반응을 불러오지 못했어요.");
        }
      }
    };
    void load();
    const timer = setInterval(() => void load(), 30000);
    window.addEventListener("focus", load);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [id, offset, revision]);
  async function write(action: string, comment?: string) {
    setBusy(true);
    try {
      const r = await fetch("/api/community/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action, owner, body, comment }),
      });
      if (!r.ok)
        throw Error("처리하지 못했어요. 로그인과 공개 상태를 확인해 주세요.");
      if (action === "comment") setBody("");
      setRevision((v) => v + 1);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (compact)
    return <span aria-label="좋아요 수">♡ {state?.likes ?? "—"}</span>;
  return (
    <section className="community-reactions" aria-label="레시피 반응과 댓글">
      <h3>함께 요리해요</h3>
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
                {state.saved ? "✓ 저장됨 · 저장 해제" : "＋ 내 레시피에 저장"}
              </button>
              {owner === "guest" && message.includes("로그인하면") && (
                <p role="status">
                  로그인하면 내 레시피에 저장할 수 있어요.{" "}
                  <Link href="/auth">로그인하기</Link>
                </p>
              )}
              {state.saved && (
                <p>메인페이지의 ‘저장한 레시피’에서 다시 볼 수 있어요.</p>
              )}
            </div>
          )}
          <p>좋아요 {state.likes}개</p>
          <div className="reaction-actions">
            {owner === "guest" ? (
              <Link href="/auth">로그인하고 좋아요·저장·댓글 남기기</Link>
            ) : (
              <>
                <button
                  disabled={busy}
                  aria-pressed={state.liked}
                  onClick={() => void write(state.liked ? "unlike" : "like")}
                >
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
              onClick={() => setOffset(Math.max(0, offset - 20))}
            >
              이전 댓글
            </button>
            <button
              disabled={state.comments.length < 20 || busy}
              onClick={() => setOffset(offset + 20)}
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
          <button onClick={() => setRevision((v) => v + 1)}>다시 시도</button>
        </p>
      )}
    </section>
  );
}
export function SavedCommunityRecipes() {
  const a = useAccount();
  return a.data?.user ? (
    <SavedList key={a.data.user.id} />
  ) : (
    <p>공개 레시피 저장 목록은 로그인 후 이용할 수 있어요.</p>
  );
}
function SavedList() {
  const [rows, setRows] = useState<PublicRecipe[]>([]),
    [offset, setOffset] = useState(0),
    [message, setMessage] = useState("");
  useEffect(() => {
    let live = true;
    const load = async () => {
      try {
        const r = await fetch(
          `/api/community/interactions?saved=true&offset=${offset}`,
          { cache: "no-store" },
        );
        if (!r.ok) throw Error();
        const d = await r.json();
        if (live) {
          setRows(d.recipes);
          setMessage("");
        }
      } catch {
        if (live) {
          setRows([]);
          setMessage("저장 목록을 불러오지 못했어요.");
        }
      }
    };
    void load();
    window.addEventListener("focus", load);
    const timer = setInterval(() => void load(), 30000);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [offset]);
  return (
    <section className="community-reactions">
      <h2>저장한 공개 레시피</h2>
      <p>
        다른 요리사의 공개 레시피예요. 비공개·삭제된 레시피는 표시하지 않아요.
      </p>
      {message && <p role="status">{message}</p>}
      <ul>
        {rows.map((r) => (
          <li key={r.id}>
            <Link prefetch={false} href={`/recipes/community/${r.id}`}>
              {r.document.title}
            </Link>
          </li>
        ))}
      </ul>
      {!rows.length && !message && <p>저장한 공개 레시피가 없어요.</p>}
      <button
        disabled={!offset}
        onClick={() => setOffset(Math.max(0, offset - 24))}
      >
        이전
      </button>
      <button
        disabled={rows.length < 24}
        onClick={() => setOffset(offset + 24)}
      >
        다음
      </button>
    </section>
  );
}
