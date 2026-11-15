export type AccountSnapshot = {
  user: { id: string; email: string | null };
  profile: { displayName: string | null };
  pantry: string[];
  saved: string[];
};

export type UserAction =
  | { action: "add-ingredient" | "remove-ingredient"; name: string }
  | { action: "save-recipe" | "unsave-recipe"; recipeId: string }
  | { action: "update-profile"; displayName: string }
  | { action: "import"; importId: string; pantry: string[]; saved: string[] };
