import { expect, test } from "@playwright/test";
test("5개 모바일 메뉴·URL 직접 진입·뒤로가기와 보관함 경로", async ({
  page,
}) => {
  const html = await (await page.request.get("/")).text();
  expect(html).toMatch(/<article[ >]/);
  expect(html).toContain("viewport-fit=cover");
  await page.goto("/");
  for (const width of [360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    const nav = page.getByRole("navigation", {
      name: "모바일 하단 메뉴",
      exact: true,
    });
    if (width < 768) {
      await expect(nav).toBeVisible();
      await expect(nav.getByRole("link")).toHaveCount(5);
      for (const a of await nav.getByRole("link").all()) {
        const r = await a.boundingBox();
        expect(r!.width).toBeGreaterThanOrEqual(44);
        expect(r!.height).toBeGreaterThanOrEqual(44);
      }
      await expect(
        page.getByRole("navigation", { name: "주 메뉴", exact: true }),
      ).not.toBeVisible();
    } else await expect(nav).not.toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const nav = page.getByRole("navigation", {
    name: "모바일 하단 메뉴",
    exact: true,
  });
  await nav.getByRole("link", { name: "레시피", exact: true }).click();
  await expect(
    page.getByRole("navigation", { name: "레시피 탐색 경로" }),
  ).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(6);
  await expect(
    nav.getByRole("link", { name: "레시피", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "냉장고", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "나의 냉장고", exact: true }),
  ).toBeVisible();
  await page.goBack();
  await expect(
    nav.getByRole("link", { name: "레시피", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "보관함", exact: true }).click();
  const collection = page.getByRole("navigation", {
    name: "보관함 메뉴",
    exact: true,
  });
  await expect(
    collection.getByRole("link", { name: /저장한 레시피/ }),
  ).toHaveAttribute("href", "/?view=saved");
  await expect(
    collection.getByRole("link", { name: /내가 작성한 레시피/ }),
  ).toHaveAttribute("href", "/my-recipes");
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const footer = await page.locator(".site-footer").boundingBox();
  const bar = await nav.boundingBox();
  expect(footer!.y + footer!.height).toBeLessThanOrEqual(bar!.y + 1);
  await page.evaluate(() => {
    document.documentElement.style.setProperty("--mobile-nav-space", "97px");
    document.querySelector<HTMLElement>(
      ".mobile-navigation-shell",
    )!.style.paddingBottom = "32px";
    window.scrollTo(0, document.body.scrollHeight);
  });
  await expect
    .poll(async () => {
      const f = await page.locator(".site-footer").boundingBox();
      const n = await nav.boundingBox();
      return f!.y + f!.height <= n!.y + 1;
    })
    .toBe(true);
  await page.evaluate(() => {
    document.documentElement.style.removeProperty("--mobile-nav-space");
    document
      .querySelector<HTMLElement>(".mobile-navigation-shell")!
      .style.removeProperty("padding-bottom");
  });
  await collection.getByRole("link", { name: /내가 작성한 레시피/ }).click();
  await expect(
    nav.getByRole("link", { name: "보관함", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "MY", exact: true }).click();
  await expect(
    nav.getByRole("link", { name: "MY", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  for (const path of ["/auth", "/onboarding", "/account/preferences"]) {
    await page.goto(path);
    await expect(
      page.getByRole("navigation", { name: "모바일 하단 메뉴", exact: true }),
    ).toHaveCount(0);
  }
  await page.goto("/?view=pantry");
  await expect(
    page.getByRole("heading", { name: "나의 냉장고", exact: true }),
  ).toBeVisible();
  await page.getByRole("combobox", { name: "재료 추가", exact: true }).focus();
  await page.evaluate(() => {
    Object.defineProperty(window.visualViewport!, "height", {
      configurable: true,
      get: () => 300,
    });
    window.visualViewport!.dispatchEvent(new Event("resize"));
  });
  await expect(nav).not.toBeVisible();
  await page.evaluate(() => {
    delete (window.visualViewport as unknown as Record<string, unknown>).height;
    window.visualViewport!.dispatchEvent(new Event("resize"));
  });
  await expect(nav).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "나의 냉장고", exact: true }),
  ).toBeVisible();
});
