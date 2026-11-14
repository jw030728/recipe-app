import { sampleRecipes } from "./data/recipes";
import type { RecipeRepository } from "./types";

// 실제 Supabase 연동 시 UI 대신 이 구현을 교체합니다.
export const recipeRepository: RecipeRepository = {
  async list() {
    return structuredClone(sampleRecipes);
  },
};
