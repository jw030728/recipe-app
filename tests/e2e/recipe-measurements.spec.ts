import { expect, test } from "@playwright/test";
import { sampleRecipes } from "../../src/features/recipes/data/recipes";

// Independently calculated examples; these expectations do not call the formatter.
const examples = [
  {
    id: "kimchi-rice",
    ingredient: "김칫국물",
    labels: ["약 20mL", "약 39mL", "⅓컵"],
    equivalents: [null, null, "(약 79mL)"],
  },
  {
    id: "tomato-pasta",
    ingredient: "마늘",
    labels: ["½쪽", "1쪽", "2쪽"],
  },
  {
    id: "tofu-salad",
    ingredient: "식용유",
    labels: ["1½큰술", "3큰술", "6큰술"],
  },
  {
    id: "egg-toast",
    ingredient: "달걀",
    labels: ["1개 반", "3개", "6개"],
  },
  {
    id: "green-rice",
    ingredient: "밥",
    labels: ["1½컵", "3컵", "6컵"],
    equivalents: ["(약 355mL)", "(약 710mL)", "(약 1420mL)"],
  },
  {
    id: "garlic-pasta",
    ingredient: "올리브유",
    labels: ["1½큰술", "3큰술", "6큰술"],
  },
];

for (const example of examples) {
  const recipe = sampleRecipes.find((item) => item.id === example.id)!;
  test(`${recipe.title}: 1·2·4인분 계량 표시와 기존 조리 안내 보존`, async ({
    page,
  }) => {
    await page.goto("/");
    await page
      .getByRole("button", { name: `${recipe.title} 레시피 보기`, exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    const steps = await dialog.locator(".recipe-steps").innerText();
    const row = dialog.locator(".ingredient-table tbody tr").filter({
      has: page.getByText(example.ingredient, { exact: true }),
    });
    for (const [index, servings] of [1, 2, 4].entries()) {
      await dialog
        .getByRole("combobox", { name: "재료 분량" })
        .selectOption(String(servings));
      await expect(row.locator(".measurement-value")).toHaveText(
        example.labels[index],
      );
      const equivalent = example.equivalents?.[index];
      if (equivalent)
        await expect(row.locator(".measurement-equivalent")).toHaveText(
          equivalent,
        );
      else await expect(row.locator(".measurement-equivalent")).toHaveCount(0);
      expect(await dialog.locator(".recipe-steps").innerText()).toBe(steps);
    }
    await dialog.getByText("계량 기준과 준비 도구", { exact: true }).click();
    await dialog.getByText("조리 자료와 분량 안내", { exact: true }).click();
    await expect(dialog).not.toContainText(
      /미국컵|미국식 계량컵|US cup|한국 계량컵|NaN|Infinity/,
    );
    await dialog.getByRole("button", { name: "레시피 닫기" }).click();
  });
}

test("컵 괄호와 분수 달걀 안내는 좁은 화면에서도 넘치지 않는다", async ({
  page,
}) => {
  await page.goto("/");
  for (const title of ["대파 달걀 볶음밥", "포근한 에그 토스트"]) {
    await page
      .getByRole("button", { name: `${title} 레시피 보기`, exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("combobox", { name: "재료 분량" }).selectOption("1");
    await expect(dialog.locator(".measurement-note")).toHaveCount(1);
    await expect(dialog.locator(".measurement-note")).toContainText(
      "풀어 고르게 섞어 계량",
    );
    for (const width of [320, 375, 430, 768, 1280]) {
      await page.setViewportSize({ width, height: 850 });
      expect(
        await dialog.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      ).toBe(true);
      const quantities = dialog.locator(".ingredient-quantity");
      for (const quantity of await quantities.all())
        expect(
          await quantity.evaluate(
            (element) => element.scrollWidth <= element.clientWidth,
          ),
        ).toBe(true);
    }
    await dialog.getByRole("button", { name: "레시피 닫기" }).click();
  }
});
