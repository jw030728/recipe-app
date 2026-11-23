"use client";

import { useCallback, useMemo, useState, useEffect } from "react";
import { recipeReturn } from "@/features/auth/recipe-return";
import type { ServingSelection } from "@/features/recipes/servings";
import { useSavedCommunity } from "@/features/community/use-saved-community";
import { toRecipe } from "@/features/my-recipes/domain";
import { homeView, type HomeView } from "@/features/navigation/mobile";
import {
  useHomeLocation,
  navigateHome,
} from "@/features/navigation/home-location";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { useAccount } from "./account-provider";
import { isSavedIds } from "@/features/account/domain";
import {
  ArrowDownWideNarrow,
  ArrowRight,
  Bookmark,
  ChefHat,
  Check,
  Clock3,
  CookingPot,
  Home,
  Leaf,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  Users,
  X,
} from "lucide-react";
import {
  addIngredient,
  initialPantry,
  isPantry,
} from "@/features/pantry/domain";
import {
  filterRecipes,
  matchIngredients,
  recommendRecipes,
} from "@/features/recipes/domain";
import type { Recipe, RecipeCategory } from "@/features/recipes/types";
import { useLocalStorage } from "@/lib/use-local-storage";
import { DishIllustration } from "./dish-illustration";
import { RecipeDialog } from "./recipe-detail-dialog";
import {
  formatRecipeTime,
  ingredientNames as recipeIngredientNames,
} from "@/features/recipes/presentation";
import { IngredientAutocomplete } from "./ingredient-autocomplete";
import {
  canonicalizeIngredientNames,
  createIngredientDictionary,
} from "@/features/ingredients/dictionary";
import type {
  Ingredient,
  IngredientDictionary,
} from "@/features/ingredients/types";

import "./home-explore.css";
import "./pantry-mobile.css";

type View = HomeView;
const categories: (RecipeCategory | "전체")[] = [
  "전체",
  "한식",
  "양식",
  "일식",
  "중식",
  "동남아",
  "간단요리",
  "기타",
];
const emptySaved: string[] = [];

type RecipeAppProps = { recipes: Recipe[]; ingredients: Ingredient[] };

export function RecipeApp(props: RecipeAppProps) {
  const account = useAccount();
  // Draft inputs and dialogs must not survive an account change in another tab.
  return <RecipeAppContent key={account.identity ?? "guest"} {...props} />;
}

