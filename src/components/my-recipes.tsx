"use client";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useState, useRef } from "react";
import { useAccount } from "./account-provider";
import { RecipeDialog } from "./recipe-detail-dialog";
import { IngredientAutocomplete } from "./ingredient-autocomplete";
import { createIngredientDictionary } from "@/features/ingredients/dictionary";
import { localIngredients } from "@/features/ingredients/data/local-ingredients";
import {
  newDraft,
  newIngredient,
  newStep,
  validateDraft,
  toRecipe,
  units,
  heats,
  type PrivateRecipe,
  type RecipeDraft,
} from "@/features/my-recipes/domain";
import { heatLabels } from "@/features/recipes/presentation";
import "./my-recipes.css";
const dictionary = createIngredientDictionary(localIngredients);
export function MyRecipes() {
  const account = useAccount();
  return (
    <main className="my-recipes">
      <Link href="/">← 레시피 탐색</Link>
      <h1>나만의 레시피</h1>
      <p>
        레시피는 처음에는 비공개예요. 원하는 레시피만 직접 공개할 수 있어요.
      </p>
      {account.status === "error" && (
        <p role="alert">
          {account.message}
          <button onClick={() => void account.refresh()}>다시 연결</button>
        </p>
      )}
      {account.identity ? (
        <div hidden={account.status !== "authenticated"}>
          <Workspace
            key={account.identity}
            owner={account.identity}
            active={account.status === "authenticated"}
            pantry={account.data?.pantry ?? []}
          />
        </div>
      ) : account.status === "loading" ? (
        <p role="status">로그인 확인 중…</p>
      ) : (
        <p>
          <Link href="/auth">로그인</Link> 후 작성할 수 있어요.{" "}
          {account.message}
        </p>
      )}
    </main>
  );
}
function Workspace({
  owner,
  pantry,
  active,
}: {
  owner: string;
  pantry: string[];
  active: boolean;
}) {
  const [rows, setRows] = useState<PrivateRecipe[]>([]),
    [loading, setLoading] = useState(true),
    [message, setMessage] = useState(""),
    [search, setSearch] = useState(""),
    [edit, setEdit] = useState<{
      id: string;
      revision: number | null;
      draft: RecipeDraft;
      photo_path: string | null;
    } | null>(null),
    [detail, setDetail] = useState<PrivateRecipe | null>(null),
    [busy, setBusy] = useState(false),
    [dirty, setDirty] = useState(false),
    [deleting, setDeleting] = useState<PrivateRecipe | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/my-recipes", { cache: "no-store", signal: controller.signal })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw Error(data.message);
        if (data.owner === owner) setRows(data.recipes);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setMessage(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [owner]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    const click = (e: MouseEvent) => {
      if (
        (e.target as HTMLElement).closest("a[href]") &&
        !confirm("저장하지 않은 내용을 버리고 이동할까요?")
      )
        e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);
  async function write(body: unknown) {
    const r = await fetch("/api/my-recipes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await r.json();
    if (!r.ok) throw Error(data.message);
    return data;
  }
  function replace(row: PrivateRecipe) {
    setRows((old) =>
      [row, ...old.filter((r) => r.id !== row.id)].sort((a, b) =>
        b.updated_at.localeCompare(a.updated_at),
      ),
    );
  }
  async function save() {
    if (!edit || busy) return;
    setMessage("");
    try {
      const document = validateDraft(edit.draft);
      setBusy(true);
      const data = await write({
        action: "save",
        id: edit.id,
        revision: edit.revision,
        document,
        expectedUserId: owner,
      });
      replace(data.recipe);
      setEdit({
        ...edit,
        revision: data.recipe.revision,
        draft: data.recipe.document,
      });
      setDirty(false);
      setMessage("레시피를 저장했어요. 사진도 추가할 수 있어요.");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function photo(file?: File) {
    if (!edit || edit.revision === null || busy) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.set("owner", owner);
      form.set("id", edit.id);
      form.set("revision", String(edit.revision));
      if (file) form.set("photo", file);
      else form.set("remove", "true");
      const r = await fetch("/api/my-recipes/photo", {
        method: "POST",
        body: form,
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.message);
      replace(data.recipe);
      setEdit({
        ...edit,
        revision: data.recipe.revision,
        photo_path: data.recipe.photo_path,
      });
      setMessage(data.warning || "사진을 변경했어요.");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function close() {
    if (!dirty || confirm("저장하지 않은 내용을 버릴까요?")) {
      setEdit(null);
      setDirty(false);
    }
  }
  const change = (draft: RecipeDraft) => {
    if (edit) {
      setEdit({ ...edit, draft });
      setDirty(true);
    }
  };
  const move = <T,>(items: T[], index: number, delta: number) => {
    const copy = [...items];
    [copy[index], copy[index + delta]] = [copy[index + delta], copy[index]];
    return copy;
  };
  return (
    <>
      {message && (
        <p role="status" className="my-notice">
          {message}
        </p>
      )}
      {edit ? (
        <>
          <button type="button" onClick={close} disabled={busy}>
            ← 목록으로
          </button>
          <h2>{edit.revision === null ? "새 레시피" : "레시피 수정"}</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <fieldset disabled={busy}>
              <legend>기본 정보 · * 필수</legend>
              <label>
                레시피 이름 *
                <input
                  required
                  maxLength={100}
                  value={edit.draft.title}
                  onChange={(e) =>
                    change({ ...edit.draft, title: e.target.value })
                  }
                />
              </label>
              <label>
                요리 소개
                <textarea
                  maxLength={2000}
                  value={edit.draft.description}
                  onChange={(e) =>
                    change({ ...edit.draft, description: e.target.value })
                  }
                />
              </label>
              <label>
                요리 종류 *
                <select
                  value={edit.draft.category}
                  onChange={(e) =>
                    change({ ...edit.draft, category: e.target.value })
                  }
                >
                  {[
                    "한식",
                    "일식",
                    "중식",
                    "양식",
                    "동남아",
                    "간단요리",
                    "기타",
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                기준 인분 *
                <select
                  value={edit.draft.base_servings}
                  onChange={(e) =>
                    change({
                      ...edit.draft,
                      base_servings: Number(e.target.value),
                    })
                  }
                >
                  {[1, 2, 4].map((x) => (
                    <option key={x} value={x}>
                      {x}인분
                    </option>
                  ))}
                </select>
              </label>
              <label>
                예상 조리 시간 (분, 선택)
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={edit.draft.minutes}
                  onChange={(e) =>
                    change({ ...edit.draft, minutes: e.target.value })
                  }
                />
              </label>
              <label>
                난이도 *
                <select
                  value={edit.draft.difficulty}
                  onChange={(e) =>
                    change({ ...edit.draft, difficulty: e.target.value })
                  }
                >
                  {["초보", "보통", "숙련"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            </fieldset>
            <fieldset disabled={busy}>
              <legend>재료 · 이름·수량·단위 필수</legend>
              <p id="ingredient-hint">
                수량 예: 0.5, 1~2, 약간, 적당량, 취향껏. 컵은 원문 용량을
                선택하세요.
              </p>
              {edit.draft.ingredients.map((item, index) => {
                const update = (patch: Partial<typeof item>) =>
                  change({
                    ...edit.draft,
                    ingredients: edit.draft.ingredients.map((v, i) =>
                      i === index ? { ...v, ...patch } : v,
                    ),
                  });
                return (
                  <fieldset key={index}>
                    <legend>재료 {index + 1}</legend>
                    <label htmlFor={`recipe-ingredient-${index}`}>
                      식재료 이름 *
                    </label>
                    <IngredientAutocomplete
                      inputId={`recipe-ingredient-${index}`}
                      value={item.name}
                      dictionary={dictionary}
                      error={false}
                      onChange={(name) => update({ name })}
                    />
                    <label>
                      수량 *
                      <input
                        required
                        maxLength={50}
                        value={item.quantity}
                        onChange={(e) => update({ quantity: e.target.value })}
                      />
                    </label>
                    <label>
                      단위
                      <select
                        value={item.unit}
                        onChange={(e) => update({ unit: e.target.value })}
                      >
                        {units.map((x) => (
                          <option key={x} value={x}>
                            {x || "정성적 표현 (단위 없음)"}
                          </option>
                        ))}
                      </select>
                    </label>
                    {item.unit === "컵" && (
                      <label>
                        컵 용량 기준
                        <select
                          value={item.cupMl}
                          onChange={(e) => update({ cupMl: e.target.value })}
                        >
                          <option value="200">1컵 = 200mL</option>
                          <option value="236.5882">1컵 ≈ 237mL</option>
                          <option value="240">1컵 = 240mL</option>
                          <option value="">원문 기준 불명</option>
                        </select>
                      </label>
                    )}
                    <label>
                      손질 방법 (선택)
                      <input
                        maxLength={500}
                        value={item.preparation}
                        onChange={(e) =>
                          update({ preparation: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={item.optional}
                        onChange={(e) => update({ optional: e.target.checked })}
                      />{" "}
                      선택 재료
                    </label>
                    <div className="my-actions">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() =>
                          change({
                            ...edit.draft,
                            ingredients: move(
                              edit.draft.ingredients,
                              index,
                              -1,
                            ),
                          })
                        }
                      >
                        재료 위로
                      </button>
                      <button
                        type="button"
                        disabled={index === edit.draft.ingredients.length - 1}
                        onClick={() =>
                          change({
                            ...edit.draft,
                            ingredients: move(edit.draft.ingredients, index, 1),
                          })
                        }
                      >
                        재료 아래로
                      </button>
                      <button
                        type="button"
                        disabled={edit.draft.ingredients.length === 1}
                        onClick={() =>
                          change({
                            ...edit.draft,
                            ingredients: edit.draft.ingredients.filter(
                              (_, i) => i !== index,
                            ),
                          })
                        }
                      >
                        재료 삭제
                      </button>
                    </div>
                  </fieldset>
                );
              })}
              <button
                type="button"
                disabled={edit.draft.ingredients.length >= 50}
                onClick={() =>
                  change({
                    ...edit.draft,
                    ingredients: [...edit.draft.ingredients, newIngredient()],
                  })
                }
              >
                재료 추가
              </button>
            </fieldset>
            <fieldset disabled={busy}>
              <legend>조리 과정 · 단계별 설명 필수</legend>
              {edit.draft.steps.map((step, index) => {
                const update = (patch: Partial<typeof step>) =>
                  change({
                    ...edit.draft,
                    steps: edit.draft.steps.map((v, i) =>
                      i === index ? { ...v, ...patch } : v,
                    ),
                  });
                return (
                  <fieldset key={index}>
                    <legend>{index + 1}단계</legend>
                    <label>
                      조리 설명 *
                      <textarea
                        required
                        maxLength={4000}
                        value={step.description}
                        onChange={(e) =>
                          update({ description: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      단계 시간 (분, 선택)
                      <input
                        type="number"
                        min={1}
                        max={1440}
                        value={step.minutes}
                        onChange={(e) => update({ minutes: e.target.value })}
                      />
                    </label>
                    <label>
                      불 세기 (선택)
                      <select
                        value={step.heat}
                        onChange={(e) =>
                          update({ heat: e.target.value as typeof step.heat })
                        }
                      >
                        {heats.map((x) => (
                          <option key={x} value={x}>
                            {heatLabels[x]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      완료 기준 (선택)
                      <textarea
                        maxLength={500}
                        value={step.doneness}
                        onChange={(e) => update({ doneness: e.target.value })}
                      />
                    </label>
                    <label>
                      주의사항 (선택)
                      <textarea
                        maxLength={500}
                        value={step.caution}
                        onChange={(e) => update({ caution: e.target.value })}
                      />
                    </label>
                    <div className="my-actions">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() =>
                          change({
                            ...edit.draft,
                            steps: move(edit.draft.steps, index, -1),
                          })
                        }
                      >
                        단계 위로
                      </button>
                      <button
                        type="button"
                        disabled={index === edit.draft.steps.length - 1}
                        onClick={() =>
                          change({
                            ...edit.draft,
                            steps: move(edit.draft.steps, index, 1),
                          })
                        }
                      >
                        단계 아래로
                      </button>
                      <button
                        type="button"
                        disabled={edit.draft.steps.length === 1}
                        onClick={() =>
                          change({
                            ...edit.draft,
                            steps: edit.draft.steps.filter(
                              (_, i) => i !== index,
                            ),
                          })
                        }
                      >
                        단계 삭제
                      </button>
                    </div>
                  </fieldset>
                );
              })}
              <button
                type="button"
                disabled={edit.draft.steps.length >= 30}
                onClick={() =>
                  change({
                    ...edit.draft,
                    steps: [...edit.draft.steps, newStep()],
                  })
                }
              >
                단계 추가
              </button>
            </fieldset>
            <button type="submit" disabled={busy}>
              {busy ? "저장 중…" : "비공개 저장"}
            </button>
          </form>
          <section>
            <h2>대표 사진 (선택)</h2>
            <p>
              레시피를 먼저 저장한 후 JPEG·PNG·WebP 사진 1장(최대 3MB)을
              추가하세요.
            </p>
            {edit.photo_path && (
              <Image
                unoptimized
                width={640}
                height={480}
                className="my-photo"
                alt="대표 사진"
                src={`/api/my-recipes/photo?id=${edit.id}&v=${edit.revision}`}
              />
            )}
            <label>
              사진 선택
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={busy || edit.revision === null || dirty}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void photo(file);
                  e.target.value = "";
                }}
              />
            </label>
            <button
              type="button"
              disabled={!edit.photo_path || busy || dirty}
              onClick={() => void photo()}
            >
              사진 삭제
            </button>
            {dirty && <p>내용을 저장한 후 사진을 변경할 수 있어요.</p>}
          </section>
        </>
      ) : (
        <>
          <button
            onClick={() => {
              setEdit({
                id: crypto.randomUUID(),
                revision: null,
                draft: newDraft(),
                photo_path: null,
              });
              setMessage("");
            }}
          >
            새 레시피 작성
          </button>
          <label>
            내 레시피 검색
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <p>최근 수정순</p>
          {loading ? (
            <p role="status">불러오는 중…</p>
          ) : (
            <ul className="my-list">
              {rows
                .filter((r) =>
                  (
                    r.document.title +
                    " " +
                    r.document.ingredients.map((i) => i.name).join(" ")
                  ).includes(search),
                )
                .map((row) => (
                  <li key={row.id}>
                    <h2>{row.document.title}</h2>
                    <p>
                      공개 상태 ·{" "}
                      {row.visibility === "public" ? "공개" : "비공개"}
                    </p>
                    {row.visibility === "public" && (
                      <Link
                        href={`/recipes/community/${row.id}`}
                        prefetch={false}
                      >
                        공개 페이지 보기
                      </Link>
                    )}
                    <button
                      disabled={busy}
                      onClick={async () => {
                        const visibility =
                          row.visibility === "public" ? "private" : "public";
                        if (
                          !confirm(
                            visibility === "public"
                              ? "레시피 내용·사진·표시 이름을 누구나 볼 수 있도록 공개할까요?"
                              : "비공개로 바꾸면 기존 공유 링크의 새 조회가 차단됩니다. 변경할까요?",
                          )
                        )
                          return;
                        setBusy(true);
                        try {
                          const response = await fetch(
                            "/api/my-recipes/visibility",
                            {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                id: row.id,
                                revision: row.revision,
                                visibility,
                                expectedUserId: owner,
                              }),
                            },
                          );
                          const data = await response.json();
                          if (!response.ok) throw Error(data.message);
                          replace(data.recipe);
                          setMessage(data.message + " " + (data.warning || ""));
                        } catch (e) {
                          setMessage((e as Error).message);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      {row.visibility === "public"
                        ? "비공개로 변경"
                        : "공개하기"}
                    </button>
                    <p>{row.document.description}</p>
                    <time>
                      {new Date(row.updated_at).toLocaleString("ko-KR")}
                    </time>
                    <div className="my-actions">
                      <button onClick={() => setDetail(row)}>상세 보기</button>
                      <button
                        onClick={() => {
                          setEdit({
                            id: row.id,
                            revision: row.revision,
                            draft: structuredClone(row.document),
                            photo_path: row.photo_path,
                          });
                          setMessage("");
                        }}
                      >
                        수정
                      </button>
                      <button onClick={() => setDeleting(row)}>삭제</button>
                    </div>
                  </li>
                ))}
            </ul>
          )}
          {!loading && rows.length === 0 && <p>아직 작성한 레시피가 없어요.</p>}
        </>
      )}
      {!edit && (
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await fetch("/api/my-recipes/cleanup", {
                method: "POST",
                headers: { "X-Expected-User": owner },
              });
              const data = await r.json();
              setMessage(data.message);
            } catch {
              setMessage("사진 정리를 완료하지 못했어요.");
            } finally {
              setBusy(false);
            }
          }}
        >
          사용하지 않는 사진 정리
        </button>
      )}
      {detail && active && (
        <RecipeDialog
          recipe={toRecipe(detail)}
          dictionary={dictionary}
          pantry={pantry}
          saved={false}
          ready={false}
          onSave={() => {}}
          onClose={() => setDetail(null)}
          privatePhoto={
            detail.photo_path
              ? `/api/my-recipes/photo?id=${detail.id}&v=${detail.revision}`
              : undefined
          }
          privateRecipe
        />
      )}
      {deleting && active && (
        <DeleteConfirmation onClose={() => setDeleting(null)}>
          <p>‘{deleting.document.title}’을 삭제할까요? 되돌릴 수 없어요.</p>
          <button autoFocus disabled={busy} onClick={() => setDeleting(null)}>
            취소
          </button>
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const data = await write({
                  action: "delete",
                  id: deleting.id,
                  revision: deleting.revision,
                  expectedUserId: owner,
                });
                setRows(rows.filter((r) => r.id !== deleting.id));
                setDeleting(null);
                setMessage(data.warning || "삭제했어요.");
              } catch (e) {
                setMessage((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            삭제 확인
          </button>
        </DeleteConfirmation>
      )}
    </>
  );
}

function DeleteConfirmation({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="my-confirm"
      aria-label="레시피 삭제 확인"
      onClose={onClose}
    >
      {children}
    </dialog>
  );
}
