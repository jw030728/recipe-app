import { RecipeApp } from "@/components/recipe-app";
import { recipeRepository } from "@/features/recipes/repository";

export default async function Home() {
  const recipes = await recipeRepository.list();
  return <RecipeApp recipes={recipes} />;
}
