import type { PreferenceAction, UserPreferences } from "../preferences/types";

export type AccountSnapshot = {
  user: { id: string; email: string | null };
  profile: { displayName: string | null };
  pantry: string[];
  saved: string[];
  preferences: UserPreferences | null;
  preferencesAvailable: boolean;
};

export type UserAction =
  | PreferenceAction
  | { action: "add-ingredient" | "remove-ingredient"; name: string }
  | { action: "save-recipe" | "unsave-recipe"; recipeId: string }
  | { action: "update-profile"; displayName: string }
  | { action: "import"; importId: string; pantry: string[]; saved: string[] };
