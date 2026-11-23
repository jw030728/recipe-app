import { test, expect } from "@playwright/test";
test("모바일 상단 검색·빠른 추천·필터 유지·URL 일치와 새로고침", async ({
  page,
}) => {
  await page.goto("/");
  for (const width of [320, 360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const search = await page
      .getByRole("searchbox", { name: "레시피 또는 재료 검색" })
      .boundingBox();
    expect(search!.y).toBeLessThan(300);
    await page.screenshot({ path: `/tmp/pr22-home-${width}.png` });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const nav = page.getByRole("navigation", { name: "모바일 하단 메뉴" });
  let rsc = 0;
  page.on("request", (r) => {
    if (
      r.url().includes("_rsc=") &&
      !r.headers()["next-router-prefetch"] &&
      !r.headers()["next-router-segment-prefetch"]
    )
      rsc++;
  });
  await page
    .getByRole("searchbox", { name: "레시피 또는 재료 검색" })
    .fill("토마토");
  await page.getByRole("button", { name: "검색", exact: true }).click();
  await expect(page.locator(".app-shell")).toHaveAttribute(
    "data-view",
    "recipes",
  );
  await expect(page).toHaveURL(/view=recipes/);
  await expect(page.getByRole("article")).toHaveCount(2);
  await page.getByRole("button", { name: "양식", exact: true }).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  for (let i = 0; i < 3; i++) {
    await nav.getByRole("link", { name: "냉장고", exact: true }).click();
    await expect(page.locator(".app-shell")).toHaveAttribute(
      "data-view",
      "pantry",
    );
    await expect(page).toHaveURL(/view=pantry/);
    await nav.getByRole("link", { name: "레시피", exact: true }).click();
    await expect(
      page.getByRole("searchbox", { name: "레시피 또는 재료 검색" }),
    ).toHaveValue("토마토");
    await expect(
      page.getByRole("button", { name: "양식", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  }
  expect(rsc).toBe(0);
  await page.goBack();
  await expect(page.locator(".app-shell")).toHaveAttribute(
    "data-view",
    "pantry",
  );
  await page.goForward();
  await expect(page.locator(".app-shell")).toHaveAttribute(
    "data-view",
    "recipes",
  );
  await page
    .getByRole("button", { name: "검색어 지우기", exact: true })
    .click();
  await expect(
    page.getByRole("searchbox", { name: "레시피 또는 재료 검색" }),
  ).toHaveValue("");
  await page
    .getByRole("searchbox", { name: "레시피 또는 재료 검색" })
    .fill("없는요리");
  await expect(page.getByText("딱 맞는 레시피를 찾지 못했어요")).toBeVisible();
  await page
    .getByRole("button", { name: "검색 및 필터 초기화", exact: true })
    .click();
  await expect(page.getByRole("article")).toHaveCount(6);
  await page.reload();
  await expect(page.locator(".app-shell")).toHaveAttribute(
    "data-view",
    "recipes",
  );
  await nav.getByRole("link", { name: "홈", exact: true }).click();
  await page
    .getByRole("button", { name: "냉장고 재료로 추천", exact: false })
    .click();
  await expect(page.locator(".app-shell")).toHaveAttribute(
    "data-view",
    "recipes",
  );
  await expect(
    page.getByRole("button", { name: "재료 일치순", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("홈의 유지된 필터·결과 개수와 긴 제목·키보드 표시 영역", async ({
  page,
}) => {
  await page.goto("/?view=recipes");
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("searchbox", { name: "레시피 또는 재료 검색" })
    .fill("토마토");
  await page.getByRole("button", { name: "양식", exact: true }).click();
  const nav = page.getByRole("navigation", { name: "모바일 하단 메뉴" });
  await nav.getByRole("link", { name: "홈", exact: true }).click();
  await expect(page.locator(".home-filter-note")).toContainText("양식");
  await expect(page.locator(".heading-count")).toHaveText("1");
  await page
    .getByRole("button", { name: "카테고리 초기화", exact: true })
    .click();
  await expect(page.locator(".heading-count")).toHaveText("2");
  await page
    .getByRole("button", { name: "검색어 지우기", exact: true })
    .click();
  await expect(page.getByRole("article")).toHaveCount(6);
  await page
    .locator(".card-body h3 button")
    .first()
    .evaluate((e) => (e.textContent = "정말 긴 레시피 이름 ".repeat(12)));
  for (const width of [320, 360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const save = await page.locator(".save-button").first().boundingBox();
    expect(save!.width).toBeGreaterThanOrEqual(44);
    expect(save!.height).toBeGreaterThanOrEqual(44);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("searchbox", { name: "레시피 또는 재료 검색" }).focus();
  await page.evaluate(() => {
    Object.defineProperty(window.visualViewport!, "height", {
      configurable: true,
      get: () => 300,
    });
    window.visualViewport!.dispatchEvent(new Event("resize"));
  });
  await expect(nav).not.toBeVisible();
  const input = await page
    .getByRole("searchbox", { name: "레시피 또는 재료 검색" })
    .boundingBox();
  expect(input!.y + input!.height).toBeLessThanOrEqual(300);
});
