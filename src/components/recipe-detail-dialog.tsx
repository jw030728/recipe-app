"use client";
import { recipeLoginHref, recipeReturn } from "@/features/auth/recipe-return";
import { CookingAssistant } from "./cooking-assistant";
import { CommunityInteractions } from "./community-interactions";
import { ShareRecipeLink } from "./share-recipe-link";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  Clock3,
  Flame,
  Info,
  TriangleAlert,
  Users,
  X,
} from "lucide-react";
import type { IngredientDictionary } from "@/features/ingredients/types";
import type { Recipe, RecipeIngredient } from "@/features/recipes/types";
import {
  formatMeasurement,
  measurementProse,
} from "@/features/recipes/measurement";
import {
  formatRecipeTime,
  formatStepTime,
  heatLabels,
} from "@/features/recipes/presentation";
import { cookingSourceById } from "@/features/recipes/data/sources";
import { DishIllustration } from "./dish-illustration";
import {
  initialRecipeServings,
  isServingSelection,
  recipeBaseServings,
  scaledRecipeIngredients,
  SERVING_OPTIONS,
  type ServingSelection,
} from "@/features/recipes/servings";
import "./recipe-servings.css";
import "./recipe-detail-mobile.css";

interface Props {
  initialServings?: ServingSelection;
  authorName?: string;
  shareId?: string;
  privateRecipe?: boolean;
  privatePhoto?: string;
  recipe: Recipe;
  dictionary: IngredientDictionary;
  pantry: string[];
  saved: boolean;
  ready: boolean;
  onSave(): void;
  onClose(): void;
}

function MeasurementAmount({ item }: { item: RecipeIngredient }) {
  const display = formatMeasurement(item.quantity, item.unit, item.measurement);
  const values =
    typeof item.quantity === "number"
      ? [item.quantity]
      : item.quantity && typeof item.quantity === "object"
        ? [item.quantity.min, item.quantity.max]
        : [];
  const splitEgg =
    item.ingredientId === "egg" &&
    item.unit === "개" &&
    values.some(
      (value) =>
        Number.isFinite(value) && value > 0 && !Number.isInteger(value),
    );
  return (
    <>
      <span className="measurement-value">{display.text}</span>
      {display.equivalent && (
        <span className="measurement-equivalent">({display.equivalent})</span>
      )}
      {splitEgg && (
        <span className="measurement-note">
          나눠 쓸 때는 풀어 고르게 섞어 계량하세요. 모양을 유지하는 조리는
          나누기 어려워요.
        </span>
      )}
    </>
  );
}

export function RecipeDialog(props: Props) {
  // A different recipe gets fresh local UI state. Closing unmounts this component,
  // so reopening the same recipe also starts at its own base selection.
  return <RecipeDialogContent key={props.recipe.id} {...props} />;
}

