import { expect, test } from "@playwright/test";
import { sampleRecipes } from "../../src/features/recipes/data/recipes";
import { initialRecipeServings } from "../../src/features/recipes/servings";

test("모든 레시피는 기준 인분에 맞게 시작하고 1·2·4인분만 선택할 수 있다", async ({
  page,
}) => {
  await page.goto("/");
  for (const recipe of sampleRecipes) {
    await page
      .getByRole("button", { name: `${recipe.title} 레시피 보기`, exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    const select = dialog.getByRole("combobox", { name: "재료 분량" });
    await expect(select).toHaveValue(
      String(initialRecipeServings(recipe.base_servings)),
    );
    await expect(select.locator("option")).toHaveText([
      "1인분",
      "2인분",
      "4인분",
    ]);
    await expect(
      dialog.getByText(`원본 기준 ${recipe.base_servings}인분`, {
        exact: true,
      }),
    ).toBeVisible();
    expect((await select.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await dialog.getByRole("button", { name: "레시피 닫기" }).click();
  }
});

test("인분 변경은 재료 수량만 환산하고 단계·화력·시간과 저장값을 보존한다", async ({
  page,
  isMobile,
}) => {
  const writes: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("/api/user-data"))
      writes.push(request.url());
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "마늘 오일 파스타 레시피 보기", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  const steps = await dialog.locator(".recipe-steps").innerText();
  const initialStorage = await page.evaluate(() => ({ ...localStorage }));
  const select = dialog.getByRole("combobox", { name: "재료 분량" });
  const pasta = dialog
    .locator(".ingredient-table tbody tr")
    .filter({ has: page.getByText("파스타면", { exact: true }) });
  await expect(pasta.locator(".ingredient-quantity")).toHaveText("200g");
  await select.selectOption("1");
  await expect(pasta.locator(".ingredient-quantity")).toHaveText("100g");
  await select.selectOption("4");
  await expect(pasta.locator(".ingredient-quantity")).toHaveText("400g");
  await expect(dialog.getByRole("table")).toHaveAccessibleName(
    "4인분 재료 분량과 손질",
  );
  await expect(dialog.locator(".recipe-servings-note")).toContainText(
    "원본 2인분 기준",
  );
  expect(await dialog.locator(".recipe-steps").innerText()).toBe(steps);
  if (!isMobile) {
    await select.focus();
    await page.keyboard.press("ArrowUp");
    await expect(select).toHaveValue("2");
  }
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual(
    initialStorage,
  );
  expect(writes).toEqual([]);
  await dialog.getByRole("button", { name: "레시피 닫기" }).click();
});

test("기준 3인분은 원본을 유지해 1인분으로 환산하고 재접속·레시피 이동·새로고침 때 초기화한다", async ({
  page,
}) => {
  await page.goto("/");
  const open = () =>
    page
      .getByRole("button", {
        name: "반숙 달걀 김치볶음밥 레시피 보기",
        exact: true,
      })
      .click();
  await open();
  let dialog = page.getByRole("dialog");
  const eggs = () =>
    dialog
      .locator(".ingredient-table tbody tr")
      .filter({ has: page.getByText("달걀", { exact: true }) })
      .locator(".ingredient-quantity");
  await expect(dialog.getByRole("combobox", { name: "재료 분량" })).toHaveValue(
    "1",
  );
  await expect(eggs()).toHaveText("1 개");
  await dialog.getByRole("combobox", { name: "재료 분량" }).selectOption("4");
  await expect(eggs()).toHaveText("4 개");
  await dialog.getByRole("button", { name: "레시피 닫기" }).click();
  await open();
  await expect(dialog.getByRole("combobox", { name: "재료 분량" })).toHaveValue(
    "1",
  );
  await dialog.getByRole("button", { name: "레시피 닫기" }).click();
  await page
    .getByRole("button", {
      name: "포근한 에그 토스트 레시피 보기",
      exact: true,
    })
    .click();
  dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("combobox", { name: "재료 분량" })).toHaveValue(
    "4",
  );
  await dialog.getByRole("combobox", { name: "재료 분량" }).selectOption("1");
  await page.reload();
  await page
    .getByRole("button", {
      name: "포근한 에그 토스트 레시피 보기",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("dialog").getByRole("combobox", { name: "재료 분량" }),
  ).toHaveValue("4");
});
