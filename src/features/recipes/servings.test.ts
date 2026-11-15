import { describe, expect, it } from "vitest";
import { sampleRecipes } from "./data/recipes";
import {
  createRecipeDraft,
  formatIngredientQuantity,
  initialRecipeServings,
  recipeBaseServings,
  scaledRecipeIngredients,
  scaleIngredientQuantity,
} from "./servings";
import type { RecipeIngredient } from "./types";

function freezeDeep(value: unknown) {
  if (!value || typeof value !== "object") return;
  Object.freeze(value);
  Object.values(value).forEach(freezeDeep);
}

describe("recipe-specific serving calculations", () => {
  it.each([undefined, null, 0, -1, NaN, Infinity, "2", {}, false])(
    "uses a safe base of 1 for %s",
    (value) => {
      expect(recipeBaseServings(value)).toBe(1);
      expect(initialRecipeServings(value)).toBe(1);
    },
  );

  it.each([1, 2, 4] as const)(
    "initially selects the supported recipe base %s",
    (base) => {
      expect(recipeBaseServings(base)).toBe(base);
      expect(initialRecipeServings(base)).toBe(base);
    },
  );

  it.each([3, 0.5, 6])(
    "preserves positive non-selectable base %s but initially selects 1",
    (base) => {
      expect(recipeBaseServings(base)).toBe(base);
      expect(initialRecipeServings(base)).toBe(1);
    },
  );

  it("scales numbers using the original base rather than legacy serving metadata", () => {
    expect(scaleIngredientQuantity(2, 4, 2)).toBe(4);
    expect(scaleIngredientQuantity(2, 1, 2)).toBe(1);
    expect(scaleIngredientQuantity(3, 1, 3)).toBe(1);
    expect(scaleIngredientQuantity(0.25, 2, 1)).toBe(0.5);
    const withoutBase = { ...sampleRecipes[0], base_servings: undefined };
    expect(scaledRecipeIngredients(withoutBase, 2)[0].quantity).toBe(2);
    expect(createRecipeDraft(withoutBase).base_servings).toBe(1);
    expect(
      createRecipeDraft({ ...withoutBase, base_servings: 3 }).base_servings,
    ).toBe(3);
  });

  it("scales both range ends without mutating the source and keeps units", () => {
    const original = Object.freeze({ min: 0.5, max: 2 });
    const result = scaleIngredientQuantity(original, 4, 2);
    expect(result).toEqual({ min: 1, max: 4 });
    expect(original).toEqual({ min: 0.5, max: 2 });
    expect(formatIngredientQuantity(result, "큰술")).toBe("1~4 큰술");
    expect(
      formatIngredientQuantity(
        scaleIngredientQuantity({ min: 100, max: 200 }, 1, 2),
        "g",
      ),
    ).toBe("50~100g");
  });

  it("preserves qualitative, absent, malformed and unscalable source quantities", () => {
    for (const quantity of [
      "약간",
      "적당량",
      "제품 안내대로",
      "1~2꼬집",
      null,
      undefined,
      -2,
      NaN,
      { min: 3, max: 1 },
      { min: NaN, max: 2 },
      { custom: "한 줌" },
      {},
    ]) {
      expect(
        scaleIngredientQuantity(quantity as RecipeIngredient["quantity"], 4, 2),
      ).toBe(quantity);
    }
    expect(formatIngredientQuantity("약간", "")).toBe("약간");
    expect(formatIngredientQuantity("적당량", "큰술")).toBe("적당량 큰술");
    expect(formatIngredientQuantity(undefined, "g")).toBe("수량 미기재 · g");
    expect(formatIngredientQuantity(null, "큰술")).toBe("수량 미기재 · 큰술");
    expect(formatIngredientQuantity(null, "")).toBe("수량 미기재");
    expect(formatIngredientQuantity({ custom: "한 줌" }, "")).toBe(
      '{"custom":"한 줌"}',
    );
    expect(formatIngredientQuantity({}, "g")).toBe("{} g");
    expect(formatIngredientQuantity({ min: "원문", max: null }, "g")).toBe(
      '{"min":"원문","max":null} g',
    );
  });

  it("rounds displayed fractions without introducing float noise or rounding positive tiny values to zero", () => {
    expect(
      formatIngredientQuantity(scaleIngredientQuantity(0.1, 3, 1), "g"),
    ).toBe("0.3g");
    expect(
      formatIngredientQuantity(scaleIngredientQuantity(1, 1, 3), "개"),
    ).toBe("0.333 개");
    expect(formatIngredientQuantity(2, "ml")).toBe("2ml");
    expect(formatIngredientQuantity(0.25, "미국컵")).toBe("¼ 미국컵");
    expect(formatIngredientQuantity(0.00004, "g")).toBe("0.00004g");
    expect(scaleIngredientQuantity(Number.MAX_VALUE, 4, 8)).toBe(
      Number.MAX_VALUE * 0.5,
    );
    expect(scaleIngredientQuantity(2, 0, 2)).toBe(2);
    expect(scaleIngredientQuantity(2, NaN, 2)).toBe(2);
  });

  it("keeps all original sample quantities, identifiers, units and cooking instructions immutable", () => {
    expect(sampleRecipes.map((recipe) => recipe.base_servings)).toEqual([
      3, 2, 2, 4, 2, 2,
    ]);
    const originals = structuredClone(sampleRecipes);
    const frozen = structuredClone(sampleRecipes);
    frozen.forEach(freezeDeep);
    for (const recipe of frozen) {
      for (const selected of [1, 2, 4]) {
        const scaled = scaledRecipeIngredients(recipe, selected);
        expect(scaled.map((item) => item.id)).toEqual(
          recipe.ingredients.map((item) => item.id),
        );
        expect(scaled.map((item) => item.unit)).toEqual(
          recipe.ingredients.map((item) => item.unit),
        );
        expect(scaled).not.toBe(recipe.ingredients);
      }
    }
    expect(frozen).toEqual(originals);
    expect(sampleRecipes).toEqual(originals);
  });
});
