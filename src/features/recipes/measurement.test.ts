import { describe, expect, it } from "vitest";
import { sampleRecipes } from "./data/recipes";
import { scaledRecipeIngredients, scaleIngredientQuantity } from "./servings";
import { formatQuantity } from "./presentation";
import {
  CUP_MILLILITERS,
  MEASUREMENT_POLICY,
  formatIngredientQuantity as format,
  formatMeasurement,
  measurementProse,
  withinMeasurementError,
} from "./measurement";

describe("shared kitchen measurement display", () => {
  it.each([
    [0.125, "⅛"],
    [0.25, "¼"],
    [1 / 3, "⅓"],
    [0.375, "⅜"],
    [0.5, "½"],
    [0.625, "⅝"],
    [2 / 3, "⅔"],
    [0.75, "¾"],
    [0.875, "⅞"],
  ])(
    "displays the exact kitchen fraction %s without inventing approximation",
    (value, expected) => {
      expect(format(value, "작은술")).toBe(`${expected}작은술`);
      expect(formatMeasurement(value, "작은술").approximate).toBe(false);
    },
  );
  it("uses mixed fractions and natural half-count labels", () => {
    expect(format(0.5, "개")).toBe("½개");
    expect(format(1.5, "개")).toBe("1개 반");
    expect(format(2.5, "쪽")).toBe("2쪽 반");
    expect(format(1.25, "장")).toBe("1¼장");
    expect(format(4 / 3, "작은술")).toBe("1⅓작은술");
    expect(format(1.5, "미국컵")).toBe("1½컵(약 355mL)");
  });
  it("marks real approximations and rejects fractions outside BOTH error limits", () => {
    expect(format(0.333, "작은술")).toBe("약 ⅓작은술");
    expect(format(1.333, "작은술")).toBe("약 1⅓작은술");
    expect(format(0.32, "작은술")).toBe("0.32작은술");
    expect(format(0.124, "작은술")).toBe("0.124작은술");
    expect(format(1000.34, "작은술")).not.toContain("⅓");
    expect(withinMeasurementError(0.333, 1 / 3, 0.002, 0.001)).toBe(true);
    expect(withinMeasurementError(0.32, 1 / 3, 0.002, 0.001)).toBe(false);
    expect(withinMeasurementError(1000.34, 1000 + 1 / 3, 0.002, 0.001)).toBe(
      false,
    );
  });
  it.each([
    [1, "1컵(약 237mL)", "1컵(200mL)"],
    [0.5, "½컵(약 118mL)", "½컵(100mL)"],
    [0.25, "¼컵(약 59mL)", "¼컵(50mL)"],
  ])(
    "keeps distinct cup bases and gives the selected amount's volume: %s",
    (amount, us, kr) => {
      expect(format(amount, "미국컵")).toBe(us);
      expect(format(amount, "US cup")).toBe(us);
      expect(format(amount, "한국 계량컵")).toBe(kr);
    },
  );
  it("honors an explicit source basis without normalizing every cup to 200/240", () => {
    expect(format(0.5, "컵", { cupMilliliters: 240 })).toBe("½컵(120mL)");
    expect(format(0.5, "컵", { cupMilliliters: 200 })).toBe("½컵(100mL)");
    expect(format(0.5, "컵")).toBe("½컵");
    expect(format(0.5, "종이컵")).toBe("½종이컵");
    for (const bad of [0, -1, NaN, Infinity, undefined])
      expect(format(0.5, "미국컵", { cupMilliliters: bad })).toBe("½컵");
  });
  it("preserves distinct cup provenance within one recipe after serving changes", () => {
    const ingredient = sampleRecipes[1].ingredients[0];
    const recipe = {
      ...sampleRecipes[1],
      base_servings: 2,
      ingredients: [
        { ...ingredient, quantity: 0.5, unit: "미국컵" as const },
        { ...ingredient, quantity: 0.5, unit: "한국 계량컵" as const },
        {
          ...ingredient,
          quantity: 0.5,
          unit: "컵" as const,
          measurement: { cupMilliliters: 240 },
        },
      ],
    };
    const original = structuredClone(recipe);
    expect(scaledRecipeIngredients(recipe, 4).map(formatQuantity)).toEqual([
      "1컵(약 237mL)",
      "1컵(200mL)",
      "1컵(240mL)",
    ]);
    expect(scaledRecipeIngredients(recipe, 1).map(formatQuantity)).toEqual([
      "¼컵(약 59mL)",
      "¼컵(50mL)",
      "¼컵(60mL)",
    ]);
    expect(recipe).toEqual(original);
  });
  it("converts small known cups to mL and refuses excessive whole-mL rounding", () => {
    expect(format(0.083, "미국컵")).toBe("약 20mL");
    expect(format(1 / 12, "미국컵")).toBe("약 20mL");
    expect(format(1 / 6, "미국컵")).toBe("약 39mL");
    expect(format(1 / 8, "미국컵")).toBe("약 30mL");
    expect(format(1 / 8, "한국 계량컵")).toBe("25mL");
    expect(format(0.083, "한국 계량컵")).toBe("16.6mL");
    expect(format(0.083, "컵")).toBe("0.083컵");
    expect(format(0.001, "미국컵")).toBe("약 0.236588mL");
    expect(withinMeasurementError(0.2365882, 0, 0.02, 0.5)).toBe(false);
    expect(withinMeasurementError(16.6, 17, 0.02, 0.5)).toBe(false);
  });
  it("always calculates equivalents from the unrounded scaled input", () => {
    expect(format(1.333, "컵", { cupMilliliters: 10000 })).toBe(
      "약 1⅓컵(13330mL)",
    );
    const raw = scaleIngredientQuantity(0.25, 1, 3);
    expect(raw).toBe(1 / 12);
    expect(format(raw, "미국컵")).toBe("약 20mL");
    expect(scaleIngredientQuantity(0.25, 4, 3)).toBe(1 / 3);
    expect(format(scaleIngredientQuantity(0.25, 4, 3), "미국컵")).toBe(
      "⅓컵(약 79mL)",
    );
  });
  it("does not convert grams to volume, retains small spice amounts and strips float noise", () => {
    expect(format(200.0, "g")).toBe("200g");
    expect(format(12.5, "ml")).toBe("12.5mL");
    expect(format(0.1 + 0.2, "g")).toBe("0.3g");
    expect(format(0.00004, "g")).toBe("0.00004g");
    expect(formatMeasurement(236.5882, "g").equivalent).toBeUndefined();
    for (const amount of [
      Number.MIN_VALUE,
      1e-100,
      0.0000001,
      0.00004123456,
      0.001115987,
      1 / 3,
      68 + 1 / 3,
      1e25,
    ]) {
      const display = formatMeasurement(amount, "g");
      const shown = Number(display.text.replace(/^약 /, "").replace(/g$/, ""));
      expect(shown).toBeGreaterThan(0);
      expect(
        withinMeasurementError(
          amount,
          shown,
          MEASUREMENT_POLICY.decimalRelativeError,
        ),
      ).toBe(true);
      expect(display.approximate).toBe(display.text.startsWith("약 "));
    }
  });
  it("uses a common unit for BOTH range ends, including crossing the small-cup threshold", () => {
    expect(format({ min: 0.5, max: 1.5 }, "개")).toBe("½~1½개");
    expect(format({ min: 1 / 3, max: 2 / 3 }, "작은술")).toBe("⅓~⅔작은술");
    expect(format({ min: 0.25, max: 0.5 }, "미국컵")).toBe(
      "¼~½컵(약 59~118mL)",
    );
    expect(format({ min: 0.083, max: 0.25 }, "미국컵")).toBe("약 20~59mL");
    expect(format({ min: 100, max: 200 }, "g")).toBe("100~200g");
  });
  it("preserves qualitative text and clearly flags unusable source values", () => {
    for (const text of ["약간", "적당량", "취향껏", "1~2꼬집"])
      expect(format(text, "")).toBe(text);
    expect(format("적당량", "큰술")).toBe("적당량 큰술");
    expect(format(null, "g")).toBe("수량 미기재 · g");
    expect(format(undefined, "미국컵")).toBe("수량 미기재 · 컵");
    for (const bad of [
      NaN,
      Infinity,
      -1,
      0,
      { min: 3, max: 1 },
      { min: NaN, max: 2 },
      { custom: "한 줌" },
      {},
    ]) {
      expect(format(bad, "g")).toContain("수량 확인 필요");
      expect(formatMeasurement(bad, "g").equivalent).toContain("원문:");
    }
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(() => format(circular, "g")).not.toThrow();
  });
  it("changes prose labels only, keeps audited source data and all servings immutable", () => {
    const original = structuredClone(sampleRecipes);
    for (const recipe of sampleRecipes)
      for (const servings of [1, 2, 4]) {
        for (const item of scaledRecipeIngredients(recipe, servings)) {
          const text = formatQuantity(item);
          expect(text).not.toMatch(/미국컵|US cup|한국 계량컵|NaN|Infinity/);
          expect(text).not.toContain("수량 확인 필요");
        }
      }
    expect(sampleRecipes).toEqual(original);
    expect(CUP_MILLILITERS.usCustomary).toBe(236.5882);
    expect(
      measurementProse("미국식 계량컵 · 미국컵 236.6ml · US cup · 한국 계량컵"),
    ).toBe("계량컵 · 컵 236.6mL · 컵 · 계량컵");
  });
});
