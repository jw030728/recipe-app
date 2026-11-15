import type { Recipe, RecipeCategory } from "./types";
import { canonicalizeIngredientNames } from "../ingredients/dictionary";
import type { IngredientDictionary } from "../ingredients/types";
import { ingredientNames } from "./presentation";

export const normalize = (value: string) =>
  value.normalize("NFC").trim().toLocaleLowerCase("ko-KR");

export function filterRecipes(
  recipes: Recipe[],
  query: string,
  category: RecipeCategory | "전체",
  dictionary: IngredientDictionary,
) {
  const term = normalize(query);
  const relatedIds = new Set(
    dictionary
      .search(query, Number.MAX_SAFE_INTEGER)
      .map((ingredient) => ingredient.id),
  );
  return recipes.filter(
    (recipe) =>
      (category === "전체" || recipe.category === category) &&
      (normalize(
        [recipe.title, ...recipe.ingredients.map((item) => item.name)].join(
          " ",
        ),
      ).includes(term) ||
        recipe.ingredients.some((item) => {
          const ingredient = dictionary.resolve(item.name);
          return ingredient !== undefined && relatedIds.has(ingredient.id);
        })),
  );
}

export function matchIngredients(
  recipe: Recipe,
  pantry: string[],
  dictionary: IngredientDictionary,
) {
  const ingredients = canonicalizeIngredientNames(
    ingredientNames(recipe),
    dictionary,
  );
  const available = new Set(pantry.map(dictionary.key));
  const matched = ingredients.filter((name) =>
    available.has(dictionary.key(name)),
  );
  return {
    matched,
    missing: ingredients.filter((name) => !available.has(dictionary.key(name))),
    ratio: ingredients.length ? matched.length / ingredients.length : 0,
  };
}

export function recommendRecipes(
  recipes: Recipe[],
  pantry: string[],
  dictionary: IngredientDictionary,
) {
  return [...recipes].sort(
    (a, b) =>
      matchIngredients(b, pantry, dictionary).ratio -
        matchIngredients(a, pantry, dictionary).ratio ||
      (a.time.referenceMinutes ?? Infinity) -
        (b.time.referenceMinutes ?? Infinity),
  );
}
