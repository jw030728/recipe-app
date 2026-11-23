"use client";
import { useSummaries } from "@/features/community/use-summaries";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import {
  type PublicRecipe,
  communityCategories,
} from "@/features/community/types";
import { toRecipe } from "@/features/my-recipes/domain";
import { RecipeDialog } from "./recipe-detail-dialog";
import { DishIllustration } from "./dish-illustration";
import { createIngredientDictionary } from "@/features/ingredients/dictionary";
import { localIngredients } from "@/features/ingredients/data/local-ingredients";
import "./community-recipes.css";
const dictionary = createIngredientDictionary(localIngredients);
export function CommunityRecipes() {
  const [query, setQuery] = useState(""),
    [category, setCategory] = useState(""),
    [sort, setSort] = useState("published"),
    [filter, setFilter] = useState({
      q: "",
      category: "",
      sort: "published",
      offset: 0,
    }),
    [data, setData] = useState<PublicRecipe[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  const summaries = useSummaries(data.map((row) => row.id));
  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    async function load() {
      setLoading(true);
      setData([]);
      setError("");
      try {
        const q = new URLSearchParams({
          ...filter,
          offset: String(filter.offset),
        });
        const r = await fetch(`/api/community?${q}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const body = await r.json();
        if (!r.ok) throw Error(body.message);
        if (live) setData(body.recipes);
      } catch (e) {
        if (live && !controller.signal.aborted) setError((e as Error).message);
      } finally {
        if (live) setLoading(false);
      }
    }
    void load();
    return () => {
      live = false;
      controller.abort();
    };
  }, [filter, retry]);
  return (
    <main className="community-page">
      <Link href="/">← 한끼 홈</Link>
      <h1>함께 나누는 레시피</h1>
      <p>요리사들이 직접 공개한 레시피를 찾아보세요.</p>
      <Link href="/my-recipes">나만의 레시피 관리</Link>
      <form
        className="community-filters"
        onSubmit={(e) => {
          e.preventDefault();
          setFilter({ q: query, category, sort, offset: 0 });
        }}
      >
        <label>
          레시피 제목
          <input
            maxLength={100}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            type="search"
          />
        </label>
        <label>
          카테고리
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">전체</option>
            {communityCategories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          정렬
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="published">최근 등록순</option>
            <option value="updated">최근 수정순</option>
          </select>
        </label>
        <button type="submit">검색</button>
      </form>
      {summaries.error && (
        <p role="alert">
          {summaries.error} <button onClick={summaries.retry}>다시 시도</button>
        </p>
      )}
      {loading ? (
        <p role="status">공개 레시피를 불러오는 중…</p>
      ) : error ? (
        <p role="alert">
          {error} <button onClick={() => setRetry(retry + 1)}>다시 시도</button>
        </p>
      ) : data.length === 0 ? (
        <p>조건에 맞는 공개 레시피가 없어요.</p>
      ) : (
        <ul className="community-grid">
          {data
            .filter(
              (row) =>
                !summaries.ready || summaries.rows.some((s) => s.id === row.id),
            )
            .map((row) => (
              <li key={row.id}>
                <Link
                  href={`/recipes/community/${row.id}`}
                  prefetch={false}
                  className="community-card"
                >
                  <div className="community-visual">
                    {row.public_photo_path ? (
                      <Image
                        unoptimized
                        width={480}
                        height={280}
                        src={`/api/community/photo?id=${row.id}`}
                        alt={`${row.document.title} 대표 사진`}
                      />
                    ) : (
                      <DishIllustration kind="rice" />
                    )}
                  </div>
                  <div className="community-card-body">
                    <span>{row.document.category}</span>
                    <h2>{row.document.title}</h2>
                    <p>{row.document.description}</p>
                    <p>작성자 · {row.author_name}</p>
                    <span aria-label="좋아요 수">
                      {summaries.rows.find((s) => s.id === row.id)?.liked
                        ? "♥"
                        : "♡"}{" "}
                      {summaries.rows.find((s) => s.id === row.id)?.likes ??
                        "—"}
                    </span>
                    {summaries.rows.find((s) => s.id === row.id)?.saved && (
                      <small aria-label="저장 상태"> · 저장됨</small>
                    )}
                  </div>
                </Link>
              </li>
            ))}
        </ul>
      )}
      <nav aria-label="공개 레시피 페이지">
        <button
          disabled={loading || filter.offset === 0}
          onClick={() =>
            setFilter({ ...filter, offset: Math.max(0, filter.offset - 24) })
          }
        >
          이전
        </button>
        <span>{filter.offset / 24 + 1}페이지</span>
        <button
          disabled={loading || !!error || data.length < 24}
          onClick={() => setFilter({ ...filter, offset: filter.offset + 24 })}
        >
          다음
        </button>
      </nav>
    </main>
  );
}
export function CommunityRecipeDetail({ id }: { id: string }) {
  const [row, setRow] = useState<PublicRecipe | null>(null),
    [message, setMessage] = useState("공개 레시피를 확인하고 있어요."),
    [open, setOpen] = useState(true);
  useEffect(() => {
    let controller: AbortController | undefined;
    let live = true;
    const load = async () => {
      controller?.abort();
      const current = new AbortController();
      controller = current;
      try {
        const r = await fetch(`/api/community?id=${id}`, {
          cache: "no-store",
          signal: current.signal,
        });
        const d = await r.json();
        if (!r.ok) throw Error(d.message);
        if (live && !current.signal.aborted) {
          setRow(d.recipes[0] ?? null);
          setMessage(
            d.recipes[0] ? "" : "공개되지 않았거나 삭제된 레시피예요.",
          );
        }
      } catch (e) {
        if (live && !current.signal.aborted) {
          setRow(null);
          setMessage((e as Error).message);
        }
      }
    };
    void load();
    const focus = () => void load();
    window.addEventListener("focus", focus);
    window.addEventListener("pageshow", focus);
    const timer = setInterval(focus, 30000);
    return () => {
      live = false;
      controller?.abort();
      clearInterval(timer);
      window.removeEventListener("focus", focus);
      window.removeEventListener("pageshow", focus);
    };
  }, [id]);
  return (
    <main className="community-page">
      <Link href="/recipes/community">← 공개 레시피 목록</Link>
      {row ? (
        <>
          <h1>{row.document.title}</h1>
          <p>작성자 · {row.author_name}</p>
          <button onClick={() => setOpen(true)}>레시피 보기</button>
          {open && (
            <RecipeDialog
              recipe={toRecipe({
                id: row.id,
                document: row.document,
                user_id: "",
                revision: 0,
                photo_path: null,
                created_at: row.published_at,
                updated_at: row.updated_at,
              })}
              dictionary={dictionary}
              pantry={[]}
              saved={false}
              ready={false}
              onSave={() => {}}
              onClose={() => setOpen(false)}
              privateRecipe
              privatePhoto={
                row.public_photo_path
                  ? `/api/community/photo?id=${id}`
                  : undefined
              }
              authorName={row.author_name}
              shareId={id}
            />
          )}
        </>
      ) : (
        <p role="status">{message}</p>
      )}
    </main>
  );
}
