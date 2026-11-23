import { navigateSection } from "./navigation";
import { expect, test } from "@playwright/test";

test("기본 화면은 모바일부터 데스크톱까지 가로 넘침 없이 표시된다", async ({
  page,
}) => {
  const errors: string[] = [];
  const external: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (!new URL(request.url()).hostname.match(/^(127\.0\.0\.1|localhost)$/))
      external.push(request.url());
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "잘 챙겨 먹어요",
  );
  await expect(page.getByRole("article")).toHaveCount(6);
  for (const width of [320, 375, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    await expect(
      page.getByRole("navigation", {
        name: width < 768 ? "모바일 하단 메뉴" : "주 메뉴",
        exact: true,
      }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    const box = await page
      .getByRole("button", { name: "내 냉장고 열어보기" })
      .boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});

test("제목/재료 검색, 종류 필터, 검색 결과 없음이 동작한다", async ({
  page,
}) => {
  await page.goto("/?view=recipes");
  const search = page.getByRole("searchbox", { name: "레시피 또는 재료 검색" });
  await search.fill("토마토");
  await expect(page.getByRole("article")).toHaveCount(2);
  await page.getByRole("button", { name: "양식", exact: true }).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText("토마토 바질 파스타");
  await search.fill("없는요리");
  await expect(page.getByText("딱 맞는 레시피를 찾지 못했어요")).toBeVisible();
  await page.getByRole("button", { name: "전체 레시피 보기" }).click();
  await expect(page.getByRole("article")).toHaveCount(6);
});

test("저장한 레시피가 새로고침 후에도 유지되고 해제할 수 있다", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "반숙 달걀 김치볶음밥 저장", exact: true })
    .click();
  await navigateSection(page, "saved");
  await expect(page.getByRole("article")).toHaveCount(1);
  expect(
    await page
      .locator(".recipe-card h3")
      .first()
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
  ).toBeGreaterThanOrEqual(17);
  await page.reload();
  await navigateSection(page, "saved");
  await expect(page.getByRole("article")).toHaveCount(1);
  await page
    .getByRole("button", {
      name: "반숙 달걀 김치볶음밥 저장 해제",
      exact: true,
    })
    .click();
  await expect(page.getByText("아직 저장한 레시피가 없어요")).toBeVisible();
});

test("재료를 추가/검증/삭제하고 저장값을 복원한다", async ({ page }) => {
  await page.goto("/");
  await navigateSection(page, "pantry");
  const input = page.getByRole("combobox", { name: "재료 추가" });
  const add = page.getByRole("button", { name: "추가", exact: true });
  await add.click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "재료 이름을 입력",
  );
  await input.fill("토마토");
  await add.click();
  await expect(page.getByRole("button", { name: "토마토 삭제" })).toBeVisible();
  await input.fill(" 토마토 ");
  await add.click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "이미 냉장고",
  );
  await page.reload();
  await navigateSection(page, "pantry");
  await page.getByRole("button", { name: "토마토 삭제" }).click();
  await expect(page.getByRole("button", { name: "토마토 삭제" })).toHaveCount(
    0,
  );
});

test("내 재료의 변경이 샘플 추천 순서에 반영된다", async ({ page }) => {
  await page.goto("/");
  await navigateSection(page, "pantry");
  for (const name of ["밥", "간장"]) {
    await page.getByRole("combobox", { name: "재료 추가" }).fill(name);
    await page.getByRole("button", { name: "추가", exact: true }).click();
  }
  await page.getByRole("button", { name: "내 재료로 레시피 찾기" }).click();
  await expect(page.getByRole("article").first()).toContainText(
    "대파 달걀 볶음밥",
  );
  await expect(page.getByRole("article").first()).toContainText("재료 4/7개");
  await expect(
    page.getByText("AI를 사용하지 않는 샘플 추천입니다.", { exact: false }),
  ).toBeVisible();
});

test("레시피 상세와 저장, Escape 닫기, 포커스 복귀가 동작한다", async ({
  page,
}) => {
  await page.goto("/");
  const trigger = page.getByRole("button", {
    name: "반숙 달걀 김치볶음밥 레시피 보기",
    exact: true,
  });
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("heading", { name: "준비할 재료" }),
  ).toBeVisible();
  await expect(
    dialog
      .getByRole("list", { name: "차근차근, 만들어볼까요?" })
      .getByRole("listitem"),
  ).toHaveCount(5);
  await dialog
    .getByRole("button", { name: "레시피 저장", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", { name: "저장됨", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
});

test("잘못된 저장 데이터와 저장소 차단에도 기본 화면을 사용할 수 있다", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("hankki:pantry:v1", JSON.stringify([{}]));
    localStorage.setItem("hankki:saved:v1", JSON.stringify({ wrong: true }));
  });
  await page.goto("/");
  await navigateSection(page, "pantry");
  await expect(page.getByRole("button", { name: "달걀 삭제" })).toBeVisible();
  await page.addInitScript(() => {
    Storage.prototype.getItem = () => {
      throw new Error("storage blocked");
    };
    Storage.prototype.setItem = () => {
      throw new Error("storage blocked");
    };
  });
  await page.reload();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "이번 방문에서만",
  );
  await navigateSection(page, "home");
  await expect(page.getByRole("article")).toHaveCount(6);
});
