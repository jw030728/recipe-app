"use client";
import { useEffect, useState } from "react";
import type { PublicRecipe } from "./types";
export function useSavedCommunity(owner?: string) {
  const [snapshot, setSnapshot] = useState<{
    owner: string;
    rows: PublicRecipe[];
    error: string;
    loading: boolean;
  } | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!owner) return;
    let active = true;
    let generation = 0;
    const controller = new AbortController();
    async function load() {
      const current = ++generation;
      try {
        const rows: PublicRecipe[] = [];
        for (let offset = 0; offset <= 100000; offset += 24) {
          const r = await fetch(
            `/api/community/interactions?saved=true&offset=${offset}`,
            { cache: "no-store", signal: controller.signal },
          );
          if (!r.ok) throw Error();
          const d = await r.json();
          rows.push(...d.recipes);
          if (d.recipes.length < 24) break;
        }
        if (active && current === generation)
          setSnapshot({ owner: owner!, rows, error: "", loading: false });
      } catch {
        if (active && current === generation)
          setSnapshot({
            owner: owner!,
            rows: [],
            error: "공개 저장 목록을 불러오지 못했어요. 다시 시도해 주세요.",
            loading: false,
          });
      }
    }
    void load();
    const refresh = () => void load();
    window.addEventListener("focus", refresh);
    window.addEventListener("hankki:saved-changed", refresh);
    const timer = setInterval(refresh, 30000);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("hankki:saved-changed", refresh);
    };
  }, [owner, revision]);
  return {
    rows: owner && snapshot?.owner === owner ? snapshot.rows : [],
    loading: !!owner && snapshot?.owner !== owner,
    error: owner && snapshot?.owner === owner ? snapshot.error : "",
    refresh: () => setRevision((v) => v + 1),
  };
}
