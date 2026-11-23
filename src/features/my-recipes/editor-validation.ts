import { quantity, type RecipeDraft } from "./domain";
export type EditorErrors = Record<string, string>;
export function editorErrors(d: RecipeDraft): EditorErrors {
  const e: EditorErrors = {};
  const time = (s: string) =>
    s === "" || (/^\d+$/.test(s) && Number(s) > 0 && Number(s) <= 1440);
  if (!d.title.trim()) e.title = "레시피 이름을 입력해 주세요.";
  if (
    !["한식", "일식", "중식", "양식", "동남아", "간단요리", "기타"].includes(
      d.category,
    )
  )
    e.category = "요리 종류를 선택해 주세요.";
  if (!["초보", "보통", "숙련"].includes(d.difficulty))
    e.difficulty = "난이도를 선택해 주세요.";
  if (!time(d.minutes)) e.minutes = "시간은 1~1440분의 정수로 입력해 주세요.";
  d.ingredients.forEach((i, n) => {
    if (!i.name.trim())
      e[`ingredient-${n}-name`] = "식재료 이름을 입력해 주세요.";
    try {
      quantity(i.quantity.trim());
    } catch {
      e[`ingredient-${n}-quantity`] =
        "양수, 범위(1~2), 약간·적당량·취향껏 중 하나를 입력해 주세요.";
    }
  });
  d.steps.forEach((s, n) => {
    if (!s.description.trim())
      e[`step-${n}-description`] = "이 단계의 조리 설명을 입력해 주세요.";
    if (!time(s.minutes))
      e[`step-${n}-minutes`] = "시간은 1~1440분의 정수로 입력해 주세요.";
  });
  return e;
}
export function errorStep(key: string) {
  return key.startsWith("ingredient-") ? 1 : key.startsWith("step-") ? 2 : 0;
}
