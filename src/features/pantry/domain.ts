import { normalize } from "../recipes/domain";

export const initialPantry = ["달걀", "대파", "김치"];
export const MAX_PANTRY_ITEMS = 50;

export function addIngredient(
  current: string[],
  input: string,
): { items: string[]; error?: string } {
  const name = input.trim().normalize("NFC");
  if (!name) return { items: current, error: "재료 이름을 입력해 주세요." };
  if (name.length > 20)
    return { items: current, error: "재료 이름은 20자 이내로 입력해 주세요." };
  if (current.some((item) => normalize(item) === normalize(name)))
    return { items: current, error: "이미 냉장고에 있는 재료예요." };
  if (current.length >= MAX_PANTRY_ITEMS)
    return { items: current, error: "재료는 최대 50개까지 보관할 수 있어요." };
  return { items: [...current, name] };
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
