export type RecipeCategory =
  "한식" | "일식" | "중식" | "양식" | "동남아" | "간단요리" | "기타";

export type IngredientUnit =
  | "g"
  | "ml"
  | "mL"
  | "개"
  | "쪽"
  | "장"
  | "대"
  | "큰술"
  | "작은술"
  | "미국컵"
  | "US cup"
  | "한국 계량컵"
  | "한국식 계량컵"
  | "cup"
  | "컵";

// Use structured numeric ranges for quantities that can be scaled reliably.
// Qualitative/source expressions remain strings and are displayed unchanged.
export type IngredientQuantity =
  number | { min: number; max: number } | string | null;

export interface RecipeIngredient {
  id: string;
  ingredientId: string;
  name: string;
  quantity?: IngredientQuantity;
  // An empty unit is valid for a standalone source expression such as "약간".
  unit: IngredientUnit | "";
  // Optional source-defined cup volume for future recipe adapters; no inferred density.
  measurement?: { cupMilliliters?: number };
  preparation: string;
  optional?: boolean;
  pantryRelevant?: boolean;
  sourceIds: string[];
}

export type HeatLevel =
  | "unspecified"
  | "off"
  | "medium-low"
  | "medium"
  | "medium-high"
  | "simmer"
  | "boil"
  | "toaster";

export interface RecipeStep {
  id: string;
  title: string;
  ingredientIds: string[];
  instructions: string[];
  heat: { level: HeatLevel; note: string; sourceIds: string[] };
  timing: {
    kind: "reference" | "package" | "condition";
    minSeconds: number | null;
    maxSeconds: number | null;
    note: string;
    sourceIds: string[];
  };
  doneness: string;
  cautions: string[];
  sourceIds: string[];
}

export interface CookingSource {
  id: string;
  publisher: string;
  title: string;
  url: string;
}

export interface Recipe {
  source?: import("../recipe-import/source").ImportSource;
  id: string;
  title: string;
  description: string;
  category: RecipeCategory;
  time: {
    referenceMinutes: number | null;
    scope: string;
    note: string;
    sourceId: string | null;
  };
  servings: number;
  // Original quantities are for this many servings. Missing/invalid legacy values
  // fall back to 1; other positive bases (such as 3) are preserved.
  base_servings?: number;
  difficulty: "쉬움" | "초보" | "보통" | "숙련";
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  equipment: string[];
  measurementNotes: string[];
  adaptationNotes: string[];
  sourceIds: string[];
  illustration: "rice" | "pasta" | "salad" | "toast";
  color: string;
}

// React나 Next.js에 의존하지 않는 계약입니다. 향후 모바일 클라이언트에서 재사용할 수 있습니다.
export interface RecipeRepository {
  list(): Promise<Recipe[]>;
}
