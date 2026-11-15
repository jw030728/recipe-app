import { describe, expect, it } from "vitest";
import { localIngredients } from "./data/local-ingredients";
import {
  canonicalizeIngredientNames,
  createIngredientDictionary,
} from "./dictionary";
import { ingredientRepository } from "./repository";
import { sampleRecipes } from "../recipes/data/recipes";

const dictionary = createIngredientDictionary(localIngredients);

describe("로컬 식재료 사전", () => {
  it("표준 명칭과 동의어가 같은 ID를 가리킨다", () => {
    expect(dictionary.resolve("계란")?.id).toBe(dictionary.resolve("달걀")?.id);
    expect(dictionary.resolve("돈육")?.id).toBe(
      dictionary.resolve("돼지고기")?.id,
    );
    expect(dictionary.canonicalize("계란")).toBe("달걀");
    expect(dictionary.canonicalize("돈육")).toBe("돼지고기");
  });
  it("부분 동의어로 표준 명칭을 한 번만 추천한다", () => {
    expect(
      dictionary.search("계").find((item) => item.id === "egg"),
    ).toMatchObject({ canonicalName: "달걀", aliases: ["계란"] });
    expect(dictionary.search("계란").map((item) => item.id)).toEqual(["egg"]);
    expect(dictionary.search("돈").map((item) => item.id)).toEqual(["pork"]);
    const results = dictionary.search("고기");
    expect(new Set(results.map((item) => item.id)).size).toBe(results.length);
  });
  it("정확한 이름과 접두어를 우선하고 결과 개수를 제한한다", () => {
    expect(dictionary.search("파")[0].canonicalName).toBe("파스타면");
    expect(dictionary.search("파", 1)).toHaveLength(1);
    expect(dictionary.search("고기", 0)).toEqual([]);
    expect(dictionary.search(" ")).toEqual([]);
    expect(dictionary.search("사전에없는이름")).toEqual([]);
  });
  it("한글 정규화·공백과 알려지지 않은 재료를 처리한다", () => {
    expect(dictionary.canonicalize(" 계란 ".normalize("NFD"))).toBe("달걀");
    expect(dictionary.canonicalize("돼지 고기")).toBe("돼지고기");
    expect(dictionary.key("계란")).toBe(dictionary.key("달걀"));
    expect(dictionary.canonicalize(" 직접 기른 허브 ")).toBe("직접 기른 허브");
    expect(dictionary.resolve("직접 기른 허브")).toBeUndefined();
    expect(dictionary.key("쌀")).not.toBe(dictionary.key("밥"));
  });
  it("기존 저장값을 표준화하고 동의어 중복만 정리하며 원본은 보존한다", () => {
    const legacy = ["계란", "달걀", "돈육", "돼지고기", "직접 기른 허브"];
    expect(canonicalizeIngredientNames(legacy, dictionary)).toEqual([
      "달걀",
      "돼지고기",
      "직접 기른 허브",
    ]);
    expect(legacy).toHaveLength(5);
  });
  it("모호한 동의어와 중복 ID는 조기에 거부한다", () => {
    const item = { id: "one", canonicalName: "재료1", aliases: ["별명"] };
    expect(() =>
      createIngredientDictionary([
        item,
        { ...item, id: "two", canonicalName: "재료2" },
      ]),
    ).toThrow();
    expect(() =>
      createIngredientDictionary([
        item,
        { ...item, canonicalName: "재료2", aliases: [] },
      ]),
    ).toThrow();
  });
  it("현재 샘플 레시피의 모든 재료를 사전에서 찾을 수 있다", () => {
    for (const recipe of sampleRecipes) {
      for (const item of recipe.ingredients)
        expect(dictionary.resolve(item.name), item.name).toBeDefined();
    }
  });
  it("Repository 결과를 변경해도 로컬 원본에 영향을 주지 않는다", async () => {
    const items = await ingredientRepository.list();
    items[0].canonicalName = "변경한 이름";
    expect((await ingredientRepository.list())[0].canonicalName).toBe("달걀");
  });
});
