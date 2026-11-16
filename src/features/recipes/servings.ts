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
