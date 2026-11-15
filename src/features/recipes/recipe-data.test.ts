import { describe, expect, it } from "vitest";
import { sampleRecipes } from "./data/recipes";
import { cookingSourceById } from "./data/sources";
import { localIngredients } from "../ingredients/data/local-ingredients";
import {
  formatQuantity,
  formatRecipeTime,
  formatStepTime,
  ingredientNames,
} from "./presentation";

describe("초보자 조리 데이터 계약", () => {
  it("기존 6개 레시피 ID와 저장용 식별자를 유지하고 JSON으로 보존된다", () => {
    expect(sampleRecipes.map((recipe) => recipe.id)).toEqual([
      "kimchi-rice",
      "tomato-pasta",
      "tofu-salad",
      "egg-toast",
      "green-rice",
      "garlic-pasta",
    ]);
    expect(JSON.parse(JSON.stringify(sampleRecipes))).toEqual(sampleRecipes);
  });
  it("모든 재료에 양수 분량·단위·손질·사전 ID와 실제 출처가 있다", () => {
    for (const recipe of sampleRecipes) {
      expect(Number.isInteger(recipe.servings)).toBe(true);
      const ids = new Set<string>();
      for (const item of recipe.ingredients) {
        expect(item.quantity).toBeGreaterThan(0);
        expect(Number.isFinite(item.quantity)).toBe(true);
        expect(item.unit).toBeTruthy();
        expect(item.preparation).toBeTruthy();
        expect(ids.has(item.id)).toBe(false);
        ids.add(item.id);
        expect(
          localIngredients.find(
            (ingredient) => ingredient.id === item.ingredientId,
          )?.canonicalName,
        ).toBe(item.name);
        expect(item.sourceIds.length).toBeGreaterThan(0);
        for (const id of item.sourceIds)
          expect(cookingSourceById.has(id), id).toBe(true);
      }
    }
  });
  it("모든 단계의 재료 참조·완료 기준·주의사항과 순서 ID가 유효하다", () => {
    for (const recipe of sampleRecipes) {
      const ids = new Set(recipe.ingredients.map((item) => item.id));
      const used = new Set<string>();
      expect(new Set(recipe.steps.map((step) => step.id)).size).toBe(
        recipe.steps.length,
      );
      for (const step of recipe.steps) {
        expect(step.title).toBeTruthy();
        expect(step.instructions.length).toBeGreaterThan(0);
        expect(step.doneness).toBeTruthy();
        expect(step.cautions.length).toBeGreaterThan(0);
        expect(step.heat.note).toBeTruthy();
        expect(step.timing.note).toBeTruthy();
        for (const id of step.ingredientIds) {
          expect(ids.has(id), `${recipe.id}/${id}`).toBe(true);
          used.add(id);
        }
        for (const id of [
          ...step.sourceIds,
          ...step.heat.sourceIds,
          ...step.timing.sourceIds,
        ])
          expect(cookingSourceById.has(id), id).toBe(true);
        if (!["off", "toaster"].includes(step.heat.level))
          expect(step.heat.sourceIds.length).toBeGreaterThan(0);
      }
      expect([...used].sort()).toEqual([...ids].sort());
    }
  });
  it("숫자 단계 시간은 확인한 출처 범위만 사용하고 나머지는 null로 유지한다", () => {
    const audited: Record<string, [number, number, string]> = {
      "kimchi-rice/kimchi": [60, 60, "maangchi-kimchi"],
      "kimchi-rice/rice": [420, 420, "maangchi-kimchi"],
      "kimchi-rice/egg": [90, 120, "maangchi-egg"],
      "tomato-pasta/garlic": [60, 120, "barilla-tomato"],
      "tomato-pasta/tomato": [120, 180, "barilla-tomato"],
      "tofu-salad/first-side": [300, 300, "maangchi-tofu"],
      "tofu-salad/second-side": [300, 300, "maangchi-tofu"],
      "garlic-pasta/garlic": [60, 60, "goodfood-garlic"],
    };
    for (const recipe of sampleRecipes)
      for (const step of recipe.steps) {
        if (step.timing.kind === "reference") {
          const expected = audited[`${recipe.id}/${step.id}`];
          expect(expected).toBeDefined();
          expect([step.timing.minSeconds, step.timing.maxSeconds]).toEqual(
            expected.slice(0, 2),
          );
          expect(step.timing.sourceIds).toContain(expected[2]);
        } else {
          expect(step.timing.minSeconds).toBeNull();
          expect(step.timing.maxSeconds).toBeNull();
        }
      }
  });
  it("시간 미기재를 임의 총 시간으로 바꾸지 않는다", () => {
    const recipe = sampleRecipes.find((item) => item.id === "green-rice")!;
    expect(recipe.time.referenceMinutes).toBeNull();
    expect(formatRecipeTime(recipe)).toBe("완료 상태 기준");
    expect(recipe.steps.every((step) => step.timing.kind === "condition")).toBe(
      true,
    );
  });
  it("계량·시간 단위와 포장 지침을 서로 구분해 표시한다", () => {
    expect(
      formatQuantity(
        sampleRecipes[0].ingredients.find((item) => item.id === "juice")!,
      ),
    ).toBe("¼컵(약 59mL)");
    expect(formatQuantity(sampleRecipes[1].ingredients[0])).toBe("200g");
    expect(
      formatStepTime(
        sampleRecipes[1].steps.find((step) => step.id === "garlic")!,
      ),
    ).toBe("약 1~2분");
    expect(
      formatStepTime(
        sampleRecipes[1].steps.find((step) => step.id === "boil")!,
      ),
    ).toBe("포장지 조리 시간");
  });
  it("선택 고명과 조리용 물은 재료 표에 남기면서 추천 분모에서 제외한다", () => {
    expect(
      sampleRecipes[0].ingredients.some((item) => item.name === "물"),
    ).toBe(true);
    expect(ingredientNames(sampleRecipes[0])).not.toContain("물");
    expect(ingredientNames(sampleRecipes[0])).not.toContain("김");
  });
  it("출처는 HTTPS 주소이며 원문 시간의 범위를 표시한다", () => {
    for (const recipe of sampleRecipes) {
      expect(recipe.adaptationNotes.length).toBeGreaterThan(0);
      expect(recipe.measurementNotes.length).toBeGreaterThan(0);
      if (recipe.time.referenceMinutes !== null)
        expect(cookingSourceById.has(recipe.time.sourceId!)).toBe(true);
      for (const id of recipe.sourceIds)
        expect(new URL(cookingSourceById.get(id)!.url).protocol).toBe("https:");
    }
  });
});
