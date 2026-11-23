import { expect, test, type Locator } from "@playwright/test";
import { navigateSection } from "./navigation";

async function touchTarget(target: Locator) {
  const box = await target.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeGreaterThanOrEqual(44);
  expect(box!.height).toBeGreaterThanOrEqual(44);
}

test("상세의 6개 화면 크기·긴 재료·단계·저장·인분·바로가기", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "마늘 오일 파스타 레시피 보기", exact: true })
    .click();
  const dialog = page.locator(".recipe-dialog");
  const save = dialog.getByRole("button", { name: "레시피 저장", exact: true });
  await save.click();
  await expect(
    dialog.getByRole("button", { name: "저장됨", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "저장됨", exact: true }).click();
  await expect(save).toHaveAttribute("aria-pressed", "false");
  await dialog.getByLabel("재료 분량", { exact: true }).selectOption("4");
  await expect(dialog.locator(".ingredient-table")).toContainText("400g");
  await dialog
    .locator(".ingredient-name")
    .first()
    .evaluate((el) => {
      el.append("아주 긴 재료명 ".repeat(12));
    });
  await dialog
    .locator(".step-instructions p")
    .first()
    .evaluate((el) => {
      el.append(" 긴 조리 설명도 빠짐없이 읽을 수 있어야 해요.".repeat(10));
    });
  for (const width of [320, 360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await dialog.evaluate((el) => {
      el.scrollTop = 0;
    });
    await touchTarget(dialog.getByRole("button", { name: "레시피 닫기" }));
    await touchTarget(save);
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await dialog.getByRole("link", { name: "재료 보기", exact: true }).click();
    await expect(
      dialog.getByRole("heading", { name: /준비할 재료/ }),
    ).toBeInViewport();
    await dialog
      .getByRole("heading", { name: "차근차근, 만들어볼까요?" })
      .scrollIntoViewIfNeeded();
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    expect(
      await dialog
        .locator(".step-instructions p")
        .first()
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
    ).toBeGreaterThanOrEqual(16);
    await expect(
      dialog.getByRole("button", { name: "레시피 닫기" }),
    ).toBeInViewport();
    if (width === 390)
      await page.screenshot({ path: "/tmp/pr23-detail-390.png" });
  }
  await dialog.getByRole("button", { name: "레시피 닫기" }).click();
  await expect(dialog).not.toBeVisible();
});

test("냉장고 입력·추천·44px 조작·상태 안내·빈 목록과 많은 재료", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("hankki:pantry:v1", "[]"));
  await page.reload();
  await navigateSection(page, "pantry");
  const input = page.getByRole("combobox", { name: "재료 추가" });
  await expect(page.locator(".pantry-empty")).toBeVisible();
  await input.fill("계란");
  await page.getByRole("option", { name: "달걀 (계란)", exact: true }).click();
  await page.getByRole("button", { name: "추가", exact: true }).click();
  await expect(page.locator(".pantry-feedback")).toContainText("추가했어요");
  await input.fill("계란");
  await page.getByRole("button", { name: "추가", exact: true }).click();
  await expect(page.locator("#ingredient-error")).toContainText("이미 냉장고");
  await expect(page.getByRole("button", { name: "달걀 삭제" })).toHaveCount(1);
  await input.fill("");
  for (const width of [320, 360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await touchTarget(page.getByRole("button", { name: "추가", exact: true }));
    await touchTarget(page.getByRole("button", { name: "달걀 삭제" }));
    await touchTarget(
      page.getByRole("button", { name: "내 재료로 레시피 찾기" }),
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({ path: `/tmp/pr23-pantry-${width}.png` });
  }
  await page.setViewportSize({ width: 390, height: 450 });
  await input.fill("계");
  await input.scrollIntoViewIfNeeded();
  await expect(input).toBeInViewport();
  await expect(
    page.getByRole("option", { name: "달걀 (계란)", exact: true }),
  ).toBeInViewport();
  await input.press("Escape");
  await input.fill("");
  await page.getByRole("button", { name: "달걀 삭제" }).click();
  await expect(page.locator(".pantry-feedback")).toContainText("삭제했어요");
  await expect(page.locator(".pantry-empty")).toBeVisible();
  await page.evaluate(() =>
    localStorage.setItem(
      "hankki:pantry:v1",
      JSON.stringify(Array.from({ length: 45 }, (_, i) => `긴재료이름${i}`)),
    ),
  );
  await page.reload();
  await expect(page.locator(".ingredient-chip")).toHaveCount(45);
  await page.setViewportSize({ width: 320, height: 568 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole("button", { name: "긴재료이름44 삭제" })
    .scrollIntoViewIfNeeded();
  await expect(
    page.getByRole("button", { name: "긴재료이름44 삭제" }),
  ).toBeInViewport();
});

test("냉장고 추천은 검색·필터와 URL을 유지하며 상세로 연결한다", async ({
  page,
}) => {
  await page.goto("/?view=recipes");
  await page
    .getByRole("searchbox", { name: "레시피 또는 재료 검색" })
    .fill("토마토");
  await page.getByRole("button", { name: "양식", exact: true }).click();
  await navigateSection(page, "pantry");
  await page.getByRole("button", { name: "내 재료로 레시피 찾기" }).click();
  await expect(page).toHaveURL(/view=recipes/);
  await expect(
    page.getByRole("searchbox", { name: "레시피 또는 재료 검색" }),
  ).toHaveValue("토마토");
  await expect(
    page.getByRole("button", { name: "양식", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.locator(".recipe-card h3 button").first().click();
  await expect(page.locator(".recipe-dialog")).toBeVisible();
});
