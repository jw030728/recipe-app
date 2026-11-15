import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { normalizePreferences } from "./domain";
import type { PreferenceAction, PreferencesSnapshot } from "./types";

type Client = SupabaseClient<Database>;

// Optional new settings must never break established profile/pantry/save features.
// A missing row is incomplete onboarding; a missing table/read failure is unavailable.
export async function readPreferences(
  client: Client,
  userId: string,
): Promise<PreferencesSnapshot> {
  try {
    const { data, error } = await client
      .from("user_preferences")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) return { preferences: null, preferencesAvailable: false };
    if (!data) return { preferences: null, preferencesAvailable: true };
    const input = normalizePreferences({
      schemaVersion: data.schema_version,
      cuisines: data.cuisines,
      skill: data.skill,
      foods: data.foods,
      avoidedIngredients: data.avoided_ingredients,
      allergies: data.allergies,
      allergyConsent: data.allergy_consent,
      onboardingStatus: data.onboarding_status,
    });
    if (
      !input ||
      (input.allergies.length > 0 && data.allergy_notice_version !== 1)
    )
      return { preferences: null, preferencesAvailable: false };
    return {
      preferencesAvailable: true,
      preferences: {
        ...input,
        updatedAt: data.updated_at,
        completedAt: data.completed_at,
        skippedAt: data.skipped_at,
        allergyConsentAt: data.allergy_consent_at,
        allergyNoticeVersion: input.allergies.length > 0 ? 1 : null,
      },
    };
  } catch {
    return { preferences: null, preferencesAvailable: false };
  }
}

export async function writePreferences(
  client: Client,
  userId: string,
  action: PreferenceAction,
) {
  if (action.action === "delete-preferences") {
    const { error } = await client
      .from("user_preferences")
      .delete()
      .eq("user_id", userId);
    if (error) throw error;
    return;
  }
  if (action.action === "skip-onboarding") {
    const { error } = await client.from("user_preferences").upsert({
      user_id: userId,
      onboarding_status: "skipped",
      allergies: [],
      allergy_consent: false,
      allergy_notice_version: null,
    });
    if (error) throw error;
    return;
  }
  const value = normalizePreferences(action.preferences);
  if (!value) throw new Error("Invalid preference input");
  const { error } = await client.from("user_preferences").upsert({
    user_id: userId,
    schema_version: value.schemaVersion,
    cuisines: value.cuisines,
    skill: value.skill,
    foods: value.foods,
    avoided_ingredients: value.avoidedIngredients,
    allergies: value.allergies,
    allergy_consent: value.allergyConsent,
    allergy_notice_version: value.allergies.length > 0 ? 1 : null,
    onboarding_status: value.onboardingStatus,
  });
  if (error) throw error;
}
