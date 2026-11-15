import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { localIngredients } from "@/features/ingredients/data/local-ingredients";
import {
  createIngredientDictionary,
  canonicalizeIngredientNames,
} from "@/features/ingredients/dictionary";
import type { AccountSnapshot, UserAction } from "./types";
import { readPreferences, writePreferences } from "../preferences/repository";

const dictionary = createIngredientDictionary(localIngredients);
type Client = SupabaseClient<Database>;

export async function readAccount(
  client: Client,
  user: User,
): Promise<AccountSnapshot> {
  const [profile, pantry, saved, preferenceState] = await Promise.all([
    client
      .from("profiles")
      .select("display_name")
      .eq("user_id", user.id)
      .maybeSingle(),
    client
      .from("pantry_items")
      .select("name")
      .eq("user_id", user.id)
      .order("created_at")
      .order("ingredient_key"),
    client
      .from("saved_recipes")
      .select("recipe_id")
      .eq("user_id", user.id)
      .order("created_at")
      .order("recipe_id"),
    readPreferences(client, user.id),
  ]);
  const error = profile.error ?? pantry.error ?? saved.error;
  if (error) throw error;
  return {
    user: { id: user.id, email: user.email ?? null },
    profile: { displayName: profile.data?.display_name ?? null },
    pantry: canonicalizeIngredientNames(
      (pantry.data ?? []).map((item) => item.name),
      dictionary,
    ),
    saved: (saved.data ?? []).map((item) => item.recipe_id),
    ...preferenceState,
  };
}

export async function writeAccount(
  client: Client,
  userId: string,
  action: UserAction,
) {
  switch (action.action) {
    case "save-preferences":
    case "skip-onboarding":
    case "delete-preferences":
      await writePreferences(client, userId, action);
      break;
    case "add-ingredient": {
      const { error } = await client
        .from("pantry_items")
        .upsert(
          { user_id: userId, name: dictionary.canonicalize(action.name) },
          { onConflict: "user_id,ingredient_key", ignoreDuplicates: true },
        );
      if (error) throw error;
      break;
    }
    case "remove-ingredient": {
      const { error } = await client
        .from("pantry_items")
        .delete()
        .eq("user_id", userId)
        .eq("name", dictionary.canonicalize(action.name));
      if (error) throw error;
      break;
    }
    case "save-recipe": {
      const { error } = await client
        .from("saved_recipes")
        .upsert(
          { user_id: userId, recipe_id: action.recipeId },
          { onConflict: "user_id,recipe_id", ignoreDuplicates: true },
        );
      if (error) throw error;
      break;
    }
    case "unsave-recipe": {
      const { error } = await client
        .from("saved_recipes")
        .delete()
        .eq("user_id", userId)
        .eq("recipe_id", action.recipeId);
      if (error) throw error;
      break;
    }
    case "update-profile": {
      const { error } = await client
        .from("profiles")
        .upsert({ user_id: userId, display_name: action.displayName || null });
      if (error) throw error;
      break;
    }
    case "import": {
      const { error } = await client.rpc("import_browser_data", {
        p_import_id: action.importId,
        p_pantry: canonicalizeIngredientNames(action.pantry, dictionary),
        p_saved_recipe_ids: [...new Set(action.saved)],
      });
      if (error) throw error;
      break;
    }
  }
}
