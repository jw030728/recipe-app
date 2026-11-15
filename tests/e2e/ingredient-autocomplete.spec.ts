import { expect, test, type Page } from "@playwright/test";

async function openPantry(page: Page, items: string[] = []) {
  await page.goto("/");
  await page.evaluate(
    (values) =>
      localStorage.setItem("hankki:pantry:v1", JSON.stringify(values)),
    items,
  );
  await page.reload();
  await page.getByRole("button", { name: "내 냉장고", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "추가", exact: true }),
  ).toBeEnabled();
  return page.getByRole("combobox", { name: "재료 추가" });
}

test("동의어 추천을 터치/클릭으로 선택하고 표준 명칭으로 추가하며 중복을 막는다", async ({
  page,
  isMobile,
}) => {
  const input = await openPantry(page);
  await input.fill("계");
  await expect(input).toHaveAttribute("aria-expanded", "true");
  const option = page.getByRole("option", { name: "달걀 (계란)", exact: true });
  await expect(option).toBeVisible();
  if (isMobile) await option.tap();
  else await option.click();
  await expect(input).toHaveValue("달걀");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "달걀 삭제" })).toHaveCount(0);
  await page.getByRole("button", { name: "추가", exact: true }).click();
  await expect(page.getByRole("button", { name: "달걀 삭제" })).toBeVisible();
  await input.fill("계란");
  await page.getByRole("button", { name: "추가", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "이미 냉장고",
  );
  await expect(page.getByRole("button", { name: "달걀 삭제" })).toHaveCount(1);
  await input.fill("돈육");
  await page
    .getByRole("option", { name: "돼지고기 (돈육)", exact: true })
    .click();
  await expect(input).toHaveValue("돼지고기");
  await page.getByRole("button", { name: "추가", exact: true }).click();
  await input.fill("돈육");
  await page.getByRole("button", { name: "추가", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "이미 냉장고",
  );
  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem("hankki:pantry:v1")!),
    ),
  ).toEqual(["달걀", "돼지고기"]);
});

test("방향키와 Enter로 선택하고 Tab으로 추가 버튼에 이동한다", async ({
  page,
}) => {
  const input = await openPantry(page);
  await input.fill("파");
  const options = page.getByRole("option");
  await input.press("ArrowDown");
  await expect(options.nth(0)).toHaveAttribute("aria-selected", "true");
  await expect(input).toHaveAttribute(
    "aria-activedescendant",
    (await options.nth(0).getAttribute("id")) as string,
  );
  await input.press("ArrowDown");
  await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
  await input.press("ArrowUp");
  await input.press("Enter");
  await expect(input).toHaveValue("파스타면");
  await expect(input).toBeFocused();
  await expect(page.getByRole("button", { name: "파스타면 삭제" })).toHaveCount(
    0,
  );
  await input.press("Tab");
  const add = page.getByRole("button", { name: "추가", exact: true });
  await expect(add).toBeFocused();
  await add.press("Enter");
  await expect(
    page.getByRole("button", { name: "파스타면 삭제" }),
  ).toBeVisible();
});

test("Escape·바깥 클릭으로 닫고 추천 없는 재료도 직접 등록할 수 있다", async ({
  page,
}) => {
  const input = await openPantry(page);
  await input.fill("계");
  await input.press("ArrowUp");
  await input.press("Escape");
  await expect(input).toHaveValue("계");
  await expect(input).toHaveAttribute("aria-expanded", "false");
  await expect(input).not.toHaveAttribute("aria-activedescendant");
  await input.press("ArrowDown");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.getByRole("heading", { name: "내 냉장고", exact: true }).click();
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await input.fill("");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await input.fill("직접 기른 허브");
  await expect(
    page.getByText("추천 재료가 없어요. 입력한 이름으로 추가할 수 있어요."),
  ).toBeVisible();
  await input.press("Enter");
  await expect(
    page.getByRole("button", { name: "직접 기른 허브 삭제" }),
  ).toBeVisible();
});

test("한글 조합 중 Enter는 선택하지 않고 조합이 끝난 뒤에 선택한다", async ({
  page,
}) => {
  const input = await openPantry(page);
  await input.fill("계");
  await input.press("ArrowDown");
  await input.dispatchEvent("compositionstart");
  await input.dispatchEvent("keydown", {
    key: "Enter",
    code: "Enter",
    isComposing: true,
    keyCode: 229,
    bubbles: true,
    cancelable: true,
  });
  await expect(input).toHaveValue("계");
  await expect(page.getByRole("listbox")).toBeVisible();
  await expect(page.getByRole("button", { name: "달걀 삭제" })).toHaveCount(0);
  await input.dispatchEvent("compositionend");
  await input.press("Enter");
  await expect(input).toHaveValue("달걀");
  await expect(page.getByRole("listbox")).toHaveCount(0);
});

test("기존 동의어 저장값을 표준화하고 중복과 사용자 재료를 안전하게 복원한다", async ({
  page,
}) => {
  await openPantry(page, [
    "계란",
    "달걀",
    "돈육",
    "돼지고기",
    "직접 기른 허브",
  ]);
  await expect(page.getByRole("button", { name: "달걀 삭제" })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "돼지고기 삭제" })).toHaveCount(
    1,
  );
  await expect(
    page.getByRole("button", { name: "직접 기른 허브 삭제" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem("hankki:pantry:v1")!),
    ),
  ).toEqual(["달걀", "돼지고기", "직접 기른 허브"]);
  await page.reload();
  await page.getByRole("button", { name: "내 냉장고", exact: true }).click();
  await expect(page.getByRole("button", { name: "달걀 삭제" })).toHaveCount(1);
  await page.getByRole("button", { name: "달걀 삭제" }).click();
  await expect(page.getByRole("button", { name: "달걀 삭제" })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "직접 기른 허브 삭제" }),
  ).toBeVisible();
});

test("동의어가 레시피 검색·재료 일치율·상세 재료 표시에 반영된다", async ({
  page,
}) => {
  await openPantry(page, ["계란"]);
  await page.getByRole("button", { name: "내 재료로 레시피 찾기" }).click();
  await page
    .getByRole("searchbox", { name: "레시피 또는 재료 검색" })
    .fill("계란");
  await expect(page.getByRole("article")).toHaveCount(3);
  const kimchi = page
    .getByRole("article")
    .filter({ hasText: "반숙 달걀 김치볶음밥" });
  await expect(kimchi).toContainText("재료 1/9개");
  await kimchi
    .getByRole("button", { name: "반숙 달걀 김치볶음밥 레시피 보기" })
    .click();
  await expect(
    page
      .getByRole("dialog")
      .locator(".detail-ingredients .available .ingredient-name"),
  ).toHaveText("달걀");
});

test("좁은 모바일 화면에서 드롭다운 위치와 터치 영역을 유지한다", async ({
  page,
}) => {
  const input = await openPantry(page);
  for (const width of [320, 375, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    await input.fill("계");
    const list = page.getByRole("listbox");
    await expect(list).toBeVisible();
    const inputBox = await input.boundingBox();
    const listBox = await list.boundingBox();
    expect(listBox!.y).toBeGreaterThanOrEqual(inputBox!.y + inputBox!.height);
    expect(listBox!.x).toBeGreaterThanOrEqual(0);
    expect(listBox!.x + listBox!.width).toBeLessThanOrEqual(width);
    expect(
      (await list.getByRole("option").first().boundingBox())!.height,
    ).toBeGreaterThanOrEqual(44);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
});
