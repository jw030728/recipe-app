import { describe, expect, it } from "vitest";
import {
  emptyPreferences,
  normalizePreferences,
  parsePreferenceAction,
} from "./domain";

describe("versioned preference validation", () => {
  it("returns fresh safe defaults without household or serving settings", () => {
    const a = emptyPreferences(),
      b = emptyPreferences();
    a.cuisines.push("korean");
    expect(b.cuisines).toEqual([]);
    expect(b.onboardingStatus).toBe("incomplete");
    expect(Object.keys(b)).not.toContain("servings");
    expect(Object.keys(b)).not.toContain("householdSize");
  });
  it("supports optional selections and completed/skipped state", () => {
    expect(
      normalizePreferences({
        ...emptyPreferences(),
        onboardingStatus: "completed",
      }),
    ).not.toBeNull();
    expect(parsePreferenceAction({ action: "skip-onboarding" })).toEqual({
      action: "skip-onboarding",
    });
    expect(parsePreferenceAction({ action: "delete-preferences" })).toEqual({
      action: "delete-preferences",
    });
  });
  it("deduplicates selections and aliases while preserving custom names", () => {
    const result = normalizePreferences({
      ...emptyPreferences(),
      cuisines: ["korean", "korean"],
      foods: ["noodles"],
      avoidedIngredients: ["계란", "달걀", "돈육", "내재료"],
    });
    expect(result?.cuisines).toEqual(["korean"]);
    expect(result?.avoidedIngredients).toEqual(["달걀", "돼지고기", "내재료"]);
  });
  it("requires explicit consent for allergies and clears unneeded consent", () => {
    expect(
      normalizePreferences({ ...emptyPreferences(), allergies: ["계란"] }),
    ).toBeNull();
    const valid = normalizePreferences({
      ...emptyPreferences(),
      allergies: ["계란", "달걀"],
      allergyConsent: true,
    });
    expect(valid?.allergies).toEqual(["달걀"]);
    expect(valid?.allergyConsent).toBe(true);
    expect(
      normalizePreferences({ ...emptyPreferences(), allergyConsent: true })
        ?.allergyConsent,
    ).toBe(false);
  });
  it.each([
    { schemaVersion: 2 },
    { cuisines: ["unknown"] },
    { foods: ["unknown"] },
    { skill: "expert-ish" },
    { onboardingStatus: "unknown" },
    { allergyConsent: "yes" },
    { allergies: [""] },
    { avoidedIngredients: ["a".repeat(21)] },
    { avoidedIngredients: Array(51).fill("당근") },
    { allergies: Array(31).fill("당근"), allergyConsent: true },
    { cuisines: [null] },
  ])("rejects malformed data: %j", (value) => {
    expect(
      normalizePreferences({ ...emptyPreferences(), ...value }),
    ).toBeNull();
  });
  it("does not accept ownership, servings or arbitrary new fields as stored settings", () => {
    const result = parsePreferenceAction({
      action: "save-preferences",
      user_id: "someone-else",
      preferences: {
        ...emptyPreferences(),
        user_id: "someone-else",
        defaultServings: 4,
        householdSize: 3,
      },
    });
    expect(result).toEqual({
      action: "save-preferences",
      preferences: emptyPreferences(),
    });
  });
});
