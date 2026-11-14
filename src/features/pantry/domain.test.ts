import { describe, expect, it } from "vitest";
import { addIngredient, isPantry, MAX_PANTRY_ITEMS } from "./domain";

describe("재료 입력", () => {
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
