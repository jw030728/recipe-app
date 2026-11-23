import { describe, it, expect } from "vitest";
import {
  newDraft,
  validateDraft,
  quantity,
  toRecipe,
  type PrivateRecipe,
} from "./domain";
import { scaledRecipeIngredients } from "../recipes/servings";
import { formatQuantity } from "../recipes/presentation";
const valid = () => {
  const d = newDraft();
  d.title = "내 달걀 요리";
  d.ingredients[0] = {
    ...d.ingredients[0],
    name: "계란",
    quantity: "1.5",
    unit: "개",
  };
  d.steps[0].description = "달걀을 익힌다";
  return d;
};
describe("private recipe contract", () => {
  it("canonicalizes synonyms and keeps original input untouched", () => {
    const d = valid();
    const copy = structuredClone(d);
    expect(validateDraft(d).ingredients[0].name).toBe("달걀");
    expect(d).toEqual(copy);
  });
  it.each(["", "0", "-1", "NaN", "Infinity", "1/0", "2~1", "0~2", "1000001"])(
    "rejects invalid quantity %s",
    (v) => expect(() => quantity(v)).toThrow(),
  );
  it.each(["약간", "적당량", "취향껏"])("preserves %s", (v) =>
    expect(quantity(v)).toBe(v),
  );
  it("accepts numeric ranges and fractions as numeric decimals", () => {
    expect(quantity("0.25")).toBe(0.25);
    expect(quantity("1~2")).toEqual({ min: 1, max: 2 });
  });
  it("validates required fields and limits", () => {
    expect(() => validateDraft(newDraft())).toThrow();
    for (const patch of [
      { base_servings: 0 },
      { title: "x".repeat(101) },
      { minutes: "-1" },
      { ingredients: [] },
      { steps: [] },
      { difficulty: "x" },
    ])
      expect(() => validateDraft({ ...valid(), ...patch })).toThrow();
  });
  it("adapts private recipe to existing serving and measurement functions", () => {
    const d = valid();
    const row = { id: "uuid", document: d } as PrivateRecipe;
    const r = toRecipe(row);
    expect(r.id).toBe("user:uuid");
    expect(r.ingredients[0].ingredientId).toBe("egg");
    expect(formatQuantity(scaledRecipeIngredients(r, 1)[0])).toBe("1개 반");
    expect(formatQuantity(scaledRecipeIngredients(r, 4)[0])).toBe("6개");
    expect(row.document).toEqual(d);
  });
  it("preserves source cup basis", () => {
    const d = valid();
    d.ingredients[0] = {
      ...d.ingredients[0],
      quantity: "0.5",
      unit: "컵",
      cupMl: "236.5882",
    };
    expect(
      formatQuantity(
        toRecipe({ id: "uuid", document: d } as PrivateRecipe).ingredients[0],
      ),
    ).toBe("½컵(약 118mL)");
    d.ingredients[0].cupMl = "200";
    expect(
      formatQuantity(
        toRecipe({ id: "uuid", document: d } as PrivateRecipe).ingredients[0],
      ),
    ).toBe("½컵(100mL)");
  });
});
