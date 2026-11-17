import type { RecipeDraft } from "../my-recipes/domain";
export type PublicRecipe = {
  id: string;
  document: RecipeDraft;
  author_name: string;
  public_photo_path: string | null;
  published_at: string;
  updated_at: string;
};
export const communityCategories = [
  "한식",
  "일식",
  "중식",
  "양식",
  "동남아",
  "간단요리",
  "기타",
] as const;
export const recipeIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
