import { localIngredients } from "../ingredients/data/local-ingredients";
import {
  canonicalizeIngredientNames,
  createIngredientDictionary,
} from "../ingredients/dictionary";
import { cuisineOptions, foodOptions, skillOptions } from "./options";
import type { PreferenceAction, PreferenceInput } from "./types";
export { PREFERENCES_VERSION, ALLERGY_NOTICE_VERSION } from "./options";
const dictionary = createIngredientDictionary(localIngredients);

export function emptyPreferences(): PreferenceInput {
  return {
    schemaVersion: 1,
    cuisines: [],
    skill: null,
    foods: [],
    avoidedIngredients: [],
    allergies: [],
    allergyConsent: false,
    onboardingStatus: "incomplete",
  };
}
function selection<T extends string>(
  value: unknown,
  options: readonly { id: T }[],
): value is T[] {
  return (
    Array.isArray(value) &&
    value.length <= options.length &&
    value.every(
      (item) =>
        typeof item === "string" &&
        options.some((option) => option.id === item),
    )
  );
}
function names(value: unknown, limit: number): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= limit &&
    value.every(
      (item) =>
        typeof item === "string" &&
        item.trim().length > 0 &&
        item.normalize("NFC").length <= 20 &&
        !item.includes("\0"),
    )
  );
}
export function normalizePreferences(value: unknown): PreferenceInput | null {
  if (!value || typeof value !== "object") return null;
  const data = value as Record<string, unknown>;
  if (
    data.schemaVersion !== 1 ||
    !selection(data.cuisines, cuisineOptions) ||
    !selection(data.foods, foodOptions) ||
    (data.skill !== null &&
      !skillOptions.some((option) => option.id === data.skill)) ||
    !names(data.avoidedIngredients, 50) ||
    !names(data.allergies, 30) ||
    typeof data.allergyConsent !== "boolean" ||
    !["incomplete", "completed", "skipped"].includes(
      data.onboardingStatus as string,
    ) ||
    (data.allergies.length > 0 && !data.allergyConsent)
  )
    return null;
  return {
    schemaVersion: 1,
    cuisines: [...new Set(data.cuisines)],
    skill: data.skill as PreferenceInput["skill"],
    foods: [...new Set(data.foods)],
    avoidedIngredients: canonicalizeIngredientNames(
      data.avoidedIngredients,
      dictionary,
    ),
    allergies: canonicalizeIngredientNames(data.allergies, dictionary),
    allergyConsent: data.allergies.length > 0 && data.allergyConsent,
    onboardingStatus:
      data.onboardingStatus as PreferenceInput["onboardingStatus"],
  };
}
export function parsePreferenceAction(value: unknown): PreferenceAction | null {
  if (!value || typeof value !== "object" || !("action" in value)) return null;
  if (
    value.action === "skip-onboarding" ||
    value.action === "delete-preferences"
  )
    return { action: value.action };
  if (value.action === "save-preferences" && "preferences" in value) {
    const preferences = normalizePreferences(value.preferences);
    return preferences ? { action: value.action, preferences } : null;
  }
  return null;
}
