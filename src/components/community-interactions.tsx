"use client";
import Link from "next/link";
import { useEffect, useState, useRef } from "react";
import { useAccount } from "./account-provider";
import { IntentLane } from "@/features/community/intent-lane";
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
  type Lane = "like" | "save";
  const [intent, setIntent] = useState<Partial<Record<Lane, boolean>>>({});
  const desired = useRef<Partial<Record<Lane, boolean>>>({});
  const snapshot = useRef<InteractionState | null>(null);
  const lanes = useRef<Partial<Record<Lane, IntentLane>>>({});
  const active = useRef(new Set<Lane>());
  const commentWriting = useRef(false);
  const reconciling = useRef(false);
  const checkVersion = useRef(0);
  const [commentBusy, setCommentBusy] = useState(false);
  const failure = useRef("");
  const laneErrors = useRef<Partial<Record<Lane, string>>>({});
  const saveChanged = useRef(false);
  const shown = state
    ? {
        ...state,
        liked: intent.like ?? state.liked,
        saved: intent.save ?? state.saved,
        likes: Math.max(
          0,
          state.likes +
            ((intent.like ?? state.liked) ? 1 : 0) -
            (state.liked ? 1 : 0),
        ),
      }
    : null;
  function status() {
    const pending =
      active.current.size > 0 || commentWriting.current || reconciling.current;
    writing.current = pending;
    setBusy(pending);
  }
  async function reconcile() {
    if (!mounted.current || active.current.size || commentWriting.current)
      return;
    const version = ++checkVersion.current;
    reconciling.current = true;
    status();
    await reader.current?.refresh();
    if (mounted.current && checkVersion.current === version) {
      reconciling.current = false;
      status();
      window.dispatchEvent(new Event("hankki:reactions-changed"));
      if (saveChanged.current) {
        saveChanged.current = false;
        window.dispatchEvent(new Event("hankki:saved-changed"));
      }
    }
  }
  function toggle(lane: Lane) {
    if (!mounted.current || commentWriting.current || !snapshot.current) return;
    if (lane === "save") saveChanged.current = true;
    const value = !(
      desired.current[lane] ??
      (lane === "like" ? snapshot.current.liked : snapshot.current.saved)
    );
    desired.current = { ...desired.current, [lane]: value };
    setIntent(desired.current);
    delete laneErrors.current[lane];
    failure.current = Object.values(laneErrors.current).join(" ");
    setMessage(failure.current);
    ++checkVersion.current;
    reconciling.current = false;
    reader.current?.invalidate();
    lanes.current[lane]?.set(value);
  }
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
        snapshot.current = data;
        setState(data);
        if (!active.current.size && !commentWriting.current) {
          desired.current = {};
          setIntent({});
        }
        setMessage(failure.current);
      },
      () => {
        setState(null);
        setMessage("반응을 불러오지 못했어요. 다시 시도해 주세요.");
      },
    );
    reader.current = request;
    const ownedLanes: IntentLane[] = [];
    for (const lane of ["like", "save"] as const) {
      lanes.current[lane] = new IntentLane(
        async (value) => {
          const action =
            lane === "like"
              ? value
                ? "like"
                : "unlike"
              : value
                ? "save"
                : "unsave";
          const r = await fetch("/api/community/interactions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id, owner, action }),
          });
          if (!r.ok) throw Error();
        },
        (pending) => {
          if (pending) active.current.add(lane);
          else active.current.delete(lane);
          status();
        },
        (failed) => {
          if (failed)
            laneErrors.current[lane] =
              `${lane === "like" ? "좋아요" : "저장"} 처리 결과를 확인하지 못했어요. 실제 상태를 다시 확인합니다. 다시 시도해 주세요.`;
          else delete laneErrors.current[lane];
          failure.current = Object.values(laneErrors.current).join(" ");
          setMessage(failure.current);
          void reconcile();
        },
      );
    }
    ownedLanes.push(
      ...Object.values(lanes.current).filter(
        (lane): lane is IntentLane => !!lane,
      ),
    );
    const load = () => {
      if (!writing.current) void request.refresh();
    };
    load();
    const timer = setInterval(load, 30000);
    window.addEventListener("focus", load);
    return () => {
      mounted.current = false;
      request.invalidate();
      ownedLanes.forEach((lane) => lane.dispose());
      clearInterval(timer);
      window.removeEventListener("focus", load);
    };
    // The keyed panel owns these lanes; offset changes are blocked during synchronization.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, offset, owner]);
  async function write(action: string, comment?: string) {
    if (writing.current || !mounted.current) return;
    commentWriting.current = true;
    setCommentBusy(true);
    failure.current = Object.values(laneErrors.current).join(" ");
    reader.current?.invalidate();
    status();
    let writeFailure = "";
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
      writeFailure =
        "처리 결과를 확인하지 못했어요. 로그인과 공개 상태를 확인한 뒤 다시 시도해 주세요.";
    } finally {
      commentWriting.current = false;
      if (mounted.current) {
        failure.current = [...Object.values(laneErrors.current), writeFailure]
          .filter(Boolean)
          .join(" ");
        setCommentBusy(false);
        await reconcile();
      }
    }
  }

  if (compact)
    return <span aria-label="좋아요 수">♡ {shown?.likes ?? "—"}</span>;
  return (
    <section
      className="community-reactions"
      aria-label="레시피 반응과 댓글"
      aria-busy={busy}
    >
      <h3>함께 요리해요</h3>
      {busy && (
        <p role="status">서버에 반영 중이에요. 아직 완료되지 않았어요.</p>
      )}
      {shown ? (
        <>
          {!shown.ownRecipe && (
            <div className="public-save-callout">
              <p>마음에 드는 요리를 내 저장 목록에 모아보세요.</p>
              <button
                className="public-save-button"
                disabled={commentBusy}
                aria-pressed={shown.saved}
                onClick={() =>
                  owner === "guest"
                    ? setMessage("로그인하면 내 레시피에 저장할 수 있어요.")
                    : toggle("save")
                }
              >
                {busy && intent.save !== undefined
                  ? shown.saved
                    ? "저장 선택 · 확인 중"
                    : "저장 해제 · 확인 중"
                  : shown.saved
                    ? "✓ 저장됨 · 저장 해제"
                    : "＋ 내 레시피에 저장"}
              </button>
              {owner === "guest" && message.includes("로그인하면") && (
                <p role="status">
                  로그인하면 내 레시피에 저장할 수 있어요.{" "}
                  <Link href={authHref}>로그인하기</Link>
                </p>
              )}
              {shown.saved && !busy && (
                <p>메인페이지의 ‘저장한 레시피’에서 다시 볼 수 있어요.</p>
              )}
            </div>
          )}
          <p>좋아요 {shown.likes}개</p>
          <div className="reaction-actions">
            {owner === "guest" ? (
              <Link href={authHref}>로그인하고 좋아요·저장·댓글 남기기</Link>
            ) : (
              <>
                <button
                  disabled={commentBusy}
                  aria-pressed={shown.liked}
                  onClick={() => toggle("like")}
                >
                  <span aria-hidden="true">{shown.liked ? "♥" : "♡"}</span>{" "}
                  {shown.liked ? "좋아요 취소" : "좋아요"}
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
          {!shown.comments.length && <p>아직 댓글이 없어요.</p>}
          <ul>
            {shown.comments.map((c) => (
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
              disabled={shown.comments.length < 20 || busy}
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
