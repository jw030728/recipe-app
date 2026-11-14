import { localIngredients } from "./data/local-ingredients";
import type { IngredientRepository } from "./types";

// 현재는 로컬 목록만 반환합니다. Supabase 연동 시 이 구현을 교체하고 동일한 사전 생성기를 사용합니다.
export const ingredientRepository: IngredientRepository = {
  async list() {
    return structuredClone(localIngredients);
  },
};
