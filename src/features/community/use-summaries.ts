"use client";
import { useEffect, useRef, useState } from "react";
import { useAccount } from "@/components/account-provider";
import { LatestRequest } from "./latest-request";
import type { InteractionState } from "./interactions";
export type Summary = Pick<
  InteractionState,
  "likes" | "liked" | "saved" | "ownRecipe"
> & { id: string };
export function useSummaries(ids: string[]) {
  const account = useAccount();
  const verified =
    account.status === "guest" || account.status === "authenticated";
  const key = `${account.identity ?? "guest"}:${ids.join(",")}`;
  const [snapshot, setSnapshot] = useState<{
    key: string;
    rows: Summary[];
    error: string;
  } | null>(null);
  const reader = useRef<LatestRequest<Summary[]> | null>(null);
  const list = ids.join(",");
  useEffect(() => {
    if (!list || !verified) return;
    const request = new LatestRequest<Summary[]>(
      async (signal) => {
        const r = await fetch(`/api/community/summary?ids=${list}`, {
          cache: "no-store",
          signal,
        });
        if (!r.ok) throw Error();
        return (await r.json()).summaries;
      },
      (rows) => setSnapshot({ key, rows, error: "" }),
      () =>
        setSnapshot({ key, rows: [], error: "반응 요약을 불러오지 못했어요." }),
    );
    reader.current = request;
    const load = () => void request.refresh();
    const changed = () => {
      request.invalidate();
      load();
    };
    load();
    window.addEventListener("focus", load);
    window.addEventListener("hankki:reactions-changed", changed);
    const timer = setInterval(load, 30000);
    return () => {
      request.invalidate();
      clearInterval(timer);
      window.removeEventListener("focus", load);
      window.removeEventListener("hankki:reactions-changed", changed);
    };
  }, [key, list, verified]);
  return {
    ready: verified && snapshot?.key === key,
    rows: verified && snapshot?.key === key ? snapshot.rows : [],
    error: verified && snapshot?.key === key ? snapshot.error : "",
    retry: () => void reader.current?.refresh(),
  };
}
