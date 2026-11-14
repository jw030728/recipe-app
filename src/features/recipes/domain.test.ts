import { describe, expect, it } from "vitest";
import { sampleRecipes } from "./data/recipes";
import { filterRecipes, matchIngredients, recommendRecipes } from "./domain";

describe("레시피 탐색", () => {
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
  it("재료 중복을 중복 집계하지 않고 보유/부족 재료를 나눈다", () => {
    const match = matchIngredients(sampleRecipes[0], [
      " 김치 ",
      "김치",
      "달걀",
    ]);
    expect(match.matched).toEqual(["김치", "달걀"]);
    expect(match.missing).toEqual(["밥", "대파", "참기름"]);
    expect(match.ratio).toBe(2 / 5);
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
    expect(empty.map((r) => r.minutes)).toEqual([10, 10, 10, 15, 20, 25]);
  });
});