function RecipeAppContent({ recipes, ingredients }: RecipeAppProps) {
  const account = useAccount();
  const guest = account.status === "guest";
  const displayName =
    account.status === "authenticated"
      ? account.data?.profile.displayName?.trim() || "내 계정"
      : "내 계정";
  const needsOnboarding =
    account.status === "authenticated" &&
    account.data?.preferencesAvailable &&
    (!account.data.preferences ||
      account.data.preferences.onboardingStatus === "incomplete");
  const dictionary = useMemo(
    () => createIngredientDictionary(ingredients),
    [ingredients],
  );
  const restorePantry = useCallback(
    (values: string[]) => canonicalizeIngredientNames(values, dictionary),
    [dictionary],
  );
  const locationKey = useHomeLocation();
  const view = homeView(
    new URLSearchParams(locationKey.split("?")[1]).get("view"),
  );
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<RecipeCategory | "전체">("전체");
  const [recommended, setRecommended] = useState(false);
  const [selected, setSelected] = useState<Recipe | null>(null);
  const [returnServings, setReturnServings] = useState<ServingSelection>();
  useEffect(() => {
    if (account.status !== "authenticated" && account.status !== "guest")
      return;
    const target = recipeReturn(location.pathname + location.search);
    if (!target || !location.search.includes("recipe=")) return;
    const recipe = recipes.find((r) => r.id === target.recipeId);
    if (recipe) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Restore a validated recipe return URL once authentication settles.
      setSelected(recipe);
      setReturnServings(target.servings);
    }
    history.replaceState(history.state, "", "/");
  }, [account.status, recipes]);

  const [ingredient, setIngredient] = useState("");
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const localPantry = useLocalStorage(
    "hankki:pantry:v1",
    initialPantry,
    isPantry,
    restorePantry,
    guest,
  );
  const localSaved = useLocalStorage(
    "hankki:saved:v1",
    emptySaved,
    isSavedIds,
    undefined,
    guest,
  );
  const pantry = {
    value: guest ? localPantry.value : (account.data?.pantry ?? []),
    ready:
      !account.busy &&
      (guest ? localPantry.ready : account.status === "authenticated"),
    storageError: guest && localPantry.storageError,
  };
  const saved = {
    value: guest ? localSaved.value : (account.data?.saved ?? []),
    ready:
      !account.busy &&
      (guest ? localSaved.ready : account.status === "authenticated"),
    storageError: guest && localSaved.storageError,
  };

  const router = useRouter();
  const community = useSavedCommunity(
    account.status === "authenticated" ? account.data?.user.id : undefined,
  );
  const [communityBusy, setCommunityBusy] = useState(false);
  const publicMap = new Map(community.rows.map((row) => [row.id, row]));
  const publicRecipes = community.rows.map((row) => ({
    ...toRecipe({
      ...row,
      user_id: "",
      revision: 0,
      photo_path: null,
      created_at: row.published_at,
    }),
    id: row.id,
  }));
  const totalSaved = saved.value.length + community.rows.length;
  const source =
    view === "saved"
      ? [
          ...recipes.filter((recipe) => saved.value.includes(recipe.id)),
          ...publicRecipes,
        ]
      : recipes;
  const filtered = filterRecipes(source, query, category, dictionary);
  const visible = recommended
    ? recommendRecipes(filtered, pantry.value, dictionary)
    : filtered;

  function navigate(next: View) {
    const href = next === "home" ? "/" : `/?view=${next}`;
    if (!navigateHome(href)) router.push(href, { scroll: false });
    setNotice("");
  }

  async function toggleSave(recipe: Recipe) {
    if (publicMap.has(recipe.id)) {
      setCommunityBusy(true);
      try {
        const r = await fetch("/api/community/interactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: recipe.id,
            action: "unsave",
            owner: account.data?.user.id,
          }),
        });
        if (!r.ok) throw Error();
        window.dispatchEvent(new Event("hankki:saved-changed"));
        community.refresh();
        setNotice(`${recipe.title} 저장을 해제했어요.`);
      } catch {
        setNotice("저장을 해제하지 못했어요. 다시 시도해 주세요.");
      } finally {
        setCommunityBusy(false);
      }
      return;
    }
    const exists = saved.value.includes(recipe.id);
    if (guest)
      localSaved.update(
        exists
          ? saved.value.filter((id) => id !== recipe.id)
          : [...saved.value, recipe.id],
      );
    else if (
      !(await account.mutate({
        action: exists ? "unsave-recipe" : "save-recipe",
        recipeId: recipe.id,
      }))
    )
      return;
    setNotice(
      exists
        ? `${recipe.title} 저장을 해제했어요.`
        : `${recipe.title} 레시피를 저장했어요.`,
    );
  }

  async function submitIngredient(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    const result = addIngredient(pantry.value, ingredient, dictionary);
    setFormError(result.error ?? "");
    if (!result.error) {
      if (guest) localPantry.update(result.items);
      else if (
        !(await account.mutate({ action: "add-ingredient", name: ingredient }))
      )
        return;
      setIngredient("");
      setNotice("냉장고에 재료를 추가했어요.");
    }
  }

  async function removeIngredient(name: string) {
    setNotice("");
    if (guest) localPantry.update(pantry.value.filter((item) => item !== name));
    else if (!(await account.mutate({ action: "remove-ingredient", name })))
      return;
    setNotice(`${name} 재료를 삭제했어요.`);
  }

  const searchControl = (
    <form
      className="recipe-controls"
      onSubmit={(e) => {
        e.preventDefault();
        if (view === "home") navigate("recipes");
      }}
    >
      <label className="search-box">
        <Search size={19} />
        <span className="sr-only">레시피 또는 재료 검색</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="요리 이름이나 재료를 검색해 보세요"
        />
        {query && (
          <button
            type="button"
            className="search-clear"
            aria-label="검색어 지우기"
            onClick={() => setQuery("")}
          >
            <X size={18} />
          </button>
        )}
      </label>
      {view === "home" && (
        <button className="ui-button" type="submit">
          검색
        </button>
      )}
      {view !== "home" && (
        <button
          type="button"
          className={`sort-button ${recommended ? "selected" : ""}`}
          aria-pressed={recommended}
          onClick={() => setRecommended(!recommended)}
        >
          {recommended ? (
            <ArrowDownWideNarrow size={17} />
          ) : (
            <SlidersHorizontal size={17} />
          )}
          <span>{recommended ? "재료 일치순" : "기본 순서"}</span>
        </button>
      )}
    </form>
  );
  return (
    <div className="app-shell" data-view={view}>
      <a href="#main" className="skip-link">
        본문으로 바로가기
      </a>
      <header className="site-header">
        <button
          className="brand"
          onClick={() => navigate("home")}
          aria-label="한끼 홈"
        >
          <span className="brand-icon">
            <CookingPot size={24} strokeWidth={1.8} />
          </span>
          <span>
            한끼<span className="brand-dot">.</span>
          </span>
        </button>
        <nav className="main-nav" aria-label="주 메뉴">
          {[
            { id: "home" as const, name: "레시피 탐색", icon: Home },
            { id: "pantry" as const, name: "내 냉장고", icon: Leaf },
            { id: "saved" as const, name: "저장한 레시피", icon: Bookmark },
          ].map(({ id, name, icon: Icon }) => (
            <button
              key={id}
              disabled={account.status === "loading"}
              onClick={() => navigate(id)}
              aria-current={view === id ? "page" : undefined}
              className={view === id ? "nav-item active" : "nav-item"}
            >
              <Icon size={19} />
              <span>{name}</span>
              {id === "saved" && totalSaved > 0 && (
                <span className="nav-count">{totalSaved}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="account-controls">
          <span className="sample-badge">
            <span />
            샘플 레시피
          </span>
          <Link
            className="account-nav-link"
            href={guest ? "/auth" : "/account"}
            aria-label={
              account.status === "loading"
                ? "계정 확인 중"
                : guest
                  ? "로그인"
                  : "내 계정"
            }
            title={account.status === "authenticated" ? displayName : undefined}
          >
            {account.status === "loading"
              ? "계정 확인 중"
              : guest
                ? "로그인"
                : displayName}
          </Link>
        </div>
      </header>

      {account.message && (
        <aside className="account-notice" role="alert">
          {account.message}
          <button
            className="account-link-button"
            onClick={() => {
              void account.refresh();
            }}
          >
            다시 확인
          </button>
          <Link href="/auth">로그인</Link>
        </aside>
      )}
      {account.busy && (
        <p className="account-notice" role="status">
          내 계정에 저장하고 있어요…
        </p>
      )}

      <main id="main" className="main-content">
        {(pantry.storageError || saved.storageError) && (
          <p role="alert" className="storage-warning">
            브라우저에 저장할 수 없어 이번 방문에서만 변경 내용이 유지돼요.
          </p>
        )}

        {view === "home" && (
          <>
            <section className="home-welcome greeting">
              <h1>
                오늘도, 잘 챙겨 먹어요<span className="text-orange">.</span>
              </h1>
              <p>나를 위한 맛있는 시간, 한끼와 함께 시작해요.</p>
            </section>
            {searchControl}
            {category !== "전체" && (
              <p className="home-filter-note">
                선택한 종류: {category}
                <button onClick={() => setCategory("전체")}>
                  카테고리 초기화
                </button>
              </p>
            )}
            <div className="home-shortcuts" aria-label="자주 쓰는 기능">
              <button className="ui-card" onClick={() => navigate("pantry")}>
                <Leaf size={20} />
                <span>
                  <strong>내 냉장고 열어보기</strong>
                  <small>보유 재료 {pantry.value.length}개 관리</small>
                </span>
              </button>
              <button
                className="ui-card"
                onClick={() => {
                  setRecommended(true);
                  setQuery("");
                  setCategory("전체");
                  navigate("recipes");
                }}
              >
                <Sparkles size={20} />
                <span>
                  <strong>냉장고 재료로 추천</strong>
                  <small>기존 재료 일치순으로 살펴봐요</small>
                </span>
              </button>
            </div>
            <nav className="home-quick-links" aria-label="빠른 탐색">
              <Link
                className="community-explore-button"
                href="/recipes/community"
              >
                공개 레시피 둘러보기 <ArrowRight size={15} />
              </Link>
              <Link href="/my-recipes" aria-label="내가 작성한 레시피">
                나의 레시피
              </Link>
            </nav>
          </>
        )}

        {needsOnboarding && (
          <section
            className="onboarding-guide"
            aria-labelledby="onboarding-guide-title"
          >
            <h2 id="onboarding-guide-title">나에게 맞는 한끼를 준비해요</h2>
            <p>
              선호하는 요리와 재료를 알려주세요. 알레르기 정보는 선택 사항이며,
              설정은 언제든 변경하거나 지울 수 있어요.
            </p>
            <Link className="primary-button" href="/onboarding">
              취향 설정 시작하기
            </Link>
          </section>
        )}

        {view === "pantry" ? (
          <section className="pantry-page">
            <div className="page-heading">
              <span className="section-kicker">MY LITTLE KITCHEN</span>
              <h1>나의 냉장고</h1>
              <p>있는 재료부터, 맛있는 한끼를 찾아봐요.</p>
            </div>
            <div className="pantry-layout">
              <div className="pantry-panel">
                <div className="panel-heading">
                  <h2>
                    <Leaf size={21} /> 보관 중인 재료
                  </h2>
                  <span
                    aria-label={`등록 재료 ${pantry.value.length}개, 최대 50개`}
                  >
                    {pantry.ready
                      ? `${pantry.value.length} / 50개`
                      : "불러오는 중"}
                  </span>
                </div>
                <form onSubmit={submitIngredient} className="ingredient-form">
                  <label htmlFor="ingredient">재료 추가</label>
                  <div className="input-row">
                    <IngredientAutocomplete
                      value={pantry.ready ? ingredient : ""}
                      disabled={!pantry.ready}
                      onChange={(value) => {
                        setIngredient(value);
                        setFormError("");
                      }}
                      dictionary={dictionary}
                      error={!!formError}
                    />
                    <button
                      type="submit"
                      className="primary-button"
                      disabled={!pantry.ready}
                    >
                      <Plus size={18} /> 추가
                    </button>
                  </div>
                  <p id="ingredient-hint" className="form-hint">
                    수량 없이 이름만 입력해 주세요. 추천을 선택한 뒤 추가를
                    눌러요. 최대 20자
                  </p>
                  {formError && (
                    <p
                      id="ingredient-error"
                      role="alert"
                      className="form-error"
                    >
                      {formError}
                    </p>
                  )}
                </form>
                {notice && (
                  <p className="pantry-feedback" role="status">
                    {notice}
                  </p>
                )}
                <div className="pantry-recommend">
                  <div>
                    <strong>냉장고 재료로 뭘 만들까요?</strong>
                    <p>보유 재료 일치율로 기존 레시피를 정렬해요.</p>
                  </div>
                  <button
                    className="primary-button"
                    onClick={() => {
                      navigate("recipes");
                      setRecommended(true);
                    }}
                  >
                    내 재료로 레시피 찾기 <ArrowRight size={17} />
                  </button>
                </div>
                <div
                  className="ingredient-list"
                  role="group"
                  aria-label="보관 중인 재료"
                >
                  {pantry.value.map((name) => (
                    <span className="ingredient-chip" key={name}>
                      <Sprout size={16} />
                      {name}
                      <button
                        aria-label={`${name} 삭제`}
                        disabled={!pantry.ready}
                        onClick={() => {
                          void removeIngredient(name);
                        }}
                      >
                        <X size={15} />
                      </button>
                    </span>
                  ))}
                </div>
                {pantry.ready && pantry.value.length === 0 && (
                  <p className="pantry-empty">
                    냉장고가 비었어요. 첫 재료를 추가해 보세요.
                  </p>
                )}
              </div>
            </div>
          </section>
        ) : (
          <section
            className="recipe-section"
            id="recipes"
            aria-labelledby="recipe-heading"
          >
            {view === "saved" && (
              <nav className="collection-destinations" aria-label="보관함 메뉴">
                <Link
                  className="ui-card"
                  href="/?view=saved"
                  aria-current="page"
                >
                  <strong>저장한 레시피</strong>
                  <span>기본·공개 레시피 저장 목록</span>
                </Link>
                <Link className="ui-card" href="/my-recipes">
                  <strong>내가 작성한 레시피</strong>
                  <span>나만의 레시피 관리 및 새 레시피 작성</span>
                </Link>
              </nav>
            )}
            {view === "recipes" && (
              <nav
                className="recipe-destinations"
                aria-label="레시피 탐색 경로"
              >
                <a className="ui-button" href="#recipes">
                  기본 레시피
                </a>
                <Link className="ui-button" href="/recipes/community">
                  공개 레시피 둘러보기
                </Link>
              </nav>
            )}
            <div className="section-heading">
              <div>
                <span className="section-kicker">
                  {view === "saved"
                    ? "YOUR RECIPE COLLECTION"
                    : "A RECIPE FOR YOUR DAY"}
                </span>
                <h2 id="recipe-heading">
                  {view === "saved"
                    ? "저장한 레시피"
                    : view === "home"
                      ? "오늘의 한끼"
                      : "레시피 탐색"}
                  <span
                    className="heading-count"
                    aria-live={view === "home" ? "polite" : undefined}
                  >
                    {view === "home" ? visible.length : source.length}
                  </span>
                </h2>
                <p>
                  {view === "saved"
                    ? "다시 만들고 싶은 맛있는 순간을 모아두세요."
                    : view === "home"
                      ? "마음에 드는 요리로 오늘의 한 끼를 시작해요."
                      : "검색과 카테고리로 원하는 요리를 찾아보세요."}
                </p>
              </div>
              {view === "home" ? (
                <button
                  className="ui-button"
                  onClick={() => navigate("recipes")}
                >
                  전체 보기 <ArrowRight size={15} />
                </button>
              ) : (
                <span className="collection-note">
                  <ChefHat size={16} /> 집에서 만드는 소소한 행복
                </span>
              )}
            </div>
            {view !== "home" && searchControl}
            {view !== "home" && (
              <>
                <div className="filter-row">
                  <div
                    className="category-list"
                    role="group"
                    aria-label="요리 종류"
                  >
                    {categories.map((item) => (
                      <button
                        key={item}
                        aria-pressed={category === item}
                        className={
                          category === item ? "category active" : "category"
                        }
                        onClick={() => setCategory(item)}
                      >
                        {item === "전체" && <CookingPot size={15} />}
                        {item}
                      </button>
                    ))}
                  </div>
                  <span className="result-count" aria-live="polite">
                    {visible.length}개의 레시피
                  </span>
                </div>
              </>
            )}
            {recommended && (
              <p className="recommend-explanation">
                <Sparkles size={14} /> 보유 재료 일치율순 · 동률은 출처 참고
                시간순이며 미기재는 뒤에 표시해요. AI를 사용하지 않는 샘플
                추천입니다.
              </p>
            )}
            {view === "saved" && community.loading && (
              <p role="status">공개 저장 목록을 확인하고 있어요…</p>
            )}
            {view === "saved" && community.error && (
              <p role="alert">
                {community.error}{" "}
                <button onClick={community.refresh}>다시 시도</button>
              </p>
            )}
            {visible.length > 0 ? (
              <div className="recipe-grid">
                {visible.map((recipe) => (
                  <RecipeCard
                    key={recipe.id}
                    recipe={recipe}
                    dictionary={dictionary}
                    saved={
                      saved.value.includes(recipe.id) ||
                      publicMap.has(recipe.id)
                    }
                    publicRecipe={publicMap.has(recipe.id)}
                    photo={
                      publicMap.get(recipe.id)?.public_photo_path
                        ? `/api/community/photo?id=${recipe.id}`
                        : undefined
                    }
                    ready={saved.ready && !communityBusy}
                    onSave={() => toggleSave(recipe)}
                    onOpen={() =>
                      publicMap.has(recipe.id)
                        ? router.push(`/recipes/community/${recipe.id}`)
                        : (setReturnServings(undefined), setSelected(recipe))
                    }
                    matchedCount={
                      recommended
                        ? matchIngredients(recipe, pantry.value, dictionary)
                            .matched.length
                        : undefined
                    }
                  />
                ))}
              </div>
            ) : view === "saved" &&
              (community.loading || community.error) ? null : (
              <div className="empty-state">
                <Bookmark size={34} strokeWidth={1.3} />
                <h3>
                  {view === "saved" && source.length === 0
                    ? "아직 저장한 레시피가 없어요"
                    : "딱 맞는 레시피를 찾지 못했어요"}
                </h3>
                {(query || category !== "전체") && (
                  <button
                    className="ui-button"
                    onClick={() => {
                      setQuery("");
                      setCategory("전체");
                    }}
                  >
                    검색 및 필터 초기화
                  </button>
                )}
                <p>
                  {view === "saved" && source.length === 0
                    ? "마음에 드는 레시피의 북마크를 눌러보세요."
                    : "다른 재료를 검색하거나 요리 종류를 바꿔보세요."}
                </p>
                <button
                  className="primary-button"
                  onClick={() => {
                    setQuery("");
                    setCategory("전체");
                    navigate("recipes");
                    setRecommended(false);
                  }}
                >
                  전체 레시피 보기 <ArrowRight size={16} />
                </button>
              </div>
            )}
          </section>
        )}
        <footer className="site-footer">
          <span>
            <CookingPot size={16} /> 한끼씩, 더 맛있는 일상.
          </span>
          <span>
            샘플 레시피 ·{" "}
            {account.status === "authenticated"
              ? "내 계정에 저장돼요"
              : guest
                ? "이 브라우저에만 저장돼요"
                : "계정 연결 확인 중"}
          </span>
        </footer>
      </main>
      <p className="sr-only" role="status">
        {view !== "pantry" && (pantry.ready || saved.ready) ? notice : ""}
      </p>
      {selected && (
        <RecipeDialog
          recipe={selected}
          initialServings={returnServings}
          dictionary={dictionary}
          pantry={pantry.value}
          saved={saved.value.includes(selected.id)}
          ready={saved.ready && !communityBusy}
          onSave={() => toggleSave(selected)}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

function RecipeCard({
  recipe,
  saved,
  ready,
  onSave,
  onOpen,
  matchedCount,
  dictionary,
  publicRecipe,
  photo,
}: {
  recipe: Recipe;
  saved: boolean;
  ready: boolean;
  onSave: () => void;
  onOpen: () => void;
  matchedCount?: number;
  publicRecipe?: boolean;
  photo?: string;
  dictionary: IngredientDictionary;
}) {
  const ingredientNames = canonicalizeIngredientNames(
    recipeIngredientNames(recipe),
    dictionary,
  );
  return (
    <article className="recipe-card">
      <div className="card-visual" style={{ backgroundColor: recipe.color }}>
        <button
          className="open-recipe"
          onClick={onOpen}
          aria-label={`${recipe.title} 레시피 보기`}
        >
          {photo ? (
            <Image
              unoptimized
              src={photo}
              width={480}
              height={280}
              alt={`${recipe.title} 대표 사진`}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : (
            <DishIllustration kind={recipe.illustration} />
          )}
        </button>
        <span className="time-badge" title={formatRecipeTime(recipe)}>
          <Clock3 size={12} />
          {formatRecipeTime(recipe, true)}
        </span>
        <button
          className={`save-button ${saved ? "is-saved" : ""}`}
          aria-label={`${recipe.title} ${saved ? "저장 해제" : "저장"}`}
          aria-pressed={saved}
          disabled={!ready}
          onClick={onSave}
        >
          <Bookmark size={18} fill={saved ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="card-body">
        <span className="recipe-category">
          {publicRecipe && (
            <small className="public-recipe-badge">공개 레시피 · </small>
          )}
          {recipe.category} <span>·</span> {recipe.difficulty}
        </span>
        <h3>
          <button onClick={onOpen}>{recipe.title}</button>
        </h3>
        <p>{recipe.description}</p>
        <div className="card-meta">
          <span>
            <Users size={13} />
            {recipe.servings}인분
          </span>
          {matchedCount !== undefined ? (
            <span className="match-badge">
              <Check size={13} />
              재료 {matchedCount}/{ingredientNames.length}개
            </span>
          ) : (
            <span>{ingredientNames.slice(0, 3).join(" · ")}</span>
          )}
        </div>
      </div>
    </article>
  );
}
