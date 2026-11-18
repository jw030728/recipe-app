import { expect, it } from "vitest";
import { homeView, mobileSection } from "./mobile";
it("preserves all home sections and falls back safely", () => {
  for (const v of ["home", "recipes", "pantry", "saved"] as const)
    expect(homeView(v)).toBe(v);
  for (const v of [null, "unknown", "__proto__"])
    expect(homeView(v)).toBe("home");
});
it.each([
  ["/", null, "home"],
  ["/", "recipes", "recipes"],
  ["/", "pantry", "pantry"],
  ["/", "saved", "library"],
  ["/my-recipes", null, "library"],
  ["/account", null, "my"],
  ["/recipes/community", null, "recipes"],
  ["/recipes/community/123", null, "recipes"],
])("maps %s %s to %s", (path, view, result) => {
  expect(mobileSection(path!, view)).toBe(result);
});
it.each([
  "/auth",
  "/auth/update-password",
  "/onboarding",
  "/account/preferences",
  "/missing",
])("hides navigation in focused or unknown route %s", (path) => {
  expect(mobileSection(path, null)).toBeNull();
});
