import type { cuisineOptions, skillOptions, foodOptions } from "./options";
export type CuisineId = (typeof cuisineOptions)[number]["id"];
export type SkillId = (typeof skillOptions)[number]["id"];
export type FoodId = (typeof foodOptions)[number]["id"];
export type OnboardingStatus = "incomplete" | "completed" | "skipped";
export type PreferenceInput = {
  schemaVersion: 1;
  cuisines: CuisineId[];
  skill: SkillId | null;
  foods: FoodId[];
  avoidedIngredients: string[];
  allergies: string[];
  allergyConsent: boolean;
  onboardingStatus: OnboardingStatus;
};
export type UserPreferences = PreferenceInput & {
  updatedAt: string;
  completedAt: string | null;
  skippedAt: string | null;
  allergyConsentAt: string | null;
  allergyNoticeVersion: 1 | null;
};
export type PreferenceAction =
  | { action: "save-preferences"; preferences: PreferenceInput }
  | { action: "skip-onboarding" }
  | { action: "delete-preferences" };
export type PreferencesSnapshot = {
  preferences: UserPreferences | null;
  preferencesAvailable: boolean;
};
