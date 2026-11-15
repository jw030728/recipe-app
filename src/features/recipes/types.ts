export type RecipeCategory = "한식" | "양식" | "간단요리";

export type IngredientUnit =
  "g" | "ml" | "개" | "쪽" | "장" | "대" | "큰술" | "작은술" | "미국컵";

export interface RecipeIngredient {
  id: string;
  ingredientId: string;
  name: string;
  quantity: number;
  unit: IngredientUnit;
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
  difficulty: "쉬움" | "보통";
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