function RecipeDialogContent({
  recipe,
  dictionary,
  pantry,
  saved,
  ready,
  onSave,
  onClose,
  privateRecipe,
  privatePhoto,
  authorName,
  shareId,
  initialServings,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const servingsId = useId();
  const baseServings = recipeBaseServings(recipe.base_servings);
  const [selectedServings, setSelectedServings] = useState<ServingSelection>(
    () => {
      if (initialServings) return initialServings;
      const target =
        typeof window === "undefined"
          ? null
          : recipeReturn(location.pathname + location.search);
      return target?.recipeId === recipe.id.replace(/^user:/, "") &&
        target.servings
        ? target.servings
        : initialRecipeServings(recipe.base_servings);
    },
  );
  const authHref = shareId
    ? recipeLoginHref(shareId, selectedServings, true)
    : !privateRecipe
      ? recipeLoginHref(recipe.id, selectedServings)
      : "/auth";
  const displayedIngredients = scaledRecipeIngredients(
    recipe,
    selectedServings,
  );
  const availableKeys = new Set(pantry.map(dictionary.key));
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    const target = recipeReturn(location.pathname + location.search);
    if (
      target?.recipeId === recipe.id.replace(/^user:/, "") &&
      location.pathname.startsWith("/recipes/community/") &&
      target.servings
    )
      history.replaceState(history.state, "", location.pathname);
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = original;
    };
  }, [recipe.id]);

  return (
    <dialog
      className="recipe-dialog"
      ref={ref}
      onClose={onClose}
      aria-labelledby="detail-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) ref.current?.close();
      }}
    >
      <div className="dialog-content">
        <div className="detail-toolbar">
          <span>한끼 요리 안내</span>
          <button
            className="dialog-close"
            aria-label="레시피 닫기"
            onClick={() => ref.current?.close()}
          >
            <X size={21} />
          </button>
        </div>
        <div
          className="detail-visual"
          style={{ backgroundColor: recipe.color }}
        >
          {privatePhoto ? (
            <Image
              unoptimized
              width={640}
              height={480}
              src={privatePhoto}
              alt={`${recipe.title} 대표 사진`}
              style={{ width: "100%", height: "100%", objectFit: "contain" }}
            />
          ) : (
            <DishIllustration kind={recipe.illustration} />
          )}
        </div>
        <div className="detail-body">
          <span className="section-kicker">
            {recipe.category} · {recipe.difficulty}
          </span>
          <h2 id="detail-title">{recipe.title}</h2>
          <p>{recipe.description}</p>
          {authorName && <p>작성자 · {authorName}</p>}
          <div className="detail-meta">
            <span>
              <Clock3 size={16} />
              {formatRecipeTime(recipe)}
            </span>
            <span>
              <Users size={16} />
              {selectedServings}인분
            </span>
            {!privateRecipe && (
              <button
                className="detail-save"
                disabled={!ready}
                aria-pressed={saved}
                onClick={onSave}
              >
                <Bookmark size={17} fill={saved ? "currentColor" : "none"} />
                {saved ? "저장됨" : "레시피 저장"}
              </button>
            )}
          </div>
          <div className="recipe-servings">
            <label htmlFor={servingsId}>재료 분량</label>
            <select
              id={servingsId}
              aria-describedby={`${servingsId}-help`}
              value={selectedServings}
              onChange={(event) => {
                const next = Number(event.target.value);
                if (isServingSelection(next)) setSelectedServings(next);
              }}
            >
              {SERVING_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {value}인분
                </option>
              ))}
            </select>
            <span>원본 기준 {baseServings}인분</span>
          </div>
          <CookingAssistant
            authHref={authHref}
            recipeId={recipe.id}
            title={recipe.title}
            servings={selectedServings}
          />
          <nav className="detail-sections" aria-label="조리 안내 바로가기">
            <a href="#recipe-ingredients-heading">재료 보기</a>
            <a href="#cooking-steps-heading">조리 순서 보기</a>
          </nav>
          {shareId && (
            <div className="community-share">
              <ShareRecipeLink id={shareId} />
              <CommunityInteractions id={shareId} authHref={authHref} />
            </div>
          )}
          <p id={`${servingsId}-help`} className="form-hint">
            인분 선택은 이 화면에만 적용돼요. 근사 분량에는 ‘약’을 표시해요.
          </p>
          {selectedServings !== baseServings && (
            <p className="recipe-servings-note" role="status">
              재료 표를 {selectedServings}인분으로 환산했어요. 손질·조리 단계
              본문의 수량은 원본 {baseServings}인분 기준이므로 아래 재료 표의
              변경 분량을 참고하세요. 조리 시간·불 세기·완료 기준은 자동
              변경하지 않아요.
            </p>
          )}
          <div className="cooking-guide">
            <Info size={18} />
            <div>
              <strong>시간보다 익은 상태를 먼저 확인해요</strong>
              <p>
                {recipe.time.note} 팬·재료 양·화구에 따라 달라지며 불 세기는
                기기의 숫자와 일대일로 대응하지 않아요.
              </p>
            </div>
          </div>
          <h3 id="recipe-ingredients-heading">
            준비할 재료{" "}
            <span className="serving-label">{selectedServings}인분 전체</span>
          </h3>
          <p className="form-hint">
            초록색은 냉장고에 이름이 같은 재료가 있다는 뜻이에요. 필요한 분량도
            따로 확인하세요. 선택 재료와 조리용 물은 추천 일치율에서 제외해요.
          </p>
          <div className="detail-ingredients">
            <table className="ingredient-table">
              <caption className="sr-only">
                {selectedServings}인분 재료 분량과 손질
              </caption>
              <thead>
                <tr>
                  <th scope="col">재료·분량</th>
                  <th scope="col">손질·용도</th>
                </tr>
              </thead>
              <tbody>
                {displayedIngredients.map((item) => {
                  const available = availableKeys.has(
                    dictionary.key(item.name),
                  );
                  return (
                    <tr
                      key={item.id}
                      className={available ? "available" : undefined}
                    >
                      <th scope="row">
                        <span className="ingredient-name">
                          {available && (
                            <Check size={14} aria-label="냉장고에 있음" />
                          )}
                          {dictionary.canonicalize(item.name)}
                        </span>
                        <span className="ingredient-quantity">
                          <MeasurementAmount item={item} />
                          {item.optional && <small> · 선택</small>}
                        </span>
                      </th>
                      <td>{item.preparation}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <details className="measurement-guide">
            <summary>계량 기준과 준비 도구</summary>
            {recipe.measurementNotes.map((note) => (
              <p key={note}>{measurementProse(note)}</p>
            ))}
            <p>
              <strong>준비 도구</strong> ·{" "}
              {recipe.equipment.map(measurementProse).join(" · ")}
            </p>
          </details>
          <p className="form-hint measurement-help">
            컵은 원문 기준의 부피를 괄호에 함께 표시해요. 작은 컵 분량은 mL로
            안내하며, 기준을 모르는 컵과 재료의 무게·부피는 임의 환산하지
            않아요.
          </p>
          <h3 id="cooking-steps-heading">차근차근, 만들어볼까요?</h3>
          <p className="form-hint">
            출처에서 시간을 제시하지 않은 단계는 ‘완료 상태 기준’으로
            표시했어요.
          </p>
          <ol className="recipe-steps" aria-labelledby="cooking-steps-heading">
            {recipe.steps.map((step, index) => (
              <li key={step.id}>
                <div className="step-header">
                  <span className="step-number">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h4>{step.title}</h4>
                </div>
                <div className="step-meta">
                  <span>
                    <Flame size={15} />
                    {heatLabels[step.heat.level]}
                  </span>
                  <span>
                    <Clock3 size={15} />
                    {formatStepTime(step)}
                  </span>
                </div>
                <p className="step-context">
                  {step.heat.note} {step.timing.note}
                </p>
                <div className="step-instructions">
                  {step.instructions.map((instruction) => (
                    <p key={instruction}>{instruction}</p>
                  ))}
                </div>
                <div className="step-doneness">
                  <Check size={17} />
                  <div>
                    <strong>다음 단계로 넘어갈 때</strong>
                    <p>{step.doneness}</p>
                  </div>
                </div>
                {step.cautions.map((caution) => (
                  <div className="step-caution" key={caution}>
                    <TriangleAlert size={16} />
                    <p>
                      <strong>주의</strong> · {caution}
                    </p>
                  </div>
                ))}
                {step.sourceIds.length > 0 && (
                  <span className="step-source">
                    참고 ·{" "}
                    {step.sourceIds
                      .map((id) => cookingSourceById.get(id)?.publisher)
                      .filter(
                        (publisher, index, array) =>
                          publisher && array.indexOf(publisher) === index,
                      )
                      .join(" · ")}
                  </span>
                )}
              </li>
            ))}
          </ol>
          {recipe.source && (
            <p>
              원문 출처 ·{" "}
              <a
                href={recipe.source.url}
                aria-label="원본 레시피 열기"
                target="_blank"
                rel="noopener noreferrer"
              >
                {recipe.source.site || "원본 레시피"}
              </a>{" "}
              · {recipe.source.author || "작성자 미확인"}
            </p>
          )}
          <details className="recipe-sources">
            <summary>조리 자료와 분량 안내</summary>
            {!privateRecipe && (
              <p>
                원문 자료를 참고해 한끼의 정량 안내로 편집했어요. 완성 조합을
                직접 조리해 실측 검증한 것은 아니에요.
              </p>
            )}
            {recipe.adaptationNotes.map((note) => (
              <p key={note}>{note}</p>
            ))}
            <div className="source-links">
              {recipe.sourceIds.map((id) => {
                const source = cookingSourceById.get(id);
                return source ? (
                  <a
                    key={id}
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {source.publisher} · {measurementProse(source.title)}
                  </a>
                ) : null;
              })}
            </div>
          </details>
        </div>
      </div>
    </dialog>
  );
}
