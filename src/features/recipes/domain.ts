import type { Recipe, RecipeCategory } from "./types";

export const normalize = (value: string) =>
  value.normalize("NFC").trim().toLocaleLowerCase("ko-KR");

export function filterRecipes(
  recipes: Recipe[],
  query: string,
  category: RecipeCategory | "전체",
) {
  const term = normalize(query);
  return recipes.filter(
    (recipe) =>
      (category === "전체" || recipe.category === category) &&
      normalize([recipe.title, ...recipe.ingredients].join(" ")).includes(term),
  );
}

export function matchIngredients(recipe: Recipe, pantry: string[]) {
  const available = new Set(pantry.map(normalize));
  const matched = recipe.ingredients.filter((name) =>
    available.has(normalize(name)),
  );
  return {
    matched,
    missing: recipe.ingredients.filter(
      (name) => !available.has(normalize(name)),
    ),
    ratio: matched.length / recipe.ingredients.length,
  };
}

export function recommendRecipes(recipes: Recipe[], pantry: string[]) {
  return [...recipes].sort(
    (a, b) =>
      matchIngredients(b, pantry).ratio - matchIngredients(a, pantry).ratio ||
      a.minutes - b.minutes,
  );
}
