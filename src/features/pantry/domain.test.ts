import { describe, expect, it } from "vitest";
import {
  addIngredient as addWithDictionary,
  isPantry,
  MAX_PANTRY_ITEMS,
} from "./domain";

import { createIngredientDictionary } from "../ingredients/dictionary";
import { localIngredients } from "../ingredients/data/local-ingredients";
const dictionary = createIngredientDictionary(localIngredients);
const addIngredient = (current: string[], input: string) =>
  addWithDictionary(current, input, dictionary);

describe("재료 입력", () => {
  it("동의어로 입력해도 표준 명칭으로 등록하고 양방향 중복을 막는다", () => {
    expect(addIngredient([], "계란").items).toEqual(["달걀"]);
    expect(addIngredient([], "돈육").items).toEqual(["돼지고기"]);
    for (const [stored, input] of [
      ["달걀", "계란"],
      ["계란", "달걀"],
      ["돼지고기", "돈육"],
      ["돈육", "돼지고기"],
    ]) {
      expect(addIngredient([stored], input).error).toContain("이미 냉장고");
    }
  });
  it("사전 밖의 재료를 직접 입력하는 기존 동작을 유지한다", () => {
    expect(addIngredient(["계란", "달걀"], "직접 기른 허브").items).toEqual([
      "달걀",
      "직접 기른 허브",
    ]);
  });
  it("공백을 제거하고 원본을 수정하지 않는다", () => {
    const current = ["달걀"];
    expect(addIngredient(current, " 토마토 ")).toEqual({
      items: ["달걀", "토마토"],
    });
    expect(current).toEqual(["달걀"]);
  });
  it("빈 이름, 긴 이름, 중복, 보관 한도를 검증한다", () => {
    expect(addIngredient([], " ").error).toBeTruthy();
    expect(addIngredient([], "가".repeat(21)).error).toBeTruthy();
    expect(addIngredient(["달걀"], " 달걀 ").error).toBeTruthy();
    expect(addIngredient(["달걀"], "달걀".normalize("NFD")).error).toBeTruthy();
    expect(
      addIngredient(
        Array.from({ length: MAX_PANTRY_ITEMS }, (_, i) => `재료${i}`),
        "토마토",
      ).error,
    ).toBeTruthy();
  });
  it("브라우저에서 복원하는 데이터의 형식을 확인한다", () => {
    expect(isPantry(["김치", "달걀"])).toBe(true);
    expect(isPantry([])).toBe(true);
    for (const invalid of [
      null,
      {},
      [3],
      [""],
      [" "],
      ["가".repeat(21)],
      Array(51).fill("김치"),
    ]) {
      expect(isPantry(invalid)).toBe(false);
    }
  });
});
