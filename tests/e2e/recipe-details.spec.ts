import { expect, test } from "@playwright/test";
import { sampleRecipes } from "../../src/features/recipes/data/recipes";
import { initialRecipeServings } from "../../src/features/recipes/servings";

test("6개 레시피 모두 정량·단계·완료 기준·주의·조리 출처를 보여준다", async ({
  page,
}) => {
  await page.goto("/");
  for (const recipe of sampleRecipes) {
    const trigger = page.getByRole("button", {
      name: `${recipe.title} 레시피 보기`,
      exact: true,
    });
    await trigger.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("table")).toHaveAccessibleName(
      `${initialRecipeServings(recipe.base_servings)}인분 재료 분량과 손질`,
    );
    await expect(dialog.locator(".ingredient-table tbody tr")).toHaveCount(
      recipe.ingredients.length,
    );
    await expect(dialog.locator(".ingredient-quantity")).toHaveCount(
      recipe.ingredients.length,
    );
    const steps = dialog
      .getByRole("list", { name: "차근차근, 만들어볼까요?" })
      .getByRole("listitem");
    await expect(steps).toHaveCount(recipe.steps.length);
    await expect(dialog.locator(".step-doneness")).toHaveCount(
      recipe.steps.length,
    );
    await expect(dialog.locator(".step-caution")).toHaveCount(
      recipe.steps.reduce((sum, step) => sum + step.cautions.length, 0),
    );
    await dialog.getByText("계량 기준과 준비 도구", { exact: true }).click();
    await expect(dialog.getByText("준비 도구", { exact: true })).toBeVisible();
    await dialog.getByText("조리 자료와 분량 안내", { exact: true }).click();
    await expect(dialog.locator(".source-links a")).toHaveCount(
      recipe.sourceIds.length,
    );
    await dialog.getByRole("button", { name: "레시피 닫기" }).click();
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
  }
});

test("마늘 오일 파스타의 중불·약 1분·색과 쓴맛 주의를 읽을 수 있다", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "마늘 오일 파스타 레시피 보기", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  const step = dialog.getByRole("listitem").filter({
    has: page.getByRole("heading", {
      name: "마늘은 연한 황금색까지만 볶아요",
    }),
  });
  await expect(step.locator(".step-meta")).toContainText("중불");
  await expect(step.locator(".step-meta")).toContainText("약 1분");
  await expect(step.locator(".step-doneness")).toContainText("연한 황금색");
  await expect(step.locator(".step-caution")).toContainText("쓴맛");
  await expect(dialog.locator(".ingredient-table")).toContainText("200g");
  await expect(
    dialog.getByText("포장지 조리 시간", { exact: true }),
  ).toBeAttached();
});

test("모바일 상세는 가로 넘침 없이 읽히고 마지막 단계에서도 닫을 수 있다", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", {
      name: "반숙 달걀 김치볶음밥 레시피 보기",
      exact: true,
    })
    .click();
  const dialog = page.getByRole("dialog");
  for (const width of [320, 375, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    await dialog.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(
      dialog.getByRole("button", { name: "레시피 닫기" }),
    ).toBeInViewport();
    expect(
      await dialog.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    ).toBe(true);
    const fontSize = await dialog
      .locator(".step-instructions p")
      .first()
      .evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
    expect(fontSize).toBeGreaterThanOrEqual(15);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
  await dialog.getByRole("button", { name: "레시피 닫기" }).click();
  await expect(dialog).not.toBeVisible();
});
