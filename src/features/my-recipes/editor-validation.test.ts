import { expect, it } from "vitest";
import { newDraft, validateDraft } from "./domain";
import { editorErrors, errorStep } from "./editor-validation";
it("maps required fields to the right editor steps", () => {
  const errors = editorErrors(newDraft());
  expect(Object.keys(errors)).toEqual([
    "title",
    "ingredient-0-name",
    "ingredient-0-quantity",
    "step-0-description",
  ]);
  expect(Object.keys(errors).map(errorStep)).toEqual([0, 1, 1, 2]);
});
it("validates whitespace, times and quantity formats without mutating input", () => {
  const d = newDraft();
  d.title = "  ";
  d.minutes = "1.5";
  d.ingredients[0].name = " ";
  d.ingredients[0].quantity = "0";
  d.steps[0].minutes = "1441";
  const copy = structuredClone(d);
  expect(editorErrors(d)).toHaveProperty("minutes");
  expect(editorErrors(d)).toHaveProperty("step-0-minutes");
  expect(editorErrors(d)).toHaveProperty("ingredient-0-quantity");
  expect(d).toEqual(copy);
});
it.each(["0.5", "1~2", "약간", "적당량", "취향껏"])(
  "matches existing quantity validation for %s",
  (q) => {
    const d = newDraft();
    d.title = "요리";
    d.ingredients[0].name = "계란";
    d.ingredients[0].quantity = q;
    d.steps[0].description = "익힌다";
    expect(editorErrors(d)).toEqual({});
    expect(validateDraft(d).ingredients[0].name).toBe("달걀");
  },
);

it("requires the user to review missing imported category and difficulty", () => {
  const d = { ...newDraft(), category: "", difficulty: "" };
  expect(editorErrors(d)).toMatchObject({
    category: "요리 종류를 선택해 주세요.",
    difficulty: "난이도를 선택해 주세요.",
  });
});
