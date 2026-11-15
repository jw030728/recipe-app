import { describe, expect, it } from "vitest";
import { sampleRecipes } from "./data/recipes";
import {
  filterRecipes as filterWithDictionary,
  matchIngredients as matchWithDictionary,
  recommendRecipes as recommendWithDictionary,
} from "./domain";
import { createIngredientDictionary } from "../ingredients/dictionary";
import { localIngredients } from "../ingredients/data/local-ingredients";
import type { Recipe, RecipeCategory } from "./types";
const dictionary = createIngredientDictionary(localIngredients);
const items = (names: string[]) =>
  names.map((name, index) => ({
    ...sampleRecipes[0].ingredients[0],
    id: `test-${index}`,
    name,
    ingredientId: dictionary.resolve(name)?.id ?? "custom",
  }));
const filterRecipes = (
  recipes: Recipe[],
  query: string,
  category: RecipeCategory | "전체",
) => filterWithDictionary(recipes, query, category, dictionary);
const matchIngredients = (recipe: Recipe, pantry: string[]) =>
  matchWithDictionary(recipe, pantry, dictionary);
const recommendRecipes = (recipes: Recipe[], pantry: string[]) =>
  recommendWithDictionary(recipes, pantry, dictionary);

describe("레시피 탐색", () => {
  it("계란 검색으로 달걀 레시피를 찾고 돈육 레시피도 표준 이름으로 검색한다", () => {
    expect(
      filterRecipes(sampleRecipes, "계란", "전체").map((recipe) => recipe.id),
    ).toEqual(["kimchi-rice", "egg-toast", "green-rice"]);
    const recipe = { ...sampleRecipes[0], ingredients: items(["돈육"]) };
    expect(filterRecipes([recipe], "돼지고기", "한식")).toEqual([recipe]);
  });
  it("제목과 재료 검색을 종류 필터와 함께 적용한다", () => {
    expect(
      filterRecipes(sampleRecipes, " 토마토 ", "전체").map((r) => r.id),
    ).toEqual(["tomato-pasta", "tofu-salad"]);
    expect(
      filterRecipes(sampleRecipes, "토마토", "양식").map((r) => r.id),
    ).toEqual(["tomato-pasta"]);
    expect(filterRecipes(sampleRecipes, "없는요리", "전체")).toEqual([]);
  });
  it("빈 검색어는 선택한 종류 전체를 반환한다", () => {
    expect(filterRecipes(sampleRecipes, "", "전체")).toHaveLength(6);
    expect(filterRecipes(sampleRecipes, "  ", "간단요리")).toHaveLength(2);
  });
  it("완성형과 조합형 한글을 동일하게 찾는다", () => {
    expect(
      filterRecipes(sampleRecipes, "김치".normalize("NFD"), "전체"),
    ).toHaveLength(1);
  });
});

describe("재료 기반 샘플 추천", () => {
  it("표준 명칭으로 비교하고 레시피와 냉장고 양쪽의 동의어를 중복 집계하지 않는다", () => {
    const recipe = {
      ...sampleRecipes[0],
      ingredients: items([
        "계란",
        "달걀",
        "돈육",
        "돼지고기",
        "직접 기른 허브",
      ]),
    };
    const result = matchIngredients(recipe, [
      "달걀",
      "계란",
      "돼지고기",
      "직접 기른 허브",
    ]);
    expect(result).toEqual({
      matched: ["달걀", "돼지고기", "직접 기른 허브"],
      missing: [],
      ratio: 1,
    });
    expect(recommendRecipes(sampleRecipes, ["계란"])).toEqual(
      recommendRecipes(sampleRecipes, ["달걀"]),
    );
  });
  it("재료가 없는 레시피의 일치율은 0이다", () => {
    expect(
      matchIngredients({ ...sampleRecipes[0], ingredients: [] }, []).ratio,
    ).toBe(0);
  });
  it("재료 중복을 중복 집계하지 않고 보유/부족 재료를 나눈다", () => {
    const match = matchIngredients(sampleRecipes[0], [
      " 김치 ",
      "김치",
      "달걀",
    ]);
    expect(match.matched).toEqual(["김치", "달걀"]);
    expect(match.missing).toEqual([
      "밥",
      "대파",
      "참기름",
      "식용유",
      "고추장",
      "김칫국물",
      "참깨",
    ]);
    expect(match.ratio).toBe(2 / 9);
  });
  it("일치율 우선, 동률이면 조리 시간순으로 정렬하며 원본은 보존한다", () => {
    const original = sampleRecipes.map((r) => r.id);
    const results = recommendRecipes(sampleRecipes, [
      "밥",
      "달걀",
      "대파",
      "간장",
    ]);
    expect(results[0].id).toBe("green-rice");
    expect(sampleRecipes.map((r) => r.id)).toEqual(original);
    const empty = recommendRecipes(sampleRecipes, []);
    expect(empty.map((r) => r.id)).toEqual([
      "kimchi-rice",
      "tofu-salad",
      "egg-toast",
      "garlic-pasta",
      "tomato-pasta",
      "green-rice",
    ]);
  });
});
