import type { Page } from "@playwright/test";
export async function navigateSection(
  page: Page,
  section: "home" | "pantry" | "saved",
) {
  const mobile = page.getByRole("navigation", {
    name: "모바일 하단 메뉴",
    exact: true,
  });
  if ((page.viewportSize()?.width ?? 1280) < 768)
    await mobile
      .getByRole("link", {
        name: { home: "홈", pantry: "냉장고", saved: "보관함" }[section],
        exact: true,
      })
      .click();
  else
    await page
      .getByRole("button", {
        name: {
          home: "레시피 탐색",
          pantry: "내 냉장고",
          saved: "저장한 레시피",
        }[section],
        exact: section !== "saved",
      })
      .click();
}
