import type { Recipe, RecipeIngredient } from "./types";

export const SERVING_OPTIONS = [1, 2, 4] as const;
export type ServingSelection = (typeof SERVING_OPTIONS)[number];
export const DEFAULT_BASE_SERVINGS = 1;

export function recipeBaseServings(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : DEFAULT_BASE_SERVINGS;
}

export function isServingSelection(value: number): value is ServingSelection {
  return (SERVING_OPTIONS as readonly number[]).includes(value);
}

export function initialRecipeServings(base: unknown): ServingSelection {
  const value = recipeBaseServings(base);
  return isServingSelection(value) ? value : 1;
}

// Shared creation contract for a future editor/DB adapter; no creation UI or writes.
export function createRecipeDraft(
  input: Recipe,
): Recipe & { base_servings: number } {
  return { ...input, base_servings: recipeBaseServings(input.base_servings) };
}

const isAmount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

export function scaleIngredientQuantity(
  quantity: RecipeIngredient["quantity"],
  selected: number,
  base: unknown,
): RecipeIngredient["quantity"] {
  if (!isAmount(selected) || selected === 0) return quantity;
  const denominator = recipeBaseServings(base);
  const scale = (amount: number) => {
    // Reorder operations if intermediate overflow/underflow hides a finite result.
    const candidates = [
      (amount * selected) / denominator,
      amount * (selected / denominator),
      (amount / denominator) * selected,
    ];
    return (
      candidates.find(
        (result) => Number.isFinite(result) && (amount === 0 || result > 0),
      ) ?? NaN
    );
  };
  if (isAmount(quantity)) {
    const result = scale(quantity);
    return Number.isFinite(result) && (quantity === 0 || result > 0)
      ? result
      : quantity;
  }
  if (
    quantity &&
    typeof quantity === "object" &&
    isAmount(quantity.min) &&
    isAmount(quantity.max) &&
    quantity.min <= quantity.max
  ) {
    const min = scale(quantity.min);
    const max = scale(quantity.max);
    if (
      Number.isFinite(min) &&
      Number.isFinite(max) &&
      (quantity.min === 0 || min > 0) &&
      (quantity.max === 0 || max > 0)
    )
      return { min, max };
  }
  // Strings such as "약간" or a source's free-form expression are not guessed.
  return quantity;
}

export function scaledRecipeIngredients(
  recipe: Recipe,
  selected: number,
): RecipeIngredient[] {
  return recipe.ingredients.map((item) => ({
    ...item,
    quantity: scaleIngredientQuantity(
      item.quantity,
      selected,
      recipe.base_servings,
    ),
  }));
}

export function formatQuantityNumber(value: number): string {
  const fractions: Record<number, string> = { 0.25: "¼", 0.5: "½", 0.75: "¾" };
  if (fractions[value]) return fractions[value];
  if (!Number.isFinite(value)) return String(value);
  const rounded = new Intl.NumberFormat("ko-KR", {
    maximumFractionDigits: 3,
    useGrouping: false,
  }).format(value);
  // Never turn a positive quantity into a displayed zero because it is small.
  return value !== 0 && Math.abs(value) < 0.001
    ? Number(value.toPrecision(3)).toString()
    : rounded;
}

export function formatIngredientQuantity(
  quantity: unknown,
  unit: string,
): string {
  if (typeof quantity === "string")
    return `${quantity}${unit ? ` ${unit}` : ""}`;
  if (quantity === undefined || quantity === null)
    return `수량 미기재${unit ? ` · ${unit}` : ""}`;
  const suffix = unit ? `${["g", "ml"].includes(unit) ? "" : " "}${unit}` : "";
  if (typeof quantity === "number")
    return `${formatQuantityNumber(quantity)}${suffix}`;
  if (
    typeof quantity === "object" &&
    "min" in quantity &&
    "max" in quantity &&
    typeof quantity.min === "number" &&
    typeof quantity.max === "number"
  )
    return `${formatQuantityNumber(quantity.min)}~${formatQuantityNumber(quantity.max)}${suffix}`;
  let original: string;
  try {
    original =
      typeof quantity === "object"
        ? JSON.stringify(quantity)
        : String(quantity);
  } catch {
    original = String(quantity);
  }
  return `${original}${unit ? ` ${unit}` : ""}`;
}
