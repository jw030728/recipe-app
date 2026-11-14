import { RecipeApp } from "@/components/recipe-app";
import { recipeRepository } from "@/features/recipes/repository";
import { ingredientRepository } from "@/features/ingredients/repository";

export default async function Home() {
  const [recipes, ingredients] = await Promise.all([
    recipeRepository.list(),
    ingredientRepository.list(),
  ]);
  return <RecipeApp recipes={recipes} ingredients={ingredients} />;
}
