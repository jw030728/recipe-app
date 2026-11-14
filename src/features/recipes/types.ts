export type RecipeCategory = "한식" | "양식" | "간단요리";

export interface Recipe {
  id: string;
  title: string;
  description: string;
  category: RecipeCategory;
  minutes: number;
  servings: number;
  difficulty: "쉬움" | "보통";
  ingredients: string[];
  steps: string[];
  illustration: "rice" | "pasta" | "salad" | "toast";
  color: string;
}

// React나 Next.js에 의존하지 않는 계약입니다. 향후 모바일 클라이언트에서 재사용할 수 있습니다.
export interface RecipeRepository {
  list(): Promise<Recipe[]>;
}
