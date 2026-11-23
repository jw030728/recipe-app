import { expect, it } from "vitest";
import { duration, extractRecipe, ingredient } from "./extract";
import { validateDraft, toRecipe } from "../my-recipes/domain";
const url = "https://example.com/recipe";
const schema = (data: unknown) =>
  `<html><meta property="og:site_name" content="Test"><script type="application/ld+json">${JSON.stringify(data)}</script></html>`;
it("finds Recipe arrays/@graph and flattens ordered HowToSection/Step without invented heat/time", () => {
  const r = extractRecipe(
    schema({
      "@graph": [
        { "@type": "WebPage" },
        {
          "@type": ["Recipe"],
          name: "계란 요리",
          recipeCategory: "한식",
          difficulty: "초보",
          author: { name: "작성자" },
          recipeYield: "3 servings",
          totalTime: "PT20M",
          prepTime: "PT5M",
          cookTime: "PT15M",
          recipeIngredient: ["계란 3개", "½ 컵 우유", "소금 약간"],
          recipeInstructions: [
            {
              "@type": "HowToSection",
              itemListElement: [
                { "@type": "HowToStep", text: "<b>섞는다</b>" },
                { "@type": "HowToStep", text: "익힌다" },
              ],
            },
          ],
        },
      ],
    }),
    url,
  );
  expect(r.draft.base_servings).toBe(3);
  expect(r.draft.minutes).toBe("20");
  expect(r.draft.source?.author).toBe("작성자");
  expect(r.draft.ingredients[0]).toMatchObject({
    name: "달걀",
    quantity: "3",
    unit: "개",
  });
  expect(r.draft.ingredients[1]).toMatchObject({
    quantity: "0.5",
    unit: "컵",
    cupMl: "",
  });
  expect(r.draft.steps.map((s) => s.description)).toEqual(["섞는다", "익힌다"]);
  expect(r.draft.steps[0]).toMatchObject({
    heat: "unspecified",
    minutes: "",
    caution: "",
  });
  const valid = validateDraft(r.draft);
  expect(valid.source?.url).toBe(url);
  expect(
    toRecipe({
      id: "a",
      user_id: "a",
      document: valid,
      revision: 1,
      created_at: "",
      updated_at: "",
      photo_path: null,
    }).base_servings,
  ).toBe(3);
});
it.each([
  ["1½ cups milk", "1.5", "컵"],
  ["¼ 큰술 간장", "0.25", "큰술"],
  ["1/2~3/4 tsp sugar", "0.5~0.75", "작은술"],
  ["200g 양파", "200", "g"],
  ["2 garlic cloves", "2", ""],
])("parses %s", (raw, q, u) => {
  const r = ingredient(raw);
  expect(r.quantity).toBe(q);
  expect(r.unit).toBe(u);
});
it("preserves ambiguous units and qualitative quantities", () => {
  expect(ingredient("2 oz beef").quantity).toBe("");
  expect(ingredient("소금 약간").quantity).toBe("약간");
  expect(ingredient("2 garlic cloves").name).toBe("garlic cloves");
});
it("conservative semantic fallback excludes comments and advertising", () => {
  const r = extractRecipe(
    '<article><h1>국</h1><h2>재료</h2><ul><li>물 200ml</li></ul><aside><li>광고</li></aside><h2>조리 방법</h2><ol><li>끓여요</li></ol><div class="comments">댓글</div></article>',
    url,
  );
  expect(r.method).toBe("html");
  expect(r.draft.ingredients).toHaveLength(1);
  expect(r.rawSteps).toEqual(["끓여요"]);
  expect(r.draft.minutes).toBe("");
});
it("rejects non-recipes and unknown duration; does not execute HTML", () => {
  expect(() => extractRecipe("<h1>뉴스</h1>", url)).toThrow();
  expect(duration("PT1.5M")).toBe("");
  expect(duration("PT1H30M")).toBe("90");
  const r = extractRecipe(
    schema({
      "@type": "Recipe",
      name: "<img src=x onerror=alert(1)>요리",
      recipeIngredient: ["달걀 1개"],
    }),
    url,
  );
  expect(r.draft.title).toBe("요리");
  expect(r.draft.steps[0].description).toBe("");
});
it("keeps unit and numeric uncertainties visible for manual review", () => {
  expect(ingredient("우유 1 L")).toMatchObject({
    quantity: "1000",
    unit: "mL",
  });
  expect(ingredient("1 US cup milk")).toMatchObject({
    quantity: "1",
    cupMl: "236.5882",
  });
  expect(ingredient("1 cup milk").cupMl).toBe("");
  expect(ingredient("-1 g salt").quantity).toBe("");
  expect(ingredient("소금 0g").quantity).toBe("");
});
it("reports truncation and preserves an explicit supported category", () => {
  const r = extractRecipe(
    schema({
      "@type": "Recipe",
      name: "요리",
      recipeCategory: "간단요리",
      recipeIngredient: Array.from({ length: 55 }, (_, n) => `재료 ${n + 1}g`),
    }),
    url,
  );
  expect(r.draft.category).toBe("간단요리");
  expect(r.draft.ingredients).toHaveLength(50);
  expect(r.warnings.join(" ")).toContain("최대 재료 50개");
});
it("reads ImageObject metadata as text and never executes source markup", () => {
  const r = extractRecipe(
    schema({
      "@type": "Recipe",
      name: "안전한 요리",
      image: [{ "@type": "ImageObject", url: "https://example.com/photo.jpg" }],
      recipeIngredient: ["달걀 1개"],
      recipeInstructions: [{ "@type": "HowToStep", name: "<b>익힌다</b>" }],
    }),
    url,
  );
  expect(r.image).toBe("https://example.com/photo.jpg");
  expect(r.rawSteps).toEqual(["익힌다"]);
});
it("handles leading decimals and mixed ranges without treating percentages/name digits as amounts", () => {
  expect(ingredient(".5 cup milk")).toMatchObject({
    quantity: "0.5",
    unit: "컵",
  });
  expect(ingredient("1~1 1/2 cups flour")).toMatchObject({
    quantity: "1~1.5",
    unit: "컵",
  });
  expect(ingredient("2% milk 1 cup").quantity).toBe("");
  expect(ingredient("Vitamin B12 2g").quantity).toBe("");
});
it("recognizes colon headings and metadata in conservative English HTML", () => {
  const r = extractRecipe(
    '<meta name="author" content="Cook"><meta name="description" content="A simple dish"><main><h1>Egg</h1><h2>Ingredients:</h2><ul><li>1 egg</li></ul><h2>Directions:</h2><ol><li>Cook thoroughly.</li></ol></main>',
    url,
  );
  expect(r.method).toBe("html");
  expect(r.draft.description).toBe("A simple dish");
  expect(r.draft.source?.author).toBe("Cook");
  expect(r.rawSteps).toEqual(["Cook thoroughly."]);
});

it("leaves unprovided categories, difficulty and cooking details empty for review", () => {
  const r = extractRecipe(
    schema({ "@type": "Recipe", name: "요리", recipeIngredient: ["달걀 1개"] }),
    url,
  );
  expect(r.draft.category).toBe("");
  expect(r.draft.difficulty).toBe("");
  expect(r.draft.minutes).toBe("");
});
