import type { Recipe, RecipeIngredient, RecipeStep } from "./types";

export const ingredientNames = (recipe: Recipe) =>
  recipe.ingredients
    .filter((item) => !item.optional && item.pantryRelevant !== false)
    .map((item) => item.name);

export function formatQuantity(item: RecipeIngredient): string {
  const fractions: Record<number, string> = { 0.25: "¼", 0.5: "½", 0.75: "¾" };
  return `${fractions[item.quantity] ?? item.quantity}${["g", "ml"].includes(item.unit) ? "" : " "}${item.unit}`;
}

export function formatRecipeTime(recipe: Recipe, compact = false): string {
  return recipe.time.referenceMinutes === null
    ? compact
      ? "상태 기준"
      : "완료 상태 기준"
    : `${compact ? "참고" : recipe.time.scope} 약 ${recipe.time.referenceMinutes}분`;
}

export const heatLabels: Record<RecipeStep["heat"]["level"], string> = {
  unspecified: "불 세기 미기재",
  off: "불 사용 안 함",
  "medium-low": "중약불",
  medium: "중불",
  "medium-high": "중강불",
  simmer: "잔잔하게 끓이기",
  boil: "끓는 물 유지",
  toaster: "토스터 사용",
};

export function formatStepTime(step: RecipeStep): string {
  const { kind, minSeconds, maxSeconds } = step.timing;
  if (kind === "package") return "포장지 조리 시간";
  if (kind === "condition" || minSeconds === null || maxSeconds === null)
    return "완료 상태 기준";
  const unit = minSeconds % 60 === 0 && maxSeconds % 60 === 0 ? "분" : "초";
  const divisor = unit === "분" ? 60 : 1;
  return `약 ${minSeconds / divisor}${minSeconds === maxSeconds ? "" : `~${maxSeconds / divisor}`}${unit}`;
}
