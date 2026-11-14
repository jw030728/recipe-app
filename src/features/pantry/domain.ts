import { canonicalizeIngredientNames } from "../ingredients/dictionary";
import type { IngredientDictionary } from "../ingredients/types";

export const initialPantry = ["달걀", "대파", "김치"];
export const MAX_PANTRY_ITEMS = 50;

export function addIngredient(
  current: string[],
  input: string,
  dictionary: IngredientDictionary,
): { items: string[]; error?: string } {
  const items = canonicalizeIngredientNames(current, dictionary);
  const name = dictionary.canonicalize(input);
  if (!name) return { items, error: "재료 이름을 입력해 주세요." };
  if (input.trim().normalize("NFC").length > 20 || name.length > 20)
    return { items, error: "재료 이름은 20자 이내로 입력해 주세요." };
  if (items.some((item) => dictionary.key(item) === dictionary.key(name)))
    return { items, error: "이미 냉장고에 있는 재료예요." };
  if (items.length >= MAX_PANTRY_ITEMS)
    return { items, error: "재료는 최대 50개까지 보관할 수 있어요." };
  return { items: [...items, name] };
}

export function isPantry(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= MAX_PANTRY_ITEMS &&
    value.every(
      (item) =>
        typeof item === "string" && item.trim().length > 0 && item.length <= 20,
    )
  );
}
