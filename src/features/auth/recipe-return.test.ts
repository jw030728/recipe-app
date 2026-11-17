import { expect, it } from "vitest";
import { sampleRecipes } from "@/features/recipes/data/recipes";
import { recipeReturn, recipeLoginHref } from "./recipe-return";
const id = "11111111-1111-4111-8111-111111111111";
it.each([1, 2, 4])(
  "canonicalizes public and sample returns for %i servings",
  (n) => {
    expect(
      recipeReturn(`/recipes/community/${id}?servings=${n}`)?.servings,
    ).toBe(n);
    for (const r of sampleRecipes) {
      const href = recipeLoginHref(r.id, n);
      const u = new URL(href, "https://hankki.test");
      expect(recipeReturn(u.searchParams.get("returnTo"))?.recipeId).toBe(r.id);
    }
  },
);
it.each([
  "https://evil.test",
  "//evil.test",
  "/\\evil.test",
  "javascript:alert(1)",
  " /?recipe=egg-toast",
  "/auth",
  "/account",
  "/my-recipes",
  "/?recipe=egg-toast&servings=3",
  "/?recipe=egg-toast&servings=Infinity",
  "/?recipe=egg-toast&next=https://evil.test",
  "/?recipe=egg-toast&recipe=tofu-salad",
  "/?recipe=egg-toast#x",
  "/%2f%2fevil.test",
  "/recipes/community/../community/" + id,
  "/recipes/community/" + id + "?recipe=egg-toast",
  null,
  "\n/?recipe=egg-toast",
])("rejects unsafe or unsupported return %s", (value) => {
  expect(recipeReturn(value)).toBeNull();
});
it("never builds a login link for private namespaced IDs or invalid servings", () => {
  expect(recipeLoginHref(`user:${id}`, 1)).toBe("/auth");
  expect(recipeLoginHref(id, 0, true)).toBe("/auth");
  expect(recipeReturn("/?recipe=egg-toast")?.servings).toBeUndefined();
});
