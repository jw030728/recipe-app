import type { Recipe, HeatLevel, IngredientUnit } from "../recipes/types";
import { createIngredientDictionary } from "../ingredients/dictionary";
import { localIngredients } from "../ingredients/data/local-ingredients";
import { importSource, type ImportSource } from "../recipe-import/source";
const dictionary = createIngredientDictionary(localIngredients);
export const units = [
  "",
  "g",
  "mL",
  "개",
  "쪽",
  "장",
  "대",
  "큰술",
  "작은술",
  "컵",
] as const;
export const heats: HeatLevel[] = [
  "unspecified",
  "off",
  "medium-low",
  "medium",
  "medium-high",
  "simmer",
  "boil",
  "toaster",
];
export type DraftIngredient = {
  name: string;
  quantity: string;
  unit: string;
  cupMl: string;
  preparation: string;
  optional: boolean;
};
export type DraftStep = {
  description: string;
  minutes: string;
  heat: HeatLevel;
  doneness: string;
  caution: string;
};
export type RecipeDraft = {
  source?: ImportSource;
  title: string;
  description: string;
  category: string;
  base_servings: number;
  minutes: string;
  difficulty: string;
  ingredients: DraftIngredient[];
  steps: DraftStep[];
};
export type PrivateRecipe = {
  visibility?: "private" | "public";
  published_at?: string | null;
  public_photo_path?: string | null;
  id: string;
  user_id: string;
  document: RecipeDraft;
  revision: number;
  created_at: string;
  updated_at: string;
  photo_path: string | null;
};
export const newIngredient = (): DraftIngredient => ({
  name: "",
  quantity: "",
  unit: "g",
  cupMl: "200",
  preparation: "",
  optional: false,
});
export const newStep = (): DraftStep => ({
  description: "",
  minutes: "",
  heat: "unspecified",
  doneness: "",
  caution: "",
});
export const newDraft = (): RecipeDraft => ({
  title: "",
  description: "",
  category: "한식",
  base_servings: 1,
  minutes: "",
  difficulty: "초보",
  ingredients: [newIngredient()],
  steps: [newStep()],
});
export function quantity(value: string) {
  if (["약간", "적당량", "취향껏"].includes(value)) return value;
  if (/^\d*\.?\d+$/.test(value) && Number(value) > 0 && Number(value) <= 1e6)
    return Number(value);
  const match = value.match(/^(\d*\.?\d+)\s*[~–]\s*(\d*\.?\d+)$/);
  if (
    match &&
    Number(match[1]) > 0 &&
    Number(match[2]) >= Number(match[1]) &&
    Number(match[2]) <= 1e6
  )
    return { min: Number(match[1]), max: Number(match[2]) };
  throw new Error(
    "수량은 양수, 범위(1~2), 약간·적당량·취향껏 중 하나로 입력해 주세요.",
  );
}
export function validateDraft(input: unknown): RecipeDraft {
  if (!input || typeof input !== "object")
    throw new Error("레시피 내용을 확인해 주세요.");
  const d = input as RecipeDraft;
  const text = (s: unknown, max: number, required = false): s is string =>
    typeof s === "string" &&
    s.length <= max &&
    (!required || s.trim().length > 0);
  const time = (s: unknown) =>
    text(s, 8) &&
    (s === "" || (/^\d+$/.test(s) && Number(s) > 0 && Number(s) <= 1440));
  if (
    !text(d.title, 100, true) ||
    !text(d.description, 2000) ||
    !["한식", "일식", "중식", "양식", "동남아", "간단요리", "기타"].includes(
      d.category,
    ) ||
    !(
      typeof d.base_servings === "number" &&
      Number.isFinite(d.base_servings) &&
      d.base_servings > 0 &&
      d.base_servings <= 1000
    ) ||
    !time(d.minutes) ||
    !["초보", "보통", "숙련"].includes(d.difficulty)
  )
    throw new Error(
      "이름(필수), 분류, 기준 인분, 난이도와 조리 시간(1~1440분)을 확인해 주세요.",
    );
  if (
    !Array.isArray(d.ingredients) ||
    d.ingredients.length < 1 ||
    d.ingredients.length > 50 ||
    !Array.isArray(d.steps) ||
    d.steps.length < 1 ||
    d.steps.length > 30
  )
    throw new Error("재료는 1~50개, 단계는 1~30개 입력해 주세요.");
  const ingredients = d.ingredients.map((i) => {
    if (
      !i ||
      !text(i.name, 80, true) ||
      !text(i.quantity, 50, true) ||
      !units.includes(i.unit as (typeof units)[number]) ||
      !text(i.preparation, 500) ||
      typeof i.optional !== "boolean" ||
      !text(i.cupMl, 10)
    )
      throw new Error("재료 이름·수량·단위와 손질 내용을 확인해 주세요.");
    quantity(i.quantity.trim());
    if (i.unit === "컵" && !["", "200", "236.5882", "240"].includes(i.cupMl))
      throw new Error("컵 용량 기준을 확인해 주세요.");
    return {
      name: dictionary.canonicalize(i.name.trim()),
      quantity: i.quantity.trim(),
      unit: i.unit,
      cupMl: i.cupMl,
      preparation: i.preparation,
      optional: i.optional,
    };
  });
  const steps = d.steps.map((s) => {
    if (
      !s ||
      !text(s.description, 4000, true) ||
      !time(s.minutes) ||
      !heats.includes(s.heat) ||
      !text(s.doneness, 500) ||
      !text(s.caution, 500)
    )
      throw new Error("각 단계의 설명(필수), 시간과 불 세기를 확인해 주세요.");
    return {
      description: s.description,
      minutes: s.minutes,
      heat: s.heat,
      doneness: s.doneness,
      caution: s.caution,
    };
  });
  return {
    ...(d.source ? { source: importSource(d.source) } : {}),
    title: d.title.trim(),
    description: d.description,
    category: d.category,
    base_servings: d.base_servings,
    minutes: d.minutes,
    difficulty: d.difficulty,
    ingredients,
    steps,
  };
}
export function toRecipe(row: PrivateRecipe): Recipe {
  const d = validateDraft(row.document);
  return {
    id: `user:${row.id}`,
    source: d.source,
    title: d.title,
    description: d.description,
    category: d.category as Recipe["category"],
    base_servings: d.base_servings,
    servings: d.base_servings,
    difficulty: d.difficulty as Recipe["difficulty"],
    time: {
      referenceMinutes: d.minutes ? Number(d.minutes) : null,
      scope: "작성자 예상",
      note: "작성자가 입력한 예상 시간입니다.",
      sourceId: null,
    },
    ingredients: d.ingredients.map((i, index) => ({
      id: `ingredient-${index}`,
      ingredientId: dictionary.resolve(i.name)?.id ?? dictionary.key(i.name),
      name: i.name,
      quantity: quantity(i.quantity),
      unit: i.unit as IngredientUnit,
      measurement:
        i.unit === "컵" && i.cupMl
          ? { cupMilliliters: Number(i.cupMl) }
          : undefined,
      preparation: i.preparation,
      optional: i.optional,
      sourceIds: [],
    })),
    steps: d.steps.map((s, index) => ({
      id: `step-${index}`,
      title: `${index + 1}단계`,
      ingredientIds: [],
      instructions: [s.description],
      heat: { level: s.heat, note: "", sourceIds: [] },
      timing: {
        kind: s.minutes ? "reference" : "condition",
        minSeconds: s.minutes ? Number(s.minutes) * 60 : null,
        maxSeconds: s.minutes ? Number(s.minutes) * 60 : null,
        note: "",
        sourceIds: [],
      },
      doneness: s.doneness || "작성자가 완료 기준을 입력하지 않았어요.",
      cautions: s.caution ? [s.caution] : [],
      sourceIds: [],
    })),
    equipment: [],
    measurementNotes: [
      "큰술 15mL · 작은술 5mL. 컵은 작성 시 선택한 용량 기준입니다.",
    ],
    adaptationNotes: d.source
      ? [
          `출처: ${d.source.site} · ${d.source.author || "작성자 미확인"}`,
          `원문: ${d.source.url}`,
          `원문 인분: ${d.source.yield || "미확인"} · 준비 시간: ${d.source.prepTime || "미확인"} · 조리 시간: ${d.source.cookTime || "미확인"}`,
        ]
      : ["개인이 작성한 비공개 레시피입니다."],
    sourceIds: [],
    illustration: "rice",
    color: "#edf0e6",
  };
}
