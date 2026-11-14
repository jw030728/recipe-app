import type { Ingredient, IngredientDictionary } from "./types";

const lookupKey = (value: string) =>
  value.normalize("NFC").replace(/\s+/g, "").toLocaleLowerCase("ko-KR");

// 데이터 원본·React·Next.js에 의존하지 않는 사전입니다.
export function createIngredientDictionary(
  ingredients: readonly Ingredient[],
): IngredientDictionary {
  const names = new Map<string, Ingredient>();
  const ids = new Set<string>();
  for (const ingredient of ingredients) {
    if (
      !ingredient.id ||
      !ingredient.canonicalName.trim() ||
      ids.has(ingredient.id)
    ) {
      throw new Error(
        "식재료 ID와 표준 명칭은 비어 있거나 중복될 수 없습니다.",
      );
    }
    ids.add(ingredient.id);
    for (const name of [ingredient.canonicalName, ...ingredient.aliases]) {
      const key = lookupKey(name);
      if (!key || (names.has(key) && names.get(key)?.id !== ingredient.id)) {
        throw new Error(
          "식재료 명칭과 동의어는 한 식재료에만 연결되어야 합니다.",
        );
      }
      names.set(key, ingredient);
    }
  }
  const resolve = (value: string) => names.get(lookupKey(value));
  return {
    resolve,
    canonicalize: (value) =>
      resolve(value)?.canonicalName ?? value.trim().normalize("NFC"),
    key: (value) => {
      const ingredient = resolve(value);
      return ingredient ? `id:${ingredient.id}` : `name:${lookupKey(value)}`;
    },
    search: (query, limit = 8) => {
      const term = lookupKey(query);
      if (!term) return [];
      const rank = (ingredient: Ingredient) => {
        const keys = [ingredient.canonicalName, ...ingredient.aliases].map(
          lookupKey,
        );
        return keys.includes(term)
          ? 0
          : keys.some((key) => key.startsWith(term))
            ? 1
            : 2;
      };
      return ingredients
        .filter((ingredient) =>
          [ingredient.canonicalName, ...ingredient.aliases].some((name) =>
            lookupKey(name).includes(term),
          ),
        )
        .sort(
          (a, b) =>
            rank(a) - rank(b) ||
            a.canonicalName.localeCompare(b.canonicalName, "ko"),
        )
        .slice(0, Math.max(0, limit));
    },
  };
}

export function canonicalizeIngredientNames(
  values: readonly string[],
  dictionary: IngredientDictionary,
): string[] {
  const unique = new Map<string, string>();
  for (const value of values) {
    const name = dictionary.canonicalize(value);
    if (name && !unique.has(dictionary.key(name)))
      unique.set(dictionary.key(name), name);
  }
  return [...unique.values()];
}
